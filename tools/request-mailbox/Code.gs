/**
 * ヨミタビ おねがいポスト（Google Apps Script）
 * 子どもの「こうして ほしい」を スプレッドシートに ためて、1しゅうかんに 1かい
 * この スクリプトの 持ち主（先生）の Gmail に まとめて 送ります。無料で うごきます。
 *
 * つかいかた: tools/request-mailbox/README.md を 見てください。
 *   1) この ファイルを スプレッドシートの Apps Script に はりつける
 *   2) setup を 1かい 実行（毎週の 自動送信を つくる）
 *   3) 「ウェブアプリ」として デプロイし、URL を ヨミタビに 登録する
 */

var SHEET_NAME = 'おねがい';
var HEADERS = ['受けとった日時', 'しゅるい', 'どこの こと', 'おねがい', '送った画面', 'メールで まとめた日'];
var KINDS = { idea: '💡 ミニゲームの アイデア', trouble: '😥 こまった こと', gotomon: '🐾 ほしい ゴトモン・きのう', other: '✉️ その ほか' };
var TEXT_MAX = 200;
var DAILY_MAX = 300;       // 1日に うけとる さいだい（いたずら よけ）
var MINUTE_MAX = 30;       // 1分に うけとる さいだい
var SEND_WHEN_EMPTY = false; // 0件の 週にも メールを 送るなら true
var DIGEST_WEEKDAY = 'MONDAY', DIGEST_HOUR = 7; // 毎週 月曜 7時ごろ

// --- ここから 下は テストでも つかう ふつうの 関数 -------------------------------

function maskPersonal(text) {
  return String(text == null ? '' : text)
    .replace(/[\w.+-]+[@＠][\w-]+([.．][\w-]+)+/g, '（メール）')
    .replace(/[0-9０-９][0-9０-９\-－ー‐ 　()（）]{5,}[0-9０-９]/g, function (run) {
      return (run.match(/[0-9０-９]/g) || []).length >= 7 ? '（すうじ）' : run;
    });
}

// 届いた 中身を たしかめる。だめなら null。
function cleanRequest(body) {
  if (!body || body.k !== 'yomitabi' || body.v !== 1 || !KINDS.hasOwnProperty(body.kind)) return null;
  var text = String(body.text == null ? '' : body.text).replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, '').trim();
  text = maskPersonal(Array.from(text).slice(0, TEXT_MAX).join(''));
  if (!text) return null;
  var short = function (value) { return String(value == null ? '' : value).replace(/[\u0000-\u001f<>]/g, '').slice(0, 40); };
  // スプレッドシートの 式として 読まれない ように（= + - @ で はじまる 文字）
  var safe = function (value) { return /^[=+\-@]/.test(value) ? '\'' + value : value; };
  return { kind: body.kind, text: safe(text), game: safe(short(body.game)), screen: safe(short(body.screen)) };
}

// 1しゅうかん分の メールの 件名と 本文。rows: [[日時, しゅるいID, どこ, おねがい, 画面], ...]
function buildDigest(rows, from, to, sheetUrl) {
  var fmt = function (d) { return (d.getMonth() + 1) + '/' + d.getDate(); };
  var subject = '【ヨミタビ】今週の おねがい ' + rows.length + '件（' + fmt(from) + '〜' + fmt(to) + '）';
  var lines = ['子どもたちから とどいた おねがいです（' + fmt(from) + '〜' + fmt(to) + '）。', ''];
  Object.keys(KINDS).forEach(function (kind) {
    var list = rows.filter(function (row) { return row[1] === kind; });
    if (!list.length) return;
    lines.push('■ ' + KINDS[kind] + '（' + list.length + '件）');
    list.forEach(function (row) {
      var when = row[0] && typeof row[0].getMonth === 'function' ? fmt(row[0]) : '';
      lines.push('・' + (row[2] ? '[' + row[2] + '] ' : '') + String(row[3]).replace(/^'/, '') + (when ? '（' + when + '）' : ''));
    });
    lines.push('');
  });
  if (!rows.length) lines.push('今週は おねがいが ありませんでした。');
  lines.push('ぜんぶの 記録: ' + sheetUrl);
  lines.push('※ 名前・電話番号・メールアドレスらしい 文字は 自動で かくしています。');
  return { subject: subject, body: lines.join('\n') };
}

// --- ここから 下は Google の 上で うごく 部分 ------------------------------------

function sheet_() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  return sheet;
}

function reply_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON);
}

// ヨミタビから おねがいが 届いた とき
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var request = cleanRequest(body);
    if (!request) return reply_(false);
    var cache = CacheService.getScriptCache();
    var now = new Date();
    var dayKey = 'd' + Utilities.formatDate(now, 'Asia/Tokyo', 'yyyyMMdd');
    var minuteKey = 'm' + Utilities.formatDate(now, 'Asia/Tokyo', 'yyyyMMddHHmm');
    var lock = LockService.getScriptLock(); lock.waitLock(5000);
    try {
      var day = Number(cache.get(dayKey) || 0), minute = Number(cache.get(minuteKey) || 0);
      if (day >= DAILY_MAX || minute >= MINUTE_MAX) return reply_(false);
      cache.put(dayKey, String(day + 1), 6 * 60 * 60); cache.put(minuteKey, String(minute + 1), 120);
      sheet_().appendRow([now, request.kind, request.game, request.text, request.screen, '']);
    } finally { lock.releaseLock(); }
    return reply_(true);
  } catch (error) {
    return reply_(false);
  }
}

// 毎週の まとめメール（setup が 自動で 毎週 よびだす）
function weeklyDigest() {
  var sheet = sheet_();
  var last = sheet.getLastRow();
  var rows = last > 1 ? sheet.getRange(2, 1, last - 1, HEADERS.length).getValues() : [];
  var waiting = [], indexes = [];
  rows.forEach(function (row, i) { if (!row[5]) { waiting.push(row); indexes.push(i + 2); } });
  var to = new Date(), from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
  if (!waiting.length && !SEND_WHEN_EMPTY) return;
  var mail = buildDigest(waiting, from, to, SpreadsheetApp.getActiveSpreadsheet().getUrl());
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), mail.subject, mail.body);
  indexes.forEach(function (row) { sheet.getRange(row, 6).setValue(to); });
}

// 最初に 1かいだけ 実行: 見出しを つくり、毎週の 自動送信を つくりなおす
function setup() {
  sheet_();
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'weeklyDigest') ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('weeklyDigest').timeBased().onWeekDay(ScriptApp.WeekDay[DIGEST_WEEKDAY]).atHour(DIGEST_HOUR).create();
}

// ためしに いま まとめメールを 送る（0件でも 送る）
function testDigest() {
  var keep = SEND_WHEN_EMPTY; SEND_WHEN_EMPTY = true;
  try { weeklyDigest(); } finally { SEND_WHEN_EMPTY = keep; }
}

if (typeof module !== 'undefined') module.exports = { maskPersonal: maskPersonal, cleanRequest: cleanRequest, buildDigest: buildDigest, KINDS: KINDS };
