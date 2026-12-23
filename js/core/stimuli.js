import { clamp, dist, events, pos, emit, dt } from "./base.js";
import { devices, channels, monsters } from "../data/monsters.js";

// One frame of sensory input per fixed simulation tick. Never put references
// to the player, the item or a changing transform in an observation.
const frames = new WeakMap();
export const sensoryFrame = (w) => frames.get(w);
const smell = new Set([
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
]);
const sources = {
  Шаги: "step",
  Снаряжение: "jingle",
  Дверь: "door",
  Удар: "throw",
  Хлопушка: "cracker",
  Диктофон: "phone",
  Затвор: "shutter",
  Конденсатор: "capacitor",
  Динамо: "dynamo",
  Игрушка: "toy",
};
const materials = {
  ring: "metal",
  tin: "metal",
  spring: "metal",
  flint: "metal",
  chew: "food",
  drink: "food",
  box: "paper",
};
const neighbours = (w, i) => [i - 1, i + 1, i - w.n, i + w.n];
export function sound(w, e) {
  const origin = w.index(e),
    power = new Map(),
    queue = [origin];
  const base =
    (e.intensity ?? e.loud) -
    (w.zone[origin] === 5 ? 30 : w.zone[origin] === 6 ? 10 : 0);
  power.set(origin, Math.max(0, base));
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    if (power.get(i) <= 6) continue;
    for (const j of neighbours(w, i)) {
      if (w.grid[j] !== 0 && w.grid[j] !== 2) continue;
      const door = w.doors[j];
      const v =
        power.get(i) -
        6 -
        (door ? (door.open ? 5 : 25) : 0) -
        (w.zone[j] === 6 ? 10 : 0);
      if (v > (power.get(j) || 0)) {
        power.set(j, v);
        queue.push(j);
      }
    }
  }
  return power;
}

