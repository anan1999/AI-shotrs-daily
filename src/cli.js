#!/usr/bin/env node
import path from "node:path";
import { loadDotEnv } from "./env.js";
import { planEpisode } from "./steps/planner.js";
import { draftEpisode } from "./steps/drafter.js";
import { writeCaptions } from "./steps/captions.js";
import { renderStoryboard } from "./steps/renderer.js";
import { qaEpisode } from "./steps/qa.js";
import { runDoctor } from "./steps/doctor.js";
import { buildEpisodeReport } from "./steps/report.js";
import { estimateCosts } from "./steps/cost.js";
import { assertBudget, writeCostLedger } from "./steps/budget.js";
import { uploadYoutube } from "./uploaders/youtube.js";
import { generateProviderVideo, inspectVideoProviders, writeProviderDryRun } from "./providers/video.js";
import { episodesRoot } from "./storage.js";
import { listEpisodeDirs, parseArgs, projectRoot, todayIso } from "./utils.js";

loadDotEnv();

const [command = "help", ...rawArgs] = process.argv.slice(2);
const args = parseArgs(rawArgs);

try {
  if (command === "plan") {
    const result = await planEpisode({ date: args.date || todayIso() });
    printResult("plan", result);
  } else if (command === "draft") {
    const episodeDir = await resolveEpisodeDir(args);
    const draft = await draftEpisode({ episodeDir, durationSeconds: args.duration });
    const captionPath = await writeCaptions({ episodeDir });
    const render = await renderStoryboard({ episodeDir });
    printResult("draft", { episodeDir, captionPath, render, title: draft.title });
  } else if (command === "qa") {
    const episodeDir = await resolveEpisodeDir(args);
    const report = await qaEpisode({ episodeDir });
    printResult("qa", { episodeDir, status: report.status, nextActions: report.nextActions });
  } else if (command === "upload") {
    const episodeDir = await resolveEpisodeDir(args);
    const upload = await uploadYoutube({
      episodeDir,
      dryRun: !Boolean(args.real),
      privacyStatus: args.privacy,
      videoFile: args.video || "video.mp4",
      metadataFile: args.metadata || "metadata.json"
    });
    printResult("upload", { episodeDir, upload });
  } else if (command === "doctor") {
    const report = await runDoctor();
    printResult("doctor", report);
  } else if (command === "report") {
    const episodeDir = await resolveEpisodeDir(args);
    const report = await buildEpisodeReport({ episodeDir });
    printResult("report", report);
  } else if (command === "cost") {
    const estimates = await estimateCosts();
    printResult("cost", estimates);
  } else if (command === "ledger") {
    const episodeDir = await resolveEpisodeDir(args);
    await assertBudget({ estimatedCostUsd: 0, intent: "local PowerPoint render" });
    const ledger = await writeCostLedger({
      episodeDir,
      entries: [
        {
          item: "local-template-planning",
          provider: "local",
          costUsd: 0
        },
        {
          item: "powerpoint-render",
          provider: "local-office",
          costUsd: 0
        },
        {
          item: "youtube-upload-dry-run",
          provider: "local",
          costUsd: 0
        }
      ]
    });
    printResult("ledger", { episodeDir, ledger });
  } else if (command === "providers") {
    const providers = await inspectVideoProviders();
    printResult("providers", providers);
  } else if (command === "provider-dry-run") {
    const episodeDir = await resolveEpisodeDir(args);
    const providerId = args.provider || "heygen";
    const dryRun = await writeProviderDryRun({ episodeDir, providerId });
    printResult("provider-dry-run", dryRun);
  } else if (command === "provider-generate") {
    const episodeDir = await resolveEpisodeDir(args);
    const providerId = args.provider || "heygen";
    const result = await generateProviderVideo({ episodeDir, providerId });
    printResult("provider-generate", result);
  } else if (command === "daily") {
    const date = args.date || todayIso();
    const planned = await planEpisode({ date });
    const draft = await draftEpisode({ episodeDir: planned.episodeDir, durationSeconds: args.duration });
    const captionPath = await writeCaptions({ episodeDir: planned.episodeDir });
    const render = await renderStoryboard({ episodeDir: planned.episodeDir });
    const qa = await qaEpisode({ episodeDir: planned.episodeDir });
    const upload = await uploadYoutube({
      episodeDir: planned.episodeDir,
      dryRun: !Boolean(args.real),
      privacyStatus: args.privacy,
      videoFile: args.video || "video.mp4",
      metadataFile: args.metadata || "metadata.json"
    });
    printResult("daily", {
      episodeDir: planned.episodeDir,
      title: draft.title,
      captionPath,
      render,
      qaStatus: qa.status,
      upload
    });
  } else {
    printHelp();
  }
} catch (error) {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
}

async function resolveEpisodeDir(args) {
  if (args.episode) return path.resolve(projectRoot, args.episode);
  const dirs = await listEpisodeDirs(episodesRoot());
  if (!dirs.length) {
    throw new Error("No episodes found. Run `npm run plan` or `npm run daily` first.");
  }
  return dirs.at(-1);
}

function printResult(commandName, value) {
  console.log(JSON.stringify({ command: commandName, ...value }, null, 2));
}

function printHelp() {
  console.log(`Daily Shorts Agent

Usage:
  node src/cli.js daily --dry-run
  node src/cli.js plan --date 2026-06-27
  node src/cli.js draft --episode episodes/2026-06-27-topic
  node src/cli.js draft --episode episodes/2026-06-27-topic --duration 30
  node src/cli.js qa --episode episodes/2026-06-27-topic
  node src/cli.js upload --episode episodes/2026-06-27-topic --dry-run
  node src/cli.js upload --episode episodes/2026-06-27-topic --video video-ai-preview.mp4 --dry-run
  node src/cli.js upload --episode episodes/2026-06-27-topic --video video.mp4 --metadata metadata_retention_en.json --dry-run
  node src/cli.js upload --episode episodes/2026-06-27-topic --real
  node src/cli.js doctor
  node src/cli.js report
  node src/cli.js cost
  node src/cli.js ledger
  node src/cli.js providers
  node src/cli.js provider-dry-run --provider heygen
  node src/cli.js provider-generate --provider heygen

The MVP writes reviewable files first. Real rendering and public publishing are intentionally opt-in.`);
}
