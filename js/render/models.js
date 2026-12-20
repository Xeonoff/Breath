import * as T from "three";
import { group, material, part } from "./world.js";
import { random } from "../core/base.js";
import { shape } from "../data/shapes.js";

const iron = material(0x86837a, true),
  tin = material(0xbeb8a9, true),
  rubber = 0x292827,
  black = 0x141619,
  brass = material(0xb99052, true),
  cream = 0xe6d9b8,
  red = 0x9e3524,
  green = 0x515e49;
const halfPi = Math.PI / 2;

// Two ink passes, a serial stripe and chipped edges on old paper.
function print(id, text, ink = "#8c241b", paper = "#ddc794") {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d"),
    rng = random(391 + id);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 113, 256, 15);
  ctx.fillRect(12, 21, 30, 6);
  ctx.fillRect(47, 21, 10, 6);
  ctx.font = "bold 14px monospace";
  ctx.fillText("09  /  " + (824 + id), 65, 29);
  ctx.font = "900 48px Arial";
  ctx.textAlign = "center";
  ctx.fillText(text, 128, 80, 237);
  for (let i = 12; i < 244; i += 5) ctx.fillRect(i, 91, 1 + rng() * 3, 12);
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = rng() > 0.45 ? "#49342036" : "#ffeecc38";
    ctx.fillRect(rng() * 256, rng() * 128, 1 + 6 * rng() ** 8, 1 + rng());
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const m = material(cream).clone();
  m.map = map;
  m.color.setHex(0xffffff);
  m.onBeforeCompile = material(cream).onBeforeCompile;
  return m;
}

