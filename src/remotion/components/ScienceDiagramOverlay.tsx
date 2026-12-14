import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Scene } from "../../schema/episode.js";

interface DiagramProps {
  diagram: NonNullable<Scene["diagram"]>;
  compact?: boolean;
}

export const ScienceDiagramOverlay: React.FC<DiagramProps> = ({ diagram, compact = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pulse = 1 + Math.sin((frame / fps) * 3) * 0.04;
  const riseOffset = ((frame * 2) % 90);

  return (
    <div
      style={{
        background: "rgba(248, 250, 252, 0.96)",
        border: "5px solid #0F172A",
        borderRadius: 28,
        padding: compact ? "22px 24px" : "28px 34px",
        boxShadow: "0 18px 40px rgba(15, 23, 42, 0.25)",
        width: compact ? 860 : 920,
        display: "flex",
        flexDirection: compact ? "column" : "row",
        gap: 24,
        alignItems: "center",
      }}
    >
      {/* Visual SVG Graphic */}
      <div style={{ flexShrink: 0 }}>
        <svg width={compact ? 280 : 320} height={compact ? 190 : 230} viewBox="0 0 320 230">
          <rect x="0" y="0" width="320" height="230" rx="20" fill="#E0F2FE" stroke="#0F172A" strokeWidth="4" />

          {diagram.diagramType === "cloud_droplets" && (
            <g>
              <g transform={`translate(160, 105) scale(${pulse}) translate(-160, -105)`}>
                <circle cx="110" cy="108" r="40" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
                <circle cx="160" cy="86" r="52" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
                <circle cx="212" cy="110" r="38" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
                <rect x="108" y="108" width="104" height="42" fill="#FFFFFF" />
              </g>
              {[80, 118, 158, 198, 235].map((cx, i) => (
                <circle
                  key={cx}
                  cx={cx}
                  cy={98 + ((i % 2) * 26) + Math.sin(frame / 10 + i) * 5}
                  r="8"
                  fill="#38BDF8"
                  stroke="#0284C7"
                  strokeWidth="2.5"
                />
              ))}
              <text x="160" y="205" textAnchor="middle" fontSize="18" fontWeight="800" fill="#0F172A">
                BILLIONS OF MICRO-DROPLETS
              </text>
            </g>
          )}

          {diagram.diagramType === "updraft_wind" && (
            <g>
              <rect x="8" y="182" width="304" height="40" rx="12" fill="#22C55E" />
              <circle cx="48" cy="44" r="24" fill="#FFC107" stroke="#0F172A" strokeWidth="3" />
              {[90, 160, 230].map((xPos, idx) => (
                <g key={xPos} transform={`translate(0, ${-riseOffset * 0.45})`}>
                  <path
                    d={`M ${xPos} 195 Q ${xPos - 14} 150 ${xPos} 110`}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  <polygon
                    points={`${xPos - 12},118 ${xPos + 12},118 ${xPos},96`}
                    fill="#F59E0B"
                  />
                  <circle cx={xPos} cy={66 + idx * 5} r="16" fill="#FFFFFF" stroke="#0F172A" strokeWidth="3" />
                </g>
              ))}
              <text x="160" y="208" textAnchor="middle" fontSize="17" fontWeight="800" fill="#0F172A">
                WARM AIR ELEVATOR PUSHING UP
              </text>
            </g>
          )}

          {(diagram.diagramType === "rain_cycle" || diagram.diagramType === "scale_comparison") && (
            <g>
              <circle cx="115" cy="70" r="34" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
              <circle cx="160" cy="60" r="42" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
              <circle cx="205" cy="72" r="32" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
              {[105, 160, 210].map((dx, i) => (
                <path
                  key={dx}
                  d={`M ${dx} ${118 + ((frame * 3 + i * 25) % 60)} Q ${dx - 10} ${136 + ((frame * 3 + i * 25) % 60)} ${dx} ${144 + ((frame * 3 + i * 25) % 60)} Q ${dx + 10} ${136 + ((frame * 3 + i * 25) % 60)} ${dx} ${118 + ((frame * 3 + i * 25) % 60)}`}
                  fill="#0284C7"
                  stroke="#0F172A"
                  strokeWidth="2.5"
                />
              ))}
              <text x="160" y="210" textAnchor="middle" fontSize="17" fontWeight="800" fill="#0F172A">
                1 MILLION DROPLETS = 1 RAINDROP
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Fact Callouts */}
      <div style={{ flex: 1 }}>
        <div
          style={{
            display: "inline-block",
            background: "#FFC107",
            color: "#0F172A",
            fontWeight: 900,
            fontSize: 22,
            padding: "6px 16px",
            borderRadius: 12,
            border: "3px solid #0F172A",
            marginBottom: 12,
          }}
        >
          {diagram.heading}
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: "#0284C7", marginBottom: 10 }}>
          {diagram.highlightLabel}
        </div>
        <ul style={{ margin: 0, paddingLeft: 24, fontSize: 22, lineHeight: 1.45, color: "#0F172A", fontWeight: 700 }}>
          {diagram.factBullets.map((b) => (
            <li key={b} style={{ marginBottom: 6 }}>
              {b}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

interface RiddleCardProps {
  riddle: NonNullable<Scene["riddle"]>;
  elapsedSecInScene: number;
  sceneDurationSec: number;
  compact?: boolean;
}

export const RiddleCardOverlay: React.FC<RiddleCardProps> = ({
  riddle,
  elapsedSecInScene,
  sceneDurationSec,
  compact = false,
}) => {
  const countdownStart = Math.max(4, sceneDurationSec * 0.25);
  const countdownEnd = countdownStart + riddle.countdownSec;
  const isCounting = elapsedSecInScene >= countdownStart && elapsedSecInScene < countdownEnd;
  const isRevealed = elapsedSecInScene >= countdownEnd;
  const remainingSec = Math.max(0, Math.ceil(countdownEnd - elapsedSecInScene));

  const ringProgress = isCounting
    ? interpolate(elapsedSecInScene, [countdownStart, countdownEnd], [1, 0])
    : isRevealed
      ? 0
      : 1;

  const circumference = 2 * Math.PI * 44;

  return (
    <div
      style={{
        background: "rgba(15, 23, 42, 0.94)",
        color: "#F8FAFC",
        border: "5px solid #FFC107",
        borderRadius: 28,
        padding: compact ? "22px 24px" : "28px 36px",
        width: compact ? 880 : 1020,
        boxShadow: "0 20px 44px rgba(15, 23, 42, 0.45)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
        <div>
          <div style={{ color: "#FFC107", fontWeight: 900, fontSize: 22, letterSpacing: 1 }}>
            CURIOSITY CLUE CHALLENGE
          </div>
          <div style={{ fontSize: compact ? 30 : 34, fontWeight: 900, marginTop: 6, lineHeight: 1.2 }}>
            {riddle.question}
          </div>
        </div>

        {/* 10-Second Clue Clock */}
        <div style={{ position: "relative", width: 112, height: 112, flexShrink: 0 }}>
          <svg width="112" height="112" viewBox="0 0 112 112">
            <circle cx="56" cy="56" r="44" fill="#1E293B" stroke="#334155" strokeWidth="10" />
            <circle
              cx="56"
              cy="56"
              r="44"
              fill="none"
              stroke={isRevealed ? "#10B981" : "#FFC107"}
              strokeWidth="10"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - ringProgress)}
              strokeLinecap="round"
              transform="rotate(-90 56 56)"
            />
          </svg>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 32,
              fontWeight: 900,
              color: isRevealed ? "#10B981" : "#FFC107",
            }}
          >
            {isRevealed ? "GO!" : remainingSec}
          </div>
        </div>
      </div>

      {/* Options */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 18 }}>
        {riddle.options.map((opt) => {
          const isCorrect = opt.label === riddle.correctOption;
          const bg = isRevealed
            ? isCorrect
              ? "#10B981"
              : "rgba(255,255,255,0.08)"
            : "rgba(255,255,255,0.12)";
          return (
            <div
              key={opt.label}
              style={{
                background: bg,
                border: isRevealed && isCorrect ? "4px solid #FDE047" : "2px solid rgba(255,255,255,0.22)",
                borderRadius: 16,
                padding: "12px 18px",
                fontSize: compact ? 24 : 26,
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                gap: 14,
              }}
            >
              <span
                style={{
                  background: "#FFC107",
                  color: "#0F172A",
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 900,
                  flexShrink: 0,
                }}
              >
                {opt.label}
              </span>
              <span>{opt.text}</span>
            </div>
          );
        })}
      </div>

      {isRevealed && (
        <div
          style={{
            marginTop: 14,
            background: "rgba(16, 185, 129, 0.2)",
            border: "2px solid #10B981",
            borderRadius: 14,
            padding: "10px 16px",
            fontSize: 22,
            fontWeight: 800,
            color: "#A7F3D0",
          }}
        >
          {riddle.revealExplanation}
        </div>
      )}
    </div>
  );
};
