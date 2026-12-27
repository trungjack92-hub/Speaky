# Speaky Visual Word Building V2: Shared Image Library & Batch Generation

Requires V1/V1.1 installed, data target 000000005. Release increments; no data
target increase because valid V1 photo strips are compatible. Previously completed
lessons remain current. V1 strips remain readable and are not regenerated,
deleted, or automatically split into reusable tiles without reliable sense metadata.

The existing administrator-only Nâng cấp bài học button and History upgrade
continue to work. No new user generation endpoint. V2 chooses the existing
text model to plan 2–4 semantic tiles per missing expression, caches the plan,
and looks up each tile in the persistent shared admin SQLite dictionary. Match
exact normalized English teaching label + contextual sense + visual variant
(no word-only or fuzzy matching). Different senses of patch, for example, are
separate. The planner supplies keys; phrasing variability can reduce cache hits,
and accuracy of AI-generated meaning/imagery is not guaranteed.

The image provider is the same configured image model as V1; V2 explicitly sends
quality=medium and size=1536x1024 (overrides any previous low/high quality setting).
All missing, deduplicated cells are grouped in sheets of at most 9 (normally 3x3).
Smaller last batches use smaller grid dimensions. The server validates PNG size,
visible grid dividers and nonempty assigned tiles, crops with Pillow (already a
Speaky dependency), and saves each PNG tile in SQLite. This is deterministic and
does not require an additional AI call. The geometry checks cannot guarantee
that the model depicted the correct objects or put each subject in the right cell.

The shared library is additive; old data and read access checks remain intact.
New V2 descriptors store opaque tile IDs, English and Vietnamese labels, and
operators. Each tile can open at full size, no AI calls on page reads. Approved
public lesson snapshots and matching copies reuse referenced tiles. Private
images remain access-checked, as in V1.

After each successful sheet, save tiles and attach complete phrases in a
transaction; partial work is retained if a later sheet fails. On retry, reuse
cached plans and saved tiles, only request missing tiles. The job displays new
tiles, reused slots, and image request counts (requests are not actual bills).
There is no automatic paid retry for malformed or ambiguous provider responses.
A failed or rejected image sheet can still incur a charge. API access, quota,
billing, and Railway persistent storage are required. Existing live provider
behavior and actual per-batch success rate have not been verified by the installer.

New lessons still get imagery only on explicit admin upgrade. If no missing
data applies, no generation. Use the existing OpenAI API key; no new API key,
database reset, or separate configuration.

Tests: python3 -m unittest discover -s tests -v
and node tests/semantic_vocabulary_v2_smoke.cjs.
