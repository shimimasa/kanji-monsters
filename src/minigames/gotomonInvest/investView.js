import { createArcadeFrame } from '../arcade/arcadeKit.js';
import { castAt } from '../gotomonCast.js';
import { GLOSSARY, SHOPS, START_COINS } from './investContent.js';

const CSS = `
#gotomonInvestScreen .ya-field{background:linear-gradient(160deg,#fff7e3,#ffe9c4 55%,#f6d49b)}
#gotomonInvestScreen .iv-stage{position:absolute;inset:54px 2% 6px;display:flex;flex-direction:column;gap:8px;color:#3a2a10}
#gotomonInvestScreen .iv-news{display:flex;gap:10px;align-items:flex-start;padding:8px 12px;border-radius:14px;background:#fffdf6;border:2px solid #d9b56a;box-shadow:0 3px 0 #d9b56a66}
#gotomonInvestScreen .iv-news b{flex:none;padding:2px 10px;border-radius:999px;background:#7a4a10;color:#fff;font-size:13px}
#gotomonInvestScreen .iv-news p{margin:0;font-size:clamp(15px,2.1vw,19px);font-weight:800;line-height:1.4}
#gotomonInvestScreen .iv-shops{flex:1;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#gotomonInvestScreen .iv-shop{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto auto minmax(24px,1fr) auto;gap:2px 8px;min-height:0;padding:8px;border-radius:14px;background:#fff;border:2px solid #e6d3a8}
#gotomonInvestScreen .iv-about{grid-column:1/-1;margin:0;font-size:13px;line-height:1.4;color:#6b5530}
#gotomonInvestScreen .iv-chart{grid-column:1/-1;width:100%;height:100%;min-height:24px;max-height:120px}
#gotomonInvestScreen .iv-chart text{font-size:9px;fill:#8a7350}
#gotomonInvestScreen .iv-shop[data-move=up]{border-color:#3aa76d;background:#f1fbf4}
#gotomonInvestScreen .iv-shop[data-move=down]{border-color:#d28b5a;background:#fff6ef}
#gotomonInvestScreen .iv-owner{grid-row:1/4;width:clamp(40px,7vh,60px);height:clamp(40px,7vh,60px);object-fit:contain}
#gotomonInvestScreen .iv-name{font-weight:900;font-size:clamp(13px,1.8vw,16px);line-height:1.2}
#gotomonInvestScreen .iv-price{font-weight:900;font-size:clamp(14px,2vw,18px)}
#gotomonInvestScreen .iv-price small{font-size:12px;font-weight:700;color:#6b5530}
#gotomonInvestScreen .iv-change{font-size:13px;font-weight:900}
#gotomonInvestScreen .iv-change[data-move=up]{color:#1f7a48}#gotomonInvestScreen .iv-change[data-move=down]{color:#a8521f}
#gotomonInvestScreen .iv-row{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:13px;font-weight:700}
#gotomonInvestScreen .iv-row button{min-height:38px;padding:2px 10px;border:0;border-radius:10px;font:inherit;font-weight:900;font-size:14px;cursor:pointer;touch-action:manipulation}
#gotomonInvestScreen .iv-buy{background:#3aa76d;color:#fff}#gotomonInvestScreen .iv-sell{background:#e8dcc4;color:#4a3410}
#gotomonInvestScreen .iv-row button:disabled{opacity:.35;cursor:default}
#gotomonInvestScreen .iv-dock{display:flex;flex-direction:column;gap:8px;color:#fff}
#gotomonInvestScreen .iv-wallet{display:flex;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:12px;background:#ffffff1a;font-weight:900}
#gotomonInvestScreen .iv-wallet strong{color:#ffe066;font-size:20px}
#gotomonInvestScreen .iv-go{min-height:56px;border:0;border-radius:14px;background:#ffd23f;color:#3a2a00;font:inherit;font-size:19px;font-weight:900;cursor:pointer;box-shadow:0 4px 0 #b08a00}
#gotomonInvestScreen .iv-report{margin:0;padding:8px 10px;border-radius:12px;background:#ffffff1a;font-size:15px;font-weight:800;line-height:1.5}
#gotomonInvestScreen .iv-report strong{display:block;color:#ffe066;font-size:17px}
#gotomonInvestScreen .iv-words{min-height:40px;padding:4px 12px;border:1px solid #ffffff70;border-radius:999px;background:#ffffff14;color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer}
#gotomonInvestScreen .iv-glossary{margin:0;padding:8px 10px;border-radius:12px;background:#fffdf6;color:#3a2a10;font-size:14px;line-height:1.5;list-style:none}
#gotomonInvestScreen .iv-glossary b{color:#7a4a10}
#gotomonInvestScreen button:focus-visible{outline:4px solid #ffb703;outline-offset:2px}
@media (max-width:600px){#gotomonInvestScreen .iv-stage{inset:48px 1% 4px;gap:5px}#gotomonInvestScreen .iv-shop{padding:6px}
  #gotomonInvestScreen .iv-row button{min-height:36px;padding:2px 7px;font-size:13px}#gotomonInvestScreen .iv-news{padding:6px 8px}
  #gotomonInvestScreen .iv-about,#gotomonInvestScreen .iv-chart{display:none}
  #gotomonInvestScreen .iv-shops{overflow-y:auto;grid-auto-rows:min-content;align-content:start}
  #gotomonInvestScreen .iv-shop{grid-template-rows:auto auto auto auto;gap:1px 6px}
  #gotomonInvestScreen .iv-owner{width:38px;height:38px}
  #gotomonInvestScreen .iv-row{display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:12px}
  #gotomonInvestScreen .iv-row span{grid-column:1/-1}
  #gotomonInvestScreen .iv-row button{min-height:34px;padding:0 4px;font-size:12px}
  #gotomonInvestScreen .iv-report{font-size:13px;padding:6px 8px}#gotomonInvestScreen .iv-report strong{font-size:14px}
  #gotomonInvestScreen .iv-go{min-height:50px;font-size:17px}#gotomonInvestScreen .iv-wallet{padding:6px 10px}#gotomonInvestScreen .iv-wallet strong{font-size:17px}}
@media (prefers-reduced-motion:reduce){#gotomonInvestScreen *{animation:none!important;transition:none!important}}
`;

