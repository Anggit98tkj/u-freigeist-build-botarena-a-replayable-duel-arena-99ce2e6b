// Developer page support: the bot interface contract plus JSON export and import of a full duel log.
import { hashDuelLog, runDeterministicDuel } from './duel-engine-sealed-bid-rules.js';
import { findBuiltInBotByName } from './built-in-bot-strategies.js';

export const BOT_INTERFACE_EXAMPLE = [
  '// A bot is a JavaScript function: visible state in, one hidden bid (or null = pass) out.',
  'export function myBot(state) {',
  '  // state: { seed, leg, seat, orderIndex, ordersLeft, orderSize (1-5),',
  '  //          priceCeiling (8-28), costPerUnit (3), ownCost, ownCapacityLeft, ownScore }',
  '  if (state.ownCapacityLeft < state.orderSize) return null;      // pass: no capacity',
  '  const bid = state.ownCost + 2;                                  // 2 pts profit',
  '  return bid <= state.priceCeiling ? bid : null;                  // valid: cost < bid <= ceiling',
  '}',
  '// Register it in BUILT_IN_BOTS (built-in-bot-strategies.js) with a name and style,',
  '// then it appears in the arena, replay, leaderboard and version comparison.',
].join('\n');

export function exportDuelLogAsJson(log) {
  return JSON.stringify(log, null, 2);
}

export function downloadDuelLogJsonFile(log) {
  const blob = new Blob([exportDuelLogAsJson(log)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'botarena-' + log.botA + '-vs-' + log.botB + '-seed-' + log.seed + '.json';
  link.click();
  URL.revokeObjectURL(link.href);
}

// Import validates the shape, re-runs the duel from seed + bot names, and checks the hash matches,
// so an imported log is proven to be the deterministic replay of that seed, not edited numbers.
export function importDuelLogFromJson(jsonText) {
  let parsed;
  try { parsed = JSON.parse(jsonText); } catch (err) { return { ok: false, error: 'Not valid JSON: ' + err.message }; }
  if (!parsed || parsed.format !== 'botarena-duel-log/v1') return { ok: false, error: 'Missing format "botarena-duel-log/v1".' };
  if (!parsed.seed || !parsed.botA || !parsed.botB) return { ok: false, error: 'Log needs seed, botA and botB.' };
  if (!Array.isArray(parsed.orders) || parsed.orders.length !== 30) return { ok: false, error: 'Log must hold exactly 30 orders.' };
  if (!Array.isArray(parsed.legs) || parsed.legs.length !== 2) return { ok: false, error: 'Log must hold two legs (seats swapped).' };
  const recomputed = runDeterministicDuel(findBuiltInBotByName(parsed.botA), findBuiltInBotByName(parsed.botB), parsed.seed);
  const hashMatches = parsed.hash === recomputed.hash && hashDuelLog(parsed) === recomputed.hash;
  return {
    ok: true, log: recomputed, importedHash: parsed.hash, recomputedHash: recomputed.hash, hashMatches,
    message: hashMatches
      ? 'Imported and verified: re-running seed "' + parsed.seed + '" reproduces hash ' + recomputed.hash + ' exactly.'
      : 'Imported, but hash differs (file ' + parsed.hash + ' vs recomputed ' + recomputed.hash + '): showing the true deterministic replay.',
  };
}
