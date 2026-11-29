// Brühwerk 2 — Normteile mit echter Geometrie, LOD (THREE.LOD, 3 Stufen) und automatischer Registry-Eintragung.
// Alle Maße mm. Gemeinsame Optionen jeder Funktion:
//   at:[x,y,z]   Bezugspunkt (siehe je Teil)        dir:[x,y,z]  Achsrichtung (siehe je Teil)
//   spin:deg     Drehung um die eigene Achse        rot:[deg]    statt dir: volle Euler-Rotation der lokalen Achsen
//   number, name, material, mat, step, explode:[mm], parent (Part|Object3D), meta
// Rückgabe: Part (registry.part) – part.meta enthält ggf. nützliche Welt-Punkte (z. B. Schlauchenden).
import * as THREE from '../vendor/three.module.js';
import * as K from './kit.js';
import { mat } from './materials.js';
import { registry } from './registry.js';

const { Vector3, Quaternion, Euler, Mesh, Group } = THREE;
const DEG = Math.PI / 180;
const v3 = (p) => (p.isVector3 ? p.clone() : new Vector3(p[0], p[1], p[2]));
const fmt = (x) => String(+x.toFixed(2)).replace('.', ',');

// ---------------------------------------------------------------- Tabellen
export const PITCH = { 1.6: 0.35, 2: 0.4, 2.5: 0.45, 3: 0.5, 4: 0.7, 5: 0.8, 6: 1.0, 8: 1.25 };
const TORX_A = { T6: 1.75, T8: 2.4, T10: 2.8, T15: 3.35, T20: 3.95, T25: 4.5, T30: 5.6 };
const HEADS = {
  'ISO 14580': { label: 'Zylinderschraube Torx', kind: 'cyl', 2: [3.8, 1.55, 'T6'], 2.5: [4.5, 1.85, 'T8'], 3: [5.5, 2.4, 'T10'], 4: [7, 3.1, 'T20'], 5: [8.5, 3.65, 'T25'], 6: [10, 4.4, 'T30'] },
  'ISO 14583': { label: 'Linsenschraube Torx', kind: 'pan', 2: [4, 1.6, 'T6'], 2.5: [5, 1.75, 'T8'], 3: [5.6, 2.1, 'T10'], 4: [8, 2.8, 'T20'], 5: [9.5, 3.5, 'T25'], 6: [12, 4.2, 'T30'] },
  'ISO 14581': { label: 'Senkschraube Torx', kind: 'csk', 2: [3.8, 1.2, 'T6'], 2.5: [4.7, 1.5, 'T8'], 3: [5.5, 1.65, 'T10'], 4: [8.4, 2.7, 'T20'], 5: [9.3, 2.7, 'T25'], 6: [11.3, 3.3, 'T30'] },
  'ISO 14585': { label: 'Linsen-Blechschraube Torx', kind: 'pan', 2.2: [4, 1.6, 'T6'], 2.9: [5.6, 2.2, 'T10'], 3.5: [7, 2.6, 'T15'], 3.9: [7.5, 2.8, 'T20'], 4.2: [8, 3.1, 'T20'] },
};
const ST_PITCH = { 2.2: 0.8, 2.9: 1.1, 3.5: 1.3, 3.9: 1.3, 4.2: 1.4, 4.8: 1.6 };
const NUT = { 2: [4, 1.6], 2.5: [5, 2], 3: [5.5, 2.4], 4: [7, 3.2], 5: [8, 4.7], 6: [10, 5.2], 8: [13, 6.8] }; // s, m
const WASHER = { 2: [2.2, 5, 0.3], 2.5: [2.7, 6, 0.5], 3: [3.2, 7, 0.5], 4: [4.3, 9, 0.8], 5: [5.3, 10, 1], 6: [6.4, 12, 1.6], 8: [8.4, 16, 1.6] }; // d1, d2, h
const HEXSOCKET = { 2: 0.9, 2.5: 1.3, 3: 1.5, 4: 2, 5: 2.5, 6: 3, 8: 4 };

function parseSize(size, prefix = 'M') {
  const m = String(size).replace(',', '.').replace('×', 'x').match(/^(?:M|ST)?\s*([\d.]+)\s*x\s*([\d.]+)/i);
  if (!m) throw new Error(`normparts: Größe "${size}" nicht lesbar (z. B. ${prefix}3x10)`);
  return { d: +m[1], L: +m[2] };
}
const near = (tbl, d) => { const ks = Object.keys(tbl).map(Number); return tbl[ks.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a))]; };

// ---------------------------------------------------------------- Infrastruktur
const GEO = new Map();
const cached = (key, fn) => { if (!GEO.has(key)) GEO.set(key, fn()); return GEO.get(key); };

let NUM = 0;
const NUMS = new Map();
/**
 * Fortlaufende Normteil-Nummer je Variante im Schema „900-001“, „900-002“ … (deterministisch durch feste Ladereihenfolge).
 * Stamm 900 = Normteil-Bereich, laufende Nummer dreistellig nullgefuellt: bleibt im 9xx-Bereich, sortiert als Text wie auch
 * numerisch nach allen Baugruppen-Nummern (100–899) und kollidiert nicht mit manuell vergebenen 9xx-Nummern.
 */
function normNumber(variant) { if (!NUMS.has(variant)) NUMS.set(variant, '900-' + String(++NUM).padStart(3, '0')); return NUMS.get(variant); }

/**
 * LOD-Umschaltung nach projizierter Größe: px[i] = Bildschirmhöhe (CSS-px) der größten Teilabmessung,
 * unterhalb der auf Stufe i+1 gewechselt wird (px[2]: Teil wird ausgeblendet, leere Stufe 3).
 * Der Viewer rechnet die Distanzen bei jeder Größenänderung aus Viewport-Höhe und FOV neu (viewer.setLodBias skaliert).
 * refHeight/refFov: Annahme für die Startdistanzen (ohne Viewer). near/far/minNear/minFar: veraltet (nur Kompatibilität).
 */
export const LOD = { px: [64, 16, 1.5], refHeight: 900, refFov: 30, hysteresis: 0.1, near: 0.03, far: 0.09, minNear: 0.18, minFar: 0.6 };

/** Distanz (m), in der ein Teil der Größe size (mm) genau px Pixel hoch erscheint */
export function lodDistance(size, px, height = LOD.refHeight, fovDeg = LOD.refFov) {
  return (size * 0.001 * height) / (2 * Math.tan((fovDeg * DEG) / 2) * px);
}

/**
 * THREE.LOD aus Detailstufen (Object3D | {geo, mat}[] je Stufe). size = größte Abmessung in mm.
 * Stufe 0 bis LOD.px[0] Pixel, Stufe 1 bis LOD.px[1], Stufe 2 bis LOD.px[2], darunter leer (ausgeblendet).
 */
export function makeLOD(levels, size) {
  const lod = new THREE.LOD();
  const add = (obj, i, extra = {}) => {
    const px = i === 0 ? Infinity : LOD.px[i - 1];
    const dist = i === 0 ? 0 : lodDistance(size, px);
    lod.addLevel(obj, dist, i === 0 ? 0 : LOD.hysteresis);
    const L = lod.levels.find((l) => l.object === obj);
    L.userData = { baseDistance: dist, px, ...extra };
  };
  levels.forEach((lv, i) => add(lv.isObject3D ? lv : group(lv), Math.min(i, 2)));
  if (levels.length > 1 && LOD.px[2] > 0) { const e = new Group(); e.name = 'lod-hidden'; add(e, 3, { hidden: true }); }
  lod.userData.isNormLOD = true;
  lod.userData.size = size;
  return lod;
}
function group(list) {
  if (list.length === 1 && !list[0].pos && !list[0].rot) return new Mesh(list[0].geo, mat.get(list[0].mat));
  const g = new Group();
  for (const e of list) { const m = new Mesh(e.geo, mat.get(e.mat)); if (e.pos || e.rot) m.applyMatrix4(K.matrixFrom(e)); g.add(m); }
  return g;
}
const matKey = (m) => (typeof m === 'string' ? m : m && m.isMaterial ? 'u:' + m.uuid : String(m));
/**
 * Detailstufe aus {geo, mat, pos?, rot?}-Liste: Einträge gleichen Materials werden zu EINER (gecachten) Geometrie
 * verschmolzen → 1 Draw Call je Material statt je Einzelkörper. key muss die Stufe eindeutig beschreiben.
 */
