import { Composition } from "remotion";
import { MockSentryIntro } from "./MockSentryIntro";
import { FPS, TOTAL_FRAMES } from "./MockSentryIntro/theme";
import { RrWebIntro, RR_TOTAL_FRAMES } from "./RrWebIntro";

// Each <Composition> is an entry in the Remotion Studio sidebar.
// Render with: npx remotion render MockSentryIntro out/mock-sentry-intro.mp4
export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MockSentryIntro"
        component={MockSentryIntro}
        durationInFrames={TOTAL_FRAMES}
        fps={FPS}
        width={1920}
        height={1080}
      />
      <Composition
        id="RrWebIntro"
        component={RrWebIntro}
        durationInFrames={RR_TOTAL_FRAMES}
        fps={FPS}
        width={1920}
        height={1080}
      />
    </>
  );
};
