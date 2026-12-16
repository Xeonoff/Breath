import {
  active,
  at,
  bind,
  bound,
  dimensions,
  grids,
  move,
  organise,
  stow,
  unbind,
} from "../core/inventory.js";
import { catalog, lights, lore } from "../data/items.js";
import { shape } from "../data/shapes.js";
import { illuminated } from "../core/light.js";
import { act, notice } from "../core/game.js";
import { emit } from "../core/base.js";
import { use, toss } from "../entities/loot.js";
import { icon } from "../render/icons.js";
import { files } from "../data/files.js";

const paths = {
  gear: "M6 6h12l2 5v10H4V11z M9 6V3h6v3 M4 11h16M8 11v4m8-4v4",
  health: "M3 5h18v15H3z M9 5V3h6v2 M12 9v7m-3.5-3.5h7",
  folder: "M2 6v14h20V7H10L8 4H2z M2 10h20",
  left: "M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v7q0 3-3 6H9l-6-8q0-3 3-1l2 2z",
  mask: "M3 7l9-4 9 4v7l-4 5-5 2-5-2-4-5z M3 9l5 2 4-2 4 2 5-2 M9 17v-3h6v3z",
  pocket: "M4 4h16v13l-8 4-8-4z M4 8h16 M12 11v1",
  fast: "M13 2L5 14h6l-1 8 9-12h-7z",
  water: "M12 2C10 6 5 11 5 15a7 7 0 1 0 14 0c0-4-5-9-7-13zM8 15q0 3 3 3",
  food: "M5 3v6q0 3 3 3t3-3V3M8 3v18M18 3q-4 2-4 11h4m0-11v18",
  pulse: "M2 12h5l3-7 4 14 3-7h5",
  pack: "M6 7V5l3-2h6l3 2v2m-11 0h10q3 0 3 4v10H4V11q0-4 3-4z M8 21v-8h8v8M4 11h16",
};
const symbol = (k) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true" class="i-' +
  k +
  '"><path d="' +
  paths[k === "right" ? "left" : k] +
  '"/></svg>';
const pad = (n) => String(n).padStart(2, "0");
const tabs = { gear: "Снаряжение", health: "Здоровье", folder: "Архив" };
const sockets = {
  left: "Левая рука",
  right: "Правая рука",
  mask: "Маска",
  pack: "Рюкзак",
};
const label = (k, name, end = "") =>
  `<div class="inv-label">${symbol(k)}${name}<span>${end}</span></div>`;
const keycap = (s) => `<kbd>${s}</kbd>`;
const number = (k) =>
  /^(Digit|Numpad)\d$/.test(k) ? Number(k.at(-1)) || 10 : null;
const shortcut = (n) => (n === 10 ? 0 : n);
function clearButton(a, detail = false) {
  if (!a?.quick) return "";
  const key = shortcut(a.quick);
  const title = `Убрать из быстрого доступа · ${catalog[a.id].name} (${key}) · Del`;
  return `<button class="clear-key" data-unbind="${a.quick}" title="${title}" aria-label="${title}">${detail ? keycap(key) : ""}×</button>`;
}
let root,
  game,
  closePanel,
  tab,
  chosen,
  last,
  drag,
  message,
  messageEnd,
  opened,
  previousClick,
  press;
const picture = (a, turn = false) =>
  `<img draggable="false" class="mesh ${turn ? "turn" : ""}" alt="" src="${icon(a.id)}">`;
