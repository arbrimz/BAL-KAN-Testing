# BAL KAN Idea Board v0.3 — Deployment guide

## What changed
- Desktop canvas: fixed left-side toolbar, categorized into Create, Draw, View, Object.
- Fixed pointer interaction: moving/resizing notes no longer redraws DOM elements mid-drag; zoom, fit, reset, image/library, locking, z-order and trash have dedicated handlers.
- Smart Pen: automatically smoothed vector strokes, selectable color and thickness; strokes persist in SQLite and synchronize through the existing WebSocket channel.
- Connector: click Connect, click one note/image, then another. A curved arrow follows both objects when moved.
- Animated logo intro: desktop 16:9 and portrait 9:16, skip button, reduced-motion handling.
- Added `strokes` table via an additive `CREATE TABLE IF NOT EXISTS` migration.

## IMPORTANT before deployment
1. **Back up your Railway persistent volume (`/app/data`) including `app.db`, `app.db-wal`, `app.db-shm`, and `assets/`.** A code update is not a database backup. Prefer a consistent SQLite backup/snapshot and a copy of the assets. Do not replace the volume with the ZIP.
2. Test the update in a separate staging environment with a disposable database first. Do not point staging at the live production volume.
3. Verify the app in a browser: sign in, create and move a note, select, zoom, fit/reset, upload image, lock/unlock, front/back, trash, draw and refresh, connector and move endpoints, second-browser synchronization.
4. If tests pass, upload the **contents of this ZIP** into the existing GitHub repository's `BAL_KAN_deploy_ready/` folder (replace files there; do not create another nested folder). Railway Root Directory stays `/BAL_KAN_deploy_ready`, `DATA_DIR` stays `/app/data`, volume mount stays `/app/data`.
5. Railway auto-deploys the commit. Verify the deployed app before inviting collaborators. Roll back code via GitHub/Railway if needed; the new `strokes` table is additive.

## Limitations and future work
- This package passed JavaScript syntax checks but has **not** been end-to-end browser-tested against Railway or the live database.
- Drawings can be created and persist, but individual stroke selection/eraser and stroke undo/redo are not implemented yet.
- Existing trash controls manage notes/images, not drawings.
- Existing note resize/rotate and collaborative conflict handling need further multi-user regression testing.
- The site currently remains desktop-first. The portrait intro is included for future mobile support; the existing mobile info screen is still present.
- Video files are re-encoded from the supplied originals to reduce page load, without audio.