function mergedLevel(key, list) {
  const by = new Map();
  for (const e of list) { const k = matKey(e.mat); if (!by.has(k)) by.set(k, { mat: e.mat, items: [] }); by.get(k).items.push(e.pos || e.rot ? { geo: e.geo, pos: e.pos, rot: e.rot } : e.geo); }
  return group([...by.entries()].map(([k, v]) => ({ geo: cached(`${key}|merged|${k}`, () => (v.items.length === 1 && v.items[0].isBufferGeometry ? v.items[0] : K.mergeParts(v.items))), mat: v.mat })));
}

/**
 * Leichtes metrisches Gewinde (V-Profil, 2 Profilpunkte je Steigung statt 4) – echte Helix-Flanken bei ~halber Dreieckszahl.
 * Achse +Y, 0..length. o: { N (Segmente/Umdrehung), internal, chamferStart, chamferEnd, tip, caps }
 */
function lightThread(dMajor, p, length, o = {}) {
  const R = dMajor / 2, N = o.N ?? 12, internal = !!o.internal;
  const h = internal ? 0.5413 * p : 0.6134 * p, rMaj = R, rMin = R - h;
  const rows = [];
  for (let n = -1; n <= Math.ceil(length / p); n++) rows.push([n * p, rMaj], [n * p + p / 2, rMin]);
  const cs = o.chamferStart !== false, ce = o.chamferEnd !== false, tip = o.tip || 0;
  const rLim = (y) => {
    if (internal) return Infinity;
    let lim = Infinity;
    if (tip > 0) lim = Math.min(lim, rMin * 0.3 + (y / tip) * (rMaj - rMin * 0.3));
    else if (cs) lim = Math.min(lim, rMin * 0.97 + y);
    if (ce) lim = Math.min(lim, rMin * 0.97 + (length - y));
    return lim;
  };
  const rLow = (y) => (internal ? Math.max(0, cs ? rMaj + 0.3 * p - y : 0, ce ? rMaj + 0.3 * p - (length - y) : 0) : 0);
  const pos = [], uv = [], idx = [], cols = N + 1;
  for (let i = 0; i < rows.length; i++) for (let j = 0; j <= N; j++) {
    const th = (j / N) * 2 * Math.PI, y = Math.min(length, Math.max(0, rows[i][0] + (p * j) / N));
    const r = Math.max(rLow(y), Math.min(rows[i][1], rLim(y)));
    pos.push(Math.sin(th) * r, y, Math.cos(th) * r); uv.push(j / N, y / length);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < N; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
    if (internal) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const nr = g.attributes.normal; // Naht: (i, N) ≙ (i+2, 0)
  for (let i = 0; i + 2 < rows.length; i++) {
    const a = i * cols + N, b = (i + 2) * cols;
    const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  if (!internal && o.caps !== false) {
    const r0 = tip > 0 ? rMin * 0.3 : cs ? rMin * 0.97 : rMaj, r1 = ce ? rMin * 0.97 : rMaj;
    g = K.mergeParts([g, K.lathe([[0, 0], [r0 + 1e-3, 0]], { segments: N, closed: false }), K.lathe([[r1 + 1e-3, length], [0, length]], { segments: N, closed: false })]);
  }
  return g;
}
/** Segmentzahl Umfang nach Durchmesser (klein → wenig) */
const segFor = (d, lo, hi, k = 6) => Math.max(lo, Math.min(hi, Math.round(d * k)));

/** Lage aus at/dir/spin/rot. axisSign = +1: lokales +Y → dir, -1: lokales -Y → dir */
function placement(o, axisSign = 1, defDir = [0, 1, 0]) {
  const q = new Quaternion();
  if (o.rot) q.setFromEuler(new Euler(...o.rot.map((a) => a * DEG)));
  else {
    const d = v3(o.dir || defDir).normalize().multiplyScalar(axisSign);
    q.setFromUnitVectors(new Vector3(0, 1, 0), d);
  }
  if (o.spin) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), o.spin * DEG));
  return { pos: v3(o.at || [0, 0, 0]), quat: q };
}
const localDir = (pl, x, y, z) => new Vector3(x, y, z).applyQuaternion(pl.quat);
const toWorld = (pl, x, y, z) => new Vector3(x, y, z).applyQuaternion(pl.quat).add(pl.pos).toArray().map((v) => +v.toFixed(3));

function register(asm, o, obj, d) {
  const pl = placement(o, d.axisSign ?? 1, d.defDir);
  const explode = o.explode ?? (d.explode ? localDir(pl, ...d.explode).toArray() : [0, 0, 0]);
  return registry.part(asm, {
    number: o.number ?? normNumber(d.variant),
    name: o.name ?? d.name,
    material: o.material ?? d.material,
    spec: o.spec ?? d.spec,
    norm: d.norm || 'Normteil',
    mesh: obj,
    pos: pl.pos.toArray(), quat: pl.quat,
    parent: o.parent, explode, step: o.step,
    castShadow: o.castShadow ?? false,
    meta: { ...(d.meta ? d.meta(pl) : {}), ...(o.meta || {}) },
  });
}

/** Innenkontur-Wand (Torx-/Sechskant-Vertiefung) von yTop nach unten, Normalen nach innen + Boden */
function recess(shape, yTop, depth, segments) {
  const pts = shape.getPoints(segments).map((p) => [p.y, p.x]);
  let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
  if (a > 0) pts.reverse();
  const walls = K.sweep(pts, [[0, yTop, 0], [0, yTop - depth, 0]], { up: [1, 0, 0], segments: 1, caps: false, orient: false, smoothAngle: 40 });
  const floor = new THREE.ShapeGeometry(shape, 4); floor.rotateX(-Math.PI / 2); floor.translate(0, yTop - depth, 0);
  return [walls, floor];
}
function annulusTop(rOuter, holeShape, y, segs = 40) {
  const s = K.circleShape(rOuter, 0, 0, segs); s.holes.push(holeShape);
  const g = new THREE.ShapeGeometry(s, 4); g.rotateX(-Math.PI / 2); g.translate(0, y, 0);
  return g;
}

// ---------------------------------------------------------------- Schrauben
function headProfile(kind, dk, k, d, rFlat, closedTop) {
  const rs = d / 2;
  let prof;
  if (kind === 'cyl') prof = [[rs, 0, 0], [dk / 2, 0, Math.min(0.15, k * 0.1)], [dk / 2, k, dk * 0.09], [rFlat, k]];
  else if (kind === 'pan') {
    prof = [[rs, 0], [dk / 2, 0, Math.min(0.15, k * 0.1)]];
    const ks = k * 0.35;
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); prof.push([rFlat + (dk / 2 - rFlat) * Math.cos(a), ks + (k - ks) * Math.sin(a)]); }
  } else prof = [[rs, -k], [dk / 2, -0.25, 0.1], [dk / 2, 0], [rFlat, 0]];
  if (closedTop) prof.push([0, prof[prof.length - 1][1]]);
  return prof;
}

