// species.js — the MON64 bestiary: 150 procedurally generated species.
// Pure data/logic module: importable from node for testing (no three.js, no DOM).

export function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TYPES = ['NRM','FIR','WTR','GRS','ELE','ROC','GND','FLY','PSY','BUG','GHO','DRG'];

export const TYPE_NAMES = {
  NRM:'NORMAL', FIR:'FIRE', WTR:'WATER', GRS:'GRASS', ELE:'ELECTRIC', ROC:'ROCK',
  GND:'GROUND', FLY:'FLYING', PSY:'PSYCHIC', BUG:'BUG', GHO:'GHOST', DRG:'DRAGON'
};
export const TYPE_COLORS = {
  NRM: 0xc8b898, FIR: 0xf07838, WTR: 0x58a8e8, GRS: 0x78c858, ELE: 0xf0d040, ROC: 0xa89878,
  GND: 0xd0a050, FLY: 0xa8c8e8, PSY: 0xe878b8, BUG: 0xa8c048, GHO: 0x8878c8, DRG: 0x7868e0,
};

export const ARCHETYPES = ['cute', 'tough', 'weird'];
const TYPE_ARCHETYPE = {
  NRM: 'cute', WTR: 'cute', GRS: 'cute', FLY: 'cute',
  FIR: 'tough', ROC: 'tough', GND: 'tough', DRG: 'tough',
  ELE: 'weird', PSY: 'weird', BUG: 'weird', GHO: 'weird',
};
export function archetypeForType(type) { return TYPE_ARCHETYPE[type] || 'cute'; }
export function archetypeOf(sp) { return sp.archetype || archetypeForType(sp.type); }

// attacking type -> defending types multiplier
export const CHART = {
  NRM: { x2: [],              x05: ['ROC'],            x0: ['GHO'] },
  FIR: { x2: ['GRS','BUG'],   x05: ['WTR','ROC','FIR','DRG'], x0: [] },
  WTR: { x2: ['FIR','ROC','GND'], x05: ['WTR','GRS','DRG'],   x0: [] },
  GRS: { x2: ['WTR','ROC','GND'], x05: ['FIR','GRS','FLY','BUG','DRG'], x0: [] },
  ELE: { x2: ['WTR','FLY'],   x05: ['GRS','ELE','DRG'], x0: ['GND'] },
  ROC: { x2: ['FIR','FLY','BUG'], x05: ['GND','ROC'],    x0: [] },
  GND: { x2: ['FIR','ELE','ROC'], x05: ['GRS','BUG'],    x0: ['FLY'] },
  FLY: { x2: ['GRS','BUG'],   x05: ['ELE','ROC'],        x0: [] },
  PSY: { x2: ['GND','GHO'],   x05: ['PSY','BUG'],        x0: [] },
  BUG: { x2: ['GRS','PSY'],   x05: ['FIR','FLY','GHO','ROC'], x0: [] },
  GHO: { x2: ['PSY','GHO'],   x05: ['NRM'],              x0: ['NRM'] },
  DRG: { x2: ['DRG'],         x05: [],                   x0: [] },
};

export function typeMult(atkType, defType) {
  const c = CHART[atkType];
  if (c.x0.includes(defType)) return 0;
  if (c.x2.includes(defType)) return 2;
  if (c.x05.includes(defType)) return 0.5;
  return 1;
}

// per-type signature moves (every mon also knows TACKLE)
export const MOVES = {
  TACKLE: { name: 'TACKLE',    type: 'NRM', pow: 7 },
  NRM: { name: 'SLAM',         type: 'NRM', pow: 7 },
  FIR: { name: 'EMBER SPIT',   type: 'FIR', pow: 7 },
  WTR: { name: 'BUBBLE SHOT',  type: 'WTR', pow: 7 },
  GRS: { name: 'VINE LASH',    type: 'GRS', pow: 7 },
  ELE: { name: 'SPARK NIP',    type: 'ELE', pow: 7 },
  ROC: { name: 'ROCK TOSS',    type: 'ROC', pow: 7 },
  GND: { name: 'MUD SLAP',     type: 'GND', pow: 7 },
  FLY: { name: 'GUST PECK',    type: 'FLY', pow: 7 },
  PSY: { name: 'MIND WAVE',    type: 'PSY', pow: 7 },
  BUG: { name: 'FURY SWARM',   type: 'BUG', pow: 7 },
  GHO: { name: 'HEX TOUCH',    type: 'GHO', pow: 7 },
  DRG: { name: 'DRAKE FANG',   type: 'DRG', pow: 7 },
};
// stage-2 signature upgrade
export const MOVES2 = {
  NRM: { name: 'MEGA SLAM',    type: 'NRM', pow: 10 },
  FIR: { name: 'FLARE BURST',  type: 'FIR', pow: 10 },
  WTR: { name: 'TORPEDO',      type: 'WTR', pow: 10 },
  GRS: { name: 'THORN STORM',  type: 'GRS', pow: 10 },
  ELE: { name: 'VOLT CANNON',  type: 'ELE', pow: 10 },
  ROC: { name: 'BOULDER RAM',  type: 'ROC', pow: 10 },
  GND: { name: 'QUAKE DIG',    type: 'GND', pow: 10 },
  FLY: { name: 'DIVE BOMB',    type: 'FLY', pow: 10 },
  PSY: { name: 'PSY SCREAM',   type: 'PSY', pow: 10 },
  BUG: { name: 'MEGA SWARM',   type: 'BUG', pow: 10 },
  GHO: { name: 'SOUL REND',    type: 'GHO', pow: 10 },
  DRG: { name: 'WYVERN RAGE',  type: 'DRG', pow: 10 },
};

