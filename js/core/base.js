export const dt = 1 / 60,
  clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(n, b)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  pos = (a) => ({ x: a.x, z: a.z }),
  dir = (p) => ({ x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) });
export function random(seed) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const key = {},
  options = {
    volume: 0.62,
    sensitivity: 2,
    quality: 1,
    safe: false,
    subs: true,
    hints: false,
    mute: false,
    ...JSON.parse(globalThis.localStorage?.getItem("vhs-settings") || "{}"),
  };
export function reset() {
  for (let k in key) delete key[k];
}
export const events = [];
export function emit(
  g,
  a,
  mat,
  loud,
  kind = "",
  channel = "sound",
  fake = false,
) {
  const event = { ...pos(a), mat, loud, kind, channel, fake, time: g.t };
  if (a === g.p)
    Object.assign(event, {
      carried: true,
      crouched: a.crouch,
      cover: a.cover?.phase === "inside",
    });
  events.push(event);
  return event;
}
export function trace(g, a, k, value, seconds, range = 0) {
  let w = g.w,
    i = w.index(a);
  if (i < 0) return;
  if (
    [
      "gas",
      "blood",
      "food",
      "alcohol",
      "sweat",
      "wax",
      "oil",
      "smoke",
      "sulfur",
      "chemical",
    ].includes(k) &&
    w.zone[i] === 4
  )
    return;
  let row = (w.fields[i] ??= {});
  const old = row[k];
  const crossed =
    old && (old.crossed > g.t ? old.crossed : g.t - old.born > 3 ? g.t + 4 : 0);
  row[k] = { value, end: g.t + seconds, seconds, range, born: g.t, crossed };
}
