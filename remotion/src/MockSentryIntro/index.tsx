import React from "react";
import {
  AbsoluteFill,
  Html5Audio,
  Sequence,
  Series,
  staticFile,
} from "remotion";
import { COLORS, NARRATION_LEAD, SCENES, type SceneKey } from "./theme";
import { SentryScene } from "./scenes/SentryScene";
import { SelfHostScene } from "./scenes/SelfHostScene";
import { TitleScene } from "./scenes/TitleScene";
import { FlowScene } from "./scenes/FlowScene";
import { BreadcrumbScene } from "./scenes/BreadcrumbScene";
import { ScreensScene } from "./scenes/ScreensScene";
import { SetupScene } from "./scenes/SetupScene";
import { OutroScene } from "./scenes/OutroScene";

const ORDER: [SceneKey, React.FC][] = [
  ["sentry", SentryScene],
  ["selfHost", SelfHostScene],
  ["title", TitleScene],
  ["flow", FlowScene],
  ["breadcrumbs", BreadcrumbScene],
  ["screens", ScreensScene],
  ["setup", SetupScene],
  ["outro", OutroScene],
];

/** Each scene plays its AI voice-over (public/narration/<scene>.wav, from `npm run narration`). */
export const MockSentryIntro: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
    <Series>
      {ORDER.map(([key, SceneComponent]) => (
        <Series.Sequence key={key} durationInFrames={SCENES[key]}>
          <SceneComponent />
          <Sequence from={NARRATION_LEAD} layout="none">
            <Html5Audio src={staticFile(`narration/${key}.wav`)} />
          </Sequence>
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