export function movesFor(sp) {
  const m = [MOVES.TACKLE, MOVES[sp.type]];
  if (sp.stage === 2 || sp.legend) m[1] = MOVES2[sp.type];
  return m;
}

// palettes per type: [main, secondary] candidate colors
const PAL = {
  NRM: [[0xc8a888,0xf0e0c8],[0xa89878,0xe0d8b8],[0xb8b0a0,0xf0ece0],[0xd0a878,0xf8e8d0]],
  FIR: [[0xe05838,0xf8b830],[0xd84028,0xf8d858],[0xc83818,0xf88838],[0xe86828,0x802818]],
  WTR: [[0x4898d8,0xa8d8f0],[0x3868c8,0x88c8e8],[0x58b0d8,0xe0f0f8],[0x2878a8,0x68d0c8]],
  GRS: [[0x58a83c,0xb8e088],[0x388828,0x88c858],[0x68b840,0xd0e8a0],[0x489030,0x387028]],
  ELE: [[0xf0d040,0xf8f0a0],[0xe8c020,0xfff8c8],[0xf8e048,0xc89020],[0xd8b028,0x786818]],
  ROC: [[0x989088,0xc8c0b0],[0x807868,0xb0a890],[0xa89880,0x686050],[0x887858,0xd0c8b8]],
  GND: [[0xb08850,0xe0c898],[0x987038,0xc8a870],[0xc09858,0x785828],[0xa88048,0xe8d8b0]],
  FLY: [[0xe8e8f0,0xa8c8e8],[0xd0d8e0,0x88a8c8],[0xf0e8d8,0xc8a888],[0xc8e0f0,0x6888a8]],
  PSY: [[0xd858a8,0xf8b8e0],[0xa848d8,0xe0b8f8],[0xe078b8,0x883068],[0xc860c0,0xf8e0f0]],
  BUG: [[0x88a838,0xd0e088],[0x68b848,0x385828],[0xa8c048,0x587028],[0x789030,0xe0f0b0]],
  GHO: [[0x6858a8,0xa898d8],[0x483880,0x8878b8],[0x5848a0,0xc0b8e0],[0x382860,0x7868a8]],
  DRG: [[0x6858d8,0xb0a8f0],[0x4870c8,0x88c0f0],[0x7858e0,0xd0c8f8],[0x3858b8,0xf0d858]],
};

const SYL = {
  NRM: ['pudg','fluff','whisk','mous','ham','dood','pupp','kit','bunn','wob'],
  FIR: ['py','cind','blaz','char','em','scor','flam','ign','kind','ash'],
  WTR: ['aqu','bub','drip','cor','hy','squip','plash','mar','gil','damp'],
  GRS: ['leaf','vin','moss','thorn','sprig','pet','fern','bloom','seed','shrub'],
  ELE: ['volt','zap','jolt','amp','spark','thun','watt','bolt','fuzz','shock'],
  ROC: ['gran','boul','crag','slat','peb','gem','quartz','marb','cob','sed'],
  GND: ['mud','dust','terr','sand','grub','digg','loam','clay','silt','burr'],
  FLY: ['wing','gust','aer','swift','plume','beak','flit','soar','feath','drift'],
  PSY: ['mind','psi','tele','kine','zen','lum','oracle','murm','dream','halo'],
  BUG: ['pill','mant','wasp','craw','silk','gnat','mite','wee','chit','larv'],
  GHO: ['shad','wisp','grim','phan','dusk','hex','mour','eer','spook','veil'],
  DRG: ['drak','wyr','scal','fang','rex','dra','ser','tyr','vish','gon'],
};
const SUF0 = ['let','bit','kin','poo','ling','ly','boo','mite','bud','pip','ette','sy'];
const SUF1 = ['ox','oon','zor','dor','mite','wing','fin','maw','horn','tail','rax','dile'];
const SUF2 = ['odon','orax','izard','emoth','orius','aking','osaur','ydra','otron','antor','egon','ulf'];

