// sound.js — записанные звуки: удары и шаги с вариантами, фоны мест, шесть музыкальных тем. Чего нет среди записей, доигрывает синтез из audio.js
const BASE = 'assets/snd/', MG = 1.35;
//       сколько записей, громкость, разброс высоты, сколько штук сразу
const SM = {
  step_wood: [6, .75, .06, 4], step_stone: [6, .7, .06, 4], step_metal: [6, .62, .05, 4], step_wet: [6, .7, .06, 4], step_soft: [6, .7, .07, 4],
  revolver: [3, 1, .03, 4], shotgun: [2, 1.1, .03, 3], smg: [3, .8, .05, 6], sniper: [1, 1.15, .03, 3], tesla: [2, .55, .06, 3], cutter: [1, .8, .04, 3], nade: [1, .8, .04, 3], reload: [1, .75, .03, 2],
  cannon: [4, 1.25, .07, 7], boom: [2, 1.15, .07, 5], hit: [3, .8, .08, 5], splat: [2, .7, .09, 4], break: [1, .7, .09, 4],
  growl: [3, .62, .09, 4], shriek: [2, .55, .08, 3], dieinf: [2, .62, .09, 4], scare: [1, .9, .02, 1], hurt: [3, .6, .04, 2],
  launch: [1, .7, .02, 1], dock: [1, .9, .02, 2], sail: [1, .55, .07, 2], door: [1, .85, .04, 3], coin: [1, .5, .04, 2], quest: [1, .6, 0, 1], bell: [1, .75, .01, 3], groan: [2, .6, .08, 2], horn: [1, .55, .02, 1]
};
// какие темы звучат в каком настроении: первая — главная, дальше по кругу
const PL = {
  space: ['space', 'sail'], fly: ['sail', 'space'], steam: ['steam', 'space'], diesel: ['steam', 'space'], cyber: ['steam', 'space'], solar: ['sail', 'space'], ocean: ['sail', 'space'], waste: ['space'], ice: ['space'], bio: ['space'], bell: ['space'],
  market: ['steam', 'tavern'], fuel: ['tavern', 'steam'], tavern: ['tavern'], combat: ['combat'], horror: ['horror']
};
const CALM = { space: 1, fly: 1, waste: 1, ice: 1, bio: 1, bell: 1, solar: 1, ocean: 1, steam: 1, diesel: 1, cyber: 1 }; // между темами слышен сам мир
export class Bank {
  constructor(A) { this.A = A; this.C = A.C; this.b = {}; this.n = {}; this.last = {}; this.mb = new Map(); this.wait = {}; this.pos = {}; this.bad = {}; this.bd = {}; this.now = null; this.load(); }
  async get(n) { const r = await fetch(`${BASE}${n}.mp3`); if (!r.ok) throw new Error(n); return this.C.decodeAudioData(await r.arrayBuffer()); }
  async load() {
    const Q = []; for (const k in SM) for (let i = 1; i <= SM[k][0]; i++) Q.push([k, i]);
    const run = async () => { while (Q.length) { const [k, i] = Q.shift(); try { const b = await this.get(k + i), d = b.getChannelData(0); let p = 0; for (let j = 0; j < d.length; j += 3) p = Math.max(p, Math.abs(d[j])); let s = 0; while (s < d.length && Math.abs(d[s]) < p * .03) s++; (this.b[k] = this.b[k] || []).push({ b, at: Math.max(0, s / b.sampleRate - .003) }); } catch { this.miss = (this.miss || 0) + 1; } } }; // mp3 приносит с собой тишину в начале, пропускаем её
    await Promise.all([run(), run(), run(), run()]); this.ready = 1; this.theme('combat');
  }
  one(k, v = 1, rate = 1, delay = 0, out = this.A.sfx) {
    const S = SM[k], L = this.b[k]; if (!S || !L || !L.length) return false; if ((this.n[k] || 0) >= S[3]) return true; let i = Math.random() * L.length | 0; if (L.length > 1 && i === this.last[k]) i = (i + 1) % L.length; this.last[k] = i;
    const C = this.C, s = C.createBufferSource(), g = C.createGain(); s.buffer = L[i].b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * S[2]); g.gain.value = v * S[1]; s.connect(g); g.connect(out); this.n[k] = (this.n[k] || 0) + 1; s.onended = () => { this.n[k]--; g.disconnect(); }; s.start(C.currentTime + delay, L[i].at); return true;
  }
  // ---------- музыка: темы перетекают друг в друга и помнят, где остановились ----------
  theme(n) {
    const q = this.mb.get(n); if (q) { this.mb.delete(n); this.mb.set(n, q); return q; } if (this.wait[n] || this.bad[n]) return null; this.wait[n] = 1;
    this.get('m_' + n).then(b => { this.mb.set(n, b); for (const k of this.mb.keys()) if (this.mb.size > 3 && k !== n && k !== 'combat' && k !== this.now?.n) this.mb.delete(k); }, () => this.bad[n] = 1).finally(() => this.wait[n] = 0); return null;
  }
  halt(f = 1.1) { const w = this.now; if (!w) return; const T = this.C.currentTime, p = T - w.t0 + w.off; this.pos[w.n] = p > w.dur - 14 || w.n === 'combat' ? 0 : p; w.g.gain.cancelScheduledValues(T); w.g.gain.setTargetAtTime(0, T, f); w.s.stop(T + f * 6); this.now = null; }
  music(key) {
    const T = this.C.currentTime, L = PL[key] || PL.space; if (key !== this.key) { if (key !== this.kq) { this.kq = key; this.kt = T; } if (this.key && T - this.kt < (key === 'combat' ? .15 : 1.4)) return; const was = this.key; this.key = key; this.li = 0; this.gap = 0; if (this.now && !(!this.now.tail && (L[0] === this.now.n || (key === 'space' || key === 'fly') && L.includes(this.now.n)))) this.halt(key === 'combat' ? .35 : was === 'combat' ? 1.8 : 1.1); }
    const w = this.now; if (w && !w.tail && T > w.t0 - w.off + w.dur - 5.5) { w.tail = 1; this.pos[w.n] = 0; this.li = L.indexOf(w.n) + 1; this.gap = T + (CALM[key] ? 14 + Math.random() * 22 : 1.2); }
    if ((!w || w.tail) && T > (this.gap || 0)) {
      const n = L[(this.li || 0) % L.length], b = this.theme(n); if (this.bad[n]) return; if (!b) return; const C = this.C, s = C.createBufferSource(), g = C.createGain(), off = this.pos[n] || 0; s.buffer = b; s.connect(g); g.connect(this.A.mus); g.gain.setValueAtTime(.0001, T); g.gain.linearRampToValueAtTime(MG, T + (key === 'combat' ? .25 : off ? 2.6 : 1)); s.onended = () => g.disconnect(); s.start(T, off); this.now = { n, s, g, t0: T, off, dur: b.duration };
    }
  }
  // ---------- фоны мест: бесшовное кольцо из записи ----------
  ring(b) {
    const C = this.C, R = b.sampleRate, s = Math.round(.06 * R), n = b.length - s * 2, f = Math.round(1.2 * R), o = C.createBuffer(b.numberOfChannels, n - f, R); for (let c = 0; c < b.numberOfChannels; c++) { const a = b.getChannelData(c), d = o.getChannelData(c); d.set(a.subarray(s, s + n - f)); for (let i = 0; i < f; i++) { const k = i / f * Math.PI / 2; d[i] = a[s + i] * Math.sin(k) + a[s + n - f + i] * Math.cos(k); } } return o;
  }
  beds(W, eng) {
    const C = this.C, T = C.currentTime; for (const k in W) if (W[k] > .01 && !this.bd[k]) { const q = this.bd[k] = { l: 0, t: T }; this.get('a_' + k).then(b => { q.g = C.createGain(); q.g.gain.value = 0; q.s = C.createBufferSource(); q.s.buffer = this.ring(b); q.s.loop = true; q.s.connect(q.g); q.g.connect(this.A.amb); q.s.start(0, Math.random() * 20); }, () => q.bad = 1); }
    for (const k in this.bd) { const q = this.bd[k], v = W[k] || 0; if (!q.g) continue; if (Math.abs(v - q.l) > .004) { q.g.gain.setTargetAtTime(v, T, k === 'engine' ? .35 : .9); q.l = v; } if (v > .01) q.t = T; else if (T - q.t > 40) { q.s.stop(); q.g.disconnect(); delete this.bd[k]; } }
    const e = this.bd.engine; if (e && e.s) e.s.playbackRate.setTargetAtTime(.78 + eng * .55, T, .4);
  }
}
