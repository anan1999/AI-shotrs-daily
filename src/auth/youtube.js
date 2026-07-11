export const YOUTUBE_UPLOAD_SCOPE = "https://www.googleapis.com/auth/youtube.upload";
export const YOUTUBE_CHANNEL_SCOPE = "https://www.googleapis.com/auth/youtube";
export const YOUTUBE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const YOUTUBE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

export function hasYoutubeRefreshConfig(env = process.env) {
  return Boolean(env.YOUTUBE_CLIENT_ID && env.YOUTUBE_REFRESH_TOKEN);
}

export function hasYoutubeDirectToken(env = process.env) {
  return Boolean(env.YOUTUBE_ACCESS_TOKEN);
}

export async function getYoutubeAccessToken(env = process.env) {
  if (env.YOUTUBE_ACCESS_TOKEN) return env.YOUTUBE_ACCESS_TOKEN;

  if (!hasYoutubeRefreshConfig(env)) {
    throw new Error(
      "Missing YouTube OAuth config. Set YOUTUBE_CLIENT_ID and YOUTUBE_REFRESH_TOKEN (YOUTUBE_CLIENT_SECRET is optional for Desktop/PKCE clients), or set a short-lived YOUTUBE_ACCESS_TOKEN."
    );
  }

  const body = new URLSearchParams({
    client_id: env.YOUTUBE_CLIENT_ID,
    refresh_token: env.YOUTUBE_REFRESH_TOKEN,
    grant_type: "refresh_token"
  });
  if (env.YOUTUBE_CLIENT_SECRET) body.set("client_secret", env.YOUTUBE_CLIENT_SECRET);

  const response = await fetch(YOUTUBE_TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(
      `Could not refresh YouTube access token: ${response.status} ${JSON.stringify(payload)}`
    );
  }

  return payload.access_token;
}

export function buildYoutubeAuthUrl({ clientId, redirectUri, state, codeChallenge, scope = YOUTUBE_UPLOAD_SCOPE }) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state
  });
  if (codeChallenge) {
    params.set("code_challenge", codeChallenge);
    params.set("code_challenge_method", "S256");
  }
  return `${YOUTUBE_AUTH_URL}?${params.toString()}`;
}
