// ui.js — DOM overlays: dialogue, menus, party, dex, transitions
import { sfx } from './audio.js';
import { SPECIES, monName, monStats, statAt, TYPE_COLORS, TYPE_NAMES } from './species.js';

export const $ = id => document.getElementById(id);
export const ui = {
  hud: $('hud'), hudLead: $('hudLead'), hudBadges: $('hudBadges'), hint: $('hint'), minimap: $('minimap'), locBanner: $('locBanner'),
  dlg: $('dlg'), dlgWho: $('dlgWho'), dlgText: $('dlgText'), dlgChoice: $('dlgChoice'),
  battle: $('battleUI'), msg: $('msg'), menu: $('menu'), fxLayer: $('fxLayer'),
  hpEnemy: $('hpEnemy'), hpPlayer: $('hpPlayer'),
  eName: $('eName'), eLv: $('eLv'), eHp: $('eHp'), eType: $('eType'), eHpNum: $('eHpNum'),
  pName: $('pName'), pLv: $('pLv'), pHp: $('pHp'), pXp: $('pXp'), pType: $('pType'), pHpNum: $('pHpNum'),
  titleSecret: $('titleSecret'),
  partyScr: $('partyScr'), partyList: $('partyList'),
  dexScr: $('dexScr'), dexList: $('dexList'), dexInfo: $('dexInfo'),
  pauseScr: $('pauseScr'), pauseMenu: $('pauseMenu'),
  title: $('title'), titleMenu: $('titleMenu'),
  flash: $('flash'), fade: $('fade'),
  bigText: $('bigText'), bigTextInner: $('bigTextInner'),
};


function paintTypeChip(el, type) {
  const c = TYPE_COLORS[type] || 0xaaaaaa;
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  el.style.background = '#' + c.toString(16).padStart(6, '0');
  el.style.color = lum < 0.48 ? '#f4f0dc' : '#101018';
}

// ---------- generic keyboard/click menu ----------
export class Menu {
  constructor(el, items, { onSelect, onCancel, cls = 'opt' } = {}) {
    this.el = el; this.items = items; this.idx = 0;
    this.onSelect = onSelect; this.onCancel = onCancel;
    this.render(cls);
  }
  render(cls) {
    this.el.innerHTML = '';
    this.nodes = this.items.map((it, i) => {
      const d = document.createElement('div');
      d.className = cls + (i === this.idx ? ' sel' : '');
      const label = document.createElement('span');
      label.textContent = it.label;
      d.appendChild(label);
      if (it.type) {
        const chip = document.createElement('span');
        chip.className = 'typechip move-type';
        chip.textContent = it.type;
        paintTypeChip(chip, it.type);
        d.appendChild(chip);
      }
      if (it.disabled) d.style.opacity = 0.4;
      d.addEventListener('click', () => { this.idx = i; this.paint(cls); this.choose(); });
      this.el.appendChild(d);
      return d;
    });
    this.el.style.display = this.el.id === 'menu' ? 'grid' : 'block';
  }
  paint(cls) { this.nodes.forEach((n, i) => n.classList.toggle('sel', i === this.idx)); }
  handleKey(code) {
    let moved = false;
    if (this.el.id === 'menu') {
      const cols = 2, len = this.items.length, row = Math.floor(this.idx / cols), col = this.idx % cols;
      if (code === 'ArrowUp' || code === 'KeyW') {
        const r = (row - 1 + Math.ceil(len / cols)) % Math.ceil(len / cols);
        const next = Math.min(len - 1, r * cols + col);
        moved = next !== this.idx; this.idx = next;
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        const r = (row + 1) % Math.ceil(len / cols);
        const next = Math.min(len - 1, r * cols + col);
        moved = next !== this.idx; this.idx = next;
      } else if (code === 'ArrowLeft' || code === 'KeyA') {
        if (col === 1) { this.idx--; moved = true; }
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        if (col === 0 && this.idx + 1 < len && Math.floor((this.idx + 1) / cols) === row) { this.idx++; moved = true; }
      }
    } else if (code === 'ArrowUp' || code === 'KeyW') {
      this.idx = (this.idx - 1 + this.items.length) % this.items.length; moved = true;
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      this.idx = (this.idx + 1) % this.items.length; moved = true;
    }
    if (moved) { sfx('blip'); this.paint('opt'); return true; }
    if (code === 'Enter' || code === 'KeyZ' || code === 'Space') this.choose();
    else if ((code === 'KeyX' || code === 'Escape') && this.onCancel) this.onCancel();
    else return false;
    return true;
  }
  choose() {
    const it = this.items[this.idx];
    if (it.disabled) { sfx('cancel'); return; }
    sfx('select');
    this.onSelect && this.onSelect(it.value, this.idx);
  }
  hide() { this.el.style.display = 'none'; }
}

