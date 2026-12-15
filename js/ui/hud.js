import { files } from "../data/files.js";
import { illuminated } from "../core/light.js";
import { catalog, lights, lore } from "../data/items.js";
import { options, emit, dist } from "../core/base.js";
import { target } from "../core/game.js";
export const pad = (n) => String(Math.floor(n)).padStart(2, "0"),
  clock = (t) => pad(t / 3600) + ":" + pad((t / 60) % 60) + ":" + pad(t % 60);
const hud = document.querySelector("#hud");
hud.innerHTML = `<div class="osd"><b>PLAY ▶</b> <span id="time"></span> <strong>● REC</strong></div><div id="floor"></div><div id="aim">·</div><div id="prompt"><span></span><small></small></div><div id="subtitle"></div><div id="vitals"><canvas width="290" height="56"></canvas><div></div></div><div id="slots"></div><div id="overlay" hidden></div>`;
let overlay = hud.querySelector("#overlay"),
  context = hud.querySelector("canvas").getContext("2d");
export function inventory(g) {
  let p = g.p;
  if (g.read && !p.lit) {
    g.dossier = null;
    g.read = null;
    g.notice = "Слишком темно для чтения";
    g.until = g.t + 2;
  }
  if (!g.inv && !g.read && g.photo == null) {
    overlay.hidden = true;
    return;
  }
  overlay.hidden = false;
  if (g.read) {
    if (g.dossier != null) {
      const i = g.dossier,
        [name, sense, text, tip] = files[i];
      overlay.innerHTML = `<article class="dossier"><small>КОМБИНАТ №9　　 ОТДЕЛ НАБЛЮДЕНИЙ　　 ДЕЛО ${pad(i + 1)}</small><hr><h1>${name.toUpperCase()}</h1><b>${sense}　 /　 ПЕРВАЯ ВСТРЕЧА · ЭТАЖ ${pad(g.seen[i])}</b><p>${text}</p><div>${tip}</div><hr><small>R　 ПРОСЛУШАТЬ　　 E / F　 ЗАКРЫТЬ</small></article>`;
      return;
    }
    overlay.innerHTML =
      "<article>КОМБИНАТ №9　 /　 АРХИВ<hr><p>" +
      g.read +
      "</p><small>Е　 ЗАКРЫТЬ</small></article>";
    return;
  }
  if (g.photo != null) {
    let a = g.photos[g.photo];
    overlay.innerHTML =
      '<article><img style="opacity:' +
      Math.max(0.025, 1 - (a.ready - g.t) / 20) +
      '" src="' +
      a.src +
      '"><br>ЭТАЖ ' +
      pad(a.floor) +
      "　 " +
      (a.ready > g.t ? "ПРОЯВКА" : "ГОТОВО") +
      "　 P далее · R трясти · Tab назад</article>";
    return;
  }
  let a = p.bag[p.slot],
    info = catalog[a?.id];
  overlay.innerHTML =
    "<section><h2>ИНВЕНТАРЬ　 /　 " +
    pad(p.bag.length) +
    " из " +
    (p.pack ? 14 : 10) +
    '</h2><div class="grid">' +
    Array.from({ length: p.pack ? 14 : 10 }, (_, i) => {
      let b = p.bag[i];
      return (
        '<div class="' +
        (p.slot === i ? "selected" : "") +
        '">' +
        pad(i + 1) +
        "　" +
        (b ? catalog[b.id].name : "—") +
        (b?.on ? " ●" : "") +
        (p.left === i ? " Л" : "") +
        "</div>"
      );
    }).join("") +
    "</div><p>" +
    (a
      ? info.hint +
        (a.open ? " · вскрыто" : "") +
        (info.max > 1
          ? "　" +
            "▰".repeat(Math.min(8, Math.ceil((a.q / info.max) * 8))) +
            "▱".repeat(Math.max(0, 8 - Math.ceil((a.q / info.max) * 8)))
          : "")
      : "Пусто") +
    (g.darkWarning > g.t && !p.lit ? "　 Нужен свет для чтения" : "") +
    "</p>↑ ↓ ← → выбор　 L левая рука　 ПКМ применить　 G бросить<br>1–4 быстрый выбор　 N архив　 P снимки (" +
    (g.photos?.length || 0) +
    ")　 Tab закрыть</section>";
}
export function bagKey(g, k) {
  let p = g.p,
    n = p.pack ? 14 : 10;
  if (g.read) {
    if (k === "KeyR" && g.dossier != null)
      emit(g, p, "v" + g.dossier, 50, "Запись");
    if (["KeyE", "KeyF", "Tab", "Escape"].includes(k)) {
      g.read = null;
      g.dossier = null;
    }
    return true;
  }
  if (k === "Tab") {
    if (g.photo != null) g.photo = null;
    else g.inv = !g.inv;
    return true;
  }
  if (!g.inv) return false;
  if (k === "Escape") {
    g.photo = null;
    g.inv = false;
    return true;
  }
  if (k === "KeyN" && !illuminated(g)) {
    g.darkWarning = g.t + 2;
    return true;
  }
  if (k === "KeyN" && g.archive?.length) {
    g.entry = ((g.entry ?? -1) + 1) % g.archive.length;
    g.read = lore[g.archive[g.entry]];
  }
  if (k === "KeyP" && g.photos?.length)
    g.photo = ((g.photo ?? -1) + 1) % g.photos.length;
  if (g.photo != null && k === "KeyR") emit(g, p, "paper", 10, "Бумага");
  let dx = { ArrowDown: 2, ArrowUp: -2, ArrowLeft: -1, ArrowRight: 1 }[k];
  if (dx && !g.action) p.slot = (p.slot + dx + n) % n;
  if (k === "KeyL" && lights.includes(p.bag[p.slot]?.id))
    p.left = p.left === p.slot ? -1 : p.slot;
  return k !== "KeyG" && !k.startsWith("Digit");
}
function alternative(g, obj, held) {
  const a = obj?.a;
  if (obj?.type === "item")
    return a.exhibit ? "" : "Удерживать ЛКМ · взять тихо";
  if (obj?.type === "hide") return "Удерживать E / F · тихо";
  if (obj?.type === "door") {
    if (held?.id === 29 && !a.oil) return "ПКМ · смазать петли";
    if (held?.id === 30 && !a.tape) return "ПКМ · заклеить замок";
    if (a.lock && !g.p.bag.some((o) => o.id === (a.lock === 1 ? 27 : 28)))
      return "";
    if (a.lock === 1) return "Удерживать E / F · тихий взлом, 8 с";
    if (!a.oil && !a.tape) return "Удерживать E / F · тихо";
  }
  if (obj || !held) return "";
  if (held.id === 2 && held.on) return "E / F · поставить";
  if (held.id === 8 && held.on) return "R · запись　T · повтор";
  if ([3, 6].includes(held.id) && held.on) return "G · бросить";
  if (
    held.id >= 15 &&
    held.id <= 26 &&
    ![19, 25].includes(held.id) &&
    !held.open
  )
    return "Удерживать ПКМ · вскрыть тише";
  return "";
}
function prompt(g, obj, held, full, alt) {
  if (obj?.type === "item") {
    if (obj.a.exhibit) return "ЛКМ · Взять образец — " + obj.name;
    return (
      "ЛКМ · " +
      (g.p.lit || full || g.practice ? "Взять — " + obj.name : "Взять")
    );
  }
  if (obj?.type === "beacon") return "Удерживать E / F · передача, 5 с";
  if (
    obj?.type === "door" &&
    obj.a.lock &&
    g.p.bag.some((o) => o.id === (obj.a.lock === 1 ? 27 : 28))
  )
    return obj.a.lock === 1 ? "E / F · Взломать" : "E / F · Открыть картой";
  if (obj) return "E / F · " + obj.name;
  if (held?.id === 2 && held.on) return "ПКМ · Задуть";
  if (alt && held && !held.on) return "ПКМ · Вскрыть";
  if (full && held) return "ПКМ · " + catalog[held.id].name;
  return "";
}
export function drawHUD(g, pending) {
  let { p, t, w } = g;
  hud.hidden = t < 1.6;
  if (hud.hidden) return;
  let set = (k, s) => {
    let el = hud.querySelector(k);
    if (el.textContent !== s) el.textContent = s;
  };
  set("#time", clock(t) + ":" + pad((t * 25) % 25));
  set(
    "#floor",
    g.practice
      ? `ПОДВАЛ　 /　 B · СВЕТ　 /　 НАХОДКИ ${g.samples.length}　 ДЕЛА ${Object.keys(g.seen).length}`
      : w.top
        ? "КРОВЛЯ　" + (g.signal ? Math.ceil(g.signal - t) + " С" : "")
        : "ЭТАЖ " + pad(g.floor),
  );
  let a = p.bag[p.slot],
    obj = target(g);
  const full = !!options.hints;
  hud.classList.toggle("quiet", !full);
  const near = obj && !p.hidden && !g.action;
  hud.querySelector("#aim").classList.toggle("ready", !!near);
  hud.querySelector("#floor").hidden = !full && !g.signal;
  let trail = w.thread.findIndex((a) => dist(p, a) < 0.62);
  let back = "";
  if (trail > 0) {
    let a = w.thread[trail - 1],
      r = Math.atan2(p.x - a.x, p.z - a.z) - p.yaw;
    back =
      "　 НИТЬ " +
      ["↑", "↖", "←", "↙", "↓", "↘", "→", "↗"][
        ((Math.round((r * 4) / Math.PI) % 8) + 8) % 8
      ];
  }
  const alt =
    g.action || g.holding != null || g.until > t ? "" : alternative(g, obj, a);
  const quiet =
    pending &&
    t - pending.start >= 0.6 &&
    alt.startsWith("Удерживать") &&
    pending.mode ===
      (obj?.type === "item" ? "pickup" : obj ? "interact" : "use") &&
    pending.obj?.a === obj?.a;
  set("#prompt small", quiet ? "Тихо · отпустите кнопку" : alt);
  set(
    "#prompt span",
    g.holding != null
      ? "ПУСК　" + "▮".repeat(Math.round((t - g.holding) * 3))
      : g.action
        ? {
            open: "Вскрытие",
            eat: "Использование",
            wind: "Заводка",
            photo: "Зарядка",
            pry: "Взлом",
          }[g.action.type] +
          "　" +
          Math.ceil(g.action.end - t) +
          " с"
        : g.until > t
          ? g.notice
          : prompt(g, obj, a, full, alt),
  );
  set("#subtitle", options.subs && g.caption?.end > t ? g.caption.text : "");
  set(
    "#vitals div",
    "♥ " +
      Math.round(p.bpm) +
      (p.bleed ? "　 КРОВЬ" : "") +
      (p.hold ? "　 O₂ " + "▮".repeat(Math.ceil(10 * (1 - p.debt))) : "") +
      (p.bag.some((a) => a.id === 8 && a.on)
        ? "　 С " +
          ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"][
            ((Math.round((p.yaw * 4) / Math.PI) % 8) + 8) % 8
          ]
        : "") +
      (p.hidden ? "　 УКРЫТИЕ" : "") +
      back,
  );
  hud
    .querySelector("#vitals")
    .classList.toggle(
      "critical",
      !!(
        p.bleed ||
        p.hold ||
        p.bpm > 138 ||
        back ||
        p.bag.some((a) => a.id === 8 && a.on)
      ),
    );
  if (!full) {
    inventory(g);
    return;
  }
  let c = context;
  c.clearRect(0, 0, 290, 56);
  c.strokeStyle = "#39ff88";
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i < 290; i++) {
    let u = (i / 145 + (t * p.bpm) / 60) % 1;
    c.lineTo(
      i,
      28 +
        (i < 168
          ? Math.sin(i * 0.065 + t * p.rate * 0.27) * p.lung * 17
          : u < 0.1
            ? -Math.sin(u * 62) * 19
            : 0),
    );
  }
  c.stroke();
  let slots = hud.querySelector("#slots"),
    html = [0, 1, 2, 3]
      .map(
        (i) =>
          '<span class="' +
          (p.slot === i ? "selected" : "") +
          '">' +
          (i + 1) +
          "　" +
          (p.bag[i] ? catalog[p.bag[i].id].name : "—") +
          "</span>",
      )
      .join("");
  if (slots.innerHTML !== html) slots.innerHTML = html;
  inventory(g);
}
