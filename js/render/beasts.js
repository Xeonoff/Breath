import { clamp, dt } from "../core/base.js";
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
  if (k === 6) {
    // A pleated sheet hangs across the door. Its bottom edge trails the draft.
    const cloth = new T.PlaneGeometry(1.63, 2.24, 32, 12);
    const v = cloth.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const u = v.getX(i),
        drop = (1.12 - v.getY(i)) / 2.24;
      v.setZ(
        i,
        0.077 * Math.sin(u * 29) +
          0.046 * Math.sin(u * 12) +
          0.13 * drop * drop,
      );
      v.setY(
        i,
        v.getY(i) +
          drop ** 4 * (0.12 * Math.sin(u * 19) + 0.054 * Math.sin(u * 31)),
      );
    }
    cloth.computeVertexNormals();
    const sheet = new T.Mesh(
      cloth,
      new T.MeshStandardMaterial({
        color: skin,
        side: T.DoubleSide,
        roughness: 0.94,
      }),
    );
    sheet.position.set(0, 1.22, 0.13);
    sheet.castShadow = sheet.receiveShadow = true;
    root.add(sheet);
    root.userData.bones = [];
    return root;
  }
  {
    let o = group(root),
      low = [1, 4, 9].includes(k),
      h = low ? 0.52 : 1.22;
    if (k === 9) {
      o.scale.setScalar(0.66);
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
        bones.push({
          leg,
          s: s * q,
          arm: !low && q === 1,
          baseY: leg.position.y,
        });
      }
    const head = group(o);
    root.userData.head = head;
    root.userData.trunk = o;
    root.userData.torso = torso;
    const neckY = h + (low ? 0.18 : 0.44);
    head.position.y = neckY;
    let y = 0;
    part(head, skin, 0, y, 0.29, 0.34, 0.45, 0.31, "ball");
    if (k === 0) listener(o, root, skin);
    if (k === 7) {
      part(head, bone, 0, y, 0.44, 0.37, 0.155, 0.39, "tube").rotation.x = 1.31;
      part(head, 0x180e10, 0, y, 0.511, 0.32, 0.09, 0.35, "ball").rotation.x =
        1.32;
    }
    if (k === 1) {
      part(head, skin, 0, y + 0.13, 0.61, 0.25, 0.24, 1.06, "ball").rotation.x =
        -0.26;
      part(head, bone, 0, y + 0.27, 1, 0.26, 0.23, 0.52, "ball");
    }
    if (k === 2 || k === 5 || k === 4)
      for (let i = 0; i < 15; i++) {
        let r = (i * 6.28) / 15;
        let a = part(
          k === 4 ? o : head,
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
        (root.userData.crown ??= []).push(a);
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
      root.userData.charge = light;
      const arcs = group(o);
      root.userData.arcs = arcs;
      const spark = new T.MeshBasicMaterial({ color: 0xbcecff });
      for (let j = 0; j < 15; j++) {
        const a = j * 2.4;
        part(
          arcs,
          spark,
          Math.sin(a) * 0.34,
          1.3 + Math.sin(j) * 0.25,
          Math.cos(a) * 0.34,
          0.014,
          0.28,
          0.014,
          "box",
          a,
        );
      }
      light.position.y = 1.5;
      root.userData.orb = part(
        o,
        new T.MeshBasicMaterial({ color: 0x59c2ff }),
        0,
        neckY,
        0.51,
        0.23,
        0.37,
        0.2,
        "ball",
      );
    }
    if (k === 8) part(o, 0x705036, 0, 1.29, -0.43, 0.96, 1.3, 0.97, "ball");
  }
  root.userData.bones = bones;
  return root;
}
export function animate(g, alpha = 1) {
  for (let m of g.w.monsters) {
    let o = nodes.get(m);
    if (!o) {
      o = body(m);
      nodes.set(m, o);
    }
    o.visible = Math.hypot(g.p.x - m.x, g.p.z - m.z) < 14 || m.type === 5;
    if (!o.visible) continue;
    const { head, pinna, trunk, torso, crown, bones } = o.userData;
    const q = m.motion || {},
      before = q.prev || m,
      k = m.type,
      t = g.t - (1 - alpha) * dt;
    const mix = (a, b) => a + (b - a) * alpha;
    const yaw = mix(before.yaw ?? m.heading, m.heading);
    const speed = q.speed || 0,
      active = clamp(speed / 0.24),
      run = clamp((speed - 1.6) / 1.8);
    const phase = Math.PI * mix(before.phase || 0, q.phase || 0),
      lift = Math.sin(phase);
    const wind =
      k === 4 && m.mode === "DORMANT" && m.pending?.length
        ? clamp(1 - (m.pending[0].due - t) / 0.25)
        : 0;
    const crouch =
      k === 1 && q.launch > t ? clamp(1 - (q.launch - t) / 0.35) : 0;
    const bend =
      k === 8
        ? Math.max(
            0,
            Math.sin(
              Math.PI * clamp(1 - ((m.pickAt ?? m.placeAt ?? 0) - t) / 0.6),
            ),
          )
        : 0;
    const ping = k === 2 ? Math.sin(Math.PI * clamp((m.pingEnd - t) / 0.4)) : 0;
    const foot =
      k === 5 || k === 6
        ? 0
        : (k === 8 ? 0.019 : k === 9 ? 0.013 : 0.044) * active * Math.abs(lift);
    const settle =
      k === 3 && q.cornerAt
        ? Math.max(0, 1 - Math.abs(t - q.cornerAt - 0.25) * 2.65)
        : 0;
    const breath = 0.009 * Math.sin(t * 2.35 + m.uid);
    o.position.set(
      mix(before.x, m.x),
      mix(before.y ?? 0, q.y ?? 0) + (q.jump || 0) + foot,
      mix(before.z, m.z),
    );
    o.rotation.order = "YXZ";
    o.rotation.y = k === 6 ? Math.PI / 2 : yaw;
    o.rotation.z = -(q.lean || 0);
    o.rotation.x = q.pitch || 0;
    if (k === 6) {
      o.rotation.z = (m.sub === "STIR" ? 0.24 : 0.045) * Math.sin(t * 5);
      o.rotation.x = clamp(-(q.vx || 0) * 0.06, -0.32, 0.32);
      continue;
    }
    const under = k === 4 && g.w.doors[g.w.index(m)];
    o.scale.y =
      (q.vent ? 0.5 : 1) *
      (k === 4
        ? under
          ? 0.11
          : m.mode === "DORMANT"
            ? 0.16 + wind * 0.14
            : 0.53
        : 1);
    torso.scale.y = torso.userData.rest ??= torso.scale.y;
    torso.scale.y *=
      1 + breath + (m.sub === "GRAZE" ? 0.09 * Math.sin(t * 4.4) : 0);
    torso.rotation.x = 0.34 + run * 0.2 + settle * 0.23 + bend * 0.67;
    trunk.position.y = breath - 0.13 * settle - 0.15 * crouch - 0.14 * bend;
    head.rotation.y = (q.look || 0) + 0.07 * Math.sin(t * 2);
    head.rotation.x = bend * 0.5;
    head.position.z = 0.42 * bend;
    if (pinna) {
      const attentive = m.sub === "LISTEN";
      pinna.rotation.y =
        (q.look || 0) + (attentive ? 0.065 : 0.15) * Math.sin(t * 2.4);
      pinna.rotation.x = 0.23 + 0.095 * Math.sin(t * 2);
      pinna.rotation.z = 0.18 * Math.cos(t * 1.4);
      pinna.scale.y = attentive ? 1.08 : 0.91 + 0.042 * Math.sin(t * 3);
    }
    if (k === 1) {
      head.rotation.x =
        0.78 + 0.12 * Math.sin(t * 5) + 0.2 * crouch - (q.jump || 0) * 1.5;
      head.rotation.y =
        0.4 * Math.sin(t * (m.sub === "TRACK" ? 6.2 : 3.4)) +
        0.46 * (q.look || 0);
    }
    if (k === 2) {
      head.rotation.y += ping * 0.64 * Math.sin(t * 9);
      for (const ray of crown) ray.rotation.x = 0.56 * (1 - ping);
    }
    if (k === 4)
      for (const ray of crown)
        ray.rotation.x = 1.57 - 0.66 * wind - 0.24 * active * lift;
    if (k === 9 && m.sub === "WATCH")
      head.rotation.y = 0.87 * Math.sin(t * 2.34);
    if (k === 5) {
      const feeding = m.sub === "FEED";
      o.userData.charge.intensity = feeding ? 6 + Math.sin(t * 35) : 0;
      o.userData.orb.visible = o.userData.arcs.visible = feeding;
      o.userData.arcs.rotation.y = t * 8;
      // The simulation's hover point is the coil centre.
      trunk.scale.set(0.74, 0.58, 0.74);
      trunk.position.y = -0.64;
      trunk.rotation.y = 0.12 * Math.sin(t * 1.6);
      if (feeding) trunk.scale.y = 0.35;
      if (feeding) trunk.position.y = -0.36;
    }
    for (const b of bones) {
      const step = b.s * Math.cos(phase);
      const swing =
        (k === 8 ? 0.235 : k === 3 ? 0.24 : k === 9 ? 0.7 : 0.405) + run * 0.22;
      b.leg.rotation.x = active * swing * step + (k === 7 ? b.s * 0.115 : 0);
      b.leg.position.y =
        b.baseY + (b.arm ? 0 : 0.08 * active * Math.max(0, -b.s * lift));
      if (k === 1) b.leg.rotation.x += b.s * (q.jump || 0) * 1.6;
      if (k === 8 && b.arm)
        b.leg.rotation.x -= (m.cargo ? 0.74 : 0.18) + bend * 0.42;
      if (k === 5)
        b.leg.rotation.x = 0.27 * Math.sin(t * 2 + b.s) * (0.36 + active);
    }
  }
}
