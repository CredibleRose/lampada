// progress.js — опыт, навыки, костюмы, амулеты, гаджеты
export const SKILLS = {
  // ветка: [название, описание, максимум, требование, эффект за ступень]
  aim: { b: 0, n: 'Твёрдая рука', d: 'Прицел сводится быстрее: +18% за ступень.', m: 3, fx: x => ({ focus: 1 + .18 * x }) }, rec: { b: 0, n: 'Упор в плечо', d: 'Отдача меньше на 12% за ступень.', m: 3, r: 'aim', fx: x => ({ recoil: 1 - .12 * x }) }, crit: { b: 0, n: 'Точка на выдохе', d: 'Выстрел с полностью сведённым прицелом сильнее: +12% за ступень.', m: 3, r: 'rec', fx: x => ({ crit: 1 + .12 * x }) }, sweet: { b: 0, n: 'Ритм перезарядки', d: 'Окно идеальной перезарядки шире на 25% за ступень.', m: 2, r: 'aim', fx: x => ({ sweet: 1 + .25 * x }) }, kill: { b: 0, n: 'Не останавливайся', d: 'После убийства 4 секунды прицел не разъезжается на бегу.', m: 1, r: 'crit', fx: () => ({ flow: 1 }) },
  hp: { b: 1, n: 'Морская закалка', d: '+15 к здоровью за ступень.', m: 4, fx: x => ({ hp: 15 * x }) }, reg: { b: 1, n: 'Второе дыхание', d: 'Здоровье возвращается быстрее и раньше.', m: 2, r: 'hp', fx: x => ({ regen: 1 + .5 * x }) }, roll: { b: 1, n: 'Кувырок юнги', d: 'Перекат дальше, неуязвимость дольше.', m: 2, r: 'hp', fx: x => ({ roll: 1 + .15 * x }) }, med: { b: 1, n: 'Полевой лекарь', d: 'Аптечки лечат на 30% больше и быстрее.', m: 2, r: 'reg', fx: x => ({ med: 1 + .3 * x }) }, last: { b: 1, n: 'Ещё не всё', d: 'Раз в минуту смертельный удар оставляет одну искру жизни.', m: 1, r: 'med', fx: () => ({ last: 1 }) },
  loot: { b: 2, n: 'Глаз старьёвщика', d: 'Больше деталей и патронов с врагов.', m: 3, fx: x => ({ loot: 1 + .25 * x }) }, gad: { b: 2, n: 'Карманы инженера', d: '+1 заряд гаджета за ступень.', m: 2, r: 'loot', fx: x => ({ gad: x }) }, blast: { b: 2, n: 'Направленный взрыв', d: 'Взрывы сильнее на 20% за ступень и меньше задевают тебя.', m: 2, r: 'gad', fx: x => ({ blast: 1 + .2 * x }) }, mel: { b: 2, n: 'Тяжёлый приклад', d: 'Удар прикладом вдвое сильнее, добивает оглушённых.', m: 1, r: 'loot', fx: () => ({ melee: 2 }) }, ammo: { b: 2, n: 'Запасливый', d: 'Магазины вместительнее на 10% за ступень.', m: 2, r: 'mel', fx: x => ({ mag: 1 + .1 * x }) },
};
export const BRANCH = ['Стрелок', 'Живучесть', 'Инженер'];
// костюмы меняют внешний вид героя
export const SUITS = {
  coat: { n: 'Пальто курьера', a: 'coat', d: 'Тёплое, с жёлтым шарфом. Торговцы узнают издалека: скидка 10%.', fx: { shop: .9 }, own: 1 },
  jacket: { n: 'Лётная куртка', a: 'jacket', d: 'Лёгкая. Бег быстрее на 8%, прицел меньше сбивается на ходу.', fx: { speed: 1.08, move: 1.3 }, c: 420 },
  armor: { n: 'Бронежилет абордажника', a: 'armor', d: 'Урон меньше на 30%, но бег медленнее на 6%.', fx: { armor: .7, speed: .94 }, c: 900 },
  suit: { n: 'Скафандр глубокого космоса', a: 'suit', d: 'Для мёртвых кораблей: кислород, фонарь ярче, урон от чужих меньше на 35%.', fx: { alien: .65, lamp: 1.6, armor: .88 }, c: 1400 },
};
export const CHARMS = {
  watch: { n: 'Часы Агаты', d: 'Перезарядка быстрее на 12%.', fx: { reload: 1.12 } }, feather: { n: 'Перо со станции «Ласточка»', d: 'Перекат восстанавливается вдвое быстрее.', fx: { roll2: 2 } }, coin: { n: 'Счастливый люмен', d: '+30% денег с врагов.', fx: { money: 1.3 } }, tooth: { n: 'Зуб ползуна', d: 'Урон чужим +15%.', fx: { hunt: 1.15 } }, ember: { n: 'Уголёк', d: 'Раненый (меньше трети здоровья) бьёт на 25% сильнее.', fx: { rage: 1.25 } }, lens: { n: 'Осколок линзы', d: 'Прицел сводится на 20% быстрее.', fx: { focus: 1.2 } }, scale: { n: 'Чешуя Келпи', d: '+20 к здоровью.', fx: { hp: 20 } }, frost: { n: 'Ледяная слеза', d: 'Попадания в ноги замедляют врага.', fx: { slow: 1 } },
};
export const GADGETS = { frag: { n: 'Осколочная граната', d: 'Старый добрый способ открыть разговор.', m: 3, own: 1 }, arc: { n: 'Дуговая мина', d: 'Прилипает и бьёт током всех, кто рядом, шесть секунд.', m: 2, c: 300 }, slow: { n: 'Колба вязкого времени', d: 'Враги в облаке двигаются втрое медленнее.', m: 2, c: 380 }, wall: { n: 'Складной щит', d: 'Укрытие там, где его забыли построить. Держится 20 секунд.', m: 2, c: 340 } };
export const xpFor = l => Math.round(120 * Math.pow(l, 1.45));
export class Progress {
  constructor(d) { Object.assign(this, { xp: 0, lvl: 1, pts: 1, sk: {}, suit: 'coat', suits: ['coat'], charms: [], on: [null, null], gad: 'frag', gads: ['frag'], n: 3 }, d || {}); this.calc(); }
  data() { const { xp, lvl, pts, sk, suit, suits, charms, on, gad, gads, n } = this; return { xp, lvl, pts, sk, suit, suits, charms, on, gad, gads, n }; }
  calc() { const X = this.X = { dmg: 1, focus: 1, recoil: 1, crit: 1, sweet: 1, hp: 0, regen: 1, roll: 1, roll2: 1, med: 1, loot: 1, gad: 0, blast: 1, melee: 1, mag: 1, shop: 1, speed: 1, move: 1, armor: 1, alien: 1, lamp: 1, reload: 1, money: 1, hunt: 1, rage: 1 }; const add = o => { for (const k in o) if (k === 'hp' || k === 'gad') X[k] += o[k]; else if (X[k] === undefined) X[k] = o[k]; else X[k] *= o[k]; }; for (const k in this.sk) if (SKILLS[k]) add(SKILLS[k].fx(this.sk[k])); add(SUITS[this.suit].fx); for (const c of this.on) if (c && CHARMS[c]) add(CHARMS[c].fx); return X; }
  can(k) { const s = SKILLS[k], l = this.sk[k] || 0; return this.pts > 0 && l < s.m && (!s.r || (this.sk[s.r] || 0) > 0); }
  learn(k) { if (!this.can(k)) return false; this.sk[k] = (this.sk[k] || 0) + 1; this.pts--; this.calc(); return true; }
  gain(n) { this.xp += n; let up = 0; while (this.xp >= xpFor(this.lvl)) { this.xp -= xpFor(this.lvl); this.lvl++; this.pts++; up++; } return up; }
  max() { return GADGETS[this.gad].m + this.X.gad; }
}