// body archetypes weighted per type
const BODIES = {
  NRM: ['ball','quad','blob','box','quad'],
  FIR: ['quad','ball','cone','serpent','quad'],
  WTR: ['fish','ball','blob','serpent','quad'],
  GRS: ['shroom','cone','ball','blob','quad'],
  ELE: ['ball','quad','box','blob','quad'],
  ROC: ['box','quad','cone','ball','box'],
  GND: ['quad','box','blob','serpent','cone'],
  FLY: ['bird','bird','ball','serpent','bug'],
  PSY: ['ball','blob','cone','shroom','box'],
  BUG: ['bug','bug','worm','ball','shroom'],
  GHO: ['blob','serpent','cone','ball','shroom'],
  DRG: ['serpent','quad','bird','quad','serpent'],
};

const SPECIAL_NAMES = {
  144: 'NOKAPPA', 145: 'GOLBUNNY',
  146: 'TERRAVERN', 147: 'SELAMOTH', 148: 'ABYSSCALE', 149: 'NULLBIT',
};
const SPECIALS = {
  144: { type:'WTR', habitat:'pond',  legend:false, rarity:0.015, base:{hp:55,atk:38,def:30,spd:34}, body:'quad',
        desc:'A river sprite. It drowns its sorrows in pond weed and yours too.' },
  145: { type:'NRM', habitat:'grass', legend:false, rarity:0.012, base:{hp:48,atk:36,def:28,spd:52}, body:'quad',
        desc:'A golden hare said to crap literal nuggets of luck. Scientists disagree.' },
  146: { type:'DRG', habitat:'cave',  legend:true,  rarity:0, base:{hp:95,atk:72,def:58,spd:44}, body:'quad',
        desc:'The Wyrm Under the Mountain. It sleeps on the bones of the old world.' },
  147: { type:'GHO', habitat:'grave', legend:true,  rarity:0, base:{hp:80,atk:64,def:50,spd:66}, body:'bug',
        desc:'A moth that ate the moon. Its wings dust graveyards with quiet.' },
  148: { type:'WTR', habitat:'pond',  legend:true,  rarity:0, base:{hp:105,atk:70,def:62,spd:36}, body:'serpent',
        desc:'The Drowned Cathedral. Bells ring in its wake.' },
  149: { type:'GHO', habitat:'glitch',legend:true,  rarity:0, base:{hp:66,atk:66,def:66,spd:66}, body:'box',
        desc:'[ DATA MISSING ] — it was never supposed to exist. It resents that.' },
};

function statAt(base, lv) { return Math.round(base * (1 + lv * 0.07)); }
export { statAt };

