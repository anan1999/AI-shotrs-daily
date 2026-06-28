# Daily Shorts Agent

A small, review-first AI assistant for making one YouTube Shorts draft per day.

This project is intentionally conservative:

- It creates a complete daily episode package before publishing.
- It defaults to `private` upload metadata.
- It treats rendering and public publishing as replaceable, opt-in adapters.
- It records every episode under `episodes/YYYY-MM-DD-topic/`.

## Quick Start

```powershell
npm.cmd run smoke
npm.cmd run doctor
npm.cmd run codex:daily
npm.cmd run cost
```

Use `npm.cmd` on Windows if PowerShell blocks `npm.ps1`.

This creates a sample daily package with:

- `plan.json`
- `script.json`
- `captions.srt`
- `metadata.json`
- `storyboard.html`
- `render_manifest.json`
- `qa_report.json`
- `upload_request.json`

## Commands

```powershell
npm run daily -- --dry-run
npm run plan -- --date 2026-06-27
npm run draft
npm run overlay:english20
npm run retention:gate
npm run render:ppt -- -EpisodeDir episodes/2026-06-27-ai-shorts-pipeline-001
npm run render:ppt -- -EpisodeDir episodes/2026-06-27-ai-shorts-pipeline-001 -HeroImagePath assets/ai-workflow-visual.png -OutputName video-ai-preview
npm run render:overlay -- -EpisodeDir episodes/2026-06-27-ai-shorts-pipeline-001 -InputVideo video-sora-20s.mp4
npm run qa
npm run upload -- --dry-run
npm run upload -- --video video-sora-20s-retention.mp4 --metadata metadata_retention_en.json --dry-run
npm run report
npm run doctor
npm run cost
npm run ledger
npm run youtube:oauth
npm run youtube:enable-real-upload
npm run codex:daily
```

For external services, see [docs/integrations.md](docs/integrations.md).

By default, commands use the latest episode folder when `--episode` is omitted.

## Configuration

Edit:

- `config/channel.json` for channel positioning, language, CTA, blocked topics, and QA defaults.
- `data/ideas.json` for seed topics.
- `data/trend_notes.md` for daily notes.
- `.env` for API keys, copied from `.env.example`.

The OpenAI adapter is optional. If `OPENAI_API_KEY` and `OPENAI_MODEL` are missing, the project uses local templates so the pipeline still works.

Run:

```powershell
.\scripts\setup-local.ps1
```

To install the bundled Codex skill globally:

```powershell
.\scripts\install-skill.ps1
```

## YouTube Upload

The uploader writes `upload_request.json` in dry-run mode. For a real upload:

1. Create a Google OAuth client with YouTube Data API enabled.
2. Obtain an OAuth access token with a YouTube upload scope.
3. Put the token in `YOUTUBE_ACCESS_TOKEN`.
4. Set `SHORTS_AGENT_DRY_RUN=false`.
5. Ensure `episodes/.../video.mp4` exists.
6. Run `npm run upload -- --real`.

The request uses YouTube Data API `videos.insert` with `snippet,status`, including:

- `status.privacyStatus`
- `status.selfDeclaredMadeForKids`
- `status.containsSyntheticMedia`

Keep uploads `private` or `unlisted` until QA and channel policy are trusted.

## Rendering

The MVP generates `storyboard.html` and `render_manifest.json` first, then uses replaceable renderers.
For AI video, keep generated footage text-free and add readable typography locally:

```powershell
npm.cmd run overlay:english20
npm.cmd run retention:gate
npm.cmd run render:overlay -- -EpisodeDir episodes/2026-06-27-ai-shorts-pipeline-001 -InputVideo video-sora-20s.mp4
npm.cmd run upload -- --video video-sora-20s-retention.mp4 --metadata metadata_retention_en.json --dry-run
```

Other renderer options:

- `ffmpeg` for template-based video assembly
- Remotion for React-based rendering
- MoviePy for Python video composition
- HeyGen/D-ID for avatar video
- A manual editor workflow using the generated script, captions, and storyboard

## Suggested Daily Flow

1. Run `npm.cmd run codex:daily`.
2. Open the newest `episodes/.../storyboard.html`.
3. Render or assemble `video.mp4`.
4. Run `npm run qa`.
5. Run `npm run upload -- --dry-run`.
6. Review the upload request.
7. Only then run a real private/unlisted upload.

## References

- ShortGPT: https://github.com/RayVentura/ShortGPT
- YouTube Data API `videos.insert`: https://developers.google.com/youtube/v3/docs/videos/insert
- YouTube Shorts creator help: https://support.google.com/youtube/answer/10059070
