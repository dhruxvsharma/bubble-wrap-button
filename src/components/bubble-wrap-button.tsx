"use client";

import * as React from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { cn } from "@/lib/utils";
import { sfx, sounds } from "./bubble-wrap-sound";

type WrapState = "wrapped" | "finishing" | "armed" | "fired" | "rewrapping";
type BubbleState = "full" | "pressed" | "tense" | "popped";
export type WrapTone = "color" | "crimson" | "amber" | "violet" | "mono" | "pearl";

/**
 * Each finish as the variables everything else is drawn from. A tone sets its surface and its
 * success colour, and, where either is light, the ink and seal that sit on it (--wrap-fg at rest,
 * --wrap-done-* once pressed). Shades, glows and edges are all derived.
 */
const TONES: Record<WrapTone, string[]> = {
  color: [
    "[--wrap-surface:oklch(0.54_0.19_262)] [--wrap-shadow:oklch(from_var(--wrap-surface)_calc(l_-_0.2)_calc(c_*_0.95)_calc(h_+_4))]",
    "[--wrap-done:oklch(from_var(--wrap-surface)_calc(l_+_0.02)_calc(c_*_0.78)_166)]",
  ],
  crimson: [
    // A clear, serious red: true red rather than pink, so it reads as considered rather than playful.
    "[--wrap-surface:oklch(0.52_0.205_26)] [--wrap-shadow:oklch(from_var(--wrap-surface)_calc(l_-_0.22)_calc(c_*_0.9)_calc(h_+_4))]",
    // Done is not a celebration: it settles into a deep, quiet charcoal-red.
    "[--wrap-done:oklch(0.25_0.045_22)] [--wrap-haze:0.8]",
  ],
  amber: [
    // Honey: deep enough for white ink, warm all the way into its glow.
    "[--wrap-surface:oklch(0.62_0.155_58)] [--wrap-shadow:oklch(from_var(--wrap-surface)_calc(l_-_0.26)_calc(c_*_0.95)_calc(h_-_14))]",
    "[--wrap-done:oklch(0.6_0.13_158)]",
  ],
  violet: [
    "[--wrap-surface:oklch(0.5_0.21_292)] [--wrap-shadow:oklch(from_var(--wrap-surface)_calc(l_-_0.2)_calc(c_*_0.95)_calc(h_+_6))]",
    // Mint rather than plain green: cooler, so it sits well against the violet it replaces.
    "[--wrap-done:oklch(0.62_0.12_172)]",
  ],
  mono: [
    // Black glass: a hint of cool in the black so it never reads as flat, silver where it catches light.
    "[--wrap-surface:oklch(0.19_0.006_265)] [--wrap-shadow:oklch(0.06_0.004_265)] [--wrap-haze:0.7]",
    // Pressed, it turns to white porcelain, and the ink and seal turn black.
    "[--wrap-done:oklch(0.96_0.003_265)]",
    "[--wrap-done-ink:oklch(0.2_0.004_265)] [--wrap-done-ink-foot:oklch(0.36_0.004_265)] [--wrap-done-air:oklch(0.3_0.004_265)]",
    "[--wrap-done-shadow:oklch(0.86_0.003_265)] [--wrap-done-seal:oklch(0.2_0.004_265)] [--wrap-done-tick:white] [--wrap-done-lip:rgb(0_0_0/0.35)] [--wrap-done-shine:0.3]",
  ],
  pearl: [
    // Frosted white glass, cool silver in its shade, with graphite ink pressed into it.
    "[--wrap-surface:oklch(0.87_0.02_250)] [--wrap-shadow:oklch(0.5_0.04_254)] [--wrap-haze:0.9] [--wrap-milk:oklch(0.62_0.05_254)] [--wrap-shade:1.35] [--wrap-depth:1.55]",
    "[--wrap-fg:oklch(0.28_0.015_255)] [--wrap-ink:oklch(0.3_0.015_255)] [--wrap-ink-foot:oklch(0.42_0.02_255)]",
    // Pressed, it turns to black glass, and the ink goes white again.
    "[--wrap-done:oklch(0.2_0.008_262)] [--wrap-done-ink:white] [--wrap-done-ink-foot:oklch(0.85_0.005_262)]",
  ],
};

export interface BubbleWrapButtonProps extends Omit<React.ComponentProps<"button">, "children"> {
  /** The action label, read through the bubble wrap. */
  children?: React.ReactNode;
  /** Diameter of a bubble, in pixels. The sheet fills the button with as many as fit. */
  bubbleSize?: number;
  /** How many bubbles must be popped before the button can be pressed. */
  popsToArm?: number;
  /** What the button says once pressed. */
  confirmedLabel?: React.ReactNode;
  /** Milliseconds after a press before a fresh strip of bubble wrap goes back on. 0 keeps it unwrapped. */
  resetAfter?: number;
  /**
   * The finish, and what it turns to when pressed:
   * - "color": lit blue, turning green.
   * - "crimson": for destructive actions. Red, settling to a calm, deep charcoal-red rather than a cheer.
   * - "amber": warm honey with a golden glow, turning green.
   * - "violet": iris deepening to lilac, turning mint.
   * - "mono": black glass with silver light, turning white porcelain.
   * - "pearl": frosted white glass with cool silver light, turning black glass.
   * Any of them can be retinted with --wrap-surface and --wrap-done.
   */
  tone?: WrapTone;
  /** Play the pop, crinkle and inflate sounds. */
  sound?: boolean;
  /** Called after every pop, with how many pops are still needed. */
  onPop?: (remaining: number) => void;
  /** Called when the wrap comes off and the button can be pressed. */
  onArm?: () => void;
}

const buzz = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // vibration is a nicety
  }
};

/* ------------------------------------------------------------------------------------ */
/* Geometry                                                                             */
/* ------------------------------------------------------------------------------------ */

/** A small seeded random, so every bubble keeps its own quirks across renders. */
function seeded(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const f = (v: number) => v.toFixed(2);

/** A closed, smooth curve through points, using them as handles between their midpoints. */
function smooth(pts: (readonly [number, number])[]) {
  const n = pts.length;
  const mid = (i: number) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  let d = `M${f(mid(0)[0])} ${f(mid(0)[1])}`;
  for (let i = 1; i <= n; i++) d += `Q${f(pts[i % n][0])} ${f(pts[i % n][1])} ${f(mid(i)[0])} ${f(mid(i)[1])}`;
  return d + "Z";
}

/** The outline of a dome: never quite round, sometimes with a flat side where the seal pinched it. */
function rimPoints(rand: () => number, r: number, wobble: number) {
  const n = 14;
  const facet = rand() < 0.35 ? Math.floor(rand() * n) : -1;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    let k = 1 + (rand() - 0.5) * wobble;
    if (i === facet || i === (facet + 1) % n) k -= 0.07;
    return [Math.cos(a) * r * k, Math.sin(a) * r * k] as const;
  });
}

/** A highlight that follows the curve of the dome, thick in the middle, crinkled along its length. */
function streak(rand: () => number, r: number, from: number, sweep: number, radius: number, thick: number) {
  const steps = 9;
  const outer: [number, number][] = [];
  const inner: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = ((from + sweep * u) * Math.PI) / 180;
    const t = thick * Math.sin(Math.PI * u) ** 0.8;
    const jitter = (rand() - 0.5) * r * 0.05;
    outer.push([Math.cos(a) * (radius + t / 2 + jitter), Math.sin(a) * (radius + t / 2 + jitter)]);
    inner.push([Math.cos(a) * (radius - t / 2 + jitter), Math.sin(a) * (radius - t / 2 + jitter)]);
  }
  const pts = [...outer, ...inner.reverse()];
  return `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z`;
}

interface Dome {
  rim: string;
  inner: string;
  rotate: number;
  sx: number;
  sy: number;
  streaks: string[];
  glint: { x: number; y: number; r: number } | null;
  bounce: string;
  /** Some bubbles never got their full share of air. */
  soft: boolean;
  /** A wrinkle across a soft bubble. */
  wrinkle: string | null;
  /** How strongly this one catches the light. */
  shine: number;
  rimShine: number;
}

function dome(seed: number, r: number): Dome {
  const rand = seeded(seed);
  const soft = rand() < 0.12;
  const pts = rimPoints(rand, r, 0.07);
  const from = 192 + rand() * 26;
  const sweep = 42 + rand() * 38;
  const streaks = [streak(rand, r, from, sweep, r * (0.6 + rand() * 0.12), r * (0.12 + rand() * 0.1))];
  if (rand() < 0.55) {
    const gap = 10 + rand() * 12;
    streaks.push(streak(rand, r, from + sweep + gap, 14 + rand() * 20, r * (0.62 + rand() * 0.1), r * (0.06 + rand() * 0.05)));
  }
  const b0 = ((22 + rand() * 30) * Math.PI) / 180;
  const b1 = b0 + ((24 + rand() * 40) * Math.PI) / 180;
  const br = r * (0.74 + rand() * 0.08);
  const ga = ((290 + rand() * 40) * Math.PI) / 180;
  const gr = r * (0.42 + rand() * 0.2);
  return {
    rim: smooth(pts),
    inner: smooth(pts.map(([x, y]) => [x * 0.84, y * 0.84] as const)),
    rotate: (rand() - 0.5) * 30,
    sx: 1 + (rand() - 0.5) * 0.07,
    sy: (soft ? 0.86 : 1) + (rand() - 0.5) * 0.07,
    streaks,
    glint: rand() < 0.65 ? { x: Math.cos(ga) * gr, y: Math.sin(ga) * gr, r: r * (0.06 + rand() * 0.04) } : null,
    bounce: `M${f(Math.cos(b0) * br)} ${f(Math.sin(b0) * br)}A${f(br)} ${f(br)} 0 0 1 ${f(Math.cos(b1) * br)} ${f(Math.sin(b1) * br)}`,
    soft,
    wrinkle: soft
      ? (() => {
          const a = rand() * Math.PI;
          const c = (rand() - 0.5) * r * 0.5;
          const [x0, y0, x1, y1] = [Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7, -Math.cos(a) * r * 0.6, -Math.sin(a) * r * 0.6];
          return `M${f(x0)} ${f(y0)}Q${f(-Math.sin(a) * c)} ${f(Math.cos(a) * c)} ${f(x1)} ${f(y1)}`;
        })()
      : null,
    shine: 0.6 + rand() * 0.3,
    rimShine: 0.7 + rand() * 0.3,
  };
}

/**
 * A popped bubble: the dome slumps into soft, crinkled film. Lots of short,
 * curved wrinkles, each a lit ridge with a shadow beside it, and a few
 * crumpled patches that still catch the light.
 */
function crumple(seed: number, r: number) {
  const rand = seeded(seed);
  const rim = rimPoints(rand, r * 0.93, 0.18);
  const wrinkles = Array.from({ length: 7 + Math.floor(rand() * 4) }, () => {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.62;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    // Wrinkles mostly run around the slump, the way the dome folded down.
    const dir = a + Math.PI / 2 + (rand() - 0.5) * 1.4;
    const len = r * (0.2 + rand() * 0.3);
    const bend = (rand() - 0.5) * len * 0.8;
    const x0 = x - (Math.cos(dir) * len) / 2;
    const y0 = y - (Math.sin(dir) * len) / 2;
    const x1 = x + (Math.cos(dir) * len) / 2;
    const y1 = y + (Math.sin(dir) * len) / 2;
    return `M${f(x0)} ${f(y0)}Q${f(x - Math.sin(dir) * bend)} ${f(y + Math.cos(dir) * bend)} ${f(x1)} ${f(y1)}`;
  });
  const patches = Array.from({ length: 2 + Math.floor(rand() * 2) }, () => {
    const a = rand() * Math.PI * 2;
    const d = rand() * r * 0.45;
    const cx = Math.cos(a) * d;
    const cy = Math.sin(a) * d;
    const pts = Array.from({ length: 5 }, (_, i) => {
      const t = (i / 5) * Math.PI * 2 + rand() * 0.6;
      const k = r * (0.12 + rand() * 0.16);
      return [cx + Math.cos(t) * k, cy + Math.sin(t) * k] as const;
    });
    return `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z`;
  });
  return { rim: smooth(rim), dark: wrinkles.join(""), lit: wrinkles.join(""), patches };
}

