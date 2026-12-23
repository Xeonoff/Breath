import { repairs } from "./repairs.js";
import { floorPlan } from "../world/floor.js";
import { duct, landings, doorModel, crate } from "./fittings.js";
import { plant } from "./plant.js";
import { surface, decking, noise } from "./surfaces.js";
import { flood } from "./flood.js";
import { construct, lightBasement } from "./basement.js";
import * as T from "three";
import { scene, camera } from "./view.js";
const box = new T.BoxGeometry(),
  cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  sphere = new T.SphereGeometry(0.5, 14, 10),
  materials = new Map(),
  dummy = new T.Object3D();
import { random } from "../core/base.js";
function patina() {
  let el = document.createElement("canvas");
  el.width = el.height = 512;
  let c = el.getContext("2d"),
    r = random(909);
  c.fillStyle = "#dfdfda";
  c.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 360; j++) {
    let x = r() * 512,
      y = r() * 512,
      d = r() * 74;
    let grad = c.createRadialGradient(x, y, 0, x, y, d);
    grad.addColorStop(0, "rgba(48,39,27," + r() * 0.27 + ")");
    grad.addColorStop(1, "rgba(60,45,33,0)");
    c.fillStyle = grad;
    c.fillRect(x - d, y - d, 2 * d, 2 * d);
  }
  for (let j = 0; j < 64000; j++) {
    let x = r() * 512,
      y = r() * 512,
      d = 0.5 + r() ** 7 * 3;
    c.fillStyle = r() > 0.5 ? "#ffffff48" : "#29262054";
    c.fillRect(x, y, d, d * 0.74);
  }
  for (let j = 0; j < 850; j++) {
    const x = r() * 512,
      y = r() * 512;
    c.fillStyle = r() > 0.6 ? "#a058335d" : "#2e201550";
    c.fillRect(x, y, r() ** 3 * 19, 1 + r() * 2);
  }
  for (let j = 0; j < 130; j++) {
    c.fillStyle = "#28160716";
    c.fillRect(r() * 512, 0, 1 + r() * 5, r() ** 4 * 310);
  }
  let map = new T.CanvasTexture(el);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}
