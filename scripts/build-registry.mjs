// Writes the shadcn registry item for the component, so it installs with:
//   npx shadcn@latest add https://raw.githubusercontent.com/dhruxvsharma/bubble-wrap-button/main/public/r/bubble-wrap-button.json
// Runs before every build, so the published file always matches the source.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../src/components/${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const files = ["bubble-wrap-button.tsx", "bubble-wrap-sound.ts", "bubble-wrap-sound-pops.ts"].map((name) => ({
  path: `components/${name}`,
  type: "registry:ui",
  content: read(name),
}));

const item = {
  $schema: "https://ui.shadcn.com/schema/registry-item.json",
  name: "bubble-wrap-button",
  type: "registry:ui",
  title: "Bubble Wrap Button",
  description:
    "A confirm button under a strip of bubble wrap. Pop a few bubbles and the rest go on their own, the wrap comes off, and it's a real button. Press it and a fresh sheet rolls back on.",
  author: "Dhruv Sharma <https://github.com/dhruxvsharma>",
  dependencies: ["motion", "clsx", "tailwind-merge"],
  registryDependencies: ["utils"],
  files,
  docs: "Live demo: https://bubble-wrap-button.vercel.app · Props and notes: https://github.com/dhruxvsharma/bubble-wrap-button",
  categories: ["button", "animation"],
};

mkdirSync(new URL("../public/r/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/r/bubble-wrap-button.json", import.meta.url), JSON.stringify(item, null, 2) + "\n");
console.log("registry: public/r/bubble-wrap-button.json");