interface Cell {
  x: number;
  y: number;
  r: number;
  /** Cut through by the edge of the sheet: open, flat, nothing to pop. */
  cut: boolean;
}

/** A piece cut from a bigger sheet: staggered rows, running off every edge. */
function lay(width: number, height: number, size: number, seed: number, gap: number) {
  const rand = seeded(seed);
  const px = size * 1.17;
  const py = px * 0.866;
  const inset = 2.5;
  const cells: Cell[] = [];
  const rowsUp = Math.ceil(height / 2 / py) + 1;
  for (let k = -rowsUp; k <= rowsUp; k++) {
    const y = height / 2 + k * py;
    // A row whose middle falls off the sheet isn't on it at all.
    if (y < 0 || y > height) continue;
    const shift = Math.abs(k) % 2 ? px / 2 : 0;
    const cols = Math.ceil(width / 2 / px) + 1;
    for (let j = -cols; j <= cols; j++) {
      const x = width / 2 + j * px + shift;
      if (x + size / 2 < inset || x - size / 2 > width - inset) continue;
      const r = (size / 2) * (0.95 + rand() * 0.1);
      // No bubble may reach into the flat, sealed window where the label sits.
      const out = Math.abs(x - width / 2);
      if (out - (size / 2) * 1.05 < gap + 1) continue;
      // The sheet was stretched a little unevenly on the roll: rows wave, columns drift.
      // The drift mirrors across the label, and calms down next to the seams so both sides meet them alike.
      const side = Math.sign(x - width / 2);
      const calm = Math.min(1, (out - gap - size / 2) / 14);
      const wx = side * calm * (1.3 * Math.sin(y * 0.11 + 1.7) + 0.6 * Math.sin(out * 0.07 + y * 0.05));
      const wy = calm * (1.1 * Math.sin(out * 0.045 + 0.6) + 0.5 * Math.sin(out * 0.13 + 2.1));
      cells.push({
        x: x + wx + (rand() - 0.5) * 0.9,
        y: y + wy + (rand() - 0.5) * 0.9,
        r,
        // Mostly cut off by an edge: just a sliver of seal, nothing left to pop.
        cut: x < inset + size * 0.22 || x > width - inset - size * 0.22 || y < size * 0.25 || y > height - size * 0.25,
      });
    }
  }
  return cells;
}

/** The flat film between the bubbles: a few long wrinkles, and one fold right across. */
function film(width: number, height: number, seed: number, gap: number) {
  const rand = seeded(seed);
  const wrinkles = Array.from({ length: 3 }, () => {
    const side = rand() < 0.5 ? -1 : 1;
    const x0 = width / 2 + side * (gap + 10 + rand() * (width / 2 - gap - 20));
    const x1 = x0 + (rand() - 0.5) * 30;
    const c = (rand() - 0.5) * 24;
    return `M${f(x0)} -2Q${f((x0 + x1) / 2 + c)} ${f(height / 2)} ${f(x1)} ${f(height + 2)}`;
  }).join("");
  const lean = 14 + rand() * 10;
  const room = width / 2 - gap - lean / 2 - 8;
  const fx = width / 2 + gap + lean / 2 + 4 + room * (0.25 + rand() * 0.5);
  const fold = `M${f(fx - lean / 2)} -2C${f(fx - lean * 0.1)} ${f(height * 0.35)} ${f(fx + lean * 0.05)} ${f(height * 0.6)} ${f(fx + lean / 2)} ${f(height + 2)}`;
  return { wrinkles, fold, fx, lean };
}

/** How the sheet lies: a few slow swells, so the light drifts across it instead of repeating. */
function contour(cells: Cell[], width: number, height: number, sheet: { fx: number; lean: number }, seed: number) {
  const rand = seeded(seed);
  const waves = Array.from({ length: 3 }, () => {
    const a = rand() * Math.PI * 2;
    const k = 0.025 + rand() * 0.045;
    return { kx: Math.cos(a) * k, ky: Math.sin(a) * k * 2.2, ux: Math.cos(a), uy: Math.sin(a), p: rand() * Math.PI * 2, amp: 0.5 + rand() * 0.5 };
  });
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const slant = Math.atan2(sheet.lean, height);
  return cells.map((c) => {
    let nx = 0;
    let ny = 0;
    for (const w of waves) {
      const s = Math.sin(w.kx * c.x + w.ky * c.y + w.p) * w.amp;
      nx += s * w.ux;
      ny += s * w.uy;
    }
    // Distance from the fold, which runs from top to bottom at a slant.
    const along = sheet.fx - sheet.lean / 2 + sheet.lean * (c.y / height);
    const dist = Math.abs(c.x - along) * Math.cos(slant);
    return { nx: clamp(nx * 0.6), ny: clamp(ny * 0.6), fold: Math.max(0, 1 - dist / (c.r * 1.5)), slant: (slant * 180) / Math.PI, width };
  });
}

type Lie = ReturnType<typeof contour>[number];

/* ------------------------------------------------------------------------------------ */
/* One bubble                                                                           */
/* ------------------------------------------------------------------------------------ */

/** How long the roll takes to cross the button, and how it moves: eases in, travels, settles out. */
const ROLL = 0.82;
const ROLL_EASE = [0.42, 0, 0.3, 1] as const;

/**
 * An eased fall-off: alpha at each stop follows a smooth curve rather than a straight line,
 * so light feathers out with no visible edge or band.
 */
const feather = (color: string, alpha: number, reach = 100) =>
  [1, 0.82, 0.6, 0.38, 0.2, 0.08, 0.02, 0]
    .map((k, i) => `oklch(from ${color} l c h / ${(alpha * k).toFixed(3)}) ${((i / 7) * reach).toFixed(1)}%`)
    .join(", ");

/** The button's own colour, as a body of light: deepest behind the label, paler and milkier toward every edge. */
const SURFACE = [
  // Light from above: a soft lift across the top, brightest at the centre.
  `radial-gradient(75% 90% at 50% -25%, ${feather("oklch(from var(--wrap-surface) calc(l + 0.3) calc(c * 0.55) calc(h - 12))", 0.7)})`,
  // The core: the colour at its deepest and most saturated, up behind the label.
  `radial-gradient(70% 150% at 50% 52%, ${feather("oklch(from var(--wrap-surface) calc(l - 0.02) calc(c * 1.15) calc(h - 4))", 0.9)})`,
  // The body: still clearly its colour, drifting a touch toward azure on the left and violet on the right.
  "linear-gradient(in oklch 100deg, oklch(from var(--wrap-surface) calc(l + 0.12) calc(c * 0.9) calc(h - 16)), oklch(from var(--wrap-surface) calc(l + 0.08) c calc(h - 4)) 50%, oklch(from var(--wrap-surface) calc(l + 0.05) calc(c * 0.98) calc(h + 10)))",
].join(", ");
/**
 * The light inside it, rising from the edges like haze in a bubble of air: several soft layers,
 * each wider and fainter than the last, so the white feathers in with no line where it starts.
 */
const GLOW = [
  "inset 0 0 2px rgb(255 255 255 / calc(0.24 * var(--wrap-haze, 1)))",
  "inset 0 1px 6px rgb(255 255 255 / calc(0.18 * var(--wrap-haze, 1)))",
  "inset 0 2px 14px rgb(255 255 255 / calc(0.14 * var(--wrap-haze, 1)))",
  "inset 0 3px 28px rgb(255 255 255 / calc(0.1 * var(--wrap-haze, 1)))",
  // A glass lip along the top, feathered rather than drawn.
  "inset 0 1px 1px rgb(255 255 255 / calc(0.4 * var(--wrap-haze, 1)))",
].join(", ");
/** A fine, even grain, so the colour reads as a material rather than a fill. */
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.95' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const LABEL = "flex size-full items-center justify-center px-5 text-[15px] leading-none font-semibold tracking-[-0.024em] text-(--wrap-fg,white)";

/* ------------------------------------------------------------------------------------ */
/* Hint and progress                                                                    */
/* ------------------------------------------------------------------------------------ */

/** Ink-white with a little volume: pure at the top, a breath of the button's colour at the foot. */
const INK =
  "bg-[linear-gradient(to_bottom,var(--wrap-ink,#fff)_32%,var(--wrap-ink-foot,color-mix(in_oklab,var(--wrap-surface)_16%,white)))] bg-clip-text text-transparent";
/** A light edge along the top, a crisp shadow tucked under, a soft one for lift. */
const INK_SHADOW =
  "drop-shadow(0 -0.5px 0 rgb(255 255 255 / 0.25)) drop-shadow(0 1px 0 color-mix(in oklab, var(--wrap-shadow) 78%, transparent)) drop-shadow(0 2px 5px color-mix(in oklab, var(--wrap-shadow) 40%, transparent))";

/**
 * The hint for a press that came too early. A tiny bubble leads, then the words
 * roll up into place a letter at a time, and leave the same way.
 */
/**
 * Success spreading from where it was pressed: a soft-edged disc that grows from that point,
 * holding the success finish still inside it. Only transforms change as it grows, so nothing is
 * repainted along the way, and its feathered front never steps, even black turning to white.
 */
function Wash({ origin, reduce }: { origin: { x: number; y: number; r: number; w: number; h: number }; reduce: boolean }) {
  const scale = useMotionValue(reduce ? 1 : 0.02);
  const counter = useTransform(scale, (v) => 1 / Math.max(v, 0.02));
  React.useEffect(() => {
    if (reduce) return;
    const run = animate(scale, 1, { duration: 0.7, ease: [0.25, 0.8, 0.25, 1] });
    return () => run.stop();
  }, [scale, reduce]);
  const { x, y, r, w, h } = origin;
  return (
    <motion.span
      // Kept on its own layer to the end, so it isn't repainted when it stops growing.
      className="absolute rounded-full will-change-transform"
      style={{
        left: x - r,
        top: y - r,
        width: r * 2,
        height: r * 2,
        scale,
        maskImage: "radial-gradient(closest-side, #000 calc(100% - 26px), transparent)",
      }}
      initial={reduce ? { opacity: 0 } : false}
      animate={reduce ? { opacity: 1, transition: { duration: 0.15 } } : undefined}
    >
      <motion.span
        className="absolute will-change-transform [--wrap-surface:var(--wrap-done)]"
        style={{ left: r - x, top: r - y, width: w, height: h, scale: counter, transformOrigin: `${x}px ${y}px`, background: SURFACE }}
      />
    </motion.span>
  );
}

/** Specks of air let out by the last pop: where each one flies, and how big it is. */
const AIR = [
  { a: -100, d: 11, r: 1.1 },
  { a: -40, d: 12.5, r: 0.8 },
  { a: 15, d: 10.5, r: 1 },
  { a: 75, d: 11.5, r: 0.7 },
  { a: 140, d: 12, r: 0.9 },
  { a: 200, d: 10, r: 0.75 },
];

/**
 * Pressed: the last bubble. It inflates into a glossy seal of white plastic, its air puffs out in
 * specks and a ring, and a tick is pressed into it in the colour of success. The word follows a
 * letter at a time, the same way the hints arrive.
 */
