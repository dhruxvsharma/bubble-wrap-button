import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { PikaIcon, type IconSvgElement } from "@pikaicons/react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowRightIcon,
  CheckTickCircleIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkSquareIcon,
  EyeOffIcon,
  GithubIcon,
  KeyboardWirelessIcon,
  LinkSlantIcon,
  LinkedinIcon,
  MoonIcon,
  PaintBrushIcon,
  PhoneIcon,
  RefreshIcon,
  SpeakerOnIcon,
  SunIcon,
  UserIcon,
  XComIcon,
} from "@pikaicons/core-free";
import { BubbleWrapButton, type WrapTone } from "@/components/bubble-wrap-button";
import { Notchbar, PanelCards, PanelFooter, PanelGrid, PanelHeader, PanelLink, PanelSplit, type NavItem } from "@/components/notchbar/notchbar";
import "@/components/notchbar/notchbar.css";
import { cn } from "@/lib/utils";

const REPO = "https://github.com/dhruxvsharma/bubble-wrap-button";
const REGISTRY = "https://raw.githubusercontent.com/dhruxvsharma/bubble-wrap-button/main/public/r/bubble-wrap-button.json";
const X = "https://x.com/dhruxvsharma";
const LINKEDIN = "https://www.linkedin.com/in/dhruxvsharma/";

/** Links that leave the page open in a new tab; anchors within it stay put. */
const away = (href: string) => (/^https?:/.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {});

/* ---------------------------------------------------------------- finishes */

type Finish = { tone: WrapTone; name: string; label: string; done: string; note: string; swatch: string; accent: string };

/** Each finish, the action it suits, and the colour the page borrows from it. */
const FINISHES: Finish[] = [
  { tone: "color", name: "Colour", label: "Ship it", done: "Shipped", note: "in blue glass", swatch: "oklch(0.56 0.19 262)", accent: "oklch(0.54 0.19 262)" },
  { tone: "crimson", name: "Crimson", label: "Delete", done: "Deleted", note: "for what can’t be undone", swatch: "oklch(0.54 0.2 26)", accent: "oklch(0.54 0.2 26)" },
  { tone: "amber", name: "Amber", label: "Publish", done: "Published", note: "for going live", swatch: "oklch(0.7 0.15 62)", accent: "oklch(0.64 0.15 62)" },
  { tone: "violet", name: "Violet", label: "Generate", done: "Generated", note: "for making something", swatch: "oklch(0.52 0.21 292)", accent: "oklch(0.55 0.21 292)" },
  { tone: "mono", name: "Mono", label: "Send", done: "Sent", note: "in black glass", swatch: "oklch(0.2 0.006 265)", accent: "var(--foreground)" },
  { tone: "pearl", name: "Pearl", label: "Save", done: "Saved", note: "in frosted white", swatch: "oklch(0.94 0.012 250)", accent: "oklch(0.6 0.05 254)" },
];

/* ------------------------------------------------------------------ hooks */

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const apply = (next: boolean) => {
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
  };
  /** The new theme spreads out in a circle from where you clicked. */
  const toggle = (e: MouseEvent) => {
    const next = !dark;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || still) return apply(next);
    const x = e.clientX;
    const y = e.clientY;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const t = document.startViewTransition(() => flushSync(() => apply(next)));
    t.ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 520, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    );
  };
  return [dark, toggle] as const;
}

function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return match;
}

function useStored<T extends string>(key: string, initial: T, allowed: readonly T[]) {
  const [value, setValue] = useState<T>(() => {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : initial;
  });
  const set = (v: T) => {
    setValue(v);
    localStorage.setItem(key, v);
  };
  return [value, set] as const;
}

function useCopy() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1600);
  };
  return [copied, copy] as const;
}

/** Marks everything with data-reveal as it comes into view, once, so it can rise out of a blur. */
function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-in", "");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );
    document.querySelectorAll("[data-reveal]:not([data-in])").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}

type WrapState = "wrapped" | "finishing" | "armed" | "fired" | "rewrapping";

/** The button's own state, read from its data-state as it changes. */
function useWrapState(ref: RefObject<HTMLButtonElement | null>, key: unknown) {
  const [state, setState] = useState<WrapState>("wrapped");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setState((el.dataset.state as WrapState) ?? "wrapped");
    read();
    const mo = new MutationObserver(read);
    mo.observe(el, { attributes: true, attributeFilter: ["data-state"] });
    return () => mo.disconnect();
  }, [ref, key]);
  return state;
}

/* ------------------------------------------------------------------ icons */

function Icon({ icon, size = 14, className }: { icon: IconSvgElement; size?: number; className?: string }) {
  return <PikaIcon icon={icon} size={size} strokeWidth={1.75} className={cn("shrink-0", className)} />;
}

/** An icon in a small square, the way facts are marked down the page. */
function IconBox({ icon, className }: { icon: IconSvgElement; className?: string }) {
  return (
    <span className={cn("surface grid size-8 shrink-0 place-items-center rounded-[9px] text-subtle transition-colors duration-200", className)}>
      <Icon icon={icon} size={14} />
    </span>
  );
}

/* ------------------------------------------------------------ bubble wrap */

/** A small seeded random, so the sheet is the same sheet on every visit. */
const noise = (n: number) => Math.abs(Math.sin(n * 12.9898 + 78.233) * 43758.5453) % 1;

const PITCH = 7.2;
const ROW = PITCH * 0.866;
const TILE_W = PITCH * 12;
const TILE_H = ROW * 8;

/** One tile of the sheet: staggered rows of domes, a few already popped. It repeats seamlessly. */
const TILE = (() => {
  const out: { x: number; y: number; popped: boolean }[] = [];
  let n = 0;
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 12; i++) {
      n++;
      const x = i * PITCH + (j % 2 ? PITCH / 2 : 0) + 3;
      const y = j * ROW + 3.5;
      const popped = noise(n) < 0.06;
      // A dome that runs off the tile's edge is drawn again on the far side, so the seam never shows.
      for (const dx of x + 3.4 > TILE_W ? [0, -TILE_W] : [0]) for (const dy of y + 3.4 > TILE_H ? [0, -TILE_H] : [0]) out.push({ x: x + dx, y: y + dy, popped });
    }
  }
  return out;
})();

/**
 * Everything the bubbles are drawn from, defined once for the whole page: the paper sheet as a
 * pattern, the clear dome it's made of, and the glossier dome that sits on a coloured button.
 */
function BubbleDefs() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <defs>
        <radialGradient id="bw-dome" cx="0.5" cy="0.5" r="0.5" fx="0.36" fy="0.32">
          <stop offset="0" style={{ stopColor: "var(--dome-hi)", stopOpacity: "var(--dome-hi-a)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--dome-hi)", stopOpacity: "var(--dome-mid-a)" }} />
          <stop offset="0.85" style={{ stopColor: "var(--dome-lo)", stopOpacity: "var(--dome-lo-a)" }} />
          <stop offset="1" style={{ stopColor: "var(--dome-rim)", stopOpacity: "var(--dome-rim-a)" }} />
        </radialGradient>
        <radialGradient id="bw-glass" cx="0.5" cy="0.5" r="0.5" fx="0.36" fy="0.32">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.3" />
          <stop offset="0.85" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.5" />
        </radialGradient>
        <pattern id="bw-sheet" width={TILE_W} height={TILE_H} patternUnits="userSpaceOnUse" patternTransform="scale(1.3)">
          {TILE.map((d, i) =>
            d.popped ? (
              <path
                key={i}
                d={`M${d.x - 1.7} ${d.y - 0.6}l1.1 0.9l0.9-1.3l1.2 1.1M${d.x - 1.2} ${d.y + 1.1}l1.6-0.5l1.3 0.6`}
                fill="none"
                style={{ stroke: "var(--dome-crease)" }}
                strokeWidth={0.45}
                strokeLinecap="round"
              />
            ) : (
              <g key={i}>
                <circle cx={d.x + 0.5} cy={d.y + 0.7} r={2.9} style={{ fill: "var(--dome-shadow)" }} />
                <circle cx={d.x} cy={d.y} r={2.85} fill="url(#bw-dome)" />
              </g>
            ),
          )}
        </pattern>
      </defs>
    </svg>
  );
}

/** A piece of the sheet, filling whatever it's put in. */
function Sheet({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg aria-hidden className={cn("pointer-events-none absolute inset-0 size-full", className)} style={style}>
      <rect width="100%" height="100%" fill="url(#bw-sheet)" />
    </svg>
  );
}

/* The page's mark, the favicon drawn live: a bubble with a face, glancing up at two little ones.
   As you pop the stage button the little ones go, the face blinks at each pop, and once it's
   unwrapped the eyes close in a smile. A fresh sheet brings it all back. */
const ICON_DOMES = [
  [32, 32],
  [41.5, 15.6],
  [51, 32],
  [41.5, 48.4],
  [22.5, 48.4],
  [13, 32],
] as const;

