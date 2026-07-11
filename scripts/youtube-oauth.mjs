#!/usr/bin/env node
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDotEnv } from "../src/env.js";
import { buildYoutubeAuthUrl, YOUTUBE_CHANNEL_SCOPE, YOUTUBE_TOKEN_URL, YOUTUBE_UPLOAD_SCOPE } from "../src/auth/youtube.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotEnv();
const args = parseArgs(process.argv.slice(2));

const port = Number(process.env.YOUTUBE_OAUTH_PORT || 53682);
const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
const clientId = process.env.YOUTUBE_CLIENT_ID;
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
const scope = resolveScope(args.scope || args.scopes || "upload");

if (!clientId) {
  console.log(`Missing YouTube OAuth client config.

1. Create or select a Google Cloud project.
2. Enable YouTube Data API v3.
3. Create an OAuth client for a Desktop app, or a Web app with this redirect URI:
   ${redirectUri}
4. Put values in .env:
   YOUTUBE_CLIENT_ID=...
   YOUTUBE_CLIENT_SECRET=...   # optional for Desktop clients that use PKCE
5. Re-run:
   node scripts/youtube-oauth.mjs
`);
  process.exit(1);
}

const state = randomBytes(16).toString("hex");
const codeVerifier = base64Url(randomBytes(64));
const codeChallenge = base64Url(createHash("sha256").update(codeVerifier).digest());
const authUrl = buildYoutubeAuthUrl({
  clientId,
  redirectUri,
  state,
  codeChallenge: clientSecret ? undefined : codeChallenge,
  scope
});

console.log(`Open this URL in your browser and approve YouTube access for scopes: ${scope}`);
console.log(authUrl);
console.log("");
console.log(`Waiting for callback on ${redirectUri}`);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, redirectUri);
    if (url.pathname !== "/oauth2callback") {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const returnedState = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const error = url.searchParams.get("error");

    if (error) throw new Error(`OAuth error: ${error}`);
    if (!code) throw new Error("OAuth callback did not include a code.");
    if (returnedState !== state) throw new Error("OAuth state mismatch.");

    const body = new URLSearchParams({
      client_id: clientId,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri
    });
    if (clientSecret) body.set("client_secret", clientSecret);
    else body.set("code_verifier", codeVerifier);

    const tokenResponse = await fetch(YOUTUBE_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body
    });
    const tokenPayload = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenPayload.refresh_token) {
      throw new Error(
        `Token exchange failed: ${tokenResponse.status} ${JSON.stringify(tokenPayload)}`
      );
    }

    await updateEnvValue("YOUTUBE_REFRESH_TOKEN", tokenPayload.refresh_token);

    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("YouTube OAuth connected. You can close this tab and return to Codex.");
    console.log("Saved YOUTUBE_REFRESH_TOKEN to .env");
    server.close();
  } catch (error) {
    res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    res.end(error.message);
    console.error(error.message);
    server.close();
  }
});

server.listen(port, "127.0.0.1");

async function updateEnvValue(key, value) {
  const envPath = path.join(root, ".env");
  const current = existsSync(envPath) ? await readFile(envPath, "utf8") : "";
  const escaped = value.replaceAll("\\", "\\\\").replaceAll("\n", "");
  const line = `${key}=${escaped}`;

  if (new RegExp(`^${key}=.*$`, "m").test(current)) {
    await writeFile(envPath, current.replace(new RegExp(`^${key}=.*$`, "m"), line), "utf8");
  } else {
    await writeFile(envPath, `${current.trimEnd()}\n${line}\n`, "utf8");
  }
}

function base64Url(buffer) {
  return buffer
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function resolveScope(value) {
  if (value === "channel") return `${YOUTUBE_UPLOAD_SCOPE} ${YOUTUBE_CHANNEL_SCOPE}`;
  if (value === "upload") return YOUTUBE_UPLOAD_SCOPE;
  return String(value).split(",").join(" ");
}

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    parsed[key] = next && !next.startsWith("--") ? next : true;
    if (parsed[key] === next) index += 1;
  }
  return parsed;
}
