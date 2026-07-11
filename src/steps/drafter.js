import path from "node:path";
import { completeJson } from "../llm.js";
import { projectRoot, readJson, writeJson } from "../utils.js";

const TARGET_DURATION_SECONDS = 20;
const MAX_DURATION_SECONDS = 30;

export async function draftEpisode({ episodeDir, durationSeconds }) {
  const config = await readJson(path.join(projectRoot, "config/channel.json"));
  const plan = await readJson(path.join(episodeDir, "plan.json"));
  const targetDurationSeconds = resolveDuration(durationSeconds, config);
  const fallback = fallbackDraft({ config, plan, targetDurationSeconds });
  const llmDraft = await completeJson({
    source: "drafter",
    episodeDir,
    system: "You are an elite English YouTube Shorts story editor. Return valid JSON only.",
    user: JSON.stringify({
      task: `Write one ${targetDurationSeconds}-second, sound-off-friendly YouTube Short. Make a cinematic micro-story, not a listicle or generic tutorial.`,
      channel: config,
      plan,
      creativeRules: [
        "Use English only in narration, captions, metadata, and visual directions.",
        "Open with one specific, contrarian promise in the first 2 seconds.",
        "Create tension with a risk, choice, or consequence by second 6.",
        "Deliver one concrete payoff before second 17, then loop back to the opening.",
        targetDurationSeconds === 30
          ? "Use the extra time for one concrete example, reversal, or proof beat between tension and payoff."
          : "Stay with one idea and remove any beat that does not advance the story.",
        "Keep each narration beat concise and speakable. Avoid filler, unsupported performance claims, and income guarantees.",
        "Use text-free visual directions. Captions and overlays are added locally after generation.",
        "Keep privacyStatus private or unlisted."
      ],
      outputSchema: draftSchema(targetDurationSeconds)
    })
  });

  const draft = isUsableDraft(llmDraft, targetDurationSeconds)
    ? normalizeDraft(llmDraft, config, targetDurationSeconds)
    : fallback;
  await writeJson(path.join(episodeDir, "script.json"), draft);
  await writeJson(path.join(episodeDir, "metadata.json"), draft.metadata);
  return draft;
}

function draftSchema(targetDurationSeconds) {
  return {
    title: "string, <= 60 characters before #Shorts",
    targetDurationSeconds,
    hook: "first spoken sentence, <= 12 words",
    narrationSegments: [
      { start: 0, end: 2, text: "hook", visual: "text-free visual" },
      { start: 2, end: 6, text: "stakes", visual: "text-free visual" },
      { start: 6, end: 12, text: "tension", visual: "text-free visual" },
      { start: 12, end: 17, text: "payoff", visual: "text-free visual" },
      { start: 17, end: 20, text: "loop", visual: "text-free visual" }
    ],
    retention: {
      promise: "viewer expectation",
      tension: "risk, choice, or consequence",
      payoff: "concrete answer",
      loopLine: "ending that points back to opening",
      overlayBeats: ["<= 5 English words per beat"]
    },
    cta: "short optional follow CTA",
    assets: [{ type: "generated-image|music|sfx", promptOrQuery: "text-free asset direction", rightsNote: "commercial-use note" }],
    metadata: {
      title: "string ending #Shorts",
      description: "two short English paragraphs",
      tags: ["string"],
      privacyStatus: "private",
      containsSyntheticMedia: true,
      madeForKids: false
    },
    sourceNotes: ["claim-safety note"]
  };
}

function isUsableDraft(draft, targetDurationSeconds) {
  if (!draft || typeof draft !== "object") return false;
  if (!isEnglish(draft.title) || !isEnglish(draft.hook)) return false;
  if (!Array.isArray(draft.narrationSegments) || draft.narrationSegments.length < 4 || draft.narrationSegments.length > 6) return false;
  if (Number(draft.targetDurationSeconds) !== targetDurationSeconds) return false;
  const segments = draft.narrationSegments;
  if (Number(segments[0]?.start) !== 0 || Number(segments.at(-1)?.end) !== targetDurationSeconds) return false;
  return segments.every((segment) => isEnglish(segment.text) && wordCount(segment.text) <= 18);
}

