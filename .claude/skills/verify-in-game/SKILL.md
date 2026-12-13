---
name: verify-in-game
description: Check a change in the real running game with a throwaway save. Use after any UI, renderer, world or sound change, or whenever the owner reports something looks or behaves wrong, before saying it works.
---

# Verify in the real game

Tests cover rules only. Everything the player sees must be checked in the actual Electron app.

## 1. Write a setup script (optional)

Put it in the session scratchpad (not the repo). It runs inside the page about 1.5 s after start, with `window.__nest = { game, world, ui, renderer }`:

```js
(() => {
  const { game, ui, world, renderer } = window.__nest;
  game.data.tankLevel = 5; game.data.tankExp = game.levelStartExp(5);
  const add = (s, g = 1) => game.addEntity({ speciesId: s, grade: g, variantId: `${s}_${g}_0` }, { autoPlace: false, silent: true }).entity;
  const luffy = add('C025', 3);
  game.place(luffy.id, 0);
  world.resize(); world.syncActors(); renderer.scrollToFloor(0);
  ui.openTab('tank');
  // async steps: (async () => { await new Promise(r => setTimeout(r, 800)); ... })();
  // to read results, draw them on screen:
  // const tag = document.createElement('div'); tag.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;background:#000;color:#0f0;font:15px monospace;padding:8px;white-space:pre'; tag.textContent = '...'; document.body.append(tag);
})();
```

Useful ids: species `C001`–`C038`, `C900`. Tabs: `tank` (World), `breed`, `merge`, `expeditions`, `dungeon`, `quests`, `collection` (Book), `shop`, `saves`, `settings`. Palettes: `document.documentElement.dataset.palette = 'charcoal' | 'forest' | 'sakura' | 'night'`.

## 2. Take the screenshot

```bash
node tools/shot.js --out <scratch>/shot.png --open tank --eval <scratch>/setup.js --delay 5000
```

It always uses a fresh temporary save; the owner's real save is never touched. On a 1920×1020 screen, the menu panel is about `(455,258)–(1258,1012)` and the tower sits on the right. Crop with Pillow to look closely:

```bash
python -c "from PIL import Image; Image.open('shot.png').crop((455,258,1258,1012)).save('panel.png')"
```

Then open the PNG with the Read tool and actually look at it.

## 3. What to check

- The changed screen in its normal state, plus the interesting states: empty, full, disabled, error, the first-time case and duplicates of one skin.
- Text never clipped, overlapping or under 11px. Nothing runs off the panel or off the screen.
- In a long list, click a card *after* waiting through a few live re-renders (the dungeon tab refreshes every 0.5 s). Stale click handlers only show up that way.
- For interactions, simulate them in the setup script (`el.click()`, the game methods) and print the outcome on screen as above. Do not assume.
- If it involves sound, wrap `ui.sfx.play` to record what played and catch errors.

Report what you saw, with the screenshot, before saying it works.
