// The link preview card, drawn with the real button and the site's own styles. Not part of the
// site: open /og.html, size the window to 1200x630 and screenshot it into public/og.png.
import { StrictMode, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { BubbleWrapButton } from "@/components/bubble-wrap-button";
import { Board, Hatch, Rules } from "./App";
import icon from "@/assets/icon.svg";
import "./index.css";

const SWATCHES = ["oklch(0.56 0.19 262)", "oklch(0.54 0.2 26)", "oklch(0.7 0.15 62)", "oklch(0.52 0.21 292)", "oklch(0.32 0.006 265)", "oklch(0.94 0.012 250)"];
const FEATHER = "linear-gradient(90deg, #000, transparent 30%, transparent 70%, #000)";

function Card() {
  return (
    <div className="relative h-[630px] w-[1200px] overflow-hidden bg-background text-foreground">
      {/* The page's bubble texture, only out at the sides, and a wash of blue. */}
      <div aria-hidden className="lattice absolute inset-0 opacity-60" style={{ maskImage: FEATHER, WebkitMaskImage: FEATHER }} />
      <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(ellipse 45% 60% at 74% 50%, color-mix(in oklab, var(--accent) 16%, transparent), transparent 75%)" }} />

      {/* The column, ruled like the site. */}
      <div className="absolute inset-x-[44px] inset-y-[40px] grid grid-cols-[560px_1fr] border border-line bg-background/70">
        <div className="flex flex-col px-12 pt-11 pb-10">
          <div className="flex items-center gap-3">
            <img src={icon} alt="" className="size-10 rounded-[11px] shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6)]" />
            <span className="font-mono text-[14px] text-subtle">React · Tailwind CSS · shadcn</span>
          </div>

          <h1 className="hero-title mt-9 w-fit pb-2 text-[82px] leading-[0.96] font-semibold tracking-[-0.05em]">
            Bubble Wrap
            <br />
            Button
          </h1>
          <p className="mt-4 max-w-[440px] text-[22px] leading-[31px] tracking-[-0.01em] text-subtle">
            A confirm button that comes wrapped.<br /><span className="text-foreground">Pop a few and the rest burst on their own.</span>
          </p>

          <div className="mt-auto flex items-end gap-3">
            <span className="font-hand text-[34px] leading-none font-semibold text-foreground">Dhruv Sharma</span>
            <span className="pb-[3px] font-mono text-[15px] text-subtle">@dhruxvsharma</span>
          </div>
        </div>

        {/* The stage, with the button on it. */}
        <div className="relative grid place-items-center overflow-hidden border-l border-line">
          <Board />
          <span aria-hidden className="stage-glow" style={{ "--glow": "oklch(0.6 0.2 262)", width: 620, height: 210 } as CSSProperties} />
          <div className="relative -mt-4 scale-[1.42]">
            <div className="relative h-12 w-64">
              <Rules />
              <Hatch corner="tl" />
              <Hatch corner="br" />
              <span aria-hidden className="absolute inset-x-[9%] -bottom-[2px] h-[10px] rounded-full blur-[5px]" style={{ background: "var(--contact)" }} />
              <BubbleWrapButton tone="color" className="w-64">
                Ship it
              </BubbleWrapButton>
            </div>
          </div>
          <div aria-hidden className="absolute top-12 left-11 -rotate-[5deg] text-subtle">
            <p className="font-hand text-[22px] leading-[20px] font-medium whitespace-pre">{"pop a few.\nthe rest go on their own"}</p>
            <svg viewBox="0 0 60 40" className="mt-1 ml-4 h-11 w-[66px] overflow-visible" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 2 C 10 22, 26 32, 52 34 M44 29 L52 34 L45 39" />
            </svg>
          </div>
          {/* What it says under it on the site, and the six finishes. */}
          <div className="absolute inset-x-0 bottom-[118px] flex flex-col items-center gap-3.5">
            <p className="font-mono text-[14px] text-subtle">wrapped. pop three to open</p>
            <div className="flex items-center gap-2.5">
              {SWATCHES.map((c, i) => (
                <span
                  key={c}
                  className="size-[15px] rounded-full shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18),0_2px_5px_-1px_rgb(0_0_0/0.6)]"
                  style={{ background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${c} 40%, white), ${c} 60%)`, outline: i === 0 ? "1.5px solid color-mix(in oklab, var(--foreground) 50%, transparent)" : undefined, outlineOffset: 2.5 }}
                />
              ))}
            </div>
          </div>
          <p className="absolute right-8 bottom-7 font-mono text-[15px] text-subtle">bubble-wrap-button.vercel.app</p>
        </div>
      </div>
    </div>
  );
}

document.documentElement.classList.add("dark");
document.body.style.margin = "0";
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Card />
  </StrictMode>,
);
