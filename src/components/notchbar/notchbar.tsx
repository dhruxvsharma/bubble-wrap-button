import {
  AnimatePresence,
  type Easing,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "motion/react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

/**
 * A navigation bar shaped like a tab hanging from the top edge of the page,
 * joined to it by concave shoulders. At the top of the page it is wide and in
 * a quiet paper tone. Once you scroll it condenses into narrower liquid glass.
 *
 * Menus open one shared panel that morphs between sizes and slides its content
 * the way the pointer travelled. Hovering a link puts the others in the shade
 * and draws a hand-drawn marker stroke under it.
 */

/* ---------------------------------------------------------------- types */

export type PanelContext = {
  /** Close the open menu, for example after a link is picked */
  close: () => void;
  /** True when the visitor prefers reduced motion */
  reduced: boolean;
};

export type MobileLink = { label: string; href: string; meta?: string; badge?: ReactNode };

/** A top-level item that opens a panel */
export type NavMenu = {
  label: string;
  /** What the panel shows. Compose it from the Panel* blocks or anything else. */
  panel: (ctx: PanelContext) => ReactNode;
  /** Panel width, any CSS length. Defaults to 36rem. */
  width?: string;
  /** Links listed under this item's heading in the mobile menu */
  mobile?: MobileLink[];
};

/** A top-level link. An href starting with "#" also marks itself while that section is in view. */
export type NavLinkItem = { label: string; href: string };

export type NavItem = NavMenu | NavLinkItem;

export type NotchbarProps = {
  brand: {
    name: string;
    href?: string;
    /** Your logo. Defaults to a small whiteboard square with a marker dot. */
    mark?: ReactNode;
    /** Accessible name for the home link. Defaults to "<name>, home". */
    label?: string;
  };
  items: NavItem[];
  /** The button on the right. A badge sits between its label and its chip, such as a count. */
  cta?: { label: string; href: string; badge?: ReactNode; target?: string; rel?: string };
  /** Anything else for the right-hand side, before the button, such as a theme switch */
  extra?: ReactNode;
  /** Your router's link component (Next's Link, React Router's Link). Defaults to <a>. */
  linkComponent?: ElementType;
  /** The marker colour: hover strokes, the button's dot, "New" marks. Defaults to #e5484d. */
  accent?: string;
  /** Widest the stretched tab gets, in px. Defaults to 1024. */
  maxWidth?: number;
  /** Scroll distance (px) that condenses the tab into glass. Defaults to 56. */
  compactAt?: number;
  /** Scroll distance (px) under which it stretches out again. Defaults to 24. */
  expandAt?: number;
  /**
   * "auto" follows the scroll. "paper" or "glass" pins the tab in that state,
   * for pages that should always show one of them. Defaults to "auto".
   */
  state?: "auto" | "paper" | "glass";
  className?: string;
};

const isMenu = (i: NavItem): i is NavMenu => "panel" in i;

/* ---------------------------------------------------------------- motion */

/*
 * Condensing happens while the reader heads into the page, so it is quick and
 * tucked. Stretching back happens when they return to the top, so it is slower
 * and more generous, with a visible overshoot. On top of the width spring:
 *  - squash and stretch: height dips as the width pulls in, swells as it lets
 *    out, then settles, so the tab keeps its volume;
 *  - drag: logo and button trail the moving edges, then catch up and overshoot;
 *  - breath: the links shrink a touch with the squash, then settle.
 */
const springIn = { type: "spring", duration: 0.5, bounce: 0.1 } as const;
const springOut = { type: "spring", duration: 0.68, bounce: 0.24 } as const;
const ease = [0.22, 1, 0.36, 1] as const;

/** Hand-drawn underline strokes, cycled per link, so no two look stamped */
const STROKES = [
  "M2 5.2 C18 3.6 40 3.4 58 4.2 S74 5.6 78 3.2",
  "M2 4.2 C20 5.6 42 3.2 60 3.9 S73 4.9 78 2.8",
  "M2 5 C16 4 36 4.8 54 3.7 S72 3.3 78 4.7",
  "M2 3.9 C22 4.9 44 4.5 62 3.4 S75 3.6 78 5.1",
];

/** Radius of the concave shoulders that join the tab to the top edge */
const SHOULDER = 18;

/* ---------------------------------------------------------------- context */

const LinkContext = createContext<ElementType>("a");
const PanelCtx = createContext<PanelContext>({ close: () => {}, reduced: false });

/** The panel's close function and reduced-motion flag, for your own panel content */
export const usePanel = () => useContext(PanelCtx);

type LinkProps = {
  href: string;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
  "aria-label"?: string;
  onPointerEnter?: (e: ReactPointerEvent) => void;
  onPointerLeave?: (e: ReactPointerEvent) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  "data-active"?: boolean;
};

/** A link rendered with the nav's link component */
export function NavLink(props: LinkProps) {
  const Comp = useContext(LinkContext);
  return <Comp {...props} />;
}

/* ---------------------------------------------------------------- the nav */

export function Notchbar({
  brand,
  items,
  cta,
  extra,
  linkComponent = "a",
  accent = "#e5484d",
  maxWidth = 1024,
  compactAt = 56,
  expandAt = 24,
  state = "auto",
  className,
}: NotchbarProps) {
  const reduced = useReducedMotion() ?? false;
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const compact = state === "auto" ? scrolled : state === "glass";
  const [hover, setHover] = useState<number | null>(null);
  const [section, setSection] = useState<string | null>(null);
  // The open menu and the direction we arrived from (-1 left, 1 right, 0 fresh),
  // so the panel content slides the way the pointer travelled.
  const [open, setOpen] = useState<{ index: number; dir: number } | null>(null);
  const [mobile, setMobile] = useState(false);
  const [size, setSize] = useState<{ wide: number; tight: number } | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const navRef = useRef<HTMLElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Hysteresis: condense past compactAt, stretch only under expandAt, so slow
  // scrolling near the threshold never makes the tab flutter.
  useMotionValueEvent(scrollY, "change", (v) => {
    if (!scrolled && v > compactAt) setScrolled(true);
    else if (scrolled && v < expandAt) setScrolled(false);
  });

  // Secondary motion, once per state change. Height lives in a motion value so
  // React re-renders never reset it mid-squash.
  const height = useMotionValue(60);
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current || reduced) {
      settled.current = true;
      height.set(compact ? 52 : 60);
      return;
    }
    const d = compact ? 1 : -1;
    const timing = (dur: number) => ({ duration: dur, times: [0, 0.3, 0.68, 1], ease: ["easeOut", "easeInOut", "easeInOut"] as Easing[] });
    const run = [
      animate(height, compact ? [height.get(), 48.5, 52.8, 52] : [height.get(), 63.5, 59.6, 60], {
        duration: compact ? 0.6 : 0.78,
        times: [0, 0.34, 0.7, 1],
        ease: ["easeOut", "easeInOut", "easeInOut"],
      }),
      logoRef.current && animate(logoRef.current, { x: [null, -6 * d, 1.6 * d, 0] }, timing(compact ? 0.58 : 0.74)),
      rightRef.current && animate(rightRef.current, { x: [null, 6 * d, -1.6 * d, 0] }, timing(compact ? 0.58 : 0.74)),
      listRef.current &&
        animate(listRef.current, { scale: compact ? [null, 0.97, 1.006, 1] : [null, 1.02, 0.996, 1] }, timing(compact ? 0.56 : 0.72)),
    ];
    return () => run.forEach((c) => c && c.stop());
  }, [compact, reduced, height]);

  // Real widths for both states, so the tab animates its actual width (not a
  // scale transform) and the shoulders stay crisp mid-transition.
  useEffect(() => {
    const measure = () => {
      const md = window.matchMedia("(min-width: 768px)").matches;
      const parts = [logoRef, listRef, rightRef].map((r) => r.current?.offsetWidth ?? 0).filter((w) => w > 0);
      const gap = md ? 28 : 10;
      const wide = Math.min(maxWidth, window.innerWidth - 52);
      const tight = parts.reduce((a, b) => a + b, 0) + gap * (parts.length - 1) + 16 + 6;
      setSize({ wide, tight: Math.min(tight, wide) });
    };
    measure();
    document.fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [maxWidth, items]);

  // Edge refraction needs SVG filters in backdrop-filter, which only Chromium
  // draws. Elsewhere the glass stays plain frosted glass.
  useEffect(() => {
    const ua = navigator.userAgent;
    const ok = /Chrome\/|Edg\//.test(ua) && !/Firefox\//.test(ua) && CSS.supports?.("backdrop-filter", "url(#a)") === true;
    if (ok) navRef.current?.setAttribute("data-refract", "");
  }, []);

  // Rest the marker stroke under the in-page section that's in view
  useEffect(() => {
    const ids = items.filter((i): i is NavLinkItem => !isMenu(i) && i.href.startsWith("#")).map((i) => i.href.slice(1));
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setSection(e.target.id);
          else setSection((s) => (s === e.target.id ? null : s));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);

  // Escape closes any open menu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(null);
        setMobile(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const keepMenu = () => window.clearTimeout(closeTimer.current);
  const showMenu = (index: number) => {
    keepMenu();
    setOpen((o) => (o?.index === index ? o : { index, dir: o ? Math.sign(index - o.index) : 0 }));
  };
  const toggleMenu = (index: number) => {
    keepMenu();
    setOpen((o) => (o?.index === index ? null : { index, dir: 0 }));
  };
  const closeMenuSoon = () => {
    keepMenu();
    closeTimer.current = window.setTimeout(() => setOpen(null), 160);
  };

  // The light on the glass follows the cursor
  const onGlassMove = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse" || !navRef.current) return;
    const r = navRef.current.getBoundingClientRect();
    navRef.current.style.setProperty("--nb-mx", `${e.clientX - r.left + SHOULDER}px`);
    navRef.current.style.setProperty("--nb-my", `${e.clientY - r.top}px`);
  };

  const sectionIndex = section === null ? null : items.findIndex((i) => !isMenu(i) && i.href === `#${section}`);
  const strokeAt = hover ?? open?.index ?? sectionIndex;
  const t = reduced ? { duration: 0 } : compact ? springIn : springOut;
  const box = compact ? { width: size?.tight, paddingLeft: 16, paddingRight: 6 } : { width: size?.wide, paddingLeft: 20, paddingRight: 8 };
  const openItem = open ? items[open.index] : null;

  return (
    <LinkContext.Provider value={linkComponent}>
      <header className={`nb${className ? ` ${className}` : ""}`} style={{ "--nb-accent": accent, "--nb-max": `${maxWidth}px` } as CSSProperties}>
        <RefractFilter />
        <div className="nb-wrap" onPointerLeave={(e) => e.pointerType === "mouse" && closeMenuSoon()}>
          <motion.nav
            ref={navRef}
            aria-label="Main"
            data-compact={compact || undefined}
            className="nb-tab"
            initial={false}
            animate={size ? box : undefined}
            style={{ height }}
            transition={t}
            onPointerMove={onGlassMove}
          >
            <TabShape navRef={navRef} />

            <div ref={logoRef} className="nb-brand">
              <NavLink href={brand.href ?? "/"} aria-label={brand.label ?? `${brand.name}, home`} className="nb-brand-link">
                {brand.mark ?? <Mark />}
                <span className="nb-brand-name">{brand.name}</span>
              </NavLink>
            </div>

            <ul ref={listRef} className="nb-list nb-spot" onPointerLeave={() => setHover(null)}>
              {items.map((item, i) => (
                <li key={item.label} className="nb-spot-item">
                  {isMenu(item) ? (
                    <button
                      type="button"
                      aria-expanded={open?.index === i}
                      aria-controls={panelId}
                      data-active={open?.index === i || undefined}
                      className="nb-item"
                      onClick={() => toggleMenu(i)}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== "mouse") return;
                        setHover(i);
                        showMenu(i);
                      }}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                    >
                      {item.label}
                      <motion.svg
                        width="10"
                        height="10"
                        viewBox="0 0 10 10"
                        aria-hidden
                        animate={{ rotate: open?.index === i ? 180 : 0 }}
                        transition={reduced ? { duration: 0 } : { type: "spring", duration: 0.35, bounce: 0.3 }}
                      >
                        <path d="M2 3.75 5 6.75l3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                      </motion.svg>
                      <Stroke show={strokeAt === i} d={STROKES[i % STROKES.length]} tilt={i % 2 ? -1.2 : 0.8} reduced={reduced} />
                    </button>
                  ) : (
                    <NavLink
                      href={item.href}
                      className="nb-item"
                      data-active={sectionIndex === i || undefined}
                      onPointerEnter={() => {
                        setHover(i);
                        closeMenuSoon();
                      }}
                      onFocus={() => setHover(i)}
                      onBlur={() => setHover(null)}
                    >
                      {item.label}
                      <Stroke show={strokeAt === i} d={STROKES[i % STROKES.length]} tilt={i % 2 ? -0.6 : 0.8} reduced={reduced} />
                    </NavLink>
                  )}
                </li>
              ))}
            </ul>

            <div ref={rightRef} className="nb-right">
              {extra}
              {cta && <Cta {...cta} />}
              <button
                type="button"
                aria-label={mobile ? "Close menu" : "Open menu"}
                aria-expanded={mobile}
                onClick={() => setMobile((m) => !m)}
                className="nb-burger"
              >
                <Burger open={mobile} reduced={reduced} />
              </button>
            </div>
          </motion.nav>

          <AnimatePresence>
            {open && openItem && isMenu(openItem) && (
              <motion.div
                key="menu"
                id={panelId}
                onPointerEnter={(e) => e.pointerType === "mouse" && keepMenu()}
                className="nb-drop"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98, filter: "blur(3px)", transition: { duration: 0.16, ease } }}
                transition={
                  reduced ? { duration: 0.12 } : { type: "spring", duration: 0.45, bounce: 0.22, opacity: { duration: 0.2, ease }, filter: { duration: 0.22, ease } }
                }
                style={{ transformOrigin: "50% 0%" }}
              >
                <MenuPanel items={items} open={open} reduced={reduced} close={() => setOpen(null)} />
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {mobile && (
              <motion.div
                key="mobile"
                className="nb-mobile"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, transition: { duration: 0.14, ease } }}
                transition={reduced ? { duration: 0.12 } : { type: "spring", duration: 0.4, bounce: 0.12, opacity: { duration: 0.18 } }}
                style={{ transformOrigin: "50% 0%" }}
              >
                <MobilePanel items={items} close={() => setMobile(false)} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>
    </LinkContext.Provider>
  );
}

