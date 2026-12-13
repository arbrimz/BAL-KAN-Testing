# BAL KAN v0.5 — Canvas Tools (Stage 1)

## Included
- Select tool (existing move/resize behavior)
- Connect tool: click a note/image, then click another note/image. The colored connection follows both objects when they move or resize.
- Pen tool: drag on the canvas to draw a colored stroke.
- Erase Lines tool: click near a line or stroke to remove the whole line/stroke (not partial erasing).
- Color picker for pen and connections.
- Persistent drawings and connections via an additive `canvas_marks` SQLite table, with authenticated APIs and WebSocket updates.

## Not yet included
- Rich text formatting inside notes
- Ctrl+G groups, group previews, group library
- Partial stroke eraser and smoothing algorithms

## Deployment
1. Upload the CONTENTS of this folder to the ROOT of the **testing** GitHub repository, not production.
2. Wait for Railway test service to deploy. It must have its own DATA_DIR and volume.
3. Hard-refresh the test website. Open a board with two objects.
4. Connect: choose Connect, pick color, click first object, click second. Move one object and reload: the line should remain attached.
5. Pen: choose Pen, drag on empty canvas, reload: stroke should remain.
6. Erase Lines: click near a stroke or connection, reload: it should remain deleted.
7. Verify normal Select, move, resize, note editing, image upload, board dashboard still work.
8. Do NOT upload to production until all tests pass and a recoverable database backup is available.

This update adds a table at application startup, so test it against a separate test database first. No existing note/image rows are intentionally modified by the new feature.
