# Integrations

This project keeps paid and external actions behind explicit switches.

## YouTube Upload

Recommended flow:

1. In Google Cloud, enable YouTube Data API v3.
2. Create OAuth credentials.
3. Add this redirect URI if using a web OAuth client:

```text
http://127.0.0.1:53682/oauth2callback
```

4. Put these in `.env`:

```text
YOUTUBE_CLIENT_ID=...
YOUTUBE_CLIENT_SECRET=...
```

5. Run:

```powershell
npm.cmd run youtube:oauth
```

6. Open the printed URL, approve upload access, and return after the browser callback succeeds.
7. Enable real uploads:

```powershell
npm.cmd run youtube:enable-real-upload
```

8. Upload the AI preview as private:

```powershell
npm.cmd run upload -- --video video-ai-preview.mp4 --real
```

## HeyGen

Set:

```text
HEYGEN_API_KEY=...
HEYGEN_AVATAR_ID=...
HEYGEN_VOICE_ID=...
```

Run a dry-run payload:

```powershell
npm.cmd run provider:heygen
```

Keep `config/video_providers.json` provider `heygen.enabled=false` until the account, avatar, voice, and cost are confirmed.

After confirming cost and credentials, enable `heygen.enabled=true`, set `allowPaidVideoGeneration=true`, then run:

```powershell
npm.cmd run provider:generate -- --provider heygen
```

## D-ID

Set:

```text
DID_AUTH_HEADER=Basic ...
DID_SOURCE_URL=https://...
```

Run a dry-run payload:

```powershell
npm.cmd run provider:did
```

Keep `config/video_providers.json` provider `d-id.enabled=false` until account access and cost are confirmed.

After confirming cost and credentials, enable `d-id.enabled=true`, set `allowPaidVideoGeneration=true`, then run:

```powershell
npm.cmd run provider:generate -- --provider d-id
```

## Sora / OpenAI Video

The project is wired for the official OpenAI Videos API. Start with a cheap
8-second vertical smoke render before trying a full Short.

Important: Sora is used for text-free background footage. Do not ask it to
render Chinese captions, English captions, labels, or logos directly. Keep
all readable text in local captions/overlays. See
[video-text-strategy.md](video-text-strategy.md).

```text
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5.5
OPENAI_VIDEO_ENDPOINT=https://api.openai.com/v1/videos
OPENAI_VIDEO_MODEL=sora-2
OPENAI_VIDEO_SIZE=720x1280
OPENAI_VIDEO_SECONDS=8
```

First verify the OpenAI text route:

```powershell
npm.cmd run openai:smoke
```

Then run a dry-run video payload:

```powershell
npm.cmd run provider:sora
```

The dry-run request mirrors the OpenAI Videos API flow:

- `POST /v1/videos` with multipart form fields `model`, `prompt`, `size`, and `seconds`.
- Poll `GET /v1/videos/{video_id}` until `completed` or `failed`.
- Download `GET /v1/videos/{video_id}/content` into `video-sora.mp4`.
- Overlay captions locally after generation.

After confirming account access and cost, enable `sora.enabled=true`, set
`allowPaidVideoGeneration=true`, then run:

```powershell
npm.cmd run sora:generate
```
