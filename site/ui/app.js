// Brühwerk 2 — App: lädt Baugruppen, koppelt die Simulation, baut Baum, Bedienung, Datenblatt, Telemetrie, Werkzeugleiste
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';
import { Viewer } from '../core/viewer.js';
import { createSimulation, RECIPES } from '../sim/physics.js';
import { mountBom, aliasText } from './bom.js';
import { mountDocs } from './docs.js';

/** Ladereihenfolge (fest → deterministische Normteil-Nummern) */
export const ASSEMBLIES = ['housing', 'water', 'thermal', 'brewgroup', 'grinder', 'milk', 'electronics', 'front'];

const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nf = (x, d = 1) => (Number.isFinite(x) ? x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Mobil-/Tablet-Layout (Tab-Leiste + Bottom-Sheet) unterhalb von 900 px Breite */
const MOBILE = '(max-width: 899px)';
const isMobile = () => matchMedia(MOBILE).matches;

// ---------------------------------------------------------------- Icons (inline SVG)
const P = {
  tree: '<path d="M3 4h10M3 8h10M3 12h6"/>',
  panel: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M10 3v10"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  caret: '<path d="M6 4l4 4-4 4"/>',
  eye: '<path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.8"/>',
  eyeOff: '<path d="M2 2l12 12M6.3 4c.5-.2 1.1-.3 1.7-.3 4.1 0 6.5 4.3 6.5 4.3s-.6 1.2-1.8 2.4M10.3 11.9c-.7.4-1.4.6-2.3.6C3.9 12.5 1.5 8 1.5 8s.8-1.5 2.3-2.8"/>',
  play: '<path d="M5 3.5v9l7-4.5z"/>',
  pause: '<path d="M5.5 3.5v9M10.5 3.5v9"/>',
  next: '<path d="M4 3.5v9l6-4.5zM12 3.5v9"/>',
  back: '<path d="M12 3.5v9l-6-4.5zM4 3.5v9"/>',
  stop: '<rect x="4" y="4" width="8" height="8" rx="1"/>',
  reset: '<path d="M3 8a5 5 0 1 0 1.5-3.5M3 3v2.5h2.5"/>',
  flip: '<path d="M8 2v12M3 5l-1.5 3L3 11M13 5l1.5 3L13 11"/>',
  all: '<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>',
  focus: '<path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3"/><circle cx="8" cy="8" r="2"/>',
  list: '<path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><circle cx="2.6" cy="4" r=".6"/><circle cx="2.6" cy="8" r=".6"/><circle cx="2.6" cy="12" r=".6"/>',
  power: '<path d="M8 2v5.5"/><path d="M4.6 4.4a5 5 0 1 0 6.8 0"/>',
  cube: '<path d="M8 1.8l5.5 3v6.4L8 14.2l-5.5-3V4.8z"/><path d="M2.5 4.8L8 7.8l5.5-3M8 7.8v6.4"/>',
  wrench: '<path d="M10.2 2.2a3.2 3.2 0 0 0-3.6 4.3L2.4 10.7a1.3 1.3 0 0 0 1.9 1.9l4.2-4.2a3.2 3.2 0 0 0 4.3-3.6l-1.9 1.9-1.6-.5-.5-1.6z"/>',
  chart: '<path d="M2 13.5h12"/><path d="M2.5 11l3-4 3 2.5 4.5-6"/>',
  arrowLeft: '<path d="M13 8H3M7 4L3 8l4 4"/>',
  // Rezept-Piktogramme
  espresso: '<path d="M4.5 7h6v2.5a3 3 0 0 1-6 0z"/><path d="M10.5 8h1a1.2 1.2 0 0 1 0 2.4h-1.2"/><path d="M3.5 13.5h8"/>',
  lungo: '<path d="M4 4.5h7v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M11 6.5h1.2a1.6 1.6 0 0 1 0 3.2H11"/>',
  cappuccino: '<path d="M3.5 7h8v2.2a4 4 0 0 1-8 0z"/><path d="M3.8 7c.8-1.6 2.2-2.4 3.7-2.4S10.4 5.4 11.2 7"/><path d="M11.5 8h.9a1.2 1.2 0 0 1 0 2.4h-1.1"/>',
  latte: '<path d="M5 2.5h6l-.8 11H5.8z"/><path d="M5.3 6.5h5.4M5.6 10h4.8"/>',
  milkfoam: '<path d="M5 6h6l-.6 7.5H5.6z"/><path d="M4.6 6c0-1.6 1.2-2.6 2-2.1.4-1 1.7-1.2 2.4-.3.9-.4 2.3.4 2.4 2.4"/>',
  hotwater: '<path d="M8 2.5c2.2 3 3.6 4.9 3.6 6.8a3.6 3.6 0 0 1-7.2 0c0-1.9 1.4-3.8 3.6-6.8z"/><path d="M6.4 10.2a1.6 1.6 0 0 0 1.6 1.4"/>',
  rinse: '<path d="M3 5.5c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0 2.4-1 3 0"/><path d="M3 9c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0 2.4-1 3 0"/><path d="M3 12.5c1.2-1 2.4-1 3.6 0s2.4 1 3.6 0 2.4-1 3 0"/>',
};
const icon = (n) => `<svg class="i" viewBox="0 0 16 16" aria-hidden="true">${P[n]}</svg>`;

// ---------------------------------------------------------------- Simulation / Kontext
/** Simulation (site/sim/physics.js). Der Zustand ist ein festes Objekt, das sim.step() fortschreibt. */
const sim = createSimulation();
// Ruhezustand vor dem ersten Bild: eingeschaltet, aufgeheizt, Tank/Bohnen/Milch voll → „Bereit“
for (let i = 0; i < 240 && sim.state.phase !== 'Bereit'; i++) sim.step(0.5);
/** Simulationszustand (Zustandsvertrag spec/KONZEPT.md) – wird an update(state, dt) jeder Baugruppe übergeben */
export const state = sim.state;

const app = $('#app');
const viewer = new Viewer($('#viewport'), { showPorts: params.has('ports'), showZones: params.has('zones') });
if (params.has('lod')) viewer.setLodBias(+params.get('lod') || 1);
if (params.has('quality')) viewer.setQuality(params.get('quality')); // 'high' = echte Transmission (Glas/SAN/Silikon)
const ctx = { THREE, kit, mat, norm, registry, viewer, params, state, sim, MM: 0.001 };
const loaded = []; // { name, api, asm }
const failures = [];

window.bw = { viewer, registry, kit, mat, norm, state, sim, THREE, loaded, ui: {} };

// ---------------------------------------------------------------- Laden
async function availableModules(names) {
  // Lokal (python -m http.server o. ä.): Verzeichnisliste lesen, damit fehlende Dateien keine 404 erzeugen
  const h = location.hostname;
  const local = h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost');
  if (!local) return { names, known: false };
  try {
    const r = await fetch('assemblies/', { cache: 'no-store' });
    if (!r.ok) return { names, known: false };
    const html = await r.text();
    return { names: names.filter((n) => html.includes(`"${n}.js"`) || html.includes(`>${n}.js<`)), known: true };
  } catch { return { names, known: false }; }
}

async function loadAll() {
  const names = params.get('only') ? params.get('only').split(',').map((s) => s.trim()).filter(Boolean) : ASSEMBLIES.slice();
  const av = await availableModules(names);
  for (const name of av.names) {
    setLoading(`Baugruppe „${name}“ …`);
    let mod;
    try { mod = await import(`../assemblies/${name}.js`); }
    catch (e) { if (av.known) { failures.push(name); console.error(`[Brühwerk] ${name}.js konnte nicht geladen werden:`, e); } continue; }
    if (typeof mod.build !== 'function') { failures.push(name); console.error(`[Brühwerk] ${name}.js exportiert keine build(ctx)-Funktion`); continue; }
    registry.current = null;
    try {
      const api = (await mod.build(ctx)) || {};
      const asm = registry.current;
      if (asm) asm.api = api;
      if (api.ports) for (const [n, p] of Object.entries(api.ports)) if (!registry.hasPort(n)) registry.port(n, p, { asm: asm || undefined });
      loaded.push({ name, api, asm });
    } catch (e) { failures.push(name); console.error(`[Brühwerk] build() von ${name}.js fehlgeschlagen:`, e); }
  }
  // Phase 2: connect(ctx) – alle Ports aller Baugruppen sind jetzt bekannt
  for (const L of loaded) {
    if (typeof L.api.connect !== 'function') continue;
    registry.current = L.asm || null;
    try { await L.api.connect(ctx); } catch (e) { failures.push(L.name + '.connect'); console.error(`[Brühwerk] connect() von ${L.name}.js fehlgeschlagen:`, e); }
  }
  registry.current = null;
  const pend = registry.pendingPorts();
  if (pend.length) console.info('[Brühwerk] offene whenPorts-Anfragen (Ports fehlen):', pend);
  registry.finalized = true;
}

function setLoading(t) { const e = $('#loading-text'); if (e) e.textContent = t; }

// ---------------------------------------------------------------- Panels
function setupPanels() {
  $('#btn-tree').innerHTML = icon('tree');
  $('#btn-insp').innerHTML = icon('panel');
  $('#btn-bom').innerHTML = `${icon('list')}<span class="lbl">Stückliste</span>`;
  document.querySelectorAll('[data-close]').forEach((b) => { b.innerHTML = icon('close'); b.onclick = () => togglePanel(b.dataset.close === 'tree' ? 'tree-open' : 'insp-open', false); });
  $('#btn-tree').onclick = () => togglePanel('tree-open');
  $('#btn-insp').onclick = () => togglePanel('insp-open');
  const mobile = matchMedia(MOBILE);
  if (mobile.matches) app.classList.remove('tree-open', 'insp-open');
  mobile.addEventListener('change', (e) => { if (e.matches) app.classList.remove('tree-open', 'insp-open'); syncPanelButtons(); applyLayout(); updateInsets(); });
  addEventListener('resize', updateInsets);
  document.querySelectorAll('.tab').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); });

  const tel = $('#telemetry');
  // Telemetrie: Desktop mit genügend Höhe offen, sonst eingeklappt
  if (!mobile.matches && innerHeight >= 1000) tel.classList.remove('collapsed');
  const tt = $('#telemetry-toggle');
  tt.innerHTML = `<span class="caret">${icon('caret')}</span>Telemetrie`;
  tt.setAttribute('aria-expanded', String(!tel.classList.contains('collapsed')));
  tt.onclick = () => {
    tel.classList.toggle('collapsed');
    tt.setAttribute('aria-expanded', String(!tel.classList.contains('collapsed')));
    telemetry.dirty = true;
  };
  syncPanelButtons();
  updateInsets();
  requestAnimationFrame(() => requestAnimationFrame(() => app.classList.remove('no-anim')));
}
function syncPanelButtons() {
  $('#btn-tree').setAttribute('aria-pressed', String(app.classList.contains('tree-open')));
  $('#btn-insp').setAttribute('aria-pressed', String(app.classList.contains('insp-open')));
}
function togglePanel(cls, force) {
  const on = force ?? !app.classList.contains(cls);
  if (on && isMobile()) app.classList.remove(cls === 'tree-open' ? 'insp-open' : 'tree-open');
  app.classList.toggle(cls, on);
  syncPanelButtons();
  updateInsets();
}
function updateInsets() {
  const mobile = isMobile();
  const left = !mobile && app.classList.contains('tree-open') ? $('#tree').offsetWidth + 10 : 0;
  const right = !mobile && app.classList.contains('insp-open') ? $('#inspector').offsetWidth + 10 : 0;
  // Mobil: oben die Statusanzeige, unten das geöffnete Bottom-Sheet freihalten
  let top = 0, bottom = 0;
  if (mobile) {
    const pl = $('#sim-pill');
    top = pl ? pl.offsetTop + pl.offsetHeight + 4 : 0;
    const S = $('#sheet');
    if (sheet.open && S) bottom = Math.min(S.offsetHeight, $('#stage').clientHeight - top - 80);
  }
  const wasHome = isHome();
  viewer.setInsets({ left, right, top, bottom });
  const st = $('#stage');
  st.style.setProperty('--inset-l', left + 'px');
  st.style.setProperty('--inset-r', right + 'px');
  st.style.setProperty('--inset-b', bottom + 'px');
  // Übersicht (Kamera noch in der Grundstellung) im freien Bereich neu rahmen
  if (mobile && wasHome && viewer.modelBox) fitHome(true);
}
let activeTab = 'controls';
function setTab(t) {
  activeTab = t;
  document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)));
  $('#controls-body').hidden = t !== 'controls';
  $('#docs-tab').hidden = t !== 'docs';
}
/** Bedienpanel zeigen (z. B. Klick auf die Statusanzeige) */
function showControls() { if (isMobile()) { openSheet('coffee'); return; } setTab('controls'); togglePanel('insp-open', true); }

