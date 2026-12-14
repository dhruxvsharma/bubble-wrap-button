/* ------------------------------------------------------------------------------------ */
/* Sound for the bubble wrap button. Everything is synthesized sample by sample, so it    */
/* ships no audio files, and no two pops are ever quite the same.                         */
/*                                                                                        */
/* A real pop, close up, is a few things at once:                                         */
/*  - the crack: the film tearing, a broadband snap a millisecond long, sometimes in two  */
/*    steps as the tear runs;                                                             */
/*  - the pock: the burst of compressed air, ringing briefly at the pitch of its cavity;  */
/*  - the thock: the thumb and the table underneath, felt more than heard;                */
/*  - the sigh: the air rushing out;                                                      */
/*  - the settle: the film relaxing after, a tick or two.                                 */
/* Squeezing first gives the creak of plastic sliding on itself. The sheet coming off is  */
/* a crackle of hundreds of tiny ticks, and a fresh sheet is a soft run of breaths.       */
/* ------------------------------------------------------------------------------------ */

import { POPS_BASE64, POP_COUNT, POP_LENGTH, POP_RATE } from "./bubble-wrap-sound-pops";

type Samples = Float32Array;

/* The pop itself is real: seven close-up recordings of bubble wrap going (see bubble-wrap-sound-pops),
   picked at random and nudged in pitch and level each time, so no two in a row are the same. A pop is
   too rich and too quick to fake well. Everything around it is synthesized to match. */

let popData: Samples[] | null = null;

/** The seven recorded pops, decoded once. */
export function realPops(): Samples[] {
  if (popData) return popData;
  const bytes = atob(POPS_BASE64);
  const all = new Int16Array(bytes.length / 2);
  for (let i = 0; i < all.length; i++) {
    const v = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
    all[i] = v > 32767 ? v - 65536 : v;
  }
  popData = Array.from({ length: POP_COUNT }, (_, n) => {
    const out = new Float32Array(POP_LENGTH);
    for (let i = 0; i < POP_LENGTH; i++) out[i] = all[n * POP_LENGTH + i] / 32768;
    return out;
  });
  return popData;
}
export { POP_RATE };

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const vary = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** A two-pole filter (RBJ cookbook), run over samples in place. */
function biquad(x: Samples, sr: number, type: "bandpass" | "highpass" | "lowpass", freq: number, q: number) {
  const w = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (type === "bandpass") [b0, b1, b2] = [alpha, 0, -alpha];
  else if (type === "highpass") [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  else [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = y;
    x[i] = y;
  }
  return x;
}

/** Noise with an envelope: an attack in seconds, then an exponential decay with time constant tau. */
function noiseBurst(sr: number, length: number, start: number, attack: number, tau: number, amp: number) {
  const out = new Float32Array(length);
  const s0 = Math.floor(start * sr);
  for (let i = s0; i < length; i++) {
    const t = (i - s0) / sr;
    const env = (attack > 0 ? Math.min(1, t / attack) : 1) * Math.exp(-t / tau);
    if (env < 1e-4 && t > attack) break;
    out[i] = (Math.random() * 2 - 1) * env * amp;
  }
  return out;
}

const mix = (into: Samples, from: Samples) => {
  for (let i = 0; i < into.length; i++) into[i] += from[i];
  return into;
};

/** Warmth and a little glue: soft saturation, then set to a peak level. */
function finish(x: Samples, peak: number, drive = 1.6) {
  const norm = Math.tanh(drive);
  let max = 0;
  for (let i = 0; i < x.length; i++) {
    x[i] = Math.tanh(x[i] * drive) / norm;
    max = Math.max(max, Math.abs(x[i]));
  }
  if (max > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / max;
  // A few samples of fade at the end, so nothing ever clicks off.
  const fade = Math.min(x.length, 64);
  for (let i = 0; i < fade; i++) x[x.length - 1 - i] *= i / fade;
  return x;
}

/**
 * A soft tonal blip: a sine that glides from f0 to f1 over `glide` seconds and dies away over
 * `tau`, with a gentle attack so it never clicks. Rounder and kinder to the ear than noise.
 */
function blip(out: Samples, sr: number, start: number, f0: number, f1: number, glide: number, tau: number, amp: number, attack = 0.0006) {
  const s0 = Math.floor(start * sr);
  let phase = 0;
  for (let i = s0; i < out.length; i++) {
    const t = (i - s0) / sr;
    const env = (1 - Math.exp(-t / attack)) * Math.exp(-t / tau);
    if (t > attack * 4 && env < 1e-4) break;
    const f = f1 + (f0 - f1) * Math.exp(-t / glide);
    phase += (2 * Math.PI * f) / sr;
    out[i] += Math.sin(phase) * env * amp;
  }
}

/** The plastic giving under a thumb: stick-slip, a run of tiny catches speeding up as it tightens. */
export function squeezeSamples(sr: number): Samples {
  const dur = 0.085 * vary(0.15);
  const len = Math.floor(sr * (dur + 0.02));
  const out = new Float32Array(len);
  let t = 0;
  const f0 = rand(70, 100);
  const f1 = rand(170, 240);
  while (t < dur) {
    const p = t / dur;
    const i = Math.floor(t * sr);
    const env = Math.min(1, p / 0.25) * (1 - Math.max(0, (p - 0.75) / 0.25));
    out[i] += (0.5 + Math.random() * 0.5) * env;
    t += (1 / (f0 + (f1 - f0) * p)) * vary(0.18);
  }
  const squeak = biquad(out.slice(), sr, "bandpass", rand(1600, 2200), 7);
  const grit = biquad(out, sr, "bandpass", rand(3600, 4600), 2.5);
  for (let i = 0; i < len; i++) squeak[i] = squeak[i] * 1.0 + grit[i] * 0.5;
  return finish(squeak, 0.12, 1.2);
}

/** The spent sheet taken up on its roll: a crackle that swells and passes, hundreds of tiny ticks. */
export function crinkleSamples(sr: number, dur: number): Samples {
  const len = Math.floor(sr * (dur + 0.06));
  const out = new Float32Array(len);
  const shape = (p: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, p))) ** 0.7;
  let t = rand(0, 0.01);
  while (t < dur) {
    const p = t / dur;
    // Mostly faint ticks, now and then a louder snap: the way real crumpling is.
    const amp = Math.min(1, 0.03 / Math.pow(Math.random(), 0.8)) * (0.25 + 0.75 * shape(p));
    const s0 = Math.floor(t * sr);
    const width = Math.floor(sr * rand(0.00008, 0.0004));
    for (let j = 0; j < width && s0 + j < len; j++) out[s0 + j] += (Math.random() * 2 - 1) * amp * (1 - j / width);
    t += -Math.log(1 - Math.random()) / (25 + 130 * shape(p));
  }
  biquad(out, sr, "highpass", 1700, 0.7);
  biquad(out, sr, "lowpass", 7000, 0.7); // papery, not hissy
  // Under the ticks, the faint rustle of film sliding over itself.
  const rustle = noiseBurst(sr, len, 0, 0, 1e9, 1);
  biquad(rustle, sr, "bandpass", 3800, 0.8);
  for (let i = 0; i < len; i++) out[i] += rustle[i] * 0.012 * shape(i / sr / dur);
  return finish(out, 0.3, 1.3);
}

