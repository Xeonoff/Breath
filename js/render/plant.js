import * as T from "three";
import { random } from "../core/base.js";
const pitch = 0x222726,
  iron = 0x464947,
  steel = 0x929487,
  brass = 0xcea460,
  rust = 0x923d22,
  teal = 0x395854,
  ivory = 0xd1c6aa;

function instrument() {
  const el = document.createElement("canvas");
  el.width = el.height = 256;
  const c = el.getContext("2d");
  c.translate(128, 128);
  c.fillStyle = "#c9b991";
  c.fillRect(-128, -128, 256, 256);
  c.fillStyle = "#141618";
  for (let j = -24; j <= 24; j++) {
    c.save();
    c.rotate(0.088 * j);
    if (j > 15) c.fillStyle = "#a02e12";
    c.fillRect(-1, -116, j % 4 ? 2 : 4, j % 4 ? 9 : 22);
    if (j % 8 === 0) {
      c.font = "bold 19px Arial";
      c.fillText(String(3 + j / 8), -6, -70);
    }
    c.restore();
  }
  c.font = "bold 19px monospace";
  c.fillText("МПа", -19, 61);
  c.fillStyle = "#982d18";
  c.rotate(-0.84);
  c.fillRect(-3, -94, 6, 112);
  c.fillRect(-8, -7, 16, 16);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map: tex });
}

