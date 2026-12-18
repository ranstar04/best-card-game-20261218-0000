# Emberfall — Duel of the Ashen Court

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/ranstar04/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/ranstar04/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

A complete, original card duel that runs offline in a desktop browser from
static files — no build step, no network, no assets. Every card, keeper,
portrait and sound is generated in code.

## The game

You are the Ember Knight. Three keepers of the Ashen Court stand between you
and the ember crown: Mira the Thorn Acolyte, Corvin the Tide Warden, and
Seraphelle the Ashen Queen herself.

- **The Chain** — play cards of the same suit back to back in one turn and each
  chained card grows: +2, then +4, then +6… Star cards keep any chain alive.
- **The weakness wheel** — Ember beats Thorn, Thorn beats Tide, Tide beats
  Ember. Striking a keeper's weakness deals +3 bonus damage.
- **Telegraphed intents** — the keeper's next move is always face-up, so every
  turn is a real decision: race, guard, or set up the chain.
- **A growing deck** — win a duel, draft one of three rare cards, mend 8 life,
  and face the next keeper stronger than before.
- Shield, burn, drain, pierce, energy that grows every three turns, synthesized
  WebAudio sound, particles, screen shake, pause / help / mute.

## Play

Serve the `game/` folder with any static server and open `index.html`, or just
open the file in Chrome. Mouse: click cards and buttons. Keyboard: `1-8` play
a card, `Enter` end turn, `H` help, `P` pause, `M` mute, `R` restart.

## Layout

- `game/index.html` — the page; loads `game/src/main.js`
- `game/src/cards.js` — suits, the 20-card catalogue, the three keepers
- `game/src/audio.js` — generated WebAudio sound and ambient pad
- `game/src/main.js` — duel rules, AI intents, rendering, input, screenshots staging
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — title, mid-chain duel, victory and defeat, rendered by the game itself

## License

MIT — see `LICENSE`.
