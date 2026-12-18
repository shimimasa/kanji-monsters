import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK_ACTIVITIES, CLOCK_LEVELS, CLOCK_ROUNDS, buildClockRounds, clockLevel, minuteSuffix, readingChoices,
  readingSteps, snapMinutes, timeText } from '../../src/minigames/gotomonClock/clockContent.js';
import { createClockGame } from '../../src/minigames/gotomonClock/clockGame.js';
import { gameRank } from '../../src/minigames/gameRank.js';
import { subjectOf, hubSections } from '../../src/minigames/hubCatalog.js';
import { miniGameRegistry } from '../../src/minigames/registry.js';
import { gameExperiences } from '../../src/minigames/gameExperiences.js';

const seeded = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('ふん・ぷんの 読みと 時刻の 書き方', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 34, 45, 59].map(minuteSuffix),
    ['ぷん', 'ふん', 'ぷん', 'ぷん', 'ふん', 'ぷん', 'ふん', 'ぷん', 'ふん', 'ぷん', 'ふん', 'ぷん', 'ぷん', 'ふん', 'ふん']);
  assert.equal(timeText(7 * 60, 'hour'), '7じ');
  assert.equal(timeText(0, 'hour'), '12じ');
  assert.equal(timeText(7 * 60 + 30, 'half'), '7じはん');
  assert.equal(timeText(7 * 60 + 30, 'five'), '7じ30ぷん');
  assert.equal(timeText(3 * 60 + 25, 'five'), '3じ25ふん');
  assert.equal(timeText(11 * 60 + 34, 'minute'), '11じ34ぷん');
  assert.deepEqual(readingSteps(7 * 60 + 34, 'minute'), [
    'みじかい あかい はりは 7と 8の あいだ。まだ 8じに なっていないから 7じ。',
    'ながい あおい はりは 6から めもり 4つ。だから 34ぷん。']);
  assert.equal(readingSteps(11 * 60 + 50, 'five')[0], 'みじかい あかい はりは 11と 12の あいだ。まだ 12じに なっていないから 11じ。');
  assert.equal(readingSteps(12 * 60 + 10, 'five')[0], 'みじかい あかい はりは 12と 1の あいだ。まだ 1じに なっていないから 12じ。');
});

test('4段階 × 200回：6問は 1日の じゅんばんで、段階の めもりに のり、えらぶ 問題は 正解が 1つだけ', () => {
  let checked = 0;
  for (const level of CLOCK_LEVELS) {
    for (let seed = 1; seed <= 200; seed++) {
      const rounds = buildClockRounds({ sessionId: `s${seed}`, random: seeded(seed), levelId: level.id });
      assert.equal(rounds.length, CLOCK_ROUNDS);
      let lastHour = -1;
      rounds.forEach((round, index) => {
        assert.equal(round.kind, index % 2 ? 'read' : 'set');
        assert.ok(round.activity.hour24 > lastHour, 'the day goes forward'); lastHour = round.activity.hour24;
        assert.equal(Math.floor(round.target / 60), round.activity.hour24 % 12);
        assert.equal(round.target % level.step, 0, `${level.id} target on the grid`);
        if (level.id === 'minute') assert.notEqual(round.target % 5, 0, 'between the numbers');
        assert.equal(round.start % 60, 0, 'starts on the hour'); assert.notEqual(round.start, round.target);
        const ahead = ((round.target - round.start) % 720 + 720) % 720;
        assert.ok(ahead > 0 && ahead < (level.id === 'hour' ? 181 : 180), `${level.id} start ${ahead} minutes before`);
        assert.equal(round.text, timeText(round.target, level.id));
        if (round.kind === 'read') {
          assert.equal(round.choices.length, 3);
          assert.equal(new Set(round.choices.map(choice => choice.text)).size, 3);
          assert.equal(round.choices.filter(choice => choice.minutes === round.target).length, 1);
          if (['hour', 'half'].includes(level.id)) for (const choice of round.choices) assert.equal(choice.minutes % level.step, 0, `${level.id} choice on the grid`);
        } else assert.equal(round.choices.length, 0);
        checked++;
      });
    }
  }
  assert.equal(checked, 4 * 200 * 6);
  assert.equal(CLOCK_ACTIVITIES.length, 9);
  assert.equal(clockLevel('nope').id, 'hour');
});

test('よく ある まちがい（つぎの じ・数字を そのまま ふん）が 選択肢に 入る', () => {
  const half = readingChoices(7 * 60 + 30, 'half', () => 0).map(choice => choice.text);
  assert.ok(half.includes('8じはん'));
  const five = readingChoices(7 * 60 + 20, 'five', () => 0).map(choice => choice.text);
  assert.ok(five.includes('8じ20ぷん') && five.includes('7じ4ぷん'), five.join());
});

