import { random, emit, trace, dt, dist, clamp, pos } from "../core/base.js";
import { monsters } from "../data/monsters.js";
import { publish } from "../core/stimuli.js";
import { receive, resolve, accept } from "./perception.js";
import { aim, local } from "./navigation.js";
import {
  initMotion,
  stepMotion as move,
  finishMotion,
  sweep,
} from "./motion.js";
import { anchor, segment, safe } from "./space.js";
export { sound } from "../core/stimuli.js";

function roll(m) {
  m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0;
  return m.seed / 4294967296;
}
function initialise(g, m) {
  const w = g.w;
  m.uid ??= w.monsters.indexOf(m) + 1;
  m.seed = (g.seed || 1) + m.uid * 533 + (g.floor || 1) * 4321;
  Object.assign(m, {
    mode: "DORMANT",
    sub: "",
    confidence: 0,
    pending: [],
    memory: {},
    lastKnownPos: null,
    heard: -100,
    voice: g.t + 8 + 12 * roll(m),
    next: 0,
    goal: m.home,
    path: [],
    until: g.t + 6,
    ping: g.t + 4 + 3 * roll(m),
    pingEnd: 0,
    listenAt: g.t + 6 + 4 * roll(m),
    clips: [],
    baseline: Object.values(w.doors)
      .filter((d) => d.open)
      .map((d) => d.i),
    radius: 8 + 6 * roll(m),
    heading: m.heading || 0,
  });
  if (m.type === 6) m.sub = "AMBUSH";
  if (m.type === 9) w.choir ??= { A: 0, pending: [], scatter: 0 };
  if (m.type === 8 && w.angry) m.grudge = true;
  initMotion(m);
  return m;
}
function deposit(w, m, item, j) {
  const a = w.point(m.home),
    angle = j * 2.4;
  Object.assign(item, {
    x: a.x + 0.39 * Math.cos(angle),
    z: a.z + 0.36 * Math.sin(angle),
    nest: true,
    dropped: false,
  });
  delete item.y;
  delete item.attitude;
  delete item.spin;
}
export function spawn(g, type, index) {
  const { w } = g;
  const make = (i) => {
    const m = { ...w.point(i), type, home: i };
    const p = anchor(w, type, m);
    if (p && type !== 6) Object.assign(m, p);
    w.monsters.push(m);
    return initialise(g, m);
  };
  const m = make(index);
  if (w.top) return m;
  if (type === 8) {
    m.home =
      w.rooms.find((i) => w.zone[i] === 3 && w.free.includes(i)) ?? index;
    Object.assign(m, anchor(w, type, w.point(m.home)) ?? pos(m), {
      goal: m.home,
    });
    const loot = w.items.filter(
      (a) =>
        !a.y &&
        !a.nest &&
        ![27, 28, 37].includes(a.id) &&
        w.free.includes(w.index(a)),
    );
    const n = Math.min(
      loot.length,
      clamp(Math.round(w.items.length * 0.2), 4, 8),
    );
    for (let j = 0; j < n; j++)
      deposit(w, m, loot.splice(Math.floor(roll(m) * loot.length), 1)[0], j);
  }
  if (type === 9) {
    const count = 5 + Math.floor(roll(m) * 4);
    for (let j = 1; j < count; j++) {
      const spot = local(
        w,
        m,
        2,
        7,
        roll(m),
        (i) => !w.monsters.some((a) => dist(w.point(i), a) < 0.75),
      );
      const b = make(w.index(spot));
      if (dist(m, b) < 0.5)
        Object.assign(
          b,
          anchor(w, 9, {
            x: m.x + 0.65 * Math.cos(j * 2.4),
            z: m.z + 0.65 * Math.sin(j * 2.4),
          }) || pos(b),
        );
    }
  }
  return m;
}
export function populateEnemies(g) {
  const { w, floor: f } = g;
  const r = random(g.seed + f * 7613),
    pick = (a) => a[Math.floor(r() * a.length)];
  const types = monsters.flatMap((c, k) => (f >= c.floor ? [k] : []));
  const free = w.free.filter((i) => dist(w.point(i), w.point(w.start)) > 19);
  if (w.top) {
    // A resident patrol hears the first broadcast before reinforcements arrive.
    const away = free.filter((i) => dist(w.point(i), w.beacon) > 12);
    spawn(g, pick([0, 1, 2]), pick(away.length ? away : free));
    return;
  }
  for (let n = 0; n < Math.min(5, Math.ceil(f / 2)); n++) {
    const k = types.splice(Math.floor(r() * types.length), 1)[0];
    const habitat = { 3: 0, 5: 1, 8: 3, 9: 6 }[k];
    const fits =
      k === 3 || k === 4
        ? free.filter((i) => {
            const a = safe(w, k, w.point(i));
            return (
              a &&
              [1, -1, w.n, -w.n].some(
                (j) => w.grid[i + j] === 0 && segment(w, k, a, w.point(i + j)),
              )
            );
          })
        : free;
    const choices = fits.filter((i) =>
      k === 2
        ? [1, w.n].some((d) =>
            [-2, -1, 1, 2].every((j) => w.grid[i + d * j] === 0),
          )
        : w.zone[i] === habitat,
    );
    if (k === 6) {
      const gates = Object.values(w.doors).filter(
        (d) => !d.lock && dist(d, w.point(w.start)) > 10,
      );
      const count = Math.ceil(gates.length / (2 + r()));
      for (let j = 0; j < count; j++)
        spawn(g, k, gates.splice(Math.floor(r() * gates.length), 1)[0].i);
    } else
      spawn(g, k, pick(choices.length ? choices : fits.length ? fits : free));
    g.types ??= [];
    if (!g.types.includes(k)) g.types.push(k);
  }
}
function state(m, mode, sub = "", until = 0) {
  m.mode = mode;
  m.sub = sub;
  m.until = until;
  m.pause = 0;
  m.scan = 0;
  m.blocked = false;
}
function search(g, m) {
  state(m, "SEARCH", "", g.t + monsters[m.type].searchTime);
  m.target = null;
  m.path = [];
  m.checked = false;
}
function home(g, m) {
  state(m, "RETURN");
  aim(g.w, m, g.w.point(m.home));
}
function lure(g, m) {
  const { w, t } = g;
  state(m, "INVESTIGATE", "LURE", t + 9.7);
  const dark = (i) => !w.items.some((a) => a.on && dist(a, w.point(i)) < 4);
  const target = local(w, m.lastKnownPos, 6, 12, roll(m), dark);
  aim(w, m, target);
  m.playAt = t + 4.4;
}
function reply(g, m) {
  const escalated = g.floor >= 6 && m.ignored >= 2;
  const clip = m.clips.at(-1);
  const mat = escalated ? (roll(m) < 0.5 ? "rattle" : "alarm") : clip.mat;
  const e = emit(g, m, mat, Math.max(45, clip.intensity), "", "sound", true);
  e.mimic = true;
  e.gait = clip.gait;
  e.pitch = roll(m) < 0.5 ? 0.85 : 1.15;
  trace(g, m, "uv", 100, 120);
  state(m, "INVESTIGATE", "AMBUSH", g.t + 8 + 7 * roll(m));
}
function respond(g, m, e) {
  const { t, w } = g,
    k = m.type,
    src = e.sourceKind,
    cfg = monsters[k];
  if (src === "beacon") {
    m.confidence = 0.9;
    state(m, "HUNT", "BEACON");
    aim(w, m, m.lastKnownPos);
    return;
  }
  if (k === 6) {
    const home = w.point(m.home),
      side = e.side || Math.sign(e.x - home.x) || 1;
    const run = src === "passage";
    state(m, "HUNT", run ? "SWEEP" : "STIR", t + (run ? 1.67 : cfg.loseTime));
    m.confidence = 0.9;
    m.side = side;
    aim(w, m, { x: home.x + side * (run ? 4 : 2), z: home.z });
    return;
  }
  if (k === 7) {
    if (src === "lure_return") {
      m.confidence = 0.9;
      state(m, "HUNT");
      aim(w, m, m.lastKnownPos);
    } else {
      m.clips.push(e);
      if (m.clips.length > 6) m.clips.shift();
      lure(g, m);
    }
    return;
  }
  if (k === 8) {
    if (src === "theft") {
      m.grudge = true;
      w.angry = true;
    }
    if (m.grudge) {
      m.confidence = 1;
      state(m, "HUNT", "GRUDGE");
    } else if (src === "jingle") {
      if (m.cargo) return;
      state(m, "INVESTIGATE", "STALK", t + 9);
    } else if (!m.cargo) state(m, "INVESTIGATE", "COLLECT", t + 16);
    if (!m.cargo || m.grudge) aim(w, m, m.lastKnownPos);
    return;
  }
  if (k === 4) {
    state(m, "HUNT", "SPRINT");
    m.confidence = Math.max(m.confidence, 0.95);
    aim(w, m, m.lastKnownPos);
    return;
  }
  if (k === 2) {
    if (src === "echo_motion") {
      if (m.prevPing && e.ping - m.prevPing <= 2.1)
        m.confidence = Math.max(m.confidence, 0.85);
      m.prevPing = e.ping;
      m.ping = Math.min(m.ping, e.ping - 0.4 + 2);
    } else {
      m.baseline.push(e.pos);
      m.prevPing = 0;
    }
  }
  const fresh = k === 1 && e.channel === "SCENT" && (e.age || 0) < 30;
  if (k === 3 && m.sub === "GRAZE" && t < m.until) return;
  const hunt = m.confidence >= 0.6 || m.mode === "HUNT";
  const sub = fresh || (k === 2 && src === "echo_motion") ? "TRACK" : "";
  if (hunt && m.mode !== "HUNT")
    emit(g, m, "danger", 54, "Погоня", "sound", true);
  if (m.sub === "SNIFF_CIRCLE" && !hunt && dist(m.lastKnownPos, m.circle) < 0.5)
    return;
  state(m, hunt ? "HUNT" : "INVESTIGATE", sub);
  aim(w, m, m.lastKnownPos);
}

