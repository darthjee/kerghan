# frontend.md

Rewrite the "Projects module (Issues and Projects)" section of `docs/agents/architecture/frontend.md` as a description of the screens as they are now. #560–#563 are all closed, so each "built by / comes with / added by #N" phrasing collapses into a plain present-tense statement.

- Section intro: replace "built by #560 (the shared pieces and the project screens); #561 and #562 add the issue screens and the linking." with a sentence saying the section covers the shared pieces and the project screens, the issue screens, and linking and sync.
- Routes table, `#/projects` row: drop `(#563)` and keep the "Open issues" column fact.
- "The project page shows the header and, under it, the issue list (#561); "Refresh project" and "Import" come with #562.": rewrite to say the project page shows the header with "Refresh project" and "Import", and the issue list under it. Check `ProjectPage.jsx` / the project `show/` helpers to confirm where those two actions render.
- `listQuery.js` "(…, U6, reused by #561)": say it is reused by the issue list.
- Heading `### Issue screens (#561)`: becomes `### Issue screens`. Check that nothing links to the old anchor (`#issue-screens-561`); grep `docs/` for it.
- "**Bulk close and reopen** (#563, in `list/`)": becomes "(in `list/`)".
- Issue page bullet: "(`IssueLinkPanelSlotHelper`) is where #562 mounts the link panel" becomes "is where the link panel mounts (see [Linking and sync](#linking-and-sync))".
- Heading `### Linking and sync (#562)`: becomes `### Linking and sync`. Do the same anchor check.
- "filling the slot #561 left empty": becomes "mounted in the issue page's link-panel slot".
- Keep both `TODO(#324-migration)` occurrences (lines ~75 and ~95) as they are.

## Files to Change
- `docs/agents/architecture/frontend.md` — rewrite the issue-numbered passages above.
