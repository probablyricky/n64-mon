// test-audio.mjs — verify the music engine: every song parses, starts, stops cleanly
import { chromium } from 'playwright';
const errors = [];
const browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

await page.goto('http://localhost:8765', { waitUntil: 'networkidle' });
await page.waitForTimeout(1800);
await page.keyboard.press('Enter');           // boot -> title
await page.waitForTimeout(900);

// audit every song's channel data
const audit = await page.evaluate(async () => {
  const m = await import('./audio.js');
  const out = {};
  for (const [name, s] of Object.entries(m.SONGS)) {
    const notes = arr => arr.filter(v => v > 0).length;
    out[name] = {
      lead: notes(s.lead), harm: notes(s.harm), bass: notes(s.bass),
      drumHits: s.drum.filter(d => d !== '-').length,
      steps: s.lead.length, bpm: s.bpm, wave: s.wave,
    };
  }
  return out;
});
for (const [n, a] of Object.entries(audit))
  console.log(`[song] ${n.padEnd(9)} bpm ${a.bpm} wave ${a.wave.padEnd(8)} steps ${a.steps} lead ${a.lead} harm ${a.harm} bass ${a.bass} drumHits ${a.drumHits}`);

// live-playback smoke: every song starts without throwing
const live = await page.evaluate(async () => {
  const m = await import('./audio.js');
  m.audioOn();
  const names = Object.keys(m.SONGS), started = [];
  for (const n of names) { try { m.playSong(n); started.push(n); } catch (e) { return { started, err: n + ': ' + e.message }; } }
  m.stopSong();
  return { started };
});
console.log('[audio] songs started ok:', live.started.join(', '));
if (live.err) errors.push('SONG START FAIL: ' + live.err);

// let two songs actually tick for a while — catches bad notes/volumes at runtime
const ticked = await page.evaluate(async () => {
  const m = await import('./audio.js');
  m.audioOn();
  m.playSong('route');
  await new Promise(r => setTimeout(r, 1500));
  m.playSong('gym');
  await new Promise(r => setTimeout(r, 1500));
  m.playSong('title');
  await new Promise(r => setTimeout(r, 1200));
  m.stopSong();
  return 'ticked';
});
console.log('[audio]', ticked);

// mute + suspended-context paths shouldn't throw
const edge = await page.evaluate(async () => {
  const m = await import('./audio.js');
  try {
    m.setMuted(true); m.playSong('wild'); m.setMuted(false);
    m.playSong('town'); m.stopSong(); m.stopSong();
    return 'edge ok';
  } catch (e) { return 'EDGE FAIL: ' + e.message; }
});
console.log('[audio]', edge);
if (edge.includes('FAIL')) errors.push(edge);

console.log('\n===== ERRORS =====');
console.log(errors.length ? errors.join('\n') : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
