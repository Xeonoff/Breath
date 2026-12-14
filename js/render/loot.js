import * as T from "three";
import { scene, camera, renderer } from "./view.js";
import { part, group, label, clean, nodes } from "./world.js";
import { dist, options } from "../core/base.js";
import { lights } from "../data/items.js";
let pool = [],
  effects = [],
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
import { model } from "./models.js";
import { shape, surfaceY } from "../data/shapes.js";
import { restHeight } from "../entities/fall.js";
export function setupLights() {
  pool = [];
  effects = [];
  hand = group(camera);
  grips = [1, -1].map((side) => {
    const glove = group(hand),
      fabric = 0x463d33;
    glove.position.set(side * 0.221, -0.216, -0.35);
    glove.rotation.set(-0.48, -side * 0.32, 0.13);
    part(
      glove,
      fabric,
      0.029 * side,
      -0.005,
      0.028,
      0.067,
      0.098,
      0.06,
      "ball",
    );
    part(
      glove,
      0x232424,
      0.057 * side,
      -0.063,
      0.048,
      0.09,
      0.136,
      0.085,
      "tube",
      side * 0.48,
    );
    for (let j = 0; j < 4; j++)
      part(
        glove,
        fabric,
        -0.007 * side,
        0.018 - j * 0.016,
        0.025,
        0.058 - j * 0.004,
        0.018,
        0.024,
        "ball",
        side * 0.06,
      );
    part(
      glove,
      0x605546,
      0.017 * side,
      0.023,
      0.04,
      0.055,
      0.024,
      0.026,
      "ball",
      side * 0.68,
    );
    glove.traverse((obj) => (obj.castShadow = false));
    return glove;
  });
  scene.add(camera);
  for (let i = 0; i < 7; i++) {
    let l =
      i < 3
        ? new T.SpotLight(0xffffff, 0, 8, 0.54, 0.55, 2)
        : new T.PointLight(0xffffff, 0, 3, 2);
    l.shadow.mapSize.set(512, 512);
    l.shadow.bias = -0.001;
    l.shadow.normalBias = 0.025;
    l.shadow.camera.near = 0.06;
    scene.add(l);
    if (l.target) scene.add(l.target);
    let flame = makeFlame();
    scene.add(flame);
    flame.castShadow = false;
    flame.layers.set(1);
    pool.push({ l, flame });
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
const blood = new T.MeshStandardMaterial({ color: 0x4b090c }),
  thread = new T.MeshStandardMaterial({ color: 0xa18149 });
export function visuals(g) {
  let { p, w, t } = g,
    spot = 0,
    point = 3,
    uv = [],
    count = 0;
  hand.visible = !p.hidden;
  const carried = p.bag[p.slot];
  if (hand.userData.carried !== carried) {
    hand.userData.carried = carried;
    hand.userData.lift = t;
  }
  const lift = Math.min(1, (t - (hand.userData.lift ?? t)) / 0.36);
  const sway = (p.vx || 0) * Math.cos(p.yaw) - (p.vz || 0) * Math.sin(p.yaw);
  hand.rotation.z = -0.021 * sway - 0.28 * (1 - lift) ** 2;
  hand.position.y = 0.011 + p.lung * 0.006 - 0.17 * (1 - lift) ** 2;
  hand.position.x = 0.003 * Math.sin(p.distance * 3.77);
  for (let i = 0; i < 2; i++) {
    grips[i].visible =
      i === 0 ? !!p.bag[p.slot] : p.left !== p.slot && !!p.bag[p.left];
    grips[i].position.y = -0.216 + Math.sin(p.distance * 6) * 0.009;
  }
  for (let { l, flame } of pool) {
    l.intensity = 0;
    flame.visible = false;
    l.castShadow = false;
  }
  function light(id, x, y, z, held, source) {
    let cone = [4, 5, 11, 13, 99].includes(id);
    if (cone ? spot >= 3 : point >= 7) return;
    let { l, flame } = pool[cone ? spot++ : point++],
      [c, r, v] = spec[id],
      fire = [0, 1, 2, 6].includes(id),
      flick =
        fire && !options.safe
          ? Math.sin(t * 26) * 0.08 + Math.sin(17 * t) * 0.075
          : 0;
    l.position.set(
      x + flick * 0.018,
      y + (id === 0 ? 0.073 : 0) + flick * 0.01,
      z,
    );
    l.color.setHex(c);
    l.distance = r;
    l.intensity = v * (1 + flick);
    l.castShadow = [0, 2, 4].includes(id) && options.quality > 0;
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
    if (fire) {
      flame.visible = !held || !p.hidden;
      let height = (id === 0 ? 0.047 : 0.072) * (1 + flick);
      flame.position.set(x + flick * 0.008, y + height * 0.42, z);
      flame.scale.set(height * 0.72, height, 1);
      flame.material.rotation = flick * 0.73;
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
  for (let list of [p.bag, w.items])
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
      if (!o) {
        o = model(a, held ? hand : scene);
        nodes.set(a, o);
      }
      if (o.parent !== (held ? hand : scene)) (held ? hand : scene).add(o);
      o.visible = held || dist(a, p) < (g.practice ? 14 : 8) || !!a.on;
      if (id === 0) o.userData.lid.rotation.z = a.on ? 2.33 : 0;
      if (o.userData.held !== held) {
        o.userData.held = held;
        o.traverse((obj) => (obj.castShadow = !held));
      }
      const { w: width, h, d } = shape(a);
      if (id === 8) o.userData.screen.emissive.setHex(a.on ? 0x33557c : 0);
      if (held) {
        const side = right ? 1 : -1;
        delete o.userData.restOffset;
        o.position.copy(grips[right ? 0 : 1].position);
        const torch = [4, 5, 11].includes(id);
        const scale = Math.min(1.13, 0.185 / width, 0.39 / h);
        o.scale.setScalar(scale);
        o.rotation.set(
          torch ? -1.41 : -0.39,
          -side * 0.29,
          torch ? 0 : side * 0.11,
          "YXZ",
        );
        o.translateY(Math.min(0.079, h * 0.26) * scale);
        o.translateZ(-Math.max(0, d * scale * 0.38 - 0.017));
      } else {
        o.scale.setScalar(1);
        o.position.set(a.x, a.y ?? surfaceY(w, a), a.z);
        if (a.attitude) {
          o.quaternion.fromArray(a.attitude);
          if (!a.flight) {
            // Irregular silhouettes (handles, caps, etc.) sit on the mesh's
            // lowest point once the approximate rigid body has come to rest.
            if (o.userData.restOffset == null) {
              const bottom = new T.Box3().setFromObject(o, true).min.y;
              o.userData.restOffset = a.y - restHeight(a) - bottom;
            }
            o.position.y += o.userData.restOffset;
          }
        } else {
          const flat =
            [1, 8, 9, 10, 12, 14, 17, 18, 23, 24, 27, 28, 37].includes(id) ||
            a.spin;
          const yaw = a.exhibit
            ? ((a.x < 10 ? 1 : -1) * Math.PI) / 2
            : a.y
              ? -Math.PI / 2
              : Math.sin(a.x * 47 + a.z * 13) * Math.PI;
          o.rotation.set(flat ? -Math.PI / 2 : 0, yaw, 0, "YXZ");
          o.position.y += (flat ? d : h) * 0.5;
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
  // Heat, gas, wax and smoke exist solely in the AI perception fields.
  if (p.hasLight)
    for (let [i, row] of Object.entries(w.fields)) {
      let a = w.point(+i),
        d = dist(p, a);
      if (d > 8) continue;
      if (row.blood) fx(blood, a.x, 0.024, a.z, 0.49, 0.012, 0.32);
      if (row.uv && d < 2 && underUV({ x: a.x, z: a.z - 0.29 }, 0.026)) {
        fx(uvMat, a.x, 0.026, a.z - 0.24, 0.19, 0.025, 0.155);
        for (let j = 0; j < 4; j++)
          fx(
            uvMat,
            a.x + (j - 1.5) * 0.05,
            0.027,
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
        0.036,
        (a.z + b.z) / 2,
        0.027,
        0.018,
        0.39,
        Math.atan2(a.x - b.x, a.z - b.z),
      );
  }
  for (let a of w.traps)
    if (!a.spent && dist(p, a) < 2)
      fx(thread, a.x, 0.08, a.z, 1.72, 0.02, 0.023);
}
export function capture(g) {
  if (!g.shutter) return;
  g.shutter = false;
  let c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  let ctx = c.getContext("2d");
  ctx.drawImage(renderer.domElement, 0, 0, 512, 320);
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
