# Speaky Auto Discovery V1 — 000000007

Install on Speaky Web (Railway), after Smart Lesson Upgrade V2.4.
No Render backend change, no new dependency, no learning data migration.
Data target remains 000000002.

## Configure once

1. In Google Cloud Console, enable YouTube Data API v3 for your project and
   create an API key restricted to that API. Keep it on the server.
2. In the existing Speaky Web Railway service's Variables tab, add
   `YOUTUBE_DATA_API_KEY` with that key. Do not use Gemini or OpenAI keys here.
3. Optional: `SPEAKY_DISCOVERY_REGION=AU` (default Australia). Redeploy.
   With no key, public discovery remains hidden until a valid cache exists;
   the administrator sees a setup message. Normal Speaky functions continue.

## Operation

- The server checks the persistent schedule on startup and every minute.
  Each discovery cycle is claimed transactionally in `auto_discovery.db` on the
  existing data volume before the first provider request. Two overlapping
  workers sharing that volume cannot start the same cycle. The next scan is
  twelve hours after the last attempt; restarts do not reset the timer.
  After downtime the next due scan occurs at startup, not retroactively.
- Each of 13 named search topics gets one English-relevant search sorted by
  YouTube's own viewCount order, restricted to uploads within the last 12 hours,
  available for Australian viewers by default. The topic label describes the
  search; it is not a claim about official YouTube content classification.
  One batched videos.list call validates public/embeddable status, finished
  broadcasts, duration and original metadata. Explicitly non-English audio is
  excluded. Missing audio language is not proof of English speech, so Admin
  still checks the video. Return up to 5 eligible unique IDs per topic, with no
  invented videos or older fallback on a successful empty result.
- A video can match more than one topic; within each topic IDs are unique.
  Ranking is the provider's cumulative viewCount ordering, not an estimate
  of views gained in the preceding 12 hours or a global trending chart.
- At most 26 search and 26 batched details requests per normal 24-hour period
  (13 topics x 2 cycles; one details call only for nonempty searches). Quota is
  shared with other clients of the Google project. No retry loop.
- Provider failure leaves the latest successful topic list intact. 400/401/
  403/429 stop the current cycle to avoid repeated rejected calls. Expire old
  metadata after 48 hours. A manual read or browser poll never triggers YouTube
  API calls. No video/audio or captions downloaded by Discovery.
- Home has a separate Trending shelf with original video titles, channel,
  views, duration, original YouTube link and topic tabs. It polls Speaky's cached
  read-only endpoint every minute while Home is open. Community lessons remain
  separate. Existing approved publications open via the usual Community flow.
- Only Admin can use the server-validated Select video endpoint. An already
  analysed admin History video opens the saved lesson. Otherwise it pre-fills
  the existing YouTube form; explicitly Load duration and Create lesson.
  There is no AI call, learning quota use, auto publication, or History insertion
  from discovery/selection itself. Admin controls and existing member-created
  lessons are unchanged, including ordinary member duration limits.
- New lesson publishing still requires explicit consent. The search topic is
  preselected as a suggestion alongside the generated topics, editable before
  publication. Podcasts is added as a valid Home topic (all old topics remain).
  CP, nameplates, Discussion, chat, captions, prior versions and lesson data
  are not altered. No secrets in the frontend.
- Railway must be running and the same persistent volume mounted. A sleeping or
  stopped service cannot execute its background timer. The database survives
  redeploys if the volume is persistent.

API docs:
- https://developers.google.com/youtube/data/reference/rest/v3/search/list
- https://developers.google.com/youtube/data/reference/rest/v3/videos/list
- https://developers.google.com/youtube/terms/developer-policies/
