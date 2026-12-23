import { clamp } from "../core/base.js";
import { gait } from "../data/monsters.js";
import { ductHalf } from "../world/stairs.js";

// Rectangular decomposition of the walkable union. Obstacles inside a polygon
// are subtracted by clearance(), including the real swept door leaf at runtime.
const layouts = new WeakMap();
export function layout(w) {
  const old = layouts.get(w);
  if (old && old.boxes === w.solids && old.count === w.solids?.length)
    return old;
  const { n, grid } = w,
    polygons = [],
    region = new Int16Array(n * n).fill(-1),
    near = [];
  const kind = (i) => (w.doors[i] ? -2 : grid[i] === 2 ? -3 : w.zone[i]);
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === 1 || region[i] !== -1) continue;
    const v = kind(i),
      same = (j) =>
        grid[j] != null && grid[j] !== 1 && region[j] === -1 && kind(j) === v;
    let dx = 1,
      dz = 1;
    if (v !== -2) {
      while (same(i + dx) && (i + dx) % n) dx++;
      outer: while (true) {
        for (let x = 0; x < dx; x++) if (!same(i + dz * n + x)) break outer;
        dz++;
      }
    }
    for (let z = 0; z < dz; z++)
      for (let x = 0; x < dx; x++) region[i + z * n + x] = polygons.length;
    polygons.push({
      x: (i % n) * 2 - 1,
      z: Math.floor(i / n) * 2 - 1,
      width: dx * 2,
      depth: dz * 2,
      kind: v,
    });
  }
  function insert(b) {
    const [x, z, u, v] = b;
    for (
      let j = Math.round((z - v - 1.25) / 2);
      j <= Math.round((z + v + 1.25) / 2);
      j++
    )
      for (
        let i = Math.round((x - u - 1.25) / 2);
        i <= Math.round((x + u + 1.25) / 2);
        i++
      )
        (near[j * n + i] ??= []).push(b);
  }
  for (let i = 0; i < grid.length; i++) {
    const x = (i % n) * 2,
      z = Math.floor(i / n) * 2;
    if (grid[i] === 1) insert([x, z, 1, 1, 0]);
    if (grid[i] === 2) insert([x, z, 1, 1, 2]);
    if (w.doors[i]) insert([x, z, 1, 1, 3, w.doors[i]]);
  }
  for (const b of w.solids || []) insert([...b.slice(0, 4), 1]);
  const result = {
    near,
    region,
    polygons,
    boxes: w.solids,
    count: w.solids?.length,
  };
  layouts.set(w, result);
  return result;
}
export function passable(w, i, k) {
  return (
    (w.grid[i] === 0 || (w.grid[i] === 2 && gait[k].canVent)) &&
    (!w.doors[i]?.lock || k === 4) &&
    !(w.extra && (i === w.exit + 1 || i === w.extra + 1))
  );
}

// Minimum signed distance to the closest obstacle. Optional normal is used for
// wall forces and frictionless sliding. A vent folds the limbs against the body.
export function clearance(w, k, x, z, normal, live = false) {
  const i = w.cell(x, z),
    g = gait[k],
    near = layout(w).near[i];
  let gap = 2,
    nx = 0,
    nz = 0;
  if (i < 0 || w.grid[i] == null) return -2;
  const folded = g.canVent && w.vent({ x, z });
  const radius = folded ? Math.min(g.radius, ductHalf - 0.055) : g.radius;
  if (near)
    for (let j = 0; j < near.length; j++) {
      const b = near[j],
        type = b[4];
      if (type === 1 && k === 5) continue;
      let dx = x - b[0],
        dz = z - b[1],
        u = b[2],
        v = b[3],
        r = radius;
      if (type === 3) {
        if (k === 4 || k === 6) continue;
        const d = b[5];
        if (!live && !d.lock) continue;
        const a = live ? (d.swing ?? (d.open ? 1.54 : 0)) : 0,
          s = Math.sin(a),
          c = Math.cos(a);
        dz += 0.92;
        const along = clamp(dx * s + dz * c, 0, 1.84);
        dx -= s * along;
        dz -= c * along;
        u = v = 0;
        r += 0.04;
      }
      if (type === 2 && g.canVent) {
        // Two solid jambs. Approach the mouth on axis rather than allowing
        // a lateral jump when the centre crosses the threshold.
        u = (1 - ductHalf) / 2;
        dx -= (dx >= 0 ? 1 : -1) * (ductHalf + u);
        r = Math.min(r, ductHalf - 0.055);
      }
      const ax = Math.abs(dx) - u,
        az = Math.abs(dz) - v;
      if (ax > gap + r || az > gap + r) continue;
      let d,
        sx = 0,
        sz = 0;
      if (ax > 0 && az > 0) {
        const l = Math.sqrt(ax * ax + az * az);
        d = l;
        sx = (Math.sign(dx) * ax) / l;
        sz = (Math.sign(dz) * az) / l;
      } else if (ax > az) {
        d = ax;
        sx = dx < 0 ? -1 : 1;
      } else {
        d = az;
        sz = dz < 0 ? -1 : 1;
      }
      if (d - r < gap) {
        gap = d - r;
        nx = sx;
        nz = sz;
      }
    }
  if (normal) {
    normal.x = nx;
    normal.z = nz;
  }
  return gap;
}
export function segment(w, k, a, b) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    n = Math.ceil(Math.hypot(dx, dz) / 0.21);
  for (let j = 1; j <= n; j++) {
    const x = a.x + (dx * j) / n,
      z = a.z + (dz * j) / n;
    if (!passable(w, w.cell(x, z), k) || clearance(w, k, x, z) < -0.0001)
      return false;
  }
  return true;
}
export function safe(w, k, p) {
  let x = p.x,
    z = p.z;
  const normal = {};
  for (let j = 0; j < 6; j++) {
    const d = clearance(w, k, x, z, normal);
    if (d >= 0 && passable(w, w.cell(x, z), k)) return { x, z };
    if (d >= 0 || !Number.isFinite(normal.x)) break;
    x += normal.x * (0.015 - d);
    z += normal.z * (0.015 - d);
  }
  return null;
}
export function anchor(w, k, p) {
  const direct = safe(w, k, p);
  if (direct) return direct;
  const i = w.index(p);
  for (const delta of [0, 1, -1, w.n, -w.n]) {
    if (!passable(w, i + delta, k)) continue;
    const alt = safe(w, k, w.point(i + delta));
    if (alt) return alt;
  }
  return null;
}
