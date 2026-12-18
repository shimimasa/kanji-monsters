import test from 'node:test';
import assert from 'node:assert/strict';
import { installStorage } from '../phase-a/storage-helper.mjs';
import { getDefaultSave, loadSave } from '../../src/core/saveData.js';
import { loadGameData } from '../../src/core/gameState.js';
import { createGotomonService } from '../../src/minigames/gotomonService.js';
import { validateSave } from '../../src/core/saveValidation.js';
import { HOME_ROOM, MAX_ROOMS, MAX_TEAM, normalizeHouse, roomOf, roomMembers, addRoom, editRoom, removeRoom, moveTo, toggleTeam,
  validateHouse, cleanRoomName } from '../../src/minigames/gotomonHouse.js';
import { pickerList } from '../../src/minigames/gotomonPickerRules.js';

const owned = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

test('はじめは「はじめの へや」に 全員。新しく つかまえた子も そこに 入る', () => {
  const house = normalizeHouse(undefined, owned);
  assert.deepEqual(house.rooms.map(room => room.id), [HOME_ROOM]);
  assert.deepEqual(roomMembers(house, owned, HOME_ROOM), owned);
  assert.deepEqual(house.team, []);
  validateHouse(house);
});

test('へやを つくって うつす・なまえと いろを かえる・なくしても ゴトモンは はじめの へやに もどる', () => {
  let house = normalizeHouse(undefined, owned);
  const made = addRoom(house, { name: '  つよい チーム  ', color: 'sky' });
  assert.equal(made.room.name, 'つよい チーム'); assert.equal(made.room.id, 'r1');
  house = moveTo(made.house, ['B', 'C'], 'r1');
  assert.deepEqual(roomMembers(house, owned, 'r1'), ['B', 'C']);
  assert.equal(roomOf(house, 'A'), HOME_ROOM);
  house = editRoom(house, 'r1', { name: 'しんかを めざす', color: 'grape' });
  assert.equal(house.rooms[1].name, 'しんかを めざす'); assert.equal(house.rooms[1].color, 'grape');
  assert.equal(editRoom(house, 'r1', { color: 'rainbow' }), null, 'unknown color');
  assert.equal(editRoom(house, 'r1', { name: '   ' }), null, 'empty name');
  assert.equal(removeRoom(house, HOME_ROOM), null, 'the home room stays');
  const removed = removeRoom(house, 'r1');
  assert.deepEqual(roomMembers(removed, owned, HOME_ROOM), owned, 'nobody is lost');
  assert.equal(addRoom(house, { name: '' }), null);
  assert.equal(cleanRoomName('<b>とても ながい へやの なまえ</b>').length, 10);
  validateHouse(normalizeHouse(removed, owned));
});

test('へやは 12まで、チームは 6ひきまで（7ひきめは ことわる）', () => {
  let house = normalizeHouse(undefined, owned);
  for (let i = 1; i < MAX_ROOMS; i++) house = addRoom(house, { name: `へや${i}` }).house;
  assert.equal(house.rooms.length, MAX_ROOMS);
  assert.equal(addRoom(house, { name: 'もう ひとつ' }), null);
  for (const id of owned.slice(0, MAX_TEAM)) house = toggleTeam(house, id);
  assert.equal(house.team.length, MAX_TEAM);
  assert.equal(toggleTeam(house, 'G'), null);
  house = toggleTeam(house, 'A');
  assert.deepEqual(house.team, ['B', 'C', 'D', 'E', 'F']);
  validateHouse(house);
});

test('持っていない子・知らない へや・二重は 読みこみで おとす', () => {
  const house = normalizeHouse({ version: 1, rooms: [{ id: HOME_ROOM, name: 'おうち', color: 'peach' }, { id: 'r2', name: 'x', color: 'sky' }, { id: 'r2', name: 'y', color: 'sky' }, { id: 'bad', name: 'z', color: 'sky' }],
    places: { A: 'r2', Z: 'r2', B: 'r9', C: HOME_ROOM }, team: ['A', 'A', 'Z', 'B'] }, owned);
  assert.deepEqual(house.rooms.map(room => `${room.id}:${room.name}:${room.color}`), ['home:おうち:peach', 'r2:x:sky']);
  assert.deepEqual(house.places, { A: 'r2' });
  assert.deepEqual(house.team, ['A', 'B']);
  for (const bad of [null, { version: 2, rooms: [], places: {}, team: [] },
    { version: 1, rooms: [{ id: 'r1', name: 'a', color: 'sky' }], places: {}, team: [] },
    { version: 1, rooms: [{ id: HOME_ROOM, name: 'a', color: 'sky' }], places: { A: 'r5' }, team: [] },
    { version: 1, rooms: [{ id: HOME_ROOM, name: 'a', color: 'sky' }], places: {}, team: ['A', 'A'] },
    { version: 1, rooms: [{ id: HOME_ROOM, name: 'a', color: 'sky' }], places: {}, team: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] }]) {
    assert.throws(() => validateHouse(bad), JSON.stringify(bad));
  }
});

test('いつもの チームは 一覧の いちばん 上（チームの じゅん）、しぼりこみは そのまま', () => {
  const friends = [{ id: 'a', name: 'アカ', type: 'food' }, { id: 'b', name: 'ベニ', type: 'fest' }, { id: 'c', name: 'クロ', type: 'food' }];
  const info = id => ({ a: { level: 9 }, b: { level: 1 }, c: { level: 5 } })[id];
  assert.deepEqual(pickerList(friends, { sort: 'level', info, pinned: ['c', 'b'] }).map(item => item.id), ['c', 'b', 'a']);
  assert.deepEqual(pickerList(friends, { sort: 'level', info, pinned: ['b'], type: 'food' }).map(item => item.id), ['a', 'c']);
});

test('サービス：おうちを セーブし、セーブの 確認も とおる。持っていない子は 入らない', async () => {
  const initial = getDefaultSave(); initial.player.collection.gotomonIds = ['HKD-E01', 'HKD-E02', 'HKD-E03'];
  installStorage({ krb_save: JSON.stringify(initial) }); await loadGameData();
  const service = createGotomonService({ now: () => 1000, lookup: id => ({ id, name: id, grade: 1, category: '食文化' }) });
  assert.deepEqual(service.getHouse().rooms.map(room => room.id), [HOME_ROOM]);
  const made = service.updateHouse(house => addRoom(house, { name: 'つよい', color: 'sun' })?.house);
  assert.equal(made.ok, true);
  assert.equal(service.updateHouse(house => moveTo(house, ['HKD-E02', 'NOPE'], 'r1')).ok, true);
  assert.equal(service.updateHouse(house => toggleTeam(house, 'HKD-E03')).ok, true);
  const house = service.getHouse();
  assert.deepEqual(house.places, { 'HKD-E02': 'r1' }, 'a Gotomon not owned is dropped');
  assert.deepEqual(house.team, ['HKD-E03']);
  assert.equal(service.updateHouse(() => null).ok, false, 'a refused change saves nothing');
  validateSave(loadSave());
  assert.deepEqual(loadSave().player.collection.gotomonIds, ['HKD-E01', 'HKD-E02', 'HKD-E03'], 'the collection is never changed');
});
