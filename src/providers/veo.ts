import fs from "node:fs";
import path from "node:path";
import type { StudioScene, VideoFormat } from "../schema/studio.ts";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export const DEFAULT_VEO_MODELS = [
  "veo-3.1-fast-generate-preview",
  "veo-3.1-generate-preview",
  "veo-3.0-generate-001",
  "veo-2.0-generate-001",
];

export interface VeoClipResult {
  sceneId: string;
  clipPath: string;
  modelUsed: string;
  operationName: string;
  durationSec: number;
}

export interface VeoProbeResult {
  ok: boolean;
  availableModels: string[];
  recommendedModel: string | null;
  error?: string;
}

export async function probeAvailableVeoModels(apiKey: string): Promise<VeoProbeResult> {
  try {
    const res = await fetch(`${GEMINI_API_BASE}/models?pageSize=200`, {
      headers: { "x-goog-api-key": apiKey },
    });
    if (!res.ok) {
      return {
        ok: false,
        availableModels: [],
        recommendedModel: null,
        error: `Gemini API models list failed (${res.status}): ${await res.text()}`,
      };
    }
    const json = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const veoModels = (json.models ?? [])
      .map((m) => (m.name || "").replace(/^models\//, ""))
      .filter((name) => name.toLowerCase().includes("veo"));

    const preferred =
      DEFAULT_VEO_MODELS.find((m) => veoModels.includes(m)) ??
      veoModels[0] ??
      null;

    return {
      ok: veoModels.length > 0,
      availableModels: veoModels,
      recommendedModel: preferred,
      error: veoModels.length === 0 ? "No Veo models returned for this GEMINI_API_KEY." : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      availableModels: [],
      recommendedModel: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function extractVideoUriOrBytes(opPayload: Record<string, unknown>): {
  uri?: string;
  bytesBase64?: string;
  mimeType?: string;
} {
  const response = (opPayload.response ?? {}) as Record<string, unknown>;

  // Format A: generateVideoResponse.generatedSamples[0].video.uri
  const genVideoResp = response.generateVideoResponse as
    | { generatedSamples?: Array<{ video?: { uri?: string; bytesBase64Encoded?: string; mimeType?: string } }> }
    | undefined;
  const sampleA = genVideoResp?.generatedSamples?.[0]?.video;
  if (sampleA?.uri || sampleA?.bytesBase64Encoded) {
    return { uri: sampleA.uri, bytesBase64: sampleA.bytesBase64Encoded, mimeType: sampleA.mimeType };
  }

  // Format B: generatedVideos[0].video.uri
  const genVideos = response.generatedVideos as
    | Array<{ video?: { uri?: string; bytesBase64Encoded?: string; mimeType?: string } }>
    | undefined;
  const sampleB = genVideos?.[0]?.video;
  if (sampleB?.uri || sampleB?.bytesBase64Encoded) {
    return { uri: sampleB.uri, bytesBase64: sampleB.bytesBase64Encoded, mimeType: sampleB.mimeType };
  }

  // Format C: predictions[0].bytesBase64Encoded or gcsUri
  const predictions = response.predictions as
    | Array<{ bytesBase64Encoded?: string; gcsUri?: string; videoUri?: string; mimeType?: string }>
    | undefined;
  const pred = predictions?.[0];
  if (pred?.bytesBase64Encoded || pred?.videoUri || pred?.gcsUri) {
    return {
      uri: pred.videoUri || pred.gcsUri,
      bytesBase64: pred.bytesBase64Encoded,
      mimeType: pred.mimeType,
    };
  }

  return {};
}

async function startVeoOperation(
  apiKey: string,
  model: string,
  prompt: string,
  format: VideoFormat,
  durationSec: number
): Promise<string> {
  const aspectRatio = format === "short" ? "9:16" : "16:9";
  const clampedDuration = Math.max(5, Math.min(8, Math.round(durationSec)));

  const payloads = [
    {
      instances: [{ prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio,
        durationSeconds: clampedDuration,
        resolution: "720p",
      },
    },
    {
      instances: [{ prompt }],
      parameters: {
        sampleCount: 1,
        aspectRatio,
      },
    },
  ];

  let lastErr = "";
  for (const body of payloads) {
    const res = await fetch(`${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:predictLongRunning`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      const json = (await res.json()) as { name?: string };
      if (!json.name) {
        throw new Error(`Veo predictLongRunning returned no operation name for ${model}`);
      }
      return json.name;
    }

    lastErr = `Veo (${model}) HTTP ${res.status}: ${await res.text()}`;
    if (res.status !== 400) {
      break;
    }
  }

  throw new Error(lastErr);
}

async function pollAndDownloadVeoClip(
  apiKey: string,
  operationName: string,
  outPath: string,
  onPoll?: (elapsedSec: number) => void
): Promise<void> {
  const startedAt = Date.now();
  const maxWaitMs = 8 * 60_000;

  while (Date.now() - startedAt < maxWaitMs) {
    const cleanOp = operationName.replace(/^\/+/, "");
    const opUrl = cleanOp.startsWith("http") ? cleanOp : `${GEMINI_API_BASE}/${cleanOp}`;

    const opRes = await fetch(opUrl, {
      headers: { "x-goog-api-key": apiKey },
    });
    if (!opRes.ok) {
      throw new Error(`Veo operation poll failed (${opRes.status}): ${await opRes.text()}`);
    }

    const opJson = (await opRes.json()) as Record<string, unknown>;
    if (opJson.error) {
      throw new Error(`Veo generation failed: ${JSON.stringify(opJson.error)}`);
    }

    if (opJson.done === true) {
      const media = extractVideoUriOrBytes(opJson);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });

      if (media.bytesBase64) {
        fs.writeFileSync(outPath, Buffer.from(media.bytesBase64, "base64"));
        return;
      }

      if (media.uri) {
        const downloadRes = await fetch(media.uri, {
          headers: { "x-goog-api-key": apiKey },
          redirect: "follow",
        });
        if (!downloadRes.ok) {
          throw new Error(`Failed downloading Veo output clip (${downloadRes.status}): ${await downloadRes.text()}`);
        }
        const buf = Buffer.from(await downloadRes.arrayBuffer());
        fs.writeFileSync(outPath, buf);
        return;
      }

      throw new Error(`Veo operation completed with no video payload: ${JSON.stringify(opJson)}`);
    }

    onPoll?.(Math.round((Date.now() - startedAt) / 1000));
    await new Promise((resolve) => setTimeout(resolve, 6000));
  }

  throw new Error(`Veo operation timed out after ${maxWaitMs / 1000}s: ${operationName}`);
}

export async function generateVeoClipsForScenes(
  scenes: StudioScene[],
  format: VideoFormat,
  clipsDir: string,
  options: {
    preferredModel?: string;
    onProgress?: (msg: string) => void;
  } = {}
): Promise<VeoClipResult[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY in .env / Studio settings. Add your Gemini API key to generate videos with Google Veo.");
  }

  const probe = await probeAvailableVeoModels(apiKey);
  const candidateModels = Array.from(
    new Set(
      [
        options.preferredModel?.trim(),
        process.env.VEO_MODEL?.trim(),
        probe.recommendedModel,
        ...DEFAULT_VEO_MODELS,
      ].filter((m): m is string => Boolean(m))
    )
  );

  let activeModel = candidateModels[0];
  const results: VeoClipResult[] = [];
  fs.mkdirSync(clipsDir, { recursive: true });

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const clipPath = path.join(clipsDir, `scene-${String(i + 1).padStart(3, "0")}.mp4`);
    options.onProgress?.(`Submitting scene ${i + 1}/${scenes.length} ("${scene.title}") to Google Veo (${activeModel})...`);

    let operationName: string | null = null;
    let lastError: Error | null = null;

    for (const modelCandidate of [activeModel, ...candidateModels.filter((m) => m !== activeModel)]) {
      try {
        operationName = await startVeoOperation(apiKey, modelCandidate, scene.veoPrompt, format, scene.durationSec);
        activeModel = modelCandidate;
        break;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        const msg = lastError.message;
        // Stop immediately on auth or billing failures; retry other model tags only on 404/unsupported
        if (!msg.includes("404") && !msg.includes("not found") && !msg.includes("not supported")) {
          throw lastError;
        }
      }
    }

    if (!operationName) {
      throw lastError ?? new Error("Failed to start Google Veo operation.");
    }

    options.onProgress?.(`Rendering Veo clip ${i + 1}/${scenes.length} (op: ${operationName})...`);
    await pollAndDownloadVeoClip(apiKey, operationName, clipPath, (elapsedSec) => {
      options.onProgress?.(`Veo rendering scene ${i + 1}/${scenes.length} (${elapsedSec}s elapsed)...`);
    });

    scene.veoClipPath = clipPath;
    scene.veoModelUsed = activeModel;
    scene.veoOperationName = operationName;

    results.push({
      sceneId: scene.id,
      clipPath,
      modelUsed: activeModel,
      operationName,
      durationSec: scene.durationSec,
    });
  }

  return results;
}
