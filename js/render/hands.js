import * as T from "three";
import { clamp, random, options } from "../core/base.js";
import { cue } from "../core/gesture.js";
import { shape, facesOut } from "../data/shapes.js";
import { group, material } from "./world.js";

// One atlas for both gloves. UVs follow the cut of each panel, with the
// longitudinal join on the underside. The weave doubles as a relief map.
function textile() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d"),
    rng = random(162);
  function panel(path, color, stitch = true) {
    c.fillStyle = color;
    const p = new Path2D(path);
    c.fill(p);
    c.lineJoin = "round";
    for (const [width, ink, dash] of [
      [11, "#14131198", []],
      [5, "#655e4c", []],
      [2.5, "#d1b993", [8, 6]],
    ]) {
      if (!stitch && dash.length) break;
      c.strokeStyle = ink;
      c.lineWidth = width;
      c.setLineDash(dash);
      c.stroke(p);
    }
    c.setLineDash([]);
  }
  for (let k = 0; k < 4; k++) {
    c.save();
    c.translate((k % 2) * 512, Math.floor(k / 2) * 512);
    c.beginPath();
    c.rect(0, 0, 512, 512);
    c.clip();
    c.fillStyle = k === 3 ? "#484d46" : "#877b60";
    c.fillRect(0, 0, 512, 512);
    if (k === 0) {
      // Thumb gusset, reinforced palm and a bound wrist opening.
      panel("M-12 0H224V98Q226 177 186 220L144 306L120 540H-12Z", "#46443b");
      panel(
        "M110 100L203 128L264 278Q282 337 228 371L131 451Q42 359 110 100Z",
        "#655c49",
      );
      panel("M232 162L348 202L413 385L365 464L305 415Z", "#554e3e");
      for (let j = 0; j < 4; j++) {
        const x = 246 + 43 * j;
        panel(`M${x} 340l31 -8 19 85 -30 11Z`, "#343530", false);
      }
      panel("M-8 -8H530V118L252 139L-8 118Z", "#2b2c29");
      panel("M96 16H302L318 53L307 100H94Q73 43 96 16Z", "#575545");
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i === 0 ? "#ba7637" : "#30332e";
        c.fillRect(240 + i * 10, 33, 6, 49);
      }
    } else if (k < 3) {
      panel("M-10 -4H111L137 136L108 330L157 530H-10Z", "#353633");
      panel("M378 -10H526V522H335L394 333L372 151Z", "#424239");
      panel(
        "M-10 530V367Q103 400 193 355Q241 325 325 367L379 388L526 361V528Z",
        "#48483f",
      );
      panel("M156 -12H347L356 115L296 179H204L150 113Z", "#6a614e");
      for (let j of [182, 202, 304, 323]) {
        panel(
          `M139 ${j} Q245 ${j + 32} 367 ${j} L366 ${j + 9} Q244 ${j + 46} 139 ${j + 8}Z`,
          "#403e36",
          false,
        );
      }
      if (k === 2)
        panel(
          "M31 158Q127 126 186 203L204 279Q170 345 106 348L16 318Z",
          "#514d40",
        );
    } else {
      panel("M145 -6H253L269 520H155Z", "#4d5148");
      panel("M-9 339H530V528H-9Z", "#2c2f2c");
      for (let i = 0; i < 512; i += 5) {
        c.fillStyle = "#93918362";
        c.fillRect(i, 345, 2, 160);
      }
      panel("M-8 360H518V404H-8Z", "#494b40");
    }
    c.restore();
  }
  const pixels = c.getImageData(0, 0, 1024, 1024);
  for (let y = 0, i = 0; y < 1024; y++)
    for (let x = 0; x < 1024; x++, i += 4) {
      const thread = Math.sin((x + y) * 1.57) * Math.cos(y * 0.78);
      const f =
        0.98 +
        thread * 0.28 +
        (rng() - 0.5) * 0.43 +
        0.095 * Math.cos(x * 0.36 + y * 0.23) +
        0.105 * Math.sin((x + y) * 0.64) * Math.cos(y * 0.44);
      for (let n = 0; n < 3; n++) pixels.data[i + n] *= f;
    }
  c.putImageData(pixels, 0, 0);
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  const m = new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.00032,
    roughness: 0.91,
    vertexColors: true,
  });
  m.onBeforeCompile = material(0x292827).onBeforeCompile;
  return m;
}

