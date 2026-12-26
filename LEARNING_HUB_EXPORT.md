# Speaky Learning Hub Export V1
This additive patch exposes a static page at `/learning-hub-export.html`.
It uses `GET /api/history` and `GET /api/history/{id}` with the existing
same-origin authenticated browser session. It never posts to any analysis or
history endpoint, changes the database, publishes a lesson, or sends credentials
to another origin. Existing routes, ads, chat, CP and UI files are untouched.

Open https://speaky.up.railway.app/learning-hub-export.html after deployment
and sign in on Speaky if prompted. Select only lessons not already imported,
download the JSON, then choose "Nhập bài" in the private Learning Hub:
https://speaky-learning-hub.restfulwasp512.chatgpt.site

The export maps saved history fields into the existing Hub import contract:
id, title, category, kind, url, duration, description, transcript (including
segment translations joined by segment ID), words and saved thinking, Q&A,
already-saved gap exercises and explanations, mindmap, and infographic URLs.
Unsupported/missing fields remain empty; no new analysis is fabricated.
The progress and notes in the destination are independent. Discussion and CP
are unchanged in Speaky and not copied. Uploaded private audio cannot be played
directly in the Hub; manually upload an authorised copy there if desired.
Do not re-import the same export into Hub V1: the current Hub import UI creates
a second lesson rather than merging IDs. This is a one-way manual export bridge,
not background sync.

Smoke test: node tests/learning_hub_export_smoke.cjs
No third-party dependencies, server middleware changes or new Railway variables.
