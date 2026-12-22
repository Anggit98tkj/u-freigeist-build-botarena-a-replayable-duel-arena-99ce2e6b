[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Anggit98tkj/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Anggit98tkj/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

# BotArena — a replayable duel arena for autonomous bots

Two bot strategies bid on delivery orders in sealed-bid duels. Watch a duel live,
replay a loss order by order from its seed, check the round-robin leaderboard, and
compare two versions of your bot on identical opponents and seeds.

Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

## How to open

No build step, no network, no dependencies. Serve the `game/` folder with any static
file server and open it in desktop Chrome, for example:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

(ES modules need a server; opening `index.html` by double-click will not load them.)

Hand-in check (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## The duel rules

- Exactly 30 delivery orders per duel, each 1 to 5 capacity units with a price
  ceiling of 8 to 28 points. Orders are generated deterministically from the seed.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per unit.
- On every order both bots see the order size, the price ceiling and their own
  remaining capacity, and hand in one hidden integer bid, or pass.
- A bid is valid only above the bot's cost, at or below the ceiling, and with
  enough capacity left. The lowest valid bid wins; equal bids go to Seat 1
  (fixed seat priority, shown on screen). No valid bid: nobody wins the order.
- The winner spends the capacity and earns its bid minus its cost.
- The same 30 orders are played twice with the seats swapped (capacity resets to
  24). The higher total score wins the duel; equal totals are a draw.
- Determinism: the same seed and the same two bots always produce exactly the
  same duel log. The seed and a short hash of the duel log are shown on the arena
  and replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back through all 60 orders (30 per leg), with both bids, the
   winner, capacity left, running score and a why explanation per order.
2. **Replay** — open any finished duel from its seed and step through every
   order; each step explains why the order was won or lost, and a full table
   lists every bid, winner and running score.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, five seeds) with wins, draws, losses, league points (3 per win,
   1 per draw), average score and a head-to-head table.
4. **Version comparison** — run version X and version Y against the same three
   opponents on the same five seeds; see totals, records, per-opponent
   differences and every order where the result changed.
5. **Developer** — the bot interface, the built-in bot list, and JSON export
   (download or copy) and import of a full duel log. Import re-runs the duel
   from the seed and verifies the log hash before opening it in Replay.

## Built-in bots

All deterministic: **Sprint** (bids low to win volume), **Marge** (bids for
margin), **Taktik v1** and **Taktik v2** (adapt margin to remaining capacity
versus orders left; v2 scales margins by 1.2), **Zufall-fix** (seeded
pseudo-random) and **Sparsam** (guards capacity for bigger orders).

## Bot interface and adding a bot

A bot is a JavaScript function that receives the visible state and returns one
integer bid, or `null` to pass:

```js
export function myBot(state) {
  // state: { seed, leg, seat, orderIndex, ordersLeft, orderSize (1-5),
  //          priceCeiling (8-28), costPerUnit (3), ownCost,
  //          ownCapacityLeft, ownScore }
  if (state.ownCapacityLeft < state.orderSize) return null;
  const bid = state.ownCost + 2;
  return bid <= state.priceCeiling ? bid : null;
}
```

To add a bot, write the function in `game/src/built-in-bot-strategies.js` and
register it in `BUILT_IN_BOTS` with a name, style and description. It then
appears in the arena, replay, leaderboard and version comparison automatically.
Keep it deterministic (seed any randomness from the seed argument, like
Zufall-fix) so replays stay exact.

## Layout

- `game/index.html` — page shell and styles (offline, no external requests)
- `game/src/duel-engine-sealed-bid-rules.js` — seeded orders, bid validation,
  leg/duel runner, why explanations, duel-log hash
- `game/src/built-in-bot-strategies.js` — bot interface helpers and the six bots
- `game/src/leaderboard-and-version-comparison.js` — round-robin and version diff
- `game/src/developer-bot-interface-and-duel-log-json.js` — interface example,
  JSON export and import with hash verification
- `game/src/arena-replay-leaderboard-screens.js` — the five screens
- `main.ts` — hand-in: copies `game/` and `screenshots/` to `/output`, writes
  `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — live duel, replay, leaderboard, version comparison
