// DOM UI: HUD above the tank, a tabbed window (Tank / Collection / Breed /
// Merge / Settings) and short notices inside the world (no popup windows). All labels use
// theme.terms so a new theme renames everything.

import { GameError } from '../core/game.js';
import { MAX_RARITY } from '../core/catalog.js';
import { bossForStage } from '../world/bosses.js';
import { bossFrame, bossTint } from '../render/boss-art.js';
import { installUIFeatures } from './ui-features.js';

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  // A disabled <button> gets no pointer events in Chromium, so its tooltip (which explains
  // *why* it is disabled) never showed. Mark it aria-disabled instead and swallow its clicks.
  if (tag === 'button' && attrs?.disabled) {
    attrs = { ...attrs, disabled: null, 'aria-disabled': 'true' };
    el.addEventListener('click', (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); }, true);
  }
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) { el.addEventListener(k.slice(2).toLowerCase(), v); el.__handlers = true; }
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      // CSS custom properties (--rc) need setProperty; Object.assign silently drops them
      for (const [sk, sv] of Object.entries(v)) if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv;
    }
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  if (attrs?.['aria-disabled'] === 'true' && tag === 'button') el.classList.add('is-disabled'); // after `class` is set
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
  // Anything clickable that is not a real button gets the hand cursor (see .clickable), and is
  // reachable with Tab and pressed with Enter / Space like a button.
  if (attrs?.onClick && tag !== 'button') {
    el.classList.add('clickable');
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
    el.addEventListener('keydown', (ev) => {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === el) { ev.preventDefault(); el.click(); }
    });
  }
  return el;
}

// Live re-renders patch the open menu instead of rebuilding it: a node that did not change is
// kept as it is, so the card under the cursor keeps its hover state (no replayed lift or
// tooltip blink when someone eats). An element with its own handlers is swapped whole when
// anything in it changed, so it never keeps a stale action.
function sameAttributes(a, b) {
  if (a.attributes.length !== b.attributes.length) return false;
  for (const { name, value } of a.attributes) if (b.getAttribute(name) !== value) return false;
  return true;
}

function patchChildren(oldParent, newParent) {
  const olds = [...oldParent.childNodes];
  const news = [...newParent.childNodes];
  for (let i = 0; i < news.length; i++) {
    const o = olds[i];
    const n = news[i];
    if (!o) { oldParent.append(n); continue; }
    if (o.isEqualNode(n)) continue; // identical: keep it (its handlers act on the same character / shared state)
    const patchable = o.nodeType === 1 && n.nodeType === 1 && o.tagName === n.tagName
      && !o.__handlers && !n.__handlers && sameAttributes(o, n) && o.tagName !== 'INPUT';
    if (patchable) patchChildren(o, n);
    else o.replaceWith(n);
  }
  for (let i = news.length; i < olds.length; i++) olds[i].remove();
}

// One icon set for the whole console: 24px, 1.7 stroke, currentColor.
const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  panel: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>'),
  pin: svg('<path d="M9 4h6M10 4l-.6 4.2L6.5 11v1.5h11V11l-2.9-2.8L14 4"/><path d="M12 12.5V20"/>'),
  spark: svg('<path d="M12 3.2l2.1 6.1 6.1 2.1-6.1 2.1L12 19.6l-2.1-6.1L3.8 11.4l6.1-2.1z" fill="currentColor" stroke="none"/>'),
  gift: svg('<rect x="4" y="9.5" width="16" height="10.5" rx="2"/><path d="M3 9.5h18v3.5H3z"/><path d="M12 9.5V20"/><path d="M12 9.5C10 9.5 8.2 8.6 8.2 7S9.6 4.6 12 9.5zM12 9.5c2 0 3.8-.9 3.8-2.5S14.4 4.6 12 9.5z"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  world: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 13.5c3-2 6-2 9 0s6 2 9 0"/><circle cx="8" cy="8.4" r="1.1"/>'),
  recruit: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
  fusion: svg('<circle cx="9" cy="12" r="5.2"/><circle cx="15" cy="12" r="5.2"/><path d="M12 9.4l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z" fill="currentColor" stroke="none"/>'),
  book: svg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 0 4 18.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/>'),
  sliders: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="7" cy="17" r="2"/>'),
  heart: svg('<path d="M12 20s-7-4.6-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.4-7 9-7 9z" fill="currentColor" stroke="none"/>'),
  place: svg('<path d="M12 3.5v9"/><path d="M8.2 7.2L12 3.5l3.8 3.7"/><path d="M4 14.5v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
  recall: svg('<path d="M12 12.5v-9"/><path d="M8.2 8.8L12 12.5l3.8-3.7"/><path d="M4 14.5v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>'),
  unlock: svg('<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.6-1.6"/>'),
  chevron: svg('<path d="M9 6l6 6-6 6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="M4.5 12.5l4.5 4.5L19.5 6.5"/>'),
  dot: svg('<circle cx="12" cy="12" r="3"/>'),
  arrowLeft: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  target: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
  save: svg('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><rect x="8" y="13" width="8" height="5" rx="1"/>'),
  search: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>'),
  folder: svg('<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.7l2 2.2h7.3A2.5 2.5 0 0 1 21 9.7v7.8A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z"/>'),
  download: svg('<path d="M12 4v10"/><path d="M8 10l4 4 4-4"/><path d="M4 18.5h16"/>'),
  trash: svg('<path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l1 13h9l1-13"/><path d="M10 10.5v6M14 10.5v6"/>'),
  power: svg('<path d="M12 3.5v8"/><path d="M7.2 6.2a7 7 0 1 0 9.6 0"/>'),
  flip: svg('<path d="M12 3.5v17"/><path d="M9 7L4.5 12 9 17z"/><path d="M15 7l4.5 5L15 17z"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.2V12l3.2 2"/>'),
  quest: svg('<path d="M7 3.5h10a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7"/><path d="M7 3.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2"/><path d="M9 9h6M9 12.5h6M9 16h3.5"/>'),
  ticket: svg('<path d="M3.5 8.5V6.5h17v2a2.5 2.5 0 0 0 0 5v2h-17v-2a2.5 2.5 0 0 0 0-5z"/><path d="M14 6.5v11" stroke-dasharray="1.6 1.8"/>'),
  home: svg('<path d="M4 11.5L12 4.5l8 7"/><path d="M6.5 10v9.5h11V10"/><path d="M10 19.5v-5h4v5"/>'),
  trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4"/>'),
  swords: svg('<path d="M4 4l9 9M4 4h4M4 4v4"/><path d="M20 4l-9 9M20 4h-4M20 4v4"/><path d="M7.5 15.5l-3 3M16.5 15.5l3 3M9.5 13.5l1 1M14.5 13.5l-1 1"/>'),
  star: svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>'),
  wind: svg('<path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 14h15a3 3 0 1 1-3 3"/><path d="M3 19h6"/>'),
  ball: svg('<circle cx="12" cy="12" r="8"/><path d="M12 9.2l.8 1.8 1.9.2-1.4 1.3.4 1.9-1.7-1-1.7 1 .4-1.9-1.4-1.3 1.9-.2z" fill="currentColor" stroke="none"/>'),
  alert: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.2"/>'),
  gate: svg('<path d="M5 20V10a7 7 0 0 1 14 0v10"/><path d="M3 20h18"/><path d="M9 20v-6a3 3 0 0 1 6 0v6"/>'),
  crown: svg('<path d="M4 18h16l1-10-5 4-4-7-4 7-5-4z"/><path d="M4 21h16"/>'),
  drop: svg('<path d="M12 3.5c3 4 6 7.2 6 10.5a6 6 0 0 1-12 0c0-3.3 3-6.5 6-10.5z"/>'),
  skull: svg('<path d="M5 11a7 7 0 1 1 14 0c0 2.4-1.2 4-2.5 5v3h-9v-3C6.2 15 5 13.4 5 11z"/><circle cx="9.3" cy="11.5" r="1.4" fill="currentColor" stroke="none"/><circle cx="14.7" cy="11.5" r="1.4" fill="currentColor" stroke="none"/><path d="M10.5 19v-2M13.5 19v-2"/>'),
  compass: svg('<circle cx="12" cy="12" r="8.5"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/><circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>'),
  soul: svg('<path d="M12 3c2.5 3 5 5.6 5 9.2A5 5 0 0 1 7 12.2C7 9.8 8.5 8 9.6 6.6c.3 1.6 1 2.6 2 3.1C11.4 7.4 11.6 5.2 12 3z"/>'),
};
const icon = (name, cls = 'ico') => h('span', { class: cls, html: ICONS[name] ?? '' });

// Colour themes (tokens in style.css under :root[data-palette]). Swatch = page, card, action, reward.
export const PALETTES = [
  { id: 'night', name: 'Night Notebook', paper: '#121927', sheet: '#1b2331', act: '#a4b3f8', reward: '#f59977', tip: 'Deep indigo night, periwinkle actions, cinnabar rewards' },
  { id: 'sakura', name: 'Sakura Twilight', paper: '#22141f', sheet: '#2b1e28', act: '#dca0d6', reward: '#e5a659', tip: 'Dusky plum, soft pink-lilac actions, amber rewards' },
  { id: 'forest', name: 'Forest Lantern', paper: '#0d1d17', sheet: '#162720', act: '#e1ad57', reward: '#f39b71', tip: 'A shrine forest at night, warm lantern actions, orange rewards' },
  { id: 'charcoal', name: 'Charcoal & Mint', paper: '#1c1916', sheet: '#25221f', act: '#77cab1', reward: '#f59a76', tip: 'Quiet warm charcoal, calm mint actions, coral rewards. Lets the character art pop most' },
];
export const DEFAULT_PALETTE = 'charcoal';
export function applyPalette(id) {
  document.documentElement.dataset.palette = PALETTES.some((p) => p.id === id) ? id : DEFAULT_PALETTE;
}

