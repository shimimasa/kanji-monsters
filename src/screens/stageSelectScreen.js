// js/stageSelectScreen.js
import { gameState, resetStageProgress } from '../core/gameState.js';
import { drawButton, isMouseOverRect } from '../ui/uiRenderer.js';
import { publish } from '../core/eventBus.js';
import { images } from '../loaders/assetsLoader.js';
import reviewQueue from '../models/reviewQueue.js';
import { stageData } from '../loaders/dataLoader.js';
import { calcBonusReward, isFirstClear, markBonusFirstClear, isBonusUnlocked } from '../core/bonusManager.js';
import { getGameCoordinates, isValidCoordinates } from '../utils/coordinateUtils.js';
import { getEnemiesByStageId } from '../loaders/dataLoader.js';
import { loadDex } from '../models/monsterDex.js';
import { isStageCleared as isStageClearedSSoT } from '../core/saveData.js';
import { drawRoundedRect, drawEnhancedTabs as drawEnhancedTabsShared, tabIndexAt } from '../ui/canvasUtils.js';
import { syncPortraitCanvas, restoreLandscapeCanvas, isPortraitCanvas } from './battle/portraitLayout.js';
import { createScreenLifecycle } from '../core/screenLifecycle.js';
import { stageTypeLines } from '../minigames/stageMatchup.js'; // ゴトモン拡張: タイプの ヒント
import { gotomonService } from '../minigames/gotomonService.js';
import { createHouseDialog } from '../ui/gotomonHouseDialog.js';
import { createSeedDialog } from '../ui/seedDialog.js';

/** 学年に応じたアイコンを返す */
function getGradeIcon(grade) {
  const icons = {
    1: '🌱',
    2: '🌿',
    3: '🌸',
    4: '🏔️',
    5: '🏛️',
    6: '🗾',
    11: '🏝️', // 四国
    12: '🌋',  // 九州
    0: '🔄'
  };
  return icons[grade] || '📚';
}

/** 学年に応じた地方名を返す */
function getGradeRegion(grade) {
  const regions = {
    1: '北海道',
    2: '東北',
    3: '関東',
    4: '中部',
    5: '近畿',
    6: '中国',
    11: '四国',
    12: '九州',
    0: ''
  };
  return regions[grade] || '';
}

/** 改善されたタブを描画する関数 */
function drawEnhancedTabs(ctx, tabs, selectedValue, canvasWidth, animationTime) {
  drawEnhancedTabsShared(ctx, tabs, selectedValue, canvasWidth, animationTime, {
    getKey: (tab) => tab.grade,
    getIcon: (tab) => getGradeIcon(tab.grade),
    // 地方の地図を 通らなくなったので（2026-10-04）、地方ごとの 達成率は ここで 見せる
    getSubText: (tab) => {
      const p = stageSelectScreenState._tabProgress?.[tab.grade];
      return p && !p.locked ? `${getGradeRegion(tab.grade)} ${p.pct}%` : getGradeRegion(tab.grade);
    },
    isReviewTab: (tab) => tab.grade === 0,
    getProgress: (tab) => stageSelectScreenState._tabProgress?.[tab.grade] || null,
    // スマホを たてに 持った時（480幅）は 4つずつ 2段
    rows: isPortraitCanvas(stageSelectScreenState.canvas) ? 2 : 1,
  });
}

// スマホを たてに 持った時の 下の ボタン（4つと 3つの 2段）。ふつうの 画面の 位置も ここで 戻す
const FOOTER_BUTTONS = () => [backButton, practiceButton, quizButton, dexButton, monsterButton, houseButton, profileButton];
function layoutFooter(portrait) {
  FOOTER_BUTTONS().forEach((button, i) => {
    if (portrait) {
      Object.assign(button, i < 4 ? { x: 10 + i * 116, y: 564, width: 109, height: 48 } : { x: 10 + (i - 4) * 157, y: 620, width: 146, height: 48 });
    } else {
      Object.assign(button, { x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * i, y: BUTTON_CONFIG.y,
        width: BUTTON_CONFIG.width, height: BUTTON_CONFIG.height });
    }
  });
}


// uiRoot の安全な取得に修正
const getUiRoot = () => {
  let uiRoot = document.getElementById('uiOverlay');
  if (!uiRoot) {
    // uiOverlay要素が存在しない場合は作成
    uiRoot = document.createElement('div');
    uiRoot.id = 'uiOverlay';
    uiRoot.style.position = 'absolute';
    uiRoot.style.top = '0';
    uiRoot.style.left = '0';
    uiRoot.style.pointerEvents = 'none'; // キャンバスのクリックを妨げない
    document.body.appendChild(uiRoot);
  }
  return uiRoot;
};

// フッターボタンを画面下部に水平一列に配置（7つ：ゴトモンの おうちを 足した）
const BUTTON_CONFIG = {
  width: 104,
  height: 40,
  gap: 8,
  y: 540
};

// 合計幅を計算（7ボタン）
const totalWidth = (BUTTON_CONFIG.width * 7) + (BUTTON_CONFIG.gap * 6);
// 開始X座標を計算（中央揃え）
const startX = (800 - totalWidth) / 2; // キャンバス幅800pxを想定

// 各ボタンのx座標を計算
const backButton = { 
  x: startX, 
  y: BUTTON_CONFIG.y, 
  width: BUTTON_CONFIG.width, 
  height: BUTTON_CONFIG.height, 
  text: 'もどる',
  icon: '⬅️'
};

// ★★★ 練習ボタンを追加 ★★★
const practiceButton = { 
  x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * 1, 
  y: BUTTON_CONFIG.y, 
  width: BUTTON_CONFIG.width, 
  height: BUTTON_CONFIG.height, 
  text: 'マスター',
  icon: '📝'
};

// ★★★ 力だめし（学年まとめテスト）ボタン ★★★
const quizButton = {
  x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * 2,
  y: BUTTON_CONFIG.y,
  width: BUTTON_CONFIG.width,
  height: BUTTON_CONFIG.height,
  text: '力だめし',
  icon: '💪'
};

const dexButton = {
  x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * 3,
  y: BUTTON_CONFIG.y,
  width: BUTTON_CONFIG.width,
  height: BUTTON_CONFIG.height,
  text: '漢字図鑑',
  icon: '📚'
};

const monsterButton = {
  x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * 4,
  y: BUTTON_CONFIG.y,
  width: BUTTON_CONFIG.width,
  height: BUTTON_CONFIG.height,
  text: '全国ゴトモン',
  icon: '👾'
};

// ゴトモンの おうち（つかまえた ゴトモンの へやと いつもの チーム）
const houseButton = {
  x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * 5,
  y: BUTTON_CONFIG.y,
  width: BUTTON_CONFIG.width,
  height: BUTTON_CONFIG.height,
  text: 'おうち',
  icon: '🏠'
};

const profileButton = {
  x: startX + (BUTTON_CONFIG.width + BUTTON_CONFIG.gap) * 6,
  y: BUTTON_CONFIG.y,
  width: BUTTON_CONFIG.width,
  height: BUTTON_CONFIG.height,
  text: 'プロフィール',
  icon: '🏆'
};

