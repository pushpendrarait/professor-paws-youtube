import fs from "node:fs";
import path from "node:path";

export function loadDotEnv(envPath = ".env"): void {
  const abs = path.resolve(envPath);
  if (!fs.existsSync(abs)) {
    return;
  }
  const raw = fs.readFileSync(abs, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export function saveEnvUpdates(updates: Record<string, string | undefined>, envPath = ".env"): void {
  const abs = path.resolve(envPath);
  const existingRaw = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8") : "";
  const lines = existingRaw ? existingRaw.split(/\r?\n/) : [];
  const nextKeys = new Map<string, string>();

  for (const [k, v] of Object.entries(updates)) {
    const trimmedKey = k.trim();
    if (!trimmedKey) continue;
    if (v === undefined) continue;
    const trimmedVal = v.trim();
    nextKeys.set(trimmedKey, trimmedVal);
    if (trimmedVal) {
      process.env[trimmedKey] = trimmedVal;
    } else {
      delete process.env[trimmedKey];
    }
  }

  const seen = new Set<string>();
  const updatedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return line;
    const eq = trimmed.indexOf("=");
    if (eq === -1) return line;
    const key = trimmed.slice(0, eq).trim();
    if (nextKeys.has(key)) {
      seen.add(key);
      return `${key}=${nextKeys.get(key) ?? ""}`;
    }
    return line;
  });

  for (const [k, v] of nextKeys.entries()) {
    if (!seen.has(k)) {
      updatedLines.push(`${k}=${v}`);
    }
  }

  const finalBody = updatedLines.filter((l, idx) => idx < updatedLines.length - 1 || l !== "").join("\n") + "\n";
  fs.writeFileSync(abs, finalBody, "utf8");
}

export interface CredentialStatus {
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

export function getCredentialStatus(): CredentialStatus {
  const secretPath = path.resolve(process.env.YOUTUBE_CLIENT_SECRET_PATH?.trim() || "./client_secret.json");
  const hasSecretFile = fs.existsSync(secretPath);
  const hasClientIdAndSecret = Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());

  return {
    geminiApiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    veoModel: process.env.VEO_MODEL?.trim() || "veo-3.1-fast-generate-preview",
    elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    youtubeOAuthClientConfigured: hasSecretFile || hasClientIdAndSecret,
    youtubeRefreshTokenConfigured: Boolean(process.env.YOUTUBE_REFRESH_TOKEN?.trim()),
    youtubeChannelHandle: process.env.YOUTUBE_CHANNEL_HANDLE?.trim() || null,
    paperclipApiUrl: process.env.PAPERCLIP_API_URL?.trim() || "http://127.0.0.1:3100",
    paperclipCompanyId: process.env.PAPERCLIP_COMPANY_ID?.trim() || "dc667073-68c9-4301-9d66-4eb199f1abb1",
    paperclipProjectId: process.env.PAPERCLIP_PROJECT_ID?.trim() || "0d6ef855-fbe0-495a-b69f-4e47aeab85c5",
  };
}
