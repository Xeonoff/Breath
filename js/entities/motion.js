import { clamp, dist, dt, emit, pos } from "../core/base.js";
import { gait } from "../data/monsters.js";
import { clearance, passable, segment } from "./space.js";
import { plan } from "./navigation.js";
import { surfaceAt } from "./player.js";
import { floorZone } from "../world/floor.js";
import { doorHits } from "./cover.js";

const pi = Math.PI,
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const normal = {};
export function initMotion(m) {
  return (m.motion ??= {
    vx: 0,
    vz: 0,
    vy: 0,
    y: m.type === 5 ? 1.4 : 0,
    phase: 0,
    lean: 0,
    look: 0,
    way: [],
    plans: 0,
    nextPlan: 0,
    pause: 0,
    offset: 0,
    travel: 0,
    stalls: 0,
    desired: 0,
    speed: 0,
    recoveries: 0,
    noise: m.uid * 13.39 + m.seed * 0.000023,
    stepLeft: 1,
  });
}
function noise(x) {
  const i = Math.floor(x),
    u = x - i,
    f = u * u * u * (10 + u * (6 * u - 15));
  return (
    2 *
    ((1 - f) * Math.sin(i * 42.31) * u +
      f * Math.sin((i + 1) * 42.31) * (u - 1))
  );
}
function snapshot(g, m) {
  const q = initMotion(m);
  q.frame = g.tick;
  q.prev = { ...pos(m), y: q.y, yaw: m.heading, phase: q.phase };
  q.brake = 0;
  q.desired = 0;
  return q;
}
// Project only the incoming component of velocity away from the contact plane.
// No restitution and no large push-outs when a door closes on a capsule.
export function slide(w, m, dx, dz) {
  const k = m.type,
    q = m.motion,
    steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (gait[k].radius * 0.5)));
  for (let j = 0; j < steps; j++) {
    let x = m.x + dx / steps,
      z = m.z + dz / steps;
    for (let p = 0; p < 3; p++) {
      const d = clearance(w, k, x, z, normal, true);
      if (d >= 0) break;
      const vn = q.vx * normal.x + q.vz * normal.z;
      if (vn < 0) {
        q.vx -= normal.x * vn;
        q.vz -= normal.z * vn;
      }
      const correction = Math.min(
        -d + 0.00001,
        Math.hypot(dx, dz) / steps + 0.0001,
      );
      x += normal.x * correction;
      z += normal.z * correction;
    }
    const i = w.cell(x, z);
    if (
      !passable(w, i, k) ||
      w.stairWall(x, z, 1.8) ||
      clearance(w, k, x, z, null, true) < -0.0001
    ) {
      q.vx = q.vz = 0;
      break;
    }
    m.x = x;
    m.z = z;
  }
}
function steer(g, m, q, p, goalDistance) {
  const { w, t } = g,
    k = m.type,
    c = gait[k],
    d = dist(m, p) || 0.001;
  let x = (p.x - m.x) / d,
    z = (p.z - m.z) / d;
  const lane =
    !p.gate &&
    !p.portal &&
    !p.arc &&
    !p.corner &&
    !q.vent &&
    ![4, 6, 9].includes(k) &&
    !q.side;
  const side = q.noise % 2 < 1 ? -1 : 1;
  const base =
    k === 0 && m.mode === "PATROL"
      ? side * (1 - c.radius - c.margin)
      : 0.2 * Math.sin(q.noise);
  const wander =
    k === 7
      ? 0.2 * Math.sin(2.4 * t)
      : noise(t * 0.15 + q.noise) * c.wander * (m.mode === "RETURN" ? 1.25 : 1);
  const desired = lane
    ? clamp(base + wander, -0.66, 0.66) * clamp((d - 0.4) / 1.8)
    : 0;
  q.offset += (desired - q.offset) * dt * 3;
  // Cross-track correction uses the fixed start of this segment, not a new
  // random direction from the current body every frame.
  if (lane && q.origin) {
    const u = p.x - q.origin.x,
      v = p.z - q.origin.z,
      l = Math.hypot(u, v) || 1;
    const cross = ((m.x - q.origin.x) * v - (m.z - q.origin.z) * u) / l;
    const bias = clamp((q.offset - cross) * 1.12 + cross / d, -0.65, 0.65);
    x += (bias * v) / l;
    z -= (bias * u) / l;
  }
  const gap = clearance(w, k, m.x, m.z, normal, true);
  if (gap < c.margin && !q.vent) {
    const repel =
      clamp(1 - gap / c.margin) ** 2 * 0.95 * clamp(goalDistance * 1.6);
    x += normal.x * repel;
    z += normal.z * repel;
  }
  if (k !== 5 && k !== 4)
    for (const a of w.items) {
      if (
        !a.dropped ||
        a.flight ||
        Math.abs(m.x - a.x) > 1.5 ||
        Math.abs(m.z - a.z) > 1.5 ||
        dist(a, m.target) < 0.6
      )
        continue;
      const r = dist(a, m) || 0.01,
        weight = (clamp(1.05 - r) * 0.55) / r;
      x += (m.x - a.x) * weight;
      z += (m.z - a.z) * weight;
    }
  for (const a of w.monsters) {
    if (
      a === m ||
      Math.abs(a.x - m.x) > 2 ||
      Math.abs(a.z - m.z) > 2 ||
      a.type === 6
    )
      continue;
    const b = a.motion,
      dx = m.x - a.x,
      dz = m.z - a.z,
      r = Math.hypot(dx, dz);
    if (r > 2 || Math.abs((b?.y || 0) - q.y) > 1.1) continue;
    const vx = q.vx - (b?.vx || 0),
      vz = q.vz - (b?.vz || 0),
      time = clamp(-(vx * dx + vz * dz) / (vx * vx + vz * vz + 0.001), 0, 0.6);
    const miss = Math.hypot(dx + vx * time, dz + vz * time);
    const choir = k === 9 && a.type === 9;
    const separation = choir ? 0.6 : c.radius + gait[a.type].radius;
    const avoid = clamp(1 - miss / separation);
    const perp = (dx * z - dz * x >= 0 ? 1 : -1) * avoid * 0.75;
    const push = clamp((separation - r) * 3) * 1.3;
    x += z * perp + push * (r ? dx / r : Math.sin(q.noise));
    z += -x * perp + push * (r ? dz / r : Math.cos(q.noise));
    if (choir && r < 0.8) {
      x += 0.12 * (b?.vx || 0);
      z += 0.12 * (b?.vz || 0);
      if (r < 0.5) {
        x -= dx * 0.12;
        z -= dz * 0.12;
      }
    }
  }
  return Math.atan2(x, z);
}
function advance(g, m, q, rate) {
  const { w, t } = g,
    c = gait[m.type],
    k = m.type;
  q.vent = c.canVent && w.vent(m);
  const stepped = q.prev,
    travel = dist(m, stepped);
  q.travel += travel;
  q.speed = Math.hypot(q.vx, q.vz);
  m.walking = travel > dt * 0.1;
  const rise = q.entry ? clamp((m.z - q.entry) / 1.9) : 0;
  const dock =
    k === 5 && m.sub === "FEED"
      ? 1
      : k === 5 && m.sub === "DOCK"
        ? clamp(1 - (m.until - t) / 0.4)
        : 0;
  let height = 0;
  if (k === 5) {
    // Sample the duct axis ahead of the grille. Smooth both ends of the
    // descent so the coil is already below the lintel when it crosses.
    let dive = 0;
    const cell = w.index(m);
    for (let i = cell - 2 * w.n; i <= cell + 2 * w.n; i += w.n) {
      if (w.grid[i] !== 2) continue;
      const z = 2 * Math.floor(i / w.n);
      dive = Math.max(dive, clamp((2.7 - Math.abs(z - m.z)) / 1.55));
    }
    const f = dive * dive * (3 - 2 * dive);
    height = (1.4 + 0.15 * Math.sin(t * 1.6 + q.noise)) * (1 - f) + 0.42 * f;
  }
  const before = q.y;
  q.y = w.rise(m) + height;
  if (k === 5) {
    const fade = dock * dock * (3 - 2 * dock);
    q.y = before + clamp(q.y - before, -dt * 2.7, dt * 2.7);
    if (dock) q.y = (q.dockHeight ?? height) * (1 - fade) + 0.38 * fade;
  }
  q.vy = (q.y - before) / dt;
  q.pitch = rise > 0 && w.arrival ? -0.262 : 0;
  if (q.entry && m.z < q.entry - 0.05) q.entry = null;
  const yaw = m.heading - stepped.yaw;
  q.lean +=
    (clamp(yaw / (rate * dt || 1), -1, 1) * 0.15 * clamp(q.speed) - q.lean) *
    dt *
    7;
  q.height = c.height * (q.vent ? 0.5 : 1);
  if (!c.stride || !m.walking || q.jump > 0 || t < q.slideEnd) return;
  const prev = q.phase;
  q.phase += (travel / c.stride) * (k === 7 ? 1 + 0.2 * Math.sin(t * 4.3) : 1);
  if (Math.floor(prev) !== Math.floor(q.phase)) {
    const mat = surfaceAt(w, w.index(m), floorZone(w, m));
    const loud = Math.round(
      (k === 9 ? 7 : k === 3 ? 29 : k === 4 ? 23 : 15) + q.speed * 5,
    );
    const e = emit(g, m, mat, loud, "", "sound", true);
    e.gait = q.speed > 2 ? "run" : q.speed < 0.65 ? "creep" : "walk";
    e.side = Math.floor(q.phase) % 2 ? 1 : -1;
    if (k !== 9 && w.choir)
      (w.chorusSounds ??= []).push({ ...pos(m), mat, loud });
  }
}
function blocked(g, m, q, p, active) {
  const { w, t } = g;
  if (!active || q.side) {
    q.anchor = null;
    return;
  }
  if (!q.anchor) {
    q.anchor = pos(m);
    q.check = t + 1.5;
  }
  if (t < q.check) return;
  if (dist(q.anchor, p) - dist(m, p) < 0.1) {
    q.stalls++;
    q.recoveries++;
    const s = q.stalls % 2 ? 1 : -1;
    q.side =
      q.stalls >= 3 && q.origin
        ? pos(q.origin)
        : {
            x: m.x + 0.6 * s * Math.cos(m.heading),
            z: m.z - 0.6 * s * Math.sin(m.heading),
          };
    q.resume = t + (q.stalls >= 3 ? 1 : 0.4);
    q.avoid = w.cell(
      m.x + Math.sin(m.heading) * 1.5,
      m.z + Math.cos(m.heading) * 1.5,
    );
    // A leaf opened out into a cross passage can block its entire width.
    // Fold it back only when moving past the doorway, never while crossing it.
    if (m.type !== 4)
      for (const d of Object.values(w.doors)) {
        if (
          !d.open ||
          Math.abs(d.swing || 0) < 1.5 ||
          Math.abs(d.z - m.z) > 2.4 ||
          (m.x - d.x) * (p.x - d.x) <= 0 ||
          Math.abs(m.x - d.x) < gait[m.type].radius + 0.08
        )
          continue;
        if (!doorHits(d, m.x, m.z, d.swing, gait[m.type].radius + 0.22))
          continue;
        d.open = false;
        d.agentSwing = true;
        q.side = { x: m.x, z: d.z + 1.6 };
        q.resume = t + 2.6;
        emit(g, d, "close", 35, "Дверь", "sound", true);
        if (!d.oil && !d.tape) emit(g, d, "air", 35, "", "air", true);
        break;
      }
    if (q.stalls >= 3) q.stalls = 0;
  } else q.stalls = 0;
  q.anchor = null;
}
function gate(g, m, p, d) {
  if (!p.gate) return false;
  const a = g.w.doors[p.gate];
  if (!a) return false;
  if (d > 0.14) return false;
  if (
    !a.open &&
    !a.lock &&
    m.motion.speed < 0.34 &&
    Math.abs(wrap(Math.atan2(a.x - m.x, a.z - m.z) - m.heading)) < 0.29
  ) {
    a.side = m.x > a.x ? -1 : 1;
    a.open = true;
    a.slow = false;
    a.agentSwing = true;
    emit(g, a, "door", 35, "Дверь", "sound", true);
    if (!a.oil && !a.tape) emit(g, a, "air", 35, "", "air", true);
  }
  return !a.open || Math.abs(a.swing ?? 1.54) < 1.5;
}

