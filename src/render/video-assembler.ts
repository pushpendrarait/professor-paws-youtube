import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { probeMediaDurationSec, resolveFfmpegBinary } from "../audio/mastering.ts";
import type { StudioVideoScript } from "../schema/studio.ts";
import { EPISODE_01 } from "../content/episode-01.ts";

const execFileAsync = promisify(execFile);
const REMOTION_ENTRY = path.resolve("src/remotion/index.ts");

function formatSrtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const hours = Math.floor(ms / 3_600_000);
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  const secs = Math.floor((ms % 60_000) / 1000);
  const remMs = ms % 1000;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(remMs).padStart(3, "0")}`;
}

export function generateSrtCaptions(script: StudioVideoScript, outPath: string): string {
  const entries: string[] = [];
  let cursor = 0;
  let counter = 1;

  for (const scene of script.scenes) {
    for (const line of scene.lines) {
      const start = cursor;
      const end = cursor + Math.max(1.5, line.durationSec);
      entries.push(`${counter++}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${line.text.trim()}\n`);
      cursor = end;
    }
  }

  const absOut = path.resolve(outPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, entries.join("\n"), "utf8");
  return absOut;
}

function escapeFfmpegFilterPath(filePath: string): string {
  return filePath
    .replace(/\\/g, "/")
    .replace(/^([A-Za-z]):/, "$1\\:")
    .replace(/'/g, "\\'");
}

export async function assembleVeoVideo(params: {
  script: StudioVideoScript;
  veoClips: Array<{ sceneId: string; clipPath: string; durationSec: number }>;
  audioMasterPath: string;
  captionsPath: string;
  outVideoPath: string;
  workDir: string;
}): Promise<{ finalVideoPath: string; sizeBytes: number; durationSec: number }> {
  const ffmpegBin = resolveFfmpegBinary();
  if (!ffmpegBin) {
    throw new Error("FFmpeg binary not found in node_modules/ffmpeg-static.");
  }

  const { script, veoClips, audioMasterPath, captionsPath, outVideoPath, workDir } = params;
  const absOut = path.resolve(outVideoPath);
  const absWork = path.resolve(workDir);
  fs.mkdirSync(absWork, { recursive: true });
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const width = script.format === "short" ? 1080 : 1920;
  const height = script.format === "short" ? 1920 : 1080;

  // Match total video duration to the mastered voiceover track if audio is longer than sum of scene durations
  const actualAudioSec = await probeMediaDurationSec(audioMasterPath);
  const scriptSumSec = script.scenes.reduce((acc, s) => acc + s.durationSec, 0) || 1;
  const timeScale = actualAudioSec > 0 ? actualAudioSec / scriptSumSec : 1;

  const normalizedClips: string[] = [];
  for (let i = 0; i < veoClips.length; i++) {
    const clip = veoClips[i];
    const targetSec = Math.max(2, Number((clip.durationSec * timeScale).toFixed(2)));
    const normPath = path.join(absWork, `norm-${String(i + 1).padStart(3, "0")}.mp4`);

    // Loop clip smoothly if target scene speech is longer than Veo clip duration, normalize resolution & fps
    await execFileAsync(ffmpegBin, [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      path.resolve(clip.clipPath),
      "-t",
      String(targetSec),
      "-vf",
      `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30,format=yuv420p`,
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "21",
      normPath,
    ]);
    normalizedClips.push(normPath);
  }

  const concatList = path.join(absWork, "video-concat.txt");
  fs.writeFileSync(
    concatList,
    normalizedClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
    "utf8"
  );

  const rawConcatVideo = path.join(absWork, "concat-video.mp4");
  await execFileAsync(ffmpegBin, [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatList,
    "-c",
    "copy",
    rawConcatVideo,
  ]);

  // Burn in clean SRT captions and mux mastered -14 LUFS voiceover
  const subtitleFilter = `subtitles='${escapeFfmpegFilterPath(path.resolve(captionsPath))}':force_style='FontName=Arial,FontSize=${
    script.format === "short" ? 16 : 20
  },PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=3,Outline=2,Alignment=2,MarginV=${
    script.format === "short" ? 70 : 42
  }'`;

  try {
    await execFileAsync(ffmpegBin, [
      "-y",
      "-i",
      rawConcatVideo,
      "-i",
      path.resolve(audioMasterPath),
      "-vf",
      subtitleFilter,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "libx264",
      "-preset",
      "fast",
      "-crf",
      "20",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      absOut,
    ]);
  } catch {
    // Fallback without libass burn-in if fontconfig/ass has an environment issue
    await execFileAsync(ffmpegBin, [
      "-y",
      "-i",
      rawConcatVideo,
      "-i",
      path.resolve(audioMasterPath),
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-shortest",
      "-movflags",
      "+faststart",
      absOut,
    ]);
  }

  const sizeBytes = fs.statSync(absOut).size;
  const durationSec = await probeMediaDurationSec(absOut);
  return { finalVideoPath: absOut, sizeBytes, durationSec };
}

