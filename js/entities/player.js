import { playerSpeed } from "../data/monsters.js";
import { flight, rise } from "../world/stairs.js";
import { floorZone } from "../world/floor.js";
import { coverStep } from "./cover.js";
import { key, dt, clamp, emit, trace, dir } from "../core/base.js";
export const breathLimit = 22,
  rapidSeconds = 6,
  maxRate = 32;
export function surfaceAt(w, i, zone = w.zone[i]) {
  if (w.grid[i] === 2) return "duct";
  switch (zone) {
    case 0:
      return "metal";
    case 2:
      return "wood";
    case 4:
      return "water";
    case 6:
      return "rug";
    default:
      return "stone";
  }
}
export function player() {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    pitch: -0.29,
    stance: 0,
    eyeHeight: 1.49,
    crouch: false,
    hp: 3,
    bpm: 65,
    water: 58,
    food: 54,
    stamina: 1,
    debt: 0,
    dizzy: 0,
    lung: 0,
    rate: 12,
    hit: 0,
    fear: 0,
    cycle: 0,
    manual: 0,
    held: 0,
    lock: 0,
    rapid: 0,
    beat: 0,
    steps: 0,
    cough: 25,
    growl: 20,
    bag: [],
    slot: 0,
    left: -1,
    pace: 12,
    radius: 0,
    reach: 2.82,
    flow: 0,
    distance: 0,
  };
}
export function inhale(g) {
  let p = g.p;
  if (p.lock || p.hold) return;
  if (p.pressedAt != null) return;
  if (p.releasedAt != null && p.previousPress != null) {
    const period = g.t - p.previousPress;
    p.pace = clamp(60 / Math.max(period, 0.1), 12, maxRate);
  } else p.pace = 12;
  p.pressedAt = g.t;
  p.manual = 3;
  g.stats.breaths++;
}
export function exhale(g) {
  const p = g.p;
  if (p.pressedAt == null) return;
  if (g.t - p.pressedAt > 2.6) p.pace = 12;
  p.previousPress = p.pressedAt;
  p.pressedAt = null;
  p.releasedAt = g.t;
  p.manual = 2.6;
}
export function physiology(g) {
  let p = g.p,
    t = g.t,
    w = g.w;
  for (let k of ["manual", "hit", "dizzy", "lock"])
    p[k] = Math.max(0, p[k] - dt);
  p.water = Math.max(0, p.water - dt / 40);
  p.food = Math.max(0, p.food - dt / 60);
  let mask = p.bag.some((a) => a.id === 19 && a.on),
    hungry = p.food < 25,
    dry = p.water < 25;
  const lowered = key.KeyX || w.vent(p);
  if (!p.cover)
    p.stance = clamp(
      (p.stance ?? (p.crouch ? 1 : 0)) + ((lowered ? 1 : -1) * dt) / 0.3,
    );
  const bend = p.stance * p.stance * (3 - 2 * p.stance);
  if (!p.cover) p.eyeHeight = 1.49 - 0.75 * bend;
  coverStep(g);
  p.crouch = p.eyeHeight <= 0.91;
  let f = dir(p),
    x = +!!key.KeyW - !!key.KeyS,
    z = +!!key.KeyD - !!key.KeyA,
    n = Math.hypot(x, z);
  p.run = !!(
    n &&
    (key.ShiftLeft || key.ShiftRight) &&
    !p.exhaust &&
    !lowered &&
    p.stance === 0 &&
    !p.hidden &&
    !g.action &&
    !key.KeyE &&
    !key.KeyF
  );
  let weight = p.bag.length * 0.013;
  p.stamina = clamp(
    p.stamina + dt * (p.run ? -(1 + weight) / 6 : (hungry ? 0.5 : 1) / 8),
  );
  if (!p.stamina) p.exhaust = true;
  if (p.stamina >= 0.3) p.exhaust = false;
  const elevation = w.rise(p),
    climbing = elevation > 0 && elevation < rise && elevation !== rise / 2;
  let speed =
      (p.run
        ? playerSpeed.run
        : playerSpeed.walk + (playerSpeed.crouch - playerSpeed.walk) * bend) *
      (p.hp === 1 ? 0.68 : 1),
    step = (dt * speed) / (n || 1);
  let ox = p.x,
    oz = p.z;
  const ease = 1 - Math.exp(-(n ? 10 : 16) * dt);
  for (let [axis, v] of [
    ["vx", x * f.x - z * f.z],
    ["vz", x * f.z + z * f.x],
  ]) {
    // Preserve speed along the slope. The normal acceleration curve eases in and out.
    if (climbing && axis === "vx")
      v *= flight.tread / Math.hypot(flight.tread, flight.riser);
    const old = p[axis] || 0;
    const next = old + ((v * step) / dt - old) * ease;
    p[axis] = p.hidden || g.action?.still || Math.abs(next) < 0.005 ? 0 : next;
  }
  w.move(p, p.vx * dt, p.vz * dt);
  if (ox === p.x) p.vx = 0;
  if (oz === p.z) p.vz = 0;
  let moved = Math.hypot(p.x - ox, p.z - oz, w.rise(p) - elevation);
  p.moving = moved > 0;
  p.steps += moved;
  p.distance += moved;
  const metal = p.bag.filter((i) => i.metal).length;
  const stride =
    (climbing
      ? p.run
        ? 0.83
        : p.crouch
          ? 0.38
          : 0.56
      : p.crouch
        ? 0.54
        : p.run
          ? 1.04
          : 0.79) * (p.rightFoot ? 1.017 : 0.983);
  if (p.moving && p.steps >= stride) {
    p.steps = Math.min(p.steps - stride, stride * 0.38);
    p.rightFoot = !p.rightFoot;
    const zone = floorZone(w, p);
    const floor = surfaceAt(w, w.index(p), zone);
    const sound =
      (p.crouch ? 6 : p.run ? 55 : 18) + (zone === 4 ? 12 : zone === 0 ? 8 : 0);
    const foot = emit(g, p, floor, sound, "Шаги");
    foot.gait = p.crouch ? "creep" : p.run ? "run" : "walk";
    foot.side = p.rightFoot ? 1 : -1;
    if (floor === "water") {
      const offset = foot.side * 0.105;
      w.splash?.(
        p.x + offset * Math.cos(p.yaw),
        p.z - offset * Math.sin(p.yaw),
        p.run ? 0.19 : 0.14,
        p.crouch ? 0.19 : p.run ? 1.65 : 0.79,
      );
    }
    if (!p.crouch) {
      emit(g, p, "air", p.run ? 43 : 6, "", "air").sourceKind = "passage";
      emit(g, p, "stone", p.run ? 55 : 18, "", "vibration").sourceKind = "step";
    }
    if (p.run || (metal > 4 && !p.crouch)) {
      if (p.bag.length)
        emit(
          g,
          p,
          "ring",
          12 +
            (metal > 4 ? 10 : 0) +
            (p.pack ? 5 : 0) +
            (p.bag.some((i) => i.id === 34) ? 6 : 0) +
            Math.floor(weight * 40),
          "Снаряжение",
        );
    }
    if (p.bleed) trace(g, p, "blood", 85, 300);
  }
  p.bpm +=
    dt *
    0.65 *
    (clamp(
      64 +
        (p.run ? 88 : 0) +
        p.fear * 70 +
        (p.bleed ? 20 : 0) +
        (p.caffeine > t ? 25 : 0) +
        (p.rush > t ? 40 : 0) -
        (p.pain > t ? 30 : 0) +
        (p.sugar > t ? 5 : 0) -
        (p.tea > t ? 5 : 0),
      60,
      180,
    ) -
      p.bpm);
  if (p.clean && p.bleed && p.heal < t) {
    p.bleed = false;
    p.clean = false;
  }
  if (p.heal < t && !p.bleed) {
    p.hp = Math.min(3, p.hp + 1);
    p.heal = t + 50;
  }
  if ((p.beat -= dt) <= 0) {
    p.beat = 60 / p.bpm;
    emit(g, p, "heart", p.bpm > 140 ? 8 : 0, "Сердце");
  }
  p.hold = !!key.KeyC && !p.lock && !p.exhaust;
  if (dry && g.tick % 430 === 0) emit(g, p, "drink", 13, "Сухое горло");
  if (dry && (p.cough -= dt) < 0) {
    p.cough = 20 + 30 * Math.abs(Math.sin(t)) * 0.666;
    if (p.hold && !p.suppressed) {
      p.suppressed = true;
      p.debt += 0.35;
    } else {
      emit(g, p, "cough", 70, "Кашель");
      p.suppressed = false;
    }
  }
  if (hungry && (p.growl -= dt) < 0) {
    p.growl = 18;
    emit(g, p, "belly", 15, "Урчание");
  }
  p.debt = clamp(
    p.debt +
      dt *
        (p.hold ? (mask ? 1.25 : 1) / (lowered && !p.moving ? 42 : 12) : -0.21),
  );
  if (!key.Space && p.pressedAt != null) exhale(g);
  const manualIn = p.pressedAt != null && !p.lock;
  const age = t - (manualIn ? p.pressedAt : (p.releasedAt ?? -10));
  const wanted =
    p.hold || p.lock
      ? 12
      : 12 + ((p.pace ?? 12) - 12) * clamp((3.2 - age) / 1.6);
  p.rate += (wanted - p.rate) * (1 - Math.exp(-dt * 2.4));
  if (Math.abs(p.rate - 12) < 0.001) p.rate = 12;
  if (p.rate > breathLimit) {
    p.rapid += dt;
    if (p.rapid >= rapidSeconds) {
      p.dizzy = 5;
      p.rapid = 0;
    }
  } else p.rapid = 0;
  const last = p.lung;
  if (p.hold) {
    p.held += dt;
    p.pressedAt = p.previousPress = null;
    p.pace = 12;
  } else {
    p.held = 0;
    if ((p.manual || manualIn) && !p.lock) {
      const speed = 0.59 + p.rate * 0.019;
      p.lung = clamp(p.lung + dt * speed * (manualIn ? 1 : -0.85));
      if (!manualIn && !p.lung && age > 0.38) p.manual = 0;
      // Resume the automatic cycle at the same volume on release.
      const phase = Math.acos(1 - 2 * p.lung) / (2 * Math.PI);
      p.cycle = manualIn ? phase : 1 - phase;
    } else {
      p.cycle += dt / 5;
      if (p.cycle >= 1) {
        g.stats.breaths++;
        p.cycle -= 1;
      }
      p.lung = 0.5 - 0.5 * Math.cos(2 * Math.PI * p.cycle);
    }
  }
  p.full = manualIn && p.lung >= 1 && !p.hold ? (p.full || 0) + dt : 0;
  if (p.debt >= 1 || p.full > 2.5) {
    emit(g, p, "gasp", 85, "Всхлип");
    p.lock = 3;
    p.debt = 0.75;
    p.manual = p.held = p.full = 0;
    p.hold = false;
    key.Space = false;
    p.pressedAt = p.previousPress = null;
    p.pace = 12;
    p.cycle = 0.5;
  }
  p.flow = clamp(((p.lung - last) / dt) * 1.5, -1, 1);
  p.reach =
    (p.reach ?? 2.82) +
    (clamp(0.9 + p.rate * 0.16, 1.2, 4.6) - (p.reach ?? 2.82)) *
      (1 - Math.exp(-dt * 2));
  const visible = p.reach * clamp(1 - p.held / 1.5);
  p.radius =
    visible < (p.radius ?? 0)
      ? visible
      : (p.radius ?? 0) + (visible - (p.radius ?? 0)) * (1 - Math.exp(-dt * 3));
  if (p.held >= 1.5) p.radius = 0;
  const smooth = p.lung * p.lung * (3 - 2 * p.lung);
  p.pulse = 0.49 + 0.51 * smooth;
  p.volume = (10 + Math.max(0, p.rate - 12) * 3.33) * (mask ? 0.7 : 1);
  const phase = p.hold || Math.abs(p.flow) < 0.025 ? 0 : Math.sign(p.flow);
  if (phase && (p.lastPhase !== phase || t >= p.nextAir)) {
    emit(g, p, phase > 0 ? "in" : "out", p.volume);
    p.nextAir = t + 0.5;
  }
  p.lastPhase = phase;
  if (g.tick % 30 === 0) {
    if (p.run && !mask) trace(g, p, "sweat", 55, 120);
    let prev = w.fields[w.index(p)]?.heat?.value || 0;
    if (!p.hidden && prev < 60)
      trace(
        g,
        p,
        "heat",
        w.zone[w.index(p)] === 4
          ? 2
          : Math.min(59, prev + (p.tea > t ? 1.5 : 0.25)),
        45,
      );
    if (p.bleed) trace(g, p, "blood", 85, 300);
  }
}
