// BotArena screens: arena live duel, replay from seed, leaderboard, version comparison, developer page.
// Every screen is driven by runDeterministicDuel from the real engine; nothing is hard-coded.
import { runDeterministicDuel, flattenDuelStepsWithRunningTotals, SEAT_PRIORITY } from './duel-engine-sealed-bid-rules.js';
import { BUILT_IN_BOTS, findBuiltInBotByName } from './built-in-bot-strategies.js';
import { runRoundRobinLeaderboard, compareBotVersionsOnSameOpponentsAndSeeds } from './leaderboard-and-version-comparison.js';
import { BOT_INTERFACE_EXAMPLE, exportDuelLogAsJson, downloadDuelLogJsonFile, importDuelLogFromJson } from './developer-bot-interface-and-duel-log-json.js';

const $ = (id) => document.getElementById(id);
const botOptions = (selected) => BUILT_IN_BOTS.map((b) =>
  '<option' + (b.name === selected ? ' selected' : '') + '>' + b.name + '</option>').join('');

function makeDuelState(botAName, botBName, seed) {
  const log = runDeterministicDuel(findBuiltInBotByName(botAName), findBuiltInBotByName(botBName), seed);
  return { botAName, botBName, seed: String(seed), log, flat: flattenDuelStepsWithRunningTotals(log), pos: 0, timer: null };
}
const arena = makeDuelState('Marge', 'Taktik v1', 'duel-14');
const replay = makeDuelState('Marge', 'Taktik v1', 'duel-14');
let compareState = { x: 'Taktik v1', y: 'Taktik v2', opponents: ['Sprint', 'Marge', 'Zufall-fix'] };
let leaderboardCache = null;

export function renderSeedAndDuelLogHashBanner(state, big) {
  return '<div class="seedhash' + (big ? ' big' : '') + '"><span><span class="k">Seed&nbsp;</span>' +
    '<span class="v">' + state.log.seed + '</span></span>' +
    '<span><span class="k">Duel-log hash&nbsp;</span><span class="v">#' + state.log.hash + '</span></span>' +
    '<span class="note">' + state.log.botA + ' vs ' + state.log.botB + ' · 30 orders × 2 legs (seats swapped) · ' + SEAT_PRIORITY + '</span></div>';
}

function botCardHtml(state, seatIndex, step) {
  const leg = step ? step.leg : 1;
  const name = step ? step.seats[seatIndex].name : (leg === 1 ? [state.log.botA, state.log.botB][seatIndex] : [state.log.botB, state.log.botA][seatIndex]);
  const seat = step ? step.seats[seatIndex] : null;
  const capacity = seat ? seat.capacityAfter : 24;
  const total = step ? step.runningTotals[name] : 0;
  const won = step && step.winnerSeat === seatIndex + 1;
  const bidText = !step ? '—' : (seat.bid === null ? 'PASS' : seat.bid);
  const bidNote = !step ? 'sealed bid hidden until the order opens'
    : seat.valid ? 'valid bid · profit if won: ' + (seat.bid - step.cost) : 'invalid: ' + seat.reason;
  return '<div class="botcard ' + (seatIndex === 0 ? 'cyan' : 'amber') + (won ? ' won' : '') + '">' +
    '<div class="seat">SEAT ' + (seatIndex + 1) + (seatIndex === 0 ? ' · tie priority' : '') + ' · LEG ' + leg + '</div>' +
    '<div class="botname">' + name + (won ? ' 🏆' : '') + '</div>' +
    '<div class="bid">' + bidText + ' <small>pts bid<br>' + bidNote + '</small></div>' +
    '<div class="score">Running score: ' + total + ' pts</div>' +
    '<div class="bar"><i style="width:' + (capacity / 24 * 100) + '%"></i></div>' +
    '<div class="cap">Capacity left: <b>' + capacity + ' / 24</b> units</div></div>';
}