// ---------- dialogue ----------
// dialog(lines, cb): lines = [{who,text}] or strings; a line may have {choices:[...]}
export function dialog(lines, cb) {
  const q = [...lines];
  let choiceMenu = null, typeTimer = null, typing = false, fullText = '', pendingChoices = null;
  ui.dlg.style.display = 'block';
  const api = {
    choice: -1,
    handleKey(code) {
      if (choiceMenu) { choiceMenu.handleKey(code); return true; }
      if (code === 'Enter' || code === 'KeyZ' || code === 'Space') {
        if (typing) finishType();
        else next();
      }
      return true;
    }
  };
  function finishType() {
    if (typeTimer) clearInterval(typeTimer);
    typeTimer = null; typing = false;
    ui.dlgText.textContent = fullText;
    if (pendingChoices) showChoices(pendingChoices);
  }
  function showChoices(choices) {
    pendingChoices = null;
    ui.dlgChoice.innerHTML = '';
    choiceMenu = new Menu(ui.dlgChoice, choices.map((c, i) => ({ label: c, value: i })), {
      onSelect: v => {
        api.choice = v;
        ui.dlgChoice.style.display = 'none';
        choiceMenu = null;
        next();
      },
    });
  }
  function next() {
    const cur = q.shift();
    if (!cur) {
      if (typeTimer) clearInterval(typeTimer);
      ui.dlg.style.display = 'none'; ui.dlgChoice.style.display = 'none';
      const c = cb; cb = null;
      c && c(api.choice);
      return;
    }
    const line = typeof cur === 'string' ? { text: cur } : cur;
    ui.dlgWho.textContent = line.who || '';
    ui.dlgWho.style.display = line.who ? 'block' : 'none';
    fullText = line.text;
    ui.dlgText.textContent = '';
    ui.dlgChoice.style.display = 'none';
    pendingChoices = line.choices || null;
    typing = true;
    let i = 0;
    sfx('blip');
    typeTimer = setInterval(() => {
      i += 2;
      ui.dlgText.textContent = fullText.slice(0, i);
      if (i % 8 === 0) sfx('blip');
      if (i >= fullText.length) finishType();
    }, 24);
  }
  next();
  return api;
}

// ---------- transitions ----------
export function flash(cb) {
  let n = 0;
  const iv = setInterval(() => {
    ui.flash.style.opacity = (n % 2 === 0) ? 0.85 : 0;
    if (++n > 5) { clearInterval(iv); ui.flash.style.opacity = 0; cb && cb(); }
  }, 85);
}
export function fade(toBlack, cb) {
  ui.fade.style.opacity = toBlack ? 1 : 0;
  setTimeout(() => cb && cb(), 560);
}

// ---------- battle hp/xp ----------
export function setHp(el, cur, max) {
  const p = Math.max(0, cur / max * 100);
  el.style.width = p + '%';
  el.className = p < 20 ? 'crit' : p < 50 ? 'low' : '';
  const num = $(el.id + 'Num');
  if (num) num.textContent = `${Math.max(0, cur)}/${max}`;
}
export function setTypeChip(el, type) {
  el.textContent = TYPE_NAMES[type] || type;
  paintTypeChip(el, type);
}
export function floatText(text, x, y, cls = '') {
  const d = document.createElement('div');
  d.className = 'dmgfloat' + (cls ? ' ' + cls : '');
  d.textContent = text;
  d.style.left = (x * 100) + '%';
  d.style.top = (y * 100) + '%';
  ui.fxLayer.appendChild(d);
  setTimeout(() => d.remove(), 900);
}
import { xpFor } from './species.js';
export function setXp(m) {
  ui.pXp.style.width = Math.min(100, m.xp / xpFor(m.lv) * 100) + '%';
}

