import { flight, turn, back, rise, ductHalf } from "../world/stairs.js";
const tar = 0x232726,
  steel = 0x767b72,
  iron = 0x474841,
  rust = 0x833e28,
  brass = 0xb08a4e,
  green = 0x425d56;
const sides = [-1, 1];

export function duct(x, z, wall, block, rod) {
  // Continuous plaster on the reveals. Only the folded sleeve sits proud.
  block(wall, x, 2.17, z, 2, 2.22, 2);
  for (const s of sides) {
    block(wall, x + s * 0.74, 0.53, z, 0.52, 1.06, 2);
    block(iron, x + s * 0.47, 0.52, z, 0.02, 1.04, 2);
    const lip = z + s * 1.014;
    for (const k of sides) {
      block(tar, x + k * 0.507, 0.556, lip, 0.106, 1.112, 0.028);
      block(steel, x + k * 0.504, 0.556, lip + s * 0.02, 0.074, 1.098, 0.018);
      for (const y of [0.08, 0.32, 0.78, 1.05])
        rod(
          iron,
          [x + k * 0.51, y, lip + s * 0.022],
          [x + k * 0.51, y, lip + s * 0.04],
          0.029,
        );
    }
    block(tar, x, 1.076, lip, 1, 0.08, 0.03);
    block(steel, x, 1.075, lip + s * 0.019, 0.99, 0.058, 0.019);
    block(steel, x, 0.018, lip, 0.93, 0.032, 0.105);
    // Riveted access grille and hinge ears above the crawl opening.
    block(iron, x, 1.288, lip, 0.78, 0.228, 0.027);
    block(tar, x, 1.288, lip + s * 0.018, 0.721, 0.18, 0.017);
    for (let j = 0; j < 4; j++)
      block(iron, x, 1.226 + j * 0.042, lip + s * 0.042, 0.72, 0.021, 0.063);
    for (const k of sides)
      rod(
        steel,
        [x + k * 0.29, 1.081, lip + s * 0.057],
        [x + k * 0.392, 1.081, lip + s * 0.057],
        0.043,
      );
  }
  block(iron, x, 1.05, z, 0.94, 0.02, 2);
  for (const t of [-0.85, -0.31, 0.31, 0.85]) {
    block(steel, x, 1.029, z + t, 0.92, 0.022, 0.042);
    for (const s of sides)
      block(
        steel,
        x + s * (ductHalf - 0.006),
        0.514,
        z + t,
        0.015,
        1.028,
        0.04,
      );
  }
}

