import { bloodLayer } from "./blood.js";
import * as T from "three";
import { scene, camera, renderer, render, prepareScene } from "./view.js";
import { part, group, label, clean, nodes } from "./world.js";
import { dist, options } from "../core/base.js";
import { lights } from "../data/items.js";
let pool = [],
  flames = [],
  effects = [],
  drawBlood,
  hand,
  grips,
  uvMat = new T.MeshBasicMaterial({ color: 0x9275ff });
function makeFlame() {
  const el = document.createElement("canvas");
  el.width = 96;
  el.height = 160;
  const c = el.getContext("2d"),
    grad = c.createLinearGradient(0, 0, 0, 160);
  for (const [u, col] of [
    [0, "#fb722400"],
    [0.28, "#ff9f20"],
    [0.62, "#fffedc"],
    [0.79, "#fffaf0"],
    [1, "#398fff42"],
  ])
    grad.addColorStop(u, col);
  c.fillStyle = grad;
  c.shadowColor = "#ff972e";
  c.shadowBlur = 13;
  c.beginPath();
  c.moveTo(52, 2);
  c.bezierCurveTo(48, 57, 7, 124, 46, 156);
  c.bezierCurveTo(88, 119, 49, 74, 52, 2);
  c.fill();
  const map = new T.CanvasTexture(el);
  return new T.Sprite(
    new T.SpriteMaterial({
      map,
      depthWrite: false,
      blending: T.AdditiveBlending,
      color: new T.Color(2, 1.5, 1.04),
    }),
  );
}
import { createHands, animateHands, gripItem, turnCrank } from "./hands.js";
import { model } from "./models.js";
import { shape, placeItem, surfaceY } from "../data/shapes.js";
import { restHeight } from "../entities/fall.js";
export function setupLights() {
  drawBlood = bloodLayer(scene);
  pool = [];
  flames = [];
  effects = [];
  hand = group(camera);
  grips = createHands(hand);
  scene.add(camera);
  // Three keys the whole scene's shader programs by light and shadow counts.
  // Reserve two shadow casters per type. Dormant maps cost no draw passes.
  const casters = options.quality ? 2 : 0;
  for (let i = -casters; i < 7 + casters; i++) {
    const l =
      i < 3
        ? new T.SpotLight(0xffffff, 0, 8, 0.54, 0.55, 2)
        : new T.PointLight(0xffffff, 0, 3, 2);
    l.castShadow = i < 0 || i >= 7;
    l.shadow.autoUpdate = false;
    l.shadow.mapSize.set(512, 512);
    l.shadow.bias = -0.001;
    l.shadow.normalBias = 0.025;
    l.shadow.camera.near = 0.06;
    scene.add(l);
    if (l.target) scene.add(l.target);
    pool.push(l);
  }
  for (let i = 0; i < 70; i++) {
    let m = part(scene, uvMat, 0, 0, 0, 0.1, 0.01, 0.1, "ball");
    m.layers.set(1);
    m.castShadow = false;
    effects.push(m);
  }
  camera.layers.enable(1);
}
import { spec, beam } from "../core/light.js";
const thread = new T.MeshStandardMaterial({ color: 0xa18149 });
// Run actual draw passes offscreen before play. No inventory or timers are touched.
export async function preloadScene(g) {
  const sprite = flames[0] ?? makeFlame();
  if (!flames.length) {
    sprite.layers.set(1);
    scene.add(sprite);
    flames.push(sprite);
  }
  sprite.visible = true;
  sprite.position
    .copy(camera.position)
    .addScaledVector(camera.getWorldDirection(new T.Vector3()), 0.38);
  sprite.scale.set(0.035, 0.05, 1);
  const { wrist } = grips[0];
  const sample = model({ id: 0 }, wrist);
  gripItem(sample, { id: 0 }, grips[0]);
  // The starting room may only contain instanced shadow casters. Include
  // an ordinary mesh in both the depth and point-light distance passes.
  sample.traverse((obj) => (obj.castShadow = true));
  wrist.position.set(0.19, -0.17, -0.36);
  wrist.visible = true;
  hand.visible = true;
  for (const light of pool)
    if (light.castShadow) {
      light.position.copy(camera.position);
      light.shadow.needsUpdate = true;
      if (light.target) light.target.position.copy(sprite.position);
    }
  try {
    await prepareScene(g);
  } finally {
    sample.removeFromParent();
    clean(sample);
    wrist.visible = false;
    sprite.visible = false;
  }
}
export function visuals(g) {
  let { p, w, t } = g,
    spot = 0,
    point = 0,
    fires = 0,
    uv = [],
    count = 0;
  hand.visible = !p.hidden;
  const sway = (p.vx || 0) * Math.cos(p.yaw) - (p.vz || 0) * Math.sin(p.yaw);
  hand.rotation.z = options.safe ? 0 : -0.021 * sway;
  animateHands(g, grips, camera.aspect);
  for (const flame of flames) flame.visible = false;
  for (const l of pool) {
    l.intensity = 0;
    l.shadow.needsUpdate = false;
  }
  function light(id, x, y, z, held, source) {
    let cone = [4, 5, 11, 13, 99].includes(id);
    const [c, r, v] = spec[id],
      fire = [0, 1, 2, 6].includes(id),
      flick =
        fire && !options.safe
          ? Math.sin(t * 26) * 0.08 + Math.sin(17 * t) * 0.075
          : 0;
    // Each burning match keeps its own visible flame even when all point lights are busy.
    if (fire) {
      if (!flames[fires]) {
        const sprite = makeFlame();
        sprite.layers.set(1);
        scene.add(sprite);
        flames.push(sprite);
      }
      const flame = flames[fires++];
      flame.userData.held = held;
      flame.visible = !held || !p.hidden;
      let height = (id === 0 ? 0.047 : id === 1 ? 0.032 : 0.072) * (1 + flick);
      flame.position.set(x + flick * 0.008, y + height * 0.42, z);
      flame.scale.set(height * 0.72, height, 1);
      flame.material.rotation = flick * 0.73;
    }
    if (cone ? spot++ >= 3 : point++ >= 4) return;
    const available = (l) => !!l.isSpotLight === cone && !l.intensity;
    const shadow = options.quality > 0 && [0, 2, 4].includes(id);
    const l =
      (shadow && pool.find((l) => l.castShadow && available(l))) ||
      pool.find((l) => !l.castShadow && available(l));
    l.shadow.needsUpdate = l.castShadow;
    l.position.set(
      x + flick * 0.018,
      y + (id === 0 ? 0.073 : 0) + flick * 0.01,
      z,
    );
    l.color.setHex(c);
    l.distance = r;
    l.intensity = v * (1 + flick);
    if (cone) {
      l.angle = id === 13 ? 0.97 : id === 11 ? 0.85 : 0.48;
      if (id === 99) l.target.position.set(p.x, 0, p.z);
      else if (held)
        camera.getWorldDirection(l.target.position).add(l.position);
      else {
        const d = beam(source);
        l.target.position.set(x + d.x, y + d.y, z + d.z);
      }
    }
    if (id === 11) uv.push(l);
  }
  if (g.won) light(99, p.x, 10, p.z, false);
  if (g.flash > t) light(13, p.x, camera.position.y, p.z, true);
  for (let [a, o] of nodes)
    if (a.id != null && !w.items.includes(a) && !p.bag.includes(a)) {
      o.removeFromParent();
      clean(o);
      nodes.delete(a);
    }
  // Keep the nearest lights when a trail of burning matches exceeds the GPU budget.
  let visibleItems = w.items;
  if (w.items.filter((a) => a.on && lights.includes(a.id)).length > 2)
    visibleItems = w.items.slice().sort((a, b) => dist(p, a) - dist(p, b));
  for (let list of [p.bag, visibleItems])
    for (let a of list) {
      let held = list === p.bag,
        id = a.id,
        right = a === p.bag[p.slot],
        left = a === p.bag[p.left];
      let o = nodes.get(a);
      if (held && !right && !left) {
        if (o) o.visible = false;
        continue;
      }
      if (!o && !held && !a.on && dist(a, p) > (g.practice ? 14 : 8)) continue;
      const grip = grips[right ? 0 : 1],
        parent = held ? grip.wrist : scene;
      const single = !!(a.singleMatch || (id === 1 && held && a.on));
      if (o && single !== o.userData.single) {
        o.removeFromParent();
        clean(o);
        o = null;
      }
      const prop = single && !a.singleMatch ? { id, singleMatch: true } : a;
      if (!o) {
        o = model(prop, parent);
        o.userData.single = single;
        nodes.set(a, o);
      }
      if (o.parent !== parent) parent.add(o);
      o.visible = held || dist(a, p) < (g.practice ? 14 : 8) || !!a.on;
      if (o.userData.matches)
        o.userData.matches.forEach((head, i) => (head.visible = i < a.q));
      if (id === 0) {
        const lid = o.userData.lid;
        const elapsed = Math.max(0, t - (o.userData.last ?? t));
        lid.rotation.z +=
          ((a.on ? 2.33 : 0) - lid.rotation.z) * (1 - Math.exp(-elapsed * 28));
        o.userData.last = t;
      }
      if (id === 13) {
        const charging =
          g.action?.type === "photo" && p.bag[g.action.slot] === a;
        o.userData.pilot.emissive.setHex(charging ? 0xd84016 : 0);
        o.userData.trigger.position.y = 130 - (held ? grip.press * 2.4 : 0);
      }
      if (o.userData.held !== held) {
        o.userData.held = held;
        o.traverse((obj) => (obj.castShadow = !held));
      }
      const { h } = shape(prop);
      const cap = o.userData.cap;
      if (cap) {
        const task = g.action;
        const turn =
          task?.type === "open" && p.bag[task.slot] === a
            ? Math.min(1, (t - task.begin) / (task.end - task.begin))
            : 0;
        cap.visible = !a.open;
        cap.rotation.y = turn * 6;
        cap.position.y = turn * turn * 17;
      }
      if (id === 8) o.userData.screen.emissive.setHex(a.on ? 0x33557c : 0);
      if (held) {
        delete o.userData.restOffset;
        gripItem(o, prop, grip);
        if (id === 5) {
          const wind = g.action;
          const phase =
            wind?.type === "wind" && p.bag[wind.slot] === a
              ? (t - wind.begin) / (wind.end - wind.begin)
              : 0;
          const turns = Math.max(0, Math.min(1, (phase - 0.04) / 0.92)) * 14;
          o.userData.crank.rotation.z = turns * Math.PI * 2;
          if (phase && !p.bag[right ? p.left : p.slot])
            turnCrank(grips[right ? 1 : 0], o.userData.knob, phase);
        }
        if (single) {
          o.position.set(-grip.side * 0.022, 0.045, 0.009);
          o.rotation.z = grip.side * 0.33;
        }
      } else {
        o.scale.setScalar(1);
        placeItem(o, w, a);
        if (a.attitude && !a.flight) {
          // Irregular silhouettes (handles, caps, etc.) sit on the mesh's
          // lowest point once the approximate rigid body has come to rest.
          if (o.userData.restOffset == null) {
            const bottom = new T.Box3().setFromObject(o, true).min.y;
            o.userData.restOffset = a.y - restHeight(a) - bottom;
          }
          o.position.y += o.userData.restOffset;
        }
      }
      if (a.on && lights.includes(id)) {
        const axis = [4, 5, 11].includes(id);
        const u = o.localToWorld(
          new T.Vector3(
            id === 0 ? -0.008 : 0,
            id === 0 ? 0.037 : id === 8 ? 0 : h * 0.5 + (axis ? 0.022 : 0),
            id === 8 ? 0.022 : 0,
          ),
        );
        if (held && p.hidden) u.set(p.x, p.eyeHeight - 0.19, p.z);
        light(id, u.x, u.y, u.z, held, a);
      }
    }
  for (let [a, o] of nodes)
    if (
      a.id != null &&
      p.bag.includes(a) &&
      a.on &&
      !o.visible &&
      lights.includes(a.id)
    )
      light(a.id, p.x, camera.position.y - 0.28, p.z, true);
  for (let m of effects) m.visible = false;
  function fx(mat, x, y, z, a, b, d, r = 0) {
    let m = effects[count++];
    if (!m) return;
    m.visible = true;
    m.material = mat;
    m.position.set(x, y, z);
    m.scale.set(a, b, d);
    m.rotation.y = r;
  }
  function underUV(a, y) {
    return uv.some((l) => {
      const to = new T.Vector3(a.x, y, a.z).sub(l.position);
      if (to.length() > l.distance || w.walls(l.position, a)) return false;
      const axis = new T.Vector3()
        .subVectors(l.target.position, l.position)
        .normalize();
      return axis.dot(to.normalize()) > Math.cos(l.angle);
    });
  }
  drawBlood(g);
  // Heat, gas, wax and smoke exist solely in the AI perception fields.
  if (p.hasLight)
    for (let [i, row] of Object.entries(w.fields)) {
      let a = w.point(+i),
        d = dist(p, a);
      if (d > 8) continue;
      if (row.uv && d < 2) {
        const at = { x: a.x, z: a.z - 0.29 };
        const y = surfaceY(w, at) + 0.026;
        if (!underUV(at, y)) continue;
        fx(uvMat, a.x, y, a.z - 0.24, 0.19, 0.025, 0.155);
        for (let j = 0; j < 4; j++)
          fx(
            uvMat,
            a.x + (j - 1.5) * 0.05,
            y + 0.001,
            a.z - 0.38 + Math.abs(1.5 - j) * 0.025,
            0.032,
            0.019,
            0.163,
          );
      }
    }
  for (let a of w.marks) {
    if (!nodes.has(a)) {
      let m = part(
        scene,
        label(a.text, a.uv ? "#c98aff" : "#fff5d7"),
        a.x,
        1.28,
        a.z,
        a.text === "×" ? 0.23 : 1.4,
        0.26,
        0.018,
      );
      m.rotation.y = a.yaw || 0;
      m.layers.set(1);
      if (a.uv) {
        m.material.emissiveMap = m.material.map;
        m.material.emissive.setHex(0x916dff);
      } else {
        const canvas = m.material.map.image,
          c = canvas.getContext("2d");
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.strokeStyle = "#fffbe7";
        c.lineWidth = 22;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(65, 12);
        c.lineTo(455, 114);
        c.moveTo(76, 113);
        c.lineTo(446, 14);
        c.stroke();
        m.material.alphaTest = 0.35;
        m.material.side = T.DoubleSide;
      }
      nodes.set(a, m);
    }
    nodes.get(a).visible =
      p.hasLight && (!a.uv || (dist(a, p) < 2 && underUV(a, 1.28)));
  }
  if (!p.hasLight) return;
  for (let j = 1; j < w.thread.length; j++) {
    let a = w.thread[j],
      b = w.thread[j - 1];
    if (!a.start && dist(p, a) < 3)
      fx(
        thread,
        (a.x + b.x) / 2,
        surfaceY(w, a) + 0.036,
        (a.z + b.z) / 2,
        0.027,
        0.018,
        0.39,
        Math.atan2(a.x - b.x, a.z - b.z),
      );
  }
  for (let a of w.traps)
    if (!a.spent && dist(p, a) < 2)
      fx(thread, a.x, w.rise(a, true) + 0.08, a.z, 1.72, 0.02, 0.023);
}
export function capture(g) {
  if (!g.shutter) return;
  g.shutter = false;
  // Expose from the player's line of sight without the first-person model.
  const lit = flames.filter((flame) => flame.visible && flame.userData.held);
  hand.visible = false;
  for (const flame of lit) flame.visible = false;
  render(g.p, g.t, options);
  hand.visible = !g.p.hidden;
  for (const flame of lit) flame.visible = true;
  let c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  let ctx = c.getContext("2d");
  const frame = renderer.domElement;
  const width = Math.min(frame.width, frame.height * 1.6);
  const height = width / 1.6;
  ctx.drawImage(
    frame,
    (frame.width - width) / 2,
    (frame.height - height) / 2,
    width,
    height,
    0,
    0,
    512,
    320,
  );
  if ((g.seed + g.stats.shots * 7) % 10 === 0) {
    ctx.fillStyle = "#080606df";
    ctx.beginPath();
    ctx.ellipse(329, 188, 29, 108, -0.13, 0, 7);
    ctx.fill();
    ctx.fillRect(293, 75, 43, 48);
  }
  g.photos ??= [];
  g.photos.push({
    src: c.toDataURL("image/jpeg", 0.74),
    ready: g.t + 20,
    floor: g.floor,
  });
}
