// battle.js — the battle engine
import * as THREE from 'three';
import { lam, lamT, buildMon } from './models.js';
import { SPECIES, movesFor, typeMult, statAt, monBattleStats, furyProfile, monName, xpFor, makeMon, TYPE_COLORS } from './species.js';
import { ui, Menu, setHp, setXp, flash, partyScreen, setTypeChip, floatText } from './ui.js';
import { sfx, playSong } from './audio.js';
import { makeTex } from './world.js';

const R = (a, b) => a + Math.random() * (b - a);

const BG = {
  field:   { sky: 0x8ec8f0, ground: 0x58a83c, platform: 0x48a038, fog: 30 },
  cave:    { sky: 0x181828, ground: 0x484858, platform: 0x585870, fog: 22 },
  grave:   { sky: 0x282038, ground: 0x384038, platform: 0x485044, fog: 20 },
  stadium: { sky: 0xf0d8a0, ground: 0xc8b088, platform: 0xb09878, fog: 34 },
  glitch:  { sky: 0x100010, ground: 0x380838, platform: 0x501050, fog: 18 },
};

function groundTex(base, flecks, repeat = 7) {
  return makeTex(64, (g, sz) => {
    g.fillStyle = base; g.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 300; i++) {
      g.fillStyle = flecks[i % flecks.length];
      g.fillRect(Math.random() * sz | 0, Math.random() * sz | 0, 2, 2);
    }
  }, repeat);
}
const BG_TEX = {
  field: groundTex('#58a83c', ['#4c9834', '#62b848', '#6cc050', '#3c8828'], 9),
  cave: groundTex('#484858', ['#383848', '#585868', '#303040'], 7),
  grave: groundTex('#384038', ['#283028', '#485048', '#304038'], 7),
  stadium: groundTex('#c8b088', ['#b09878', '#d8c098', '#a88868'], 8),
  glitch: groundTex('#380838', ['#501050', '#281028', '#682068', '#18c858'], 7),
};


function disposeObjectMesh(mesh) {
  mesh.geometry.dispose();
  mesh.material.dispose();
}

