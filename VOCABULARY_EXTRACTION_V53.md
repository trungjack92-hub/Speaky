# Vocabulary Extraction V5.3

V5.3 requires Unified Lesson Navigation V2.4. It advances data target 000000012.
No database reset, transcript download, caption regeneration or schema migration
is required. One additive snapshot per lesson/publication is retained in the
existing smart_upgrade_backups table, under vocabulary_extraction_v53.

- Restore cards hidden solely by the legacy learning-value score; metadata is
  retained. The active admin upgrade no longer calls the score reviewer.
- Keep conservative duplicate and parent/child display logic and grounded source
  validation. The same renderer serves Admin and Member.
- Existing art descriptors are preserved; the image stage only processes
  missing art candidates (including text-only decisions as appropriate).
- During an explicitly initiated admin upgrade, scan all saved reliable cues
  once for missing short, distinct phrases. New items are appended, never
  used to replace the existing list. The suggested lower count is duration
  and speech-density based, capped at 35 for longer clips; it is not a quota.
- Partial valid rows are saved, invalid rows rejected, and errors remain
  retryable. A completed explicit exhaustion result is stored against a
  caption fingerprint and visible count so short/sparse lessons are not billed
  repeatedly. Further image/comparison work uses existing upgrade stages.
- No changes to authentication, copyright/approval scope, transcript access,
  community chat, layout, lessons, grammar, account settings or AI providers.
  Published learning tabs synchronize via the existing same-source workflow.
- Existing manual/legacy review APIs remain intact; the score is no longer
  consulted for active display or the upgrade's lexical/visual readiness.

Tests: test_vocabulary_extraction_v53.py, visual_v42_filter_smoke.cjs and
existing regression tests. AI provider and live Railway deployment are not
required for the deterministic tests.
