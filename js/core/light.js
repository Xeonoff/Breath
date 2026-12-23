import { lights } from "../data/items.js";
import { dist } from "./base.js";

// Shared by the perception pass, paper overlays and the scene's lights.
export const spec = {
  0: [0xffbb78, 3.85, 9.2],
  1: [0xffad39, 1.8, 4],
  2: [0xffa343, 2.5, 7],
  3: [0x42ffb5, 2, 4],
  4: [0xb4dbff, 11, 38],
  5: [0x9ecaff, 8, 24],
  6: [0xff2514, 6, 32],
  8: [0x59c2ff, 2.8, 5],
  11: [0x7953ff, 1.2, 4],
  13: [0xffe9c8, 7, 16],
  99: [0xffffff, 58, 4200],
};
// Beam follows the lamp's local +Y after a throw.
export function beam(a) {
  if (!a.attitude) return { x: 0, y: -0.24, z: -0.97 };
  const [x, y, z, w] = a.attitude;
  return {
    x: 2 * (x * y - z * w),
    y: 1 - 2 * (x * x + z * z),
    z: 2 * (y * z + x * w),
  };
}
export function illuminated(g, inView = false) {
  let { p, w, t } = g;
  // A distant light in view prevents sonar but cannot light paper in the hands.
  function facing(a) {
    const dx = a.x - p.x,
      dz = a.z - p.z;
    const forward = -Math.sin(p.yaw) * dx - Math.cos(p.yaw) * dz;
    const halfWidth =
      0.727 * ((globalThis.innerWidth || 16) / (globalThis.innerHeight || 9));
    return (
      forward > 0 &&
      Math.abs(Math.cos(p.yaw) * dx - Math.sin(p.yaw) * dz) <
        forward * halfWidth + 1.2
    );
  }
  if (
    g.workLights ||
    g.won ||
    g.flash > t ||
    p.bag.some((a) => a.on && lights.includes(a.id))
  )
    return true;
  for (const a of w.items) {
    if (!a.on || !lights.includes(a.id)) continue;
    const d = dist(a, p);
    if (inView && facing(a) && !w.walls(a, p)) return true;
    if (d >= spec[a.id][1] || w.walls(a, p)) continue;
    const axis = beam(a);
    if (
      [4, 5, 11].includes(a.id) &&
      d > 0.25 &&
      (p.x - a.x) * axis.x + (p.z - a.z) * axis.z <
        d * Math.cos(a.id === 11 ? 0.85 : 0.48)
    )
      continue;
    return true;
  }
  return w.monsters.some(
    (m) =>
      m.type === 5 &&
      m.sub === "FEED" &&
      (dist(m, p) < 3 || (inView && facing(m))) &&
      !w.walls(m, p),
  );
}