function envMesh(scene, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  scene.add(m);
  return m;
}
function envCloud(scene, x, y, z, scale = 1, color = 0xffffff) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.6 + (i % 2) * 0.8, 0.55, 0.9), new THREE.MeshBasicMaterial({ color }));
    b.position.set(i * 0.9 - 1.3, (i % 2) * 0.18, (i % 3) * 0.18);
    g.add(b);
  }
  g.position.set(x, y, z); g.scale.setScalar(scale);
  scene.add(g);
  return g;
}
function envTree(scene, x, z, scale = 1, dark = false) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.8, 5), lam(0x684828));
  trunk.position.y = 0.4;
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.7, 6), lam(dark ? 0x183820 : 0x2c8028));
  top.position.y = 1.45;
  g.add(trunk, top);
  g.position.set(x, 0, z); g.scale.setScalar(scale);
  scene.add(g);
  return g;
}
function envRock(scene, x, z, scale = 1, color = 0x808088) {
  return envMesh(scene, new THREE.IcosahedronGeometry(0.55 * scale, 0), lam(color), x, 0.32 * scale, z, R(0, 2), R(0, 2), 0);
}
function buildBattleEnv(scene, key) {
  const anim = [];
  if (key === 'field') {
    for (const [x, z, h, c] of [[-8, -11, 3.2, 0x487858], [0, -13, 4.0, 0x3c684c], [8, -11, 3.0, 0x487858]]) {
      envMesh(scene, new THREE.ConeGeometry(4.2, h, 5), lam(c), x, h / 2 - 0.05, z);
    }
    for (const [x, z, sc] of [[-6.5, -4.6, 0.9], [6.4, -5.3, 1.05], [-8.2, -2.2, 0.8], [8.4, -2.5, 0.85]]) envTree(scene, x, z, sc);
    for (let i = 0; i < 18; i++) {
      const flower = envMesh(scene, new THREE.SphereGeometry(0.06, 4, 3), lam([0xf85050, 0xf8d838, 0xf0f0f0][i % 3]), R(-7, 7), 0.12, R(-5.5, 1.5));
      flower.scale.y = 0.7;
    }
    for (const [x, y, z, sc] of [[-4.8, 4.0, -10, 0.9], [5.8, 4.4, -11, 0.75], [0, 4.7, -13, 1.0]]) {
      const cl = envCloud(scene, x, y, z, sc);
      const base = x;
      anim.push(t => { cl.position.x = base + Math.sin(t * 0.18 + z) * 0.45; });
    }
  } else if (key === 'cave') {
    for (let i = 0; i < 14; i++) {
      const x = -8 + i * 1.25, z = -7.5 - (i % 3) * 1.2;
      envMesh(scene, new THREE.ConeGeometry(0.45 + (i % 3) * 0.16, 1.8 + (i % 4) * 0.6, 5), lam(0x343444), x, 0.9, z);
    }
    for (let i = 0; i < 8; i++) {
      const st = envMesh(scene, new THREE.ConeGeometry(0.35 + (i % 2) * 0.16, 1.5 + (i % 3) * 0.45, 5), lam(0x282838), -7 + i * 2, 4.2, -5.8 - (i % 2), Math.PI, 0, 0);
      st.rotation.z = Math.PI;
    }
    for (const [x, z, c] of [[-4.5, -3.6, 0x68d8f0], [4.8, -4.1, 0xb878f0], [0.5, -6.4, 0x68f0c8]]) {
      const cr = envMesh(scene, new THREE.OctahedronGeometry(0.45, 0), lam(c, { emissive: c, emissiveIntensity: 0.25 }), x, 0.55, z, 0, 0.3, 0.2);
      cr.scale.y = 1.8;
      anim.push(t => { cr.rotation.y = t * 0.5 + x; });
    }
    for (const [x, z] of [[-6.8, -1.8], [6.8, -2.2]]) {
      envRock(scene, x, z, 1.2, 0x585868);
    }
  } else if (key === 'grave') {
    const moon = envMesh(scene, new THREE.CircleGeometry(1.1, 18), new THREE.MeshBasicMaterial({ color: 0xf0e8c8 }), 5.8, 5.3, -12);
    moon.rotation.y = 0;
    for (let i = 0; i < 12; i++) {
      const x = -7 + (i % 6) * 2.4, z = -4.2 - Math.floor(i / 6) * 2.3 - (i % 2) * 0.35;
      const gr = envMesh(scene, new THREE.BoxGeometry(0.48, 0.78, 0.15), lam(0x808088), x, 0.39, z, 0, R(-0.12, 0.12), 0);
      envMesh(scene, new THREE.SphereGeometry(0.24, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), lam(0x888890), x, 0.78, z);
      gr.rotation.z = R(-0.06, 0.06);
    }
    for (const [x, z, sc] of [[-7.5, -6.5, 1.2], [7.2, -6.2, 1.1], [-5.6, -2.5, 0.8]]) {
      const trunk = envMesh(scene, new THREE.CylinderGeometry(0.12, 0.22, 1.7, 5), lam(0x282018), x, 0.85, z);
      trunk.rotation.z = 0.15 * sc;
      for (const side of [-1, 1]) envMesh(scene, new THREE.CylinderGeometry(0.04, 0.07, 0.9, 4), lam(0x282018), x + side * 0.28 * sc, 1.55, z, 0, 0, side * 0.75);
    }
    for (let i = 0; i < 5; i++) {
      const w = envMesh(scene, new THREE.SphereGeometry(0.16, 6, 4), lam(0xb8d8f0, { transparent: true, opacity: 0.55, emissive: 0x6888c8, emissiveIntensity: 0.4 }), R(-5, 5), R(0.7, 1.8), R(-5.5, -2));
      const hx = w.position.x, hy = w.position.y;
      anim.push(t => { w.position.x = hx + Math.sin(t * 0.9 + i) * 0.35; w.position.y = hy + Math.sin(t * 1.7 + i) * 0.12; });
    }
  } else if (key === 'stadium') {
    for (const side of [-1, 1]) {
      envMesh(scene, new THREE.BoxGeometry(2.0, 2.2, 9.5), lam(0x9a8068), side * 8.0, 1.1, -3.8);
      envMesh(scene, new THREE.BoxGeometry(1.6, 0.35, 9.7), lam(0xd0b080), side * 7.65, 2.35, -3.8);
      for (let i = 0; i < 20; i++) {
        envMesh(scene, new THREE.BoxGeometry(0.16, 0.16, 0.16), lam([0xf0d040, 0x3858c8, 0xe05050, 0xf0f0f0][i % 4]), side * 7.3, 2.62 + (i % 2) * 0.18, -7.4 + i * 0.38);
      }
    }
    envMesh(scene, new THREE.BoxGeometry(13.5, 2.6, 1.2), lam(0x9a8068), 0, 1.3, -9.2);
    for (let i = 0; i < 28; i++) {
      envMesh(scene, new THREE.BoxGeometry(0.18, 0.18, 0.18), lam([0xf0d040, 0x3858c8, 0xe05050, 0xf0f0f0, 0x68c868][i % 5]), -6.2 + i * 0.46, 2.78 + (i % 2) * 0.16, -8.55);
    }
    const scoreTex = makeTex(128, (g, sz) => {
      g.fillStyle = '#101828'; g.fillRect(0, 0, sz, sz);
      g.fillStyle = '#f0d040'; g.fillRect(6, 6, sz - 12, sz - 12);
      g.fillStyle = '#182848'; g.fillRect(12, 12, sz - 24, sz - 24);
      g.fillStyle = '#f4f0dc'; g.font = 'bold 24px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('MON64', sz / 2, sz / 2 - 6);
      g.fillStyle = '#68c8f0'; g.font = 'bold 13px monospace'; g.fillText('CHAMPION CUP', sz / 2, sz / 2 + 22);
    });
    envMesh(scene, new THREE.PlaneGeometry(3.6, 1.9), new THREE.MeshBasicMaterial({ map: scoreTex }), 0, 3.55, -8.53);
    for (const x of [-6.7, 6.7]) {
      envMesh(scene, new THREE.CylinderGeometry(0.09, 0.12, 2.2, 5), lam(0x585858), x, 3.2, -8.3);
      envMesh(scene, new THREE.BoxGeometry(0.85, 0.38, 0.18), lam(0xf0f0c8, { emissive: 0xf0e8a0, emissiveIntensity: 0.45 }), x, 4.35, -8.3);
    }
    for (const x of [-5.5, 5.5]) {
      envMesh(scene, new THREE.CylinderGeometry(0.13, 0.16, 2.3, 6), lam(0x483828), x, 1.15, -6.6);
      const fl = envMesh(scene, new THREE.ConeGeometry(0.3, 0.72, 5), lam(0xf88828, { emissive: 0xf86818, emissiveIntensity: 0.4 }), x, 2.65, -6.6);
      anim.push(t => { fl.scale.y = 1 + Math.sin(t * 9 + x) * 0.18; });
    }
    for (const x of [-3.2, 3.2]) envMesh(scene, new THREE.BoxGeometry(0.75, 1.6, 0.06), lam(x < 0 ? 0xc03838 : 0x3858c8), x, 3.3, -8.55);
  } else if (key === 'glitch') {
    const grid = new THREE.GridHelper(24, 16, 0x30f070, 0x702080);
    grid.position.y = 0.035;
    scene.add(grid);
    for (let i = 0; i < 12; i++) {
      const c = [0x30f070, 0xf038c8, 0x38c8f0, 0xf0e838][i % 4];
      const cube = envMesh(scene, new THREE.BoxGeometry(0.38, 0.38, 0.38), lam(c, { emissive: c, emissiveIntensity: 0.35 }), R(-7, 7), R(1.2, 4.8), R(-8, -2));
      const hy = cube.position.y;
      anim.push(t => { cube.rotation.x = t * (0.5 + i * 0.04); cube.rotation.y = t * 0.7; cube.position.y = hy + Math.sin(t * 1.4 + i) * 0.18; });
    }
    for (let i = 0; i < 7; i++) {
      envMesh(scene, new THREE.BoxGeometry(R(0.6, 1.7), R(0.2, 1.3), 0.05), lam(i % 2 ? 0x080808 : 0xf038c8), R(-8, 8), R(2, 5), R(-11, -7));
    }
  }
  return anim;
}

