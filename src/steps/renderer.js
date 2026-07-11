import path from "node:path";
import { readJson, writeJson, writeText } from "../utils.js";

export async function renderStoryboard({ episodeDir }) {
  const draft = await readJson(path.join(episodeDir, "script.json"));
  const storyboardPath = path.join(episodeDir, "storyboard.html");
  const manifestPath = path.join(episodeDir, "render_manifest.json");

  await writeText(storyboardPath, storyboardHtml(draft));
  await writeJson(manifestPath, {
    status: "storyboard-only",
    reason:
      "No renderer is bundled in the MVP. Add ffmpeg/MoviePy/Remotion/HeyGen/D-ID here later.",
    expectedOutput: path.join(episodeDir, "video.mp4"),
    format: {
      resolution: "1080x1920",
      aspectRatio: "9:16",
      maxDurationSeconds: 60
    },
    retention: draft.retention || null,
    editBrief: {
      pacing: "hook at 0s, tension by 6s, payoff before the final 3 seconds, loop ending",
      captionPolicy: "Render readable English captions locally; keep generated footage text-free.",
      overlayBeats: draft.retention?.overlayBeats || []
    },
    segments: draft.narrationSegments.map((segment) => ({
      start: segment.start,
      end: segment.end,
      narration: segment.text,
      visual: segment.visual
    }))
  });

  return { storyboardPath, manifestPath };
}

function storyboardHtml(draft) {
  const rows = draft.narrationSegments
    .map(
      (segment) => `<section>
        <div class="time">${segment.start}s-${segment.end}s</div>
        <h2>${escapeHtml(segment.text)}</h2>
        <p>${escapeHtml(segment.visual)}</p>
      </section>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(draft.title)}</title>
  <style>
    body { margin: 0; background: #111; color: #f7f7f7; font-family: Arial, "Noto Sans TC", sans-serif; }
    main { width: min(420px, 100vw); margin: 0 auto; background: #181818; min-height: 100vh; }
    header { padding: 24px 20px; border-bottom: 1px solid #333; }
    h1 { font-size: 28px; line-height: 1.15; margin: 0; }
    section { aspect-ratio: 9 / 16; padding: 24px 20px; border-bottom: 1px solid #333; display: flex; flex-direction: column; justify-content: center; }
    .time { color: #62d6a5; font-weight: 700; margin-bottom: 14px; }
    h2 { font-size: 26px; line-height: 1.22; margin: 0 0 18px; }
    p { color: #cfcfcf; font-size: 16px; line-height: 1.5; margin: 0; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${escapeHtml(draft.title)}</h1>
    </header>
    ${rows}
  </main>
</body>
</html>
`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