function AppIcon({ popped, className }: { popped: number; className?: string }) {
  const happy = popped >= ICON_DOMES.length;
  return (
    <svg aria-hidden viewBox="0 0 512 512" className={cn("block", className)}>
      <defs>
          <linearGradient id="ai-bg" x1="0.05" y1="0" x2="0.95" y2="1">
            <stop offset="0" stopColor="#8396ff"/>
            <stop offset="0.42" stopColor="#4f62f7"/>
            <stop offset="1" stopColor="#2b2ec2"/>
          </linearGradient>
          <radialGradient id="ai-sky" cx="0.16" cy="0.08" r="0.75">
            <stop offset="0" stopColor="#c3ceff" stopOpacity="0.75"/>
            <stop offset="1" stopColor="#c3ceff" stopOpacity="0"/>
          </radialGradient>
          <clipPath id="ai-tile"><rect width="512" height="512" rx="116"/></clipPath>
          <radialGradient id="ai-body" cx="0.56" cy="0.6" r="0.56">
            <stop offset="0" stopColor="#7d9cff"/>
            <stop offset="0.5" stopColor="#b9cbff"/>
            <stop offset="0.82" stopColor="#e9efff"/>
            <stop offset="1" stopColor="#ffffff"/>
          </radialGradient>
          <radialGradient id="ai-small" cx="0.56" cy="0.62" r="0.58">
            <stop offset="0" stopColor="#93acff"/>
            <stop offset="0.7" stopColor="#dfe7ff"/>
            <stop offset="1" stopColor="#ffffff"/>
          </radialGradient>
          <linearGradient id="ai-rim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.95"/>
            <stop offset="0.6" stopColor="#fff" stopOpacity="0.2"/>
            <stop offset="1" stopColor="#fff" stopOpacity="0.6"/>
          </linearGradient>
          <linearGradient id="ai-edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.3"/>
            <stop offset="0.12" stopColor="#fff" stopOpacity="0"/>
          </linearGradient>
          <pattern id="ai-sheet" width="44" height="38" patternUnits="userSpaceOnUse" patternTransform="translate(6 4)">
            <circle cx="11" cy="10" r="13" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="2"/>
            <circle cx="33" cy="29" r="13" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="2"/>
            <circle cx="6" cy="5" r="2.4" fill="#fff" fillOpacity="0.3"/>
            <circle cx="28" cy="24" r="2.4" fill="#fff" fillOpacity="0.3"/>
          </pattern>
          <radialGradient id="ai-fade" cx="0.1" cy="0.05" r="0.75">
            <stop offset="0" stopColor="#fff" stopOpacity="1"/>
            <stop offset="0.55" stopColor="#fff" stopOpacity="0.35"/>
            <stop offset="1" stopColor="#fff" stopOpacity="0"/>
          </radialGradient>
          <mask id="ai-fadeMask"><rect width="512" height="512" fill="url(#ai-fade)"/></mask>
          <radialGradient id="ai-eye" cx="0.4" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#3a4fd6"/>
            <stop offset="0.55" stopColor="#1a2386"/>
            <stop offset="1" stopColor="#0b0f4d"/>
          </radialGradient>
          <radialGradient id="ai-white" cx="0.42" cy="0.38" r="0.65">
            <stop offset="0" stopColor="#ffffff"/>
            <stop offset="0.8" stopColor="#f1f4ff"/>
            <stop offset="1" stopColor="#d6defc"/>
          </radialGradient>
          <filter id="ai-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter>
          <filter id="ai-blur18" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter>
        </defs>

        <g clipPath="url(#ai-tile)">
          <rect width="512" height="512" fill="url(#ai-bg)"/>
          <rect width="512" height="512" fill="url(#ai-sky)"/>

          <rect width="512" height="512" fill="url(#ai-sheet)" mask="url(#ai-fadeMask)"/>

          {/* ripples: the bubble's echo, stepping out toward the corner */}
          <circle cx="322" cy="344" r="292" fill="#fff" fillOpacity="0.07"/>
          <circle cx="322" cy="344" r="250" fill="#fff" fillOpacity="0.09"/>

          {/* a cast glow under the bubble */}
          <circle cx="300" cy="330" r="206" fill="#1c1f9e" fillOpacity="0.45" filter="url(#ai-blur18)"/>

          {/* the bubble */}
          <circle cx="322" cy="344" r="204" fill="url(#ai-body)"/>
          <circle cx="322" cy="344" r="202" fill="none" stroke="url(#ai-rim)" strokeWidth="4"/>
          {/* specular: a long arc of light up its shoulder */}
          <path d="M168 330 A156 156 0 0 1 262 202" fill="none" stroke="#fff" strokeWidth="26" strokeLinecap="round" filter="url(#ai-soft)" opacity="0.95"/>
          <path d="M178 312 A150 150 0 0 1 246 220" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round"/>
          {/* eyes, glancing up at the little one */}
          <g key={popped} className="ai-blink transition-opacity duration-300" style={{ opacity: happy ? 0 : 1 }}>
            <circle cx="253" cy="309" r="37" fill="#2d3fc9" fillOpacity="0.22" filter="url(#ai-soft)"/>
            <circle cx="250" cy="304" r="36" fill="url(#ai-white)"/>
            <circle cx="242" cy="295" r="25" fill="url(#ai-eye)"/>
            <path d="M236 279 c1 7 3 9 10 10 c-7 1 -9 3 -10 10 c-1 -7 -3 -9 -10 -10 c7 -1 9 -3 10 -10 z" fill="#fff"/>
            <circle cx="249" cy="302" r="3.4" fill="#fff" fillOpacity="0.8"/>
            <circle cx="347" cy="291" r="37" fill="#2d3fc9" fillOpacity="0.22" filter="url(#ai-soft)"/>
            <circle cx="344" cy="286" r="36" fill="url(#ai-white)"/>
            <circle cx="336" cy="277" r="25" fill="url(#ai-eye)"/>
            <path d="M330 261 c1 7 3 9 10 10 c-7 1 -9 3 -10 10 c-1 -7 -3 -9 -10 -10 c7 -1 9 -3 10 -10 z" fill="#fff"/>
            <circle cx="343" cy="284" r="3.4" fill="#fff" fillOpacity="0.8"/>
            <path d="M222 252 q16 -16 38 -12" fill="none" stroke="#3341c8" strokeOpacity="0.45" strokeWidth="7" strokeLinecap="round"/>
            <path d="M322 232 q18 -14 40 -6" fill="none" stroke="#3341c8" strokeOpacity="0.45" strokeWidth="7" strokeLinecap="round"/>
          </g>

          {/* unwrapped: eyes closed in a smile */}
          <g className="transition-opacity duration-300" style={{ opacity: happy ? 1 : 0 }} fill="none" stroke="#1a2386" strokeWidth="13" strokeLinecap="round">
            <path d="M218 306 q32 -38 64 0" />
            <path d="M312 288 q32 -38 64 0" />
          </g>

          {/* small bubbles on the sheet; they go first as you pop */}
          <g className="transition-[opacity,scale] duration-200 ease-out" style={{ transformBox: "fill-box", transformOrigin: "center", opacity: popped >= 1 ? 0 : 1, scale: popped >= 1 ? "0.4" : "1" }}>
          <circle cx="128" cy="136" r="46" fill="#1c1f9e" fillOpacity="0.35" filter="url(#ai-soft)" transform="translate(4 8)"/>
          <circle cx="128" cy="136" r="46" fill="url(#ai-small)"/>
          <path d="M100 130 A32 32 0 0 1 126 104" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round"/>
          </g>
          <g className="transition-[opacity,scale] duration-200 ease-out" style={{ transformBox: "fill-box", transformOrigin: "center", opacity: popped >= 2 ? 0 : 1, scale: popped >= 2 ? "0.4" : "1" }}>
          <circle cx="210" cy="72" r="19" fill="url(#ai-small)" fillOpacity="0.9"/>
          <path d="M199 70 A12 12 0 0 1 208 60" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>
          </g>

          {/* the tile's own lit edge */}
          <rect x="2" y="2" width="508" height="508" rx="114" fill="none" stroke="url(#ai-edge)" strokeWidth="4"/>
        </g>
    </svg>
  );
}

