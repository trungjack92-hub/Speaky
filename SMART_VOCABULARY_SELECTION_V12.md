# Speaky Smart Vocabulary Selection V1.2 — Visual Coverage Recovery

Prerequisite: Smart Vocabulary Selection V1.1, Drawing Sketch V1.0,
Unified Lesson Pipeline V3.2, and Target Phrase Anchor V6.4.

## Issue fixed
V1.1 allowed every relevant expression to receive a valid text-only decision.
The job then finished with zero pictures and zero pending reviews. Its
success message could imply that illustrations were complete.

## Behavior
- Keep learning-value filtering, existing vocabulary, private progress, ads,
  CP/nameplates, Discussion and all other lesson features unchanged.
- Complete the regular vocabulary and V6.4 visual review first.
- If there is no visible illustrated card and all relevant cards have a
  current text-only decision, run ONE extra lesson-wide planning request.
  Prioritize useful, imageable meanings (idioms, phrasal verbs, figurative
  expressions, precise collocations) and carefully distinguish literal from
  contextual figurative meanings. The review limit is 24 candidates, with
  idioms/phrasal verbs ranked first if the lesson exceeds that limit.
- Plan at most six illustrated cards in that extra pass; there is no minimum.
  Remaining candidates require individually reasoned text-only decisions.
  Malformed/incomplete responses, duplicated generic rejection reasons,
  and over-budget plans do not certify the review or trigger new images.
- Selected replacement plans and coverage metadata are committed together
  before image generation. The existing Drawing Sketch batch packing,
  image splitting, cache and individual V6.4 meaning/anatomy/final-anchor
  QA are unchanged. No image is published before QA.
- If QA rejects a selected card, it remains pending; the existing bounded
  retry/recovery path may resume it. Do not run an extra coverage request
  after provider errors or partial ordinary review. Successful coverage
  decisions are recorded; reopening or retrying a completed lesson does
  not repeat the coverage request. For >24 candidates, the remaining
  candidates are recorded as not sampled for this bounded extra pass.
- A zero-image lesson can legitimately remain text-only after review.
  The UI distinguishes no suitable illustration, pending review, and
  saved illustrated cards instead of implying images exist.
- Existing approved images are not regenerated or removed by this change;
  existing public lesson synchronization can copy the approved recovery
  result to matching older text-only copies without overwriting separately
  approved destination artwork or personal fields.
- Existing lessons that have zero images become eligible for the admin
  "Bổ sung hình ảnh" action. There are NO paid AI calls on opening or
  refreshing an old lesson. New lessons automatically run the recovery
  as part of the existing job. The extra planning and selected image
  generation/QA can incur provider charges.
- Release 000000041; data target remains 000000016 (no destructive migration).

## Install
Apply the patch, then run `python3 scripts/install_visual_coverage_v12.py`.
The installer changes only the two matching existing script cache keys in
static/index.html, regardless of the previous version strings. It validates
both tags before writing, and is idempotent. Commit static/index.html with
the patch. This avoids a whole-line HTML patch conflict.

## Test
```sh
python -m py_compile main.py visual_meaning_v60.py lesson_versions.py scripts/install_visual_coverage_v12.py
node --check static/script.js
node --check static/smart-lesson-upgrade.js
PYTHONPATH=.:tests python -m unittest test_visual_coverage_v12 test_smart_vocabulary_selection_v1 test_smart_vocabulary_selection_v11 test_drawing_sketch_v1 test_target_phrase_anchor_v64 test_direct_meaning_v63 test_visual_meaning_v60 test_visual_image_recovery_v62 test_unified_lesson_pipeline_v32 test_auto_lesson_visuals_v31 test_vocabulary_extraction_v53 test_vocabulary_chunks_v52
```

Tests use temporary databases and simulated model/image providers. They do
not bill API credits or verify the live Railway deployment.
