import * as THREE from 'three';

// ============================================================
//  MON64 — a tiny N64-flavored creature game
// ============================================================

const IW = 320, IH = 240; // internal res, like the good old days

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(IW, IH, false);
renderer.domElement.id = 'game';
document.getElementById('wrap').prepend(renderer.domElement);

// ---------------- audio ----------------
let ac = null, muted = false, musicTimer = null, musicStep = 0;
function audio() { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); return ac; }
function beep(freq, dur = 0.09, type = 'square', vol = 0.04) {
  if (muted) return;
  const c = audio(), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}
const EXPLORE_TUNE = [523, 0, 659, 0, 784, 0, 659, 0, 587, 0, 698, 0, 880, 0, 784, 0];
const BATTLE_TUNE  = [392, 392, 0, 466, 392, 0, 523, 0, 392, 392, 0, 466, 587, 0, 523, 0];
function startMusic(tune, stepMs = 190) {
  stopMusic(); musicStep = 0;
  musicTimer = setInterval(() => {
    const n = tune[musicStep % tune.length];
    if (n) beep(n, 0.12, 'triangle', 0.018);
    musicStep++;
  }, stepMs);
}
function stopMusic() { if (musicTimer) clearInterval(musicTimer); musicTimer = null; }

// ---------------- textures ----------------
function makeTex(size, fn, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  fn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
const R = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const grassTex = makeTex(64, (g, s) => {
  g.fillStyle = '#58a83c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 380; i++) {
    g.fillStyle = pick(['#4c9834', '#62b848', '#54a038', '#6cc050']);
    g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 2, 2 + (Math.random() * 2 | 0));
  }
}, 24);

const dirtTex = makeTex(64, (g, s) => {
  g.fillStyle = '#b08850'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 300; i++) {
    g.fillStyle = pick(['#a07844', '#c09858', '#987038']);
    g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 2, 2);
  }
}, 3);

const tallGrassTex = makeTex(32, (g, s) => {
  g.clearRect(0, 0, s, s);
  for (let x = 0; x < s; x += 3) {
    const h = 14 + Math.random() * 14 | 0;
    g.fillStyle = pick(['#3c8828', '#48a030', '#2c7020']);
    g.fillRect(x, s - h, 2, h);
    g.fillRect(x + 1, s - h - 3, 1, 3);
  }
});

const barkTex = makeTex(32, (g, s) => {
  g.fillStyle = '#785838'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = pick(['#684c30', '#88684a']);
    g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 2, 6);
  }
});

const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const lamT = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra });

// ============================================================
//  EXPLORE SCENE
// ============================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec8f0);
scene.fog = new THREE.Fog(0x8ec8f0, 18, 46);

const cam = new THREE.PerspectiveCamera(60, IW / IH, 0.1, 100);

scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x4a7a38, 1.15));
const sun = new THREE.DirectionalLight(0xfff2d0, 1.4);
sun.position.set(10, 18, 8);
scene.add(sun);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), lamT(grassTex));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// dirt path
const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 70), lamT(dirtTex));
path.rotation.x = -Math.PI / 2; path.rotation.z = 0.25; path.position.y = 0.01;
scene.add(path);

// pond
const pond = new THREE.Mesh(new THREE.CircleGeometry(5, 14),
  lam(0x4898d8, { transparent: true, opacity: 0.9 }));
pond.rotation.x = -Math.PI / 2; pond.position.set(14, 0.02, -12);
scene.add(pond);

// clouds — flat chunky boxes
for (let i = 0; i < 7; i++) {
  const cl = new THREE.Group();
  for (let j = 0; j < 3; j++)
    cl.add(new THREE.Mesh(new THREE.BoxGeometry(R(2, 4), 0.7, R(1.5, 2.5)), lam(0xffffff)));
  cl.children.forEach((m, j) => m.position.set(j * 1.6 - 1.6, j % 2 * 0.3, 0));
  cl.position.set(R(-35, 35), R(12, 17), R(-35, 35));
  scene.add(cl);
}

