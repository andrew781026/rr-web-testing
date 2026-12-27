import React from "react";
import {
  AbsoluteFill,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { COLORS, FONT, FPS } from "./theme";

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

/** 0 → 1 spring that starts at `delay` frames. */
export const useEnter = (delay = 0, damping = 200) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping } });
};

/** Fade + rise in. */
export const Appear: React.FC<{
  delay?: number;
  distance?: number;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ delay = 0, distance = 40, style, children }) => {
  const p = useEnter(delay);
  return (
    <div
      style={{
        opacity: p,
        transform: `translateY(${(1 - p) * distance}px)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

/** Full-frame scene; scenes cross-fade into each other (see `index.tsx`). */
export const Scene: React.FC<{
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ children, style }) => (
  <AbsoluteFill
    style={{
      backgroundColor: COLORS.bg,
      color: COLORS.text,
      fontFamily: FONT,
      padding: "90px 140px 150px",
      ...style,
    }}
  >
    {children}
  </AbsoluteFill>
);

/** Words the voice spells out loosely, shown in their written form in subtitles. */
const WRITTEN: [RegExp, string][] = [
  [/mock sentry/g, "mock-sentry"],
  [/data sentry id/g, "data-sentry-id"],
  [/兩點四十七分/g, "2:47"],
  [/使用者說壞了/g, "使用者說「壞了」"],
];

/** Splits narration into subtitle cues at sentence ends, and at commas when a sentence runs long. */
const toCues = (text: string, maxChars = 26) => {
  const sentences = text.match(/[^。？！]+[。？！]?/g) ?? [];
  return sentences.flatMap((sentence) => {
    if (sentence.length <= maxChars) return [sentence];
    const parts = sentence.match(/[^，：；]+[，：；]?/g) ?? [sentence];
    const cues: string[] = [];
    for (const part of parts) {
      const last = cues.length - 1;
      if (last >= 0 && cues[last].length + part.length <= maxChars) cues[last] += part;
      else cues.push(part);
    }
    return cues;
  });
};

/** Narration phrases, split like `scripts/cues.mjs` does when it measures their start times. */
const PHRASE = /[^，。？！：；、]+[，。？！：；、]?/g;

/**
 * Frame each cue starts at. Cues always begin at a phrase boundary, so with the phrases' measured
 * start times (`cues.json`, seconds) a cue starts when the voice reaches its first phrase; without
 * them (or if the phrase count doesn't match), cues are timed by their share of the characters.
 */
const cueStarts = (text: string, cues: string[], durationInFrames: number, phraseStarts?: number[]) => {
  const phrases = text.match(PHRASE) ?? [];
  const measured = phraseStarts && phraseStarts.length === phrases.length;
  const offsets = phrases.map((_, i) => phrases.slice(0, i).join("").length);
  let at = 0;
  return cues.map((c) => {
    const i = offsets.indexOf(at);
    const start =
      measured && i >= 0 ? phraseStarts[i] * FPS : (at / text.length) * durationInFrames;
    at += c.length;
    return start;
  });
};

/**
 * Burned-in subtitles for one scene's narration, from frame 0 of the enclosing Sequence (where the
 * voice-over starts) to `durationInFrames` (its length). Each cue stays up until the next one starts.
 */
export const Subtitle: React.FC<{ text: string; durationInFrames: number; phraseStarts?: number[] }> = ({
  text,
  durationInFrames,
  phraseStarts,
}) => {
  const frame = useCurrentFrame();
  const cues = toCues(text);
  const starts = cueStarts(text, cues, durationInFrames, phraseStarts);
  const cue = cues.filter((_, i) => frame >= starts[i]).pop();
  if (!cue || frame >= durationInFrames) return null;
  const shown = WRITTEN.reduce((t, [from, to]) => t.replace(from, to), cue).replace(/[，。：；]$/, "");
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 46 }}>
      <div
        style={{
          fontFamily: FONT,
          fontSize: 38,
          color: "#fff",
          background: "rgba(10,10,14,0.72)",
          padding: "10px 28px",
          borderRadius: 12,
          letterSpacing: 1,
        }}
      >
        {shown}
      </div>
    </AbsoluteFill>
  );
};

/** Thin bar along the bottom edge showing how far into the video we are. */
export const ProgressBar: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end" }}>
      <div
        style={{
          height: 5,
          width: `${(frame / (durationInFrames - 1)) * 100}%`,
          background: COLORS.accent,
          opacity: 0.8,
        }}
      />
    </AbsoluteFill>
  );
};

/** How far down a settling heading starts: roughly the middle of the content area. */
const SETTLE_DROP = 300;

/**
 * Scene title. With `settleAt`, it starts larger in the middle of the empty frame while the
 * voice-over asks the question, then moves up into place as the scene's content arrives.
 */
export const Heading: React.FC<{
  children: React.ReactNode;
  delay?: number;
  settleAt?: number;
  /** How much larger a settling heading starts (keep long headings at 1 so they fit the frame). */
  settleScale?: number;
}> = ({ children, delay = 0, settleAt, settleScale = 1.25 }) => {
  const frame = useCurrentFrame();
  const big =
    settleAt === undefined
      ? 0
      : 1 - spring({ frame: frame - (settleAt - 18), fps: FPS, config: { damping: 200 }, durationInFrames: 18 });
  return (
    <Appear delay={delay}>
      <h1
        style={{
          margin: 0,
          fontSize: 72,
          fontWeight: 700,
          color: COLORS.heading,
          letterSpacing: 2,
          transform: `translateY(${big * SETTLE_DROP}px) scale(${1 + big * (settleScale - 1)})`,
          transformOrigin: "left center",
        }}
      >
        {children}
      </h1>
    </Appear>
  );
};

export { clamp };
