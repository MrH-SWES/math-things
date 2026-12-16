# Private Tool Garden reconciliation

This note records the earlier 16-tool checkpoint. See the [Garden README](README.md) for the current roster, Focus, camera gestures, whole bags and verification commands.

## What changed

Base: published Garden at `c8b94dd`. Retain that build's room camera, gestures, upright boards, shared unit code, decimal shapes, and all existing registered tools except Prime Altar. The older Claude checkpoint `3154294` supplied the Plates & Bags model and native module; its overlapping room, board and decimal edits were not applied wholesale. The separate floor checkpoint `0c14099` supplied the warm matte ground and active-picker removal. Prime Altar source and standalone app remain intact. The active catalog has 16 tools, including Plates & Bags. No standalone apps or homepage changed.

Run `python3 garden/pack.py` to rebuild the single HTML. Run `python3 garden/tests/audit.py`, `node garden/tests/plates-bags.mjs`, and `node garden/tests/native.mjs` for the source and model checks. Browser tests: `node garden/tests/reconciled-preview.mjs`, `node garden/tests/gestures.mjs --offline`, `node garden/tests/decimal-geometry.mjs`, and `TOUCH=1 WIDTH=390 HEIGHT=844 node garden/tests/number-line.mjs`. Set CHROME and PLAYWRIGHT as appropriate.

## Astra's next task

Use this clean source as a checkpoint, not a release approval. Spend the budget on the room-scale Zooming Number Line, not source archaeology. The existing 1/10/100 proof wall is preserved but is not the requested design. In private build: remove reference props, make the band fill visible, keep a reachable number rail, and design same-camera navigation above 100 (through the Free Play powers if practical, with clearly named limits otherwise). Find Bead changes the view, not the value or nearby manipulatives. Keep ruler length and solid volume separate: the top of an upright ten-stick aligns at 10; a 100-height fixture is ten lengths end to end, not the default 100 flat. Use exact model heights; do not expand the local floor and shadow bounds to the highest mark. Test near-work area after returning from a higher band. Actual phone review before any publication. No video.

Other private prototypes (free-play blocks/lift, equal-volume fractions and ten-frame work, Quadrilateral Jig) are not silently promoted here. The published ordinary Number Line's grid and numeral controls were not redesigned in this merge. Do not infer classroom acceptance from browser automation.
