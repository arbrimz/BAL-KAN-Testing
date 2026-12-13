# BAL KAN Idea Board (core build, v0.1)
Node 22 + Express + SQLite (better-sqlite3) + `ws` WebSockets, vanilla-JS client. **This is a partial implementation** — see the status matrix below.

## Run locally
```
npm install
cp .env.example .env   # set SETUP_SECRET; then: export $(cat .env | xargs)
npm start              # http://localhost:3000 -> first-run wizard asks for SETUP_SECRET
npm run build          # syntax + schema check (there is no bundler)
npm run audit          # dependency vulnerability audit (manual)
```
## Data & schema
All state lives in `DATA_DIR/app.db`. Put `DATA_DIR` on a persistent disk/volume. `sql/schema.sql` is applied idempotently at start (`CREATE TABLE IF NOT EXISTS`); future changes must be written as manual SQL — back up `app.db` first and test on a preview instance with a separate `DATA_DIR`.
## Deployment (manual; not verified)
Any Node host with a persistent disk works. I did **not** check current free-tier limits or deploy anywhere; free hosts commonly sleep or have ephemeral disks, which would lose SQLite data. Verify before choosing one. Run behind HTTPS and set `NODE_ENV=production` (enables Secure cookies). Use a separate `DATA_DIR` and `SETUP_SECRET` for preview vs production.
## Admin guide
First visit: enter `SETUP_SECRET`, choose admin username/password (setup then locks permanently). Dashboard: *Invite member* (single-use 7-day link, token stored hashed, shown once), *Members* (remove / revoke invites), *Toggle maintenance* (server-enforced read-only).
## Design notes
Passwords: scrypt (not Argon2id). Sessions: random token, SHA-256 hashed in DB, HttpOnly+SameSite=Strict cookie, 30 days with Remember Me. CSRF: required `X-Requested-With` header + SameSite. Sync: server-authoritative; notes carry a version, PATCH is field-level — a conflict is only raised when the same field changed since the client's base value; creation is idempotent by client-generated id. WebSocket upgrades require a valid session; broadcasts are scoped per board. **This is not a CRDT**; concurrent edits to the same text field produce a conflict prompt, not a merge.

## Tests actually run (API level, curl, this environment)
`npm run build` passes; setup rejects wrong secret and cannot be repeated; wrong login rejected; login works; board create, note create (idempotent id), field patch, same-field conflict (409), invite join, invite reuse rejected, unauthenticated and missing-CSRF-header requests rejected.
**Not run:** any browser UI test, WebSocket live sync, two-browser collaboration, cross-browser, load.

## Feature status
**Implemented and API-tested:** first-run setup (secret-protected, one-time), login/logout/remember me, login rate limit (10 attempts/15 min per IP), invitations (hashed, 7 days, revoke, 5-user cap in a transaction), member removal (sessions revoked, content kept), boards create/list/rename with version conflict detection, notes CRUD with field-level conflict detection, maintenance read-only mode (server).
**Implemented but untested (UI/WebSocket):** splash with reduced-motion, mobile "use desktop" screen, dashboard, infinite canvas pan/zoom/Fit All, drag-to-create and drag-move notes, right-side note editor with autosave states, 12 colors, statuses, live note sync, live cursors, online presence, chat, connection indicator, beforeunload warning, shortcuts help.
**Partially implemented:** board settings (rename only), delete (soft-delete, no Undo toast/Recycle Bin UI).
**Not implemented:** logo upload, TOTP 2FA, recovery codes, CAPTCHA, password reset/profile editing, board deletion approval, rich text/CRDT, version history, comments, @mentions, reactions, notifications, search, attachments, image library/uploads/paste, drawing/vectors, connectors, shapes/text, groups, resize/rotate, lock, z-order, multi-select, undo/redo, copy/paste between boards, minimap, PNG/PDF export, backup/restore, recycle bin, storage quotas, scheduled maintenance countdown, feedback inbox, cleanup of abandoned uploads (only sessions/attempts/invites are cleaned), Safari/Firefox/Edge verification.

---
# v0.2 update (image library, lock, z-order, trash)
**Upgrade:** replace project files, keep your `data/` folder, run `npm install` and `npm start`. On start, if the `notes` table lacks the new columns, the server first writes `data/app.db.pre-migration-<timestamp>` (via `VACUUM INTO`), then adds columns (`category, priority, rot, z, locked, kind, asset_id`) and the `assets` table. Existing accounts/boards/notes are preserved (tested against a DB made by v0.1). This auto-migration deviates from the spec's "manual schema changes"; equivalent SQL is in `sql/schema.sql` + the ALTERs listed above. Back up `data/` before upgrading.
**Added:** shared image library (SHA-256 dedupe, stored in `data/assets/`, auth-protected, usage count, delete blocked while referenced — including by Recycle Bin items); image upload via button, drag-drop and Ctrl+V; client-side WebP downscale (max 2048 px) before upload; 15 MB server limit; PNG/JPEG/WebP/GIF verified by file signature (SVG **not** accepted — no sanitizer); image objects with resize (corner handle) and rotation (top handle); lock/unlock (server-enforced 423); Front/Back z-order; category and priority fields; Recycle Bin (restore, permanent delete, 30-day purge); double-click image opens it in a new tab.
**Tested (HTTP/curl, Node 22 here — not Node 26/Windows):** upgrade of a v0.1 DB, upload, dedupe, signature rejection, 15 MB limit, auth on file download, in-use delete block (also while in trash), lock enforcement on move/delete, soft-delete/restore/permanent delete, then asset delete once unreferenced.
**Not browser-tested:** drag-drop, paste, resize/rotate handles, library/trash panels, toolbar. Resize of already-rotated objects is imprecise.
**Still not implemented (unchanged from v0.1 list unless above):** pen/highlighter/eraser/shapes/text/arrows/connectors/vector drawing, comments, reactions, version history, attachments (PDF/ZIP), grouping, multi-select, undo/redo, notifications, search, board settings/deletion approval, logo upload, 2FA, recovery codes, CAPTCHA, profile editing, backup/restore, exports, minimap, feedback inbox, scheduled maintenance, cross-board copy/paste, @mentions.
