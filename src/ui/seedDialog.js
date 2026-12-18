// けいけんちの たね: the shared XP jar. The child gives it to any Gotomon they like.
import { element, button, companionPortrait, typeChip } from './adventureUI.js';
import { createGotomonPicker } from './gotomonPicker.js';

const MAX_XP = 1520;

export function createSeedDialog({ doc, service, selectedId, onEvolution = () => {}, onClose = () => {} }) {
  const owned = service.getOwnedGotomon();
  let targetId = owned.some(item => item.id === selectedId) ? selectedId : owned[0]?.id, changed = false, choosing = false;
  const dialog = element(doc, 'dialog', 'yt-companion-dialog yt-seed-dialog');
  dialog.setAttribute('aria-label', 'けいけんちの たね');
  const header = element(doc, 'div', 'yt-picker-header');
  header.append(element(doc, 'h2', '', '🌱 けいけんちの たね'), button(doc, '閉じる', () => dialog.close()));
  const jar = element(doc, 'p', 'yt-seed-jar');
  const lead = element(doc, 'p', 'yt-note', 'ミニゲームや 冒険で 漢字を 読むと たまるよ。すきな ゴトモンに あげて そだてよう。へったり きえたり しないよ。');
  const target = element(doc, 'section', 'yt-seed-target');
  const amounts = element(doc, 'div', 'yt-seed-amounts'); amounts.setAttribute('role', 'group'); amounts.setAttribute('aria-label', 'あげる 数');
  const result = element(doc, 'div', 'yt-seed-result'); result.setAttribute('role', 'status');
  const other = button(doc, 'ほかの ゴトモンに あげる', () => { choosing = !choosing; paint(); if (choosing) picker.focus(); }, 'yt-seed-other');
  other.dataset.action = 'seed-choose';
  const stats = service.getProgress().companions ?? {};
  const info = id => ({ level: service.getGrowth(id).level, plays: stats[id]?.plays ?? 0, friendship: stats[id]?.friendship ?? 0 });
  const picker = createGotomonPicker({ doc, friends: owned, info, isPressed: id => id === targetId, pinned: () => service.getHouse?.().team ?? [],
    onPick: friend => {
      targetId = friend.id; choosing = false; result.textContent = ''; paint();
      target.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      amounts.querySelector('button:not(:disabled)')?.focus?.({ preventScroll: true });
    } });
  const pickerBox = element(doc, 'div', 'yt-seed-picker'); pickerBox.append(picker.root);

  const give = amount => {
    const outcome = service.giveBankXp(targetId, amount);
    result.textContent = '';
    if (!outcome.ok) { result.append(element(doc, 'p', '', 'いまは あげられなかったよ。もう一度 ためしてね。')); paint(); return; }
    changed = true;
    const reward = outcome.reward, friend = owned.find(item => item.id === targetId);
    result.append(element(doc, 'strong', '', `${friend?.name ?? 'ゴトモン'}に ${reward.given} あげたよ！`));
    if (reward.levelUp) result.append(element(doc, 'p', '', `Lv${reward.after.level}に なった！${reward.newMove ? ' つよい わざを おぼえたよ！' : ''}`));
    if (reward.newLooks?.includes('evolve')) {
      const go = button(doc, '✨ しんかの へやへ', () => { dialog.close(); onEvolution(targetId); }, 'yt-primary');
      go.dataset.action = 'seed-evolution';
      result.append(element(doc, 'p', '', 'しんかの すがたが えらべるように なったよ！'), go);
    }
    paint();
  };

  function paint() {
    const bank = service.getXpBank();
    jar.textContent = '';
    jar.append(element(doc, 'span', 'yt-seed-count', `${bank}`), element(doc, 'span', '', ' こ たまっているよ'));
    target.textContent = ''; amounts.textContent = '';
    const friend = owned.find(item => item.id === targetId);
    if (!friend) { target.append(element(doc, 'p', '', 'まだ ゴトモンが いないよ。冒険で なかまに しよう。')); return; }
    const growth = service.getGrowth(friend.id);
    const copy = element(doc, 'div', 'yt-seed-copy');
    const bar = element(doc, 'progress', 'yt-xp'); bar.max = 1; bar.value = growth.fraction; bar.setAttribute('aria-label', 'つぎの レベルまで');
    copy.append(element(doc, 'small', '', 'あげる ゴトモン'), element(doc, 'strong', '', `${friend.name} Lv${growth.level}`), typeChip(doc, friend.type), bar,
      element(doc, 'small', '', growth.level >= 10 ? 'Lv10！ もう そだちきったよ' : `あと ${growth.remaining} で Lv${growth.level + 1}`));
    target.append(companionPortrait(doc, friend), copy);
    const room = Math.max(0, MAX_XP - growth.xp), most = Math.min(bank, room);
    const options = [[10, '10 あげる'], [50, '50 あげる'],
      [growth.level < 10 ? growth.remaining : 0, growth.level < 10 ? `つぎの レベルまで（${growth.remaining}）` : 'つぎの レベルまで'],
      [most, `ぜんぶ（${most}）`]];
    for (const [amount, label] of options) {
      const choice = button(doc, label, () => give(amount), 'yt-seed-give');
      choice.dataset.amount = String(amount);
      choice.disabled = !amount || amount > bank || amount > room;
      amounts.append(choice);
    }
    if (!bank) amounts.append(element(doc, 'p', 'yt-note', 'まだ たねが ないよ。あそぶと たまるよ。'));
    other.textContent = choosing ? 'えらぶのを やめる' : 'ほかの ゴトモンに あげる';
    other.hidden = owned.length < 2;
    pickerBox.hidden = !choosing;
    picker.refresh();
  }
  dialog.append(header, jar, lead, target, amounts, result, other, pickerBox);
  dialog.addEventListener('close', () => { dialog.remove(); onClose(changed); });
  paint();
  return dialog;
}
