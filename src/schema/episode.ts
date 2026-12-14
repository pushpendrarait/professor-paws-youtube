export type CharacterId = "paws" | "pip" | "gizmo" | "narrator";

export interface CharacterProfile {
  id: CharacterId;
  displayName: string;
  role: string;
  species: string;
  ageAppeal: string;
  visualSignature: string;
  primaryColor: string;
  accentColor: string;
  catchphrase: string;
  voiceProfile: {
    tone: string;
    pace: string;
    elevenLabsModel: string;
    defaultVoiceId: string;
    stability: number;
    similarityBoost: number;
  };
}

export interface CharacterBible {
  showTitle: string;
  targetAudience: string;
  artDirection: {
    styleName: string;
    aspectRatios: {
      longForm: "16:9";
      shorts: "9:16";
      thumbnail: "16:9";
    };
    palette: {
      skyBlue: string;
      sunshineGold: string;
      pawsGinger: string;
      pipTeal: string;
      gizmoViolet: string;
      cloudWhite: string;
      inkNavy: string;
      emeraldClue: string;
      coralAlert: string;
    };
    typography: {
      headingFont: string;
      captionFont: string;
      minCaptionSizePx: number;
    };
    keyframePromptPrefix: string;
    negativePrompt: string;
  };
  characters: CharacterProfile[];
}

export interface DialogueLine {
  speaker: CharacterId;
  text: string;
  emotion: "curious" | "excited" | "thoughtful" | "playful" | "surprised" | "encouraging";
  durationSec: number;
  sfxCue: "none" | "pop" | "whoosh" | "chime" | "tick" | "ding" | "sparkle";
}

export interface DiagramCallout {
  heading: string;
  factBullets: string[];
  diagramType: "cloud_droplets" | "updraft_wind" | "scale_comparison" | "rain_cycle";
  highlightLabel: string;
}

export interface RiddlePrompt {
  question: string;
  options: Array<{ label: "A" | "B" | "C"; text: string }>;
  correctOption: "A" | "B" | "C";
  countdownSec: number;
  revealExplanation: string;
}

export interface Scene {
  id: string;
  title: string;
  stage:
    | "cold_open"
    | "setup_clues"
    | "riddle_pause"
    | "experiment_reveal"
    | "cliffhanger"
    | "short_hook"
    | "short_clue"
    | "short_riddle";
  visualMode: "i2v_hero" | "remotion_25d" | "science_diagram";
  durationSec: number;
  backdropTheme: "treehouse_lab" | "sky_observatory" | "cloud_kingdom" | "storm_mystery" | "riddle_stage";
  visualPrompt: string;
  activeCharacters: CharacterId[];
  diagram?: DiagramCallout;
  riddle?: RiddlePrompt;
  lines: DialogueLine[];
}

export interface Chapter {
  timestamp: string;
  title: string;
}

export interface EpisodeScript {
  id: string;
  episodeNumber: number;
  seriesName: string;
  title: string;
  seoTitle: string;
  thumbnailHeadline: string;
  description: string;
  chapters: Chapter[];
  targetAgeRange: "5-10";
  durationSec: number;
  selfDeclaredMadeForKids: true;
  containsSyntheticMedia: boolean;
  tags: string[];
  cliffhangerNextEpisode: {
    episodeId: string;
    title: string;
    teaseLine: string;
  };
  scenes: Scene[];
}

export interface ShortScript {
  id: string;
  shortNumber: number;
  parentEpisodeId: string;
  title: string;
  seoTitle: string;
  description: string;
  hookBanner: string;
  durationSec: number;
  selfDeclaredMadeForKids: true;
  containsSyntheticMedia: boolean;
  relatedVideoTitle: string;
  tags: string[];
  scenes: Scene[];
}

export interface QACheckResult {
  name: string;
  passed: boolean;
  severity: "critical" | "warning";
  details: string;
}

export interface QAReport {
  assetId: string;
  assetKind: "long_form" | "short" | "thumbnail";
  checkedAtIso: string;
  overallPassed: boolean;
  checks: QACheckResult[];
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`Schema validation failed: ${message}`);
  }
}

export function validateCharacterBible(bible: CharacterBible): CharacterBible {
  assert(bible.characters.length >= 3, "CharacterBible must define at least 3 characters");
  for (const ch of bible.characters) {
    assert(ch.displayName.length > 0, `Character ${ch.id} missing displayName`);
    assert(
      ch.voiceProfile.stability >= 0 && ch.voiceProfile.stability <= 1,
      `Character ${ch.id} stability out of [0,1]`
    );
  }
  return bible;
}

export function validateEpisodeScript(ep: EpisodeScript): EpisodeScript {
  assert(ep.selfDeclaredMadeForKids === true, "Episode must declare selfDeclaredMadeForKids: true");
  assert(ep.seoTitle.length <= 100, "seoTitle exceeds 100 chars");
  assert(ep.chapters.length >= 3, "Episode must define >= 3 chapters");
  assert(ep.scenes.length >= 5, "Episode must define >= 5 scenes");
  for (const s of ep.scenes) {
    assert(s.lines.length >= 1, `Scene ${s.id} must have >= 1 dialogue line`);
  }
  return ep;
}

export function validateShortScript(short: ShortScript): ShortScript {
  assert(short.selfDeclaredMadeForKids === true, "Short must declare selfDeclaredMadeForKids: true");
  assert(short.durationSec >= 15 && short.durationSec <= 58, `Short ${short.id} duration must be 15-58s`);
  assert(short.seoTitle.length <= 100, "Short seoTitle exceeds 100 chars");
  assert(short.scenes.length >= 1, `Short ${short.id} must have >= 1 scene`);
  return short;
}
