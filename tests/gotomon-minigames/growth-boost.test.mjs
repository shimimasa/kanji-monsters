import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage } from '../phase-a/storage-helper.mjs';
import { getDefaultSave, loadSave } from '../../src/core/saveData.js';
import { loadGameData } from '../../src/core/gameState.js';
import { createGotomonService } from '../../src/minigames/gotomonService.js';
import { validateSave } from '../../src/core/saveValidation.js';
import { XP_THRESHOLDS } from '../../src/minigames/companionGrowth.js';
import { adventureXP, adventureDelta, depositXP, XP_BANK_MAX } from '../../src/minigames/adventureXp.js';
import { pickerList, pickerTypes, toKatakana, PICKER_SORTS } from '../../src/minigames/gotomonPickerRules.js';
import { GOTOMON_TYPES } from '../../src/minigames/gotomonTypes.js';
import { installAdventureGrowth } from '../../src/init/adventureGrowth.js';

test('本編のXP：答えた数（正誤なし）＋クリア。1回の画面で上限つき', () => {
  assert.equal(adventureXP({ answered: 10, cleared: 1 }), 20);
  assert.equal(adventureXP({ answered: 0, cleared: 0 }), 0);
  assert.equal(adventureXP({ answered: 500, cleared: 9 }), 40 + 30, 'caps: 40 answers, 3 clears');
  assert.equal(adventureXP({ answered: -3, cleared: 1.5 }), 0, 'only whole positive counts');
  assert.equal(depositXP(XP_BANK_MAX - 5, 50), XP_BANK_MAX);
  assert.equal(depositXP(undefined, 12), 12);
});

test('セーブが かわったら 数えなおし（読みこみ・べつの人・リセットで XPが とびださない）', () => {
  const a = { owner: 'o1', answered: 100, cleared: 3 };
  assert.deepEqual(adventureDelta(null, a), { fresh: true, answered: 0, cleared: 0 });
  assert.deepEqual(adventureDelta(a, { owner: 'o1', answered: 112, cleared: 4 }), { fresh: false, answered: 12, cleared: 1 });
  assert.equal(adventureDelta(a, { owner: 'o2', answered: 900, cleared: 9 }).fresh, true, 'another save');
  assert.equal(adventureDelta(a, { owner: 'o1', answered: 0, cleared: 0 }).fresh, true, 'a reset');
  assert.equal(adventureDelta(a, null).fresh, true, 'not ready');
});

const friends = [
  { id: 'a', name: 'キツネビ', type: 'legend' }, { id: 'b', name: 'リンゴン', type: 'food' },
  { id: 'c', name: 'キノコロ', type: 'nature' }, { id: 'd', name: 'アカベコン', type: 'craft' },
];
const facts = { a: { level: 3, plays: 2, friendship: 9 }, b: { level: 7, plays: 9, friendship: 1 }, c: { level: 3, plays: 9, friendship: 30 }, d: { level: 1, plays: 0, friendship: 0 } };
const ids = list => list.map(item => item.id).join('');

test('ならべかた・タイプ・ひらがなの なまえさがし（同じ ときは つかまえた じゅん）', () => {
  const info = id => facts[id];
  assert.equal(ids(pickerList(friends, { sort: 'plays', info })), 'bcad', 'plays, then level');
  assert.equal(ids(pickerList(friends, { sort: 'level', info })), 'bcad');
  assert.equal(ids(pickerList(friends, { sort: 'friendship', info })), 'cabd');
  assert.equal(ids(pickerList(friends, { sort: 'newest', info })), 'dcba');
  // gotomonPush favours craft.
  assert.equal(ids(pickerList(friends, { sort: 'favoured', gameId: 'gotomonPush', info })), 'dbac');
  assert.equal(ids(pickerList(friends, { type: 'nature', info })), 'c');
  assert.equal(ids(pickerList(friends, { query: 'きの', info })), 'c', 'hiragana finds katakana');
  assert.equal(ids(pickerList(friends, { query: ' キ ', sort: 'newest', info })), 'ca');
  assert.equal(pickerList(friends, { query: 'ぴかちゅう', info }).length, 0);
  assert.equal(toKatakana('あいぼう　ん'), 'アイボウン');
  assert.deepEqual(pickerTypes(friends, GOTOMON_TYPES).map(type => type.id), GOTOMON_TYPES.map(type => type.id).filter(id => ['legend', 'food', 'nature', 'craft'].includes(id)));
  assert.equal(PICKER_SORTS.length, 5);
});

async function fixture({ bank } = {}) {
  const initial = getDefaultSave(); initial.player.collection.gotomonIds = ['HKD-E01', 'HKD-E02'];
  initial.player.miniGames = { version: 1, games: {}, selectedGotomonId: 'HKD-E01', companions: {
    'HKD-E01': { plays: 3, friendship: 5, xp: XP_THRESHOLDS[3] + 100, medals: [] },
    'HKD-E02': { plays: 1, friendship: 1, xp: 10, medals: [] } }, ...(bank !== undefined ? { xpBank: { version: 1, xp: bank } } : {}) };
  installStorage({ krb_save: JSON.stringify(initial) }); await loadGameData();
  return createGotomonService({ now: () => 1000, lookup: id => ({ id, name: id, grade: 1, category: '食文化' }) });
}

