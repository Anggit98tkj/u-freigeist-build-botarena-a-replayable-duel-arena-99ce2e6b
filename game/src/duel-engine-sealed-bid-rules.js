// BotArena duel engine: exactly 30 sealed-bid delivery orders, played twice with seats swapped.
// Rules: size 1-5 units, ceiling 8-28 pts, each bot starts each leg with 24 capacity, cost 3/unit.
// A bid is valid only above cost, at or below the ceiling, with enough capacity. Lowest valid bid
// wins; equal bids go to Seat 1 (fixed seat priority). Winner spends capacity, earns bid minus cost.
// No valid bid: the order goes to nobody. Higher total over both legs wins; equal totals draw.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'Seat 1 wins equal bids (fixed)';

export function hashSeedTextToUint32(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function createSeededRandom(seedText) {
  let a = hashSeedTextToUint32(seedText) || 1;
  return function nextSeededRandom() { // mulberry32: same seed, same stream, every time
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateThirtyOrdersFromSeed(seed) {
  const rnd = createSeededRandom('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({ index: i + 1, size: 1 + Math.floor(rnd() * 5), ceiling: 8 + Math.floor(rnd() * 21) });
  }
  return orders;
}

export function validateBidAgainstRules(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'not a whole number' };
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity (' + capacityLeft + ' left, needs ' + order.size + ')' };
  if (bid <= COST_PER_UNIT * order.size) return { valid: false, reason: 'at or below cost ' + (COST_PER_UNIT * order.size) };
  if (bid > order.ceiling) return { valid: false, reason: 'above ceiling ' + order.ceiling };
  return { valid: true, reason: 'valid' };
}

export function explainWhyOrderWasWonOrLost(step) {
  const [a, b] = step.seats;
  if (!a.valid && !b.valid) return 'Nobody wins: no valid bid (' + a.name + ': ' + a.reason + '; ' + b.name + ': ' + b.reason + '). Capacity and scores unchanged.';
  if (a.valid && !b.valid) return a.name + ' wins unopposed: only valid bid (' + b.name + ': ' + b.reason + '). Earns ' + a.bid + ' - ' + step.cost + ' cost = +' + step.profit + '.';
  if (!a.valid && b.valid) return b.name + ' wins unopposed: only valid bid (' + a.name + ': ' + a.reason + '). Earns ' + b.bid + ' - ' + step.cost + ' cost = +' + step.profit + '.';
  if (a.bid === b.bid) return 'Equal bids ' + a.bid + ' = ' + b.bid + ': fixed seat priority gives the order to Seat 1 (' + a.name + '). Earns ' + a.bid + ' - ' + step.cost + ' cost = +' + step.profit + '.';
  const w = step.winnerSeat === 1 ? a : b, l = step.winnerSeat === 1 ? b : a;
  return w.name + ' wins with the lowest valid bid ' + w.bid + ' vs ' + l.bid + '. Earns ' + w.bid + ' - ' + step.cost + ' cost = +' + step.profit + ', spends ' + step.size + ' capacity.';
}

// One leg: seat1Bot / seat2Bot are bid functions (visibleState) -> integer bid | null (pass).
export function playOneLegOfThirtyOrders(orders, seatBots, seed, legNumber) {
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const steps = [];
  for (const order of orders) {
    const bids = seatBots.map((bot, seat) => {
      const visibleState = {
        seed, leg: legNumber, seat: seat + 1, orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index + 1,
        orderSize: order.size, priceCeiling: order.ceiling,
        costPerUnit: COST_PER_UNIT, ownCost: COST_PER_UNIT * order.size,
        ownCapacityLeft: capacity[seat], ownScore: score[seat],
      };
      const raw = bot(visibleState);
      return raw === null || raw === undefined ? null : raw;
    });
    const checks = bids.map((bid, seat) => validateBidAgainstRules(bid, order, capacity[seat]));
    let winnerSeat = 0;
    if (checks[0].valid && checks[1].valid) winnerSeat = bids[0] <= bids[1] ? 1 : 2; // tie: Seat 1
    else if (checks[0].valid) winnerSeat = 1;
    else if (checks[1].valid) winnerSeat = 2;
    const cost = COST_PER_UNIT * order.size;
    let profit = 0;
    if (winnerSeat) {
      profit = bids[winnerSeat - 1] - cost;
      capacity[winnerSeat - 1] -= order.size;
      score[winnerSeat - 1] += profit;
    }
    const step = {
      leg: legNumber, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost,
      seats: seatBots.map((bot, seat) => ({
        seat: seat + 1, name: bot.botName, bid: bids[seat], valid: checks[seat].valid, reason: checks[seat].reason,
        capacityAfter: capacity[seat], scoreAfter: score[seat],
      })),
      winnerSeat, winnerName: winnerSeat ? seatBots[winnerSeat - 1].botName : null, profit,
    };
    step.why = explainWhyOrderWasWonOrLost(step);
    steps.push(step);
  }
  return { leg: legNumber, seatNames: seatBots.map((b) => b.botName), steps, legScores: score.slice(), capacityLeft: capacity.slice() };
}

// Full duel: same 30 orders twice, seats swapped, capacity reset to 24 for leg 2.
export function runDeterministicDuel(botA, botB, seed) {
  const orders = generateThirtyOrdersFromSeed(seed);
  const leg1 = playOneLegOfThirtyOrders(orders, [botA.create(seed, 1), botB.create(seed, 1)], seed, 1);
  const leg2 = playOneLegOfThirtyOrders(orders, [botB.create(seed, 2), botA.create(seed, 2)], seed, 2);
  const totalA = leg1.legScores[0] + leg2.legScores[1];
  const totalB = leg1.legScores[1] + leg2.legScores[0];
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed), botA: botA.name, botB: botB.name,
    seatPriority: SEAT_PRIORITY, orders, legs: [leg1, leg2],
    totals: { [botA.name]: totalA, [botB.name]: totalB },
    winner: totalA === totalB ? 'draw' : (totalA > totalB ? botA.name : botB.name),
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const canonical = JSON.stringify([log.seed, log.botA, log.botB, log.orders,
    log.legs.map((l) => l.steps.map((s) => [s.seats[0].bid, s.seats[1].bid, s.winnerSeat, s.profit]))]);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57; // cyrb53
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

export function flattenDuelStepsWithRunningTotals(log) {
  const running = { [log.botA]: 0, [log.botB]: 0 };
  const flat = [];
  for (const leg of log.legs) for (const step of leg.steps) {
    if (step.winnerName) running[step.winnerName] += step.profit;
    flat.push({ ...step, runningTotals: { ...running } });
  }
  return flat;
}
