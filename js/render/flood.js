import { createWater } from "./water.js";
import { clamp } from "../core/base.js";

const level = 0.038;
const density = 16;

// A connected wet floor is a single wave field. Collect only exposed edges
// so ripples cross the two-metre map cells without hitting an invisible bank.
function basin(w, cells, noise) {
  let left = Infinity,
    right = -Infinity,
    near = Infinity,
    far = -Infinity;
  const banks = [];
  for (const i of cells) {
    const { x, z } = w.point(i);
    left = Math.min(left, x - 1);
    right = Math.max(right, x + 1);
    near = Math.min(near, z - 1);
    far = Math.max(far, z + 1);
    for (const d of [-1, 1]) {
      if (!cells.has(i + d) && w.grid[i + d] !== 1)
        banks.push([x + d, z, 0, 1]);
      if (!cells.has(i + d * w.n) && w.grid[i + d * w.n] !== 1)
        banks.push([x, z + d, 1, 0]);
    }
  }
  const width = right - left,
    length = far - near;
  function depthAt(x, z) {
    const i = w.cell(Math.min(x, right - 0.001), Math.min(z, far - 0.001));
    if (!cells.has(i)) return -0.01;
    let edge = 1;
    for (const [u, v, s, t] of banks)
      edge = Math.min(
        edge,
        Math.hypot(
          Math.max(0, Math.abs(x - u) - s),
          Math.max(0, Math.abs(z - v) - t),
        ),
      );
    const drift =
      0.5 +
      0.24 * Math.sin(5.2 * x + 2.7 * z) +
      0.17 * Math.sin(9 * z - 7 * x) +
      0.09 * Math.sin(26 * x + 14 * z);
    const depth =
      level *
      (0.93 +
        0.12 * Math.sin(3.1 * x + 1.6 * z) +
        0.08 * Math.sin(5 * z - 1.6 * x));
    return Math.min(depth, (edge - 0.03 - 0.17 * drift) * 0.24);
  }
  const pool = createWater({
    x: (left + right) / 2,
    z: (near + far) / 2,
    width,
    length,
    level,
    cellsX: width * density,
    cellsZ: length * density,
    depthAt,
    noise,
  });
  return { pool, left, right, near, far, actors: new Set(), awake: false };
}

export function flood(w, scene, noise) {
  const wet = new Set(),
    byCell = new Map(),
    basins = [];
  for (let i = 0; i < w.grid.length; i++)
    if (w.zone[i] === 4 && w.grid[i] === 0) wet.add(i);
  for (const first of wet) {
    const cells = new Set([first]);
    wet.delete(first);
    for (const i of cells)
      for (const d of [-1, 1, -w.n, w.n])
        if (wet.delete(i + d)) cells.add(i + d);
    const b = basin(w, cells, noise);
    basins.push(b);
    scene.add(b.pool.mesh);
    for (const i of cells) byCell.set(i, b);
  }
  w.splash = (x, z, radius, impact) => {
    const b = byCell.get(w.cell(x, z));
    if (b?.awake) b.pool.splash(x, z, radius, impact);
  };
  let last;
  function update(g) {
    const elapsed = g.t - (last ?? g.t);
    last = g.t;
    const { p } = g;
    for (const b of basins) {
      const { pool, left, right, near, far, actors } = b;
      const distance = Math.hypot(
        p.x - clamp(p.x, left, right),
        p.z - clamp(p.z, near, far),
      );
      pool.mesh.visible = p.hasLight && distance < 24;
      if (distance > 15) {
        if (b.awake) {
          pool.reset();
          actors.clear();
          b.awake = false;
        }
        continue;
      }
      b.awake = true;
      if (elapsed <= 0) continue;
      for (const a of actors) pool.removeBody(a);
      actors.clear();
      function contact(a, width, length, yaw) {
        if (
          a.x < left - 0.3 ||
          a.x > right + 0.3 ||
          a.z < near - 0.3 ||
          a.z > far + 0.3
        )
          return;
        actors.add(a);
        pool.setBody(a, {
          x: a.x,
          z: a.z,
          y: 0.1,
          height: 0.2,
          width,
          length,
          yaw,
        });
      }
      contact(p, 0.29, 0.22, p.yaw);
      for (const m of w.monsters)
        if (m.type !== 5) contact(m, 0.33, 0.32, m.heading);
      pool.update(elapsed);
    }
  }
  return {
    update,
    dispose() {
      delete w.splash;
      for (const { pool } of basins) pool.dispose();
    },
  };
}