let cachedBundleUrl: string | null = null;

async function getRemotionBundle(): Promise<string> {
  if (cachedBundleUrl) return cachedBundleUrl;
  cachedBundleUrl = await bundle({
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
  return cachedBundleUrl;
}

function resolveChromeExecutable(): string | undefined {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  return candidates.find((p) => fs.existsSync(p));
}

export async function assembleRemotionStudioVideo(params: {
  script: StudioVideoScript;
  audioMasterPath: string;
  outVideoPath: string;
  onProgress?: (pct: number) => void;
}): Promise<{ finalVideoPath: string; sizeBytes: number; durationSec: number }> {
  const { script, audioMasterPath, outVideoPath, onProgress } = params;
  const absOut = path.resolve(outVideoPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  const browserExecutable = resolveChromeExecutable();

  // Copy mastered audio into Remotion public/audio so staticFile() resolves cleanly
  const publicAudioDir = path.resolve("public/audio");
  fs.mkdirSync(publicAudioDir, { recursive: true });
  const ext = path.extname(audioMasterPath) || ".m4a";
  const publicAudioFile = `${script.id}-${Date.now()}${ext}`;
  const publicAudioDest = path.join(publicAudioDir, publicAudioFile);
  fs.copyFileSync(path.resolve(audioMasterPath), publicAudioDest);

  try {
    const bundleLocation = await getRemotionBundle();
    const measuredAudioSec = await probeMediaDurationSec(audioMasterPath);
    const totalSec = Math.max(script.durationSec, measuredAudioSec || script.durationSec);
    const durationInFrames = Math.max(90, Math.round(totalSec * 30));

    let compositionId = script.format === "short" ? "GeneralShort" : "GeneralLongForm";
    let inputProps: Record<string, unknown> = {
      script,
      audioRelativePath: `audio/${publicAudioFile}`,
    };

    if (script.channelMode === "kids_stem") {
      if (script.format === "short") {
        compositionId = "ShortTeaser";
        inputProps = {
          short: {
            id: script.id,
            shortNumber: 1,
            parentEpisodeId: script.id,
            title: script.title,
            seoTitle: script.seoTitle,
            description: script.description,
            hookBanner: script.thumbnailHeadline,
            durationSec: totalSec,
            selfDeclaredMadeForKids: true,
            containsSyntheticMedia: script.containsSyntheticMedia,
            relatedVideoTitle: script.title,
            tags: script.tags,
            scenes: script.scenes.map((s) => ({
              ...s,
              visualMode: "remotion_25d" as const,
              visualPrompt: s.veoPrompt,
              stage: (s.stage === "short_hook" || s.stage === "short_clue" || s.stage === "short_riddle"
                ? s.stage
                : "short_hook") as "short_hook" | "short_clue" | "short_riddle",
            })),
          },
          audioRelativePath: `audio/${publicAudioFile}`,
        };
      } else {
        compositionId = "EpisodeLongForm";
        inputProps = {
          episode: {
            ...EPISODE_01,
            id: script.id,
            episodeNumber: 1,
            seriesName: script.seriesName,
            title: script.title,
            seoTitle: script.seoTitle,
            thumbnailHeadline: script.thumbnailHeadline,
            description: script.description,
            chapters: script.chapters,
            durationSec: totalSec,
            selfDeclaredMadeForKids: true,
            containsSyntheticMedia: script.containsSyntheticMedia,
            tags: script.tags,
            scenes: script.scenes.map((s) => ({
              ...s,
              visualMode: "remotion_25d" as const,
              visualPrompt: s.veoPrompt,
              stage: (s.stage === "cold_open" ||
              s.stage === "setup_clues" ||
              s.stage === "riddle_pause" ||
              s.stage === "experiment_reveal" ||
              s.stage === "cliffhanger"
                ? s.stage
                : "setup_clues") as "cold_open" | "setup_clues" | "riddle_pause" | "experiment_reveal" | "cliffhanger",
            })),
          },
          audioRelativePath: `audio/${publicAudioFile}`,
        };
      }
    }

    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: compositionId,
      inputProps,
      browserExecutable,
    });

    await renderMedia({
      composition: {
        ...composition,
        durationInFrames,
      },
      serveUrl: bundleLocation,
      codec: "h264",
      outputLocation: absOut,
      inputProps,
      browserExecutable,
      onProgress: ({ progress }) => {
        onProgress?.(Math.round(progress * 100));
      },
    });

    const sizeBytes = fs.statSync(absOut).size;
    return { finalVideoPath: absOut, sizeBytes, durationSec: totalSec };
  } finally {
    if (fs.existsSync(publicAudioDest)) {
      fs.unlinkSync(publicAudioDest);
    }
  }
}