function screwGeometry(iso, d, L, o) {
  const H = HEADS[iso] || HEADS['ISO 14580'];
  const [dk, k, drive] = near(Object.fromEntries(Object.entries(H).filter(([kk]) => !isNaN(kk))), d);
  const A = TORX_A[drive] || d * 0.93;
  const st = !!o.tapping;
  const p = st ? near(ST_PITCH, d) : near(PITCH, d);
  const csk = H.kind === 'csk';
  const yTop = csk ? 0 : k;
  const shankTop = csk ? -k : 0;
  const shankL = L - (csk ? k : 0);
  const rFlat = Math.min(dk / 2 - 0.25, A / 2 + Math.max(0.3, dk * 0.06));
  const tDepth = Math.min(k * 0.62, A * 0.55);
  const key = `${iso}|${d}|${L}|${st}`;
  const tipLen = st ? Math.min(shankL * 0.35, d * 1.1) : 0;
  const b = st || shankL <= 25 ? shankL : Math.min(shankL, 2 * d + 6);
  // LOD0: Torx 36 Punkte (6 je Keule), Kopf 28 Segmente, Gewinde als leichtes V-Profil (12/16 Segmente)
  const lod0 = cached(key + '|0', () => {
    const torx = K.torxShape(A, 36);
    const head = K.lathe(headProfile(H.kind, dk, k, d, rFlat, false), { segments: 28, closed: false, quality: 0.5 });
    const top = annulusTop(rFlat, torx, yTop, 28);
    const [w, f] = recess(torx, yTop, tDepth, 36);
    const th = lightThread(d, p, b, { chamferStart: !st, chamferEnd: false, tip: tipLen, N: d <= 3.2 ? 12 : 16 });
    th.translate(0, shankTop - shankL, 0);
    const parts = [head, top, w, f, th];
    if (b < shankL) { const sh = K.cylinder(d / 2 - p * 0.08, shankL - b, { segments: 16 }); sh.translate(0, shankTop - (shankL - b), 0); parts.push(sh); }
    return K.mergeParts(parts);
  });
  // LOD1: Torx 24 Punkte, glatter Schaft
  const lod1 = cached(key + '|1', () => {
    const tx = K.torxShape(A, 24);
    const head = K.lathe(headProfile(H.kind, dk, k, d, rFlat, false), { segments: 18, closed: false, quality: 0.34 });
    const top = annulusTop(rFlat, tx, yTop, 18);
    const [w, f] = recess(tx, yTop, tDepth, 24);
    const sh = st ? K.lathe([[0, 0], [d * 0.18, 0], [d / 2 * 0.92, tipLen], [d / 2 * 0.92, shankL], [0, shankL]], { segments: 10 }) : K.lathe([[0, 0], [d / 2 * 0.93 - p * 0.5, 0], [d / 2 * 0.93, p * 0.5], [d / 2 * 0.93, shankL], [0, shankL]], { segments: 10 });
    sh.translate(0, shankTop - shankL, 0);
    return K.mergeParts([head, top, w, f, sh]);
  });
  // LOD2: Kopf + Schaft, minimal
  const lod2 = cached(key + '|2', () => {
    const head = K.lathe(headProfile(H.kind, dk, k, d, rFlat, true).map((q) => [q[0], q[1]]), { segments: 8 });
    const sh = K.lathe([[0, 0], [d / 2 * 0.9, 0], [d / 2 * 0.9, shankL], [0, shankL]], { segments: 6 }); sh.translate(0, shankTop - shankL, 0);
    return K.mergeParts([head, sh]);
  });
  return { lods: [lod0, lod1, lod2], dk, k, drive, p, H };
}

/**
 * Maschinenschraube mit Torx-Antrieb.
 * at = Mitte der Kopfauflage (bei Senkkopf: Kopfoberseite), dir = Einschraubrichtung (Schaft zeigt nach dir).
 * @param {{iso?:'ISO 14580'|'ISO 14583'|'ISO 14581', size:'M3x10', at, dir, mat?, material?}} o
 */
export function screw(asm, o = {}) {
  const iso = o.iso || 'ISO 14580';
  const { d, L } = parseSize(o.size || 'M3x10');
  const g = screwGeometry(iso, d, L, {});
  const m = o.mat || 'steel';
  const lod = makeLOD(g.lods.map((geo) => new Mesh(geo, mat.get(m))), L + g.k);
  return register(asm, o, lod, {
    axisSign: -1, defDir: [0, -1, 0],
    variant: `screw|${iso}|${d}x${L}|${m}`,
    name: `${g.H.label} ${iso} M${fmt(d)}×${fmt(L)}`,
    material: o.material || 'A2-70',
    spec: `M${fmt(d)}×${fmt(L)}, Steigung ${fmt(g.p)}, Kopf Ø${fmt(g.dk)}×${fmt(g.k)}, ${g.drive}`,
    norm: iso, explode: [0, L + 12, 0],
    meta: (pl) => ({ tip: toWorld(pl, 0, -L, 0), head: toWorld(pl, 0, g.k, 0), d, L }),
  });
}

/**
 * Blechschraube / Kunststoff-Direktverschraubung (Linsenkopf Torx, ISO 14585), Spitze mit Anschnitt.
 * size: 'ST2.9x9.5'. at/dir wie screw().
 */
export function tappingScrew(asm, o = {}) {
  const iso = 'ISO 14585';
  const { d, L } = parseSize(o.size || 'ST2.9x9.5', 'ST');
  const g = screwGeometry(iso, d, L, { tapping: true });
  const m = o.mat || 'steelZinc';
  const lod = makeLOD(g.lods.map((geo) => new Mesh(geo, mat.get(m))), L + g.k);
  return register(asm, o, lod, {
    axisSign: -1, defDir: [0, -1, 0],
    variant: `st|${d}x${L}|${m}`,
    name: `Blechschraube ${iso} ST${fmt(d)}×${fmt(L)}`,
    material: o.material || 'Stahl verzinkt',
    spec: `ST${fmt(d)}×${fmt(L)}, Steigung ${fmt(g.p)}, Kopf Ø${fmt(g.dk)}, ${g.drive}`,
    norm: iso, explode: [0, L + 12, 0],
    meta: (pl) => ({ tip: toWorld(pl, 0, -L, 0), d, L }),
  });
}

/**
 * Gewindestift mit Innensechskant und Kegelkuppe/Ringschneide (ISO 4026/4027/4029).
 * at = Oberseite, dir = Einschraubrichtung. size 'M3x4', iso: 'ISO 4026' (Kegelstumpf, Standard) | 'ISO 4029' (Ringschneide)
 */
export function setScrew(asm, o = {}) {
  const iso = o.iso || 'ISO 4026';
  const { d, L } = parseSize(o.size || 'M3x4');
  const p = near(PITCH, d), s = near(HEXSOCKET, d), hex = K.hexShape(s);
  const key = `set|${iso}|${d}|${L}`;
  const rMin = d / 2 - 0.6134 * p;
  const tDepth = Math.min(L * 0.6, s * 1.1);
  const tipGeo = () => {
    if (iso === 'ISO 4029') return K.lathe([[0, -L + 0.25], [rMin * 0.5, -L], [rMin * 0.8, -L + 0.3], [rMin * 0.8, -L + 0.6], [0, -L + 0.6]], { segments: 12 });
    return null;
  };
  const N = d <= 3.2 ? 12 : 16;
  const lod0 = cached(key + '|0', () => {
    const th = lightThread(d, p, L, { chamferStart: true, chamferEnd: true, caps: false, N }); th.translate(0, -L, 0);
    const top = annulusTop(rMin * 0.97 + 0.001, hex, 0, N);
    const [w, f] = recess(hex, 0, tDepth, 6);
    const bot = K.lathe([[rMin * 0.97, -L], [0, -L]], { segments: N, closed: false });
    return K.mergeParts([th, top, w, f, bot, tipGeo()].filter(Boolean));
  });
  const lod1 = cached(key + '|1', () => {
    const r = d / 2 * 0.93, c = Math.min(p * 0.6, L * 0.2);
    const top = annulusTop(r - c + 0.001, hex, 0, 12);
    const [w, f] = recess(hex, 0, tDepth, 6);
    const body = K.lathe([[r - c, 0], [r, -c], [r, -L + c], [r - c, -L], [0, -L]], { segments: 12, closed: false });
    return K.mergeParts([top, w, f, body]);
  });
  const lod2 = cached(key + '|2', () => K.lathe([[0, 0], [d / 2 * 0.9, 0], [d / 2 * 0.9, L], [0, L]], { segments: 6 }).translate(0, -L, 0));
  const m = o.mat || 'steelBlack';
  const lod = makeLOD([lod0, lod1, lod2].map((geo) => new Mesh(geo, mat.get(m))), L);
  return register(asm, o, lod, {
    axisSign: -1, defDir: [0, -1, 0], variant: `set|${iso}|${d}x${L}|${m}`,
    name: `Gewindestift ${iso} M${fmt(d)}×${fmt(L)}`, material: o.material || '45H Stahl',
    spec: `M${fmt(d)}×${fmt(L)}, Innensechskant SW ${fmt(s)}`, norm: iso, explode: [0, L + 8, 0],
  });
}

