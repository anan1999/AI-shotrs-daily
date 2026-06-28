import path from "node:path";
import { completeJson } from "../llm.js";
import { projectRoot, readJson, writeJson } from "../utils.js";

export async function draftEpisode({ episodeDir }) {
  const config = await readJson(path.join(projectRoot, "config/channel.json"));
  const plan = await readJson(path.join(episodeDir, "plan.json"));

  const llmDraft = await completeJson({
    source: "drafter",
    episodeDir,
    system:
      "You are a concise Traditional Chinese YouTube Shorts producer. Return valid JSON only.",
    user: JSON.stringify({
      task:
        "Create a 30-60 second YouTube Shorts draft package. Avoid unsupported factual claims.",
      channel: config,
      plan,
      outputSchema: draftSchema()
    })
  });

  const draft = llmDraft || fallbackDraft({ config, plan });
  await writeJson(path.join(episodeDir, "script.json"), draft);
  await writeJson(path.join(episodeDir, "metadata.json"), draft.metadata);
  return draft;
}

function draftSchema() {
  return {
    title: "string",
    targetDurationSeconds: 45,
    hook: "string",
    narrationSegments: [
      {
        start: 0,
        end: 4,
        text: "string",
        visual: "string"
      }
    ],
    cta: "string",
    assets: [
      {
        type: "b-roll|screen-recording|generated-image|music|sfx",
        promptOrQuery: "string",
        rightsNote: "string"
      }
    ],
    metadata: {
      title: "string",
      description: "string",
      tags: ["string"],
      privacyStatus: "private",
      containsSyntheticMedia: true,
      madeForKids: false
    },
    sourceNotes: ["string"]
  };
}

function fallbackDraft({ config, plan }) {
  const topic = plan.chosen;
  const title = topic.title;
  const duration = Math.min(config.defaultDurationSeconds || 45, 60);

  return {
    title,
    targetDurationSeconds: duration,
    hook: "你想每天自動做 Shorts？先別急著讓它直接公開。",
    narrationSegments: [
      {
        start: 0,
        end: 4,
        text: "你想每天自動做 Shorts？先別急著讓它直接公開。",
        visual: "快速切換：企劃、腳本、字幕、上傳草稿四個步驟"
      },
      {
        start: 4,
        end: 13,
        text: "比較穩的做法，是把 AI 助理拆成四段：選題、寫稿、產出素材、最後做 QA。",
        visual: "四段流程以垂直時間軸出現"
      },
      {
        start: 13,
        end: 25,
        text: "真正危險的不是自動化，而是沒有審核。版權、事實錯誤、標題太誇張，都應該在上傳前被擋下來。",
        visual: "三個紅色檢查點：版權、事實、誇大"
      },
      {
        start: 25,
        end: 37,
        text: "所以第一版只做 private 草稿：AI 每天把影片包做好，你確認沒問題，再決定要不要公開。",
        visual: "private draft -> review -> scheduled publish"
      },
      {
        start: 37,
        end: duration,
        text: config.cta,
        visual: "乾淨收尾畫面：明天繼續拆一個 AI 工作流"
      }
    ],
    cta: config.cta,
    assets: [
      {
        type: "screen-recording",
        promptOrQuery: "Record the local workflow folder and generated files.",
        rightsNote: "Self-created screen recording."
      },
      {
        type: "generated-image",
        promptOrQuery:
          "A clean vertical interface showing a daily AI video pipeline with checkmarks.",
        rightsNote: "Generate with your own licensed image model or use original UI graphics."
      }
    ],
    metadata: {
      title: `${title} #AI工作流 #Shorts`,
      description:
        "今天拆一個安全一點的 Shorts 自動化流程：先產生草稿，再 QA，最後才決定是否公開。",
      tags: ["AI工作流", "短影音", "YouTubeShorts", "自動化", "創作者工具"],
      privacyStatus: process.env.YOUTUBE_DEFAULT_PRIVACY || config.defaultPrivacyStatus,
      containsSyntheticMedia: Boolean(config.syntheticMedia),
      madeForKids: Boolean(config.madeForKids)
    },
    sourceNotes: [
      "Uses channel config and seed ideas in this repository.",
      "External platform/API claims should be checked before public publishing."
    ]
  };
}