/* ---------------------------------------------------------------- the shape */

/**
 * The tab's outline as one path: left shoulder, side, bottom corners, side,
 * right shoulder. The bottom corners round off as the tab squashes, so they
 * ride the same squash and stretch as the height.
 */
function tabPath(w: number, h: number, open = false) {
  const S = SHOULDER;
  const T = w + 2 * S;
  const r = Math.max(10, Math.min(22 + (60 - h) * 0.5, h - S, w / 2));
  const d =
    `M0 0A${S} ${S} 0 0 1 ${S} ${S}V${h - r}A${r} ${r} 0 0 0 ${S + r} ${h}` +
    `H${S + w - r}A${r} ${r} 0 0 0 ${S + w} ${h - r}V${S}A${S} ${S} 0 0 1 ${T} 0`;
  return open ? d : `${d}Z`;
}

/**
 * Material and outline of the tab, drawn from a single path re-traced from the
 * tab's live size whenever it changes. Fill layers are clipped to the path; the
 * hairline, inner rim and shadow are strokes of the same path. One shape, so
 * the shoulders and the body can never come apart.
 */
function TabShape({ navRef }: { navRef: RefObject<HTMLElement | null> }) {
  const root = useRef<HTMLSpanElement>(null);
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    const nav = navRef.current;
    const el = root.current;
    if (!nav || !el) return;
    const shapes = el.querySelectorAll<SVGPathElement>("[data-shape]");
    const edges = el.querySelectorAll<SVGPathElement>("[data-edge]");
    const fills = el.querySelectorAll<HTMLElement>("[data-fill]");
    let last = "";
    const trace = () => {
      const w = nav.offsetWidth;
      const h = nav.offsetHeight;
      const key = `${w}x${h}`;
      if (key === last || !w || !h) return;
      last = key;
      const closed = tabPath(w, h);
      const open = tabPath(w, h, true);
      shapes.forEach((p) => p.setAttribute("d", closed));
      edges.forEach((p) => p.setAttribute("d", open));
      fills.forEach((f) => (f.style.clipPath = `path("${closed}")`));
    };
    trace();
    const ro = new ResizeObserver(trace);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [navRef]);

  return (
    <span ref={root} aria-hidden className="nb-shape">
      <span data-fill className="nb-glass" />
      <span data-fill className="nb-paper" />
      <span data-fill className="nb-sheen" />
      <span data-fill className="nb-glint" />
      <svg className="nb-outline" width="100%" height="100%">
        <defs>
          <mask id={`${uid}-out`} maskUnits="userSpaceOnUse" x="-200" y="-200" width="4000" height="600">
            <rect x="-200" y="-200" width="4000" height="600" fill="#fff" />
            <path data-shape fill="#000" />
          </mask>
          <clipPath id={`${uid}-in`}>
            <path data-shape />
          </clipPath>
          <filter id={`${uid}-contact`} x="-5%" y="-20%" width="110%" height="160%">
            <feGaussianBlur stdDeviation="1.2" />
          </filter>
          <filter id={`${uid}-ambient`} x="-10%" y="-60%" width="120%" height="320%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
        </defs>
        <g mask={`url(#${uid}-out)`}>
          {/* a crisp contact shadow that seats the edge, and a faint wide one for lift */}
          <path data-shape className="nb-drop-shadow nb-drop-contact" filter={`url(#${uid}-contact)`} transform="translate(0 1)" />
          <path data-shape className="nb-drop-shadow nb-drop-ambient" filter={`url(#${uid}-ambient)`} transform="translate(0 6)" />
          <path data-edge className="nb-hairline" fill="none" strokeWidth="2" />
        </g>
        <path data-edge className="nb-rim" fill="none" strokeWidth="2" clipPath={`url(#${uid}-in)`} />
      </svg>
    </span>
  );
}

