// Renderer bootstrap: loads settings + theme, wires Game, World, Renderer, UI,
// input (click-through, tank drag, click-scare, decor arrange) and autosave.

import { buildCatalog, mergeBalance } from './core/catalog.js';
import { Game } from './core/game.js';
import { buildDeveloperSave, developerSaveIsComplete } from './core/devsave.js';
import { World } from './world/world.js';
import { SpriteBank } from './render/sprites.js';
import { Renderer } from './render/renderer.js';
import { UI, applyPalette } from './ui/ui.js';
import { Sfx } from './ui/sfx.js';
import { preloadBossArt } from './render/boss-art.js';
import { BOSSES, RIFT_DEMON } from './world/bosses.js';

const host = window.host;
const SAVE_INTERVAL_SEC = 60; // CF_SAVE_REQUEST_INTERVAL
const FPS = 60; // fixed: the game always runs at 60 fps

const DEFAULT_SETTINGS = {
  themeId: 'isekai-desk',
  // CSS pixels per art pixel. 1 means every art pixel lands on a real screen
  // pixel, so sprites are drawn 1:1 (no down/upsampling at the default zoom).
  scale: 'auto',
  artScale: 2,
  tank: { cx: 0.5, offsetY: 0, dock: 'right' }, // dock: the screen side the tower sits flush against
  flip: false,
  hideBasic: false,
  volume: 0.4,
  pinned: true,
};

