// Built-in deterministic bots. Bot interface: create(seed, leg) returns bid(visibleState),
// which returns one hidden integer bid, or null to pass. visibleState holds only what a bot
// may see: order size, price ceiling, own cost, own capacity left, own score, orders left, seat.
import { createSeededRandom } from './duel-engine-sealed-bid-rules.js';

export function clampBidIntoValidRange(bid, state) {
  if (state.ownCapacityLeft < state.orderSize) return null;
  const lowestValid = state.ownCost + 1;
  if (lowestValid > state.priceCeiling) return null; // no bid can be both above cost and under ceiling
  return Math.max(lowestValid, Math.min(state.priceCeiling, Math.round(bid)));
}

export function sprintBotBidsLowToWinVolume() {
  return (state) => clampBidIntoValidRange(state.ownCost + 1 + (state.orderSize >= 4 ? 1 : 0), state);
}

export function margeBotBidsForMargin() {
  // Asks about 2.2 pts profit per unit, never below cost+2, capped by the ceiling.
  return (state) => clampBidIntoValidRange(state.ownCost + Math.max(2, Math.round(state.orderSize * 2.2)), state);
}

export function taktikBotAdaptsToCapacityAndOrdersLeft(marginScale = 1) {
  return (state) => {
    const capacityPerOrderLeft = state.ownCapacityLeft / Math.max(1, state.ordersLeft);
    const headroom = state.priceCeiling - state.ownCost;
    if (headroom <= 0) return null;
    // Scarce capacity (many orders left, little capacity): charge more, skip thin orders.
    // Plentiful capacity near the end: bid low so capacity is not wasted.
    let share = 0.45;
    if (capacityPerOrderLeft < 0.9) share = 0.78;
    else if (capacityPerOrderLeft < 1.6) share = 0.6;
    else if (state.ordersLeft <= 6) share = 0.18;
    if (capacityPerOrderLeft < 0.7 && headroom < 4) return null; // save capacity for richer orders
    return clampBidIntoValidRange(state.ownCost + Math.max(1, Math.round(headroom * share * marginScale)), state);
  };
}

export function zufallFixBotSeededPseudoRandom(seed, leg) {
  const rnd = createSeededRandom('zufall-fix:' + seed + ':leg' + leg);
  return (state) => {
    const roll = rnd();
    if (roll < 0.12) return null; // seeded pass
    const headroom = state.priceCeiling - state.ownCost;
    if (headroom <= 0) return null;
    return clampBidIntoValidRange(state.ownCost + 1 + Math.floor(rnd() * headroom), state);
  };
}

export function sparsamBotGuardsCapacityForBigOrders() {
  return (state) => {
    if (state.orderSize <= 2 && state.ordersLeft > 8) return null; // wait for bigger orders
    return clampBidIntoValidRange(state.ownCost + Math.max(2, state.orderSize), state);
  };
}

function namedBot(name, style, description, makeBidFunction) {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, style, description,
    create(seed, leg) { const bid = makeBidFunction(seed, leg); bid.botName = name; return bid; },
  };
}

export const BUILT_IN_BOTS = [
  namedBot('Sprint', 'volume', 'Bids cost+1 (cost+2 on big orders) to win as many orders as capacity allows.', () => sprintBotBidsLowToWinVolume()),
  namedBot('Marge', 'margin', 'Bids for about 2.2 points profit per capacity unit, capped by the ceiling.', () => margeBotBidsForMargin()),
  namedBot('Taktik v1', 'adaptive', 'Adapts its margin to remaining capacity versus orders left; skips thin orders when capacity is scarce.', () => taktikBotAdaptsToCapacityAndOrdersLeft(1)),
  namedBot('Taktik v2', 'adaptive, tuned', 'Version 2 of Taktik: same capacity logic, margins scaled by 1.2 for more profit per unit won.', () => taktikBotAdaptsToCapacityAndOrdersLeft(1.2)),
  namedBot('Zufall-fix', 'seeded random', 'Seeded pseudo-random bids (same seed, same bids); passes about one order in eight.', (seed, leg) => zufallFixBotSeededPseudoRandom(seed, leg)),
  namedBot('Sparsam', 'patient', 'Passes small early orders and guards its 24 capacity for larger, richer orders.', () => sparsamBotGuardsCapacityForBigOrders()),
];

export function findBuiltInBotByName(name) {
  return BUILT_IN_BOTS.find((b) => b.name === name) || BUILT_IN_BOTS[0];
}