const sign = n => n > 0 ? `+${n}` : `${n}`;
const SVG = 'http://www.w3.org/2000/svg';
// A small line of the stock price, season by season (the start, then after each season).
function drawChart(svg, values, move) {
  if (!svg.setAttribute || !svg.ownerDocument?.createElementNS) return;
  while (svg.firstChild) svg.firstChild.remove();
  const doc = svg.ownerDocument, min = Math.min(...values), max = Math.max(...values), span = Math.max(1, max - min);
  const x = i => values.length < 2 ? 50 : 4 + i * 92 / 8, y = v => 34 - (v - min) / span * 28;
  const make = (tag, attrs) => { const node = doc.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v)); svg.append(node); return node; };
  make('line', { x1: 2, y1: 36, x2: 98, y2: 36, stroke: '#e6d3a8', 'stroke-width': 0.8 });
  if (values.length > 1) make('polyline', { points: values.map((v, i) => `${x(i)},${y(v)}`).join(' '), fill: 'none',
    stroke: move === 'down' ? '#c2652a' : '#2f9a5e', 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' });
  values.forEach((v, i) => make('circle', { cx: x(i), cy: y(v), r: i === values.length - 1 ? 2.4 : 1.4, fill: i === values.length - 1 ? '#7a4a10' : '#b89a62' }));
}

export function createInvestView({ document: doc, dispatch, getSnapshot, onBack, cast }) {
  let active = true, shownKey = '', words = false;
  const removes = [];
  const on = (node, type, listener) => { node.addEventListener(type, listener); removes.push(() => node.removeEventListener(type, listener)); };
  const frame = createArcadeFrame(doc, { id: 'gotomonInvestScreen', title: 'ゴトモン・おみせ とうし', theme: 'invest' });
  const { root, world, dock, el } = frame;
  const style = el('style'); style.textContent = CSS; root.append(style);
  on(frame.back, 'click', () => { if (active) onBack(); });
  const stage = el('div', 'iv-stage');
  const news = el('div', 'iv-news'); const newsTag = el('b'); const newsText = el('p'); news.append(newsTag, newsText);
  news.setAttribute('role', 'status');
  const shopsBox = el('div', 'iv-shops');
  const owners = (cast?.wild?.length ? cast.wild : cast?.friends) ?? [];
  const cards = SHOPS.map((shop, index) => {
    const card = el('section', 'iv-shop'); card.dataset.shop = shop.id;
    const friend = castAt(owners, index);
    const img = el('img', 'iv-owner'); img.alt = ''; if (friend?.imageUrl) img.src = friend.imageUrl; else img.hidden = true;
    const name = el('div', 'iv-name', `${shop.icon} ${shop.name}`);
    const priceLine = el('div', 'iv-price');
    const change = el('div', 'iv-change');
    const about = el('p', 'iv-about', shop.about);
    const chart = doc.createElementNS ? doc.createElementNS(SVG, 'svg') : el('div');
    chart.setAttribute('class', 'iv-chart'); chart.setAttribute('viewBox', '0 0 100 40'); chart.setAttribute('preserveAspectRatio', 'none');
    chart.setAttribute('role', 'img'); chart.setAttribute('aria-label', `${shop.name}の 株価の うごき`);
    const row = el('div', 'iv-row');
    const owned = el('span', '');
    const mk = (label, amount, kind, aria) => {
      const b = el('button', kind, label); b.type = 'button'; b.dataset.amount = String(amount); b.setAttribute('aria-label', `${shop.name}の 株を ${aria}`);
      on(b, 'click', () => { const s = getSnapshot(); if (active && s.phase === 'trading') dispatch({ type: 'trade', payload: { sessionId: s.sessionId, turn: s.turn, shopId: shop.id, amount } }); });
      return b;
    };
    const buy = mk('買う +1', 1, 'iv-buy', '1つ 買う'), max = mk('かえるだけ', 'max', 'iv-buy', 'かえるだけ 買う');
    const sell = mk('売る −1', -1, 'iv-sell', '1つ 売る'), all = mk('ぜんぶ 売る', 'all', 'iv-sell', 'ぜんぶ 売る');
    row.append(owned, buy, max, sell, all);
    card.append(img, name, priceLine, change, about, chart, row);
    shopsBox.append(card);
    return { shop, card, priceLine, change, owned, buy, max, sell, all, friend, chart };
  });
  stage.append(news, shopsBox); world.append(stage);

  const panel = el('div', 'iv-dock');
  const wallet = el('div', 'iv-wallet');
  const reportText = el('div', 'iv-report');
  const go = el('button', 'iv-go'); go.type = 'button'; go.dataset.action = 'advance';
  const wordsButton = el('button', 'iv-words', '📘 ことばの せつめい'); wordsButton.type = 'button';
  const glossary = el('ul', 'iv-glossary');
  for (const item of GLOSSARY) { const li = el('li'); li.append(el('b', '', item.word), el('span', '', `：${item.meaning}`)); glossary.append(li); }
  panel.append(wallet, reportText, go, wordsButton, glossary);
  dock.append(panel);
  doc.body.append(root);
  on(go, 'click', () => {
    const s = getSnapshot();
    if (!active) return;
    if (s.phase === 'trading') dispatch({ type: 'advance', payload: { sessionId: s.sessionId, turn: s.turn } });
    else if (s.phase === 'report') dispatch({ type: 'next', payload: { sessionId: s.sessionId, problemId: s.problem?.problemId } });
  });
  on(wordsButton, 'click', () => { words = !words; paint(getSnapshot()); });

  function paint(s) {
    const trading = s.phase === 'trading', reporting = s.phase === 'report', report = s.report;
    const yearTurn = `${s.turn + 1}/${s.turns}`;
    newsTag.textContent = s.problem ? `${s.problem.season} ${yearTurn}` : '';
    newsText.textContent = !s.problem ? '' : reporting && report ? `📰 ${report.after_text}` : `📰 ${s.problem.news.headline}`;
    for (const item of cards) {
      const id = item.shop.id, price = s.prices[id], have = s.holdings[id];
      const before = reporting && report ? report.before[id] : null, diff = before === null ? 0 : price - before;
      item.priceLine.textContent = '';
      item.priceLine.append(el('span', '', `株価 ${price}`), el('small', '', ' コイン'));
      item.change.textContent = reporting ? (diff ? `${before} → ${price}（${diff > 0 ? '⬆' : '⬇'} ${sign(diff)}）` : `${price}（かわらない）`) : '';
      item.change.dataset.move = diff > 0 ? 'up' : diff < 0 ? 'down' : 'same';
      item.card.dataset.move = reporting ? item.change.dataset.move : 'none';
      item.owned.textContent = have ? `もっている 株 ${have}（ねうち ${have * price}）` : 'もっている 株 0';
      drawChart(item.chart, [item.shop.price, ...s.history.map(entry => entry.after[id])], item.change.dataset.move);
      item.buy.disabled = !trading || s.coins < price; item.max.disabled = item.buy.disabled;
      item.sell.disabled = !trading || have <= 0; item.all.disabled = item.sell.disabled;
    }
    wallet.textContent = '';
    wallet.append(el('span', '', `ゴトコイン ${s.coins}`), el('strong', '', `ぜんぶで ${s.value}`), el('span', '', `はじめ ${START_COINS}`));
    reportText.textContent = '';
    reportText.hidden = !(trading || reporting);
    if (trading) {
      reportText.append(el('strong', '', 'ニュースを 読んで、どの おみせの 株を 買うか きめよう'),
        el('span', '', s.trades ? `${s.trades}かい 売り買い したよ。きめたら 下の ボタン。` : '買わずに すすめても いいよ。株は つぎの きせつにも もっていけるよ。'));
    } else if (reporting && report) {
      const delta = report.valueAfter - report.valueBefore;
      reportText.append(el('strong', '', delta > 0 ? `ぜんぶで ${report.valueBefore} → ${report.valueAfter}（${sign(delta)}）ふえたね！`
        : delta < 0 ? `ぜんぶで ${report.valueBefore} → ${report.valueAfter}（${sign(delta)}）。どうして へったか 見てみよう。`
          : `ぜんぶで ${report.valueAfter}。かわらなかったよ。`),
        el('span', '', report.dividends ? `ふゆなので 配当（はいとう）${report.dividends}コインを もらったよ。` : ''),
        el('span', '', report.spread >= 2 ? `${report.spread}つの おみせに 分散（ぶんさん）して いたね。` : ''));
    }
    go.hidden = !(trading || reporting);
    go.textContent = trading ? `${s.problem?.season}を すすめる ▶` : s.turn + 1 >= s.turns ? 'けっかを 見る' : 'つぎの きせつへ ▶';
    go.dataset.action = trading ? 'advance' : 'next';
    glossary.hidden = !words;
    wordsButton.textContent = words ? '📘 せつめいを とじる' : '📘 ことばの せつめい';
  }

  return {
    root,
    focusPlay() { cards[0].buy.focus?.({ preventScroll: true }); },
    update(state) {
      if (!active) return;
      frame.setPaused(state.paused && !state.result);
      const key = `${state.phase}:${state.turn}:${state.trades}:${state.coins}:${state.value}:${words}`;
      if (key === shownKey) return;
      const moved = state.phase === 'report' && !shownKey.startsWith('report');
      shownKey = key; paint(state);
      if (moved && state.report) {
        const delta = state.report.valueAfter - state.report.valueBefore;
        if (delta > 0) frame.fx.pop(50, 30, `+${delta}`);
        frame.announce(newsText.textContent);
      }
    },
    present(play, dt, state) {
      frame.tick(dt);
      frame.hud.set({ points: state.value, comboCount: 0, progressValue: Math.min(1, state.history.length / state.turns),
        progressLabel: `${Math.min(state.turn + 1, state.turns)}/${state.turns} きせつ`, life: null, gaugeValue: play.gauge });
    },
    stopInput() { active = false; for (const item of cards) [item.buy, item.max, item.sell, item.all].forEach(b => { b.disabled = true; }); go.disabled = true; wordsButton.disabled = true; },
    dispose() { this.stopInput(); removes.splice(0).forEach(remove => remove()); frame.dispose(); },
  };
}