function makeSpecies(id, rnd) {
  const line = Math.floor(id / 3);
  const stage = id % 3;
  const type = TYPES[line % TYPES.length];
  const pal = PAL[type][Math.floor(rnd() * PAL[type].length)];
  const bodies = BODIES[type];
  const body = bodies[Math.floor(rnd() * bodies.length)];

  // name: root from type syllables + stage suffix
  const syl = SYL[type];
  let root = syl[Math.floor(rnd() * syl.length)];
  const suf = [SUF0, SUF1, SUF2][stage];
  const suffix = suf[Math.floor(rnd() * suf.length)];
  if (rnd() < 0.4) {
    const dbl = root + syl[Math.floor(rnd() * syl.length)];
    if ((dbl + suffix).length <= 11) root = dbl;
  }
  if (root.length + suffix.length > 11) root = root.slice(0, Math.max(3, 11 - suffix.length));
  const name = (root + suffix).toUpperCase();

  const q = 0.85 + rnd() * 0.4; // line quality
  const st = [1, 1.5, 2.05][stage] * q;
  const base = {
    hp:  Math.round((14 + rnd() * 14) * st),
    atk: Math.round((6 + rnd() * 8) * st),
    def: Math.round((5 + rnd() * 8) * st),
    spd: Math.round((5 + rnd() * 9) * st),
  };

  const archetype = archetypeForType(type);
  const params = {
    body, col: pal[0], col2: pal[1],
    legs: body === 'quad' ? 4 : (body === 'worm' || body === 'fish' || body === 'serpent' ? 0 : (rnd() < 0.8 ? 2 : 4)),
    eyes: rnd() < 0.15 ? 1 : 2,
    eyeStyle: rnd() < 0.25 ? 'angry' : (rnd() < 0.2 ? 'dot' : 'round'),
    ears: ['none','cone','long','fin','horn','double'][Math.floor(rnd() * 6)],
    tail: ['none','cone','fin','poof','long'][Math.floor(rnd() * 5)],
    wings: body === 'bird' ? true : rnd() < 0.12,
    extras: [],
    belly: rnd() < 0.5,
  };

  // Archetypes keep procedural species visually coherent instead of randomly cluttered.
  if (archetype === 'cute') {
    params.eyeStyle = rnd() < 0.85 ? 'round' : 'dot';
    params.eyes = 2;
    params.ears = ['cone','long','fin','double','none'][Math.floor(rnd() * 5)];
    params.tail = ['poof','cone','fin'][Math.floor(rnd() * 3)];
    params.belly = true;
  } else if (archetype === 'tough') {
    params.eyeStyle = rnd() < 0.85 ? 'angry' : 'dot';
    params.ears = ['horn','fin','none','double'][Math.floor(rnd() * 4)];
    params.tail = ['long','cone','fin'][Math.floor(rnd() * 3)];
    params.belly = rnd() < 0.25;
    if (body === 'quad') params.legs = 4;
  } else {
    params.eyes = rnd() < 0.25 ? 1 : 2;
    params.eyeStyle = rnd() < 0.55 ? 'dot' : (rnd() < 0.7 ? 'round' : 'angry');
    params.ears = ['none','fin','horn','long'][Math.floor(rnd() * 4)];
    params.tail = ['none','long','poof'][Math.floor(rnd() * 3)];
    params.belly = rnd() < 0.3;
  }

  // type-flavored extras, constrained by archetype so silhouettes stay readable
  if (type === 'FIR' && rnd() < 0.7) params.extras.push('flame');
  if (type === 'GRS' && rnd() < 0.7) params.extras.push('leaf');
  if ((type === 'ELE' || type === 'BUG') && rnd() < 0.55) params.extras.push('antenna');
  if ((type === 'ROC' || type === 'DRG' || archetype === 'tough') && rnd() < 0.75) params.extras.push('spikes');
  if ((type === 'GHO' || archetype === 'weird') && rnd() < 0.45) params.extras.push('wisps');
  if (stage === 2 && archetype === 'tough' && rnd() < 0.35) params.extras.push('crown');
  if (stage >= 1 && archetype !== 'cute' && rnd() < 0.3 && !params.extras.includes('spikes')) params.extras.push('spikes');

  return {
    id, line, stage, type, archetype, name, base, params,
    evolvesTo: stage < 2 ? id + 1 : null,
    evoLv: stage === 0 ? 12 + (line % 7) : (stage === 1 ? 26 + (line % 9) : 0),
    catchRate: [0.55, 0.3, 0.12][stage],
    legend: false, rarity: [1, 0.35, 0.08][stage],
    xpYield: Math.round((8 + base.hp * 0.3) * [1, 1.5, 2.2][stage]),
    desc: `${TYPE_NAMES[type]} MON. ` + [
      'It smells like a wet basement.', 'Beloved by grandmas everywhere.',
      'It screams at dawn for no reason.', 'Ate the professor\'s sandwich once.',
      'Sleeps 19 hours a day. Goals.', 'Its scream cures migraines, allegedly.',
      'Banned from three towns.', 'Legally distinct from a dog.',
      'It hums the same four notes forever.', 'Local kids dare each other to lick it.',
    ][Math.floor(rnd() * 10)],
  };
}