/** One popped bubble in the tally: a flat crease where a dome was. */
function Crease() {
  return (
    <svg aria-hidden viewBox="0 0 8 8" className="size-[9px] animate-[crease-in_360ms_cubic-bezier(0.16,1,0.3,1)] overflow-visible">
      <circle cx="4" cy="4" r="3.4" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="0.6" strokeDasharray="1.2 1.1" />
      <path d="M1.8 3.4l1.1.9.9-1.3 1.2 1.1M2.3 5.1l1.6-.5 1.3.6" fill="none" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Bubbles popped this visit, counted the way you would on a table: in fives. */
function Tally({ count }: { count: number }) {
  const shown = Math.min(count, 15);
  const groups = Array.from({ length: Math.ceil(shown / 5) }, (_, g) => Math.min(5, shown - g * 5));
  return (
    <span aria-hidden className="inline-flex items-center gap-2 text-subtle">
      {groups.map((n, g) => (
        <span key={g} className="inline-flex items-center gap-[2px]">
          {Array.from({ length: n }, (_, i) => (
            <Crease key={i} />
          ))}
        </span>
      ))}
    </span>
  );
}

/* --------------------------------------------------------------- tooltips */

/** After one tooltip closes, the next opens at once, so running along a row reads quickly. */
let warmUntil = 0;

/**
 * A small inverted label over (or under) what it describes. It waits a beat on hover, opens at
 * once for keyboard focus, and never shows on touch, where the thing itself should say enough.
 */
function Tip({ content, side = "top", children, className }: { content: ReactNode; side?: "top" | "bottom"; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [at, setAt] = useState<{ x: number; y: number; instant: boolean } | null>(null);
  const id = useId();

  const place = (instant: boolean) => {
    const r = ref.current!.getBoundingClientRect();
    setAt({ x: r.left + r.width / 2, y: side === "top" ? r.top - 8 : r.bottom + 8, instant });
  };
  const open = (delay: number) => {
    window.clearTimeout(timer.current);
    const warm = performance.now() < warmUntil;
    if (warm || delay === 0) return place(warm);
    timer.current = window.setTimeout(() => place(false), delay);
  };
  const close = () => {
    window.clearTimeout(timer.current);
    setAt((a) => {
      if (a) warmUntil = performance.now() + 500;
      return null;
    });
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  // A fixed bubble would drift on scroll, so it simply goes.
  useEffect(() => {
    if (!at) return;
    addEventListener("scroll", close, { passive: true, capture: true });
    return () => removeEventListener("scroll", close, { capture: true });
  }, [at]);
  // Keep it on screen.
  useLayoutEffect(() => {
    const b = bubble.current;
    if (!b || !at) return;
    const half = b.offsetWidth / 2;
    b.style.left = `${Math.min(innerWidth - 8 - half, Math.max(8 + half, at.x))}px`;
  }, [at, content]);

  return (
    <span
      ref={ref}
      aria-describedby={at ? id : undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && open(450)}
      onPointerLeave={close}
      onPointerDown={close}
      onFocus={(e) => e.target.matches(":focus-visible") && open(0)}
      onBlur={close}
      className={cn("inline-flex", className)}
    >
      {children}
      {at
        ? createPortal(
            <span
              ref={bubble}
              id={id}
              role="tooltip"
              data-instant={at.instant || undefined}
              className={cn(
                "tip pointer-events-none fixed z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-[7px] bg-foreground px-2 py-[5px] text-[12px] leading-[14px] font-medium whitespace-nowrap text-background shadow-[0_6px_16px_-6px_rgb(0_0_0/0.35)]",
                side === "top" ? "-translate-y-full [--tip-from:3px]" : "[--tip-from:-3px]",
              )}
              style={{ left: at.x, top: at.y }}
            >
              {content}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}

/* ------------------------------------------------------------------ frame */

/** A full-width row: hairline below, the column's rails on either side. */
function Row({ children, className, inner, label }: { children?: ReactNode; className?: string; inner?: string; label?: string }) {
  return (
    <div aria-label={label} role={label ? "region" : undefined} className={cn("border-b border-line", className)}>
      <div className={cn("mx-auto max-w-[768px] border-x border-line", inner)}>{children}</div>
    </div>
  );
}

/** The band between sections: a strip of bubble wrap laid across the page. */
function Band() {
  return (
    <div aria-hidden className="relative h-10 overflow-hidden border-b border-line bg-well shadow-[inset_0_1px_2px_rgb(0_0_0/0.04)] dark:shadow-[inset_0_1px_2px_rgb(0_0_0/0.3)]">
      <Sheet style={{ maskImage: "linear-gradient(180deg, rgb(0 0 0 / 0.75), #000 40%, #000 60%, rgb(0 0 0 / 0.75))" }} />
    </div>
  );
}

function Section({ id, title, note, aside, children }: { id: string; title: string; note?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <Row inner="flex h-14 items-center justify-between gap-4 px-5 sm:px-8">
        <div data-reveal className="group flex min-w-0 items-baseline gap-2.5">
          <h2 id={`${id}-title`} className="text-[15px] font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          {note ? <span className="truncate font-mono text-[11.5px] text-subtle max-sm:hidden">{note}</span> : null}
          <Tip content="Link to this section" className="self-center">
            <a
              href={`#${id}`}
              aria-label={`Link to ${title}`}
              className="grid size-6 place-items-center rounded-md text-faint opacity-0 transition-[opacity,color,background-color] duration-200 group-hover:opacity-100 hover:bg-well hover:text-foreground focus-visible:opacity-100"
            >
              <Icon icon={LinkSlantIcon} size={13} />
            </a>
          </Tip>
        </div>
        {aside}
      </Row>
      <div data-reveal style={{ "--d": "90ms" } as CSSProperties}>
        {children}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ parts */

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, copy] = useCopy();
  return (
    <Tip content={copied ? "Copied" : label}>
      <button
        type="button"
        onClick={() => copy(text)}
        aria-label={copied ? "Copied" : label}
        className="grid size-7 shrink-0 place-items-center rounded-md text-subtle transition-[color,background-color,scale] duration-150 hover:bg-[color-mix(in_oklab,var(--foreground)_7%,transparent)] hover:text-foreground active:scale-90"
      >
        <span key={String(copied)} className="grid animate-[swap-in_220ms_cubic-bezier(0.16,1,0.3,1)]">
          <Icon icon={copied ? CheckTickCircleIcon : CopyIcon} size={14} className={copied ? "text-accent" : ""} />
        </span>
      </button>
    </Tip>
  );
}

function Command({ text }: { text: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-line bg-field py-1 pr-1 pl-3 transition-colors duration-200 hover:border-[color-mix(in_oklab,var(--foreground)_18%,transparent)]">
      <code className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted">
        <span className="text-faint select-none">$ </span>
        {text}
      </code>
      <CopyButton text={text} label="Copy command" />
    </div>
  );
}

function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    // Equal columns, so the thumb slides by its own width from one choice to the next.
    <div role="radiogroup" aria-label={label} className="seg-track relative inline-grid shrink-0 auto-cols-fr grid-flow-col rounded-full p-[3px]">
      <span aria-hidden className="seg-thumb absolute inset-y-[3px] left-[3px] rounded-full" style={{ width: `calc((100% - 6px) / ${options.length})`, translate: `${at * 100}% 0` }} />
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "relative h-6 rounded-full px-2.5 text-[12px] font-medium whitespace-nowrap tabular-nums transition-colors duration-200",
            o.value === value ? "text-foreground" : "text-subtle hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A switch as a pill with a small light in it. */
function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="toggle">
      <span aria-hidden className="toggle-led" />
      {children}
    </button>
  );
}

/** A finish, as a bead of its own glass. */
function OrbButton({ finish, on, onClick, size = 18 }: { finish: Finish; on: boolean; onClick: () => void; size?: number }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={`${finish.name}, ${finish.note}`}
      onClick={onClick}
      className="orb-btn"
      style={{ width: size + 12, height: size + 12 }}
    >
      <span aria-hidden className="orb-ring" />
      <span aria-hidden className="orb block" style={{ "--c": finish.swatch, width: size, height: size } as CSSProperties} />
    </button>
  );
}

/** A note written in the margin, with an arrow drawn to what it means. */
function Note({ children, arrow, className, style }: { children: ReactNode; arrow: string; className?: string; style?: CSSProperties }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute z-10 hidden text-subtle md:block", className)} style={style}>
      <p className="font-hand text-[18px] leading-[17px] font-medium whitespace-pre">{children}</p>
      <svg viewBox="0 0 60 40" className="mt-1 h-10 w-[60px] overflow-visible" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
        <path d={arrow} />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------- hero */

/** What the button on the stage is doing, with "popping" for a sheet that's been started on. */
type Status = "wrapped" | "popping" | "finishing" | "armed" | "fired" | "rewrapping";

const NEEDED = 3;
const words = ["none", "one", "two", "three"];

function lineFor(status: Status, left: number, finish: Finish) {
  switch (status) {
    case "wrapped":
      return `Wrapped. Pop ${words[NEEDED]} to open`;
    case "popping":
      return `Pop. ${left === 1 ? "One more" : `${words[left] ?? left} more`} to go`;
    case "finishing":
      return "The rest go on their own";
    case "armed":
      return "Unwrapped. Press to confirm";
    case "fired":
      return `${finish.done}. A fresh sheet is coming`;
    case "rewrapping":
      return "Rewrapping";
  }
}

/**
 * The board from the film: cool white paper in a pool of light, greying off to the edges, with a
 * breath of grain. By night the paper is dark and the pool is a dim lamp.
 */
function Board() {
  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse 44% 50% at 50% 44%, var(--pool), transparent 78%), radial-gradient(ellipse 125% 100% at 50% 44%, transparent 46%, var(--edge) 100%)",
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 mix-blend-multiply dark:mix-blend-screen"
        style={{
          opacity: "var(--grain)",
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.2 0 0 0 0 0.22 0 0 0 0 0.26 0 0 0 1 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
          backgroundSize: "160px",
        }}
      />
    </>
  );
}

/** Rules along all four edges of the button, run out across the board and fading before the frame. */
function Rules() {
  const dash = (deg: number) => `repeating-linear-gradient(${deg}deg, var(--rule) 0 3px, transparent 3px 6px)`;
  const fadeX = "linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent)";
  const fadeY = "linear-gradient(180deg, transparent, #000 26%, #000 74%, transparent)";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {["-0.5px", "calc(100% - 0.5px)"].map((top) => (
        <span key={top} className="absolute -inset-x-[256px] h-px" style={{ top, backgroundImage: dash(90), maskImage: fadeX }} />
      ))}
      {["left", "right"].map((at) => (
        <span key={at} className="absolute -inset-y-[200px] w-px" style={{ [at]: -0.5, backgroundImage: dash(180), maskImage: fadeY }} />
      ))}
      {/* Registration marks, on the corners themselves, where the rules cross. */}
      {[
        ["0%", "0%"],
        ["100%", "0%"],
        ["0%", "100%"],
        ["100%", "100%"],
      ].map(([x, y]) => (
        <svg key={x + y} width={13} height={13} className="absolute -translate-1/2 overflow-visible text-foreground" style={{ left: x, top: y }}>
          <path d="M6.5 0V13M0 6.5H13" stroke="currentColor" strokeOpacity={0.5} strokeWidth={0.6} />
          <circle cx={6.5} cy={6.5} r={2.6} fill="none" stroke="currentColor" strokeOpacity={0.38} strokeWidth={0.5} />
        </svg>
      ))}
    </div>
  );
}

/**
 * Bubble wrap as hatching: a patch of it tucked into two opposite waste corners of the dieline,
 * squared off on the rules and melting away from the corner. It unfurls when the page opens.
 */
function Hatch({ corner }: { corner: "tl" | "br" }) {
  const tl = corner === "tl";
  const mask = `radial-gradient(circle var(--reach) at ${tl ? "100% 100%" : "0 0"}, #000 18%, rgb(0 0 0 / 0.45) 52%, transparent 100%)`;
  return (
    <div
      aria-hidden
      className="hatch pointer-events-none absolute h-[104px] w-[170px]"
      style={{
        ...(tl ? { right: "calc(100% + 1px)", bottom: "calc(100% + 1px)" } : { left: "calc(100% + 1px)", top: "calc(100% + 1px)" }),
        maskImage: mask,
        WebkitMaskImage: mask,
      }}
    >
      <Sheet style={tl ? { scale: "-1 -1" } : undefined} />
    </div>
  );
}

function Stage({
  finish,
  onFinish,
  status,
  left,
  buttonRef,
  sheet,
  onPop,
  onArm,
}: {
  finish: Finish;
  onFinish: (f: Finish) => void;
  status: Status;
  left: number;
  buttonRef: RefObject<HTMLButtonElement | null>;
  sheet: number;
  onPop: (left: number) => void;
  onArm: () => void;
}) {
  const line = lineFor(status, left, finish).toLowerCase();
  return (
    <Row label="Bubble Wrap Button, live" inner="relative grid h-[420px] place-items-center overflow-hidden pt-14 sm:h-[480px]">
      <Board />

      <Note className="top-[96px] left-9 -rotate-[5deg]" arrow="M6 2 C 10 22, 26 32, 52 34 M44 29 L52 34 L45 39">
        {"pop a few.\nthe rest go on their own"}
      </Note>
      <Note className="right-9 bottom-7 rotate-[4deg] flex-col-reverse items-end text-right md:flex" arrow="M54 36 C 46 18, 30 8, 8 6 M15 1 L8 6 L15 11">
        {"or Tab to it\nand press Enter"}
      </Note>

      <div className="relative -mt-6 h-12 w-64">
        <Rules />
        <Hatch corner="tl" />
        <Hatch corner="br" />
        {/* Its contact shadow keeps it on the paper. */}
        <span aria-hidden className="absolute inset-x-[9%] -bottom-[2px] h-[10px] rounded-full blur-[5px]" style={{ background: "var(--contact)" }} />
        <BubbleWrapButton key={`${finish.tone}-${sheet}`} ref={buttonRef} tone={finish.tone} sound confirmedLabel={finish.done} onPop={onPop} onArm={onArm} className="w-64">
          {finish.label}
        </BubbleWrapButton>

        {/* The small print under it: the story so far, then the finishes to try. */}
        <div className="absolute inset-x-[-80px] top-[calc(100%+22px)] flex flex-col items-center gap-3.5">
          <p aria-hidden className="flex h-[18px] items-start overflow-hidden font-mono text-[11px] leading-[18px] tracking-[0.02em] whitespace-nowrap text-subtle">
            <span key={line} className="rise">
              {line}
            </span>
          </p>
          <div role="radiogroup" aria-label="Finish" className="surface flex items-center gap-0.5 rounded-full p-1">
            {FINISHES.map((f) => (
              <Tip key={f.tone} content={`${f.name}, ${f.note}`}>
                <OrbButton finish={f} on={f.tone === finish.tone} onClick={() => onFinish(f)} size={16} />
              </Tip>
            ))}
          </div>
        </div>
      </div>
    </Row>
  );
}

/** The install line as a small pill. Copies the shadcn command. */
function InstallChip() {
  const [copied, copy] = useCopy();
  return (
    <button
      type="button"
      onClick={() => copy(`npx shadcn@latest add ${REGISTRY}`)}
      className="group surface surface-link flex h-10 items-center gap-3 rounded-full pr-1.5 pl-4 font-mono text-[12px] text-muted transition-[box-shadow,color,scale] duration-200 hover:text-foreground active:scale-[0.98]"
    >
      <span>
        <span className="text-faint">$ </span>npx shadcn add bubble-wrap-button
      </span>
      <span className="grid h-7 min-w-7 place-items-center rounded-full bg-well px-2 font-sans text-[11.5px] font-medium">
        <span key={String(copied)} className="flex items-center gap-1 animate-[swap-in_220ms_cubic-bezier(0.22,1,0.36,1)]">
          <Icon icon={copied ? CheckTickCircleIcon : CopyIcon} size={13} className={copied ? "text-accent" : "text-subtle transition-colors group-hover:text-foreground"} />
          {copied ? <span className="text-foreground">Copied</span> : null}
        </span>
      </span>
      <span className="sr-only">{copied ? "Copied" : "Copy the install command"}</span>
    </button>
  );
}

/** A quiet link. Its arrow nudges the way it takes you. */
function Pill({ href, icon, out, children }: { href: string; icon: IconSvgElement; out?: boolean; children: ReactNode }) {
  return (
    <a
      href={href}
      {...away(href)}
      className="group inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-muted transition-[color,background-color] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] hover:text-foreground"
    >
      {children}
      <Icon icon={icon} size={13} className={cn("text-subtle transition-[translate,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-foreground", out ? "group-hover:translate-x-[1.5px] group-hover:-translate-y-[1.5px]" : "group-hover:translate-y-[1.5px]")} />
    </a>
  );
}

/** Where the button's been featured. Opens the feature. */
const FEATURE = "https://vibrant.design/feed/azw03x8-glowing-confirm-button";

function Featured() {
  return (
    <a
      href={FEATURE}
      {...away(FEATURE)}
      className="group surface surface-link inline-flex h-8 items-center gap-2 rounded-full pr-3 pl-1 text-[12.5px] font-medium text-muted transition-[box-shadow,color] duration-200 hover:text-foreground"
    >
      <span className="rounded-full bg-[linear-gradient(180deg,color-mix(in_oklab,var(--accent)_16%,transparent),color-mix(in_oklab,var(--accent)_9%,transparent))] px-2 py-[3px] text-[11px] leading-none font-semibold text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_16%,transparent)]">
        Featured
      </span>
      on Vibrant Design
      <Icon icon={ArrowRightIcon} size={12} className="text-subtle transition-[translate,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:text-foreground" />
    </a>
  );
}

/** The one filled call to action: down to the playground. */
function TryIt() {
  return (
    <a
      href="#playground"
      className="group relative inline-flex h-10 items-center gap-2.5 overflow-hidden rounded-full bg-[linear-gradient(180deg,color-mix(in_oklab,var(--foreground)_82%,var(--background)),var(--foreground))] pr-1.5 pl-4 text-[13.5px] font-medium text-background shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-1px_0_rgb(0_0_0/0.2),0_1px_2px_rgb(0_0_0/0.16),0_8px_20px_-10px_rgb(0_0_0/0.5)] transition-[box-shadow,scale] duration-200 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.2),inset_0_-1px_0_rgb(0_0_0/0.2),0_1px_2px_rgb(0_0_0/0.18),0_12px_26px_-10px_rgb(0_0_0/0.55)] active:scale-[0.97]"
    >
      Try it in the playground
      <span className="grid size-7 place-items-center rounded-full bg-[color-mix(in_oklab,var(--background)_14%,transparent)] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]">
        <Icon icon={ArrowDownIcon} size={13} className="transition-[translate] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-[1.5px]" />
      </span>
    </a>
  );
}

/** The name, what it is in a sentence, the way in, and the numbers that matter. */
function Intro({ status, left, finish, mine }: { status: Status; left: number; finish: Finish; mine: number }) {
  const live = status === "armed";
  const busy = status === "popping" || status === "finishing";
  const stats: { label: string; value: ReactNode; note: ReactNode; live?: boolean }[] = [
    { label: "Pops to unlock", value: "3", note: "then the rest burst on their own" },
    { label: "Rewraps in", value: "1.6 s", note: "after every press" },
    { label: "Finishes", value: "6", note: "blue glass to pearl" },
    {
      label: "Popped by you",
      live: true,
      value: (
        <span className="flex items-center gap-3">
          <span key={mine} className="tabular-nums [animation:swap-in_320ms_cubic-bezier(0.22,1,0.36,1)]">
            {mine}
          </span>
          {mine > 0 ? (
            <Tip content={mine > 15 ? `${mine} popped; the tally keeps fifteen` : `${mine} ${mine === 1 ? "bubble" : "bubbles"}, counted in fives`}>
              <Tally count={mine} />
            </Tip>
          ) : null}
        </span>
      ),
      note: mine === 0 ? "go on, pop one up there" : "this visit, and counting",
    },
  ];
  const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
  return (
    <>
      <Row inner="px-5 pt-10 pb-11 sm:px-10 sm:pt-14 sm:pb-14">
        <div data-reveal style={d(60)} className="flex flex-wrap items-center justify-between gap-3">
          <Featured />
          <p aria-live="polite" className="flex h-8 items-center gap-2 rounded-full pr-3 pl-2.5 text-[12.5px] font-medium text-subtle">
            <span
              className={cn(
                "size-[7px] rounded-full transition-colors duration-300",
                live ? "animate-[pulse-accent_1.4s_ease-in-out_infinite] bg-accent" : busy ? "bg-accent" : status === "fired" ? "bg-foreground" : "bg-faint",
              )}
            />
            <span className="flex h-[18px] items-start overflow-hidden">
              <span key={status + left} className="rise">
                {lineFor(status, left, finish)}
              </span>
            </span>
          </p>
        </div>
        <h1 data-reveal style={d(140)} className="mt-8 text-[42px] leading-[0.95] font-semibold tracking-[-0.052em] text-balance sm:text-[60px]">
          Bubble Wrap Button
        </h1>
        <p data-reveal style={d(220)} className="mt-5 max-w-[540px] text-[16px] leading-[26px] text-pretty text-muted">
          A confirm button that comes wrapped. Pop three bubbles and the rest burst in a wave, the wrap comes off, and only then will it press.{" "}
          <span className="text-foreground">Satisfying on purpose, and very hard to hit by accident.</span>
        </p>
        <div data-reveal style={d(300)} className="mt-8 flex flex-wrap items-center gap-2">
          <TryIt />
          <InstallChip />
          <Pill href={REPO} icon={ArrowRightIcon} out>
            Source
          </Pill>
        </div>
        <p data-reveal style={d(380)} className="mt-9 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-subtle">
          {["React 19", "Tailwind CSS 4", "Motion", "shadcn registry", "MIT"].map((t, i) => (
            <span key={t} className="flex items-center gap-2.5">
              {i > 0 ? <span aria-hidden className="size-[3px] rounded-full bg-faint" /> : null}
              {t}
            </span>
          ))}
        </p>
      </Row>
      <Row label="At a glance" inner="grid grid-cols-2 sm:grid-cols-4 [&>*]:border-line max-sm:[&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(2)]:border-r">
        {stats.map((s, i) => (
          <div key={s.label} data-reveal style={d(440 + i * 60)} className="relative px-5 py-6 sm:px-7">
            <p className={cn("font-mono text-[10.5px] tracking-[0.06em] uppercase transition-colors duration-300", s.live && busy ? "text-accent" : "text-subtle")}>{s.label}</p>
            <div className="mt-3 flex h-8 items-center text-[28px] leading-none font-semibold tracking-[-0.04em]">{s.value}</div>
            <p className="mt-2 text-[12.5px] leading-[18px] text-subtle">{s.note}</p>
          </div>
        ))}
      </Row>
    </>
  );
}

/* ------------------------------------------------------------------ install */

const MANAGERS = ["pnpm", "npm", "yarn", "bun"] as const;
type Manager = (typeof MANAGERS)[number];
const RUN: Record<Manager, string> = { pnpm: "pnpm dlx", npm: "npx", yarn: "yarn dlx", bun: "bunx --bun" };
const ADD: Record<Manager, string> = { pnpm: "pnpm add", npm: "npm install", yarn: "yarn add", bun: "bun add" };
const SOURCE_FILES = ["bubble-wrap-button.tsx", "bubble-wrap-sound.ts", "bubble-wrap-sound-pops.ts"];

function Install() {
  const [route, setRoute] = useStored<"cli" | "manual">("install-route", "cli", ["cli", "manual"]);
  const [pm, setPm] = useStored<Manager>("package-manager", "pnpm", MANAGERS);
  return (
    <Section
      id="install"
      title="Install"
      note="one command, or three files"
      aside={
        <Segmented
          label="How to install"
          value={route}
          onChange={setRoute}
          options={[
            { value: "cli", label: "CLI" },
            { value: "manual", label: "Manual" },
          ]}
        />
      }
    >
      <Row inner="px-5 pt-4 pb-7 sm:px-8">
        <div className="mb-3 flex items-center gap-1 border-b border-line" role="radiogroup" aria-label="Package manager">
          {MANAGERS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={pm === m}
              onClick={() => setPm(m)}
              className={cn("group relative h-8 px-2 font-mono text-[12px] transition-colors", pm === m ? "text-foreground" : "text-subtle hover:text-foreground")}
            >
              {m}
              <span
                className={cn(
                  "absolute inset-x-1.5 -bottom-px h-px bg-foreground transition-[opacity,scale] duration-200",
                  pm === m ? "opacity-100" : "scale-x-50 opacity-0 group-hover:scale-x-100 group-hover:opacity-25",
                )}
              />
            </button>
          ))}
        </div>
        {route === "cli" ? (
          <div className="grid grid-cols-1 gap-2.5">
            <Command text={`${RUN[pm]} shadcn@latest add ${REGISTRY}`} />
            <p className="text-[13px] text-subtle">Adds the button and its sound to your project, and installs what they need.</p>
          </div>
        ) : (
          <ol className="grid grid-cols-1 gap-3.5">
            <li className="grid grid-cols-[22px_minmax(0,1fr)] gap-y-2">
              <span className="font-mono text-[12px] leading-[22px] text-subtle">1</span>
              <span>Add its dependencies</span>
              <span />
              <Command text={`${ADD[pm]} motion clsx tailwind-merge`} />
            </li>
            <li className="grid grid-cols-[22px_minmax(0,1fr)] gap-y-1.5">
              <span className="font-mono text-[12px] leading-[22px] text-subtle">2</span>
              <span>
                Copy the three files into <span className="font-mono text-[12.5px] text-muted">components/</span>
              </span>
              <span />
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {SOURCE_FILES.map((file) => (
                  <a
                    key={file}
                    href={`${REPO}/blob/main/src/components/${file}`}
                    {...away(REPO)}
                    className="group inline-flex items-center gap-1 font-mono text-[12.5px] underline decoration-line underline-offset-4 transition-[text-decoration-color] hover:decoration-current"
                  >
                    {file}
                    <Icon icon={ExternalLinkSquareIcon} size={12} className="text-subtle transition-[translate,color] duration-300 group-hover:translate-x-px group-hover:-translate-y-px group-hover:text-foreground" />
                  </a>
                ))}
              </span>
            </li>
            <li className="grid grid-cols-[22px_minmax(0,1fr)]">
              <span className="font-mono text-[12px] leading-[22px] text-subtle">3</span>
              <span>
                Keep shadcn's <span className="font-mono text-[12.5px] text-muted">cn</span> helper in <span className="font-mono text-[12.5px] text-muted">lib/utils</span>
              </span>
            </li>
          </ol>
        )}
      </Row>
    </Section>
  );
}

