import { GAME_TYPES } from './gotomonTypes.js';

// How the Gotomon list is ordered, narrowed and searched when a child chooses who to
// bring (a mini-game's start, giving けいけんちの たね). Pure: the lists come in, so
// tests can check every order. Nothing here reads or changes the save.

export const PICKER_SORTS = Object.freeze([
  Object.freeze({ id: 'plays', name: 'よく いっしょに あそぶ じゅん' }),
  Object.freeze({ id: 'level', name: 'レベルが 高い じゅん' }),
  Object.freeze({ id: 'favoured', name: 'この ゲームの とくいタイプ' }),
  Object.freeze({ id: 'friendship', name: 'なかよし じゅん' }),
  Object.freeze({ id: 'newest', name: 'あたらしく なかまに なった じゅん' }),
]);
export const PICKER_PAGE = 12;

// ひらがな → カタカナ, and spaces dropped: names are written in katakana.
export const toKatakana = text => String(text ?? '').replace(/[\s　]/g, '')
  .replace(/[ぁ-ゖ]/g, char => String.fromCharCode(char.charCodeAt(0) + 0x60));

const nameMatches = (name, query) => !query || toKatakana(name).includes(query);

// friends: the owned Gotomon in the order they were caught ({ id, name, type }).
// info(id) → { level, plays, friendship } for the sorts. pinned: いつもの チーム, always first (in its order).
export function pickerList(friends = [], { sort = 'plays', type = 'all', query = '', gameId = null, info = () => ({}), pinned = [] } = {}) {
  const wanted = toKatakana(query), favoured = gameId ? GAME_TYPES[gameId] : null;
  const rows = friends.map((friend, caught) => {
    const value = info(friend.id) ?? {};
    return { friend, caught, level: Number(value.level) || 1, plays: Number(value.plays) || 0, friendship: Number(value.friendship) || 0 };
  }).filter(row => (type === 'all' || row.friend.type === type) && nameMatches(row.friend.name, wanted));
  const by = {
    plays: (a, b) => b.plays - a.plays || b.level - a.level,
    level: (a, b) => b.level - a.level || b.plays - a.plays,
    favoured: (a, b) => Number(b.friend.type === favoured) - Number(a.friend.type === favoured) || b.level - a.level,
    friendship: (a, b) => b.friendship - a.friendship || b.level - a.level,
    newest: (a, b) => b.caught - a.caught,
  }[sort] ?? (() => 0);
  const pin = id => { const at = pinned.indexOf(id); return at < 0 ? Infinity : at; };
  // Ties keep the order they were caught in, so the list never shuffles.
  return rows.sort((a, b) => (pin(a.friend.id) - pin(b.friend.id) || 0) || by(a, b) || a.caught - b.caught).map(row => row.friend);
}

// The types the owned Gotomon have, for the filter chips (in the fixed type order).
export const pickerTypes = (friends = [], order = []) => order.filter(type => friends.some(friend => friend.type === type.id));
