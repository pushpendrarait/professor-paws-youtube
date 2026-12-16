import fs from "node:fs";
import path from "node:path";
import type { PaperclipAgentStep, StudioVideoJob } from "../schema/studio.ts";

export interface PaperclipAgentInfo {
  id: string;
  name: string;
  role: string;
  title: string;
  status: string;
  lastHeartbeatAt: string | null;
  capabilities?: string | null;
}

const SPECIALIST_ROLES: Array<{ name: string; stepName: string; role: string }> = [
  { name: "YouTubeMarketResearcher", stepName: "Market Research & Virality Hook", role: "researcher" },
  { name: "KidsContentProducer", stepName: "Script & Scene Breakdown", role: "pm" },
  { name: "ThumbnailVisualDesigner", stepName: "Veo Prompts & Thumbnail Design", role: "designer" },
  { name: "VideoPipelineEngineer", stepName: "Veo Generation, TTS & MP4 Assembly", role: "engineer" },
  { name: "KidsSafetyQAReviewer", stepName: "Compliance & Monetization QA", role: "qa" },
  { name: "YouTubeGrowthPublisher", stepName: "Approval Gate & YouTube Publish", role: "cmo" },
];

export class PaperclipBridge {
  readonly baseUrl: string;
  readonly companyId: string;
  readonly projectId: string;

  constructor(
    baseUrl = process.env.PAPERCLIP_API_URL?.trim() || "http://127.0.0.1:3100",
    companyId = process.env.PAPERCLIP_COMPANY_ID?.trim() || "dc667073-68c9-4301-9d66-4eb199f1abb1",
    projectId = process.env.PAPERCLIP_PROJECT_ID?.trim() || "0d6ef855-fbe0-495a-b69f-4e47aeab85c5"
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.companyId = companyId;
    this.projectId = projectId;
  }

