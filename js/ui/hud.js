import { drawInventory } from "./inventory.js";
import { captionText } from "../core/audio.js";
import { active, bound } from "../core/inventory.js";
import { breathLimit, rapidSeconds, maxRate } from "../entities/player.js";
import { catalog } from "../data/items.js";
import { options, dist } from "../core/base.js";
import { target } from "../core/game.js";
export const pad = (n) => String(Math.floor(n)).padStart(2, "0"),
  clock = (t) => pad(t / 3600) + ":" + pad((t / 60) % 60) + ":" + pad(t % 60);
const hud = document.querySelector("#hud");
hud.innerHTML = `<div class="osd"><b>PLAY ▶</b> <span id="time"></span> <strong>● REC</strong></div><div id="floor"></div><div id="aim">·</div><div id="prompt"><span></span><small></small></div><div id="subtitle"></div><div id="vitals"><canvas width="290" height="56"></canvas>
<div class="readings"><svg viewBox="0 0 24 24"><path d="M12 20 4 12C-2 4 8 0 12 7c4-7 14-3 8 5Z"/></svg><b id="bpm"></b>
<svg viewBox="0 0 24 24"><path d="M12 2v8m-4 3 4-4 4 4M9 8C7 4 2 14 2 18q0 4 7 1l1-3V9m5-1c2-4 7 6 7 10q0 4-7 1l-1-3V9"/></svg><b id="rpm"></b>
<span id="breath" style="--limit:${(100 * breathLimit) / maxRate}%"><i></i><em></em></span></div><div id="status"></div></div><div id="slots"></div><div id="overlay" hidden></div>`;
const context = hud.querySelector("canvas").getContext("2d");
const meter = hud.querySelector("#breath");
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
  if (hud.hidden && !g.inv) return;
  hud.hidden = false;
  hud.classList.toggle("in-kit", !!g.inv);
  drawInventory(g);
  if (g.inv) return;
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
  let a = active(p),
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
  set("#subtitle", captionText(g));
  set("#bpm", String(Math.round(p.bpm)));
  set("#rpm", String(Math.round(p.rate)));
  meter.style.setProperty("--rate", (100 * p.rate) / maxRate + "%");
  meter.style.setProperty("--exposure", (100 * p.rapid) / rapidSeconds + "%");
  meter.classList.toggle("over", p.rate > breathLimit || p.dizzy > 0);
  meter.classList.toggle("dizzy", p.dizzy > 0);
  set(
    "#status",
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
  if (!full) return;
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
      .map((i) => {
        const item = bound(p, i + 1);
        return (
          '<span class="' +
          (item && item === a ? "selected" : "") +
          '">' +
          (i + 1) +
          "　" +
          (item ? catalog[item.id].name : "—") +
          "</span>"
        );
      })
      .join("");
  if (slots.innerHTML !== html) slots.innerHTML = html;
}
