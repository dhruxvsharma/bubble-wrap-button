"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/*
 * Star on GitHub: ask for a star.
 *
 * Every kid draws a star the same way: five strokes without lifting the pen. So the icon is one line,
 * and the button is that line going on a trip. It draws itself in when it first comes into view, and
 * again whenever you hover. Click, and the star winds up, then unravels: the line pulls itself out of
 * the shape and leaves as a shooting star, tapered and fading, while GitHub opens in a new tab. As
 * the tail pulls out of each stroke it leaves a faint dotted trace behind, so the slot keeps the
 * shape of the star that left it.
 *
 * The moment is coming back. When the tab is visible again, the button checks GitHub for the real
 * count, and the shooting star comes back in low from the right, gliding along the top of the label.
 * Each letter lifts and catches the light as it passes over. It dips into the slot, the same line
 * draws the star in one stroke, and it fills with gold. A thread of light runs once round the pill,
 * and when it reaches the count the last digit rolls up by one. Next visit, it's already gold.
 */

export interface StarOnGitHubProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "children" | "onClick"> {
  /** owner/name, as in github.com/owner/name. */
  repo: string;
  /** The star count, if you have it. Left out, the button fetches it from the GitHub API. */
  count?: number;
  /** The words on the button. Default "Star on GitHub". */
  label?: string;
  /** Play the whole trip without opening GitHub: leave, wait a beat, come back starred. For demos. */
  simulate?: boolean;
  /** Remember a star in localStorage, so the star is gold on the next visit. Default true. */
  remember?: boolean;
  /** Called once the star has come back and the count has gone up. */
  onStarred?: (count: number) => void;
  /** Something to show in the star's place at rest, such as a logo; the star draws in over it on hover. */
  mark?: React.ReactNode;
  className?: string;
}

type Phase = "idle" | "leaving" | "away" | "returning" | "starred";

/* ------------------------------------------------------------------------------------------------
 * The line, in the icon's 24 × 24 box (1 unit = 0.75px at 18px). A pentagram drawn from the top
 * point: down to the bottom right, across to the left, over to the right, down to the bottom left and
 * back up. It leaves from the top point straight up and off to the upper right, above the button. It
 * comes back from beyond the right end of the pill, skims just above the label (y ≈ -3, inside the
 * pill), and drops into the top point from the right, so the pen carries on into the first stroke.
 */
const CX = 12, CY = 12.9, R = 9.7;
const V = Array.from({ length: 5 }, (_, i) => {
  const a = ((-90 + 72 * i) * Math.PI) / 180;
  return [CX + R * Math.cos(a), CY + R * Math.sin(a)] as const;
});
const pt = (v: readonly [number, number]) => `${v[0].toFixed(3)} ${v[1].toFixed(3)}`;
const STROKES = [2, 4, 1, 3, 0].map((i) => `L${pt(V[i])}`).join("");
const STAR = `M${pt(V[0])}${STROKES}`;
const EXIT = `${STAR}C13 -9 46 -30 126 -46`;
const ENTRY = `M330 -46C270 -12 220 -3 160 -3S40 -5 ${pt(V[0])}${STROKES}`;

const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  sine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Cubic Hermite from p0 to p1, leaving at slope m0 and arriving at slope m1 (units per unit x). Lets
 * two stretches of one motion meet at the same speed, so there's no stall at the join. */
const hermite = (x: number, p0: number, p1: number, m0: number, m1: number) => {
  const x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * p0 + (x3 - 2 * x2 + x) * m0 + (-2 * x3 + 3 * x2) * p1 + (x3 - x2) * m1;
};
/** A hand's rhythm through the five strokes of the star: it eases into each corner and pushes out of
 * it. Speed is 1 - a·cos(10πu), slowest at the five points, fastest mid-stroke. Ends at 0 and 1. */