// ---------------------------------------------------------------- Mutter, Scheibe
function nutGeometry(d, p, s, m, detail) {
  const B = new K.Builder();
  const rc = (s / 2) * 0.97, tan30 = Math.tan(30 * DEG), rCorner = s / Math.sqrt(3);
  const M = detail >= 2 ? 6 : detail ? 3 : 1;
  const corner = (i) => { const a = (i * 60 + 30) * DEG; return new Vector3(Math.cos(a) * rCorner, 0, Math.sin(a) * rCorner); };
  const yT = (rho) => Math.min(m, m - Math.max(0, rho - rc) * tan30);
  const rh = detail >= 2 ? d / 2 + 0.3 * p : d / 2 - 0.27 * p;
  const per = [];
  for (let f = 0; f < 6; f++) {
    const A = corner(f), C = corner(f + 1);
    const fn = A.clone().add(C).setY(0).normalize();
    const pts = [];
    for (let i = 0; i <= M; i++) pts.push(A.clone().lerp(C, i / M));
    per.push({ fn, pts });
  }
  const up = new Vector3(0, 1, 0), dn = new Vector3(0, -1, 0);
  for (const { fn, pts } of per) {
    // Seitenfläche
    const base = B.count;
    for (const P of pts) { const rho = Math.hypot(P.x, P.z), t = yT(rho); B.vert(new Vector3(P.x, m - t, P.z), fn); B.vert(new Vector3(P.x, t, P.z), fn); }
    for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; B.triFix(a, a + 2, a + 1, fn); B.triFix(a + 2, a + 3, a + 1, fn); }
    // Fasen + Stirnringe oben/unten
    for (const top of [true, false]) {
      const b2 = B.count;
      for (const P of pts) {
        const rho = Math.hypot(P.x, P.z), t = yT(rho), rad = new Vector3(P.x / rho, 0, P.z / rho);
        const n = rho > rc ? rad.clone().multiplyScalar(tan30).add(top ? up : dn).normalize() : (top ? up : dn);
        const ri = Math.min(rc, rho);
        B.vert(new Vector3(P.x, top ? t : m - t, P.z), n);
        B.vert(new Vector3(rad.x * ri, top ? m : 0, rad.z * ri), n);
        B.vert(new Vector3(rad.x * ri, top ? m : 0, rad.z * ri), top ? up : dn);
        B.vert(new Vector3(rad.x * rh, top ? m : 0, rad.z * rh), top ? up : dn);
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = b2 + i * 4, c = a + 4;
        const nn = top ? up : dn;
        B.triFix(a, c, a + 1, nn); B.triFix(c, c + 1, a + 1, nn);
        B.triFix(a + 2, c + 2, a + 3, nn); B.triFix(c + 2, c + 3, a + 3, nn);
      }
    }
  }
  const body = B.build();
  const bore = detail >= 2 ? lightThread(d, p, m, { internal: true, N: d <= 3.2 ? 12 : 16 }) : K.lathe([[rh, m], [rh, 0]], { segments: detail ? 12 : 6, closed: false });
  return K.mergeParts([body, bore]);
}

/**
 * Sechskantmutter ISO 4032. at = Auflagefläche, dir = Achse von der Auflage weg (Mutter liegt in +dir).
 */
export function nut(asm, o = {}) {
  const d = +String(o.size || 'M3').replace(/[^\d.]/g, '');
  const [s, m] = near(NUT, d), p = near(PITCH, d);
  const key = `nut|${d}`;
  const lods = [2, 1, 0].map((det) => cached(key + '|' + det, () => nutGeometry(d, p, s, m, det)));
  const mm = o.mat || 'steel';
  const lod = makeLOD(lods.map((g) => new Mesh(g, mat.get(mm))), s);
  return register(asm, o, lod, {
    variant: `nut|${d}|${mm}`, name: `Sechskantmutter ISO 4032 M${fmt(d)}`, material: o.material || 'A2-70',
    spec: `M${fmt(d)}, SW ${fmt(s)}, m = ${fmt(m)}`, norm: 'ISO 4032', explode: [0, m + 10, 0],
  });
}

/**
 * Scheibe ISO 7089. at = Auflagefläche, dir = Achse von der Auflage weg.
 */
export function washer(asm, o = {}) {
  const d = +String(o.size || 'M3').replace(/[^\d.]/g, '');
  const [d1, d2, h] = near(WASHER, d);
  const wl = (seg, f, q) => K.lathe(f ? [[d1 / 2, 0, f], [d2 / 2, 0, f], [d2 / 2, h, f], [d1 / 2, h, f]] : [[d1 / 2, 0], [d2 / 2, 0], [d2 / 2, h], [d1 / 2, h]], { segments: seg, closed: true, quality: q });
  const lods = [[segFor(d2, 24, 40, 3), h * 0.25, 0.34], [16, 0, 1], [8, 0, 1]].map(([seg, f, q], i) => cached(`washer|${d}|L${i}`, () => wl(seg, f, q)));
  const mm = o.mat || 'steel';
  const lod = makeLOD(lods.map((g) => new Mesh(g, mat.get(mm))), d2);
  return register(asm, o, lod, {
    variant: `washer|${d}|${mm}`, name: `Scheibe ISO 7089 ${fmt(d)}`, material: o.material || 'A2',
    spec: `Ø${fmt(d1)}/${fmt(d2)}×${fmt(h)}`, norm: 'ISO 7089', explode: [0, h + 6, 0],
  });
}

/**
 * Schraubverbindung: Schraube + Scheibe unter Kopf (+ optional Scheibe & Mutter auf der Gegenseite).
 * at = Werkstückoberfläche (Kopfseite), dir = Einschraubrichtung, grip = Klemmlänge (für Mutterposition).
 * @returns {{screw, washer?, nutWasher?, nut?}}
 */
export function screwSet(asm, o = {}) {
  const { d } = parseSize(o.size || 'M3x10');
  const dir = v3(o.dir || [0, -1, 0]).normalize();
  const at = v3(o.at || [0, 0, 0]);
  const out = {};
  let headAt = at.clone();
  const common = { parent: o.parent, step: o.step, spin: o.spin };
  if (o.washer !== false) {
    const h = near(WASHER, d)[2];
    out.washer = washer(asm, { ...common, size: 'M' + d, at: at.toArray(), dir: dir.clone().negate().toArray() });
    headAt = at.clone().addScaledVector(dir, -h);
  }
  out.screw = screw(asm, { ...common, iso: o.iso, size: o.size, at: headAt.toArray(), dir: dir.toArray(), mat: o.mat });
  if (o.grip != null && o.nut !== false) {
    const far = at.clone().addScaledVector(dir, o.grip);
    const h = near(WASHER, d)[2];
    out.nutWasher = washer(asm, { ...common, size: 'M' + d, at: far.toArray(), dir: dir.toArray() });
    out.nut = nut(asm, { ...common, size: 'M' + d, at: far.clone().addScaledVector(dir, h).toArray(), dir: dir.toArray() });
  }
  return out;
}

// ---------------------------------------------------------------- O-Ring, Feder
/**
 * O-Ring ISO 3601. id = Innen-Ø, cs = Schnurstärke. at = Ringmitte, dir = Achse.
 * material: 'EPDM' (Standard, Trinkwasser) | 'FKM' | 'VMQ' (Silikon)
 */
export function oring(asm, o = {}) {
  const id = o.id ?? 10, cs = o.cs ?? 1.5;
  const R = id / 2 + cs / 2, r = cs / 2;
  const w = o.material || 'EPDM';
  const mm = o.mat || (/fkm/i.test(w) ? 'rubberFKM' : /vmq|silikon/i.test(w) ? 'siliconeRed' : 'rubberEPDM');
  // Umfangssegmente nach Ringgröße (kleiner O-Ring braucht keine 72 Segmente)
  const tub = segFor(R * 2, 24, 64, 2.2);
  const lods = [[10, tub], [6, Math.max(16, Math.round(tub / 2))], [4, 10]].map(([a, b], i) => cached(`or|${id}|${cs}|L${i}`, () => K.torus(R, r, { radial: a, tubular: b })));
  const lod = makeLOD(lods.map((g) => new Mesh(g, mat.get(mm))), id + 2 * cs);
  return register(asm, o, lod, {
    variant: `or|${id}|${cs}|${w}`, name: `O-Ring ${fmt(id)}×${fmt(cs)} ${w}`, material: w,
    spec: `ISO 3601, d1 = ${fmt(id)} mm, d2 = ${fmt(cs)} mm, ${w} 70 Shore A`, norm: 'ISO 3601', explode: [0, 6, 0],
  });
}

