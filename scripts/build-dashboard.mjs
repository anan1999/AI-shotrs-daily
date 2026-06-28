#!/usr/bin/env node
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dashboardDir = path.join(root, "dashboard");
const episodesDir = path.join(root, "episodes");

await mkdir(dashboardDir, { recursive: true });

const channel = await readJson(path.join(root, "config", "channel.json"), {});
const budget = await readJson(path.join(root, "config", "budget.json"), {});
const providers = await readJson(path.join(root, "config", "video_providers.json"), {});
const usageLedger = await readJson(path.join(root, "data", "usage_ledger.json"), {
  totalTokens: 0,
  totalCostUsd: 0,
  entries: []
});

const episodes = await collectEpisodes();
const summary = summarize({ episodes, usageLedger, budget });
const dashboard = {
  generatedAt: new Date().toISOString(),
  channel,
  budget,
  providers,
  summary,
  usageLedger,
  episodes
};

await writeJson(path.join(dashboardDir, "data.json"), dashboard);
console.log(JSON.stringify({
  status: "OK",
  dashboardData: path.join(dashboardDir, "data.json"),
  episodes: episodes.length,
  totalCostUsd: summary.totalCostUsd,
  totalTokens: summary.totalTokens
}, null, 2));

async function collectEpisodes() {
  if (!existsSync(episodesDir)) return [];
  const entries = await readdir(episodesDir, { withFileTypes: true });
  const dirs = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(episodesDir, entry.name))
    .sort();

  const rows = [];
  for (const dir of dirs) {
    rows.push(await collectEpisode(dir));
  }
  return rows;
}