function cell(a, content, attr = "", kind = "") {
  const i = game.p.bag.indexOf(a);
  const hint =
    kind === "quick" && a
      ? a.autoQuick
        ? " · Пока в руке"
        : " · Закреплено"
      : "";
  return `<button class="slot ${kind} ${a && a === chosen ? "pick" : ""}" ${attr} ${a ? 'data-item="' + i + '" title="' + catalog[a.id].name + hint + '"' : ""}>${content}${a?.on ? '<b class="powered"></b>' : ""}</button>`;
}
function tile(a) {
  const [w, h] = dimensions(a),
    { x, y, turned } = a.place;
  return cell(
    a,
    picture(a, turned) + (a.quick ? keycap(shortcut(a.quick)) : ""),
    `style="grid-area:${y + 1}/${x + 1}/span ${h}/span ${w};--span:${Math.max(w, h)}"`,
    "tile",
  );
}
function grid(area, name) {
  const [cols, rows] = grids[area],
    list = game.p.bag.filter((a) => a.place.area === area);
  const count = list.reduce((n, a) => {
    const [w, h] = dimensions(a);
    return n + w * h;
  }, 0);
  return `${label(area === "bag" ? "pack" : area, name, count + " / " + cols * rows)}<div class="cells" data-grid="${area}" style="--cols:${cols};--rows:${rows}">${Array.from({ length: cols * rows }, (_, i) => '<i style="grid-area:' + (1 + Math.floor(i / cols)) + "/" + (1 + (i % cols)) + '"></i>').join("")}${list.map(tile).join("")}</div>`;
}
function equipment() {
  const p = game.p;
  const gear = Object.entries(sockets)
    .map(([k, name]) => {
      const a = at(p, k);
      return cell(
        a,
        `<small>${name}</small>${a?.quick > 4 ? keycap(shortcut(a.quick)) : ""}${a ? picture(a) : symbol(k)}<span>${a ? (k === "mask" ? "Надета" : k === "pack" ? "Надет" : catalog[a.id].name) : k === "left" ? "Освещение" : k === "right" ? "Активный предмет" : ""}</span>`,
        `data-equip="${k}"`,
        "socket",
      );
    })
    .join("");
  const hot = [1, 2, 3, 4]
    .map((n) => {
      const a = bound(p, n);
      const slot = cell(
        a,
        keycap(n) + (a ? picture(a) : ""),
        `data-quick="${n}" aria-label="Быстрый слот ${n}"`,
        "quick",
      );
      return `<div class="hot-slot">${slot}${clearButton(a)}</div>`;
    })
    .join("");
  const extra = p.bag.filter((a) => a.place.area === "overflow");
  return `<div class="gear-page">
    <div>${label("gear", "Экипировка")}<div class="sockets">${gear}</div>
    ${label("fast", "Быстрый доступ")}<div class="hotbar">${hot}</div></div>
    <div>${grid("pocket", "Карманы")}${p.pack ? grid("bag", "Рюкзак") : label("pack", "Рюкзак") + '<div class="no-bag" data-equip="pack">' + symbol("pack") + "Рюкзак не надет</div>"}
    ${extra.length ? label("pocket", "Из сохранения", extra.length) + '<div class="hotbar">' + extra.map((a) => cell(a, picture(a))).join("") + "</div>" : ""}</div>
    <div class="inspect">${detail(chosen)}</div>
  </div>`;
}
function detail(a) {
  if (!a)
    return `<div class="plate vacant">${symbol("pocket")}</div><h2>Пусто</h2><p>Вещи появятся здесь после подбора.</p>`;
  const info = catalog[a.id],
    [w, h] = dimensions(a),
    area = a.place.area;
  const held = area === "left" || area === "right",
    worn = area === "mask" || area === "pack";
  const action = (id, k, name) =>
    `<button data-do="${id}">${keycap(k)}${name}</button>`;
  const remaining =
    info.max > 1
      ? `<div class="resource"><i style="width:${Math.min(100, (a.q / info.max) * 100)}%"></i></div><small>${Math.ceil(a.q)} / ${info.max}</small>`
      : "";
  let useLabel = worn
    ? "Снять"
    : [19, 36].includes(a.id)
      ? "Надеть"
      : lights.includes(a.id)
        ? a.on
          ? [3, 6].includes(a.id)
            ? "Использовать"
            : a.id <= 2
              ? "Погасить"
              : "Выключить"
          : a.id === 5 && !a.q
            ? "Завести"
            : a.id <= 2 || a.id === 6
              ? "Зажечь"
              : "Включить"
        : a.id >= 15 && a.id <= 26 && a.id !== 25 && !a.open
          ? "Вскрыть"
          : "Использовать";
  return `<div class="plate"><small>№ ${pad(a.id + 1)}</small>${picture(a)}${clearButton(a, true)}</div>
  <h2>${info.name}</h2><div class="spec">${w} × ${h}　/　${Math.round(shape(a).mass * 1000)} г${a.open ? "　/　вскрыто" : ""}</div>
  <p>${info.hint}</p><div class="charge">${remaining}</div>
  <div class="item-actions">${action("use", "ПКМ", useLabel)}
  ${action("take", "E", held ? "Убрать" : "В правую руку")}
  ${lights.includes(a.id) && area !== "left" ? action("left", "L", "В левую руку") : ""}
  ${grids[area] && w !== h ? action("rotate", "R", "Повернуть") : ""}
  ${action("drop", "G", "Бросить")}</div>`;
}
function health() {
  const { p, t } = game;
  const list = [];
  if (p.bleed) list.push("Кровотечение");
  if (p.dizzy > 0) list.push("Головокружение");
  if (p.exhaust) list.push("Истощение");
  if (p.food < 25) list.push("Голод");
  if (p.water < 25) list.push("Обезвоживание");
  if (p.hp < 3) list.push("Ранение");
  const effects = Object.entries({
    pain: "Обезболивание",
    rush: "Адреналин",
    tea: "Тепло",
    caffeine: "Кофеин",
    sugar: "Сахар",
  }).filter(([k]) => p[k] > t);
  const stat = (k, title, val, alert) =>
    `<div class="stat ${alert ? "bad" : ""}">${label(k, title, Math.round(val) + " %")}<div class="resource"><i style="width:${val}%"></i></div></div>`;
  return `<div class="health-page"><div>${label("pulse", "Состояние", Math.round(p.bpm) + " уд/мин")}<h2 class="${list.length ? "bad" : ""}">${list.shift() || "Стабильно"}</h2>
 <p>${list.join(" · ")}</p>${effects.map(([k, name]) => "<p>" + name + "　" + Math.ceil(p[k] - t) + " с</p>").join("")}
 </div><div>${stat("health", "Здоровье", (p.hp * 100) / 3, p.hp < 2)}${stat("food", "Голод", 100 - p.food, p.food < 25)}${stat("water", "Жажда", 100 - p.water, p.water < 25)}${stat("fast", "Выносливость", p.stamina * 100, p.exhaust)}</div></div>`;
}
function folder() {
  const notes = game.archive || [],
    photos = game.photos || [];
  const sheets = notes
    .map(
      (n, i) =>
        `<button data-note="${i}"><strong>${pad(n + 1)}</strong><div>${game.p.lit ? lore[n] : "Записка"}</div><span>↗</span></button>`,
    )
    .join("");
  const prints = photos
    .map(
      (a, i) =>
        `<button data-photo="${i}"><img alt="" src="${a.src}" style="visibility:${a.ready > game.t ? "hidden" : "visible"}"><small>${pad(i + 1)}　${a.ready > game.t ? "Проявка" : "Этаж " + pad(a.floor)}</small></button>`,
    )
    .join("");
  return `<div class="files-page"><div>${label("folder", "Записки", notes.length)}${sheets || "<p>Нет записок</p>"}</div><div>${label("folder", "Снимки", photos.length)}<div class="prints">${prints || "<p>Нет снимков</p>"}</div></div></div>`;
}
function paper(g) {
  if (g.read) {
    const i = g.dossier;
    if (i != null) {
      const [name, sense, text, tip] = files[i];
      return `<article class="dossier"><small>КОМБИНАТ №9　　 ОТДЕЛ НАБЛЮДЕНИЙ　　 ДЕЛО ${pad(i + 1)}</small><hr><h1>${name.toUpperCase()}</h1><b>${sense}　 /　 ПЕРВАЯ ВСТРЕЧА · ЭТАЖ ${pad(g.seen[i])}</b><p>${text}</p><div>${tip}</div><hr><small>R　 ПРОСЛУШАТЬ　　 E / F　 ЗАКРЫТЬ</small></article>`;
    }
    return `<article>КОМБИНАТ №9　 /　 АРХИВ<hr><p>${g.read}</p><button data-do="back">E　 ЗАКРЫТЬ</button></article>`;
  }
  const a = g.photos[g.photo];
  return `<article><img src="${a.src}"><br>ЭТАЖ ${pad(a.floor)}　 <span></span>　 P далее · R трясти · <button data-do="back">Tab назад</button></article>`;
}
function panel() {
  const header = Object.entries(tabs)
    .map(
      ([k, title]) =>
        `<button data-tab="${k}" aria-pressed="${tab === k}">${symbol(k)}${title}</button>`,
    )
    .join("");
  return `<section class="kit" data-page="${tab}"><nav>${header}<button data-do="close" aria-label="Закрыть">${keycap("Tab")} ×</button></nav>
 <div class="kit-body">${tab === "gear" ? equipment() : tab === "health" ? health() : folder()}</div>
 <div class="inv-foot"><span></span><small>КОМБИНАТ №9</small></div></section>`;
}
function show(text) {
  message = text;
  messageEnd = game.t + 2.3;
}
function stopDrag() {
  press = null;
  drag?.ghost?.remove();
  root
    ?.querySelectorAll(".can,.cannot")
    .forEach((el) => el.classList.remove("can", "cannot"));
  drag = null;
}
export function hideInventory() {
  stopDrag();
  opened = false;
  last = null;
  previousClick = null;
  if (root) {
    root.hidden = true;
    root.replaceChildren();
  }
}
function choose(a) {
  chosen = a;
  last = null;
}
function open(g) {
  game = g;
  organise(g.p);
  choose(active(g.p) || g.p.bag[0]);
  tab = "gear";
  message = null;
  opened = true;
}
export function drawInventory(g) {
  if (g.read && !g.p.lit) {
    g.dossier = null;
    g.read = null;
    notice(g, "Слишком темно для чтения");
  }
  if (!g.inv && !g.read && g.photo == null) {
    if (root && !root.hidden) hideInventory();
    return;
  }
  if (!opened || game !== g) open(g);
  if (!root) listen();
  root.hidden = false;
  if (chosen && !g.p.bag.includes(chosen)) choose(active(g.p) || g.p.bag[0]);
  const p = g.p;
  const signature =
    g.read ||
    (g.photo != null
      ? "photo" + g.photo
      : tab === "health"
        ? [tab, Math.floor(g.t * 3)].join()
        : tab === "folder"
          ? [
              tab,
              p.lit,
              g.archive?.length,
              g.photos?.map((a) => a.ready > g.t),
            ].join()
          : [
              tab,
              p.bag.map((a) => [
                a.id,
                a.place.area,
                a.place.x,
                a.place.y,
                a.place.turned,
                a.quick,
                a.autoQuick,
                a.open,
                a.on,
              ]),
              p.bag.indexOf(chosen),
            ].join());
  if (last !== signature && !drag) {
    const prev = root.querySelector(".kit");
    const scroll =
      prev?.dataset.page === tab
        ? prev.querySelector(".kit-body").scrollTop
        : 0;
    if (
      !g.read &&
      g.photo == null &&
      prev?.dataset.page === "health" &&
      tab === "health"
    ) {
      prev.querySelector(".health-page").outerHTML = health();
    } else root.innerHTML = g.read || g.photo != null ? paper(g) : panel();
    if (scroll) root.querySelector(".kit-body")?.scrollTo(0, scroll);
    last = signature;
  }
  if (g.photo != null) {
    const a = g.photos[g.photo];
    root.querySelector("img").style.opacity = Math.max(
      0.025,
      1 - (a.ready - g.t) / 20,
    );
    root.querySelector("span").textContent =
      a.ready > g.t ? "ПРОЯВКА" : "ГОТОВО";
  }
  if (g.read || g.photo != null) return;
  const bar = root.querySelector(".charge i");
  if (bar && chosen) {
    const max = catalog[chosen.id].max;
    bar.style.width = Math.min(100, (chosen.q / max) * 100) + "%";
    root.querySelector(".charge small").textContent =
      Math.ceil(chosen.q) + " / " + max;
  }
  const foot = root.querySelector(".inv-foot span");
  const hint =
    tab === "gear"
      ? "Перетащить · ЛКМ　 Повернуть · R　 Назначить · Shift + цифра"
      : tab === "folder"
        ? "N　Записки　　 P　Снимки"
        : "";
  const text = g.action
    ? "Действие · " + Math.ceil(g.action.end - g.t) + " с"
    : message && messageEnd > g.t
      ? message
      : g.until > g.t
        ? g.notice
        : hint;
  if (foot && foot.textContent !== text) foot.textContent = text;
}

