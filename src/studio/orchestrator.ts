import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { concatAndMasterAudio } from "../audio/mastering.ts";
import { getCredentialStatus } from "../config/env.ts";
import { generateVideoPackageFromIdea } from "../providers/gemini-script.ts";
import { synthesizeStudioAudio } from "../providers/tts.ts";
import { generateVeoClipsForScenes } from "../providers/veo.ts";
import { auditStudioScript } from "../qa/coppa-safety-qa.ts";
import { renderStudioThumbnail } from "../render/thumbnail-chrome.ts";
import { assembleRemotionStudioVideo, assembleVeoVideo, generateSrtCaptions } from "../render/video-assembler.ts";
import type { StudioIdeaRequest, StudioVideoJob, StudioVideoScript } from "../schema/studio.ts";
import { uploadVideoToYouTube } from "../youtube/uploader.ts";
import { PaperclipBridge } from "./paperclip-bridge.ts";

const JOBS_ROOT = path.resolve("out/jobs");
const JOBS_INDEX_PATH = path.join(JOBS_ROOT, "jobs-index.json");

function nowIso(): string {
  return new Date().toISOString();
}

function makeJobId(idea: string): string {
  const slug = idea
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "video";
  const shortHex = crypto.randomBytes(3).toString("hex");
  return `${slug}-${shortHex}`;
}

export class StudioOrchestrator {
  private readonly jobs = new Map<string, StudioVideoJob>();
  private readonly bridge: PaperclipBridge;

  constructor(bridge = new PaperclipBridge()) {
    this.bridge = bridge;
    this.loadPersistedJobs();
  }

  private loadPersistedJobs(): void {
    fs.mkdirSync(JOBS_ROOT, { recursive: true });
    if (!fs.existsSync(JOBS_INDEX_PATH)) return;
    try {
      const ids = JSON.parse(fs.readFileSync(JOBS_INDEX_PATH, "utf8")) as string[];
      for (const id of ids) {
        const jobFile = path.join(JOBS_ROOT, id, "job.json");
        if (fs.existsSync(jobFile)) {
          const parsed = JSON.parse(fs.readFileSync(jobFile, "utf8")) as StudioVideoJob;
          // Recover interrupted mid-flight jobs after server restart
          if (
            ["queued", "market_research", "scripting", "generating_veo", "synthesizing_audio", "assembling_video", "qa_review", "uploading_youtube"].includes(
              parsed.stage
            )
          ) {
            parsed.stage = parsed.artifacts.finalVideoPath && fs.existsSync(parsed.artifacts.finalVideoPath)
              ? "awaiting_approval"
              : "failed";
            parsed.statusMessage =
              parsed.stage === "awaiting_approval"
                ? "Video ready for approval (restored after restart)."
                : "Interrupted by server restart; click Re-render to resume.";
          }
          this.jobs.set(parsed.id, parsed);
        }
      }
    } catch {
      // Ignore corrupt index and recover lazily
    }
  }

  private saveJob(job: StudioVideoJob): void {
    job.updatedAtIso = nowIso();
    fs.mkdirSync(job.artifacts.jobDir, { recursive: true });
    fs.writeFileSync(path.join(job.artifacts.jobDir, "job.json"), JSON.stringify(job, null, 2), "utf8");

    const orderedIds = Array.from(this.jobs.values())
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
      .map((j) => j.id);
    fs.writeFileSync(JOBS_INDEX_PATH, JSON.stringify(orderedIds, null, 2), "utf8");
  }

  private log(job: StudioVideoJob, agent: string, message: string): void {
    job.statusMessage = message;
    job.logs.push({ atIso: nowIso(), agent, message });
    this.saveJob(job);
  }

  listJobs(): StudioVideoJob[] {
    return Array.from(this.jobs.values()).sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  }

  getJob(id: string): StudioVideoJob | undefined {
    return this.jobs.get(id);
  }

