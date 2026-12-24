# Speaky Chat Room V1 — Web V10 (583c13b)

## Architecture

- Chat Room is the first/default Web tab; all existing learning tabs and the private Web login remain intact.
- The browser uses same-origin /api/chat routes on Railway. The proxy uses the fixed HTTPS server from the iOS 15 Swift source, not a caller-provided URL.
- Community login/registration use existing email credentials on Render. The bearer credential is retained in a signed, HttpOnly, SameSite=Strict cookie (Secure on Railway/HTTPS); it is not returned to JavaScript. The outer Web logout tries upstream chat logout and clears the chat cookie.
- No database migration, schema change, CP recalculation, new service, or API-key requirement. Both clients continue to use the same community backend, subject to its availability and actual persistence.
- The native iOS code supplies message IDs, display names, points, optional replyTo display name, markedHelpful, myReaction and reactionCounts. Web does not invent timestamps or helpful counts. No sample messages are loaded. Without a message from a member, CP is unknown rather than assumed 0.
- Six existing rank thresholds remain unchanged. Rank Nameplates replace the separate shield images in the chat feed, header and rank details; original badge assets remain in the project but are no longer rendered. Rank details and rank list are hidden until requested. The server is responsible for authorization, CP/reaction uniqueness, blocking, reporting, deduplication, account persistence and moderation. The legacy contract identifies the current user's messages and reply targets by display name, like iOS. Duplicate display names cannot be resolved without an upstream stable author identifier; the existing backend must enforce final authorization independently of the Web UI.
- Debug/demo pairing credentials are deliberately NOT included. If the prior Admin/Test accounts are demo-only, use an existing email/password account or arrange a safe backend account migration; do not put any device secret in Web source.
- Message polling is every 3 seconds on the active, visible chat tab and stops when leaving it. Sending reuses a UUID for retry of an unchanged draft. The server remains authoritative. Ask AI opens the existing assistant with a draft; no AI call occurs until the learner presses Send.

## Validation before production/public access

1. Confirm the Render service is online, that its persistent database is mounted, and that a backup exists. Do not reset or redeploy the Render database for this patch.
2. Apply the patch to the original Web V10 commit; run the existing Web app normally. The outer Web login is unchanged. Open Chat Room, sign in using the same community email used on iOS.
3. Verify the same account's real history and CP; use two legitimate accounts to test iOS ↔ Web messages, one Helpful action, reactions, Reply, and Block/Report on a designated test message. Confirm a duplicate helpful vote is refused on the server; do not use demo secrets.
4. Verify tab switching and page reloads, then exercise Audio, YouTube, Mind Map, Say it Right, Reaction, Library, and Ask AI. Verify mobile layout. Check that the existing private Web gate remains active.
5. If the Render backend is unavailable, Chat Room displays a login/connect/retry state; it does not create a substitute database or fabricate a feed. Before making Speaky public, separately design tenant-isolated Web account access, since the current outer Web login protects a personal library.

## Offline tests

With the existing Python dependencies installed:
    python -m unittest discover -s tests -v
    python -m py_compile main.py chat_room.py
    node --check static/chat-room.js
    node --check static/script.js
    node tests/chat_room_smoke.cjs

The unit tests mock Render, verify the Swift-compatible request payloads and session handling, and never use live credentials. The Node smoke test exercises the client against a lightweight DOM and mock responses (not real browser layout validation).

## Rank Nameplates V2

The approved animated preview is adapted into `static/chat-nameplates.css` and `static/chat-room.js`.
The nameplate always reflects CP returned by Render; the renderer does not award or deduct CP. An unknown
member CP uses a neutral nameplate rather than falsely asserting Explorer. Press a nameplate to view
the existing rank, CP and progress. The rank list previews all six tiers. Pause motion in Community Ranks;
the device-local preference is stored in the browser, and system reduced-motion is respected.
Animated nameplates pause off-screen and in a hidden browser tab. No API, database, rank thresholds,
user authentication or message actions have changed. Legacy badge PNGs are intentionally retained.
