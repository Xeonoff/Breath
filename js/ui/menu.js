import { title, tape, noise, tracking } from "./tape.js";
import { scrollRail } from "./scroll.js";
import { options } from "../core/base.js";
import { volume } from "../core/audio.js";
import { resize } from "../render/view.js";
import { clock, pad } from "./hud.js";
const panel = document.querySelector("#screen");
let detachRail;
let mute = document.createElement("button");
mute.id = "mute";
document.body.append(mute);
const noAudio = !(globalThis.AudioContext || globalThis.webkitAudioContext);
function sound() {
  if (noAudio) {
    mute.disabled = true;
    mute.textContent = "ЗВУК НЕДОСТУПЕН";
  } else
    mute.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3Z M16 8q4 4 0 8 M19 5q7 7 0 14"/></svg> ЗВУК ' +
      (options.mute ? "ВЫКЛ" : "ВКЛ");
  volume();
  document.body.classList.toggle("safe", options.safe);
  localStorage.setItem("vhs-settings", JSON.stringify(options));
}
mute.onclick = () => {
  options.mute = !options.mute;
  sound();
};
sound();
let texture = document.createElement("canvas");
texture.width = texture.height = 500;
noise(texture);
document.body.style.setProperty("--grain", "url(" + texture.toDataURL() + ")");
const icons = {
  practice: "M3 7h18v14H3ZM2 3h20v4H2ZM9 11h6",
  new: "M6 4l13 8-13 8Z",
  load: "M2 12a10 10 0 1 0 3-7L2 8M2 2v6h6M12 6v6l4 2",
  settings: "M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8ZM13 14h4v6h-4Z",
  seed: "M9 3L5 21M18 3l-4 18M3 9h18M2 15h18",
  back: "M3 12h18M11 4l-8 8 8 8",
  home: "M4 4h16v16H4Z",
};
function button(id, text, main = false, disabled = false) {
  return (
    '<button data-id="' +
    id +
    '" ' +
    (disabled ? "disabled" : "") +
    ' class="row ' +
    (main ? "primary" : "") +
    '"><svg viewBox="0 0 24 24"><path d="' +
    icons[main && id === "load" ? "new" : id] +
    '"/></svg>' +
    text +
    (main ? "<span>↵</span>" : "") +
    "</button>"
  );
}
export function menu(page, api, g) {
  detachRail?.();
  detachRail = null;
  panel.hidden = false;
  let home = page === "menu",
    end = page === "death" || page === "win",
    paused = page === "pause",
    resume = api.paused ? "pause" : "menu";
  mute.hidden = false;
  let actions = {
    new: () => api.begin(crypto.getRandomValues(new Uint32Array(1))[0]),
    practice: () => api.begin(42, false, true),
    load: () => api.begin(0, true),
    settings: () => menu("settings", api, g),
    seed: () => menu("seed", api, g),
    back: () => menu(resume, api, g),
    home: api.home,
  };
  let main;
  if (home) {
    let saved = !!localStorage.getItem("inhale");
    main = `<div class="poster"><div class="copy"><div class="kicker"><i></i> ПЛЁНКА № 09</div>
<canvas id="title" aria-label="ВДОХ" width="1016" height="370"></canvas>
<nav>${button("new", "Начать плёнку", true)}${button("load", "Продолжить", false, !saved)}${button("practice", "Подвал-полигон")}${button("seed", "Новая плёнка с сидом")}${button("settings", "Настройки")}</nav></div>
<div class="object"><canvas width="1200" height="715" id="tape"></canvas></div></div>`;
  } else {
    let heading, body;
    if (paused || end) {
      heading = paused
        ? "ПАУЗА"
        : page === "win"
          ? "СИГНАЛ ПРИНЯТ"
          : "СИГНАЛ ПОТЕРЯН";
      actions.load = api.resume;
      body =
        (g.practice
          ? `<p class="meta">ПОДВАЛ-ПОЛИГОН　 /　 БЕЗОПАСНАЯ ЗОНА</p><p>Находки лежат по обе стороны прохода. Досье висят на дальней стене. Справа три двери для испытаний.<br>B · Включить или выключить свет</p>`
          : `<p class="meta">СИД　${g.seed}　/　ЭТАЖ ${pad(g.floor)}　/　${clock(g.t)}</p>`) +
        (end
          ? `<p>Предметы　${g.stats.items}　 Вдохи　${g.stats.breaths}　 Снимки　${g.stats.shots}</p>`
          : "<p>WASD ходьба　 Shift бег　 X присед<br>Пробел вдох　 C задержка　 Tab инвентарь<br>ЛКМ взять　 ПКМ использовать　 G бросить<br>E / F взаимодействие, вход и выход из укрытия<br>Для тихого действия удерживайте кнопку 0,6 с.</p>") +
        (paused
          ? button("load", "Продолжить", true) + button("settings", "Настройки")
          : button("new", "Новая плёнка", true)) +
        button("home", "Главное меню");
    } else if (page === "seed") {
      heading = "НОВАЯ ПЛЁНКА";
      body =
        '<p>Сид записи · от 0 до 4294967295</p><input id="number" type="number" min="0" max="4294967295" value="9">' +
        button("new", "Начать плёнку", true) +
        button("back", "Назад");
      actions.new = () => {
        let el = panel.querySelector("#number");
        if (el.reportValidity()) api.begin(+el.value);
      };
    } else {
      heading = "НАСТРОЙКИ";
      body =
        [
          ["sensitivity", "Мышь", 0.4, 5, 0.1],
          ["volume", "Громкость", 0, 1, 0.01],
          ["quality", "Качество"],
          ["safe", "Без глитчей"],
          ["subs", "Субтитры звуков"],
          ["hints", "Расширенный интерфейс"],
        ]
          .map(
            ([k, name, min, max, step]) =>
              "<label>" +
              name +
              (k === "quality"
                ? '<select id="quality">' +
                  ["Низкое", "Среднее", "Высокое"]
                    .map(
                      (s, i) =>
                        '<option value="' +
                        i +
                        '" ' +
                        (options.quality === i ? "selected" : "") +
                        ">" +
                        s +
                        "</option>",
                    )
                    .join("") +
                  "</select>"
                : '<input id="' +
                  k +
                  '" ' +
                  (max
                    ? 'type="range" min="' +
                      min +
                      '" max="' +
                      max +
                      '" step="' +
                      step +
                      '" value="' +
                      options[k] +
                      '"'
                    : 'type="checkbox" ' + (options[k] ? "checked" : "")) +
                  ">") +
              "</label>",
          )
          .join("") + button("back", "Назад", true);
    }
    main = '<div class="dialog"><h1>' + heading + "</h1>" + body + "</div>";
  }
  panel.className = "menu " + page;
  panel.innerHTML = `<header><em></em> КОМБИНАТ №9 <span> / </span> ВИДЕОАРХИВ</header>${main}<footer><div><b>⚠︎</b> Мерцание и резкие звуки. Рекомендуются наушники.</div><div class="format"><b>VHS</b>　 PAL　 /　 SP　 ▮▮▮▮▮▮▮▮</div></footer>`;
  if (home) {
    title(panel.querySelector("#title"));
  }
  if (home || paused)
    tracking(panel, home ? tape(panel.querySelector("#tape")) : null);
  for (let el of panel.querySelectorAll("[data-id]"))
    el.onclick = actions[el.dataset.id];
  if (page === "settings")
    for (let el of panel.querySelectorAll("input,select"))
      el.oninput = () => {
        options[el.id] = el.type === "checkbox" ? el.checked : +el.value;
        sound();
        if (el.id === "quality") resize(options.quality);
      };
  panel.onkeydown = (e) => {
    if (e.code === "Escape" && actions.back && !home && !paused && !end) {
      e.stopPropagation();
      actions.back();
    }
  };
  if (matchMedia("(pointer:coarse) and (hover:none)").matches)
    panel.innerHTML = '<div class="dialog">Нужны клавиатура и мышь</div>';
  detachRail = scrollRail(panel.querySelector(".dialog"));
}
export function muteVisible(visible) {
  if (!visible) {
    detachRail?.();
    detachRail = null;
  }
  mute.hidden = !visible;
}