test('ミニゲームで もらった XPと 同じだけ たねが たまる（Lv10でも たまる）', async () => {
  const service = await fixture();
  assert.equal(service.getXpBank(), 0);
  const run = { owner: service.getOwner(), sessionId: 's1', gameId: 'mathSprint', gotomonId: 'HKD-E01',
    score: 500, correct: 8, maxCombo: 2, completed: true, finished: true, activeElapsedMs: 60000 };
  run.ticket = service.beginPlay(run);
  const receipt = service.awardGotomonPlayResult(run);
  assert.equal(receipt.ok, true);
  assert.ok(receipt.reward.earnedXP > 0);
  assert.equal(service.getXpBank(), receipt.reward.earnedXP);
  assert.equal(receipt.reward.xpBank, receipt.reward.earnedXP);
  validateSave(loadSave());
  assert.equal(service.awardGotomonPlayResult(run).reward.duplicate, true);
  assert.equal(service.getXpBank(), receipt.reward.earnedXP, 'the same run never fills the jar twice');
});

test('たねを あげる：持っている分だけ、Lv10を こえない、持っていない ゴトモンには あげない', async () => {
  const service = await fixture({ bank: 300 });
  assert.equal(service.giveBankXp('HKD-E02', 0).ok, false);
  assert.equal(service.giveBankXp('HKD-E99', 10).ok, false, 'not owned');
  const first = service.giveBankXp('HKD-E02', 40);
  assert.equal(first.ok, true); assert.equal(first.reward.given, 40);
  assert.equal(service.getGrowth('HKD-E02').xp, 50); assert.equal(first.reward.levelUp, false);
  assert.equal(service.getXpBank(), 260);
  const more = service.giveBankXp('HKD-E02', 9999);
  assert.equal(more.reward.given, 260, 'never more than the jar');
  assert.equal(service.getXpBank(), 0);
  assert.equal(more.reward.levelUp, true);
  assert.equal(service.giveBankXp('HKD-E02', 1).ok, false, 'an empty jar');
  validateSave(loadSave());
  const full = await fixture({ bank: 5000 });
  const top = full.giveBankXp('HKD-E01', 5000);
  assert.equal(top.reward.after.level, 10);
  assert.equal(top.reward.given, XP_THRESHOLDS[9] - XP_THRESHOLDS[3] - 100, 'only up to Lv10');
  assert.equal(full.getXpBank(), 5000 - top.reward.given);
  assert.ok(top.reward.newLooks.includes('evolve') || top.reward.newLooks.includes('glow'));
  assert.equal(full.giveBankXp('HKD-E01', 10).ok, false, 'fully grown');
});

test('本編：えらんだ あいぼうに XP、同じだけ たねへ。数は セーブから 読む', async () => {
  const service = await fixture();
  const save = loadSave();
  save.player.study.answers = { k1: { correct: 3, incorrect: 2 }, k2: { correct: 1, incorrect: 0 } };
  save.player.coreStats.stagesCleared = 2;
  installStorage({ krb_save: JSON.stringify(save) }); await loadGameData();
  assert.deepEqual({ ...service.getAdventureCounts(), owner: 'x' }, { owner: 'x', answered: 6, cleared: 2 });
  assert.equal(service.awardAdventureXP({ owner: 'someone else', answered: 5 }).ok, false);
  const before = service.getGrowth('HKD-E01').xp;
  const award = service.awardAdventureXP({ owner: service.getOwner(), answered: 12, cleared: 1 });
  assert.equal(award.ok, true);
  assert.equal(award.reward.earnedXP, 22);
  assert.equal(service.getGrowth('HKD-E01').xp, before + 22);
  assert.equal(service.getXpBank(), 22);
  validateSave(loadSave());
});

test('画面が かわるたびに 数え、最初と セーブが かわった時は 数えなおす', () => {
  let counts = { owner: 'o', answered: 50, cleared: 1 }, handler = null;
  const awarded = [];
  const service = { getAdventureCounts: () => counts, awardAdventureXP: value => { awarded.push(value); return { ok: false }; } };
  installAdventureGrowth({ doc: null, service, on: (_, fn) => { handler = fn; } });
  handler(); assert.equal(awarded.length, 0, 'nothing new');
  counts = { owner: 'o', answered: 58, cleared: 2 }; handler();
  assert.deepEqual(awarded.at(-1), { owner: 'o', answered: 8, cleared: 1 });
  counts = { owner: 'p', answered: 900, cleared: 9 }; handler();
  assert.equal(awarded.length, 1, 'another save is a fresh start');
  counts = { owner: 'p', answered: 903, cleared: 9 }; handler();
  assert.deepEqual(awarded.at(-1), { owner: 'p', answered: 3, cleared: 0 });
});

test('たねの セーブは 0〜99999 の 整数だけ', () => {
  const save = getDefaultSave();
  save.player.miniGames = { version: 1, games: {}, companions: {}, xpBank: { version: 1, xp: 40 } };
  validateSave(save);
  for (const bad of [{ version: 1, xp: -1 }, { version: 1, xp: 1.5 }, { version: 2, xp: 1 }, { version: 1, xp: 100000 }, 5, null]) {
    save.player.miniGames.xpBank = bad;
    assert.throws(() => validateSave(save), JSON.stringify(bad));
  }
});
