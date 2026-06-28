#!/usr/bin/env node
import { loadDotEnv } from "../src/env.js";
import { openAiModel } from "../src/llm.js";
import { recordOpenAiUsage } from "../src/usage.js";

loadDotEnv();

if (!process.env.OPENAI_API_KEY) {
  console.error(JSON.stringify({
    status: "MISSING_OPENAI_API_KEY",
    message: "Set OPENAI_API_KEY in .env, then run npm.cmd run openai:smoke."
  }, null, 2));
  process.exit(1);
}

const model = openAiModel();
const response = await fetch("https://api.openai.com/v1/responses", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    authorization: `Bearer ${process.env.OPENAI_API_KEY}`
  },
  body: JSON.stringify({
    model,
    max_output_tokens: 80,
    input: "Return exactly this JSON: {\"ok\":true,\"route\":\"openai\"}"
  })
});

const text = await response.text();
const payload = safeJson(text);
if (!response.ok) {
  console.error(JSON.stringify({
    status: "OPENAI_SMOKE_FAILED",
    model,
    httpStatus: response.status,
    response: payload ?? text
  }, null, 2));
  process.exit(1);
}

const outputText =
  payload?.output_text ||
  payload?.output
    ?.flatMap((item) => item.content || [])
    ?.map((part) => part.text || "")
    ?.join("\n") ||
  "";

if (payload?.usage) {
  await recordOpenAiUsage({
    source: "openai:smoke",
    model,
    usage: payload.usage,
    responseId: payload.id,
    metadata: { purpose: "dashboard connectivity smoke test" }
  });
}

console.log(JSON.stringify({
  status: "OK",
  model,
  output: outputText.trim()
}, null, 2));

function safeJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
