import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error") errors.push(e.text());
  });
  await page.goto("http://127.0.0.1:8000/?qa");
  await page.evaluate(() => qa.begin(42));
  await page.waitForFunction(() => qa.state === "play" && qa.g.t > 2.1);
  const cmd = async () => {
    for (const k of ["Slash", "KeyA", "KeyI", "Enter"])
      await page.keyboard.press(k);
  };
  await cmd();
  await page.waitForSelector("#ai");
  const check = await page.evaluate(async () => {
    const { spawn } = await import("/js/entities/monsters.js");
    const { emit } = await import("/js/core/base.js");
    const { item } = await import("/js/data/items.js");
    const { g } = qa,
      { w, p } = g;
    const m = w.monsters[0];
    const dest = w.point(
      w.free.find(
        (i) =>
          Math.hypot(w.point(i).x - m.x, w.point(i).z - m.z) > 4 &&
          Math.hypot(w.point(i).x - m.x, w.point(i).z - m.z) < 8 &&
          !w.walls(w.point(i), m),
      ),
    );
    const easy = { x: m.x, z: m.z };
    const origin = Number.isFinite(dest.x) ? dest : easy;
    for (const k of [1, 2, 3, 4, 5, 7, 8, 9])
      spawn(g, k, w.free[(k * 47) % w.free.length]);
    spawn(g, 6, Object.values(w.doors).find((a) => !a.lock).i);
    p.bag = [item(8, { on: true })];
    p.slot = 0;
    emit(g, origin, "tin", 74, "Удар");
    qa.advance(58);
    return w.monsters.map((a) => [
      a.uid,
      a.evidence?.id,
      a.lastKnownPos,
      a.mode,
      a.path.length,
    ]);
  });
  assert(check.every(([, id, p]) => !p || id));
  assert(check.some(([, id]) => id));
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/ai.jpg", quality: 95 });
  await cmd();
  await page.waitForSelector("#ai", { state: "detached" });
  await page.keyboard.press("KeyF");
  assert(await page.evaluate(() => !qa.g.p.bag[0].on));
  const movement = async () => {
    for (const k of ["Slash", "KeyM", "KeyO", "KeyV", "KeyE", "Enter"])
      await page.keyboard.press(k);
  };
  await movement();
  await page.waitForSelector("#ai");
  await page.evaluate(() => qa.advance(300));
  await page.waitForTimeout(600);
  assert(
    await page.evaluate(
      () => qa.g.motionDebug && qa.g.w.monsters.some((m) => m.motion.plans > 0),
    ),
  );
  await page.screenshot({ path: "artifacts/move.jpg", quality: 95 });
  await movement();
  await page.waitForSelector("#ai", { state: "detached" });
  await page.setViewportSize({ width: 960, height: 600 });
  const timing = await page.evaluate(async () => {
    const { w, p } = qa.g;
    const { spawn } = await import("/js/entities/monsters.js");
    const group = w.monsters.filter((a) => a.type === 9);
    if (group.length < 6) group.push(spawn(qa.g, 9, w.free[10]));
    w.monsters = [
      ...w.monsters.filter((a) => a.type !== 9).slice(0, 5),
      ...group.slice(0, 6),
    ];
    p.grace = qa.g.t + 20;
    await new Promise((resolve) => setTimeout(resolve, 1300));
    const start = performance.now(),
      tick = qa.g.tick;
    let frames = 0;
    do {
      await new Promise(requestAnimationFrame);
      frames++;
    } while (performance.now() - start < 3500);
    const elapsed = performance.now() - start;
    return {
      fps: (frames * 1000) / elapsed,
      steps: ((qa.g.tick - tick) * 1000) / elapsed,
      actors: w.monsters.length,
    };
  });
  console.log("Chrome 960x600", timing);
  assert(timing.actors === 11 && timing.fps > 0);
  await page.evaluate(async () => {
    const { g } = qa;
    const { item } = await import("/js/data/items.js");
    const { spawn } = await import("/js/entities/monsters.js");
    const { emit } = await import("/js/core/base.js");
    qa.level(g, g.roof, {
      offset: 0,
      over: 0.65,
      yaw: Math.PI / 2,
      pitch: -0.08,
      vx: 0,
      vz: 0,
    });
    const { w, p } = g;
    p.bag = [item(4, { on: true })];
    p.left = 0;
    p.slot = -1;
    p.grace = g.t + 30;
    const start = w.point(w.start);
    Object.assign(p, {
      x: start.x,
      z: start.z - 4,
      yaw: Math.PI,
      pitch: -0.09,
    });
    const listener = spawn(g, 0, w.start + w.n);
    listener.heading = Math.PI;
    emit(g, start, "ring", 70, "Удар");
  });
  await page.waitForFunction(
    () => qa.state === "play" && qa.g.w.top && qa.g.w.arrival.open === 1,
  );
  await page.screenshot({ path: "artifacts/motion-roof.jpg", quality: 95 });
  assert.deepEqual(errors, []);
  console.log("Overlay, all types, attributed evidence, paths and F OK", check);
} finally {
  await browser.close();
}
