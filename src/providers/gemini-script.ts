import { CHARACTER_BIBLE } from "../config/character-bible.ts";
import type { ChannelMode, StudioIdeaRequest, StudioScene, StudioVideoScript, VideoFormat } from "../schema/studio.ts";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface GeneratedPackageResult {
  marketResearch: {
    ctrAngle: string;
    targetKeywords: string[];
    monetizationPlaybook: string;
    shortsFunnelIdea: string;
  };
  script: StudioVideoScript;
}

function slugifyId(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "video-job"
  );
}

function formatTimestamp(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function normalizeScriptFromModel(
  raw: Partial<StudioVideoScript>,
  req: StudioIdeaRequest,
  jobId: string,
  source: "gemini_api" | "template_blueprint"
): StudioVideoScript {
  const isKids = req.channelMode === "kids_stem";
  const format: VideoFormat = req.format;
  const scenes: StudioScene[] = (raw.scenes ?? []).map((s, idx) => {
    const lines = (s.lines ?? []).length > 0
      ? s.lines!
      : [
          {
            speaker: isKids ? ("paws" as const) : ("narrator" as const),
            text: s.title || req.idea,
            emotion: "excited" as const,
            durationSec: Math.max(4, Math.min(12, s.durationSec || 8)),
            sfxCue: "pop" as const,
          },
        ];

    const linesSum = lines.reduce((acc, l) => acc + Math.max(2, Number(l.durationSec) || 6), 0);
    const sceneDuration = Math.max(5, Number(s.durationSec) || linesSum);

    return {
      id: s.id || `${jobId}-scene-${idx + 1}`,
      title: s.title || `Scene ${idx + 1}`,
      stage: s.stage || (format === "short" ? "short_hook" : idx === 0 ? "cold_open" : "story_beat"),
      durationSec: sceneDuration,
      backdropTheme: s.backdropTheme || (isKids ? "sky_observatory" : "riddle_stage"),
      veoPrompt: isKids
        ? `${CHARACTER_BIBLE.artDirection.keyframePromptPrefix}. ${s.veoPrompt || s.title || req.idea}`
        : `Cinematic high-retention YouTube video scene, crisp 4K motion, dynamic lighting, clean composition, no garbled text. ${s.veoPrompt || s.title || req.idea}`,
      activeCharacters: s.activeCharacters?.length
        ? s.activeCharacters
        : isKids
        ? ["paws", "pip"]
        : ["narrator"],
      diagram: s.diagram,
      riddle: s.riddle,
      lines: lines.map((l) => ({
        speaker: l.speaker || (isKids ? "paws" : "narrator"),
        text: String(l.text || "").trim() || req.idea,
        emotion: l.emotion || "excited",
        durationSec: Math.max(2, Number(l.durationSec) || 6),
        sfxCue: l.sfxCue || "none",
      })),
    };
  });

  const totalDuration = scenes.reduce((acc, s) => acc + s.durationSec, 0);
  let cursor = 0;
  const computedChapters = scenes.map((s) => {
    const ch = { timestamp: formatTimestamp(cursor), title: s.title };
    cursor += s.durationSec;
    return ch;
  });

  const chapters = (raw.chapters && raw.chapters.length >= 2 && raw.chapters[0]?.timestamp === "00:00")
    ? raw.chapters
    : computedChapters;

  const chapterLines = chapters.map((c) => `${c.timestamp} ${c.title}`).join("\n");
  const baseDesc = (raw.description || req.idea).trim();
  const description = baseDesc.includes("00:00")
    ? baseDesc
    : `${baseDesc}\n\nChapters:\n${chapterLines}`;

  const rawTags = Array.isArray(raw.tags) && raw.tags.length > 0 ? raw.tags : [req.idea.slice(0, 40), "youtube"];
  const safeTags = format === "long_form"
    ? rawTags.filter((t) => t.toLowerCase() !== "shorts" && t.toLowerCase() !== "#shorts")
    : Array.from(new Set([...rawTags, "Shorts"]));

  const safeTitle = (raw.seoTitle || raw.title || req.idea).slice(0, 98);

  return {
    id: slugifyId(jobId),
    channelMode: req.channelMode,
    format,
    seriesName: raw.seriesName || (isKids ? "Professor Paws & The Curiosity Clues" : "Curiosity Studio Originals"),
    title: (raw.title || req.idea).slice(0, 95),
    seoTitle: format === "long_form" ? safeTitle.replace(/#shorts/gi, "").trim() : safeTitle,
    thumbnailHeadline: (raw.thumbnailHeadline || req.idea.split(" ").slice(0, 4).join(" ")).toUpperCase().slice(0, 34),
    description: format === "long_form" ? description.replace(/#shorts/gi, "") : description,
    chapters,
    durationSec: totalDuration,
    selfDeclaredMadeForKids: isKids,
    containsSyntheticMedia: true,
    tags: safeTags,
    hookSummary: raw.hookSummary || `Opening 3-second curiosity hook for: ${req.idea}`,
    monetizationStrategy:
      raw.monetizationStrategy ||
      (isKids
        ? "Shorts-to-long-form Related Video funnel + series playlist auto-play + 8-min mid-roll/YPP watch hours"
        : "High-CTR search & browse packaging + 8+ min mid-roll eligibility + Shorts funnel"),
    scriptSource: source,
    scenes,
  };
}

function buildBlueprintPackage(req: StudioIdeaRequest, jobId: string): GeneratedPackageResult {
  const isKids = req.channelMode === "kids_stem";
  const isShort = req.format === "short";
  const topic = req.idea.trim();

  if (isShort) {
    const scenes: StudioScene[] = isKids
      ? [
          {
            id: `${jobId}-s1`,
            title: "Curiosity Cold Hook",
            stage: "short_hook",
            durationSec: 8,
            backdropTheme: "sky_observatory",
            veoPrompt: `Bright 3D cartoon ginger tabby cat with teal goggles and tiny teal owl looking amazed at a magical glowing science clue illustrating: ${topic}. Vibrant sky background, expressive wonder.`,
            activeCharacters: ["paws", "pip"],
            lines: [
              {
                speaker: "pip",
                text: `Wait a second, Professor Paws! How does ${topic} actually work?!`,
                emotion: "surprised",
                durationSec: 4,
                sfxCue: "whoosh",
              },
              {
                speaker: "paws",
                text: "Great question! Watch closely because the secret clue will blow your mind!",
                emotion: "excited",
                durationSec: 4,
                sfxCue: "pop",
              },
            ],
          },
          {
            id: `${jobId}-s2`,
            title: "Visual Discovery Clue",
            stage: "short_clue",
            durationSec: 8,
            backdropTheme: "cloud_kingdom",
            veoPrompt: `Friendly violet firefly robot projecting a glowing colorful animated science demonstration explaining ${topic}, sparkling particles, cheerful storybook aesthetic.`,
            activeCharacters: ["gizmo", "paws"],
            lines: [
              {
                speaker: "gizmo",
                text: `Scanner locked! Here is the big secret behind ${topic}, broken down step by step!`,
                emotion: "curious",
                durationSec: 5,
                sfxCue: "sparkle",
              },
              {
                speaker: "paws",
                text: "Nature uses tiny invisible forces working together like a superpower team!",
                emotion: "thoughtful",
                durationSec: 3,
                sfxCue: "chime",
              },
            ],
          },
          {
            id: `${jobId}-s3`,
            title: "Interactive Payoff & Subscribe Hook",
            stage: "short_riddle",
            durationSec: 8,
            backdropTheme: "riddle_stage",
            veoPrompt: `Professor Paws the ginger cat detective and Pip the owl cheering beside golden stars and a glowing clue badge celebrating the discovery of ${topic}.`,
            activeCharacters: ["paws", "pip"],
            lines: [
              {
                speaker: "paws",
                text: "Tap the related episode below to solve the full mystery with us!",
                emotion: "encouraging",
                durationSec: 5,
                sfxCue: "ding",
              },
              {
                speaker: "pip",
                text: "Hoo-ray! See you inside the Curiosity Lab!",
                emotion: "playful",
                durationSec: 3,
                sfxCue: "sparkle",
              },
            ],
          },
        ]
      : [
          {
            id: `${jobId}-s1`,
            title: "3-Second Pattern Interrupt Hook",
            stage: "short_hook",
            durationSec: 8,
            backdropTheme: "storm_mystery",
            veoPrompt: `Cinematic fast-push camera shot capturing an astonishing visual hook about ${topic}, dramatic studio lighting, vivid depth of field, high retention social media reel style.`,
            activeCharacters: ["narrator"],
            lines: [
              {
                speaker: "narrator",
                text: `Most people completely miss the surprising truth behind ${topic}.`,
                emotion: "surprised",
                durationSec: 4,
                sfxCue: "whoosh",
              },
              {
                speaker: "narrator",
                text: "Here is what actually happens in under thirty seconds.",
                emotion: "excited",
                durationSec: 4,
                sfxCue: "pop",
              },
            ],
          },
          {
            id: `${jobId}-s2`,
            title: "Core Visual Breakdown",
            stage: "short_clue",
            durationSec: 8,
            backdropTheme: "riddle_stage",
            veoPrompt: `Clean sleek visual transformation sequence illustrating the core mechanism of ${topic}, dynamic motion graphics atmosphere, vibrant contrast.`,
            activeCharacters: ["narrator"],
            lines: [
              {
                speaker: "narrator",
                text: `When you look closer at ${topic}, three hidden factors drive the entire result.`,
                emotion: "thoughtful",
                durationSec: 8,
                sfxCue: "sparkle",
              },
            ],
          },
          {
            id: `${jobId}-s3`,
            title: "Payoff & Subscribe CTA",
            stage: "cta_outro",
            durationSec: 8,
            backdropTheme: "sky_observatory",
            veoPrompt: `Triumphant golden sunrise reveal symbolizing mastery and insight about ${topic}, smooth camera orbit, uplifting cinematic finish.`,
            activeCharacters: ["narrator"],
            lines: [
              {
                speaker: "narrator",
                text: "Once you notice this pattern, you will see it everywhere. Follow and watch the full breakdown next!",
                emotion: "encouraging",
                durationSec: 8,
                sfxCue: "ding",
              },
            ],
          },
        ];

    return {
      marketResearch: {
        ctrAngle: `Curiosity-gap hook around "${topic}" designed for <3s scroll stop`,
        targetKeywords: [topic.toLowerCase(), isKids ? "science for kids" : "explained", "shorts", "curiosity"],
        monetizationPlaybook: isKids
          ? "High-frequency COPPA-safe Shorts funnel driving viewers via Related Video to 8-min episodes."
          : "High-retention Shorts discovery feeding long-form deep dives and channel subscriptions toward YPP.",
        shortsFunnelIdea: `Follow-up deep dive: "The Complete Guide to ${topic}"`,
      },
      script: normalizeScriptFromModel(
        {
          title: topic,
          seoTitle: `${topic.slice(0, 72)} #Shorts`,
          thumbnailHeadline: topic.split(" ").slice(0, 4).join(" "),
          description: `${topic}\n\nWatch the full episode on our channel! #Shorts`,
          hookSummary: `Immediate 3s curiosity interrupt on ${topic}`,
          tags: [topic, isKids ? "kids stem" : "explainer", "Shorts"],
          scenes,
        },
        req,
        jobId,
        "template_blueprint"
      ),
    };
  }

  // Long-form structured video (4 scenes ~32-40s default rapid Veo build or scaled when longer requested)
  const scenes: StudioScene[] = isKids
    ? [
        {
          id: `${jobId}-s1`,
          title: "Cold Open: Mystery Arrives!",
          stage: "cold_open",
          durationSec: 8,
          backdropTheme: "sky_observatory",
          veoPrompt: `Professor Paws, a warm ginger cat wearing teal goggles, and Pip, a tiny teal owl with a yellow scarf, gazing in amazement at a bright floating mystery clue about ${topic} inside a cozy sunlit treehouse science lab.`,
          activeCharacters: ["paws", "pip"],
          lines: [
            {
              speaker: "pip",
              text: `Whoa, Professor Paws! Today's mystery question just popped up: ${topic}!`,
              emotion: "surprised",
              durationSec: 4,
              sfxCue: "whoosh",
            },
            {
              speaker: "paws",
              text: "Every big mystery starts with one curious question! Let's investigate together!",
              emotion: "excited",
              durationSec: 4,
              sfxCue: "pop",
            },
          ],
        },
        {
          id: `${jobId}-s2`,
          title: "Clue 1: Zooming Inside the Science",
          stage: "setup_clues",
          durationSec: 8,
          backdropTheme: "cloud_kingdom",
          veoPrompt: `Dr. Gizmo the friendly violet floating firefly robot projecting shimmering holographic science clues demonstrating ${topic}, bright kid-safe colors, playful animated sparkles.`,
          activeCharacters: ["gizmo", "pip"],
          diagram: {
            heading: `CLUE #1: ${topic.toUpperCase().slice(0, 32)}`,
            diagramType: "cloud_droplets",
            highlightLabel: "Step-by-step discovery!",
            factBullets: [
              `First clue about ${topic}`,
              "Look at how tiny forces work together",
              "Ask: what changes if heat or motion speeds up?",
            ],
          },
          lines: [
            {
              speaker: "gizmo",
              text: `Curiosity Scanner activated! Look closely at how ${topic} works from the inside out!`,
              emotion: "curious",
              durationSec: 8,
              sfxCue: "sparkle",
            },
          ],
        },
        {
          id: `${jobId}-s3`,
          title: "Interactive Clue Clock Challenge",
          stage: "riddle_pause",
          durationSec: 8,
          backdropTheme: "riddle_stage",
          veoPrompt: `Colorful animated game-show stage inside a treehouse lab with a glowing golden countdown timer and Professor Paws holding a magnifying glass inviting kids to guess the answer to ${topic}.`,
          activeCharacters: ["paws", "gizmo"],
          riddle: {
            question: `Quick Clue Clock Challenge about ${topic}: what is the key secret?`,
            options: [
              { label: "A", text: "Invisible tiny particles & energy working together" },
              { label: "B", text: "Magic invisible glue" },
              { label: "C", text: "Sleeping giants" },
            ],
            correctOption: "A",
            countdownSec: 5,
            revealExplanation: "Tiny particles and natural energy work together like a superpower team!",
          },
          lines: [
            {
              speaker: "paws",
              text: "Can you guess the answer before our Clue Clock hits zero? Shout it out!",
              emotion: "playful",
              durationSec: 8,
              sfxCue: "tick",
            },
          ],
        },
        {
          id: `${jobId}-s4`,
          title: "Discovery Reveal & Next Adventure",
          stage: "cliffhanger",
          durationSec: 8,
          backdropTheme: "treehouse_lab",
          veoPrompt: `Professor Paws, Pip the owl, and Dr. Gizmo cheering happily under golden confetti light in their treehouse observatory celebrating solving ${topic}.`,
          activeCharacters: ["paws", "pip", "gizmo"],
          lines: [
            {
              speaker: "paws",
              text: `Mystery solved! Now you know the real science behind ${topic}. Subscribe for our next Curiosity Clue!`,
              emotion: "encouraging",
              durationSec: 8,
              sfxCue: "ding",
            },
          ],
        },
      ]
    : [
        {
          id: `${jobId}-s1`,
          title: "Cold Open: The Big Hook",
          stage: "cold_open",
          durationSec: 8,
          backdropTheme: "storm_mystery",
          veoPrompt: `Dramatic cinematic opening shot introducing ${topic}, sleek high-contrast studio lighting, smooth camera push-in, intriguing visual mystery.`,
          activeCharacters: ["narrator"],
          lines: [
            {
              speaker: "narrator",
              text: `What if everything you assumed about ${topic} missed the most important piece of the puzzle?`,
              emotion: "surprised",
              durationSec: 8,
              sfxCue: "whoosh",
            },
          ],
        },
        {
          id: `${jobId}-s2`,
          title: "Breaking Down the Mechanism",
          stage: "setup_clues",
          durationSec: 8,
          backdropTheme: "sky_observatory",
          veoPrompt: `Clean visual documentary scene illustrating the real mechanics behind ${topic}, crisp dynamic movement, vivid color palette.`,
          activeCharacters: ["narrator"],
          lines: [
            {
              speaker: "narrator",
              text: `Let's unpack what is really happening behind ${topic} and why it matters right now.`,
              emotion: "curious",
              durationSec: 8,
              sfxCue: "pop",
            },
          ],
        },
        {
          id: `${jobId}-s3`,
          title: "The Turning Point Insight",
          stage: "experiment_reveal",
          durationSec: 8,
          backdropTheme: "riddle_stage",
          veoPrompt: `Bold conceptual transformation visual revealing the surprising breakthrough about ${topic}, luminous glowing focal point, fluid camera orbit.`,
          activeCharacters: ["narrator"],
          lines: [
            {
              speaker: "narrator",
              text: `Here is the key breakthrough that connects every piece of ${topic} into one clear picture.`,
              emotion: "excited",
              durationSec: 8,
              sfxCue: "sparkle",
            },
          ],
        },
        {
          id: `${jobId}-s4`,
          title: "Key Takeaway & Subscribe CTA",
          stage: "cta_outro",
          durationSec: 8,
          backdropTheme: "treehouse_lab",
          veoPrompt: `Inspiring wide cinematic closing shot bathed in warm golden light symbolizing future mastery of ${topic}, calm confident camera pull-back.`,
          activeCharacters: ["narrator"],
          lines: [
            {
              speaker: "narrator",
              text: `Drop your thoughts below, subscribe for the next deep dive, and watch the next recommended video on screen!`,
              emotion: "encouraging",
              durationSec: 8,
              sfxCue: "ding",
            },
          ],
        },
      ];

  return {
    marketResearch: {
      ctrAngle: `High-curiosity promise answering "${topic}" with immediate visual payoff`,
      targetKeywords: [topic.toLowerCase(), isKids ? "kids science mystery" : "deep dive explainer", "youtube"],
      monetizationPlaybook: isKids
        ? "Series playlist retention + companion Shorts funnel + COPPA-compliant YPP watch-hour build"
        : "High-retention storytelling + clickable chapters + browse/search optimization for YPP RPM",
      shortsFunnelIdea: `Cut 3 punchy 24s Shorts hooks from "${topic}" linking back to this main video.`,
    },
    script: normalizeScriptFromModel(
      {
        title: topic,
        seoTitle: isKids
          ? `${topic.slice(0, 62)} | Professor Paws Science Mystery`
          : `${topic.slice(0, 78)} (Full Breakdown)`,
        thumbnailHeadline: topic.split(" ").slice(0, 4).join(" "),
        description: `${topic}\n\nExplore the full story, visual scenes, and key takeaways!`,
        hookSummary: `Strong curiosity opening hook for ${topic}`,
        tags: [topic, isKids ? "science for kids" : "explainer", "curiosity"],
        scenes,
      },
      req,
      jobId,
      "template_blueprint"
    ),
  };
}

export async function generateVideoPackageFromIdea(
  req: StudioIdeaRequest,
  jobId: string
): Promise<GeneratedPackageResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildBlueprintPackage(req, jobId);
  }

  const isKids: boolean = req.channelMode === "kids_stem";
  const isShort = req.format === "short";
  const desiredSceneCount = isShort ? 3 : 4;
  const targetSec = req.targetDurationSec ?? (isShort ? 24 : 32);

  const systemPrompt = isKids
    ? `You are an elite YouTube Kids (ages 5-10) STEM Showrunner and Market Strategist for "Professor Paws & The Curiosity Clues".
Characters available: "paws" (Professor Paws, ginger cat detective), "pip" (Pip, curious little owl), "gizmo" (Dr. Gizmo, firefly hologram robot), "narrator".
MUST follow COPPA & YouTube Made-for-Kids safety: zero violence, zero unsafe words, engaging curiosity clues, and crisp visual scene prompts for Google Veo.`
    : `You are an elite YouTube Strategist, Scriptwriter, and Veo Video Director focused on rapid subscriber growth and YPP monetization.
Use speaker "narrator" for dialogue lines. Craft magnetic 3-second opening hooks, clear payoff beats, and vivid cinematic prompts for Google Veo video generation.`;

  const userPrompt = `Turn this video idea into a complete production JSON package:
- Video Idea: ${req.idea}
- Channel Mode: ${isKids ? "Kids 5-10 STEM (Professor Paws)" : "General / Custom YouTube Channel"}
- Format: ${isShort ? "YouTube Short (9:16 vertical, ~24s)" : `Long-Form YouTube Video (16:9 horizontal, ~${targetSec}s across ${desiredSceneCount} rich Veo-backed scenes)`}
- Target Audience: ${req.targetAudience || (isKids ? "Kids ages 5-10 & parents" : "Broad curious YouTube audience")}
- Monetization Focus: ${req.monetizationGoal || "Maximize CTR, retention, and rapid YouTube Partner Program growth"}

Return ONLY valid JSON matching this exact shape:
{
  "marketResearch": {
    "ctrAngle": "string",
    "targetKeywords": ["string"],
    "monetizationPlaybook": "string",
    "shortsFunnelIdea": "string"
  },
  "script": {
    "seriesName": "string",
    "title": "string",
    "seoTitle": "string (max 95 chars, include #Shorts ONLY if format is short)",
    "thumbnailHeadline": "2-4 punchy uppercase words",
    "description": "Engaging YouTube description with 00:00 chapters",
    "tags": ["string"],
    "hookSummary": "string",
    "monetizationStrategy": "string",
    "scenes": [
      {
        "id": "scene-1",
        "title": "Short scene title",
        "stage": "${isShort ? "short_hook | short_clue | short_riddle" : "cold_open | setup_clues | riddle_pause | experiment_reveal | cliffhanger | story_beat | cta_outro"}",
        "durationSec": 8,
        "backdropTheme": "sky_observatory | cloud_kingdom | treehouse_lab | storm_mystery | riddle_stage",
        "veoPrompt": "Rich single-shot visual prompt for Google Veo video generation (describe subject, setting, action, camera movement, lighting; NO on-screen text)",
        "activeCharacters": ["${isKids ? "paws" : "narrator"}"],
        "lines": [
          {
            "speaker": "${isKids ? "paws | pip | gizmo | narrator" : "narrator"}",
            "text": "Spoken voiceover line (~15-22 words per 8s scene)",
            "emotion": "curious | excited | thoughtful | playful | surprised | encouraging",
            "durationSec": 8,
            "sfxCue": "none | pop | whoosh | chime | tick | ding | sparkle"
          }
        ]
      }
    ]
  }
}
Generate exactly ${desiredSceneCount} scenes with vivid, distinct Google Veo prompts and engaging spoken narration.`;

  for (const model of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
    try {
      const res = await fetch(`${GEMINI_API_BASE}/models/${model}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7,
          },
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        if (res.status === 404) continue;
        throw new Error(`Gemini script generation failed (${res.status}): ${errBody}`);
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error("Gemini returned empty script content.");
      }

      const parsed = JSON.parse(rawText) as {
        marketResearch?: GeneratedPackageResult["marketResearch"];
        script?: Partial<StudioVideoScript>;
      };

      const script = normalizeScriptFromModel(parsed.script ?? {}, req, jobId, "gemini_api");
      const marketResearch = parsed.marketResearch ?? {
        ctrAngle: script.hookSummary,
        targetKeywords: script.tags.slice(0, 6),
        monetizationPlaybook: script.monetizationStrategy,
        shortsFunnelIdea: `Repurpose "${script.title}" into 3 vertical Shorts teasers.`,
      };

      return { marketResearch, script };
    } catch (err) {
      if (model === "gemini-2.0-flash") {
        throw err;
      }
    }
  }

  return buildBlueprintPackage(req, jobId);
}
