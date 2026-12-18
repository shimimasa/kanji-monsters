// The あいぼう grows in the main adventure: at each screen change, the questions answered
// and stages cleared since the last change give it XP (and the same into けいけんちの たね).
// Only counts are read, from the saved data together with its owner (so a save loaded,
// switched or reset is a fresh start, never a jump); the learning record is not changed.
import { subscribe } from '../core/eventBus.js';
import { gotomonService } from '../minigames/gotomonService.js';
import { adventureDelta } from '../minigames/adventureXp.js';

const CSS = `.yt-growth-toast{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));z-index:100050;transform:translateX(-50%);
display:flex;align-items:center;gap:10px;max-width:min(92vw,460px);padding:8px 16px 8px 8px;border-radius:16px;background:#fffdf3;color:#1f3a2e;
border:2px solid #6fb98f;box-shadow:0 8px 24px #0004;font:700 15px/1.4 "UDデジタル教科書体","Hiragino Sans",system-ui,sans-serif;pointer-events:none;
animation:yt-growth-in .35s ease-out}
.yt-growth-toast img{width:44px;height:44px;object-fit:contain;flex:none}
.yt-growth-toast b{color:#b45f06}
.yt-growth-toast small{display:block;font-size:13px;color:#3f6b55}
@keyframes yt-growth-in{from{opacity:0;transform:translate(-50%,-12px)}to{opacity:1;transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){.yt-growth-toast{animation:none}}`;

export function showGrowthToast(doc, service, reward, ms = 3600) {
  if (!doc?.body || !reward) return null;
  if (!doc.getElementById('yt-growth-style')) {
    const style = doc.createElement('style'); style.id = 'yt-growth-style'; style.textContent = CSS; doc.head?.append(style);
  }
  doc.querySelector('.yt-growth-toast')?.remove();
  const friend = service.getGotomonById?.(reward.gotomonId);
  const toast = doc.createElement('div'); toast.className = 'yt-growth-toast'; toast.setAttribute('role', 'status');
  if (friend?.imageUrl) { const img = doc.createElement('img'); img.src = friend.imageUrl; img.alt = ''; toast.append(img); }
  const text = doc.createElement('div');
  const line = doc.createElement('div');
  const name = friend?.name ?? 'あいぼう';
  line.append(reward.gainedXP > 0 ? `${name} ` : `${name}は もう Lv10！ `);
  if (reward.gainedXP > 0) { const xp = doc.createElement('b'); xp.textContent = `+${reward.gainedXP}XP`; line.append(xp); }
  const note = doc.createElement('small');
  note.textContent = [reward.levelUp ? `Lv${reward.after.level}に なった！` : '',
    reward.newLooks?.includes('evolve') ? 'しんかの へやで すがたを えらべるよ！' : '',
    `🌱 けいけんちの たね +${reward.earnedXP}`].filter(Boolean).join('　');
  text.append(line, note); toast.append(text);
  doc.body.append(toast);
  setTimeout(() => toast.remove(), ms);
  return toast;
}

export function installAdventureGrowth({ doc = globalThis.document, service = gotomonService, on = subscribe } = {}) {
  let last = null;
  const check = () => {
    const now = service.getAdventureCounts(), delta = adventureDelta(last, now);
    last = now;
    if (delta.fresh || (!delta.answered && !delta.cleared)) return null;
    const result = service.awardAdventureXP({ owner: now.owner, answered: delta.answered, cleared: delta.cleared });
    if (result.ok) showGrowthToast(doc, service, result.reward);
    return result;
  };
  check();
  // The save becomes readable a moment after start-up: take the starting counts then, so the
  // very first battle is counted even before any screen change.
  if (!last && typeof setInterval === 'function') {
    const prime = setInterval(() => {
      if (!last) last = service.getAdventureCounts() ?? null;
      if (last) clearInterval(prime);
    }, 500);
    prime?.unref?.();
  }
  on('changeScreen', () => { try { check(); } catch (error) { console.warn('あいぼうの成長を記録できませんでした', error); } });
  return { check };
}
