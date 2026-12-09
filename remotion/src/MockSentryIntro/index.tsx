import React from "react";
import { AbsoluteFill, Series } from "remotion";
import { COLORS, SCENES } from "./theme";
import { SentryScene } from "./scenes/SentryScene";
import { SelfHostScene } from "./scenes/SelfHostScene";
import { TitleScene } from "./scenes/TitleScene";
import { FlowScene } from "./scenes/FlowScene";
import { BreadcrumbScene } from "./scenes/BreadcrumbScene";
import { ScreensScene } from "./scenes/ScreensScene";
import { SetupScene } from "./scenes/SetupScene";
import { OutroScene } from "./scenes/OutroScene";

export const MockSentryIntro: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
    <Series>
      <Series.Sequence durationInFrames={SCENES.sentry}>
        <SentryScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.selfHost}>
        <SelfHostScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.title}>
        <TitleScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.flow}>
        <FlowScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.breadcrumbs}>
        <BreadcrumbScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.screens}>
        <ScreensScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.setup}>
        <SetupScene />
      </Series.Sequence>
      <Series.Sequence durationInFrames={SCENES.outro}>
        <OutroScene />
      </Series.Sequence>
    </Series>
  </AbsoluteFill>
);
