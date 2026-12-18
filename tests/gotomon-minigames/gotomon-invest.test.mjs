import test from 'node:test';
import assert from 'node:assert/strict';
import { createInvestGame } from '../../src/minigames/gotomonInvest/investGame.js';
import { SCENARIOS, SHOPS, START_COINS, TURNS, RANK_COINS, turnEffects, nextPrice, GLOSSARY } from '../../src/minigames/gotomonInvest/investContent.js';
import { gameRank } from '../../src/minigames/gameRank.js';
import { subjectOf } from '../../src/minigames/hubCatalog.js';
import { miniGameRegistry } from '../../src/minigames/registry.js';
import { gameExperiences } from '../../src/minigames/gameExperiences.js';

// A game on the given scenario (random picks it: index / 3).
function start(scenarioIndex, events = []) {
  const game = createInvestGame({ sessionId: 'iv', random: () => (scenarioIndex + 0.5) / SCENARIOS.length, onEvent: event => events.push(event) });
  assert.equal(game.enter(), true);
  return game;
}
const trade = (game, shopId, amount) => game.dispatch({ type: 'trade', payload: { sessionId: 'iv', turn: game.snapshot().turn, shopId, amount } });
const finishSeason = game => {
  const s = game.snapshot();
  assert.equal(game.dispatch({ type: 'advance', payload: { sessionId: 'iv', turn: s.turn } }), true);
  assert.equal(game.dispatch({ type: 'next', payload: { sessionId: 'iv', problemId: game.snapshot().problem.problemId } }), true);
};
const sellAll = game => SHOPS.forEach(shop => trade(game, shop.id, 'all'));
// What the child can know before the season: the season and the news, but not a presentation's result.
const expected = (game) => {
  const s = game.snapshot(), news = s.problem.news, effects = turnEffects(news, s.turn);
  if (news.open) effects.lab = turnEffects({ effects: {} }, s.turn).lab + 5;
  return Object.entries(effects).sort((a, b) => b[1] - a[1]);
};
const play = (scenarioIndex, decide) => {
  const game = start(scenarioIndex);
  for (let i = 0; i < TURNS; i++) { decide(game, i); finishSeason(game); }
  return game.snapshot().result.coins;
};
const STYLES = {
  // Read the news, move everything to the shop it favours.
  newsAllIn: (game) => { sellAll(game); const [[id, pct]] = expected(game); if (pct > 0) trade(game, id, 'max'); },
  // Read the news, split between the two shops it favours.
  newsSpread: (game) => {
    sellAll(game); const top = expected(game).filter(([, pct]) => pct > 0).slice(0, 2).map(([id]) => id);
    for (let n = 0; n < 200; n++) { const bought = top.map(id => trade(game, id, 1)); if (!bought.includes(true)) break; }
  },
  // Buy once and keep (分散・長期).
  holdEven: (game, i) => { if (i === 0) for (let n = 0; n < 200; n++) { const bought = SHOPS.map(shop => trade(game, shop.id, 1)); if (!bought.includes(true)) break; } },
  holdBakery: (game, i) => { if (i === 0) trade(game, 'bakery', 'max'); },
  cash: () => {},
};

test('同じ あそびかたは どの年でも 同じ ランク（運で きまらない）', () => {
  const want = { newsAllIn: 'S', newsSpread: 'A', holdEven: 'B', holdBakery: 'B', cash: 'C' };
  for (const [style, decide] of Object.entries(STYLES)) {
    const coins = SCENARIOS.map((_, index) => play(index, decide));
    console.log(`${style}: ${coins.join(' / ')}`);
    for (const value of coins) assert.equal(gameRank('gotomonInvest', value, 8).rank, want[style], `${style} ${value}`);
  }
  assert.equal(gameRank('gotomonInvest', RANK_COINS.S, 8).next, null);
  assert.equal(gameRank('gotomonInvest', 1000, 8).next, 'B');
  assert.equal(gameRank('gotomonInvest', 1000, 8).points, RANK_COINS.B - 1000);
});

