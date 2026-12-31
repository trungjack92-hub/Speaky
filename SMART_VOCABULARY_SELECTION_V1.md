# Speaky Smart Vocabulary Selection V1.0

Apply after Drawing Sketch V1.0 (V6.4 / V3.2 / Smart Clip V2.1).
This does not modify Drawing Sketch prompts for actual rendering, batch
packing, crop/recovery logic, validation or QA flags, ads, authentication,
community, CP, spelling, transcript, listening, grammar, or database schema.

## Where selection runs

* Initial timed YouTube and Omny lesson: filter source-grounded new rows before
  comparison repair and before the automatic visual job.
* Explicit additional-vocabulary button, semantic grouping additions,
  independent full-caption coverage, and long-phrase split children: apply
  the same selection to new rows. The old ground validator stays intact.
* Existing saved basic cards and selected text-only cards never enter the
  V6.4 visual generation queue, including admin upgrade; the existing cards
  and assets stay stored and visible. A new text-only route also stays out of
  the image queue if the lesson is mirrored to a matching imported copy.
* All image-worthy entries still use V6.4 review, Drawing Sketch V1.0 and
  independent QA, including the exact last target panel. Legacy art that was
  already approved is not regenerated. No new model request is introduced.

## Learning policy

The existing extraction calls select only practical Intermediate–Advanced
learning targets and choose study_route (text or visual) before writing
explanations. The filter deterministically rejects the teacher-reported
routine phrases and selected close variants (exact normalized whole phrase,
not a broad blacklist of common words), rejects explicit skip decisions,
and validates source grounding on the existing path. It does not guarantee
that every new low-value phrase will be recognized by the model.

"Another heart" is text-only if the model considers its contextual metaphor
a useful target. A phrase made of simple words can still have a highly useful
non-obvious meaning, e.g. pull it off. Missing study_route on a valid
non-basic row is backward-compatible; ordinary V6.4 planning still decides
whether a faithful and useful visual exists. No AI-provided QA or asset
metadata is accepted on new rows.

No quota: the independent full-caption V3.2 audit still requires all clear
caption IDs and explicit exhaustion, even when there are zero valuable
phrases. A completed scan with no additional valuable rows does not trigger
a retry merely to hit a suggested count. Existing cards are not deleted,
including already paid-for illustrations, notes and saved personal words.
New count suggestions use a lower advisory range, not an upper limit or
mandatory minimum. No data-version bump or mass migration is needed.

## Verification

Run in the application's Python environment (FastAPI and Pillow):
```sh
python3 -m unittest discover -s tests -p 'test_smart_vocabulary_selection_v1.py'
python3 -m unittest discover -s tests -p 'test_unified_lesson_pipeline_v32.py'
python3 -m unittest discover -s tests -p 'test_drawing_sketch_v1.py'
python3 -m unittest discover -s tests -p 'test_target_phrase_anchor_v64.py'
```

Tests simulate provider and SQLite paths. Live model choice quality, image
counts and usage cost must be verified on Railway. The older
test_semantic_vocabulary_v2.py readiness assertion (line 67) also fails on
the unmodified Drawing Sketch V1.0 reference; it is unrelated to this patch
and is not changed here.
