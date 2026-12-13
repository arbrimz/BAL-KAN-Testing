# BAL KAN v0.7.3 testing — reliable note editor access

- Sticky notes show an **Edit** button on hover or selection. Click it to open the existing editor, regardless of double-click support.
- Double-click detection also uses a 550ms same-note pointerdown check to survive canvas redraws.
- Select a note and press Enter remains an alternative.
- No server/database changes. Existing v0.7.1 selection remains.

Test: click Edit, rename title, edit description, format a word, refresh, verify persistence; test Ctrl-click and marquee again. Do not deploy to production until tested.
