// models.js — turns species params into chunky low-poly THREE models
import * as THREE from 'three';
import { shinyColors, archetypeOf } from './species.js';

export const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
export const lamT = (map, extra = {}) => new THREE.MeshLambertMaterial({ map, ...extra });

const EYE = lam(0x141414);
const EYE_W = lam(0xf8f8f8);
const BONE = lam(0xf0e8d0);
const ORANGE = lam(0xf08828);
const YELLOW = lam(0xf8e838);

// per-species deterministic rng so every species looks consistent
function mulberry(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const darken = c => new THREE.Color(c).multiplyScalar(0.55).getHex();
const lighten = c => new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35).getHex();

function eye(style, s = 1, archetype = null) {
  const g = new THREE.Group();
  if (archetype === 'cute') {
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.085 * s, 6, 5), EYE);
    pupil.scale.z = 0.45;
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 4, 3), EYE_W);
    hl.position.set(0.022 * s, 0.028 * s, 0.045 * s);
    g.add(pupil, hl);
    return g;
  }
  if (style === 'angry') {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 5, 4), EYE_W);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 5, 4), EYE);
    p.position.z = 0.07 * s;
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.17 * s, 0.045 * s, 0.04 * s), EYE);
    brow.position.set(0, 0.11 * s, 0.07 * s); brow.rotation.z = -0.4;
    g.add(w, p, brow);
  } else if (style === 'dot') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 5, 4), EYE));
  } else {
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.1 * s, 5, 4), EYE_W);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 5, 4), EYE);
    p.position.z = 0.06 * s;
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.02 * s, 4, 3), EYE_W);
    hl.position.set(0.02 * s, 0.025 * s, 0.1 * s);
    g.add(w, p, hl);
  }
  return g;
}

// little foot with toe caps — child of a leg pivot group
function foot(mat, w = 0.2) {
  const f = new THREE.Group();
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, w * 1.15), mat);
  shoe.position.set(0, -0.03, 0.03); f.add(shoe);
  for (const s of [-1, 0, 1]) {
    const toe = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 3), BONE);
    toe.position.set(s * w * 0.28, -0.02, w * 0.62); toe.rotation.x = Math.PI / 2;
    f.add(toe);
  }
  return f;
}

