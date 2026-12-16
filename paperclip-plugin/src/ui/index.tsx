import React, { useEffect, useState } from "react";
import {
  useHostNavigation,
  usePluginAction,
  usePluginData,
  usePluginToast,
  type PluginPageProps,
  type PluginSidebarProps,
  type PluginWidgetProps,
} from "@paperclipai/plugin-sdk/ui";

interface StudioDashboardData {
  online: boolean;
  studioUrl: string;
  error?: string;
  credentials?: {
    geminiApiConfigured: boolean;
    veoModel: string;
    youtubeRefreshTokenConfigured: boolean;
  };
  youtubeChannel?: {
    connected: boolean;
    title?: string;
    subscriberCount?: string;
  };
  jobs?: Array<{
    id: string;
    stage: string;
    progressPct: number;
    statusMessage: string;
    visualEngineUsed?: string;
    ttsEngineUsed?: string;
    error?: string;
    request: { idea: string; channelMode: string; format: string };
    script?: { title: string; seoTitle: string };
    artifacts: {
      finalVideoUrl?: string;
      downloadUrl?: string;
      thumbnailUrl?: string;
    };
    paperclip: {
      parentIssueIdentifier?: string;
      agentSteps: Array<{ agentName: string; stepName: string; status: string; issueIdentifier?: string }>;
    };
    youtube?: { youtubeUrl?: string; studioUrl?: string };
  }>;
}

const cardStyle: React.CSSProperties = {
  border: "1px solid var(--border, #2a3446)",
  borderRadius: 12,
  padding: 16,
  background: "var(--card, rgba(16, 23, 38, 0.72))",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "9px 11px",
  borderRadius: 8,
  border: "1px solid var(--border, #2a3446)",
  background: "var(--background, #090d16)",
  color: "inherit",
  fontSize: 13,
};

const btnPrimary: React.CSSProperties = {
  padding: "9px 14px",
  borderRadius: 8,
  border: "none",
  background: "#f59e0b",
  color: "#090d16",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
};

const btnApprove: React.CSSProperties = {
  padding: "9px 14px",
  borderRadius: 8,
  border: "none",
  background: "#10b981",
  color: "#041b11",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
};

export function YouTubeStudioSidebar({ context }: PluginSidebarProps) {
  const { navigate } = useHostNavigation();
  const prefix = context.companyPrefix || "ANT";
  return (
    <button
      type="button"
      onClick={() => navigate(`/${prefix}/youtube-studio`)}
      style={{
        width: "100%",
        textAlign: "left",
        padding: "7px 10px",
        borderRadius: 8,
        border: "1px solid rgba(245, 158, 11, 0.35)",
        background: "rgba(245, 158, 11, 0.1)",
        color: "inherit",
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
      }}
    >
      🎬 YouTube Studio
    </button>
  );
}

export function YouTubeStudioWidget({ context }: PluginWidgetProps) {
  const { navigate } = useHostNavigation();
  const { data } = usePluginData<StudioDashboardData>("studio-dashboard", {
    companyId: context.companyId ?? undefined,
  });
  const jobs = data?.jobs ?? [];
  const awaiting = jobs.filter((j) => j.stage === "awaiting_approval").length;
  const published = jobs.filter((j) => j.stage === "published").length;

  return (
    <div style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <strong>Autonomous YouTube Studio</strong>
        <span style={{ fontSize: 12, opacity: 0.8 }}>{data?.online ? "Studio Online" : "Start Studio Server"}</span>
      </div>
      <div style={{ display: "flex", gap: 16, fontSize: 13, marginBottom: 10 }}>
        <span>Total Jobs: <strong>{jobs.length}</strong></span>
        <span>Awaiting Approval: <strong>{awaiting}</strong></span>
        <span>Published: <strong>{published}</strong></span>
      </div>
      <button
        type="button"
        style={btnPrimary}
        onClick={() => navigate(`/${context.companyPrefix || "ANT"}/youtube-studio`)}
      >
        Open Video Idea Studio →
      </button>
    </div>
  );
}