export function renderDuelStepView(state, bigHash) {
  const step = state.pos > 0 ? state.flat[state.pos - 1] : null;
  const leg = step ? step.leg : 1;
  const orderHtml = step
    ? '<div class="ordercard"><div class="seat">LEG ' + step.leg + ' · ORDER ' + step.orderIndex + ' / 30</div>' +
      '<div class="units">' + '▦'.repeat(step.size) + '</div><div class="big">' + step.size + ' units</div>' +
      '<div>Price ceiling <b>' + step.ceiling + ' pts</b> · cost ' + step.cost + ' pts (3/unit)</div>' +
      '<div class="note">Valid bid: above ' + step.cost + ', at most ' + step.ceiling + ', enough capacity.<br>Lowest valid bid wins.</div></div>'
    : '<div class="ordercard"><div class="seat">READY</div><div class="big">30 orders</div>' +
      '<div class="note">Press Play or Step. Leg 2 replays the same 30 orders with seats swapped; capacity resets to 24.</div></div>';
  const legSteps = state.flat.filter((s) => s.leg === leg);
  const strip = '<div class="strip">' + legSteps.map((s) => {
    const cls = s.winnerSeat === 1 ? 'cyan' : s.winnerSeat === 2 ? 'amber' : 'none';
    const now = step && s.orderIndex === step.orderIndex ? ' now' : '';
    const revealed = state.flat.indexOf(s) < state.pos;
    return '<div class="chip ' + (revealed ? cls : '') + now + '" data-jump="' + (state.flat.indexOf(s) + 1) + '" title="Order ' +
      s.orderIndex + ': ' + s.size + ' units, ceiling ' + s.ceiling + '">' + s.orderIndex + '<small>' + s.size + 'u·≤' + s.ceiling + '</small></div>';
  }).join('') + '</div>';
  const finished = state.pos >= 60;
  const finalHtml = finished
    ? '<div class="why"><b>Final:</b> ' + state.log.botA + ' ' + state.log.totals[state.log.botA] + ' — ' +
      state.log.totals[state.log.botB] + ' ' + state.log.botB + '. ' +
      (state.log.winner === 'draw' ? 'Equal totals: the duel is a <b>draw</b>.' : '<b>' + state.log.winner + ' wins the duel.</b>') + '</div>'
    : step ? '<div class="why"><b>Why:</b> ' + step.why + '</div>' : '';
  return renderSeedAndDuelLogHashBanner(state, bigHash) +
    '<div class="versus">' + botCardHtml(state, 0, step) + orderHtml + botCardHtml(state, 1, step) + '</div>' +
    finalHtml + strip;
}

function duelControlsHtml(prefix, state, withPlay) {
  return '<div class="controls">' +
    '<div><label>Bot A</label><select id="' + prefix + '-a">' + botOptions(state.botAName) + '</select></div>' +
    '<div><label>Bot B</label><select id="' + prefix + '-b">' + botOptions(state.botBName) + '</select></div>' +
    '<div><label>Seed</label><input type="text" id="' + prefix + '-seed" value="' + state.seed + '" size="12"></div>' +
    '<button class="btn primary" id="' + prefix + '-load">' + (prefix === 'replay' ? 'Open replay from seed' : 'New duel') + '</button>' +
    (withPlay ? '<button class="btn" id="' + prefix + '-play">▶ Play</button><button class="btn" id="' + prefix + '-pause">⏸ Pause</button>' : '') +
    '<button class="btn" id="' + prefix + '-back">◀ Step back</button>' +
    '<button class="btn" id="' + prefix + '-fwd">Step forward ▶</button>' +
    '<div><label>Order ' + state.pos + ' / 60</label><input type="range" id="' + prefix + '-range" min="0" max="60" value="' + state.pos + '"></div></div>';
}

