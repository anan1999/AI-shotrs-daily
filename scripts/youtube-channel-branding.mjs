#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadDotEnv } from "../src/env.js";
import { getYoutubeAccessToken } from "../src/auth/youtube.js";
import { readJson, writeJson } from "../src/utils.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = parseArgs(process.argv.slice(2));
loadDotEnv();

const planPath = path.resolve(root, args.plan || "config/youtube_channel_update_plan.json");
const bannerPath = path.resolve(root, args.banner || "assets/channel/ai-shorts-lab-banner-2560x1440.png");
const apply = Boolean(args.apply);
const plan = await readJson(planPath);
const accessToken = await getYoutubeAccessToken();
const defaultReport = apply
  ? "config/youtube_channel_branding_result.json"
  : "config/youtube_channel_branding_dry_run.json";
const reportPath = path.resolve(root, args.out || defaultReport);

const headers = {
  authorization: `Bearer ${accessToken}`
};

const current = await requestJson({
  url: "https://www.googleapis.com/youtube/v3/channels?part=snippet,brandingSettings&mine=true",
  headers,
  label: "channels.list"
});

const channel = current.items?.[0];
if (!channel?.id) {
  throw new Error("Could not resolve the authenticated YouTube channel.");
}

let banner = null;
let update = null;
let requestedBody = null;

if (apply) {
  banner = await uploadBanner({ bannerPath, headers });
  requestedBody = buildChannelUpdateBody({ channel, plan, banner });
  update = await requestJson({
    url: "https://www.googleapis.com/youtube/v3/channels?part=brandingSettings",
    method: "PUT",
    headers: {
      ...headers,
      "content-type": "application/json"
    },
    body: JSON.stringify(requestedBody),
    label: "channels.update"
  });
} else {
  requestedBody = buildChannelUpdateBody({ channel, plan, banner: { url: "<banner-url-from-channelBanners.insert>" } });
}

const report = {
  status: apply ? "APPLIED" : "DRY_RUN",
  generatedAt: new Date().toISOString(),
  planPath,
  bannerPath,
  channel: {
    id: channel.id,
    currentTitle: channel.snippet?.title || null,
    requestedTitle: plan.recommended?.name || null
  },
  banner,
  requestedBody,
  update,
  note: "Channel avatar and handle are not updated by this YouTube Data API script; use YouTube Studio if needed."
};

await writeJson(reportPath, report);
console.log(JSON.stringify({
  status: report.status,
  reportPath,
  channelId: channel.id,
  currentTitle: channel.snippet?.title || null,
  updatedTitle: update?.brandingSettings?.channel?.title || null,
  bannerUrl: banner?.url || null
}, null, 2));

async function uploadBanner({ bannerPath, headers }) {
  const bytes = await readFile(bannerPath);
  return requestJson({
    url: "https://www.googleapis.com/upload/youtube/v3/channelBanners/insert?uploadType=media",
    method: "POST",
    headers: {
      ...headers,
      "content-type": "image/png"
    },
    body: bytes,
    label: "channelBanners.insert"
  });
}

function buildChannelUpdateBody({ channel, plan, banner }) {
  const existing = channel.brandingSettings || {};
  const recommended = plan.recommended || {};
  const keywords = Array.isArray(recommended.keywords)
    ? recommended.keywords.map((item) => `"${String(item).replaceAll('"', "")}"`).join(" ")
    : recommended.keywords || "";

  return {
    id: channel.id,
    brandingSettings: {
      ...existing,
      channel: {
        ...(existing.channel || {}),
        title: recommended.name || existing.channel?.title || channel.snippet?.title,
        description: recommended.about || existing.channel?.description || channel.snippet?.description || "",
        keywords
      },
      image: {
        ...(existing.image || {}),
        ...(banner?.url ? { bannerExternalUrl: banner.url } : {})
      }
    }
  };
}

async function requestJson({ url, method = "GET", headers, body, label }) {
  const response = await fetch(url, { method, headers, body });
  const text = await response.text();
  const payload = safeJson(text) ?? { raw: text };
  if (!response.ok) {
    const error = new Error(`${label} failed: ${response.status} ${JSON.stringify(payload)}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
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
