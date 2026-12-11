// battle.js — the battle engine
import * as THREE from 'three';
import { lam, lamT, buildMon } from './models.js';
import { SPECIES, movesFor, typeMult, statAt, monBattleStats, furyProfile, monName, xpFor, makeMon } from './species.js';
import { ui, Menu, setHp, setXp, flash, partyScreen } from './ui.js';
import { sfx, playSong } from './audio.js';

const R = (a, b) => a + Math.random() * (b - a);

const BG = {
  field:   { sky: 0x8ec8f0, ground: 0x58a83c, fog: 30 },
  cave:    { sky: 0x181828, ground: 0x484858, fog: 22 },
  grave:   { sky: 0x282038, ground: 0x384038, fog: 20 },
  stadium: { sky: 0xf0d8a0, ground: 0xc8b088, fog: 34 },
  glitch:  { sky: 0x100010, ground: 0x380838, fog: 18 },
};

function animParts(ud, t) {
  ud.wings && ud.wings.forEach(w => {
    const s = w.userData.side;
    if (s) w.rotation.z = s * (0.7 + Math.sin(t * 8) * 0.3);
  });
  ud.tails && ud.tails.forEach((tl, i) => { tl.rotation.y = Math.sin(t * 3 + i * 0.8) * 0.16; });
  ud.head && (ud.head.rotation.x = Math.sin(t * 2) * 0.05);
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

    const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 20), lam(bg.ground));
    ground.rotation.x = -Math.PI / 2; s.add(ground);
    // stage discs
    for (const [x, z, c] of [[-2.3, 0.9, 0x488838], [2.3, -0.9, 0x488838]]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(1.3, 12), lam(c === 0x488838 ? (opts.bg === 'stadium' ? 0xb09878 : 0x48a038) : c));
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
    ui.battle.style.display = 'none';
  }

  // ---------- models ----------
  clearSlot(obj) { while (obj.children.length) obj.remove(obj.children[0]); }
  sendOutPlayer(m) {
    this.clearSlot(this.pObj);
    const sp = SPECIES[m.id];
    const mesh = buildMon(sp, m.shiny);
    const target = mesh.scale.x * 1.15;
    mesh.scale.setScalar(0.01);
    this.pObj.add(mesh); this.pMesh = mesh;
    if (m.fury) attachFuryAura(mesh);
    else this.checkFury(m, mesh, true);
    ui.pName.textContent = this.displayName(m); ui.pLv.textContent = 'Lv' + m.lv;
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
    if (e.fury) attachFuryAura(mesh);
    else this.checkFury(e, mesh, false);
    ui.eName.textContent = this.displayName(e); ui.eLv.textContent = 'Lv' + e.lv;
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
    const items = moves.map(mv => ({ label: `${mv.name} (${mv.type})`, value: mv }));
    items.push({ label: 'BACK', value: 'back' });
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
    // hp-proportional damage: neutral STAB hit ~20% maxHp, stats tilt it
    const edge = a.atk / (a.atk + d.def);
    const raw = (mv.pow / 7) * 0.28 * defender.maxHp * edge * mult * stab * R(0.85, 1.15);
    return { dmg: Math.max(mult === 0 ? 0 : 1, Math.round(raw)), mult };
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
        const furyMsg = this.checkFury(defender, defMesh, isP);
        this.shakeAnim(defObj, () => {
          const lines = [];
          if (mult > 1) lines.push("It's super effective!");
          else if (mult < 1) lines.push("It's not very effective...");
          if (furyMsg) lines.push(furyMsg);
          if (lines.length) this.say(lines.join('\n'), cb, furyMsg ? 1400 : 900);
          else cb();
        });
      });
    }, 800);
  }

  enemyAttack(cb) {
    const P = this.activeMon(), E = this.enemy();
    const mv = movesFor(this.enemySp());
    const move = Math.random() < 0.6 ? mv[1] : mv[0];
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
    P.hp = Math.min(P.maxHp, P.hp + 45);
    setHp(ui.pHp, P.hp, P.maxHp);
    this.say(`Used a POTION!\n${monName(P)} recovered 45 HP!`, () => this.enemyTurn(), 1100);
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
