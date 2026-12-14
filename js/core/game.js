import { shelter, doorStep } from "../entities/cover.js";
import { prepareRoom, basement, practiceAction } from "./collection.js";
import {
  key,
  reset,
  dt,
  random,
  events,
  emit,
  dir,
  dist,
  clamp,
} from "./base.js";
import { player, physiology } from "../entities/player.js";
import { generate, save, restore } from "../world/grid.js";
import { populate, catalog } from "../data/items.js";
import { take, use, lootStep } from "../entities/loot.js";
import {
  populateEnemies,
  enemies,
  spawn,
  listen,
} from "../entities/monsters.js";
export function fresh(seed, practice = false) {
  let g = {
    seed,
    practice,
    roof: 8 + Math.floor(random(seed)() * 7),
    floor: 0,
    p: player(),
    t: 0,
    tick: 0,
    stats: { breaths: 0, items: 0, shots: 0 },
  };
  level(g, 1);
  return g;
}
export function level(g, floor) {
  for (let a of g.p.bag) if (a.id === 31) a.on = false;
  g.read = null;
  g.floor = floor;
  g.w = g.practice ? basement() : generate(g.seed, floor, g.roof);
  g.action = null;
  g.caption = null;
  Object.assign(g.p, g.w.point(g.w.start), {
    hidden: false,
    cover: null,
    vx: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.29,
    fear: 0,
  });
  if (g.practice) {
    prepareRoom(g);
    return;
  }
  populate(g);
  populateEnemies(g);
  save(g);
}
export function target(g) {
  let w = g.w,
    p = g.p,
    f = dir(p),
    best = Infinity,
    result;
  if (p.hidden) return { name: "Выйти", type: "hide" };
  function check(a, type, name, range = 1.85) {
    let d = dist(a, p);
    if (d > range) return;
    let dot = ((a.x - p.x) * f.x + (a.z - p.z) * f.z) / (d || 1);
    if (type === "station") {
      if (dot < 0.7) return;
      const vertical = Math.atan2(a.y - (p.eyeHeight ?? 1.49), d) - p.pitch;
      const score = 1 - dot + 0.24 * vertical * vertical + 0.025 * d;
      if (score < best) {
        result = { a, type, name };
        best = score;
      }
      return;
    }
    if (type === "item") {
      const vertical = Math.atan2((a.y ?? 0.1) - p.eyeHeight, d);
      if ((d > 0.22 && dot < 0.48) || Math.abs(vertical - p.pitch) > 0.9)
        return;
    }
    if (type === "hide" && dot < 0.9) return;
    if (d > 0.72 && dot < 0.49) return;
    if (type !== "door" && w.walls(p, a)) return;
    let score =
      d * 0.32 -
      dot +
      (type === "item"
        ? Math.abs(
            Math.atan2((a.y || 0.1) - (p.eyeHeight ?? 1.49), d) - p.pitch,
          ) *
            0.65 -
          0.24
        : 0);
    if (score < best) {
      result = { a, type, name };
      best = score;
    }
  }
  for (let a of Object.values(w.doors))
    check(
      a,
      "door",
      a.open
        ? "Закрыть"
        : a.lock === 1
          ? "Заклинено · монтировка"
          : a.lock
            ? "Нужна карта"
            : "Открыть",
    );
  for (let a of w.hides)
    if (p.x > a.x + 0.4 && Math.abs(p.z - a.z) < 1.05)
      check(a, "hide", a.table ? "Под стол" : "В шкаф", 1.52);
  if (!w.top && !g.practice) {
    check(w.point(w.exit), "up", "Подняться");
    check(w.point(w.extra), "extra", "Служебная лестница · карта");
  } else if (w.top && !g.signal)
    check(w.beacon, "beacon", "Держите 5 с · передача", 2.4);
  if (g.practice) for (let a of w.stations) check(a, "station", a.name, 2.15);
  for (let a of w.items)
    if (a.exhibit) check(a, "station", "Образец · " + catalog[a.id].name, 1.86);
    else if (!a.flight)
      check(a, "item", a.cassette ? "Кассета" : catalog[a.id].name, 2.08);
  return result;
}
export function notice(g, text) {
  g.notice = text;
  g.until = g.t + 2.3;
}
export function act(g, slow, force = false) {
  if (g.action) return;
  let obj = target(g),
    p = g.p,
    w = g.w,
    a = obj?.a;
  let has = (id) => p.bag.some((o) => o.id === id);
  if (force || !obj) return use(g, slow, force, obj);
  switch (obj?.type) {
    case "station":
      practiceAction(g, a);
      break;
    case "beacon":
      if (slow) {
        g.signal = g.t + 90;
        g.broadcast = g.t;
        g.arrivals = 0;
        notice(g, "Сигнал идёт · отойдите от маяка");
      } else notice(g, "Удерживайте Е пять секунд");
      break;
    case "item":
      take(g, a, slow);
      break;
    case "extra":
      if (!has(28)) return notice(g, "Нужна ключ-карта");
    case "up":
      emit(g, p, "tin", 32);
      level(g, g.floor + 1);
      break;
    case "hide":
      shelter(g, a, slow);
      break;
    case "door":
      if (a.lock && !has(a.lock === 1 ? 27 : 28)) return notice(g, obj.name);
      if (a.lock === 1 && slow) {
        g.action = { type: "pry", a, end: g.t + 8, still: true };
        return;
      }
      door(g, a, slow);
      break;
  }
}
export function door(g, a, slow) {
  let quiet = slow || a.oil || a.tape;
  if (a.lock === 1) emit(g, a, "tin", slow ? 25 : 70, "Взлом", "vibration");
  if (a.lock === 2) emit(g, a, "beep", 15, "Замок", "em");
  emit(
    g,
    a,
    a.lock === 2 ? "beep" : a.open ? "close" : "door",
    a.lock === 1
      ? slow
        ? 25
        : 70
      : a.lock
        ? 15
        : quiet
          ? a.oil || a.tape
            ? 5
            : 12
          : 50,
    "Дверь",
  ).slow = !!slow;
  if (!quiet) emit(g, a, "air", 60, "", "air");
  a.lock = 0;
  if (!a.open && !a.swing) a.side = g.p.x > a.x ? -1 : 1;
  a.slow = !!slow;
  a.open = !a.open;
}
export function step(g) {
  if (g.end) return;
  g.t += dt;
  g.tick++;
  doorStep(g);
  physiology(g);
  lootStep(g);
  if (!g.practice) enemies(g);
  else
    for (let trap of g.w.traps)
      if (!trap.spent && trap.testAt <= g.t) {
        trap.spent = true;
        emit(g, trap, "tin", 70, "Проверка растяжки");
      }
  if (g.action?.type === "pry" && g.t >= g.action.end) {
    door(g, g.action.a, true);
    g.action = null;
  }
  if (g.signal && !g.end) {
    if (g.t >= g.broadcast) {
      let w = g.w;
      g.broadcast += 3;
      if (g.arrivals < 3 + (g.seed % 2)) {
        let list = g.types?.length ? g.types : [0, 1, 4];
        let m = spawn(g, list[g.arrivals % list.length], w.start);
        Object.assign(m, w.point(w.start));
        m.mode = "PATROL";
        g.arrivals++;
      }
      emit(g, w.beacon, "alarm", 100, "Сигнал");
      let e = { ...events.at(-1), channel: "beacon" };
      for (let m of w.monsters) listen(g, m, e);
    }
    if (g.t >= g.signal) {
      g.won = true;
      g.end = "win";
    }
  }
  if (!g.practice && !g.w.top && g.tick % 360 === 177) {
    let landing = g.w.point(g.w.exit);
    if (dist(landing, g.p) < 12)
      emit(g, landing, "rattle", 26, "Клетка лестницы", "sound", true);
  }
  if (g.tick % 1200 === 660) {
    let a = g.w.point(g.w.free[(g.seed + g.tick) % g.w.free.length]);
    emit(g, a, "stone", 49, "Дальний стук", "sound", true);
  }
  if (g.tick % 300 === 0) save(g);
}
