# Codex Daily Automation Prompt

Use the Daily Shorts Agent project in this workspace.

Run the daily draft workflow:

```powershell
npm.cmd run codex:daily
```

Then inspect the `report` command output and report:

- Chosen topic
- Script title
- QA status
- Any publish-blocking issues
- Paths to `storyboard.html`, `captions.srt`, `metadata.json`, and `upload_request.json`

Do not perform a real upload.
Do not publish publicly.
If a renderer is later configured, render `video.mp4` before QA and keep the upload private or unlisted.
