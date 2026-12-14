# Professor Paws & The Curiosity Clues — Tier 2 Automated YouTube Studio

Automated kids (ages 5–10) STEM mystery & interactive riddle YouTube production and publishing studio.

## Architecture
- **Character Bible & Art Direction:** `src/config/character-bible.ts` -> exported to `assets/character-bible.json`
- **Episode 1 & Shorts Launch Batch:** `src/content/episode-01.ts` & `src/content/episode-01-shorts.ts`
- **Tier 2 Hybrid Providers:**
  - `src/providers/elevenlabs.ts`: ElevenLabs Pro multi-character TTS (`+` deterministic offline WAV fallback for local testing)
  - `src/providers/visuals.ts`: Character-locked Keyframe + I2V Hero Shot prompt & cost manifest generator
- **Programmatic Remotion & FFmpeg Assembly:**
  - `src/remotion/compositions/EpisodeLongForm.tsx` (`1920x1080`, 30fps, interactive 10s Clue Clock, word-highlighted captions)
  - `src/remotion/compositions/ShortTeaser.tsx` (`1080x1920`, 30fps, 9:16 safe-zone layout + Related Video CTA)
  - `src/remotion/compositions/ThumbnailCanvas.tsx` (`1280x720` PNG < 2MB)
  - `src/audio/mastering.ts`: FFmpeg `-14 LUFS / -1.0 dBTP` AAC 48kHz loudness mastering
- **COPPA / Made-for-Kids Safety QA:** `src/qa/coppa-safety-qa.ts`
- **YouTube Data API v3 Automation:** `src/youtube/auth.ts` & `src/youtube/uploader.ts` (`videos.insert`, `thumbnails.set`, `playlists.insert` / `playlistItems.insert`)
- **30-Day Launch & Growth Schedule:** `src/growth/launch-calendar.ts`

## Quick Start
1. Copy `.env.example` to `.env` and place your Google Cloud OAuth `client_secret.json` at the repo root (both are gitignored).
2. Connect your YouTube channel OAuth refresh token locally:
   ```bash
   npm run auth:youtube
   ```
3. Run typecheck, unit tests, and batch export:
   ```bash
   npm run typecheck
   npm test
   npm run cli -- export:batch
   ```
4. Render deliverables & run COPPA QA:
   ```bash
   npm run render:thumb
   npm run render:short
   npm run render:episode-preview
   npm run qa:ep01
   npm run upload:dry-run
   ```
5. Preview interactively in Remotion Studio:
   ```bash
   npm run studio
   ```
