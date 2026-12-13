# PC FISH: reverse-engineered game logic

How this was produced:
- **REA** (`rea inspect-il2cpp-metadata`) on `global-metadata.dat` and `GameAssembly.dll`. This gave every class, field, method and string literal, plus native addresses.
- **UnityPy** to pull the CSV tables, localization text and serialized prefab values out of the `.assets` files.
- **Capstone** disassembly of individual methods to recover constants and formulas.

Raw outputs are in `../analysis/` (`dump_csharp.cs`, `nnpf_core.cs`, `text/*.txt`, `localization_en.txt`).

Engine: Unity 6, IL2CPP, URP 2D Pixel-Perfect at 100 px per world unit. Game code lives in namespace `NN.PF.*`.

---

## 1. Desktop shell
- `TransparentManager` makes the window borderless and transparent with DWM `ExtendFrameIntoClientArea`, keeps it topmost, and toggles **click-through** depending on whether the cursor is over the tank or UI. It also goes **dormant** (lowers FPS) when a fullscreen app is in front.
- `WindowManager` lets the player drag the tank around and keeps it on screen.
- Settings: Always on top, Launch at startup (registry `Run` key), Flip aquarium position (tank at the top of the screen), Overall/Aquarium/UI scale, Max FPS, "Game mode" (mouse passthrough), and hide goldfish & plankton.

## 2. Data model (save file, ES3)
```
GameData { tankLevel, tankExp, breedCount, breedTimestamp,
           fishTypeCollection: [type],            // species discovered
           fishCollection: {type: [variantName]}, // variants discovered
           fishList: [FishModel], decoList: [DecoModel],
           achievementCount: {type: n} }
FishModel { Id, Fish(variant), Type(species), Grade(1-5 stars), Level(rarity 0-5),
            Growth, BreedCount, BreedMaxCount, IsPlaced, IsLocked,
            BreedDatetime, BreedNextDatetime, Timestamp }
DecoModel { Id, Deco, IsPlaced, IsFlipX, PlaceOrderLayer, PlacePosition, Sort }
```

## 3. Catalog (CSV tables)
- **Species** (`fish_type`): `type, level(rarity), order, group, season`.
  - Rarity 0 is Basic (Goldfish). Then 1 Common, 2 Uncommon, 3 Rare, 4 Legendary, 5 Mythic.
  - There are 44 species. `season > 0` means a seasonal species that can only be crafted.
- **Variants** (`fish_list`): each species has grades ★1–★5, and the number of variants per grade shrinks: ★1 has 5, ★2 has 4, ★3 has 3, ★4 has 2, ★5 has 1. That makes 15 variants per species.
  - Variant id: `TYPE_LEVEL_GRADE_INDEX`, e.g. `FS00001_01_03_02`.
  - In the art, variants are **recolours of one base sprite**.
- **Large fish**: species whose sprite is 64 px instead of 32 px. They can only be placed at **tank level ≥ 4**.
- The basic Goldfish has 3 growth sprites (`_01`, `_02`, `_03`).

## 4. Tank progression (`tank_level`)
| lvl | requireExp | tankSize | placeCount | reward |
|---|---|---|---|---|
| 1 | 10 | 1 | 3 | basic fish, 3 decos |
| 2 | 50 | 2 | 4 | basic fish, deco |
| 3 | 200 | 3 | 5 | basic fish, deco |
| 4 | 500 | 4 | 6 | deco |
| 5 | 1000 | 5 | 7 | deco |
| 6 | 1700 | 6 | 8 | basic fish, deco |
| 7 | 2600 | 7 | 9 | deco |
| 8 | 3700 | 8 | 10 | deco |
| 9 | 5000 | 9 | 11 | deco |
| 10 | max | 10 | 12 | basic fish, deco |

- Level-up is **manual**: a "Level Up" button appears once `exp ≥ requireExp`.
- Tank dimensions per `tankSize` come from `GameManager.CheckTankSize` and are in world units: 1→2.0×0.80, 2→2.2×0.84, 3→2.4×0.88, 4→2.6×0.92, 5→2.8×0.96, 6→3.1×1.02, 7→3.3×1.06, 8→3.5×1.10, 9→3.7×1.14, 10→4.0×1.20.

**Experience sources** (from xrefs to `GameDataManager.AddExp`):
- A basic fish eating one plankton gives **+1** (`Plankton.TryEat`).
- Breeding gives **+10 per non-basic parent** (`UIBreed.<Breed>b__24_2`: `(2 - basicCount) * 10`).