export function YouTubeStudioPage({ context }: PluginPageProps) {
  const toast = usePluginToast();
  const { data, loading, refresh } = usePluginData<StudioDashboardData>("studio-dashboard", {
    companyId: context.companyId ?? undefined,
  });
  const submitIdea = usePluginAction("submit-idea");
  const approvePublish = usePluginAction("approve-publish");
  const rejectJob = usePluginAction("reject-job");

  const [idea, setIdea] = useState("");
  const [channelMode, setChannelMode] = useState<"kids_stem" | "general">("kids_stem");
  const [format, setFormat] = useState<"long_form" | "short">("long_form");
  const [videoEngine, setVideoEngine] = useState<"auto" | "google_veo" | "remotion_preview">("auto");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setInterval(() => {
      refresh();
    }, 3500);
    return () => clearInterval(t);
  }, [refresh]);

  const jobs = data?.jobs ?? [];
  const activeJob = jobs.find((j) => j.id === selectedId) ?? jobs[0] ?? null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!idea.trim()) return;
    setBusy(true);
    try {
      const created = (await submitIdea({
        companyId: context.companyId,
        idea: idea.trim(),
        channelMode,
        format,
        videoEngine,
      })) as { id?: string };
      if (created?.id) setSelectedId(created.id);
      setIdea("");
      toast({ title: "Video production started in Paperclip Studio!", tone: "success" });
      refresh();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : "Failed starting job", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function onApprove(jobId: string, dryRun = false) {
    setBusy(true);
    try {
      await approvePublish({ companyId: context.companyId, jobId, dryRun, privacyStatus: "public" });
      toast({ title: dryRun ? "Dry-run validated!" : "Video published to YouTube!", tone: "success" });
      refresh();
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : "Publish failed", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16, maxWidth: 1200 }}>
      <div style={{ ...cardStyle, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>Autonomous Paperclip YouTube Studio</h2>
          <div style={{ fontSize: 12, opacity: 0.78, marginTop: 4 }}>
            Idea → Multi-Agent Script → Google Veo Video → Download MP4 → Approve &amp; Publish
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12 }}>
            Veo Key: <strong>{data?.credentials?.geminiApiConfigured ? "Ready" : "Missing"}</strong>
          </span>
          <span style={{ fontSize: 12 }}>
            YouTube: <strong>{data?.youtubeChannel?.connected ? data.youtubeChannel.title : "Not Authorized"}</strong>
          </span>
          <a
            href={data?.studioUrl || "http://127.0.0.1:3200"}
            target="_blank"
            rel="noreferrer"
            style={{ ...btnPrimary, textDecoration: "none" }}
          >
            Open Full Studio Web App ↗
          </a>
        </div>
      </div>

      {!loading && data && !data.online && (
        <div style={{ ...cardStyle, borderColor: "#f59e0b" }}>
          <strong>Studio Runner Offline ({data.studioUrl})</strong>
          <p style={{ margin: "6px 0 0", fontSize: 13, opacity: 0.85 }}>
            Start the Studio API in <code>C:\Users\pushp\googlews\professor-paws-youtube</code> via{" "}
            <code>npm run studio:web</code>, then click Refresh.
          </p>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: 16, alignItems: "start" }}>
        <div style={{ display: "grid", gap: 14 }}>
          <form onSubmit={onSubmit} style={cardStyle}>
            <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Submit Video Idea</h3>
            <textarea
              style={{ ...inputStyle, minHeight: 84, marginBottom: 10 }}
              placeholder="Enter any video idea (Kids 5-10 STEM or General niche)..."
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              required
            />
            <div style={{ display: "grid", gap: 8, marginBottom: 10 }}>
              <select style={inputStyle} value={channelMode} onChange={(e) => setChannelMode(e.target.value as "kids_stem" | "general")}>
                <option value="kids_stem">Kids 5–10 STEM (Professor Paws)</option>
                <option value="general">General / Custom Niche</option>
              </select>
              <select style={inputStyle} value={format} onChange={(e) => setFormat(e.target.value as "long_form" | "short")}>
                <option value="long_form">Long-Form (16:9)</option>
                <option value="short">YouTube Short (9:16)</option>
              </select>
              <select style={inputStyle} value={videoEngine} onChange={(e) => setVideoEngine(e.target.value as "auto" | "google_veo" | "remotion_preview")}>
                <option value="auto">Auto (Google Veo → Remotion fallback)</option>
                <option value="google_veo">Strict Google Veo</option>
                <option value="remotion_preview">Remotion 2.5D Preview</option>
              </select>
            </div>
            <button type="submit" style={{ ...btnPrimary, width: "100%" }} disabled={busy}>
              {busy ? "Starting..." : "Create Video with Agents"}
            </button>
          </form>

          <div style={cardStyle}>
            <h3 style={{ margin: "0 0 10px", fontSize: 14 }}>Recent Videos ({jobs.length})</h3>
            <div style={{ display: "grid", gap: 8 }}>
              {jobs.map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => setSelectedId(j.id)}
                  style={{
                    textAlign: "left",
                    padding: 10,
                    borderRadius: 8,
                    border: `1px solid ${activeJob?.id === j.id ? "#f59e0b" : "var(--border, #2a3446)"}`,
                    background: "transparent",
                    color: "inherit",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{j.script?.title || j.request.idea}</div>
                  <div style={{ fontSize: 11, opacity: 0.75, marginTop: 4 }}>
                    {j.stage} • {j.progressPct}% {j.paperclip.parentIssueIdentifier ? `• ${j.paperclip.parentIssueIdentifier}` : ""}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={cardStyle}>
          {!activeJob ? (
            <div style={{ fontSize: 13, opacity: 0.78 }}>Submit a video idea on the left to watch your Paperclip agents create, render, and publish it!</div>
          ) : (
            <div style={{ display: "grid", gap: 14 }}>
              <div>
                <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>
                  Stage: <strong>{activeJob.stage}</strong> ({activeJob.progressPct}%)
                  {activeJob.visualEngineUsed ? ` • Video: ${activeJob.visualEngineUsed}` : ""}
                </div>
                <h3 style={{ margin: 0, fontSize: 17 }}>{activeJob.script?.title || activeJob.request.idea}</h3>
                <div style={{ fontSize: 13, opacity: 0.82, marginTop: 4 }}>{activeJob.statusMessage}</div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 8 }}>
                {activeJob.paperclip.agentSteps.map((s) => (
                  <div key={s.agentName} style={{ border: "1px solid var(--border, #2a3446)", borderRadius: 8, padding: 8, fontSize: 11 }}>
                    <div style={{ fontWeight: 700 }}>{s.agentName}</div>
                    <div style={{ opacity: 0.8 }}>{s.stepName}</div>
                    <div style={{ marginTop: 4, color: s.status === "done" ? "#34d399" : "#fbbf24" }}>{s.status}</div>
                  </div>
                ))}
              </div>

              {activeJob.artifacts.finalVideoUrl && (
                <div>
                  <video
                    src={activeJob.artifacts.finalVideoUrl}
                    controls
                    style={{ width: "100%", maxHeight: 380, borderRadius: 10, background: "#000" }}
                  />
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                    {activeJob.artifacts.downloadUrl && (
                      <a href={activeJob.artifacts.downloadUrl} download style={{ ...btnPrimary, textDecoration: "none" }}>
                        ⬇ Download Full Video (.mp4)
                      </a>
                    )}
                    {!activeJob.youtube?.youtubeUrl && (
                      <>
                        <button type="button" style={btnApprove} disabled={busy} onClick={() => void onApprove(activeJob.id, false)}>
                          ✓ Approve &amp; Publish to YouTube
                        </button>
                        <button type="button" style={{ ...btnPrimary, background: "#334155", color: "#fff" }} disabled={busy} onClick={() => void onApprove(activeJob.id, true)}>
                          Dry-Run Publish
                        </button>
                        <button
                          type="button"
                          style={{ ...btnPrimary, background: "#7f1d1d", color: "#fecaca" }}
                          disabled={busy}
                          onClick={() => void rejectJob({ companyId: context.companyId, jobId: activeJob.id }).then(() => refresh())}
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {activeJob.youtube?.youtubeUrl && (
                <div style={{ padding: 12, borderRadius: 8, border: "1px solid #10b981", fontSize: 13 }}>
                  <strong>Published Live on YouTube:</strong>{" "}
                  <a href={activeJob.youtube.youtubeUrl} target="_blank" rel="noreferrer">
                    {activeJob.youtube.youtubeUrl}
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
