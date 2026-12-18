// ゴトモン・おみせ とうし: an investing game with pretend money (ゴトコイン) and four
// Gotomon shops. No real money, companies or stocks. Prices move by fixed rules from the
// season and the news the child reads first — never by a dice roll at play time. Only the
// invention workshop's presentations have an outcome the child cannot know beforehand
// (fixed in the scenario), so that spreading money over shops (分散) is worth learning.

export const START_COINS = 1000;
export const SEASONS = Object.freeze(['はる', 'なつ', 'あき', 'ふゆ']);

export const SHOPS = Object.freeze([
  Object.freeze({ id: 'bakery', name: 'もちもちベーカリー', icon: '🍞', price: 100, dividend: 8,
    about: 'まいにち パンが うれる、おちついた おみせ。ふゆに 配当（はいとう）を くれる。' }),
  Object.freeze({ id: 'ice', name: 'ひんやり かき氷', icon: '🍧', price: 80, dividend: 0,
    about: 'あつい きせつに よく うれる。さむい きせつは ひまに なる。' }),
  Object.freeze({ id: 'snow', name: 'ゆきまつり グッズ', icon: '⛄', price: 80, dividend: 0,
    about: 'さむい きせつに よく うれる。あつい きせつは ひまに なる。' }),
  Object.freeze({ id: 'lab', name: 'はつめい こうぼう', icon: '⚙️', price: 120, dividend: 0,
    about: 'あたらしい ものを つくる おみせ。はつめいが うまく いくと 大きく あがり、だめだと 大きく さがる。' }),
]);
export const shopById = id => SHOPS.find(shop => shop.id === id) ?? null;

// How each season moves each shop (percent), before the news of that season.
export const SEASON_EFFECTS = Object.freeze({
  'はる': Object.freeze({ bakery: 3, ice: 8, snow: -12, lab: 4 }),
  'なつ': Object.freeze({ bakery: 2, ice: 30, snow: -18, lab: 4 }),
  'あき': Object.freeze({ bakery: 3, ice: -15, snow: 10, lab: 4 }),
  'ふゆ': Object.freeze({ bakery: 2, ice: -20, snow: 30, lab: 4 }),
});

// The words of investing, with a short meaning (本物の ことば＋やさしい せつめい).
export const GLOSSARY = Object.freeze([
  Object.freeze({ word: '株（かぶ）', meaning: 'おみせを おうえんする けん。おみせが 人気に なると、ねだんが あがる。' }),
  Object.freeze({ word: '株価（かぶか）', meaning: '株 1つの ねだん。ニュースや きせつで かわる。' }),
  Object.freeze({ word: '配当（はいとう）', meaning: 'おみせが もうけを 株を もっている 人に わけて くれる お金。' }),
  Object.freeze({ word: '分散（ぶんさん）', meaning: 'いくつかの おみせに わけて 買うこと。1つが さがっても、ほかで たすけあえる。' }),
  Object.freeze({ word: '長期（ちょうき）', meaning: '長い あいだ もちつづけること。みじかい うごきに あわてない。' }),
]);

// A news card: the headline the child reads before trading, the effects (percent) that
// follow from it, and what is said afterwards. `open: true` — the result is not known
// before (the workshop's presentation): the headline is the same for success and failure.
const news = (headline, effects, after, open = false) => Object.freeze({ headline, effects: Object.freeze(effects), after, open });