// One fixed-step controller per body. The FSM submits at most one movement
// intent per tick. Unrequested bodies coast to idle in finishMotion.
export function stepMotion(g, m, maxSpeed = 0) {
  const { w, t } = g,
    k = m.type,
    c = gait[k],
    q = snapshot(g, m),
    rate = c.turn * (m.cargo ? 0.8 : 1);
  let speed = maxSpeed,
    angle = m.heading,
    arrived = false,
    wait = false;
  if (k === 5 && (m.sub === "DOCK" || m.sub === "FEED") && q.dock) {
    const a = q.dock,
      f = m.sub === "FEED" ? 1 : clamp(1 - (m.until - t) / 0.4);
    const s = f * f * (3 - 2 * f),
      v = 0.4 * f * (1 - f) ** 2;
    const dx = a.x + s * (a.to.x - a.x) + a.vx * v - m.x,
      dz = a.z + s * (a.to.z - a.z) + a.vz * v - m.z;
    q.vx = dx / dt;
    q.vz = dz / dt;
    slide(w, m, dx, dz);
    advance(g, m, q, rate);
    return false;
  }
  if (q.side && t >= q.resume) {
    q.side = null;
    q.dirty = true;
    q.nextPlan = 0;
  }
  if (k === 2 && m.pingEnd > t) wait = true;
  if (q.pause > t) wait = true;
  if (!maxSpeed || !m.target || !plan(g, m, maxSpeed)) speed = 0;
  else if (m.blocked || !q.way.length) {
    speed = 0;
    arrived = true;
  } else {
    if (q.lastPlan !== q.plans) {
      q.lastPlan = q.plans;
      q.origin = pos(m);
      q.anchor = null;
    }
    const here = w.index(m),
      index = m.path.indexOf(here);
    if (index >= 0) m.path.splice(0, index + 1);
    while (q.way.length > 1) {
      const p = q.way[0],
        d = dist(m, p);
      if (d > (p.gate ? 0.14 : p.stop ? 0.18 : p.arc ? 0.26 : 0.3)) break;
      if (gate(g, m, p, d)) {
        angle = Math.atan2(w.doors[p.gate].x - m.x, w.doors[p.gate].z - m.z);
        wait = true;
        break;
      }
      if (p.stop && !p.paused) {
        if (q.speed > 0.02) {
          wait = true;
          break;
        }
        p.paused = true;
        q.pause = t + (k === 3 ? 0.4 : 0.24);
        q.cornerAt = t;
        wait = true;
        break;
      }
      if (wait) break;
      q.origin = q.way.shift();
    }
    const p = q.side || q.way[0] || m.target,
      d = dist(m, p),
      last = !q.side && q.way.length <= 1;
    const grouped =
      (m.sub === "MOB" || m.sub === "BEACON") &&
      d < 1.24 &&
      w.monsters.some(
        (a) =>
          a !== m &&
          a.sub === m.sub &&
          dist(a, p) < d &&
          dist(m, a) < (k === 9 ? 0.68 : 1.04),
      );
    const grazing =
      k === 3 && !q.overshoot && m.evidence?.sourceKind === "heat";
    arrived =
      last && (d < (grazing ? 0.42 : 0.11) || grouped) && q.speed < 0.24;
    if (!wait && !arrived) {
      angle = steer(g, m, q, p, d);
      let remaining = d;
      for (let i = 0; i < q.way.length && !q.side; i++) {
        const a = q.way[i];
        if (i) remaining += dist(q.way[i - 1], a);
        if (remaining > Math.max(1.8, (speed * speed) / (2 * c.decel) + 0.7))
          break;
        if (a.corner || a.gate || a.arc) {
          const limit = a.gate ? 0.3 : a.speed;
          speed = Math.min(
            speed,
            Math.sqrt(
              limit * limit + 2 * c.decel * Math.max(0, remaining - 0.46),
            ),
          );
          if (remaining < 0.8) {
            const ahead = q.way[i + 2] || q.way[i + 1];
            if (ahead) q.lead = Math.atan2(ahead.x - m.x, ahead.z - m.z);
          }
        }
        if (i === q.way.length - 1)
          speed = Math.min(speed, Math.sqrt(2 * c.decel * remaining) * 0.93);
      }
      if (p.arc && !p.corner) speed = Math.min(speed, p.speed);
      if (last) speed = Math.min(speed, Math.max(0.15, d * 3.3));
      if (q.side) speed = 1.5;
      if (q.vent) speed *= 0.5;
      if (q.entry && m.z > q.entry) speed *= 0.6;
      if (k === 2 && q.travel >= q.stepLeft) {
        q.stepLeft = q.travel + 1 + 0.2 * Math.sin(q.phase * 3);
        q.pause = t + 0.105;
        wait = true;
      }
      if (
        k === 1 &&
        m.mode === "HUNT" &&
        m.confidence >= 0.8 &&
        m.sub !== "BEACON" &&
        last &&
        d < 2.8 &&
        d > 0.2 &&
        (!q.land || t > q.land + 2.6) &&
        segment(w, k, m, p)
      ) {
        q.launch = t + 0.35;
        q.land = q.launch + 0.5;
        q.pounce = { ...pos(p) };
        q.takeoff = pos(m);
      }
      if (q.launch && t < q.land) {
        if (t < q.launch) wait = true;
        else {
          const f = (t - q.launch) / 0.5;
          q.jump = 0.48 * Math.sin(pi * f);
          angle = Math.atan2(
            q.pounce.x - q.takeoff.x,
            q.pounce.z - q.takeoff.z,
          );
          speed = Math.min(5.5, dist(q.takeoff, q.pounce) / 0.45);
        }
      }
      blocked(g, m, q, p, !wait && speed > 0.15);
    } else q.anchor = null;
    if (wait || arrived) speed = 0;
  }
  if (q.land && t >= q.land && q.jump > 0) {
    q.jump = 0;
    q.slideEnd = t + 0.24;
    q.skid = Math.min(2.5, q.speed);
  }
  if (wait) speed = 0;
  if (m.sub === "LISTEN" && m.lastKnownPos)
    q.lead = Math.atan2(m.lastKnownPos.x - m.x, m.lastKnownPos.z - m.z);
  if (m.sub === "AMBUSH" && k === 7 && m.lastKnownPos)
    q.lead = Math.atan2(m.lastKnownPos.x - m.x, m.lastKnownPos.z - m.z);
  const head = clamp(wrap((q.lead ?? angle) - m.heading), -1.36, 1.36);
  q.look += clamp(head - q.look, -dt * 5, dt * 5);
  q.lead = null;
  const diff = wrap(angle - m.heading);
  if (Math.abs(diff) > pi / 3 && q.speed > 0.5) speed = 0;
  m.heading += clamp(diff, -rate * dt, rate * dt);
  speed *= Math.max(0, Math.cos(angle - m.heading));
  q.desired = speed;
  q.brake = maxSpeed ? clamp(1 - speed / maxSpeed) : 0;
  const vx = Math.sin(m.heading) * speed,
    vz = Math.cos(m.heading) * speed;
  const stop = k === 2 && t < m.pingEnd ? 14 : c.decel;
  const force = q.jump ? 28 : speed < q.speed ? stop : c.accel;
  const f = Math.min(1, (force * dt) / (Math.hypot(vx - q.vx, vz - q.vz) || 1));
  q.vx += (vx - q.vx) * f;
  q.vz += (vz - q.vz) * f;
  if (t < q.slideEnd) {
    const skid = (q.skid * (q.slideEnd - t)) / 0.24;
    q.vx = skid * Math.sin(m.heading);
    q.vz = skid * Math.cos(m.heading);
  }
  if (!speed) {
    const drag = Math.exp(-c.drag * dt);
    q.vx *= drag;
    q.vz *= drag;
  }
  if (k === 9)
    for (const other of w.monsters) {
      if (other === m || other.type !== 9) continue;
      const dx = m.x - other.x,
        dz = m.z - other.z,
        d = Math.hypot(dx, dz);
      if (d > 0.7 || d < 1e-6) continue;
      const closing = (q.vx * dx + q.vz * dz) / d;
      const minSpeed = Math.min(1.2, (0.54 - d) / dt);
      if (closing < minSpeed) {
        q.vx += ((minSpeed - closing) * dx) / d;
        q.vz += ((minSpeed - closing) * dz) / d;
      }
    }
  if (q.vx || q.vz) slide(w, m, q.vx * dt, q.vz * dt);
  advance(g, m, q, rate);
  return arrived;
}
export function finishMotion(g, m) {
  if (m.motion?.frame !== g.tick) stepMotion(g, m, 0);
}
// Anchored fabric traces a bowed span and retraces it on release.
export function sweep(g, m) {
  const q = snapshot(g, m),
    { w, t } = g,
    a = w.point(m.home),
    side = m.side || 1;
  if (m.sub !== q.cloth) {
    q.cloth = m.sub;
    q.start = t;
    q.from = pos(m);
    if (m.sub === "SWEEP")
      q.to = q.from.x - a.x > 1 ? -2 : q.from.x - a.x < -1 ? 2 : 4 * side;
    if (m.sub === "RESET") q.to = 0;
  }
  const age = t - q.start;
  let x = m.x,
    z = m.z;
  if (m.sub === "STIR") {
    const f = clamp(age / 1.5);
    x = a.x + side * 2 * f * f * (3 - 2 * f);
    z = a.z + 0.16 * Math.sin(pi * f);
  } else if (m.sub === "SWEEP" || m.sub === "RESET") {
    const d = Math.abs(a.x + q.to - q.from.x);
    const peak = Math.min(4, Math.sqrt(6 * d)),
      ramp = peak / 6,
      duration = ramp + d / (peak || 1);
    const time = Math.min(age, duration);
    const distance =
      time < ramp
        ? 3 * time * time
        : time > duration - ramp
          ? d - 3 * (duration - time) ** 2
          : peak * (time - 0.5 * ramp);
    const f = d ? clamp(distance / d) : 1;
    x = q.from.x + (a.x + q.to - q.from.x) * f;
    z =
      a.z +
      (q.from.z - a.z) * (1 - f) +
      (m.sub === "RESET" ? -0.23 : 0.32) * Math.sin(pi * f);
  }
  q.vx = (x - m.x) / dt;
  q.vz = (z - m.z) / dt;
  slide(w, m, x - m.x, z - m.z);
  q.desired = Math.hypot(q.vx, q.vz);
  advance(g, m, q, pi);
}
