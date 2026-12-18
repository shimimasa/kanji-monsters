import test from 'node:test';
import assert from 'node:assert/strict';
import { miniGameRegistry } from '../../src/minigames/registry.js';
import { KANJI_DEFENSE_LIMITED_UX_CONTENT } from '../../src/minigames/kanjiDefense/kanjiDefenseContent.js';

const seeded = (seed = 1) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const create = (gameId, sessionId, onEvent = () => {}) => miniGameRegistry[gameId].create({
  sessionId, random: seeded(42), onEvent,
});

test('all fifty definitions expose only the required v1 creation boundary', () => {
  assert.deepEqual(Object.keys(miniGameRegistry), ['mathSprint', 'mathInvader', 'englishChoice', 'sentenceOrder', 'timedChoice', 'multiSelect', 'asyncChoice', 'kanjiDefense', 'photoRally', 'proverbDetective', 'tripSugoroku', 'kanjiBingo', 'kanjiMemory', 'gotomonShop', 'kanjiSort', 'gotomonToss', 'gotomonFishing', 'gotomonDelivery', 'gotomonBubble', 'gotomonPuyo', 'gotomonShooter', 'gotomonBreakout', 'gotomonMeteor', 'gotomonSnake', 'gotomonParts', 'gotomonSlash', 'gotomonColoring', 'gotomonDrum', 'gotomonRace', 'gotomonMerge', 'gotomonLink', 'gotomonOthello', 'gotomonSeek', 'gotomonMaze', 'gotomonJump', 'gotomonTag', 'gotomonGolf', 'gotomonHop', 'gotomonLand', 'gotomonTrace', 'gotomonPush', 'abcPost', 'englishRadio', 'replyCafe', 'englishRoom', 'wonderLab', 'lifeCycle', 'mapTown', 'shapeMosaic', 'historyBuild', 'gotomonClock', 'gotomonInvest']);
  for (const [id, definition] of Object.entries(miniGameRegistry)) {
    assert.deepEqual(Object.keys(definition).sort(), ['create', 'createView', 'id', 'title']);
    assert.equal(definition.id, id);
    assert.equal(typeof definition.title, 'string'); assert.ok(definition.title.length > 0);
    assert.equal(typeof definition.create, 'function');
    assert.equal(typeof definition.createView, 'function');
  }
});

test('all eight mechanics implement the v1 lifecycle and command port', () => {
  const methods = ['enter', 'update', 'setPaused', 'snapshot', 'dispatch', 'exit'];
  for (const id of Object.keys(miniGameRegistry)) {
    const game = create(id, `${id}-shape`);
    for (const method of methods) assert.equal(typeof game[method], 'function', `${id}.${method}`);
    assert.equal(game.dispatch({ type: 'unknown', payload: null }), false);
    assert.equal(game.dispatch(null), false);
    game.exit(); game.exit();
  }
});

test('Sprint dispatch delegates submit and next without changing Core identity gates', () => {
  const game = create('mathSprint', 'sprint-dispatch'); game.enter();
  const first = game.snapshot();
  assert.equal(game.dispatch({ type: 'submit', payload: {
    sessionId: first.sessionId, token: first.token, value: first.problem.answer,
  } }), true);
  assert.equal(game.dispatch({ type: 'submit', payload: {
    sessionId: first.sessionId, token: first.token, value: first.problem.answer,
  } }), false);
  assert.equal(game.dispatch({ type: 'next', payload: {
    sessionId: 'old-session', problemId: first.problem.problemId,
  } }), false);
  assert.equal(game.dispatch({ type: 'next', payload: {
    sessionId: first.sessionId, problemId: first.problem.problemId,
  } }), true);
  assert.notEqual(game.snapshot().problem.problemId, first.problem.problemId);
});

