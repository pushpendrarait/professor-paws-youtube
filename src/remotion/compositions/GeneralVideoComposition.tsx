import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { StudioScene, StudioVideoScript } from "../../schema/studio.js";

export interface GeneralVideoProps {
  script: StudioVideoScript;
  audioRelativePath?: string;
}

const GENERAL_BACKGROUNDS: Record<StudioScene["backdropTheme"], string> = {
  storm_mystery: "linear-gradient(135deg, #090D16 0%, #1E293B 50%, #0F172A 100%)",
  riddle_stage: "linear-gradient(135deg, #1E1B4B 0%, #312E81 50%, #0F172A 100%)",
  sky_observatory: "linear-gradient(135deg, #0C4A6E 0%, #0369A1 50%, #0F172A 100%)",
  cloud_kingdom: "linear-gradient(135deg, #0F172A 0%, #1D4ED8 50%, #0284C7 100%)",
  treehouse_lab: "linear-gradient(135deg, #1C1917 0%, #78350F 55%, #0F172A 100%)",
};

function findActiveSceneAndLine(script: StudioVideoScript, elapsedSec: number) {
  let cursor = 0;
  for (let i = 0; i < script.scenes.length; i++) {
    const scene = script.scenes[i];
    if (elapsedSec < cursor + scene.durationSec) {
      const elapsedInScene = elapsedSec - cursor;
      let lineCursor = 0;
      for (const line of scene.lines) {
        if (elapsedInScene < lineCursor + line.durationSec) {
          return { scene, sceneIndex: i, elapsedInScene, line, elapsedInLine: elapsedInScene - lineCursor };
        }
        lineCursor += line.durationSec;
      }
      const lastLine = scene.lines[scene.lines.length - 1];
      return { scene, sceneIndex: i, elapsedInScene, line: lastLine, elapsedInLine: 0 };
    }
    cursor += scene.durationSec;
  }
  const lastIdx = script.scenes.length - 1;
  const lastScene = script.scenes[lastIdx];
  return {
    scene: lastScene,
    sceneIndex: lastIdx,
    elapsedInScene: lastScene.durationSec,
    line: lastScene.lines[lastScene.lines.length - 1],
    elapsedInLine: 0,
  };
}

export const GeneralVideoComposition: React.FC<GeneralVideoProps> = ({ script, audioRelativePath }) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const elapsedSec = frame / fps;
  const isVertical = height > width;

  const { scene, sceneIndex, line, elapsedInLine } = findActiveSceneAndLine(script, elapsedSec);
  const words = line.text.split(" ");
  const wordRatio = Math.min(1, Math.max(0, elapsedInLine / Math.max(1, line.durationSec)));
  const activeWordIdx = Math.floor(wordRatio * words.length);
  const progressPct = Math.min(100, (frame / Math.max(1, durationInFrames)) * 100);
  const pulse = 1 + Math.sin(frame / 18) * 0.035;

  return (
    <AbsoluteFill
      style={{
        background: GENERAL_BACKGROUNDS[scene.backdropTheme] || GENERAL_BACKGROUNDS.storm_mystery,
        fontFamily: "Inter, Segoe UI, system-ui, sans-serif",
        color: "#F8FAFC",
        overflow: "hidden",
      }}
    >
      {audioRelativePath ? <Audio src={staticFile(audioRelativePath)} /> : null}

      {/* Ambient animated glow orbs */}
      <div
        style={{
          position: "absolute",
          top: isVertical ? 140 : 60,
          right: isVertical ? -80 : 120,
          width: isVertical ? 480 : 560,
          height: isVertical ? 480 : 560,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(56,189,248,0) 70%)",
          transform: `scale(${pulse})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: isVertical ? 260 : 80,
          left: -100,
          width: 480,
          height: 480,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(245,158,11,0.22) 0%, rgba(245,158,11,0) 70%)",
          transform: `scale(${2 - pulse})`,
        }}
      />

      {/* Top Metadata Bar */}
      <div
        style={{
          position: "absolute",
          top: isVertical ? 90 : 44,
          left: isVertical ? 54 : 64,
          right: isVertical ? 54 : 64,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
        }}
      >
        <div
          style={{
            background: "rgba(245, 158, 11, 0.16)",
            border: "2px solid #F59E0B",
            color: "#FCD34D",
            padding: "10px 22px",
            borderRadius: 999,
            fontSize: isVertical ? 24 : 20,
            fontWeight: 800,
            letterSpacing: 1,
          }}
        >
          {script.seriesName.toUpperCase()}
        </div>

        <div
          style={{
            background: "rgba(15, 23, 42, 0.72)",
            border: "1px solid rgba(148, 163, 184, 0.35)",
            color: "#E2E8F0",
            padding: "10px 20px",
            borderRadius: 999,
            fontSize: isVertical ? 22 : 18,
            fontWeight: 700,
          }}
        >
          SCENE {sceneIndex + 1} / {script.scenes.length}
        </div>
      </div>

      {/* Main Focal Card */}
      <div
        style={{
          position: "absolute",
          top: isVertical ? 230 : 150,
          left: isVertical ? 54 : 84,
          right: isVertical ? 54 : 84,
          background: "rgba(15, 23, 42, 0.72)",
          border: "2px solid rgba(56, 189, 248, 0.45)",
          borderRadius: 32,
          padding: isVertical ? "44px 38px" : "48px 56px",
          boxShadow: "0 24px 70px rgba(0, 0, 0, 0.45)",
        }}
      >
        <div
          style={{
            fontSize: isVertical ? 22 : 20,
            fontWeight: 800,
            color: "#38BDF8",
            textTransform: "uppercase",
            letterSpacing: 1.5,
            marginBottom: 14,
          }}
        >
          {scene.title}
        </div>
        <div
          style={{
            fontSize: isVertical ? 48 : 54,
            fontWeight: 900,
            lineHeight: 1.12,
            marginBottom: 24,
            color: "#FFFFFF",
          }}
        >
          {script.title}
        </div>
        <div
          style={{
            fontSize: isVertical ? 28 : 26,
            lineHeight: 1.45,
            color: "#CBD5E1",
            borderLeft: "5px solid #F59E0B",
            paddingLeft: 20,
          }}
        >
          {scene.veoPrompt.slice(0, 175)}
          {scene.veoPrompt.length > 175 ? "..." : ""}
        </div>
      </div>

      {/* Dynamic Word-Highlighted Captions */}
      <div
        style={{
          position: "absolute",
          bottom: isVertical ? 220 : 88,
          left: isVertical ? 48 : 84,
          right: isVertical ? 48 : 84,
          background: "rgba(2, 6, 23, 0.88)",
          border: "2px solid rgba(248, 250, 252, 0.2)",
          borderRadius: 24,
          padding: isVertical ? "28px 30px" : "24px 36px",
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: isVertical ? 40 : 38, fontWeight: 800, lineHeight: 1.35 }}>
          {words.map((w, i) => (
            <span
              key={`${w}-${i}`}
              style={{
                color: i <= activeWordIdx ? "#FACC15" : "#F1F5F9",
                marginRight: 10,
                display: "inline-block",
              }}
            >
              {w}
            </span>
          ))}
        </div>
      </div>

      {/* Bottom Progress Track */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 10,
          background: "rgba(255,255,255,0.12)",
        }}
      >
        <div style={{ width: `${progressPct}%`, height: "100%", background: "#F59E0B" }} />
      </div>
    </AbsoluteFill>
  );
};