function note(i) {
  if (!illuminated(game)) return show("Для чтения нужен свет");
  game.entry = i;
  game.read = lore[game.archive[i]];
}
function command(cmd, a = chosen, slow = false) {
  const g = game,
    { p } = g;
  if (cmd === "close") return closePanel();
  if (cmd === "back") {
    g.read = null;
    g.dossier = null;
    g.photo = null;
    return;
  }
  if (!a || g.action || !p.bag.includes(a)) return;
  let error;
  const area = a.place.area;
  if (cmd === "unbind" && a.quick) {
    unbind(a);
    return show("Убрано из быстрого доступа");
  }
  if (cmd === "use") {
    if (area === "pack" || area === "mask") error = stow(p, a);
    else if (area === "left") use(g, slow, true, undefined, a);
    else {
      if (area !== "right") error = move(p, a, { area: "right" });
      if (!error) act(g, slow, "use");
    }
  }
  if (cmd === "take")
    error = ["left", "right"].includes(area)
      ? stow(p, a)
      : move(p, a, { area: "right" });
  if (cmd === "equip") error = move(p, a, { area: "right" });
  if (cmd === "rotate" && grids[area]) {
    const turned = !a.place.turned,
      [w, h] = dimensions(a, turned),
      [cols, rows] = grids[area];
    error = move(p, a, {
      area,
      x: Math.min(cols - w, a.place.x),
      y: Math.min(rows - h, a.place.y),
      turned,
    });
  }
  if (cmd === "left") error = move(p, a, { area: "left" });
  if (cmd === "drop") {
    if (p.hidden) error = "Сначала выйдите из укрытия";
    else toss(g, false, a);
  }
  if (error) show(error);
}
function assignQuick(a, n) {
  if (["pack", "mask"].includes(a.place.area))
    return show("Сначала снимите снаряжение");
  bind(game.p, a, n);
  show(a.quick ? "Закреплено · " + shortcut(n) : "Убрано из быстрого доступа");
}
function dropTarget(x, y) {
  const el = document.elementFromPoint(x, y);
  const grid = el?.closest("[data-grid]"),
    socket = el?.closest("[data-equip]"),
    quick = el?.closest("[data-quick]");
  if (quick) return { el: quick, n: +quick.dataset.quick };
  if (socket) return { el: socket, d: { area: socket.dataset.equip } };
  if (!grid) return {};
  const area = grid.dataset.grid,
    rect = grid.getBoundingClientRect();
  const [cols, rows] = grids[area],
    [w, h] = dimensions(drag.a, drag.turned);
  const u =
    Math.floor(((x - rect.left) * cols) / rect.width) - Math.floor(drag.rx * w);
  const v =
    Math.floor(((y - rect.top) * rows) / rect.height) - Math.floor(drag.ry * h);
  const cells = [...grid.querySelectorAll("i")].filter(
    (_, i) =>
      i % cols >= u &&
      i % cols < u + w &&
      Math.floor(i / cols) >= v &&
      Math.floor(i / cols) < v + h,
  );
  return { cells, d: { area, x: u, y: v, turned: drag.turned } };
}
function hover(x, y) {
  const { a, turned } = drag;
  drag.x = x;
  drag.y = y;
  if (!drag.ghost) {
    if (Math.hypot(x - drag.startX, y - drag.startY) < 5) return;
    drag.ghost = document.createElement("div");
    drag.ghost.className = "carry";
    root.append(drag.ghost);
  }
  const [w, h] = dimensions(a, turned),
    size = root.querySelector(".cells").getBoundingClientRect().width / 4;
  const ghost = drag.ghost;
  if (!ghost.firstChild) ghost.innerHTML = picture(a);
  ghost.firstChild.classList.toggle("turn", turned);
  ghost.style.cssText = `width:${w * size}px;height:${h * size}px;left:${x - drag.rx * w * size}px;top:${y - drag.ry * h * size}px;--span:${Math.max(w, h)};--unit:${size}px`;
  root
    .querySelectorAll(".can,.cannot")
    .forEach((el) => el.classList.remove("can", "cannot"));
  const { el, cells, d } = dropTarget(x, y);
  const bad = d
    ? move(game.p, a, d, true)
    : ["pack", "mask"].includes(a.place.area);
  for (const target of cells || [el])
    target?.classList.add(bad ? "cannot" : "can");
}
function listen() {
  root = document.querySelector("#overlay");
  root.addEventListener("pointerdown", (e) => {
    if (
      !game.inv ||
      drag ||
      game.read ||
      game.photo != null ||
      tab !== "gear" ||
      game.action
    )
      return;
    if (e.target.closest("[data-unbind]")) return;
    const el = e.target.closest("[data-item]"),
      a = game.p.bag[el?.dataset.item];
    if (e.button === 2) {
      if (a && a !== chosen) choose(a);
      press = { a: chosen, t: game.t };
      return;
    }
    if (e.button !== 0 || !a) return;
    const rect = el.getBoundingClientRect(),
      tile = el.classList.contains("tile");
    drag = {
      a,
      startX: e.clientX,
      startY: e.clientY,
      turned: !!a.place.turned,
      rx: tile ? (e.clientX - rect.left) / rect.width : 0.48,
      ry: tile ? (e.clientY - rect.top) / rect.height : 0.48,
    };
    e.preventDefault();
  });
  window.addEventListener("pointermove", (e) => {
    if (drag) hover(e.clientX, e.clientY);
  });
  window.addEventListener("pointerup", (e) => {
    if (e.button === 2 && press) {
      const down = press;
      press = null;
      const under = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest("[data-item]");
      if (under && game.p.bag[under.dataset.item] !== down.a) return;
      if (
        game.inv &&
        chosen === down.a &&
        tab === "gear" &&
        !game.read &&
        game.photo == null
      )
        command("use", down.a, game.t - down.t >= 0.6);
      return;
    }
    if (!drag || e.button !== 0) return;
    const { a, ghost } = drag;
    if (ghost) {
      const { d, n } = dropTarget(e.clientX, e.clientY);
      if (n && (a.quick !== n || a.autoQuick)) assignQuick(a, n);
      if (d) {
        const error = move(game.p, a, d);
        if (error) show(error);
      }
      choose(a);
      // A synthetic click may target the common ancestor after a drop.
      root.addEventListener("click", cancelClick, {
        once: true,
        capture: true,
      });
      setTimeout(() => root.removeEventListener("click", cancelClick, true), 0);
    }
    stopDrag();
  });
  function cancelClick(e) {
    e.stopImmediatePropagation();
  }
  window.addEventListener("pointercancel", stopDrag);
  window.addEventListener("blur", stopDrag);
  root.addEventListener("click", (e) => {
    if (!game.inv) return;
    const b = e.target.closest("button");
    if (!b) return;
    const data = b.dataset;
    if (data.unbind)
      return command("unbind", bound(game.p, +data.unbind) ?? null);
    if (data.do) return command(data.do);
    if (data.tab) {
      tab = data.tab;
      message = null;
      return;
    }
    if (data.note != null) return note(+data.note);
    if (data.photo != null) {
      game.photo = +data.photo;
      return;
    }
    const a = game.p.bag[data.item];
    if (a && a !== chosen) choose(a);
    if (game.action) return;
    if (data.quick) {
      if (a) command("equip", a);
      else if (chosen) assignQuick(chosen, +data.quick);
    } else if (!a && data.equip && chosen) {
      const error = move(game.p, chosen, { area: data.equip });
      if (error) show(error);
    } else if (a) {
      if (previousClick?.a === a && e.timeStamp - previousClick.t < 350) {
        command("take");
        previousClick = null;
      } else previousClick = { a, t: e.timeStamp };
    }
  });
}
export function bagKey(g, k, shift, toggle) {
  const p = g.p,
    n = number(k);
  if (press) press = null;
  closePanel = () => toggle(false);
  if (g.read) {
    if (k === "KeyR" && g.dossier != null)
      emit(g, p, "v" + g.dossier, 50, "Запись");
    if (["KeyE", "KeyF", "Tab", "Escape"].includes(k)) {
      g.read = null;
      g.dossier = null;
    }
    return true;
  }
  if (g.photo != null) {
    if (k === "KeyP") g.photo = (g.photo + 1) % g.photos.length;
    if (k === "KeyR") emit(g, p, "paper", 10, "Бумага");
    if (["Tab", "Escape", "KeyE", "KeyF"].includes(k)) g.photo = null;
    return true;
  }
  if (k === "Tab" || (g.inv && k === "Escape")) {
    if (!g.inv) open(g);
    toggle(!g.inv);
    return true;
  }
  if (drag) {
    if (k === "KeyR" && drag.ghost) {
      drag.turned = !drag.turned;
      [drag.rx, drag.ry] = [1 - drag.ry, drag.rx];
      hover(drag.x, drag.y);
    }
    return true;
  }
  if (n) {
    if (g.action) return true;
    organise(p);
    if (g.inv && shift && chosen && tab === "gear") {
      assignQuick(chosen, n);
      return true;
    }
    const a = bound(p, n);
    if (a) {
      const error = move(p, a, { area: "right" });
      if (error) notice(g, error);
      if (g.inv) choose(a);
    }
    return true;
  }
  if (!g.inv) return false;
  if (k === "KeyN") {
    tab = "folder";
    if (g.archive?.length) note(((g.entry ?? -1) + 1) % g.archive.length);
  } else if (k === "KeyP") {
    tab = "folder";
    if (g.photos?.length) g.photo = 0;
  } else if (k === "KeyH") tab = "health";
  else if (k === "KeyI") tab = "gear";
  else if (tab === "gear") {
    const dx = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -4, ArrowDown: 4 }[k];
    if (dx && p.bag.length)
      choose(
        p.bag[(p.bag.indexOf(chosen) + dx + 4 * p.bag.length) % p.bag.length],
      );
    else
      command(
        {
          KeyE: "take",
          KeyL: "left",
          KeyG: "drop",
          Delete: "unbind",
          KeyR: "rotate",
          Enter: "use",
        }[k],
      );
  }
  return true;
}