// colliders
const solids = []; // {x,z,r}
function tree(x, z) {
  const t = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.6, 6), lamT(barkTex));
  trunk.position.y = 0.8;
  const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 7), lam(0x2c7828));
  top.position.y = 3.1;
  const top2 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.0, 7), lam(0x389030));
  top2.position.y = 4.3;
  t.add(trunk, top, top2);
  t.position.set(x, 0, z);
  t.rotation.y = R(0, 6);
  scene.add(t); solids.push({ x, z, r: 0.7 });
}
function rock(x, z, s = 1) {
  const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 * s, 0), lam(0x909098));
  r.position.set(x, 0.35 * s, z); r.rotation.set(R(0, 3), R(0, 3), 0);
  scene.add(r); solids.push({ x, z, r: 0.65 * s });
}
function flower(x, z) {
  const f = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 4), lam(0x389030));
  stem.position.y = 0.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 5, 4),
    lam(pick([0xf85050, 0xf8d838, 0xf8f8f8, 0xe880d8])));
  head.position.y = 0.45;
  f.add(stem, head); f.position.set(x, 0, z);
  scene.add(f);
}

// scatter the world — keep the middle clear
for (let i = 0; i < 26; i++) {
  const a = R(0, Math.PI * 2), d = R(14, 34);
  tree(Math.cos(a) * d, Math.sin(a) * d);
}
for (let i = 0; i < 10; i++) rock(R(-30, 30), R(-30, 30), R(0.6, 1.6));
for (let i = 0; i < 40; i++) flower(R(-30, 30), R(-30, 30));
solids.push({ x: 14, z: -12, r: 5 }); // pond

