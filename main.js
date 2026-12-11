// main.js — MON64: a pocket adventure
import * as THREE from 'three';
import { buildWorld, poolFor, TYPE_POOL } from './world.js';
import { buildMon, buildHuman, lam } from './models.js';
import { SPECIES, makeMon, monName, monStats, statAt, xpFor, movesFor, TYPE_NAMES } from './species.js';
import { ui, Menu, dialog, flash, fade, setHp, partyScreen, dexScreen, bigText, $ } from './ui.js';
import { audioOn, sfx, playSong, stopSong, setMuted, isMuted } from './audio.js';
import { Battle } from './battle.js';

const IW = 320, IH = 240;
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(IW, IH, false);
renderer.domElement.id = 'game';
document.getElementById('wrap').prepend(renderer.domElement);

const R = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ============================================================
//  GAME STATE
// ============================================================
const SAVE_KEY = 'mon64_save_v1';
let gs = null;
function freshGame() {
  return {
    name: 'KID', rival: 'BLAYZE',
    party: [], box: [], dex: new Set(),
    badges: 0, badgeNames: [], potions: 4,
    flags: {}, beaten: [], itemsTaken: [],
    pos: { x: 0, z: 70 }, lastHeal: { x: -8, z: 63 },
    legendsGone: [],
  };
}
function save() {
  if (!gs) return;
  gs.pos = { x: player.position.x, z: player.position.z };
  const data = { ...gs, dex: [...gs.dex] };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d || !d.party) return null;
    d.dex = new Set(d.dex);
    return d;
  } catch (e) { return null; }
}

// ============================================================
//  SCENES
// ============================================================
let state = 'boot';
let stateObj = null; // menu/dialog/battle/screen controller

// ---------- boot logo ----------
const bootScene = new THREE.Scene();
bootScene.background = new THREE.Color(0x182848);
bootScene.fog = new THREE.Fog(0x182848, 9, 24);
const bootCam = new THREE.PerspectiveCamera(50, IW / IH, 0.1, 50);
bootCam.position.set(0, 0.8, 9);
bootCam.lookAt(0, 0.4, 0);
bootScene.add(new THREE.AmbientLight(0xffffff, 0.55));
const bl = new THREE.DirectionalLight(0xffffff, 1.4); bl.position.set(3, 6, 8); bootScene.add(bl);
{
  const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 24), lam(0x2c8838));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.25; bootScene.add(ground);
  for (const [x, z, h, c] of [[-5.5, -6, 2.6, 0x284858], [0, -7, 3.2, 0x203c4c], [5.5, -6, 2.5, 0x284858]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(2.7, h, 5), lam(c));
    m.position.set(x, h / 2 - 1.25, z); bootScene.add(m);
  }
  for (const x of [-4.4, 4.4]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.8, 5), lam(0x684828));
    trunk.position.set(x, -0.85, -2.8);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 6), lam(0x246828));
    top.position.set(x, 0.2, -2.8);
    bootScene.add(trunk, top);
  }
  for (let i = 0; i < 18; i++) {
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.035 + (i % 3) * 0.012), new THREE.MeshBasicMaterial({ color: i % 4 ? 0xf0e8c8 : 0x68c8f0 }));
    st.position.set(-5 + (i * 0.61) % 10, 1.5 + (i % 5) * 0.55, -5 - (i % 3));
    bootScene.add(st);
  }
}
const logo = new THREE.Group();
{
  // chunky N from colored blocks — an homage, not the real thing
  const cols = [0xe03030, 0x38a038, 0x3858c8, 0xf0d040];
  const mat = i => new THREE.MeshLambertMaterial({ color: cols[i % 4] });
  const blocks = [
    [-1.6, 1.2], [-1.6, 0], [-1.6, -1.2],          // left pillar
    [1.6, 1.2], [1.6, 0], [1.6, -1.2],             // right pillar
    [-0.8, 0.6], [0, 0], [0.8, -0.6],              // diagonal
  ];
  blocks.forEach(([x, y], i) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.3, 0.8),
      [mat(i), mat(i + 1), mat(i + 2), mat(i + 3), mat(i), mat(i + 1)]);
    b.position.set(x, y, 0);
    logo.add(b);
  });
  logo.scale.setScalar(0.58);
  logo.position.y = 1.55;
}
bootScene.add(logo);
const titleMons = [];
for (const [id, x, z, sc] of [[3, -3.0, 1.1, 0.8], [6, 0, 1.7, 0.74], [9, 3.0, 1.1, 0.8]]) {
  const mon = buildMon(SPECIES[id]);
  mon.position.set(x, -1.22, z);
  mon.scale.multiplyScalar(sc);
  mon.rotation.y = x * -0.12;
  bootScene.add(mon);
  titleMons.push(mon);
}
let bootT = 0;

// ---------- explore scene ----------
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec8f0);
scene.fog = new THREE.Fog(0x8ec8f0, 20, 52);
const cam = new THREE.PerspectiveCamera(60, IW / IH, 0.1, 120);
scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x4a7a38, 1.15));
const sun = new THREE.DirectionalLight(0xfff2d0, 1.4);
sun.position.set(10, 18, 8); scene.add(sun);

const W = buildWorld(scene);

const player = buildHuman({ shirt: 0xd84040, pants: 0x3048a8, hat: 'cap', hatColor: 0xe03030 });
scene.add(player);
let buddyObj = null;
function rebuildBuddy() {
  if (buddyObj) scene.remove(buddyObj);
  buddyObj = null;
  const lead = gs && gs.party[0];
  if (lead) {
    buddyObj = buildMon(SPECIES[lead.id], lead.shiny);
    buddyObj.scale.multiplyScalar(0.65);
    buddyObj.position.copy(player.position).z += 1.2;
    scene.add(buddyObj);
  }
}

// legendary world models
const legendModels = {};
function spawnLegend(spot) {
  if (legendModels[spot.name]) return;
  const m = buildMon(SPECIES[spot.speciesId], false);
  m.position.set(spot.x, 0, spot.z);
  m.scale.multiplyScalar(1.3);
  scene.add(m);
  legendModels[spot.name] = m;
  if (spot.speciesId === 149 && !spot.animAdded) { // NULLBIT flickers
    spot.animAdded = true;
    W.anim.push({ obj: m, fn: t => { if (m.parent) { m.visible = Math.sin(t * 17) > -0.7; m.rotation.y = t * 0.5; } } });
  }
}
function despawnLegend(spot) {
  const m = legendModels[spot.name];
  if (m) { scene.remove(m); delete legendModels[spot.name]; }
}