function play(levelId = 'half', seed = 3) {
  const events = [];
  const game = createClockGame({ sessionId: 'c1', random: seeded(seed), mathLevel: levelId, onEvent: event => events.push(event) });
  assert.equal(game.enter(), true);
  return { game, events, s: () => game.snapshot() };
}

test('はりを うごかしても 記録されず、「これで OK」だけが 正誤を きめる', () => {
  const { game, events, s } = play('half');
  assert.equal(s().problem.kind, 'set');
  assert.equal(events.map(event => event.type).join(), 'problemPresented');
  const { attemptId } = s(), target = s().problem.target;
  assert.equal(game.dispatch({ type: 'move', payload: { sessionId: 'c1', attemptId, minutes: target + 20 } }), true);
  assert.equal(s().dial, snapMinutes(target + 30, 30), 'snapped to the level step');
  assert.equal(game.dispatch({ type: 'move', payload: { sessionId: 'c1', attemptId, minutes: target } }), true);
  assert.equal(game.dispatch({ type: 'move', payload: { sessionId: 'c1', attemptId, minutes: target } }), false, 'no change');
  assert.equal(game.dispatch({ type: 'move', payload: { sessionId: 'other', attemptId, minutes: target + 60 } }), false);
  assert.equal(events.length, 1, 'moving the hands emits nothing');
  assert.equal(game.dispatch({ type: 'answer', payload: { sessionId: 'c1', attemptId, choiceId: 't0' } }), false, 'a set round takes the dial');
  assert.equal(game.dispatch({ type: 'answer', payload: { sessionId: 'c1', attemptId, choiceId: 'dial' } }), true);
  assert.equal(events.at(-1).type, 'correct');
  assert.equal(game.dispatch({ type: 'answer', payload: { sessionId: 'c1', attemptId, choiceId: 'dial' } }), false, 'once only');
  assert.equal(game.dispatch({ type: 'move', payload: { sessionId: 'c1', attemptId, minutes: target + 60 } }), false, 'no moves after the answer');
});

test('6つ おわると 1回だけ sessionComplete。まちがえても さいごまで すすめる', () => {
  const { game, events, s } = play('five', 9);
  while (s().phase !== 'completed') {
    const state = s();
    if (state.problem.kind === 'set') game.dispatch({ type: 'answer', payload: { sessionId: 'c1', attemptId: state.attemptId, choiceId: 'dial' } });
    else {
      const wrong = state.problem.choices.find(choice => choice.minutes !== state.problem.target);
      game.dispatch({ type: 'answer', payload: { sessionId: 'c1', attemptId: state.attemptId, choiceId: wrong.choiceId } });
    }
    assert.equal(s().phase, 'feedback');
    assert.equal(game.dispatch({ type: 'next', payload: { sessionId: 'c1', problemId: 'stale' } }), false);
    assert.equal(game.dispatch({ type: 'next', payload: { sessionId: 'c1', problemId: s().problem.problemId } }), true);
  }
  const result = s().result;
  assert.deepEqual({ answered: result.answered, correct: result.correct, incorrect: result.incorrect, finished: result.finished }, { answered: 6, correct: 0, incorrect: 6, finished: true });
  assert.equal(events.filter(event => event.type === 'sessionComplete').length, 1);
  assert.equal(events.filter(event => ['correct', 'incorrect'].includes(event.type)).length, 6);
  assert.equal(s().done.length, 6);
  assert.equal(game.dispatch({ type: 'next', payload: { sessionId: 'c1', problemId: 'x' } }), false);
  game.exit(); game.exit();
  assert.equal(s().aborted, false);
});

test('一時停止中は うごかせず、ランクは 6問で S', () => {
  const { game, s } = play('hour');
  game.setPaused(true);
  assert.equal(game.dispatch({ type: 'move', payload: { sessionId: 'c1', attemptId: s().attemptId, minutes: 0 } }), false);
  assert.equal(gameRank('gotomonClock', 600, 6).rank, 'S');
  assert.equal(gameRank('gotomonClock', 600, 6).next, null);
  assert.equal(gameRank('gotomonClock', 300, 3).rank, 'B');
});

test('広場の 算数に 1回だけ のり、登録と 説明が そろう', () => {
  assert.equal(subjectOf('gotomonClock'), 'math');
  assert.equal(hubSections('all').flatMap(section => section.games).filter(id => id === 'gotomonClock').length, 1);
  assert.equal(miniGameRegistry.gotomonClock.title, 'ゴトモン・とけいあわせ');
  assert.equal(gameExperiences.gotomonClock.silentIncorrect, true);
  assert.equal(gameExperiences.gotomonClock.manualNext, true);
});
