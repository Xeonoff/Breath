import { organise } from "../core/inventory.js";
import { stairways, ductHalf, migrateStraightStair } from "./stairs.js";
import { doorHits } from "../entities/cover.js";
import { random, dist, clamp } from "../core/base.js";
// Follow open gallery cells backwards from the stair. Exclude the entrance
// apron from the entire run so even a cable from a side branch cannot cross it.
function cableRoute(w, r) {
  const { start, exit, extra, point, n, grid, doors, zone } = w;
  const entry = point(start),
    goal = point(exit),
    service = extra && point(extra);
  const toward = new Map([[exit, 0]]);
  let origin = exit,
    total = 0;
  for (const [i] of toward) {
    for (const k of [1, -1, n, -n]) {
      const j = i + k;
      if (
        grid[j] !== 0 ||
        doors[j] ||
        toward.has(j) ||
        (zone && zone[j] !== -1)
      )
        continue;
      const p = point(j),
        from = dist(p, entry);
      if (from <= 6 || (service && dist(p, service) <= 4)) continue;
      toward.set(j, i);
      const to = Math.min(dist(p, goal), service ? dist(p, service) : Infinity);
      if (to <= 6) continue;
      // Weighted reservoir sampling, symmetric about the two endpoints.
      const weight = (((from - 6) * (to - 6)) / (from + to)) ** 2;
      total += weight;
      if (r() * total < weight) origin = j;
    }
  }
  const route = [];
  for (let i = origin; i; i = toward.get(i)) route.push(point(i));
  return route;
}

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
    props = [];
  let id = (x, z) => z * n + x,
    point = (i) => ({ x: 2 * (i % n), z: 2 * Math.floor(i / n) }),
    start = id(2, n - 3),
    exit = id(n - 3, 2),
    top = floor === roof;
  function spans() {
    const axes = [2];
    while (n - 3 - axes.at(-1) > 7)
      axes.push(Math.min(n - 7, axes.at(-1) + 4 + Math.floor(r() * 4)));
    axes.push(n - 3);
    return axes;
  }
  const columns = spans(),
    rows = spans();
  let junctions = [];
  for (let z = 1; z < n - 1; z++)
    for (let x = 1; x < n - 1; x++) {
      if (top || columns.includes(x) || rows.includes(z)) grid[id(x, z)] = 0;
      if (columns.includes(x) && rows.includes(z)) junctions.push(id(x, z));
    }
  // Random spanning tree keeps at least one route independent of doors.
  let edges = [],
    parent = new Map(junctions.map((i) => [i, i]));
  function root(i) {
    while (parent.get(i) !== i) i = parent.get(i);
    return i;
  }
  for (let i of junctions) {
    let x = columns.indexOf(i % n),
      z = rows.indexOf(Math.floor(i / n));
    if (x > 0) edges.push([i, id(columns[x - 1], rows[z]), 1]);
    if (z > 0) edges.push([i, id(columns[x], rows[z - 1]), n]);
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
  const rooms = [],
    secured = new Set();
  for (let j = 1; j < rows.length; j++)
    for (let k = 1; k < columns.length; k++) {
      let x0 = columns[k - 1] + 1,
        x1 = columns[k] - 1,
        z0 = rows[j - 1] + 1,
        z1 = rows[j] - 1;
      if (top) {
        if (r() < 0.79)
          for (let x = x0; x < x1; x++)
            for (let z = z0; z < z1; z++) grid[id(x, z)] = 1;
        continue;
      }
      // Recess a whole partition before cutting openings. Opposite
      // recesses can form a 6 m hall. Never bridge a sealed corridor.
      const widen = (a, b, step) => {
        for (let i = a; i <= b; i += step) grid[i] = 0;
      };
      if (x1 - x0 >= 3 && r() < 0.57) {
        const side = r() < 0.5 ? x0 - 1 : x1 + 1;
        if (!grid[id(side, z0)] && !(side === 2 && j === rows.length - 1)) {
          const x = side < x0 ? x0++ : x1--;
          widen(id(x, z0), id(x, z1), n);
        }
      }
      if (z1 - z0 >= 3 && r() < 0.57) {
        const side = r() < 0.5 ? z0 - 1 : z1 + 1;
        if (!grid[id(columns[k - 1] + 1, side)]) {
          const z = side < z0 ? z0++ : z1--;
          widen(id(x0, z), id(x1, z), 1);
        }
      }
      const cx = Math.floor((x0 + x1) / 2),
        cz = Math.floor((z0 + z1) / 2),
        lock = r() < 0.24 ? 1 : r() < 0.18 ? 2 : 0;
      let type =
        rooms.length < 8 ? (rooms.length + floor) % 8 : Math.floor(r() * 8);
      for (let x = x0 + 1; x < x1; x++)
        for (let z = z0 + 1; z < z1; z++) {
          grid[id(x, z)] = 0;
          zone[id(x, z)] = type;
          if (lock) secured.add(id(x, z));
        }
      let i = id(cx, cz);
      rooms.push(i);
      // A locked room has a single breach in its entire perimeter.
      const door = id(x1, z0 + 1 + Math.floor(r() * (z1 - z0 - 1)));
      grid[door] = 0;
      doors[door] = {
        ...point(door),
        i: door,
        axis: 1,
        lock,
        open: false,
      };
      if (!lock) {
        const access = r();
        if (access < 0.55) grid[id(cx, z0)] = 2;
        else if (access < 0.78) grid[id(cx, z1)] = 0;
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
  const conduit = cableRoute(
    { start, exit, extra, point, n, grid, doors, zone },
    random(seed + floor * 31337),
  );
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
      if (
        !secured.has(i) &&
        i !== start + n &&
        (top || (i !== exit + 1 && i !== extra + 1))
      )
        free.push(i);
      if (r() < 0.13 && grid[i - 1] === 1)
        props.push({ ...point(i), x: point(i).x - 0.76 });
    }
  if (top) {
    // Service cabinets back onto roof machinery, with access on the east side.
    const candidates = free.filter(
      (i) =>
        grid[i - 1] === 1 &&
        !grid[i + 1] &&
        dist(point(i), point(exit)) > 6 &&
        dist(point(i), point(start)) > 6,
    );
    for (const i of candidates.sort(
      (a, b) => dist(point(a), point(exit)) - dist(point(b), point(exit)),
    )) {
      const a = point(i);
      if (hides.some((h) => dist(h, a) < 12)) continue;
      hides.push({ x: a.x - 0.61, z: a.z, table: hides.length === 1 });
      if (hides.length === 3) break;
    }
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
  // Navigation shares the same collision proxies as the player. Rebuilt on load.
  Object.defineProperty(w, "solids", { value: solids, configurable: true });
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
        ai: false,
        motionDebug: false,
        command: null,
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
      // Older plans no longer reproduce from the same seed. Keep their walls.
      w.bench = g.floor === 1 && !w.top;
      w.hides ??= [];
      w.props ??= [];
      delete w.signs;
    }
    const straightStairs = w.stairs?.length && w.stairs[0].side == null;
    attach(w);
    if (straightStairs) migrateStraightStair(g);
    if (!w.conduit?.length || w.index(w.conduit[0]) === w.start)
      w.conduit = cableRoute(
        { ...w, zone: null },
        random(g.seed + g.floor * 31337),
      );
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
