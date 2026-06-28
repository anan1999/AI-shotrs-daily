import { readFile } from "node:fs/promises";
import path from "node:path";
import { readBudget } from "../steps/budget.js";
import { getYoutubeAccessToken } from "../auth/youtube.js";
import { pathExists, readJson, writeJson } from "../utils.js";

export async function uploadYoutube({
  episodeDir,
  dryRun = true,
  privacyStatus,
  videoFile = "video.mp4",
  metadataFile = "metadata.json"
}) {
  const metadataPath = path.join(episodeDir, metadataFile);
  const metadata = await readJson(metadataPath);
  const videoPath = path.join(episodeDir, videoFile);
  const uploadBody = {
    snippet: {
      title: metadata.title,
      description: metadata.description,
      tags: metadata.tags,
      categoryId: "27"
    },
    status: {
      privacyStatus: privacyStatus || metadata.privacyStatus || "private",
      selfDeclaredMadeForKids: Boolean(metadata.madeForKids),
      containsSyntheticMedia: Boolean(metadata.containsSyntheticMedia)
    }
  };

  if (dryRun || process.env.SHORTS_AGENT_DRY_RUN === "true") {
    const requestName =
      videoFile === "video.mp4"
        ? "upload_request.json"
        : `upload_request_${path.basename(videoFile, path.extname(videoFile))}.json`;
    const requestPath = path.join(episodeDir, requestName);
    await writeJson(requestPath, {
      mode: "dry-run",
      endpoint: "https://www.googleapis.com/upload/youtube/v3/videos",
      part: "snippet,status",
      metadataPath,
      videoPath,
      body: uploadBody,
      note: "Set SHORTS_AGENT_DRY_RUN=false and YOUTUBE_ACCESS_TOKEN for a real upload."
    });
    return { status: "DRY_RUN", requestPath };
  }

  const budget = await readBudget();
  if (!budget.allowRealUpload) {
    throw new Error(
      "Real upload is blocked by config/budget.json. Set allowRealUpload=true after OAuth is configured and you approve private/unlisted uploads."
    );
  }

  const accessToken = await getYoutubeAccessToken();
  if (!(await pathExists(videoPath))) {
    throw new Error(`Cannot upload because video file is missing: ${videoPath}`);
  }

  const form = new FormData();
  form.append(
    "metadata",
    new Blob([JSON.stringify(uploadBody)], { type: "application/json" })
  );
  const videoBuffer = await readFile(videoPath);
  form.append("video", new Blob([videoBuffer], { type: "video/mp4" }), "video.mp4");

  const response = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken}`
      },
      body: form
    }
  );

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`YouTube upload failed: ${response.status} ${text}`);
  }

  const result = JSON.parse(text);
  await writeJson(path.join(episodeDir, "upload_result.json"), result);
  return { status: "UPLOADED", result };
}
