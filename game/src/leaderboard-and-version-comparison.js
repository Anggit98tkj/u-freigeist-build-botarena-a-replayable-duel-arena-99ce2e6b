// Round-robin leaderboard and version comparison, both driven by the real duel engine.
import { runDeterministicDuel } from './duel-engine-sealed-bid-rules.js';

export const LEADERBOARD_SEEDS = ['arena-1', 'arena-2', 'arena-3', 'arena-4', 'arena-5'];

// Every pair, both seat orders, on the same five seeds. League points: 3 win, 1 draw, 0 loss.
export function runRoundRobinLeaderboard(bots, seeds = LEADERBOARD_SEEDS) {
  const rows = new Map(bots.map((b) => [b.name, {
    name: b.name, style: b.style, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, totalScore: 0, averageScore: 0,
  }]));
  const pairResults = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    const pair = { a: bots[i].name, b: bots[j].name, aWins: 0, draws: 0, bWins: 0 };
    for (const [first, second] of [[bots[i], bots[j]], [bots[j], bots[i]]]) { // both seat orders
      for (const seed of seeds) {
        const log = runDeterministicDuel(first, second, seed);
        for (const bot of [first, second]) {
          const row = rows.get(bot.name);
          row.played++; row.totalScore += log.totals[bot.name];
          if (log.winner === 'draw') { row.draws++; row.leaguePoints += 1; }
          else if (log.winner === bot.name) { row.wins++; row.leaguePoints += 3; }
          else row.losses++;
        }
        if (log.winner === 'draw') pair.draws++;
        else if (log.winner === pair.a) pair.aWins++;
        else pair.bWins++;
      }
    }
    pairResults.push(pair);
  }
  const table = [...rows.values()];
  for (const row of table) row.averageScore = row.played ? row.totalScore / row.played : 0;
  table.sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
  return { table, pairResults, seeds, duelsPlayed: table.reduce((s, r) => s + r.played, 0) / 2 };
}

export const COMPARISON_SEEDS = ['compare-1', 'compare-2', 'compare-3', 'compare-4', 'compare-5'];

// Version X and version Y each face the same three opponents on the same seeds.
// Lists every order whose winner or profit changed between the X run and the Y run.
export function compareBotVersionsOnSameOpponentsAndSeeds(versionX, versionY, opponents, seeds = COMPARISON_SEEDS) {
  const perOpponent = [];
  const changedOrders = [];
  const totals = {
    x: { wins: 0, draws: 0, losses: 0, score: 0, opponentScore: 0 },
    y: { wins: 0, draws: 0, losses: 0, score: 0, opponentScore: 0 },
  };
  for (const opponent of opponents) {
    const row = { opponent: opponent.name, xWins: 0, xDraws: 0, xLosses: 0, yWins: 0, yDraws: 0, yLosses: 0, xScore: 0, yScore: 0 };
    for (const seed of seeds) {
      const logX = runDeterministicDuel(versionX, opponent, seed);
      const logY = runDeterministicDuel(versionY, opponent, seed);
      for (const [log, version, key] of [[logX, versionX, 'x'], [logY, versionY, 'y']]) {
        const t = totals[key];
        t.score += log.totals[version.name]; t.opponentScore += log.totals[opponent.name];
        if (log.winner === 'draw') t.draws++; else if (log.winner === version.name) t.wins++; else t.losses++;
      }
      row.xScore += logX.totals[versionX.name]; row.yScore += logY.totals[versionY.name];
      if (logX.winner === 'draw') row.xDraws++; else if (logX.winner === versionX.name) row.xWins++; else row.xLosses++;
      if (logY.winner === 'draw') row.yDraws++; else if (logY.winner === versionY.name) row.yWins++; else row.yLosses++;
      for (let leg = 0; leg < 2; leg++) for (let s = 0; s < 30; s++) {
        const sx = logX.legs[leg].steps[s], sy = logY.legs[leg].steps[s];
        const outcomeX = sx.winnerName === versionX.name ? 'version wins +' + sx.profit : (sx.winnerName ? opponent.name + ' wins +' + sx.profit : 'nobody');
        const outcomeY = sy.winnerName === versionY.name ? 'version wins +' + sy.profit : (sy.winnerName ? opponent.name + ' wins +' + sy.profit : 'nobody');
        if (outcomeX !== outcomeY) changedOrders.push({
          opponent: opponent.name, seed, leg: leg + 1, orderIndex: s + 1, size: sx.size, ceiling: sx.ceiling,
          xBid: versionBidInStep(sx, versionX.name), yBid: versionBidInStep(sy, versionY.name), outcomeX, outcomeY,
        });
      }
    }
    perOpponent.push(row);
  }
  const duels = opponents.length * seeds.length;
  return {
    versionX: versionX.name, versionY: versionY.name, seeds, perOpponent, changedOrders, totals,
    averageDifference: (totals.y.score - totals.x.score) / duels,
    duelsPerVersion: duels,
  };
}

export function versionBidInStep(step, versionName) {
  const seat = step.seats.find((s) => s.name === versionName);
  return seat ? seat.bid : null;
}
