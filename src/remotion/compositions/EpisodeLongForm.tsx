import React from "react";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { CHARACTER_BIBLE } from "../../config/character-bible.js";
import type { EpisodeScript, Scene } from "../../schema/episode.js";
import { CharacterPuppet } from "../components/CharacterPuppet.js";
import { RiddleCardOverlay, ScienceDiagramOverlay } from "../components/ScienceDiagramOverlay.js";

export interface EpisodeLongFormProps {
  episode: EpisodeScript;
  audioRelativePath?: string;
}

const BACKDROP_GRADIENTS: Record<Scene["backdropTheme"], string> = {
  sky_observatory: "linear-gradient(180deg, #38BDF8 0%, #BAE6FD 65%, #86EFAC 100%)",
  cloud_kingdom: "linear-gradient(180deg, #0284C7 0%, #7DD3FC 60%, #F8FAFC 100%)",
  treehouse_lab: "linear-gradient(180deg, #FEF3C7 0%, #FDE68A 55%, #D97706 100%)",
  storm_mystery: "linear-gradient(180deg, #1E293B 0%, #475569 65%, #0F172A 100%)",
  riddle_stage: "linear-gradient(135deg, #312E81 0%, #4F46E5 55%, #0284C7 100%)",
};

function findActiveSceneAndLine(episode: EpisodeScript, elapsedSec: number) {
  let cursor = 0;
  for (const scene of episode.scenes) {
    if (elapsedSec < cursor + scene.durationSec) {
      const elapsedInScene = elapsedSec - cursor;
      let lineCursor = 0;
      for (const line of scene.lines) {
        if (elapsedInScene < lineCursor + line.durationSec) {
          return { scene, elapsedInScene, line, elapsedInLine: elapsedInScene - lineCursor };
        }
        lineCursor += line.durationSec;
      }
      const lastLine = scene.lines[scene.lines.length - 1];
      return { scene, elapsedInScene, line: lastLine, elapsedInLine: 0 };
    }
    cursor += scene.durationSec;
  }
  const lastScene = episode.scenes[episode.scenes.length - 1];
  return {
    scene: lastScene,
    elapsedInScene: lastScene.durationSec,
    line: lastScene.lines[lastScene.lines.length - 1],
    elapsedInLine: 0,
  };
}

