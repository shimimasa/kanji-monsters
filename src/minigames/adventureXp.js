// The あいぼう grows in the main adventure too (kanji battles, 学年まとめ, review, practice).
// Every answered question counts the same, right or wrong: the reward is for taking part,
// and the learning record itself is never read for correctness here.
export const ADVENTURE_XP_PER_ANSWER = 1;
export const ADVENTURE_ANSWER_CAP = 40;   // per screen change: one battle or quiz at most
export const ADVENTURE_CLEAR_XP = 10;
export const ADVENTURE_CLEAR_CAP = 3;

// けいけんちの たね: the shared jar. It gets as much as the あいぼう earned (even when the
// あいぼう is fully grown), never loses any by itself, and has no daily limit.
export const XP_BANK_MAX = 99999;

const whole = value => Number.isSafeInteger(value) && value > 0 ? value : 0;

export function adventureXP({ answered = 0, cleared = 0 } = {}) {
  return Math.min(ADVENTURE_ANSWER_CAP, whole(answered)) * ADVENTURE_XP_PER_ANSWER
    + Math.min(ADVENTURE_CLEAR_CAP, whole(cleared)) * ADVENTURE_CLEAR_XP;
}

// The jar after adding XP (capped, never negative).
export const depositXP = (bank, amount) => Math.min(XP_BANK_MAX, whole(bank) + whole(amount));

// What has changed since the last check: answers and clears, or a fresh start when the
// save changed (another player, a reset, a reload) so nothing is counted twice.
export function adventureDelta(last, now) {
  if (!last || !now || last.owner !== now.owner || now.answered < last.answered || now.cleared < last.cleared)
    return { fresh: true, answered: 0, cleared: 0 };
  return { fresh: false, answered: now.answered - last.answered, cleared: now.cleared - last.cleared };
}