// Builds a creature. Returns Group; anim bits in userData.
export function buildMon(sp, shiny = false) {
  const p = sp.params;
  const archetype = archetypeOf(sp);
  const [c1, c2] = shiny ? shinyColors(sp) : [p.col, p.col2];
  const ghostFade = sp.type === 'GHO' ? { transparent: true, opacity: 0.88 } : {};
  const M = lam(c1, ghostFade), M2 = lam(c2);
  const M3 = lam(shiny ? lighten(c2) : darken(c1)); // markings / paws
  const S = [0.62, 0.85, 1.15][sp.stage] * (sp.legend ? 1.35 : 1);
  const srnd = mulberry(sp.id * 7919 + 613);
  const sR = (a, b) => a + srnd() * (b - a);
  const chance = v => srnd() < v;

  const g = new THREE.Group();
  const legs = [], wings = [], tails = [];
  const head = new THREE.Group();
  let headY = 1.0, headZ = 0.2;
  let bodyMesh = null;

  switch (p.body) {
    case 'ball': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 7), M);
      b.position.y = 0.5; g.add(b); bodyMesh = b;
      if (p.belly) {
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.34, 7, 5), M2);
        bl.position.set(0, 0.42, 0.22); bl.scale.z = 0.6; g.add(bl);
      }
      headY = 0.62; headZ = 0.34;
      break;
    }
    case 'box': {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.65, 0.7), M);
      b.position.y = 0.55; g.add(b); bodyMesh = b;
      // lid plate + corner studs
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.78), M2);
      lid.position.y = 0.92; g.add(lid);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const stud = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), M3);
        stud.position.set(sx * 0.3, 0.98, sz * 0.3); g.add(stud);
      }
      if (p.belly) {
        const bl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.1), M2);
        bl.position.set(0, 0.5, 0.33); g.add(bl);
      }
      headY = 0.62; headZ = 0.36;
      break;
    }
    case 'cone': {
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 8), M);
      b.position.y = 0.55; g.add(b); bodyMesh = b;
      // banded rings around the cone
      const rings = 1 + (srnd() * 2 | 0);
      for (let i = 0; i < rings; i++) {
        const h = 0.28 + i * 0.22, r = 0.5 * (1 - h / 1.1) + 0.01;
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.02, 0.07, 8), M2);
        ring.position.y = h; g.add(ring);
      }
      headY = 0.62; headZ = 0.3;
      break;
    }
    case 'quad': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 7), M);
      b.scale.set(1, 0.85, 1.25); b.position.y = 0.62; g.add(b); bodyMesh = b;
      if (p.belly) {
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.36, 7, 5), M2);
        bl.position.set(0, 0.48, 0.1); bl.scale.set(0.9, 0.7, 1.05); g.add(bl);
      }
      // neck + head
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 6), M);
      neck.position.set(0, 0.88, 0.42); neck.rotation.x = 0.5; g.add(neck);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), M);
      hd.position.set(0, 0.02, 0); head.add(hd);
      headY = 0.98; headZ = 0.56;
      break;
    }
    case 'serpent': {
      const nSeg = 4;
      for (let i = 0; i < nSeg; i++) {
        const r = 0.4 - i * 0.065;
        const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), i === 1 ? M2 : M);
        seg.position.set(0, 0.35 + i * 0.11, -i * 0.4); g.add(seg);
        // belly scale
        const sc = new THREE.Mesh(new THREE.SphereGeometry(r * 0.7, 6, 4), M2);
        sc.position.set(0, 0.24 + i * 0.11, -i * 0.4); sc.scale.set(1, 0.5, 1); g.add(sc);
      }
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), M);
      hd.scale.set(1, 0.85, 1.15); head.add(hd);
      if (chance(0.45)) { // cobra hood fins
        for (const s of [-1, 1]) {
          const hf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 4), M2);
          hf.position.set(s * 0.36, -0.02, -0.1); hf.rotation.z = s * 1.35;
          head.add(hf);
        }
      }
      headY = 0.78; headZ = 0.32;
      break;
    }
    case 'bird': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.44, 9, 7), M);
      b.scale.set(1, 0.95, 1.15); b.position.y = 0.55; g.add(b); bodyMesh = b;
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.3, 7, 5), M2);
      chest.position.set(0, 0.48, 0.26); chest.scale.set(0.85, 0.9, 0.7); g.add(chest);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.3, 7, 6), M);
      head.add(hd);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 4), ORANGE);
      beak.position.set(0, -0.02, 0.42); beak.rotation.x = Math.PI / 2; head.add(beak);
      const beakL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 4), lam(0xd87818));
      beakL.position.set(0, -0.09, 0.36); beakL.rotation.x = Math.PI / 2.4; head.add(beakL);
      // tail feather fan
      for (let i = -1; i <= 1; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.42), i === 0 ? M2 : M3);
        f.position.set(i * 0.13, 0.68, -0.62); f.rotation.y = i * 0.35; f.rotation.x = -0.25;
        g.add(f); tails.push(f);
      }
      headY = 0.98; headZ = 0.34;
      break;
    }
    case 'bug': {
      const nSeg = 3;
      for (let i = 0; i < nSeg; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.4 - i * 0.05, 8, 6), i % 2 ? M : M2);
        seg.scale.set(1, 0.85, 1.05);
        seg.position.set(0, 0.42 - i * 0.03, -0.15 - i * 0.3); g.add(seg);
      }
      const th = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), M);
      th.position.set(0, 0.52, 0.32); g.add(th); bodyMesh = th;
      // mandibles
      for (const s of [-1, 1]) {
        const mn = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), M3);
        mn.position.set(s * 0.12, 0.44, 0.66); mn.rotation.x = 1.2; mn.rotation.z = -s * 0.4;
        g.add(mn);
      }
      headY = 0.6; headZ = 0.52;
      break;
    }
    case 'shroom': {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.7, 7), M2);
      st.position.y = 0.35; g.add(st); bodyMesh = st;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2.2), M);
      cap.position.y = 0.62; g.add(cap);
      // cap spots
      const dots = 3 + (srnd() * 3 | 0);
      for (let i = 0; i < dots; i++) {
        const a = srnd() * Math.PI * 2, e = srnd() * 1.0;
        const d = new THREE.Mesh(new THREE.SphereGeometry(sR(0.05, 0.1), 4, 3), EYE_W);
        d.position.set(Math.cos(a) * Math.sin(e) * 0.52, 0.62 + Math.cos(e) * 0.52, Math.sin(a) * Math.sin(e) * 0.52);
        g.add(d);
      }
      headY = 0.45; headZ = 0.28;
      break;
    }
    case 'fish': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 9, 7), M);
      b.scale.set(0.8, 0.9, 1.3); b.position.y = 0.55; g.add(b); bodyMesh = b;
      if (p.belly) {
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 5), M2);
        bl.position.set(0, 0.42, 0.05); bl.scale.set(0.7, 0.6, 1.1); g.add(bl);
      }
      // lips
      const lip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 4), M2);
      lip.position.set(0, 0.5, 0.58); lip.scale.set(1.3, 0.8, 0.5); g.add(lip);
      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.36, 4), M2);
      dorsal.position.y = 1.0; dorsal.scale.z = 0.5; g.add(dorsal);
      const tailFin = new THREE.Group();
      for (const s of [-1, 1]) {
        const fn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), M2);
        fn.position.y = s * 0.12; fn.rotation.x = -Math.PI / 2; fn.scale.y = 0.5;
        tailFin.add(fn);
      }
      tailFin.position.set(0, 0.55, -0.62); g.add(tailFin); tails.push(tailFin);
      headY = 0.6; headZ = 0.5;
      break;
    }
    case 'blob': {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), M);
      b.scale.set(1, 0.72, 1.05); b.position.y = 0.4; g.add(b); bodyMesh = b;
      // drippy blob bumps
      const bumps = 2 + (srnd() * 3 | 0);
      for (let i = 0; i < bumps; i++) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(sR(0.1, 0.2), 5, 4), M);
        const a = srnd() * Math.PI * 2;
        d.position.set(Math.cos(a) * 0.35, sR(0.55, 0.72), Math.sin(a) * 0.35);
        g.add(d);
      }
      headY = 0.5; headZ = 0.42;
      break;
    }
    case 'worm': {
      const nSeg = 5;
      for (let i = 0; i < nSeg; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.3 - i * 0.02, 7, 5), i % 2 ? M2 : M);
        seg.position.set(0, 0.28 + Math.sin(i * 1.2) * 0.03, -i * 0.3); g.add(seg);
        // ring crease
        const rg = new THREE.Mesh(new THREE.TorusGeometry(0.28 - i * 0.02, 0.02, 4, 8), M3);
        rg.position.copy(seg.position); rg.rotation.y = 0; g.add(rg);
      }
      headY = 0.32; headZ = 0.24;
      break;
    }
  }

  // per-species body squash — subtle, keeps silhouette readable
  if (bodyMesh) {
    bodyMesh.scale.multiply(new THREE.Vector3(sR(0.92, 1.12), sR(0.9, 1.1), sR(0.9, 1.14)));
    if (archetype === 'tough') bodyMesh.scale.multiply(new THREE.Vector3(1.1, 0.9, 1.08));
    if (archetype === 'cute') bodyMesh.scale.multiply(new THREE.Vector3(0.96, 1.04, 0.94));
    if (archetype === 'weird') {
      bodyMesh.scale.x *= sR(0.9, 1.08);
      bodyMesh.rotation.z = sR(-0.08, 0.08);
    }
  }

  // ---- head cluster ----
  head.position.set(0, headY, headZ);
  const eyeSpread = p.body === 'worm' ? 0.12 : 0.16;
  const faceZ = { quad: 0.3, serpent: 0.4, bird: 0.26, bug: 0.2, fish: 0.42, ball: 0.42, box: 0.36, cone: 0.34, blob: 0.44, shroom: 0.24, worm: 0.26 }[p.body] || 0.3;
  const eyeScale = archetype === 'cute' ? 1.16 : archetype === 'tough' ? 0.92 : 1;
  const eS = sR(0.9, 1.15) * eyeScale; // per-species eye size
  const eyeGroups = [];
  if (p.eyes === 1) {
    const e = eye(p.eyeStyle, eS, archetype); e.position.set(0, 0.05, faceZ); head.add(e); eyeGroups.push(e);
  } else {
    const eyeForward = archetype === 'cute' ? 0.045 : 0;
    const eL = eye(p.eyeStyle, eS, archetype); eL.position.set(-eyeSpread, 0.05, faceZ * 0.8 + eyeForward); eL.rotation.y = -0.15;
    const eR = eye(p.eyeStyle, eS, archetype); eR.position.set(eyeSpread, 0.05, faceZ * 0.8 + eyeForward); eR.rotation.y = 0.15;
    head.add(eL, eR); eyeGroups.push(eL, eR);
  }
  if (archetype === 'weird' && eyeGroups.length > 1) {
    eyeGroups[0].scale.multiplyScalar(1.38);
    eyeGroups[1].scale.multiplyScalar(0.62);
    eyeGroups[1].position.y += 0.07;
  }
  // snout + mouth + nostrils (skip on bodies where the face is the body)
  const snoutBodies = ['quad', 'serpent', 'ball', 'box', 'blob', 'cone', 'bird'];
  if (snoutBodies.includes(p.body) && chance(0.55)) {
    let sn, snDepth;
    if (archetype === 'cute') {
      sn = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 4), M2);
      sn.scale.set(sR(1.0, 1.35), sR(0.58, 0.78), 0.52);
      snDepth = 0.11;
    } else {
      snDepth = sR(0.12, 0.22);
      sn = new THREE.Mesh(new THREE.BoxGeometry(sR(0.16, 0.26), sR(0.1, 0.16), snDepth), M2);
    }
    sn.position.set(0, -0.08, faceZ + 0.04); head.add(sn);
    for (const s of [-1, 1]) {
      const no = new THREE.Mesh(new THREE.SphereGeometry(0.018, 3, 3), EYE);
      no.position.set(s * 0.05, -0.05, faceZ + 0.04 + snDepth / 2 + 0.005);
      head.add(no);
    }
  } else {
    const mouthW = archetype === 'cute' ? 0.1 : 0.15;
    const mo = new THREE.Mesh(new THREE.BoxGeometry(mouthW, 0.03, 0.03), EYE);
    mo.position.set(0, -0.09, faceZ + 0.02); head.add(mo);
  }
  // fangs
  if ((p.eyeStyle === 'angry' || sp.type === 'DRG') && chance(0.65)) {
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 4), BONE);
      f.position.set(s * 0.08, -0.13, faceZ + 0.02); f.rotation.x = Math.PI;
      head.add(f);
    }
  }
  // cheeks
  const cheekChance = archetype === 'cute' ? 0.65 : archetype === 'tough' ? 0.12 : 0.32;
  if (chance(sp.type === 'ELE' ? 0.85 : cheekChance)) {
    const cm = sp.type === 'ELE' ? YELLOW : M2;
    for (const s of [-1, 1]) {
      if (archetype === 'weird' && s === 1 && chance(0.5)) continue;
      const ch = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 4), cm);
      ch.position.set(s * (eyeSpread + 0.12), -0.03, faceZ * 0.75);
      head.add(ch);
    }
  }

  // ---- ears / horns (seeded size) ----
  const earMat = M2, earS = sR(0.85, 1.3);
  const earMeshes = [];
  const addEar = (geo, x, y, z, rx = 0, rz = 0) => {
    const e = new THREE.Mesh(geo, earMat);
    e.position.set(x, y, z); e.rotation.set(rx, 0, rz);
    head.add(e); earMeshes.push(e);
  };
  if (p.ears === 'cone') { addEar(new THREE.ConeGeometry(0.1 * earS, 0.35 * earS, 4), -0.2, 0.35, 0); addEar(new THREE.ConeGeometry(0.1 * earS, 0.35 * earS, 4), 0.2, 0.35, 0); }
  if (p.ears === 'long') { addEar(new THREE.ConeGeometry(0.08 * earS, 0.6 * earS, 4), -0.16, 0.5, 0, 0, 0.25); addEar(new THREE.ConeGeometry(0.08 * earS, 0.6 * earS, 4), 0.16, 0.5, 0, 0, -0.25); }
  if (p.ears === 'fin') { addEar(new THREE.ConeGeometry(0.14 * earS, 0.3 * earS, 4), -0.34, 0.05, 0, 0, 1.2); addEar(new THREE.ConeGeometry(0.14 * earS, 0.3 * earS, 4), 0.34, 0.05, 0, 0, -1.2); }
  if (p.ears === 'horn') { addEar(new THREE.ConeGeometry(0.08 * earS, 0.45 * earS, 4), -0.15, 0.42, 0.05, -0.3, 0.2); addEar(new THREE.ConeGeometry(0.08 * earS, 0.45 * earS, 4), 0.15, 0.42, 0.05, -0.3, -0.2); }
  if (p.ears === 'double') { for (const s of [-1, 1]) { addEar(new THREE.ConeGeometry(0.09 * earS, 0.3 * earS, 4), s * 0.22, 0.3, 0); addEar(new THREE.ConeGeometry(0.06 * earS, 0.2 * earS, 4), s * 0.1, 0.38, 0.06); } }
  if (archetype === 'weird' && earMeshes.length > 1) {
    earMeshes[0].scale.multiplyScalar(1.28);
    earMeshes[0].rotation.z += 0.28;
    earMeshes[1].scale.multiplyScalar(0.68);
    earMeshes[1].rotation.z -= 0.34;
    earMeshes[1].position.y -= 0.06;
  }
  if (archetype === 'cute') head.scale.set(1.12, 1.08, 1.08);
  if (archetype === 'tough') head.scale.set(1.08, 0.94, 1.05);
  if (archetype === 'weird') head.rotation.z = sR(-0.09, 0.09);
  g.add(head);

  // ---- body markings (seeded spots/stripes) ----
  const markable = ['ball', 'quad', 'box', 'blob', 'fish', 'cone'].includes(p.body);
  if (markable && chance(0.6)) {
    const n = 2 + (srnd() * 4 | 0);
    for (let i = 0; i < n; i++) {
      const mk = new THREE.Mesh(new THREE.SphereGeometry(sR(0.07, 0.16), 5, 4), chance(0.5) ? M3 : M2);
      const side = chance(0.5) ? 1 : -1;
      mk.position.set(side * sR(0.32, 0.46), sR(0.35, 0.75), sR(-0.3, 0.15));
      mk.scale.set(1, 1, 0.35); mk.rotation.y = side * Math.PI / 2;
      g.add(mk);
    }
  }

  // ---- legs: hip-pivot groups so they swing from the top ----
  const legPos = p.legs === 4
    ? [[-0.26, 0.28], [0.26, 0.28], [-0.26, -0.3], [0.26, -0.3]]
    : [[-0.2, 0.05], [0.2, 0.05]];
  const legLen = sR(0.28, 0.4);
  const legW = archetype === 'cute' ? 0.2 : archetype === 'tough' ? 0.18 : 0.16;
  const footW = archetype === 'cute' ? 0.21 : archetype === 'tough' ? 0.2 : 0.18;
  for (const [lx, lz] of (p.legs ? legPos : [])) {
    const hip = new THREE.Group();
    hip.position.set(lx, legLen, lz);
    const l = new THREE.Mesh(new THREE.BoxGeometry(legW, legLen, legW), M2);
    l.position.y = -legLen / 2; hip.add(l);
    const ft = foot(M3, footW); ft.position.y = -legLen + 0.02;
    if (archetype === 'tough') ft.scale.set(1.22, 1, 1.18);
    hip.add(ft);
    g.add(hip); legs.push(hip);
  }

  // ---- tail ----
  const tailZ = -0.5;
  if (p.tail === 'cone') { const t = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 5), M2); t.position.set(0, 0.5, tailZ); t.rotation.x = -Math.PI / 2.3; g.add(t); tails.push(t); }
  if (p.tail === 'fin') { const t = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 4), M2); t.position.set(0, 0.55, tailZ); t.rotation.x = -Math.PI / 2.1; g.add(t); tails.push(t); }
  if (p.tail === 'poof') { const t = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), M2); t.position.set(0, 0.6, tailZ); g.add(t); tails.push(t); }
  if (p.tail === 'long') {
    // segmented tapering tail with an arrow tip
    let tz = -0.5, tr = 0.13;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(new THREE.ConeGeometry(tr, 0.32, 5), i === 2 ? M3 : M2);
      seg.position.set(0, 0.42 + i * 0.06, tz); seg.rotation.x = -Math.PI / 2 + i * 0.18;
      g.add(seg); tails.push(seg);
      tz -= 0.24; tr *= 0.7;
    }
  }

  // ---- wings: two-part with inner plate + tip feather ----
  if (p.wings) {
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.5), M2);
      inner.position.y = 0.15; wg.add(inner);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.34), M3);
      tip.position.set(0, 0.36, -0.06); tip.rotation.x = 0.3; wg.add(tip);
      wg.position.set(s * 0.42, 0.7, -0.05);
      wg.rotation.z = s * 0.7;
      wg.userData.side = s;
      g.add(wg); wings.push(wg);
    }
  }

  // ---- archetype silhouettes ----
  if (archetype === 'tough') {
    for (const s of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.34), M3);
      plate.position.set(s * 0.48, 0.62, 0.02);
      plate.rotation.z = s * 0.12;
      g.add(plate);

      const shoulderSpike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.32, 4), M2);
      shoulderSpike.position.set(s * 0.57, 0.72, 0.02);
      shoulderSpike.rotation.z = -s * Math.PI / 2;
      shoulderSpike.rotation.y = s * 0.15;
      g.add(shoulderSpike);
    }
    // A sharper dorsal silhouette even when the species did not roll spike extras.
    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.075 - i * 0.008, 0.28 - i * 0.025, 4), M3);
      spike.position.set(0, 0.88 - i * 0.08, -0.02 - i * 0.2);
      spike.rotation.x = -0.35 - i * 0.1;
      g.add(spike);
    }
  }

  if (archetype === 'weird') {
    const fragmentCount = 3 + (srnd() * 2 | 0);
    for (let i = 0; i < fragmentCount; i++) {
      const frag = new THREE.Mesh(new THREE.OctahedronGeometry(sR(0.07, 0.11)), i % 2 ? M2 : M3);
      const side = i % 2 ? 1 : -1;
      frag.position.set(side * sR(0.42, 0.62), sR(0.55, 1.05), sR(-0.16, 0.12));
      frag.rotation.set(sR(0, 2), sR(0, 2), sR(0, 2));
      g.add(frag);
    }
  }

  // ---- type-flavored signature parts ----
  switch (sp.type) {
    case 'FIR': // ember shards orbiting shoulders
      for (const s of [-1, 1]) {
        const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), ORANGE);
        e.position.set(s * 0.5, sR(0.6, 0.9), -0.1); g.add(e);
      }
      break;
    case 'WTR': { // dorsal crest fin
      const cr = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), M2);
      cr.position.set(0, headY + 0.3, headZ - 0.2); cr.scale.z = 0.5; g.add(cr);
      break;
    }
    case 'ELE': { // spark bolts off the back
      for (const s of [-1, 1]) {
        const bt = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), YELLOW);
        bt.scale.z = 0.4; bt.position.set(s * 0.4, 0.8, -0.25); bt.rotation.z = s * 0.5;
        g.add(bt);
      }
      break;
    }
    case 'ROC': // embedded rock chunks
      for (let i = 0; i < 3; i++) {
        const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(sR(0.09, 0.15)), lam(0x707078));
        rk.position.set(sR(-0.3, 0.3), sR(0.5, 0.85), sR(-0.35, 0.05));
        rk.rotation.set(sR(0, 3), sR(0, 3), 0); g.add(rk);
      }
      break;
    case 'GND': // flank armor plates
      for (const s of [-1, 1]) {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.4), M3);
        pl.position.set(s * 0.46, 0.55, -0.05); g.add(pl);
      }
      break;
    case 'FLY': if (p.body !== 'bird') { // feather ruff
      for (let i = -1; i <= 1; i++) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.3), M2);
        f.position.set(i * 0.14, 0.8, -0.45); f.rotation.x = -0.5; f.rotation.y = i * 0.3;
        g.add(f);
      }
      break;
    }
    case 'PSY': { // halo
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 4, 10), YELLOW);
      h.position.set(0, headY + 0.45, headZ - 0.1); h.rotation.x = Math.PI / 2.4;
      g.add(h);
      break;
    }
    case 'DRG': // dorsal ridge of plates
      for (let i = 0; i < 4; i++) {
        const pl = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), M3);
        pl.position.set(0, 0.95 - i * 0.12, 0.15 - i * 0.24); pl.rotation.x = -0.3;
        g.add(pl);
      }
      break;
    case 'NRM': { // head tuft
      const tf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 4), M2);
      tf.position.set(0, headY + 0.32, headZ); tf.rotation.x = -0.5; g.add(tf);
      break;
    }
    case 'BUG': // extra stub legs
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
        const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.22, 3), M3);
        sl.position.set(s * 0.3, 0.2, 0.15 - i * 0.28); sl.rotation.z = s * 0.5;
        g.add(sl);
      }
      break;
  }

  // ---- extras ----
  if (p.extras.includes('flame')) {
    const flameGrp = new THREE.Group();
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.45, 5), lam(0xf88828));
    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 5), lam(0xf8d838));
    f2.position.y = 0.12; flameGrp.add(f1, f2);
    flameGrp.position.set(0, p.tail === 'long' ? 0.55 : 1.15, p.tail === 'long' ? -1.05 : 0);
    g.add(flameGrp); tails.push(flameGrp);
  }
  if (p.extras.includes('leaf')) {
    // sprout: stem + two leaves
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.25, 4), lam(0x388028));
    stem.position.set(0, headY + 0.4, headZ - 0.05); g.add(stem);
    for (const s of [-1, 1]) {
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 5, 4), lam(0x50b038));
      lf.scale.set(1.5, 0.3, 0.7);
      lf.position.set(s * 0.14, headY + 0.55, headZ - 0.05); lf.rotation.z = s * 0.5;
      g.add(lf);
    }
  }
  if (p.extras.includes('antenna')) {
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 3), EYE);
      a.position.set(s * 0.14, headY + 0.45, headZ); a.rotation.z = s * 0.3;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 4, 3), M2);
      tip.position.set(s * 0.26, headY + 0.66, headZ);
      g.add(a, tip);
    }
  }
  if (p.extras.includes('spikes')) {
    for (let i = 0; i < 4; i++) {
      const sk = new THREE.Mesh(new THREE.ConeGeometry(0.09 - i * 0.012, 0.3 - i * 0.03, 4), M2);
      sk.position.set(0, headY - 0.1 - i * 0.14, -0.1 - i * 0.16); sk.rotation.x = -0.4 - i * 0.15;
      g.add(sk);
    }
  }
  if (p.extras.includes('crown')) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 7), lam(0xf8d838));
    band.position.set(0, headY + 0.42, headZ - 0.05); g.add(band);
    for (let i = -1; i <= 1; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), lam(0xf8d838));
      c.position.set(i * 0.13, headY + 0.55, headZ - 0.05);
      g.add(c);
    }
  }
  if (p.extras.includes('wisps')) {
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.SphereGeometry(0.1, 4, 3), lam(0xa8f0d8, { transparent: true, opacity: 0.7 }));
      w.position.set(s * 0.5, 0.35, 0.1); w.userData.side = 0; g.add(w); wings.push(w);
    }
  }
  if (p.extras.includes('glitch')) {
    // NULLBIT: stray error-cubes orbiting it
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14),
        lam([0xff00ff, 0x00ffff, 0xffff00, 0x141414][i % 4]));
      c.position.set(Math.sin(i * 2.4) * 0.6, 0.3 + i * 0.22, Math.cos(i * 2.4) * 0.6);
      c.rotation.set(i, i * 2, 0);
      g.add(c);
    }
  }

  g.scale.set(S, S * sR(0.94, 1.08), S);
  g.userData.legs = legs;
  g.userData.wings = wings;
  g.userData.tails = tails;
  g.userData.head = head;
  g.userData.stage = sp.stage;
  return g;
}

