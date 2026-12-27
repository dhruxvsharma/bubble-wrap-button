import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { PikaIcon, type IconSvgElement } from "@pikaicons/react";
import {
  ArrowUpIcon,
  ArrowRightIcon,
  WaterDropletIcon,
  AlertCircleIcon,
  ChatIcon,
  Package01Icon,
  TagIcon,
  AwardMedalIcon,
  CheckTickCircleIcon,
  CodeIcon,
  CopyIcon,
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
import { sounds } from "@/components/bubble-wrap-sound";
import { StarOnGitHub } from "@/components/star-on-github";
import { Notchbar, PanelCards, PanelFooter, PanelGrid, PanelHeader, PanelLink, PanelSplit, type NavItem } from "@/components/notchbar/notchbar";
import "@/components/notchbar/notchbar.css";
import { cn } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/react";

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

/* The page's mark, the favicon drawn live: six frosted bubbles in a flower on a blue tile, with a
   long shadow falling to the corner. They pop along with the button on the stage, outer ones first,
   and come back when a fresh sheet goes on. */
const ICON_DOMES = [
  [228.5, 129.6, 62],
  [363.2, 182.3, 60],
  [349.9, 325.1, 63],
  [211.5, 363.0, 59],
  [137.3, 239.6, 61],
  [258, 248, 46],
] as const;
/** The one in a bluer glass, where the eye lands. */
const ICON_ACCENT = 2;

function AppIcon({ popped, className }: { popped: number; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 512 512" className={cn("block", className)}>
      <defs>
        <clipPath id="ai-t">
          <rect width="512" height="512" rx="116" />
        </clipPath>
        <linearGradient id="ai-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5d8bff" />
          <stop offset="0.5" stopColor="#3b63f3" />
          <stop offset="1" stopColor="#2440d4" />
        </linearGradient>
        <radialGradient id="ai-lt" cx="0.12" cy="0.06" r="0.8">
          <stop offset="0" stopColor="#b8cdff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#b8cdff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ai-w" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#e6eeff" />
          <stop offset="1" stopColor="#b3cbff" />
        </linearGradient>
        <linearGradient id="ai-a" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#dfe9ff" />
          <stop offset="0.45" stopColor="#9dbcff" />
          <stop offset="1" stopColor="#6b95ff" />
        </linearGradient>
        <radialGradient id="ai-v" cx="0.36" cy="0.32" r="0.72">
          <stop offset="0.6" stopColor="#2440d4" stopOpacity="0" />
          <stop offset="1" stopColor="#2440d4" stopOpacity="0.22" />
        </radialGradient>
        <linearGradient id="ai-sf" x1="0.32" y1="0.32" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.75" stopColor="#fff" stopOpacity="0.15" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="ai-m" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
          <rect width="512" height="512" fill="url(#ai-sf)" />
        </mask>
        <linearGradient id="ai-e" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.32" />
          <stop offset="0.2" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      <g clipPath="url(#ai-t)">
        <rect width="512" height="512" fill="url(#ai-bg)" />
        <rect width="512" height="512" fill="url(#ai-lt)" />
        {/* The long shadow: each bubble swept to the corner, fading as it goes. */}
        <g mask="url(#ai-m)" fill="#1f3ac4" fillOpacity="0.55">
          {ICON_DOMES.map(([x, y, r], i) => (
            <g key={i} className="transition-opacity duration-300" style={{ opacity: i < popped ? 0 : 1 }}>
              {Array.from({ length: 47 }, (_, k) => (
                <circle key={k} cx={x + (k + 1) * 7} cy={y + (k + 1) * 7} r={r} />
              ))}
            </g>
          ))}
        </g>
        {ICON_DOMES.map(([x, y, r], i) => {
          const gone = i < popped;
          return (
            <g key={i}>
              <g className="transition-[opacity,scale] duration-200 ease-out" style={{ transformBox: "fill-box", transformOrigin: "center", opacity: gone ? 0 : 1, scale: gone ? "0.5" : "1" }}>
                <circle cx={x} cy={y} r={r} fill={i === ICON_ACCENT ? "url(#ai-a)" : "url(#ai-w)"} />
                <circle cx={x} cy={y} r={r} fill="url(#ai-v)" />
                <path d={`M${x - r * 0.66} ${y - r * 0.02}A${r * 0.68} ${r * 0.68} 0 0 1 ${x - r * 0.08} ${y - r * 0.66}`} fill="none" stroke="#fff" strokeWidth={r * 0.13} strokeLinecap="round" opacity={0.95} />
                <circle cx={x} cy={y} r={r - 1} fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={2} />
              </g>
              {/* Where it was: a flat crease. */}
              <path
                d={`M${x - r * 0.5} ${y - r * 0.15}l${r * 0.3} ${r * 0.24} ${r * 0.26} ${-r * 0.32} ${r * 0.32} ${r * 0.28}M${x - r * 0.38} ${y + r * 0.3}l${r * 0.4} ${-r * 0.12} ${r * 0.36} ${r * 0.14}`}
                fill="none"
                stroke="#fff"
                strokeWidth={r * 0.12}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="transition-opacity duration-300"
                style={{ opacity: gone ? 0.65 : 0 }}
              />
            </g>
          );
        })}
        <rect x="1.5" y="1.5" width="509" height="509" rx="114.5" fill="none" stroke="url(#ai-e)" strokeWidth="3" />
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
function Tip({
  content,
  side = "top",
  children,
  className,
  stay,
  fun,
}: {
  content: ReactNode;
  side?: "top" | "bottom";
  children: ReactNode;
  className?: string;
  stay?: boolean;
  /** A cheekier bubble: the page's colour, rounder, with a tail, and quicker to show up. */
  fun?: boolean;
}) {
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
      onPointerEnter={(e) => e.pointerType === "mouse" && open(fun ? 120 : 450)}
      onPointerLeave={close}
      onPointerDown={() => (stay ? open(0) : close())}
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
                "pointer-events-none fixed z-[60] flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap",
                fun
                  ? "tip-fun isolate rounded-[10px] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--accent)_86%,white),var(--accent)_75%)] px-3 py-[7px] text-[12.5px] leading-[15px] font-medium tracking-[-0.01em] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.28),0_8px_20px_-8px_color-mix(in_oklab,var(--accent)_80%,black)]"
                  : "tip rounded-[8px] bg-[linear-gradient(180deg,color-mix(in_oklab,var(--foreground)_86%,var(--background)),var(--foreground))] px-2.5 py-[6px] text-[12px] leading-[14px] font-medium text-background shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_4px_12px_-4px_rgb(0_0_0/0.3)]",
                side === "top" ? (fun ? "-translate-y-[calc(100%+4px)]" : "-translate-y-full [--tip-from:4px]") : "[--tip-from:-4px]",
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
    <div aria-hidden className="band relative -mt-px h-[49px] overflow-hidden">
      <Sheet className="band-sheet" />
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
  const thumb = useRef<HTMLSpanElement>(null);
  const was = useRef(at);
  // The thumb is a drop of something soft: it stretches toward where it's going, lands, squashes
  // flat for a beat and springs back to its shape.
  useEffect(() => {
    const el = thumb.current;
    const from = was.current;
    was.current = at;
    if (!el || from === at || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dist = Math.abs(at - from);
    const stretch = 1 + Math.min(0.42, 0.22 * dist);
    el.animate(
      [
        { scale: "1 1", offset: 0 },
        { scale: `${stretch} ${1 - (stretch - 1) * 0.45}`, offset: 0.32, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
        { scale: "0.9 1.08", offset: 0.68, easing: "cubic-bezier(0.3, 0, 0.3, 1)" },
        { scale: "1.025 0.985", offset: 0.84 },
        { scale: "1 1", offset: 1 },
      ],
      { duration: 460 + dist * 40, easing: "linear" },
    );
  }, [at]);
  return (
    // Equal columns, so the thumb slides by its own width from one choice to the next.
    <div role="radiogroup" aria-label={label} className="seg-track relative inline-grid shrink-0 auto-cols-fr grid-flow-col rounded-full p-[3px]">
      <span aria-hidden className="absolute inset-y-[3px] left-[3px] transition-[translate] duration-[440ms] ease-[cubic-bezier(0.34,1.2,0.4,1)]" style={{ width: `calc((100% - 6px) / ${options.length})`, translate: `${at * 100}% 0` }}>
        <span ref={thumb} className="seg-thumb block size-full rounded-full" />
      </span>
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

/** A switch as a pill: off it's paper, on it's tinted with the finish and a check draws itself in. */
function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="toggle">
      {children}
      <svg aria-hidden viewBox="0 0 12 12" className="tick size-3" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
        <path d="M2.5 6.4l2.2 2.1 4.8-5" />
      </svg>
    </button>
  );
}

/** An icon that leaves the way it points and comes back from behind, when its .group is hovered. */
function SwapIcon({ icon, dir, size = 13, className }: { icon: IconSvgElement; dir: "right" | "down" | "up"; size?: number; className?: string }) {
  return (
    <span aria-hidden className={cn("swap", className)} data-dir={dir}>
      <Icon icon={icon} size={size} />
      <Icon icon={icon} size={size} />
    </span>
  );
}

/** A bubble of clear film, tinted. */
function Bub({ c, size, className }: { c: string; size: number; className?: string }) {
  return <span aria-hidden className={cn("bub", className)} style={{ "--c": c, width: size, height: size } as CSSProperties} />;
}

/** The flat crease a bubble leaves behind. */
function CreaseMark({ size }: { size: number }) {
  return (
    <svg aria-hidden viewBox="0 0 10 10" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.1} strokeLinecap="round" strokeLinejoin="round">
      <path d="M1.8 4.2l1.6 1.2 1.3-1.7 1.6 1.4 1.5-1M2.6 6.9l2-.6 1.8.7" />
    </svg>
  );
}

/** A finish as a bubble. Pick it and it pops, flat; the one you had blows back up. */
function BubbleSwatch({ finish, on, onPick, onHover, size }: { finish: Finish; on: boolean; onPick: () => void; onHover: () => void; size: number }) {
  const [burst, setBurst] = useState(0);
  const pick = () => {
    if (on) return;
    onPick();
    setBurst((b) => b + 1);
    sounds.pop(1.35, 0);
  };
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      aria-label={`${finish.name}, ${finish.note}`}
      onClick={pick}
      onPointerEnter={onHover}
      onFocus={onHover}
      className="bs"
      style={{ width: size + 12, height: size + 12 }}
    >
      <span className="bs-flat" style={{ "--c": finish.accent, width: size - 2, height: size - 2 } as CSSProperties}>
        <CreaseMark size={Math.round(size * 0.62)} />
      </span>
      <Bub c={finish.swatch} size={size} className="bs-dome" />
      {burst ? (
        <span key={burst} aria-hidden className="bs-burst" style={{ "--c": finish.swatch } as CSSProperties}>
          {Array.from({ length: 6 }, (_, i) => (
            <i key={i} style={{ "--i": i, "--r": `${size * 0.7 + 5}px` } as CSSProperties} />
          ))}
          <b />
        </span>
      ) : null}
    </button>
  );
}

/**
 * The six finishes as a row of bubbles. A small card follows the pointer along the row, sliding
 * from one bubble to the next, with the finish's name and what it's for.
 */
function FinishPicker({ value, onChange, size = 18, hint = true }: { value: WrapTone; onChange: (f: Finish) => void; size?: number; hint?: boolean }) {
  const [over, setOver] = useState<number | null>(null);
  const last = useRef(0);
  if (over !== null) last.current = over;
  const at = over ?? last.current;
  const f = FINISHES[at];
  const cell = size + 12;
  return (
    <div className="relative" onPointerLeave={() => setOver(null)} onBlur={() => setOver(null)}>
      <div role="radiogroup" aria-label="Finish" className="flex items-center">
        {FINISHES.map((x, i) => (
          <BubbleSwatch key={x.tone} finish={x} size={size} on={x.tone === value} onPick={() => onChange(x)} onHover={() => setOver(i)} />
        ))}
      </div>
      {hint ? (
        <div aria-hidden className="hint z-20" data-show={over !== null ? "" : undefined} style={{ "--x": `${at * cell + cell / 2}px` } as CSSProperties}>
          <span className="surface flex items-center gap-2 rounded-[10px] py-1.5 pr-3 pl-2 text-[12px] whitespace-nowrap">
            <Bub c={f.swatch} size={10} />
            <span key={at} className="flex items-baseline gap-1.5 animate-[swap-in_220ms_cubic-bezier(0.22,1,0.36,1)]">
              <span className="font-medium text-foreground">{f.name}</span>
              <span className="text-subtle">{f.note}</span>
            </span>
          </span>
        </div>
      ) : null}
    </div>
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
export function Board() {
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
export function Rules() {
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
export function Hatch({ corner }: { corner: "tl" | "br" }) {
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
  const [ghost, setGhost] = useState<{ f: Finish; id: number } | null>(null);
  const was = useRef(finish);
  useEffect(() => {
    if (was.current.tone === finish.tone) return;
    setGhost({ f: was.current, id: performance.now() });
    was.current = finish;
    const t = window.setTimeout(() => setGhost(null), 720);
    return () => window.clearTimeout(t);
  }, [finish]);
  return (
    <Row label="Bubble Wrap Button, live" inner="relative grid h-[420px] place-items-center overflow-hidden pt-14 sm:h-[480px]">
      <Board />
      {/* The finish's light falling on the paper just under it. The colour glides from one finish to the next. */}
      <span aria-hidden className="stage-glow" style={{ "--glow": finish.swatch } as CSSProperties} />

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
        <div key={`${finish.tone}-${sheet}`} className={cn("relative", ghost && "finish-in")}>
          <BubbleWrapButton ref={buttonRef} tone={finish.tone} sound confirmedLabel={finish.done} onPop={onPop} onArm={onArm} className="w-64">
            {finish.label}
          </BubbleWrapButton>
        </div>
        {/* The finish you had, melting away over the new one. */}
        {ghost ? (
          <div key={ghost.id} aria-hidden inert className="finish-out pointer-events-none absolute inset-x-0 top-0">
            <BubbleWrapButton tone={ghost.f.tone} tabIndex={-1} className="w-64">
              {ghost.f.label}
            </BubbleWrapButton>
          </div>
        ) : null}

        {/* The small print under it: the story so far, then the finishes to try. */}
        <div className="absolute inset-x-[-80px] top-[calc(100%+22px)] flex flex-col items-center gap-3.5">
          <p aria-hidden className="flex h-[18px] items-start overflow-hidden font-mono text-[11px] leading-[18px] tracking-[0.02em] whitespace-nowrap text-subtle">
            <span key={line} className="rise">
              {line}
            </span>
          </p>
          <div className="relative px-1.5 py-0.5">
            {/* A soft pool of paper under the bubbles, feathered away at its edges. */}
            <span
              aria-hidden
              className="absolute -inset-x-6 -inset-y-3 rounded-full"
              style={{
                background: "linear-gradient(180deg, color-mix(in oklab, var(--field) 62%, transparent), color-mix(in oklab, var(--field) 18%, transparent))",
                maskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 45%, transparent 100%)",
                WebkitMaskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 45%, transparent 100%)",
              }}
            />
            <FinishPicker value={finish.tone} onChange={onFinish} size={18} />
          </div>
        </div>
      </div>
    </Row>
  );
}

/** The install line as a small pill. Copies the shadcn command; says so in a tip on hover. */
function InstallChip() {
  const [copied, copy] = useCopy();
  return (
    <Tip stay className="w-full sm:w-auto" content={copied ? <><Icon icon={CheckTickCircleIcon} size={12} /> Copied</> : "Copy"}>
      <button
        type="button"
        onClick={() => copy(`npx shadcn@latest add ${REGISTRY}`)}
        className="pill group relative flex h-10 w-full items-center justify-between gap-3 overflow-hidden pr-1.5 pl-4 font-mono text-[12px] text-muted hover:text-foreground sm:w-auto"
      >
        {copied ? <span key={String(copied)} aria-hidden className="sweep" /> : null}
        <span className="relative min-w-0 truncate">
          <span className="text-faint">$ </span>npx shadcn add bubble-wrap-button
        </span>
        <span className={cn("relative grid size-7 place-items-center rounded-full transition-colors duration-300", copied ? "bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]" : "bg-well")}>
          <span key={String(copied)} className={cn("grid", copied ? "animate-[pop-in_420ms_cubic-bezier(0.3,1.6,0.5,1)]" : "animate-[swap-in_220ms_cubic-bezier(0.22,1,0.36,1)]")}>
            <Icon
              icon={copied ? CheckTickCircleIcon : CopyIcon}
              size={13}
              className={copied ? "text-accent" : "text-subtle transition-[color,rotate,scale] duration-300 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:-rotate-[8deg] group-hover:scale-110 group-hover:text-foreground"}
            />
          </span>
        </span>
        <span className="sr-only" aria-live="polite">{copied ? "Copied" : "Copy the install command"}</span>
      </button>
    </Tip>
  );
}

/** A quiet link. Its arrow leaves the way it points and comes back round from behind. */
function Pill({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} {...away(href)} className="group pill pill-quiet inline-flex h-10 items-center gap-2 pr-3.5 pl-3 text-[13px] font-medium text-muted hover:text-foreground">
      <span className="grid size-[22px] place-items-center rounded-full bg-well transition-[rotate,background-color] duration-500 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover:-rotate-[12deg] group-hover:bg-[color-mix(in_oklab,var(--foreground)_9%,transparent)]">
        <Icon icon={GithubIcon} size={13} />
      </span>
      {children}
      <SwapIcon icon={ArrowRightIcon} dir="right" size={12} className="-rotate-45 text-subtle transition-colors group-hover:text-foreground" />
    </a>
  );
}

/** Where the button's been featured. Opens the feature. */
const FEATURE = "https://vibrant.design/feed/azw03x8-glowing-confirm-button";

function Featured() {
  return (
    <a href={FEATURE} {...away(FEATURE)} className="feat pill group relative inline-flex h-8 items-center gap-2 overflow-hidden pr-2.5 pl-1 text-[12.5px] leading-none text-muted hover:text-foreground">
      <span className="relative grid size-6 place-items-center rounded-full bg-[linear-gradient(180deg,color-mix(in_oklab,var(--accent)_22%,transparent),color-mix(in_oklab,var(--accent)_8%,transparent))] text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--accent)_20%,transparent)]">
        <Icon icon={AwardMedalIcon} size={13} className="swing" />
        {/* A few sparks thrown off the medal when you come over. */}
        {[0, 1, 2, 3].map((i) => (
          <i key={i} aria-hidden className="feat-spark" style={{ "--i": i } as CSSProperties} />
        ))}
      </span>
      {/* The label rolls over to say what the link does. */}
      <span className="relative grid h-4 overflow-hidden">
        <span className="feat-roll flex items-center gap-1.5">
          <span className="font-medium text-foreground">Featured</span>
          <span className="text-subtle">on Vibrant Design</span>
        </span>
        <span aria-hidden className="feat-roll feat-roll-2 flex items-center gap-1.5 font-medium text-foreground">
          Read the feature
        </span>
      </span>
      <span aria-hidden className="h-3.5 w-px bg-line" />
      <SwapIcon icon={ArrowRightIcon} dir="right" size={12} className="-rotate-45 text-subtle transition-colors group-hover:text-foreground" />
    </a>
  );
}

/** The one filled call to action: down to the playground. */
function TryIt() {
  return (
    <a
      href="#playground"
      className="group relative inline-flex h-10 items-center justify-between gap-2.5 overflow-hidden rounded-full bg-[linear-gradient(180deg,color-mix(in_oklab,var(--foreground)_80%,var(--background)),var(--foreground)_70%)] pr-1.5 pl-4 text-[13.5px] font-medium text-background shadow-[inset_0_1px_0_rgb(255_255_255/0.16),inset_0_-1px_0_rgb(0_0_0/0.2),0_1px_2px_rgb(0_0_0/0.14)] transition-[scale] duration-200 active:scale-[0.97]"
    >
      {/* A slow sheen crosses it on hover. */}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-[linear-gradient(90deg,transparent,rgb(255_255_255/0.14),transparent)] opacity-0 transition-[translate,opacity] duration-700 ease-out group-hover:translate-x-[300%] group-hover:opacity-100" />
      Try it in the playground
      <span className="grid size-7 place-items-center rounded-full bg-[color-mix(in_oklab,var(--background)_14%,transparent)] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] transition-[background-color] duration-300 group-hover:bg-[color-mix(in_oklab,var(--background)_22%,transparent)]">
        <svg aria-hidden viewBox="0 0 14 14" className="try-arrow size-[13px] overflow-visible" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
          <path className="try-shaft" d="M7 2.25v8.5" vectorEffect="non-scaling-stroke" />
          <path className="try-head" d="M3.25 7.25 7 11l3.75-3.75" vectorEffect="non-scaling-stroke" />
        </svg>
      </span>
    </a>
  );
}

/** What the button's doing on the stage, as a two-part tag: a bubble that's whole, going, or gone, then the line. */
function Status({ status, left, finish }: { status: Status; left: number; finish: Finish }) {
  const [head, ...tail] = lineFor(status, left, finish).split(". ");
  const rest = tail.join(". ");
  const live = status === "armed";
  const gone = status === "armed" || status === "fired";
  return (
    <p aria-live="polite" className="pill inline-flex h-8 items-center pr-3 pl-1 text-[12.5px] leading-none">
      <span className="relative grid size-6 place-items-center">
        <Bub c={finish.swatch} size={14} className={cn("transition-[scale,opacity,--c] duration-500 ease-[cubic-bezier(0.3,1.5,0.5,1)]", gone ? "scale-50 opacity-0" : status === "popping" || status === "finishing" ? "scale-90" : "scale-100")} />
        <span style={{ color: finish.accent }} className={cn("absolute inset-0 grid place-items-center transition-[opacity,scale] duration-300", gone ? "scale-100 opacity-100" : "scale-75 opacity-0")}>
          <CreaseMark size={12} />
        </span>
        {live ? <span className="absolute inset-[5px] animate-[pulse-accent_1.4s_ease-in-out_infinite] rounded-full" /> : null}
      </span>
      <span className="ml-1.5 flex h-[18px] items-center overflow-hidden">
        <span key={status + left} className="rise !flex items-center gap-2 whitespace-nowrap">
          <span className="font-medium text-foreground">{head}</span>
          {rest ? (
            <>
              <span aria-hidden className="h-3 w-px bg-line" />
              <span className="text-subtle">{rest}</span>
            </>
          ) : null}
        </span>
      </span>
    </p>
  );
}

/** The name, what it is in a sentence, the way in, and the numbers that matter. */
function Intro({ status, left, finish, mine }: { status: Status; left: number; finish: Finish; mine: number }) {
  const busy = status === "popping" || status === "finishing";
  const stats: { label: string; value: ReactNode; unit?: string; note: ReactNode; live?: boolean }[] = [
    { label: "Pops to unlock", value: "3", note: "Then the rest burst on their own" },
    { label: "Rewraps in", value: "1.6", unit: "s", note: "After every press" },
    { label: "Finishes", value: "6", note: "Blue glass to pearl" },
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
      note: mine === 0 ? "Go on, pop one up there" : "This visit, and counting",
    },
  ];
  const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
  return (
    <>
      <Row inner="px-5 pt-10 pb-11 sm:px-10 sm:pt-14 sm:pb-14">
        <div data-reveal style={d(60)} className="flex flex-wrap items-center justify-between gap-3">
          <Featured />
          <Status status={status} left={left} finish={finish} />
        </div>
        <h1 data-reveal style={d(140)} className="hero-title mt-8 w-fit pb-1 text-[42px] leading-[0.95] font-semibold tracking-[-0.052em] text-balance sm:text-[60px]">
          Bubble Wrap Button
        </h1>
        <p data-reveal style={d(220)} className="mt-5 max-w-[540px] text-[16px] leading-[26px] text-pretty text-subtle">
          A confirm button that comes wrapped. Pop three bubbles and the rest burst in a wave, the wrap comes off, and only then will it press.{" "}
          <span className="text-muted">Satisfying on purpose, and very hard to hit by accident.</span>
        </p>
        <div data-reveal style={d(300)} className="mt-8 grid grid-cols-[1fr_auto] items-center gap-2 sm:flex sm:flex-wrap">
          <TryIt />
          <div className="flex sm:order-2">
            <Pill href={REPO}>Source</Pill>
          </div>
          <div className="col-span-2 min-w-0 sm:order-1">
            <InstallChip />
          </div>
        </div>
        <ul data-reveal style={d(380)} aria-label="Built with" className="mt-9 flex flex-wrap items-center gap-1.5">
          {["React 19", "Tailwind CSS 4", "Motion", "shadcn registry", "MIT"].map((t) => (
            <li key={t} className="rounded-full px-2 py-[3px] font-mono text-[10.5px] text-faint shadow-[inset_0_0_0_1px_var(--line)]">
              {t}
            </li>
          ))}
        </ul>
      </Row>
      <Row label="At a glance" inner="grid grid-cols-2 sm:grid-cols-4 [&>*]:border-line max-sm:[&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(2)]:border-r">
        {stats.map((s, i) => (
          <div key={s.label} data-reveal style={d(440 + i * 60)} className="relative flex flex-col px-5 pt-5 pb-5 sm:px-6">
            <p className={cn("flex items-center gap-1.5 text-[12px] font-medium transition-colors duration-300", s.live && busy ? "text-accent" : "text-muted")}>
              <span className="font-mono text-[10px] text-faint tabular-nums">0{i + 1}</span>
              {s.label}
            </p>
            <div className="mt-5 flex h-9 items-baseline text-[34px] leading-none font-semibold tracking-[-0.045em]">
              {s.value}
              {s.unit ? <span className="ml-1 text-[15px] font-medium tracking-normal text-subtle">{s.unit}</span> : null}
            </div>
            <p className="mt-2.5 text-[12px] leading-[17px] text-faint">{s.note}</p>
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
        <div className="mb-3 flex items-center gap-3">
          <span className="text-[12px] text-subtle">Using</span>
          <Segmented label="Package manager" value={pm} onChange={setPm} options={MANAGERS.map((m) => ({ value: m, label: m }))} />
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
                    <SwapIcon icon={ArrowRightIcon} dir="right" size={11} className="-rotate-45 text-subtle transition-colors group-hover:text-foreground" />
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
    <div className={cn("flex min-h-[54px] min-w-0 flex-col items-stretch gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3 sm:py-2.5 sm:px-5", className)}>
      <label htmlFor={htmlFor} className="shrink-0 text-[11.5px] font-medium text-subtle sm:w-[88px] sm:text-[12.5px]">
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
  const start = useRef(performance.now());
  const next = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);
  const wide = useMedia("(min-width: 480px)");
  useEffect(() => {
    if (!wide && width === 384) setWidth(320);
  }, [wide, width]);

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
          <span className="grid transition-transform duration-700 ease-[cubic-bezier(0.3,1.3,0.5,1)] group-hover:-rotate-[50deg]">
            <span className="grid transition-transform duration-700 ease-[cubic-bezier(0.3,1.3,0.5,1)]" style={{ transform: `rotate(${spin * -360}deg)` }}>
              <Icon icon={RefreshIcon} size={13} />
            </span>
          </span>
          {changed ? "Reset" : "Fresh sheet"}
        </button>
      }
    >
      {/* Everything in here takes the colour of the button you're building. */}
      <div className="pg-tint" style={{ "--accent": finish.accent } as CSSProperties}>
      <Row inner="relative">
        {/* The bench, with every control in view under it. */}
        <div className="relative flex h-[260px] flex-col items-center justify-center overflow-hidden border-b border-line sm:h-[290px]" style={{ backgroundColor: "var(--mat)" }}>
          <Surface kind={surface} />

          <div className="absolute inset-x-5 top-4 z-10 flex items-start justify-between gap-3 sm:inset-x-8">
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

          <div className="relative flex flex-col items-center">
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
              <div className="-ml-1.5">
                <FinishPicker value={tone} onChange={(f) => setTone(f.tone)} size={18} hint={false} />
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
      </div>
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

function MiniButton({ children, clear, label = "Delete" }: { children?: ReactNode; clear?: boolean; label?: string }) {
  return (
    <g>
      <rect x="40" y="40" width="100" height="22" rx="6" style={{ fill: "var(--accent)" }} />
      <rect x="40" y="40" width="100" height="22" rx="6" fill="url(#hiw-shine)" />
      <rect x="40.4" y="40.4" width="99.2" height="21.2" rx="5.6" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="0.8" />
      {/* The label, there all along, read through the wrap until it comes off. */}
      <text x="90" y="53.2" textAnchor="middle" fontSize="7" fontWeight="600" fill="#fff" fillOpacity={clear ? 1 : 0.45} className="font-sans">
        {label}
      </text>
      {children}
    </g>
  );
}

function Dome({ x, y, className, style }: { x: number; y: number; className?: string; style?: CSSProperties }) {
  return <circle cx={x} cy={y} r={2.35} fill="url(#bw-glass)" className={className} style={{ transformBox: "fill-box", transformOrigin: "center", ...style }} />;
}

function Scene({ step }: { step: number }) {
  return (
    <svg viewBox="36 36 108 30" className="h-full w-full overflow-visible" aria-hidden>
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

/** What the little app says about the button, beat by beat. */
const HIW_CHIP: [string, string][] = [
  ["3 pops to go", "var(--subtle)"],
  ["Unwrapping", "var(--accent)"],
  ["Armed", "oklch(0.68 0.15 150)"],
  ["Wrapped again", "var(--subtle)"],
];

/**
 * A made-up app's "delete this project?" dialog, with the button doing its thing in the corner,
 * a chip saying where it's up to, and a toast when the action goes through.
 */
function HiwDialog({ at, k }: { at: number; k: string }) {
  const [chip, tint] = HIW_CHIP[at];
  return (
    <div className="relative w-full max-w-[370px]">
      <div className="hiw-card overflow-hidden rounded-[14px] bg-field shadow-[0_0_0_1px_var(--line),0_18px_40px_-18px_rgb(0_0_0/0.45),0_2px_6px_-2px_rgb(0_0_0/0.12)]">
        {/* Window bar. */}
        <div className="flex items-center gap-1.5 border-b border-line px-3 py-2">
          <span className="size-[7px] rounded-full bg-[oklch(0.68_0.18_25)]" />
          <span className="size-[7px] rounded-full bg-[oklch(0.8_0.15_80)]" />
          <span className="size-[7px] rounded-full bg-[oklch(0.72_0.15_150)]" />
          <span className="mx-auto rounded-[5px] bg-well px-2 py-[1px] font-mono text-[9.5px] text-faint">moonbase.app/settings</span>
          <span className="w-[29px]" />
        </div>
        <div className="p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-[color-mix(in_oklab,oklch(0.62_0.2_25)_14%,transparent)] text-[oklch(0.62_0.2_25)]">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 002 2h7a2 2 0 002-2l1-12M9 7V4.5A1.5 1.5 0 0110.5 3h3A1.5 1.5 0 0115 4.5V7" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className="text-[13px] leading-[17px] font-semibold tracking-[-0.01em]">Delete Moonbase?</p>
              <p className="mt-1 text-[11.5px] leading-[16px] text-subtle">24 deploys and 3 domains go with it. There's no undo.</p>
            </div>
          </div>
          {/* A field to type the name into, already filled. */}
          <div className="mt-3 flex h-7 items-center rounded-[7px] bg-well px-2.5 font-mono text-[10.5px] text-muted shadow-[inset_0_0_0_1px_var(--line)]">
            moonbase<span className="hiw-caret ml-px h-3 w-px bg-foreground/60" />
          </div>
          <div className="mt-3.5 flex items-center gap-2">
            <span key={at} className="rise inline-flex items-center gap-1.5 font-mono text-[10px]" style={{ color: tint }}>
              <span className="size-[5px] rounded-full" style={{ background: tint }} />
              {chip}
            </span>
            <span className="ml-auto rounded-[7px] px-2.5 py-[6px] text-[11.5px] font-medium text-subtle shadow-[inset_0_0_0_1px_var(--line)]">Cancel</span>
            <span key={k} className="finish-in block h-[38px] w-[136px]">
              <Scene step={at} />
            </span>
          </div>
        </div>
      </div>
      {/* The toast that says it went through. */}
      {at === 2 ? (
        <div key={k} className="hiw-toast absolute -bottom-4 left-1/2 flex items-center gap-2 rounded-full bg-foreground py-1.5 pr-3 pl-2 text-[11px] font-medium whitespace-nowrap text-background shadow-[0_8px_20px_-8px_rgb(0_0_0/0.5)]">
          <span className="grid size-4 place-items-center rounded-full bg-[oklch(0.68_0.15_150)] text-white">
            <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6.2l2.2 2.2 4.8-5" /></svg>
          </span>
          Moonbase deleted
        </div>
      ) : null}
    </div>
  );
}

/**
 * The four beats on one stage, with the list of them beside it. It plays through on its own; pick
 * a beat and it shows that one and carries on from there; pop the button up top and it follows you.
 */
function HowItWorks({ status }: { status: Status }) {
  const ref = useRef<HTMLDivElement>(null);
  const [auto, setAuto] = useState(0);
  const [seen, setSeen] = useState(false);
  const [held, setHeld] = useState(false);
  const [round, setRound] = useState(0);
  const still = useMedia("(prefers-reduced-motion: reduce)");
  const following = AT[status] !== undefined;
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  const playing = seen && !following && !held && !still;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => setAuto((a) => (a + 1) % STEPS.length), STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, auto, round]);
  const at = following ? AT[status]! : auto;
  const pick = (i: number) => {
    setAuto(i);
    setRound((r) => r + 1);
  };

  return (
    <Section id="how" title="How it works" note={following ? "following your button up top" : "four beats, about two seconds"}>
      <Row inner="grid sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div
          ref={ref}
          onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          className="hiw relative h-[300px] overflow-hidden border-line max-sm:border-b sm:h-auto sm:min-h-[340px] sm:border-r"
          data-on="true"
          style={{ backgroundColor: "var(--mat)" }}
        >
          <div aria-hidden className="lattice absolute inset-0 opacity-70" style={{ maskImage: FEATHER, WebkitMaskImage: FEATHER }} />
          <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse 50% 45% at 50% 52%, var(--pool), transparent 80%)" }} />
          <p className="absolute top-4 left-5 z-10 font-mono text-[11px] text-subtle tabular-nums sm:left-6">
            <span key={at} className="rise text-foreground">0{at + 1}</span> / 04
          </p>
          <div className="absolute inset-0 grid place-items-center px-5 pt-6 sm:px-10">
            <HiwDialog at={at} k={`${at}-${round}`} />
          </div>
        </div>
        <ol
          className="grid content-start"
          onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
          onPointerLeave={() => setHeld(false)}
        >
          {STEPS.map(([title, text], i) => {
            const on = i === at;
            return (
              <li key={title} className="border-line [&+&]:border-t">
                <button
                  type="button"
                  aria-current={on ? "step" : undefined}
                  onClick={() => pick(i)}
                  className="group/s relative grid w-full grid-cols-[28px_minmax(0,1fr)] px-5 py-4 text-left sm:px-6"
                >
                  <span className={cn("pt-px font-mono text-[11px] tabular-nums transition-colors duration-300", on ? "text-accent" : "text-faint group-hover/s:text-subtle")}>0{i + 1}</span>
                  <span>
                    <span className={cn("block text-[14px] leading-[19px] font-semibold tracking-[-0.015em] transition-colors duration-300", on ? "text-foreground" : "text-subtle group-hover/s:text-muted")}>{title}</span>
                    <span className={cn("grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
                      <span className="overflow-hidden">
                        <span className="block pt-1.5 text-[13px] leading-[20px] text-pretty text-subtle">{text}</span>
                      </span>
                    </span>
                  </span>
                  {/* How long this beat has left, while it plays on its own. */}
                  <span aria-hidden className="absolute inset-x-5 bottom-0 h-px overflow-hidden sm:inset-x-6">
                    {on ? (
                      <span
                        key={`${auto}-${round}-${following}`}
                        className={cn("block h-full origin-left", following ? "bg-accent" : "bg-foreground/50")}
                        style={playing ? { animation: `hiw-bar ${STEP_MS}ms linear both` } : { scale: following ? "1 1" : "0 1" }}
                      />
                    ) : null}
                  </span>
                </button>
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
      <div className="mt-3 grid gap-1.5 font-mono text-[12.5px]">{children}</div>
    </div>
  );
}

function FLink({ href, icon, children }: { href: string; icon?: IconSvgElement; children: ReactNode }) {
  return (
    <a href={href} {...away(href)} className="group/f flex w-fit items-center gap-2 transition-colors duration-200 hover:text-foreground">
      {icon ? (
        <span className="grid size-[22px] place-items-center rounded-[7px] bg-well text-subtle shadow-[inset_0_0_0_1px_var(--line)] transition-[color,rotate,scale] duration-500 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover/f:-rotate-[8deg] group-hover/f:scale-110 group-hover/f:text-foreground">
          <Icon icon={icon} size={12} />
        </span>
      ) : null}
      <span className="underline decoration-line underline-offset-4 transition-[text-decoration-color] duration-200 group-hover/f:decoration-[var(--accent)]">{children}</span>
      <SwapIcon icon={ArrowRightIcon} dir="right" size={11} className="-ml-0.5 -rotate-45 text-faint opacity-0 transition-opacity duration-200 group-hover/f:opacity-100" />
    </a>
  );
}

/** Bits of confetti on the press board: x%, y%, turn, colour, width, height. */
const CONFETTI: [number, number, number, string, number, number][] = [
  [18, 64, 20, "var(--accent)", 7, 3],
  [30, 82, -35, "oklch(0.8 0.15 80)", 4, 4],
  [44, 22, 60, "oklch(0.7 0.17 20)", 6, 3],
  [62, 78, -10, "var(--accent)", 3, 3],
  [76, 34, 45, "oklch(0.72 0.14 160)", 7, 3],
  [86, 62, -60, "oklch(0.8 0.15 80)", 5, 3],
  [10, 40, 30, "oklch(0.72 0.14 160)", 3, 3],
  [54, 90, 75, "oklch(0.7 0.17 20)", 6, 2.5],
  [91, 20, 15, "var(--accent)", 4, 4],
  [36, 12, -45, "oklch(0.8 0.15 80)", 6, 2.5],
];

/**
 * The name, large and faint. A lens of light follows the pointer across it: the letters under it
 * brighten and turn to blue glass at its centre, and swell a touch, most at the centre. Press a
 * letter and it pops, flat, then blows back up.
 */
function Wordmark() {
  const ref = useRef<HTMLDivElement>(null);
  const word = [..."Bubble Wrap"];
  const pos = useRef({ x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 });
  const level = useRef<number[]>(word.map(() => 0));
  const frame = useRef(0);
  // Where each letter sits in the row, so the lens lines up across all of them.
  useLayoutEffect(() => {
    const el = ref.current!;
    const place = () =>
      el.querySelectorAll<HTMLElement>(".wm-ch").forEach((c) => {
        c.style.setProperty("--ox", `${c.offsetLeft}px`);
        c.style.setProperty("--oy", `${c.offsetTop}px`);
      });
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const step = () => {
    const el = ref.current;
    if (!el) return;
    const p = pos.current;
    // The lens trails the pointer a little, so it glides rather than sticks.
    p.x += (p.tx - p.x) * 0.18;
    p.y += (p.ty - p.y) * 0.18;
    p.on += (p.ton - p.on) * 0.1;
    el.style.setProperty("--x", `${p.x.toFixed(1)}px`);
    el.style.setProperty("--y", `${p.y.toFixed(1)}px`);
    el.style.setProperty("--on", p.on.toFixed(3));
    let moving = Math.abs(p.tx - p.x) > 0.3 || Math.abs(p.ty - p.y) > 0.3 || Math.abs(p.ton - p.on) > 0.004;
    el.querySelectorAll<HTMLElement>(".wm-ch").forEach((c, i) => {
      const mid = c.offsetLeft + c.offsetWidth / 2;
      const d = (p.x - mid) / Math.max(48, c.offsetWidth * 1.3);
      const want = Math.exp(-d * d) * p.on;
      level.current[i] += (want - level.current[i]) * 0.14;
      if (Math.abs(want - level.current[i]) > 0.003) moving = true;
      c.style.setProperty("--p", level.current[i].toFixed(3));
    });
    frame.current = moving ? requestAnimationFrame(step) : 0;
  };
  const kick = () => {
    if (!frame.current) frame.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const pop = (e: MouseEvent<HTMLSpanElement>) => {
    const c = e.currentTarget;
    if (c.dataset.popped !== undefined) return;
    c.dataset.popped = "";
    sounds.pop(0.9 + Math.random() * 0.3, 0);
    window.setTimeout(() => delete c.dataset.popped, 1400);
  };
  return (
    <div
      ref={ref}
      aria-hidden
      onPointerMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        const p = pos.current;
        p.tx = e.clientX - r.left;
        p.ty = e.clientY - r.top;
        if (p.ton === 0) {
          p.x = p.tx;
          p.y = p.ty;
        }
        p.ton = 1;
        kick();
      }}
      onPointerLeave={() => {
        pos.current.ton = 0;
        kick();
      }}
      className="wordmark relative flex justify-center overflow-hidden px-2 pt-9 pb-4 text-[clamp(52px,14.6vw,118px)] leading-[0.92] font-semibold tracking-[-0.055em] whitespace-nowrap select-none"
    >
      {/* The light itself, a soft pool on the paper behind the letters. */}
      <span aria-hidden className="wm-pool" />
      {word.map((ch, i) =>
        ch === " " ? (
          <span key={i} className="w-[0.22em]" />
        ) : (
          <span key={i} className="wm-ch" onClick={pop}>
            <span className="wm-base">{ch}</span>
            <span className="wm-lit">{ch}</span>
            <span className="wm-fill">
              {ch}
            </span>
          </span>
        ),
      )}
    </div>
  );
}

/** Other things I've made, with their link-preview pictures. */
const ALSO = [
  { name: "Safety Match", kind: "Button", href: "https://safety-match.vercel.app", image: "https://safety-match.vercel.app/og.png", focus: "92% 45%", text: "Strike it along the box before it works." },
  { name: "Tamper Seal", kind: "Button", href: "https://tamper-seal-button.vercel.app", image: "https://tamper-seal-button.vercel.app/og.png", focus: "4% 36%", text: "Sealed shut until you peel the tape." },
  { name: "Hedwig at Home", kind: "Button", href: "https://hedwig-at-home.vercel.app", image: "https://hedwig-at-home.vercel.app/og.jpg", focus: "77% 32%", text: "An owl flies off with your invite and brings back the answer." },
];

const SOCIALS = [
  { href: X, icon: XComIcon, label: "X", tip: "Come say hi, I don't bite", wiggle: "group-hover/s:-rotate-[14deg]" },
  { href: "https://github.com/dhruxvsharma", icon: GithubIcon, label: "GitHub", tip: "Go on, steal my code", wiggle: "group-hover/s:rotate-[12deg]" },
  { href: LINKEDIN, icon: LinkedinIcon, label: "LinkedIn", tip: "Hire me before someone else does", wiggle: "group-hover/s:-translate-y-[2px] group-hover/s:scale-110" },
];

/**
 * My name, which falls apart if you touch it: the letters drop off the line, tumble, bounce on the
 * bottom of the card and lie there in a heap for a moment, then hop back into place one at a time.
 */
function Name() {
  const ref = useRef<HTMLSpanElement>(null);
  const busy = useRef(false);
  const fall = () => {
    const el = ref.current!;
    if (busy.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    busy.current = true;
    const card = el.closest(".author")!.getBoundingClientRect();
    const letters = [...el.querySelectorAll<HTMLElement>(".name-ch")];
    let left = letters.length;
    letters.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const floor = card.bottom - 10 - r.bottom;
      const dx = (Math.random() - 0.5) * 46 + (i - letters.length / 2) * 1.5;
      const spin = (Math.random() - 0.5) * 140;
      const drop = 620 + Math.random() * 160;
      const hold = 650 + i * 55;
      const back = 480;
      const total = drop + hold + back;
      const at = (ms: number) => ms / total;
      const a = c.animate(
        [
          { transform: "translate(0,0) rotate(0deg)", offset: 0, easing: "cubic-bezier(0.3, 0, 0.3, 0)" },
          { transform: `translate(${dx * 0.1}px,-6px) rotate(${spin * 0.05}deg)`, offset: at(90), easing: "cubic-bezier(0.5, 0, 1, 0.6)" },
          // Down it goes, gathering speed, and lands.
          { transform: `translate(${dx * 0.75}px,${floor}px) rotate(${spin * 0.7}deg)`, offset: at(drop * 0.62), easing: "cubic-bezier(0, 0.5, 0.5, 1)" },
          // A bounce, then a smaller one.
          { transform: `translate(${dx * 0.9}px,${floor - 16}px) rotate(${spin * 0.88}deg)`, offset: at(drop * 0.78), easing: "cubic-bezier(0.5, 0, 1, 0.5)" },
          { transform: `translate(${dx}px,${floor}px) rotate(${spin}deg)`, offset: at(drop * 0.9), easing: "cubic-bezier(0, 0.5, 0.5, 1)" },
          { transform: `translate(${dx}px,${floor - 4}px) rotate(${spin}deg)`, offset: at(drop * 0.95), easing: "cubic-bezier(0.5, 0, 1, 0.5)" },
          { transform: `translate(${dx}px,${floor}px) rotate(${spin}deg)`, offset: at(drop) },
          // Lies there.
          { transform: `translate(${dx}px,${floor}px) rotate(${spin}deg)`, offset: at(drop + hold), easing: "cubic-bezier(0.3, 0, 0.6, 1)" },
          // Hops home in an arc, a little past, and settles.
          { transform: `translate(${dx * 0.45}px,${Math.min(-14, floor * 0.2 - 24)}px) rotate(${spin * 0.3}deg)`, offset: at(drop + hold + back * 0.5), easing: "cubic-bezier(0.4, 0, 0.6, 1)" },
          { transform: "translate(0,2px) rotate(0deg)", offset: at(drop + hold + back * 0.85) },
          { transform: "translate(0,0) rotate(0deg)", offset: 1 },
        ],
        { duration: total, delay: i * 28 },
      );
      a.onfinish = () => {
        if (--left === 0) busy.current = false;
      };
    });
  };
  return (
    <span
      ref={ref}
      onPointerEnter={(e) => e.pointerType === "mouse" && fall()}
      onClick={fall}
      aria-label="Dhruv Sharma"
      className="name relative z-10 block w-fit cursor-pointer whitespace-nowrap text-[17px] leading-6 font-semibold tracking-[-0.025em]"
    >
      {[..."Dhruv Sharma"].map((ch, i) => (
        <span key={i} aria-hidden className="name-ch inline-block will-change-transform">
          {ch === " " ? "\u00a0" : ch}
        </span>
      ))}
    </span>
  );
}

/** Who made it: a face, a line, where to find me, and a signature. */
function AuthorCard() {
  return (
    <div className="author group/a surface relative overflow-hidden rounded-[18px] p-5 sm:p-6">
      {/* A patch of wrap in the corner, as on the stage. It drifts in a touch when you come over. */}
      <div
        aria-hidden
        className="lattice absolute -top-8 -right-8 h-44 w-72 opacity-90 transition-[translate,opacity] duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/a:-translate-x-3 group-hover/a:translate-y-2 group-hover/a:opacity-100"
        style={{ maskImage: "radial-gradient(ellipse at 100% 0, #000, transparent 70%)", WebkitMaskImage: "radial-gradient(ellipse at 100% 0, #000, transparent 70%)" }}
      />
      <div className="relative flex items-start justify-between">
        <p className="font-mono text-[10.5px] tracking-[0.06em] text-subtle uppercase">Made by</p>
        <span aria-hidden className="signature -mt-1 -rotate-[5deg] font-hand text-[28px] leading-none font-medium">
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
          className="size-[52px] rounded-full bg-well shadow-[0_0_0_3px_var(--field),0_0_0_4px_var(--line),0_6px_16px_-6px_rgb(16_24_40/0.3)] transition-[rotate,scale] duration-500 ease-[cubic-bezier(0.3,1.5,0.5,1)] group-hover/a:-rotate-[6deg] group-hover/a:scale-[1.04]"
        />
        <div className="min-w-0 flex-1">
          <Name />
          <p className="mt-1 text-[13.5px] leading-5 text-subtle">UX and product designer learning design engineering, with a soft spot for interfaces you can feel.</p>
        </div>
        <div className="flex items-center gap-1.5 max-sm:basis-full max-sm:border-t max-sm:border-line max-sm:pt-4">
          {SOCIALS.map((s) => (
            <Tip key={s.label} content={s.tip} fun>
              <a href={s.href} {...away(s.href)} aria-label={s.label} className="group/s chip w-9 justify-center !px-0 !h-9">
                <Icon icon={s.icon} size={15} className={cn("transition-[rotate,translate,scale] duration-500 ease-[cubic-bezier(0.3,1.6,0.5,1)]", s.wiggle)} />
              </a>
            </Tip>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Another thing I've made, with its link-preview picture. */
function AlsoCard({ name, kind, href, image, text }: Omit<(typeof ALSO)[number], "focus">) {
  return (
    <a href={href} {...away(href)} className="group/also surface surface-link flex items-center rounded-[16px] p-1.5 sm:flex-col sm:items-stretch">
      <span className="relative block aspect-[1200/630] w-[44%] shrink-0 overflow-hidden rounded-[11px] bg-well shadow-[inset_0_0_0_1px_var(--line)] sm:w-auto">
        <img src={image} alt="" loading="lazy" className="size-full object-cover transition-[scale] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/also:scale-[1.03]" />
        <span aria-hidden className="absolute inset-0 rounded-[11px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]" />
      </span>
      <span className="flex min-w-0 flex-1 items-start justify-between gap-2 px-3 py-1 max-sm:pr-1 sm:px-2.5 sm:pt-3 sm:pb-2.5">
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
          <FLink href={`${REPO}/issues`} icon={ChatIcon}>Open an issue</FLink>
          <FLink href={X} icon={XComIcon}>Message me on X</FLink>
          <FLink href={LINKEDIN} icon={LinkedinIcon}>Or on LinkedIn</FLink>
        </Cell>
      </Row>
      {/* The feature: a word about it, and the badge, exactly as Vibrant Design issues it, taped up
          on a little board with the confetti still on the floor. */}
      <Row inner="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div data-reveal className="flex flex-col justify-center px-5 py-8 sm:px-8 sm:py-10">
          <p className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.07em] text-subtle uppercase">
            <Icon icon={AwardMedalIcon} size={12} className="text-accent" />
            A small win
          </p>
          <h3 className="mt-3 text-[20px] leading-[26px] font-semibold tracking-[-0.025em] text-balance">Featured on Vibrant Design</h3>
          <p className="mt-2 max-w-[330px] text-[13.5px] leading-[21px] text-pretty text-subtle">
            The Bubble Wrap Button made it onto the feed. Not bad for a button you have to unwrap before it does anything.
          </p>
          <div className="mt-5 grid gap-1.5 font-mono text-[12.5px]">
            <FLink href={FEATURE} icon={LinkSlantIcon}>
              Read the feature
            </FLink>
            <FLink href="#playground" icon={WaterDropletIcon}>
              Pop one yourself
            </FLink>
          </div>
        </div>
        <div className="press-board relative grid min-h-[250px] place-items-center overflow-hidden border-line max-sm:border-t sm:min-h-[280px] sm:border-l" style={{ backgroundColor: "var(--mat)" }}>
          <div aria-hidden className="lattice absolute inset-0 opacity-70" style={{ maskImage: FEATHER, WebkitMaskImage: FEATHER }} />
          <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse 50% 45% at 50% 52%, var(--pool), transparent 80%)" }} />
          {/* Confetti, still settling. */}
          <div aria-hidden className="absolute inset-0">
            {CONFETTI.map((c, i) => (
              <i key={i} className="press-bit" style={{ left: `${c[0]}%`, top: `${c[1]}%`, rotate: `${c[2]}deg`, "--c": c[3], "--i": i, width: c[4], height: c[5] } as CSSProperties} />
            ))}
          </div>
          {/* The note, scribbled next to it. */}
          <div aria-hidden className="press-note absolute top-5 left-5 -rotate-[7deg] text-accent sm:top-7 sm:left-7">
            <span className="block font-hand text-[21px] leading-[19px] font-semibold whitespace-pre">{"we made\nthe feed!"}</span>
            <svg viewBox="0 0 80 14" className="mt-0.5 h-3 w-[78px] overflow-visible" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round">
              <path className="press-draw" d="M2 8 C 14 3, 22 12, 34 7 S 56 3, 76 6" />
            </svg>
            <svg viewBox="0 0 60 40" className="mt-0.5 ml-10 h-9 w-[52px] overflow-visible" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round">
              <path className="press-draw" style={{ animationDelay: "300ms" }} d="M4 3 C 8 20, 24 30, 48 31 M41 26 L48 31 L41 36" />
            </svg>
          </div>
          {/* Scribbled stars and sparkles around the badge. */}
          <svg aria-hidden viewBox="0 0 24 24" className="press-star absolute top-[22%] right-[12%] size-7 text-[oklch(0.8_0.15_80)]" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinejoin="round">
            <path d="M12 2.8l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" />
          </svg>
          <svg aria-hidden viewBox="0 0 24 24" className="press-star absolute bottom-[16%] left-[14%] size-5 text-accent" style={{ animationDelay: "-1.4s" }} fill="currentColor">
            <path d="M12 2.8l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z" />
          </svg>
          {[
            ["top-[30%] left-[24%]", "0s", 10],
            ["bottom-[24%] right-[20%]", "-0.9s", 13],
            ["top-[16%] right-[34%]", "-1.7s", 8],
          ].map(([at, delay, size], i) => (
            <svg key={i} aria-hidden viewBox="0 0 20 20" className={cn("press-spark absolute text-subtle", at as string)} style={{ animationDelay: delay as string, width: size as number, height: size as number }} fill="currentColor">
              <path d="M10 0c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10C5.2 9.4 9.4 5.2 10 0z" />
            </svg>
          ))}
          {/* A round sticker slapped on the corner. */}
          <svg aria-hidden viewBox="0 0 100 100" className="press-sticker absolute right-[9%] bottom-[12%] size-[68px] sm:right-[13%]">
            <defs>
              <path id="press-ring" d="M50 50 m-35 0 a35 35 0 1 1 70 0 a35 35 0 1 1 -70 0" />
            </defs>
            <circle cx="50" cy="50" r="47" style={{ fill: "var(--accent)" }} />
            <circle cx="50" cy="50" r="42" fill="none" stroke="#fff" strokeOpacity="0.35" strokeDasharray="2 3" />
            <text fontSize="8.5" fontWeight="700" fill="#fff" className="font-mono">
              <textPath href="#press-ring" textLength="216" lengthAdjust="spacing">FEATURED · 2026 · FEATURED · 2026 · </textPath>
            </text>
            <path d="M50 37l3.9 8.3 9 1-6.7 6.2 1.8 8.9L50 57l-8 4.4 1.8-8.9-6.7-6.2 9-1z" fill="#fff" />
          </svg>
          <div className="press-pin relative">
            <span aria-hidden className="press-tape -top-2 -left-4 -rotate-[28deg]" />
            <span aria-hidden className="press-tape -right-4 -bottom-2 -rotate-[28deg]" />
            <span aria-hidden className="absolute inset-x-[8%] -bottom-[4px] h-[12px] rounded-full blur-[6px]" style={{ background: "var(--contact)" }} />
            <a href="https://vibrant.design/feed/azw03x8-glowing-confirm-button" target="_blank" title="Featured on Vibrant Design">
              <img
                src="https://vibrant.design/badges/brand-blue.svg"
                alt="Featured on Vibrant Design"
                width="192"
                height="54"
                style={{ width: "192px", height: "54px" }}
              />
            </a>
          </div>
        </div>
      </Row>
      <Row className="border-b-0">
        <Wordmark />
        <div className="flex h-12 items-center justify-between border-t border-line px-5 text-[12.5px] text-subtle sm:px-8">
          <span>
            © 2026{" "}
            <a href="https://dhruxv.framer.website/" target="_blank" rel="me noopener" className="underline decoration-line underline-offset-4 transition-colors duration-200 hover:text-foreground">
              Dhruv Sharma
            </a> · MIT licensed
          </span>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0 })}
            className="group inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-[color,background-color] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] hover:text-foreground"
          >
            Back to top
            <SwapIcon icon={ArrowUpIcon} dir="up" size={12} />
          </button>
        </div>
      </Row>
    </footer>
  );
}

/* ------------------------------------------------------------------ header */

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
              <PanelCards items={ALSO.map((a) => ({ href: a.href, title: a.name, text: a.text, icon: <img src={a.image} alt="" style={{ objectPosition: a.focus, transformOrigin: a.focus }} /> }))} />
            </>
          }
          right={
            <PanelGrid
              title="Elsewhere"
              links={[
                { href: REPO, label: "Source", icon: <Icon icon={GithubIcon} size={12} /> },
                { href: REGISTRY, label: "Registry", icon: <Icon icon={Package01Icon} size={12} /> },
                { href: `${REPO}/issues`, label: "Issues", icon: <Icon icon={AlertCircleIcon} size={12} /> },
                { href: `${REPO}/releases`, label: "Releases", icon: <Icon icon={TagIcon} size={12} /> },
                { href: X, label: "X", icon: <Icon icon={XComIcon} size={11} /> },
                { href: LINKEDIN, label: "LinkedIn", icon: <Icon icon={LinkedinIcon} size={12} /> },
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
  return (
    <Notchbar
      className="site-nav"
      brand={{ name: "Bubble Wrap", href: "#top", label: "Bubble Wrap Button, back to the top", mark: <AppIcon popped={popped} className="nb-site-mark" /> }}
      items={NAV}
      linkComponent={SiteLink}
      accent="var(--accent)"
      maxWidth={768}
      extra={
        <>
          <button type="button" onClick={toggle} aria-label={dark ? "Switch to light" : "Switch to dark"} className="nb-icon-btn">
            <span key={String(dark)} className="grid animate-[swap-in_240ms_cubic-bezier(0.22,1,0.36,1)]">
              <Icon icon={dark ? SunIcon : MoonIcon} size={16} />
            </span>
          </button>
          <StarOnGitHub repo="dhruxvsharma/bubble-wrap-button" mark={<Icon icon={GithubIcon} size={16} />} />
        </>
      }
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
      {/* Outside the column, a faint sheet of wrap, feathered off toward the window's edges. */}
      <div aria-hidden className="backdrop">
        <Sheet />
      </div>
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
      <Analytics />
    </div>
  );
}