/* -------------------------------------------------------------- playground */

const WIDTHS = [
  { value: 256, label: "256", className: "" },
  { value: 320, label: "320", className: "w-80" },
  { value: 384, label: "384", className: "w-96" },
] as const;
type Width = (typeof WIDTHS)[number]["value"];
type Surface = "bubbles" | "grid" | "plain";
type Logged = { id: number; name: "onPop" | "onArm" | "onClick"; detail?: string; at: number };
const PRESETS = ["Ship it", "Delete repo", "Publish", "Send", "Generate"];
const SIZES = [12, 14, 18, 22] as const;
const RESETS = [
  { value: 1600, label: "1.6s" },
  { value: 4000, label: "4s" },
  { value: 0, label: "Off" },
];
const DEFAULTS = {
  label: "Ship it",
  tone: "color" as WrapTone,
  pops: 3,
  size: 14,
  width: 256 as Width,
  reset: 1600,
  sound: true,
  disabled: false,
  surface: "bubbles" as Surface,
  toast: true,
  log: true,
};

/** Every surface fades out softly toward the bench's edges, so the button sits in a clearing. */
const FEATHER = "radial-gradient(ellipse 62% 70% at 50% 46%, #000 18%, rgb(0 0 0 / 0.55) 52%, transparent 88%)";

