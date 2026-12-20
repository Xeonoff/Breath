import { random, options } from "../core/base.js";
const tau = Math.PI * 2;
function surface(w, h) {
  let canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d", { willReadFrequently: true });
}
function wear(c, r, amount, dust) {
  let { width: w, height: h } = c.canvas,
    b = c.getImageData(0, 0, w, h),
    data = b.data;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let n = (r() + r() - 1) * amount + (r() < dust ? -r() * 164 : 0);
    for (let j = 0; j < 3; j++) data[i + j] += n;
  }
  c.putImageData(b, 0, 0);
}
export function title(canvas) {
  let c = canvas.getContext("2d"),
    r = random(546),
    src = surface(1000, 370);
  // Fixed outlines keep the worn title independent of synthetic font weights.
  src.fillStyle = "#ece6d8";
  const logo = new Path2D(
    [
      "M8 5H136Q216 5 216 85Q216 133 178 149Q224 159 224 220Q224 307 138 307H8Z",
      "M84 63V123H110Q142 123 142 92Q142 63 110 63Z M84 179V247H114Q147 247 147 213Q147 179 114 179Z",
      "M232 243H252Q276 193 276 68V5H471V243H492V364H427V307H298V364H232Z M326 243H396V69H345Q345 195 326 243Z",
      "M619 0Q734 0 734 157Q734 313 619 313Q504 313 504 157Q504 0 619 0Z",
      "M619 64Q581 64 581 157Q581 249 619 249Q657 249 657 157Q657 64 619 64Z",
      "M737 5H823L859 93L894 5H979L904 153L982 307H895L857 214L820 307H733L811 153Z",
    ].join(" "),
  );
  src.fill(logo, "evenodd");
  wear(src, r, 37, 0.048);
  for (let i = 0; i < 1900; i++) {
    src.clearRect(r() * 1500, r() * 320, r() ** 4 * 25, 0.4 + r() * 1.5);
  }
  for (let y = 0; y < 370; y++) {
    let d = r() < 0.029 ? r() * 18 - 9 : 0;
    c.drawImage(src.canvas, 0, y, 1000, 1, d + 8, y, 1000, 1);
  }
}
export function tape(canvas) {
  let c = canvas.getContext("2d"),
    r = random(1978);
  const hubs = [];
  let rect = (x, y, w, h, color, rad = 0) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, rad);
    c.fill();
  };
  let arc = (x, y, r, color) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  };
  function grad(x, y, w, h, ...colors) {
    let g = c.createLinearGradient(x, y, x + w, y + h);
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
    return g;
  }
  function type(
    str,
    x,
    y,
    size,
    color,
    font = 'Consolas, "Courier New", monospace',
  ) {
    c.fillStyle = color;
    c.font = "bold " + size + "px " + font;
    c.fillText(str, x, y);
  }
  function line(x, y, u, v, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
  }
  c.save();
  c.translate(54, 34);
  for (let y = 44; y >= 0; y -= 2)
    rect(
      -y * 0.44,
      y,
      1100,
      612,
      y === 0 ? "#5b5c56" : y % 10 ? "#17191a" : "#222323",
      17,
    );
  rect(
    3,
    4,
    1094,
    605,
    grad(0, 0, 760, 680, "#494a46", "#242626", "#111415"),
    16,
  );
  for (let j = 0; j < 13000; j++) {
    let x = r() * 1094,
      y = r() * 607;
    line(x, y, x + 2, y - 1, r() > 0.5 ? "#ffffff14" : "#00000055", 1.8);
  }
  rect(3, 69, 1094, 11, "#050708");
  rect(3, 80, 1094, 3, "#696762");
  rect(5, 7, 1090, 58, grad(0, 7, 0, 58, "#535450", "#343631", "#191919"), 10);
  for (let j = 0; j < 5; j++) rect(19, 19 + j * 8, 1062, 3, "#161816");
  for (let x of [24, 1016])
    for (let j = 0; j < 52; j++) {
      rect(x, 116 + 8 * j, 60, 5, "#0b0d0e", 2);
      rect(x, 116 + 8 * j, 60, 1, "#585954");
    }
  rect(98, 106, 904, 400, "#64635c", 23);
  rect(99, 102, 902, 400, "#070908", 22);
  rect(108, 111, 884, 380, "#252624", 18);
  function spool(x, side) {
    let y = 297;
    c.save();
    c.beginPath();
    c.roundRect(x - 137, y - 162, 274, 324, 21);
    c.clip();
    rect(x - 137, y - 162, 274, 324, "#111313");
    arc(x, y, side ? 143 : 212, "#070808");
    for (let i = side ? 142 : 210; i > 92; i -= 1.5) {
      c.strokeStyle = r() > 0.75 ? "#464038" : "#221e19";
      c.beginPath();
      c.arc(x, y, i, 0, tau);
      c.stroke();
    }
    arc(x, y, 99, "#0a0907");
    arc(
      x,
      y,
      93,
      grad(x - 80, y - 80, 150, 160, "#ebe4ce", "#a69f8b", "#554f42"),
    );
    arc(x, y, 81, "#827b6d");
    arc(x, y, 76, "#b7b19d");
    c.translate(x, y);
    c.rotate(side ? 0.75 : 0.16);
    for (let i = 0; i < 12; i++) {
      c.rotate(tau / 12);
      rect(-5, 43, 10, 34, "#696558", 3);
      rect(-2, 41, 8, 34, "#ded5bd", 2);
    }
    arc(0, 0, 55, "#494637");
    arc(0, 0, 51, "#d2cab4");
    arc(0, 0, 40, "#080a09");
    for (let i = 0; i < 6; i++) {
      c.rotate(tau / 6);
      rect(-7, 29, 14, 14, "#c9bfa9", 2);
    }
    c.restore();
    // Keep the glass fixed. Rotate only the inner hub under the window.
    const hub = surface(160, 160);
    hub.drawImage(canvas, 54 + x - 80, 34 + y - 80, 160, 160, 0, 0, 160, 160);
    wear(hub, r, 14, 0.01);
    hubs.push({
      x: 54 + x,
      y: 34 + y,
      image: hub.canvas,
      radius: side ? 143 : 212,
    });
    rect(
      x - 137,
      y - 162,
      274,
      324,
      grad(x - 137, y - 162, 210, 315, "#d7e7e534", "#ffffff03", "#080e1199"),
      22,
    );
    for (let i = 0; i < 55; i++) {
      let u = x + r() * 242 - 130,
        v = y + r() * 288 - 139;
      line(u, v, u + r() * 28, v - r() * 18, "#dddcca25");
    }
  }
  spool(264, false);
  spool(836, true);
  for (let x of [124, 716]) {
    for (let j = 0; j < 29; j++)
      rect(x + 12 + j * 8, 460, 2, j % 5 ? 8 : 15, "#88867d");
  }
  rect(409, 119, 283, 366, "#090b0a", 6);
  c.save();
  c.translate(418, 125);
  c.rotate(-0.015);
  rect(0, 0, 264, 352, grad(0, 0, 220, 325, "#e8dfc2", "#b7ad91"), 3);
  rect(0, 0, 264, 52, "#ed8120");
  type("ДЕЛО ПО ДОМУ", 14, 37, 29, "#161712", "Arial");
  type("№", 15, 111, 46, "#23231d", "Arial");
  type("##", 64, 185, 150, "#191b17", "Arial");
  rect(14, 202, 236, 4, "#2d2d25");
  type("АРХИВ   /   ВХ-##", 16, 237, 22, "#24231c");
  for (let i = 0; i < 5; i++)
    rect(
      0,
      263 + i * 17,
      264,
      14,
      ["#ff9e2c", "#ed8120", "#d65a16", "#9f3618", "#572622"][i],
    );
  for (let j = 0; j < 2800; j++)
    rect(264 * r(), 352 * r(), r() * 4, r() * 2, "#39240735");
  for (let j = 0; j < 185; j++) {
    let x = 264 * r();
    rect(x, 0, r() * 5, r() ** 4 * 15, "#26241c96");
    rect(x, 352 - r() ** 3 * 6, r() * 6, 8, "#2a271fa6");
  }
  c.restore();
  type("VHS", 123, 572, 57, "#aaa99e", "Arial");
  type("PAL   E-180", 758, 564, 28, "#8b8a7d");
  for (let i = 0; i < 2; i++) {
    let x = 478 + i * 85;
    arc(x, 553, 35, "#45453e");
    arc(x, 550, 34, "#0f110e");
    arc(x, 552, 24, "#030303");
  }
  for (let [x, y] of [
    [47, 567],
    [1054, 565],
    [60, 98],
    [1042, 98],
    [549, 96],
  ]) {
    arc(x, y, 16, "#070806");
    arc(x, y, 10, grad(x - 7, y - 7, 14, 14, "#afad99", "#454637"));
    rect(x - 7, y - 2, 14, 4, "#161717");
    rect(x - 2, y - 7, 4, 14, "#161717");
  }
  for (let i = 0; i < 900; i++) {
    let x = r() * 1090,
      y = r() * 599;
    line(x, y, x + r() ** 4 * 74, y - r() * 9, "#d5d1bd24", r() * 1.5);
  }
  c.restore();
  wear(c, r, 26, 0.018);
  return (time) => {
    for (const hub of hubs) {
      c.save();
      c.translate(hub.x, hub.y);
      c.beginPath();
      c.arc(0, 0, 78, 0, tau);
      c.clip();
      c.save();
      c.rotate((time * 115) / hub.radius);
      c.drawImage(hub.image, -80, -80);
      c.restore();
      rect(
        -80,
        -80,
        160,
        160,
        grad(-100, -100, 155, 190, "#d7e7e52d", "#ffffff01", "#080e113d"),
      );
      c.restore();
    }
  };
}
export function noise(canvas) {
  let c = canvas.getContext("2d"),
    r = random(81);
  c.fillStyle = "#777";
  c.fillRect(0, 0, 500, 500);
  wear(c, r, 235, 0.045);
}

