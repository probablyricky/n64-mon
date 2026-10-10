// test-models.mjs — visual review: species lineup + walk cycle frames
import { chromium } from 'playwright';
import fs from 'fs';
const SHOTS = '/tmp/mon64shots'; fs.mkdirSync(SHOTS, { recursive: true });
const errors = [];
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 960, height: 720 } });
p.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
const st = () => p.evaluate('__DBG && __DBG.state');
await p.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await p.evaluate('localStorage.clear()'); await p.reload({ waitUntil: 'networkidle' });
await p.waitForTimeout(2200); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
await p.keyboard.press('Enter'); await p.waitForTimeout(700);
for (let i = 0; i < 30 && (await st()) !== 'battle'; i++) await p.keyboard.press('Enter', { delay: 200 });
await p.waitForTimeout(2400);
for (let i = 0; i < 30 && (await st()) !== 'battle'; i++) await p.keyboard.press('Enter', { delay: 200 });
// win intro battle fast
for (let i = 0; i < 60 && (await st()) === 'battle'; i++) {
  const ph = await p.evaluate('__DBG.battle && __DBG.battle.phase');
  if (ph === 'menu') { await p.evaluate('__DBG.battle.enemy().hp = 0'); await p.keyboard.press('Enter'); await p.waitForTimeout(250); await p.keyboard.press('Enter'); await p.waitForTimeout(1300); }
  else await p.waitForTimeout(300);
}
for (let i = 0; i < 30 && (await st()) === 'dialog'; i++) await p.keyboard.press('Enter', { delay: 200 });
console.log('state:', await st());

// ---- walk cycle frames ----
await p.evaluate('__DBG.warp(0, 62)');
await p.keyboard.down('w');
await p.waitForTimeout(500);
for (let i = 0; i < 3; i++) { await p.screenshot({ path: `${SHOTS}/m-walk${i}.png` }); await p.waitForTimeout(160); }
await p.keyboard.up('w');
await p.waitForTimeout(400);
await p.screenshot({ path: `${SHOTS}/m-idle.png` });

// ---- species lineup ----
// face north, spread a row of varied species in front of the player
await p.evaluate(`(() => {
  __DBG.warp(0, 40);
  const ids = [0, 1, 2, 40, 41, 42, 70, 71, 72, 100, 101, 102];
  ids.forEach((id, i) => __DBG.spawnMon(id, -11 + i * 2, 33, false));
})()`);
await p.evaluate('player_y = 0'); // noop
await p.waitForTimeout(1400);
await p.screenshot({ path: `${SHOTS}/m-lineup1.png` });
await p.evaluate(`(() => {
  const ids = [30, 31, 32, 60, 61, 62, 120, 121, 122, 144, 145];
  ids.forEach((id, i) => __DBG.spawnMon(id, -11 + i * 2, 33, false));
})()`);
await p.waitForTimeout(400);
await p.screenshot({ path: `${SHOTS}/m-lineup2.png` });
// legendaries + a shiny
await p.evaluate(`(() => {
  const ids = [146, 147, 148, 149];
  ids.forEach((id, i) => __DBG.spawnMon(id, -8 + i * 4, 30, false));
  __DBG.spawnMon(11, 8, 33, true);
})()`);
await p.waitForTimeout(400);
await p.screenshot({ path: `${SHOTS}/m-lineup3.png` });

// ---- close-up battle view of a detailed species ----
await p.evaluate('__DBG.wildBattle(71, 20)');
await p.waitForTimeout(3000);
await p.screenshot({ path: `${SHOTS}/m-battle-closeup.png` });

console.log('errors:', errors.length ? '\n' + errors.join('\n') : 'none');
await b.close();
