import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { concatAndMasterAudio } from "../src/audio/mastering.ts";
import { CHARACTER_BIBLE } from "../src/config/character-bible.ts";
import { EPISODE_01 } from "../src/content/episode-01.ts";
import { EPISODE_01_SHORTS } from "../src/content/episode-01-shorts.ts";
import { build30DayLaunchCalendar } from "../src/growth/launch-calendar.ts";
import { synthesizeScenesAudio } from "../src/providers/elevenlabs.ts";
import { buildSceneVisualPlan } from "../src/providers/visuals.ts";
import { auditEpisodeScript, auditShortScript } from "../src/qa/coppa-safety-qa.ts";
import { uploadVideoToYouTube } from "../src/youtube/uploader.ts";

test("Character Bible defines all 4 Tier-2 voices and palette", () => {
  assert.equal(CHARACTER_BIBLE.characters.length, 4);
  assert.equal(CHARACTER_BIBLE.artDirection.aspectRatios.longForm, "16:9");
  assert.equal(CHARACTER_BIBLE.artDirection.aspectRatios.shorts, "9:16");
});

test("Episode 1 & Shorts pass COPPA & Kid-Safety QA checks", () => {
  const epReport = auditEpisodeScript(EPISODE_01);
  assert.equal(epReport.overallPassed, true);

  for (const short of EPISODE_01_SHORTS) {
    const shortReport = auditShortScript(short);
    assert.equal(shortReport.overallPassed, true, `Short ${short.id} failed QA`);
  }
});

test("30-Day Launch Calendar produces 6 long-form episodes and 30 Shorts", () => {
  const schedule = build30DayLaunchCalendar("2026-12-20T00:00:00Z");
  const longForms = schedule.filter((d) => d.assetKind === "long_form");
  const shorts = schedule.filter((d) => d.assetKind === "short");
  assert.equal(longForms.length, 6);
  assert.equal(shorts.length, 30);
  assert.equal(schedule.length, 36);
});

test("Visual planner estimates hybrid Keyframe + I2V costs accurately", () => {
  const heroPlan = buildSceneVisualPlan(EPISODE_01.scenes[0]);
  assert.equal(heroPlan.visualMode, "i2v_hero");
  assert.ok(heroPlan.estimatedI2vUsd > 0);
  assert.ok(heroPlan.keyframePrompt.includes("Professor Paws"));
});

test("Offline WAV fallback synthesizes dialogue audio and concatenates master track", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paws-tts-"));
  const originalKey = process.env.ELEVENLABS_API_KEY;
  delete process.env.ELEVENLABS_API_KEY;
  try {
    const res = await synthesizeScenesAudio([EPISODE_01.scenes[0]], tmpDir);
    assert.equal(res.results.length, EPISODE_01.scenes[0].lines.length);
    for (const item of res.results) {
      assert.equal(item.mode, "offline_synth_wav");
      assert.ok(fs.existsSync(item.filePath));
    }

    const masterOut = path.join(tmpDir, "master.m4a");
    const mastered = await concatAndMasterAudio(
      res.results.map((r) => r.filePath),
      masterOut
    );
    assert.ok(fs.existsSync(mastered.outputPath));
  } finally {
    if (originalKey) process.env.ELEVENLABS_API_KEY = originalKey;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("YouTube uploader dry-run sets mandatory Made-for-Kids and publishAt payload", async () => {
  const res = await uploadVideoToYouTube(
    {
      assetId: EPISODE_01.id,
      videoPath: "out/episodes/ep01.mp4",
      thumbnailPath: "out/thumbnails/ep01-thumbnail.png",
      title: EPISODE_01.seoTitle,
      description: EPISODE_01.description,
      tags: EPISODE_01.tags,
      publishAtIso: "2026-12-20T14:00:00Z",
      privacyStatus: "private",
      selfDeclaredMadeForKids: true,
      containsSyntheticMedia: false,
      playlistTitle: EPISODE_01.seriesName,
    },
    { dryRun: true }
  );
  assert.equal(res.dryRun, true);
  assert.equal(res.quotaUnitsEstimated, 101);
  assert.equal(res.uploadBucketCallsUsed, 1);
  assert.equal((res.payloadPreview.status as { selfDeclaredMadeForKids: boolean }).selfDeclaredMadeForKids, true);
});
