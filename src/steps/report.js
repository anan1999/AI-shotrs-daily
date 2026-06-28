import path from "node:path";
import { pathExists, readJson } from "../utils.js";

export async function buildEpisodeReport({ episodeDir }) {
  const plan = await readJson(path.join(episodeDir, "plan.json"), {});
  const script = await readJson(path.join(episodeDir, "script.json"), {});
  const metadata = await readJson(path.join(episodeDir, "metadata.json"), {});
  const qa = await readJson(path.join(episodeDir, "qa_report.json"), {});
  const uploadRequest = path.join(episodeDir, "upload_request.json");

  const artifacts = {
    storyboard: path.join(episodeDir, "storyboard.html"),
    captions: path.join(episodeDir, "captions.srt"),
    metadata: path.join(episodeDir, "metadata.json"),
    qaReport: path.join(episodeDir, "qa_report.json"),
    uploadRequest,
    video: path.join(episodeDir, "video.mp4")
  };

  return {
    episodeDir,
    chosenTopic: plan.chosen?.title || script.title || "(unknown)",
    title: script.title || metadata.title || "(unknown)",
    privacyStatus: metadata.privacyStatus || "(unknown)",
    qaStatus: qa.status || "(not run)",
    publishBlockingIssues: publishBlockingIssues(qa),
    artifacts: await annotateArtifacts(artifacts)
  };
}

function publishBlockingIssues(qa) {
  const checks = qa.checks || [];
  return checks
    .filter((check) => !check.pass && check.severity !== "warning")
    .map((check) => check.name);
}

async function annotateArtifacts(artifacts) {
  const result = {};
  for (const [key, artifactPath] of Object.entries(artifacts)) {
    result[key] = {
      path: artifactPath,
      exists: await pathExists(artifactPath)
    };
  }
  return result;
}
