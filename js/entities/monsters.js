import { exposed } from "./cover.js";
import { recordEncounter } from "../core/collection.js";
import {
  random,
  emit,
  events,
  trace,
  dt,
  dist,
  clamp,
  pos,
  dir,
} from "../core/base.js";
import { item } from "../data/items.js";
export function spawn(g, type, index) {
  let w = g.w,
    a = w.point(index);
  let m = {
    ...a,
    type,
    home: index,
    mode: "DORMANT",
    until: g.t + (w.top ? 0 : 6),
    power: 0,
    path: [],
    voice: g.t + 1,
    heading: 0,
    next: 0,
    heard: 0,
    goal: index,
    ping: g.t + 4,
  };
  if (type === 8) {
    m.home = w.rooms.find((i) => w.zone[i] === 3) ?? index;
    Object.assign(m, w.point(m.home));
    for (let j = 0; j < 3; j++)
      w.items.push(
        item([13, 15, 11][j], { ...pos(m), x: m.x + j * 0.27, nest: true }),
      );
  }
  w.monsters.push(m);
  return m;
}
export function populateEnemies(g) {
  let w = g.w,
    f = g.floor,
    r = random(g.seed + f * 7613);
  if (w.top) return;
  let candidates =
    f < 3
      ? [0, 4]
      : [
          0,
          1,
          2,
          3,
          4,
          6,
          7,
          8,
          ...(f >= 4 ? [9] : []),
          ...(f >= 5 ? [5] : []),
        ];
  for (let j = 0; j < Math.min(5, Math.ceil(f / 2)); j++) {
    let type = candidates.splice(Math.floor(r() * candidates.length), 1)[0];
    let choices =
      type === 6
        ? Object.keys(w.doors).map(Number)
        : w.free.filter((i) => dist(w.point(i), g.p) > 19);
    spawn(g, type, choices[Math.floor(r() * choices.length)]);
    g.types ??= [];
    if (!g.types.includes(type)) g.types.push(type);
  }
}
function route(w, from, to) {
  let open = [from],
    prev = new Map([[from, null]]),
    cost = new Map([[from, 0]]),
    n = w.n;
  let score = (i) =>
    cost.get(i) +
    Math.abs((i % n) - (to % n)) +
    Math.abs(Math.floor(i / n) - Math.floor(to / n));
  while (open.length) {
    let best = 0;
    for (let j = 1; j < open.length; j++)
      if (score(open[j]) < score(open[best])) best = j;
    let i = open.splice(best, 1)[0];
    if (i === to) {
      let path = [];
      while (i !== from) {
        path.push(i);
        i = prev.get(i);
      }
      return path.reverse();
    }
    for (let k of [i + 1, i - 1, i + n, i - n]) {
      if (w.grid[k] !== 0 || w.doors[k]?.lock) continue;
      let v = cost.get(i) + 1;
      if (v < (cost.get(k) ?? Infinity)) {
        cost.set(k, v);
        prev.set(k, i);
        open.push(k);
      }
    }
  }
  return [];
}
export function sound(w, e) {
  let start = w.index(e),
    power = new Map(),
    queue = [start],
    base = e.loud - (w.zone[start] === 5 ? 30 : w.zone[start] === 6 ? 10 : 0);
  power.set(start, base);
  for (let j = 0; j < queue.length; j++) {
    let i = queue[j];
    for (let k of [i - 1, i + 1, i - w.n, i + w.n]) {
      if (w.grid[k] === 1 || w.grid[k] == null) continue;
      let v =
        power.get(i) -
        6 -
        (w.doors[k] ? (w.doors[k].open ? 5 : 25) : 0) -
        (w.zone[k] === 6 ? 10 : 0);
      if (v > 0 && v > (power.get(k) || 0)) {
        power.set(k, v);
        queue.push(k);
      }
    }
  }
  return power;
}
function sense(g, m, a, power) {
  if (power <= 0 || m.flee > g.t) return;
  let w = g.w,
    i = w.index(a);
  if (w.grid[i] !== 0) return;
  if (power < m.power * 0.42 && m.mode === "HUNT") return;
  m.heard = g.t;
  m.power = clamp(m.power * 0.78 + power, 0, 150);
  m.last = pos(a);
  if (i !== m.goal) {
    m.goal = i;
    m.path = [];
    m.next = 0;
  }
  let hunt = m.power >= 58;
  if (hunt && m.mode !== "HUNT" && dist(m, g.p) < 13)
    emit(g, m, "danger", 60, "Погоня", "sound", true);
  m.mode = hunt ? "HUNT" : "INVESTIGATE";
  m.until = g.t + (hunt ? 4 : 6);
}
export function listen(g, m, e, map) {
  if (e.fake || m.mode === "DORMANT" || m.flee > g.t) return;
  let w = g.w,
    d = dist(e, m),
    k = m.type,
    c = e.channel;
  if (c === "beacon") {
    sense(g, m, e, 100);
    return;
  }
  if (k === 4 && c === "vibration" && d < e.loud * 0.23)
    sense(g, m, e, e.loud * 1.2);
  if (k === 6 && c === "air" && d < 9) sense(g, m, e, e.loud * 1.5);
  if (k === 5 && c === "em" && d < 4) sense(g, m, e, 30);
  if (c !== "sound") return;
  let v = map?.get(w.index(m)) || 0;
  if (e.mat === "heart" && d < 2 && e.loud && k === 0) sense(g, m, e, 30);
  if (k === 0 && v > 3) sense(g, m, e, v * 3);
  if (k === 7 && v > 6 && e.loud > 18 && !e.mat.startsWith("v")) {
    m.clip = e;
    if (!m.repeat) m.repeat = g.t + 3;
    sense(g, m, e, v * 0.74);
  }
  if (k === 8 && w.angry && v > 5) sense(g, m, e, v * 1.5);
  if (k === 8 && v > 2 && e.mat === "ring") sense(g, m, e, w.angry ? 90 : 11);
  if (k === 9) {
    if (e.loud >= 60 && v > 5) {
      m.flee = g.t + 10;
      m.mode = "RETURN";
      m.power = 0;
      m.goal = w.free.reduce((i, j) =>
        dist(w.point(i), e) > dist(w.point(j), e) ? i : j,
      );
      m.path = [];
      m.next = 0;
    } else if (v > 0) sense(g, m, e, v * 0.73);
  }
}
export function sniff(g, m) {
  let { w, t } = g,
    k = m.type;
  if (![1, 3, 5, 9].includes(k)) return;
  let best = 0,
    loc;
  for (let [i, row] of Object.entries(w.fields)) {
    let a = w.point(+i),
      d = dist(m, a),
      v = 0;
    for (let [name, f] of Object.entries(row)) {
      if (name === "uv") continue;
      let kind = name === "heat" ? 3 : name === "em" ? 5 : 1;
      if (kind !== k && k !== 9) continue;
      if (kind === 1 && (w.zone[i] === 4 || w.zone[i] === 5)) continue;
      let strength = f.value * clamp((f.end - t) / f.seconds);
      let radius = f.range || strength * 0.135;
      if (d <= radius) v += strength * (1 - (0.54 * d) / (radius || 1));
    }
    if (v > best) {
      best = v;
      loc = a;
    }
  }
  if (best > (k === 3 ? 23 : k === 1 ? 16 : 26)) sense(g, m, loc, best * 0.68);
}
export function ping(g, m) {
  let w = g.w;
  emit(g, m, "v2", 64, "Сонар", "sound", true);
  function cone(a) {
    return (
      dist(m, a) < 8 &&
      Math.sin(m.heading) * (a.x - m.x) + Math.cos(m.heading) * (a.z - m.z) >
        dist(m, a) * 0.36 &&
      !w.walls(m, a)
    );
  }
  for (let d of Object.values(w.doors))
    if (d.open && cone(d)) sense(g, m, d, 24);
  if (g.p.moving && !g.p.hidden && cone(g.p)) sense(g, m, g.p, 87);
}
function collector(g, m) {
  let w = g.w,
    i = w.index(m);
  if (w.angry) return;
  if (m.cargo) {
    if (i === m.home) {
      delete m.cargo.y;
      delete m.cargo.attitude;
      delete m.cargo.spin;
      Object.assign(m.cargo, pos(m), { nest: true });
      w.items.push(m.cargo);
      m.cargo = null;
    } else m.goal = m.home;
  } else {
    let a = w.items.find(
      (a) => !a.nest && !a.on && !a.flight && dist(a, m) < 7,
    );
    if (a) {
      if (dist(m, a) < 1.42) {
        m.cargo = a;
        w.items.splice(w.items.indexOf(a), 1);
        m.goal = m.home;
      } else m.goal = w.index(a);
    }
  }
}
export function enemies(g) {
  let { w, p, t, tick } = g;
  for (let e of events) {
    if (e.fake || !e.loud) continue;
    let map = e.channel === "sound" ? sound(w, e) : null;
    for (let m of w.monsters) listen(g, m, e, map);
  }
  let fear = 0,
    start = performance.now();
  for (let m of w.monsters) {
    let k = m.type,
      i = w.index(m);
    if (!m.recorded && dist(m, p) <= 3 && !w.walls(m, p)) recordEncounter(g, m);
    if (m.mode === "DORMANT") {
      if (t < m.until) continue;
      m.mode = "PATROL";
    }
    if (k === 8 && w.angry && !m.angry) {
      m.angry = true;
      sense(g, m, w.point(m.home), 100);
    }
    if (m.voice <= t) {
      if (k !== 2) emit(g, m, "v" + k, k === 9 ? 42 : 31, "", "sound", true);
      m.voice = t + 2 + Math.abs(Math.sin(t * 5 + k)) * 3;
      if (k === 0) m.stop = t + 0.68;
    }
    if (k === 7 && m.repeat < t) {
      const reply = emit(
        g,
        m,
        m.clip.mat,
        m.clip.loud,
        m.clip.kind,
        "sound",
        true,
      );
      reply.gait = m.clip.gait;
      reply.mimic = true;
      delete m.repeat;
    }
    if (k === 2 && m.ping <= t) {
      ping(g, m);
      m.ping = t + 4 + Math.abs(Math.sin(t)) * 3;
    }
    if (tick % 30 === 0) {
      trace(g, m, "uv", 100, 120);
      sniff(g, m);
      if (k === 8) collector(g, m);
    }
    m.power = Math.max(0, m.power - dt * 8);
    if (t > m.until && ["INVESTIGATE", "HUNT"].includes(m.mode)) {
      m.mode = "SEARCH";
      m.until = t + 8 + Math.abs(Math.sin(t)) * 7;
      m.power = 0;
    }
    if (m.mode === "SEARCH" && t > m.until) {
      m.mode = "RETURN";
      m.goal = m.home;
      m.path = [];
    }
    if (m.mode === "RETURN" && i === m.goal && !(m.flee > t)) m.mode = "PATROL";
    if (
      (m.mode === "PATROL" || m.mode === "SEARCH") &&
      i === m.goal &&
      !m.path.length &&
      k !== 6
    ) {
      let set =
        m.mode === "SEARCH"
          ? w.free.filter((j) => dist(w.point(j), m.last) < 6)
          : w.junctions;
      m.goal = set[(tick * 17 + g.seed + k) % set.length] ?? m.home;
    }
    if (
      m.goal !== i &&
      !m.path.length &&
      t >= m.next &&
      performance.now() - start < 2
    ) {
      m.path = route(w, i, m.goal);
      m.next = t + 0.35;
      if (!m.path.length) m.goal = i;
    }
    let dest = m.path.length
      ? w.point(m.path[0])
      : m.last &&
          ["HUNT", "INVESTIGATE"].includes(m.mode) &&
          w.index(m.last) === i
        ? m.last
        : null;
    if (dest && !(m.stop > t)) {
      let d = dist(m, dest);
      if (d < 0.08) m.path.shift();
      else {
        let door = w.doors[m.path[0]];
        if (door && !door.open && d < 1.27) {
          door.side = m.x > door.x ? -1 : 1;
          door.open = true;
          emit(
            g,
            door,
            "door",
            door.oil || door.tape ? 6 : 50,
            "Дверь",
            "sound",
            true,
          );
        }
        if (door && Math.abs(door.swing || 0) < 1.1 && d < 0.68) continue;
        let speed =
          m.flee > t
            ? 4
            : m.mode === "HUNT"
              ? [3, 3.65, 3, 1.52, 4.4, 3.8, 2.7, 2.74, 2.2, 3.25][k]
              : m.mode === "INVESTIGATE"
                ? 1.89
                : 0.91;
        m.heading = Math.atan2(dest.x - m.x, dest.z - m.z);
        const x = m.x + Math.sin(m.heading) * speed * dt,
          z = m.z + Math.cos(m.heading) * speed * dt;
        if (!w.support(x, z)) {
          m.x = x;
          m.z = z;
        }
      }
    }
    for (let trap of w.traps)
      if (!trap.spent && dist(trap, m) < 1.12) {
        trap.spent = true;
        emit(g, trap, "tin", 70, "Растяжка");
        let s = events.at(-1);
        for (let other of w.monsters) listen(g, other, s, sound(w, s));
      }
    let d = dist(m, p),
      hunt = m.mode === "HUNT";
    fear = Math.max(fear, clamp(1 - d / 9) * (hunt ? 1 : 0.38));
    if (
      d < 0.76 &&
      !(m.flee > t) &&
      !(p.grace > t) &&
      exposed(p, m, t) &&
      !w.walls(p, m) &&
      !(k === 8 && !w.angry)
    ) {
      if (k === 5)
        for (let a of p.bag)
          if ([4, 5, 8, 11].includes(a.id)) {
            a.q = 0;
            a.on = false;
          }
      if (hunt) {
        g.end = "death";
        return;
      }
      if (m.mode === "INVESTIGATE") {
        p.bleed = true;
        p.hp = Math.max(1, p.hp - 1);
        p.hit = 0.96;
        p.grace = t + 2.1;
        for (let j = 0; j < 8; j++)
          w.move(p, (p.x - m.x) * 0.17, (p.z - m.z) * 0.17);
        sense(g, m, m, 99);
      }
    }
  }
  p.fear = fear;
}
