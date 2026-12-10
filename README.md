# makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Ldz177/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Ldz177/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

**When the Mountain Calls** — an original ASCII roguelike in the browser. One `@` adventurer crosses a seeded mountain pass of nine connected regions (Base Camp, Pine Forest, Scree Slope, Old Shrine, Windy Gap, Cold Tarn, the Cliff, Hermit Hut, the Summit), one keyboard turn at a time. Each seed sets exactly one quest — recover the Sun Idol, break the shrine curse, or drive out the beast — and a true clue points the way. The gear you find opens the way: a rope crosses the chasm, a torch enters the dark cave, a warm coat walks the summit snow, a charm stands on cursed ground. Finish the quest and the pass changes behind you — a rockslide seals the high road, a goat track opens below the tarn, and the patrols shift. Death ends the run, and the run reports its outcome.

The heart of the game is the ordinary encounter. When a wolf blocks the trail you choose: **fight** (trade blows), **throw a stone** (it may flee), **sneak past** (better in cover, fatal when it fails), or **retreat** (give ground, it may follow). Every choice has a price, and the wrong one kills you.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network requests, no external assets — just static files under `game/`. `?seed=N` fixes the mountain; `?shot=start|play|return|end&seed=N` stages a screenshot scene (see `shots.json`).

## How to play

- **Move:** Arrow keys, WASD, or HJKL (YUBN for diagonals)
- **`.`** wait a turn · **`G`** pick up gear · **`E`** eat a herb (+6 HP)
- **`1`–`4`** (or `5` for the beast) choose in an encounter
- **`P`** pause · **`Enter`** start / climb again

Find the gear first, follow the clue, finish the one quest, and get back to the campfire at Base Camp alive.

## Structure

- `game/src/config.js` — tuning, regions, quests, gear, palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — map generation, turns, foes, encounters, quests, the changed pass
- `game/src/render.js` — canvas ASCII rendering, panels, menus, title and end screens
- `game/src/input.js` — keyboard input, one keydown is one turn
- `game/src/shots.js` — deterministic autopilot that stages the screenshot scenes
- `game/src/main.js` — boot and the one loop

## Credits

All ASCII art original · no external assets

---

<sub>Entered on [make.fun](https://make.fun/?ref=Ldz177&utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
