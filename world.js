// world.js — the island of TOHJO-ISH: towns, routes, people, and triggers
import * as THREE from 'three';
import { lam, lamT, buildHuman, buildMon } from './models.js';
import { SPECIES } from './species.js';
import { mulberry } from './species.js';

const R = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export function makeTex(size, fn, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  fn(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}

const grassTex = makeTex(64, (g, s) => {
  g.fillStyle = '#58a83c'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 380; i++) {
    g.fillStyle = pick(['#4c9834', '#62b848', '#54a038', '#6cc050']);
    g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 2, 2 + (Math.random() * 2 | 0));
  }
}, 40);
const dirtTex = makeTex(64, (g, s) => {
  g.fillStyle = '#b08850'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 300; i++) {
    g.fillStyle = pick(['#a07844', '#c09858', '#987038']);
    g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 2, 2);
  }
}, 4);
const stoneTex = makeTex(64, (g, s) => {
  g.fillStyle = '#9898a0'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 200; i++) {
    g.fillStyle = pick(['#888890', '#a8a8b0', '#787880']);
    g.fillRect(Math.random() * s | 0, Math.random() * s | 0, 4, 3);
  }
}, 4);
const tallGrassTex = makeTex(32, (g, s) => {
  g.clearRect(0, 0, s, s);
  for (let x = 0; x < s; x += 3) {
    const h = 14 + Math.random() * 14 | 0;
    g.fillStyle = pick(['#3c8828', '#48a030', '#2c7020']);
    g.fillRect(x, s - h, 2, h);
    g.fillRect(x + 1, s - h - 3, 1, 3);
  }
});
const darkGrassTex = makeTex(32, (g, s) => {
  g.clearRect(0, 0, s, s);
  for (let x = 0; x < s; x += 3) {
    const h = 14 + Math.random() * 14 | 0;
    g.fillStyle = pick(['#284860', '#305878', '#203848']);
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

// ---------- helpers ----------
export function byType(type, stage) {
  return SPECIES.filter(s => s.type === type && s.stage === stage && !s.legend && s.id < 144).map(s => s.id);
}
const TYPE_POOL = {};
for (const t of ['NRM','FIR','WTR','GRS','ELE','ROC','GND','FLY','PSY','BUG','GHO','DRG'])
  for (const st of [0, 1, 2]) TYPE_POOL[t + st] = byType(t, st);
export { TYPE_POOL };

// a spawn pool: weighted species ids for a habitat key
export function poolFor(habitat, stageMax = 2) {
  const ids = [];
  for (const sp of SPECIES) {
    if (sp.legend || sp.id >= 144) continue;
    let ok = false, w = 1;
    if (habitat === 'victory') { ok = sp.stage >= 1; w = 2; }
    else if (habitat === 'grave') { ok = sp.type === 'GHO' || (sp.type === 'PSY' && sp.stage === 0); w = [8, 4, 1][sp.stage]; }
    else if (habitat === 'glitch') { ok = sp.stage === 2 || sp.type === 'DRG'; w = 1; }
    else {
      if (sp.stage > stageMax) continue;
      const h = { WTR: 'pond', ROC: 'mountain', GND: 'mountain', GHO: 'cave', PSY: 'cave', BUG: 'forest', GRS: 'forest', FIR: 'mountain', ELE: 'mountain', DRG: 'cave' }[sp.type] || 'grass';
      ok = h === habitat;
      w = [10, 4, 1][sp.stage];
    }
    if (ok) for (let i = 0; i < w; i++) ids.push(sp.id);
  }
  return ids;
}

// ============================================================
export function buildWorld(scene) {
  const W = { solids: [], npcs: [], trainers: [], triggers: [], grassZones: [], wanderers: [], itemSpots: [], legendSpots: [], anim: [] };
  const S = (x, z, r) => W.solids.push({ x, z, r });

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), lamT(grassTex));
  ground.rotation.x = -Math.PI / 2; scene.add(ground);

  const dirt = (x, z, w, d, rot = 0) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lamT(dirtTex));
    p.rotation.x = -Math.PI / 2; p.rotation.z = rot; p.position.set(x, 0.02, z);
    scene.add(p);
  };

  // paths: hometown->route1->fork; west to rustport; east to brinehollow; north to volta/stadium
  dirt(0, 60, 6, 30);            // hometown main street
  dirt(0, 42, 5, 26);            // route 1
  dirt(-32, 24, 44, 5);          // west road to rustport
  dirt(30, 24, 40, 5);           // east road to brinehollow
  dirt(0, -8, 5, 34);            // route 3 north
  dirt(0, -44, 5, 24, 0);        // volta -> victory road
  dirt(-38, -32, 30, 4);         // volta -> graveyard
  dirt(38, -32, 30, 4);          // volta -> cavern

  function tree(x, z, dark = false) {
    const t = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 1.6, 6), lamT(barkTex));
    trunk.position.y = 0.8;
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 7), lam(dark ? 0x1c4820 : 0x2c7828));
    top.position.y = 3.1;
    const top2 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.0, 7), lam(dark ? 0x285828 : 0x389030));
    top2.position.y = 4.3;
    t.add(trunk, top, top2);
    t.position.set(x, 0, z); t.rotation.y = R(0, 6);
    scene.add(t); S(x, z, 0.7);
  }
  function rock(x, z, s = 1, col = 0x909098) {
    const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 * s, 0), lam(col));
    r.position.set(x, 0.35 * s, z); r.rotation.set(R(0, 3), R(0, 3), 0);
    scene.add(r); S(x, z, 0.65 * s);
  }
  function flower(x, z) {
    const f = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 4), lam(0x389030));
    stem.position.y = 0.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 5, 4), lam(pick([0xf85050, 0xf8d838, 0xf8f8f8, 0xe880d8])));
    head.position.y = 0.45;
    f.add(stem, head); f.position.set(x, 0, z); scene.add(f);
  }
  function mushroom(x, z) {
    const m = new THREE.Group();
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.3, 5), lam(0xf0e0c8));
    st.position.y = 0.15;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xd84040));
    cap.position.y = 0.28;
    m.add(st, cap); m.position.set(x, 0, z); scene.add(m);
  }
  function fence(x1, z1, x2, z2) {
    // row of little posts along a segment
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), n = Math.max(2, Math.round(len / 1.4));
    for (let i = 0; i <= n; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.7, 0.12), lam(0x885830));
      p.position.set(x1 + dx * i / n, 0.35, z1 + dz * i / n);
      scene.add(p);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(dx) || 0.1, 0.08, Math.abs(dz) || 0.1), lam(0x885830));
    rail.position.set((x1 + x2) / 2, 0.55, (z1 + z2) / 2);
    if (Math.abs(dx) > 0.1 && Math.abs(dz) > 0.1) rail.rotation.y = Math.atan2(dx, dz), rail.scale.x = 1; // diagonal rare
    scene.add(rail);
    // collider as a few circles
    for (let i = 0; i <= n; i += 2) S(x1 + dx * i / n, z1 + dz * i / n, 0.5);
  }
  function house(x, z, w = 5, d = 4, wall = 0xe0d0b0, roof = 0xc05038) {
    const h = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, 2.6, d), lam(wall));
    b.position.y = 1.3;
    const r = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.75, 1.6, 4), lam(roof));
    r.position.y = 3.4; r.rotation.y = Math.PI / 4;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), lam(0x482818));
    door.position.set(0, 0.75, d / 2 + 0.02);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.7, 0.1), lam(0x88c8e8));
    win.position.set(w / 4, 1.6, d / 2 + 0.02);
    h.add(b, r, door, win);
    h.position.set(x, 0, z); scene.add(h);
    S(x, z, Math.max(w, d) / 2 + 0.2);
    return h;
  }
  function sign(x, z, text, name = 'SIGN') {
    const s = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), lam(0x684c30));
    post.position.y = 0.45;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.08), lam(0xd8b878));
    board.position.y = 1.0;
    s.add(post, board); s.position.set(x, 0, z); scene.add(s);
    S(x, z, 0.3);
    W.npcs.push({ x, z, sign: true, name, look: null, lines: [{ who: name, text }] });
  }
  function grave(x, z) {
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.15), lamT(stoneTex));
    gr.position.set(x, 0.45, z); gr.rotation.y = R(-0.2, 0.2);
    scene.add(gr); S(x, z, 0.4);
  }
  function pedestal(x, z) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.9, 6), lamT(stoneTex));
    p.position.set(x, 0.45, z); scene.add(p); S(x, z, 0.5);
    const ball = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xe03030));
    const bot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam(0xf0f0f0));
    ball.add(top, bot); ball.position.set(x, 1.1, z); scene.add(ball);
    W.anim.push({ obj: ball, fn: t => { ball.rotation.y = t; ball.position.y = 1.1 + Math.sin(t * 2 + x) * 0.08; } });
    return ball;
  }
  function torch(x, z) {
    const t = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 5), lam(0x383838));
    pole.position.y = 0.7;
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 5), lam(0xf88828));
    fl.position.y = 1.6;
    t.add(pole, fl); t.position.set(x, 0, z); scene.add(t);
    W.anim.push({ obj: fl, fn: tm => { fl.scale.y = 1 + Math.sin(tm * 9 + x) * 0.25; } });
    S(x, z, 0.3);
  }

  function npc(x, z, opt) {
    const h = buildHuman(opt.look || {});
    h.position.set(x, 0, z); h.rotation.y = opt.face ?? 0;
    scene.add(h); S(x, z, 0.45);
    const n = { x, z, obj: h, name: opt.name, lines: opt.lines, heal: opt.heal, wander: opt.wander, seed: Math.random() * 10, dir: R(0, 6.3), wt: 0 };
    W.npcs.push(n);
    return n;
  }
  function trainer(x, z, def) {
    const t = npc(x, z, { name: def.name, look: def.look, face: def.face });
    t.trainer = def; // {id, team, sight, pre, post, flag}
    W.trainers.push(t);
    return t;
  }
  function grassZone(x, z, r, habitat, lvMin, lvMax, dark = false) {
    W.grassZones.push({ x, z, r, habitat, lvMin, lvMax });
    const tex = dark ? darkGrassTex : tallGrassTex;
    for (let i = 0; i < r * 9; i++) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8),
        lamT(tex, { transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }));
      const a = R(0, Math.PI * 2), d = Math.sqrt(Math.random()) * r;
      g.position.set(x + Math.cos(a) * d, 0.4, z + Math.sin(a) * d);
      g.rotation.y = R(0, Math.PI);
      scene.add(g);
    }
  }
  function pond(x, z, r) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 14), lam(0x4898d8, { transparent: true, opacity: 0.9 }));
    p.rotation.x = -Math.PI / 2; p.position.set(x, 0.02, z); scene.add(p);
    S(x, z, r);
  }
  function trig(id, x, z, r, cond, run) { W.triggers.push({ id, x, z, r, cond, run, fired: false }); }
  function item(x, z, kind) {
    const it = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), lam(kind === 'potion' ? 0xd858f0 : 0xf8d838));
    it.position.set(x, 0.4, z); scene.add(it);
    W.anim.push({ obj: it, fn: t => { it.rotation.y = t * 3; it.position.y = 0.4 + Math.sin(t * 4) * 0.1; } });
    W.itemSpots.push({ x, z, kind, obj: it, taken: false });
  }
  function wanderMon(x, z, speciesId, lv) {
    const sp = SPECIES[speciesId];
    const m = buildMon(sp, false);
    m.position.set(x, 0, z); scene.add(m);
    W.wanderers.push({ obj: m, speciesId, lv, dir: R(0, 6.3), wt: 0, seed: Math.random() * 9, hx: x, hz: z });
  }

  // ============================================================
  //  MOSSTOWN (hometown) z 55..78
  // ============================================================
  fence(-22, 78, 22, 78); fence(-22, 52, -4, 52); fence(4, 52, 22, 52);
  fence(-22, 52, -22, 78); fence(22, 52, 22, 78);
  house(-11, 66, 5, 4, 0xe0d0b0, 0xc05038);   // player house
  house(11, 66, 5, 4, 0xd8c8b0, 0x4868b0);    // rival house
  house(0, 57, 7, 5, 0xf0e8d0, 0x38a058);     // the lab
  sign(-6, 60, 'MOSSTOWN\nPop. 12. Smells like wet dirt and ambition.');
  sign(4.5, 53.5, 'MAPLE MON LAB\n"Science, but smaller."');

  npc(-8, 63, {
    name: 'MOM', look: { shirt: 0xd8a0c0, pants: 0x685048, hat: 'hair', hair: 0x684030 }, face: 2.6,
    heal: true,
    lines: g => g.badges > 0
      ? [{ who: 'MOM', text: `${g.badges} badges! Your father would be so proud.\nIf he were here. Or real.` }, { text: 'Rest up, baby. (Party healed!)' }]
      : [{ who: 'MOM', text: 'Oh, my baby\'s first adventure...\nCome home safe or don\'t come home at all!' }, { text: 'Kidding! Mostly. (Party healed!)' }],
  });
  npc(8, 63, {
    name: 'BLAYZE\'S MOM', look: { shirt: 0x6888b0, pants: 0x484848, hat: 'hair', hair: 0x302018 }, face: -2.6,
    lines: [{ who: 'BLAYZE\'S MOM', text: 'My son says he\'s gonna be champion.\nBetween you and me? Kid couldn\'t beat a rug.' }],
  });
  npc(-14, 70, {
    name: 'OLD MAN CEDRIC', look: { shirt: 0x787868, pants: 0x585038, hat: 'bald' },
    lines: [{ who: 'OLD MAN CEDRIC', text: 'Long ago the four old gods fought over this island.\nTERRAVERN under the mountain. SELAMOTH in the graves.' },
      { text: 'ABYSSCALE in the deep pond. And the fourth one...\nwe don\'t say its name. It\'s a glitch in the world, kid.' },
      { text: 'They only wake for a CHAMPION. So go win, then go bothering gods.' }],
  });
  npc(14, 70, {
    name: 'KID PIXEL', look: { shirt: 0xf0d040, pants: 0x3048a8, hat: 'cap', hatColor: 0x38a038 }, wander: 3,
    lines: [{ who: 'KID PIXEL', text: 'I saw a GOLDEN mon once! Dad says I was lying.\nHe lies about mom\'s "friend" Gerald too, so who knows.' },
      { text: 'Wanna know a cheat? Up up, down down, left right, left right, B A.\nDo it on the title screen. Or don\'t. I\'m not your dad.' }],
  });
  const prof = npc(0, 62, {
    name: 'PROF. MAPLE', look: { shirt: 0xf0f0f0, pants: 0x585858, hat: 'hair', hair: 0xd8d8d8 },
    lines: [{ who: 'PROF. MAPLE', text: 'Come see me at the lab, kid.' }],
  });
  W.prof = prof;

  // starter pedestals (appear during intro)
  const pedBalls = [pedestal(-1.6, 60), pedestal(0, 59.4), pedestal(1.6, 60)];
  pedBalls.forEach(b => b.visible = false);
  W.pedBalls = pedBalls;

  // hometown gate: can't leave before picking starter
  trig('gate-town', 0, 52, 3, g => !g.flags.starter,
    api => api.say([{ who: 'PROF. MAPLE', text: 'Whoa whoa whoa! You\'re gonna walk out there with NO mon?\nThat\'s how kids get ate. Come see me first!' }],
      () => api.pushback(0, 55.5)));

  // ============================================================
  //  ROUTE 1  z 30..52
  // ============================================================
  grassZone(-9, 44, 4.5, 'grass', 2, 5);
  grassZone(9, 47, 4, 'grass', 2, 5);
  grassZone(-11, 36, 4, 'grass', 3, 6);
  grassZone(10, 34, 4.5, 'grass', 3, 7);
  sign(3, 49, 'ROUTE 1\nWild mons in the grass. They bite. Have fun.');
  tree(-16, 48); tree(-18, 40); tree(16, 44); tree(18, 38); tree(-16, 32);
  flower(-6, 46); flower(7, 40); flower(-12, 42); flower(13, 48);
  item(-13, 45, 'potion'); item(12, 37, 'potion');
  item(19, 74, 'token');

  trainer(-4, 40, {
    id: 't-joel', name: 'YOUNGSTER JOEL', face: Math.PI,
    look: { shirt: 0x58a858, pants: 0x685048, hat: 'cap', hatColor: 0x887048 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.NRM0), lv: 5 }],
    pre: [{ who: 'YOUNGSTER JOEL', text: 'Hey! My dad bought me this mon at the mall!\nPrepare to be moderately inconvenienced!' }],
    post: [{ who: 'YOUNGSTER JOEL', text: 'Dad\'s getting a refund.' }],
  });
  trainer(6, 33, {
    id: 't-sam', name: 'BUG CATCHER SAM', face: Math.PI,
    look: { shirt: 0x88a838, pants: 0x584838, hat: 'hair', hair: 0x483818 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.BUG0), lv: 5 }, { id: pick(TYPE_POOL.BUG0), lv: 6 }],
    pre: [{ who: 'BUG CATCHER SAM', text: 'I catch bugs. I catch feelings.\nMostly bugs though. FIGHT ME.' }],
    post: [{ who: 'BUG CATCHER SAM', text: 'My bugs are soft. Like me.' }],
  });
  trainer(-14, 26, {
    id: 't-anne', name: 'LASS ANNE', face: 1.4,
    look: { shirt: 0xe078b8, pants: 0xf0f0f0, hat: 'hair', hair: 0xa05828 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.FLY0), lv: 6 }, { id: pick(TYPE_POOL.GRS0), lv: 7 }],
    pre: [{ who: 'LASS ANNE', text: 'Eek! A traveler! You look strong.\nBeat me and I\'ll think you\'re cool. Maybe.' }],
    post: [{ who: 'LASS ANNE', text: 'You\'re cool. Definitely.' }],
  });

  // ============================================================
  //  RUSTPORT CITY (west)  x -65..-25, z 10..35  — ROC gym
  // ============================================================
  fence(-66, 36, -24, 36); fence(-66, 8, -66, 36); fence(-66, 8, -24, 8); fence(-24, 8, -24, 22); fence(-24, 26, -24, 36);
  house(-52, 16, 5, 4, 0xd8c8b8, 0x687888);
  house(-58, 28, 5, 4, 0xc8b8a8, 0x687888);
  // gym building — big stone box
  {
    const gm = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 7), lamT(stoneTex));
    b.position.y = 2.25;
    const r = new THREE.Mesh(new THREE.ConeGeometry(6.5, 2.5, 4), lam(0x585860));
    r.position.y = 5.7; r.rotation.y = Math.PI / 4;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.15), lam(0x282828));
    door.position.set(0, 1.2, 3.55);
    gm.add(b, r, door); gm.position.set(-38, 0, 17); scene.add(gm);
    S(-38, 17, 5.6);
  }
  sign(-42, 21.5, 'RUSTPORT GYM\nLeader: GRAVEL GUS\n"Rocks don\'t bleed."');
  sign(-30, 30, 'RUSTPORT CITY\nWe mine rocks. That\'s it. That\'s the town.');
  npc(-32, 28, {
    name: 'NURSE JOYCE', look: { shirt: 0xf0a0b0, pants: 0xf0f0f0, hat: 'nurse' }, heal: true,
    lines: [{ who: 'NURSE JOYCE', text: 'You look like hell. Sit.\n(Party healed!)' }],
  });
  npc(-50, 22, {
    name: 'MINER DALE', look: { shirt: 0x988858, pants: 0x483828, hat: 'cap', hatColor: 0xf0d040 },
    lines: [{ who: 'MINER DALE', text: 'Gus is tough. His rock mons will cave your face in.\nBring water or grass types. Or a miracle.' }],
  });
  npc(-57, 32, {
    name: 'GRUMPY HELEN', look: { shirt: 0x785868, pants: 0x484848, hat: 'hair', hair: 0xc8c8c8 },
    lines: [{ who: 'GRUMPY HELEN', text: 'Damn kids and their damn mon battles.\nBack in my day we settled arguments with rocks.\nActual rocks. Gus and I get along.' }],
  });
  item(-60, 20, 'potion');
  trainer(-38, 25, {
    id: 'gym-gus', name: 'LEADER GUS', face: Math.PI * 0.5, gym: true, badge: 'STONE',
    look: { shirt: 0x686860, pants: 0x383830, hat: 'bald' },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.ROC0), lv: 11 }, { id: pick(TYPE_POOL.ROC0), lv: 12 }, { id: pick(TYPE_POOL.GND0), lv: 13 }],
    pre: [{ who: 'LEADER GUS', text: 'I\'m Gus. I bench-press boulders and eat gravel.\nShow me what those soft little hands can do.' }],
    post: [{ who: 'LEADER GUS', text: 'Hah! You fight like a landslide — messy but you get there.\nTake the STONE BADGE. Don\'t tell Helen I smiled.' }],
  });

  // ============================================================
  //  VELD FOREST (east, z 40..62)
  // ============================================================
  const rndF = mulberry(42);
  for (let i = 0; i < 40; i++) {
    const x = 22 + rndF() * 42, z = 40 + rndF() * 22;
    if (Math.abs(x - 38) < 4 && Math.abs(z - 48) < 4) continue; // clearing
    tree(x, z, true);
  }
  grassZone(30, 46, 4.5, 'forest', 5, 9, true);
  grassZone(48, 52, 4.5, 'forest', 6, 10, true);
  grassZone(56, 44, 4, 'forest', 6, 10, true);
  pond(38, 56, 4);
  grassZone(34, 52, 3, 'pond', 6, 11, true);
  sign(24, 42, 'VELD FOREST\nDark. Damp. Probably haunted. Bugs definitely.');
  mushroom(28, 50); mushroom(44, 46); mushroom(52, 56); mushroom(60, 48);
  trainer(34, 48, {
    id: 't-picnic', name: 'PICNICKER MAY', face: -1.2,
    look: { shirt: 0xe8a050, pants: 0x687848, hat: 'hair', hair: 0x683820 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.GRS0), lv: 8 }, { id: pick(TYPE_POOL.BUG0), lv: 9 }],
    pre: [{ who: 'PICNICKER MAY', text: 'You stepped on my sandwich.\nIt had ONE job. Die with honor!' }],
    post: [{ who: 'PICNICKER MAY', text: 'RIP sandwich. And my dignity.' }],
  });
  npc(40, 50, {
    name: 'FISHERMAN BUCK', look: { shirt: 0x4878a0, pants: 0x584838, hat: 'cap', hatColor: 0x385878 },
    lines: [{ who: 'FISHERMAN BUCK', text: 'Damn NOKAPPA keeps eating my bait. Greedy little bastard.\nIf you see a weird turtle thing — kick it for me.' },
      { text: 'Folks say an even bigger thing sleeps under this pond.\nBut that\'s drunk-people talk. Probably.' }],
  });
  item(56, 58, 'potion');

  // ============================================================
  //  BRINEHOLLOW (east city) x 25..65, z 10..35 — WTR gym
  // ============================================================
  fence(24, 36, 66, 36); fence(66, 8, 66, 36); fence(24, 8, 66, 8); fence(24, 8, 24, 22); fence(24, 26, 24, 36);
  house(34, 15, 5, 4, 0xc8d8e0, 0x3878b0);
  house(56, 14, 5, 4, 0xd8e0e8, 0x3878b0);
  house(58, 28, 5, 4, 0xc0d0d8, 0x4868a0);
  {
    const gm = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 7), lam(0x6898c8));
    b.position.y = 2.25;
    const r = new THREE.Mesh(new THREE.ConeGeometry(6.5, 2.5, 4), lam(0x2868a8));
    r.position.y = 5.7; r.rotation.y = Math.PI / 4;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.15), lam(0x182838));
    door.position.set(0, 1.2, 3.55);
    gm.add(b, r, door); gm.position.set(44, 0, 16); scene.add(gm);
    S(44, 16, 5.6);
  }
  pond(33, 27, 3.5);
  sign(40, 20.5, 'BRINEHOLLOW GYM\nLeader: MARINA\n"Sink or swim. Mostly sink."');
  sign(52, 20, 'BRINEHOLLOW\nSalt air, wet dogs, questionable fish.');
  npc(48, 26, {
    name: 'NURSE WANDA', look: { shirt: 0xf0a0b0, pants: 0xf0f0f0, hat: 'nurse' }, heal: true,
    lines: [{ who: 'NURSE WANDA', text: 'Your mons look pooped. Fix ya right up.\n(Party healed!)' }],
  });
  npc(28, 14, {
    name: 'SAILOR PEG', look: { shirt: 0x3858a8, pants: 0xf0e8d0, hat: 'cap', hatColor: 0xf0f0f0 },
    lines: [{ who: 'SAILOR PEG', text: 'Marina once punched a shark so hard it evolved.\nTrue story. I was the shark.' }],
  });
  item(60, 33, 'potion');
  trainer(44, 24, {
    id: 'gym-marina', name: 'LEADER MARINA', face: Math.PI * 0.6, gym: true, badge: 'SURF',
    look: { shirt: 0x48a8d8, pants: 0x2868a8, hat: 'hair', hair: 0x205878 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.WTR0), lv: 15 }, { id: pick(TYPE_POOL.WTR1), lv: 17 }, { id: pick(TYPE_POOL.WTR0), lv: 16 }],
    pre: [{ who: 'LEADER MARINA', text: 'I\'m Marina. The tide doesn\'t apologize and neither do I.\nReady to drown in defeat? Too late to swim away.' }],
    post: [{ who: 'LEADER MARINA', text: 'Not bad, guppy. The SURF BADGE is yours.\nNow get outta here before I get emotional.' }],
  });
  trainer(28, 30, {
    id: 't-fisher', name: 'FISHERMAN REED', face: 2.4,
    look: { shirt: 0x5890b0, pants: 0x483828, hat: 'cap', hatColor: 0x284858 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.WTR0), lv: 9 }, { id: pick(TYPE_POOL.WTR0), lv: 10 }],
    pre: [{ who: 'FISHERMAN REED', text: 'Caught these beauties this morning.\nWanna see \'em? DOESN\'T MATTER. BATTLE.' }],
    post: [{ who: 'FISHERMAN REED', text: 'Back to the pond. The fish mock me now.' }],
  });

  // ============================================================
  //  ROUTE 3 — mountain pass  z -15..8
  // ============================================================
  for (let i = 0; i < 30; i++) {
    const x = R(-30, 30), z = R(-14, 6);
    if (Math.abs(x) < 5) continue;
    if (rndF() < 0.5) rock(x, z, R(0.8, 2.2)); else tree(x, z);
  }
  grassZone(-9, 0, 4.5, 'mountain', 13, 19);
  grassZone(10, -6, 4.5, 'mountain', 14, 20);
  grassZone(-12, -10, 4, 'mountain', 14, 21);
  sign(3, 6, 'ROUTE 3\nRockslides. Monsters. TEAM BLIGHT loitering.\nEnjoy your hike!');
  rock(-4, -2, 1.4); rock(5, -8, 1.2); rock(-6, -12, 1.6);
  item(14, -2, 'potion'); item(-16, -6, 'potion');

  trainer(-7, -4, {
    id: 't-blight1', name: 'BLIGHT GRUNT GREG', face: 0, grunt: true,
    look: { shirt: 0x282828, pants: 0x481818, hat: 'hood', hatColor: 0x282828 },
    sight: 5,
    team: [{ id: pick(TYPE_POOL.GHO0), lv: 17 }, { id: pick(TYPE_POOL.GND0), lv: 18 }],
    pre: [{ who: 'BLIGHT GRUNT', text: 'TEAM BLIGHT territory, punk!\nWe\'re catching the old gods and selling them for, like,\nSO much crypto.' }],
    post: [{ who: 'BLIGHT GRUNT', text: 'Boss is NOT gonna reimburse me for this ass-kicking.' }],
  });
  trainer(8, -11, {
    id: 't-blight2', name: 'BLIGHT GRUNT DEB', face: 0, grunt: true,
    look: { shirt: 0x282828, pants: 0x481818, hat: 'hood', hatColor: 0x282828 },
    sight: 5,
    team: [{ id: pick(TYPE_POOL.ELE0), lv: 18 }, { id: pick(TYPE_POOL.GHO0), lv: 19 }],
    pre: [{ who: 'BLIGHT GRUNT', text: 'Another kid? Jesus, it\'s field-trip season.\nFork over your mons or eat dirt.' }],
    post: [{ who: 'BLIGHT GRUNT', text: 'I ate the dirt. Happy?' }],
  });
  trainer(-14, 2, {
    id: 't-clay', name: 'HIKER CLAY', face: 0.8,
    look: { shirt: 0x887048, pants: 0x584838, hat: 'cap', hatColor: 0x685030 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.GND0), lv: 17 }, { id: pick(TYPE_POOL.ROC0), lv: 18 }, { id: pick(TYPE_POOL.GND0), lv: 19 }],
    pre: [{ who: 'HIKER CLAY', text: 'Mountain air! Loose rocks! Random violence!\nBest. Hobby. Ever.' }],
    post: [{ who: 'HIKER CLAY', text: 'Worth it.' }],
  });

  // Rival ambush #2 — route 3, after badge 1
  trig('rival2', 0, -6, 3.5, g => g.badges >= 1 && !g.flags.rival2,
    api => api.rival(19, [
      { who: 'BLAYZE', text: `Well well, ${api.gs.name}. One badge and you think you're hot stuff?` },
      { text: 'TEAM BLIGHT, the old gods, whatever — they\'re all in MY way.\nAnd so are you. GET \'EM!' },
    ], [
      { who: 'BLAYZE', text: 'Ugh, crap. You got lucky. Again.\nChampion\'s still gonna be ME. Count on it.' },
    ],
    'rival2'));

  // Rival ambush #3 — volta city gate, after badge 2
  trig('rival3', 0, -13.7, 3.5, g => g.badges >= 2 && !g.flags.rival3,
    api => api.rival(26, [
      { who: 'BLAYZE', text: 'You AGAIN? I\'m literally two days from the title\nand you keep showing up like a bad rash.' },
      { text: 'This ends NOW. My mons are fully evolved — yours are still babies.' },
    ], [
      { who: 'BLAYZE', text: '...How. HOW. I had this!\nFine. See you at the stadium. I\'ll bring the hell.' },
    ],
    'rival3'));

  // ============================================================
  //  VOLTA CITY (north-center) x -18..18, z -30..-15 — ELE gym
  // ============================================================
  fence(-20, -32, -3, -32); fence(3, -32, 20, -32); fence(-20, -14, -20, -32); fence(20, -14, 20, -32); fence(-20, -14, -4, -14); fence(4, -14, 20, -14);
  house(-12, -20, 5, 4, 0xf0e8b8, 0xe8b838);
  house(12, -20, 5, 4, 0xe8d8a8, 0xe8b838);
  // warehouse (blight hideout)
  {
    const wh = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 6), lam(0x484848));
    b.position.y = 2;
    const r = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.6, 6.4), lam(0x303030));
    r.position.y = 4.1;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.15), lam(0x181818));
    door.position.set(0, 1.2, 3.05);
    wh.add(b, r, door); wh.position.set(-11, 0, -27); scene.add(wh);
    S(-11, -27, 5);
  }
  {
    const gm = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(9, 4.5, 7), lam(0xe8c840));
    b.position.y = 2.25;
    const r = new THREE.Mesh(new THREE.ConeGeometry(6.5, 2.5, 4), lam(0xb89820));
    r.position.y = 5.7; r.rotation.y = Math.PI / 4;
    const bolt = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2, 4), lam(0xf8e838));
    bolt.position.set(0, 7.4, 0); bolt.rotation.z = Math.PI;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 0.15), lam(0x282818));
    door.position.set(0, 1.2, 3.55);
    gm.add(b, r, bolt, door); gm.position.set(10, 0, -27); scene.add(gm);
    S(10, -27, 5.6);
  }
  sign(14, -22.5, 'VOLTA GYM\nLeader: VOLTA\nCurrently: ??? (blight jerks)');
  sign(-6, -19, 'VOLTA CITY\nPowered by mons on hamster wheels. Ethically.');
  npc(-5, -24, {
    name: 'NURSE KETTLE', look: { shirt: 0xf0a0b0, pants: 0xf0f0f0, hat: 'nurse' }, heal: true,
    lines: [{ who: 'NURSE KETTLE', text: 'Sit. Drink this. Don\'t ask what it is.\n(Party healed!)' }],
  });
  npc(3, -21, {
    name: 'CONSPIRACY CARL', look: { shirt: 0x688858, pants: 0x584838, hat: 'hair', hair: 0x483828 }, wander: 4,
    lines: [{ who: 'CONSPIRACY CARL', text: 'NULLBIT is REAL, man. It\'s IN THE CARTRIDGE.\nThe government put it there! Wake up!' },
      { text: 'Also there\'s a grove behind the lab in Mosstown.\nWeird stuff lives there. Weird like... WRONG. Go look. Or don\'t.' }],
  });
  npc(16, -17, {
    name: 'FOREMAN LUZ', look: { shirt: 0xe8a038, pants: 0x384858, hat: 'cap', hatColor: 0xf0d040 },
    lines: g => g.flags.malachiBeaten
      ? [{ who: 'FOREMAN LUZ', text: 'You kicked those BLIGHT clowns out?\nKid, you\'re alright. Volta\'s gym is open again!' }]
      : [{ who: 'FOREMAN LUZ', text: 'TEAM BLIGHT locked Volta out of his own damn gym.\nTheir boss MALACHI is holed up in the warehouse west side.\nSomebody should go break his face. Just saying.' }],
  });
  // gym blocked until malachi beaten: gate trigger at gym door
  trig('gym3-block', 10, -22.4, 3, g => !g.flags.malachiBeaten && !g.beaten.includes('gym-volta'),
    api => api.say([{ who: 'BLIGHT GOON', text: 'Gym\'s closed, kid. Permanent-like.\nBoss\'s orders. Now buzz off before I call him.' },
      { text: '(Someone should deal with the warehouse west of here.)' }],
      () => api.pushback(10, -18.8)));
  trainer(-11, -23.5, {
    id: 'boss-malachi', name: 'EXEC MALACHI', face: Math.PI * 0.15, boss: true,
    look: { shirt: 0x481818, pants: 0x181818, hat: 'hood', hatColor: 0x481818 },
    sight: 5,
    cond: g => !g.flags.malachiBeaten,
    team: [{ id: pick(TYPE_POOL.GHO1), lv: 23 }, { id: pick(TYPE_POOL.ELE1), lv: 24 }, { id: pick(TYPE_POOL.GHO1), lv: 25 }],
    pre: [{ who: 'EXEC MALACHI', text: 'So you\'re the little shit stomping my grunts.\nI am MALACHI. I monetize divinity. And you are a rounding error.' },
      { text: 'The old gods WILL be assets on my balance sheet.\nStarting with your mons. Take him.' }],
    post: [{ who: 'EXEC MALACHI', text: '...Shit. SHIT. Fine! Keep the stinking gym.\nBlight\'s already got what it needs from the mountain. Idiots, MOVE OUT.' }],
    flag: 'malachiBeaten',
  });
  trainer(10, -23.5, {
    id: 'gym-volta', name: 'LEADER VOLTA', face: Math.PI * 0.85, gym: true, badge: 'SHOCK',
    look: { shirt: 0xf0d040, pants: 0x283838, hat: 'hair', hair: 0xf0e030 },
    sight: 4,
    cond: g => g.flags.malachiBeaten,
    lockedLines: [{ who: 'LEADER VOLTA', text: 'Blight punks locked me outta my own gym, kid.\nWarehouse. West side. Go crack some skulls.' }],
    team: [{ id: pick(TYPE_POOL.ELE1), lv: 25 }, { id: pick(TYPE_POOL.ELE0), lv: 26 }, { id: pick(TYPE_POOL.ELE1), lv: 28 }],
    pre: [{ who: 'LEADER VOLTA', text: 'You freed my gym! Respect.\nBut gratitude ain\'t a free badge. EAT LIGHTNING, HERO.' }],
    post: [{ who: 'LEADER VOLTA', text: 'SHOCK BADGE, earned fair. Now go win the whole damn thing.\nThe stadium\'s waiting up north.' }],
  });
  item(17, -30, 'potion');

  // ============================================================
  //  GRIM GRAVEYARD (west)  x -65..-30, z -50..-20
  // ============================================================
  for (let i = 0; i < 26; i++) grave(R(-62, -32), R(-48, -22));
  for (let i = 0; i < 12; i++) tree(R(-64, -30), R(-48, -20), true);
  grassZone(-44, -34, 5, 'grave', 18, 25, true);
  grassZone(-54, -40, 4.5, 'grave', 19, 26, true);
  grassZone(-50, -27, 4, 'grave', 18, 24, true);
  sign(-36, -26, 'GRIM GRAVEYARD\nHere lie trainers who ran from battle.\nAnd everyone else, eventually.');
  item(-61, -46, 'token');
  npc(-48, -22, {
    name: 'MOURNER VELMA', look: { shirt: 0x383848, pants: 0x282828, hat: 'hair', hair: 0x585858 },
    lines: [{ who: 'MOURNER VELMA', text: 'My husband loved ghost mons. Now one lives in his grave.\nHonestly? He\'d think that\'s the coolest shit ever.' },
      { text: 'Sometimes a huge moth lands on the stones at night.\nSELAMOTH, the old ones called it. Eats moonlight.' }],
  });
  trainer(-40, -30, {
    id: 't-medium', name: 'MEDIUM AGATHA', face: 0.9,
    look: { shirt: 0x483858, pants: 0x282838, hat: 'hood', hatColor: 0x382848 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.GHO0), lv: 21 }, { id: pick(TYPE_POOL.GHO1), lv: 23 }],
    pre: [{ who: 'MEDIUM AGATHA', text: 'The spirits whisper that you will lose.\nThe spirits are wrong a lot, but still. Boo.' }],
    post: [{ who: 'MEDIUM AGATHA', text: 'The spirits say "told you so." Rude of them.' }],
  });

  // ============================================================
  //  HOWLING CAVERN (east)  x 30..65, z -50..-20
  // ============================================================
  // rock ring enclosing a dark cavern area
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const cx = 47 + Math.cos(a) * 19, cz = -35 + Math.sin(a) * 15;
    if (cx < 40 && Math.abs(cz + 32) < 4) continue; // entrance gap west
    rock(cx, cz, R(1.2, 2.4), 0x585868);
  }
  grassZone(50, -36, 5, 'cave', 22, 30, true);
  grassZone(56, -30, 4, 'cave', 23, 31, true);
  grassZone(44, -42, 4, 'cave', 24, 32, true);
  torch(41, -33); torch(53, -40); torch(58, -33);
  sign(37, -31, 'HOWLING CAVERN\nSomething HUGE sleeps in the back.\nIt is legally distinct from a dragon.');
  trainer(46, -28, {
    id: 't-explorer', name: 'EXPLORER DOT', face: -0.9,
    look: { shirt: 0x986848, pants: 0x384838, hat: 'cap', hatColor: 0x784828 },
    sight: 4,
    team: [{ id: pick(TYPE_POOL.ROC1), lv: 24 }, { id: pick(TYPE_POOL.PSY0), lv: 25 }],
    pre: [{ who: 'EXPLORER DOT', text: 'Nobody passes into the deep cave without a fight!\nIt\'s tradition. I made it up. FIGHT.' }],
    post: [{ who: 'EXPLORER DOT', text: 'Tradition upheld. Go on, the deep one is... deep.' }],
  });
  item(60, -38, 'potion'); item(57, -44, 'token');

  // ============================================================
  //  VICTORY ROAD + STADIUM  z -62..-78
  // ============================================================
  fence(-16, -50, -2, -50); fence(2, -50, 16, -50); fence(-16, -78, -16, -50); fence(16, -78, 16, -50); fence(-16, -78, 16, -78);
  grassZone(-9, -56, 4, 'victory', 30, 38);
  grassZone(9, -58, 4, 'victory', 30, 38);
  for (let i = 0; i < 16; i++) rock(R(-14, -5) + (i % 2 ? 24 : 0), R(-64, -52), R(0.8, 1.8));
  torch(-3, -52); torch(3, -52); torch(-3, -70); torch(3, -70);
  sign(3, -49, 'VICTORY ROAD\nOnly the 3-badge crowd past this point.\nThe gate guard is mean and unpaid.');
  // badge gate guard
  trig('gate-stadium', 0, -50.5, 3, g => g.badges < 3 && !g.flags.gatePassed,
    api => api.say([{ who: 'GATE GUARD', text: `Halt. BADGES. I need three of 'em.\nYou got ${api.gs.badges}.\nCome back when you're less pathetic.` }],
      () => api.pushback(0, -46)));

  // stadium — big colosseum
  {
    const st = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 5, 10), lamT(stoneTex));
    base.position.y = 2.5;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.4, 0.8, 10), lam(0xc8b088));
    top.position.y = 5.4;
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3, 0.2), lam(0x282828));
    door.position.set(0, 1.5, 9.6);
    st.add(base, top, door); st.position.set(0, 0, -70); scene.add(st);
    S(0, -70, 9.8);
  }
  sign(5, -64, 'GRAND STADIUM\nThe ELITE FOUR. The CHAMPION.\nYour childhood dream\'s final boss.');
  npc(-6, -64, {
    name: 'NURSE REMY', look: { shirt: 0xf0a0b0, pants: 0xf0f0f0, hat: 'nurse' }, heal: true,
    lines: [{ who: 'NURSE REMY', text: 'Last stop before glory. Breathe.\n(Party healed!)' }],
  });

  // ============================================================
  //  SECRET GLITCH GROVE — behind the lab (opens post-champ)
  // ============================================================
  // fenced pocket at x 24..34, z 56..66 with a gap hidden by trees
  tree(24, 58, true); tree(27, 55, true); tree(31, 55, true); tree(34, 58, true);
  tree(24, 64, true); tree(34, 64, true); tree(28, 67, true); tree(32, 67, true);
  grassZone(29, 61, 3.5, 'glitch', 40, 50, true);
  sign(25, 61.5, 'UNMARKED GROVE\nThe trees here grow wrong. The air hums.\nSomething that should not be... is.');
  // token shrine: three minor secrets combine into one stranger secret
  {
    const shrine = new THREE.Group();
    for (const [x, z] of [[-0.55, 0], [0.55, 0], [0, -0.55], [0, 0.55]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.9, 0.22), lamT(stoneTex));
      p.position.set(x, 0.45, z); shrine.add(p);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lam(0xf0d040, { emissive: 0xf0a028, emissiveIntensity: 0.5 }));
    gem.position.y = 1.25;
    shrine.add(gem);
    shrine.position.set(29, 0, 64.2);
    scene.add(shrine); S(29, 64.2, 0.7);
    W.anim.push({ obj: gem, fn: t => { gem.rotation.y = t * 1.8; gem.position.y = 1.25 + Math.sin(t * 2.6) * 0.08; } });
  }
  const tokenCount = g => g.itemsTaken.filter(k => k.startsWith('token')).length;
  trig('token-hint', 29, 63.2, 2.1, g => tokenCount(g) < 3 && !g.flags.tokenHint,
    api => {
      api.gs.flags.tokenHint = true;
      api.say([{ text: 'A stone shrine hums under the static.\nThree empty sockets. Three missing lights.' },
        { text: 'Something golden is hidden in MOSSTOWN, the deep graves,\nand the back of the howling cave.' }]);
    });
  trig('token-shrine', 29, 63.2, 2.1, g => tokenCount(g) >= 3 && !g.flags.goldenShrine,
    api => {
      api.say([{ text: 'The OLD TOKENS burn in your pocket.\nThe shrine opens like an eye.' },
        { text: 'Static folds into fur. Something impossible and golden\nsteps out of the trees.' }], () => {
        api.battle({
          kind: 'wild', enemyTeam: [{ id: 145, lv: 24, shiny: true }],
          bg: 'glitch', canCatch: true, canRun: true,
          onEnd: res => {
            if (res === 'lose') return api.blackout();
            if (res === 'caught') api.gs.flags.goldenShrine = true;
          },
        });
      });
    });

  // ============================================================
  //  LEGENDARY LAIRS (spawn post-game)
  // ============================================================
  W.legendSpots = [
    { speciesId: 148, x: 38, z: 51.8, r: 2.5, name: 'ABYSSCALE' },   // pond edge
    { speciesId: 146, x: 52, z: -46, r: 3, name: 'TERRAVERN' },      // deep cave
    { speciesId: 147, x: -56, z: -44, r: 3, name: 'SELAMOTH' },      // graveyard
    { speciesId: 149, x: 29, z: 61, r: 2.5, name: 'NULLBIT' },       // glitch grove
  ];

  // ============================================================
  //  ambient decor
  // ============================================================
  for (let i = 0; i < 7; i++) {
    const cl = new THREE.Group();
    for (let j = 0; j < 3; j++)
      cl.add(new THREE.Mesh(new THREE.BoxGeometry(R(2, 4), 0.7, R(1.5, 2.5)), lam(0xffffff)));
    cl.children.forEach((m, j) => m.position.set(j * 1.6 - 1.6, j % 2 * 0.3, 0));
    cl.position.set(R(-70, 70), R(14, 20), R(-70, 70));
    scene.add(cl);
    W.anim.push({ obj: cl, fn: (t, dt) => { cl.position.x += dt * 0.4; if (cl.position.x > 90) cl.position.x = -90; } });
  }
  // mountain ring around the map edge
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const d = 88 + Math.sin(a * 3.7) * 4;
    const m = new THREE.Mesh(new THREE.ConeGeometry(R(6, 10), R(14, 24), 5), lam(0x6878a0));
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    scene.add(m);
  }
  for (let i = 0; i < 60; i++) flower(R(-80, 80), R(-80, 80));
  // scattered trees away from paths
  const rndT = mulberry(7);
  for (let i = 0; i < 46; i++) {
    const x = -80 + rndT() * 160, z = -80 + rndT() * 160;
    if (Math.abs(x) < 8 && z > -52 && z < 78) continue;                 // main north road
    if (z > 8 && z < 36 && x > -68 && x < 68) continue;                 // east-west belt
    if (x > -22 && x < 22 && z > 50) continue;                          // hometown
    if (x > -68 && x < -22 && z > 6 && z < 38) continue;                // rustport
    if (x > 22 && x < 68 && z > 6 && z < 38) continue;                  // brinehollow
    if (x > 20 && z > 38 && z < 64) continue;                           // forest (has own)
    if (x > -66 && x < -28 && z > -52 && z < -18) continue;             // graveyard
    if (x > 28 && z > -52 && z < -18) continue;                         // cavern
    if (x > -20 && x < 20 && z > -34 && z < -12) continue;              // volta
    if (x > -18 && x < 18 && z > -80 && z < -48) continue;              // victory road
    tree(x, z);
  }

  // ambient wanderers in friendly zones
  wanderMon(-8, 45, pick(TYPE_POOL.NRM0), 4);
  wanderMon(12, 42, pick(TYPE_POOL.FLY0), 4);
  wanderMon(34, 50, pick(TYPE_POOL.BUG0), 7);
  wanderMon(-40, 30, pick(TYPE_POOL.ROC0), 9);
  wanderMon(46, 30, pick(TYPE_POOL.WTR0), 9);

  return W;
}
