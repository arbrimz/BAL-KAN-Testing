# BAL KAN v0.9 — TESTING ONLY

Changes:
- Visual board cover picker with searchable thumbnail gallery, full preview, image upload, remove cover and Apply/Cancel.
- Dashboard background video replaced; loop and muted autoplay preserved, CSS blur 0.5px.
- Balanced board-opening pulse, tool feedback and sidebar animations; reduced-motion support.
- Recycle Bin previews for deleted image notes (uses existing authenticated asset endpoint).
- Ctrl+Z / Ctrl+Shift+Z undo/redo for note creation, deletion, field edits and canvas moves; history capped at 60 and reset when opening a board. Text inputs keep native undo behavior. Changes from other users are not added to local history. Version/base-field checks apply to edit undo/redo.

Important test cases:
1. Open Cover, browse, search, preview, upload, Apply, Cancel and Remove. Refresh and verify persistence.
2. Open boards and tools, verify animations and reduced-motion.
3. Delete an image note; verify thumbnail and preview in Recycle Bin, then restore.
4. Create/move/edit/delete notes; Ctrl+Z and Ctrl+Shift+Z; verify editor text undo remains native.
5. Test concurrent edits with a second account; conflicting edits must not overwrite collaborators.
6. Restart Railway testing service and verify images/boards persist.

Never deploy this ZIP to production until testing is approved. Database schema is unchanged.