// Stable downhill direction towards the exhaust, one drift step per 4 s.
// The gradient is computed once per plan, ignoring door state until transport.
const flows = new WeakMap();
function airflow(w) {
  if (flows.has(w)) return flows.get(w);
  const flow = new Map([[w.exit, null]]);
  for (const [i] of flow)
    for (const j of neighbours(w, i))
      if (w.grid[j] !== 1 && w.grid[j] != null && !flow.has(j)) flow.set(j, i);
  flows.set(w, flow);
  return flow;
}
function fields(g, bus) {
  const { w, t, tick } = g;
  const drift = tick % 240 === 0,
    pending = [];
  for (const cell in w.fields) {
    const i = +cell,
      row = w.fields[i],
      zone = w.zone[i];
    for (const k in row) {
      const f = row[k],
        heat = k === "heat";
      if (!heat && !smell.has(k)) continue;
      if (zone === 4 && !heat) {
        delete row[k];
        continue;
      }
      if (heat && (zone === 7 || w.drafts?.[i] > t)) f.end -= dt;
      if (f.end <= t) {
        delete row[k];
        continue;
      }
      if (!heat && drift) {
        const j = airflow(w).get(i);
        if (j != null && w.zone[j] !== 4) {
          const door = w.doors[i] || w.doors[j];
          const value = f.value * 0.55 * (door && !door.open ? 0.1 : 1);
          if (value > 1) pending.push([j, k, { ...f, value }]);
        }
      }
      if (zone === 5 && !heat) continue;
      const age = t - (f.born ?? f.end - f.seconds);
      const value = f.value * clamp((f.end - t) / f.seconds);
      if (value <= 1) continue;
      const e = bus.add(
        heat ? "HEAT" : "SCENT",
        w.point(i),
        value,
        k,
        "continuous",
        f.end - t,
      );
      e.age = age;
      e.decayRate = f.value / f.seconds;
      e.field = true;
      e.crossed = f.crossed;
    }
  }
  for (const [j, k, f] of pending) {
    const row = (w.fields[j] ??= {});
    if (!row[k] || row[k].value < f.value) row[k] = f;
  }
}
function echo(g, bus, m) {
  const { w, p, t } = g;
  if (t >= m.ping) {
    m.baseline = m.baseline.filter((i) => w.doors[i]?.open);
    m.pingEnd = t + 0.4;
    m.ping =
      t +
      (m.sub === "TRACK" || m.mode === "HUNT"
        ? 2
        : 4 + 3 * Math.abs(Math.sin(m.uid + g.tick)));
    m.reflected = false;
    emit(g, m, "v2", m.mode === "HUNT" ? 85 : 58, "Сонар", "sound", true);
  }
  // The outgoing click precedes the return. Stopping during this window
  // leaves no moving surface for the receiver.
  if (t < m.pingEnd - 0.3) return;
  function cone(a) {
    const d = dist(m, a);
    return (
      d <= 8 &&
      !w.walls(m, a) &&
      (d < 0.1 ||
        Math.sin(m.heading) * (a.x - m.x) + Math.cos(m.heading) * (a.z - m.z) >
          d * 0.45)
    );
  }
  // A motion return must persist through the receiver's reaction window.
  // One ping yields at most one fix, even if the body keeps moving.
  const reflecting =
    p.moving && Math.hypot(p.vx, p.vz) > 0.1 && !p.hidden && cone(p);
  if (m.reflected) {
    if (t <= m.echoUntil && reflecting) {
      const e = bus.add("SOUND", p, 95, "echo_motion", "continuous");
      e.receiver = m.uid;
      e.continuation = true;
    } else m.echoUntil = 0;
    return;
  }
  if (t >= m.pingEnd) return;
  const moving = reflecting ? p : w.items.find((a) => a.flight && cone(a));
  const door =
    !moving &&
    Object.values(w.doors).find(
      (a) => a.open && cone(a) && !m.baseline.includes(a.i),
    );
  if (!moving && !door) return;
  m.reflected = true;
  const e = bus.add(
    "SOUND",
    moving || door,
    moving ? 95 : 45,
    moving ? "echo_motion" : "echo_door",
  );
  e.receiver = m.uid;
  e.ping = m.pingEnd;
  if (moving === p) {
    e.kind = "continuous";
    e.ttl = dt;
    m.echoUntil = t + monsters[2].reactionDelay + dt;
  }
}
function live(g, bus) {
  const { p, w, t } = g;
  const cell = w.index(p),
    hidden = p.cover?.phase === "inside";
  if (!p.hold && !p.lock && p.volume > 0)
    bus.add("SOUND", p, p.volume, "breath", "continuous");
  if (p.bpm > 140) bus.add("SOUND", p, 8, "heart", "continuous");
  if (!hidden && w.zone[cell] !== 4)
    bus.add("HEAT", p, 26, "body", "continuous");
  if (p.bleed && w.zone[cell] !== 4 && w.zone[cell] !== 5)
    bus.add("SCENT", p, 85, "blood", "continuous");
  if (p.foodUntil > t && w.zone[cell] !== 4 && w.zone[cell] !== 5)
    bus.add("SCENT", p, 42, "food", "continuous");
  for (const a of [...p.bag, ...w.items]) {
    if (!a.on || a.spent) continue;
    const o = a.x == null ? p : a;
    if (devices[a.id]) {
      const e = bus.add(
        "EM",
        o,
        devices[a.id],
        a.id === 8 ? "phone" : "lamp",
        "continuous",
      );
      e.device = a.signalId ??= ++w.signalId;
      if (o === p && hidden && !w.hides[p.cover.index].table) e.intensity -= 15;
    }
    if ([0, 1, 2, 6].includes(a.id)) {
      bus.add("HEAT", o, a.id === 6 ? 90 : 75, "flame", "continuous");
      bus.add("SOUND", o, a.id === 6 ? 60 : 5, "burn", "continuous");
    }
  }
  if (g.action?.type === "photo")
    bus.add("EM", p, 40, "polaroid_charge", "continuous");
  for (const m of w.monsters) {
    if (m.type === 2) echo(g, bus, m);
    // The local return of a lure has no range outside its acoustic pocket.
    if (
      m.type === 7 &&
      m.sub === "AMBUSH" &&
      !hidden &&
      dist(m, p) < 4 &&
      !w.walls(m, p)
    ) {
      bus.add("SOUND", p, 85, "lure_return", "continuous").receiver = m.uid;
    }
  }
}
export function publish(g) {
  const { w, t, p } = g;
  w.signalId ??= 0;
  let sequence = 0;
  const packets = [],
    maps = new Map();
  function add(
    channel,
    a,
    intensity,
    sourceKind,
    kind = "impulse",
    ttl = kind === "impulse" ? 1.25 : dt,
  ) {
    const e = {
      id: g.tick * 10000 + ++sequence,
      channel,
      pos: w.index(a),
      ...pos(a),
      intensity: clamp(intensity, 0, 100),
      kind,
      sourceKind,
      material: "",
      ttl,
      decayRate: 0,
      time: t,
    };
    if (a === p) {
      e.carried = true;
      e.cover = p.cover?.phase === "inside";
    }
    packets.push(e);
    return e;
  }
  const recent = g.ai
    ? (frames.get(w)?.recent || []).filter((e) => t - e.time < 1.6)
    : [];
  const bus = {
    packets,
    add,
    recent,
    power(e, i) {
      if (!maps.has(e.id)) maps.set(e.id, sound(w, e));
      return maps.get(e.id).get(i) || 0;
    },
  };
  const previous = frames.get(w);
  frames.set(w, bus);
  for (const a of events) {
    if (a.sensed || a.time > t) continue;
    a.sensed = true;
    if (a.fake || !a.loud || ["in", "out", "heart", "fire"].includes(a.mat))
      continue;
    if (a.sourceKind === "beacon") {
      for (const c of channels) add(c, a, 100, "beacon");
      continue;
    }
    const source =
      a.sourceKind ||
      sources[a.kind] ||
      (a.mat === "flint" ? "lighter" : a.mat === "chew" ? "eat" : a.mat);
    const channel = a.channel.toUpperCase();
    if (!channels.includes(channel)) continue;
    if (channel === "AIR") {
      const i = w.index(a);
      if (![i, i + 1, i - 1].some((j) => w.doors[j])) continue;
      w.drafts ??= {};
      for (const j of [i, i + 1, i - 1]) w.drafts[j] = t + 4;
    }
    if (channel === "VIBRATION" && a.carried && a.crouched) continue;
    const e = add(channel, a, a.intensity ?? a.loud, source);
    e.mat = a.mat;
    e.material = materials[a.mat] || a.mat;
    e.gait = a.gait;
    e.carried = a.carried;
    e.cover = a.cover;
    e.side = a.side;
    if (channel === "VIBRATION" && w.zone[e.pos] === 6) e.intensity *= 0.3;
  }
  // Only the chorus integrates other creatures' voices. Never feed its
  // own whisper layer back into group agitation.
  if (w.chorusSounds?.length) {
    for (const a of w.chorusSounds)
      add("SOUND", a, a.loud, "creature").choirOnly = true;
    w.chorusSounds.length = 0;
  }
  live(g, bus);
  for (const e of packets)
    if (e.kind === "continuous") {
      e.started = !previous?.packets.some(
        (a) =>
          a.kind === "continuous" &&
          a.sourceKind === e.sourceKind &&
          a.device === e.device &&
          a.receiver === e.receiver &&
          a.carried === e.carried,
      );
    }
  fields(g, bus);
  if (g.ai) for (const e of packets) if (e.kind === "impulse") recent.push(e);
  return bus;
}
