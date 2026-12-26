# Speaky Native Ads V2 — Video Card
Upgrade from the deployed Native Ads V1. No new third-party dependencies.
Only public published video lessons on Home; never Auto Discovery, chat,
History, Saved, search results, transcript, Listening or other lesson views.

## Ad placement
Every ad occupies one normal grid cell (16:9 image, compact headline and
sponsor/CTA, explicitly labeled). No full-width banner or fake play controls.
1–5 genuine videos: at most 1 ad; 6–10: at most 2; 11–15: at most 3; 16+:
at most 4. No ad on an empty feed. A single video can have an ad next to it.
Never alter a video, replace a video, or add to its lesson counts.
One campaign per displayed feed; fewer ads if not enough eligible campaigns.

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
does not patch the one-line index.html; bump native-ads.js/css ?v=1 to ?v=2
in the local file via the provided install command, or hard-refresh after
deployment. Tests:
    python -m unittest discover -s tests -p test_native_ads.py
    node tests/native_ads_smoke.cjs