// Low-resolution luma grain and tracking dropouts, sampled independently of gameplay.
export function tracking(panel, spin) {
  const canvas = document.createElement("canvas");
  canvas.className = "interference";
  canvas.setAttribute("aria-hidden", "true");
  panel.prepend(canvas);
  const w = (canvas.width = 640),
    h = (canvas.height = 360);
  const c = canvas.getContext("2d", { alpha: false });
  const pixels = c.createImageData(w, h),
    data = new Uint32Array(pixels.data.buffer);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const rng = random(84721);
  let last = 0,
    grain = 0,
    time = 0;
  function frame(now) {
    if (!canvas.isConnected) return;
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.08, (now - last) / 1000);
    if (elapsed < 1 / 32) return;
    last = now;
    if (options.safe || reduced.matches || document.hidden) return;
    time += elapsed;
    if (spin) spin(time);
    if (now - grain < 56) return;
    grain = now;
    const band = ((time * 24 + 210) % 400) - 20;
    for (let y = 0; y < h; y++) {
      const delta = Math.abs(y - band);
      const lift = rng() * 12 + (delta < 9 ? (9 - delta) * rng() * 10 : 0);
      for (let i = y * w, end = i + w; i < end; i++) {
        const v = Math.min(255, (rng() * 180 + lift) | 0);
        data[i] = 0xff000000 | (v * 0x010101);
      }
    }
    c.putImageData(pixels, 0, 0);
    for (let k = 0; k < 8; k++) {
      c.fillStyle = rng() > 0.5 ? "#fff9" : "#0009";
      c.fillRect(
        rng() * w,
        rng() < 0.72 ? band + rng() * 6 : rng() * h,
        2 + rng() ** 4 * 155,
        1,
      );
    }
  }
  requestAnimationFrame(frame);
}
