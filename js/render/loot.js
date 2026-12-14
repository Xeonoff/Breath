import * as T from "three";
import { scene, camera, renderer } from "./view.js";
import { part, group, label, clean, nodes } from "./world.js";
import { dist, options } from "../core/base.js";
import { lights, lore } from "../data/items.js";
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
function model(a, parent) {
  let id = a.id,
    o = group(parent),
    c =
      [
        0xd25524, 0xb28a51, 0xffe3aa, 0x99ff9e, 0x262525, 0x796c36, 0xb13129,
        0x983819, 0x22232b, 0x919595, 0xd89131, 0x493968,
      ][id] || [0x985746, 0x75806a, 0x393a39, 0x919da1, 0xcc993e][id % 5];
  if (id === 0) {
    part(o, 0x5c3929, 0, 0.067, 0, 0.083, 0.133, 0.047);
    for (let side of [-1, 1])
      part(o, 0x93562a, side * 0.04, 0.066, 0, 0.022, 0.132, 0.047, "tube");
    part(o, 0xbea87d, 0, 0.132, 0, 0.098, 0.01, 0.051);
    part(o, 0x2d2824, 0.026, 0.157, 0, 0.038, 0.046, 0.041, "tube").rotation.x =
      1.57;
    part(o, 0x988977, 0.026, 0.157, 0, 0.019, 0.05, 0.019, "tube").rotation.x =
      1.57;
    part(o, 0x968776, -0.018, 0.159, 0, 0.054, 0.051, 0.045);
    for (let x of [-0.033, -0.018, -0.003])
      for (let y of [0.152, 0.169])
        part(o, 0x151413, x, y, 0.023, 0.009, 0.004, 0.009, "tube").rotation.x =
          1.57;
    part(o, 0x3e3121, -0.018, 0.186, 0, 0.012, 0.016, 0.012, "tube");
    part(
      o,
      0xceb578,
      -0.048,
      0.129,
      0,
      0.018,
      0.053,
      0.018,
      "tube",
    ).rotation.x = 1.57;
    const lid = group(o);
    lid.position.set(-0.048, 0.129, 0);
    part(lid, 0x844f31, 0.047, 0.037, 0, 0.092, 0.07, 0.052);
    part(lid, 0xbf9f67, 0.047, 0.004, 0, 0.093, 0.009, 0.053);
    o.userData.lid = lid;
  } else if (id === 37) {
    let paper = label(
      a.cassette ? "КАССЕТА 09" : "КОМБИНАТ №9",
      "#962c1d",
      "#dbcbab",
    );
    part(o, paper, 0, 0.02, 0, 0.34, 0.23, 0.014).rotation.x = -1.25;
    if (a.cassette)
      for (let x of [-0.08, 0.08])
        part(o, 0x191916, x, 0.065, 0, 0.064, 0.02, 0.064, "tube");
  } else if (
    [
      2, 3, 4, 5, 6, 10, 11, 12, 14, 16, 18, 20, 21, 22, 25, 26, 29, 30, 31, 32,
      34, 35,
    ].includes(id)
  ) {
    let r = id === 20 ? 0.13 : [3, 10, 12, 14, 18].includes(id) ? 0.054 : 0.15,
      h = [22, 25, 30, 31, 32, 34].includes(id) ? 0.15 : 0.29;
    part(
      o,
      id === 20 ? 0x629dab : c,
      0,
      h / 2,
      0,
      r,
      h,
      r,
      id === 25 ? "ball" : "tube",
    );
    part(
      o,
      id === 20 ? 0x3154ac : 0x36332f,
      0,
      h + 0.016,
      0,
      r * 0.68,
      0.036,
      r * 0.68,
      "tube",
    );
    part(o, 0xe9cca0, 0, h * 0.53, 0, r + 0.006, h * 0.27, r + 0.006, "tube");
  } else {
    let w = id === 0 ? 0.09 : id === 27 ? 0.05 : 0.21,
      h = id === 27 ? 0.74 : id === 8 ? 0.32 : 0.16;
    part(o, c, 0, h / 2, 0, w, h, id === 8 ? 0.026 : 0.107);
    part(
      o,
      id === 8 ? 0x59c2ff : 0xdbcbaa,
      0,
      h * 0.81,
      0,
      w * 1.06,
      h * 0.22,
      0.113,
    );
    if (id === 13)
      part(o, 0x232225, 0, 0.08, 0.09, 0.1, 0.08, 0.1, "tube").rotation.x =
        1.57;
  }
  if (id === 27)
    part(o, 0x766958, 0, 0.745, 0.037, 0.052, 0.069, 0.14, "box").rotation.x =
      -0.52;
  if (id === 4 || id === 11 || id === 5) {
    part(o, 0x34383a, 0, 0.297, 0, 0.184, 0.082, 0.184, "tube");
    part(o, 0x839791, 0, 0.344, 0, 0.14, 0.02, 0.14, "tube");
  }
  if (id === 25)
    part(o, 0x6e4a26, 0, 0.176, 0, 0.012, 0.056, 0.012, "tube", -0.34);
  if (id === 20)
    for (let j of [0.045, 0.064, 0.22, 0.24])
      part(o, 0x8cb5b3, 0, j, 0, 0.136, 0.009, 0.136, "tube");
  return o;
}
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
import { spec } from "../core/light.js";
const blood = new T.MeshStandardMaterial({ color: 0x4b090c }),
  thread = new T.MeshBasicMaterial({ color: 0xa18149 }),
  mist = new T.MeshBasicMaterial({
    color: 0x39ff88,
    transparent: true,
    opacity: 0.1,
  });
