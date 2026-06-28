import path from "node:path";
import { completeJson } from "../llm.js";
import { projectRoot, readJson, readText, writeJson } from "../utils.js";
import { initializeEpisode } from "../storage.js";

export async function planEpisode({ date }) {
  const config = await readJson(path.join(projectRoot, "config/channel.json"));
  const ideas = await readJson(path.join(projectRoot, "data/ideas.json"), []);
  const trendNotes = await readText(path.join(projectRoot, "data/trend_notes.md"));

  const llmPlan = await completeJson({
    source: "planner",
    system:
      "You are a cautious short-form video producer. Return valid JSON only.",
    user: JSON.stringify({
      task:
        "Choose one topic for today's YouTube Shorts draft. Return candidates and the chosen topic.",
      date,
      channel: config,
      ideas,
      trendNotes,
      outputSchema: {
        candidates: [
          {
            id: "string",
            title: "string",
            reason: "string",
            risk: "low|medium|high"
          }
        ],
        chosen: {
          id: "string",
          title: "string",
          pillar: "string",
          angle: "string",
          reason: "string"
        }
      }
    })
  });

  const plan = llmPlan || fallbackPlan({ date, config, ideas, trendNotes });
  const episodeDir = await initializeEpisode({ date, topic: plan.chosen });
  const planPath = path.join(episodeDir, "plan.json");
  await writeJson(planPath, {
    ...plan,
    date,
    episodeDir,
    generatedBy: llmPlan ? "openai" : "local-template"
  });
  return { plan, episodeDir, planPath };
}

function fallbackPlan({ config, ideas, trendNotes }) {
  const ranked = [...ideas].sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const candidates = ranked.slice(0, 3).map((idea) => ({
    id: idea.id,
    title: idea.title,
    reason: `Fits ${idea.pillar || config.contentPillars[0]} and can be explained in one crisp idea.`,
    risk: "low"
  }));
  const chosenIdea = ranked[0] || {
    id: "daily-short",
    title: "今天用一個 AI 工作流省下 30 分鐘",
    pillar: config.contentPillars[0],
    angle: "用一個具體流程示範 AI 如何幫創作者減少重複工作。"
  };

  return {
    candidates,
    chosen: {
      id: chosenIdea.id,
      title: chosenIdea.title,
      pillar: chosenIdea.pillar || config.contentPillars[0],
      angle: chosenIdea.angle,
      reason: trendNotes.includes("private")
        ? "Today is a good fit for a safety-first automation angle."
        : "Highest-priority seed idea with clear viewer value."
    }
  };
}
