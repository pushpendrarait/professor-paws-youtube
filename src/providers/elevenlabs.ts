import fs from "node:fs";
import path from "node:path";
import { CHARACTER_BIBLE } from "../config/character-bible.ts";
import type { CharacterId, DialogueLine, Scene } from "../schema/episode.ts";

export interface VoiceSynthesisResult {
  lineIndex: number;
  speaker: CharacterId;
  filePath: string;
  mode: "elevenlabs_api" | "offline_synth_wav";
  charactersUsed: number;
  estimatedCostUsd: number;
}

const ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1";

function resolveVoiceId(speaker: CharacterId): string {
  const envMap: Record<CharacterId, string | undefined> = {
    paws: process.env.ELEVENLABS_VOICE_PAWS,
    pip: process.env.ELEVENLABS_VOICE_PIP,
    gizmo: process.env.ELEVENLABS_VOICE_GIZMO,
    narrator: process.env.ELEVENLABS_VOICE_NARRATOR,
  };
  const profile = CHARACTER_BIBLE.characters.find((c) => c.id === speaker);
  return envMap[speaker]?.trim() || profile?.voiceProfile.defaultVoiceId || "21m00Tcm4TlvDq8ikWAM";
}

function writeOfflineToneWav(filePath: string, durationSec: number, speaker: CharacterId): void {
  const sampleRate = 48000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = Math.max(1, Math.floor(sampleRate * durationSec));
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  const freqMap: Record<CharacterId, number> = {
    paws: 261.63,
    pip: 392.0,
    gizmo: 523.25,
    narrator: 220.0,
  };
  const freq = freqMap[speaker];

  // Gentle warm chime envelope at start + very low-level cadence pulse for offline verification
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const introEnv = Math.exp(-t * 4.5);
    const pulse = Math.sin(2 * Math.PI * 3 * t) * 0.5 + 0.5;
    const sampleVal =
      (Math.sin(2 * Math.PI * freq * t) * 0.14 * introEnv +
        Math.sin(2 * Math.PI * (freq * 1.5) * t) * 0.04 * pulse * 0.25) *
      32767;
    buffer.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sampleVal))), 44 + i * 2);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

export async function synthesizeDialogueLine(
  line: DialogueLine,
  lineIndex: number,
  outDir: string
): Promise<VoiceSynthesisResult> {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  const profile = CHARACTER_BIBLE.characters.find((c) => c.id === line.speaker);
  const chars = line.text.length;

  if (!apiKey) {
    const wavPath = path.join(outDir, `line-${String(lineIndex).padStart(3, "0")}-${line.speaker}.wav`);
    writeOfflineToneWav(wavPath, line.durationSec, line.speaker);
    return {
      lineIndex,
      speaker: line.speaker,
      filePath: wavPath,
      mode: "offline_synth_wav",
      charactersUsed: chars,
      estimatedCostUsd: 0,
    };
  }

  const voiceId = resolveVoiceId(line.speaker);
  const modelId = profile?.voiceProfile.elevenLabsModel ?? "eleven_multilingual_v2";
  const mp3Path = path.join(outDir, `line-${String(lineIndex).padStart(3, "0")}-${line.speaker}.mp3`);

  const response = await fetch(`${ELEVENLABS_BASE_URL}/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: line.text,
      model_id: modelId,
      voice_settings: {
        stability: profile?.voiceProfile.stability ?? 0.5,
        similarity_boost: profile?.voiceProfile.similarityBoost ?? 0.75,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`ElevenLabs TTS failed (${response.status}): ${errText}`);
  }

  const arrayBuf = await response.arrayBuffer();
  fs.mkdirSync(path.dirname(mp3Path), { recursive: true });
  fs.writeFileSync(mp3Path, Buffer.from(arrayBuf));

  const ratePer1k = modelId.includes("turbo") ? 0.04 : 0.08;
  return {
    lineIndex,
    speaker: line.speaker,
    filePath: mp3Path,
    mode: "elevenlabs_api",
    charactersUsed: chars,
    estimatedCostUsd: Number(((chars / 1000) * ratePer1k).toFixed(4)),
  };
}

export async function synthesizeScenesAudio(
  scenes: Scene[],
  outDir: string
): Promise<{ results: VoiceSynthesisResult[]; totalChars: number; totalEstimatedCostUsd: number }> {
  const results: VoiceSynthesisResult[] = [];
  let idx = 0;

  for (const scene of scenes) {
    for (const line of scene.lines) {
      const res = await synthesizeDialogueLine(line, idx++, outDir);
      results.push(res);
    }
  }

  const totalChars = results.reduce((sum, r) => sum + r.charactersUsed, 0);
  const totalEstimatedCostUsd = Number(results.reduce((sum, r) => sum + r.estimatedCostUsd, 0).toFixed(4));
  return { results, totalChars, totalEstimatedCostUsd };
}
