# Speaky Drawing Sketch V1.0

Applies to Target Phrase Anchor V6.4 / Unified Lesson Pipeline V3.2 and
Smart Clip V2.1 reference sources. No browser assets, existing lesson data,
release-readiness rules, authentication, ads, CP, chat, or provider settings
are modified. Both automatic new-lesson and admin-upgrade visual generation
already use visual_meaning_v60.generate_batch in main.py.

## Behavior

- New V6.4 image requests use hand-drawn graphite/ink sketch, light hatching,
  restrained teal/ochre watercolor and paper texture. Captions remain app UI
  text; no embedded labels. The subject must clearly depict the meaning.
- V6.4 previously generated a contact sheet for each phrase, up to four cells.
  V1.0 packs complete fresh groups from multiple phrases (max four cells,
  within each existing plan batch). Each related group's panels stay together.
  Two two-panel phrases can therefore share one 1536x1024 request instead of
  two at unchanged model and quality. No guarantee that a specific lesson
  costs less; rejected or malformed sheets can require recovery.
- Separate ordered crop candidates are staged inside the existing owner-scoped
  database. Each complete phrase, including its last exact target panel,
  must pass the existing independent visual QA before assets are approved
  and attached. Cropped candidates are never published as approved tiles.
- A failed split uses the existing per-phrase recovery path, never guesses
  positions. A rejected mixed-sheet plan is excluded from cross-card batching
  on retry. Unknown QA results retain candidates. Quota, timeout or other
  mixed-generation failures stop that job without extra paid fallback.
- Already approved existing art and text-only decisions remain untouched;
  valid old photos can still be retained. New candidate cache namespace
  prevents unapproved photo candidates from substituting for sketch requests.
  Old caches, backups, assets and existing lesson archives are not deleted.
- Three additive SQLite staging/exclusion tables are created lazily. No
  database reset, migration script, dependency or setting change is required.
  As before, existing jobs must finish before deploying if possible.

## Tests

Use the same Python environment with FastAPI and Pillow as the app.
```sh
python3 -m unittest discover -s tests -p 'test_drawing_sketch_v1.py'
python3 -m unittest discover -s tests -p 'test_target_phrase_anchor_v64.py'
python3 -m unittest discover -s tests -p 'test_direct_meaning_v63.py'
python3 -m unittest discover -s tests -p 'test_visual_image_recovery_v62.py'
```
These simulate image-provider responses and SQLite persistence. Live API
style fidelity, rejection rate, latency and billing must be measured on Railway.
