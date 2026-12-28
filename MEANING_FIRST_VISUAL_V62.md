# Meaning-First Visual Building V6.2 — image splitting recovery
Install over V6.1. Data target 000000013 stays unchanged. The previous
production logs identified image splitting ValueError, but did not expose
the raw provider response or exact failed validation condition.

* Accept properly decoded single landscape PNG/JPEG/WebP at bounded sizes.
* Recover valid contact sheets with different dimensions, formats, or
  non-white strong localized seams. Do not blindly crop a single photo.
* Save the billed sheet before splitting; when structurally unsplittable,
  generate missing individual landscape images once per group on that run.
  Successful independent tiles are cached before QA, including after an
  interruption. Reuse them without additional render calls.
* All individual/cropped tiles still require full semantic, anatomical and
  comparison QA; existing approved material and old image archives remain.
  Failed QA never publishes a candidate.
* Individual fallback can cost up to one extra image request per missing
  tile; no repeated automatic image regeneration loops. Explicit future
  upgrade requests may retry unapproved images.
* Admin single-lesson GET status polling reconnects with backoff after a
  network failure. Never automatically repeat a potentially billed POST.
* Detailed sanitized split failure codes appear in logs. Offline tests use
  synthetic provider images; no remote model or production deployment test.
