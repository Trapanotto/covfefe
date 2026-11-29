// Brühwerk 2 — Teile-/Baugruppen-Registry (BOM-Metadaten, Explode, Montage, Ports)
// Node-sicher (kein DOM).
import * as THREE from '../vendor/three.module.js';
import { mat, density, werkstoff, visualFor } from './materials.js';
import { volume as geoVolume, matrixFrom, DEG } from './kit.js';

const v3 = (p) => (p == null ? new THREE.Vector3() : p.isVector3 ? p.clone() : new THREE.Vector3(p[0] || 0, p[1] || 0, p[2] || 0));

/** Bauräume laut spec/KONZEPT.md (mm, Welt) – für ?zones und registry.checkZones() */
export const ZONES = {
  housing: [{ x: [-120, 120], y: [0, 345], z: [-215, 215], label: 'Hülle' }],
  water: [{ x: [-116, -56], y: [40, 320], z: [-150, 160], label: 'Tank' }, { x: [-50, 0], y: [20, 110], z: [-200, -60], label: 'Pumpe/Ventile' }],
  thermal: [{ x: [-50, 60], y: [110, 260], z: [-205, -40] }],
  brewgroup: [{ x: [10, 116], y: [60, 250], z: [-40, 120] }],
  grinder: [{ x: [-50, 60], y: [255, 345], z: [-60, 170] }],
  // Aufschäumer im Auslauf-Bauraum fest; milk.js ergänzt ihn ggf. zur Laufzeit erneut (doppelt ist unschädlich)
  milk: [{ x: [125, 215], y: [0, 190], z: [40, 190], label: 'Behälter' }, { x: [-40, 40], y: [90, 240], z: [130, 215], label: 'Aufschäumer' }],
  electronics: [{ x: [60, 116], y: [20, 250], z: [-210, -45] }],
  front: [
    { x: [-116, 116], y: [270, 340], z: [150, 215], label: 'Bedienfeld' },
    { x: [-40, 40], y: [90, 240], z: [130, 215], label: 'Auslauf' },
    { x: [-116, 116], y: [0, 90], z: [-40, 215], label: 'Schale/Trester' },
  ],
};

let PART_SEQ = 0;

class Part {
  constructor(asm, o) {
    this.asm = asm;
    this.number = String(o.number ?? '—');
    this.id = `${asm.id}:${this.number}:${++PART_SEQ}`;
    this.name = o.name || 'Teil';
    this.material = o.material || '';
    this.spec = o.spec || '';
    this.norm = o.norm || null; // z. B. 'ISO 14580'
    this.meta = o.meta || {};
    this.explode = v3(o.explode);
    this.step = o.step;
    this.massOverride = o.mass ?? null; // g
    this.quantity = 1;
    this.visible = true;
    this.pickable = o.pickable !== false;
    this.cap = o.cap !== false;
    /** Wrapper: trägt Basis-Lage + Explode-/Montage-Versatz (vom Viewer gesteuert) */
    this.node = new THREE.Group();
    this.node.name = `${this.number} ${this.name}`;
    /** Inhalt: für Animationen in update() frei bewegbar (lokal zum node) */
    this.object = null;
    this._vol = null;
  }
  /** Volumen in mm³ je Stück (aus Geometrie; bei LOD nur höchste Stufe) */
  volume() {
    if (this._vol != null) return this._vol;
    let v = 0;
    const visit = (o) => {
      if (o.userData.isCap) return;
      if (o.isLOD) { if (o.levels[0]) visit(o.levels[0].object); return; }
      if (o.isMesh && o.geometry) {
        const s = new THREE.Vector3(); o.getWorldScale(s);
        const k = Math.abs(s.x * s.y * s.z) / Math.pow(this._rootScale(), 3);
        v += geoVolume(o.geometry) * k; // je Stück (Instanzen zählen über quantity)
      }
      for (const c of o.children) visit(c);
    };
    this.node.updateWorldMatrix(true, true);
    visit(this.object);
    this._vol = v;
    return v;
  }
  _rootScale() { let s = 1, o = this.node.parent; while (o) { if (o.userData.isModelRoot) { s = o.scale.x; break; } o = o.parent; } return s; }
  /** Dichte in g/cm³ */
  density() { return density(this.material); }
  /** Masse in g */
  mass() { return this.massOverride != null ? this.massOverride : (this.volume() / 1000) * this.density(); }
  /** Abmessungen in mm (BBox im lokalen Bauteil-Koordinatensystem, LOD-Stufe 0): [x, y, z] */
  dims() {
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    const inv = new THREE.Matrix4();
    this.node.updateWorldMatrix(true, true);
    inv.copy(this.object.matrixWorld).invert();
    const m = new THREE.Matrix4();
    const visit = (o) => {
      if (o.userData.isCap) return;
      if (o.isLOD) { if (o.levels[0]) visit(o.levels[0].object); return; }
      if (o.isMesh && o.geometry) {
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); tmp.copy(o.boundingBox); }
        else tmp.copy(o.geometry.boundingBox);
        m.multiplyMatrices(inv, o.matrixWorld);
        tmp.applyMatrix4(m);
        box.union(tmp);
      }
      for (const c of o.children) visit(c);
    };
    visit(this.object);
    if (box.isEmpty()) return [0, 0, 0];
    const s = box.getSize(new THREE.Vector3());
    return [s.x, s.y, s.z];
  }
  /** alle Meshes des Teils (inkl. aller LOD-Stufen, ohne Caps) */
  meshes() { const out = []; this.object.traverse((o) => { if (o.isMesh && !o.userData.isCap) out.push(o); }); return out; }
}

