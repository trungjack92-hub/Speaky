# Speaky Smart Clip V1.0

Requires Unified Lesson Pipeline V3.2 (release 000000037). This release is
000000038; the lesson data target stays 000000016. No lesson data migration.

- After Load duration, the initial selection is 0–60 s (or the entire source if shorter);
  Smart Clip automatically proposes one continuous 60-second spoken-English interval.
  The model uses the existing Gemini audio input format to evaluate media directly,
  without generating a transcript, vocabulary, images or full lesson.
- For sources up to 300 s, review the entire source. For longer sources, assess
  100 seconds each at start/middle/end (maximum 300 seconds). The result is the
  highest-scoring sampled interval, NOT guaranteed to be the true global best.
  The UI discloses the sample scope. Sources over 8 hours can still be selected
  manually. Timestamp suggestions are AI estimates; preview before creating.
- The initial create button waits for the recommendation, but moving either slider,
  editing either time field, selecting full media, or previewing the initial
  selection bypasses the recommendation. Old responses cannot overwrite manual
  selections or other media. No smart-clip calls on restored lessons.
- On invalid response, unavailable media, provider failure, or missing API key, do
  not invent a recommendation; the initial/manual selection stays available.
- Owner-scoped 24-hour successful recommendation cache; no new AI for a short source
  or a valid cache hit. Separate member allowance of 12 bounded provider calls per
  UTC day (one for <=5 min; three for longer); reserve budget before doing any
  calls including unsuccessful ones. Admin not subject to this daily allowance.
  One in-process recommendation per owner, two globally. No retry loops.
- Uses existing Gemini key/model, authorized media URL and owner usage logging.
  No new keys, no extra consumption of the existing lesson-use quota; additional
  Gemini media analysis is billable. Omny uses the existing validated preview asset.
- All existing lesson analysis, images, ads, category, publication permissions,
  CP/nameplate, Discussion, and admin full-video options stay on existing paths.
  No new lesson or art generation until the user explicitly clicks Create lesson.

Run scripts/install_smart_clip_v1.py after git apply (changes only script.js query
version in existing index.html). The patch deliberately does NOT patch that HTML file.