function collector(g, m) {
  const { w, t } = g;
  if (m.grudge) return false;
  if (m.cargo) {
    if (m.sub !== "NEST") {
      state(m, "RETURN", "NEST");
      aim(w, m, w.point(m.home));
    }
    if (move(g, m, monsters[8].investigate * 0.7)) {
      m.placeAt ??= t + 0.55;
      if (t < m.placeAt) return true;
      m.placeAt = null;
      deposit(w, m, m.cargo, w.items.filter((a) => a.nest).length);
      w.items.push(m.cargo);
      m.cargo = null;
      home(g, m);
    }
    return true;
  }
  if (m.sub === "STALK") {
    if (t > m.until) home(g, m);
    else if (dist(m, m.lastKnownPos) > 4) {
      aim(w, m, m.lastKnownPos);
      move(g, m, monsters[8].investigate);
    } else if (dist(m, m.lastKnownPos) < 3) {
      if (dist(m.target, m.lastKnownPos) < 3)
        aim(w, m, local(w, m.lastKnownPos, 3, 5, roll(m)));
      move(g, m, monsters[8].investigate);
    }
    return true;
  }
  if (m.sub !== "COLLECT") return false;
  if (t > m.until) {
    home(g, m);
    return true;
  }
  if (move(g, m, monsters[8].investigate)) {
    const a = w.items.find(
      (a) =>
        a.dropped &&
        !a.spent &&
        !a.nest &&
        !a.singleMatch &&
        !a.flight &&
        dist(m, a) < 1.25,
    );
    if (a) {
      m.pickAt ??= t + 0.6;
      if (t < m.pickAt) return true;
      m.pickAt = null;
      w.items.splice(w.items.indexOf(a), 1);
      m.cargo = a;
      aim(w, m, w.point(m.home));
    } else if (!w.items.some((a) => a.flight)) home(g, m);
  }
  return true;
}
function doorAmbush(g, m) {
  const { w, t } = g,
    home = w.point(m.home);
  if (m.sub === "AMBUSH") return;
  if (m.sub === "STIR" && t >= m.until) {
    m.sub = "SWEEP";
    m.until = t + 1.67;
    emit(g, m, "inhale", 50, "Вдох ткани", "sound", true);
    aim(w, m, { x: home.x - 2 * m.side, z: home.z });
  }
  if (m.sub === "SWEEP" && t >= m.until) {
    state(m, "RETURN", "RESET");
    aim(w, m, home);
  }
  sweep(g, m);
  if (
    m.sub === "RESET" &&
    (dist(m, home) < 0.004 || g.t - m.motion.start > 1.75)
  )
    state(m, "DORMANT", "AMBUSH");
}