## 5. Food / growth loop (the idle part)
**Plankton spawning** (`GameManager.Update`):
- Spawn interval depends on tank level: `<3` → 6 s, `<6` → 3 s, `<10` → 2 s, `10` → 1.5 s.
- At most 10 plankton are alive at once. 3 spawn at start.
- Each plankton bobs (amplitude 0.1, speed 0.5–1.2).

**Who eats** (`Fish.IsEatPlankton`): only **basic fish** with `growth < 10` that are not on their eat cooldown (6 s).

**Hunting**: scan every 0.25 s within radius 1.0, chase at speed 1.2, eat when within 0.2.

**Eating**: `growth += 1`, `exp += 1`.
- At growth 5 the sprite changes to the mid stage. At growth 10 it changes to the adult stage and the "Raise" achievement fires.
- A basic fish **must be fully grown to breed** ("Growing fish cannot be bred").

## 6. Swim AI (`Fish` prefab values)
- On each new target, speed is picked from [0.05, 0.5]. Turn speed is 2, using `vel = lerp(vel, dir*speed, min(1, turn*dt))`.
- Arrive distance 0.1. Idle 0–1.5 s, then a new random target.
- Vertical moves have a minimum travel of 0.35 of the free height, up or down at 50/50.
- Edge padding is 0.25. Facing flips when |vx| > 0.01. Sorting order is randomised in 2–4.
- **Click scare**: a click in the tank scares every fish within 0.5. Each one flees 0.6 away for 0.3 s. This counts toward the "Tap" achievement.
- Bubbles rise from random points (rise 0.1, duration 1.5 s, spin 1 s) and play a pop animation.

## 7. Breeding (server-side in the original, rebuilt from the client)
- Pick **2** fish. Each needs breeds left (`BreedCount < BreedMaxCount`, basic fish = ∞) and no cooldown.
- **Breed hearts**: max **5**. +1 every **420 s**. The refill catches up while the game is closed, from `breedTimestamp`.
- **Rarity of the child** comes from the `breed_level` table indexed by `parentA.level + parentB.level` (0–10). Weights are out of 10000:

| total | C | U | R | L | M |
|---|---|---|---|---|---|
| 0 | 10000 | | | | |
| 1 | 9000 | 1000 | | | |
| 2 | 7600 | 2000 | 400 | | |
| 3 | 4887 | 4163 | 950 | | |
| 4 | 3772 | 4428 | 1500 | 300 | |
| 5 | | 5049 | 4301 | 650 | |
| 6 | | 4048 | 4752 | 1000 | 200 |
| 7 | | | 5211 | 4439 | 350 |
| 8 | | | 4370 | 5130 | 500 |
| 9 | | | | 7000 | 3000 |
| 10 | | | | 4500 | 5500 |

- **Cooldowns** (`AddMinutes`): parents rest **3 min**, a newborn rests **7 min**.
- Species, grade and variant are rolled on the server, so they are **not observable**. In the rebuild they are config: species are uniform within the rolled rarity, and grade uses weights.

## 8. Merge (decompiled `UIMergeForecast`)
- **10 non-basic, unlocked fish** become one new fish.
- `avg = sum(level)/10`, `lo = floor(avg)+1`, `hi = ceil(avg)+1`, both capped at 5.
  - If `lo == hi`, the result is 100% `lo`.
  - Otherwise `p = round((avg - floor(avg))*100)`, giving `P(lo) = 100-p` and `P(hi) = p`.
- So 10 Commons always give an Uncommon, and a mix of Commons and Uncommons interpolates between Uncommon and Rare.
- **Seasonal craft** (`fish_season_recipe`): a seasonal species at grade g needs a specific set of materials. For example ★1 needs 1× a key fish + 3×A + 3×B + 3×C, and ★g+1 needs the ★g seasonal fish + three ★g+1 materials.

## 9. Achievements
- Counters: Raise, Breed, Merge, Trade, Tank, Deco, Species, Rare/Legendary/Myth ★3/★4/★5, Perfect<rarity>, Tap, Craft.
- Thresholds come from `achievement_v1.3`.

## 10. Online-only features (not rebuilt)
Steam login, server-side RNG, Steam Inventory trade/market, friend invites (+hearts), coupons, DLC decoration packs, seasons calendar.
