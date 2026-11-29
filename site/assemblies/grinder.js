// Brühwerk 2 — Mühle (grinder, Nr. 500–599, order 50)
// Kegelmahlwerk mit echter Schneidengeometrie, Schneckengetriebe, Mahlgradverstellung mit Stellmotor,
// Bohnenbehälter mit Aromadeckel, Mehlschacht mit Dosierklappe (Hubmagnet + Feder), Pulverschacht.
// Alle Maße in mm (Welt), Winkel in Grad. Zone x[-50,60] y[255,345] z[-60,170]; Behälter ragt oben aus dem Deckel.
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180;
// Mahlwerksachse (senkrecht)
const AX = 6, AZ = 95;
// Mahlmotor / Schnecke (Achse entlang Z)
const MX = -23.5, MY = 286, MR = 25; // Motor-Topfradius (Ø50)
// Stellmotor (Achse senkrecht), Winkel 53,13° (Richtung 0,6 / 0,8)
const ST_ANG = 53.13, ST_R = 45; // Achsabstand Zahnkranz Z72 m1 ↔ Ritzel Z18 m1
const SX = AX + ST_R * Math.cos(ST_ANG * D2R), SZ = AZ + ST_R * Math.sin(ST_ANG * D2R);
// Mehlschacht-Auslass
const CH = [38, 255.5, 32];
// Pulverschacht-Achse
const PX = 39, PZ = 12;
// Verstellung: 12° je Raststufe, Hub 0,0125 mm/° (±0,6 mm bei Stufe 1…9)
const DEG_PER_STEP = 12, LIFT_PER_DEG = 0.6 / 48;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const frac = (f) => f - Math.floor(f);
/** Punkt auf Polarkoordinaten um die Mahlachse (Winkel von +X Richtung +Z) */
const polar = (r, deg, y) => [AX + r * Math.cos(deg * D2R), y, AZ + r * Math.sin(deg * D2R)];
/** Rotation, die lokales +X radial auf Winkel deg dreht */
const radRot = (deg) => [0, -deg, 0];
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ------------------------------------------------------------------ lokale Geometrie-Helfer
/** Geschlossener Ringkörper aus Außen- und Innen-Ringfolgen (gleiche Punktzahl je Ring) – Stirnflächen mit eigenen Kanten. */
function ringSolid(O, I) {
  const ny = O.length, n = O[0].length, pos = [], idx = [];
  const push = (p) => { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; };
  const go = O.map((row) => row.map(push)), gi = I.map((row) => row.map(push));
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < n; i++) {
    const i1 = (i + 1) % n;
    let a = go[j][i], b = go[j][i1], c = go[j + 1][i1], d = go[j + 1][i];
    idx.push(a, b, c, a, c, d);
    a = gi[j][i]; b = gi[j][i1]; c = gi[j + 1][i1]; d = gi[j + 1][i];
    idx.push(a, c, b, a, d, c);
  }
  const cap = (j, top) => {
    const o = O[j].map(push), q = I[j].map(push);
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n;
      if (top) idx.push(o[i], o[i1], q[i1], o[i], q[i1], q[i]);
      else idx.push(o[i1], o[i], q[i], o[i1], q[i], q[i1]);
    }
  };
  cap(0, false); cap(ny - 1, true);
  return finishGeo(pos, idx);
}
/** Indizierte Geometrie bauen, Winding über Volumenvorzeichen korrigieren, Normalen berechnen */
function finishGeo(pos, idx) {
  let v = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (v < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
/** Ringe eines Drehkörpers mit winkel-/höhenabhängigem Radius r(t, y) (t rad, Winkel von +X Richtung +Z) */
function revRings(rf, ys, n) {
  return ys.map((y) => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, r = rf(t, y); return [r * Math.cos(t), y, r * Math.sin(t)]; }));
}
const range = (a, b, step) => { const out = []; const n = Math.max(1, Math.round((b - a) / step)); for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n); return out; };
/** n Punkte gleichmäßig auf dem Umfang eines abgerundeten Rechtecks (Start +X-Mitte, gegen den Uhrzeigersinn in XZ) */
function rrRing(cx, cz, w, d, r, y, n) {
  const a = w / 2, b = d / 2; r = Math.min(r, a, b);
  const segs = [];
  const line = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0); if (L > 1e-6) segs.push({ L, f: (t) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t] }); };
  const arc = (ox, oz, a0) => { const L = (Math.PI / 2) * r; if (L > 1e-6) segs.push({ L, f: (t) => { const q = a0 + (Math.PI / 2) * t; return [ox + r * Math.cos(q), oz + r * Math.sin(q)]; } }); };
  line(a, 0, a, b - r); arc(a - r, b - r, 0); line(a - r, b, -a + r, b); arc(-a + r, b - r, Math.PI / 2);
  line(-a, b - r, -a, -b + r); arc(-a + r, -b + r, Math.PI); line(-a + r, -b, a - r, -b); arc(a - r, -b + r, 1.5 * Math.PI); line(a, -b + r, a, 0);
  const tot = segs.reduce((s, q) => s + q.L, 0), out = [];
  for (let i = 0; i < n; i++) {
    let s = (i / n) * tot, k = 0;
    while (k < segs.length - 1 && s > segs[k].L) { s -= segs[k].L; k++; }
    const [x, z] = segs[k].f(Math.min(1, s / segs[k].L));
    out.push([cx + x, y, cz + z]);
  }
  return out;
}
/** Hohler Loft durch abgerundete Rechteck-Querschnitte (Wandstärke t) */
function loftHollow(sections, t, n = 64) {
  const O = sections.map((s) => rrRing(s.cx, s.cz, s.w, s.d, s.r, s.y, n));
  const I = sections.map((s) => rrRing(s.cx, s.cz, s.w - 2 * t, s.d - 2 * t, Math.max(0.5, s.r - t), s.y, n));
  return ringSolid(O, I);
}
/** Lathe-Profil um die Mahlachse (Profil-y = Welt-y) */
/** Kleine verrundete Quader mit sparsamer Segmentierung */
const rb = (w, h, d, r, o) => kit.roundedBox(w, h, d, r, o || { segments: Math.max(w, h, d) > 14 ? 2 : 1 });
const latheAt = (profile, o = {}, cx = AX, cz = AZ) => kit.lathe(profile, { segments: 48, quality: 0.5, ...o }).translate(cx, 0, cz);
/** Lathe-Profil entlang Z (Profil-y = axialer Abstand a) → Welt (x0, y0, z0 + a) */
const latheZ = (profile, o, x0, y0, z0) => kit.lathe(profile, { segments: 40, quality: 0.5, ...o }).rotateX(Math.PI / 2).translate(x0, y0, z0);
/** Kaffeebohne: Ellipsoid 11 × 8 × 5,5 mit flacher Seite und S-förmiger Mittelkerbe (56 Dreiecke) */
function beanGeometry() {
  const L = 11, W = 8, T = 5.5, TH = [-90, -58, 0, 60, 120, 180, 238], NR = 5, pos = [], idx = [];
  const push = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const p0 = push(-L / 2, -0.4, 0);
  const rows = [];
  for (let k = 1; k < NR; k++) {
    const ph = (k / NR) * Math.PI, x = -(L / 2) * Math.cos(ph), s = Math.pow(Math.sin(ph), 0.72);
    rows.push(TH.map((deg) => {
      const th = deg * D2R, cy = Math.sin(th), cz = Math.cos(th);
      let y = s * (T / 2) * (cy > 0 ? cy : cy * 0.62), z = s * (W / 2) * cz;
      if (deg === -90) { y += 1.5 * s; z += 0.7 * Math.sin(2 * ph); }
      if (deg === -58 || deg === 238) y += 0.25 * s;
      return push(x, y - 0.4, z);
    }));
  }
  const p1 = push(L / 2, -0.4, 0), n = TH.length;
  for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; idx.push(p0, rows[0][i1], rows[0][i]); idx.push(p1, rows[rows.length - 1][i], rows[rows.length - 1][i1]); }
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; idx.push(rows[k][i], rows[k][i1], rows[k + 1][i1], rows[k][i], rows[k + 1][i1], rows[k + 1][i]); }
  return finishGeo(pos, idx);
}

