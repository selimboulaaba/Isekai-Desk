# Isekai Desk: notes for Claude

A Windows desktop idle game (Electron 33, vanilla JS, no framework, no bundler). A transparent, click-through, always-on-top window shows a tower of anime worlds with pixel characters. Players recruit, fuse, place, explore and fight. Personal fan project. The owner is not a developer: explain in plain words, show results, and verify changes in the running game.

## Layout on disk

```
Desktop/Isekai Desk/
  Source/     <- this repo. All work happens here.
  Play/       built by `npm run release` (portable: Play/Isekai Desk.lnk -> game/Isekai Desk.exe). Never edit.
  Install/    built by `npm run release` (Install Isekai Desk.vbs + files/). Never edit.
```
The player's real save is `%APPDATA%\Isekai Desk` (`saves/`, `save-slots/`, `settings.json`). Never read, write or delete it unless asked. Test with a throwaway save (see `tools/shot.js`).

## Commands

| | |
|---|---|
| `npm test` | All rule tests (node:test, ~1 s). Run after every logic change. |
| `npm start` | Dev copy of the game. |
| `node tools/shot.js --out x.png [--open <tab>] [--eval setup.js] [--delay ms]` | Screenshot the real game with a fresh temp save. This is the main way to verify UI. |
| `npm run simulate -- <days> <hours/day> <seed>` | Bot plays the real rules with a fake clock. Use after changing `data/balance.json`. |
| `npm run release` | Rebuilds `../Play` and `../Install`. Refuses while the game is running (it locks its files), so ask the owner to quit it from the tray. |
| `python tools/make_props.py [--sheet x.png]` | Regenerates prop PNGs in `themes/isekai-desk/props/`. |
| `python tools/make_branding.py` | Regenerates the icon (png + ico) and the logo. |

Finish a piece of work with: tests pass, a `tools/shot.js` screenshot of every changed screen checked, README/GUIDE updated, `npm run release` (or tell the owner to quit the game first).

## Architecture

- **`src/core/game.js`**: the `Game` class with all rules (DOM-free, tested). Events through `game.on/emit`, `ROSTER_EVENTS` invalidates caches.
- **`src/core/features.js`**: the v9 systems (affinity, hidden bonds, festival, seasons, shop and shards, inbox, next-up, skill-based Depths) installed onto `Game.prototype`. They change existing rules by **wrapping** them (`wrap('power', ...)`). New systems belong in this module style, not inline in game.js.
- **`src/world/world.js`**: simulation (actors, food, comet/Dragon Balls, Rift boss fights, speech bubbles, seasonal particles).
- **`src/render/renderer.js`**: canvas drawing per floor. `sprites.js` holds sprites and skin colourways (`COLOURWAYS`). `worlds.js`, `arenas.js` and `boss-art.js` hold the art.
- **`src/ui/ui.js`**: the menu (`tab_<id>()` methods return DOM via `h()`). **`src/ui/ui-features.js`** adds v9 screens the same way as features.js (Shop tab, inbox, clash, wrappers). `src/ui/style.css` is the whole design system. `src/ui/sfx.js` holds procedural Web Audio presets.
- **Content**: `themes/isekai-desk/theme.json` (species, stages/worlds, decorations with `world`, `hiddenBonds`, `lines`). **Numbers**: `data/balance.json` (every odds/timer/reward lives here; prefer tuning there over code).

## UI rules that bite

- **The panel is patched, not rebuilt** (`patchChildren` in ui.js). Nodes whose markup did not change are kept *with their old click handlers*:
  - Any element bound to one character needs `'data-key': e.id`.
  - Click handlers must read live state at click time (`this.dgParty`, `plan.party`), never an array copied during render.
- **Disabled buttons**: `h('button', { disabled })` becomes `aria-disabled` and `.is-disabled` so tooltips still explain why. Do not check `.disabled`.
- **Colours**:
  - Only tokens: `--act`, `--stamp`/`--stamp-text`, `--ink*`, `--paper*`, `--sheet*`, `--line*`, `--on-fill` for text on light fills.
  - Four themes are generated under `:root[data-palette=...]` (night, sakura, forest, charcoal; default charcoal).
  - Rarity colours are fills with `--on-fill` text, never text on the page.
- **No emoji as icons**: `toast()` maps a leading emoji to an SVG icon. New icons go in `ICONS` (24px, 1.7 stroke).
- **Duplicates**: `pagedGrid` stacks copies of a skin and the copy chooser (`copySheet`) shows each one. Keep using `pagedGrid` + `card()` for character lists.
- Text is at least 11px; one primary or reward action per view; dangerous actions use the two-click "Confirm: …" pattern.

## Gotchas on this machine (Windows, Git Bash)

- Many files have **CRLF** line endings (style.css can be mixed). Exact-string edits fail silently on `\n` vs `\r\n`. Use the Edit tool, or normalise (`s.includes('\r\n')`) in scripts.
- **Bash heredocs break** on some quotes and backslashes. Write multi-line scripts to a file with the Write tool, then run them. Never run a bare `cat > file` without input, because it hangs.
- `node --check` does not accept `.js` ES modules here. Copy to `.mjs` first to syntax-check.
- The game may be running from `../Play` while you work. `npm run release` detects it and stops; do not kill it.

## Balance notes

- The simulator plays 8-hour sessions per day. "Day 1.3" vs "day 2.0" for the first Reincarnation is mostly the overnight boundary, since both are about 16 h of active play. Compare seeds before concluding anything.
- Target: a perfect player reaches level 10 in about 2 days of 8 h sessions; casual players take one to two weeks.

## More docs

- `docs/GUIDE.md`: every system, every tunable, where to change what.
- `docs/GAME_LOGIC.md`: the reverse-engineered PC FISH loop the game started from.
- `.claude/skills/`: step-by-step playbooks (verify, release, balance, content, new feature).
