import path from "node:path";
import { readdir } from "node:fs/promises";
import { projectRoot, readJson, pathExists, writeJson } from "../utils.js";

export async function qaEpisode({ episodeDir }) {
  const config = await readJson(path.join(projectRoot, "config/channel.json"));
  const draft = await readJson(path.join(episodeDir, "script.json"));
  const metadata = await readJson(path.join(episodeDir, "metadata.json"));
  const videoPath = path.join(episodeDir, "video.mp4");

  const checks = [];
  addCheck(checks, "duration", draft.targetDurationSeconds <= config.qualityDefaults.maxDurationSeconds, {
    targetDurationSeconds: draft.targetDurationSeconds,
    maxDurationSeconds: config.qualityDefaults.maxDurationSeconds
  });
  addCheck(checks, "has_hook", Boolean(draft.hook && draft.hook.length >= 8), {
    hook: draft.hook
  });
  addCheck(checks, "english_script", isEnglishScript(draft), {
    language: "English-only channel output"
  });
  addCheck(checks, "retention_structure", hasRetentionStructure(draft), {
    required: ["promise", "tension", "payoff", "loopLine"]
  });
  addCheck(checks, "short_form_pacing", isShortFormPacing(draft, config), {
    targetDurationSeconds: draft.targetDurationSeconds,
    segmentCount: draft.narrationSegments?.length || 0,
    severity: "warning"
  });
  addCheck(checks, "has_captions", await pathExists(path.join(episodeDir, "captions.srt")), {});
  addCheck(checks, "metadata_privacy", ["private", "unlisted"].includes(metadata.privacyStatus), {
    privacyStatus: metadata.privacyStatus
  });
  addCheck(checks, "synthetic_media_disclosure", metadata.containsSyntheticMedia === Boolean(config.syntheticMedia), {
    configuredSyntheticMedia: config.syntheticMedia,
    metadataContainsSyntheticMedia: metadata.containsSyntheticMedia
  });
  addCheck(checks, "asset_rights_notes", draft.assets.every((asset) => asset.rightsNote), {
    assets: draft.assets
  });
  addCheck(checks, "video_file_present", await pathExists(videoPath), {
    expected: videoPath,
    severity: "warning"
  });
  const retentionGate = await readLatestRetentionGate(episodeDir);
  addCheck(checks, "retention_gate", retentionGate ? retentionGate.status === "PASS" : false, {
    status: retentionGate?.status || "MISSING",
    gatePath: retentionGate?.path || null,
    severity: retentionGate ? "error" : "warning"
  });

  const failed = checks.filter((check) => !check.pass && check.severity !== "warning");
  const warnings = checks.filter((check) => !check.pass && check.severity === "warning");
  const report = {
    status: failed.length ? "FAIL" : warnings.length ? "PASS_WITH_WARNINGS" : "PASS",
    generatedAt: new Date().toISOString(),
    checks,
    nextActions: buildNextActions({ failed, warnings })
  };

  await writeJson(path.join(episodeDir, "qa_report.json"), report);
  return report;
}

function addCheck(checks, name, pass, details, severity = details.severity || "error") {
  checks.push({ name, pass: Boolean(pass), severity, details });
}

function buildNextActions({ failed, warnings }) {
  const actions = [];
  if (failed.some((check) => check.name === "metadata_privacy")) {
    actions.push("Change metadata privacyStatus to private or unlisted before upload.");
  }
  if (failed.some((check) => check.name === "asset_rights_notes")) {
    actions.push("Add rights notes for every asset before publishing.");
  }
  if (failed.some((check) => check.name === "english_script")) {
    actions.push("Rewrite the script in English before generating footage or captions.");
  }
  if (failed.some((check) => check.name === "retention_structure")) {
    actions.push("Add a clear promise, tension, payoff, and looping final line to the script.");
  }
  if (warnings.some((check) => check.name === "video_file_present")) {
    actions.push("Render video.mp4 before a real YouTube upload. Storyboard output is ready for review.");
  }
  if (failed.some((check) => check.name === "retention_gate")) {
    actions.push("Fix the retention gate report before upload.");
  }
  if (warnings.some((check) => check.name === "retention_gate")) {
    actions.push("Run `npm.cmd run retention:gate` before upload.");
  }
  if (!actions.length) actions.push("Ready for private/unlisted upload.");
  return actions;
}

function isEnglishScript(draft) {
  const text = [
    draft.title,
    draft.hook,
    ...(draft.narrationSegments || []).map((segment) => segment.text),
    draft.metadata?.title,
    draft.metadata?.description
  ].join(" ");
  return /^[\x00-\x7F]*$/.test(text) && /[A-Za-z]/.test(text);
}

function hasRetentionStructure(draft) {
  const retention = draft.retention || {};
  return ["promise", "tension", "payoff", "loopLine"].every((key) => String(retention[key] || "").trim().length >= 4);
}

function isShortFormPacing(draft, config) {
  const duration = Number(draft.targetDurationSeconds || 0);
  const segments = draft.narrationSegments || [];
  const allowed = Array.isArray(config.scriptDurationOptionsSeconds)
    ? config.scriptDurationOptionsSeconds.map(Number)
    : [20, 30];
  return allowed.includes(duration) && segments.length >= 4 && segments.length <= 6 && Number(segments[0]?.start) === 0 && Number(segments.at(-1)?.end) === duration;
}

async function readLatestRetentionGate(episodeDir) {
  let entries = [];
  try {
    entries = await readdir(episodeDir, { withFileTypes: true });
  } catch {
    return null;
  }
  const gates = entries
    .filter((entry) => entry.isFile() && /^retention_gate.*\.json$/i.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const latest = gates.at(-1);
  if (!latest) return null;
  const gatePath = path.join(episodeDir, latest);
  const report = await readJson(gatePath, null);
  return report ? { ...report, path: gatePath } : null;
}