// ------------------------------------------------------------------ Baugruppe
export function build(ctx) {
  const asm = registry.assembly('grinder', { name: 'Mühle', number: '500', explode: [0, 1, 0.12], explodeDist: 160, order: 50 });
  const P = (o) => registry.part(asm, o);

  // Materialien
  const mHopper = mat.custom('glassSmoked', { color: 0x9a7556, roughness: 0.05, transmission: 0.82, thickness: 2.2, attenuationColor: 0x6b4426, attenuationDistance: 40 }, 'PC getönt');
  const mBurr = mat.custom('steelBrushed', { color: 0xb4b8bd, roughness: 0.3 }, 'Werkzeugstahl gehärtet');
  const mBeans = mat.custom('beans', { color: 0x8a5430, roughness: 0.42 }, 'Kaffeebohnen geröstet');
  const mPowder = mat.custom('coffee', { color: 0x5a3720, roughness: 0.92 }, 'Kaffeemehl');
  const mCopper = mat.get('copper');

  // ================================================================ 518 Trägerblech (Basis, Gummitüllen)
  const plateShape = kit.roundedRectShape(104, 192, 6, 6, -44); // Shape (x, -z): x −46…58, z −52…140
  kit.perforate(plateShape, [
    { at: [CH[0], -CH[2]], d: 39 },
    { at: [-40, 46], d: 8 }, { at: [52, 46], d: 8 }, { at: [-40, -134], d: 8 }, { at: [52, -134], d: 8 },
    kit.slot(30, 9, -20, -105, 0), kit.slot(30, 9, -20, 5, 0), { at: [20, -150 + 40], d: 14 },
  ]);
  P({ number: '518', name: 'Trägerblech Mahlwerk', material: 'DX51D Stahlblech verzinkt', spec: '104 × 192 × 1,5, R6, Durchbruch Ø39 Mehlschacht, 4 × Ø8 für Gummitüllen', mesh: kit.extrude(plateShape, 1.5, { bevel: 0.25, axis: 'y' }).translate(0, 257.75, 0), mat: 'steelZinc', explode: [0, -45, 0], step: 500 });
  for (const [x, z] of [[-40, -46], [52, -46], [-40, 134], [52, 134]]) norm.rubberMount(asm, { type: 'grommet', d: 12, h: 8, sheet: 1.5, bore: 4, at: [x, 258.5, z], dir: [0, 1, 0], step: 500.5, explode: [0, -45, 0] });

  // ================================================================ 515 Getriebegehäuse unten (Schneckengetriebe-Unterschale)
  const domeAngles = [0, 105, 270];
  const lowerParts = [
    latheAt([[9, 261.5, 0.3], [15.5, 261.5, 0.6], [15.5, 263], [29, 263, 1.5], [29, 266], [26.5, 266], [15.5, 266, 0.6], [15.5, 274, 0.4], [11, 274, 0.3], [11, 265, 0.2], [9, 265]], { closed: true }),
    latheAt([[26.5, 265.9], [29, 265.9], [29, 286, 0.3], [26.5, 286, 0.3]], { closed: true, phiStart: 305, phiLength: 290 }),
    // Schneckenkanal (untere Hälfte, zum Rad hin offen) inkl. Stirnwand mit Lagerbuchse
    latheZ([[9.6, 0], [10.6, 0], [10.6, 63], [9.6, 63]], { closed: true, phiStart: -90, phiLength: 120 }, MX, MY, 60),
    latheZ([[2.6, 60], [10.6, 60], [10.6, 63.5, 0.6], [2.6, 63.5]], { closed: true, phiStart: -90, phiLength: 120 }, MX, MY, 60),
    // Motorflansch (Rechteckflansch, 2 × M4)
    rb(44, 11, 3, 1.2).translate(MX, MY - 5.5, 61.5),
    kit.cylinder(4.2, 3, { fillet: 0.4, segments: 20 }).rotateX(Math.PI / 2).translate(MX - 18, MY, 63),
    kit.cylinder(4.2, 3, { fillet: 0.4, segments: 20 }).rotateX(Math.PI / 2).translate(MX + 18, MY, 63),
    // Versteifungsrippen am Boden
    ...[30, 90, 150, 210, 330].map((a) => rb(10, 6, 1.6, 0.4).translate(18.5, 266, 0).rotateY(-a * D2R).translate(AX, 0, AZ)),
  ];
  for (const a of domeAngles) {
    const [dx, , dz] = polar(36.5, a, 0);
    lowerParts.push(kit.ring(4, 1.25, 26.5, { fillet: 0.4, segments: 24 }).translate(dx, 259.25, dz));
    lowerParts.push(rb(8, 18, 2.2, 0.6).translate(32.5, 276, 0).rotateY(-a * D2R).translate(AX, 0, AZ));
    // Fußlasche zum Trägerblech
    const [fx, , fz] = polar(40.5, a, 0);
    lowerParts.push(kit.extrude(kit.perforate(kit.roundedRectShape(9, 8, 2), [{ at: [0, 0], d: 3.4 }]), 2.75, { axis: 'y', bevel: 0.3 }).rotateY(-a * D2R).translate(fx, 259.25, fz));
  }
  P({ number: '515', name: 'Getriebegehäuse unten', material: 'PA66-GF30', spec: 'Unterschale Schneckengetriebe, Lagersitz 608 (Ø22 H7), 3 Schraubdome M3, Motorflansch 2 × M4, Teilfuge auf Schneckenachse y = 286', mesh: kit.mergeParts(lowerParts), mat: 'plasticDark', explode: [0, -25, 0], step: 502 });
  for (const a of domeAngles) norm.screw(asm, { size: 'M3x6', at: polar(40.5, a, 262), dir: [0, -1, 0], step: 502.5, explode: [0, 20, 0] });

  // ================================================================ 523 Rillenkugellager 608-2Z (2×)
  const bearingGeo = kit.mergeParts([
    kit.lathe([[9.4, 0, 0.3], [11, 0, 0.3], [11, 7, 0.3], [9.4, 7, 0.3], [9.4, 4.4], [9.1, 3.5], [9.4, 2.6]], { segments: 28, quality: 0.4, closed: true }),
    kit.lathe([[4, 0, 0.3], [5.6, 0, 0.3], [5.6, 2.6], [5.9, 3.5], [5.6, 4.4], [5.6, 7, 0.3], [4, 7, 0.3]], { segments: 28, quality: 0.4, closed: true }),
    kit.lathe([[5.7, 0.35], [9.3, 0.35], [9.3, 0.75], [5.7, 0.75]], { segments: 28, closed: true }),
    kit.lathe([[5.7, 6.25], [9.3, 6.25], [9.3, 6.65], [5.7, 6.65]], { segments: 28, closed: true }),
  ]);
  for (const [y, nm, ex] of [[266, 'unten', -30], [293.5, 'oben', 10]]) {
    P({ number: '523', name: 'Rillenkugellager 608-2Z', material: '100Cr6 Stahl', spec: `8 × 22 × 7, beidseitig Deckscheiben, Lagerstelle ${nm}`, mesh: bearingGeo, mat: 'steelPolished', pos: [AX, y, AZ], explode: [0, ex, 0], step: y < 280 ? 503 : 508 });
  }

  // ================================================================ Rotor (Mahlwelle, Schneckenrad, Innenkegel, Rührflügel) – dreht um Mahlachse
  const rotor = registry.group(asm, { name: 'Rotor Mahlwerk', pos: [AX, 0, AZ] });

  // 524 Mahlwelle
  const shaftGeo = kit.mergeParts([
    kit.lathe([[0, 264.5], [4, 264.5, -0.4], [4, 273.2], [3.6, 273.3], [3.6, 274.1], [4, 274.2], [4, 303, -0.3], [0, 303]], { segments: 32 }),
    rb(6, 26, 6, 0.5).translate(0, 316, 0),
    kit.thread(6, 1, 8, { segments: 20 }).translate(0, 329, 0),
  ]);
  P({ number: '524', name: 'Mahlwelle', material: '1.4305', spec: 'Ø8 h6, Vierkant SW 6 × 26 (Kegelnabe/Rührflügel), M6 × 8, Einstich DIN 471', mesh: shaftGeo, mat: 'steel', parent: rotor, explode: [0, 30, 0], step: 504 });
  norm.circlip(asm, { d: 8, at: [0, 273.7, 0], dir: [0, 1, 0], parent: rotor, step: 504.5 });

  // 509 Schneckenrad Z30 m1,5
  const wheelGeo = kit.mergeParts([
    kit.gear(30, 1.5, 14, { bore: 8, bevel: 0, spokes: { n: 6, rIn: 9.5, rOut: 17.5, w: 3.2 }, axis: 'y' }).translate(0, 279, 0),
    kit.ring(8, 4, 5.2, { fillet: 0.5, segments: 32 }).translate(0, 274.2, 0),
  ]);
  const wheel = P({ number: '509', name: 'Schneckenrad Z30 m1,5', material: 'PA66', spec: 'Z = 30, m = 1,5, b = 14, Übersetzung 1:30 mit Schnecke eingängig, 6 Speichen, Nabe Ø16', mesh: wheelGeo, mat: 'plasticBeige', parent: rotor, explode: [0, -10, 35], step: 505 });
  norm.setScrew(asm, { size: 'M4x6', at: [8, 276.6, 0], dir: [-1, 0, 0], parent: rotor, step: 505.5 });

  // 505 Innenkegel (Mahlkegel) – 16 Mahlschneiden (helikal) + 3 Brechflügel mit Brechzähnen, Vierkantnabe SW 6
  const coneBase = (y) => (y <= 9 ? 19 - (1.5 * y) / 9 : 17.5 - (11.5 * (y - 9)) / 13);
  const sawRise = (f, rise) => { f = frac(f); return f < rise ? f / rise : 1 - (f - rise) / (1 - rise); };
  const flight = (f) => { f = frac(f); return f < 0.55 ? f / 0.55 : f < 0.66 ? 1 - (f - 0.55) / 0.11 : 0; };
  const coneR = (t, y) => {
    const b = coneBase(y);
    const dLo = 1.1 * (1 - smooth(8, 11, y)), dHi = Math.min(4.2, 0.42 * b) * smooth(6.5, 11, y);
    const sLo = sawRise((16 * (t + y * 1.2 * D2R)) / TAU, 0.8);
    const sHi = flight((3 * (t + y * 8 * D2R)) / TAU);
    const brk = y > 11.5 && Math.sin(y * 2.3) > 0.55 ? 0.9 * sHi : 0; // Brechzähne: Kerben im Flügelkamm
    const top = Math.max(0, y - 21.4) * 1.2; // Fase oben
    return Math.max(3.6, b - dLo * (1 - sLo) - dHi * (1 - sHi) - brk - top);
  };
  const sq = (t) => 3.05 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)));
  const coneYs = [0, 0.3, ...range(0.9, 21.6, 0.9), 22];
  const coneGeo = ringSolid(revRings(coneR, coneYs, 112), revRings((t) => sq(t), coneYs, 112)).translate(0, 303, 0);
  const vanes = [0, 180].map((a) => rb(5, 2.4, 1.8, 0.4).translate(16, 301.8, 0).rotateY(a * D2R));
  P({ number: '505', name: 'Innenkegel (Mahlkegel)', material: 'Werkzeugstahl 1.2379 gehärtet', spec: 'Basis Ø38, Kegelhöhe 22, Spitze Ø12, 16 helikale Mahlschneiden (20°), 3 Brechflügel mit Brechzähnen, Vierkantnabe SW 6, 2 Auswerferflügel', mesh: kit.mergeParts([coneGeo, ...vanes]), mat: mBurr, parent: rotor, explode: [0, 55, 0], step: 512 });

  // 519 Rührflügel / Bohnenabweiser
  const agiParts = [kit.ring(6, 3.1, 4, { fillet: 0.4, segments: 32 }).translate(0, 325, 0)];
  for (const a of [0, 180]) {
    const blade = rb(14, 1.6, 7, 0.6);
    blade.rotateX(35 * D2R).rotateZ(-14 * D2R).translate(13, 329.5, 0).rotateY(a * D2R);
    agiParts.push(blade);
  }
  P({ number: '519', name: 'Rührflügel / Bohnenabweiser', material: 'POM', spec: '2 Flügel 14 × 7 × 1,6, 35° angestellt, Vierkantaufnahme SW 6, fördert Bohnen in den Einzug', mesh: kit.mergeParts(agiParts), mat: 'plasticBlack', parent: rotor, explode: [0, 85, 0], step: 513 });
  norm.washer(asm, { size: 'M6', at: [0, 329, 0], dir: [0, 1, 0], parent: rotor, step: 513.5, explode: [0, 90, 0] });
  norm.nut(asm, { size: 'M6', at: [0, 330.6, 0], dir: [0, 1, 0], parent: rotor, step: 513.6, explode: [0, 95, 0] });

  // ================================================================ 534 Schneckenwelle (auf Motorwelle, dreht um Z)
  const wormGeo = kit.mergeParts([
    kit.thread(17, 1.5 * Math.PI, 30, { segments: 28 }).translate(0, -15, 0),
    kit.lathe([[0, -38], [2.5, -38, -0.3], [2.5, 27, -0.3], [0, 27]], { segments: 24 }),
    kit.lathe([[2.5, -18.5], [5.6, -18.5, 0.4], [5.6, -15], [2.5, -15]], { segments: 32, closed: true }),
  ]).rotateX(Math.PI / 2);
  const worm = P({ number: '534', name: 'Schnecke mit Welle', material: '1.4305', spec: 'eingängig, m = 1,5, Kopf-Ø 17, Teilkreis Ø14, Steigung 4,71, Länge 30; Wellenzapfen Ø5 (Kupplung auf Motorwelle)', mesh: wormGeo, mat: 'steelPolished', pos: [MX, MY, 95], explode: [-30, 0, 0], step: 506 });

  // ================================================================ 508 Mahlmotor 24 V DC (Achse entlang Z)
  const motorParts = [
    // Topf mit Sicken
    { geo: latheZ([[0, -108.6], [MR - 1.2, -108.6, 1], [MR, -107, 1.2], [MR, -60], [MR + 0.4, -59.2], [MR, -58.4], [MR, -32], [MR + 0.4, -31.2], [MR, -30.4], [MR, -4.5, 1], [MR - 1.5, -3], [0, -3]], {}, MX, MY, 60), mat: 'steelBlack' },
    // Lagerschild vorne (Alu) mit Lagerdom
    { geo: latheZ([[0, -3.2], [MR - 0.8, -3.2, 0.6], [MR - 0.8, -0.6, 0.6], [7, 0, 0.4], [6, 1.6, 0.3], [0, 1.6]], {}, MX, MY, 60), mat: 'aluCast' },
    { geo: rb(44, 22, 3, 1.2).translate(MX, MY, 58.5), mat: 'aluCast' },
    // Bürstendeckel hinten (PBT) mit Lüftungsschlitzen
    { geo: latheZ([[0, -115.4], [21, -115.4, 1.5], [23, -113, 1], [23, -108.4], [0, -108.4]], {}, MX, MY, 60), mat: 'plasticBlack' },
    { geo: latheZ([[0, -117], [5, -117, 0.5], [5, -115.2], [0, -115.2]], { segments: 24 }, MX, MY, 60), mat: 'aluCast' },
    // Anschlusssockel oben
    { geo: rb(18, 6, 8, 1.2).translate(MX, 308.5, -52), mat: 'plasticBlack' },
    // Typenschild (Relief)
    { geo: rb(30, 0.4, 44, 0.15).translate(MX, MY + MR + 0.1, 10), mat: 'plasticSilver' },
  ];
  for (let i = 0; i < 6; i++) motorParts.push({ geo: rb(1.8, 0.6, 7, 0.25).translate(MX - 12 + i * 3, MY + MR + 0.5, 18), mat: 'plasticDark' });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.26; motorParts.push({ geo: rb(2.2, 6, 0.6, 0.25).translate(0, 14, 0).rotateZ(a).translate(MX, MY, -55.5), mat: 'plasticDark' }); }
  P({ number: '508', name: 'Mahlmotor 24 V DC', material: 'Stahl', spec: 'Permanentmagnet-Gleichstrommotor Ø50 × 120 (mit Flansch/Deckel), 24 V DC, ca. 45 000 min⁻¹ Leerlauf, Abtrieb über Schnecke 1:30 ≈ 1500 min⁻¹; Anschluss 2 × Faston 6,3; Variante 230 V AC Universalmotor gleiche Einbaumaße', mesh: motorParts, explode: [-30, 0, -70], step: 507 });
  for (const s of [-1, 1]) norm.screw(asm, { size: 'M4x8', at: [MX + 18 * s, MY, 66], dir: [0, 0, -1], step: 507.5, explode: [0, 0, 25] });
  for (const [s, c] of [[-1, 'red'], [1, 'blue']]) norm.faston(asm, { type: 'male', at: [MX + 4.5 * s, 311.5, -52], dir: [0, 1, 0], color: c, step: 507.6 });

  // 532 Motorsattel + 533 Gummieinlage + Kabelbinder
  const CRR = MR + 0.8, CRY = 270, cdx = Math.sqrt(CRR * CRR - (MY - CRY) ** 2), cA = Math.asin((MY - CRY) / CRR) / D2R;
  const cradlePts = [[-49.5, 259.25, 0.4], [3, 259.25, 0.4], [3, CRY, 0.6], [MX + cdx, CRY, 0.3]];
  for (let i = 1; i < 16; i++) {
    const q = (-cA - ((180 - 2 * cA) * i) / 16) * D2R;
    cradlePts.push([MX + CRR * Math.cos(q), Math.max(259.9, MY + CRR * Math.sin(q))]);
  }
  cradlePts.push([MX - cdx, CRY, 0.3]);
  cradlePts.push([-49.5, CRY, 0.6]);
  P({ number: '532', name: 'Motorsattel', material: 'POM', spec: 'Sattel für Ø50, B 12, 2 × Durchgang Ø3,4, Kabelbinder-Durchführung', mesh: kit.extrude(kit.polyShape(cradlePts), 12, { bevel: 0.4 }).translate(0, 0, -36), mat: 'plasticWhite', explode: [0, -25, 0], step: 501 });
  P({ number: '533', name: 'Gummieinlage Motorsattel', material: 'EPDM', spec: 'Schwingungsentkopplung, 0,75 × 11, Bogen 100°', mesh: latheZ([[MR + 0.02, 0], [MR + 0.78, 0], [MR + 0.78, 11], [MR + 0.02, 11]], { closed: true, phiStart: -50, phiLength: 100, segments: 20 }, MX, MY, -35.5), mat: 'rubberEPDM', explode: [0, -20, 0], step: 501.2 });
  for (const x of [-46.95, -0.2]) norm.screwSet(asm, { size: 'M3x12', at: [x, 270, -30], dir: [0, -1, 0], washer: true, step: 501.5 });
  norm.cableTie(asm, { d: 2 * MR + 0.6, width: 3.6, at: [MX, MY, -30], dir: [0, 0, 1], spin: 1, step: 507.7 });

  // ================================================================ 525 Getriebedeckel (Oberschale, Lagersitz oben)
  const coverParts = [
    latheAt([[26.5, 286], [29, 286], [29, 294.2], [26.5, 294.2]], { closed: true, phiStart: 305, phiLength: 290 }),
    latheAt([[11, 291, 0.3], [13.5, 291], [13.5, 294], [31, 294, 0.6], [31, 297, 0.6], [13.5, 297], [13.5, 300.5, 0.3], [11, 300.5, 0.3]], { closed: true }),
    latheZ([[9.6, 0], [10.6, 0], [10.6, 63], [9.6, 63]], { closed: true, phiStart: 150, phiLength: 120 }, MX, MY, 60),
    latheZ([[2.6, 60], [10.6, 60], [10.6, 63.5, 0.6], [2.6, 63.5]], { closed: true, phiStart: 150, phiLength: 120 }, MX, MY, 60),
    rb(44, 11, 3, 1.2).translate(MX, MY + 5.5, 61.5),
  ];
  for (const a of domeAngles) {
    const [dx, , dz] = polar(36.5, a, 0);
    coverParts.push(kit.ring(4, 1.7, 11, { fillet: 0.4, segments: 24 }).translate(dx, 286, dz));
    coverParts.push(rb(8, 3, 2.2, 0.6).translate(32.8, 295.5, 0).rotateY(-a * D2R).translate(AX, 0, AZ));
  }
  P({ number: '525', name: 'Getriebedeckel', material: 'PA66-GF30', spec: 'Oberschale Schneckengetriebe mit Lagersitz 608 oben, Dichtfläche zur Unterschale, 3 Schraubdome', mesh: kit.mergeParts(coverParts), mat: 'plasticDark', explode: [0, 12, 0], step: 508 });

  // ================================================================ 517 Mahlwerksträger (Mahlkammer, Auswurfkammer, Halter)
  const carrierParts = [
    latheAt([[13.5, 297], [31, 297, 0.4], [33.5, 299.5, 0.6], [33.5, 305, 0.6], [30.5, 306.2, 0.5], [30.5, 326, 0.4], [27.6, 326, 0.3], [27.6, 302.5, 0.3], [31, 302.5, 0.3], [31, 300], [13.5, 300, 0.3]], { closed: true }),
  ];
  for (const a of domeAngles) {
    const [ex, , ez] = polar(36.5, a, 0);
    carrierParts.push(kit.ring(4.5, 1.7, 3, { fillet: 0.4, segments: 24 }).translate(ex, 297, ez));
    carrierParts.push(rb(6, 3, 3, 0.6).translate(33, 298.5, 0).rotateY(-a * D2R).translate(AX, 0, AZ));
  }
  for (const a of [20, 80, 140, 200, 240, 320]) carrierParts.push(rb(2.4, 5.5, 1.6, 0.5).translate(34.4, 302.4, 0).rotateY(-a * D2R).translate(AX, 0, AZ));
  // Arm Stellmotor (mit Durchgang für Ritzelwelle und 2 × M2,5)
  const armShape = kit.polyShape([[29, -8, 1], [40, -8, 2], [40, -20, 3], [52, -20, 3], [52, 20, 3], [40, 20, 3], [40, 8, 2], [29, 8, 1]], [[...Array.from({ length: 20 }, (_, i) => [ST_R + 3.2 * Math.cos((i / 20) * TAU), 3.2 * Math.sin((i / 20) * TAU)])]]);
  kit.perforate(armShape, [{ at: [ST_R, 15], d: 2.7 }, { at: [ST_R, -15], d: 2.7 }]);
  carrierParts.push(kit.extrude(armShape, 2, { axis: 'y', bevel: 0.3 }).rotateY(-ST_ANG * D2R).translate(AX, 310.5, AZ));
  // Arm Hall-Sensor (−90°) und Rastfeder-Halter (126,9°)
  carrierParts.push(kit.extrude(kit.roundedRectShape(13, 12, 1.5, 36, 0), 2, { axis: 'y', bevel: 0.3 }).rotateY(90 * D2R).translate(AX, 308.5, AZ));
  carrierParts.push(kit.extrude(kit.roundedRectShape(10, 10, 1.5, 34.5, 0), 4, { axis: 'y', bevel: 0.3 }).rotateY(-126.87 * D2R).translate(AX, 305, AZ));
  // Mahlgrad-Index (Zeiger) am Kammerrand
  carrierParts.push(rb(1.2, 1.2, 4, 0.3).translate(32, 305.2, 0).rotateY(80 * D2R).translate(AX, 0, AZ));
  P({ number: '517', name: 'Mahlwerksträger', material: 'PA66-GF30', spec: 'Mahlkammer Ø55,2 H8 für Außenring, Auswurfkammer Ø62 × 2,5, 3 Kulissen für Mitnehmerstifte, Arme für Stellmotor, Hall-Sensor und Rastfeder', mesh: kit.mergeParts(carrierParts), mat: 'plasticDark', explode: [0, 25, 0], step: 510 });
  for (const a of domeAngles) norm.screw(asm, { size: 'M3x16', at: polar(36.5, a, 300), dir: [0, -1, 0], step: 510.5, explode: [0, 30, 0] });

  // 526 Mehlauswurf (Tülle von der Auswurfkammer zum Mehlschacht)
  const spA = polar(29.5, -ST_ANG, 301.2), spB = polar(38, -ST_ANG, 299.6), spEnd = [33.2, 293.8, 59.2];
  P({ number: '526', name: 'Mehlauswurf', material: 'PA66-GF30', spec: 'Tülle Ø12 × 1,5, tangential aus Auswurfkammer, Mündung in Mehlschachtdeckel', mesh: kit.mergeParts([kit.hose([spA, spB, [spEnd[0], 297.5, spEnd[2]], spEnd], 6, 4.5, { bend: 4, radial: 20 }), kit.ring(6.8, 4.5, 1.2, { segments: 24 }).translate(spEnd[0], 296, spEnd[2])]), mat: 'plasticDark', explode: [20, 15, -20], step: 511 });

  // ================================================================ Verstellung: Ring-Gruppe (dreht um Mahlachse)
  const ringGroup = registry.group(asm, { name: 'Verstellring', pos: [AX, 0, AZ] });
  // 504 Außenring (fest gegen Drehung, axial verschiebbar) – 22 Gegenschneiden + Einzugsnuten
  const ringBase = (y) => (y <= 10 ? 19.47 - (1.67 * y) / 10 : y <= 11 ? 17.8 - 0.2 * (y - 10) : 17.6 + (6.9 * (y - 11)) / 12.5);
  const ringIn = (t, y) => {
    const dep = 0.9 + 0.9 * smooth(10, 13, y);
    const s = sawRise((22 * (t - y * 1.5 * D2R)) / TAU, 0.78);
    return Math.min(26.4, ringBase(y) + dep * (1 - s) + Math.max(0, 0.6 - y) + Math.max(0, y - 22.9));
  };
  const ringOut = (t, y) => 27.5 - Math.max(0, 0.6 - y) - Math.max(0, y - 22.9);
  const ringYs = [0, 0.3, 0.6, ...range(1.2, 22.8, 0.95), 23.2, 23.5];
  const outerRingGroup = registry.group(asm, { name: 'Außenring (axial)', pos: [AX, 0, AZ] });
  const outerRing = P({ number: '504', name: 'Außenring Kegelmahlwerk', material: 'Werkzeugstahl 1.2379 gehärtet', spec: 'Außen-Ø55, Innen-Ø42 (konisch 38,9…49), Höhe 23,5, 22 Gegenschneiden (−15°), Mahlspalt 0,2–1,4 mm', mesh: ringSolid(revRings(ringOut, ringYs, 110), revRings(ringIn, ringYs, 110)).translate(0, 302, 0), mat: mBurr, parent: outerRingGroup, explode: [0, 40, 0], step: 514 });
  for (const a of [60, 180, 300]) norm.dowel(asm, { d: 3, length: 6.6, at: [28.4 * Math.cos(a * D2R), 324.5, 28.4 * Math.sin(a * D2R)], dir: [Math.cos(a * D2R), 0, Math.sin(a * D2R)], parent: outerRing, step: 514.5, explode: [0, 0, 0] });

  // 506 Mahlgrad-Verstellring: Zahnkranz Z72 m1 + Rastband (30 Kerben) + 3 Kulissen (Steigung 0,0125 mm/°)
  const Y0 = 324.5 - 321.5; // Kulissenmitte (lokal im Rastband)
  const notchR = (t, y) => {
    const f = frac((30 * t) / TAU), v = Math.max(0, 1 - Math.abs(f - 0.5) / 0.14);
    return 36 - 0.85 * v - Math.max(0, 0.5 - y) - Math.max(0, y - 6);
  };
  const grooveR = (t, y) => {
    let r = 30.6;
    for (const ph of [60, 180, 300]) {
      let u = t / D2R - ph; u = ((u + 540) % 360) - 180; // Abstand in Grad
      if (Math.abs(u) > 62) continue;
      const yc = Y0 + LIFT_PER_DEG * u, d = Math.abs(y - yc);
      if (d < 1.6) r = Math.max(r, 30.6 + 1.7 * Math.sqrt(1 - (d / 1.6) ** 2));
    }
    return r;
  };
  const bandYs = range(0, 6.5, 0.5);
  const ringParts = [
    kit.gear(72, 1, 8.5, { bore: 61.2, bevel: 0, axis: 'y' }).translate(0, 313, 0),
    ringSolid(revRings(notchR, bandYs, 120), revRings(grooveR, bandYs, 120)).translate(0, 321.5, 0),
  ];
  // Skala 1–9 als Relief (Strichlänge = Stufe) auf der Oberseite
  for (let s = 1; s <= 9; s++) { const a = -((s - 5) * DEG_PER_STEP + 80) * D2R; ringParts.push(rb(0.8 + s * 0.35, 0.5, 0.9, 0.2).translate(33.2, 328.2, 0).rotateY(a)); }
  const adjRing = P({ number: '506', name: 'Mahlgrad-Verstellring', material: 'PA66-GF30', spec: 'Ø74 × 15, Zahnkranz Z72 m1 b 8,5, 30 Rastkerben (12°), Stufen 1–9 (±48°), 3 Kulissen für Hub ±0,6 mm', mesh: kit.mergeParts(ringParts), mat: 'plasticGrey', parent: ringGroup, explode: [0, 30, 0], step: 516 });
  // 531 Magnet für Hall-Geber (im Rastband)
  P({ number: '531', name: 'Gebermagnet Mahlgrad', material: 'NdFeB', spec: 'Ø4 × 2, axial magnetisiert, eingepresst', mesh: kit.cylinder(2, 2, { chamfer: 0.2, segments: 20 }).rotateZ(-Math.PI / 2).translate(34.2, 323.2, 0).rotateY(90 * D2R), mat: 'chrome', parent: ringGroup, explode: [0, 30, 0], step: 516.2 });

  // 530 Rastfeder (Blattfeder mit Rastnase)
  const leaf = kit.bentSheet([[0, 0], [0, 15, 1.2], [-2.6, 18.2, 0.6], [0, 20.5]], 0.4, 6);
  P({ number: '530', name: 'Rastfeder Verstellring', material: '1.4310 Federstahl', spec: 'Blattfeder 0,4 × 6, Rastnase 1,6, Vorspannung ca. 3 N', mesh: leaf.translate(0, 0, -3).translate(38.6, 305.5, 0).rotateY(-126.87 * D2R).translate(AX, 0, AZ), mat: 'springSteel', explode: [0, 0, 0], step: 517 });
  norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: polar(35, 126.87, 309), dir: [0, -1, 0], step: 517.5 });

  // 514 Hall-Sensor Mahlgrad
  const hallParts = [
    { geo: rb(30, 10, 5, 1).translate(0, 318, 0), mat: 'plasticBlack' },
    { geo: rb(8, 4.5, 5, 0.8).translate(0, 311, 0), mat: 'plasticBlack' },
    { geo: rb(4, 3, 0.6, 0.2).translate(0, 318, -2.7), mat: 'icBlack' },
    { geo: rb(5, 6, 4, 0.6).translate(-17.5, 318, 0), mat: 'plasticWhite' },
  ];
  P({ number: '514', name: 'Hall-Sensor Mahlgrad', material: 'PBT-GF30', spec: '30 × 10 × 5, Hall-Schalter (Lagegeber Verstellring), Stecker 3-polig RM 2,54', mesh: hallParts, pos: polar(40.5, -90, 0), explode: [0, 0, -25], step: 518 });
  norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [AX, 313.25, AZ - 40.5], dir: [0, -1, 0], step: 518.5 });

  // ================================================================ 507 Mahlgrad-Stellmotor + 529 Ritzel
  const stepperParts = [
    { geo: latheAt([[0, 266.5], [12, 266.5, 0.8], [12.5, 267.5], [12.5, 296], [0, 296]], { segments: 40 }, SX, SZ), mat: 'steelBlack' },
    { geo: latheAt([[0, 296], [12.3, 296], [12.3, 296.6], [12.5, 297], [12.5, 308.5, 0.4], [0, 308.5]], { segments: 40 }, SX, SZ), mat: 'aluCast' },
    { geo: latheAt([[2, 308.4], [4.5, 308.4], [4.5, 310.4, 0.3], [2, 310.4]], { segments: 24, closed: true }, SX, SZ), mat: 'aluCast' },
    { geo: kit.extrude(kit.perforate(kit.polyShape([[-3, -19, 3], [3, -19, 3], [3, -9, 2], [12, -6, 2], [12, 6, 2], [3, 9, 2], [3, 19, 3], [-3, 19, 3], [-3, 9, 2], [-12, 6, 2], [-12, -6, 2], [-3, -9, 2]]), [{ at: [0, 15], d: 2.5 }, { at: [0, -15], d: 2.5 }]), 2, { axis: 'y', bevel: 0.25 }).rotateY(-ST_ANG * D2R).translate(SX, 306.5, SZ), mat: 'steelZinc' },
    { geo: kit.lathe([[0, 308.4], [2, 308.4], [2, 322], [0, 322]], { segments: 16 }).translate(SX, 0, SZ), mat: 'steel' },
    { geo: rb(5, 7, 9, 0.8).translate(SX + 14.5, 272, SZ), mat: 'plasticWhite' },
    { geo: rb(1.6, 2.8, 7, 0.4).translate(SX + 15.8, 272, SZ), mat: 'plasticBlack' },
  ];
  for (let i = 0; i < 4; i++) stepperParts.push({ geo: kit.box(0.5, 0.5, 4).translate(SX + 13.5, 269.5 + i * 0, SZ - 3 + i * 2), mat: 'gold' });
  P({ number: '507', name: 'Mahlgrad-Stellmotor', material: 'Stahl', spec: 'Schrittmotor Ø25 × 42 mit Stirnradgetriebe 1:200, 24 V DC bipolar, 7,5°/Schritt, Abtrieb Ø4 mit Abflachung, Stecker 4-polig RM 2,54', mesh: stepperParts, explode: [30, -35, 25], step: 520 });
  for (const s of [-1, 1]) {
    const tx = -Math.sin(ST_ANG * D2R) * 15 * s, tz = Math.cos(ST_ANG * D2R) * 15 * s;
    norm.screw(asm, { size: 'M2.5x8', at: [SX + tx, 312.5, SZ + tz], dir: [0, -1, 0], step: 520.5, explode: [0, 20, 0] });
  }
  const pinion = P({ number: '529', name: 'Ritzel Stellmotor Z18 m1', material: 'POM', spec: 'Z = 18, m = 1, b = 8, Bohrung Ø4 mit Abflachung 1,5, Achsabstand 45 zum Zahnkranz', mesh: kit.gear(18, 1, 8, { bore: 4, boreFlat: 1.5, bevel: 0, hub: { d: 8, length: 1 }, axis: 'y' }).translate(0, 313, 0), mat: 'plasticWhite', pos: [SX, 0, SZ], explode: [0, 28, 0], step: 521 });

  // ================================================================ 510 Mehlschacht (Dosierschacht) mit Deckel und Flansch
  const chuteSecs = [
    { y: 255.5, cx: CH[0], cz: CH[2], w: 36, d: 36, r: 18 },
    { y: 262, cx: CH[0], cz: CH[2], w: 36, d: 36, r: 18 },
    { y: 275, cx: CH[0], cz: CH[2], w: 36, d: 36, r: 18 },
    { y: 284, cx: 39, cz: 30, w: 37, d: 54, r: 12 },
    { y: 294.5, cx: 39, cz: 28, w: 38, d: 76, r: 6 },
  ];
  const lidShape = kit.roundedRectShape(38, 76, 6, 39, -28);
  kit.perforate(lidShape, [{ at: [PX, -PZ], d: 36.6 }, { at: [spEnd[0], -spEnd[2]], d: 12.6 }]);
  const flShape = kit.roundedRectShape(44, 58, 5, CH[0], -CH[2]);
  kit.perforate(flShape, [{ at: [CH[0], -CH[2]], d: 32 }, { at: [CH[0], -CH[2] + 22], d: 3.4 }, { at: [CH[0], -CH[2] - 22], d: 3.4 }]);
  const chuteParts = [
    loftHollow(chuteSecs, 2, 72),
    kit.extrude(lidShape, 2, { axis: 'y', bevel: 0.3 }).translate(0, 292.5, 0),
    kit.extrude(flShape, 2.5, { axis: 'y', bevel: 0.3 }).translate(0, 259.25, 0),
    // Lagerauge Klappenwelle (beidseitig) und Rippen
    kit.cylinder(3.2, 4, { fillet: 0.4, segments: 20 }).rotateZ(Math.PI / 2).translate(CH[0] - 17, 272, CH[2]),
    kit.cylinder(3.2, 4, { fillet: 0.4, segments: 20 }).rotateZ(-Math.PI / 2).translate(CH[0] + 17, 272, CH[2]),
    ...[-1, 1].map((s) => rb(1.6, 18, 8, 0.5).translate(CH[0] + 18.3 * s, 270.5, CH[2] + 8)),
  ];
  P({ number: '510', name: 'Mehlschacht (Dosierschacht)', material: 'PA66-GF30', spec: 'Trichter 38 × 76 → Auslauf Ø36 (innen Ø32), Wand 2, Deckel mit Einlässen Mehlauswurf Ø12,6 und Pulverschacht Ø36,6, Anschlussflansch 2 × M3', mesh: kit.mergeParts(chuteParts), mat: 'plasticDark', explode: [30, -25, -15], step: 522 });
  for (const dz of [22, -22]) norm.screw(asm, { size: 'M3x6', at: [CH[0], 261.75, CH[2] + dz], dir: [0, -1, 0], step: 522.5, explode: [0, 15, 0] });

  // Dosierklappe-Gruppe (dreht um X durch Wellenachse)
  const flapGroup = registry.group(asm, { name: 'Dosierklappe', pos: [CH[0], 272, CH[2]] });
  const flapGeo = kit.mergeParts([
    kit.cylinder(15.6, 2.4, { fillet: 0.6, segments: 48 }).translate(0, -1.2, 0),
    kit.cylinder(2.6, 30, { fillet: 0.4, segments: 20 }).rotateZ(Math.PI / 2).translate(15, 0, 0),
    ...[-6, 6].map((z) => rb(26, 1.6, 1.2, 0.4).translate(0, 1.6, z)),
  ]);
  P({ number: '511', name: 'Dosierklappe', material: 'POM', spec: 'Drosselklappe Ø31,2 × 2,4 auf Welle Ø3, Schwenkwinkel 0–55°, 2 Versteifungsrippen', mesh: flapGeo, mat: 'plasticWhite', parent: flapGroup, explode: [0, 0, 0], step: 523 });
  P({ number: '536', name: 'Klappenwelle', material: '1.4305', spec: 'Ø3 h9 × 45, Einstich für Sicherungsring, Abflachung für Hebel', mesh: kit.cylinder(1.5, 45, { chamfer: 0.25, segments: 16 }).rotateZ(-Math.PI / 2).translate(-24, 0, 0), mat: 'steel', parent: flapGroup, explode: [-20, 0, 0], step: 523.2 });
  norm.circlip(asm, { d: 3, at: [19.6, 0, 0], dir: [1, 0, 0], parent: flapGroup, step: 523.4 });
  P({ number: '535', name: 'Hebel Dosierklappe', material: 'POM', spec: 'Hebelarm 6, Bolzen Ø2', mesh: kit.mergeParts([rb(2.4, 10, 5, 0.8).translate(-23, 3, 0), kit.cylinder(1, 4, { segments: 12 }).rotateZ(Math.PI / 2).translate(-24.8, 6, 0)]), mat: 'plasticWhite', parent: flapGroup, explode: [-10, 0, 0], step: 523.6 });

  // 537 Halter Hubmagnet, 520 Hubmagnet, 521 Anker/Stößel + Koppel, Rückstellfeder
  P({ number: '537', name: 'Halter Hubmagnet', material: 'DX51D Stahlblech verzinkt', spec: 'Winkel 1,2 mm, 1 × M3 zum Trägerblech, 1 × M3 Magnet', mesh: kit.bentSheet([[0, 0], [10, 0, 1.5], [10, 24]], 1.2, 12).translate(4.8, 259.85, -9), mat: 'steelZinc', explode: [0, -20, 0], step: 524 });
  norm.screw(asm, { size: 'M3x5', at: [9.4, 260.45, -3], dir: [0, -1, 0], step: 524.2 });
  norm.screw(asm, { size: 'M3x5', at: [15.4, 278, -3], dir: [-1, 0, 0], step: 524.3 });
  const solParts = [
    { geo: rb(12, 12, 22, 1.2).translate(8, 278, -3), mat: 'steelZinc' },
    { geo: latheZ([[2.2, 0], [3.6, 0], [3.6, 1.5, 0.3], [2.2, 1.5]], { closed: true, segments: 24 }, 8, 278, 8), mat: 'plasticBlack' },
    { geo: rb(10, 4, 3, 0.6).translate(8, 278, -15.2), mat: 'plasticBlack' },
  ];
  P({ number: '520', name: 'Hubmagnet Dosierklappe', material: 'Stahl', spec: 'Zughubmagnet 24 V DC, 12 × 12 × 22, Hub 8 mm, ED 25 %, Anschluss Litze 2 × 0,25', mesh: solParts, explode: [-25, 0, -20], step: 524.5 });
  const plunger = P({ number: '521', name: 'Anker mit Stößel', material: 'Stahl', spec: 'Weicheisenanker Ø4, Bund Ø7, Gabelkopf mit Koppelbohrung Ø2', mesh: kit.mergeParts([latheZ([[0, 5], [2, 5, -0.3], [2, 15.8], [3.5, 15.8, 0.4], [3.5, 17, 0.4], [2, 17], [2, 18.5, -0.3], [0, 18.5]], { segments: 20 }, 0, 0, 0), rb(5, 3, 3, 0.5).translate(1.8, 0, 19)]), mat: 'steelZinc', pos: [8, 278, 0], explode: [-25, 0, -20], step: 525 });
  const linkPivot = registry.group(asm, { name: 'Koppel', pos: [11.6, 278, 20] });
  const LINK_L = 12;
  P({ number: '538', name: 'Koppelstange', material: 'POM', spec: 'Lochabstand 12, 2 × Ø2', mesh: rb(1.6, 3, LINK_L + 3, 0.6).translate(0, 0, LINK_L / 2), mat: 'plasticWhite', parent: linkPivot, explode: [-25, 0, -10], step: 525.2 });
  const spr = norm.spring(asm, { dOuter: 5.6, dWire: 0.4, length: 6.3, turns: 3, at: [8, 278, 9.5], dir: [0, 0, 1], step: 524.8 });

  // ================================================================ 512 Pulverschacht + 513 Dosierblende + 528 Deckel
  const pulvParts = [
    kit.ring(18, 16, 51.5, { fillet: 0.4, segments: 48 }).translate(PX, 291, PZ),
    latheAt([[16, 338.8], [20.4, 338.8, 0.5], [20.4, 342.4, 0.5], [16, 342.4]], { closed: true, segments: 48 }, PX, PZ),
    ...[45, 135, 225, 315].map((a) => rb(2.4, 36, 1.6, 0.5).translate(19, 320, 0).rotateY(-a * D2R).translate(PX, 0, PZ)),
    rb(4, 4, 10, 1).translate(PX - 21.2 + 1.2, 341, PZ),
  ];
  P({ number: '512', name: 'Pulverschacht', material: 'PA66', spec: 'Ø36 × 51,5 (Gesamtlänge mit Bund 54), Wand 2, 4 Längsrippen, Bund Ø40,8 unter Gehäusedeckel, Scharnierauge', mesh: kit.mergeParts(pulvParts), mat: 'plasticBlack', explode: [10, 60, -30], step: 526 });
  norm.oring(asm, { id: 36, cs: 1.5, at: [PX, 295.3, PZ], dir: [0, 1, 0], material: 'EPDM', step: 526.2, explode: [10, 40, -30] });
  P({ number: '513', name: 'Dosierblende Pulverschacht', material: 'POM', spec: 'Trichtereinsatz Ø32 → Dosierbohrung Ø12, Wand 1,5', mesh: latheAt([[6, 293], [7.5, 293], [16, 299.5, 0.5], [16, 301, 0.3], [14.5, 301], [6, 294.5]], { closed: true, segments: 48 }, PX, PZ), mat: 'plasticWhite', explode: [10, 30, -30], step: 526.4 });
  const pLid = [
    latheAt([[0, 342.5], [19.4, 342.5, 0.4], [19.4, 345, 0.8], [0, 345]], { segments: 48 }, PX, PZ),
    latheAt([[14.6, 340.2], [15.9, 340.2, 0.3], [15.9, 342.6], [14.6, 342.6]], { closed: true, segments: 48 }, PX, PZ),
    rb(4, 1.8, 8, 0.7).translate(PX, 344, PZ + 20),
    kit.cylinder(1.9, 5, { segments: 16 }).rotateX(Math.PI / 2).translate(PX - 21.2 + 1.2, 343.5, PZ - 2.5),
  ];
  P({ number: '528', name: 'Deckel Pulverschacht', material: 'ABS', spec: 'Ø38,8 × 2,5, Dichtkragen, Griffnase, Scharnier Stift Ø2', mesh: kit.mergeParts(pLid), mat: 'plasticGloss', explode: [10, 85, -30], step: 527 });
  norm.dowel(asm, { d: 2, length: 10, at: [PX - 20, 343.5, PZ], dir: [0, 0, 1], step: 527.2, explode: [10, 85, -30] });

  // ================================================================ 516 Einlauftrichter, 503 Bohnenschieber, 522 Bohnen-Leer-Sensor
  const FUN = 0.7; // Steigung der Trichterwand (35°)
  const funnelGeo = kit.mergeParts([
    latheAt([[22, 326.5, 0.3], [30.4, 326.5, 0.3], [30.4, 331.2], [42, 339.3], [44.5, 339.3, 0.4], [44.5, 341.3, 0.4], [40.5, 341.3], [22, 328.3 + 0.0, 0.4]], { closed: true }),
    ...[30, 90, 150, 210, 270, 330].map((a) => rb(10, 1.6, 1.4, 0.4).rotateZ(Math.atan(FUN)).translate(36.5, 334.4, 0).rotateY(-a * D2R).translate(AX, 0, AZ)),
  ]);
  P({ number: '516', name: 'Einlauftrichter', material: 'PA66-GF30', spec: 'Trichter Ø89 → Einlauf Ø44, 35° Wandneigung, 6 Stützrippen, Auflagebund für Bohnenbehälter, Schieberführung', mesh: funnelGeo, mat: 'plasticBlack', explode: [0, 70, 0], step: 528 });
  P({ number: '503', name: 'Bohnenschieber', material: 'POM', spec: '55 × 10 × 4, verschließt den Mühleneinlass beim Abnehmen des Behälters (hier offen)', mesh: kit.mergeParts([rb(10, 4, 55, 1.2).translate(AX, 331, AZ - 22.4 - 27.5), rb(10, 3, 3, 0.8).translate(AX, 334.5, AZ - 22.4 - 53)]), mat: 'plasticWhite', explode: [0, 70, -40], step: 529 });
  const sensParts = [
    { geo: rb(6, 7, 24, 1).translate(-42, 337.5, AZ), mat: 'plasticBlack' },
    { geo: rb(4, 2, 6, 0.6).translate(-38, 338, AZ + 8), mat: 'plasticBlack' },
    { geo: kit.cylinder(1.6, 0.9, { segments: 16 }).translate(-42, 340.3, AZ - 3), mat: mat.custom('led', { color: 0x401010, emissive: 0x300000 }, 'IR-LED') },
    { geo: kit.cylinder(1.6, 0.9, { segments: 16 }).translate(-42, 340.3, AZ + 3), mat: 'icBlack' },
    { geo: rb(5, 5, 4, 0.6).translate(-42, 337.5, AZ - 14), mat: 'plasticWhite' },
  ];
  P({ number: '522', name: 'Bohnen-Leer-Sensor', material: 'PBT-GF30', spec: 'IR-Reflexlichtschranke 6 × 7 × 24 unter Behälterboden (misst durch PC), Stecker 3-polig RM 2,54', mesh: sensParts, explode: [-25, 40, 0], step: 530 });
  norm.tappingScrew(asm, { size: 'ST2.2x4.5', at: [-38, 337, AZ + 8], dir: [0, 1, 0], step: 530.5 });

  // ================================================================ 501 Bohnenbehälter, 502 Aromadeckel, 527 Dichtung
  const hopperParts = [
    latheAt([[41, 341.3, 0.4], [54, 341.3, 6], [54, 385, 0.8], [51.8, 385, 0.8], [51.8, 343.5, 4], [41, 343.5, 0.4]], { closed: true, segments: 64 }),
    // Füllstandsmarken MIN/MAX (Relief) und Griffrippen vorne
    ...[352, 378].map((y) => rb(10, 0.8, 0.6, 0.25).translate(AX + 40, y, AZ + Math.sqrt(54 * 54 - 40 * 40) - 0.1)),
    ...[-8, -4, 0, 4, 8].map((dx) => rb(1.4, 26, 1.4, 0.6).translate(AX + dx, 364, AZ + Math.sqrt(54 * 54 - dx * dx) - 0.3)),
    // Scharnieraugen hinten
    ...[-9, 9].map((dx) => kit.mergeParts([rb(4, 7, 5, 1).translate(AX + dx, 382.5, AZ - 54.5), kit.cylinder(2.5, 4, { segments: 16 }).rotateZ(Math.PI / 2).translate(AX + dx + 2, 386, AZ - 56)])),
  ];
  P({ number: '501', name: 'Bohnenbehälter', material: 'PC getönt', spec: 'Ø108 × 43,7 (über Gehäuse 40 mm), Wand 2,2, Schulter R6, Nutzvolumen ca. 0,42 l ≈ 250 g Bohnen, MIN/MAX-Relief, Griffrippen, Scharnieraugen', mesh: kit.mergeParts(hopperParts), mat: mHopper, cap: false, explode: [0, 100, 0], step: 531 });
  const lidParts = [
    latheAt([[0, 386.5], [48.6, 386.5, 0.4], [48.6, 379.5, 0.5], [50.8, 379.5, 0.5], [50.8, 385], [54, 385, 0.4], [54, 387.5, 1.2], [30, 389.6], [0, 390]], { segments: 64 }),
    // Griffmulde vorne (Relief) und Scharnierlappen
    rb(26, 1.2, 8, 0.6).translate(AX, 389.2, AZ + 40),
    rb(14, 3.5, 6, 1.2).translate(AX, 386.2, AZ - 54),
    kit.cylinder(2.5, 13.6, { segments: 16 }).rotateZ(Math.PI / 2).translate(AX + 6.8, 386, AZ - 56),
  ];
  P({ number: '502', name: 'Aromadeckel', material: 'ABS', spec: 'Ø108 × 10,5, Dichtkragen Ø101,6, Griffmulde, Scharnierlappen', mesh: kit.mergeParts(lidParts), mat: 'plasticGloss', explode: [0, 150, 0], step: 533 });
  P({ number: '527', name: 'Silikondichtung Aromadeckel', material: 'VMQ', spec: 'Doppellippe Ø101,6/Ø104,2, Shore 40, lebensmittelecht', mesh: latheAt([[50.75, 380.2], [51.5, 380.2], [52.1, 381.1, 0.3], [51.4, 381.9], [52.05, 382.7, 0.3], [51.2, 383.5], [50.75, 383.5]], { closed: true, segments: 64 }), mat: 'silicone', explode: [0, 125, 0], step: 532 });
  norm.dowel(asm, { d: 2, length: 24, at: [AX, 386, AZ - 56], dir: [1, 0, 0], step: 533.5, explode: [0, 150, -15] });

  // ================================================================ 539 Kaffeebohnen (instanziert, sortiert nach Höhe → Füllstand)
  const innerR = (y) => (y < 328.3 ? 22 : y < 341.3 ? Math.min(40.5, 22 + (y - 328.3) / FUN) : y < 343.6 ? 40.5 : 51.8);
  const rnd = rng(500);
  const beanPos = [];
  for (let y = 330; y < 377.5; y += 5) {
    const rmax = innerR(y) - 3.6, rmin = y < 337 ? 8 : 0;
    for (let r = rmin; r <= rmax + 0.01; r += 8.3) {
      const n = r < 1 ? 1 : Math.floor((TAU * r) / 8.3);
      const off = rnd() * TAU;
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * TAU + (rnd() - 0.5) * 0.25;
        const rr = Math.min(rmax, r + (rnd() - 0.5) * 2.4);
        beanPos.push({ pos: [rr * Math.cos(a), y + (rnd() - 0.5) * 2.2 - 350, rr * Math.sin(a)], rot: [rnd() * 360, rnd() * 360, rnd() * 360], scale: 0.88 + rnd() * 0.22 });
      }
    }
  }
  beanPos.sort((a, b) => a.pos[1] - b.pos[1]);
  const beanMesh = kit.instance(beanGeometry(), beanPos, mBeans);
  const bc = new THREE.Color();
  for (let i = 0; i < beanPos.length; i++) { const k = 0.62 + rnd() * 0.38; beanMesh.setColorAt(i, bc.setRGB(k, k * (0.92 + rnd() * 0.08), k * 0.9)); }
  if (beanMesh.instanceColor) beanMesh.instanceColor.needsUpdate = true;
  const NB = beanPos.length;
  const beans = P({ number: '539', name: 'Kaffeebohnen (Füllung)', material: 'Kaffeebohnen geröstet', spec: `${NB} Bohnen 11 × 8 × 5,5 mit Kerbe, Füllung 250 g bei 100 %`, mesh: beanMesh, mass: 250 / NB, cap: false, pickable: true, pos: [AX, 350, AZ], explode: [0, 100, 0], step: 534 });

  // ================================================================ 540 Kaffeemehl (Partikel)
  const NP = 150;
  const powder = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.55, 0), mPowder, NP);
  powder.frustumCulled = false;
  const pOrigin = [CH[0], 280, CH[2]];
  const pm = new THREE.Matrix4(), pq = new THREE.Quaternion(), pv = new THREE.Vector3(), ps = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < NP; i++) powder.setMatrixAt(i, zero);
  const powderPart = P({ number: '540', name: 'Kaffeemehl (Partikel)', material: 'Kaffeemehl', spec: 'Visualisierung Mahlgutstrom', mesh: powder, mass: 0, cap: false, pickable: false, castShadow: false, pos: pOrigin, explode: [0, 0, 0], step: 535 });
  powderPart.quantity = 1;
  const parts = Array.from({ length: NP }, () => ({ alive: false, t: 0, x: 0, y: 0, z: 0, vy: 0, ox: 0, oz: 0, s: 1 }));

  // ================================================================ Ports
  registry.port('grinder.chute', CH, { dir: [0, -1, 0], d: 32, kind: 'powder' });
  registry.port('elec.grinder', [MX, 320, -52], { dir: [0, 1, 0], d: 2.4 });
  registry.port('elec.grindStepper', [SX + 16.8, 272, SZ], { dir: [1, 0, 0], d: 3 });
  registry.port('elec.beanSensor', [-42, 337.5, AZ - 16.5], { dir: [0, 0, -1], d: 3 });
  registry.port('elec.doser', [8, 278, -17], { dir: [0, 0, -1], d: 2 });
  registry.port('elec.grindHall', polar(40.5, -90, 318).map((v, i) => (i === 0 ? v - 20 : v)), { dir: [-1, 0, 0], d: 2.5 });

  // ================================================================ Animation
  let rotA = 0, wormA = 0, adj = 0, flapA = 0, simT = 0, spawnAcc = 0;
  const CHUTE_TOP = [spEnd[0], 292, spEnd[2]];
  const update = (state, dt) => {
    const s = state || {};
    dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
    simT += dt;
    // Mahlwerk: Innenkegel/Rad mit grinderRpm, Schnecke 30-fach (visuelle Begrenzung gegen Stroboskop-Effekt)
    const rpm = Math.max(0, Number(s.grinderRpm) || 0);
    const w = (rpm / 60) * TAU * dt;
    rotA = (rotA + Math.min(w, 0.5)) % TAU;
    wormA = (wormA + Math.min(w * 30, 0.9)) % TAU;
    rotor.rotation.y = -rotA;
    worm.object.rotation.z = wormA;
    // Mahlgrad: Stellmotor fährt Verstellring mit 40°/s auf Zielrastung
    const g = Number(s.grindSetting);
    const target = (clamp(Number.isFinite(g) ? g : 5, 1, 9) - 5) * DEG_PER_STEP;
    adj += clamp(target - adj, -40 * dt, 40 * dt);
    ringGroup.rotation.y = adj * D2R;
    outerRingGroup.position.y = LIFT_PER_DEG * adj;
    pinion.object.rotation.y = -adj * D2R * (72 / 18);
    // Bohnenfüllung
    const bl = Number(s.beanLevel);
    beanMesh.count = Math.round(NB * clamp(Number.isFinite(bl) ? bl : 1, 0, 1));
    // Dosierklappe: Hubmagnet zieht (schnell), Feder stellt zurück
    const open = typeof s.doserOpen === 'number' ? clamp(s.doserOpen, 0, 1) : s.doserOpen ? 1 : 0;
    flapA += clamp(open * 55 - flapA, -300 * dt, 400 * dt);
    const a = flapA * D2R;
    flapGroup.rotation.x = -a;
    const tipY = 272 + 6 * Math.cos(a), tipZ = CH[2] - 6 * Math.sin(a);
    const dy = tipY - 278, zp = tipZ - Math.sqrt(Math.max(1, LINK_L * LINK_L - dy * dy));
    const dz = zp - 20;
    plunger.object.position.z = dz;
    linkPivot.position.set(11.6, 278, zp);
    linkPivot.rotation.x = Math.atan2(-dy, tipZ - zp);
    spr.setLength(Math.max(1.4, 6.3 + dz));
    // Kaffeemehl: Strom aus der Tülle durch den Schacht, bei offener Klappe in die Brühkammer
    const grinding = rpm > 30;
    if (grinding) spawnAcc += dt * 260;
    for (let i = 0; i < NP; i++) {
      const q = parts[i];
      if (!q.alive) {
        if (spawnAcc >= 1) { spawnAcc -= 1; Object.assign(q, { alive: true, t: 0, ox: (Math.random() - 0.5) * 6, oz: (Math.random() - 0.5) * 6, vy: 0, s: 0.6 + Math.random() * 0.9 }); }
        else { powder.setMatrixAt(i, zero); continue; }
      }
      q.t += dt;
      const u = q.t / 0.3;
      if (u < 1) { // im Schacht: von der Tülle zum Auslass (Rutsche, beschleunigt)
        const k = u * u, sp = 0.15 + 0.35 * k;
        q.x = CHUTE_TOP[0] + (CH[0] - CHUTE_TOP[0]) * k + q.ox * sp;
        q.y = CHUTE_TOP[1] + (262 - CHUTE_TOP[1]) * k;
        q.z = CHUTE_TOP[2] + (CH[2] - CHUTE_TOP[2]) * k + q.oz * sp;
        q.vy = -180;
        if (flapA < 20 && q.y < 274.5) { q.alive = false; powder.setMatrixAt(i, zero); continue; }
      } else { // freier Fall (zeitgedehnt) in die Brühkammer
        q.vy -= 2500 * dt;
        q.y += q.vy * dt;
        q.x += q.ox * 0.6 * dt; q.z += q.oz * 0.6 * dt;
        if (q.y < 236) { q.alive = false; powder.setMatrixAt(i, zero); continue; }
      }
      pv.set(q.x - pOrigin[0], q.y - pOrigin[1], q.z - pOrigin[2]);
      pq.setFromAxisAngle(ps.set(0.3, 1, 0.2).normalize(), q.t * 9 + i);
      powder.setMatrixAt(i, pm.compose(pv, pq, ps.setScalar(q.s)));
    }
    if (!grinding) spawnAcc = 0;
    powder.instanceMatrix.needsUpdate = true;
  };
  update({}, 1 / 60);

  return { update, ports: {} };
}
