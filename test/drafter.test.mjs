import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { draftEpisode } from "../src/steps/drafter.js";

test("local script fallback creates an English 20-second retention story", async () => {
  const episodeDir = await mkdtemp(path.join(os.tmpdir(), "daily-shorts-draft-"));
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "";

  try {
    await writeFile(path.join(episodeDir, "plan.json"), JSON.stringify({
      chosen: {
        id: "prompt-to-video-003",
        title: "One Sora prompt is not a content strategy"
      }
    }));
    const draft = await draftEpisode({ episodeDir });

    assert.equal(draft.targetDurationSeconds, 20);
    assert.equal(draft.narrationSegments[0].start, 0);
    assert.equal(draft.narrationSegments.at(-1).end, 20);
    assert.match(draft.title, /^[\x00-\x7F]+$/);
    assert.match(draft.metadata.title, /#Shorts$/);
    assert.equal(draft.metadata.privacyStatus, "private");
    assert.equal(draft.narrationSegments.length, 5);
    assert.ok(draft.retention.promise);
    assert.ok(draft.retention.tension);
    assert.ok(draft.retention.payoff);
    assert.ok(draft.retention.loopLine);
    for (const segment of draft.narrationSegments) {
      assert.match(segment.text, /^[\x00-\x7F]+$/);
      assert.ok(segment.text.split(/\s+/).length <= 18);
    }
  } finally {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    await rm(episodeDir, { recursive: true, force: true });
  }
});

test("30-second mode adds a concrete proof beat before the payoff", async () => {
  const episodeDir = await mkdtemp(path.join(os.tmpdir(), "daily-shorts-draft-"));
  const previousKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "";

  try {
    await writeFile(path.join(episodeDir, "plan.json"), JSON.stringify({
      chosen: { id: "creator-money-004", title: "More AI videos are not the goal" }
    }));
    const draft = await draftEpisode({ episodeDir, durationSeconds: 30 });

    assert.equal(draft.targetDurationSeconds, 30);
    assert.equal(draft.narrationSegments.length, 6);
    assert.equal(draft.narrationSegments.at(-1).end, 30);
    assert.equal(draft.narrationSegments[3].start, 15);
    assert.equal(draft.narrationSegments[3].end, 21);
    assert.ok(draft.narrationSegments[3].text.length >= 12);
  } finally {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = previousKey;
    await rm(episodeDir, { recursive: true, force: true });
  }
});
