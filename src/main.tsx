import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Tune } from "./tune";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import "./index.css";

// ?tune opens the bare specimen sheet used for tuning the feel; everything else gets the page.
const tune = new URLSearchParams(location.search).has("tune");

createRoot(document.getElementById("root")!).render(<StrictMode>{tune ? <Tune /> : <App />}</StrictMode>);

// A long, soft glide on the wheel and on in-page links, landing below the nav. Left to the
// browser when someone's asked for less motion, and on touch, where native scrolling is best.
if (!tune && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, anchors: { offset: -84, duration: 1.3 }, autoRaf: true });
  (window as unknown as { lenis: Lenis }).lenis = lenis;
}
