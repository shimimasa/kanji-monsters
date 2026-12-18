import { createArcadeFrame } from '../arcade/arcadeKit.js';
import { castAt } from '../gotomonCast.js';
import { miniGameGotomonFor } from '../miniGameGotomonCatalog.js';
import { DIAL_MINUTES, hourOf, minuteOf, normalizeMinutes, readingSteps, timeText } from './clockContent.js';

const SVG = 'http://www.w3.org/2000/svg';
const LONG = '#1f6fd1', SHORT = '#e0483e';

const CSS = `
#gotomonClockScreen .ya-field{background:radial-gradient(circle at 50% 55%,#fff8e6 0 38%,#ffe9bd 62%,#f6cf8a)}
#gotomonClockScreen .ck-stage{position:absolute;inset:56px 2% 6px;display:flex;align-items:center;justify-content:center}
#gotomonClockScreen .ck-clock{height:100%;max-width:100%;aspect-ratio:1;touch-action:none;cursor:grab;outline:none;border-radius:50%}
#gotomonClockScreen .ck-clock:focus-visible{box-shadow:0 0 0 5px #ffb703}
#gotomonClockScreen .ck-clock[data-kind=read]{cursor:default}
#gotomonClockScreen .ck-clock[data-dragging=true]{cursor:grabbing}
#gotomonClockScreen .ck-keeper{position:absolute;left:2%;bottom:4px;display:flex;flex-direction:column;align-items:center;gap:2px;color:#6b4a12;font-size:12px;font-weight:900;pointer-events:none}
#gotomonClockScreen .ck-keeper img{width:clamp(48px,9vh,84px);height:clamp(48px,9vh,84px);object-fit:contain;filter:drop-shadow(0 3px 2px #0003)}
#gotomonClockScreen .ck-keeper[data-cheer=true] img{animation:ck-hop .6s ease-out 2}
#gotomonClockScreen .ck-dock{display:flex;flex-direction:column;gap:8px;color:#fff}
#gotomonClockScreen .ck-ask{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;background:#fff8ea;color:#3a2a10}
#gotomonClockScreen .ck-ask img{width:56px;height:56px;flex:none;object-fit:contain}
#gotomonClockScreen .ck-ask[data-cheer=true] img{animation:ck-hop .6s ease-out 2}
#gotomonClockScreen .ck-ask p{margin:0;font-size:clamp(16px,2.2vw,20px);font-weight:800;line-height:1.35}
#gotomonClockScreen .ck-ask small{display:block;font-size:13px;font-weight:700;color:#7a5a20}
#gotomonClockScreen .ck-goal{margin:0;text-align:center;font-size:clamp(18px,2.6vw,24px);font-weight:900;line-height:1.3}
#gotomonClockScreen .ck-goal b{display:inline-block;margin:0 4px;padding:0 10px;border-radius:10px;background:#fff;color:#1b3a5c;font-size:1.25em}
#gotomonClockScreen .ck-steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#gotomonClockScreen .ck-step{min-height:46px;border:0;border-radius:12px;background:#ffffff26;color:#fff;font:inherit;font-size:17px;font-weight:900;cursor:pointer;touch-action:manipulation}
#gotomonClockScreen .ck-ok,#gotomonClockScreen .ck-next{min-height:56px;border:0;border-radius:14px;font:inherit;font-size:21px;font-weight:900;cursor:pointer;touch-action:manipulation}
#gotomonClockScreen .ck-ok{background:#ffd23f;color:#3a2a00;box-shadow:0 4px 0 #b08a00}
#gotomonClockScreen .ck-next{background:#37c871;color:#06301a;box-shadow:0 4px 0 #1d7a44}
#gotomonClockScreen .ck-choices{display:grid;gap:8px}
#gotomonClockScreen .ck-choice{min-height:58px;border:3px solid transparent;border-radius:14px;background:#fff8ea;color:#1b2a3a;font:inherit;font-size:clamp(22px,3vw,28px);font-weight:900;cursor:pointer;touch-action:manipulation}
#gotomonClockScreen .ck-choice[data-state=answer]{border-color:#37c871;box-shadow:0 0 0 4px #37c87188}
#gotomonClockScreen .ck-choice[data-state=picked]{border-color:#9aa7b4}
#gotomonClockScreen .ck-choice:disabled{cursor:default}
#gotomonClockScreen button:focus-visible{outline:4px solid #ffb703;outline-offset:2px}
#gotomonClockScreen .ck-say{margin:0;padding:8px 10px;border-radius:12px;background:#ffffff1a;font-size:clamp(15px,2vw,18px);font-weight:800;line-height:1.45}
#gotomonClockScreen .ck-say strong{display:block;font-size:clamp(18px,2.4vw,22px);color:#ffe066}
#gotomonClockScreen .ck-tools{display:flex;gap:8px;justify-content:center;align-items:center;flex-wrap:wrap}
#gotomonClockScreen .ck-hint{min-height:40px;padding:4px 14px;border:1px solid #ffffff70;border-radius:99px;background:#ffffff14;color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer}
#gotomonClockScreen .ck-legend{margin:0;font-size:13px;font-weight:800}
#gotomonClockScreen .ck-legend i{display:inline-block;width:18px;height:6px;margin:0 4px 2px 6px;border-radius:3px;vertical-align:middle}
@keyframes ck-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-14px)}}
@media (max-width:600px){#gotomonClockScreen .ck-stage{inset:50px 1% 4px}#gotomonClockScreen .ck-ask img{width:44px;height:44px}
  #gotomonClockScreen .ck-step{min-height:42px}#gotomonClockScreen .ck-ok,#gotomonClockScreen .ck-next{min-height:50px}#gotomonClockScreen .ck-choice{min-height:50px}
  #gotomonClockScreen .ck-dock{gap:6px}#gotomonClockScreen .ck-keeper{display:none}
  #gotomonClockScreen .ck-dock[data-phase=feedback] :is(.ck-goal,.ck-choices,.ck-tools){display:none}}
@media (prefers-reduced-motion:reduce){#gotomonClockScreen *{animation:none!important;transition:none!important}}
`;

