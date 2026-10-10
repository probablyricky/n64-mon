import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR:', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE:', m.text()); });
const D = e => page.evaluate(e);
const press = async (k, ms = 80) => { await page.keyboard.press(k); await page.waitForTimeout(ms); };

await page.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await D('localStorage.clear()'); await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2000); await press('Enter'); await page.waitForTimeout(600);
await press('Enter'); await page.waitForTimeout(800);
// skip through intro
for (let i = 0; i < 30 && (await D('__DBG.state')) !== 'battle'; i++) await press('Enter', 250);
await page.waitForTimeout(2500); // cutscene
for (let i = 0; i < 30 && (await D('__DBG.state')) !== 'battle'; i++) await press('Enter', 250);
// rival battle: just win
for (let i = 0; i < 40 && (await D('__DBG.state')) === 'battle'; i++) {
  const ph = await D('__DBG.battle && __DBG.battle.phase');
  if (ph === 'menu') { await D('__DBG.battle.enemy().hp=1'); await press('Enter', 250); await press('Enter', 350); await page.waitForTimeout(1500); }
  else await page.waitForTimeout(300);
}
for (let i = 0; i < 30 && (await D('__DBG.state')) === 'dialog'; i++) await press('Enter', 250);
console.log('state:', await D('__DBG.state'));

// direct wild battle vs PUPPMITE
await D('__DBG.wildBattle(0, 4)');
await page.waitForTimeout(2500);
console.log('battle started. phase:', await D('__DBG.battle.phase'));
// wait for menu
for (let i = 0; i < 20 && (await D('__DBG.battle.phase')) !== 'menu'; i++) await page.waitForTimeout(300);
console.log('phase:', await D('__DBG.battle.phase'));
console.log('menu items:', await D('__DBG.battle.menu.items.map(i=>i.label)'));
await press('s', 200);
console.log('idx after s:', await D('__DBG.battle.menu.idx'));
await press('Enter', 500);
console.log('phase after select:', await D('__DBG.battle.phase'));
await page.waitForTimeout(4500);
console.log('phase:', await D('__DBG.battle.phase'), 'msg:', await D('__DBG.battle && document.getElementById("msg").textContent'));
console.log('party:', await D('__DBG.gs.party.length'));
await page.screenshot({ path: '/tmp/mon64shots/catch-debug.png' });
await browser.close();
