import { plant } from "./plant.js";
import { surface } from "./surfaces.js";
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
      outgoingLight*=mix(.007,1.,smoothstep(.47,.88,length(vViewPosition)));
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
export const nodes = new Map();
export function clean(root = scene) {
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
    pipes = new Map();
  const up = new T.Vector3(0, 1, 0);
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
    let batch = batches.get(c) || [];
    dummy.position.set(x, y, z);
    dummy.scale.set(a, b, d);
    dummy.rotation.set(0, angle, 0);
    dummy.updateMatrix();
    batch.push(dummy.matrix.clone());
    batches.set(c, batch);
  }
  let iron = 0x423f39,
    rust = 0x94452b,
    paint = 0x355b53;
  let floorLabel = label("ЭТАЖ " + String(g.floor).padStart(2, "0")),
    arrow = label(
      g.floor === g.roof - 1 ? "ВЫХОД НА КРОВЛЮ" : "ЛЕСТНИЦА",
      "#ffd691",
    );
  const wall = surface(w, true, g.floor),
    slab = surface(w, false, g.floor);
  block(slab, n - 1, -0.082, n - 1, n * 2, 0.164, n * 2);
  if (!w.top) block(slab, n - 1, 3.35, n - 1, n * 2, 0.15, n * 2);
  for (let i = 0; i < n * n; i++) {
    const { x, z } = w.point(i);
    if (w.grid[i] === 0 && w.zone[i] === 2) {
      for (let k = 0; k < 10; k++) {
        block(
          [0x74513c, 0x835f42, 0x644739][(k + 3 * i + Math.floor(i / 7)) % 3],
          x - 0.9 + k * 0.2,
          0.006,
          z,
          0.196,
          0.012,
          2,
        );
      }
    }
    if ((w.grid[i] === 0 && w.zone[i] === 0) || w.grid[i] === 2) {
      block(0x465053, x, 0.003, z, 2, 0.006, 2);
      for (let dx of [-0.84, 0.84]) {
        block(iron, x + dx, 0.009, z, 0.055, 0.012, 2);
        for (let dz of [-0.78, 0, 0.78])
          block(0x828480, x + dx, 0.018, z + dz, 0.027, 0.009, 0.027);
      }
    }
    if (w.grid[i] === 1) {
      if (
        [1, -1, n, -n].some((k) => w.grid[i + k] !== 1 && w.grid[i + k] != null)
      )
        block(wall, x, w.top ? 0.65 : 1.65, z, 2, w.top ? 1.3 : 3.3, 2);
    } else if (w.grid[i] === 2) {
      block(iron, x, 2.16, z, 2, 2.22, 2);
      for (let side of [-1, 1])
        block(iron, x + side * 0.938, 0.52, z, 0.124, 1.04, 2);
    }
  }
  if (!g.practice) plant(g, block, rod, label);
  for (let a of w.props) {
    block(0x725639, a.x, 0.35, a.z, 0.45, 0.7, 0.67);
    for (let k of [-1, 1]) {
      block(0x493e32, a.x + 0.226, 0.35, a.z + k * 0.292, 0.037, 0.71, 0.052);
      block(
        0x977555,
        a.x + 0.11,
        0.701,
        a.z + k * 0.19,
        0.129,
        0.018,
        0.224,
        0.12,
      );
    }
    block(0x9a8d74, a.x + 0.227, 0.41, a.z, 0.016, 0.118, 0.28);
    for (let j of [0.08, 0.6]) block(iron, a.x, j, a.z, 0.49, 0.06, 0.71);
  }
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
      block(0x665947, x + 0.37, 0.65, z - 0.301, 0.022, 0.362, 0.366);
      block(0x665947, x + 0.203, 0.902, z - 0.301, 0.36, 0.017, 0.366);
      block(iron, x - 0.33, 0.17, z, 0.061, 0.077, 0.98);
    } else {
      block(iron, x - 0.36, 1.1, z, 0.04, 2.2, 1.055);
      for (let side of [-1, 1]) {
        block(paint, x, 1.1, z + side * 0.51, 0.757, 2.2, 0.038);
        block(iron, x + 0.35, 1.1, z + side * 0.468, 0.05, 2.2, 0.067);
      }
      for (let y of [0.06, 1.94, 2.166])
        block(iron, x, y, z, 0.75, 0.062, 1.015);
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
        for (let k = 0; k <= 5; k++)
          leaf(iron, 1.324 + k * 0.063, 0.019, 0.437, 0.22, 0.044).rotation.z =
            -0.18;
        leaf(iron, 1.094, 0.303, 0.052, 0.383, 0.049, 0.027);
        leaf(0xd4ab66, 1.11, 0.164, 0.022, 0.383, 0.055, 0.062);
        leaf(0xb7ac90, 1.81, 0.089, 0.22, 0.22, 0.012, 0.019);
        leaf(0x282928, 1.809, 0.038, 0.159, 0.22, 0.014, 0.023);
        for (let y of [0.205, 1.935])
          leaf(iron, y, 0.135, 0.024, 0.012, 0.052, 0.02);
      }
      for (const leaf of pair) {
        const panels = new T.InstancedMesh(
          box,
          material(0xffffff),
          leaf.children.length,
        );
        leaf.children.forEach((part, i) => {
          part.updateMatrix();
          panels.setMatrixAt(i, part.matrix);
          panels.setColorAt(i, part.material.color);
        });
        panels.castShadow = panels.receiveShadow = true;
        leaf.clear();
        leaf.add(panels);
      }
      nodes.set(a, pair);
    }
  }
  for (let a of Object.values(w.doors)) {
    let o = group();
    nodes.set(a, o);
    o.position.set(a.x, 0, a.z - 0.92);
    part(o, a.lock ? rust : paint, 0, 1.2, 0.92, 0.12, 2.4, 1.84);
    part(o, 0xddb85a, 0.01, 1, 1.6, 0.34, 0.09, 0.18);
    for (let y of [0.14, 1.17, 2.26])
      part(o, iron, 0, y, 0.006, 0.174, 0.218, 0.174, "tube");
    for (let side of [-1, 1]) {
      block(iron, a.x, 1.2, a.z + side * 0.965, 0.245, 2.4, 0.07);
      part(o, iron, side * 0.069, 1.26, 0.92, 0.029, 1.91, 1.47);
      part(
        o,
        a.lock ? rust : paint,
        side * 0.091,
        1.26,
        0.92,
        0.023,
        1.82,
        1.382,
      );
      for (let k = 0; k < 4; k++)
        part(
          o,
          0x252827,
          side * 0.109,
          0.52 + k * 0.079,
          0.92,
          0.035,
          0.043,
          0.986,
        );
      part(o, 0xc6ac76, side * 0.103, 1.64, 0.92, 0.024, 0.125, 1.36);
      if (a.lock === 2) {
        part(o, 0x181c1c, side * 0.128, 1.27, 1.536, 0.079, 0.23, 0.144);
        part(o, 0xc9a351, side * 0.17, 1.28, 1.536, 0.009, 0.018, 0.109);
      }
    }
    block(iron, a.x, 2.83, a.z, 0.2, 0.86, 2);
  }
  if (g.practice) construct(g, scene, block, part, label);
  else if (!w.top) {
    let a = w.point(w.start);
    block(floorLabel, a.x - 0.954, 1.63, a.z - 2.55, 1.12, 0.282, 0.06, 1.57);
    for (let i of g.practice ? [] : [w.exit, w.extra]) {
      let { x, z } = w.point(i);
      for (let j = 0; j < 9; j++)
        block(
          i === w.exit ? 0xb6aa8d : rust,
          x,
          0.12 * j,
          z + 0.84 - j * 0.225,
          1.65,
          0.23,
          0.224,
        );
      for (let k of [-1, 1]) {
        rod(
          iron,
          [x + k * 0.82, 0.08, z + 0.83],
          [x + k * 0.82, 1.14, z + 0.83],
          0.054,
        );
        rod(
          rust,
          [x + k * 0.82, 1.14, z + 0.83],
          [x + k * 0.82, 2.09, z - 0.97],
          0.069,
        );
      }
      block(arrow, x, 2.3, z - 0.9, 1.58, 0.39, 0.08);
    }
  } else {
    let { x, z } = w.beacon;
    for (let k = 0; k < 4; k++)
      block(iron, x - 2 + k * 1.4, 2, z - 1, 0.09, 4, 0.09);
    block(0x6e5c45, x, 3.65, z, 5, 0.18, 3.6);
    block(iron, x, 1.72, z - 1.22, 5, 3.44, 0.16);
    block(rust, x, 0.72, z, 1.2, 1.44, 0.9);
    block(iron, x, 3.2, z, 0.085, 4, 0.085);
    for (let j = 0; j < 5; j++)
      block(iron, x, 4.8 - j * 0.24, z, 1.3 - j * 0.2, 0.03, 0.04);
    block(label("СИГНАЛ"), x, 1, z + 0.46, 1, 0.26, 0.05);
  }
  for (const [set, geo] of [
    [batches, box],
    [pipes, cylinder],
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
  if (g.practice) lightBasement(g);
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