function chorus(g, bus) {
  const { w, t } = g,
    c = w.choir;
  if (!c || w.top) return;
  const group = w.monsters.filter((m) => m.type === 9);
  if (!group.length) return;
  if (c.scatter > t) return;
  const sums = { SOUND: 0, SCENT: 0, HEAT: 0 };
  let dominant, shock;
  for (const e of bus.packets) {
    if (!(e.channel in sums) || e.receiver != null || e.sourceKind === "beacon")
      continue;
    const d = Math.min(...group.map((m) => dist(m, e)));
    if (d > 10) continue;
    if (
      e.sourceKind === "body" &&
      !group.some((m) => dist(m, e) <= 4 && !w.walls(m, e))
    )
      continue;
    if (e.kind === "impulse" && e.intensity > 80 && d <= 5) shock = e;
    if (e.kind === "impulse") c.pulse = { e, end: t + 0.55 };
    sums[e.channel] = Math.max(sums[e.channel], e.intensity);
    if (!dominant || dominant.intensity < e.intensity) dominant = e;
  }
  if (c.pulse?.end > t) {
    const e = c.pulse.e;
    sums[e.channel] = Math.max(sums[e.channel], e.intensity);
    if (!dominant || dominant.intensity < e.intensity) dominant = e;
  }
  c.A = clamp(
    c.A + dt * ((sums.SOUND + sums.SCENT + sums.HEAT) * 0.0012 - 0.03),
  );
  if (shock || (dominant && g.tick % 15 === 0))
    c.pending.push({
      e: shock || dominant,
      shock: !!shock,
      due: t + monsters[9].reactionDelay,
    });
  while (c.pending.length && c.pending[0].due <= t + 1e-8) {
    const { e, shock } = c.pending.shift();
    if (shock) {
      c.A = 0.2;
      c.scatter = t + 10;
      c.pending = [];
      c.pulse = null;
    }
    for (const m of group) {
      accept(g, m, e, e.intensity);
      if (shock) {
        state(m, "RETURN", "SCATTER", c.scatter);
        const a =
          dist(m, e) < 0.1 ? m.uid * 2.4 : Math.atan2(m.z - e.z, m.x - e.x);
        const p = { x: m.x + Math.cos(a) * 8, z: m.z + Math.sin(a) * 8 };
        aim(
          w,
          m,
          segment(w, 9, m, p)
            ? p
            : local(w, m, 5, 10, roll(m), (i) => dist(w.point(i), e) > 6),
        );
      } else if (c.A > 0.7) {
        if (m.sub !== "MOB") m.voice = t;
        state(m, "HUNT", "MOB");
        m.confidence = Math.max(0.85, m.confidence);
        aim(w, m, m.lastKnownPos);
      }
    }
  }
  for (const m of group) {
    if (m.sub === "SCATTER" && t >= c.scatter) {
      state(m, "RETURN", "REGROUP", t + 9);
      aim(w, m, w.point(m.home));
    } else if (m.sub === "MOB" && c.A <= 0.7)
      state(m, "PATROL", "WATCH", t + 1);
  }
}
function orbit(g, m, center, age, sniff) {
  const w = g.w;
  if (m.orbitAt > g.t && m.target) return;
  m.orbitAt = g.t + 0.4;
  const r = sniff ? 2 : 1.5 + 0.35 * age;
  m.spin ??= 1;
  if (m.orbitStart !== m.until) {
    m.orbitStart = m.until;
    m.theta0 = Math.atan2(m.z - center.z, m.x - center.x);
  }
  const base = m.theta0;
  const omega = sniff ? Math.PI / 3 : 0.8;
  let a = base + m.spin * omega * (age + 0.9);
  for (let j = 0; j < 8; j++) {
    const p = { x: center.x + Math.cos(a) * r, z: center.z + Math.sin(a) * r };
    if ((!sniff || w.zone[w.index(p)] !== 4) && segment(w, m.type, m, p)) {
      aim(w, m, p);
      return;
    }
    if (!j) {
      m.spin *= -1;
      m.theta0 = a - m.spin * omega * (age + 0.9);
    }
    a = base + m.spin * (0.68 + j * 0.52);
  }
  if (!m.target || dist(m, m.target) < 0.3)
    aim(w, m, local(w, center, 1, r + 1, roll(m)));
}
function actions(g, m) {
  const { t, w } = g,
    k = m.type,
    cfg = monsters[k];
  if (m.sub === "BEACON") {
    move(g, m, cfg.hunt);
    return;
  }
  if (
    k === 1 &&
    m.evidence?.channel === "SCENT" &&
    m.target &&
    (m.mode === "HUNT" || m.mode === "INVESTIGATE") &&
    (w.zone[w.index(m)] === 4 || m.path.some((i) => w.zone[i] === 4))
  ) {
    m.confidence = 0;
    m.path = [];
    m.target = null;
    state(m, "INVESTIGATE", "SNIFF_CIRCLE", t + 6);
    m.circle = pos(m);
  }
  if (k === 6) return doorAmbush(g, m);
  if (k === 9 && !w.top) {
    if (m.sub === "REGROUP") {
      if (move(g, m, cfg.patrol * 0.9) || t >= m.until)
        state(m, "PATROL", "WATCH", t + 1);
      return;
    }
    if (m.retreat > t) {
      if (m.sub !== "FLEE") {
        state(m, "RETURN", "FLEE", m.retreat);
        aim(w, m, local(w, m, 4, 8, roll(m)));
      }
      move(g, m, cfg.hunt);
      return;
    }
    if (m.sub === "MOB" || m.sub === "SCATTER") {
      move(g, m, m.sub === "MOB" ? cfg.hunt : 4.5);
      return;
    }
    if (t >= m.until) {
      const watch = m.sub === "SKITTER";
      state(m, "PATROL", watch ? "WATCH" : "SKITTER", t + 1 + 2 * roll(m));
      if (!watch) {
        const a = roll(m) * Math.PI * 2,
          d = 0.5 + 0.5 * roll(m);
        const p = { x: m.x + d * Math.cos(a), z: m.z + d * Math.sin(a) };
        aim(
          w,
          m,
          segment(w, 9, m, p) ? p : local(w, w.point(m.home), 1, 3, roll(m)),
        );
      }
    }
    if (m.sub === "SKITTER") move(g, m, cfg.patrol);
    return;
  }
  if (k === 8 && collector(g, m)) return;
  if (k === 7) {
    if (m.sub === "LURE") {
      const arrived = move(g, m, cfg.patrol);
      if ((arrived && t >= m.playAt) || t >= m.until) reply(g, m);
      return;
    }
    if (m.sub === "AMBUSH") {
      if (t >= m.until) {
        m.ignored = (m.ignored || 0) + 1;
        lure(g, m);
      }
      return;
    }
  }
  if (k === 4) {
    if (m.sub === "SPRINT" && move(g, m, cfg.hunt))
      state(m, "INVESTIGATE", "FEEL", t + 3);
    if (m.sub === "FEEL" && t >= m.until) state(m, "DORMANT", "", t + 20);
    return;
  }
  if (m.sub === "DOCK") {
    if (t >= m.until) {
      state(m, "INVESTIGATE", "FEED", t + 3);
      m.voice = t;
    }
    return;
  }
  if (m.sub === "FEED") {
    if (t >= m.until) {
      m.drain = m.feeding;
      m.feeding = null;
      m.sated = t + 20;
      state(m, "PATROL", "SATIATED", m.sated);
      m.confidence = 0;
      aim(w, m, w.point(m.home));
    }
    return;
  }
  if (m.sub === "SATIATED" && t >= m.sated) state(m, "PATROL");
  if (m.mode === "DORMANT") {
    if (t < m.until) return;
    state(m, "PATROL");
    m.target = null;
  }
  if (m.sub === "GRAZE") {
    if (t < m.until) return;
    search(g, m);
  }
  if (m.sub === "SNIFF_CIRCLE") {
    if (t >= m.until) {
      search(g, m);
      return;
    }
    orbit(g, m, m.circle, t - (m.until - 6), true);
    move(g, m, 2.1);
    return;
  }
  if (m.mode === "HUNT" && t - m.heard > cfg.loseTime && !m.grudge)
    search(g, m);
  if (m.mode === "INVESTIGATE" || m.mode === "HUNT") {
    if (!m.target) return;
    const arrived = move(
      g,
      m,
      m.mode === "HUNT"
        ? cfg.hunt
        : cfg.investigate * (k === 1 && m.sub === "TRACK" ? 1.3 : 1),
    );
    if (
      k === 5 &&
      m.evidence?.device &&
      !m.evidence.carried &&
      w.items.some(
        (a) =>
          a.signalId === m.evidence.device &&
          a.on &&
          !a.flight &&
          dist(m, a) < 0.9,
      ) &&
      !w.walls(m, m.target)
    ) {
      m.feeding = m.evidence.device;
      m.motion.dockHeight = m.motion.y;
      m.motion.dock = {
        ...pos(m),
        vx: m.motion.vx,
        vz: m.motion.vz,
        to: pos(m.lastKnownPos),
      };
      state(m, "INVESTIGATE", "DOCK", t + 0.4);
      return;
    }
    if (!arrived) return;
    if (m.grudge) return;
    if (k === 2 && m.mode === "HUNT" && !m.scan) {
      m.ping = t + dt;
      m.scan = t + cfg.scan;
    } else if (k === 1 && m.mode !== "HUNT") {
      state(m, "INVESTIGATE", "SNIFF_CIRCLE", t + 6);
      m.circle = pos(m);
      m.target = null;
    } else if (
      k === 3 &&
      (m.mode !== "HUNT" || m.evidence?.sourceKind === "heat")
    )
      state(m, "INVESTIGATE", "GRAZE", t + 2 + 2 * roll(m));
    else if (!m.scan) m.scan = t + cfg.scan;
    else if (t >= m.scan) search(g, m);
    return;
  }
  if (m.mode === "RETURN") {
    if (move(g, m, cfg.patrol * 0.9)) {
      state(m, "PATROL");
      m.confidence = 0;
      m.target = null;
    }
    return;
  }
  const searching = m.mode === "SEARCH";
  if (searching && t >= m.until) {
    home(g, m);
    return;
  }
  if (k === 0 && t >= m.listenAt) {
    m.sub = "LISTEN";
    m.pause = t + 3 + 2 * roll(m);
    m.listenAt = m.pause + 6 + 4 * roll(m);
  }
  if (searching && !m.checked && w.hides.some((a) => dist(a, m) < 1.5)) {
    m.pause = t + 3;
    m.checked = true;
    m.sub = "LISTEN";
  }
  if (t < m.pause) return;
  if (m.sub === "LISTEN") m.sub = "";
  if (searching && m.lastKnownPos) {
    orbit(g, m, m.lastKnownPos, cfg.searchTime - (m.until - t), false);
    move(g, m, cfg.investigate * 0.8);
    return;
  }
  if (!m.target || move(g, m, cfg.patrol * (m.sated > t ? 0.45 : 1))) {
    const center = (searching && m.lastKnownPos) || w.point(m.home);
    aim(w, m, local(w, center, 2, searching ? 8 : m.radius, roll(m)));
    m.pause = t + roll(m) * 0.9;
  }
}
function voice(g, m) {
  const { t, w } = g;
  if (
    t < m.voice ||
    m.sub === "LISTEN" ||
    m.sub === "SCATTER" ||
    m.type === 2 ||
    (m.sub === "AMBUSH" && m.type === 7)
  )
    return;
  const special = {
    GRAZE: "bubble",
    SNIFF_CIRCLE: "sniff",
    FEED: "arc",
    MOB: "shriek",
  };
  const mat = special[m.sub] || "v" + m.type;
  const loud =
    m.type === 9
      ? 13 + 55 * w.choir.A
      : m.sub === "FEED"
        ? 30 + 15 * (3 - m.until + t)
        : 34;
  emit(g, m, mat, loud, "", "sound", true);
  m.voice =
    t +
    (special[m.sub]
      ? 0.55
      : m.type === 9
        ? 1.4 + roll(m) * 2
        : 8 + 12 * roll(m));
  if (m.type !== 9 && w.choir)
    (w.chorusSounds ??= []).push({ ...pos(m), loud, mat });
}
export function enemies(g) {
  const { w, t } = g;
  for (const m of w.monsters) if (!m.pending) initialise(g, m);
  for (const trap of w.traps)
    if (!trap.spent && w.monsters.some((m) => dist(trap, m) < 1.12)) {
      trap.spent = true;
      emit(g, trap, "tin", 70, "Растяжка");
    }
  const bus = publish(g);
  chorus(g, bus);
  for (const m of w.monsters) {
    if (!m.grudge) m.confidence = clamp(m.confidence - 0.05 * dt);
    if (g.tick % 300 === 0)
      for (const key in m.memory)
        if (m.memory[key].end < t) delete m.memory[key];
    receive(g, m, bus);
    resolve(g, m, bus, respond);
    if (
      ["FEED", "DOCK"].includes(m.sub) &&
      !w.items.some((a) => a.signalId === m.feeding && a.on)
    ) {
      m.feeding = null;
      search(g, m);
    }
    const before = m.sub;
    m.walking = false;
    actions(g, m);
    finishMotion(g, m);
    if (
      before !== m.sub &&
      ["GRAZE", "SNIFF_CIRCLE", "FEED", "MOB"].includes(m.sub)
    )
      m.voice = t;
    voice(g, m);
    if (g.tick % 30 === 0) trace(g, m, "uv", 100, 120);
  }
}
