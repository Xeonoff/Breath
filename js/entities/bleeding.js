import { random } from "../core/base.js";

// The scent field still updates at the original rate. These are the individual
// ground contacts, in metres, so they can be replayed after saving a run.
export const stainLife = 300;
export function bleedStep(g) {
  const { p, w, t } = g;
  const stains = w.stains;
  if (stains?.length && stains[0].last + stainLife <= t) {
    do stains.shift();
    while (stains.length && stains[0].last + stainLife <= t);
  }
  if (!p.bleed || p.hidden || w.zone[w.index(p)] === 4) {
    delete w.nextDrop;
    return;
  }
  if (t < w.nextDrop) return;
  const seed =
    (g.seed ^ Math.imul(g.tick, 0x45d9f3b) ^ Math.imul(g.floor, 0x9e3779b9)) >>>
    0;
  const r = random(seed),
    speed = Math.hypot(p.vx || 0, p.vz || 0),
    still = speed < 0.14;
  const last = stains?.at(-1);
  // A stationary drip feeds one irregular pool, rather than stacking discs.
  if (
    still &&
    last?.pool &&
    t - last.last < 2 &&
    Math.hypot(last.x - p.x, last.z - p.z) < 0.13
  ) {
    last.last = t;
    last.previous = last.radius;
    last.radius = Math.min(0.168, Math.hypot(last.radius, 0.022 + r() * 0.025));
    w.nextDrop = t + 0.62 + 0.69 * r();
    return;
  }
  const angle = still
    ? r() * Math.PI * 2
    : Math.atan2(p.vx, p.vz) + (r() - 0.5) * 0.51;
  const lateral = (r() + r() - 1) * (still ? 0.067 : 0.125),
    back = r() * 0.06;
  let x = p.x + Math.cos(angle) * lateral - Math.sin(angle) * back,
    z = p.z - Math.sin(angle) * lateral - Math.cos(angle) * back;
  if (w.zone[w.index({ x, z })] === 4 || w.block(x, z, true)) {
    x = p.x;
    z = p.z;
  }
  const hit = p.hit > 0.75,
    radius = (hit ? 0.065 : still ? 0.032 : 0.015) + r() ** 1.45 * 0.029;
  (w.stains ??= []).push({
    x,
    z,
    seed,
    angle,
    radius,
    initial: radius,
    pool: still,
    last: t,
    stretch: still
      ? 1.06 + r() * 0.3
      : 1.04 + Math.min(speed, 4) * (0.16 + 0.27 * r()),
  });
  w.nextDrop =
    t + (still ? 0.73 + 0.55 * r() : (0.22 + 0.42 * r()) * (p.run ? 0.76 : 1));
}
