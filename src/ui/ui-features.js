// v9 menu features, installed onto UI: the Shop tab (memory shards, festival shop, missing
// skins), the inbox, the "Next up" card, affinity and hidden bonds in the menus, the festival
// banner, real-time settings, keyboard shortcuts and the Rift Depths timing clash.
//
// Kept apart from ui.js like core/features.js is from game.js: new screens are plain methods,
// and the few existing ones they extend are wrapped below.

export function installUIFeatures(UI, { h, icon, ICONS, svg, fmtNum, fmtTime, stars, GameError }) {
  const P = UI.prototype;
  const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...args) { return fn.call(this, orig, ...args); }; };

  Object.assign(ICONS, {
    bag: svg('<path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>'),
    bell: svg('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    shard: svg('<path d="M12 3l5 6-5 12-5-12z"/><path d="M7 9h10M12 3v18"/>'),
    lantern: svg('<path d="M12 3v2"/><rect x="7" y="5" width="10" height="13" rx="5"/><path d="M7.5 9.5h9M7.5 13.5h9M10 18v2.5h4V18"/>'),
    keyboard: svg('<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M8 14h8"/>'),
  });

  const DOOR = { battle: 'Battle', elite: 'Elite', treasure: 'Treasure', spring: 'Spring', shrine: 'Shrine', guardian: 'Guardian' };

  // =========================================================== setup
  P.initFeatures = function () {
    const g = this.game;
    g.on('affinity', ({ entity, tier, name }) => {
      this.sfx.play('achievement');
      const top = tier === g.affinityMaxTier();
      this.toast({ title: `${g.speciesOf(entity).name} · ${name}`, sub: top ? `Max affinity: learned ${g.signatureSkill(entity)} for boss fights` : `+${Math.round(g.affinityCfg().powerPerTier * 100)}% power${tier === 1 ? ' · now talks to you' : ''}`, img: this.sprites.url('e', entity.variantId), color: '#f37fb0' });
    });
    g.on('hiddenBond', ({ bond, floor }) => {
      this.sfx.play('levelUp');
      this.toast({ title: `Hidden bond: ${bond.name}`, sub: `${this.floorLabel(floor)} · +${Math.round(bond.bonus * 100)}% ${bond.effect === 'exp' ? 'snack exp' : 'power'} for the team`, icon: 'link', color: 'var(--boost)' }, 'boss');
    });
    g.on('inbox', () => { this.inboxDirty = true; });
    // keyboard: 1-0 open the tabs in rail order, Space strikes in a Depths clash
    window.addEventListener('keydown', (ev) => {
      const typing = document.activeElement?.tagName === 'INPUT' && ['text', 'search'].includes(document.activeElement.type);
      if (typing || ev.ctrlKey || ev.altKey || ev.metaKey) return;
      if (this.clash && this.open && this.tab === 'dungeon' && (ev.key === ' ' || ev.key === 'Enter')) { ev.preventDefault(); this.clashStrike(); return; }
      if (!this.open) return;
      const n = '1234567890'.indexOf(ev.key);
      const tabs = this.railTabs?.() ?? [];
      if (n >= 0 && tabs[n]) { ev.preventDefault(); this.openTab(tabs[n]); }
    });
    // the inbox opens from the HUD bell as a small list above the world
    this.inboxEl = h('div', { class: 'inbox hidden', 'data-hit': '', role: 'dialog', 'aria-label': 'Inbox' });
    this.root.append(this.inboxEl);
  };

  // =========================================================== errors + achievements
  const ERRORS = {
    alreadyOwned: 'You already own that.',
    notEnoughTokens: 'Not enough festival tokens yet. Quests, bosses on the festival floor, expeditions there and dungeon runs give more.',
    notEnoughShards: 'Not enough memory shards. Send spare characters home to get more.',
    notForSale: 'That skin is not for sale: it is already in your Book, or you have not met that character yet.',
    keysFull: 'Your dungeon keys are already full.',
    heartsFull: 'Your hearts are already full.',
    noGuards: 'No guard charges left in this run.',
  };
  wrap('errorText', function (orig, err) {
    return err instanceof GameError && ERRORS[err.code] ? ERRORS[err.code] : orig.call(this, err);
  });
  wrap('achievementName', function (orig, a) {
    const names = {
      Affinity: `Reach ${this.game.affinityCfg()?.names[a.value] ?? 'a new'} affinity with a character`,
      HiddenBond: `Discover ${a.value} hidden bond${a.value > 1 ? 's' : ''}`,
      Festival: `Buy ${a.value} festival prize${a.value > 1 ? 's' : ''}`,
      Perfect: `Land ${a.value} perfect strikes in the Depths`,
    };
    return names[a.type] ?? orig.call(this, a);
  });

  // =========================================================== HUD: inbox bell
  wrap('buildHud', function (orig) {
    orig.call(this);
    this.hudInbox = h('button', { class: 'hud-btn hud-quest', 'data-tip': 'Inbox: what happened while you were busy', 'aria-label': 'Inbox', onClick: () => this.toggleInbox() }, icon('bell'), h('i', { class: 'hud-dot hidden' }));
    this.hudQuest.after(this.hudInbox);
  });
  wrap('updateHud', function (orig) {
    orig.call(this);
    this.hudInbox?.querySelector('.hud-dot').classList.toggle('hidden', this.game.inboxUnread() === 0);
    if (this.inboxOpen) this.placeInbox();
    if (this.inboxOpen && this.inboxDirty) this.renderInbox();
  });
  P.toggleInbox = function (force) {
    this.inboxOpen = force ?? !this.inboxOpen;
    this.inboxEl.classList.toggle('hidden', !this.inboxOpen);
    this.sfx.play('click');
    if (this.inboxOpen) { this.renderInbox(); this.game.markInboxRead(); this.placeInbox(); }
    this.hideTip?.();
  };
  P.placeInbox = function () {
    const r = this.hud.getBoundingClientRect();
    const w = 320;
    this.inboxEl.style.width = `${w}px`;
    this.inboxEl.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left))}px`;
    // open above the HUD when there is room, else below it; never past the screen edge
    const above = r.top - 14, below = window.innerHeight - r.bottom - 14;
    const up = above >= Math.min(260, below);
    this.inboxEl.style.maxHeight = `${Math.max(140, Math.min(320, up ? above : below))}px`;
    this.inboxEl.style.bottom = up ? `${window.innerHeight - r.top + 6}px` : '';
    this.inboxEl.style.top = up ? '' : `${r.bottom + 6}px`;
  };
  P.renderInbox = function () {
    this.inboxDirty = false;
    const g = this.game;
    const seen = this.inboxSeenAtOpen ?? g.data.inboxSeen;
    const ago = (t) => { const m = Math.floor((g.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`; };
    this.inboxEl.replaceChildren(
      h('div', { class: 'inbox-head' }, h('b', {}, 'Inbox'), h('span', { class: 'spacer' }),
        h('button', { class: 'icon-btn sm', 'aria-label': 'Close inbox', 'data-tip': 'Close', onClick: () => this.toggleInbox(false) }, icon('close'))),
      g.data.inbox.length
        ? h('ul', { class: 'inbox-list' }, g.data.inbox.map((x) => h('li', { class: x.t > seen ? 'new' : '' }, icon(ICONS[x.icon] ? x.icon : 'spark'), h('span', {}, x.text), h('small', {}, ago(x.t)))))
        : h('p', { class: 'hint', style: { margin: '6px 0' } }, 'Nothing yet. Level-ups, boss wins, expeditions, new characters and bonds show up here.'));
  };

  // =========================================================== rail: Shop + shortcut numbers
  P.railTabs = function () { return ['tank', 'breed', 'merge', 'expeditions', 'dungeon', 'quests', 'collection', 'shop', 'saves', 'settings']; };

  // =========================================================== World tab: next up + festival
  P.nextUpCard = function () {
    const items = this.game.nextUp().slice(0, 3);
    if (!items.length) return null;
    return h('section', { class: 'next-up' },
      h('span', { class: 'next-k' }, 'Next up'),
      h('div', { class: 'next-list' }, items.map((x) => h('button', { class: 'next-item', 'data-tip': 'Go there', onClick: () => this.openTab(x.tab) }, icon(ICONS[x.icon] ? x.icon : 'spark'), h('span', {}, x.text), icon('chevron')))));
  };
  P.festivalBanner = function () {
    const f = this.game.festival();
    if (!f) return null;
    const st = this.game.festivalState();
    return h('div', { class: 'fest-banner', 'data-tip': `${f.series} characters fight and snack at ×${this.game.festivalCfg().seriesMult} all week.\nBosses on that floor, expeditions there, quests and dungeon runs give festival tokens.` },
      icon('lantern'),
      h('div', {}, h('b', {}, `Festival week · ${f.stage.name}`), h('small', {}, `${f.series} ×${this.game.festivalCfg().seriesMult} · ends in ${fmtTime(f.secondsLeft)} · ${st.tokens} token${st.tokens === 1 ? '' : 's'}`)),
      h('button', { class: 'btn small', onClick: () => this.openTab('shop') }, 'Festival shop'));
  };
  wrap('tab_tank', function (orig) {
    return [this.nextUpCard(), this.festivalBanner(), orig.call(this)];
  });

  // =========================================================== affinity in menus
  P.affinityBlock = function (e) {
    const g = this.game;
    if (!g.affinityCfg() || g.isBasic(e)) return null;
    const a = g.affinityProgress(e);
    const pct = a.max ? 100 : ((a.points - a.from) / (a.next - a.from)) * 100;
    return h('div', { class: 'aff', 'data-tip': a.max ? `Max affinity: ${g.signatureSkill(e)} fires in boss fights` : `${a.next - a.points} more to ${g.affinityCfg().names[a.tier + 1]}\nSnacks, boss wins, expeditions and dungeon runs raise it` },
      icon('heart'), h('b', {}, a.name), h('div', { class: 'aff-bar' }, h('i', { style: { width: `${pct}%` } })),
      h('small', {}, a.max ? g.signatureSkill(e) : `+${Math.round(a.tier * g.affinityCfg().powerPerTier * 100)}% power`));
  };
  wrap('inspector', function (orig, sel, ...rest) {
    const el = orig.call(this, sel, ...rest);
    const block = this.affinityBlock(sel);
    if (block) el.querySelector('.insp-main')?.append(block);
    return el;
  });
  wrap('copyInfo', function (orig, e) {
    const el = orig.call(this, e);
    if (!this.game.isBasic(e) && this.game.affinityCfg()) el.append(h('dt', {}, 'Affinity'), h('dd', {}, this.game.affinityProgress(e).name));
    return el;
  });

  // =========================================================== Book: hidden bonds
  P.hiddenBondsSection = function () {
    const g = this.game;
    const defs = g.hiddenBondDefs();
    if (!defs.length) return null;
    const found = defs.filter((b) => g.data.hiddenBonds[b.id]).length;
    return h('section', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Hidden bonds'), h('span', { class: 'sec-note' }, `${found} / ${defs.length}`), h('span', { class: 'sec-rule' })),
      h('p', { class: 'hint' }, 'Secret teams. Place all their members on the same floor to discover one and unlock its bonus.'),
      h('div', { class: 'hb-list' }, defs.map((b) => {
        const known = !!g.data.hiddenBonds[b.id];
        return h('div', { class: `hb${known ? ' known' : ''}`, 'data-tip': known ? `${b.name}: +${Math.round(b.bonus * 100)}% ${b.effect === 'exp' ? 'snack exp' : 'power'} for each member while they share a floor` : `Hint: ${b.hint}` },
          h('div', { class: 'hb-faces' }, b.members.map((m) => {
            const met = g.data.collection.species[m];
            const sp = this.catalog.species.get(m);
            return h('img', { class: `sprite${known || met ? '' : ' unknown'}`, src: this.sprites.url('e', sp.variants[0].id), alt: '' });
          })),
          h('b', {}, known ? b.name : '???'),
          h('small', {}, known ? `+${Math.round(b.bonus * 100)}% ${b.effect === 'exp' ? 'snack exp' : 'power'}` : b.hint));
      })));
  };
  wrap('tab_collection', function (orig) {
    const out = orig.call(this);
    if (this.collectionSpecies || !Array.isArray(out)) return out;
    out.splice(out.length - 2, 0, this.hiddenBondsSection());
    return out;
  });

  // =========================================================== Settings: real time + shortcuts
  wrap('tab_settings', function (orig) {
    const out = orig.call(this);
    const s = this.settings;
    const section = h('section', { class: 'sec' },
      h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'World'), h('span', { class: 'sec-rule' })),
      h('div', { class: 'set-group' },
        this.switchRow('Real time', 'Seasons (snow, sakura, autumn leaves, fireflies) and day/night light follow your clock', s.realTime !== false, (on) => {
          s.realTime = on; this.world.realTime = on; this.persistSettings(); this.renderPending = true;
        }, 'Turn off for the classic always-daytime look')),
      h('div', { class: 'sec-head', style: { marginTop: '16px' } }, h('span', { class: 'sec-title' }, 'Keyboard'), h('span', { class: 'sec-rule' })),
      h('div', { class: 'keys' },
        [['1 – 0', 'Open the tabs in rail order'], ['Esc', 'Close the menu'], ['Space', 'Strike in a Depths clash'], ['Ctrl+Alt+I', 'Show or hide the game']].map(([k, v]) => h('div', {}, h('kbd', {}, k), h('span', {}, v)))));
    out.splice(2, 0, section);
    return out;
  });

  // =========================================================== Shop tab
  P.tab_shop = function () {
    const g = this.game;
    const f = g.festival();
    const st = g.festivalState();
    const fcfg = g.festivalCfg();
    const scfg = g.shopCfg();
    const buyFest = (id) => {
      const r = this.attempt(() => g.buyFestivalItem(id));
      if (!r) return;
      this.stamped(`fest:${id}:${st.week}:${st.bought[id]}`);
      this.toast({ title: `Bought: ${r.item.name}`, sub: id === 'prop' ? `Placed on ${this.floorLabel(f.floor)}` : id === 'exp' ? `+${fmtNum(r.gained)} exp` : null, icon: 'lantern', color: 'var(--stamp-text)' });
    };
    const buyItem = (id) => {
      const it = this.attempt(() => g.buyShopItem(id));
      if (!it) return;
      this.sfx.play('result');
      this.toast({ title: `Bought: ${it.name}`, sub: it.text, icon: 'bag', color: 'var(--act)' });
    };
    const skins = g.buyableSkins();
    const st2 = this.query('shop');
    const words = st2.q.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = skins.filter((x) => {
      const sp = this.catalog.species.get(x.speciesId);
      const hay = `${sp.name} ${sp.anime ?? ''} ${this.catalog.rarityName(x.rarity)}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    }).sort((a, b) => a.cost - b.cost);
    const festItem = (it) => {
      const owned = it.id === 'prop' && g.data.unlockedDecor.includes(g.festivalPropId());
      return h('div', { class: 'shop-item' },
        h('span', { class: 'shop-ico' }, icon(it.id === 'prop' ? 'lantern' : it.id === 'ticket' ? 'ticket' : it.id === 'hearts' ? 'heart' : 'star')),
        h('div', { class: 'shop-text' }, h('b', {}, it.name), h('small', {}, it.text)),
        owned ? this.hanko(`fest:prop`, true)
          : h('button', { class: 'btn small', disabled: st.tokens < it.cost || null, 'data-tip': st.tokens < it.cost ? `Needs ${it.cost} tokens (you have ${st.tokens})` : null, onClick: () => buyFest(it.id) }, icon('lantern'), String(it.cost)));
    };
    const shopItem = (it) => {
      const owned = it.id === 'slot' && g.data.extraExpeditionSlots > 0;
      return h('div', { class: 'shop-item' },
        h('span', { class: 'shop-ico' }, icon(it.id === 'key' ? 'gate' : it.id === 'ticket' ? 'ticket' : it.id === 'hearts' ? 'heart' : 'compass')),
        h('div', { class: 'shop-text' }, h('b', {}, it.name), h('small', {}, it.text)),
        owned ? this.hanko('shop:slot', true)
          : h('button', { class: 'btn small', disabled: g.data.shards < it.cost || null, 'data-tip': g.data.shards < it.cost ? `Needs ${it.cost} shards (you have ${g.data.shards})` : null, onClick: () => buyItem(it.id) }, icon('shard'), String(it.cost)));
    };
    return [
      this.pageHead('Shop', 'Memory shards come from sending characters home. Festival tokens come from this week\'s festival.'),
      h('div', { class: 'stats' },
        this.stat('Memory shards', fmtNum(g.data.shards), null, 'var(--act)'),
        this.stat('Festival tokens', st.tokens, f ? `ends ${fmtTime(f.secondsLeft)}` : null, 'var(--stamp-text)'),
        this.stat('Skins to find', skins.length, null, 'var(--boost)')),
      f ? h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, `Festival · ${f.stage.name}`), h('span', { class: 'sec-note' }, 'tokens reset every Monday'), h('span', { class: 'sec-rule' })),
        h('div', { class: 'shop-list' }, fcfg.shop.map(festItem))) : null,
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Shop'), h('span', { class: 'sec-rule' })),
        h('div', { class: 'shop-list' }, scfg.items.map(shopItem))),
      h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('span', { class: 'sec-title' }, 'Missing skins'), h('span', { class: 'sec-note' }, `${skins.length}`), h('span', { class: 'sec-rule' })),
        h('p', { class: 'hint' }, 'Skins you have not found yet, for characters you have already met. Buying one adds it to your roster and your Book.'),
        h('div', { class: 'query-bar' },
          h('label', { class: 'search' }, icon('search'),
            h('input', { type: 'search', value: st2.q, placeholder: 'Search name, series or rank…', 'data-search': 'shop', spellcheck: 'false', onInput: (ev) => { st2.q = ev.target.value; this.renderPending = true; }, onKeydown: (ev) => ev.stopPropagation() }))),
        shown.length ? h('div', { class: 'grid' }, shown.slice(0, st2.shown).map((x) => {
          const sp = this.catalog.species.get(x.speciesId);
          const can = g.data.shards >= x.cost;
          return h('div', { class: `card tier-${x.rarity}`, 'data-key': x.variantId, style: { '--rc': this.catalog.rarityColor(x.rarity) }, 'data-tip': `${sp.name} · ${stars(x.grade)}` },
            h('span', { class: 'rank' }, this.catalog.rarityName(x.rarity)),
            h('div', { class: 'card-portrait' }, h('img', { class: 'sprite', src: this.sprites.url('e', x.variantId), alt: '' })),
            h('div', { class: 'stars' }, stars(x.grade)),
            h('div', { class: 'card-name' }, sp.name),
            h('button', { class: `card-act${can ? ' primary' : ''}`, disabled: !can || null, 'data-tip': can ? `Buy for ${x.cost} shards` : `Needs ${x.cost} shards`, onClick: () => {
              const r = this.attempt(() => g.buySkin(x.variantId));
              if (r) { this.sfx.play('result'); this.toast({ title: `New skin: ${sp.name} ${stars(x.grade)}`, sub: `-${r.cost} shards`, img: this.sprites.url('e', x.variantId) }); }
            } }, `${x.cost} shards`));
        })) : h('p', { class: 'empty-note' }, skins.length ? 'Nothing matches.' : 'Every skin of every character you have met is in your Book.')),
    ];
  };

  // =========================================================== Rift Depths: timing clash
  P.dungeonOpen = function (i, opts) {
    const g = this.game;
    const out = this.attempt(() => g.chooseDungeonDoor(i, opts));
    if (!out) return;
    if (out.fell) {
      const r = out.result;
      this.sfx.play('bossLose');
      this.toast({ title: `Your party fell at depth ${out.depth}`, sub: `Kept half the loot: +${fmtNum(r.exp)} exp${r.hearts ? ` · +${r.hearts} ♥` : ''}${r.tickets ? ` · +${r.tickets} summon ticket${r.tickets > 1 ? 's' : ''}` : ''}`, icon: 'skull', color: 'var(--danger)' }, 'boss');
      return;
    }
    this.sfx.play(out.kind === 'guardian' ? 'bossWin' : out.damage ? 'hit' : out.kind === 'treasure' ? 'golden' : out.kind === 'shrine' ? 'achievement' : 'place');
    const grade = out.score == null ? null : out.score >= 0.95 ? 'Flawless' : out.score >= 0.6 ? 'Clean' : out.score >= 0.3 ? 'Scrappy' : 'Rough';
    const bits = [grade, out.damage ? `-${out.damage} HP${out.guarded ? ' (guarded)' : ''}` : null, out.heal ? `+${out.heal} HP` : null, out.blessing ? out.blessing.name : null, out.exp ? `+${fmtNum(out.exp)} exp` : null, out.hearts ? '+1 ♥' : null, out.tickets ? '+1 summon ticket' : null, out.balls ? `+1 ${this.t('event')}` : null].filter(Boolean).join(' · ');
    this.toast({ title: `${DOOR[out.kind]} cleared · depth ${out.depth}`, sub: bits, icon: 'gate', color: 'var(--act)' });
  };
  P.startClash = function (index, kind) {
    const p = this.game.dungeonClash(kind);
    this.clash = { index, kind, p, strikes: [], t0: performance.now(), center: 0.3 + Math.random() * 0.4 };
    this.sfx.play('telegraph');
    this.renderPending = true;
    const loop = () => {
      if (!this.clash) return;
      const m = document.querySelector('.clash-marker');
      if (m) m.style.left = `${this.clashPos() * 100}%`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  };
  P.clashPos = function (now = performance.now()) {
    const c = this.clash;
    const phase = (((now - c.t0) / 1000) * c.p.speed * 0.9) % 2;
    return phase < 1 ? phase : 2 - phase;
  };
  P.clashStrike = function () {
    const c = this.clash;
    if (!c || c.strikes.length >= c.p.strikes) return;
    const d = Math.abs(this.clashPos() - c.center);
    const q = d <= c.p.perfect / 2 ? 'perfect' : d <= c.p.good / 2 ? 'good' : 'miss';
    c.strikes.push(q);
    this.sfx.play(q === 'perfect' ? 'crit' : q === 'good' ? 'hit' : 'deny');
    c.center = 0.15 + Math.random() * 0.7;
    this.renderPending = true;
    if (c.strikes.length >= c.p.strikes) {
      const score = c.strikes.reduce((a, s) => a + (s === 'perfect' ? 1 : s === 'good' ? 0.6 : 0), 0) / c.strikes.length;
      const perfects = c.strikes.filter((s) => s === 'perfect').length;
      const { index } = c;
      setTimeout(() => { this.clash = null; this.dungeonOpen(index, { score, perfects }); this.renderPending = true; }, 380);
    }
  };
  P.clashView = function (run) {
    const g = this.game;
    const c = this.clash;
    const pv = g.dungeonDoorPreview(c.kind, c.index);
    const trait = pv.trait ? g.dungeonCfg().traits[pv.trait] : null;
    const zone = (w, cls) => h('i', { class: cls, style: { left: `${(c.center - w / 2) * 100}%`, width: `${w * 100}%` } });
    return h('div', { class: 'clash' },
      h('div', { class: 'clash-head' },
        h('b', {}, `${DOOR[c.kind]} · depth ${run.depth}`),
        trait ? h('span', { class: `trait t-${pv.trait}`, 'data-tip': trait.text }, trait.name) : null),
      h('p', { class: 'hint', style: { margin: 0 } }, `Strike when the marker crosses the bright zone: click the bar or press Space. ${c.p.strikes} strikes. Perfect timing: -${pv.best} HP. All missed: -${pv.worst} HP.`),
      h('div', { class: 'clash-bar', role: 'button', tabindex: '0', 'aria-label': 'Strike', onClick: () => this.clashStrike() },
        zone(c.p.good, 'clash-good'), zone(c.p.perfect, 'clash-perfect'),
        h('i', { class: 'clash-marker', style: { left: `${this.clashPos() * 100}%` } })),
      h('div', { class: 'clash-strikes' }, Array.from({ length: c.p.strikes }, (_, i) => {
        const s = c.strikes[i];
        return h('span', { class: `strike ${s ?? 'todo'}` }, s ? s[0].toUpperCase() + s.slice(1) : `Strike ${i + 1}`);
      })),
      h('div', { class: 'exped-actions' },
        h('button', { class: 'btn ghost', 'data-tip': 'Back to the doors (nothing happens)', onClick: () => { this.clash = null; this.renderPending = true; } }, icon('arrowLeft'), 'Back'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn', 'data-tip': `Skip the clash: counts as a scrappy fight (about -${pv.damage} HP)`, onClick: () => { const i = c.index; this.clash = null; this.dungeonOpen(i); this.renderPending = true; } }, 'Quick resolve'),
        h('button', { class: 'btn primary', onClick: () => this.clashStrike() }, icon('swords'), 'Strike')));
  };
}
