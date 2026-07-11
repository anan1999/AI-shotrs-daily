import { recordOpenAiUsage } from "./usage.js";

export const DEFAULT_OPENAI_MODEL = "gpt-5.5";

export function openAiModel(env = process.env) {
  return env.OPENAI_MODEL || DEFAULT_OPENAI_MODEL;
}

export function hasOpenAiConfig(env = process.env) {
  return Boolean(env.OPENAI_API_KEY);
}

export async function completeJson({ system, user, temperature = 0.4, source = "completeJson", episodeDir = null }) {
  if (!hasOpenAiConfig()) return null;

  const model = openAiModel();
  const body = {
    model,
    input: [
      { role: "system", content: system },
      { role: "user", content: user }
    ]
  };
  if (!/^gpt-5/i.test(model)) body.temperature = temperature;

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI request failed: ${response.status} ${errorText}`);
  }

  const payload = await response.json();
  if (payload.usage) {
    await recordOpenAiUsage({
      source,
      model,
      usage: payload.usage,
      responseId: payload.id,
      episodeDir
    });
  }
  const outputText =
    payload.output_text ||
    payload.output
      ?.flatMap((item) => item.content || [])
      ?.map((part) => part.text || "")
      ?.join("\n");

  if (!outputText) {
    throw new Error("OpenAI response did not include text output.");
  }

  return JSON.parse(stripJsonFence(outputText));
}

function stripJsonFence(value) {
  return value
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}