class Assembly {
  constructor(id, o) {
    this.id = id;
    this.name = o.name || id;
    this.number = String(o.number ?? '');
    this.explode = v3(o.explode || [0, 0, 0]);
    this.explodeDist = o.explodeDist ?? null; // mm je Einheit des Explode-Vektors (null = registry.explodeDistance)
    this.order = o.order ?? 0;
    this.step = o.step ?? null; // Montageschritt für Teile ohne step
    this.parts = [];
    this.ports = {};
    this.visible = true;
    /** Explode-Wrapper (vom Viewer gesteuert) */
    this.node = new THREE.Group(); this.node.name = `asm:${id}`;
    /** Inhalt in Welt-mm – hier hängen alle Teile; darf in update() bewegt werden */
    this.group = new THREE.Group(); this.group.name = id;
    this.node.add(this.group);
    this.node.userData.asmId = id;
    this.api = null;
    this._lastStep = null;
  }
}

class Registry {
  constructor() { this.reset(); }

  reset() {
    this.assemblies = [];
    this.asmById = new Map();
    this.parts = [];
    this.partById = new Map();
    this.ports = new Map();
    this._waiting = [];
    this._listeners = {};
    this.current = null; // Baugruppe, deren build() gerade läuft
    this.explodeDistance = 200; // mm bei 100 % pro Einheit des Baugruppen-Vektors
    this._finalized = false; this._restCaptured = false; this._rest = new WeakMap();
    /** Wurzel in mm; der Viewer hängt sie unter eine Gruppe mit Skalierung 0.001 */
    this.root = new THREE.Group();
    this.root.name = 'model-mm';
    PART_SEQ = 0;
  }

  /** true nach build()/connect() aller Baugruppen (ui/app.js) – speichert dabei die Ruhelage für checkZones({ rest: true }) */
  get finalized() { return this._finalized; }
  set finalized(v) { this._finalized = !!v; if (v) this.captureRest(); }

  // ---------------------------------------------------------------- Events
  on(ev, fn) { (this._listeners[ev] ||= []).push(fn); return () => this.off(ev, fn); }
  off(ev, fn) { this._listeners[ev] = (this._listeners[ev] || []).filter((f) => f !== fn); }
  emit(ev, ...a) { for (const f of this._listeners[ev] || []) f(...a); }

