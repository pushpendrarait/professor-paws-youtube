import React from "react";
import { Composition, Still } from "remotion";
import { EPISODE_01 } from "../content/episode-01.js";
import { EPISODE_01_SHORTS } from "../content/episode-01-shorts.js";
import type { StudioVideoScript } from "../schema/studio.js";
import { EpisodeLongForm } from "./compositions/EpisodeLongForm.js";
import { GeneralVideoComposition } from "./compositions/GeneralVideoComposition.js";
import { ShortTeaser } from "./compositions/ShortTeaser.js";
import { ThumbnailCanvas } from "./compositions/ThumbnailCanvas.js";

const FPS = 30;
type LooseComp = React.ComponentType<Record<string, unknown>>;

const SAMPLE_GENERAL: StudioVideoScript = {
  id: "sample-general",
  channelMode: "general",
  format: "long_form",
  seriesName: "Curiosity Studio Originals",
  title: "Sample Studio Video",
  seoTitle: "Sample Studio Video",
  thumbnailHeadline: "STUDIO VIDEO",
  description: "Sample",
  chapters: [{ timestamp: "00:00", title: "Intro" }],
  durationSec: 24,
  selfDeclaredMadeForKids: false,
  containsSyntheticMedia: true,
  tags: ["studio"],
  hookSummary: "Sample",
  monetizationStrategy: "Sample",
  scriptSource: "template_blueprint",
  scenes: [
    {
      id: "s1",
      title: "Opening Hook",
      stage: "cold_open",
      durationSec: 8,
      backdropTheme: "storm_mystery",
      veoPrompt: "Cinematic opening visual",
      activeCharacters: ["narrator"],
      lines: [{ speaker: "narrator", text: "Welcome to the studio.", emotion: "excited", durationSec: 8, sfxCue: "pop" }],
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="EpisodeLongForm"
        component={EpisodeLongForm as unknown as LooseComp}
        durationInFrames={Math.round(EPISODE_01.durationSec * FPS)}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          episode: EPISODE_01,
        }}
      />

      <Composition
        id="ShortTeaser"
        component={ShortTeaser as unknown as LooseComp}
        durationInFrames={Math.round(EPISODE_01_SHORTS[0].durationSec * FPS)}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{
          short: EPISODE_01_SHORTS[0],
        }}
      />

      <Composition
        id="GeneralLongForm"
        component={GeneralVideoComposition as unknown as LooseComp}
        durationInFrames={Math.round(SAMPLE_GENERAL.durationSec * FPS)}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{
          script: SAMPLE_GENERAL,
        }}
      />

      <Composition
        id="GeneralShort"
        component={GeneralVideoComposition as unknown as LooseComp}
        durationInFrames={Math.round(SAMPLE_GENERAL.durationSec * FPS)}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{
          script: { ...SAMPLE_GENERAL, format: "short" },
        }}
      />

      <Still
        id="EpisodeThumbnail"
        component={ThumbnailCanvas as unknown as LooseComp}
        width={1280}
        height={720}
        defaultProps={{
          episode: EPISODE_01,
        }}
      />
    </>
  );
};
