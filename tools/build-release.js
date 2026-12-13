// Builds the two ready-to-use folders next to this project:
//   ../Play/      double-click "Isekai Desk" (a shortcut with the game's icon), no install
//   ../Install/   double-click "Install Isekai Desk" once: Desktop + Start menu shortcuts
//
// Why not electron-builder: Smart App Control on this PC blocks any freshly
// built, unsigned exe. electron-builder patches electron.exe (icon, version
// info), which gives it a new unknown hash, so Windows refuses to start it.
// Here the stock electron.exe from node_modules is copied byte for byte (only
// renamed, which keeps its known reputation) and the game goes into
// resources/app, which Electron loads on its own. The exe therefore keeps
// Electron's icon; every shortcut, window, taskbar button and tray icon uses
// the game's icon (build/icon.ico / icon.png) instead.
//
// Usage: npm run release

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.dirname(__dirname);
const OUT = path.dirname(ROOT);
const PLAY_DIR = path.join(OUT, 'Play');
const INSTALL_DIR = path.join(OUT, 'Install');
const ELECTRON_DIST = path.join(ROOT, 'node_modules', 'electron', 'dist');
const EXE_NAME = 'Isekai Desk.exe';
const VERSION = require(path.join(ROOT, 'package.json')).version;

// game files that go into resources/app
const APP_FILES = ['main.js', 'preload.js', 'index.html', 'package.json', 'src', 'build/icon.png', 'build/icon.ico'];
// files kept outside the app so they stay editable (main.js reads them from resources/)
const RESOURCE_DIRS = ['themes', 'data'];

function copy(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}

function buildGame(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  copy(ELECTRON_DIST, dir);
  fs.renameSync(path.join(dir, 'electron.exe'), path.join(dir, EXE_NAME));
  fs.rmSync(path.join(dir, 'resources', 'default_app.asar'), { force: true });
  for (const f of APP_FILES) copy(path.join(ROOT, f), path.join(dir, 'resources', 'app', f));
  for (const d of RESOURCE_DIRS) copy(path.join(ROOT, d), path.join(dir, 'resources', d));
}

// A Windows shortcut to game\Isekai Desk.exe with the game's icon. Shortcuts hold absolute
// paths (a relative "explorer.exe game\..." target does not resolve from the shortcut's
// folder, tested), so game\Repair shortcut.vbs re-points it after the folder moves.
function makeShortcut(lnkPath, exePath, iconPath) {
  const vbs = path.join(os.tmpdir(), `isekai-shortcut-${process.pid}.vbs`);
  fs.writeFileSync(vbs, [
    'Set sh = CreateObject("WScript.Shell")',
    'Set lnk = sh.CreateShortcut(WScript.Arguments(0))',
    'lnk.TargetPath = WScript.Arguments(1)',
    'lnk.WorkingDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.Arguments(1))',
    'lnk.IconLocation = WScript.Arguments(2) & ",0"',
    'lnk.Description = "Play Isekai Desk"',
    'lnk.Save',
  ].join('\r\n'));
  try { execFileSync('cscript', ['//nologo', vbs, lnkPath, exePath, iconPath]); } finally { fs.rmSync(vbs, { force: true }); }
}

function readMe(dir, lines) {
  fs.writeFileSync(path.join(dir, 'Read me.txt'), lines.join('\r\n') + '\r\n');
}

if (!fs.existsSync(path.join(ELECTRON_DIST, 'electron.exe'))) {
  console.error('node_modules/electron is missing. Run "npm install" first.');
  process.exit(1);
}

// A running copy locks its files: stop before deleting anything rather than leave a half-built folder.
try {
  const running = execFileSync('tasklist', ['/FI', `IMAGENAME eq ${EXE_NAME}`, '/NH'], { encoding: 'utf8' });
  if (running.includes(EXE_NAME)) {
    console.error(`${EXE_NAME} is running. Quit it from its tray icon, then run "npm run release" again.`);
    process.exit(1);
  }
} catch { /* tasklist unavailable: carry on */ }

// ---------- Play (portable) ----------
console.log('Building', PLAY_DIR);
fs.rmSync(PLAY_DIR, { recursive: true, force: true });
buildGame(path.join(PLAY_DIR, 'game'));
fs.copyFileSync(path.join(__dirname, 'installer', 'Repair shortcut.vbs'), path.join(PLAY_DIR, 'game', 'Repair shortcut.vbs'));
makeShortcut(path.join(PLAY_DIR, 'Isekai Desk.lnk'), path.join(PLAY_DIR, 'game', EXE_NAME), path.join(PLAY_DIR, 'game', 'resources', 'app', 'build', 'icon.ico'));
readMe(PLAY_DIR, [
  `ISEKAI DESK ${VERSION} - portable`,
  '',
  'Double-click "Isekai Desk" to play. Nothing is installed.',
  'You can copy this whole folder anywhere (a USB stick, another PC).',
  'After moving or copying the folder, run game\\Repair shortcut.vbs once so the shortcut points at the new place.',
  '',
  'Saves and settings: %APPDATA%\\Isekai Desk (shared with the installed copy).',
  'Show or hide the game: Ctrl+Alt+I, or the tray icon. Quit from the tray icon.',
]);

// ---------- Install ----------
console.log('Building', INSTALL_DIR);
fs.rmSync(INSTALL_DIR, { recursive: true, force: true });
buildGame(path.join(INSTALL_DIR, 'files'));
fs.copyFileSync(path.join(__dirname, 'installer', 'Install Isekai Desk.vbs'), path.join(INSTALL_DIR, 'Install Isekai Desk.vbs'));
fs.copyFileSync(path.join(__dirname, 'installer', 'Uninstall Isekai Desk.vbs'), path.join(INSTALL_DIR, 'files', 'Uninstall Isekai Desk.vbs'));
readMe(INSTALL_DIR, [
  `ISEKAI DESK ${VERSION} - installer`,
  '',
  'Double-click "Install Isekai Desk". It copies the game to',
  '%LOCALAPPDATA%\\Programs\\Isekai Desk and adds Desktop and Start menu shortcuts',
  'and an entry in Settings > Apps (uninstall it from there or from the Start menu).',
  'Run it again any time to update an installed copy.',
  '',
  'Saves and settings: %APPDATA%\\Isekai Desk (shared with the portable copy).',
]);

console.log('Done.');