async function main() {
  const settings = { ...DEFAULT_SETTINGS, ...(await host.readSettings()) };
  // Art-pipeline v2: sprites are authored at their final on-screen resolution
  // (1 art pixel = 1 CSS pixel at the default zoom). Old settings stored a zoom
  // of 2 for the same look, so shift the saved zoom down by one.
  if (settings.artScale !== 2) {
    settings.scale = Math.max(1, Math.min(4, (settings.scale ?? 2) - 1));
    settings.artScale = 2;
  }
  // Size v3: 'auto' fits the world to the screen; the old whole-number steps were too coarse.
  const migrateScale = settings.scaleV3 !== true;
  if (migrateScale) { settings.scale = 'auto'; settings.scaleV3 = true; }
  settings.tank = { ...DEFAULT_SETTINGS.tank, ...settings.tank };
  applyPalette(settings.palette); // colour theme before the first frame
  delete settings.arrangeDecor; // props are always draggable now, like characters

  const themes = await host.listThemes();
  if (!themes.some((t) => t.id === settings.themeId)) settings.themeId = themes[0].id;
  const { theme, balance: baseBalance, baseUrl } = await host.loadTheme(settings.themeId);
  const balance = mergeBalance(baseBalance, theme.balance);
  const catalog = buildCatalog(theme, balance);

  // Keep a ready-made developer file. Rebuild it whenever it is missing or
  // incomplete (old files could lack skins, props, worlds or achievements),
  // and always start from the fresh copy when it is the active file.
  let devData = await host.readSlot('dev');
  if (!devData || !developerSaveIsComplete(catalog, balance, devData)) {
    devData = buildDeveloperSave(catalog, balance);
    await host.writeSlot('dev', devData);
  }

  const game = new Game(catalog, balance);
  const saved = settings.activeSlot === 'dev' ? devData : await host.readSave(theme.id);
  saved ? game.load(saved) : game.newGame();

  const sprites = new SpriteBank(catalog, baseUrl);
  await Promise.all([sprites.preload(), preloadBossArt(baseUrl, [...Object.values(BOSSES), RIFT_DEMON])]);
  const world = new World(game);
  world.realTime = settings.realTime !== false; // seasons + day/night follow the real clock
  delete settings.stageOverride; // v1 'Scenery' setting: every world is its own floor now
  world.resize();
  const canvas = document.getElementById('stage');
  const renderer = new Renderer(canvas, world, sprites, settings);
  const sfx = new Sfx(settings);

  const persistSettings = () => {
    // alwaysOnTop/maxFps are fixed now, so drop any old values from the file.
    const { arrangeDecor, alwaysOnTop, maxFps, ...rest } = settings; // drop retired keys
    return host.writeSettings(rest);
  };
  if (migrateScale) persistSettings();
  let dirty = false;
  let switching = false; // set while a save slot is being loaded: stops autosave from overwriting it
  const save = () => { if (switching) return Promise.resolve(); dirty = false; return host.writeSave(theme.id, game.serialize()); };

  // Save files: 6 slots + a developer file. settings.activeSlot = the file being played (null = unsaved game).
  const saveSlots = {
    list: () => host.listSlots(),
    active: () => settings.activeSlot ?? null,
    async saveTo(slot) {
      await save();
      await host.writeSlot(slot, game.serialize());
      settings.activeSlot = slot;
      await persistSettings();
    },
    remove: async (slot) => {
      await host.deleteSlot(slot);
      if (settings.activeSlot === slot) { settings.activeSlot = null; await persistSettings(); }
    },
    rebuildDeveloper: () => host.writeSlot('dev', buildDeveloperSave(catalog, balance)),
    // Replace the running game with another save (null = brand-new game) and restart.
    async switchTo(data, slot = null) {
      switching = true;
      settings.activeSlot = slot;
      await persistSettings();
      if (data) await host.writeSave(theme.id, { ...data, lastSeen: Date.now() });
      else await host.deleteSave(theme.id);
      location.reload();
    },
    async load(slot) {
      const data = await host.readSlot(slot);
      if (data) await saveSlots.switchTo(data, slot);
    },
  };
  const ui = new UI({ root: document.getElementById('ui'), game, world, renderer, sprites, sfx, settings, themes, host, persistSettings, save, saveSlots });

  // World <-> game events
  game.on('change', ({ type }) => {
    dirty = true;
    if (['placement', 'entitiesRemoved', 'entityAdded', 'bred', 'merged', 'crafted', 'load', 'levelUp', 'growth', 'ticket', 'reincarnate', 'expedition'].includes(type)) {
      world.syncActors();
    }
    if (type === 'levelUp') { world.resize(); renderer.scrollToFloor(game.floorCount() - 1); }
    if (type === 'reincarnate') { world.resize(); renderer.scrollToFloor(0); }
    if (['bred', 'merged', 'crafted', 'levelUp', 'ticket', 'reincarnate', 'bossDefeated', 'shenron', 'questClaimed', 'questBonus', 'released', 'expedition'].includes(type)) save();
  });
  world.onEat = () => sfx.play('eat');
  world.onGolden = () => sfx.play('golden');
  world.onComet = () => {
    sfx.play('dbAppear');
    ui.toast(`✨ A ${catalog.term('event')} appeared! Click it!`);
    // a quiet radar ping while it is still flying (at most three), so it is hard to miss
    const comet = world.comet;
    let pings = 0;
    const timer = setInterval(() => {
      if (world.comet !== comet || ++pings > 3) { clearInterval(timer); return; }
      sfx.play('dbPing');
    }, 2500);
  };
  // Rift raids: the intro card is drawn in the world; sound and music follow the fight.
  world.onBoss = (b) => {
    renderer.scrollToFloor(b.floor);
    sfx.play('bossIntro');
    sfx.music?.('boss', { key: b.def.music ?? 0, intensity: 0 });
  };
  const BOSS_SFX = {
    phase: 'bossPhase', telegraph: 'telegraph', interrupt: 'interrupt', attack: 'bossAttack', stagger: 'stagger',
    ultReady: 'ultReady', ultimate: 'ultimate', signature: 'crit', kill: 'bossKill', barrier: 'shieldHit', dive: 'minionPop', surface: 'bossAttack', impact: 'hit',
  };
  world.onBossEvent = (type) => {
    if (BOSS_SFX[type]) sfx.play(BOSS_SFX[type]);
    if (type === 'phase') sfx.music?.('boss', { key: world.boss?.def.music ?? 0, intensity: 1 });
  };
  world.onBossDefeated = (b, r) => {
    sfx.music?.(null);
    setTimeout(() => sfx.play('bossWin'), 700);
    world.floater(b.floor, b.x, b.y - 0.12, `${r.grade} RANK`, { S: '#ffe14a', A: '#ff9ad8', B: '#9fe6ff', C: '#ffffff' }[r.grade], true);
    const loot = [`+${r.exp.toLocaleString('en-US')} exp`, r.hearts ? `+${r.hearts} ♥` : null, r.tickets ? `+${r.tickets} summon ticket${r.tickets > 1 ? 's' : ''}` : null, r.firstClear ? 'first clear!' : null].filter(Boolean).join(' · ');
    ui.toast({ title: `🏆 ${r.grade}-rank · ${b.elite ? 'Elite ' : ''}${b.name} defeated in ${b.t.toFixed(1)}s!`, sub: loot, color: b.def.color }, 'boss');
  };
  world.onBossEscaped = (b) => {
    sfx.music?.(null);
    sfx.play('bossLose');
    ui.toast({ title: `💨 ${b.name} escaped…`, sub: `${Math.round((1 - b.hp / b.maxHp) * 100)}% damage dealt. Hit the glowing weak point, interrupt its specials and use the ULT.` });
  };
  host.onOpenPanel(() => ui.togglePanel(true));
  window.__nest = { game, world, ui, renderer }; // handle for dev scripts (ISEKAI_EVAL)

  // ---------- input ----------
  let ignoring = true;
  let drag = null;
  const setIgnore = (v) => {
    if (v !== ignoring) { ignoring = v; host.setClickThrough(v); }
  };
  const inTank = (x, y) => {
    const r = renderer.tankRect();
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  };
  const overInteractive = (x, y) => {
    if (drag) return true;
    const el = document.elementFromPoint(x, y);
    if (el && el.closest('[data-hit]')) return true;
    return inTank(x, y);
  };

  window.addEventListener('mousemove', (ev) => {
    setIgnore(!overInteractive(ev.clientX, ev.clientY));
    ui.setTankHover(inTank(ev.clientX, ev.clientY) || !!ev.target.closest?.('.hud'));
    canvas.style.cursor = worldCursor(ev.clientX, ev.clientY);
    // World drag: follow the window's own mouse events (one per frame, no IPC lag).
    if (drag && !drag.decorId) {
      drag.lastLocal = performance.now();
      moveWorldTo(ev.clientX, ev.clientY, window.innerWidth, window.innerHeight, ev.screenX, ev.screenY);
      return;
    }
    if (!drag?.decorId) return;
    const dx = ev.clientX - drag.sx, dy = ev.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    if (drag.actorId) { // carrying a character to another floor
      renderer.dragActor = { id: drag.actorId, from: drag.fromFloor, sx: ev.clientX, sy: ev.clientY, floor: renderer.floorAt(ev.clientX, ev.clientY, { nearest: true }) };
      return;
    }
    {
      const floor = renderer.floorAt(ev.clientX, ev.clientY, { nearest: true }) ?? 0;
      const r = renderer.floorRect(floor);
      const floorTop = r.iy + world.floorY * renderer.unit;
      const fh = r.iy + r.ih - floorTop;
      game.updateDecor(drag.decorId, {
        floor,
        x: Math.min(0.97, Math.max(0.03, (ev.clientX - r.ix) / r.iw)),
        depth: Math.min(1, Math.max(0, ((ev.clientY - floorTop) / fh - 0.25) / 0.6)),
      });
    }
  });

  // Cursor over the world: hand on buttons and the flying event, grab on characters
  // (they can be dragged to another floor), grabbing while carrying something.
  function worldCursor(x, y) {
    if (drag?.moved) return 'grabbing';
    if (!inTank(x, y)) return '';
    if (renderer.scrollButtonAt(x, y)) return 'pointer';
    if (world.boss && !world.boss.dying) {
      const w = renderer.screenToWorld(x, y);
      const b = world.boss;
      const u = world.ultButton();
      if (w.floor === b.floor && (world.inBossBody(b, w.x, w.y) || b.minions.some((m) => Math.hypot(m.x - w.x, m.y - w.y) <= m.r))) return 'crosshair';
      if (w.floor === b.floor && b.ultReady && Math.hypot(u.x - w.x, u.y - w.y) <= u.r) return 'pointer';
    }
    if (world.comet) {
      const w = renderer.screenToWorld(x, y);
      const c = world.cometPos();
      if (w.floor === world.comet.floor && Math.hypot(c.x - w.x, c.y - w.y) <= balance.events.comet.hitRadius) return 'pointer';
    }
    if (renderer.actorAt(x, y) || renderer.decorAt(x, y)) return 'grab';
    return '';
  }

  // Mouse wheel over the tower scrolls one floor at a time.
  window.addEventListener('wheel', (ev) => {
    if (ev.target.closest?.('.panel, .hud, .tip, .dd-list')) return;
    if (!inTank(ev.clientX, ev.clientY)) return;
    renderer.scrollBy(ev.deltaY < 0 ? 1 : -1);
  }, { passive: true });

  // Place the world so the grab point stays under the cursor (cx/cy relative to the monitor).
  function moveWorldTo(cx, cy, width, height, sx, sy) {
    if (!drag.moved) {
      drag.screen0 ??= { x: sx, y: sy };
      if (Math.hypot(sx - drag.screen0.x, sy - drag.screen0.y) <= 4) return;
      drag.moved = true;
    }
    settings.tank.dock = null; // free position: the tower stays wherever it is dropped
    settings.tank.cx = (cx - drag.grabDX) / width;
    settings.tank.offsetY = Math.max(0, settings.flip ? cy - drag.grabFromTop : height - cy - drag.grabFromBottom);
  }

  // The main process watches the screen cursor so the world can cross onto another monitor.
  // Its positions are only used when the window's own mouse events stop (e.g. mid monitor switch).
  host.onDragCursor(({ x, y, bounds }) => {
    if (!drag || drag.decorId) return;
    if (performance.now() - (drag.lastLocal ?? 0) < 100) return;
    moveWorldTo(x - bounds.x, y - bounds.y, bounds.width, bounds.height, x, y);
  });
  host.onDisplayChanged(({ id }) => {
    settings.displayId = id;
    renderer.resizeCanvas();
  });

  canvas.addEventListener('mousedown', (ev) => {
    if (ev.button !== 0 || !inTank(ev.clientX, ev.clientY)) return;
    const scrollDir = renderer.scrollButtonAt(ev.clientX, ev.clientY);
    if (scrollDir) { renderer.scrollBy(scrollDir); sfx.play('click'); return; }
    // Boss hits land on mousedown so fast clicking always counts (no drag starts).
    if (world.boss) {
      const w = renderer.screenToWorld(ev.clientX, ev.clientY);
      const hit = world.bossClick(w.x, w.y, w.floor);
      if (hit) {
        renderer.addClickFx(ev.clientX, ev.clientY);
        const pitch = 1 + Math.min(world.combo.n, 30) * 0.015; // hits climb in pitch with the combo
        const name = { hit: 'hit', crit: 'crit', weak: 'weakPoint', shield: 'shieldHit', armor: 'shieldHit', reflect: 'shieldHit', pop: 'minionPop', bait: 'deny' }[hit.type];
        if (name) sfx.play(name, { pitch });
        return;
      }
    }
    // Characters and props are both dragged the same way (to a new spot or another floor).
    // Characters are drawn in front of props, so they win when both are under the cursor.
    const actorId = renderer.actorAt(ev.clientX, ev.clientY);
    const decorId = actorId ? null : renderer.decorAt(ev.clientX, ev.clientY);
    const r = renderer.tankRect();
    drag = {
      sx: ev.clientX, sy: ev.clientY, moved: false, decorId: decorId ?? actorId, actorId, fromFloor: actorId ? world.actors.get(actorId)?.floor : null,
      grabDX: ev.clientX - (r.x + r.w / 2), grabFromBottom: r.y + r.h - ev.clientY, grabFromTop: ev.clientY - r.y,
    };
    if (!decorId && !actorId) host.dragStart();
  });

  window.addEventListener('mouseup', (ev) => {
    if (!drag) return;
    const wasDrag = drag.moved;
    const decorDrag = drag.decorId;
    const actorDrag = drag.actorId;
    drag = null;
    host.dragEnd();
    renderer.dragActor = null;
    if (wasDrag && actorDrag) { dropActor(actorDrag, ev.clientX, ev.clientY); return; }
    if (wasDrag) {
      if (!decorDrag) persistSettings();
      return;
    }
    // Click inside tank: scare nearby entities (GameManager.CheckClickScareFish)
    const w = renderer.screenToWorld(ev.clientX, ev.clientY);
    renderer.addClickFx(ev.clientX, ev.clientY);
    if (world.catchCometAt(w.x, w.y, w.floor)) { // shooting star event
      sfx.play('dbCatch');
      const c = world.lastCatch;
      if (!c?.shenron) ui.toast(`✨ ${catalog.term('event')} caught! +${c?.exp ?? 0} exp · ${c?.balls ?? 0}/${balance.shenron?.balls ?? 7} collected`);
      return;
    }
    world.greet(w.x, w.y, w.floor); // a friendly character answers a tap
    if (world.scareAt(w.x, w.y, w.floor)) {
      game.recordTap();
      sfx.play('tap');
    }
  });

  // A carried character lands where it was dropped: same floor = new spot, another floor = move there.
  function dropActor(id, sx, sy) {
    const a = world.actors.get(id);
    const floor = renderer.floorAt(sx, sy, { nearest: true });
    if (!a || floor == null) return;
    const w = renderer.screenToWorld(sx, sy);
    const feet = { x: w.x, y: w.y + world.height * 0.08 };
    if (floor === a.floor) {
      a.x = feet.x; a.y = feet.y; world.clampActor(a); world.pickNewTarget(a);
      return;
    }
    a.dropX = feet.x; a.dropY = feet.y;
    const ok = ui.attempt(() => { game.moveToFloor(id, floor); return true; });
    if (ok) {
      sfx.play('place');
      ui.toast(`Moved to ${floor + 1}F · ${world.stage(floor)?.name ?? ''}`);
    } else { a.dropX = a.dropY = null; }
  }

  // Double-click: drop food by hand
  canvas.addEventListener('dblclick', (ev) => {
    if (!inTank(ev.clientX, ev.clientY)) return;
    const w = renderer.screenToWorld(ev.clientX, ev.clientY);
    if (world.boss?.floor === w.floor) return; // fast clicks on a boss are attacks, not food
    if (world.spawnFoodAt(w.x, w.y, w.floor)) sfx.play('eat');
  });

  canvas.addEventListener('contextmenu', (ev) => {
    if (inTank(ev.clientX, ev.clientY)) ui.togglePanel();
  });

  window.addEventListener('resize', () => renderer.resizeCanvas());
  window.addEventListener('beforeunload', () => { if (dirty) save(); });

  // ---------- loop ----------
  let last = performance.now();
  let saveTimer = 0;
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    const minFrame = 1 / FPS;
    // While the world is being dragged, draw every display frame so it tracks the cursor smoothly.
    if (acc >= minFrame - 0.002 || (drag && !drag.decorId && drag.moved)) {
      const step = acc;
      acc = 0;
      world.update(step);
      renderer.draw(step);
      ui.frame(step);
      saveTimer += step;
      if (saveTimer >= SAVE_INTERVAL_SEC) {
        saveTimer = 0;
        if (dirty) save();
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (!saved) save();

  if (game.awayInfo && game.awayInfo.ms > 5 * 60_000) ui.showWelcomeBack(game.awayInfo);

  const openTab = new URLSearchParams(location.search).get('open');
  if (openTab) {
    ui.tab = openTab;
    ui.togglePanel(true);
  }
}

main().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<pre data-hit style="background:#300;color:#fdd;padding:12px;white-space:pre-wrap">${err.stack}</pre>`;
  window.host?.setClickThrough(false);
});
