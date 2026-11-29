// Brühwerk 2 — technisches Datenblatt für ein Teil, inkl. Maßansicht (SVG). Keine externen Bibliotheken.
// Nutzung: const docs = mountDocs({ registry, viewer, container }); docs.show(partIdOderPart); docs.hide();
// Styles: site/ui/docs.css (Klassen .docs-*), zusammen mit site/style.css (.panel-head, .panel-body, .icon-btn).

import * as THREE from '../vendor/three.module.js';
import { werkstoff } from '../core/materials.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const nf = (v, d = 1) => Number(v || 0).toLocaleString('de-DE', { maximumFractionDigits: d });
const nfFix = (v, d = 1) => Number(v || 0).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });

const ICON_CLOSE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/**
 * Orthografische Ansichten in Teilkoordinaten (dims = [X, Y, Z]).
 * pr(x, y, z) -> [u, v]: u nach rechts, v nach oben (Bildschirmkoordinaten).
 * Vorne: sieht von +Z auf das Teil (rechts = +X).
 * Oben:  sieht von +Y herab (rechts = +X, oben im Bild = -Z, Vorderseite unten).
 * Seite: sieht von +X (rechts = -Z).
 */
const VIEWS = [
  { id: 'vorne', title: 'Vorne', pr: (x, y) => [x, y], w: (d) => d[0], h: (d) => d[1], label: 'B × H' },
  { id: 'oben', title: 'Oben', pr: (x, y, z) => [x, -z], w: (d) => d[0], h: (d) => d[2], label: 'B × T' },
  { id: 'seite', title: 'Seite', pr: (x, y, z) => [-z, y], w: (d) => d[2], h: (d) => d[1], label: 'T × H' },
];

/** true, wenn o zu einer nicht höchsten LOD-Stufe gehört (wird übersprungen) */
function altLod(o, stop) {
  let c = o, p = o.parent;
  while (p && p !== stop) {
    if (p.isLOD && p.levels && p.levels[0] && p.levels[0].object !== c) return true;
    c = p; p = p.parent;
  }
  return false;
}

/** Eckpunkte aller Meshes des Teils in Teilkoordinaten, flach [x,y,z,...], gesampelt auf ~cap Punkte */
function localPoints(part, cap = 24000) {
  const obj = part.object;
  if (!obj) return [];
  part.node.updateWorldMatrix(true, true);
  obj.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  const meshes = [];
  obj.traverse((o) => { if (o.isMesh && !o.userData.isCap && o.geometry && !altLod(o, obj)) meshes.push(o); });

  let total = 0;
  for (const m of meshes) total += (m.geometry.attributes.position ? m.geometry.attributes.position.count : 0) * (m.isInstancedMesh ? Math.min(m.count, 50) : 1);
  const stride = Math.max(1, Math.ceil(total / cap));

  const out = [];
  const M = new THREE.Matrix4(), I = new THREE.Matrix4(), T = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const m of meshes) {
    const pos = m.geometry.attributes.position;
    if (!pos) continue;
    M.multiplyMatrices(inv, m.matrixWorld);
    const n = m.isInstancedMesh ? Math.min(m.count, 50) : 1;
    for (let k = 0; k < n; k++) {
      if (m.isInstancedMesh) { m.getMatrixAt(k, I); T.multiplyMatrices(M, I); } else T.copy(M);
      for (let i = 0; i < pos.count; i += stride) {
        v.fromBufferAttribute(pos, i).applyMatrix4(T);
        out.push(v.x, v.y, v.z);
      }
    }
  }
  return out;
}

