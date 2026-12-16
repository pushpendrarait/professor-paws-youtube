import type { CharacterId, Chapter, DiagramCallout, QAReport, RiddlePrompt } from "./episode.ts";

export type ChannelMode = "kids_stem" | "general";
export type VideoFormat = "long_form" | "short";
export type VideoEngineMode = "auto" | "google_veo" | "remotion_preview";

export type JobStage =
  | "queued"
  | "market_research"
  | "scripting"
  | "generating_veo"
  | "synthesizing_audio"
  | "assembling_video"
  | "qa_review"
  | "awaiting_approval"
  | "uploading_youtube"
  | "published"
  | "rejected"
  | "failed";

export interface StudioIdeaRequest {
  idea: string;
  channelMode: ChannelMode;
  format: VideoFormat;
  videoEngine: VideoEngineMode;
  targetDurationSec?: number;
  monetizationGoal?: string;
  targetAudience?: string;
  privacyStatus?: "public" | "unlisted" | "private";
  publishAtIso?: string;
  usePaperclipAgents?: boolean;
}

export interface StudioDialogueLine {
  speaker: CharacterId;
  text: string;
  emotion: "curious" | "excited" | "thoughtful" | "playful" | "surprised" | "encouraging";
  durationSec: number;
  sfxCue: "none" | "pop" | "whoosh" | "chime" | "tick" | "ding" | "sparkle";
}

export interface StudioScene {
  id: string;
  title: string;
  stage:
    | "cold_open"
    | "setup_clues"
    | "riddle_pause"
    | "experiment_reveal"
    | "cliffhanger"
    | "short_hook"
    | "short_clue"
    | "short_riddle"
    | "story_beat"
    | "cta_outro";
  durationSec: number;
  backdropTheme: "treehouse_lab" | "sky_observatory" | "cloud_kingdom" | "storm_mystery" | "riddle_stage";
  veoPrompt: string;
  veoClipPath?: string;
  veoModelUsed?: string;
  veoOperationName?: string;
  activeCharacters: CharacterId[];
  diagram?: DiagramCallout;
  riddle?: RiddlePrompt;
  lines: StudioDialogueLine[];
}

export interface StudioVideoScript {
  id: string;
  channelMode: ChannelMode;
  format: VideoFormat;
  seriesName: string;
  title: string;
  seoTitle: string;
  thumbnailHeadline: string;
  description: string;
  chapters: Chapter[];
  durationSec: number;
  selfDeclaredMadeForKids: boolean;
  containsSyntheticMedia: boolean;
  tags: string[];
  hookSummary: string;
  monetizationStrategy: string;
  scriptSource: "gemini_api" | "template_blueprint";
  scenes: StudioScene[];
}

export interface PaperclipAgentStep {
  agentName: string;
  agentId: string;
  role: string;
  stepName: string;
  issueId?: string;
  issueIdentifier?: string;
  status: "pending" | "in_progress" | "done" | "waiting_approval" | "failed" | "skipped";
  summary?: string;
  updatedAtIso: string;
}

export interface StudioJobArtifacts {
  jobDir: string;
  scriptPath?: string;
  thumbnailPath?: string;
  thumbnailUrl?: string;
  audioMasterPath?: string;
  captionsPath?: string;
  finalVideoPath?: string;
  finalVideoUrl?: string;
  downloadUrl?: string;
  videoSizeBytes?: number;
  veoClips: Array<{ sceneId: string; path: string; url: string; modelUsed?: string }>;
  qaReportPath?: string;
  qaReport?: QAReport;
}

export interface YouTubePublishRecord {
  approvedAtIso: string;
  approvedBy: string;
  privacyStatus: "public" | "unlisted" | "private";
  publishAtIso?: string;
  videoId?: string;
  youtubeUrl?: string;
  studioUrl?: string;
  playlistItemId?: string;
  thumbnailUploaded: boolean;
}

export interface StudioVideoJob {
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
  request: StudioIdeaRequest;
  stage: JobStage;
  progressPct: number;
  statusMessage: string;
  visualEngineUsed?: "google_veo" | "remotion_preview";
  ttsEngineUsed?: "elevenlabs_api" | "gemini_tts" | "windows_sapi" | "offline_synth_wav";
  marketResearch?: {
    ctrAngle: string;
    targetKeywords: string[];
    monetizationPlaybook: string;
    shortsFunnelIdea: string;
  };
  script?: StudioVideoScript;
  artifacts: StudioJobArtifacts;
  paperclip: {
    enabled: boolean;
    companyId: string;
    projectId: string;
    parentIssueId?: string;
    parentIssueIdentifier?: string;
    approvalId?: string;
    agentSteps: PaperclipAgentStep[];
  };
  youtube?: YouTubePublishRecord;
  error?: string;
  logs: Array<{ atIso: string; agent: string; message: string }>;
}