/** The bench's surface: a lattice of bubbles, a mat ruled every 8px, or nothing at all. */
function Surface({ kind }: { kind: Surface }) {
  return (
    <>
      <div
        aria-hidden
        className={cn("lattice absolute inset-0 transition-opacity duration-500", kind === "bubbles" ? "opacity-100" : "opacity-0")}
        style={{ maskImage: FEATHER, WebkitMaskImage: FEATHER }}
      />
      <div
        aria-hidden
        className={cn("absolute inset-0 transition-opacity duration-500", kind === "grid" ? "opacity-100" : "opacity-0")}
        style={{
          backgroundImage: "linear-gradient(var(--mat-rule) 1px, transparent 1px), linear-gradient(90deg, var(--mat-rule) 1px, transparent 1px)",
          backgroundSize: "8px 8px",
          backgroundPosition: "center",
          maskImage: FEATHER,
          WebkitMaskImage: FEATHER,
        }}
      />
      {/* A pool of light where the button sits, as on the stage. */}
      <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse 34% 30% at 50% 46%, var(--pool), transparent 80%)" }} />
    </>
  );
}

function Measure({ width }: { width: number }) {
  const ticks = Math.floor(width / 8);
  return (
    <div aria-hidden className="mt-5 text-faint transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ width }}>
      <svg width="100%" height={6} className="block overflow-visible">
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <line key={i} x1={i * 8 + 0.5} x2={i * 8 + 0.5} y1={0} y2={i % 4 === 0 ? 6 : 3} stroke="currentColor" strokeOpacity={i % 4 === 0 ? 1 : 0.6} />
        ))}
      </svg>
      <span className="mt-1.5 block text-center font-mono text-[10px] text-subtle tabular-nums">{width}px</span>
    </div>
  );
}

/** One line of the control panel: its name in a column on the left, the control beside it. */
function Prop({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-[54px] min-w-0 items-center gap-3 px-4 py-2.5 sm:px-5", className)}>
      <label htmlFor={htmlFor} className="w-[88px] shrink-0 text-[12.5px] font-medium text-subtle">
        {label}
      </label>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
    </div>
  );
}

/**
 * How many bubbles you pop before the rest go: ten domes in a row, the ones you'll have to pop
 * lit up. Drag along them, tap one, or use the arrow keys.
 */