// ---------------------------------------------------------------- Baum
const treeState = { open: new Set(), rows: new Map() };
function buildTree() {
  const body = $('#tree-body');
  body.innerHTML = '';
  treeState.rows.clear();
  const asms = registry.assemblies.slice().sort((a, b) => a.order - b.order || String(a.number).localeCompare(String(b.number)));
  if (!asms.length) { body.appendChild(el('div', 'tree-empty', 'Keine Baugruppen geladen.')); }
  for (const a of asms) {
    const groups = new Map();
    for (const p of a.parts) { const k = p.number + '|' + p.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
    const box = el('div', 'asm');
    box.dataset.id = a.id;
    if (treeState.open.has(a.id) || asms.length === 1) box.classList.add('open');
    const row = el('div', 'asm-row', `<span class="caret">${icon('caret')}</span><span class="num">${esc(a.number)}</span><span class="name">${esc(a.name)}</span><span class="count">${a.parts.length}</span>`);
    const eye = el('button', 'eye', icon(a.visible ? 'eye' : 'eyeOff'));
    eye.title = 'Baugruppe ein-/ausblenden';
    eye.onclick = (e) => { e.stopPropagation(); viewer.setAssemblyVisible(a.id, !a.visible); eye.innerHTML = icon(a.visible ? 'eye' : 'eyeOff'); box.classList.toggle('hidden-asm', !a.visible); };
    row.appendChild(eye);
    row.onclick = () => { box.classList.toggle('open'); box.classList.contains('open') ? treeState.open.add(a.id) : treeState.open.delete(a.id); };
    row.ondblclick = () => viewer.focus(a);
    hoverHighlight(row, a.parts);
    const list = el('div', 'asm-parts');
    const sorted = [...groups.values()].sort((x, y) => (x[0].norm ? 1 : 0) - (y[0].norm ? 1 : 0) || x[0].number.localeCompare(y[0].number, 'de', { numeric: true }));
    for (const g of sorted) {
      const p0 = g[0];
      const r = el('div', 'prow' + (p0.norm ? ' norm' : ''), `<span class="num">${esc(p0.number)}</span><span class="name">${esc(p0.name)}</span>${g.length > 1 ? `<span class="qty">×${g.length}</span>` : ''}`);
      r.title = p0.name + (p0.spec ? ' — ' + p0.spec : '');
      r.dataset.search = (p0.number + ' ' + p0.name + ' ' + p0.material + ' ' + p0.spec + ' ' + aliasText(p0.name, p0.spec)).toLowerCase();
      let cyc = 0;
      r.onclick = () => { const p = g.includes(viewer.selected) ? g[(g.indexOf(viewer.selected) + 1) % g.length] : g[cyc++ % g.length]; viewer.select(p); };
      r.ondblclick = () => viewer.focus(viewer.selected || p0);
      hoverHighlight(r, g);
      for (const p of g) treeState.rows.set(p.id, r);
      list.appendChild(r);
    }
    box.append(row, list);
    body.appendChild(box);
  }
  const n = registry.parts.length, pos = registry.bom().length;
  $('#tree-foot').textContent = `${registry.assemblies.length} Baugruppen · ${pos} Positionen · ${n} Teile · ${nf(registry.totalMass() / 1000, 2)} kg`;
}
/** Hervorheben nur mit echter Maus (Touch würde die Hervorhebung „kleben“ lassen) */
function hoverHighlight(node, parts) {
  node.onpointerenter = (e) => { if (e.pointerType === 'mouse') viewer.highlight(parts); };
  node.onpointerleave = (e) => { if (e.pointerType === 'mouse') viewer.highlight([]); };
}
function filterTree(q) {
  q = q.trim().toLowerCase();
  document.querySelectorAll('#tree-body .asm').forEach((box) => {
    let any = false;
    box.querySelectorAll('.prow').forEach((r) => { const hit = !q || r.dataset.search.includes(q); r.style.display = hit ? '' : 'none'; any ||= hit; });
    box.style.display = any || !q ? '' : 'none';
    if (q) box.classList.toggle('open', any);
    else box.classList.toggle('open', treeState.open.has(box.dataset.id));
  });
}
function markTreeSelection(part) {
  document.querySelectorAll('.prow.sel').forEach((r) => r.classList.remove('sel'));
  if (!part) return;
  const r = treeState.rows.get(part.id);
  if (!r) return;
  r.classList.add('sel');
  const box = r.closest('.asm');
  if (!box.classList.contains('open')) { box.classList.add('open'); treeState.open.add(box.dataset.id); }
  r.scrollIntoView({ block: 'nearest' });
}

// ---------------------------------------------------------------- Datenblatt (Tab „Datenblatt“: Aktionen + mountDocs)
let docs = null;
function renderInspector(part) {
  const body = $('#inspector-body');
  if (!part) {
    if (docs) docs.hide();
    const tri = viewer.stats.triangles;
    body.innerHTML = `
      <div class="insp-title"><span class="num">Modell</span><h2>Brühwerk 2</h2></div>
      <dl class="props">
        <dt>Baugruppen</dt><dd>${registry.assemblies.length}</dd>
        <dt>Positionen</dt><dd>${registry.bom().length}</dd>
        <dt>Teile</dt><dd>${registry.parts.length}</dd>
        <dt>Masse</dt><dd>${nf(registry.totalMass() / 1000, 3)} kg</dd>
        <dt>Dreiecke</dt><dd class="mono" id="insp-tri">${tri ? tri.toLocaleString('de-DE') : '–'}</dd>
      </dl>
      <div class="insp-hint">Teil in der 3D-Ansicht, im Baum oder in der Stückliste anklicken → Datenblatt mit Maßansicht.<br>
        Klick: auswählen · Doppelklick: fokussieren<br>
        <kbd>I</kbd> isolieren · <kbd>B</kbd> Baugruppe · <kbd>G</kbd> Geist · <kbd>H</kbd> ausblenden · <kbd>Esc</kbd> zurück<br>
        <kbd>1</kbd> vorne · <kbd>3</kbd> rechts · <kbd>7</kbd> oben · <kbd>0</kbd> Standard</div>`;
    return;
  }
  body.innerHTML = `
    <div class="insp-actions">
      <button class="tbtn" data-a="focus">${icon('focus')}Fokus</button>
      <button class="tbtn" data-a="iso">Isolieren</button>
      <button class="tbtn" data-a="asm">Baugruppe</button>
      <button class="tbtn" data-a="hide">Ausblenden</button>
    </div>`;
  body.querySelector('[data-a=focus]').onclick = () => viewer.focus(part);
  body.querySelector('[data-a=iso]').onclick = () => viewer.isolate('part', { part });
  body.querySelector('[data-a=asm]').onclick = () => viewer.isolate('assembly', { part });
  body.querySelector('[data-a=hide]').onclick = () => hidePart(part);
  if (docs) {
    try { docs.show(part); } catch (e) { console.error('[Brühwerk] Datenblatt fehlgeschlagen:', e); }
  }
}
function hidePart(part) {
  viewer.setPartVisible(part, false);
  const r = treeState.rows.get(part.id); if (r) r.classList.add('hidden-part');
  viewer.select(null);
}

// ---------------------------------------------------------------- Werkzeugleiste
const sec = { axis: null };
function setupToolbar() {
  const ex = $('#explode');
  ex.oninput = () => { viewer.setExplode(ex.value / 100); $('#explode-val').textContent = ex.value + ' %'; };

  const slider = $('#section'), flip = $('#section-flip');
  flip.innerHTML = icon('flip');
  const syncSection = () => {
    document.querySelectorAll('.axis').forEach((b) => b.setAttribute('aria-pressed', String(viewer.section[b.dataset.axis].enabled)));
    const a = sec.axis, s = a && viewer.section[a];
    slider.disabled = flip.disabled = !(s && s.enabled);
    if (s) {
      const [lo, hi] = viewer.sectionRange(a);
      slider.min = lo; slider.max = hi; slider.value = s.value;
      $('#section-val').textContent = s.enabled ? `${a.toUpperCase()} ${Math.round(s.value)} mm` : '–';
      flip.setAttribute('aria-pressed', String(s.flip));
    } else $('#section-val').textContent = '–';
  };
  document.querySelectorAll('.axis').forEach((b) => {
    b.onclick = () => {
      const a = b.dataset.axis, s = viewer.section[a];
      if (!s.enabled) {
        if (!s._init) { const [lo, hi] = viewer.sectionRange(a); s.value = Math.round((lo + hi) / 2); s._init = true; }
        viewer.setSection(a, { enabled: true }); sec.axis = a;
      } else if (sec.axis !== a) sec.axis = a;
      else { viewer.setSection(a, { enabled: false }); sec.axis = ['x', 'y', 'z'].find((k) => viewer.section[k].enabled) || null; }
      syncSection();
    };
  });
  slider.oninput = () => { if (sec.axis) { viewer.setSection(sec.axis, { value: +slider.value }); syncSection(); } };
  flip.onclick = () => { if (sec.axis) { viewer.setSection(sec.axis, { flip: !viewer.section[sec.axis].flip }); syncSection(); } };

  $('#m-stop').innerHTML = icon('stop'); $('#m-back').innerHTML = icon('back'); $('#m-next').innerHTML = icon('next'); $('#m-play').innerHTML = icon('play');
  $('#m-play').onclick = () => (viewer.montage.playing ? viewer.montagePause() : viewer.montagePlay());
  $('#m-next').onclick = () => viewer.montageStep(1);
  $('#m-back').onclick = () => viewer.montageStep(-1);
  $('#m-stop').onclick = () => viewer.montageStop();
  viewer.on('montage', (s) => {
    $('#m-play').innerHTML = icon(s.playing ? 'pause' : 'play');
    $('#m-play').setAttribute('aria-label', s.playing ? 'Pause' : 'Abspielen');
    $('#m-val').textContent = s.active ? `${s.index}/${s.total}` : '–';
    const bn = $('#montage-banner');
    bn.hidden = !s.active;
    if (s.active) bn.innerHTML = s.index ? `<b>${s.index}/${s.total}</b>${esc(s.label)}` : `<b>0/${s.total}</b>Montage startet`;
  });

  $('#v-reset').innerHTML = icon('reset'); $('#v-all').innerHTML = icon('all');
  $('#v-reset').onclick = () => resetCamera();
  $('#v-trester').onclick = () => showTrester();
  document.querySelectorAll('[data-preset]').forEach((b) => { b.onclick = () => viewPreset(b.dataset.preset); });
  $('#v-iso-part').onclick = () => toggleIso('part');
  $('#v-iso-asm').onclick = () => toggleIso('assembly');
  $('#v-ghost').onclick = () => viewer.setGhost(!viewer.iso.ghost);
  $('#v-all').onclick = resetAll;
  viewer.on('isolate', (I) => {
    $('#v-iso-part').setAttribute('aria-pressed', String(I.mode === 'part'));
    $('#v-iso-asm').setAttribute('aria-pressed', String(I.mode === 'assembly'));
    $('#v-ghost').setAttribute('aria-pressed', String(I.ghost));
  });
  bw.ui.syncSection = syncSection;
}
function toggleIso(mode) {
  if (viewer.iso.mode === mode) viewer.isolate(null);
  else if (viewer.selected) viewer.isolate(mode);
}
function resetAll() {
  viewer.isolate(null);
  viewer.showAll();
  document.querySelectorAll('.prow.hidden-part').forEach((r) => r.classList.remove('hidden-part'));
  document.querySelectorAll('.asm.hidden-asm').forEach((b) => { b.classList.remove('hidden-asm'); const e = b.querySelector('.eye'); if (e) e.innerHTML = icon('eye'); });
}

function setupKeys() {
  addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'escape' && sheet.open) { closeSheet(); return; }
    if (k === 'escape') { if (viewer.iso.mode) viewer.isolate(null); else if (viewer.selected) viewer.select(null); else resetAll(); }
    else if (k === 'f' && viewer.selected) viewer.focus(viewer.selected);
    else if (k === 'i') toggleIso('part');
    else if (k === 'b') toggleIso('assembly');
    else if (k === 'g') viewer.setGhost(!viewer.iso.ghost);
    else if (k === 'h' && viewer.selected) hidePart(viewer.selected);
    else if (k === '1') viewPreset('front');
    else if (k === '3') viewPreset('right');
    else if (k === '7') viewPreset('top');
    else if (k === '9') viewPreset('back');
    else if (k === '0') resetCamera();
    else if (k === ' ' && viewer.montage.active) { e.preventDefault(); viewer.montage.playing ? viewer.montagePause() : viewer.montagePlay(); }
    else return;
  });
}

