// おねがいポスト: the child's wish to the teacher (sent by requestBox, read once a week).
import { element, button } from './adventureUI.js';
import { REQUEST_KINDS, REQUEST_TEXT_MAX, requestBox } from '../services/requestBox.js';

// games: [{ id, title }] for the mini-game list (the square passes them; the title screen does not).
export function createRequestDialog({ doc, box = requestBox, games = [], screen = '', initialGame = '', onClose = () => {} }) {
  let kind = null, sending = false;
  const dialog = element(doc, 'dialog', 'yt-companion-dialog yt-request');
  dialog.setAttribute('aria-label', 'おねがいを おくる');
  const header = element(doc, 'div', 'yt-picker-header');
  header.append(element(doc, 'h2', '', '📮 おねがいを おくる'), button(doc, '閉じる', () => dialog.close()));
  const lead = element(doc, 'p', '', 'ヨミタビや ミニゲームを「こうして ほしい」を 先生に おしえてね。先生が 1しゅうかんに 1かい まとめて よむよ。');
  const form = element(doc, 'div', 'yt-request-form');
  const kinds = element(doc, 'div', 'yt-request-kinds'); kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'おねがいの しゅるい');
  const kindButtons = REQUEST_KINDS.map(item => {
    const choice = button(doc, `${item.icon} ${item.name}`, () => { kind = item.id; sync(); }, 'yt-request-kind');
    choice.dataset.kind = item.id; choice.setAttribute('role', 'radio'); kinds.append(choice); return choice;
  });
  const gameLabel = element(doc, 'label', 'yt-request-game', 'どこの こと？ ');
  const gameSelect = element(doc, 'select'); gameSelect.setAttribute('aria-label', 'どこの こと');
  for (const [value, text] of [['ヨミタビ ぜんたい', 'ヨミタビ ぜんたい'], ['ぼうけん（漢字の バトル）', 'ぼうけん（漢字の バトル）'], ['ミニゲーム広場', 'ミニゲーム広場'],
    ...games.map(game => [game.title, `ミニゲーム：${game.title}`])]) {
    const option = element(doc, 'option', '', text); option.value = value; gameSelect.append(option);
  }
  if (initialGame) gameSelect.value = initialGame;
  gameLabel.append(gameSelect);
  const text = element(doc, 'textarea', 'yt-request-text');
  text.maxLength = REQUEST_TEXT_MAX; text.rows = 4; text.placeholder = 'たとえば「この ゲームで ○○が したい」「ここが むずかしかった」';
  text.setAttribute('aria-label', 'おねがいの なかみ');
  const counter = element(doc, 'small', 'yt-request-count');
  const note = element(doc, 'p', 'yt-note', '⚠️ なまえ・じゅうしょ・でんわばんごう・メールアドレスは かかないでね。');
  const message = element(doc, 'p', 'yt-request-message'); message.setAttribute('role', 'status');
  const send = button(doc, 'おくる', async () => {
    if (sending) return;
    if (!kind) { message.textContent = 'うえの しゅるいを 1つ えらんでね。'; return; }
    if (!text.value.trim()) { message.textContent = 'おねがいを かいてね。'; text.focus(); return; }
    sending = true; sync();
    const result = await box.send({ kind, text: text.value, game: gameSelect.value, screen });
    sending = false;
    if (result.ok) {
      form.hidden = true; send.hidden = true;
      message.textContent = result.queued ? 'いまは つながらないので、この たんまつに とっておくよ。つぎに ひらいた ときに とどけるね。ありがとう！'
        : 'とどいたよ！ ありがとう。先生が よんで、ヨミタビを もっと たのしく するね。';
      again.hidden = box.remainingToday() <= 0;
    } else message.textContent = result.reason === 'limit' ? 'きょうは たくさん おくってくれたね。また あした おしえてね。'
      : result.reason === 'closed' ? 'いまは おくれないよ。また こんど おしえてね。' : 'おねがいを かいてね。';
    sync();
  }, 'yt-primary');
  send.dataset.action = 'request-send';
  const again = button(doc, 'もう ひとつ おくる', () => { kind = null; text.value = ''; form.hidden = false; send.hidden = false; again.hidden = true; message.textContent = ''; sync(); text.focus(); }, 'yt-request-again');
  again.hidden = true;
  function sync() {
    kindButtons.forEach(choice => choice.setAttribute('aria-checked', String(choice.dataset.kind === kind)));
    counter.textContent = `${Array.from(text.value).length} / ${REQUEST_TEXT_MAX}もじ`;
    send.disabled = sending;
    send.textContent = sending ? 'おくっています…' : 'おくる';
  }
  text.addEventListener('input', sync);
  form.append(element(doc, 'p', 'yt-request-step', '① どんな おねがい？'), kinds, gameLabel,
    element(doc, 'p', 'yt-request-step', '② おねがいを かこう'), text, counter, note);
  dialog.append(header, lead, form, message, send, again);
  if (box.remainingToday() <= 0) { form.hidden = true; send.hidden = true; message.textContent = 'きょうは たくさん おくってくれたね。また あした おしえてね。'; }
  dialog.addEventListener('close', () => { dialog.remove(); onClose(); });
  sync();
  box.flush?.().catch?.(() => {});
  return dialog;
}

// Opens the post box over any screen (the square, the title). Nothing when it is not set up.
export function openRequestDialog(options = {}) {
  const doc = options.doc ?? document;
  if (!requestBox.ready() || doc.querySelector('dialog.yt-request[open]')) return null;
  const dialog = createRequestDialog({ doc, ...options });
  doc.body.append(dialog); dialog.showModal();
  return dialog;
}