// ---------------- humans ----------------
export function buildHuman(opt = {}) {
  const {
    shirt = 0xd84040, pants = 0x3048a8, skin = 0xf0c898,
    hat = 'cap', hatColor = 0xe03030, hair = 0x482818,
  } = opt;
  const g = new THREE.Group();
  const shirtM = lam(shirt), pantsM = lam(pants), skinM = lam(skin), shoeM = lam(0x282828);

  // torso + collar + belt
  const body = new THREE.Group();
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.35), shirtM);
  body.add(chest);
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.37), lam(darken(shirt)));
  collar.position.y = 0.28; body.add(collar);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.37), lam(0x282018));
  belt.position.y = -0.32; body.add(belt);
  body.position.y = 0.95;
  g.add(body);

  // head + ears + nose
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), skinM);
  head.add(skull);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 3), skinM);
    ear.position.set(s * 0.27, -0.02, 0); head.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 4, 3), lam(darken(skin)));
  nose.position.set(0, -0.03, 0.27); head.add(nose);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 5, 4), EYE);
  eyeL.position.set(-0.1, 0.03, 0.24);
  const eyeR = eyeL.clone(); eyeR.position.x = 0.1;
  const browM = lam(hair);
  for (const s of [-1, 1]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.03), browM);
    br.position.set(s * 0.1, 0.13, 0.26); head.add(br);
  }
  head.add(eyeL, eyeR);
  head.position.y = 1.55;
  g.add(head);

  // legs — pivot groups at the hip
  const mkLeg = s => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.14, 0.62, 0);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.2), pantsM);
    l.position.y = -0.26; hip.add(l);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.3), shoeM);
    shoe.position.set(0, -0.55, 0.04); hip.add(shoe);
    g.add(hip);
    return hip;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // arms — pivot groups at the shoulder
  const mkArm = s => {
    const sh = new THREE.Group();
    sh.position.set(s * 0.34, 1.24, 0);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.42, 0.15), shirtM);
    a.position.y = -0.2; sh.add(a);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), skinM);
    hand.position.y = -0.46; sh.add(hand);
    sh.rotation.z = s * 0.12; // slight outward rest pose
    g.add(sh);
    return sh;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // hats / hair
  if (hat === 'cap') {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 8), lam(hatColor));
    h.position.y = 0.21;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.28), lam(hatColor));
    brim.position.set(0, 0.15, 0.3);
    const topBtn = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 3), lam(darken(hatColor)));
    topBtn.position.y = 0.3;
    head.add(h, brim, topBtn);
  } else if (hat === 'hair') {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), lam(hair));
    h.position.y = 0.07;
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), lam(hair));
    back.scale.set(1, 0.9, 0.6); back.position.set(0, 0, -0.08);
    head.add(h, back);
  } else if (hat === 'hood') {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.55, 6), lam(hatColor));
    h.position.y = 0.2; head.add(h);
  } else if (hat === 'nurse') {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.3), lam(0xf0f0f0));
    h.position.y = 0.23;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.02), lam(0xe03030));
    cross.position.set(0, 0.23, 0.16);
    head.add(h, cross);
  } else if (hat === 'crown') {
    for (let i = -1; i <= 1; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), lam(0xf8d838));
      c.position.set(i * 0.12, 0.33, 0); head.add(c);
    }
  } else if (hat === 'glasses') {
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.05), EYE);
    gl.position.set(0, 0.03, 0.27); head.add(gl);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), lam(hair));
    h.position.y = 0.07; head.add(h);
  } else if (hat === 'bald') {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2.4), skinM);
    h.position.y = 0.11; head.add(h);
  }
  g.userData = { legL, legR, armL, armR, body, head };
  return g;
}