export function landings(
  g,
  { block, rod, part, group, pack, nodes, label, wall, deck },
) {
  const { w } = g;
  // A fixed jamb and a moving insulated shutter share one local frame.
  function shutter(x, y, z, arrival) {
    const frame = group(),
      leaf = group(frame);
    frame.position.set(x, y, z);
    frame.rotation.y = arrival ? 0 : Math.PI / 2;
    for (const s of sides) {
      part(frame, tar, 0.931 * s, 1.26, 0, 0.138, 2.52, 0.184);
      part(frame, steel, 0.871 * s, 1.26, 0.084, 0.025, 2.52, 0.045);
      part(frame, rust, 0.942 * s, 1.26, 0.098, 0.064, 2.5, 0.02);
      for (let j = 0; j < 5; j++)
        part(
          frame,
          iron,
          0.94 * s,
          0.19 + j * 0.52,
          0.112,
          0.026,
          0.026,
          0.018,
        );
    }
    part(frame, iron, 0, 2.85, 0, 2, 0.75, 0.32);
    part(frame, tar, 0, 2.48, 0, 1.8, 0.14, 0.27);
    for (let j = 0; j < 16; j++) {
      part(
        leaf,
        j % 3 === 0 ? 0x515e58 : 0x495550,
        0,
        0.078 + j * 0.155,
        0,
        1.755,
        0.156,
        0.085,
      );
      part(leaf, tar, 0, 0.014 + j * 0.155, 0.044, 1.75, 0.024, 0.021);
      part(leaf, steel, 0, 0.031 + j * 0.155, 0.054, 1.75, 0.012, 0.014);
    }
    part(leaf, tar, 0, 0.054, 0.03, 1.765, 0.11, 0.11);
    part(leaf, brass, 0, 0.091, 0.092, 1.745, 0.022, 0.012);
    pack(leaf);
    pack(frame);
    if (arrival) nodes.set(w.arrival, leaf);
  }
  if (w.arrival) {
    const { x, z } = w.point(w.start);
    shutter(x, 0, z + flight.entry, true);
    block(iron, x, 1.625, z + 2.982, 2, 3.25, 0.04);
    block(tar, x, 3.24, z + 2, 2, 0.1, 2.1);
    for (const s of sides) {
      block(iron, x + s * 0.984, 1.62, z + 2, 0.06, 3.24, 2);
      const u = x + s * 0.822;
      for (const h of [0.12, 0.94]) {
        const col = h > 0.8 ? brass : iron;
        rod(col, [u, h, z + flight.entry + 0.09], [u, h, z + 2.982], 0.051);
        rod(
          col,
          [u, h, z + flight.entry + 0.09],
          [x + s * 0.984, h, z + flight.entry + 0.09],
          0.047,
        );
        rod(iron, [u, h, z + 2.57], [x + s * 0.984, h, z + 2.57], 0.041);
      }
    }
  }
  for (const { x, z, i, side } of w.stairs) {
    const service = i === w.extra;
    const { spacing, foot, shutter: gate, tread, riser, count } = flight;
    const half = rise / 2,
      mid = spacing / 2,
      length = back - 3;
    const at = (u, y, v) => [x + u, y, z + side * v];
    const box = (c, u, y, v, a, b, d) => block(c, ...at(u, y, v), a, b, d);
    shutter(...at(gate, rise, spacing), false);

    // Concrete shaft, intermediate deck and the two vestibules.
    box(wall, back + 0.1, rise, mid, 0.2, rise * 2, spacing + 2.4);
    box(tar, 3 + length / 2, rise + 3.24, mid, length, 0.1, spacing + 2);
    box(wall, 3.06, 4.87, mid, 0.15, 3.25, spacing + 2);
    box(wall, 3.06, 1.62, spacing, 0.15, 3.24, 2.2);
    box(deck, (foot + 3) / 2, -0.019, 0, foot - 3, 0.05, 2);
    box(deck, (foot + 3) / 2, rise - 0.06, spacing, foot - 3, 0.12, 2);
    box(
      deck,
      (turn + back) / 2,
      half - 0.08,
      mid,
      back - turn,
      0.16,
      spacing + 2,
    );
    box(iron, turn + 0.07, half - 0.2, mid, 0.14, 0.24, spacing + 2);
    box(wall, (turn + 3) / 2, half / 2 - 0.08, mid, turn - 3, half + 0.14, 0.2);
    for (const s of sides) {
      const wallZ = mid + s * (mid + 1);
      box(wall, 3 + length / 2, rise, wallZ + s * 0.1, length, 2 * rise, 0.2);
      for (const u of [3.2, foot, turn, back - 0.14]) {
        box(iron, u, rise, wallZ, 0.135, 2 * rise, 0.091);
        box(steel, u, rise, wallZ - s * 0.05, 0.056, 2 * rise, 0.026);
      }
      for (const u of [1.32, 2.94]) {
        box(iron, u, 1.62, s * 0.954, 0.139, 3.24, 0.099);
        box(steel, u - 0.068, 1.62, s * 0.94, 0.028, 3.24, 0.08);
      }
      box(
        iron,
        (foot + gate) / 2,
        rise + 1.58,
        spacing + s * 0.984,
        foot - gate,
        3.16,
        0.065,
      );
      // Supply risers and split clamps at the far corners of the landing.
      const pipeZ = wallZ - s * 0.17;
      rod(
        s === 1 ? rust : iron,
        at(back - 0.142, half, pipeZ),
        at(back - 0.142, 6.45, pipeZ),
        0.136,
      );
      for (const h of [half + 0.26, half + 1.51, 5.63]) {
        rod(
          steel,
          at(back - 0.142, h, pipeZ),
          at(back - 0.142, h + 0.066, pipeZ),
          0.172,
        );
        box(iron, back - 0.06, h + 0.033, pipeZ, 0.12, 0.062, 0.11);
      }
    }
    const number = String(g.floor + 1).padStart(2, "0");
    block(
      label(
        service ? "СЛ  /  " + number : "ЭТ  /  " + number,
        "#ede1bc",
        service ? "#522e20" : "#244440",
      ),
      ...at(back - 0.022, half + 1.54, mid),
      0.99,
      0.39,
      0.04,
      -Math.PI / 2,
    );
    // Opposed steel runs. Local distance increases uphill on each one.
    for (const upper of [false, true]) {
      const dir = upper ? -1 : 1,
        lane = upper ? spacing : 0;
      const u = (j) => (upper ? turn - j * tread : foot + j * tread);
      const y = (j) => (upper ? half : 0) + j * riser;
      for (let j = 0; j < count; j++) {
        const front = u(j),
          top = y(j + 1);
        box(iron, u(j + 0.5), top - 0.126, lane, tread, 0.232, 1.99);
        box(
          deck,
          u(j + 0.5) - dir * 0.006,
          top - 0.018,
          lane,
          tread + 0.012,
          0.036,
          1.97,
        );
        box(
          j === 0 || j === count - 1 ? brass : steel,
          front - dir * 0.011,
          top - 0.026,
          lane,
          0.032,
          0.048,
          1.67,
        );
        for (const s of sides)
          box(
            tar,
            front + dir * (0.073 + s * 0.035),
            top + 0.002,
            lane,
            0.017,
            0.005,
            1.53,
          );
      }
      for (const s of sides) {
        const rail = lane + s * 0.828;
        const start = upper ? gate + 0.09 : 3.12;
        const inner = s === dir;
        for (const h of [0.12, 0.52, 0.94]) {
          const c = h > 0.8 ? brass : iron,
            d = h === 0.52 ? 0.029 : 0.051;
          rod(c, at(u(0), y(0) + h, rail), at(u(count), y(count) + h, rail), d);
          rod(
            c,
            at(foot, y(upper ? count : 0) + h, rail),
            at(start, y(upper ? count : 0) + h, rail),
            d,
          );
          rod(
            c,
            at(start, y(upper ? count : 0) + h, rail),
            at(start, y(upper ? count : 0) + h, lane + s * 0.984),
            d,
          );
          rod(
            c,
            at(turn, half + h, rail),
            at(inner ? turn + 0.1 : back - 0.18, half + h, rail),
            d,
          );
        }
        rod(
          iron,
          at(u(0), y(0) - 0.07, rail),
          at(u(count), y(count) - 0.07, rail),
          0.133,
        );
        for (let j = 0; j <= count; j += 3) {
          rod(iron, at(u(j), y(j), rail), at(u(j), y(j) + 0.94, rail), 0.05);
          box(steel, u(j), y(j) + 0.156, rail, 0.066, 0.071, 0.066);
          box(tar, u(j), y(j) + 0.022, rail, 0.116, 0.044, 0.116);
        }
      }
    }
    for (const h of [0.12, 0.52, 0.94]) {
      const c = h > 0.8 ? brass : iron,
        d = h === 0.52 ? 0.029 : 0.051;
      rod(
        c,
        at(turn + 0.1, half + h, 0.828),
        at(turn + 0.1, half + h, spacing - 0.828),
        d,
      );
      rod(
        c,
        at(back - 0.18, half + h, -0.828),
        at(back - 0.18, half + h, spacing + 0.828),
        d,
      );
    }
    for (const v of [-0.828, mid, spacing + 0.828])
      rod(
        iron,
        at(back - 0.18, half, v),
        at(back - 0.18, half + 0.94, v),
        0.05,
      );
    block(iron, x + 1.35, 2.85, z, 0.176, 0.848, 2);
    block(tar, x + 1.247, 2.447, z, 0.061, 0.068, 1.9);
    const name = service
      ? "СЛУЖЕБНАЯ"
      : g.floor + 1 === g.roof
        ? "ВЫХОД НА КРОВЛЮ"
        : "ЛЕСТНИЦА  /  " + String(g.floor + 1).padStart(2, "0");
    block(
      label(name, "#ecd5a2", service ? "#522e20" : "#19322f"),
      x + 1.244,
      2.713,
      z,
      1.43,
      0.321,
      0.039,
      -Math.PI / 2,
    );
  }
}