/** Konvexe Hülle (Andrew/Monotone-Chain) einer 2D-Punktmenge */
function hull(points) {
  const pts = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** SVG einer Ansicht: Umriss (Hülle), Bounding-Box gestrichelt, Maßlinien unten und rechts in mm */
function viewSvg(view, flat, dims) {
  const poly = [];
  for (let i = 0; i < flat.length; i += 3) poly.push(view.pr(flat[i], flat[i + 1], flat[i + 2]));
  const hp = hull(poly);
  const f = (n) => (Math.round(n * 100) / 100).toString();
  const W = view.w(dims), H = view.h(dims);

  if (!hp.length) return `<p class="docs-note">Keine Geometrie.</p>`;

  // Bounds im Bild (u rechts, v oben) -> SVG-Koordinaten: sx = u, sy = -v
  let x0 = Infinity, x1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [u, v] of hp) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  const top = -v1, bot = -v0, left = x0, right = x1;
  const s = Math.max(W, H, 1);
  const fs = s * 0.072, d = s * 0.1, g = s * 0.035, t = s * 0.022;
  const mL = s * 0.1, mT = s * 0.1, mR = s * 0.45, mB = s * 0.3;
  const vb = [left - mL, top - mT, (right - left) + mL + mR, (bot - top) + mT + mB];

  const pathD = hp.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(-p[1])}`).join('') + 'Z';
  const slash = (x, y) => `M${f(x - t)} ${f(y + t)}L${f(x + t)} ${f(y - t)}`;

  // Horizontale Maßlinie (unten), Breite = W
  const yd = bot + d;
  const hDim = `M${f(left)} ${f(bot + g)}V${f(yd + g)}M${f(right)} ${f(bot + g)}V${f(yd + g)}M${f(left)} ${f(yd)}H${f(right)}` +
    slash(left, yd) + slash(right, yd);
  // Vertikale Maßlinie (rechts), Höhe = H
  const xd = right + d;
  const vDim = `M${f(right + g)} ${f(top)}H${f(xd + g)}M${f(right + g)} ${f(bot)}H${f(xd + g)}M${f(xd)} ${f(top)}V${f(bot)}` +
    slash(xd, top) + slash(xd, bot);

  return `<svg viewBox="${vb.map(f).join(' ')}" role="img" aria-label="${esc(view.title)}, ${nf(W)} mm × ${nf(H)} mm">
    <rect class="bbox" x="${f(left)}" y="${f(top)}" width="${f(right - left)}" height="${f(bot - top)}"/>
    <path class="hull" d="${pathD}"/>
    <path class="dimln" d="${hDim}"/>
    <path class="dimln" d="${vDim}"/>
    <text x="${f((left + right) / 2)}" y="${f(yd + fs * 1.1)}" font-size="${f(fs)}" text-anchor="middle">${nf(W)} mm</text>
    <text x="${f(xd + fs * 0.6)}" y="${f((top + bot) / 2 + fs * 0.35)}" font-size="${f(fs)}" text-anchor="start">${nf(H)} mm</text>
  </svg>`;
}

/**
 * Teile, die das gezeigte Teil berühren (Normteile = Nummer 9xx/900-xxx oder norm gesetzt).
 * Zuordnung anhand der Bounding-Boxen im aktuellen Zustand (Explosion/Montage beachten).
 */
function relatedNorms(registry, part, limit = 60) {
  if (!part.object) return { list: [], more: 0 };
  const box = new THREE.Box3().setFromObject(part.object).expandByScalar(0.0015); // Welt in m (Viewer skaliert mm → m): 1,5 mm Toleranz
  const list = [];
  for (const n of registry.parts) {
    if (n === part || !n.object) continue;
    if (!(n.norm || /^9\d\d(-\d{3,})?$/.test(String(n.number)))) continue;
    const b = new THREE.Box3().setFromObject(n.object);
    if (!b.isEmpty() && box.intersectsBox(b)) list.push(n);
  }
  list.sort((a, b) => (a.number < b.number ? -1 : a.number > b.number ? 1 : 0));
  return { list: list.slice(0, limit), more: Math.max(0, list.length - limit) };
}

/**
 * @returns {{ show(partIdOderPart: string|object): void, hide(): void }}
 */
export function mountDocs({ registry, viewer, container } = {}) {
  if (!registry) throw new Error('mountDocs: registry fehlt');
  const host = container || document.body;

  const root = document.createElement('aside');
  root.className = 'docs-panel';
  root.hidden = true;
  root.setAttribute('aria-label', 'Technisches Datenblatt');
  root.innerHTML = `
    <div class="panel-head"><span>Datenblatt</span><button type="button" class="icon-btn sm" data-act="close" aria-label="Schließen">${ICON_CLOSE}</button></div>
    <div class="panel-body docs-body"></div>`;
  host.appendChild(root);
  const body = root.querySelector('.docs-body');

  function render(part) {
    const asm = part.asm || {};
    const row = registry.bom().find((r) => r.parts.includes(part));
    const qty = row ? row.qty : part.quantity;
    const dims = part.dims();
    const vol = part.volume();
    const mass = part.mass();
    const dens = part.density();
    const known = !part.material || !!werkstoff(part.material);

    const steps = registry.steps();
    const k = steps.indexOf(part.step);
    const stepTxt = k >= 0 ? `${k + 1} von ${steps.length} <span class="muted">(Reihenfolge ${nf(part.step, 1)})</span>` : '–';

    // Maßansicht: Geometrie einmal sammeln, je Ansicht projizieren
    const flat = localPoints(part);
    const views = VIEWS.map((v) => `
      <figure class="docs-view">
        ${viewSvg(v, flat, dims)}
        <figcaption>${esc(v.title)} · ${esc(v.label)}</figcaption>
      </figure>`).join('');

    const norms = relatedNorms(registry, part);
    const normHtml = norms.list.length
      ? `<ul class="docs-norms">${norms.list.map((n) => `
          <li><button type="button" data-norm="${esc(n.id)}">
            <span>${esc(n.name)}${n.spec ? ` <span class="muted">${esc(n.spec)}</span>` : ''}</span>
            <span class="n">${esc(n.number)}</span></button></li>`).join('')}</ul>
         ${norms.more ? `<p class="docs-note">… und ${norms.more} weitere</p>` : ''}`
      : '<p class="docs-note">Keine Normteile in Berührung erkannt.</p>';

    body.innerHTML = `
      <section class="docs-sec docs-head">
        <div class="docs-num">${esc(part.number)}</div>
        <h3 class="docs-title">${esc(part.name)}</h3>
        <div class="docs-asm">Baugruppe ${esc(asm.number)} · ${esc(asm.name)}</div>
      </section>

      <section class="docs-sec">
        <h4>Stammdaten</h4>
        <dl class="docs-dl">
          <dt>Werkstoff</dt>
          <dd>${esc(part.material) || '–'}${known ? '' : '<span class="docs-warn">nicht in der Tabelle, Schätzwert</span>'}</dd>
          <dt>Dichte</dt><dd>${nfFix(dens, 2)} g/cm³</dd>
          <dt>Spezifikation</dt><dd>${esc(part.spec) || '–'}</dd>
          ${part.norm ? `<dt>Norm</dt><dd>${esc(part.norm)}</dd>` : ''}
          <dt>Maße B×H×T</dt><dd>${dims[0] || dims[1] || dims[2] ? `${nf(dims[0])} × ${nf(dims[1])} × ${nf(dims[2])} mm` : '–'}</dd>
          <dt>Volumen</dt><dd>${nfFix(vol / 1000, 2)} cm³</dd>
          <dt>Masse</dt><dd>${nfFix(mass, 1)} g je Stück</dd>
          <dt>Menge</dt><dd>${qty} Stück</dd>
          <dt>Montageschritt</dt><dd>${stepTxt}</dd>
        </dl>
      </section>

      <section class="docs-sec">
        <h4>Maßansicht</h4>
        <div class="docs-views">${views}</div>
        <p class="docs-note">Teilkoordinaten in mm. Umriss als konvexe Hülle vereinfacht.</p>
      </section>

      <section class="docs-sec">
        <h4>Zugehörige Normteile (${norms.list.length + norms.more})</h4>
        ${normHtml}
      </section>`;
  }

  function show(ref) {
    const part = typeof ref === 'string' ? registry.getPart(ref) : ref;
    if (!part) { hide(); return; }
    render(part);
    body.scrollTop = 0;
    root.hidden = false;
  }

  function hide() {
    root.hidden = true;
    body.innerHTML = '';
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-act="close"]')) { hide(); return; }
    const b = e.target.closest('[data-norm]');
    if (!b) return;
    const p = registry.getPart(b.dataset.norm);
    if (!p) return;
    if (viewer && typeof viewer.select === 'function') viewer.select(p);
    show(p);
  });

  return { show, hide };
}

export default mountDocs;
