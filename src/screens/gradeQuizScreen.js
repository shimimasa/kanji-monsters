import { publish } from '../core/eventBus.js';
import { getKanjiByGrade, getKanjiById, getEnemiesByGrade, stageData } from '../loaders/dataLoader.js';
import { loadMonsterImage, loadBgImage } from '../loaders/assetsLoader.js';
import { gameState, beginQuestion, saveGameData } from '../core/gameState.js';
import { drawStoneButton, drawGauge, isMouseOverRect } from '../ui/uiRenderer.js';
import { drawRoundedRect } from '../ui/canvasUtils.js';
import { toHiragana, getReadings, findNearMiss, getNearMissLines } from '../utils/readings.js';
import { getGameCoordinates, isValidCoordinates, gameToScreenCoordinates } from '../utils/coordinateUtils.js';
import { bindInputSubmission, classifyReadingAnswer } from '../core/answerSubmission.js';
import { commitLearningOutcome } from '../core/learningOutcome.js';
import { createScreenLifecycle } from '../core/screenLifecycle.js';
import { getQuizResultSummary } from '../core/learningPresentation.js';
import ReviewQueue from '../models/reviewQueue.js';
import { getLearningControls, drawLearningButton, placeLearningInput } from '../ui/learningControls.js';
import { syncPortraitCanvas, restoreLandscapeCanvas, isPortraitCanvas, placePortraitInput, PORTRAIT } from './battle/portraitLayout.js';

// 読みの正規化・取得は共通実装を使用（配列/文字列データ両対応）

const BTN = {
  back:   { x: 20, y: 20, w: 120, h: 36, label: 'ステージ選択' },
  again:  { x: 200, y: 480, w: 120, h: 40, label: 'もう一度' },
  review: { x: 340, y: 480, w: 120, h: 40, label: '復習に挑戦' },
  select: { x: 480, y: 480, w: 140, h: 40, label: 'ステージ選択へ' },
};

// モンスターパネル（画面右側。漢字パネルとは canvasUtils.drawRoundedRect で角丸に揃える）
const MONSTER_PANEL = { x: 560, y: 90, w: 220, h: 170 };
// 漢字パネル（中央）。他のバトル画面と違い出題は1体固定なので、位置は固定値でよい
const KANJI_BOX = { centerX: 380, centerY: 300, w: 200, h: 200 };

function drawWrappedResultText(ctx, text, centerX, startY, maxWidth, lineHeight) {
  let line = '', y = startY;
  for (const char of text) {
    if (line && ctx.measureText(line + char).width > maxWidth && !'、。」）'.includes(char)) {
      ctx.fillText(line, centerX, y);
      y += lineHeight;
      line = '';
    }
    line += char;
  }
  if (line) {
    ctx.fillText(line, centerX, y);
    y += lineHeight;
  }
  return y;
}

