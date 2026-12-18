import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { cleanRequest, maskPersonal, createRequestBox, isRequestBoxReady, REQUEST_DAILY_MAX, REQUEST_TEXT_MAX } from '../../src/services/requestBox.js';

const POST_URL = 'https://script.google.com/macros/s/AKfycbTEST_abc-123/exec';
const memory = () => { const data = new Map(); return { getItem: k => data.has(k) ? data.get(k) : null, setItem: (k, v) => data.set(k, String(v)), data }; };

test('電話番号・メールアドレスは 端末で かくす（短い 数は そのまま）', () => {
  assert.equal(maskPersonal('でんわは 090-1234-5678 だよ'), 'でんわは （すうじ） だよ');
  assert.equal(maskPersonal('０９０１２３４５６７８'), '（すうじ）');
  assert.equal(maskPersonal('mail: taro.y@example.co.jp'), 'mail: （メール）');
  assert.equal(maskPersonal('3もんめが むずかしい。10かい やった'), '3もんめが むずかしい。10かい やった');
  assert.equal(maskPersonal('2026年12月18日'), '2026年12月18日');
});

test('おくる 中身：しゅるいと 文が いる。200もじで きる。名前や アカウントは 入らない', () => {
  assert.equal(cleanRequest({ kind: 'nope', text: 'a' }), null);
  assert.equal(cleanRequest({ kind: 'idea', text: '   ' }), null);
  const long = cleanRequest({ kind: 'idea', text: 'あ'.repeat(500), game: 'ゴトモン・とけいあわせ', screen: 'ミニゲーム広場' }, new Date('2026-12-18T00:00:00Z'));
  assert.equal(Array.from(long.text).length, REQUEST_TEXT_MAX);
  assert.deepEqual(Object.keys(long).sort(), ['at', 'game', 'k', 'kind', 'screen', 'text', 'v']);
  assert.equal(cleanRequest({ kind: 'trouble', text: '<b>ボタン</b>が\u0007おせない' }).text, 'bボタン/bがおせない');
});

test('うけとり先が ないときは とじている。1日5かいまで', async () => {
  assert.equal(isRequestBoxReady(''), false);
  assert.equal(isRequestBoxReady('https://example.com/exec'), false);
  assert.equal(isRequestBoxReady(POST_URL), true);
  const closed = createRequestBox({ url: '', fetcher: async () => {}, storage: memory() });
  assert.deepEqual(await closed.send({ kind: 'idea', text: 'x' }), { ok: false, reason: 'closed' });
  const posts = [];
  const box = createRequestBox({ url: POST_URL, fetcher: async (url, init) => { posts.push({ url, init }); }, storage: memory(), now: () => new Date(2026, 11, 18, 9) });
  for (let i = 0; i < REQUEST_DAILY_MAX; i++) assert.deepEqual(await box.send({ kind: 'idea', text: `${i}` }), { ok: true, queued: false });
  assert.deepEqual(await box.send({ kind: 'idea', text: 'more' }), { ok: false, reason: 'limit' });
  assert.equal(box.remainingToday(), 0);
  assert.equal(posts.length, REQUEST_DAILY_MAX);
  assert.equal(posts[0].init.method, 'POST'); assert.equal(posts[0].init.mode, 'no-cors');
  assert.equal(JSON.parse(posts[0].init.body).k, 'yomitabi');
});

test('つながらない ときは 端末に とっておき、つぎに とどける', async () => {
  let online = false, fail = false; const posts = [];
  const storage = memory();
  const box = createRequestBox({ url: POST_URL, storage, online: () => online, fetcher: async (_, init) => { if (fail) throw new Error('net'); posts.push(init.body); } });
  assert.deepEqual(await box.send({ kind: 'other', text: 'オフライン' }), { ok: true, queued: true });
  assert.equal(box.pending(), 1); assert.equal(posts.length, 0);
  online = true; fail = true;
  assert.deepEqual(await box.send({ kind: 'other', text: 'しっぱい' }), { ok: true, queued: true });
  assert.equal(box.pending(), 2);
  fail = false;
  assert.equal(await box.flush(), 2);
  assert.equal(box.pending(), 0); assert.equal(posts.length, 2);
});

function loadScript() {
  const context = { module: { exports: {} } };
  vm.runInNewContext(readFileSync(new URL('../../tools/request-mailbox/Code.gs', import.meta.url), 'utf8'), context);
  return context.module.exports;
}

test('うけとり側（Apps Script）：中身の たしかめ・式に ならない・週の まとめメール', () => {
  const gas = loadScript();
  assert.equal(gas.cleanRequest({ k: 'other', v: 1, kind: 'idea', text: 'a' }), null);
  assert.equal(gas.cleanRequest({ k: 'yomitabi', v: 1, kind: 'idea', text: '' }), null);
  const ok = gas.cleanRequest({ k: 'yomitabi', v: 1, kind: 'idea', text: '=HYPERLINK("x") 090-1111-2222', game: '+ゲーム', screen: 'ミニゲーム広場' });
  assert.equal(ok.text, '\'=HYPERLINK("x") （すうじ）', 'a formula is kept as text');
  assert.equal(ok.game, '\'+ゲーム');
  const from = new Date(2026, 11, 11), to = new Date(2026, 11, 18);
  const mail = gas.buildDigest([[new Date(2026, 11, 12), 'idea', 'ゴトモン・とけいあわせ', 'はりを もっと 大きく', 'ミニゲーム広場'],
    [new Date(2026, 11, 13), 'trouble', '', 'ボタンが ちいさい', 'タイトル'],
    [new Date(2026, 11, 14), 'idea', '', '\'=1+1', 'タイトル']], from, to, 'https://docs.google.com/x');
  assert.equal(mail.subject, '【ヨミタビ】今週の おねがい 3件（12/11〜12/18）');
  assert.match(mail.body, /■ 💡 ミニゲームの アイデア（2件）\n・\[ゴトモン・とけいあわせ\] はりを もっと 大きく（12\/12）\n・=1\+1（12\/14）/);
  assert.match(mail.body, /■ 😥 こまった こと（1件）/);
  assert.match(mail.body, /https:\/\/docs\.google\.com\/x/);
  assert.match(gas.buildDigest([], from, to, 'u').body, /今週は おねがいが ありませんでした/);
});
