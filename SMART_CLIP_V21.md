# Speaky Smart Clip V2.1 — tolerant validation and bounded recovery

Requires V2.0 (release 000000039). New release 000000040; data target unchanged.
Reported job log showed SmartClipError, which identifies local result handling
but not the exact rejected field. This patch addresses several plausible
structured-result failures, rather than asserting a proven root cause.

- Keep valid 60-second candidates when another returned candidate is malformed.
  Accept finite numeric seconds, explicit clock strings, integer/decimal JSON
  numbers, and numeric score strings. Never clamp an out-of-bounds offset.
  Optional summary/reason/score issues do not invalidate a valid timestamp;
  trim long text and use no invented reason or score. Preserve up to three
  actual provider candidates; enforce non-overlap at final selection.
- Prompt asks for at most floor(window duration / 60), capped at three,
  candidates (fewer when appropriate). A 148-second window can contain at
  most two non-overlapping 60-second clips.
- If all candidates are invalid, attempt one simplified audio review per
  entire job, using only relative start offsets in a small JSON schema.
  A single-window explicit empty result may also use that recovery once.
  No recovery loop, no retry on quota/cancel/busy; the extra call counts toward
  the existing member allowance. If no valid English speech is identified,
  report that explicitly; manual range remains available.
- Store only normalized metadata, retain the V2 cache key (validated existing
  full scans and windows remain reusable), and cache an attempted empty
  single-window recovery to avoid repeat spending.
- Safe error codes (SC_BAD_SHAPE, SC_BAD_TIMESTAMPS, SC_NO_SPEECH,
  SC_RECOVERY_SHAPE, SC_REGION_INCOMPLETE) in server logs and job status
  text. No raw provider response, keys, media text or private URLs in logs.
- No JavaScript or index.html change; keep current V2 browser UI, background
  polling, cancellation, quotas, recommendations and alternatives. No change
  to V3.2 lesson creation, ads/community, CP/nameplate, saved data or settings.

No live Gemini API call was made in verification. Tests simulate malformed
responses for the reported 148-second source, recovery, cache reuse, no
fabricated timestamps, full coverage, and existing manual UI behavior.
