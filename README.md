# Last Light — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/wzqdurl/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/wzqdurl/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Stranded in a frozen pine forest with one campfire between you and the dark. **Last Light** is a complete, original top-down survival game that runs offline in a desktop browser from its own files: chop pines for wood, gather berries, hunt rabbits, keep the fire fed through the night — and when the sun goes down, the wolves come out of the treeline. From the third night, something bigger walks the forest. How many dawns can you see?

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests, no external assets — every sprite is drawn in code and every sound is synthesized with WebAudio.

## How to play

| Input | Action |
| --- | --- |
| WASD / Arrows | Move |
| Mouse + Click / Space | Swing the axe — chop trees and rocks, hunt rabbits, fight wolves |
| E | Gather berries from a bush |
| Q | Eat — cooked meat first, then berries, then raw meat (risky) |
| F | Feed the fire with wood (or relight it: 2 wood) |
| C | Cook raw meat at a lit fire |
| R | Build a stone ring (5 stone) — the fire burns slower |
| Shift | Sprint — hunger drains faster |
| P / Esc · M | Pause · Mute · Enter start / restart |
| Touch | Drag to walk toward your finger, tap to swing |

- **Three needs, always falling.** Hunger drains all day; warmth drains at night and in a storm, and only the fire puts it back. Let either hit zero and your health follows.
- **The fire is the game.** It burns fuel faster at night. Feed it wood (F) or it goes out — and a dark, freezing forest is where runs end.
- **Days are 150 seconds: 90 of light, 60 of night.** Each dawn is worth 1,000 points. Wolves spawn at dusk — one the first night, more as the days pass. A bear joins from night three.
- **Rabbits flee, wolves hunt, bears maul.** A wolf is two axe swings; a bear is ten. Both drop raw meat — cook it, don't eat it raw.
- **Snowstorms** roll in on some days: twice as cold, half the sight.
- **Best score** is kept on your machine between runs.

## Files

- `game/index.html` + `game/style.css` — the page shell
- `game/src/config.js` — tuning, world size, day/night, creatures, palette
- `game/src/random.js` — seeded RNG for reproducible runs
- `game/src/world.js` — forest generation, wolf and bear spawns
- `game/src/game.js` — the simulation: needs, fire, animals, scoring
- `game/src/audio.js` — WebAudio synth: wind, fire crackle, howls, chops
- `game/src/render.js` — the forest, the firelight, night darkness, HUD, screens
- `game/src/shots.js` — deterministic `?shot=` scenes for screenshots
- `game/src/input.js` — keyboard, mouse and touch
- `game/src/main.js` — bootstrap and the fixed-step loop
- `main.ts` — the make.fun hand-in program (Node 22, stdlib only)
- `screenshots/` — real renders of this game, taken with Playwright

## Screenshots

1. Title screen · 2. Chopping pines in daylight · 3. Night — wolves at the firelight · 4. The long night took you

---

<sub>Entered on [make.fun](https://make.fun/?ref=wzqdurl&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
