import { storeItem } from "./inventory.js";
import { gesture } from "./gesture.js";
import { attach } from "../world/grid.js";
import { files } from "../data/files.js";
import { illuminated } from "./light.js";
import { catalog, lore, item } from "../data/items.js";
import { emit, trace } from "./base.js";

const key = "inhale-discoveries";
function read(k) {
  try {
    return JSON.parse(globalThis.localStorage?.getItem?.(k) || "null");
  } catch {
    return null;
  }
}
export function remember(g, items, notes = [], encounters = []) {
  if (g?.practice) return;
  const old = read(key) || { ids: [], notes: [] };
  const ids = new Set(old.ids),
    archive = new Set(old.notes);
  for (let id of items) if (catalog[id] && id !== 37) ids.add(id);
  for (let id of notes) if (lore[id]) archive.add(id);
  const seen = old.seen || {};
  const count = Object.keys(seen).length;
  for (const [type, floor] of encounters)
    if (files[type] && seen[type] == null) seen[type] = floor;
  const data = {
    seen,
    ids: [...ids].sort((a, b) => a - b),
    notes: [...archive],
  };
  if (
    count !== Object.keys(seen).length ||
    ids.size !== old.ids.length ||
    archive.size !== old.notes.length
  ) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      if (g) g.storageFailed = true;
    }
  }
  return data;
}
export function collection() {
  // Recover the inventory and notes of a run saved before discoveries were tracked.
  const saved = read("inhale");
  const ids = saved?.p?.bag?.map((a) => a.id) || [];
  if (saved?.p?.pack) ids.push(36);
  return remember(null, ids, saved?.archive);
}

export function recordEncounter(g, m) {
  if (g.practice || m.recorded) return;
  m.recorded = true;
  remember(g, [], [], [[m.type, g.floor]]);
}
export function basement() {
  const n = 13,
    grid = Array(n * n).fill(1),
    zone = Array(n * n).fill(-1),
    doors = {},
    free = [];
  for (let z = 2; z <= 8; z++)
    for (let x = 2; x <= 8; x++) {
      let i = z * n + x;
      grid[i] = 0;
      free.push(i);
      if (x === 5 && z === 5) zone[i] = 0;
      if (x === 5 && z === 6) zone[i] = 2;
      if (x === 2 && z < 5) zone[i] = 4;
      if (x === 2 && z > 5) zone[i] = 6;
    }
  for (let lock = 0; lock < 3; lock++) {
    let z = 7 - lock * 2,
      i = z * n + 9;
    grid[i] = grid[i + 1] = 0;
    doors[i] = { x: 18, z: z * 2, i, axis: 1, lock, open: false };
  }
  const benches = [
    [6.5, 12, 0, 10, "ОГОНЬ И СВЕТ"],
    [6.5, 6.7, 10, 10, "ОПТИКА И АПТЕЧКА"],
    [13.5, 6.7, 20, 7, "ПРОВИЗИЯ"],
    [13.5, 12, 27, 10, "ИНСТРУМЕНТЫ"],
  ];
  const solids = benches.map(([x, z]) => [x, z, 0.6, 2.19]);
  solids.push(
    [10, 14.4, 1.15, 0.45],
    [4, 10, 0.42, 0.42],
    [16, 10, 0.42, 0.42],
  );
  const w = attach({
    n,
    grid,
    zone,
    doors,
    free,
    start: n * 8 + 5,
    items: [],
    hides: [
      { x: 3.45, z: 14, table: false },
      { x: 3.45, z: 6, table: true },
    ],
    marks: [],
    fields: {},
    conduit: [],
    props: [],
    rooms: [],
    monsters: [],
    traps: [],
    thread: [],
    benches,
    stations: [],
  });
  const support = w.support;
  w.support = (x, z) =>
    support(x, z) ||
    (solids.some(
      ([cx, cz, a, b]) => Math.abs(x - cx) < a && Math.abs(z - cz) < b,
    )
      ? Math.abs(z - 10) < 0.42 && (x < 5 || x > 15)
        ? 3.26
        : 0.952
      : 0);
  return w;
}
export function prepareRoom(g) {
  const w = g.w,
    found = collection();
  g.archive = found.notes;
  g.samples = found.ids;
  g.seen = found.seen;
  g.t = 2;
  g.p.pitch = -0.24;
  w.stations.push(
    {
      x: 10,
      z: 14.65,
      y: 1.14,
      kind: "power",
      name: "Рубильник · дежурный свет",
    },
    { x: 10.82, z: 14.62, y: 1, kind: "journal", name: "Журнал записок" },
  );
  for (let [x, z, start, count] of w.benches) {
    for (let j = 0; j < count; j++) {
      const id = start + j;
      if (found.ids.includes(id))
        w.items.push(
          item(id, { exhibit: true, x, z: z + 1.89 - j * 0.42, y: 0.954 }),
        );
    }
  }
  for (let type = 0; type < 10; type++) {
    if (g.seen[type] != null)
      w.stations.push({
        x: 5.5 + type,
        z: 3.16,
        y: 1.48,
        type,
        kind: "file",
        name: "Досье №" + String(type + 1).padStart(2, "0"),
      });
  }
  trace(g, { x: 10, z: 10 }, "uv", 100, 120);
}
export function switchLights(g) {
  if (!g.practice) return;
  g.workLights = !g.workLights;
  emit(g, g.w.stations[0], "spring", 32, "Рубильник");
}
export function practiceAction(g, a) {
  const { p } = g;
  function message(text) {
    g.notice = text;
    g.until = g.t + 2.6;
  }
  if (a.kind === "power") {
    gesture(g, "reach");
    switchLights(g);
    return;
  }
  if (a.kind === "journal" && !g.archive.length)
    return message("Здесь будут храниться найденные записки");
  if (a.kind === "journal" || a.kind === "file") {
    if (!illuminated(g)) return message("Для чтения нужен свет · B");
    emit(g, a, "paper", 18, "Архив");
    if (a.kind === "journal") {
      g.entry = ((g.entry ?? -1) + 1) % g.archive.length;
      g.read = lore[g.archive[g.entry]];
    } else {
      g.dossier = a.type;
      g.read = files[a.type][2];
    }
    return;
  }
  let id = a.id,
    index = p.bag.findIndex((x) => x.id === id);
  if (id === 36 && p.pack) return message("Рюкзак уже надет");
  const sample = p.bag[index];
  const error = !sample && storeItem(p, item(id));
  if (error) return message(error);
  if (sample) {
    const { place, quick, autoQuick, returnTo } = sample;
    p.bag[index] = {
      ...item(id),
      place,
      quick,
      autoQuick,
      returnTo,
      on: place.area === "mask",
    };
  }
  const taken = sample ? p.bag[index] : p.bag.at(-1);
  gesture(g, "reach", taken.place.area === "right" ? taken : undefined);
  if (id === 11) trace(g, p, "uv", 100, 120);
  if (id === 15 || id === 16) {
    p.hp = 2;
    p.bleed = true;
    p.clean = false;
  }
  emit(g, a, catalog[id].mat, 12, "Образец");
  message(catalog[id].name + " · " + catalog[id].hint);
}
