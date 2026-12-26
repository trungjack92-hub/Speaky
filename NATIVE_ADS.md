# Speaky Native Ads V2.1 — Vocabulary & Listening Integration
Upgrade from deployed Native Ads V2. No new third-party dependencies.
Home placements remain unchanged. Add compact ads only in the video lesson
Vocabulary and Listening Lab tabs. Never Auto Discovery, chat, History list,
Saved, Home search results, transcript or other lesson tabs.

## Ad placement
Every ad occupies one normal grid cell (16:9 image, compact headline and
sponsor/CTA, explicitly labeled). No full-width banner or fake play controls.
1–5 genuine videos: at most 1 ad; 6–10: at most 2; 11–15: at most 3; 16+:
at most 4. No ad on an empty feed. A single video can have an ad next to it.
Never alter a video, replace a video, or add to its lesson counts.
One campaign per displayed feed; fewer ads if not enough eligible campaigns.

## V2.1 lesson placements
- Vocabulary: after visible genuine phrase cards 4, 8 and 12, across both
  featured and more groups. Maximum 3 per mounted list. Filtered-out words
  do not count; ad elements never count. The layout is a compact horizontal
  card, not part of the phrase or its AI analysis.
- Listening: maximum one compact card immediately **after** the Listening
  Lab root, outside the exercise layout and player. It stays stable when
  changing sentences, and disappears when navigating away.
- Only active general campaigns (no categories selected) are suitable for
  these placements, since tab DOM alone does not reliably expose lesson
  categories. Prefer distinct creatives; reuse a creative only within the
  existing cap of three impressions per tab session. A cap or lack of eligible
  campaigns can result in fewer ads. Home targeting is unchanged.
- An internal Speaky promotion opens Home in a new tab when clicked from a
  lesson, so it does not discard the current practice session.
- Shared V2 analytics, campaign dates, frequency cap and database. No
  changes to lesson data, API, AI prompts, Play/Repeat/Save, grading or CP.

## Campaign management
Admin > Community lessons > Manage ads: existing V1 campaign is copied into
the new campaigns_v2 table in the same native_ads.db; original row is not
deleted. Create, edit, enable/disable, choose one or multiple categories,
or leave categories empty for general placements. Start/end dates are
inclusive Melbourne calendar days; blank means no limit. Up to 50 campaigns.
Specific-category campaigns take precedence; general campaigns are the fallback.
All shows eligible campaigns irrespective of category, rotated by session
exposure counts and varying tie-break order. No more than three measured views
of a campaign in a browser tab session before it is ineligible for a new slot.
Existing visible cards do not disappear mid-reading at the cap.

## Analytics
Admin sees last 30 days estimated impressions (at least half the card visible
for one second), CTA clicks and CTR; admins themselves excluded. Duplicate
events from a displayed card are ignored, with short-lived signed event
tokens and event rows retained 30 days. No account IDs, IPs, cross-site
tracking or persistent personal profiles in the ads database. Frequency
counts are tab-session storage only (memory fallback if unavailable).
External creative images still make requests to their hosts; use locally
hosted images where possible. Metrics are diagnostic, not fraud-proof or
billing-grade; no advertiser billing/AdSense or subscription entitlements.
Only admin may write campaign settings. Public may read active campaigns and
submit bounded-schema event data. No external ad or AI requests.

Installation: git apply --check and git apply. Native Ads V2 intentionally
does not patch the one-line index.html; bump native-ads.js/css ?v=2 to ?v=2.1
in the local file via the provided install command, or hard-refresh after
deployment. Tests:
    python -m unittest discover -s tests -p test_native_ads.py
    node tests/native_ads_smoke.cjs
    node tests/native_ads_lesson_dom_smoke.cjs