/** A fresh sheet laid down: each bubble filling with air, a soft rising bloop, one after another. */
export function inflateSamples(sr: number, dur: number, count = 8): Samples {
  const len = Math.floor(sr * (dur + 0.12));
  const out = new Float32Array(len);
  for (let n = 0; n < count; n++) {
    const at = (n / count) * dur * vary(0.05);
    // Rising, the opposite of a pop: air going in. Each a little higher, so the sheet fills up the scale.
    blip(out, sr, at, 320 + n * 22, 560 + n * 34, 0.028, 0.032, 0.5, 0.007);
  }
  // A whisper of air underneath, low and smooth.
  const air = noiseBurst(sr, len, 0, 0.12, 0.5, 0.05);
  mix(out, biquad(air, sr, "lowpass", 700, 0.7));
  return finish(out, 0.13, 1.05);
}

/**
 * After the press's pop, two soft notes that rise, a small "done". For a destructive action they
 * fall instead, lower and quieter: settled, not pleased.
 */
export function doneSamples(sr: number, { solemn = false }: { solemn?: boolean } = {}): Samples {
  const len = Math.floor(sr * 0.75);
  const out = new Float32Array(len);
  const notes: (readonly [number, number, number, number])[] = solemn
    ? [
        [0, 440, 0.12, 0.16],
        [0.08, 330, 0.11, 0.24],
      ]
    : [
        [0, 659, 0.13, 0.15],
        [0.08, 988, 0.12, 0.24],
      ];
  for (const [at, f, amp, tau] of notes) {
    // Soft-attacked sines with a faint octave: warm, like a felt mallet, never a bell.
    blip(out, sr, at, f, f, 1, tau, amp, 0.006);
    blip(out, sr, at, f * 2, f * 2, 1, tau * 0.4, amp * 0.12, 0.006);
  }
  return finish(out, 0.32, 1.05);
}