let texture = patina();
export function material(c, metal = false) {
  if (typeof c === "object") return c;
  const key = metal ? ~c : c;
  if (!materials.has(key))
    materials.set(
      key,
      new T.MeshStandardMaterial({
        color: c,
        map: texture,
        roughness: metal ? 0.38 : 0.8,
        metalness: metal ? 0.55 : 0.12,
      }),
    );
  const m = materials.get(key);
  // Film response in the near field keeps fingertips and brushed metal readable.
  if (!m.userData.exposure) {
    m.userData.exposure = true;
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      // Keep weave and controls legible under distant ceiling lights.
      // Compress the much stronger irradiance within centimetres of a flame.
      float energy = dot(outgoingLight,vec3(.30,.59,.11));
      float exposure = .007 + .34/(1.+4.*energy);
      outgoingLight*=mix(exposure,1.,smoothstep(.58,.88,length(vViewPosition)));
      outgoingLight=outgoingLight/(1.+outgoingLight*.51);
      #include <opaque_fragment>`,
      );
    };
  }
  return m;
}
export function part(parent, c, x, y, z, a, b, d, shape = "box", angle = 0) {
  let mesh = new T.Mesh(
    shape === "box" ? box : shape === "ball" ? sphere : cylinder,
    material(c),
  );
  mesh.position.set(x, y, z);
  mesh.scale.set(a, b, d);
  mesh.rotation.z = angle;
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function group(parent = scene) {
  let obj = new T.Group();
  parent.add(obj);
  return obj;
}
export function label(text, color = "#e8e2d6", bg = "#192021") {
  let el = document.createElement("canvas");
  el.width = 512;
  el.height = 128;
  let c = el.getContext("2d");
  c.fillStyle = bg;
  c.fillRect(0, 0, 512, 128);
  c.strokeStyle = color;
  c.lineWidth = 5;
  c.strokeRect(7, 7, 498, 114);
  c.fillStyle = color;
  c.textAlign = "center";
  c.font = "bold 52px monospace";
  c.fillText(text, 256, 81, 476);
  let map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map });
}
// Enamel faces are separate from the folded sheet, so no type appears on the returns.
function sign(text, color = "#e2dcc8", bg = "#1c2a28") {
  return { text, color, bg };
}
function enamel({ text, color, bg }, aspect) {
  const el = document.createElement("canvas");
  const width = (el.width = Math.round(128 * aspect));
  el.height = 128;
  const c = el.getContext("2d"),
    rand = random(width + text.charCodeAt(0));
  c.fillStyle = bg;
  c.fillRect(0, 0, width, 128);
  c.strokeStyle = color;
  c.lineWidth = 2.8;
  c.beginPath();
  c.roundRect(10, 9, width - 20, 110, 11);
  c.stroke();
  c.fillStyle = color;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = "bold 65px Arial";
  c.fillText(text, width / 2, 67, width - 85);
  const grad = c.createLinearGradient(0, 0, 0, 128);
  for (const [t, col] of [
    [0, "#0008"],
    [0.037, "#fff4"],
    [0.14, "#fff1"],
    [0.88, "#22160512"],
    [1, "#000a"],
  ])
    grad.addColorStop(t, col);
  c.fillStyle = grad;
  c.fillRect(0, 0, width, 128);
  for (let i = 0; i < width * 2; i++) {
    c.fillStyle = rand() < 0.4 ? "#be8a5533" : "#170f0866";
    const y = rand() ** 3 * 95;
    c.fillRect(
      rand() * width,
      rand() < 0.6 ? 128 - y : y,
      1 + rand() ** 4 * 9,
      rand() * 3,
    );
  }
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map, roughness: 0.48, metalness: 0.16 });
}
function pack(root) {
  for (const geo of [box, cylinder]) {
    const pieces = root.children.filter((o) => o.geometry === geo);
    if (!pieces.length) continue;
    const mesh = new T.InstancedMesh(geo, material(0xffffff), pieces.length);
    pieces.forEach((p, i) => {
      p.updateMatrix();
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, p.material.color);
      root.remove(p);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
}
export const nodes = new Map();
let water;
export function clean(root = scene) {
  if (root === scene) {
    water?.dispose();
    water = null;
  }
  let list = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.material && ![...materials.values()].includes(o.material))
      list.add(o.material);
    if (o.geometry && ![box, cylinder, sphere].includes(o.geometry))
      o.geometry.dispose();
    if (o.shadow) o.shadow.dispose();
  });
  for (let m of list) {
    m.map?.dispose();
    m.dispose();
  }
  root.clear();
  if (root === scene) nodes.clear();
}
export function build(g) {
  clean();
  camera.clear();
  let w = g.w,
    n = w.n,
    batches = new Map(),
    faces = new Map(),
    pipes = new Map();
  const up = new T.Vector3(0, 1, 0);
  water = flood(w, scene, noise);
  function rod(c, a, b, d) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a));
    dummy.position.set(...a).addScaledVector(dir, 0.5);
    dummy.scale.set(d, dir.length() + 0.001, d);
    dummy.quaternion.setFromUnitVectors(up, dir.normalize());
    dummy.updateMatrix();
    const list = pipes.get(c) || [];
    list.push(dummy.matrix.clone());
    pipes.set(c, list);
  }
  function block(c, x, y, z, a, b, d, angle = 0) {
    let set = batches;
    if (c.text || c.userData?.paper) {
      const sin = Math.sin(angle),
        cos = Math.cos(angle);
      const at = (u, v, t) => [
        x + cos * u + sin * t,
        y + v,
        z - sin * u + cos * t,
      ];
      if (c.text) {
        const lift = d / 2;
        block(0x2e302a, ...at(0, 0, -0.002), a, b, d, angle);
        block(0x827c68, ...at(0, 0, lift), a - 0.006, b - 0.006, 0.006, angle);
        for (const s of [-1, 1]) {
          const u = s * (a * 0.5 - b * 0.183);
          rod(0x242521, at(u, 0, lift), at(u, 0, lift + 0.006), b * 0.109);
          rod(
            0xafa68d,
            at(u, 0, lift + 0.006),
            at(u, 0, lift + 0.011),
            b * 0.074,
          );
        }
        c = enamel(c, a / b);
        a -= 0.012;
        b -= 0.012;
      }
      x += sin * (d / 2 + 0.004);
      z += cos * (d / 2 + 0.004);
      d = 1;
      set = faces;
    }
    let batch = set.get(c) || [];
    dummy.position.set(x, y, z);
    dummy.scale.set(a, b, d);
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    batch.push(dummy.matrix.clone());
    set.set(c, batch);
  }
  let iron = 0x423f39,
    rust = 0x94452b,
    paint = 0x355b53;
  const wall = surface(w, true, g.floor),
    slab = surface(w, false, g.floor);
  const {service}=floorPlan(w);
  let steelDeck;
  repairs(w,scene);
  if(w.top && w.arrival){
    // Leave the last stair bay open all the way through the roof slab.
    const {x,z}=w.point(w.start+w.n);
    block(slab,n-1,-.082,z/2-1,2*n,.164,z);
    block(slab,n-1,-.082,z+2,2*n,.164,2);
    block(slab,x/2-1,-.082,z,x,.164,2);
    block(slab,n+x/2,-.082,z,2*n-x-2,.164,2);
    for(let i=0;i<6;i++){
      const top=-.16*i,edge=z-1+i/3;
      block(iron,x,top-.085,edge+1/6,2,.17,1/3);
      block(rust,x,top+.003,edge+.3,1.93,.009,.05);
    }
    block(iron,x,-.46,z+.983,2,1,.04);
    for(const side of [-1,1])block(iron,x+side*.977,-.46,z,.046,1,2);
  }else block(slab, n - 1, -0.082, n - 1, n * 2, 0.164, n * 2);
  if (!w.top) {
    // The last column is solid masonry except where the stair cores penetrate it.
    const width = n * 2 - (w.stairs.length ? 2 : 0);
    block(slab, width / 2 - 1, 3.35, n - 1, width, 0.15, n * 2);
  }
  for (let i = 0; i < n * n; i++) {
    const { x, z } = w.point(i);
    if ((service.has(i) && !(w.top && i===w.start+w.n)) || w.grid[i] === 2) {
      block((steelDeck ??= decking()), x, 0.003, z, 2, 0.006, 2);
      for (let dx of [-0.84, 0.84]) {
        block(iron, x + dx, 0.009, z, 0.055, 0.012, 2);
        for (let dz of [-0.78, 0, 0.78])
          block(0x828480, x + dx, 0.018, z + dz, 0.027, 0.009, 0.027);
      }
    }
    if (w.grid[i] === 1) {
      if (w.stairs.some((a) => i === a.i + 2)) continue;
      if (
        [1, -1, n, -n].some((k) => w.grid[i + k] !== 1 && w.grid[i + k] != null)
      )
        block(wall, x, w.top ? 0.65 : 1.65, z, 2, w.top ? 1.3 : 3.3, 2);
    } else if (w.grid[i] === 2) {
      duct(x, z, wall, block, rod);
    }
  }
  if (!g.practice) plant(g, block, rod, sign);
  for (const a of w.props) crate(a, block, rod);
  for (let a of w.hides) {
    const { x, z } = a;
    if (a.table) {
      block(iron, x, 0.827, z, 0.76, 0.096, 1.06);
      block(0x8d795f, x, 0.883, z, 0.77, 0.02, 1.07);
      for (let s of [-1, 1]) {
        for (let k of [-1, 1])
          block(paint, x + s * 0.31, 0.4, z + k * 0.462, 0.063, 0.8, 0.067);
        block(paint, x, 0.34, z + s * 0.462, 0.686, 0.044, 0.039);
        block(paint, x + s * 0.319, 0.712, z, 0.057, 0.159, 1);
      }
      // Folded apron and adjustable levelling feet.
      for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
          const u = x + s * 0.31,
            v = z + k * 0.462;
          rod(iron, [u, 0, v], [u, 0.056, v], 0.092);
          block(iron, u, 0.094, v, 0.075, 0.092, 0.078);
          rod(iron, [u, 0.56, v], [x + s * 0.131, 0.8, v], 0.037);
          rod(0x8e8875, [u, 0.717, v], [x + s * 0.359, 0.717, v], 0.027);
        }
        block(iron, x, 0.762, z + s * 0.5, 0.752, 0.061, 0.043);
        block(0xa58c69, x, 0.891, z + s * 0.499, 0.742, 0.009, 0.023);
      }
      block(0x665947, x + 0.37, 0.65, z - 0.301, 0.022, 0.362, 0.366);
      block(0x665947, x + 0.203, 0.902, z - 0.301, 0.36, 0.017, 0.366);
      block(iron, x - 0.33, 0.17, z, 0.061, 0.077, 0.98);
    } else {
      block(iron, x - 0.36, 1.1, z, 0.04, 2.2, 1.055);
      for (let side of [-1, 1]) {
        block(paint, x, 1.1, z + side * 0.51, 0.757, 2.2, 0.038);
        block(iron, x + 0.35, 1.1, z + side * 0.468, 0.05, 2.2, 0.067);
      }
      for (let y of [0.06, 2.166])
        block(iron, x, y, z, 0.75, 0.062, 1.015);
      // Recess the shelf behind the swinging leaves.
      block(iron, x - 0.035, 1.94, z, 0.666, 0.032, 1.015);
      block(0x252822, x + 0.326, 0.051, z, 0.071, 0.102, 0.902);
      block(paint, x, 2.185, z, 0.775, 0.046, 1.072);
      block(paint, x + 0.36, 2.131, z, 0.05, 0.077, 1.047);
      for (const s of [-1, 1]) {
        block(0x202520, x + 0.318, 1.093, z + s * 0.444, 0.062, 2.023, 0.022);
        for (const y of [0.238, 1.078, 1.944]) {
          rod(
            iron,
            [x + 0.375, y - 0.077, z + s * 0.448],
            [x + 0.375, y + 0.077, z + s * 0.448],
            0.037,
          );
          rod(
            0x887d66,
            [x + 0.375, y - 0.022, z + s * 0.448],
            [x + 0.375, y + 0.022, z + s * 0.448],
            0.042,
          );
        }
      }
      // Two narrow leaves open out along the cheeks. The louvres have real gaps.
      const pair = [];
      for (let s of [-1, 1]) {
        const o = group();
        pair.push(o);
        o.position.set(x + 0.346, 0, z + s * 0.445);
        const leaf = (
          c,
          y,
          h,
          width = 0.436,
          offset = 0.22,
          depth = 0.028,
          dx = 0,
        ) => part(o, c, dx, y, -s * offset, depth, h, width);
        leaf(paint, 0.696, 1.252);
        leaf(paint, 1.898, 0.516);
        // Full-height folded stiles close both ends of each louvre slot.
        for (const u of [0.026, 0.414]) {
          leaf(paint, 1.101, 2.053, 0.046, u, 0.032);
          leaf(
            iron,
            1.482,
            0.366,
            0.017,
            u < 0.2 ? 0.046 : 0.394,
            0.051,
            0.003,
          );
          leaf(
            0x698076,
            1.481,
            0.353,
            0.006,
            u < 0.2 ? 0.054 : 0.386,
            0.009,
            0.031,
          );
        }
        for (const y of [1.315, 1.648])
          leaf(iron, y, 0.027, 0.364, 0.22, 0.051, 0.003);
        for (let k = 0; k < 6; k++) {
          const y = 1.346 + 0.054 * k;
          leaf(0x4a655e, y, 0.013, 0.342, 0.22, 0.052).rotation.z = -0.36;
          leaf(iron, y - 0.011, 0.012, 0.342, 0.22, 0.011, 0.022);
        }
        leaf(iron, 0.623, 0.872, 0.276, 0.192, 0.009, 0.015);
        leaf(paint, 0.623, 0.851, 0.257, 0.192, 0.009, 0.021);
        for (let j = 0; j < 4; j++) {
          leaf(0x192222, 0.296 + j * 0.051, 0.023, 0.196, 0.192, 0.011, 0.031);
          leaf(
            0x557268,
            0.31 + j * 0.051,
            0.015,
            0.209,
            0.192,
            0.02,
            0.034,
          ).rotation.z = -0.25;
        }
        leaf(iron, 1.077, 0.279, 0.072, 0.375, 0.022, 0.023);
        for (const y of [1.02, 1.172])
          leaf(0x8c744e, y, 0.024, 0.024, 0.375, 0.071, 0.052);
        part(
          o,
          0xab905e,
          0.082,
          1.096,
          -s * 0.375,
          0.023,
          0.172,
          0.023,
          "tube",
        );
        part(
          o,
          0xb7a57f,
          0.039,
          0.976,
          -s * 0.375,
          0.031,
          0.018,
          0.031,
          "tube",
          Math.PI / 2,
        );
        leaf(0x252828, 0.976, 0.017, 0.005, 0.375, 0.006, 0.049);
        leaf(iron, 1.846, 0.104, 0.223, 0.22, 0.016, 0.02);
        leaf(0xb7ac90, 1.846, 0.072, 0.184, 0.22, 0.009, 0.031);
        for (let j = 0; j < 4; j++)
          leaf(0x574c37, 1.846, 0.025, 0.009, 0.183 + j * 0.019, 0.004, 0.037);
      }
      for (const leaf of pair) pack(leaf);
      nodes.set(a, pair);
    }
  }
  for (let a of Object.values(w.doors)) {
    let o = group();
    nodes.set(a, o);
    o.position.set(a.x, 0, a.z - 0.92);
    doorModel(a, o, part, block, rod, wall);
    pack(o);
  }
  if (g.practice) construct(g, scene, block, part, sign);
  else {
    landings(g, {
      block,
      rod,
      part,
      group,
      pack,
      nodes,
      label: sign,
      wall,
      deck: steelDeck,
    });
    if (!w.top) {
      const a = w.point(w.start);
      block(
        sign("ЭТАЖ " + String(g.floor).padStart(2, "0")),
        a.x - 0.982,
        1.63,
        a.z - 2.55,
        1.12,
        0.282,
        0.043,
        Math.PI / 2,
      );
    }
  }
  if (w.top) {
    let { x, z } = w.beacon;
    for (let k = 0; k < 4; k++)
      block(iron, x - 2 + k * 1.4, 2, z - 1, 0.09, 4, 0.09);
    block(0x6e5c45, x, 3.65, z, 5, 0.18, 3.6);
    block(iron, x, 1.72, z - 1.22, 5, 3.44, 0.16);
    block(rust, x, 0.72, z, 1.2, 1.44, 0.9);
    block(iron, x, 3.2, z, 0.085, 4, 0.085);
    for (let j = 0; j < 5; j++)
      block(iron, x, 4.8 - j * 0.24, z, 1.3 - j * 0.2, 0.03, 0.04);
    block(sign("СИГНАЛ"), x, 1, z + 0.46, 1, 0.26, 0.05);
  }
  for (const [set, geo] of [
    [batches, box],
    [pipes, cylinder],
    [faces, new T.PlaneGeometry()],
  ]) {
    // Group painted pieces spatially. A short-range light can skip whole sections.
    const chunks = new Map();
    for (const [c, list] of set) {
      const painted = typeof c === "number";
      const color = painted ? new T.Color(c) : null;
      for (const matrix of list) {
        const e = matrix.elements;
        const key = painted
          ? Math.floor(e[12] / 14) + ":" + Math.floor(e[14] / 14)
          : c;
        if (!chunks.has(key)) chunks.set(key, []);
        chunks.get(key).push({ matrix, color });
      }
    }
    for (const [k, list] of chunks) {
      const mesh = new T.InstancedMesh(
        geo,
        typeof k === "string" ? material(0xffffff) : k,
        list.length,
      );
      list.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (color) mesh.setColorAt(i, color);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}
export function updateWorld(g) {
  water.update(g);
  if (g.practice) lightBasement(g);
  if (g.w.arrival) {
    const leaf = nodes.get(g.w.arrival),
      k = g.w.arrival.open;
    leaf.visible = k < 1;
    leaf.position.y = 2.48 * k;
  }
  let p = g.p,
    t = g.t;
  for (let a of Object.values(g.w.doors)) {
    const node = nodes.get(a);
    node.visible = Math.hypot(a.x - p.x, a.z - p.z) < (g.practice ? 14 : 8);
    node.rotation.y = a.swing ?? (a.open ? 1.54 : 0);
  }
  for (let a of g.w.hides)
    if (!a.table) {
      const pair = nodes.get(a);
      pair[0].visible = pair[1].visible =
        Math.hypot(a.x - p.x, a.z - p.z) < (g.practice ? 14 : 8);
      pair[0].rotation.y = (a.swing || 0) * 1.51;
      pair[1].rotation.y = -(a.swing || 0) * 1.51;
    }
  let tremor =
    (p.bpm > 150 ? 0.012 : 0) + (p.bleed && !(p.pain > t) ? 0.006 : 0);
  camera.position.set(
    p.x,
    g.w.rise(p) +
      (p.eyeHeight ?? 1.49) +
      (p.hidden ? 0 : Math.sin(p.distance * 7.55) * 0.017) +
      p.lung * 0.006,
    p.z,
  );
  camera.rotation.set(
    p.pitch + Math.sin(t * 29) * tremor,
    p.yaw + Math.sin(t * 35) * tremor,
    Math.sin(t * 2) * Math.min(p.dizzy, (5 - p.dizzy) * 8) * 0.009,
    "YXZ",
  );
}
