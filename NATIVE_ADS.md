# Speaky Native Ads V1
Target: Speaky Web after Auto Discovery V1.1 Daily.
Apply with git apply --check, then git apply. The patch contains a Git binary
diff for the bundled original promotional WebP, so use git apply, not patch.

## Try it
Open Home as a guest or regular user. The first demo is a clearly labelled
Speaky house promotion, not a paid advertiser. Ads are inserted ONLY in the
public published video lesson feed and never in the admin's Auto Discovery.
After each five genuine video cards, insert a separate ad (maximum two).
For a small list of 2–5 videos, insert one between the first few videos so
the preview is visible. No ad for 0–1 videos or in Saved and search results.
Both formats: large then compact in the published feed; choose either format
individually in settings.

Sign in as admin and click Manage ads beside the Community lessons heading.
Set the advertiser, localized copy, format, image URL and destination URL.
Save or disable. The demo image is /native-ads-demo.webp. External images
use HTTPS and no-referrer but still contact their host; host your own creative.
A paid campaign must use HTTPS and turn off the house toggle.
Configuration is stored in a separate native_ads.db on DATA_DIR; it has no
lesson, chat or CP data and requires no migration. If the volume is not durable,
settings are not durable either. Guests can only read the active settings.
No paid ad network, billing, impression/click measurement, Premium entitlements,
or personal targeting in this preview; no AI or YouTube API calls are added.
No advertisement in lessons, chat, transcript, Listening Lab or History.
No fake upvotes, comments or video play icons.

Tests:
    python -m unittest discover -s tests -p test_native_ads.py
    node tests/native_ads_smoke.cjs
