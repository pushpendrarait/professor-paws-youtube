import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { getCredentialStatus, loadDotEnv, saveEnvUpdates } from "../config/env.ts";
import { build30DayLaunchCalendar } from "../growth/launch-calendar.ts";
import { probeAvailableVeoModels } from "../providers/veo.ts";
import type { StudioIdeaRequest, StudioVideoScript } from "../schema/studio.ts";
import { buildYouTubeAuthUrl, completeYouTubeOAuthCode, fetchConnectedYouTubeChannel } from "../youtube/auth.ts";
import { StudioOrchestrator } from "./orchestrator.ts";
import { PaperclipBridge } from "./paperclip-bridge.ts";

loadDotEnv();

export function createStudioServer(options: { port?: number } = {}) {
  const port = options.port ?? Number(process.env.STUDIO_PORT || 3200);
  const publicBaseUrl = `http://127.0.0.1:${port}`;
  const app = express();
  const bridge = new PaperclipBridge();
  const orchestrator = new StudioOrchestrator(bridge);

  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", async (_req, res) => {
    const paperclipOk = await bridge.isHealthy();
    res.json({
      status: "ok",
      studioUrl: publicBaseUrl,
      paperclipConnected: paperclipOk,
      paperclipUrl: bridge.baseUrl,
      credentials: getCredentialStatus(),
    });
  });

  app.get("/api/dashboard", async (_req, res) => {
    const [paperclipOk, agents, youtubeChannel] = await Promise.all([
      bridge.isHealthy(),
      bridge.listAgents().catch(() => []),
      fetchConnectedYouTubeChannel(),
    ]);

    res.json({
      studioUrl: publicBaseUrl,
      paperclipConnected: paperclipOk,
      paperclipUrl: bridge.baseUrl,
      companyId: bridge.companyId,
      projectId: bridge.projectId,
      credentials: getCredentialStatus(),
      youtubeChannel,
      agents,
      jobs: orchestrator.listJobs(),
      growthCalendar: build30DayLaunchCalendar("2026-12-20T00:00:00Z").slice(0, 12),
    });
  });

  app.get("/api/jobs", (_req, res) => {
    res.json(orchestrator.listJobs());
  });

  app.get("/api/jobs/:id", (req, res) => {
    const job = orchestrator.getJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }
    res.json(job);
  });

  app.post("/api/jobs", (req, res) => {
    const body = req.body as Partial<StudioIdeaRequest>;
    const idea = body.idea?.trim();
    if (!idea) {
      res.status(400).json({ error: "Video idea is required." });
      return;
    }

    const job = orchestrator.createAndStartJob(
      {
        idea,
        channelMode: body.channelMode === "kids_stem" ? "kids_stem" : "general",
        format: body.format === "short" ? "short" : "long_form",
        videoEngine:
          body.videoEngine === "google_veo" || body.videoEngine === "remotion_preview" ? body.videoEngine : "auto",
        targetDurationSec: body.targetDurationSec,
        monetizationGoal: body.monetizationGoal?.trim() || undefined,
        targetAudience: body.targetAudience?.trim() || undefined,
        privacyStatus:
          body.privacyStatus === "private" || body.privacyStatus === "unlisted" ? body.privacyStatus : "public",
        publishAtIso: body.publishAtIso?.trim() || undefined,
        usePaperclipAgents: body.usePaperclipAgents ?? true,
      },
      publicBaseUrl
    );
    res.status(201).json(job);
  });

  app.put("/api/jobs/:id/script", (req, res) => {
    try {
      const updated = orchestrator.updateScript(req.params.id, req.body as Partial<StudioVideoScript>);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post("/api/jobs/:id/rerender", async (req, res) => {
    try {
      const updated = await orchestrator.rerenderJob(req.params.id, publicBaseUrl);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post("/api/jobs/:id/approve", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        approvedBy?: string;
        privacyStatus?: "public" | "unlisted" | "private";
        publishAtIso?: string;
        title?: string;
        description?: string;
        tags?: string[];
        dryRun?: boolean;
      };
      const updated = await orchestrator.approveAndPublish(req.params.id, body);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post("/api/jobs/:id/reject", async (req, res) => {
    try {
      const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
      const updated = await orchestrator.rejectJob(req.params.id, reason);
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get("/api/jobs/:id/video", (req, res) => {
    const job = orchestrator.getJob(req.params.id);
    const filePath = job?.artifacts.finalVideoPath;
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: "Rendered video not found yet." });
      return;
    }

    const stat = fs.statSync(filePath);
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": "video/mp4",
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        "Content-Length": stat.size,
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });

  app.get("/api/jobs/:id/download", (req, res) => {
    const job = orchestrator.getJob(req.params.id);
    const filePath = job?.artifacts.finalVideoPath;
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({ error: "Rendered video not found yet." });
      return;
    }
    const safeName = `${job.script?.id || job.id}.mp4`;
    res.download(filePath, safeName);
  });

  app.get("/api/jobs/:id/thumbnail", (req, res) => {
    const job = orchestrator.getJob(req.params.id);
    const thumbPath = job?.artifacts.thumbnailPath;
    if (!thumbPath || !fs.existsSync(thumbPath)) {
      res.status(404).json({ error: "Thumbnail not found." });
      return;
    }
    res.sendFile(path.resolve(thumbPath));
  });

  app.get("/api/jobs/:id/clips/:filename", (req, res) => {
    const job = orchestrator.getJob(req.params.id);
    if (!job) {
      res.status(404).json({ error: "Job not found." });
      return;
    }
    const safeFile = path.basename(req.params.filename);
    const clipPath = path.join(job.artifacts.jobDir, "clips", safeFile);
    if (!fs.existsSync(clipPath)) {
      res.status(404).json({ error: "Clip not found." });
      return;
    }
    res.sendFile(path.resolve(clipPath));
  });

  app.post("/api/credentials", (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        geminiApiKey?: string;
        veoModel?: string;
        elevenLabsApiKey?: string;
        googleClientId?: string;
        googleClientSecret?: string;
        youtubeChannelHandle?: string;
        clientSecretJson?: string;
      };

      if (body.clientSecretJson?.trim()) {
        const parsed = JSON.parse(body.clientSecretJson) as {
          installed?: { client_id?: string; client_secret?: string };
          web?: { client_id?: string; client_secret?: string };
        };
        const cfg = parsed.installed ?? parsed.web;
        if (!cfg?.client_id || !cfg?.client_secret) {
          throw new Error("Invalid client_secret.json: missing installed/web client_id or client_secret.");
        }
        fs.writeFileSync(path.resolve("./client_secret.json"), body.clientSecretJson.trim() + "\n", "utf8");
        saveEnvUpdates({
          YOUTUBE_CLIENT_SECRET_PATH: "./client_secret.json",
          GOOGLE_CLIENT_ID: cfg.client_id,
          GOOGLE_CLIENT_SECRET: cfg.client_secret,
        });
      }

      saveEnvUpdates({
        ...(body.geminiApiKey !== undefined ? { GEMINI_API_KEY: body.geminiApiKey } : {}),
        ...(body.veoModel !== undefined ? { VEO_MODEL: body.veoModel } : {}),
        ...(body.elevenLabsApiKey !== undefined ? { ELEVENLABS_API_KEY: body.elevenLabsApiKey } : {}),
        ...(body.googleClientId !== undefined ? { GOOGLE_CLIENT_ID: body.googleClientId } : {}),
        ...(body.googleClientSecret !== undefined ? { GOOGLE_CLIENT_SECRET: body.googleClientSecret } : {}),
        ...(body.youtubeChannelHandle !== undefined ? { YOUTUBE_CHANNEL_HANDLE: body.youtubeChannelHandle } : {}),
      });

      res.json({ ok: true, credentials: getCredentialStatus() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post("/api/credentials/test-veo", async (req, res) => {
    const key = (typeof req.body?.geminiApiKey === "string" && req.body.geminiApiKey.trim()) || process.env.GEMINI_API_KEY?.trim();
    if (!key) {
      res.status(400).json({ ok: false, error: "Enter a GEMINI_API_KEY first." });
      return;
    }
    const probe = await probeAvailableVeoModels(key);
    res.json(probe);
  });

  app.get("/api/youtube/oauth/start", (req, res) => {
    try {
      const origin = `${req.protocol}://${req.get("host")}`;
      const callbackUri = `${origin}/api/youtube/oauth/callback`;
      const { authUrl, redirectUri } = buildYouTubeAuthUrl(callbackUri);
      res.json({ authUrl, redirectUri });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get("/api/youtube/oauth/callback", async (req, res) => {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const error = typeof req.query.error === "string" ? req.query.error : "";
    if (error || !code) {
      res.status(400).send(`<h2>YouTube OAuth Failed</h2><p>${error || "Missing authorization code."}</p>`);
      return;
    }
    try {
      const origin = `${req.protocol}://${req.get("host")}`;
      const callbackUri = `${origin}/api/youtube/oauth/callback`;
      await completeYouTubeOAuthCode(code, callbackUri);
      res.send(`<!doctype html><html><body style="font-family:sans-serif;padding:40px;background:#0f172a;color:#f8fafc;">
        <h2>YouTube Channel Connected!</h2>
        <p>Refresh token saved locally. You can close this window and return to the YouTube Studio.</p>
        <script>if (window.opener) { window.opener.postMessage({ type: "youtube_oauth_connected" }, "*"); } setTimeout(() => window.close(), 1200);</script>
      </body></html>`);
    } catch (err) {
      res.status(500).send(`<h2>Token Exchange Error</h2><pre>${err instanceof Error ? err.message : String(err)}</pre>`);
    }
  });

  // Serve built React Studio UI if present
  const webDistDir = path.resolve("web/dist");
  if (fs.existsSync(webDistDir)) {
    app.use(express.static(webDistDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(path.join(webDistDir, "index.html"));
    });
  }

  return { app, port, publicBaseUrl, orchestrator, bridge };
}

const isEntrypoint = process.argv[1]?.replace(/\\/g, "/").endsWith("/src/studio/server.ts");
if (isEntrypoint) {
  process.on("unhandledRejection", (err) => {
    console.error("Studio unhandledRejection:", err);
  });
  process.on("uncaughtException", (err) => {
    console.error("Studio uncaughtException:", err);
  });
  const { app, port, publicBaseUrl } = createStudioServer();
  app.listen(port, "127.0.0.1", () => {
    console.log(`Paperclip Autonomous YouTube Studio running at ${publicBaseUrl}`);
  });
}
