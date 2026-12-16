import * as THREE from "../../vendor/three.module.min.js";

const clamp = THREE.MathUtils.clamp;

// The basement has no sky illumination. Use the same point lights, beams,
// shadows and wet-concrete grain as the slab under the moving surface.
function poolMaterial(noise, options) {
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0.019, 0.042, 0.037),
    roughness: 0.21,
    transparent: true,
    depthWrite: false,
  });
  const clock = { value: 0 },
    froth = { value: options.foamStrength };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.poolTime = clock;
    shader.uniforms.patina = { value: noise };
    shader.uniforms.froth = froth;
    const vary = "varying vec2 poolXZ; varying vec3 poolSignal;\n";
    shader.vertexShader =
      vary +
      "attribute vec3 signal;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>
        poolXZ = (modelMatrix*vec4(position,1.)).xz;
        poolSignal = signal;
        // Include passing waves in the optical depth without moving the bank.
        poolSignal.y += clamp(position.y,-.009,.016)*smoothstep(.021,.031,signal.y);
      `,
      );
    shader.fragmentShader =
      vary +
      "uniform sampler2D patina; uniform float poolTime, froth;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
        vec2 p = poolXZ;
        vec2 drift = texture2D(patina,p*.031).rg-.5;
        vec4 fine = texture2D(patina,p*1.217+drift*.081);
        float depth = poolSignal.y + (fine.g-.5)*.004;
        if(depth <= .001) discard;
        float shore = smoothstep(.001,.006,depth);
        vec2 phase = poolTime*vec2(.018,-.012);
        vec4 current = texture2D(patina,mat2(.31,.17,-.17,.31)*p+drift*.049+phase);
        vec4 eddy = texture2D(patina,p*.53-phase+current.rg*.028);
        float lace = current.b*.48 + eddy.b*.31 + fine.b*.21;
        float foam = clamp(poolSignal.x*froth,0.,1.);
        float foamMask = smoothstep(.51,.91,foam*.44+lace*.86)*smoothstep(.025,.19,foam);
        // Wave curvature concentrates the incident light on the shallow bed.
        // Modulate diffuse reflectance before lighting so shadows stay dark.
        float focus = 1. + max(-.88,poolSignal.z*2.7) + max(0.,poolSignal.z)*1.25;
        diffuseColor.rgb = mix(diffuseColor.rgb*(.82+.36*current.r)*focus, vec3(.47,.57,.53),foamMask);
        float fresnel = 1. - clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.);
        // Fine suspended sediment obscures the bed more in deeper water.
        // Keep the specular response independent of transmission.
        float silt = smoothstep(.004,.043,depth)*(.28+.09*(eddy.r-.5));
        float opacity = mix(.42+silt,.91,fresnel*fresnel);
        diffuseColor.a = shore*mix(opacity,.86,foamMask);
      `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.195+.078*fine.g,.53,foamMask);
      `,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
        #include <normal_fragment_maps>
        vec2 slope = .114*(current.gb-.5)+.086*(eddy.bg-.5)+.085*(fine.gb-.5);
        normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
      `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
        // Preserve the full specular lobe when alpha blending the bed below.
        outgoingLight += reflectedLight.directSpecular*(1./max(.42,diffuseColor.a)-1.);
        #include <opaque_fragment>
      `,
        );
  };
  return { material, clock, froth };
}

/** Fixed world-space basin. All distances in metres, all times in seconds.
 * depthAt(x,z) is signed depth below level. Zero and negative values are land.
 * Body coordinates describe the centre of an oriented bounding box, yaw in radians.
 */
export function createWater({
  width = 32,
  length = 40,
  cellsX = 120,
  cellsZ = 152,
  x = 0,
  z = 0,
  level = 0,
  depthAt = () => 2,
  wind = 0.16,
  foamStrength = 1.4,
  damping = 1.35,
  noise,
} = {}) {
  if (
    ![
      width,
      length,
      cellsX,
      cellsZ,
      x,
      z,
      level,
      wind,
      foamStrength,
      damping,
    ].every(Number.isFinite) ||
    width <= 0 ||
    length <= 0 ||
    !Number.isInteger(cellsX) ||
    !Number.isInteger(cellsZ) ||
    Math.min(cellsX, cellsZ) < 4 ||
    damping < 0
  )
    throw new RangeError("Invalid basin parameters");
  const nx = cellsX + 1,
    nz = cellsZ + 1,
    size = nx * nz;
  const dx = width / cellsX,
    dz = length / cellsZ,
    x0 = x - width / 2,
    z0 = z - length / 2;
  const field = () => new Float32Array(size);
  const depth = field(),
    height = field(),
    velocity = field(),
    footprint = field();
  const fluxX = field(),
    fluxZ = field(),
    source = field();
  const lastSource = field(),
    surfaceContact = field();
  let foam = field(),
    nextFoam = field(),
    pending = 0,
    time = 0;
  const geometry = new THREE.PlaneGeometry(width, length, cellsX, cellsZ);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const normals = geometry.attributes.normal;
  normals.setUsage(THREE.DynamicDrawUsage);
  // PlaneGeometry rows progress from -Z to +Z after rotation.
  const signal = new THREE.BufferAttribute(
    new Float32Array(size * 3),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("signal", signal);
  pos.setUsage(THREE.DynamicDrawUsage);
  let maxDepth = 0;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        d = depthAt(x0 + i * dx, z0 + j * dz);
      if (!Number.isFinite(d))
        throw new RangeError("depthAt must return finite depths");
      depth[k] = d;
      maxDepth = Math.max(maxDepth, d);
      signal.array[3 * k + 1] = d;
    }
  // Face coefficients for div(g D grad h). A dry interface has zero normal flux.
  const waveDepth = (d) => Math.max(0, Math.min(3, d));
  for (let k = 0; k < size; k++) {
    const d = waveDepth(depth[k]);
    if (k % nx < cellsX)
      fluxX[k] = (9.81 * Math.min(d, waveDepth(depth[k + 1]))) / (dx * dx);
    if (k + nx < size)
      fluxZ[k] = (9.81 * Math.min(d, waveDepth(depth[k + nx]))) / (dz * dz);
  }
  const step = Math.min(
    1 / 60,
    0.82 /
      Math.sqrt(
        Math.max(0.01, 9.81 * waveDepth(maxDepth)) *
          (1 / dx ** 2 + 1 / dz ** 2),
      ),
  );
  const options = {
    wind: clamp(wind, 0, 1.5),
    foamStrength: clamp(foamStrength, 0, 2),
  };
  const { material, clock, froth } = poolMaterial(noise, options);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "Water surface";
  mesh.position.set(x, level, z);
  mesh.renderOrder = 2;
  mesh.receiveShadow = true;
  mesh.layers.set(1);
  // A fixed pool draws the entire spray in one call. Coordinates are local to the lake.
  const capacity = 192,
    drops = [];
  const spray = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 6, 4),
    new THREE.MeshStandardMaterial({
      color: 0x9cadab,
      roughness: 0.18,
      transparent: true,
      opacity: 0.67,
      depthWrite: false,
    }),
    capacity,
  );
  spray.name = "Water spray";
  spray.count = 0;
  spray.renderOrder = 3;
  spray.frustumCulled = false;
  spray.layers.set(1);
  spray.receiveShadow = true;
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.add(spray);
  const dummy = new THREE.Object3D(),
    up = new THREE.Vector3(0, 1, 0),
    direction = new THREE.Vector3();
  let seed = 54733,
    sprayCredit = 0,
    sourceReady = false,
    sourceElapsed = 0;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function droplet(px, pz, impact, nx, nz) {
    if (drops.length >= capacity) return;
    const surface = sample(px, pz);
    if (!surface) return;
    const angle = Math.atan2(nz, nx) + (random() - 0.5) * 1.6;
    const lateral = (0.32 + random() * 0.49) * impact;
    drops.push({
      x: px - x,
      y: surface.height - level + 0.022,
      z: pz - z,
      vx: Math.cos(angle) * lateral,
      vz: Math.sin(angle) * lateral,
      vy: (0.4 + 0.41 * random()) * impact + 0.4,
      radius: (0.002 + 0.0032 * random()) * (1 + 0.18 * impact),
      age: 0,
    });
  }
  // Spread returning aerated water across the four adjoining wet grid nodes.
  function depositFoam(d) {
    const u = (d.x + width * 0.5) / dx,
      v = (d.z + length * 0.5) / dz;
    const i = clamp(Math.floor(u), 0, cellsX - 1),
      j = clamp(Math.floor(v), 0, cellsZ - 1);
    const fx = u - i,
      fz = v - j;
    const amount = Math.min(
      0.045,
      (1.8 * d.radius * d.radius * (1 + Math.abs(d.vy))) / (dx * dz),
    );
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 2; col++) {
        const k = (j + row) * nx + i + col;
        if (depth[k] > 0)
          foam[k] = Math.min(
            1,
            foam[k] + amount * (col ? fx : 1 - fx) * (row ? fz : 1 - fz),
          );
      }
  }
  function moveDrops() {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.age += step;
      d.vy -= 9.81 * step;
      d.x += d.vx * step;
      d.y += d.vy * step;
      d.z += d.vz * step;
      if (d.vy < 0) {
        const surface = sample(d.x + x, d.z + z);
        if (!surface || d.y <= surface.height - level || d.age > 2) {
          if (surface && d.y <= surface.height - level) depositFoam(d);
          drops[i] = drops[drops.length - 1];
          drops.pop();
        }
      }
    }
  }
  function drawDrops() {
    spray.count = drops.length;
    spray.visible = spray.count > 0;
    if (!spray.visible) return;
    drops.forEach((d, i) => {
      dummy.position.set(d.x, d.y, d.z);
      direction.set(d.vx, d.vy, d.vz).normalize();
      dummy.quaternion.setFromUnitVectors(up, direction);
      dummy.scale.set(
        d.radius,
        d.radius * (1.15 + 0.19 * Math.abs(d.vy)),
        d.radius,
      );
      dummy.updateMatrix();
      spray.setMatrixAt(i, dummy.matrix);
    });
    spray.instanceMatrix.needsUpdate = true;
  }
  const bodies = new Map();
  function setBody(id, body) {
    const { x, y, z, width, length, height, yaw = 0 } = body;
    if (
      ![x, y, z, width, length, height, yaw].every(Number.isFinite) ||
      Math.min(width, length, height) <= 0
    )
      throw new RangeError("Invalid water interactor");
    bodies.set(id, { x, y, z, width, length, height, yaw });
  }
  function displace() {
    source.fill(0);
    surfaceContact.fill(0);
    for (const b of bodies.values()) {
      const vertical = clamp(level - (b.y - b.height / 2), 0, b.height);
      if (vertical === 0) continue;
      const c = Math.cos(b.yaw),
        s = Math.sin(b.yaw);
      const halfW = b.width * 0.5 + Math.max(dx, b.width * 0.27),
        halfL = b.length * 0.5 + Math.max(dz, b.length * 0.27);
      const rx = Math.abs(c) * halfW + Math.abs(s) * halfL;
      const rz = Math.abs(s) * halfW + Math.abs(c) * halfL;
      const i0 = Math.max(0, Math.floor((b.x - rx - x0) / dx)),
        i1 = Math.min(cellsX, Math.ceil((b.x + rx - x0) / dx));
      const j0 = Math.max(0, Math.floor((b.z - rz - z0) / dz)),
        j1 = Math.min(cellsZ, Math.ceil((b.z + rz - z0) / dz));
      // Deeply submerged bodies cease generating surface wakes.
      const coupling = Math.exp(-Math.max(0, level - b.y - b.height / 2) * 2.8);
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * nx + i;
          if (depth[k] <= 0) continue;
          const px = x0 + i * dx - b.x,
            pz = z0 + j * dz - b.z;
          const ax = (px * c - pz * s) / halfW,
            az = (px * s + pz * c) / halfL;
          const u = Math.max(0, 1 - ax * ax - az * az);
          const mask = u * u * (3 - 2 * u);
          source[k] += mask * Math.min(vertical, depth[k]) * coupling;
          if (b.y + b.height / 2 >= level && mask > 0.03) surfaceContact[k] = 1;
        }
    }
  }
  function contactSpray() {
    if (sourceReady) {
      for (let j = 1; j < cellsZ; j++)
        for (let i = 1; i < cellsX; i++) {
          const k = j * nx + i;
          if (!surfaceContact[k]) continue;
          const rate = (source[k] - lastSource[k]) / sourceElapsed;
          // Positive displaced volume per area per second is a local impact proxy.
          if (rate <= 0.18) continue;
          const impact = Math.min(4, rate);
          sprayCredit +=
            60 * (impact - 0.18) * impact * dx * dz * sourceElapsed;
          const count = Math.floor(sprayCredit);
          sprayCredit -= count;
          for (let n = 0; n < Math.min(48, count); n++) {
            droplet(
              x0 + (i + random() - 0.5) * dx,
              z0 + (j + random() - 0.5) * dz,
              impact,
              (source[k - 1] - source[k + 1]) / dx,
              (source[k - nx] - source[k + nx]) / dz,
            );
          }
        }
    }
    sourceReady = true;
    lastSource.set(source);
    sourceElapsed = 0;
  }
  const follow = 1 - Math.exp(-step / 0.26);
  function advance() {
    const decay = Math.exp(-damping * step),
      fade = Math.exp(-step * 1.12);
    for (let k = 0; k < size; k++) {
      if (depth[k] <= 0) continue;
      const h = height[k];
      let a = 0;
      if (fluxX[k]) a += fluxX[k] * (height[k + 1] - h);
      if (fluxZ[k]) a += fluxZ[k] * (height[k + nx] - h);
      if (k % nx && fluxX[k - 1]) a += fluxX[k - 1] * (height[k - 1] - h);
      if (k >= nx && fluxZ[k - nx]) a += fluxZ[k - nx] * (height[k - nx] - h);
      signal.array[3 * k + 2] = clamp(-a * 0.31, -0.68, 1.35);
      velocity[k] = (velocity[k] + a * step) * decay;
    }
    for (let k = 0; k < size; k++) {
      if (depth[k] <= 0) continue;
      const change = (source[k] - footprint[k]) * follow;
      footprint[k] += change;
      height[k] = clamp(
        height[k] + step * velocity[k] + 0.44 * change,
        -1.2,
        1.2,
      );
      const breaking =
        Math.max(0, Math.abs(velocity[k]) - 0.3) *
        Math.min(2, 1 / (depth[k] + 0.15));
      // Local diffusion gives froth a fringe; decay leaves an intermittent wake.
      const f = foam[k];
      let spread = 0;
      if (fluxX[k]) spread += foam[k + 1] - f;
      if (fluxZ[k]) spread += foam[k + nx] - f;
      if (k % nx && fluxX[k - 1]) spread += foam[k - 1] - f;
      if (k >= nx && fluxZ[k - nx]) spread += foam[k - nx] - f;
      nextFoam[k] = clamp(
        f * fade +
          0.9 * step * spread +
          2.8 * Math.abs(change) +
          0.8 * step * breaking,
        0,
        1,
      );
    }
    [foam, nextFoam] = [nextFoam, foam];
    time += step;
    moveDrops();
  }
  function update(dt) {
    if (!Number.isFinite(dt) || dt < 0)
      throw new RangeError("Invalid delta time");
    const elapsed = Math.min(0.15, dt);
    pending += elapsed;
    sourceElapsed += elapsed;
    if (pending >= step) {
      displace();
      contactSpray();
    }
    while (pending >= step) {
      advance();
      pending -= step;
    }
    for (let k = 0; k < size; k++) {
      const px = pos.getX(k),
        pz = pos.getZ(k),
        w = options.wind * Math.min(1, Math.max(0, depth[k]) * 1.5);
      const swell =
        w *
        (0.07 * Math.sin(0.69 * pz + 0.44 * px - time * 1.35) +
          0.035 * Math.sin(1.3 * px - 0.58 * pz + 1.6 * time));
      // Round steep crests and bound troughs above the shallow bed.
      const wet = clamp(depth[k] / 0.023, 0, 1);
      const limit = height[k] < 0 ? Math.max(0.001, depth[k] * 0.88) : 0.064;
      const wave = height[k] / Math.sqrt(1 + (height[k] / limit) ** 2);
      pos.array[3 * k + 1] = wet * (wave + swell) - level * (1 - wet);
      signal.array[3 * k] = foam[k] + Math.max(0, swell - 0.065) * 2.5;
    }
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        const left = i ? k - 1 : k,
          right = i < cellsX ? k + 1 : k;
        const back = j ? k - nx : k,
          front = j < cellsZ ? k + nx : k;
        normals.setXYZ(
          k,
          (pos.getY(left) - pos.getY(right)) / ((right - left) * dx),
          1,
          (pos.getY(back) - pos.getY(front)) / (((front - back) / nx) * dz),
        );
      }
    normals.needsUpdate = signal.needsUpdate = pos.needsUpdate = true;
    clock.value = time;
    froth.value = options.foamStrength;
    drawDrops();
  }
  function sample(px, pz) {
    const u = (px - x0) / dx,
      v = (pz - z0) / dz;
    if (u < 0 || u > cellsX || v < 0 || v > cellsZ) return null;
    const i = Math.min(cellsX - 1, Math.floor(u)),
      j = Math.min(cellsZ - 1, Math.floor(v)),
      k = j * nx + i;
    function interp(read) {
      return THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(read(k), read(k + 1), u - i),
        THREE.MathUtils.lerp(read(k + nx), read(k + nx + 1), u - i),
        v - j,
      );
    }
    const d = interp((k) => depth[k]);
    return d <= 0
      ? null
      : {
          height: level + interp((k) => pos.getY(k)),
          depth: d,
          foam: interp((k) => foam[k]),
        };
  }
  function reset() {
    for (let k = 0; k < size; k++) signal.array[3 * k + 2] = 0;
    for (const buffer of [height, velocity, foam, nextFoam, footprint, source])
      buffer.fill(0);
    lastSource.fill(0);
    drops.length = 0;
    sourceReady = false;
    sourceElapsed = sprayCredit = 0;
    seed = 54733;
    bodies.clear();
    time = pending = 0;
    update(0);
  }
  /** One-shot impact. strength is vertical wave velocity in m/s. */
  function splash(px, pz, radius = 1, strength = 1) {
    if (![px, pz, radius, strength].every(Number.isFinite) || radius <= 0)
      throw new RangeError("Invalid impact");
    const r = Math.max(radius, dx, dz),
      v = clamp(strength, -4, 4);
    if (!sample(px, pz)) return;
    const impact = Math.abs(v);
    const count = Math.min(
      capacity,
      Math.floor(118 * r * r * Math.max(0, impact - 0.18) * impact),
    );
    for (let n = 0; n < count && drops.length < capacity; n++) {
      const a = random() * 2 * Math.PI,
        dist = r * Math.sqrt(random()) * 0.8,
        c = Math.cos(a),
        s = Math.sin(a);
      droplet(px + c * dist, pz + s * dist, impact, c, s);
    }
    // Balance the upward and downward lobes even at a closed edge.
    // An unbalanced velocity pulse would gradually fill a small puddle.
    const kernel = [];
    let sum = 0,
      weight = 0;
    for (
      let j = Math.max(0, Math.floor((pz - r * 2 - z0) / dz));
      j <= Math.min(cellsZ, Math.ceil((pz + r * 2 - z0) / dz));
      j++
    ) {
      for (
        let i = Math.max(0, Math.floor((px - r * 2 - x0) / dx));
        i <= Math.min(cellsX, Math.ceil((px + r * 2 - x0) / dx));
        i++
      ) {
        const k = j * nx + i;
        if (depth[k] <= 0) continue;
        const q = ((x0 + i * dx - px) ** 2 + (z0 + j * dz - pz) ** 2) / (r * r);
        const falloff = Math.exp(-2 * q);
        kernel.push(k, q, falloff);
        sum += (1 - 2 * q) * falloff;
        weight += falloff;
        foam[k] = Math.min(1, foam[k] + impact * falloff * (0.18 + 1.1 * q));
      }
    }
    for (let i = 0; i < kernel.length; i += 3)
      velocity[kernel[i]] +=
        0.56 * v * (1 - 2 * kernel[i + 1] - sum / weight) * kernel[i + 2];
  }
  update(0);
  return {
    mesh,
    options,
    setBody,
    removeBody: (id) => bodies.delete(id),
    splash,
    update,
    sample,
    reset,
    dispose() {
      mesh.removeFromParent();
      spray.dispose();
      spray.geometry.dispose();
      spray.material.dispose();
      geometry.dispose();
      material.dispose();
      bodies.clear();
      drops.length = 0;
    },
  };
}
