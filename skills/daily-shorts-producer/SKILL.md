---
name: daily-shorts-producer
description: Use when Codex needs to plan, script, generate, QA-check, schedule, or upload daily short-form videos for YouTube Shorts, TikTok, or Reels using the local Daily Shorts Agent project, reviewable episode folders, licensed assets, and private/unlisted platform uploads.
---

# Daily Shorts Producer

Use the local project as a review-first daily short-form production pipeline.

## Start Here

1. Inspect `config/channel.json`, `data/ideas.json`, and `data/trend_notes.md`.
2. Run `npm.cmd run codex:daily` for a full draft package, QA report, and doctor report.
3. Inspect the newest `episodes/` folder.
4. Report the chosen topic, QA status, next actions, and key artifact paths.

## Workflow

Create one short-form video package per run:

1. Choose 3 candidate topics and one winner.
2. Write hook, narration, visual directions, CTA, metadata, and source notes.
3. Write captions as SRT.
4. Generate a storyboard and render manifest.
5. Run QA.
6. Create a dry-run upload request.
7. Use `docs/integrations.md` for YouTube OAuth, HeyGen, D-ID, and Sora/OpenAI Video setup.

## Guardrails

- Keep `privacyStatus` as `private` or `unlisted` unless the user explicitly approves public publishing.
- Do not perform real uploads without the user's explicit approval and configured OAuth token.
- Do not enable paid video providers unless `config/budget.json` allows paid video generation and credentials are present.
- Block publishing on unsupported factual claims, unclear asset rights, missing captions, or unsafe metadata.
- Set `containsSyntheticMedia` when realistic AI-generated or altered media is used.
- Keep episode outputs in `episodes/YYYY-MM-DD-topic/`.

## Useful Commands

```powershell
npm.cmd run codex:daily
npm run plan -- --date 2026-06-27
npm run draft
npm run qa
npm run upload -- --dry-run
npm.cmd run youtube:oauth
npm.cmd run youtube:enable-real-upload
npm.cmd run providers
npm.cmd run provider:heygen
npm.cmd run provider:did
npm.cmd run provider:sora
```

## When Extending

- Add renderers behind a separate adapter instead of mixing rendering into planning.
- Preserve the no-key local fallback.
- Add tests or smoke checks for any changed CLI command.
- Keep platform API behavior private/unlisted by default.
