import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { concatAndMasterAudio } from "../audio/mastering.js";
import { synthesizeScenesAudio } from "../providers/elevenlabs.js";
import { exportVisualPromptManifest } from "../providers/visuals.js";
import type { EpisodeScript, ShortScript } from "../schema/episode.js";

const REMOTION_ENTRY = path.resolve("src/remotion/index.ts");
const PUBLIC_AUDIO_DIR = path.resolve("public/audio");

function resolveChromeExecutable(): string | undefined {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function prepareRemotionBundle(): Promise<string> {
  return bundle({
    entryPoint: REMOTION_ENTRY,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        extensionAlias: {
          ...(config.resolve?.extensionAlias ?? {}),
          ".js": [".ts", ".tsx", ".js"],
          ".jsx": [".tsx", ".jsx"],
        },
      },
    }),
  });
}

export async function renderEpisodeThumbnail(
  episode: EpisodeScript,
  outDir = "out/thumbnails"
): Promise<{ outputPath: string; sizeBytes: number }> {
  const bundleLocation = await prepareRemotionBundle();
  const browserExecutable = resolveChromeExecutable();
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "EpisodeThumbnail",
    inputProps: { episode },
    browserExecutable,
  });

  const absOut = path.resolve(outDir, `${episode.id}-thumbnail.png`);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  await renderStill({
    composition,
    serveUrl: bundleLocation,
    output: absOut,
    inputProps: { episode },
    imageFormat: "png",
    browserExecutable,
  });

  const stats = fs.statSync(absOut);
  return { outputPath: absOut, sizeBytes: stats.size };
}

export async function renderShortVideo(
  short: ShortScript,
  outDir = "out/shorts"
): Promise<{ outputPath: string; audioPath: string; manifestPath: string; lufsStats: unknown }> {
  const workDir = path.resolve("tmp/audio", short.id);
  const { results } = await synthesizeScenesAudio(short.scenes, workDir);
  const masteredAudioPath = path.join(PUBLIC_AUDIO_DIR, `${short.id}-master.m4a`);
  const lufsStats = await concatAndMasterAudio(
    results.map((r) => r.filePath),
    masteredAudioPath
  );

  const { manifestPath } = exportVisualPromptManifest(short.id, short.scenes, path.resolve(outDir));
  const bundleLocation = await prepareRemotionBundle();
  const inputProps = {
    short,
    audioRelativePath: `audio/${short.id}-master.m4a`,
  };

  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "ShortTeaser",
    inputProps,
  });

  const absOut = path.resolve(outDir, `${short.id}.mp4`);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  await renderMedia({
    composition: {
      ...composition,
      durationInFrames: Math.round(short.durationSec * 30),
    },
    serveUrl: bundleLocation,
    codec: "h264",
    outputLocation: absOut,
    inputProps,
  });

  return {
    outputPath: absOut,
    audioPath: masteredAudioPath,
    manifestPath,
    lufsStats,
  };
}

export async function renderEpisodeVideo(
  episode: EpisodeScript,
  options: { previewOnly?: boolean; outDir?: string } = {}
): Promise<{ outputPath: string; audioPath: string; manifestPath: string; lufsStats: unknown }> {
  const outDir = options.outDir ?? "out/episodes";
  const workDir = path.resolve("tmp/audio", episode.id);
  const targetScenes = options.previewOnly ? episode.scenes.slice(0, 1) : episode.scenes;
  const previewDuration = targetScenes.reduce((acc, s) => acc + s.durationSec, 0);

  const { results } = await synthesizeScenesAudio(targetScenes, workDir);
  const audioFileName = `${episode.id}${options.previewOnly ? "-preview" : ""}-master.m4a`;
  const masteredAudioPath = path.join(PUBLIC_AUDIO_DIR, audioFileName);
  const lufsStats = await concatAndMasterAudio(
    results.map((r) => r.filePath),
    masteredAudioPath
  );

  const { manifestPath } = exportVisualPromptManifest(episode.id, episode.scenes, path.resolve(outDir));
  const bundleLocation = await prepareRemotionBundle();
  const inputProps = {
    episode,
    audioRelativePath: `audio/${audioFileName}`,
  };

  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "EpisodeLongForm",
    inputProps,
  });

  const suffix = options.previewOnly ? "-preview" : "";
  const absOut = path.resolve(outDir, `${episode.id}${suffix}.mp4`);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  await renderMedia({
    composition: {
      ...composition,
      durationInFrames: Math.round((options.previewOnly ? previewDuration : episode.durationSec) * 30),
    },
    serveUrl: bundleLocation,
    codec: "h264",
    outputLocation: absOut,
    inputProps,
  });

  return {
    outputPath: absOut,
    audioPath: masteredAudioPath,
    manifestPath,
    lufsStats,
  };
}
