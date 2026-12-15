import { clamp } from "../core/base.js";

// Local coordinates run east on departure and north on arrival.
// The closed shutter and the landing are identical on both sides of the handoff.
export const flight = {
  foot: 3.42,
  count: 18,
  tread: 0.29,
  riser: 0.18,
  transfer: 9.02,
  shutter: 9.97,
  entry: 1.15,
  width: 0.8,
};
export const crown = flight.foot + flight.count * flight.tread;
export const rise = flight.count * flight.riser;
export const ductHalf = 0.46;

export function stairways(w) {
  const { n, point } = w;
  w.stairs = [];
  if (w.extra) {
    for (const i of [w.exit, w.extra]) {
      w.stairs.push({ ...point(i), i });
      w.zone[i + 1] = 0;
    }
    const i = w.extra + 1;
    w.doors[i] ??= { ...point(i), i, axis: 1, lock: 2, open: false };
  }
  const edge = 2 * (n - 3),
    start = point(w.start);
  const stair = (x, z) =>
    x >= edge + 1 && w.stairs.find((a) => Math.abs(a.z - z) <= 1);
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
  w.rise = ({ x, z }, stepped = false) => {
    if (!stair(x, z)) return 0;
    const k = (x - edge - flight.foot) / flight.tread;
    return (
      flight.riser * clamp(stepped ? Math.ceil(k) : k + 0.5, 0, flight.count)
    );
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
      const dz = Math.abs(z - a.z);
      return (
        x >= edge + flight.shutter - 0.05 ||
        dz > flight.width ||
        (x >= edge + 3 && x <= edge + 3.135 && height > 3.26)
      );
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
