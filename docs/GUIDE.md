# Isekai Desk: game guide and tuning reference

A desktop idle game: famous anime characters (Naruto, Luffy, Goku, Tanjiro, Totoro…) got *isekai'd* onto your taskbar, living in their real locations. Personal fan project, not for distribution. It runs the same game loop as PC FISH (reverse-engineered, see [`GAME_LOGIC.md`](GAME_LOGIC.md)). Every world level unlocks a new location.

## Play

| How | What |
|---|---|
| **Play now (no install)** | Open `..\Play\` and double-click **Isekai Desk** (the shortcut with the onigiri icon). The whole `Play` folder can be copied anywhere; after moving it, run `game\Repair shortcut.vbs` once. |
| **Install** | Open `..\Install\` and double-click `Install Isekai Desk.vbs`. It copies the game to `%LOCALAPPDATA%\Programs\Isekai Desk`, adds Desktop and Start-menu shortcuts and an entry in Settings → Apps (uninstall from there or from the Start menu). Run it again to update. |
| Development copy | Double-click `Play (dev).vbs` in this folder (no console), or `npm start` |

All three share the same saves (`%APPDATA%\Isekai Desk`).

**Why no setup.exe:** Smart App Control is on for this PC and blocks every freshly built unsigned exe (that is why the old electron-builder build was always stopped). `npm run release` copies Electron's stock `electron.exe` unchanged (only renamed), which Windows already trusts, and puts the game in `resources\app` next to it.

Controls:
- **Drag the world** to move it, **including onto another monitor**. The game remembers which monitor it was on.
- **Click** to startle characters. **Double-click** to drop onigiri.
- **Right-click** the world (or the panel button in the HUD strip) to open the menu.
- **Hover any button** to see a small popover explaining what it does.
- **Pin** (the pin button in the HUD strip, Settings, or the tray) keeps the game above every other window.
- **Ctrl+Alt+I** or the tray icon hides/shows the game. **Esc** closes the menu. Quit from the tray menu or from Settings.

After changing anything, rebuild both folders with `npm run release` (`tools/build-release.js`). Run the tests with `npm test`.

## The console




The interface is **The Adventurer's Notebook, night edition** (v7, dark): the menu is a notebook open on your desk after dark. Its cover is the deepest indigo (top bar, rail, HUD, tooltips) and its pages are dark slate written in moonlight ink. Periwinkle marks actions; cinnabar marks rewards, and every claim lands a **hanko stamp** (the one signature move). Washi-tape colours tag bonds and categories. Titles use Dela Gothic One, everything else M PLUS Rounded 1c, and figures a monospace. The palette was generated in OKLCH (culori, `better-colors` method) and every text pair was measured: body 15.1:1, secondary ≥ 4.79:1, dark ink on periwinkle 8.4:1, white on cinnabar 5.0:1, dark ink on every washi pastel ≥ 9.6:1. Rarity colours appear as filled badges with ink text, never as text on paper. Design rules came from the `impeccable` skill: no emoji as icons (toasts draw an SVG icon), no side stripes on boxes, no block shadows, controls stay standard. The logo is a pixel onigiri mascot on an open notebook (32×32 master plus a hand-drawn 16×16), drawn by `tools/make_branding.py` and used for the window, tray, taskbar, menu and every shortcut.

- A slim **HUD strip** sits above the world: menu, pin, world level, exp bar, hearts and the daily gift.
- The menu opens as a notebook with a **rail of index tabs**, grouped by what you do: play (World, Recruit, Fusion, Explore, Depths), progress (Quests, Book), then Saves and Settings at the foot. Clicking the tab you are on returns to its main page (for example out of a Book character page).
- **Every control has a hover popover**; rail items show theirs to the side.
- **Every action is a button with an icon**, not a checkbox in a list.

## The 10 worlds (one per level)
1. Thousand Sunny (One Piece): lawn deck, lion figurehead, Straw Hat jolly roger
2. Hidden Leaf Village (Naruto): Hokage Rock and the Hokage residence
3. Kame House (Dragon Ball): the pink house on its island, Flying Nimbus overhead
4. Pallet Town (Pokémon): Professor Oak's lab and windmill
5. U.A. High School (My Hero Academia): the H-shaped glass towers
6. Miyamizu Shrine (Your Name): Lake Itomori at twilight with comet Tiamat
7. Aburaya bathhouse (Spirited Away): red bridge and lanterns at dusk
8. Mt. Fujikasane (Demon Slayer): wisteria under the full moon
9. Shiganshina District (Attack on Titan): Wall Maria and the Colossal Titan
10. Tokyo-3 (Evangelion): Unit-01 in the city, Ramiel in the sky

Revisit any unlocked world in **Settings → Scenery**.

**World rookies:** every world has its own Rookie look (Leaf academy ninja, pirate deckhand, Turtle School student, Pokémon trainer, U.A. student, Demon Slayer trainee, Itomori student, bathhouse worker, Cadet Corps recruit, NERV pilot). Unlocking a world gives you one Rookie in that world's look. Looks are set per world in `theme.json` → `stages[].rookie` and drawn in `src/render/designs-anime.js` (`rookieNinja`, `rookiePirate`, …).

## Save files
Open the menu → **Saves**. There are 6 files, like a classic console file-select screen:
- Every file shows its world, level, number of characters, best character and when it was saved. The file you are playing is marked **Playing**.
- **Save** on any file writes the current game there: your own file to keep progress, or any other file (filled files ask before being overwritten).
- **Load** plays a file and **🗑** erases it.
- **🛠 Developer file**: max level, all 10 worlds, every prop, all 15 skins of every character, the full Book and every achievement, 10 C-rank copies for Fusion and grown Rookies of every world for Recruit. The world starts empty so all placement slots are free. It rebuilds itself on startup if it is missing or incomplete. **Rebuild** makes a fresh one from the current theme (`src/core/devsave.js`). Load it, then save it into a file if you want to keep changes.
- **New game** starts over.
- The game also autosaves the running game every minute. That autosave is separate: a file only changes when you press **Save** on it.
- Files are stored in `%APPDATA%/Isekai Desk/save-slots/` (`slot-1.json` … `slot-6.json`, `developer.json`).

## Core loop
Rookies eat onigiri to grow. Two grown characters can **Recruit** (2 → 1, the parents stay). **Fusion** (10 → 1) makes higher ranks: C → B → A → S → SS. Each character has 15 outfit variants across 1–5 stars. Levelling up the world gives more slots, a new location, a new Rookie, a prop and full hearts.

### Balance (v4: built to last weeks, not an afternoon)
Checked with a progression simulator that drives the real game code: a player who acts on everything reaches level 10 in about 2 days of 8 h sessions (a casual player: one to two weeks); later lives take about 2 days each, the Book keeps going for months, and the roster stays well under the limit.

| | Value | Tune in `data/balance.json` |
|---|---|---|
| Start | 4 Rookies, already grown: you can recruit twice the moment the game opens, level 2 comes in about a minute | `start` |
| Growing | a new Rookie eats every 3 s, grown after 6 meals (about 20 s with food nearby). Growing Rookies show in Recruit with their bar | `growth` |
| Snacks | grown Rookies and characters keep eating for exp every 20 s: Rookie/C 1, B 2, A 3, S 4, SS 5 | `snack` |
| Food | one onigiri every 3.5 s (Lv 1–2), 2.5 s (Lv 3–5), 2 s (Lv 6–9), 1.5 s (Lv 10) | `food.spawnIntervalByTankLevel` |
| Recruit | 1 heart, +5 exp (+10 per non-Rookie parent); a heart refills every 4 min; parents rest 1 min, newborns 3 min (hearts are the real limit); recruits per character: C/B 3, A/S 2, SS 1 | `breed` |
| Recruit odds | harder than PC FISH: two SS parents give 30% SS (was 55%) | `breed.levelTable` |
| Stars | ★1 60%, ★2 26%, ★3 10%, ★4 3.3%, ★5 0.7% | `grades.rollWeights` |
| Rank caps | B drops from world level 2, A from 4, S from 6, SS from 8. Higher rolls fall to the cap. | `rankUnlock` |
| Levels | 25, 200, 1k, 4k, 12k, 32k, 80k, 170k, 320k exp (×(1 + souls) in later lives) | `tankLevels`, `soul.levelExpMult` |

## Progression systems (v4)
| System | What it does | Tune it in |
|---|---|---|
| Destiny meter (pity) | 20 recruits without an A or better → the next is an A. 60 without an S or better → the next is an S. Only counts once that rank is unlocked. | `pity` |
| Daily spotlight | One A/S/SS character per day gets a rate-up: when its rank drops, it is that character at least 50% of the time. | `spotlight` |
| Dragon Balls → Shenron | A Dragon Ball flies by every 3–7 min (8 s to catch it). Each catch gives exp; the 7th summons Shenron: 2 min Fever (×2 exp, ×2 food and eating speed) and +3 hearts. | `events.comet`, `shenron` |
| Rift bosses | Every 8–16 min the boss of a world you can see tears open its own arena on that floor (see **World bosses** below). 40 s on the clock after the intro; HP 450 + 70 per level. Characters on that floor deal power × 0.2 per second. 15% are Elites (gold aura, more HP, faster, ×3 loot, 50% chance of a summon ticket). Win: exp scaled to your level and your clear rank (S ×1.5, A ×1.25, B ×1.1), maybe hearts, and a summon ticket the first time you beat each boss. | `boss` |
| Character power | Rank base 1/2/4/8/16/32 (Rookie..SS) × (1 + 0.5 per star above 1). Drives boss damage and offline training. | `power` |
| Offline training | Placed characters train while the game is closed: power × 0.06 exp per minute, up to 10 h and at most 40% of the current level per absence. Shown in the welcome-back notice. | `training` |
| Daily quests | 3 per day (feed, recruit, catch Dragon Balls, beat bosses, hit bosses, tap, fuse). Each gives exp + 1 heart; all 3 give a summon ticket. | `quests` |
| Summon tickets | A recruit without parents or hearts, rolled from breed-table row 6 (B/A/S/SS), rank caps and pity apply. From quests, elite bosses and day 7 of the daily gift. | `ticket` |
| Reincarnation | At level 10, start again at level 1 keeping every character, the Book, props and achievements. Each soul: +25% exp, +1 max heart (up to +3), +20% boss damage (and +20% boss HP), ranks unlock 1 level earlier, S pity −5. Bonuses stop growing after 10 souls. Each life needs more exp per level: ×(1 + souls). Re-levelling a world gives its Rookie again only if you no longer own one. | `soul` |
| Crew Bonds (v5) | Different characters from the same series on one floor form a crew: 2 → +10%, 3 → +25%, 4 → +50%, 5 → +80% power each (copies of one character count once). Shown as chips under **Bonds** on the floor, as a `×1.9` badge on the slot, and announced with a toast when a crew forms or grows. Power drives boss damage, offline training and, here, **snack exp** too. | `bonds.tiers` |
| Home Turf (v5) | A character on its own series' world (Luffy on the Thousand Sunny, Eren in Shiganshina) gets ×1.5 power; stacks with its crew bond. The card shows a house badge; the inspector says where its home world is. A world matches on `stages[].series`, else `stages[].anime`. | `bonds.homeTurfMult` |
| Expeditions (v5) | **Explore** tab: send 1–3 characters (not Rookies) to an unlocked world as a Scout (30 min), Journey (2 h) or Odyssey (8 h). They keep going while the game is closed. Exp = party power × party bond × (+25% per member visiting its own world) × 0.06 per minute, at least a flat amount and at most 2.5% / 7% / 16% of the current level. On return, rolled loot: hearts, a Dragon Ball (can summon Shenron) and, on longer trips, a summon ticket (better odds with members at home). 1 slot, 2 from level 3, 3 from level 6. Away characters cannot be placed, recruited, fused or sent home; **Call back** returns them early with nothing. **Suggest** fills the party with the best picks. A HUD compass gets a dot when a party is back. | `expeditions` |
| Golden onigiri (v5) | 4% of onigiri spawn golden (halo + twinkle). Whoever eats one gives exp = max(10, 0.5% of the level), with a sparkle burst and a chime. | `food.goldenChance`, `goldenExp`, `goldenExpPctOfLevel` |
| Auto-arrange (v5) | World tab → **Auto-arrange**: one click puts the strongest line-up on every floor, scoring Home Turf and crew bonds exactly (greedy pass + local search over moves, swaps and bench swaps). Characters away on expeditions and growing Rookies keep their cells. Shows team power before → after, with **Undo** for 15 s. | `game.planArrangement()` |
| Expeditions keep the cell (v5) | A placed character sent on an expedition keeps its cell, shown greyed with a countdown; it is not in the world (no power, bonds or training) until it returns to that cell. | — |
| Rift Depths (v7) | **Depths** tab: a push-your-luck dungeon. Spend a key (3 max, one recharges every 6 h), pick up to 4 characters, then at every depth open one of three doors: Battle, Elite, Treasure, Spring (heal) or Shrine (a blessing for the run). Every 5th depth a Guardian blocks the way. Fights cost party HP from enemy power vs party power (crew bonds count; each door shows its cost first). Retreat any time to keep all loot; if the party falls you keep half. First time reaching depth 5/10/15/20 gives summon tickets. New quest (win dungeon fights) and achievements (depth 5/10/20). | `dungeon` |
| Skin colourways (v7) | The 14 outfit skins of every character use curated colourways (Sakura, Brick, Rust, Honey, Olive, Sage, Teal, Steel, Navy, Indigo, Lavender, Plum, Berry, Charcoal) instead of random hue shifts: the outfit's main colour is aimed at the colourway and saturation is scaled to a ceiling, never boosted, so no skin goes neon. 5★ skins are a soft gold. | `src/render/sprites.js` → `COLOURWAYS` |
| Choose a copy (v7) | Copies of the same skin stack into one card (×N) in every list: World, Recruit, Fusion, Explore and Depths. Clicking a stack opens a chooser with every copy side by side and what tells them apart (floor or inventory, away on an expedition, power and its boost, recruits left, resting time, locked, when you got it), each with that tab's own action, so you pick exactly which copy to place, recruit, fuse or send. In the Book, clicking an owned skin opens the same chooser with Show in World. | `UI.pagedGrid`, `UI.copySheet` |
| World props (v8) | Every world owns exactly three props from its own series (`decorations[].world` in theme.json), and a floor arrives with all three spread across it when it unlocks. 16 new hand-made pixel props: Hoi-Poi capsule, turtle shell, Pokédex, All Might poster, hero case, 1-pointer robot, kumihimo, stone lantern, wisteria trellis, katana rack, Nezuko's box, wall cannon, supply crates, power pole, vending machine, barricade (`python tools/make_props.py`). Older saves get any missing props for floors already open. | theme.json |
| Dragon Ball sound (v8) | A flying Dragon Ball plays the Dragon Radar double ping, a doppler whoosh that pans across as it flies past, a warm orb glow and a twinkle trail, then a quiet radar ping every 2.5 s while it is still in the air (at most three). Catching it adds a rising bell chime. | `src/ui/sfx.js` → `dbAppear`, `dbPing`, `dbCatch` |
| Affinity (v9) | Characters grow closer through snacks, boss wins, expeditions and Depths runs: New → Friend → Partner → Bonded → Soulmate. Each tier adds +3% power. From Friend on they speak in speech bubbles (their own lines; tap one to get an answer); at Soulmate they fire their signature move in boss fights (Rasengan, Gum-Gum Pistol, Kamehameha…). Shown in the inspector and the copy chooser. Lines and moves: theme.json `lines`. | `affinity` |
| Hidden bonds (v9) | 14 secret teams (Team 7, Straw Hat Crew, Kamado Siblings, Survey Corps Elite, Blade Masters, The Strongest, Giant Robots…). Put every member on the same floor to discover one: a power or snack-exp bonus while they stand together. The Book lists them with hints; Auto-arrange counts them. theme.json `hiddenBonds`. | — |
| Weekly festival (v9) | Every week (Monday to Sunday) one unlocked world celebrates: its series gets ×1.5 power and snacks, and quests, bosses on that floor, expeditions there and Depths runs give festival tokens (reset weekly) for the festival shop: Festival lanterns prop (once), summon tickets, hearts, an exp feast. A banner on the World tab shows it. | `festival` |
| Seasons + day/night (v9) | The worlds follow your clock: warm dawn, golden dusk, blue night; snow in winter, sakura in spring, leaves in autumn, fireflies on summer nights. The rare onigiri turns into sakura, golden, chestnut or snow onigiri with the season. Settings → Real time turns it off. | `seasons` |
| Shop + memory shards (v9) | Sending characters home now also gives memory shards (their power). Shop tab: buy a specific skin you have not found yet (for characters you have met), dungeon keys, hearts, summon tickets or a permanent extra expedition slot, plus the festival shop. | `shop` |
| Inbox, next up, shortcuts (v9) | A HUD bell opens the inbox: level-ups, boss wins, expeditions, new characters, bonds, affinity tiers, offline training. The World tab opens with up to three "Next up" suggestions that jump to the right tab. Keys 1–0 open the tabs in rail order, Space strikes in a Depths clash. | `inbox` |
| Skill-based Depths (v9) | No more dice on damage. Every fight is a 3-strike timing clash: strike as the marker crosses the bright zone (click or Space). Perfect/good/miss sets how much HP the fight costs (×0.45 to ×1.35) and how much loot it gives; the zone narrows and the marker speeds up with depth, elites and guardians. Each fight door shows a trait: Pack (total power), Armored (your strongest member counts), Swarm (a full party counts), Cursed (crew bonds count), so party building matters. Two Guard charges per run halve the next fight. Quick resolve skips the clash as a scrappy fight. | `dungeon.clash`, `dungeon.traits` |
| Send home | Select a character → **Send home**, or use **Send N home** above the Characters / Rookies lists to clear spare C–B copies and extra Rookies (one of each skin and look is kept; placed and locked ones never). Gives exp = power × 2 and frees roster space (limit 999). The Book keeps everything you found. | `release` |

## World bosses
One canon boss per world, each in its own arena (drawn in `src/render/arenas.js`) with its own signature mechanic. Every fight runs the classic **telegraph → respond → punish** loop:

| Shared mechanic | What it does |
|---|---|
| Intro card | The boss rises out of a Rift portal while a fighting-game name card slides in; the clock starts after it. Boss music starts (`sfx.music('boss')`). |
| Weak point | A glowing target on the boss (it moves between spots). Hits there deal ×2 and fill the break gauge three times faster. |
| Break → stagger | Every hit fills the BREAK gauge; full = **staggered** for 4 s: it stops, can't act and takes ×2 damage. |
| Telegraphed specials | The boss winds up a named attack (red ring, ground glow, warning sound). Land 7 hits during the wind-up to **interrupt** it (stagger). If it lands: the team is stunned, the clock loses 3 s, or the boss heals. |
| Enrage | At 50% HP it roars, glows red, acts faster and the music speeds up. |
| Team ultimate | Damage charges the ULT button (bottom right). Click it: every character fires a beam, it hits for 16% max HP + team power and staggers the boss, breaking barriers. |
| Juice | Hit-stop on crits, screen shake, sparks, a trailing damage bar, combo counter, slow-motion final blow, S/A/B/C clear rank. |
| Rift Bestiary | Book tab: every boss as a silhouette until beaten, then wins, best time and best rank. |

| World | Boss | Arena | Signature mechanic |
|---|---|---|---|
| Thousand Sunny | Sea King | Grand Line storm | Dives under; click the ripple where it will surface for an AMBUSH |
| Hidden Leaf | Shukaku | Sunagakure desert | Sand bullets fly at your characters: pop them or they stun whoever they hit |
| Kame House | Majin Buu | Tournament ring | Sheds pieces that crawl back to heal him |
| Pallet Town | Mewtwo | Cerulean Cave | Barrier soaks hits until you break it |
| U.A. High | Nomu | Kamino Ward ruins | Regenerates whenever you stop hitting it |
| Miyamizu Shrine | Tiamat Shard | The night the comet split | Rains shards; each one that lands costs a second |
| Aburaya | No-Face | Inside the bathhouse | Drops gold as bait: clicking it feeds him (heals, breaks your combo) |
| Fujikasane | Hand Demon | Final Selection forest | Hands grab your characters (click to free them); only its neck can be crit |
| Shiganshina | Armored Titan | The broken gate | Armour soaks damage until shattered, then the nape is exposed |
| Tokyo-3 | Ramiel | Operation Yashima | AT Field reflects clicks while it is up |

Boss art is hand-made pixel art in `themes/isekai-desk/bosses/` (`<id>.json` manifest: size, hitbox, weak points and the idle / wind / stagger / broken frames), generated by `python tools/make_bosses_a.py` (Sea King, Shukaku, Buu, Mewtwo, Nomu, No-Face, Hand Demon, Armored Titan; `--sheet <png>` for a contact sheet) and `python tools/make_bosses_b.py` (Tiamat, Ramiel); without it the procedural art in `src/render/boss-art.js` is used. Small on-model fixes to character sprites live in `tools/fix_sprites.py` (originals kept in `tools/sprite_originals/`). Bosses are defined in `src/world/bosses.js` (size, hitbox, weak points, mechanic, special), fought in `src/world/world.js` (Rift raid section), drawn in `src/render/boss-art.js` (pixel art, painted part by part with automatic sel-out and rim light) and `src/render/raid-fx.js` (HUD, telegraphs, minions, ultimate, intro card). Numbers are in `data/balance.json` → `boss`.

## Extra features
| Feature | What it does | Tune it in |
|---|---|---|
| Worlds per level | The location and its weather (leaves, petals, steam, sparks) change with world level. | `theme.json` → `stages` |
| Walking ground | Characters walk with depth sorting and shadows. | `"motion": "walk"` |
| Daily gift 🎁 | 7-day streak of exp and hearts, a bonus character and a summon ticket on day 7. Missing a day resets it. Also shown in the Quests tab. | `balance.json` → `daily` |
| New quests and achievements (v5) | Daily quests can ask for an expedition or a golden onigiri. Achievements: 3- and 5-character crews, 1/25/200 expeditions, 1/50 golden onigiri. | `quests.pool`, `achievements` |
| Hand-feeding | Double-click to drop food. | `balance.json` → `handFeed` |
| Dragon Balls | The flying ball is a glossy orb showing the star number of the next ball, with a halo and a sparkle trail. | `src/render/raid-fx.js` → `drawDragonBall` |
| Sound | Layered procedural sound (envelopes, noise transients, filters, a limiter, a reverb send), rate-limited so fast clicking never gets harsh, hits rise in pitch with the combo, and a looping chiptune boss theme that speeds up when the boss enrages. | `src/ui/sfx.js` (`settings.musicVolume`, `settings.music`) |
| Character search + sort | World, Recruit and Fusion lists: search by name, nickname, series or rank; sort by rarity, stars, name, series, newest, oldest or in-world first. | `src/ui/ui.js` → `applyQuery` |
| Case-opening reel | Recruit and Fusion spin a CS:GO-style reel rolled from the real odds before the result; click to skip. | `src/ui/ui.js` → `playReel` |
| Nicknames | World tab → select a character → Nickname box. | — |
| Hover popovers | Any button or card explains itself after a short hover, or on keyboard focus. | `src/ui/ui.js` → `bindTooltips` |
| Recruit / Fusion animation | Characters meet (recruit) or spiral into a burst (fusion) before the result popup. | `src/ui/style.css` → `.ritual` |
| Welcome back | After 5+ minutes away, shows time away, exp your team trained and hearts refilled. | `src/app.js` |
| Tray + hotkey | Show/hide, pin on top, open the menu, quit. | `main.js` |
| Multi-monitor | Drag between screens. The window follows the cursor and is remembered on restart. | `main.js` |

## Where to change things

| You want to… | Edit |
|---|---|
| Add or edit characters, ranks, words, props, worlds | `themes/isekai-desk/theme.json` |
| Change how a character or Rookie is drawn | `src/render/cast.js` (one spec per character: hair, outfit layers, signature props), built on the chibi skeleton in `src/render/chibi.js` |
| Change creatures like Doraemon, Totoro and Eva-01 | `src/render/creatures-anime.js` |
| Change the shared body/hair/hat building blocks | `src/render/shapes-characters.js` (options listed at the top) |
| Character art (current) | Every character and Rookie uses a 64×64 PNG in `themes/isekai-desk/sprites/` (`"file"` in its sprite entry; the procedural fields stay as a fallback). `python tools/import_designs.py` converts the generated designs in `new designs/` (create that folder here with the source renders; it is not kept after import); `python tools/derive_roster.py` builds the characters that have no design from the closest one. To swap in a new design, save it in `new designs/` under the name listed in `new designs/PROMPTS.md` and rerun both scripts; a character with a design is no longer derived. |
| Draw your own pixel art instead | Put 32×32 or 64×64 PNGs in `themes/isekai-desk/sprites/`, then set `"sprite": { "file": "sprites/name.png" }` (facing right). Pixels with alpha 254 count as skin and keep their colour on variant skins. |
| Change or add a world background | `src/render/worlds.js` (one function per location, e.g. `hiddenLeaf`, `thousandSunny`, painted in depth layers), the shared painter and ground styles in `src/render/paint.js`, and the live touches (water glints, birds, lantern flicker, steam, fireflies; off under reduced motion) in `src/render/ambient.js` |
| Change prop drawings | Hand-made pixel art PNGs in `themes/isekai-desk/props/`, generated by `python tools/make_props.py` (`--sheet <png>` writes a contact sheet). The procedural shapes in `src/render/shapes-decor64.js` are the fallback. Props with lettering have `"noFlip": true`. |
| Add or change a world boss | `src/world/bosses.js` (data), `src/render/boss-art.js` (sprite), `src/render/arenas.js` (arena) |
| Change the menu look | `src/ui/style.css` (tokens at the top, then one section per component) and `src/ui/ui.js` |
| Change the tooltip text | Search `data-tip` in `src/ui/ui.js` |
| Change numbers: odds, timers, exp, rewards | `data/balance.json` |
| Change app name, icon, logo | `tools/make_branding.py`, then `npm run branding`. Also update `APP_NAME` in `main.js` and `productName` in `package.json`. |

A character entry looks like this:
```json
{ "id": "C041", "name": "Rin Tachibana", "anime": "Shadow archer", "rarity": 3, "large": false,
  "sprite": { "shape": "chibi", "design": "archer", "hair": "ponytail", "hairColor": "#2a2a5a",
              "outfit": "#3a8a5a", "accent": "#ffd23f", "pattern": "zip", "acc": ["catears"],
              "pants": "#2a2a3a" } }
