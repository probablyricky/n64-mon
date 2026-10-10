// test-game2.mjs — deep coverage: catch, badges, gates, E4, champion, legend, blackout
import { chromium } from 'playwright';
import fs from 'fs';

const SHOTS = '/tmp/mon64shots';
fs.mkdirSync(SHOTS, { recursive: true });
const errors = [];
const log = (...a) => console.log('[test]', ...a);

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

const D = expr => page.evaluate(expr);
const state = () => D('window.__DBG && window.__DBG.state');
const shot = async n => { await page.screenshot({ path: `${SHOTS}/${n}.png` }); log('shot:', n); };
const press = async (k, ms = 80) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
async function waitState(s, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await state() === s) return s;
    await page.waitForTimeout(150);
  }
  throw new Error(`timeout waiting ${s}, got ${await state()}`);
}
async function throughDialog(max = 40) {
  for (let i = 0; i < max; i++) {
    if (await state() !== 'dialog') return await state();
    await press('Enter', 240);
  }
  return await state();
}
async function winBattle() {
  for (let i = 0; i < 50; i++) {
    const st = await state();
    if (st !== 'battle') return st;
    const ph = await D('__DBG.battle && __DBG.battle.phase');
    if (ph === 'menu') {
      await D('__DBG.battle.enemy().hp = 1');
      await press('Enter', 280); await press('Enter', 400);
      await page.waitForTimeout(1500);
    } else if (ph === 'switchwait') await press('Enter', 300);
    else await page.waitForTimeout(350);
  }
  return await state();
}
async function catchInBattle(maxTry = 8) {
  for (let i = 0; i < maxTry; i++) {
    const st = await state();
    if (st !== 'battle') return st;
    const ph = await D('__DBG.battle && __DBG.battle.phase');
    if (ph === 'menu') {
      await D('__DBG.battle.enemy().hp = 1');
      await D('__DBG.SPECIES[__DBG.battle.enemy().id].catchRate = 0.99');
      await press('s', 150);          // BALL
      await press('Enter', 300);
      await page.waitForTimeout(4200); // throw + 3 wobbles + result
    } else await page.waitForTimeout(350);
  }
  return await state();
}
// camera-relative controls: face the world dir, let the chase cam settle, then hold W
async function walk(dir, ms) {
  const rot = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 }[dir];
  await D(`__DBG.face(${rot})`);
  await page.waitForTimeout(120);
  await page.keyboard.down('w'); await page.waitForTimeout(ms); await page.keyboard.up('w');
  await page.waitForTimeout(80);
}
async function settleDialog() {
  // states bounce through explore->dialog during fades; require sustained explore
  let stable = 0;
  for (let i = 0; i < 100; i++) {
    const st = await state();
    if (st === 'dialog') { stable = 0; await press('Enter', 240); continue; }
    if (st === 'battle' || st === 'ending' || st === 'cutscene') return st;
    if (st === 'explore') { stable++; if (stable >= 5) return 'explore'; }
    await page.waitForTimeout(250);
  }
  return await state();
}
async function waitBattleEnd(timeout = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const st = await state();
    if (st !== 'battle') return st;
    await page.waitForTimeout(300);
  }
  return await state();
}
async function huntEncounter(tries = 40) {
  for (let i = 0; i < tries; i++) {
    const st = await state();
    if (st === 'battle') return 'battle';
    if (st === 'dialog') { await press('Enter', 240); continue; }
    await walk('n', 260); await walk('s', 260);
  }
  return await state();
}

// ============ boot to new game ============
await page.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
await press('Enter'); await waitState('title');
await press('Enter'); await waitState('dialog');
await throughDialog();  // intro + name + starter speech
await waitState('cutscene', 6000).catch(() => {});
await page.waitForTimeout(2000);
await throughDialog();
await waitState('battle', 8000);
await winBattle();
await settleDialog();
log('in explore:', await state());

// ============ catch a mon ============
await D('__DBG.warp(-9,44)');
await huntEncounter();
if (await state() !== 'battle') throw new Error('no wild encounter');
await catchInBattle();
await waitBattleEnd();
await settleDialog();
log('party after catch:', await D('__DBG.gs.party.length'), 'dex:', await D('__DBG.gs.dex.size'));
await shot('20-after-catch');

