import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube",
  "https://www.googleapis.com/auth/youtube.force-ssl",
];

export interface OAuthClientConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function loadOAuthClientConfig(customRedirectUri?: string): OAuthClientConfig {
  const secretPath = process.env.YOUTUBE_CLIENT_SECRET_PATH?.trim() || "./client_secret.json";
  const resolved = path.resolve(secretPath);

  if (fs.existsSync(resolved)) {
    const raw = JSON.parse(fs.readFileSync(resolved, "utf8")) as {
      installed?: { client_id: string; client_secret: string; redirect_uris?: string[] };
      web?: { client_id: string; client_secret: string; redirect_uris?: string[] };
    };
    const cfg = raw.installed ?? raw.web;
    if (cfg?.client_id && cfg?.client_secret) {
      return {
        clientId: cfg.client_id,
        clientSecret: cfg.client_secret,
        redirectUri: customRedirectUri ?? "http://localhost:8765/oauth2callback",
      };
    }
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      `Missing Google OAuth credentials. Place client_secret.json at ${resolved} or set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.`
    );
  }

  return {
    clientId,
    clientSecret,
    redirectUri: customRedirectUri ?? "http://localhost:8765/oauth2callback",
  };
}

export function buildYouTubeAuthUrl(customRedirectUri?: string): { authUrl: string; redirectUri: string } {
  const cfg = loadOAuthClientConfig(customRedirectUri);
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", cfg.clientId);
  authUrl.searchParams.set("redirect_uri", cfg.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("access_type", "offline");
  authUrl.searchParams.set("prompt", "consent");
  authUrl.searchParams.set("scope", SCOPES.join(" "));
  return { authUrl: authUrl.toString(), redirectUri: cfg.redirectUri };
}

export async function completeYouTubeOAuthCode(code: string, customRedirectUri?: string): Promise<{ refreshToken: string }> {
  const cfg = loadOAuthClientConfig(customRedirectUri);
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      redirect_uri: cfg.redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`OAuth code exchange failed (${tokenRes.status}): ${await tokenRes.text()}`);
  }
  const tokens = (await tokenRes.json()) as { refresh_token?: string; scope?: string };
  if (!tokens.refresh_token) {
    throw new Error("No refresh_token returned. Revoke prior app grant in Google Account permissions and retry.");
  }

  fs.writeFileSync(
    path.resolve("./token.json"),
    JSON.stringify({ savedAtIso: new Date().toISOString(), scope: tokens.scope }, null, 2)
  );

  const envPath = path.resolve("./.env");
  const existingEnv = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const lines = existingEnv
    .split(/\r?\n/)
    .filter(
      (l) =>
        !l.startsWith("YOUTUBE_REFRESH_TOKEN=") &&
        !l.startsWith("GOOGLE_CLIENT_ID=") &&
        !l.startsWith("GOOGLE_CLIENT_SECRET=")
    );
  lines.push(`GOOGLE_CLIENT_ID=${cfg.clientId}`);
  lines.push(`GOOGLE_CLIENT_SECRET=${cfg.clientSecret}`);
  lines.push(`YOUTUBE_REFRESH_TOKEN=${tokens.refresh_token}`);
  fs.writeFileSync(envPath, lines.filter(Boolean).join("\n") + "\n", "utf8");

  process.env.GOOGLE_CLIENT_ID = cfg.clientId;
  process.env.GOOGLE_CLIENT_SECRET = cfg.clientSecret;
  process.env.YOUTUBE_REFRESH_TOKEN = tokens.refresh_token;

  return { refreshToken: tokens.refresh_token };
}

export async function exchangeRefreshTokenForAccessToken(cfg: OAuthClientConfig, refreshToken: string): Promise<string> {
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    throw new Error(`OAuth token refresh failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error("OAuth token refresh returned no access_token.");
  }
  return data.access_token;
}

export async function fetchConnectedYouTubeChannel(): Promise<{
  connected: boolean;
  channelId?: string;
  title?: string;
  customUrl?: string;
  subscriberCount?: string;
  viewCount?: string;
  videoCount?: string;
  error?: string;
}> {
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN?.trim();
  if (!refreshToken) {
    return { connected: false, error: "YOUTUBE_REFRESH_TOKEN not configured yet." };
  }
  try {
    const cfg = loadOAuthClientConfig();
    const accessToken = await exchangeRefreshTokenForAccessToken(cfg, refreshToken);
    const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      return { connected: false, error: `YouTube API channels.list failed (${res.status}): ${await res.text()}` };
    }
    const json = (await res.json()) as {
      items?: Array<{
        id?: string;
        snippet?: { title?: string; customUrl?: string };
        statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
      }>;
    };
    const ch = json.items?.[0];
    if (!ch) {
      return { connected: false, error: "No YouTube channel found on the authorized Google account." };
    }
    return {
      connected: true,
      channelId: ch.id,
      title: ch.snippet?.title,
      customUrl: ch.snippet?.customUrl,
      subscriberCount: ch.statistics?.subscriberCount,
      viewCount: ch.statistics?.viewCount,
      videoCount: ch.statistics?.videoCount,
    };
  } catch (err) {
    return { connected: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function runLocalOAuthBootstrap(): Promise<void> {
  const { authUrl } = buildYouTubeAuthUrl();

  console.log("\n=== YouTube Studio OAuth 2.0 Setup ===");
  console.log("1. Open this URL in your browser and authorize your YouTube channel:");
  console.log(`\n${authUrl}\n`);
  console.log("2. Waiting for callback on http://localhost:8765/oauth2callback ...\n");

  const code = await new Promise<string>((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (!req.url?.startsWith("/oauth2callback")) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const reqUrl = new URL(req.url, "http://localhost:8765");
      const authCode = reqUrl.searchParams.get("code");
      const error = reqUrl.searchParams.get("error");
      if (error || !authCode) {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end(`<h2>Authorization failed</h2><p>${error ?? "Missing code"}</p>`);
        server.close();
        reject(new Error(`OAuth failed: ${error ?? "missing code"}`));
        return;
      }
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<h2>YouTube OAuth Connected!</h2><p>You can close this tab and return to the Studio UI.</p>");
      server.close();
      resolve(authCode);
    });
    server.listen(8765, "127.0.0.1");
  });

  await completeYouTubeOAuthCode(code);
  console.log("Success! Saved refresh token to local .env (gitignored). Ready for automated uploads.");
}
