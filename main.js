// Electron main process: transparent, always-on-top overlay that covers the
// work area (so the habitat sits right above the taskbar), with click-through
// everywhere except the tank and UI (equivalent of PC FISH's TransparentManager).
// Also: tray icon, global show/hide hotkey, editable user themes folder.

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, globalShortcut, shell, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const APP_NAME = 'Isekai Desk';
const TOGGLE_HOTKEY = 'CommandOrControl+Alt+I';

if (process.env.ISEKAI_USERDATA) app.setPath('userData', process.env.ISEKAI_USERDATA);
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId('com.isekaidesk.game');

// Bundled themes live next to the app (outside the asar when packaged so they stay editable).
const BUNDLED_THEMES = app.isPackaged ? path.join(process.resourcesPath, 'themes') : path.join(__dirname, 'themes');
const BALANCE_FILE = app.isPackaged ? path.join(process.resourcesPath, 'data', 'balance.json') : path.join(__dirname, 'data', 'balance.json');
const ICON_FILE = path.join(__dirname, 'build', 'icon.png');
const userDir = () => app.getPath('userData');
const userThemesDir = () => path.join(userDir(), 'themes');
const exportsDir = () => path.join(userDir(), 'sprite-exports');
const settingsFile = () => path.join(userDir(), 'settings.json');
const slotsDir = () => path.join(userDir(), 'save-slots');
const saveFile = (themeId) => path.join(userDir(), 'saves', `${themeId.replace(/[^\w-]/g, '_')}.json`);

let win = null;
let tray = null;
let currentDisplay = null; // the monitor the game window currently covers
let dragTimer = null;
let pinned = true; // "pin on top": keeps the overlay above other windows

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

// One-time copy of saves from the old "idle-tank" profile folder.
function migrateOldProfile() {
  if (process.env.ISEKAI_USERDATA) return;
  const oldDir = path.join(app.getPath('appData'), 'idle-tank');
  if (fs.existsSync(oldDir) && !fs.existsSync(settingsFile())) {
    for (const item of ['saves', 'settings.json']) {
      const src = path.join(oldDir, item);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(userDir(), item), { recursive: true });
    }
    // Keep old saves (still selectable in Settings) but start on the new default theme.
    const s = readJson(settingsFile(), null);
    if (s) writeJsonAtomic(settingsFile(), { ...s, themeId: 'isekai-desk' });
  }
}

function ensureUserThemesFolder() {
  fs.mkdirSync(userThemesDir(), { recursive: true });
  const readme = path.join(userThemesDir(), 'README.txt');
  if (!fs.existsSync(readme)) {
    fs.writeFileSync(readme, [
      'Put your own themes here, one folder per theme, each with a theme.json.',
      'Easiest start: copy a folder from the game\'s bundled "themes" folder into this folder,',
      'change its "id" inside theme.json and edit it. Set "themeId" in settings.json to that id.',
      'A theme here with the same id as a bundled one overrides it.',
      'Custom pixel art: put PNGs in <your theme>/sprites/ and set "sprite": { "file": "sprites/name.png" }.',
      '',
    ].join('\r\n'));
  }
}

// themeId -> folder (user folder wins over bundled)
function themeFolders() {
  const map = new Map();
  for (const root of [BUNDLED_THEMES, userThemesDir()]) {
    if (!fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root, { withFileTypes: true })) {
      const dir = path.join(root, d.name);
      if (d.isDirectory() && fs.existsSync(path.join(dir, 'theme.json'))) {
        const t = readJson(path.join(dir, 'theme.json'), {});
        map.set(t.id ?? d.name, { dir, name: t.name ?? d.name, user: root !== BUNDLED_THEMES });
      }
    }
  }
  return map;
}

// ---------- multi-monitor ----------
function savedDisplay() {
  const id = readJson(settingsFile(), {}).displayId;
  return screen.getAllDisplays().find((d) => d.id === id) ?? screen.getPrimaryDisplay();
}

function placeOnDisplay(display) {
  currentDisplay = display;
  if (!win) return;
  // Windows rescales a window when it lands on a monitor with a different DPI, so the
  // first setBounds can end up with the old monitor's size: apply it again once it has moved.
  win.setBounds(display.workArea);
  setTimeout(() => {
    if (win && currentDisplay?.id === display.id) win.setBounds(display.workArea);
  }, 30);
  win.webContents.send('display:changed', { id: display.id, bounds: display.workArea });
}

