import path from "node:path";
import { projectRoot, readJson } from "../utils.js";

export async function estimateCosts() {
  const pricing = await readJson(path.join(projectRoot, "config/pricing.json"));
  const rows = Object.entries(pricing.profiles).map(([name, profile]) => {
    const model = profile.model ? pricing.models[profile.model] : null;
    const inputCost =
      model?.inputPerMillion && profile.inputTokens
        ? (profile.inputTokens / 1_000_000) * model.inputPerMillion
        : 0;
    const cachedInputCost =
      model?.cachedInputPerMillion && profile.cachedInputTokens
        ? (profile.cachedInputTokens / 1_000_000) * model.cachedInputPerMillion
        : 0;
    const outputCost =
      model?.outputPerMillion && profile.outputTokens
        ? (profile.outputTokens / 1_000_000) * model.outputPerMillion
        : 0;
    const videoCost =
      model?.videoPerSecond && profile.videoSeconds
        ? profile.videoSeconds * model.videoPerSecond
        : 0;
    const total = inputCost + cachedInputCost + outputCost + videoCost;

    return {
      name,
      description: profile.description,
      model: profile.model || "none",
      usage: {
        inputTokens: profile.inputTokens,
        cachedInputTokens: profile.cachedInputTokens,
        outputTokens: profile.outputTokens,
        videoSeconds: profile.videoSeconds
      },
      costUsd: roundMoney(total)
    };
  });

  return {
    pricingDate: pricing.updatedAt,
    source: pricing.source,
    currency: pricing.currency,
    note:
      "Text token estimates are deliberately conservative for this project's current planner + scriptwriter workflow. Real provider invoices may differ.",
    estimates: rows
  };
}

function roundMoney(value) {
  return Math.round(value * 10000) / 10000;
}
