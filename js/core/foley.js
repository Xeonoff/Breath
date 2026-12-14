// Original synthesis. Measured log-band energies are control data only (see AUDIO.md).
import { rate, hop, bands, contours } from "./timbres.js";
import { random } from "./base.js";
export { rate };
const alphabet =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
const curves = Object.fromEntries(
  Object.entries(contours).map(([key, data]) => [
    key,
    Float32Array.from(data, (ch) =>
      ch === "0" ? 0 : 10 ** ((alphabet.indexOf(ch) - 63) / 20),
    ),
  ]),
);
const tau = 2 * Math.PI;
function peak(x) {
  let v = 0;
  for (let i = 0; i < x.length; i++) v = Math.max(v, Math.abs(x[i]));
  return v || 1;
}

// Excite a bank of narrow resonators with fresh white noise, interpolating the
// energy of each band every 7 ms. Neither phase nor individual samples survive.
function resynth(name, r, seconds = 0) {
  const curve = curves[name],
    count = bands.length,
    frames = curve.length / count;
  const n = seconds ? Math.round(seconds * rate) : frames * hop;
  const signal = new Float32Array(n),
    noise = new Float32Array(n + 800);
  for (let i = 0; i < noise.length; i++) noise[i] = r() + r() + r() - 1.5;
  for (let b = 0; b < count; b++) {
    const freq = bands[b] * (0.975 + 0.05 * r()),
      omega = (tau * freq) / rate;
    const alpha = Math.sin(omega) / (2 * (freq < 150 ? 2.4 : 4.6));
    const c = alpha / (1 + alpha),
      p = (2 * Math.cos(omega)) / (1 + alpha),
      q = (alpha - 1) / (1 + alpha);
    const gain = (0.84 + 0.3 * r()) / Math.sqrt(c);
    let last = 0,
      prev = 0;
    for (let i = 2; i < 800; i++) {
      const y = c * (noise[i] - noise[i - 2]) + p * last + q * prev;
      prev = last;
      last = y;
    }
    for (let k = 0; k < n; k += hop) {
      const idx = seconds ? b : b + (k / hop) * count;
      let amp = curve[idx] * gain;
      const next = seconds ? amp : (curve[idx + count] || 0) * gain;
      const da = (next - amp) / hop,
        end = Math.min(n, k + hop);
      for (let i = k; i < end; i++) {
        const y = c * (noise[i + 800] - noise[i + 798]) + p * last + q * prev;
        signal[i] += amp * y;
        prev = last;
        last = y;
        amp += da;
      }
    }
  }
  return signal;
}

export function windpipe(out) {
  const r = random(out ? 254 : 218);
  const data = resynth(out ? "mouth" : "nose", r, out ? 2.71 : 2.39);
  // Seamless overlap and a slow, irregular fluctuation of the air stream.
  const fade = 2400,
    n = data.length - fade;
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const a = (Math.min(1, i / fade) * Math.PI) / 2;
    if (i < fade) data[i] = Math.sin(a) * data[i] + Math.cos(a) * data[n + i];
    data[i] *=
      1 +
      0.086 * Math.sin((tau * i * 19) / n) +
      0.06 * Math.sin((tau * i * 33) / n);
    energy += data[i] * data[i];
  }
  const scale = 0.19 / Math.sqrt(energy / n);
  for (let i = 0; i < n; i++) data[i] *= scale;
  return data.slice(0, n);
}

