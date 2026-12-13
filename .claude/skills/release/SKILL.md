---
name: release
description: Ship the current source to the owner's playable folders (../Play and ../Install). Use at the end of every task that changes the game, or when the owner asks to update, rebuild or get the new version.
---

# Release

1. `npm test`. Everything must pass. Fix failures; never skip.
2. If art changed: `python tools/make_props.py` (props) or `python tools/make_branding.py` (icon and logo).
3. `npm run release`
   - It refuses with "Isekai Desk.exe is running" when the game is open. **Do not kill the game**: the owner may lose progress since the last autosave. Ask them to quit it from its tray icon, then run it again.
   - It wipes and rebuilds `../Play/game` and `../Install/files`, then recreates the `Isekai Desk.lnk` shortcut with the game icon.
4. Tell the owner:
   - The Play folder is ready (double-click "Isekai Desk").
   - If they use the installed copy, run `Install/Install Isekai Desk.vbs` again to update it and its shortcuts.
   - Saves are untouched (`%APPDATA%\Isekai Desk`).

Why no setup.exe: Smart App Control blocks freshly built unsigned executables. The release copies Electron's stock signed `electron.exe` byte for byte (renamed) and puts the game in `resources/app`. Never patch the exe (icon, version info), or Windows will refuse to start it.