// ---------------------------------------------------------------- Bedienung (Rezepte, Parameter, Wartung)
const RECIPE_ORDER = ['espresso', 'lungo', 'cappuccino', 'latte', 'milkfoam', 'hotwater', 'rinse'];
const PARAM_DEF = {
  grind: { label: 'Mahlgrad', min: 1, max: 9, step: 1, unit: '', d: 0, hint: '1 fein · 9 grob' },
  dose: { label: 'Dosis', min: 5, max: 16, step: 0.5, unit: 'g', d: 1 },
  temp: { label: 'Temperatur', min: 80, max: 98, step: 1, unit: '°C', d: 0 },
  water: { label: 'Menge', min: 10, max: 300, step: 5, unit: 'ml', d: 0 },
  milk: { label: 'Milchmenge', min: 20, max: 300, step: 10, unit: 'ml', d: 0 },
  spout: { label: 'Auslaufhöhe', min: 70, max: 140, step: 1, unit: 'mm', d: 0 },
};
const ui = {
  recipe: 'espresso',
  vals: {},        // je Rezept: { dose, temp, water, milk }
  speed: 1,
  els: {},
  last: {},        // zuletzt geschriebene Texte (DOM nur bei Änderung anfassen)
};
function recipeDefaults(id) {
  const r = RECIPES[id];
  return { dose: r.dose ?? sim.settings.dose, temp: r.temp ?? sim.settings.temp, water: r.water ?? sim.settings.target, milk: r.milk ?? sim.settings.milk };
}
for (const id of RECIPE_ORDER) ui.vals[id] = recipeDefaults(id);
/** Welche Parameter wirken auf das Rezept */
function relevant(id) {
  const o = RECIPES[id].order;
  const coffee = o.includes('coffee');
  return {
    grind: coffee, dose: coffee, spout: true,
    temp: coffee || o.includes('rinse') || o.includes('hotwater'),
    water: coffee || o.includes('hotwater') || o.includes('rinse'),
    milk: o.includes('milk'),
  };
}
function tileSub(id) {
  const v = ui.vals[id], o = RECIPES[id].order;
  const parts = [];
  if (o.includes('coffee')) parts.push(`${nf(v.water, 0)} ml`);
  if (o.includes('milk')) parts.push(`${nf(v.milk, 0)} ml Milch`);
  if (o.includes('hotwater') || o.includes('rinse')) parts.push(`${nf(v.water, 0)} ml`);
  return parts.join(' · ');
}
const setText = (key, node, txt) => { if (ui.last[key] !== txt) { ui.last[key] = txt; node.textContent = txt; } };

