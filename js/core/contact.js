import { devices, monsters } from "../data/monsters.js";
import { recordEncounter } from "./collection.js";
import { dist, clamp } from "./base.js";
import { sensoryFrame } from "./stimuli.js";

// Collision resolution runs after the AI. It can apply damage, never write a
// destination, target coordinates, sensory evidence or a navigation path.
function vulnerable(g, m) {
  const { p, t, w } = g,
    e = m.evidence,
    k = m.type;
  if (
    m.sub === "SCATTER" ||
    m.sub === "FEED" ||
    m.sub === "SATIATED" ||
    m.retreat > t
  )
    return false;
  if (p.cover?.phase === "inside" && (!e?.cover || t - m.heard > 1.3))
    return false;
  if (k === 9) return true;
  if (!e || !m.lastKnownPos) return false;
  if (k === 0 && p.hold && p.crouch && !p.moving && p.bpm <= 140) return false;
  if (
    k === 1 &&
    (m.motion?.launch > t ||
      w.zone[w.index(p)] === 4 ||
      w.zone[w.index(p)] === 5)
  )
    return false;
  if (k === 2 && (!p.moving || e.sourceKind !== "echo_motion" || !e.carried))
    return false;
  if (k === 4 && (!p.run || p.crouch || w.zone[w.index(p)] === 6)) return false;
  if (k === 5)
    return (
      ["INVESTIGATE", "HUNT"].includes(m.mode) &&
      sensoryFrame(w).packets.some((a) => a.channel === "EM" && a.carried) &&
      e.channel === "EM" &&
      e.carried
    );
  if (k === 6) return m.sub === "SWEEP";
  if ((k === 7 && m.mode !== "HUNT") || (k === 8 && !m.grudge)) return false;
  if (m.sub === "BEACON") return dist(p, w.beacon) <= monsters[k].attackRange;
  return (
    ["HUNT", "INVESTIGATE", "SEARCH"].includes(m.mode) &&
    m.confidence >= 0.8 - 1e-6 &&
    dist(p, m.lastKnownPos) <= monsters[k].attackRange + 1
  );
}
function drain(a) {
  a.on = false;
  a.q = 0;
  a.record = false;
  a.replay = 0;
}
export function contacts(g) {
  const { w, p, t } = g;
  let fear = 0;
  for (const m of w.monsters) {
    if (m.drain != null) {
      const a = w.items.find((a) => a.signalId === m.drain);
      if (a) drain(a);
      m.drain = null;
    }
    const d = dist(m, p);
    if (!m.recorded && d < 3 && !w.walls(m, p)) recordEncounter(g, m);
    const hunt = m.mode === "HUNT";
    fear = Math.max(fear, clamp(1 - d / 9) * (hunt ? 1 : 0.38));
    if (
      d > monsters[m.type].attackRange ||
      p.grace > t ||
      w.walls(m, p) ||
      Math.abs(w.rise(m) - w.rise(p)) > 1 ||
      !vulnerable(g, m)
    )
      continue;
    if (m.type === 5) {
      for (const a of p.bag) if (devices[a.id]) drain(a);
      if (g.action?.type === "photo") g.action = null;
    }
    if (hunt && (m.type !== 5 || m.shocked)) {
      g.end = "death";
      return;
    }
    p.bleed = true;
    p.hp = Math.max(1, p.hp - 1);
    p.hit = 0.96;
    p.grace = t + 2.1;
    for (let j = 0; j < 8; j++)
      w.move(p, (p.x - m.x) * 0.17, (p.z - m.z) * 0.17);
    if (m.type === 9) m.retreat = t + 3;
    else {
      m.mode = "HUNT";
      if (m.type === 5) m.shocked = true;
    }
  }
  p.fear = fear;
}