// tall grass patches
const grassPatches = []; // {x,z,r}
const tuftGeo = new THREE.PlaneGeometry(1.1, 0.8);
function grassPatch(x, z, r) {
  grassPatches.push({ x, z, r });
  for (let i = 0; i < r * 9; i++) {
    const g = new THREE.Mesh(tuftGeo,
      lamT(tallGrassTex, { transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
    const a = R(0, Math.PI * 2), d = Math.sqrt(Math.random()) * r;
    g.position.set(x + Math.cos(a) * d, 0.4, z + Math.sin(a) * d);
    g.rotation.y = R(0, Math.PI);
    scene.add(g);
  }
}
grassPatch(-10, 6, 4); grassPatch(8, 10, 5); grassPatch(-14, -12, 4.5);
grassPatch(4, -18, 4); grassPatch(18, 4, 3.5); grassPatch(-4, 22, 4);

// ---------------- creatures ----------------
const SPECIES = {
  chompy: {
    name: 'CHOMPY', hp: 26, atk: 6, color: 0x4878d8,
    build() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 7, 6), lam(0x4878d8));
      body.scale.set(1, 0.9, 1.1); body.position.y = 0.55;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), lam(0x4878d8));
      head.position.set(0, 1.05, 0.25);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.3), lam(0x88b8f0));
      snout.position.set(0, 0.98, 0.62);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 4), lam(0x3058a8));
      earL.position.set(-0.24, 1.4, 0.2);
      const earR = earL.clone(); earR.position.x = 0.24;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 5), lam(0x3058a8));
      tail.position.set(0, 0.6, -0.6); tail.rotation.x = -Math.PI / 2.4;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), lam(0x181818));
      eyeL.position.set(-0.16, 1.12, 0.6);
      const eyeR = eyeL.clone(); eyeR.position.x = 0.16;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.2), lam(0x3058a8));
      legL.position.set(-0.28, 0.15, 0.2);
      const legR = legL.clone(); legR.position.x = 0.28;
      const legBL = legL.clone(); legBL.position.z = -0.3;
      const legBR = legR.clone(); legBR.position.z = -0.3;
      g.add(body, head, snout, earL, earR, tail, eyeL, eyeR, legL, legR, legBL, legBR);
      g.userData.legL = legL; g.userData.legR = legR; g.userData.legBL = legBL; g.userData.legBR = legBR;
      return g;
    }
  },
  blobbit: {
    name: 'BLOBBIT', hp: 18, atk: 4, color: 0x68c838,
    build() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 5), lam(0x68c838));
      body.scale.y = 0.8; body.position.y = 0.42;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 5, 4), lam(0x181818));
      eyeL.position.set(-0.18, 0.55, 0.38);
      const eyeR = eyeL.clone(); eyeR.position.x = 0.18;
      const nub = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 4), lam(0x48a028));
      nub.position.y = 0.9;
      g.add(body, eyeL, eyeR, nub);
      return g;
    }
  },
  sproutle: {
    name: 'SPROUTLE', hp: 20, atk: 5, color: 0xb08040,
    build() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 6), lam(0xb08040));
      body.position.y = 0.5;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 5, 4), lam(0x50b038));
      leaf.scale.set(1.3, 0.4, 0.7); leaf.position.y = 1.1;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), lam(0x181818));
      eyeL.position.set(-0.16, 0.6, 0.32);
      const eyeR = eyeL.clone(); eyeR.position.x = 0.16;
      g.add(body, leaf, eyeL, eyeR);
      return g;
    }
  },
  quacko: {
    name: 'QUACKO', hp: 16, atk: 5, color: 0xf0d040,
    build() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 5), lam(0xf0d040));
      body.position.y = 0.45;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5), lam(0xf0d040));
      head.position.set(0, 0.95, 0.12);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 4), lam(0xf08028));
      beak.position.set(0, 0.92, 0.48); beak.rotation.x = Math.PI / 2;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.35, 4), lam(0xf0d040));
      tail.position.set(0, 0.55, -0.48); tail.rotation.x = -Math.PI / 2.2;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 4), lam(0x181818));
      eyeL.position.set(-0.13, 1.02, 0.36);
      const eyeR = eyeL.clone(); eyeR.position.x = 0.13;
      g.add(body, head, beak, tail, eyeL, eyeR);
      return g;
    }
  },
  cinderpup: {
    name: 'CINDRPUP', hp: 22, atk: 6, color: 0xe05838,
    build() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.85), lam(0xe05838));
      body.position.y = 0.5;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.42), lam(0xe05838));
      head.position.set(0, 0.9, 0.5);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.22), lam(0xf8b880));
      snout.position.set(0, 0.84, 0.8);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 4), lam(0xa03820));
      earL.position.set(-0.16, 1.18, 0.48);
      const earR = earL.clone(); earR.position.x = 0.16;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 5), lam(0xf8b830));
      tail.position.set(0, 0.65, -0.6); tail.rotation.x = -Math.PI / 2.1;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 4), lam(0x181818));
      eyeL.position.set(-0.13, 0.95, 0.72);
      const eyeR = eyeL.clone(); eyeR.position.x = 0.13;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.35, 0.14), lam(0xa03820));
      legL.position.set(-0.18, 0.18, 0.28);
      const legR = legL.clone(); legR.position.x = 0.18;
      const legBL = legL.clone(); legBL.position.z = -0.28;
      const legBR = legR.clone(); legBR.position.z = -0.28;
      g.add(body, head, snout, earL, earR, tail, eyeL, eyeR, legL, legR, legBL, legBR);
      g.userData.legL = legL; g.userData.legR = legR; g.userData.legBL = legBL; g.userData.legBR = legBR;
      return g;
    }
  }
};
const WILD_KEYS = ['blobbit', 'sproutle', 'quacko', 'cinderpup'];

// ---------------- player ----------------
const player = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.35), lam(0xd84040));
  body.position.y = 0.95;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 6), lam(0xf0c898));
  head.position.y = 1.55;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 8), lam(0xe03030));
  hat.position.y = 1.78;
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.3), lam(0xe03030));
  brim.position.set(0, 1.72, 0.3);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.2), lam(0x3048a8));
  legL.position.set(-0.14, 0.3, 0);
  const legR = legL.clone(); legR.position.x = 0.14;
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), lam(0x181818));
  eyeL.position.set(-0.1, 1.58, 0.25);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.1;
  player.add(body, head, hat, brim, legL, legR, eyeL, eyeR);
  player.userData = { legL, legR };
}
scene.add(player);

// follower mon that trails you — your CHOMPY
const buddy = SPECIES.chompy.build();
buddy.scale.setScalar(0.7);
scene.add(buddy);

