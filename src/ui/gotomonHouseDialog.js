// ゴトモンの おうち: where the Gotomon a child caught live, apart from the dex.
// Rooms the child makes and names, いつもの チーム (shown first wherever a Gotomon is
// chosen), and a card for each Gotomon. Nothing here can remove a Gotomon.
import { element, button, companionPortrait, typeChip } from './adventureUI.js';
import { createGotomonPicker } from './gotomonPicker.js';
import { HOME_ROOM, MAX_ROOMS, MAX_TEAM, ROOM_COLORS, ROOM_NAME_IDEAS, ROOM_NAME_MAX,
  roomOf, roomMembers, addRoom, editRoom, removeRoom, moveTo, toggleTeam } from '../minigames/gotomonHouse.js';
import { stickerSummary } from '../minigames/companionStickers.js';

const colorOf = id => ROOM_COLORS.find(item => item.id === id)?.color ?? '#9fdc8c';

export function createHouseDialog({ doc, service, onSeeds = () => {}, onClose = () => {} }) {
  const owned = service.getOwnedGotomon(), ownedIds = owned.map(item => item.id);
  let house = service.getHouse(), roomId = 'all', openId = null, moving = null, editing = null, removing = false, changed = false, moveTarget = null;
  const dialog = element(doc, 'dialog', 'yt-companion-dialog yt-house');
  dialog.setAttribute('aria-label', 'ゴトモンの おうち');
  const header = element(doc, 'div', 'yt-picker-header');
  header.append(element(doc, 'h2', '', '🏠 ゴトモンの おうち'), button(doc, '閉じる', () => dialog.close()));
  const lead = element(doc, 'p', 'yt-note', `なかまは ${owned.length}ひき。へやに わけたり、いつもの チームを きめたり できるよ。チームの 子は、ゴトモンを えらぶ 画面で いちばん 上に 出るよ。`);
  const status = element(doc, 'p', 'yt-house-status'); status.setAttribute('role', 'status');
  const teamBox = element(doc, 'section', 'yt-house-team');
  const tabs = element(doc, 'div', 'yt-house-rooms'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'へや');
  const roomTools = element(doc, 'div', 'yt-house-room-tools');
  const editor = element(doc, 'section', 'yt-house-editor');
  const card = element(doc, 'section', 'yt-house-card');
  const moveBar = element(doc, 'div', 'yt-house-move');
  const listBox = element(doc, 'div', 'yt-house-list');
  const stats = service.getProgress().companions ?? {};
  const info = id => ({ level: service.getGrowth(id).level, plays: stats[id]?.plays ?? 0, friendship: stats[id]?.friendship ?? 0 });
  const say = text => { status.textContent = text; };
  const apply = (change, done) => {
    const outcome = service.updateHouse(change);
    if (!outcome.ok) { say('いまは かえられなかったよ。もう一度 ためしてね。'); return false; }
    house = outcome.house; changed = true; if (done) say(done); return true;
  };
  let picker = null, pickerRoom = null;

  const paintTeam = () => {
    teamBox.textContent = '';
    teamBox.append(element(doc, 'h3', '', `⭐ いつもの チーム ${house.team.length}/${MAX_TEAM}`));
    const slots = element(doc, 'div', 'yt-house-slots');
    for (let i = 0; i < MAX_TEAM; i++) {
      const id = house.team[i], friend = owned.find(item => item.id === id);
      if (friend) {
        const slot = button(doc, '', () => openCard(id), 'yt-house-slot');
        slot.dataset.gotomonId = id; slot.setAttribute('aria-label', `チームの ${friend.name}`);
        slot.append(companionPortrait(doc, friend), element(doc, 'span', '', friend.name));
        slots.append(slot);
      } else slots.append(element(doc, 'span', 'yt-house-slot yt-house-slot-empty', 'あき'));
    }
    teamBox.append(slots);
    if (!house.team.length) teamBox.append(element(doc, 'p', 'yt-note', 'ゴトモンを おして「チームに いれる」で ふやせるよ。'));
  };
  const paintTabs = () => {
    tabs.textContent = '';
    const all = button(doc, `ぜんぶ（${owned.length}）`, () => { roomId = 'all'; leaveModes(); paint(); }, 'yt-house-room');
    all.setAttribute('role', 'tab'); all.setAttribute('aria-selected', String(roomId === 'all')); all.dataset.room = 'all';
    tabs.append(all);
    for (const room of house.rooms) {
      const tab = button(doc, `${room.name}（${roomMembers(house, ownedIds, room.id).length}）`, () => { roomId = room.id; leaveModes(); paint(); }, 'yt-house-room');
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(roomId === room.id)); tab.dataset.room = room.id;
      tab.style.setProperty('--room', colorOf(room.color));
      tabs.append(tab);
    }
    if (house.rooms.length < MAX_ROOMS) {
      const add = button(doc, '＋ へやを つくる', () => { editing = { mode: 'new', name: '', color: ROOM_COLORS[(house.rooms.length) % ROOM_COLORS.length].id }; removing = false; paint(); editor.querySelector('input')?.focus(); }, 'yt-house-room yt-house-room-add');
      add.dataset.action = 'house-add-room'; tabs.append(add);
    }
  };
  const paintRoomTools = () => {
    roomTools.textContent = '';
    const room = house.rooms.find(item => item.id === roomId);
    const moveButton = button(doc, moving ? 'えらぶのを やめる' : '🔀 えらんで ほかの へやへ', () => { moving = moving ? null : new Set(); openId = null; paint(); }, 'yt-house-tool');
    moveButton.dataset.action = 'house-move';
    if (house.rooms.length > 1 || roomId === 'all') roomTools.append(moveButton);
    if (room) {
      const edit = button(doc, '✏️ なまえ・いろ', () => { editing = { mode: 'edit', name: room.name, color: room.color }; removing = false; paint(); }, 'yt-house-tool');
      edit.dataset.action = 'house-edit-room'; roomTools.append(edit);
      if (room.id !== HOME_ROOM) {
        const remove = button(doc, 'へやを なくす', () => { removing = true; editing = null; paint(); }, 'yt-house-tool');
        remove.dataset.action = 'house-remove-room'; roomTools.append(remove);
      }
    }
    if (removing && room) {
      const count = roomMembers(house, ownedIds, room.id).length;
      const ask = element(doc, 'div', 'yt-house-confirm');
      ask.append(element(doc, 'p', '', `「${room.name}」を なくすと、${count}ひきは「${house.rooms[0].name}」に もどるよ。ゴトモンは いなくならないよ。`),
        button(doc, 'なくす', () => { if (apply(h => removeRoom(h, room.id), `「${room.name}」を なくしたよ。`)) { roomId = HOME_ROOM; removing = false; paint(); } }, 'yt-house-danger'),
        button(doc, 'やめる', () => { removing = false; paint(); }, 'yt-house-tool'));
      roomTools.append(ask);
    }
  };
  const paintEditor = () => {
    editor.textContent = ''; editor.hidden = !editing;
    if (!editing) return;
    editor.append(element(doc, 'h3', '', editing.mode === 'new' ? 'あたらしい へや' : 'へやの なまえ・いろ'));
    const input = element(doc, 'input', 'yt-house-name'); input.type = 'text'; input.maxLength = ROOM_NAME_MAX;
    input.value = editing.name; input.placeholder = `なまえ（${ROOM_NAME_MAX}もじまで）`; input.setAttribute('aria-label', 'へやの なまえ');
    input.addEventListener('input', () => { editing.name = input.value; });
    const ideas = element(doc, 'div', 'yt-house-ideas');
    for (const idea of ROOM_NAME_IDEAS) ideas.append(button(doc, idea, () => { editing.name = idea; input.value = idea; }, 'yt-house-idea'));
    const colors = element(doc, 'div', 'yt-house-colors'); colors.setAttribute('role', 'radiogroup'); colors.setAttribute('aria-label', 'へやの いろ');
    for (const color of ROOM_COLORS) {
      const chip = button(doc, color.name, () => { editing.color = color.id; paintEditor(); }, 'yt-house-color');
      chip.style.setProperty('--room', color.color); chip.setAttribute('role', 'radio'); chip.setAttribute('aria-checked', String(editing.color === color.id));
      colors.append(chip);
    }
    const saveButton = button(doc, editing.mode === 'new' ? 'つくる' : 'かえる', () => {
      if (!input.value.trim()) { say('へやの なまえを いれてね。'); input.focus(); return; }
      if (editing.mode === 'new') {
        let made = null;
        if (apply(h => { const r = addRoom(h, { name: input.value, color: editing.color }); made = r?.room; return r?.house ?? null; }, `「${input.value.trim()}」が できたよ！`)) { roomId = made?.id ?? roomId; editing = null; paint(); }
      } else if (apply(h => editRoom(h, roomId, { name: input.value, color: editing.color }), 'へやを かえたよ。')) { editing = null; paint(); }
    }, 'yt-house-save');
    saveButton.dataset.action = 'house-save-room';
    editor.append(input, ideas, colors, saveButton, button(doc, 'やめる', () => { editing = null; paint(); }, 'yt-house-tool'));
  };
  const paintMoveBar = () => {
    moveBar.textContent = ''; moveBar.hidden = !moving;
    if (!moving) return;
    const select = element(doc, 'select', 'yt-house-target'); select.setAttribute('aria-label', 'うつす へや');
    const targets = house.rooms.filter(room => room.id !== roomId);
    for (const room of targets) { const option = element(doc, 'option', '', room.name); option.value = room.id; select.append(option); }
    // The newest room is the likely one (it was usually just made); a choice is kept while picking.
    if (!targets.some(room => room.id === moveTarget)) moveTarget = targets.at(-1)?.id ?? null;
    select.value = moveTarget ?? '';
    select.onchange = () => { moveTarget = select.value; };
    const go = button(doc, 'うつす', () => {
      if (!moving.size || !select.value) { say('うつす ゴトモンを えらんでね。'); return; }
      const target = house.rooms.find(room => room.id === select.value);
      if (apply(h => moveTo(h, [...moving], select.value), `${moving.size}ひきを「${target?.name}」に うつしたよ。`)) { moving = null; paint(); }
    }, 'yt-house-save');
    go.dataset.action = 'house-move-go';
    moveBar.append(element(doc, 'span', '', `${moving.size}ひき えらんだ →`), select, go);
  };
  const openCard = id => { openId = id; moving = null; paint(); card.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); };
  const paintCard = () => {
    card.textContent = ''; card.hidden = !openId;
    const friend = owned.find(item => item.id === openId);
    if (!friend) return;
    const growth = service.getGrowth(friend.id), value = info(friend.id), selected = service.getSelectedGotomon()?.id;
    const evolve = service.getLook?.(friend.id)?.progress?.evolve;
    const stickers = stickerSummary(service.getStickers(friend.id)).total;
    const top = element(doc, 'div', 'yt-house-card-top');
    const copy = element(doc, 'div', 'yt-house-card-copy');
    const bar = element(doc, 'progress', 'yt-xp'); bar.max = 1; bar.value = growth.fraction; bar.setAttribute('aria-label', 'つぎの レベルまで');
    copy.append(element(doc, 'strong', '', friend.name), typeChip(doc, friend.type), bar,
      element(doc, 'span', '', growth.level >= 10 ? 'Lv10 · そだちきった！' : `Lv${growth.level} · あと ${growth.remaining} で Lv${growth.level + 1}`),
      element(doc, 'span', '', `なかよし ${value.friendship} · いっしょに ${value.plays}回 · シール ${stickers}まい`),
      element(doc, 'span', '', `わざ「${friend.move?.name ?? '—'}」${friend.move?.text ?? ''}`),
      element(doc, 'span', '', !evolve ? '' : evolve.unlocked ? '✨ しんかの すがたを えらべるよ' : `Lv${evolve.need}で しんか（あと ${Math.max(0, evolve.need - evolve.have)}レベル）`));
    top.append(companionPortrait(doc, friend), copy);
    const where = element(doc, 'label', 'yt-house-where', 'すんでいる へや ');
    const select = element(doc, 'select'); select.setAttribute('aria-label', 'すんでいる へや');
    for (const room of house.rooms) { const option = element(doc, 'option', '', room.name); option.value = room.id; select.append(option); }
    select.value = roomOf(house, friend.id);
    select.onchange = () => { const target = house.rooms.find(room => room.id === select.value); if (apply(h => moveTo(h, [friend.id], select.value), `「${target?.name}」に うつしたよ。`)) paint(); };
    where.append(select);
    const actions = element(doc, 'div', 'yt-house-actions');
    const companion = button(doc, friend.id === selected ? 'いまの あいぼう' : 'あいぼうに する', () => {
      if (service.setSelectedGotomon(friend.id)?.ok) { changed = true; say(`${friend.name}が あいぼうに なったよ！ 冒険でも いっしょだよ。`); paint(); }
      else say('いまは かえられなかったよ。');
    }, 'yt-house-save');
    companion.disabled = friend.id === selected; companion.dataset.action = 'house-companion';
    const inTeam = house.team.includes(friend.id);
    const team = button(doc, inTeam ? 'チームから はずす' : '⭐ チームに いれる', () => {
      if (!inTeam && house.team.length >= MAX_TEAM) { say(`チームは ${MAX_TEAM}ひきまで。だれかを はずしてから いれてね。`); return; }
      if (apply(h => toggleTeam(h, friend.id), inTeam ? `${friend.name}を チームから はずしたよ。` : `${friend.name}が チームに 入ったよ！`)) paint();
    }, 'yt-house-tool');
    team.dataset.action = 'house-team';
    const seeds = button(doc, `🌱 たねを あげる（${service.getXpBank?.() ?? 0}）`, () => { dialog.close(); onSeeds(friend.id); }, 'yt-house-tool');
    seeds.dataset.action = 'house-seeds';
    actions.append(companion, team, seeds, button(doc, 'とじる', () => { openId = null; paint(); }, 'yt-house-tool'));
    card.append(top, where, actions);
  };
  const paintList = () => {
    const members = roomId === 'all' ? owned : owned.filter(friend => roomOf(house, friend.id) === roomId);
    if (!picker || pickerRoom !== roomId || picker.size !== members.length) {
      picker = createGotomonPicker({ doc, friends: members, info, pinned: () => house.team,
        isPressed: id => moving ? moving.has(id) : id === openId,
        onPick: friend => {
          if (moving) { moving.has(friend.id) ? moving.delete(friend.id) : moving.add(friend.id); paintMoveBar(); picker.refresh(); }
          else openCard(friend.id);
        } });
      picker.size = members.length; pickerRoom = roomId;
      listBox.textContent = '';
      listBox.append(members.length ? picker.root : element(doc, 'p', 'yt-note', 'この へやには まだ だれも いないよ。ほかの へやから うつしてね。'));
    } else picker.refresh();
  };
  const leaveModes = () => { moving = null; editing = null; removing = false; openId = null; };
  function paint() { paintTeam(); paintTabs(); paintRoomTools(); paintEditor(); paintMoveBar(); paintCard(); paintList(); }
  if (!owned.length) dialog.append(header, element(doc, 'p', '', 'まだ なかまが いないよ。冒険で ゴトモンを つかまえよう。'));
  else { dialog.append(header, lead, status, teamBox, tabs, roomTools, editor, card, moveBar, listBox); paint(); }
  dialog.addEventListener('close', () => { dialog.remove(); onClose(changed); });
  return dialog;
}
