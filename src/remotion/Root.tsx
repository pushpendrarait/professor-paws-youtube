import React from "react";
import { Composition, Still } from "remotion";
import { EPISODE_01 } from "../../content/episode-01.js";
import { EPISODE_01_SHORTS } from "../../content/episode-01-shorts.js";
import { EpisodeLongForm } from "./compositions/EpisodeLongForm.js";
import { ShortTeaser } from "./compositions/ShortTeaser.js";
import { ThumbnailCanvas } from "./compositions/ThumbnailCanvas.js";

const FPS = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="EpisodeLongForm"
        component={EpisodeLongForm}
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
        component={ShortTeaser}
        durationInFrames={Math.round(EPISODE_01_SHORTS[0].durationSec * FPS)}
        fps={FPS}
        width={1080}
        height={1920}
        defaultProps={{
          short: EPISODE_01_SHORTS[0],
        }}
      />

      <Still
        id="EpisodeThumbnail"
        component={ThumbnailCanvas}
        width={1280}
        height={720}
        defaultProps={{
          episode: EPISODE_01,
        }}
      />
    </>
  );
};