function PopsSlider({ value, onChange, max = 10 }: { value: number; onChange: (v: number) => void; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  const at = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.min(max, Math.max(1, Math.ceil(((x - r.left) / r.width) * max)));
  };
  const keys: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  return (
    <div className="flex items-center gap-3">
      <div
        ref={ref}
        id="pg-pops"
        role="slider"
        tabIndex={0}
        aria-label="Pops to open"
        aria-valuemin={1}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} ${value === 1 ? "pop" : "pops"}`}
        onPointerDown={(e) => {
          held.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          onChange(at(e.clientX));
        }}
        onPointerMove={(e) => held.current && onChange(at(e.clientX))}
        onPointerUp={() => (held.current = false)}
        onPointerCancel={() => (held.current = false)}
        onKeyDown={(e) => {
          const step = keys[e.key];
          const to = step ? value + step : e.key === "Home" ? 1 : e.key === "End" ? max : null;
          if (to === null) return;
          e.preventDefault();
          onChange(Math.min(max, Math.max(1, to)));
        }}
        className="pops flex cursor-pointer touch-none items-center gap-[4px] rounded-full py-1.5 select-none"
      >
        {Array.from({ length: max }, (_, i) => (
          <span key={i} aria-hidden data-on={i < value || undefined} className="pops-dome" style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <span className="w-5 font-mono text-[12px] text-muted tabular-nums">
        <span key={value} className="inline-block animate-[swap-in_200ms_cubic-bezier(0.22,1,0.36,1)]">
          {value}
        </span>
      </span>
    </div>
  );
}

function Playground() {
  const [label, setLabel] = useState(DEFAULTS.label);
  const [tone, setTone] = useState<WrapTone>(DEFAULTS.tone);
  const [pops, setPops] = useState(DEFAULTS.pops);
  const [size, setSize] = useState(DEFAULTS.size);
  const [width, setWidth] = useState<Width>(DEFAULTS.width);
  const [reset, setReset] = useState(DEFAULTS.reset);
  const [sound, setSound] = useState(DEFAULTS.sound);
  const [disabled, setDisabled] = useState(DEFAULTS.disabled);
  const [surface, setSurface] = useState<Surface>(DEFAULTS.surface);
  const [toastOn, setToastOn] = useState(DEFAULTS.toast);
  const [logOn, setLogOn] = useState(DEFAULTS.log);
  const [log, setLog] = useState<Logged[]>([]);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [spin, setSpin] = useState(0);
  const [stuck, setStuck] = useState(false);
  const start = useRef(performance.now());
  const next = useRef(0);
  const pin = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const wide = useMedia("(min-width: 480px)");
  useEffect(() => {
    if (!wide && width === 384) setWidth(320);
  }, [wide, width]);
  // The bench stays pinned at the top while you work through the controls under it.
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const el = pin.current!;
      const box = el.parentElement!.getBoundingClientRect();
      // Pinned: the bench's spot has gone above the top, and the controls under it are still showing.
      setStuck(el.getBoundingClientRect().top < 0 && box.bottom > el.nextElementSibling!.clientHeight + 1);
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      cancelAnimationFrame(frame);
    };
  }, []);

  const text = label.trim() || "Confirm";
  const note = (name: Logged["name"], detail?: string) =>
    setLog((l) => [{ id: next.current++, name, detail, at: (performance.now() - start.current) / 1000 }, ...l].slice(0, 4));
  const fired = () => {
    note("onClick");
    if (!toastOn) return;
    setToast({ id: next.current++, text });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };
  const changed =
    label !== DEFAULTS.label ||
    tone !== DEFAULTS.tone ||
    pops !== DEFAULTS.pops ||
    size !== DEFAULTS.size ||
    width !== DEFAULTS.width ||
    reset !== DEFAULTS.reset ||
    sound !== DEFAULTS.sound ||
    disabled !== DEFAULTS.disabled ||
    surface !== DEFAULTS.surface ||
    toastOn !== DEFAULTS.toast ||
    logOn !== DEFAULTS.log ||
    log.length > 0;
  const resetAll = () => {
    setLabel(DEFAULTS.label);
    setTone(DEFAULTS.tone);
    setPops(DEFAULTS.pops);
    setSize(DEFAULTS.size);
    setWidth(DEFAULTS.width);
    setReset(DEFAULTS.reset);
    setSound(DEFAULTS.sound);
    setDisabled(DEFAULTS.disabled);
    setSurface(DEFAULTS.surface);
    setToastOn(DEFAULTS.toast);
    setLogOn(DEFAULTS.log);
    setLog([]);
    setToast(null);
    // Always a fresh sheet, even when nothing else changed: the way back from "Off".
    setSpin((s) => s + 1);
  };

  const widthClass = WIDTHS.find((w) => w.value === width)!.className;
  const done = FINISHES.find((f) => f.label === text)?.done;
  const finish = FINISHES.find((f) => f.tone === tone)!;
  const props: [string, string][] = [];
  if (tone !== "color") props.push(["tone", `"${tone}"`]);
  if (pops !== 3) props.push(["popsToArm", `{${pops}}`]);
  if (size !== 14) props.push(["bubbleSize", `{${size}}`]);
  if (reset !== 1600) props.push(["resetAfter", `{${reset}}`]);
  if (done) props.push(["confirmedLabel", `"${done}"`]);
  if (sound) props.push(["sound", ""]);
  if (disabled) props.push(["disabled", ""]);
  if (widthClass) props.push(["className", `"${widthClass}"`]);
  if (logOn) {
    props.push(["onPop", "{(left) => console.log(left)}"]);
    props.push(["onArm", `{() => console.log("armed")}`]);
  }
  props.push(["onClick", toastOn ? `{() => toast("${text.replace(/"/g, "'")}")}` : "{() => run()}"]);
  const code = `<BubbleWrapButton\n${props.map(([k, v]) => `  ${k}${v ? `=${v}` : ""}`).join("\n")}\n>\n  ${text}\n</BubbleWrapButton>`;

  return (
    <Section
      id="playground"
      title="Playground"
      note="change anything, watch it live"
      aside={
        <button
          type="button"
          onClick={resetAll}
          className="chip group"
          aria-label={changed ? "Reset every control, on a fresh sheet" : "Lay a fresh sheet"}
        >
          <span className="grid transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]" style={{ transform: `rotate(${spin * -360}deg)` }}>
            <Icon icon={RefreshIcon} size={13} />
          </span>
          {changed ? "Reset" : "Fresh sheet"}
          {changed ? <span aria-hidden className="-ml-0.5 size-[5px] rounded-full bg-accent animate-[swap-in_240ms_cubic-bezier(0.22,1,0.36,1)]" /> : null}
        </button>
      }
    >
      <Row inner="relative">
        <div ref={pin} aria-hidden className="h-px" />
        {/* The bench: pinned while the controls scroll under it, so every change shows. */}
        <div
          className={cn(
            "sticky top-0 z-20 -mt-px flex h-[290px] flex-col items-center justify-center overflow-hidden border-b border-line transition-shadow duration-300 sm:h-[330px]",
            stuck && "shadow-[0_18px_30px_-22px_rgb(16_24_40/0.4)] dark:shadow-[0_18px_30px_-18px_rgb(0_0_0/0.8)]",
          )}
          style={{ backgroundColor: "var(--mat)" }}
        >
          <Surface kind={surface} />

          {/* Out of the way of the nav once the bench is pinned under it. */}
          <div className={cn("absolute inset-x-3 z-10 flex items-start justify-between gap-3 transition-[top] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", stuck ? "top-[60px]" : "top-3")}>
            <Segmented
              label="Surface"
              value={surface}
              onChange={setSurface}
              options={[
                { value: "bubbles", label: "Bubbles" },
                { value: "grid", label: "Grid" },
                { value: "plain", label: "Plain" },
              ]}
            />
            {logOn ? (
              <div className="surface w-[184px] rounded-[12px] p-1 max-sm:hidden">
                <p className="flex items-center justify-between px-2 pt-1 pb-1.5 font-mono text-[10px] tracking-[0.06em] text-subtle uppercase">
                  Events
                  <span className={cn("size-[5px] rounded-full transition-colors duration-300", log.length ? "bg-accent" : "bg-faint")} />
                </p>
                <ol aria-live="polite" aria-label="Events" className="grid gap-px font-mono text-[11px]">
                  {log.length === 0 ? <li className="rounded-[8px] px-2 py-1 text-subtle">waiting for a pop…</li> : null}
                  {log.map((e, i) => (
                    <li key={e.id} className={cn("flex justify-between gap-2 rounded-[8px] px-2 py-1 animate-[drop_280ms_cubic-bezier(0.22,1,0.36,1)]", i === 0 ? "bg-well text-foreground" : "text-subtle")}>
                      <span>
                        {e.name}
                        {e.detail !== undefined ? <span className="text-subtle">({e.detail})</span> : null}
                      </span>
                      <span className="text-subtle tabular-nums">{e.at.toFixed(1)}s</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>

          <div className={cn("relative flex flex-col items-center transition-[translate] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", stuck && "translate-y-5")}>
            <span aria-hidden className="absolute inset-x-[9%] top-[40px] h-[10px] rounded-full blur-[6px]" style={{ background: "var(--contact)" }} />
            <BubbleWrapButton
              key={spin}
              tone={tone}
              popsToArm={pops}
              bubbleSize={size}
              resetAfter={reset}
              confirmedLabel={done}
              sound={sound}
              disabled={disabled}
              style={{ width }}
              onPop={(left) => note("onPop", String(left))}
              onArm={() => note("onArm")}
              onClick={fired}
            >
              {text}
            </BubbleWrapButton>
            <Measure width={width} />
          </div>

          <div aria-live="polite" className="absolute bottom-4 left-1/2 -translate-x-1/2">
            {toast ? (
              <div key={toast.id} className="surface flex animate-[toast-in_380ms_cubic-bezier(0.22,1,0.36,1)] items-center gap-2 rounded-full py-1.5 pr-3.5 pl-2 text-[12.5px] font-medium whitespace-nowrap text-foreground shadow-[var(--card-edge),var(--lift-2)]">
                <Icon icon={CheckTickCircleIcon} size={15} className="text-accent" />
                {text}
                <span className="font-mono text-[11px] font-normal text-subtle">onClick fired</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* The controls: one panel, a line per prop. */}
        <div className="bg-well p-2.5 sm:p-3">
          <div className="surface overflow-hidden rounded-[16px] [&>*+*]:border-t [&>*+*]:border-line">
            <Prop label="Label" htmlFor="pg-label">
              <div className="no-scrollbar -my-2 flex min-w-0 items-center gap-1.5 overflow-x-auto py-2 [mask-image:linear-gradient(90deg,#000_88%,transparent)] sm:[mask-image:none]">
                {PRESETS.map((p) => (
                  <button key={p} type="button" aria-pressed={label === p} onClick={() => setLabel(p)} className="chip">
                    {p}
                  </button>
                ))}
                <input
                  id="pg-label"
                  value={PRESETS.includes(label) ? "" : label}
                  maxLength={18}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Your own…"
                  className="field-input w-[112px] shrink-0"
                />
              </div>
            </Prop>
            <Prop label="Finish">
              <div role="radiogroup" aria-label="Finish" className="-ml-1.5 flex items-center">
                {FINISHES.map((f) => (
                  <OrbButton key={f.tone} finish={f} on={tone === f.tone} onClick={() => setTone(f.tone)} />
                ))}
              </div>
              <span className="ml-2 min-w-0 truncate text-[12.5px] text-subtle max-[400px]:hidden">
                <span key={tone} className="rise">
                  <span className="font-medium text-foreground">{finish.name}</span> {finish.note}
                </span>
              </span>
            </Prop>
            <div className="grid sm:grid-cols-2 [&>*]:border-line max-sm:[&>*+*]:border-t sm:[&>*:nth-child(n+3)]:border-t sm:[&>*:nth-child(odd)]:border-r">
              <Prop label="Pops to open" htmlFor="pg-pops">
                <PopsSlider value={pops} onChange={setPops} />
              </Prop>
              <Prop label="Bubble size">
                <Segmented label="Bubble size" value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s, label: String(s) }))} />
              </Prop>
              <Prop label="Width">
                <Segmented label="Width" value={width} onChange={setWidth} options={WIDTHS.filter((w) => wide || w.value < 384).map((w) => ({ value: w.value, label: w.label }))} />
              </Prop>
              <Prop label="Rewrap after">
                <Segmented label="Rewrap after" value={reset} onChange={setReset} options={RESETS} />
              </Prop>
            </div>
            <Prop label="Behaviour">
              <div className="flex flex-wrap items-center gap-1.5">
                <Toggle on={sound} onChange={setSound}>
                  Sound
                </Toggle>
                <Toggle on={toastOn} onChange={setToastOn}>
                  Toast
                </Toggle>
                <Toggle on={logOn} onChange={setLogOn}>
                  Log events
                </Toggle>
                <Toggle on={disabled} onChange={setDisabled}>
                  Disabled
                </Toggle>
              </div>
            </Prop>
          </div>
        </div>
      </Row>

      {/* What you've made, as you'd write it. */}
      <Row>
        <div className="flex h-11 items-center justify-between border-b border-line pr-2.5 pl-5 sm:pl-8">
          <span className="flex items-center gap-2 font-mono text-[11.5px] text-subtle">
            <Icon icon={CodeIcon} size={13} />
            ship-button.tsx
            <span className="rounded-full bg-well px-1.5 text-[10.5px]">{props.length} props</span>
          </span>
          <CopyButton text={code} label="Copy JSX" />
        </div>
        <pre className="overflow-x-auto bg-[linear-gradient(180deg,var(--well),transparent_70%)] px-5 py-5 font-mono text-[12.5px] leading-[21px] sm:px-8">
          <code>
            <span className="text-subtle">{"<"}</span>BubbleWrapButton{"\n"}
            {props.map(([k, v]) => (
              <span key={k} className="animate-[drop_280ms_cubic-bezier(0.22,1,0.36,1)]">
                {"  "}
                <span className="text-accent">{k}</span>
                {v ? <span className="text-subtle">={v}</span> : null}
                {"\n"}
              </span>
            ))}
            <span className="text-subtle">{">"}</span>
            {"\n  "}
            {text}
            {"\n"}
            <span className="text-subtle">{"</"}</span>BubbleWrapButton<span className="text-subtle">{">"}</span>
          </code>
        </pre>
      </Row>
    </Section>
  );
}

/* ------------------------------------------------------------------ content */

const STEPS: [string, string][] = [
  ["Pop a few", "Press a bubble and it gives, then bursts. Drag a thumb along the sheet to pop a whole row."],
  ["The rest burst on their own", "After the third pop, every bubble left goes in a wave that ripples out from your last one."],
  ["Now it’s a real button", "The wrap slides off and the label sharpens. Press it, and your action runs."],
  ["A fresh sheet rolls on", "A moment later new wrap rolls back over it, creases and all, ready for next time."],
];
/** Which step the button at the top of the page is on, once you're using it. */
const AT: Partial<Record<Status, number>> = { popping: 0, finishing: 1, armed: 2, fired: 2, rewrapping: 3 };
/** How long each step plays when the section runs through them on its own. */
const STEP_MS = 2800;

const PROPS: { name: string; type: string; def?: string; text: string }[] = [
  { name: "children", type: "ReactNode", def: '"Confirm"', text: "The action, read through the wrap" },
  { name: "popsToArm", type: "number", def: "3", text: "Bubbles to pop before the rest go" },
  { name: "tone", type: "WrapTone", def: '"color"', text: "color, crimson, amber, violet, mono or pearl" },
  { name: "confirmedLabel", type: "ReactNode", def: '"Confirmed"', text: "What it says once pressed" },
  { name: "resetAfter", type: "number", def: "1600", text: "Milliseconds before a fresh sheet; 0 keeps it off" },
  { name: "bubbleSize", type: "number", def: "14", text: "Diameter of a bubble, in pixels" },
  { name: "sound", type: "boolean", def: "false", text: "Pops, crinkle and the fresh sheet" },
  { name: "onPop", type: "(left) => void", text: "After each pop, with how many are still needed" },
  { name: "onArm", type: "() => void", text: "The wrap comes off" },
  { name: "onClick", type: "MouseEventHandler", text: "Only once it’s unwrapped" },
  { name: "disabled", type: "boolean", def: "false", text: "Nothing pops, nothing presses" },
];

const NOTES: { icon: IconSvgElement; title: string; text: ReactNode }[] = [
  { icon: KeyboardWirelessIcon, title: "Keyboard", text: "Enter or Space pops the next bubble, left to right, like a thumb working along a sheet. Holding the key never carries through to the action." },
  { icon: UserIcon, title: "Screen readers", text: "It’s a real button. Its name says how many pops are left, then that it’s unwrapping, then that it’s done." },
  { icon: SpeakerOnIcon, title: "Sound", text: "Each pop is one of seven real recordings, panned to where its bubble sits. Off until you turn it on." },
  { icon: PhoneIcon, title: "Touch", text: "Roll a finger along the sheet. Every pop lands with a light haptic tick, and the page holds still under you." },
  { icon: EyeOffIcon, title: "Reduced motion", text: "No squeeze, no wave, no roll. Bubbles go the moment they’re pressed and the wrap simply fades." },
  {
    icon: PaintBrushIcon,
    title: "Finishes",
    text: (
      <>
        Six, each with its own pressed state. Retint any of them with <code className="font-mono text-[12.5px] whitespace-nowrap text-muted">--wrap-surface</code> and{" "}
        <code className="font-mono text-[12.5px] whitespace-nowrap text-muted">--wrap-done</code>.
      </>
    ),
  },
];

/* A small drawing of each step: the button, its bubbles, and what happens to them. */

type Dot = { x: number; y: number; d: number };

/** The bubbles on the little button: three staggered rows across it. */
const MINI: Dot[] = (() => {
  const out: Dot[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 17; c++) {
      const x = 44.5 + c * 5.6 + (r % 2 ? 2.8 : 0);
      if (x > 137) continue;
      const y = 45 + r * 5.5;
      out.push({ x, y, d: Math.hypot(x - 58, y - 50.5) });
    }
  }
  return out;
})();
const TARGET = MINI.reduce((best, p) => (Math.hypot(p.x - 58, p.y - 50.5) < Math.hypot(best.x - 58, best.y - 50.5) ? p : best), MINI[0]);

const crease = (x: number, y: number) => `M${x - 1.5} ${y - 0.5}l1 .8.8-1.1 1.1 1M${x - 1.1} ${y + 1}l1.4-.4 1.1.5`;

function MiniButton({ children, clear }: { children?: ReactNode; clear?: boolean }) {
  return (
    <g>
      <rect x="40" y="40" width="100" height="22" rx="6" style={{ fill: "var(--accent)" }} />
      <rect x="40" y="40" width="100" height="22" rx="6" fill="url(#hiw-shine)" />
      <rect x="40.4" y="40.4" width="99.2" height="21.2" rx="5.6" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="0.8" />
      {clear ? (
        <text x="90" y="53.4" textAnchor="middle" fontSize="6" letterSpacing="0.8" fontWeight="600" fill="#fff" className="font-sans">
          SHIP IT
        </text>
      ) : null}
      {children}
    </g>
  );
}

function Dome({ x, y, className, style }: { x: number; y: number; className?: string; style?: CSSProperties }) {
  return <circle cx={x} cy={y} r={2.35} fill="url(#bw-glass)" className={className} style={{ transformBox: "fill-box", transformOrigin: "center", ...style }} />;
}

function Scene({ step }: { step: number }) {
  return (
    <svg viewBox="26 6 128 76" className="h-full w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="hiw-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#000" stopOpacity="0.14" />
        </linearGradient>
      </defs>
      {step === 0 ? (
        <>
          <MiniButton>
            {MINI.map((p) => (p === TARGET ? null : <Dome key={`${p.x}-${p.y}`} x={p.x} y={p.y} />))}
            <Dome x={TARGET.x} y={TARGET.y} className="hiw-target" />
            <path d={crease(TARGET.x, TARGET.y)} fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="0.5" strokeLinecap="round" className="hiw-crease" />
          </MiniButton>
          {/* The thumb: a soft round print that comes down on one bubble. */}
          <g transform={`translate(${TARGET.x} ${TARGET.y})`}>
            <g className="hiw-thumb" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <circle r="6" className="fill-[color-mix(in_oklab,var(--foreground)_10%,transparent)] stroke-[color-mix(in_oklab,var(--foreground)_55%,transparent)]" strokeWidth="0.8" />
            </g>
          </g>
        </>
      ) : null}
      {step === 1 ? (
        <MiniButton>
          {MINI.map((p) =>
            p === TARGET ? (
              <path key="t" d={crease(p.x, p.y)} fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="0.5" strokeLinecap="round" />
            ) : (
              <g key={`${p.x}-${p.y}`}>
                <Dome x={p.x} y={p.y} className="hiw-wave" style={{ animationDelay: `${Math.round(p.d * 11)}ms` }} />
                <path d={crease(p.x, p.y)} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.45" strokeLinecap="round" className="hiw-wave-crease" style={{ animationDelay: `${Math.round(p.d * 11)}ms` }} />
              </g>
            ),
          )}
        </MiniButton>
      ) : null}
      {step === 2 ? (
        <>
          <g className="hiw-press" style={{ transformBox: "fill-box", transformOrigin: "50% 80%" }}>
            <MiniButton clear />
          </g>
          <circle cx="90" cy="51" r="11" fill="none" stroke="var(--accent)" strokeWidth="1" className="hiw-ring" style={{ transformOrigin: "90px 51px", transformBox: "view-box" }} />
        </>
      ) : null}
      {step === 3 ? (
        <>
          <MiniButton clear>
            {MINI.map((p) => (
              <Dome key={`${p.x}-${p.y}`} x={p.x} y={p.y} className="hiw-lay" style={{ animationDelay: `${Math.round(((p.x - 40) / 100) * 1460 - 170)}ms` }} />
            ))}
          </MiniButton>
          {/* The roll: clear film wound on itself, crossing left to right. */}
          <g className="hiw-roll">
            <rect x="36" y="37" width="7" height="28" rx="3.5" className="fill-[color-mix(in_oklab,var(--field)_70%,transparent)] stroke-[color-mix(in_oklab,var(--foreground)_40%,transparent)]" strokeWidth="0.7" />
            <path d="M38 40v22M40.5 40v22" className="stroke-[color-mix(in_oklab,var(--foreground)_18%,transparent)]" strokeWidth="0.5" />
          </g>
        </>
      ) : null}
    </svg>
  );
}

/**
 * The four steps, each with a small drawing of it. Left alone the section plays through them
 * in turn; pop the button at the top of the page and it follows that instead.
 */
function HowItWorks({ status }: { status: Status }) {
  const ref = useRef<HTMLOListElement>(null);
  const [auto, setAuto] = useState(0);
  const [seen, setSeen] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const following = AT[status] !== undefined;
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  const playing = seen && !following && hover === null && !still;
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setAuto((a) => (a + 1) % STEPS.length), STEP_MS);
    return () => window.clearInterval(id);
  }, [playing]);
  const at = hover ?? (following ? AT[status]! : auto);

  return (
    <Section id="how" title="How it works" note={following ? "following your button up top" : "four beats, about two seconds"}>
      <Row inner="bg-well p-2.5 sm:p-3">
        <ol ref={ref} className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {STEPS.map(([title, text], i) => {
            const on = i === at;
            return (
              <li
                key={title}
                aria-current={on ? "step" : undefined}
                data-on={on}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                className={cn(
                  "hiw surface relative flex flex-col rounded-[16px] p-1.5 transition-shadow duration-300",
                  on && "shadow-[var(--card-edge-hi),var(--lift-2)]",
                )}
              >
                {/* The drawing, on its own little bench. */}
                <div className="relative h-[116px] overflow-hidden rounded-[11px] bg-[var(--mat)] shadow-[inset_0_0_0_1px_var(--line)]">
                  <div aria-hidden className="lattice absolute inset-0 opacity-70" style={{ maskImage: FEATHER, WebkitMaskImage: FEATHER }} />
                  <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse 50% 45% at 50% 52%, var(--pool), transparent 80%)" }} />
                  <div className={cn("relative h-full scale-[1.14] px-1 pb-2 transition-[opacity,filter] duration-500", on ? "opacity-100" : "opacity-55 saturate-[0.4]")}>
                    <Scene step={i} />
                  </div>
                  {/* How far through this step it is, when the section is playing on its own. */}
                  <span aria-hidden className="absolute inset-x-3 bottom-2.5 h-[2px] overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--foreground)_7%,transparent)]">
                    {on ? (
                      <span
                        key={`${i}-${auto}-${following}`}
                        className={cn("block h-full origin-left rounded-full", following ? "bg-accent" : "bg-foreground")}
                        style={playing ? { animation: `hiw-bar ${STEP_MS}ms linear both` } : undefined}
                      />
                    ) : null}
                  </span>
                </div>
                <div className="px-2.5 pt-3.5 pb-3">
                  <p className="flex items-center gap-2 font-mono text-[10.5px] text-subtle tabular-nums">
                    <span className={cn("transition-colors duration-300", on && "text-foreground")}>0{i + 1}</span>
                    <span aria-hidden className={cn("h-px flex-1 origin-left bg-line transition-[scale] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", on ? "scale-x-100" : "scale-x-[0.35]")} />
                    {on && following ? <span className="size-[5px] animate-[pulse-accent_1.4s_ease-in-out_infinite] rounded-full bg-accent" /> : null}
                  </p>
                  <h3 className={cn("mt-2.5 text-[14px] leading-[19px] font-semibold tracking-[-0.015em] text-balance transition-colors duration-300", on ? "text-foreground" : "text-muted")}>{title}</h3>
                  <p className="mt-1.5 text-[12.5px] leading-[19px] text-pretty text-subtle">{text}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </Row>
    </Section>
  );
}

function Api() {
  return (
    <Section id="api" title="API" note={`${PROPS.length} props, all optional`} aside={<code className="font-mono text-[12px] text-subtle">BubbleWrapButtonProps</code>}>
      <Row inner="divide-y divide-line">
        {PROPS.map((p) => (
          <div
            key={p.name}
            className="group relative grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-0.5 px-5 py-2.5 transition-colors duration-150 hover:bg-well sm:grid-cols-[120px_minmax(0,1fr)_auto] sm:px-8"
          >
            <span aria-hidden className="absolute inset-y-2 left-0 w-[2px] origin-center scale-y-0 rounded-r-full bg-accent transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-y-100" />
            <code className="font-mono text-[12.5px]">{p.name}</code>
            <span className="text-right font-mono text-[12px] sm:order-last">
              <span className="text-muted">{p.type}</span>
              {p.def ? <span className="text-subtle"> = {p.def}</span> : null}
            </span>
            <span className="col-span-2 text-[13px] text-subtle transition-colors duration-150 group-hover:text-muted sm:col-span-1">{p.text}</span>
          </div>
        ))}
      </Row>
      <Row inner="px-5 py-3 text-[12.5px] text-subtle sm:px-8">
        Any other button attribute passes through to the button. Retint a finish with <code className="font-mono text-[12px] text-muted">--wrap-surface</code> and{" "}
        <code className="font-mono text-[12px] text-muted">--wrap-done</code>.
      </Row>
    </Section>
  );
}

function Notes() {
  return (
    <Section id="notes" title="The details" note="the parts you don’t see">
      <Row inner="grid sm:grid-cols-2">
        {NOTES.map((n, i) => (
          <div
            key={n.title}
            className={cn(
              "group flex gap-4 border-line px-5 py-6 sm:px-8",
              i < NOTES.length - 1 && "border-b",
              i >= NOTES.length - 2 && "sm:border-b-0",
              i % 2 === 0 && "sm:border-r",
            )}
          >
            <IconBox icon={n.icon} className="group-hover:text-foreground" />
            <div>
              <h3 className="text-[14px] leading-7 font-semibold tracking-[-0.015em]">{n.title}</h3>
              <p className="mt-0.5 text-[13.5px] leading-[21px] text-subtle">{n.text}</p>
            </div>
          </div>
        ))}
      </Row>
    </Section>
  );
}

/* ------------------------------------------------------------------ footer */

function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("border-line px-5 py-5 sm:px-8", className)}>
      <p className="font-mono text-[10.5px] tracking-[0.07em] text-subtle uppercase">{label}</p>
      <div className="mt-2 grid gap-1 font-mono text-[12.5px]">{children}</div>
    </div>
  );
}

function FLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} {...away(href)} className="w-fit underline decoration-line underline-offset-4 transition-[text-decoration-color,color] duration-200 hover:text-foreground hover:decoration-[var(--accent)]">
      {children}
    </a>
  );
}

/** Bubbles to fill letters with: staggered rows of small domes in the button's colour. */
const LETTER_DOMES = [
  "radial-gradient(circle at 3.4px 3.1px, #fff 0 0.8px, transparent 1.4px)",
  "radial-gradient(circle at 7.6px 6.8px, #fff 0 0.8px, transparent 1.4px)",
  "radial-gradient(circle at 4px 3.6px, color-mix(in oklab, var(--accent) 55%, transparent) 0 2.6px, var(--accent) 3.1px, transparent 3.4px)",
  "radial-gradient(circle at 8.2px 7.3px, color-mix(in oklab, var(--accent) 55%, transparent) 0 2.6px, var(--accent) 3.1px, transparent 3.4px)",
].join(", ");

/** The name, large and faint. Under your pointer its letters turn to bubble wrap. */
function Wordmark() {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent) => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--x", `${e.clientX - r.left}px`);
    el.style.setProperty("--y", `${e.clientY - r.top}px`);
    el.style.setProperty("--glow", "1");
  };
  const leave = () => ref.current!.style.setProperty("--glow", "0");
  const type = "block whitespace-nowrap text-center text-[clamp(52px,14.6vw,118px)] leading-[0.92] font-semibold tracking-[-0.055em] select-none";
  return (
    <div ref={ref} aria-hidden onPointerMove={move} onPointerLeave={leave} className="relative overflow-hidden px-2 pt-9 pb-4 [--glow:0]">
      <span className={cn(type, "text-[color-mix(in_oklab,var(--foreground)_6%,transparent)]")}>Bubble Wrap</span>
      <span
        className={cn(type, "absolute inset-x-2 top-9 bg-clip-text text-transparent transition-opacity duration-500")}
        style={{
          opacity: "var(--glow)",
          backgroundImage: LETTER_DOMES,
          backgroundSize: "8.4px 7.3px",
          maskImage: "radial-gradient(110px circle at var(--x) var(--y), #000, transparent)",
          WebkitMaskImage: "radial-gradient(110px circle at var(--x) var(--y), #000, transparent)",
        }}
      >
        Bubble Wrap
      </span>
    </div>
  );
}

/** Other things I've made, with their link-preview pictures. */
const ALSO = [
  { name: "Safety Match", kind: "Button", href: "https://safety-match.vercel.app", image: "https://safety-match.vercel.app/og.png", text: "Strike it along the box before it works." },
  { name: "Tamper Seal", kind: "Button", href: "https://tamper-seal-button.vercel.app", image: "https://tamper-seal-button.vercel.app/og.png", text: "Sealed shut until you peel the tape." },
  { name: "Notchbar", kind: "Navbar", href: "https://notchbar-kappa.vercel.app", image: "https://notchbar-kappa.vercel.app/og.png", text: "The tab hanging at the top of this page." },
];

const SOCIALS = [
  { href: X, icon: XComIcon, label: "X" },
  { href: "https://github.com/dhruxvsharma", icon: GithubIcon, label: "GitHub" },
  { href: LINKEDIN, icon: LinkedinIcon, label: "LinkedIn" },
];