// wild mons wandering the field
const wilds = [];
function spawnWild() {
  const key = pick(WILD_KEYS);
  const m = SPECIES[key].build();
  let x, z;
  do {
    const a = R(0, Math.PI * 2), d = R(10, 30);
    x = Math.cos(a) * d; z = Math.sin(a) * d;
  } while (Math.hypot(x - player.position.x, z - player.position.z) < 6);
  m.position.set(x, 0, z);
  m.userData.species = key;
  m.userData.wt = 0; // wander timer
  m.userData.dir = R(0, Math.PI * 2);
  m.userData.seed = Math.random() * 10;
  scene.add(m);
  wilds.push(m);
}
for (let i = 0; i < 6; i++) spawnWild();

// ============================================================
//  BATTLE SCENE
// ============================================================
const bscene = new THREE.Scene();
bscene.background = new THREE.Color(0x8ec8f0);
bscene.fog = new THREE.Fog(0x8ec8f0, 14, 30);
const bcam = new THREE.PerspectiveCamera(50, IW / IH, 0.1, 60);
bcam.position.set(0, 2.4, 6.2); bcam.lookAt(0, 0.8, 0);
bscene.add(new THREE.HemisphereLight(0xcfe8ff, 0x4a7a38, 1.15));
const bsun = new THREE.DirectionalLight(0xfff2d0, 1.4);
bsun.position.set(6, 12, 8); bscene.add(bsun);

const bground = new THREE.Mesh(new THREE.CircleGeometry(16, 20), lamT(grassTex));
bground.rotation.x = -Math.PI / 2; bscene.add(bground);

const pMon = SPECIES.chompy.build();
pMon.position.set(-2.3, 0, 0.9); pMon.rotation.y = Math.PI / 2.6;
pMon.scale.setScalar(1.15);
bscene.add(pMon);
let eMon = null;

const ball = new THREE.Group();
{
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xe03030));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam(0xf0f0f0));
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 8), lam(0x181818));
  ball.add(top, bot, band);
}
ball.visible = false; bscene.add(ball);

// ============================================================
//  UI / STATE
// ============================================================
const $ = id => document.getElementById(id);
const ui = {
  title: $('title'), hud: $('hud'), battle: $('battleUI'), msg: $('msg'),
  menu: $('menu'), flash: $('flash'), fade: $('fade'),
  eName: $('eName'), eLv: $('eLv'), eHp: $('eHp'),
  pName: $('pName'), pLv: $('pLv'), pHp: $('pHp'),
  hudPlayer: $('hudPlayer'), hudCaught: $('hudCaught'),
};

let state = 'title'; // title | explore | battle
let caught = 0, wins = 0;
const P = { hp: SPECIES.chompy.hp, maxHp: SPECIES.chompy.hp, atk: SPECIES.chompy.atk, lv: 5 };
let E = null; // {species, hp, maxHp, atk, lv}

function setHpBar(el, cur, max) {
  const p = Math.max(0, cur / max * 100);
  el.style.width = p + '%';
  el.className = p < 20 ? 'crit' : p < 50 ? 'low' : '';
}
function flash(cb) {
  let n = 0;
  const iv = setInterval(() => {
    ui.flash.style.opacity = (n % 2 === 0) ? 0.9 : 0;
    if (++n > 5) { clearInterval(iv); ui.flash.style.opacity = 0; cb && cb(); }
  }, 90);
  beep(880, 0.3, 'sawtooth', 0.05);
}
function say(text, cb, wait = 900) {
  ui.msg.textContent = text;
  if (cb) setTimeout(cb, wait);
}

// ---------------- input ----------------
const keys = {};
let menuIdx = 0;
const menuOpts = [...ui.menu.querySelectorAll('.opt')];
function selMenu(i) {
  menuIdx = (i + menuOpts.length) % menuOpts.length;
  menuOpts.forEach((o, j) => o.classList.toggle('sel', j === menuIdx));
}
menuOpts.forEach((o, i) => o.addEventListener('click', () => { selMenu(i); menuConfirm(); }));