export const floors = ["stone", "metal", "rug", "water", "wood", "duct"];
export const durations = {
  stone: 0.41,
  metal: 0.57,
  duct: 0.61,
  rug: 0.37,
  wood: 0.5,
  water: 0.56,
  door: 0.81,
  close: 0.82,
  locker: 0.52,
  latch: 0.33,
  flint: 0.146,
  heart: 0.46,
  glass: 0.65,
  tin: 0.45,
  ring: 0.54,
  rattle: 0.84,
  spring: 0.43,
  cloth: 0.52,
  paper: 0.53,
  box: 0.38,
  film: 0.44,
  foil: 0.43,
  plastic: 0.43,
  drink: 0.58,
  gasp: 0.61,
  cough: 1,
  knock: 0.63,
  click: 0.17,
};
export function synth(key, variant = 0) {
  if (!durations[key]) return null;
  const r = random(
    211 + variant * 101 + Object.keys(durations).indexOf(key) * 1033,
  );
  const out = new Float32Array(Math.ceil(rate * durations[key]));
  function layer(name, start, gain, speed = 1, cut = 10) {
    const s = resynth(name, r),
      scale = gain / peak(s),
      offset = Math.round(start * rate);
    const length = Math.min(
      out.length - offset,
      Math.floor((s.length - 1) / speed),
      Math.floor(cut * rate),
    );
    for (let i = 0; i < length; i++) {
      const pos = i * speed,
        j = Math.floor(pos);
      const ramp = Math.min(1, i / 18, (length - i) / 170);
      out[i + offset] += ramp * scale * (s[j] + (pos - j) * (s[j + 1] - s[j]));
    }
  }
  function mode(t, hz, gain, decay, endHz = hz, attack = 0.0015) {
    let phase = r() * 0.4;
    for (
      let i = Math.floor(rate * t), k = 0;
      i < out.length && k < decay * 7;
      i++, k += 1 / rate
    ) {
      phase +=
        (tau * (endHz + (hz - endHz) * Math.exp(-k / (decay * 0.55)))) / rate;
      out[i] +=
        gain * Math.min(k / attack, 1) * Math.exp(-k / decay) * Math.sin(phase);
    }
  }
  const toe = 0.052 + 0.051 * r(),
    side = variant % 2 ? 1.025 : 0.975;
  if (floors.includes(key)) {
    // Weight transfer from heel to forefoot. Soft pile absorbs the high transient.
    const soft = key === "rug",
      wet = key === "water";
    const weight = soft ? 0.063 : wet ? 0.09 : 0.2;
    mode(0.002, 132 * side, weight, 0.027, 62, 0.006);
    mode(toe, 102 * side, weight * 0.43, 0.035, 57, 0.009);
    layer(
      "hard" + (variant % 2),
      0.004,
      soft ? 0.17 : wet ? 0.13 : 0.386,
      0.9 + 0.15 * r(),
    );
    layer("fabric", 0.007, soft ? 0.17 : 0.065, 0.88 + 0.45 * r(), 0.21);
    if (key === "stone") {
      layer("heel" + (variant % 3), 0.006, 0.56, side);
      layer(
        "sole" + ((variant >> 1) % 2),
        toe,
        0.19 + r() * 0.31,
        0.78 + 0.24 * r(),
      );
      layer("scrape", toe + 0.012, 0.066 + 0.091 * r(), 0.9 + r() * 0.33, 0.19);
    } else if (soft) {
      layer("rug" + (variant % 2), 0.014, 0.24, 0.69 + 0.16 * r());
      layer("fabric", toe, 0.25, 0.72 + r() * 0.27, 0.24);
    } else if (wet) {
      layer("splash" + (variant % 3), 0.002, 0.82, 0.87 + 0.12 * r());
      layer(
        "splash" + ((variant + 1) % 3),
        toe + 0.053,
        0.39,
        0.82 + 0.25 * r(),
      );
      for (let j = 0; j < 24; j++) {
        const f = 320 + r() ** 2 * 2260;
        mode(
          0.036 + r() * 0.303,
          f,
          0.013 + 0.044 * r(),
          0.006 + 0.009 * r(),
          f * 1.15,
        );
      }
    } else if (key === "wood") {
      layer("board" + (variant % 3), 0, 0.8, 0.82 + 0.18 * r());
      layer("sole" + (variant % 2), toe, 0.25, 0.75);
      mode(0.003, 184 * side, 0.19, 0.043);
      mode(0.014, 348, 0.083, 0.052);
      if (variant === 2 || variant === 5)
        layer("creak", toe, 0.087, 0.75, 0.31);
    } else {
      const hollow = key === "duct";
      layer("steel" + (variant % 3), 0.001, 0.57, hollow ? 0.72 : 0.92);
      layer(hollow ? "sheet" : "bar", toe, 0.25, hollow ? 0.59 : 1);
      for (const [hz, decay] of [
        [189, 0.09],
        [386, 0.076],
        [732, 0.044],
        [1357, 0.048],
        [2366, 0.053],
      ])
        mode(
          0.003 + r() * 0.006,
          hz * (hollow ? 0.64 : 1),
          0.166 * Math.sqrt(236 / hz),
          decay,
        );
      if (hollow) layer("scrape", toe, 0.13, 0.81, 0.27);
    }
    // The initial contact is spread over the pile, or displaced by shallow water.
    const attack = soft ? 0.043 : wet ? 0.021 : 0.006;
    for (let i = 0; i < attack * rate; i++)
      out[i] *= 0.08 + 0.92 * (i / (rate * attack));
  } else
    switch (key) {
      case "door":
      case "close": {
        const closing = key === "close";
        layer(closing ? "lever" : "bolt", 0, 0.54, 0.87);
        layer("creak", 0.042, closing ? 0.18 : 0.23, 0.68 + r() * 0.11);
        layer(closing ? "slam" : "shut", 0.39, closing ? 0.95 : 0.29, 0.84);
        mode(closing ? 0.4 : 0.05, 129, 0.2, 0.071, 88);
        mode(0.396, 232, 0.13, 0.074);
        break;
      }
      case "locker":
        layer("lever", 0, 0.7, 0.84);
        layer("sheet", 0.073, 0.34, 0.76);
        layer("creak", 0.055, 0.14, 0.87);
        break;
      case "latch":
        layer("bolt", 0, 0.78, 1.27);
        layer("shut", 0.048, 0.51, 1.17);
        mode(0.05, 282, 0.14, 0.06);
        break;
      case "flint":
        layer("scrape", 0, 0.23, 2.3, 0.041);
        layer("bolt", 0.023, 0.76, 2.5, 0.108);
        mode(0.042, 3810, 0.1, 0.012);
        break;
      case "heart":
        for (const [t, v] of [
          [0, 1],
          [0.161, 0.63],
        ]) {
          mode(t, 87, v, 0.039, 43, 0.012);
          mode(t + 0.014, 119, v * 0.29, 0.028, 67, 0.009);
          mode(t + 0.024, 57, v * 0.34, 0.048, 41, 0.023);
        }
        break;
      case "knock":
        layer("hard0", 0, 0.58, 0.75);
        layer("board2", 0.019, 0.56, 0.69);
        mode(0.02, 146, 0.32, 0.076, 101);
        break;
      case "ring":
        layer("chime", 0, 0.8, 0.84 + r() * 0.29);
        layer("spring", 0.04, 0.14, 1.18);
        break;
      case "tin":
        layer("sheet", 0, 0.79, 0.89);
        layer("bar", 0.033, 0.35, 0.75);
        break;
      case "rattle":
        layer("bar", 0, 0.8, 0.63);
        layer("chime", 0.17, 0.27, 0.8);
        mode(0, 595, 0.2, 0.15);
        break;
      case "spring":
        layer("spring", 0, 0.68, 1.18);
        layer("lock", 0.038, 0.24, 1.7, 0.25);
        break;
      case "click":
        layer("bolt", 0, 0.7, 1.9);
        layer("spring", 0.044, 0.25, 1.78, 0.105);
        break;
      case "glass":
        layer("bar", 0, 0.4, 1.55);
        for (const f of [1297, 2183, 3642, 5731])
          mode(0.002, f, 0.2, 0.085 + r() * 0.07);
        break;
      case "cloth":
        layer("fabric", 0, 0.65, 1.12);
        layer("scrape", 0.015, 0.18, 1.4);
        break;
      case "paper":
        layer("page", 0, 0.85, 0.92 + r() * 0.23);
        break;
      case "box":
        layer("page", 0, 0.64, 0.68, 0.33);
        layer("board1", 0.11, 0.28, 1.42);
        break;
      case "plastic":
        layer("bottle", 0, 0.78, 1.46);
        layer("crush", 0.074, 0.32, 1.55, 0.17);
        break;
      case "film":
      case "foil":
        layer("crush", 0, 0.78, key === "film" ? 1.42 : 0.9);
        if (key === "foil") layer("sheet", 0.074, 0.23, 1.66);
        break;
      case "drink":
        layer("sip", 0, 0.39, 1.48, 0.32);
        layer("gulp", 0.218, 0.7, 0.81);
        mode(0.25, 405, 0.08, 0.044, 248);
        break;
      case "gasp":
        layer("gasp", 0, 0.8, 1.05);
        break;
      case "cough":
        layer("cough", 0, 0.82, 0.99);
        break;
    }
  // Bound both RMS and peak so that long rustles don't swamp short impacts.
  let energy = 0;
  for (let i = 0; i < out.length; i++) energy += out[i] * out[i];
  const scale = Math.min(
    0.92 / peak(out),
    0.127 / Math.sqrt(energy / out.length),
  );
  for (let i = 0; i < out.length; i++)
    out[i] *= scale * Math.min(1, (out.length - i) / 210);
  return out;
}
