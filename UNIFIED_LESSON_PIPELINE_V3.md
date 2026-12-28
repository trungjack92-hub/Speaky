# Speaky Unified Lesson Pipeline V3.0 (release 35 / core data target 16)
- Both YouTube and Omny use the existing initial analysis plus one same-response
  coverage review. The server validates clear caption IDs and retained grounded
  vocabulary before recording the existing exhaustion marker. Suggested counts
  are not mandatory. Incomplete coverage, comparisons, topics, caption timing
  or long-chunk review remain pending; no optimistic stamp.
- Existing comparison recovery and legacy upgrades continue to use the same
  structural validators. A justified long reusable expression uses the same
  validation as a legacy keep decision.
- Target 16 certifies CORE data. Illustrations are independently optional and
  retain their own pending/version indicator. Existing images are not deleted,
  rewritten or marked validated by this change. Actual image review, target
  phrase anchor, anatomical QA and generation are unchanged; explicit admin
  opt-in is required to run image stages. No image generation when opening or
  creating a lesson. No database schema changes.
- Old lessons are not bulk rewritten. Run the existing admin upgrade to fill
  real text gaps or certify already-ready data, then optionally request images.
  Current text data need not be upgraded merely because images are absent.
- Existing provider choice, rights checks, transcript redaction, access checks,
  community, advertising and original save paths are unchanged.
- Install: apply patch, run the cache-buster installer, run tests.
- AI can still miss valid vocabulary or return invalid output. This is
  structural validation, not a guarantee of semantic completeness. Failure
  retains real pending status; no new mandatory second AI pass.