test('Invader dispatch delegates select and submit and keeps one-time input tokens', () => {
  const game = create('mathInvader', 'invader-dispatch'); game.enter();
  const enemy = game.snapshot().enemies[0];
  const selection = { sessionId: 'invader-dispatch', enemyId: enemy.enemyId, problemId: enemy.problemId };
  assert.equal(game.dispatch({ type: 'select', payload: { ...selection, sessionId: 'old-session' } }), false);
  assert.equal(game.dispatch({ type: 'select', payload: selection }), true);
  const attempt = { sessionId: 'invader-dispatch', token: game.snapshot().inputToken, value: enemy.answer };
  assert.equal(game.dispatch({ type: 'submit', payload: { ...attempt, sessionId: 'old-session' } }), false);
  assert.equal(game.dispatch({ type: 'submit', payload: attempt }), true);
  assert.equal(game.dispatch({ type: 'submit', payload: attempt }), false);
  assert.equal(game.snapshot().resolved, 1);
});

test('LearningEvent v1 keeps its exact envelope, ordering and four event types', () => {
  const events = [], game = create('mathSprint', 'events-v1', event => events.push(event));
  game.enter();
  let attempt = 0;
  while (!game.snapshot().result) {
    const state = game.snapshot();
    assert.equal(game.dispatch({ type: 'submit', payload: {
      sessionId: state.sessionId, token: state.token,
      value: attempt++ === 0 ? state.problem.answer + 1 : state.problem.answer,
    } }), true);
    const after = game.snapshot();
    if (!after.result) assert.equal(game.dispatch({ type: 'next', payload: {
      sessionId: after.sessionId, problemId: after.problem.problemId,
    } }), true);
  }
  const fields = ['activeElapsedMs', 'gameId', 'payload', 'problemId', 'seq', 'sessionId', 'type', 'version'];
  for (const event of events) {
    assert.deepEqual(Object.keys(event).sort(), fields);
    assert.equal(event.version, 1); assert.equal(event.gameId, 'mathSprint');
    assert.equal(event.sessionId, 'events-v1'); assert.ok(Object.isFrozen(event.payload));
  }
  assert.deepEqual(events.map(event => event.seq), Array.from({ length: 21 }, (_, index) => index + 1));
  assert.deepEqual([...new Set(events.map(event => event.type))].sort(),
    ['correct', 'incorrect', 'problemPresented', 'sessionComplete']);
  assert.equal(events.at(-1).type, 'sessionComplete');
  assert.equal(game.snapshot().correct, 9);
});

