import { floorHeight } from "../world/floor.js";
// Dimensions in mm, mass in grams. Local Y is the long axis of a cylinder.
// A single catalogue drives the mesh, grip, contact patches and inertia.
function box(w, h, d, mass, bounce = 0.2, friction = 0.49, kind = "box") {
  return {
    w: w / 1000,
    h: h / 1000,
    d: d / 1000,
    mass: mass / 1000,
    bounce,
    friction,
    kind,
  };
}
function round(w, h, m, b = 0.23, f = 0.4) {
  return box(w, h, w, m, b, f, "round");
}
const shapes = [
  box(48, 85, 23, 65, 0.27),
  box(43, 63, 18, 14, 0.12),
  round(45, 150, 180, 0.08, 0.7),
  round(21, 182, 32),
  round(62, 228, 360),
  box(70, 170, 57, 235),
  round(43, 310, 290),
  box(97, 161, 42, 255, 0.16),
  box(73, 147, 11, 166, 0.14),
  box(66, 125, 23, 210),
  round(16, 54, 24, 0.34),
  round(39, 134, 115),
  round(19, 145, 22),
  box(147, 131, 105, 535, 0.12),
  round(23, 87, 27, 0.1, 0.69),
  round(62, 88, 48, 0.04, 0.86),
  round(55, 119, 155, 0.22),
  box(63, 104, 10, 12, 0.06, 0.65),
  round(22, 152, 38),
  box(156, 119, 98, 165, 0.07, 0.8),
  round(81, 248, 635, 0.14),
  round(91, 285, 825),
  round(103, 92, 405, 0.16),
  box(95, 154, 40, 114, 0.04, 0.8),
  box(86, 175, 17, 110, 0.07, 0.69),
  box(85, 85, 85, 158, 0.19, 0.54, "ball"),
  round(66, 164, 353, 0.18),
  box(41, 622, 98, 1560, 0.19, 0.46),
  box(90, 57, 3, 7, 0.13, 0.62),
  round(45, 183, 120, 0.16),
  round(100, 48, 93, 0.13, 0.63),
  round(53, 76, 45, 0.11, 0.68),
  round(83, 116, 94, 0.29),
  box(105, 128, 79, 202, 0.22),
  round(92, 126, 618, 0.12),
  round(38, 172, 46, 0.08),
  box(317, 430, 208, 745, 0.035, 0.94),
  box(211, 268, 2, 6, 0.02, 0.78),
];
const cassette = box(103, 66, 14, 62);
const match = box(4, 48, 4, 0.12, 0.08, 0.63);
export const shape = (a) =>
  a.singleMatch ? match : a.id === 37 && a.cassette ? cassette : shapes[a.id];
// The phone screen and camera lens are modelled on local +Z.
export const facesOut = (a) => a.id === 8 || a.id === 13;
export function surfaceY(w, a) {
  const step = w.rise?.(a, true);
  if (step) return step;
  return floorHeight(w, a);
}

// Shared pose for aiming and rendering. Static placements store base height,
// while the rigid body stores its centre and orientation after a throw.
const flatItems = new Set([1, 8, 9, 10, 12, 14, 17, 18, 23, 24, 27, 28, 37]);
export function placeItem(o, w, a) {
  o.position.set(a.x, a.y ?? surfaceY(w, a), a.z);
  if (a.attitude) {
    o.quaternion.fromArray(a.attitude);
    return;
  }
  const flat = flatItems.has(a.id) || a.spin;
  const yaw = a.exhibit
    ? ((a.x < 10 ? 1 : -1) * Math.PI) / 2
    : a.y
      ? -Math.PI / 2
      : Math.sin(a.x * 47 + a.z * 13) * Math.PI;
  o.rotation.set(flat ? -Math.PI / 2 : 0, yaw, 0, "YXZ");
  const s = shape(a);
  o.position.y += (flat ? s.d : s.h) * 0.5;
}