/** Who made it: a face, a line, where to find me, and a signature. */
function AuthorCard() {
  return (
    <div className="surface relative overflow-hidden rounded-[18px] p-5 sm:p-6">
      {/* A patch of wrap in the corner, as on the stage. */}
      <div
        aria-hidden
        className="lattice absolute -top-8 -right-8 h-44 w-72 opacity-90"
        style={{ maskImage: "radial-gradient(ellipse at 100% 0, #000, transparent 70%)", WebkitMaskImage: "radial-gradient(ellipse at 100% 0, #000, transparent 70%)" }}
      />
      <div className="relative flex items-start justify-between">
        <p className="font-mono text-[10.5px] tracking-[0.06em] text-subtle uppercase">Made by</p>
        <span aria-hidden className="-mt-1 -rotate-[5deg] font-hand text-[28px] leading-none font-medium text-[color-mix(in_oklab,var(--foreground)_32%,transparent)]">
          Dhruv
        </span>
      </div>
      <div className="relative mt-3 flex flex-wrap items-center gap-x-4 gap-y-4">
        <img
          src="https://github.com/dhruxvsharma.png?size=112"
          alt=""
          width={52}
          height={52}
          loading="lazy"
          className="size-[52px] rounded-full bg-well shadow-[0_0_0_3px_var(--field),0_0_0_4px_var(--line),0_6px_16px_-6px_rgb(16_24_40/0.3)]"
        />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] leading-6 font-semibold tracking-[-0.025em]">Dhruv Sharma</p>
          <p className="text-[13.5px] leading-5 text-subtle">Product designer who builds real interfaces, with a soft spot for ones you can feel.</p>
        </div>
        <div className="flex items-center gap-1.5">
          {SOCIALS.map((s) => (
            <Tip key={s.label} content={s.label}>
              <a href={s.href} {...away(s.href)} aria-label={s.label} className="chip w-9 justify-center !px-0 !h-9">
                <Icon icon={s.icon} size={15} />
              </a>
            </Tip>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Another thing I've made, with its link-preview picture. */
function AlsoCard({ name, kind, href, image, text }: (typeof ALSO)[number]) {
  return (
    <a href={href} {...away(href)} className="group/also surface surface-link flex flex-col rounded-[16px] p-1.5">
      <span className="relative block aspect-[1200/630] overflow-hidden rounded-[11px] bg-well shadow-[inset_0_0_0_1px_var(--line)]">
        <img src={image} alt="" loading="lazy" className="size-full object-cover transition-[scale] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/also:scale-[1.03]" />
        <span aria-hidden className="absolute inset-0 rounded-[11px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]" />
      </span>
      <span className="flex items-start justify-between gap-2 px-2.5 pt-3 pb-2.5">
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.015em]">
            {name}
            <span className="rounded-full bg-well px-1.5 py-px font-mono text-[10px] font-normal text-subtle">{kind}</span>
          </span>
          <span className="mt-1 block text-[12.5px] leading-[18px] text-subtle">{text}</span>
        </span>
        <Icon icon={ArrowRightIcon} size={13} className="mt-1 text-faint transition-[translate,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/also:translate-x-0.5 group-hover/also:text-foreground" />
      </span>
    </a>
  );
}

function Footer() {
  return (
    <footer>
      <Row inner="grid gap-2.5 bg-well p-2.5 sm:gap-3 sm:p-3">
        <div data-reveal>
          <AuthorCard />
        </div>
        <p data-reveal className="px-2 pt-3 font-mono text-[10.5px] tracking-[0.06em] text-subtle uppercase">
          More from me
        </p>
        <div className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
          {ALSO.map((a, i) => (
            <div key={a.name} data-reveal style={{ "--d": `${i * 70}ms` } as CSSProperties}>
              <AlsoCard {...a} />
            </div>
          ))}
        </div>
      </Row>
      <Row inner="grid grid-cols-2 sm:grid-cols-3">
        <Cell label="Built with" className="border-r max-sm:border-b">
          <span>React 19</span>
          <span>Tailwind CSS 4</span>
          <span className="text-subtle">motion, clsx, tailwind-merge</span>
        </Cell>
        <Cell label="Works with" className="max-sm:border-b sm:border-r">
          <span>Mouse and touch</span>
          <span>Keyboard</span>
          <span>Screen readers</span>
          <span>Reduced motion</span>
        </Cell>
        <Cell label="Say hello" className="max-sm:col-span-2">
          <FLink href={`${REPO}/issues`}>Open an issue</FLink>
          <FLink href={X}>Message me on X</FLink>
        </Cell>
      </Row>
      {/* Press: the badge exactly as Vibrant Design issues it, a plain link at its own size. */}
      <Row inner="flex justify-center py-6">
        <a href="https://vibrant.design/feed/azw03x8-glowing-confirm-button" target="_blank" title="Featured on Vibrant Design">
          <img
            src="https://vibrant.design/badges/brand-blue.svg"
            alt="Featured on Vibrant Design"
            width="192"
            height="54"
            style={{ width: "192px", height: "54px" }}
          />
        </a>
      </Row>
      <Row className="border-b-0">
        <Wordmark />
        <div className="flex h-12 items-center justify-between border-t border-line px-5 text-[12.5px] text-subtle sm:px-8">
          <span>© 2026 Dhruv Sharma · MIT licensed</span>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0 })}
            className="group inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-[color,background-color] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] hover:text-foreground"
          >
            Back to top
            <Icon icon={ArrowUpIcon} size={12} className="transition-[translate] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px]" />
          </button>
        </div>
      </Row>
    </footer>
  );
}

/* ------------------------------------------------------------------ header */

/** The repo's real star count, from GitHub, kept for the visit. Nothing shows if it can't be had. */
function useStars() {
  const [stars, setStars] = useState<number | null>(() => {
    const kept = sessionStorage.getItem("stars");
    return kept === null ? null : Number(kept);
  });
  useEffect(() => {
    if (stars !== null) return;
    const ask = new AbortController();
    fetch("https://api.github.com/repos/dhruxvsharma/bubble-wrap-button", { signal: ask.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((repo: { stargazers_count?: number } | null) => {
        if (typeof repo?.stargazers_count !== "number") return;
        sessionStorage.setItem("stars", String(repo.stargazers_count));
        setStars(repo.stargazers_count);
      })
      .catch(() => {});
    return () => ask.abort();
  }, [stars]);
  return stars;
}

/** The site's links, so anything that leaves the page opens in a new tab. */
function SiteLink(props: ComponentProps<"a"> & { href: string }) {
  return <a {...props} {...away(props.href)} />;
}

const NAV: NavItem[] = [
  { label: "Install", href: "#install" },
  { label: "Playground", href: "#playground" },
  { label: "How it works", href: "#how" },
  { label: "API", href: "#api" },
  {
    label: "More",
    width: "35rem",
    panel: () => (
      <>
        <PanelSplit
          leftWidth="20rem"
          left={
            <>
              <PanelHeader title="More buttons" aside="by me" />
              <PanelCards items={ALSO.map((a) => ({ href: a.href, title: a.name, text: a.text, icon: <img src={a.image} alt="" /> }))} />
            </>
          }
          right={
            <PanelGrid
              title="Elsewhere"
              links={[
                { href: REPO, label: "Source" },
                { href: REGISTRY, label: "Registry" },
                { href: `${REPO}/issues`, label: "Issues" },
                { href: `${REPO}/releases`, label: "Releases" },
                { href: X, label: "X" },
                { href: LINKEDIN, label: "LinkedIn" },
              ]}
            />
          }
        />
        <PanelFooter>
          <span>Featured on Vibrant Design</span>
          <PanelLink href={FEATURE}>Read the feature</PanelLink>
        </PanelFooter>
      </>
    ),
    mobile: [...ALSO.map((a) => ({ label: a.name, href: a.href, meta: a.kind })), { label: "Source on GitHub", href: REPO }],
  },
];

/**
 * Notchbar, my navbar, dressed for this page: a tab hanging from the top edge, paper while
 * you're at the top and glass once you scroll. The mark pops along with the stage button.
 */
function SiteNav({ popped, dark, toggle }: { popped: number; dark: boolean; toggle: (e: MouseEvent) => void }) {
  const stars = useStars();
  return (
    <Notchbar
      className="site-nav"
      brand={{ name: "Bubble Wrap", href: "#top", label: "Bubble Wrap Button, back to the top", mark: <AppIcon popped={popped} className="nb-site-mark" /> }}
      items={NAV}
      linkComponent={SiteLink}
      accent="var(--accent)"
      maxWidth={768}
      extra={
        <button type="button" onClick={toggle} aria-label={dark ? "Switch to light" : "Switch to dark"} className="nb-icon-btn">
          <span key={String(dark)} className="grid animate-[swap-in_240ms_cubic-bezier(0.22,1,0.36,1)]">
            <Icon icon={dark ? SunIcon : MoonIcon} size={16} />
          </span>
        </button>
      }
      cta={{ label: "Star on GitHub", href: REPO, target: "_blank", rel: "noopener noreferrer", badge: stars ? stars.toLocaleString("en") : undefined }}
    />
  );
}

/* --------------------------------------------------------------------- page */

export function App() {
  const [dark, toggle] = useTheme();
  const [finish, setFinish] = useState<Finish>(FINISHES[0]);
  const [sheet, setSheet] = useState(0);
  const [left, setLeft] = useState(NEEDED);
  const [mine, setMine] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const wrap = useWrapState(button, `${finish.tone}-${sheet}`);
  useReveal();

  // A fresh sheet is a fresh count.
  useEffect(() => {
    if (wrap === "rewrapping") setLeft(NEEDED);
  }, [wrap]);

  // The page borrows its one colour from the finish on the stage.
  useEffect(() => {
    document.documentElement.style.setProperty("--accent", finish.accent);
  }, [finish]);

  // The last pop lands a beat before the button says it's finishing; it already is.
  const status: Status = wrap === "wrapped" ? (left === 0 ? "finishing" : left < NEEDED ? "popping" : "wrapped") : wrap;
  const popped = status === "wrapped" || status === "rewrapping" ? 0 : status === "popping" ? NEEDED - left : ICON_DOMES.length;

  const pick = (f: Finish) => {
    setFinish(f);
    setSheet((s) => s + 1);
    setLeft(NEEDED);
  };

  return (
    <div className="min-h-dvh">
      <BubbleDefs />
      <SiteNav popped={popped} dark={dark} toggle={toggle} />
      <div className="relative">
        {/* The column's rails, ruled. */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-full max-w-[768px] -translate-x-1/2 max-sm:hidden">
          <div className="ruler absolute inset-y-0 left-px w-2" />
          <div className="ruler absolute inset-y-0 right-px w-2 -scale-x-100" />
        </div>
        <main id="top">
          <Stage
            finish={finish}
            onFinish={pick}
            status={status}
            left={left}
            buttonRef={button}
            sheet={sheet}
            onPop={(n) => {
              setLeft(n);
              setMine((m) => m + 1);
            }}
            onArm={() => setLeft(0)}
          />
          <Intro status={status} left={left} finish={finish} mine={mine} />
          <Band />
          <Install />
          <Band />
          <Playground />
          <Band />
          <HowItWorks status={status} />
          <Band />
          <Api />
          <Band />
          <Notes />
          <Band />
        </main>
        <Footer />
      </div>
    </div>
  );
}
