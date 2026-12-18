import { SCENARIOS, SHOPS, SEASONS, START_COINS, TURNS, nextPrice, shopById, turnEffects } from './investContent.js';

// ゴトモン・おみせ とうし. Eight seasons: read the news, buy or sell shop stocks with
// pretend coins, then see what the season did. No time limit and no right or wrong:
// each finished season is a `correct` event for the companion (taking part), never a
// judgement of the trades. Prices follow fixed rules (investContent), not chance.
export function createInvestGame({ sessionId, random = Math.random, onEvent = () => {} }) {
  const scenario = SCENARIOS[Math.floor(random() * SCENARIOS.length) % SCENARIOS.length];
  let active = true, paused = false, aborted = false, notifying = false, observer = onEvent;
  let phase = 'ready', turn = 0, seq = 0, activeElapsedMs = 0, coins = START_COINS, trades = 0, result = null, completeEmitted = false;
  let report = null;
  const prices = Object.fromEntries(SHOPS.map(shop => [shop.id, shop.price]));
  const holdings = Object.fromEntries(SHOPS.map(shop => [shop.id, 0]));
  const history = [];
  const value = () => coins + SHOPS.reduce((sum, shop) => sum + holdings[shop.id] * prices[shop.id], 0);
  const problem = () => phase === 'trading' || phase === 'report'
    ? Object.freeze({ problemId: `${sessionId}:invest:${turn}`, turn, season: SEASONS[turn % 4], news: scenario.turns[turn] }) : null;
  const snapshot = () => Object.freeze({
    gameId: 'gotomonInvest', mode: 'invest', sessionId, phase, paused, active, aborted, seq, activeElapsedMs,
    scenario: Object.freeze({ id: scenario.id, name: scenario.name }), turn, turns: TURNS, problem: problem(),
    coins, prices: Object.freeze({ ...prices }), holdings: Object.freeze({ ...holdings }), value: value(), trades,
    report, history: Object.freeze([...history]), answered: history.length, correct: history.length, incorrect: 0, result,
  });
  const notify = (type, payload = {}) => {
    const event = Object.freeze({ version: 1, gameId: 'gotomonInvest', sessionId, seq: ++seq, type,
      problemId: problem()?.problemId ?? null, activeElapsedMs, payload: Object.freeze(payload) });
    notifying = true;
    try {
      const value = observer?.(event);
      if (value && typeof value.then === 'function') Promise.resolve(value).catch(() => {});
    } catch { /* A view or observer cannot change a committed season. */ }
    finally { notifying = false; }
  };
  const present = () => {
    phase = 'trading'; trades = 0; report = null;
    notify('problemPresented', { contentId: `invest:${scenario.id}:${turn}`, skillId: 'social.money.investing' });
  };
  const complete = () => {
    phase = 'completed';
    const final = value();
    result = Object.freeze({ answered: history.length, correct: history.length, incorrect: 0, finished: true,
      score: final, coins: final, start: START_COINS, scenario: scenario.id,
      spread: Math.max(...history.map(item => item.spread)), dividends: history.reduce((sum, item) => sum + item.dividends, 0) });
    if (!completeEmitted) { completeEmitted = true; notify('sessionComplete', result); }
  };
  const canAct = payload => active && !paused && !notifying && payload.sessionId === sessionId;
  return {
    enter() { if (!active || phase !== 'ready') return false; present(); return true; },
    update(dtMs) { if (active && !paused && phase !== 'ready' && phase !== 'completed' && Number.isFinite(dtMs)) activeElapsedMs += Math.max(0, dtMs); },
    setPaused(value) { if (active) paused = !!value; },
    dispatch(command) {
      if (!command || typeof command !== 'object') return false;
      const payload = command.payload ?? {};
      if (!canAct(payload)) return false;
      // Buy or sell: one stock, as many as the coins allow ('max'), or all of them ('all').
      if (command.type === 'trade') {
        if (phase !== 'trading' || payload.turn !== turn) return false;
        const shop = shopById(payload.shopId);
        if (!shop) return false;
        const price = prices[shop.id];
        let change = 0;
        if (payload.amount === 1) change = coins >= price ? 1 : 0;
        else if (payload.amount === -1) change = holdings[shop.id] > 0 ? -1 : 0;
        else if (payload.amount === 'max') change = Math.floor(coins / price);
        else if (payload.amount === 'all') change = -holdings[shop.id];
        else return false;
        if (!change) return false;
        holdings[shop.id] += change; coins -= change * price; trades++;
        return true;
      }
      // End the season: the prices move by the season and the news; winter pays dividends.
      if (command.type === 'advance') {
        if (phase !== 'trading' || payload.turn !== turn) return false;
        const before = { ...prices }, valueBefore = value(), news = scenario.turns[turn], effects = turnEffects(news, turn);
        for (const shop of SHOPS) prices[shop.id] = nextPrice(prices[shop.id], effects[shop.id]);
        const winter = SEASONS[turn % 4] === 'ふゆ';
        const dividends = winter ? SHOPS.reduce((sum, shop) => sum + holdings[shop.id] * shop.dividend, 0) : 0;
        coins += dividends;
        const spread = SHOPS.filter(shop => holdings[shop.id] > 0).length;
        report = Object.freeze({ turn, season: SEASONS[turn % 4], before: Object.freeze(before), after: Object.freeze({ ...prices }),
          effects: Object.freeze(effects), dividends, valueBefore, valueAfter: value(), holdings: Object.freeze({ ...holdings }), after_text: news.after, spread });
        history.push(report);
        phase = 'report';
        notify('correct', { kind: 'season', turn, valueAfter: report.valueAfter });
        return true;
      }
      if (command.type === 'next') {
        if (phase !== 'report' || payload.problemId !== problem()?.problemId) return false;
        turn++;
        if (turn >= TURNS) complete(); else present();
        return true;
      }
      return false;
    },
    snapshot,
    exit() { if (!active) return; active = false; aborted = phase !== 'completed'; observer = null; },
  };
}