// Construct in millimetres. The outer group always pivots at the rigid body centre.
export function model(a, parent) {
  const { id } = a,
    root = group(parent),
    body = group(root),
    s = shape(a);
  const W = s.w * 1000,
    H = s.h * 1000,
    D = s.d * 1000,
    R = W / 2;
  function mesh(geo, color, x = 0, y = 0, z = 0, par = body) {
    const obj = new T.Mesh(geo, material(color));
    obj.position.set(x, y, z);
    obj.receiveShadow = obj.castShadow = true;
    par.add(obj);
    return obj;
  }
  function slab(c, x, y, z, w, h, d, r = 0, par = body) {
    if (!r) return part(par, c, x, y, z, w, h, d);
    const b = Math.min(r * 0.38, d * 0.23),
      u = w / 2 - b,
      v = h / 2 - b;
    r = Math.min(r, u, v);
    const path = new T.Shape();
    path.moveTo(-u + r, -v);
    path.lineTo(u - r, -v);
    path.quadraticCurveTo(u, -v, u, -v + r);
    path.lineTo(u, v - r);
    path.quadraticCurveTo(u, v, u - r, v);
    path.lineTo(-u + r, v);
    path.quadraticCurveTo(-u, v, -u, v - r);
    path.lineTo(-u, -v + r);
    path.quadraticCurveTo(-u, -v, -u + r, -v);
    const geo = new T.ExtrudeGeometry(path, {
      depth: d - b * 2,
      curveSegments: 3,
      bevelSegments: 2,
      bevelThickness: b,
      bevelSize: b,
    });
    return mesh(geo, c, x, y, z - d / 2 + b, par);
  }
  const egg = (c, x, y, z, w, h, d) => part(body, c, x, y, z, w, h, d, "ball");
  function tube(c, r, y, h, x = 0, z = 0, facets = 24) {
    return mesh(new T.CylinderGeometry(r, r, h, facets), c, x, y, z);
  }
  function lens(c, r, x, y, z, h = 2, sides) {
    const obj = tube(c, r, y, h, x, z, sides);
    obj.rotation.x = halfPi;
    return obj;
  }
  function ring(c, r, gauge, y, x = 0, z = 0, front = false) {
    const obj = mesh(new T.TorusGeometry(r, gauge, 7, 32), c, x, y, z);
    if (!front) obj.rotation.x = halfPi;
    return obj;
  }
  function shell(c, ...points) {
    return mesh(
      new T.LatheGeometry(
        points.map(([y, r]) => new T.Vector2(r, y)),
        32,
      ),
      c,
    );
  }
  function wire(c, r, ...points) {
    return mesh(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        24,
        r,
        8,
      ),
      c,
    );
  }
  function tag(text, w, h, y, z, ink, paper, x = 0) {
    return mesh(
      new T.PlaneGeometry(w, h),
      print(id, text, ink, paper),
      x,
      y,
      z,
    );
  }
  function wrap(text, r, h, y, ink, paper) {
    const geo = new T.CylinderGeometry(r, r, h, 24, 1, true, -1.2, 2.4);
    mesh(geo, print(id, text, ink, paper), 0, y, 0);
  }
  function ridges(c, r, from, to, n) {
    for (let j = 0; j < n; j++)
      ring(c, r, Math.min(r * 0.05, 1.8), from + ((to - from) * j) / (n - 1));
  }
  function cap(color, r, y, h) {
    const start = body.children.length;
    tube(color, r, y, h, 0, 0, 36);
    for (let j = 0; j < 14; j++) {
      const t = (Math.PI * j) / 7;
      slab(
        color,
        r * Math.sin(t),
        y,
        r * Math.cos(t),
        r * 0.095,
        h * 0.8,
        r * 0.07,
      ).rotation.y = t;
    }
    detachable(start);
  }
  function detachable(start) {
    const pieces = body.children.slice(start);
    const top = group(body);
    top.add(...pieces);
    root.userData.cap = top;
  }
  switch (id) {
    case 0: {
      slab(0x71442d, 0, 27, 0, 48, 54, 23, 6);
      slab(brass, 0, 3, 0, 47, 5, 23, 2);
      slab(brass, 0, 52, 0, 48, 4, 23, 2);
      slab(iron, -7, 65, 0, 26, 24, 18, 3);
      for (let y of [62, 69])
        for (let x of [-15, -8, -1]) lens(black, 2, x, y, 9);
      tube(black, 3, 78, 6, -8);
      lens(rubber, 8, 12, 65, 0, 18, 18);
      lens(tin, 3, 12, 65, 0, 20);
      for (let j = 0; j < 14; j++) {
        const t = (j * Math.PI) / 7;
        slab(
          iron,
          12 + Math.cos(t) * 7.8,
          65 + Math.sin(t) * 7.8,
          0,
          1,
          1.6,
          16,
        ).rotation.z = t;
      }
      for (let x of [-18, 18]) {
        slab(brass, x, 27, 11.6, 0.8, 39, 0.6);
        lens(tin, 1.3, x, 46, 12, 0.8);
      }
      for (let i = 0; i < 3; i++) lens(brass, 3, -23, 50 + i * 3, 0, 21);
      const lid = group(body);
      lid.position.set(-24, 54, 0);
      slab(0x744932, 24, 15, 0, 48, 31, 23, 5, lid);
      slab(brass, 24, 2, 0, 48, 3, 23, 1, lid);
      root.userData.lid = lid;
      lens(brass, 12, 0, 28, 11);
      lens(0x523828, 10, 0, 28, 12);
      for (let x of [-5, 0, 5])
        slab(brass, x, 28, 13, 3, 11, 1).rotation.z = -0.34;
      break;
    }
    case 1:
      if (a.singleMatch) {
        slab(0xd5a968, 0, 20, 0, 2.2, 40, 2.2);
        slab(0x443020, 0, 41, 0, 2.2, 5, 2.2);
        egg(0x702915, 0, 45, 0, 4, 6, 4);
        break;
      }
      slab(0xb9a682, 0, 31, 0, 41, 62, 16, 1);
      slab(cream, 0, 28, 0, 43, 56, 17, 1);
      slab(0x513822, 0, 62, 0, 37, 1, 12);
      for (let side of [-1, 1]) {
        slab(0x6a3f2a, 21.5 * side, 28, 0, 1, 51, 14);
        for (let j = 0; j < 8; j++)
          slab(0x996c49, 22 * side, 7 + j * 6, 0, 0.4, 1, 13).rotation.x = 0.32;
      }
      tag("СПИЧКИ", 40, 32, 32, 8.65);
      root.userData.matches = Array.from({ length: 12 }, (_, j) =>
        egg(
          red,
          ((j % 6) - 2.5) * 5.6,
          63,
          (j < 6 ? -2.6 : 2.6) + 0.6 * Math.sin(j),
          4,
          5,
          4,
        ),
      );
      break;
    case 2:
      shell(
        0xf1dfb8,
        [0, 0],
        [0, R],
        [H - 15, R],
        [H - 7, R - 2],
        [H - 8, R - 6],
        [H - 12, 7],
        [H - 13, 0],
      );
      wire(black, 1.5, [0, H - 15, 0], [0, H - 4, 0], [2, H, 0]);
      for (let j = 0; j < 8; j++) {
        const t = j * 2.4,
          h = 14 + 34 * (0.5 + 0.5 * Math.sin(j * 13));
        egg(cream, R * Math.sin(t), H - 8 - h * 0.45, R * Math.cos(t), 6, h, 6);
      }
      break;
    case 3:
      tube(0x97be8c, 9, 83, 156);
      tube(0x455b43, 10, 8, 16);
      tube(green, 10, 158, 13);
      ring(green, 7, 3, 171, 0, 0, true);
      ridges(0xc9dc97, 9.3, 22, 32, 3);
      break;
    case 4:
    case 11: {
      const tint = id === 4 ? 0x414843 : 0x44395b;
      shell(
        rubber,
        [0, 0],
        [0, R * 0.65],
        [6, R * 0.73],
        [H * 0.63, R * 0.68],
        [H * 0.73, R],
        [H - 2, R],
        [H, R * 0.92],
        [H, R * 0.81],
        [H - 9, R * 0.65],
        [H - 10, 0],
      );
      tube(tint, R * 0.71, H * 0.35, H * 0.47);
      ring(tin, R * 0.6, 1.4, 4);
      tube(iron, R * 0.52, 1, 2);
      for (let j = 0; j < 12; j++) {
        const t = (j * Math.PI) / 6;
        slab(
          black,
          R * 0.46 * Math.cos(t),
          0,
          R * 0.46 * Math.sin(t),
          R * 0.18,
          1.3,
          1.5,
        ).rotation.y = -t;
      }
      wire(
        iron,
        1.5,
        [R * 0.61, 12, 0],
        [R * 0.83, 12, 0],
        [R * 0.82, 52, 0],
        [R * 0.76, 62, 0],
      );
      ridges(black, R * 0.72, H * 0.14, H * 0.41, 8);
      ridges(tint, R, H * 0.77, H * 0.92, 4);
      if (id === 11) {
        ring(0x8768b8, R * 0.97, 1.3, H * 0.755);
        ring(0x8768b8, R * 0.68, 1.3, 10);
        tube(rubber, R * 0.41, 0.4, 2);
      }
      ring(iron, R * 0.91, 1.2, H);
      tube(id === 4 ? 0x9badb4 : 0x8b71b3, R * 0.82, H - 3, 3);
      tube(cream, R * 0.23, H - 1, 2);
      lens(iron, R * 0.33, 0, H * 0.54, R * 0.68, 4);
      lens(id === 4 ? red : rubber, R * 0.25, 0, H * 0.54, R * 0.68 + 3, 4);
      break;
    }
    case 5: {
      slab(0xaca04d, 0, 78, 0, 68, 124, 51, 13);
      slab(rubber, 0, 16, 0, 69, 32, 52, 9);
      tube(rubber, 31, 148, 34);
      tube(tin, 27, 166, 4);
      tube(0xb7d4d8, 22, 168, 2);
      ridges(rubber, 31, 141, 160, 4);
      for (let x of [-21, 21]) {
        tube(iron, 3.2, 0, 2, x);
        slab(black, x, -1, 0, 4, 0.4, 0.7);
        for (let y of [26, 126]) lens(iron, 2.4, x, y, 26);
      }
      for (let j = -2; j <= 2; j++) slab(black, 0, -0.8, 4 * j, 26, 1, 1.8);
      lens(iron, 15, 0, 80, 26, 8);
      const crank = group(body);
      crank.position.y = 80;
      slab(tin, 0, 16, 32, 12, 43, 5, 3, crank);
      const knob = lens(rubber, 6, 0, 32, 39, 13);
      crank.add(knob);
      root.userData.crank = crank;
      root.userData.knob = knob;
      lens(brass, 5, 0, 80, 35);
      tag("ДИНАМО", 44, 18, 49, 26);
      break;
    }
    case 6:
      tube(red, 20, 155, 300);
      tube(black, 21, 60, 118);
      ridges(rubber, 21, 13, 103, 10);
      tube(0x714a38, 20.5, 294, 31);
      ring(tin, 20, 2, 279);
      wrap("ФАКЕЛ", 20.4, 64, 211);
      break;
    case 7:
      slab(red, 0, 69, 0, 97, 138, 42, 10);
      slab(tin, 0, 135, 0, 96, 6, 42, 2);
      tube(iron, 14, 145, 17, 23);
      tube(black, 18, 155, 13, 23);
      tag("БЕНЗИН", 86, 68, 77, 21.1, "#e5d6ad", "#842615");
      slab(tin, 0, 3, 0, 96, 5, 42, 2);
      break;
    case 8:
    case 9:
      slab(iron, 0, H / 2, 0, W, H, D, 8);
      slab(id === 8 ? black : cream, 0, H / 2, 1, W - 2, H - 2, D, 7);
      if (id === 8) {
        const screen = slab(0x19262c, 0, 75, 6.6, 66, 120, 1, 4);
        screen.material = new T.MeshStandardMaterial({
          color: 0x19262c,
          roughness: 0.27,
        });
        root.userData.screen = screen.material;
        slab(iron, 0, 140, 7, 16, 2, 1);
        lens(rubber, 5, 0, 8, 7);
        // Rear lens bezel, glass and flash window face the holder.
        lens(tin, 6.7, -25, 132, -5.8, 1.4);
        lens(black, 5.6, -25, 132, -6.6, 0.8);
        lens(0x263542, 3.2, -25, 132, -7, 0.4);
        lens(cream, 2.4, -13, 132, -5.6, 0.6);
        slab(rubber, 0, 120, -5.6, 70, 0.8, 0.4);
        slab(rubber, 0, 17, -5.6, 70, 0.8, 0.4);
        for (let x of [-36, 36]) slab(tin, x, 96, 0, 2, 18, 4, 1);
        for (let j = 0; j < 4; j++)
          slab(iron, 0, 24 + j * 1.6, -5.7, 23 - j * 3, 0.5, 0.5);
        ring(iron, 4.7, 0.45, 132, -25, -7.2, true);
        lens(0x637b86, 1.1, -26, 133, -7.4, 0.4);
        slab(cream, 0, 2, 6, 11, 1, 1);
      } else {
        for (let j = -1.5; j < 2; j++) lens(green, 1.5, j * 7, 107, 13);
        tag("10 А·ч", 42, 20, 30, 13, "#23272a", "#afa891");
        for (let i of [-1, 1]) slab(black, 14 * i, H, 0, 15, 2, 6);
      }
      break;
    case 10:
      tube(black, 8, 18, 36);
      tube(brass, 8, 43, 14);
      tube(tin, 4, 52, 4);
      wrap("АА", 8.2, 15, 27, "#d4c397", "#27262a");
      break;
    case 12:
      tube(cream, 9, 55, 87);
      tube(0x4d385f, 10, 120, 50);
      slab(0x473158, 0, 111, 12, 5, 48, 3, 1);
      tube(rubber, 9, 6, 12);
      wrap("УФ", 9.2, 18, 71);
      break;
    case 13:
      slab(rubber, 0, 51, -12, 146, 101, 80, 11);
      slab(cream, 0, 96, -10, 146, 67, 81, 10);
      slab(black, 0, 21, 0, 147, 35, 102, 7);
      slab(iron, 0, 18, 52, 115, 7, 1);
      lens(black, 34, 2, 71, 32, 33);
      lens(iron, 29, 2, 71, 48, 4);
      lens(0x18202c, 24, 2, 71, 51, 3);
      ring(black, 19, 2, 71, 2, 53, true);
      lens(red, 11, -52, 65, 32, 8);
      slab(iron, -37, 111, 31, 57, 20, 6, 3);
      slab(cream, -37, 111, 35, 50, 14, 2);
      slab(black, 49, 108, 31, 30, 25, 6, 4);
      lens(0x4c6066, 8, 49, 108, 35);
      // The rear eyepiece is coaxial with the small front finder.
      slab(rubber, 49, 108, -52, 33, 25, 6, 5);
      slab(black, 49, 108, -55, 24, 17, 3, 3);
      slab(0x49606b, 49, 108, -56.6, 17, 11, 1, 2);
      slab(black, 0, 57, -52, 132, 72, 2, 5);
      slab(rubber, 0, 57, -53, 128, 68, 1.5, 4);
      slab(iron, 0, 89, -54, 53, 2, 1);
      for (let x = 33; x <= 54; x += 3) slab(black, x, 54, -54, 1.4, 38, 1);
      lens(black, 5, -52, 112, -51);
      const pilot = lens(red, 3.3, -52, 112, -52);
      pilot.material = new T.MeshStandardMaterial({ color: red });
      root.userData.pilot = pilot.material;
      tube(iron, 9, 128, 3, -49, -10);
      root.userData.trigger = tube(red, 7.5, 130, 4.5, -49, -10);
      slab(iron, 0, 26, -54.4, 109, 1, 1);
      slab(black, -8, 57, -54, 61, 24, 2, 2);
      for (let x of [-60, 60])
        for (let y of [26, 82]) {
          lens(iron, 2, x, y, -54, 1);
          slab(black, x, y, -54.7, 3, 0.6, 0.4).rotation.z = x * 0.01;
        }
      for (let j = 0; j < 3; j++)
        slab(
          [red, brass, green][j],
          -27 + j * 6,
          57,
          -55.2,
          4,
          13,
          1,
        ).rotation.z = 0.3;
      slab(tin, 8, 60, -55.2, 23, 1.3, 1);
      slab(iron, 12, 55, -55.2, 15, 1, 1);
      for (let i = 0; i < 4; i++)
        slab([red, brass, green, iron][i], -53 + i * 6, 39, 30, 6, 14, 2);
      break;
    case 14:
      shell(
        0xece7da,
        [0, 0],
        [0, 9],
        [3, 11],
        [78, 11],
        [84, 9],
        [87, 4],
        [87, 0],
      );
      break;
    case 15:
    case 30:
    case 31: {
      const color = id === 15 ? cream : id === 30 ? 0x967144 : 0x95402e;
      const inner = id === 30 ? R * 0.69 : R * 0.3;
      shell(color, [0, inner], [0, R], [H, R], [H, inner], [0, inner]);
      ridges(color, R, 3, H - 3, id === 31 ? 23 : 6);
      ring(cream, inner, 1.5, H);
      if (id === 15) wrap("БИНТ", R + 2, 37, H * 0.5);
      if (id === 31) {
        for (const y of [1, H - 1]) ring(0x96673f, R, 3, y);
        wire(red, 1, [0, 65, R], [12, 48, R], [22, 31, R * 0.65], [26, 1, 21]);
      }
      break;
    }

    case 16:
    case 20:
    case 29: {
      const bottle = id === 20,
        oil = id === 29,
        neck = H * (oil ? 0.63 : 0.81);
      const c = bottle ? 0x558192 : oil ? 0xb68b38 : 0x68402b;
      shell(
        c,
        [0, 0],
        [0, R * 0.8],
        [6, R],
        [neck * 0.86, R],
        [neck * 0.92, R * 0.94],
        [neck, R * 0.69],
        [neck + 6, R * 0.42],
        [H * 0.91, R * 0.42],
        [H * 0.91, 0],
      );
      if (bottle) {
        ridges(0x77969b, R, 14, 61, 4);
        ridges(0x77969b, R, 147, 168, 3);
        wrap("ВОДА", R + 0.6, 69, 106, "#e1e3cf", "#25466a");
      } else wrap(oil ? "МАСЛО" : "СПИРТ", R + 0.5, neck * 0.49, neck * 0.45);
      if (oil) {
        tube(red, R * 0.76, neck + 10, 20);
        shell(red, [neck + 19, 10], [H, 3], [H, 0]);
      } else {
        ridges(c, R * 0.433, H * 0.89, H * 0.95, 4);
        ring(cream, R * 0.45, 1.5, H * 0.872);
        tube(black, R * 0.37, H * 0.938, 1.5);
        cap(bottle ? 0x254469 : cream, R * 0.5, H * 0.94, H * 0.12);
      }
      break;
    }
    case 17:
      slab(tin, 0, H / 2, 0, W, H, 1.8, 5);
      for (let i of [-1, 1])
        for (let j = 0; j < 5; j++)
          egg(0xeee7d0, i * 14, 12 + j * 20, 1, 18, 14, 14);
      break;
    case 18:
      tube(tin, 8, 79, 120);
      tube(red, 10, 20, 40);
      tube(0xdeb54b, 11, 132, 40);
      wrap("А", 8.4, 34, 81);
      ridges(black, 9, 47, 59, 3);
      break;
    case 19:
      egg(green, 0, 62, -8, 122, 113, 80);
      for (let j of [-1, 1]) {
        const x = j * 49;
        wire(
          rubber,
          5,
          [x, 88, 0],
          [x * 1.52, 110, -32],
          [x * 1.48, 7, -46],
          [x, 25, 0],
        );
        lens(rubber, 27, x, 45, 21, 36);
        lens(iron, 22, x, 45, 40);
        for (let k = -2; k <= 2; k++)
          slab(black, x, 45 + k * 7, 42, 33 - Math.abs(k) * 4, 4, 2);
      }
      lens(black, 16, 0, 39, 34, 22);
      lens(iron, 10, 0, 39, 46, 3);
      break;
    case 21:
      shell(
        iron,
        [0, 0],
        [0, R - 5],
        [5, R],
        [219, R],
        [232, R - 8],
        [250, R - 8],
        [250, 0],
      );
      tube(green, R + 0.9, 116, 180, 0, 0, 32);
      tube(rubber, R + 1, 13, 26);
      ring(black, R, 3, 226);
      tube(black, R * 0.66, 250, 2);
      tube(tin, R, 256, 58);
      ring(iron, R, 2, 281);
      detachable(body.children.length - 2);
      tag("№ 09", 34, 21, 155, R + 1);
      wire(black, 7, [38, 182, 0], [62, 169, 0], [61, 83, 0], [38, 70, 0]);
      break;
    case 22:
    case 26:
    case 32:
    case 34: {
      const c = id === 26 ? 0x362727 : iron;
      shell(
        c,
        [0, 0],
        [0, R * 0.85],
        [H * 0.1, R],
        [H * 0.9, R],
        [H, R * 0.86],
        [H, R * 0.75],
        [H - 3, R * 0.7],
        [H - 3, 0],
      );
      for (const y of [2, H - 2]) ring(tin, R * 0.89, 2, y);
      ring(0x57534c, R * 0.65, 1, H - 2);
      if (id === 22 || id === 26) {
        wrap(
          id === 22 ? "ТУШЁНКА" : "ИМПУЛЬС",
          R + 0.5,
          H * 0.61,
          H * 0.51,
          id === 22 ? "#832011" : "#ecb03e",
          id === 22 ? "#d5bb83" : "#34282a",
        );
        ring(tin, R * 0.2, 2, H, 0, R * 0.24).scale.y = 1.44;
        if (id === 26) egg(black, 0, H - 2, -14, 22, 1, 15);
      } else {
        ridges(tin, R, H * 0.23, H * 0.74, 5);
        if (id === 32)
          wire(
            brass,
            2,
            [-R, H * 0.8, 0],
            [-R, H * 1.26, 0],
            [0, H * 1.4, 0],
            [R, H * 1.26, 0],
            [R, H * 0.8, 0],
          );
        else {
          tube(black, R * 0.99, H, 11);
          for (let i = 0; i < 3; i++) {
            const x = (i - 1) * 23;
            tube(tin, 11, H + 9, x === 0 ? 10 : 7, x, 3, 6);
            tube(black, 5, H + 14, 1, x, 3);
          }
        }
      }
      break;
    }
    case 23:
    case 24: {
      const c = id === 23 ? 0xc89142 : 0x6d3926;
      slab(c, 0, H / 2, 0, W - 3, H - 16, D, 10);
      for (let k of [-1, 1]) {
        const y = H / 2 + k * (H / 2 - 7);
        slab(id === 23 ? c : tin, 0, y, 0, W, 14, D * 0.45, 2);
        for (let j = -7; j <= 7; j++)
          slab(id === 23 ? brass : iron, j * 5, y, D * 0.23, 2, 12, 1);
      }
      tag(
        id === 23 ? "КРЕКЕР" : "ШОКОЛАД",
        W - 9,
        H * 0.51,
        H * 0.51,
        D / 2 + 0.3,
        "#571f12",
        "#d5bd85",
      );
      break;
    }
    case 25:
      shell(
        0xa6361c,
        [5, 0],
        [1, 17],
        [9, 27],
        [24, 38],
        [47, 43],
        [62, 40],
        [72, 31],
        [75, 19],
        [70, 8],
        [66, 0],
      );
      wire(0x55391d, 2, [0, 66, 0], [0, 77, 0], [6, 86, 0]);
      egg(green, 11, 81, 1, 19, 4, 8).rotation.z = 0.34;
      break;
    case 27:
      wire(
        iron,
        12,
        [0, 26, 38],
        [0, 87, 9],
        [0, 165, 0],
        [0, 526, 0],
        [0, 596, 4],
        [0, 611, 37],
        [0, 583, 70],
      );
      tube(0x873927, 13, 306, 354);
      ridges(black, 13, 155, 175, 3);
      for (let side of [-1, 1])
        slab(iron, side * 9, 569, 72, 14, 51, 9, 2).rotation.x = -0.31;
      slab(iron, 0, 21, 40, 36, 49, 9, 2).rotation.x = -0.46;
      break;
    case 28:
      slab(cream, 0, 28, 0, 90, 56, 2, 4);
      slab(black, 0, 44, 1, 90, 9, 1);
      tag("ДОПУСК", 54, 29, 19, 1.3, undefined, undefined, -12);
      slab(brass, 29, 22, 1, 15, 12, 1, 2);
      break;
    case 33:
      slab(0x426369, 0, 53, 0, 76, 53, 55, 7);
      slab(0x975040, 0, 98, 0, 77, 45, 58, 8);
      for (let i of [-1, 1]) {
        slab(black, i * 21, 14, 5, 32, 28, 62, 7);
        lens(cream, 10, i * 17, 102, 28, 6);
        lens(black, 5, i * 17, 102, 32);
        egg(tin, i * 44, 53, 0, 18, 45, 22);
        ring(brass, 10, 2, 56, i * 10, -39, true);
      }
      slab(black, 0, 85, 30, 35, 5, 2);
      tag("09", 41, 29, 52, 28);
      break;
    case 35:
      tube(red, R, 83, 166);
      wrap("ХЛОП", R + 1, 60, 95);
      for (let y of [14, 29, 146, 160]) ring(brass, R, 2, y);
      wire(cream, 1, [0, 0, 0], [2, -12, 0], [13, -16, 3]);
      break;
    case 36:
      slab(green, 0, 198, -22, 306, 385, 141, 56);
      wire(
        0x373a31,
        14,
        [-69, 359, -35],
        [-53, 413, -28],
        [52, 413, -28],
        [69, 359, -35],
      );
      slab(0x686547, 0, 122, 61, 277, 209, 94, 34);
      slab(0x454c38, 0, 291, 54, 299, 139, 92, 32);
      for (let sign of [-1, 1]) {
        const x = sign * 90;
        slab(0x363729, x, 194, 108, 32, 320, 9, 2);
        slab(black, x, 210, 113, 48, 55, 14, 5);
        slab(iron, x, 210, 121, 33, 8, 3);
        wire(0x383c32, 19, [x, 351, -81], [x, 305, -121], [x, 45, -88]);
      }
      tag("П-09", 90, 46, 296, 101);
      break;
    case 37:
      if (a.cassette) {
        slab(black, 0, 33, 0, 103, 66, 14, 3);
        tag("АРХИВ 09", 88, 38, 39, 7.2);
        for (let x of [-22, 22]) {
          lens(black, 10, x, 32, 8);
          lens(tin, 6, x, 32, 9, 1, 7);
          lens(black, 4, x, 32, 10);
        }
        slab(iron, 0, 11, 7, 58, 9, 1);
      } else {
        slab(cream, 0, H / 2, 0, W, H, 2);
        tag("КОМБИНАТ", 155, 55, 221, 1.3);
        for (let i = 0; i < 13; i++)
          slab(
            0x655643,
            -8 + (i % 4) * 4,
            181 - i * 11,
            1.2,
            170 - (i % 4) * 9,
            2,
            0.1,
          );
        slab(red, 52, 37, 1.3, 48, 19, 0.3).rotation.z = 0.1;
      }
      break;
  }
  const bounds = new T.Box3().setFromObject(body, true);
  const size = bounds.getSize(new T.Vector3()),
    center = bounds.getCenter(new T.Vector3());
  body.scale.set(s.w / size.x, s.h / size.y, s.d / size.z);
  body.position.copy(center).multiply(body.scale).negate();
  return root;
}
