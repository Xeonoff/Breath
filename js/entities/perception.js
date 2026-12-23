import { clamp, dist, emit, pos } from "../core/base.js";
import { monsters } from "../data/monsters.js";

// Local diffusion samples never jump a wall, a flooded tile or a machine hall.
function gradient(w, origin, scent) {
  const cells = new Map([[origin, 1]]);
  if (scent && [4, 5].includes(w.zone[origin])) return new Map();
  for (const [i, power] of cells) {
    if (power < 0.39) continue;
    for (const j of [i - 1, i + 1, i - w.n, i + w.n]) {
      if (
        w.grid[j] !== 0 ||
        cells.has(j) ||
        (scent && [4, 5].includes(w.zone[j]))
      )
        continue;
      const d = w.doors[j] || w.doors[i];
      cells.set(j, power * (d && !d.open ? (scent ? 0.1 : 0) : 0.72));
    }
  }
  return cells;
}
export function receive(g, m, bus) {
  const { w, t } = g,
    k = m.type,
    cfg = monsters[k],
    i = w.index(m);
  const sample = g.tick % 15 === 0;
  let best,
    field,
    strength = 0;
  for (const e of bus.packets) {
    const src = e.sourceKind,
      c = e.channel,
      continuous = e.kind === "continuous";
    if (src === "beacon") {
      if (c === "SOUND") queue(g, m, e, 100, 1);
      continue;
    }
    if (e.choirOnly || e.continuation) continue;
    if (e.receiver != null && e.receiver !== m.uid) continue;
    if (continuous && !sample && !e.started) continue;
    if (e.receiver != null && ![2, 7].includes(k)) continue;
    if (
      e.cover &&
      !["breath", "heart", "blood", "food", "phone", "gasp", "cough"].includes(
        src,
      )
    )
      continue;
    const d = dist(m, e);
    let value = e.intensity,
      weight = cfg.weight;
    if (k === 0) {
      if (c !== "SOUND") continue;
      const v = bus.power(e, i);
      if (src === "heart" && d <= 2 && !w.walls(m, e)) value = 8;
      else if (
        src === "breath" &&
        m.sub === "LISTEN" &&
        d <= 6 &&
        value >= 10 &&
        !w.walls(m, e) &&
        w.zone[i] !== 5 &&
        w.zone[e.pos] !== 5
      )
        value = Math.max(v, 10);
      else {
        value = v;
        if (
          value <
          cfg.threshold + (w.zone[i] === 5 && w.zone[e.pos] !== 5 ? 30 : 0)
        )
          continue;
      }
    } else if (k === 1 || k === 3) {
      if (k === 1 && c === "SOUND") {
        value = bus.power(e, i);
        if (value <= 60) continue;
        weight = 0.3;
      } else {
        if (c !== cfg.channel || d > 8 || e.age > 120 || e.crossed > t)
          continue;
        if (src === "body" && (d > 4 || w.walls(m, e))) continue;
        field ??= gradient(w, i, k === 1);
        if (value <= cfg.threshold) continue;
        value *= field.get(e.pos) || 0;
        if (!value || (k === 1 && value <= cfg.threshold)) continue;
        const score =
          (value * (src === "flame" ? 4 : 1) * (e.age > 30 ? 0.35 : 1)) /
          (1 + (e.age || 0) * 0.35);
        if (score > strength) {
          strength = score;
          best = { e, value };
        }
        continue;
      }
    } else if (k === 2) {
      if (e.receiver !== m.uid) continue;
    } else if (k === 4) {
      if (c !== cfg.channel || value <= cfg.threshold || d > value / 2)
        continue;
    } else if (k === 5) {
      if (c !== "EM" || !continuous) continue;
      value -= 1.5 * d;
      if (
        value <= cfg.threshold ||
        (m.sated > t && value < 30) ||
        ["FEED", "DOCK"].includes(m.sub)
      )
        continue;
      if (value > strength) {
        strength = value;
        best = { e, value };
      }
      continue;
    } else if (k === 6) {
      if (
        c !== "AIR" ||
        value <= cfg.threshold ||
        Math.abs(e.pos - m.home) > 1 ||
        m.sub === "SWEEP" ||
        m.sub === "RESET"
      )
        continue;
    } else if (k === 7) {
      if (c !== "SOUND" || src === "beacon") continue;
      if (
        src !== "lure_return" &&
        (continuous ||
          value <= cfg.threshold ||
          bus.power(e, i) <= 0 ||
          (!e.carried &&
            !["throw", "door", "cracker", "phone", "toy"].includes(src)))
      )
        continue;
    } else if (k === 8) {
      if (c !== "SOUND") continue;
      if (src === "theft") {
        if (dist(w.point(m.home), e) > 3) continue;
      } else if (["throw", "drop", "rebound"].includes(src)) {
        if (d > 9 && !m.grudge) continue;
      } else if (src !== "jingle" || value <= cfg.threshold || d > 6) continue;
    } else continue;
    queue(g, m, e, value, weight);
  }
  if (best) queue(g, m, best.e, best.value, cfg.weight);
}
function queue(g, m, e, value, weight) {
  const { t } = g,
    cfg = monsters[m.type],
    src = e.sourceKind;
  const continuous = e.kind === "continuous";
  const key = e.channel + ":" + src + ":" + e.pos;
  let novelty = 1;
  if (!continuous && src !== "beacon" && m.type !== 7) {
    const old = m.memory[key];
    if (old && old.end > t) novelty = Math.max(0.1, old.novelty * 0.5);
    m.memory[key] = { end: t + 45, novelty };
  }
  const sensitivity =
    (m.mode === "DORMANT" ? 0.6 : m.mode === "SEARCH" ? 1.3 : 1) *
    (m.sub === "LISTEN" ? 1.5 : 1);
  const salience =
    (value * weight * novelty * sensitivity) / (1 + dist(m, e) * 0.025);
  if (!salience) return;
  if ((m.type === 4 || m.type === 6) && !m.pending.length && src !== "beacon")
    emit(
      g,
      m,
      m.type === 4 ? "v4" : "inhale",
      50,
      m.type === 4 ? "Дробь пальцев" : "Вдох ткани",
      "sound",
      true,
    );
  m.pending.push({
    e,
    salience,
    novelty,
    receiver: pos(m),
    due: t + cfg.reactionDelay,
  });
}
export function resolve(g, m, bus, respond) {
  const { t, w } = g;
  while (m.pending.length && m.pending[0].due <= t + 1e-8) {
    const { e, salience, novelty, receiver } = m.pending.shift();
    if (
      e.kind === "continuous" &&
      !bus.packets.some(
        (a) =>
          a.channel === e.channel &&
          a.sourceKind === e.sourceKind &&
          a.device === e.device &&
          a.carried === e.carried &&
          a.receiver === e.receiver &&
          (!e.field || a.pos === e.pos),
      )
    )
      continue;
    if (
      m.type === 1 &&
      e.channel === "SCENT" &&
      !gradient(w, w.index(m), true).get(e.pos)
    )
      continue;
    if (
      m.type === 5 &&
      ["FEED", "DOCK"].includes(m.sub) &&
      e.sourceKind !== "beacon"
    )
      continue;
    if (m.type === 7 && e.sourceKind === "lure_return" && m.sub !== "AMBUSH")
      continue;
    if (
      m.type === 6 &&
      ["SWEEP", "RESET"].includes(m.sub) &&
      e.sourceKind !== "beacon"
    )
      continue;
    accept(g, m, e, salience, novelty, receiver);
    respond(g, m, e);
  }
}
// Intersect bearings at the two reception positions. A stationary listener
// has no baseline, so use the centre of the two acoustic fixes.
function triangulate(a, b, from) {
  const p = a.receiver,
    dx = a.x - p.x,
    dz = a.z - p.z,
    u = b.x - from.x,
    v = b.z - from.z;
  const det = dx * v - dz * u;
  if (Math.abs(det) > 0.01) {
    const x = from.x - p.x,
      z = from.z - p.z;
    const first = (x * v - z * u) / det,
      second = (x * dz - z * dx) / det;
    if (first > 0.05 && first <= 1.5 && second > 0.05 && second <= 1.5)
      return { x: p.x + first * dx, z: p.z + first * dz };
  }
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
}
export function accept(g, m, e, salience, novelty = 1, receiver = pos(m)) {
  const { t } = g,
    prior = m.evidence;
  let confidence = m.confidence + salience / 400;
  if (
    prior &&
    prior.pos === e.pos &&
    t - m.heard <= 3 &&
    ((prior.channel === "SOUND" && e.channel === "SCENT") ||
      (prior.channel === "SCENT" && e.channel === "SOUND"))
  )
    confidence *= 1.5;
  m.confidence = clamp(confidence);
  m.heard = t;
  m.evidence = {
    id: e.id,
    pos: e.pos,
    channel: e.channel,
    sourceKind: e.sourceKind,
    carried: e.carried,
    cover: e.cover,
    salience,
    novelty,
    device: e.device,
  };
  m.lastKnownPos = pos(e);
  if (m.type === 0 && e.kind === "impulse" && e.sourceKind !== "beacon") {
    const old = m.impulse;
    if (old && old.pos !== e.pos && t - old.time <= 4) {
      const midpoint = triangulate(old, e, receiver);
      if (g.w.grid[g.w.index(midpoint)] === 0) m.lastKnownPos = midpoint;
      else
        m.lastKnownPos = g.w.point(
          g.w.free.reduce((a, b) =>
            dist(midpoint, g.w.point(a)) < dist(midpoint, g.w.point(b)) ? a : b,
          ),
        );
    }
    m.impulse = { ...pos(e), pos: e.pos, time: t, receiver };
  }
}
