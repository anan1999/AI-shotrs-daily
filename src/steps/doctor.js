import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { readBudget } from "./budget.js";
import { hasYoutubeDirectToken, hasYoutubeRefreshConfig } from "../auth/youtube.js";
import { hasOpenAiConfig, openAiModel } from "../llm.js";
import { inspectVideoProviders } from "../providers/video.js";
import { episodesRoot } from "../storage.js";
import { listEpisodeDirs, pathExists, projectRoot, readJson } from "../utils.js";

const execFileAsync = promisify(execFile);

export async function runDoctor() {
  const checks = [];

  checks.push({
    name: "node_version",
    pass: Number(process.versions.node.split(".")[0]) >= 20,
    detail: process.versions.node
  });

  checks.push({
    name: "channel_config",
    pass: await pathExists(path.join(projectRoot, "config/channel.json")),
    detail: "config/channel.json"
  });

  checks.push({
    name: "ideas_file",
    pass: await pathExists(path.join(projectRoot, "data/ideas.json")),
    detail: "data/ideas.json"
  });

  const config = await readJson(path.join(projectRoot, "config/channel.json"), {});
  const budget = await readBudget();
  checks.push({
    name: "safe_default_privacy",
    pass: ["private", "unlisted"].includes(config.defaultPrivacyStatus),
    detail: config.defaultPrivacyStatus
  });

  checks.push({
    name: "per_video_budget",
    pass: Number(budget.perVideoLimitUsd) > 0,
    detail: `${budget.currency || "USD"} ${budget.perVideoLimitUsd}`
  });

  checks.push({
    name: "real_upload_guard",
    pass: budget.allowRealUpload === false,
    severity: budget.allowRealUpload ? "warning" : "info",
    detail: budget.allowRealUpload
      ? "real uploads are enabled"
      : "real uploads blocked until explicitly enabled"
  });

  checks.push({
    name: "openai_optional_config",
    pass: hasOpenAiConfig(),
    severity: "info",
    detail: process.env.OPENAI_API_KEY
      ? `model=${openAiModel()}`
      : "not configured; local templates will be used"
  });

  checks.push({
    name: "youtube_upload_config",
    pass: hasYoutubeDirectToken() || hasYoutubeRefreshConfig(),
    severity: "info",
    detail: hasYoutubeRefreshConfig()
      ? "refresh-token config present"
      : hasYoutubeDirectToken()
        ? "direct access token present"
        : "not configured; uploads stay dry-run"
  });

  const providerStatus = await inspectVideoProviders();
  for (const provider of providerStatus.providers) {
    const providerPass = provider.enabled
      ? provider.credentials.ready && provider.withinBudget
      : true;
    checks.push({
      name: `provider_${provider.id}`,
      pass: providerPass,
      severity: provider.enabled && !providerPass ? "warning" : "info",
      detail: provider.enabled
        ? `enabled; credentialsReady=${provider.credentials.ready}; withinBudget=${provider.withinBudget}`
        : "disabled"
    });
  }

  const overlayRendererPath = path.join(projectRoot, "scripts/render-video-overlay.ps1");
  const hasOverlayRenderer = await pathExists(overlayRendererPath);
  checks.push({
    name: "powerpoint_overlay_renderer",
    pass: hasOverlayRenderer,
    severity: hasOverlayRenderer ? "info" : "warning",
    detail: hasOverlayRenderer
      ? "available for text-safe Sora overlays"
      : "missing scripts/render-video-overlay.ps1"
  });

  const ffmpeg = await findExecutable("ffmpeg");
  checks.push({
    name: "ffmpeg_renderer",
    pass: Boolean(ffmpeg),
    severity: hasOverlayRenderer ? "info" : "warning",
    detail: ffmpeg || (hasOverlayRenderer
      ? "not found; PowerPoint overlay renderer is available"
      : "not found; storyboard-only rendering is active")
  });

  const episodes = await listEpisodeDirs(episodesRoot());
  const latestEpisode = episodes.at(-1);
  checks.push({
    name: "episode_output",
    pass: episodes.length > 0,
    severity: "info",
    detail: latestEpisode || "no episodes yet"
  });
  if (latestEpisode) {
    checks.push({
      name: "retention_overlay_video",
      pass: await pathExists(path.join(latestEpisode, "video-sora-20s-retention.mp4")),
      severity: "info",
      detail: "video-sora-20s-retention.mp4"
    });
  }

  const errors = checks.filter((check) => !check.pass && !["info", "warning"].includes(check.severity));
  const warnings = checks.filter((check) => !check.pass && check.severity === "warning");

  return {
    status: errors.length ? "FAIL" : warnings.length ? "READY_WITH_WARNINGS" : "READY",
    generatedAt: new Date().toISOString(),
    checks,
    nextActions: nextActions({ checks })
  };
}

async function findExecutable(name) {
  const command = process.platform === "win32" ? "where.exe" : "which";
  try {
    const { stdout } = await execFileAsync(command, [name]);
    return stdout.split(/\r?\n/).find(Boolean) || null;
  } catch {
    return null;
  }
}

function nextActions({ checks }) {
  const actions = [];
  const missingOpenAi = checks.find((check) => check.name === "openai_optional_config" && !check.pass);
  const missingYoutube = checks.find((check) => check.name === "youtube_upload_config" && !check.pass);
  const missingFfmpeg = checks.find((check) => check.name === "ffmpeg_renderer" && !check.pass && check.severity === "warning");

  if (missingOpenAi) {
    actions.push("Add OPENAI_API_KEY to .env when you want AI-written drafts instead of local templates.");
  }
  if (missingYoutube) {
    actions.push("Add YouTube OAuth config and run npm.cmd run youtube:oauth when you are ready for real private/unlisted uploads.");
  }
  if (missingFfmpeg) {
    actions.push("Install or configure a renderer to create video.mp4; storyboard-only output is working now.");
  }
  if (!actions.length) actions.push("Ready for daily dry-run production.");
  return actions;
}
