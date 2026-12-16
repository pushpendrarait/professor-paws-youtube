import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { saveEnvUpdates } from "../src/config/env.ts";
import { generateVideoPackageFromIdea } from "../src/providers/gemini-script.ts";
import { auditStudioScript } from "../src/qa/coppa-safety-qa.ts";
import { generateSrtCaptions } from "../src/render/video-assembler.ts";
import { uploadVideoToYouTube } from "../src/youtube/uploader.ts";

test("Idea script generator handles both Kids STEM (Made for Kids) and General modes", async () => {
  const savedGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const kidsPkg = await generateVideoPackageFromIdea(
      {
        idea: "Why do stars twinkle at night?",
        channelMode: "kids_stem",
        format: "long_form",
        videoEngine: "auto",
      },
      "test-kids-1"
    );
    assert.equal(kidsPkg.script.selfDeclaredMadeForKids, true);
    assert.equal(kidsPkg.script.channelMode, "kids_stem");
    assert.equal(kidsPkg.script.scriptSource, "template_blueprint");
    assert.ok(kidsPkg.script.scenes.length >= 3);
    assert.ok(kidsPkg.script.chapters[0]?.timestamp === "00:00");

    const generalShort = await generateVideoPackageFromIdea(
      {
        idea: "3 AI shortcuts that save 2 hours every day",
        channelMode: "general",
        format: "short",
        videoEngine: "auto",
      },
      "test-gen-short"
    );
    assert.equal(generalShort.script.selfDeclaredMadeForKids, false);
    assert.equal(generalShort.script.format, "short");
    assert.ok(generalShort.script.seoTitle.includes("#Shorts"));
    assert.ok(generalShort.script.scenes.every((s) => s.veoPrompt.length > 20));
  } finally {
    if (savedGemini) process.env.GEMINI_API_KEY = savedGemini;
  }
});

test("Studio QA audit validates rendered MP4 presence and Made-for-Kids vs General flags", async () => {
  const savedGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-qa-"));

  try {
    const pkg = await generateVideoPackageFromIdea(
      {
        idea: "How solar panels turn sunlight into electricity",
        channelMode: "general",
        format: "long_form",
        videoEngine: "auto",
      },
      "qa-gen"
    );

    const missingVideoReport = auditStudioScript(pkg.script, path.join(tmpDir, "missing.mp4"));
    assert.equal(missingVideoReport.overallPassed, false);

    const fakeMp4 = path.join(tmpDir, "final.mp4");
    fs.writeFileSync(fakeMp4, Buffer.alloc(4096, 1));
    const validReport = auditStudioScript(pkg.script, fakeMp4);
    assert.equal(validReport.overallPassed, true);
  } finally {
    if (savedGemini) process.env.GEMINI_API_KEY = savedGemini;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("SRT caption generator formats valid sequential cue blocks", async () => {
  const savedGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-srt-"));

  try {
    const pkg = await generateVideoPackageFromIdea(
      {
        idea: "Why do rainbows appear?",
        channelMode: "kids_stem",
        format: "short",
        videoEngine: "auto",
      },
      "srt-test"
    );
    const srtPath = generateSrtCaptions(pkg.script, path.join(tmpDir, "captions.srt"));
    const body = fs.readFileSync(srtPath, "utf8");
    assert.ok(body.includes("00:00:00,000 -->"));
    assert.ok(body.includes("1\n"));
  } finally {
    if (savedGemini) process.env.GEMINI_API_KEY = savedGemini;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("YouTube uploader dry-run supports General mode selfDeclaredMadeForKids=false", async () => {
  const res = await uploadVideoToYouTube(
    {
      assetId: "gen-01",
      videoPath: "out/jobs/gen-01/final.mp4",
      title: "How AI Agents Build Software",
      description: "00:00 Intro",
      tags: ["ai", "automation"],
      privacyStatus: "public",
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
    },
    { dryRun: true }
  );
  assert.equal((res.payloadPreview.status as { selfDeclaredMadeForKids: boolean }).selfDeclaredMadeForKids, false);
  assert.equal((res.payloadPreview.status as { privacyStatus: string }).privacyStatus, "public");
});

test("saveEnvUpdates updates env keys cleanly without clobbering comments", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-env-"));
  const envFile = path.join(tmpDir, ".env");
  fs.writeFileSync(envFile, "# Header comment\nEXISTING_KEY=alpha\n", "utf8");

  const prevExisting = process.env.EXISTING_KEY;
  const prevAdded = process.env.TEST_STUDIO_VAR;
  try {
    saveEnvUpdates({ EXISTING_KEY: "beta", TEST_STUDIO_VAR: "xyz" }, envFile);
    const written = fs.readFileSync(envFile, "utf8");
    assert.ok(written.includes("# Header comment"));
    assert.ok(written.includes("EXISTING_KEY=beta"));
    assert.ok(written.includes("TEST_STUDIO_VAR=xyz"));
  } finally {
    if (prevExisting === undefined) delete process.env.EXISTING_KEY;
    else process.env.EXISTING_KEY = prevExisting;
    if (prevAdded === undefined) delete process.env.TEST_STUDIO_VAR;
    else process.env.TEST_STUDIO_VAR = prevAdded;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
