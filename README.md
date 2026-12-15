# Bubble Wrap Button

**A React confirm button under a strip of bubble wrap.**

[Live demo](https://bubble-wrap-button.vercel.app) · [Install](#use-it-in-your-project) · [Props](#props) · [Good to know](#good-to-know)

[![Bubble Wrap Button: a blue button under a strip of bubble wrap](public/og.png)](https://bubble-wrap-button.vercel.app)

<a href="https://vibrant.design/feed/azw03x8-glowing-confirm-button" target="_blank" title="Featured on Vibrant Design"><img src="https://vibrant.design/badges/brand-blue.svg" alt="Featured on Vibrant Design" width="192" height="54"></a>

The button comes wrapped. Its label reads through a strip of bubble wrap, and pressing it does nothing yet: pop a few bubbles first. Press one and it gives under your thumb, then goes. Roll a thumb along the sheet and a row goes. After three, every bubble left bursts on its own, in a wave from the last one you popped, and the wrap comes off. Now it's a real button. Press it and the action runs, and a moment later a fresh sheet, with new creases, rolls back over it.

Built with React, Motion and Tailwind CSS. The bubbles are drawn in SVG, each one slightly different.

## Run the demo

```bash
pnpm install
pnpm dev
```

Open `/?tune` for a bare sheet of all six finishes.

## Use it in your project

### With the shadcn CLI

```bash
npx shadcn@latest add https://raw.githubusercontent.com/dhruxvsharma/bubble-wrap-button/main/public/r/bubble-wrap-button.json
```

This adds `components/bubble-wrap-button.tsx` and its two sound files, and installs `motion`, `clsx` and `tailwind-merge`.

### By hand

Copy the three files in [`src/components/`](src/components/) into your project and install their dependencies:

```bash
pnpm add motion clsx tailwind-merge
```

It needs React 19 and Tailwind CSS v4. It imports `cn` from `@/lib/utils`, the usual shadcn/ui helper:

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

The focus ring uses the shadcn/ui `ring` and `background` theme colours. If your project doesn't define them, see [`src/index.css`](src/index.css).

```tsx
import { BubbleWrapButton } from "@/components/bubble-wrap-button";

export function Ship() {
  return (
    <BubbleWrapButton confirmedLabel="Shipped" sound onArm={() => console.log("unwrapped")} onClick={() => ship()}>
      Ship it
    </BubbleWrapButton>
  );
}
```

## Props

Any other `<button>` attributes are passed through to the button.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `children` | `React.ReactNode` | `"Confirm"` | The action, read through the wrap. |
| `popsToArm` | `number` | `3` | Bubbles to pop before the rest go on their own. |
| `tone` | `"color" \| "crimson" \| "amber" \| "violet" \| "mono" \| "pearl"` | `"color"` | The finish, and what it turns to when pressed. |
| `confirmedLabel` | `React.ReactNode` | `"Confirmed"` | What the button says once pressed. |
| `resetAfter` | `number` | `1600` | Milliseconds after a press before a fresh sheet rolls on. `0` keeps it unwrapped. |
| `bubbleSize` | `number` | `14` | Diameter of a bubble, in pixels. The sheet fills the button with as many as fit. |
| `sound` | `boolean` | `false` | Plays the pops, the crinkle of the wrap coming off and the fresh sheet. |
| `onPop` | `(remaining: number) => void` | - | Fired after each pop, with how many are still needed. |
| `onArm` | `() => void` | - | Fired when the wrap comes off and the button can be pressed. |
| `onClick` | `React.MouseEventHandler` | - | Fired only once the button is unwrapped. Presses on the wrap never reach it. |
| `disabled` | `boolean` | `false` | Nothing pops and nothing presses. |
| `className` | `string` | - | Extra classes for the button. |

## Good to know

- **Finishes:** `color` is blue glass turning green. `crimson` is for destructive actions, and settles into a deep charcoal-red rather than a cheer. `amber` is warm honey, `violet` deepens to mint, `mono` is black glass turning white porcelain, and `pearl` is frosted white glass turning black. Retint any of them with `--wrap-surface` and `--wrap-done`.
- **Keyboard:** <kbd>Enter</kbd> or <kbd>Space</kbd> pops the next bubble, left to right, the way a thumb works along a sheet. Once it's unwrapped, the next press runs the action. Holding the key down never carries straight into it.
- **Screen readers:** it's a real `<button>`. Its name says how many bubbles are left to pop, then that it's unwrapping, then that it's done.
- **Touch:** press with a finger and roll it along the sheet. Each pop is a light haptic tick on phones that have one, and the page holds still under your finger.
- **Sound:** every pop is one of seven real close-up recordings ("Bubble wrap: Breakouts" by Joseph Sardin, BigSoundBank.com, CC0), picked at random, nudged in pitch, and placed left to right where its bubble sits. The rest is synthesized to match, so there are no audio files to load. Browsers only allow sound after a gesture, so nothing plays before the first press.
- **Reduced motion:** no squeeze, no wave and no roll. Bubbles go the moment they're pressed, and the wrap simply fades.
- The button is 48px tall and at least 256px wide. A wider label or a `className` width works, and the sheet fills whatever width it's given.

## Author

Designed and built by **Dhruv Sharma** ([@dhruxvsharma](https://x.com/dhruxvsharma)), a designer learning design engineering. I also edit videos and make content. Find me as **dhruxvsharma** on [X](https://x.com/dhruxvsharma), [LinkedIn](https://www.linkedin.com/in/dhruxvsharma/) and [GitHub](https://github.com/dhruxvsharma).

More of my buttons and bits: [Safety Match](https://safety-match.vercel.app), [Tamper Seal Button](https://tamper-seal-button.vercel.app) and [Notchbar](https://notchbar-kappa.vercel.app).

If you use it, a star on the repo helps other people find it.

## License

[MIT](LICENSE)
