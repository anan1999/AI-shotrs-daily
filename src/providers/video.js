import { writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readBudget } from "../steps/budget.js";
import { projectRoot, readJson, writeJson } from "../utils.js";

const OPENAI_VIDEOS_ENDPOINT = "https://api.openai.com/v1/videos";
const DEFAULT_SORA_MODEL = "sora-2";
const DEFAULT_SORA_SIZE = "720x1280";
const DEFAULT_SORA_SECONDS = "8";
const DEFAULT_SORA_POLL_INTERVAL_MS = 10000;
const DEFAULT_SORA_POLL_TIMEOUT_MS = 30 * 60 * 1000;

export async function inspectVideoProviders(env = process.env) {
  const config = await readJson(path.join(projectRoot, "config/video_providers.json"));
  const budget = await readBudget();

  const providers = Object.entries(config.providers).map(([id, provider]) => ({
    id,
    enabled: Boolean(provider.enabled),
    kind: provider.kind,
    estimatedCostUsd:
      provider.estimatedCostUsd ??
      provider.estimatedCostUsdFor45s ??
      null,
    withinBudget: isWithinBudget(provider, budget),
    credentials: providerCredentials(id, env),
    output: provider.output || null
  }));

  return {
    defaultProvider: config.defaultProvider,
    budgetLimitUsd: budget.perVideoLimitUsd,
    providers
  };
}

export async function writeProviderDryRun({ episodeDir, providerId }) {
  const config = await readJson(path.join(projectRoot, "config/video_providers.json"));
  const provider = config.providers[providerId];
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);

  const script = await readJson(path.join(episodeDir, "script.json"));
  const text = narrationText(script);
  const request = buildProviderRequest({ providerId, provider, script, text });
  const requestName =
    providerId === "sora"
      ? `provider_request_${providerId}_${provider.seconds || DEFAULT_SORA_SECONDS}s.json`
      : `provider_request_${providerId}.json`;
  const outPath = path.join(episodeDir, requestName);
  await writeJson(outPath, request);
  return { providerId, requestPath: outPath, request };
}

export async function generateProviderVideo({ episodeDir, providerId }) {
  const config = await readJson(path.join(projectRoot, "config/video_providers.json"));
  const budget = await readBudget();
  const provider = config.providers[providerId];
  if (!provider) throw new Error(`Unknown provider: ${providerId}`);
  if (!provider.enabled) throw new Error(`Provider ${providerId} is disabled in config/video_providers.json.`);
  if (!budget.allowPaidVideoGeneration) {
    throw new Error("Paid video generation is blocked by config/budget.json allowPaidVideoGeneration=false.");
  }
  if (!isWithinBudget(provider, budget)) {
    throw new Error(`Provider ${providerId} estimated cost exceeds the per-video budget.`);
  }

  const credentials = providerCredentials(providerId, process.env);
  if (!credentials.ready) {
    throw new Error(`Provider ${providerId} is missing credentials: ${credentials.required.join(", ")}`);
  }

  const dryRun = await writeProviderDryRun({ episodeDir, providerId });
  const request = materializeRequest(dryRun.request, process.env);
  if (providerId === "sora") {
    return await generateSoraVideo({ episodeDir, providerId, provider, request });
  }

  const response = await fetch(request.endpoint || process.env.OPENAI_VIDEO_ENDPOINT, {
    method: "POST",
    headers: request.headers,
    body: JSON.stringify(request.body)
  });
  const text = await response.text();
  const payload = safeJson(text);
  const outPath = path.join(episodeDir, `provider_response_${providerId}.json`);
  await writeJson(outPath, {
    provider: providerId,
    status: response.status,
    ok: response.ok,
    response: payload ?? text
  });
  if (!response.ok) {
    throw new Error(`Provider ${providerId} request failed: ${response.status} ${text}`);
  }
  return { providerId, responsePath: outPath, response: payload ?? text };
}

function isWithinBudget(provider, budget) {
  const estimated =
    provider.estimatedCostUsd ??
    provider.estimatedCostUsdFor45s ??
    0;
  return Number(estimated) <= Number(budget.perVideoLimitUsd);
}

