// Screenshot the real game in a throwaway save, for checking a change visually.
//
//   node tools/shot.js --out shot.png [--open <tab>] [--eval setup.js] [--delay 5000] [--keep-save]
//
// --open    menu tab to open: tank (World), breed, merge, expeditions, dungeon, quests,
//           collection (Book), shop, saves, settings
// --eval    a JS file run in the page ~1.5 s after start; window.__nest = { game, world, ui, renderer }
// --delay   ms before the screenshot (default 5000; give async setup scripts time to finish)
//
// Uses a fresh temporary user-data folder every run, so the player's real save in
// %APPDATA%\Isekai Desk is never read or written. The window is a full-screen transparent
// overlay: the menu panel and the tower sit wherever the layout puts them.

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const out = path.resolve(opt('out', 'shot.png'));
const evalFile = opt('eval', null);
const ROOT = path.dirname(__dirname);
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'isekai-shot-'));

const env = {
  ...process.env,
  ISEKAI_USERDATA: userData,
  ISEKAI_SCREENSHOT: out,
  ISEKAI_SCREENSHOT_DELAY: opt('delay', '5000'),
};
if (opt('open')) env.ISEKAI_OPEN = opt('open');
if (evalFile) env.ISEKAI_EVAL = fs.readFileSync(path.resolve(evalFile), 'utf8');

const electron = require(path.join(ROOT, 'node_modules', 'electron'));
const child = spawn(electron, ['.'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });
const timer = setTimeout(() => { child.kill(); console.error('Timed out.'); }, 90_000);
child.on('exit', () => {
  clearTimeout(timer);
  if (!args.includes('--keep-save')) fs.rmSync(userData, { recursive: true, force: true });
  const errors = log.split('\n').filter((l) => /\[eval\]|Uncaught|Error/i.test(l) && !/GPU|gpu_|DevTools/.test(l));
  if (errors.length) console.error(errors.join('\n'));
  console.log(fs.existsSync(out) ? `Saved ${out}` : 'No screenshot was written.');
});