export const SPECIES = [];
{
  // ensure names unique: retry with a different seed offset
  const used = new Set();
  for (let id = 0; id < 144; id++) {
    let sp, tries = 0;
    do {
      sp = makeSpecies(id, mulberry(id * 7919 + tries * 131 + 11));
      tries++;
    } while (used.has(sp.name) && tries < 40);
    used.add(sp.name);
    SPECIES.push(sp);
  }
  // specials 144–149
  for (const id of [144, 145, 146, 147, 148, 149]) {
    const s = SPECIALS[id], rnd = mulberry(id * 331 + 7);
    const pal = PAL[s.type][Math.floor(rnd() * PAL[s.type].length)];
    const archetype = { 144: 'weird', 145: 'cute', 146: 'tough', 147: 'weird', 148: 'tough', 149: 'weird' }[id];
    SPECIES.push({
      id, line: -1, stage: 2, type: s.type, archetype, name: SPECIAL_NAMES[id], base: s.base,
      params: {
        body: s.body, col: pal[0], col2: pal[1],
        legs: s.body === 'quad' ? 4 : (s.body === 'serpent' ? 0 : 2),
        eyes: id === 149 ? 1 : 2, eyeStyle: id === 145 ? 'round' : (id === 149 ? 'dot' : 'angry'),
        ears: id === 145 ? 'long' : (archetype === 'weird' ? 'none' : 'horn'),
        tail: 'long', wings: id === 147, belly: true,
        extras: id === 149 ? ['glitch'] : id === 145 ? [] : ['spikes', id === 146 ? 'flame' : id === 147 ? 'wisps' : 'antenna'],
      },
      evolvesTo: null, evoLv: 0,
      catchRate: s.legend ? 0.03 : 0.18,
      legend: s.legend, rarity: s.rarity, habitat: s.habitat,
      xpYield: s.legend ? 90 : 40, desc: s.desc,
    });
  }
}

// habitat map for regular species (drives zone spawn pools)
export function habitatOf(sp) {
  const t = sp.type;
  if (t === 'WTR') return 'pond';
  if (t === 'ROC' || t === 'GND') return 'mountain';
  if (t === 'GHO' || t === 'PSY') return 'cave';
  if (t === 'BUG' || t === 'GRS') return 'forest';
  if (t === 'FIR' || t === 'ELE') return 'mountain';
  if (t === 'DRG') return 'cave';
  return 'grass'; // NRM, FLY
}

// shiny: 1/64, palette shift, +10% stats — determined per encounter instance
export function shinyColors(sp) {
  // shift toward a rare palette by type
  const SHINY = {
    NRM: [0xf8d838, 0xfff8c8], FIR: [0x48b8f0, 0xa8e0f8], WTR: [0xf0a848, 0xf8e0b0],
    GRS: [0xe07840, 0xf8c8a0], ELE: [0x88f048, 0xd8f8b0], ROC: [0xd8c8f8, 0xf0e8ff],
    GND: [0x58c8b8, 0xc0f0e8], FLY: [0xf0b0d8, 0xf8e0f0], PSY: [0x58f0d8, 0xc8f8ec],
    BUG: [0xf04848, 0xf8b0a8], GHO: [0xf0f0f0, 0x9898b8], DRG: [0xf8d838, 0xfff8a0],
  };
  const s = SHINY[sp.type];
  return [s[0], s[1]];
}

// xp needed for next level
export function xpFor(lv) { return lv * lv * 3; }

// make an instance
export function makeMon(speciesId, lv, shiny = false) {
  const sp = SPECIES[speciesId];
  return {
    id: speciesId, lv, shiny,
    hp: statAt(sp.base.hp, lv), maxHp: statAt(sp.base.hp, lv),
    xp: 0,
  };
}
export function monStats(m) {
  const sp = SPECIES[m.id], boost = m.shiny ? 1.1 : 1;
  return {
    atk: Math.round(statAt(sp.base.atk, m.lv) * boost),
    def: Math.round(statAt(sp.base.def, m.lv) * boost),
    spd: Math.round(statAt(sp.base.spd, m.lv) * boost),
  };
}

// Endangered Fury: a risky comeback state. Rarer species trigger earlier and hit harder.
export function furyProfile(sp) {
  if (sp.legend || sp.rarity <= 0.02) {
    return { threshold: 0.35, atk: 1.3, spd: 1.2, def: 0.9, tier: 'endangered' };
  }
  if (sp.rarity <= 0.1) {
    return { threshold: 0.3, atk: 1.22, spd: 1.15, def: 0.92, tier: 'rare' };
  }
  return { threshold: 0.25, atk: 1.15, spd: 1.1, def: 0.95, tier: 'common' };
}
export function monBattleStats(m) {
  const st = monStats(m);
  if (!m.fury) return st;
  const f = furyProfile(SPECIES[m.id]);
  return {
    atk: Math.round(st.atk * f.atk),
    def: Math.max(1, Math.floor(st.def * f.def)),
    spd: Math.round(st.spd * f.spd),
  };
}
export function monName(m) {
  return (m.shiny ? '*' : '') + SPECIES[m.id].name;
}
