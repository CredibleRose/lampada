// cast.js — кто как выглядит: облик героя по костюму, горожане, враги
import { Human, loadHumans, loadAvatar } from './human.js';
import { holdOf } from './weapons.js';
import { wear, garbOf } from './garb.js';
const S = (a, o) => ({ a, ...o });
// герой — временная модель-мужчина (тело Rocketbox, одежда и лицо с листов героя)
export const SUIT_A = { coat: 'hm_coat', jacket: 'hm_jacket', armor: 'hm_armor', suit: 'hm_suit' };
const C = { // роль: варианты облика
  folk: [S('m05'), S('mgar'), S('f07'), S('mdel'), S('m04'), S('f04')], barmaid: [S('f04'), S('f09')], barman: [S('m05')], clerk: [S('mc2'), S('f14')], sailor: [S('m07'), S('m13'), S('mc3')], smith: [S('mfir5'), S('mdel')], steambot: [S('mber', { sat: .3, val: .8 })], gent: [S('mc2'), S('mc3'), S('m18')], punk: [S('fb2'), S('m13', { hue: 2.2 })], tvhead: [S('mswat', { sat: .4 })], tvhead2: [S('mswat', { hue: 2 })], solar: [S('f07'), S('f15'), S('m04')], gardener: [S('f15'), S('mgar')], soldier: [S('mswat'), S('mber')], worker: [S('mdel'), S('mfire'), S('m05')], scav: [S('m07', { sat: .6 }), S('mgar', { sat: .5 })], raider: [S('mber', { hue: .3, sat: .8 }), S('mb4', { sat: .7 })], fisher: [S('m13'), S('mgar')], fishmaid: [S('f04', { hue: 2.6 })], monk: [S('m18', { sat: .4 }), S('mc3', { hue: 3 })], crystal: [S('fb3', { sat: .3 })], shroom: [S('mgar', { hue: 1.2 })], shroom2: [S('f07', { hue: 3.4 })], bell: [S('m18')], survivor: [S('mfire'), S('fmed')], courier: [S('f09'), S('m07'), S('mdel')], broken: [S('m03', { rot: 1 }), S('mfire', { rot: 1 }), S('mc3', { rot: 1 }), S('fb2', { rot: 1 }), S('mdel', { rot: 1 })], weeper: [S('mfir5', { rot: 1, k: 1.08 })]
};
const TOWN = { kuranty: ['gent', 'clerk', 'courier', 'barmaid', 'folk', 'folk', 'gent'], liven: ['punk', 'punk', 'tvhead', 'courier'], lo: ['solar', 'gardener', 'solar', 'barmaid'], gar: ['worker', 'worker', 'soldier'], pogost: ['scav', 'scav', 'raider', 'survivor'], bezdon: ['fisher', 'fishmaid', 'sailor', 'barmaid'], stuzhen: ['monk', 'crystal', 'clerk'], micel: ['shroom', 'shroom2'], port: ['courier', 'sailor', 'barmaid', 'gent', 'folk', 'clerk', 'sailor'] };
const ha = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const specOf = (look, who, seed) => { const L = C[look] || C.courier; return L[(who ? ha(who) : seed ?? Math.random() * 1e6 | 0) % L.length]; };
export function crowdSpec(town, i) { const L = TOWN[town] || TOWN.port, q = specOf(L[(i * 5 + 1) % L.length], 0, i * 7 + 3); return { ...q, gs: i * 5 + (i >> 2), k: (q.k || 1) * (.95 + (i * 37 % 11) / 100), hue: (q.hue || 0) + (i % 3 ? 0 : (i * 1.7) % 1.1 - .55) }; }
export async function loadCast(suit) { await loadHumans([SUIT_A[suit] || 'hm_coat', 'm07', 'mc2']); }
// чужие и чудовища остаются как есть, людям — одежда их мира
const BARE = new Set(['broken', 'weeper', 'steambot', 'tvhead', 'tvhead2', 'bell']);
export function makeBiped(look, o = {}) { let sp = o.spec || specOf(look, o.who, o.seed); if (!BARE.has(look) && !sp.rot && !o.bare) { const G = garbOf(sp.a, look, { who: o.who === 'Прохожий' ? '' : o.who, town: o.town, seed: o.seed ?? sp.gs }); sp = { ...sp, dye: G.dye, hide: (sp.hide || 0) | 8, sat: 1, hue: 0, val: 1 }; sp.garb = G.L; } const st = { ...o.style }; if (st.hunch) st.hunch *= .6; const h = new Human({ ...sp, mood: o.mood }, { scale: o.scale, style: st }); h.look = look; if (sp.garb) { h.onDress = q => wear(q, sp.garb); if (h.mesh) wear(h, sp.garb); } return h; }
// вязаный шарф модели скрыт: вместо него — живой
const heroSpec = suit => { const a = SUIT_A[suit] || 'hm_coat'; return { a, hero: a === 'hm_coat' ? 1 : 0, hide: a === 'hm_coat' ? 32 : 0 }; };
export function makeHero(suit) { const h = new Human(heroSpec(suit), {}); h.hero = 1; return h; }
export async function dressHero(h, suit) { try { const s = heroSpec(suit); h.dress(await loadAvatar(s.a), s); h.fit && h.fit.suit(s.a); } catch (e) { console.warn('костюм не загрузился', e); } }
