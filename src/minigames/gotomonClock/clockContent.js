// とけいあわせ: the content of a run, kept pure so tests can check every time.
// A time is the number of minutes on a 12-hour dial (0 = 12:00, 719 = 11:59).
// The day of the Gotomon goes forward: each round is later than the one before.

export const CLOCK_ROUNDS = 6;
export const DIAL_MINUTES = 720;

// The four steps, from the easiest. `step` is how far one move turns the hands.
export const CLOCK_LEVELS = Object.freeze([
  Object.freeze({ id: 'hour', name: 'ちょうど', example: '7じ', step: 60 }),
  Object.freeze({ id: 'half', name: 'はん', example: '7じはん', step: 30 }),
  Object.freeze({ id: 'five', name: '5ふん', example: '7じ25ふん', step: 5 }),
  Object.freeze({ id: 'minute', name: '1ぷん', example: '7じ34ぷん', step: 1 }),
]);
export const clockLevel = id => CLOCK_LEVELS.find(level => level.id === id) ?? CLOCK_LEVELS[0];

// A day of a Gotomon, in order. hour24 is when it happens; the dial shows hour24 % 12.
export const CLOCK_ACTIVITIES = Object.freeze([
  { id: 'wake', hour24: 6, icon: '🌅', name: 'おきる', ask: 'おきたいな' },
  { id: 'breakfast', hour24: 7, icon: '🍞', name: 'あさごはん', ask: 'あさごはんを たべたいな' },
  { id: 'school', hour24: 8, icon: '🎒', name: 'がっこうへ いく', ask: 'がっこうへ いきたいな' },
  { id: 'lunch', hour24: 12, icon: '🍱', name: 'きゅうしょく', ask: 'きゅうしょくを たべたいな' },
  { id: 'snack', hour24: 15, icon: '🍪', name: 'おやつ', ask: 'おやつに したいな' },
  { id: 'play', hour24: 16, icon: '⚽', name: 'こうえんで あそぶ', ask: 'こうえんで あそびたいな' },
  { id: 'dinner', hour24: 18, icon: '🍛', name: 'ばんごはん', ask: 'ばんごはんを たべたいな' },
  { id: 'bath', hour24: 19, icon: '🛁', name: 'おふろ', ask: 'おふろに はいりたいな' },
  { id: 'sleep', hour24: 21, icon: '🌙', name: 'ねる', ask: 'ねたいな' },
].map(item => Object.freeze(item)));

export const partOfDay = hour24 => hour24 < 11 ? 'あさ' : hour24 < 14 ? 'ひる' : hour24 < 18 ? 'ゆうがた' : 'よる';

export const normalizeMinutes = value => ((Math.round(Number(value) || 0) % DIAL_MINUTES) + DIAL_MINUTES) % DIAL_MINUTES;
export const snapMinutes = (value, step) => normalizeMinutes(Math.round(normalizeMinutes(value) / step) * step);
export const hourOf = minutes => Math.floor(normalizeMinutes(minutes) / 60) || 12;
export const minuteOf = minutes => normalizeMinutes(minutes) % 60;

// 1・3・4・6・8・0 で おわる かずは「ぷん」（いっぷん・さんぷん・よんぷん・ろっぷん・はっぷん・じゅっぷん）。
export const minuteSuffix = minute => [2, 5, 7, 9].includes(minute % 10) ? 'ふん' : 'ぷん';

// How the time is written for a child: 7じ, 7じはん, 7じ25ふん.
export function timeText(minutes, levelId = 'minute') {
  const hour = hourOf(minutes), minute = minuteOf(minutes);
  if (!minute) return `${hour}じ`;
  if (minute === 30 && levelId === 'half') return `${hour}じはん`;
  return `${hour}じ${minute}${minuteSuffix(minute)}`;
}

// Where the long hand points, said with the numbers on the dial: 6, or 6から めもり4つ.
export function longHandWords(minute) {
  const number = Math.floor(minute / 5) || 12, rest = minute % 5;
  return rest ? `${number}から めもり ${rest}つ` : `${number}`;
}

