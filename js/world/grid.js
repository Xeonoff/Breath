import { organise } from "../core/inventory.js";
import { stairways, ductHalf } from "./stairs.js";
import { doorHits } from "../entities/cover.js";
import { random, dist, clamp } from "../core/base.js";
export function generate(seed, floor, roof) {
  let r = random(seed + floor * 98731),
    n = 24 + Math.floor(r() * 11),
    grid = Array(n * n).fill(1),
    zone = Array(n * n).fill(-1),
    doors = {},
    items = [],
    hides = [],
    marks = [],
    fields = {},
    conduit = [],
    props = [];
  let id = (x, z) => z * n + x,
    point = (i) => ({ x: 2 * (i % n), z: 2 * Math.floor(i / n) }),
    start = id(2, n - 3),
    exit = id(n - 3, 2),
    top = floor === roof;
  let axes = [2];
  while (n - 3 - axes.at(-1) > 7)
    // Reserve room for two opposite walls and at least one interior cell.
    axes.push(Math.min(n - 7, axes.at(-1) + 4 + Math.floor(r() * 3)));
  axes.push(n - 3);
  let junctions = [];
  for (let z = 1; z < n - 1; z++)
    for (let x = 1; x < n - 1; x++) {
      if (top || axes.includes(x) || axes.includes(z)) grid[id(x, z)] = 0;
      if (axes.includes(x) && axes.includes(z)) junctions.push(id(x, z));
    }
  // Random spanning tree keeps at least one route independent of doors.
  let edges = [],
    parent = new Map(junctions.map((i) => [i, i]));
  function root(i) {
    while (parent.get(i) !== i) i = parent.get(i);
    return i;
  }
  for (let i of junctions) {
    let x = axes.indexOf(i % n),
      z = axes.indexOf(Math.floor(i / n));
    if (x > 0) edges.push([i, id(axes[x - 1], axes[z]), 1]);
    if (z > 0) edges.push([i, id(axes[x], axes[z - 1]), n]);
  }
  for (let j = edges.length - 1; j > 0; j--) {
    let k = Math.floor(r() * (j + 1));
    [edges[j], edges[k]] = [edges[k], edges[j]];
  }
  if (!top)
    for (let [a, b, k] of edges) {
      if (root(a) !== root(b)) parent.set(root(a), root(b));
      else if (
        r() < 0.83 &&
        !(b === start && k === 1) &&
        !(a === start && k === n)
      )
        grid[b + k] = 1;
    }
  let rooms = [];
  for (let j = 1; j < axes.length; j++)
    for (let k = 1; k < axes.length; k++) {
      let x0 = axes[k - 1] + 1,
        x1 = axes[k] - 1,
        z0 = axes[j - 1] + 1,
        z1 = axes[j] - 1,
        cx = Math.floor((x0 + x1) / 2),
        cz = Math.floor((z0 + z1) / 2);
      if (top) {
        if (r() < 0.79)
          for (let x = x0; x < x1; x++)
            for (let z = z0; z < z1; z++) grid[id(x, z)] = 1;
        continue;
      }
      let type =
        rooms.length < 8 ? (rooms.length + floor) % 8 : Math.floor(r() * 8);
      for (let x = x0 + 1; x < x1; x++)
        for (let z = z0 + 1; z < z1; z++) {
          grid[id(x, z)] = 0;
          zone[id(x, z)] = type;
        }
      let i = id(cx, cz);
      rooms.push(i);
      grid[id(cx, z1)] = 0;
      let door = id(x1, cz);
      grid[door] = 0;
      doors[door] = {
        ...point(door),
        i: door,
        axis: 1,
        lock: r() < 0.24 ? 1 : r() < 0.18 ? 2 : 0,
        open: false,
      };
      if (r() < 0.45) {
        grid[id(cx, z0)] = 2;
      }
      if (x1 - x0 >= 3)
        hides.push({
          ...point(id(x0 + 1, cz)),
          x: 2 * (x0 + 1) - 0.61,
          table: r() < 0.5,
        });
      if (type === 7) marks.push({ ...point(i), uv: true, text: "ОНИ СЛЫШАТ" });
    }
  let extra = top ? 0 : id(n - 3, n - 3);
  let toward = new Map([[exit, 0]]);
  for (let [i] of toward)
    for (let k of [1, -1, n, -n])
      if (grid[i + k] === 0 && !doors[i + k] && !toward.has(i + k))
        toward.set(i + k, -k);
  // An old cable run links the incoming switchboard with the stairwell.
  for (let i = start; toward.has(i); i += toward.get(i)) {
    conduit.push(point(i));
    if (i === exit) break;
  }
  if (!top) {
    let { x, z } = point(start);
    hides.push(
      { x: x - 0.61, z: z - 3.94, table: false },
      { x: x - 0.61, z: z - 6, table: true },
    );
  }
  for (let i of junctions) {
    if (!top && i !== start && i !== exit) {
      let type = Math.floor(r() * 8);
      for (let k = 1; k <= 3; k++)
        if (!grid[i + k] && (i % n) + k < n - 1) zone[i + k] = type;
    }
  }
  let free = [];
  for (let i = 0; i < grid.length; i++)
    if (!grid[i] && !doors[i] && i !== exit && i !== start) {
      if (i !== start + n && (top || (i !== exit + 1 && i !== extra + 1)))
        free.push(i);
      if (r() < 0.13 && grid[i - 1] === 1)
        props.push({ ...point(i), x: point(i).x - 0.76 });
    }
  let w = {
    n,
    grid,
    zone,
    doors,
    items,
    hides,
    marks,
    fields,
    conduit,
    bench: floor === 1 && !top,
    props: props.filter(
      (a) =>
        !hides.some((h) => dist(h, a) < 1.15) && dist(point(start), a) > 2.5,
    ),
    start,
    exit,
    top,
    free,
    rooms,
    extra,
    junctions,
    monsters: [],
    traps: [],
    thread: [],
    photos: [],
    beacon: top ? point(exit) : null,
  };
  return attach(w);
}
export function attach(w) {
  let { n, grid, doors } = w;
  w.point = (i) => ({ x: 2 * (i % n), z: 2 * Math.floor(i / n) });
  // Some older seeds placed a door and a duct in the same cell.
  for (const d of Object.values(doors)) if (grid[d.i] === 2) grid[d.i] = 0;
  stairways(w);
  if (!w.benches) w.props = w.props.filter((a) => w.index(a) !== w.start + n);
  // Keep the entire collision footprint clear of the low ceiling before rising.
  const half = 0.22;
  w.vent = ({ x, z }) => {
    if (x > 2 * n - 3 - half) return false;
    const left = Math.round((x - half) / 2),
      right = Math.round((x + half) / 2);
    const near = n * Math.round((z - half) / 2),
      far = n * Math.round((z + half) / 2);
    return (
      grid[near + left] === 2 ||
      grid[near + right] === 2 ||
      grid[far + left] === 2 ||
      grid[far + right] === 2
    );
  };
  const leaves = Object.values(doors);
  const solids = w.props.map((a) => [a.x, a.z, 0.238, 0.35, 0.72]);
  for (let a of w.hides)
    solids.push([a.x, a.z, 0.38, 0.53, a.table ? 0.89 : 2.2]);
  if (w.bench) {
    let a = w.point(w.start);
    solids.push([a.x + 0.73, a.z - 2, 0.29, 1.41, 0.784]);
  }
  if (!w.top && !w.benches) {
    const { x, z } = w.point(w.start);
    solids.push([x - 0.84, z - 1.55, 0.156, 0.47, 3.25]);
  }
  w.bays = [];
  for (let i of w.rooms) {
    let k = i;
    while (w.zone[k - n] === w.zone[i] && grid[k - n] === 0) k -= n;
    const { x, z } = w.point(k);
    const type = w.zone[i];
    if (
      grid[k - n] === 2 ||
      w.hides.some((a) => Math.hypot(a.x - x, a.z - z + 0.81) < 1.26)
    )
      continue;
    w.bays.push({ x, z: z - 0.81, type });
    if (![6, 7].includes(type))
      solids.push([
        x,
        z - 0.81,
        0.718,
        0.205,
        [0, 3, 4].includes(type) ? 3.25 : 2.36,
      ]);
  }
  w.support = (x, z) => {
    for (let i = 0; i < solids.length; i++) {
      const b = solids[i];
      if (Math.abs(x - b[0]) < b[2] && Math.abs(z - b[1]) < b[3]) return b[4];
    }
    return 0;
  };
  w.block = (x, z, crouch = false, height = 0) => {
    let i = w.cell(x, z);
    return (
      grid[i] === 1 ||
      grid[i] === undefined ||
      (grid[i] === 2 && (!crouch || Math.abs(x - 2 * (i % n)) > ductHalf)) ||
      w.stairWall(x, z, height || (crouch ? 1.02 : 1.85)) ||
      w.support(x, z) > height ||
      leaves.some(
        (d) =>
          Math.abs(x - d.x) < 2 && Math.abs(z - d.z) < 1.1 && doorHits(d, x, z),
      )
    );
  };
  w.move = (p, x, z) => {
    let ok = (a, b) => {
      for (let dx of [-half, half])
        for (let dz of [-half, half])
          if (w.block(a + dx, b + dz, p.crouch)) return false;
      return true;
    };
    if (ok(p.x + x, p.z)) p.x += x;
    if (ok(p.x, p.z + z)) p.z += z;
  };
  w.walls = (a, b) => {
    let cells = Math.ceil(dist(a, b) * 2),
      count = 0,
      last = -1;
    for (let s = 1; s < cells; s++) {
      let i = w.cell(
        a.x + ((b.x - a.x) * s) / cells,
        a.z + ((b.z - a.z) * s) / cells,
      );
      if (
        i !== last &&
        (i < 0 || grid[i] === 1 || (doors[i] && !doors[i].open))
      )
        count++;
      last = i;
    }
    return count;
  };
  return w;
}
export function save(g) {
  if (!g || g.end || g.practice) return;
  try {
    localStorage.setItem(
      "inhale",
      JSON.stringify({
        ...g,
        inv: false,
        photo: null,
        read: null,
        dossier: null,
        action: null,
        caption: null,
      }),
    );
  } catch {
    g.notice = "Память заполнена";
  }
}
export function restore() {
  let g = JSON.parse(localStorage.getItem("inhale"));
  if (g) {
    const w = g.w;
    if (!w.conduit) {
      // Upgrade pre-workshop saves in place, preserving opened doors and collected loot.
      const plan = generate(g.seed, g.floor, g.roof);
      for (const k of ["bench", "conduit", "hides", "props"]) w[k] = plan[k];
      delete w.signs;
    }
    attach(w);
    const p = g.p;
    g.inv = false;
    g.photo = null;
    organise(p);
    if (w.vent(p)) {
      const cx = 2 * Math.round(p.x / 2),
        limit = ductHalf - 0.225;
      p.x = clamp(p.x, cx - limit, cx + limit);
    }
    // A legacy save may be standing in the new service door or its jamb.
    const gate = w.doors[w.extra + 1];
    if (
      gate &&
      !gate.open &&
      !gate.swing &&
      Math.abs(p.x - gate.x) < 0.34 &&
      Math.abs(p.z - gate.z) < 1.22
    )
      p.x = gate.x - 0.39;
    if (!g.p.cover) {
      g.p.hidden = false;
      if (w.support(g.p.x, g.p.z)) Object.assign(g.p, w.point(w.index(g.p)));
    }
  }
  return g;
}
