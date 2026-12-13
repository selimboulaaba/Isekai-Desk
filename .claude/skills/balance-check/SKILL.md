---
name: balance-check
description: Measure how a change affects progression pace with the simulator before and after editing data/balance.json or any rule that touches exp, power, rewards or timers. Use when adding a reward source or a multiplier, or when the owner says something feels too fast, slow, easy or hard.
---

# Balance check

The simulator (`tools/simulate-progression.mjs`) drives the real `Game` class with a fake clock and a bot that feeds, recruits, fuses, places the strongest characters, catches Dragon Balls and fights bosses. It does **not** play expeditions, the Depths, the shop or the festival shop: reason about those separately (cap their rewards as a share of a level, like `expeditions.durations[].capPct`).

```bash
npm run simulate -- 6 8 1     # days, hours played per day, seed
```

Compare like with like:

1. Run 3 seeds before the change, then the same 3 after.
2. To isolate one system, override numbers without editing files:
   ```bash
   echo '{"affinity":{"powerPerTier":0}}' > off.json
   SIM_OVERRIDE=off.json node tools/simulate-progression.mjs 6 8 1
   ```
3. Read the right line: `REINCARNATION #1` gives the length of the first life. Sessions are 8 h a day, so "day 1.3" (late in the day-2 session) and "day 2.0" (finished overnight) are both about 16 h of active play. Judge active hours, not the raw day number.

Targets: a perfect player reaches level 10 in about 2 days of 8 h sessions (about 16 active hours); casual players take one to two weeks. Each later life takes about 2 days. The Book should take months.

Watch for double counting. A multiplier inside `powerMult` already reaches snack exp, boss damage and offline training, so do not add it again in `feed`.
