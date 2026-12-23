import { clamp } from "../core/base.js";

// Both flights share an X run. The ordinary and service cores turn in
// opposite directions, towards the centre of the plan.
export const flight = {
  foot: 5.1,
  count: 9,
  tread: 0.3,
  riser: 0.18,
  transfer: 4.12,
  shutter: 3.17,
  entry: 1.15,
  width: 0.8,
  spacing: 2.2,
  landing: 2.2,
};
export const turn = flight.foot + flight.count * flight.tread;
export const back = turn + flight.landing;
export const rise = 2 * flight.count * flight.riser;
export const ductHalf = 0.46;

// Map progress on the old straight 18-step stair to the corresponding
// tread. Keep loose items at their original height above that tread.
export function migrateStraightStair(g) {
  const { w, p } = g;
  for (const a of w.stairs) {
    for (const o of [p, ...w.items, ...w.monsters, ...w.traps]) {
      const progress = (o.x - a.x - 3.42) / 0.29;
      if (progress < 0 || Math.abs(o.z - a.z) > 1) continue;
      if (progress < flight.count) {
        o.x = a.x + flight.foot + progress * flight.tread;
      } else {
        o.x =
          a.x +
          Math.max(
            flight.shutter + 0.35,
            turn - (progress - flight.count) * flight.tread,
          );
        o.z = a.z + a.side * flight.spacing - (o.z - a.z);
        if (o === p) {
          p.yaw += Math.PI;
          p.vx = p.vz = 0;
        }
      }
    }
  }
}

export function stairways(w) {
  const { n, point } = w;
  w.stairs = [];
  if (w.extra) {
    for (const i of [w.exit, w.extra]) {
      w.stairs.push({ ...point(i), i, side: i === w.exit ? 1 : -1 });
      w.zone[i + 1] = 0;
    }
    const i = w.extra + 1;
    w.doors[i] ??= { ...point(i), i, axis: 1, lock: 2, open: false };
  }
  const edge = 2 * (n - 3),
    start = point(w.start);
  const stair = (x, z) => {
    if (x < edge + 1) return;
    for (const a of w.stairs) {
      const v = (z - a.z) * a.side;
      if (v >= -1 && v <= (x >= edge + 3 ? flight.spacing + 1 : 1)) return a;
    }
  };
  // Keep scent, sound and path-finding in the end cell of the corridor instead
  // of letting eastward coordinates wrap into the next row of the grid.
  w.cell = (x, z) => {
    if (x >= edge + 3) {
      const a = stair(x, z);
      return a ? a.i + 1 : -1;
    }
    return Math.round(z / 2) * n + Math.round(x / 2);
  };
  w.index = (a) => w.cell(a.x, a.z);
  // Both runs share a single cell in the acoustic and patrol grids. Route
  // pursuit around the end of the rail when the target is on the other run.
  w.stairTarget = (m, goal) => {
    const a = stair(m.x, m.z);
    if (!a) return goal;
    const landing = edge + turn + 0.6;
    const lane = (p) =>
      (p.z - a.z) * a.side > flight.spacing / 2
        ? a.z + a.side * flight.spacing
        : a.z;
    if (Math.min(m.x, goal.x) >= edge + turn + 0.16) return goal;
    if (
      lane(goal) === lane(m) &&
      Math.abs(goal.z - lane(goal)) <= flight.width &&
      Math.abs(m.z - lane(m)) <= flight.width
    )
      return goal;
    return { x: landing + 0.25, z: lane(m.x < landing ? m : goal) };
  };
  w.rise = ({ x, z }, stepped = false) => {
    if (w.top && w.arrival && Math.abs(x - start.x) < 1 && z > start.z + 1) {
      const k = 3 * (z - start.z - 1);
      return -0.16 * clamp(stepped ? Math.floor(k) : k - 0.5, 0, 5);
    }
    const a = stair(x, z);
    if (!a) return 0;
    const upper = (z - a.z) * a.side > flight.spacing / 2;
    const k =
      (upper ? turn - (x - edge) : x - edge - flight.foot) / flight.tread;
    const steps = clamp(stepped ? Math.ceil(k) : k + 0.5, 0, flight.count);
    return flight.riser * (steps + (upper ? flight.count : 0));
  };
  w.ceiling = (a) => {
    if (w.grid[w.index(a)] === 2) return 1.04;
    if (stair(a.x, a.z) && a.x > edge + 3.135) return rise + 3.19;
    if (w.arrival && Math.abs(a.x - start.x) < 1 && a.z >= start.z + 1)
      return 3.19;
    return w.top ? Infinity : 3.26;
  };
  w.stairWall = (x, z, height) => {
    const a = stair(x, z);
    if (a) {
      const u = x - edge,
        v = (z - a.z) * a.side;
      if (
        u >= back - 0.18 ||
        v < -flight.width ||
        v > flight.spacing + flight.width
      )
        return true;
      // The centre stringers end at the common half-landing.
      if (v > flight.width && v < flight.spacing - flight.width)
        return u < turn + 0.16;
      if (v >= flight.spacing - flight.width) return u <= flight.shutter + 0.05;
      return u >= 3 && u <= 3.135 && height > 3.26;
    }
    if (!w.arrival || z < start.z + 1 || Math.abs(x - start.x) > 1.1)
      return false;
    return (
      Math.abs(x - start.x) > flight.width ||
      (Math.abs(z - start.z - flight.entry) < 0.07 &&
        w.arrival.open < 1 &&
        height >= w.arrival.open * 2.48)
    );
  };
}