export function doorModel(a, o, part, block, rod, wall) {
  const paint = a.lock === 1 ? 0x804332 : a.lock === 2 ? 0x405356 : green;
  const { x, z } = a;
  // Folded steel skin, inset kick plate and wired inspection glass.
  part(o, paint, 0, 1.204, 0.92, 0.123, 2.38, 1.823);
  block(wall, x, 2.87, z, 0.28, 0.84, 2);
  block(iron, x, 2.436, z, 0.328, 0.085, 2);
  block(steel, x, 0.012, z, 0.29, 0.024, 1.86);
  for (const s of sides) {
    block(iron, x, 1.2, z + s * 0.965, 0.29, 2.4, 0.07);
    block(tar, x, 1.2, z + s * 0.927, 0.17, 2.4, 0.025);
    if (s === 1)
      for (const y of [0.22, 1.21, 2.2]) {
        rod(iron, [x, y - 0.128, z - 0.923], [x, y + 0.128, z - 0.923], 0.126);
        part(o, steel, 0, y, 0.003, 0.14, 0.132, 0.14, "tube");
      }
    const panel = (c, y, u, h, w, d = 0.016, t = 0.068) =>
      part(o, c, s * t, y, u, d, h, w);
    const pin = (c, y, u, r, len, t) =>
      part(o, c, s * t, y, u, r, len, r, "tube", Math.PI / 2);
    for (const k of sides) {
      panel(iron, 1.21, 0.92 + k * 0.86, 2.36, 0.074);
      panel(steel, 1.21, 0.92 + k * 0.821, 2.31, 0.009);
      for (const y of [0.12, 0.42, 1.19, 1.97, 2.29])
        pin(steel, y, 0.92 + k * 0.861, 0.025, 0.014, 0.078);
    }
    panel(iron, 2.32, 0.92, 0.081, 1.68);
    panel(iron, 0.21, 0.92, 0.34, 1.626);
    panel(steel, 0.21, 0.92, 0.304, 1.591, 0.013, 0.081);
    for (const k of sides)
      for (const y of [0.084, 0.334])
        pin(tar, y, 0.92 + k * 0.76, 0.019, 0.012, 0.091);
    panel(tar, 0.861, 0.876, 0.74, 1.247);
    panel(iron, 0.861, 0.876, 0.715, 1.223, 0.012, 0.081);
    panel(paint, 0.861, 0.876, 0.67, 1.178, 0.012, 0.092);
    for (let k = 0; k < 3; k++) {
      panel(tar, 0.614 + k * 0.083, 0.876, 0.047, 0.79, 0.01, 0.101);
      panel(
        iron,
        0.636 + k * 0.083,
        0.876,
        0.022,
        0.813,
        0.036,
        0.108,
      ).rotation.z = s * 0.31;
    }
    panel(tar, 1.689, 0.88, 0.663, 0.867);
    panel(iron, 1.689, 0.88, 0.636, 0.84, 0.025, 0.082);
    panel(0x192528, 1.689, 0.88, 0.523, 0.722, 0.009, 0.099);
    for (let j = -4; j <= 4; j++)
      panel(0x4a514b, 1.689, 0.88 + j * 0.078, 0.524, 0.006, 0.005, 0.105);
    for (let j = -3; j <= 3; j++)
      panel(0x53594e, 1.689 + j * 0.075, 0.88, 0.006, 0.722, 0.005, 0.105);
    for (const k of sides) {
      panel(steel, 1.689 + k * 0.276, 0.88, 0.022, 0.773, 0.015, 0.106);
      panel(steel, 1.689, 0.88 + k * 0.376, 0.537, 0.022, 0.015, 0.106);
      for (const t of sides)
        pin(steel, 1.689 + 0.294 * k, 0.88 + t * 0.396, 0.021, 0.017, 0.103);
    }
    panel(iron, 1.059, 1.653, 0.331, 0.143, 0.032, 0.076);
    pin(brass, 1.107, 1.653, 0.107, 0.031, 0.105);
    pin(steel, 1.107, 1.653, 0.046, 0.09, 0.147);
    pin(brass, 0.967, 1.653, 0.055, 0.013, 0.101);
    panel(tar, 0.967, 1.653, 0.033, 0.009, 0.008, 0.109);
    part(
      o,
      brass,
      s * 0.187,
      1.107,
      1.551,
      0.042,
      0.241,
      0.042,
      "tube",
    ).rotation.x = Math.PI / 2;
    if (a.lock === 2) {
      panel(tar, 1.404, 1.653, 0.221, 0.147, 0.061, 0.092);
      panel(steel, 1.399, 1.653, 0.149, 0.12, 0.011, 0.126);
      panel(tar, 1.419, 1.653, 0.018, 0.104, 0.012, 0.133);
      panel(brass, 1.486, 1.653, 0.012, 0.07, 0.009, 0.128);
    }
  }
}

