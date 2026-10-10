// test-game3.mjs — deterministic story-flow verification via __DBG.engage
import { chromium } from 'playwright';
import fs from 'fs';

const SHOTS = '/tmp/mon64shots';
fs.mkdirSync(SHOTS, { recursive: true });
const errors = [];
const log = (...a) => console.log('[t3]', ...a);
let failures = 0;
const check = (cond, msg) => { log(cond ? '  ✓' : '  ✗', msg); if (!cond) failures++; };

const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

const D = e => page.evaluate(e);
const state = () => D('window.__DBG && window.__DBG.state');
const shot = async n => { await page.screenshot({ path: `${SHOTS}/${n}.png` }); log('  shot:', n); };
const press = async (k, ms = 80) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
async function waitState(s, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await state() === s) return s;
    await page.waitForTimeout(150);
  }
  throw new Error(`timeout waiting ${s}, got ${await state()}`);
}
// camera-relative controls: face the world dir, let the chase cam settle, then hold W
async function walk(dir, ms) {
  const rot = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 }[dir];
  await D(`__DBG.face(${rot})`);
  await page.waitForTimeout(120);
  await page.keyboard.down('w'); await page.waitForTimeout(ms); await page.keyboard.up('w');
  await page.waitForTimeout(80);
}
async function settle() {
  let stable = 0;
  for (let i = 0; i < 150; i++) {
    const st = await state();
    if (st === 'dialog') { stable = 0; await press('Enter', 220); continue; }
    if (st === 'battle' || st === 'ending' || st === 'cutscene') return st;
    if (st === 'explore') { stable++; if (stable >= 5) return 'explore'; }
    await page.waitForTimeout(200);
  }
  return await state();
}
const names = [];
async function winBattle() {
  for (let i = 0; i < 80; i++) {
    const st = await state();
    if (st !== 'battle') return st;
    const ph = await D('__DBG.battle && __DBG.battle.phase');
    if (ph === 'menu') {
      const n = await D('__DBG.battle.o.enemyName');
      if (n && !names.includes(n)) names.push(n);
      // hp=0 so the post-attack hp<=0 faint check fires even if our move is immune
      await D('__DBG.battle.enemy().hp = 0');
      await press('Enter', 250); await press('Enter', 350);
      await page.waitForTimeout(1400);
    } else if (ph === 'switchwait') {
      const idx = await D('__DBG.gs.party.findIndex(m => m.hp > 0)');
      for (let j = 0; j < idx; j++) await press('s', 120);
      await press('Enter', 400);
      await page.waitForTimeout(600);
    } else await page.waitForTimeout(300);
  }
  return await state();
}
async function engageAndWin(id) {
  await D(`__DBG.engage('${id}')`);
  const st = await settle();
  if (st !== 'battle') { log('  engage', id, '->', st); return st; }
  await winBattle();
  return await settle();
}
// walk in dir until flagExpr true, auto-clearing dialogs and winning battles
async function walkUntil(flagExpr, dir, maxSteps = 20) {
  for (let i = 0; i < maxSteps; i++) {
    if (await D(flagExpr)) return true;
    const s = await state();
    if (s === 'dialog') { await settle(); continue; }
    if (s === 'battle') { await winBattle(); await settle(); continue; }
    if (s !== 'explore') { await settle(); continue; }
    await walk(dir, 250);
  }
  return await D(flagExpr);
}

// ============ boot + intro ============
await page.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await D('localStorage.clear()'); await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2000); await press('Enter'); await page.waitForTimeout(700);
await press('Enter'); await page.waitForTimeout(800);
for (let i = 0; i < 30 && (await state()) !== 'battle'; i++) await press('Enter', 220);
await page.waitForTimeout(2200);
for (let i = 0; i < 30 && (await state()) !== 'battle'; i++) await press('Enter', 220);
await winBattle(); await settle();
check(await state() === 'explore', 'post-intro explore');

// strong lead mon for deterministic wins
await D('__DBG.give(146, 60)');
await D(`(() => { const p = __DBG.gs.party; const i = p.findIndex(m => m.id === 146);
  if (i > 0) p.unshift(p.splice(i, 1)[0]); })()`);
check((await D('__DBG.gs.party[0].id')) === 146, 'lead mon is TERRAVERN');

// ============ gyms ============
await engageAndWin('gym-gus');
check(await D('__DBG.gs.badges') === 1, 'badge 1 from GUS');
check((await D('__DBG.gs.beaten')).includes('gym-gus'), 'gus beaten');

await engageAndWin('gym-marina');
check(await D('__DBG.gs.badges') === 2, 'badge 2 from MARINA');

// volta gym locked before malachi
await D('__DBG.engage("gym-volta")');
await settle();
check(await state() === 'explore', 'volta locked before malachi (no battle)');
await shot('30-volta-locked');

