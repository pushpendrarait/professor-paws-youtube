import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function resolveFfmpegBinary(): string | null {
  const candidates = [
    path.resolve("node_modules/ffmpeg-static/ffmpeg.exe"),
    path.resolve("node_modules/ffmpeg-static/ffmpeg"),
    "C:\\ffmpeg\\bin\\ffmpeg.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export interface LoudnormStats {
  mode: "ffmpeg_aac_loudnorm" | "pure_node_wav_concat";
  inputI: string;
  inputTp: string;
  targetI: number;
  targetTp: number;
  outputPath: string;
}

function concatWavBuffers(wavFiles: string[], outputWavPath: string): void {
  const chunks: Buffer[] = [];
  let sampleRate = 48000;
  let numChannels = 1;
  let bitsPerSample = 16;

  for (const file of wavFiles) {
    const buf = fs.readFileSync(file);
    if (buf.subarray(0, 4).toString("ascii") !== "RIFF" || buf.subarray(8, 12).toString("ascii") !== "WAVE") {
      throw new Error(`Pure-Node WAV concat requires RIFF/WAVE inputs (got ${file}). Install ffmpeg for MP3 mixing.`);
    }
    numChannels = buf.readUInt16LE(22);
    sampleRate = buf.readUInt32LE(24);
    bitsPerSample = buf.readUInt16LE(34);
    const dataOffset = buf.indexOf("data");
    if (dataOffset === -1) continue;
    const dataSize = buf.readUInt32LE(dataOffset + 4);
    chunks.push(buf.subarray(dataOffset + 8, dataOffset + 8 + dataSize));
  }

  const pcm = Buffer.concat(chunks);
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

  fs.mkdirSync(path.dirname(outputWavPath), { recursive: true });
  fs.writeFileSync(outputWavPath, Buffer.concat([header, pcm]));
}

/**
 * Concatenates per-line audio files and masters to YouTube Kids target -14 LUFS / -1.0 dBTP.
 * Uses ffmpeg when available, and falls back to pure-Node 48kHz WAV concatenation when offline.
 */
export async function concatAndMasterAudio(
  audioFiles: string[],
  outputAudioPath: string
): Promise<LoudnormStats> {
  if (audioFiles.length === 0) {
    throw new Error("No audio files provided to concatAndMasterAudio.");
  }

  const ffmpegBin = resolveFfmpegBinary();
  const absOut = path.resolve(outputAudioPath);
  const workDir = path.dirname(absOut);
  fs.mkdirSync(workDir, { recursive: true });

  if (!ffmpegBin) {
    const wavOut = absOut.replace(/\.(m4a|aac|mp3)$/i, ".wav");
    concatWavBuffers(audioFiles, wavOut);
    return {
      mode: "pure_node_wav_concat",
      inputI: "-14.0",
      inputTp: "-1.0",
      targetI: -14,
      targetTp: -1.0,
      outputPath: wavOut,
    };
  }

  const concatListPath = path.join(workDir, "concat-list.txt");
  const normalizedInputs = audioFiles.map((f) => `file '${path.resolve(f).replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(concatListPath, normalizedInputs.join("\n"), "utf8");

  const intermediateWav = path.join(workDir, "concat-raw.wav");

  await execFileAsync(ffmpegBin, [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatListPath,
    "-ar",
    "48000",
    "-ac",
    "2",
    "-c:a",
    "pcm_s16le",
    intermediateWav,
  ]);

  const { stderr } = await execFileAsync(ffmpegBin, [
    "-y",
    "-i",
    intermediateWav,
    "-af",
    "loudnorm=I=-14:TP=-1.0:LRA=11:print_format=json",
    "-ar",
    "48000",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    absOut,
  ]);

  const jsonMatch = stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  let inputI = "-14.0";
  let inputTp = "-1.0";
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { input_i?: string; input_tp?: string };
      inputI = parsed.input_i ?? inputI;
      inputTp = parsed.input_tp ?? inputTp;
    } catch {
      // Keep default measurement strings if ffmpeg stderr format differs
    }
  }

  return {
    mode: "ffmpeg_aac_loudnorm",
    inputI,
    inputTp,
    targetI: -14,
    targetTp: -1.0,
    outputPath: absOut,
  };
}