function providerCredentials(providerId, env) {
  if (providerId === "sora") {
    return {
      ready: Boolean(env.OPENAI_API_KEY),
      required: ["OPENAI_API_KEY"]
    };
  }
  if (providerId === "heygen") {
    return {
      ready: Boolean(env.HEYGEN_API_KEY && env.HEYGEN_AVATAR_ID && env.HEYGEN_VOICE_ID),
      required: ["HEYGEN_API_KEY", "HEYGEN_AVATAR_ID", "HEYGEN_VOICE_ID"]
    };
  }
  if (providerId === "d-id") {
    return {
      ready: Boolean(env.DID_AUTH_HEADER && env.DID_SOURCE_URL),
      required: ["DID_AUTH_HEADER", "DID_SOURCE_URL"]
    };
  }
  return { ready: true, required: [] };
}

function buildProviderRequest({ providerId, provider, script, text }) {
  if (providerId === "sora") {
    return {
      mode: "dry-run",
      provider: providerId,
      endpoint: provider.endpoint || OPENAI_VIDEOS_ENDPOINT,
      note: provider.textMode === "api-native-english"
        ? "Official OpenAI Videos API create request. Sora is generating the full English creative test natively."
        : "Official OpenAI Videos API create request. Sora is used for text-free background footage; captions should be overlaid locally.",
      headers: {
        authorization: "Bearer ${OPENAI_API_KEY}"
      },
      body: {
        model: provider.model || DEFAULT_SORA_MODEL,
        prompt: buildSoraPrompt({ script, provider }),
        size: provider.size || DEFAULT_SORA_SIZE,
        seconds: String(provider.seconds || DEFAULT_SORA_SECONDS)
      }
    };
  }

  if (providerId === "heygen") {
    return {
      mode: "dry-run",
      provider: providerId,
      endpoint: "https://api.heygen.com/v2/video/generate",
      headers: {
        "x-api-key": "${HEYGEN_API_KEY}",
        "content-type": "application/json"
      },
      body: {
        video_inputs: [
          {
            character: {
              type: "avatar",
              avatar_id: "${HEYGEN_AVATAR_ID}"
            },
            voice: {
              type: "text",
              input_text: text,
              voice_id: "${HEYGEN_VOICE_ID}"
            }
          }
        ],
        dimension: {
          width: 1080,
          height: 1920
        },
        title: "Daily Shorts Agent draft"
      }
    };
  }

  if (providerId === "d-id") {
    return {
      mode: "dry-run",
      provider: providerId,
      endpoint: "https://api.d-id.com/talks",
      headers: {
        authorization: "${DID_AUTH_HEADER}",
        "content-type": "application/json"
      },
      body: {
        source_url: "${DID_SOURCE_URL}",
        script: {
          type: "text",
          input: text,
          provider: {
            type: "microsoft",
            voice_id: "zh-TW-HsiaoChenNeural"
          }
        },
        config: {
          fluent: true,
          stitch: true
        }
      }
    };
  }

  return {
    mode: "dry-run",
    provider: providerId,
    note: provider.description
  };
}

function materializeRequest(value, env) {
  if (Array.isArray(value)) return value.map((item) => materializeRequest(item, env));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, materializeRequest(item, env)])
    );
  }
  if (typeof value !== "string") return value;
  return value.replace(/\$\{([A-Z0-9_]+)\}/g, (_, key) => env[key] || "");
}

