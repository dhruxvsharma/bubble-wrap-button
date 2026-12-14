import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Tune } from "./tune";
import "./index.css";

// ?tune opens the bare specimen sheet used for tuning the feel; everything else gets the page.
const tune = new URLSearchParams(location.search).has("tune");

createRoot(document.getElementById("root")!).render(<StrictMode>{tune ? <Tune /> : <App />}</StrictMode>);