test('all eight games commit learning state before notifying observers', async () => {
  let sprint;
  sprint = create('mathSprint', 'sprint-order', event => {
    if (event.type === 'correct') assert.equal(sprint.snapshot().answered, 1);
  });
  sprint.enter(); const sprintState = sprint.snapshot();
  assert.equal(sprint.dispatch({ type: 'submit', payload: { sessionId: sprintState.sessionId,
    token: sprintState.token, value: sprintState.problem.answer } }), true);

  let invader;
  invader = create('mathInvader', 'invader-order', event => {
    if (event.type === 'correct') {
      assert.equal(invader.snapshot().correct, 1); assert.equal(invader.snapshot().resolved, 1);
    }
  });
  invader.enter(); const enemy = invader.snapshot().enemies[0];
  assert.equal(invader.dispatch({ type: 'submit', payload: { sessionId: 'invader-order',
    token: invader.snapshot().inputToken, value: enemy.answer } }), true);

  let english;
  english = create('englishChoice', 'english-order', event => {
    if (event.type === 'correct') assert.equal(english.snapshot().correct, 1);
  });
  english.enter(); const englishState = english.snapshot();
  assert.equal(english.dispatch({ type: 'answer', payload: {
    sessionId: englishState.sessionId, problemId: englishState.problem.problemId,
    attemptId: englishState.attemptId, choiceId: englishState.problem.correctChoiceId,
  } }), true);

  let sentence;
  sentence = create('sentenceOrder', 'sentence-order', event => {
    if (event.type === 'incorrect') assert.equal(sentence.snapshot().incorrect, 1);
  });
  sentence.enter(); const sentenceState = sentence.snapshot();
  assert.equal(sentence.dispatch({ type: 'submit', payload: {
    sessionId: sentenceState.sessionId, problemId: sentenceState.problem.problemId,
    attemptId: sentenceState.attemptId,
  } }), true);

  let timed;
  timed = create('timedChoice', 'timed-order', event => {
    if (event.type === 'correct') assert.equal(timed.snapshot().correct, 1);
  });
  timed.enter(); const timedState = timed.snapshot();
  assert.equal(timed.dispatch({ type: 'answer', payload: {
    sessionId: timedState.sessionId, problemId: timedState.problem.problemId,
    attemptId: timedState.attemptId, choiceId: timedState.problem.correctChoiceId,
  } }), true);

  let multi;
  multi = create('multiSelect', 'multi-order', event => {
    if (event.type === 'incorrect') assert.equal(multi.snapshot().partial, 1);
  });
  multi.enter(); const multiState = multi.snapshot();
  for (const choiceId of multiState.problem.correctChoiceIds.slice(0, 2)) {
    const current = multi.snapshot();
    assert.equal(multi.dispatch({ type: 'toggle', payload: { sessionId: current.sessionId,
      problemId: current.problem.problemId, attemptId: current.attemptId, choiceId } }), true);
  }
  const ready = multi.snapshot();
  assert.equal(multi.dispatch({ type: 'submit', payload: { sessionId: ready.sessionId,
    problemId: ready.problem.problemId, attemptId: ready.attemptId } }), true);

  let asyncGame;
  asyncGame = create('asyncChoice', 'async-order', event => {
    if (event.type === 'correct') assert.equal(asyncGame.snapshot().correct, 1);
  });
  asyncGame.enter(); await new Promise(resolve => setImmediate(resolve)); const asyncState = asyncGame.snapshot();
  assert.equal(asyncGame.dispatch({ type: 'answer', payload: { sessionId: asyncState.sessionId,
    problemId: asyncState.problem.problemId, attemptId: asyncState.attemptId,
    choiceId: asyncState.problem.correctChoiceId } }), true);

  let defense;
  defense = create('kanjiDefense', 'defense-order', event => {
    if (event.type === 'correct') assert.equal(defense.snapshot().resolved, 1);
  });
  defense.enter(); const defenseEnemy = defense.snapshot().enemies[0];
  assert.equal(defense.dispatch({ type: 'select', payload: { sessionId: 'defense-order',
    enemyId: defenseEnemy.enemyId, problemId: defenseEnemy.problemId } }), true);
  const defenseTarget = defense.snapshot().targetEnemy;
  const defenseAnswer = KANJI_DEFENSE_LIMITED_UX_CONTENT
    .find(item => item.fixtureId === defenseTarget.fixtureId)?.acceptedReadings[0];
  assert.ok(defenseAnswer, `Contract fixture missing: ${defenseTarget.fixtureId}`);
  assert.equal(defense.dispatch({ type: 'submit', payload: { sessionId: 'defense-order',
    token: defense.snapshot().inputToken, value: defenseAnswer } }), true);
});

