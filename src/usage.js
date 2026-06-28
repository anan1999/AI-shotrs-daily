import path from "node:path";
import { projectRoot, readJson, writeJson } from "./utils.js";

const usageLedgerPath = path.join(projectRoot, "data", "usage_ledger.json");

export async function recordOpenAiUsage({
  source,
  model,
  usage,
  responseId = null,
  episodeDir = null,
  metadata = {}
}) {
  const normalized = normalizeUsage(usage);
  const costUsd = await estimateTokenCost({ model, ...normalized });
  const entry = {
    recordedAt: new Date().toISOString(),
    provider: "openai",
    source,
    model,
    responseId,
    episodeDir,
    usage: normalized,
    costUsd,
    metadata
  };

  await appendUsageEntry(usageLedgerPath, entry);
  if (episodeDir) {
    await appendUsageEntry(path.join(episodeDir, "usage_ledger.json"), entry);
  }
  return entry;
}

export function normalizeUsage(usage = {}) {
  const inputTokens = Number(usage.input_tokens ?? usage.inputTokens ?? usage.prompt_tokens ?? 0);
  const outputTokens = Number(usage.output_tokens ?? usage.outputTokens ?? usage.completion_tokens ?? 0);
  const totalTokens = Number(usage.total_tokens ?? usage.totalTokens ?? inputTokens + outputTokens);
  const cachedInputTokens = Number(
    usage.input_tokens_details?.cached_tokens ??
      usage.prompt_tokens_details?.cached_tokens ??
      usage.cached_input_tokens ??
      0
  );

  return {
    inputTokens,
    cachedInputTokens,
    outputTokens,
    totalTokens
  };
}

async function appendUsageEntry(filePath, entry) {
  const current = await readJson(filePath, {
    generatedAt: new Date().toISOString(),
    currency: "USD",
    entries: []
  });
  const entries = [...(current.entries || []), entry];
  const totalTokens = entries.reduce((sum, item) => sum + Number(item.usage?.totalTokens || 0), 0);
  const totalCostUsd = entries.reduce((sum, item) => sum + Number(item.costUsd || 0), 0);

  await writeJson(filePath, {
    generatedAt: new Date().toISOString(),
    currency: current.currency || "USD",
    totalTokens,
    totalCostUsd: roundMoney(totalCostUsd),
    entries
  });
}

async function estimateTokenCost({ model, inputTokens, cachedInputTokens, outputTokens }) {
  const pricing = await readJson(path.join(projectRoot, "config", "pricing.json"), {});
  const modelPricing = pricing.models?.[model];
  if (!modelPricing) return null;

  const billableInputTokens = Math.max(0, Number(inputTokens || 0) - Number(cachedInputTokens || 0));
  const inputCost = (billableInputTokens / 1_000_000) * Number(modelPricing.inputPerMillion || 0);
  const cachedCost =
    (Number(cachedInputTokens || 0) / 1_000_000) * Number(modelPricing.cachedInputPerMillion || 0);
  const outputCost = (Number(outputTokens || 0) / 1_000_000) * Number(modelPricing.outputPerMillion || 0);
  return roundMoney(inputCost + cachedCost + outputCost);
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 10000) / 10000;
}