// ============================================================
//  API given to triggers / npcs
// ============================================================
// dialog that always restores state correctly: after cb, if nothing else
// took over (new dialog/battle/screen), return to explore.
let dialogEndAt = 0;
function say2(lines, cb) {
  state = 'dialog';
  const h = dialog(lines, v => {
    if (stateObj === h) stateObj = null;
    cb && cb(v);
    if (stateObj === null && state === 'dialog') { state = 'explore'; dialogEndAt = performance.now(); }
  });
  stateObj = h;
  return h;
}

const api = {
  get gs() { return gs; },
  say: (lines, cb) => say2(lines, cb),
  pushback(x, z) { player.position.set(x, 0, z); },
  battle: opts => startBattle(opts),
  rival(lv, pre, post, flag) { rivalFight(lv, pre, post, flag); },
  heal() { healParty(); sfx('heal'); },
  blackout() { blackout(); },
};

function rivalFight(lv, pre, post, flag) {
  const cid = COUNTER[STARTERS[gs.flags.starterType || 'FIR']];
  const stg = lv >= 24 ? 2 : 1;
  const team = [{ id: cid + stg, lv }];
  if (lv >= 18) team.push({ id: pick(TYPE_POOL.NRM1), lv: lv - 1 });
  if (lv >= 24) team.push({ id: pick(TYPE_POOL.ELE1), lv: lv - 2 });
  say2(pre, () => {
    startBattle({
      kind: 'trainer', enemyName: 'RIVAL BLAYZE', enemyTeam: team,
      canCatch: false, canRun: false,
      onEnd: res => {
        if (res === 'lose') return blackout();
        gs.flags[flag] = true; save();
        say2(post);
      },
    });
  });
}

function healParty() {
  gs.party.forEach(m => { m.hp = m.maxHp; });
  gs.lastHeal = { x: player.position.x, z: player.position.z + 1.5 };
  save();
}

// ============================================================
//  STORY BEATS
// ============================================================
const STARTERS = { FIR: 3, WTR: 6, GRS: 9 }; // stage-0 of lines 1,2,3
const COUNTER = { 3: 6, 6: 9, 9: 3 };

function intro() {
  state = 'dialog';
  playSong('town');
  fade(true, () => {
    player.position.set(0, 0, 64);
    player.rotation.y = Math.PI;
    snapCamera();
    fade(false);
    say2([
      { who: 'PROF. MAPLE', text: 'Ah! You must be the new kid.\nName\'s MAPLE. I study MON — little bastards that live in your pocket.' },
      { text: 'This island\'s crawling with \'em. 150 species, give or take a lawsuit.\nEvery kid your age goes out to catch \'em and beat the GYM LEADERS.' },
      { text: 'So — what do they call you?', choices: ['RUSTY', 'JET', 'PIP', 'ADA'] },
    ], v => {
      gs.name = ['RUSTY', 'JET', 'PIP', 'ADA'][v] || 'KID';
      say2([
        { who: 'PROF. MAPLE', text: `${gs.name}, huh. Weird name. I like it.\nNow — pick your first MON. Fire, water, or grass.` },
        { text: 'The holy trinity of childhood trauma. Choose wisely.' },
      ], () => chooseStarter());
    });
  });
}

function chooseStarter() {
  W.pedBalls.forEach(b => b.visible = true);
  cam.position.set(4.2, 3.4, 65.2);
  cam.lookAt(0, 0.7, 59.5);
  const sps = [SPECIES[STARTERS.FIR], SPECIES[STARTERS.WTR], SPECIES[STARTERS.GRS]];
  say2([
    { who: 'PROF. MAPLE', text: 'Three MON BALLs. Three futures.\nWho\'s it gonna be?', choices: sps.map(s => `${s.name} (${TYPE_NAMES[s.type]})`) },
  ], v => {
    const sp = sps[v];
    const m = makeMon(sp.id, 5);
    gs.party.push(m); gs.dex.add(sp.id);
    gs.flags.starterType = sp.type;
    rebuildBuddy(); updateHud(); save();
    W.pedBalls.forEach(b => b.visible = false);
    gs.flags.starter = true;
    snapCamera();
    rivalArrives(sp.id);
  });
}

function rivalArrives(starterId) {
  // blayze storms in — reuse a human model that walks over, then despawns
  const b = buildHuman({ shirt: 0x3858c8, pants: 0x282828, hat: 'hair', hair: 0x483018 });
  b.position.set(6, 0, 66); scene.add(b);
  state = 'cutscene';
  const start = performance.now();
  const iv = setInterval(() => {
    const t = (performance.now() - start) / 1400;
    b.position.x = 6 - t * 5.2; b.position.z = 66 - t * 4;
    b.userData.legL.rotation.x = Math.sin(t * 30) * 0.7;
    b.userData.legR.rotation.x = -Math.sin(t * 30) * 0.7;
    b.userData.armL.rotation.x = -Math.sin(t * 30) * 0.55;
    b.userData.armR.rotation.x = Math.sin(t * 30) * 0.55;
    b.userData.body.rotation.x = 0.12;
    b.position.y = Math.abs(Math.cos(t * 30)) * 0.09;
    if (t >= 1) {
      clearInterval(iv);
      b.rotation.y = Math.PI;
      b.position.y = 0;
      const counter = SPECIES[COUNTER[starterId]];
      say2([
        { who: 'BLAYZE', text: 'Outta my way, loser—\nOh. OH. You took the good one. Typical.' },
        { text: `Whatever. I grabbed ${counter.name} anyway. It's WAY better\nand you're gonna eat crap about it. FIGHT ME, COWARD.` },
      ], () => {
        scene.remove(b);
        startBattle({
          kind: 'trainer', enemyName: 'RIVAL BLAYZE',
          enemyTeam: [{ id: COUNTER[starterId], lv: 3 }],
          canCatch: false, canRun: false, enemyMoveIdx: 0,
          onEnd: res => {
            if (res === 'lose') return blackout();
            say2([
              { who: 'BLAYZE', text: 'Tch. Beginner\'s luck.\nI\'m gonna be CHAMPION while you\'re still picking your nose.' },
              { text: 'Smell ya later, ' + gs.name + '.' },
              { who: 'PROF. MAPLE', text: 'Kids and their violence.\nGo on then — Rustport gym is west. Try not to die.' },
            ], () => { gs.flags.rival1 = true; save(); });
          },
        });
      });
    }
  }, 30);
}

