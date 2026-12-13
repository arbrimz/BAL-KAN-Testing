# v0.7.2 — Sticky note editing hotfix (testing only)
The canvas redraws on selection pointerdown, replacing the DOM target before the browser's native `dblclick` event is guaranteed to fire.
Fix: detect the second primary-button pointerdown (`event.detail >= 2`) on a sticky note in Select mode, then open the existing editor immediately.
Fallback: select a sticky note and press Enter to open the editor.
No server, schema, or database changes. Test title edits, body edits, rich text, persistence after refresh, and two-browser synchronization before production.