function buildControls() {
  const body = $('#controls-body');
  body.innerHTML = `
    <section class="cs status-card" id="c-status">
      <div class="sc-top">
        <span class="sc-dot"></span>
        <span class="sc-phase" id="c-phase">–</span>
        <button class="power" id="c-power" aria-pressed="true" title="Maschine ein-/ausschalten">${icon('power')}<span>Ein</span></button>
      </div>
      <div class="sc-msg" id="c-msg">–</div>
      <div class="sc-bar"><i id="c-bar"></i></div>
      <div class="sc-foot">
        <span id="c-cup">Tasse leer</span>
        <span class="seg speed" role="group" aria-label="Simulationstempo">
          <button class="tbtn" data-speed="1" aria-pressed="true">1×</button><button class="tbtn" data-speed="2" aria-pressed="false">2×</button><button class="tbtn" data-speed="4" aria-pressed="false">4×</button>
        </span>
      </div>
    </section>

    <section class="cs" id="c-sec-recipe">
      <h3>Rezept</h3>
      <div class="tiles" id="c-tiles" role="radiogroup" aria-label="Rezept wählen">
        ${RECIPE_ORDER.map((id) => `<button class="tile" role="radio" data-r="${id}" aria-checked="false">${icon(id)}<b>${esc(RECIPES[id].name)}</b><small data-sub="${id}"></small></button>`).join('')}
      </div>
      <button class="start" id="c-start"><span class="st-ic">${icon('play')}</span><span id="c-start-lbl">Start</span></button>
    </section>

    <section class="cs" id="c-sec-params">
      <h3>Parameter <button class="link" id="c-defaults" title="Werte des Rezepts zurücksetzen">Standard</button></h3>
      <div class="params" id="c-params">
        ${Object.entries(PARAM_DEF).map(([k, p]) => `
          <label class="param" data-p="${k}">
            <span class="pl">${p.label}${p.hint ? `<small>${p.hint}</small>` : ''}</span>
            <input type="range" min="${p.min}" max="${p.max}" step="${p.step}" aria-label="${p.label}">
            <output></output>
          </label>`).join('')}
      </div>
    </section>

    <section class="cs" id="c-sec-maint">
      <h3>Wartung</h3>
      <div class="levels" id="c-levels">
        ${[
          ['tank', 'Wassertank', 'Auffüllen'], ['beans', 'Bohnen', 'Auffüllen'], ['milk', 'Milch', 'Auffüllen'],
          ['tray', 'Abtropfschale', 'Leeren'], ['trester', 'Tresterbehälter', 'Leeren'],
        ].map(([k, n, a]) => `
          <div class="lvl" data-l="${k}">
            <span class="ln">${n}${k === 'trester' ? '<small>Kaffeesatz, Front rechts unten</small>' : ''}</span><span class="lv" data-v></span>
            <span class="lacts">${k === 'trester' ? '<button class="tbtn sm" data-show="trester" title="Tresterbehälter herausziehen und zeigen">Zeigen</button>' : ''}<button class="tbtn sm" data-act="${k}">${a}</button></span>
            <span class="lb"><i></i></span>
          </div>`).join('')}
      </div>
      <div class="toggles">
        <button class="tbtn" data-tog="door" aria-pressed="false">Servicetür <b>zu</b></button>
        <button class="tbtn" data-tog="tray" aria-pressed="false">Schale <b>drin</b></button>
        <button class="tbtn" data-tog="group" aria-pressed="false">Brühgruppe <b>drin</b></button>
        <button class="tbtn" data-tog="cup">Tasse entnehmen</button>
      </div>
    </section>`;

  const E = ui.els;
  E.status = $('#c-status'); E.phase = $('#c-phase'); E.msg = $('#c-msg'); E.bar = $('#c-bar'); E.cup = $('#c-cup');
  E.power = $('#c-power'); E.start = $('#c-start'); E.startLbl = $('#c-start-lbl'); E.startIc = E.start.querySelector('.st-ic');
  E.tiles = [...body.querySelectorAll('.tile')];
  E.params = Object.fromEntries([...body.querySelectorAll('.param')].map((l) => [l.dataset.p, { row: l, input: l.querySelector('input'), out: l.querySelector('output') }]));
  E.levels = Object.fromEntries([...body.querySelectorAll('.lvl')].map((l) => [l.dataset.l, { row: l, v: l.querySelector('[data-v]'), bar: l.querySelector('.lb i'), btn: l.querySelector('[data-act]'), show: l.querySelector('[data-show]') }]));
  E.toggles = Object.fromEntries([...body.querySelectorAll('[data-tog]')].map((b) => [b.dataset.tog, b]));

  E.power.onclick = () => sim.setPower(!state.powered);
  body.querySelectorAll('[data-speed]').forEach((b) => {
    b.onclick = () => { ui.speed = +b.dataset.speed; body.querySelectorAll('[data-speed]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); };
  });
  E.tiles.forEach((t) => { t.onclick = () => selectRecipe(t.dataset.r); t.ondblclick = () => { selectRecipe(t.dataset.r); if (!state.active) startRecipe(); }; });
  E.start.onclick = () => (state.active ? sim.stop() : startRecipe());
  $('#c-defaults').onclick = () => { ui.vals[ui.recipe] = recipeDefaults(ui.recipe); syncParams(); };

  for (const [k, P] of Object.entries(E.params)) {
    P.input.oninput = () => {
      const v = +P.input.value;
      if (k === 'grind') sim.settings.grind = v;
      else if (k === 'spout') sim.maintenance.setSpoutHeight(v);
      else {
        ui.vals[ui.recipe][k] = v;
        if (k === 'temp' && RECIPES[ui.recipe].order.includes('coffee')) sim.settings.temp = v; // Bereitschaftstemperatur
      }
      P.out.textContent = fmtParam(k, v);
      if (k !== 'grind' && k !== 'spout') syncTiles();
    };
  }
  const M = sim.maintenance;
  E.levels.tank.btn.onclick = () => M.refillTank();
  E.levels.beans.btn.onclick = () => M.refillBeans();
  E.levels.milk.btn.onclick = () => M.refillMilk();
  E.levels.tray.btn.onclick = () => M.emptyTray();
  E.levels.trester.btn.onclick = () => emptyTrester();
  E.levels.trester.show.onclick = () => (state.tresterInserted !== false ? showTrester() : M.setTrester(true));
  E.toggles.door.onclick = () => M.setDoor(!state.doorOpen);
  E.toggles.tray.onclick = () => M.setTray(!state.trayInserted);
  E.toggles.group.onclick = () => M.setGroup(!state.groupInserted);
  E.toggles.cup.onclick = () => M.serveCup();

  selectRecipe(ui.recipe);
  updateControls(true);
}
function fmtParam(k, v) { const p = PARAM_DEF[k]; return `${nf(v, p.d)}${p.unit ? ' ' + p.unit : ''}`; }
function selectRecipe(id) {
  ui.recipe = id;
  if (RECIPES[id].order.includes('coffee')) sim.settings.temp = ui.vals[id].temp;
  syncTiles();
  syncParams();
}
function syncTiles() {
  for (const t of ui.els.tiles) {
    const id = t.dataset.r;
    t.setAttribute('aria-checked', String(id === ui.recipe));
    t.querySelector('small').textContent = tileSub(id);
  }
}
function syncParams() {
  const rel = relevant(ui.recipe), v = ui.vals[ui.recipe];
  const cur = { ...v, grind: sim.settings.grind, spout: sim.settings.spoutHeight };
  for (const [k, P] of Object.entries(ui.els.params)) {
    if (k === 'water') P.input.max = RECIPES[ui.recipe].order.includes('hotwater') ? 400 : 300;
    P.input.value = cur[k];
    P.out.textContent = fmtParam(k, +P.input.value);
    P.input.disabled = !rel[k];
    P.row.classList.toggle('off', !rel[k]);
  }
  syncTiles();
}
function startRecipe() {
  const id = ui.recipe, v = ui.vals[id];
  const ok = sim.start({ id, dose: v.dose, temp: v.temp, water: v.water, milk: v.milk });
  if (!ok) flash(ui.els.status);
}
function flash(node) { node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash'); }

/** Fortschritt der laufenden Stufe (0–1) oder null = unbestimmt */
function progress() {
  const s = state;
  if (!s.active) return s.phase === 'Fertig' ? 1 : 0;
  const r = RECIPES[s.recipe] ? ui.vals[s.recipe] : null;
  if (!r) return null;
  if (s.phase === 'Vorbrühen' || s.phase === 'Extraktion') return clamp(s.coffeeVolume / r.water, 0, 1);
  if (s.phase === 'Milchschaum') return clamp(s.milkDrawn / r.milk, 0, 1);
  if (s.phase === 'Heißwasser') return clamp(s.cupVolume / r.water, 0, 1);
  if (s.phase === 'Mahlen') return clamp(s.puck, 0, 1);
  if (s.phase === 'Dampf') return clamp((s.steamTemp - 100) / 26, 0, 1);
  return null;
}
function phaseKind() {
  const s = state;
  if (!s.powered) return 'off';
  if (s.phase === 'Fehler') return 'err';
  if (s.active) return 'run';
  if (s.phase === 'Fertig') return 'done';
  if (s.phase === 'Bereit') return 'ready';
  return 'wait';
}
const FAULT_TARGET = { 'Wasser nachfüllen': 'tank', 'Bohnen nachfüllen': 'beans', 'Milch nachfüllen': 'milk', 'Schale leeren': 'tray', 'Trester leeren': 'trester' };
const FAULT_TOGGLE = { 'Servicetür offen': 'door', 'Abtropfschale fehlt': 'tray', 'Brühgruppe fehlt': 'group' };
const FAULT_SHOW = { 'Tresterbehälter fehlt': 'trester' }; // Störung → „Einschieben“-Knopf hervorheben

function updateControls(force) {
  const s = state, E = ui.els;
  if (!E.phase) return;
  const kind = phaseKind();
  if (force || ui.last.kind !== kind) {
    ui.last.kind = kind;
    E.status.dataset.kind = kind;
    pill.root.dataset.kind = kind;
  }
  setText('phase', E.phase, s.phase || '–');
  setText('msg', E.msg, s.message && s.message !== s.phase ? s.message : (s.phase === 'Bereit' ? 'Rezept wählen und starten' : ''));
  const pr = progress();
  const bw_ = pr == null ? 'ind' : (pr * 100).toFixed(1) + '%';
  if (ui.last.bar !== bw_) {
    ui.last.bar = bw_;
    E.bar.parentNode.classList.toggle('ind', pr == null);
    E.bar.style.width = pr == null ? '' : bw_;
    pill.bar.parentNode.classList.toggle('ind', pr == null);
    pill.bar.style.width = pr == null ? '' : bw_;
  }
  const vol = s.cupVolume + s.milkFoam;
  setText('cup', E.cup, vol > 0.5 ? `Tasse ${nf(s.cupVolume, 0)} ml${s.milkFoam > 1 ? ` + ${nf(s.milkFoam, 0)} ml Schaum` : ''}` : 'Tasse leer');
  // Ein/Aus
  const pw = String(!!s.powered);
  if (ui.last.pw !== pw) { ui.last.pw = pw; E.power.setAttribute('aria-pressed', pw); E.power.querySelector('span').textContent = s.powered ? 'Ein' : 'Aus'; }
  // Start/Stopp
  const runId = s.active ? s.recipe : null;
  const sk = `${runId}|${ui.recipe}|${s.powered}`;
  if (force || ui.last.start !== sk) {
    ui.last.start = sk;
    E.start.classList.toggle('stop', !!runId);
    E.start.disabled = !s.powered;
    E.startIc.innerHTML = icon(runId ? 'stop' : 'play');
    E.startLbl.textContent = runId ? `${RECIPES[runId]?.name ?? 'Bezug'} stoppen` : `${RECIPES[ui.recipe].name} starten`;
    for (const t of E.tiles) t.classList.toggle('running', t.dataset.r === runId);
  }
  // Füllstände
  const lv = {
    tank: [s.tankLevel, `${nf(s.tankMl, 0)} ml`], beans: [s.beanLevel, `${nf(s.beansG, 0)} g`], milk: [s.milkLevel, `${nf(s.milkMl, 0)} ml`],
    tray: [s.trayLevel, `${nf(s.trayMl, 0)} ml`], trester: [s.tresterCount / 12, `${s.tresterCount} / 12 Pucks`],
  };
  const fault = s.phase === 'Fehler' ? s.message : '';
  let warnAny = false;
  for (const [k, [f, txt]] of Object.entries(lv)) {
    const L = E.levels[k];
    setText('lv' + k, L.v, txt);
    const w = (clamp(f || 0, 0, 1) * 100).toFixed(1) + '%';
    if (ui.last['lb' + k] !== w) { ui.last['lb' + k] = w; L.bar.style.width = w; }
    const full = k === 'tray' || k === 'trester' ? f > 0.8 : f < 0.15;
    L.row.classList.toggle('warn', full);
    L.btn.classList.toggle('primary', FAULT_TARGET[fault] === k);
    warnAny ||= full || FAULT_TARGET[fault] === k;
  }
  // Trester-Aktionen: nicht während eines Bezugs (Behälter ziehen = Not-Halt) und nicht doppelt
  const trIn = s.tresterInserted !== false;
  const tb = `${!!s.active}|${tresterJob.busy}|${trIn}|${fault}`;
  if (force || ui.last.tb !== tb) {
    ui.last.tb = tb;
    const off = !!s.active || tresterJob.busy;
    E.levels.trester.btn.disabled = E.levels.trester.show.disabled = off;
    // Behälter draußen: „Zeigen“ wird zu „Einschieben“ (auch während eines Bezugs erlaubt, nur nicht während „Leeren“)
    if (!trIn && !tresterJob.busy) E.levels.trester.show.disabled = false;
    E.levels.trester.show.textContent = trIn || tresterJob.busy ? 'Zeigen' : 'Einschieben';
    E.levels.trester.show.title = trIn ? 'Tresterbehälter herausziehen und zeigen' : 'Tresterbehälter wieder einschieben';
    E.levels.trester.show.classList.toggle('primary', FAULT_SHOW[fault] === 'trester');
    const vt = $('#v-trester'); if (vt) vt.disabled = off;
  }
  if (FAULT_TOGGLE[fault] || FAULT_SHOW[fault]) warnAny = true;
  const badge = document.querySelector('#tabbar .tb-badge');
  if (badge && badge.hidden === warnAny) badge.hidden = !warnAny;
  const tg = `${s.doorOpen}|${s.trayInserted}|${s.groupInserted}|${fault}|${s.active}`;
  if (force || ui.last.tg !== tg) {
    ui.last.tg = tg;
    const T = E.toggles;
    T.door.setAttribute('aria-pressed', String(!!s.doorOpen)); T.door.querySelector('b').textContent = s.doorOpen ? 'offen' : 'zu';
    T.tray.setAttribute('aria-pressed', String(!s.trayInserted)); T.tray.querySelector('b').textContent = s.trayInserted ? 'drin' : 'entnommen';
    T.group.setAttribute('aria-pressed', String(!s.groupInserted)); T.group.querySelector('b').textContent = s.groupInserted ? 'drin' : 'entnommen';
    for (const [k, b] of Object.entries(T)) b.classList.toggle('primary', FAULT_TOGGLE[fault] === k);
    T.cup.disabled = !!s.active;
  }
  // Statusanzeige im 3D-Bild
  setText('pph', pill.ph, s.phase || '');
  setText('pmsg', pill.msg, s.message && s.message !== s.phase ? s.message : (s.phase === 'Bereit' && isMobile() ? 'Tippen: Kaffee wählen' : ''));
}

// ---------------------------------------------------------------- Statusanzeige über der 3D-Ansicht
const pill = { root: $('#sim-pill') };
pill.ph = pill.root.querySelector('.ph'); pill.msg = pill.root.querySelector('.msg'); pill.bar = pill.root.querySelector('.bar i');
pill.root.onclick = showControls;
pill.root.title = 'Bedienung öffnen';

// ---------------------------------------------------------------- Telemetrie
const T_WINDOW = 40, T_RATE = 10, T_N = T_WINDOW * T_RATE;
const SERIES = [
  { key: 'pressure', label: 'Druck', unit: 'bar', max: 16, color: '#d97b38', d: 1 },
  { key: 'pumpFlow', label: 'Durchfluss', unit: 'ml/s', max: 12, color: '#6db3e8', d: 1 },
  { key: 'blockTemp', label: 'Block', unit: '°C', max: 160, color: '#e2696a', d: 0 },
];
const KPIS = [
  ['pressure', 'Druck', 'bar', 1], ['pumpFlow', 'Fluss', 'ml/s', 1], ['blockTemp', 'Kaffee', '°C', 1], ['steamTemp', 'Dampf', '°C', 0],
  ['cup', 'Tasse', 'ml', 0], ['milkTemp', 'Milch', '°C', 0], ['extraction', 'EY', '%', 1], ['tds', 'TDS', '%', 2],
  ['ratio', 'Verhältnis', '', 1], ['elapsed', 'Bezugszeit', 's', 1],
];
const LEDS = [
  ['pump', 'Pumpe'], ['heater', 'Heizung'], ['steamHeater', 'Dampfheizung'], ['valve3', '3/2-Ventil'], ['steamValve', 'Dampfventil'],
  ['milkValve', 'Milchventil'], ['drainValve', 'Drainage'], ['grinder', 'Mühle'], ['brewMotor', 'Brühmotor'], ['fan', 'Lüfter'],
];
const telemetry = {
  data: SERIES.map(() => new Float32Array(T_N)), head: 0, count: 0, lastT: -1, dirty: true,
  canvas: null, g: null, w: 0, h: 0, dpr: 1, kpi: {}, led: {},
};
function buildTelemetry() {
  const body = $('#telemetry-body');
  body.innerHTML = `
    <div class="tel-chart">
      <div class="tel-legend">${SERIES.map((s, i) => `<span style="--c:${s.color}"><i></i>${s.label} <b data-leg="${i}">–</b> ${s.unit}</span>`).join('')}<span class="tel-win">letzte ${T_WINDOW} s</span></div>
      <canvas id="tel-canvas" aria-label="Verlauf Druck, Durchfluss und Blocktemperatur der letzten ${T_WINDOW} Sekunden" role="img"></canvas>
    </div>
    <div class="tel-kpis">${KPIS.map(([k, l, u]) => `<div class="kpi"><span>${l}</span><b data-k="${k}">–</b><small>${u}</small></div>`).join('')}</div>
    <div class="tel-leds">${LEDS.map(([k, l]) => `<div class="led" data-led="${k}"><i></i>${l}</div>`).join('')}</div>`;
  telemetry.canvas = $('#tel-canvas');
  telemetry.g = telemetry.canvas.getContext('2d');
  telemetry.leg = [...body.querySelectorAll('[data-leg]')];
  body.querySelectorAll('[data-k]').forEach((n) => { telemetry.kpi[n.dataset.k] = n; });
  body.querySelectorAll('[data-led]').forEach((n) => { telemetry.led[n.dataset.led] = n; });
  new ResizeObserver(() => sizeChart()).observe(telemetry.canvas);
  sizeChart();
}
function sizeChart() {
  const c = telemetry.canvas, r = c.getBoundingClientRect();
  const dpr = Math.min(2, devicePixelRatio || 1);
  telemetry.w = r.width; telemetry.h = r.height; telemetry.dpr = dpr;
  if (r.width < 2 || r.height < 2) return;
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  telemetry.dirty = true;
}
function sampleTelemetry() {
  const T = telemetry, t = state.t;
  if (T.lastT < 0 || t < T.lastT) T.lastT = t - 1 / T_RATE;
  let n = 0;
  while (t - T.lastT >= 1 / T_RATE && n++ < T_N) {
    T.lastT += 1 / T_RATE;
    SERIES.forEach((s, i) => { T.data[i][T.head] = state[s.key] || 0; });
    T.head = (T.head + 1) % T_N; T.count = Math.min(T_N, T.count + 1);
    T.dirty = true;
  }
}
function drawChart() {
  const T = telemetry, g = T.g, W = T.w, H = T.h;
  if (!g || W < 2 || H < 2) return;
  T.dirty = false;
  g.setTransform(T.dpr, 0, 0, T.dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const fs = isMobile() ? 12 : 10; // mobil: Achsbeschriftung ≥ 12 px
  const padL = fs * 3, padR = fs * 3.4, padT = 6 + (fs - 10) / 2, padB = fs + 6;
  const cw = W - padL - padR, ch = H - padT - padB;
  g.font = `${fs}px ui-monospace, Consolas, monospace`;
  g.lineWidth = 1;
  // Raster: 4 Teilungen
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.beginPath();
  for (let i = 0; i <= 4; i++) { const y = Math.round(padT + ch * (i / 4)) + 0.5; g.moveTo(padL, y); g.lineTo(padL + cw, y); }
  for (let s = 0; s <= T_WINDOW; s += 10) { const x = Math.round(padL + cw * (s / T_WINDOW)) + 0.5; g.moveTo(x, padT); g.lineTo(x, padT + ch); }
  g.stroke();
  // Achsbeschriftung: links Druck, rechts Temperatur, unten Zeit
  g.textBaseline = 'middle';
  g.fillStyle = SERIES[0].color; g.textAlign = 'right';
  for (let i = 0; i <= 4; i++) g.fillText(String(Math.round(SERIES[0].max * (1 - i / 4))), padL - 5, padT + ch * (i / 4));
  g.fillStyle = SERIES[2].color; g.textAlign = 'left';
  for (let i = 0; i <= 4; i++) g.fillText(String(Math.round(SERIES[2].max * (1 - i / 4))), padL + cw + 5, padT + ch * (i / 4));
  g.fillStyle = '#5d636c'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let s = 0; s <= T_WINDOW; s += 10) g.fillText(s === T_WINDOW ? 'jetzt' : `−${T_WINDOW - s} s`, padL + cw * (s / T_WINDOW), H - 3);
  // Kurven
  const n = T.count;
  if (n > 1) {
    g.lineJoin = 'round';
    SERIES.forEach((s, si) => {
      const d = T.data[si];
      g.strokeStyle = s.color; g.lineWidth = 1.6;
      g.beginPath();
      for (let k = 0; k < n; k++) {
        const idx = (T.head - n + k + T_N) % T_N;
        const x = padL + cw * ((T_N - n + k) / (T_N - 1));
        const y = padT + ch * (1 - clamp(d[idx] / s.max, 0, 1));
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    });
  }
}
function updateTelemetry() {
  const s = state, T = telemetry;
  SERIES.forEach((se, i) => { const txt = nf(s[se.key] || 0, se.d); if (T.leg[i].textContent !== txt) T.leg[i].textContent = txt; });
  const v = {
    pressure: s.pressure, pumpFlow: s.pumpFlow, blockTemp: s.blockTemp, steamTemp: s.steamTemp,
    cup: s.cupVolume, milkTemp: s.milkTemp, extraction: s.extraction, tds: s.tds,
    ratio: s.brewRatio, elapsed: s.elapsed,
  };
  for (const [k, , , d] of KPIS) {
    const node = T.kpi[k]; if (!node) continue;
    let txt;
    if (k === 'ratio') txt = s.brewRatio > 0.05 ? `1 : ${nf(s.brewRatio, 1)}` : '–';
    else if (k === 'milkTemp') txt = s.milkTemp > 0.5 ? nf(s.milkTemp, d) : '–';
    else if ((k === 'extraction' || k === 'tds') && !(v[k] > 0)) txt = '–';
    else txt = nf(v[k] || 0, d);
    if (node.textContent !== txt) node.textContent = txt;
  }
  const A = s.actuators || {};
  for (const [k] of LEDS) {
    const node = T.led[k]; if (!node) continue;
    const on = !!A[k];
    if (node._on !== on) { node._on = on; node.classList.toggle('on', on); }
  }
  // Heizungen mit Tastgrad (Helligkeit)
  if (T.led.heater) T.led.heater.style.setProperty('--duty', (0.35 + 0.65 * (s.heaterDuty || 0)).toFixed(2));
  if (T.led.steamHeater) T.led.steamHeater.style.setProperty('--duty', (0.35 + 0.65 * (s.steamDuty || 0)).toFixed(2));
}

// ---------------------------------------------------------------- Kamera: Rahmen im sichtbaren Bereich
const HOME_DIR = [0.62, 0.42, 0.78];
const PRESET_DIR = { front: [0, 0.05, 1], back: [0, 0.05, -1], left: [-1, 0.05, 0], right: [1, 0.05, 0], top: [0, 1, 0.001], iso: HOME_DIR };
const cam = { home: null, homeDir: HOME_DIR }; // zuletzt angefahrene Übersichtsstellung (Kameraposition, Welt)
/**
 * Box so rahmen, dass alle 8 Ecken in den freien Bildbereich passen (Insets links/rechts/oben/unten).
 * Rechnet den nötigen Abstand eckengenau (enger als die Hüllkugel → auf schmalen Hochkant-Bildschirmen
 * deutlich größere Maschine) und übergibt ihn als margin an viewer.focus (Kugel-Rahmung).
 * @returns {THREE.Vector3|undefined} Ziel-Kameraposition
 */
function fitBox(box, dir, { margin = 1.04, animate = true } = {}) {
  if (!box || box.isEmpty()) return undefined;
  const c3 = viewer.camera, W = viewer._w || innerWidth, H = viewer._h || innerHeight, I = viewer.insets;
  const visW = Math.max(1, W - (I.left || 0) - (I.right || 0)), visH = Math.max(1, H - (I.top || 0) - (I.bottom || 0));
  const tv0 = Math.tan((c3.fov * Math.PI) / 360);
  const tv = tv0 * (visH / H), th = tv0 * (visW / H);
  const d = new THREE.Vector3(...dir).normalize();
  const up0 = Math.abs(d.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up0, d).normalize(), up = new THREE.Vector3().crossVectors(d, right);
  const c = box.getCenter(new THREE.Vector3()), o = new THREE.Vector3();
  let D = 0;
  for (let i = 0; i < 8; i++) {
    o.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
    const z = o.dot(d);
    D = Math.max(D, z + Math.abs(o.dot(right)) / th, z + Math.abs(o.dot(up)) / tv);
  }
  D *= margin;
  // viewer.focus: dist = r / sin(fov/2) · margin, fov = min(vertikal, horizontal) – Insets oben/unten kennt es nicht
  const r = box.getBoundingSphere(new THREE.Sphere()).radius;
  const vf = (c3.fov * Math.PI) / 180, hf = 2 * Math.atan(tv0 * (visW / H));
  const k = (D * Math.sin(Math.min(vf, hf) / 2)) / Math.max(1e-6, r);
  viewer.focus(box, { dir: d.toArray(), margin: k, animate });
  return c.clone().addScaledVector(d, D);
}
/** Übersicht: mobil eckengenau im freien Bereich, Desktop wie bisher */
function fitHome(animate = true) {
  if (!isMobile()) { cam.home = null; viewer.resetView(animate); return; }
  cam.home = fitBox(viewer.modelBox, cam.homeDir, { margin: 1.03, animate }) || null;
}
/** Kamera steht (oder fährt gerade) in der zuletzt gerahmten Übersicht */
function isHome() {
  if (!cam.home) return false;
  const p = viewer._camAnim ? viewer._camAnim.p1 : viewer.camera.position;
  return p.distanceTo(cam.home) < 1e-3;
}
function resetCamera() { cam.homeDir = HOME_DIR; fitHome(true); }
function viewPreset(name) {
  if (!isMobile()) { viewer.viewPreset(name); return; }
  cam.homeDir = PRESET_DIR[name] || HOME_DIR;
  fitHome(true);
}

// ---------------------------------------------------------------- Tresterbehälter (Kaffeesatz) finden / leeren
const TRESTER_NO = '814';
const TRESTER_PULL_MM = 255; // Auszugsweg des Tresterbehälters (assemblies/front.js TRESTER_PULL; Schale: TRAY_PULL 170)
const tresterJob = { busy: false };
/** Teil markieren, ohne Datenblatt/Sheet zu wechseln (Wartung bleibt sichtbar) */
function quietSelect(p) { ui.quiet = true; try { viewer.select(p); } finally { ui.quiet = false; } }
function tresterPart() { return registry.parts.find((p) => p.number === TRESTER_NO) || null; }
/** Box des Behälters – bei noch eingeschobenem Behälter schon um den Auszugsweg nach vorne versetzt */
function tresterBox(p, pulling) {
  const box = new THREE.Box3();
  p.node.updateWorldMatrix(true, true);
  p.node.traverseVisible((m) => {
    if (!m.isMesh || m.userData.isCap) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
  });
  if (box.isEmpty()) box.setFromObject(p.node);
  if (pulling) box.translate(new THREE.Vector3(0, 0, TRESTER_PULL_MM * 0.001));
  return box;
}
/** Kamera schräg von vorne rechts oben auf den Behälter, mit etwas Umfeld (Front, Schale) */
function frameTrester(p, pulling) { fitBox(tresterBox(p, pulling), [0.55, 0.5, 1], { margin: isMobile() ? 2.1 : 2.8, animate: true }); }
/** „Zeigen“: nur den Tresterbehälter herausziehen (Schale bleibt drin), Kamera auf den Behälter, markieren */
function showTrester() {
  const p = tresterPart();
  if (!p || state.active || tresterJob.busy) return false;
  const pulling = state.tresterInserted !== false;
  sim.maintenance.setTrester(false);
  if (viewer.iso.mode) viewer.isolate(null);
  if (!p.node.visible || !p.asm.visible) resetAll();
  quietSelect(p);
  frameTrester(p, pulling);
  updateControls(true);
  return true;
}
/** „Leeren“: nur den Behälter herausziehen, Trester leeren, nach ~1,5 s wieder einschieben (falls er vorher drin war) */
function emptyTrester() {
  if (state.active || tresterJob.busy) return;
  const p = tresterPart();
  if (!p) { sim.maintenance.emptyTrester(); return; }
  const wasIn = state.tresterInserted !== false;
  tresterJob.busy = true;
  sim.maintenance.setTrester(false);
  if (viewer.iso.mode) viewer.isolate(null);
  quietSelect(p);
  frameTrester(p, wasIn);
  setTimeout(() => sim.maintenance.emptyTrester(), wasIn ? 800 : 250);
  setTimeout(() => {
    if (wasIn && !state.active) sim.maintenance.setTrester(true);
    tresterJob.busy = false;
    updateControls(true);
  }, wasIn ? 2300 : 1750);
  updateControls(true);
}

// ---------------------------------------------------------------- Mobil: Tab-Leiste + Bottom-Sheet
const SHEET_TITLE = { coffee: 'Kaffee', view: 'Ansicht', parts: 'Teile', docs: 'Datenblatt', maint: 'Wartung', data: 'Telemetrie' };
const sheet = { open: null, moved: [], layout: null, drag: null, lastDrag: 0 };
const pane = (n) => document.querySelector(`.sheet-pane[data-pane="${n}"]`);
/** Knoten ins Sheet umhängen; ein Kommentar merkt sich die Desktop-Position */
function moveTo(node, target) {
  if (!node || !target) return;
  if (!node._bwMark) { node._bwMark = document.createComment('bw:' + (node.id || node.className)); node.parentNode.insertBefore(node._bwMark, node); sheet.moved.push(node); }
  target.appendChild(node);
}
function restoreAll() { for (const n of sheet.moved) n._bwMark.parentNode.insertBefore(n, n._bwMark); }

function setupSheet() {
  document.querySelectorAll('#tabbar .tb').forEach((b) => {
    const ic = b.querySelector('.tb-ic');
    ic.innerHTML = icon(ic.dataset.ic);
    b.onclick = () => {
      const n = b.dataset.sheet;
      const cur = sheet.open === 'docs' ? 'parts' : sheet.open;
      if (cur === n) closeSheet(); else openSheet(n);
    };
  });
  $('#sheet-close').innerHTML = icon('close');
  $('#sheet-back').innerHTML = icon('arrowLeft');
  $('#sheet-close').onclick = closeSheet;
  $('#sheet-back').onclick = () => openSheet('parts');
  $('#sheet-handle').onclick = () => { if (performance.now() - sheet.lastDrag > 300) closeSheet(); };
  // Ziehen am Griff/Kopf: nach unten wischen schließt, sonst federt das Sheet zurück
  const grip = $('#sheet-grip'), S = $('#sheet');
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('#sheet-close, #sheet-back')) return;
    sheet.drag = { y: e.clientY, t: performance.now(), dy: 0, id: e.pointerId, handle: !!e.target.closest('#sheet-handle') };
    try { grip.setPointerCapture(e.pointerId); } catch { /* ohne Capture weiter */ }
  });
  grip.addEventListener('pointermove', (e) => {
    const D = sheet.drag; if (!D || e.pointerId !== D.id) return;
    const dy = e.clientY - D.y;
    D.dy = dy > 0 ? dy : dy * 0.15;
    if (Math.abs(D.dy) > 4) { S.classList.add('dragging'); S.style.transform = `translateY(${D.dy}px)`; }
  });
  const end = (e) => {
    const D = sheet.drag; if (!D || e.pointerId !== D.id) return;
    sheet.drag = null;
    S.classList.remove('dragging'); S.style.transform = '';
    const v = D.dy / Math.max(1, performance.now() - D.t);
    sheet.lastDrag = performance.now(); // folgender click (Tastatur ausgenommen) wird ignoriert
    if (Math.abs(D.dy) <= 4) { if (D.handle && e.type === 'pointerup') closeSheet(); return; } // Tipp auf den Griff
    if (D.dy > Math.min(110, S.offsetHeight * 0.3) || (D.dy > 30 && v > 0.5)) closeSheet();
  };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  new ResizeObserver(() => { if (sheet.open) scheduleInsets(); }).observe(S);
}
let insetsRaf = 0;
function scheduleInsets() { cancelAnimationFrame(insetsRaf); insetsRaf = requestAnimationFrame(() => updateInsets()); }

function openSheet(name) {
  if (!isMobile()) return;
  const S = $('#sheet'), changed = sheet.open !== name;
  sheet.open = name;
  document.querySelectorAll('.sheet-pane').forEach((p) => { p.hidden = p.dataset.pane !== name; });
  const sel = viewer.selected;
  $('#sheet-title').textContent = name === 'docs' && sel ? `${sel.number} · ${sel.name}` : SHEET_TITLE[name];
  $('#sheet-back').hidden = name !== 'docs';
  $('#sheet-foot').hidden = name !== 'coffee';
  S.dataset.pane = name;
  const tab = name === 'docs' ? 'parts' : name;
  document.querySelectorAll('#tabbar .tb').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sheet === tab)));
  if (changed) $('#sheet-body').scrollTop = 0;
  S.classList.add('open');
  S.setAttribute('aria-hidden', 'false');
  if (name === 'data') { telemetry.dirty = true; updateTelemetry(); requestAnimationFrame(sizeChart); }
  if (name === 'parts' && sel) requestAnimationFrame(() => markTreeSelection(sel));
  scheduleInsets();
}
function closeSheet() {
  if (!sheet.open) return;
  sheet.open = null;
  const S = $('#sheet');
  S.classList.remove('open');
  S.setAttribute('aria-hidden', 'true');
  document.querySelectorAll('#tabbar .tb').forEach((b) => b.setAttribute('aria-pressed', 'false'));
  scheduleInsets();
}
/** Desktop ↔ Mobil: Bedienelemente zwischen Panels/Leisten und Sheet umhängen (eine Instanz, gleiche Handler) */
function applyLayout() {
  const m = isMobile();
  if (sheet.layout === m) return;
  sheet.layout = m;
  app.classList.toggle('mobile', m);
  if (m) {
    moveTo($('#c-sec-recipe'), pane('coffee'));
    moveTo($('#c-status'), pane('coffee'));
    moveTo($('#c-sec-params'), pane('coffee'));
    moveTo($('#c-start'), $('#sheet-foot'));
    moveTo($('#c-sec-maint'), pane('maint'));
    let tools = pane('parts').querySelector('.parts-tools');
    if (!tools) {
      tools = el('div', 'parts-tools');
      pane('parts').appendChild(tools);
      const b = el('button', 'tbtn', `${icon('list')}Stückliste`);
      b.id = 'm-bom';
      b.onclick = () => bw.ui.bom && bw.ui.bom.open();
      tools.appendChild(b);
    }
    moveTo($('#tree .search'), tools);
    tools.appendChild(tools.querySelector('#m-bom'));
    moveTo($('#tree-body'), pane('parts'));
    moveTo($('#tree-foot'), pane('parts'));
    moveTo($('#docs-tab'), pane('docs'));
    $('#docs-tab').hidden = false;
    document.querySelectorAll('#toolbar .tgroup').forEach((g) => moveTo(g, pane('view')));
    moveTo($('#telemetry-body'), pane('data'));
  } else {
    closeSheet();
    restoreAll();
    setTab(activeTab);
  }
  telemetry.dirty = true;
}
const telemetryVisible = () => (isMobile() ? sheet.open === 'data' : !$('#telemetry').classList.contains('collapsed'));

