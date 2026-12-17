import * as T from "three";
import { random } from "../core/base.js";
import { floorPlan, plankHeight, plateHeight } from "../world/floor.js";
import { repairMaterial } from "./surfaces.js";

// Bake all static repairs into three meshes, with independent face normals.
// Points are [x,z,height]. UVs measure metres in the board's grain direction.
function batch() {
  const pos = [],
    colors = [],
    uv = [];
  let c = 1,
    s = 0,
    shift = 0;
  function vertex([x, z, y], color) {
    pos.push(x, y, z);
    colors.push(...color);
    uv.push(x * c - z * s + shift, x * s + z * c);
  }
  function triangle(a, b, d, color, second = color, third = color) {
    vertex(a, color);
    vertex(d, third);
    vertex(b, second);
  }
  function strip(lower, upper, base, top = base) {
    for (let i = 0; i < lower.length; i++) {
      const j = (i + 1) % lower.length;
      triangle(lower[i], lower[j], upper[j], base, base, top);
      triangle(lower[i], upper[j], upper[i], base, top, top);
    }
  }
  return {
    triangle,
    strip,
    orient(a, b) {
      c = Math.cos(a);
      s = Math.sin(a);
      shift = b;
    },
    finish(scene, name, type) {
      if (!pos.length) return;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      const mesh = new T.Mesh(geo, repairMaterial(type));
      mesh.name = name;
      mesh.receiveShadow = true;
      scene.add(mesh);
    },
  };
}
const tint = (color, k) => color.map((v) => v * k);
const concrete = [0.225, 0.207, 0.175],
  charcoal = [0.024, 0.018, 0.013];
const level = (poly, y) => poly.map(([x, z]) => [x, z, y]);
function plank(board, r, wood, stone) {
  const { outline, angle, tone, nails } = board;
  const top = level(outline, plankHeight);
  const brown = tint([0.233, 0.131, 0.064], 0.65 + 0.55 * tone);
  wood.orient(angle, r() * 47);
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(
    outline.map(([x, z]) => new T.Vector2(x, z)),
    [],
  ))
    wood.triangle(top[a], top[b], top[c], brown);
  // Worn arrises. Cut a small chamfer between the pale edge and dark sides.
  const middle = outline.reduce(
    ([x, z], [a, b]) => [x + a / outline.length, z + b / outline.length],
    [0, 0],
  );
  const bevel = outline.map(([x, z]) => {
    const dx = x - middle[0],
      dz = z - middle[1];
    const side = Math.sign(dx * Math.cos(angle) - dz * Math.sin(angle));
    return [
      x + 0.003 * side * Math.cos(angle),
      z - 0.003 * side * Math.sin(angle),
      plankHeight - 0.004,
    ];
  });
  wood.strip(level(bevel, 0), bevel, charcoal, tint(brown, 0.46));
  wood.strip(bevel, top, tint(brown, 0.8), tint(brown, 1.42));
  for (const [x, z] of nails) {
    const y = plankHeight + 0.0006;
    const ring = Array.from({ length: 7 }, (_, i) => [
      x + Math.cos(i * 0.8976) * 0.014,
      z + Math.sin(i * 0.8976) * 0.014,
      y,
    ]);
    const head = ring.map(([a, b]) => [
      x + (a - x) * 0.56,
      z + (b - z) * 0.56,
      y + 0.001,
    ]);
    stone.strip(ring, head, [0.068, 0.022, 0.007], charcoal);
    for (let i = 0; i < 7; i++)
      stone.triangle(
        [x, z, y + 0.003],
        head[i],
        head[(i + 1) % 7],
        [0.14, 0.127, 0.097],
      );
  }
}

function chip(stone, x, z, size, y, r) {
  const col = tint(concrete, 0.43 + r() * 0.83);
  const angle = r() * 6.28,
    height = size * (0.18 + r() * 0.38);
  const base = [],
    top = [];
  for (let i = 0; i < 5; i++) {
    const a = angle + i * 1.257,
      dx = Math.cos(a) * size * (0.6 + r() * 0.55),
      dz = Math.sin(a) * size * (0.46 + r() * 0.39);
    base.push([x + dx, z + dz, y]);
    top.push([x + dx * 0.64, z + dz * 0.7, y + height * (0.45 + r() * 0.5)]);
  }
  stone.strip(base, top, tint(col, 0.38), col);
  for (let i = 0; i < 5; i++)
    stone.triangle([x, z, y + height], top[i], top[(i + 1) % 5], col);
}