const corners = (u: number, a: number) => u - (a * Math.sin(10 * Math.PI * u)) / (10 * Math.PI);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const SPRING = "cubic-bezier(.2,1.4,.4,1)";
const INK = 7; // length of the wet gold tip at the head of the pen, in units

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Exact with commas while a +1 is still visible; shortened above that. */
function format(n: number) {
  if (n < 100_000) return n.toLocaleString("en-US");
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 999_500 ? 1 : 0).replace(/\.0$/, "")}k`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
}

const isDigit = (ch: string | undefined) => ch !== undefined && ch >= "0" && ch <= "9";
const text = (ch: string) => {
  const s = document.createElement("span");
  s.textContent = ch;
  return s;
};
/** One character of the count: a column with a strip inside that can roll like an odometer wheel. */
function column(ch: string) {
  const col = document.createElement("span");
  col.className = isDigit(ch) ? "sg-d" : "sg-d sg-sym";
  const strip = document.createElement("span");
  strip.className = "sg-strip";
  strip.append(text(ch));
  col.append(strip);
  return col;
}

/**
 * A real spring (mass 1), simulated once and sampled every frame into a CSS linear() easing, so a
 * wheel accelerates, overshoots a touch and settles the way a physical one does, with no corner in
 * the curve. Returns the easing and how long the spring takes to come to rest.
 */
function spring(stiffness: number, damping: number, fallback: string) {
  const css = typeof window === "undefined" ? undefined : window.CSS; // (this file's CSS string shadows the global)
  if (!css?.supports("transition-timing-function", "linear(0, 1)")) {
    return { easing: fallback, duration: 650 };
  }
  const dt = 1 / 960, pts = [0];
  let x = 0, v = 0, t = 0, rest = 0;
  while (t < 2.5 && rest < 4) {
    for (let k = 0; k < 16; k++) {
      v += (stiffness * (1 - x) - damping * v) * dt;
      x += v * dt;
      t += dt;
    }
    pts.push(x);
    rest = Math.abs(1 - x) < 0.0015 && Math.abs(v) < 0.02 ? rest + 1 : 0;
  }
  pts[pts.length - 1] = 1;
  return { easing: `linear(${pts.map((p) => +p.toFixed(4)).join(", ")})`, duration: Math.round(t * 1000) };
}
/** The odometer wheel: brisk, about 4% past the number and back. */
const WHEEL = spring(230, 22, "cubic-bezier(.25,1.3,.45,1)");
/** Digits coming up into the window: softer, barely any overshoot. */
const RISE = spring(150, 21, "cubic-bezier(.2,1.1,.4,1)");

/**
 * Writes a count into `el` (the window). Changed digits roll like odometer wheels, through every
 * digit in between, right to left, each wheel a beat after the one it carries from. The new digits
 * arrive gold and cool back to the count's colour, and the difference floats up out of the window.
 */
function roll(el: HTMLElement, from: number | null, to: number) {
  const a = from === null ? "" : format(from), b = format(to);
  const still = from === null || from === to || reducedMotion();
  const sameShape = a.length === b.length && el.children.length === b.length && [...b].every((c, i) => (isDigit(c) ? isDigit(a[i]) : c === a[i]));
  if (still || !sameShape) {
    el.replaceChildren(...[...b].map(column));
    if (!still) rise(el, 0);
    return;
  }
  const row = (el.firstElementChild as HTMLElement | null)?.offsetHeight || 26;
  const up = to > from;
  let order = 0;
  for (let i = b.length - 1; i >= 0; i--) {
    if (a[i] === b[i]) continue;
    const col = el.children[i] as HTMLElement;
    const strip = col.firstElementChild as HTMLElement;
    strip.getAnimations().forEach((x) => x.cancel());
    const da = +a[i], db = +b[i];
    const steps = up ? (db - da + 10) % 10 : (da - db + 10) % 10;
    const seq = Array.from({ length: steps + 1 }, (_, k) => String((((up ? da + k : da - k) % 10) + 10) % 10));
    // One extra digit past the end, so the overshoot shows the next number's edge, not a blank.
    const cells = up ? [...seq, String((db + 1) % 10)] : [String((db + 9) % 10), ...seq.reverse()];
    strip.replaceChildren(...cells.map(text));
    const s = up ? 0 : steps + 1, e = up ? steps : 1;
    const delay = order++ * 85;
    const spin = strip.animate(
      [
        { transform: `translateY(${-s * row}px)` },
        { transform: `translateY(${-e * row}px)` },
      ],
      { duration: WHEEL.duration + Math.min(steps - 1, 6) * 60, delay, easing: WHEEL.easing, fill: "both" },
    );
    // Motion blur only while the wheel is fast, on its own timeline so the spring stays clean.
    strip.animate(
      [{ filter: "blur(0px)" }, { filter: `blur(${steps > 1 ? 1 : 0.5}px)`, offset: 0.25 }, { filter: "blur(0px)", offset: 0.6 }, { filter: "blur(0px)" }],
      { duration: WHEEL.duration, delay, easing: "linear" },
    );
    spin.onfinish = () => {
      strip.replaceChildren(text(b[i]));
      spin.cancel();
    };
    // The new digit warms to gold as it arrives and cools slowly back to the count's colour.
    col.animate(
      [
        { "--sg-f": 0 },
        { "--sg-f": 1, offset: 0.18, easing: "cubic-bezier(.3,0,.2,1)" },
        { "--sg-f": 1, offset: 0.36, easing: "cubic-bezier(.4,0,.2,1)" },
        { "--sg-f": 0 },
      ] as Keyframe[],
      { duration: 1900, delay: delay + 60 },
    );
  }
  const well = el.parentElement;
  if (up && well && to - from < 1000) {
    const plus = document.createElement("span");
    plus.className = "sg-plus";
    plus.textContent = `+${to - from}`;
    well.append(plus);
    plus.animate(
      // One unbroken rise, quick then drifting, while it fades in and out on its own curve.
      [
        { transform: "translate(-50%, 7px)", opacity: 0, filter: "blur(1.5px)" },
        { opacity: 1, filter: "blur(0px)", offset: 0.22 },
        { opacity: 1, offset: 0.55 },
        { transform: "translate(-50%, -15px)", opacity: 0, filter: "blur(1px)" },
      ],
      { duration: 1500, delay: 140, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" },
    ).onfinish = () => plus.remove();
  }
}

/** The count's wheels come up into the window one after another, left to right. */
function rise(el: HTMLElement, delay: number) {
  [...el.children].forEach((c, i) => {
    (c.firstElementChild as HTMLElement).animate(
      [{ transform: "translateY(85%)" }, { transform: "translateY(0)" }],
      { duration: RISE.duration, delay: delay + i * 40, easing: RISE.easing, fill: "backwards" },
    );
    (c.firstElementChild as HTMLElement).animate(
      [{ opacity: 0, filter: "blur(2px)" }, { opacity: 1, filter: "blur(0px)", offset: 0.5 }, { opacity: 1, filter: "blur(0px)" }],
      { duration: RISE.duration, delay: delay + i * 40, easing: "ease-out", fill: "backwards" },
    );
  });
}

/**
 * A letter catching the light: it rises 3px quickly but softly (decelerating all the way up, no
 * snap at the top), hangs for a breath, and comes down slower than it went up, easing out at both
 * ends so it lands without a bump. Transform only, so it runs on the compositor.
 */
function lift(el: HTMLElement) {
  if (el.getAnimations().some((a) => a.id === "sg-lift")) return;
  const a = el.animate(
    [
      { transform: "translate3d(0, 0, 0)", easing: "cubic-bezier(.22, .9, .32, 1)" },
      { transform: "translate3d(0, -3px, 0)", offset: 0.27, easing: "linear" },
      { transform: "translate3d(0, -3px, 0)", offset: 0.33, easing: "cubic-bezier(.55, 0, .25, 1)" },
      { transform: "translate3d(0, 0, 0)" },
    ],
    { duration: 980 },
  );
  a.id = "sg-lift";
}

/** Where the pen is at one moment: the line shows from `tail` to `head`, `body` is how solid the
 * older part of that window is (1 for a drawn line, lower for a comet's fading tail). */
type Pen = { tail: number; head: number; body: number; comet: boolean };

export function StarOnGitHub({
  repo,
  count: countProp,
  label = "Star on GitHub",
  simulate = false,
  remember = true,
  onStarred,
  mark,
  className,
  ...rest
}: StarOnGitHubProps) {
  const id = React.useId().replace(/:/g, "");
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [count, setCount] = React.useState<number | null>(countProp ?? null);
  const [announce, setAnnounce] = React.useState("");
  const phaseRef = React.useRef<Phase>("idle");
  const countRef = React.useRef<number | null>(countProp ?? null);
  const shownRef = React.useRef<number | null>(null);
  const btnRef = React.useRef<HTMLAnchorElement>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const lineRef = React.useRef<SVGPathElement>(null);
  const bodyRef = React.useRef<SVGPathElement>(null);
  const inkRef = React.useRef<SVGPathElement>(null);
  const ghostRef = React.useRef<SVGPathElement>(null);
  const trailRef = React.useRef<SVGPathElement>(null);
  /** How much of the dotted trace is showing, from the start of the stroke; null shows all of it. */
  const trailTo = (len: number | null) => {
    const m = trailRef.current;
    if (m) m.style.strokeDasharray = len === null ? "" : `${Math.max(0.001, len).toFixed(3)} 400`;
  };
  const fillRef = React.useRef<SVGPathElement>(null);
  const nibRef = React.useRef<SVGGElement>(null);
  const sparksRef = React.useRef<SVGGElement>(null);
  const sheenRef = React.useRef<SVGRectElement>(null);
  const twinkleRef = React.useRef<SVGPathElement>(null);
  const countEl = React.useRef<HTMLSpanElement>(null);
  const frame = React.useRef(0);
  const timers = React.useRef<number[]>([]);
  const lastDraw = React.useRef(0);
  type Glint = {
    els: HTMLElement[]; rects: DOMRect[]; raf: number; live: boolean; last: number;
    /** Per letter: how lit (v), and whether the light has already lifted it on this pass. */
    v: number[]; fired: boolean[];
    /** Where the light is now, in client px, or null while it's out of sight. */
    src: (() => { x: number; y: number } | null) | null;
  };
  const glint = React.useRef<Glint>({ els: [], rects: [], v: [], fired: [], raf: 0, live: false, last: 0, src: null });
  const storageKey = `star-on-github:${repo}`;

  const go = React.useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  /* The count: from the prop, or fetched once. Shown by rolling only the digits that change. */
  const fetchCount = React.useCallback(async () => {
    const ctrl = new AbortController();
    const t = window.setTimeout(() => ctrl.abort(), 3000);
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}`, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as { stargazers_count?: number };
      return typeof data.stargazers_count === "number" ? data.stargazers_count : null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(t);
    }
  }, [repo]);

  React.useEffect(() => {
    if (countProp !== undefined) {
      countRef.current = countProp;
      setCount(countProp);
      return;
    }
    let live = true;
    void fetchCount().then((n) => {
      if (live && n !== null) {
        countRef.current = n;
        setCount(n);
      }
    });
    return () => { live = false; };
  }, [countProp, fetchCount]);

  React.useLayoutEffect(() => {
    if (count === null || !countEl.current) return;
    roll(countEl.current, shownRef.current, count);
    shownRef.current = count;
  }, [count]);

  /* ---------------------------------------------------------------------------------------------
   * The pen. Three copies of one path: the body (the whole window, fading at the tail when it's a
   * comet), the front half at full strength, and a short wet tip of gold at the head, plus the nib.
   */
  const paint = React.useCallback((d: string | null, pen: Pen | null, total = 0) => {
    const parts = [lineRef.current, bodyRef.current, inkRef.current];
    if (d) parts.forEach((p) => p?.setAttribute("d", d));
    const [line, body, ink] = parts;
    if (!line || !body || !ink) return;
    const gap = (total + 100).toFixed(0);
    const win = (el: SVGPathElement, from: number, to: number) => {
      el.style.strokeDasharray = `${Math.max(0.001, to - from).toFixed(3)} ${gap}`;
      el.style.strokeDashoffset = (-from).toFixed(3);
    };
    if (!pen) {
      line.style.strokeDasharray = "";
      line.style.strokeDashoffset = "";
      line.style.opacity = "";
      body.style.opacity = "0";
      ink.style.opacity = "0";
      return;
    }
    win(line, pen.tail, pen.head);
    line.style.opacity = String(pen.body);
    if (pen.comet) {
      win(body, lerp(pen.tail, pen.head, 0.55), pen.head);
      body.style.opacity = "1";
    } else body.style.opacity = "0";
    win(ink, Math.max(pen.tail, pen.head - INK), pen.head);
    ink.style.opacity = "1";
  }, []);

  /* Letters under the comet lift and catch the light, then settle. */
  const runGlint = React.useCallback(() => {
    const g = glint.current;
    if (g.raf) return;
    g.last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - g.last) / 1000);
      g.last = now;
      const p = g.live && g.src ? g.src() : null;
      // Light: catches quickly (~35ms), lets go slowly (~480ms), so there's never a hard edge.
      const attack = 1 - Math.exp(-dt / 0.035), decay = Math.exp(-dt / 0.48);
      let any = false;
      g.els.forEach((el, i) => {
        const r = g.rects[i];
        let hit = 0;
        if (p && p.y > r.top - r.height * 1.4 && p.y < r.bottom) {
          const dx = (p.x - (r.left + r.width / 2)) / Math.max(12, r.height * 1.15);
          hit = Math.exp(-dx * dx);
        }
        g.v[i] = Math.max(g.v[i] * decay, g.v[i] + (hit - g.v[i]) * attack);
        // The lift is handed to the compositor the moment the light reaches the letter: one
        // transform animation per letter, which the browser runs off the main thread at full frame
        // rate, with no per-frame style writes and no snapping to whole pixels.
        if (hit > 0.42 && !g.fired[i]) {
          g.fired[i] = true;
          lift(el);
        }
        const lit = g.v[i] > 0.004;
        if (lit) any = true;
        el.style.setProperty("--g", lit ? g.v[i].toFixed(3) : "0");
      });
      if (any || g.live) g.raf = requestAnimationFrame(step);
      else g.raf = 0;
    };
    g.raf = requestAnimationFrame(step);
  }, []);

  const startGlint = React.useCallback((src: Glint["src"]) => {
    const btn = btnRef.current;
    if (!btn) return;
    const g = glint.current;
    g.els = [...btn.querySelectorAll<HTMLElement>(".sg-ch, .sg-d")];
    g.rects = g.els.map((el) => el.getBoundingClientRect());
    g.v = g.els.map((_, i) => g.v[i] ?? 0);
    g.fired = g.els.map(() => false);
    g.src = src;
    g.live = true;
    runGlint();
  }, [runGlint]);

  /* The comet's nib is the light. */
  const nibLight = React.useCallback(() => {
    const nib = nibRef.current;
    if (!nib || nib.style.opacity === "0") return null;
    const r = nib.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, []);

  const trace = React.useCallback(
    (d: string, duration: number, at: (t: number, total: number) => Pen, done?: () => void) => {
      const line = lineRef.current, nib = nibRef.current;
      if (!line || !nib) return;
      cancelAnimationFrame(frame.current);
      line.setAttribute("d", d);
      const total = line.getTotalLength();
      paint(d, at(0, total), total);
      const start = performance.now();
      const step = (now: number) => {
        const t = clamp01((now - start) / duration);
        const pen = at(t, total);
        paint(null, pen, total);
        const p = line.getPointAtLength(Math.min(Math.max(pen.head, 0), total));
        nib.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
        nib.style.opacity = t >= 1 ? "0" : String(clamp01(Math.min(t * 8, (pen.head - pen.tail) / 6)));
        if (t < 1) frame.current = requestAnimationFrame(step);
        else done?.();
      };
      frame.current = requestAnimationFrame(step);
    },
    [paint],
  );

  const settle = React.useCallback(() => {
    paint(STAR, null);
    glint.current.live = false;
  }, [paint]);

  const hide = React.useCallback(() => {
    const line = lineRef.current;
    if (!line) return;
    line.style.strokeDasharray = "0.001 400";
  }, []);

  const starLength = () => ghostRef.current?.getTotalLength() ?? 92.3;

  /* The pen draws the star in one stroke, the way a hand does: easing into each point, pushing out
   * of it. On first sight. */
  const draw = React.useCallback((duration = 1150) => {
    if (phaseRef.current !== "idle") return;
    if (reducedMotion()) return settle();
    lastDraw.current = performance.now();
    const S = starLength();
    trace(STAR, duration, (t) => ({ tail: 0, head: S * corners(ease.sine(t), 0.5), body: 1, comet: false }), settle);
  }, [settle, trace]);

  /* Hover: the star stays drawn, and a short bead of gold light runs once along the line, in the
   * order it was drawn, slowing at each point. */
  const retrace = React.useCallback(() => {
    if (phaseRef.current !== "idle" || reducedMotion()) return;
    const ink = inkRef.current, line = lineRef.current, nib = nibRef.current;
    if (!ink || !line || !nib) return;
    lastDraw.current = performance.now();
    cancelAnimationFrame(frame.current);
    paint(STAR, null);
    const S = starLength(), L = 16, D = 1000;
    const start = performance.now();
    const step = (now: number) => {
      const t = clamp01((now - start) / D);
      const h = -L * 0.3 + (S + L * 1.3) * corners(ease.sine(t), 0.42);
      const from = clamp01(Math.max(0, h - L) / S) * S, to = clamp01(h / S) * S;
      ink.style.strokeDasharray = `${Math.max(0.001, to - from).toFixed(3)} ${S + 100}`;
      ink.style.strokeDashoffset = (-from).toFixed(3);
      ink.style.opacity = String(clamp01(Math.min(t * 7, (1 - t) * 7)));
      const p = line.getPointAtLength(Math.min(Math.max(h, 0), S));
      nib.setAttribute("transform", `translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);
      nib.style.opacity = String(0.75 * clamp01(Math.min(t * 7, (S - h) / 8)));
      if (t < 1 && phaseRef.current === "idle") frame.current = requestAnimationFrame(step);
      else {
        ink.style.opacity = "0";
        nib.style.opacity = "0";
      }
    };
    frame.current = requestAnimationFrame(step);
  }, [paint]);

  /* A star from an earlier visit; otherwise wait out of sight, and draw in on first view. */
  React.useEffect(() => {
    if (remember) {
      try {
        if (localStorage.getItem(storageKey) === "1") {
          go("starred");
          if (fillRef.current) fillRef.current.style.opacity = "1";
          return;
        }
      } catch { /* storage blocked */ }
    }
    const btn = btnRef.current;
    if (!btn || reducedMotion() || typeof IntersectionObserver === "undefined") return;
    hide();
    const digits = countEl.current;
    if (digits) digits.style.opacity = "0";
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      window.setTimeout(() => {
        draw(1100);
        const el = countEl.current;
        if (el && el.style.opacity === "0") {
          el.style.opacity = "";
          rise(el, 380);
        }
      }, 280);
    }, { threshold: 0.6 });
    io.observe(btn);
    return () => io.disconnect();
  }, [remember, storageKey, go, hide, draw]);

  React.useEffect(() => () => {
    cancelAnimationFrame(frame.current);
    cancelAnimationFrame(glint.current.raf);
    timers.current.forEach(clearTimeout);
  }, []);

  /* Hovering a star you've given: it turns one point, so it lands looking exactly the same, light
   * slides across the gold, a glint winks at the tip, and the light runs on along the label. */
  const shine = React.useCallback(() => {
    if (reducedMotion()) return;
    lastDraw.current = performance.now();
    const star = fillRef.current?.parentElement;
    star?.animate(
      [
        { transform: "rotate(0deg) scale(1)" },
        { transform: "rotate(84deg) scale(1.14)", offset: 0.48, easing: "cubic-bezier(.3,0,.3,1)" },
        { transform: "rotate(69deg) scale(1.02)", offset: 0.76, easing: "ease-in-out" },
        { transform: "rotate(72deg) scale(1)" },
      ],
      { duration: 760, easing: "cubic-bezier(.3,.7,.3,1)" },
    );
    sheenRef.current?.animate(
      [{ transform: "translateX(0px)" }, { transform: "translateX(30px)" }],
      { duration: 620, delay: 300, easing: "cubic-bezier(.45,0,.25,1)", fill: "backwards" },
    );
    twinkleRef.current?.animate(
      [
        { transform: "scale(0) rotate(0deg)", opacity: 0 },
        { transform: "scale(1) rotate(45deg)", opacity: 1, offset: 0.4 },
        { transform: "scale(0) rotate(90deg)", opacity: 0 },
      ],
      { duration: 640, delay: 520, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
    );
    // The light carries on from the star across the label and the count.
    const btn = btnRef.current;
    const label = btn?.querySelector(".sg-label");
    const well = btn?.querySelector(".sg-count") ?? label;
    if (!btn || !label || !well) return;
    const l = label.getBoundingClientRect(), w = well.getBoundingClientRect();
    const x0 = l.left - 12, x1 = w.right + 12, y = l.top + l.height * 0.5;
    const t0 = performance.now() + 420, dur = 760;
    startGlint(() => {
      const t = (performance.now() - t0) / dur;
      if (t < 0) return null;
      if (t > 1) {
        glint.current.live = false;
        return null;
      }
      return { x: lerp(x0, x1, ease.inOut(t)), y };
    });
  }, [startGlint]);

  const onHover = () => {
    if (performance.now() - lastDraw.current < 1400) return;
    if (phaseRef.current === "starred") shine();
    else retrace();
  };

  /* A light that lives on the rim. It notices the pointer before it arrives: within NEAR px of the
   * outline the rim nearest the pointer starts to warm, and on contact it brightens to full. The
   * light doesn't stick to the pointer, it glides after it (exponential follow, ~160ms), so it slides
   * round the end caps and along the edges instead of jumping. Leaving, it fades with distance and
   * drifts out the way you went. */
  React.useEffect(() => {
    const btn = btnRef.current;
    if (!btn || typeof window === "undefined") return;
    const NEAR = 64;
    const s = { x: 0, y: 0, i: 0, tx: 0, ty: 0, ti: 0 };
    let raf = 0, last = 0;
    const write = () => {
      btn.style.setProperty("--sg-lx", `${s.x.toFixed(1)}px`);
      btn.style.setProperty("--sg-ly", `${s.y.toFixed(1)}px`);
      btn.style.setProperty("--sg-li", s.i.toFixed(3));
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const still = reducedMotion();
      const kp = still ? 1 : 1 - Math.exp(-dt / 0.16);
      const ki = still ? 1 : 1 - Math.exp(-dt / (s.ti > s.i ? 0.25 : 0.4));
      s.x += (s.tx - s.x) * kp;
      s.y += (s.ty - s.y) * kp;
      s.i += (s.ti - s.i) * ki;
      if (s.ti === 0 && s.i < 0.004) s.i = 0;
      write();
      const moving = Math.abs(s.tx - s.x) + Math.abs(s.ty - s.y) > 0.2 || Math.abs(s.ti - s.i) > 0.002;
      raf = moving ? requestAnimationFrame(tick) : 0;
    };
    const kick = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = btn.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const rad = r.height / 2;
      // Distance from the pill's outline (a stadium), 0 anywhere inside it.
      const d = Math.max(0, Math.hypot(x - Math.min(Math.max(x, rad), r.width - rad), y - rad) - rad);
      const ti = d === 0 ? 1 : d >= NEAR ? 0 : 0.35 * Math.pow(1 - d / NEAR, 2);
      if (ti === 0 && s.ti === 0) return;
      // Waking from dark, the light appears where the pointer is rather than sliding from where it slept.
      if (s.i < 0.01) { s.x = x; s.y = y; }
      // Out past the edge of the zone, the light stops following and fades where it is.
      s.tx = Math.min(Math.max(x, -NEAR / 2), r.width + NEAR / 2);
      s.ty = Math.min(Math.max(y, -NEAR / 2), r.height + NEAR / 2);
      s.ti = ti;
      kick();
    };
    const onOut = (e: PointerEvent) => {
      if (e.relatedTarget) return;
      s.ti = 0;
      kick();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerout", onOut);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerout", onOut);
      cancelAnimationFrame(raf);
    };
  }, []);

  /* Back: the comet skims the label, drops into the slot, draws the star, and the gold arrives. */
  const land = React.useCallback((next: number | null, starred: boolean) => {
    go("returning");
    const S = starLength();
    const ghost = ghostRef.current;
    const finish = () => {
      settle();
      if (ghost) ghost.style.opacity = "";
      trailTo(null);
      if (!starred) return go("idle");
      go("starred");
      const motion = !reducedMotion();
      const fill = fillRef.current;
      if (fill) {
        fill.style.opacity = "1";
        if (motion) {
          fill.animate(
            [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1.08)", offset: 0.5 }, { opacity: 1, transform: "scale(1)" }],
            { duration: 620, easing: "cubic-bezier(.2,.8,.2,1)" },
          );
          // The whole icon takes the landing: a small swell as the gold arrives, a dip, rest.
          svgRef.current?.animate(
            [
              { transform: "none" },
              { transform: "scale(1.14)", offset: 0.28, easing: "cubic-bezier(.3,0,.3,1)" },
              { transform: "scale(.96)", offset: 0.62, easing: "ease-in-out" },
              { transform: "none" },
            ],
            { duration: 620 },
          );
        }
      }
      const sparks = sparksRef.current;
      if (sparks && motion) {
        [...sparks.children].forEach((s, i) => {
          const a = ((-90 + 72 * i) * Math.PI) / 180;
          const dx = Math.cos(a) * 5, dy = Math.sin(a) * 5;
          (s as SVGElement).animate(
            [
              { opacity: 0, transform: "translate(0px, 0px) scale(.4)" },
              { opacity: 1, transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) scale(1)`, offset: 0.35 },
              { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(.2)` },
            ],
            { duration: 680, delay: 90 + i * 24, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
          );
        });
      }
      // A thread of light runs once round the pill; the count rolls as it gets there.
      const btn = btnRef.current;
      if (btn && motion) {
        btn.classList.remove("sg-orbit");
        void btn.offsetWidth;
        btn.classList.add("sg-orbit");
        later(() => btn.classList.remove("sg-orbit"), 1400);
      }
      later(() => {
        if (next !== null) {
          countRef.current = next;
          setCount(next);
        }
      }, motion ? 330 : 0);
      setAnnounce("Thanks for the star.");
      if (remember) {
        try { localStorage.setItem(storageKey, "1"); } catch { /* storage blocked */ }
      }
      onStarred?.(next ?? 0);
    };
    if (reducedMotion()) {
      trace(STAR, 1, () => ({ tail: 0, head: S, body: 1, comet: false }), finish);
      return;
    }
    startGlint(nibLight);
    // One motion, two stretches. The comet comes in fast and slows as it skims the label, and meets
    // the top point at exactly the speed the pen starts drawing at, so it flows into the first stroke
    // instead of stopping and starting again. The drawing keeps the hand's rhythm at each point and
    // slows to a stop as the line closes.
    const DUR = 1750, GLIDE = 0.46, TAIL = 70, A = 0.4;
    const glideS = (DUR * GLIDE) / 1000, drawS = (DUR * (1 - GLIDE)) / 1000;
    const m0d = 1.4 * S; // the pen's slope leaving the top point, before the corner rhythm
    const m1g = m0d * (1 - A) * (glideS / drawS); // the glide's arrival slope, matched in units per second
    trace(
      ENTRY,
      DUR,
      (t, total) => {
        const N = total - S;
        if (t < GLIDE) {
          const head = hermite(t / GLIDE, 0, N, 1.25 * N, m1g);
          return { tail: Math.max(0, head - TAIL), head, body: 0.32, comet: true };
        }
        const u = (t - GLIDE) / (1 - GLIDE);
        const head = N + hermite(corners(u, A), 0, S, m0d, 0);
        const tail = lerp(N - TAIL, N, ease.out(clamp01(u * 1.8)));
        return { tail, head, body: lerp(0.32, 1, ease.out(clamp01(u * 1.4))), comet: u < 0.55 };
      },
      finish,
    );
  }, [go, nibLight, onStarred, remember, settle, startGlint, storageKey, trace]);

  /* Coming back to the tab is the cue. Check the real count, and trust the trip if GitHub's cache
   * hasn't caught up yet: you went, you came back. */
  const comeBack = React.useCallback(async () => {
    if (phaseRef.current !== "away") return;
    const before = countRef.current;
    const live = await fetchCount();
    const next = before === null ? live : Math.max(live ?? 0, before + 1);
    land(next, true);
  }, [fetchCount, land]);

  React.useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && phaseRef.current === "away" && !simulate) void comeBack();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [comeBack, simulate]);

  /* Click: the star winds up, unravels and leaves. The link itself opens GitHub. */
  const onClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (simulate) e.preventDefault();
    const p = phaseRef.current;
    const motion = !reducedMotion();
    if (p === "starred") {
      if (motion) {
        fillRef.current?.parentElement?.animate(
          [{ transform: "rotate(0deg) scale(1)" }, { transform: "rotate(-72deg) scale(1.12)", offset: 0.6 }, { transform: "rotate(-72deg) scale(1)" }],
          { duration: 640, easing: SPRING },
        );
      }
      return;
    }
    if (p !== "idle") return;
    go("leaving");
    timers.current.forEach(clearTimeout);
    timers.current = [];
    settle();
    const S = starLength();
    const away = () => {
      go("away");
      if (simulate) later(() => land((countRef.current ?? 0) + 1, true), 1200);
      // Nobody came back (the tab never opened, or the page never lost sight): return empty-handed.
      else later(() => { if (phaseRef.current === "away") land(null, false); }, 12000);
    };
    if (!motion) {
      hide();
      away();
      return;
    }
    trailTo(0);
    // A breath in before it goes. Scale only, no turn: the comet is drawn in this same box, and a turn
    // here would swing its path as it leaves. It lets go on the exhale, as the line starts to move.
    svgRef.current?.animate(
      [
        { transform: "none" },
        { transform: "scale(.86)", offset: 0.35, easing: "cubic-bezier(.2,.8,.2,1)" },
        { transform: "none" },
      ],
      { duration: 440, easing: "cubic-bezier(.4,0,.6,1)" },
    );
    later(() => {
      trace(
        EXIT,
        1050,
        (t, total) => {
          const E = total - S;
          const tail = total * Math.pow(t, 2.3);
          const head = S + E * Math.pow(t, 1.45);
          trailTo(Math.min(tail, S));
          return { tail, head, body: lerp(1, 0.3, clamp01(t * 2.4)), comet: true };
        },
        () => { hide(); away(); },
      );
    }, 150);
  };

  const href = `https://github.com/${repo}`;
  const aria = `${label}${count !== null ? `, ${count.toLocaleString("en-US")} stars` : ""}${phase === "starred" ? ", you starred this" : ""} (opens in a new tab)`;

  return (
    <span className={cn("sg-root", className)}>
      <a
        {...rest}
        ref={btnRef}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={aria}
        data-state={phase}
        className="sg-btn"
        onPointerEnter={onHover}
        onFocus={onHover}
        onClick={onClick}
      >
        <span aria-hidden className="sg-wash" />
        <span className="sg-slot" data-mark={mark ? "" : undefined}>
        {mark ? <span aria-hidden className="sg-mark">{mark}</span> : null}
        <svg ref={svgRef} aria-hidden viewBox="0 0 24 24" className="sg-icon">
          <defs>
            <radialGradient id={`sg-glow-${id}`}>
              <stop offset="0" style={{ stopColor: "var(--sg-gold)", stopOpacity: 0.95 }} />
              <stop offset="0.4" style={{ stopColor: "var(--sg-gold)", stopOpacity: 0.3 }} />
              <stop offset="1" style={{ stopColor: "var(--sg-gold)", stopOpacity: 0 }} />
            </radialGradient>
            <linearGradient id={`sg-sheen-${id}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <clipPath id={`sg-clip-${id}`}>
              <path d={STAR} />
            </clipPath>
          </defs>
          <g className="sg-star">
            <mask id={`sg-trail-${id}`} maskUnits="userSpaceOnUse" x={-4} y={-4} width={32} height={32}>
              <path ref={trailRef} d={STAR} fill="none" stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
            </mask>
            <path ref={ghostRef} d={STAR} className="sg-ghost" mask={`url(#sg-trail-${id})`} />
            <path ref={fillRef} d={STAR} className="sg-fill" />
            <g clipPath={`url(#sg-clip-${id})`} className="sg-sheen">
              <g transform="rotate(22 12 12.9)">
                <rect ref={sheenRef} x={-12} y={-4} width={6} height={34} fill={`url(#sg-sheen-${id})`} />
              </g>
            </g>
            <path ref={lineRef} d={STAR} className="sg-line" />
            <path ref={bodyRef} d={STAR} className="sg-body" />
            <path ref={inkRef} d={STAR} className="sg-ink" />
          </g>
          <g ref={sparksRef}>
            {V.map((v, i) => (
              <circle key={i} cx={v[0]} cy={v[1]} r={0.95} className="sg-spark" />
            ))}
          </g>
          <g transform="translate(20.4 3.6)">
            <path ref={twinkleRef} d="M0-3.2Q.35-.35 3.2 0Q.35.35 0 3.2Q-.35.35-3.2 0Q-.35-.35 0-3.2Z" className="sg-twinkle" />
          </g>
          <g ref={nibRef} className="sg-nib">
            <circle r={5.5} fill={`url(#sg-glow-${id})`} />
            <circle r={1.05} className="sg-nib-core" />
          </g>
        </svg>
        </span>
        <span aria-hidden className="sg-label">
          {[...label].map((ch, i) => (
            <span key={i} className="sg-ch">{ch === " " ? " " : ch}</span>
          ))}
        </span>
        {count !== null && (
          <span aria-hidden className="sg-count">
            <span ref={countEl} className="sg-digits" />
          </span>
        )}
      </a>
      <span className="sr-only" role="status" aria-live="polite">{announce}</span>
      <style>{CSS}</style>
    </span>
  );
}

const CSS = `
@property --sg-a { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@property --sg-f { syntax: "<number>"; inherits: true; initial-value: 0; }
@property --sg-t1 { syntax: "<color>"; inherits: true; initial-value: #888; }
@property --sg-t2 { syntax: "<color>"; inherits: true; initial-value: #888; }
.sg-root {
  --sg-top: #ffffff;
  --sg-bot: #f3f3f4;
  --sg-edge-top: rgb(0 0 0 / .07);
  --sg-edge-bot: rgb(0 0 0 / .15);
  --sg-edge-lit: rgb(0 0 0 / .11);
  --sg-hi: rgb(255 255 255 / 1);
  --sg-fg: #18181b;
  --sg-muted: #5f5f68;
  --sg-text-top: #45454c;
  --sg-text-bot: #0a0a0c;
  --sg-num-top: #7a7a83;
  --sg-num-bot: #4a4a52;
  --sg-num-hot-top: #3a3a40;
  --sg-num-hot-bot: #0f0f11;
  --sg-num-star-top: #b07a06;
  --sg-num-star-bot: #6e4a00;
  --sg-well-top: #ececee;
  --sg-well-bot: #f6f6f7;
  --sg-well-shade: rgb(0 0 0 / .09);
  --sg-gold: #eba90c;
  --sg-gold-ink: #a87404;
  --sg-font: "Geist", "Inter", ui-sans-serif, system-ui, sans-serif;
  --sg-num: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  position: relative;
  display: inline-flex;
}
:where(.dark) .sg-root {
  --sg-top: #1c1c20;
  --sg-bot: #151518;
  --sg-edge-top: rgb(255 255 255 / .1);
  --sg-edge-bot: rgb(255 255 255 / .1);
  --sg-edge-lit: rgb(255 255 255 / .2);
  --sg-hi: rgb(255 255 255 / 0);
  --sg-fg: #ececee;
  --sg-muted: #a1a1aa;
  --sg-text-top: #ffffff;
  --sg-text-bot: #a4a4ad;
  --sg-num-top: #c4c4cc;
  --sg-num-bot: #7c7c86;
  --sg-num-hot-top: #ffffff;
  --sg-num-hot-bot: #b4b4bd;
  --sg-num-star-top: #ffe7ad;
  --sg-num-star-bot: #d9a63a;
  --sg-well-top: #0b0b0d;
  --sg-well-bot: #111114;
  --sg-well-shade: rgb(0 0 0 / .6);
  --sg-gold: #f6c453;
  --sg-gold-ink: #ffd77a;
}
.sg-btn {
  position: relative;
  isolation: isolate;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 38px;
  padding: 0 4px 0 12px;
  border: 1px solid transparent;
  border-radius: 999px;
  background:
    linear-gradient(180deg, var(--sg-top), var(--sg-bot)) padding-box,
    linear-gradient(180deg, var(--sg-edge-top), var(--sg-edge-bot)) border-box;
  color: var(--sg-fg);
  font-family: var(--sg-font);
  font-size: 14px;
  font-weight: 500;
  letter-spacing: -.024em;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  outline: none;
  -webkit-tap-highlight-color: transparent;
  box-shadow: inset 0 1px 0 var(--sg-hi), 0 1px 1px rgb(0 0 0 / .04), 0 2px 5px -3px rgb(0 0 0 / .1);
  transition: box-shadow .35s, transform .25s cubic-bezier(.2,.8,.2,1);
}
.sg-btn:hover {
  transform: translateY(-1px);
  box-shadow: inset 0 1px 0 var(--sg-hi), 0 1px 1px rgb(0 0 0 / .04), 0 4px 9px -6px rgb(0 0 0 / .14);
}
.sg-btn:active { transform: translateY(0) scale(.975); transition-duration: .1s; }
.sg-btn:focus-visible {
  box-shadow: inset 0 1px 0 var(--sg-hi), 0 0 0 3px color-mix(in oklab, var(--sg-gold), transparent 55%);
}
/* Two hairline layers on the border: the light over the pointer, and the thread that runs round once
 * the star lands. Both are masked to the 1px ring. */
.sg-btn::before, .sg-btn::after {
  content: "";
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  padding: 1px;
  pointer-events: none;
  opacity: 0;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
/* The rim light: one wide, soft falloff, only a little brighter than the edge itself. Its position
 * and strength come from the follow loop. */
.sg-btn::before {
  opacity: var(--sg-li, 0);
  background: radial-gradient(160px 80px at var(--sg-lx, 50%) var(--sg-ly, 50%), var(--sg-edge-lit), transparent 70%);
}
.sg-btn::after {
  background: conic-gradient(from var(--sg-a), transparent 0deg, transparent 262deg, var(--sg-gold) 336deg, transparent 360deg);
}
.sg-btn.sg-orbit::after { animation: sg-orbit 1.25s cubic-bezier(.45,.05,.3,1) both; }
@keyframes sg-orbit {
  0% { --sg-a: -66deg; opacity: 0; }
  10% { opacity: 1; }
  78% { opacity: .9; }
  100% { --sg-a: 294deg; opacity: 0; }
}
/* Once starred, a little warmth stays behind the star. */
.sg-wash {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(90deg, color-mix(in oklab, var(--sg-gold), transparent 88%), transparent 42%);
  opacity: 0;
  transition: opacity .6s ease;
}
.sg-btn[data-state="starred"]:hover .sg-wash { opacity: 1; }
.sg-icon { width: 18px; height: 18px; flex: none; overflow: visible; transform-origin: 50% 54%; }
.sg-star { transform-box: view-box; transform-origin: 12px 12.9px; }
.sg-line, .sg-body, .sg-ink {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.45;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.sg-line { transition: stroke .45s; }
.sg-body { opacity: 0; }
.sg-ink { opacity: 0; stroke: var(--sg-gold); stroke-width: 1.7; }
.sg-btn[data-state="starred"] .sg-line { stroke: var(--sg-gold-ink); opacity: .5; }
/* The imprint: the same line, left behind as a faint pressing where the star was. It appears only
 * where the tail has already passed, so the leaving line fades straight into it, and the returning
 * line draws over it exactly. */
.sg-ghost {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.45;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
  transition: opacity .45s ease;
}
.sg-btn[data-state="leaving"] .sg-ghost { opacity: .2; transition: none; }
.sg-btn[data-state="away"] .sg-ghost { opacity: .2; animation: sg-breathe 2.6s ease-in-out .6s infinite alternate; }
.sg-btn[data-state="returning"] .sg-ghost { opacity: .2; transition: none; }
.sg-fill { fill: var(--sg-gold); opacity: 0; transform-box: fill-box; transform-origin: 50% 55%; }
.sg-sheen { mix-blend-mode: soft-light; }
:where(.dark) .sg-sheen { mix-blend-mode: normal; opacity: .7; }
.sg-spark { fill: var(--sg-gold); opacity: 0; transform-box: fill-box; transform-origin: center; }
.sg-twinkle { fill: var(--sg-gold); opacity: 0; transform-box: fill-box; transform-origin: center; }
.sg-nib { opacity: 0; pointer-events: none; }
.sg-nib-core { fill: var(--sg-gold); }
.sg-label { display: inline-flex; }
.sg-ch, .sg-d {
  --g: 0;
  --sg-lit: calc(max(var(--g), var(--sg-f)) * 85%);
  /* Each letter keeps its own layer, so a lift doesn't change how its text is rasterised at the
   * start and end of the animation (no shimmer as it takes off or lands). */
  will-change: transform;
  backface-visibility: hidden;
}
/* Type with a little light on it: brighter at the top of each letter, settling toward the baseline.
 * The gold the comet leaves mixes into both ends, so lit letters stay graded too. */
.sg-ch, .sg-strip > span {
  background-image: linear-gradient(180deg,
    color-mix(in oklab, var(--sg-t1), var(--sg-gold-ink) var(--sg-lit)) var(--sg-s1),
    color-mix(in oklab, var(--sg-t2), var(--sg-gold-ink) var(--sg-lit)) var(--sg-s2));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.sg-label { --sg-t1: var(--sg-text-top); --sg-t2: var(--sg-text-bot); --sg-s1: 15%; --sg-s2: 85%; }
.sg-ch { display: inline-block; padding: .16em 0; margin: -.16em 0; }
/* The count sits in a recessed window, like the wheels of a counter behind glass. */
.sg-count {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 28px;
  margin-left: 3px;
  padding: 0 11px;
  border-radius: 999px;
  background: linear-gradient(180deg, var(--sg-well-top), var(--sg-well-bot));
  box-shadow: inset 0 1px 2px var(--sg-well-shade), inset 0 0 0 1px color-mix(in oklab, var(--sg-well-shade), transparent 55%), 0 1px 0 var(--sg-hi);
  --sg-t1: var(--sg-num-top);
  --sg-t2: var(--sg-num-bot);
  --sg-s1: 32%;
  --sg-s2: 68%;
  font-family: var(--sg-num);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: -.01em;
  font-variant-numeric: tabular-nums;
  transition: --sg-t1 .5s, --sg-t2 .5s;
}
.sg-btn:hover .sg-count { --sg-t1: var(--sg-num-hot-top); --sg-t2: var(--sg-num-hot-bot); }
.sg-btn[data-state="starred"] .sg-count { --sg-t1: var(--sg-num-star-top); --sg-t2: var(--sg-num-star-bot); }
.sg-digits {
  display: inline-flex;
  height: 26px;
  line-height: 26px;
  overflow: hidden;
  -webkit-mask: linear-gradient(transparent, #000 32%, #000 68%, transparent);
  mask: linear-gradient(transparent, #000 32%, #000 68%, transparent);
}
.sg-d { display: inline-block; height: 26px; --sg-f: 0; }
.sg-sym { margin: 0 -.18em; }
.sg-strip { display: block; will-change: transform; }
.sg-strip > span { display: block; height: 26px; }
.sg-plus {
  position: absolute;
  left: 50%;
  top: -2px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--sg-gold-ink);
  pointer-events: none;
  opacity: 0;
}
@keyframes sg-breathe { from { opacity: .2; } to { opacity: .1; } }
@media (prefers-reduced-motion: reduce) {
  .sg-btn, .sg-line, .sg-ghost, .sg-wash, .sg-count { transition: none; }
  .sg-btn:hover { transform: none; }
  .sg-btn[data-state="away"] .sg-ghost { animation: none; }
}
`;