function fitToWorkArea() {
  if (!win) return;
  const fresh = screen.getAllDisplays().find((d) => d.id === currentDisplay?.id) ?? screen.getPrimaryDisplay();
  placeOnDisplay(fresh);
}

// While the player drags the world, follow the cursor across monitors.
function startDragFollow() {
  stopDragFollow();
  dragTimer = setInterval(() => {
    if (!win) return stopDragFollow();
    const p = screen.getCursorScreenPoint();
    const d = screen.getDisplayNearestPoint(p);
    if (d.id !== currentDisplay?.id) placeOnDisplay(d);
    win.webContents.send('drag:cursor', { x: p.x, y: p.y, bounds: currentDisplay.workArea });
  }, 16);
}

function stopDragFollow() {
  if (dragTimer) clearInterval(dragTimer);
  dragTimer = null;
}

function toggleWindow() {
  if (!win) return;
  if (win.isVisible()) win.hide();
  else { win.show(); fitToWorkArea(); }
  updateTrayMenu();
}

// On Windows the 'floating' level does not actually set the topmost flag, but
// 'screen-saver' does. This is what keeps the overlay above other applications.
function setTopmost() {
  if (win) win.setAlwaysOnTop(pinned, 'screen-saver');
}

function applyPinned(on, { persist = false } = {}) {
  pinned = on !== false;
  setTopmost();
  if (persist) {
    const s = readJson(settingsFile(), {});
    writeJsonAtomic(settingsFile(), { ...s, pinned });
  }
  updateTrayMenu();
  win?.webContents.send('ui:pinned', pinned);
}

function updateTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: APP_NAME, enabled: false },
    { type: 'separator' },
    { label: win?.isVisible() ? `Hide  (Ctrl+Alt+I)` : `Show  (Ctrl+Alt+I)`, click: toggleWindow },
    { label: 'Pin on top', type: 'checkbox', checked: pinned, click: (item) => applyPinned(item.checked, { persist: true }) },
    { label: 'Open menu', click: () => { if (!win.isVisible()) toggleWindow(); win.webContents.send('ui:openPanel'); } },
    { label: 'Open my themes folder', click: () => shell.openPath(userThemesDir()) },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}

function createTray() {
  const img = nativeImage.createFromPath(ICON_FILE).resize({ width: 16, height: 16, quality: 'best' });
  tray = new Tray(img);
  tray.setToolTip(APP_NAME);
  tray.on('click', toggleWindow);
  updateTrayMenu();
}