const gradeQuizScreen = {
  canvas: null,
  ctx: null,
  inputEl: null,
  _keydownHandler: null,
  _clickHandler: null,
  _resizeHandler: null,
  _kanapadLayoutHandler: null,
  _lifecycle: createScreenLifecycle(),
  _answerSubmission: null,
  getControls() {
    const controls = getLearningControls(this.canvas);
    if (isPortraitCanvas(this.canvas)) {
      // スマホを たてに 持った時（480×680）: もどるは 左上、モンスターは 上、漢字は まん中、
      // こたえる（おわった時は 復習予定に応じて 2〜3個の ボタン）は いちばん下
      const h = controls.submit.h, y = PORTRAIT.H - h - 12;
      Object.assign(BTN.back, controls.back, { x: 10, y: 10, w: 130, h: Math.max(controls.back.h, 50) });
      [['again', 10], ['review', 166], ['select', 322]].forEach(([key, x]) => Object.assign(BTN[key], { x, y, w: 148, h }));
      if (this.phase === 'result' && !this.hasDueReviews) {
        BTN.again.x = 80;
        BTN.select.x = 252;
      }
      Object.assign(MONSTER_PANEL, { x: 130, y: 76, w: 220, h: 160 });
      Object.assign(KANJI_BOX, { centerX: 240, centerY: 340, w: 180, h: 180 });
      controls.submit = { ...controls.submit, x: 10, y, w: 460, h };
      controls.portrait = true;
      return controls;
    }
    Object.assign(MONSTER_PANEL, { x: 560, y: 90, w: 220, h: 170 });
    Object.assign(KANJI_BOX, { centerX: 380, w: 200, h: 200 });
    Object.assign(BTN.back, controls.back);
    if (controls.compact) {
      for (const [key, source] of [['again','attack'],['review','heal'],['select','hint']]) {
        const label = BTN[key].label;
        Object.assign(BTN[key], controls[source], {label, y: controls.submit.y});
      }
      if (this.phase === 'result' && !this.hasDueReviews) {
        BTN.again.x = 145;
        BTN.select.x = 415;
      }
    } else {
      Object.assign(BTN.again, { x: 150, y: 480, w: 150, h: 52 });
      Object.assign(BTN.review, { x: 325, y: 480, w: 150, h: 52 });
      Object.assign(BTN.select, { x: 500, y: 480, w: 170, h: 52 });
      if (this.phase === 'result' && !this.hasDueReviews) {
        BTN.again.x = 225;
        BTN.select.x = 405;
      }
    }
    controls.submit.y = controls.compact ? controls.submit.y : 480;
    KANJI_BOX.centerY = 220;
    return controls;
  },

  // パラメータ
  grade: 0,
  numQuestions: 10,

  // 進行状態
  pool: [],
  order: [],
  index: 0,
  current: null,
  feedback: '',
  feedbackColor: 'white',
  locked: false,        // フィードバック表示中は次の解答を受け付けない
  _advanceTimer: null,
  phase: 'quiz', // 'quiz' | 'result'
  hasDueReviews: false,
  stats: {
    correct: 0,
    wrong: 0,
    answers: [], // { id, ok, userAnswer, correctReadings }
  },

  // 見た目だけの「モンスター」。実際の攻撃判定やダメージ計算はせず、
  // 残り問題数に応じてHPゲージが減っていく進捗演出として使う。
  enemy: null,
  enemyImg: null,
  // 単色の背景だと寂しいので、学年のステージからランダムに1枚借りる
  stageBgImage: null,

  enter(arg) {
    this._lifecycle.activate();
    // Canvas 取得（引数 or DOM）
    const isCanvasArg = arg && typeof arg.getContext === 'function';
    this.canvas = isCanvasArg ? arg : document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');

    // パラメータ（props）を解釈
    const props = (!isCanvasArg && arg && typeof arg === 'object') ? arg : {};
    this.grade = Number(props.grade ?? gameState.currentGrade ?? 0);
    this.numQuestions = Number(props.numQuestions ?? 10);

    // プール作成
    this.pool = getKanjiByGrade(this.grade) || [];
    if (!this.pool || this.pool.length < 3) {
      // 学年データが極端に少ない場合は中止して戻る
      publish('changeScreen', 'stageSelect');
      return;
    }

    // 出題順をランダムに（重複なし）
    const shuffled = [...this.pool].sort(() => Math.random() - 0.5);
    this.order = shuffled.slice(0, Math.min(this.numQuestions, shuffled.length)).map(k => k.id);
    this.index = 0;
    this.stats = { correct: 0, wrong: 0, answers: [] };
    this.phase = 'quiz';
    this.hasDueReviews = false;
    this.locked = false;
    if (this._advanceTimer) { clearTimeout(this._advanceTimer); this._advanceTimer = null; }
    this._loadCurrent();

    // モンスターは見た目の演出用に1体だけ選ぶ（学年に敵がいなければ表示しない）
    this.enemy = null;
    this.enemyImg = null;
    try {
      const enemyPool = getEnemiesByGrade(this.grade);
      if (enemyPool.length > 0) {
        this.enemy = enemyPool[Math.floor(Math.random() * enemyPool.length)];
        loadMonsterImage(this.enemy).then(this._lifecycle.guard(img => { this.enemyImg = img; })).catch(() => {});
      }
    } catch {}

    // 背景も単色だと寂しいので、学年のステージ背景から1枚ランダムに借りる。
    // ステージ選択とは無関係な演出用途なので、選んだステージ自体は覚えておかない
    this.stageBgImage = null;
    try {
      const stageCandidates = stageData.filter(s => s && s.grade === this.grade && !/^bonus_/i.test(String(s.stageId || '')));
      if (stageCandidates.length > 0) {
        const pickedStage = stageCandidates[Math.floor(Math.random() * stageCandidates.length)];
        loadBgImage(pickedStage.stageId).then(this._lifecycle.guard(img => { this.stageBgImage = img; })).catch(() => {});
      }
    } catch {}

    // 入力欄
    this.inputEl = document.getElementById('kanjiInput');
    if (this.inputEl) {
      this.inputEl.style.display = 'block';
      this.inputEl.value = '';
      this._answerSubmission = bindInputSubmission(this.inputEl, value => this._checkAnswer(value));
    }

    // 画面固定（vh-lock）を有効化。canvas がパッドの高さぶん縮む仕組み
    // （index.html の #gameCanvas.vh-lock）は他のバトル画面と共通で使う。
    // これが無いと、他の画面と違って canvas がアスペクト比を保たず伸び縮みし、
    // 入力欄も静的な座標に取り残されて画面が崩れて見える。
    this._lifecycle.requestAnimationFrame(() => {
      document.documentElement.classList.add('vh-lock');
      document.body.classList.add('vh-lock');
      if (this.canvas) this.canvas.classList.add('vh-lock');
      this._adjustInputPosition();
    });
    this._resizeHandler = () => this._adjustInputPosition();
    window.addEventListener('resize', this._resizeHandler);
    // 50音パッドの出し入れで canvas の高さが変わった時も、入力欄を追従させる
    this._kanapadLayoutHandler = () => this._adjustInputPosition();
    window.addEventListener('kanapad:layout', this._kanapadLayoutHandler);

    // クリック（戻る/リザルト操作）
    // 座標変換は他のバトル画面と同じ共通実装（object-fit:contain の黒帯を除いて計算する）を使う
    this._clickHandler = e => {
      const coords = getGameCoordinates(e, this.canvas);
      if (!isValidCoordinates(coords)) return; // 黒帯エリアのクリックは無視
      const { x, y } = coords;
      const controls = this.getControls();
      if (isMouseOverRect(x, y, BTN.back)) {
        publish('changeScreen', 'stageSelect');
        return;
      }
      if (this.phase === 'result') {
        if (isMouseOverRect(x, y, BTN.again)) {
          // NOTE: publish(event, payload) は第3引数を捨てるため、以前は grade も
          // numQuestions も渡らず、enter() が gameState.currentGrade（多くの場合 0）に
          // フォールバックして、そのまま ステージ選択へ戻されていた。
          // changeScreen の正規化が対応している [name, props] 形式で渡す。
          publish('changeScreen', ['gradeQuiz', { grade: this.grade, numQuestions: this.numQuestions }]);
          return;
        }
        if (this.hasDueReviews && isMouseOverRect(x, y, BTN.review)) {
          // きょう読む予定の字がある時だけ復習へ
          publish('changeScreen', 'reviewStage');
          return;
        }
        if (isMouseOverRect(x, y, BTN.select)) {
          publish('changeScreen', 'stageSelect');
          return;
        }
      }
      if (this.phase === 'quiz' && isMouseOverRect(x,y,controls.submit)) {
        this._answerSubmission?.submit(this.inputEl.value,e);
      }
    };
    this.canvas.addEventListener('click', this._clickHandler);
  },

  /**
   * 入力欄を漢字パネルの直下に、canvas の実表示サイズに合わせて配置する。
   * 他のバトル画面（battleScreen.js の _adjustInputPosition）と同じ考え方の簡易版。
   * canvas の内部解像度は 800x600 固定で、CSS 表示サイズは vh-lock と
   * 50音パッドの開閉で変わるため、都度 getBoundingClientRect() から計算し直す。
   */
  _adjustInputPosition() {
    if (!this.canvas || !this.inputEl) return;
    // 結果画面では入力欄そのものを隠すので、ここで !important の display:block を
    // 立て直してしまわないよう抜ける（resize や 50音パッドの開閉はどの phase でも起こる）
    if (this.phase !== 'quiz') return;
    const controls = this.getControls();
    if (controls.portrait) {
      placePortraitInput(this.canvas, this.inputEl, controls.submit.y); // たての 画面: こたえる の すぐ上、右に「たんまつで書く」
      return;
    }
    if (this.inputEl.dataset) delete this.inputEl.dataset.toggleSide;
    placeLearningInput(this.canvas, this.inputEl, controls);
  },

  _loadCurrent() {
    const id = this.order[this.index];
    const data = getKanjiById(id);
    this.current = data ? { _recordQuestion: beginQuestion('quiz'), ...data, readings: getReadings(data) } : null;
    this.feedback = '';
    this.feedbackColor = 'white';
    this.nearMissCount = 0; // 「おしい」の回数は問題ごとに数え直す
    this._answerSubmission?.unlock?.();
  },

  _checkAnswer(raw) {
    if (!this.current || this.locked) return false;
    const assessment = classifyReadingAnswer(raw, this.current.readings);
    if (assessment.kind === 'blank') return false;
    const user = assessment.normalized;
    const ok = assessment.kind === 'correct';

    // 読めているのに書き方だけずれた入力は、力だめしでも「よめなかった」に数えない。
    // 記録も残さず、同じ問題のまま書き直させる。
    if (!ok) {
      const nearMiss = assessment.nearMiss;
      if (assessment.kind === 'near-miss') {
        publish('playSE', 'nearMiss');
        this.nearMissCount = (this.nearMissCount || 0) + 1;
        this.feedback = getNearMissLines(nearMiss, this.nearMissCount).join('  ');
        this.feedbackColor = '#5bc0de'; // 読みちがいの琥珀とは分ける
        if (this.inputEl) this.inputEl.value = '';
        return false;
      }
    }

    // Save first: a failed attempt must leave the same question and counters.
    if (!commitLearningOutcome(this.current.id, ok, { question: this.current._recordQuestion, source:'quiz', reading: user, hintLevel: 0, answerRevealed: this.nearMissCount >= 2 }).ok) {
      this.feedback = 'ほぞんできませんでした。もう一度こたえてね。';
      this.feedbackColor = '#f1c40f';
      return false;
    }
    // フィードバック・記録
    this.feedback = ok ? 'せいかい！' : `おしい！ こたえは「${this.current.readings.join('、')}」`;
    // 読みちがいは責めない中立色（琥珀）。赤 #e74c3c は使わない
    this.feedbackColor = ok ? '#2ecc71' : '#f1c40f';
    this.stats[ok ? 'correct' : 'wrong']++;
    this.stats.answers.push({
      id: this.current.id,
      ok,
      userAnswer: user,
      correctReadings: this.current.readings,
      support: this.nearMissCount >= 2 ? 'revealed' : 'independent',
    });
    // 学習記録（正史）へ加算し、不正解は復習キューへ

    // フィードバックを1秒見せてから次へ進む。
    // 以前はここで同期的に _loadCurrent() を呼んでいたため、直前に入れた
    // this.feedback が1フレームも描画されず、答えても無反応に見えていた。
    this.locked = true;
    if (this.inputEl) this.inputEl.value = '';
    this._advanceTimer = this._lifecycle.setTimeout(() => {
      this._advanceTimer = null;
      this.locked = false;
      this.index++;
      if (this.index >= this.order.length) {
        // 終了
        this.phase = 'result';
        this.hasDueReviews = ReviewQueue.size() > 0;
        // 入力欄は隠す（_adjustInputPosition が !important で block を立てているため、
        // 同じ強さで上書きしないと隠れない）
        if (this.inputEl) this.inputEl.style.setProperty('display', 'none', 'important');
        // NOTE: recordKanjiAnswer はメモリ上の学習記録を増やすだけで、保存は
        // 既存のセーブ契機に相乗りする設計。力だめしにはその契機が無く、
        // 結果画面で閉じると1回分まるごと消えていたのでここで確定させる。
        try { saveGameData(); } catch {}
        return;
      }
      this._loadCurrent();
    }, 1000);
    return true;
  },

  update(dt) {
    const { ctx, canvas } = this;
    if (!ctx) return;
    syncPortraitCanvas(canvas); // スマホを たてに 持った時は 480×680（screens/battle/portraitLayout.js）
    const controls = this.getControls();
    this._adjustInputPosition();
    // 背景。単色だと寂しいので学年のステージ画像を敷き、白文字が沈まないよう
    // 元の紺色を半透明で重ねる（パネル類は元々この紺色を前提にした薄いデザインのため）
    if (this.stageBgImage) {
      ctx.drawImage(this.stageBgImage, 0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(30, 60, 114, 0.55)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = '#1e3c72';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // タイトル
    ctx.fillStyle = 'white';
    ctx.font = '24px "UDデジタル教科書体",sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`学年まとめテスト（${this.grade}年）`, controls.portrait ? 150 : (controls.compact ? 310 : 170), controls.portrait ? 24 : 35);

    // 戻るボタン
    drawLearningButton(ctx, BTN.back, controls.scale);

    if (this.phase === 'quiz') {
      // 進捗
      ctx.fillStyle = 'white';
      ctx.font = '18px "UDデジタル教科書体",sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`Q ${Math.min(this.index + 1, this.order.length)} / ${this.order.length}`, 20, controls.portrait ? 84 : 110);

      this._drawMonster(ctx);

      // 中央の漢字パネル
      const { centerX: x, centerY: y, w, h } = KANJI_BOX;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      drawRoundedRect(ctx, x - w / 2, y - h / 2, w, h, 12);
      ctx.fill();
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, x - w / 2, y - h / 2, w, h, 12);
      ctx.stroke();

      // 漢字本体
      ctx.fillStyle = 'white';
      ctx.font = '110px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.current?.kanji || '？', x, y);

      // フィードバック
      if (this.feedback) {
        ctx.fillStyle = this.feedbackColor;
        ctx.font = `${Math.max(20,16/controls.scale)}px "UDデジタル教科書体",sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        (this.feedback.match(/.{1,22}/gu)||[]).forEach((line,i)=>ctx.fillText(line, x, y + h / 2 + 16 + i*34));
      }
      drawLearningButton(ctx, controls.submit, controls.scale);
    } else {
      // リザルト画面
      const centerX = canvas.width / 2;
      const portrait = controls.portrait;
      const panel = portrait ? { x: 16, y: 104, w: 448, h: 360 } : { x: 112, y: 102, w: 576, h: 320 };
      ctx.fillStyle = 'rgba(13, 38, 68, 0.84)';
      drawRoundedRect(ctx, panel.x, panel.y, panel.w, panel.h, 18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'white';
      ctx.font = `${portrait ? 28 : 24}px "UDデジタル教科書体",sans-serif`;
      ctx.fillText('テスト結果', centerX, portrait ? 126 : 122);

      const summary = getQuizResultSummary(this.stats.answers, this.order.length);
      const total = summary.total;
      const correct = summary.correctInputs;
      // 合否ではなく到達度で伝える。届いていない時も「あと何問で届くか」と
      // 上向きに数え、「不合格」に相当する表示は出さない
      const need = Math.ceil(total * 0.8);
      const reached = correct >= need;
      ctx.font = `${portrait ? 25 : 20}px "UDデジタル教科書体",sans-serif`;
      ctx.fillStyle = reached ? '#2ecc71' : '#f1c40f';
      ctx.fillText(`今回の正解入力: ${correct} / ${total}`, centerX, portrait ? 172 : 161);

      ctx.font = `${portrait ? 22 : 18}px "UDデジタル教科書体",sans-serif`;
      const lineHeight = portrait ? 31 : 27;
      const maxWidth = panel.w - 32;
      let textY = portrait ? 214 : 198;
      textY = drawWrappedResultText(ctx, reached ? '今回の問題、よく取り組んだね！' : `今回の問題で あと${need - correct}もん！`, centerX, textY, maxWidth, lineHeight) + 10;

      ctx.fillStyle = 'white';
      textY = drawWrappedResultText(ctx, `ヒントなしで正解入力: ${summary.independentCorrect}もん`, centerX, textY, maxWidth, lineHeight) + 10;
      const examples = summary.independentKanjiIds.map(id => getKanjiById(id)?.kanji).filter(Boolean);
      if (examples.length) textY = drawWrappedResultText(ctx, `今回じぶんで答えた字: ${examples.join('・')}`, centerX, textY, maxWidth, lineHeight) + 10;
      // 読みを確かめた字だけが次の復習に入る。全部じぶんで読めた時には案内しない。
      if (this.stats.answers.some(answer => !answer.ok || answer.support === 'revealed')) {
        drawWrappedResultText(ctx, 'あとで もう一度よむ字は「つぎのふくしゅう」に いれたよ', centerX, textY, maxWidth, lineHeight);
      }

      // ボタン
      drawLearningButton(ctx, BTN.again, controls.scale);
      if (this.hasDueReviews) drawLearningButton(ctx, BTN.review, controls.scale);
      drawLearningButton(ctx, BTN.select, controls.scale);
    }
  },

  /**
   * 見た目だけのモンスターパネル。実際に攻撃コマンドは無く、
   * 「あと何問か」を HP ゲージとして重ねているだけの進捗演出。
   */
  _drawMonster(ctx) {
    const { x, y, w, h } = MONSTER_PANEL;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, x, y, w, h, 10);
    ctx.stroke();

    ctx.fillStyle = 'white';
    ctx.font = '15px "UDデジタル教科書体",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(this.enemy?.name || 'モンスター', x + w / 2, y + 8);

    // 残り問題数をHPゲージとして見せる（0問なら空、開始時は満タン）
    const remaining = Math.max(0, this.order.length - this.index);
    const hpRatio = this.order.length > 0 ? remaining / this.order.length : 0;
    drawGauge(ctx, x + 14, y + 32, w - 28, 14, hpRatio, '#e74c3c');

    if (this.enemyImg) {
      const imgW = 150, imgH = 108;
      ctx.drawImage(this.enemyImg, x + (w - imgW) / 2, y + 54, imgW, imgH);
    }
  },

  exit() {
    this._lifecycle.deactivate();
    // 画面を離れた後にタイマーが発火して、片付け済みの参照を触らないようにする
    if (this._advanceTimer) { clearTimeout(this._advanceTimer); this._advanceTimer = null; }
    this.locked = false;
    // 途中でやめた場合も、そこまでの学習記録を残す
    try { saveGameData(); } catch {}
    this._answerSubmission?.dispose?.();
    this._answerSubmission = null;
    if (this.inputEl) {
      if (this._keydownHandler) this.inputEl.removeEventListener('keydown', this._keydownHandler);
      this.inputEl.style.setProperty('display', 'none', 'important');
    }
    if (this.canvas && this._clickHandler) {
      this.canvas.removeEventListener('click', this._clickHandler);
    }
    if (this._resizeHandler) { window.removeEventListener('resize', this._resizeHandler); this._resizeHandler = null; }
    if (this._kanapadLayoutHandler) { window.removeEventListener('kanapad:layout', this._kanapadLayoutHandler); this._kanapadLayoutHandler = null; }

    // 画面固定（vh-lock）を無効化（次画面の表示前に解除。他画面と同じ作法）
    const cvs = this.canvas;
    restoreLandscapeCanvas(cvs); // ほかの 画面は 800×600 で 描く
    if (this.inputEl) delete this.inputEl.dataset.toggleSide;
    {
      document.documentElement.classList.remove('vh-lock');
      document.body.classList.remove('vh-lock');
      if (cvs) cvs.classList.remove('vh-lock');
      }

    // 参照クリア
    this.canvas = this.ctx = this.inputEl = null;
    this._keydownHandler = this._clickHandler = null;
    this.enemy = null;
    this.enemyImg = null;
  },
};

export default gradeQuizScreen;
