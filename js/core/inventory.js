import { item, lights } from "../data/items.js";

// A carried object has one physical location. Only pinned keys travel into storage.
export const grids = { pocket: [4, 2], bag: [4, 4] };
// Grid footprints are in cells. A compact object needs one unless listed.
const sizes = new Map();
for (const [w, h, ids] of [
  [1, 2, [2, 3, 4, 5, 7, 8, 11, 20, 23, 24, 26, 29, 33, 35]],
  [1, 3, [6, 21]],
  [1, 4, [27]],
  [2, 1, [19]],
  [2, 2, [13]],
  [2, 3, [36]],
])
  for (const id of ids) sizes.set(id, [w, h]);
export function dimensions(a, turned = a.place?.turned) {
  const [w, h] = sizes.get(a.id) ?? [1, 1];
  return turned ? [h, w] : [w, h];
}
export const at = (p, area) => p.bag.find((a) => a.place?.area === area);
export const bound = (p, n) => p.bag.find((a) => a.quick === n);
export const active = (p) => p.bag[p.slot] ?? p.bag[p.left];
const worn = { mask: 19, pack: 36 };
const hands = (area) => area === "left" || area === "right";
const burning = (a) => a.on && [3, 6].includes(a.id);
function available(p, a, d, skip) {
  const area = d.area;
  if (area === "right") return true;
  if (area === "left") return lights.includes(a.id);
  if (area in worn) return a.id === worn[area];
  if (!grids[area] || (area === "bag" && (!p.pack || a.id === 36)))
    return false;
  const [cols, rows] = grids[area],
    [w, h] = dimensions(a, d.turned ?? false);
  if (
    !Number.isInteger(d.x) ||
    !Number.isInteger(d.y) ||
    d.x < 0 ||
    d.y < 0 ||
    d.x + w > cols ||
    d.y + h > rows
  )
    return false;
  for (const other of p.bag) {
    const q = other.place;
    if (other === a || other === skip || q?.area !== area) continue;
    const [u, v] = dimensions(other);
    if (d.x < q.x + u && d.x + w > q.x && d.y < q.y + v && d.y + h > q.y)
      return false;
  }
  return true;
}
function space(p, a, skip) {
  for (const area of p.pack && skip?.place?.area !== "pack"
    ? ["pocket", "bag"]
    : ["pocket"]) {
    const [cols, rows] = grids[area];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        for (const turned of [false, true]) {
          const d = { area, x, y, turned };
          if (available(p, a, d, skip)) return d;
        }
  }
}
function sync(p) {
  p.slot = p.bag.findIndex((a) => a.place?.area === "right");
  p.left = p.bag.findIndex((a) => a.place?.area === "left");
  p.pack = !!at(p, "pack");
}
function assign(a, d) {
  if (hands(d.area)) {
    if (grids[a.place?.area]) a.returnTo = a.place;
  } else delete a.returnTo;
  a.place = d;
  if (d.area in worn || (a.autoQuick && !hands(d.area))) unbind(a);
  if (a.id === 19) a.on = d.area === "mask";
  if (lights.includes(a.id) && !hands(d.area)) a.on = false;
}
export function unbind(a) {
  delete a.quick;
  delete a.autoQuick;
}
export function bind(p, a, n) {
  if (
    !p.bag.includes(a) ||
    a.place?.area in worn ||
    !Number.isInteger(n) ||
    n < 1 ||
    n > 10
  )
    return;
  const b = bound(p, n);
  if (b === a && !a.autoQuick) return unbind(a);
  if (b && b !== a) {
    // Swapping two pinned keys is explicit. Never pass a temporary key
    // to the displaced object in a pocket.
    if (a.quick && !a.autoQuick && !b.autoQuick) b.quick = a.quick;
    else unbind(b);
  }
  delete a.autoQuick;
  a.quick = n;
}
// Run only on entering a hand, so clearing a held item survives redraws and saves.
function handShortcut(p, a) {
  if (a.quick || !hands(a.place.area)) return;
  for (let n = 1; n <= 4; n++)
    if (!bound(p, n)) {
      a.quick = n;
      a.autoQuick = true;
      return;
    }
}
export function organise(p) {
  if (p.bag.every((a) => a.place) && (!p.pack || at(p, "pack"))) {
    sync(p);
    return;
  }
  // Old saves only knew the two indices and a backpack flag. Keep excess
  // objects accessible for unpacking, without creating new storage slots.
  const right = p.bag[p.slot],
    left = p.bag[p.left];
  if (p.pack && !at(p, "pack"))
    p.bag.push(item(36, { place: { area: "pack" } }));
  for (const a of p.bag) {
    if (a.place) continue;
    let d;
    if (a.id === 19 && a.on && !at(p, "mask")) d = { area: "mask" };
    else if (a === right && !at(p, "right")) d = { area: "right" };
    else if ((a === left || a.on) && lights.includes(a.id) && !at(p, "left"))
      d = { area: "left" };
    else d = space(p, a);
    assign(a, d || { area: "overflow" });
    handShortcut(p, a);
  }
  sync(p);
}
export const packFull = (p, a) => a?.place?.area === "pack" && !!at(p, "bag");
const full = "Недостаточно места";
export const unload = "Сначала освободите рюкзак";
export function move(p, a, d, preview = false) {
  if (!a || (!p.bag.includes(a) && !preview)) return "Нет предмета";
  if (packFull(p, a) && d.area !== "pack") return unload;
  if (!available(p, a, d))
    return d.area === "left"
      ? "Только для освещения"
      : grids[d.area]
        ? full
        : "Не подходит";
  const b = !grids[d.area] && at(p, d.area);
  if (b === a) return;
  if (b && packFull(p, b)) return unload;
  let dest;
  if (b) {
    if (d.area === "right" && b.on && lights.includes(b.id) && !at(p, "left"))
      dest = { area: "left" };
    else {
      // Preserve the item's original footprint when cycling shortcuts. A
      // smaller item should not fragment the only space for a long tool.
      const source = a.place;
      if (hands(source?.area) && available(p, b, source, a)) dest = source;
      if (
        !dest &&
        hands(d.area) &&
        b.returnTo &&
        a.place?.area !== "pack" &&
        available(p, b, b.returnTo, a)
      )
        dest = b.returnTo;
      if (!dest && grids[source?.area]) {
        const [aw, ah] = dimensions(a),
          [bw, bh] = dimensions(b);
        if (aw * ah > bw * bh) dest = space(p, b);
      }
      if (!dest && source && available(p, b, source, a)) dest = source;
      dest ??= space(p, b, a);
    }
    if (!dest && d.area === "right" && lights.includes(b.id) && !at(p, "left"))
      dest = { area: "left" };
    if (!dest) return full;
  }
  if ((burning(a) && !hands(d.area)) || (b && burning(b) && !hands(dest.area)))
    return "Горящий предмет нужно держать в руке";
  if (!preview) {
    const entering = !hands(a.place?.area);
    const otherEntering = b && !hands(b.place.area);
    if (b) assign(b, dest);
    assign(a, d);
    if (entering) handShortcut(p, a);
    if (otherEntering) handShortcut(p, b);
    sync(p);
  }
}
export function stow(p, a) {
  if (packFull(p, a)) return unload;
  const d =
    a.returnTo && available(p, a, a.returnTo) ? a.returnTo : space(p, a);
  return d ? move(p, a, d) : full;
}

export function storeItem(p, a) {
  organise(p);
  let d = { area: "right" };
  if (at(p, "right")) {
    // Pickup never swaps a held item or extinguishes a live light.
    d = a.on && lights.includes(a.id) ? null : space(p, a);
    if (!d && a.id === 36 && !p.pack) d = { area: "pack" };
    if (!d && a.id === 19 && !at(p, "mask")) d = { area: "mask" };
    if (!d && lights.includes(a.id) && !at(p, "left")) d = { area: "left" };
    if (!d) return full;
  }
  p.bag.push(a);
  const error = move(p, a, d);
  if (error) {
    p.bag.pop();
    return error;
  }
}
export function remove(p, a) {
  const i = p.bag.indexOf(a);
  if (i < 0) return;
  p.bag.splice(i, 1);
  delete a.returnTo;
  delete a.place;
  unbind(a);
  sync(p);
}