// ============================================================
//  BATTLE ORCHESTRATION
// ============================================================
let battle = null;
function startBattle(opts) {
  state = 'battle';
  ui.hud.style.display = 'none';
  opts.party = gs.party;
  opts.potions = gs.potions;
  opts.canCatch = opts.canCatch ?? true;
  opts.canRun = opts.canRun ?? true;
  opts.bg = opts.bg || bgFor();
  const origEnd = opts.onEnd;
  opts.onEnd = (res, caught) => {
    gs.potions = battle ? battle.potions : opts.potions;
    battle = null;
    fade(true, () => {
      ui.battle.style.display = 'none';
      fade(false);
      state = 'explore';
      ui.hud.style.display = 'block';
      updateMusic();
      updateHud();
      const after = () => { save(); origEnd && origEnd(res, caught); };
      if (res === 'caught' && caught) onCatch(caught, () => evolveCheck(after));
      else evolveCheck(after);
    });
  };
  flash(() => {
    battle = new Battle(opts);
  });
  sfx('encounter');
}

function bgFor() {
  const { x, z } = player.position;
  if (x > 28 && z > -52 && z < -18) return 'cave';
  if (x > -66 && x < -28 && z > -52 && z < -18) return 'grave';
  if (z < -48) return 'stadium';
  if (x > 22 && x < 36 && z > 54 && z < 68) return 'glitch';
  return 'field';
}

function onCatch(m, cb) {
  gs.dex.add(m.id);
  const txt = gs.party.length < 6
    ? `${monName(m)} joined the party!\nAdded to the MONDEX.`
    : `${monName(m)} was sent to the BOX.\nAdded to the MONDEX.`;
  if (gs.party.length < 6) gs.party.push(m); else gs.box.push(m);
  rebuildBuddy(); updateHud(); save();
  api.say([{ text: txt }], cb);
}

function evolveCheck(done) {
  const m = gs.party.find(m => {
    const sp = SPECIES[m.id];
    return sp.evolvesTo !== null && m.lv >= sp.evoLv;
  });
  if (!m) return done();
  const sp = SPECIES[m.id], nsp = SPECIES[sp.evolvesTo];
  sfx('evolve');
  say2([
    { text: `What? ${sp.name} is evolving!` },
    { text: `${sp.name} evolved into ${nsp.name}!` },
  ], () => {
    m.id = nsp.id;
    const frac = m.hp / m.maxHp;
    m.maxHp = statAt(nsp.base.hp, m.lv);
    m.hp = Math.max(1, Math.round(m.maxHp * frac));
    gs.dex.add(nsp.id);
    rebuildBuddy(); updateHud();
    evolveCheck(done);
  });
}

function blackout() {
  fade(true, () => {
    gs.party.forEach(m => m.hp = m.maxHp);
    player.position.set(gs.lastHeal.x, 0, gs.lastHeal.z);
    fade(false);
    state = 'explore';
    ui.hud.style.display = 'block';
    api.say([{ text: 'You hurried back to safety,\nprotecting your exhausted mons.' }]);
    updateMusic();
  });
}

// ============================================================
//  ELITE FOUR + CHAMPION GAUNTLET
// ============================================================
const E4 = [
  { name: 'ELITE VESPA', cls: 'e4', team: () => [{ id: pick(TYPE_POOL.BUG1), lv: 38 }, { id: pick(TYPE_POOL.BUG2), lv: 41 }],
    lines: [{ who: 'ELITE VESPA', text: 'I am VESPA of the ELITE FOUR.\nMy swarm has eaten champions alive. Try not to scream.' }] },
  { name: 'ELITE SAGE', cls: 'e4', team: () => [{ id: pick(TYPE_POOL.PSY1), lv: 40 }, { id: pick(TYPE_POOL.PSY2), lv: 43 }],
    lines: [{ who: 'ELITE SAGE', text: 'I foresaw your arrival.\nI also foresaw your funeral. Spooky, right?' }] },
  { name: 'ELITE OONA', cls: 'e4', team: () => [{ id: pick(TYPE_POOL.GHO2), lv: 43 }, { id: pick(TYPE_POOL.GHO1), lv: 44 }],
    lines: [{ who: 'ELITE OONA', text: 'Boo. Did I scare you? No?\nMy mons will. They eat fear. And fingers.' }] },
  { name: 'ELITE WYRM', cls: 'e4', team: () => [{ id: pick(TYPE_POOL.DRG2), lv: 45 }, { id: pick(TYPE_POOL.DRG1), lv: 46 }],
    lines: [{ who: 'ELITE WYRM', text: 'Four down? Cute.\nI raise dragons. Actual dragons. Good luck, kid.' }] },
];

function startE4() {
  if (gs.flags.champion) {
    return api.say([{ who: 'ATTENDANT', text: 'You\'re already the champion, champ.\nGo bug the legendaries.' }]);
  }
  api.say([
    { who: 'ATTENDANT', text: 'Beyond this door: the ELITE FOUR.\nThen the CHAMPION. No breaks. No mercy.\nStill going in?', choices: ['HELL YES', 'NOPE'] },
  ], v => {
    if (v !== 0) return;
    fade(true, () => {
      player.position.set(0, 0, -64);
      fade(false);
      runE4(0);
    });
  });
}

function runE4(i) {
  if (i >= E4.length) return championFight();
  const e = E4[i];
  api.say(e.lines, () => {
    startBattle({
      kind: 'e4', enemyName: e.name, enemyTeam: e.team(),
      canCatch: false, canRun: false, bg: 'stadium',
      onEnd: res => res === 'lose' ? blackout() : runE4(i + 1),
    });
  });
}

function championFight() {
  const counter = COUNTER[STARTERS[starterTypeOf()]] ?? 6;
  api.say([
    { who: 'BLAYZE', text: 'Well well. Look who crawled through the Elite Four.\nIt\'s me. BLAYZE. The CHAMPION. Bow, peas— wait, it\'s YOU?' },
    { text: `Ha! Karmic. I\'ve been waiting YEARS to kick your ass\non the biggest stage on the island, ${gs.name}.` },
    { text: 'No more games. This is for the title.\nLET\'S. FREAKING. GO.' },
  ], () => {
    startBattle({
      kind: 'champion', enemyName: 'CHAMPION BLAYZE',
      enemyTeam: [
        { id: counter + 2, lv: 52 },           // stage-2 counter starter
        { id: pick(TYPE_POOL.DRG2), lv: 49 },
        { id: pick(TYPE_POOL.ELE2), lv: 48 },
        { id: pick(TYPE_POOL.PSY2), lv: 50 },
      ],
      canCatch: false, canRun: false, bg: 'stadium',
      onEnd: res => res === 'lose' ? blackout() : becomeChampion(),
    });
  });
}