  private async api<T = unknown>(route: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api${route}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) {
      throw new Error(`Paperclip API ${res.status} on ${route}: ${text}`);
    }
    return json as T;
  }

  async isHealthy(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/health`);
      return res.ok;
    } catch {
      return false;
    }
  }

  async listAgents(): Promise<PaperclipAgentInfo[]> {
    const all = await this.api<PaperclipAgentInfo[]>(`/companies/${this.companyId}/agents`);
    const names = new Set(["Antigravity Lead", ...SPECIALIST_ROLES.map((s) => s.name)]);
    return all.filter((a) => names.has(a.name));
  }

  async initializeJobHierarchy(job: StudioVideoJob): Promise<{
    parentIssueId: string;
    parentIssueIdentifier: string;
    steps: PaperclipAgentStep[];
  } | null> {
    const healthy = await this.isHealthy();
    if (!healthy) return null;

    const agents = await this.listAgents();
    const agentMap = new Map(agents.map((a) => [a.name, a]));
    const leadId = agentMap.get("Antigravity Lead")?.id ?? null;

    const parent = await this.api<{ id: string; identifier: string }>(`/companies/${this.companyId}/issues`, {
      method: "POST",
      body: JSON.stringify({
        projectId: this.projectId,
        assigneeAgentId: leadId,
        title: `[Video Studio] ${job.request.idea.slice(0, 90)}`,
        description: [
          `Autonomous Video Production Job: **${job.id}**`,
          `- **Mode:** ${job.request.channelMode === "kids_stem" ? "Kids 5-10 STEM (Professor Paws)" : "General / Custom YouTube Niche"}`,
          `- **Format:** ${job.request.format === "short" ? "YouTube Short (9:16)" : "Long-Form Video (16:9)"}`,
          `- **Video Engine:** ${job.request.videoEngine}`,
          `- **Monetization Goal:** ${job.request.monetizationGoal || "Maximize CTR, retention, and YPP watch hours/subs"}`,
        ].join("\n"),
        status: "in_progress",
        priority: "high",
      }),
    });

    const steps: PaperclipAgentStep[] = [];
    for (const spec of SPECIALIST_ROLES) {
      const agent = agentMap.get(spec.name);
      let issueId: string | undefined;
      let issueIdentifier: string | undefined;

      if (agent) {
        const child = await this.api<{ id: string; identifier: string }>(`/companies/${this.companyId}/issues`, {
          method: "POST",
          body: JSON.stringify({
            projectId: this.projectId,
            parentId: parent.id,
            assigneeAgentId: agent.id,
            title: `[${job.id}] ${spec.stepName}`,
            description: `Sub-task for video idea: "${job.request.idea}"`,
            status: "backlog",
            priority: "medium",
          }),
        });
        issueId = child.id;
        issueIdentifier = child.identifier;
      }

      steps.push({
        agentName: spec.name,
        agentId: agent?.id ?? "",
        role: spec.role,
        stepName: spec.stepName,
        issueId,
        issueIdentifier,
        status: "pending",
        updatedAtIso: new Date().toISOString(),
      });
    }

    return {
      parentIssueId: parent.id,
      parentIssueIdentifier: parent.identifier,
      steps,
    };
  }

  async updateAgentStep(
    job: StudioVideoJob,
    agentName: string,
    status: PaperclipAgentStep["status"],
    summary: string,
    wakeAgent = false
  ): Promise<void> {
    const step = job.paperclip.agentSteps.find((s) => s.agentName === agentName);
    if (!step) return;
    step.status = status;
    step.summary = summary;
    step.updatedAtIso = new Date().toISOString();

    if (!step.issueId) return;
    try {
      const issueStatus =
        status === "in_progress"
          ? wakeAgent
            ? "todo"
            : "in_progress"
          : status === "done"
          ? "done"
          : status === "waiting_approval"
          ? "in_review"
          : status === "failed"
          ? "blocked"
          : "backlog";

      await this.api(`/issues/${step.issueId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: issueStatus }),
      });
      await this.api(`/issues/${step.issueId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: summary }),
      });
    } catch {
      // Non-fatal if Paperclip server is momentarily restarting
    }
  }

  async postParentDocument(issueId: string, key: string, title: string, body: string): Promise<void> {
    try {
      await this.api(`/issues/${issueId}/documents/${key}`, {
        method: "PUT",
        body: JSON.stringify({ title, format: "markdown", body }),
      });
    } catch {
      // Non-fatal
    }
  }

  async markReadyForApproval(job: StudioVideoJob): Promise<void> {
    const parentId = job.paperclip.parentIssueId;
    if (!parentId) return;
    try {
      await this.api(`/issues/${parentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "in_review" }),
      });
      await this.api(`/issues/${parentId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: [
            `Video assembled and QA verified for **"${job.script?.title ?? job.request.idea}"**.`,
            `- **Download Video (.mp4):** ${job.artifacts.downloadUrl}`,
            `- **Preview Thumbnail:** ${job.artifacts.thumbnailUrl ?? "N/A"}`,
            `- **Visual Engine:** ${job.visualEngineUsed}`,
            `- **Audio Engine:** ${job.ttsEngineUsed}`,
            `Waiting for your **Approve & Publish** decision in the Studio UI before uploading to YouTube.`,
          ].join("\n"),
        }),
      });
    } catch {
      // Non-fatal
    }
  }

  async markPublished(job: StudioVideoJob): Promise<void> {
    const parentId = job.paperclip.parentIssueId;
    if (!parentId) return;
    try {
      await this.updateAgentStep(
        job,
        "YouTubeGrowthPublisher",
        "done",
        `Approved by ${job.youtube?.approvedBy} and published to YouTube: ${job.youtube?.youtubeUrl}`
      );
      await this.api(`/issues/${parentId}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "done" }),
      });
      await this.api(`/issues/${parentId}/comments`, {
        method: "POST",
        body: JSON.stringify({
          body: `Published to YouTube! Video URL: ${job.youtube?.youtubeUrl} (Studio: ${job.youtube?.studioUrl})`,
        }),
      });
    } catch {
      // Non-fatal
    }
  }

  async attachThumbnailIfPossible(issueId: string, filePath: string): Promise<void> {
    if (!fs.existsSync(filePath)) return;
    try {
      const form = new FormData();
      const buf = fs.readFileSync(filePath);
      form.append("file", new Blob([buf], { type: "image/png" }), path.basename(filePath));
      await fetch(`${this.baseUrl}/api/companies/${this.companyId}/issues/${issueId}/attachments`, {
        method: "POST",
        body: form,
      });
    } catch {
      // Non-fatal
    }
  }
}
