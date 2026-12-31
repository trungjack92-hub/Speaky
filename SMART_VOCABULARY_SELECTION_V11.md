# Speaky Smart Vocabulary Selection V1.1

Apply on top of Smart Vocabulary Selection V1.0 (Drawing Sketch V1.0,
Unified Lesson Pipeline V3.2 and Target Phrase Anchor V6.4 already installed).

## Behavior

- Learning-value selection remains before image generation. Routine basic
  stand-alone phrases rejected by V1.0 remain excluded for new lessons.
  Previously stored vocabulary is never deleted by this patch.
- Extraction's study_route=text is only an advisory hint, not a final image
  decision. The existing V6.4 reviewer now considers a direct visual or
  a matched contrast for retained text-only cards, especially useful idioms,
  phrasal verbs and meaningful collocations.
- Previous V6.4 empty-image decisions are eligible for a one-time review.
  Historical empty-image cached plans cannot suppress this review. A new
  validated text-only decision records a policy revision to avoid repeat
  review costs. No global lesson version bump or database migration is needed.
- For the teacher-reported idiom "like the back of my hand" (familiarity)
  and phrasal verb "came across" (accidental encounter), the planner can
  use validated, context-sensitive contrast plans without a separate
  model-planning request. The impression sense of "came across" is not
  assigned an accidental-encounter illustration. The examples are fictional.
- All new artwork still passes V6.4 direct-meaning, comparison, anatomy,
  final exact-phrase anchor and individual card QA. Drawing Sketch,
  batch packing, cache, recovery and provider handling are unchanged.
  Text-only remains acceptable when a faithful meaningful illustration
  cannot be devised. The patch does not guarantee an image for every card.
- Approved existing artwork is not flagged for re-review by this change.
  A newly confirmed text-only decision cannot erase a separately approved
  image when synchronizing matching lesson copies.
- New lessons use the existing automatic visual pipeline. For an existing
  lesson, the existing admin upgrade status detects pending image reviews
  even if its data version is current. Use **Bổ sung hình ảnh** (or the
  existing upgrade button) and confirm illustration review. Opening an old
  lesson does not automatically trigger billable generation. The one-time
  review and any required new generation/QA can incur provider costs.
- No changes to UI, advertisements, CP, nameplates, community, Discussion,
  transcript, audio/video, Listening Lab, lesson progress or personal notes.

## Verification

Run from the repository root after installing the existing project
dependencies in a virtual environment:

```sh
python -m py_compile smart_vocabulary_selection_v1.py visual_meaning_v60.py
PYTHONPATH=.:tests python -m unittest test_smart_vocabulary_selection_v1 test_smart_vocabulary_selection_v11 test_drawing_sketch_v1 test_target_phrase_anchor_v64 test_direct_meaning_v63 test_visual_meaning_v60 test_visual_image_recovery_v62 test_unified_lesson_pipeline_v32 test_auto_lesson_visuals_v31 test_vocabulary_extraction_v53 test_vocabulary_chunks_v52
```

The tests use simulated providers and temporary databases, not live
Railway or billable AI calls. The two contrast plans are tested as one
shared drawing batch (four tiles, two independent QA reviews); a QA
rejection preserves prior data and keeps that card pending.
