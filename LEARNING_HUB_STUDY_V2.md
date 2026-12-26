# Speaky Learning Hub UI V2.0
Additive upgrade from the approved Learning Hub Site layout, for existing Speaky Web.
Install via `node scripts/install_hub_study_v2.cjs`. If V1.0.1 is already installed,
the existing shell is reused; otherwise the bundled shell is enabled.
The installer validates the current HTML, changes only link/script includes and
(up to) three narrowly scoped History hooks. If History differs, it skips all
three History hooks and prints a warning. Existing source controls can be opened
with Source & tools. Switching to classic UI hides the new visual layer.

- Existing video/podcast player, tabs, analysis, structured vocabulary, Listening
  Lab, Why Wrong, Grammar, version upgrade, publishing, ads, Discussion and
  community are retained. No reparenting of the playback frame or replacement of
  native result content. Any tabs present in the actual renderer are used.
- Real lesson title, summary and source metadata; desktop study rail; mobile layout.
- Manual tab completion, status, personal notes and explicit resume; no auto
  completion or playback. Stored only in the current browser, scoped to account,
  role and lesson identifier. Guests cannot save; not synchronized to Railway or
  across devices. Clearing browser storage removes this new local study state.
- In History, category filters use existing topics from the actual API. Status
  filters and labels cover saved YouTube/podcast lessons. Other lesson types
  remain in History and are shown as not tracked by this new progress tool.
- No database migration, backend change, API key, ad logic, AI prompt, or billing
  change. No new AI calls. No new category creation or content editing workflow;
  existing publish/category/upgrade tools remain in place.
- The independent Hub Site is still a separate data store; no import or migration
  of its content is performed by this patch.

Run `node tests/hub_study_v2_smoke.cjs` in the repository after installing.
The test verifies asset insertion, idempotence, guarded History hooks and JS syntax.
For live testing sign in, open a saved video or podcast from History, verify
native vocab/Listening Lab/Discussion/ads, tick a tab, add a note, reopen,
switch classic UI, and verify the same native tools still work.
