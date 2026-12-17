import { clamp, options } from "../core/base.js";
import { catalog } from "../data/items.js";

const symbols = {
  health: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z",
  food: "M4 3v6q0 3 3 3t3-3V3M7 3v18M19 3q-5 2-5 11h5m0-11v18",
  water: "M12 2C10 6 5 11 5 15a7 7 0 1 0 14 0c0-4-5-9-7-13zM8 15q0 3 3 3",
  stamina:
    "M12 2v8l-5 5m5-5 5 5M9 7C5 6 1 15 2 20q2 3 8-1V9M15 7c4-1 8 8 7 13q-2 3-8-1V9",
  fuel: "M3 21h11M5 21V4h9v17M6 10h7m1 2h2q2 0 2 2v3q0 3 3 1V9l-4-5m1 2v3h3",
  power: "M13 2 4 14h7l-1 8 10-13h-8Z",
  time: "M10 2h4M12 2v3m6 2 2-2M12 8v6l4 2M4 13a8 8 0 1 1 16 0 8 8 0 1 1-16 0",
  thread:
    "M4 4h16M4 20h16M6 4v16M18 4v16M6 8l12-2M6 12l12-2M6 16l12-2M6 19l12-1",
};
const icon = (k) =>
  '<svg class="instrument-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' +
  symbols[k] +
  '"/></svg>';
const meters = [
  ["health", "Здоровье", (p) => p.hp / 3, (p) => p.hp < 2],
  ["stamina", "Выносливость", (p) => p.stamina, (p) => p.exhaust],
  ["food", "Голод", (p) => 1 - p.food / 100, (p) => p.food < 25],
  ["water", "Жажда", (p) => 1 - p.water / 100, (p) => p.water < 25],
];
function scale(mini, dangerAtHigh = false) {
  const n = mini ? 12 : 40;
  let marks = "";
  for (let i = 0; i <= n; i++) {
    const angle = (i / n - 0.5) * (mini ? 140 : 240);
    const major = i % (mini ? 3 : 10) === 0;
    const red = dangerAtHigh ? i >= n * 0.75 : i <= n * 0.2;
    marks +=
      '<path transform="rotate(' +
      angle +
      ')" d="M0 -71V-' +
      (major ? 57 : i % 2 ? 66 : 63) +
      '" stroke="' +
      (red ? "#f18459" : "#d7d2b8") +
      '" stroke-width="' +
      (major ? 2.4 : 1.15) +
      '"/>';
    if (major && !mini) {
      const rad = (angle * Math.PI) / 180;
      marks +=
        '<text x="' +
        Math.sin(rad) * 45 +
        '" y="' +
        (4 - Math.cos(rad) * 45) +
        '">' +
        (100 * i) / n +
        "</text>";
    }
  }
  return (
    '<svg class="scale" viewBox="' +
    (mini ? "-78 -78 156 94" : "-88 -87 176 174") +
    '" aria-hidden="true">' +
    (mini
      ? ""
      : '<circle r="83" class="bezel"/><circle r="76" class="face"/><path class="arc" d="M-62 36A72 72 0 1 1 62 36"/>') +
    marks +
    '<g class="needle"><path d="M-2.5 14 -1 -64 0 -70 1 -64 2.5 14Z"/></g><circle r="7" class="hub"/><circle r="3" class="pin"/></svg>'
  );
}
const low = scale(false),
  high = scale(false, true),
  small = scale(true);
