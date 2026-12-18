import { publish } from '../core/eventBus.js';
import { miniGameRegistry } from '../minigames/registry.js';
import { gameExperiences } from '../minigames/gameExperiences.js';
import { supportsShortCourse, courseCountLabel, SHORT_COURSE_COUNTS } from '../minigames/courseLength.js';
import { gotomonService } from '../minigames/gotomonService.js';
import { element, button, companionPortrait, isolateScreen, typeChip } from '../ui/adventureUI.js';
import { PLAYTEST_ENABLED, trackPlaytest } from '../playtest/developmentLogger.js';
import { englishLearningService } from '../minigames/englishChoice/englishLearningService.js';
import { timedLearningService } from '../minigames/timedChoice/timedLearningService.js';
import { sentenceLearningService } from '../minigames/sentenceOrder/sentenceLearningService.js';
import { hubRecommendations } from '../minigames/hubRecommendations.js';
import { createCompanionMemoryDialog } from '../ui/companionMemoryDialog.js';
import { createLearningNotebookDialog } from '../ui/learningNotebookDialog.js';
import { companionCourse } from '../minigames/companionCourses.js';
import { HUB_SUBJECTS, NEWEST, hubSections, choiceSubjects, modeForSubject, subjectOf } from '../minigames/hubCatalog.js';
import { createPhotoAlbumDialog } from '../ui/photoAlbumDialog.js';
import { createStickerBookDialog } from '../ui/stickerBookDialog.js';
import { createAllStickersDialog } from '../ui/allStickersDialog.js';
import { createBreedingDialog } from '../ui/breedingDialog.js';
import { createEvolutionDialog } from '../ui/evolutionDialog.js';
import { stickerSummary } from '../minigames/companionStickers.js';
import { GAME_TYPES, typeInfo } from '../minigames/gotomonTypes.js';
import { miniGameGotomonFor } from '../minigames/miniGameGotomonCatalog.js';
import { supportEffectOf, MAX_SUPPORTERS } from '../minigames/gotomonMoves.js';
import { stageData, getMonsterById } from '../loaders/dataLoader.js';
import { NEW_GAME_CONTENT } from '../minigames/balancedEight/content.js';
import { CLOCK_LEVELS } from '../minigames/gotomonClock/clockContent.js';
import { createGotomonPicker } from '../ui/gotomonPicker.js';
import { createSeedDialog } from '../ui/seedDialog.js';
import { createHouseDialog } from '../ui/gotomonHouseDialog.js';
import { openRequestDialog } from '../ui/requestDialog.js';
import { requestBox } from '../services/requestBox.js';

// Photo rally spots: elementary stages the child has reached in the adventure.
const rallyStages = () => {
  const visited = new Set(gotomonService.getVisitedStageIds());
  return stageData.filter(stage => stage.grade <= 6 && visited.has(stage.stageId) && stage.enemyIdList?.length);
};
const monsterInfo = id => ({ ...gotomonService.getGotomonById(id), desc: getMonsterById(id)?.desc || '', trivia: getMonsterById(id)?.trivia || '' });

const PACE_KEY = 'yomitabi.minigamePace';
const readPace = () => { try { return localStorage.getItem(PACE_KEY) === 'normal' ? 'normal' : 'slow'; } catch { return 'slow'; } };
const writePace = value => { try { localStorage.setItem(PACE_KEY, value); } catch { /* A preference only. */ } };
const LENGTH_KEY = 'yomitabi.minigameLength';
const readLength = () => { try { return localStorage.getItem(LENGTH_KEY) === 'short' ? 'short' : 'full'; } catch { return 'full'; } };
const writeLength = value => { try { localStorage.setItem(LENGTH_KEY, value); } catch { /* A preference only. */ } };
// The subject tab last chosen in the square.
const SUBJECT_KEY = 'yomitabi.hubSubject';
const readSubject = () => { try { const v = localStorage.getItem(SUBJECT_KEY); return HUB_SUBJECTS.some(item => item.id === v) ? v : 'all'; } catch { return 'all'; } };
const writeSubject = value => { try { localStorage.setItem(SUBJECT_KEY, value); } catch { /* A preference only. */ } };