  // ---------------------------------------------------------------- Baugruppen
  /**
   * Baugruppe anlegen (oder vorhandene holen).
   * @param {string} id   'brewgroup'
   * @param {{name, number, explode:[x,y,z] (Richtung, × explodeDist), explodeDist?:mm, order?:number, step?:number}} o
   */
  assembly(id, o = {}) {
    let a = this.asmById.get(id);
    if (a) { Object.assign(a, { name: o.name ?? a.name, number: o.number != null ? String(o.number) : a.number, order: o.order ?? a.order }); if (o.explode) a.explode = v3(o.explode); this.current = a; return a; }
    a = new Assembly(id, o);
    this.assemblies.push(a);
    this.asmById.set(id, a);
    this.root.add(a.node);
    this.current = a;
    this.emit('assembly', a);
    return a;
  }
  getAssembly(id) { return this.asmById.get(id) || null; }

  /**
   * Untergruppe (bewegliche Einheit) in einer Baugruppe, z. B. entnehmbare Brühgruppe oder Kolbenträger.
   * Teile mit { parent: group } hängen daran und bewegen sich mit.
   * @returns {THREE.Group}
   */
  group(asm, o = {}) {
    asm = this._asm(asm);
    const g = new THREE.Group();
    g.name = o.name || 'Gruppe';
    if (o.pos) g.position.copy(v3(o.pos));
    if (o.rot) g.rotation.set(...o.rot.map((r) => r * DEG));
    const parent = o.parent ? (o.parent.isObject3D ? o.parent : o.parent.object) : asm.group;
    parent.add(g);
    return g;
  }

