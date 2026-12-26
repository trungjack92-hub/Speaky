# Speaky Web Learning Hub UI V1.0.1

This is an additive front-end skin for the Speaky Web version after Native Ads
V2.1 and later compatible shells. The adaptive installer inserts asset tags into the existing index.html instead of replacing the entire HTML line. It changes only the layout:
persistent desktop sidebar, a small-screen drawer, compact header, visual
navigation state, and a light study canvas. The existing Home, History,
Dashboard, YouTube, Say it Right, Vocabulary, Reaction, other native modes and
authenticated actions are invoked via their existing controls. Community
categories are mirrored from existing Home filters, not recreated in storage.
The Chat Room shortcut opens the already-present Community Chat panel.

No source replacement of `script.js`, `main.py`, `native_ads.js`,
`native_ads.py`, chat, discussion, auto-discovery, listening, AI settings,
version-control, or database code. Original lesson DOM is neither reparented nor
recreated. No new API calls, AI requests, cookies, credentials, DB migrations or
background jobs. All existing buttons/handlers remain mounted. Native controls
are visually hidden only after the new sidebar is initialized. The footer
"Giao diện cũ" restores the classic shell immediately until the user selects
Learning Hub again or reloads.

V1.0 does not redesign the internal Vocabulary, Listening Lab, ads or video
layout; it leaves them in their existing containers. CP and nameplate are still
managed by the original community controls. Category shortcuts are populated
after Home is initialized. No new statistics or progress tracking are introduced.

Test:
```sh
node scripts/install_learning_hub_ui.cjs
node tests/learning_hub_ui_install_smoke.cjs
node --check static/learning-hub-ui.js
node tests/learning_hub_ui_smoke.cjs
```

The fixture checks native navigation delegation, Home category state, disabled
controls, existing ad identity, chat toggle, classic fallback and mobile drawer.
The actual checkout must pass `git apply --check`. This patch adds files only. The installer validates the existing shell, refuses partial/conflicting includes and invalid HTML, and leaves every byte other than the two asset tags unchanged. No exact minified index.html line is required.

Rollback UI without reverting any other work: use the classic-layout control or
revert only the dedicated UI commit.
