#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listEpisodeDirs, readJson, writeJson } from "../src/utils.js";
import { episodesRoot } from "../src/storage.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = parseArgs(process.argv.slice(2));
const dirs = await listEpisodeDirs(episodesRoot());
const episodeDir = args.episode ? path.resolve(root, args.episode) : dirs.at(-1);

if (!episodeDir) {
  throw new Error("No episode found. Run the daily pipeline first.");
}

const manifestName = args.manifest || "overlay_manifest_en_20s.json";
const manifestPath = path.join(episodeDir, manifestName);
const manifest = await readJson(manifestPath);
const segments = manifest.segments || [];
const combinedText = segments.map((segment) => `${segment.text || ""} ${segment.emphasis || ""}`).join(" ");

const checks = [
  {
    name: "hook_starts_immediately",
    pass: Number(segments[0]?.start) === 0,
    detail: "First on-screen beat starts at 0 seconds."
  },
  {
    name: "hook_lands_within_three_seconds",
    pass: Number(segments[0]?.end) <= 3,
    detail: "The opening claim should land before the viewer has time to swipe."
  },
  {
    name: "short_segments",
    pass: segments.every((segment) => wordCount(segment.text) <= 8),
    detail: "Each segment stays at 8 words or fewer.",
    maxWords: Math.max(...segments.map((segment) => wordCount(segment.text)))
  },
  {
    name: "ascii_english_overlay",
    pass: /^[\x00-\x7F]*$/.test(combinedText) && !/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/u.test(combinedText),
    detail: "Readable overlay text is English/ASCII only."
  },
  {
    name: "has_retention_claim",
    pass: /retention/i.test(combinedText),
    detail: "The script explicitly frames retention as the money driver."
  },
  {
    name: "has_actionable_payoff",
    pass: /hook/i.test(combinedText) && /payoff/i.test(combinedText),
    detail: "The viewer gets a simple action framework, not just a warning."
  },
  {
    name: "loopable_ending",
    pass: /loop/i.test(`${segments.at(-1)?.text || ""} ${segments.at(-1)?.emphasis || ""}`),
    detail: "The ending points back to the beginning for rewatch potential."
  },
  {
    name: "twenty_seconds_or_less",
    pass: Number(manifest.durationSeconds || 0) <= 20,
    detail: "The retention test is capped at 20 seconds."
  }
];

const failed = checks.filter((check) => !check.pass);
const report = {
  status: failed.length ? "FAIL" : "PASS",
  generatedAt: new Date().toISOString(),
  episodeDir,
  manifestPath,
  goal: "maximize completion rate before scaling daily AI Shorts production",
  checks,
  recommendations: failed.length
    ? failed.map((check) => `Fix ${check.name}: ${check.detail}`)
    : [
        "Ready for a private/unlisted test upload.",
        "After publishing privately, compare average view duration and rewatch behavior before making similar videos public."
      ]
};

const outputPath = path.join(episodeDir, "retention_gate_en_20s.json");
await writeJson(outputPath, report);

console.log(JSON.stringify({
  status: report.status,
  episodeDir,
  retentionGate: outputPath,
  failed: failed.map((check) => check.name)
}, null, 2));

function wordCount(value) {
  return String(value || "").trim().split(/\s+/).filter(Boolean).length;
}

function parseArgs(argv) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    parsed[key] = next && !next.startsWith("--") ? next : true;
    if (parsed[key] === next) index += 1;
  }
  return parsed;
}
