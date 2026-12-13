---
name: new-feature
description: Design and build a new game mechanic or system end to end (rules, numbers, UI, art, sound, tests, docs). Use when the owner asks for a new feature, mode or system, or for ideas to add.
---

# New feature

The owner likes to hear options first, then wants the whole thing finished: working, tested, seen in the game and documented.

## 1. Design (briefly, in chat)

- Say which existing system it plugs into: power (`powerMult`), exp (`gainExp` / `scaledExp`), placement (floors, bonds), the idle loop (offline training, expeditions), bosses, the Depths, the shop or the festival. Features that reuse existing systems feel native.
- Add decisions, not just numbers going up. The owner explicitly dislikes pure luck: give the player information before a choice, and skill or planning that changes outcomes.
- If something is genuinely ambiguous, ask one short question with options; otherwise pick and say what you picked.

## 2. Rules (`src/core/`)

- New system → new methods in the `features.js` style: installed onto `Game.prototype`, changing existing rules only via `wrap('name', ...)`, so every rule change sits in one place.
- Save data: add fields in the `ensureFields` wrapper with neutral defaults (old saves must load).
- Every number goes in `data/balance.json` under the feature's own key, with a `_comment`.
- Hook into the shared signals where it makes sense:
  - `this.note(icon, text)` for the inbox
  - `nextUp()` for the World tab hints
  - `questProgress(type)` and `bumpAchievement(type)`
  - `emit('<event>')` for the UI

## 3. Tests (`tests/*.test.mjs`)

Use `node:test` with a fake clock (see `makeGame` in `tests/v9.test.mjs`). Cover the happy path, the blocked cases (each `GameError` code) and save/load. `npm test` must stay green.

## 4. UI (`src/ui/`)

- New screens or wrappers go in the `ui-features.js` style. A new tab means a `tab_<id>()` method, an entry in the rail `tabs` list in `renderPanel` and in `railTabs()` (for the keyboard shortcut).
- New error codes go in the `ERRORS` map (plain-language: what happened and what to do).
- Follow CLAUDE.md "UI rules that bite": `data-key` on character elements, read live state in handlers, tokens only, SVG icons, no emoji.
- CSS goes in a new commented section at the end of `style.css`, using tokens so all four palettes work.
- Sound: a preset in `src/ui/sfx.js` (`x.tone`, `x.bell`, `x.sparkle`, `x.whoosh`), and a `RAPID` entry if it can fire often.

## 5. Finish

1. Run the `balance-check` skill if it touches exp, power or rewards.
2. Run the `verify-in-game` skill on every screen it adds or changes.
3. Add a row in `docs/GUIDE.md` (the systems tables) and update `README.md` features if it is player-visible.
4. Run the `release` skill.
5. Tell the owner what was built and how to use it, in plain words, plus anything left open.
