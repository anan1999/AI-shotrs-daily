import path from "node:path";
import { projectRoot, readJson, writeJson } from "../utils.js";

export async function readBudget() {
  return readJson(path.join(projectRoot, "config/budget.json"), {
    currency: "USD",
    perVideoLimitUsd: 20,
    allowRealUpload: false,
    allowPaidVideoGeneration: false
  });
}

export async function assertBudget({ estimatedCostUsd, intent = "run" }) {
  const budget = await readBudget();
  if (Number(estimatedCostUsd) > Number(budget.perVideoLimitUsd)) {
    throw new Error(
      `Budget blocked ${intent}: estimated $${estimatedCostUsd} exceeds $${budget.perVideoLimitUsd}.`
    );
  }
  return budget;
}

export async function writeCostLedger({ episodeDir, entries }) {
  const budget = await readBudget();
  const totalUsd = entries.reduce((sum, entry) => sum + Number(entry.costUsd || 0), 0);
  const ledger = {
    generatedAt: new Date().toISOString(),
    budget,
    totalUsd: Math.round(totalUsd * 10000) / 10000,
    withinBudget: totalUsd <= budget.perVideoLimitUsd,
    entries
  };
  await writeJson(path.join(episodeDir, "cost_ledger.json"), ledger);
  return ledger;
}
