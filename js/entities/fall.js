import { Quaternion, Vector3 } from "../../vendor/three.module.min.js";
import { dt } from "../core/base.js";
import { floorZone } from "../world/floor.js";
import { facesOut, shape, surfaceY } from "../data/shapes.js";

const up = new Vector3(0, 1, 0),
  right = new Vector3(1, 0, 0),
  forward = new Vector3(0, 0, 1);
const axes = [right, up, forward],
  increment = new Quaternion();
export function launch(a, p, d) {
  const s = shape(a),
    speed = 6.9 / (1 + 0.43 * Math.sqrt(s.mass));
  const horizontal = speed * Math.cos(p.pitch);
  const q = new Quaternion()
    .setFromAxisAngle(up, p.yaw)
    .multiply(increment.setFromAxisAngle(right, a.id === 13 ? p.pitch : -0.36));
  if (facesOut(a)) q.multiply(increment.setFromAxisAngle(up, Math.PI));
  a.attitude = q.toArray();
  const turn = 8 / (0.74 + Math.sqrt(s.mass));
  a.flight = {
    vx: d.x * horizontal + (p.vx || 0),
    vy: 1.55 + speed * Math.sin(p.pitch),
    vz: d.z * horizontal + (p.vz || 0),
    angular: [d.z * turn, turn * 0.28, -d.x * turn + 0.9],
  };
}

// Furthest point in the supplied direction in body space. Close to a flat
// contact, use the centre of the edge/face to avoid alternating corner impulses.
function support(s, n, out, eps = 0) {
  if (s.kind === "ball") return out.copy(n).multiplyScalar(s.w * 0.5);
  const sign = (v) => (Math.abs(v) <= eps ? 0 : Math.sign(v));
  out.set(s.w * 0.5 * sign(n.x), s.h * 0.5 * sign(n.y), s.d * 0.5 * sign(n.z));
  if (s.kind === "round") {
    const r = Math.hypot(n.x, n.z);
    const k = r > eps ? (s.w * 0.5) / r : 0;
    out.x = n.x * k;
    out.z = n.z * k;
  }
  return out;
}
const local = new Vector3(),
  tip = new Vector3();
function extent(s, inv, axis) {
  local.copy(axis).applyQuaternion(inv);
  return support(s, local, tip).dot(local);
}
export function restHeight(a) {
  return extent(shape(a), new Quaternion().fromArray(a.attitude).invert(), up);
}
const arm = new Vector3(),
  normal = new Vector3(),
  tangent = new Vector3(),
  velocity = new Vector3(),
  torque = new Vector3();
// Inverse principal moments per kg. Resolve impulses at the point of contact,
// so an end hit can pitch the bottle over while a side hit starts it rolling.
function collide(s, q, inv, v, spin, n, rebound, mu) {
  local.copy(n).negate().applyQuaternion(inv);
  support(s, local, arm, 0.018).applyQuaternion(q);
  const { w, h, d } = s;
  const cylinder = s.kind === "round",
    ball = s.kind === "ball";
  const ix = ball ? 10 / (w * w) : 12 / (h * h + d * d * (cylinder ? 0.75 : 1));
  const iy = ball ? ix : cylinder ? 8 / (w * w) : 12 / (w * w + d * d);
  const iz = cylinder || ball ? ix : 12 / (w * w + h * h);
  function impulse(dir, speed, limit) {
    torque.crossVectors(arm, dir).applyQuaternion(inv);
    torque.set(torque.x * ix, torque.y * iy, torque.z * iz).applyQuaternion(q);
    const j = Math.min(
      limit,
      speed / (1 + velocity.crossVectors(torque, arm).dot(dir)),
    );
    v.addScaledVector(dir, j);
    spin.addScaledVector(torque, j);
    return j;
  }
  const incoming = -velocity.crossVectors(spin, arm).add(v).dot(n);
  if (incoming <= 0) return 0;
  const j = impulse(
    n,
    incoming * (1 + (incoming > 0.48 ? rebound : 0)),
    Infinity,
  );
  tangent.crossVectors(spin, arm).add(v);
  tangent.addScaledVector(n, -tangent.dot(n));
  const slip = tangent.length();
  if (slip > 1e-6) impulse(tangent.multiplyScalar(-1 / slip), slip, mu * j);
  return incoming;
}
const v = new Vector3(),
  omega = new Vector3(),
  axis = new Vector3(),
  q = new Quaternion(),
  inv = new Quaternion();
const substeps = 5,
  h = dt / substeps;
