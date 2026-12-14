import React from "react";
import { AbsoluteFill } from "remotion";
import { CHARACTER_BIBLE } from "../../config/character-bible.js";
import type { EpisodeScript } from "../../schema/episode.js";
import { CharacterPuppet } from "../components/CharacterPuppet.js";

export interface ThumbnailCanvasProps {
  episode: EpisodeScript;
}

export const ThumbnailCanvas: React.FC<ThumbnailCanvasProps> = ({ episode }) => {
  return (
    <AbsoluteFill
      style={{
        background: "radial-gradient(circle at 68% 36%, #BAE6FD 0%, #0284C7 55%, #0F172A 100%)",
        fontFamily: CHARACTER_BIBLE.artDirection.typography.headingFont,
        overflow: "hidden",
      }}
    >
      {/* Sunburst Rays */}
      <svg width="1280" height="720" viewBox="0 0 1280 720" style={{ position: "absolute", inset: 0, opacity: 0.2 }}>
        {Array.from({ length: 12 }).map((_, i) => (
          <polygon
            key={i}
            points="840,260 1280,0 1280,140"
            fill="#FDE047"
            transform={`rotate(${i * 30} 840 260)`}
          />
        ))}
      </svg>

      {/* Giant Mystery Cloud + 100 Elephants Badge */}
      <svg width="640" height="440" viewBox="0 0 640 440" style={{ position: "absolute", right: 20, top: 30 }}>
        <circle cx="220" cy="230" r="105" fill="#0F172A" />
        <circle cx="340" cy="175" r="130" fill="#0F172A" />
        <circle cx="460" cy="235" r="102" fill="#0F172A" />
        <rect x="200" y="210" width="275" height="135" fill="#0F172A" />
        <circle cx="220" cy="230" r="95" fill="#FFFFFF" />
        <circle cx="340" cy="175" r="120" fill="#FFFFFF" />
        <circle cx="460" cy="235" r="92" fill="#FFFFFF" />
        <rect x="205" y="212" width="265" height="123" fill="#FFFFFF" />

        {/* Big Question Mark Inside Cloud */}
        <text
          x="342"
          y="265"
          textAnchor="middle"
          fontSize="175"
          fontWeight="900"
          fill="#F57C00"
          stroke="#0F172A"
          strokeWidth="8"
        >
          ?
        </text>
      </svg>

      {/* Curiosity Hook Pill */}
      <div
        style={{
          position: "absolute",
          top: 42,
          left: 48,
          background: "#FF5252",
          color: "#FFFFFF",
          border: "6px solid #0F172A",
          borderRadius: 20,
          padding: "10px 26px",
          fontSize: 34,
          fontWeight: 900,
          transform: "rotate(-2deg)",
          boxShadow: "0 10px 0 #0F172A",
        }}
      >
        500 TONS = 100 ELEPHANTS?!
      </div>

      {/* High-CTR 4-Word Headline */}
      <div
        style={{
          position: "absolute",
          top: 138,
          left: 48,
          width: 630,
          fontSize: 96,
          fontWeight: 900,
          lineHeight: 1.02,
          color: "#FFC107",
          WebkitTextStroke: "5px #0F172A",
          textShadow: "0 10px 0 #0F172A",
        }}
      >
        {episode.thumbnailHeadline}
      </div>

      {/* Series Badge */}
      <div
        style={{
          position: "absolute",
          bottom: 42,
          left: 48,
          background: "#FFFFFF",
          color: "#0F172A",
          border: "5px solid #0F172A",
          borderRadius: 18,
          padding: "10px 24px",
          fontSize: 28,
          fontWeight: 900,
        }}
      >
        PROFESSOR PAWS • EP {episode.episodeNumber}
      </div>

      {/* Characters */}
      <CharacterPuppet character="paws" isSpeaking scale={1.34} x={655} y={535} />
      <CharacterPuppet character="pip" isSpeaking scale={1.18} x={1085} y={535} />
    </AbsoluteFill>
  );
};
