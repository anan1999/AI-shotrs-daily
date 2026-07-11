#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { loadDotEnv } from "../src/env.js";
import { parseArgs, projectRoot, readJson, writeJson } from "../src/utils.js";

loadDotEnv();

const args = parseArgs(process.argv.slice(2));
const episodeDir = path.resolve(projectRoot, args.episode || "");
const responsePath = path.resolve(projectRoot, args.response || path.join(episodeDir, "provider_response_sora_20s_expensive_boring.json"));
const outputName = args.output || "video-sora-20s-expensive-boring.mp4";
const endpoint = process.env.OPENAI_VIDEO_ENDPOINT || "https://api.openai.com/v1/videos";

if (!process.env.OPENAI_API_KEY) throw new Error("Missing OPENAI_API_KEY.");
if (!args.episode) throw new Error("Usage: npm.cmd run sora:resume -- --episode episodes\\name");

const existing = await readJson(responsePath);
const videoId = existing.create?.id || existing.response?.id;
if (!videoId) throw new Error(`Could not find Sora video id in ${responsePath}`);

const headers = { authorization: `Bearer ${process.env.OPENAI_API_KEY}` };
const video = await pollVideo({ endpoint, videoId, headers });
if (video.status !== "completed") {
  await writeJson(responsePath, {
    ...existing,
    stage: video.status || "unknown",
    response: video
  });
  throw new Error(`Sora video is not completed: ${JSON.stringify(video)}`);
}

const contentResponse = await fetch(`${endpoint}/${videoId}/content`, { headers });
if (!contentResponse.ok) {
  const text = await contentResponse.text();
  throw new Error(`Sora content download failed: ${contentResponse.status} ${text}`);
}

const videoPath = path.join(episodeDir, outputName);
const buffer = Buffer.from(await contentResponse.arrayBuffer());
await writeFile(videoPath, buffer);
await writeJson(responsePath, {
  ...existing,
  stage: "completed",
  response: video,
  videoPath
});

console.log(JSON.stringify({
  status: "OK",
  videoId,
  responsePath,
  videoPath
}, null, 2));

async function pollVideo({ endpoint, videoId, headers }) {
  const deadline = Date.now() + Number(process.env.OPENAI_VIDEO_POLL_TIMEOUT_MS || 30 * 60 * 1000);
  const intervalMs = Number(process.env.OPENAI_VIDEO_POLL_INTERVAL_MS || 10000);
  let latest = null;

  while (Date.now() <= deadline) {
    const response = await fetch(`${endpoint}/${videoId}`, { headers });
    const text = await response.text();
    latest = safeJson(text) ?? text;
    if (!response.ok) throw new Error(`Sora status request failed: ${response.status} ${text}`);
    if (!latest || typeof latest !== "object") return latest;
    if (["completed", "failed", "cancelled"].includes(latest.status)) return latest;
    await delay(intervalMs);
  }

  throw new Error(`Timed out waiting for Sora video ${videoId}. Last status: ${JSON.stringify(latest)}`);
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