let battlePhase = 'msg'; // msg | menu | anim
addEventListener('keydown', e => {
  keys[e.code] = true;
  audio(); // unlock audio on first input
  if (e.code === 'KeyM') { muted = !muted; if (muted) stopMusic(); else startMusic(state === 'battle' ? BATTLE_TUNE : EXPLORE_TUNE); }
  if (state === 'title' && (e.code === 'Enter' || e.code === 'KeyZ')) startGame();
  else if (state === 'battle' && battlePhase === 'menu') {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { selMenu(menuIdx - 1); beep(660, 0.05); }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { selMenu(menuIdx + 1); beep(660, 0.05); }
    if (e.code === 'Enter' || e.code === 'KeyZ' || e.code === 'Space') menuConfirm();
  }
});
addEventListener('keyup', e => keys[e.code] = false);

function startGame() {
  state = 'explore';
  ui.title.style.display = 'none';
  ui.hud.style.display = 'block';
  startMusic(EXPLORE_TUNE);
  beep(523, 0.1); setTimeout(() => beep(784, 0.15), 120);
}

// ============================================================
//  BATTLE FLOW
// ============================================================
const battleAnim = []; // {t, dur, fn(t), done()}
function animate(dur, fn, done) { battleAnim.push({ t: 0, dur, fn, done }); }

function lunge(mesh, tx, tz, done) {
  const ox = mesh.position.x, oz = mesh.position.z;
  animate(0.35, t => {
    const k = Math.sin(t * Math.PI);
    mesh.position.x = ox + (tx - ox) * 0.55 * k;
    mesh.position.z = oz + (tz - oz) * 0.55 * k;
  }, () => { mesh.position.x = ox; mesh.position.z = oz; done && done(); });
}
function shake(mesh, done) {
  const ox = mesh.position.x;
  animate(0.4, t => mesh.position.x = ox + Math.sin(t * 40) * 0.12 * (1 - t), () => {
    mesh.position.x = ox; done && done();
  });
}
function throwBall(done) {
  ball.visible = true;
  const from = pMon.position, to = eMon.position;
  animate(0.7, t => {
    ball.position.set(
      from.x + (to.x - from.x) * t,
      1.2 + Math.sin(t * Math.PI) * 1.4,
      from.z + (to.z - from.z) * t);
    ball.rotation.x = t * 12;
  }, () => {
    // absorb the mon
    animate(0.3, t => { eMon.scale.setScalar(1.15 * (1 - t)); }, () => {
      // wobble
      let w = 0;
      const wob = () => {
        if (++w > 3) { done(); return; }
        beep(300 + w * 60, 0.1);
        animate(0.45, t => ball.rotation.z = Math.sin(t * Math.PI * 2) * 0.5 * (1 - t), wob);
      };
      setTimeout(wob, 350);
    });
  });
}

function startBattle(speciesKey) {
  state = 'battle'; battlePhase = 'msg';
  startMusic(BATTLE_TUNE, 150);
  const sp = SPECIES[speciesKey];
  E = { species: sp, hp: sp.hp, maxHp: sp.hp, atk: sp.atk, lv: 2 + (Math.random() * 5 | 0) };
  if (eMon) bscene.remove(eMon);
  eMon = sp.build();
  eMon.position.set(2.3, 0, -0.9); eMon.rotation.y = -Math.PI / 2.6;
  eMon.scale.setScalar(1.15);
  bscene.add(eMon);
  ball.visible = false; ball.scale.setScalar(1); ball.rotation.set(0, 0, 0);

  flash(() => {
    ui.hud.style.display = 'none';
    ui.battle.style.display = 'block';
    ui.menu.style.display = 'none';
    ui.eName.textContent = sp.name; ui.eLv.textContent = 'Lv' + E.lv;
    ui.pLv.textContent = 'Lv' + P.lv;
    setHpBar(ui.eHp, E.hp, E.maxHp); setHpBar(ui.pHp, P.hp, P.maxHp);
    say(`Wild ${sp.name} appeared!\nGo, CHOMPY!`, () => { battlePhase = 'menu'; ui.menu.style.display = 'block'; }, 1400);
  });
}