function Done({ children, reduce }: { children: React.ReactNode; reduce: boolean }) {
  const ease = [0.2, 0.8, 0.3, 1] as const;
  const letters = typeof children === "string" ? Array.from(children) : null;
  return (
    <motion.span
      // Its ink and shadows take on the success colour too.
      className={cn(
        "col-start-1 row-start-1 inline-flex items-center gap-[7px] whitespace-nowrap [--wrap-shadow:var(--wrap-done-shadow,oklch(from_var(--wrap-done)_calc(l_-_0.24)_calc(c_*_1.05)_h))] [--wrap-surface:var(--wrap-done)]",
        // On a light finish the ink and seal turn dark; these are unset, and so fall back to white, otherwise.
        "[--wrap-ink:var(--wrap-done-ink)] [--wrap-ink-foot:var(--wrap-done-ink-foot)] [--wrap-air:var(--wrap-done-air)] [--wrap-seal:var(--wrap-done-seal)]",
        "[--wrap-tick:var(--wrap-done-tick)] [--wrap-tick-lip:var(--wrap-done-lip)] [--wrap-seal-shine:var(--wrap-done-shine)]"
      )}
      initial={{ opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { y: -11, opacity: 0, filter: "blur(2.5px)", transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
    >
      <span className="relative grid size-[16px] shrink-0 place-items-center">
        {reduce ? null : (
          <>
            {/* The air it lets out: a ring, and a few specks. */}
            <motion.span
              className="absolute inset-0 rounded-full border-[1.25px] border-(--wrap-air,white) opacity-80"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: [0.5, 1.05, 2.3], opacity: [0, 0.85, 0], borderWidth: ["1.5px", "1.25px", "0.25px"] }}
              transition={{ duration: 0.55, times: [0, 0.25, 1], ease: "easeOut", delay: 0.1 }}
            />
            {AIR.map((p, i) => {
              const rad = (p.a * Math.PI) / 180;
              return (
                <motion.span
                  key={i}
                  className="absolute top-1/2 left-1/2 rounded-full bg-(--wrap-air,white)"
                  style={{ width: p.r * 2, height: p.r * 2, marginLeft: -p.r, marginTop: -p.r }}
                  initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                  animate={{
                    x: Math.cos(rad) * p.d,
                    y: Math.sin(rad) * p.d,
                    opacity: [0, 1, 0],
                    scale: [0.4, 1, 0.3],
                  }}
                  transition={{ duration: 0.5 + (i % 3) * 0.06, times: [0, 0.2, 1], ease: [0.15, 0.7, 0.3, 1], delay: 0.12 + (i % 2) * 0.03 }}
                />
              );
            })}
          </>
        )}
        {/* The seal: white plastic, inflating past round, giving a little, settling. Its dome is lit the
            same way the bubbles are, with a breath of the success colour in its shadow. */}
        <motion.span
          className="absolute inset-0 rounded-full"
          style={{
            filter: INK_SHADOW,
            // Shaded with inset light rather than a gradient: it scales from nothing, and a gradient
            // would be repainted at every step of that.
            background: "var(--wrap-seal, white)",
            boxShadow:
              "inset 0 0 0 0.6px color-mix(in oklab, var(--wrap-done) 30%, transparent), inset -1px -2px 3px color-mix(in oklab, var(--wrap-done) 30%, transparent)",
          }}
          initial={reduce ? false : { scale: 0 }}
          animate={{ scale: reduce ? 1 : [0, 1.22, 0.93, 1] }}
          transition={{ duration: 0.5, times: [0, 0.42, 0.72, 1], ease }}
        >
          <span className="absolute top-[2.6px] left-[3.4px] h-[2.4px] w-[4.4px] -rotate-[32deg] rounded-[50%] bg-white opacity-(--wrap-seal-shine,1)" />
        </motion.span>
        {/* The tick, pressed in: a groove of colour, with light catching its lower lip. */}
        <svg viewBox="0 0 16 16" className="relative size-full overflow-visible">
          {[
            { stroke: "var(--wrap-tick-lip, rgb(255 255 255 / 0.9))", width: 2, dy: 0.6 },
            { stroke: "var(--wrap-tick, oklch(from var(--wrap-done) calc(l - 0.1) calc(c * 1.08) h))", width: 1.9, dy: 0 },
          ].map((line, i) => (
            <motion.path
              key={i}
              d="M4.9 8.3 L7.05 10.35 L11.1 5.95"
              fill="none"
              style={{ stroke: line.stroke }}
              strokeWidth={line.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              transform={`translate(0 ${line.dy})`}
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.28, delay: 0.24, ease: [0.3, 0, 0.2, 1] }}
            />
          ))}
        </svg>
      </span>
      {/* The ink goes on each letter, not the word: Safari won't paint clipped text into children that
          animate on their own layers, and the word would come out invisible. */}
      <span className="inline-flex [text-box:trim-both_cap_alphabetic]" style={{ filter: INK_SHADOW }}>
        {letters
          ? letters.map((ch, i) => (
              <motion.span
                key={i}
                className={cn("inline-block whitespace-pre", INK)}
                initial={reduce ? { opacity: 0 } : { y: 9, opacity: 0, filter: "blur(3px)" }}
                animate={{
                  y: 0,
                  opacity: 1,
                  filter: "blur(0px)",
                  transition: reduce ? { duration: 0.1 } : { type: "spring", stiffness: 460, damping: 32, delay: 0.1 + i * 0.022 },
                }}
              >
                {ch}
              </motion.span>
            ))
          : (
              <motion.span
                className={cn("inline-flex", INK)}
                initial={reduce ? { opacity: 0 } : { y: 9, opacity: 0, filter: "blur(3px)" }}
                animate={{ y: 0, opacity: 1, filter: "blur(0px)", transition: reduce ? { duration: 0.1 } : { type: "spring", stiffness: 460, damping: 32, delay: 0.1 } }}
              >
                {children}
              </motion.span>
            )}
      </span>
    </motion.span>
  );
}

function Hint({ text, reduce }: { text: string; reduce: boolean }) {
  const ease = [0.2, 0.8, 0.3, 1] as const;
  const letter = reduce
    ? { out: { opacity: 0 }, in: { opacity: 1 }, gone: { opacity: 0 } }
    : {
        out: { y: 9, opacity: 0, filter: "blur(3px)" },
        in: { y: 0, opacity: 1, filter: "blur(0px)", transition: { type: "spring" as const, stiffness: 460, damping: 32 } },
        gone: { y: -9, opacity: 0, filter: "blur(3px)", transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const } },
      };
  const glyph = reduce
    ? letter
    : {
        out: { scale: 0.2, opacity: 0 },
        in: { scale: [0.2, 1.18, 1], opacity: 1, transition: { duration: 0.42, ease } },
        gone: { scale: 0.4, opacity: 0, transition: { duration: 0.16 } },
      };
  return (
    <motion.span
      className="col-start-1 row-start-1 inline-flex items-center gap-[7px] text-[12.5px] font-medium tracking-[-0.01em] whitespace-nowrap"
      initial="out"
      animate="in"
      exit="gone"
      variants={{
        in: { transition: { staggerChildren: 0.017, delayChildren: 0.05 } },
        gone: { transition: { staggerChildren: 0.008 } },
      }}
    >
      {/* A tiny bubble, so the hint points at what it means. */}
      <motion.span
        variants={glyph}
        className="relative size-[9px] shrink-0 rounded-full"
        style={{
          background: "radial-gradient(circle at 45% 40%, rgb(255 255 255 / 0.08), rgb(255 255 255 / 0.04) 55%, rgb(255 255 255 / 0.32))",
          boxShadow:
            "inset 0 0 0 0.75px rgb(255 255 255 / 0.7), 0 1px 1.5px color-mix(in oklab, var(--wrap-shadow) 60%, transparent)",
        }}
      >
        <span className="absolute top-[1.5px] left-[2px] h-[1.5px] w-[3.5px] -rotate-[35deg] rounded-full bg-white/90" />
      </motion.span>
      <span className="inline-flex [text-box:trim-both_cap_alphabetic]" style={{ filter: INK_SHADOW }}>
        {Array.from(text).map((c, i) => (
          <motion.span key={i} variants={letter} className={cn("inline-block whitespace-pre", INK)}>
            {c}
          </motion.span>
        ))}
      </span>
    </motion.span>
  );
}

/**
 * Pops so far, as hairline segments as wide as the word: each pop fills the next one,
 * left to right, the way the word itself comes clear.
 */
function Progress({ done, total, width, reduce }: { done: number; total: number; width: number; reduce: boolean }) {
  const segments = total <= 12 ? total : 1;
  const filled = (i: number, n: number) => (segments === 1 ? n / total : i < n ? 1 : 0);
  return (
    <motion.span
      aria-hidden
      className="absolute top-[calc(100%+9px)] flex gap-[3px]"
      style={{
        width: Math.max(40, width),
        filter: "drop-shadow(0 0 3px rgb(255 255 255 / 0.35)) drop-shadow(0 1px 0 color-mix(in oklab, var(--wrap-shadow) 55%, transparent))",
      }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: -2, scaleX: 0.92 }}
      animate={{ opacity: 1, y: 0, scaleX: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
      transition={{ duration: 0.24, ease: [0.2, 0.8, 0.3, 1] }}
    >
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} className="relative h-[2px] flex-1 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--wrap-fg,white)_22%,transparent)]">
          <motion.span
            className="absolute inset-0 origin-left rounded-full bg-[linear-gradient(to_right,color-mix(in_oklab,var(--wrap-fg,white)_80%,transparent),var(--wrap-fg,white))]"
            // The segment for the pop that just happened fills in front of you.
            initial={{ scaleX: filled(i, done - 1) }}
            animate={{ scaleX: filled(i, done) }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 30 }}
          />
        </span>
      ))}
    </motion.span>
  );
}

const ROLL_D = 22;

