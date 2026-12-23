import { layout } from "../entities/space.js";
import { stats } from "../entities/navigation.js";
import { gait } from "../data/monsters.js";
const trails = new WeakMap();
import { sensoryFrame } from "../core/stimuli.js";
import { monsters } from "../data/monsters.js";
import { files } from "../data/files.js";
const palette = {
  SOUND: "#f6cf78",
  SCENT: "#7de4a9",
  HEAT: "#ff8166",
  EM: "#80baff",
  VIBRATION: "#de95ff",
  AIR: "#8be8ed",
};
const canvas = document.createElement("canvas");
canvas.id = "ai";
canvas.style.cssText =
  "position:fixed;inset:0;pointer-events:none;z-index:90;width:100vw;height:100vh";
const c = canvas.getContext("2d");
export function clearAI() {
  canvas.remove();
}
export function drawAI(g) {
  if (!g.ai && !g.motionDebug && !g.command) {
    if (canvas.isConnected) clearAI();
    return;
  }
  if (!canvas.isConnected) document.body.append(canvas);
  const W = innerWidth,
    H = innerHeight,
    ratio = Math.min(devicePixelRatio, 2);
  if (
    canvas.width !== Math.floor(W * ratio) ||
    canvas.height !== Math.floor(H * ratio)
  ) {
    canvas.width = W * ratio;
    canvas.height = H * ratio;
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, W, H);
  function rect(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function text(s, x, y, col = "#c8d6d5", size = 12) {
    c.fillStyle = col;
    c.font = size + "px monospace";
    c.fillText(s, x, y);
  }
  if (g.command) {
    rect(20, H - 70, 178, 30, "#081312");
    text("> " + g.command + "_", 32, H - 50);
  }
  if (!g.ai && !g.motionDebug) return;
  const { w, t } = g;
  const size = Math.min(H - 108, W * 0.61, 720),
    scale = size / (2 * w.n + 10);
  const X = (a) => 25 + (a.x + 1) * scale,
    Y = (a) => 66 + (a.z + 1) * scale;
  const side = size + 46;
  rect(12, 12, W - 24, H - 24, "rgba(4,12,16,.91)");
  text(
    (g.motionDebug ? "ТРАЕКТОРИИ" : "ВХОДЫ") +
      "  /  ЭТАЖ " +
      g.floor +
      "     " +
      t.toFixed(2) +
      " с     " +
      (g.motionDebug ? "/move" : "/ai"),
    25,
    36,
    "#ece4cb",
    15,
  );
  if (g.motionDebug)
    text(
      "МАРШРУТ    /    ДУГА    /    СЛЕД ОТ ХОЛОДНОГО К ГОРЯЧЕМУ ПРИ ТОРМОЖЕНИИ",
      25,
      55,
      "#a4ced2",
      11,
    );
  else
    Object.keys(palette).forEach((ch, j) =>
      text(ch, 25 + (j * size) / 6, 55, palette[ch], 11),
    );
  for (let i = 0; i < w.grid.length; i++) {
    if (w.grid[i] === 1) continue;
    const a = w.point(i);
    rect(
      X(a) - scale,
      Y(a) - scale,
      scale * 2 + 0.3,
      scale * 2 + 0.3,
      w.doors[i] && !w.doors[i].open
        ? "#7e5740"
        : w.zone[i] === 4
          ? "#285671"
          : w.grid[i] === 2
            ? "#735d34"
            : "#25363a",
    );
  }
  function circle(a, r, col, solid = false) {
    c.beginPath();
    c.arc(X(a), Y(a), r, 0, Math.PI * 2);
    c.strokeStyle = c.fillStyle = col;
    if (solid) c.fill();
    else c.stroke();
  }
  if (g.motionDebug) {
    const map = layout(w);
    for (const a of map.polygons) {
      c.strokeStyle = a.kind === -3 ? "#cfa0f5" : "#77aba861";
      c.strokeRect(X(a), Y(a), a.width * scale, a.depth * scale);
    }
    const b = stats(w);
    text(
      "КАПСУЛЫ   /   м/с     A* ×" +
        (b.tick === g.tick ? b.count : 0) +
        "   " +
        (b.tick === g.tick ? b.ms : 0).toFixed(2) +
        " мс",
      side,
      36,
      "#ece4cb",
      14,
    );
    const gap = Math.min(54, (H - 124) / Math.max(1, w.monsters.length));
    function line(a, b, col, width = 1) {
      c.lineWidth = width;
      c.strokeStyle = col;
      c.beginPath();
      c.moveTo(X(a), Y(a));
      c.lineTo(X(b), Y(b));
      c.stroke();
      c.lineWidth = 1;
    }
    let y = 60;
    for (const m of w.monsters) {
      const q = m.motion;
      if (!q) continue;
      let history = trails.get(m);
      if (!history) trails.set(m, (history = []));
      if (!history.length || t - history.at(-1).time > 0.065)
        history.push({ x: m.x, z: m.z, time: t, brake: q.brake });
      while (history.length && t - history[0].time > 6) history.shift();
      for (let j = 1; j < history.length; j++) {
        const a = history[j],
          v = a.brake;
        line(
          history[j - 1],
          a,
          "rgb(" +
            Math.round(48 + 206 * v) +
            "," +
            Math.round(202 - 111 * v) +
            "," +
            Math.round(194 - 155 * v) +
            ")",
          3,
        );
      }
      let last = m;
      for (const a of q.way) {
        const color = a.arc ? "#f5b963" : "#93bedd";
        line(last, a, color);
        circle(a, a.arc ? 2.45 : 1.75, color, true);
        last = a;
      }
      if (q.origin && q.way.length) {
        const p = q.way[0],
          x = p.x - q.origin.x,
          z = p.z - q.origin.z,
          l = Math.hypot(x, z) || 1;
        const axis = {
          x: m.x - (z * q.offset) / l,
          z: m.z + (x * q.offset) / l,
        };
        line(axis, m, "#ffa2d1", 2);
      }
      circle(m, gait[m.type].radius * scale, "#e9eee2");
      line(
        m,
        {
          x: m.x + Math.sin(m.heading) * q.desired,
          z: m.z + Math.cos(m.heading) * q.desired,
        },
        "#ffbc58",
        3,
      );
      line(m, { x: m.x + q.vx, z: m.z + q.vz }, "#72fce3", 1.5);
      text(m.uid, X(m) + 5, Y(m) - 6, "#fff");
      text(
        m.uid +
          " " +
          files[m.type][0] +
          "  " +
          (m.sub || m.mode) +
          "  " +
          q.speed.toFixed(2) +
          " → " +
          q.desired.toFixed(2) +
          "   Δ " +
          q.offset.toFixed(2),
        side,
        y,
        "#cbeae0",
      );
      text(
        (m.evidence
          ? "Стимул #" + m.evidence.id + " · " + m.evidence.sourceKind
          : "Без стимула") +
          "   A* " +
          q.plans +
          "   обходы " +
          q.recoveries,
        side,
        y + 14,
        "#94afbe",
        11,
      );
      y += gap;
    }
    circle(g.p, 4, "#fff", true);
    text("ФАКТ", side, H - 48, "#72fce3");
    text("ЖЕЛАЕМАЯ", side + 64, H - 48, "#ffbc58");
    text("СМЕЩЕНИЕ", side + 160, H - 48, "#ffa2d1");
    return;
  }
  const bus = sensoryFrame(w);
  const history = bus?.recent || [];
  for (const a of [
    ...history,
    ...(bus?.packets || []).filter((e) => e.kind === "continuous"),
  ]) {
    const color = palette[a.channel];
    const radius = {
      SOUND: a.intensity / 3,
      EM: a.intensity / 1.5,
      VIBRATION: a.intensity / 2,
      AIR: 2,
      HEAT: 4,
      SCENT: 6,
    }[a.channel];
    if (!a.field) circle(a, radius * scale, color + "42");
    circle(a, 1.7 + a.intensity * 0.032, color, true);
  }
  circle(g.p, 5, "white");
  circle(g.p, 2, "white", true);
  text("FSM   /   ДОСТОВЕРНОСТЬ", side, 36, "#ece4cb", 14);
  let y = 58;
  const gap = Math.min(43, (H - 160) / Math.max(1, w.monsters.length));
  for (const m of w.monsters) {
    const cfg = monsters[m.type],
      e = m.evidence,
      col = palette[e?.channel || cfg.channel];
    circle(m, cfg.radius * scale, col + "68");
    circle(m, cfg.attackRange * scale, "#ff7862a0");
    c.beginPath();
    c.moveTo(X(m), Y(m));
    for (const i of m.path) {
      const a = w.point(i);
      c.lineTo(X(a), Y(a));
    }
    if (m.target) c.lineTo(X(m.target), Y(m.target));
    c.strokeStyle = col;
    c.stroke();
    if (m.lastKnownPos) circle(m.lastKnownPos, 6, col);
    circle(m, 4, col, true);
    text(m.uid || "?", X(m) + 5, Y(m) - 4, "#fff");
    text(
      (m.uid || "?") +
        " " +
        files[m.type][0] +
        "  " +
        m.mode +
        (m.sub ? " / " + m.sub : ""),
      side,
      y,
      col,
    );
    rect(side, y + 5, 90, 4, "#415357");
    rect(side, y + 5, 90 * (m.confidence || 0), 4, col);
    text(
      (m.confidence || 0).toFixed(2) +
        "  " +
        (e
          ? "#" +
            e.id +
            " " +
            e.sourceKind +
            "  S " +
            e.salience.toFixed(1) +
            " ×" +
            e.novelty
          : "—"),
      side + 98,
      y + 11,
      "#bcc9c4",
      11,
    );
    y += gap;
  }
  if (w.choir) text("ХОР   A " + w.choir.A.toFixed(2), side, y + 3);
  history
    .slice(-4)
    .forEach((e, i) =>
      text(
        "#" +
          e.id +
          "  " +
          e.channel +
          " / " +
          e.sourceKind +
          "  " +
          Math.round(e.intensity) +
          "  [" +
          e.pos +
          "]",
        side,
        H - 83 + 16 * i,
        palette[e.channel],
        11,
      ),
    );
}
