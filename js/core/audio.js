import { rate, synth, windpipe, durations, floors } from "./foley.js";
import { options, dist, clamp } from "./base.js";
let ctx, master, noise, verb, breath, air;
const bank = new Map(),
  previous = new Map();
function audioBuffer(data) {
  const buffer = ctx.createBuffer(1, data.length, rate);
  buffer.copyToChannel(data, 0);
  return buffer;
}
// Stereo room return. Separate short wall reflections and a damped diffuse tail.
function room() {
  const sr = ctx.sampleRate,
    ir = ctx.createBuffer(2, Math.round(sr * 1.24), sr);
  for (let ch = 0; ch < 2; ch++) {
    const a = ir.getChannelData(ch);
    let slow = 0;
    for (let i = Math.floor(0.028 * sr); i < a.length; i++) {
      const t = i / sr,
        n = Math.random() * 2 - 1;
      slow += 0.24 * (n - slow);
      a[i] = (0.76 * slow + 0.24 * n * Math.exp(-9 * t)) * Math.exp(-5.4 * t);
    }
    for (const [ms, v] of [
      [13, 3.3],
      [22, -2.25],
      [39, 1.63],
      [63, -1.25],
      [86, 0.84],
    ]) {
      a[Math.round(sr * 0.001 * (ms + ch * (v > 0 ? 2.4 : -3.1)))] = v;
    }
  }
  return ir;
}
export function volume() {
  if (ctx) master.gain.value = options.mute ? 0 : options.volume;
}
export function pauseSound(stop) {
  if (ctx) stop ? ctx.suspend() : ctx.resume();
}
export function startAudio() {
  ctx?.close();
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context) return;
  ctx = new Context();
  bank.clear();
  previous.clear();
  master = ctx.createGain();
  master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
  volume();
  function buffer(seconds, decay) {
    let b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** decay;
    return b;
  }
  noise = buffer(2, 0);
  verb = ctx.createConvolver();
  verb.buffer = room();
  verb.connect(master);
  let hum = ctx.createOscillator(),
    hiss = ctx.createBufferSource();
  hum.frequency.value = 47;
  hiss.buffer = noise;
  hiss.loop = true;
  for (let s of [hum, hiss]) {
    let v = ctx.createGain();
    v.gain.value = s === hum ? 0.009 : 0.0009;
    s.connect(v).connect(master);
    s.start();
  }
  breath = ctx.createGain();
  breath.gain.value = 0.302;
  breath.connect(master);
  // Continuous breathing tracks lung flow, including manual reversals.
  air = [false, true].map((out) => {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    src.buffer = audioBuffer(windpipe(out));
    src.loop = true;
    filter.type = out ? "lowpass" : "highpass";
    filter.Q.value = 0.51;
    filter.frequency.value = out ? 1630 : 605;
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(breath);
    src.start();
    return { gain, filter, src };
  });
}
export const patches = {
  in: ["Вдох", 950, 0.58],
  out: ["Выдох", 460, 0.6],
  gasp: ["Всхлип"],
  heart: ["Пульс"],
  cough: ["Кашель"],
  belly: ["Живот", 125, 0.65],
  metal: ["Стальной настил"],
  wood: ["Доски"],
  duct: ["Вентиляция"],
  locker: ["Створки шкафа"],
  latch: ["Замок шкафа"],
  close: ["Закрытие двери"],
  stone: ["Бетон", 220, 0.21],
  water: ["Вода"],
  rug: ["Ковёр"],
  ring: ["Звон"],
  plastic: ["Пластик"],
  tin: ["Жесть"],
  foil: ["Алюминий"],
  film: ["Обёртка"],
  paper: ["Бумага"],
  box: ["Картон"],
  glass: ["Стекло"],
  wax: ["Воск", 390, 0.25],
  cloth: ["Ткань"],
  drink: ["Жидкость"],
  chew: ["Хруст", 2950, 0.09, 4],
  chem: ["Ампула", 5200, 0.32],
  spring: ["Механизм"],
  click: ["Щелчок"],
  beep: ["Писк", 1510, 0.55, 1, 1],
  air: ["Воздух", 1200, 0.54],
  rattle: ["Звон перил"],
  flint: ["Кремень"],
  fire: ["Горение", 3500, 0.52],
  door: ["Петли"],
  alarm: ["Маяк", 443, 0.85, 2, 2],
  danger: ["Погоня", 97, 0.95, 3, 2],
  end: ["Обрыв", 311, 1.2, 1, 2],
  sniff: ["Принюхивание", 540, 0.19, 2],
  bubble: ["Бульканье", 122, 0.13, 3, 1],
  arc: ["Разряд", 3450, 0.13, 3],
  shriek: ["Визг", 2780, 0.27, 2],
  inhale: ["Вдох ткани", 750, 0.19],
  v0: ["Щёлканье", 1760, 0.058, 4],
  v1: ["Сопение", 310, 0.57, 2],
  v2: ["Эхо", 2450, 0.72, 2, 1],
  v3: ["Пар", 102, 0.98],
  v4: ["Дробь", 420, 0.053, 9],
  v5: ["Статика", 6500, 0.17, 3],
  v6: ["Свист", 964, 0.91, 1, 1],
  v7: ["Шёпот", 980, 0.48, 2],
  v8: ["Бряцание", 1810, 0.18, 4, 2],
  v9: ["Хор", 1370, 0.36, 6],
};
// Sound events are on the world's XZ plane. Moving the listener also
// reorients sounds already playing, including scheduled parts of a cue.
export function updateListener(p) {
  const listener = ctx?.listener;
  if (!listener) return;
  const x = Math.sin(p.yaw),
    z = Math.cos(p.yaw),
    tilt = Math.sin(p.pitch),
    flat = Math.cos(p.pitch);
  if (!listener.forwardX) {
    listener.setPosition(p.x, 0, p.z);
    listener.setOrientation(
      -x * flat,
      tilt,
      -z * flat,
      x * tilt,
      flat,
      z * tilt,
    );
    return;
  }
  listener.positionX.value = p.x;
  listener.positionZ.value = p.z;
  listener.forwardX.value = -x * flat;
  listener.forwardY.value = tilt;
  listener.forwardZ.value = -z * flat;
  listener.upX.value = x * tilt;
  listener.upY.value = flat;
  listener.upZ.value = z * tilt;
}
export function captionText({ caption, p, t }) {
  if (!options.subs || !caption || caption.end <= t) return "";
  const { text, source } = caption;
  if (!source) return text;
  const dx = source.x - p.x,
    dz = source.z - p.z;
  const d = Math.hypot(dx, dz);
  if (d <= 1) return text;
  const x = Math.sin(p.yaw),
    z = Math.cos(p.yaw);
  const side = (dx * z - dz * x) / d;
  if (side < -0.32) return text + "  ◀ слева";
  if (side > 0.32) return text + "  справа ▶";
  return text + (dx * x + dz * z > 0 ? "  ↓ сзади" : "  ↑ впереди");
}
export function play(g, e) {
  if (e.channel !== "sound") return;
  let p = g.p,
    d = dist(e, p),
    [name, f, len, count = 1, tone = 0] = patches[e.mat] || patches.stone;
  if (d > 24) return;
  if (options.subs && (e.loud >= 18 || e.kind) && e.mat !== "heart" && d < 18)
    g.caption = {
      text: name + (e.kind && e.kind !== name ? " · " + e.kind : ""),
      source: d > 0.01 ? { x: e.x, z: e.z } : null,
      end: g.t + 1.5,
    };
  // Captions also work in browsers without Web Audio.
  if (!ctx) return;
  if (
    (e.mat === "in" || e.mat === "out") &&
    !e.fake &&
    d < 0.01 &&
    e.kind !== "Диктофон"
  )
    return;
  let dest = master;
  if (d > 0.01) {
    const walls = g.w.walls(p, e);
    let spatial = ctx.createPanner();
    spatial.panningModel = "HRTF";
    spatial.positionX.value = e.x;
    spatial.positionZ.value = e.z;
    spatial.rolloffFactor = 0.34;
    let low = ctx.createBiquadFilter();
    low.frequency.value =
      (p.cover?.phase === "inside" && !g.w.hides[p.cover.index].table
        ? 1450
        : 16000) /
      (1 + walls * 5);
    low.connect(spatial).connect(master);
    dest = low;
  }
  if (e.mimic) {
    const shift = ctx.createBiquadFilter(),
      delay = ctx.createDelay(),
      send = ctx.createGain();
    shift.type = "peaking";
    shift.frequency.value = e.pitch > 1 ? 2400 : 840;
    shift.gain.value = 8;
    delay.delayTime.value = 0.135;
    send.gain.value = 0.45;
    shift.connect(dest);
    shift.connect(delay).connect(send).connect(dest);
    send.connect(verb);
    dest = shift;
  }
  if (foley(g, e, dest, d)) return;
  let breathing = ["in", "out"].includes(e.mat);

  for (let i = 0; i < count; i++) {
    let time = ctx.currentTime + i * len * 0.66,
      source = tone ? ctx.createOscillator() : ctx.createBufferSource(),
      env = ctx.createGain(),
      filter = ctx.createBiquadFilter();
    let freq =
      f *
      (e.pitch ?? (e.fake ? 0.72 : 1)) *
      (1 + Math.random() * 0.18) *
      (e.mat === "danger" ? 1 + i * 0.064 : 1);
    if (tone) {
      source.type = tone === 2 ? "triangle" : "sine";
      source.frequency.value = freq;
      source.frequency.exponentialRampToValueAtTime(
        e.mat === "end" ? 20 : freq * 0.89,
        time + len,
      );
    } else {
      source.buffer = noise;
      filter.type = e.mat === "drink" ? "lowpass" : "bandpass";
      filter.frequency.value = freq;
      filter.frequency.linearRampToValueAtTime(
        freq * (i % 2 ? 1.4 : 0.62),
        time + len,
      );
      filter.Q.value = breathing ? 1.6 : 0.72;
    }
    let level =
      clamp(e.loud / 100, 0.035, 1) * (tone ? 0.16 : breathing ? 1.7 : 0.66);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(
      level,
      time + len * (breathing ? 0.38 : 0.08),
    );
    env.gain.exponentialRampToValueAtTime(0.0001, time + len);
    if (tone) filter.frequency.value = 15500;
    source.connect(filter);
    filter.connect(env).connect(dest);
    if (!breathing) {
      let wet = ctx.createGain();
      wet.gain.value = e.fake ? 0.9 : 0.08 / (1 + d);
      env.connect(wet).connect(verb);
    }
    source.start(time);
    source.stop(time + len + 0.01);
  }
}
export function audioStatus() {
  return { state: ctx?.state, gain: master?.gain.value, voices: bank.size };
}
export function quiet(p) {
  if (!air) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 2; i++) {
    const channel = air[i],
      flow = p.hold ? 0 : Math.max(0, p.flow * (i ? -1 : 1));
    const loud = Math.pow(flow, 0.66) * (p.volume / 100) * (i ? 0.98 : 0.95);
    const param = channel.gain.gain;
    param.setTargetAtTime(loud, now, p.hold ? 0.009 : flow ? 0.052 : 0.065);
    channel.filter.frequency.setTargetAtTime(
      i ? 1180 + 860 * p.lung : 550 + 335 * p.lung,
      now,
      0.085,
    );
    channel.src.playbackRate.setTargetAtTime(
      (i ? 0.91 : 1.035) + p.lung * 0.055,
      now,
      0.112,
    );
  }
}
const trim = {
  stone: 0.91,
  metal: 0.84,
  duct: 0.82,
  water: 0.96,
  rug: 0.49,
  wood: 0.88,
  flint: 0.83,
  ring: 0.56,
  cloth: 0.71,
  drink: 0.8,
  plastic: 0.77,
  door: 0.92,
  close: 0.88,
  spring: 0.72,
  paper: 0.8,
  gasp: 0.72,
  cough: 0.68,
};
function foley(g, e, dest, d) {
  const step = !!e.gait;
  const id = e.mat === "stone" && !step ? "knock" : e.mat;
  if (!Object.hasOwn(durations, id)) return false;
  const foot = floors.includes(id);
  const variants = foot ? 6 : id === "heart" ? 1 : 3;
  const prev = previous.get(id) ?? -1;
  let index = Math.floor(
    Math.random() * (variants - (prev >= 0 && variants > 1 ? 1 : 0)),
  );
  if (prev >= 0 && index >= prev && variants > 1) index++;
  previous.set(id, index);
  const name = id + index;
  if (!bank.has(name)) bank.set(name, audioBuffer(synth(id, index)));
  const src = ctx.createBufferSource(),
    level = ctx.createGain();
  src.buffer = bank.get(name);
  const creep = e.gait === "creep",
    run = e.gait === "run",
    ownStep = step && e.side && !e.fake && d < 0.01;
  let speed =
    (0.948 + Math.random() * 0.103) * (creep ? 0.87 : run ? 1.105 : 1);
  if (e.slow) speed *= 0.66;
  if (e.mimic) speed *= e.pitch;
  let gain =
    (trim[id] ?? 1) * 0.166 * Math.pow(clamp(e.loud / 24, 0.06, 3.3), 0.71);
  if (id === "heart") {
    const bpm = g.p.bpm;
    speed = clamp(0.925 + (bpm - 65) * 0.003, 0.91, 1.34);
    gain = 0.034 + Math.max(0, bpm - 68) * 0.00109;
  }
  src.playbackRate.value = speed;
  level.gain.value = gain * (0.92 + Math.random() * 0.14);
  let tail = src;
  if (creep || id === "rug" || e.slow || e.kind === "Диктофон") {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = id === "rug" ? 1710 : creep ? 2010 : 3550;
    filter.Q.value = 0.42;
    tail = tail.connect(filter);
  }
  if (ownStep) {
    const pan = ctx.createStereoPanner();
    pan.pan.value = e.side * (creep ? 0.065 : 0.121);
    tail = tail.connect(pan);
  }
  tail.connect(level).connect(dest);
  if (id !== "heart") {
    const send = ctx.createGain();
    const roomSend = id === "rug" ? 0.028 : id === "duct" ? 0.205 : 0.113;
    send.gain.value = (e.fake ? 0.31 : roomSend) / (1 + d * 0.77);
    if (g.p.cover?.phase === "inside") send.gain.value *= 0.25;
    level.connect(send).connect(verb);
  }
  src.start();
  return true;
}