export const EpisodeLongForm: React.FC<EpisodeLongFormProps> = ({ episode, audioRelativePath }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const elapsedSec = frame / fps;

  const { scene, elapsedInScene, line, elapsedInLine } = findActiveSceneAndLine(episode, elapsedSec);
  const speakerProfile = CHARACTER_BIBLE.characters.find((c) => c.id === line.speaker);

  // Word-highlight progress across current dialogue line
  const words = line.text.split(" ");
  const wordRatio = Math.min(1, Math.max(0, elapsedInLine / Math.max(1, line.durationSec)));
  const activeWordIdx = Math.floor(wordRatio * words.length);

  // Floating decorative clouds parallax
  const cloudShift = (frame * 0.6) % 2100;

  return (
    <AbsoluteFill
      style={{
        background: BACKDROP_GRADIENTS[scene.backdropTheme],
        fontFamily: CHARACTER_BIBLE.artDirection.typography.headingFont,
        overflow: "hidden",
      }}
    >
      {audioRelativePath ? <Audio src={staticFile(audioRelativePath)} /> : null}

      {/* Drifting Cartoon Clouds */}
      <svg
        width="1920"
        height="340"
        viewBox="0 0 1920 340"
        style={{ position: "absolute", top: 20, left: 0, opacity: 0.55 }}
      >
        {[180, 740, 1340].map((baseX, i) => {
          const cx = ((baseX + cloudShift * (0.4 + i * 0.15)) % 2200) - 200;
          return (
            <g key={baseX} transform={`translate(${cx}, ${35 + i * 28})`}>
              <circle cx="60" cy="60" r="44" fill="#FFFFFF" />
              <circle cx="115" cy="46" r="56" fill="#FFFFFF" />
              <circle cx="170" cy="62" r="42" fill="#FFFFFF" />
            </g>
          );
        })}
      </svg>

      {/* Top Show & Scene Pill */}
      <div
        style={{
          position: "absolute",
          top: 34,
          left: 48,
          right: 48,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            background: "#0F172A",
            color: "#FFC107",
            padding: "12px 26px",
            borderRadius: 999,
            fontSize: 24,
            fontWeight: 900,
            border: "3px solid #FFC107",
          }}
        >
          EP {episode.episodeNumber} • {episode.seriesName.toUpperCase()}
        </div>

        <div
          style={{
            background: "rgba(248, 250, 252, 0.92)",
            color: "#0F172A",
            padding: "10px 24px",
            borderRadius: 999,
            fontSize: 22,
            fontWeight: 800,
            border: "3px solid #0F172A",
          }}
        >
          {scene.title}
        </div>
      </div>

      {/* Interactive Center Content: Diagram, Riddle, or Visual Stage */}
      <div
        style={{
          position: "absolute",
          top: 130,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          padding: "0 60px",
        }}
      >
        {scene.riddle ? (
          <RiddleCardOverlay
            riddle={scene.riddle}
            elapsedSecInScene={elapsedInScene}
            sceneDurationSec={scene.durationSec}
          />
        ) : scene.diagram ? (
          <ScienceDiagramOverlay diagram={scene.diagram} />
        ) : scene.stage === "cliffhanger" ? (
          <div
            style={{
              background: "rgba(15, 23, 42, 0.94)",
              color: "#FFFFFF",
              border: "5px solid #FFC107",
              borderRadius: 28,
              padding: "30px 40px",
              maxWidth: 980,
              textAlign: "center",
            }}
          >
            <div style={{ color: "#FFC107", fontSize: 26, fontWeight: 900 }}>NEXT EPISODE MYSTERY!</div>
            <div style={{ fontSize: 42, fontWeight: 900, marginTop: 10 }}>{episode.cliffhangerNextEpisode.title}</div>
            <div style={{ fontSize: 26, color: "#BAE6FD", marginTop: 12, fontWeight: 700 }}>
              {episode.cliffhangerNextEpisode.teaseLine}
            </div>
          </div>
        ) : (
          <div
            style={{
              background: "rgba(248, 250, 252, 0.9)",
              border: "4px solid #0F172A",
              borderRadius: 24,
              padding: "20px 34px",
              maxWidth: 900,
              textAlign: "center",
              fontSize: 30,
              fontWeight: 900,
              color: "#0F172A",
              boxShadow: "0 14px 32px rgba(15, 23, 42, 0.18)",
            }}
          >
            {episode.title}
          </div>
        )}
      </div>

      {/* Character Ensemble */}
      {scene.activeCharacters.includes("paws") && (
        <CharacterPuppet character="paws" isSpeaking={line.speaker === "paws"} scale={1.15} x={310} y={760} />
      )}
      {scene.activeCharacters.includes("pip") && (
        <CharacterPuppet character="pip" isSpeaking={line.speaker === "pip"} scale={1.08} x={1580} y={770} />
      )}
      {scene.activeCharacters.includes("gizmo") && (
        <CharacterPuppet character="gizmo" isSpeaking={line.speaker === "gizmo"} scale={0.95} x={1700} y={320} />
      )}

      {/* Kid-Friendly Word-Highlighted Caption Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 42,
          left: 110,
          right: 110,
          background: "rgba(15, 23, 42, 0.92)",
          border: `4px solid ${speakerProfile?.primaryColor ?? "#FFC107"}`,
          borderRadius: 26,
          padding: "20px 30px",
          boxShadow: "0 16px 36px rgba(0, 0, 0, 0.35)",
        }}
      >
        <div
          style={{
            display: "inline-block",
            background: speakerProfile?.primaryColor ?? "#FFC107",
            color: "#FFFFFF",
            fontWeight: 900,
            fontSize: 22,
            padding: "4px 16px",
            borderRadius: 10,
            marginBottom: 8,
          }}
        >
          {speakerProfile?.displayName ?? "Storyteller"}
        </div>
        <div
          style={{
            fontSize: 36,
            fontWeight: 800,
            lineHeight: 1.32,
            color: "#F8FAFC",
          }}
        >
          {words.map((word, idx) => (
            <span
              key={`${idx}-${word}`}
              style={{
                color: idx <= activeWordIdx ? "#FDE047" : "#E2E8F0",
                marginRight: 10,
                display: "inline-block",
              }}
            >
              {word}
            </span>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
