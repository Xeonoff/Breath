import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import { fresh, step } from "../js/core/game.js";
import { dt, dist, events, emit, reset } from "../js/core/base.js";
import { attach } from "../js/world/grid.js";
import { spawn, enemies } from "../js/entities/monsters.js";
import { aim, stats } from "../js/entities/navigation.js";
import { slide, stepMotion } from "../js/entities/motion.js";
import { gait } from "../js/data/monsters.js";
import { clearance } from "../js/entities/space.js";
import { doorStep } from "../js/entities/cover.js";

function arena(k, kind = "room") {
  reset();
  const g = fresh(42),
    w = g.w;
  Object.assign(w, {
    doors: {},
    props: [],
    hides: [],
    rooms: [],
    fields: {},
    items: [],
    free: [],
    monsters: [],
    bench: false,
    traps: [],
    extra: 0,
  });
  w.grid.fill(1);
  w.zone.fill(-1);
  for (let i = 0; i < w.n * w.n; i++) {
    const { x, z } = w.point(i);
    if (
      x >= 4 &&
      z >= 4 &&
      x <= 40 &&
      z <= 40 &&
      (kind === "room" || z === 8 || (kind === "turn" && x === 18 && z >= 8))
    ) {
      if (kind === "turn" && z === 8 && x > 18) continue;
      w.grid[i] = 0;
      w.free.push(i);
    }
  }
  if (kind === "duct") {
    w.grid.fill(1);
    for (let z = 8; z <= 24; z += 2) w.grid[w.cell(8, z)] = z === 16 ? 2 : 0;
  }
  if (kind === "door")
    w.doors[w.cell(18, 8)] = {
      i: w.cell(18, 8),
      x: 18,
      z: 8,
      open: false,
      lock: 0,
    };
  attach(w);
  Object.assign(g.p, { x: 36, z: 36 });
  const m = spawn(g, k, w.cell(8, 8));
  m.heading = Math.PI / 2;
  m.mode = "PATROL";
  return { g, w, m };
}
function advance(g, m, speed) {
  g.tick++;
  g.t += dt;
  events.length = 0;
  doorStep(g);
  const yaw = m.heading,
    old = { x: m.x, z: m.z };
  const done = stepMotion(g, m, speed);
  assert(Math.abs(m.heading - yaw) <= gait[m.type].turn * dt + 1e-8);
  assert(dist(old, m) <= Math.max(speed, 1.5) * dt + 0.002);
  assert(
    clearance(g.w, m.type, m.x, m.z, null, true) > -0.003,
    "penetration " + JSON.stringify([m.type, m.x, m.z]),
  );
  return done;
}
const round = (x) => +x.toFixed(5);
{
  const { g, m, w } = arena(1);
  m.mode = "HUNT";
  m.confidence = 1;
  aim(w, m, { x: 10.4, z: 8 });
  let height = 0,
    land;
  for (let i = 0; i < 67; i++) {
    g.tick++;
    g.t += dt;
    stepMotion(g, m, 3.6);
    if (i < 21) assert(Math.abs(m.x - 8) < 0.001);
    height = Math.max(height, m.motion.jump || 0);
    if (m.motion.slideEnd && !land) land = m.x;
  }
  console.log("hound", height, land, m.x - land);
  assert(height > 0.4 && land > 9.6 && m.x - land > 0.2 && m.x - land < 0.4);
}
for (const k of [0, 4, 5, 9]) {
  const { g, m, w } = arena(k, "duct");
  w.monsters = [m];
  m.heading = 0;
  aim(w, m, { x: 8, z: 22 });
  let low = false;
  for (let i = 0; i < 960; i++) {
    if (advance(g, m, 2.2)) break;
    if (w.grid[w.index(m)] === 2) {
      assert(gait[k].canVent);
      assert(m.motion.height === gait[k].height * 0.5);
      if (k === 5) assert(m.motion.y < 0.56);
      low = true;
    }
  }
  console.log("duct", k, m.z, low);
  assert.equal(low, gait[k].canVent);
  assert(low ? m.z > 21.8 : m.z < 10);
}
const tracks = [];
for (const [k, v] of [
  [0, 3.2],
  [3, 1.4],
]) {
  const { g, m, w } = arena(k, "turn");
  aim(w, m, { x: 18, z: 22 });
  let maxYaw = 0,
    cruise = 0,
    lowest = 10,
    paused = 0,
    arcs = 0;
  for (let j = 0; j < 1500; j++) {
    const before = m.heading;
    if (advance(g, m, v)) break;
    const q = m.motion;
    if (m.x > 11 && m.x < 15) cruise = Math.max(cruise, q.speed);
    if (m.x > 16.2 && m.z < 9) lowest = Math.min(lowest, q.speed);
    if (q.cornerAt && q.pause > g.t + 1e-6 && q.speed < 0.02) paused++;
    if (q.way.some((a) => a.arc)) arcs++;
    if (k === 0 && j >= 90 && j < 390)
      tracks.push([g.t - 1.5, m.x, m.z, m.heading, q.speed].map(round));
    maxYaw = Math.max(maxYaw, Math.abs(m.heading - before));
  }
  console.log(
    "corner",
    k,
    round(m.x),
    round(m.z),
    round(maxYaw),
    round(cruise),
    round(lowest),
    paused,
    arcs,
    m.motion.recoveries,
  );
  assert(dist(m, m.target) < (k === 3 ? 0.4 : 0.2) && arcs > 0);
  assert(lowest <= cruise * (k === 3 ? 0.7 : 0.85));
  if (k === 3) assert.equal(paused, 24);
}
mkdirSync("artifacts", { recursive: true });
writeFileSync(
  "artifacts/motion-5s.csv",
  "time,x,z,yaw,speed\n" + tracks.map((a) => a.join(",")).join("\n"),
);
{
  const { g, m, w } = arena(0, "lane");
  aim(w, m, { x: 36, z: 8 });
  let z = [];
  for (let i = 0; i < 600; i++) {
    advance(g, m, 0.8);
    z.push(m.z);
  }
  console.log("lateral", Math.max(...z) - Math.min(...z));
  assert(Math.max(...z) - Math.min(...z) >= 0.3);
}
{
  const { g, m, w } = arena(0);
  emit(g, { x: 19, z: 8 }, "tin", 100, "Дверь");
  emit(g, { x: 19, z: 8 }, "ring", 100, "Удар");
  for (let j = 0; j < 145; j++) {
    g.tick++;
    g.t += dt;
    enemies(g);
    events.length = 0;
    if (j === 55) Object.assign(g.p, { x: 8, z: 20 });
  }
  assert(
    m.evidence.id &&
      m.mode === "HUNT" &&
      m.x > 9 &&
      m.lastKnownPos.x === 19 &&
      m.target.z === 8,
  );
  console.log("blind", m.evidence.id, m.target);
}
{
  const { w, m } = arena(4, "lane");
  m.motion.vx = 4;
  m.motion.vz = 3;
  for (let i = 0; i < 60; i++) slide(w, m, 4 * dt, 3 * dt);
  assert(m.x > 11.8 && m.z <= 8.101);
  console.log("slide", m.x, m.z);
}
for (const k of [0, 4]) {
  const { g, m, w } = arena(k, "door");
  aim(w, m, { x: 24, z: 8 });
  for (let i = 0; i < 1150; i++) if (advance(g, m, k === 4 ? 5 : 1.6)) break;
  console.log("door", k, m.x, w.doors[w.cell(18, 8)]);
  assert(m.x > 23.8 && w.doors[w.cell(18, 8)].open === (k === 0));
}
{
  const { w, m, g } = arena(0, "lane");
  aim(w, m, { x: 30, z: 8 });
  for (let j = 0; j < 100; j++) advance(g, m, 1.6);
  w.solids.push([m.x + 0.91, 8, 0.45, 0.95, 1.5]);
  for (let j = 0; j < 300; j++) advance(g, m, 1.6);
  console.log("stuck", m.motion.recoveries, m.motion.plans);
  assert(m.motion.recoveries && m.motion.plans > 1);
}
{
  const { g, w, m } = arena(4, "lane");
  emit(g, { x: 20, z: 8 }, "stone", 65, "", "vibration");
  let peak = 0;
  for (let i = 0; i < 420 && m.sub !== "FEEL"; i++) {
    g.tick++;
    g.t += dt;
    enemies(g);
    events.length = 0;
    peak = Math.max(peak, m.motion.speed);
  }
  console.log("skid", m.x - 20, peak);
  assert(m.sub === "FEEL" && peak > 4.95 && m.x > 20.8 && m.x < 21.2);
}
{
  const { g, m, w } = arena(5);
  aim(w, m, { x: 30, z: 18 });
  const h = [];
  for (let j = 0; j < 240; j++) {
    advance(g, m, 3);
    h.push(m.motion.y);
  }
  console.log("hover", Math.min(...h), Math.max(...h));
  assert(
    Math.max(...h) - Math.min(...h) > 0.25 &&
      Math.min(...h) > 1.19 &&
      Math.max(...h) < 1.61,
  );
}
{
  const { g, m, w } = arena(6);
  w.doors[m.home] = { i: m.home, x: m.x, z: m.z, open: true };
  emit(g, m, "air", 60, "", "air").side = 1;
  let depth = 0,
    span = 0;
  for (let i = 0; i < 320; i++) {
    g.tick++;
    g.t += dt;
    enemies(g);
    events.length = 0;
    if (m.sub === "SWEEP") {
      depth = Math.max(depth, m.z - 8);
      span = Math.max(span, 10 - m.x);
    }
  }
  console.log("sweep", depth, span, m.sub, m.x);
  assert(depth > 0.2 && span > 3.9 && m.sub === "AMBUSH");
}
{
  const { g, m, w } = arena(0);
  for (const k of [1, 2, 3, 7]) spawn(g, k, w.cell(8, 10 + k * 2));
  const chorus = spawn(g, 9, w.cell(26, 24));
  while (w.monsters.length < 11) spawn(g, 9, w.cell(26, 20));
  w.monsters.length = 11;
  const group = w.monsters.slice(5);
  group.forEach((b, j) =>
    Object.assign(b, {
      x: 26 + Math.cos(j * 1.047) * 3,
      z: 24 + Math.sin(j * 1.047) * 3,
    }),
  );
  w.choir.A = 0.96;
  g.p.x = 36;
  g.p.z = 36;
  const times = [];
  let min = Infinity,
    peak = 0;
  for (let j = 0; j < 1500; j++) {
    if (j % 24 === 0) emit(g, { x: 26, z: 24 }, "ring", 76, "Удар");
    const start = performance.now();
    step(g);
    events.length = 0;
    if (j >= 150) times.push(performance.now() - start);
    for (let i = 0; i < 6; i++)
      for (let h = 0; h < i; h++) min = Math.min(min, dist(group[i], group[h]));
    peak = Math.max(peak, stats(w).count);
  }
  times.sort((a, b) => a - b);
  console.log(
    "11 agents",
    min,
    chorus.sub,
    stats(w).total,
    peak,
    "ms p50,95,99,max",
    [0.5, 0.95, 0.99, 0.99999].map((k) =>
      round(times[Math.floor(k * times.length)]),
    ),
  );
  assert(
    !g.end &&
      min > 0.43 &&
      chorus.sub === "MOB" &&
      peak <= 2 &&
      times[Math.floor(0.99 * times.length)] < 2,
  );
}
