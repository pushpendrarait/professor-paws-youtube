import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "pushp.youtube-studio",
  apiVersion: 1,
  version: "1.0.0",
  displayName: "Autonomous YouTube Studio",
  description:
    "Submit video ideas inside Paperclip, orchestrate your 6 YouTube agents + Google Veo video generation, preview & download MP4s, and approve publishing.",
  author: "pushpendrarait",
  categories: ["automation", "ui"],
  capabilities: [
    "companies.read",
    "projects.read",
    "issues.read",
    "agents.read",
    "http.outbound",
    "agent.tools.register",
    "ui.page.register",
    "ui.sidebar.register",
    "ui.dashboardWidget.register",
  ],
  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui",
  },
  instanceConfigSchema: {
    type: "object",
    properties: {
      studioApiUrl: {
        type: "string",
        title: "Studio Server URL",
        description: "Local Paperclip YouTube Studio server base URL",
        default: "http://127.0.0.1:3200",
      },
    },
  },
  tools: [
    {
      name: "studio_submit_video_idea",
      displayName: "Submit YouTube Video Idea",
      description: "Starts an autonomous Paperclip + Google Veo video production job in the YouTube Studio.",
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
    {
      name: "studio_list_jobs",
      displayName: "List Studio Video Jobs",
      description: "Lists recent YouTube Studio production jobs, download URLs, and approval states.",
      parametersSchema: {
        type: "object",
        properties: {},
      },
    },
  ],
  ui: {
    slots: [
      {
        type: "sidebar",
        id: "youtube-studio-sidebar",
        displayName: "YouTube Studio",
        exportName: "YouTubeStudioSidebar",
        order: 5,
      },
      {
        type: "page",
        id: "youtube-studio-page",
        displayName: "YouTube Studio",
        exportName: "YouTubeStudioPage",
        routePath: "youtube-studio",
        order: 5,
      },
      {
        type: "dashboardWidget",
        id: "youtube-studio-widget",
        displayName: "YouTube Video Factory",
        exportName: "YouTubeStudioWidget",
        order: 5,
      },
    ],
  },
};

export default manifest;
