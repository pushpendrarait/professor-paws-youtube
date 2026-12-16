import fs from "node:fs";
import type { EpisodeScript, QAReport, ShortScript } from "../schema/episode.ts";
import type { StudioVideoScript } from "../schema/studio.ts";

const UNSAFE_WORDS = [
  "kill",
  "murder",
  "blood",
  "horror",
  "weapon",
  "gun",
  "knife",
  "stupid",
  "idiot",
  "hate",
  "hell",
  "damn",
  "alcohol",
  "drug",
  "gambling",
];

function scanKidSafeText(texts: string[]): string[] {
  const joined = texts.join(" ").toLowerCase();
  const hits: string[] = [];
  for (const word of UNSAFE_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, "i");
    if (regex.test(joined)) {
      hits.push(word);
    }
  }
  return hits;
}

export function auditEpisodeScript(episode: EpisodeScript): QAReport {
  const allTexts = [
    episode.title,
    episode.seoTitle,
    episode.description,
    ...episode.scenes.flatMap((s) => [s.title, ...s.lines.map((l) => l.text)]),
  ];

  const unsafeHits = scanKidSafeText(allTexts);
  const hasInteractiveRiddle = episode.scenes.some((s) => Boolean(s.riddle && s.riddle.countdownSec >= 5));
  const has0000Chapter = episode.chapters[0]?.timestamp === "00:00" && episode.description.includes("00:00");
  const hasForbiddenShortsTag =
    episode.seoTitle.toLowerCase().includes("#shorts") ||
    episode.description.toLowerCase().includes("#shorts") ||
    episode.tags.some((t) => t.toLowerCase() === "shorts" || t.toLowerCase() === "#shorts");
  const sceneDurationsSum = episode.scenes.reduce((acc, s) => acc + s.durationSec, 0);
  const durationAligned = Math.abs(sceneDurationsSum - episode.durationSec) <= 2;

  const checks = [
    {
      name: "COPPA selfDeclaredMadeForKids Flag",
      passed: episode.selfDeclaredMadeForKids === true,
      severity: "critical" as const,
      details: episode.selfDeclaredMadeForKids
        ? "selfDeclaredMadeForKids is explicitly true."
        : "Missing mandatory selfDeclaredMadeForKids: true.",
    },
    {
      name: "Age 5-10 Kid-Safe Language Scan",
      passed: unsafeHits.length === 0,
      severity: "critical" as const,
      details:
        unsafeHits.length === 0
          ? "0 unsafe/violent/harsh terms detected across script and metadata."
          : `Detected unsafe terms: ${unsafeHits.join(", ")}`,
    },
    {
      name: "Long-Form #Shorts Exclusion",
      passed: !hasForbiddenShortsTag,
      severity: "critical" as const,
      details: !hasForbiddenShortsTag
        ? "No #Shorts tag leaked into long-form title/description/tags."
        : "Remove #Shorts from long-form metadata.",
    },
    {
      name: "YouTube Chapters Format (Starts at 00:00)",
      passed: has0000Chapter && episode.chapters.length >= 3,
      severity: "warning" as const,
      details: has0000Chapter
        ? `${episode.chapters.length} valid chapters starting at 00:00.`
        : "Description must start chapters at 00:00 with >= 3 chapters.",
    },
    {
      name: "Interactive Riddle Retention Beat",
      passed: hasInteractiveRiddle,
      severity: "warning" as const,
      details: hasInteractiveRiddle
        ? "Interactive riddle countdown beat verified."
        : "Missing interactive riddle countdown pause.",
    },
    {
      name: "Scene Timing Consistency",
      passed: durationAligned,
      severity: "warning" as const,
      details: `Scene sum=${sceneDurationsSum}s vs episode duration=${episode.durationSec}s.`,
    },
  ];

  return {
    assetId: episode.id,
    assetKind: "long_form",
    checkedAtIso: new Date().toISOString(),
    overallPassed: checks.every((c) => c.severity !== "critical" || c.passed),
    checks,
  };
}

export function auditShortScript(short: ShortScript): QAReport {
  const allTexts = [
    short.title,
    short.seoTitle,
    short.description,
    ...short.scenes.flatMap((s) => [s.title, ...s.lines.map((l) => l.text)]),
  ];

  const unsafeHits = scanKidSafeText(allTexts);
  const validDuration = short.durationSec >= 15 && short.durationSec <= 58;
  const hasRelatedVideoTarget = short.relatedVideoTitle.trim().length > 0;

  const checks = [
    {
      name: "COPPA selfDeclaredMadeForKids Flag",
      passed: short.selfDeclaredMadeForKids === true,
      severity: "critical" as const,
      details: "selfDeclaredMadeForKids is explicitly true.",
    },
    {
      name: "Shorts Duration Bounds (15s-58s)",
      passed: validDuration,
      severity: "critical" as const,
      details: `Duration is ${short.durationSec}s (must be <= 58s for reliable Shorts classification).`,
    },
    {
      name: "Age 5-10 Kid-Safe Language Scan",
      passed: unsafeHits.length === 0,
      severity: "critical" as const,
      details: unsafeHits.length === 0 ? "0 unsafe terms detected." : `Unsafe terms: ${unsafeHits.join(", ")}`,
    },
    {
      name: "Shorts-to-Long-Form Related Video Link Target",
      passed: hasRelatedVideoTarget,
      severity: "warning" as const,
      details: `Points to Related Video: "${short.relatedVideoTitle}".`,
    },
  ];

  return {
    assetId: short.id,
    assetKind: "short",
    checkedAtIso: new Date().toISOString(),
    overallPassed: checks.every((c) => c.severity !== "critical" || c.passed),
    checks,
  };
}