export function visuals(g) {
  let { p, w, t } = g,
    spot = 0,
    point = 3,
    uv = false,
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
  function light(id, x, y, z, held) {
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
      else l.target.position.set(x, y - 0.25, z - 1);
    }
    if (fire) {
      flame.visible = true;
      flame.visible = !held || !p.hidden;
      let height = (id === 0 ? 0.047 : 0.072) * (1 + flick);
      flame.position.set(x + flick * 0.008, y + height * 0.42, z);
      flame.scale.set(height * 0.72, height, 1);
      flame.material.rotation = flick * 0.73;
    }
    if (id === 11) uv = true;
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
      if (held) {
        o.position.set(
          right ? 0.221 : -0.221,
          -0.216 + Math.sin(p.distance * 6) * 0.009,
          -0.35,
        );
        o.scale.setScalar(0.41);
        o.rotation.set(-0.48, right ? -0.32 : 0.32, 0.13);
      } else {
        o.position.set(a.x, a.y ?? 0.015, a.z);
        o.scale.setScalar(1);
        o.rotation.set(a.spin || 0, 0.24, 0);
      }
      if (a.on && lights.includes(id)) {
        if (held || id === 0) {
          let u = o.localToWorld(
            new T.Vector3(id === 0 ? -0.018 : 0, id === 0 ? 0.193 : 0.37, 0),
          );
          if (held && p.hidden) u.set(p.x, p.eyeHeight - 0.19, p.z);
          light(id, u.x, u.y, u.z, held);
        } else light(id, a.x, (a.y || 0) + 0.36, a.z, false);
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
  for (let [i, row] of Object.entries(w.fields)) {
    let a = w.point(+i),
      d = dist(p, a);
    if (d > 8) continue;
    if (row.blood) fx(blood, a.x, 0.024, a.z, 0.49, 0.012, 0.32);
    if (uv && row.uv && d < 2) {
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
    if (!p.hasLight && (row.wax || row.smoke) && d < p.radius)
      for (let j = 0; j < 4; j++)
        fx(
          mist,
          a.x + Math.sin(t + j) * 0.18,
          0.24 + j * 0.14,
          a.z,
          0.27,
          0.11,
          0.27,
        );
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
    nodes.get(a).visible = a.uv ? uv && dist(a, p) < 2 : p.hasLight;
  }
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