const hub = {
  enter(props = {}) {
    this.exit();
    publish('playBGM', 'miniGameHub');
    const doc = document, root = element(doc, 'section', 'yt-world yt-hub'); root.id = 'miniGameHub';
    root.setAttribute('aria-label', 'ミニゲーム広場');
    const wrap = element(doc, 'div', 'yt-hub-content'), header = element(doc, 'header', 'yt-hub-header');
    const heading = element(doc, 'div', 'yt-hub-heading');
    heading.append(element(doc, 'small', '', 'ヨミタビ / 旅のよりみち'), element(doc, 'h1', '', 'ミニゲーム広場'));
    const tools = element(doc, 'div', 'yt-hub-tools');
    const settings = button(doc, 'ミニゲームの設定', () => this.showSettings());
    settings.dataset.action = 'game-settings'; tools.append(settings);
    const selected = gotomonService.getSelectedGotomon();
    if (selected) {
      const memories = button(doc, '思い出', () => this.showMemories(), 'yt-memory-open');
      memories.dataset.action = 'memories'; tools.append(memories);
    }
    const notebook = button(doc, '学習ノート', () => this.showLearningNotebook());
    notebook.dataset.action = 'learning-notebook';
    const allBooks = button(doc, 'みんなのシール帳', () => this.showAllStickers()); allBooks.dataset.action = 'all-stickers';
    if (selected) tools.append(allBooks);
    // はいごう: two Lv5 Gotomon meet a legend.
    const breeding = button(doc, 'はいごう', () => this.showBreeding()); breeding.dataset.action = 'breeding';
    if (selected) tools.append(breeding);
    // ゴトモンの おうち: rooms and いつもの チーム, apart from the dex.
    const house = button(doc, '🏠 おうち', () => this.showHouse(), 'yt-house-open'); house.dataset.action = 'house';
    if (selected) tools.append(house);
    // おねがいポスト: a wish to the teacher (shown once the teacher's mailbox is set up).
    if (requestBox.ready()) {
      const post = button(doc, '📮 おねがい', () => openRequestDialog({ doc, screen: 'ミニゲーム広場',
        games: Object.values(miniGameRegistry).map(({ id, title }) => ({ id, title })) }), 'yt-request-open');
      post.dataset.action = 'request'; tools.append(post);
    }
    const albumButton = button(doc, 'アルバム', () => this.showAlbum());
    albumButton.dataset.action = 'photo-album';
    tools.append(albumButton, notebook, button(doc, 'タイトルへ', () => publish('changeScreen', 'title')));
    header.append(heading, tools); wrap.append(header);
    // The companion is one slim bar: every game is played with it, so cards don't repeat it.
    const banner = element(doc, 'div', 'yt-friend-banner');
    if (selected) {
      const growth = gotomonService.getGrowth(selected.id), details = element(doc, 'div', 'yt-friend-growth');
      const nameLine = element(doc, 'strong', '', `${selected.name} Lv${growth.level} `); nameLine.append(typeChip(doc, selected.type));
      details.append(nameLine);
      const track = element(doc, 'progress', 'yt-xp'); track.max = 1; track.value = growth.fraction; track.setAttribute('aria-label', '次のレベルまでの経験値');
      details.append(track, element(doc, 'small', '', growth.remaining ? `あと${growth.remaining} XPでLv${growth.level + 1}` : 'MASTER · 育ちきった旅のあいぼう'));
      // The companion's sticker book: one sticker per game played to the end together.
      const sum = stickerSummary(gotomonService.getStickers(selected.id));
      const book = button(doc, `シール帳 ${sum.total}まい`, () => this.showStickerBook(), 'yt-sticker-open');
      book.dataset.action = 'sticker-book';
      // しんか: how far the companion is from its evolved picture (or that it has evolved).
      const evolve = gotomonService.getLook(selected.id).progress.evolve;
      const cheer = !evolve ? 'いっしょに あそぼう！' : evolve.unlocked ? 'しんかのへやで すがたを えらべるよ！' : `あと Lv${evolve.need - evolve.have}で しんか！`;
      const evolution = button(doc, evolve?.unlocked ? '✨ しんかのへやへ' : 'しんかのへや', () => this.showEvolution(), 'yt-evolution-open');
      evolution.dataset.action = 'evolution';
      // けいけんちの たね: the shared XP jar, given to any Gotomon.
      const seeds = button(doc, `🌱 たね ${gotomonService.getXpBank()}`, () => this.showSeeds(), 'yt-seed-open');
      seeds.dataset.action = 'seeds';
      banner.append(companionPortrait(doc, selected), details, book, evolution, seeds, element(doc, 'p', 'yt-friend-cheer', cheer));
    }
    else banner.append(element(doc, 'p', '', 'あいぼうは、冒険のステージをクリアして捕まえよう。'), button(doc, '冒険へ', () => publish('changeScreen', 'title'), 'yt-primary'));
    wrap.append(banner);
    // がんばりの称号: the newest title of each track, and the nearest next one.
    if (selected) {
      const tracks = gotomonService.getTitles(), row = element(doc, 'p', 'yt-title-row');
      const earned = tracks.filter(track => track.current);
      row.append(element(doc, 'span', 'yt-title-label', '称号'));
      for (const track of earned) row.append(element(doc, 'span', 'yt-title-chip', track.current.name));
      const next = tracks.filter(track => track.next).sort((a, b) => a.next.left - b.next.left)[0];
      if (next) row.append(element(doc, 'small', '', `${earned.length ? 'つぎは' : 'さいしょの 称号まで'} ${next.what} あと${next.next.left}${next.unit}で「${next.next.name}」`));
      wrap.append(row);
    }
    const reviewCount = englishLearningService.getReviewIds().length, progress = gotomonService.getProgress();
    const suggestions = hubRecommendations({ gameIds: Object.keys(miniGameRegistry), progress, reviewCount,
      sentenceReviewCount: sentenceLearningService.getReviewIds().length, timedReviewCount: timedLearningService.getReviewIds().length,
      preferredSubject: readSubject() });
    let refreshQuick = null;
    if (selected) {
      const quick = element(doc, 'section', 'yt-start-here');
      refreshQuick = () => {
        const subject = readSubject(), recentId = progress.hubActivity?.lastGameId;
        const firstBySubject = { science: 'wonderLab', language: 'mapTown', english: 'abcPost', math: 'shapeMosaic' };
        const fitsSubject = subject === 'all' || subjectOf(recentId) === subject || choiceSubjects(recentId).includes(subject);
        const quickId = fitsSubject && (supportsShortCourse(recentId) || NEW_GAME_CONTENT[recentId])
          ? recentId : firstBySubject[subject] || 'gotomonSeek';
        const quickGame = miniGameRegistry[quickId];
        quick.replaceChildren(element(doc, 'h2', '', 'すぐ あそぶ'),
          element(doc, 'p', '', `${quickGame.title}を ちょこっと あそぼう。あいぼうと はやさは いつもの 設定を つかうよ。`),
          button(doc, `${quickGame.title}を はじめる`, () => this.selectGame(quickGame,
            { quickStart: true, ...(supportsShortCourse(quickId) ? { courseLength: 'short' } : {}), subject }), 'yt-primary'));
      };
      refreshQuick();
      wrap.append(quick);
    }
    // Today's picks come first (they used to sit under all forty cards, out of sight).
    if (selected && suggestions.length) {
      const recommendation = element(doc, 'section', 'yt-recommendations');
      recommendation.setAttribute('aria-label', '今日のおすすめ');
      recommendation.append(element(doc, 'h2', '', '今日のおすすめ'));
      const list = element(doc, 'div', 'yt-recommendation-list');
      for (const suggestion of suggestions) {
        const definition = miniGameRegistry[suggestion.gameId];
        const card = button(doc, '', () => this.selectGame(definition, { review: !!suggestion.review }), 'yt-recommendation');
        card.dataset.recommendation = suggestion.kind;
        card.style.setProperty('--accent', gameExperiences[definition.id].color);
        card.setAttribute('aria-label', `${suggestion.action}：${definition.title}`);
        card.append(element(doc, 'small', '', suggestion.label), element(doc, 'strong', '', definition.title),
          element(doc, 'span', '', suggestion.reason), element(doc, 'span', 'yt-recommendation-action', suggestion.action));
        list.append(card);
      }
      recommendation.append(list);
      wrap.append(recommendation);
    }
    // The games, by what the child wants to practice: a tab per subject (kept for next time),
    // and on ぜんぶ a section per subject, then the games where the subject is chosen.
    const games = new Map(Object.values(miniGameRegistry).map(definition => [definition.id, definition]));
    let subject = readSubject();
    const stickers = selected ? gotomonService.getStickers(selected.id) : {};
    const makeCard = definition => {
      const info = gameExperiences[definition.id], card = button(doc, '', () => this.selectGame(definition, { subject }), 'yt-game-card');
      card.dataset.gameId = definition.id; card.dataset.arcade = String(!!info.arcade); card.style.setProperty('--accent', info.color);
      const stats = progress.games?.[definition.id];
      const art = element(doc, 'span', 'yt-card-art'); art.dataset.scene = info.scene;
      art.append(element(doc, 'span', 'yt-card-icon', info.icon));
      // NEW only on the newest games, until they are played.
      if (NEWEST.includes(definition.id) && !stats) art.append(element(doc, 'span', 'yt-card-badge', 'NEW'));
      if (stats?.bestRank) { const medal = element(doc, 'span', 'yt-card-medal', stats.bestRank); medal.dataset.rank = stats.bestRank; art.append(medal); }
      // This companion's sticker for the game (silver / gold, a rainbow rim after the review).
      const sticker = stickers[definition.id];
      if (sticker) {
        const seal = element(doc, 'span', 'yt-card-sticker'); seal.dataset.tier = sticker.tier; seal.dataset.review = String(!!sticker.review);
        seal.setAttribute('aria-label', `${selected.name}の${sticker.tier === 'gold' ? '金' : '銀'}シール`); art.append(seal);
      }
      const body = element(doc, 'span', 'yt-card-body');
      body.append(element(doc, 'strong', 'yt-card-title', definition.title), element(doc, 'span', 'yt-card-description', info.description));
      const tags = element(doc, 'span', 'yt-card-meta');
      for (const tag of [supportsShortCourse(definition.id) && readLength() === 'short' ? courseCountLabel(definition.id, true) : info.time, info.difficulty]) tags.append(element(doc, 'span', '', tag));
      // The game's とくいタイプ; marked when the companion has it (its skill gauge fills sooner).
      if (GAME_TYPES[definition.id]) { const fav = typeChip(doc, GAME_TYPES[definition.id], 'とくい '); fav.dataset.match = String(selected?.type === GAME_TYPES[definition.id]); tags.append(fav); }
      if (subject === 'all' && choiceSubjects(definition.id).length) tags.append(element(doc, 'span', 'yt-card-choice', choiceSubjects(definition.id).length === 3 ? '3教科' : '2教科'));
      body.append(tags);
      const featuredCourse = companionCourse(selected, definition.id);
      if (featuredCourse) body.append(element(doc, 'span', 'yt-card-course', `★ 得意コース：${featuredCourse.name}`));
      body.append(element(doc, 'small', 'yt-card-record', stats ? (stats.bestScore > 0 || !supportsShortCourse(definition.id) ? `BEST ${stats.bestScore} pt · ${stats.plays}回` : `${stats.plays}回 あそんだよ · いつものコースで記録をつくろう`) : 'はじめての記録をつくろう'));
      card.append(art, body);
      return card;
    };
    const tabs = element(doc, 'div', 'yt-subject-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'あそぶ 教科');
    const shelf = element(doc, 'div', 'yt-game-shelf');
    const tabButtons = HUB_SUBJECTS.map(item => {
      const tab = button(doc, item.label, () => { subject = item.id; writeSubject(subject); render(); refreshQuick?.(); }, 'yt-subject-tab');
      tab.dataset.subject = item.id; tabs.append(tab); return tab;
    });
    const render = () => {
      while (shelf.firstChild) shelf.firstChild.remove();
      for (const section of hubSections(subject)) {
        const block = element(doc, 'section', 'yt-game-section'); block.dataset.section = section.id;
        block.append(element(doc, 'h2', 'yt-section-title', `${section.title}（${section.games.length}）`));
        const grid = element(doc, 'div', 'yt-game-grid');
        for (const id of section.games) { const definition = games.get(id); if (definition) grid.append(makeCard(definition)); }
        block.append(grid); shelf.append(block);
      }
      tabButtons.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.subject === subject)));
    };
    render();
    wrap.append(tabs, shelf);
    wrap.append(element(doc, 'p', 'yt-note', '遊ぶとあいぼうが成長し、技が少し強くなる。新しい なかまは、本編の新しい土地で。'));
    root.append(wrap); doc.body.append(root); this.root = root; this.restore = isolateScreen(doc, root);
    tabs.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    if (PLAYTEST_ENABLED) trackPlaytest('hubShown', {});
    if (props?.notebookContext) this.showLearningNotebook(props.notebookContext);
    if (props?.evolutionId) this.showEvolution(props.evolutionId);
  },
  showSettings() {
    this.dialog?.close(); this.dialog?.remove();
    const doc = document, dialog = element(doc, 'dialog', 'yt-companion-dialog');
    dialog.setAttribute('aria-label', 'ミニゲームの設定');
    const header = element(doc, 'div', 'yt-picker-header');
    header.append(element(doc, 'h2', '', 'ミニゲームの設定'), button(doc, '閉じる', () => dialog.close()));
    dialog.append(header, element(doc, 'p', 'yt-note', 'ここでえらぶ長さと はやさは、次にあそぶときから使うよ。ゲームを始める前に、今回だけ変えることもできるよ。'));
    const addChoices = (title, values, selected, save) => {
      const group = element(doc, 'div', 'yt-pace'); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', title);
      group.append(element(doc, 'span', 'yt-pace-label', title));
      const choices = values.map(([value, label, hint]) => {
        const choice = button(doc, '', () => {
          selected = value; save(value);
          choices.forEach(item => item.setAttribute('aria-checked', String(item.dataset.value === selected)));
        }, 'yt-pace-choice');
        choice.setAttribute('role', 'radio'); choice.dataset.value = value; choice.setAttribute('aria-checked', String(value === selected));
        choice.append(element(doc, 'strong', '', label), element(doc, 'small', '', hint)); group.append(choice); return choice;
      });
      dialog.append(group);
    };
    addChoices('あそぶ長さ', [['full', 'いつも', 'これまでの長さ'], ['short', 'ちょこっと', '短い区切りまであそぶ']], readLength(), value => {
      writeLength(value);
      for (const card of this.root?.querySelectorAll('.yt-game-card') ?? []) {
        if (!supportsShortCourse(card.dataset.gameId)) continue;
        const time = card.querySelector('.yt-card-meta > span');
        if (time) time.textContent = value === 'short' ? courseCountLabel(card.dataset.gameId, true) : gameExperiences[card.dataset.gameId].time;
      }
    });
    dialog.append(element(doc, 'p', 'yt-note', `ちょこっとコースは現在${Object.keys(SHORT_COURSE_COUNTS).length}種類。ほかのゲームは、それぞれの区切りまで あそべるよ。短いコースでも あいぼうは そだつよ。`));
    addChoices('はやさ', [['slow', 'ゆっくり', '動くゲームの初期設定'], ['normal', 'ふつう', 'いつものはやさ']], readPace(), writePace);
    dialog.addEventListener('close', () => this.root?.querySelector('[data-action=game-settings]')?.focus());
    this.root.append(dialog); this.dialog = dialog; dialog.showModal();
  },
  showLearningNotebook(initialContext) {
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createLearningNotebookDialog({ doc: document, initialContext,
      services: { englishChoice: englishLearningService, timedChoice: timedLearningService, sentenceOrder: sentenceLearningService },
      canReview: !!gotomonService.getSelectedGotomon(),
      onReview: (gameId, practiceContentIds, notebookContext) => { dialog.remove(); this.selectGame(miniGameRegistry[gameId], { review: true, practiceContentIds, notebookContext }); },
      onClose: () => this.root?.querySelector('[data-action=learning-notebook]')?.focus() });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showMemories() {
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createCompanionMemoryDialog({ doc: document, service: gotomonService, definitions: miniGameRegistry,
      onClose: () => this.root?.querySelector('[data-action=memories]')?.focus() });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showBreeding() {
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createBreedingDialog({ doc: document, service: gotomonService,
      onSelect: gotomon => { if (gotomonService.setSelectedGotomon(gotomon.id)?.ok) { this.dialog?.close(); publish('changeScreen', 'miniGameHub'); } },
      onClose: () => this.root?.querySelector('[data-action=breeding]')?.focus() });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showEvolution(gotomonId = gotomonService.getSelectedGotomon()?.id) {
    this.dialog?.close(); this.dialog?.remove();
    let leaveToPlay = false;
    const dialog = createEvolutionDialog({ doc: document, service: gotomonService, selectedId: gotomonId,
      onPlay: () => {
        leaveToPlay = true;
        dialog.close();
        const pick = this.root?.querySelector('.yt-start-here button, .yt-recommendation');
        if (pick) { pick.scrollIntoView({ block: 'center', behavior: 'smooth' }); pick.focus({ preventScroll: true }); }
        else this.root?.querySelector('.yt-game-card')?.focus();
      },
      onChanged: () => {
        const selected = gotomonService.getSelectedGotomon(), old = this.root?.querySelector('.yt-friend-banner > .gt-portrait');
        if (selected && old) old.replaceWith(companionPortrait(document, selected));
      },
      onClose: () => { if (!leaveToPlay) this.root?.querySelector('[data-action=evolution]')?.focus(); } });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showHouse() {
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createHouseDialog({ doc: document, service: gotomonService,
      onSeeds: id => this.showSeeds(id),
      onClose: changed => {
        if (this.dialog === dialog) this.dialog = null;
        if (changed && !this.dialog) publish('changeScreen', 'miniGameHub');
        else if (!this.dialog) this.root?.querySelector('[data-action=house]')?.focus();
      } });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showSeeds(targetId = gotomonService.getSelectedGotomon()?.id) {
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createSeedDialog({ doc: document, service: gotomonService, selectedId: targetId,
      onEvolution: id => this.showEvolution(id),
      onClose: changed => {
        if (this.dialog === dialog) this.dialog = null;
        // The banner shows the new level and the jar at once.
        if (changed && !this.dialog) publish('changeScreen', 'miniGameHub');
        else this.root?.querySelector('[data-action=seeds]')?.focus();
      } });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showAllStickers() {
    const selected = gotomonService.getSelectedGotomon();
    if (!selected) return;
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createAllStickersDialog({ doc: document, service: gotomonService, selectedId: selected.id,
      onOpenBook: gotomon => { this.dialog?.close(); this.showStickerBook(gotomon); },
      onSelect: gotomon => {
        // The new companion leads the square at once (its bar, its stickers on the cards).
        if (gotomonService.setSelectedGotomon(gotomon.id)?.ok) { this.dialog?.close(); publish('changeScreen', 'miniGameHub'); }
      },
      onClose: () => this.root?.querySelector('[data-action=all-stickers]')?.focus() });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showStickerBook(gotomon = null) {
    const selected = gotomon ?? gotomonService.getSelectedGotomon();
    if (!selected) return;
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createStickerBookDialog({ doc: document, service: gotomonService, gotomon: selected, sections: hubSections('all'),
      games: miniGameRegistry, experiences: gameExperiences, onClose: () => this.root?.querySelector('[data-action=sticker-book]')?.focus(),
      onEvolution: () => this.showEvolution(selected.id),
      // A new outfit shows at once on the companion bar too.
      onOutfit: () => { const old = this.root?.querySelector('.yt-friend-banner > .gt-portrait'); old?.replaceWith(companionPortrait(document, gotomonService.getSelectedGotomon())); } });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  showAlbum() {
    this.dialog?.close(); this.dialog?.remove();
    const dialog = createPhotoAlbumDialog({ doc: document, service: gotomonService, stages: rallyStages(), monsterInfo,
      onClose: () => this.root?.querySelector('[data-action=photo-album]')?.focus() });
    this.dialog = dialog; this.root.append(dialog); dialog.showModal();
  },
  selectGame(definition, playOptions = {}) {
    if (PLAYTEST_ENABLED) trackPlaytest('gameChosen', {gameId:definition.id});
    this.dialog?.remove();
    const doc = document, dialog = element(doc, 'dialog', 'yt-companion-dialog');
    dialog.setAttribute('aria-label', 'あいぼうゴトモンを選ぶ');
    const header = element(doc, 'div', 'yt-picker-header');
    header.append(element(doc, 'h2', '', definition.title), button(doc, '閉じる', () => dialog.close()));
    dialog.append(header, element(doc, 'p', '', '今回いっしょに遊ぶあいぼうを選ぼう。'));
    const squareFriend = miniGameGotomonFor(definition.id);
    if (squareFriend) {
      const preview = element(doc, 'div', 'yt-square-gotomon-preview');
      const portrait = element(doc, 'img', 'yt-square-gotomon-image');
      portrait.src = squareFriend.imageUrl; portrait.alt = squareFriend.name;
      portrait.width = 76; portrait.height = 76; portrait.decoding = 'async';
      const copy = element(doc, 'div', 'yt-square-gotomon-copy');
      const name = element(doc, 'strong', '', `このゲームのゴトモン：${squareFriend.name}`);
      copy.append(name, typeChip(doc, squareFriend.type), element(doc, 'p', '', squareFriend.description));
      if (!playOptions.review) copy.append(element(doc, 'small', 'yt-square-gotomon-goal',
        gotomonService.getOwnedGotomon().some(friend => friend.id === squareFriend.id) ? 'もう なかまになったよ！' : 'クリアすると なかまになるよ！'));
      preview.append(portrait, copy); dialog.append(preview);
    }
    const guide = element(doc, 'section', 'yt-game-guide');
    guide.append(element(doc, 'h3', '', 'あそびかた'));
    const steps = element(doc, 'ol');
    for (const step of gameExperiences[definition.id].howTo) steps.append(element(doc, 'li', '', step));
    guide.append(steps);
    // Arcade games explain themselves on an intro card right before play.
    if (!gameExperiences[definition.id].arcade) dialog.append(guide);
    if (!playOptions.review && ['englishChoice', 'timedChoice', 'sentenceOrder'].includes(definition.id)) {
      dialog.append(element(doc, 'p', 'yt-note', '記録に合わせて、まちがえた問題・まだ解いていない問題・前に正解した問題を組み合わせます。'));
    }
    let sentenceLevel = 'standard';
    if (playOptions.practiceContentIds) dialog.append(element(doc, 'p', 'yt-note', '学習ノートで選んだ問題を練習します。得点やあいぼうの成長は増えません。'));
    else if (definition.id === 'sentenceOrder' && playOptions.review) dialog.append(element(doc, 'p', 'yt-note', '3ピース・4ピースでまちがえた文を、最大10文ずつ復習します。'));
    if (definition.id === 'sentenceOrder' && !playOptions.review) {
      const label = element(doc, 'label', 'yt-memory-picker', '文ならべのコース');
      const select = element(doc, 'select'); select.setAttribute('aria-label', '文ならべのコース');
      for (const [value, text] of [['standard', 'いつもの3ピース（120文）'], ['challenge', '4ピースに挑戦（10文）']]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      select.onchange = () => { sentenceLevel = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', 'どちらも10問。挑戦コースは10文を順番を変えて出題します。得点・ランク・あいぼうの記録は共通です。'));
    }
    let mathLevel = 'addsub';
    if (['gotomonToss', 'gotomonBubble', 'gotomonPuyo', 'gotomonBreakout', 'gotomonMeteor', 'gotomonColoring', 'gotomonMerge'].includes(definition.id)) {
      const label = element(doc, 'label', 'yt-memory-picker', 'けいさんのもんだい');
      const select = element(doc, 'select'); select.setAttribute('aria-label', 'けいさんのもんだい');
      for (const [value, text] of [['addsub', 'たし算・ひき算（20まで）'], ['times', 'かけ算（九九 2〜9の段）']]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      select.onchange = () => { mathLevel = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', definition.id === 'gotomonBubble' ? 'どちらも15発。泡にとじこめられているのは、きみがつかまえたゴトモンたちです。' : definition.id === 'gotomonPuyo' ? 'どちらも16組。たまごからうまれるのは、きみが旅で出会ったゴトモンたちです。' : definition.id === 'gotomonBreakout' ? 'いつものコースは12問。ブロックから出てくるのは、きみが旅で出会ったゴトモンたちです。' : definition.id === 'gotomonMeteor' ? 'どちらも12こ。基地を守るのは、きみがつかまえたゴトモンたちです。' : definition.id === 'gotomonColoring' ? 'ぬりえになるのは、きみがつかまえたゴトモン（まだいなければ旅で出会ったゴトモン）です。' : definition.id === 'gotomonMerge' ? 'どちらも16問。タイルの数が大きくなると、旅で出会ったゴトモンにかわります。' : 'いつものコースは12球。かごを持つのは、きみがつかまえたゴトモンたちです。'));
    }
    let clockLevelId = 'hour';
    if (definition.id === 'gotomonClock') {
      const label = element(doc, 'label', 'yt-memory-picker', 'とけいの むずかしさ');
      const select = element(doc, 'select'); select.setAttribute('aria-label', 'とけいの むずかしさ');
      for (const level of CLOCK_LEVELS) {
        const option = element(doc, 'option', '', `${level.name}（れい：${level.example}）`); option.value = level.id; select.append(option);
      }
      select.onchange = () => { clockLevelId = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', 'どれも6つ。じかんせいげんは ありません。とけいを もってくるのは、きみが旅で出会ったゴトモンたちです。'));
    }
    let courseLength = playOptions.courseLength || readLength();
    if (supportsShortCourse(definition.id) && !playOptions.review) {
      const label = element(doc, 'label', 'yt-memory-picker', '今回あそぶ長さ');
      const select = element(doc, 'select'); select.setAttribute('aria-label', 'あそぶ長さ');
      for (const [value, text] of [['full', `いつも（${courseCountLabel(definition.id)}）`],
        ['short', `ちょこっと（${courseCountLabel(definition.id, true)}）`]]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      select.value = courseLength;
      select.onchange = () => { courseLength = select.value; };
      label.append(select); dialog.append(label, element(doc, 'p', 'yt-note', 'ちょこっとコースでも あいぼうは そだつよ。最高点とシールは いつものコースで 記録するよ。'));
    }
    let mode = definition.id === 'gotomonParts' ? 'easy' : ['gotomonSlash', 'gotomonDrum', 'gotomonRace', 'gotomonLink', 'gotomonSeek', 'gotomonMaze', 'gotomonJump', 'gotomonTag', 'gotomonGolf', 'gotomonHop', 'gotomonLand', 'gotomonTrace', 'gotomonPush'].includes(definition.id) ? 'kanji' : 'english';
    if (['gotomonSlash', 'gotomonDrum', 'gotomonRace', 'gotomonLink', 'gotomonSeek', 'gotomonMaze', 'gotomonJump', 'gotomonTag', 'gotomonGolf', 'gotomonHop', 'gotomonLand', 'gotomonTrace', 'gotomonPush'].includes(definition.id)) {
      const drum = definition.id === 'gotomonDrum', race = definition.id === 'gotomonRace', link = definition.id === 'gotomonLink', seek = definition.id === 'gotomonSeek', maze = definition.id === 'gotomonMaze', jump = definition.id === 'gotomonJump', tag = definition.id === 'gotomonTag', golf = definition.id === 'gotomonGolf', hop = definition.id === 'gotomonHop', land = definition.id === 'gotomonLand', trace = definition.id === 'gotomonTrace', push = definition.id === 'gotomonPush';
      const labelText = drum ? 'たいこのもんだい' : race ? 'レースのもんだい' : link ? 'つなぐもの' : seek ? 'さがすもんだい' : maze ? 'とびらのもんだい' : jump ? '雲のもんだい' : tag ? 'ふだのもんだい' : golf ? '旗のもんだい' : hop ? 'おうちのもんだい' : land ? 'ステージのもんだい' : trace ? 'なぞるもんだい' : push ? 'はこのもんだい' : '切るもんだい';
      const label = element(doc, 'label', 'yt-memory-picker', labelText);
      const select = element(doc, 'select'); select.setAttribute('aria-label', labelText);
      for (const [value, text] of [['kanji', link ? '漢字（読み・意味、さいごに行った地方の漢字）' : '漢字の読み（さいごに行った地方の漢字）'], ['english', link ? '英語（英単語と意味）' : '英語（意味・英単語）'], ['math', '算数（たし算・ひき算）']]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      // Opened from a subject tab: that subject is chosen already.
      const preset = modeForSubject(definition.id, playOptions.subject);
      if (preset) { mode = preset; select.value = preset; }
      select.onchange = () => { mode = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', push ? 'いつものコースは10へや。はこから 出てくるのは、きみが旅で出会ったゴトモンたちです。' : trace ? 'いつものコースは12問。漢字は読み、英語は英単語の つづり、算数は 答えの 数字を なぞります。もんだいを 出すのは、きみが旅で出会ったゴトモンたちです。' : land ? 'いつものコースは12ステージ。とびらで まっていたり、？ブロックから 出てきたりするのは、きみが旅で出会ったゴトモンたちです。' : hop ? 'いつものコースは12問。荷車を 走らせたり、川を 泳いだり、おうちで まっていたりするのは、きみが旅で出会ったゴトモンたちです。' : golf ? 'いつものコースは12ホール。旗を持ったり バンパーに なったりするのは、きみが旅で出会ったゴトモンたちです。' : tag ? 'いつものコースは12問。おにごっこの あいては、きみが旅で出会ったゴトモンたちです。' : jump ? 'いつものコースは12問。雲の上で ふだを持っているのは、きみが旅で出会ったゴトモンたちです。' : maze ? '3かい×とびら4つで12問。行き止まりで まっているのは、きみが旅で出会ったゴトモンたちです。' : seek ? 'いつものコースは12問。かくれているのは、きみが旅で出会ったゴトモンたちです。' : link ? '6本ずつ2まい。カードを持っているのは、きみが旅で出会ったゴトモンたちです。' : race ? 'いつものコースは12問。いっしょに走るのはあいぼう、ライバルは旅で出会ったゴトモンたちです。' : drum ? 'いつものコースは12問。おどりに来るのは、きみが旅で出会ったゴトモンたちです。' : 'いつものコースは12問。くす玉から出てくるのは、きみが旅で出会ったゴトモンたちです。'));
    }
    if (definition.id === 'gotomonParts') {
      const label = element(doc, 'label', 'yt-memory-picker', 'くみたてる漢字');
      const select = element(doc, 'select'); select.setAttribute('aria-label', 'くみたてる漢字');
      for (const [value, text] of [['easy', '1・2年の漢字'], ['all', '1〜6年の漢字（ぜんぶ）']]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      select.onchange = () => { mode = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', 'どちらも10字。パーツを持っているのは、きみが旅で出会ったゴトモンたちです。'));
    }
    if (definition.id === 'gotomonShooter') {
      const label = element(doc, 'label', 'yt-memory-picker', 'ビームでこたえる問題');
      const select = element(doc, 'select'); select.setAttribute('aria-label', 'ビームでこたえる問題');
      for (const [value, text] of [['english', '英語（意味・英単語）'], ['kanji', '漢字の読み（さいごに行った地方の漢字）']]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      const preset = modeForSubject(definition.id, playOptions.subject);
      if (preset) { mode = preset; select.value = preset; }
      select.onchange = () => { mode = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', 'いつものコースは12問。ふだを持っているのは、旅で出会ったゴトモンたちです。'));
    }
    let region = 'all';
    if (definition.id === 'gotomonDelivery') {
      const label = element(doc, 'label', 'yt-memory-picker', 'とどける地方');
      const select = element(doc, 'select'); select.setAttribute('aria-label', 'とどける地方');
      for (const [value, text] of [['all', '全国'], ['hokkaido-tohoku', '北海道・東北地方'], ['kanto', '関東地方'], ['chubu', '中部地方'],
        ['kinki', '近畿地方'], ['chugoku-shikoku', '中国・四国地方'], ['kyushu-okinawa', '九州・沖縄地方']]) {
        const option = element(doc, 'option', '', text); option.value = value; select.append(option);
      }
      select.onchange = () => { region = select.value; }; label.append(select); dialog.append(label,
        element(doc, 'p', 'yt-note', 'いつものコースは10こ。地方をえらぶと、その地方の都道府県だけが出ます。'));
    }
    let stageId = null;
    if (['photoRally', 'tripSugoroku', 'kanjiBingo', 'kanjiMemory', 'gotomonShop', 'kanjiSort'].includes(definition.id)) {
      const stages = rallyStages(), album = gotomonService.getAlbum(), journeys = gotomonService.getJourneys();
      const trip = definition.id === 'tripSugoroku', bingo = ['kanjiBingo', 'kanjiMemory', 'gotomonShop', 'kanjiSort'].includes(definition.id);
      const place = bingo ? ({ kanjiMemory: 'カードの漢字の地方', gotomonShop: 'お店をひらく地方', kanjiSort: 'パズルの漢字の地方' }[definition.id] ?? 'ビンゴの漢字の地方') : trip ? '旅する地方' : '撮影する場所';
      const label = element(doc, 'label', 'yt-memory-picker', place);
      const select = element(doc, 'select'); select.setAttribute('aria-label', place);
      for (const stage of stages) {
        const taken = stage.enemyIdList.filter(id => album[id]).length;
        const stars = journeys[stage.stageId]?.stars ?? 0;
        const option = element(doc, 'option', '', bingo ? stage.name : trip ? `${stage.name}（ボス ${stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : 'まだ'}）`
          : `${stage.name}（写真 ${taken}/${stage.enemyIdList.length}）`); option.value = stage.stageId; select.append(option);
      }
      // Start at the most recently reached place.
      stageId = stages.at(-1)?.stageId ?? null; select.value = stageId ?? '';
      select.onchange = () => { stageId = select.value; }; label.append(select);
      dialog.append(label, element(doc, 'p', 'yt-note', bingo ? 'その地方で習う漢字でカードを作ります。冒険を進めると、選べる地方がふえます。' : trip ? '本編で行ったことのある地方を旅できます。最後にその地方のボスが待っています。'
        : '本編で行ったことのある場所で撮影できます。冒険を進めると、撮影できる場所がふえます。'));
    }
    // Real-time games offer ゆっくり: slower enemies/runner for children who need time.
    let pace = readPace();
    if (gameExperiences[definition.id].paced && !playOptions.review) {
      const paceBox = element(doc, 'div', 'yt-pace'); paceBox.setAttribute('role', 'radiogroup'); paceBox.setAttribute('aria-label', 'はやさ');
      paceBox.append(element(doc, 'span', 'yt-pace-label', 'はやさ'));
      const choices = [['normal', 'ふつう', 'いつものはやさ'], ['slow', 'ゆっくり', '敵やあいぼうがゆっくり動く']].map(([value, label, hint]) => {
        const choice = button(doc, '', () => { pace = value; writePace(value); sync(); }, 'yt-pace-choice');
        choice.setAttribute('role', 'radio'); choice.dataset.pace = value;
        choice.append(element(doc, 'strong', '', label), element(doc, 'small', '', hint));
        paceBox.append(choice); return choice;
      });
      const sync = () => choices.forEach(choice => choice.setAttribute('aria-checked', String(choice.dataset.pace === pace)));
      sync(); dialog.append(paceBox);
    }
    const owned = gotomonService.getOwnedGotomon(), selected = gotomonService.getSelectedGotomon();
    let selectedId = selected?.id;
    const courseLabel = element(doc, 'label', 'yt-course-choice');
    const courseCheck = element(doc, 'input'); courseCheck.type = 'checkbox'; courseCheck.checked = true;
    const courseText = element(doc, 'span'); courseLabel.append(courseCheck, courseText);
    const updateCourse = () => {
      const course = !playOptions.review && !playOptions.practiceContentIds && companionCourse(owned.find(item => item.id === selectedId), definition.id);
      courseLabel.hidden = !course;
      courseText.textContent = course ? `得意コース「${course.name}」で遊ぶ · ${course.description}` : '';
      courseCheck.checked = !!course;
    };
    updateCourse();
    const message = element(doc, 'p', 'yt-note'); message.setAttribute('role', 'status');
    const describe = friend => {
      const growth = gotomonService.getGrowth(friend.id), favoured = GAME_TYPES[definition.id] === friend.type;
      message.textContent = `わざ「${friend.move.name}」${friend.move.text} · ${growth.description} · ${friend.support?.name || 'マイペース'}：${friend.support?.description || 'いつでも応援'}${favoured ? ` · ${typeInfo(friend.type).name}タイプは この ゲームの とくいタイプ！ わざが はやく たまる` : ''}`;
    };
    if (selected) describe(selected);
    // パーティ: up to two supporters (the ones picked last time, if still owned).
    let supporterIds = gotomonService.getParty(selectedId);
    const begin = button(doc, selected ? `${selected.name}とスタート` : 'あいぼうが必要です', () => {
      const result = gotomonService.setParty(selectedId, supporterIds);
      if (!result.ok) { message.textContent = 'あいぼうを保存できませんでした。保存状態を確認して、もう一度お試しください。'; return; }
      dialog.close(); publish('changeScreen', { name: 'miniGame', props: { ...playOptions, gameId: definition.id, gotomonId: selectedId, supporterIds: [...supporterIds],
        courseId: courseCheck.checked && !courseLabel.hidden ? companionCourse(owned.find(item => item.id === selectedId), definition.id)?.id : null,
        ...(gameExperiences[definition.id].paced ? { pace } : {}),
        ...(supportsShortCourse(definition.id) ? { courseLength } : {}),
        ...(definition.id === 'sentenceOrder' ? { sentenceLevel } : {}),
        ...(['gotomonToss', 'gotomonBubble', 'gotomonPuyo', 'gotomonBreakout', 'gotomonMeteor', 'gotomonColoring', 'gotomonMerge'].includes(definition.id) ? { mathLevel } : {}),
        ...(definition.id === 'gotomonDelivery' ? { region } : {}),
        ...(definition.id === 'gotomonClock' ? { mathLevel: clockLevelId } : {}),
        ...(['gotomonShooter', 'gotomonParts', 'gotomonSlash', 'gotomonDrum', 'gotomonRace', 'gotomonLink', 'gotomonSeek', 'gotomonMaze', 'gotomonJump', 'gotomonTag', 'gotomonGolf', 'gotomonHop', 'gotomonLand', 'gotomonTrace', 'gotomonPush'].includes(definition.id) ? { mode } : {}),
        ...(['photoRally', 'tripSugoroku', 'kanjiBingo', 'kanjiMemory', 'gotomonShop', 'kanjiSort'].includes(definition.id) ? { stageId } : {}) } });
    }, 'yt-primary'); begin.dataset.action = 'start-game'; begin.disabled = !owned.length;
    // B1: the team (いつもの あいぼう and its supporters) as one compact card; the list opens
    // only on かえる / ＋, sorted, narrowed and searched (createGotomonPicker).
    const stats = gotomonService.getProgress().companions ?? {};
    const info = id => ({ level: gotomonService.getGrowth(id).level, plays: stats[id]?.plays ?? 0, friendship: stats[id]?.friendship ?? 0 });
    let pickMode = selectedId ? null : 'lead';
    const team = element(doc, 'section', 'yt-team'); team.setAttribute('aria-label', 'いっしょに いく ゴトモン');
    const partyNote = element(doc, 'p', 'yt-note yt-team-note');
    const pickerBox = element(doc, 'section', 'yt-team-picker');
    const pickerTitle = element(doc, 'p', 'yt-team-picker-title');
    const done = button(doc, '', () => { pickMode = null; syncTeam(); begin.focus?.(); }, 'yt-team-done');
    done.dataset.action = 'picker-done';
    const picker = createGotomonPicker({ doc, friends: owned, info, gameId: definition.id, pinned: () => gotomonService.getHouse().team,
      isPressed: id => pickMode === 'support' ? supporterIds.includes(id) : id === selectedId,
      onPick: friend => {
        if (pickMode === 'support') {
          if (friend.id === selectedId) return;
          supporterIds = supporterIds.includes(friend.id) ? supporterIds.filter(id => id !== friend.id) : [...supporterIds, friend.id].slice(-MAX_SUPPORTERS);
        } else {
          if (PLAYTEST_ENABLED) trackPlaytest('companionChosen', {gameId:definition.id,gotomonId:friend.id});
          selectedId = friend.id; supporterIds = supporterIds.filter(id => id !== selectedId);
          updateCourse(); begin.textContent = `${friend.name}とスタート`; begin.disabled = false; describe(friend);
          pickMode = null;
        }
        syncTeam();
        if (!pickMode) begin.focus?.({ preventScroll: true });
      } });
    pickerBox.append(pickerTitle, picker.root, done);
    const open = mode => { pickMode = mode; syncTeam(); picker.focus(); };
    const syncTeam = () => {
      team.textContent = '';
      const lead = owned.find(item => item.id === selectedId);
      if (lead) {
        // Tapping the card also opens the list (かえる).
        const card = button(doc, '', () => open('lead'), 'yt-team-lead yt-friend-choice');
        card.dataset.gotomonId = lead.id; card.setAttribute('aria-pressed', 'true');
        card.setAttribute('aria-label', `あいぼう：${lead.name}。タップで かえる`);
        const copy = element(doc, 'span', 'yt-team-copy');
        const value = info(lead.id);
        copy.append(element(doc, 'small', '', 'いっしょに いく あいぼう'), element(doc, 'strong', '', lead.name), typeChip(doc, lead.type),
          element(doc, 'span', 'yt-team-level', `Lv${value.level} · なかよし ${value.friendship}`));
        card.append(companionPortrait(doc, lead), copy, element(doc, 'span', 'yt-team-change', 'かえる ▸'));
        team.append(card);
      }
      if (owned.length > 1 && lead) {
        const row = element(doc, 'div', 'yt-team-supporters');
        row.append(element(doc, 'span', 'yt-team-supporters-title', `サポーター ${supporterIds.length}/${MAX_SUPPORTERS}`));
        for (const id of supporterIds) {
          const mate = owned.find(item => item.id === id);
          if (!mate) continue;
          const chip = button(doc, '', () => { supporterIds = supporterIds.filter(other => other !== id); syncTeam(); }, 'yt-team-mate');
          chip.dataset.gotomonId = id; chip.setAttribute('aria-label', `${mate.name}を サポーターから はずす`);
          chip.append(companionPortrait(doc, mate), element(doc, 'span', '', mate.name), element(doc, 'span', 'yt-team-mate-x', '×'));
          row.append(chip);
        }
        const add = button(doc, supporterIds.length ? '＋ かえる' : '＋ サポーターを えらぶ', () => open('support'), 'yt-team-add');
        add.dataset.action = 'choose-supporters';
        row.append(add); team.append(row);
        partyNote.textContent = supporterIds.length
          ? supporterIds.map(id => { const mate = owned.find(item => item.id === id); return mate ? `${mate.name}：${supportEffectOf(mate.type).name}（${supportEffectOf(mate.type).text}）` : ''; }).filter(Boolean).join(' / ') + ' · サポーターは XPを はんぶん もらう'
          : 'サポーターは えらばなくても あそべます（いっしょに 来ると XPを はんぶん もらう）。';
      } else partyNote.textContent = '';
      pickerBox.hidden = !pickMode || !owned.length;
      pickerTitle.textContent = pickMode === 'support' ? `サポーターを えらぶ（${MAX_SUPPORTERS}ひきまで。もう一度 おすと はずれる）` : 'いっしょに いく あいぼうを えらぶ';
      done.textContent = pickMode === 'support' ? 'できた' : 'とじる';
      done.hidden = pickMode === 'lead' && !lead;
      picker.refresh();
    };
    begin.disabled = !owned.length || !selectedId;
    if (!owned.length) dialog.append(element(doc, 'p', '', 'まだ捕獲したゴトモンがいません。本編でステージをクリアして、なかまに しよう。'), button(doc, '冒険へ', () => publish('changeScreen', 'title')));
    syncTeam();
    dialog.append(team, partyNote, pickerBox, courseLabel, message, begin, element(doc, 'p', 'yt-note', '通常コースと復習は、どのあいぼうでも遊べます。得意コースでも問題の正解は同じです。'));
    this.root.append(dialog); this.dialog = dialog; dialog.showModal();
    if (playOptions.quickStart && !begin.disabled) { begin.click(); return; }
    if (selected) begin.focus();
  },
  update() {},
  exit() { this.dialog?.close(); this.dialog?.remove(); this.dialog = null; this.restore?.(); this.restore = null; this.root?.remove(); this.root = null; },
};
export default hub;
