import path from "node:path";
import { readJson, writeText } from "../utils.js";

export async function writeCaptions({ episodeDir }) {
  const draft = await readJson(path.join(episodeDir, "script.json"));
  const srt = draft.narrationSegments
    .map((segment, index) => {
      return [
        String(index + 1),
        `${toSrtTime(segment.start)} --> ${toSrtTime(segment.end)}`,
        segment.text
      ].join("\n");
    })
    .join("\n\n");
  const captionPath = path.join(episodeDir, "captions.srt");
  await writeText(captionPath, `${srt}\n`);
  return captionPath;
}

function toSrtTime(seconds) {
  const totalMs = Math.max(0, Math.round(Number(seconds) * 1000));
  const ms = totalMs % 1000;
  const totalSeconds = Math.floor(totalMs / 1000);
  const s = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const m = totalMinutes % 60;
  const h = Math.floor(totalMinutes / 60);
  return `${pad(h)}:${pad(m)}:${pad(s)},${String(ms).padStart(3, "0")}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}
