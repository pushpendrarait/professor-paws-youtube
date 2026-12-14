import fs from "node:fs";
import path from "node:path";
import { concatAndMasterAudio } from "./audio/mastering.ts";
import { CHARACTER_BIBLE } from "./config/character-bible.ts";
import { loadDotEnv } from "./config/env.ts";
import { EPISODE_01 } from "./content/episode-01.ts";
import { EPISODE_01_SHORTS } from "./content/episode-01-shorts.ts";
import { writeLaunchCalendarArtifact } from "./growth/launch-calendar.ts";
import { synthesizeScenesAudio } from "./providers/elevenlabs.ts";
import { exportVisualPromptManifest } from "./providers/visuals.ts";
import { auditEpisodeScript, auditShortScript, auditThumbnailFile } from "./qa/coppa-safety-qa.ts";
import { exportStoryboardHtml, renderThumbnailWithHeadlessBrowser } from "./render/thumbnail-chrome.ts";
import { runLocalOAuthBootstrap } from "./youtube/auth.ts";
import { uploadVideoToYouTube } from "./youtube/uploader.ts";

loadDotEnv();

function parseFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);

  switch (command) {
    case "export:batch": {
      fs.mkdirSync("content/episodes", { recursive: true });
      fs.mkdirSync("content/shorts", { recursive: true });
      fs.mkdirSync("assets", { recursive: true });

      fs.writeFileSync("assets/character-bible.json", JSON.stringify(CHARACTER_BIBLE, null, 2));
      fs.writeFileSync("content/episodes/ep01-why-do-clouds-float.json", JSON.stringify(EPISODE_01, null, 2));
      for (const s of EPISODE_01_SHORTS) {
        fs.writeFileSync(`content/shorts/${s.id}.json`, JSON.stringify(s, null, 2));
      }
      const calPath = writeLaunchCalendarArtifact("content/growth/30-day-launch-plan.json");
      const visualEp = exportVisualPromptManifest(EPISODE_01.id, EPISODE_01.scenes, "out/episodes");
      const storyboardPath = exportStoryboardHtml(EPISODE_01, "out/storyboard");

      console.log("Exported batch deliverables:");
      console.log(" - Character Bible: assets/character-bible.json");
      console.log(" - Episode 1 JSON: content/episodes/ep01-why-do-clouds-float.json");
      console.log(" - Shorts JSONs: content/shorts/ep01-short-01..03.json");
      console.log(" - 30-Day Launch Plan:", calPath);
      console.log(" - Visual Prompt & Cost Manifest:", visualEp.manifestPath, `($${visualEp.totalEstimatedUsd} est.)`);
      console.log(" - Storyboard Preview:", storyboardPath);
      break;
    }

    case "render:thumbnail": {
      const result = await renderThumbnailWithHeadlessBrowser(EPISODE_01);
      console.log("Rendered thumbnail PNG:", result);
      break;
    }

    case "render:audio": {
      const target = parseFlag(args, "--target") ?? "ep01";
      if (target.startsWith("ep01-short")) {
        const short = EPISODE_01_SHORTS.find((s) => s.id === target) ?? EPISODE_01_SHORTS[0];
        const synth = await synthesizeScenesAudio(short.scenes, path.resolve("tmp/audio", short.id));
        const mastered = await concatAndMasterAudio(
          synth.results.map((r) => r.filePath),
          path.resolve("out/audio", `${short.id}-master.m4a`)
        );
        console.log("Mastered Short audio:", { synthChars: synth.totalChars, mastered });
      } else {
        const synth = await synthesizeScenesAudio(EPISODE_01.scenes, path.resolve("tmp/audio", EPISODE_01.id));
        const mastered = await concatAndMasterAudio(
          synth.results.map((r) => r.filePath),
          path.resolve("out/audio", `${EPISODE_01.id}-master.m4a`)
        );
        console.log("Mastered Episode audio:", { synthChars: synth.totalChars, mastered });
      }
      break;
    }

    case "qa": {
      const reports = [
        auditEpisodeScript(EPISODE_01),
        ...EPISODE_01_SHORTS.map((s) => auditShortScript(s)),
      ];
      const thumbPath = path.resolve("out/thumbnails/ep01-thumbnail.png");
      if (fs.existsSync(thumbPath)) {
        reports.push(auditThumbnailFile("ep01-thumbnail", thumbPath));
      }

      fs.mkdirSync("out/qa", { recursive: true });
      const outPath = path.resolve("out/qa/ep01-qa-report.json");
      fs.writeFileSync(outPath, JSON.stringify(reports, null, 2));

      const allPassed = reports.every((r) => r.overallPassed);
      console.log(`QA Audit complete (${reports.length} assets). Overall passed: ${allPassed}. Report: ${outPath}`);
      if (!allPassed) {
        process.exitCode = 1;
      }
      break;
    }

    case "auth:youtube": {
      await runLocalOAuthBootstrap();
      break;
    }

    case "upload": {
      const dryRun = hasFlag(args, "--dry-run");
      const isShort = hasFlag(args, "--short");
      if (isShort) {
        const shortId = parseFlag(args, "--short") ?? "ep01-short-01";
        const short = EPISODE_01_SHORTS.find((s) => s.id === shortId) ?? EPISODE_01_SHORTS[0];
        const res = await uploadVideoToYouTube(
          {
            assetId: short.id,
            videoPath: `out/shorts/${short.id}.mp4`,
            title: short.seoTitle,
            description: short.description,
            tags: short.tags,
            privacyStatus: "private",
            publishAtIso: "2026-12-20T16:30:00Z",
            selfDeclaredMadeForKids: true,
            containsSyntheticMedia: short.containsSyntheticMedia,
            playlistTitle: EPISODE_01.seriesName,
          },
          { dryRun }
        );
        console.log("YouTube Short Upload Result:", JSON.stringify(res, null, 2));
      } else {
        const res = await uploadVideoToYouTube(
          {
            assetId: EPISODE_01.id,
            videoPath: "out/episodes/ep01.mp4",
            thumbnailPath: "out/thumbnails/ep01-thumbnail.png",
            title: EPISODE_01.seoTitle,
            description: EPISODE_01.description,
            tags: EPISODE_01.tags,
            privacyStatus: "private",
            publishAtIso: "2026-12-20T14:00:00Z",
            selfDeclaredMadeForKids: true,
            containsSyntheticMedia: EPISODE_01.containsSyntheticMedia,
            playlistTitle: EPISODE_01.seriesName,
          },
          { dryRun }
        );
        console.log("YouTube Episode Upload Result:", JSON.stringify(res, null, 2));
      }
      break;
    }

    default: {
      console.log(
        "Usage: node src/cli.ts <export:batch | render:thumbnail | render:audio [--target ep01|ep01-short-01] | qa | auth:youtube | upload [--dry-run] [--short ep01-short-01]>"
      );
      process.exitCode = 1;
    }
  }
}

main().catch((err) => {
  console.error("Pipeline error:", err);
  process.exitCode = 1;
});