/**
 * Schraubendruckfeder. at = Auflage unten, dir = Federachse. dOuter, dWire, length (ungespannt), turns (federnd).
 * part.setLength(mm) staucht die Feder (für Animation).
 */
export function spring(asm, o = {}) {
  const dO = o.dOuter ?? 8, dw = o.dWire ?? 0.8, L = o.length ?? 20, n = o.turns ?? 6;
  const k = `spr|${dO}|${dw}|${L}|${n}`;
  const g0 = cached(k + '|0', () => K.spring(dO, dw, L, n, { radial: 8, segmentsPerTurn: segFor(dO, 16, 24, 2) }));
  const g1 = cached(k + '|1', () => K.spring(dO, dw, L, n, { radial: 5, segmentsPerTurn: 10 }));
  const g2 = cached(k + '|2', () => K.lathe([[dO / 2 - dw, 0], [dO / 2, 0], [dO / 2, L], [dO / 2 - dw, L]], { segments: 8, closed: true }));
  const mm = o.mat || 'springSteel';
  const lod = makeLOD([g0, g1, g2].map((g) => new Mesh(g, mat.get(mm))), Math.max(L, dO));
  const p = register(asm, o, lod, {
    variant: `spr|${dO}|${dw}|${L}|${n}`, name: `Druckfeder Ø${fmt(dO)}×${fmt(dw)}×${fmt(L)}`, material: o.material || '1.4310',
    spec: `Da ${fmt(dO)}, d ${fmt(dw)}, L0 ${fmt(L)}, n ${n} federnd, Enden angelegt`, norm: 'DIN EN 13906-1', explode: [0, 0, 0],
  });
  p.setLength = (len) => { p.object.scale.y = Math.max(0.05, len / L); };
  return p;
}

// ---------------------------------------------------------------- Ohrklemme
/**
 * 1-Ohr-Schlauchschelle (Ohrklemme). d = Klemm-Ø (Schlauch-Außen-Ø), width Bandbreite (5|7).
 * at = Mitte auf der Schlauchachse, dir = Schlauchachse, spin = Lage des Ohrs um die Achse (Ohr zeigt lokal nach +X).
 */
export function earClamp(asm, o = {}) {
  const d = o.d ?? 10, b = o.width ?? 5, t = o.thickness ?? 0.6;
  const R = d / 2 + t / 2, ew = Math.min(o.earWidth ?? Math.max(5, d * 0.6), R * 1.6), eh = o.earHeight ?? Math.max(2.5, d * 0.28);
  const key = `ear|${d}|${b}`;
  const pathPts = (n) => {
    const w = ew / 2, a0 = Math.asin(Math.min(0.95, w / R)), pts = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((2 * Math.PI - 2 * a0) * i) / n; pts.push([Math.cos(a) * R, 0, Math.sin(a) * R]); }
    const xb = Math.cos(a0) * R;
    pts.push([xb + eh * 0.45, 0, -w * 0.98], [xb + eh * 0.9, 0, -w * 0.7], [xb + eh, 0, -w * 0.25], [xb + eh * 0.93, 0, 0], [xb + eh, 0, w * 0.25], [xb + eh * 0.9, 0, w * 0.7], [xb + eh * 0.45, 0, w * 0.98]);
    return pts;
  };
  // Bandkanten als Fase (statt Radius mit je 6 Zwischenpunkten); Pfad mit ~96 Stützstellen, Ohr bleibt rund
  const prof = [[-t / 2, -b / 2, -0.08], [t / 2, -b / 2, -0.08], [t / 2, b / 2, -0.08], [-t / 2, b / 2, -0.08]];
  const g0 = cached(key + '|0', () => K.sweep(prof, K.curve(pathPts(36), true), { closed: true, up: [0, 1, 0], segments: 96 }));
  const g1 = cached(key + '|1', () => K.sweep([[-t / 2, -b / 2], [t / 2, -b / 2], [t / 2, b / 2], [-t / 2, b / 2]], K.curve(pathPts(16), true), { closed: true, up: [0, 1, 0], segments: 40 }));
  const g2 = cached(key + '|2', () => K.lathe([[R - t / 2, 0], [R + t / 2, 0], [R + t / 2, b], [R - t / 2, b]], { segments: 10, closed: true }).translate(0, -b / 2, 0));
  const mm = o.mat || 'steel';
  const lod = makeLOD([g0, g1, g2].map((g) => new Mesh(g, mat.get(mm))), d + eh * 2);
  return register(asm, o, lod, {
    variant: `ear|${d}|${b}`, name: `Ohrklemme 1-Ohr ${fmt(d)} mm`, material: o.material || '1.4301',
    spec: `Klemmbereich Ø${fmt(d)}, Band ${fmt(b)}×${fmt(t)}, Ohrbreite ${fmt(ew)}`, norm: 'Werknorm 1-Ohr', explode: [eh + 8, 0, 0],
  });
}

// ---------------------------------------------------------------- Push-In
const PUSH_END = new Map();
function pushEnd(D, detail) {
  const k = `${D}|${detail}`;
  if (!PUSH_END.has(k)) PUSH_END.set(k, pushEndBuild(D, detail));
  return PUSH_END.get(k);
}
function pushEndBuild(D, detail) {
  // eine Steckseite entlang +Y ab y = 0: Körper, Löserring, Spannzange (Finger + Krallen), O-Ring
  const Rb = D * 1.02 + 1.2, Lb = D * 1.35 + 7, rI = D / 2 + 0.05;
  const seg = detail >= 2 ? 28 : detail ? 16 : 8;
  const parts = [];
  // Körper hohl: Rohranschlag (Ø D−2), O-Ring-Nut, Aufnahme für Spannzange
  // LOD1/2: Innenkontur (Nut, Spannzangensitz) ist nicht sichtbar → vereinfachtes Profil
  const body = detail >= 2 ? K.lathe([
    [D / 2 - 1, 0], [Rb, 0], [Rb, Lb, 0.6], [D / 2 + 1.25, Lb], [D / 2 + 1.25, Lb - 7], [rI + 0.1, Lb - 7.6], [rI + 0.1, Lb - 8.3],
    [D / 2 + 1.5, Lb - 8.4], [D / 2 + 1.5, Lb - 10], [rI, Lb - 10.1], [rI, Lb - 11], [D / 2 - 1, Lb - 11.3],
  ], { segments: seg, closed: true, quality: 0.5 }) : K.lathe([[D / 2 - 1, 0], [Rb, 0], [Rb, Lb, detail ? 0.6 : 0], [D / 2 + 1.25, Lb], [D / 2 + 1.25, Lb - 7], [D / 2 - 1, Lb - 7]], { segments: seg, closed: true, quality: 0.2 });
  parts.push({ geo: body, mat: 'bodyMat' });
  // Löserring (Kragen) + Hülse
  const Rr = D / 2 + 1.15;
  const collar = detail >= 2
    ? K.lathe([[rI + 0.15, Lb - 6], [Rr - 0.25, Lb - 6], [Rr - 0.25, Lb + 0.4], [D * 0.78 + 0.8, Lb + 0.6, 0.3], [D * 0.78 + 0.8, Lb + 2.8, 0.4], [rI + 0.15, Lb + 2.8, 0.2]], { segments: seg, closed: true, quality: 0.5 })
    : K.lathe([[rI + 0.15, Lb - 1], [D * 0.78 + 0.8, Lb - 1], [D * 0.78 + 0.8, Lb + 2.8], [rI + 0.15, Lb + 2.8]], { segments: seg, closed: true });
  parts.push({ geo: collar, mat: 'ringMat' });
  if (detail >= 2) {
    // Spannzangen-Finger mit Edelstahlkrallen
    const n = 6;
    for (let i = 0; i < n; i++) {
      const f = K.lathe([[rI + 0.1, Lb - 7.5], [rI + 0.6, Lb - 7.5], [rI + 0.6, Lb - 6], [rI + 0.1, Lb - 6]], { segments: 4, phiStart: i * 60 + 6, phiLength: 48, closed: true });
      parts.push({ geo: f, mat: 'ringMat' });
      const claw = K.lathe([[D / 2 - 0.12, Lb - 7.6], [rI + 0.45, Lb - 7.9], [rI + 0.45, Lb - 7.5], [D / 2 + 0.05, Lb - 7.45]], { segments: 3, phiStart: i * 60 + 10, phiLength: 40, closed: true });
      parts.push({ geo: claw, mat: 'steel' });
    }
    parts.push({ geo: K.torus(D / 2 + 0.75, 0.7, { radial: 6, tubular: 24 }).translate(0, Lb - 9.2, 0), mat: 'rubberEPDM' });
  }
  return { parts, Rb, Lb, insert: Lb - 11 };
}