// Millimetres in wrist space. The torch axis is -Z. Four fingers grip
// underneath the handle, leaving the switch and crank clear for the thumb.
const lamps = {
  4: { pose: "torch", radius: 22, forward: 32 },
  11: { pose: "uv", radius: 15, forward: 25 },
  5: { pose: "dynamo", radius: 28, forward: 27 },
};

function lampPalm(radius) {
  const x = radius + 16;
  return [
    [70, -35, 105, 32, 31],
    [66, -30, 95, 37, 35],
    [61, -26, 86, 37, 34],
    [56, -22, 78, 36, 32],
    [53, -20, 75, 31, 29, 0.56],
    [50, -17, 69, 34, 29],
    [x + 9, -10, 57, 35, 23],
    [x + 5, -6, 45, 36, 20],
    [x + 2, -4, 33, 36, 18],
    [x, -3, 19, 35, 17],
    [x, -2, 4, 34, 16],
    [x, -1, -12, 33, 16],
    [x, 0, -26, 30, 15],
    [x, 1, -35, 24, 12, 0.85],
    [x, 1, -41, 0, 0],
  ];
}
function lampFinger(j, r, box) {
  // Radii follow the barrel, the four tracks are spaced along it.
  const z = [-31, -9, 12, 31][j],
    len = [1, 1.055, 0.99, 0.86][j];
  const sweep = box
    ? [
        [43, -1],
        [40, -13],
        [37, -23],
        [32, -32],
        [23, -36],
        [12, -37],
        [1, -37],
        [-10, -36],
        [-19, -35],
        [-26, -31],
        [-30, -25],
      ]
    : [
        [r + 15, 2],
        [r + 10, -7],
        [r + 7, -r * 0.63],
        [r * 0.84, -r - 4],
        [r * 0.43, -r - 9],
        [0, -r - 10],
        [-r * 0.58, -r - 8],
        [-r - 4, -r * 0.86],
        [-r - 9, -r * 0.42],
        [-r - 10, 0],
        [-r - 9, 6],
      ];
  return sweep.map(([x, y], i) => {
    const curl = Math.max(0, i - 5) / 5;
    return [x, y + 9 + curl * ((len - 1) * 45 + (box ? 0 : 22 - r)), z];
  });
}
function lampThumb(r, box) {
  if (box)
    return [
      [47, 7, 49],
      [42, 23, 37],
      [33, 40, 25],
      [20, 52, 16],
      [6, 55, 8],
      [-8, 55, 2],
      [-20, 53, -5],
      [-25, 49, -10],
      [-27, 46, -12],
    ];
  return [
    [r + 17, 10, 49],
    [r + 10, 22, 38],
    [r + 4, r + 12, 27],
    [r - 6, r + 21, 15],
    [r * 0.3, r + 25, 3],
    [0, r + 26, -9],
    [-4, r + 25, -20],
    [-5, r + 23, -28],
    [-5, r + 21, -32],
  ];
}

