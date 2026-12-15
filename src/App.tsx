import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { PikaIcon, type IconSvgElement } from "@pikaicons/react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckTickCircleIcon,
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
  StarIcon,
  StarSolidIcon,
  SunIcon,
  UserIcon,
  XComIcon,
} from "@pikaicons/core-free";
import { BubbleWrapButton, type WrapTone } from "@/components/bubble-wrap-button";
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

/** Which section is in view, for the header. */
function useActive(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        setActive(ids.find((id) => seen.get(id)) ?? null);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [ids]);
  return active;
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
    <span className={cn("grid size-7 shrink-0 place-items-center rounded-[7px] border border-line bg-field text-subtle transition-[color,border-color,translate,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]", className)}>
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

/* The page's mark, the favicon drawn live: six bubbles on a blue tile. They pop along with the
   button on the stage, and come back when a fresh sheet goes on. */
const ICON_DOMES = [
  [32, 32],
  [41.5, 15.6],
  [51, 32],
  [41.5, 48.4],
  [22.5, 48.4],
  [13, 32],
] as const;

function AppIcon({ popped, className }: { popped: number; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={cn("block", className)}>
      <defs>
        <linearGradient id="bw-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f6cf0" />
          <stop offset="1" stopColor="#2d45c4" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#bw-tile)" />
      <rect x="0.5" y="0.5" width="63" height="63" rx="14.5" fill="none" stroke="#fff" strokeOpacity="0.22" />
      {/* The one by the corner was always gone. */}
      <path d="M17.5 14.2l2.6 2 2.2-2.8 2.8 2.4M18.6 18l3.4-1 3 1.2" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
      {ICON_DOMES.map(([x, y], i) => {
        const gone = i < popped;
        return (
          <g key={i}>
            <g className="transition-[opacity,scale] duration-200 ease-out" style={{ transformBox: "fill-box", transformOrigin: "center", opacity: gone ? 0 : 1, scale: gone ? "0.5" : "1" }}>
              <circle cx={x + 0.8} cy={y + 1.2} r={8.6} fill="#0b1650" fillOpacity={0.28} />
              <circle cx={x} cy={y} r={8.6} fill="url(#bw-glass)" />
            </g>
            <path
              d={`M${x - 4.5} ${y - 1.4}l2.6 2 2.2-2.8 2.8 2.4M${x - 3.4} ${y + 2.4}l3.4-1 3 1.2`}
              fill="none"
              stroke="#fff"
              strokeWidth="1.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-opacity duration-300"
              style={{ opacity: gone ? 0.6 : 0 }}
            />
          </g>
        );
      })}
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
        <div className="group flex min-w-0 items-baseline gap-2.5">
          <h2 id={`${id}-title`} className="text-[15px] font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          {note ? <span className="truncate font-mono text-[11.5px] text-subtle max-sm:hidden">{note}</span> : null}
          <Tip content="Link to this section" className="self-center">
            <a
              href={`#${id}`}
              aria-label={`Link to ${title}`}
              className="grid size-6 -translate-x-1 place-items-center rounded-md text-faint opacity-0 transition-[opacity,translate,color,background-color] duration-200 group-hover:translate-x-0 group-hover:opacity-100 hover:bg-well hover:text-foreground focus-visible:translate-x-0 focus-visible:opacity-100"
            >
              <Icon icon={LinkSlantIcon} size={13} />
            </a>
          </Tip>
        </div>
        {aside}
      </Row>
      {children}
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
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-[8px] bg-well p-[2px]">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-6 rounded-[6px] px-2.5 text-[12.5px] font-medium transition-[color,background-color,box-shadow] duration-150",
            o.value === value
              ? "bg-[var(--segment)] text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_0.5px_rgb(0_0_0/0.06)]"
              : "text-subtle hover:bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] hover:text-foreground active:scale-[0.96]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A switch. Its knob stretches while you hold it, the way a real one gives under a thumb. */
function Switch({ id, checked, onChange, label }: { id?: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "group/sw relative h-[18px] w-[30px] shrink-0 rounded-full transition-colors duration-200",
        checked
          ? "bg-foreground hover:bg-[color-mix(in_oklab,var(--foreground)_86%,transparent)]"
          : "bg-[color-mix(in_oklab,var(--foreground)_14%,transparent)] hover:bg-[color-mix(in_oklab,var(--foreground)_22%,transparent)]",
      )}
    >
      <span
        className={cn(
          "absolute top-[2px] h-[14px] w-[14px] rounded-full bg-background shadow-[0_1px_2px_rgb(0_0_0/0.18)] transition-[left,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-active/sw:w-[17px]",
          checked ? "left-[14px] group-active/sw:left-[11px]" : "left-[2px]",
        )}
      />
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
    <Row label="Bubble Wrap Button, live" inner="relative grid h-[380px] place-items-center overflow-hidden sm:h-[440px]">
      <Board />

      <Note className="top-10 left-9 -rotate-[5deg]" arrow="M6 2 C 10 22, 26 32, 52 34 M44 29 L52 34 L45 39">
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
          <div role="radiogroup" aria-label="Finish" className="flex items-center">
            {FINISHES.map((f) => {
              const on = f.tone === finish.tone;
              return (
                <Tip key={f.tone} content={`${f.name} · ${f.note}`}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={`${f.name}, ${f.note}`}
                    onClick={() => onFinish(f)}
                    className="group grid size-6 place-items-center rounded-full"
                  >
                    <span
                      className={cn("block size-[9px] rounded-full transition-[box-shadow,scale] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-125 group-active:scale-90")}
                      style={{
                        background: f.swatch,
                        boxShadow: on ? "0 0 0 2px var(--background), 0 0 0 3px var(--foreground)" : "inset 0 0 0 0.5px color-mix(in oklab, var(--foreground) 25%, transparent)",
                      }}
                    />
                  </button>
                </Tip>
              );
            })}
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
    <Tip content={copied ? "Copied to clipboard" : "Copies the full command, registry URL and all"}>
      <button
        type="button"
        onClick={() => copy(`npx shadcn@latest add ${REGISTRY}`)}
        className="group flex h-9 items-center gap-2.5 rounded-full border border-line bg-field pr-2 pl-4 font-mono text-[12px] text-muted shadow-[0_1px_2px_rgb(0_0_0/0.03)] transition-[border-color,color,box-shadow,scale] duration-200 hover:border-[color-mix(in_oklab,var(--foreground)_24%,transparent)] hover:text-foreground hover:shadow-[0_2px_8px_-3px_rgb(0_0_0/0.12)] active:scale-[0.98]"
      >
        <span>
          <span className="text-subtle">$ </span>npx shadcn add bubble-wrap-button
        </span>
        <span key={String(copied)} className="grid size-6 animate-[swap-in_220ms_cubic-bezier(0.16,1,0.3,1)] place-items-center rounded-full">
          <Icon icon={copied ? CheckTickCircleIcon : CopyIcon} size={13} className={copied ? "text-accent" : "text-subtle transition-colors group-hover:text-foreground"} />
        </span>
        <span className="sr-only">{copied ? "Copied" : "Copy the install command"}</span>
      </button>
    </Tip>
  );
}