async function generateSoraVideo({ episodeDir, providerId, provider, request }) {
  const endpoint = request.endpoint || OPENAI_VIDEOS_ENDPOINT;
  const headers = { authorization: request.headers.authorization };
  const body = applyOpenAiVideoEnvOverrides(request.body);
  const outputName = provider.output || `video-sora-${body.seconds || DEFAULT_SORA_SECONDS}s.mp4`;
  const responseName = provider.responseName || `provider_response_${providerId}_${body.seconds || DEFAULT_SORA_SECONDS}s.json`;
  const responsePath = path.join(episodeDir, responseName);
  const form = new FormData();

  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      form.append(key, String(value));
    }
  }

  const createResponse = await fetch(endpoint, {
    method: "POST",
    headers,
    body: form
  });
  const createText = await createResponse.text();
  const createPayload = safeJson(createText) ?? createText;

  await writeJson(responsePath, {
    provider: providerId,
    stage: "create",
    status: createResponse.status,
    ok: createResponse.ok,
    response: createPayload
  });

  if (!createResponse.ok) {
    throw new Error(`Provider ${providerId} request failed: ${createResponse.status} ${createText}`);
  }

  if (!createPayload?.id) {
    throw new Error(`Provider ${providerId} did not return a video id.`);
  }

  const video = await pollSoraVideo({
    endpoint,
    videoId: createPayload.id,
    headers,
    provider
  });

  if (video.status === "failed") {
    await writeJson(responsePath, {
      provider: providerId,
      stage: "failed",
      create: createPayload,
      response: video
    });
    throw new Error(`Provider ${providerId} generation failed: ${JSON.stringify(video)}`);
  }

  const contentResponse = await fetch(`${endpoint}/${createPayload.id}/content`, { headers });
  if (!contentResponse.ok) {
    const text = await contentResponse.text();
    throw new Error(`Provider ${providerId} download failed: ${contentResponse.status} ${text}`);
  }

  const videoPath = path.join(episodeDir, outputName);
  const buffer = Buffer.from(await contentResponse.arrayBuffer());
  await writeFile(videoPath, buffer);
  await writeJson(responsePath, {
    provider: providerId,
    stage: "completed",
    create: createPayload,
    response: video,
    videoPath
  });

  return { providerId, responsePath, videoPath, response: video };
}

async function pollSoraVideo({ endpoint, videoId, headers, provider }) {
  const intervalMs = Number(provider.pollIntervalMs || process.env.OPENAI_VIDEO_POLL_INTERVAL_MS || DEFAULT_SORA_POLL_INTERVAL_MS);
  const timeoutMs = Number(provider.pollTimeoutMs || process.env.OPENAI_VIDEO_POLL_TIMEOUT_MS || DEFAULT_SORA_POLL_TIMEOUT_MS);
  const deadline = Date.now() + timeoutMs;
  let latest = null;

  while (Date.now() <= deadline) {
    const response = await fetch(`${endpoint}/${videoId}`, { headers });
    const text = await response.text();
    latest = safeJson(text) ?? text;

    if (!response.ok) {
      throw new Error(`Provider sora status request failed: ${response.status} ${text}`);
    }

    if (!latest || typeof latest !== "object") return latest;
    if (["completed", "failed", "cancelled"].includes(latest.status)) return latest;
    await delay(intervalMs);
  }

  throw new Error(`Provider sora timed out while waiting for video ${videoId}. Last status: ${JSON.stringify(latest)}`);
}

function applyOpenAiVideoEnvOverrides(body) {
  return {
    ...body,
    model: body.model || process.env.OPENAI_VIDEO_MODEL,
    size: body.size || process.env.OPENAI_VIDEO_SIZE,
    seconds: body.seconds || process.env.OPENAI_VIDEO_SECONDS
  };
}

function narrationText(script) {
  return script.narrationSegments.map((segment) => segment.text).join("\n");
}

function buildSoraPrompt({ script, provider }) {
  if (provider.promptOverride) {
    const prompt = Array.isArray(provider.promptOverride)
      ? provider.promptOverride.join("\n")
      : String(provider.promptOverride);
    return prompt
      .replaceAll("{{duration}}", String(provider.seconds || DEFAULT_SORA_SECONDS))
      .replaceAll("{{title}}", String(script.title || "AI Shorts"));
  }

  const visualBrief =
    provider.visualBrief ||
    "An abstract AI-assisted daily video workflow moving from idea cards to storyboard, asset generation, QA review, and private upload approval.";
  const duration = provider.seconds || DEFAULT_SORA_SECONDS;
  return [
    `Create a ${duration}-second vertical 9:16 background video for a YouTube Short.`,
    visualBrief,
    "Style: polished SaaS product motion graphics, cinematic macro UI details, smooth timeline cards, progress indicators, review checkmarks, soft studio lighting, clean depth of field.",
    "Important text rule: no readable text, no letters, no numbers, no subtitles, no captions, no labels, no logos, no typography, no fake UI words.",
    "Composition: leave clear negative space in the upper and lower thirds so captions can be overlaid later in post-production.",
    "Safety: no real people, no public figures, no copyrighted characters, no copyrighted music, no brand marks.",
    "Theme: review-first AI workflow automation for creators."
  ].join("\n");
}

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