// The same cross sections are used for each pose, so the folds, reinforced
// fingertips and stitching follow the knuckles during GPU interpolation.
function glovePose(pose) {
  const vertices = [],
    indices = [],
    uv = [],
    colors = [];
  function loft(tile, rows, axis, segments = 18) {
    const points = rows.map(([x, y, z]) => new T.Vector3(x, y, z));
    const guide = new T.Vector3(...axis);
    for (let i = 0; i < rows.length; i++) {
      const tangent = points[Math.min(i + 1, rows.length - 1)]
        .clone()
        .sub(points[Math.max(0, i - 1)])
        .normalize();
      const v = new T.Vector3().crossVectors(tangent, guide).normalize();
      const u = new T.Vector3().crossVectors(v, tangent);
      const [, , , h, w = h, shade = 1] = rows[i],
        t = i / (rows.length - 1);
      for (let j = 0; j <= segments; j++) {
        const a = j / segments,
          theta = (a - 0.5) * Math.PI * 2;
        const pleat = tile === 3 ? 0.065 : 0.024;
        const fold =
          1 +
          pleat * (Math.sin(5 * theta + 15 * t) + Math.cos(8 * theta - 8 * t));
        const vert = points[i]
          .clone()
          .addScaledVector(u, h * fold * Math.cos(theta))
          .addScaledVector(v, w * fold * Math.sin(theta));
        const n = vertices.length / 3;
        vertices.push(...vert.toArray());
        uv.push(
          ((tile % 2) + 0.006 + 0.988 * a) / 2,
          1 - (Math.floor(tile / 2) + 0.006 + 0.988 * t) / 2,
        );
        const ao =
          shade * (0.94 + 0.06 * Math.cos(theta)) * (1 + (fold - 1) * 1.8);
        colors.push(ao, ao, ao);
        if (i && j)
          indices.push(
            n - segments - 2,
            n - segments - 1,
            n - 1,
            n - 1,
            n - segments - 1,
            n,
          );
      }
    }
  }
  const wide = pose === "wide",
    open = pose === "open",
    lamp = Object.values(lamps).find((l) => l.pose === pose),
    box = pose === "dynamo",
    press = pose === "press";
  const x = wide ? 18 : 0,
    z = wide ? 24 : 0;
  // The sleeve's last folds compress against the elastic wrist.
  loft(
    3,
    [
      [223, -190, 342, 69, 64],
      [135, -86, 212, 59, 57],
      [113, -71, 175, 60, 55],
      [105, -66, 164, 50, 53, 0.62],
      [99, -60, 157, 58, 54],
      [95, -55, 145, 55, 49],
      [90, -51, 137, 47, 45, 0.62],
      [87, -48, 131, 54, 49],
      [84, -46, 124, 54, 48],
      [80, -43, 118, 44, 43, 0.5],
      [78, -41, 114, 45, 43],
      [73, -37, 105, 42, 38],
      [69, -34, 99, 42, 37],
      [68, -33, 97, 35, 32, 0.6],
      [65, -30, 92, 34, 32],
    ],
    [0, 1, 0],
    32,
  );
  loft(
    0,
    lamp
      ? lampPalm(lamp.radius)
      : [
          [70, -35, 105, 32, 31],
          [66, -30, 95, 37, 35],
          [61, -26, 86, 37, 34],
          [56, -22, 78, 36, 32],
          [53, -20, 75, 31, 29, 0.56],
          [50, -17, 69, 34, 29],
          [46 + x * 0.4, -12, 56 + z * 0.3, 37, 29],
          [42 + x * 0.7, -8, 43 + z * 0.6, 41, 27],
          [39 + x, -4, 30 + z * 0.7, 44, 24],
          [37 + x, -3, 15 + z * 0.6, 44, 21],
          [36 + x, -3, 4 + z * 0.4, 43, 19],
          [35 + x, -4, -7, 42, 17],
          [34 + x, -4, -14, 36, 12, 0.75],
          [34 + x, -4, -18, 20, 5, 0.55],
          [34 + x, -4, -19, 0, 0],
        ],
    [0, 1, 0],
    32,
  );
  for (let j = 0; j < 4; j++) {
    const y = [28, 6, -15, -34][j],
      r = [10.9, 11.3, 10.4, 9][j],
      len = [1.055, 1.13, 1.055, 0.89][j];
    const spread = (1.5 - j) * 6,
      k = press && !j ? 1 : 0;
    const path = open
      ? [
          [38, y, 7],
          [37, y, -8],
          [35, y, -20],
          [32, y + spread * 0.45, -40 * len],
          [30, y + spread * 0.6, -48 * len],
          [27, y + spread * 0.72, -56 * len],
          [23, y + spread * 0.77, -64 * len],
          [18, y + spread * 0.85, -73 * len],
          [14, y + spread, -80 * len],
          [10, y + spread, -86 * len],
          [8, y + spread, -89 * len],
        ]
      : lamp
        ? lampFinger(j, lamp.radius, box)
        : [
            [36 + x, y, 10],
            [36 + x, y, -2],
            [34 + x, y, -11 - z * 0.4],
            [26 + x, y, -19 - z * 0.75],
            [18 + x, y, -23 - z],
            [8 + x, y, -24 - z],
            [x - 3 * len, y - 1, -24 - z],
            [x - 16 * len, y - 2, -21 - z],
            [x - 24 * len, y - 3, -15 - z + k * 4],
            [x - 27 * len, y - 4, -9 - z + k * 5],
            [x - 28 * len, y - 4, -6 - z + k * 5],
          ];
    if (pose === "pinch") {
      for (let i = 5; i < path.length; i++) {
        const curl = (i - 4) / 6;
        path[i][0] += (j === 0 ? 6 : 19) * curl;
        path[i][2] += (j === 0 ? 11 : 17) * curl;
      }
    }
    const widths = [1.04, 1.1, 1, 0.92, 1.01, 0.92, 0.89, 0.97, 0.85, 0.61, 0];
    loft(
      1,
      path.map((p, i) => [
        ...p,
        r * widths[i] * (lamp && i < 2 ? 0.845 : 0.92),
        r * widths[i] * 1.05,
        [0.6, 1, 1, 0.75, 1, 1, 0.8, 1, 1, 1, 1][i],
      ]),
      lamp ? [0, 0, 1] : [0, 1, 0],
    );
  }
  // Opposed thumb. The proximal joint stays under the reinforced gusset.
  const k = press ? 1 : 0;
  const thumb = open
    ? [
        [40, 3, 58],
        [27, 11, 45],
        [14, 20, 37],
        [2, 31, 26],
        [-7, 41, 14],
        [-13, 49, 1],
        [-19, 55, -12],
        [-22, 57, -19],
        [-24, 58, -23],
      ]
    : lamp
      ? lampThumb(lamp.radius, box)
      : [
          [46 + x, 3, 54 + z * 0.5],
          [34 + x, 10, 46 + z * 0.6],
          [23 + x, 15, 37 + z * 0.8],
          [14 + x, 18 + k * 2, 30 + z],
          [4 + x, 20 + k * 6, 26 + z],
          [-7 + x, 23 + k * 10, 24 + z],
          [-16 + x, 26 + k * 13, 22 + z - k * 6],
          [-21 + x, 27 + k * 14, 20 + z - k * 7],
          [-24 + x, 27 + k * 14, 19 + z - k * 7],
        ];
  // A separate additive flex for top switches. Only the thumb pad moves.
  if (pose === "switch")
    for (let j = 4; j < thumb.length; j++)
      thumb[j][1] -= Math.min(3, (j - 3) * 0.85);
  if (pose === "pinch")
    for (let j = 4; j < thumb.length; j++) thumb[j][2] -= (j - 3) * 1.3;
  loft(
    2,
    thumb.map((p, i) => [
      ...p,
      [21, 22, 19, 16, 14, 14, 13, 9, 0][i],
      [20, 21, 18, 16, 14, 13, 12, 8, 0][i],
      [0.65, 0.85, 1, 0.99, 0.75, 1, 1, 1, 1][i],
    ]),
    [0, 1, 0],
    24,
  );
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export function createHands(parent) {
  const geo = glovePose("grip"),
    cloth = textile();
  geo.morphTargetsRelative = true;
  const names = [
    "wide",
    "open",
    "torch",
    "press",
    "pinch",
    "uv",
    "dynamo",
    "switch",
  ];
  const poses = names.map(glovePose);
  for (const name of ["position", "normal"]) {
    const base = geo.attributes[name].array;
    geo.morphAttributes[name] = poses.map((other, i) => {
      const attr = other.attributes[name];
      attr.name = names[i];
      for (let i = 0; i < base.length; i++) attr.array[i] -= base[i];
      return attr;
    });
  }
  return [1, -1].map((side) => {
    const wrist = group(parent),
      glove = new T.Mesh(geo, cloth);
    glove.name = side === 1 ? "Right glove" : "Left glove";
    glove.scale.set(0.001 * side, 0.001, 0.001);
    wrist.add(glove);
    return {
      side,
      wrist,
      glove,
      draw: 0,
      reach: 0,
      aim: 0,
      drink: 0,
      twist: 0,
      press: 0,
      open: 0,
      pinch: 0,
      support: 0,
      contact: new T.Vector3(),
    };
  });
}
function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
const socket = new T.Object3D();
// Track the real handle after the item and both wrists have been posed.
export function turnCrank(free, knob, phase) {
  const { wrist, glove, side, contact } = free;
  const amount = ease(phase * 24) * ease((1 - phase) * 24);
  if (!amount) return;
  knob.getWorldPosition(contact);
  wrist.parent.worldToLocal(contact);
  contact.x += side * 0.025;
  contact.y -= 0.019;
  contact.z += 0.006;
  wrist.visible = true;
  wrist.position.set(side * 0.205, -0.36, -0.31).lerp(contact, amount);
  wrist.rotation.set(0.16 * amount, 0.58 * side * amount, -0.22 * side, "YXZ");
  glove.morphTargetInfluences.fill(0);
  glove.morphTargetInfluences[glove.morphTargetDictionary.pinch] = amount;
}
export function animateHands(g, hands, aspect) {
  const { p, t, action } = g;
  for (const h of hands) {
    const { wrist, glove, side } = h,
      left = side < 0;
    const a = left && p.left === p.slot ? null : p.bag[left ? p.left : p.slot];
    const dt = clamp(t - (h.last ?? t), 0, 0.12);
    h.last = t;
    const event = cue(g, left),
      age = event ? (t - event.start) * event.speed : 1;
    const kind = event?.type;
    const pulse = (rise, fall) =>
      ease(age / rise) * (1 - ease((age - rise) / fall));
    const own =
      action && (action.type === "pry" ? !left : a && p.bag[action.slot] === a);
    const task = own ? action.type : "",
      time = own ? t - (action.begin ?? t) : 0;
    const reach = kind === "reach" || kind === "place";
    const release = kind === "throw" || kind === "place";
    const strike = kind === "flick" ? pulse(0.11, 0.29) : 0;
    const recoil = kind === "shutter" ? pulse(0.055, 0.21) : 0;
    const pushing = kind === "press" ? pulse(0.13, 0.25) : 0;
    const mark = kind === "mark" ? pulse(0.22, 0.38) : 0;
    const work = ["open", "wind", "pry"].includes(task);
    const rhythm = work ? Math.sin(time * (task === "wind" ? 11 : 6.5)) : 0;
    const follow = (key, target, speed = 17) =>
      (h[key] += (target - h[key]) * (1 - Math.exp(-dt * speed)));
    const extending = reach
      ? pulse(0.21, 0.33)
      : release
        ? pulse(0.09, 0.38)
        : 0;
    const reachingEmpty = !a && (release || reach);
    if (a !== h.item) {
      if (a) h.draw = 0;
      h.item = a;
    }
    const lift = follow("draw", a ? 1 : 0, 12);
    // The free hand follows the actual cap or camera body in the other wrist's space.
    const tool = p.bag[p.slot];
    const assist =
      left &&
      !a &&
      tool &&
      action &&
      action.slot === p.slot &&
      (action.type === "photo" ||
        (action.type === "open" && [16, 20, 21, 22, 26].includes(tool.id)));
    if (assist) {
      gripItem(socket, tool, hands[0]);
      const progress = clamp((t - action.begin) / (action.end - action.begin));
      const camera = tool.id === 13;
      if (camera) h.contact.set(-0.074, -0.028, 0.01);
      else {
        h.contact
          .set(0, shape(tool).h * 0.42 + 0.014 * progress, 0)
          .multiply(socket.scale)
          .applyQuaternion(socket.quaternion)
          .add(socket.position);
      }
      h.contact
        .applyQuaternion(hands[0].wrist.quaternion)
        .add(hands[0].wrist.position);
      h.roll = camera ? 0.1 : Math.sin(progress * 8) * 0.31;
    }
    const support = follow("support", assist ? 1 : 0, assist ? 19 : 12);
    const extension = follow(
      "reach",
      extending + mark + (task === "pry" ? 0.62 : 0),
      25,
    );
    const aim = follow("aim", task === "photo" ? 1 : 0, 9);
    const drink = follow(
      "drink",
      task === "eat" ? ease((action.end - t) / 0.52) : 0,
      10,
    );
    const twist = follow("twist", work ? 0.6 + 0.4 * rhythm : 0);
    const press = follow(
      "press",
      pushing +
        strike +
        recoil +
        (task === "photo" ? ease(time * 1.6) : 0) +
        twist * 0.6,
      26,
    );
    const open = follow(
      "open",
      reachingEmpty ? 1 - ease((age - 0.16) / 0.27) : 0,
      23,
    );
    wrist.visible = !!a || extension > 0.018 || support > 0.018;
    if (!wrist.visible) continue;
    const id = a?.id,
      lamp = lamps[id];
    const wide = a ? clamp((shape(a).w - 0.046) / 0.048) : 0;
    // Never blend the vertical thumb press into a transverse grip.
    const weights = glove.morphTargetInfluences,
      poses = glove.morphTargetDictionary;
    weights.fill(0);
    if (lamp) {
      weights[poses[lamp.pose]] = 1;
      if (id !== 5) weights[poses.switch] = clamp(press);
    } else {
      weights[poses.wide] = wide * (1 - open);
      weights[poses.open] = open;
      weights[poses.press] = press * (1 - open);
      weights[poses.pinch] =
        follow(
          "pinch",
          a && ((id === 1 && a.on) || shape(a).w < 0.025) ? 1 : 0,
          25,
        ) *
        (1 - open);
    }
    const hide = a ? 1 - lift : 1 - ease(extension * 2.7);
    const walk = options.safe ? 0 : Math.sin(p.distance * 6 + side * 0.4);
    const breath = p.lung * 0.006 + 0.002 * Math.sin(t * 1.94);
    const sip = drink * (id === 15 || id === 18 ? 0.45 : 1);
    const bottle = [16, 20, 21, 26].includes(id);
    const tilt = bottle ? 1.49 + 0.045 * Math.sin(time * 5.3) : 0.74;
    const anchor = Math.min(0.205, 0.132 * aspect);
    wrist.position.set(
      side *
        (anchor -
          0.105 * extension -
          0.119 * aim -
          0.153 * sip -
          0.022 * twist -
          0.013 * pushing +
          0.021 * strike +
          0.004 * walk),
      -0.173 +
        breath +
        0.006 * walk -
        0.196 * hide +
        0.082 * extension +
        0.055 * aim +
        (bottle ? 0.041 : 0.096) * sip +
        0.029 * twist +
        0.026 * pushing +
        0.034 * strike +
        0.012 * recoil,
      -0.366 -
        0.127 * extension -
        0.029 * aim +
        0.132 * sip +
        0.013 * twist +
        0.018 * recoil -
        0.019 * strike,
    );
    wrist.rotation.set(
      -0.32 * hide +
        0.13 * extension +
        0.18 * twist +
        0.12 * pushing +
        0.21 * strike +
        0.15 * recoil +
        tilt * sip,
      side * (0.17 * extension + 0.11 * twist - 0.14 * strike),
      side *
        (-0.27 * hide +
          0.13 * extension +
          0.28 * twist +
          0.11 * pushing -
          0.27 * strike +
          0.28 * mark * Math.sin(age * 12) +
          0.14 * sip),
      "YXZ",
    );
    if (lamp) {
      wrist.rotation.y += side * 0.2;
      wrist.rotation.x += 0.035;
      wrist.rotation.z += side * 0.24;
    }
    if (support > 0.001 && !a) {
      wrist.position.lerp(h.contact, support);
      wrist.rotation.x += 0.54 * support;
      wrist.rotation.y -= 0.53 * support;
      wrist.rotation.z += (h.roll ?? 0) * support;
      weights[poses.open] += support * (1 - support) * 1.8;
    }
  }
}

// The item and glove share one wrist transform, including all movement and recoil.
export function gripItem(o, a, h) {
  const { id } = a,
    { side } = h,
    { w, d, h: height } = shape(a);
  const photo = id === 13;
  if (lamps[id]) {
    o.scale.setScalar(1);
    o.position.set(0, 0.009, -lamps[id].forward * 0.001);
    o.rotation.set(-Math.PI / 2, 0, 0, "YXZ");
    if (id === 5) o.rotateY((-side * Math.PI) / 2);
    return;
  }
  const scale = Math.min(1.05, 0.157 / w, 0.36 / height);
  o.scale.setScalar(scale);
  o.rotation.set(
    photo ? 0 : -0.19,
    photo ? 0 : -0.2 * side,
    photo ? 0 : 0.08 * side,
    "YXZ",
  );
  o.position.set(
    side * (photo ? -0.031 : Math.min(0, 0.026 - w * scale * 0.5)),
    photo ? 0.018 : 0,
    photo ? -0.006 : 0,
  );
  o.translateY(photo ? 0 : Math.min(0.075, height * 0.19) * scale);
  if (!photo) o.translateZ(-Math.max(0, d * scale * 0.38 - 0.024));
  if (facesOut(a)) o.rotateY(Math.PI);
}
