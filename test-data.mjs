// node data test — validates the bestiary without a browser
import { SPECIES, TYPES, CHART, typeMult, movesFor, habitatOf, statAt, makeMon, monStats, monBattleStats, furyProfile, archetypeOf, ARCHETYPES, xpFor, MOVES, MOVES2 } from './species.js';

let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL:', msg); } };

ok(SPECIES.length === 150, `expected 150 species, got ${SPECIES.length}`);

const names = new Set(), ids = new Set();
for (const sp of SPECIES) {
  ok(!ids.has(sp.id), `dup id ${sp.id}`); ids.add(sp.id);
  ok(sp.name && sp.name.length >= 3 && sp.name.length <= 12, `bad name ${sp.name}`);
  if (!sp.legend && sp.id < 144) {
    ok(!names.has(sp.name), `dup name ${sp.name}`); names.add(sp.name);
  }
  ok(TYPES.includes(sp.type), `bad type ${sp.type} on ${sp.name}`);
  ok(ARCHETYPES.includes(archetypeOf(sp)), `bad archetype on ${sp.name}`);
  for (const k of ['hp','atk','def','spd']) ok(sp.base[k] > 0, `bad stat ${k} on ${sp.name}`);
  ok(sp.catchRate > 0 && sp.catchRate <= 1, `bad catchRate on ${sp.name}`);
  const mv = movesFor(sp);
  ok(mv.length === 2 && mv.every(m => m.pow > 0), `bad moves on ${sp.name}`);
  if (sp.evolvesTo !== null) {
    const e = SPECIES[sp.evolvesTo];
    ok(e && e.stage === sp.stage + 1 && e.line === sp.line, `bad evo ${sp.name} -> ${sp.evolvesTo}`);
    ok(sp.evoLv > 3 && sp.evoLv < 45, `weird evoLv ${sp.evoLv} on ${sp.name}`);
  }
  ok(typeof habitatOf(sp) === 'string', `habitat missing on ${sp.name}`);
}

// every type appears in the lines
const typeCount = {};
for (const sp of SPECIES) typeCount[sp.type] = (typeCount[sp.type] || 0) + 1;
for (const t of TYPES) ok(typeCount[t] > 0, `no species of type ${t}`);

// type chart sanity
for (const a of TYPES) {
  const c = CHART[a];
  ok(c && c.x2 && c.x05 && c.x0, `chart missing for ${a}`);
  ok(c.x2.every(d => TYPES.includes(d)) && c.x05.every(d => TYPES.includes(d)) && c.x0.every(d => TYPES.includes(d)),
    `chart refs bad type for ${a}`);
}
ok(typeMult('FIR','GRS') === 2, 'FIR should beat GRS');
ok(typeMult('WTR','FIR') === 2, 'WTR should beat FIR');
ok(typeMult('NRM','GHO') === 0, 'NRM vs GHO immune');
ok(typeMult('ELE','GND') === 0, 'ELE vs GND immune');
ok(typeMult('WTR','GRS') === 0.5, 'WTR vs GRS resisted');

// moves cover all types
for (const t of TYPES) ok(MOVES[t] && MOVES2[t], `missing move for ${t}`);

// instance stats
const m = makeMon(0, 5);
ok(m.hp === statAt(SPECIES[0].base.hp, 5) && m.hp > 0, 'makeMon hp');
const s = monStats(m);
ok(s.atk > 0 && s.def > 0 && s.spd > 0, 'monStats positive');
ok(xpFor(10) > xpFor(5), 'xp curve increasing');

// Endangered Fury profiles scale upward with rarity
const commonFury = furyProfile(SPECIES[0]);
const rareFury = furyProfile(SPECIES[2]);
const legendFury = furyProfile(SPECIES[146]);
ok(commonFury.threshold < rareFury.threshold, 'rare fury triggers earlier');
ok(rareFury.atk < legendFury.atk, 'legendary/endangered fury is stronger');
const fm = makeMon(2, 20);
fm.fury = true;
ok(monBattleStats(fm).atk > monStats(fm).atk, 'fury boosts attack');
ok(monBattleStats(fm).def < monStats(fm).def, 'fury lowers defense');
const lowDefMon = makeMon(15, 1);
lowDefMon.fury = true;
ok(monBattleStats(lowDefMon).def < monStats(lowDefMon).def, 'fury lowers low defense');

// simulate a battle exchange to sanity check damage range
function dmg(atk, def, mult) { return Math.max(1, Math.round(atk * mult * (30 / (30 + def)) * 1)); }
const low = makeMon(3, 5), high = makeMon(0, 50);
ok(dmg(monStats(high).atk, 20, 1) > dmg(monStats(low).atk, 20, 1), 'level scaling works');

// legendaries flagged
ok(SPECIES.filter(s => s.legend).length === 4, '4 legendaries');

console.log(`Species: ${SPECIES.length}, types:`, typeCount);
console.log(fail === 0 ? 'ALL DATA TESTS PASSED' : `${fail} FAILURES`);
process.exit(fail ? 1 : 0);