/**
 * Push-In-Steckverbinder für Rohr-Außen-Ø `tube` (mm).
 * type: 'straight' (Verbinder gerade, Enden ±Y) | 'elbow' (Winkel 90°, Enden +Y, +X) | 'tee' (Enden ±Y, +X) | 'male' (Einschraub G1/8, Steckseite +Y, Gewinde −Y)
 * at = Körpermitte, dir = lokale +Y-Achse, spin dreht +X (2. Abgang) um die Achse.
 * part.meta.ends = [{ pos, dir }] Welt-mm: Rohrende-Anschlagpunkte und Abgangsrichtungen.
 */
export function pushIn(asm, o = {}) {
  const D = o.tube ?? 6, type = o.type || 'straight';
  const body = o.bodyMat || 'plasticWhite', ringM = o.ringMat || 'plasticBlue';
  const key = `pi|${D}|${type}`;
  const resolve = (list) => list.map((e) => ({ ...e, mat: e.mat === 'bodyMat' ? body : e.mat === 'ringMat' ? ringM : e.mat }));
  const ends = { straight: [[0, 0, 0], [180, 0, 0]], elbow: [[0, 0, 0], [0, 0, -90]], tee: [[0, 0, 0], [180, 0, 0], [0, 0, -90]], male: [[0, 0, 0]] }[type];
  const levels = [2, 1, 0].map((det) => {
    const list = [];
    const e = pushEnd(D, det);
    // Geometrien je Material verschmolzen und gecacht (statt ~17 Einzel-Meshes je Verbinder)
    const geoKey = `${key}|${det}`;
    if (!GEO.has(geoKey + '|list')) {
      for (const r of ends) for (const pp of e.parts) list.push({ geo: K.xform(pp.geo.clone(), { rot: r }), mat: pp.mat });
      if (type === 'elbow' || type === 'tee') list.push({ geo: K.lathe([[0, -e.Rb], [e.Rb * 0.7, -e.Rb * 0.7], [e.Rb, 0], [e.Rb * 0.7, e.Rb * 0.7], [0, e.Rb]], { segments: det ? 16 : 8 }), mat: 'bodyMat' });
      if (type === 'male') {
        const s = D * 1.6 + 3;
        list.push({ geo: K.extrude(K.hexShape(s), 5, { bevel: det >= 2 ? 0.4 : 0, bevelSegments: 1, axis: 'y' }).translate(0, -5, 0), mat: 'bodyMat' });
        list.push({ geo: (det >= 2 ? lightThread(9.73, 0.907, 7, { N: 16, chamferEnd: false }) : K.cylinder(4.6, 7, { chamfer: 0.5, segments: det ? 12 : 8 })).translate(0, -12, 0), mat: 'bodyMat' });
      }
      GEO.set(geoKey + '|list', list);
    }
    return mergedLevel(`${geoKey}|${body}|${ringM}`, resolve(GEO.get(geoKey + '|list')));
  });
  const e = pushEnd(D, 0);
  const lod = makeLOD(levels, e.Lb * 2 + 3);
  const endDirs = ends.map((r) => new Vector3(0, 1, 0).applyEuler(new Euler(...r.map((a) => a * DEG))));
  const label = { straight: 'gerade', elbow: 'Winkel 90°', tee: 'T-Stück', male: 'Einschraub G1/8' }[type];
  return register(asm, o, lod, {
    variant: `pi|${D}|${type}|${body}|${ringM}`, name: `Push-In ${label} für Rohr Ø${fmt(D)}`, material: o.material || 'POM',
    spec: `Steckanschluss Ø${fmt(D)}, Spannzange POM mit Edelstahlkralle, O-Ring EPDM, Löserring`, norm: 'Push-In', explode: [0, 0, 0],
    meta: (pl) => ({ ends: endDirs.map((dv) => ({ pos: toWorld(pl, dv.x * e.insert, dv.y * e.insert, dv.z * e.insert), dir: localDir(pl, dv.x, dv.y, dv.z).toArray().map((v) => +v.toFixed(4)) })) }),
  });
}

// ---------------------------------------------------------------- Faston
/**
 * Flachsteckhülse 6,3 mm (type 'female', vollisoliert, mit Rastnase) oder Flachstecker (type 'male', Platinen-/Relaisfahne).
 * female: at = Stecköffnung (Mitte), dir = Richtung zum Kabel (Kabelabgang bei at + dir·21 → part.meta.wireExit).
 * male:   at = Fußpunkt der Fahne, dir = Steckrichtung (Fahne zeigt nach dir).
 * color: 'red' | 'blue' | 'yellow' (Isolierhülse) ; insulated: true
 */
export function faston(asm, o = {}) {
  const type = o.type || 'female', w = o.size ?? 6.3;
  const color = o.color || 'red';
  const sleeveMat = o.sleeveMat || { red: 'plasticRed', blue: 'plasticBlue', yellow: 'wireYellow' }[color] || 'plasticRed';
  const key = `fa|${type}|${w}`;
  if (type === 'male') {
    const geo = (det) => cached(`${key}|${det}`, () => {
      // Fahne in XY (Y = Steckrichtung), Dicke 0,8 in Z
      const g =K.extrude(K.polyShape([[-w / 2, 0], [w / 2, 0], [w / 2, 7.2, -0.6], [w / 2 - 0.9, 7.8], [-w / 2 + 0.9, 7.8], [-w / 2, 7.2, -0.6]], det ? [K.circleShape(0.8, 0, 4.8, det >= 2 ? 12 : 8)] : []), 0.8, { bevel: det >= 2 ? 0.1 : 0, bevelSegments: 1 }).translate(0, 0, -0.4);
      const legs = [-1.5, 1.5].map((x) => (det >= 2 ? K.roundedBox(1.2, 3.5, 0.8, 0.15, { segments: 1 }) : K.box(1.2, 3.5, 0.8)).translate(x, -1.75, 0));
      return K.mergeParts([g, ...legs]);
    });
    const lod = makeLOD([2, 1, 0].map((det) => new Mesh(geo(det), mat.get(o.mat || 'tin'))), 11);
    return register(asm, o, lod, {
      variant: `fa|male|${w}`, name: `Flachstecker ${fmt(w)}×0,8`, material: o.material || 'CuZn37',
      spec: `DIN 46244 / IEC 61210, ${fmt(w)}×0,8 mm, verzinnt, Rastloch Ø1,6`, norm: 'IEC 61210', explode: [0, 0, 0],
    });
  }
  const L = 21;
  const metal = (det) => cached(`${key}|m|${det}`, () => {
    const t = 0.32, hw = w / 2 + 0.25;
    const prof = [[-1.25, 1.15], [-hw, 1.15, 0.45], [-hw, 0, 0.3], [hw, 0, 0.3], [hw, 1.15, 0.45], [1.25, 1.15]];
    // Metallteil ist bei Vollisolierung fast ganz verdeckt → wenig Segmente; Rastnase bleibt in LOD0
    const chan = K.extrude(K.thickPolyline(prof, t, { quality: det >= 2 ? 0.34 : 0.2 }), 7.6, { bevel: det >= 2 ? 0.05 : 0, bevelSegments: 1, curveSegments: 2 });
    chan.rotateX(-Math.PI / 2); // Extrusion +Z → +Y ; Profil-y → −Z
    const parts = [chan];
    const plate = (det >= 2 ? K.roundedBox(2.6, 2.2, t, 0.1, { segments: 1 }) : K.box(2.6, 2.2, t)).translate(0, 8.6, -t / 2); parts.push(plate);
    const crimp = K.lathe([[0.85, 0], [1.15, 0], [1.15, 3.8], [0.85, 3.8]], { segments: det >= 2 ? 12 : 8, closed: true }).translate(0, 9.6, 0).translate(0, 0, -1.0); parts.push(crimp);
    const ins = K.lathe([[1.45, 0], [1.75, 0], [1.75, 3.2], [1.45, 3.2]], { segments: det >= 2 ? 12 : 8, closed: true }).translate(0, 14.2, -1.0); parts.push(ins);
    if (det >= 2) {
      // Rastnase: ausgestellte Lasche unter der Grundplatte
      const lance = K.roundedBox(1.5, 2.6, 0.3, 0.1, { segments: 1 }); lance.rotateX(-14 * DEG); lance.translate(0, 3.6, t * 0.9);
      parts.push(lance);
    }
    return K.mergeParts(parts);
  });
  const sleeve = (det) => cached(`${key}|s|${det}`, () => {
    const q = det >= 2 ? 0.5 : 0.25;
    const front = K.rectLathe(w + 2.4, 4.4, 1.2, [[0.6, -0.6], [1.2, -0.6, 0.3], [1.2, 9.2, 0.3], [0.6, 9.2]], { closed: true, cornerSegments: det >= 2 ? 3 : det ? 2 : 1, quality: q });
    front.translate(0, 0, -0.75);
    const back = K.lathe([[2.0, 9.0], [2.55, 9.0, 0.3], [2.25, 18], [2.1, L, 0.3], [1.65, L], [1.75, 18], [2.0, 9.2]], { segments: det >= 2 ? 16 : det ? 10 : 6, closed: true, quality: q });
    back.translate(0, 0, -1.0);
    return K.mergeParts([front, back]);
  });
  const levels = [2, 1, 0].map((det) => group([{ geo: metal(det), mat: o.mat || 'tin' }, ...(o.insulated === false ? [] : [{ geo: sleeve(det), mat: sleeveMat }])]));
  const lod = makeLOD(levels, L);
  const gauge = { red: '0,5–1,5 mm²', blue: '1,5–2,5 mm²', yellow: '4–6 mm²' }[color] || '';
  return register(asm, o, lod, {
    variant: `fa|female|${w}|${color}`, name: `Flachsteckhülse ${fmt(w)} vollisoliert ${color === 'red' ? 'rot' : color === 'blue' ? 'blau' : 'gelb'}`, material: o.material || 'CuZn37',
    spec: `${fmt(w)}×0,8 mm, Rastnase, Leiter ${gauge}, Isolierhülse PVC`, norm: 'IEC 61210', explode: [0, 14, 0],
    meta: (pl) => ({ wireExit: toWorld(pl, 0, L, -1.0) }),
  });
}