function crack(stone, x, z, angle, length, r) {
  let a = [x, z, 0.001],
    b = [x, z, 0.001];
  const count = 9 + Math.floor(r() * 8);
  for (let k = 0; k < count; k++) {
    const dir = angle + (r() - 0.5) * 1.95;
    const width = 0.008 * (1 - k / count) * (0.5 + r());
    x += (Math.cos(dir) * length) / count;
    z += (Math.sin(dir) * length) / count;
    const f = [
        x - Math.sin(angle) * width,
        z + Math.cos(angle) * width,
        0.0008,
      ],
      g = [x, z, 0.0008];
    stone.triangle(a, b, f, charcoal);
    stone.triangle(b, g, f, charcoal);
    a = f;
    b = g;
  }
}
function fracture(p, r, stone, metal) {
  const { x, z, rim, boards } = p,
    n = rim.length;
  const h = boards ? 0.0014 : plateHeight;
  const center = [x, z, h],
    base = level(rim, h);
  const tilt = (r() - 0.5) * 0.22 + (p.width > p.depth ? Math.PI / 2 : 0);
  metal.orient(
    tilt,
    z * Math.sin(tilt) - x * Math.cos(tilt) + 0.19 + r() * 0.28,
  );
  const bevel = [],
    lip = [],
    outer = [];
  const oxide = [0.077, 0.032, 0.014];
  const plate = [0.096, 0.127, 0.139];
  const shade = boards ? [0.008, 0.006, 0.004] : plate;
  for (let i = 0; i < n; i++) {
    const [u, v] = rim[i];
    const angle = Math.atan2(v - z, u - x),
      dx = Math.cos(angle),
      dz = Math.sin(angle);
    const out = (dist, y) => [u + dx * dist, v + dz * dist, y];
    const y = 0.009 + r() * 0.019;
    bevel.push(out(0.004 + r() * 0.014, y * 0.63));
    lip.push(out(0.021 + r() * 0.038, y));
    outer.push(out(0.077 + r() * 0.109, -0.003));
    const j = (i + 1) % n;
    const sheet = boards ? stone : metal;
    const inset = ([a, b]) => [a + (x - a) * 0.16, b + (z - b) * 0.16, h];
    const m = inset(base[i]),
      l = inset(base[j]);
    sheet.triangle(center, m, l, shade);
    const edge = boards ? charcoal : tint(oxide, 0.38 + r() * 0.68);
    sheet.triangle(m, base[i], base[j], shade, edge, edge);
    sheet.triangle(m, base[j], l, shade, edge, shade);
    if (r() < 0.045) crack(stone, u, v, angle, 0.21 + r() * 0.58, r);
    if (r() < 0.47) {
      const offset = (r() - 0.36) * 0.45;
      const [a, b] = out(offset);
      chip(
        stone,
        a,
        b,
        0.01 + r() ** 2 * 0.052,
        offset < 0 ? h - 0.0005 : 0,
        r,
      );
    }
  }
  stone.strip(base, bevel, charcoal, tint(concrete, 0.34));
  stone.strip(bevel, lip, tint(concrete, 0.49), tint(concrete, 1.04));
  stone.strip(lip, outer, tint(concrete, 0.77), tint(concrete, 0.57));
}
export function repairs(w, scene) {
  const stone = batch(),
    metal = batch(),
    wood = batch();
  for (const p of floorPlan(w).patches) {
    const r = random(p.seed + 414);
    fracture(p, r, stone, metal);
    if (p.boards) for (const b of p.boards) plank(b, r, wood, stone);
  }
  stone.finish(scene, "Spalled screed", "stone");
  wood.finish(scene, "Timber repairs", "wood");
  metal.finish(scene, "Exposed tread plate", "steel");
}