function endBattle(text, cb) {
  ui.menu.style.display = 'none'; battlePhase = 'msg';
  say(text, () => {
    ui.fade.style.opacity = 1;
    setTimeout(() => {
      ui.battle.style.display = 'none';
      ui.hud.style.display = 'block';
      ui.fade.style.opacity = 0;
      state = 'explore';
      startMusic(EXPLORE_TUNE);
      while (wilds.length < 6) spawnWild();
      cb && cb();
    }, 550);
  }, 1300);
}

function dmgCalc(atk) { return Math.max(1, Math.round(atk * R(0.75, 1.25))); }

function enemyTurn() {
  if (E.hp <= 0) return;
  say(`Wild ${E.species.name} used TACKLE!`, () => {
    lunge(eMon, pMon.position.x, pMon.position.z, () => {
      beep(140, 0.15, 'sawtooth', 0.06);
      P.hp -= dmgCalc(E.atk);
      setHpBar(ui.pHp, P.hp, P.maxHp);
      shake(pMon, () => {
        if (P.hp <= 0) {
          endBattle('CHOMPY fainted!\nYou scurried home...', () => {
            P.hp = P.maxHp; player.position.set(0, 0, 0);
          });
        } else { battlePhase = 'menu'; ui.menu.style.display = 'block'; say('What will CHOMPY do?'); }
      });
    });
  }, 900);
}

function menuConfirm() {
  if (battlePhase !== 'menu') return;
  battlePhase = 'msg'; ui.menu.style.display = 'none';
  beep(880, 0.07);
  const act = menuOpts[menuIdx].dataset.a;

  if (act === 'fight') {
    say('CHOMPY used TACKLE!', () => {
      lunge(pMon, eMon.position.x, eMon.position.z, () => {
        beep(180, 0.15, 'sawtooth', 0.06);
        E.hp -= dmgCalc(P.atk + P.lv * 0.4);
        setHpBar(ui.eHp, E.hp, E.maxHp);
        shake(eMon, () => {
          if (E.hp <= 0) {
            wins++; const newLv = 5 + Math.floor(wins / 2);
            let txt = `Wild ${E.species.name} fainted!\nCHOMPY won!`;
            if (newLv > P.lv) { P.lv = newLv; P.maxHp += 3; P.hp = P.maxHp; P.atk += 1;
              txt += `\nCHOMPY grew to Lv${P.lv}!`;
              ui.hudPlayer.textContent = `CHOMPY Lv${P.lv}`;
              setTimeout(() => beep(1047, 0.2), 200);
            }
            endBattle(txt);
          } else enemyTurn();
        });
      });
    }, 900);
  } else if (act === 'catch') {
    say('You threw a MON BALL!', () => {
      beep(660, 0.1);
      throwBall(() => {
        const chance = 0.25 + (1 - E.hp / E.maxHp) * 0.65;
        if (Math.random() < chance) {
          caught++; ui.hudCaught.textContent = 'CAUGHT: ' + caught;
          ball.visible = false;
          setTimeout(() => beep(1319, 0.25), 100);
          endBattle(`Gotcha!\n${E.species.name} was caught!`);
        } else {
          ball.visible = false;
          eMon.scale.setScalar(1.15);
          say(`Oh no!\n${E.species.name} broke free!`, enemyTurn, 1100);
        }
      });
    }, 800);
  } else { // run
    if (Math.random() < 0.75) endBattle('Got away safely!');
    else say("Can't escape!", enemyTurn, 900);
  }
}

// ============================================================
//  MAIN LOOP
// ============================================================
const clock = new THREE.Clock();
let walkT = 0, grassTimer = 0, camYaw = 0;
const camTarget = new THREE.Vector3();

function moveWithCollision(pos, dx, dz, rad = 0.45) {
  let nx = pos.x + dx, nz = pos.z + dz;
  for (const s of solids) {
    const ddx = nx - s.x, ddz = nz - s.z, d = Math.hypot(ddx, ddz), min = s.r + rad;
    if (d < min && d > 0.001) { nx = s.x + ddx / d * min; nz = s.z + ddz / d * min; }
  }
  const edge = 36;
  pos.x = Math.max(-edge, Math.min(edge, nx));
  pos.z = Math.max(-edge, Math.min(edge, nz));
}