export function healthPanel() {
  return `<div class="health-page">
    <div class="observations">
      <div class="inv-label">${icon("health")}Состояние</div>
      <div class="monitor"><div class="pulse-card"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 4 7 0 12 7c5-7 15-3 9 5Z"/></svg><strong></strong><small>уд/мин</small></div>
      <canvas width="840" height="264" aria-label="Ритм пульса"></canvas></div>
      <div class="diagnosis"></div>
    </div>
    <div class="instruments">${meters.map(([k, label], i) => `<div class="stat" data-stat="${k}"><div class="dial">${i < 2 ? low : high}<output></output></div><div class="dial-name">${icon(k)}${label}</div></div>`).join("")}</div>
  </div>`;
}
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
function tracePulse(canvas, p, t) {
  const still = options.safe || reduced.matches;
  const frame = still ? 0 : Math.floor(t * 30);
  if (canvas.frame === frame) return;
  canvas.frame = frame;
  const c = canvas.getContext("2d"),
    { width: w, height: h } = canvas;
  c.clearRect(0, 0, w, h);
  c.beginPath();
  const period = 60 / p.bpm;
  // A stylised trace, triggered by the same beat as the heart sound.
  for (let x = 0; x <= w; x += 2) {
    const age = ((w - x) * 2.85) / w + (still ? 0.21 : period - p.beat);
    const phase = ((age / period + 1.5) % 1) - 0.5;
    const peak = (center, width) =>
      Math.exp(-(((phase - center) / width) ** 2));
    const signal =
      0.12 * peak(-0.174, 0.038) -
      0.18 * peak(-0.045, 0.014) +
      peak(0, 0.015) -
      0.4 * peak(0.041, 0.019) +
      0.22 * peak(0.24, 0.065);
    c.lineTo(x, h * (0.58 - 0.49 * signal + 0.009 * Math.sin(age * 12)));
  }
  c.strokeStyle = "#a6e5bb";
  c.lineWidth = 3.5;
  c.shadowBlur = 10;
  c.shadowColor = "#8fffac";
  c.stroke();
}
export function updateHealth(root, { p, t }) {
  const monitor = root.querySelector(".monitor");
  tracePulse(monitor.querySelector("canvas"), p, t);
  const tick = Math.floor(t * 8);
  if (monitor.tick === tick) return;
  monitor.tick = tick;
  const bpm = monitor.querySelector("strong");
  bpm.textContent = Math.round(p.bpm);
  monitor.classList.toggle("alarm", p.bpm > 150);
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
  })
    .filter(([k]) => p[k] > t)
    .map(
      ([k, name]) =>
        "<p>" + name + "<span>" + Math.ceil(p[k] - t) + " с</span></p>",
    )
    .join("");
  const diagnosis = root.querySelector(".diagnosis");
  const content =
    '<h2 class="' +
    (list.length ? "bad" : "") +
    '">' +
    (list.shift() || "Стабильно") +
    "</h2><p>" +
    list.join(" · ") +
    "</p>" +
    effects;
  if (content !== diagnosis.html) {
    diagnosis.innerHTML = content;
    diagnosis.html = content;
  }
  for (const [k, , value, warn] of meters) {
    const el = root.querySelector('[data-stat="' + k + '"]');
    const ratio = clamp(value(p));
    el.classList.toggle("bad", !!warn(p));
    el.querySelector(".needle").style.transform =
      "rotate(" + (ratio * 240 - 120) + "deg)";
    const text = Math.round(100 * ratio) + " %",
      reading = el.querySelector("output");
    if (text !== reading.textContent) reading.textContent = text;
  }
}
const counts = {
  1: "Спички",
  12: "Метки",
  13: "Кадры",
  14: "Метки",
  29: "Смазка",
  30: "Скотч",
};
const marks = {
  1: '<path d="M4 6v14"/><ellipse cx="4" cy="4" rx="2" ry="3"/>',
  13: '<path fill-rule="evenodd" d="M1 2h16v19H1Zm2 2v12h12V4Z"/>',
  29: '<path d="M7 1Q2 10 2 14a5 5 0 1 0 10 0Q12 10 7 1Z"/>',
  30: '<path fill-rule="evenodd" d="M2 11a9 9 0 1 1 9 9H1v-2h4Q2 15 2 11ZM6 11a5 5 0 1 0 10 0 5 5 0 1 0-10 0"/>',
};
export function resource(a) {
  const { id } = a,
    { max } = catalog[id];
  if (max <= 1) return "";
  const type =
    id === 0
      ? "fuel"
      : [4, 5, 8, 11].includes(id)
        ? "power"
        : id === 31
          ? "thread"
          : "time";
  const name =
    counts[id] ||
    { power: "Заряд", fuel: "Газ", time: "Время", thread: "Нить" }[type];
  const width = { 1: 8, 13: 18, 29: 14, 30: 22 }[id] || 9;
  const visual = counts[id]
    ? '<div class="pieces">' +
      Array.from(
        { length: max },
        () =>
          '<svg aria-hidden="true" viewBox="0 0 ' +
          width +
          ' 22" style="aspect-ratio:' +
          width +
          '/22">' +
          (marks[id] || '<path d="M1 15 4 5l4 2-3 10H2Z"/>') +
          "</svg>",
      ).join("") +
      "</div>"
    : small;
  return (
    '<div class="charge"><span>' +
    (counts[id] ? "" : icon(type)) +
    name +
    "</span>" +
    visual +
    "<output></output></div>"
  );
}
export function updateResource(root, a) {
  const el = root.querySelector(".charge");
  if (!el || !a || el.q === a.q) return;
  el.q = a.q;
  const max = catalog[a.id].max,
    ratio = clamp(a.q / max);
  const needle = el.querySelector(".needle");
  if (needle) needle.style.transform = "rotate(" + (ratio * 140 - 70) + "deg)";
  else
    el.querySelectorAll(".pieces svg").forEach((piece, index) => {
      piece.classList.toggle("full", index < a.q);
    });
  el.classList.toggle("bad", ratio <= 0.2);
  const text =
    Math.max(0, Math.ceil(a.q)) +
    " / " +
    max +
    (counts[a.id] ? "" : a.id === 31 ? " м" : " с");
  const readout = el.querySelector("output");
  if (readout.textContent !== text) readout.textContent = text;
}
