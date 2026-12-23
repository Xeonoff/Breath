import { key, clamp, dt, emit, dist } from "../core/base.js";
import { gait } from "../data/monsters.js";
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const facing = -Math.PI / 2;
export function shelter(g, a, slow) {
  const { p, w } = g;
  if (p.cover && p.cover.phase !== "inside") return;
  if (!p.cover) {
    if (!a || p.x < a.x + 0.4) return;
    p.cover = {
      index: w.hides.indexOf(a),
      x: p.x,
      z: p.z,
      y: p.eyeHeight,
      yaw: p.yaw,
      pitch: p.pitch,
      phase: "in",
    };
  } else {
    a = w.hides[p.cover.index];
    Object.assign(p.cover, {
      phase: "out",
      insideYaw: p.yaw,
      insidePitch: p.pitch,
      insideZ: p.z,
    });
  }
  Object.assign(p.cover, { time: 0, slow });
  p.hidden = true;
  p.vx = p.vz = 0;
  emit(g, p, a.table ? "cloth" : "locker", slow ? 4 : 23, "");
}
export function coverStep(g) {
  const { p, w } = g,
    c = p.cover;
  if (!c) {
    p.hidden = false;
    return;
  }
  const a = w.hides[c.index],
    y = a.table ? 0.43 : 1.49;
  if (c.phase === "inside") {
    p.yaw =
      facing +
      clamp(
        angle(p.yaw - facing),
        a.table ? -1.45 : -1.02,
        a.table ? 1.45 : 1.02,
      );
    p.pitch = clamp(p.pitch, -0.55, a.table ? 0.32 : 0.48);
    const shift =
      (Number(!!key.KeyD) - Number(!!key.KeyA)) * (a.table ? 0.265 : 0.187);
    p.z += (a.z + shift - p.z) * (1 - Math.exp(-dt * 7));
    p.eyeHeight = y;
    return;
  }
  const exit = c.phase === "out";
  c.time += dt / (c.slow ? 1.85 : 1.08);
  const t = exit ? 1 - c.time : c.time;
  a.swing = a.table ? 0 : smooth(t / 0.24) * smooth((1 - t) / 0.24);
  const walk = smooth((t - 0.32) / 0.49),
    bend = smooth((t - 0.025) / 0.418);
  p.x = c.x + (a.x - c.x) * walk;
  p.z =
    c.z +
    (a.z - c.z) * smooth(t / 0.32) +
    ((c.insideZ ?? a.z) - a.z) * smooth((t - 0.82) / 0.18);
  p.eyeHeight = c.y + (y - c.y) * bend - 0.055 * Math.sin(walk * Math.PI);
  p.yaw = c.yaw + angle((exit ? c.insideYaw : facing) - c.yaw) * smooth(t);
  p.pitch = c.pitch + ((exit ? c.insidePitch : 0) - c.pitch) * smooth(t);
  if (c.time >= 1) {
    a.swing = 0;
    if (!a.table) emit(g, a, "latch", c.slow ? 5 : 32, "Защёлка");
    if (exit) {
      p.cover = null;
      p.hidden = false;
    } else c.phase = "inside";
  }
}
export function doorStep(g) {
  for (const door of Object.values(g.w.doors)) {
    const target = door.open ? (door.side || 1) * 1.54 : 0;
    const old = door.swing ?? 0;
    if (old === target) continue;
    const delta = (door.agentSwing ? 1.54 / 0.8 : door.slow ? 1.45 : 3.8) * dt;
    const next =
      Math.abs(target - old) < delta
        ? target
        : old + Math.sign(target - old) * delta;
    const hits = (p, pad = 0.285) =>
      doorHits(door, p.x, p.z, next, pad) &&
      !doorHits(door, p.x, p.z, old, pad - 0.001);
    if (
      hits(g.p) ||
      g.w.monsters.some(
        (m) => ![4, 6].includes(m.type) && hits(m, gait[m.type].radius + 0.04),
      )
    )
      continue;
    door.swing = next;
    if (next === target) door.agentSwing = false;
  }
}
export function doorHits(
  d,
  x,
  z,
  angle = d.swing ?? (d.open ? 1.54 : 0),
  padding = 0.09,
) {
  const dx = x - d.x,
    dz = z - d.z + 0.92;
  const u = clamp(dx * Math.sin(angle) + dz * Math.cos(angle), 0, 1.84);
  return (
    Math.hypot(dx - u * Math.sin(angle), dz - u * Math.cos(angle)) < padding
  );
}
