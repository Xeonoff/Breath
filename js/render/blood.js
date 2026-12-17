import * as T from "three";
import { random } from "../core/base.js";
import { surfaceY } from "../data/shapes.js";
import { floorZone } from "../world/floor.js";
import { stainLife } from "../entities/bleeding.js";
import { noise } from "./surfaces.js";

// A single batch of lit floor decals. No alpha in the outline/depth pass.
// Every impact samples a different region and orientation of the noise field.
function stainMaterial(time) {
  const m = new T.MeshStandardMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.patina = { value: noise };
    shader.uniforms.elapsed = time;
    const vary =
      "varying vec2 spot; varying vec2 ground; varying vec4 pigment;\n";
    shader.vertexShader =
      vary +
      "attribute vec4 stain; attribute float spread; uniform float elapsed;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
     spot=position.xz*2.;
     transformed.xz*=mix(spread,1.,smoothstep(0.,.56,elapsed-stain.z));
     ground=(instanceMatrix*vec4(transformed,1.)).xz;
     pigment=stain;
     #include <project_vertex>`,
      );
    shader.fragmentShader =
      vary +
      "uniform sampler2D patina;uniform float elapsed;\n" +
      shader.fragmentShader
        .replace(
          "#include <map_fragment>",
          `
      float age=clamp((elapsed-pigment.z)/${stainLife.toFixed(1)},0.,1.);
      float porous=pigment.w;
      vec2 s=spot;
      vec4 coarse=texture2D(patina,pigment.xy+s*.061);
      vec4 fine=texture2D(patina,pigment.yx+s*.21+(coarse.rg-.5)*.021);
      vec2 drift=texture2D(patina,ground*.031).rg-.5;
      vec4 grit=texture2D(patina,ground*1.217+drift*.081);
      // A thicker leading edge and a narrowing tail following the direction of travel.
      s.x*=1.-s.y*.32;
      s+=.126*(coarse.gb-.5)+.055*(fine.gb-.5);
      // Smooth union before shading avoids dark rings where the lobes meet.
      float rim=length(s)-.493;
      vec2 arm=vec2(cos(pigment.x*6.28),sin(pigment.x*6.28));
      for(int i=0;i<4;i++){
        float k=fract(pigment.y*7.7+float(i)*(.21+.66*pigment.x));
        float edge=length(s-arm*(.26+k*.31))-(.18+.094*fract(k*6.37));
        float blend=max(.15-abs(edge-rim),0.);
        rim=min(rim,edge)-blend*blend/.60;
        arm=mat2(-.37,.929,-.929,-.37)*arm;
      }
      rim-=(coarse.g-.5)*.136+(fine.g-.5)*.108;
      rim+=(grit.b-.5)*(.02+.075*porous)+(fine.b-.5)*.057;
      rim=max(rim,(length(spot)-.86)*.87);
      // The boards absorb liquid along the grain and leave seams exposed.
      if(porous>.6&&porous<.8) {
        rim+=.09*(texture2D(patina,ground*vec2(1.28,.107)).b-.5);
        if(abs(fract(ground.x*5.)-.5)>.49)discard;
      }
      float aa=clamp(fwidth(rim)*.6,.01,.095);
      float core=1.-smoothstep(-aa,aa,rim);
      float seep=1.-smoothstep(-.02,.055+porous*.09+aa,rim);
      float coverage=max(core,seep*(.27+.38*porous));
      if(coverage<.012)discard;
      float thick=smoothstep(-.02,.185,-rim+.047*(fine.g-.5));
      float fresh=(1.-smoothstep(.0,.54,age*(.74+1.23*porous)))*(1.-porous*.62);
      float wet=fresh*core*(.7+.3*thick);
      vec3 liquid=mix(vec3(.228,.007,.004),vec3(.071,.0014,.002),thick);
      vec3 dry=mix(vec3(.090,.017,.007),vec3(.044,.005,.003),thick);
      diffuseColor.rgb=mix(dry,liquid,fresh)*(.64+.36*grit.b+.22*fine.g);
      diffuseColor.a=coverage*(.994-.11*porous-.16*age)*(1.-smoothstep(.83,1.,age));
    `,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.92,.20+.065*grit.g,wet);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `
      #include <normal_fragment_maps>
      normal=normalize(normal+vec3(grit.gb-.5,fine.g-.5)*(.19-.12*wet));`,
        );
  };
  return m;
}
const maxDrops = 4608;
export function bloodLayer(scene) {
  const time = { value: 0 },
    geo = new T.PlaneGeometry().rotateX(-Math.PI / 2);
  const attr = new T.InstancedBufferAttribute(
    new Float32Array(4 * maxDrops),
    4,
  );
  geo.setAttribute("stain", attr);
  const spread = new T.InstancedBufferAttribute(new Float32Array(maxDrops), 1);
  geo.setAttribute("spread", spread);
  const mesh = new T.InstancedMesh(geo, stainMaterial(time), maxDrops);
  mesh.name = "blood";
  mesh.layers.set(1);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  scene.add(mesh);
  const pose = new T.Object3D();
  let prevX = Infinity,
    prevZ = Infinity,
    prevLast,
    prevFirst;
  return ({ p, w, t }) => {
    const stains = w.stains,
      tail = stains?.at(-1);
    mesh.visible = !!(tail && p.hasLight);
    if (!mesh.visible) return;
    time.value = t;
    if (
      prevFirst === stains[0] &&
      prevLast === tail.last &&
      Math.hypot(p.x - prevX, p.z - prevZ) < 0.65
    )
      return;
    prevFirst = stains[0];
    prevLast = tail.last;
    prevX = p.x;
    prevZ = p.z;
    let count = 0;
    // Rebuild only on deposition, expiry or movement to another part of the room.
    // Keep the newest impacts if the player spends several minutes circling.
    const near = [];
    for (
      let j = stains.length - 1;
      j >= 0 && near.length < maxDrops / 12;
      j--
    ) {
      const a = stains[j];
      if ((a.x - p.x) ** 2 + (a.z - p.z) ** 2 < 100) near.push(a);
    }
    for (let i = near.length - 1; i >= 0; i--) {
      const a = near[i],
        r = random(a.seed),
        angle = a.angle;
      const zone = w.grid[w.index(a)] === 2 ? 0 : floorZone(w, a);
      const porous =
        zone === 6 ? 1 : zone === 2 ? 0.66 : zone === 0 ? 0.08 : 0.48;
      const radius = a.radius * (0.95 + porous * 0.18);
      function spot(x, z, size, stretch, heading, from = 1) {
        const at = { x, z };
        if (w.zone[w.index(at)] === 4) return;
        pose.position.set(x, surfaceY(w, at) + 0.00065, z);
        pose.rotation.y = heading;
        pose.scale.set(size * 3.25, 1, size * stretch * 3.25);
        pose.updateMatrix();
        mesh.setMatrixAt(count, pose.matrix);
        spread.setX(count, from);
        attr.setXYZW(count++, r(), r(), a.last, porous);
      }
      spot(
        a.x,
        a.z,
        radius,
        a.stretch,
        angle,
        a.previous ? a.previous / a.radius : 0.64,
      );
      // Satellites stay fixed as the main pool spreads over them.
      const n = (a.pool ? 6 : 3) + Math.floor(r() * 6);
      for (let j = 0; j < n; j++) {
        const theta =
          angle +
          (a.pool || j === 0 ? r() * Math.PI * 2 : (r() + r() - 1) * 2.1);
        const length =
          a.initial * (1.17 + 0.86 * r()) +
          (a.pool ? 0.195 : 0.135) * r() ** 1.5;
        const x = a.x + Math.sin(theta) * length,
          z = a.z + Math.cos(theta) * length;
        if (w.block(x, z, true)) continue;
        spot(
          x,
          z,
          0.002 + 0.009 * r() ** 1.8,
          1 + r() * a.stretch * 0.63,
          theta,
        );
      }
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate =
      attr.needsUpdate =
      spread.needsUpdate =
        true;
  };
}
