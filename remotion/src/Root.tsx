import { Composition } from "remotion";
import { MockSentryIntro } from "./MockSentryIntro";
import { FPS, TOTAL_FRAMES } from "./MockSentryIntro/theme";

// Each <Composition> is an entry in the Remotion Studio sidebar.
// Render with: npx remotion render MockSentryIntro out/mock-sentry-intro.mp4
export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="MockSentryIntro"
      component={MockSentryIntro}
      durationInFrames={TOTAL_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
    />
  );
};