test('売り買いの きまり：お金が ないと 買えない・もっていないと 売れない・古い きせつは うけつけない', () => {
  const game = start(0);
  assert.equal(trade(game, 'bakery', -1), false);
  assert.equal(trade(game, 'nope', 1), false);
  assert.equal(trade(game, 'bakery', 3), false, 'only 1, -1, max, all');
  assert.equal(trade(game, 'bakery', 'max'), true);
  assert.equal(game.snapshot().holdings.bakery, 10); assert.equal(game.snapshot().coins, 0);
  assert.equal(trade(game, 'ice', 1), false, 'no coins left');
  assert.equal(trade(game, 'bakery', -1), true);
  assert.equal(game.snapshot().coins, 100);
  assert.equal(game.dispatch({ type: 'trade', payload: { sessionId: 'iv', turn: 5, shopId: 'ice', amount: 1 } }), false, 'stale turn');
  assert.equal(game.dispatch({ type: 'trade', payload: { sessionId: 'other', turn: 0, shopId: 'ice', amount: 1 } }), false);
  game.setPaused(true);
  assert.equal(trade(game, 'ice', 1), false, 'paused');
});

test('きせつの けっか：ねだんは ニュースの きまりどおり、ふゆに 配当、1きせつ 1回の correct（正誤では ない）', () => {
  const events = [];
  const game = start(0, events);
  trade(game, 'bakery', 'max');
  for (let i = 0; i < 4; i++) {
    const before = game.snapshot().prices, news = game.snapshot().problem.news;
    game.dispatch({ type: 'advance', payload: { sessionId: 'iv', turn: i } });
    const s = game.snapshot();
    for (const shop of SHOPS) assert.equal(s.prices[shop.id], nextPrice(before[shop.id], turnEffects(news, i)[shop.id]));
    assert.equal(s.report.dividends, i === 3 ? s.holdings.bakery * 8 : 0, 'dividends only in winter');
    assert.equal(game.dispatch({ type: 'trade', payload: { sessionId: 'iv', turn: i, shopId: 'ice', amount: 1 } }), false, 'no trades in the report');
    game.dispatch({ type: 'next', payload: { sessionId: 'iv', problemId: s.problem.problemId } });
  }
  assert.equal(events.filter(event => event.type === 'correct').length, 4);
  assert.equal(events.filter(event => event.type === 'incorrect').length, 0);
});

test('おわりまで：sessionComplete は 1回、スコアは さいごの お金', () => {
  const events = [];
  const game = start(1, events);
  for (let i = 0; i < TURNS; i++) finishSeason(game);
  const result = game.snapshot().result;
  assert.equal(result.coins, START_COINS); assert.equal(result.score, START_COINS); assert.equal(result.finished, true);
  assert.equal(events.filter(event => event.type === 'sessionComplete').length, 1);
  assert.equal(game.dispatch({ type: 'advance', payload: { sessionId: 'iv', turn: TURNS } }), false);
  game.exit(); game.exit();
  assert.equal(game.snapshot().aborted, false);
});

test('発表会の ニュースは 成功でも 失敗でも 同じ 見出し（さきに わからない）。どの年も 8きせつ・ねだんは 10より 下がらない', () => {
  const open = SCENARIOS.flatMap(scenario => scenario.turns.filter(turn => turn.open));
  assert.ok(open.length >= 6);
  assert.equal(new Set(open.map(turn => turn.headline)).size, 1);
  assert.ok(open.some(turn => turn.effects.lab > 0) && open.some(turn => turn.effects.lab < 0));
  for (const scenario of SCENARIOS) {
    assert.equal(scenario.turns.length, TURNS);
    assert.equal(scenario.turns.filter(turn => turn.open && turn.effects.lab > 0).length, 1, `${scenario.id}: one success`);
    assert.equal(scenario.turns.filter(turn => turn.open && turn.effects.lab < 0).length, 1, `${scenario.id}: one failure`);
  }
  assert.equal(nextPrice(11, -90), 10);
  assert.ok(GLOSSARY.some(item => item.word.startsWith('配当')) && GLOSSARY.some(item => item.word.startsWith('分散')));
});

test('広場の ことば・社会に 1回だけ、正解音なしで 登録', () => {
  assert.equal(subjectOf('gotomonInvest'), 'language');
  assert.equal(miniGameRegistry.gotomonInvest.title, 'ゴトモン・おみせ とうし');
  assert.equal(gameExperiences.gotomonInvest.silentIncorrect, true);
  assert.equal(gameExperiences.gotomonInvest.manualNext, true);
});
