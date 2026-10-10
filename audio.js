// audio.js — tiny chip engine: 2 pulse channels + triangle bass + noise drums
let ac = null, master = null, muted = false;
let song = null, timer = null, step = 0;

export function audioOn() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 1; master.connect(ac.destination);
    } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
export function isMuted() { return muted; }
export function setMuted(v) { muted = v; if (muted) stopSong(); }

// midi note -> freq
const N = {};
{
  const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  for (let o = 1; o <= 7; o++) for (let i = 0; i < 12; i++)
    N[names[i] + o] = 440 * Math.pow(2, (o * 12 + i - 57) / 12);
}

// parse "C4 E4 - G4" into midi-number-or-0 array; '~' holds previous note
function P(str) {
  const out = [];
  for (const t of str.trim().split(/\s+/)) {
    if (t === '-') out.push(0);
    else if (t === '~') out.push(-1);
    else out.push(N[t] || 0);
  }
  return out;
}

function tone(freq, dur, type, vol, slide) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ac.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g).connect(master);
  o.start(); o.stop(ac.currentTime + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, vol) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4000;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  s.connect(f).connect(g).connect(master);
  s.start(); s.stop(ac.currentTime + dur);
}

export function beep(freq, dur = 0.09, type = 'square', vol = 0.04) {
  if (muted || !ac) return;
  tone(freq, dur, type, vol);
}
export function sfx(name) {
  if (muted || !ac) return;
  const s = {
    blip:     () => tone(660, 0.05, 'square', 0.03),
    select:   () => { tone(880, 0.06, 'square', 0.04); },
    cancel:   () => tone(330, 0.08, 'square', 0.04),
    bump:     () => tone(120, 0.08, 'square', 0.05),
    hit:      () => { tone(160, 0.12, 'sawtooth', 0.06); noise(0.08, 0.04); },
    superhit: () => { tone(90, 0.2, 'sawtooth', 0.08); noise(0.15, 0.07); },
    miss:     () => tone(200, 0.1, 'sine', 0.04, 120),
    throw:    () => tone(300, 0.15, 'square', 0.04, 900),
    wobble:   () => tone(280, 0.12, 'triangle', 0.05, 340),
    caught:   () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.05), i * 90)),
    flee:     () => tone(880, 0.2, 'square', 0.04, 220),
    heal:     () => [660, 880, 990].forEach((f, i) => setTimeout(() => tone(f, 0.15, 'triangle', 0.05), i * 110)),
    levelup:  () => [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.1, 'square', 0.04), i * 70)),
    evolve:   () => [392, 494, 587, 784, 988].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.05), i * 100)),
    badge:    () => [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'square', 0.05), i * 100)),
    encounter:() => { tone(1400, 0.06, 'square', 0.05); setTimeout(() => tone(1400, 0.15, 'square', 0.05), 90); },
    door:     () => tone(220, 0.12, 'triangle', 0.05, 110),
    cry:      () => tone(500, 0.3, 'sawtooth', 0.05, 250),
    legendcry:() => { tone(150, 0.5, 'sawtooth', 0.07, 80); setTimeout(() => noise(0.3, 0.05), 100); },
    faint:    () => tone(300, 0.35, 'triangle', 0.05, 60),
    save:     () => [523, 784].forEach((f, i) => setTimeout(() => tone(f, 0.1, 'triangle', 0.04), i * 90)),
    jingle:   () => [392, 523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.13, 'square', 0.045), i * 110)),
  }[name];
  if (s) s();
}

// ---------- songs ----------
// 4-channel chip tunes: lead + harmony + bass + k/s/h drums, 32 steps (2 bars)
const D = s => s.trim().split(/\s+/); // drum pattern parser
function kick() { tone(130, 0.12, 'sine', 0.09, 45); }
function snare() { noise(0.11, 0.05); tone(190, 0.07, 'square', 0.02); }
function hat() { noise(0.035, 0.02); }

