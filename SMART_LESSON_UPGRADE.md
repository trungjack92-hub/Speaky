# Smart Lesson Upgrade V1

- Railway / Speaky Web only. Admin History has Upgrade per eligible saved YouTube lesson, Upgrade all, progress, and Stop after current lesson. Grouped attempts can be expanded to upgrade individually. No automatic AI calls on opening saved lessons. Existing manual vocabulary enrichment remains available as before; Gemini captions and existing initial lesson generation are unchanged.
- Initial data migration (`vocabulary-thinking-v1`): fill missing or incomplete source-grounded vocabulary comparisons using the existing text-only OpenAI lesson-analysis service. Reuse the saved captions, no new Gemini video transcription. Existing complete entries and all other lesson fields are untouched. Current UI language determines the new explanation language. Existing caption errors are not corrected by this migration. Lessons with no usable saved vocabulary/captions are not eligible; full transcript refresh needs a separate explicit migration with validation of dependent data.
- Status is derived from actual data completeness, not a blanket version stamp. To add future stored-data features, register a new migration and explicit eligibility, validation and merge rules; a new UI-only feature requires no data upgrade. Backups use unique migration identifiers.
- Private administrator data and corresponding admin publication snapshot are updated in one SQLite transaction. All previous JSON is backed up once per migration in `smart_upgrade_backups`; audio, title, identifiers, ordering, categories, revision, approvals, opens and discussion links stay unchanged. No new History row. Public snapshots are updated only for matching captions; independently changed snapshots are left alone. Imported copies on the same approved publication revision receive only missing comparisons on next History open, without AI or a new import. Member-owned private lessons and publications are not re-analysed by the administrator job.
- All smart upgrade endpoints enforce administrator role. Batch uses one sequential in-memory job per server process; the stop action waits for the current lesson. Each lesson commits independently; failures do not alter the previous lesson or snapshot. If Railway restarts, unfinished job progress is lost but completed lessons stay saved; run Upgrade All again and already complete lessons are skipped. Existing provider configuration required. No Render change.

## V1.1 recovery

- A valid comparison is committed as soon as it is available, including matching Home snapshots. An incomplete text response no longer invalidates other valid comparisons; status distinguishes partial upgrades. Explicit retries request only missing phrases (at most one additional text request per lesson in each run). Long sources send focused saved caption windows instead of the complete video transcript. No video reanalysis.
- Administrator Vocabulary tab reads saved progress automatically without AI and its upgrade button uses the same background job as History. If a phrase cannot be matched to saved captions, no explanation is invented.

## V2 — version control
- Release code `000000002` and data target `000000002` are separate nine-digit
  strings in `lesson_versions.py`. A future UI-only patch increments RELEASE
  without invalidating lesson data; a data migration explicitly changes its target
  and validators. Never blindly stamp a lesson on deployment.
- Every saved video/podcast has a deterministic nine-character display code
  derived from its existing ID. It is not a unique database key or authentication
  token. A local community import has its own stable display code.
- Old unstamped records display `000000000` (unverified legacy), even if some
  components already pass. New records receive the target only after successful
  structural validation. History and lesson detail report live component checks.
- Admin can certify structurally complete old records without an AI call. V2
  upgrades missing, grounded vocabulary comparisons only; if other components
  fail checks, the old data version stays unchanged and the job reports partial
  or requires review. Gemini caption timestamps are still estimates.
- Existing captions, translations, saved words, learning history, publication
  IDs/revisions, audio, comments and CP are not regenerated or deleted.
  Admin's matching public snapshots receive additive updates in the same
  transaction; existing imported copies sync when opened in History.
- Backups retain pre-migration JSON. No database ID change or destructive schema
  migration. No auto AI jobs on read. The existing explicit comparison and
  other learning functions remain unchanged. No external service configuration.

## V2.1 — per-lesson action, release 000000003
- Admin can open a saved video and use **Upgrade lesson** beside its version,
  independently of the active tab. The existing History bulk and single-row
  controls remain. A single action sends exactly one stored lesson ID.
- The control checks the server before starting; it reports current/no automatic
  upgrade available without an AI request. Running jobs are polled and the
  lesson version and vocabulary comparisons refresh without reloading the video.
- Overview no longer displays related context; prior saved context and its API
  remain intact. The data target is still 000000002 (no new data migration).

## V2.2 — comparison recovery and diagnostics (release 000000004)
- Keep Gemini captions and the existing OpenAI comparison model unchanged.
- Retry confirmed temporary provider HTTP 5xx / rate-limit errors at most once.
  Do not auto-retry quota exhaustion, invalid credentials, permissions or
  uncertain timeouts; give specific, sanitized guidance instead.
- Reduce the text-only comparison batch if explicitly rejected for size.
  Preserve validated comparisons, original captions and all other lesson data.
- Logs contain only error class and HTTP status, not the raw provider response.
  Data target remains 000000002; no new lesson schema or forced regeneration.
- Snapshot job state before reading saved data so a completion response cannot
  report a stale pre-upgrade version.

## V2.3 — HTTP 400 comparison compatibility (release 000000005)
- Include an explicit JSON instruction in the actual request input, matching
  the normal lesson-analysis request shape, rather than sending bare JSON.
- On an HTTP 400 naming an optional incompatible reasoning or text-format
  setting, retry once without that setting. Keep the same configured model,
  output-token cap, source text and strict JSON/grounding validation.
- Other 400 failures are not retried blindly. Show known safe error-code and
  parameter identifiers in the admin message and Railway logs, never raw
  provider bodies or credential values. Data target remains 000000002.

## V2.4 — minimum required data (release 000000006)
- A grounded vocabulary phrase is ready when it has a distinct ordinary/simple
  alternative and a non-empty difference. Detailed focus and word choices are
  optional; retain and display them if available. Existing usable comparisons
  are neither regenerated nor replaced. Missing comparisons alone are sent to
  the existing text AI; partial pairs retain their existing wording and contrast.
- Older caption sources can pass structural checks if timestamps, cue IDs and
  translations are valid. Their source is retained and identified; no new
  transcription, timing changes or guarantee of transcript accuracy. Invalid or
  incomplete captions remain review items, not automatic migrations.
- Data target remains 000000002. Admin can certify old ready lessons with zero
  AI calls. Repeated upgrades of current lessons make no further AI requests.
  Existing publication/import sync and backups remain additive.
