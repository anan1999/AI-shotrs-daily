# Video Text Strategy

## Recommended Default

Use AI video generators such as Sora for text-free background footage only.
Add titles, captions, and callouts locally with PowerPoint, ffmpeg, CapCut, or another renderer.

This avoids the most common failure mode: generated on-screen text becomes misspelled,
warped, unreadable, or inconsistent. Chinese text is especially fragile in generated video.

## Best Workflow

1. Generate a clean, text-free vertical background with Sora.
2. Keep `captions.srt` as the source of truth for spoken or subtitle text.
3. Overlay captions with a known font and fixed safe zones.
4. Upload only after QA confirms readability on mobile.

## When To Use English

Use all-English scripts when the target channel is English-first.
This means rewriting:

- `script.json`
- `captions.srt`
- `metadata.json`
- YouTube title/description/tags

Do not rely on Sora to draw English captions either. English generated text is more reliable
than Chinese, but it can still drift or mutate frame to frame.

## Current Sora Policy

The Sora provider now sends an English visual prompt with a strict text rule:

- no readable text
- no letters or numbers
- no subtitles or captions
- no logos or labels
- leave space for post-production captions

This keeps video generation useful while keeping typography under local control.