test('instance exit is idempotent and permanently rejects old commands', () => {
  for (const id of Object.keys(miniGameRegistry)) {
    const game = create(id, `${id}-exit`); game.enter();
    const before = game.snapshot(); game.exit(); game.exit();
    assert.equal(game.snapshot().active, false); assert.equal(game.snapshot().aborted, true);
    const old = id === 'mathSprint'
      ? { type: 'submit', payload: { sessionId: before.sessionId, token: before.token, value: before.problem.answer } }
      : id === 'mathInvader' || id === 'kanjiDefense'
        ? { type: 'select', payload: { sessionId: before.sessionId,
          enemyId: before.enemies[0].enemyId, problemId: before.enemies[0].problemId } }
        : id === 'englishChoice' || id === 'timedChoice' || id === 'proverbDetective'
          ? { type: 'answer', payload: { sessionId: before.sessionId, problemId: before.problem.problemId,
            attemptId: before.attemptId, choiceId: before.problem.correctChoiceId } }
          // The photo rally and the bingo card are built from loaded stage data; without it there is no question to replay.
          : id === 'photoRally' || id === 'kanjiBingo'
            ? { type: 'answer', payload: { sessionId: before.sessionId, problemId: before.problem?.problemId ?? null,
              attemptId: before.attemptId, choiceId: before.problem?.correctChoiceId ?? null } }
          // Card flipping is built from stage data too; its command is a flip.
          : id === 'kanjiMemory'
            ? { type: 'flip', payload: { sessionId: before.sessionId, attemptId: before.attemptId, cardId: before.cards[0]?.cardId ?? null } }
          // Box pushing chooses a box first.
          : id === 'gotomonPush'
            ? { type: 'choose', payload: { sessionId: before.sessionId, attemptId: before.attemptId, boxId: before.problem?.correctChoiceId ?? null } }
          // Tracing sends a path of tiles.
          : id === 'gotomonTrace'
            ? { type: 'trace', payload: { sessionId: before.sessionId, attemptId: before.attemptId, cells: [0] } }
          // The side-scroller runs.
          : id === 'gotomonLand'
            ? { type: 'move', payload: { sessionId: before.sessionId, attemptId: before.attemptId, dir: 1 } }
          // The crossing hops.
          : id === 'gotomonHop'
            ? { type: 'hop', payload: { sessionId: before.sessionId, attemptId: before.attemptId, dir: 'up' } }
          // Golf chooses a flag.
          : id === 'gotomonGolf'
            ? { type: 'choose', payload: { sessionId: before.sessionId, attemptId: before.attemptId, plateId: before.hole?.cups[0]?.plateId ?? null } }
          // Tag turns the companion.
          : id === 'gotomonTag'
            ? { type: 'move', payload: { sessionId: before.sessionId, attemptId: before.attemptId, direction: 'up' } }
          // The jump steers sideways.
          : id === 'gotomonJump'
            ? { type: 'move', payload: { sessionId: before.sessionId, attemptId: before.attemptId, dir: 1, toX: null } }
          // The maze takes a step.
          : id === 'gotomonMaze'
            ? { type: 'move', payload: { sessionId: before.sessionId, attemptId: before.attemptId, direction: before.cells?.[0]?.e ? 'right' : 'down' } }
          // Hide-and-seek taps a Gotomon.
          : id === 'gotomonSeek'
            ? { type: 'tap', payload: { sessionId: before.sessionId, attemptId: before.attemptId, hiderId: before.hiders[0]?.hiderId ?? null } }
          // Othello answers its question first; it is built from loaded stage data.
          : id === 'gotomonOthello'
            ? { type: 'answer', payload: { sessionId: before.sessionId, attemptId: before.attemptId, choiceId: before.problem?.correctChoiceId ?? null } }
          // The lines join a left card and a right card.
          : id === 'gotomonLink'
            ? { type: 'link', payload: { sessionId: before.sessionId, attemptId: before.attemptId, leftId: before.lefts[0]?.leftId ?? null, rightId: before.rights[0]?.rightId ?? null } }
          // 2048 answers its question tile.
          : id === 'gotomonMerge'
            ? { type: 'answer', payload: { sessionId: before.sessionId, attemptId: before.attemptId, choiceId: before.problem?.correctChoiceId ?? null } }
          // The race steers to a lane.
          : id === 'gotomonRace'
            ? { type: 'steer', payload: { sessionId: before.sessionId, attemptId: before.attemptId, lane: 0 } }
          // The drum is struck.
          : id === 'gotomonDrum'
            ? { type: 'hit', payload: { sessionId: before.sessionId, attemptId: before.attemptId, drum: 'don' } }
          // The colouring paints a square.
          : id === 'gotomonColoring'
            ? { type: 'paint', payload: { sessionId: before.sessionId, attemptId: before.attemptId, cellId: before.cells[0]?.cellId ?? null } }
          // The slash game cuts at a point.
          : id === 'gotomonSlash'
            ? { type: 'slash', payload: { sessionId: before.sessionId, attemptId: before.attemptId, x1: 0.5, y1: 0.5, x2: 0.5, y2: 0.5 } }
          // The part puzzle drops its part.
          : id === 'gotomonParts'
            ? { type: 'drop', payload: { sessionId: before.sessionId, attemptId: before.attemptId } }
          // The snake turns.
          : id === 'gotomonSnake'
            ? { type: 'turn', payload: { sessionId: before.sessionId, attemptId: before.attemptId, to: 'up' } }
          // Meteor defence fires from a base.
          : id === 'gotomonMeteor'
            ? { type: 'fire', payload: { sessionId: before.sessionId, attemptId: before.attemptId, baseId: before.bases[0]?.baseId ?? null } }
          // The breakout launches its ball.
          : id === 'gotomonBreakout'
            ? { type: 'launch', payload: { sessionId: before.sessionId, attemptId: before.attemptId } }
          // The shooter fires a beam.
          : id === 'gotomonShooter'
            ? { type: 'fire', payload: { sessionId: before.sessionId, attemptId: before.attemptId } }
          // The egg puzzle drops its pair.
          : id === 'gotomonPuyo'
            ? { type: 'drop', payload: { sessionId: before.sessionId, attemptId: before.attemptId } }
          // The bubble shooter shoots at an angle.
          : id === 'gotomonBubble'
            ? { type: 'shoot', payload: { sessionId: before.sessionId, attemptId: before.attemptId, angle: Math.PI / 2 } }
          // The delivery picks a prefecture.
          : id === 'gotomonDelivery'
            ? { type: 'deliver', payload: { sessionId: before.sessionId, attemptId: before.attemptId, prefecture: before.delivery?.prefecture ?? null } }
          // The fishing casts at a swimmer.
          : id === 'gotomonFishing'
            ? { type: 'cast', payload: { sessionId: before.sessionId, attemptId: before.attemptId, swimmerId: before.swimmers[0]?.swimmerId ?? null } }
          // The toss throws a ball at a basket.
          : id === 'gotomonToss'
            ? { type: 'throw', payload: { sessionId: before.sessionId, attemptId: before.attemptId, basketId: before.baskets[0]?.basketId ?? null } }
          // The kanji puzzle is built from stage data too; its command places a card.
          : id === 'kanjiSort'
            ? { type: 'place', payload: { sessionId: before.sessionId, attemptId: before.attemptId, cardId: before.cards[0]?.cardId ?? null } }
          // The shop is built from stage data too; its command hands over a kanji.
          : id === 'gotomonShop'
            ? { type: 'give', payload: { sessionId: before.sessionId, attemptId: before.attemptId, cellId: before.shelf[0]?.cellId ?? null } }
          // The trip starts on the map, so its first command is a move.
          : id === 'tripSugoroku'
            ? { type: 'move', payload: { sessionId: before.sessionId, nodeId: before.map[0][0].nodeId } }
          : id === 'historyBuild'
            ? { type: 'choose', payload: { sessionId: before.sessionId, cardId: before.offers[0]?.id ?? null } }
          : id === 'asyncChoice'
            ? { type: 'answer', payload: { sessionId: before.sessionId, problemId: null,
              attemptId: null, choiceId: null } }
            : { type: 'submit', payload: { sessionId: before.sessionId, problemId: before.problem.problemId,
              attemptId: before.attemptId } };
    assert.equal(game.dispatch(old), false);
  }
});