function starterTypeOf() {
  for (const m of [...gs.party, ...gs.box]) {
    const line = Math.floor(m.id / 3);
    if ([1, 2, 3].includes(line) && m.id <= 11) return { 1: 'FIR', 2: 'WTR', 3: 'GRS' }[line];
  }
  return gs.flags.starterType || 'FIR';
}

function becomeChampion() {
  gs.flags.champion = true;
  playSong('victory');
  api.say([
    { who: 'BLAYZE', text: '...No. NO. I trained for YEARS.\nI had a THEME SONG written and everything!' },
    { text: 'Fine. You\'re the champion. The island\'s strongest trainer.\nWhatever. Go catch a god or something, show-off.' },
    { who: 'PROF. MAPLE', text: `${gs.name}... you actually did it.\nCHAMPION OF THE ISLAND. Your mom is gonna flip.` },
  ], () => {
    state = 'ending';
    playSong('ending');
    bigText([
      'MON64', '', 'CHAMPION', gs.name, '',
      '...and so the kid from MOSSTOWN', 'became legend.', '',
      'But the island still hums.', 'The old gods stir...', '',
      'THE END?', '', '(post-game unlocked: 4 legendary mons)', '(check the pond, the cave, the graves,', 'and the weird grove behind the lab)',
    ], () => {
      state = 'explore';
      ui.hud.style.display = 'block';
      curSong = 'town'; playSong('town');
      save();
    });
  });
}

// ============================================================
//  TRAINERS / NPC INTERACTION
// ============================================================
function engageTrainer(t) {
  const def = t.trainer;
  if (gs.beaten.includes(def.id)) return;
  if (def.cond && !def.cond(gs)) {
    if (def.lockedLines) { t.cool = clock.elapsedTime + 8; api.say(def.lockedLines); }
    return;
  }
  sfx('encounter');
  t.obj.rotation.y = Math.atan2(player.position.x - t.x, player.position.z - t.z);
  api.say(def.pre, () => {
    startBattle({
      kind: def.gym ? 'gym' : (def.boss ? 'boss' : 'trainer'),
      enemyName: def.name, enemyTeam: def.team,
      canCatch: false, canRun: false,
      onEnd: res => {
        if (res === 'lose') return blackout();
        gs.beaten.push(def.id);
        if (def.flag) gs.flags[def.flag] = true;
        const after = () => {
          if (def.badge) {
            sfx('badge');
            gs.badges++; gs.badgeNames.push(def.badge);
            updateHud(); save();
            api.say([{ text: `${gs.name} received the ${def.badge} BADGE!\n(${gs.badges}/3)` }]);
          } else save();
        };
        api.say(def.post, after);
      },
    });
  });
}

function talkTo(n) {
  if (n.sign) { api.say(n.lines); sfx('blip'); return; }
  if (n.obj) n.obj.rotation.y = Math.atan2(player.position.x - n.x, player.position.z - n.z);
  sfx('blip');
  const lines = typeof n.lines === 'function' ? n.lines(gs) : n.lines;
  api.say(lines, () => { if (n.heal) healParty(); });
}

// ============================================================
//  EXPLORE UPDATE
// ============================================================
const keys = {};
let walkT = 0, grassT = 0, encCooldown = 0, e4cd = 0;
const camTarget = new THREE.Vector3();

function snapCamera() {
  cam.position.set(
    player.position.x - Math.sin(player.rotation.y) * 4.4,
    4.6,
    player.position.z - Math.cos(player.rotation.y) * 4.4);
  cam.lookAt(player.position.x, 1.4, player.position.z);
}

function moveWithCollision(pos, dx, dz, rad = 0.45) {
  let nx = pos.x + dx, nz = pos.z + dz;
  for (const s of W.solids) {
    const ddx = nx - s.x, ddz = nz - s.z, d = Math.hypot(ddx, ddz), min = s.r + rad;
    if (d < min && d > 0.001) { nx = s.x + ddx / d * min; nz = s.z + ddz / d * min; }
  }
  pos.x = Math.max(-88, Math.min(88, nx));
  pos.z = Math.max(-88, Math.min(88, nz));
}

