import fs from "node:fs";
import path from "node:path";
import { CHARACTER_BIBLE } from "../config/character-bible.ts";
import type { Scene } from "../schema/episode.ts";

export interface SceneVisualPlan {
  sceneId: string;
  visualMode: Scene["visualMode"];
  keyframePrompt: string;
  negativePrompt: string;
  i2vMotionPrompt: string | null;
  i2vSeconds: number;
  estimatedKeyframeUsd: number;
  estimatedI2vUsd: number;
}

export function buildSceneVisualPlan(scene: Scene): SceneVisualPlan {
  const characterDescriptions = scene.activeCharacters
    .map((id) => {
      const char = CHARACTER_BIBLE.characters.find((c) => c.id === id);
      return char ? `${char.displayName} (${char.visualSignature})` : id;
    })
    .join("; ");

  const keyframePrompt = `${CHARACTER_BIBLE.artDirection.keyframePromptPrefix}. Scene: ${scene.visualPrompt}. Characters present: ${characterDescriptions}.`;

  const isHero = scene.visualMode === "i2v_hero";
  const i2vSeconds = isHero ? 5 : 0;

  return {
    sceneId: scene.id,
    visualMode: scene.visualMode,
    keyframePrompt,
    negativePrompt: CHARACTER_BIBLE.artDirection.negativePrompt,
    i2vMotionPrompt: isHero
      ? `Gentle expressive cartoon breathing, blink, subtle camera push-in, clean character consistency for ${scene.title}`
      : null,
    i2vSeconds,
    estimatedKeyframeUsd: scene.visualMode === "science_diagram" ? 0 : 0.03,
    estimatedI2vUsd: isHero ? Number((i2vSeconds * 0.07).toFixed(2)) : 0,
  };
}

export function exportVisualPromptManifest(
  assetId: string,
  scenes: Scene[],
  outDir: string
): { manifestPath: string; plans: SceneVisualPlan[]; totalEstimatedUsd: number } {
  const plans = scenes.map(buildSceneVisualPlan);
  const totalEstimatedUsd = Number(
    plans.reduce((acc, p) => acc + p.estimatedKeyframeUsd + p.estimatedI2vUsd, 0).toFixed(2)
  );

  const manifestPath = path.join(outDir, `${assetId}-visual-manifest.json`);
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        assetId,
        generatedAtIso: new Date().toISOString(),
        tier: "Tier 2 Pro / Studio Scale (Hybrid Keyframe + I2V + Remotion)",
        totalEstimatedVisualUsd: totalEstimatedUsd,
        scenes: plans,
      },
      null,
      2
    )
  );

  return { manifestPath, plans, totalEstimatedUsd };
}
