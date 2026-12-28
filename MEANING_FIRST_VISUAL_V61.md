# Meaning-First Visual Building V6.1 — upgrade recovery
Install on V6.0. Release advances; data target stays 000000013. V6.0
validated cards, old images, captions, vocabulary and grammar remain intact.
No database reset, no new external provider, no bulk regeneration on load.
Use the existing admin-only Upgrade lesson button.

* Cache/teacher-feedback plans are processed first; finish and save each group
  before making the next planning request. Invalid groups remain pending.
* For the four reported single-photo football examples, use an explicit
  two-panel teaching contrast if no replacement plan is already cached.
  Generated photos must still pass V6 quality/anatomy review before attaching.
* Request JSON explicitly; retry only explicitly unsupported optional API settings.
* Show sanitized stage, HTTP status and known API error code/parameter. Never
  show raw error bodies, caption data, image bytes or keys.
* Stop on authentication/quota/model/unreachable provider errors rather than
  repeatedly charging calls. Incomplete QA retains staged new candidate images.
* Reuse completed V6 work. No manual approval bypass; no unverified art attached.
Actual image generation and remote deployment are not verified by offline tests.
