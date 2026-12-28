# Speaky automatic illustrations V3.1
Requires Unified Lesson Pipeline V3.0 (release 35). Release 36, core data 16.
After a NEW saved YouTube/Omny lesson, queue its image job automatically.
The text lesson is returned first; the browser polls read-only progress and
updates vocabulary in place, without recreating playback or re-running AI.
Current meaning-first V6.4 planner, exact final target phrase, landscape,
anatomy/meaning QA, existing cached plans/tiles and fallback recovery are used.
Text-only is permitted when no honest visual exists; failed QA never passes.
Existing old lessons are not queued on open. Explicit admin manual upgrades
remain available for old lessons or incomplete image jobs; disabled during auto.
The existing image API is called automatically for new lessons, including
members, so provider/image costs increase. Same-owner cache is reused; member
private assets and jobs stay in that member's database. Public/admin image
permissions remain unchanged. Existing member quota checks still protect lesson
creation; there is no new member write/generation endpoint.
One process-local worker, at most 16 queued jobs + one running. The queue state
is persisted per owner in a new additive SQLite table. A full queue or a process
restart is shown as deferred/interrupted, not retried automatically (avoid
duplicate paid calls). Successfully completed cards and text are retained.
No change to AI provider settings, analysis prompts, billing, or user data.
