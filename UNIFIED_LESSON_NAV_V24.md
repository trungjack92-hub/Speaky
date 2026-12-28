# Unified Lesson Navigation V2.4

Overview and Grammar now mount the same native vocabulary navigator structure,
including the split-layout anchor, scroll body and footer. Overview pages use
the existing summary, key takeaway and topics (when present); Grammar pages
preserve original card content and order. Every tab remembers its current card
and list mode while the lesson is open. The existing native player is not
replaced by the navigator. The V2.2 competing layout CSS is removed.

This is a UI-only release. Data version, storage, AI, copyright review and
server-side permissions remain unchanged. An unapproved Overview remains
unavailable; there is no automatic approval in this update.

Run `node tests/unified_lesson_navigation_v24_smoke.cjs` for navigation tests.
The existing layout browser fixture uses the shared split stylesheet.
