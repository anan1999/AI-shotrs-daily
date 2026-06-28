#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDotEnv } from "../src/env.js";
import { hasYoutubeDirectToken, hasYoutubeRefreshConfig } from "../src/auth/youtube.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadDotEnv();

if (!hasYoutubeDirectToken() && !hasYoutubeRefreshConfig()) {
  console.error(
    "YouTube OAuth is not configured. Run `npm.cmd run youtube:oauth` after setting YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET."
  );
  process.exit(1);
}

await updateEnvValue("SHORTS_AGENT_DRY_RUN", "false");

const budgetPath = path.join(root, "config/budget.json");
const budget = JSON.parse(await readFile(budgetPath, "utf8"));
budget.allowRealUpload = true;
await writeFile(budgetPath, `${JSON.stringify(budget, null, 2)}\n`, "utf8");

console.log("Real private/unlisted uploads are enabled.");
console.log("Run: npm.cmd run upload -- --video video-ai-preview.mp4 --real");

async function updateEnvValue(key, value) {
  const envPath = path.join(root, ".env");
  const current = await readFile(envPath, "utf8");
  const line = `${key}=${value}`;
  if (new RegExp(`^${key}=.*$`, "m").test(current)) {
    await writeFile(envPath, current.replace(new RegExp(`^${key}=.*$`, "m"), line), "utf8");
  } else {
    await writeFile(envPath, `${current.trimEnd()}\n${line}\n`, "utf8");
  }
}
