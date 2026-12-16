import React from "react";
import { AbsoluteFill, Html5Audio, Sequence, staticFile } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { ProgressBar, Subtitle } from "./anim";
import lines from "../../narration/lines.json";
import cues from "./cues.json";
import {
  COLORS,
  NARRATION_LEAD,
  SCENES,
  SCENE_ORDER,
  TRANSITION,
  voiceFrames,
  type SceneKey,
} from "./theme";
import { PainScene } from "./scenes/PainScene";
import { SentryScene } from "./scenes/SentryScene";
import { SelfHostScene } from "./scenes/SelfHostScene";
import { TitleScene } from "./scenes/TitleScene";
import { FlowScene } from "./scenes/FlowScene";
import { StackScene } from "./scenes/StackScene";
import { BreadcrumbScene } from "./scenes/BreadcrumbScene";
import { ReplayScene } from "./scenes/ReplayScene";
import { IssueScene } from "./scenes/IssueScene";
import { ScreensScene } from "./scenes/ScreensScene";
import { SetupScene } from "./scenes/SetupScene";
import { OutroScene } from "./scenes/OutroScene";

const COMPONENTS: Record<SceneKey, React.FC> = {
  pain: PainScene,
  sentry: SentryScene,
  selfHost: SelfHostScene,
  title: TitleScene,
  flow: FlowScene,
  stack: StackScene,
  breadcrumbs: BreadcrumbScene,
  replay: ReplayScene,
  issue: IssueScene,
  screens: ScreensScene,
  setup: SetupScene,
  outro: OutroScene,
};

const NARRATION: Record<string, string> = lines;
/** Measured start (s) of each narration phrase, from `npm run cues` / `npm run narration`. */
const CUES: Record<string, number[]> = cues;

/**
 * Scenes cross-fade into each other. Each one plays its AI voice-over
 * (public/narration/<scene>.wav, from `npm run narration`) with burned-in subtitles.
 */
export const MockSentryIntro: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
    <TransitionSeries>
      {SCENE_ORDER.flatMap((key, i) => {
        const SceneComponent = COMPONENTS[key];
        const voice = voiceFrames(key);
        const scene = (
          <TransitionSeries.Sequence key={key} durationInFrames={SCENES[key]}>
            <SceneComponent />
            {voice ? (
              <Sequence from={NARRATION_LEAD} durationInFrames={voice}>
                <Html5Audio src={staticFile(`narration/${key}.wav`)} />
                <Subtitle text={NARRATION[key]} durationInFrames={voice} phraseStarts={CUES[key]} />
              </Sequence>
            ) : null}
          </TransitionSeries.Sequence>
        );
        return i === 0
          ? [scene]
          : [
              <TransitionSeries.Transition
                key={`${key}-in`}
                presentation={fade()}
                timing={linearTiming({ durationInFrames: TRANSITION })}
              />,
              scene,
            ];
      })}
    </TransitionSeries>
    <ProgressBar />
  </AbsoluteFill>
);
