import { contacts } from "./contact.js";
import { active } from "./inventory.js";
import { gesture } from "./gesture.js";
import { flight } from "../world/stairs.js";
import { bleedStep } from "../entities/bleeding.js";
import { shelter, doorStep } from "../entities/cover.js";
import { prepareRoom, basement, practiceAction } from "./collection.js";
import { dt, random, events, emit, dist, clamp } from "./base.js";
import { player, physiology } from "../entities/player.js";
import { generate, save } from "../world/grid.js";
import { target } from "./target.js";
export { target };
import { populate } from "../data/items.js";
import { take, use, lootStep } from "../entities/loot.js";
import { populateEnemies, enemies, spawn } from "../entities/monsters.js";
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
export function level(g, floor, crossing) {
  events.length = 0;
  for (let a of g.p.bag) {
    if (a.id === 31) a.on = false;
    delete a.signalId;
  }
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
  if (crossing) {
    const { offset, over, yaw, pitch, vx, vz } = crossing;
    const p = g.p;
    p.x += offset;
    p.z += flight.entry + flight.transfer - flight.shutter - over;
    Object.assign(p, { yaw: yaw - Math.PI / 2, pitch, vx: -vz, vz: vx });
    g.w.arrival = { open: 0 };
    g.w.zone[g.w.start + g.w.n] = 0;
    emit(g, p, "door", 32, "Затвор");
  }
  populate(g);
  populateEnemies(g);
  save(g);
}
export function notice(g, text) {
  g.notice = text;
  g.until = g.t + 2.3;
}
export function act(g, slow, mode = "interact") {
  if (g.action) return;
  let obj = target(g),
    p = g.p,
    a = obj?.a;
  let has = (id) => p.bag.some((o) => o.id === id);
  const held = active(p);
  if (mode === "use") {
    const tool =
      obj?.type === "door" &&
      ((a.lock === 1 && held?.id === 27) || (a.lock === 2 && held?.id === 28));
    if (!tool) return use(g, slow, true, obj);
  }
  if (mode === "pickup") {
    if (obj?.type !== "item") return;
    if (a.exhibit) return practiceAction(g, a);
    return take(g, a, slow);
  }
  if (!obj && held?.id === 2 && held.on) return use(g, slow, false);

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
      } else notice(g, "Удерживайте E или F пять секунд");
      break;
    case "hide":
      gesture(g, "reach", undefined, slow);
      shelter(g, a, slow);
      break;
    case "door":
      if (a.lock && !has(a.lock === 1 ? 27 : 28)) return notice(g, obj.name);
      if (a.lock === 1 && slow) {
        g.action = { type: "pry", a, begin: g.t, end: g.t + 8, still: true };
        return;
      }
      door(g, a, slow);
      break;
  }
}
export function door(g, a, slow) {
  gesture(g, "reach", undefined, slow);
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
  if (!a.oil && !a.tape) {
    const air = emit(g, a, "air", slow ? 8 : 60, "", "air");
    air.sourceKind = "door";
    air.side = g.p.x > a.x ? 1 : -1;
  }
  if (a.open && !quiet)
    emit(g, a, "metal", 50, "", "vibration").sourceKind = "door";
  a.lock = 0;
  if (!a.open && !a.swing) a.side = g.p.x > a.x ? -1 : 1;
  a.agentSwing = false;
  a.slow = !!slow;
  a.open = !a.open;
}
export function step(g) {
  if (g.end) return;
  g.t += dt;
  g.tick++;
  doorStep(g);
  const { w, p } = g;
  if (w.arrival && w.arrival.open < 1)
    w.arrival.open = clamp(w.arrival.open + dt / 0.64);
  physiology(g);
  for (const a of w.stairs) {
    const over = a.x + flight.transfer - p.x,
      offset = a.z + a.side * flight.spacing - p.z;
    if (
      over >= 0 &&
      p.x >= a.x + flight.shutter &&
      Math.abs(offset) < 1 &&
      !g.end
    ) {
      const { yaw, pitch, vx, vz } = p;
      level(g, g.floor + 1, { offset, over, yaw, pitch, vx, vz });
      return;
    }
  }
  lootStep(g);
  if (g.practice)
    for (let trap of g.w.traps)
      if (!trap.spent && trap.testAt <= g.t) {
        trap.spent = true;
        emit(g, trap, "tin", 70, "Проверка растяжки");
      }
  bleedStep(g);
  if (g.action?.type === "pry" && g.t >= g.action.end) {
    door(g, g.action.a, true);
    g.action = null;
  }
  if (g.signal && !g.end) {
    if (g.t >= g.broadcast) {
      let w = g.w;
      g.broadcast += 3;
      if (g.arrivals < 3 + (g.seed % 2)) {
        let list = g.types?.filter((k) => ![6, 9].includes(k));
        if (!list?.length) list = [0, 1, 4];
        const m = spawn(g, list[g.arrivals % list.length], w.start + w.n);
        m.home = w.start;
        m.motion.entry = w.point(w.start).z + 1;
        if (w.arrival) m.z += m.type === 4 ? 0.06 : m.type === 3 ? 0.16 : 0.36;
        m.heading = Math.PI;
        m.motion.y = w.rise(m) + (m.type === 5 ? 1.4 : 0);
        g.arrivals++;
      }
      emit(g, w.beacon, "alarm", 100, "Сигнал").sourceKind = "beacon";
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
  if (!g.practice && !g.end) {
    enemies(g);
    contacts(g);
  }
  if (g.tick % 300 === 0) save(g);
}