const PRESENT = 'はつめい こうぼうで 発表会（はっぴょうかい）が ある。うまく いくかは、おわるまで わからない。';
export const SCENARIOS = Object.freeze([
  Object.freeze({ id: 'year1', name: 'ゴトモン町の 1年め', turns: Object.freeze([
    news('パンやさんで 新しい メロンパンが 人気に なりそう。', { bakery: 15 }, 'メロンパンが たくさん うれて、ベーカリーの 株価が あがったよ。'),
    news('ことしの なつは とても あつく なりそう。', { ice: 15, snow: -5 }, 'あつい 日が つづいて、かき氷が とぶように うれたよ。'),
    news(PRESENT, { lab: 40 }, '発表会は だいせいこう！ はつめい こうぼうの 株価が 大きく あがったよ。', true),
    news('ことしの ふゆは 大雪に なりそう。雪まつりが ひらかれるよ。', { snow: 20, ice: -5 }, '大雪で 雪まつりが にぎやか。グッズが よく うれたよ。'),
    news('パンの ざいりょう（小麦）の ねだんが あがりそう。', { bakery: -10 }, 'ざいりょうが 高くて、ベーカリーの もうけが へったよ。'),
    news('ことしの なつは すずしく なりそう。', { ice: -20 }, 'すずしい なつで、かき氷は あまり うれなかったよ。'),
    news(PRESENT, { lab: -30 }, '発表会は うまく いかなかった…。はつめい こうぼうの 株価が さがったよ。', true),
    news('ことしの ふゆは 雪が すくなく なりそう。', { snow: -25 }, '雪が すくなくて、雪まつりが ちいさく なったよ。'),
  ]) }),
  Object.freeze({ id: 'year2', name: 'ゴトモン町の 2年め', turns: Object.freeze([
    news('はるの お花見で、外で 食べる 人が ふえそう。', { bakery: 10, ice: 5 }, 'お花見で パンも かき氷も よく うれたよ。'),
    news(PRESENT, { lab: -30 }, '発表会は うまく いかなかった…。株価が さがったよ。', true),
    news('あきに おおきな 雪の いべんとの じゅんびが はじまりそう。', { snow: 15 }, 'いべんとの じゅんびで、ゆきまつり グッズが うれはじめたよ。'),
    news('ことしの ふゆは とても さむく なりそう。', { snow: 15, bakery: 5 }, 'さむい ふゆ。あたたかい パンと 雪の グッズが 人気だったよ。'),
    news(PRESENT, { lab: 40 }, '発表会は だいせいこう！ 株価が 大きく あがったよ。', true),
    news('なつまつりで かき氷の やたいが でそう。', { ice: 15 }, 'なつまつりで かき氷が 大人気！'),
    news('パンやさんの となりに 大きな パンやさんが できそう。', { bakery: -10 }, 'お客さんが わかれて、ベーカリーの 株価が すこし さがったよ。'),
    news('ことしの ふゆは あたたかく なりそう。', { snow: -25, ice: 5 }, 'あたたかい ふゆで、雪の グッズは あまり うれなかったよ。'),
  ]) }),
  Object.freeze({ id: 'year3', name: 'ゴトモン町の 3年め', turns: Object.freeze([
    news(PRESENT, { lab: 40 }, '発表会は だいせいこう！ 株価が 大きく あがったよ。', true),
    news('なつに 町の プールが なおって ひらきそう。', { ice: 15 }, 'プールの かえりに かき氷を 食べる 人が ふえたよ。'),
    news('あきに パンの おまつりが ありそう。', { bakery: 15 }, 'パンの おまつりで ベーカリーが 大にぎわい！'),
    news('ことしの ふゆは 雪が すくなく なりそう。', { snow: -25 }, '雪が すくなくて、雪の グッズは のこって しまったよ。'),
    news('はるに あたらしい 小学校が できて、町に 人が ふえそう。', { bakery: 5, ice: 5, snow: 5, lab: 5 }, '町に 人が ふえて、どの おみせも すこし 人気に なったよ。'),
    news('ことしの なつは 雨が おおく なりそう。', { ice: -20 }, '雨の 日が おおくて、かき氷は あまり うれなかったよ。'),
    news(PRESENT, { lab: -30 }, '発表会は うまく いかなかった…。株価が さがったよ。', true),
    news('ことしの ふゆは 大雪に なりそう。', { snow: 20 }, '大雪で 雪まつりが にぎやか！'),
  ]) }),
]);
export const TURNS = 8;

// The price after a season: season and news together, never below 10.
export function nextPrice(price, percent) {
  return Math.max(10, Math.round(price * (1 + percent / 100)));
}
export function turnEffects(turn, index) {
  const season = SEASON_EFFECTS[SEASONS[index % 4]], effects = {};
  for (const shop of SHOPS) effects[shop.id] = (season[shop.id] ?? 0) + (turn.effects[shop.id] ?? 0);
  return effects;
}

// Final ranks by the coins at the end (the same thresholds for every scenario; checked by tests).
// S: read the news and move the coins; A: read the news and spread over two shops;
// B: buy and hold (分散・長期); C: keep the coins or go against the news.
export const RANK_COINS = Object.freeze({ S: 3000, A: 2000, B: 1050 });
