import { CLOCK_ROUNDS, buildClockRounds, clockLevel, normalizeMinutes, snapMinutes } from './clockContent.js';

// ゴトモン・とけいあわせ. Six rounds of a Gotomon's day, with no time limit.
// The answer is judged only from the child's own tap: これで OK for a set round,
// a choice for a reading round. Turning the hands is never judged or recorded.
export function createClockGame({ sessionId, random = Math.random, mathLevel = 'hour', onEvent = () => {} }) {
  const level = clockLevel(mathLevel);
  const rounds = buildClockRounds({ sessionId, random, levelId: level.id });
  let active = true, paused = false, aborted = false, notifying = false, observer = onEvent;
  let phase = 'ready', round = 0, seq = 0, activeElapsedMs = 0, attemptCount = 0;
  let attemptId = null, dial = rounds[0].start, lastAnswer = null, result = null, completeEmitted = false;
  let answered = 0, correct = 0, incorrect = 0, moves = 0;
  const done = [], missed = [];
  const problem = () => (phase === 'answering' || phase === 'feedback') ? rounds[round] : null;
  const snapshot = () => Object.freeze({
    gameId: 'gotomonClock', mode: 'clock', sessionId, phase, paused, active, aborted, seq, activeElapsedMs,
    level, round, rounds: CLOCK_ROUNDS, problem: problem(), attemptId, dial, moves, lastAnswer,
    answered, correct, incorrect, done: Object.freeze([...done]), missed: Object.freeze([...missed]), result,
  });
  const notify = (type, payload = {}) => {
    const event = Object.freeze({ version: 1, gameId: 'gotomonClock', sessionId, seq: ++seq, type,
      problemId: problem()?.problemId ?? null, activeElapsedMs, payload: Object.freeze(payload) });
    notifying = true;
    try {
      const value = observer?.(event);
      if (value && typeof value.then === 'function') Promise.resolve(value).catch(() => {});
    } catch { /* A view or observer cannot change a committed answer. */ }
    finally { notifying = false; }
  };
  const present = () => {
    const current = rounds[round];
    dial = current.start; moves = 0; lastAnswer = null; phase = 'answering';
    attemptId = `${current.problemId}:attempt:${++attemptCount}`;
    notify('problemPresented', { contentId: current.contentId, skillId: current.skillId, kind: current.kind,
      choiceIds: Object.freeze(current.choices.map(choice => choice.choiceId)) });
  };
  const complete = () => {
    phase = 'completed'; attemptId = null;
    result = Object.freeze({ answered, correct, incorrect, finished: true, score: correct * 100, level: level.id });
    if (!completeEmitted) { completeEmitted = true; notify('sessionComplete', result); }
  };
  const canAct = payload => active && !paused && !notifying && payload.sessionId === sessionId;
  return {
    enter() {
      if (!active || phase !== 'ready') return false;
      present(); return true;
    },
    update(dtMs) {
      if (active && !paused && phase !== 'ready' && phase !== 'completed' && Number.isFinite(dtMs))
        activeElapsedMs += Math.max(0, dtMs);
    },
    setPaused(value) { if (active) paused = !!value; },
    dispatch(command) {
      if (!command || typeof command !== 'object') return false;
      const payload = command.payload ?? {};
      if (!canAct(payload)) return false;
      const current = rounds[round];
      if (!current) return false;
      // Turning the hands: only moves the dial (snapped to the level's step).
      if (command.type === 'move') {
        if (phase !== 'answering' || current.kind !== 'set' || payload.attemptId !== attemptId || !Number.isFinite(payload.minutes)) return false;
        const next = snapMinutes(normalizeMinutes(payload.minutes), level.step);
        if (next === dial) return false;
        dial = next; moves++;
        return true;
      }
      if (command.type === 'answer') {
        if (phase !== 'answering' || payload.attemptId !== attemptId) return false;
        let chosen;
        if (current.kind === 'set') {
          if (payload.choiceId !== 'dial') return false;
          chosen = dial;
        } else {
          const choice = current.choices.find(item => item.choiceId === payload.choiceId);
          if (!choice) return false;
          chosen = choice.minutes;
        }
        const right = chosen === current.target;
        answered++; if (right) correct++; else incorrect++;
        lastAnswer = Object.freeze({ attemptId, choiceId: payload.choiceId, minutes: chosen, target: current.target, correct: right });
        if (!right) missed.push(Object.freeze({ contentId: current.contentId, questionNumber: answered, answer: current.target, chosen }));
        done.push(Object.freeze({ activity: current.activity, target: current.target, text: current.text, part: current.part, correct: right }));
        attemptId = null; phase = 'feedback';
        notify(right ? 'correct' : 'incorrect', { attemptId: lastAnswer.attemptId, contentId: current.contentId, skillId: current.skillId,
          choiceId: payload.choiceId, correctChoiceId: current.kind === 'set' ? 'dial' : `t${current.target}` });
        return true;
      }
      if (command.type === 'next') {
        if (phase !== 'feedback' || payload.problemId !== current.problemId) return false;
        round++;
        if (round === rounds.length) complete();
        else present();
        return true;
      }
      return false;
    },
    snapshot,
    exit() { if (!active) return; active = false; aborted = phase !== 'completed'; observer = null; attemptId = null; },
  };
}
