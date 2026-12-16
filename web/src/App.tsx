import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Clapperboard,
  Download,
  ExternalLink,
  Film,
  KeyRound,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  XCircle,
} from "lucide-react";

interface CredentialStatus {
  geminiApiConfigured: boolean;
  veoModel: string;
  elevenLabsConfigured: boolean;
  youtubeOAuthClientConfigured: boolean;
  youtubeRefreshTokenConfigured: boolean;
  youtubeChannelHandle: string | null;
  paperclipApiUrl: string;
  paperclipCompanyId: string;
  paperclipProjectId: string;
}

interface YouTubeChannelInfo {
  connected: boolean;
  title?: string;
  customUrl?: string;
  subscriberCount?: string;
  viewCount?: string;
  videoCount?: string;
  error?: string;
}

interface PaperclipAgent {
  id: string;
  name: string;
  role: string;
  title: string;
  status: string;
}

interface StudioScene {
  id: string;
  title: string;
  stage: string;
  durationSec: number;
  veoPrompt: string;
  veoModelUsed?: string;
  lines: Array<{ speaker: string; text: string; durationSec: number }>;
}

interface StudioJob {
  id: string;
  createdAtIso: string;
  stage: string;
  progressPct: number;
  statusMessage: string;
  visualEngineUsed?: string;
  ttsEngineUsed?: string;
  error?: string;
  request: {
    idea: string;
    channelMode: "kids_stem" | "general";
    format: "long_form" | "short";
    videoEngine: "auto" | "google_veo" | "remotion_preview";
    privacyStatus?: "public" | "unlisted" | "private";
  };
  marketResearch?: {
    ctrAngle: string;
    targetKeywords: string[];
    monetizationPlaybook: string;
    shortsFunnelIdea: string;
  };
  script?: {
    id: string;
    seriesName: string;
    title: string;
    seoTitle: string;
    thumbnailHeadline: string;
    description: string;
    durationSec: number;
    selfDeclaredMadeForKids: boolean;
    tags: string[];
    scriptSource: string;
    scenes: StudioScene[];
  };
  artifacts: {
    thumbnailUrl?: string;
    finalVideoUrl?: string;
    downloadUrl?: string;
    videoSizeBytes?: number;
    veoClips: Array<{ sceneId: string; url: string; modelUsed?: string }>;
    qaReport?: {
      overallPassed: boolean;
      checks: Array<{ name: string; passed: boolean; severity: string; details: string }>;
    };
  };
  paperclip: {
    parentIssueId?: string;
    parentIssueIdentifier?: string;
    agentSteps: Array<{
      agentName: string;
      stepName: string;
      issueIdentifier?: string;
      status: string;
      summary?: string;
    }>;
  };
  youtube?: {
    videoId?: string;
    youtubeUrl?: string;
    studioUrl?: string;
    privacyStatus: string;
    thumbnailUploaded: boolean;
  };
  logs: Array<{ atIso: string; agent: string; message: string }>;
}

interface DashboardPayload {
  studioUrl: string;
  paperclipConnected: boolean;
  paperclipUrl: string;
  credentials: CredentialStatus;
  youtubeChannel: YouTubeChannelInfo;
  agents: PaperclipAgent[];
  jobs: StudioJob[];
  growthCalendar: Array<{
    day: number;
    publishAtIso: string;
    assetKind: string;
    episodeRef: string;
    seriesPlaylist: string;
    titleTemplate: string;
  }>;
}

const IDEA_PRESETS = [
  {
    label: "Kids STEM: Why Is the Ocean Salty?",
    idea: "Why is the ocean salty while rivers are fresh water? Solve the mystery with an interactive riddle!",
    channelMode: "kids_stem" as const,
    format: "long_form" as const,
  },
  {
    label: "Kids Short: How Do Geckos Stick to Glass?",
    idea: "How can geckos run upside down on glass without glue?",
    channelMode: "kids_stem" as const,
    format: "short" as const,
  },
  {
    label: "General: AI Agents Running a YouTube Studio",
    idea: "How a 6-agent AI company plans, scripts, films with Google Veo, and publishes YouTube videos autonomously",
    channelMode: "general" as const,
    format: "long_form" as const,
  },
  {
    label: "General Short: 3 Seconds That Hook Every Viewer",
    idea: "The 3-second visual pattern interrupt that doubles YouTube Short retention",
    channelMode: "general" as const,
    format: "short" as const,
  },
];

