// おねがいポスト: a child sends the teacher a wish about ヨミタビ or a mini-game.
// The request goes to the teacher's own Google Apps Script (tools/request-mailbox),
// which keeps it in a sheet and mails a weekly summary. Only the kind, the text
// (200 characters, phone numbers and mail addresses hidden), the game and the screen
// are sent: no name, no account, no learning record. Sending never changes rewards.

// The address of the teacher's Apps Script web app. Empty: the post box is hidden.
const BUILT_IN_URL = 'https://script.google.com/macros/s/AKfycbwoozPaUOreJRynrJXYh1AxjhrWwws_VDARgWem3fCTyH500S-H3HK3TI1XrGsPxRDO/exec';
export const REQUEST_BOX_URL = String((typeof import.meta !== 'undefined' && import.meta.env?.VITE_REQUEST_URL) || BUILT_IN_URL).trim();
export const isRequestBoxReady = (url = REQUEST_BOX_URL) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url);

export const REQUEST_KINDS = Object.freeze([
  Object.freeze({ id: 'idea', icon: '💡', name: 'ミニゲームの アイデア' }),
  Object.freeze({ id: 'trouble', icon: '😥', name: 'こまった こと' }),
  Object.freeze({ id: 'gotomon', icon: '🐾', name: 'ほしい ゴトモン・きのう' }),
  Object.freeze({ id: 'other', icon: '✉️', name: 'その ほか' }),
]);
export const REQUEST_TEXT_MAX = 200;
export const REQUEST_DAILY_MAX = 5;
const OUTBOX_KEY = 'yomitabi.requestOutbox', COUNT_KEY = 'yomitabi.requestCount', OUTBOX_MAX = 10;

// Mail addresses and long runs of digits (phone numbers, addresses) never leave the device.
export function maskPersonal(text) {
  return String(text ?? '')
    .replace(/[\w.+-]+[@＠][\w-]+([.．][\w-]+)+/g, '（メール）')
    .replace(/[0-9０-９][0-9０-９\-－ー‐ 　()（）]{5,}[0-9０-９]/g, run => (run.match(/[0-9０-９]/g) ?? []).length >= 7 ? '（すうじ）' : run);
}

// A request that is safe to send, or null (no kind, or nothing written).
export function cleanRequest({ kind, text, game = '', screen = '' } = {}, now = new Date()) {
  if (!REQUEST_KINDS.some(item => item.id === kind)) return null;
  const plain = String(text ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, '').replace(/\r\n?/g, '\n').trim();
  const body = maskPersonal(Array.from(plain).slice(0, REQUEST_TEXT_MAX).join(''));
  if (!body) return null;
  const short = value => String(value ?? '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 40);
  return { v: 1, k: 'yomitabi', kind, text: body, game: short(game), screen: short(screen), at: now.toISOString() };
}

const read = (storage, key, fallback) => { try { const value = JSON.parse(storage?.getItem(key) ?? 'null'); return value ?? fallback; } catch { return fallback; } };
const write = (storage, key, value) => { try { storage?.setItem(key, JSON.stringify(value)); } catch { /* a convenience only */ } };
const today = (now = new Date()) => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

// How many more this device can send today (a gentle limit against accidents and junk).
export function sentToday(storage, now = new Date()) {
  const count = read(storage, COUNT_KEY, null);
  return count?.day === today(now) ? Number(count.n) || 0 : 0;
}

export function createRequestBox({ url = REQUEST_BOX_URL, fetcher = globalThis.fetch?.bind(globalThis), storage = globalThis.localStorage,
  online = () => globalThis.navigator?.onLine !== false, now = () => new Date() } = {}) {
  const post = request => fetcher(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(request) });
  const outbox = () => read(storage, OUTBOX_KEY, []).filter(item => item && typeof item.text === 'string');
  return {
    ready: () => isRequestBoxReady(url) && typeof fetcher === 'function',
    remainingToday: () => Math.max(0, REQUEST_DAILY_MAX - sentToday(storage, now())),
    pending: () => outbox().length,
    // Returns { ok, queued } — queued: kept on this device and sent next time.
    async send(input) {
      const request = cleanRequest(input, now());
      if (!request) return { ok: false, reason: 'empty' };
      if (!this.ready()) return { ok: false, reason: 'closed' };
      if (sentToday(storage, now()) >= REQUEST_DAILY_MAX) return { ok: false, reason: 'limit' };
      write(storage, COUNT_KEY, { day: today(now()), n: sentToday(storage, now()) + 1 });
      if (!online()) { write(storage, OUTBOX_KEY, [...outbox(), request].slice(-OUTBOX_MAX)); return { ok: true, queued: true }; }
      try { await post(request); return { ok: true, queued: false }; }
      catch { write(storage, OUTBOX_KEY, [...outbox(), request].slice(-OUTBOX_MAX)); return { ok: true, queued: true }; }
    },
    // Sends what waited offline; what still fails stays for next time.
    async flush() {
      if (!this.ready() || !online()) return 0;
      const waiting = outbox(), left = [];
      let sent = 0;
      for (const request of waiting) { try { await post(request); sent++; } catch { left.push(request); } }
      write(storage, OUTBOX_KEY, left);
      return sent;
    },
  };
}

export const requestBox = createRequestBox();