export const SONGS = {
  title: {
    bpm: 112, wave: 'square',
    lead: P('E4 - G4 B4 - - C5 - B4 A4 - G4 - - - A4 - C5 B4 - - D5 - E5 D5 - B4 - - -'),
    harm: P('B3 - E4 G4 - - E4 - G4 E4 - B3 - - - C4 - E4 G4 - - A4 - G4 A4 - G4 - - -'),
    bass: P('E3 - - E3 - - - - C3 - - C3 - - - - A2 - - A2 - - - - G2 - - B2 - - - -'),
    drum: D('k - h - s - h h k - h s - h k - h - s - h h s - h k - h - s - s -'),
  },
  town: {
    bpm: 90, wave: 'square',
    lead: P('C4 - E4 G4 A4 - G4 - E4 - - - D4 - - E4 - G4 A4 C5 - A4 G4 - E4 - D4 - C4 - -'),
    harm: P('E3 - G3 C4 E4 - C4 - G3 - - - B3 - - - G3 - C4 E4 G4 - E4 C4 - G3 - B3 - G3 - -'),
    bass: P('C3 - - - C3 - - - F3 - - - G3 - - - C3 - - - F3 - - - C3 - G3 - C3 - - -'),
    drum: D('- - - - - - - - s - - - - - - - - - - - - - - - s - - - - - - s'),
  },
  route: {
    bpm: 132, wave: 'square',
    lead: P('C5 - B4 G4 A4 - - - G4 A4 B4 - C5 - - - D5 - C5 B4 A4 - G4 - A4 B4 C5 - D5 - - -'),
    harm: P('E4 - D4 B3 C4 - - - B3 C4 D4 - E4 - - - F4 - E4 D4 C4 - B3 - C4 D4 E4 - G4 - - -'),
    bass: P('C3 - G3 - C3 - G3 - F3 - C3 - G3 - B2 - F3 - C3 - D3 - G3 - C3 - E3 - G3 - B2 -'),
    drum: D('k - h s - h k h k - h s - h s s - k - h s - h k - k - h s - h s h h'),
  },
  forest: {
    bpm: 80, wave: 'triangle',
    lead: P('A3 - - E4 - - D4 - C4 - - - E4 - - - A3 - - G4 - - E4 - D4 - - - B3 - - -'),
    harm: P('E3 - - A3 - - F3 - A3 - - - C4 - - - E3 - - B3 - - G3 - F3 - - - G3 - - -'),
    bass: P('A2 - - - A2 - - - F2 - - - E2 - - - A2 - - - G2 - - - F2 - - - E2 - - -'),
    drum: D('- - - - s - - - - - - - s - - - - - - - s - - - - - - - s s - -'),
  },
  wild: {
    bpm: 152, wave: 'sawtooth',
    lead: P('E4 E4 - F4 E4 - D#4 E4 - - - E4 - G4 A4 - E4 E4 - F4 G4 - A4 B4 - - - B4 - A4 G4 - -'),
    harm: P('B3 B3 - C4 B3 - B3 B3 - - - B3 - B3 C4 - B3 B3 - C4 D4 - D4 D4 - - - D4 - C4 B3 - -'),
    bass: P('E2 E2 - E2 E2 - E2 E2 - - - A2 - A2 B2 - - E2 E2 - E2 E2 - A2 A2 - - - B2 - B2 E2 - -'),
    drum: D('k s - k s - k s k s - k s k s s k s - k s - k s k s - k s s s s'),
  },
  trainer: {
    bpm: 148, wave: 'sawtooth',
    lead: P('G4 - - G#4 G4 - F4 G4 - - - G4 - A4 A#4 - - G4 - - G#4 A4 - A#4 B4 - - - D5 - C5 B4 - -'),
    harm: P('D4 - - D#4 D4 - C4 D4 - - - D4 - E4 F4 - - D4 - - D#4 F4 - F4 G4 - - - A4 - G4 F4 - -'),
    bass: P('G2 G2 - G2 G2 - G2 G2 - - - C3 - C3 D3 - - G2 G2 - G2 G2 - C3 C3 - - - D3 - D3 G2 - -'),
    drum: D('k s - k s s - - k s - k s - s s k s - k s s - - k s - k s s s s'),
  },
  gym: {
    bpm: 140, wave: 'sawtooth',
    lead: P('B4 - A4 B4 - - G4 - B4 - D5 - B4 - - - E5 - D5 B4 - - A4 - B4 D5 - B4 - A4 - -'),
    harm: P('G4 - F4 G4 - - E4 - G4 - B4 - G4 - - - C5 - B4 G4 - - F4 - G4 B4 - G4 - E4 - -'),
    bass: P('E2 - E2 - E2 - E3 - E2 - E2 - D2 - B2 - C3 - C3 - C3 - B2 - A2 - A2 - B2 - E2 -'),
    drum: D('k - s - k - s k k - s - k - s s k - s - k - s k k - s - k s k s s'),
  },
  champion: {
    bpm: 128, wave: 'sawtooth',
    lead: P('D5 - - C5 D5 - - - A4 - - C5 D5 - - - F5 - - E5 D5 - - - C5 - D5 E5 F5 - - -'),
    harm: P('A4 - - A4 A4 - - - F4 - - A4 A4 - - - C5 - - C5 A4 - - - A4 - A4 C5 C5 - - -'),
    bass: P('D3 - - - D3 - - - A2 - - - A2 - - - A#2 - - - A#2 - - - C3 - - - D3 - - -'),
    drum: D('k - - s k - - - k - - s k - s - k - - s k - - - k - - s k s s s'),
  },
  legend: {
    bpm: 66, wave: 'triangle',
    lead: P('E4 - - - D#4 - - - E4 - - - B4 - - - A4 - - - G4 - - - F4 - - - B4 - - -'),
    harm: P('B3 - - - B3 - - - B3 - - - G#3 - - - C4 - - - B3 - - - B3 - - - G#3 - - -'),
    bass: P('E2 - - - - - - - E2 - - - - - - - A2 - - - - - - - G2 - - - B2 - - -'),
    drum: D('- - - - - - - - - - - - - - - s - - - - - - - - - - - - - - k s'),
  },
  victory: {
    bpm: 150, wave: 'square',
    lead: P('C5 C5 C5 - C5 - D5 - E5 - - - G5 - - - A5 G5 - - E5 - D5 - E5 - D5 - C5 - - -'),
    harm: P('E4 E4 E4 - E4 - F4 - G4 - - - E5 - - - F5 E5 - - C5 - B4 - C5 - B4 - E4 - - -'),
    bass: P('C3 - - - C3 - - - C3 - - - G3 - - - F3 - - - C3 - - - D3 - G3 - C3 - - -'),
    drum: D('k - s - k - s - k - s - k s s s k - s - k - s - k s s s s s s s'),
  },
  ending: {
    bpm: 76, wave: 'triangle',
    lead: P('G4 - A4 - B4 - - - C5 - B4 - A4 - - - B4 - C5 - D5 - - - E5 - D5 - B4 - - -'),
    harm: P('E4 - F4 - G4 - - - G4 - G4 - F4 - - - G4 - G4 - B4 - - - C5 - B4 - G4 - - -'),
    bass: P('G2 - - - E3 - - - C3 - - - D3 - - - G3 - - - E3 - - - A3 - - - D3 - - -'),
    drum: D('- - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -'),
  },
};

export function playSong(name) {
  if (!audioOn()) return;
  stopSong();
  song = SONGS[name];
  if (!song || muted) return;
  step = 0;
  const stepDur = 60 / song.bpm / 4 * 1000;
  timer = setInterval(() => {
    if (muted) return;
    const l = song.lead[step % song.lead.length];
    const h = song.harm[step % song.harm.length];
    const b = song.bass[step % song.bass.length];
    const d = song.drum[step % song.drum.length];
    if (l > 0) tone(l, stepDur / 1000 * 1.8, song.wave, 0.034);
    if (h > 0) tone(h, stepDur / 1000 * 1.6, 'square', 0.018);
    if (b > 0) tone(b, stepDur / 1000 * 2.2, 'triangle', 0.05);
    if (d === 'k') kick(); else if (d === 's') snare(); else if (d === 'h') hat();
    step++;
  }, stepDur);
}
export function stopSong() { if (timer) clearInterval(timer); timer = null; }
export function currentSong() { return song; }