export function crate({ x, z }, block, rod) {
  const boards = [0x806244, 0x715238, 0x896a48, 0x7d5e43, 0x917456];
  block(0x382e24, x, 0.347, z, 0.417, 0.661, 0.644);
  for (let j = 0; j < 5; j++) {
    const c = boards[(j + Math.floor(x + z)) % 5];
    block(c, x + 0.213, 0.082 + j * 0.131, z, 0.027, 0.126, 0.654);
    block(c, x, 0.69, z + (j - 2) * 0.131, 0.444, 0.023, 0.126);
    for (const s of sides)
      block(c, x, 0.082 + j * 0.131, z + s * 0.328, 0.424, 0.126, 0.016);
  }
  for (const s of sides) {
    block(iron, x, 0.355, z + s * 0.244, 0.471, 0.708, 0.038);
    for (const y of [0.062, 0.629]) {
      block(0x967555, x + 0.229, y, z, 0.022, 0.067, 0.677);
      for (const k of sides)
        rod(
          iron,
          [x + 0.235, y, z + k * 0.306],
          [x + 0.245, y, z + k * 0.306],
          0.013,
        );
    }
    block(tar, x, 0.48, z + s * 0.339, 0.182, 0.047, 0.012);
    block(iron, x, 0.505, z + s * 0.346, 0.204, 0.023, 0.017);
  }
  block(0xb2a17b, x + 0.23, 0.399, z, 0.012, 0.114, 0.238, -0.012);
  for (let j = 0; j < 5; j++)
    block(
      iron,
      x + 0.237,
      0.43 - j * 0.015,
      z - 0.074 + 0.013 * j,
      0.005,
      0.005,
      0.054 + j * 0.026,
    );
}
