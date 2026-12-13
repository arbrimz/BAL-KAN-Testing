# BAL KAN v0.4 Stage 2 — testing release

## Included
- Dashboard cards with custom cover images from existing image assets or new uploads, rename, and admin-only soft deletion and restoration.
- A separate board Recycle Bin, with 30-day recovery. Deleted boards containing notes are deliberately retained beyond 30 days rather than automatically destroying their content; final cleanup requires a future explicit design.
- Image library empty-state fix and explicit image-fetch error handling.
- Stage 1 left toolbar, resize behavior and intro animations preserved.

## Important
This package has not been tested in a live browser or deployed by the assistant. Test on the separate Railway testing service first. The image library bug reported by the user may have another cause; do not assume it is fixed until verified.

## Deployment
Upload the files to the *testing* GitHub repository root. Railway will deploy from GitHub. Confirm test data, image library, cover upload, rename, board delete and restore, and refresh persistence. Back up the production SQLite database and volume assets before any production rollout. Do not upload the test SQLite database to production. Ensure production uses its existing DATA_DIR and volume. Changes to the database are additive (thumbnail_asset_id column on boards).
