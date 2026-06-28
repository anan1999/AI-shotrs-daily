# Daily Shorts Agent Instructions

Use this repository as a cautious daily Shorts production pipeline.

## Defaults

- Keep uploads private or unlisted unless the user explicitly approves public publishing.
- Keep generated outputs inside `episodes/`.
- Do not add dependencies unless they are needed for a concrete adapter.
- Preserve the local-template fallback so the pipeline works without API keys.
- Treat external factual claims as publish-blocking until source notes are added.

## Verification

Run:

```powershell
npm.cmd run smoke
npm.cmd run doctor
npm.cmd run codex:daily
```

For code changes, also run the specific command you touched, such as:

```powershell
node src/cli.js qa
```