/** A quiet link. Its icon leans the way it takes you: down the page, or out to another site. */
function Pill({ href, icon, out, children }: { href: string; icon: IconSvgElement; out?: boolean; children: ReactNode }) {
  return (
    <a
      href={href}
      {...away(href)}
      className="group inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-medium text-muted transition-[color,background-color,scale] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground active:scale-[0.97]"
    >
      {children}
      <Icon
        icon={icon}
        size={13}
        className={cn(
          "text-subtle transition-[translate,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:text-foreground",
          out ? "group-hover:translate-x-px group-hover:-translate-y-px" : "group-hover:translate-y-0.5",
        )}
      />
    </a>
  );
}

/** The name, what it is in a sentence, the way in, and the four numbers that matter. */
function Intro({ status, left, finish, mine }: { status: Status; left: number; finish: Finish; mine: number }) {
  const live = status === "armed";
  const busy = status === "popping" || status === "finishing";
  const stats: { label: string; value: ReactNode; note: ReactNode; live?: boolean }[] = [
    { label: "Size", value: "256 × 48", note: "px, at the least" },
    { label: "Pops to open", value: "3", note: "the rest go on their own" },
    { label: "Fresh sheet", value: "~1.6 s", note: "after each press" },
    {
      label: "Popped here",
      live: true,
      value: (
        <span className="flex items-center gap-3">
          <span className="tabular-nums">{mine}</span>
          {mine > 0 ? (
            <Tip content={mine > 15 ? `${mine} popped; the tally keeps fifteen` : `${mine} ${mine === 1 ? "bubble" : "bubbles"} popped by you, in fives`}>
              <Tally count={mine} />
            </Tip>
          ) : null}
        </span>
      ),
      note: mine === 0 ? "go on, pop one" : "by you, this visit",
    },
  ];
  return (
    <>
      <Row inner="px-5 pt-11 pb-10 sm:px-8 sm:pt-14 sm:pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11.5px] text-subtle">React · Tailwind CSS · Motion</p>
          <p aria-live="polite" className="flex h-7 items-center gap-2 rounded-full border border-line bg-field pr-3 pl-2.5 text-[12.5px] font-medium">
            <span
              className={cn(
                "size-[7px] rounded-full transition-colors duration-300",
                live ? "animate-[pulse-accent_1.4s_ease-in-out_infinite] bg-accent" : busy ? "bg-accent" : status === "fired" ? "bg-foreground" : "bg-faint",
              )}
            />
            {lineFor(status, left, finish)}
          </p>
        </div>
        <h1 className="mt-6 text-[36px] leading-none font-semibold tracking-[-0.045em] sm:text-[44px]">Bubble Wrap Button</h1>
        <p className="mt-4 max-w-[540px] text-[15px] leading-[24px] text-muted">
          A confirm button under a strip of bubble wrap. Pop a few and the rest go on their own, the wrap comes off, and it’s a real button. Press it, and a fresh sheet rolls back on.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-1.5">
          <InstallChip />
          <Pill href="#playground" icon={ArrowDownIcon}>
            Try it
          </Pill>
          <Pill href={REPO} icon={ExternalLinkSquareIcon} out>
            Source
          </Pill>
        </div>
      </Row>
      <Row label="At a glance" inner="grid grid-cols-2 sm:grid-cols-4 [&>*]:border-line max-sm:[&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(2)]:border-r">
        {stats.map((s) => (
          <div key={s.label} className="px-5 py-6 sm:px-8">
            <p className={cn("font-mono text-[10.5px] tracking-[0.07em] uppercase transition-colors duration-300", s.live && busy ? "text-accent" : "text-subtle")}>{s.label}</p>
            <div className="mt-3 flex h-7 items-center text-[24px] leading-none font-semibold tracking-[-0.035em]">{s.value}</div>
            <p className="mt-2 text-[12.5px] text-subtle">{s.note}</p>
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
      note="shadcn, or by hand"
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
type Surface = "grid" | "dots" | "plain";
type Logged = { id: number; name: "onPop" | "onArm" | "onClick"; detail?: string; at: number };
const PRESETS = ["Ship it", "Delete repo", "Publish", "Send", "Generate"];
const SIZES = [12, 14, 18, 22] as const;
const RESETS = [
  { value: 1600, label: "1.6s" },
  { value: 4000, label: "4s" },
  { value: 0, label: "Never" },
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
  surface: "grid" as Surface,
  toast: true,
  log: true,
};

/** The bench's surface: a mat ruled every 8px, a dot grid, or nothing at all. */
const SURFACE: Record<Surface, CSSProperties> = {
  grid: {
    backgroundImage: "linear-gradient(var(--mat-rule) 1px, transparent 1px), linear-gradient(90deg, var(--mat-rule) 1px, transparent 1px)",
    backgroundSize: "8px 8px",
    backgroundPosition: "center",
  },
  dots: {
    backgroundImage: "radial-gradient(circle, color-mix(in oklab, var(--foreground) 16%, transparent) 0.9px, transparent 1.2px)",
    backgroundSize: "16px 16px",
    backgroundPosition: "center",
  },
  plain: {},
};

function Measure({ width }: { width: number }) {
  const ticks = Math.floor(width / 8);
  return (
    <div aria-hidden className="mt-4 text-faint" style={{ width }}>
      <svg width={width} height={6} className="block overflow-visible">
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <line key={i} x1={i * 8 + 0.5} x2={i * 8 + 0.5} y1={0} y2={i % 4 === 0 ? 6 : 3} stroke="currentColor" strokeOpacity={i % 4 === 0 ? 1 : 0.6} />
        ))}
      </svg>
      <span className="mt-1.5 block text-center font-mono text-[10px] text-subtle">{width}px</span>
    </div>
  );
}

function Control({ label, hint, htmlFor, value, children }: { label: string; hint?: string; htmlFor?: string; value?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 border-line px-5 py-3 sm:px-8">
      <label htmlFor={htmlFor} className="min-w-0">
        <span className="block text-[13px] font-medium">
          {label}
          {value !== undefined ? <span className="ml-1.5 font-mono text-[12px] font-normal text-muted tabular-nums">{value}</span> : null}
        </span>
        {hint ? <span className="mt-0.5 block text-[12px] text-subtle">{hint}</span> : null}
      </label>
      {children}
    </div>
  );
}

/** A row of choices as small pills: the label presets, and the finishes. */
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12.5px] transition-[color,background-color,border-color,scale] duration-150 active:scale-[0.95]",
        on
          ? "border-foreground bg-foreground text-background"
          : "border-line text-muted hover:border-[color-mix(in_oklab,var(--foreground)_24%,transparent)] hover:bg-[color-mix(in_oklab,var(--foreground)_4%,transparent)] hover:text-foreground",
      )}
    >
      {children}
    </button>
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
    // Always a fresh sheet, even when nothing else changed: the way back from "Never".
    setSpin((s) => s + 1);
  };

  const widthClass = WIDTHS.find((w) => w.value === width)!.className;
  const done = FINISHES.find((f) => f.label === text)?.done;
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
      note="every prop, live"
      aside={
        <Tip content={changed ? "Put every control back, on a fresh sheet" : "Lay a fresh sheet"}>
          <button
            type="button"
            onClick={resetAll}
            className="group inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium text-subtle transition-[color,background-color,scale] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground active:scale-[0.96]"
          >
            <span className="grid transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ transform: `rotate(${spin * -360}deg)` }}>
              <span className="grid transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-45">
                <Icon icon={RefreshIcon} size={13} />
              </span>
            </span>
            Reset
          </button>
        </Tip>
      }
    >
      {/* The bench. */}
      <Row>
        <div className="relative flex h-[300px] flex-col items-center justify-center transition-[background-color] duration-300" style={{ backgroundColor: "var(--mat)", ...SURFACE[surface] }}>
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
          {logOn ? (
            <ol aria-live="polite" aria-label="Events" className="absolute top-4 right-5 grid justify-items-end gap-1 font-mono text-[11px]">
              {log.length === 0 ? <li className="text-subtle">events show here</li> : null}
              {log.map((e, i) => (
                <li key={e.id} className={cn("animate-[drop_300ms_cubic-bezier(0.16,1,0.3,1)]", i === 0 ? "text-foreground" : "text-subtle")}>
                  {e.name}
                  {e.detail !== undefined ? <span className="text-subtle">({e.detail})</span> : null} <span className="text-subtle tabular-nums">{e.at.toFixed(1)}s</span>
                </li>
              ))}
            </ol>
          ) : null}
          <div aria-live="polite" className="absolute bottom-4 left-1/2 -translate-x-1/2">
            {toast ? (
              <div
                key={toast.id}
                className="flex animate-[toast-in_420ms_cubic-bezier(0.16,1,0.3,1)] items-center gap-2 rounded-full border border-line bg-[var(--segment)] py-1.5 pr-3.5 pl-2.5 text-[12.5px] font-medium whitespace-nowrap text-foreground shadow-[0_4px_16px_-6px_rgb(0_0_0/0.25)]"
              >
                <Icon icon={CheckTickCircleIcon} size={14} className="text-accent" />
                {text} ran
              </div>
            ) : null}
          </div>
        </div>
      </Row>

      {/* The label, with a few to try. */}
      <Row inner="flex flex-col gap-3.5 px-5 py-5 sm:px-8">
        <label htmlFor="pg-label" className="text-[13px] font-medium">
          Label
          <span className="ml-2 text-[12px] font-normal text-subtle">Read through the wrap, and clear once it’s off</span>
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <Chip key={p} on={label === p} onClick={() => setLabel(p)}>
              {p}
            </Chip>
          ))}
          <input
            id="pg-label"
            value={PRESETS.includes(label) ? "" : label}
            maxLength={18}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Or your own…"
            className="h-7 w-[140px] rounded-full border border-line bg-field px-3 text-[12.5px] transition-[border-color,box-shadow] outline-none placeholder:text-subtle hover:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)] focus-visible:border-[color-mix(in_oklab,var(--foreground)_40%,transparent)] focus-visible:shadow-[0_0_0_3px_var(--well)] focus-visible:outline-none"
          />
        </div>
      </Row>

      {/* The finish, each with what it's for. */}
      <Row inner="flex flex-col gap-3.5 px-5 py-5 sm:px-8">
        <p className="text-[13px] font-medium">
          Finish
          <span className="ml-2 text-[12px] font-normal text-subtle">{FINISHES.find((f) => f.tone === tone)!.note}</span>
        </p>
        <div role="radiogroup" aria-label="Finish" className="flex flex-wrap items-center gap-1.5">
          {FINISHES.map((f) => (
            <Chip key={f.tone} on={tone === f.tone} onClick={() => setTone(f.tone)}>
              <span className="size-2.5 rounded-full shadow-[inset_0_0_0_0.5px_rgb(0_0_0/0.25)]" style={{ background: f.swatch }} />
              {f.name}
            </Chip>
          ))}
        </div>
      </Row>

      {/* The rest, in cells. */}
      <Row inner="grid sm:grid-cols-2 [&>*]:border-line max-sm:[&>*:not(:last-child)]:border-b sm:[&>*:nth-child(-n+6)]:border-b sm:[&>*:nth-child(odd)]:border-r">
        <Control label="Pops to open" hint="Then the rest go on their own" htmlFor="pg-pops" value={pops}>
          <input
            id="pg-pops"
            type="range"
            min={1}
            max={10}
            step={1}
            value={pops}
            onChange={(e) => setPops(Number(e.target.value))}
            className="slider w-[120px]"
            style={{ "--fill": `${((pops - 1) / 9) * 100}%` } as CSSProperties}
          />
        </Control>
        <Control label="Bubble size" hint="The sheet fills the button">
          <Segmented label="Bubble size" value={size} onChange={setSize} options={SIZES.map((s) => ({ value: s, label: String(s) }))} />
        </Control>
        <Control label="Width" hint="A width class on the button">
          <Segmented label="Width" value={width} onChange={setWidth} options={WIDTHS.filter((w) => wide || w.value < 384).map((w) => ({ value: w.value, label: w.label }))} />
        </Control>
        <Control label="Fresh sheet" hint={reset === 0 ? "Stays unwrapped until Reset" : "How long after a press"}>
          <Segmented label="Fresh sheet" value={reset} onChange={setReset} options={RESETS} />
        </Control>
        <Control label="Sound" hint="Pops, crinkle and a fresh sheet" htmlFor="pg-sound">
          <Switch id="pg-sound" label="Sound" checked={sound} onChange={setSound} />
        </Control>
        <Control label="Disabled" hint="Nothing pops, nothing presses" htmlFor="pg-disabled">
          <Switch id="pg-disabled" label="Disabled" checked={disabled} onChange={setDisabled} />
        </Control>
        <Control label="Toast on press" hint="What your onClick might do" htmlFor="pg-toast">
          <Switch id="pg-toast" label="Toast on press" checked={toastOn} onChange={setToastOn} />
        </Control>
        <Control label="Log events" hint="onPop and onArm too" htmlFor="pg-log">
          <Switch id="pg-log" label="Log events" checked={logOn} onChange={setLogOn} />
        </Control>
      </Row>
      <Row inner="flex items-center justify-between gap-4 px-5 py-3 sm:px-8">
        <span className="text-[13px] font-medium">
          Surface <span className="ml-1 text-[12px] font-normal text-subtle">What it sits on here</span>
        </span>
        <Segmented
          label="Surface"
          value={surface}
          onChange={setSurface}
          options={[
            { value: "grid", label: "Grid" },
            { value: "dots", label: "Dots" },
            { value: "plain", label: "Plain" },
          ]}
        />
      </Row>

      {/* What you've made, as you'd write it. */}
      <Row inner="relative">
        <div className="absolute top-3 right-4">
          <CopyButton text={code} label="Copy JSX" />
        </div>
        <pre className="overflow-x-auto px-5 py-5 font-mono text-[12.5px] leading-[21px] sm:px-8">
          <code>
            <span className="text-subtle">{"<"}</span>BubbleWrapButton{"\n"}
            {props.map(([k, v]) => (
              <span key={k} className="animate-[drop_300ms_cubic-bezier(0.16,1,0.3,1)]">
                {"  "}
                {k}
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
  ["Pop a few", "Press a bubble and it gives, then goes. Roll a thumb along the sheet to pop a row."],
  ["The rest go on their own", "After three, every bubble left bursts in a wave from the last one you popped."],
  ["Then it’s a real button", "The wrap comes off and the label clears. Press it to run the action."],
  ["A fresh sheet rolls on", "A moment later a new strip, with new creases, rolls back over it."],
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
  { icon: KeyboardWirelessIcon, title: "Keyboard", text: "Enter or Space pops the next bubble, left to right, the way a thumb works along a sheet. Holding the key never carries into the action." },
  { icon: UserIcon, title: "Screen readers", text: "It’s a real button. Its name says how many bubbles are left to pop, then that it’s unwrapping, then that it’s done." },
  { icon: SpeakerOnIcon, title: "Sound", text: "Every pop is one of seven real recordings, placed left to right where its bubble sits. Off unless you turn it on." },
  { icon: PhoneIcon, title: "Touch", text: "Press with a finger and roll it along the sheet. Each pop is a light haptic tick, and the page holds still under it." },
  { icon: EyeOffIcon, title: "Reduced motion", text: "No squeeze, no wave and no roll: bubbles go the moment they’re pressed, and the wrap simply fades." },
  {
    icon: PaintBrushIcon,
    title: "Finishes",
    text: (
      <>
        Six finishes, each with its own pressed state. Retint any of them with <code className="font-mono text-[12.5px] whitespace-nowrap text-muted">--wrap-surface</code> and{" "}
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
    <Section id="how" title="How it works" note={following ? "following the button above" : "pop the button above to drive it"}>
      <Row>
        <ol ref={ref} className="grid grid-cols-2 sm:grid-cols-4 [&>*]:border-line max-sm:[&>*:nth-child(-n+2)]:border-b [&>*:nth-child(odd)]:border-r sm:[&>*:nth-child(2)]:border-r">
          {STEPS.map(([title, text], i) => {
            const on = i === at;
            return (
              <li
                key={title}
                aria-current={on ? "step" : undefined}
                data-on={on}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                className="hiw group relative flex flex-col transition-colors duration-300 data-[on=true]:bg-field"
              >
                {/* How far through this step it is, when the section is playing on its own. */}
                <span aria-hidden className="absolute inset-x-0 top-0 h-[2px] overflow-hidden">
                  {on ? (
                    <span
                      key={`${i}-${auto}-${following}`}
                      className={cn("block h-full origin-left", following ? "bg-accent" : "bg-foreground")}
                      style={playing ? { animation: `hiw-bar ${STEP_MS}ms linear both` } : undefined}
                    />
                  ) : null}
                </span>
                <div className="h-[132px] px-4 pt-4">
                  <Scene step={i} />
                </div>
                <div className="px-5 pt-1 pb-6 sm:px-6">
                  <p className="font-mono text-[11px] text-subtle tabular-nums">0{i + 1}</p>
                  <h3 className={cn("mt-1.5 text-[14px] font-semibold tracking-[-0.015em] transition-colors duration-300", on ? "text-foreground" : "text-muted")}>{title}</h3>
                  <p className="mt-1 text-[13px] leading-[20px] text-subtle">{text}</p>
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
    <Section id="api" title="API" note={`${PROPS.length} props`} aside={<code className="font-mono text-[12px] text-subtle">BubbleWrapButtonProps</code>}>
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
    <Section id="notes" title="Good to know">
      <Row inner="grid sm:grid-cols-2">
        {NOTES.map((n, i) => (
          <div
            key={n.title}
            className={cn(
              "group flex gap-4 border-line px-5 py-6 transition-colors duration-200 hover:bg-[color-mix(in_oklab,var(--field)_60%,transparent)] sm:px-8",
              i < NOTES.length - 1 && "border-b",
              i >= NOTES.length - 2 && "sm:border-b-0",
              i % 2 === 0 && "sm:border-r",
            )}
          >
            <IconBox
              icon={n.icon}
              className="group-hover:-translate-y-0.5 group-hover:border-[color-mix(in_oklab,var(--accent)_30%,transparent)] group-hover:text-accent group-hover:shadow-[0_3px_8px_-4px_color-mix(in_oklab,var(--accent)_50%,transparent)]"
            />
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

function Social({ href, icon, children }: { href: string; icon: IconSvgElement; children: ReactNode }) {
  return (
    <a href={href} {...away(href)} className="group flex w-fit items-center gap-1.5">
      <Icon icon={icon} size={13} className="text-subtle transition-[color,scale] duration-200 group-hover:scale-110 group-hover:text-foreground" />
      <span className="underline decoration-transparent underline-offset-4 transition-[text-decoration-color] duration-200 group-hover:decoration-[var(--accent)]">{children}</span>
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

function Footer() {
  return (
    <footer>
      <Row inner="grid grid-cols-2 sm:grid-cols-4">
        <Cell label="Crafted by" className="border-r border-b">
          <FLink href={X}>@dhruxvsharma</FLink>
          <span className="font-sans text-[13px] text-pretty text-subtle">Designer studying UX and interaction design.</span>
        </Cell>
        <Cell label="Built with" className="border-b sm:border-r">
          <span>React 19</span>
          <span>Tailwind CSS 4</span>
          <span className="text-subtle">motion, clsx, tailwind-merge</span>
        </Cell>
        <Cell label="Works with" className="border-r border-b">
          <span>Mouse and touch</span>
          <span>Keyboard</span>
          <span>Screen readers</span>
          <span>Reduced motion</span>
        </Cell>
        <Cell label="Feedback" className="border-b">
          <FLink href={`${REPO}/issues`}>Open an issue</FLink>
          <span className="font-sans text-[13px] text-subtle">
            or ask on{" "}
            <a href={X} {...away(X)} className="underline decoration-line underline-offset-4 transition-[text-decoration-color,color] duration-200 hover:text-foreground hover:decoration-[var(--accent)]">
              X
            </a>
          </span>
        </Cell>
        <Cell label="Also by me" className="col-span-2 max-sm:border-b sm:border-r">
          <span className="grid gap-0.5">
            <FLink href="https://safety-match.vercel.app">Safety Match</FLink>
            <span className="font-sans text-[13px] text-subtle">A button you strike before it works.</span>
          </span>
          <span className="mt-2 grid gap-0.5">
            <FLink href="https://tamper-seal-button.vercel.app">TamperSeal</FLink>
            <span className="font-sans text-[13px] text-subtle">A button sealed shut until you peel it.</span>
          </span>
        </Cell>
        <Cell label="Elsewhere" className="border-r">
          <Social href={X} icon={XComIcon}>
            X
          </Social>
          <Social href={REPO} icon={GithubIcon}>
            GitHub
          </Social>
          <Social href={LINKEDIN} icon={LinkedinIcon}>
            LinkedIn
          </Social>
        </Cell>
        <Cell label="Signed">
          <span className="w-fit origin-left -rotate-[4deg] font-hand text-[30px] leading-8 font-medium">Dhruv</span>
          <span className="mt-1 w-fit border-t border-line pt-1.5 text-[10.5px] tracking-[0.07em] uppercase">Dhruv Sharma</span>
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
          <span>© 2026 Dhruv Sharma</span>
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0 })}
            className="group inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-[color,background-color,scale] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground active:scale-[0.97]"
          >
            Back to top
            <Icon icon={ArrowUpIcon} size={12} className="transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5" />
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

/** Star on GitHub, with the count. The star fills in when you reach for it. */
function StarLink() {
  const stars = useStars();
  return (
    <Tip side="bottom" content="Star the repo on GitHub">
      <a
        href={REPO}
        {...away(REPO)}
        className="group flex h-8 items-center gap-2 rounded-full border border-line bg-field pr-1 pl-3 text-[12.5px] font-medium text-muted transition-[color,border-color,box-shadow,scale] duration-200 hover:border-[color-mix(in_oklab,var(--foreground)_22%,transparent)] hover:text-foreground hover:shadow-[0_2px_8px_-3px_rgb(0_0_0/0.14)] active:scale-[0.97]"
      >
        <Icon icon={GithubIcon} size={14} />
        <span>
          <span className="max-sm:hidden">Star on GitHub</span>
          <span className="sm:hidden">Star</span>
        </span>
        <span className="flex h-6 items-center gap-1 rounded-full bg-well pr-2 pl-1.5 font-mono text-[11.5px] tabular-nums">
          <span className="relative grid size-3.5 place-items-center">
            <Icon icon={StarIcon} size={13} className="transition-[opacity,scale] duration-300 group-hover:scale-50 group-hover:opacity-0" />
            <Icon
              icon={StarSolidIcon}
              size={13}
              className="absolute scale-50 text-accent opacity-0 transition-[opacity,scale] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-100 group-hover:opacity-100"
            />
          </span>
          {stars ? <span>{stars.toLocaleString("en")}</span> : null}
        </span>
      </a>
    </Tip>
  );
}

const NAV = [
  { id: "install", label: "Install" },
  { id: "playground", label: "Playground" },
  { id: "how", label: "How it works" },
  { id: "api", label: "API" },
];
const NAV_IDS = NAV.map((n) => n.id);

/**
 * The bar floats over the top of the column. Once you scroll it firms up, and a strip of tiny
 * bubbles along its foot pops as you read down the page.
 */
function Header({ popped, dark, toggle }: { popped: number; dark: boolean; toggle: (e: MouseEvent) => void }) {
  const active = useActive(NAV_IDS);
  const bar = useRef<HTMLDivElement>(null);
  const links = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [over, setOver] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [spot, setSpot] = useState<{ left: number; width: number } | null>(null);
  const target = over ?? active;

  // How far down the page you are, written straight to the bar so scrolling never re-renders.
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const room = document.documentElement.scrollHeight - innerHeight;
      const p = room > 0 ? Math.min(1, Math.max(0, scrollY / room)) : 0;
      bar.current?.style.setProperty("--p", p.toFixed(4));
      setScrolled(scrollY > 8);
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

  // The highlight slides to the section you're in, or the link you're over.
  useLayoutEffect(() => {
    const place = () => {
      const el = target ? links.current[target] : null;
      setSpot(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [target]);

  const beads = "radial-gradient(circle at 3px 2px, color-mix(in oklab, var(--foreground) 22%, transparent) 0 1.1px, transparent 1.5px)";
  const flat = "linear-gradient(90deg, transparent 1px, color-mix(in oklab, var(--foreground) 30%, transparent) 1px 5px, transparent 5px)";

  return (
    <header className="pointer-events-none sticky top-0 z-40 px-3 pt-3 sm:pt-4">
      <div
        ref={bar}
        className={cn(
          "pointer-events-auto relative mx-auto flex h-[52px] max-w-[768px] items-center gap-2 rounded-2xl border pr-2 pl-2.5 backdrop-blur-xl backdrop-saturate-150 transition-[background-color,border-color,box-shadow] duration-300 [--p:0]",
          scrolled
            ? "border-[color-mix(in_oklab,var(--foreground)_11%,transparent)] bg-[color-mix(in_oklab,var(--field)_86%,transparent)] shadow-[0_1px_1px_rgb(0_0_0/0.03),0_8px_24px_-12px_rgb(20_30_50/0.22)] dark:shadow-[0_1px_1px_rgb(0_0_0/0.3),0_10px_30px_-12px_rgb(0_0_0/0.7)]"
            : "border-line bg-[color-mix(in_oklab,var(--field)_55%,transparent)]",
        )}
      >
        <Tip side="bottom" content="Back to the top">
          <a
            href="#top"
            aria-label="Bubble Wrap Button, back to the top"
            className="group flex h-9 items-center gap-2.5 rounded-xl pr-3 pl-1 text-[14px] font-semibold tracking-[-0.03em] transition-[background-color,scale] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] active:scale-[0.98]"
          >
            <AppIcon
              popped={popped}
              className="size-8 rounded-[9px] drop-shadow-[0_1px_1.5px_rgb(20_30_80/0.25)] transition-[rotate,scale] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-rotate-[4deg] group-hover:scale-[1.04]"
            />
            <span className="max-[380px]:sr-only">Bubble Wrap</span>
          </a>
        </Tip>

        <span aria-hidden className="h-5 w-px bg-line max-md:hidden" />

        <nav aria-label="Sections" onPointerLeave={() => setOver(null)} className="relative flex items-center max-md:hidden">
          <span
            aria-hidden
            className={cn("absolute top-1/2 h-8 -translate-y-1/2 rounded-[10px] bg-well transition-[left,width,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]", spot ? "opacity-100" : "opacity-0")}
            style={spot ?? undefined}
          />
          {NAV.map((n) => (
            <a
              key={n.id}
              ref={(el) => {
                links.current[n.id] = el;
              }}
              href={`#${n.id}`}
              onPointerEnter={() => setOver(n.id)}
              onFocus={() => setOver(n.id)}
              onBlur={() => setOver(null)}
              aria-current={active === n.id ? "true" : undefined}
              className={cn("relative flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition-colors duration-200", target === n.id ? "text-foreground" : "text-subtle")}
            >
              {n.label}
              {/* The section you're in carries a small mark in the button's colour. */}
              <span aria-hidden className={cn("size-1 rounded-full bg-accent transition-[opacity,scale] duration-300", active === n.id ? "scale-100 opacity-100" : "scale-0 opacity-0")} />
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <StarLink />
          <Tip side="bottom" content={dark ? "Light mode" : "Dark mode"}>
            <button
              type="button"
              onClick={toggle}
              aria-label={dark ? "Switch to light" : "Switch to dark"}
              className="group grid size-9 place-items-center rounded-xl text-subtle transition-[color,background-color,scale] duration-200 hover:bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] hover:text-foreground active:scale-90"
            >
              <span key={String(dark)} className="grid animate-[swap-in_260ms_cubic-bezier(0.16,1,0.3,1)]">
                <Icon icon={dark ? SunIcon : MoonIcon} size={16} className={cn("transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]", dark ? "group-hover:rotate-45" : "group-hover:-rotate-[18deg]")} />
              </span>
            </button>
          </Tip>
        </div>

        {/* How far down the page you've read: a strip of bubbles along the bar's foot, popped flat behind you. */}
        <span aria-hidden className="pointer-events-none absolute inset-x-5 -bottom-[3px] h-[4px] transition-opacity duration-300" style={{ opacity: scrolled ? 1 : 0 }}>
          <span className="absolute inset-0" style={{ backgroundImage: beads, backgroundSize: "6px 4px", maskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)", clipPath: "inset(0 0 0 calc(var(--p) * 100%))" }} />
          <span className="absolute inset-x-0 top-[1.5px] h-px" style={{ backgroundImage: flat, backgroundSize: "6px 1px", clipPath: "inset(0 calc(100% - var(--p) * 100%) 0 0)" }} />
        </span>
      </div>
    </header>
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
      <Header popped={popped} dark={dark} toggle={toggle} />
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