// ---------------------------------------------------------------- Kabelbinder
/**
 * Kabelbinder um ein Bündel. d = Bündel-Ø, width = Bandbreite (2,5|3,6|4,8).
 * at = Bündelmitte, dir = Bündelachse, spin = Lage des Kopfes (lokal +X).
 */
export function cableTie(asm, o = {}) {
  const d = o.d ?? 8, bw = o.width ?? 2.5, t = bw >= 3.6 ? 1.2 : 1.0;
  const R = d / 2 + t / 2, hh = 3.0 + t, hl = bw * 1.5 + 1.2, ht = bw + 1.4;
  const key = `ct|${d}|${bw}`;
  const fb = det => (det >= 2 ? -0.2 : 0); // Bandkante: Fase statt Radius
  const band = (det) => cached(`${key}|b|${det}`, () => K.sweep([[-t / 2, -bw / 2, fb(det)], [t / 2, -bw / 2, fb(det)], [t / 2, bw / 2, fb(det)], [-t / 2, bw / 2, fb(det)]], K.curve(Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * Math.PI * 2) * R, 0, Math.sin((i / 24) * Math.PI * 2) * R]), true), { closed: true, up: [0, 1, 0], segments: det >= 2 ? segFor(d, 32, 56, 4) : det ? 20 : 10 }));
  const head = (det) => cached(`${key}|h|${det}`, () => {
    // Kopf: Block mit Durchgangsschlitz (Shape in X/Y = radial/axial, extrudiert entlang Z = Bandrichtung)
    const sh = K.roundedRectShape(hh, ht, det ? 0.5 : 0);
    if (det) sh.holes.push(K.roundedRectShape(t + 0.25, bw + 0.25, 0.1, -hh / 2 + 0.6 + t / 2, 0));
    const g = K.extrude(sh, hl, { bevel: det >= 2 ? 0.25 : 0, bevelSegments: 1, curveSegments: det >= 2 ? 3 : 2, center: true });
    g.translate(R + hh / 2 - t / 2 - 0.1, 0, 0);
    return g;
  });
  const tail = (det) => cached(`${key}|t|${det}`, () => {
    // Seitenansicht: a = entlang Band, b = Dicke (oben Rastzähne) → extrudiert über Bandbreite
    const len = o.tail ?? 4, pts = [[0, 0], [len, 0], [len, t]];
    if (det >= 2) for (let x = len - 0.6; x > 0.3; x -= 0.6) pts.push([x + 0.15, t - 0.22], [x, t]);
    pts.push([0, t]);
    const g = K.extrude(K.polyShape(pts), bw, { bevel: 0.05 });
    // a → −Z, b → +X (radial), Breite → +Y
    K.xform(g, new THREE.Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, 1, 0)));
    return g.translate(R + 0.5 - t / 2, -bw / 2, -hl / 2);
  });
  const mm = o.mat || 'nylon';
  const levels = [2, 1, 0].map((det) => mergedLevel(`${key}|${det}`, [{ geo: band(det), mat: mm }, { geo: head(det), mat: mm }, ...(det ? [{ geo: tail(det), mat: mm }] : [])]));
  const lod = makeLOD(levels, d + 2 * hh);
  return register(asm, o, lod, {
    variant: `ct|${d}|${bw}|${mm}`, name: `Kabelbinder ${fmt(bw)}×${Math.round(Math.PI * d + 40)}`, material: o.material || 'PA66',
    spec: `Band ${fmt(bw)}×${fmt(t)}, Bündel Ø${fmt(d)}, Kopf mit Rastzunge`, norm: 'DIN EN 62275', explode: [0, 0, 0],
  });
}

// ---------------------------------------------------------------- Gummilager
/**
 * Gummilager. type 'buffer' (Gummi-Metall-Puffer, Gewindebolzen beidseitig) | 'grommet' (Tülle mit Nut für Blech).
 * buffer: at = Unterseite, dir = Achse. d, h, thread 'M3'|'M4', studLength.
 * grommet: at = Mitte der Nut (Blechebene), dir = Achse. d (außen), h (gesamt), sheet (Blechdicke), bore (Innen-Ø)
 */