/** How the roll looks, apart from where it's going. `spin` turns its bubbled surface. */
function RollBody({ spin }: { spin?: React.ComponentProps<typeof motion.span> }) {
  const r = ROLL_D / 2;
  const N = 16;
  const face = 2 * r * Math.tan(Math.PI / N) + 0.5;
  return (
    <>
        {/* Its shadow on the sheet, cast away from the light: right and a little down. */}
        <span
          className="absolute inset-y-[4px] -right-[7px] left-1/2 rounded-r-[8px] blur-[3px]"
          style={{ background: "color-mix(in oklab, var(--wrap-shadow) 70%, transparent)", transform: "translate(1px, 2px)" }}
        />
        {/* Where it sits on the button: a tight dark line. */}
        <span className="absolute inset-y-[2px] -right-[1px] w-[3px] rounded-full blur-[1.5px]" style={{ background: "color-mix(in oklab, var(--wrap-shadow) 85%, transparent)" }} />
        <span
          className="absolute inset-0 overflow-hidden rounded-[6px]"
          style={{
            // Clear plastic over the button: softened and a touch brighter, but you still read through it.
            backdropFilter: "blur(0.6px) brightness(1.12) saturate(1.15)",
            background: "color-mix(in oklab, color-mix(in oklab, var(--wrap-surface) 75%, white) 14%, transparent)",
          }}
        >
          <span className="absolute inset-0" style={{ perspective: 420 }}>
            <motion.span className="absolute inset-0" style={{ transformStyle: "preserve-3d" }} {...spin}>
              {Array.from({ length: N }, (_, i) => (
                <span
                  key={i}
                  className="absolute inset-y-0"
                  style={{
                    left: r - face / 2,
                    width: face,
                    transform: `rotateY(${(i * 360) / N}deg) translateZ(${r}px)`,
                    backfaceVisibility: "hidden",
                    // A dome per row: a pinpoint of light up and to the left, a soft body, a darker lip.
                    background: [
                      `radial-gradient(circle at 36% 34%, rgb(255 255 255 / 0.55) 0 0.4px, transparent 0.9px) 50% ${i % 2 ? 3 : 0}px / 100% 6px repeat-y`,
                      `radial-gradient(circle at 50% 50%, rgb(255 255 255 / 0.13) 0 1.6px, color-mix(in oklab, var(--wrap-shadow) 22%, transparent) 2.2px, transparent 2.6px) 50% ${i % 2 ? 3 : 0}px / 100% 6px repeat-y`,
                      "rgb(255 255 255 / 0.03)",
                    ].join(", "),
                  }}
                />
              ))}
            </motion.span>
          </span>
          {/* The light stays where it is while the roll turns beneath it: shade at both sides, a
              crisp highlight toward the light, a faint bounce of light along the far side. */}
          <span
            className="absolute inset-0"
            style={{
              background: [
                "linear-gradient(to bottom, rgb(255 255 255 / 0.4), transparent 5%, transparent 95%, color-mix(in oklab, var(--wrap-shadow) 50%, transparent))",
                // Clear plastic: bright at its rims where you look through the most film, clear through the
                // middle, a crisp streak of light toward the sun and a duller one bounced up on the far side.
                "linear-gradient(90deg, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0.12) 5%, color-mix(in oklab, var(--wrap-shadow) 18%, transparent) 11%, rgb(255 255 255 / 0.06) 20%, rgb(255 255 255 / 0.7) 27%, rgb(255 255 255 / 0.9) 29%, rgb(255 255 255 / 0.12) 36%, transparent 50%, color-mix(in oklab, var(--wrap-shadow) 12%, transparent) 70%, color-mix(in oklab, var(--wrap-shadow) 28%, transparent) 84%, rgb(255 255 255 / 0.2) 92%, rgb(255 255 255 / 0.45))",
              ].join(", "),
            }}
          />
          <span className="absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_0.6px_rgb(255_255_255/0.35)]" />
        </span>
    </>
  );
}

/**
 * A roll of bubble wrap, seen from above as it travels across the button. It's a real cylinder:
 * sixteen faces of bubbled film turning in 3D, so the bubbles swing round and flatten at its
 * edges, while the light stays put on top. Clear enough to blur and magnify what's beneath.
 */
const Roll = React.memo(function Roll({ width, lay, reduce }: { width: number; lay: boolean; reduce: boolean | null }) {
  if (reduce) return null;
  const r = ROLL_D / 2;
  const turn = 450;
  const T = { duration: ROLL, ease: ROLL_EASE };
  return (
    <motion.span
      className="absolute top-[2px] bottom-[2px] left-0"
      style={{ width: ROLL_D, marginLeft: -r }}
      initial={lay ? { x: r, scaleX: 1, opacity: 1 } : { opacity: 0 }}
      animate={lay ? { x: width - r, scaleX: 0.42, opacity: [1, 1, 0] } : { opacity: 0 }}
      transition={{ ...T, opacity: { duration: ROLL, times: [0, 0.9, 1] } }}
      exit={{
        x: [r * 0.6, width - r * 0.6],
        // It starts as just the curled edge and fattens as it takes up the sheet.
        scaleX: [0.3, 1],
        opacity: [0, 1, 1, 0],
        transition: { ...T, scaleX: { duration: ROLL, ease: [0.2, 0.7, 0.3, 1] }, opacity: { duration: ROLL, times: [0, 0.07, 0.9, 1] } },
      }}
    >
      <RollBody
        spin={{ initial: { rotateY: 0 }, animate: { rotateY: lay ? turn : 0 }, transition: T, exit: { rotateY: [0, turn], transition: T } }}
      />
      {/* The film running into it, or out of it: a hairline of lit edge on the side the sheet is. */}
      <motion.span
        className="absolute inset-y-[1px] -left-px w-px rounded-full bg-white/50"
        initial={{ opacity: lay ? 1 : 0 }}
        animate={{ opacity: lay ? 1 : 0 }}
        exit={{ opacity: 0 }}
      />
      <motion.span
        className="absolute inset-y-[1px] -right-px w-px rounded-full bg-white/50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 0 }}
        exit={{ opacity: [0, 1, 1, 0], transition: { duration: ROLL, times: [0, 0.1, 0.85, 1] } }}
      />
    </motion.span>
  );
});

const Bubble = React.memo(function Bubble({
  cell,
  lie,
  width,
  height,
  state,
  seed,
  delay,
  appear,
  hovered,
  crowdX = 0,
  crowdY = 0,
  nudge,
  reduce,
  ids,
}: {
  cell: Cell;
  lie: Lie;
  width: number;
  height: number;
  state: BubbleState;
  seed: number;
  delay: number;
  appear: boolean;
  hovered: boolean;
  /** Pushed on by a pressed neighbour: which way the air is being squeezed, 0 if it isn't. */
  crowdX?: number;
  crowdY?: number;
  /** A nudge travelling out from a click: where it started and when. */
  nudge: { x: number; y: number; at: number } | null;
  reduce: boolean;
  ids: { body: string; rim: string; pool: string; shade: string; bloom: string; milk: string; grain: string; dome: string; rimInk: string };
}) {
  const { x, y, r } = cell;
  const box = Math.ceil(r * 2 + 8);
  const self = React.useRef<HTMLSpanElement | null>(null);
  React.useEffect(() => {
    if (!nudge || reduce || !self.current) return;
    // Each bubble bobs as the nudge reaches it: nearer ones first.
    const delay = Math.hypot(x - nudge.x, y - nudge.y) * 0.0032;
    animate(self.current, { scale: [1, 1.12, 0.96, 1], y: [0, -1.2, 0.4, 0] }, { duration: 0.42, delay, ease: "easeOut", times: [0, 0.3, 0.65, 1] });
  }, [nudge]); // eslint-disable-line react-hooks/exhaustive-deps
  const look = React.useMemo(() => dome(seed, r), [seed, r]);
  const flat = React.useMemo(() => crumple(seed + 5, r), [seed, r]);
  const pressed = state === "pressed";
  const tense = state === "tense";
  const popped = state === "popped" || cell.cut;
  const puff = React.useMemo(() => {
    const rand = seeded(seed * 7 + 3);
    return Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2 + rand() * 0.9;
      const d = r * (1 + rand() * 0.7);
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 1 + rand() * 1.2 };
    });
  }, [seed, r]);
  const vb = `${-box / 2} ${-box / 2} ${box} ${box}`;
  // The sheet curves over the button's edges: bubbles there are seen at an angle,
  // foreshortened, lit along the top and in shade along the bottom.
  const ty = (y - height / 2) / (height / 2);
  const tx = (x - width / 2) / (width / 2);
  const overY = Math.max(0, Math.abs(ty) - 0.4) / 0.6;
  const overX = Math.max(0, Math.abs(tx) - 0.86) / 0.14;
  const bendX = 1 - 0.16 * overX;
  const bendY = 1 - 0.2 * overY ** 1.4;
  const lit = ty < 0 ? 1 + 0.15 * overY : 1 - 0.3 * overY;
  // Tilted toward the lamp (up and left) it shines; tilted away it goes quiet.
  const facing = -(lie.nx * 0.6 + lie.ny * 0.8);
  const glow = Math.max(0.35, Math.min(1.3, 1 + 0.5 * facing));
  const turn = lie.nx * 24 + look.rotate * 0.25;
  const drift = `translate(${f(-lie.nx * r * 0.18)}px, ${f(-lie.ny * r * 0.18)}px)`;
  // Bubbles caught in the fold are pinched across it.
  const pinch = 1 - 0.22 * lie.fold;

  return (
    <span ref={self} aria-hidden data-bubble={cell.cut ? "cut" : state} className="pointer-events-none absolute" style={{ left: x - box / 2, top: y - box / 2, width: box, height: box }}>
      {/* The seal: a flattened ring of film around every bubble, there whether it's full or not. */}
      <svg viewBox={vb} className="absolute inset-0 size-full overflow-visible">
        <circle r={r * 1.1} fill="none" stroke="rgb(255 255 255 / 0.07)" strokeWidth={1.3} />
        <circle r={r * 1.1 + 0.65} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={0.35} />
      </svg>

      <AnimatePresence initial={appear}>
        {popped ? (
          <motion.span
            key="flat"
            className="absolute inset-0"
            initial={reduce || cell.cut ? { opacity: 0 } : { opacity: 0, scale: 0.86, rotate: -10 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={reduce ? { duration: 0.12 } : { type: "spring", stiffness: 700, damping: 13 }}
          >
            <svg viewBox={vb} className="size-full overflow-visible">
              <g transform={`scale(${f(bendX)} ${f(bendY)}) rotate(${f(look.rotate)})`} opacity={Math.min(1, lit)}>
                {/* Stretched plastic goes cloudy: a popped bubble is a little milky patch. */}
                <path d={flat.rim} fill={cell.cut ? "rgb(255 255 255 / 0.05)" : `url(#${ids.milk})`} stroke="rgb(255 255 255 / 0.22)" strokeWidth={0.55} />
                {flat.patches.map((p, i) => (
                  <path key={i} d={p} fill={`rgb(255 255 255 / ${i ? 0.1 : 0.17})`} strokeLinejoin="round" />
                ))}
                <path d={flat.dark} fill="none" stroke="rgb(0 0 0 / 0.24)" strokeWidth={0.75} strokeLinecap="round" transform="translate(0.3 0.4)" />
                <path d={flat.lit} fill="none" stroke="rgb(255 255 255 / 0.42)" strokeWidth={0.4} strokeLinecap="round" />
              </g>
            </svg>
          </motion.span>
        ) : (
          <motion.span
            key="full"
            className="absolute inset-0"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.3 }}
            animate={
              reduce
                ? { opacity: 1 }
                : {
                    opacity: 1,
                    // Squeeze one and the air it loses goes partly into its neighbours: they swell and lean away.
                    scale: tense ? 1.14 : hovered && !pressed ? 1.05 : crowdX || crowdY ? 1.045 : 1,
                    x: crowdX * 0.7,
                    y: crowdY * 0.7,
                    scaleX: pressed ? 1.08 : 1,
                    scaleY: pressed ? 0.86 : 1,
                  }
            }
            exit={reduce ? { opacity: 0, transition: { duration: 0.08 } } : { opacity: [1, 1, 0], scale: [null, 1.18, 0.62], transition: { duration: 0.1, ease: "easeIn" } }}
            transition={
              pressed
                ? { duration: 0.1, ease: "easeOut" }
                : tense
                  ? { duration: 0.11, ease: [0.3, 0, 0.6, 1] }
                  : { type: "spring", stiffness: 520, damping: 20, delay: appear ? delay : 0 }
            }
          >
            {/* Its shadow on the button, with the light the dome focuses pooled inside it. */}
            <svg viewBox={vb} className="absolute inset-0 size-full overflow-visible">
              <g transform={`scale(${f(bendX * pinch)} ${f(bendY)})`}>
                <g
                  className="transition-transform duration-200 ease-out"
                  style={{
                    transform: pressed
                      ? "translate(calc(var(--lx, 0) * -0.4px), calc(var(--ly, 0) * -0.3px)) scale(0.92)"
                      : "translate(calc(var(--lx, 0) * -1px), calc(var(--ly, 0) * -0.8px))",
                  }}
                >
                  <ellipse cx={r * (pressed ? 0.1 : 0.26)} cy={r * (pressed ? 0.18 : 0.38)} rx={r * 1.1} ry={r * 1.02} fill={`url(#${ids.shade})`} />
                  <ellipse cx={r * 0.2} cy={r * 0.3} rx={r * 0.6} ry={r * 0.44} fill={`url(#${ids.pool})`} style={{ mixBlendMode: "overlay" }} />
                  {/* The caustic: light the dome gathers and lays down as a bright crescent on the far side. */}
                  {pressed ? null : (
                    <path
                      d={`M${f(r * 0.2 + Math.cos(0.15) * r * 0.66)} ${f(r * 0.3 + Math.sin(0.15) * r * 0.66)}A${f(r * 0.66)} ${f(r * 0.66)} 0 0 1 ${f(r * 0.2 + Math.cos(1.45) * r * 0.66)} ${f(r * 0.3 + Math.sin(1.45) * r * 0.66)}`}
                      fill="none"
                      stroke="rgb(255 255 255 / 0.34)"
                      strokeWidth={r * 0.13}
                      strokeLinecap="round"
                      opacity={Math.min(1, glow * lit)}
                    />
                  )}
                </g>
              </g>
            </svg>
            <svg viewBox={vb} className="absolute inset-0 size-full overflow-visible">
              <g transform={`scale(${f(bendX * pinch)} ${f(bendY)}) rotate(${f(turn)}) scale(${f(look.sx)} ${f(look.sy)})`} opacity={lit > 1 ? 1 : lit}>
                {/* On a pale sheet white light alone can't draw a dome: it needs its shaded side. A clear
                    bubble over a light ground darkens away from the lamp, and its far rim holds a line. */}
                <path d={look.rim} fill={`url(#${ids.dome})`} />
                <path d={look.rim} fill={`url(#${ids.body})`} />
                <path d={look.rim} fill="none" stroke={`url(#${ids.rimInk})`} strokeWidth={0.9} />
                <path d={look.rim} fill="none" stroke={`url(#${ids.rim})`} strokeWidth={0.75} opacity={look.soft ? 0.6 : look.rimShine} />
                {look.wrinkle ? (
                  <>
                    <path d={look.wrinkle} fill="none" stroke="var(--wrap-shadow)" strokeOpacity={0.3} strokeWidth={0.7} transform="translate(0.3 0.4)" />
                    <path d={look.wrinkle} fill="none" stroke="rgb(255 255 255 / 0.32)" strokeWidth={0.4} />
                  </>
                ) : null}
                {/* The light on the dome drifts with the pointer, like tilting the sheet under a lamp. */}
                <g className="transition-transform duration-200 ease-out" style={{ transform: `${drift} translate(calc(var(--lx, 0) * 1.1px), calc(var(--ly, 0) * 0.9px))` }}>
                  <g
                    className="transition-transform duration-150 ease-out"
                    style={{ transform: pressed ? `translate(${r * 0.12}px, ${r * 0.16}px) scale(1.12, 0.8)` : undefined }}
                    opacity={Math.min(1, (look.soft ? look.shine * 0.55 : look.shine) * lit * glow * (tense ? 1.35 : 1))}
                  >
                    {/* A soft bloom of the lamp, and the crisp reflection inside it. */}
                    <ellipse cx={-r * 0.3} cy={-r * 0.36} rx={r * 0.5} ry={r * 0.36} fill={`url(#${ids.bloom})`} transform={`rotate(-35 ${f(-r * 0.3)} ${f(-r * 0.36)})`} />
                    {look.streaks.map((d, i) => (
                      <path key={i} d={d} fill={`rgb(255 255 255 / ${i ? 0.55 : 0.92})`} />
                    ))}
                    {look.glint ? <circle cx={look.glint.x} cy={look.glint.y} r={look.glint.r} fill="rgb(255 255 255 / 0.9)" /> : null}
                  </g>
                </g>
                <path d={look.bounce} fill="none" stroke="rgb(255 255 255 / 0.3)" strokeWidth={r * 0.08} strokeLinecap="round" opacity={Math.min(1, 2 - glow)} />
              </g>
              {/* Where the fold crosses a dome it creases it: a bright ridge of bent plastic. */}
              {lie.fold > 0.05 ? (
                <g transform={`rotate(${f(-lie.slant)})`} opacity={lie.fold}>
                  <line x1={0.6} y1={-r * 0.85} x2={0.6} y2={r * 0.85} stroke="var(--wrap-shadow)" strokeOpacity={0.3} strokeWidth={1.1} strokeLinecap="round" />
                  <line x1={0} y1={-r * 0.9} x2={0} y2={r * 0.9} stroke="rgb(255 255 255 / 0.55)" strokeWidth={0.55} strokeLinecap="round" />
                </g>
              ) : null}
            </svg>
          </motion.span>
        )}
      </AnimatePresence>

      {/* A spark of light, there and gone, as it bursts. */}
      {state === "popped" && !reduce ? (
        <motion.span
          key={`flash-${seed}`}
          className="absolute rounded-full"
          style={{ left: box / 2 - r * 1.3, top: box / 2 - r * 1.3, width: r * 2.6, height: r * 2.6, background: "radial-gradient(closest-side, rgb(255 255 255 / 0.7), rgb(255 255 255 / 0.18) 45%, transparent)" }}
          initial={{ scale: 0.35, opacity: 1 }}
          animate={{ scale: 1.25, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.1, 0.6, 0.3, 1] }}
        />
      ) : null}
      {/* The snap: a ring of disturbed film, racing out from the burst. */}
      {state === "popped" && !reduce ? (
        <motion.span
          key={`ring-${seed}`}
          className="absolute rounded-full border border-white/60"
          style={{ left: box / 2 - r, top: box / 2 - r, width: r * 2, height: r * 2 }}
          initial={{ scale: 0.75, opacity: 0.7 }}
          animate={{ scale: 1.65, opacity: 0 }}
          transition={{ duration: 0.38, ease: [0.15, 0.7, 0.3, 1] }}
        />
      ) : null}
      {/* The breath of air that escapes. */}
      {state === "popped" && !reduce
        ? puff.map((p, i) => (
            <motion.span
              key={`${seed}-${i}`}
              className="absolute rounded-full bg-white"
              style={{ left: box / 2 - p.s / 2, top: box / 2 - p.s / 2, width: p.s, height: p.s }}
              initial={{ x: 0, y: 0, opacity: 0.55 }}
              animate={{ x: p.x, y: p.y, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.2, 0.7, 0.3, 1] }}
            />
          ))
        : null}
    </span>
  );
});

