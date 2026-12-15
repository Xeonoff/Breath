import * as T from "three";
import { files } from "../data/files.js";
import { catalog } from "../data/items.js";
import { random } from "../core/base.js";

const ink = 0x1c2423,
  steel = 0x525957,
  brass = 0xd99538,
  cement = 0x776f61,
  oxide = 0x963923,
  enamel = 0x326258,
  paper = 0xdfcfa7;
const num = (n) => String(n).padStart(2, "0");
function printFile(type) {
  const c = document.createElement("canvas");
  c.width = 384;
  c.height = 512;
  const a = c.getContext("2d"),
    r = random(type + 72);
  a.fillStyle = "#d9cdaf";
  a.fillRect(0, 0, 384, 512);
  a.fillStyle = "#342820";
  a.font = "bold 19px monospace";
  a.fillText("КОМБИНАТ №9    /    АРХИВ", 22, 43);
  a.fillRect(22, 54, 340, 4);
  a.fillStyle = "#902e18";
  a.font = "900 94px Arial";
  a.fillText(num(type + 1), 18, 147);
  a.font = "bold 33px monospace";
  a.fillText(files[type][0].toUpperCase(), 145, 137, 205);
  a.fillStyle = "#322e25";
  a.fillRect(22, 171, 340, 104);
  a.strokeStyle = "#e5d9b9";
  a.lineWidth = 2;
  a.beginPath();
  for (let j = 0; j < 325; j++)
    a.lineTo(
      29 + j,
      223 + (r() - 0.5) * Math.sin(j * 0.013 * (type + 1)) ** 2 * 84,
    );
  a.stroke();
  for (let j = 0; j < 9; j++)
    for (let x = 25; x < 333; x += 6) {
      if (r() > 0.18) a.fillRect(x, 296 + j * 19, 5, 4 + r() * 5);
    }
  a.translate(284, 417);
  a.rotate(-0.3);
  a.strokeStyle = a.fillStyle = "#942d1c";
  a.lineWidth = 6;
  a.strokeRect(-78, -30, 153, 60);
  a.font = "bold 28px monospace";
  a.fillText("КОНТАКТ", -60, 10);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({ map });
  material.userData.paper = true;
  return material;
}
export function construct(g, scene, block, part, label) {
  const w = g.w;
  w.fixtures = [];
  function lamp(x, z, warm = false) {
    const light = new T.PointLight(
      warm ? 0xffaf62 : 0xb2dcd3,
      0,
      warm ? 6.3 : 8,
      2,
    );
    light.position.set(x, 2.46, z);
    scene.add(light);
    const bulb = new T.MeshStandardMaterial({
      color: paper,
      emissive: warm ? 0xffb254 : 0xc9fff2,
      emissiveIntensity: 0,
    });
    w.fixtures.push({ light, bulb, watts: warm ? 17 : 25 });
    block(ink, x, 2.98, z, 0.064, 0.61, 0.064);
    part(scene, steel, x, 2.71, z, 0.54, 0.1, 0.54, "tube");
    part(scene, ink, x, 2.64, z, 0.71, 0.045, 0.71, "tube");
    part(scene, bulb, x, 2.57, z, 0.26, 0.15, 0.26, "ball");
  }
  for (let x of [6.5, 13.5]) {
    for (let z of [5.1, 11.4]) lamp(x, z);
    for (let z of [4.3, 9.5, 14.65]) block(steel, x, 3.08, z, 6.96, 0.22, 0.19);
  }
  lamp(10, 14.32, true);
  lamp(10, 4.45, true);
  lamp(16.3, 9.95, true);
  lamp(4.1, 10, true);
  // Overhead return pipes and paired flanges.
  for (let x of [4, 4.38, 9.75, 10.12, 15.63, 16]) {
    const pipe = part(
      scene,
      x % 1 ? oxide : steel,
      x,
      2.88,
      10,
      0.21,
      13.92,
      0.21,
      "tube",
    );
    pipe.rotation.x = Math.PI / 2;
    for (let z = 4; z <= 16; z += 2.5) {
      block(steel, x, 3.12, z, 0.051, 0.34, 0.044);
      part(scene, ink, x, 2.88, z, 0.28, 0.08, 0.28, "tube").rotation.x =
        Math.PI / 2;
    }
  }
  for (let x of [4, 16]) {
    block(cement, x, 1.63, 10, 0.7, 3.26, 0.7);
    block(enamel, x, 0.65, 10, 0.72, 1.3, 0.72);
    for (let i = 0; i < 3; i++)
      block(i === 1 ? ink : brass, x, 1.15 + i * 0.085, 10, 0.74, 0.085, 0.74);
    block(steel, x, 0.12, 10, 0.82, 0.24, 0.82);
  }
  // The north wall has ten clips. Only first-hand encounters get a printed file.
  block(ink, 10, 1.52, 3.055, 10.7, 1.63, 0.1);
  block(0x584738, 10, 1.52, 3.115, 10.55, 1.5, 0.026);
  block(
    label("БЮРО НАБЛЮДЕНИЙ", "#ffca72", "#172421"),
    10,
    2.64,
    3.04,
    3.8,
    0.6,
    0.09,
  );
  for (let i = 0; i < 10; i++) {
    const x = 5.5 + i;
    block(ink, x, 1.49, 3.139, 0.83, 1.08, 0.024);
    if (g.seen[i] != null)
      block(printFile(i), x, 1.49, 3.158, 0.74, 0.99, 0.016);
    else
      block(
        label(num(i + 1), "#8b8e81", "#1d2526"),
        x,
        1.46,
        3.158,
        0.51,
        0.22,
        0.016,
      );
    block(steel, x, 2, 3.18, 0.23, 0.1, 0.045);
    block(brass, x, 2.02, 3.205, 0.09, 0.042, 0.02);
    block(i % 2 ? steel : ink, x, 0.47, 3.09, 0.86, 0.4, 0.16);
  }
  for (const [x, z, start, count, title] of w.benches) {
    const side = x < 10 ? 1 : -1;
    block(ink, x, 0.865, z, 1.2, 0.13, 4.38);
    block(0x735139, x, 0.921, z, 1.18, 0.042, 4.34);
    block(steel, x, 0.21, z, 1.1, 0.06, 4.16);
    for (let s of [-1, 1]) {
      for (let d of [-2, 0, 2])
        block(steel, x + s * 0.505, 0.445, z + d, 0.075, 0.89, 0.08);
      block(brass, x + s * 0.6, 0.884, z, 0.018, 0.036, 4.36);
      block(ink, x + s * 0.592, 0.802, z, 0.028, 0.124, 4.35);
    }
    for (let j = 0; j < 4; j++) {
      block(
        j % 2 ? enamel : steel,
        x,
        0.44,
        z - 1.52 + j * 1.02,
        0.95,
        0.39,
        0.94,
      );
      const u = x + side * 0.49,
        zz = z - 1.52 + j * 1.02;
      block(ink, u, 0.44, zz, 0.034, 0.36, 0.91);
      block(enamel, u + 0.019 * side, 0.44, zz, 0.028, 0.324, 0.87);
      block(ink, u + 0.04 * side, 0.492, zz, 0.025, 0.089, 0.34);
      block(steel, u + 0.065 * side, 0.507, zz, 0.043, 0.027, 0.297);
      for (const k of [-1, 1])
        block(
          steel,
          u + 0.048 * side,
          0.493,
          zz + k * 0.139,
          0.064,
          0.043,
          0.029,
        );
      block(paper, u + 0.043 * side, 0.362, zz + 0.277, 0.016, 0.052, 0.133);
    }
    block(
      label(title, "#ffda88", "#192220"),
      x,
      0.766,
      z + 2.207,
      1.14,
      0.26,
      0.04,
    );
    for (let j = 0; j < count; j++) {
      const id = start + j,
        zz = z + 1.89 - j * 0.42;
      block(0x252e2b, x, 0.947, zz, 0.81, 0.012, 0.385);
      const owned = g.samples.includes(id);
      block(
        label(
          owned ? catalog[id].name : "— " + num(id + 1) + " —",
          owned ? "#e7d3ac" : "#94937e",
          "#151919",
        ),
        x + side * 0.612,
        0.804,
        zz,
        0.393,
        0.109,
        0.014,
        (side * Math.PI) / 2,
      );
      if (owned) block(brass, x + side * 0.49, 0.95, zz, 0.052, 0.013, 0.26);
    }
  }
  // Power desk, physical journal and a bakelite switch.
  block(enamel, 10, 0.457, 14.4, 2.24, 0.91, 0.85);
  block(steel, 10, 0.91, 14.4, 2.34, 0.08, 0.9);
  block(
    label("ПОЛИГОН  /  −01", "#f5bc65"),
    10,
    0.59,
    14.836,
    1.84,
    0.43,
    0.025,
  );
  for (let i = 0; i < 8; i++)
    block(ink, 9.995, 0.11 + i * 0.028, 14.842, 1.92, 0.013, 0.017);
  block(ink, 10, 1.126, 14.44, 0.45, 0.36, 0.36);
  block(oxide, 10, 1.115, 14.649, 0.165, 0.215, 0.08);
  block(brass, 10, 1.135, 14.705, 0.218, 0.055, 0.065);
  for (let k = 0; k < 3; k++)
    block(
      k === 1 ? paper : 0x53281b,
      10.81,
      0.963 + k * 0.022,
      14.5,
      0.42,
      0.022,
      0.53,
    );
  block(
    label("ЖУРНАЛ", "#d7cbab", "#51291a"),
    10.81,
    1.134,
    14.25,
    0.52,
    0.18,
    0.04,
  );
  for (const s of [-1, 1]) {
    block(ink, 10.81 + s * 0.184, 1.02, 14.234, 0.021, 0.162, 0.024);
    block(steel, 10.81 + s * 0.184, 0.96, 14.234, 0.067, 0.012, 0.097);
  }
  // Cable spool.
  for (let y of [0.97, 1.13])
    part(scene, steel, 9.26, y, 14.43, 0.51, 0.025, 0.51, "tube");
  part(scene, ink, 9.26, 1.05, 14.43, 0.44, 0.15, 0.44, "tube");
  part(scene, brass, 9.26, 1.15, 14.43, 0.115, 0.059, 0.115, "tube");
  for (let i = 0; i < 3; i++) {
    block(
      label(["01   ПЕТЛИ", "02   ЗАКЛИНЕНО", "03   ДОСТУП"][i], "#ffcf8b"),
      17.836,
      2.66,
      14 - i * 4,
      1.72,
      0.42,
      0.06,
      -Math.PI / 2,
    );
    for (let s of [-1, 1])
      block(oxide, 17.04, 1.24, 14 - i * 4 + s * 0.975, 0.09, 2.48, 0.084);
  }
  for (let x of [8.53, 11.47]) {
    for (let i = 0; i < 23; i++)
      block(0xe8a942, x, 0.007, 3.55 + i * 0.58, 0.058, 0.013, 0.34);
  }
  for (let i = 0; i < 20; i++)
    block(0x252827, 10, 0.013, 8.62 + i * 0.039, 1.92, 0.026, 0.023);
  for (let i = 0; i < 5; i++)
    block(
      label(String((i + 1) * 2) + " М", "#f6b858"),
      3.02,
      i === 0 ? 2.45 : 1.58,
      14.22 - i * 2,
      0.92,
      0.36,
      0.044,
      Math.PI / 2,
    );
  block(
    label("ДИСТАНЦИЯ", "#f6b858"),
    3.02,
    2.88,
    14.22,
    1.38,
    0.36,
    0.044,
    Math.PI / 2,
  );
}
export function lightBasement(g) {
  for (const { light, bulb, watts } of g.w.fixtures) {
    light.intensity = g.workLights ? watts : 0;
    bulb.emissiveIntensity = g.workLights ? 1.5 : 0;
  }
}
