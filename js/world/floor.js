import { random } from "../core/base.js";

// Plan once per world, including restored saves. Only the original zones are saved.
const plans = new WeakMap();
export function floorPlan(w) {
  if (plans.has(w)) return plans.get(w);
  const patches = [],
    nearby = new Map(),
    service = new Set();
  for (const a of w.stairs || []) service.add(a.i + 1);
  if (w.arrival) service.add(w.start + w.n);
  const n = w.n,
    used = new Set();
  let seed = 1347;
  for (const z of w.zone) seed = Math.imul(seed ^ (z + 11), 16777619);
  for (let i = 0; i < w.grid.length; i++) {
    const type = w.zone[i];
    if (type !== 0 && type !== 2) continue;
    const free = (j) =>
      w.grid[j] === 0 && w.zone[j] === type && !used.has(j) && !service.has(j);
    if (!free(i)) continue;
    // Join the floor of a room or a corridor before cutting any boards or edges.
    let width = 1,
      depth = 1;
    while ((i % n) + width < n && free(i + width)) width++;
    rows: while (true) {
      for (let k = 0; k < width; k++) if (!free(i + depth * n + k)) break rows;
      depth++;
    }
    const p = w.point(i);
    const patch = {
      x: p.x + width - 1,
      z: p.z + depth - 1,
      width,
      depth,
      type,
      seed: seed ^ Math.imul(i, 73856093),
    };
    shapePatch(patch);
    patches.push(patch);
    for (let v = -1; v <= depth; v++)
      for (let u = -1; u <= width; u++) {
        const index = i + v * n + u;
        if (u >= 0 && u < width && v >= 0 && v < depth) used.add(index);
        if (!nearby.has(index)) nearby.set(index, []);
        nearby.get(index).push(patch);
      }
  }
  const plan = { patches, nearby, service };
  plans.set(w, plan);
  return plan;
}

function shapePatch(p) {
  const r = random(p.seed),
    wood = p.type === 2;
  const { width: w, depth: d } = p;
  // Radial contour of the spalled screed. The low frequencies remove the
  // square silhouette, finer breaks form individual facets of the lip.
  const a = w - (wood ? 0.26 : 0.07),
    b = d - (wood ? 0.26 : 0.07);
  const phase = r() * 6.28,
    power = 2.3 + r() * 2.2;
  const n = Math.ceil((w + d) * (wood ? 34 : 101));
  const detail = random(p.seed ^ 797);
  let displacement = 0;
  p.rim = [];
  for (let k = 0; k < n; k++) {
    const t = (k * 2 * Math.PI) / n;
    const u = Math.cos(t),
      v = Math.sin(t);
    const radius =
      (Math.abs(u) ** power + Math.abs(v) ** power) ** (-1 / power);
    displacement = 0.78 * displacement + (detail() - 0.5) * 0.084;
    const offset =
      0.097 * Math.sin(3 * t + phase) +
      0.067 * Math.sin(7 * t - phase * 3) +
      0.041 * Math.sin(16 * t + phase) +
      displacement +
      (r() - 0.5) * 0.038;
    // Keep vertices on ordered rays, even on a long and narrow corridor.
    // Broad steel patches can span a widened gallery. Keep the centre
    // of each covered cell inside the rim even at the four corners.
    const core = wood
      ? 0
      : Math.min((w - 0.85) / Math.abs(u * a), (d - 0.85) / Math.abs(v * b));
    const scale = Math.max(core, radius + offset / Math.hypot(u * a, v * b));
    p.rim.push([p.x + u * a * scale, p.z + v * b * scale]);
  }
  if (!wood) return;
  const alongX = w > d || (w === d && r() < 0.35);
  const half = alongX ? w : d,
    across = alongX ? d : w;
  const angle =
    (alongX ? Math.PI / 2 : 0) +
    ((r() - 0.5) * 0.175) / Math.max(1, half * 0.55);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  p.axis = [c, s];
  const at = (u, v) => [p.x + u * c + v * s, p.z - u * s + v * c];
  p.boards = [];
  let u = -across + 0.025 + r() * 0.115;
  while (u < across - 0.135) {
    const size = Math.min(0.16 + r() * 0.095, across - u);
    let z = -half + 0.11 - r() * 0.36;
    const end = half - 0.11 + r() * 0.36;
    const tone = r();
    while (z < end) {
      const next = end - z > 3.64 ? z + 1.6 + r() * 1.23 : end;
      const left = u + 0.004,
        right = u + size - 0.005 - r() * 0.01;
      const outline = [
        [left, z + 0.018],
        [left + 0.018, z],
        [right - 0.015, z + r() * 0.023],
        [right, z + 0.039],
        [right, next - 0.017],
        [right - 0.02, next],
        [left + 0.024, next - r() * 0.017],
        [left, next - 0.047],
      ];
      // A split along the fibre, tapering back into the plank.
      if (r() < 0.59) {
        const f = left + size * (0.32 + 0.34 * r());
        outline.splice(
          6,
          0,
          [f + 0.009, next - 0.008],
          [f, next - 0.057 - r() * 0.13],
          [f - 0.007, next - 0.017],
        );
      }
      p.boards.push({
        // A sole or a dropped object bridges the centimetre-wide seams.
        bounds: [u, u + size, z, next + 0.011],
        outline: outline.map(([a, b]) => at(a, b)),
        tone,
        angle,
        nails: [
          at(left + size * 0.24, z + 0.094 + r() * 0.074),
          at(right - size * 0.21, next - 0.1 - r() * 0.065),
        ],
      });
      z = next + 0.011;
    }
    u += size;
  }
}

function inside(poly, x, z) {
  let hit = false;
  for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
    const [u, v] = poly[k],
      [a, b] = poly[j];
    if (v > z !== b > z && x < u + ((z - v) * (a - u)) / (b - v)) hit = !hit;
  }
  return hit;
}

// Resolve a footfall, a rigid-body contact and a stain against the same outline.
export function floorZone(w, a) {
  const i = w.index(a),
    zone = w.zone[i];
  if (!w.point || w.grid[i] !== 0 || zone === 4 || zone === 6) return zone;
  const { nearby, service } = floorPlan(w);
  if (service.has(i)) return 0;
  let result = zone === 0 || zone === 2 ? -1 : zone;
  const near = nearby.get(i);
  if (!near) return result;
  for (const p of near) {
    if (
      Math.abs(a.x - p.x) > p.width + 0.55 ||
      Math.abs(a.z - p.z) > p.depth + 0.55
    )
      continue;
    if (p.boards) {
      const [c, s] = p.axis,
        dx = a.x - p.x,
        dz = a.z - p.z;
      const u = dx * c - dz * s,
        v = dx * s + dz * c;
      for (const {
        bounds: [left, right, start, end],
      } of p.boards)
        if (u >= left && u <= right && v >= start && v <= end) return 2;
    } else if (inside(p.rim, a.x, a.z)) result = 0;
  }
  return result;
}

export const plankHeight = 0.034,
  plateHeight = 0.003;
export function floorHeight(w, a) {
  const i = w.index(a);
  if (w.grid[i] === 2) return 0.006;
  const zone = floorZone(w, a);
  if (zone === 2) return plankHeight;
  if (zone === 0)
    return w.point && floorPlan(w).service.has(i) ? 0.006 : plateHeight;
  return 0;
}
