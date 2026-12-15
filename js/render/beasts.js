import * as T from "three";
import { group, part, nodes } from "./world.js";
// The listener's pinna is one pleated membrane with an irregular rolled lip.
function listener(parent, root, skin) {
  const head = group(parent);
  root.userData.pinna = head;
  head.position.set(0, 1.705, 0.438);
  const geo = new T.BufferGeometry(),
    vertices = [],
    uv = [],
    colors = [],
    index = [];
  const rings = [
    [0.023, 0.016, 0x170d0d],
    [0.061, 0.053, 0x4b2021],
    [0.092, 0.082, 0x98714a],
    [0.132, 0.065, 0x5e3730],
    [0.29, 0.128, 0x936c4a],
    [0.352, 0.192, 0xb4a076],
    [0.379, 0.175, 0x78563e],
    [0.36, 0.113, 0x50372a],
    [0.24, -0.014, 0x53352d],
    [0.093, -0.108, 0x432723],
  ];
  const steps = 96;
  for (let j = 0; j < rings.length; j++)
    for (let i = 0; i <= steps; i++) {
      const [r, z, c] = rings[j],
        a = (2 * Math.PI * i) / steps;
      const flap =
        0.08 * Math.sin(a * 5) + 0.03 * Math.cos(a * 11) + 0.12 * Math.sin(a);
      const radius = r * (1 + flap);
      const fold = Math.cos(a * 24);
      vertices.push(
        radius * Math.cos(a),
        radius * Math.sin(a) * 0.84,
        z + r * (fold * 0.078 + Math.sin(a * 3) * 0.128),
      );
      uv.push(i / steps, j / 9);
      colors.push(
        ...new T.Color(c).multiplyScalar(0.86 + 0.14 * fold).toArray(),
      );
      if (i && j) {
        const v = j * (steps + 1) + i;
        index.push(
          v,
          v - 1,
          v - steps - 1,
          v - 1,
          v - steps - 2,
          v - steps - 1,
        );
      }
    }
  geo.setIndex(index);
  for (const [name, data, size] of [
    ["position", vertices, 3],
    ["uv", uv, 2],
    ["color", colors, 3],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, size));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.41,
    }),
  );
  mesh.castShadow = true;
  head.add(mesh);
  part(head, 0x191012, 0, 0, -0.007, 0.137, 0.14, 0.061, "ball");
  for (let side of [-1, 1]) {
    part(
      parent,
      skin,
      0.183 * side,
      1.427,
      0.064,
      0.193,
      0.369,
      0.244,
      "ball",
      side * -0.47,
    );
    for (let i = 0; i < 5; i++) {
      const rib = part(
        parent,
        i === 0 ? 0x644935 : 0x715744,
        0.104 * side,
        1.386 - i * 0.066,
        0.207 - i * 0.018,
        0.228 - i * 0.012,
        0.043,
        0.082,
        "ball",
        side * 0.38,
      );
      rib.rotation.y = side * 0.31;
    }
  }
}
function body(m) {
  let k = m.type,
    root = group(),
    bones = [],
    skin = [
      0x725749, 0x763e30, 0x837c64, 0x542a21, 0x543638, 0x23272a, 0x65746f,
      0x894945, 0x615240, 0x595349,
    ][k],
    bone = 0xc1b495;
  for (let j = 0; j < (k === 9 ? 6 : 1); j++) {
    let o = group(root),
      low = [1, 4, 9].includes(k),
      h = low ? 0.52 : 1.22;
    if (k === 9) {
      o.scale.setScalar(0.66);
      o.position.set(Math.sin(j * 3) * 0.47, 0, Math.cos(j) * 0.63);
    }
    let torso = part(
      o,
      skin,
      0,
      h,
      0,
      k === 3 ? 0.88 : 0.47,
      low ? 0.36 : 0.83,
      low ? 1.1 : 0.45,
      "ball",
    );
    torso.rotation.x = 0.34;
    for (let s of [-1, 1])
      for (let q of [-1, 1]) {
        let leg = group(o);
        leg.position.set(
          s * 0.185,
          h + (low ? 0 : q * 0.27),
          low ? q * 0.33 : 0,
        );
        let len = low ? 0.34 : q === 1 ? 0.72 : 0.54;
        part(
          leg,
          skin,
          s * 0.09,
          -len * 0.46,
          0.04,
          0.123,
          len,
          0.13,
          "tube",
          s * 0.31,
        );
        part(
          leg,
          skin,
          s * 0.16,
          -len * 1.22,
          0.07,
          0.088,
          len * 0.78,
          0.092,
          "tube",
          -s * 0.11,
        );
        for (let i = -1; i < 2; i++)
          part(
            leg,
            bone,
            s * 0.16 + i * 0.035,
            -len * 1.66,
            0.104,
            0.018,
            0.135,
            0.024,
            "tube",
            i * 0.17,
          );
        if (k !== 9) {
          part(
            leg,
            skin,
            s * 0.135,
            -len * 0.89,
            0.058,
            0.145,
            0.16,
            0.168,
            "ball",
          );
          part(
            leg,
            skin,
            s * 0.154,
            -len * 1.557,
            0.085,
            0.106,
            0.178,
            0.126,
            "ball",
          );
          part(
            leg,
            skin,
            s * 0.082,
            -len * 0.388,
            0.04,
            0.146,
            len * 0.93,
            0.165,
            "ball",
            s * 0.31,
          );
        }
        bones.push({ leg, s: s * q });
      }
    let y = h + (low ? 0.18 : 0.44);
    part(o, skin, 0, y, 0.29, 0.34, 0.45, 0.31, "ball");
    if (k === 0) listener(o, root, skin);
    if (k === 7) {
      part(o, bone, 0, y, 0.44, 0.37, 0.155, 0.39, "tube").rotation.x = 1.31;
      part(o, 0x180e10, 0, y, 0.511, 0.32, 0.09, 0.35, "ball").rotation.x =
        1.32;
    }
    if (k === 1) {
      part(o, skin, 0, y + 0.13, 0.61, 0.25, 0.24, 1.06, "ball").rotation.x =
        -0.26;
      part(o, bone, 0, y + 0.27, 1, 0.26, 0.23, 0.52, "ball");
    }
    if (k === 2 || k === 5 || k === 4)
      for (let i = 0; i < 15; i++) {
        let r = (i * 6.28) / 15;
        let a = part(
          o,
          k === 5 ? 0x161a19 : skin,
          Math.sin(r) * 0.45,
          y + Math.cos(r) * 0.45,
          0.13,
          0.046,
          0.92,
          0.05,
          "tube",
          -r,
        );
        if (k === 4) {
          a.position.y = 0.19;
          a.position.z = Math.cos(r) * 0.58;
          a.rotation.x = 1.57;
        }
      }
    if (k === 3)
      for (let i = 0; i < 14; i++)
        part(
          o,
          skin,
          0.35 * Math.sin(i),
          0.76,
          0.3 * Math.cos(i),
          0.19,
          1.4 + (i % 4) * 0.17,
          0.26,
          "ball",
        );
    if (k === 5) {
      let light = new T.PointLight(0x59c2ff, 3, 3);
      o.add(light);
      light.position.y = 1.5;
      part(
        o,
        new T.MeshBasicMaterial({ color: 0x59c2ff }),
        0,
        y,
        0.51,
        0.23,
        0.37,
        0.2,
        "ball",
      );
    }
    if (k === 6)
      for (let i = -5; i <= 5; i++)
        part(
          o,
          skin,
          i * 0.082,
          1.3,
          Math.sin(i) * 0.1,
          0.12,
          2.2 + Math.sin(i) * 0.25,
          0.075,
          "box",
          i * 0.05,
        );
    if (k === 8) part(o, 0x705036, 0, 1.29, -0.43, 0.96, 1.3, 0.97, "ball");
  }
  root.userData.bones = bones;
  return root;
}
export function animate(g) {
  for (let m of g.w.monsters) {
    let o = nodes.get(m);
    if (!o) {
      o = body(m);
      nodes.set(m, o);
    }
    o.visible = Math.hypot(g.p.x - m.x, g.p.z - m.z) < 14 || m.type === 5;
    if (!o.visible) continue;
    const head = o.userData.pinna;
    if (head) {
      const attentive = m.stop > g.t;
      head.rotation.y =
        Math.sin(g.t * (attentive ? 5 : 1.43)) * (attentive ? 0.55 : 0.173);
      head.rotation.x = 0.23 + 0.095 * Math.sin(g.t * 2);
      head.rotation.z = 0.18 * Math.cos(g.t * 1.4);
      head.scale.y = attentive ? 1.08 : 0.91 + 0.042 * Math.sin(g.t * 3);
    }
    let phase = g.t * (m.mode === "HUNT" ? 13 : 6);
    o.position.set(
      m.x,
      g.w.rise(m) +
        (m.type === 5
          ? 0.45 + 0.12 * Math.sin(phase)
          : 0.035 * Math.cos(phase * 2)),
      m.z,
    );
    o.rotation.y = m.heading;
    for (let b of o.userData.bones)
      b.leg.rotation.x = (m.path.length ? 0.54 : 0.09) * Math.sin(phase) * b.s;
  }
}
