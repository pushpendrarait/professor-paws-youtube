import fs from "node:fs";
import path from "node:path";
import { exchangeRefreshTokenForAccessToken, loadOAuthClientConfig } from "./auth.ts";

export interface UploadJobInput {
  assetId: string;
  videoPath: string;
  thumbnailPath?: string;
  title: string;
  description: string;
  tags: string[];
  publishAtIso?: string;
  privacyStatus: "private" | "unlisted" | "public";
  selfDeclaredMadeForKids: boolean;
  containsSyntheticMedia: boolean;
  playlistTitle?: string;
  categoryId?: string;
}

export interface UploadJobResult {
  assetId: string;
  dryRun: boolean;
  videoId?: string;
  youtubeUrl?: string;
  studioUrl?: string;
  thumbnailUploaded: boolean;
  playlistItemId?: string;
  quotaUnitsEstimated: number;
  uploadBucketCallsUsed: number;
  payloadPreview: Record<string, unknown>;
}

export async function uploadVideoToYouTube(
  job: UploadJobInput,
  options: { dryRun: boolean }
): Promise<UploadJobResult> {
  const absVideo = path.resolve(job.videoPath);
  if (!options.dryRun && !fs.existsSync(absVideo)) {
    throw new Error(`Video file not found for upload: ${absVideo}`);
  }
  if (job.thumbnailPath && !options.dryRun && !fs.existsSync(path.resolve(job.thumbnailPath))) {
    throw new Error(`Thumbnail file not found for upload: ${job.thumbnailPath}`);
  }

  const effectivePrivacy = job.publishAtIso ? "private" : job.privacyStatus;

  const requestBody = {
    snippet: {
      title: job.title,
      description: job.description,
      tags: job.tags,
      categoryId: job.categoryId ?? "27",
      defaultLanguage: "en",
    },
    status: {
      privacyStatus: effectivePrivacy,
      publishAt: job.publishAtIso,
      selfDeclaredMadeForKids: job.selfDeclaredMadeForKids,
      containsSyntheticMedia: job.containsSyntheticMedia,
    },
  };

  const quotaUnitsEstimated = 1 + (job.thumbnailPath ? 50 : 0) + (job.playlistTitle ? 50 : 0);

  if (options.dryRun) {
    return {
      assetId: job.assetId,
      dryRun: true,
      thumbnailUploaded: Boolean(job.thumbnailPath),
      quotaUnitsEstimated,
      uploadBucketCallsUsed: 1,
      payloadPreview: requestBody,
    };
  }

  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN?.trim();
  if (!refreshToken) {
    throw new Error("Missing YOUTUBE_REFRESH_TOKEN in .env. Connect YouTube OAuth first.");
  }

  const cfg = loadOAuthClientConfig();
  const accessToken = await exchangeRefreshTokenForAccessToken(cfg, refreshToken);
  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
  };

  // Step 1: Initiate resumable upload session
  const videoBytes = fs.readFileSync(absVideo);
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(videoBytes.byteLength),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify(requestBody),
    }
  );

  if (!initRes.ok) {
    throw new Error(`YouTube resumable upload init failed (${initRes.status}): ${await initRes.text()}`);
  }
  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("YouTube resumable upload init returned no Location header.");
  }

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(videoBytes.byteLength),
    },
    body: videoBytes,
  });

  if (!uploadRes.ok) {
    throw new Error(`YouTube video upload failed (${uploadRes.status}): ${await uploadRes.text()}`);
  }
  const inserted = (await uploadRes.json()) as { id?: string };
  const videoId = inserted.id;
  if (!videoId) {
    throw new Error("YouTube upload succeeded without returning a videoId.");
  }

  // Step 2: Set 1280x720 custom thumbnail (non-fatal if channel hasn't verified phone for custom thumbnails yet)
  let thumbnailUploaded = false;
  if (job.thumbnailPath) {
    const thumbBytes = fs.readFileSync(path.resolve(job.thumbnailPath));
    const thumbRes = await fetch(
      `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`,
      {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "image/png",
        },
        body: thumbBytes,
      }
    );
    if (thumbRes.ok) {
      thumbnailUploaded = true;
    } else if (thumbRes.status !== 403) {
      throw new Error(`YouTube thumbnails.set failed (${thumbRes.status}): ${await thumbRes.text()}`);
    }
  }

  // Step 3: Route into themed Series Playlist
  let playlistItemId: string | undefined;
  if (job.playlistTitle) {
    const listRes = await fetch(
      "https://www.googleapis.com/youtube/v3/playlists?part=snippet&mine=true&maxResults=50",
      { headers: authHeaders }
    );
    const listData = (await listRes.json()) as { items?: Array<{ id?: string; snippet?: { title?: string } }> };
    let playlistId = listData.items?.find(
      (p) => p.snippet?.title?.toLowerCase() === job.playlistTitle?.toLowerCase()
    )?.id;

    if (!playlistId) {
      const createRes = await fetch("https://www.googleapis.com/youtube/v3/playlists?part=snippet,status", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          snippet: {
            title: job.playlistTitle,
            description: `Series playlist: ${job.playlistTitle}`,
          },
          status: { privacyStatus: "public" },
        }),
      });
      const created = (await createRes.json()) as { id?: string };
      playlistId = created.id;
    }

    if (playlistId) {
      const itemRes = await fetch("https://www.googleapis.com/youtube/v3/playlistItems?part=snippet", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({
          snippet: {
            playlistId,
            resourceId: { kind: "youtube#video", videoId },
          },
        }),
      });
      const itemData = (await itemRes.json()) as { id?: string };
      playlistItemId = itemData.id;
    }
  }

  return {
    assetId: job.assetId,
    dryRun: false,
    videoId,
    youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
    studioUrl: `https://studio.youtube.com/video/${videoId}/edit`,
    thumbnailUploaded,
    playlistItemId,
    quotaUnitsEstimated,
    uploadBucketCallsUsed: 1,
    payloadPreview: requestBody,
  };
}