function nearestNpc() {
  let best = null, bd = 1.9;
  for (const n of W.npcs) {
    const d = Math.hypot(player.position.x - n.x, player.position.z - n.z);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}
function nearestTrainer() {
  let best = null, bd = 2.2;
  for (const t of W.trainers) {
    if (gs.beaten.includes(t.trainer.id)) continue;
    const d = Math.hypot(player.position.x - t.x, player.position.z - t.z);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

// shared creature idle/motion animation: wing flap, tail sway, head nod
function animMon(ud, t, seed = 0) {
  ud.wings && ud.wings.forEach(w => {
    const s = w.userData.side;
    if (s) w.rotation.z = s * (0.7 + Math.sin(t * 9 + seed) * 0.32);
  });
  ud.tails && ud.tails.forEach((tl, i) => { tl.rotation.y = Math.sin(t * 3.2 + seed + i * 0.8) * 0.16; });
  if (ud.head) ud.head.rotation.x = Math.sin(t * 2.1 + seed) * 0.05;
}

const camFwd = new THREE.Vector3(), camRight = new THREE.Vector3(), moveVec = new THREE.Vector3(), lastDir = new THREE.Vector3(0, 0, 1);
let moveSpd = 0; // eases in/out so walking has weight, not instant velocity
function updateExplore(dt, t) {
  drawMinimap();
  updateLocationBanner();
  const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const moving = ix || iz;
  moveSpd += ((moving ? 7 : 0) - moveSpd) * Math.min(1, dt * (moving ? 10 : 14));
  if (moving || moveSpd > 0.05) {
    // camera-relative controls: W always walks into the screen
    cam.getWorldDirection(camFwd); camFwd.y = 0;
    if (camFwd.lengthSq() < 1e-6) camFwd.set(0, 0, -1); else camFwd.normalize();
    camRight.set(-camFwd.z, 0, camFwd.x);
    moveVec.copy(camRight).multiplyScalar(ix).addScaledVector(camFwd, -iz);
    const len = moveVec.length();
    if (len > 0.001) { moveVec.multiplyScalar(1 / len); lastDir.copy(moveVec); }
    else moveVec.copy(lastDir); // glide out in last direction
    const mx = moveVec.x, mz = moveVec.z;
    moveWithCollision(player.position, mx * moveSpd * dt, mz * moveSpd * dt);
    const ty = Math.atan2(mx, mz);
    let dy = ty - player.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    player.rotation.y += dy * Math.min(1, dt * 12);
    walkT += dt * 11 * Math.min(1, moveSpd / 5);
    const u = player.userData;
    const sw = Math.sin(walkT);
    u.legL.rotation.x = sw * 0.85;
    u.legR.rotation.x = -sw * 0.85;
    u.armL.rotation.x = -sw * 0.7;
    u.armR.rotation.x = sw * 0.7;
    u.body.rotation.x = 0.09;              // forward lean while running
    u.body.rotation.z = sw * 0.05;         // hip sway
    u.head.rotation.x = -0.06;
    player.position.y = Math.abs(Math.cos(walkT)) * 0.075;
    player.rotation.z = sw * 0.045;
  } else {
    const u = player.userData;
    u.legL.rotation.x *= 0.7; u.legR.rotation.x *= 0.7;
    u.armL.rotation.x *= 0.7; u.armR.rotation.x *= 0.7;
    u.body.rotation.x *= 0.75; u.body.rotation.z *= 0.75;
    u.head.rotation.x *= 0.75;
    player.position.y *= 0.8;
    player.rotation.z *= 0.75;
    u.body.scale.y = 1 + Math.sin(t * 2.4) * 0.015; // idle breathing
  }

  // buddy follow
  if (buddyObj) {
    const bp = player.position, dist = buddyObj.position.distanceTo(bp);
    const bud = buddyObj.userData;
    if (dist > 1.6) {
      const d = Math.atan2(bp.x - buddyObj.position.x, bp.z - buddyObj.position.z);
      buddyObj.rotation.y = d;
      moveWithCollision(buddyObj.position, Math.sin(d) * 5.5 * dt, Math.cos(d) * 5.5 * dt, 0.3);
      buddyObj.animT = (buddyObj.animT || 0) + dt * 12;
      const sw = Math.sin(buddyObj.animT) * 0.6;
      bud.legs && bud.legs.forEach((l, i) => l.rotation.x = (i % 2 ? -1 : 1) * sw);
    } else bud.legs && bud.legs.forEach(l => l.rotation.x *= 0.7);
    buddyObj.position.y = Math.abs(Math.sin(t * 4)) * 0.08;
    animMon(bud, t, 0);
  }

  // npcs wander a bit
  for (const n of W.npcs) {
    if (!n.wander || !n.obj) continue;
    n.wt -= dt;
    if (n.wt <= 0) { n.wt = R(1.5, 4); n.dir = R(0, Math.PI * 2); }
    const nu = n.obj.userData;
    const nMove = n.wt > 1 && Math.hypot(n.obj.position.x - n.x, n.obj.position.z - n.z) < n.wander;
    if (nMove) {
      n.obj.rotation.y = n.dir;
      n.obj.position.x += Math.sin(n.dir) * 0.8 * dt;
      n.obj.position.z += Math.cos(n.dir) * 0.8 * dt;
      n.animT = (n.animT || 0) + dt * 9;
      const sw = Math.sin(n.animT) * 0.5;
      if (nu.legL) {
        nu.legL.rotation.x = sw; nu.legR.rotation.x = -sw;
        nu.armL.rotation.x = -sw * 0.6; nu.armR.rotation.x = sw * 0.6;
      }
      n.obj.position.y = Math.abs(Math.cos(n.animT)) * 0.04;
    } else if (nu.legL) {
      nu.legL.rotation.x *= 0.75; nu.legR.rotation.x *= 0.75;
      nu.armL.rotation.x *= 0.75; nu.armR.rotation.x *= 0.75;
      n.obj.position.y *= 0.8;
    }
  }

  // wandering wild mons
  for (const wm of W.wanderers) {
    wm.wt -= dt;
    if (wm.wt <= 0) { wm.wt = R(1, 3.5); wm.dir = R(0, Math.PI * 2); }
    wm.obj.rotation.y = wm.dir;
    const wmove = wm.wt > 0.8 && Math.hypot(wm.obj.position.x - wm.hx, wm.obj.position.z - wm.hz) < 6;
    if (wmove) {
      moveWithCollision(wm.obj.position, Math.sin(wm.dir) * 1.2 * dt, Math.cos(wm.dir) * 1.2 * dt, 0.3);
      wm.animT = (wm.animT || 0) + dt * 11;
    }
    const wud = wm.obj.userData;
    const lw = wmove ? Math.sin(wm.animT) * 0.55 : 0;
    wud.legs && wud.legs.forEach((l, i) => l.rotation.x = (i % 2 ? -1 : 1) * lw);
    animMon(wud, t, wm.seed);
    wm.obj.position.y = Math.abs(Math.sin(t * 5 + wm.seed)) * 0.1;
    if (wm.obj.position.distanceTo(player.position) < 0.95 && encCooldown <= 0) {
      wm.dead = true;
      scene.remove(wm.obj);
      W.wanderers.splice(W.wanderers.indexOf(wm), 1);
      wildBattle(wm.speciesId, wm.lv);
      setTimeout(() => { if (state === 'explore') respawnWanderer(); }, 60000);
      return;
    }
  }

  // trainer sightlines
  for (const tr of W.trainers) {
    if (gs.beaten.includes(tr.trainer.id)) continue;
    if (tr.cool && tr.cool > t) continue;
    const d = Math.hypot(player.position.x - tr.x, player.position.z - tr.z);
    if (d < tr.trainer.sight) { engageTrainer(tr); return; }
  }

  // triggers
  for (const tr of W.triggers) {
    const d = Math.hypot(player.position.x - tr.x, player.position.z - tr.z);
    if (d < tr.r && !tr.inside) {
      tr.inside = true;
      if (!tr.cond || tr.cond(gs)) { tr.run(api); if (state !== 'explore') return; }
    } else if (d >= tr.r) tr.inside = false;
  }

  // items
  for (const it of W.itemSpots) {
    if (it.taken || gs.itemsTaken.includes(it.kind + it.x + it.z)) continue;
    if (Math.hypot(player.position.x - it.x, player.position.z - it.z) < 0.7) {
      it.taken = true; scene.remove(it.obj);
      gs.itemsTaken.push(it.kind + it.x + it.z);
      if (it.kind === 'potion') { gs.potions++; sfx('heal'); api.say([{ text: `Found a POTION! (${gs.potions} total)` }]); }
      else if (it.kind === 'token') {
        const n = gs.itemsTaken.filter(k => k.startsWith('token')).length;
        sfx('badge');
        api.say([{ text: `Found an OLD TOKEN! (${n}/3)\nIt hums with a wrong, golden light.` }]);
      }
      save();
    }
  }

  // legendaries: spawn when champion, unless already caught
  if (gs.flags.champion) {
    for (const spot of W.legendSpots) {
      if (gs.legendsGone.includes(spot.name)) continue;
      const d = Math.hypot(player.position.x - spot.x, player.position.z - spot.z);
      if (d < 14) spawnLegend(spot);
      else if (d > 22) despawnLegend(spot);
      const m = legendModels[spot.name];
      if (m && d < spot.r) {
        despawnLegend(spot);
        sfx('legendcry');
        const lv = { TERRAVERN: 55, SELAMOTH: 52, ABYSSCALE: 52, NULLBIT: 60 }[spot.name] || 50;
        api.say([{ text: `The ${spot.name} turns to face you.\nThe air goes very, very still.` }], () => {
          startBattle({
            kind: 'legend', enemyName: '???', enemyTeam: [{ id: spot.speciesId, lv }],
            canCatch: true, canRun: true, bg: bgFor(),
            onEnd: res => {
              if (res === 'caught') { gs.legendsGone.push(spot.name); save(); }
              if (res === 'lose') return blackout();
            },
          });
        });
        return;
      }
    }
  }

  // grass encounters
  encCooldown -= dt;
  let zone = null;
  for (const gz of W.grassZones)
    if (Math.hypot(player.position.x - gz.x, player.position.z - gz.z) < gz.r) { zone = gz; break; }
  if (zone && moving && encCooldown <= 0) {
    grassT += dt;
    if (grassT > 0.5 && Math.random() < dt * 0.4) {
      grassT = 0; encCooldown = 4;
      wildEncounter(zone);
      return;
    }
  } else grassT = Math.max(0, grassT - dt * 0.5);

  // stadium door -> elite four
  if (gs.badges >= 3 && t > e4cd &&
    Math.hypot(player.position.x - 0, player.position.z - (-60)) < 1.8) {
    e4cd = t + 8;
    startE4(); return;
  }

  // chase cam
  camTarget.set(
    player.position.x - Math.sin(player.rotation.y) * 4.4,
    4.6,
    player.position.z - Math.cos(player.rotation.y) * 4.4);
  cam.position.lerp(camTarget, Math.min(1, dt * 3.2));
  cam.lookAt(player.position.x, 1.4, player.position.z);

  // zone music
  musicTick++;
  if (musicTick > 60) { musicTick = 0; updateMusic(); }
}

let musicTick = 0, curSong = '';
function updateMusic() {
  if (state !== 'explore' && state !== 'dialog') return;
  const { x, z } = player.position;
  let s = 'route';
  if (z > 52) s = 'town';                                        // hometown
  else if (x > -68 && x < -22 && z > 6 && z < 38) s = 'town';    // rustport
  else if (x > 22 && x < 68 && z > 6 && z < 38) s = 'town';      // brinehollow
  else if (x > -22 && x < 22 && z > -34 && z < -12) s = 'town';  // volta
  else if (x > 20 && z > 38 && z < 64) s = 'forest';
  else if ((x > -66 && x < -28 && z > -52 && z < -18) || (x > 28 && z > -52 && z < -18)) s = 'legend';
  else if (z < -48) s = 'champion';
  if (s !== curSong) { curSong = s; playSong(s); }
}

function respawnWanderer() {
  const spots = [[-8, 45], [12, 42], [34, 50], [-40, 30], [46, 30]];
  const [x, z] = pick(spots);
  const pools = [TYPE_POOL.NRM0, TYPE_POOL.FLY0, TYPE_POOL.BUG0, TYPE_POOL.ROC0, TYPE_POOL.WTR0];
  const speciesId = pick(pick(pools));
  const sp = SPECIES[speciesId];
  const m = buildMon(sp, false);
  m.position.set(x + R(-2, 2), 0, z + R(-2, 2));
  scene.add(m);
  W.wanderers.push({ obj: m, speciesId, lv: 5 + Math.random() * 6 | 0, dir: R(0, 6.3), wt: 0, seed: Math.random() * 9, hx: x, hz: z });
}

function wildEncounter(zone) {
  let id;
  const r = Math.random();
  const stageMax = zone.lvMax < 10 ? 0 : zone.lvMax < 24 ? 1 : 2;
  if (zone.habitat === 'pond' && r < 0.015) id = 144;            // NOKAPPA rare
  else if (zone.habitat === 'grass' && r < 0.01) id = 145;       // GOLBUNNY rare
  else id = pick(poolFor(zone.habitat, stageMax));
  const lv = zone.lvMin + Math.random() * (zone.lvMax - zone.lvMin) | 0;
  wildBattle(id, lv);
}

function wildBattle(id, lv) {
  const shinyCharmed = gs.flags.shinyCharm || localStorage.getItem('mon64_shiny_charm') === '1';
  const shiny = Math.random() < (shinyCharmed ? 1 / 16 : 1 / 64);
  startBattle({
    kind: 'wild', enemyTeam: [{ id, lv, shiny }],
    onEnd: res => { if (res === 'lose') blackout(); },
  });
}

// ============================================================
//  HUD / MENUS
// ============================================================

function drawMinimap() {
  const c = ui.minimap;
  if (!c) return;
  const g = c.getContext('2d'), w = c.width, h = c.height;
  const mx = x => (x + 88) / 176 * w;
  const mz = z => (z + 88) / 176 * h;
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#245c30'; g.fillRect(0, 0, w, h);
  // broad regions, stylized rather than collision-exact
  g.fillStyle = '#183d24'; g.fillRect(mx(24), mz(40), mx(66) - mx(24), mz(64) - mz(40));
  g.fillStyle = '#374030'; g.fillRect(mx(-66), mz(-50), mx(-29) - mx(-66), mz(-19) - mz(-50));
  g.fillStyle = '#2c2c38'; g.fillRect(mx(30), mz(-50), mx(66) - mx(30), mz(-19) - mz(-50));
  g.fillStyle = '#3a4c68'; g.fillRect(mx(-7), mz(-78), mx(8) - mx(-7), mz(-61) - mz(-78));
  // water pond and river hints
  g.fillStyle = '#2878b8';
  g.beginPath(); g.ellipse(mx(39), mz(52), 7, 5, 0, 0, Math.PI * 2); g.fill();
  g.fillRect(mx(50), mz(9), 4, mz(38) - mz(9));
  // routes
  g.strokeStyle = '#9a7848'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(mx(0), mz(66)); g.lineTo(mx(0), mz(-66)); g.stroke();
  g.beginPath(); g.moveTo(mx(0), mz(30)); g.lineTo(mx(-46), mz(24)); g.stroke();
  g.beginPath(); g.moveTo(mx(0), mz(30)); g.lineTo(mx(46), mz(24)); g.stroke();
  g.beginPath(); g.moveTo(mx(0), mz(-24)); g.lineTo(mx(-46), mz(-34)); g.stroke();
  g.beginPath(); g.moveTo(mx(0), mz(-24)); g.lineTo(mx(48), mz(-34)); g.stroke();
  // settlements
  for (const [x1, z1, x2, z2, col] of [
    [-11, 56, 11, 77, '#c8b088'], [-63, 12, -28, 34, '#a89070'], [28, 12, 63, 34, '#a89070'], [-16, -29, 16, -16, '#a89070'],
  ]) {
    g.fillStyle = col; g.fillRect(mx(x1), mz(z1), mx(x2) - mx(x1), mz(z2) - mz(z1));
  }
  // gyms/stadium/secret grove markers
  for (const [x, z, col] of [[-42, 22, '#e05050'], [40, 21, '#e05050'], [10, -23.5, '#e05050'], [0, -68, '#f0d040']]) {
    g.fillStyle = col; g.fillRect(mx(x) - 2, mz(z) - 2, 4, 4);
  }
  // border grid lines give it a chunky map feel
  g.strokeStyle = 'rgba(8,16,24,.45)'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const p = i * w / 4;
    g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke();
    g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke();
  }
  // player marker
  const px = mx(player.position.x), pz = mz(player.position.z);
  g.fillStyle = '#f8f8f8'; g.fillRect(px - 3, pz - 3, 7, 7);
  g.fillStyle = '#f03838'; g.fillRect(px - 2, pz - 2, 5, 5);
}


let shownLocation = '', locBannerTimer = null;
function locationNameAt(x, z) {
  if (x >= 24 && x <= 34 && z >= 56 && z <= 66) return '???';
  if (Math.abs(x) < 14 && z >= 55 && z <= 78) return 'MOSSTOWN';
  if (x >= 24 && z >= 40 && z <= 64) return 'VELD FOREST';
  if (x >= -14 && x <= 14 && z >= 30 && z < 55) return 'ROUTE 1';
  if (x < -25 && z >= 10 && z <= 36) return 'RUSTPORT CITY';
  if (x > 25 && z >= 10 && z <= 36) return 'BRINEHOLLOW';
  if (Math.abs(x) < 15 && z >= -14 && z < 30) return 'ROUTE 3';
  if (Math.abs(x) < 19 && z >= -31 && z < -14) return 'VOLTA CITY';
  if (x < -29 && z >= -51 && z < -19) return 'GRIM GRAVEYARD';
  if (x > 29 && z >= -51 && z < -19) return 'HOWLING CAVERN';
  if (Math.abs(x) < 14 && z >= -62 && z < -31) return 'VICTORY ROAD';
  if (Math.abs(x) < 14 && z < -62) return 'GRAND STADIUM';
  return '';
}
function updateLocationBanner() {
  const name = locationNameAt(player.position.x, player.position.z);
  if (name === shownLocation) return;
  shownLocation = name;
  if (!name) { ui.locBanner.classList.remove('show'); return; }
  ui.locBanner.textContent = name;
  ui.locBanner.classList.add('show');
  clearTimeout(locBannerTimer);
  locBannerTimer = setTimeout(() => ui.locBanner.classList.remove('show'), 2100);
}

function updateHud() {
  const lead = gs.party[0];
  ui.hudLead.textContent = lead ? `${monName(lead)} Lv${lead.lv} · ${gs.dex.size}/150` : 'NO MON';
  ui.hudBadges.textContent = `BADGES: ${gs.badges}/3`;
}

function openPause() {
  state = 'screen';
  const items = [
    { label: 'PARTY', value: 'party' },
    { label: 'MONDEX', value: 'dex' },
    { label: 'SAVE', value: 'save' },
    { label: isMuted() ? 'SOUND: OFF' : 'SOUND: ON', value: 'mute' },
    { label: 'QUIT TO TITLE', value: 'quit' },
  ];
  const m = new Menu(ui.pauseMenu, items, {
    onSelect: v => {
      ui.pauseMenu.style.display = 'none';
      if (v === 'party') {
        stateObj = partyScreen(gs.party, sel => {
          state = 'explore';
          if (sel) {
            gs.party.splice(gs.party.indexOf(sel), 1);
            gs.party.unshift(sel);
            rebuildBuddy(); updateHud(); save();
          }
        });
      } else if (v === 'dex') {
        stateObj = dexScreen(gs.dex, () => { state = 'explore'; });
      } else if (v === 'save') {
        save(); sfx('save');
        say2(['Progress saved. The cartridge remembers.']);
      } else if (v === 'mute') {
        setMuted(!isMuted()); state = 'explore'; if (!isMuted()) updateMusic();
      } else if (v === 'quit') {
        save();
        location.reload();
      }
    },
    onCancel: () => { ui.pauseMenu.style.display = 'none'; state = 'explore'; },
  });
  ui.pauseScr.style.display = 'block';
  const origHide = m.hide.bind(m);
  m.hide = () => { origHide(); ui.pauseScr.style.display = 'none'; };
  // wrap onSelect/onCancel to also close screen
  const os = m.onSelect, oc = m.onCancel;
  m.onSelect = v => { ui.pauseScr.style.display = 'none'; os(v); };
  m.onCancel = () => { ui.pauseScr.style.display = 'none'; oc(); };
  stateObj = m;
}


// hidden title-screen cheat: classic Konami sequence unlocks better shiny odds
const KONAMI = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','KeyB','KeyA'];
let konamiIdx = 0;
function checkKonami(code) {
  if (state !== 'title') { konamiIdx = 0; return; }
  konamiIdx = code === KONAMI[konamiIdx] ? konamiIdx + 1 : (code === KONAMI[0] ? 1 : 0);
  if (konamiIdx !== KONAMI.length) return;
  konamiIdx = 0;
  localStorage.setItem('mon64_shiny_charm', '1');
  if (gs) gs.flags.shinyCharm = true;
  ui.titleSecret.textContent = 'SECRET FOUND: GOLDEN CHARM · SHINIES x4';
  sfx('levelup');
}

// ============================================================
//  INPUT
// ============================================================
addEventListener('keydown', e => {
  keys[e.code] = true;
  checkKonami(e.code);
  audioOn();
  if (e.code === 'KeyM' && state !== 'battle') { setMuted(!isMuted()); if (!isMuted()) updateMusic(); }
  if (state === 'boot') { if (bootT > 1.2) toTitle(); return; }
  if (state === 'title' && stateObj) { stateObj.handleKey(e.code); return; }
  if (state === 'dialog' && stateObj) { stateObj.handleKey(e.code); return; }
  if (state === 'battle' && battle) { battle.handleKey(e.code); return; }
  if (state === 'screen' && stateObj) {
    if (stateObj.handleKey(e.code)) return;
  }
  if (state === 'explore') {
    if ((e.code === 'Enter' || e.code === 'Escape') && performance.now() - dialogEndAt > 280) openPause();
    else if (e.code === 'KeyZ' || e.code === 'Space') {
      const tr = nearestTrainer();
      if (tr) return engageTrainer(tr);
      const n = nearestNpc();
      if (n) talkTo(n);
    }
  }
});
addEventListener('keyup', e => keys[e.code] = false);

// ============================================================
//  TITLE
// ============================================================
function toTitle() {
  state = 'title';
  ui.title.style.display = 'flex';
  ui.titleSecret.textContent = localStorage.getItem('mon64_shiny_charm') === '1' ? 'GOLDEN CHARM ACTIVE' : '';
  playSong('title');
  const hasSave = !!load();
  const items = [
    { label: 'NEW GAME', value: 'new' },
    { label: 'CONTINUE', value: 'cont', disabled: !hasSave },
  ];
  stateObj = new Menu(ui.titleMenu, items, {
    onSelect: v => {
      ui.title.style.display = 'none';
      if (v === 'cont') {
        gs = load();
        player.position.set(gs.pos.x, 0, gs.pos.z);
        player.rotation.y = Math.PI;
        snapCamera();
        rebuildBuddy(); updateHud();
        ui.hud.style.display = 'block';
        restoreTakenItems();
        state = 'explore';
        updateMusic();
      } else {
        localStorage.removeItem(SAVE_KEY);
        gs = freshGame();
        updateHud();
        intro();
      }
    },
  });
}

function restoreTakenItems() {
  for (const it of W.itemSpots) {
    if (gs.itemsTaken.includes(it.kind + it.x + it.z)) { it.taken = true; scene.remove(it.obj); }
  }
}

// ============================================================
//  MAIN LOOP
// ============================================================
const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (state === 'boot') {
    bootT += dt;
    logo.rotation.y += dt * 1.6;
    logo.rotation.x = Math.sin(bootT * 0.8) * 0.15;
    logo.position.y = 1.55 + Math.sin(bootT * 1.2) * 0.08;
    renderer.render(bootScene, bootCam);
    if (bootT > 4.2) toTitle();
    return;
  }
  if (state === 'title') {
    logo.rotation.y += dt * 0.7;
    logo.position.y = 1.55 + Math.sin(t * 1.2) * 0.06;
    titleMons.forEach((m, i) => { m.position.y = -1.22 + Math.abs(Math.sin(t * 2.4 + i)) * 0.08; m.rotation.y += dt * 0.12 * (i - 1); });
    renderer.render(bootScene, bootCam);
    return;
  }

  // world anims (clouds, torches, balls, items)
  for (const a of W.anim) a.fn(t, dt);

  if (state === 'battle' && battle) {
    battle.update(dt, t);
    battle.render(renderer);
    return;
  }
  if (state === 'explore') updateExplore(dt, t);
  // save pos periodically
  if (gs && state === 'explore' && Math.random() < dt * 0.2) { gs.pos.x = player.position.x; gs.pos.z = player.position.z; }

  renderer.render(scene, cam);
}
loop();

// hidden debug hooks for automated testing
window.__DBG = {
  get state() { return state; },
  get gs() { return gs; },
  get battle() { return battle; },
  get pos() { return { x: player.position.x, z: player.position.z }; },
  warp(x, z) { player.position.set(x, 0, z); },
  face(r) {
    player.rotation.y = r;
    camTarget.set(
      player.position.x - Math.sin(r) * 4.4,
      4.6,
      player.position.z - Math.cos(r) * 4.4,
    );
    cam.position.copy(camTarget);
    cam.lookAt(player.position.x, 1.4, player.position.z);
  },
  camDir() { const v = new THREE.Vector3(); cam.getWorldDirection(v); return { x: v.x, z: v.z }; },
  give(id, lv = 10) { const m = makeMon(id, lv); gs.party.length < 6 ? gs.party.push(m) : gs.box.push(m); rebuildBuddy(); updateHud(); return m; },
  setFlags(f) { Object.assign(gs.flags, f); },
  setBadges(n) { gs.badges = n; updateHud(); },
  wildBattle, startBattle, api, heal: healParty, save,
  forceNewGame() { gs = freshGame(); player.position.set(0, 0, 64); player.rotation.y = Math.PI; snapCamera(); ui.title.style.display = 'none'; ui.dlg.style.display = 'none'; ui.dlgChoice.style.display = 'none'; state = 'explore'; ui.hud.style.display = 'block'; updateHud(); },
  engage(id) { const t = W.trainers.find(t => t.trainer.id === id); if (t) engageTrainer(t); },
  spawnMon(id, x, z, shiny = false) { const m = buildMon(SPECIES[id], shiny); m.position.set(x, 0, z); scene.add(m); return m; },
  SPECIES, W,
};
