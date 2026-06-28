import path from "node:path";
import { ensureDir, projectRoot, slugify, writeJson } from "./utils.js";

export function episodesRoot() {
  return path.join(projectRoot, "episodes");
}

export function episodeDirFor(date, titleOrId) {
  return path.join(episodesRoot(), `${date}-${slugify(titleOrId)}`);
}

export async function initializeEpisode({ date, topic }) {
  const dir = episodeDirFor(date, topic.id || topic.title);
  await ensureDir(dir);
  await writeJson(path.join(dir, "episode.json"), {
    date,
    topic,
    status: "initialized",
    createdAt: new Date().toISOString()
  });
  return dir;
}
