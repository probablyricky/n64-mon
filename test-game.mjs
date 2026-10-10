// test-game.mjs — drives MON64 headless through its whole flow
import { chromium } from 'playwright';
import fs from 'fs';

const SHOTS = '/tmp/mon64shots';
fs.mkdirSync(SHOTS, { recursive: true });
const errors = [];
const log = (...a) => console.log('[test]', ...a);

const browser = await chromium.launch({
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

const D = expr => page.evaluate(expr);
const state = () => D('window.__DBG && window.__DBG.state');
const shot = async name => { await page.screenshot({ path: `${SHOTS}/${name}.png` }); log('shot:', name); };
const press = async (k, ms = 80) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };
async function waitState(s, timeout = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const st = await state();
    if (st === s) return st;
    await page.waitForTimeout(150);
  }
  throw new Error(`timeout waiting for state ${s}, got ${await state()}`);
}
// advance dialog until state changes; selects first option on choice menus
async function throughDialog(maxPresses = 30) {
  for (let i = 0; i < maxPresses; i++) {
    const st = await state();
    if (st !== 'dialog') return st;
    await press('Enter', 260);
  }
  return await state();
}
async function winBattle() {
  // force enemy team to 1 hp then FIGHT -> first move; handle party prompts
  for (let i = 0; i < 40; i++) {
    const st = await state();
    if (st !== 'battle') return st;
    const ph = await D('__DBG.battle && __DBG.battle.phase');
    if (ph === 'menu') {
      await D('__DBG.battle.enemy().hp = 1');
      await press('Enter', 300);   // FIGHT
      await press('Enter', 400);   // first move
      await page.waitForTimeout(1600);
    } else if (ph === 'switchwait') {
      await press('Enter', 300);
    } else {
      await page.waitForTimeout(400);
    }
  }
  return await state();
}
// camera-relative controls: face the world dir, let the chase cam settle, then hold W
async function walk(dir, ms) {
  const rot = { n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 }[dir];
  await D(`__DBG.face(${rot})`);
  await page.waitForTimeout(120); // face() snaps the chase cam instantly
  await page.keyboard.down('w');
  await page.waitForTimeout(ms);
  await page.keyboard.up('w');
  await page.waitForTimeout(100);
}

// ================= run =================
await page.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await page.waitForTimeout(2200);
await shot('01-boot-logo');
await press('Enter');
await waitState('title');
await page.waitForTimeout(600);
await shot('02-title');

await press('Enter');            // NEW GAME
await waitState('dialog');
await shot('03-intro-dialog');
await throughDialog();           // intro + name pick (default RUSTY) + starter speech
// starter choice menu shows inside dialog state; throughDialog picks first (FIR)
let st = await state();
log('after starter flow state:', st);
if (st === 'dialog') await throughDialog();
await waitState('cutscene', 5000).catch(() => {});
await page.waitForTimeout(1800); // rival walks in
st = await state();
log('post-rival-walk:', st);
await throughDialog();
await waitState('battle', 8000);
await page.waitForTimeout(1600);
await shot('04-battle-rival');
await winBattle();
st = await waitState('dialog', 8000).catch(() => state());
if (st === 'dialog') await throughDialog();
await waitState('explore', 8000);
log('explore reached. party:', await D('__DBG.gs.party.map(m=>m.id+"@"+m.lv)'));
await shot('05-explore-hometown');

// walk north out of town
await walk('n', 2600);
await shot('06-route1');
log('pos:', await D('__DBG.pos'));

// force a wild encounter in route-1 grass
await D('__DBG.warp(-9,44)');
for (let i = 0; i < 25; i++) {
  await walk('n', 300); await walk('s', 300);
  const s2 = await state();
  if (s2 === 'battle') break;
  if (s2 === 'dialog') break; // trainer sightline / item / npc — handled below
}
st = await state();
log('wild encounter state:', st);
// pacing can also trip a trainer sightline or item pickup -> clear dialogs first
if (st === 'dialog') { await throughDialog(); st = await state(); }
await page.waitForTimeout(1500);
await shot('07-battle-wild');
await winBattle();
st = await state();
if (st === 'dialog') await throughDialog();
await waitState('explore', 8000);

// trainer battle — walk into Joel's sightline (may already be beaten from pacing)
if (!(await D('__DBG.gs.beaten.includes("t-joel")'))) {
  await D('__DBG.warp(-4,46)');
  await walk('n', 900);
  st = await state();
  log('after walking toward trainer:', st);
  if (st === 'dialog') { await shot('08-trainer-pre'); await throughDialog(); }
  await waitState('battle', 8000);
  await page.waitForTimeout(1400);
  await shot('09-battle-trainer');
  await winBattle();
  st = await state();
  if (st === 'dialog') await throughDialog();
  await waitState('explore', 8000);
}
log('beaten trainers:', await D('__DBG.gs.beaten'));

// party & dex screens
await D('__DBG.give(20, 8)');
await press('Enter', 400);
await shot('10-pause');
await press('Enter', 600);       // PARTY
await shot('11-party');
await press('Escape', 400);
await press('Enter', 300);       // reopen pause
await press('s', 200);
await press('Enter', 500);       // MONDEX
await shot('12-dex');
await press('Escape', 400);

// gym battle
await D('__DBG.warp(-38,28)');
await walk('n', 1500);
st = await state();
log('gym trigger state:', st);
if (st === 'dialog') await throughDialog();
if (await state() === 'battle') {
  await page.waitForTimeout(1400); await shot('13-battle-gym');
  await winBattle();
  st = await state(); if (st === 'dialog') await throughDialog();
}
log('badges:', await D('__DBG.gs.badges'));

// legendary + post-game
await D('__DBG.setFlags({champion:true})');
await D('__DBG.give(146, 55)');
await D('__DBG.warp(52,-40)');
await walk('s', 2200);
st = await state();
log('legendary approach state:', st);
await shot('14-cavern');
if (st === 'dialog') await throughDialog();
if (await state() === 'battle') {
  await page.waitForTimeout(1400);
  await shot('15-battle-legend');
  await winBattle();
  await waitState('explore', 9000).catch(() => {});
}

// save + reload continue
await D('__DBG.save()');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2200);
await press('Enter');            // skip boot
await waitState('title');
await press('s', 200);           // CONTINUE
await press('Enter');
await waitState('explore', 8000);
await shot('16-continued');
log('continued. party size:', await D('__DBG.gs.party.length'), 'dex:', await D('__DBG.gs.dex.size'));

console.log('\n===== ERRORS =====');
console.log(errors.length ? errors.join('\n') : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