export function App() {
  const [tab, setTab] = useState<"studio" | "connections" | "growth">("studio");
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [jobSubTab, setJobSubTab] = useState<"preview" | "script" | "clips">("preview");

  // Idea composer state
  const [idea, setIdea] = useState("");
  const [channelMode, setChannelMode] = useState<"kids_stem" | "general">("kids_stem");
  const [format, setFormat] = useState<"long_form" | "short">("long_form");
  const [videoEngine, setVideoEngine] = useState<"auto" | "google_veo" | "remotion_preview">("auto");
  const [monetizationGoal, setMonetizationGoal] = useState("Maximize CTR, retention, and YPP watch hours/subscribers");
  const [submitting, setSubmitting] = useState(false);

  // Approval overrides
  const [publishTitle, setPublishTitle] = useState("");
  const [publishDescription, setPublishDescription] = useState("");
  const [publishPrivacy, setPublishPrivacy] = useState<"public" | "unlisted" | "private">("public");
  const [publishAtIso, setPublishAtIso] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Credentials form
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [veoModel, setVeoModel] = useState("veo-3.1-fast-generate-preview");
  const [elevenLabsApiKey, setElevenLabsApiKey] = useState("");
  const [clientSecretJson, setClientSecretJson] = useState("");
  const [veoProbeText, setVeoProbeText] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      const data = (await res.json()) as DashboardPayload;
      setDashboard(data);
      setVeoModel((prev) => data.credentials.veoModel || prev);
      if (!selectedJobId && data.jobs.length > 0) {
        setSelectedJobId(data.jobs[0].id);
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedJobId]);

  useEffect(() => {
    void loadDashboard();
    const timer = setInterval(() => {
      void loadDashboard();
    }, 3000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === "youtube_oauth_connected") {
        setBannerMsg("YouTube channel authorized and connected!");
        void loadDashboard();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [loadDashboard]);

  const activeJob = dashboard?.jobs.find((j) => j.id === selectedJobId) ?? dashboard?.jobs[0] ?? null;

  useEffect(() => {
    if (activeJob?.script) {
      setPublishTitle(activeJob.script.seoTitle);
      setPublishDescription(activeJob.script.description);
    }
  }, [activeJob?.id, activeJob?.script?.seoTitle]);

  async function handleSubmitIdea(e: React.FormEvent) {
    e.preventDefault();
    if (!idea.trim()) return;
    setSubmitting(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea: idea.trim(),
          channelMode,
          format,
          videoEngine,
          monetizationGoal,
          privacyStatus: "public",
          usePaperclipAgents: true,
        }),
      });
      const created = (await res.json()) as StudioJob;
      setSelectedJobId(created.id);
      setJobSubTab("preview");
      setIdea("");
      await loadDashboard();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleApprovePublish(dryRun = false) {
    if (!activeJob) return;
    setActionBusy(true);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/jobs/${activeJob.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          approvedBy: "Channel Owner",
          title: publishTitle,
          description: publishDescription,
          privacyStatus: publishPrivacy,
          publishAtIso: publishAtIso.trim() || undefined,
          dryRun,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }
      setBannerMsg(
        dryRun
          ? "Dry-run publish payload validated cleanly!"
          : `Uploaded & published to YouTube! Video URL: ${json.youtube?.youtubeUrl}`
      );
      await loadDashboard();
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReject() {
    if (!activeJob) return;
    setActionBusy(true);
    try {
      await fetch(`/api/jobs/${activeJob.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Rejected from Studio UI" }),
      });
      await loadDashboard();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRerender() {
    if (!activeJob) return;
    setActionBusy(true);
    try {
      await fetch(`/api/jobs/${activeJob.id}/rerender`, { method: "POST" });
      await loadDashboard();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveCredentials(e: React.FormEvent) {
    e.preventDefault();
    setBannerMsg(null);
    const res = await fetch("/api/credentials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        veoModel,
        ...(elevenLabsApiKey.trim() ? { elevenLabsApiKey: elevenLabsApiKey.trim() } : {}),
        ...(clientSecretJson.trim() ? { clientSecretJson: clientSecretJson.trim() } : {}),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setBannerMsg(data.error || "Failed saving credentials");
      return;
    }
    setGeminiApiKey("");
    setElevenLabsApiKey("");
    setClientSecretJson("");
    setBannerMsg("Credentials saved locally to .env (gitignored).");
    await loadDashboard();
  }

  async function handleTestVeo() {
    setVeoProbeText("Testing Gemini API for Google Veo models...");
    const res = await fetch("/api/credentials/test-veo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ geminiApiKey: geminiApiKey.trim() || undefined }),
    });
    const data = await res.json();
    if (data.ok) {
      setVeoProbeText(`Available Veo models: ${data.availableModels.join(", ")} (Recommended: ${data.recommendedModel})`);
      if (data.recommendedModel) setVeoModel(data.recommendedModel);
    } else {
      setVeoProbeText(`Veo check failed: ${data.error}`);
    }
  }

  async function handleConnectYouTube() {
    const res = await fetch("/api/youtube/oauth/start");
    const data = await res.json();
    if (!res.ok) {
      setBannerMsg(data.error || "Configure client_secret.json first.");
      return;
    }
    window.open(data.authUrl, "yt-oauth", "width=560,height=700");
  }

  const creds = dashboard?.credentials;
  const activeAgentCount = dashboard?.agents.filter((a) => a.status === "idle" || a.status === "running").length ?? 0;

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Clapperboard size={22} />
          </div>
          <div>
            <h1>Paperclip Autonomous YouTube Studio</h1>
            <p>Idea → Multi-Agent Script → Google Veo Video → Download → Approve &amp; Publish</p>
          </div>
        </div>

        <div className="status-pills">
          <a
            className={`pill ${dashboard?.paperclipConnected ? "ok" : "warn"}`}
            href={dashboard?.paperclipUrl || "http://127.0.0.1:3100"}
            target="_blank"
            rel="noreferrer"
          >
            <Bot size={14} />
            Paperclip: {dashboard?.paperclipConnected ? `${activeAgentCount} Agents Ready` : "Disconnected"}
            <ExternalLink size={12} />
          </a>

          <span className={`pill ${creds?.geminiApiConfigured ? "ok" : "warn"}`}>
            <Sparkles size={14} />
            Google Veo: {creds?.geminiApiConfigured ? creds.veoModel : "Needs GEMINI_API_KEY"}
          </span>

          <span className={`pill ${dashboard?.youtubeChannel?.connected ? "ok" : "warn"}`}>
            <Upload size={14} />
            YouTube:{" "}
            {dashboard?.youtubeChannel?.connected
              ? `${dashboard.youtubeChannel.title} (${dashboard.youtubeChannel.subscriberCount ?? 0} subs)`
              : "Not Authorized"}
          </span>
        </div>
      </header>

      {bannerMsg && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            borderColor: "rgba(56, 189, 248, 0.55)",
            background: "rgba(56, 189, 248, 0.1)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: 13 }}>{bannerMsg}</span>
          <button className="btn" onClick={() => setBannerMsg(null)} style={{ padding: "4px 10px" }}>
            Dismiss
          </button>
        </div>
      )}

      <nav className="nav-tabs">
        <button className={`tab-btn ${tab === "studio" ? "active" : ""}`} onClick={() => setTab("studio")}>
          <Film size={16} /> Production Studio
        </button>
        <button className={`tab-btn ${tab === "connections" ? "active" : ""}`} onClick={() => setTab("connections")}>
          <KeyRound size={16} /> Google Veo &amp; YouTube Auth
        </button>
        <button className={`tab-btn ${tab === "growth" ? "active" : ""}`} onClick={() => setTab("growth")}>
          <TrendingUp size={16} /> Monetization &amp; 30-Day Growth
        </button>
      </nav>

      {tab === "studio" && (
        <div className="grid-main">
          {/* Left Column: Idea Launcher & Queue */}
          <div>
            <div className="card">
              <h2>1. Submit Video Idea</h2>
              <div className="preset-row">
                {IDEA_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="preset-chip"
                    onClick={() => {
                      setIdea(p.idea);
                      setChannelMode(p.channelMode);
                      setFormat(p.format);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmitIdea}>
                <div className="field">
                  <label>Video Idea / Topic Prompt</label>
                  <textarea
                    className="textarea"
                    placeholder="e.g. Why does lightning happen before thunder? (or any custom YouTube video idea...)"
                    value={idea}
                    onChange={(e) => setIdea(e.target.value)}
                    required
                  />
                </div>

                <div className="split-2">
                  <div className="field">
                    <label>Channel Mode</label>
                    <select
                      className="select"
                      value={channelMode}
                      onChange={(e) => setChannelMode(e.target.value as "kids_stem" | "general")}
                    >
                      <option value="kids_stem">Kids 5–10 STEM (Professor Paws)</option>
                      <option value="general">General / Custom YouTube Niche</option>
                    </select>
                  </div>

                  <div className="field">
                    <label>Video Format</label>
                    <select
                      className="select"
                      value={format}
                      onChange={(e) => setFormat(e.target.value as "long_form" | "short")}
                    >
                      <option value="long_form">Long-Form (16:9)</option>
                      <option value="short">YouTube Short (9:16)</option>
                    </select>
                  </div>
                </div>

                <div className="field">
                  <label>Video Generation Engine</label>
                  <select
                    className="select"
                    value={videoEngine}
                    onChange={(e) => setVideoEngine(e.target.value as "auto" | "google_veo" | "remotion_preview")}
                  >
                    <option value="auto">Auto (Google Veo via GEMINI_API_KEY → Remotion fallback)</option>
                    <option value="google_veo">Strict Google Veo (Gemini API predictLongRunning)</option>
                    <option value="remotion_preview">Local Remotion 2.5D Studio (Zero API Cost)</option>
                  </select>
                </div>

                <div className="field">
                  <label>Monetization / Growth Focus</label>
                  <input
                    className="input"
                    value={monetizationGoal}
                    onChange={(e) => setMonetizationGoal(e.target.value)}
                  />
                </div>

                <button className="btn btn-primary" style={{ width: "100%" }} disabled={submitting}>
                  <Rocket size={16} />
                  {submitting ? "Launching Paperclip Company..." : "Create Video with Paperclip Agents"}
                </button>
              </form>
            </div>

            <div className="card" style={{ marginTop: 16 }}>
              <h3>Production Queue ({dashboard?.jobs.length ?? 0})</h3>
              <div className="job-list">
                {(dashboard?.jobs ?? []).length === 0 ? (
                  <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>
                    No videos created yet. Enter a video idea above to launch your autonomous Paperclip agent team!
                  </p>
                ) : (
                  dashboard?.jobs.map((j) => (
                    <button
                      key={j.id}
                      className={`job-item ${activeJob?.id === j.id ? "selected" : ""}`}
                      onClick={() => setSelectedJobId(j.id)}
                    >
                      <div className="job-item-title">
                        <span>{j.script?.title || j.request.idea.slice(0, 48)}</span>
                        <span className={`stage-badge ${j.stage}`}>{j.stage.replace(/_/g, " ")}</span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>
                        {j.request.channelMode === "kids_stem" ? "Kids STEM" : "General"} •{" "}
                        {j.request.format === "short" ? "9:16 Short" : "16:9 Long-Form"}
                        {j.paperclip.parentIssueIdentifier ? ` • Paperclip ${j.paperclip.parentIssueIdentifier}` : ""}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Active Job Pipeline, Download & Approval */}
          <div>
            {!activeJob ? (
              <div className="card">
                <h2>Paperclip Agent Company Ready</h2>
                <p style={{ fontSize: 14, color: "var(--muted)", lineHeight: 1.6 }}>
                  Your 6 specialized Paperclip agents are active and wired to this studio:
                </p>
                <div className="pipeline-grid">
                  {(dashboard?.agents ?? []).map((a) => (
                    <div key={a.id} className="agent-card done">
                      <div style={{ fontSize: 13, fontWeight: 700 }}>{a.name}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)", margin: "4px 0" }}>{a.title}</div>
                      <span className="pill ok" style={{ padding: "2px 8px", fontSize: 10 }}>
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span className={`stage-badge ${activeJob.stage}`}>{activeJob.stage.replace(/_/g, " ")}</span>
                      {activeJob.paperclip.parentIssueIdentifier && (
                        <a
                          href={`${dashboard?.paperclipUrl}/ANT/issues/${activeJob.paperclip.parentIssueIdentifier}`}
                          target="_blank"
                          rel="noreferrer"
                          className="pill"
                        >
                          Paperclip {activeJob.paperclip.parentIssueIdentifier} <ExternalLink size={11} />
                        </a>
                      )}
                      {activeJob.visualEngineUsed && (
                        <span className="pill ok">Video: {activeJob.visualEngineUsed}</span>
                      )}
                      {activeJob.ttsEngineUsed && <span className="pill">Audio: {activeJob.ttsEngineUsed}</span>}
                    </div>
                    <h2 style={{ marginBottom: 4 }}>{activeJob.script?.title || activeJob.request.idea}</h2>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>{activeJob.statusMessage}</p>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    {activeJob.artifacts.downloadUrl && (
                      <a className="btn btn-primary" href={activeJob.artifacts.downloadUrl} download>
                        <Download size={16} /> Download MP4
                      </a>
                    )}
                    <button className="btn" onClick={handleRerender} disabled={actionBusy}>
                      <RefreshCw size={15} /> Re-render
                    </button>
                  </div>
                </div>

                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${activeJob.progressPct}%` }} />
                </div>

                {activeJob.error && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: "1px solid rgba(239, 68, 68, 0.5)",
                      background: "rgba(239, 68, 68, 0.1)",
                      color: "#fecaca",
                      fontSize: 13,
                      marginBottom: 16,
                    }}
                  >
                    <strong>Error:</strong> {activeJob.error}
                  </div>
                )}

                {/* Paperclip Multi-Agent Company Steps */}
                <div className="pipeline-grid">
                  {activeJob.paperclip.agentSteps.map((s) => (
                    <div key={s.agentName} className={`agent-card ${s.status}`}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
                        <span>{s.agentName}</span>
                        <span>{s.issueIdentifier ?? ""}</span>
                      </div>
                      <div style={{ fontSize: 11, color: "var(--accent-2)", margin: "4px 0" }}>{s.stepName}</div>
                      <div style={{ fontSize: 11, color: "var(--muted)" }}>{s.summary || s.status}</div>
                    </div>
                  ))}
                </div>

                {/* Job Sub-tabs */}
                <div className="nav-tabs">
                  <button
                    className={`tab-btn ${jobSubTab === "preview" ? "active" : ""}`}
                    onClick={() => setJobSubTab("preview")}
                  >
                    <Play size={14} /> Video Preview &amp; Approval
                  </button>
                  <button
                    className={`tab-btn ${jobSubTab === "script" ? "active" : ""}`}
                    onClick={() => setJobSubTab("script")}
                  >
                    <Sparkles size={14} /> Script &amp; Market Hook
                  </button>
                  <button
                    className={`tab-btn ${jobSubTab === "clips" ? "active" : ""}`}
                    onClick={() => setJobSubTab("clips")}
                  >
                    <ShieldCheck size={14} /> Veo Clips &amp; QA ({activeJob.artifacts.veoClips.length})
                  </button>
                </div>

                {jobSubTab === "preview" && (
                  <div className="split-2">
                    <div>
                      {activeJob.artifacts.finalVideoUrl ? (
                        <>
                          <video className="video-player" src={activeJob.artifacts.finalVideoUrl} controls />
                          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 12, color: "var(--muted)" }}>
                            <span>
                              Size:{" "}
                              {activeJob.artifacts.videoSizeBytes
                                ? `${(activeJob.artifacts.videoSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                                : "Ready"}
                            </span>
                            <a href={activeJob.artifacts.downloadUrl} download>
                              Direct Download Link (.mp4)
                            </a>
                          </div>
                        </>
                      ) : (
                        <div
                          style={{
                            height: 260,
                            borderRadius: 12,
                            border: "1px dashed var(--border)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--muted)",
                            fontSize: 13,
                          }}
                        >
                          Rendering video... preview &amp; download link will appear automatically here.
                        </div>
                      )}

                      {activeJob.artifacts.thumbnailUrl && (
                        <div style={{ marginTop: 14 }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", marginBottom: 6 }}>
                            Generated 1280×720 Thumbnail
                          </div>
                          <img
                            src={activeJob.artifacts.thumbnailUrl}
                            alt="Thumbnail"
                            style={{ width: "100%", borderRadius: 10, border: "1px solid var(--border)" }}
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <h3>Human Approval &amp; YouTube Publish</h3>

                      {activeJob.youtube?.youtubeUrl ? (
                        <div
                          style={{
                            padding: 16,
                            borderRadius: 12,
                            border: "1px solid rgba(16, 185, 129, 0.5)",
                            background: "rgba(16, 185, 129, 0.1)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 800, color: "#6ee7b7" }}>
                            <CheckCircle2 size={18} /> Published to YouTube!
                          </div>
                          <p style={{ fontSize: 13, margin: "10px 0" }}>
                            <a href={activeJob.youtube.youtubeUrl} target="_blank" rel="noreferrer">
                              {activeJob.youtube.youtubeUrl}
                            </a>
                          </p>
                          {activeJob.youtube.studioUrl && (
                            <a href={activeJob.youtube.studioUrl} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                              Open in YouTube Studio →
                            </a>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="field">
                            <label>YouTube Title (max 100 chars)</label>
                            <input
                              className="input"
                              value={publishTitle}
                              onChange={(e) => setPublishTitle(e.target.value)}
                            />
                          </div>

                          <div className="field">
                            <label>Description &amp; Chapters</label>
                            <textarea
                              className="textarea"
                              style={{ minHeight: 110 }}
                              value={publishDescription}
                              onChange={(e) => setPublishDescription(e.target.value)}
                            />
                          </div>

                          <div className="split-2">
                            <div className="field">
                              <label>Visibility</label>
                              <select
                                className="select"
                                value={publishPrivacy}
                                onChange={(e) => setPublishPrivacy(e.target.value as "public" | "unlisted" | "private")}
                              >
                                <option value="public">Public (Publish Live)</option>
                                <option value="unlisted">Unlisted</option>
                                <option value="private">Private</option>
                              </select>
                            </div>

                            <div className="field">
                              <label>Schedule UTC (Optional ISO)</label>
                              <input
                                className="input"
                                placeholder="2026-12-20T14:00:00Z"
                                value={publishAtIso}
                                onChange={(e) => setPublishAtIso(e.target.value)}
                              />
                            </div>
                          </div>

                          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                            <button
                              className="btn btn-approve"
                              disabled={!activeJob.artifacts.finalVideoUrl || actionBusy}
                              onClick={() => void handleApprovePublish(false)}
                            >
                              <Upload size={16} /> Approve &amp; Publish to YouTube
                            </button>
                            <button
                              className="btn"
                              disabled={!activeJob.artifacts.finalVideoUrl || actionBusy}
                              onClick={() => void handleApprovePublish(true)}
                            >
                              Dry-Run Upload
                            </button>
                            <button className="btn btn-danger" disabled={actionBusy} onClick={() => void handleReject()}>
                              <XCircle size={15} /> Reject
                            </button>
                          </div>

                          {!dashboard?.youtubeChannel?.connected && (
                            <p style={{ fontSize: 12, color: "#fcd34d", marginTop: 10 }}>
                              Note: Authorize your YouTube channel under the &ldquo;Google Veo &amp; YouTube Auth&rdquo; tab before live publishing.
                            </p>
                          )}
                        </>
                      )}

                      <div style={{ marginTop: 18 }}>
                        <label style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>
                          Agent Execution Log
                        </label>
                        <div className="logs-box">
                          {activeJob.logs.map((l, i) => (
                            <div key={i}>
                              <span style={{ color: "#38bdf8" }}>[{l.agent}]</span> {l.message}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {jobSubTab === "script" && activeJob.script && (
                  <div>
                    {activeJob.marketResearch && (
                      <div className="card" style={{ background: "#0b111e", marginBottom: 14 }}>
                        <h3>YouTubeMarketResearcher Brief</h3>
                        <p style={{ fontSize: 13, margin: "4px 0" }}>
                          <strong>CTR Angle:</strong> {activeJob.marketResearch.ctrAngle}
                        </p>
                        <p style={{ fontSize: 13, margin: "4px 0" }}>
                          <strong>Monetization Playbook:</strong> {activeJob.marketResearch.monetizationPlaybook}
                        </p>
                        <p style={{ fontSize: 13, margin: "4px 0" }}>
                          <strong>Keywords:</strong> {activeJob.marketResearch.targetKeywords.join(", ")}
                        </p>
                      </div>
                    )}

                    {activeJob.script.scenes.map((sc, idx) => (
                      <div key={sc.id} className="card" style={{ background: "#0b111e", marginBottom: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700 }}>
                          <span>
                            Scene {idx + 1}: {sc.title} ({sc.durationSec}s)
                          </span>
                          <span style={{ color: "var(--accent-2)" }}>{sc.stage}</span>
                        </div>
                        <p style={{ fontSize: 12, color: "#fcd34d", margin: "8px 0" }}>
                          <strong>Google Veo Prompt:</strong> {sc.veoPrompt}
                        </p>
                        {sc.lines.map((line, li) => (
                          <div key={li} style={{ fontSize: 13, padding: "4px 0", borderTop: "1px solid var(--border)" }}>
                            <strong>{line.speaker.toUpperCase()}:</strong> {line.text}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {jobSubTab === "clips" && (
                  <div className="split-2">
                    <div>
                      <h3>Google Veo Scene Clips</h3>
                      {activeJob.artifacts.veoClips.length === 0 ? (
                        <p style={{ fontSize: 13, color: "var(--muted)" }}>
                          No raw Veo scene clips on this job (rendered via {activeJob.visualEngineUsed ?? "pipeline"}).
                        </p>
                      ) : (
                        activeJob.artifacts.veoClips.map((c) => (
                          <div key={c.sceneId} style={{ marginBottom: 14 }}>
                            <div style={{ fontSize: 12, marginBottom: 4 }}>
                              {c.sceneId} ({c.modelUsed})
                            </div>
                            <video className="video-player" src={c.url} controls style={{ maxHeight: 220 }} />
                          </div>
                        ))
                      )}
                    </div>

                    <div>
                      <h3>KidsSafetyQAReviewer Audit</h3>
                      {activeJob.artifacts.qaReport ? (
                        activeJob.artifacts.qaReport.checks.map((ck) => (
                          <div
                            key={ck.name}
                            style={{
                              padding: 10,
                              borderRadius: 10,
                              border: `1px solid ${ck.passed ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.45)"}`,
                              marginBottom: 8,
                              fontSize: 12,
                            }}
                          >
                            <div style={{ fontWeight: 700, color: ck.passed ? "#6ee7b7" : "#fca5a5" }}>
                              {ck.passed ? "PASS" : "FAIL"} — {ck.name}
                            </div>
                            <div style={{ color: "var(--muted)", marginTop: 3 }}>{ck.details}</div>
                          </div>
                        ))
                      ) : (
                        <p style={{ fontSize: 13, color: "var(--muted)" }}>QA audit runs after assembly.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "connections" && (
        <div className="split-2">
          <div className="card">
            <h2>Google Veo &amp; AI Keys (.env)</h2>
            <form onSubmit={handleSaveCredentials}>
              <div className="field">
                <label>
                  Gemini API Key (GEMINI_API_KEY — enables Gemini Scripts + Google Veo + Gemini TTS){" "}
                  {creds?.geminiApiConfigured ? "• Currently Configured" : ""}
                </label>
                <input
                  type="password"
                  className="input"
                  placeholder="AIza..."
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                />
              </div>

              <div className="field">
                <label>Preferred Google Veo Model</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input className="input" value={veoModel} onChange={(e) => setVeoModel(e.target.value)} />
                  <button type="button" className="btn" onClick={() => void handleTestVeo()}>
                    Test Veo Key
                  </button>
                </div>
                {veoProbeText && <p style={{ fontSize: 12, color: "var(--accent-2)", marginTop: 6 }}>{veoProbeText}</p>}
              </div>

              <div className="field">
                <label>
                  Optional ElevenLabs API Key (for Pro multi-character voice acting){" "}
                  {creds?.elevenLabsConfigured ? "• Currently Configured" : ""}
                </label>
                <input
                  type="password"
                  className="input"
                  placeholder="Optional — falls back to Gemini TTS & Windows Speech"
                  value={elevenLabsApiKey}
                  onChange={(e) => setElevenLabsApiKey(e.target.value)}
                />
              </div>

              <div className="field">
                <label>
                  Google Cloud OAuth JSON (`client_secret.json` for YouTube Data API v3){" "}
                  {creds?.youtubeOAuthClientConfigured ? "• Client Secret Present" : ""}
                </label>
                <textarea
                  className="textarea"
                  placeholder='Paste contents of Google Cloud OAuth client_secret.json ({"installed":{"client_id":...}})'
                  value={clientSecretJson}
                  onChange={(e) => setClientSecretJson(e.target.value)}
                />
              </div>

              <button type="submit" className="btn btn-primary">
                Save Keys Securely (.env)
              </button>
            </form>
          </div>

          <div className="card">
            <h2>YouTube Channel OAuth 2.0 Connection</h2>
            <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.6 }}>
              1. In Google Cloud Console, enable <strong>YouTube Data API v3</strong> and create a Desktop OAuth client (
              <code>client_secret.json</code>).
              <br />
              2. Paste <code>client_secret.json</code> on the left and click Save.
              <br />
              3. Click Authorize below to connect your YouTube channel for one-click approved publishing.
            </p>

            <button className="btn btn-approve" onClick={() => void handleConnectYouTube()}>
              <Upload size={16} /> Authorize YouTube Channel (OAuth 2.0)
            </button>

            <div className="card" style={{ background: "#0b111e", marginTop: 16 }}>
              <h3>Connected Channel Status</h3>
              {dashboard?.youtubeChannel?.connected ? (
                <div style={{ fontSize: 13, lineHeight: 1.7 }}>
                  <div>
                    <strong>Channel:</strong> {dashboard.youtubeChannel.title} ({dashboard.youtubeChannel.customUrl})
                  </div>
                  <div>
                    <strong>Subscribers:</strong> {dashboard.youtubeChannel.subscriberCount}
                  </div>
                  <div>
                    <strong>Total Views:</strong> {dashboard.youtubeChannel.viewCount}
                  </div>
                  <div>
                    <strong>Videos:</strong> {dashboard.youtubeChannel.videoCount}
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>
                  {dashboard?.youtubeChannel?.error || "Not connected yet."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "growth" && (
        <div className="card">
          <h2>YPP Monetization Acceleration Tracker</h2>
          <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 16 }}>
            Target: <strong>1,000 Subscribers</strong> + <strong>4,000 Public Watch Hours</strong> (or{" "}
            <strong>10M Shorts Views</strong>). Funnel: Daily 9:16 Shorts hooks linking via Related Video to high-retention
            16:9 episodes.
          </p>

          <div className="pipeline-grid">
            <div className="agent-card">
              <div style={{ fontSize: 12, color: "var(--muted)" }}>Current Subscribers</div>
              <div style={{ fontSize: 26, fontWeight: 900, color: "var(--accent)" }}>
                {dashboard?.youtubeChannel?.subscriberCount ?? "0"} / 1,000
              </div>
            </div>
            <div className="agent-card">
              <div style={{ fontSize: 12, color: "var(--muted)" }}>Videos Produced in Studio</div>
              <div style={{ fontSize: 26, fontWeight: 900, color: "var(--accent-2)" }}>
                {dashboard?.jobs.filter((j) => j.artifacts.finalVideoUrl).length ?? 0}
              </div>
            </div>
            <div className="agent-card">
              <div style={{ fontSize: 12, color: "var(--muted)" }}>Videos Published Live</div>
              <div style={{ fontSize: 26, fontWeight: 900, color: "var(--green)" }}>
                {dashboard?.jobs.filter((j) => j.stage === "published").length ?? 0}
              </div>
            </div>
          </div>

          <h3>Recommended 30-Day Monetization Schedule</h3>
          <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
            {(dashboard?.growthCalendar ?? []).map((item) => (
              <div
                key={`${item.day}-${item.assetKind}-${item.episodeRef}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "#0b111e",
                  border: "1px solid var(--border)",
                  fontSize: 13,
                }}
              >
                <div>
                  <strong>Day {item.day}</strong> • {item.titleTemplate}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="pill">{item.assetKind === "short" ? "Short (9:16)" : "Long-Form (16:9)"}</span>
                  <button
                    className="btn"
                    style={{ padding: "5px 10px", fontSize: 12 }}
                    onClick={() => {
                      setIdea(item.titleTemplate.replace("#Shorts", "").trim());
                      setFormat(item.assetKind === "short" ? "short" : "long_form");
                      setChannelMode("kids_stem");
                      setTab("studio");
                    }}
                  >
                    Produce Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