function updateExplore(dt) {
  // movement (camera-relative-ish, simple: screen-relative)
  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const moving = ix || iz;
  if (moving) {
    const len = Math.hypot(ix, iz); ix /= len; iz /= len;
    const spd = 6.5;
    moveWithCollision(player.position, ix * spd * dt, iz * spd * dt);
    const targetYaw = Math.atan2(ix, iz);
    let dy = targetYaw - player.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    player.rotation.y += dy * Math.min(1, dt * 12);
    walkT += dt * 10;
    const sw = Math.sin(walkT) * 0.55;
    player.userData.legL.rotation.x = sw;
    player.userData.legR.rotation.x = -sw;
    player.position.y = Math.abs(Math.sin(walkT)) * 0.06;
  } else {
    player.userData.legL.rotation.x *= 0.8;
    player.userData.legR.rotation.x *= 0.8;
    player.position.y *= 0.8;
  }

  // buddy follows loosely
  const bp = player.position, dist = buddy.position.distanceTo(bp);
  if (dist > 1.4) {
    const d = Math.atan2(bp.x - buddy.position.x, bp.z - buddy.position.z);
    buddy.rotation.y = d;
    moveWithCollision(buddy.position, Math.sin(d) * 5 * dt, Math.cos(d) * 5 * dt, 0.35);
    const sw = Math.sin(walkT * 1.3) * 0.5;
    if (buddy.userData.legL) {
      buddy.userData.legL.rotation.x = sw; buddy.userData.legR.rotation.x = -sw;
      buddy.userData.legBL.rotation.x = -sw; buddy.userData.legBR.rotation.x = sw;
    }
  }
  buddy.position.y = Math.abs(Math.sin(clock.elapsedTime * 4)) * 0.08;

  // wild mons wander
  for (const w of wilds) {
    w.userData.wt -= dt;
    if (w.userData.wt <= 0) { w.userData.wt = R(1, 3.5); w.userData.dir = R(0, Math.PI * 2); }
    w.rotation.y = w.userData.dir;
    if (w.userData.wt > 0.8) {
      moveWithCollision(w.position, Math.sin(w.userData.dir) * 1.2 * dt,
        Math.cos(w.userData.dir) * 1.2 * dt, 0.35);
    }
    w.position.y = Math.abs(Math.sin(clock.elapsedTime * 5 + w.userData.seed)) * 0.1;
    // bump into a wild mon -> battle!
    if (w.position.distanceTo(player.position) < 0.9) {
      scene.remove(w);
      wilds.splice(wilds.indexOf(w), 1);
      startBattle(w.userData.species);
      return;
    }
  }

  // tall grass encounters
  const inGrass = grassPatches.some(p =>
    Math.hypot(player.position.x - p.x, player.position.z - p.z) < p.r);
  if (inGrass && moving) {
    grassTimer += dt;
    if (grassTimer > 0.6 && Math.random() < dt * 0.55) {
      grassTimer = 0;
      startBattle(pick(WILD_KEYS));
      return;
    }
  } else grassTimer = 0;

  // chase cam
  const behind = 7, up = 4.5;
  camTarget.set(
    player.position.x - Math.sin(player.rotation.y) * behind * 0.6,
    up,
    player.position.z - Math.cos(player.rotation.y) * behind * 0.6);
  cam.position.lerp(camTarget, Math.min(1, dt * 3));
  cam.lookAt(player.position.x, 1.4, player.position.z);
}

function updateBattle(dt) {
  for (let i = battleAnim.length - 1; i >= 0; i--) {
    const a = battleAnim[i];
    a.t += dt / a.dur;
    if (a.t >= 1) { battleAnim.splice(i, 1); a.done && a.done(); }
    else a.fn(a.t);
  }
  // idle bobbing
  const t = clock.elapsedTime;
  pMon.position.y = Math.abs(Math.sin(t * 3)) * 0.1;
  if (eMon && eMon.scale.x > 0.5) eMon.position.y = Math.abs(Math.sin(t * 3.4)) * 0.1;
}

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state === 'explore') { updateExplore(dt); renderer.render(scene, cam); }
  else if (state === 'battle') { updateBattle(dt); renderer.render(bscene, bcam); }
  else renderer.render(scene, cam); // title shows the world idling behind? actually title covers it
}
loop();