function animParts(ud, t) {
  ud.wings && ud.wings.forEach(w => {
    const s = w.userData.side;
    if (s) w.rotation.z = s * (0.7 + Math.sin(t * 8) * 0.3);
  });
  ud.tails && ud.tails.forEach((tl, i) => { tl.rotation.y = Math.sin(t * 3 + i * 0.8) * 0.16; });
  ud.head && (ud.head.rotation.x = Math.sin(t * 2) * 0.05);
  if (ud.shinySparkles) {
    ud.shinySparkles.rotation.y = t * 1.7;
    ud.shinySparkles.children.forEach((st, i) => { st.position.y = 0.45 + (i % 3) * 0.28 + Math.sin(t * 3.5 + i) * 0.07; st.rotation.y = t * 3; });
  }
  if (ud.furyAura) {
    ud.furyAura.rotation.y = t * 2.4;
    const pulse = 1 + Math.sin(t * 7) * 0.08;
    ud.furyAura.scale.set(pulse, pulse, pulse);
  }
}

function makeFuryAura() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.035, 5, 16),
    new THREE.MeshBasicMaterial({ color: 0xff4218, transparent: true, opacity: 0.72, depthWrite: false })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.07;
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 14),
    new THREE.MeshBasicMaterial({ color: 0xff6818, transparent: true, opacity: 0.18, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.045;
  g.add(ring, glow);
  return g;
}



function disposeBattleAttachments(mesh) {
  for (const key of ['shinySparkles', 'furyAura']) {
    const g = mesh.userData[key];
    if (!g) continue;
    g.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    mesh.remove(g);
    delete mesh.userData[key];
  }
}

function attachShinySparkles(mesh) {
  if (mesh.userData.shinySparkles) return;
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xf8d848 : 0xfff0a0 }));
    const a = i / 5 * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.72, 0.45 + (i % 3) * 0.28, Math.sin(a) * 0.72);
    g.add(st);
  }
  mesh.add(g);
  mesh.userData.shinySparkles = g;
}

