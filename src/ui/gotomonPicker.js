// The Gotomon list a child chooses from: sorted, narrowed by type, searched by name,
// and shown 12 at a time. Used at a mini-game's start and for けいけんちの たね.
import { element, button, companionPortrait, typeChip } from './adventureUI.js';
import { GOTOMON_TYPES } from '../minigames/gotomonTypes.js';
import { PICKER_SORTS, PICKER_PAGE, pickerList, pickerTypes } from '../minigames/gotomonPickerRules.js';

const SORT_KEY = 'yomitabi.pickerSort';
const readSort = () => { try { const v = localStorage.getItem(SORT_KEY); return PICKER_SORTS.some(s => s.id === v) ? v : 'plays'; } catch { return 'plays'; } };
const writeSort = value => { try { localStorage.setItem(SORT_KEY, value); } catch { /* A preference only. */ } };

// friends: owned Gotomon in caught order. info(id) → { level, plays, friendship }.
// isPressed(id) marks the chosen ones; onPick(friend) is called on a tap.
// pinned(): いつもの チーム (shown first, with a badge).
export function createGotomonPicker({ doc, friends, info, gameId = null, isPressed = () => false, onPick, cardClass = 'yt-friend-choice', pinned = () => [] }) {
  let sort = readSort(), type = 'all', query = '', shown = PICKER_PAGE;
  if (sort === 'favoured' && !gameId) sort = 'plays';
  const root = element(doc, 'div', 'yt-gpicker');
  const tools = element(doc, 'div', 'yt-gpicker-tools');
  const search = element(doc, 'input', 'yt-gpicker-search');
  search.type = 'search'; search.placeholder = '🔍 なまえで さがす'; search.setAttribute('aria-label', 'なまえで さがす');
  search.addEventListener('input', () => { query = search.value; shown = PICKER_PAGE; render(); });
  const sortSelect = element(doc, 'select', 'yt-gpicker-sort'); sortSelect.setAttribute('aria-label', 'ならべかた');
  for (const item of PICKER_SORTS) {
    if (item.id === 'favoured' && !gameId) continue;
    const option = element(doc, 'option', '', item.name); option.value = item.id; sortSelect.append(option);
  }
  sortSelect.value = sort;
  sortSelect.onchange = () => { sort = sortSelect.value; writeSort(sort); shown = PICKER_PAGE; render(); };
  const chips = element(doc, 'div', 'yt-gpicker-types'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'タイプで しぼる');
  const chipButtons = [{ id: 'all', name: 'ぜんぶ' }, ...pickerTypes(friends, GOTOMON_TYPES)].map(item => {
    const chip = button(doc, item.name, () => { type = item.id; shown = PICKER_PAGE; render(); }, 'yt-gpicker-type');
    chip.dataset.type = item.id; chips.append(chip); return chip;
  });
  tools.append(search, sortSelect, chips);
  const countLine = element(doc, 'p', 'yt-gpicker-count'); countLine.setAttribute('role', 'status');
  const grid = element(doc, 'div', 'yt-picker-grid');
  const more = button(doc, '', () => { shown += PICKER_PAGE; render(); }, 'yt-gpicker-more');
  // A few Gotomon need no tools; many do.
  if (friends.length > 6) root.append(tools);
  root.append(countLine, grid, more);

  function render() {
    const team = pinned() ?? [];
    const list = pickerList(friends, { sort, type, query, gameId, info, pinned: team });
    chipButtons.forEach(chip => chip.setAttribute('aria-pressed', String(chip.dataset.type === type)));
    grid.textContent = '';
    for (const friend of list.slice(0, shown)) {
      const value = info(friend.id) ?? {};
      const card = button(doc, '', () => onPick(friend), cardClass);
      card.dataset.gotomonId = friend.id; card.setAttribute('aria-pressed', String(!!isPressed(friend.id)));
      if (team.includes(friend.id)) card.append(element(doc, 'span', 'yt-gpicker-team', '⭐ チーム'));
      card.append(companionPortrait(doc, friend), element(doc, 'strong', '', friend.name), typeChip(doc, friend.type),
        element(doc, 'small', '', `Lv${value.level ?? 1} · なかよし ${value.friendship ?? 0}`));
      grid.append(card);
    }
    countLine.textContent = list.length ? `${list.length}ひき${list.length > shown ? `（${shown}ひきを 表示）` : ''}`
      : 'あてはまる ゴトモンが いないよ。ことばや タイプを かえてみよう。';
    more.hidden = list.length <= shown;
    more.textContent = `もっと 見る（あと ${list.length - shown}ひき）`;
  }
  render();
  return { root, refresh: render, focus() {
    // The list opens below what is on screen: bring it into view, then put the finger on it.
    root.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    (friends.length > 6 ? search : grid.querySelector('button'))?.focus?.({ preventScroll: true });
  } };
}