// ---------------------------------------------------------------- Start
async function main() {
  setupPanels();
  setupToolbar();
  setupKeys();
  buildControls();
  buildTelemetry();
  setupSheet();
  applyLayout();
  $('#tree-search').oninput = (e) => filterTree(e.target.value);
  await loadAll();
  viewer.setModel(registry);
  buildTree();
  docs = mountDocs({ registry, viewer, container: $('#docs-host') });
  const bom = mountBom({ registry, viewer, onShow: (r) => (r.number === TRESTER_NO ? showTrester() : false) });
  bw.ui.bom = bom;
  $('#btn-bom').onclick = () => bom.open();
  bom.refresh();
  renderInspector(null);
  viewer.on('select', (p) => {
    renderInspector(p);
    markTreeSelection(p);
    $('#v-iso-part').disabled = $('#v-iso-asm').disabled = !p;
    if (ui.quiet) return; // programmatische Markierung (z. B. Trester zeigen): Ansicht nicht wechseln
    if (isMobile()) {
      if (p) openSheet('docs');
      else if (sheet.open === 'docs') closeSheet();
    } else if (p) {
      setTab('docs');
      if (!app.classList.contains('insp-open')) togglePanel('insp-open', true);
    }
  });
  viewer.on('stats', (s) => {
    const st = $('#status');
    st.innerHTML = `${s.fps} fps · ${s.calls} Draws · ${(s.triangles / 1000).toFixed(0)}k Δ` + (failures.length ? ` · <span class="err">Fehler: ${esc(failures.join(', '))}</span>` : '');
    const t = $('#insp-tri'); if (t) t.textContent = s.triangles.toLocaleString('de-DE');
  });

  // Render-Schleife: Simulation → Baugruppen-Animation → (gedrosselt) Bedienung/Telemetrie
  let uiAcc = 1, telAcc = 1;
  viewer.onFrame((frameDt) => {
    if (document.hidden) return;                       // versteckter Tab: Simulation pausiert
    const dt = Math.min(frameDt, 0.05) * ui.speed;     // Sprünge (Ruckler, Tab-Wechsel) begrenzen
    try { sim.step(dt); } catch (e) { console.error('[Brühwerk] Simulation:', e); }
    for (const L of loaded) {
      if (typeof L.api.update !== 'function' || L.api._failed) continue;
      try { L.api.update(state, dt); } catch (e) { L.api._failed = true; console.error(`[Brühwerk] update() von ${L.name}.js fehlgeschlagen:`, e); }
    }
    sampleTelemetry();
    uiAcc += frameDt; telAcc += frameDt;
    if (uiAcc >= 0.1) { uiAcc = 0; updateControls(); }
    if (telemetryVisible()) {
      if (telAcc >= 0.1) { telAcc = 0; updateTelemetry(); }
      if (telemetry.dirty) drawChart();
    }
  });
  $('#empty').hidden = registry.parts.length > 0;
  updateInsets();
  fitHome(false);
  $('#loading').classList.add('done');
  setTimeout(() => $('#loading').remove(), 500);
  bw.ui = { ...bw.ui, telemetryBody: $('#telemetry-body'), controlsBody: $('#controls-body'), renderInspector, buildTree, bom, docs, setTab, showControls, openSheet, closeSheet, showTrester, emptyTrester, fitHome };
}
main();