export function auditThumbnailFile(assetId: string, filePath: string): QAReport {
  const exists = fs.existsSync(filePath);
  const sizeBytes = exists ? fs.statSync(filePath).size : 0;
  const under2Mb = exists && sizeBytes > 0 && sizeBytes < 2 * 1024 * 1024;

  // Verify PNG signature and 1280x720 IHDR dimensions when PNG
  let dimensionsOk = false;
  let dimDetails = "Thumbnail file not found.";
  if (exists) {
    const buf = fs.readFileSync(filePath);
    const isPng = buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (isPng && buf.length >= 24) {
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      dimensionsOk = width === 1280 && height === 720;
      dimDetails = `PNG ${width}x${height} (${(sizeBytes / 1024).toFixed(1)} KB).`;
    } else {
      dimDetails = `Non-PNG file (${(sizeBytes / 1024).toFixed(1)} KB).`;
    }
  }

  const checks = [
    {
      name: "Thumbnail Exists & Under 2 MB YouTube Limit",
      passed: under2Mb,
      severity: "critical" as const,
      details: exists ? `Size is ${(sizeBytes / 1024).toFixed(1)} KB (limit 2048 KB).` : "File missing.",
    },
    {
      name: "Thumbnail Resolution 1280x720 (16:9)",
      passed: dimensionsOk,
      severity: "critical" as const,
      details: dimDetails,
    },
  ];

  return {
    assetId,
    assetKind: "thumbnail",
    checkedAtIso: new Date().toISOString(),
    overallPassed: checks.every((c) => c.passed),
    checks,
  };
}

export function auditStudioScript(
  script: StudioVideoScript,
  finalVideoPath?: string,
  thumbnailPath?: string
): QAReport {
  const allTexts = [
    script.title,
    script.seoTitle,
    script.description,
    ...script.scenes.flatMap((s) => [s.title, ...s.lines.map((l) => l.text)]),
  ];

  const isKids = script.channelMode === "kids_stem";
  const unsafeHits = scanKidSafeText(allTexts);
  const has0000Chapter = script.chapters[0]?.timestamp === "00:00" && script.description.includes("00:00");
  const hasForbiddenShortsTag =
    script.format === "long_form" &&
    (script.seoTitle.toLowerCase().includes("#shorts") ||
      script.description.toLowerCase().includes("#shorts") ||
      script.tags.some((t) => t.toLowerCase() === "shorts" || t.toLowerCase() === "#shorts"));

  const videoExists = Boolean(finalVideoPath && fs.existsSync(finalVideoPath) && fs.statSync(finalVideoPath).size > 1024);
  const thumbReport = thumbnailPath ? auditThumbnailFile(`${script.id}-thumb`, thumbnailPath) : null;

  const checks = [
    {
      name: isKids ? "COPPA Made-for-Kids Compliance" : "Audience & Monetization Flag Alignment",
      passed: isKids ? script.selfDeclaredMadeForKids === true : script.selfDeclaredMadeForKids === false,
      severity: "critical" as const,
      details: isKids
        ? "selfDeclaredMadeForKids is true for Kids 5-10 STEM."
        : "selfDeclaredMadeForKids is false (enables standard personalized ads & comments).",
    },
    {
      name: isKids ? "Age 5-10 Kid-Safe Language Scan" : "YouTube Advertiser-Friendly Content Scan",
      passed: unsafeHits.length === 0,
      severity: isKids ? ("critical" as const) : ("warning" as const),
      details: unsafeHits.length === 0 ? "0 policy-risk words found." : `Flagged words: ${unsafeHits.join(", ")}`,
    },
    {
      name: "Rendered MP4 Video File Integrity",
      passed: videoExists,
      severity: "critical" as const,
      details: videoExists
        ? `Video ready at ${finalVideoPath} (${(fs.statSync(finalVideoPath!).size / 1024).toFixed(1)} KB).`
        : "Rendered final MP4 video missing or empty.",
    },
    {
      name: "Format & Shorts Metadata Rules",
      passed: script.format === "short" ? script.durationSec <= 59 : !hasForbiddenShortsTag,
      severity: "critical" as const,
      details:
        script.format === "short"
          ? `Short duration ${script.durationSec}s (<= 59s required).`
          : !hasForbiddenShortsTag
          ? "Long-form metadata clean of #Shorts tags."
          : "Remove #Shorts from long-form metadata.",
    },
    {
      name: "YouTube Chapters (00:00) & SEO Packaging",
      passed: script.format === "short" || has0000Chapter,
      severity: "warning" as const,
      details: has0000Chapter ? `${script.chapters.length} chapters verified.` : "No 00:00 chapters needed for Short.",
    },
    ...(thumbReport ? thumbReport.checks : []),
  ];

  return {
    assetId: script.id,
    assetKind: script.format,
    checkedAtIso: new Date().toISOString(),
    overallPassed: checks.every((c) => c.severity !== "critical" || c.passed),
    checks,
  };
}
