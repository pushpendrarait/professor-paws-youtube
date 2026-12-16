import { definePlugin, runWorker } from "@paperclipai/plugin-sdk";

const DEFAULT_STUDIO_URL = "http://127.0.0.1:3200";

async function resolveStudioUrl(ctx: { config: { get(companyId?: string): Promise<Record<string, unknown>> } }, companyId?: string) {
  try {
    const cfg = await ctx.config.get(companyId);
    const val = typeof cfg?.studioApiUrl === "string" ? cfg.studioApiUrl.trim() : "";
    return val || DEFAULT_STUDIO_URL;
  } catch {
    return DEFAULT_STUDIO_URL;
  }
}

async function callStudio(studioUrl: string, route: string, init?: RequestInit) {
  const res = await fetch(`${studioUrl.replace(/\/+$/, "")}${route}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(json?.error || `Studio API HTTP ${res.status}`);
  }
  return json;
}

const plugin = definePlugin({
  async setup(ctx) {
    ctx.data.register("studio-dashboard", async (params) => {
      const companyId = typeof params?.companyId === "string" ? params.companyId : undefined;
      const studioUrl = await resolveStudioUrl(ctx, companyId);
      try {
        const payload = await callStudio(studioUrl, "/api/dashboard");
        return { online: true, studioUrl, ...payload };
      } catch (err) {
        return {
          online: false,
          studioUrl,
          error: err instanceof Error ? err.message : String(err),
          jobs: [],
          agents: [],
        };
      }
    });

    ctx.actions.register("submit-idea", async (params) => {
      const companyId = typeof params?.companyId === "string" ? params.companyId : undefined;
      const studioUrl = await resolveStudioUrl(ctx, companyId);
      return callStudio(studioUrl, "/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          idea: params?.idea,
          channelMode: params?.channelMode || "kids_stem",
          format: params?.format || "long_form",
          videoEngine: params?.videoEngine || "auto",
          monetizationGoal: params?.monetizationGoal,
          usePaperclipAgents: true,
        }),
      });
    });

    ctx.actions.register("approve-publish", async (params) => {
      const companyId = typeof params?.companyId === "string" ? params.companyId : undefined;
      const studioUrl = await resolveStudioUrl(ctx, companyId);
      const jobId = String(params?.jobId || "");
      return callStudio(studioUrl, `/api/jobs/${encodeURIComponent(jobId)}/approve`, {
        method: "POST",
        body: JSON.stringify({
          approvedBy: "Paperclip Board",
          privacyStatus: params?.privacyStatus || "public",
          dryRun: Boolean(params?.dryRun),
        }),
      });
    });

    ctx.actions.register("reject-job", async (params) => {
      const companyId = typeof params?.companyId === "string" ? params.companyId : undefined;
      const studioUrl = await resolveStudioUrl(ctx, companyId);
      const jobId = String(params?.jobId || "");
      return callStudio(studioUrl, `/api/jobs/${encodeURIComponent(jobId)}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason: "Rejected from Paperclip UI" }),
      });
    });

    ctx.tools.register(
      "studio_submit_video_idea",
      {
        displayName: "Submit YouTube Video Idea",
        description: "Start a new YouTube video job in the autonomous Paperclip YouTube Studio.",
        parametersSchema: {
          type: "object",
          properties: {
            idea: { type: "string", description: "Video idea or topic prompt" },
            channelMode: { type: "string", enum: ["kids_stem", "general"] },
            format: { type: "string", enum: ["long_form", "short"] },
            videoEngine: { type: "string", enum: ["auto", "google_veo", "remotion_preview"] },
          },
          required: ["idea"],
        },
      },
      async (args, runCtx) => {
        const studioUrl = await resolveStudioUrl(ctx, runCtx.companyId);
        const created = await callStudio(studioUrl, "/api/jobs", {
          method: "POST",
          body: JSON.stringify(args),
        });
        return {
          content: `Started video job ${created.id} in YouTube Studio (${studioUrl}).`,
          data: created,
        };
      }
    );

    ctx.tools.register(
      "studio_list_jobs",
      {
        displayName: "List Studio Video Jobs",
        description: "List current autonomous video production jobs and download URLs.",
        parametersSchema: {
          type: "object",
          properties: {},
        },
      },
      async (_args, runCtx) => {
        const studioUrl = await resolveStudioUrl(ctx, runCtx.companyId);
        const jobs = await callStudio(studioUrl, "/api/jobs");
        return {
          content: `Found ${Array.isArray(jobs) ? jobs.length : 0} YouTube Studio jobs.`,
          data: jobs,
        };
      }
    );
  },

  async onHealth() {
    return { status: "ok", message: "Autonomous YouTube Studio plugin ready" };
  },
});

export default plugin;
runWorker(plugin, import.meta.url);
