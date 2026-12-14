import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { EpisodeScript } from "../schema/episode.ts";

const execFileAsync = promisify(execFile);

function findHeadlessBrowser(): string | null {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildThumbnailHtml(episode: EpisodeScript): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1280px;
    height: 720px;
    overflow: hidden;
    position: relative;
    font-family: "Fredoka", "Nunito", "Segoe UI", system-ui, sans-serif;
    background: radial-gradient(circle at 68% 36%, #BAE6FD 0%, #0284C7 55%, #0F172A 100%);
  }
  .pill {
    position: absolute;
    top: 42px;
    left: 48px;
    background: #FF5252;
    color: #FFFFFF;
    border: 6px solid #0F172A;
    border-radius: 20px;
    padding: 10px 26px;
    font-size: 32px;
    font-weight: 900;
    transform: rotate(-2deg);
    box-shadow: 0 10px 0 #0F172A;
  }
  .headline {
    position: absolute;
    top: 136px;
    left: 48px;
    width: 640px;
    font-size: 92px;
    font-weight: 900;
    line-height: 1.02;
    color: #FFC107;
    -webkit-text-stroke: 5px #0F172A;
    text-shadow: 0 10px 0 #0F172A;
  }
  .badge {
    position: absolute;
    bottom: 42px;
    left: 48px;
    background: #FFFFFF;
    color: #0F172A;
    border: 5px solid #0F172A;
    border-radius: 18px;
    padding: 10px 24px;
    font-size: 28px;
    font-weight: 900;
  }
</style>
</head>
<body>
  <svg width="1280" height="720" viewBox="0 0 1280 720" style="position:absolute;inset:0;opacity:0.2">
    ${Array.from({ length: 12 })
      .map((_, i) => `<polygon points="840,260 1280,0 1280,140" fill="#FDE047" transform="rotate(${i * 30} 840 260)" />`)
      .join("")}
  </svg>

  <svg width="640" height="440" viewBox="0 0 640 440" style="position:absolute;right:20px;top:30px">
    <circle cx="220" cy="230" r="105" fill="#0F172A" />
    <circle cx="340" cy="175" r="130" fill="#0F172A" />
    <circle cx="460" cy="235" r="102" fill="#0F172A" />
    <rect x="200" y="210" width="275" height="135" fill="#0F172A" />
    <circle cx="220" cy="230" r="95" fill="#FFFFFF" />
    <circle cx="340" cy="175" r="120" fill="#FFFFFF" />
    <circle cx="460" cy="235" r="92" fill="#FFFFFF" />
    <rect x="205" y="212" width="265" height="123" fill="#FFFFFF" />
    <text x="342" y="265" text-anchor="middle" font-size="175" font-weight="900" fill="#F57C00" stroke="#0F172A" stroke-width="8">?</text>
  </svg>

  <div class="pill">500 TONS = 100 ELEPHANTS?!</div>
  <div class="headline">${escapeHtml(episode.thumbnailHeadline)}</div>
  <div class="badge">PROFESSOR PAWS • EP ${episode.episodeNumber}</div>

  <!-- Professor Paws SVG -->
  <svg width="330" height="350" viewBox="0 0 260 280" style="position:absolute;left:505px;top:365px;filter:drop-shadow(0 14px 20px rgba(15,23,42,0.4))">
    <polygon points="58,95 45,35 102,68" fill="#F57C00" stroke="#0F172A" stroke-width="5" stroke-linejoin="round" />
    <polygon points="202,95 215,35 158,68" fill="#F57C00" stroke="#0F172A" stroke-width="5" stroke-linejoin="round" />
    <polygon points="62,86 54,50 92,70" fill="#FFE0B2" />
    <polygon points="198,86 206,50 168,70" fill="#FFE0B2" />
    <path d="M 65 182 Q 130 162 195 182 L 208 265 L 52 265 Z" fill="#1E3A8A" stroke="#0F172A" stroke-width="5" stroke-linejoin="round" />
    <circle cx="130" cy="212" r="7" fill="#FFC107" stroke="#0F172A" stroke-width="3" />
    <circle cx="130" cy="242" r="7" fill="#FFC107" stroke="#0F172A" stroke-width="3" />
    <ellipse cx="130" cy="122" rx="74" ry="64" fill="#F57C00" stroke="#0F172A" stroke-width="5" />
    <ellipse cx="130" cy="142" rx="48" ry="34" fill="#FFF3E0" />
    <path d="M 118 62 L 130 78 L 142 62" fill="none" stroke="#C2410C" stroke-width="6" stroke-linecap="round" />
    <rect x="66" y="64" width="128" height="14" rx="7" fill="#0F172A" />
    <circle cx="96" cy="74" r="22" fill="#00ACC1" stroke="#0F172A" stroke-width="5" />
    <circle cx="164" cy="74" r="22" fill="#00ACC1" stroke="#0F172A" stroke-width="5" />
    <circle cx="90" cy="68" r="7" fill="#E0F7FA" opacity="0.85" />
    <circle cx="158" cy="68" r="7" fill="#E0F7FA" opacity="0.85" />
    <circle cx="98" cy="118" r="12" fill="#0F172A" />
    <circle cx="162" cy="118" r="12" fill="#0F172A" />
    <circle cx="102" cy="114" r="4" fill="#FFFFFF" />
    <circle cx="166" cy="114" r="4" fill="#FFFFFF" />
    <polygon points="122,132 138,132 130,141" fill="#FB7185" />
    <ellipse cx="130" cy="152" rx="12" ry="9" fill="#7F1D1D" stroke="#0F172A" stroke-width="3" />
    <g transform="translate(185, 195) rotate(-6)">
      <rect x="16" y="28" width="12" height="44" rx="6" fill="#92400E" stroke="#0F172A" stroke-width="3.5" />
      <circle cx="22" cy="12" r="24" fill="#BAE6FD" fill-opacity="0.65" stroke="#FFC107" stroke-width="7" />
      <circle cx="14" cy="5" r="6" fill="#FFFFFF" opacity="0.8" />
    </g>
  </svg>

  <!-- Pip SVG -->
  <svg width="240" height="260" viewBox="0 0 210 230" style="position:absolute;right:55px;bottom:10px;filter:drop-shadow(0 14px 20px rgba(15,23,42,0.4))">
    <ellipse cx="105" cy="126" rx="66" ry="74" fill="#00ACC1" stroke="#0F172A" stroke-width="5" />
    <ellipse cx="105" cy="150" rx="44" ry="44" fill="#FEF3C7" />
    <polygon points="56,64 42,26 84,54" fill="#00838F" stroke="#0F172A" stroke-width="4" stroke-linejoin="round" />
    <polygon points="154,64 168,26 126,54" fill="#00838F" stroke="#0F172A" stroke-width="4" stroke-linejoin="round" />
    <circle cx="80" cy="96" r="24" fill="#FFFFFF" stroke="#0F172A" stroke-width="4" />
    <circle cx="130" cy="96" r="24" fill="#FFFFFF" stroke="#0F172A" stroke-width="4" />
    <circle cx="82" cy="96" r="10" fill="#0F172A" />
    <circle cx="128" cy="96" r="10" fill="#0F172A" />
    <rect x="46" y="138" width="118" height="22" rx="11" fill="#FFC107" stroke="#0F172A" stroke-width="4" />
    <rect x="132" y="150" width="22" height="44" rx="8" fill="#FFC107" stroke="#0F172A" stroke-width="4" />
    <polygon points="96,108 114,108 105,124" fill="#F59E0B" stroke="#0F172A" stroke-width="3.5" />
  </svg>
</body>
</html>`;
}

export async function renderThumbnailWithHeadlessBrowser(
  episode: EpisodeScript,
  outDir = "out/thumbnails"
): Promise<{ outputPath: string; htmlPath: string; sizeBytes: number; browserUsed: string }> {
  const browser = findHeadlessBrowser();
  if (!browser) {
    throw new Error("No headless Chrome or Edge browser found for still rendering.");
  }

  const absOut = path.resolve(outDir, `${episode.id}-thumbnail.png`);
  const htmlPath = path.resolve(outDir, `${episode.id}-thumbnail.html`);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(htmlPath, buildThumbnailHtml(episode), "utf8");

  const fileUrl = `file:///${htmlPath.replace(/\\/g, "/")}`;
  await execFileAsync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1280,720",
    `--screenshot=${absOut}`,
    fileUrl,
  ]);

  const stats = fs.statSync(absOut);
  return { outputPath: absOut, htmlPath, sizeBytes: stats.size, browserUsed: browser };
}

