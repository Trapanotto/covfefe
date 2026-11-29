// Brühwerk 2 — Statisches Batching: ruhende Teil-Meshes je Baugruppe × Material zu wenigen Render-Meshes vereinen.
//
// Prinzip: Jedes geeignete Mesh (kein Normteil-LOD, kein InstancedMesh, ein Material, opak, ohne eigene
// onBeforeRender-Hooks) bekommt einen Eintrag. Pro Bild wird geprüft, ob es sich relativ zu seiner Baugruppe
// (asm.group) bewegt, die Sichtbarkeit/Geometrie/Material wechselt oder es geisterhaft dargestellt wird.
// Ruht es SETTLE Bilder lang, wandert es in den Batch (Baugruppe × Material × receiveShadow × renderOrder × Attribute;
// Materialien, die in einer Baugruppe nur einmal vorkommen, baugruppenübergreifend im Registry-Raum).
// Im Batch bleibt das Einzel-Mesh sichtbar, aber ohne Layer 0: Hauptbild, Schattenkarte, Kontaktschatten und
// Transmissions-Pass zeichnen den Batch, Picking (direktes raycast), Umriss (Layer 1/2), Schnittflächen
// (eigene Cap-Meshes) und Explode/Montage arbeiten unverändert auf den Einzelteilen.
// Bewegt sich ein Mitglied, wird der Batch sofort aufgelöst (Mitglieder wieder einzeln), später neu gebaut.
// Bewegungen, die nicht vom Viewer stammen (update()-Animationen), markieren das Mesh dauerhaft als dynamisch.
import * as THREE from '../vendor/three.module.js';

const TOL = 1e-5;
const sameM = (a, b) => {
  for (let i = 0; i < 16; i++) { const d = a[i] - b[i]; if (d > TOL * (1 + Math.abs(b[i])) || d < -TOL * (1 + Math.abs(b[i]))) return false; }
  return true;
};
const exactM = (a, b) => { for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false; return true; };
const noRaycast = () => {};

const TEX = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'lightMap', 'clearcoatNormalMap', 'displacementMap', 'specularIntensityMap'];
/** Attribute, die das Material tatsächlich braucht (uv nur bei Texturen, color nur bei vertexColors) */
function usedAttrs(g, m) {
  const out = ['position', 'normal'];
  if (TEX.some((k) => m[k])) out.push('uv');
  if (m.vertexColors) out.push('color');
  if (m.normalMap && g.attributes.tangent) out.push('tangent');
  return out;
}
function attrSig(g, names) {
  if (!names.every((n) => g.attributes[n])) return null;
  return names.map((n) => { const a = g.attributes[n]; return `${n}:${a.itemSize}:${a.normalized ? 1 : 0}:${(a.isInterleavedBufferAttribute ? 'I' : a.array.constructor.name)}`; }).join(',');
}

export class StaticBatcher {
  constructor(viewer) {
    this.v = viewer;
    this.enabled = true;
    this.settle = 20;        // Bilder Ruhe, bevor ein Mesh gebatcht wird
    this.minRebuildGap = 12; // Bilder zwischen zwei Neuaufbauten desselben Batches
    this.budgetMs = 8;       // Zeitbudget für Neuaufbauten je Bild
    this.root = new THREE.Group();
    this.root.name = 'static-batches';
    this.root.matrixAutoUpdate = false; this.root.matrixWorldAutoUpdate = false;
    viewer.scene.add(this.root);
    this.recs = []; this.batches = new Map(); this.frame = 0;
    this._inv = new THREE.Matrix4(); this._rel = new THREE.Matrix4(); this._nm = new THREE.Matrix3();
    this._v = new THREE.Vector3();
    this.info = { batches: 0, members: 0, dynamic: 0, candidates: 0, rebuilds: 0, lastRebuildMs: 0 };
  }