async function collectEpisode(dir) {
  const episode = await readJson(path.join(dir, "episode.json"), {});
  const plan = await readJson(path.join(dir, "plan.json"), {});
  const metadata = await readJson(path.join(dir, "metadata.json"), {});
  const qa = await readJson(path.join(dir, "qa_report.json"), {});
  const cost = await readJson(path.join(dir, "cost_ledger.json"), {});
  const files = await collectFiles(dir);
  const usage = await readJson(path.join(dir, "usage_ledger.json"), {
    totalTokens: 0,
    totalCostUsd: 0,
    entries: []
  });
  const upload = await readJson(path.join(dir, "upload_result.json"), null);
  const sora = await readLatestSoraResponse(dir, files);
  const retention = await readLatestRetentionGate(dir, files);
  const apiReview = await readLatestApiReviewGate(dir, files);

  const videoFiles = files.filter((file) => file.name.toLowerCase().endsWith(".mp4"));
  const uploadRequests = files.filter((file) => file.name.startsWith("upload_request"));
  const topic = plan.chosen || episode.topic || {};

  return {
    id: path.basename(dir),
    date: episode.date || plan.date || null,
    topic: topic.title || metadata.title || path.basename(dir),
    pillar: topic.pillar || null,
    privacyStatus: metadata.privacyStatus || null,
    qaStatus: qa.status || "UNKNOWN",
    publishBlockingIssues: qa.publishBlockingIssues || [],
    title: metadata.title || topic.title || null,
    upload: upload ? {
      status: upload.status?.uploadStatus || upload.result?.status?.uploadStatus || "uploaded",
      privacyStatus: upload.status?.privacyStatus || upload.result?.status?.privacyStatus || metadata.privacyStatus || null,
      videoId: upload.id || upload.result?.id || null,
      publishedAt: upload.snippet?.publishedAt || upload.result?.snippet?.publishedAt || null,
      channelTitle: upload.snippet?.channelTitle || upload.result?.snippet?.channelTitle || null
    } : null,
    sora: sora ? {
      stage: sora.stage || null,
      status: sora.response?.status || null,
      progress: sora.response?.progress ?? null,
      model: sora.response?.model || null,
      seconds: sora.response?.seconds || null,
      size: sora.response?.size || null,
      videoPath: relativePath(sora.videoPath)
    } : null,
    retention: retention ? {
      status: retention.report?.status || null,
      goal: retention.report?.goal || null,
      gatePath: relativePath(retention.path),
      failed: (retention.report?.checks || []).filter((check) => !check.pass).map((check) => check.name)
    } : null,
    apiReview: apiReview ? {
      status: apiReview.report?.status || null,
      goal: apiReview.report?.goal || null,
      gatePath: relativePath(apiReview.path),
      warnings: (apiReview.report?.checks || [])
        .filter((check) => !check.pass && check.severity === "warning")
        .map((check) => check.name)
    } : null,
    cost: {
      totalUsd: Number(cost.totalUsd || 0),
      withinBudget: cost.withinBudget ?? true,
      entries: cost.entries || []
    },
    usage: {
      totalTokens: Number(usage.totalTokens || 0),
      totalCostUsd: Number(usage.totalCostUsd || 0),
      entries: usage.entries || []
    },
    artifacts: {
      storyboard: fileArtifact(dir, "storyboard.html", files),
      captions: fileArtifact(dir, "captions.srt", files),
      metadata: fileArtifact(dir, "metadata.json", files),
      videoFiles: videoFiles.map(toArtifact),
      uploadRequests: uploadRequests.map(toArtifact)
    }
  };
}

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const rows = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const fullPath = path.join(dir, entry.name);
    const info = await stat(fullPath);
    rows.push({
      name: entry.name,
      path: fullPath,
      sizeBytes: info.size,
      updatedAt: info.mtime.toISOString()
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

async function readLatestSoraResponse(dir, files) {
  const candidates = files
    .filter((file) => /^provider_response_sora.*\.json$/i.test(file.name))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  for (const file of candidates) {
    const response = await readJson(path.join(dir, file.name), null);
    if (response) return response;
  }
  return null;
}

async function readLatestRetentionGate(dir, files) {
  const candidates = files
    .filter((file) => /^retention_gate.*\.json$/i.test(file.name))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  for (const file of candidates) {
    const report = await readJson(path.join(dir, file.name), null);
    if (report) return { path: path.join(dir, file.name), report };
  }
  return null;
}

async function readLatestApiReviewGate(dir, files) {
  const candidates = files
    .filter((file) => /^api_english_review_gate.*\.json$/i.test(file.name))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  for (const file of candidates) {
    const report = await readJson(path.join(dir, file.name), null);
    if (report) return { path: path.join(dir, file.name), report };
  }
  return null;
}

function summarize({ episodes, usageLedger, budget }) {
  const totalCostUsd = roundMoney(episodes.reduce((sum, episode) => sum + Number(episode.cost.totalUsd || 0), 0));
  const uploaded = episodes.filter((episode) => episode.upload?.videoId).length;
  const privateUploads = episodes.filter((episode) => episode.upload?.privacyStatus === "private").length;
  const qaPassed = episodes.filter((episode) => episode.qaStatus === "PASS").length;
  const retentionPassed = episodes.filter((episode) => episode.retention?.status === "PASS").length;
  const totalTokens = Number(usageLedger.totalTokens || 0);
  const tokenCostUsd = Number(usageLedger.totalCostUsd || 0);
  return {
    totalEpisodes: episodes.length,
    qaPassed,
    retentionPassed,
    uploaded,
    privateUploads,
    totalCostUsd,
    tokenCostUsd,
    totalTokens,
    budgetLimitUsd: Number(budget.perVideoLimitUsd || 0),
    withinBudget: Number(budget.perVideoLimitUsd || 0) === 0
      ? true
      : totalCostUsd <= Number(budget.perVideoLimitUsd || 0)
  };
}

function fileArtifact(dir, name, files) {
  const file = files.find((item) => item.name === name);
  if (!file) return { name, exists: false };
  return toArtifact(file, dir);
}

function toArtifact(file) {
  return {
    name: file.name,
    path: relativePath(file.path),
    sizeBytes: file.sizeBytes,
    updatedAt: file.updatedAt,
    exists: true
  };
}

function relativePath(filePath) {
  if (!filePath) return null;
  return path.relative(root, filePath).replaceAll("\\", "/");
}

async function readJson(filePath, fallback) {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(filePath, value) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 10000) / 10000;
}