// ---------- party screen ----------
export function partyScreen(party, cb) {
  ui.partyScr.style.display = 'block';
  const rows = party.map(m => ({
    label: `${monName(m)}  Lv${m.lv}  ${m.hp}/${m.maxHp}`,
    value: m, disabled: false,
  }));
  let idx = 0;
  const paint = () => {
    ui.partyList.innerHTML = '';
    party.forEach((m, i) => {
      const d = document.createElement('div');
      d.className = 'prow' + (i === idx ? ' sel' : '');
      const hpP = Math.round(m.hp / m.maxHp * 100);
      d.innerHTML = `<span class="${m.hp <= 0 ? 'fnt' : ''}">${monName(m)}  Lv${m.lv}</span>
        <span class="mini"><div style="width:${hpP}%"></div></span>
        <span class="${m.hp <= 0 ? 'fnt' : ''}">${m.hp}/${m.maxHp}</span>`;
      d.addEventListener('click', () => { idx = i; close(party[i]); });
      ui.partyList.appendChild(d);
    });
  };
  const close = (val) => { ui.partyScr.style.display = 'none'; cb(val); };
  paint();
  return {
    handleKey(code) {
      if (code === 'ArrowUp' || code === 'KeyW') { idx = (idx - 1 + party.length) % party.length; sfx('blip'); paint(); }
      else if (code === 'ArrowDown' || code === 'KeyS') { idx = (idx + 1) % party.length; sfx('blip'); paint(); }
      else if (code === 'Enter' || code === 'KeyZ') { sfx('select'); close(party[idx]); }
      else if (code === 'Escape' || code === 'KeyX') { sfx('cancel'); close(null); }
      return true;
    }
  };
}

// ---------- dex ----------
export function dexScreen(caughtSet, cb) {
  ui.dexScr.style.display = 'block';
  let idx = 0;
  const paint = () => {
    ui.dexList.innerHTML = '';
    SPECIES.forEach((sp, i) => {
      const d = document.createElement('div');
      const has = caughtSet.has(i);
      d.className = has ? 'c' : 'u';
      d.textContent = `${String(i + 1).padStart(3, '0')} ${has ? sp.name : '??????'}`;
      if (i === idx) d.style.background = '#d8d8e8';
      ui.dexList.appendChild(d);
    });
    const sp = SPECIES[idx];
    ui.dexInfo.textContent = caughtSet.has(idx)
      ? `#${idx + 1} ${sp.name} — ${sp.desc}`
      : `#${idx + 1} — Not yet caught.`;
    ui.dexList.children[idx].scrollIntoView({ block: 'nearest' });
  };
  paint();
  return {
    handleKey(code) {
      const cols = 4, rows = Math.ceil(SPECIES.length / cols);
      if (code === 'ArrowDown' || code === 'KeyS') idx = (idx + cols) % SPECIES.length;
      else if (code === 'ArrowUp' || code === 'KeyW') idx = (idx - cols + SPECIES.length) % SPECIES.length;
      else if (code === 'ArrowRight' || code === 'KeyD') idx = (idx + 1) % SPECIES.length;
      else if (code === 'ArrowLeft' || code === 'KeyA') idx = (idx - 1 + SPECIES.length) % SPECIES.length;
      else if (code === 'Escape' || code === 'KeyX' || code === 'Enter') { sfx('cancel'); ui.dexScr.style.display = 'none'; cb(); return true; }
      else return true;
      sfx('blip'); paint(); return true;
    }
  };
}

// ---------- credits / big text ----------
export function bigText(lines, cb) {
  ui.bigText.style.display = 'flex';
  ui.bigTextInner.innerHTML = lines.map(l => `<div>${l}</div>`).join('');
  setTimeout(() => { ui.bigText.style.display = 'none'; cb && cb(); }, lines.length * 900 + 2500);
}
