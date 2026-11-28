// Camcorder OSD, closed captions and overlays. There's no health bar; the tape is the meter.
import { G, CREW, isFired, clamp } from '../core/state.js';
import { Input } from '../core/input.js';

const $ = (id) => document.getElementById(id);
let el;
let ccT = 0, tickT = 0, hurtV = 0;

export const HUD = {
  init() {
    el = {
      tl: $('osd-tl'), tr: $('osd-tr'), bl: $('osd-bl'), obj: $('objective'), cc: $('cc-t'), prompt: $('prompt'), dot: $('dot'), bars: $('bars'),
      a: $('bar-a'), b: $('bar-b'), card: $('card'), nb: $('notebook'), mD: $('mask-driver'), mS: $('mask-sight'), read: $('sight-read'), hurt: $('hurt'), fade: $('fade'), screen: $('screen'), hud: $('hud'),
    };
    el.mP = $('mask-peri'); el.periRead = $('peri-read');
    el.guide = $('guide'); el.guideArrow = $('guide-arrow'); el.guideText = $('guide-text');
    this.visible(false);
  },
  visible(v) {
    for (const k of ['tl', 'tr', 'bl', 'obj', 'prompt', 'dot', 'card']) el[k].style.visibility = v ? 'visible' : 'hidden';
    if (!v) { el.mP.style.display = 'none'; el.guide.style.display = 'none'; el.cc.textContent = ''; el.bars.style.display = 'none'; el.mD.style.display = 'none'; el.mS.style.display = 'none'; el.nb.style.display = 'none'; }
  },
  caption(text, sec = 4) { el.cc.textContent = text; ccT = sec; },
  clearCaption() { el.cc.textContent = ''; ccT = 0; },
  prompt(t) { if (el.prompt.textContent !== t) el.prompt.textContent = t; },
  objective(t) { if (el.obj.textContent !== t) el.obj.textContent = t; },
  card(t) { if (el.card.textContent !== t) el.card.textContent = t; },
  masks(mode) {
    el.mD.style.display = mode === 'driver' ? 'block' : 'none';
    el.mS.style.display = mode === 'sight' ? 'block' : 'none';
    el.mP.style.display = mode === 'periscope' ? 'block' : 'none';
    el.dot.style.display = (mode === 'driver' || mode === 'sight' || mode === 'periscope') ? 'none' : 'block';
    el.bl.style.display = (mode === 'sight' || mode === 'periscope') ? 'none' : 'block';
  },
  bars(a, b, warn, labelA = '', labelB = '') {
    if (a === null) { el.bars.style.display = 'none'; return; }
    el.bars.style.display = 'block';
    el.a.dataset.l = labelA; el.b.dataset.l = labelB;
    el.a.firstElementChild.style.width = `${clamp(a, 0, 1) * 100}%`;
    el.b.style.display = b === null ? 'none' : 'block';
    if (b !== null) { el.b.firstElementChild.style.width = `${clamp(b, 0, 1) * 100}%`; el.b.classList.toggle('warn', !!warn); }
  },
  // Points at the next thing to do: label beside it on screen, arrow at the edge when it isn't.
  // x and y are 0..1 of the 4:3 picture; angle is null when the target is in view.
  guide(text, x, y, angle) {
    if (!text) { el.guide.style.display = 'none'; return; }
    const vh = innerHeight, w = Math.min(innerWidth, vh * 4 / 3), h = w * 3 / 4;
    el.guide.style.display = 'block';
    el.guide.style.left = `${x * 100}%`;
    el.guide.style.top = `${(vh - h) / 2 + y * h}px`;
    el.guideArrow.style.display = angle === null ? 'none' : 'inline-block';
    if (angle !== null) el.guideArrow.style.transform = `rotate(${angle}rad)`;
    if (el.guideText.textContent !== text) el.guideText.textContent = text;
  },

  periRead(t) { if (el.periRead.textContent !== t) el.periRead.textContent = t; },
  sightRead(t) { if (el.read.textContent !== t) el.read.textContent = t; },
  hurt() { hurtV = 1; },
  fade(v) { el.fade.style.opacity = v; },

  notebook(show) {
    el.nb.style.display = show ? 'block' : 'none';
    if (!show) return;
    el.nb.style.whiteSpace = 'pre'; el.nb.style.maxWidth = 'none';
    const t = G.tank, p = G.player;
    const crew = CREW.map((c) => `  ${isFired(c.id) ? '--- ' + c.full + ' ---' : c.full}`).join('\n');
    el.nb.textContent = `FIELD NOTEBOOK - CPL. W. DUNN\n\n`
      + `HULL ${Math.round(t.hull)}%   FUEL ${Math.round(t.fuel)}%   BATTERY ${Math.round(t.batt)}%\n`
      + `YOU ${Math.round(p.hp)}%   PISTOL ${p.ammo ? 'LOADED' : 'EMPTY'} + ${p.mags} ROUNDS   TORCH ${Math.round(p.torch)}%\n`
      + `ROOF MORTAR ${p.tubeLoaded ? 'LOADED' : 'EMPTY'}, ${p.charges} CHARGES   FLARES ${p.flares}   CIGARETTES ${p.cigs}\n\n`
      + `THE ROUNDS\n${crew}`;
  },

  letter(title, text) {
    el.nb.style.display = 'block';
    el.nb.style.whiteSpace = 'pre-wrap';
    el.nb.style.maxWidth = '60ch';
    el.nb.textContent = `${title.toUpperCase()}\n\n${text}\n\n[E] PUT IT DOWN`;
  },

  screen(html, { dark = false, onClick = null } = {}) {
    el.screen.className = dark ? 'dark' : '';
    el.screen.innerHTML = html;
    el.screen.onclick = onClick;
  },
  hideScreen() { el.screen.className = 'hidden'; el.screen.innerHTML = ''; el.screen.onclick = null; },
  screenEl() { return el.screen; },

  update(dt) {
    if (ccT > 0) { ccT -= dt; if (ccT <= 0) el.cc.textContent = ''; }
    hurtV = Math.max(0, hurtV - dt * 1.6);
    el.hurt.style.opacity = Math.max(hurtV, G.player.hp < 35 ? 0.35 + Math.sin(G.t * 3) * 0.1 : 0);
    tickT -= dt;
    if (tickT > 0) return;
    tickT = 0.25;
    const min = 47 + Math.floor(G.t / 60);
    const hh = 11 + Math.floor(min / 60), mm = String(min % 60).padStart(2, '0'), ss = String(Math.floor(G.t) % 60).padStart(2, '0');
    el.tl.textContent = `PLAY ▶\nSP   REEL ${G.reel + 1}`;
    el.tr.textContent = `PM ${hh > 12 ? hh - 12 : hh}:${mm}:${ss}\nNOV.13 1944`;
    const tank = G.tank;
    const flags = [];
    if (tank?.hull < 40) flags.push('HULL DAMAGE');
    if (tank?.fuel < 10) flags.push('FUEL LOW');
    if (tank?.batt < 15) flags.push('BATTERY LOW');
    if (G.player.hp < 40) flags.push('WOUNDED');
    const note = Input.capture && !Input.locked && Input.blocked ?'NO MOUSE CAPTURE IN THIS WINDOW.\nOPEN IN CHROME OR EDGE.\n' : '';
    el.bl.textContent = `${note}${flags.join('  ')}${flags.length ? '\n' : ''}TAB: NOTEBOOK`;
  },
};
