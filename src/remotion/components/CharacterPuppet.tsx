import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CharacterId } from "../../schema/episode.js";

interface CharacterPuppetProps {
  character: CharacterId;
  isSpeaking: boolean;
  scale?: number;
  x?: number;
  y?: number;
}

export const CharacterPuppet: React.FC<CharacterPuppetProps> = ({
  character,
  isSpeaking,
  scale = 1,
  x = 0,
  y = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (character === "narrator") {
    return null;
  }

  const idleBob = Math.sin((frame / fps) * 2.4 + (character === "pip" ? 1.5 : 0)) * 7;
  const speakBounce = isSpeaking ? Math.abs(Math.sin((frame / fps) * 14)) * 6 : 0;
  const talkOpen = isSpeaking ? 4 + Math.abs(Math.sin((frame / fps) * 18)) * 10 : 2;

  const popScale = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 120 },
  });

  const finalScale = scale * (isSpeaking ? 1.06 : 0.96) * Math.min(1, 0.88 + popScale * 0.12);

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(-50%, -50%) translateY(${idleBob - speakBounce}px) scale(${finalScale})`,
        filter: isSpeaking
          ? "drop-shadow(0 16px 28px rgba(15, 23, 42, 0.35))"
          : "drop-shadow(0 8px 16px rgba(15, 23, 42, 0.22))",
      }}
    >
      {character === "paws" && (
        <svg width="260" height="280" viewBox="0 0 260 280">
          {/* Ears */}
          <polygon points="58,95 45,35 102,68" fill="#F57C00" stroke="#0F172A" strokeWidth="5" strokeLinejoin="round" />
          <polygon points="202,95 215,35 158,68" fill="#F57C00" stroke="#0F172A" strokeWidth="5" strokeLinejoin="round" />
          <polygon points="62,86 54,50 92,70" fill="#FFE0B2" />
          <polygon points="198,86 206,50 168,70" fill="#FFE0B2" />

          {/* Explorer Vest Body */}
          <path d="M 65 182 Q 130 162 195 182 L 208 265 L 52 265 Z" fill="#1E3A8A" stroke="#0F172A" strokeWidth="5" strokeLinejoin="round" />
          <circle cx="130" cy="212" r="7" fill="#FFC107" stroke="#0F172A" strokeWidth="3" />
          <circle cx="130" cy="242" r="7" fill="#FFC107" stroke="#0F172A" strokeWidth="3" />

          {/* Head */}
          <ellipse cx="130" cy="122" rx="74" ry="64" fill="#F57C00" stroke="#0F172A" strokeWidth="5" />
          <ellipse cx="130" cy="142" rx="48" ry="34" fill="#FFF3E0" />
          {/* Tabby Stripes */}
          <path d="M 118 62 L 130 78 L 142 62" fill="none" stroke="#C2410C" strokeWidth="6" strokeLinecap="round" />

          {/* Detective Goggles on Forehead */}
          <rect x="66" y="64" width="128" height="14" rx="7" fill="#0F172A" />
          <circle cx="96" cy="74" r="22" fill="#00ACC1" stroke="#0F172A" strokeWidth="5" />
          <circle cx="164" cy="74" r="22" fill="#00ACC1" stroke="#0F172A" strokeWidth="5" />
          <circle cx="90" cy="68" r="7" fill="#E0F7FA" opacity="0.85" />
          <circle cx="158" cy="68" r="7" fill="#E0F7FA" opacity="0.85" />

          {/* Eyes */}
          <circle cx="98" cy="118" r="12" fill="#0F172A" />
          <circle cx="162" cy="118" r="12" fill="#0F172A" />
          <circle cx="102" cy="114" r="4" fill="#FFFFFF" />
          <circle cx="166" cy="114" r="4" fill="#FFFFFF" />

          {/* Nose & Animated Mouth */}
          <polygon points="122,132 138,132 130,141" fill="#FB7185" />
          <ellipse cx="130" cy={150 + talkOpen * 0.25} rx="12" ry={talkOpen} fill="#7F1D1D" stroke="#0F172A" strokeWidth="3" />

          {/* Whiskers */}
          <line x1="48" y1="128" x2="82" y2="132" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="46" y1="142" x2="82" y2="142" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="212" y1="128" x2="178" y2="132" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="214" y1="142" x2="178" y2="142" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />

          {/* Brass Magnifying Glass */}
          <g transform={`translate(185, 195) rotate(${interpolate(Math.sin(frame / 15), [-1, 1], [-8, 8])})`}>
            <rect x="16" y="28" width="12" height="44" rx="6" fill="#92400E" stroke="#0F172A" strokeWidth="3.5" />
            <circle cx="22" cy="12" r="24" fill="#BAE6FD" fillOpacity="0.65" stroke="#FFC107" strokeWidth="7" />
            <circle cx="14" cy="5" r="6" fill="#FFFFFF" opacity="0.8" />
          </g>
        </svg>
      )}

      {character === "pip" && (
        <svg width="210" height="230" viewBox="0 0 210 230">
          {/* Owl Body */}
          <ellipse cx="105" cy="126" rx="66" ry="74" fill="#00ACC1" stroke="#0F172A" strokeWidth="5" />
          <ellipse cx="105" cy="150" rx="44" ry="44" fill="#FEF3C7" />

          {/* Ear Tufts */}
          <polygon points="56,64 42,26 84,54" fill="#00838F" stroke="#0F172A" strokeWidth="4" strokeLinejoin="round" />
          <polygon points="154,64 168,26 126,54" fill="#00838F" stroke="#0F172A" strokeWidth="4" strokeLinejoin="round" />

          {/* Big Owl Face Discs */}
          <circle cx="80" cy="96" r="24" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
          <circle cx="130" cy="96" r="24" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
          <circle cx="82" cy="96" r="10" fill="#0F172A" />
          <circle cx="128" cy="96" r="10" fill="#0F172A" />
          <circle cx="86" cy="91" r="4" fill="#FFFFFF" />
          <circle cx="132" cy="91" r="4" fill="#FFFFFF" />

          {/* Yellow Knit Scarf */}
          <rect x="46" y="138" width="118" height="22" rx="11" fill="#FFC107" stroke="#0F172A" strokeWidth="4" />
          <rect x="132" y="150" width="22" height="44" rx="8" fill="#FFC107" stroke="#0F172A" strokeWidth="4" />

          {/* Beak */}
          <polygon points="96,108 114,108 105,124" fill="#F59E0B" stroke="#0F172A" strokeWidth="3.5" />
          {isSpeaking && (
            <ellipse cx="105" cy="121" rx="7" ry={Math.min(8, talkOpen * 0.6)} fill="#7F1D1D" />
          )}

          {/* Wings */}
          <ellipse
            cx="40"
            cy="144"
            rx="16"
            ry="34"
            fill="#00838F"
            stroke="#0F172A"
            strokeWidth="4"
            transform={`rotate(${isSpeaking ? -20 : -8} 40 144)`}
          />
          <ellipse
            cx="170"
            cy="144"
            rx="16"
            ry="34"
            fill="#00838F"
            stroke="#0F172A"
            strokeWidth="4"
            transform={`rotate(${isSpeaking ? 20 : 8} 170 144)`}
          />
        </svg>
      )}

      {character === "gizmo" && (
        <svg width="200" height="210" viewBox="0 0 200 210">
          {/* Twin Glowing Antennae */}
          <line x1="74" y1="54" x2="58" y2="20" stroke="#0F172A" strokeWidth="5" strokeLinecap="round" />
          <line x1="126" y1="54" x2="142" y2="20" stroke="#0F172A" strokeWidth="5" strokeLinecap="round" />
          <circle cx="56" cy="18" r="10" fill="#FFC107" stroke="#0F172A" strokeWidth="3.5" />
          <circle cx="144" cy="18" r="10" fill="#FFC107" stroke="#0F172A" strokeWidth="3.5" />

          {/* Drone Body */}
          <rect x="40" y="52" width="120" height="114" rx="44" fill="#7E57C2" stroke="#0F172A" strokeWidth="5" />
          {/* Visor Screen */}
          <rect x="56" y="72" width="88" height="44" rx="16" fill="#0F172A" />
          <circle cx="82" cy="94" r="9" fill="#38BDF8" />
          <circle cx="118" cy="94" r="9" fill="#38BDF8" />
          <rect
            x="84"
            y="108"
            width="32"
            height={isSpeaking ? Math.min(10, talkOpen) : 4}
            rx="2"
            fill="#FFC107"
          />

          {/* Belly Hologram Badge */}
          <circle cx="100" cy="142" r="16" fill="#FDE047" stroke="#0F172A" strokeWidth="3.5" />
          <path d="M 96 134 L 106 142 L 96 150 Z" fill="#0F172A" />

          {/* Hover Thruster Glow */}
          <ellipse cx="100" cy="182" rx="34" ry="10" fill="#38BDF8" opacity={0.45 + Math.sin(frame / 4) * 0.25} />
        </svg>
      )}
    </div>
  );
};