export function rubberMount(asm, o = {}) {
  const type = o.type || 'buffer';
  if (type === 'grommet') {
    const D = o.d ?? 12, h = o.h ?? 8, s = o.sheet ?? 1.2, bore = o.bore ?? 4, rg = o.grooveD != null ? o.grooveD / 2 : D / 2 - 1.8;
    const prof = [[bore / 2, -h / 2, 0.3], [D / 2, -h / 2, 0.8], [D / 2, -s / 2 - 0.2, 0.2], [rg, -s / 2, 0.15], [rg, s / 2, 0.15], [D / 2, s / 2 + 0.2, 0.2], [D / 2, h / 2, 0.8], [bore / 2, h / 2, 0.3]];
    const lods = [[segFor(D, 20, 32, 2), 0.4], [14, 0.2], [8, 0.01]].map(([seg, q], i) => cached(`gr|${D}|${h}|${s}|${bore}|L${i}`, () => K.lathe(i === 2 ? prof.map((p) => [p[0], p[1]]) : prof, { segments: seg, closed: true, quality: q })));
    const mm = o.mat || 'rubber';
    const lod = makeLOD(lods.map((g) => new Mesh(g, mat.get(mm))), D);
    return register(asm, o, lod, {
      variant: `gr|${D}|${h}|${s}|${bore}`, name: `Gummitülle Ø${fmt(D)}×${fmt(h)}`, material: o.material || 'EPDM',
      spec: `für Blech ${fmt(s)} mm, Bohrung Ø${fmt(bore)}, Nut-Ø ${fmt(rg * 2)}, 50 Shore A`, norm: 'Schwingungsdämpfer', explode: [0, h, 0],
    });
  }
  const D = o.d ?? 10, h = o.h ?? 8, th = o.thread || 'M3', td = +th.replace(/\D/g, '') || 3, sl = o.studLength ?? 6, p = near(PITCH, td);
  const key = `rb|${D}|${h}|${td}|${sl}`;
  const geo = (det) => cached(`${key}|${det}`, () => {
    const seg = det >= 2 ? segFor(D, 20, 32, 2) : det ? 14 : 8, q = det >= 2 ? 0.5 : 0.2;
    const rub = K.lathe([[0, 0.6], [D / 2, 0.6, 0.6], [D / 2 * 0.86, h / 2], [D / 2, h - 0.6, 0.6], [0, h - 0.6]], { segments: seg, quality: q });
    const plA = K.cylinder(D / 2 * 0.92, 0.6, { chamfer: det ? 0.15 : 0, segments: seg });
    const plB = K.cylinder(D / 2 * 0.92, 0.6, { chamfer: det ? 0.15 : 0, segments: seg }).translate(0, h - 0.6, 0);
    const stA = det >= 2 ? lightThread(td, p, sl, { chamferEnd: false, N: 12 }) : K.cylinder(td / 2 * 0.93, sl, { segments: det ? 10 : 6 });
    stA.translate(0, -sl, 0);
    const stB = det >= 2 ? lightThread(td, p, sl, { chamferStart: false, N: 12 }) : K.cylinder(td / 2 * 0.93, sl, { segments: det ? 10 : 6 });
    stB.translate(0, h, 0);
    return { rub, metal: K.mergeParts([plA, plB, stA, stB]) };
  });
  const levels = [2, 1, 0].map((det) => { const g = geo(det); return group([{ geo: g.rub, mat: o.mat || 'rubber' }, { geo: g.metal, mat: 'steelZinc' }]); });
  const lod = makeLOD(levels, h + 2 * sl);
  return register(asm, o, lod, {
    variant: `rb|${D}|${h}|${th}|${sl}`, name: `Gummi-Metall-Puffer Ø${fmt(D)}×${fmt(h)} ${th}`, material: o.material || 'NBR',
    spec: `Typ A, ${th}×${fmt(sl)} beidseitig, NBR 55 Shore A`, norm: 'Schwingungsdämpfer', explode: [0, 0, 0],
  });
}

// ---------------------------------------------------------------- Stift, Sicherungsring
/** Zylinderstift ISO 8734. at = Mitte, dir = Achse. d, length */
export function dowel(asm, o = {}) {
  const d = o.d ?? 3, L = o.length ?? 12;
  const lods = [16, 10, 6].map((seg) => cached(`dw|${d}|${L}|${seg}`, () => K.lathe([[0, 0], [d / 2, 0, -Math.min(0.3, d * 0.1)], [d / 2, L, Math.min(0.6, d * 0.2)], [0, L]], { segments: seg, quality: seg > 10 ? 0.5 : 0.2 }).translate(0, -L / 2, 0)));
  const lod = makeLOD(lods.map((g) => new Mesh(g, mat.get(o.mat || 'steelPolished'))), L);
  return register(asm, o, lod, {
    variant: `dw|${d}|${L}`, name: `Zylinderstift ISO 8734 ${fmt(d)}×${fmt(L)}`, material: o.material || '1.4305',
    spec: `Ø${fmt(d)} m6 × ${fmt(L)}, gehärtet`, norm: 'ISO 8734', explode: [0, L + 6, 0],
  });
}
/** Sicherungsring für Wellen DIN 471. d = Wellen-Ø. at = Ringmitte (Nutebene), dir = Achse. */
export function circlip(asm, o = {}) {
  const d = o.d ?? 8;
  const s = d < 10 ? 0.8 : 1, b = d * 0.12 + 0.6, ri = d * 0.46, ro = ri + b;
  const geo = (det) => cached(`cl|${d}|${det}`, () => {
    const gap = 22 * DEG, n = det >= 2 ? 28 : det ? 16 : 10, pts = [];
    for (let i = 0; i <= n; i++) { const a = gap + ((2 * Math.PI - 2 * gap) * i) / n; pts.push([Math.cos(a) * ro * (1 - 0.06 * Math.cos(a)), Math.sin(a) * ro]); }
    const lug = b * 1.2;
    pts.push([Math.cos(-gap) * ro + lug * 0.6, Math.sin(-gap) * ro - lug * 0.2, 0.6], [Math.cos(-gap) * ri + lug * 0.2, Math.sin(-gap) * ri - 0.2]);
    for (let i = n; i >= 0; i--) { const a = gap + ((2 * Math.PI - 2 * gap) * i) / n; pts.push([Math.cos(a) * ri, Math.sin(a) * ri]); }
    pts.push([Math.cos(gap) * ri + lug * 0.2, Math.sin(gap) * ri + 0.2], [Math.cos(gap) * ro + lug * 0.6, Math.sin(gap) * ro + lug * 0.2, 0.6]);
    const sh = K.polyShape(pts);
    if (det) for (const sg of [-1, 1]) sh.holes.push(K.circleShape(Math.max(0.4, b * 0.22), Math.cos(sg * gap) * (ri + ro) / 2 + lug * 0.35, Math.sin(sg * gap) * (ri + ro) / 2 + sg * lug * 0.05, det >= 2 ? 10 : 6));
    return K.extrude(sh, s, { bevel: det >= 2 ? 0.08 : 0, bevelSegments: 1, curveSegments: 2, axis: 'y' }).translate(0, -s / 2, 0);
  });
  const lod = makeLOD([2, 1, 0].map((det) => new Mesh(geo(det), mat.get(o.mat || 'steelBlack'))), ro * 2);
  return register(asm, o, lod, {
    variant: `cl|${d}`, name: `Sicherungsring DIN 471 ${fmt(d)}×${fmt(s)}`, material: o.material || 'Federstahl',
    spec: `Welle Ø${fmt(d)}, s = ${fmt(s)}`, norm: 'DIN 471', explode: [0, 8, 0],
  });
}

// ---------------------------------------------------------------- Meterware (Schlauch, Leitung)
/**
 * Schlauch als Teil entlang Punkten (Welt-mm der Baugruppe). od/id Außen-/Innen-Ø, bend = Biegeradius.
 * material: 'VMQ' (Silikon, Standard) | 'PTFE' | 'PA12'
 */
export function hose(asm, o = {}) {
  const od = o.od ?? 6, id = o.id ?? 4, w = o.material || 'VMQ';
  const geo = K.hose(o.points, od / 2, id / 2, { bend: o.bend ?? od * 2, radial: o.radial ?? 20 });
  const len = K.route(o.points, o.bend ?? od * 2).getLength();
  const mm = o.mat || (/ptfe/i.test(w) ? 'plasticWhite' : /pa/i.test(w) ? 'plasticNatural' : 'silicone');
  return registry.part(asm, {
    number: o.number ?? normNumber(`hose|${od}|${id}|${w}`), name: o.name ?? `Schlauch ${w} Ø${fmt(od)}×${fmt(id)}`,
    material: w, spec: o.spec ?? `Ø${fmt(od)}×${fmt(id)} mm, L = ${Math.round(len)} mm`, mesh: geo, mat: mm,
    parent: o.parent, explode: o.explode, step: o.step, norm: 'Meterware', castShadow: true, meta: { length: len, ...(o.meta || {}) },
  });
}
/**
 * Einzelader / Leitung. d = Außen-Ø (z. B. 1,6 für 0,5 mm²), color: 'wireRed' usw. oder Material.
 */
export function wire(asm, o = {}) {
  const d = o.d ?? 1.6;
  const geo = K.tube(o.points, d / 2, { bend: o.bend ?? d * 3, radial: o.radial ?? 8 });
  const len = K.route(o.points, o.bend ?? d * 3).getLength();
  const mm = o.mat || o.color || 'wireBlack';
  return registry.part(asm, {
    number: o.number ?? normNumber(`wire|${d}|${typeof mm === 'string' ? mm : 'x'}`), name: o.name ?? `Leitung H05V-K ${o.cross || '0,75'} mm²`,
    material: o.material || 'PVC', spec: o.spec ?? `Ø${fmt(d)} mm, L = ${Math.round(len)} mm`, mesh: geo, mat: mm,
    parent: o.parent, explode: o.explode, step: o.step, norm: 'Meterware', castShadow: false, meta: { length: len, ...(o.meta || {}) },
  });
}
