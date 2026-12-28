# Speaky Smart Clip V2.0

Requires V1.0 (release 000000038). New release 000000039, data target stays
000000016. Existing lesson, ad, community, access, copyright and publication
paths are unchanged.

- For sources up to 60 s, select the full source without calling AI. Otherwise
  scan every available second of the validated source duration in 300 s windows
  overlapping by 60 s; every possible 60-second interval fits in a window.
  Never silently substitute sampling for full coverage.
- The existing Gemini audio-only provider reviews each interval and emits a
  short topic summary and up to three useful 60-second speech candidates.
  No transcript, learning material or art is generated at this step.
- A single additional text-only Gemini call ranks candidates across all window
  summaries. A failed/invalid ranking (or exhausted member ranking budget)
  falls back to deterministic regional scores with an explicit UI label.
  No additional media call. Main clip and up to two distinct non-overlapping
  alternatives; omit unavailable alternatives rather than inventing them.
- For longer scans, owner-scoped in-process background jobs return immediately
  and expose read-only progress. One running job per owner, two globally.
  Restart or interrupted connection: retry; validated per-window checkpoints
  persist. Job IDs are not transferable between accounts.
- Cache successful results and validated window responses per owner, source,
  duration, model, language, and V2 revision for seven days, reusing partial
  completed scans if a later interval fails. Old V1 samples never satisfy V2.
- Keep V1's 12 provider calls/day member limit and admin exemption. Preflight
  missing windows against remaining allowance before spending on a full scan.
  Charge only actual provider calls started; a ranking call counts separately.
  If too long for remaining allowance, no misleading partial recommendation;
  manual selection remains available. Existing max eight-hour source bound.
- Selecting manually while scanning requests cancellation before the next
  provider request; an already-started provider request may still finish and
  be charged. Valid review checkpoints remain reusable. No retries in a loop.
- Audio work grows with duration; for 20 minutes scan five overlapping windows
  (1440 seconds total audio) and at most one text-only ranking call. Costs are
  not fixed or guaranteed lower than sampling. Only after user clicks Create
  lesson does the existing V3.2 pipeline create transcript, vocabulary, images.
- Timestamp suggestions remain model estimates; preview and adjust. Full
  coverage does not guarantee the single best possible choice. No fake choices
  for short/low-speech media.

Apply patch, run scripts/install_smart_clip_v2.py to update only the query
version for script.js in actual static/index.html. No patch hunk for that HTML.
