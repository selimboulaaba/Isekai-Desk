---
name: add-content
description: Add or change game content (characters, skins, worlds, props, hidden bonds, character lines, quests, achievements). Use when the owner asks for a new character, prop, world, bond, line or anything that is data rather than a new mechanic.
---

# Add content

Content is data. Prefer editing JSON over code.

| What | Where | Notes |
|---|---|---|
| Character | `themes/isekai-desk/theme.json` → `species[]` | `id` (C0xx), `name`, `anime` ("Full name · Series": the part after `·` is the **series**, used by crew bonds and Home Turf), `rarity` 1–5 (C–SS), `large`, `sprite.file` (64×64 PNG in `sprites/`, facing right; alpha 254 marks skin, which keeps its colour on reskins). Every rank needs at least one character. |
| Its lines + signature move | `theme.json` → `lines.<id>` | `{ lines: [3 short catchphrases], skill: 'Move Name' }`. Lines show in speech bubbles from affinity tier 1; the move fires in boss fights at max affinity. |
| Skins | automatic | 15 per character (5/4/3/2/1 per star tier), recoloured from `COLOURWAYS` in `src/render/sprites.js`. Change the colourway list, not single skins. |
| World / floor | `theme.json` → `stages[]` | `id`, `minLevel`, `name`, `anime` (+ optional `series` when it differs from the characters' series), `environment.backdrop` = a painter in `src/render/worlds.js`, a `rookie` look, and a boss in `src/world/bosses.js` + `src/render/arenas.js`. |
| Prop | `tools/make_props.py` (a function + an entry in `PROPS`), then `theme.json` → `decorations[]` with `world: <stage id>` | Every world has **exactly 3** props; a test checks it. Run `python tools/make_props.py --sheet x.png` and look at the sheet. Canvas wider than 32 px, bottom row = ground, light from the upper left, `g.outline()`. Lettering props need `noFlip: true`. `world: 'festival'` = the festival shop prize. |
| Hidden bond | `theme.json` → `hiddenBonds[]` | `{ id, name, members: [species ids], effect: 'power' or 'exp', bonus, hint }`. Members must exist; hints should be guessable riddles. |
| Quest | `data/balance.json` → `quests.pool` | `type` must be something the code reports via `questProgress(type, n)`. |
| Achievement | `balance.json` → `achievements` + a name in `achievementName` (ui.js / ui-features.js) | Fires from `bumpAchievement` or `setAchievement(type, value)`. |

After editing:

1. `npm test` (the catalog test checks 15 skins per character and that every rank has someone).
2. Look at it in the game with the `verify-in-game` skill.
3. Add a row or line in `docs/GUIDE.md` if it is a new kind of thing.
4. Run the `release` skill.