/* ------------------------------------------------------------------------------------ */
/* Playback.                                                                              */
/* ------------------------------------------------------------------------------------ */

let audio: AudioContext | null = null;
let bus: AudioNode | null = null;

/** The shared audio context, woken up if the browser had it suspended. Call it from a gesture. */
export function sfx() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
    return audio;
  } catch {
    return null; // no audio: the button still works, silently
  }
}

/**
 * Everything plays through one small chain: a gentle compressor so a fast run of pops stays even,
 * and a whisper of a small room, close and dry, the way bubble wrap sounds right under your hands.
 */
function master(ctx: AudioContext) {
  if (bus) return bus;
  const input = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 8;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.002;
  comp.release.value = 0.09;
  const room = ctx.createConvolver();
  const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.16), ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.028));
    biquad(d, ctx.sampleRate, "lowpass", 5000, 0.7);
  }
  room.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.12;
  // Kind to the ear: the very top taken down a little, a little warmth added underneath.
  const air = ctx.createBiquadFilter();
  air.type = "highshelf";
  air.frequency.value = 8500;
  air.gain.value = -3.5;
  const warmth = ctx.createBiquadFilter();
  warmth.type = "lowshelf";
  warmth.frequency.value = 220;
  warmth.gain.value = 2.5;
  input.connect(air).connect(warmth);
  warmth.connect(comp);
  warmth.connect(room).connect(wet).connect(comp);
  const out = ctx.createGain();
  out.gain.value = 0.9;
  comp.connect(out).connect(ctx.destination);
  bus = input;
  return bus;
}

/** Play samples now, or `at` seconds from now; `pan` from -1 (left) to 1 (right), optionally sweeping to `panTo`. */
function play(
  samples: Samples,
  { at = 0, pan = 0, panTo, gain = 1, sampleRate, rate = 1 }: { at?: number; pan?: number; panTo?: number; gain?: number; sampleRate?: number; rate?: number } = {},
) {
  const ctx = sfx();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, samples.length, sampleRate ?? ctx.sampleRate);
  buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const level = ctx.createGain();
  level.gain.value = gain;
  const panner = ctx.createStereoPanner();
  const t = ctx.currentTime + at;
  panner.pan.setValueAtTime(pan, t);
  if (panTo !== undefined) panner.pan.linearRampToValueAtTime(panTo, t + samples.length / buffer.sampleRate / rate);
  source.connect(level).connect(panner).connect(master(ctx));
  source.start(t);
}

const rate = () => sfx()?.sampleRate ?? 48000;

/** A different recorded pop from the last one, every time. */
let lastPop = -1;
function nextPop() {
  let i = Math.floor(Math.random() * POP_COUNT);
  if (i === lastPop) i = (i + 1 + Math.floor(Math.random() * (POP_COUNT - 1))) % POP_COUNT;
  lastPop = i;
  return i;
}

export const sounds = {
  /** The plastic giving under a thumb, just before it goes. */
  squeeze(pan = 0) {
    play(squeezeSamples(rate()), { pan });
  },
  /** One bubble going, where it is on the button. */
  pop(pitch = 1, pan = 0) {
    play(realPops()[nextPop()], { sampleRate: POP_RATE, rate: pitch * vary(0.04), gain: 0.85 * vary(0.1), pan });
  },
  /** The spent sheet taken up on its roll, travelling left to right with it. */
  crinkle(dur = 0.82) {
    play(crinkleSamples(rate(), dur), { pan: -0.55, panTo: 0.55 });
  },
  /** A fresh sheet laid down, breath by breath, left to right. */
  inflate(dur = 0.82) {
    play(inflateSamples(rate(), dur), { pan: -0.45, panTo: 0.45 });
  },
  /** The press itself. */
  press(pan = 0, solemn = false) {
    // The fullest of the recorded pops, played a little slower, so it lands bigger and deeper.
    play(realPops()[1], { sampleRate: POP_RATE, rate: 0.82, gain: 1, pan: pan * 0.6 });
    play(doneSamples(rate(), { solemn }), { at: 0.06, pan: pan * 0.3 });
  },
};