  // ---------------------------------------------------------------- Teile
  /**
   * Teil registrieren.
   * @param {Assembly|string} asm
   * @param {{
   *   number, name, material (Werkstoff-Text, für Dichte), spec,
   *   mesh: BufferGeometry | Object3D | Array<{geo, mat}>,
   *   mat?: THREE.Material | string (Schlüssel aus mat) – sonst aus Werkstoff abgeleitet,
   *   pos?:[mm], rot?:[deg], quat?, scale?,
   *   parent?: Part | THREE.Object3D (Untergruppe),
   *   explode?:[mm], step?:number, mass?:g, castShadow?, receiveShadow?, cap?:bool, pickable?:bool, norm?:string, meta?:{}
   * }} o
   * @returns {Part}
   */
  part(asm, o = {}) {
    asm = this._asm(asm);
    const p = new Part(asm, o);
    const material = o.mat ? mat.get(o.mat) : visualFor(o.material);
    let obj = o.mesh;
    if (!obj) obj = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), material);
    else if (obj.isBufferGeometry) obj = new THREE.Mesh(obj, material);
    else if (Array.isArray(obj)) {
      const g = new THREE.Group();
      for (const e of obj) {
        const m = e.isObject3D ? e : new THREE.Mesh(e.geo, e.mat ? mat.get(e.mat) : material);
        if (!e.isObject3D && (e.pos || e.rot)) m.applyMatrix4(matrixFrom(e));
        g.add(m);
      }
      obj = g;
    }
    p.object = obj;
    if (obj.isInstancedMesh) p.quantity = obj.count;
    p.node.add(obj);
    if (o.pos || o.rot || o.quat || o.scale) {
      const m = matrixFrom(o);
      m.decompose(p.node.position, p.node.quaternion, p.node.scale);
    }
    p.basePos = p.node.position.clone();
    const cast = o.castShadow ?? !o.norm;
    obj.traverse((m) => {
      m.userData.partId = p.id;
      if (m.isMesh) { m.castShadow = cast; m.receiveShadow = o.receiveShadow ?? true; }
    });
    obj.userData.partId = p.id;
    p.node.userData.partId = p.id;
    p.node.userData.isPartNode = true;
    const parent = o.parent ? (o.parent.isObject3D ? o.parent : o.parent.object) : asm.group;
    parent.add(p.node);
    if (p.step == null) {
      p.step = o.norm ? (asm._lastStep != null ? asm._lastStep + 0.5 : (asm.step ?? asm.order)) : (asm.step ?? asm.order);
    }
    if (!o.norm) asm._lastStep = p.step;
    asm.parts.push(p);
    this.parts.push(p);
    this.partById.set(p.id, p);
    this.emit('part', p);
    return p;
  }

  /** Teil zu Object3D (sucht aufwärts nach userData.partId) */
  partOf(obj) {
    while (obj) { if (obj.userData && obj.userData.partId) return this.partById.get(obj.userData.partId) || null; obj = obj.parent; }
    return null;
  }
  getPart(id) { return this.partById.get(id) || null; }
  /** Teile per Nummer oder Namensteil suchen */
  find(q) { const s = String(q).toLowerCase(); return this.parts.filter((p) => p.number === String(q) || p.name.toLowerCase().includes(s)); }

  // ---------------------------------------------------------------- Ports
  /**
   * Übergabepunkt definieren (Welt-mm, montierter Zustand).
   * @param {string} name  z. B. 'pump.out', 'elec.pump'
   * @param {[x,y,z]} pos
   * @param {{dir?:[x,y,z] (Abgangsrichtung), d?:mm (Schlauch-/Leitungs-Ø), kind?:'water'|'steam'|'elec'|..., asm?}} o
   */
  port(name, pos, o = {}) {
    const asm = o.asm ? this._asm(o.asm) : this.current;
    const info = { name, pos: [pos[0], pos[1], pos[2]], dir: o.dir ? [...o.dir] : null, d: o.d ?? null, kind: o.kind ?? (name.startsWith('elec.') ? 'elec' : 'fluid'), asm: asm ? asm.id : null };
    this.ports.set(name, info);
    if (asm) asm.ports[name] = info.pos;
    this.emit('port', info);
    this._checkWaiting();
    return info;
  }
  /** Position [x,y,z] (mm) oder null, falls (noch) nicht definiert */
  getPort(name) { const p = this.ports.get(name); return p ? [...p.pos] : null; }
  /** Vollständige Port-Info { name, pos, dir, d, kind, asm } oder null */
  portInfo(name) { return this.ports.get(name) || null; }
  hasPort(name) { return this.ports.has(name); }
  /** alle Ports (optional gefiltert nach Präfix, z. B. 'elec.') */
  listPorts(prefix = '') { return [...this.ports.values()].filter((p) => p.name.startsWith(prefix)); }
  /**
   * Callback, sobald alle genannten Ports existieren (sofort, falls schon vorhanden).
   * cb({ 'pump.out': [x,y,z], ... }). Nie aufgelöste Wartende listet registry.pendingPorts().
   */
  whenPorts(names, cb) {
    const w = { names, cb, asm: this.current };
    if (!this._tryResolve(w)) this._waiting.push(w);
  }
  _tryResolve(w) {
    if (!w.names.every((n) => this.ports.has(n))) return false;
    const res = {};
    for (const n of w.names) res[n] = this.getPort(n);
    const prev = this.current;
    if (w.asm) this.current = w.asm;
    try { w.cb(res); } finally { this.current = prev; }
    return true;
  }
  _checkWaiting() {
    if (!this._waiting.length) return;
    const left = [];
    const list = this._waiting; this._waiting = [];
    for (const w of list) if (!this._tryResolve(w)) left.push(w);
    this._waiting.push(...left);
  }
  /** offene whenPorts-Wartende: [{ asm, missing:[...] }] */
  pendingPorts() { return this._waiting.map((w) => ({ asm: w.asm && w.asm.id, missing: w.names.filter((n) => !this.ports.has(n)) })); }

  // ---------------------------------------------------------------- Auswertung
  /** Stückliste, gruppiert nach Baugruppe + Nummer */
  bom() {
    const rows = new Map();
    for (const p of this.parts) {
      const k = p.asm.id + '|' + p.number + '|' + p.name;
      let r = rows.get(k);
      if (!r) { r = { assembly: p.asm.id, assemblyName: p.asm.name, number: p.number, name: p.name, material: p.material, spec: p.spec, norm: p.norm, qty: 0, massEach: p.mass(), parts: [] }; rows.set(k, r); }
      r.qty += p.quantity; r.parts.push(p);
    }
    return [...rows.values()].sort((a, b) => (a.number < b.number ? -1 : a.number > b.number ? 1 : 0));
  }
  totalMass() { return this.parts.reduce((s, p) => s + p.mass() * p.quantity, 0); }
  /** sortierte Liste eindeutiger Montageschritte */
  steps() { return [...new Set(this.parts.map((p) => p.step))].sort((a, b) => a - b); }

  /**
   * Ruhelage aller Objekte merken (lokale position/quaternion/scale). Läuft automatisch, sobald
   * registry.finalized = true gesetzt wird (nach build()/connect(), vor der ersten Animation), und in viewer.setModel().
   * checkZones({ rest: true }) prüft dann in dieser Lage – unabhängig von Explosion, Montage und update()-Animationen.
   */
  captureRest() {
    const R = (this._rest = new WeakMap());
    this.root.traverse((o) => R.set(o, [o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
    this._restCaptured = true;
    return this;
  }

  /**
   * Prüft Teile gegen ihre Bauräume (BBox Welt-mm). Aufruf: checkZones(tol) oder checkZones({ tol, rest, log }).
   *  - tol (mm, 0,5): Toleranz
   *  - rest (false): Ruhelage prüfen (Explosion 0, Montage aus, Animationsstellungen aus captureRest()); sonst aktuelle Lage
   *  - log (false): Ergebnis zusätzlich als Tabelle in die Konsole
   * InstancedMesh-Instanzen werden einzeln geprüft (jede Instanz muss in eine Zone passen).
   * Ausgenommen (als Info): Leitungen (meta.cable/hose/medium, norm.hose/norm.wire = 'Meterware', Baugruppen-ID '*.lines'), meta.allowOutside,
   * Spec-Ausnahmen (Bohnenbehälter über dem Deckel; Einbauteile der Elektronik in der Rückwand).
   * → Array der Verletzungen [{ part, asm, number, min, max, overflow (mm), instances? }]
   *   mit Zusatzfeldern out.info = [{ part, asm, kind, reason, min, max }], out.lines (Anzahl Leitungen außerhalb), out.checked
   */
  checkZones(tol = 0.5, opts = {}) {
    if (tol && typeof tol === 'object') { opts = tol; tol = opts.tol ?? 0.5; }
    const rest = !!opts.rest;
    if (rest && !this._restCaptured) { console.warn('registry.checkZones({rest}): keine Ruhelage gespeichert – nehme aktuelle Lage (registry.captureRest())'); this.captureRest(); }
    const out = [], info = [];
    let lines = 0, checked = 0;
    this.root.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const cache = new Map();
    const restMatrix = (o) => {
      if (o === this.root || !o.parent) return new THREE.Matrix4();
      let m = cache.get(o); if (m) return m;
      const local = new THREE.Matrix4(), r = this._rest.get(o);
      const part = o.userData.isPartNode ? this.partById.get(o.userData.partId) : null;
      if (o.userData.asmId && !o.userData.partId) local.identity(); // Explode-Wrapper der Baugruppe
      else if (part && part.basePos) local.compose(part.basePos, r ? r[1] : o.quaternion, r ? r[2] : o.scale);
      else if (r) local.compose(r[0], r[1], r[2]);
      else local.compose(o.position, o.quaternion, o.scale);
      m = new THREE.Matrix4().multiplyMatrices(restMatrix(o.parent), local);
      cache.set(o, m);
      return m;
    };
    const mOf = (o) => (rest ? restMatrix(o) : new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const fitsIn = (b, z) => b.min.x >= z.x[0] - tol && b.max.x <= z.x[1] + tol && b.min.y >= z.y[0] - tol && b.max.y <= z.y[1] + tol && b.min.z >= z.z[0] - tol && b.max.z <= z.z[1] + tol;
    const overflow = (b, z) => Math.max(0, z.x[0] - b.min.x, b.max.x - z.x[1], z.y[0] - b.min.y, b.max.y - z.y[1], z.z[0] - b.min.z, b.max.z - z.z[1]);
    const round = (v) => v.toArray().map((x) => Math.round(x));
    const tmp = new THREE.Box3(), im = new THREE.Matrix4(), mm = new THREE.Matrix4();
    for (const p of this.parts) {
      const zones = ZONES[p.asm.id] || ZONES[p.asm.id.split('.')[0]];
      if (!zones || !zones.length) continue;
      const main = new THREE.Box3(), inst = [];
      const visit = (o) => {
        if (o.userData.isCap) return;
        if (o.isLOD) { if (o.levels[0]) visit(o.levels[0].object); return; }
        if (o.isMesh && o.geometry) {
          const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
          const M = mOf(o);
          if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); inst.push({ i, box: g.boundingBox.clone().applyMatrix4(mm.multiplyMatrices(M, im)) }); }
          else main.union(tmp.copy(g.boundingBox).applyMatrix4(M));
        }
        for (const c of o.children) visit(c);
      };
      visit(p.node);
      const boxes = (main.isEmpty() ? [] : [{ i: null, box: main }]).concat(inst);
      if (!boxes.length) continue;
      checked++;
      const bad = boxes.filter((b) => !zones.some((z) => fitsIn(b.box, z)));
      if (!bad.length) continue;
      const box = new THREE.Box3(); bad.forEach((b) => box.union(b.box));
      const ov = Math.min(...zones.map((z) => overflow(box, z)));
      const row = { part: `${p.number} ${p.name}`, asm: p.asm.id, number: p.number, min: round(box.min), max: round(box.max), overflow: +ov.toFixed(1) };
      if (inst.length) row.instances = bad.filter((b) => b.i != null).map((b) => b.i);
      const m = p.meta || {};
      const lineAsm = /\.lines$/.test(p.asm.id); // Leitungs-Unterbaugruppe (z. B. thermal.lines: Schläuche + Schellen/Push-In)
      if (m.cable || m.hose || m.medium || p.norm === 'Meterware' || lineAsm) {
        lines++;
        info.push({ ...row, kind: 'Leitung', reason: m.cable ? 'meta.cable' : m.hose ? 'meta.hose' : m.medium ? 'meta.medium' : p.norm === 'Meterware' ? 'Meterware (norm.hose/wire)' : `Leitungsbaugruppe ${p.asm.id}` });
        continue;
      }
      if (m.allowOutside) { info.push({ ...row, kind: 'allowOutside', reason: typeof m.allowOutside === 'string' ? m.allowOutside : 'meta.allowOutside' }); continue; }
      const spec = this._specException(p, box, zones, tol);
      if (spec) { info.push({ ...row, kind: 'Spec', reason: spec }); continue; }
      out.push(row);
    }
    out.info = info; out.lines = lines; out.checked = checked; out.rest = rest;
    if (opts.log) {
      console.info(`[checkZones] ${checked} Teile geprüft${rest ? ' (Ruhelage)' : ''}: ${out.length} Verletzungen, ${info.length} erlaubt (${lines} Leitungen)`);
      if (out.length) console.table(out.map(({ instances, ...r }) => ({ ...r, min: r.min.join(' '), max: r.max.join(' '), instances: instances ? instances.join(',') : '' })));
    }
    return out;
  }

  /** Spec-Ausnahmen (KONZEPT.md): Bohnenbehälter ragt oben aus dem Deckel; Elektronik-Einbauteile in der Rückwand */
  _specException(p, b, zones, tol) {
    const z = zones[0];
    const inX = b.min.x >= z.x[0] - tol && b.max.x <= z.x[1] + tol, inY = b.min.y >= z.y[0] - tol && b.max.y <= z.y[1] + tol, inZ = b.min.z >= z.z[0] - tol && b.max.z <= z.z[1] + tol;
    if (p.asm.id === 'grinder' && inX && inZ && b.min.y >= z.y[0] - tol && b.max.y <= z.y[1] + 120) return 'Bohnenbehälter/Aromadeckel ragt oben aus dem Deckel (Spec)';
    if (p.asm.id === 'electronics' && inX && inY && b.max.z <= z.z[1] + tol && b.min.z >= -215 - 10) return 'Einbau in der Rückwand (Kaltgerätebuchse/Netzschalter, Spec)';
    return null;
  }

  _asm(a) {
    if (a && a.parts) return a;
    if (typeof a === 'string') return this.asmById.get(a) || this.assembly(a);
    if (this.current) return this.current;
    throw new Error('registry: keine Baugruppe angegeben');
  }
}

export const registry = new Registry();
export { Registry, Part, Assembly };
export default registry;