// How to read a time, step by step, for the feedback after an answer.
export function readingSteps(minutes, levelId = 'minute') {
  const hour = hourOf(minutes), minute = minuteOf(minutes), next = hour % 12 + 1;
  const short = minute
    ? `みじかい あかい はりは ${hour}と ${next}の あいだ。まだ ${next}じに なっていないから ${hour}じ。`
    : `みじかい あかい はりは ${hour}。だから ${hour}じ。`;
  const long = !minute ? 'ながい あおい はりは 12。ちょうどの じかんだよ。'
    : minute === 30 && levelId === 'half' ? 'ながい あおい はりは 6。はんぶん まわったから「はん」。'
      : `ながい あおい はりは ${longHandWords(minute)}。だから ${minute}${minuteSuffix(minute)}。`;
  return Object.freeze([short, long]);
}

const pickMinute = (levelId, random) => {
  if (levelId === 'hour') return 0;
  if (levelId === 'half') return random() < 0.5 ? 0 : 30;
  if (levelId === 'five') return Math.floor(random() * 12) * 5;
  // 1ぷん: mostly between the numbers, so the small marks are counted.
  const minute = Math.floor(random() * 60);
  return minute % 5 ? minute : (minute + 1 + Math.floor(random() * 4)) % 60;
};

// Choices for a reading round: the answer and two classic slips —
// the next hour (the short hand has not reached it yet) and, from 5ふん on,
// the number the long hand points to read as minutes (4 → 4ふん instead of 20ぷん).
export function readingChoices(target, levelId, random = Math.random) {
  const hour = hourOf(target), minute = minuteOf(target);
  const at = (h, m) => normalizeMinutes((h % 12) * 60 + m);
  const candidates = [];
  if (levelId === 'hour') candidates.push(at(hour + 1, 0), at(hour + 11, 0), at(hour + 2, 0));
  else if (levelId === 'half') candidates.push(at(hour + 1, minute), at(hour, 30 - minute), at(hour + 11, minute), at(hour + 1, 30 - minute));
  else {
    const pointed = Math.floor(minute / 5);
    candidates.push(at(hour + 1, minute));
    if (minute % 5 === 0 && pointed && pointed !== minute) candidates.push(at(hour, pointed));
    const step = levelId === 'five' ? 5 : 1;
    candidates.push(at(hour, (minute + 30) % 60), at(hour + 11, minute), at(hour, (minute + 60 - 10 * step) % 60));
  }
  const unique = [target];
  for (const value of candidates) {
    if (unique.length === 3) break;
    if (!unique.some(item => timeText(item, levelId) === timeText(value, levelId))) unique.push(value);
  }
  for (let i = unique.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [unique[i], unique[j]] = [unique[j], unique[i]]; }
  return Object.freeze(unique.map(value => Object.freeze({ choiceId: `t${value}`, minutes: value, text: timeText(value, levelId) })));
}

// Six rounds: set the hands, then read, in turn. A set round starts the hands on
// the hour, one or two hours before (up to three for ちょうど), so a child who uses
// the ◀ ▶ buttons needs only a few taps.
export function buildClockRounds({ sessionId = 'clock', random = Math.random, levelId = 'hour' } = {}) {
  const level = clockLevel(levelId);
  const indexes = CLOCK_ACTIVITIES.map((_, index) => index);
  for (let i = indexes.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [indexes[i], indexes[j]] = [indexes[j], indexes[i]]; }
  const chosen = indexes.slice(0, CLOCK_ROUNDS).sort((a, b) => a - b).map(index => CLOCK_ACTIVITIES[index]);
  return Object.freeze(chosen.map((activity, round) => {
    const target = normalizeMinutes((activity.hour24 % 12) * 60 + pickMinute(level.id, random));
    const kind = round % 2 === 0 ? 'set' : 'read';
    const back = 1 + Math.floor(random() * (level.id === 'hour' ? 3 : 2));
    const start = normalizeMinutes(Math.floor(target / 60) * 60 - back * 60);
    return Object.freeze({
      problemId: `${sessionId}:clock:${round}`, contentId: `clock:${level.id}:${activity.id}:${target}`,
      skillId: `math.clock.${kind === 'set' ? 'set' : 'read'}.${level.id}`, kind, activity, part: partOfDay(activity.hour24),
      target, text: timeText(target, level.id), start: snapMinutes(start, level.step),
      choices: kind === 'read' ? readingChoices(target, level.id, random) : Object.freeze([]),
    });
  }));
}
