import { clamp, dist, pos } from "../core/base.js";
import { gait } from "../data/monsters.js";
import { passable, segment, safe, layout, anchor } from "./space.js";

export function aim(w, m, at) {
  let dest = pos(at);
  // The stair approach is the last navigable point on an ordinary floor.
  if (!w.top)
    for (const a of w.stairs)
      if (w.index(dest) === a.i + 1) dest = w.point(a.i);
  if (
    m.mode === "INVESTIGATE" &&
    at === m.lastKnownPos &&
    !m.sub &&
    ![2, 5].includes(m.type)
  ) {
    // Hold a single uncertainty sample while the source stays in this cell.
    const hash = m.uid * 41.7 + w.index(at) * 5.3,
      a = hash * 13.9;
    const r =
      clamp(2.5 - m.confidence * 2, 0.3, 2.5) *
      Math.sqrt(0.5 + 0.5 * Math.sin(hash));
    const p = { x: dest.x + Math.sin(a) * r, z: dest.z + Math.cos(a) * r };
    if (segment(w, m.type, dest, p)) dest = p;
  }
  let next = safe(w, m.type, dest);
  // When the source sits behind a narrow gap, approach the accessible lip
  // on this side. Never change the remembered position to fit the body.
  if (!next) {
    const length = dist(m, dest);
    for (let d = 0.15; d < Math.min(2.1, length); d += 0.15) {
      const p = mix(dest, m, d / length);
      if (segment(w, m.type, m, p)) {
        next = p;
        break;
      }
    }
    next ??= anchor(w, m.type, dest);
  }
  if (next) dest = next;
  const changed =
    !m.target || dist(dest, m.target) > 0.06 || m.goal !== w.index(dest);
  m.goal = w.index(dest);
  m.target = dest;
  if (changed) m.blocked = false;
}
export function local(w, center, min, max, r, filter = () => true) {
  const choices = w.free.filter((i) => {
    const d = dist(center, w.point(i));
    return d >= min && d <= max && filter(i);
  });
  if (!choices.length) return pos(center);
  const i = choices[Math.floor(r * choices.length)],
    p = w.point(i);
  const poly = layout(w).polygons[layout(w).region[i]];
  if (poly) {
    p.x = clamp(
      p.x + Math.sin(122 * r) * 0.73,
      poly.x + 0.5,
      poly.x + poly.width - 0.5,
    );
    p.z = clamp(
      p.z + Math.cos(317 * r) * 0.73,
      poly.z + 0.5,
      poly.z + poly.depth - 0.5,
    );
  }
  return p;
}
const budgets = new WeakMap();
export function stats(w) {
  let b = budgets.get(w);
  if (!b) budgets.set(w, (b = { tick: -1, count: 0, ms: 0, total: 0 }));
  return b;
}
function route(w, from, to, k, avoid) {
  const n = w.n;
  const open = [from],
    prev = new Int32Array(n * n).fill(-1),
    cost = new Float32Array(n * n).fill(Infinity),
    score = new Float32Array(n * n);
  cost[from] = 0;
  const tx = to % n,
    tz = Math.floor(to / n);
  const lights =
    k === 7
      ? w.items.filter(
          (a) => a.on && [0, 1, 2, 3, 4, 5, 6, 8, 11].includes(a.id),
        )
      : [];
  while (open.length) {
    let best = 0;
    for (let j = 1; j < open.length; j++)
      if (score[open[j]] < score[open[best]]) best = j;
    const i = open[best];
    open[best] = open[open.length - 1];
    open.pop();
    if (i === to) {
      const path = [];
      let j = i;
      while (j !== from) {
        path.push(j);
        j = prev[j];
      }
      return path.reverse();
    }
    for (const d of [1, -1, n, -n]) {
      const j = i + d;
      if (!passable(w, j, k) || cost[i] + 1 >= cost[j]) continue;
      if (j !== to && k !== 5 && !safe(w, k, w.point(j))) continue;
      const value =
        cost[i] +
        1 +
        (j === avoid ? 20 : 0) +
        (k === 8 && w.fields[j]?.heat?.value > 10 ? 10 : 0) +
        (lights.some((a) => dist(a, w.point(j)) < 3.6) ? 9 : 0) +
        (w.doors[j] && !w.doors[j].open && k !== 4 ? 1 : 0);
      if (value >= cost[j]) continue;
      if (!Number.isFinite(cost[j])) open.push(j);
      prev[j] = i;
      cost[j] = value;
      score[j] =
        value + Math.abs((j % n) - tx) + Math.abs(Math.floor(j / n) - tz);
    }
  }
  return null;
}
const mix = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
});
function canPull(w, k, a, b) {
  if (!segment(w, k, a, b)) return false;
  if (k === 7 || k === 8) {
    const n = Math.ceil(dist(a, b));
    for (let i = 1; i < n; i++) {
      const p = mix(a, b, i / n);
      if (
        k === 7
          ? w.items.some(
              (o) =>
                o.on &&
                [0, 1, 2, 3, 4, 5, 6, 8, 11].includes(o.id) &&
                dist(o, p) < 3.5,
            )
          : w.fields[w.index(p)]?.heat?.value > 10
      )
        return false;
    }
  }
  return true;
}
// String-pull the A* corridor, preserving door and duct portals as hard gates.
function pull(w, m, path, end) {
  const k = m.type,
    raw = [pos(m)],
    g = gait[k];
  const push = (p) => {
    if (dist(raw.at(-1), p) > 0.025 || p.gate) raw.push(p);
  };
  if (m.motion.entry && m.z > m.motion.entry) {
    push({ ...w.point(w.start), portal: true });
  }
  for (let j = 0; j < path.length; j++) {
    const i = path[j],
      a = w.point(i);
    if (w.doors[i] && k !== 4) {
      const side = raw.at(-1).x > a.x ? 1 : -1;
      push({ x: a.x + side * (g.radius + 0.4), z: a.z, gate: i });
      push({ ...a, portal: true });
      push({ x: a.x - side * (g.radius + 0.4), z: a.z + 0.065, portal: true });
    } else if (w.grid[i] === 2) {
      const s = raw.at(-1).z > a.z ? 1 : -1;
      for (const z of [a.z + s * 1.52, a.z, a.z - s * 1.52])
        push({ x: a.x, z, portal: true });
    } else if (j !== path.length - 1) push(safe(w, k, a) ?? a);
  }
  push(end);
  const points = [raw[0]];
  for (let j = 0; j < raw.length - 1;) {
    let last = j + 1;
    while (last < raw.length - 1 && !raw[last].gate && !raw[last].portal)
      last++;
    // Try long strings first. Shorten at changes in grid direction.
    while (last > j + 1 && !canPull(w, k, raw[j], raw[last])) {
      const tail = raw[last--];
      while (
        last > j + 1 &&
        ((raw[last].x === tail.x && raw[last - 1].x === tail.x) ||
          (raw[last].z === tail.z && raw[last - 1].z === tail.z))
      )
        last--;
    }
    points.push(raw[last]);
    j = last;
  }
  return points;
}
function spline(a, b, c, d, t) {
  const p = {};
  for (const k of ["x", "z"]) {
    const s = (c[k] - a[k]) * 0.3,
      e = (d[k] - b[k]) * 0.3;
    p[k] =
      b[k] +
      s * t +
      (3 * (c[k] - b[k]) - 2 * s - e) * t * t +
      (2 * (b[k] - c[k]) + s + e) * t * t * t;
  }
  return p;
}
function curve(w, m, points, v) {
  const k = m.type,
    g = gait[k],
    out = [];
  let last = points[0];
  function add(p) {
    if (dist(last, p) > 0.01 || p.gate) {
      out.push({ ...p, speed: p.speed ?? v });
      last = p;
    }
  }
  for (let j = 1; j < points.length; j++) {
    const a = points[j - 1],
      b = points[j],
      c = points[j + 1];
    if (!c || b.gate || b.portal) {
      add(b);
      continue;
    }
    const u = dist(a, b),
      l = dist(b, c);
    if (u < 0.02 || l < 0.02) {
      add(b);
      continue;
    }
    const phi = Math.acos(
      clamp(
        ((b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z)) / (u * l),
        -1,
        1,
      ),
    );
    if (phi < (Math.PI * 25) / 180) {
      const samples = [0.25, 0.5, 0.75, 1].map((t) =>
        spline(points[j - 2] || a, a, b, c, t),
      );
      if (samples.every((p, i) => segment(w, k, i ? samples[i - 1] : last, p)))
        samples.forEach(add);
      else add(b);
      continue;
    }
    let d = Math.min(
      u * 0.46,
      l * 0.46,
      k === 3 ? 1.71 : clamp((v * v) / (2 * g.decel), 0.4, 1.6),
    );
    let built = false;
    for (; d >= 0.16; d *= 0.66) {
      const entry = mix(b, a, d / u),
        exit = mix(b, c, d / l);
      const arc = Array.from({ length: 6 }, (_, i) => {
        const t = i / 5;
        return mix(mix(entry, b, t), mix(b, exit, t), t);
      });
      if (!arc.every((p, i) => segment(w, k, i ? arc[i - 1] : last, p)))
        continue;
      const r = (d * Math.cos(phi / 2)) / Math.max(0.01, Math.tan(phi / 2)),
        speed = Math.min(
          v * g.cornerSlow,
          Math.max(
            0.28,
            Math.min(g.turn * r * 0.85, Math.sqrt(g.accel * r) * 0.85),
          ),
          k === 3 ? 0.4 : Infinity,
        );
      arc.forEach((p, i) =>
        add({
          ...p,
          arc: true,
          corner: i === 0,
          speed,
          stop: k === 3 && i === 0,
        }),
      );
      built = true;
      break;
    }
    if (!built)
      add({ ...b, corner: true, speed: 0.28, stop: k === 3 || k === 8 });
  }
  return out;
}
export function plan(g, m, speed) {
  const { w, t, tick } = g,
    q = m.motion,
    b = stats(w);
  if (tick !== b.tick) {
    b.tick = tick;
    b.count = 0;
    b.ms = 0;
  }
  const delta = q.end ? dist(q.end, m.target) : Infinity;
  if (
    !q.dirty &&
    q.end &&
    delta < 0.42 &&
    q.mode === m.mode &&
    q.sub === m.sub
  ) {
    if (delta > 0.03 && q.way.length && !q.overshoot) {
      const a = q.way.at(-1);
      a.x = m.target.x;
      a.z = m.target.z;
    }
    return true;
  }
  if ((t < q.nextPlan && q.end) || b.ms >= 1.7 || b.count >= 2)
    return !!q.way.length && q.mode === m.mode && q.sub === m.sub;
  const start = performance.now(),
    k = m.type;
  q.dirty = false;
  q.nextPlan = t + 0.32;
  q.end = pos(m.target);
  q.mode = m.mode;
  q.sub = m.sub;
  q.plans++;
  b.count++;
  b.total++;
  const path = route(w, w.index(m), m.goal, k, q.avoid);
  q.avoid = null;
  m.blocked = !path;
  m.path = path || [];
  q.way = [];
  q.overshoot = 0;
  if (path) {
    const pts = pull(w, m, path, q.end);
    if (
      (k === 7 && m.sub === "LURE") ||
      (k === 8 && ["COLLECT", "NEST", "STALK"].includes(m.sub))
    ) {
      const a = pts.at(-2),
        b = pts.at(-1);
      if (a && dist(a, b) > 2) {
        const p = mix(a, b, 0.55),
          s = ((m.uid % 2 ? 1 : -1) * 0.84) / dist(a, b);
        p.x += (b.z - a.z) * s;
        p.z -= (b.x - a.x) * s;
        if (canPull(w, k, a, p) && canPull(w, k, p, b)) pts.splice(-1, 0, p);
      }
    }
    const a = pts.at(-2),
      e = pts.at(-1);
    if (
      a &&
      m.sub !== "BEACON" &&
      ((k === 4 && m.sub === "SPRINT") || (k === 3 && dist(a, e) > 1.4))
    ) {
      const d = k === 4 ? 1 : 0.28,
        p = mix(e, a, -d / dist(e, a));
      if (segment(w, k, e, p)) {
        pts[pts.length - 1] = p;
        q.overshoot = d;
      }
    }
    q.way = curve(w, m, pts, speed);
    if (!q.way.length) q.way.push({ ...q.end, speed });
  }
  b.ms += performance.now() - start;
  return true;
}
