# Senja Cup

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun rank](https://make.fun/badge/best-soccer-game-20261207-1600/fitriwln197-ctrl/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![make.fun reward](https://make.fun/badge/best-soccer-game-20261207-1600/fitriwln197-ctrl/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**Senja Cup** is a complete 5-a-side soccer game that plays offline in a desktop browser — no build step, no network, no external assets. Senja FC (sunset orange) takes on Bulan FC (moonlight blue) in a 90-second match under the floodlights of a sunset stadium, with a live crowd, procedural sound, and a full-time whistle.

Entry for the [make.fun bounty “Make the best soccer game”](https://make.fun/bounty/best-soccer-game-20261207-1600).

## How to play

Serve the game and open it in a desktop browser:

```sh
node serve.ts
# game/ is on http://localhost:8080
```

| Control | Action |
|---|---|
| WASD / arrow keys | Move the highlighted player |
| Shift | Sprint (drains stamina) |
| Space (hold, release) | Shoot — the longer you hold, the harder and higher the shot |
| X | Pass to the best-placed teammate |
| Space near the carrier | Tackle lunge to win the ball back |
| Mouse click | Steer the player there (click far ahead with the ball to shoot there) |
| Touch | Virtual joystick + TEMBAK / OPER buttons |
| M | Mute / unmute · P — pause · Enter — kick-off / play again |

The match lasts 90 seconds of real time. The clock counts up like a real match clock (00:00 → 01:30), then the full-time whistle blows and the result screen offers an instant rematch.

## What is inside

- **A real match:** kickoff, goals with celebrations, a full-time result, instant Play Again.
- **Two teams that play:** teammates hold shape and support the ball; opponents press, attack and defend; both goalkeepers track the ball and dive at shots. The away team gets faster and bolder as the clock runs down.
- **Decisions that matter:** shot power and aim, pass timing, tackle timing, and sprint stamina all change the outcome.
- **Feel:** a ball that rises off a struck shot and bounces off the posts, goal explosions with confetti and screen shake, floating GOOOL! text, and a crowd that roars — every sound synthesized live with the Web Audio API.
- **Look:** a sunset stadium with floodlight glow, a crowd of thousands, mowed pitch stripes, marked boxes and arcs, and two goals with nets — all drawn in Canvas, no images.

## Source layout

| File | One job |
|---|---|
| `game/src/config.js` | Every number that tunes the match |
| `game/src/random.js` | Seeded RNG for deterministic screenshot scenes |
| `game/src/audio.js` | Procedural Web Audio sounds + crowd |
| `game/src/input.js` | Keyboard, mouse and touch, folded into one state |
| `game/src/ball.js` | Ball physics: roll, bounce, posts, rising shots |
| `game/src/players.js` | Players, formation, stamina, tackles |
| `game/src/ai.js` | Teammate support, opponent attack/defense, goalkeepers |
| `game/src/world.js` | The match state machine, possession, goals, clock |
| `game/src/particles.js` | Pooled particles, floating text, screen shake |
| `game/src/render.js` | The stadium, pitch, HUD, and every screen |
| `game/src/shots.js` | Deterministic staged scenes for the screenshots |
| `game/src/main.js` | Canvas setup, fixed-timestep loop, wiring |

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own code, staged through `?shot=cover|play|goal|fulltime` (see `shots.json`): the cover catches a goal celebration, the second a live passage of play, the third another goal, and the fourth the full-time screen.

## License

MIT — see [LICENSE](LICENSE).
