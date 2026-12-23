import {
  active,
  move,
  remove,
  storeItem,
  packFull,
  unload,
} from "../core/inventory.js";
import { launch, fall } from "./fall.js";
import { shape, surfaceY } from "../data/shapes.js";
import { illuminated } from "../core/light.js";
import { remember } from "../core/collection.js";
import {
  catalog,
  flashCharge,
  lights,
  lore,
  matchSeconds,
} from "../data/items.js";
import { gesture } from "../core/gesture.js";
import { emit, trace, dt, dist, dir, clamp, pos } from "../core/base.js";
import { notice } from "../core/game.js";
export function take(g, a, slow) {
  if (a.singleMatch) return;
  let p = g.p;
  if (a.id === 37) {
    g.archive ??= [];
    g.archive.push(a.note);
    remember(g, [], [a.note]);
    if (illuminated(g)) g.read = lore[a.note];
    else notice(g, "Бумага шуршит. Слишком темно.");
    emit(
      g,
      p,
      a.cassette ? "plastic" : "paper",
      slow ? 9 : a.cassette ? 25 : 20,
      "Архив",
    );
  } else {
    const error = storeItem(p, a);
    if (error) return notice(g, error);
    remember(g, [a.id]);
    emit(g, p, catalog[a.id].mat, slow ? 5 : 12, "Подбор");
    g.stats.items++;
    if (a.nest) emit(g, a, "ring", 48, "Гнездо").sourceKind = "theft";
    delete a.dropped;
    delete a.x;
    delete a.z;
    delete a.y;
    delete a.flight;
    delete a.nest;
    if (!illuminated(g)) {
      notice(g, catalog[a.id].name + (g.stats.items === 1 ? "  ·  ПКМ" : ""));
      g.until = g.t + 1.35;
    } else g.until = 0;
    delete a.spin;
    delete a.attitude;
  }
  gesture(g, "reach", a.place?.area === "right" ? a : undefined, slow);
  g.w.items.splice(g.w.items.indexOf(a), 1);
}
function strike(g, a, slow) {
  emit(g, g.p, "box", slow ? 12 : 25, "Спички");
  a.q--;
  trace(g, g.p, "sulfur", 60, 60, 3);
  if (g.w.zone[g.w.index(g.p)] === 4 && Math.sin(g.tick * 87) > 0.81) {
    notice(g, "Спичка намокла");
    return false;
  }
  a.expire = g.t + matchSeconds;
  return true;
}
export function toss(g, drop = false, a = active(g.p)) {
  const p = g.p;
  if (!a || !p.bag.includes(a) || g.action || p.hidden) return;
  if (packFull(p, a)) return notice(g, unload);
  let d = dir(p);
  if (a.id === 1 && (a.on || a.q > 0)) {
    if (!a.on && !strike(g, a, false)) return;
    gesture(g, "flick", a);
    const expire = a.expire;
    a.on = false;
    delete a.expire;
    a = { id: 1, singleMatch: true, on: true, expire, q: 0 };
  } else {
    gesture(g, drop ? "place" : "throw", a);
    remove(p, a);
  }
  if ([19, 31].includes(a.id)) a.on = false;
  Object.assign(a, pos(p), {
    dropped: true,
    y: drop ? surfaceY(g.w, p) : p.eyeHeight + g.w.rise(p) - 0.23,
  });
  if (drop) {
    // Leave space to look down at a placed object and pick it back up.
    for (let i = 1; i <= 6; i++) {
      const x = p.x + d.x * i * 0.1,
        z = p.z + d.z * i * 0.1;
      if (g.w.block(x, z, true)) break;
      a.x = x;
      a.z = z;
    }
    a.y = surfaceY(g.w, a);
  } else {
    launch(a, p, d);
    emit(g, p, "air", 10, "Бросок");
  }
  g.w.items.push(a);
  if (drop) emit(g, a, "cloth", 6, "").sourceKind = "drop";
}
function burst(g, a) {
  emit(g, a, "chem", 95, "Хлопушка");
  trace(g, a, "smoke", 40, 90);
  a.spent = true;
}
export function use(g, slow, force, obj, a = active(g.p)) {
  let { p, w, t } = g;
  if (
    !a ||
    g.action ||
    (p.hidden && (!lights.includes(a.id) || p.cover?.phase !== "inside"))
  )
    return;
  let id = a.id,
    info = catalog[id],
    noise = (m = info.mat, l = info.loud, k = info.name) =>
      emit(g, p, m, slow ? Math.round(l * 0.48) : l, k);
  function task(type, seconds, still = false) {
    g.action = {
      type,
      end: t + seconds,
      begin: t,
      still,
      slot: p.bag.indexOf(a),
      slow,
      next: t + 0.48,
    };
  }
  if (id === 37) {
    if (illuminated(g)) g.read = lore[a.note];
    noise();
    return;
  }
  if (id === 2 && !force && a.on) {
    noise("wax", 8);
    toss(g, true);
    return;
  }
  if (id === 5 && !a.q) {
    noise();
    task("wind", 8);
    return;
  }
  if (id === 13) {
    task("photo", flashCharge);
    noise("beep");
    return;
  }
  if (a.q <= 0 && !(id === 1 && a.on)) return notice(g, "Ресурс исчерпан");
  if (lights.includes(id)) {
    if (a.on && [3, 6].includes(id))
      return notice(g, "Не погасить · G бросить");
    gesture(g, id === 1 ? "flick" : "press", a, slow);
    if (id === 1 && !a.on && !strike(g, a, slow)) return;
    if (id === 2 && a.on) {
      noise("wax", slow ? 16 : 25);
      if (slow) p.hit = 0.12;
      else trace(g, p, "smoke", 40, 90);
    } else if (id === 0) noise("flint", a.on ? 3 : 45, "");
    else if (id !== 1 || a.on) noise();
    a.on = !a.on;
    g.until = 0;
    if (id === 11 && a.on) noise("beep", 9);
    if (id === 3) noise("air", 15);
    if (id === 8 && a.on) emit(g, p, "plastic", 30, "Вибрация", "vibration");
    return;
  }
  if ([7, 9, 10].includes(id)) {
    let targets = id === 7 ? [0, 6] : id === 9 ? [8] : [4, 11];
    let b = p.bag.find((x) => targets.includes(x.id));
    if (!b) return notice(g, "Нет совместимого предмета");
    gesture(g, "place", a);
    b.q += id === 9 ? 180 : b.id === 4 ? 90 : 60;
    if (id === 7) trace(g, p, "gas", 70, 90);
    noise();
    remove(p, a);
    return notice(g, "Запас пополнен");
  }
  if (id === 12 || id === 14) {
    let f = dir(p);
    for (let s = 0.1; s < 2.5; s += 0.05) {
      let x = p.x + f.x * s,
        z = p.z + f.z * s;
      if (w.block(x, z)) {
        gesture(g, "mark", a, slow);
        w.marks.push({
          x: x - f.x * 0.07,
          z: z - f.z * 0.07,
          yaw: p.yaw,
          uv: id === 12,
          text: "×",
        });
        noise();
        a.q--;
        return;
      }
    }
    return notice(g, "Подойдите к стене");
  }
  if (id === 19 || id === 36) {
    const area = id === 19 ? "mask" : "pack";
    const error = move(p, a, { area });
    if (error) return notice(g, error);
    noise();
    if (id === 36) noise("cloth", 40);
    return notice(g, id === 19 ? "Маска надета" : "Рюкзак надет");
  }
  if (id >= 15 && id <= 26) {
    if (!a.open && id !== 25) {
      noise(
        info.mat,
        id === 22 && slow
          ? 62
          : id === 23 && slow
            ? 52
            : id === 30 && slow
              ? 62
              : info.loud,
      );
      if (id === 24) noise("paper", 20);
      if (id === 16) noise("glass", 35);
      if (id === 20) noise("plastic", 30);
      if (id === 26) noise("air", 35);
      task("open", id === 22 ? (slow ? 12 : 6) : slow ? 2.1 : 0.45);
      return;
    }
    task("eat", id < 19 && id !== 15 ? 1.4 : 4);
    g.action.next = t;
    return;
  }
  if ([27, 28, 29, 30].includes(id)) {
    if (obj?.type !== "door") return notice(g, "Подойдите к двери");
    if (id < 29) return notice(g, "E / F · открыть дверь");
    gesture(g, "mark", a, slow);
    obj.a[id === 29 ? "oil" : "tape"] = true;
    noise(info.mat, id === 30 && slow ? 62 : info.loud);
    if (id === 29) trace(g, p, "oil", 30, 120);
    else noise("cloth", 10);
    if (--a.q === 0) remove(p, a);
    return notice(g, "Дверь заглушена");
  }
  if (id === 31) {
    gesture(g, "press", a);
    a.on = !a.on;
    noise();
    if (a.on) w.thread.push({ ...pos(p), start: true });
    return;
  }
  if (id === 32) {
    gesture(g, "place", a);
    w.traps.push({ ...pos(p), testAt: g.practice ? t + 3 : undefined });
    noise();
    remove(p, a);
    return;
  }
  if (id === 33) {
    noise();
    a.on = true;
    toss(g, true);
    return;
  }
  if (id === 34) {
    toss(g);
    return;
  }
  if (id === 35) {
    gesture(g, "press", a);
    burst(g, { ...pos(p) });
    remove(p, a);
    return;
  }
}
function finish(g, a) {
  let p = g.p,
    t = g.t;
  if (a.id >= 22 && a.id <= 25) p.foodUntil = t + 60;
  switch (a.id) {
    case 15:
      p.bleed = false;
      p.heal = t + 50;
      break;
    case 16:
      p.heal = t + 5;
      p.clean = true;
      trace(g, p, "alcohol", 70, 150, 4);
      break;
    case 17:
      p.pain = t + 60;
      break;
    case 18:
      p.rush = t + 20;
      p.stamina = 1;
      p.exhaust = false;
      break;
    case 20:
      p.water += 50;
      p.suppressed = false;
      break;
    case 21:
      p.water += 40;
      p.tea = t + 60;
      break;
    case 22:
      p.food += 60;
      break;
    case 23:
      p.food += 30;
      break;
    case 24:
      p.food += 20;
      p.sugar = t + 30;
      break;
    case 25:
      p.food += 15;
      p.water += 5;
      break;
    case 26:
      p.water += 20;
      p.stamina = 1;
      p.caffeine = t + 60;
      break;
  }
  p.food = Math.min(100, p.food);
  p.water = Math.min(100, p.water);
  remove(p, a);
}
export function lootStep(g) {
  let { p, w, t, action: b, tick } = g;
  if (b && b.slot != null) {
    let a = p.bag[b.slot],
      id = a.id;
    if (t >= b.next) {
      b.next = t + (b.type === "eat" ? 1.18 : 0.58);
      if (b.type === "photo") {
        emit(g, p, "beep", 40, "Конденсатор");
      }
      if (b.type === "wind") emit(g, p, "spring", 45, "Динамо");
      if (b.type === "open" && id === 22)
        emit(g, p, "tin", b.slow ? 30 : 50, "Открывашка");
      if (b.type === "eat") {
        let food = id >= 22 && id <= 25;
        emit(
          g,
          p,
          food ? "chew" : id === 15 ? "cloth" : id === 18 ? "click" : "drink",
          { 15: 25, 16: 15, 18: 35, 22: 25, 23: 55, 24: 15, 25: 50 }[id] || 20,
          catalog[id].name,
        );
        if (food || id === 26)
          trace(
            g,
            p,
            "food",
            id === 22 ? 90 : id === 23 ? 30 : 22,
            60,
            id === 22 ? 5 : 1,
          );
      }
    }
    // Accumulating 60 fixed ticks can land just short of a full second.
    if (t + 1e-8 >= b.end) {
      if (b.type === "open") {
        a.open = true;
        if (id === 22) trace(g, p, "food", 90, 60, 5);
        notice(g, "Вскрыто");
      }
      if (b.type === "eat") finish(g, a);
      if (b.type === "wind") {
        a.q = 40;
        a.on = true;
      }
      if (b.type === "photo") {
        g.flash = t + 0.8;
        gesture(g, "shutter", a);
        trace(g, p, "heat", 64, 45);
        emit(g, p, "click", 40, "Затвор");
        if (a.q > 0) {
          a.q--;
          g.stats.shots++;
          g.shutter = true;
          emit(g, p, "spring", 25, "Снимок");
        }
      }
      g.action = null;
    }
  }
  for (let list of [p.bag, w.items])
    for (let a of list) {
      let id = a.id,
        o = list === p.bag ? p : a;
      if (a.flight) integrateThrow(g, a);
      if (id === 8 && a.on && a.replay > t && tick % 48 === 0) {
        let clip = a.clip || { mat: "cough", loud: 70 };
        emit(g, o, clip.mat, clip.loud, "Диктофон").gait = clip.gait;
      }
      if (!a.on || id === 19) continue;
      if (id === 31) {
        let last = w.thread.at(-1);
        if (!last || dist(p, last) > 2)
          w.thread.push({ ...pos(p), start: true });
        else if (dist(p, last) > 0.25) {
          a.q -= dist(p, last);
          w.thread.push(pos(p));
          if (a.q <= 0) a.on = false;
        }
        continue;
      }
      if (id === 1) {
        if (t >= a.expire) {
          a.on = false;
          if (a.singleMatch) a.spent = true;
          continue;
        }
      } else if ((a.q -= dt) <= 0) {
        a.on = false;
        a.q = 0;
        continue;
      }
      if (tick % 30) continue;
      if ([0, 1, 2, 4, 6].includes(id))
        trace(g, o, "heat", id === 6 ? 90 : id === 4 ? 36 : 75, 45);
      if (id === 0) {
        trace(g, o, "gas", 65, 90);
      }
      if (id === 2) trace(g, o, "wax", 67, 240);
      if (id === 3) trace(g, o, "chemical", 20, 120);
      if (id === 6) {
        trace(g, o, "smoke", 80, 90);
        emit(g, o, "fire", 60, "Факел");
      }
      if (id === 33) {
        emit(g, o, "spring", 45, "Игрушка");
        emit(g, o, "spring", 45, "", "vibration");
      }
    }
  if (tick % 60 === 0) {
    for (let i of w.rooms) {
      let zone = w.zone[i],
        at = w.point(i);
      if (zone === 0) trace(g, at, "heat", 42, 45, 4);
    }
    if (w.zone[w.index(p)] === 5)
      emit(g, p, "v3", 30, "Машинный зал", "sound", true);
  }
  if (tick % 30 === 0) {
    w.items = w.items.filter((a) => !a.spent);
    for (let [i, row] of Object.entries(w.fields)) {
      for (let k in row) if (row[k].end <= t) delete row[k];
      if (!Object.keys(row).length) delete w.fields[i];
    }
  }
}
function integrateThrow(g, a) {
  const id = a.id,
    f = a.flight,
    impact = fall(g.w, a);
  if (!a.flight && id === 33) a.on = true;
  if (impact < 0.8 || g.t < (f.nextSound || 0)) return;
  const rebound = f.nextSound != null;
  f.nextSound = g.t + 0.065;
  const soft = shape(a).bounce < 0.1;
  const loud = Math.round(
    (id === 16 ? 75 : id === 34 ? 98 : a.metal ? 68 : soft ? 24 : 43) *
      clamp((impact / 5) * (shape(a).mass / 0.17) ** 0.16, 0.12, 1.18),
  );
  const hit = emit(
    g,
    a,
    id === 16 ? "glass" : catalog[id].mat,
    Math.min(100, loud),
    "Удар",
  );
  // Keep the quieter impacts audible without counting each as a new lure.
  hit.sourceKind = rebound ? "rebound" : "throw";
  emit(g, a, "stone", Math.min(75, loud), "", "vibration").sourceKind =
    hit.sourceKind;
  if (id === 35 && !a.spent) {
    delete a.flight;
    burst(g, a);
  }
}
