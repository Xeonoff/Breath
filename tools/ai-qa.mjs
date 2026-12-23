import assert from "node:assert/strict";
import { fresh, step, level, door } from "../js/core/game.js";
import { emit, trace, events, reset, key, dist } from "../js/core/base.js";
import { sensoryFrame } from "../js/core/stimuli.js";
import { spawn } from "../js/entities/monsters.js";
import { item } from "../js/data/items.js";
import { take, toss, use } from "../js/entities/loot.js";
import { attach } from "../js/world/grid.js";
function arena(type, x = 16, z = 16) {
  reset();
  events.length = 0;
  let g = fresh(42);
  g.floor = 6;
  const { w, p } = g,
    n = w.n;
  Object.assign(w, {
    monsters: [],
    rooms: [],
    hides: [],
    props: [],
    doors: {},
    items: [],
    free: [],
    bench: false,
    fields: {},
    choir: null,
  });
  for (let i = 0; i < n * n; i++) {
    const a = w.point(i);
    w.zone[i] = -1;
    w.grid[i] = 1;
    if (a.x >= 2 && a.z >= 2 && a.x <= 2 * n - 6 && a.z <= 2 * n - 6) {
      w.grid[i] = 0;
      w.free.push(i);
    }
  }
  const i = w.index({ x: 16, z: 16 });
  const d = (w.doors[i] = { ...w.point(i), i, axis: 1, open: false, lock: 0 });
  if (type !== 6 && type !== 2) delete w.doors[i];
  attach(w);
  Object.assign(p, { x: 20, z: 16, yaw: 0 });
  const m = spawn(g, type, w.index({ x, z }));
  let audio = [];
  const run = (n, stop = () => false) => {
    for (let i = 0; i < n && !g.end && !stop(); i++) {
      step(g);
      audio.push(...events);
      events.length = 0;
      for (const b of w.monsters) {
        if (b.lastKnownPos) assert(b.evidence?.id, "unattributed memory");
        assert(Number.isFinite(b.x + b.z + b.confidence));
      }
    }
  };
  return { g, w, p, m, d, run, audio };
}
{
  const { g, m, p, run, audio } = arena(0);
  p.x = 19;
  key.KeyX = key.KeyC = true;
  run(1800);
  assert(!g.end && p.hold && p.crouch && p.hp === 3);
  key.KeyX = false;
  run(22);
  const sal = [];
  let cell;
  for (let i = 0; i < 3; i++) {
    const can = item(34);
    p.bag = [can];
    toss(g, false, can);
    const begin = g.t;
    run(120, () => m.evidence?.sourceKind === "throw" && m.heard > begin);
    assert.equal(m.evidence.sourceKind, "throw");
    assert(m.heard > begin);
    cell ??= m.evidence.pos;
    assert.equal(m.evidence.pos, cell);
    assert(
      audio.some(
        (a) =>
          a.time >= begin &&
          a.sourceKind === "throw" &&
          a.mat === "ring" &&
          a.loud > 80,
      ),
    );
    sal.push(m.evidence.novelty);
    run(22);
  }
  assert.deepEqual(sal, [1, 0.5, 0.25]);
  console.log("01 hold 30s + novelty", sal);
}
{
  const { g, m, p, w, run } = arena(1);
  p.bleed = true;
  key.KeyW = true;
  run(78);
  assert(m.sub === "TRACK");
  key.KeyW = false;
  p.bleed = false;
  for (let i = 0; i < w.n; i++) w.zone[i * w.n + 9] = 4;
  run(90);
  assert(!w.fields[w.index({ x: 18, z: 16 })]?.blood);
  assert(g.t - m.heard > 1);
  const a = item(25);
  p.bag = [a];
  p.slot = 0;
  use(g, false, true, null, a);
  run(250);
  assert(p.foodUntil > g.t + 59);
  const b = arena(1);
  b.p.x = 36;
  b.p.foodUntil = 60;
  b.run(3601);
  assert(
    !sensoryFrame(b.w).packets.some(
      (e) => e.sourceKind === "food" && e.carried,
    ),
  );
  console.log("02 blood, flood, food 60s");
}
{
  const { g, m, p, w, d, run } = arena(2, 16, 12);
  Object.assign(p, { x: 16, z: 14 });
  m.ping = 0.05;
  run(50);
  assert(!m.evidence);
  d.open = true;
  m.ping = g.t + 0.1;
  run(30);
  assert.equal(m.evidence.sourceKind, "echo_door");
  assert.equal(m.goal, d.i);
  const stop = arena(2, 16, 12);
  Object.assign(stop.p, { x: 16, z: 16 });
  stop.d.open = true;
  stop.m.baseline = [stop.d.i];
  stop.m.ping = 0.05;
  key.KeyS = true;
  stop.run(11);
  assert(stop.m.pending.length);
  key.KeyS = false;
  stop.run(25);
  assert(!stop.m.evidence);
  const moving = arena(2, 12, 12);
  Object.assign(moving.p, { x: 12, z: 14 });
  moving.m.ping = 0.05;
  key.KeyS = true;
  moving.run(32);
  assert.equal(moving.m.sub, "TRACK");
  moving.run(125);
  assert.equal(moving.m.mode, "HUNT");
  console.log("03 still at 2m, door", m.mode);
}
{
  const { g, w, p, run } = arena(3, 14, 16);
  w.monsters = [];
  run(1500);
  assert(w.fields[w.index(p)].heat.value > 10);
  const m = spawn(g, 3, w.index({ x: 14, z: 16 }));
  run(480);
  assert(m.evidence?.channel === "HEAT");
  assert(dist(m, p) < 2);
  const b = arena(3);
  b.p.x = 36;
  b.w.items.push(item(3, { x: 16, z: 16, on: true }));
  b.run(240);
  assert(!b.m.evidence);
  console.log("04 hot spot 25s, chemical ignored");
}
{
  const a = arena(4);
  key.KeyW = key.ShiftLeft = true;
  a.run(42);
  assert.equal(a.m.sub, "SPRINT");
  const b = arena(4);
  b.p.x = 17;
  key.KeyX = true;
  b.run(60);
  key.KeyW = true;
  b.run(60);
  assert(!b.m.evidence);
  const c = arena(4);
  c.w.zone.fill(6);
  key.KeyW = key.ShiftLeft = true;
  c.run(75);
  assert(!c.m.evidence);
  console.log("05 sprint, crouch, carpet");
}
{
  const { g, p, w, m, run } = arena(5);
  const phone = item(8, { on: true });
  p.bag = [phone];
  p.slot = 0;
  run(16);
  phone.on = false;
  run(60);
  assert(!m.evidence);
  phone.on = true;
  run(50);
  assert.equal(m.evidence.sourceKind, "phone");
  p.yaw = Math.PI / 2;
  toss(g, false, phone);
  run(450, () => m.sub === "FEED");
  assert.equal(m.sub, "FEED");
  const start = g.t;
  run(179);
  assert(phone.q > 0);
  run(2);
  assert.equal(m.sub, "SATIATED");
  assert.equal(phone.q, 0);
  assert(Math.abs(m.sated - start - 23) < 0.03);
  console.log("06 off, tossed, FEED + SATIATED", m.sated - start);
  const b = arena(5);
  b.p.bag = [item(8, { on: true }), item(4)];
  b.run(210);
  assert(b.p.hp === 2 && b.p.bag.every((a) => a.q === 0));
}
{
  for (const kind of ["slow", "oil", "tape", "tap"]) {
    const { g, p, m, d, run } = arena(6);
    p.x = 17;
    d[kind] = true;
    door(g, d, kind === "slow");
    run(1);
    const air = sensoryFrame(g.w).packets.find((e) => e.channel === "AIR");
    assert.equal(
      air?.intensity,
      kind === "slow" ? 8 : kind === "tap" ? 60 : undefined,
    );
    run(110);
    assert.equal(m.sub, kind === "tap" ? "SWEEP" : "AMBUSH");
  }
  console.log("07 tap, hold, oil, tape");
}
{
  const { g, m, p, run, audio } = arena(7);
  p.bag = [item(0)];
  p.slot = 0;
  use(g, false, true);
  run(601, () => audio.some((a) => a.mimic));
  const copy = audio.find((a) => a.mimic);
  assert(copy && copy.mat === "flint" && copy.time >= 5 && copy.time <= 10.5);
  run(950, () => m.ignored > 0);
  assert(m.ignored && !g.end);
  run(700, () => m.sub === "AMBUSH");
  Object.assign(p, { x: m.x + 2, z: m.z });
  run(58);
  assert.equal(m.mode, "HUNT");
  console.log("08 mimic", copy.time, "ignored + approach");
}
{
  const { g, m, w, p, run } = arena(8);
  emit(g, p, "ring", 35, "Снаряжение");
  run(62);
  assert.equal(m.sub, "STALK");
  p.bag = [item(20)];
  p.slot = 0;
  toss(g, false, p.bag[0]);
  run(155, () => m.sub === "COLLECT");
  assert.equal(m.sub, "COLLECT");
  // Loaded return now includes a bend, a slower gait and a placement pause.
  run(1800, () => w.items.some((a) => a.nest));
  const stash = w.items.find((a) => a.nest);
  assert(stash);
  take(g, stash, false);
  p.x = 36;
  run(65);
  assert(m.grudge);
  run(900);
  assert(!g.end);
  assert.equal(m.sub, "GRUDGE");
  level(g, 7);
  assert(!g.w.angry);
  console.log("09 stalk, collect, theft + reset");
}
{
  const { g, w, m, p, run } = arena(9);
  p.x = 36;
  assert(w.monsters.length >= 5 && w.monsters.length <= 8);
  for (let i = 0; i < 40 && w.choir.A <= 0.74; i++) {
    emit(g, { x: 16, z: 16 }, "ring", 78);
    run(27);
  }
  assert(w.monsters.every((a) => a.sub === "MOB"));
  Object.assign(p, { x: m.x + 2, z: m.z });
  p.bag = [item(35)];
  use(g, false, true, null, p.bag[0]);
  p.x = 36;
  run(20);
  assert.equal(w.choir.A, 0.2);
  assert(w.monsters.every((a) => a.sub === "SCATTER"));
  run(595);
  assert.equal(m.sub, "SCATTER");
  run(8);
  assert.notEqual(m.sub, "SCATTER");
  console.log("10 choir", w.monsters.length, "MOB + scatter 10s");
}
{
  const { g, w, p, m, run } = arena(0);
  const a = { x: 14, z: 16 };
  emit(g, a, "tin", 85, "Удар");
  run(29);
  assert(!m.lastKnownPos);
  p.x = 34;
  run(5);
  assert.deepEqual(m.lastKnownPos, a);
  level(g, g.roof);
  g.types = [0, 1, 4];
  g.signal = g.t + 90;
  g.broadcast = g.t;
  g.arrivals = 0;
  run(500);
  assert.equal(g.arrivals, 3);
  assert.equal(g.w.monsters.length, 4);
  for (const b of g.w.monsters) {
    assert.deepEqual(b.lastKnownPos, g.w.beacon);
    assert.equal(b.evidence.sourceKind, "beacon");
  }
  console.log("11 attributed targets + rooftop");
}
for (const seed of [42, 43]) {
  const g = fresh(seed);
  level(g, g.roof);
  g.w.arrival = { open: 1 };
  const residents = g.w.monsters.length;
  assert(residents > 0);
  assert(g.w.hides.length > 0);
  g.types = [0, 1, 7, 5];
  g.signal = 90;
  g.broadcast = 0;
  g.arrivals = 0;
  let pulses = 0;
  const ramp = new Set();
  for (let i = 0; i < 5410 && !g.end; i++) {
    step(g);
    events.length = 0;
    const frame = sensoryFrame(g.w);
    for (const m of g.w.monsters.slice(residents)) {
      if (m.motion.pitch < 0 && m.walking && g.w.rise(m) < 0) ramp.add(m.uid);
    }
    if (frame.packets.some((a) => a.sourceKind === "beacon") && !g.end) {
      const all = frame.packets.filter(
        (a) => a.sourceKind === "beacon" && a.intensity === 100,
      );
      assert.equal(new Set(all.map((a) => a.channel)).size, 6);
      pulses++;
    }
  }
  assert(g.won && pulses === 30);
  assert.equal(g.arrivals, 3 + (seed % 2));
  assert.equal(ramp.size, g.arrivals);
  assert.equal(g.w.monsters.length, residents + g.arrivals);
  // Bodies form a ring at the beacon instead of occupying the same point.
  assert(g.w.monsters.every((a) => dist(a, g.w.beacon) < 1.5));
  assert(g.w.monsters.some((a) => dist(a, g.w.beacon) < 0.2));
  console.log("roof", residents, "+", g.arrivals, pulses, "pulses");
}
{
  const a = arena(0);
  a.m.mode = "PATROL";
  emit(a.g, a.p, "ring", 65, "", "sound", true);
  trace(a.g, a.p, "uv", 100, 120);
  a.run(38);
  assert(!a.m.evidence);
  for (const [ch, src] of [
    ["SCENT", "gas"],
    ["HEAT", "heat"],
  ]) {
    trace(a.g, a.p, src, 75, 120);
    a.run(45);
    assert(!a.m.evidence);
    assert(sensoryFrame(a.w).packets.some((e) => e.channel === ch));
  }
  const b = arena(5);
  b.p.bag = [item(13)];
  b.p.slot = 0;
  use(b.g, false, true);
  b.run(25);
  assert.equal(b.m.evidence.sourceKind, "polaroid_charge");
  const c = arena(4);
  emit(c.g, c.p, "stone", 24, "", "vibration");
  c.run(30);
  assert(!c.m.evidence);
  console.log("channel isolation, UV, charge, sub-threshold vibration OK");
}