// The buttons that turn the hands, for children who find dragging hard.
const STEP_BUTTONS = Object.freeze({
  hour: [60], half: [30, 60], five: [5, 60], minute: [1, 5, 60],
});
const stepLabel = step => step === 60 ? '1じかん' : `${step}${[2, 5, 7, 9].includes(step % 10) ? 'ふん' : 'ぷん'}`;

export function createClockView({ document: doc, dispatch, getSnapshot, onBack, cast }) {
  let active = true, hint = true, dragging = null, shown = 0, shownKey = '', cheerUntil = 0, clock = 0;
  const removes = [];
  const on = (node, type, listener, options) => { node.addEventListener(type, listener, options); removes.push(() => node.removeEventListener(type, listener, options)); };
  const frame = createArcadeFrame(doc, { id: 'gotomonClockScreen', title: 'ゴトモン・とけいあわせ', theme: 'clock' });
  const { root, world, dock, el } = frame;
  const style = el('style'); style.textContent = CSS; root.append(style);
  on(frame.back, 'click', () => { if (active) onBack(); });
  const svg = (tag, attrs = {}, parent = null) => {
    const node = doc.createElementNS ? doc.createElementNS(SVG, tag) : doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    parent?.append(node); return node;
  };

  // The clock face: hour rooms (hint), minute marks, numbers, outer minute numbers (hint), two hands.
  const stage = el('div', 'ck-stage');
  const face = svg('svg', { viewBox: '-130 -130 260 260', class: 'ck-clock', role: 'img', tabindex: 0, 'aria-label': 'とけい' });
  svg('circle', { r: 104, fill: '#fffdf6', stroke: '#6b4a12', 'stroke-width': 6 }, face);
  const room = svg('path', { fill: '#ffd9d4', opacity: 0.9 }, face);
  const longMark = svg('circle', { r: 13, fill: 'none', stroke: LONG, 'stroke-width': 3, opacity: 0.8 }, face);
  for (let i = 0; i < 60; i++) {
    const angle = i * Math.PI / 30, big = i % 5 === 0, inner = big ? 88 : 93;
    svg('line', { x1: Math.sin(angle) * inner, y1: -Math.cos(angle) * inner, x2: Math.sin(angle) * 99, y2: -Math.cos(angle) * 99,
      stroke: '#5a4630', 'stroke-width': big ? 3 : 1.4, 'stroke-linecap': 'round' }, face);
  }
  for (let n = 1; n <= 12; n++) {
    const angle = n * Math.PI / 6;
    const text = svg('text', { x: Math.sin(angle) * 72, y: -Math.cos(angle) * 72 + 9, 'text-anchor': 'middle', 'font-size': 27, 'font-weight': 900, fill: '#2a1d0c' }, face);
    text.textContent = String(n);
  }
  const outer = svg('g', { 'aria-hidden': 'true' }, face);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const text = svg('text', { x: Math.sin(angle) * 117, y: -Math.cos(angle) * 117 + 5, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 900, fill: LONG }, outer);
    text.textContent = String(i * 5);
  }
  const ghost = svg('g', { opacity: 0.28 }, face);
  const ghostLong = svg('line', { x1: 0, y1: 10, x2: 0, y2: -90, stroke: LONG, 'stroke-width': 6, 'stroke-linecap': 'round' }, ghost);
  const ghostShort = svg('line', { x1: 0, y1: 8, x2: 0, y2: -44, stroke: SHORT, 'stroke-width': 10, 'stroke-linecap': 'round' }, ghost);
  const longHand = svg('g', {}, face);
  svg('line', { x1: 0, y1: 12, x2: 0, y2: -91, stroke: LONG, 'stroke-width': 6, 'stroke-linecap': 'round' }, longHand);
  svg('circle', { cy: -91, r: 7, fill: LONG, stroke: '#fff', 'stroke-width': 2 }, longHand);
  const shortHand = svg('g', {}, face);
  svg('line', { x1: 0, y1: 10, x2: 0, y2: -44, stroke: SHORT, 'stroke-width': 11, 'stroke-linecap': 'round' }, shortHand);
  svg('circle', { cy: -42, r: 9, fill: SHORT, stroke: '#fff', 'stroke-width': 2 }, shortHand);
  svg('circle', { r: 8, fill: '#3a2a10' }, face);
  const keeperFriend = miniGameGotomonFor('gotomonClock');
  const keeper = el('div', 'ck-keeper');
  if (keeperFriend) { const img = el('img'); img.src = keeperFriend.imageUrl; img.alt = ''; keeper.append(img, el('span', '', `とけいやの ${keeperFriend.name}`)); }
  stage.append(face, keeper); world.append(stage);

  // The dock: who asks, what to do, the controls, what was learned.
  const panel = el('div', 'ck-dock');
  const ask = el('div', 'ck-ask'); const askImg = el('img'); askImg.alt = ''; const askText = el('p'); ask.append(askImg, askText);
  const goal = el('p', 'ck-goal');
  const steps = el('div', 'ck-steps');
  const ok = el('button', 'ck-ok', 'これで OK！'); ok.type = 'button'; ok.dataset.action = 'answer';
  const choices = el('div', 'ck-choices');
  const choiceButtons = Array.from({ length: 3 }, () => {
    const button = el('button', 'ck-choice'); button.type = 'button'; choices.append(button);
    on(button, 'click', () => {
      const state = getSnapshot();
      if (active && state.phase === 'answering' && state.problem?.kind === 'read')
        dispatch({ type: 'answer', payload: { sessionId: state.sessionId, attemptId: state.attemptId, choiceId: button.dataset.choiceId } });
    });
    return button;
  });
  const say = el('div', 'ck-say'); say.setAttribute('role', 'status');
  const next = el('button', 'ck-next', 'つぎへ'); next.type = 'button'; next.dataset.action = 'next';
  const tools = el('div', 'ck-tools');
  const hintButton = el('button', 'ck-hint'); hintButton.type = 'button'; hintButton.dataset.action = 'hint';
  const legend = el('p', 'ck-legend');
  const swatch = color => { const node = el('i'); node.style.background = color; return node; };
  legend.append(el('span', '', 'みじかい'), swatch(SHORT), el('span', '', '＝なんじ　ながい'), swatch(LONG), el('span', '', '＝なんぷん'));
  tools.append(hintButton, legend);
  panel.append(ask, goal, steps, ok, choices, say, next, tools);
  dock.append(panel);
  doc.body.append(root);

  const move = minutes => {
    const state = getSnapshot();
    if (active && state.phase === 'answering' && state.problem?.kind === 'set')
      dispatch({ type: 'move', payload: { sessionId: state.sessionId, attemptId: state.attemptId, minutes: normalizeMinutes(minutes) } });
  };
  let stepButtons = [], stepLevel = '';
  const buildSteps = levelId => {
    if (levelId === stepLevel) return;
    stepLevel = levelId; steps.textContent = '';
    stepButtons = (STEP_BUTTONS[levelId] ?? [60]).flatMap(step => [-step, step]).map(delta => {
      const button = el('button', 'ck-step', delta < 0 ? `◀ ${stepLabel(-delta)}` : `${stepLabel(delta)} ▶`);
      button.type = 'button'; button.dataset.delta = String(delta);
      button.setAttribute('aria-label', `${stepLabel(Math.abs(delta))} ${delta < 0 ? 'もどす' : 'すすめる'}`);
      on(button, 'click', () => move(getSnapshot().dial + delta));
      steps.append(button); return button;
    });
  };
  on(ok, 'click', () => {
    const state = getSnapshot();
    if (active && state.phase === 'answering' && state.problem?.kind === 'set')
      dispatch({ type: 'answer', payload: { sessionId: state.sessionId, attemptId: state.attemptId, choiceId: 'dial' } });
  });
  on(next, 'click', () => {
    const state = getSnapshot();
    if (active && state.phase === 'feedback') dispatch({ type: 'next', payload: { sessionId: state.sessionId, problemId: state.problem?.problemId } });
  });
  on(hintButton, 'click', () => { hint = !hint; paint(getSnapshot()); });
  on(face, 'keydown', event => {
    const state = getSnapshot();
    if (!active || state.phase !== 'answering' || state.problem?.kind !== 'set') return;
    const step = state.level.step;
    if (['ArrowRight', 'ArrowUp'].includes(event.key)) { event.preventDefault(); move(state.dial + step); }
    else if (['ArrowLeft', 'ArrowDown'].includes(event.key)) { event.preventDefault(); move(state.dial - step); }
    else if (event.key === 'Enter') { event.preventDefault(); ok.click(); }
  });

  // Dragging a hand. The long hand winds the clock like a teaching clock: one
  // turn is one hour, and the short hand follows. Only the snapped time is sent.
  const pointerAngle = event => {
    const box = face.getBoundingClientRect();
    const x = event.clientX - (box.left + box.width / 2), y = event.clientY - (box.top + box.height / 2);
    return { angle: (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360, radius: Math.hypot(x, y) / (box.width / 2) * 130 };
  };
  const angleGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  on(face, 'pointerdown', event => {
    const state = getSnapshot();
    if (!active || state.phase !== 'answering' || state.problem?.kind !== 'set') return;
    const { angle, radius } = pointerAngle(event);
    if (radius > 128) return;
    const longGap = angleGap(angle, (shown % 60) * 6), shortGap = angleGap(angle, (shown % DIAL_MINUTES) / 2);
    const hand = longGap < 30 && shortGap < 30 ? (radius < 58 ? 'short' : 'long') : shortGap < longGap ? 'short' : 'long';
    dragging = { hand, pointerId: event.pointerId, raw: shown };
    face.dataset.dragging = 'true';
    face.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    drag(event);
  });
  const drag = event => {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    const { angle } = pointerAngle(event);
    if (dragging.hand === 'long') {
      const before = ((dragging.raw % 60) + 60) % 60, after = angle / 6;
      let delta = after - before;
      if (delta > 30) delta -= 60; else if (delta < -30) delta += 60;
      dragging.raw += delta;
    } else {
      const before = ((dragging.raw % DIAL_MINUTES) + DIAL_MINUTES) % DIAL_MINUTES, after = angle * 2;
      let delta = after - before;
      if (delta > 360) delta -= DIAL_MINUTES; else if (delta < -360) delta += DIAL_MINUTES;
      dragging.raw += delta;
    }
    shown = dragging.raw;
    drawHands(shown);
    move(dragging.raw);
  };
  const release = event => {
    if (!dragging || event.pointerId !== dragging.pointerId) return;
    // present() then eases the hands from the dragged position to the snapped time.
    dragging = null; face.dataset.dragging = 'false';
  };
  on(face, 'pointermove', drag);
  on(face, 'pointerup', release);
  on(face, 'pointercancel', release);

  const wedge = hour => {
    const a = (hour % 12) * Math.PI / 6, b = a + Math.PI / 6, r = 100;
    return `M0 0 L${Math.sin(a) * r} ${-Math.cos(a) * r} A${r} ${r} 0 0 1 ${Math.sin(b) * r} ${-Math.cos(b) * r} Z`;
  };
  const drawHands = minutes => {
    longHand.setAttribute('transform', `rotate(${(minutes % 60) * 6})`);
    shortHand.setAttribute('transform', `rotate(${(minutes % DIAL_MINUTES) / 2})`);
    const whole = normalizeMinutes(Math.floor(minutes));
    room.setAttribute('d', wedge(hourOf(whole)));
    const at = Math.round(minuteOf(whole) / 5) % 12 * Math.PI / 6;
    longMark.setAttribute('cx', String(Math.sin(at) * 117)); longMark.setAttribute('cy', String(-Math.cos(at) * 117 + 0.5));
  };
  // Where the hands should rest now: the dial while setting, the answer otherwise.
  const restOf = state => {
    if (!state.problem) return state.done.at(-1)?.target ?? shown;
    if (state.problem.kind === 'set' && state.phase === 'answering') return state.dial;
    return state.problem.target;
  };
  const who = state => castAt(cast?.wild?.length ? cast.wild : cast?.friends, state.round) ?? keeperFriend;

  const paint = state => {
    const problem = state.problem, levelId = state.level.id, kind = problem?.kind;
    const answering = state.phase === 'answering', feedback = state.phase === 'feedback', completed = state.phase === 'completed';
    face.dataset.kind = kind ?? 'none'; panel.dataset.phase = state.phase;
    room.style.display = hint ? '' : 'none';
    outer.style.display = hint && levelId !== 'hour' ? '' : 'none';
    // The ring on the minute number helps while turning the hands; reading rounds keep only the numbers.
    longMark.style.display = hint && levelId !== 'hour' && kind === 'set' && answering ? '' : 'none';
    hintButton.textContent = hint ? '💡 ヒントを けす' : '💡 ヒントを だす';
    hintButton.setAttribute('aria-pressed', String(hint));
    buildSteps(levelId);
    const friend = who(state);
    ask.hidden = completed || !problem;
    if (problem) {
      if (friend?.imageUrl) askImg.src = friend.imageUrl;
      askImg.hidden = !friend?.imageUrl;
      const name = friend?.name ?? 'ゴトモン', { icon, ask: wish, name: activity } = problem.activity;
      askText.textContent = '';
      askText.append(el('span', '', kind === 'set' ? `${name}「${problem.text}に ${wish}」` : `${name}は ${activity}の じかん。`),
        el('small', '', `${problem.part} ${icon} ${state.round + 1}/${state.rounds}`));
    }
    goal.hidden = completed || !problem;
    goal.textContent = '';
    if (problem && kind === 'set') goal.append(el('span', '', 'はりを うごかして'), el('b', '', problem.text), el('span', '', 'に しよう'));
    else if (problem) goal.append(el('span', '', feedback ? 'いまは なんじ？' : 'とけいを よもう。いまは なんじ？'));
    steps.hidden = !(answering && kind === 'set');
    ok.hidden = !(answering && kind === 'set');
    stepButtons.forEach(button => { button.disabled = !answering; });
    choices.hidden = !(problem && kind === 'read');
    if (problem && kind === 'read') problem.choices.forEach((choice, index) => {
      const button = choiceButtons[index]; button.dataset.choiceId = choice.choiceId; button.textContent = choice.text;
      button.disabled = !answering;
      button.dataset.state = feedback ? (choice.minutes === problem.target ? 'answer' : choice.choiceId === state.lastAnswer?.choiceId ? 'picked' : '') : '';
    });
    say.hidden = !feedback;
    next.hidden = !feedback;
    say.textContent = '';
    if (feedback && state.lastAnswer) {
      const [shortStep, longStep] = readingSteps(problem.target, levelId);
      const title = state.lastAnswer.correct
        ? (kind === 'set' ? `できた！ ${problem.text}に あわせたね` : `そう！ ${problem.text}。${problem.activity.icon} ${problem.activity.name}`)
        : `こたえは ${problem.text}。いっしょに たしかめよう`;
      say.append(el('strong', '', title), el('div', '', shortStep), el('div', '', longStep));
      next.textContent = state.round + 1 === state.rounds ? 'いちにちを おえる' : 'つぎへ';
    }
    // The child's own setting stays as faint hands while the hands move to the answer.
    ghost.style.display = feedback && kind === 'set' && state.lastAnswer && !state.lastAnswer.correct ? '' : 'none';
    if (state.lastAnswer) {
      ghostLong.setAttribute('transform', `rotate(${(state.lastAnswer.minutes % 60) * 6})`);
      ghostShort.setAttribute('transform', `rotate(${(state.lastAnswer.minutes % DIAL_MINUTES) / 2})`);
    }
  };

  return {
    root,
    focusPlay() { face.focus?.({ preventScroll: true }); },
    update(state) {
      if (!active) return;
      frame.setPaused(state.paused && !state.result);
      const key = `${state.phase}:${state.round}:${state.dial}:${state.lastAnswer?.choiceId ?? ''}`;
      if (key !== shownKey) {
        if (state.lastAnswer?.correct && !shownKey.startsWith('feedback')) cheerUntil = clock + 1300;
        shownKey = key; paint(state);
        if (state.phase === 'feedback' && state.lastAnswer?.correct) frame.fx.pop(50, 30, state.problem.activity.icon);
        if (state.phase === 'answering') frame.announce(state.problem.kind === 'set' ? `${state.problem.text}に あわせよう` : 'とけいを よもう');
      }
    },
    present(play, dt, state) {
      frame.tick(dt); clock += Math.max(0, Number.isFinite(dt) ? dt : 0);
      const cheer = clock < cheerUntil;
      ask.dataset.cheer = String(cheer); keeper.dataset.cheer = String(cheer);
      if (!dragging) {
        // Turn the hands forward or back by the short way to where they rest.
        const rest = restOf(state);
        let gap = ((rest - shown) % DIAL_MINUTES + DIAL_MINUTES) % DIAL_MINUTES;
        if (gap > DIAL_MINUTES / 2) gap -= DIAL_MINUTES;
        const speed = Math.max(0.04, Math.min(1, (dt || 16) / 140));
        shown = Math.abs(gap) < 0.3 ? rest : shown + gap * speed;
        drawHands(shown);
      }
      frame.hud.set({ points: play.learningPoints + play.bonus, comboCount: play.combo,
        progressValue: Math.min(1, state.answered / state.rounds), progressLabel: `${Math.min(state.round + 1, state.rounds)}/${state.rounds}`,
        life: null, gaugeValue: play.gauge });
    },
    stopInput() {
      active = false; dragging = null;
      [...choiceButtons, ...stepButtons, ok, next, hintButton].forEach(node => { node.disabled = true; });
    },
    dispose() { this.stopInput(); removes.splice(0).forEach(remove => remove()); frame.dispose(); },
  };
}