// ゴトモンの おうちを この画面の 上に ひらく（たねを あげる 画面も ここから。しんかは 広場の へやへ）
function openGotomonHouse() {
  if (document.querySelector('dialog.yt-house[open], dialog.yt-seed-dialog[open]')) return;
  const dialog = createHouseDialog({ doc: document, service: gotomonService,
    onSeeds: id => {
      const seeds = createSeedDialog({ doc: document, service: gotomonService, selectedId: id,
        onEvolution: gotomonId => publish('changeScreen', { name: 'miniGameHub', props: { evolutionId: gotomonId } }) });
      document.body.append(seeds); seeds.showModal();
    } });
  document.body.append(dialog); dialog.showModal();
}

// マーカー半径
const MARKER_SIZE = 32;

// 追加：学年タブ定義（1～6年＋総復習）
const tabs = [
  { label: '1年',   grade: 1 },
  { label: '2年',   grade: 2 },
  { label: '3年',   grade: 3 },
  { label: '4年',   grade: 4 },
  { label: '5年',   grade: 5 },
  { label: '6年',   grade: 6 },
  { label: '小学生', grade: 11 },
  { label: '全漢字', grade: 12 },
];

// 選択中のステージを追跡するプロパティを追加（89行目付近）
const stageSelectScreenState = {
  _lifecycle: createScreenLifecycle(),
  canvas: null,
  ctx: null,
  stages: [],
  stageButtons: [],
  _clickHandler: null,
  _mousemoveHandler: null,
  cbToggle: null,
  fontToggle: null,
  mouseX: 0,
  mouseY: 0,
  hoveredStage: null,
  selectedStage: null, // 選択中のステージを追跡
  animationTime: 0, // アニメーション用のタイマー
  
  // クロスフェード用の状態
  crossfadeState: {
    active: false,
    timer: 0,
    duration: 30, // 30フレーム（約0.5秒）
    oldImage: null,
    newImage: null,
    oldGrade: null,
    newGrade: null
  },

  // 総復習用の大きなボタン
  reviewChallengeButton: {
    x: 50,
    y: 200,
    width: 300,
    height: 80,
    text: '今日の復習に挑戦！'
  },

// ファイル内どこか（methods領域）
_getUncaughtCount(stageId) {
  try {
    this._uncaughtCache = this._uncaughtCache || new Map();
    if (this._uncaughtCache.has(stageId)) return this._uncaughtCache.get(stageId);
    const dex = this._dex || loadDex();
    const enemies = getEnemiesByStageId(stageId) || [];
    const ids = enemies.map(e => String(e.id));
    const cnt = ids.filter(id => !dex.has(id)).length;
    this._uncaughtCache.set(stageId, cnt);
    return cnt;
  } catch { return 0; }
},

_drawUncaughtBadge(ctx, x, y, count) {
  if (!count || count <= 0) return;
  const label = `あと ${count} たい！`;
  ctx.save();
  ctx.font = '12px "UDデジタル教科書体", sans-serif';
  const tw = Math.ceil(ctx.measureText(label).width);
  const w = tw + 16, h = 18;
  const r = h / 2;
  ctx.fillStyle = '#f39c12';
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8e4400';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
},

// 全捕獲マーク（緑のピル型バッジ）
_drawAllCaughtMark(ctx, x, y) {
  const label = 'コンプ!';
  ctx.save();
  ctx.font = '12px "UDデジタル教科書体", sans-serif';
  const tw = Math.ceil(ctx.measureText(label).width);
  const w = tw + 16, h = 18;
  const r = h / 2;
  ctx.fillStyle = '#27ae60';
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#145a32';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
},

  /** 画面表示時の初期化 */
  enter(arg) {
    this._lifecycle.activate();
    this.notice = null;
    // BGM 再生 & canvas 取得
    publish('playBGM', 'title');
    this.canvas = (arg && typeof arg.getContext === 'function')
      ? arg
      : document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');

    // 未設定時は総復習(0)に
    if (gameState.currentGrade == null) {
      gameState.currentGrade = 1;
    }

    // ステージデータ初期化（現在の学年に応じたフィルタリング）
    this.updateStageList();

    // チュートリアル
    import('../tutorial/TutorialManager.js').then(this._lifecycle.guard(m => m.default.startIfNeeded('stageSelect', { canvas: this.canvas })));

    // イベント登録
    this._clickHandler = this.handleClick.bind(this);
    this._mousemoveHandler = this.handleMouseMove.bind(this);
    this.canvas.addEventListener('click', this._clickHandler);
    this.canvas.addEventListener('touchstart', this._clickHandler, { passive: false });
    this.canvas.addEventListener('mousemove', this._mousemoveHandler);

    // 復習ボタン（ヘッダー側）は使用しないため非表示
    const btnReview = document.getElementById('btnReview');
    if (btnReview) {
      btnReview.style.display = 'none';
      btnReview.onclick = null;
    }

    // uiRootを安全に取得
    const uiRoot = getUiRoot();

    // 追加: 画面先頭の定数群の近くに
    const SHOW_STAGE_DEBUG_TOGGLES = false;

    if (SHOW_STAGE_DEBUG_TOGGLES) {
      // --- ① 色弱モード切替トグル ------------------
      const cbToggle = document.createElement('label');
      cbToggle.innerHTML = `
        <input type="checkbox" id="cbMode">
        <span></span>
      `;
      uiRoot.appendChild(cbToggle);
      this.cbToggle = cbToggle;

      // --- ② フォント+20% トグル ---------------------
      const fontToggle = document.createElement('label');
      fontToggle.innerHTML = `
        <input type="checkbox" id="bigFont">
        <span>文字サイズ +20%</span>
      `;
      uiRoot.appendChild(fontToggle);
      this.fontToggle = fontToggle;
    } else {
      // 念のため既存が残っていれば除去（他画面から戻った時の安全策）
      ['bigFont','cbMode'].forEach(id => {
        const input = document.getElementById(id);
        if (input && input.parentElement) input.parentElement.remove();
      });
      this.cbToggle = null;
      this.fontToggle = null;
    }

    // 選択中のステージをクリア
    this.selectedStage = null;
  },

  /** ステージリストを更新する（学年切り替え時に呼ばれる） */
  updateStageList() {
    // 選択中のステージをクリア
    this.selectedStage = null;
    // タブの 達成率（毎フレーム クリア記録を 読まないよう、ここで まとめて 計算しておく）
    this._tabProgress = this.computeTabProgress();
    // 適切な初期化箇所で
this._uncaughtCache = new Map();
this._dex = loadDex();
    // 既存のフィルタリング処理
    this.stages = (gameState.currentGrade === 0)
      ? stageData
      : stageData.filter(s => s.grade === gameState.currentGrade);

    // 総復習モードの場合はステージボタンを作成しない
    if (gameState.currentGrade === 0) {
      this.stageButtons = [];
      return;
    }
    
    // --- この部分を新しいロジックに置き換え ---
    const stageCount = this.stages.length;

    // キャンバス/パネルの幾何
    const cw = this.canvas?.width || 800;
    const ch = this.canvas?.height || 600;
    // スマホを たてに 持った時は タブ2段の 下から、横いっぱい（右の 地図は 出さない）
    const portrait = isPortraitCanvas(this.canvas);
    const panelY = portrait ? 110 : 60;
    const panelH = portrait ? 440 : ch - 140;
    const leftPanelWidth = portrait ? cw : cw / 2;

    // リスト領域（上端と下端）- 見出し分のスペースを確保
    const listStartY = portrait ? 160 : 130;                   // 見出し分を考慮して下に移動（80→120）
    const listBottom = panelY + panelH - 12;  // 下端はパネル内に収める

    // 空き高さからボタン高さを自動算出
    let buttonMargin = 6;
    let buttonHeight = 50;
    if (stageCount > 0) {
      const totalAvail = Math.max(0, listBottom - listStartY);
      const fitted = Math.floor((totalAvail - (stageCount - 1) * buttonMargin) / stageCount);
      buttonHeight = Math.max(28, Math.min(50, fitted)); // 28〜50の範囲でフィット
      if (buttonHeight <= 32) buttonMargin = 4;          // かなり詰まる場合は余白も縮小
    }

    // フォントサイズも高さに追従
    const fontSize = Math.max(12, Math.min(20, Math.floor(buttonHeight * 0.42)));

    const buttonWidth = leftPanelWidth - 60;

    this.stageButtons = this.stages.map((stage, index) => {
      return {
        id: stage.stageId,
        text: stage.name,
        x: 30,
        y: listStartY + index * (buttonHeight + buttonMargin),
        width: buttonWidth,
        height: buttonHeight,
        fontSize: fontSize,
        stage: stage,
      };
    });
  },
  
  /**
   * 学年タブごとの { pct, isNext, locked }。
   * pct は 通常ステージの クリア率。isNext は 地方の地図の「NEXT!」と同じ（1〜6年で 100% でない 最初の学年）。
   */
  computeTabProgress() {
    const result = {};
    let next = null;
    for (const tab of tabs) {
      const normal = stageData.filter(s => s.grade === tab.grade && this.isNormalStage(s));
      const cleared = normal.filter(s => this.isStageCleared(s.stageId)).length;
      const pct = normal.length ? Math.round((cleared / normal.length) * 100) : 0;
      const locked = !this.isRegionUnlocked(tab.grade);
      result[tab.grade] = { pct, locked, isNext: false };
      if (next === null && tab.grade <= 6 && pct < 100) next = tab.grade;
    }
    if (next !== null) result[next].isNext = true;
    return result;
  },

  /** ステージのクリア状況を確認 */
  isStageCleared(stageId) {
    const localStorageCleared = isStageClearedSSoT(stageId); // P0-2 StepB-2(中影響/最小差分): clear_* 直読を集約関数へ
    const gameStateCleared = gameState.stageProgress && gameState.stageProgress[stageId]?.cleared;
    return localStorageCleared || gameStateCleared;
  },

    // ← 追加: 通常ステージ判定（ボーナス等を除外）
    isNormalStage(stage) {
      const id = String(stage?.stageId || '');
      return !( /^bonus_/i.test(id) || /_bonus$/i.test(id) );
    },
  
    // ← 追加: 地方アンロック判定（ステージ選択用）
    isRegionUnlocked(grade) {
      if (grade <= 6) return true;
      const needMax = (grade === 11) ? 6 : 11;
      for (let g = 1; g <= needMax; g++) {
        const regionStages = stageData.filter(s => s.grade === g && this.isNormalStage(s));
        if (regionStages.length === 0) return false;
        const cleared = regionStages.filter(s => this.isStageCleared(s.stageId)).length;
        if (Math.round((cleared / regionStages.length) * 100) < 100) return false;
      }
      return true;
    },

  /** 次に挑戦すべきステージを取得 */
  getNextStage() {
    for (const stage of this.stages) {
      if (!this.isStageCleared(stage.stageId)) {
        return stage;
      }
    }
    return null; // 全てクリア済み
  },

  /** 総復習用の推奨ステージを選択 */
  selectReviewStage() {
    // 1. 未クリアのステージを優先
    const unclearedStages = stageData.filter(stage => !this.isStageCleared(stage.stageId));
    if (unclearedStages.length > 0) {
      // 未クリアステージの中から学年の低いものを優先
      unclearedStages.sort((a, b) => a.grade - b.grade);
      return unclearedStages[0];
    }

    // 2. 全てクリア済みの場合は、復習キューにあるステージを選択
    if (reviewQueue.size() > 0) {
      // 復習キューから期限が来ている漢字を取得し、その漢字が含まれるステージを探す
      const reviewKanjiIds = reviewQueue.getDueReviews().map(item => item.id);
      for (const stage of stageData) {
        if (stage.kanjiPoolIdList && stage.kanjiPoolIdList.some(id => reviewKanjiIds.includes(id))) {
          return stage;
        }
      }
    }

    // 3. 最後の手段として、ランダムにステージを選択
    const randomIndex = Math.floor(Math.random() * stageData.length);
    return stageData[randomIndex];
  },

  /** クロスフェードアニメーションを開始 */
  startCrossfade(oldGrade, newGrade) {
    const oldKey = oldGrade === 0 ? 'stageSelect0' : `stageSelect${oldGrade}`;
    const newKey = newGrade === 0 ? 'stageSelect0' : `stageSelect${newGrade}`;
    
    this.crossfadeState.active = true;
    this.crossfadeState.timer = 0;
    this.crossfadeState.oldImage = images[oldKey] || images.stageSelect0;
    this.crossfadeState.newImage = images[newKey] || images.stageSelect0;
    this.crossfadeState.oldGrade = oldGrade;
    this.crossfadeState.newGrade = newGrade;
  },

  /** マウス移動ハンドラー */
  handleMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    
    this.mouseX = (e.clientX - rect.left) * scaleX;
    this.mouseY = (e.clientY - rect.top) * scaleY;

    // ホバー中のステージを検出
    this.hoveredStage = null;

    // 総復習モードの場合は通常のホバー判定をスキップ
    if (gameState.currentGrade === 0) {
      return;
    }

    // ステージボタンのホバー判定
    if (this.stageButtons) {
      for (const button of this.stageButtons) {
        if (isMouseOverRect(this.mouseX, this.mouseY, button)) {
          this.hoveredStage = button.stage;
          return;
        }
      }
    }

    // マップマーカーのホバー判定（たての 画面は 地図が ない）
    if (gameState.currentGrade !== 0 && !isPortraitCanvas(this.canvas)) {
      for (const stage of this.stages) {
        if (!stage.pos) continue;
        const { x, y } = stage.pos;
        if (this.mouseX >= x && this.mouseX <= x + MARKER_SIZE && 
            this.mouseY >= y && this.mouseY <= y + MARKER_SIZE) {
          this.hoveredStage = stage;
          return;
        }
      }
    }
  },

  /** ツールチップを描画 */
  drawTooltip(stage) {
    if (!stage) return;

    const ctx = this.ctx;
    const tooltipX = this.mouseX + 20;
    const tooltipY = this.mouseY - 80;
    const typeLines = stageTypeLines(stage.stageId);
    const tooltipWidth = 240;
    const tooltipHeight = 90 + typeLines.length * 20;

    // 背景
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(tooltipX, tooltipY, tooltipWidth, tooltipHeight);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(tooltipX, tooltipY, tooltipWidth, tooltipHeight);

    // テキスト
    ctx.fillStyle = '#fff';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    let yOffset = 10;
    ctx.fillText(`ステージ: ${stage.name}`, tooltipX + 10, tooltipY + yOffset);
    yOffset += 20;
    
    ctx.fillText(`地方: ${stage.region}`, tooltipX + 10, tooltipY + yOffset);
    yOffset += 20;
    for (const line of typeLines) { ctx.fillStyle = line.color; ctx.fillText(line.text, tooltipX + 10, tooltipY + yOffset); yOffset += 20; }
    
    const isCleared = this.isStageCleared(stage.stageId);
    ctx.fillStyle = isCleared ? '#4CAF50' : '#FFC107';
    ctx.fillText(isCleared ? 'クリア済み' : '未クリア', tooltipX + 10, tooltipY + yOffset);

    // 学年ボーナスの未解放メッセージ
        const isBonusId = /^bonus_g(\d+)$/i.test(stage.stageId) || /_bonus$/i.test(stage.stageId);
        if (isBonusId) {
          const g = stage.grade ?? null;
          if (!g || !isBonusUnlocked(g)) {
             ctx.fillStyle = '#ffb74d';
             ctx.fillText('同学年の通常ステージ全クリア＋各ステージの練習完了で解放', tooltipX + 10, tooltipY + yOffset + 20);
           }
         }
  },

  /** 総復習用の統計情報を描画 */
  drawReviewStats(ctx) {
    const panelX = 50;
    const panelY = 320;
    const panelW = 300;
    const panelH = 120;

    // 統計パネルの背景
    this.drawPanelBackground(ctx, panelX, panelY, panelW, panelH, 'paper');

    // 統計情報の計算
    const totalStages = stageData.length;
    const clearedStages = stageData.filter(stage => this.isStageCleared(stage.stageId)).length;
    const clearRate = Math.round((clearedStages / totalStages) * 100);
    const reviewCount = reviewQueue.size();

    // テキスト描画
    ctx.fillStyle = '#333';
    ctx.font = '16px "UDデジタル教科書体", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    let yOffset = 15;
    ctx.fillText('📊 学習状況', panelX + 15, panelY + yOffset);
    yOffset += 25;

    ctx.font = '14px "UDデジタル教科書体", sans-serif';
    ctx.fillText(`ステージクリア率: ${clearRate}% (${clearedStages}/${totalStages})`, panelX + 15, panelY + yOffset);
    yOffset += 20;

    ctx.fillText(`復習待ち漢字: ${reviewCount}個`, panelX + 15, panelY + yOffset);
    yOffset += 20;

    // プログレスバー
    const barX = panelX + 15;
    const barY = panelY + yOffset;
    const barW = panelW - 30;
    const barH = 10;

    // 背景
    ctx.fillStyle = '#ddd';
    ctx.fillRect(barX, barY, barW, barH);

    // 進捗
    ctx.fillStyle = '#4CAF50';
    ctx.fillRect(barX, barY, barW * (clearRate / 100), barH);

    // 枠線
    ctx.strokeStyle = '#999';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);
  },

  /** リッチなボタンを描画するメソッド（battleScreenから移植） */
  drawRichButton(ctx, x, y, width, height, label, baseColor = '#2980b9', isHovered = false) {
    ctx.save();
    
    // ホバー時のスケールとカラー調整
    const scale = isHovered ? 1.05 : 1.0;
    const hoverColor = isHovered ? this.lightenColor(baseColor, 15) : baseColor;
    
    // ホバー時はボタンを中央基準で拡大
    if (isHovered) {
      const centerX = x + width / 2;
      const centerY = y + height / 2;
      const scaledWidth = width * scale;
      const scaledHeight = height * scale;
      x = centerX - scaledWidth / 2;
      y = centerY - scaledHeight / 2;
      width = scaledWidth;
      height = scaledHeight;
    }
    
    // 影を描画（少し下と右にオフセット）
    const shadowOffset = isHovered ? 4 : 3;
    const shadowOpacity = isHovered ? 0.4 : 0.3;
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowOpacity})`;
    ctx.fillRect(x + shadowOffset, y + shadowOffset, width, height);
    
    // グラデーション背景を作成
    const gradient = ctx.createLinearGradient(x, y, x, y + height);
    gradient.addColorStop(0, this.lightenColor(hoverColor, 20));
    gradient.addColorStop(1, this.darkenColor(hoverColor, 20));
    
    // ボタン本体を描画
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    
    // 枠線を描画
    ctx.strokeStyle = this.darkenColor(hoverColor, 30);
    ctx.lineWidth = isHovered ? 3 : 2;
    ctx.strokeRect(x, y, width, height);
    
    // 上部のハイライト（立体感を演出）
    const highlightGradient = ctx.createLinearGradient(x, y, x, y + height * 0.3);
    const highlightOpacity = isHovered ? 0.4 : 0.3;
    highlightGradient.addColorStop(0, `rgba(255, 255, 255, ${highlightOpacity})`);
    highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = highlightGradient;
    ctx.fillRect(x, y, width, height * 0.3);
    
    // ホバー時の光るエフェクト
    if (isHovered) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1, y + 1, width - 2, height - 2);
    }
    
    // テキストを描画
    ctx.fillStyle = 'white';
    ctx.font = '18px "UDデジタル教科書体", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, y + height / 2);
    
    ctx.restore();
  },

  /** パネル背景を描画するメソッド（battleScreenから移植） */
  drawPanelBackground(ctx, x, y, width, height, style = 'default') {
    ctx.save();
    
    // 基本的な背景（半透明の暗い色）
    let bgColor = 'rgba(0, 0, 0, 0.7)';
    
    if (style === 'stone') {
      // 石のような質感の背景
      bgColor = 'rgba(50, 50, 60, 0.8)';
    } else if (style === 'paper') {
      // 紙のような質感の背景
      bgColor = 'rgba(245, 235, 215, 0.9)';
    }
    
    // 背景を描画
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, width, height);
    
    // 枠線を描画
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, width, height);
    
    // スタイルに応じた追加装飾
    if (style === 'stone') {
      // 石の質感を表現する細かな線
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1;
      
      // 横線
      for (let i = 1; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x, y + height * i / 3);
        ctx.lineTo(x + width, y + height * i / 3);
        ctx.stroke();
      }
    }
    
    ctx.restore();
  },

  /** 色を明るくするヘルパーメソッド */
  lightenColor(color, percent) {
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) + amt;
    const G = (num >> 8 & 0x00FF) + amt;
    const B = (num & 0x0000FF) + amt;
    return '#' + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
      (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
      (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
  },

  /** 色を暗くするヘルパーメソッド */
  darkenColor(color, percent) {
    const num = parseInt(color.replace('#', ''), 16);
    const amt = Math.round(2.55 * percent);
    const R = (num >> 16) - amt;
    const G = (num >> 8 & 0x00FF) - amt;
    const B = (num & 0x0000FF) - amt;
    return '#' + (0x1000000 + (R > 255 ? 255 : R < 0 ? 0 : R) * 0x10000 +
      (G > 255 ? 255 : G < 0 ? 0 : G) * 0x100 +
      (B > 255 ? 255 : B < 0 ? 0 : B)).toString(16).slice(1);
  },

// stageSelectScreen.js の update メソッド内の修正部分

/** 毎フレーム描画・更新 */
update(dt) {
  // スマホを たてに 持った時は 盤面を 480×680 に（screens/battle/portraitLayout.js）
  if (syncPortraitCanvas(this.canvas)) this.updateStageList();
  const portrait = isPortraitCanvas(this.canvas);
  layoutFooter(portrait);
  const { ctx, canvas, stages } = this;
  const cw = canvas.width, ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  if (portrait) {
    // 地図を 出さない かわりの 背景
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#1d3b52');
    bg.addColorStop(1, '#0f2233');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
  }

  // アニメーション時間を更新
  this.animationTime += dt || 16;

  // クロスフェードアニメーションの更新
  if (this.crossfadeState.active) {
    this.crossfadeState.timer++;
    if (this.crossfadeState.timer >= this.crossfadeState.duration) {
      this.crossfadeState.active = false;
    }
  }

  // 背景画像をキャンバスの右半分に描画（クロスフェード対応）。たての 画面では 出さない
  const imageX = cw / 2;
  
  if (portrait) {
    // 地図なし
  } else if (this.crossfadeState.active) {
    // クロスフェード中
    const progress = this.crossfadeState.timer / this.crossfadeState.duration;
    const oldAlpha = 1 - progress;
    const newAlpha = progress;
    
    if (this.crossfadeState.oldImage) {
      ctx.save();
      ctx.globalAlpha = oldAlpha;
      ctx.drawImage(this.crossfadeState.oldImage, imageX, 0, cw / 2, ch);
      ctx.restore();
    }
    
    if (this.crossfadeState.newImage) {
      ctx.save();
      ctx.globalAlpha = newAlpha;
      ctx.drawImage(this.crossfadeState.newImage, imageX, 0, cw / 2, ch);
      ctx.restore();
    }
  } else {
    // 通常表示
    const grade = gameState.currentGrade ?? 0;
    const key = grade === 0 ? 'stageSelect0' : `stageSelect${grade}`;
    const bgImg = images[key] || images.stageSelect0;
    if (bgImg) {
      ctx.drawImage(bgImg, imageX, 0, cw / 2, ch);
    }
  }

  // 左側のステージリスト背景パネル
  const panelX = 10;
  const panelY = portrait ? 110 : 70;
  const panelW = portrait ? cw - 20 : cw / 2 - 20;
  const panelH = portrait ? 440 : ch - 150;
  this.drawPanelBackground(ctx, panelX, panelY, panelW, panelH, 'stone');

  drawEnhancedTabs(ctx, tabs, gameState.currentGrade, cw, this.animationTime, 'grade');


  // === 地方名と学年の見出し追加 ===
  if (gameState.currentGrade !== 0) {
    // 学年に対応する地方名を取得
    const getRegionByGrade = (grade) => {
      switch(grade) {
        case 1: return '北海道';
        case 2: return '東北地方';
        case 3: return '関東地方';
        case 4: return '中部地方';
        case 5: return '近畿地方';
        case 6: return '中国地方';
        case 11: return '四国地方';
        case 12: return '九州地方';
        default: return '';
      }
    };
    
    const regionName = getRegionByGrade(gameState.currentGrade);
    let headerText = regionName;
    if (gameState.currentGrade >= 1 && gameState.currentGrade <= 6) {
      const gradeText = `${gameState.currentGrade}年`;
      headerText = `${regionName}（${gradeText}）`;
    }

    // 見出しの背景とテキストを描画
    ctx.fillStyle = 'white';
    ctx.font = 'bold 24px "UDデジタル教科書体", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // テキストの幅を測定して背景を描画
    const textWidth = ctx.measureText(headerText).width;
    const textBgPadding = 12;
    const textBgX = panelX + panelW / 2 - textWidth / 2 - textBgPadding;
    const textBgY = panelY + 10;
    const textBgWidth = textWidth + textBgPadding * 2;
    const textBgHeight = 34;

    // 背景（半透明の黒）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(textBgX, textBgY, textBgWidth, textBgHeight);
    
    // 枠線
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(textBgX, textBgY, textBgWidth, textBgHeight);

    // テキスト（影付き）
    ctx.fillStyle = 'white';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 2;
    ctx.fillText(headerText, panelX + panelW / 2, panelY + 15);
    
    // 影をリセット
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  // 総復習モードと通常モードで分岐
  if (gameState.currentGrade === 0) {
    // 総復習モード専用UI
    
    // タイトル
    ctx.fillStyle = 'white';
    ctx.font = '24px "UDデジタル教科書体", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('総復習モード', panelX + panelW / 2, panelY + 20);

    // 説明文
    ctx.font = '14px "UDデジタル教科書体", sans-serif';
    ctx.fillStyle = '#ccc';
    ctx.fillText('あなたに最適なステージを自動選択します', panelX + panelW / 2, panelY + 55);

    // メインの復習ボタン
    const button = this.reviewChallengeButton;
    const isHovered = isMouseOverRect(this.mouseX, this.mouseY, button);
    
    // 点滅エフェクト
    const pulse = Math.sin(this.animationTime * 0.003) * 0.2 + 0.8;
    const buttonColor = `hsl(${120 + Math.sin(this.animationTime * 0.002) * 30}, 70%, ${50 + pulse * 10}%)`;
    
    this.drawRichButton(ctx, button.x, button.y, button.width, button.height, button.text, buttonColor, isHovered);

    // アイコン追加
    ctx.fillStyle = 'white';
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎯', button.x + 30, button.y + button.height / 2);
    // 統計情報パネル
    this.drawReviewStats(ctx);

  } else {
    // 通常モード（学年別ステージ選択）
    
    // ステージボタンの描画（リッチなデザイン版）
    if (this.stageButtons) {
      this.stageButtons.forEach(button => {
        const stage = button.stage;
        const isCleared = this.isStageCleared(stage.stageId);
        const isNext = false; // 自動点滅を無効化
        const isHovered = this.hoveredStage && this.hoveredStage.stageId === stage.stageId;

        // ボタンの色を決定
        let buttonColor = '#2980b9'; // デフォルト青
        if (isCleared) {
          buttonColor = '#27ae60'; // クリア済みは緑
        } else if (isNext) {
          buttonColor = '#e74c3c'; // 次に挑戦すべきは赤
        }

        // 選択中のボタンは目立つ色に変更
        const isSelected = this.selectedStage && this.selectedStage.stageId === stage.stageId;
        if (isSelected) {
          buttonColor = '#FF8C00'; // 選択中は鮮やかなオレンジ色
        }

                // リッチなボタンを描画
                this.drawRichButton(ctx, button.x, button.y, button.width, button.height, button.text, buttonColor, isHovered);

                // 未捕獲数バッジ（あと○体！）— ボタンの左側に表示（レビュー表記と重ならないように）
{
  const uncaught = this._getUncaughtCount(stage.stageId);
  const badgeX = button.x + 12;
  const badgeY = button.y + 5;
  this._drawUncaughtBadge(ctx, badgeX, badgeY, uncaught);
}
        
                // 追加情報の描画
                ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = '12px sans-serif';

        // 選択中のボタンには特別なマーク（チェックマーク）を表示
        if (isSelected) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '16px sans-serif';
          ctx.fillText('✓', button.x + 10, button.y + 5);
          ctx.font = 'bold 12px "UDデジタル教科書体", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('もういちど押すと しゅっぱつ', button.x + button.width / 2, button.y + button.height - 17);
        }

                // クリア状況（星アイコン）
                if (isCleared) {
                  ctx.fillStyle = '#FFD700';
                  ctx.font = '16px sans-serif';
                  ctx.fillText('⭐', button.x + button.width - 25, button.y + 5);
                }
        
                // レビュー解放バッジ（オレンジ）
                const reviewUnlocked = !!(gameState.stageReviewUnlocked && gameState.stageReviewUnlocked[stage.stageId]);
                if (reviewUnlocked) {
                  const bx = button.x + button.width - 62;
                  const by = button.y + 5;
                  const bw = 56;
                  const bh = 18;
                  ctx.fillStyle = 'rgba(255, 152, 0, 0.95)';
                  ctx.fillRect(bx, by, bw, bh);
                  ctx.strokeStyle = 'rgba(239, 108, 0, 1)';
                  ctx.lineWidth = 1;
                  ctx.strokeRect(bx, by, bw, bh);
                  ctx.fillStyle = '#fff';
                  ctx.font = '11px "UDデジタル教科書体", sans-serif';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText('レビュー', bx + bw / 2, by + bh / 2);
                }


        // 次に挑戦すべきステージの表示
        if (isNext) {
          ctx.fillStyle = '#FFD700';
          ctx.font = '10px sans-serif';
          ctx.fillText('NEXT!', button.x + button.width - 50, button.y + button.height - 15);
        }

                // 学年ボーナスのロック表示（鍵＋半透明）
        const isBonusId = /^bonus_g(\d+)$/i.test(stage.stageId) || /_bonus$/i.test(stage.stageId);
        if (isBonusId) {
          const g = stage.grade ?? (() => {
            const m = /^bonus_g(\d+)$/i.exec(stage.stageId);
            return m ? parseInt(m[1], 10) : null;
          })();
          const unlocked = g ? isBonusUnlocked(g) : false;
           if (!unlocked) {
             ctx.save();
             ctx.fillStyle = 'rgba(0,0,0,0.45)';
             ctx.fillRect(button.x, button.y, button.width, button.height);
             ctx.fillStyle = '#FFD700';
             ctx.font = `${Math.max(12, Math.floor(button.height * 0.4))}px sans-serif`;
             ctx.textAlign = 'left';
             ctx.textBaseline = 'middle';
             ctx.fillText('🔒', button.x + 10, button.y + button.height / 2);
             ctx.restore();
           }
         }
      });
    }

    // 各ステージのマーカーを動的に描画（ステータス別表示）。たての 画面は 地図が ないので 出さない
    if (gameState.currentGrade !== 0 && !portrait) {
      const nextStage = this.getNextStage();
      
      stages.forEach(stage => {
        if (!stage.pos) return;
        const { x, y } = stage.pos;
        const isCleared = this.isStageCleared(stage.stageId);
        const isNext = false; // 自動点滅を無効化
        const isSelected = this.selectedStage && this.selectedStage.stageId === stage.stageId;
        
        let markerImage = images.markerPref;
        let scale = 1;
        let alpha = 1;

        // ステータス別の表示
        if (isSelected) {
          // 選択中のステージ: より強い点滅アニメーション
          const pulse = Math.sin(this.animationTime * 0.01) * 0.5 + 0.5;
          scale = 1 + pulse * 0.3;
          alpha = 0.8 + pulse * 0.2;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.filter = 'hue-rotate(120deg) saturate(2) brightness(1.3)';
        } else if (isCleared) {
          // クリア済み: 金色のマーカー
          markerImage = images.markerCleared || images.markerPref;
          ctx.save();
          ctx.globalAlpha = 1;
          ctx.filter = 'hue-rotate(45deg) saturate(1.5) brightness(1.2)';
        } else if (isNext) {
          // 次に挑戦すべきステージ: 点滅アニメーション
          const pulse = Math.sin(this.animationTime * 0.005) * 0.3 + 0.7;
          scale = 1 + pulse * 0.2;
          alpha = pulse;
          ctx.save();
          ctx.globalAlpha = alpha;
        } else {
          // 未挑戦: 通常表示
          ctx.save();
          ctx.globalAlpha = 0.7;
        }

                // レビュー解放マーカー（小バッジ）
                const reviewUnlocked = !!(gameState.stageReviewUnlocked && gameState.stageReviewUnlocked[stage.stageId]);
                if (reviewUnlocked) {
                  ctx.save();
                  ctx.fillStyle = 'rgba(255,152,0,0.95)';
                  ctx.strokeStyle = 'rgba(239,108,0,1)';
                  ctx.lineWidth = 1;
                  const rW = 22, rH = 14;
                  ctx.fillRect(x - 2, y - rH - 6, rW, rH);
                  ctx.strokeRect(x - 2, y - rH - 6, rW, rH);
                  ctx.fillStyle = '#fff';
                  ctx.font = '10px sans-serif';
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  ctx.fillText('R', x + rW/2 - 2, y - rH/2 - 6);
                  ctx.restore();
                }
        if (markerImage) {
          const drawSize = MARKER_SIZE * scale;
          const offsetX = (drawSize - MARKER_SIZE) / 2;
          const offsetY = (drawSize - MARKER_SIZE) / 2;
          ctx.drawImage(markerImage, x - offsetX, y - offsetY, drawSize, drawSize);
        } else {
          ctx.fillStyle = isCleared ? '#FFD700' : (isNext ? '#FF6B35' : '#f00');
          const drawSize = MARKER_SIZE * scale;
          const offsetX = (drawSize - MARKER_SIZE) / 2;
          const offsetY = (drawSize - MARKER_SIZE) / 2;
          ctx.fillRect(x - offsetX, y - offsetY, drawSize, drawSize);
        }

        ctx.restore();
      });
    }
  }

  // フッターバーの描画
  this._drawFooterBar(ctx, cw, ch);

  // ツールチップの描画（総復習モード以外。たての 画面は 指なので 出さない）
  if (gameState.currentGrade !== 0 && !portrait) {
    this.drawTooltip(this.hoveredStage);
  }
  this._drawNotice(ctx, cw, ch);
},

  _showNotice(lines) {
    this.notice = lines;
    this.render();
  },

  _drawNotice(ctx, width, height) {
    if (!this.notice) return;
    const boxWidth = Math.min(width - 36, 560);
    const boxHeight = 86 + this.notice.length * 34;
    const left = (width - boxWidth) / 2;
    const top = (height - boxHeight) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(5, 22, 38, 0.75)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#183f55';
    ctx.fillRect(left, top, boxWidth, boxHeight);
    ctx.strokeStyle = '#8ed8e8';
    ctx.lineWidth = 3;
    ctx.strokeRect(left, top, boxWidth, boxHeight);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '20px "UDデジタル教科書体", sans-serif';
    this.notice.forEach((line, index) => {
      ctx.font = '20px "UDデジタル教科書体", sans-serif';
      if (ctx.measureText(line).width > boxWidth - 24) ctx.font = '16px "UDデジタル教科書体", sans-serif';
      ctx.fillText(line, width / 2, top + 31 + index * 34);
    });
    ctx.fillStyle = '#b8f4df';
    ctx.font = '18px "UDデジタル教科書体", sans-serif';
    ctx.fillText('タップして もどる', width / 2, top + boxHeight - 23);
    ctx.restore();
  },

  /** フッターバーとボタンの描画 */
  _drawFooterBar(ctx, canvasWidth, canvasHeight) {
    // フッターバーの背景を描画
    // たての 画面は 2段（layoutFooter）なので 下の 帯も 広げる
    const portraitBar = isPortraitCanvas(this.canvas);
    const footerBarX = portraitBar ? 0 : startX - 10;
    const footerBarY = portraitBar ? 554 : BUTTON_CONFIG.y - 10;
    const footerBarWidth = portraitBar ? canvasWidth : totalWidth + 20;
    const footerBarHeight = portraitBar ? canvasHeight - 554 : BUTTON_CONFIG.height + 20;
    
    // 半透明の背景
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(footerBarX, footerBarY, footerBarWidth, footerBarHeight);
    
    // 枠線
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(footerBarX, footerBarY, footerBarWidth, footerBarHeight);
    
    // 上部のハイライト（立体感）
    const gradientHeight = 15;
    const gradient = ctx.createLinearGradient(footerBarX, footerBarY, footerBarX, footerBarY + gradientHeight);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(footerBarX, footerBarY, footerBarWidth, gradientHeight);

    // ★★★ ホバー判定に練習ボタンを追加 ★★★
    const isBackHovered = isMouseOverRect(this.mouseX, this.mouseY, backButton);
    const isPracticeHovered = isMouseOverRect(this.mouseX, this.mouseY, practiceButton);
    const isQuizHovered = isMouseOverRect(this.mouseX, this.mouseY, quizButton);
    const isDexHovered = isMouseOverRect(this.mouseX, this.mouseY, dexButton);
    const isMonsterHovered = isMouseOverRect(this.mouseX, this.mouseY, monsterButton);
    const isProfileHovered = isMouseOverRect(this.mouseX, this.mouseY, profileButton);
    const isHouseHovered = isMouseOverRect(this.mouseX, this.mouseY, houseButton);

    // リッチボタンで描画
    this._drawRichFooterButton(ctx, backButton, '#808080', isBackHovered); // グレー系
    this._drawRichFooterButton(ctx, practiceButton, '#4CAF50', isPracticeHovered); // 緑系（練習用）
    // 力だめしは学年タブ（1〜6年）選択時のみ有効。無効時はグレー表示
    const quizEnabled = gameState.currentGrade >= 1 && gameState.currentGrade <= 6;
    this._drawRichFooterButton(ctx, quizButton, quizEnabled ? '#e67e22' : '#a0a0a0', quizEnabled && isQuizHovered); // 橙系（テスト用）
    this._drawRichFooterButton(ctx, dexButton, '#2980b9', isDexHovered);   // 青系
    this._drawRichFooterButton(ctx, monsterButton, '#2980b9', isMonsterHovered); // 青系
    this._drawRichFooterButton(ctx, houseButton, '#2f8f5b', isHouseHovered); // 緑系（ゴトモンの おうち）
    this._drawRichFooterButton(ctx, profileButton, '#2980b9', isProfileHovered); // 青系
  },

  /** フッター専用のリッチボタン描画（アイコン付き） */
  _drawRichFooterButton(ctx, button, baseColor, isHovered) {
    ctx.save();
    
    // ホバー時のスケールとカラー調整
    const scale = isHovered ? 1.02 : 1.0; // フッターボタンは控えめなスケール
    const hoverColor = isHovered ? this.lightenColor(baseColor, 15) : baseColor;
    
    let { x, y, width, height } = button;
    
    // ホバー時はボタンを中央基準で拡大
    if (isHovered) {
      const centerX = x + width / 2;
      const centerY = y + height / 2;
      const scaledWidth = width * scale;
      const scaledHeight = height * scale;
      x = centerX - scaledWidth / 2;
      y = centerY - scaledHeight / 2;
      width = scaledWidth;
      height = scaledHeight;
    }
    
    // 影を描画（少し下と右にオフセット）
    const shadowOffset = isHovered ? 3 : 2;
    const shadowOpacity = isHovered ? 0.4 : 0.3;
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowOpacity})`;
    ctx.fillRect(x + shadowOffset, y + shadowOffset, width, height);
    
    // グラデーション背景を作成
    const gradient = ctx.createLinearGradient(x, y, x, y + height);
    gradient.addColorStop(0, this.lightenColor(hoverColor, 20));
    gradient.addColorStop(1, this.darkenColor(hoverColor, 20));
    
    // ボタン本体を描画
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, width, height);
    
    // 枠線を描画
    ctx.strokeStyle = this.darkenColor(hoverColor, 30);
    ctx.lineWidth = isHovered ? 2 : 1;
    ctx.strokeRect(x, y, width, height);
    
    // 上部のハイライト（立体感を演出）
    const highlightGradient = ctx.createLinearGradient(x, y, x, y + height * 0.3);
    const highlightOpacity = isHovered ? 0.4 : 0.3;
    highlightGradient.addColorStop(0, `rgba(255, 255, 255, ${highlightOpacity})`);
    highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = highlightGradient;
    ctx.fillRect(x, y, width * 0.8, height * 0.3);
    
    // ホバー時の光るエフェクト
    if (isHovered) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1, y + 1, width - 2, height - 2);
    }
    
    // アイコンとテキストを描画
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // アイコンを左側に描画
    if (button.icon) {
      ctx.font = '16px sans-serif';
      ctx.fillText(button.icon, x + width * 0.25, y + height / 2);
    }
    
    // テキストを右側に描画
    ctx.font = '14px "UDデジタル教科書体", sans-serif';
    // 長い なまえ（プロフィール など）は ボタンに 収まる 大きさに 小さくする
    const room = button.icon ? width * 0.66 : width - 8, wide = ctx.measureText(button.text).width;
    if (wide > room) ctx.font = `${Math.max(10, Math.floor(14 * room / wide))}px "UDデジタル教科書体", sans-serif`;
    const textX = button.icon ? x + width * 0.65 : x + width / 2;
    ctx.fillText(button.text, textX, y + height / 2);
    
    ctx.restore();
  },

  /** 画面離脱時のクリーンアップ */
  exit() {
    this._lifecycle.deactivate();
    this.unregisterHandlers();
    restoreLandscapeCanvas(this.canvas); // ほかの 画面は 800×600 で 描く
    layoutFooter(false);
    // スライダー削除
    const bgmSlider = document.getElementById('bgmVolumeSlider');
    if (bgmSlider) bgmSlider.remove();
    const seSlider = document.getElementById('seVolumeSlider');
    if (seSlider) seSlider.remove();

    // 追加: トグル要素を削除
    if (this.cbToggle) {
      this.cbToggle.remove();
      this.cbToggle = null;
    }
    if (this.fontToggle) {
      this.fontToggle.remove();
      this.fontToggle = null;
    }

    this.canvas      = null;
    this.ctx         = null;
    this.backButton  = null;
    this.resetButton = null;
  },

  /** クリックイベント登録 */
  registerHandlers() {
    this._clickHandler = this.handleClick.bind(this);
    this._mousemoveHandler = this.handleMouseMove.bind(this);
    this.canvas.addEventListener('click', this._clickHandler);
    this.canvas.addEventListener('touchstart', this._clickHandler, { passive: false });
    this.canvas.addEventListener('mousemove', this._mousemoveHandler);
  },

  /** クリックイベント解除 */
  unregisterHandlers() {
    this.canvas.removeEventListener('click', this._clickHandler);
    this.canvas.removeEventListener('touchstart', this._clickHandler);
    this.canvas.removeEventListener('mousemove', this._mousemoveHandler);
  },

  /** クリック処理 */
  handleClick(e) {
    // モバイルの二重発火ガード
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (e.type === 'touchstart') {
      this._lastTouchTime = now;
      if (e.cancelable) e.preventDefault();
    } else if (e.type === 'click') {
      if (this._lastTouchTime && (now - this._lastTouchTime) < 700) return;
    }
    // 統一された座標変換を使用
    const coords = getGameCoordinates(e, this.canvas);
    if (!isValidCoordinates(coords)) {
      return false; // 黒帯エリアのクリックは無視
    }
    
    const x = coords.x;
    const y = coords.y;
    if (this.notice) { this.notice = null; publish('playSE', 'cancel'); return; }

    // タブクリック判定（たての 画面は 2段）
    const portrait = isPortraitCanvas(this.canvas);
    layoutFooter(portrait);
    const idx = tabIndexAt(x, y, tabs.length, this.canvas.width, portrait ? 2 : 1);
    if (idx >= 0) {
      const tab = tabs[idx];
      if (tab) {
        const oldGrade = gameState.currentGrade;

        // ← 追加: 四国/九州の未解放ブロック
        if ((tab.grade === 11 || tab.grade === 12) && !this.isRegionUnlocked(tab.grade)) {
          publish('playSE', 'cancel');
          this._showNotice(tab.grade === 11
            ? ['四国は この先に あるよ', '1〜6年の ステージを クリアすると ひらくよ']
            : ['九州は この先に あるよ', '1〜11年の ステージを クリアすると ひらくよ']);
          return;
        }

        gameState.currentGrade = tab.grade;
        // クロスフェードアニメーションを開始
        this.startCrossfade(oldGrade, tab.grade);
        
        this.updateStageList(); // ここでボタンリストも更新される
        publish('playSE', 'decide');
      }
      return;
    }

    // 総復習モードの場合の特別処理
    if (gameState.currentGrade === 0) {
      // 「今日の復習に挑戦！」ボタンのクリック判定
      const button = this.reviewChallengeButton;
      if (isMouseOverRect(x, y, button)) {
        publish('playSE','decide');
        // 0件でも復習画面の「きょうの分はおわり」へ進める。
        // 未解放の学年ボーナスを復習の代わりに起動しない。
        publish('changeScreen','reviewStage');
        return;
      }
    } else {
      // 通常モード（学年別）の処理
      
      for (const button of this.stageButtons) {
        if (isMouseOverRect(x, y, button)) {
          publish('playSE', 'decide');
          
          // すでに選択中のステージをクリックした場合は遷移
          if (this.selectedStage && this.selectedStage.stageId === button.stage.stageId) {
            const targetId = button.id;
            const isBonusId = /^bonus_g(\d+)$/i.test(targetId) || /_bonus$/i.test(targetId);
            if (isBonusId) {
              const g = button.stage?.grade ?? (() => {
                const m = /^bonus_g(\d+)$/i.exec(targetId);
                return m ? parseInt(m[1], 10) : null;
              })();
              if (!g || !isBonusUnlocked(g)) {
                 publish('playSE', 'cancel');
                 this._showNotice(['学年の ボーナスは この先に あるよ', 'この学年の ステージを クリアして', '漢字を マスターすると ひらくよ']);
                 return;
               }
             }
             gameState.currentStageId = targetId;
             resetStageProgress(targetId);
             publish('changeScreen', 'stageLoading');
          } else {
            // 1回目のクリック: ステージを選択状態にする
            this.selectedStage = button.stage;
          }
          return;
        }
      }

      // 各ステージマーカーのクリック判定（1回目は選択、2回目で遷移）。たての 画面は 地図が ない
      if (gameState.currentGrade !== 0 && !portrait) {
        for (const stage of this.stages) {
          if (stage.pos) {
            const { x: markerX, y: markerY } = stage.pos;
            if (x >= markerX - MARKER_SIZE/2 && x <= markerX + MARKER_SIZE/2 && 
                y >= markerY - MARKER_SIZE/2 && y <= markerY + MARKER_SIZE/2) {
              publish('playSE', 'decide');
              if (this.selectedStage && this.selectedStage.stageId === stage.stageId) {
                const targetId = stage.stageId;
                const isBonusId = /^bonus_g(\d+)$/i.test(targetId) || /_bonus$/i.test(targetId);
                if (isBonusId) {
                  const g = stage.grade ?? (() => {
                    const m = /^bonus_g(\d+)$/i.exec(targetId);
                    return m ? parseInt(m[1], 10) : null;
                  })();
                  if (!g || !isBonusUnlocked(g)) {
                     publish('playSE', 'cancel');
                     this._showNotice(['学年の ボーナスは この先に あるよ', 'この学年の ステージを クリアすると ひらくよ']);
                     return;
                   }
                 }
                 gameState.currentStageId = targetId;
                 resetStageProgress(targetId);
                 publish('changeScreen', 'stageLoading');
              } else {
                this.selectedStage = stage;
              }
              return;
            }
          }
        }
      }
    }

    // 「もどる」ボタン
    if (isMouseOverRect(x, y, backButton)) {
      publish('playSE', 'decide');
      // 地方の地図は通らなくなったので（courseSelectScreen の 日本編 → ここ）、冒険先の選択へ戻る
      publish('changeScreen', 'courseSelect');
      return;
    }

    // ★★★ 練習ボタンのクリック処理を追加 ★★★
    if (isMouseOverRect(x, y, practiceButton)) {
      publish('playSE', 'decide');
      this._startPracticeMode();
      return;
    }

    // 力だめし（学年まとめテスト）ボタン
    if (isMouseOverRect(x, y, quizButton)) {
      if (gameState.currentGrade >= 1 && gameState.currentGrade <= 6) {
        publish('playSE', 'decide');
        publish('changeScreen', 'gradeQuiz');
      } else {
        publish('playSE', 'cancel'); // 学年タブ未選択（総復習・四国九州）では無効
      }
      return;
    }

    // 漢字図鑑ボタン
    if (isMouseOverRect(x, y, dexButton)) {
      publish('playSE', 'decide');
      publish('changeScreen', 'kanjiDex');
      return;
    }

    // モンスターデックスボタン
    if (isMouseOverRect(x, y, monsterButton)) {
      publish('playSE', 'decide');
      publish('changeScreen', 'monsterDex');
      return;
    }

    // ゴトモンの おうち
    if (isMouseOverRect(x, y, houseButton)) {
      publish('playSE', 'decide');
      openGotomonHouse();
      return;
    }

    // プロフィール/称号ボタン
    if (isMouseOverRect(x, y, profileButton)) {
      publish('playSE', 'decide');
      publish('changeScreen', 'profile');
      return;
    }
  },

  // ★★★ マスターモード開始処理を追加 ★★★
  /**
   * マスターモードを開始する
   */
  _startPracticeMode() {
    // 選択されたステージがある場合はそのステージで練習
    if (this.selectedStage) {
      console.log('🎯 マスターモード開始:', this.selectedStage.stageId);
      gameState.currentStageId = this.selectedStage.stageId;
      gameState.gameMode = 'practice';
      publish('changeScreen', 'practiceBattle');
    } 
    // 総復習モードの場合は推奨ステージで練習
    else if (gameState.currentGrade === 0) {
      const recommendedStage = this.selectReviewStage();
      if (recommendedStage) {
        console.log('🎯 総復習モード練習開始:', recommendedStage.stageId);
        gameState.currentStageId = recommendedStage.stageId;
        gameState.gameMode = 'practice';
        publish('changeScreen', 'practiceBattle');
      } else {
        this._showNotice(['いまは すすめる ステージが ないよ', 'ほかの 学年も のぞいてみよう']);
      }
    }
    // ステージが選択されていない場合
    else {
      this._showNotice(['れんしゅうしたい ステージを えらんでね']);
    }
  },
  
  render() {
    this.update(0);
  }
};

export default stageSelectScreenState;

// 追加: FSM 一貫化のため描画エントリポイントを alias
stageSelectScreenState.render = function() {
  this.update(0);
};