export function plant(g, block, rod, label) {
  const w = g.w,
    start = w.point(w.start),
    r = random(g.seed + g.floor * 233),
    meter = instrument();
  const pipe = (c, x, z, d, h = 3.29) => rod(c, [x, 0, z], [x, h, z], d);
  function valve(x, y, z) {
    rod(steel, [x - 0.25, y, z], [x, y, z], 0.05);
    for (let j = 0; j < 16; j++) {
      const pos = (i) => [
        x,
        y + 0.158 * Math.sin((i * Math.PI) / 8),
        z + 0.158 * Math.cos((i * Math.PI) / 8),
      ];
      rod(rust, pos(j), pos(j + 1), 0.029);
      if (!(j % 4)) rod(rust, [x, y, z], pos(j), 0.021);
    }
    rod(brass, [x - 0.03, y, z], [x + 0.025, y, z], 0.06);
  }
  function gauge(x, y, z) {
    rod(pitch, [x - 0.115, y, z], [x, y, z], 0.244);
    rod(brass, [x - 0.025, y, z], [x + 0.012, y, z], 0.218);
    rod(meter, [x + 0.011, y, z], [x + 0.014, y, z], 0.19);
  }
  // Twin insulated feeds with sag between the ceiling clips.
  const line = w.conduit || [];
  for (const [j, a] of line.entries()) {
    const x = a.x + 0.3,
      z = a.z + 0.3,
      y = w.top ? 3.32 : 2.56;
    const end = j === 0 || j === line.length - 1;
    if (w.top) {
      block(iron, x + 0.44, 1.74, z, 0.094, 3.48, 0.094);
      block(steel, x + 0.44, 0.07, z, 0.226, 0.14, 0.226);
      block(iron, x + 0.206, 3.46, z, 0.533, 0.052, 0.086);
    } else if (j === 0) {
      // A paired feed through the slab anchors the supply end of the run.
      block(teal, x, 3.19, z, 0.42, 0.17, 0.34);
      block(iron, x, 3.098, z, 0.45, 0.027, 0.36);
      for (const s of [-1, 1]) {
        const u = x + s * 0.064;
        rod(s < 0 ? 0xe09735 : pitch, [u, 2.71, z], [u, 3.12, z], 0.066);
        for (const h of [2.71, 3.015])
          rod(steel, [u, h, z], [u, h + 0.07, z], 0.092);
      }
    } else {
      block(iron, x, 2.977, z, 0.038, 0.62, 0.038);
      block(steel, x, 3.25, z, 0.167, 0.063, 0.133);
    }
    block(
      end ? iron : steel,
      x,
      y + 0.047,
      z,
      end ? 0.262 : 0.098,
      end ? 0.243 : 0.206,
      end ? 0.262 : 0.098,
    );
    if (end) block(pitch, x, y - 0.078, z, 0.188, 0.037, 0.19);
  }
  for (let j = 1; j < line.length; j++) {
    const a = line[j - 1],
      b = line[j],
      y = w.top ? 3.32 : 2.56;
    const sag = 0.07 + r() * 0.15;
    for (let u of [0, 0.082]) {
      const pos = (t) => [
        a.x + (b.x - a.x) * t + 0.3,
        y + u - sag * Math.sin(t * Math.PI),
        a.z + (b.z - a.z) * t + 0.3,
      ];
      for (let k = 0; k < 4; k++)
        rod(
          u ? pitch : 0xe09735,
          pos(k / 4),
          pos((k + 1) / 4),
          u ? 0.045 : 0.067,
        );
    }
  }
  if (w.top) return;
  // Service runs between intersections. Full-length runs avoid modular seams.
  for (let i of w.junctions) {
    const a = w.point(i);
    for (let delta of [1, w.n]) {
      let j = i + delta;
      while (w.grid[j] === 0 && !w.junctions.includes(j)) j += delta;
      const b = w.point(j),
        vertical = delta === w.n;
      const at = (v, y, u) => [
        a.x + (vertical ? u : v),
        y,
        a.z + (vertical ? v : u),
      ];
      if (!vertical && (i === w.exit || i === w.extra)) continue;
      const len = b.z + b.x - a.x - a.z;
      if (len <= 2) continue;
      for (let k of [-0.69, -0.43]) {
        const dia = k === -0.69 ? 0.218 : 0.124;
        rod(k === -0.69 ? iron : rust, at(0, 2.94, k), at(len, 2.94, k), dia);
        for (const v of [0, len - 0.063]) {
          rod(steel, at(v, 2.94, k), at(v + 0.063, 2.94, k), dia + 0.045);
          rod(iron, at(v + 0.03, 2.94, k), at(v + 0.03, 3.28, k), 0.034);
        }
        for (let v = 1 + r(); v < len; v += 3 + r() * 2) {
          rod(pitch, at(v, 2.94, k), at(v + 0.078, 2.94, k), dia + 0.065);
          rod(
            steel,
            at(v + 0.032, 2.94, k),
            at(v + 0.043, 2.94, k),
            dia + 0.067,
          );
        }
      }
      for (let v = 2 + r() * 2; v < len - 0.8; v += 4 + r() * 4) {
        block(
          iron,
          ...at(v, 3.1, 0),
          vertical ? 2 : 0.16,
          0.29,
          vertical ? 0.16 : 2,
        );
        block(
          pitch,
          ...at(v, 2.93, 0),
          vertical ? 2 : 0.19,
          0.05,
          vertical ? 0.19 : 2,
        );
        block(
          iron,
          ...at(v, 2.84, 0.59),
          vertical ? 0.26 : 1.06,
          0.11,
          vertical ? 1.06 : 0.26,
        );
        block(
          ivory,
          ...at(v, 2.765, 0.59),
          vertical ? 0.16 : 0.98,
          0.038,
          vertical ? 0.98 : 0.16,
        );
      }
    }
  }
  // Each service room has one equipment bay against its rear partition.
  for (const { x, z, type } of w.bays) {
    if ([0, 3, 4].includes(type)) {
      for (let j = -1; j <= 1; j++) {
        let px = x + j * 0.38;
        pipe(j ? iron : rust, px, z, 0.226);
        for (let y of [0.46, 1.82, 2.93])
          rod(steel, [px, y, z], [px, y + 0.079, z], 0.29);
      }
      block(teal, x, 1.25, z + 0.11, 0.75, 0.49, 0.17);
      for (let j = -1; j < 2; j++)
        block(pitch, x + j * 0.24, 1.26, z + 0.208, 0.17, 0.23, 0.03);
    } else if (type === 6 || type === 7) {
      block(iron, x, 1.26, z - 0.087, 1.32, 0.78, 0.212);
      for (let j = 0; j < 7; j++)
        block(
          j === 2 ? rust : ivory,
          x - 0.49 + r() * 0.98,
          1.09 + r() * 0.37,
          z + 0.021 + j * 0.0007,
          0.168,
          0.222,
          0.005,
        );
    } else {
      block(teal, x, 1.18, z, 1.43, 2.36, 0.32);
      for (let j = -1; j <= 1; j++) {
        block(iron, x + j * 0.45, 1.17, z + 0.16, 0.417, 2.21, 0.047);
        for (let y of [0.43, 0.86, 1.29, 1.72, 2.15]) {
          block(steel, x + j * 0.45, y, z + 0.19, 0.38, 0.36, 0.04);
          const u = x + j * 0.45;
          block(pitch, u, y + 0.043, z + 0.222, 0.192, 0.07, 0.029);
          block(iron, u, y + 0.061, z + 0.244, 0.204, 0.023, 0.052);
          block(ivory, u, y - 0.081, z + 0.212, 0.134, 0.051, 0.009);
          for (const s of [-1, 1])
            rod(
              iron,
              [u + s * 0.163, y + 0.143, z + 0.208],
              [u + s * 0.163, y + 0.143, z + 0.219],
              0.016,
            );
        }
      }
    }
  }
  // Steam intake and bench at the start of a shift.
  // Loose packing sheets, chipped plaster and timber at the walls.
  for (const i of [w.start, ...w.junctions.slice(0, -1)]) {
    const a = w.point(i);
    for (let k = 0; k < 10; k++) {
      let size = 0.012 + r() ** 3 * 0.082;
      block(
        k % 3 === 0 ? pitch : steel,
        a.x - 0.85 + r() * 0.64,
        0.005 + size * 0.05,
        a.z - 0.9 + r() * 0.65,
        size,
        size * 0.17,
        size * 0.72,
        r() * 3,
      );
    }
    if (r() < 0.55)
      for (let k = 0; k < 3; k++)
        block(
          k === 1 ? 0xbfa979 : 0x958368,
          a.x + r() * 0.3,
          0.004 + 0.002 * k,
          a.z + r() * 0.54,
          0.171,
          0.002,
          0.24,
          r() * 3,
        );
  }
  const x = start.x,
    z = start.z;
  for (let j = 0; j < 3; j++) {
    const px = x - 0.85,
      pz = z - 1.24 - j * 0.31;
    pipe(j === 1 ? rust : iron, px, pz, j === 1 ? 0.245 : 0.123);
    for (let y of [0.18, 0.72 + j * 0.09, 2.2, 2.33]) {
      rod(
        j === 1 ? pitch : steel,
        [px, y, pz],
        [px, y + 0.05, pz],
        j === 1 ? 0.31 : 0.168,
      );
    }
  }
  rod(brass, [x - 0.86, 1.58, z - 1.55], [x - 0.63, 1.58, z - 1.55], 0.069);
  gauge(x - 0.56, 1.58, z - 1.55);
  valve(x - 0.53, 1.07, z - 1.55);
  for (let y of [0.37, 0.53, 2.08])
    rod(iron, [x - 0.9, y, z - 1], [x - 0.9, y, z - 3.34], 0.073);
  for (const t of [-1.03, -3.3])
    for (const y of [0.37, 0.53, 2.08]) {
      rod(
        steel,
        [x - 0.9, y, z + t - 0.058],
        [x - 0.9, y, z + t + 0.047],
        0.095,
      );
      block(iron, x - 0.96, y, z + t, 0.11, 0.08, 0.05);
    }
  if (!w.bench) return;
  const u = x + 0.73,
    v = z - 2;
  block(teal, u, 0.39, v, 0.51, 0.74, 2.74);
  block(pitch, u, 0.74, v, 0.57, 0.052, 2.81);
  block(steel, u, 0.771, v, 0.58, 0.026, 2.82);
  for (let j = -1; j < 2; j++) {
    for (let k = 0; k < 3; k++) {
      const y = 0.18 + 0.217 * k,
        pz = v + j * 0.88;
      block(j ? iron : teal, u - 0.26, y, pz, 0.046, 0.198, 0.848);
      block(pitch, u - 0.29, y, pz, 0.026, 0.087, 0.29);
      block(steel, u - 0.31, y + 0.023, pz, 0.037, 0.028, 0.27);
      block(ivory, u - 0.289, y, pz + 0.293, 0.013, 0.063, 0.124);
    }
  }
  block(iron, u, 0.044, v, 0.479, 0.088, 2.676);
  for (const k of [-1, 1]) {
    block(iron, x + 0.925, 1.115, v - 0.24 + k * 1.103, 0.072, 0.69, 0.078);
    block(steel, u, 0.754, v + k * 1.382, 0.571, 0.056, 0.037);
    for (const t of [-1, 0, 1])
      for (const y of [0.18, 0.397, 0.614]) {
        const zz = v + t * 0.88 + k * 0.122;
        rod(
          steel,
          [u - 0.329, y + 0.018, zz],
          [u - 0.272, y + 0.018, zz],
          0.034,
        );
        rod(
          iron,
          [u - 0.291, y - 0.052, v + t * 0.88 + k * 0.389],
          [u - 0.28, y - 0.052, v + t * 0.88 + k * 0.389],
          0.018,
        );
      }
  }
  block(iron, x + 0.942, 1.52, v - 0.24, 0.126, 1.39, 2.34);
  block(teal, x + 0.864, 1.5, v - 0.24, 0.048, 1.26, 2.19);
  for (let k = -1; k <= 1; k++) {
    const pz = v - 0.24 + k * 0.694;
    block(pitch, x + 0.831, 1.62, pz, 0.035, 0.876, 0.631);
    block(steel, x + 0.799, 1.62, pz, 0.035, 0.839, 0.597);
    if (k === 1) {
      rod(pitch, [x + 0.71, 1.815, pz], [x + 0.795, 1.815, pz], 0.245);
      rod(brass, [x + 0.697, 1.815, pz], [x + 0.719, 1.815, pz], 0.225);
      rod(meter, [x + 0.692, 1.815, pz], [x + 0.698, 1.815, pz], 0.194);
    } else
      for (let j = 0; j < 6; j++)
        block(pitch, x + 0.769, 1.708 + j * 0.042, pz, 0.03, 0.016, 0.434);
    for (let j = -1; j <= 1; j++) {
      const t = pz + j * 0.153;
      block(pitch, x + 0.764, 1.436, t, 0.054, 0.173, 0.094);
      block(
        j ? ivory : rust,
        x + 0.72,
        1.45 + j * 0.03,
        t,
        0.087,
        0.046,
        0.076,
      );
    }
    for (let y of [1.23, 2.01])
      for (let side of [-1, 1])
        rod(
          iron,
          [x + 0.78, y, pz + side * 0.266],
          [x + 0.77, y, pz + side * 0.266],
          0.031,
        );
  }
  block(
    label("НАСОСНАЯ   /   09", "#252823", "#c6b078"),
    x + 0.828,
    1.066,
    v - 0.24,
    1.22,
    0.184,
    0.033,
    -1.57,
  );
  for (let j = 0; j < 7; j++) {
    const pz = v - 0.84 + r() * 0.32;
    block(
      j % 2 ? ivory : 0xbaa682,
      u - 0.07,
      0.789 + j * 0.003,
      pz,
      0.237,
      0.003,
      0.318,
      r() * 0.65,
    );
  }
  for (let j = 0; j < 3; j++) {
    const pos = (t) => [
      x + 0.708 - (0.094 + j * 0.018) * Math.sin(t * Math.PI),
      2.101 - (0.38 + j * 0.077) * Math.sin(t * Math.PI),
      v - 0.16 + j * 0.05 + 0.792 * t,
    ];
    for (const end of [0, 1]) {
      const [u, y, z] = pos(end);
      rod(iron, [u, y, z], [x + 0.864, y, z], 0.042);
      rod(brass, [u - 0.008, y, z], [u + 0.04, y, z], 0.032);
    }
    for (let k = 0; k < 12; k++)
      rod(j === 1 ? rust : pitch, pos(k / 12), pos((k + 1) / 12), 0.018);
  }
}
