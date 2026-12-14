import * as React from "react";
import { BubbleWrapButton, type BubbleWrapButtonProps } from "@/components/bubble-wrap-button";

type Tone = NonNullable<BubbleWrapButtonProps["tone"]>;
/** Each finish, with the kind of action it suits. */
const TONES: { tone: Tone; name: string; label?: string; done?: string }[] = [
  { tone: "color", name: "Colour" },
  { tone: "crimson", name: "Crimson", label: "Delete", done: "Deleted" },
  { tone: "amber", name: "Amber", label: "Publish", done: "Published" },
  { tone: "violet", name: "Violet", label: "Generate", done: "Generated" },
  { tone: "mono", name: "Mono" },
  { tone: "pearl", name: "Pearl" },
];

function Specimen({ tone, name, label, done, sound }: (typeof TONES)[number] & { sound: boolean }) {
  const [log, setLog] = React.useState("› wrapped. pop the bubbles to confirm");
  return (
    <div className="flex flex-col items-center gap-5">
      <span className="font-mono text-[11px] tracking-wide text-muted uppercase">{name}</span>
      <BubbleWrapButton
        tone={tone}
        sound={sound}
        onPop={(left) => setLog(left ? `› pop. ${left} to go` : "› last one")}
        onArm={() => setLog("› unwrapped. press to confirm")}
        onClick={() => setLog(`› ${label ?? "Confirm"} pressed`)}
        {...(done ? { confirmedLabel: done } : {})}
      >
        {label}
      </BubbleWrapButton>
      <p className="font-mono text-xs text-muted">{log}</p>
    </div>
  );
}

/** A bare specimen page for tuning the feel: open /?tune. ?tune&only=mono shows one. */
export function Tune() {
  const [sound, setSound] = React.useState(true);
  const [dark, setDark] = React.useState(() => document.documentElement.classList.contains("dark"));
  const only = new URLSearchParams(location.search).get("only");

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <div className="flex flex-col items-center gap-14">
        <div className="grid gap-x-16 gap-y-12 sm:grid-cols-2">
          {TONES.filter((t) => !only || t.tone === only).map((t) => (
            <Specimen key={t.tone} {...t} sound={sound} />
          ))}
        </div>
        <div className="flex gap-2 font-mono text-xs">
          <button className="rounded-md border border-line px-2.5 py-1 text-muted hover:text-foreground" onClick={() => setSound((s) => !s)}>
            sound {sound ? "on" : "off"}
          </button>
          <button className="rounded-md border border-line px-2.5 py-1 text-muted hover:text-foreground" onClick={() => setDark((v) => !v)}>
            {dark ? "light" : "dark"}
          </button>
        </div>
      </div>
    </main>
  );
}