function attachFuryAura(mesh) {
  if (mesh.userData.furyAura) return;
  const aura = makeFuryAura();
  mesh.add(aura);
  mesh.userData.furyAura = aura;
}

export class Battle {
  // opts: {kind, enemyTeam:[{id,lv,shiny}], enemyName, enemyCls, party, potions,
  //        bg, canCatch, onEnd(result, caughtMon), healAfter}
  constructor(opts) {
    this.o = opts;
    this.party = opts.party;
    this.potions = opts.potions;
    this.onEnd = opts.onEnd;
    this.phase = 'intro';
    this.anims = [];
    this.timers = [];
    this.particles = [];
    this.menu = null;
    this.eIdx = 0;
    this.caughtMon = null;
    this.participants = new Set();
    // normalize enemy mons
    this.o.enemyTeam.forEach(e => {
      if (e.maxHp === undefined) e.maxHp = statAt(SPECIES[e.id].base.hp, e.lv);
      if (e.hp === undefined) e.hp = e.maxHp;
      if (e.xp === undefined) e.xp = 0;
    });
    [...this.party, ...this.o.enemyTeam].forEach(m => { m.fury = false; m.furyUsed = false; });

    // scene
    const bg = BG[opts.bg || 'field'];
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(bg.sky);
    s.fog = new THREE.Fog(bg.sky, 12, bg.fog);
    s.add(new THREE.HemisphereLight(0xcfe8ff, 0x4a5038, 1.1));
    const sun = new THREE.DirectionalLight(0xfff2d0, 1.3);
    sun.position.set(6, 12, 8); s.add(sun);

    const bgKey = opts.bg || 'field';
    const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 20), lamT(BG_TEX[bgKey] || BG_TEX.field));
    ground.rotation.x = -Math.PI / 2; s.add(ground);
    this.envAnim = buildBattleEnv(s, bgKey);
    // stage discs
    for (const [x, z] of [[-2.3, 0.9], [2.3, -0.9]]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(1.3, 12), lam(bg.platform || 0x48a038));
      d.rotation.x = -Math.PI / 2; d.position.set(x, 0.02, z); s.add(d);
    }
    this.cam = new THREE.PerspectiveCamera(50, 320 / 240, 0.1, 60);
    this.cam.position.set(0, 2.4, 6.2); this.cam.lookAt(0, 0.8, 0);

    // ball prop
    this.ball = new THREE.Group();
    const bt = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), lam(0xe03030));
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), lam(0xf0f0f0));
    const bd = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.03, 8), lam(0x181818));
    this.ball.add(bt, bb, bd); this.ball.visible = false; s.add(this.ball);

    // player mon
    this.pObj = new THREE.Group(); s.add(this.pObj);
    this.pObj.position.set(-2.3, 0, 0.9); this.pObj.rotation.y = Math.PI / 2.6;
    this.eObj = new THREE.Group(); s.add(this.eObj);
    this.eObj.position.set(2.3, 0, -0.9); this.eObj.rotation.y = -Math.PI / 2.6;

    this.sendOutPlayer(this.activeMon());
    this.sendOutEnemy(false);

    // ui
    ui.battle.style.display = 'block';
    ui.menu.style.display = 'none';
    ui.fxLayer.innerHTML = '';
    ui.hpEnemy.classList.remove('fury');
    ui.hpPlayer.classList.remove('fury');
    playSong({ wild: 'wild', trainer: 'trainer', gym: 'gym', boss: 'gym', e4: 'champion', champion: 'champion', legend: 'legend' }[this.o.kind] || 'wild');

    const enemy = this.enemy();
    const intro = this.o.kind === 'wild' || this.o.kind === 'legend'
      ? `Wild ${monName(enemy)} appeared!`
      : `${this.o.enemyName} wants to battle!\n${this.o.enemyName} sent out ${monName(enemy)}!`;
    if (this.o.kind === 'legend') sfx('legendcry'); else sfx('cry');
    this.say(intro + `\nGo, ${monName(this.activeMon())}!`, () => this.showMenu(), 1500);
  }

  // ---------- helpers ----------
  enemy() { return this.o.enemyTeam[this.eIdx]; }
  enemySp() { return SPECIES[this.enemy().id]; }
  activeMon() { return this.party.find(m => m.hp > 0) || this.party[0]; }
  activeIdx() { return this.party.indexOf(this.activeMon()); }
  displayName(m) { return monName(m) + (m.fury ? ' FURY' : ''); }

  checkFury(mon, mesh, isPlayer) {
    if (!mon || mon.hp <= 0 || mon.furyUsed) return null;
    const profile = furyProfile(SPECIES[mon.id]);
    if (mon.hp / mon.maxHp > profile.threshold) return null;
    mon.fury = true;
    mon.furyUsed = true;
    attachFuryAura(mesh);
    (isPlayer ? ui.pName : ui.eName).textContent = this.displayName(mon);
    (isPlayer ? ui.hpPlayer : ui.hpEnemy).classList.add('fury');
    sfx('levelup');
    return `${monName(mon)}'s ENDANGERED FURY awakened!\nATK and SPD rose! DEF fell!`;
  }

  say(text, cb, wait = 1100) {
    ui.msg.textContent = text;
    if (cb) this.timers.push(setTimeout(cb, wait));
  }
  wait(ms, cb) { this.timers.push(setTimeout(cb, ms)); }
  animate(dur, fn, done) { this.anims.push({ t: 0, dur, fn, done }); }
  update(dt, t) {
    if (this.envAnim) for (const fn of this.envAnim) fn(t, dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * p.spin; p.mesh.rotation.y += dt * p.spin * 0.7;
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      p.mesh.scale.multiplyScalar(1 + dt * (p.grow || 0.6));
      if (p.life <= 0) { this.scene.remove(p.mesh); disposeObjectMesh(p.mesh); this.particles.splice(i, 1); }
    }
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt / a.dur;
      if (a.t >= 1) { this.anims.splice(i, 1); a.done && a.done(); }
      else a.fn(a.t);
    }
    // idle bob + part anim
    if (this.pMesh) {
      this.pMesh.position.y = Math.abs(Math.sin(t * 3)) * 0.1;
      animParts(this.pMesh.userData, t);
    }
    if (this.eMesh && this.eMesh.visible) {
      this.eMesh.position.y = Math.abs(Math.sin(t * 3.4)) * 0.1;
      animParts(this.eMesh.userData, t + 2);
    }
  }
  render(r) { r.render(this.scene, this.cam); }
  destroy() {
    this.timers.forEach(clearTimeout);
    for (const p of this.particles) disposeObjectMesh(p.mesh);
    this.particles = [];
    this.clearSlot(this.pObj);
    this.clearSlot(this.eObj);
    ui.battle.style.display = 'none';
  }

  // ---------- models ----------
  clearSlot(obj) {
    for (const child of obj.children) disposeBattleAttachments(child);
    while (obj.children.length) obj.remove(obj.children[0]);
  }
  sendOutPlayer(m) {
    this.clearSlot(this.pObj);
    const sp = SPECIES[m.id];
    const mesh = buildMon(sp, m.shiny);
    const target = mesh.scale.x * 1.15;
    mesh.scale.setScalar(0.01);
    this.pObj.add(mesh); this.pMesh = mesh;
    if (m.shiny) attachShinySparkles(mesh);
    if (m.fury) attachFuryAura(mesh);
    else this.checkFury(m, mesh, true);
    ui.pName.textContent = this.displayName(m); ui.pLv.textContent = 'Lv' + m.lv;
    ui.hpPlayer.classList.toggle('fury', !!m.fury);
    setTypeChip(ui.pType, sp.type);
    setHp(ui.pHp, m.hp, m.maxHp); setXp(m);
    sfx('cry');
    this.animate(0.35, t => mesh.scale.setScalar(Math.max(0.01, target * t)));
  }
  sendOutEnemy(announce = true) {
    this.clearSlot(this.eObj);
    const e = this.enemy(), sp = SPECIES[e.id];
    const mesh = buildMon(sp, e.shiny);
    this.eBase = mesh.scale.x;
    mesh.scale.setScalar(0.01);
    this.eObj.add(mesh); this.eMesh = mesh;
    if (e.shiny) attachShinySparkles(mesh);
    if (e.fury) attachFuryAura(mesh);
    else this.checkFury(e, mesh, false);
    ui.eName.textContent = this.displayName(e); ui.eLv.textContent = 'Lv' + e.lv;
    ui.hpEnemy.classList.toggle('fury', !!e.fury);
    setTypeChip(ui.eType, sp.type);
    setHp(ui.eHp, e.hp, e.maxHp);
    if (e.shiny) sfx('levelup');
    this.animate(0.35, t => mesh.scale.setScalar(Math.max(0.01, this.eBase * t)));
    if (announce) this.say(`${this.o.enemyName} sent out ${monName(e)}!`);
  }

  // ---------- menu ----------
  showMenu() {
    this.phase = 'menu';
    this.say(`What will ${monName(this.activeMon())} do?`);
    const items = [
      { label: 'FIGHT', value: 'fight' },
      { label: 'BALL', value: 'ball', disabled: !this.o.canCatch },
      { label: `ITEM (x${this.potions})`, value: 'item', disabled: this.potions <= 0 },
      { label: 'MON', value: 'switch' },
      { label: 'RUN', value: 'run', disabled: !this.o.canRun },
    ];
    this.menu = new Menu(ui.menu, items, { onSelect: v => this.action(v) });
  }
  moveMenu() {
    const m = this.activeMon(), moves = movesFor(SPECIES[m.id]);
    const items = moves.map(mv => {
      const mult = typeMult(mv.type, this.enemySp().type);
      const hint = mult > 1 ? ' ▲' : mult < 1 ? ' ▽' : '';
      return { label: mv.name + hint, value: mv, type: mv.type };
    });
    items.push({ label: 'BACK', value: 'back' });
    this.say('Choose a move. ▲ super effective · ▽ weak');
    this.menu = new Menu(ui.menu, items, { onSelect: v => v === 'back' ? this.showMenu() : this.fight(v) });
  }

  action(v) {
    this.menu && this.menu.hide(); this.menu = null;
    if (v === 'fight') { this.moveMenu(); return; }
    this.phase = 'anim';
    if (v === 'run') return this.tryRun();
    if (v === 'item') return this.usePotion();
    if (v === 'switch') return this.switchMon();
    if (v === 'ball') return this.tryCatch();
  }

  handleKey(code) {
    if (this.phase === 'menu' && this.menu) { this.menu.handleKey(code); return true; }
    if (this.phase === 'switchwait' && this.switchUi) { this.switchUi.handleKey(code); return true; }
    return false;
  }

  // ---------- actions ----------
  dmg(attacker, defender, mv) {
    const aSp = SPECIES[attacker.id], dSp = SPECIES[defender.id];
    const a = monBattleStats(attacker), d = monBattleStats(defender);
    const mult = typeMult(mv.type, dSp.type);
    const stab = mv.type === aSp.type ? 1.5 : 1;
    // hp-proportional damage: neutral STAB hit is about a quarter of maxHp, stats tilt it
    const edge = a.atk / (a.atk + d.def * 0.78);
    const raw = (mv.pow / 7) * 0.38 * defender.maxHp * edge * mult * stab * R(0.85, 1.15);
    return { dmg: Math.max(mult === 0 ? 0 : 1, Math.round(raw)), mult };
  }

  impactBurst(obj, mult, type) {
    const color = TYPE_COLORS[type] || 0xf0f0f0;
    const count = mult > 1 ? 18 : mult < 1 ? 8 : 12;
    const origin = new THREE.Vector3();
    obj.getWorldPosition(origin);
    origin.y += 0.85;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(mult > 1 ? 0.115 : 0.082), mat);
      m.position.copy(origin);
      const a = R(0, Math.PI * 2), up = R(0.8, 2.2), sp = R(1.2, mult > 1 ? 3.2 : 2.2);
      const vel = new THREE.Vector3(Math.cos(a) * sp * 1.25, up, Math.sin(a) * sp * 1.25);
      this.scene.add(m);
      const life = R(0.35, 0.62);
      this.particles.push({ mesh: m, vel, life, maxLife: life, spin: R(5, 12), grow: 0.6 });
    }
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: mult > 1 ? 0.25 : 0.16, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.32, 18), ringMat);
    ring.position.copy(origin);
    this.scene.add(ring);
    this.particles.push({ mesh: ring, vel: new THREE.Vector3(), life: 0.28, maxLife: 0.28, spin: 0, grow: 2.2 });
  }

  floatAt(text, obj, cls = '') {
    const pos = new THREE.Vector3();
    obj.getWorldPosition(pos);
    pos.y += 0.95;
    pos.project(this.cam);
    floatText(text, pos.x * 0.5 + 0.5, -pos.y * 0.5 + 0.5, cls);
  }
  floatDamage(dmg, obj, mult) {
    this.floatAt('-' + dmg, obj, mult > 1 ? 'super' : mult < 1 ? 'weak' : '');
  }

  attackAnim(from, to, cb) {
    const fx = from.position.x, fz = from.position.z;
    this.animate(0.32, t => {
      const k = Math.sin(t * Math.PI);
      from.position.x = fx + (to.position.x - fx) * 0.5 * k;
      from.position.z = fz + (to.position.z - fz) * 0.5 * k;
    }, () => { from.position.x = fx; from.position.z = fz; cb && cb(); });
  }
  shakeAnim(obj, cb) {
    const ox = obj.position.x;
    this.animate(0.4, t => obj.position.x = ox + Math.sin(t * 40) * 0.12 * (1 - t),
      () => { obj.position.x = ox; cb && cb(); });
  }
  faintAnim(obj, mesh, cb) {
    sfx('faint');
    this.animate(0.5, t => { mesh.position.y = -t * 0.9; mesh.rotation.z = t * 0.4; }, cb);
  }

  doAttack(attacker, defender, atkObj, defObj, defMesh, move, label, cb) {
    this.say(label, () => {
      this.attackAnim(atkObj, defObj, () => {
        const { dmg, mult } = this.dmg(attacker, defender, move);
        if (mult === 0) { sfx('miss'); this.say(`It doesn't affect ${monName(defender)}...`, cb, 1000); return; }
        sfx(mult > 1 ? 'superhit' : 'hit');
        defender.hp = Math.max(0, defender.hp - dmg);
        const isP = defObj === this.pObj;
        setHp(isP ? ui.pHp : ui.eHp, defender.hp, defender.maxHp);
        this.floatDamage(dmg, defObj, mult);
        this.impactBurst(defObj, mult, move.type);
        if (mult > 1) {
          const cx = this.cam.position.x, cy = this.cam.position.y;
          this.animate(0.22, tt => {
            this.cam.position.x = cx + Math.sin(tt * 42) * 0.045 * (1 - tt);
            this.cam.position.y = cy + Math.cos(tt * 37) * 0.03 * (1 - tt);
          }, () => { this.cam.position.x = cx; this.cam.position.y = cy; });
        }
        const furyMsg = this.checkFury(defender, defMesh, isP);
        this.shakeAnim(defObj, () => {
          const lines = [];
          if (mult > 1) lines.push("It's super effective!");
          else if (mult < 1) lines.push("It's not very effective...");
          if (furyMsg) lines.push(furyMsg);
          if (lines.length) this.say(lines.join('\n'), cb, furyMsg ? 1150 : 620);
          else cb();
        });
      });
    }, 520);
  }

  enemyAttack(cb) {
    const P = this.activeMon(), E = this.enemy();
    const mv = movesFor(this.enemySp());
    const move = this.o.enemyMoveIdx !== undefined ? mv[this.o.enemyMoveIdx] : (Math.random() < 0.6 ? mv[1] : mv[0]);
    const who = (this.o.kind === 'wild' || this.o.kind === 'legend') ? 'Wild' : 'Enemy';
    this.doAttack(E, P, this.eObj, this.pObj, this.pMesh, move,
      `${who} ${monName(E)} used ${move.name}!`, () => {
        if (P.hp <= 0) this.playerFainted();
        else cb && cb();
      });
  }

  fight(move) {
    this.phase = 'anim'; this.menu && this.menu.hide(); this.menu = null;
    const P = this.activeMon(), E = this.enemy();
    const pAttack = then => this.doAttack(P, E, this.pObj, this.eObj, this.eMesh, move,
      `${monName(P)} used ${move.name}!`, () => {
        if (E.hp <= 0) this.enemyFainted();
        else if (then) then();
        else this.showMenu();
      });
    if (monBattleStats(P).spd >= monBattleStats(E).spd) pAttack(() => this.enemyTurn());
    else this.enemyAttack(() => pAttack());
  }

  enemyTurn() {
    const E = this.enemy();
    if (E.hp <= 0) { this.showMenu(); return; }
    this.enemyAttack(() => this.showMenu());
  }

  enemyFainted() {
    const E = this.enemy();
    this.faintAnim(this.eObj, this.eMesh, () => {
      // xp
      const P = this.activeMon();
      const gain = Math.max(1, Math.round(this.enemySp().xpYield * E.lv / 7));
      P.xp += gain;
      let txt = `${this.o.kind === 'wild' || this.o.kind === 'legend' ? 'Wild ' : 'Enemy '}${monName(E)} fainted!\n${monName(P)} gained ${gain} XP!`;
      // level ups
      const lvBefore = P.lv;
      while (P.xp >= xpFor(P.lv)) { P.xp -= xpFor(P.lv); P.lv++; P.maxHp = statAt(SPECIES[P.id].base.hp, P.lv); P.hp = Math.min(P.maxHp, P.hp + Math.ceil(P.maxHp * 0.25)); }
      if (P.lv > lvBefore) {
        sfx('levelup');
        txt += `\n${monName(P)} grew to Lv${P.lv}!`;
      }
      setXp(P); setHp(ui.pHp, P.hp, P.maxHp); ui.pLv.textContent = 'Lv' + P.lv;
      this.say(txt, () => {
        if (this.eIdx < this.o.enemyTeam.length - 1) {
          this.eIdx++;
          this.sendOutEnemy();
          this.wait(1200, () => this.showMenu());
        } else this.finish('win');
      }, 1700);
    });
  }

  playerFainted() {
    const P = this.activeMon();
    this.faintAnim(this.pObj, this.pMesh, () => {
      if (this.party.some(m => m.hp > 0)) {
        this.say(`${monName(P)} fainted!`, () => this.forceSwitch(), 1100);
      } else {
        this.say(`${monName(P)} fainted!\nYou have no mons left...`, () => this.finish('lose'), 1600);
      }
    });
  }

  forceSwitch() {
    this.phase = 'switchwait';
    this.say('Choose your next MON!');
    this.switchUi = partyScreen(this.party, m => {
      this.switchUi = null;
      if (!m || m.hp <= 0) { // invalid -> re-pick
        this.say(m ? `${monName(m)} can't fight!` : 'Pick a mon that can fight!');
        this.wait(800, () => this.forceSwitch());
        return;
      }
      this.party.splice(this.party.indexOf(m), 1);
      this.party.unshift(m);
      this.sendOutPlayer(m);
      this.wait(900, () => this.enemyTurn());
    });
  }

  switchMon() {
    this.phase = 'switchwait';
    this.switchUi = partyScreen(this.party, m => {
      this.switchUi = null;
      if (!m || m.hp <= 0 || m === this.activeMon()) { this.showMenu(); return; }
      this.party.splice(this.party.indexOf(m), 1);
      this.party.unshift(m);
      this.say(`Come back!\nGo, ${monName(m)}!`, () => {
        this.sendOutPlayer(m);
        this.wait(900, () => this.enemyTurn());
      }, 1000);
    });
  }

  usePotion() {
    const P = this.activeMon();
    if (P.hp >= P.maxHp) { this.say('It would have no effect.', () => this.showMenu(), 800); return; }
    this.potions--;
    this.o.potionsUsed = (this.o.potionsUsed || 0) + 1;
    sfx('heal');
    const before = P.hp;
    P.hp = Math.min(P.maxHp, P.hp + 45);
    setHp(ui.pHp, P.hp, P.maxHp);
    this.floatAt('+' + (P.hp - before), this.pObj, 'heal');
    this.say(`Used a POTION!\n${monName(P)} recovered ${P.hp - before} HP!`, () => this.enemyTurn(), 850);
  }

  tryRun() {
    const pSpd = monBattleStats(this.activeMon()).spd, eSpd = monBattleStats(this.enemy()).spd;
    if (pSpd >= eSpd || Math.random() < 0.7) {
      sfx('flee');
      this.say('Got away safely!', () => this.finish('flee'), 900);
    } else {
      this.say("Can't escape!", () => this.enemyTurn(), 900);
    }
  }

  tryCatch() {
    const E = this.enemy(), sp = this.enemySp();
    this.say('You threw a MON BALL!', () => {
      sfx('throw');
      this.ball.visible = true;
      const from = this.pObj.position, to = this.eObj.position;
      this.animate(0.65, t => {
        this.ball.position.set(
          from.x + (to.x - from.x) * t,
          1.4 + Math.sin(t * Math.PI) * 1.5,
          from.z + (to.z - from.z) * t);
        this.ball.rotation.x = t * 12;
      }, () => {
        const bs = this.eMesh.scale.x;
        this.animate(0.28, t => this.eMesh.scale.setScalar(Math.max(0.01, bs * (1 - t))), () => {
          this.eMesh.visible = false;
          let w = 0;
          const wob = () => {
            if (++w > 3) return this.catchResult();
            sfx('wobble');
            this.animate(0.45, t => this.ball.rotation.z = Math.sin(t * Math.PI * 2) * 0.5 * (1 - t), wob);
          };
          this.wait(400, wob);
        });
      });
    }, 800);
  }

  catchResult() {
    const E = this.enemy(), sp = this.enemySp();
    const hpFrac = E.hp / E.maxHp;
    let chance = Math.max(0.01, sp.catchRate * (1.55 - hpFrac) + (E.shiny ? -0.05 : 0) + (E.fury ? -0.08 : 0));
    if (Math.random() < chance) {
      this.ball.visible = false;
      sfx('caught');
      this.caughtMon = { id: E.id, lv: E.lv, shiny: E.shiny, hp: Math.max(1, E.hp), maxHp: E.maxHp, xp: 0 };
      this.say(`Gotcha!\n${monName(E)} was caught!`, () => this.finish('caught'), 1500);
    } else {
      this.ball.visible = false;
      this.eMesh.visible = true;
      this.eMesh.scale.setScalar(this.eBase);
      this.say(`Oh no!\n${monName(E)} broke free!`, () => this.enemyTurn(), 1000);
    }
  }

  finish(result) {
    this.phase = 'done';
    this.menu && this.menu.hide();
    const cb = this.onEnd;
    this.wait(600, () => cb(result, this.caughtMon));
  }
}
