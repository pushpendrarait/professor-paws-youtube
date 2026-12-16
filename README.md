# Paperclip Autonomous YouTube Studio (`professor-paws-youtube`)

End-to-end multi-agent YouTube video creation, Google Veo generation, assembly, download, human approval, and automated YouTube publishing platform running on **Paperclip**.

Supports **both** channel modes:
- **Kids 5–10 STEM (*Professor Paws & The Curiosity Clues*)**: COPPA `selfDeclaredMadeForKids: true`, character-locked storyboards, 10s Clue Clock interactive riddles, and Shorts `Related Video` funnels.
- **General / Custom Video Ideas**: Enter any topic/idea and generate high-CTR YouTube scripts, Google Veo scenes, mastered voiceover, 1280×720 thumbnails, and YPP-ready SEO metadata (`selfDeclaredMadeForKids: false`).

## Architecture
- **Paperclip Agent Company (`http://127.0.0.1:3100`):**
  - `Antigravity Lead` (CEO) coordinating 6 active specialists in `YouTubeChannel`:
    - `YouTubeMarketResearcher` — CTR hooks, keywords & YPP monetization strategy
    - `KidsContentProducer` — Structured scene-by-scene scripts & dialogue
    - `ThumbnailVisualDesigner` — Google Veo scene prompts & 1280×720 thumbnails
    - `VideoPipelineEngineer` — Google Veo (`predictLongRunning`), multi-tier TTS (`ElevenLabs` → `Gemini TTS` → `Windows Speech`), `-14 LUFS` audio mastering, and FFmpeg / Remotion `.mp4` assembly
    - `KidsSafetyQAReviewer` — COPPA, YPP policy, and `.mp4` integrity checks
    - `YouTubeGrowthPublisher` — Human approval gate + YouTube Data API v3 upload (`videos.insert`, `thumbnails.set`, `playlistItems.insert`)
- **Dedicated Studio Web UI & API (`http://127.0.0.1:3200`):** `src/studio/server.ts` + `web/`
- **Native Paperclip Plugin (`http://127.0.0.1:3100/ANT/youtube-studio`):** `paperclip-plugin/` (`pushp.youtube-studio`)

## Quick Start
1. Ensure Paperclip server is running (`C:\Users\pushp\googlews\paperclip-orchestrator` → `npm start`).
2. Start the Studio server + Web UI:
   ```powershell
   npm install
   npm run build:web
   npm run studio:web
   ```
3. Open either UI:
   - **Dedicated Studio Web UI:** `http://127.0.0.1:3200`
   - **Paperclip Integrated Plugin:** `http://127.0.0.1:3100/ANT/youtube-studio`
4. Under **Google Veo & YouTube Auth**:
   - Add your `GEMINI_API_KEY` (powers Gemini Scripts + Google Veo video generation + Gemini TTS).
   - Paste your Google Cloud OAuth `client_secret.json` and click **Authorize YouTube Channel (OAuth 2.0)**.
5. Enter a video idea, watch the Paperclip agents generate the script, Veo video, and full `.mp4`, preview/download the video, and click **Approve & Publish to YouTube**.