await engageAndWin('boss-malachi');
check(!!(await D('__DBG.gs.flags.malachiBeaten')), 'malachi beaten flag');

await engageAndWin('gym-volta');
check(await D('__DBG.gs.badges') === 3, 'badge 3 from VOLTA');

// ============ rival ambushes ============
await D('__DBG.warp(0,-1)');
check(await walkUntil('__DBG.gs.flags.rival2', 'n'), 'rival2 flag after ambush');
await shot('31-rival2');

await D('__DBG.warp(0,-9)');
check(await walkUntil('__DBG.gs.flags.rival3', 'n'), 'rival3 flag after ambush');

// ============ E4 + champion ============
await D('__DBG.heal()');
await D('__DBG.warp(0,-57)');
for (let i = 0; i < 40; i++) {
  let st = await state();
  if (st === 'ending') break;
  if (st === 'explore') { await walk('n', 280); continue; }
  if (st === 'dialog') { await settle(); continue; }
  if (st === 'battle') {
    const nm = await D('__DBG.battle && __DBG.battle.o.enemyName');
    if (nm && nm.includes('CHAMPION')) await shot('32-champion-battle');
    await winBattle();
    continue;
  }
  await page.waitForTimeout(400);
}
log('  fought:', names.join(', ') || 'none');
check(names.includes('ELITE OONA'), 'E4 gauntlet reached OONA');
check(names.includes('CHAMPION BLAYZE'), 'champion fight reached');
check(!!(await D('__DBG.gs.flags.champion')), 'champion flag set');
for (let i = 0; i < 60 && (await state()) !== 'explore'; i++) {
  if ((await state()) === 'dialog') await press('Enter', 220);
  else await page.waitForTimeout(400);
}
check(await state() === 'explore', 'credits ended back in explore');
await shot('33-post-credits');

// ============ legendary encounter (post-game) ============
await D('__DBG.heal()');
await D('__DBG.warp(52,-45)');
await page.waitForTimeout(700);
let st2 = await settle();
if (st2 === 'battle') {
  await waitState('battle');
  for (let i = 0; i < 20 && !(await D('__DBG.battle')); i++) await page.waitForTimeout(200);
  const en = await D('__DBG.battle.enemy().id');
  log('  legend battle vs species', en, await D(`__DBG.SPECIES[${en}].name`));
  check(en === 146, 'legendary is TERRAVERN');
  await shot('34-legend');
  await winBattle(); await settle();
} else { check(false, 'legend battle triggered, got ' + st2); }

// ============ blackout ============
await D('__DBG.heal()');
const lh = await D('__DBG.gs.lastHeal');
await D('__DBG.gs.party.forEach(m => { m.lv = 5; m.hp = 1; })');
await D('__DBG.warp(50,-36)');
await D('__DBG.wildBattle(60, 90)');
await page.waitForTimeout(1500);
for (let i = 0; i < 80 && (await state()) === 'battle'; i++) {
  const ph = await D('__DBG.battle && __DBG.battle.phase');
  if (ph === 'menu') { await press('Enter', 250); await press('Enter', 350); await page.waitForTimeout(1200); }
  else if (ph === 'switchwait') {
    const idx = await D('__DBG.gs.party.findIndex(m => m.hp > 0)');
    if (idx < 0) { await press('Escape', 200); }
    for (let j = 0; j < idx; j++) await press('s', 120);
    await press('Enter', 400);
  } else await page.waitForTimeout(400);
}
await settle();
const pos = await D('__DBG.pos');
check(Math.hypot(pos.x - lh.x, pos.z - lh.z) < 3, `blackout returned to heal spot (${pos.x.toFixed(1)},${pos.z.toFixed(1)}) vs (${lh.x.toFixed(1)},${lh.z.toFixed(1)})`);
check(await D('__DBG.gs.party.every(m=>m.hp===m.maxHp)'), 'party healed after blackout');
await shot('35-after-blackout');

// ============ save/continue ============
await D('__DBG.warp(0,64)'); // move away from the legend spot so no trigger fires on load
await page.waitForTimeout(300);
await D('__DBG.save()');
const dexBefore = await D('__DBG.gs.dex.size');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2200);
await press('Enter'); await page.waitForTimeout(500);
await press('s', 150); await press('Enter', 500);
await waitState('explore', 8000);
check(await D('__DBG.gs.dex.size') === dexBefore, 'dex restored');
check(!!(await D('__DBG.gs.flags.champion')), 'champion flag persisted');
check(await D('__DBG.gs.badges') === 3, 'badges persisted');

console.log('\n===== RESULT =====');
console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
console.log('checks failed:', failures);
await browser.close();
process.exit(errors.length || failures ? 1 : 0);