```
- `anime`: the subtitle shown under the name.
- `rarity`: 1–5 for C–SS rank. Every rank needs at least one character.
- `large: true`: drawn twice as big; unlocks at world level 4.
- `design`: role preset that draws the right outfit, hat, prop and face (`pirate`, `ninja`, `fireMage`,
  `knight`, `samurai`, `archer`, `miko`, `idol`, `mechanic`, …). See `DESIGNS` in
  `src/render/shapes-characters.js`. Explicit `hair`/`hat`/`prop`/`face`/`acc` values override it.

Chibi options:
- **design:** rookie, florist, dojo, courier, archer, deckhand, miko, ninja, fireMage, witch,
  wolfSwordsman, idol, brawler, botanist, mechanic, runner, knight, foxPriestess, stormNinja,
  sorceress, samurai, heroStudent, pirate, dragonGirl, monk, warlord, snowSpirit, oniScholar,
  tengu, sakuraKnight, goddess, voidRonin, isekaiHero
- **hair:** short, spiky, flame, messy, wild, bowl, long, bob, bald, antenna, undercut, ponytail,
  twintails, topknot, hime, braid, wavy, buns, mohawk, slick, shaggy, wolf, dragon, monk, hooded
- **hat:** wizard, witch, tricorn, straw, helmet, crown, hood, tokin, cap, flowercrown, halo,
  headband, goggles
- **prop:** staff, sword, katana, bow, wrench, mic, book, lantern, gohei, spear, shield, scythe,
  fan, bouquet, package, kunai, cutlass, orb
- **face:** smile, happy, stern, fang, closed, mask, cat, shy, determined, evil, calm, glow
- **tail / wings:** cat, fox, wolf, dragon, bunny, kitsune / angel, tengu, dragon, fairy, mecha
- **pattern:** plain, jacket, check, cloud, gi, vest, stripe, zip, flame, suit, floral, star
- **acc:** headband, cap, mask, blindfold, scarf, whiskers, marks, nose, horns, cape, sword,
  swords3, cloak, haori, collar, glasses, goggles, flower, eyepatch, catears

Other shapes: `critter` (cat / bunny), `fox`, `mecha`, `golem`, `spirit`.

**Themes outside the install:** Settings → *Data → Themes folder* opens `%APPDATA%\Isekai Desk\themes`. A theme placed there with the same `id` overrides the built-in one and survives reinstalls.

## Project layout
```
Source/
  main.js, preload.js      Electron shell: transparent overlay, click-through, tray, hotkey, multi-monitor, saves
  data/balance.json        All rules and numbers
  themes/isekai-desk/      The game content (theme.json, optional sprites/)
  src/core/                Game logic, no graphics (tested)
  src/world/world.js       Simulation: walking AI, food, events, worlds
  src/render/              Pixel helpers, character/prop shapes, world backdrops, renderer
  src/ui/                  Menu (ui.js), look (style.css), sounds
  src/assets/              Brand mark, wordmark, fonts (M PLUS Rounded 1c: SIL Open Font License)
  tools/make_branding.py   Icon + logo generator
  tools/build-release.js   Builds ../Play (portable) and ../Install (installer)
  tools/installer/         Install, uninstall and repair-shortcut scripts
  docs/                    Game logic notes, character origin list
```

Saves live in `%APPDATA%\Isekai Desk\saves\`, and settings in `settings.json` in the same folder.

## Dev aids
Environment variables for testing:
- `ISEKAI_USERDATA=<dir>` uses a separate save folder.
- `ISEKAI_OPEN=<tab>` opens a tab at start.
- `ISEKAI_SCREENSHOT=<png>` saves a screenshot and quits.
- `ISEKAI_EVAL=<js>` runs a script in the page; `window.__nest` exposes the game objects.
- `ISEKAI_DEVTOOLS=1` opens DevTools.

`npm run simulate -- [days] [hours per day] [seed]` plays the real game rules with a bot (fake clock) and prints when each level, rank and Book milestone is reached. Run it after changing `data/balance.json`.
