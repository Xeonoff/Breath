import { drawAI, clearAI } from "./ui/ai.js";
import { devices } from "./data/monsters.js";
import { MouseLook } from "./core/look.js";
import { collection } from "./core/collection.js";
import { switchLights } from "./core/collection.js";
import { illuminated } from "./core/light.js";
import { key, events, options, reset, dt, clamp } from "./core/base.js";
import {
  startAudio,
  updateListener,
  play,
  quiet,
  pauseSound,
  audioStatus,
} from "./core/audio.js";
import { inhale, exhale } from "./entities/player.js";
import { fresh, act, step, level, target } from "./core/game.js";
import { save, restore } from "./world/grid.js";
import { render, resize, renderer } from "./render/view.js";
import { build, updateWorld } from "./render/world.js";
import { drawHUD } from "./ui/hud.js";
import { bagKey, hideInventory } from "./ui/inventory.js";
import { active } from "./core/inventory.js";
import { setupLights, preloadScene, visuals, capture } from "./render/loot.js";
import { toss } from "./entities/loot.js";
import { animate } from "./render/beasts.js";
import { icon } from "./render/icons.js";
import { menu, muteVisible } from "./ui/menu.js";
const api = {
  begin,
  resume,
  home() {
    state = "menu";
    api.paused = false;
    pauseSound(true);
    menu("menu", api, g);
  },
};
let g,
  state = "menu",
  world,
  last = 0,
  acc = 0,
  pending,
  frames = 0,
  fps = 60,
  since = 0,
  adaptive = 1;
const panel = document.querySelector("#screen"),
  hud = document.querySelector("#hud");
const look = new MouseLook();
async function lock() {
  const canvas = renderer.domElement;
  if (state !== "play" || g.inv || document.pointerLockElement === canvas)
    return;
  look.reset();
  try {
    try {
      await canvas.requestPointerLock({ unadjustedMovement: true });
    } catch (error) {
      if (error.name !== "NotSupportedError") throw error;
      if (state === "play" || state === "loading")
        await canvas.requestPointerLock();
    }
  } catch {
    if (state === "play" || state === "loading") {
      g.notice = "Щёлкните по сцене для захвата мыши";
      g.until = g.t + 6;
    }
  }
}
function begin(seed, load = false, practice = false) {
  startAudio();
  events.length = 0;
  acc = 0;
  adaptive = 1;
  since = performance.now();
  frames = 0;
  resize(options.quality, 1);
  g = load ? restore() : fresh(seed, practice);

  resume();
}
function startPreparation() {
  state = "loading";
  hud.hidden = true;
  renderer.domElement.style.opacity = 0;
  panel.className = "preloading";
  panel.innerHTML = '<div role="status">Подготовка этажа<i></i></div>';
  panel.hidden = false;
}
let preparing = false,
  shadows;