/* ------------------------------------------------------------------------------------ */
/* The button                                                                           */
/* ------------------------------------------------------------------------------------ */

export function BubbleWrapButton({
  children = "Confirm",
  bubbleSize = 14,
  popsToArm = 3,
  resetAfter = 1600,
  confirmedLabel = "Confirmed",
  tone = "color",
  sound = false,
  onPop,
  onArm,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onKeyDown,
  disabled,
  className,
  type = "button",
  ref,
  ...props
}: BubbleWrapButtonProps) {
  const reduce = useReducedMotion() ?? false;
  const [body, rim, pool, shade, bloom, milk, grain, dome, rimInk] = [React.useId(), React.useId(), React.useId(), React.useId(), React.useId(), React.useId(), React.useId(), React.useId(), React.useId()];
  // One stable object, so the bubbles (memoised) only re-render when their own state changes.
  const ids = React.useMemo(() => ({ body, rim, pool, shade, bloom, milk, grain, dome, rimInk }), [body, rim, pool, shade, bloom, milk, grain, dome, rimInk]);

  const [state, setState] = React.useState<WrapState>("wrapped");
  /** Where the final press landed, so success spreads out from under the finger. */
  const [origin, setOrigin] = React.useState({ x: 128, y: 24, r: 140, w: 256, h: 48 });
  const [sheet, setSheet] = React.useState(0); // which strip of bubble wrap this is; each gets new crinkles
  const [size, setSize] = React.useState({ width: 256, height: 48 });
  const [hover, setHover] = React.useState<number | null>(null);
  const [hint, setHint] = React.useState(false);
  const [whisper, setWhisper] = React.useState(false);
  const [nudge, setNudge] = React.useState<{ x: number; y: number; at: number } | null>(null);
  const hintTimer = React.useRef<number | null>(null);
  const breathRef = React.useRef<HTMLSpanElement | null>(null);
  const whisperTimer = React.useRef<number | null>(null);
  const textRef = React.useRef<HTMLSpanElement | null>(null);
  const [textWidth, setTextWidth] = React.useState(64);
  const hintRef = React.useRef<HTMLSpanElement | null>(null);
  const [hintWidth, setHintWidth] = React.useState(96);
  React.useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const measure = () => {
      setTextWidth(Math.ceil(el.offsetWidth) - 16); // less the padding that gives its shadows room
      if (hintRef.current) setHintWidth(Math.ceil(hintRef.current.offsetWidth));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (hintRef.current) observer.observe(hintRef.current);
    return () => observer.disconnect();
  }, []);
  // Half the width of the sealed window: the label plus room to breathe, then pushed out to sit
  // just inside the nearest column of bubbles, so the seams meet the sheet cleanly on both sides.
  const gap = React.useMemo(() => {
    const unit = Math.max(12, bubbleSize);
    // Room for the label, the little counter bubble on its right, and some air.
    const least = Math.max(textWidth + 30, hintWidth + 18) / 2;
    for (let k = 1; k < 100; k++) {
      const edge = (k * unit * 1.17) / 2 - (unit / 2) * 1.05 - 1.5;
      if (edge >= least) return edge;
    }
    return least;
  }, [textWidth, hintWidth, bubbleSize]);
  const grid = React.useMemo(() => lay(size.width, size.height, Math.max(12, bubbleSize), 11, gap), [size.width, size.height, bubbleSize, gap]);
  const count = grid.length;
  const poppable = grid.filter((c) => !c.cut).length;
  const needed = Math.min(poppable, Math.max(1, Math.round(popsToArm)));
  // Enter pops bubbles left to right, the way a thumb would work along the sheet.
  const order = React.useMemo(() => grid.map((c, i) => ({ c, i })).filter(({ c }) => !c.cut).sort((a, b) => a.c.x - b.c.x).map(({ i }) => i), [grid]);
  const [cells, setCells] = React.useState<BubbleState[]>(() => Array(count).fill("full"));
  const sheetFilm = React.useMemo(() => film(size.width, size.height, sheet * 13 + 5, gap), [size.width, size.height, sheet, gap]);
  const lies = React.useMemo(() => contour(grid, size.width, size.height, sheetFilm, sheet * 29 + 3), [grid, size.width, size.height, sheetFilm, sheet]);

  const buttonRef = React.useRef<HTMLButtonElement | null>(null);
  const cellsRef = React.useRef(cells);
  // Which bubbles a pressed one is squeezing, and which way.
  const crowd = React.useMemo(() => {
    const out: ([number, number] | undefined)[] = [];
    cells.forEach((c, p) => {
      if ((c !== "pressed" && c !== "tense") || !grid[p]) return;
      grid.forEach((o, i) => {
        if (i === p || o.cut || cells[i] !== "full") return;
        const dx = o.x - grid[p].x;
        const dy = o.y - grid[p].y;
        const d = Math.hypot(dx, dy);
        if (d < Math.max(12, bubbleSize) * 1.4) out[i] = [Number((dx / d).toFixed(2)), Number((dy / d).toFixed(2))];
      });
    });
    return out;
  }, [cells, grid, bubbleSize]);
  const stateRef = React.useRef(state);
  stateRef.current = state;
  const held = React.useRef<{ pointerId: number; index: number | null; timer: number | null; pops: number; x: number; y: number } | null>(null);
  // A press that started on the wrap never counts as pressing the button, even if it ends after the last pop.
  const swallowClick = React.useRef(false);
  const armOnRelease = React.useRef(false);
  const timers = React.useRef(new Set<number>());

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  };
  React.useEffect(
    () => () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      if (hintTimer.current) window.clearTimeout(hintTimer.current);
      if (whisperTimer.current) window.clearTimeout(whisperTimer.current);
    },
    [],
  );

  // A different number of bubbles means a different strip.
  React.useEffect(() => {
    if (cellsRef.current.length === count) return;
    writeCells(Array(count).fill("full"));
    stateRef.current = "wrapped";
    setState("wrapped");
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps

  // The bubbles are laid out from the button's real size, so any width works.
  React.useLayoutEffect(() => {
    const el = buttonRef.current;
    if (!el) return;
    const measure = () => setSize({ width: el.offsetWidth, height: el.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const popped = cells.filter((c) => c === "popped").length;
  const remaining = Math.max(0, needed - popped);
  // How much of the word has come clear: a first share with the first pop, the rest spread over the others.
  const clear = state === "wrapped" && remaining > 0 ? (popped > 0 ? 0.18 : 0) + Math.min(1, popped / needed) * 0.82 : state === "rewrapping" ? 0 : 1;

  // The ref is the source of truth during a gesture: several pops can land before React renders.
  const writeCells = (next: BubbleState[]) => {
    cellsRef.current = next;
    setCells(next);
  };
  const setCell = (i: number, value: BubbleState) => {
    const prev = cellsRef.current;
    if (prev[i] === value || prev[i] === "popped" || grid[i]?.cut) return;
    const next = prev.slice();
    next[i] = value;
    writeCells(next);
  };

  const lastPop = React.useRef<number | null>(null);

  /**
   * The job's done, so the sheet finishes itself: every bubble still standing bursts on its
   * own, in a wave rolling out from the last one you popped. Then the wrap comes off.
   */
  /** Where a bubble sits, left to right, as a place in the stereo field: pops come from where they are. */
  const panAt = (i: number) => (grid[i] ? ((grid[i].x / Math.max(1, size.width)) * 2 - 1) * 0.6 : 0);

  const finish = () => {
    if (stateRef.current !== "wrapped") return;
    stateRef.current = "finishing";
    setState("finishing");
    setHover(null);
    const rest = cellsRef.current.map((c, i) => i).filter((i) => cellsRef.current[i] === "full" && !grid[i]?.cut);
    if (reduce || rest.length === 0) {
      later(arm, reduce ? 120 : 260);
      return;
    }
    const from = grid[lastPop.current ?? 0] ?? { x: size.width / 2, y: size.height / 2 };
    const unit = Math.max(12, bubbleSize) * 1.05;
    // The rest go in rings rolling out from your last pop, one ring to a beat, each beat a little
    // quicker than the one before, like a chain reaction catching.
    const band = (i: number) => Math.round(Math.hypot(grid[i].x - from.x, grid[i].y - from.y) / unit);
    // Only rings that hold bubbles get a beat, so the wave never stalls crossing the window.
    const bands = [...new Set(rest.map(band))].sort((a, b) => a - b);
    const ring = (i: number) => bands.indexOf(band(i));
    const beats: number[] = [];
    let t = 200;
    let step = 175;
    for (let b = 0; b < bands.length; b++) {
      beats.push(t);
      t += step;
      step = Math.max(72, step * 0.84);
    }
    let last = 0;
    rest.forEach((i) => {
      const b = ring(i);
      // Within a ring they go together, but not in lockstep.
      const at = beats[b] + ((i * 37) % 41);
      last = Math.max(last, at);
      const set = (value: BubbleState) => {
        const next = cellsRef.current.slice();
        next[i] = value;
        writeCells(next);
      };
      // The pressure builds: it swells and tightens, then goes.
      later(() => set("tense"), at - 110);
      later(() => {
        set("popped");
        // Each ring a step higher, so the wave climbs to its finish.
        if (sound) sounds.pop(1 + b * 0.07, panAt(i));
      }, at);
    });
    beats.forEach((at) => later(() => buzz(6), at));
    // A beat of stillness after the last one, then the wrap comes off.
    later(arm, last + 420);
  };

  const arm = () => {
    if (stateRef.current !== "finishing") return;
    stateRef.current = "armed";
    setState("armed");
    // The word takes a small breath as the wrap comes off.
    if (!reduce && breathRef.current) animate(breathRef.current, { scale: [1, 1.045, 1] }, { duration: 0.5, delay: ROLL + 0.1, ease: [0.3, 0, 0.3, 1] });
    if (sound) sounds.crinkle(ROLL);
    onArm?.();
  };

  const pop = (i: number) => {
    if (cellsRef.current[i] === "popped" || grid[i]?.cut || stateRef.current !== "wrapped") return;
    setCell(i, "popped");
    lastPop.current = i;
    const left = Math.max(0, needed - cellsRef.current.filter((c) => c === "popped").length);
    if (sound) sounds.pop(1, panAt(i));
    buzz(8);
    onPop?.(left);
    if (held.current) held.current.pops += 1;
    // The word takes back over from any hint, and a quiet count shows for a moment.
    setHint(false);
    if (whisperTimer.current) window.clearTimeout(whisperTimer.current);
    setWhisper(left > 0);
    if (left > 0) whisperTimer.current = window.setTimeout(() => setWhisper(false), 1300);
    if (left === 0) {
      // The wrap comes off once the thumb lifts, not while it's still on the sheet.
      if (held.current) armOnRelease.current = true;
      else finish();
    }
  };

  /** Thumb on a bubble: it gives, and a moment later it goes. */
  const press = (i: number, dwell: number) => {
    const h = held.current;
    if (!h) return;
    if (h.timer !== null) window.clearTimeout(h.timer);
    h.index = i;
    setCell(i, "pressed");
    if (sound) sounds.squeeze(panAt(i));
    h.timer = window.setTimeout(() => {
      if (held.current === h) h.timer = null;
      pop(i);
    }, reduce ? 0 : dwell);
  };

  const bubbleAt = (clientX: number, clientY: number) => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const sx = rect.width / size.width || 1;
    const x = (clientX - rect.left) / sx;
    const y = (clientY - rect.top) / sx;
    let best: number | null = null;
    let bestDist = Infinity;
    grid.forEach((c, i) => {
      if (c.cut) return;
      const dist = Math.hypot(c.x - x, c.y - y);
      if (dist < c.r + 1.5 && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    return best;
  };

  const release = (popIt: boolean) => {
    const h = held.current;
    if (!h) return;
    if (h.timer !== null) window.clearTimeout(h.timer);
    if (h.index !== null && cellsRef.current[h.index] === "pressed") {
      if (popIt) pop(h.index);
      else writeCells(cellsRef.current.map((c) => (c === "pressed" ? "full" : c)));
    }
    held.current = null;
    // A press that popped nothing: the button answers, and the bubbles point at what to do.
    if (popIt && h.pops === 0 && stateRef.current === "wrapped") {
      setNudge({ x: h.x, y: h.y, at: performance.now() });
      setWhisper(false);
      setHint(true);
      if (hintTimer.current) window.clearTimeout(hintTimer.current);
      hintTimer.current = window.setTimeout(() => setHint(false), 1700);
      buzz(4);
    }
    if (armOnRelease.current) {
      armOnRelease.current = false;
      finish();
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(event);
    if (sound) sfx(); // audio may only start from a gesture
    swallowClick.current = stateRef.current !== "armed";
    if (disabled || stateRef.current !== "wrapped") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const i = bubbleAt(event.clientX, event.clientY);
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const sx = rect.width / size.width || 1;
    held.current = {
      pointerId: event.pointerId,
      index: null,
      timer: null,
      pops: 0,
      x: (event.clientX - rect.left) / sx,
      y: (event.clientY - rect.top) / sx,
    };
    if (i !== null && cellsRef.current[i] === "full") press(i, 110);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(event);
    // The bubble under a hovering mouse swells a touch, asking to be pressed.
    if (event.pointerType === "mouse" && !held.current && stateRef.current === "wrapped") {
      const i = bubbleAt(event.clientX, event.clientY);
      setHover(i !== null && cellsRef.current[i] === "full" ? i : null);
    } else if (hover !== null) setHover(null);
    if (!reduce && event.pointerType === "mouse") {
      // Where the light seems to come from: -1..1 across the button, eased toward the middle.
      const rect = event.currentTarget.getBoundingClientRect();
      const lx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      const ly = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
      event.currentTarget.style.setProperty("--lx", lx.toFixed(3));
      event.currentTarget.style.setProperty("--ly", ly.toFixed(3));
    }
    const h = held.current;
    if (!h || h.pointerId !== event.pointerId || stateRef.current !== "wrapped") return;
    const i = bubbleAt(event.clientX, event.clientY);
    if (i === h.index) return;
    // Rolling a thumb along the sheet: whatever was under it goes, and the next one gives.
    if (h.index !== null && cellsRef.current[h.index] === "pressed") pop(h.index);
    h.index = null;
    if (i !== null && cellsRef.current[i] === "full") press(i, 55);
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (swallowClick.current && event.detail !== 0) {
      swallowClick.current = false;
      event.preventDefault();
      return;
    }
    if (stateRef.current === "armed") {
      onClick?.(event);
      if (event.defaultPrevented) return;
      if (sound) sounds.press(0, tone === "crimson");
      buzz(12);
      {
        // Measured at rest: mid-press the button is squashed, and its on-screen box is too.
        const el = event.currentTarget;
        const box = el.getBoundingClientRect();
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        const pointer = event.detail !== 0 && event.clientX !== 0;
        const x = pointer ? ((event.clientX - box.left) / box.width) * w : w / 2;
        const y = pointer ? ((event.clientY - box.top) / box.height) * h : h / 2;
        setOrigin({ x, y, r: Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + 30, w, h });
      }
      stateRef.current = "fired";
      setState("fired");
      if (resetAfter > 0) later(rewrap, resetAfter);
      return;
    }
    event.preventDefault();
    // Enter and Space click with detail 0: each one pops the next bubble along.
    if (event.detail === 0 && stateRef.current === "wrapped") {
      const next = order.find((i) => cellsRef.current[i] === "full");
      if (next !== undefined) {
        setCell(next, "pressed");
        later(() => pop(next), reduce ? 0 : 70);
      }
    }
  };

  const rewrap = () => {
    stateRef.current = "rewrapping";
    setState("rewrapping");
    setSheet((s) => s + 1);
    writeCells(Array<BubbleState>(count).fill("full"));
    if (sound) sounds.inflate(ROLL);
    later(() => {
      stateRef.current = "wrapped";
      setState("wrapped");
    }, reduce ? 60 : ROLL * 1000 + 300);
  };

  const wrapped = state === "wrapped" || state === "finishing" || state === "rewrapping";
  const live = state === "armed";

  return (
    <button
      ref={(node) => {
        buttonRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      type={type}
      disabled={disabled}
      data-state={state}
      aria-disabled={!live || undefined}
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        setHover(null);
        event.currentTarget.style.setProperty("--lx", "0");
        event.currentTarget.style.setProperty("--ly", "0");
      }}
      onPointerUp={(event) => {
        onPointerUp?.(event);
        if (held.current?.pointerId === event.pointerId) release(true);
      }}
      onPointerCancel={(event) => {
        onPointerCancel?.(event);
        if (held.current?.pointerId === event.pointerId) release(false);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (sound) sfx();
        // A held key repeats: one press pops one bubble, and arming never carries straight into the action.
        if ((event.key === "Enter" || event.key === " ") && event.repeat) event.preventDefault();
      }}
      className={cn(
        // The colour under the wrap. Set --wrap-surface to change it; the shades follow.
        TONES[tone],
        "[--wrap-edge:oklch(from_var(--wrap-surface)_calc(l_-_0.1)_c_h_/_0.45)] [--wrap-lift:color-mix(in_oklab,var(--wrap-surface)_22%,rgb(0_0_0/0.32))]",
        // Its own colour, as light thrown on whatever it sits on.
        "[--wrap-glow:color-mix(in_oklab,oklch(from_var(--wrap-surface)_calc(l_+_0.1)_c_h)_45%,transparent)] [--wrap-deep:color-mix(in_oklab,var(--wrap-surface)_30%,rgb(0_0_0/0.5))]",
        "group/wrap relative isolate inline-flex h-12 min-w-64 touch-none items-center justify-center rounded-[13.5px] outline-none select-none",
        "bg-[radial-gradient(120%_100%_at_50%_0%,rgb(255_255_255/0.2),transparent_62%),linear-gradient(to_bottom,color-mix(in_oklab,var(--wrap-surface)_94%,white),color-mix(in_oklab,var(--wrap-surface)_84%,black))]",
        // A crisp edge in its own deeper hue, a glassy rim inside it, a tight contact shadow, a glow of
        // its own colour, and one long quiet drop.
        "shadow-[0_0_0_1px_var(--wrap-edge),inset_0_1px_0_rgb(255_255_255/0.32),inset_0_0_0_1px_rgb(255_255_255/0.06),inset_0_-1px_0_rgb(0_0_0/0.18),0_1px_1.5px_var(--wrap-deep),0_4px_10px_-4px_var(--wrap-glow),0_14px_26px_-13px_var(--wrap-glow),0_24px_40px_-22px_var(--wrap-deep)]",
        // The press bounces; the shadow only ever eases, so a change of colour never overshoots and flickers.
        "origin-[50%_80%] [transition:scale_500ms_cubic-bezier(0.3,1.9,0.45,1),box-shadow_700ms_cubic-bezier(0.25,0.8,0.25,1)] motion-reduce:transition-none",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
        wrapped && "cursor-grab active:cursor-grabbing",
        // Confirmed: the shadow, glow and edge are the button's own light, so they turn green with it.
        // The shadow eases across on its own transition.
        state === "fired" &&
          "[--wrap-edge:oklch(from_var(--wrap-done)_calc(l_-_0.1)_c_h_/_0.45)] [--wrap-glow:color-mix(in_oklab,oklch(from_var(--wrap-done)_calc(l_+_0.06)_c_h)_45%,transparent)] [--wrap-deep:color-mix(in_oklab,var(--wrap-done)_30%,rgb(0_0_0/0.5))]",
        live && [
          "cursor-pointer",
          "hover:shadow-[0_0_0_1px_var(--wrap-edge),inset_0_1px_0_rgb(255_255_255/0.36),inset_0_0_0_1px_rgb(255_255_255/0.08),inset_0_-1px_0_rgb(0_0_0/0.18),0_1px_1.5px_var(--wrap-deep),0_6px_14px_-3px_var(--wrap-glow),0_18px_32px_-12px_var(--wrap-glow),0_30px_48px_-22px_var(--wrap-deep)]",
          "active:scale-x-[1.03] active:scale-y-[0.9] active:duration-100 active:ease-out motion-reduce:active:scale-100",
          "active:shadow-[0_0_0_1px_var(--wrap-edge),inset_0_1px_0_rgb(255_255_255/0.12),inset_0_1px_5px_var(--wrap-shadow),0_1px_1px_var(--wrap-deep),0_2px_6px_-2px_var(--wrap-glow)]",
        ],
        className,
      )}
      {...props}
    >
      {/* A soft pool of light under the label, leaning toward the pointer. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          background:
            "radial-gradient(42% 75% at calc(50% + var(--lx, 0) * 6%) 50%, rgb(255 255 255 / 0.14), transparent 72%)",
        }}
      />
      {/* The colour under the wrap: light pooling from the top left, deepening toward the bottom right, with a fine grain. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit]" style={{ background: SURFACE }} />
      {/* Success: the same body of light in green, spreading out from where it was pressed like a
          drop of dye through water, with a brighter front that fades behind it. */}
      <AnimatePresence>
        {state === "fired" ? (
          <motion.span
            key={`wash-${sheet}`}
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.6, ease: [0.4, 0, 0.2, 1] } }}
          >
            <Wash origin={origin} reduce={reduce} />
            {reduce ? null : (
              <motion.span
                className="absolute rounded-full"
                style={{
                  left: origin.x - origin.r,
                  top: origin.y - origin.r,
                  width: origin.r * 2,
                  height: origin.r * 2,
                  background: "radial-gradient(closest-side, transparent 60%, rgb(255 255 255 / 0.18) 84%, transparent)",
                  mixBlendMode: "plus-lighter",
                }}
                initial={{ scale: 0, opacity: 1 }}
                animate={{ scale: 1, opacity: [1, 1, 0] }}
                transition={{ duration: 0.7, ease: [0.25, 0.8, 0.25, 1], opacity: { duration: 0.7, times: [0, 0.5, 1] } }}
              />
            )}
          </motion.span>
        ) : null}
      </AnimatePresence>
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-[0.16] mix-blend-overlay" style={{ backgroundImage: GRAIN, backgroundSize: "120px 120px" }} />
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]" style={{ boxShadow: GLOW }}>
        {/* The glint: light gathered in the bubbles, pooled along the bottom like a lens would. It belongs
            to the wrap, so it fades as the sheet comes off and the plain button keeps only a trace. Drawn as an eased
            gradient, not a blurred shape, so it has no edge at any size. */}
        <span
          className={cn("absolute -bottom-[15px] left-1/2 h-[30px] w-[84%] -translate-x-1/2 transition-opacity duration-700 ease-out", !wrapped && "opacity-25")}
          style={{ background: `radial-gradient(closest-side, ${feather("white", 0.55)})`, mixBlendMode: "plus-lighter" }}
        />
        <span
          className={cn("absolute -bottom-[6px] left-1/2 h-[12px] w-[44%] -translate-x-1/2 transition-opacity duration-700 ease-out", !wrapped && "opacity-0")}
          style={{ background: `radial-gradient(closest-side, ${feather("white", 0.3)})`, mixBlendMode: "plus-lighter" }}
        />
      </span>

      {/* The label. While wrapped the word is frosted, as if seen through cloudy plastic, and each
          pop wipes a share of it clear, left to right. Clicked too early, it rolls aside for a hint. */}
      <span className={cn(LABEL, "absolute inset-0")}>
        {/* Measures the longest hint, so the window always has room for it. */}
        <span ref={hintRef} aria-hidden className="invisible absolute inline-flex items-center gap-[7px] text-[12.5px] font-medium tracking-[-0.01em] whitespace-nowrap">
          <span className="size-[9px]" />
          {needed >= 10 ? `${needed} more to pop` : "Pop to unlock"}
        </span>
        <span ref={breathRef} className="inline-grid">
          <span className="relative grid place-items-center">
            {/* A drum: whatever rolls out the top or in from below fades through these soft edges. */}
            <span className="col-start-1 row-start-1 -mx-8 -my-5 grid place-items-center px-8 py-5 [mask-image:linear-gradient(to_bottom,transparent,#000_24%,#000_76%,transparent)]">
              <motion.span
                className="relative col-start-1 row-start-1 inline-flex"
                animate={
                  hint || state === "fired"
                    ? { y: -11, opacity: 0, filter: "blur(2.5px)", scale: 0.98 }
                    : { y: 0, opacity: 1, filter: "blur(0px)", scale: 1 }
                }
                transition={
                  reduce
                    ? { duration: 0.1 }
                    : hint || state === "fired"
                      ? { duration: 0.2, ease: [0.4, 0, 1, 1] }
                      : { type: "spring", stiffness: 360, damping: 30, delay: 0.08 }
                }
              >
                {/* Frosted: what's still behind cloudy plastic. */}
                <motion.span
                  aria-hidden
                  className="absolute inset-0 inline-flex items-center justify-center gap-2 whitespace-nowrap text-[color-mix(in_oklab,var(--wrap-fg,white)_78%,transparent)] [text-box:trim-both_cap_alphabetic] [text-shadow:0_1px_0_color-mix(in_oklab,var(--wrap-shadow)_35%,transparent)]"
                  style={{ filter: "blur(0.3px)" }}
                  animate={{ opacity: clear >= 1 ? 0 : 1 }}
                  transition={{ duration: 0.3 }}
                >
                  {children}
                </motion.span>
                {/* Clear. */}
                <motion.span
                  ref={textRef}
                  className={cn("-mx-2 -my-3 inline-flex items-center gap-2 px-2 py-3 whitespace-nowrap [text-box:trim-both_cap_alphabetic] [&_svg]:text-(--wrap-fg,white)", INK)}
                  style={{
                    filter: INK_SHADOW,
                    maskImage: "linear-gradient(to right, #000 calc(var(--clear) - 14%), transparent calc(var(--clear) + 14%))",
                  }}
                  initial={false}
                  animate={{ "--clear": `${Math.round(-14 + clear * 128)}%` } as never}
                  transition={reduce ? { duration: 0 } : { duration: 0.45, ease: [0.2, 0.8, 0.3, 1] }}
                >
                  {children}
                </motion.span>
              </motion.span>
              <AnimatePresence>
                {state === "fired" ? (
                  <Done key="done" reduce={reduce}>
                    {confirmedLabel}
                  </Done>
                ) : null}
                {hint ? <Hint key={`hint-${remaining === needed}`} text={remaining === needed ? "Pop to unlock" : `${remaining} more to pop`} reduce={reduce} /> : null}
              </AnimatePresence>
            </span>
            {/* Pops so far, just for a moment after each one. */}
            <AnimatePresence>
              {whisper && !hint && remaining > 0 ? <Progress key="progress" done={popped} total={needed} width={textWidth} reduce={reduce} /> : null}
            </AnimatePresence>
          </span>
        </span>
      </span>

      {/* Pressed: the button answers at once, a ripple of light off its edge and a glow across it. */}
      <AnimatePresence>
        {state === "fired" && !reduce ? (
          <motion.span key={`fired-${sheet}`} aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit]" exit={{ opacity: 0, transition: { duration: 0.45 } }}>
            <motion.span
              className="absolute inset-0 rounded-[inherit]"
              initial={{ boxShadow: "0 0 0 0px color-mix(in oklab, var(--wrap-done) 75%, white)", opacity: 0.6 }}
              animate={{ boxShadow: "0 0 0 7px color-mix(in oklab, var(--wrap-done) 75%, white)", opacity: 0 }}
              transition={{ duration: 0.55, ease: [0.15, 0.7, 0.3, 1] }}
            />
            <motion.span
              className="absolute inset-0 rounded-[inherit]"
              style={{ background: `radial-gradient(60% 110% at ${origin.x}px ${origin.y}px, rgb(255 255 255 / 0.22), transparent 70%)` }}
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0] }}
              transition={{ duration: 0.6, times: [0, 0.18, 1], ease: "easeOut" }}
            />
          </motion.span>
        ) : null}
      </AnimatePresence>

      {/* Unwrapped: a strike of light crosses the bare button, left to right, once the roll has gone, so the roll has the stage to itself first. */}
      <AnimatePresence>
        {state === "armed" && !reduce ? (
          <motion.span key={`shine-${sheet}`} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" exit={{ opacity: 0 }}>
            <motion.span
              className="absolute -inset-y-2 left-0 w-[22%] -skew-x-[18deg]"
              style={{
                background:
                  "linear-gradient(90deg, rgb(255 255 255 / 0), rgb(255 255 255 / 0.1) 30%, rgb(255 255 255 / 0.42) 50%, rgb(255 255 255 / 0.1) 70%, rgb(255 255 255 / 0))",
              }}
              initial={{ x: "-130%" }}
              animate={{ x: "560%" }}
              transition={{ duration: 0.75, ease: [0.5, 0, 0.2, 1], delay: ROLL + 0.06 }}
            />
            {/* A fainter echo, just behind it. */}
            <motion.span
              className="absolute -inset-y-2 left-0 w-[9%] -skew-x-[18deg]"
              style={{ background: "linear-gradient(90deg, rgb(255 255 255 / 0), rgb(255 255 255 / 0.18), rgb(255 255 255 / 0))" }}
              initial={{ x: "-400%" }}
              animate={{ x: "1300%" }}
              transition={{ duration: 0.75, ease: [0.5, 0, 0.2, 1], delay: ROLL + 0.18 }}
            />
          </motion.span>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {wrapped ? (
          <motion.span
            key={sheet}
            aria-hidden
            className="pointer-events-none absolute inset-0"
            initial={false}
            animate={{ opacity: 1 }}
            // Holds while its two halves leave.
            exit={{ opacity: 1, transition: { duration: reduce ? 0.15 : ROLL + 0.05 } }}
          >
            {/* Shared light for every dome: one sun, up and to the left. */}
            <svg aria-hidden className="absolute size-0">
              <defs>
                <radialGradient id={ids.body} cx="0.46" cy="0.42" r="0.6">
                  <stop offset="0.62" stopColor="#fff" stopOpacity="0" />
                  <stop offset="0.84" stopColor="#fff" stopOpacity="0.04" />
                  <stop offset="0.95" stopColor="#fff" stopOpacity="0.13" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0.2" />
                </radialGradient>
                {/* The dome's shadow is a ring: its middle is filled back in by the light it focuses. */}
                <radialGradient id={ids.shade}>
                  <stop offset="0.58" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: 0 }} />
                  <stop offset="0.82" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.36 * var(--wrap-shade, 1))" }} />
                  <stop offset="0.93" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.22 * var(--wrap-shade, 1))" }} />
                  <stop offset="1" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: 0 }} />
                </radialGradient>
                {/* The air inside: white over a dark finish; on a light one, clear plastic shows as a faint tint. */}
                <radialGradient id={ids.milk} cx="0.45" cy="0.42">
                  <stop offset="0" style={{ stopColor: "var(--wrap-milk, #fff)", stopOpacity: 0.2 }} />
                  <stop offset="0.7" style={{ stopColor: "var(--wrap-milk, #fff)", stopOpacity: 0.13 }} />
                  <stop offset="1" style={{ stopColor: "var(--wrap-milk, #fff)", stopOpacity: 0.06 }} />
                </radialGradient>
                {/* The plastic's own fine grain. */}
                <filter id={ids.grain} x="0" y="0" width="100%" height="100%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" />
                  <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.9 -0.3" />
                </filter>
                {/* Both only show where a tone sets --wrap-depth (pearl): zero everywhere else. */}
                <radialGradient id={ids.dome} cx="0.6" cy="0.64" r="0.72">
                  <stop offset="0" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.34 * var(--wrap-depth, 0))" }} />
                  <stop offset="0.45" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.22 * var(--wrap-depth, 0))" }} />
                  <stop offset="0.8" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.07 * var(--wrap-depth, 0))" }} />
                  <stop offset="1" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: 0 }} />
                </radialGradient>
                <linearGradient id={ids.rimInk} x1="0.15" y1="0.05" x2="0.85" y2="0.95">
                  <stop offset="0" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: 0 }} />
                  <stop offset="0.5" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.12 * var(--wrap-depth, 0))" }} />
                  <stop offset="1" style={{ stopColor: "var(--wrap-shadow)", stopOpacity: "calc(0.6 * var(--wrap-depth, 0))" }} />
                </linearGradient>
                <radialGradient id={ids.bloom}>
                  <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </radialGradient>
                <linearGradient id={ids.rim} x1="0.15" y1="0.05" x2="0.85" y2="0.95">
                  <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
                  <stop offset="0.38" stopColor="#fff" stopOpacity="0.16" />
                  <stop offset="0.6" stopColor="#fff" stopOpacity="0.02" />
                  <stop offset="0.82" stopColor="#fff" stopOpacity="0.05" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0.5" />
                </linearGradient>
                <radialGradient id={ids.pool}>
                  <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </radialGradient>
              </defs>
            </svg>
            {/* Bubble wrap comes on a roll, and it leaves on one: a roll forms at the left edge and
                travels right, taking the film up as it goes. A fresh sheet is laid the same way. */}
            <motion.span
              className="absolute inset-0"
              initial={sheet === 0 ? false : reduce ? { opacity: 0 } : { clipPath: `inset(-6px ${size.width + 6}px -6px -6px)` }}
              animate={{ clipPath: "inset(-6px -6px -6px -6px)", opacity: 1 }}
              exit={
                reduce
                  ? { opacity: 0, transition: { duration: 0.15 } }
                  : { clipPath: `inset(-6px -6px -6px ${size.width + 6}px)`, transition: { duration: ROLL, ease: ROLL_EASE } }
              }
              transition={{ duration: ROLL, ease: ROLL_EASE }}
            >
            <span className="absolute inset-px overflow-hidden rounded-[12.5px]" style={{ rotate: "-0.5deg" }}>
              {/* The sheet: clear, a little milky, catching a broad band of light. */}
              <span
                className="absolute -inset-x-8 inset-y-0 transition-transform duration-300 ease-out"
                style={{
                  background:
                    "radial-gradient(30% 80% at 26% 30%, rgb(255 255 255 / 0.06), transparent), radial-gradient(28% 70% at 74% 76%, rgb(255 255 255 / 0.045), transparent), linear-gradient(100deg, rgb(255 255 255 / 0.03), rgb(255 255 255 / 0.08) 24%, rgb(255 255 255 / 0.025) 40%, rgb(255 255 255 / 0.02) 70%, rgb(255 255 255 / 0.06))",
                  transform: "translateX(calc(var(--lx, 0) * 14px))",
                }}
              />
              <svg aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox={`2 2 ${size.width - 4} ${size.height - 4}`} preserveAspectRatio="none">
                <path d={sheetFilm.wrinkles} fill="none" stroke="rgb(255 255 255 / 0.06)" strokeWidth={0.6} />
              </svg>
              <svg aria-hidden className="absolute inset-0 size-full opacity-[0.07] mix-blend-overlay">
                <rect width="100%" height="100%" filter={`url(#${ids.grain})`} />
              </svg>
              <span className="absolute" style={{ left: -2, top: -2, width: size.width, height: size.height }}>
                {grid.map((cell, i) => (
                  <Bubble
                    key={i}
                    cell={cell}
                    lie={lies[i]}
                    width={size.width}
                    height={size.height}
                    state={cells[i] ?? "full"}
                    seed={(sheet + 1) * 977 + i * 131}
                    delay={0.08 + (cell.x / size.width) * ROLL * 0.85 + (cell.y / size.height) * 0.04}
                    appear={sheet > 0}
                    hovered={hover === i}
                    crowdX={crowd[i]?.[0]}
                    crowdY={crowd[i]?.[1]}
                    nudge={nudge}
                    reduce={reduce}
                    ids={ids}
                  />
                ))}
              </span>
              {/* Where the sheet rolls over the button's edges: catching light on top, in shade below and at the ends. */}
              <span
                className="absolute inset-0"
                style={{
                  background:
                    // The gloss where the film bends over the top edge, then the shade where it tucks under.
                    "radial-gradient(110% 55% at 50% -12%, rgb(255 255 255 / 0.16), rgb(255 255 255 / 0.05) 55%, transparent 75%), linear-gradient(to bottom, rgb(255 255 255 / 0.1), transparent 18%, transparent 72%, color-mix(in oklab, var(--wrap-shadow) 24%, transparent)), linear-gradient(to right, color-mix(in oklab, var(--wrap-shadow) 18%, transparent), transparent 8%, transparent 92%, color-mix(in oklab, var(--wrap-shadow) 18%, transparent))",
                }}
              />
              {/* Every so often a slow sheen slides across the plastic. */}
              {reduce ? null : (
                <motion.span
                  className="absolute inset-y-0 left-0 w-1/3"
                  style={{ background: "linear-gradient(100deg, transparent, rgb(255 255 255 / 0.08) 42%, rgb(255 255 255 / 0.13) 50%, rgb(255 255 255 / 0.08) 58%, transparent)" }}
                  initial={{ x: -size.width * 0.4 }}
                  animate={{ x: size.width * 1.1 }}
                  transition={{ duration: 2.4, ease: [0.45, 0, 0.25, 1], repeat: Infinity, repeatDelay: 4.5, delay: 1.2 }}
                />
              )}
              {/* A fold right across the sheet, over the bubbles: a lit crest with its shadow beside it. */}
              <svg aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox={`2 2 ${size.width - 4} ${size.height - 4}`} preserveAspectRatio="none">
                <path d={sheetFilm.fold} fill="none" stroke="var(--wrap-shadow)" strokeOpacity={0.22} strokeWidth={2.4} transform="translate(1.5 0)" />
                <path d={sheetFilm.fold} fill="none" stroke="rgb(255 255 255 / 0.16)" strokeWidth={0.8} />
              </svg>
            </span>
            {/* The sealed window: two heat-seal seams, ribbed where the jaws pressed. */}
            {[-1, 1].map((side) => (
              <span
                key={side}
                className="absolute top-[3px] bottom-[3px] w-[3px]"
                style={{
                  left: size.width / 2 + side * gap - 1.5,
                  rotate: "-0.5deg",
                  background:
                    "repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.2) 0 0.75px, transparent 0.75px 2.25px), linear-gradient(to right, rgb(255 255 255 / 0.06), rgb(255 255 255 / 0.12), rgb(255 255 255 / 0.06))",
                  maskImage: "linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)",
                }}
              />
            ))}
            {/* Its cut edge: a separate layer, laid on a hair crooked, lit along the top and nicked here and there by the scissors. */}
            <span
              // The film's edge: a lit lip with some thickness to it, and a hairline of shadow on the button where it ends.
              className="absolute inset-px rounded-[12.5px] shadow-[inset_0_0_0_0.75px_rgb(255_255_255/0.24),inset_0_1px_0_rgb(255_255_255/0.3),inset_0_0_3px_rgb(255_255_255/0.07),inset_0_-1px_0_rgb(0_0_0/0.22),0_0.5px_0_rgb(0_0_0/0.18),0_1px_3px_color-mix(in_oklab,var(--wrap-shadow)_70%,transparent)]"
              style={{ rotate: "-0.5deg" }}
            >
              <svg aria-hidden className="absolute inset-0 size-full overflow-visible">
                <path d={`M${f(size.width * 0.31)} 0.4l2.5 0.9l3 -0.5`} fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth={0.6} strokeLinecap="round" />
                <path d={`M${f(size.width * 0.82)} ${f(size.height - 3.5)}l3 -0.8l2.2 0.6`} fill="none" stroke="rgb(255 255 255 / 0.22)" strokeWidth={0.6} strokeLinecap="round" />
              </svg>
            </span>
            </motion.span>
            {/* The roll itself: clear plastic wound on itself, gathering the sheet up or laying one down. */}
            <Roll width={size.width} lay={sheet > 0} reduce={reduce} />
          </motion.span>
        ) : null}
      </AnimatePresence>

      <span className="sr-only">
        {state === "finishing" ? ", unwrapping" : wrapped ? `, wrapped: pop ${remaining} ${remaining === 1 ? "bubble" : "bubbles"} to unlock` : state === "fired" ? ", done" : ""}
      </span>
    </button>
  );
}