function normalizeDraft(draft, config, targetDurationSeconds) {
  const segments = draft.narrationSegments.map((segment) => ({
    start: Number(segment.start),
    end: Number(segment.end),
    text: String(segment.text).trim(),
    visual: String(segment.visual || "Text-free cinematic visual with clear caption space.").trim()
  }));
  return {
    ...draft,
    title: String(draft.title).trim(),
    targetDurationSeconds,
    hook: segments[0].text,
    narrationSegments: segments,
    retention: normalizeRetention(draft.retention, segments),
    cta: String(draft.cta || config.cta || "").trim(),
    assets: Array.isArray(draft.assets) ? draft.assets : [],
    metadata: {
      ...draft.metadata,
      title: shortTitle(draft.metadata?.title || draft.title),
      description: String(draft.metadata?.description || "").trim(),
      tags: Array.isArray(draft.metadata?.tags) ? draft.metadata.tags.slice(0, 8) : [],
      privacyStatus: ["private", "unlisted"].includes(draft.metadata?.privacyStatus)
        ? draft.metadata.privacyStatus
        : config.defaultPrivacyStatus || "private",
      containsSyntheticMedia: Boolean(config.syntheticMedia),
      madeForKids: Boolean(config.madeForKids)
    },
    sourceNotes: Array.isArray(draft.sourceNotes) ? draft.sourceNotes : []
  };
}

function fallbackDraft({ config, plan, targetDurationSeconds }) {
  const title = String(plan.chosen?.title || "Expensive AI Video Can Still Be Boring");
  const isPromptTopic = /prompt|sora/i.test(title);
  const isMoneyTopic = /money|paid|earn/i.test(title);
  const concept = isPromptTopic
    ? {
        title: "A Sora Prompt Is Not a Story",
        description: "A stronger prompt can improve an image. A story gives the image a reason to stay.",
          overlayBeats: ["PRETTY IS NOT ENOUGH", "GIVE IT A PROBLEM", "PROMPT LAST"],
          proof: "A beautiful shot matters more once it changes the outcome.",
        segments: [
          [0, 2, "A Sora prompt is not a story.", "A gorgeous text-free AI landscape freezes mid-motion."],
          [2, 6, "Pretty footage still loses when nothing is at risk.", "A viewer's thumb hovers, ready to swipe."],
          [6, 11, "Give the viewer a choice, a clock, or a consequence.", "A creator must choose between two cards as a timer runs."],
          [11, 16, "Now the prompt has a job: make that moment feel bigger.", "The choice becomes cinematic with clear caption space."],
          [16, 20, "Prompt the image last. Earn attention first.", "Return to the opening landscape, now tied to the choice."]
        ]
      }
    : isMoneyTopic
      ? {
          title: "More AI Videos Is Not the Goal",
          description: "Making more clips is easy. Making one worth finishing is the creative work.",
          overlayBeats: ["OUTPUT IS NOT ATTENTION", "MAKE ONE PROMISE", "PAY IT OFF"],
          proof: "One clear reveal is easier to remember than five empty clips.",
          segments: [
            [0, 2, "More AI videos is not the goal.", "A rapid stack of anonymous video cards fills the screen."],
            [2, 6, "Volume feels productive until everyone swipes away.", "The cards blur past a bored viewer."],
            [6, 11, "Every short borrows attention with one promise.", "One card remains, framed by a tense ticking clock."],
            [11, 16, "Pay that promise off before you ask for anything else.", "The card opens into one simple, satisfying reveal."],
            [16, 20, "Make one finishable story, not empty output.", "The reveal loops back to the first stack of cards."]
          ]
        }
      : {
          title: "Expensive AI Video Can Still Be Boring",
          description: "Better AI tools can make a video look expensive. They cannot make an empty idea worth finishing.",
          overlayBeats: ["BEAUTIFUL. STILL BORING.", "ADD TENSION", "THEN MAKE IT BEAUTIFUL"],
          proof: "The image becomes memorable only after the choice has consequences.",
          segments: [
            [0, 2, "Beautiful AI video can still be boring.", "A premium text-free futuristic scene begins with a viewer ready to swipe."],
            [2, 6, "The tool makes it shiny. It cannot make people care.", "The scene becomes grander while the viewer stays unmoved."],
            [6, 11, "Tension is simpler: a risk, a choice, a consequence.", "Cut to a creator, a timer, and one difficult decision."],
            [11, 16, "Build that story first. Then let AI make it beautiful.", "The decision becomes cinematic without readable text."],
            [16, 20, "Better tools amplify the idea. They do not replace it.", "Loop back to the first swipe, now with a reason to stay."]
          ]
        };
  const segments = buildSegments(concept, targetDurationSeconds);
  return {
    title: concept.title,
    targetDurationSeconds,
    hook: segments[0].text,
    narrationSegments: segments,
    retention: {
      promise: segments[0].text,
      tension: segments[2].text,
      payoff: segments[3].text,
      loopLine: segments.at(-1).text,
      overlayBeats: concept.overlayBeats
    },
    cta: "Follow for AI video tests that put story before tools.",
    assets: [
      {
        type: "generated-image",
        promptOrQuery: "Text-free vertical cinematic imagery, no logos, no public figures, and clear safe space for English captions.",
        rightsNote: "Generate an original asset. Do not include logos, public figures, copyrighted characters, or platform UI."
      },
      {
        type: "music",
        promptOrQuery: `Minimal original cinematic pulse, ${targetDurationSeconds} seconds, no vocals.`,
        rightsNote: "Use a licensed royalty-free track or an original track cleared for YouTube."
      }
    ],
    metadata: {
      title: shortTitle(`${concept.title} #Shorts`),
      description: `${concept.description}\n\nSynthetic media disclosed.`,
      tags: ["AI video", "YouTube Shorts", "storytelling", "creator economy", "content strategy", "AI creators"],
      privacyStatus: config.defaultPrivacyStatus || "private",
      containsSyntheticMedia: Boolean(config.syntheticMedia),
      madeForKids: Boolean(config.madeForKids)
    },
    sourceNotes: [
      "Creative commentary only. The script does not claim guaranteed views, income, or measured performance.",
      "All readable English text is intended for captions or local overlays, not AI-generated footage."
    ]
  };
}

