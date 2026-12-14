import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CHARACTER_BIBLE } from "../../config/character-bible.js";
import type { ShortScript } from "../../schema/episode.js";
import { CharacterPuppet } from "../components/CharacterPuppet.js";
import { RiddleCardOverlay, ScienceDiagramOverlay } from "../components/ScienceDiagramOverlay.js";

export interface ShortTeaserProps {
  short: ShortScript;
  audioRelativePath?: string;
}

function findActiveShortLine(short: ShortScript, elapsedSec: number) {
  let cursor = 0;
  for (const scene of short.scenes) {
    if (elapsedSec < cursor + scene.durationSec) {
      const elapsedInScene = elapsedSec - cursor;
      let lineCursor = 0;
      for (const line of scene.lines) {
        if (elapsedInScene < lineCursor + line.durationSec) {
          return { scene, elapsedInScene, line, elapsedInLine: elapsedInScene - lineCursor };
        }
        lineCursor += line.durationSec;
      }
      return {
        scene,
        elapsedInScene,
        line: scene.lines[scene.lines.length - 1],
        elapsedInLine: 0,
      };
    }
    cursor += scene.durationSec;
  }
  const lastScene = short.scenes[short.scenes.length - 1];
  return {
    scene: lastScene,
    elapsedInScene: lastScene.durationSec,
    line: lastScene.lines[lastScene.lines.length - 1],
    elapsedInLine: 0,
  };
}

export const ShortTeaser: React.FC<ShortTeaserProps> = ({ short, audioRelativePath }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const elapsedSec = frame / fps;

  const { scene, elapsedInScene, line, elapsedInLine } = findActiveShortLine(short, elapsedSec);
  const speakerProfile = CHARACTER_BIBLE.characters.find((c) => c.id === line.speaker);

  const words = line.text.split(" ");
  const wordRatio = Math.min(1, Math.max(0, elapsedInLine / Math.max(1, line.durationSec)));
  const activeWordIdx = Math.floor(wordRatio * words.length);

  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #0284C7 0%, #38BDF8 45%, #FEF3C7 100%)",
        fontFamily: CHARACTER_BIBLE.artDirection.typography.headingFont,
        overflow: "hidden",
      }}
    >
      {audioRelativePath ? <Audio src={staticFile(audioRelativePath)} /> : null}

      {/* Top Safe-Zone Margin (avoids Shorts top controls): starts at y=160 */}
      <div
        style={{
          position: "absolute",
          top: 155,
          left: 55,
          right: 55,
          background: "#FFC107",
          color: "#0F172A",
          border: "5px solid #0F172A",
          borderRadius: 24,
          padding: "16px 24px",
          textAlign: "center",
          fontSize: 44,
          fontWeight: 900,
          boxShadow: "0 10px 24px rgba(15, 23, 42, 0.25)",
        }}
      >
        {short.hookBanner}
      </div>

      {/* Center Stage: Riddle or Diagram */}
      <div
        style={{
          position: "absolute",
          top: 310,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          padding: "0 45px",
        }}
      >
        {scene.riddle ? (
          <RiddleCardOverlay
            riddle={scene.riddle}
            elapsedSecInScene={elapsedInScene}
            sceneDurationSec={scene.durationSec}
            compact
          />
        ) : scene.diagram ? (
          <ScienceDiagramOverlay diagram={scene.diagram} compact />
        ) : null}
      </div>

      {/* Characters */}
      {scene.activeCharacters.includes("paws") && (
        <CharacterPuppet character="paws" isSpeaking={line.speaker === "paws"} scale={1.15} x={300} y={1080} />
      )}
      {scene.activeCharacters.includes("pip") && (
        <CharacterPuppet character="pip" isSpeaking={line.speaker === "pip"} scale={1.08} x={790} y={1100} />
      )}
      {scene.activeCharacters.includes("gizmo") && (
        <CharacterPuppet character="gizmo" isSpeaking={line.speaker === "gizmo"} scale={0.95} x={820} y={880} />
      )}

      {/* Captions above Bottom Safe-Zone (Bottom 390px kept clear for YouTube Shorts UI + Related Video pill) */}
      <div
        style={{
          position: "absolute",
          bottom: 430,
          left: 55,
          right: 120,
          background: "rgba(15, 23, 42, 0.94)",
          border: `4px solid ${speakerProfile?.primaryColor ?? "#FFC107"}`,
          borderRadius: 24,
          padding: "18px 24px",
        }}
      >
        <div
          style={{
            color: "#FFC107",
            fontWeight: 900,
            fontSize: 24,
            marginBottom: 6,
          }}
        >
          {speakerProfile?.displayName ?? "Professor Paws"}
        </div>
        <div style={{ fontSize: 38, fontWeight: 900, lineHeight: 1.25, color: "#FFFFFF" }}>
          {words.map((word, idx) => (
            <span
              key={`${idx}-${word}`}
              style={{
                color: idx <= activeWordIdx ? "#FDE047" : "#F1F5F9",
                marginRight: 9,
                display: "inline-block",
              }}
            >
              {word}
            </span>
          ))}
        </div>
      </div>

      {/* Funnel Pointer toward YouTube's Shorts Related Video Link */}
      <div
        style={{
          position: "absolute",
          bottom: 340,
          left: 55,
          background: "#10B981",
          color: "#FFFFFF",
          border: "4px solid #0F172A",
          borderRadius: 18,
          padding: "10px 20px",
          fontSize: 24,
          fontWeight: 900,
        }}
      >
        FULL MYSTERY: {short.relatedVideoTitle}
      </div>
    </AbsoluteFill>
  );
};
