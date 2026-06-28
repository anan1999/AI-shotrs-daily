# QA Checklist

Block publishing if any required item fails:

- Duration is over 180 seconds.
- `metadata.privacyStatus` is not `private` or `unlisted`.
- The script contains unsupported factual claims.
- An asset lacks a rights note.
- The caption file is missing.
- Synthetic media is used but `containsSyntheticMedia` is false.
- The video is not vertical or square.
- The title promises guaranteed income, medical outcomes, legal conclusions, or other high-stakes claims.

Warn but allow draft upload:

- `video.mp4` is missing because the episode is still storyboard-only.
- The CTA is weak.
- The metadata title is too long.
- The episode is similar to a previous idea.