  /** Einträge neu erfassen (nach setModel / neuen Teilen). Löst alle Batches auf. */
  collect() {
    this.dissolveAll();
    const V = this.v, reg = V.registry, def = THREE.Object3D.prototype.onBeforeRender;
    const old = new Map(this.recs.map((r) => [r.mesh, r]));
    this.recs = [];
    if (!reg) return;
    const visit = (o, inLOD) => {
      if (o.userData.isCap) return;
      if (o.isLOD) inLOD = true;
      if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) {
        const part = reg.partById.get(o.userData.partId);
        const m = o.userData._orig || o.material;
        const g = o.geometry;
        const ok = part && m && !Array.isArray(m) && g && g.attributes.position && !(g.morphAttributes && Object.keys(g.morphAttributes).length)
          && (!m.transparent || m.depthWrite) && !(m.transmission > 0)
          && (o.onBeforeRender === def || o.onBeforeRender === V._tpBefore) && g.drawRange.start === 0 && g.drawRange.count === Infinity;
        const names = ok ? usedAttrs(g, m) : null;
        const sig = ok ? attrSig(g, names) : null;
        if (ok && sig) {
          const prev = old.get(o);
          const asm = part.asm;
          const rec = {
            mesh: o, part, asm, mat: m, geo: g, ver: this._ver(g), cast: o.castShadow, recv: o.receiveShadow,
            ro: o.userData._baseRO ?? (o.userData._orig ? 0 : o.renderOrder),
            sig, names, world: new Float64Array(o.matrixWorld.elements), rel: new Float64Array(16),
            stable: 0, batched: false, dynamic: prev ? prev.dynamic : false, inner: true, key: '',
          };
          // Schattenwurf ist kein Schlüssel: der Batch wirft Schatten, sobald ein Mitglied es tut (Kleinteile im Batch kosten keinen Draw-Call extra)
          rec.norm = inLOD;
          rec.mkey = `${inLOD ? 'N' : ''}${m.id}|${rec.recv ? 1 : 0}|${rec.ro > 0 ? rec.ro : 0}|${rec.sig}`;
          rec.key = `${asm.id}|${rec.mkey}`;
          rec.space = asm.group;
          this.recs.push(rec);
        }
      }
      for (const c of o.children) visit(c, inLOD);
    };
    V.modelRoot.updateMatrixWorld(true);
    visit(reg.root, false);
    // Materialien, die in einer Baugruppe nur einmal vorkommen: baugruppenübergreifend im Registry-Raum bündeln
    // (bei Baugruppen-Explosion wird dieser Batch neu aufgebaut, die Baugruppen-Batches nicht)
    const count = new Map();
    for (const r of this.recs) count.set(r.key, (count.get(r.key) || 0) + 1);
    for (const r of this.recs) {
      if (count.get(r.key) === 1) { r.key = `*|${r.mkey}`; r.space = reg.root; }
      this._relOf(r, r.rel);
    }
    this.info.candidates = this.recs.length;
  }

  _ver(g) { let v = g.id * 7; for (const k in g.attributes) v += g.attributes[k].version * 13; if (g.index) v += g.index.version * 17; return v; }
  _relOf(rec, out) {
    this._inv.copy(rec.space.matrixWorld).invert();
    this._rel.multiplyMatrices(this._inv, rec.mesh.matrixWorld);
    out.set(this._rel.elements);
    return out;
  }
  /** Sichtbarkeit Mesh → part.node (exklusive; von update() gesteuert) */
  _innerVis(o, stop) { while (o && o !== stop) { if (!o.visible) return false; o = o.parent; } return true; }
  /** Sichtbarkeit part.node → Wurzel (vom Viewer gesteuert: Ausblenden, Isolieren, Montage) */
  _outerVis(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }

  /**
   * Pro Bild nach scene.updateMatrixWorld(). viewerDriven = in diesem Bild hat der Viewer Lage/Sichtbarkeit
   * gesetzt (Explode, Montage, Isolieren …) → Änderungen machen ein Mesh nicht dauerhaft dynamisch.
   */
  update(viewerDriven) {
    this.frame++;
    const V = this.v;
    if (!this.enabled) { if (this.batches.size) this.dissolveAll(); this.info.batches = this.info.members = 0; return; }
    const touched = new Set();
    let dyn = 0;
    for (const r of this.recs) {
      if (r.dynamic) { dyn++; continue; }
      const o = r.mesh;
      let changed = false, byUpdate = false;
      const e = o.matrixWorld.elements;
      if (!exactM(e, r.world)) {
        r.world.set(e);
        const rel = this._relOf(r, this._tmpRel || (this._tmpRel = new Float64Array(16)));
        if (!sameM(rel, r.rel)) { r.rel.set(rel); changed = true; byUpdate = !viewerDriven; }
      }
      const inner = this._innerVis(o, r.part.node);
      if (inner !== r.inner) { r.inner = inner; changed = true; } // LOD-Umschaltung, Ein-/Ausblenden in update(): nicht dauerhaft dynamisch
      if (o.geometry !== r.geo || this._ver(o.geometry) !== r.ver) { r.geo = o.geometry; r.ver = this._ver(o.geometry); changed = true; byUpdate = true; }
      const ghost = !!r.part._ghost;
      if (!ghost && o.material !== r.mat) { changed = true; byUpdate = true; }
      if (!ghost && o.castShadow !== r.cast) { changed = true; byUpdate = true; }
      // Geist-Darstellung: eigener Batch je Raum mit dem Geist-Material (Isolieren mit Geist bleibt billig)
      const ck = ghost ? (o.material === V.ghostMat ? `G|${r.key[0] === '*' ? '*' : r.asm.id}` : null) : r.key;
      if (ck !== r.ck) { r.ck = ck; changed = true; }
      const ok = !!ck && inner && this._outerVis(r.part.node);
      if (byUpdate) {
        // update()-Animation: dauerhaft einzeln zeichnen
        r.dynamic = true; dyn++;
        // kleine bewegte Teile (z. B. Lüfterrad): Schattenkarte dafür nur gedrosselt neu (viewer._shadowSignature)
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        const sc = Math.hypot(r.rel[0], r.rel[1], r.rel[2]);
        o.userData._bwMinor = g.boundingSphere.radius * sc < 40;
        if (r.batched) touched.add(r.bkey);
        continue;
      }
      if (changed || !ok) r.stable = 0; else r.stable++;
      if (r.batched && (changed || !ok)) touched.add(r.bkey);
      else if (!r.batched && ok && r.stable >= this.settle) {
        const b = this.batches.get(r.ck);
        if (!b) this.batches.set(r.ck, { key: r.ck, mesh: null, members: [], pending: true, built: -1e9 });
        else if (b.lone !== r) b.pending = true;
      }
    }
    this.info.dynamic = dyn;
    for (const k of touched) this._dissolve(this.batches.get(k));
    // Neuaufbau (Zeitbudget)
    const t0 = performance.now();
    for (const b of this.batches.values()) {
      if (!b.pending || this.frame - b.built < this.minRebuildGap) continue;
      if (performance.now() - t0 > this.budgetMs) break;
      this._build(b);
    }
    // Batch-Lage = Baugruppe (asm.group), damit Baugruppen-Explosion den Batch ohne Neuaufbau mitnimmt
    let n = 0, mem = 0;
    for (const b of this.batches.values()) {
      if (!b.mesh) continue;
      b.mesh.matrixWorld.multiplyMatrices(b.space.matrixWorld, b.mesh.userData.offset);
      n++; mem += b.members.length;
    }
    this.info.batches = n; this.info.members = mem;
  }

  _build(b) {
    const t0 = performance.now();
    this._dissolve(b);
    b.pending = false; b.built = this.frame;
    const members = this.recs.filter((r) => r.ck === b.key && !r.dynamic && r.stable >= this.settle && !r.batched);
    b.lone = members.length === 1 ? members[0] : null;
    if (members.length < 2) return; // einzelnes Mesh: kein Gewinn
    const ghost = b.key.startsWith('G|');
    const first = members[0], g0 = first.mesh.geometry;
    let nV = 0, nI = 0;
    for (const r of members) { const g = r.mesh.geometry; nV += g.attributes.position.count; nI += g.index ? g.index.count : g.attributes.position.count; }
    const geo = new THREE.BufferGeometry();
    const names = ghost ? ['position', 'normal'] : first.names;
    const outs = {};
    for (const n of names) {
      const a = g0.attributes[n];
      const Ctor = ghost || a.isInterleavedBufferAttribute ? Float32Array : a.array.constructor;
      outs[n] = new Ctor(nV * a.itemSize);
    }
    const index = nV > 65535 ? new Uint32Array(nI) : new Uint16Array(nI);
    const M = new THREE.Matrix4(), N = this._nm, v = this._v;
    let vo = 0, io = 0;
    for (const r of members) {
      const g = r.mesh.geometry, cnt = g.attributes.position.count;
      M.fromArray(r.rel); N.getNormalMatrix(M);
      const flip = M.determinant() < 0;
      for (const n of names) {
        const a = g.attributes[n], out = outs[n], s = a.itemSize, base = vo * s;
        const plain = !a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array;
        if (n === 'position' && plain) {
          const A = a.array, e = M.elements;
          for (let i = 0, j = 0; i < cnt; i++, j += 3) {
            const x = A[j], y = A[j + 1], z = A[j + 2];
            out[base + j] = e[0] * x + e[4] * y + e[8] * z + e[12];
            out[base + j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
            out[base + j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          }
        } else if (n === 'normal' && plain) {
          const A = a.array, e = N.elements;
          for (let i = 0, j = 0; i < cnt; i++, j += 3) {
            const x = A[j], y = A[j + 1], z = A[j + 2];
            let nx = e[0] * x + e[3] * y + e[6] * z, ny = e[1] * x + e[4] * y + e[7] * z, nz = e[2] * x + e[5] * y + e[8] * z;
            const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
            out[base + j] = nx; out[base + j + 1] = ny; out[base + j + 2] = nz;
          }
        } else if (n === 'position') {
          for (let i = 0; i < cnt; i++) { v.fromBufferAttribute(a, i).applyMatrix4(M); out[base + i * 3] = v.x; out[base + i * 3 + 1] = v.y; out[base + i * 3 + 2] = v.z; }
        } else if (n === 'normal') {
          for (let i = 0; i < cnt; i++) { v.fromBufferAttribute(a, i).applyMatrix3(N).normalize(); out[base + i * 3] = v.x; out[base + i * 3 + 1] = v.y; out[base + i * 3 + 2] = v.z; }
        } else if (n === 'tangent') {
          for (let i = 0; i < cnt; i++) { v.fromBufferAttribute(a, i).transformDirection(M); const w = a.getW(i) * (flip ? -1 : 1); out[base + i * 4] = v.x; out[base + i * 4 + 1] = v.y; out[base + i * 4 + 2] = v.z; out[base + i * 4 + 3] = w; }
        } else if (!a.isInterleavedBufferAttribute && a.array.length >= cnt * s) {
          out.set(a.array.subarray(0, cnt * s), base);
        } else {
          for (let i = 0; i < cnt; i++) for (let c = 0; c < s; c++) out[base + i * s + c] = a.getComponent(i, c);
        }
      }
      const I = g.index;
      const tri = (I ? I.count : cnt);
      if (I && !flip && !I.isInterleavedBufferAttribute) {
        const A = I.array;
        for (let i = 0; i < tri; i++) index[io++] = A[i] + vo;
        vo += cnt; continue;
      }
      for (let i = 0; i < tri; i += 3) {
        const a0 = I ? I.getX(i) : i, a1 = I ? I.getX(i + 1) : i + 1, a2 = I ? I.getX(i + 2) : i + 2;
        index[io++] = a0 + vo;
        if (flip) { index[io++] = a2 + vo; index[io++] = a1 + vo; } else { index[io++] = a1 + vo; index[io++] = a2 + vo; }
      }
      vo += cnt;
    }
    for (const n of names) { const a = g0.attributes[n]; geo.setAttribute(n, new THREE.BufferAttribute(outs[n], a.itemSize, ghost ? false : a.normalized)); }
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingBox();
    // Geometrie um die Box-Mitte zentrieren: Objektlage = Mitte → richtige Sortierung (opak vorn→hinten, transparent hinten→vorn)
    const ctr = geo.boundingBox.getCenter(new THREE.Vector3());
    geo.translate(-ctr.x, -ctr.y, -ctr.z);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, ghost ? this.v.ghostMat : first.mat);
    mesh.userData.offset = new THREE.Matrix4().makeTranslation(ctr.x, ctr.y, ctr.z);
    mesh.name = `batch ${b.key.split('|')[0]} ${first.mat.name || first.mat.type} ×${members.length}`;
    mesh.castShadow = !ghost && members.some((r) => r.cast); mesh.receiveShadow = !ghost && first.recv;
    mesh.renderOrder = ghost ? 2 : first.ro > 0 ? first.ro : Math.min(0, ...members.map((r) => r.ro)); // große Teile zuerst (Early-Z)
    mesh.matrixAutoUpdate = false; mesh.matrixWorldAutoUpdate = false;
    mesh.matrixWorld.multiplyMatrices(first.space.matrixWorld, mesh.userData.offset);
    mesh.raycast = noRaycast;
    mesh.userData.isStaticBatch = true; mesh.userData.noOcc = true;
    if (this.v._tpBefore) { mesh.onBeforeRender = this.v._tpBefore; mesh.onAfterRender = this.v._tpAfter; }
    this.root.add(mesh);
    b.mesh = mesh; b.members = members; b.space = first.space;
    for (const r of members) { r.batched = true; r.bkey = b.key; r.mesh.layers.disable(0); }
    this.info.rebuilds++; this.info.lastRebuildMs = +(performance.now() - t0).toFixed(2);
  }

  _dissolve(b) {
    if (!b) return;
    for (const r of b.members) { r.batched = false; r.mesh.layers.enable(0); }
    b.members = [];
    if (b.mesh) { this.root.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh = null; }
    b.pending = true;
  }
  dissolveAll() { for (const b of this.batches.values()) this._dissolve(b); this.batches.clear(); }

  /** Debug: Mesh wieder als statisch zulassen (z. B. nach Ende einer Animation) */
  resetDynamic() { for (const r of this.recs) { r.dynamic = false; r.stable = 0; } }
}
