# Lesson Discussion V1 (public Web)
- Render: apply the companion Backend patch first and deploy. It adds two tables
  and a read-only CP view to the current persistent chat DB. No existing table
  or account is replaced. Keep the existing shared
  `SPEAKY_WEB_ADMIN_BRIDGE_SECRET` identical on Railway and Render, and keep
  Render's `SPEAKY_WEB_ADMIN_CHAT_EMAIL` mapped to the real community admin.
- Railway: apply this patch after the existing Add to category update and deploy.
- Discussion is below the five learning tabs; it is not a tab. A saved private
  lesson displays a publication prompt. After publishing (and admin approval
  for ordinary members), discussion becomes available. Imported copies in
  History resolve to the original publication ID. Unpublishing disables access.
  A guest can read approved video comments via the speech bubble on Home without
  exposing private History or permitting unauthenticated writes.
- Helpful is once per voter per comment, no self-votes, +10 CP through the same
  Render DB as community chat. Existing votes/CP are untouched. Deleting a
  comment removes its text, leaves reply threads and previously earned points.
  Authors can delete their own; the Web admin can moderate all. Blocked
  authors are filtered for authenticated members as in chat.
- The first release caps each discussion at 1,000 comments and limits new
  posts per account to eight per minute. Refresh loads new comments. Explain
  English opens the existing Ask AI draft, no automatic AI call.
- Tests: `python -m unittest discover -s tests -p test_lesson_discussion.py`;
  `node tests/lesson_discussion_smoke.cjs`. Backend:
  `python -m unittest test_lesson_discussion`.