function wireDuelControls(prefix, state, rerender) {
  $(prefix + '-load').onclick = () => {
    stopPlaying(state);
    Object.assign(state, makeDuelState($(prefix + '-a').value, $(prefix + '-b').value, $(prefix + '-seed').value || 'duel-42'));
    rerender();
  };
  $(prefix + '-back').onclick = () => { state.pos = Math.max(0, state.pos - 1); rerender(); };
  $(prefix + '-fwd').onclick = () => { state.pos = Math.min(60, state.pos + 1); rerender(); };
  $(prefix + '-range').oninput = (e) => { state.pos = Number(e.target.value); rerender(); };
  const play = $(prefix + '-play'), pause = $(prefix + '-pause');
  if (play) play.onclick = () => {
    stopPlaying(state);
    if (state.pos >= 60) state.pos = 0;
    state.timer = setInterval(() => { state.pos++; if (state.pos >= 60) stopPlaying(state); rerender(); }, 750);
  };
  if (pause) pause.onclick = () => stopPlaying(state);
  document.querySelectorAll('#tab-' + (prefix === 'arena' ? 'arena' : 'replay') + ' [data-jump]').forEach((chip) => {
    chip.onclick = () => { state.pos = Number(chip.dataset.jump); rerender(); };
  });
}
function stopPlaying(state) { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

export function renderArenaLiveDuelScreen() {
  $('tab-arena').innerHTML = duelControlsHtml('arena', arena, true) + renderDuelStepView(arena, false) +
    '<p class="rules"><b>Rules:</b> exactly 30 orders (1–5 units, ceiling 8–28 pts), each bot starts each leg with 24 capacity, ' +
    'cost 3 pts/unit. Both bots hand in one hidden integer bid or pass; a bid is valid only above cost, at or below the ceiling, ' +
    'with enough capacity. Lowest valid bid wins, equal bids go to Seat 1, no valid bid means nobody wins. ' +
    'Winner spends the capacity and earns bid − cost. Same 30 orders again with seats swapped; higher total wins, equal totals draw.</p>';
  wireDuelControls('arena', arena, renderArenaLiveDuelScreen);
}

export function renderReplayFromSeedScreen() {
  const rows = replay.flat.map((s, i) =>
    '<tr' + (i === replay.pos - 1 ? ' class="top"' : '') + '><td>L' + s.leg + ' #' + s.orderIndex + '</td><td>' + s.size + 'u</td><td>≤' + s.ceiling +
    '</td><td>' + (s.seats[0].bid ?? 'pass') + '</td><td>' + (s.seats[1].bid ?? 'pass') + '</td><td>' +
    (s.winnerName ? s.winnerName + ' +' + s.profit : 'nobody') + '</td><td>' + s.runningTotals[replay.log.botA] + '–' + s.runningTotals[replay.log.botB] + '</td></tr>').join('');
  $('tab-replay').innerHTML = '<h2>Replay a finished duel from its seed</h2>' +
    duelControlsHtml('replay', replay, false) + renderDuelStepView(replay, true) +
    '<div class="panel scroll"><table><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Seat 1 bid</th><th>Seat 2 bid</th><th>Winner</th><th>Running A–B</th></tr>' + rows + '</table></div>' +
    '<p class="note">Determinism: the same seed and the same two bots always rebuild this exact log — compare the hash above after reopening.</p>';
  wireDuelControls('replay', replay, renderReplayFromSeedScreen);
}

export function renderRoundRobinLeaderboardScreen() {
  if (!leaderboardCache) leaderboardCache = runRoundRobinLeaderboard(BUILT_IN_BOTS);
  const { table, pairResults, seeds, duelsPlayed } = leaderboardCache;
  const rows = table.map((r, i) => '<tr' + (i === 0 ? ' class="top"' : '') + '><td>' + (i + 1) + '. <b>' + r.name + '</b> <span class="note">' + r.style +
    '</span></td><td>' + r.played + '</td><td>' + r.wins + '</td><td>' + r.draws + '</td><td>' + r.losses + '</td><td><b>' +
    r.leaguePoints + '</b></td><td>' + r.averageScore.toFixed(1) + '</td></tr>').join('');
  const pairs = pairResults.map((p) => '<tr><td>' + p.a + ' vs ' + p.b + '</td><td>' + p.aWins + '</td><td>' + p.draws + '</td><td>' + p.bWins + '</td></tr>').join('');
  $('tab-leaderboard').innerHTML = '<h2>Leaderboard — round-robin of all ' + BUILT_IN_BOTS.length + ' built-in bots</h2>' +
    '<p class="note" style="margin-bottom:10px">Every pair, both seat orders, on seeds ' + seeds.join(', ') + ' = ' + duelsPlayed +
    ' duels. League points: 3 per win, 1 per draw. Average score is per duel (both legs).</p>' +
    '<div class="grid2"><div class="panel"><table><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr>' + rows + '</table></div>' +
    '<div class="panel"><h3>Head-to-head (wins–draws–wins, 10 duels per pair)</h3><div class="scroll"><table><tr><th>Pair</th><th>Wins</th><th>Draws</th><th>Wins</th></tr>' + pairs + '</table></div></div></div>' +
    '<div class="panel" style="margin-top:14px"><h3>The six built-in bots (all deterministic)</h3><p class="rules">' +
    BUILT_IN_BOTS.map((b) => '<b>' + b.name + '</b> (' + b.style + '): ' + b.description).join('<br>') +
    '</p><p class="note" style="margin-top:8px">Every duel above is the real engine: 30 orders (1–5 units, ceiling 8–28), 24 capacity per leg, ' +
    'cost 3/unit, lowest valid bid wins, Seat 1 takes ties, seats swapped for leg 2. Reopen any pairing in Replay from its seed to audit it order by order.</p></div>';
}

export function renderVersionComparisonScreen() {
  const result = compareBotVersionsOnSameOpponentsAndSeeds(
    findBuiltInBotByName(compareState.x), findBuiltInBotByName(compareState.y),
    compareState.opponents.map(findBuiltInBotByName));
  const diff = result.totals.y.score - result.totals.x.score;
  const rows = result.perOpponent.map((r) => '<tr><td>' + r.opponent + '</td><td>' + r.xWins + '–' + r.xDraws + '–' + r.xLosses +
    '</td><td>' + r.xScore + '</td><td>' + r.yWins + '–' + r.yDraws + '–' + r.yLosses + '</td><td>' + r.yScore +
    '</td><td class="' + (r.yScore - r.xScore >= 0 ? 'diffpos' : 'diffneg') + '">' + (r.yScore - r.xScore >= 0 ? '+' : '') + (r.yScore - r.xScore) + '</td></tr>').join('');
  const changed = result.changedOrders.slice(0, 60).map((c) => '<tr><td>' + c.opponent + '</td><td>' + c.seed + '</td><td>L' + c.leg + ' #' + c.orderIndex +
    ' (' + c.size + 'u ≤' + c.ceiling + ')</td><td>' + (c.xBid ?? 'pass') + '</td><td>' + (c.yBid ?? 'pass') + '</td><td>' + c.outcomeX + '</td><td>' + c.outcomeY + '</td></tr>').join('');
  $('tab-compare').innerHTML = '<h2>Version comparison — same opponents, same seeds</h2>' +
    '<div class="controls"><div><label>Version X</label><select id="cmp-x">' + botOptions(compareState.x) + '</select></div>' +
    '<div><label>Version Y</label><select id="cmp-y">' + botOptions(compareState.y) + '</select></div>' +
    compareState.opponents.map((o, i) => '<div><label>Opponent ' + (i + 1) + '</label><select id="cmp-opp' + i + '">' + botOptions(o) + '</select></div>').join('') +
    '<button class="btn primary" id="cmp-run">Run comparison</button></div>' +
    '<div class="seedhash"><span><span class="k">' + result.versionX + ' total&nbsp;</span><span class="v">' + result.totals.x.score + '</span></span>' +
    '<span><span class="k">' + result.versionY + ' total&nbsp;</span><span class="v">' + result.totals.y.score + '</span></span>' +
    '<span class="' + (diff >= 0 ? 'diffpos' : 'diffneg') + '" style="font-size:24px">' + (diff >= 0 ? '+' : '') + diff + ' pts over ' +
    result.duelsPerVersion + ' duels each (' + (result.averageDifference >= 0 ? '+' : '') + result.averageDifference.toFixed(1) + '/duel)</span>' +
    '<span class="note">Seeds: ' + result.seeds.join(', ') + ' · X record ' + result.totals.x.wins + 'W ' + result.totals.x.draws + 'D ' + result.totals.x.losses +
    'L · Y record ' + result.totals.y.wins + 'W ' + result.totals.y.draws + 'D ' + result.totals.y.losses + 'L</span></div>' +
    '<div class="grid2"><div class="panel"><table><tr><th>Opponent</th><th>X W–D–L</th><th>X pts</th><th>Y W–D–L</th><th>Y pts</th><th>Diff</th></tr>' + rows + '</table>' +
    '<p class="note" style="margin-top:8px">Developer: a bot is <code>bid(visibleState) → integer | null</code> — see the Developer tab for the interface, JSON export and import of a full duel log.</p></div>' +
    '<div class="panel"><h3>Orders where the result changed (' + result.changedOrders.length + ')</h3><div class="scroll" style="max-height:240px">' +
    '<table><tr><th>Vs</th><th>Seed</th><th>Order</th><th>X bid</th><th>Y bid</th><th>X result</th><th>Y result</th></tr>' + changed + '</table></div></div></div>';
  $('cmp-run').onclick = () => {
    compareState = { x: $('cmp-x').value, y: $('cmp-y').value, opponents: [0, 1, 2].map((i) => $('cmp-opp' + i).value) };
    renderVersionComparisonScreen();
  };
}

export function renderDeveloperBotInterfaceScreen(message) {
  const bots = BUILT_IN_BOTS.map((b) => '<tr><td><b>' + b.name + '</b></td><td style="text-align:left">' + b.style + ' — ' + b.description + '</td></tr>').join('');
  $('tab-developer').innerHTML = '<h2>Developer — bot interface, JSON export &amp; import</h2>' +
    '<div class="grid2"><div><h3>The bot interface</h3><pre>' + BOT_INTERFACE_EXAMPLE.replace(/</g, '&lt;') + '</pre>' +
    '<h3>Built-in bots</h3><div class="panel"><table>' + bots + '</table></div></div>' +
    '<div><h3>Export the current arena duel log (seed ' + arena.log.seed + ', hash #' + arena.log.hash + ')</h3>' +
    '<textarea id="dev-export" readonly>' + exportDuelLogAsJson(arena.log).replace(/</g, '&lt;') + '</textarea>' +
    '<div class="controls" style="margin-top:8px"><button class="btn" id="dev-download">Download JSON</button>' +
    '<button class="btn" id="dev-copy">Copy JSON</button></div>' +
    '<h3>Import a duel log JSON</h3><textarea id="dev-import" placeholder="Paste a botarena-duel-log/v1 JSON here, or choose the file below"></textarea>' +
    '<div class="controls" style="margin-top:8px"><button class="btn primary" id="dev-import-btn">Import &amp; verify hash</button>' +
    '<input type="file" id="dev-file" accept=".json,application/json"></div>' +
    (message ? '<div class="why">' + message + '</div>' : '') +
    '<p class="note">Import re-runs the duel from the seed and bot names and checks the log hash, then opens it in Replay. ' +
    'To add a bot: write the function, register it in BUILT_IN_BOTS, and it joins every screen.</p></div></div>';
  $('dev-download').onclick = () => downloadDuelLogJsonFile(arena.log);
  $('dev-copy').onclick = () => navigator.clipboard && navigator.clipboard.writeText(exportDuelLogAsJson(arena.log));
  const doImport = (text) => {
    const result = importDuelLogFromJson(text);
    if (!result.ok) { renderDeveloperBotInterfaceScreen('Import failed: ' + result.error); return; }
    Object.assign(replay, makeDuelState(result.log.botA, result.log.botB, result.log.seed));
    replay.pos = 60;
    renderReplayFromSeedScreen();
    renderDeveloperBotInterfaceScreen(result.message + ' Open the Replay tab to step through it.');
  };
  $('dev-import-btn').onclick = () => doImport($('dev-import').value);
  $('dev-file').onchange = (e) => { const f = e.target.files[0]; if (f) f.text().then(doImport); };
}

function showTab(name) {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  for (const tab of ['arena', 'replay', 'leaderboard', 'compare', 'developer'])
    $('tab-' + tab).classList.toggle('hidden', tab !== name);
}
document.querySelectorAll('#tabs button').forEach((b) => { b.onclick = () => showTab(b.dataset.tab); });

// Screenshot poses: ?shot=arena|replay|leaderboard|compare|developer&seed=duel-42&pos=17
const params = new URLSearchParams(location.search);
if (params.get('seed')) { Object.assign(arena, makeDuelState(arena.botAName, arena.botBName, params.get('seed'))); Object.assign(replay, makeDuelState(replay.botAName, replay.botBName, params.get('seed'))); }
renderArenaLiveDuelScreen();
renderReplayFromSeedScreen();
renderRoundRobinLeaderboardScreen();
renderVersionComparisonScreen();
renderDeveloperBotInterfaceScreen();
const shot = params.get('shot');
if (shot === 'arena') { arena.pos = Number(params.get('pos') || 14); renderArenaLiveDuelScreen(); showTab('arena'); }
else if (shot === 'replay') { replay.pos = Number(params.get('pos') || 38); renderReplayFromSeedScreen(); showTab('replay'); }
else if (shot === 'leaderboard') showTab('leaderboard');
else if (shot === 'compare') showTab('compare');
else if (shot === 'developer') showTab('developer');
