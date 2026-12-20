import {
  Box3,
  Object3D,
  Quaternion,
  Ray,
  Vector3,
} from "../../vendor/three.module.min.js";
import { shape, placeItem } from "../data/shapes.js";
import { catalog } from "../data/items.js";
import { dist } from "./base.js";

const pose = new Object3D(),
  box = new Box3(),
  ray = new Ray(),
  local = new Ray(),
  inverse = new Quaternion(),
  hit = new Vector3();
const reach = 1.3;

// Intersect the centre of the view with an oriented volume in local space.
// Return distance along the ray so that a nearer surface wins overlaps.
function intersect(w, h, d) {
  inverse.copy(pose.quaternion).invert();
  local.origin.copy(ray.origin).sub(pose.position).applyQuaternion(inverse);
  local.direction.copy(ray.direction).applyQuaternion(inverse);
  box.max.set(w / 2, h / 2, d / 2);
  box.min.copy(box.max).negate();
  if (box.containsPoint(local.origin)) return 0;
  return local.intersectBox(box, hit) ? hit.distanceTo(local.origin) : Infinity;
}

function obscured(w, point) {
  const eye = ray.origin;
  const steps = Math.ceil(eye.distanceTo(point) / 0.075);
  for (let j = 1; j < steps; j++) {
    const k = j / steps,
      y = eye.y + (point.y - eye.y) * k;
    if (
      w.block(
        eye.x + (point.x - eye.x) * k,
        eye.z + (point.z - eye.z) * k,
        y < 1.04,
        y + 0.012,
      )
    )
      return true;
  }
  return false;
}

export function target(g) {
  const { w, p } = g;
  if (p.hidden)
    return p.cover?.phase === "inside"
      ? { name: "Выйти", type: "hide" }
      : undefined;
  const cp = Math.cos(p.pitch);
  ray.origin.set(p.x, (p.eyeHeight ?? 1.49) + w.rise(p), p.z);
  ray.direction.set(
    -Math.sin(p.yaw) * cp,
    Math.sin(p.pitch),
    -Math.cos(p.yaw) * cp,
  );
  let best = Infinity,
    result;
  function offer(a, type, name, t) {
    if (t >= best) return;
    best = t;
    result = { a, type, name };
  }
  function rect(a, type, name, y, width, height, depth, range = reach) {
    if (dist(a, p) > range || w.walls(p, a)) return;
    pose.position.set(a.x, y, a.z);
    pose.rotation.set(0, 0, 0);
    offer(a, type, name, intersect(width, height, depth));
  }
  for (const a of Object.values(w.doors)) {
    if (dist(p, a) > 3.2) continue;
    const angle = a.swing ?? (a.open ? 1.54 : 0);
    pose.position.set(
      a.x + 0.92 * Math.sin(angle),
      1.2,
      a.z - 0.92 + 0.92 * Math.cos(angle),
    );
    pose.rotation.set(0, angle, 0);
    const t = intersect(0.23, 2.4, 1.84);
    if (t > reach || obscured(w, ray.at(t, hit))) continue;
    offer(
      a,
      "door",
      a.open
        ? "Закрыть"
        : a.lock === 1
          ? "Заклинено · монтировка"
          : a.lock
            ? "Нужна карта"
            : "Открыть",
      t,
    );
  }
  for (const a of w.hides) {
    if (p.x < a.x + 0.4 || Math.abs(p.z - a.z) > 0.73) continue;
    rect(
      a,
      "hide",
      a.table ? "Под стол" : "В шкаф",
      a.table ? 0.5 : 1.1,
      0.77,
      a.table ? 1 : 2.2,
      1.02,
      1.22,
    );
  }
  if (w.top && !g.signal) {
    rect(w.beacon, "beacon", "Передать сигнал", 1.14, 1.22, 1.36, 0.98, 1.46);
  }
  if (g.practice)
    for (const a of w.stations) {
      if (a.kind === "file")
        rect(a, "station", a.name, a.y, 0.68, 0.86, 0.17, 1.39);
      else if (a.kind === "journal")
        rect(a, "station", a.name, a.y, 0.48, 0.29, 0.55, 1.39);
      else rect(a, "station", a.name, a.y, 0.36, 0.38, 0.26, 1.39);
    }
  for (const a of w.items) {
    if (a.flight || a.spent || a.singleMatch || dist(p, a) > reach) continue;
    placeItem(pose, w, a);
    const s = shape(a),
      pad = 0.075;
    const t = intersect(s.w + pad * 2, s.h + pad * 2, s.d + pad * 2);
    if (t >= best || obscured(w, pose.position)) continue;
    offer(a, "item", a.cassette ? "Кассета" : catalog[a.id].name, t);
  }
  return result;
}