function createWindow() {
  currentDisplay = savedDisplay();
  const { workArea } = currentDisplay;
  win = new BrowserWindow({
    ...workArea,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: false,
    // The pin (always-on-top) state is applied right after creation with the
    // 'screen-saver' level, which is the one Windows honours.
    alwaysOnTop: pinned,
    title: APP_NAME,
    icon: ICON_FILE,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(pinned, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.once('ready-to-show', () => placeOnDisplay(currentDisplay));
  win.webContents.once('did-finish-load', () => placeOnDisplay(currentDisplay));
  win.loadFile('index.html', { query: { open: process.env.ISEKAI_OPEN ?? '' } });
  if (process.env.ISEKAI_DEVTOOLS) win.webContents.openDevTools({ mode: 'detach' });
  win.webContents.on('console-message', (_e, level, message, line, source) => {
    if (level >= 2) console.log(`[renderer] ${message} (${path.basename(source)}:${line})`);
  });
  // Dev aids (see README): run a script in the page / take a screenshot and quit.
  if (process.env.ISEKAI_EVAL) {
    win.webContents.once('did-finish-load', () =>
      setTimeout(() => win.webContents.executeJavaScript(process.env.ISEKAI_EVAL).catch((e) => console.log('[eval]', e)), 1500));
  }
  if (process.env.ISEKAI_SCREENSHOT) {
    setTimeout(async () => {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(process.env.ISEKAI_SCREENSHOT, img.toPNG());
      app.quit();
    }, Number(process.env.ISEKAI_SCREENSHOT_DELAY ?? 5000));
  }
  win.on('show', () => { setTopmost(); updateTrayMenu(); });
  win.on('hide', updateTrayMenu);
  win.on('closed', () => { win = null; });
}

// ---------- IPC ----------
ipcMain.handle('themes:list', () =>
  [...themeFolders()].map(([id, t]) => ({ id, name: t.user ? `${t.name} (custom)` : t.name })));

ipcMain.handle('theme:load', (_e, id) => {
  const folders = themeFolders();
  const entry = folders.get(id) ?? folders.values().next().value;
  return {
    theme: readJson(path.join(entry.dir, 'theme.json')),
    balance: readJson(BALANCE_FILE),
    baseUrl: pathToFileURL(entry.dir + path.sep).href,
  };
});

ipcMain.handle('save:read', (_e, themeId) => readJson(saveFile(themeId)));
ipcMain.handle('save:write', (_e, themeId, data) => writeJsonAtomic(saveFile(themeId), data));
ipcMain.handle('save:delete', (_e, themeId) => fs.rmSync(saveFile(themeId), { force: true }));
// ---------- save files: 6 slots (1-6) plus the developer file ('dev') ----------
const SLOT_COUNT = 6;
const slotPath = (slot) => path.join(slotsDir(), slot === 'dev' ? 'developer.json' : `slot-${Number(slot)}.json`);
const validSlot = (slot) => slot === 'dev' || (Number.isInteger(slot) && slot >= 1 && slot <= SLOT_COUNT);
// Summary shown on a slot card (the save itself stays on disk until it is loaded).
function slotSummary(slot) {
  const s = readJson(slotPath(slot));
  if (!s?.data) return null;
  const ents = s.data.entities ?? [];
  const top = [...ents].sort((a, b) => (b.level - a.level) || (b.grade - a.grade))[0];
  const characters = ents.filter((e) => (e.level ?? 0) > 0).length;
  return { slot, savedAt: s.savedAt, level: s.data.tankLevel, characters, createdAt: s.data.createdAt, topVariant: top?.variantId ?? null };
}
ipcMain.handle('slots:list', () => {
  // remove the named slot files from the previous save system
  try { for (const f of fs.readdirSync(slotsDir())) if (!/^(slot-\d+|developer)\.json$/.test(f)) fs.rmSync(path.join(slotsDir(), f), { force: true }); } catch { /* no folder yet */ }
  return { slots: Array.from({ length: SLOT_COUNT }, (_, i) => slotSummary(i + 1)), dev: slotSummary('dev') };
});
ipcMain.handle('slots:write', (_e, slot, data) => { if (validSlot(slot)) writeJsonAtomic(slotPath(slot), { savedAt: Date.now(), data }); });
ipcMain.handle('slots:read', (_e, slot) => (validSlot(slot) ? readJson(slotPath(slot))?.data ?? null : null));
ipcMain.handle('slots:delete', (_e, slot) => { if (validSlot(slot)) fs.rmSync(slotPath(slot), { force: true }); });
ipcMain.handle('settings:read', () => readJson(settingsFile(), {}));
ipcMain.handle('settings:write', (_e, data) => writeJsonAtomic(settingsFile(), data));

// Writes the generated sprites as PNGs so they can be edited in any pixel-art tool.
ipcMain.handle('sprites:export', (_e, themeId, files) => {
  const dir = path.join(exportsDir(), themeId.replace(/[^\w-]/g, '_'), 'sprites');
  fs.mkdirSync(dir, { recursive: true });
  for (const { name, dataUrl } of files) {
    fs.writeFileSync(path.join(dir, `${name.replace(/[^\w-]/g, '_')}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
  shell.openPath(dir);
  return dir;
});
ipcMain.handle('app:openThemesFolder', () => shell.openPath(userThemesDir()));

ipcMain.on('drag:start', startDragFollow);
ipcMain.on('drag:end', stopDragFollow);
ipcMain.handle('display:current', () => ({ id: currentDisplay?.id, bounds: currentDisplay?.workArea }));
ipcMain.on('win:clickthrough', (_e, ignore) => win?.setIgnoreMouseEvents(ignore, { forward: true }));
ipcMain.on('win:pinned', (_e, on) => applyPinned(on));
ipcMain.on('app:quit', () => app.quit());

// ---------- app lifecycle ----------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { win?.show(); updateTrayMenu(); });
  app.whenReady().then(() => {
    migrateOldProfile();
    ensureUserThemesFolder();
    // Launch at startup stays off on purpose.
    app.setLoginItemSettings({ openAtLogin: false });
    pinned = readJson(settingsFile(), {}).pinned !== false;
    createWindow();
    createTray();
    // Re-assert the topmost flag in case another app or the shell clears it.
    setInterval(() => { if (pinned && win?.isVisible()) setTopmost(); }, 4000);
    globalShortcut.register(TOGGLE_HOTKEY, toggleWindow);
    screen.on('display-metrics-changed', fitToWorkArea);
    screen.on('display-added', fitToWorkArea);
    screen.on('display-removed', fitToWorkArea);
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());
}