const PANEL_W = 640; // the menu window is always this size (smaller only on tiny screens)
const PANEL_H = 600;
const stars = (n) => (n > 0 ? '★'.repeat(n) : '');
const fmtNum = (n) => Math.round(n).toLocaleString('en-US');
const fmtTime = (sec) => {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}:${String(s).padStart(2, '0')}`;
};

export class UI {
  constructor({ root, game, world, renderer, sprites, sfx, settings, themes, host, persistSettings, save, saveSlots }) {
    Object.assign(this, { root, game, world, renderer, sprites, sfx, settings, themes, host, persistSettings, save, saveSlots });
    this.catalog = game.catalog;
    this.t = (k) => this.catalog.term(k);
    // Reveal gate: while a Recruit/Fusion reel spins, entities created from this id on stay hidden
    // (world, lists, counts) and achievement toasts wait, so nothing spoils the result.
    this.revealFrom = null;
    this.deferred = [];
    this.world.isHidden = (e) => this.isHidden(e);
    this.tab = 'tank';
    this.open = false;
    this.selectedId = null;
    this.breedSlots = [null, null];
    this.mergeSlots = [];
    this.mergeFilter = { excludePlaced: true, onlyUnbreedable: false, onlySpares: true }; // safe by default: never placed ones or your only copy
    this.collectionSpecies = null;
    this.renderPending = true;
    this.timerAcc = 0;
    this.hover = false;

    this.hud = h('div', { class: 'hud', 'data-hit': true });
    this.panel = h('div', { class: 'panel hidden', 'data-hit': true });
    this.toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    this.tipEl = h('div', { class: 'tip', role: 'tooltip' });
    root.append(this.hud, this.panel, this.toasts, this.tipEl);
    this.bindTooltips();

    // The World and Recruit tabs refresh twice a second. Rebuilding the panel
    // under a resting cursor makes Chromium drop and re-fire hover, so pause
    // that refresh while the pointer is inside the panel. Clicks, game changes
    // and tab switches still re-render immediately.
    this.panelHovered = false;
    this.panel.addEventListener('pointerenter', () => { this.panelHovered = true; });
    this.panel.addEventListener('pointerleave', () => { this.panelHovered = false; this.renderPending = true; });
    this.panel.addEventListener('wheel', (ev) => {
      const body = ev.target.closest?.('.panel-body');
      if (!body) return;
      ev.preventDefault();
      ev.stopPropagation();
      const lineHeight = 16;
      const delta = ev.deltaMode === 1 ? ev.deltaY * lineHeight
        : ev.deltaMode === 2 ? ev.deltaY * body.clientHeight
          : ev.deltaY;
      body.scrollTop += delta;
    }, { passive: false, capture: true });

    // Esc closes the console, like any other overlay.
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && this.dd) { ev.preventDefault(); this.closeDropdown(true); return; }
      if (ev.key === 'Escape' && this.open) { ev.preventDefault(); this.togglePanel(false); }
    });
    window.addEventListener('mousedown', (ev) => {
      if (this.dd && !this.dd.wrap.contains(ev.target) && !this.dd.list.contains(ev.target)) this.closeDropdown();
    }, true);
    this.panel.addEventListener('scroll', () => this.closeDropdown(), true);

    // Pin state can also be changed from the tray menu.
    this.host.onPinned?.((on) => {
      this.settings.pinned = on;
      this.syncPinButton();
      this.renderPending = true;
    });

    // Rebuilding the panel between mousedown and mouseup would swallow clicks.
    this.pointerDown = false;
    window.addEventListener('mousedown', () => { this.pointerDown = true; }, true);
    window.addEventListener('mouseup', () => { setTimeout(() => { this.pointerDown = false; }, 0); }, true);

    game.on('change', () => {
      if (this.tab !== 'settings') this.renderPending = true;
    });
    game.on('achievement', (def) => {
      if (this.revealFrom != null) { this.deferred.push(() => game.emit('achievement', def)); return; }
      this.sfx.play('achievement');
      this.toast(`🏆 ${this.achievementName(def)}`);
    });
    game.on('entityAdded', ({ entity, isNew }) => this.showResult(entity, isNew, `${this.t('entity')} acquired!`));
    game.on('shenron', () => {
      const sh = game.balance.shenron;
      this.sfx.play('shenron');
      this.toast({ title: '🐉 SHENRON: "Your wish is granted!"', sub: `FEVER · ×${sh.expMult} exp, ×${sh.foodMult} food for ${fmtTime(sh.feverSec)} · +${sh.hearts} ♥`, color: '#edb333' }, 'boss');
    });
    game.on('questDone', (q) => {
      this.sfx.play('achievement');
      this.toast({ title: `📜 Quest done: ${q.label}`, sub: 'Claim it in the Quests tab', color: 'var(--act)' });
    });
    game.on('growth', (e) => {
      if (e.growth >= game.balance.growth.max) this.toast(`${this.name(e)} is fully grown!`);
    });
    game.on('placement', (e) => this.announceBond(e));
    this.buildHud();
    this.initFeatures();
  }

  // ---------- helpers ----------
  errorText(err) {
    const t = this.t;
    const map = {
      breedCountEmpty: `No ${t('breed').toLowerCase()} attempts left.`,
      growing: `Still growing: ${t('basic')}s must eat ${this.game.balance.growth.max} ${t('food').toLowerCase()} before they can ${t('breed').toLowerCase()}. Double-click the world to drop food for them.`,
      cooldown: 'Still resting. Try again soon.',
      noBreedsLeft: `This ${t('entity').toLowerCase()} has no ${t('breed').toLowerCase()}s left.`,
      locked: `Locked ${t('entities').toLowerCase()} cannot be selected.`,
      basicNotAllowed: `${t('basic')}s can't be used here.`,
      missing: `That ${t('entity').toLowerCase()} is no longer available.`,
      craftOnly: `Seasonal ${t('entities').toLowerCase()} can't be used as ${t('merge')} material.`,
      needMaterial: 'Fill all material slots.',
      noPlaceSlot: 'Every floor is full. Level up to unlock a new floor.',
      floorFull: `That floor is full (${this.game.floorSlots()} ${t('entities').toLowerCase()} max). Pick another floor.`,
      floorLocked: 'That floor is not unlocked yet.',
      tankLvLimitLarge: `Large ${t('entities').toLowerCase()} need ${t('tank')} level ${this.game.balance.largeEntityMinTankLevel}.`,
      entityLimit: `Your roster is full. ${t('merge')} or send ${t('entities').toLowerCase()} home to free space.`,
      sameEntity: 'Pick two different ones.',
      notReady: 'Not enough experience yet.',
      alreadyClaimed: 'Come back tomorrow for the next gift!',
      noTicket: 'No summon tickets. Finish all daily quests or beat elite bosses to earn one.',
      questNotDone: 'That quest is not finished yet.',
      notMaxLevel: `Reach ${t('tank')} level ${this.game.maxLevel()} to reincarnate.`,
      onExpedition: `Away on an expedition. Call the party back or wait for it to return.`,
      partySize: `Pick 1 to ${this.game.balance.expeditions?.partyMax ?? 3} ${t('entities').toLowerCase()} for the party.`,
      noExpeditionSlot: 'Every expedition slot is busy. More slots open at higher levels.',
      expeditionNotDone: 'That expedition is still on its way.',
      badExpedition: 'Pick a destination and a duration.',
      dungeonRunning: 'A run is already under way. Finish it or retreat first.',
      noDungeonKey: 'No dungeon keys left. One recharges every few hours.',
      noDungeonRun: 'No run is under way.',
    };
    return err instanceof GameError ? (map[err.code] ?? 'Something went wrong. Try again.') : String(err?.message ?? err);
  }

  attempt(fn) {
    try {
      return fn();
    } catch (err) {
      this.sfx.play('deny');
      this.toast(this.errorText(err), 'error');
      return null;
    }
  }

  // Readable achievement names in the theme's own words.
  achievementName({ type, value }) {
    const t = (k) => this.t(k).toLowerCase();
    const tiers = { Rare: 3, Legendary: 4, Myth: 5 };
    const m = type.match(/^(Rare|Legendary|Myth)(\d)Star$/);
    if (m) return `Get a ${'★'.repeat(Number(m[2]))} ${this.catalog.rarityLabel(tiers[m[1]])} ${t('entity')}`;
    const names = {
      Raise: `Raise ${value} ${t('basic')}${value > 1 ? 's' : ''}`,
      Tank: `Reach ${t('tank')} level ${value + 1}`,
      Breed: `${this.t('breed')} ${value} times`,
      Merge: `Do ${value} ${t('merge')}${value > 1 ? 's' : ''}`,
      Deco: `Place a ${t('decor')}`,
      Species: `Find ${value} different ${t('entities')}`,
      Tap: `Tap the ${t('tank')} ${value} times`,
      Craft: `Craft a special ${t('entity')}`,
      Comet: `Catch ${value} ${t('event')}${value > 1 ? 's' : ''}`,
      DailyStreak: `Keep a ${value}-day gift streak`,
      Boss: `Defeat ${value} Rift boss${value > 1 ? 'es' : ''}`,
      Shenron: `Summon Shenron ${value} time${value > 1 ? 's' : ''}`,
      Reincarnate: `Reincarnate ${value} time${value > 1 ? 's' : ''}`,
      Quest: `Finish ${value} daily quests`,
      Bond: `Form a ${value}-${t('entity')} crew bond`,
      Expedition: `Complete ${value} expedition${value > 1 ? 's' : ''}`,
      Golden: `Find ${value} golden ${t('food').toLowerCase()}`,
      Dungeon: `Reach depth ${value} in the Rift Depths`,
    };
    return names[type] ?? `${type} ${value}`;
  }

  name(e) {
    return e.nickname ?? this.catalog.variantName?.(e.variantId) ?? this.catalog.species.get(e.speciesId).name;
  }

  series(e) {
    return this.catalog.species.get(e.speciesId)?.anime ?? null;
  }

  // ---------- character lists: search, sort and paging (World, Recruit, Fusion) ----------
  query(scope) {
    this.queries ??= {};
    return (this.queries[scope] ??= { q: '', sort: 'rarity', shown: 48 });
  }

  // Filters by name, nickname, full name, series and rank; then sorts.
  applyQuery(list, scope) {
    const st = this.query(scope);
    const words = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = (e) => {
      const sp = this.catalog.species.get(e.speciesId);
      return [this.name(e), e.nickname, sp?.name, sp?.anime, this.catalog.rarityLabel(e.level), this.catalog.rarityName(e.level)]
        .filter(Boolean).join(' ').toLowerCase();
    };
    const visible = list.filter((e) => !this.isHidden(e));
    const out = words.length ? visible.filter((e) => { const t = hay(e); return words.every((w) => t.includes(w)); }) : visible;
    const byName = (a, b) => this.name(a).localeCompare(this.name(b));
    const series = (e) => this.catalog.species.get(e.speciesId)?.anime?.split(' · ').pop() ?? '';
    const sorts = {
      rarity: (a, b) => b.level - a.level || b.grade - a.grade || byName(a, b),
      stars: (a, b) => b.grade - a.grade || b.level - a.level || byName(a, b),
      name: (a, b) => byName(a, b) || b.level - a.level,
      series: (a, b) => series(a).localeCompare(series(b)) || byName(a, b),
      newest: (a, b) => b.acquiredAt - a.acquiredAt,
      oldest: (a, b) => a.acquiredAt - b.acquiredAt,
      placed: (a, b) => (b.placed - a.placed) || b.level - a.level || byName(a, b),
    };
    return out.sort(sorts[st.sort] ?? sorts.rarity);
  }

  queryBar(scope, total, found) {
    const st = this.query(scope);
    const opts = [['rarity', 'Rarity'], ['stars', 'Stars'], ['name', 'Name A–Z'], ['series', 'Series'], ['newest', 'Newest'], ['oldest', 'Oldest'], ['placed', 'In the world first']];
    return h('div', { class: 'query-bar' },
      h('label', { class: 'search' },
        icon('search'),
        h('input', {
          type: 'search', value: st.q, placeholder: 'Search name, series or rank…', 'data-search': scope, spellcheck: 'false',
          'data-tip': 'Type a name (Luffy), a series (One Piece) or a rank (SS)',
          onInput: (ev) => { st.q = ev.target.value; st.shown = 48; this.renderPending = true; },
          onKeydown: (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { st.q = ''; ev.target.blur(); this.renderPending = true; } },
        }),
        st.q ? h('button', { class: 'search-clear', 'aria-label': 'Clear search', 'data-tip': 'Clear the search', onClick: () => { st.q = ''; this.renderPending = true; } }, icon('close')) : null),
      h('label', { class: 'sort', 'data-tip': 'Change the order of the cards' },
        h('span', {}, 'Sort'),
        this.dropdown({
          value: st.sort, label: 'Sort order', cls: 'dd-sort',
          options: opts.map(([v, label]) => ({ value: v, label })),
          onPick: (v) => { st.sort = v; },
        })),
      h('span', { class: 'query-count' }, st.q ? `${found} of ${total}` : `${total}`));
  }

  // Grid that shows the first `shown` cards, with a "Show more" button for the rest.
  // Duplicates (same character, same skin) stack into one card; clicking the stack opens the
  // copy chooser, where every copy shows its own details and this tab's own action.
  pagedGrid(list, scope, cardFn, empty) {
    const st = this.query(scope);
    if (!list.length) return h('p', { class: 'empty-note' }, st.q ? `Nothing matches "${st.q}".` : empty);
    const groups = new Map();
    for (const e of list) {
      if (!groups.has(e.variantId)) groups.set(e.variantId, []);
      groups.get(e.variantId).push(e);
    }
    const stacks = [...groups.values()];
    const more = stacks.length - st.shown;
    return [
      h('div', { class: 'grid' }, stacks.slice(0, st.shown).map((group) => this.stackCard(group, scope, cardFn))),
      more > 0 ? h('button', {
        class: 'btn ghost show-more', 'data-tip': 'Show more cards',
        onClick: () => { st.shown += 96; this.sfx.play('click'); this.renderPending = true; },
      }, icon('plus'), `Show ${Math.min(more, 96)} more (${more} left)`) : null,
      this.copySheet(scope, groups, cardFn),
    ];
  }

  // One card for a group of copies. The face is the copy in use (selected), else one that is
  // free right now, else the first; a click anywhere on it opens the chooser instead.
  stackCard(group, scope, cardFn) {
    if (group.length === 1) return cardFn(group[0]);
    const cards = group.map(cardFn);
    const face = cards.find((c) => c.classList.contains('selected'))
      ?? cards.find((c) => !c.classList.contains('dim') && !c.classList.contains('resting'))
      ?? cards[0];
    face.classList.add('stacked');
    face.setAttribute('data-key', `stack:${group[0].variantId}:${group.map((e) => e.id).join(',')}`);
    face.querySelector('.b-dup')?.remove();
    face.querySelector('.badges')?.prepend(h('span', { class: 'b-stack' }, `×${group.length}`));
    const act = face.querySelector('.card-act');
    if (act) { act.textContent = `Choose copy (${group.length})`; act.className = 'card-act'; act.removeAttribute('aria-disabled'); }
    face.setAttribute('data-tip', `${group.length} copies of this skin\nClick to see each copy and choose which one to use`);
    face.addEventListener('click', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.copyPick = { scope, variantId: group[0].variantId };
      this.sfx.play('click');
      this.renderPending = true;
    }, true); // capture: runs before the card's own (single copy) action
    return face;
  }

  // The chooser: a sheet over the bottom of the panel with every copy, its details and the
  // tab's action. `min` = how many copies it takes to open (the Book shows even one).
  copySheet(scope, groups, cardFn, { min = 2, title } = {}) {
    const pick = this.copyPick;
    if (!pick || pick.scope !== scope) return null;
    const group = groups.get(pick.variantId);
    if (!group || group.length < min) { this.copyPick = null; return null; }
    const g = this.game;
    const e0 = group[0];
    const close = () => { this.copyPick = null; this.sfx.play('click'); this.renderPending = true; };
    return [
      h('div', { class: 'copy-scrim', onClick: close, 'aria-hidden': 'true' }),
      h('div', { class: 'copy-sheet', role: 'dialog', 'aria-label': 'Choose a copy' },
        h('div', { class: 'copy-head' },
          h('div', {},
            h('b', {}, title ?? `Choose a copy · ${this.catalog.variantName?.(e0.variantId) ?? this.name(e0)}`),
            h('small', {}, `${group.length} cop${group.length > 1 ? 'ies' : 'y'} of this skin · ${this.catalog.rarityLabel(e0.level)}${e0.grade ? ` · ${stars(e0.grade)}` : ''}`)),
          h('button', { class: 'icon-btn', 'aria-label': 'Close', 'data-tip': 'Close', onClick: close }, icon('close'))),
        h('div', { class: 'copy-list' }, group.map((e) => {
          const item = h('div', { class: 'copy-item', 'data-key': e.id }, cardFn(e), this.copyInfo(e));
          // picking a copy (its card or its action) closes the chooser so the result shows
          item.addEventListener('click', (ev) => { if (ev.target.closest('.card')) { this.copyPick = null; this.renderPending = true; } });
          item.__handlers = true;
          return item;
        })),
        h('p', { class: 'hint', style: { margin: 0 } }, 'Each copy is its own character: its own cooldown, recruits, floor and expedition.')),
    ];
  }

  // What tells two copies of one skin apart.
  copyInfo(e) {
    const g = this.game;
    const away = e.away ? g.data.expeditions.find((x) => x.id === e.away) : null;
    const rest = (e.cooldownUntil ?? 0) - g.now();
    const left = this.breedUsesLeft(e);
    const days = Math.floor((g.now() - (e.acquiredAt ?? g.now())) / 86_400_000);
    const rows = [
      ['Where', away ? `Away to ${this.catalog.theme.stages?.[away.dest]?.name ?? 'another world'}` : e.placed ? this.floorLabel(e.floor) : 'Inventory'],
      g.isBasic(e) ? ['Growth', e.growth >= g.balance.growth.max ? 'Grown' : `${e.growth}/${g.balance.growth.max}`] : ['Power', `${Math.round(g.powerOn(e) * 10) / 10}${g.powerMult(e) > 1 ? ` (×${g.powerMult(e).toFixed(1)})` : ''}`],
      left == null ? null : [this.t('breed'), `${left}/${e.breedMax} left`],
      away ? ['Back in', fmtTime(Math.max(0, (away.end - g.now()) / 1000))] : rest > 0 ? ['Resting', fmtTime(rest / 1000)] : null,
      e.locked ? ['Locked', 'yes'] : null,
      ['Got', days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`],
    ].filter(Boolean);
    return h('dl', { class: 'copy-info' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  }

  // "Variant 3/15" so the 15 outfit skins of one character are easy to tell apart.
  variantNo(e) {
    const s = this.catalog.species.get(e.speciesId);
    if (!s || s.basic) return null;
    const i = s.variants.findIndex((v) => v.id === e.variantId);
    return i >= 0 ? `Variant ${i + 1}/${s.variants.length}` : null;
  }

  img(e, cls = 'sprite') {
    return h('img', { class: cls, src: this.sprites.url('e', e.variantId), draggable: 'false' });
  }

  card(e, { onClick, selected, dim, note, action } = {}) {
    const g = this.game;
    const basic = g.isBasic(e);
    const growth = basic && e.growth < g.balance.growth.max
      ? h('div', { class: 'bar' }, h('i', { style: { width: `${(e.growth / g.balance.growth.max) * 100}%` } }))
      : null;
    const away = e.away ? g.data.expeditions.find((x) => x.id === e.away) : null;
    const awayLeft = away ? Math.max(0, (away.end - g.now()) / 1000) : 0;
    const cd = away ? awayLeft * 1000 : e.cooldownUntil - g.now();
    const resting = cd > 0 || !!away;
    // A resting card already reads as disabled; fading it as well would make the
    // countdown unreadable.
    const faded = dim && !resting;
    const tip = [...new Set([
      this.name(e),
      this.series(e) ? this.series(e) : null,
      `${this.catalog.rarityLabel(e.level)}${e.grade ? ` · ${'★'.repeat(e.grade)}` : ''}`,
      e.placed ? `On ${this.floorLabel(e.floor)}` : 'In inventory',
      e.locked ? 'Locked' : null,
      this.copyCount(e) > 1 ? `You own ${this.copyCount(e)} of this skin` : null,
      away ? `On an expedition to ${this.catalog.theme.stages?.[away.dest]?.name ?? 'another world'} · ${awayLeft > 0 ? fmtTime(awayLeft) : 'back now'}`
        : resting ? `Resting · ${fmtTime(cd / 1000)}` : null,
      e.placed && g.powerMult(e) > 1 ? `Power ×${g.powerMult(e).toFixed(2)} (${this.boostText(e)})` : null,
    ].filter(Boolean))].join('\n');
    return h('div', {
      class: `card tier-${e.level}${selected ? ' selected' : ''}${faded ? ' dim' : ''}${resting ? ' resting' : ''}`,
      'data-key': e.id,
      style: { '--rc': this.catalog.rarityColor(e.level) },
      'data-tip': tip,
      onClick: onClick && (() => { this.sfx.play('click'); onClick(e); }),
    },
    h('span', { class: 'rank' }, this.catalog.rarityName(e.level)),
    h('div', { class: 'badges' },
      this.copyCount(e) > 1 ? h('span', { class: 'b-dup' }, `×${this.copyCount(e)}`) : null,
      e.placed && g.isHomeTurf(e) ? h('span', { class: 'b-home', 'aria-label': 'Home Turf' }, icon('home')) : null,
      e.placed ? h('span', { class: 'b-placed' }, '●') : null, e.locked ? h('span', { class: 'b-lock', 'aria-label': 'Locked' }, icon('lock')) : null),
    h('div', { class: 'card-portrait' },
      this.img(e),
      away ? h('div', { class: 'card-cd away' }, icon('compass'), h('span', null, awayLeft > 0 ? fmtTime(awayLeft) : 'Back!'))
        : resting ? h('div', { class: 'card-cd' }, icon('clock'), h('span', null, fmtTime(cd / 1000))) : null),
    h('div', { class: 'stars' }, stars(e.grade)),
    h('div', { class: 'card-name' }, this.name(e)),
    growth,
    note ? h('div', { class: 'note' }, note) : null,
    action ? h('button', {
      class: `card-act${action.kind ? ` ${action.kind}` : ''}`,
      disabled: action.disabled || null,
      'data-tip': action.tip ?? null,
      onClick: (ev) => { ev.stopPropagation(); action.run(); },
    }, action.label) : null);
  }

  // "2F · Hidden Leaf Village"
  floorLabel(floor) {
    const st = this.catalog.theme.stages?.[floor];
    return `${(floor ?? 0) + 1}F${st ? ` · ${st.name}` : ''}`;
  }

  // ---------- Crew Bonds + Home Turf ----------
  // "Home Turf ×1.5 · One Piece crew +25%"
  boostText(e) {
    const g = this.game;
    const bond = e.placed ? g.floorBonds(e.floor).find((b) => b.ids.includes(e.id)) : null;
    return [
      e.placed && g.isHomeTurf(e) ? `Home Turf ×${g.balance.bonds?.homeTurfMult ?? 1}` : null,
      bond ? `${bond.series} crew +${Math.round(bond.bonus * 100)}%` : null,
    ].filter(Boolean).join(' · ');
  }

  // The world whose series matches this character's, if that world is part of the tower.
  homeFloorOf(e) {
    const s = this.game.seriesOf(e);
    if (!s) return -1;
    return (this.catalog.theme.stages ?? []).findIndex((_, i) => this.game.stageSeries(i) === s);
  }

  // Toast when a move forms or grows a crew bond, or puts someone on Home Turf.
  announceBond(e) {
    const g = this.game;
    const seen = (this.bondSeen ??= new Map());
    if (!this.bondSeeded) { // remember what was already there so only new bonds are announced
      this.bondSeeded = true;
      for (let f = 0; f < g.floorCount(); f++) for (const b of g.floorBonds(f)) seen.set(`${f}:${b.series}`, b.count);
    }
    if (!e?.placed || g.isBasic(e) || this.revealFrom != null) return;
    const s = g.seriesOf(e);
    const key = `${e.floor}:${s}`;
    const bond = g.floorBonds(e.floor).find((b) => b.series === s);
    const before = seen.get(key) ?? 0;
    for (const k of [...seen.keys()]) { // a member leaving a floor lowers that bond
      const [f, series] = [Number(k.split(':')[0]), k.slice(k.indexOf(':') + 1)];
      seen.set(k, g.floorBonds(f).find((b) => b.series === series)?.count ?? 0);
    }
    if (bond) seen.set(key, bond.count);
    if (bond && bond.count > before) {
      this.sfx.play('achievement');
      this.toast({ title: `⛓ ${bond.series} crew ×${bond.count}`, sub: `${this.floorLabel(e.floor)} · +${Math.round(bond.bonus * 100)}% power and snack exp for the crew`, color: 'var(--boost)' });
    } else if (g.isHomeTurf(e)) {
      this.toast(`🏠 ${this.name(e)} is on Home Turf · ×${g.balance.bonds?.homeTurfMult ?? 1} power`);
    }
  }

  // Active bonds on a floor plus who stands on Home Turf, as chips for the World tab.
  bondStrip(floor) {
    const g = this.game;
    const bonds = g.floorBonds(floor);
    const onFloor = g.presentOnFloor(floor); // away members keep their cell but do not count here
    const home = onFloor.filter((e) => g.isHomeTurf(e));
    const series = g.stageSeries(floor);
    const tiers = g.balance.bonds?.tiers ?? [];
    const nextTier = (n) => tiers.find((t) => t.count > n);
    return h('div', { class: 'bonds' },
      h('span', { class: 'fprops-k' }, 'Bonds'),
      bonds.length || home.length ? [
        bonds.map((b) => {
          const nt = nextTier(b.count);
          return h('span', {
            class: `bond-chip t${Math.min(4, b.count)}`,
            'data-tip': `${b.series} crew: ${b.count} different ${this.t('entities').toLowerCase()} on this floor\n+${Math.round(b.bonus * 100)}% power and snack exp each${nt ? `\nAdd ${nt.count - b.count} more for +${Math.round(nt.bonus * 100)}%` : '\nMax tier'}`,
          }, icon('link'), b.series, h('b', {}, `×${b.count}`), h('small', {}, `+${Math.round(b.bonus * 100)}%`));
        }),
        home.length ? h('span', { class: 'bond-chip home', 'data-tip': `${home.map((e) => this.name(e)).join(', ')}: ${series} ${this.t('entities').toLowerCase()} on their own world fight at ×${g.balance.bonds?.homeTurfMult ?? 1} power` },
          icon('home'), 'Home Turf', h('b', {}, `×${home.length}`)) : null,
      ] : h('span', { class: 'fprops-none', 'data-tip': `${tiers[0]?.count ?? 2}+ ${this.t('entities').toLowerCase()} from one series on a floor form a crew bond${series ? `\n${series} ${this.t('entities').toLowerCase()} get Home Turf here` : ''}` },
        series ? `None yet: ${series} ${this.t('entities').toLowerCase()} get Home Turf here` : 'None yet: put 2 from the same series together'));
  }

  // The floor the World tab is looking at (clamped to the unlocked floors).
  currentFloor() {
    const n = this.game.floorCount();
    this.floorView = Math.max(0, Math.min(n - 1, this.floorView ?? 0));
    return this.floorView;
  }

  selectFloor(floor) {
    this.floorView = floor;
    this.renderer.scrollToFloor(floor);
    this.sfx.play('click');
    this.renderPending = true;
  }

  // Copies of this exact skin you own (characters only; counted once per render).
  copyCount(e) {
    if (this.game.isBasic(e)) return 1;
    const key = `${this.game.data.nextId}:${this.game.data.entities.length}`;
    if (this.copyCache?.key !== key) {
      const counts = new Map();
      for (const x of this.game.data.entities) counts.set(x.variantId, (counts.get(x.variantId) ?? 0) + 1);
      this.copyCache = { key, counts };
    }
    return this.copyCache.counts.get(e.variantId) ?? 1;
  }

  breedUsesLeft(e) {
    if (!Number.isFinite(e.breedMax) || e.breedMax < 0) return null;
    return Math.max(0, e.breedMax - (e.breedCount ?? 0));
  }

  isHidden(e) {
    return this.revealFrom != null && Number(String(e.id).slice(1)) >= this.revealFrom;
  }

  // Ends the reveal gate: shows the new entity everywhere and flushes waiting toasts.
  reveal() {
    this.revealFrom = null;
    this.world.syncActors();
    this.renderPending = true;
    const queued = this.deferred.splice(0);
    for (const fn of queued) fn();
  }

  sortedEntities(filter = () => true) {
    return this.game.data.entities.filter((e) => !this.isHidden(e) && filter(e))
      .sort((a, b) => b.level - a.level || b.grade - a.grade || a.speciesId.localeCompare(b.speciesId) || a.acquiredAt - b.acquiredAt);
  }

  forecastBars(weights) {
    return h('div', { class: 'forecast' },
      weights.map((w, i) => w > 0 && h('div', { class: 'fc-row' },
        h('span', { class: 'fc-name', style: { '--rc': this.catalog.rarityColor(i + 1) } }, this.catalog.rarityName(i + 1)),
        h('div', { class: 'fc-bar' }, h('i', { style: { width: `${w / 100}%`, background: this.catalog.rarityColor(i + 1) } })),
        h('span', { class: 'fc-pct' }, `${(w / 100).toFixed(w % 100 ? 1 : 0)}%`))));
  }

  // Short notice inside the world that fades out on its own (no window to close).
  // `msg` is text, or { title, sub, img, color } for a notice with a picture.
  toast(msg, kind = 'info') {
    const rich = msg && typeof msg === 'object' && !(msg instanceof Node) && !Array.isArray(msg);
    // Notices are written with a leading emoji for brevity; draw the matching icon instead.
    const LEAD = { '🏆': 'trophy', '📜': 'quest', '🎫': 'ticket', '✦': 'soul', '🐉': 'ball', '🧭': 'compass', '⚔': 'swords', '⛓': 'link', '🏠': 'home', '🎁': 'gift', '✨': 'spark', '💨': 'wind', '💪': 'power', '⭐': 'star', '↩': 'recall', '♥': 'heart', '🔓': 'unlock' };
    const lead = (text) => {
      const m = typeof text === 'string' ? text.match(/^(\p{Extended_Pictographic}|[✦⛓↩♥⭐⚔])\uFE0F?\s*/u) : null;
      return m ? { icon: LEAD[m[1]] ?? 'spark', text: text.slice(m[0].length) } : { icon: null, text };
    };
    if (rich) { const l = lead(msg.title); msg = { ...msg, title: l.text, icon: msg.icon ?? l.icon }; }
    const plain = !rich && typeof msg === 'string' ? lead(msg) : null;
    if (plain) msg = plain.text;
    const glyph = rich ? msg.icon : plain?.icon ?? (kind === 'error' ? 'alert' : null);
    const el = rich
      ? h('div', { class: `toast rich ${kind}`, style: msg.color ? { '--rc': msg.color } : null },
        msg.img ? h('img', { class: 'sprite', src: msg.img, draggable: 'false', alt: '' }) : glyph ? icon(glyph) : null,
        h('span', { class: 'toast-text' }, h('b', {}, msg.title), msg.sub ? h('small', {}, msg.sub) : null))
      : h('div', { class: `toast ${kind}` }, glyph ? icon(glyph) : null, msg);
    this.toasts.append(el);
    while (this.toasts.childElementCount > 4) this.toasts.firstChild.remove();
    // long enough to read: errors stay 5 s, longer notices stay longer
    const len = rich ? `${msg.title ?? ""} ${msg.sub ?? ""}`.length : String(el.textContent).length;
    const ms = kind === "error" ? 5000 : Math.max(rich ? 4200 : 2600, len * 45);
    setTimeout(() => el.classList.add('out'), ms);
    setTimeout(() => el.remove(), ms + 500);
  }

  // The hanko: a cinnabar seal for anything claimed. It stamps in once, right after the claim.
  hanko(key, small = false) {
    const fresh = this.freshStamps?.get(key) > performance.now();
    return h('span', { class: `hanko${small ? ' sm' : ''}${fresh ? ' fresh' : ''}`, role: 'img', 'aria-label': 'Claimed', 'data-tip': 'Claimed' }, '済');
  }

  stamped(key) {
    (this.freshStamps ??= new Map()).set(key, performance.now() + 900);
    this.sfx.play('place');
  }

  // ---------- tooltip popovers ----------
  // Any element with data-tip shows a small popover on hover or keyboard focus.
  // data-tip-side="right" pins it beside the element (used by the rail).
  //
  // The panel rebuilds itself while it is open (live stats, growth bars), which
  // destroys and recreates the element under the cursor. Chromium then fires
  // pointerout + pointerover for the new node; if we treated that as a fresh
  // hover, the popover would blink on and off. So a hover is identified by its
  // text: the same text on the replacement node keeps the popover open, and
  // leaving a control only hides after a short grace period.
  bindTooltips() {
    const el = this.tipEl;
    let target = null;
    let text = '';
    let showTimer = 0;
    let hideTimer = 0;
    let pending = false;
    let suppress = false; // set by a click, cleared when the pointer moves

    const hide = () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      showTimer = 0;
      hideTimer = 0;
      pending = false;
      target = null;
      text = '';
      el.classList.remove('on');
    };
    this.hideTip = hide;

    const scheduleHide = () => {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(hide, 90);
    };

    const queueShow = (delay) => {
      clearTimeout(showTimer);
      pending = true;
      showTimer = setTimeout(show, delay);
    };

    const place = () => {
      if (!target) return;
      if (!target.isConnected) { hide(); return; }
      const r = target.getBoundingClientRect();
      const tw = el.offsetWidth;
      const th = el.offsetHeight;
      const side = target.getAttribute('data-tip-side');
      let x;
      let y;
      let arrow;
      if (side === 'right') {
        x = r.right + 10;
        y = r.top + r.height / 2 - th / 2;
        arrow = r.top + r.height / 2 - y;
        el.classList.add('right');
        el.classList.remove('below');
      } else {
        x = r.left + r.width / 2 - tw / 2;
        y = r.top - th - 9;
        const below = y < 8;
        if (below) y = r.bottom + 9;
        arrow = r.left + r.width / 2 - x;
        el.classList.toggle('below', below);
        el.classList.remove('right');
      }
      x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
      y = Math.max(8, Math.min(window.innerHeight - th - 8, y));
      el.style.left = `${Math.round(x)}px`;
      el.style.top = `${Math.round(y)}px`;
      el.style.setProperty('--arrow', `${Math.round(Math.max(10, Math.min((side === 'right' ? th : tw) - 10, arrow)))}px`);
    };

    const show = () => {
      if (!target) return;
      showTimer = 0;
      pending = false;
      el.textContent = text;
      el.classList.add('on');
      place();
    };

    document.addEventListener('pointermove', () => { suppress = false; }, true);

    document.addEventListener('pointerover', (ev) => {
      if (suppress) return;
      const t = ev.target.closest?.('[data-tip]');
      if (!t) { if (el.classList.contains('on')) scheduleHide(); return; }
      const next = t.getAttribute('data-tip') ?? '';
      clearTimeout(hideTimer);
      hideTimer = 0;
      // Same control (possibly a node recreated by a panel re-render): keep the
      // popover up instead of restarting the hover delay.
      if (next === text && target) {
        target = t;
        if (el.classList.contains('on')) place();
        else if (!pending) queueShow(300);
        return;
      }
      target = t;
      text = next;
      el.classList.remove('on');
      queueShow(300);
    });
    document.addEventListener('pointerout', (ev) => { if (!ev.relatedTarget) scheduleHide(); });
    document.addEventListener('pointerdown', () => { suppress = true; hide(); }, true);
    document.addEventListener('focusin', (ev) => {
      if (suppress) return;
      const t = ev.target.closest?.('[data-tip]');
      if (!t) return;
      clearTimeout(hideTimer);
      target = t;
      text = t.getAttribute('data-tip') ?? '';
      queueShow(80);
    });
    document.addEventListener('focusout', hide);
    window.addEventListener('blur', hide);
  }

  // ---------- dropdown ----------
  // A native <select> pops its list outside the page, which the panel sees as the
  // mouse leaving; the panel then re-renders and the list closes by itself. This
  // dropdown lives in the page, freezes panel re-renders while it is open, and shows
  // a pointer cursor on the trigger and every option.
  // options: [{ value, label, disabled }]
  dropdown({ value, options, onPick, cls = '', tip, label }) {
    const cur = options.find((o) => o.value === value) ?? options[0];
    const wrap = h('div', { class: `dd${cls ? ` ${cls}` : ''}` });
    const btn = h('button', {
      type: 'button', class: 'dd-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': label ?? null, 'data-tip': tip ?? null,
      onClick: (ev) => { ev.stopPropagation(); if (this.dd?.wrap === wrap) this.closeDropdown(true); else this.openDropdown(wrap, btn, options, value, onPick); },
      onKeydown: (ev) => {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(ev.key) && this.dd?.wrap !== wrap) { ev.preventDefault(); this.openDropdown(wrap, btn, options, value, onPick); }
      },
    }, h('span', { class: 'dd-val' }, cur?.label ?? ''), icon('chevron'));
    wrap.append(btn);
    return wrap;
  }

  openDropdown(wrap, btn, options, value, onPick) {
    this.closeDropdown();
    this.hideTip?.();
    const pick = (o) => {
      if (o.disabled) return;
      this.closeDropdown(true);
      this.sfx.play('click');
      if (o.value !== value) onPick(o.value);
      this.renderPending = true;
    };
    const items = options.map((o) => h('div', {
      class: `dd-opt${o.value === value ? ' on' : ''}${o.disabled ? ' disabled' : ''}`,
      role: 'option', tabindex: '-1',
      'aria-selected': o.value === value ? 'true' : 'false',
      'aria-disabled': o.disabled ? 'true' : null,
      onClick: (ev) => { ev.stopPropagation(); pick(o); },
    }, o.label));
    const list = h('div', { class: 'dd-list', role: 'listbox', 'data-hit': true }, items);
    list.addEventListener('keydown', (ev) => {
      const enabled = items.filter((_, i) => !options[i].disabled);
      const at = enabled.indexOf(document.activeElement);
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        const next = enabled[Math.max(0, Math.min(enabled.length - 1, at + (ev.key === 'ArrowDown' ? 1 : -1)))];
        next?.focus();
      } else if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        const i = items.indexOf(document.activeElement);
        if (i >= 0) pick(options[i]);
      } else if (ev.key === 'Tab') {
        this.closeDropdown();
      }
    });
    // Fixed position so the panel's scroll area never clips it; opens upward when needed.
    this.root.append(list);
    const r = btn.getBoundingClientRect();
    const h0 = list.offsetHeight;
    const below = window.innerHeight - r.bottom - 8, above = r.top - 8;
    const up = h0 > below && above > below;
    list.style.minWidth = `${Math.round(r.width)}px`;
    list.style.left = `${Math.round(Math.min(r.left, window.innerWidth - list.offsetWidth - 8))}px`;
    list.style.maxHeight = `${Math.max(120, Math.min(300, up ? above : below))}px`;
    list.style.top = up ? '' : `${Math.round(r.bottom + 4)}px`;
    list.style.bottom = up ? `${Math.round(window.innerHeight - r.top + 4)}px` : '';
    wrap.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    this.dd = { wrap, btn, list };
    (items[options.findIndex((o) => o.value === value)] ?? items.find((_, i) => !options[i].disabled))?.focus({ preventScroll: false });
  }

  closeDropdown(refocus = false) {
    const dd = this.dd;
    if (!dd) return;
    this.dd = null;
    dd.list.remove();
    dd.wrap.classList.remove('open');
    dd.btn.setAttribute('aria-expanded', 'false');
    if (refocus) dd.btn.focus({ preventScroll: true });
    this.renderPending = true;
  }

  // ---------- small building blocks ----------
  pageHead(title, sub) {
    return h('div', { class: 'page-head' },
      h('div', {}, h('h2', { class: 'page-title' }, title), sub ? h('p', { class: 'page-sub' }, sub) : null));
  }

  // ---------- Saves tab: 6 file slots (Mario 64 / Persona style) + the developer file ----------
  tab_saves() {
    const slots = this.saveSlots;
    if (!this.slotData) {
      this.slotData = { slots: Array(6).fill(undefined), dev: undefined };
      slots.list().then((l) => { this.slotData = l; this.renderPending = true; });
    }
    const refresh = async () => { this.slotData = await slots.list(); this.renderPending = true; };
    const active = slots.active();
    const stages = this.catalog.theme.stages ?? [];
    const worldAt = (lvl) => [...stages].reverse().find((st) => lvl >= st.minLevel);
    const when = (ms) => new Date(ms).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const busy = (fn) => async () => { if (this.slotBusy) return; this.slotBusy = true; try { await fn(); } finally { this.slotBusy = false; } };

    const saveTo = (n, info) => busy(async () => {
      if (info && n !== active && !confirm(`Overwrite FILE ${n}? The game saved there will be replaced.`)) return;
      await slots.saveTo(n);
      this.sfx.play('place');
      this.toast(`Saved to FILE ${n}`);
      await refresh();
    });
    const load = (n) => busy(async () => {
      const msg = n === active ? `Reload FILE ${n} from its last save? Progress since then is lost.` : (this.saveSlots.active() == null ? `Load FILE ${n}? Your current game is not saved in a FILE and will be replaced. Save it to a FILE first if you want to keep it.` : `Load FILE ${n}? The game you are playing stays in its own FILE as it was last saved there.`);
      if (confirm(msg)) await slots.load(n);
    });
    const erase = (n) => busy(async () => {
      if (!confirm(`Erase FILE ${n}? This cannot be undone.`)) return;
      await slots.remove(n);
      this.sfx.play('click');
      await refresh();
    });

    const card = (n, info) => {
      const playing = n === active;
      const loading = info === undefined;
      const world = info ? worldAt(info.level) : null;
      return h('div', { class: `file${info ? '' : ' empty'}${playing ? ' playing' : ''}` },
        h('div', { class: 'file-head' },
          h('span', { class: 'file-no' }, `FILE ${n}`),
          playing ? h('span', { class: 'file-tag' }, 'Playing') : null),
        info
          ? h('div', { class: 'file-body' },
            info.topVariant ? h('img', { class: 'sprite file-art', src: this.sprites.url('e', info.topVariant), alt: '' }) : h('div', { class: 'file-art' }),
            h('div', { class: 'file-info' },
              h('b', {}, world?.name ?? this.catalog.theme.name),
              h('small', {}, `Lv ${info.level} · ${info.characters} ${this.t('entities').toLowerCase()}`),
              h('small', { class: 'file-time' }, `Saved ${when(info.savedAt)}`)))
          : h('div', { class: 'file-body file-blank' }, loading ? '…' : 'Empty'),
        h('div', { class: 'file-actions' },
          h('button', { class: `btn small${playing ? '' : ' ghost'}`, 'data-tip': info ? (playing ? 'Save your progress into this file' : 'Save the current game here, replacing this file') : 'Save the current game into this empty file', onClick: saveTo(n, info) }, icon('check'), 'Save'),
          info ? h('button', { class: 'btn small ghost', 'data-tip': 'Play this file', onClick: load(n) }, icon('download'), 'Load') : null,
          info ? h('button', { class: 'btn small ghost icon-only', 'data-tip': 'Erase this file', onClick: erase(n) }, icon('trash')) : null));
    };

    const dev = this.slotData.dev;
    const devPlaying = active === 'dev';
    const where = devPlaying ? 'the developer file' : active ? `FILE ${active}` : null;
    return [
      this.pageHead('Saves', where ? `Playing ${where}. Your game autosaves every minute; a FILE only changes when you press Save on it.` : 'Your game autosaves, but it is not in a FILE yet. Press Save on a FILE to keep a copy you can come back to.'),
      h('div', { class: 'files' }, this.slotData.slots.map((info, i) => card(i + 1, info))),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'More'),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'set-group' },
          this.setRow(devPlaying ? '🛠 Developer file · Playing' : '🛠 Developer file', dev ? `Max level, every world, prop and character · Lv ${dev.level} · ${dev.characters} ${this.t('entities').toLowerCase()}` : 'Max level, every world, prop and character', [
            h('button', { class: 'btn small ghost', 'data-tip': 'Rebuild it from the current theme', onClick: busy(async () => { await slots.rebuildDeveloper(); this.toast('Developer file rebuilt'); await refresh(); }) }, icon('spark'), 'Rebuild'),
            h('button', { class: 'btn small', 'data-tip': 'Play the developer file (it is not saved into a slot until you save it)', onClick: busy(async () => {
              if (confirm(devPlaying ? 'Reload the developer file? Progress since your last save is lost.' : 'Load the developer file? Progress since your last save is lost.')) await slots.switchTo(await this.host.readSlot('dev'), 'dev');
            }) }, icon('download'), devPlaying ? 'Reload' : 'Load'),
          ]),
          this.setRow('New game', `Start over with one ${this.t('basic')}`, h('button', {
            class: 'btn small danger',
            'data-tip': 'Starts a brand-new game that is not in a file yet',
            onClick: busy(async () => { if (confirm(this.saveSlots.active() == null ? 'Start a new game? Your current game is not saved in a FILE and will be replaced for good. Save it to a FILE first if you want to keep it.' : 'Start a new game? Your FILE keeps the game as it was last saved there.')) await slots.switchTo(null, null); }),
          }, icon('plus'), 'New')))),
    ];
  }

  stat(label, value, suffix, color) {
    return h('div', { class: 'stat', style: { '--stat-c': color } },
      h('div', { class: 'stat-k' }, label),
      h('div', { class: 'stat-v' }, String(value), suffix ? h('small', {}, suffix) : null));
  }

  switchRow(title, note, checked, onChange, tip) {
    return h('label', { class: 'set-row', 'data-tip': tip },
      h('span', { class: 'set-label' }, h('b', {}, title), note ? h('small', {}, note) : null),
      h('span', { class: 'switch' },
        h('input', { type: 'checkbox', checked, onChange: (ev) => onChange(ev.target.checked) }),
        h('span', { class: 'track' })));
  }

  setRow(title, note, control, tip) {
    return h('div', { class: 'set-row', 'data-tip': tip },
      h('span', { class: 'set-label' }, h('b', {}, title), note ? h('small', {}, note) : null),
      h('span', { class: 'set-control' }, control));
  }

  chip(label, on, onChange, tip) {
    return h('button', {
      class: `chip${on ? ' on' : ''}`,
      'aria-pressed': on ? 'true' : 'false',
      'data-tip': tip,
      onClick: () => { onChange(!on); this.sfx.play('click'); this.renderPending = true; },
    }, h('span', { class: 'chip-dot' }), label);
  }

  // ---------- HUD ----------
  buildHud() {
    this.hudMenu = h('button', { class: 'hud-btn', 'data-tip': 'Open the menu\nor right-click the world', 'aria-label': 'Open menu', onClick: () => this.togglePanel() }, icon('panel'));
    this.hudPin = h('button', { class: 'hud-btn pin', 'aria-label': 'Pin on top', onClick: () => this.togglePinned() }, icon('pin'));
    this.hudLevel = h('span', { class: 'hud-level', 'data-tip': 'World level\nFeeding fills the exp bar. When it is full, press Level up for a new world.' });
    this.hudExp = h('div', { class: 'hud-exp', 'data-tip': 'Experience to the next level' }, h('i'));
    this.hudHearts = h('span', { class: 'hud-hearts', 'data-tip': `Recruit hearts\nOne refills every ${Math.round(this.game.balance.breed.heartRefillSec / 60)} minutes` });
    this.hudBalls = h('span', { class: 'hud-balls', 'data-tip': `${this.t('event')}s\nCatch ${this.game.balance.shenron?.balls ?? 7} to summon Shenron: a Fever with ×${this.game.balance.shenron?.expMult ?? 2} exp and food for ${Math.round((this.game.balance.shenron?.feverSec ?? 120) / 60)} min` });
    this.hudFever = h('span', { class: 'hud-fever hidden', 'data-tip': `Fever (Shenron's wish)\n×${this.game.balance.shenron?.expMult ?? 2} exp, ×${this.game.balance.shenron?.foodMult ?? 2} food and eating speed` });
    this.hudQuest = h('button', { class: 'hud-btn hud-quest', 'data-tip': 'Daily quests', 'aria-label': 'Daily quests', onClick: () => this.toggleTab('quests') }, icon('quest'), h('i', { class: 'hud-dot hidden' }));
    this.hudExped = h('button', { class: 'hud-btn hud-quest', 'data-tip': 'Expeditions', 'aria-label': 'Expeditions', onClick: () => this.toggleTab('expeditions') }, icon('compass'), h('i', { class: 'hud-dot hidden' }));
    this.hudLevelUp = h('button', { class: 'hud-levelup hidden', 'data-tip': 'Spend your experience to level up', 'aria-label': 'Level up', onClick: () => this.doLevelUp() }, icon('spark'), h('span', { class: 'lbl' }, 'Level up'));
    this.hudGift = h('button', { class: 'hud-gift hidden', 'data-tip': 'Your daily gift is ready', 'aria-label': 'Daily gift', onClick: () => this.claimDaily() }, icon('gift'));
    this.hud.append(this.hudMenu, this.hudPin, this.hudQuest, this.hudExped, this.hudLevel, this.hudExp, this.hudHearts, this.hudBalls, this.hudFever, this.hudGift, this.hudLevelUp);
    this.syncPinButton();
  }

  syncPinButton() {
    if (!this.hudPin) return;
    const on = this.settings.pinned !== false;
    this.hudPin.classList.toggle('active', on);
    this.hudPin.setAttribute('data-tip', on
      ? 'Pinned on top\nClick to let other windows cover it'
      : 'Not pinned\nClick to keep it above other windows');
    this.hudPin.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  togglePinned() {
    const on = this.settings.pinned === false;
    this.settings.pinned = on;
    this.host.setPinned(on);
    this.persistSettings();
    this.syncPinButton();
    this.renderPending = true;
    this.sfx.play('click');
    this.hideTip?.();
    this.toast(on ? 'Pinned on top' : 'Unpinned — other windows can cover it');
  }


  updateHud() {
    const g = this.game;
    const p = g.expProgress();
    this.hudLevel.replaceChildren(g.soul() ? h('span', { class: 'hud-soul', 'data-tip': `Soul ${g.soul()}: Reincarnation bonus\n×${(1 + g.soulBonus().exp).toFixed(2)} exp, +${Math.round(g.soulBonus().boss * 100)}% boss damage` }, `✦${g.soul()}`) : '', 'Lv ', h('b', {}, String(g.data.tankLevel)));
    const balls = g.balance.shenron?.balls ?? 7;
    this.hudBalls.replaceChildren(...Array.from({ length: balls }, (_, i) => h('i', { class: i < g.data.dragonBalls ? 'on' : '' })),
      h('span', { class: 'hud-balls-n' }, h('i', { class: 'on' }), `${g.data.dragonBalls}/${balls}`));
    const fever = g.isFever();
    this.hudFever.classList.toggle('hidden', !fever);
    this.hudBalls.classList.toggle('hidden', fever);
    if (fever) this.hudFever.replaceChildren('FEVER ', h('b', {}, fmtTime(g.feverSecondsLeft())));
    this.hudQuest.querySelector('.hud-dot').classList.toggle('hidden', g.questsClaimable() === 0);
    const ready = g.expeditionsReady();
    this.hudExped.querySelector('.hud-dot').classList.toggle('hidden', ready === 0);
    this.hudExped.classList.toggle('hidden', g.expeditionSlots() === 0);
    if (ready > (this.expReadySeen ?? ready)) { // a party just came back while the game was running
      this.sfx.play('expReturn');
      this.toast({ title: '🧭 An expedition is back!', sub: 'Claim the haul in the Expeditions tab', color: 'var(--act)' });
    }
    this.expReadySeen = ready;
    this.hud.classList.toggle('alert', !!this.world.boss || fever);
    this.hudExp.firstChild.style.width = p.isMax ? '100%' : `${Math.min(100, (p.current / p.need) * 100)}%`;
    this.hudExp.setAttribute('data-tip', p.isMax ? 'Max level reached' : `${p.current} / ${p.need} exp to the next level`);
    const left = g.heartSecondsLeft();
    this.hudHearts.replaceChildren(...[icon('heart'), h('b', {}, String(g.data.hearts)), left > 0 ? h('small', {}, fmtTime(left)) : null].filter(Boolean));
    this.hudLevelUp.classList.toggle('hidden', !g.canLevelUp());
    this.hudGift.classList.toggle('hidden', !g.dailyStatus().claimable);
    this.fitHud();
  }

  // The HUD is as wide as the tower. On a narrow tower (small zoom) it drops detail step by
  // step: c1 = shorter labels, c2 = no exp bar. If it still does not fit it grows past the
  // tower, but never off screen (see frame()).
  fitHud() {
    const hud = this.hud;
    const r = this.renderer.tankRect();
    hud.style.width = `${r.w}px`;
    hud.classList.remove('c1', 'c2');
    const over = () => hud.scrollWidth > hud.clientWidth + 1;
    if (over()) hud.classList.add('c1');
    if (over()) hud.classList.add('c2');
    this.hudNeed = over() ? hud.scrollWidth + 2 : 0;
  }

  // Rail-style toggle for HUD shortcuts: opens the menu on that tab, or closes it if it is already showing it.
  toggleTab(tab) {
    if (this.open && this.tab === tab) { this.togglePanel(false); return; }
    this.tab = tab;
    if (this.open) this.openTab(tab); else this.togglePanel(true);
  }

  // ---------- new features: daily gift, welcome back (notices in the world, no windows) ----------
  claimDaily() {
    const res = this.attempt(() => this.game.claimDaily());
    if (!res) return;
    this.stamped(`gift:${((res.streak - 1) % this.game.balance.daily.rewards.length) + 1}`);
    this.sfx.play('levelUp');
    const r = res.reward;
    const gift = [r.exp ? `+${r.exp} exp` : null, r.hearts ? `+${r.hearts} ♥` : null].filter(Boolean).join(' · ');
    const bonus = res.entity?.entity;
    this.toast({
      title: `🎁 Daily gift · day ${res.streak}`,
      sub: bonus ? `${gift} · bonus: ${this.name(bonus)}` : gift,
      img: bonus ? this.sprites.url('e', bonus.variantId) : null,
    });
  }

  showWelcomeBack(info) {
    const hrs = Math.floor(info.ms / 3_600_000), mins = Math.floor((info.ms % 3_600_000) / 60_000);
    const extra = [
      info.trainingExp > 0 ? `💪 your team trained: +${fmtNum(info.trainingExp)} exp` : null,
      info.heartsGained > 0 ? `♥ +${info.heartsGained}` : null,
      this.game.questsClaimable() > 0 ? '📜 quest rewards ready' : null,
      this.game.expeditionsReady() > 0 ? `🧭 ${this.game.expeditionsReady()} expedition${this.game.expeditionsReady() > 1 ? 's' : ''} back` : null,
      this.game.dailyStatus().claimable ? '🎁 daily gift ready' : null,
      this.game.canLevelUp() ? '⭐ level up ready' : null,
    ].filter(Boolean).join(' · ');
    this.toast({ title: `Welcome back! Away ${hrs > 0 ? `${hrs}h ` : ''}${mins}m`, sub: extra || null });
  }

  setTankHover(v) {
    if (v === this.hover) return;
    this.hover = v;
    this.hud.classList.toggle('show', v || this.open);
  }

  doLevelUp() {
    const rewards = this.attempt(() => this.game.levelUp());
    if (!rewards) return;
    this.sfx.play('levelUp');
    const lvl = this.game.data.tankLevel;
    this.floorView = this.game.floorCount() - 1;
    const newStage = (this.catalog.theme.stages ?? []).find((st) => st.minLevel === lvl);
    const rookie = rewards.entities[0];
    const props = rewards.decor.map((d) => this.catalog.decorations.get(d.decorId)?.name).filter(Boolean);
    const newRank = [2, 3, 4, 5].find((r) => this.game.rankUnlockLevel(r) === lvl);
    if (newRank) {
      setTimeout(() => {
        this.sfx.play(`win${Math.min(5, newRank + 1)}`);
        this.toast({ title: `🔓 ${this.catalog.rarityLabel(newRank)} unlocked!`, sub: `${this.catalog.rarityLabel(newRank)} characters can now drop from ${this.t('breed')} and ${this.t('merge')}`, color: this.catalog.rarityColor(newRank) }, 'boss');
      }, 900);
    }
    this.toast({
      title: `⭐ Level ${lvl}!${newStage ? ` New floor: ${this.floorLabel(this.game.floorCount() - 1)}` : ''}`,
      sub: [`+${this.game.floorSlots()} slots`, rookie ? `${this.t('basic')} +1` : null, props.length ? props.join(', ') : null].filter(Boolean).join(' · '),
      img: rookie ? this.sprites.url('e', rookie.variantId) : null,
    });
    this.renderPending = true;
  }

  // A new character outside the Recruit/Fusion reel (e.g. crafting): a notice in the world.
  showResult(e, isNew, title) {
    this.sfx.play('result');
    this.toast({
      title: `${isNew ? '✨ New! ' : ''}${title} ${this.name(e)}`,
      sub: `${this.catalog.rarityLabel(e.level)}${e.grade ? ` · ${stars(e.grade)}` : ''} · ${e.placed ? `on ${this.floorLabel(e.floor)}` : 'in inventory'}`,
      img: this.sprites.url('e', e.variantId),
      color: this.catalog.rarityColor(e.level),
    });
  }

  // Short animation over the world: two characters meet for a recruit, or the
  // materials spiral into a burst for a fusion. The result follows.
  playRitual(kind, spriteUrls, done, ms) {
    const r = this.renderer.tankRect();
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const radius = Math.round(Math.min(150, Math.max(60, Math.min(r.w, r.h) * 0.46)));
    const wrap = h('div', { class: `ritual ${kind}` });
    wrap.style.left = `${cx}px`;
    wrap.style.top = `${cy}px`;
    wrap.style.setProperty('--r', `${radius}px`);
    const list = spriteUrls.filter(Boolean).slice(0, 12);
    list.forEach((src, i) => {
      const img = h('img', { class: 'ritual-sprite', src, draggable: 'false' });
      img.style.setProperty('--a', `${Math.round((360 / list.length) * i)}deg`);
      wrap.append(img);
    });
    wrap.append(h('div', { class: 'ritual-flash' }));
    wrap.append(h('div', { class: 'ritual-mark' }, kind === 'recruit' ? '♥' : '✦'));
    this.root.append(wrap);
    this.sfx.play(kind === 'recruit' ? 'levelUp' : 'achievement');
    setTimeout(() => {
      wrap.remove();
      done?.();
    }, ms ?? (kind === 'recruit' ? 1000 : 1250));
  }

  // Case-opening reel (CS:GO style) for Recruit and Fusion: a strip of cards rolled
  // from the real odds spins past a centre line, slows down and lands on the result.
  // `weights` = forecast per rarity (index 0 = rarity 1). Click anywhere to skip.
  // `onLand` runs the moment the reel stops (reveals the entity); the result card then
  // replaces the reel inside the same panel, and Continue closes it.
  playReel(kind, weights, result, onLand, { isNew = false, title = '' } = {}) {
    const cat = this.catalog;
    const CARD = 104, GAP = 6, STEP = CARD + GAP, COUNT = 60, WIN = 50;
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    const rollRarity = () => {
      let r = Math.random() * total;
      for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0 && weights[i] > 0) return i + 1; }
      return weights.findIndex((w) => w > 0) + 1 || 1;
    };
    const randomOf = (rarity) => {
      const pool = cat.byRarity.get(rarity) ?? [];
      const sid = pool[Math.floor(Math.random() * pool.length)];
      return sid ? { rarity, variantId: `${sid}_1_0`, name: cat.species.get(sid).name } : null;
    };
    const items = Array.from({ length: COUNT }, () => randomOf(rollRarity()));
    // a near miss: the rarest possible outcome sits right next to the winner now and then
    const best = weights.map((w, i) => (w > 0 ? i + 1 : 0)).reduce((a, b) => Math.max(a, b), 1);
    if (best > result.level && Math.random() < 0.55) items[WIN + (Math.random() < 0.5 ? 1 : -1)] = randomOf(best);
    items[WIN] = { rarity: result.level, variantId: result.variantId, name: this.name(result), win: true };

    const strip = h('div', { class: 'reel-strip' }, items.map((it) => it && h('div', {
      class: `reel-card${it.win ? ' win' : ''}`, style: { '--rc': cat.rarityColor(it.rarity) },
    },
    h('img', { class: 'sprite', src: this.sprites.url('e', it.variantId), alt: '' }),
    h('span', { class: 'reel-name' }, it.name),
    h('span', { class: 'reel-rank' }, cat.rarityName(it.rarity)))));
    const banner = h('div', { class: 'reel-banner' });
    const box = h('div', { class: 'reel-box' },
      h('div', { class: 'reel-title' }, kind === 'recruit' ? `${this.t('breed')}…` : `${this.t('merge')}…`),
      h('div', { class: 'reel-window' }, strip, h('div', { class: 'reel-line' })),
      banner,
      h('div', { class: 'reel-skip' }, 'Click to skip'));
    const wrap = h('div', { class: 'reel-wrap', 'data-hit': true }, box);
    if (!this.open) this.togglePanel(true);
    this.reelEl = wrap;
    this.panel.append(wrap);

    const winW = box.querySelector('.reel-window').clientWidth;
    const jitter = (Math.random() - 0.5) * CARD * 0.7;
    const target = WIN * STEP + CARD / 2 - winW / 2 + jitter;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = reduce ? 600 : 5600 + Math.random() * 900;
    const ease = (t) => 1 - Math.pow(1 - t, 4.2);
    const t0 = performance.now();
    let lastIdx = -1, lastTick = 0, finished = false;

    const land = () => {
      if (finished) return;
      finished = true;
      strip.style.transform = `translateX(${-target}px)`;
      wrap.classList.add('landed', `r${result.level}`);
      wrap.style.setProperty('--rc', cat.rarityColor(result.level));
      banner.replaceChildren(
        h('b', {}, cat.rarityLabel(result.level)),
        h('span', {}, this.name(result)),
        result.grade ? h('span', { class: 'stars' }, stars(result.grade)) : null);
      this.sfx.play(`win${Math.max(1, Math.min(5, result.level))}`);
      onLand?.();
      setTimeout(showCard, result.level >= 4 ? 1500 : 1000);
    };
    // The result card, shown in place of the reel.
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      wrap.classList.add('out');
      setTimeout(() => { wrap.remove(); this.reelEl = null; this.renderPending = true; }, 260);
    };
    const showCard = () => {
      if (closed) return;
      const e = this.game.entity(result.id) ?? result;
      const card = h('div', { class: 'reel-result' },
        h('div', { class: 'reel-title' }, title),
        h('div', { class: 'result-sprite' }, this.img(e, 'sprite huge'), isNew ? h('span', { class: 'new' }, 'New') : null),
        h('div', { class: 'result-name' }, this.name(e)),
        this.series(e) ? h('div', { class: 'muted', style: { 'font-size': '12px' } }, this.series(e)) : null,
        h('div', { class: 'result-meta' },
          h('span', { class: 'fc-name', style: { '--rc': cat.rarityColor(e.level) } }, cat.rarityLabel(e.level)),
          e.grade ? h('span', { class: 'pill' }, h('b', {}, stars(e.grade))) : null,
          h('span', { class: 'pill' }, e.placed ? `In the ${this.t('tank').toLowerCase()}` : 'In inventory')),
        h('button', { class: 'btn primary reel-continue', 'data-tip': 'Back to the menu', onClick: (ev) => { ev.stopPropagation(); this.sfx.play('click'); close(); } }, 'Continue'));
      wrap.classList.add('result');
      box.replaceChildren(card);
      this.sfx.play('result');
    };
    const frame = (now) => {
      if (finished) return;
      const t = Math.min(1, (now - t0) / duration);
      const x = target * ease(t);
      strip.style.transform = `translateX(${-x}px)`;
      const idx = Math.floor((x + winW / 2) / STEP);
      if (idx !== lastIdx) {
        lastIdx = idx;
        if (now - lastTick > 28) { lastTick = now; this.sfx.tick(0.6 + t * 0.6); }
      }
      if (t >= 1) land(); else requestAnimationFrame(frame);
    };
    wrap.addEventListener('mousedown', (ev) => {
      ev.stopPropagation();
      if (!finished) land();                         // skip the spin
      else if (!wrap.classList.contains('result')) showCard(); // skip the landing pause
    });
    requestAnimationFrame(frame);
  }

  // Horizontal slot on the free side of the tower for something up to `maxW` wide
  // (null when that side is too narrow, e.g. a manually enlarged tower).
  besideTower(maxW, r = this.renderer.tankRect(), minW = 440) {
    const GAP = 14;
    const { side, room } = this.renderer.freeSide(r);
    const w = Math.min(maxW, room - GAP - 8);
    if (w < minW) return null;
    return { side, w, x: side === 'right' ? r.x + r.w + GAP : r.x - GAP - w };
  }

  // ---------- panel ----------
  togglePanel(force) {
    this.closeDropdown();
    this.open = force ?? !this.open;
    this.panel.classList.toggle('hidden', !this.open);
    this.hud.classList.toggle('show', this.open || this.hover);
    this.sfx.play(this.open ? 'open' : 'close');
    this.renderPending = true;
    this.hideTip?.();
    if (!this.open) { this.panelHovered = false; this.clearHighlights(); }
  }

  // Clicking the tab you are already on goes back to its main page (Book character page,
  // open inspectors, search filters stay) and scrolls to the top, like a home button.
  openTab(tab) {
    if (tab === this.tab) this.backToTabHome();
    this.copyPick = null;
    this.tab = tab;
    this.renderPending = true;
    this.hideTip?.();
    this.sfx.play('tab');
  }

  backToTabHome() {
    this.collectionSpecies = null;
    this.selectedId = null;
    this.selectedDecor = null;
    this.renderedTab = null; // full redraw from the top
  }

  clearHighlights() {
    this.renderer.highlightIds.clear();
  }

  renderPanel() {
    const need = this.game.balance.merge.materialCount;
    // Play (where you spend most time) first, then progress, then the notebook's back pages.
    const tabs = [
      ['tank', this.t('tank'), 'world', 'Your floors: who lives where, Auto-arrange, crew bonds'],
      ['breed', this.t('breed'), 'recruit', 'Pair two characters to make a new one'],
      ['merge', this.t('merge'), 'fusion', `Combine ${need} characters into one rarer one`],
      ['expeditions', 'Explore', 'compass', 'Expeditions: send characters who are not on a floor on timed missions for exp and loot'],
      ['dungeon', 'Depths', 'gate', 'Rift Depths: a dungeon climb. Pick doors, push your luck, retreat with the loot'],
      '|',
      ['quests', 'Quests', 'quest', 'Daily gift, daily quests, power and Reincarnation'],
      ['collection', this.t('collection'), 'book', 'Every character, skin, boss, hidden bond and achievement you found'],
      ['shop', 'Shop', 'bag', 'Spend memory shards and festival tokens: missing skins, keys, tickets'],
      '|end',
      ['saves', 'Saves', 'save', 'Save and load your 6 game files'],
      ['settings', 'Settings', 'sliders', 'Desktop and world options'],
    ];
    const scroll = this.panel.querySelector('.panel-body')?.scrollTop ?? 0;
    const focused = document.activeElement?.dataset?.search;
    const caret = focused ? document.activeElement.selectionStart : 0;
    const body = h('div', { class: 'panel-body' }, this[`tab_${this.tab}`]());
    // The panel re-renders on a timer and on every game event (someone eating, a heart refilling).
    // Swapping in identical markup would recreate the element under the cursor, and Chromium then
    // replays its hover transition: skip the swap when nothing visible changed.
    const sig = `${this.tab}|${this.game.data.tankLevel}|${body.innerHTML}`;
    if (sig === this.lastSig && this.panel.querySelector('.panel-body')) return;
    this.lastSig = sig;
    // Something did change: swap without replaying hover transitions, and keep looping
    // animations (claim glow, SS shimmer) on the same phase instead of restarting them.
    this.panel.style.setProperty('--anim-t', `${(performance.now() / 1000).toFixed(3)}s`);
    this.panel.classList.add('settling');
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.panel.classList.remove('settling'), 220);
    const next = h('div', {},
      h('div', { class: 'panel-top' },
        h('div', { class: 'brand' },
          h('img', { class: 'brand-mark', src: 'src/assets/icon.png', alt: '' }),
          h('span', { class: 'brand-name', html: 'ISEKAI <b>DESK</b>' })),
        h('span', { class: 'spacer' }),
        h('span', { class: 'top-note' }, `${this.t('tank')} · Lv ${this.game.data.tankLevel}`),
        h('button', { class: 'icon-btn', 'data-tip': 'Close the menu  ·  Esc', 'aria-label': 'Close menu', onClick: () => this.togglePanel(false) }, icon('close'))),
      h('div', { class: 'panel-main' },
        h('nav', { class: 'rail', 'aria-label': 'Menu sections' }, tabs.map((tab, i) => {
          if (typeof tab === 'string') return h('div', { class: `rail-sep${tab === '|end' ? ' rail-end' : ''}`, role: 'separator' });
          const [id, label, ic, tip] = tab;
          return h('button', {
            class: `rail-item${this.tab === id ? ' active' : ''}`,
            'data-tip': `${tip}\nShortcut: ${'1234567890'[this.railTabs().indexOf(id)] ?? ''}`,
            'data-tip-side': 'right',
            'aria-current': this.tab === id ? 'page' : null,
            onClick: () => this.openTab(id),
          }, icon(ic), h('span', {}, label));
        })),
        body));
    this.reelEl?.remove(); // a running Recruit/Fusion reel survives re-renders (re-added below)
    const sameTab = this.renderedTab === this.tab && this.panel.querySelector('.panel-body');
    this.renderedTab = this.tab;
    if (sameTab) patchChildren(this.panel, next); // live update: only what changed is replaced
    else this.panel.replaceChildren(...next.childNodes);
    if (this.reelEl) this.panel.append(this.reelEl);
    const live = this.panel.querySelector('.panel-body');
    if (!sameTab) live.scrollTop = 0;
    else if (live.scrollTop !== scroll) live.scrollTop = scroll;
    if (focused && document.activeElement?.dataset?.search !== focused) {
      const input = live.querySelector(`[data-search="${focused}"]`);
      if (input) { input.focus(); input.setSelectionRange(caret, caret); }
    }
  }

  // ----- World tab -----
  // Layout, top to bottom: level bar, floor picker, the chosen floor's slots, then one list
  // of everything you own where each card has a single action for the chosen floor
  // (Place / Move here / Remove). Clicking a card or a slot opens the inspector at the bottom.
  tab_tank() {
    const g = this.game;
    const p = g.expProgress();
    const floor = this.currentFloor();
    const stages = this.catalog.theme.stages ?? [];
    const stage = stages[floor];
    const sel = this.selectedId && g.entity(this.selectedId);
    const selDecor = !sel && this.selectedDecor ? g.data.decor.find((d) => d.id === this.selectedDecor) : null;
    this.renderer.highlightIds = new Set(sel ? [sel.id] : []);
    this.renderer.highlightDecor = selDecor?.id ?? null;
    this.renderer.highlightFloor = floor;
    const slots = g.floorSlots();
    const onFloor = g.entitiesOnFloor(floor).filter((e) => !this.isHidden(e));
    const full = onFloor.length >= slots;
    const select = (e) => { this.selectedId = e.id === this.selectedId ? null : e.id; this.selectedDecor = null; this.renderPending = true; };
    const selectProp = (d) => { this.selectedDecor = d.id === this.selectedDecor ? null : d.id; this.selectedId = null; this.renderPending = true; };
    // Props: same Place / Move / Remove journey, but they take no character slot.
    const placeProp = (d) => this.attempt(() => { g.placeDecor(d.id, floor); this.renderer.scrollToFloor(floor); this.sfx.play('place'); });
    const removeProp = (d) => { g.removeDecor(d.id); this.sfx.play('place'); };
    const propsHere = g.data.decor.filter((d) => d.placed && (d.floor ?? 0) === floor);
    const placeHere = (e) => this.attempt(() => {
      if (e.placed) g.moveToFloor(e.id, floor); else g.place(e.id, floor);
      this.renderer.scrollToFloor(floor);
      this.sfx.play('place');
    });
    const remove = (e) => { g.unplace(e.id); this.sfx.play('place'); };

    // ----- level bar -----
    const nextStage = stages.find((st) => st.minLevel === g.data.tankLevel + 1);
    const pct = p.isMax ? 100 : Math.min(100, (p.current / p.need) * 100);
    const levelBar = h('div', { class: 'lvl' },
      h('div', { class: 'lvl-main' },
        h('div', { class: 'lvl-top' },
          h('b', {}, `Level ${g.data.tankLevel}`),
          h('span', {}, p.isMax ? 'Max level' : `${fmtNum(p.current)} / ${fmtNum(p.need)} exp`)),
        h('div', { class: 'lvl-bar' }, h('i', { style: { width: `${pct}%` } })),
        h('div', { class: 'lvl-next' }, p.isMax ? 'Every floor is built.' : nextStage ? `Next: floor ${g.floorCount() + 1} · ${nextStage.name}` : '')),
      g.canLevelUp() ? h('button', { class: 'btn primary', 'data-tip': `Build floor ${g.floorCount() + 1}${nextStage ? `: ${nextStage.name}` : ''}`, onClick: () => this.doLevelUp() }, icon('spark'), 'Level up') : null);

    // ----- floor picker: one button per floor, top floor first like the tower -----
    const picker = h('div', { class: 'fpick', role: 'tablist' },
      stages.slice(0, g.floorCount()).map((st, f) => {
        const used = g.entitiesOnFloor(f).length;
        return h('button', {
          class: `fpick-btn${f === floor ? ' on' : ''}`,
          style: { '--fc': st.environment?.frameLight ?? 'var(--info)' },
          'aria-pressed': f === floor ? 'true' : 'false',
          'data-tip': `${st.name}${st.anime ? ` (${st.anime})` : ''} · ${used}/${slots}`,
          onClick: () => this.selectFloor(f),
        }, h('b', {}, `${f + 1}F`), h('small', { class: used >= slots ? 'full' : '' }, `${used}/${slots}`));
      }).reverse(),
      g.floorCount() < stages.length ? h('span', { class: 'fpick-lock', 'data-tip': `Floor ${g.floorCount() + 1} unlocks at level ${stages[g.floorCount()].minLevel}` }, icon('lock'), `${g.floorCount() + 1}F`) : null);

    // ----- the chosen floor and its slots -----
    const floorBox = h('section', { class: 'floor-box', style: { '--fc': stage?.environment?.frameLight ?? 'var(--info)' } },
      h('div', { class: 'floor-head' },
        h('div', {},
          h('div', { class: 'floor-title' }, this.floorLabel(floor)),
          stage?.anime ? h('div', { class: 'floor-sub' }, stage.anime) : null),
        h('span', { class: `floor-cap${full ? ' full' : ''}` }, `${onFloor.length} / ${slots}`)),
      h('div', { class: 'fslots' }, Array.from({ length: slots }, (_, i) => {
        const e = onFloor[i];
        if (!e) {
          return h('div', { class: 'fslot empty', 'data-tip': 'Empty slot: press Place on a card below' }, icon('plus'), h('span', {}, 'Empty'));
        }
        const away = e.away ? g.data.expeditions.find((x) => x.id === e.away) : null;
        const awayLeft = away ? Math.max(0, (away.end - g.now()) / 1000) : 0;
        return h('div', {
          class: `fslot${e.id === this.selectedId ? ' selected' : ''}${away ? ' away' : ''}`,
          'data-key': e.id,
          style: { '--rc': this.catalog.rarityColor(e.level) },
          'data-tip': away
            ? `${this.name(e)} · away on an expedition to ${stages[away.dest]?.name ?? 'another world'}\nThis cell is kept for them: back ${awayLeft > 0 ? `in ${fmtTime(awayLeft)}` : 'now, claim it in Explore'}`
            : `${this.name(e)} · click for details${g.powerMult(e) > 1 ? `\nPower ×${g.powerMult(e).toFixed(2)}: ${this.boostText(e)}` : ''}`,
          onClick: () => select(e),
        },
        g.powerMult(e) > 1 ? h('span', { class: `fslot-boost${g.isHomeTurf(e) ? ' home' : ''}` }, `×${g.powerMult(e).toFixed(1)}`) : null,
        h('div', { class: 'fslot-art' },
          this.img(e),
          away ? h('div', { class: 'card-cd away' }, icon('compass'), h('span', null, awayLeft > 0 ? fmtTime(awayLeft) : 'Back!')) : null),
        h('span', { class: 'fslot-name' }, away ? 'Away' : this.name(e)),
        h('button', {
          class: 'fslot-x', 'aria-label': `Remove ${this.name(e)}`, 'data-tip': 'Remove from this floor (back to your inventory)',
          onClick: (ev) => { ev.stopPropagation(); remove(e); },
        }, icon('close')));
      })),
      h('div', { class: 'fprops' },
        h('span', { class: 'fprops-k' }, this.t('decors')),
        propsHere.length
          ? propsHere.map((d) => h('div', {
            class: `fprop${d.id === this.selectedDecor ? ' selected' : ''}`,
            'data-key': d.id,
            'data-tip': `${this.decorName(d)} · click for details`,
            onClick: () => selectProp(d),
          },
          h('img', { class: 'sprite', src: this.sprites.url('d', d.decorId), alt: '' }),
          h('button', {
            class: 'fslot-x', 'aria-label': `Remove ${this.decorName(d)}`, 'data-tip': 'Remove from this floor',
            onClick: (ev) => { ev.stopPropagation(); removeProp(d); },
          }, icon('close'))))
          : h('span', { class: 'fprops-none' }, 'None yet: open the Props list below')),
      this.bondStrip(floor));

    // ----- what you own (characters / rookies / props) -----
    const view = this.worldView ?? 'characters';
    const characterList = this.sortedEntities((e) => !g.isBasic(e));
    const rookieList = this.sortedEntities((e) => g.isBasic(e));
    const tabBtn = (id, label, count) => h('button', {
      class: `seg-btn${view === id ? ' on' : ''}`,
      'aria-pressed': view === id ? 'true' : 'false',
      onClick: () => { this.worldView = id; this.sfx.play('click'); this.renderPending = true; },
    }, label, h('b', {}, count));

    let content;
    if (view === 'props') {
      const here = `${floor + 1}F`;
      const placedCount = g.data.decor.filter((d) => d.placed).length;
      content = [
        h('p', { class: 'hint' }, `${placedCount} of ${g.data.decor.length} placed. Props take no slots. Drag them in the world to move them around.`),
        g.data.decor.length
          ? h('div', { class: 'grid' }, g.data.decor.map((d) => this.propCard(d, {
            selected: d.id === this.selectedDecor,
            onClick: () => selectProp(d),
            action: d.placed && (d.floor ?? 0) === floor
              ? { label: 'Remove', kind: 'ghost', tip: 'Take off this floor', run: () => removeProp(d) }
              : d.placed
                ? { label: `Move to ${here}`, tip: `Move from ${(d.floor ?? 0) + 1}F to ${here}`, run: () => placeProp(d) }
                : { label: `Place on ${here}`, kind: 'primary', tip: `Put on ${this.floorLabel(floor)}`, run: () => placeProp(d) },
          })))
          : h('p', { class: 'empty-note' }, `No ${this.t('decors').toLowerCase()} yet. Level up to unlock them.`),
      ];
    } else {
      const rookies = view === 'rookies';
      const all = rookies ? rookieList : characterList;
      const found = this.applyQuery(all, view);
      const here = `${floor + 1}F`;
      const cardFor = (e) => this.card(e, {
        selected: e.id === this.selectedId,
        note: this.breedUsesLeft(e) == null ? null : `${this.breedUsesLeft(e)}/${e.breedMax} ${this.t('breed').toLowerCase()}s left`,
        onClick: () => select(e),
        action: e.away
          ? { label: 'Away', kind: 'ghost', tip: 'On an expedition: see the Expeditions tab', run: () => this.openTab('expeditions') }
          : e.placed && e.floor === floor
          ? { label: 'Remove', kind: 'ghost', tip: 'Take off this floor', run: () => remove(e) }
          : e.placed
            ? { label: `Move to ${here}`, tip: `Move from ${e.floor + 1}F to ${here}`, run: () => placeHere(e), disabled: full }
            : { label: `Place on ${here}`, kind: 'primary', tip: `Put on ${this.floorLabel(floor)}`, run: () => placeHere(e), disabled: full },
      });
      const extras = g.releasableIds({ maxRarity: 2, includeFresh: true }).filter((id) => g.isBasic(g.entity(id)) === rookies);
      content = [
        this.queryBar(view, all.length, found.length),
        extras.length ? h('div', { class: 'bulk-row' },
          h('span', { class: 'hint' }, rookies
            ? `${extras.length} extra ${this.t('basic').toLowerCase()}${extras.length > 1 ? 's' : ''} (one of each look is kept)`
            : `${extras.length} spare cop${extras.length > 1 ? 'ies' : 'y'} of ${this.catalog.rarityName(1)}–${this.catalog.rarityName(2)} ${this.t('entities').toLowerCase()} you already own (one of each skin is kept; placed and locked ones never go)`),
          this.releaseButton(extras, { label: `Send ${extras.length} home`, tip: `+${fmtNum(g.releaseExp(extras))} exp · frees roster space (${g.data.entities.length}/${g.balance.entityMaxCount})` })) : null,
        rookies ? h('p', { class: 'hint' }, `Rookies eat ${this.t('food').toLowerCase()} to grow. Two grown rookies can ${this.t('breed').toLowerCase()} a new character.`) : null,
        full ? h('p', { class: 'hint warn' }, `${here} is full. Remove someone or pick another floor.`) : null,
        this.pagedGrid(found, view, cardFor, rookies
          ? `No ${this.t('basic').toLowerCase()}s.`
          : `No ${this.t('entities').toLowerCase()} yet. ${this.t('breed')} two grown ${this.t('basic')}s to get your first one.`),
      ];
    }

    return [
      levelBar,
      stages.length > 1 ? picker : null,
      this.arrangeBar(),
      floorBox,
      h('div', { class: 'seg', role: 'tablist' },
        tabBtn('characters', this.t('entities'), characterList.length),
        tabBtn('rookies', `${this.t('basic')}s`, rookieList.length),
        tabBtn('props', this.t('decors'), g.data.decor.length)),
      content,
      sel ? h('div', { class: 'insp-dock' }, this.inspector(sel, floor, { placeHere, remove })) : null,
      selDecor ? h('div', { class: 'insp-dock' }, this.propInspector(selDecor, floor, { placeProp, removeProp })) : null,
    ];
  }

  // Auto-arrange: one click puts the strongest line-up on every floor (Home Turf + crew bonds),
  // with an Undo for a few seconds afterwards.
  arrangeBar() {
    const g = this.game;
    const undo = this.arrangeUndo && this.arrangeUndo.until > performance.now() ? this.arrangeUndo : null;
    const arrange = () => {
      const before = g.placedPower();
      const r = g.autoArrange();
      const after = g.placedPower();
      this.selectedId = null;
      if (after <= before + 1e-6) {
        this.sfx.play('click');
        this.toast('Already the strongest line-up for your floors.');
        return;
      }
      this.arrangeUndo = { previous: r.previous, until: performance.now() + 15000 };
      this.sfx.play('achievement');
      this.toast({ title: `⚔ Team power ${fmtNum(before)} → ${fmtNum(after)}`, sub: 'Everyone is on the floor where they are strongest. Undo for 15 s.', color: 'var(--act)' });
      setTimeout(() => { this.renderPending = true; }, 15100); // hide the Undo button again
    };
    return h('div', { class: 'arrange-bar' },
      h('button', {
        class: 'btn small primary',
        'data-tip': 'Put your strongest characters where they score most: on their home world (Home Turf) and next to their crew.\nCharacters away on expeditions and growing Rookies keep their cells.',
        onClick: arrange,
      }, icon('spark'), 'Auto-arrange'),
      undo ? h('button', {
        class: 'btn small ghost', 'data-tip': 'Put everyone back where they were',
        onClick: () => { g.restoreArrangement(undo.previous); this.arrangeUndo = null; this.sfx.play('place'); this.toast('Line-up restored'); },
      }, icon('arrowLeft'), 'Undo') : null,
      h('span', { class: 'arrange-power', 'data-tip': 'Total power of everyone placed, with Home Turf and crew bonds' }, 'Team power ', h('b', {}, fmtNum(g.placedPower()))));
  }

  // Two clicks to send characters home (no popup): the first arms the button, the second confirms.
  releaseButton(ids, { label, tip, after }) {
    const key = ids.join(',');
    const armed = this.releaseArmed?.key === key && this.releaseArmed.until > performance.now();
    return h('button', {
      class: `btn ${armed ? 'danger' : 'ghost'}`,
      'data-tip': armed ? 'Click again: they leave your roster for good (the Book keeps the skin)' : tip,
      onClick: () => {
        if (!armed) { this.releaseArmed = { key, until: performance.now() + 4000 }; this.sfx.play('click'); this.renderPending = true; return; }
        this.releaseArmed = null;
        const r = this.attempt(() => this.game.release(ids));
        if (!r) return;
        after?.();
        this.sfx.play('place');
        this.toast(`🏠 ${r.count} sent home · +${fmtNum(r.exp)} exp${r.shards ? ` · +${fmtNum(r.shards)} shards` : ''}`);
        this.renderPending = true;
      },
    }, icon('home'), armed ? 'Confirm: send home' : label);
  }

  // Details of the selected character: who it is on top, what you can do with it below.
  inspector(sel, floor, { placeHere, remove }) {
    const g = this.game;
    const meta = [
      this.catalog.rarityLabel(sel.level),
      sel.grade ? stars(sel.grade) : null,
      this.series(sel),
      this.variantNo(sel),
    ].filter(Boolean).join('  ·  ');
    const status = g.isBasic(sel)
      ? (sel.growth < g.balance.growth.max ? `Growing ${sel.growth}/${g.balance.growth.max}` : 'Fully grown')
      : `${Math.max(0, sel.breedMax - sel.breedCount)} ${this.t('breed').toLowerCase()}s left`;
    const here = `${floor + 1}F`;
    return h('div', { class: 'inspector', style: { '--rc': this.catalog.rarityColor(sel.level) } },
      h('div', { class: 'insp-top' },
        h('div', { class: 'insp-portrait' }, this.img(sel, 'sprite big')),
        h('div', { class: 'insp-main' },
          h('div', { class: 'insp-name' }, this.name(sel)),
          h('div', { class: 'insp-meta' }, meta),
          h('div', { class: 'insp-sub' }, `${sel.away ? 'Away on an expedition' : sel.placed ? `On ${this.floorLabel(sel.floor)}` : 'Not placed'} · ${status}`),
          g.isBasic(sel) ? null : h('div', { class: 'insp-power' },
            h('span', {}, 'Power ', h('b', {}, String(Math.round(g.powerOn(sel) * 10) / 10))),
            g.powerMult(sel) > 1 ? h('span', { class: 'boost' }, this.boostText(sel)) : null,
            (() => {
              const hf = this.homeFloorOf(sel);
              if (hf < 0) return h('span', { class: 'muted' }, 'No home world in this tower');
              if (sel.placed && sel.floor === hf) return null;
              return h('span', { class: 'muted' }, hf < g.floorCount() ? `Home Turf on ${hf + 1}F: ×${g.balance.bonds?.homeTurfMult ?? 1}` : `Home world ${this.catalog.theme.stages[hf].name} opens at level ${this.catalog.theme.stages[hf].minLevel}`);
            })()),
          this.copyCount(sel) > 1 ? h('div', { class: 'insp-dup' }, `You own ${this.copyCount(sel)} of this skin: the extra ${this.copyCount(sel) - 1 > 1 ? 'copies are' : 'copy is'} free to use in ${this.t('merge')}.`) : null),
        h('button', { class: 'icon-btn', 'aria-label': 'Close details', 'data-tip': 'Close', onClick: () => { this.selectedId = null; this.renderPending = true; } }, icon('close'))),
      h('div', { class: 'insp-actions' },
        sel.away
          ? h('button', { class: 'btn', onClick: () => this.openTab('expeditions') }, icon('compass'), 'Expedition')
          : sel.placed && sel.floor === floor
          ? h('button', { class: 'btn', onClick: () => remove(sel) }, icon('recall'), 'Remove')
          : h('button', { class: 'btn primary', onClick: () => placeHere(sel) }, icon('place'), sel.placed ? `Move to ${here}` : `Place on ${here}`),
        h('button', {
          class: 'btn ghost', 'data-tip': sel.locked ? 'Unlock: it can be used in Fusion, Recruit and Send home again' : 'Lock: protect it from Fusion, Recruit and Send home',
          onClick: () => { g.toggleLock(sel.id); this.sfx.play('click'); },
        }, icon(sel.locked ? 'unlock' : 'lock'), sel.locked ? 'Unlock' : 'Lock'),
        sel.locked || sel.away ? null : this.releaseButton([sel.id], { label: 'Send home', tip: `Send back to its world for +${fmtNum(g.releaseExp([sel.id]))} exp. The Book keeps every skin you found.`, after: () => { this.selectedId = null; } }),
        h('input', {
          type: 'text', class: 'rename', placeholder: 'Nickname…', maxlength: 24, value: sel.nickname ?? '', 'aria-label': 'Nickname',
          'data-tip': 'Type a nickname, then press Enter',
          onKeydown: (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') { g.rename(sel.id, ev.target.value); ev.target.blur(); this.sfx.play('place'); this.toast(ev.target.value.trim() ? `Renamed to ${ev.target.value.trim()}` : 'Nickname removed'); } },
          onChange: (ev) => g.rename(sel.id, ev.target.value),
        })));
  }

  decorName(d) {
    return this.catalog.decorations.get(d.decorId)?.name ?? d.decorId;
  }

  // Same look and single action as a character card.
  propCard(d, { onClick, selected, action }) {
    return h('div', {
      class: `card prop-card${selected ? ' selected' : ''}`,
      'data-key': d.id,
      'data-tip': `${this.decorName(d)}\n${d.placed ? `On ${this.floorLabel(d.floor ?? 0)}` : 'Not placed'}`,
      onClick: () => { this.sfx.play('click'); onClick(); },
    },
    h('div', { class: 'badges' }, d.placed ? h('span', { class: 'b-placed' }, '●') : null),
    h('div', { class: 'card-portrait' }, h('img', { class: 'sprite', src: this.sprites.url('d', d.decorId), alt: '' })),
    h('div', { class: 'card-name' }, this.decorName(d)),
    d.placed ? h('div', { class: 'note' }, `On ${(d.floor ?? 0) + 1}F`) : null,
    h('button', {
      class: `card-act${action.kind ? ` ${action.kind}` : ''}`,
      'data-tip': action.tip ?? null,
      onClick: (ev) => { ev.stopPropagation(); action.run(); },
    }, action.label));
  }

  // Same layout as the character inspector.
  propInspector(d, floor, { placeProp, removeProp }) {
    const g = this.game;
    const here = `${floor + 1}F`;
    return h('div', { class: 'inspector' },
      h('div', { class: 'insp-top' },
        h('div', { class: 'insp-portrait' }, h('img', { class: 'sprite big', src: this.sprites.url('d', d.decorId), alt: '' })),
        h('div', { class: 'insp-main' },
          h('div', { class: 'insp-name' }, this.decorName(d)),
          h('div', { class: 'insp-meta' }, this.t('decor')),
          h('div', { class: 'insp-sub' }, d.placed ? `On ${this.floorLabel(d.floor ?? 0)} · drag it in the world to move it` : 'Not placed')),
        h('button', { class: 'icon-btn', 'aria-label': 'Close details', 'data-tip': 'Close', onClick: () => { this.selectedDecor = null; this.renderPending = true; } }, icon('close'))),
      h('div', { class: 'insp-actions' },
        d.placed && (d.floor ?? 0) === floor
          ? h('button', { class: 'btn', onClick: () => removeProp(d) }, icon('recall'), 'Remove')
          : h('button', { class: 'btn primary', onClick: () => placeProp(d) }, icon('place'), d.placed ? `Move to ${here}` : `Place on ${here}`),
        h('button', { class: 'btn ghost', 'data-tip': 'Flip left / right', onClick: () => { g.updateDecor(d.id, { flip: !d.flip }); this.sfx.play('click'); } }, icon('flip'), 'Flip')));
  }

  // ----- Collection tab -----
  tab_collection() {
    const g = this.game;
    const c = g.data.collection;
    const all = [...this.catalog.species.values()].filter((s) => !s.basic);
    const found = all.filter((s) => c.species[s.id]).length;
    const totalVariants = all.reduce((n, s) => n + s.variants.length, 0);
    const foundVariants = all.reduce((n, s) => n + s.variants.filter((v) => c.variants[v.id]).length, 0);

    if (this.collectionSpecies) {
      const s = this.catalog.species.get(this.collectionSpecies);
      const rows = [5, 4, 3, 2, 1].map((grade) => {
        const list = s.variants.filter((v) => v.grade === grade);
        if (!list.length) return null;
        return h('div', { class: 'variant-row' },
          h('span', { class: 'stars' }, stars(grade)),
          list.map((v) => {
            const count = g.data.entities.filter((e) => e.variantId === v.id).length;
            return h('div', {
              class: `variant-skin${count ? ' owned' : ''}`,
              'data-key': v.id,
              onClick: count ? () => { this.copyPick = { scope: 'book', variantId: v.id }; this.sfx.play('click'); this.renderPending = true; } : null,
            },
              h('img', {
                class: `sprite${c.variants[v.id] ? '' : ' unknown'}`,
                src: this.sprites.url('e', v.id),
                'data-tip': c.variants[v.id] ? `${s.name} · ${stars(grade)}${count ? `\nYou own ${count} of this skin` : ''}` : 'Not found yet',
              }),
              count > 0 ? h('span', { class: 'b-dup' }, `×${count}`) : null);
          }));
      });
      return [
        h('div', { class: 'detail-head' },
          h('button', { class: 'btn small', 'data-tip': 'Back to the whole book  ·  or click Book in the rail', 'aria-label': `Back to ${this.t('collection')}`, onClick: () => { this.collectionSpecies = null; this.renderedTab = null; this.sfx.play('click'); this.renderPending = true; } }, icon('arrowLeft'), this.t('collection')),
          h('div', {},
            h('h2', { class: 'page-title' }, s.name),
            h('p', { class: 'page-sub' }, `${this.catalog.rarityLabel(s.rarity)}${s.anime ? ` · ${s.anime}` : ''}${s.large ? ' · Large' : ''}`))),
        h('div', { class: 'variants' }, rows),
        this.copySheet('book', new Map(s.variants.map((v) => [v.id, g.data.entities.filter((e) => e.variantId === v.id)])), (e) => this.card(e, {
          onClick: () => this.showInWorld(e),
          action: { label: 'Show in World', tip: e.placed ? `Open ${this.floorLabel(e.floor)} with it selected` : 'Open the World tab with it selected', run: () => this.showInWorld(e) },
        }), { min: 1, title: `Your copies · ${s.name} ${stars(this.catalog.variants.get(this.copyPick?.variantId)?.grade ?? 0)}` }),
      ];
    }

    const byRarity = [];
    for (let r = 1; r <= MAX_RARITY; r++) {
      const list = all.filter((s) => s.rarity === r);
      if (!list.length) continue;
      const knownCount = list.filter((s) => c.species[s.id]).length;
      byRarity.push(h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'fc-name', style: { '--rc': this.catalog.rarityColor(r) } }, this.catalog.rarityName(r)), h('span', { class: 'sec-title' }, this.catalog.rarityLabel(r)),
          h('span', { class: 'sec-note' }, `${knownCount} / ${list.length}`),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'grid' }, list.map((s) => {
          const known = c.species[s.id];
          const nv = s.variants.filter((v) => c.variants[v.id]).length;
          return h('div', {
            class: `card${known ? '' : ' dim'}`,
            style: { '--rc': this.catalog.rarityColor(r) },
            'data-tip': known ? `${s.name}${s.anime ? `\n${s.anime}` : ''}\n${nv} of ${s.variants.length} variants` : 'Not discovered yet',
            onClick: () => { this.collectionSpecies = s.id; this.renderPending = true; this.sfx.play('click'); },
          },
          h('img', { class: `sprite${known ? '' : ' unknown'}`, src: this.sprites.url('e', s.variants[0].id) }),
          h('div', { class: 'card-name' }, known ? s.name : '???'),
          h('div', { class: 'note' }, `${nv}/${s.variants.length}`));
        }))));
    }
    const unlocked = g.data.achievements.unlocked.length;
    const ach = g.balance.achievements.map((a) => {
      const done = g.data.achievements.unlocked.includes(`${a.type}_${a.value}`);
      return h('div', { class: `ach${done ? ' done' : ''}`, 'data-tip': this.achievementName(a) },
        icon(done ? 'check' : 'dot'),
        h('span', {}, this.achievementName(a)),
        h('small', {}, `${Math.min(g.data.achievements.counts[a.type] ?? 0, a.value)}/${a.value}`));
    });
    const pct = Math.floor((foundVariants / totalVariants) * 100);
    return [
      this.pageHead(this.t('collection'), `${found} of ${all.length} species · ${foundVariants} of ${totalVariants} variants found`),
      h('div', { class: 'stats' },
        this.stat('Species', `${found}/${all.length}`, null, 'var(--info)'),
        this.stat('Variants', `${foundVariants}/${totalVariants}`, null, 'var(--accent)'),
        this.stat('Complete', pct, '%', 'var(--rose)')),
      h('div', { class: 'progress' }, h('i', { style: { width: `${pct}%` } })),
      byRarity,
      this.bestiary(),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'Achievements'),
          h('span', { class: 'sec-note' }, `${unlocked} / ${g.balance.achievements.length}`),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'ach-list' }, ach)),
    ];
  }

  // Rift Bestiary: every world's boss, a silhouette until you beat it.
  bestiary() {
    const g = this.game;
    const log = g.data.bossLog ?? {};
    const stages = this.catalog.theme.stages ?? [];
    this.bossImgs ??= new Map();
    const img = (def, known) => {
      const key = `${def.id}:${known}`;
      if (!this.bossImgs.has(key)) {
        const c = bossFrame(def, { frame: 0 });
        this.bossImgs.set(key, (known ? c : bossTint(c, '#140c1e')).toDataURL());
      }
      return this.bossImgs.get(key);
    };
    const beaten = stages.filter((st) => log[bossForStage(st.id).id]?.wins).length;
    return h('section', { class: 'sec' },
      h('div', { class: 'sec-head' },
        h('span', { class: 'sec-title' }, 'Rift Bestiary'),
        h('span', { class: 'sec-note' }, `${beaten} / ${stages.length}`),
        h('span', { class: 'sec-rule' })),
      h('div', { class: 'grid bestiary' }, stages.map((st, i) => {
        const def = bossForStage(st.id);
        const rec = log[def.id];
        const known = !!rec?.wins;
        const tip = known
          ? `${def.name} · ${def.title}\n${def.anime} · ${st.name}\nWins ${rec.wins}${rec.elite ? ` (${rec.elite} elite)` : ''} · best ${rec.best}s · rank ${rec.bestGrade}\nSpecial: ${def.attackName}`
          : `Appears on ${i + 1}F · ${st.name}\nBeat it once for a bonus summon ticket`;
        return h('div', { class: `card boss-card${known ? '' : ' dim'}`, style: { '--rc': def.color }, 'data-tip': tip },
          known ? h('span', { class: 'boss-grade' }, rec.bestGrade) : null,
          h('img', { class: 'sprite boss-sprite', src: img(def, known), draggable: 'false', alt: '' }),
          h('div', { class: 'card-name' }, known ? def.name : '???'),
          h('div', { class: 'note' }, known ? `${rec.wins}× · ${rec.best}s` : st.anime ?? ''));
      })));
  }

  // Jump from anywhere (the Book) to this exact copy in the World tab.
  showInWorld(e) {
    this.copyPick = null;
    this.collectionSpecies = null;
    this.tab = 'tank';
    this.renderedTab = null;
    this.selectedId = e.id;
    this.selectedDecor = null;
    this.worldView = this.game.isBasic(e) ? 'rookies' : 'characters';
    if (e.placed) { this.floorView = e.floor; this.renderer.scrollToFloor(e.floor); }
    this.sfx.play('tab');
    this.renderPending = true;
  }

  // ----- Breed tab -----
  tab_breed() {
    const g = this.game;
    this.breedSlots = this.breedSlots.map((id) => (id && g.entity(id) && !g.breedBlockReason(g.entity(id)) ? id : null));
    const parents = this.breedSlots.map((id) => id && g.entity(id));
    const ready = parents.every(Boolean);
    this.renderer.highlightIds = new Set(this.breedSlots.filter(Boolean));
    const left = g.heartSecondsLeft();

    const slot = (i) => {
      const e = parents[i];
      return h('div', {
        class: 'slot big',
        'data-key': e?.id ?? `empty${i}`,
        'data-tip': e ? `Remove ${this.name(e)}` : `Add the next ${this.t('entity').toLowerCase()} that can ${this.t('breed').toLowerCase()}`,
        onClick: () => {
          if (e) { this.breedSlots[i] = null; this.sfx.play('click'); this.renderPending = true; return; }
          const pick = g.data.entities
            .filter((x) => !this.breedSlots.includes(x.id) && !g.breedBlockReason(x))
            .sort((a, b) => a.level - b.level || a.grade - b.grade || a.acquiredAt - b.acquiredAt)[0];
          if (!pick) {
            const growing = g.data.entities.some((x) => g.breedBlockReason(x) === 'growing');
            return this.toast(growing ? this.errorText(new GameError('growing')) : `No ${this.t('entities').toLowerCase()} ready to ${this.t('breed').toLowerCase()} right now.`, 'error');
          }
          this.breedSlots[i] = pick.id;
          this.sfx.play('click');
          this.renderPending = true;
        },
      },
      e ? [this.img(e, 'sprite big'), h('small', {}, this.name(e))] : [h('span', { class: 'plus' }, '+'), h('small', {}, 'Add')]);
    };

    const breed = () => {
      const parents = this.breedSlots.map((id) => g.entity(id)).filter(Boolean);
      const sprites = parents.map((e) => this.sprites.url('e', e.variantId));
      if (this.reelEl) return;
      const odds = g.breedForecastFor(this.breedSlots);
      this.revealFrom = g.data.nextId;
      const res = this.attempt(() => g.breed(...this.breedSlots));
      if (!res) { this.reveal(); return; }
      this.breedSlots = [null, null];
      this.playReel('recruit', odds, res.entity, () => this.reveal(), { isNew: res.isNew, title: this.rollTitle(res, `A new ${this.t('entity').toLowerCase()}!`) });
    };

    const recruitable = (e) => {
      const reason = g.breedBlockReason(e);
      if (reason && reason !== 'cooldown' && reason !== 'growing') return false; // growing rookies show with their bar
      const remaining = this.breedUsesLeft(e);
      return remaining == null || remaining > 0;
    };
    const allCandidates = this.sortedEntities().filter(recruitable);
    const growingCount = allCandidates.filter((e) => g.breedBlockReason(e) === 'growing').length;
    const candidates = this.applyQuery(allCandidates, 'breed');
    const lockedOut = g.data.entities.filter((e) => e.locked && !allCandidates.includes(e)).length;
    const usedUp = g.data.entities.filter((e) => !e.locked && !e.away && e.breedMax >= 0 && e.breedCount >= e.breedMax).length;
    const awayCount = g.data.entities.filter((e) => e.away).length;
    const refill = Math.round(g.balance.breed.heartRefillSec / 60);
    return [
      this.pageHead(this.t('breed'), `Pick two characters. Rarer partners give rarer recruits. Each recruit costs 1 ♥.`),
      this.recruitInfo(),
      h('div', { class: 'ritual-pad' },
        slot(0),
        h('div', { class: 'pad-link' }, icon('heart')),
        slot(1),
        h('div', { class: 'breed-side' },
          h('div', { class: 'hearts' },
            icon('heart'), `${g.data.hearts} / ${g.heartsMax()}`,
            h('small', {}, left > 0 ? `+1 in ${fmtTime(left)}` : 'full')),
          ready
            ? [h('div', { class: 'sec-note', style: { 'margin-bottom': '2px' } }, 'Possible result'), this.forecastBars(g.breedForecastFor(this.breedSlots))]
            : h('p', { class: 'muted', style: { margin: 0, 'font-size': '12px' } }, 'Choose both parents to see the odds.'),
          h('div', { class: 'row', style: { margin: 0 } },
            h('button', {
              class: 'btn primary',
              disabled: !ready || g.data.hearts <= 0,
              'data-tip': 'Spends 1 heart. Both parents stay and rest for a moment.',
              onClick: breed,
            }, icon('recruit'), this.t('breed'))),
          g.data.hearts <= 0 ? h('p', { class: 'muted', style: { margin: 0, 'font-size': '12px' } }, `No hearts left. One refills every ${refill} minutes.`) : null)),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, `Ready to ${this.t('breed').toLowerCase()}`),
          h('span', { class: 'sec-note' }, `${candidates.length}`),
          h('span', { class: 'sec-rule' })),
        this.queryBar('breed', allCandidates.length, candidates.length),
        lockedOut + usedUp + awayCount ? h('p', { class: 'hint' }, `Not shown: ${[lockedOut ? `${lockedOut} locked` : null, usedUp ? `${usedUp} with no ${this.t('breed').toLowerCase()}s left` : null, awayCount ? `${awayCount} away on expeditions` : null].filter(Boolean).join(', ')}.`) : null,
        growingCount ? h('p', { class: 'hint' }, `${growingCount} ${this.t('basic')}${growingCount > 1 ? 's are' : ' is'} still growing (bar under the card). They eat ${this.t('food').toLowerCase()} on their own; double-click the world to drop more and speed them up.`) : null,
        this.pagedGrid(candidates, 'breed', (e) => {
          const remaining = this.breedUsesLeft(e);
          const note = remaining == null ? null : `${remaining}/${e.breedMax} left`;
          const reason = g.breedBlockReason(e);
          return this.card(e, {
            selected: this.breedSlots.includes(e.id),
            dim: reason === 'cooldown' || reason === 'growing',
            note,
            onClick: () => {
              if (reason) return this.toast(this.errorText(new GameError(reason)), 'error');
              const idx = this.breedSlots.indexOf(e.id);
              if (idx >= 0) this.breedSlots[idx] = null;
              else {
                const free = this.breedSlots.indexOf(null);
                if (free < 0) return this.toast('No more can be selected.', 'error');
                this.breedSlots[free] = e.id;
              }
              this.renderPending = true;
            },
          });
        }, `Nobody can ${this.t('breed').toLowerCase()} right now. Grown ${this.t('basic')}s and characters with recruits left show up here.`)),
    ];
  }

  rollTitle(res, fallback) {
    if (res.pityHit) return '✦ Destiny guarantee!';
    if (res.spotlight) return '★ Spotlight character!';
    return fallback;
  }

  // Recruit odds context: daily spotlight, Destiny (pity) meters, rank caps and tickets.
  recruitInfo() {
    const g = this.game;
    const cat = this.catalog;
    const spot = g.spotlight();
    const pity = g.pityStatus();
    const cap = g.rankCap();
    const useTicket = () => {
      if (this.reelEl) return;
      const odds = g.ticketForecast();
      this.revealFrom = g.data.nextId;
      const res = this.attempt(() => g.useTicket());
      if (!res) { this.reveal(); return; }
      this.playReel('recruit', odds, res.entity, () => this.reveal(), { isNew: res.isNew, title: this.rollTitle(res, 'Summon ticket!') });
    };
    const meter = (key) => {
      const m = pity[key];
      if (!m) return null;
      const color = cat.rarityColor(m.rarity);
      return h('div', { class: 'pity', 'data-tip': m.locked ? `${cat.rarityLabel(m.rarity)} unlocks at world level ${g.rankUnlockLevel(m.rarity)}` : `After ${m.limit} recruits without a ${cat.rarityLabel(m.rarity)} or better, the next one is guaranteed` },
        h('span', { class: 'pity-k fc-name', style: { '--rc': color } }, `${cat.rarityName(m.rarity)}+`),
        h('div', { class: 'fc-bar' }, h('i', { style: { width: m.locked ? '0%' : `${Math.min(100, (m.count / m.limit) * 100)}%`, background: color } })),
        h('span', { class: 'pity-v' }, m.locked ? `Lv ${g.rankUnlockLevel(m.rarity)}` : `${m.left} left`));
    };
    let spotBox = null;
    if (spot) {
      const sp = cat.species.get(spot.speciesId);
      const locked = spot.rarity > cap;
      const n = cat.byRarity.get(spot.rarity).length;
      const share = spot.chance / 10000;
      const boost = Math.round((share + (1 - share) / n) * n * 10) / 10;
      spotBox = h('div', {
        class: `spot${locked ? ' locked' : ''}`, style: { '--rc': cat.rarityColor(spot.rarity) },
        'data-tip': locked ? `${cat.rarityLabel(spot.rarity)} is still locked (world level ${g.rankUnlockLevel(spot.rarity)})` : `When a ${cat.rarityLabel(spot.rarity)} drops, it is ${sp.name} at least ${spot.chance / 100}% of the time`,
      },
      h('img', { class: 'sprite', src: this.sprites.url('e', `${spot.speciesId}_1_0`), alt: '' }),
      h('div', { class: 'spot-text' },
        h('small', {}, `Spotlight · ${fmtTime(spot.secondsLeft)}`),
        h('b', {}, sp.name),
        h('span', {}, locked ? `${cat.rarityName(spot.rarity)} · locked` : `${cat.rarityName(spot.rarity)} · ×${boost} rate`)));
    }
    return h('div', { class: 'rinfo' },
      spotBox,
      h('div', { class: 'rinfo-col' },
        h('div', { class: 'rinfo-k' }, 'Destiny meter'),
        meter('a'),
        meter('s'),
        h('div', { class: 'ranks' }, [1, 2, 3, 4, 5].map((r) => h('span', {
          class: `rank${r <= cap ? ' on' : ''}`, style: { '--rc': cat.rarityColor(r) },
          'data-tip': r <= cap ? `${cat.rarityLabel(r)} can drop` : `${cat.rarityLabel(r)} unlocks at world level ${g.rankUnlockLevel(r)}`,
        }, cat.rarityName(r))))),
      h('div', { class: 'rinfo-col ticket' },
        h('div', { class: 'rinfo-k' }, 'Tickets'),
        h('div', { class: 'ticket-n' }, icon('ticket'), h('b', {}, String(g.data.tickets ?? 0))),
        h('button', { class: `btn small${g.data.tickets > 0 ? ' glow' : ''}`, disabled: !(g.data.tickets > 0), 'data-tip': 'Recruit without parents or hearts\nB rank or better (rank caps apply)', onClick: useTicket }, 'Use')));
  }

  // ----- Quests tab: daily quests, daily gift, power and Reincarnation -----
  tab_quests() {
    const g = this.game;
    const q = g.quests();
    const reward = g.questReward();
    const daily = g.dailyStatus();
    const sb = g.soulBonus();
    const next = g.soulBonus(g.soul() + 1);
    const balls = g.balance.shenron?.balls ?? 7;
    const days = g.balance.daily.rewards.length;
    const claim = (i) => {
      const r = this.attempt(() => g.claimQuest(i));
      if (!r) return;
      this.stamped(`quest:${q.day}:${i}`);
      this.sfx.play('result');
      this.toast(`📜 +${fmtNum(r.exp)} exp${r.hearts ? ` · +${r.hearts} ♥` : ''}`);
    };
    const claimBonus = () => {
      const n = this.attempt(() => g.claimQuestBonus());
      if (!n) return;
      this.stamped(`bonus:${q.day}`);
      this.sfx.play('levelUp');
      this.toast({ title: `🎫 +${n} summon ticket`, sub: `Use it in ${this.t('breed')}`, color: 'var(--stamp-text)' });
    };
    const rein = () => {
      if (!this.reinArmed || this.reinArmed < performance.now()) { // two clicks: no popup to confirm
        this.reinArmed = performance.now() + 4000;
        this.sfx.play('click');
        this.renderPending = true;
        return;
      }
      this.reinArmed = 0;
      const soul = this.attempt(() => g.reincarnate());
      if (!soul) return;
      this.sfx.play('shenron');
      this.floorView = 0;
      this.toast({ title: `✦ Reincarnated! Soul ${soul}`, sub: `A new life at level 1 · ×${(1 + g.soulBonus().exp).toFixed(2)} exp · ranks unlock earlier`, color: 'var(--boost)' }, 'boss');
    };
    const armed = this.reinArmed && this.reinArmed > performance.now();
    const d = new Date(g.now());
    const toMidnight = (new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - g.now()) / 1000;
    const streakDay = ((Math.max(1, g.data.daily.streak) - 1) % days) + 1;
    const nextDay = ((daily.nextStreak - 1) % days) + 1;
    return [
      this.pageHead('Quests', `A gift every day you visit, and ${q.list.length} quests a day. Finish them all for a summon ticket.`),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Daily gift'), h('span', { class: 'sec-note' }, `streak ${g.data.daily.streak}`), h('span', { class: 'sec-rule' })),
        h('div', { class: 'gift-row' },
          g.balance.daily.rewards.map((r, i) => {
            const day = i + 1;
            const got = daily.claimable ? day < nextDay : g.data.daily.streak > 0 && day <= streakDay;
            const tip = [`+${r.exp} exp`, r.hearts ? `+${r.hearts} ♥` : null, r.entityRarity ? `a ${this.catalog.rarityLabel(r.entityRarity)} ${this.t('entity').toLowerCase()}` : null, r.tickets ? `+${r.tickets} summon ticket` : null].filter(Boolean).join('\n');
            return h('div', { class: `gift-day${got ? ' got' : ''}${daily.claimable && day === nextDay ? ' now' : ''}`, 'data-tip': tip },
              h('small', {}, `Day ${day}`), h('b', {}, r.tickets ? icon('ticket') : r.entityRarity ? icon('star') : `♥${r.hearts}`), got ? this.hanko(`gift:${day}`, true) : null);
          })),
        daily.claimable
          ? h('button', { class: 'btn glow', style: { 'margin-top': '10px' }, onClick: () => this.claimDaily() }, icon('gift'), `Claim day ${daily.nextStreak}`)
          : h('p', { class: 'hint', style: { margin: '10px 0 0' } }, `Next gift in ${fmtTime(toMidnight)}. Miss a day and the streak starts over.`)),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, "Today's quests"), h('span', { class: 'sec-note' }, `new in ${fmtTime(toMidnight)}`), h('span', { class: 'sec-rule' })),
        h('div', { class: 'quests' },
          q.list.map((x, i) => {
            const done = x.progress >= x.goal;
            return h('div', { class: `quest${done ? ' done' : ''}${x.claimed ? ' claimed' : ''}` },
              h('div', { class: 'quest-main' },
                h('b', {}, x.label),
                h('div', { class: 'fc-bar' }, h('i', { style: { width: `${(x.progress / x.goal) * 100}%`, background: done ? 'var(--good)' : 'var(--info)' } })),
                h('small', {}, `${x.progress} / ${x.goal} · +${fmtNum(reward.exp)} exp${reward.hearts ? ` · +${reward.hearts} ♥` : ''}`)),
              x.claimed ? this.hanko(`quest:${q.day}:${i}`)
                : h('button', { class: `btn small${done ? ' glow' : ''}`, disabled: !done, onClick: () => claim(i) }, 'Claim'));
          }),
          h('div', { class: `quest bonus${q.bonusClaimed ? ' claimed' : ''}` },
            h('div', { class: 'quest-main' },
              h('b', {}, `All ${q.list.length} done`),
              h('small', {}, `+${g.balance.quests.bonusTickets} summon ticket: a recruit without parents, B rank or better`)),
            q.bonusClaimed ? this.hanko(`bonus:${q.day}`)
              : h('button', { class: `btn small${g.questBonusReady() ? ' glow' : ''}`, disabled: !g.questBonusReady(), onClick: claimBonus }, icon('ticket'), 'Claim')))),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Power'), h('span', { class: 'sec-rule' })),
        h('div', { class: 'stats' },
          this.stat('Team power', fmtNum(g.placedPower()), 'placed', 'var(--accent)'),
          this.stat('Bosses beaten', fmtNum(g.data.stats.bossWins ?? 0), null, 'var(--rose)'),
          this.stat(`${this.t('event')}s`, `${g.data.dragonBalls}/${balls}`, g.isFever() ? 'FEVER' : null, '#ffb020')),
        h('ul', { class: 'hint-list' },
          h('li', {}, 'Power = rank × stars, raised by crew bonds and Home Turf.'),
          h('li', {}, `The ${this.t('entities').toLowerCase()} on a floor fight Rift bosses with you.`),
          h('li', {}, `While the game is closed they train: about ${fmtNum(g.placedPower() * g.balance.training.expPerPowerMin * 60 * (1 + sb.exp))} exp per hour now, for up to ${g.balance.training.maxAwayHours}h (at most ${Math.round((g.balance.training.maxPctOfLevel ?? 1) * 100)}% of a level each time).`))),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Reincarnation'), h('span', { class: 'sec-note' }, `soul ${g.soul()}`), h('span', { class: 'sec-rule' })),
        h('div', { class: 'rein' },
          h('div', { class: 'rein-text' },
            h('p', { class: 'hint', style: { margin: 0 } }, `At level ${g.maxLevel()} you can be reborn at level 1. You keep every ${this.t('entity').toLowerCase()}, the Book, props and achievements, and your soul grows stronger.`),
            h('div', { class: 'rein-bonus' },
              h('span', {}, 'Now ', h('b', {}, `×${(1 + sb.exp).toFixed(2)} exp · +${sb.hearts} ♥ max · +${Math.round(sb.boss * 100)}% boss damage`)),
              g.soul() >= (g.balance.soul.maxSouls ?? Infinity)
                ? h('span', {}, 'Next ', h('b', {}, 'soul bonuses are maxed; reincarnate for the journey'))
                : h('span', {}, 'Next ', h('b', {}, `×${(1 + next.exp).toFixed(2)} exp · +${next.hearts} ♥ max · +${Math.round(next.boss * 100)}% boss damage · ranks unlock 1 level earlier`)),
              h('span', {}, 'Cost ', h('b', {}, `in the next life, levelling up needs ×${(1 + (g.soul() + 1) * (g.balance.soul.levelExpMult ?? 0)).toFixed(1)} the exp`)),
              h('span', {}, 'Note ', h('b', {}, 'floors 2 and up close again: their characters and props go back to your inventory')))),
          h('button', {
            class: `btn ${armed ? 'danger' : g.canReincarnate() ? 'glow' : ''}`,
            disabled: !g.canReincarnate(),
            'data-tip': g.canReincarnate() ? 'Your world goes back to level 1' : `Reach level ${g.maxLevel()} first`,
            onClick: rein,
          }, icon('soul'), armed ? 'Confirm: reincarnate' : 'Reincarnate'))),
    ];
  }

  // ----- Expeditions tab -----
  // Running parties on top (claim / call back), then the planner: destination, duration,
  // up to partyMax characters from the bench, and a live forecast of the haul.
  tab_expeditions() {
    const g = this.game;
    const cfg = g.balance.expeditions;
    const stages = this.catalog.theme.stages ?? [];
    const slots = g.expeditionSlots();
    const running = g.data.expeditions;
    const durations = cfg?.durations ?? [];
    const plan = (this.expPlan ??= { dest: g.floorCount() - 1, dur: durations[1]?.id ?? durations[0]?.id, party: [] });
    plan.dest = Math.min(plan.dest, g.floorCount() - 1);
    plan.party = plan.party.filter((id) => !g.expeditionBlockReason(g.entity(id)));
    const pct = (x) => `${Math.round(x * 100)}%`;
    const durLabel = (d) => (d.min >= 60 ? `${d.min / 60}h` : `${d.min}m`);
    const worldName = (i) => stages[i]?.name ?? `${i + 1}F`;

    const claim = (x) => {
      const r = this.attempt(() => g.finishExpedition(x.id));
      if (r) this.expeditionToast(r);
    };
    const callBack = (x) => {
      if (this.recallArmed?.id !== x.id || this.recallArmed.until < performance.now()) {
        this.recallArmed = { id: x.id, until: performance.now() + 4000 };
        this.sfx.play('click');
        this.renderPending = true;
        return;
      }
      this.recallArmed = null;
      if (this.attempt(() => g.finishExpedition(x.id, { early: true }))) { this.sfx.play('place'); this.toast('↩ Party called back (no rewards)'); }
    };
    const runningCard = (x) => {
      const d = g.expeditionDuration(x.dur);
      const done = x.end <= g.now();
      const left = Math.max(0, (x.end - g.now()) / 1000);
      const party = x.ids.map((id) => g.entity(id)).filter(Boolean);
      const f = g.expeditionForecast(x.ids, x.dest, x.dur);
      const armed = this.recallArmed?.id === x.id && this.recallArmed.until > performance.now();
      return h('div', { class: `quest exped${done ? ' done' : ''}`, 'data-key': x.id, style: { '--fc': stages[x.dest]?.environment?.frameLight ?? 'var(--info)' } },
        h('div', { class: 'exped-party' }, party.map((e) => h('span', { 'data-tip': this.name(e) }, this.img(e)))),
        h('div', { class: 'quest-main' },
          h('b', {}, `${d?.label ?? 'Expedition'} to ${worldName(x.dest)}`),
          h('div', { class: 'fc-bar' }, h('i', { style: { width: `${Math.min(100, ((g.now() - x.start) / (x.end - x.start)) * 100)}%`, background: done ? 'var(--good)' : 'var(--info)' } })),
          h('small', {}, done ? 'Back! Claim the haul' : `${fmtTime(left)} left · ~${fmtNum(f?.exp ?? 0)} exp`)),
        done
          ? h('button', { class: 'btn small glow', onClick: () => claim(x) }, icon('check'), 'Claim')
          : h('button', { class: `btn small ${armed ? 'danger' : 'ghost'}`, 'data-tip': armed ? 'Click again: the party comes home with nothing' : 'Call the party back early (no rewards)', onClick: () => callBack(x) }, armed ? 'Confirm: call back' : 'Call back'));
    };
    const lockedSlots = (cfg?.slotsByLevel ?? []).filter((r) => r.slots > slots).map((r) =>
      h('div', { class: 'quest exped locked' }, icon('lock'), h('div', { class: 'quest-main' }, h('b', {}, `Slot ${r.slots}`), h('small', {}, `Opens at level ${r.minLevel}`))));

    // ----- planner -----
    const free = running.length < slots;
    const forecast = plan.party.length ? g.expeditionForecast(plan.party, plan.dest, plan.dur) : null;
    const toggle = (e) => {
      const i = plan.party.indexOf(e.id);
      if (i >= 0) plan.party.splice(i, 1);
      else if (plan.party.length < (cfg?.partyMax ?? 3)) plan.party.push(e.id);
      else { this.sfx.play('deny'); this.toast(`A party holds ${cfg?.partyMax ?? 3} ${this.t('entities').toLowerCase()}.`); return; }
      this.renderPending = true;
    };
    // Best party: members of the destination's series first, then the strongest, bench before placed.
    const suggest = () => {
      plan.party = g.data.entities
        .filter((e) => !g.expeditionBlockReason(e))
        .sort((a, b) => g.isHomeTurf(b, plan.dest) - g.isHomeTurf(a, plan.dest) || a.placed - b.placed || g.power(b) - g.power(a))
        .slice(0, cfg?.partyMax ?? 3).map((e) => e.id);
      this.sfx.play('click');
      this.renderPending = true;
    };
    const send = () => {
      const x = this.attempt(() => g.sendExpedition(plan.party, plan.dest, plan.dur));
      if (!x) return;
      plan.party = [];
      this.sfx.play('expSend');
      this.toast({ title: `🧭 Off to ${worldName(x.dest)}!`, sub: `Back in ${fmtTime((x.end - x.start) / 1000)}. They keep going while the game is closed.`, color: 'var(--act)' });
    };
    const candidates = g.data.entities.filter((e) => !g.isBasic(e) && !e.away);
    const found = this.applyQuery(candidates, 'expedition').sort((a, b) => g.isHomeTurf(b, plan.dest) - g.isHomeTurf(a, plan.dest) || a.placed - b.placed);
    const destSeries = g.stageSeries(plan.dest);

    // Planner, top to bottom: where and how long (two labelled fields), the party with its
    // forecast beside it, the actions on their own row, then the roster to pick from.
    const field = (label, control, tip) => h('div', { class: 'field', 'data-tip': tip ?? null }, h('span', { class: 'field-k' }, label), control);
    const planner = free ? [
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'New expedition'), h('span', { class: 'sec-rule' })),
        h('div', { class: 'exped-card' },
          h('div', { class: 'exped-fields' },
            field('Destination', this.dropdown({
              value: plan.dest, label: 'Destination',
              options: stages.slice(0, g.floorCount()).map((st, i) => ({ value: i, label: `${i + 1}F · ${st.name}` })),
              onPick: (v) => { plan.dest = Number(v); this.renderPending = true; },
            }), "Where the party goes. Members from that world's series bring back more."),
            field('Duration', h('div', { class: 'seg exped-dur', role: 'group', 'aria-label': 'Duration' }, durations.map((d) => h('button', {
              class: `seg-btn${plan.dur === d.id ? ' on' : ''}`,
              'aria-pressed': plan.dur === d.id ? 'true' : 'false',
              'data-tip': [`${d.label}: ${durLabel(d)}`, d.heartChance ? `Hearts ${pct(d.heartChance)}` : null, d.ballChance ? `${this.t('event')} ${pct(d.ballChance)}` : null, d.ticketChance ? `Ticket ${pct(d.ticketChance)}+` : null].filter(Boolean).join('\n'),
              onClick: () => { plan.dur = d.id; this.sfx.play('click'); this.renderPending = true; },
            }, d.label, h('b', {}, durLabel(d))))))),
          h('div', { class: 'exped-team' },
            h('div', { class: 'exped-team-slots' }, Array.from({ length: cfg?.partyMax ?? 3 }, (_, i) => {
              const e = g.entity(plan.party[i]);
              if (!e) return h('div', { class: 'fslot empty', 'data-key': `empty${i}`, 'data-tip': 'Click a card below to add it to the party' }, icon('plus'), h('span', {}, 'Empty'));
              return h('div', { class: 'fslot', 'data-key': e.id, style: { '--rc': this.catalog.rarityColor(e.level) }, 'data-tip': `${this.name(e)} · click to take out`, onClick: () => toggle(e) },
                g.isHomeTurf(e, plan.dest) ? h('span', { class: 'fslot-boost home' }, 'home') : null,
                this.img(e), h('span', { class: 'fslot-name' }, this.name(e)));
            })),
            h('div', { class: 'exped-fc' },
              forecast
                ? [
                  h('div', { class: 'exped-haul' }, h('b', {}, `+${fmtNum(forecast.exp)}`), ' exp'),
                  h('div', { class: 'exped-odds' },
                    forecast.heartChance ? h('span', { 'data-tip': 'Chance to bring back hearts' }, icon('heart'), pct(forecast.heartChance)) : null,
                    forecast.ballChance ? h('span', { 'data-tip': `Chance to find a ${this.t('event')}` }, icon('ball'), pct(forecast.ballChance)) : null,
                    forecast.ticketChance ? h('span', { 'data-tip': 'Chance to find a summon ticket' }, icon('ticket'), pct(forecast.ticketChance)) : null),
                  forecast.home || forecast.bonds.length ? h('div', { class: 'exped-why' },
                    forecast.home ? h('span', { class: 'boost' }, `${forecast.home} at home +${Math.round(forecast.home * (cfg.homeBonus ?? 0) * 100)}%`) : null,
                    forecast.bonds.map((b) => h('span', { class: 'boost' }, `${b.series} ×${b.count} +${Math.round(b.bonus * 100)}%`))) : null,
                ]
                : h('p', { class: 'hint', style: { margin: 0 } }, `Pick up to ${cfg?.partyMax ?? 3} ${this.t('entities').toLowerCase()} below.${destSeries ? ` ${destSeries} ${this.t('entities').toLowerCase()} know ${worldName(plan.dest)}: more exp and better ticket odds.` : ''}`))),
          h('div', { class: 'exped-actions' },
            plan.party.some((id) => g.entity(id)?.placed) ? h('span', { class: 'hint', style: { margin: 0 } }, 'Placed members keep their cell while away.') : null,
            h('span', { class: 'spacer' }),
            h('button', { class: 'btn ghost', 'data-tip': 'Fill the party with the best picks for this world', onClick: suggest }, icon('spark'), 'Suggest'),
            h('button', { class: 'btn primary', disabled: !plan.party.length || null, 'data-tip': plan.party.length ? null : 'Pick at least one character first', onClick: send }, icon('compass'), 'Send party')))),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Choose the party'), h('span', { class: 'sec-note' }, `${plan.party.length} / ${cfg?.partyMax ?? 3}`), h('span', { class: 'sec-rule' })),
        this.queryBar('expedition', candidates.length, found.length),
        this.pagedGrid(found, 'expedition', (e) => {
          const reason = g.expeditionBlockReason(e);
          return this.card(e, {
            selected: plan.party.includes(e.id),
            dim: !!reason,
            note: g.isHomeTurf(e, plan.dest) ? 'Home world' : e.placed ? `on ${e.floor + 1}F` : null,
            onClick: reason ? () => { this.sfx.play('deny'); this.toast(this.errorText(new GameError(reason)), 'error'); } : () => toggle(e),
          });
        }, `No ${this.t('entities').toLowerCase()} free. ${this.t('breed')} to grow your roster.`)),
    ]
      : h('p', { class: 'hint' }, slots ? 'Every slot is busy. Claim or call back a party to plan a new one.' : `Expeditions unlock at world level ${cfg?.slotsByLevel?.[0]?.minLevel ?? 1}.`);

    return [
      this.pageHead('Explore', 'Expeditions: send characters to explore your worlds. They come back with exp and loot, even while the game is closed.'),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'Parties'),
          h('span', { class: 'sec-note' }, `${running.length}/${slots} out`),
          h('span', { class: 'sec-rule' }),
          g.expeditionsReady() > 1 ? h('button', { class: 'btn small glow', onClick: () => { for (const r of g.claimAllExpeditions()) this.expeditionToast(r); } }, 'Claim all') : null),
        h('div', { class: 'quests' },
          running.map(runningCard),
          running.length < slots && !running.length ? h('p', { class: 'hint', style: { margin: 0 } }, 'No party out yet. Plan one below.') : null,
          lockedSlots)),
      planner,
    ];
  }

  // ----- Rift Depths (dungeon) -----
  // No run: keys, best depth, milestones, then the party picker.
  // In a run: depth track, HP, blessings, loot so far, three doors, retreat, a short log.
  tab_dungeon() {
    const g = this.game;
    const cfg = g.dungeonCfg();
    const dg = g.data.dungeon;
    const run = dg.run;
    const keys = g.dungeonKeys();
    const DOOR = {
      battle: { name: 'Battle', icon: 'swords', text: 'Rift monsters block the way.' },
      elite: { name: 'Elite', icon: 'crown', text: 'A champion: hits harder, drops far more.' },
      treasure: { name: 'Treasure', icon: 'gift', text: 'An unguarded chest.' },
      spring: { name: 'Spring', icon: 'drop', text: `A healing spring: +${cfg.kinds.spring.heal} HP.` },
      shrine: { name: 'Shrine', icon: 'spark', text: 'A blessing for the rest of this run.' },
      guardian: { name: 'Guardian', icon: 'skull', text: `Guards every ${cfg.guardianEvery}th depth. Beat it for a big haul.` },
    };
    const stats = h('div', { class: 'stats' },
      this.stat('Keys', `${keys}/${cfg.keysMax}`, keys < cfg.keysMax ? `+1 in ${fmtTime(g.dungeonKeySecondsLeft())}` : null, 'var(--stamp-text)'),
      this.stat('Best depth', dg.best, null, 'var(--act)'),
      this.stat('Runs', dg.runs, null, 'var(--info)'));
    const milestones = h('div', { class: 'dg-miles' }, cfg.milestones.map((m) => {
      const got = dg.milestones.includes(m.depth);
      return h('div', { class: `dg-mile${got ? ' got' : ''}`, 'data-tip': got ? `Reached depth ${m.depth}` : `First time you reach depth ${m.depth}: +${m.tickets} summon ticket${m.tickets > 1 ? 's' : ''}` },
        h('b', {}, `Depth ${m.depth}`), h('span', {}, icon('ticket'), `+${m.tickets}`), got ? this.hanko(`depth:${m.depth}`, true) : null);
    }));

    if (!run) {
      // Drop members who can no longer go, in place: a card that did not change between
      // live re-renders keeps its click handler, so handlers must act on this.dgParty itself.
      this.dgParty ??= [];
      for (let i = this.dgParty.length - 1; i >= 0; i--) if (g.dungeonBlockReason(g.entity(this.dgParty[i]))) this.dgParty.splice(i, 1);
      const party = this.dgParty;
      const power = party.length ? g.dungeonPartyPower(party) : 0;
      const toggle = (e) => {
        const list = this.dgParty; // read at click time, never a copy from an older render
        const i = list.indexOf(e.id);
        if (i >= 0) list.splice(i, 1);
        else if (list.length < cfg.partyMax) list.push(e.id);
        else { this.sfx.play('deny'); this.toast(`A party holds ${cfg.partyMax}.`, 'error'); return; }
        this.sfx.play('click');
        this.renderPending = true;
      };
      const suggest = () => {
        this.dgParty = g.data.entities.filter((e) => !g.dungeonBlockReason(e)).sort((a, b) => g.power(b) - g.power(a)).slice(0, cfg.partyMax).map((e) => e.id);
        this.sfx.play('click');
        this.renderPending = true;
      };
      const enter = () => {
        const r = this.attempt(() => g.startDungeon(this.dgParty));
        if (!r) return;
        this.sfx.play('expSend');
        this.toast({ title: 'Into the Rift Depths', sub: `Party power ${fmtNum(r.power)} · ${r.hp} HP. Pick a door.`, icon: 'gate', color: 'var(--act)' });
      };
      const candidates = g.data.entities.filter((e) => !g.isBasic(e) && !e.away);
      const found = this.applyQuery(candidates, 'dungeon');
      return [
        this.pageHead('Rift Depths', 'Pick a party and climb. At every depth, open one of three doors. Retreat whenever you like and keep all your loot; if your party falls, you keep half.'),
        stats,
        h('section', { class: 'sec' },
          h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Depth rewards'), h('span', { class: 'sec-note' }, 'first time only'), h('span', { class: 'sec-rule' })),
          milestones),
        h('section', { class: 'sec' },
          h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Your party'), h('span', { class: 'sec-rule' })),
          h('div', { class: 'exped-card' },
            h('div', { class: 'dg-team' },
              h('div', { class: 'dg-slots' }, Array.from({ length: cfg.partyMax }, (_, i) => {
                const e = g.entity(party[i]);
                if (!e) return h('div', { class: 'fslot empty', 'data-key': `empty${i}`, 'data-tip': 'Click a card below to add it' }, icon('plus'), h('span', {}, 'Empty'));
                return h('div', { class: 'fslot', 'data-key': e.id, style: { '--rc': this.catalog.rarityColor(e.level) }, 'data-tip': `${this.name(e)} · click to take out`, onClick: () => toggle(e) },
                  this.img(e), h('span', { class: 'fslot-name' }, this.name(e)));
              })),
              h('div', { class: 'exped-fc' },
                h('div', { class: 'exped-haul' }, h('b', {}, fmtNum(power)), ' party power'),
                h('p', { class: 'hint', style: { margin: 0 } }, `Strong parties take less damage. Characters from the same series fight as a crew. ${cfg.hp} HP, shared by the party.`))),
            h('div', { class: 'exped-actions' },
              keys <= 0 ? h('span', { class: 'hint', style: { margin: 0 } }, `Next key in ${fmtTime(g.dungeonKeySecondsLeft())}`) : null,
              h('span', { class: 'spacer' }),
              h('button', { class: 'btn ghost', 'data-tip': 'Fill the party with your strongest characters', onClick: suggest }, icon('spark'), 'Suggest'),
              h('button', { class: 'btn primary', disabled: !party.length || keys <= 0 || null, 'data-tip': !party.length ? 'Pick at least one character' : keys <= 0 ? 'No keys left right now' : 'Uses 1 key', onClick: enter }, icon('gate'), 'Enter the Depths')))),
        h('section', { class: 'sec' },
          h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Choose the party'), h('span', { class: 'sec-note' }, `${party.length} / ${cfg.partyMax}`), h('span', { class: 'sec-rule' })),
          this.queryBar('dungeon', candidates.length, found.length),
          this.pagedGrid(found, 'dungeon', (e) => this.card(e, { selected: party.includes(e.id), note: `power ${Math.round(g.power(e) * 10) / 10}`, onClick: () => toggle(e) }),
            `No ${this.t('entities').toLowerCase()} available. ${this.t('breed')} to grow your roster.`)),
      ];
    }

    // ----- a run is under way -----
    const doors = g.dungeonDoors(run);
    const party = run.ids.map((id) => g.entity(id)).filter(Boolean);
    const traits = cfg.traits;
    const retreat = () => {
      const r = this.attempt(() => g.endDungeon());
      if (!r) return;
      this.stamped('dungeon:retreat');
      this.sfx.play('expReturn');
      this.toast({ title: `Back from depth ${r.reached}`, sub: [`+${fmtNum(r.exp)} exp`, r.hearts ? `+${r.hearts} ♥` : null, r.tickets ? `+${r.tickets} summon ticket${r.tickets > 1 ? 's' : ''}` : null, r.balls ? `+${r.balls} ${this.t('event')}${r.balls > 1 ? 's' : ''}` : null].filter(Boolean).join(' · '), icon: 'trophy', color: 'var(--stamp-text)' }, 'boss');
    };
    const hpPct = (run.hp / run.hpMax) * 100;
    const track = Array.from({ length: 7 }, (_, i) => {
      const d = run.depth - 2 + i;
      if (d < 1) return null;
      const guardian = d % cfg.guardianEvery === 0;
      return h('span', { class: `dg-step${d < run.depth ? ' done' : ''}${d === run.depth ? ' now' : ''}${guardian ? ' guardian' : ''}`, 'data-tip': guardian ? `Depth ${d}: Guardian` : `Depth ${d}` }, guardian ? icon('skull') : String(d));
    }).filter(Boolean);
    return [
      h('div', { class: 'dg-head' },
        h('div', {},
          h('h2', { class: 'page-title' }, `Depth ${run.depth}`),
          h('div', { class: 'dg-track' }, track)),
        h('button', { class: 'btn', 'data-tip': 'Leave now and keep everything you carry', onClick: retreat }, icon('recall'), 'Retreat with loot')),
      h('div', { class: 'dg-status' },
        h('div', { class: 'dg-hp' },
          h('div', { class: 'dg-hp-top' }, h('span', {}, icon('heart'), 'Party HP'), h('b', {}, `${run.hp} / ${run.hpMax}`)),
          h('div', { class: `dg-hp-bar${hpPct <= 30 ? ' low' : ''}` }, h('i', { style: { width: `${hpPct}%` } }))),
        h('div', { class: 'dg-party' }, party.map((e) => h('span', { 'data-tip': this.name(e) }, this.img(e))),
          h('button', { class: `btn small${run.guardArmed ? ' primary' : ''}`, style: { marginLeft: '12px' }, disabled: (!run.guardArmed && run.guards <= 0) || null, 'data-tip': run.guardArmed ? 'Guard is up: the next fight costs half the HP. Click to lower it (you keep the charge)' : `Raise a guard: the next fight costs half the HP (${run.guards} left this run)`, onClick: () => { if (this.attempt(() => g.useDungeonGuard()) != null) { this.sfx.play('click'); this.renderPending = true; } } }, icon('lock'), run.guardArmed ? 'Guard up' : `Guard ×${run.guards}`)),
        h('div', { class: 'dg-loot', 'data-tip': `Carried loot. Retreat keeps it all; a fall keeps ${Math.round(cfg.fallKeep * 100)}%.` },
          h('span', {}, h('b', {}, fmtNum(run.loot.exp)), ' exp'),
          run.loot.hearts ? h('span', {}, icon('heart'), run.loot.hearts) : null,
          run.loot.tickets ? h('span', {}, icon('ticket'), run.loot.tickets) : null,
          run.loot.balls ? h('span', {}, icon('ball'), run.loot.balls) : null)),
      run.blessings.length ? h('div', { class: 'dg-blessings' }, run.blessings.map((id) => {
        const b = cfg.blessings.find((x) => x.id === id);
        return h('span', { class: 'bond-chip t4', 'data-tip': b.text }, icon('spark'), b.name);
      })) : null,
      this.clash ? this.clashView(run) : h('div', { class: `dg-doors n${doors.length}` }, doors.map((kind, i) => {
        const d = DOOR[kind];
        const pv = g.dungeonDoorPreview(kind, i);
        const risky = pv.fight && pv.worst >= run.hp;
        return h('div', { class: `dg-door k-${kind}${risky ? ' risky' : ''}`, 'data-key': `${run.depth}:${i}` },
          h('div', { class: 'dg-door-top' }, h('span', { class: 'dg-door-ico' }, icon(d.icon)), h('b', {}, d.name),
            pv.trait ? h('span', { class: `trait t-${pv.trait}`, 'data-tip': traits[pv.trait].text }, traits[pv.trait].name) : null),
          h('p', {}, d.text),
          h('ul', { class: 'dg-door-facts' },
            pv.fight ? h('li', { class: 'cost', 'data-tip': 'Perfect timing in the clash → all missed' }, icon('heart'), `-${pv.best} to -${pv.worst} HP${run.guardArmed ? ' (guarded)' : ''}`) : null,
            pv.heal ? h('li', { class: 'gain' }, icon('heart'), `+${Math.min(pv.heal, run.hpMax - run.hp)} HP`) : null,
            pv.exp ? h('li', {}, icon('star'), `+${fmtNum(pv.exp)} exp`) : null,
            pv.ticketChance ? h('li', {}, icon('ticket'), `${Math.round(pv.ticketChance * 100)}% ticket`) : null,
            pv.fight ? h('li', { class: 'muted', 'data-tip': traits[pv.trait].text }, icon('swords'), `enemy ${fmtNum(pv.enemy)} vs your ${fmtNum(pv.yours)}`) : null),
          risky ? h('p', { class: 'dg-warn' }, icon('alert'), 'A bad clash here could knock your party out') : null,
          h('button', { class: `btn ${kind === 'guardian' || kind === 'elite' ? 'glow' : 'primary'}`, onClick: () => (pv.fight ? this.startClash(i, kind) : this.dungeonOpen(i)) }, pv.fight ? `Fight ${d.name.toLowerCase()}` : `Open ${d.name.toLowerCase()}`));
      })),
      run.log.length ? h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'So far'), h('span', { class: 'sec-rule' })),
        h('ul', { class: 'dg-log' }, run.log.map((x) => h('li', {}, h('b', {}, `${x.depth}`), `${DOOR[x.kind].name}${x.damage ? ` · -${x.damage} HP` : ''}${x.heal ? ` · +${x.heal} HP` : ''}${x.blessing ? ` · ${x.blessing.name}` : ''}${x.exp ? ` · +${fmtNum(x.exp)} exp` : ''}`)))) : null,
    ];
  }

  expeditionToast(r) {
    const loot = [
      `+${fmtNum(r.exp)} exp`,
      r.hearts ? `+${r.hearts} ♥` : null,
      r.ball ? `found a ${this.t('event')}!` : null,
      r.tickets ? '+1 summon ticket' : null,
      r.returned?.length ? `back on ${[...new Set(r.returned.map((x) => `${x.floor + 1}F`))].join(', ')}` : null,
    ].filter(Boolean).join(' · ');
    const lead = this.game.entity(r.ids[0]);
    this.sfx.play('expReturn');
    this.toast({ title: `🧭 Back from ${this.catalog.theme.stages?.[r.expedition.dest]?.name ?? 'the expedition'}`, sub: loot, img: lead ? this.sprites.url('e', lead.variantId) : null, color: 'var(--act)' });
  }

  // ----- Merge tab -----
  noMergeMaterialText() {
    const g = this.game;
    const entities = this.t('entities').toLowerCase();
    const fusable = g.data.entities.filter((e) => !g.mergeBlockReason(e));
    if (!fusable.length) {
      return `No ${entities} can be used for ${this.t('merge')} yet. ${this.t('basic')}s can't be used — ${this.t('breed')} grown ones to get more ${entities}.`;
    }
    if (this.mergeFilter.onlySpares && !fusable.some((e) => g.spareIds().has(e.id))) {
      return `You have no spare copies: every skin you own is unique. Turn off "Spare copies only".`;
    }
    if (this.mergeFilter.excludePlaced && fusable.every((e) => e.placed)) {
      return `All ${entities} that can be used are placed in the ${this.t('tank').toLowerCase()}. Turn off "Exclude placed".`;
    }
    return `Not enough ${entities} to ${this.t('merge').toLowerCase()} yet.`;
  }

  tab_merge() {
    const g = this.game;
    const need = g.balance.merge.materialCount;
    this.mergeSlots = this.mergeSlots.filter((id) => g.entity(id) && !g.mergeBlockReason(g.entity(id)));
    this.renderer.highlightIds = new Set(this.mergeSlots);
    const full = this.mergeSlots.length === need;
    const mergeArmed = full && this.mergeArmed > performance.now();

    // What a Fusion would cost that a player might regret: placed ones, rare ones, last copies.
    const mergeRisk = () => {
      const mats = this.mergeSlots.map((id) => g.entity(id)).filter(Boolean);
      return [
        mats.filter((e) => e.placed).length ? `${mats.filter((e) => e.placed).length} placed in the world` : null,
        mats.filter((e) => e.level >= 3).length ? `${mats.filter((e) => e.level >= 3).length} of rank ${this.catalog.rarityName(3)} or higher` : null,
        mats.filter((e) => this.copyCount(e) <= 1).length ? `${mats.filter((e) => this.copyCount(e) <= 1).length} your only copy of that skin` : null,
      ].filter(Boolean);
    };
    const merge = () => {
      const mats = this.mergeSlots.map((id) => g.entity(id)).filter(Boolean);
      const sprites = mats.map((e) => this.sprites.url('e', e.variantId));
      if (this.reelEl) return;
      if (!this.mergeArmed || this.mergeArmed < performance.now()) { // two clicks: the materials are gone for good
        this.mergeArmed = performance.now() + 5000;
        this.sfx.play('click');
        this.renderPending = true;
        return;
      }
      this.mergeArmed = 0;
      const odds = g.mergeForecastFor(this.mergeSlots);
      this.revealFrom = g.data.nextId;
      const res = this.attempt(() => g.merge(this.mergeSlots));
      if (!res) { this.reveal(); return; }
      this.mergeSlots = [];
      this.playReel('fusion', odds, res.entity, () => this.reveal(), { isNew: res.isNew, title: `${this.t('merge')} result` });
    };

    // Clicking an empty "+" slot adds the next best character. Returns false when
    // there is nothing left that can be used (so the caller can explain why).
    const addOne = () => {
      const [id] = g.autoSelectMaterials(this.mergeFilter, { exclude: this.mergeSlots, limit: 1 });
      if (!id) return false;
      this.mergeSlots.push(id);
      this.sfx.play('click');
      this.renderPending = true;
      return true;
    };

    const slots = [];
    for (let i = 0; i < need; i++) {
      const e = this.mergeSlots[i] && g.entity(this.mergeSlots[i]);
      slots.push(h('div', {
        class: `slot${e ? '' : ' empty'}`,
        'data-key': e?.id ?? `empty${i}`,
        'data-tip': e ? `Remove ${this.name(e)}` : 'Add the next material',
        style: e ? { '--rc': this.catalog.rarityColor(e.level) } : {},
        onClick: () => {
          if (e) this.mergeSlots.splice(i, 1);
          else if (!addOne()) return this.toast(this.noMergeMaterialText(), 'error');
          this.renderPending = true;
        },
      }, e ? this.img(e) : h('span', { class: 'plus' }, '+')));
    }

    const autoSelect = () => {
      const ids = g.autoSelectMaterials(this.mergeFilter);
      this.mergeSlots = ids;
      this.renderPending = true;
      this.sfx.play('click');
      if (!ids.length) this.toast(this.noMergeMaterialText(), 'error');
      else this.toast(`${ids.length} materials selected`);
    };

    const anyFusable = g.data.entities.some((e) => !g.mergeBlockReason(e));
    const recipes = this.catalog.recipes.length ? [
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'Special recipes'),
          h('span', { class: 'sec-note' }, `${this.catalog.recipes.length}`),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'recipes' }, this.catalog.recipes.map((rcp) => {
          const s = this.catalog.species.get(rcp.species);
          const { picks, complete } = g.recipeMaterialsFor(rcp);
          return h('div', { class: 'recipe' },
            h('img', { class: 'sprite', src: this.sprites.url('e', s.variants.find((v) => v.grade === rcp.grade).id) }),
            h('div', {}, h('b', {}, s.name), ' ', h('span', { class: 'stars' }, stars(rcp.grade)),
              h('div', { class: 'mats' }, picks.map(({ req, ids }) => {
                const ms = this.catalog.species.get(req.species);
                return h('span', { class: ids.length >= req.amount ? 'ok' : 'missing' }, `${ms.name} ${stars(req.grade)} ${ids.length}/${req.amount}`);
              }))),
            h('button', {
              class: 'btn primary small',
              disabled: !complete,
              'data-tip': complete ? 'Use these materials to craft the recipe' : 'You do not have every material yet',
              onClick: () => {
                const mats = picks.flatMap((p) => p.ids).map((id) => g.entity(id)).filter(Boolean);
                const sprites = mats.map((e) => this.sprites.url('e', e.variantId));
                const res = this.attempt(() => g.craft(rcp));
                if (res) this.playRitual('fusion', sprites, () => this.showResult(res.entity, res.isNew, 'Crafted!'));
              },
            }, icon('fusion'), 'Craft'));
        }))),
    ] : [];

    return [
      this.pageHead(this.t('merge'), `Combine ${need} characters into one rarer character. ${this.t('basic')}s can't be used.`),
      h('div', { class: 'fusion-pad' },
        h('div', { class: 'merge-slots' }, slots),
        h('div', { class: 'fusion-side' },
          full
            ? [h('div', { class: 'sec-note', style: { 'margin-bottom': '2px' } }, 'Possible result'), this.forecastBars(g.mergeForecastFor(this.mergeSlots))]
            : h('p', { class: 'muted', style: { margin: 0, 'font-size': '12px' } }, `${this.mergeSlots.length} of ${need} materials selected.`),
          h('div', { class: 'row', style: { margin: 0 } },
            h('button', { class: 'btn', 'data-tip': 'Fill the empty slots with your weakest spare characters (follows the filters below)', onClick: autoSelect }, icon('spark'), 'Auto-select'),
            h('button', { class: 'btn ghost', 'data-tip': 'Clear every material slot', onClick: () => { this.mergeSlots = []; this.sfx.play('click'); this.renderPending = true; } }, 'Clear slots'),
            h('button', { class: `btn ${mergeArmed ? 'danger' : 'primary'}`, disabled: !full, 'data-tip': !full ? `Fill all ${need} slots first (${this.mergeSlots.length}/${need})` : mergeArmed ? `Click again: all ${need} materials are used up for good${mergeRisk().length ? `
Includes ${mergeRisk().join(', ')}` : ''}` : `Uses up all ${need} materials to make one rarer ${this.t('entity').toLowerCase()}`, onClick: merge }, icon('fusion'), mergeArmed ? `Confirm: ${this.t('merge')}` : this.t('merge'))),
          mergeArmed && mergeRisk().length ? h('p', { class: 'hint warn', style: { margin: '6px 0 0' } }, `Careful: this uses ${mergeRisk().join(', ')}.`) : null,
          h('div', { class: 'row', style: { margin: 0 } },
            this.chip('Exclude placed', this.mergeFilter.excludePlaced, (v) => { this.mergeFilter.excludePlaced = v; }, 'Auto-select skips characters that are in the world'),
            this.chip('Only used-up recruiters', this.mergeFilter.onlyUnbreedable, (v) => { this.mergeFilter.onlyUnbreedable = v; }, 'Auto-select prefers characters that cannot recruit'),
            this.chip('Spare copies only', this.mergeFilter.onlySpares, (v) => { this.mergeFilter.onlySpares = v; }, 'Auto-select only uses extra copies of skins you own twice or more, and keeps one of each')))),
      anyFusable ? null : h('p', { class: 'empty-note' }, this.noMergeMaterialText()),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, `All ${this.t('entities').toLowerCase()}`),
          h('span', { class: 'sec-note' }, `${this.mergeSlots.length} / ${need} selected`),
          h('span', { class: 'sec-rule' })),
        this.queryBar('merge', g.data.entities.length, this.applyQuery(g.data.entities, 'merge').length),
        this.pagedGrid(this.applyQuery(g.data.entities, 'merge'), 'merge', (e) => {
          const reason = g.mergeBlockReason(e);
          return this.card(e, {
            selected: this.mergeSlots.includes(e.id),
            dim: !!reason,
            note: reason === 'basicNotAllowed' ? this.t('basic') : null,
            onClick: () => {
              if (reason) return this.toast(this.errorText(new GameError(reason)), 'error');
              const idx = this.mergeSlots.indexOf(e.id);
              if (idx >= 0) this.mergeSlots.splice(idx, 1);
              else if (this.mergeSlots.length >= need) return this.toast('No more can be selected.', 'error');
              else this.mergeSlots.push(e.id);
              this.renderPending = true;
            },
          });
        }, `No ${this.t('entities').toLowerCase()} yet.`)),
      recipes,
    ];
  }

  // ----- Settings tab -----
  tab_settings() {
    const s = this.settings;
    const set = (patch) => { Object.assign(s, patch); this.persistSettings(); this.renderPending = true; };
    const stages = this.catalog.theme.stages ?? [];
    const vis = s.visibleFloors ?? 'auto';
    const worldSelect = stages.length > 1 ? this.setRow(
      'Floors shown',
      'Fit to screen shows as many floors as your screen is tall; scroll over the tower for the rest',
      this.dropdown({
        value: vis, label: 'Floors shown', tip: 'More floors = a taller tower on your desktop',
        options: [
          { value: 'auto', label: 'Fit to screen' },
          ...[1, 2, 3, 4, 5].filter((n) => n < stages.length).map((n) => ({ value: n, label: `${n} floor${n > 1 ? 's' : ''}` })),
          { value: 'all', label: 'All floors' },
        ],
        onPick: (v) => { set({ visibleFloors: v }); this.renderer.scrollToFloor(this.currentFloor()); },
      })) : null;

    const dock = s.tank.dock ?? 'free';
    const sideRow = this.setRow('Position', 'Drag the tower anywhere; or stick it to a screen edge', ['left', 'free', 'right'].map((d) => h('button', {
      class: `btn small${dock === d ? '' : ' ghost'}`,
      'aria-pressed': dock === d ? 'true' : 'false',
      'data-tip': d === 'free' ? 'The tower stays wherever you drop it' : `Stick the tower to the ${d} edge of the screen`,
      onClick: () => {
        if (d !== 'free') s.tank.cx = d === 'left' ? 0 : 1;
        else if (s.tank.dock) { const r = this.renderer.tankRect(); s.tank.cx = (r.x + r.w / 2) / window.innerWidth; } // keep it where it is
        s.tank.dock = d === 'free' ? null : d;
        set({});
      },
    }, d === 'left' ? 'Left edge' : d === 'right' ? 'Right edge' : 'Free')), 'The menu always opens on whichever side has more room');

    const range = this.renderer.scaleRange();
    const pct = (v) => `${Math.round(v * 100)}%`;
    const scaleVal = h('span', { class: 'val' }, s.scale === 'auto' ? `Auto · ${pct(this.renderer.px)}` : pct(this.renderer.px));
    const volVal = h('span', { class: 'val' }, `${Math.round(s.volume * 100)}%`);

    return [
      this.pageHead('Settings', 'Changes save the moment you make them.'),

      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'Colour theme'),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'themes' }, PALETTES.map((pal) => h('button', {
          class: `theme-pick${(s.palette ?? DEFAULT_PALETTE) === pal.id ? ' on' : ''}`,
          'aria-pressed': (s.palette ?? DEFAULT_PALETTE) === pal.id ? 'true' : 'false',
          'data-tip': pal.tip,
          onClick: () => { s.palette = pal.id; applyPalette(pal.id); this.persistSettings(); this.sfx.play('click'); this.renderPending = true; },
        },
        h('span', { class: 'theme-swatch', style: { background: pal.paper } },
          h('i', { style: { background: pal.sheet } }), h('i', { style: { background: pal.act } }), h('i', { style: { background: pal.reward } })),
        h('b', {}, pal.name))))),

      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'Desktop'),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'set-group' },
          this.switchRow('Pin on top', 'Keep the world above every other window', s.pinned !== false, (on) => {
            s.pinned = on;
            this.host.setPinned(on);
            this.syncPinButton();
            set({ pinned: on });
          }, 'Off means normal windows can cover the world'),
          this.setRow('Size', 'Auto fits the world to your screen', [
            h('button', {
              class: `btn small${s.scale === 'auto' ? '' : ' ghost'}`,
              'data-tip': 'Pick the size from your screen (the world always fits)',
              onClick: () => { set({ scale: 'auto' }); this.glidePanel(); },
            }, 'Auto'),
            h('input', { type: 'range', min: range.min, max: range.max, step: 0.05, value: this.renderer.px,
              'data-tip': 'Drag for a custom size; it never gets bigger than your screen',
              // The tower resizes live while dragging, but the menu holds still under the
              // cursor and only glides to its new spot once the slider is let go.
              onPointerdown: () => {
                this.panelFrozen = true;
                window.addEventListener('pointerup', () => this.unfreezePanel(), { once: true });
              },
              onKeydown: () => { this.panelFrozen = true; },
              onBlur: () => this.unfreezePanel(),
              onInput: (ev) => { const v = Number(ev.target.value); s.scale = v; scaleVal.textContent = pct(v); }, 'aria-label': 'World size',
              onChange: () => { this.persistSettings(); this.renderPending = true; } }),
            scaleVal,
          ], 'Size of the world and everything in it'),
          this.setRow('Volume', 'Sound effects', [
            h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s.volume, 'aria-label': 'Volume',
              'data-tip': 'Drag to set how loud the game is',
              onInput: (ev) => { const v = Number(ev.target.value); volVal.textContent = `${Math.round(v * 100)}%`; s.volume = v; },
              onChange: () => this.persistSettings() }),
            volVal,
          ], 'How loud clicks, results and level-ups are'))),

      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'World'),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'set-group' },
          sideRow,
          worldSelect,
          this.switchRow(`Flip to the top`, 'Mirror the world to the top edge of the screen', s.flip, (v) => set({ flip: v }),
            'Useful when your taskbar is at the top'),
          this.switchRow(`Fade ${this.t('basic')}s`, `Dim ${this.t('basic')}s and ${this.t('food').toLowerCase()} so rarer characters stand out`, s.hideBasic, (v) => set({ hideBasic: v }),
            'Placed characters stay fully visible'))),

      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' },
          h('span', { class: 'sec-title' }, 'App'),
          h('span', { class: 'sec-rule' })),
        h('div', { class: 'set-group' },
          this.setRow('Quit', 'Close Isekai Desk completely', h('button', {
            class: 'btn small ghost',
            'data-tip': 'Saves first, then closes the app',
            onClick: async () => { await this.save(); this.host.quit(); },
          }, icon('power'), 'Quit')))),

      h('section', { class: 'sec' },
        h('div', { class: 'about' },
          h('img', { src: 'src/assets/logo.png', class: 'about-logo', alt: 'Isekai Desk' }),
          h('span', { class: 'tag' }, 'Version 1.0.0'),
          h('p', {}, `Drag the ${this.t('tank').toLowerCase()} to move it, even onto another monitor. Click to startle characters, double-click to drop ${this.t('food').toLowerCase()}, and catch the flying ${this.t('event').toLowerCase()} for a bonus.`))),

      h('p', { class: 'hint' }, 'Shortcuts: Ctrl+Alt+I hides or shows the world · right-click the world for this menu · Esc closes it.'),
    ];
  }

  // Let the menu follow the tower again after a size change, sliding there instead of jumping.
  unfreezePanel() {
    if (!this.panelFrozen) return;
    this.panelFrozen = false;
    this.glidePanel();
  }

  glidePanel() {
    this.panel.classList.add('gliding');
    clearTimeout(this.glideTimer);
    this.glideTimer = setTimeout(() => this.panel.classList.remove('gliding'), 320);
  }

  // ---------- per frame ----------
  frame(dt) {
    const r = this.renderer.tankRect();
    const flip = this.settings.flip;
    const hudW = Math.max(r.w, this.hudNeed ?? 0);
    this.hud.style.width = `${hudW}px`;
    this.hud.style.left = `${Math.max(4, Math.min(window.innerWidth - hudW - 4, r.x + (r.w - hudW) / 2))}px`;
    this.hud.style.top = flip ? `${r.y + r.h + 6}px` : `${r.y - 38}px`;

    // safety net: the slider can vanish (panel re-render) without a blur or pointerup
    if (this.panelFrozen && !this.pointerDown && !this.panel.contains(document.activeElement)) this.unfreezePanel();
    if (this.open && !this.panelFrozen) {
      // Always the same size (it never grows to the top of the screen): next to the tower,
      // level with its base; over the tower only when there is no room beside it.
      const W = window.innerWidth, H = window.innerHeight;
      const ph = Math.min(PANEL_H, H - 16);
      const beside = this.besideTower(PANEL_W, r, 460);
      const pw = beside ? beside.w : Math.min(PANEL_W, W - 16);
      const x = beside ? beside.x : r.x + r.w / 2 - pw / 2;
      const base = flip ? r.y : r.y + r.h; // the tower's base edge
      const y = flip ? base : base - ph;
      this.panel.style.width = `${pw}px`;
      this.panel.style.height = `${ph}px`;
      this.panel.style.maxHeight = '';
      this.panel.style.bottom = '';
      this.panel.style.left = `${Math.round(Math.max(8, Math.min(W - pw - 8, x)))}px`;
      this.panel.style.top = `${Math.round(Math.max(8, Math.min(H - ph - 8, y)))}px`;
    }
    this.toasts.style.left = `${r.x + r.w / 2}px`;
    this.toasts.style.top = `${r.y + 14}px`; // inside the world, clear of the menu

    this.timerAcc += dt;
    if (this.timerAcc >= 0.5) {
      this.timerAcc = 0;
      this.updateHud();
      if (this.open && !this.panelHovered && ['breed', 'tank', 'quests', 'expeditions', 'dungeon'].includes(this.tab)) this.renderPending = true;
    }
    const typing = document.activeElement?.tagName === 'INPUT' && document.activeElement.type === 'text';
    // While a Recruit/Fusion reel is on screen the panel is frozen: re-rendering would
    // detach and re-insert the reel, replaying its fade-in (visible flicker). The pending
    // render runs as soon as the reel closes.
    if (this.renderPending && this.open && !this.pointerDown && !typing && !this.reelEl && !this.dd) {
      this.renderPending = false;
      this.renderPanel();
    }
  }
}

// v9 menus (Shop, inbox, next up, affinity, hidden bonds, festival, shortcuts, Depths clash): see ui-features.js
installUIFeatures(UI, { h, icon, ICONS, svg, fmtNum, fmtTime, stars, GameError });
