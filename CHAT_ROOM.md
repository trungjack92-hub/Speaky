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

## Community Home V1 (after Chat Room + Nameplates)

- Home replaces the separate Chat Room tab as the default view: a responsive lesson grid plus the existing
  community chat on the right. Collapse chat to stop its polling; expand to reconnect. On narrow screens
  the chat stacks under the feed. The Rank panel, nameplate thresholds, existing Render login, messages,
  Helpful, reactions, moderation, and CP source remain unchanged.
- The Mind Map and Audio navigation tabs are removed, **not their implementations**. The Create lesson
  menu keeps both existing tools accessible, as does History. All existing learning tabs/renderers,
  AI Settings, Vocab, Dashboard, History and logout remain. Ask AI uses a new original cloud image and
  a floating launch button; the existing endpoint, conversation history and controls are retained.
  Home/chat content is excluded from Ask AI's automatic current-lesson context.
- This release is a **private owner/admin pilot**, not a public, tenant-isolated application. The existing
  Web login is a single trusted-owner gate and does not distinguish multiple owners or community roles.
  Never distribute its credentials to untrusted users. Community chat identities do not confer Web
  administrator permissions. User-created public lessons require distinct accounts, ownership and
  moderation; these are deliberately not added here. The existing gate is unchanged.
- From Home -> Publish lesson, review and select an existing saved YouTube/Podcast, Say It Right or
  Reaction lesson, choose a topic and explicitly confirm. No existing History records are automatically
  published, and personal Audio/Mind Map sessions are not eligible in the pilot. The feed starts empty.
  Publications are references in a new `community_publications` table in the existing persistent
  `vocabulary.db`. No existing table or data is rewritten; unpublish removes only the feed reference.
  Deleting the original History item hides it from the feed. Edits to the underlying saved lesson will
  be reflected; the publication is not an immutable snapshot.
- Feed uses real video thumbnails (where a valid YouTube ID is saved; browser requests the thumbnail
  only) and category covers otherwise. No fake lessons, views, names, avatars or CP. The duration label
  is the saved segment length, not the entire video. For you is newest-first in this pilot; Popular
  uses actual successful open counts, not unique learners. Bookmarks are device-local.
- Lesson cards open the existing saved lesson data without a new initial analysis request. The same
  explicit follow-up AI actions inside each lesson remain available. Share adds a title and link to an
  existing chat draft or copies the link if the chat cannot accept a draft. Sending is still explicit.
  Web chat renders same-origin lesson links as clickable; iOS retains plaintext messages. The link
  requires access to the same private Web and an extant publication.

### Validate before deploying

1. Back up the Railway persistent volume. Apply to commit `6f0f4da` (Chat Room + Nameplates).
2. Run `python -m unittest discover -s tests`, `node tests/chat_room_smoke.cjs`,
   `node tests/community_home_smoke.cjs`, and the JS/Python syntax checks.
3. On Railway, sign in with the original private Web account, confirm Home and chat work, then explicitly
   publish one existing test lesson. Check card, search, topic, bookmark, opening, sharing, and unpublish.
   Confirm unpublish leaves History intact. Verify both desktop and mobile layouts.
4. Verify the same iOS chat account returns the same CP, send/receive and Helpful behavior. Run the
   existing learning tabs and the hidden legacy tools from Create lesson, plus Vocab, History,
   Dashboard and Ask AI. No change to the Render deployment or iOS app is needed.

## Persistent app shell V1.1

Home, YouTube, Say It Right, Reaction, History, Vocab, Dashboard and the legacy tools now reuse
the same header, navigation and responsive layout. The chat sidebar is outside the changing lesson
workspace and mounts once per Web document. Collapse pauses polling and animations without deleting
the chat view, credentials, draft, or selected rank; expanding reconnects. A real server-side session
expiry still requires normal sign-in. A temporary failure checking the session shows Retry rather than
a misleading login form. No CP, account, password, database or Render API is changed.
The browser Back/Forward buttons navigate tabs using the History API instead of leaving the document;
the Speaky logo and same-origin shared-lesson links navigate within the app. Search stays in the header;
press Enter from another mode to search the Home feed. Current Affairs remains in Create lesson.
For public launch, separate guest visibility and tenant-specific permissions/storage must be designed
and tested first; this patch deliberately preserves the private Web gate.
