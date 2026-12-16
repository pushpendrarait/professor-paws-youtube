import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { CHARACTER_BIBLE } from "../config/character-bible.ts";
import type { CharacterId, DialogueLine, Scene } from "../schema/episode.ts";
import type { StudioDialogueLine, StudioScene } from "../schema/studio.ts";
import { synthesizeDialogueLine as synthesizeElevenLabsLine } from "./elevenlabs.ts";

const execFileAsync = promisify(execFile);
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export type TtsEngine = "elevenlabs_api" | "gemini_tts" | "windows_sapi" | "offline_synth_wav";

export interface UnifiedVoiceResult {
  lineIndex: number;
  speaker: CharacterId;
  filePath: string;
  mode: TtsEngine;
  charactersUsed: number;
  estimatedCostUsd: number;
}

const GEMINI_VOICE_MAP: Record<CharacterId, string> = {
  paws: "Puck",
  pip: "Leda",
  gizmo: "Fenrir",
  narrator: "Kore",
};

function buildWavFromPcm16(pcm: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  header.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesizeWithGeminiTts(
  line: DialogueLine | StudioDialogueLine,
  lineIndex: number,
  outDir: string,
  apiKey: string
): Promise<UnifiedVoiceResult> {
  const voiceName = GEMINI_VOICE_MAP[line.speaker] || "Kore";
  const styledPrompt = `Say in a ${line.emotion} tone: ${line.text}`;

  const res = await fetch(`${GEMINI_API_BASE}/models/gemini-2.5-flash-preview-tts:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: styledPrompt }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini TTS failed (${res.status}): ${await res.text()}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };
  const inline = json.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) {
    throw new Error("Gemini TTS returned no inline audio data.");
  }

  const rawBuf = Buffer.from(inline.data, "base64");
  const mime = inline.mimeType || "audio/L16;codec=pcm;rate=24000";
  const rateMatch = mime.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;

  const isAlreadyWav = rawBuf.subarray(0, 4).toString("ascii") === "RIFF";
  const wavBuf = isAlreadyWav ? rawBuf : buildWavFromPcm16(rawBuf, sampleRate, 1, 16);

  const wavPath = path.join(outDir, `line-${String(lineIndex).padStart(3, "0")}-${line.speaker}.wav`);
  fs.mkdirSync(path.dirname(wavPath), { recursive: true });
  fs.writeFileSync(wavPath, wavBuf);

  return {
    lineIndex,
    speaker: line.speaker,
    filePath: wavPath,
    mode: "gemini_tts",
    charactersUsed: line.text.length,
    estimatedCostUsd: 0,
  };
}

async function synthesizeWithWindowsSapi(
  line: DialogueLine | StudioDialogueLine,
  lineIndex: number,
  outDir: string
): Promise<UnifiedVoiceResult> {
  if (process.platform !== "win32") {
    throw new Error("Windows SAPI TTS is only available on Windows.");
  }

  const wavPath = path.join(outDir, `line-${String(lineIndex).padStart(3, "0")}-${line.speaker}.wav`);
  fs.mkdirSync(path.dirname(wavPath), { recursive: true });

  const voiceChoice = line.speaker === "pip" || line.speaker === "narrator" ? "Microsoft Zira Desktop" : "Microsoft David Desktop";
  const rate = line.speaker === "pip" ? 1 : 0;

  // Pass text via env var to eliminate shell injection
  const psScript = [
    "Add-Type -AssemblyName System.Speech;",
    "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;",
    "try { $synth.SelectVoice($env:TTS_VOICE) } catch {};",
    "$synth.Rate = [int]$env:TTS_RATE;",
    "$synth.SetOutputToWaveFile($env:TTS_OUT);",
    "$synth.Speak($env:TTS_TEXT);",
    "$synth.Dispose();",
  ].join(" ");

  await execFileAsync("powershell", ["-NoProfile", "-Command", psScript], {
    env: {
      ...process.env,
      TTS_VOICE: voiceChoice,
      TTS_RATE: String(rate),
      TTS_OUT: wavPath,
      TTS_TEXT: line.text,
    },
    timeout: 30_000,
  });

  if (!fs.existsSync(wavPath) || fs.statSync(wavPath).size < 44) {
    throw new Error("Windows SAPI did not produce a valid WAV file.");
  }

  return {
    lineIndex,
    speaker: line.speaker,
    filePath: wavPath,
    mode: "windows_sapi",
    charactersUsed: line.text.length,
    estimatedCostUsd: 0,
  };
}

export async function synthesizeStudioAudio(
  scenes: Array<Pick<Scene | StudioScene, "lines">>,
  outDir: string,
  options: { allowWindowsSapi?: boolean } = {}
): Promise<{ results: UnifiedVoiceResult[]; engineUsed: TtsEngine; totalChars: number }> {
  const elevenKey = process.env.ELEVENLABS_API_KEY?.trim();
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const allowSapi = options.allowWindowsSapi ?? true;

  const results: UnifiedVoiceResult[] = [];
  let idx = 0;

  for (const scene of scenes) {
    for (const line of scene.lines) {
      const currentIdx = idx++;
      let voiceRes: UnifiedVoiceResult | null = null;

      if (elevenKey) {
        voiceRes = await synthesizeElevenLabsLine(line, currentIdx, outDir);
      } else if (geminiKey) {
        try {
          voiceRes = await synthesizeWithGeminiTts(line, currentIdx, outDir, geminiKey);
        } catch {
          // Fall through cleanly to local spoken voiceover if Gemini TTS preview is unavailable on key tier
        }
      }

      if (!voiceRes && allowSapi && process.platform === "win32") {
        try {
          voiceRes = await synthesizeWithWindowsSapi(line, currentIdx, outDir);
        } catch {
          // Fall through to deterministic tone WAV
        }
      }

      if (!voiceRes) {
        // Offline deterministic WAV fallback
        const savedKey = process.env.ELEVENLABS_API_KEY;
        delete process.env.ELEVENLABS_API_KEY;
        try {
          voiceRes = await synthesizeElevenLabsLine(line, currentIdx, outDir);
        } finally {
          if (savedKey) process.env.ELEVENLABS_API_KEY = savedKey;
        }
      }

      results.push(voiceRes);
    }
  }

  const engineUsed: TtsEngine = results[0]?.mode ?? "offline_synth_wav";
  const totalChars = results.reduce((sum, r) => sum + r.charactersUsed, 0);
  void CHARACTER_BIBLE;
  return { results, engineUsed, totalChars };
}