export function fall(w, a) {
  const f = a.flight,
    s = shape(a);
  if (f.vx == null) Object.assign(f, { vx: f.x * 6, vz: f.z * 6 });
  q.fromArray(a.attitude || [0, 0, 0, 1]);
  omega.fromArray(f.angular || [f.omega || 7, 1, 0]);
  v.set(f.vx, f.vy || 0, f.vz);
  let impact = 0;
  for (let k = 0; k < substeps; k++) {
    const speed = omega.length();
    if (speed > 0.00001)
      q.premultiply(
        increment.setFromAxisAngle(axis.copy(omega).normalize(), speed * h),
      ).normalize();
    inv.copy(q).invert();
    v.y -= 9.81 * h;
    const radius = extent(s, inv, up);
    const ceiling = w.ceiling(a);
    a.y += v.y * h;
    if (a.y + radius > ceiling) {
      a.y = ceiling - radius;
      impact = Math.max(
        impact,
        collide(
          s,
          q,
          inv,
          v,
          omega,
          normal.set(0, -1, 0),
          s.bounce,
          s.friction,
        ),
      );
    }
    const base = w.support(a.x, a.z);
    // Rotation alone can push the far end into a wall. Check both ends of
    // each projected axis, even as the centre moves away from that wall.
    const bottom = Math.max(base, a.y - radius + 0.002);
    const low = a.y + radius <= 1.04;
    for (const key of ["x", "z"]) {
      const dir = key === "x" ? right : forward;
      const r = extent(s, inv, dir);
      let next = a[key] + v[key] * h;
      const blocked = (u) =>
        key === "x"
          ? w.block(u, a.z, low, bottom) ||
            w.rise({ x: u, z: a.z }, true) > bottom
          : w.block(a.x, u, low, bottom);
      for (const sign of [-1, 1]) {
        const edge = next + sign * r;
        if (!blocked(edge)) continue;
        let free = a[key],
          inside = edge;
        for (let i = 0; i < 10; i++) {
          const mid = (free + inside) * 0.5;
          if (blocked(mid)) inside = mid;
          else free = mid;
        }
        next = free - sign * (r + 0.0001);
        const incoming = v[key] * sign;
        const hit = collide(
          s,
          q,
          inv,
          v,
          omega,
          normal.copy(dir).multiplyScalar(-sign),
          s.bounce,
          s.friction,
        );
        impact = Math.max(impact, incoming, hit);
        if (v[key] * sign > 0)
          v[key] = -sign * Math.max(0, incoming) * s.bounce * 0.55;
      }
      a[key] = next;
    }
    const desk = w.support(a.x, a.z),
      floor = desk || surfaceY(w, a);
    if (a.y <= floor + radius) {
      a.y = floor + radius;
      const zone = floorZone(w, a),
        wood = desk || zone === 2;
      const mu = s.friction * (wood ? 1.12 : zone === 0 ? 0.81 : 1);
      const hit = collide(
        s,
        q,
        inv,
        v,
        omega,
        up,
        s.bounce * (wood ? 0.73 : 1),
        mu,
      );
      impact = Math.max(impact, hit);
      if (!desk && zone === 4 && hit > 0.72) {
        const radius = Math.min(0.25, 0.085 + 0.12 * Math.sqrt(s.mass));
        w.splash?.(
          a.x,
          a.z,
          radius,
          Math.min(2.4, hit * (0.13 + 0.22 * Math.sqrt(s.mass))),
        );
      }
      // Distributed contact dissipates angular energy and rolling resistance.
      const rolling =
        s.kind === "ball" || (s.kind === "round" && Math.abs(local.y) < 0.06);
      const damping = rolling ? 1.25 : 4.7;
      omega.multiplyScalar(Math.exp(-h * damping - 0.035 * Math.min(4, hit)));
      v.multiplyScalar(Math.exp(-h * (rolling ? 0.95 : 1.5)));
      f.quiet =
        v.lengthSq() < 0.014 && omega.lengthSq() < 5 ? (f.quiet || 0) + 1 : 0;
      if (f.quiet >= 14) {
        // Align the final few tenths of a degree without selecting a random pose.
        if (s.kind !== "ball") {
          local.copy(up).applyQuaternion(inv);
          axis.copy(
            s.kind === "round" && Math.abs(local.y) < 0.7
              ? local.setY(0).normalize()
              : s.kind === "round"
                ? up
                : axes.reduce((best, n) =>
                    Math.abs(local.dot(n)) > Math.abs(local.dot(best))
                      ? n
                      : best,
                  ),
          );
          axis.applyQuaternion(q);
          if (axis.y < 0) axis.negate();
          if (axis.y > 0.999)
            q.premultiply(increment.setFromUnitVectors(axis, up)).normalize();
        }
        a.y = floor + extent(s, inv.copy(q).invert(), up);
        delete a.flight;
        break;
      }
    } else if (a.y > floor + radius + 0.002) f.quiet = 0;
    omega.clampLength(0, 54);
  }
  a.attitude = q.toArray(a.attitude);
  a.spin = 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  Object.assign(f, {
    vx: v.x,
    vy: v.y,
    vz: v.z,
    angular: omega.toArray(f.angular),
  });
  return impact;
}