async function prepare(game) {
  preparing = true;
  try {
    world = game.w;
    shadows = options.quality > 0;
    build(game);
    setupLights();
    updateWorld(game);
    animate(game);
    visuals(game);
    await preloadScene(game);
    icon(0);
    // Replace the invisible test pose before the browser can present a frame.
    if (game === g && panel.hidden) {
      visuals(game);
      render(game.p, game.t, options);
    }
  } catch (error) {
    console.error("Scene preparation failed", error);
    if (g === game) {
      document.exitPointerLock?.();
      api.home();
    }
    return;
  } finally {
    preparing = false;
  }
  if (g !== game || state !== "loading") return;
  panel.hidden = true;
  panel.replaceChildren();
  look.reset();
  state = "play";
  last = since = performance.now();
  if (document.hidden) pause();
}
function toggleBag(open) {
  cancelAction();
  reset();
  look.reset();
  g.inv = open;
  if (open) document.exitPointerLock?.();
  else {
    hideInventory();
    lock();
  }
}
function resume() {
  g.inv = false;
  hideInventory();
  api.paused = false;
  renderer.domElement.style.opacity = g.t < 1.5 ? 0 : 1;
  muteVisible(false);
  reset();
  cancelAction();
  state = "play";
  since = performance.now();
  frames = 0;
  panel.hidden = true;
  panel.replaceChildren();
  pauseSound(false);
  // Capture the pointer on the original user gesture, before yielding for GPU work.
  lock();
  if (world !== g.w || shadows !== options.quality > 0) startPreparation();
}
function finish() {
  clearAI();
  hideInventory();
  state = g.end;
  reset();
  document.exitPointerLock?.();
  localStorage.removeItem("inhale");
  hud.hidden = true;
  play(g, {
    ...g.p,
    channel: "sound",
    mat: g.won ? "alarm" : "end",
    loud: 100,
  });
  setTimeout(() => {
    if (state === "death" || state === "win") pauseSound(true);
  }, 1350);
  menu(state, api, g);
}
function pause() {
  clearAI();
  if (state !== "play") return;
  cancelAction();
  hideInventory();
  g.inv = false;
  g.read = null;
  g.dossier = null;
  g.photo = null;
  save(g);
  state = "pause";
  reset();
  document.exitPointerLock?.();
  pauseSound(true);
  api.paused = true;
  menu("pause", api, g);
}
addEventListener("pagehide", () => {
  if (state === "play") save(g);
});
document.onvisibilitychange = () => {
  if (document.hidden) pause();
};
let lockedAt = -Infinity;
document.onpointerlockchange = () => {
  lockedAt = performance.now();
  look.reset();
  if (!document.pointerLockElement && !g?.inv) pause();
  else if (document.pointerLockElement && g?.inv) document.exitPointerLock();
};
renderer.domElement.onclick = lock;
const interactKey = (k) => k === "KeyE" || k === "KeyF";
function cancelAction() {
  pending = null;
  if (g) g.holding = null;
}
function startAction(button, mode) {
  if (pending || g.action || g.read || g.photo != null || g.inv) return;
  const obj = target(g),
    held = active(g.p);
  if (mode === "pickup" && obj?.type !== "item") return;
  if (mode === "use" && !held) return;
  if (
    mode === "interact" &&
    (obj?.type === "item" || (!obj && !(held?.id === 2 && held.on)))
  )
    return;
  pending = { button, mode, start: g.t, held, obj };
  if (mode === "interact" && obj?.type === "beacon") g.holding = g.t;
}
function endAction(button) {
  if (!pending || pending.button !== button) return;
  const { mode, start, obj, held } = pending;
  cancelAction();
  if (
    state !== "play" ||
    g.read ||
    g.photo != null ||
    g.action ||
    active(g.p) !== held
  )
    return;
  // Never transfer a held command to another target or to a different tool.
  if (mode !== "use" || [27, 28, 29, 30].includes(held.id)) {
    const current = target(g);
    if (obj?.type !== current?.type || obj?.a !== current?.a) return;
  }
  act(
    g,
    g.t - start >= 0.6 && !(mode === "interact" && obj?.type === "beacon"),
    mode,
  );
}
document.addEventListener("contextmenu", (e) => {
  if (state === "play") e.preventDefault();
});
document.addEventListener("mousedown", (e) => {
  if (
    state !== "play" ||
    g.inv ||
    document.pointerLockElement !== renderer.domElement
  )
    return;
  if (e.button !== 0 && e.button !== 2) return;
  e.preventDefault();
  startAction(e.button, e.button === 0 ? "pickup" : "use");
});
document.addEventListener("mouseup", (e) => endAction(e.button));
addEventListener("blur", () => {
  cancelAction();
  reset();
});
onmousemove = (e) => {
  if (
    state !== "play" ||
    g.inv ||
    document.pointerLockElement !== renderer.domElement
  )
    return;
  // Some browsers report the cursor recentering as a movement on entry.
  if (
    performance.now() - lockedAt < 70 &&
    Math.hypot(e.movementX, e.movementY) > 32
  )
    return;
  look.move(e.movementX, e.movementY, options.sensitivity);
};
onkeydown = (e) => {
  let k = e.code;
  if (state !== "play") {
    if (k === "Escape" && panel.classList.contains("pause")) resume();
    else if (k === "Enter" && e.target.tagName !== "BUTTON")
      panel.querySelector(".primary")?.click();
    return;
  }
  e.preventDefault();
  if (e.repeat) return;
  if (g.command) {
    if (k === "Enter") {
      if (g.command === "/roof" && location.search.includes("qa"))
        level(g, g.roof);
      if (g.command === "/ai") {
        g.ai = !g.ai;
        g.motionDebug = false;
      }
      if (g.command === "/move") {
        g.motionDebug = !g.motionDebug;
        g.ai = false;
      }
      g.command = null;
    } else if (k === "Escape") g.command = null;
    else if (k === "Backspace") g.command = g.command.slice(0, -1) || null;
    else if (k.startsWith("Key")) g.command += k.slice(-1).toLowerCase();
    return;
  }
  if (!g.practice && !g.inv && k === "Slash") {
    g.command = "/";
    return;
  }
  if (k === "KeyM") document.querySelector("#mute").click();
  if (g.practice && k === "KeyB") {
    switchLights(g);
    return;
  }
  if (
    k === "Tab" ||
    k === "Escape" ||
    k === "KeyG" ||
    /^(Digit|Numpad)\d$/.test(k)
  )
    cancelAction();
  if (bagKey(g, k, e.shiftKey, toggleBag)) return;
  if (
    k === "KeyF" &&
    (g.action?.type === "photo" ||
      !["door", "hide", "station", "beacon"].includes(target(g)?.type)) &&
    !(active(g.p)?.id === 2 && active(g.p).on)
  ) {
    for (const a of g.p.bag)
      if (devices[a.id]) {
        a.on = false;
        a.record = false;
        a.replay = 0;
      }
    if (g.action?.type === "photo") g.action = null;
    return;
  }
  key[k] = true;
  if (k === "KeyG") toss(g);
  if (interactKey(k)) startAction(k, "interact");
  let phone = g.p.bag.find((a) => a.id === 8 && a.on);
  if (phone && k === "KeyR") phone.record = true;
  if (phone && k === "KeyT") phone.replay = g.t + 8;
  if (k === "Space") inhale(g);
  if (k === "Escape") pause();
};
onkeyup = (e) => {
  let k = e.code;
  if (k === "Space" && state === "play") exhale(g);
  key[k] = false;
  if (interactKey(k)) endAction(k);
};
function frame(ms) {
  requestAnimationFrame(frame);
  let elapsed = clamp((ms - last) * 0.001, 0, 0.25);
  last = ms;
  if (state === "loading") {
    if (!preparing) prepare(g);
    return;
  }
  if (state !== "play") return;
  if (!g.p.cover || g.p.cover.phase === "inside") look.apply(g.p);
  else look.reset();
  acc += elapsed;
  while (acc >= dt) {
    acc -= dt;
    step(g);
    if (g.holding != null) {
      if (!pending || !key[pending.button] || target(g)?.type !== "beacon")
        cancelAction();
      else if (g.t - g.holding >= 5) {
        act(g, true);
        cancelAction();
      }
    }
    quiet(g.p);
    for (let e of events) {
      play(g, e);
      if (e.kind && e.loud > 12)
        for (let a of g.p.bag)
          if (a.record) {
            a.clip = e;
            a.record = false;
          }
    }
    events.length = 0;
  }
  updateListener(g.p);
  if (world !== g.w) {
    // Keep the landing in view while the new floor prepares its own materials.
    state = "loading";
    acc = 0;
    prepare(g);
    return;
  }
  g.p.lit = illuminated(g);
  g.p.hasLight = g.p.lit || illuminated(g, true);
  if (g.p.hasLight) g.p.darkSince = g.t;
  updateWorld(g);
  visuals(g);
  animate(g, acc / dt);
  g.p.flash = g.shutter || g.won;
  capture(g);
  render(g.p, g.t, options);
  if (g.end) {
    finish();
    return;
  }
  renderer.domElement.style.opacity = clamp((g.t - 1.45) * 2);

  drawHUD(g, pending);
  drawAI(g);
  frames++;
  if (ms - since > 2400) {
    fps = (frames * 1000) / (ms - since);
    frames = 0;
    since = ms;
    if (fps < 50 && adaptive > 0.58) {
      adaptive -= 0.15;
      resize(options.quality, adaptive);
    }
  }
}
collection();
menu("menu", api);
if (new URLSearchParams(location.search).has("qa"))
  window.qa = {
    get g() {
      return g;
    },
    audioStatus,
    get fps() {
      return fps;
    },
    get state() {
      return state;
    },
    get memory() {
      return renderer.info.memory;
    },
    advance(n) {
      for (let i = 0; i < n && !g.end; i++) {
        step(g);
        events.length = 0;
      }
    },
    step,
    act,
    level,
    begin,
    target,
    save,
    restore,
  };
requestAnimationFrame(frame);
