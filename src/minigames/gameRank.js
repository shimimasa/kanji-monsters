import { scoreRank } from './scoreRank.js';
import { NEW_GAME_CONTENT } from './balancedEight/content.js';
import { CLOCK_ROUNDS } from './gotomonClock/clockContent.js';
import { RANK_COINS } from './gotomonInvest/investContent.js';

// The eight six-question games have a complete run of six answers. Their rank
// must not ask for an eighth correct answer, regardless of companion bonuses.
export function gameRank(gameId, score, correct) {
  // おみせ とうし: the rank is the coins at the end (prices follow the news, not chance).
  if (gameId === 'gotomonInvest') {
    const coins = Math.max(0, Number(score) || 0), steps = [['S', RANK_COINS.S], ['A', RANK_COINS.A], ['B', RANK_COINS.B]];
    const reached = steps.find(([, need]) => coins >= need), rank = reached?.[0] ?? 'C';
    const nextStep = steps[steps.findIndex(([name]) => name === rank) - 1] ?? (rank === 'C' ? steps[2] : null);
    return { rank, next: nextStep?.[0] ?? null, points: nextStep ? nextStep[1] - coins : 0, neededCorrect: 0,
      goal: nextStep ? `あと ${nextStep[1] - coins}コインで ${nextStep[0]}ランク。ニュースを よく 読もう` : 'Sランク！ ニュースを 読む ちから ばっちり' };
  }
  const total = NEW_GAME_CONTENT[gameId]?.rounds.length ?? (gameId === 'gotomonClock' ? CLOCK_ROUNDS : undefined);
  if (!total) return scoreRank(gameId, score, correct);
  const answered = Math.max(0, Math.min(total, Number(correct) || 0));
  const steps = [0, Math.ceil(total / 3), Math.ceil(total * 2 / 3), total];
  const ranks = ['C', 'B', 'A', 'S'];
  let index = 0;
  for (let i = 1; i < steps.length; i++) if (answered >= steps[i]) index = i;
  const next = ranks[index + 1] ?? null;
  return {
    rank: ranks[index], next, points: 0,
    neededCorrect: next ? steps[index + 1] - answered : 0,
    goal: next ? `つぎは ${steps[index + 1]}つの お題を たしかめよう` : '6つの お題を たしかめたね！',
  };
}