export function exportStoryboardHtml(episode: EpisodeScript, outDir = "out/storyboard"): string {
  const absOut = path.resolve(outDir, `${episode.id}-storyboard.html`);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const cards = episode.scenes
    .map(
      (s, i) => `
      <div style="border:3px solid #0F172A;border-radius:18px;padding:20px;background:#FFFFFF;margin-bottom:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <span style="background:#0F172A;color:#FFC107;padding:6px 14px;border-radius:999px;font-weight:900;">
            SCENE ${i + 1} • ${escapeHtml(s.stage.toUpperCase())} (${s.durationSec}s)
          </span>
          <span style="background:#E0F2FE;color:#0284C7;padding:6px 12px;border-radius:10px;font-weight:800;">
            ${escapeHtml(s.visualMode)}
          </span>
        </div>
        <h2 style="margin:6px 0 10px 0;color:#0F172A;">${escapeHtml(s.title)}</h2>
        <p style="color:#334155;margin-bottom:12px;"><strong>Visual Prompt:</strong> ${escapeHtml(s.visualPrompt)}</p>
        ${s.riddle ? `<div style="background:#1E293B;color:#FDE047;padding:12px;border-radius:12px;margin-bottom:12px;"><strong>Interactive ${s.riddle.countdownSec}s Riddle:</strong> ${escapeHtml(s.riddle.question)} (Answer: ${s.riddle.correctOption})</div>` : ""}
        <div>
          ${s.lines
            .map(
              (l) =>
                `<div style="padding:8px 12px;background:#F8FAFC;border-left:5px solid #F57C00;margin-bottom:6px;"><strong>${escapeHtml(l.speaker.toUpperCase())}</strong> (${l.durationSec}s, ${l.emotion}): ${escapeHtml(l.text)}</div>`
            )
            .join("")}
        </div>
      </div>`
    )
    .join("\n");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(episode.title)} — Storyboard</title></head>
  <body style="font-family:Segoe UI,sans-serif;background:#F1F5F9;padding:32px;max-width:1080px;margin:auto;">
    <h1 style="color:#0F172A;margin-bottom:8px;">${escapeHtml(episode.seoTitle)}</h1>
    <p style="color:#475569;margin-bottom:24px;">Series: ${escapeHtml(episode.seriesName)} | Target Ages: ${episode.targetAgeRange} | selfDeclaredMadeForKids: ${episode.selfDeclaredMadeForKids}</p>
    ${cards}
  </body></html>`;

  fs.writeFileSync(absOut, html, "utf8");
  return absOut;
}