function buildSegments(concept, targetDurationSeconds) {
  if (targetDurationSeconds === TARGET_DURATION_SECONDS) {
    return concept.segments.map(([start, end, text, visual]) => ({ start, end, text, visual }));
  }
  const [, , hookText, hookVisual] = concept.segments[0];
  const [, , stakesText, stakesVisual] = concept.segments[1];
  const [, , tensionText, tensionVisual] = concept.segments[2];
  const [, , payoffText, payoffVisual] = concept.segments[3];
  const [, , loopText, loopVisual] = concept.segments[4];
  return [
    { start: 0, end: 3, text: hookText, visual: hookVisual },
    { start: 3, end: 8, text: stakesText, visual: stakesVisual },
    { start: 8, end: 15, text: tensionText, visual: tensionVisual },
    { start: 15, end: 21, text: concept.proof, visual: "Show one concrete visual change that proves the tension matters." },
    { start: 21, end: 26, text: payoffText, visual: payoffVisual },
    { start: 26, end: 30, text: loopText, visual: loopVisual }
  ];
}

function resolveDuration(value, config) {
  const allowed = Array.isArray(config.scriptDurationOptionsSeconds)
    ? config.scriptDurationOptionsSeconds.map(Number)
    : [TARGET_DURATION_SECONDS, 30];
  const requested = value === undefined ? Number(config.defaultDurationSeconds || TARGET_DURATION_SECONDS) : Number(value);
  if (!allowed.includes(requested)) {
    throw new Error(`Unsupported script duration ${value}. Choose one of: ${allowed.join(", ")} seconds.`);
  }
  return requested;
}

function normalizeRetention(retention, segments) {
  return {
    promise: String(retention?.promise || segments[0].text),
    tension: String(retention?.tension || segments[2]?.text || ""),
    payoff: String(retention?.payoff || segments.at(-2)?.text || ""),
    loopLine: String(retention?.loopLine || segments.at(-1).text),
    overlayBeats: Array.isArray(retention?.overlayBeats)
      ? retention.overlayBeats.map((beat) => String(beat).trim()).filter(Boolean).slice(0, 5)
      : []
  };
}

function shortTitle(value) {
  const title = String(value || "AI Shorts Test").replace(/\s+#Shorts$/i, "").trim().slice(0, 60);
  return `${title} #Shorts`;
}

function wordCount(value) {
  return String(value || "").trim().split(/\s+/).filter(Boolean).length;
}

function isEnglish(value) {
  const text = String(value || "").trim();
  return Boolean(text) && /^[\x00-\x7F]+$/.test(text) && /[A-Za-z]/.test(text);
}
