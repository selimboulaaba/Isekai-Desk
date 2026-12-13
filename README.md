<p align="center">
  <img src="docs/logo.png" alt="Isekai Desk" width="380">
</p>

<p align="center">
  <b>A cozy desktop idle game. Anime heroes got isekai'd onto your taskbar.</b><br>
  A tower of tiny anime worlds lives on your desktop while you work: recruit, fuse, explore and dive into dungeons.
</p>

<p align="center">
  <img alt="Electron 33" src="https://img.shields.io/badge/Electron-33-47848f">
  <img alt="Windows" src="https://img.shields.io/badge/platform-Windows-0078d4">
  <img alt="Tests" src="https://img.shields.io/badge/tests-63%20passing-3fb950">
  <img alt="Vanilla JS" src="https://img.shields.io/badge/no%20framework-vanilla%20JS-f7df1e">
</p>

<p align="center">
  <img src="docs/screenshots/world.png" alt="The menu next to the tower of worlds" width="860">
</p>

## What it is

Isekai Desk sits in a transparent, click-through window on your desktop. It shows a tower of floors, one per anime world: the Thousand Sunny, the Hidden Leaf, Kame House, Pallet Town, U.A. High and others. Pixel characters from 38 series walk around on it, eat onigiri, fight Rift bosses and grow while you work. It is inspired by PC FISH, whose rules were reverse-engineered for this ([docs/GAME_LOGIC.md](docs/GAME_LOGIC.md)), and it grew a lot further from there.

<table>
  <tr>
    <td><img src="docs/screenshots/tower.png" alt="Floors with their props, seasons and characters" width="360"></td>
    <td><img src="docs/screenshots/depths.png" alt="Rift Depths: three doors with traits and HP ranges" width="420"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/hidden-bonds.png" alt="Hidden bonds in the Book" width="420"></td>
    <td><img src="docs/screenshots/clash.png" alt="The timing clash" width="420"></td>
  </tr>
</table>

## Features

| | |
|---|---|
| **Collect** | 39 characters (C to SS rank), 15 outfit skins each in curated colourways. Recruit two characters to get a new one, or fuse ten into a rarer one, with pity, a daily spotlight and summon tickets. |
| **Build your floors** | One world per level, three props each. Home Turf, crew bonds and 14 **hidden bonds** (Team 7, the Straw Hat Crew…) reward placing the right characters together. **Auto-arrange** finds the strongest line-up. |
| **Grow closer** | **Affinity** lets characters talk in speech bubbles, and at max they unleash signature moves (Rasengan, Kamehameha…) in boss fights. |
| **Fight** | **Rift bosses** with weak points, break gauges, telegraphed attacks and a team ultimate. **Rift Depths** is a push-your-luck dungeon with a timing mini-game, enemy traits and guard charges. |
| **Idle** | Expeditions and offline training keep progress going while the game is closed. Daily quests, a 7-day gift and **Reincarnation** add long-term goals. |
| **A living desktop** | A weekly **festival**, real **seasons and day/night** (snow, sakura, fireflies), Dragon Balls that summon Shenron, and golden onigiri. |
| **A real game UI** | Four dark colour themes. Duplicates stack, and a copy chooser lets you pick exact copies. The game also has an inbox, "Next up" hints, keyboard shortcuts and full keyboard navigation. |

## Run it

Requires Windows and [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm start            # play the development copy (or double-click "Play (dev).vbs")
npm test             # game rules: 63 tests, no browser needed
npm run release      # builds ../Play (portable) and ../Install (installer)
```

`npm run release` produces two ready-to-use folders next to this one: **Play** (double-click the *Isekai Desk* shortcut) and **Install** (installs to `%LOCALAPPDATA%\Programs` with Desktop and Start menu shortcuts). It copies Electron's stock signed executable unchanged, so Windows Smart App Control lets it run. Saves live in `%APPDATA%\Isekai Desk`.

**Controls:** drag the world to move it, including onto another monitor. Click to startle characters, double-click to drop food, right-click or use the HUD to open the menu. Keys `1`–`0` switch tabs, `Esc` closes the menu, and `Ctrl+Alt+I` shows or hides the game.

## Under the hood

```
main.js, preload.js   Electron shell: transparent overlay, click-through, tray, multi-monitor, saves
src/core/             Game rules, no DOM (game.js + features.js), fully unit-tested
src/world/            Simulation: walking AI, food, Rift bosses, speech, seasons
src/render/           Canvas renderer, pixel-art sprite bank, worlds, boss art
src/ui/               Menu (ui.js + ui-features.js), design system (style.css), procedural sound (sfx.js)
data/balance.json     Every number: odds, timers, rewards, dungeon, festival, shop
themes/isekai-desk/   Content: characters, worlds, props, hidden bonds, character lines, sprites
tools/                Asset generators (props, logo, bosses), release builder, balance simulator
tests/                node:test suites for the rules
docs/                 GUIDE.md (every system and where to tune it), GAME_LOGIC.md
```

- **No framework.** The UI is plain DOM with a small keyed patcher, so live updates never reset hover states or reuse a stale card.
- **The rules are pure and tested.** Run `npm run simulate` to play days of the real rules with a bot and check progression after changing `balance.json`.
- **Art is code.** Props, the logo and boss sprites are generated pixel art (`python tools/make_props.py`, `python tools/make_branding.py`). Sound is procedural Web Audio, with no audio files.
- **The design system is in one file.** Colour tokens (four themes generated in OKLCH, every text pair measured for contrast) live at the top of `src/ui/style.css`.

The full reference for every system, every tunable number and where to change things is in **[docs/GUIDE.md](docs/GUIDE.md)**.

## Disclaimer

This is a personal, non-commercial fan project. The characters, names and worlds belong to their respective creators and publishers (Eiichiro Oda / Shueisha, Masashi Kishimoto / Shueisha, Akira Toriyama / Shueisha, Nintendo / Game Freak, Studio Ghibli, Kohei Horikoshi, Koyoharu Gotouge, Hajime Isayama, khara, and others). It is not affiliated with or endorsed by any of them, and it is not for sale or distribution. The bundled fonts are under the SIL Open Font License (`src/assets/fonts/OFL.txt`).