/** Edge refraction for the condensed glass (Chromium only) */
function RefractFilter() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
      <filter id="nb-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.008 0.03" numOctaves="2" seed="7" result="noise" />
        <feGaussianBlur in="noise" stdDeviation="2" result="soft" />
        <feDisplacementMap in="SourceGraphic" in2="soft" scale="28" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

/**
 * The marker stroke under a link. Each hover draws it fresh, fast at the start
 * and easing out like a flick of the wrist; leaving lifts it off rather than
 * wiping it. Strokes differ per link and sit at a slight tilt.
 */
function Stroke({ show, d, tilt, reduced }: { show: boolean; d: string; tilt: number; reduced: boolean }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.svg
          aria-hidden
          viewBox="0 0 80 8"
          preserveAspectRatio="none"
          className="nb-stroke"
          style={{ rotate: tilt }}
          initial={{ opacity: 1 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -1.5, transition: { duration: 0.22, ease } }}
        >
          <motion.path
            d={d}
            fill="none"
            style={{ stroke: "var(--nb-accent)" }}
            strokeWidth={1.9}
            strokeLinecap="round"
            initial={{ pathLength: reduced ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={reduced ? { duration: 0 } : { duration: 0.32, ease: [0.25, 0.9, 0.3, 1] }}
          />
        </motion.svg>
      )}
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- panels */

/**
 * One panel for every menu. Moving between triggers morphs its size and slides
 * the content the way the pointer travelled, so the menus feel like one
 * surface instead of separate popovers.
 */
function MenuPanel({ items, open, reduced, close }: { items: NavItem[]; open: { index: number; dir: number }; reduced: boolean; close: () => void }) {
  const inner = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | null>(null);

  useEffect(() => {
    const el = inner.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const item = items[open.index] as NavMenu;
  const width = item.width ?? "36rem";
  const shift = 28 * open.dir;

  return (
    <motion.div
      className="nb-panel"
      initial={false}
      animate={{ width, height: h ?? "auto" }}
      transition={reduced ? { duration: 0 } : { type: "spring", duration: 0.42, bounce: 0.16 }}
    >
      <div ref={inner} className="nb-panel-inner">
        <AnimatePresence mode="popLayout" initial={false} custom={shift}>
          <motion.div
            key={open.index}
            custom={shift}
            variants={{
              enter: (x: number) => (reduced ? { opacity: 0 } : { opacity: 0, x, filter: "blur(4px)" }),
              center: { opacity: 1, x: 0, filter: "blur(0px)" },
              exit: (x: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: -x, filter: "blur(4px)" }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={reduced ? { duration: 0.1 } : { type: "spring", duration: 0.38, bounce: 0.1, opacity: { duration: 0.18 } }}
            style={{ width }}
          >
            <PanelCtx.Provider value={{ close, reduced }}>{item.panel({ close, reduced })}</PanelCtx.Provider>
          </motion.div>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/** Rows settle in one after another, a few frames apart */
const rowIn = (i: number, reduced: boolean) =>
  reduced
    ? {}
    : {
        initial: { opacity: 0, y: 5 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.32, ease, delay: 0.03 + i * 0.03 },
      };

function Arrow() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="nb-row-arrow">
      <path d="M2.5 6h7M6.5 3 9.5 6l-3 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A small mono heading row at the top of a panel, with an optional note on the right */
export function PanelHeader({ title, aside }: { title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="nb-ph">
      <p className="nb-mono">{title}</p>
      {aside && <p className="nb-mono nb-ph-aside">{aside}</p>}
    </div>
  );
}

export type PanelRow = { href: string; title: string; meta?: ReactNode; badge?: ReactNode };

/** A list of links, one per row, with a note on the right and an arrow that slides in */
export function PanelRows({ rows }: { rows: PanelRow[] }) {
  const { close, reduced } = usePanel();
  return (
    <ul className="nb-spot nb-rows">
      {rows.map((r, i) => (
        <motion.li key={r.href} className="nb-spot-item" {...rowIn(i, reduced)}>
          <NavLink href={r.href} onClick={close} className="nb-row nb-row--wide">
            <span className="nb-row-title">
              <span className="nb-truncate">{r.title}</span>
              {r.badge}
            </span>
            {r.meta && <span className="nb-row-meta">{r.meta}</span>}
            <Arrow />
          </NavLink>
        </motion.li>
      ))}
    </ul>
  );
}

export type PanelCard = { href: string; title: string; text?: string; icon?: ReactNode };

/** Links with an icon tile, a title and a line of text */
export function PanelCards({ items }: { items: PanelCard[] }) {
  const { close, reduced } = usePanel();
  return (
    <ul className="nb-spot nb-cards">
      {items.map((c, i) => (
        <motion.li key={c.href} className="nb-spot-item" {...rowIn(i, reduced)}>
          <NavLink href={c.href} onClick={close} className="nb-row nb-card">
            {c.icon && <span className="nb-glyph">{c.icon}</span>}
            <span className="nb-card-copy">
              <span className="nb-card-title">{c.title}</span>
              {c.text && <span className="nb-card-text">{c.text}</span>}
            </span>
            <Arrow />
          </NavLink>
        </motion.li>
      ))}
    </ul>
  );
}

/** A compact two-column grid of short links, under a mono heading */
export function PanelGrid({ title, links }: { title?: ReactNode; links: { href: string; label: string; icon?: ReactNode }[] }) {
  const { close, reduced } = usePanel();
  return (
    <div className="nb-grid-wrap">
      {title && <p className="nb-mono nb-grid-title">{title}</p>}
      <ul className="nb-spot nb-grid">
        {links.map((l, i) => (
          <motion.li key={l.href} className="nb-spot-item" {...rowIn(i * 0.5 + 1, reduced)}>
            <NavLink href={l.href} onClick={close} className="nb-row nb-grid-link">
              {l.icon && <span className="nb-grid-icon">{l.icon}</span>}
              <span className="nb-truncate">{l.label}</span>
              <Arrow />
            </NavLink>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

/** Two columns side by side, with a hairline between them */
export function PanelSplit({ left, right, leftWidth = "17rem" }: { left: ReactNode; right: ReactNode; leftWidth?: string }) {
  return (
    <div className="nb-split" style={{ gridTemplateColumns: `${leftWidth} 1fr` }}>
      <div>{left}</div>
      <div className="nb-split-right">{right}</div>
    </div>
  );
}

/** A quiet strip along the bottom of a panel */
export function PanelFooter({ children }: { children: ReactNode }) {
  return <div className="nb-pf">{children}</div>;
}

/** A link with an underline that draws in from the left, for footers */
export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
  const { close } = usePanel();
  return (
    <NavLink href={href} onClick={close} className="nb-link">
      {children}
    </NavLink>
  );
}

/** "New", circled in marker. The loop overshoots its start like a real one. */
export function NewMark({ label = "New" }: { label?: string }) {
  const { reduced } = usePanel();
  return (
    <span className="nb-new">
      <span className="nb-marker">{label}</span>
      <svg aria-hidden viewBox="0 0 60 28" preserveAspectRatio="none" className="nb-new-ring">
        <motion.path
          d="M44 4.5 C30 1.5 8 3.5 4 13 C0.5 22 22 26.5 38 25 C54 23.5 60 14 53 7.5 C47 2.5 31 2 21 5"
          fill="none"
          style={{ stroke: "var(--nb-accent)" }}
          strokeWidth={1.7}
          strokeLinecap="round"
          initial={{ pathLength: reduced ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.6, ease: [0.55, 0, 0.3, 1], delay: 0.28 }}
        />
      </svg>
    </span>
  );
}

/* ---------------------------------------------------------------- mobile */

function MobilePanel({ items, close }: { items: NavItem[]; close: () => void }) {
  const groups = items.filter(isMenu).filter((m) => m.mobile?.length);
  const links = items.filter((i): i is NavLinkItem => !isMenu(i));
  const bare = items.filter(isMenu).filter((m) => !m.mobile?.length);
  return (
    <div className="nb-mpanel">
      {groups.map((g, gi) => (
        <div key={g.label}>
          {gi > 0 && <div className="nb-mdivider" />}
          <p className="nb-mono nb-mhead">{g.label}</p>
          {g.mobile!.map((l) => (
            <NavLink key={l.href} href={l.href} onClick={close} className="nb-mrow">
              <span className="nb-mrow-title">
                <span className="nb-truncate">{l.label}</span>
                {l.badge && <span className="nb-marker nb-mbadge">{l.badge}</span>}
              </span>
              {l.meta && <span className="nb-mrow-meta">{l.meta}</span>}
            </NavLink>
          ))}
        </div>
      ))}
      {(links.length > 0 || bare.length > 0) && groups.length > 0 && <div className="nb-mdivider" />}
      {bare.map((m) => (
        <p key={m.label} className="nb-mono nb-mhead">
          {m.label}
        </p>
      ))}
      {links.map((l) => (
        <NavLink key={l.href} href={l.href} onClick={close} className="nb-mrow nb-mrow--strong">
          {l.label}
        </NavLink>
      ))}
    </div>
  );
}

function Burger({ open, reduced }: { open: boolean; reduced: boolean }) {
  const tr = reduced ? { duration: 0 } : { type: "spring" as const, duration: 0.35, bounce: 0.2 };
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <motion.line x1="3" x2="15" y1="6.5" y2="6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" style={{ originX: "50%", originY: "50%" }} animate={open ? { y: 2.5, rotate: 45 } : { y: 0, rotate: 0 }} transition={tr} />
      <motion.line x1="3" x2="15" y1="11.5" y2="11.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" style={{ originX: "50%", originY: "50%" }} animate={open ? { y: -2.5, rotate: -45 } : { y: 0, rotate: 0 }} transition={tr} />
    </svg>
  );
}

/* ---------------------------------------------------------------- the button */

/**
 * The call to action. Its chip carries a marker dot breathing like a recording
 * light. On hover the dot gives way to an arrow that draws itself in, the label
 * rolls over letter by letter, and a highlight crosses the gloss. Pressing
 * squeezes the chip. All of it is CSS.
 */
function Cta({ label, href, badge, target, rel }: { label: string; href: string; badge?: ReactNode; target?: string; rel?: string }) {
  return (
    <a href={href} target={target} rel={rel} className="nb-cta" aria-label={label}>
      <span className="nb-cta-label" aria-hidden>
        {[...label].map((ch, i) => (
          <span key={i} className="nb-cta-char" style={{ "--i": i } as CSSProperties}>
            <span>{ch === " " ? " " : ch}</span>
            <span>{ch === " " ? " " : ch}</span>
          </span>
        ))}
      </span>
      {badge ? <span className="nb-cta-badge" aria-hidden>{badge}</span> : null}
      <span className="nb-cta-chip" aria-hidden>
        <svg viewBox="0 0 16 16" width="16" height="16">
          <circle className="nb-cta-dot" cx="8" cy="8" r="3.2" />
          <path className="nb-cta-arrow" d="M3.5 8h8.6M8.6 4.4 12.2 8l-3.6 3.6" pathLength={1} />
        </svg>
      </span>
    </a>
  );
}

/** The default brand mark: a whiteboard square with a marker dot */
/** The notchbar mark: a ring with a tilted orbit whose far side fades as it passes behind. */
export function Mark() {
  const id = useId().replace(/:/g, "");
  return (
    <span aria-hidden className="nb-mark">
      <svg viewBox="0 0 24 24" width="24" height="24">
        <defs>
          <linearGradient id={`${id}-o`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.52" stopColor="#fff" />
            <stop offset="0.86" stopColor="#fff" stopOpacity="0.08" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.3" />
          </linearGradient>
        </defs>
        <ellipse cx="12" cy="12" rx="8.9" ry="5" transform="rotate(-40 12 12)" fill="none" stroke={`url(#${id}-o)`} strokeWidth="1.7" />
        <circle cx="12" cy="12" r="8.9" fill="none" stroke="#fff" strokeWidth="1.8" />
      </svg>
    </span>
  );
}