// ============ gym 1: badge ============
await D('__DBG.heal()');
await D('__DBG.warp(-38,28.5)');
await walk('n', 900);
await settleDialog();       // pre dialog
await waitState('battle', 8000);
await winBattle();
await waitBattleEnd();
await settleDialog();       // post + badge dialogs
log('badges:', await D('__DBG.gs.badges'), 'beaten:', await D('__DBG.gs.beaten'));
await shot('21-badge1');

// ============ stadium gate without badges ============
await D('__DBG.warp(0,-45)');
await walk('n', 1200);
let st = await state();
log('state at gate:', st);
if (st === 'dialog') await throughDialog();
const posAfterGate = await D('__DBG.pos');
log('gate pushback z:', posAfterGate.z, '(should be ~-46)');
if (posAfterGate.z > -47) log('GATE OK'); else log('GATE MAYBE FAILED');
// try walking through again — should be blocked a second time
await walk('n', 1500);
st = await state();
if (st === 'dialog') await throughDialog();
const pos2 = await D('__DBG.pos');
log('second approach z:', pos2.z, pos2.z > -47 ? 'GATE HELD' : 'GATE LEAKED');

// ============ evolution check ============
await D(`(() => {
  const m = __DBG.give(0, 12);  // PUPPMITE at evoLv -> evolves after next battle
  const p = __DBG.gs.party; const i = p.indexOf(m); p.splice(i,1); p.unshift(m);
})()`);
// win one wild battle -> xp -> evolve
await D('__DBG.warp(-9,44)');
await huntEncounter();
if (await state() === 'battle') {
  await winBattle();
  await waitBattleEnd();
  await settleDialog(); // may hit evolve dialog
  const ids = await D('__DBG.gs.party.map(m=>m.id)');
  log('party ids after xp battle:', ids, '(looking for evolved 1)');
  await shot('22-post-evo');
}

// ============ E4 + champion ============
await D('__DBG.heal()');
await D('__DBG.setBadges(3)');
await D(`(() => { __DBG.gs.party.push({id:146,lv:60,shiny:false,hp:600,maxHp:600,xp:0}); __DBG.gs.party.unshift(__DBG.gs.party.pop()); })()`);
await D('__DBG.warp(0,-58)');
await walk('n', 900);   // into stadium door trigger
await settleDialog();   // attendant + HELL YES(0)
await waitState('battle', 10000).catch(() => {});
for (let i = 0; i < 5; i++) {
  const st2 = await state();
  if (st2 === 'battle') {
    const name = await D('__DBG.battle && __DBG.battle.o.enemyName');
    log('E4 battle vs:', name);
    await page.waitForTimeout(1200);
    if (i === 0) await shot('23-e4-battle');
    await winBattle();
    await waitBattleEnd();
    await settleDialog();
  } else if (st2 === 'ending') break;
  else await page.waitForTimeout(500);
}
st = await state();
log('after gauntlet state:', st, 'champion:', await D('__DBG.gs.flags.champion'));
if (st === 'ending') { await page.waitForTimeout(2000); await shot('24-credits'); }
await settleDialog();

// ============ legendary ============
await D('__DBG.heal()');
await D('__DBG.warp(52,-38)');
await walk('n', 1600);   // toward TERRAVERN at (52,-46)
st = await state();
log('legendary approach:', st);
if (st === 'dialog') { await shot('25-legend-spot'); await throughDialog(); }
if (await state() === 'battle') {
  await page.waitForTimeout(1200); await shot('26-legend-battle');
  await winBattle();
  await waitBattleEnd();
  await settleDialog();
}

// ============ blackout ============
await D(`(() => { __DBG.gs.party.forEach(m=>m.hp=1); })()`);
await D('__DBG.warp(50,-36)');   // cave grass, lv ~25 mons will wreck us
await huntEncounter();
if (await state() === 'battle') {
  for (let i = 0; i < 40 && (await state()) === 'battle'; i++) {
    const ph = await D('__DBG.battle && __DBG.battle.phase');
    if (ph === 'menu') { await press('Enter', 280); await press('Enter', 400); } // attack, lose
    else if (ph === 'switchwait') await press('Enter', 300);
    else await page.waitForTimeout(350);
  }
  await waitBattleEnd();
  await settleDialog();
  const p = await D('__DBG.pos');
  log('after blackout pos:', p, 'party healed:', await D('__DBG.gs.party.every(m=>m.hp===m.maxHp)'));
}

console.log('\n===== ERRORS =====');
console.log(errors.length ? errors.join('\n') : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
