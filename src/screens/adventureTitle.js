import { element, button, companionPortrait, isolateScreen } from '../ui/adventureUI.js';
import { gotomonService } from '../minigames/gotomonService.js';

export function createAdventureTitle({ document: doc = document, playerName, onStart, onHub, onSettings, onSlots, onDex, onResume, resumeLabel, onReset, onRequest = null }) {
  const root = element(doc, 'section', 'yt-world yt-title'); root.id = 'adventureTitle';
  root.setAttribute('aria-label', 'ヨミタビ タイトル');
  const content = element(doc, 'div', 'yt-title-content'); root.append(content);
  content.append(element(doc, 'p', 'yt-eyebrow', 'ことばを読んで、まだ見ぬ なかまに 会いに。'));
  const logo = element(doc, 'img', 'yt-logo'); logo.src = '/assets/images/logo.png'; logo.alt = 'ヨミタビ ゴトモン'; content.append(logo);
  const landscape = element(doc, 'div', 'yt-landscape'); landscape.setAttribute('aria-hidden', 'true');
  const friend = gotomonService.getSelectedGotomon();
  landscape.append(element(doc, 'span', 'yt-mountain'), element(doc, 'span', 'yt-path'), element(doc, 'span', 'yt-flag', '⚑'));
  if (friend) landscape.append(companionPortrait(doc, friend));
  content.append(landscape);
  content.append(element(doc, 'p', 'yt-welcome', playerName ? `${playerName}さん、旅のつづきを。` : '読むたび、世界が広がる。'));
  const actions = element(doc, 'div', 'yt-title-actions');
  const storyPath = element(doc, 'section', 'yt-title-path');
  storyPath.append(element(doc, 'h2', '', 'ヨミタビ本編'), element(doc, 'p', '', '漢字を読みながら旅を進め、ゴトモンを なかまに しよう。'));
  // 「つづきから」は 本当に 前に あそんだ 場所（その地方の ステージ選択）へ 行く。
  // 以前は 大きいボタンが 冒険先の選択（日本／世界）へ行き、前の場所へ もどれるのは 下の 小さな
  // 「まえの場所から」だけだった。ほかの場所へは、すぐ下の「ほかの場所をえらぶ」から。
  const startLabel = onResume ? '本編のつづきから' : (playerName ? '本編へすすむ' : '本編をはじめる');
  const start = button(doc, startLabel, onResume || onStart, 'yt-primary'); start.id = 'titleAdventureButton';
  storyPath.append(start);
  if (onResume) {
    if (resumeLabel) start.append(element(doc, 'small', 'yt-resume-where', `（${resumeLabel}）`));
    const other = button(doc, 'ほかの場所をえらぶ', onStart, 'yt-title-sublink'); other.id = 'titleChooseCourseButton';
    storyPath.append(other);
  }
  const saveGuide = element(doc, 'p', 'yt-title-save-guide');
  saveGuide.id = 'titleSaveGuide';
  saveGuide.setAttribute('role', 'status');
  saveGuide.hidden = true;
  storyPath.append(saveGuide);
  const miniPath = element(doc, 'section', 'yt-title-path');
  miniPath.append(element(doc, 'h2', '', 'ミニゲーム'), element(doc, 'p', '', '算数・英語・文ならべなどを、好きなゲームから練習しよう。'));
  const hub = button(doc, 'ミニゲーム広場へ', onHub, 'yt-secondary'); hub.id = 'titleMiniGameButton';
  miniPath.append(hub);
  actions.append(storyPath, miniPath); content.append(actions);
  content.append(element(doc, 'p', 'yt-note', friend ? `${friend.name}とミニゲームにも挑戦できるよ。` : 'ミニゲームのプレイにはあいぼうが必要です。本編でゴトモンを なかまに しよう。'));
  const links = element(doc, 'nav', 'yt-title-links'); links.setAttribute('aria-label', '補助メニュー');
  links.append(button(doc, 'ゴトモン図鑑', onDex), button(doc, 'せってい', onSettings), button(doc, 'だれが あそぶ？', onSlots));
  // おねがいポスト（先生の 受け取り先が 用意できた時だけ）
  if (onRequest) { const post = button(doc, '📮 おねがいを おくる', onRequest); post.id = 'titleRequestButton'; links.append(post); }
  if (onReset) {
    const details = element(doc, 'details'); details.append(element(doc, 'summary', '', 'データ管理'), button(doc, 'はじめから（全データリセット）', onReset)); links.append(details);
  }
  content.append(links, element(doc, 'small', 'yt-credit', '© 清水 2025'));
  doc.body.append(root); const restore = isolateScreen(doc, root);
  return { root, start, showSaveGuide(message) {
    saveGuide.textContent = message;
    saveGuide.hidden = false;
    saveGuide.scrollIntoView?.({ block: 'nearest' });
  }, dispose() { restore(); root.remove(); } };
}