  createAndStartJob(request: StudioIdeaRequest, publicBaseUrl = ""): StudioVideoJob {
    const id = makeJobId(request.idea);
    const jobDir = path.join(JOBS_ROOT, id);
    fs.mkdirSync(jobDir, { recursive: true });

    const creds = getCredentialStatus();
    const job: StudioVideoJob = {
      id,
      createdAtIso: nowIso(),
      updatedAtIso: nowIso(),
      request: {
        ...request,
        usePaperclipAgents: request.usePaperclipAgents ?? true,
        privacyStatus: request.privacyStatus ?? "public",
      },
      stage: "queued",
      progressPct: 4,
      statusMessage: "Queued in Paperclip YouTube Studio...",
      artifacts: {
        jobDir,
        veoClips: [],
      },
      paperclip: {
        enabled: request.usePaperclipAgents ?? true,
        companyId: creds.paperclipCompanyId,
        projectId: creds.paperclipProjectId,
        agentSteps: [],
      },
      logs: [{ atIso: nowIso(), agent: "Antigravity Lead", message: `Accepted video idea: "${request.idea}"` }],
    };

    this.jobs.set(id, job);
    this.saveJob(job);

    void this.executePipeline(job, publicBaseUrl);
    return job;
  }

  async rerenderJob(id: string, publicBaseUrl = ""): Promise<StudioVideoJob> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job not found: ${id}`);
    job.error = undefined;
    job.stage = "queued";
    job.progressPct = 5;
    this.log(job, "Antigravity Lead", "Re-running video assembly pipeline...");
    void this.executePipeline(job, publicBaseUrl, { reuseExistingScript: Boolean(job.script) });
    return job;
  }

  updateScript(id: string, patch: Partial<StudioVideoScript>): StudioVideoJob {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job not found: ${id}`);
    if (!job.script) throw new Error(`Job ${id} has no script yet.`);
    job.script = {
      ...job.script,
      ...patch,
      scenes: patch.scenes ?? job.script.scenes,
      tags: patch.tags ?? job.script.tags,
    };
    if (job.artifacts.scriptPath) {
      fs.writeFileSync(job.artifacts.scriptPath, JSON.stringify(job.script, null, 2), "utf8");
    }
    this.log(job, "KidsContentProducer", "Updated video script & YouTube metadata from Studio UI.");
    return job;
  }

  async approveAndPublish(
    id: string,
    options: {
      approvedBy?: string;
      privacyStatus?: "public" | "unlisted" | "private";
      publishAtIso?: string;
      title?: string;
      description?: string;
      tags?: string[];
      dryRun?: boolean;
    } = {}
  ): Promise<StudioVideoJob> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job not found: ${id}`);
    if (!job.script || !job.artifacts.finalVideoPath || !fs.existsSync(job.artifacts.finalVideoPath)) {
      throw new Error("Video must be assembled before approval and publishing.");
    }

    const privacyStatus = options.privacyStatus ?? job.request.privacyStatus ?? "public";
    const publishAtIso = options.publishAtIso?.trim() || job.request.publishAtIso?.trim() || undefined;
    const title = (options.title ?? job.script.seoTitle).slice(0, 100);
    const description = options.description ?? job.script.description;
    const tags = options.tags ?? job.script.tags;

    job.script.seoTitle = title;
    job.script.description = description;
    job.script.tags = tags;

    job.stage = "uploading_youtube";
    job.progressPct = 92;
    this.log(job, "YouTubeGrowthPublisher", `Approved by ${options.approvedBy ?? "Channel Owner"}. Uploading to YouTube (${privacyStatus})...`);
    await this.bridge.updateAgentStep(
      job,
      "YouTubeGrowthPublisher",
      "in_progress",
      `Human approval confirmed. Uploading ${path.basename(job.artifacts.finalVideoPath)} to YouTube Data API v3...`
    );

    try {
      const result = await uploadVideoToYouTube(
        {
          assetId: job.id,
          videoPath: job.artifacts.finalVideoPath,
          thumbnailPath: job.artifacts.thumbnailPath,
          title,
          description,
          tags,
          privacyStatus,
          publishAtIso,
          selfDeclaredMadeForKids: job.script.selfDeclaredMadeForKids,
          containsSyntheticMedia: job.script.containsSyntheticMedia,
          playlistTitle: job.script.seriesName,
        },
        { dryRun: Boolean(options.dryRun) }
      );

      job.youtube = {
        approvedAtIso: nowIso(),
        approvedBy: options.approvedBy ?? "Channel Owner",
        privacyStatus,
        publishAtIso,
        videoId: result.videoId,
        youtubeUrl: result.youtubeUrl,
        studioUrl: result.studioUrl,
        playlistItemId: result.playlistItemId,
        thumbnailUploaded: result.thumbnailUploaded,
      };
      job.stage = "published";
      job.progressPct = 100;
      this.log(
        job,
        "YouTubeGrowthPublisher",
        result.dryRun
          ? "Dry-run publish validated cleanly."
          : `Published live on YouTube: ${result.youtubeUrl}`
      );
      await this.bridge.markPublished(job);
      return job;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      job.error = msg;
      job.stage = "awaiting_approval";
      job.progressPct = 90;
      this.log(job, "YouTubeGrowthPublisher", `YouTube upload failed (still awaiting approval to retry): ${msg}`);
      throw err;
    }
  }

  async rejectJob(id: string, reason = "Rejected by channel owner"): Promise<StudioVideoJob> {
    const job = this.jobs.get(id);
    if (!job) throw new Error(`Job not found: ${id}`);
    job.stage = "rejected";
    job.error = reason;
    this.log(job, "YouTubeGrowthPublisher", `Video rejected: ${reason}`);
    await this.bridge.updateAgentStep(job, "YouTubeGrowthPublisher", "skipped", `Rejected by owner: ${reason}`);
    return job;
  }

  private async executePipeline(
    job: StudioVideoJob,
    publicBaseUrl: string,
    opts: { reuseExistingScript?: boolean } = {}
  ): Promise<void> {
    try {
      // Stage 1: Paperclip Task Graph + Market Research
      job.stage = "market_research";
      job.progressPct = 10;
      if (job.paperclip.enabled && !job.paperclip.parentIssueId) {
        const hierarchy = await this.bridge.initializeJobHierarchy(job);
        if (hierarchy) {
          job.paperclip.parentIssueId = hierarchy.parentIssueId;
          job.paperclip.parentIssueIdentifier = hierarchy.parentIssueIdentifier;
          job.paperclip.agentSteps = hierarchy.steps;
          this.log(job, "Antigravity Lead", `Created Paperclip production issue ${hierarchy.parentIssueIdentifier} with 6 specialist tasks.`);
        }
      }

      await this.bridge.updateAgentStep(
        job,
        "YouTubeMarketResearcher",
        "in_progress",
        `Analyzing CTR hook, monetization strategy, and retention structure for "${job.request.idea}"...`
      );

      let pkg: { marketResearch: StudioVideoJob["marketResearch"]; script: StudioVideoScript };
      if (opts.reuseExistingScript && job.script && job.marketResearch) {
        pkg = { marketResearch: job.marketResearch, script: job.script };
      } else {
        job.stage = "scripting";
        job.progressPct = 22;
        this.log(job, "KidsContentProducer", "Drafting retention-optimized script & scene-by-scene Google Veo prompts...");
        await this.bridge.updateAgentStep(
          job,
          "KidsContentProducer",
          "in_progress",
          "Generating scene-by-scene script, spoken voiceover dialogue, chapters, and Google Veo prompts..."
        );
        pkg = await generateVideoPackageFromIdea(job.request, job.id);
      }

      job.marketResearch = pkg.marketResearch;
      job.script = pkg.script;
      const scriptPath = path.join(job.artifacts.jobDir, "script.json");
      fs.writeFileSync(scriptPath, JSON.stringify(job.script, null, 2), "utf8");
      job.artifacts.scriptPath = scriptPath;

      await this.bridge.updateAgentStep(
        job,
        "YouTubeMarketResearcher",
        "done",
        `CTR Angle: ${pkg.marketResearch?.ctrAngle}. Keywords: ${(pkg.marketResearch?.targetKeywords ?? []).join(", ")}`
      );
      await this.bridge.updateAgentStep(
        job,
        "KidsContentProducer",
        "done",
        `Script ready (${job.script.scriptSource}): "${job.script.seoTitle}" across ${job.script.scenes.length} scenes (~${job.script.durationSec}s).`
      );
      if (job.paperclip.parentIssueId) {
        await this.bridge.postParentDocument(
          job.paperclip.parentIssueId,
          "video-script",
          `Script: ${job.script.title}`,
          `# ${job.script.seoTitle}\n\n${job.script.description}\n\n## Scenes\n` +
            job.script.scenes.map((s, i) => `### ${i + 1}. ${s.title} (${s.durationSec}s)\n- **Veo Prompt:** ${s.veoPrompt}\n` + s.lines.map((l) => `- **${l.speaker}:** ${l.text}`).join("\n")).join("\n\n")
        );
      }

      // Stage 2: Thumbnail & Visual Direction
      job.progressPct = 34;
      await this.bridge.updateAgentStep(
        job,
        "ThumbnailVisualDesigner",
        "in_progress",
        "Rendering 1280x720 high-CTR YouTube thumbnail & locking Veo scene prompts..."
      );
      try {
        const thumbRes = await renderStudioThumbnail(job.script, path.join(job.artifacts.jobDir, "thumbnail"));
        job.artifacts.thumbnailPath = thumbRes.outputPath;
        job.artifacts.thumbnailUrl = `${publicBaseUrl}/api/jobs/${job.id}/thumbnail`;
        if (job.paperclip.parentIssueId) {
          await this.bridge.attachThumbnailIfPossible(job.paperclip.parentIssueId, thumbRes.outputPath);
        }
        await this.bridge.updateAgentStep(
          job,
          "ThumbnailVisualDesigner",
          "done",
          `Rendered 1280x720 PNG thumbnail (${(thumbRes.sizeBytes / 1024).toFixed(1)} KB) and finalized ${job.script.scenes.length} Veo visual prompts.`
        );
      } catch (thumbErr) {
        await this.bridge.updateAgentStep(
          job,
          "ThumbnailVisualDesigner",
          "done",
          `Veo visual prompts locked (thumbnail browser render skipped: ${thumbErr instanceof Error ? thumbErr.message : String(thumbErr)}).`
        );
      }

      // Stage 3: Google Veo Video Generation (or Remotion preview fallback)
      job.stage = "generating_veo";
      job.progressPct = 45;
      await this.bridge.updateAgentStep(
        job,
        "VideoPipelineEngineer",
        "in_progress",
        "Starting video scene generation & voiceover pipeline..."
      );

      let veoClips: Array<{ sceneId: string; clipPath: string; modelUsed: string; durationSec: number }> = [];
      const wantVeo = job.request.videoEngine !== "remotion_preview";
      const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

      if (wantVeo) {
        if (!hasGeminiKey && job.request.videoEngine === "google_veo") {
          throw new Error("GEMINI_API_KEY is not configured yet. Add your Gemini API key in Studio Settings to generate video with Google Veo (or select Auto / Remotion Preview).");
        }

        if (hasGeminiKey) {
          try {
            const clipsDir = path.join(job.artifacts.jobDir, "clips");
            const generated = await generateVeoClipsForScenes(job.script.scenes, job.script.format, clipsDir, {
              onProgress: (msg) => {
                job.progressPct = Math.min(68, job.progressPct + 3);
                this.log(job, "VideoPipelineEngineer", msg);
              },
            });
            veoClips = generated.map((g) => ({
              sceneId: g.sceneId,
              clipPath: g.clipPath,
              modelUsed: g.modelUsed,
              durationSec: g.durationSec,
            }));
            job.artifacts.veoClips = veoClips.map((c) => ({
              sceneId: c.sceneId,
              path: c.clipPath,
              url: `${publicBaseUrl}/api/jobs/${job.id}/clips/${path.basename(c.clipPath)}`,
              modelUsed: c.modelUsed,
            }));
            job.visualEngineUsed = "google_veo";
          } catch (veoErr) {
            if (job.request.videoEngine === "google_veo") {
              throw veoErr;
            }
            const errMsg = veoErr instanceof Error ? veoErr.message : String(veoErr);
            this.log(job, "VideoPipelineEngineer", `Google Veo unavailable (${errMsg}). Falling back to Remotion 2.5D video studio renderer.`);
          }
        } else {
          this.log(job, "VideoPipelineEngineer", "No GEMINI_API_KEY configured yet; using Remotion 2.5D studio video renderer so you can preview & download immediately.");
        }
      }

      // Stage 4: Voiceover Synthesis & Mastering
      job.stage = "synthesizing_audio";
      job.progressPct = 72;
      this.log(job, "VideoPipelineEngineer", "Synthesizing multi-voice narration & mastering audio (-14 LUFS)...");
      const ttsDir = path.join(job.artifacts.jobDir, "tts");
      const synth = await synthesizeStudioAudio(job.script.scenes, ttsDir);
      job.ttsEngineUsed = synth.engineUsed;

      const audioMasterOut = path.join(job.artifacts.jobDir, "master-audio.m4a");
      const mastered = await concatAndMasterAudio(
        synth.results.map((r) => r.filePath),
        audioMasterOut
      );
      job.artifacts.audioMasterPath = mastered.outputPath;

      const captionsOut = path.join(job.artifacts.jobDir, "captions.srt");
      job.artifacts.captionsPath = generateSrtCaptions(job.script, captionsOut);

      // Stage 5: Full Video Assembly
      job.stage = "assembling_video";
      job.progressPct = 82;
      this.log(job, "VideoPipelineEngineer", "Assembling final full-fledged MP4 video...");
      const finalOutPath = path.join(job.artifacts.jobDir, `${job.id}-final.mp4`);

      let assembled: { finalVideoPath: string; sizeBytes: number; durationSec: number };
      if (veoClips.length > 0) {
        assembled = await assembleVeoVideo({
          script: job.script,
          veoClips,
          audioMasterPath: mastered.outputPath,
          captionsPath: job.artifacts.captionsPath,
          outVideoPath: finalOutPath,
          workDir: path.join(job.artifacts.jobDir, "ffmpeg-work"),
        });
        job.visualEngineUsed = "google_veo";
      } else {
        assembled = await assembleRemotionStudioVideo({
          script: job.script,
          audioMasterPath: mastered.outputPath,
          outVideoPath: finalOutPath,
          onProgress: (pct) => {
            job.progressPct = 82 + Math.round((pct / 100) * 8);
            job.statusMessage = `Rendering Remotion 2.5D video (${pct}%)...`;
          },
        });
        job.visualEngineUsed = "remotion_preview";
      }

      job.artifacts.finalVideoPath = assembled.finalVideoPath;
      job.artifacts.videoSizeBytes = assembled.sizeBytes;
      job.artifacts.finalVideoUrl = `${publicBaseUrl}/api/jobs/${job.id}/video`;
      job.artifacts.downloadUrl = `${publicBaseUrl}/api/jobs/${job.id}/download`;

      await this.bridge.updateAgentStep(
        job,
        "VideoPipelineEngineer",
        "done",
        `Full MP4 assembled via ${job.visualEngineUsed} + ${job.ttsEngineUsed} (${(assembled.sizeBytes / (1024 * 1024)).toFixed(2)} MB). Download: ${job.artifacts.downloadUrl}`
      );

      // Stage 6: Compliance & Monetization QA
      job.stage = "qa_review";
      job.progressPct = 90;
      await this.bridge.updateAgentStep(job, "KidsSafetyQAReviewer", "in_progress", "Running compliance, audio/video integrity, and YPP safety QA...");
      const qaReport = auditStudioScript(job.script, assembled.finalVideoPath, job.artifacts.thumbnailPath);
      const qaPath = path.join(job.artifacts.jobDir, "qa-report.json");
      fs.writeFileSync(qaPath, JSON.stringify(qaReport, null, 2), "utf8");
      job.artifacts.qaReportPath = qaPath;
      job.artifacts.qaReport = qaReport;

      await this.bridge.updateAgentStep(
        job,
        "KidsSafetyQAReviewer",
        qaReport.overallPassed ? "done" : "failed",
        `QA Audit ${qaReport.overallPassed ? "PASSED" : "FLAGGED"} (${qaReport.checks.filter((c) => c.passed).length}/${qaReport.checks.length} checks passed).`
      );

      // Stage 7: Human Approval Gate
      job.stage = "awaiting_approval";
      job.progressPct = 95;
      this.log(job, "YouTubeGrowthPublisher", "Full video ready! Preview or download the MP4, then click Approve & Publish to YouTube.");
      await this.bridge.updateAgentStep(
        job,
        "YouTubeGrowthPublisher",
        "waiting_approval",
        `Ready for owner review & approval. Download video: ${job.artifacts.downloadUrl}`
      );
      await this.bridge.markReadyForApproval(job);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      job.stage = "failed";
      job.error = msg;
      this.log(job, "Antigravity Lead", `Pipeline failed: ${msg}`);
      await this.bridge.updateAgentStep(job, "VideoPipelineEngineer", "failed", `Pipeline failed: ${msg}`);
    }
  }
}
