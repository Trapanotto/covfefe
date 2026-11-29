// Brühwerk 2 — Entnehmbare Brühgruppe mit Kurbeltrieb + maschinenseitiger Antrieb (Nr. 400–499, order 40)
//
// Kinematik (alles aus state.crank = c ∈ [0,1) abgeleitet, θ = 2π·c, Drehung um +X):
//   • Kurbelscheibe 409 (Achse A) trägt den Exzenterzapfen 431 (r = 34). Der Zapfen läuft in der geschlossenen
//     Kulissennut des Oberkolben-Schlittens 430 → Hub D(c) mit Rast oben (Nut aus der Relativbahn berechnet).
//   • Der Umfang der Kurbelscheibe ist Steuerkurve: Steuerstößel 437 (Rolle 438) tastet sie radial ab und
//     schwenkt über Zapfen Q den Schwenkschlitten 428 (Kammer kippt nach hinten zum Füllen, nach vorn zum Auswurf).
//     Die Kurvenkontur wird aus der Soll-Bewegung rückgerechnet (Hüllkurve der Rolle).
//   • Beim Vorwärtskippen wälzt das Ritzel 435 (auf dem Schlitten) am festen Zahnsegment 436 ab und dreht den
//     Hubhebel 433 → Auswurfstößel 432 hebt den Unterkolben 403 bis zur Kammeroberkante.
//   • Der feste, gefederte Abstreifer 416 hält den Puck vorn fest, während die Kammer weiter kippt → der Puck
//     rutscht hinten vom Sieb und fällt durch den hinteren Bodenschacht in den Tresterbehälter.
//   • groupInserted = false: Verriegelungshebel 420 schwenkt, danach fährt die Gruppe nach rechts/vorn heraus.
// Alle Koordinaten Welt-mm im eingesetzten Zustand (Ursprung Bodenmitte, +X rechts, +Y oben, +Z vorn).
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const softplus = (x, s) => (x / s > 30 ? x : s * Math.log1p(Math.exp(x / s)));
const softclamp = (x, lo, hi, s) => hi - softplus(hi - (lo + softplus(x - lo, s)), s);
const rotYZ = (y, z, a) => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];

// ------------------------------------------------------------------ Hauptmaße / Kinematik-Parameter
const X_CH = 86, Z_CH = 52;          // Kammerachse (senkrecht, eingeschwenkt)
const PV = [92, 52];                 // Schwenkachse Schlitten (y, z)
const AX = [200, 52];                // Kurbelachse (y, z)
const RK = 34;                       // Exzenterradius
const D_MAX = 50;                    // Hub Oberkolben-Schlitten
const Y_CH0 = 104, Y_CH1 = 162;      // Kammer unten / oben
const Y_LP = 98, H_LP = 28;          // Unterkolben unten (Ruhe), Höhe → Sieb bei 126
const Y_TP = 184, H_TP = 22;         // Oberkolben unten (Ruhe), Höhe
const PUCK_H = 12;                   // Puckhöhe bei puck = 1
const TILT_FILL = -18 * DEG, TILT_EJECT = 20 * DEG;
const Z_BLADE = 98.6;                // Abstreiferfläche in Ruhe (Welt-z)
const bladeAt = (c) => Z_BLADE - 25 * (sstep(0.80, 0.835, c) - sstep(0.855, 0.885, c)); // Schieberweg
const RR = 4;                        // Rollenradius Steuerstößel
const RHO0 = 44;                     // Wälzradius der Rolle bei senkrechter Kammer
const Q_ARM = 20;                    // Hebelarm Zapfen Q am Schlitten
const SEG_R = 19, PIN_R = 5;         // Zahnsegment z76 / Ritzel z20, m 0,5
const C_ARM = SEG_R + PIN_R;         // Abstand Ritzelwelle – Schwenkachse
const C_DIR = [-0.25, 0.9682458];    // Lage Ritzelwelle (y, z) relativ zur Schwenkachse
const Y_FOOT0 = 66;                  // Fußbolzen Auswurfstößel (Ruhe)
const AD_DIR = [-0.5, -0.8660254];   // Antriebszahnrad relativ zur Kurbelachse, Achsabstand 36 (z36/z36)
const AD = [AX[0] + 36 * AD_DIR[0], AX[1] + 36 * AD_DIR[1]];

// Bewegungsprofile über c
const tiltAt = (c) => TILT_FILL * (sstep(0.08, 0.17, c) - sstep(0.30, 0.38, c)) + TILT_EJECT * (sstep(0.70, 0.80, c) - sstep(0.85, 0.95, c));
function pressAt(c) {
  const b = (c - 0.5) * TAU; // Abstand vom unteren Totpunkt
  return softclamp(2 * RK * Math.cos(b) - 14, 0, D_MAX, 2.2);
}
const C_LOC = [C_ARM * C_DIR[0], C_ARM * C_DIR[1]]; // Ritzelwelle im Schlittenrahmen (rel. Schwenkachse)
const RATIO_SEG = SEG_R / PIN_R;
const FORK_REST = 40.8 * DEG;
function forkAngle0() { return Math.atan2(PV[1] - (PV[1] + C_LOC[1]) + 0, (Y_FOOT0 - (PV[0] + C_LOC[0]))); }
const FORK_A0 = Math.atan2(Z_CH - (PV[1] + C_LOC[1]), Y_FOOT0 - (PV[0] + C_LOC[0])); // atan2(z, y)
function liftFromTilt(phi) {
  const d = RATIO_SEG * Math.max(0, phi);
  const a = FORK_A0 + d, dz = Z_CH - (PV[1] + C_LOC[1]);
  const dy = (dz * Math.cos(a)) / Math.sin(a);
  return { delta: d, lift: Math.max(0, PV[0] + C_LOC[0] + dy - Y_FOOT0) };
}
void forkAngle0;

// Steuerstößel: Gerade durch Kurbelachse mit Richtung w, Zapfen Q0 = PV + Q_ARM·n (n ⟂ w) liegt auf der Geraden
function solveRod() {
  let lo = 150 * DEG, hi = 185 * DEG;
  const f = (b) => {
    const w = [Math.cos(b), Math.sin(b)], n = [-w[1], w[0]];
    const q = [PV[0] + Q_ARM * n[0], PV[1] + Q_ARM * n[1]];
    return (q[0] - AX[0]) * w[1] - (q[1] - AX[1]) * w[0];
  };
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; }
  const b = (lo + hi) / 2, w = [Math.cos(b), Math.sin(b)], n = [-w[1], w[0]];
  const q0 = [PV[0] + Q_ARM * n[0], PV[1] + Q_ARM * n[1]];
  const s0 = (q0[0] - AX[0]) * w[0] + (q0[1] - AX[1]) * w[1];
  return { beta: b, w, n, q0, s0 };
}
const ROD = solveRod();
function rhoAt(phi) {
  const r = rotYZ(ROD.q0[0] - PV[0], ROD.q0[1] - PV[1], phi);
  const q = [PV[0] + r[0], PV[1] + r[1]];
  return { rho: RHO0 + (q[0] - ROD.q0[0]) * ROD.w[0] + (q[1] - ROD.q0[1]) * ROD.w[1], q };
}

// Puck während Auswurf/Abstreifen: Verschiebung s (lokal −z auf dem Sieb), Absturz ab s > 20
function puckSlide(c, h) {
  const phi = tiltAt(c), { lift } = liftFromTilt(phi);
  const yT = Y_LP + H_LP + lift - PV[0] + h; // Puck-Oberkante, lokal relativ Schwenkachse
  if (yT <= Y_CH1 - PV[0]) return 0; // noch in der Kammer
  const sn = Math.sin(phi), cs = Math.cos(phi);
  if (PV[0] + yT * cs - 20 * sn < 157) return 0; // unterhalb der Abstreiferkante
  return Math.max(0, 20 - (bladeAt(c) - PV[1] - yT * sn) / cs);
}

// ------------------------------------------------------------------ Geometrie-Hilfen
const toX = (g) => g.rotateZ(-Math.PI / 2);     // Achse +Y → +X
const toZ = (g) => g.rotateX(Math.PI / 2);      // Achse +Y → +Z
/** Shape aus [z, y, f]-Punkten (für Extrusion entlang X) */
const shapeZY = (pts, holes = []) => kit.polyShape(pts.map(([z, y, f]) => [-z, y, f || 0]), holes.map((h) => (h instanceof THREE.Path ? h : h.map(([z, y, f]) => [-z, y, f || 0]))));
const rectZY = (z0, z1, y0, y1, r = 0) => kit.roundedRectShape(z1 - z0, y1 - y0, r, -(z0 + z1) / 2, (y0 + y1) / 2);
const circZY = (z, y, r, seg = 32) => kit.circleShape(r, -z, y, seg);
/** Extrusion in X: Shape (−z, y) → Dicke t ab x0 */
const extX = (shape, x0, t, o = {}) => kit.extrude(shape, t, { bevel: o.bevel ?? Math.min(0.4, t * 0.2), bevelSegments: o.bevelSegments ?? 1, curveSegments: o.curveSegments ?? 12 }).rotateY(Math.PI / 2).translate(x0, 0, 0);
/** Zahnrad mit Achse +X (x0 … x0+w) */
const gearX = (z, m, w, o = {}) => kit.gear(z, m, w, { bevel: 0, ...o }).rotateY(Math.PI / 2);
/** Zylinder entlang X */
const cylX = (r, x0, len, o = {}) => toX(kit.cylinder(r, len, { segments: o.segments ?? 24, chamfer: o.chamfer, fillet: o.fillet })).translate(x0, 0, 0);
const ringX = (rO, rI, x0, len, o = {}) => toX(kit.ring(rO, rI, len, { segments: o.segments ?? 32, fillet: o.fillet ?? -Math.min(0.25, (rO - rI) * 0.3, len * 0.3) })).translate(x0, 0, 0);
const latheX = (prof, o = {}) => toX(kit.lathe(prof, { segments: o.segments ?? 32 }));
const box = (x0, x1, y0, y1, z0, z1, r = 0.6) => kit.roundedBox(x1 - x0, y1 - y0, z1 - z0, Math.min(r, (x1 - x0) / 2.1, (y1 - y0) / 2.1, (z1 - z0) / 2.1), { segments: 1 }).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const merge = (list) => kit.mergeParts(list.filter(Boolean));

/** Zahnrad-Phase: Rad 1 Zahn auf Mittellinie β (atan2(z,y)), Rad 2 Lücke gegenüber */
const gearPhase1 = (beta) => beta + 90 * DEG;
const gearPhase2 = (beta, z2) => beta + 270 * DEG - Math.PI / z2;

// ------------------------------------------------------------------ Marching Squares (Nut-/Kurvenkonturen)
function isoLoops(f, nx, ny, x0, y0, h) {
  const W = nx + 1, pts = new Map(), adj = new Map();
  const eH = (i, j) => j * nx + i, eV = (i, j) => nx * (ny + 1) + j * W + i;
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v0 = f[j * W + i], v1 = f[j * W + i + 1], v2 = f[(j + 1) * W + i + 1], v3 = f[(j + 1) * W + i];
    const code = (v0 < 0 ? 1 : 0) | (v1 < 0 ? 2 : 0) | (v2 < 0 ? 4 : 0) | (v3 < 0 ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const B = () => { const id = eH(i, j); if (!pts.has(id)) { const t = v0 / (v0 - v1); pts.set(id, [x0 + (i + t) * h, y0 + j * h]); } return id; };
    const R = () => { const id = eV(i + 1, j); if (!pts.has(id)) { const t = v1 / (v1 - v2); pts.set(id, [x0 + (i + 1) * h, y0 + (j + t) * h]); } return id; };
    const T = () => { const id = eH(i, j + 1); if (!pts.has(id)) { const t = v3 / (v3 - v2); pts.set(id, [x0 + (i + t) * h, y0 + (j + 1) * h]); } return id; };
    const L = () => { const id = eV(i, j); if (!pts.has(id)) { const t = v0 / (v0 - v3); pts.set(id, [x0 + i * h, y0 + (j + t) * h]); } return id; };
    const ctr = (v0 + v1 + v2 + v3) / 4 < 0;
    switch (code) {
      case 1: case 14: link(L(), B()); break;
      case 2: case 13: link(B(), R()); break;
      case 3: case 12: link(L(), R()); break;
      case 4: case 11: link(R(), T()); break;
      case 6: case 9: link(B(), T()); break;
      case 7: case 8: link(L(), T()); break;
      case 5: if (ctr) { link(B(), R()); link(L(), T()); } else { link(L(), B()); link(R(), T()); } break;
      case 10: if (ctr) { link(L(), B()); link(R(), T()); } else { link(B(), R()); link(L(), T()); } break;
    }
  }
  const seen = new Set(), loops = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop = []; let prev = -1, cur = start;
    for (let guard = 0; guard < 200000; guard++) {
      seen.add(cur); loop.push(pts.get(cur));
      const nb = adj.get(cur); const nxt = nb[0] !== prev ? nb[0] : nb[1];
      if (nxt === undefined || nxt === start) break;
      prev = cur; cur = nxt;
      if (seen.has(cur)) break;
    }
    if (loop.length > 8) loops.push(loop);
  }
  return loops;
}
const loopArea = (l) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const decimate = (l, k = 2) => l.filter((_, i) => i % k === 0);
/** Abstandsfeld zu geschlossenem Polygonzug (u,v) auf Raster; mode 'band' (|d|−r) oder 'inner' (innen & d ≥ r) */
function fieldLoops(poly, r, mode, u0, u1, v0, v1, h) {
  const nx = Math.ceil((u1 - u0) / h), ny = Math.ceil((v1 - v0) / h), W = nx + 1;
  const f = new Float32Array(W * (ny + 1));
  const n = poly.length;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = u0 + i * h, v = v0 + j * h;
    let dmin = 1e9, inside = false;
    for (let k = 0; k < n; k++) {
      const a = poly[k], b = poly[(k + 1) % n];
      const ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1e-9;
      const t = clamp(((u - a[0]) * ex + (v - a[1]) * ey) / l2);
      const dx = u - a[0] - t * ex, dy = v - a[1] - t * ey, d2 = dx * dx + dy * dy;
      if (d2 < dmin) dmin = d2;
      if ((a[1] > v) !== (b[1] > v) && u < a[0] + ((v - a[1]) / (b[1] - a[1])) * ex) inside = !inside;
    }
    const d = Math.sqrt(dmin);
    let val = mode === 'band' ? d - r : inside ? r - d : r + d;
    if (i === 0 || j === 0 || i === nx || j === ny) val = Math.abs(val) + 0.01;
    f[j * W + i] = val;
  }
  return isoLoops(f, nx, ny, u0, v0, h);
}

// ------------------------------------------------------------------ build
export function build(ctx) {
  const params = ctx && ctx.params;
  const demo = !!(params && params.has && params.has('brewdemo'));
  const asm = registry.assembly('brewgroup', { name: 'Brühgruppe', number: '400', explode: [1, 0, 0], explodeDist: 160, order: 40 });
  const P = (o) => registry.part(asm, o);
  const M = (k) => mat.get(k);

  // ================================================================ MASCHINENSEITE (fest)
  // ---- 423 Halteplatte: senkrechte Platte x 10…11,5 + Bodenblech y 60…61,5 (Ausschnitt für Tresterfall)
  {
    const vert = shapeZY([[-38, 64, 4], [104, 64, 4], [104, 240, 6], [40, 240, 6], [40, 214, 4], [-38, 214, 6]],
      [rectZY(4, 30, 150, 196, 3), rectZY(60, 96, 120, 200, 6), circZY(70, 90, 6)]);
    kit.perforate(vert, { grid: [3, 2], pitch: [16, 16], d: 5, center: [-78, 226] });
    const base = kit.polyShape([[11.5, 38, 3], [114, 38, 4], [114, -104, 4], [11.5, -104, 3]], [kit.roundedRectShape(46, 92, 6, 87, -50)]);
    const bend = latheX([[0, 0], [0, 0]], {}); void bend;
    const corner = toX(kit.lathe([[0.01, 0], [1.5, 0], [1.5, 1.5], [0.01, 1.5]], { segments: 4, phiLength: 90, closed: true }));
    void corner;
    P({ number: '423', name: 'Halteplatte Brühgruppen-Antrieb', material: 'DC01 verzinkt', spec: 'Stahlblech t = 1,5, abgekantet, Durchzüge M3, Ausschnitt Tresterschacht 46 × 92',
      mesh: merge([extX(vert, 10, 1.5, { bevel: 0.25 }), kit.extrude(base, 1.5, { bevel: 0.25, axis: 'y' }).translate(0, 60, 0), box(10, 13, 60, 63, -38, 104, 1.4)]),
      mat: 'steelZinc', explode: [-40, 0, 0], step: 400 });
  }
  // ---- 475 Einschubschienen (vorn/hinten)
  {
    const prof = (z0, z1) => merge([box(12, 114, 61.5, 63.2, z0, z1, 0.6), box(14, 114, 63.2, 66.5, (z0 + z1) / 2 - 1.5, (z0 + z1) / 2 + 1.5, 0.8), box(108, 114, 63.2, 70, z0, z1, 0.8)]);
    P({ number: '475', name: 'Einschubschiene Brühgruppe (2×)', material: 'POM', spec: 'Gleitleiste 102 × 8 × 5, Führungssteg 3 × 3,3, Endanschlag',
      mesh: merge([prof(0, 8), prof(92, 102)]), mat: 'plasticWhite', explode: [0, -15, 0], step: 401 });
    for (const [x, z] of [[30, 4], [90, 4], [30, 97], [90, 97]]) norm.screw(asm, { iso: 'ISO 14583', size: 'M2.5x3', at: [x, 63.2, z], dir: [0, -1, 0], step: 401.5 });
  }

  // ---- Getriebe: Wellenlagen aus Kette Motor → Abtrieb
  const S0 = [120, -20.5], S4 = [AD[0], AD[1]];
  const stages = [
    { m: 0.8, zp: 10, zw: 30, w: 3.5, x: 14 },
    { m: 0.8, zp: 10, zw: 36, w: 3.5, x: 18 },
    { m: 1.0, zp: 12, zw: 36, w: 4.5, x: 22 },
    { m: 1.0, zp: 12, zw: 44, w: 4.5, x: 27 },
  ];
  const cd = stages.map((s) => (s.m * (s.zp + s.zw)) / 2);
  const ux = [(S4[0] - S0[0]), (S4[1] - S0[1])], ul = Math.hypot(...ux), u = [ux[0] / ul, ux[1] / ul];
  const rot2 = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
  const S1 = (() => { const d = rot2(u, 38 * DEG); return [S0[0] + cd[0] * d[0], S0[1] + cd[0] * d[1]]; })();
  const S2 = (() => { const d = rot2(u, -30 * DEG); return [S1[0] + cd[1] * d[0], S1[1] + cd[1] * d[1]]; })();
  const S3 = (() => {
    const dx = S4[0] - S2[0], dy = S4[1] - S2[1], d = Math.hypot(dx, dy);
    const a = (cd[2] * cd[2] - cd[3] * cd[3] + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, cd[2] * cd[2] - a * a));
    const mx = S2[0] + (a * dx) / d, my = S2[1] + (a * dy) / d;
    const c1 = [mx - (hh * dy) / d, my + (hh * dx) / d], c2 = [mx + (hh * dy) / d, my - (hh * dx) / d];
    return c1[1] < c2[1] ? c1 : c2; // hinten-unten bleiben
  })();
  const SH = [S0, S1, S2, S3, S4];
  const tipR = [stages[0].m * (stages[0].zp / 2 + 1), stages[0].m * (stages[0].zw / 2 + 1), stages[1].m * (stages[1].zw / 2 + 1), stages[2].m * (stages[2].zw / 2 + 1), stages[3].m * (stages[3].zw / 2 + 1)];

  // ---- 463/464 Getriebegehäuse (konvexe Hülle um alle Räder, 2 Schalen)
  const hull = (rad) => {
    const pts = [];
    SH.forEach((s, i) => { const r = Math.max(tipR[i], i === 0 ? 16.5 : 0) + rad; for (let k = 0; k < 28; k++) { const a = (k / 28) * TAU; pts.push([s[1] + Math.cos(a) * r, s[0] + Math.sin(a) * r]); } });
    pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    return lo.slice(0, -1).concat(up.slice(0, -1)); // [z, y]
  };
  const hOut = hull(3.0), hIn = hull(1.5);
  const zyShape = (h, holes = []) => kit.polyShape(h.map(([z, y]) => [-z, y]), holes);
  const ringShape = (outer, inner) => { const s = zyShape(outer); s.holes.push(new THREE.Path(inner.map(([z, y]) => new THREE.Vector2(-z, y)))); return s; };
  const bossList = [];
  { // Schraubdome an 4 Hüllpunkten (weit auseinander)
    const cand = hOut.map(([z, y]) => [z, y]);
    const pick = [cand.reduce((a, b) => (b[1] > a[1] ? b : a)), cand.reduce((a, b) => (b[1] < a[1] ? b : a)), cand.reduce((a, b) => (b[0] > a[0] ? b : a)), cand.reduce((a, b) => (b[0] < a[0] ? b : a))];
    const cz = hOut.reduce((s, p) => s + p[0], 0) / hOut.length, cy = hOut.reduce((s, p) => s + p[1], 0) / hOut.length;
    for (const [z, y] of pick) { const dz = cz - z, dy = cy - y, l = Math.hypot(dz, dy); bossList.push([z + (dz / l) * 4.5, y + (dy / l) * 4.5]); }
  }
  const shaftHoles = (rad) => SH.map(([y, z]) => circZY(z, y, rad, 20));
  {
    const sideB = zyShape(hOut, shaftHoles(1.6).slice(1, 4));
    const wallB = ringShape(hOut, hIn);
    const bosses = bossList.map(([z, y]) => toX(kit.ring(3.2, 1.25, 9.25, { segments: 16, fillet: -0.2 })).translate(13.5, y, z));
    const bear = SH.map(([y, z], i) => (i === 0 ? null : toX(kit.ring(i === 4 ? 4.6 : 3.2, i === 4 ? 2.6 : 1.6, 2.5, { segments: 20, fillet: -0.2 })).translate(13.5, y, z)));
    const ribs = [];
    for (let i = 0; i < 4; i++) { const a = SH[i], b = SH[i + 1]; const mz = (a[1] + b[1]) / 2, my = (a[0] + b[0]) / 2; ribs.push(box(10.4, 12.2, my - 0.8, my + 0.8, mz - 6, mz + 6, 0.4)); }
    P({ number: '463', name: 'Getriebegehäuse Unterteil', material: 'PA66-GF30', spec: 'Schale Wand 1,5, Lagerbuchsen für 4 Wellen, 4 Schraubdome ST2,9, Außenrippen',
      mesh: merge([extX(sideB, 12, 1.5, { bevel: 0.3 }), extX(wallB, 13.5, 9.25, { bevel: 0.2 }), ...bosses, ...bear.filter(Boolean), ...ribs]), mat: 'plasticDark', explode: [-30, 0, 0], step: 402 });
    const sideC = zyShape(hOut, [circZY(S0[1], S0[0], 10.2, 32), circZY(S4[1], S4[0], 4.2, 24)]);
    const wallC = ringShape(hOut, hIn);
    const bossesC = bossList.map(([z, y]) => merge([toX(kit.ring(3.2, 1.6, 9.75, { segments: 16, fillet: -0.2 })).translate(22.75, y, z), toX(kit.ring(3.6, 1.6, 1.2, { segments: 16, fillet: -0.2 })).translate(32.3, y, z)]));
    const bearC = [toX(kit.ring(6.5, 4.2, 2.5, { segments: 24, fillet: -0.2 })).translate(33.5, S4[0], S4[1]), toX(kit.ring(3.2, 1.6, 2.5, { segments: 16, fillet: -0.2 })).translate(30, S1[0], S1[1]), toX(kit.ring(3.2, 1.6, 2.5, { segments: 16, fillet: -0.2 })).translate(30, S2[0], S2[1]), toX(kit.ring(3.2, 1.6, 1.5, { segments: 16, fillet: -0.2 })).translate(32, S3[0], S3[1])];
    const flange = toX(kit.ring(17.5, 10.2, 1.5, { segments: 40, fillet: -0.2 })).translate(32, S0[0], S0[1]);
    // Relief: Drehrichtungspfeil auf dem Deckel
    const arrow = extX(shapeZY([[S4[1] - 30, S4[0] - 28], [S4[1] - 18, S4[0] - 28], [S4[1] - 18, S4[0] - 31], [S4[1] - 12, S4[0] - 26], [S4[1] - 18, S4[0] - 21], [S4[1] - 18, S4[0] - 24], [S4[1] - 30, S4[0] - 24]]), 33.5, 0.5, { bevel: 0.1 });
    P({ number: '464', name: 'Getriebegehäuse Deckel', material: 'PA66-GF30', spec: 'Schale Wand 1,5, Motorflansch Ø40, Abtriebslager Ø13, Drehrichtungspfeil als Relief',
      mesh: merge([extX(sideC, 32, 1.5, { bevel: 0.3 }), extX(wallC, 22.75, 9.25, { bevel: 0.2 }), ...bossesC, ...bearC, flange, arrow]), mat: 'plasticDark', explode: [-10, 0, 0], step: 410 });
    for (const [z, y] of bossList) norm.tappingScrew(asm, { size: 'ST2.9x22', at: [33.5, y, z], dir: [-1, 0, 0], step: 410.5 }); // bis in Durchzug der Halteplatte
  }

  // ---- Zahnräder (Motor → Abtrieb), Wellen
  const gears = []; // { part, ratioToOut, phase }
  {
    const st = stages;
    const beta = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
    // Drehzahlverhältnisse relativ zur Abtriebswelle (ω4 = 1)
    const w4 = 1, w3 = -w4 * (st[3].zw / st[3].zp), w2 = -w3 * (st[2].zw / st[2].zp), w1 = -w2 * (st[1].zw / st[1].zp), w0 = -w1 * (st[0].zw / st[0].zp);
    const W = [w0, w1, w2, w3, w4];
    const ph = [0, 0, 0, 0, 0]; // Grundphasen der Räder (Ritzel/Rad je Welle)
    const phPin = [0, 0, 0, 0], phWheel = [0, 0, 0, 0];
    // Stufe k: Ritzel auf Welle k, Rad auf Welle k+1
    for (let k = 0; k < 4; k++) { const b = beta(SH[k], SH[k + 1]); phPin[k] = gearPhase1(b); phWheel[k] = gearPhase2(b, st[k].zw); }
    void ph;
    const mkGear = (num, name, z, m, w, x, s, extra, matK, ratio, phase, explode, step) => {
      const g = merge([gearX(z, m, w, { bore: extra.bore ?? 0, boreFlat: extra.boreFlat, bevel: 0 }).translate(x, 0, 0), ...(extra.add || [])]);
      const grp = registry.group(asm, { name, pos: [0, s[0], s[1]] });
      const p = P({ number: num, name, material: matK === 'plasticWhite' ? 'POM' : 'PA66', spec: `z = ${z}, m = ${String(m).replace('.', ',')}, b = ${String(w).replace('.', ',')}${extra.spec || ''}`, mesh: g, mat: matK, parent: grp, explode, step });
      gears.push({ obj: p.object, ratio, phase });
      return p;
    };
    // Motorritzel z10 (auf Motorwelle Ø2 mit Abflachung)
    mkGear('465', 'Motorritzel z10', st[0].zp, st[0].m, st[0].w, st[0].x, S0, { bore: 2, boreFlat: 0.7, add: [ringX(2.6, 1.0, st[0].x + st[0].w, 3.5, { segments: 16 })], spec: ', Messing, auf Welle Ø2 aufgepresst' }, 'brass', W[0], phPin[0], [-14, 0, 0], 405);
    // Zwischenräder: Rad (Stufe k-1) + Ritzel (Stufe k) als Doppelrad
    for (let k = 1; k <= 3; k++) {
      const wh = st[k - 1], pi = st[k];
      const wheel = gearX(wh.zw, wh.m, wh.w, { bore: 3, bevel: 0, spokes: wh.zw >= 30 ? { n: 4 } : undefined }).translate(wh.x, 0, 0);
      const pin = gearX(pi.zp, pi.m, pi.w, { bore: 3, bevel: 0 }).translate(pi.x, 0, 0);
      const hub = ringX(3.2, 1.5, wh.x + wh.w - 0.1, pi.x - (wh.x + wh.w) + 0.2, { segments: 16 });
      const grp = registry.group(asm, { name: `Doppelrad ${k}`, pos: [0, SH[k][0], SH[k][1]] });
      const p = P({ number: String(465 + k), name: `Doppelrad ${k} (z${wh.zw}/z${pi.zp})`, material: 'POM', spec: `Rad z${wh.zw} m${String(wh.m).replace('.', ',')} + Ritzel z${pi.zp} m${String(pi.m).replace('.', ',')}, Bohrung Ø3`, mesh: merge([wheel, pin, hub]), mat: k === 2 ? 'plasticNatural' : 'plasticWhite', parent: grp, explode: [-14 + 3 * k, 0, 0], step: 405 + k });
      // Phase: Rad passt zu Stufe k-1, Ritzel zu Stufe k → Mittel (Abweichung visuell vernachlässigbar)
      gears.push({ obj: p.object, ratio: W[k], phase: phWheel[k - 1] });
      void pin;
    }
    // Achsen der Zwischenräder (Instanzen)
    P({ number: '472', name: 'Zwischenachse Ø3 (3×)', material: '1.4305', spec: 'Ø3 h7 × 18,5, eingepresst', mesh: merge([1, 2, 3].map((k) => cylX(1.5, 13.5, 18.5, { segments: 12, chamfer: 0.2 }).translate(0, SH[k][0], SH[k][1]))), mat: 'steelPolished', explode: [-20, 0, 0], step: 404 });
    // Abtriebsrad z44 + Abtriebswelle mit Mitnehmerprofil (Torx-artiges Vielzahnprofil)
    const prof = kit.torxShape(7.6, 48);
    const shaftProf = kit.extrude(prof, 7, { bevel: 0.3 }).rotateY(Math.PI / 2).translate(36.2, 0, 0);
    const outGrp = registry.group(asm, { name: 'Abtrieb', pos: [0, S4[0], S4[1]] });
    const outGear = merge([gearX(st[3].zw, st[3].m, st[3].w, { bore: 4, bevel: 0, spokes: { n: 5 } }).translate(st[3].x, 0, 0), ringX(4.6, 2.0, st[3].x - 2, 2, { segments: 20 })]);
    const pg = P({ number: '470', name: 'Abtriebsrad z44', material: 'POM', spec: 'z = 44, m = 1, b = 4,5, 5 Speichen, auf Welle verstiftet', mesh: outGear, mat: 'plasticWhite', parent: outGrp, explode: [-8, 0, 0], step: 409 });
    gears.push({ obj: pg.object, ratio: W[4], phase: phWheel[3] });
    const shaft = merge([cylX(2, 13.5, 22.7, { segments: 20, chamfer: 0.3 }), cylX(3.9, 33.5, 2.7, { segments: 24, chamfer: 0.3 }), shaftProf]);
    const ps = P({ number: '471', name: 'Abtriebswelle mit Mitnehmerprofil', material: '1.4305', spec: 'Ø4 / Bund Ø7,8, Vielzahnprofil A 7,6 × 7 (Gegenprofil zu 410)', mesh: shaft, mat: 'steelPolished', parent: outGrp, explode: [-8, 0, 0], step: 408 });
    gears.push({ obj: ps.object, ratio: W[4], phase: 0 });
    // Schaltnocke auf Abtriebswelle
    const camSh = kit.polyShape(Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * TAU; const r = Math.abs(((a / DEG + 180) % 360) - 180) < 16 ? 10.5 : 13; return [Math.cos(a) * r, Math.sin(a) * r]; }), [kit.circleShape(2, 0, 0, 16)]);
    const pc = P({ number: '461', name: 'Schaltnocke Endlage', material: 'POM', spec: 'Ø26 × 2,5, Rastkerbe 32° für Grundstellung (Kurbel oben)', mesh: kit.extrude(camSh, 2.5, { bevel: 0.25 }).rotateY(Math.PI / 2).translate(33.8, 0, 0), mat: 'plasticWhite', parent: outGrp, explode: [6, 0, 0], step: 411 });
    gears.push({ obj: pc.object, ratio: W[4], phase: Math.PI }); // Kerbe zeigt bei c = 0 zum Schalter
    // Gleitlagerscheiben
    norm.washer(asm, { size: 'M4', at: [13.5, S4[0], S4[1]], dir: [1, 0, 0], step: 408.5 });
  }

  // ---- 422 Getriebemotor 24 V (Motor hinter der Gruppe, Achse +X)
  const motorGrp = registry.group(asm, { name: 'Getriebemotor', pos: [0, S0[0], S0[1]] });
  {
    const can = latheX([[0, 0], [18.5, 0, 1.2], [18.5, 60, 1.5], [17, 61.5], [0, 61.5]], { segments: 48 }).translate(36, 0, 0);
    const flange = merge([latheX([[0, 0], [12, 0, 0.5], [12, 2.5, 0.5], [0, 2.5]], { segments: 40 }).translate(33.5, 0, 0)]);
    const cap = latheX([[0, 0], [17.5, 0, 0.6], [17.5, 7, 2], [6, 8.2], [6, 10, 0.5], [0, 10]], { segments: 40 }).translate(97.5, 0, 0);
    const bead = toX(kit.torus(18.5, 0.6, { radial: 6, tubular: 48 })).translate(66, 0, 0);
    const vents = [0, 90, 180, 270].map((a) => box(98, 103, -1.5, 1.5, -14, -8, 0.4).rotateX(a * DEG));
    const shaft = cylX(1, 15, 21, { segments: 10 });
    P({ number: '422', name: 'Getriebemotor 24 V DC (Motor)', material: 'Stahl', spec: 'Ø37 × 72, 24 V DC, ca. 6 000 min⁻¹ Leerlauf, mit Stirnradgetriebe 1 : 119 → Abtrieb ≈ 50 min⁻¹, Welle Ø2',
      mesh: [{ geo: can, mat: 'steelBlack' }, { geo: merge([flange, shaft]), mat: 'steelPolished' }, { geo: merge([cap, ...vents]), mat: 'plasticBlack' }, { geo: bead, mat: 'steelBlack' }],
      parent: motorGrp, explode: [40, 0, 0], step: 412 });
    // Anschlussfahnen + Steckhülsen
    for (const s of [-1, 1]) norm.faston(asm, { type: 'male', at: [107.5, 6 * s, 0], dir: [1, 0, 0], spin: 90, parent: motorGrp, step: 412.5 });
    const fa = [-1, 1].map((s) => norm.faston(asm, { type: 'female', at: [111, 6 * s, 0], dir: [-1, 0, 0], color: s < 0 ? 'blue' : 'red', parent: motorGrp, step: 412.6 }));
    void fa;
    for (const s of [-1, 1]) norm.screw(asm, { iso: 'ISO 14580', size: 'M2.5x5', at: [33.5, 0, 0], dir: [-1, 0, 0], parent: motorGrp, step: 412.4, meta: { pos: s } });
  }
  // Motorschrauben richtig platzieren (Flansch Lochkreis Ø20)
  {
    const ms = registry.parts.filter((p) => p.asm === asm && p.name.includes('M2,5×5'));
    ms.forEach((p, i) => { p.node.position.set(33.5, (i ? 1 : -1) * 8, 0); p.basePos = p.node.position.clone(); });
  }
  registry.port('elec.brewMotor', [111 + 21, S0[0], S0[1]].map((v, i) => (i === 0 ? 116 : v)), { dir: [0, 0, -1], kind: 'elec', d: 4 });

  // ---- 421 Endlagen-Mikroschalter mit Rollenhebel an der Schaltnocke
  const swPos = [S4[0] - 22, S4[1] - 16]; // (y, z)
  let swLever;
  {
    const body = merge([box(33.5, 39.8, -5, 5, -10, 10, 0.8), cylX(1.3, 39.8, 0.4, { segments: 12 }).translate(0, 0, -5.5)]);
    const holes = [-1, 1].map((s) => ringX(1.6, 1.15, 39.8, 0.3, { segments: 12 }).translate(0, 0, s * 4.75));
    const grp = registry.group(asm, { name: 'Endschalter', pos: [0, swPos[0], swPos[1]], rot: [-35, 0, 0] });
    P({ number: '421', name: 'Mikroschalter Endlage (Rollenhebel)', material: 'PBT-GF30', spec: '20 × 10 × 6, Wechsler 5 A / 250 V, Silberkontakt, Stellweg 1,5, Anschluss Faston 4,8', mesh: merge([body, ...holes]), mat: 'plasticBlack', parent: grp, explode: [12, 0, 0], step: 413 });
    const lev = registry.group(asm, { name: 'Schalthebel', parent: grp, pos: [36.5, 5, -8] });
    swLever = P({ number: '476', name: 'Rollenhebel Endschalter', material: '1.4310', spec: 'Federstahl 0,3, Rolle Ø4 POM', mesh: [{ geo: box(-0.6, 0.6, 0, 0.3, 0, 15, 0.1), mat: 'springSteel' }, { geo: cylX(2, -1.5, 3, { segments: 16 }).translate(0, 2.2, 15), mat: 'plasticWhite' }], parent: lev, explode: [12, 0, 0], step: 413 });
    swLever._grp = lev;
    for (const [i, s] of [[0, -1], [1, 1]]) norm.faston(asm, { type: 'female', at: [36.5, -5, s * 4.75], dir: [0, -1, 0], color: i ? 'red' : 'blue', parent: grp, step: 413.5 });
    norm.screw(asm, { iso: 'ISO 14580', size: 'M2x8', at: [39.8, 0, -1.2], dir: [-1, 0, 0], parent: grp, step: 413.4 });
    const wp = new THREE.Vector3(36.5, -26, 0).applyEuler(new THREE.Euler(-35 * DEG, 0, 0)).add(new THREE.Vector3(0, swPos[0], swPos[1]));
    registry.port('elec.brewSwitch', [wp.x, wp.y, wp.z], { dir: [0, 0, -1], kind: 'elec', d: 3 });
  }

  // ---- 462 Präsenzschalter (Stößel-Mikroschalter, von der linken Gruppenschale gedrückt)
  let presPlunger;
  {
    const bz = 62, by = 80;
    const brk = kit.bentSheet([[11.5, 0], [30, 0, 1.5], [30, 10]], 1.2, 16);
    P({ number: '477', name: 'Halter Präsenzschalter', material: 'DC01 verzinkt', spec: 'Winkel 1,2 × 16, 2 Bohrungen M2', mesh: brk.translate(0, by - 10, bz - 8), mat: 'steelZinc', explode: [-10, 0, 0], step: 414 });
    P({ number: '462', name: 'Präsenzschalter Brühgruppe', material: 'PBT-GF30', spec: 'Mikroschalter mit Stößel, Schließer, Stellweg 2, Faston 4,8', mesh: merge([box(30.6, 40.6, by - 1, by + 9, bz - 10, bz + 10, 0.8), ringX(2.4, 1.6, 40.6, 1, { segments: 16 }).translate(0, by + 4, bz)]), mat: 'plasticBlack', explode: [-6, 0, 0], step: 414.2 });
    const g = registry.group(asm, { name: 'Präsenzstößel', pos: [0, by + 4, bz] });
    presPlunger = P({ number: '478', name: 'Schaltstößel Präsenzschalter', material: 'POM', spec: 'Ø3 × 4, Hub 2', mesh: cylX(1.5, 40.6, 3.4, { segments: 14, fillet: 0.4 }), mat: 'plasticRed', parent: g, explode: [6, 0, 0], step: 414.3 });
    presPlunger._g = g;
    for (const s of [-1, 1]) norm.screw(asm, { iso: 'ISO 14580', size: 'M2x10', at: [40.6, by + 4, bz + s * 7], dir: [-1, 0, 0], step: 414.4 });
    for (const s of [-1, 1]) norm.faston(asm, { type: 'female', at: [35.6, by + 4 + s * 3, bz - 10], dir: [0, 0, -1], color: s < 0 ? 'blue' : 'red', spin: 90, step: 414.5 });
    registry.port('elec.groupPresence', [35.6, by + 4, bz - 31], { dir: [0, 0, -1], kind: 'elec', d: 3 });
  }

  // ---- 473 Wasserkupplung (Muffe mit Dichtung) + Halter + Zulaufschlauch 424 + Push-In
  const WC = [200, -6]; // (y, z) Kupplungsachse entlang X
  {
    const body = latheX([[3.2, 0], [5.5, 0, 0.5], [5.5, 4], [7, 4, 0.4], [7, 16, 0.6], [5, 18, 0.4], [3.6, 18], [3.6, 12], [3.2, 11.5]], { segments: 36 }).translate(46, WC[0], WC[1]);
    const nip = latheX([[1.5, 0], [3, 0, 0.3], [3.4, 2], [3, 3], [3.4, 5], [3, 6], [3, 8], [1.5, 8]], { segments: 24 }).translate(38, WC[0], WC[1]);
    P({ number: '473', name: 'Wasserkupplung Brühgruppe (Muffe)', material: 'PPS-GF40', spec: 'Steckmuffe Ø14 für Zulaufrohr Ø6, Einführfase 30°, Schlauchtülle Ø6 für Silikon 6×3', mesh: merge([body, nip]), mat: 'plasticBeige', explode: [-15, 0, 0], step: 415 });
    norm.oring(asm, { id: 6, cs: 1.5, at: [60.5, WC[0], WC[1]], dir: [1, 0, 0], number: '474', name: 'Dichtung Wasserkupplung O-Ring 6 × 1,5', material: 'EPDM', step: 415.2 });
    const brk = kit.bentSheet([[0, 0], [0, 10, 2], [28, 10]], 1.5, 14);
    P({ number: '479', name: 'Halter Wasserkupplung', material: 'DC01 verzinkt', spec: 'Winkel t 1,5, Spannlasche', mesh: merge([brk.clone().translate(11.5, WC[0] - 17, WC[1] - 7), box(37.5, 54, WC[0] - 8, WC[0] - 6.5, WC[1] - 7, WC[1] + 7, 0.3)]), mat: 'steelZinc', explode: [-10, 0, 0], step: 414.8 });
    norm.screw(asm, { iso: 'ISO 14583', size: 'M3x6', at: [45, WC[0] - 6.5, WC[1]], dir: [0, -1, 0], step: 415.4 });
    const hEnd = [30, WC[0], -38.5];
    norm.hose(asm, { points: [[38, WC[0], WC[1]], [33, WC[0], WC[1]], [30, WC[0], WC[1] - 8], hEnd], od: 6, id: 3, material: 'VMQ', bend: 7, number: '424', name: 'Silikonschlauch Brühgruppen-Zulauf Ø6×3', step: 416.2 });
    norm.earClamp(asm, { d: 6.6, at: [39.5, WC[0], WC[1]], dir: [1, 0, 0], spin: 0, step: 416.4 });
    registry.port('brew.water.in', hEnd, { dir: [0, 0, -1], d: 6, kind: 'water' });
  }

  // ================================================================ ENTNEHMBARE BRÜHGRUPPE
  const grp = registry.group(asm, { name: 'Brühgruppe (entnehmbar)' });

  // ---- Kurbelscheibe mit Steuerkurve (Kontur aus Bewegung)
  const NS = 240;
  const pitch = []; // (y, z) lokal in Scheibe
  for (let i = 0; i < NS; i++) {
    const c = i / NS, th = c * TAU, phi = tiltAt(c), { rho } = rhoAt(phi);
    const psi = ROD.beta - th;
    pitch.push([rho * Math.cos(psi), rho * Math.sin(psi)]);
  }
  const pitchZY = pitch.map(([y, z]) => [z, y]);
  let camLoop = fieldLoops(pitchZY, RR, 'inner', -56, 56, -56, 56, 0.4).sort((a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)))[0];
  camLoop = decimate(camLoop, 4);
  const camRmax = Math.max(...camLoop.map(([z, y]) => Math.hypot(z, y))), camRmin = Math.min(...camLoop.map(([z, y]) => Math.hypot(z, y)));

  // ---- Kulisse (geschlossene Nut) im Oberkolben-Schlitten: Relativbahn des Zapfens
  const locus = [];
  for (let i = 0; i < NS; i++) { const c = i / NS, th = c * TAU; locus.push([AX[1] + RK * Math.sin(th), AX[0] + RK * Math.cos(th) + pressAt(c)]); } // (z, y) Plattenrahmen (Ruhe)
  const GW = 3.25; // halbe Nutbreite (Zapfen Ø6 + Spiel)
  const gLoops = fieldLoops(locus, GW, 'band', 8, 96, 180, 244, 0.35).sort((a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)));
  const grooveOuter = decimate(gLoops[0], 3), grooveInner = gLoops[1] ? decimate(gLoops[1], 3) : null;

  // ---- Bewegliche Untergruppen
  const discG = registry.group(asm, { name: 'Kurbelscheibe', parent: grp, pos: [0, AX[0], AX[1]] });
  const drvG = registry.group(asm, { name: 'Antriebszahnrad', parent: grp, pos: [0, AD[0], AD[1]] });
  const carrierG = registry.group(asm, { name: 'Oberkolben-Schlitten', parent: grp });
  const tpG = registry.group(asm, { name: 'Oberkolben', parent: carrierG, pos: [X_CH, Y_TP, Z_CH] });
  const cradleG = registry.group(asm, { name: 'Schwenkschlitten', parent: grp, pos: [0, PV[0], PV[1]] });
  const lpG = registry.group(asm, { name: 'Unterkolben', parent: cradleG, pos: [X_CH, Y_LP - PV[0], Z_CH - PV[1]] });
  const hubG = registry.group(asm, { name: 'Hubhebel', parent: cradleG, pos: [0, C_LOC[0], C_LOC[1]] });
  const rodG = registry.group(asm, { name: 'Steuerstößel', parent: grp });
  const leverG = registry.group(asm, { name: 'Verriegelungshebel', parent: grp, pos: [112.3, 84, 90] });
  const cl = (x, y, z) => [x, y - PV[0], z - PV[1]]; // Welt → Schlittenrahmen

  // 409 Kurbelscheibe (Kurvenscheibe + Nabe)
  {
    const sh = kit.polyShape(camLoop.map(([z, y]) => [-z, y]), [kit.circleShape(4.05, 0, 0, 24)]);
    // Erleichterungstaschen (nicht durchgehend): als zweite, dünnere Scheibe ausgeführt → Rippenbild
    const web = kit.polyShape(Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * TAU; return [Math.cos(a) * (camRmin - 5), Math.sin(a) * (camRmin - 5)]; }), [kit.circleShape(4.05, 0, 0, 24)]);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 45 * DEG; web.holes.push(kit.circleShape(6.5, Math.cos(a) * 18, Math.sin(a) * 18, 24)); }
    const rim = extX(sh, 48, 2.4, { bevel: 0.4 }), rim2 = extX(sh, 53.6, 2.4, { bevel: 0.4 });
    const ribRing = extX(kit.polyShape(camLoop.map(([z, y]) => [-z, y]), [new THREE.Path(Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * TAU; return new THREE.Vector2(Math.cos(a) * (camRmin - 3.5), Math.sin(a) * (camRmin - 3.5)); }))]), 50.4, 3.2, { bevel: 0.2 });
    const webG = extX(web, 50.4, 3.2, { bevel: 0.3 });
    const spokes = [0, 1, 2, 3].map((k) => box(50.4, 53.6, -1.6, 1.6, 6, camRmin - 4, 0.3).rotateX((k / 4) * TAU));
    const hub = ringX(8, 4.05, 45, 13, { segments: 32, fillet: 0.4 });
    const pinBoss = cylX(5.5, 55.2, 1.2, { segments: 24 }).translate(0, RK, 0);
    P({ number: '409', name: 'Kurbelscheibe mit Steuerkurve', material: 'PA66-GF30', spec: `Ø${Math.round(2 * camRmax)} × 8, Kurvenkontur r ${camRmin.toFixed(1).replace('.', ',')}–${camRmax.toFixed(1).replace('.', ',')} (aus Schwenkbewegung berechnet), 4 Speichen, Stahlnabe`,
      mesh: [{ geo: merge([rim, rim2, ribRing, webG, ...spokes, pinBoss]), mat: 'plasticDark' }, { geo: hub, mat: 'steelBrushed' }], parent: discG, explode: [12, 0, 0], step: 444 });
    // 460 Kurbelrad z36 (außen, auf Nabe)
    P({ number: '460', name: 'Kurbelrad z36 (außenliegend)', material: 'POM', spec: 'z = 36, m = 1, b = 7, auf Kurbelwelle verstiftet', mesh: merge([gearX(36, 1, 7, { bore: 8 }).translate(37, 0, 0), ringX(8, 4.05, 36, 1.2, { segments: 32 })]), mat: 'plasticWhite', parent: discG, explode: [-22, 0, 0], step: 446 });
    // 411 Kurbelwelle
    P({ number: '411', name: 'Kurbelwelle Ø8', material: '1.4305', spec: 'Ø8 h9 × 24, Einstich für Sicherungsring, Querbohrung Ø2', mesh: cylX(4, 35.5, 22.5, { segments: 24, chamfer: 0.5 }), mat: 'steelPolished', parent: discG, explode: [-12, 0, 0], step: 443 });
    norm.circlip(asm, { d: 8, at: [57.6, 0, 0], dir: [1, 0, 0], parent: discG, step: 446.5 });
    norm.dowel(asm, { d: 2, length: 12, at: [40.5, 0, 0], dir: [0, 1, 0], parent: discG, number: '931', step: 446.6 });
    // 431 Exzenterzapfen + Gleitbuchse
    P({ number: '431', name: 'Exzenterzapfen Ø6 mit Gleitbuchse', material: '1.4305', spec: `Ø6 × 9, r = ${RK} mm, Gleitbuchse PTFE-POM`, mesh: [{ geo: merge([cylX(2.5, 54, 6.5, { segments: 20 }), cylX(3.2, 54.2, 1.2, { segments: 20 })]), mat: 'steelPolished' }, { geo: ringX(3.0, 2.5, 56.4, 4.0, { segments: 24 }), mat: 'plasticWhite' }], pos: [0, RK, 0], parent: discG, explode: [10, 0, 0], step: 445 });
  }
  // 410 Antriebszahnrad z36 mit Mitnehmer-Innenprofil (auf Lagerzapfen 459)
  let drvPart;
  {
    const sh = new THREE.Shape(); void sh;
    const gear = gearX(36, 1, 7, { bore: 12 }).translate(37, 0, 0);
    const socket = kit.extrude((() => { const s = kit.circleShape(6.5, 0, 0, 40); s.holes.push(kit.torxShape(7.8, 48)); return s; })(), 7, { bevel: 0.25 }).rotateY(Math.PI / 2).translate(37, 0, 0);
    const hub = merge([ringX(7.5, 6.3, 36.2, 9, { segments: 40 }), ringX(9, 6.3, 43.4, 0.8, { segments: 40 })]);
    const fins = [0, 1, 2, 3, 4, 5].map((k) => box(37.5, 43.5, 6.4, 8.5, -0.8, 0.8, 0.2).rotateX((k / 6) * TAU));
    drvPart = P({ number: '410', name: 'Antriebszahnrad z36 mit Mitnehmerprofil', material: 'POM', spec: 'z = 36, m = 1, b = 7, Innen-Vielzahnprofil A 7,8 (Gegenstück zu Abtriebswelle 471), Einführfase', mesh: merge([gear, socket, hub, ...fins]), mat: 'plasticWhite', parent: drvG, explode: [-30, 0, 0], step: 447 });
    P({ number: '459', name: 'Lagerzapfen Antriebszahnrad', material: '1.4305', spec: 'Ø12 × 3 Ringbund, in Schale eingespritzt', mesh: ringX(6.3, 4.2, 43, 3.2, { segments: 32 }), pos: [0, AD[0], AD[1]], parent: grp, mat: 'steelBrushed', explode: [-20, 0, 0], step: 446.8 });
  }

  // ---- 430 Oberkolben-Schlitten (Kulissenplatte + Brücke + Kolbenaufnahme)
  {
    const plOut = () => shapeZY([[4.2, 186, 4], [99.8, 186, 4], [99.8, 241, 4], [26, 241, 2], [24, 226, 3], [4.2, 226, 2]]);
    const outline = plOut();
    const pl = (shape, x0, t) => extX(shape, x0, t, { bevel: 0.3 });
    const layer = plOut(); layer.holes.push(new THREE.Path(grooveOuter.map(([z, y]) => new THREE.Vector2(-z, y))));
    const parts = [pl(outline, 60.5, 2.3), pl(layer, 56.6, 4.0)];
    if (grooveInner) parts.push(pl(kit.polyShape(grooveInner.map(([z, y]) => [-z, y])), 56.6, 4.0));
    // Erleichterungsfenster + Rippen auf der +x-Seite
    parts.push(box(62.6, 64.6, 188, 224, 11, 13, 0.4), box(62.6, 64.6, 188, 240, 91, 93, 0.4), box(62.6, 64.6, 236, 239, 27, 91, 0.4));
    // Brücke zum Kolben
    parts.push(box(62.6, 106, 216, 226, 34, 70, 2.5));
    parts.push(box(104.8, 109.2, 214, 228, 46.3, 57.7, 1)); // Gleitschuh rechts
    // Kolbenaufnahme (Topf) + Zapfen (Wasserdurchführung)
    parts.push(latheX([[0, 0], [0, 0]], {}));
    const cup = kit.lathe([[20.6, 200, 0.4], [22.4, 200, 0.6], [22.4, 216.1], [20.6, 216.1]], { segments: 48 }).translate(X_CH, 0, Z_CH);
    const spig = kit.lathe([[1.5, 194], [3.0, 194, 0.3], [3.0, 216.1], [1.5, 216.1]], { segments: 20 }).translate(X_CH, 0, Z_CH);
    // Anschlussnippel Wasser oben (Ø6, 2 Widerhaken) + Kanal-Rippe
    const nip = kit.lathe([[1.5, 226], [3.6, 226, 0.4], [3.6, 228], [3.0, 228.5], [3.5, 231], [2.9, 231.6], [3.5, 234], [3.0, 234.6], [1.5, 234.6]], { segments: 20 }).translate(100, 0, 40);
    const chan = box(84, 102, 226, 228, 37, 43, 0.8);
    parts.push(cup, spig, nip, chan);
    P({ number: '430', name: 'Oberkolben-Schlitten mit Kulissennut', material: 'PA66-GF30', spec: `Platte 96 × 55 × 6,3, geschlossene Kulissennut b = ${(2 * GW).toFixed(1).replace('.', ',')} T 4 (aus Relativbahn des Exzenterzapfens), Brücke, Kolbentopf Ø45, Wasserzapfen Ø6, Hub ${D_MAX} mm`,
      mesh: merge(parts), mat: 'plasticGrey', parent: carrierG, explode: [0, 70, 0], step: 450 });
    norm.oring(asm, { id: 3, cs: 1, at: [X_CH, 198, Z_CH], dir: [0, 1, 0], parent: carrierG, number: '480', name: 'O-Ring Wasserzapfen 3 × 1', step: 450.5 });
  }
  // 402 Oberkolben + 404 Duschsieb + 414 Feder + Rückschlagventil
  {
    const r = 19.75;
    const prof = [[0, 1.6], [16.8, 1.6], [16.8, 0.0, 0.3], [r, 0, 0.5], [r, 5.0], [r - 2.1, 5.3], [r - 2.1, 8.2], [r, 8.5], [r, 21.4, 0.4], [r - 1.2, 22, 0.3], [6.5, 22], [6.5, 12], [3.3, 12], [3.3, 2.8], [0, 2.8]];
    const body = kit.lathe(prof, { segments: 56 });
    // Verteilerkanäle (Stege) unter dem Sieb
    const ribs = [0, 1, 2, 3, 4, 5].map((k) => box(-0.6, 0.6, 1.6, 2.5, 4, 16, 0.2).rotateY((k / 6) * TAU));
    P({ number: '402', name: 'Oberkolben', material: 'POM', spec: 'Ø39,5 × 22, Ringnut für O-Ring, Federtopf Ø13, Wasserkanal Ø3 mit Rückschlagventil, Verteilerstege', mesh: merge([body, ...ribs]), mat: 'plasticWhite', parent: tpG, explode: [0, 34, 0], step: 452 });
    // Duschsieb 3 Lochkreise
    const s = kit.circleShape(19, 0, 0, 64);
    const holes = [];
    for (const [rr, n] of [[5.5, 9], [10.5, 17], [15.5, 26]]) for (let k = 0; k < n; k++) { const a = (k / n) * TAU + rr; holes.push({ at: [Math.cos(a) * rr, Math.sin(a) * rr], d: 1.0, segments: 8 }); }
    kit.perforate(s, holes);
    s.holes.push(kit.circleShape(1.6, 0, 0, 12));
    P({ number: '404', name: 'Duschsieb oben', material: '1.4301', spec: `Ø38 × 1,5, ${holes.length} Löcher Ø1,0 auf 3 Lochkreisen (Teilung ≈ 3,5), Zentralschraube`, mesh: kit.extrude(s, 1.5, { bevel: 0.2, axis: 'y', curveSegments: 8 }).translate(0, 0.05, 0), mat: 'steelBrushed', parent: tpG, explode: [0, -22, 0], step: 453 });
    norm.screw(asm, { iso: 'ISO 14583', size: 'M3x6', at: [0, 0, 0], dir: [0, 1, 0], parent: tpG, step: 453.5 });
    norm.oring(asm, { id: 34.8, cs: 2.5, at: [0, 6.75, 0], dir: [0, 1, 0], parent: tpG, number: '406', name: 'O-Ring Oberkolben 34,8 × 2,5', material: 'FKM', step: 452.5 });
    // Rückschlagventil (Gehäuse, Kugel, Feder) im Kanal
    P({ number: '450', name: 'Rückschlagventil-Sitz Oberkolben', material: 'CuZn39Pb3', spec: 'Ø6,6 × 9, Sitz Ø2 / 60°, Kugelkäfig', mesh: kit.lathe([[1.0, 3], [3.3, 3, 0.2], [3.3, 12], [2.2, 12], [2.2, 6.5], [1.0, 5.6]], { segments: 24 }), mat: 'brass', parent: tpG, explode: [0, 40, 0], step: 451 });
    P({ number: '451', name: 'Ventilkugel Ø3', material: '1.4401', spec: 'Kugel Ø3 G10', mesh: new THREE.SphereGeometry(1.5, 16, 10).translate(0, 7.4, 0), mat: 'steelPolished', parent: tpG, explode: [0, 44, 0], step: 451.2 });
    norm.spring(asm, { dOuter: 4, dWire: 0.3, length: 4, turns: 4, at: [0, 8.2, 0], dir: [0, 1, 0], parent: tpG, number: '452', name: 'Ventilfeder Rückschlagventil Ø4 × 0,3', step: 451.4 });
  }
  const springTP = norm.spring(asm, { dOuter: 12, dWire: 1.2, length: 24, turns: 5, at: [X_CH, 196, Z_CH], dir: [0, 1, 0], parent: carrierG, number: '414', name: 'Druckfeder Oberkolben 12 × 1,2 × 24', step: 451.6 });

  // ---- 412/413 Führungsbahnen
  P({ number: '412', name: 'Führungsbahn links (Schlitten, 4 Leisten)', material: 'PA66', spec: '60 × 6 × 4 je Leiste, Gleitfläche poliert, eingeklipst',
    mesh: merge([box(62.7, 64.4, 134, 224, 3, 9.5, 0.4), box(62.7, 64.4, 134, 246, 94.5, 101, 0.4), box(55.6, 56.4, 134, 224, 3, 6.8, 0.2), box(55.6, 56.4, 134, 246, 97.2, 101, 0.2)]), mat: 'plasticNatural', parent: grp, explode: [0, 0, 0], step: 438 });
  P({ number: '413', name: 'Führungsbahn rechts (Brücke)', material: 'PA66', spec: '60 × 6 × 4, U-Profil für Gleitschuh', mesh: merge([box(106, 109.5, 160, 246, 43.6, 46, 0.4), box(106, 109.5, 160, 246, 58, 60.4, 0.4), box(109.3, 109.5, 160, 246, 46, 58, 0.05)]), mat: 'plasticNatural', parent: grp, explode: [0, 0, 0], step: 438.5 });

  // ---- 427/401 Brühkammer auf Schwenkschlitten
  {
    const prof = [[20.8, Y_CH0, 0.4], [23, Y_CH0, 1], [23, Y_CH0 + 14], [22.3, Y_CH0 + 15], [22.3, Y_CH0 + 17], [23, Y_CH0 + 18], [23, Y_CH1 - 2, 0.8], [21.6, Y_CH1, 0.6], [20.8, Y_CH1]];
    const shell = kit.lathe(prof, { segments: 64 });
    const ribs = [45, 135, 225, 315].map((a) => box(-0.9, 0.9, Y_CH0 + 20, Y_CH1 - 6, 22.6, 24.2, 0.4).rotateY(a * DEG));
    const noses = [0, 180].map((a) => box(-5, 5, Y_CH0 + 3, Y_CH0 + 8, 22.6, 25.2, 0.6).rotateY(a * DEG));
    const g = merge([shell, ...ribs, ...noses]).translate(X_CH, -PV[0], 0);
    P({ number: '401', name: 'Brühkammer (Mantel)', material: 'PA66-GF30', spec: 'Außen-Ø46, Länge 58, Einsatzbohrung Ø41,6, Rastnasen 10 × 5, Längsrippen, Ringnut', mesh: g, mat: 'plasticDark', parent: cradleG, pos: [0, 0, 0], explode: [0, 55, 0], step: 430 });
    const liner = kit.lathe([[20, Y_CH0 + 0.5, 1], [20.8, Y_CH0 + 0.5], [20.8, Y_CH1], [21.4, Y_CH1 + 0.01], [21.4, Y_CH1 + 0.6], [20, Y_CH1 + 0.6, -0.4]], { segments: 64 }).translate(X_CH, -PV[0], 0);
    P({ number: '427', name: 'Brühkammer-Einsatz', material: '1.4301', spec: 'Ø40,0 H8 × 58, Wand 0,8, Bördelrand oben, Innenradius R1', mesh: liner, mat: 'steelBrushed', parent: cradleG, explode: [0, 70, 0], step: 431 });
  }
  // 428 Schwenkschlitten
  {
    const q = [ROD.q0[0] - PV[0], ROD.q0[1] - PV[1]];
    const cheekL = shapeZY([[-29, -8, 4], [-6, -10, 6], [C_LOC[1] + 8, C_LOC[0] - 6, 5], [C_LOC[1] + 8, C_LOC[0] + 7, 5], [q[1] + 6, q[0] + 7, 4], [-10, 12, 6], [-29, 4, 3]], [circZY(0, 0, 3.1, 24), circZY(q[1], q[0], 1.6, 16), circZY(C_LOC[1], C_LOC[0], 2.1, 16)]);
    const cheekR = shapeZY([[-29, -8, 4], [29, -8, 4], [29, 4, 3], [12, 10, 6], [-12, 10, 6], [-29, 4, 3]], [circZY(0, 0, 3.1, 24)]);
    const beamB = box(51.2, 108, -5, 3, -28, -22, 1.2);
    const beamFL = box(51.2, 81, -5, 3, 22, 28, 1.2), beamFR = box(93, 108, -5, 3, 22, 28, 1.2);
    const lugs = [-1, 1].map((s) => merge([box(76, 96, -4, 20, s > 0 ? 23.2 : -27.2, s > 0 ? 27.2 : -23.2, 1), box(78, 94, 15, 18.5, s > 0 ? 21.8 : -24.6, s > 0 ? 24.6 : -21.8, 0.6)]));
    const bossL = ringX(5, 3.1, 50.2, 5, { segments: 24 }), bossR = ringX(5, 3.1, 103, 5.5, { segments: 24 });
    const hubBoss = ringX(4, 2.1, 50.2, 5, { segments: 20 }).translate(0, C_LOC[0], C_LOC[1]);
    const hubBoss2 = ringX(4, 2.1, 80.4, 3.6, { segments: 20 }).translate(0, C_LOC[0], C_LOC[1]);
    const crema = box(94.5, 105.5, -21, -18.4, 14, 30, 0.8); // Konsole Crema-Ventil
    const sprLug = box(84, 90, -20, -18, 27, 33, 0.6); // Federauflage Hubhebel
    P({ number: '428', name: 'Schwenkschlitten', material: 'PA66-GF30', spec: 'Rahmen mit 2 Wangen, Lagerbohrungen Ø6,2, Kammeraufnahme mit Rastlaschen, Konsole Crema-Ventil, Schwenkbereich −18°…+20°',
      mesh: merge([extX(cheekL, 51.2, 3, { bevel: 0.4 }), extX(cheekR, 104, 4, { bevel: 0.4 }), beamB, beamFL, beamFR, ...lugs, bossL, bossR, hubBoss, hubBoss2, crema, sprLug]), mat: 'plasticGrey', parent: cradleG, explode: [0, -30, 0], step: 428 });
    // Lagerzapfen (fest in den Schalen) – Teil des Gruppenrahmens
    P({ number: '429', name: 'Lagerzapfen Schwenkschlitten (2×)', material: '1.4305', spec: 'Ø6 h7 × 11 / × 8, Bund Ø9', mesh: merge([cylX(3, 44.2, 10, { segments: 20, chamfer: 0.4 }), cylX(4.5, 44.2, 1.2, { segments: 20 }), cylX(3, 101.8, 10, { segments: 20, chamfer: 0.4 }), cylX(4.5, 110.6, 1.2, { segments: 20 })]).translate(0, PV[0], PV[1]), mat: 'steelPolished', parent: grp, explode: [0, 0, 0], step: 427 });
    // Querwelle + Ritzel + Hubhebel
    P({ number: '434', name: 'Querwelle Hubhebel Ø4', material: '1.4305', spec: 'Ø4 × 44, Abflachung für Ritzel', mesh: cylX(2, 46.8, 43.4, { segments: 16, chamfer: 0.3 }), parent: hubG, mat: 'steelPolished', explode: [-10, 0, 0], step: 433 });
    P({ number: '435', name: 'Ritzel z20 m0,5 (Wälzritzel)', material: 'POM', spec: `z = 20, m = 0,5, b = 3,8, wälzt am Zahnsegment 436 (i = ${RATIO_SEG.toFixed(1).replace('.', ',')})`, mesh: merge([gearX(20, 0.5, 3.8, { bore: 4, boreFlat: 1.5 }).translate(47, 0, 0)]), mat: 'plasticWhite', parent: hubG, explode: [-14, 0, 0], step: 434 });
    // Hubhebel: Gabel zum Fußbolzen + Federarm
    const len = 34;
    const fork = merge([box(83, 84.6, -1.6, 1.6, -len, 0, 0.5), box(89.4, 91, -1.6, 1.6, -len, 0, 0.5), ringX(3.8, 2, 83, 8, { segments: 20 }), box(83, 91, -1.6, 1.6, 0, 9, 0.5), box(83, 91, -2.5, 2.5, 8, 11, 0.8)]);
    const forkSlotHint = box(83.2, 84.4, -0.5, 0.5, -len + 2, -14, 0.2); void forkSlotHint;
    P({ number: '433', name: 'Hubhebel (Gabel)', material: 'PA66-GF30', spec: 'Gabel 34 mm mit Kulissenschlitz 4,2, Federarm 9 mm', mesh: fork, mat: 'plasticDark', parent: hubG, rot: [0, 0, 0], explode: [0, -20, 0], step: 435, meta: {} });
    // 436 Zahnsegment fest (an linker Schale)
    const segSh = kit.gear(76, 0.5, 3.6, { bore: 8 });
    const segArc = new THREE.Shape(); void segArc;
    const segMask = kit.polyShape([[0, 0], ...Array.from({ length: 13 }, (_, i) => { const a = (92 + (i / 12) * 46) * DEG; return [Math.cos(a) * 30, Math.sin(a) * 30]; })]);
    void segMask;
    // Segment: Zahnrad z76 auf Sektor (88°…140° in (y,z)-Winkel) beschnitten über Clip-Funktion
    const seg = (() => {
      const g = kit.mergeParts([segSh.clone().rotateY(Math.PI / 2)]); // Achse X, Zahn 0 → −z
      const pos = g.attributes.position, keep = [];
      const idx = g.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        let ok = true;
        for (let k = 0; k < 3; k++) { const v = idx[i + k]; const y = pos.getY(v), z = pos.getZ(v); const a = Math.atan2(z, y) / DEG; const r = Math.hypot(y, z); if (r > 6 && (a < 86 || a > 142)) ok = false; }
        if (ok) keep.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      const out = g.clone(); out.setIndex(keep); return out;
    })();
    const segBody = extX(shapeZY([[0, 0], ...Array.from({ length: 12 }, (_, i) => { const a = (88 + (i / 11) * 52) * DEG; return [Math.sin(a) * 17.4, Math.cos(a) * 17.4]; })], [circZY(0, 0, 4.2, 20)]), 47, 3.6, { bevel: 0.3 });
    P({ number: '436', name: 'Zahnsegment z76 m0,5 (fest)', material: 'PA66-GF30', spec: 'Sektor 52°, r = 19, an linker Schale verschraubt, steuert Auswurfhub', mesh: merge([seg.translate(47, 0, 0), segBody, ringX(5, 3.1, 47, 3.6, { segments: 24 })]), pos: [0, PV[0], PV[1]], parent: grp, mat: 'plasticDark', explode: [-18, 0, 0], step: 432, cap: false });
    norm.screw(asm, { iso: 'ISO 14580', size: 'M2.5x6', at: [50.6, PV[0] - 9, PV[1] + 9], dir: [-1, 0, 0], parent: grp, step: 432.5 });
  }
  // 403 Unterkolben + 405 Siebplatte + 407 O-Ring + 432 Auswurfstößel (hohl, Kaffeeweg)
  {
    const r = 19.75;
    const prof = [[0, 0], [4, 0], [4, 2], [16, 2, 1], [r, 6, 0.6], [r, 13.5], [r - 2.1, 13.8], [r - 2.1, 16.7], [r, 17], [r, 27.4, 0.3], [r - 0.6, 28], [17.6, 28], [17.6, 26.6], [0, 26.6]];
    const body = kit.lathe(prof, { segments: 56 });
    const ribs = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => box(-0.5, 0.5, 25.2, 26.6, 3, 16.5, 0.2).rotateY((k / 8) * TAU + 0.2));
    P({ number: '403', name: 'Unterkolben', material: 'POM', spec: 'Ø39,5 × 28, Ringnut O-Ring, Sammelkanal mit 8 Stegen, Stößelaufnahme', mesh: merge([body, ...ribs]), mat: 'plasticWhite', parent: lpG, explode: [0, -40, 0], step: 441 });
    const s = kit.circleShape(18.8, 0, 0, 64), holes = [];
    for (const [rr, n] of [[0, 1], [4.5, 6], [9, 12], [13.5, 18]]) for (let k = 0; k < n; k++) { const a = (k / Math.max(1, n)) * TAU; holes.push({ at: [Math.cos(a) * rr, Math.sin(a) * rr], d: 0.8, segments: 8 }); }
    kit.perforate(s, holes);
    P({ number: '405', name: 'Siebplatte unten (Auslassfilter)', material: '1.4301', spec: `Ø37,6 × 1,2, ${holes.length} Löcher Ø0,8, eingepresst`, mesh: kit.extrude(s, 1.2, { bevel: 0.15, axis: 'y', curveSegments: 8 }).translate(0, 26.6, 0), mat: 'steelBrushed', parent: lpG, explode: [0, 22, 0], step: 442 });
    norm.oring(asm, { id: 34.8, cs: 2.5, at: [0, 15.25, 0], dir: [0, 1, 0], parent: lpG, number: '407', name: 'O-Ring Unterkolben 34,8 × 2,5', material: 'FKM', step: 441.5 });
    // Stößel (Rohr Ø8/4) mit Fußstück, Querbolzen
    const yF = Y_FOOT0 - Y_LP; // relativ Unterkolben
    const tube = kit.lathe([[2, yF + 2], [4, yF + 2, 0.4], [4, 2.5], [3.2, 2.5], [3.2, 4], [2, 4]], { segments: 24 });
    const foot = merge([box(-4.5, 4.5, yF - 3.5, yF + 3.5, -5, 5, 1.2), cylX(1.5, -8, 16, { segments: 12 }).translate(0, yF, 0)]);
    const nip = toX(kit.lathe([[1.0, 0], [2.0, 0, 0.2], [2.4, 2], [2.0, 2.6], [2.4, 4.5], [2.0, 5.1], [1.0, 5.1]], { segments: 16 })).translate(4.5, yF - 1, 0);
    P({ number: '432', name: 'Auswurfstößel (hohl, Kaffeeweg)', material: '1.4305', spec: 'Rohr Ø8 × 2, Fußstück mit Querbolzen Ø3 und Schlauchtülle Ø4', mesh: [{ geo: tube, mat: 'steelPolished' }, { geo: merge([foot, nip]), mat: 'plasticGrey' }], parent: lpG, explode: [0, -60, 0], step: 440 });
  }
  const springLP = norm.spring(asm, { dOuter: 5, dWire: 0.6, length: 18, turns: 6, at: cl(87, PV[0] - 18, PV[1] + 30), dir: [0, 1, 0], parent: cradleG, number: '441', name: 'Rückstellfeder Hubhebel Ø5 × 0,6', step: 435.5 });

  // ---- 437/438/439/440 Steuerstößel mit Rolle
  {
    const L0 = ROD.s0 - RHO0 + 6; // Länge Rolle → Schlitz
    // Stößel als flacher Stab in Richtung w (lokal: entlang +t)
    const bar = extX(shapeZY([[-2.6, -2, 1], [2.6, -2, 1], [2.6, L0 - 5, 1], [4.2, L0 - 2, 2], [4.2, L0 + 5, 2.5], [-4.2, L0 + 5, 2.5], [-4.2, L0 - 2, 2], [-2.6, L0 - 5, 1]], [kit.slot(7, 3.4, 0, L0 + 1.2, 0)]), 48.2, 2.6, { bevel: 0.3 });
    // Achtung: shapeZY → shape (−z, y); Schlitz quer zur Stabachse
    const collar = box(47.8, 51.2, 20, 23, -3.4, 3.4, 0.6);
    const fork = merge([box(47.4, 48.2, -5.5, 3, -2.6, 2.6, 0.3), box(56, 56.8, -5.5, 3, -2.6, 2.6, 0.3)]); void fork;
    const rodPart = P({ number: '437', name: 'Steuerstößel (Kurventaster)', material: 'PA66-GF30', spec: `Flachstab 5,2 × 2,6 × ${Math.round(L0 + 7)}, Querschlitz 7 × 3,4 für Zapfen Q, Federbund`, mesh: merge([bar, collar]), mat: 'plasticDark', parent: rodG, explode: [-15, 0, 0], step: 436 });
    P({ number: '438', name: 'Laufrolle Ø8 mit Achse', material: 'POM', spec: 'Ø8 × 6, Achse Ø2 1.4305', mesh: [{ geo: ringX(RR, 1, 49, 6, { segments: 28, fillet: 0.5 }), mat: 'plasticWhite' }, { geo: cylX(1, 47.6, 9, { segments: 10 }), mat: 'steelPolished' }], parent: rodG, explode: [-15, 10, 0], step: 436.5 });
    void rodPart;
    // Führungsbock (fest an linker Schale)
    const gb = (() => {
      const mid = 28;
      const t = [ROD.w[0], ROD.w[1]];
      const ctr = [AX[0] + (RHO0 + mid) * t[0], AX[1] + (RHO0 + mid) * t[1]];
      const ang = Math.atan2(t[1], t[0]);
      const blk = merge([box(47, 51.6, -6, 6, -4.6, -2.8, 0.4), box(47, 51.6, -6, 6, 2.8, 4.6, 0.4), box(47, 48, -6, 6, -4.6, 4.6, 0.3)]);
      blk.rotateX(ang - 0).translate(0, ctr[0], ctr[1]);
      return { geo: blk, ctr };
    })();
    P({ number: '439', name: 'Führungsbock Steuerstößel', material: 'PA66-GF30', spec: 'Gleitführung 12 × 9,2, angespritzt an linker Schale (Einlegeteil)', mesh: gb.geo, parent: grp, mat: 'plasticDark', explode: [-8, 0, 0], step: 437 });
  }
  // Steuerstößel-Lage: lokal t = Stabachse (y-Achse der Stabgeometrie) → Richtung w
  rodG.rotation.x = Math.atan2(ROD.w[1], ROD.w[0]);
  const springRod = norm.spring(asm, { dOuter: 7, dWire: 0.7, length: 12, turns: 5, at: [49.7, 0, 0], dir: [0, 1, 0], parent: rodG, number: '440', name: 'Rückstellfeder Steuerstößel Ø7 × 0,7', step: 437.5 });
  springRod.node.position.set(49.7, 6, 0); springRod.basePos = springRod.node.position.clone();

  // ---- 417 Crema-Ventil (am Schlitten) + 442/443/444
  const CV = cl(100, 79, 74); // Ventilachse z, Mitte (Schlittenrahmen)
  {
    const g = toZ(kit.lathe([[2.4, -9], [5.6, -9, 0.6], [5.6, 6], [6.4, 6, 0.4], [6.4, 9], [2.0, 9]], { segments: 32 })).translate(CV[0], CV[1], CV[2]);
    const inlet = toX(kit.lathe([[1.0, 0], [2.0, 0, 0.2], [2.4, 2], [2.0, 2.6], [2.4, 4.5], [2.0, 5.1], [1.0, 5.1]], { segments: 16 })).rotateY(Math.PI).translate(CV[0] - 5.6, CV[1], CV[2] - 5);
    P({ number: '417', name: 'Crema-Ventil Gehäuse', material: 'PA66-GF30', spec: 'Ø12,8 × 18, Kegelsitz 45°, Öffnungsdruck ≈ 1,2 bar, Zulauf-Tülle Ø4', mesh: merge([g, inlet]), mat: 'plasticGrey', parent: cradleG, explode: [0, -10, 18], step: 460 });
    P({ number: '442', name: 'Crema-Ventilkegel', material: 'CuZn39Pb3', spec: 'Kegel Ø6, 45°, Führungsschaft Ø2', mesh: toZ(kit.lathe([[0, 0], [3, 0, 0.2], [0.9, 2.2], [0.9, 7], [0, 7]], { segments: 24 })).translate(CV[0], CV[1], CV[2] - 4), mat: 'brass', parent: cradleG, explode: [0, -10, 26], step: 461 });
    norm.spring(asm, { dOuter: 5, dWire: 0.5, length: 8, turns: 5, at: [CV[0], CV[1], CV[2] - 1.6], dir: [0, 0, 1], parent: cradleG, number: '443', name: 'Crema-Ventilfeder Ø5 × 0,5', step: 461.5 });
    P({ number: '444', name: 'Crema-Ventil Deckel mit Auslass', material: 'PA66-GF30', spec: 'Einschraubdeckel M14×1, Auslassstutzen Ø6', mesh: merge([toZ(kit.lathe([[0, 0], [7, 0, 0.4], [7, 3, 0.5], [3, 3], [3, 9, 0.3], [0, 9]], { segments: 32 })).translate(CV[0], CV[1], CV[2] + 9)]), mat: 'plasticGrey', parent: cradleG, explode: [0, -10, 34], step: 462 });
    norm.oring(asm, { id: 9, cs: 1.5, at: [CV[0], CV[1], CV[2] + 8.6], dir: [0, 0, 1], parent: cradleG, number: '481', name: 'O-Ring Crema-Deckel 9 × 1,5', step: 462.2 });
  }
  // ---- 418 Auslassrohr + 448 Anschlussnippel (fest in Frontwand der Gruppe) + 408 O-Ring
  const NIP = [100, 76, 104];
  {
    const tube = kit.lathe([[2, -1], [3, -1, 0.3], [3, 19], [2, 19]], { segments: 24 });
    P({ number: '418', name: 'Auslassrohr Brühgruppe', material: '1.4301', spec: 'Ø6 × 1 × 20, Enden entgratet, Wulst für Schlauch', mesh: merge([toZ(tube), toZ(kit.torus(3, 0.5, { radial: 8, tubular: 24 })).translate(0, 0, 1.5)]).translate(NIP[0], NIP[1], NIP[2] - 8), mat: 'steelBrushed', parent: grp, explode: [0, 0, 30], step: 464 });
    P({ number: '448', name: 'Anschlussnippel Kaffee', material: 'PPS-GF40', spec: 'Flansch Ø26 × 3, Tülle Ø6 mit 2 Widerhaken, Schnapphaken', mesh: toZ(kit.lathe([[3.05, -6], [13, -6, 0.5], [13, -3, 0.6], [5, -2.4], [5, 4], [4.3, 4.5], [4.9, 7], [4.2, 7.6], [4.8, 10], [3.05, 10]], { segments: 40 })).translate(NIP[0], NIP[1], NIP[2] + 1), mat: 'plasticBeige', parent: grp, explode: [0, 0, 40], step: 465 });
    norm.oring(asm, { id: 22, cs: 2, at: [NIP[0], NIP[1], NIP[2] - 6.3], dir: [0, 0, 1], parent: grp, number: '408', name: 'O-Ring Auslassflansch 22 × 2', step: 465.5 });
  }
  registry.port('brew.coffee.out', [NIP[0], NIP[1], NIP[2] + 12], { dir: [0, 0, 1], d: 6, kind: 'coffee' });

  // ---- 416 Abstreif-Schieber + 454 Führungsstangen + 415 Rückstellfedern
  //      Ruhe vorn an der Frontwand; bei voll gekipptem Schlitten (φ = 20°) schiebt ihn der Mitnehmer am Schlitten
  //      um 25 mm nach hinten → Puck rutscht über die hintere Siebkante.
  const bladeG = registry.group(asm, { name: 'Abstreif-Schieber', parent: grp });
  let springsBlade = [];
  {
    const zf = Z_BLADE;
    const blade = merge([box(67, 105, 156.5, 171, zf, zf + 2.6, 0.8), box(67, 105, 156.5, 158, zf - 0.5, zf + 0.6, 0.3), box(67, 105, 169, 173, zf + 1, zf + 2.6, 0.6)]);
    const ribs = [74, 86, 98].map((x) => box(x - 0.8, x + 0.8, 158, 171, zf + 2.4, zf + 2.9, 0.2));
    const shoes = [64.5, 107.4].map((x) => box(x - 2.5, x + 2.5, 170.6, 172.4, zf - 3, zf + 2.6, 0.5));
    const sh2 = [64.5, 107.4].map((x) => toZ(kit.ring(2.8, 1.65, 6, { segments: 16, fillet: -0.2 })).translate(x, 168, zf - 3.2));
    P({ number: '416', name: 'Abstreifer (Puck-Schieber / Trester-Abweiser)', material: 'POM', spec: '38 × 14,5 × 2,6, Abstreifkante 0,5, 2 Gleitaugen Ø5,6 auf Führungsstangen, Hub 25 mm', mesh: merge([blade, ...ribs, ...sh2, ...shoes.map((g) => g)]), mat: 'plasticWhite', parent: bladeG, explode: [0, 25, 25], step: 470 });
    P({ number: '454', name: 'Führungsstangen Abstreifer (2×)', material: '1.4305', spec: 'Ø3,2 × 29, in Front-/Trägerwand gesteckt, Anschlagbund', mesh: merge([64.5, 107.4].map((x) => merge([toZ(kit.cylinder(1.6, 29.3, { segments: 12, chamfer: 0.3 })).translate(x, 168, 72), toZ(kit.cylinder(2.6, 1, { segments: 12 })).translate(x, 168, 72)]))), mat: 'steelPolished', parent: grp, explode: [0, 25, 40], step: 469 });
    springsBlade = [64.5, 107.4].map((x) => norm.spring(asm, { dOuter: 5.4, dWire: 0.6, length: 18, turns: 6, at: [x, 168, 73], dir: [0, 0, 1], parent: grp, number: '415', name: 'Abstreifer-Rückstellfeder Ø5,4 × 0,6', step: 471.5 }));
  }

  // ---- 453 Pulvertrichter + 457 Trester-Leitblech
  {
    const g = kit.rectLathe(30, 20, 4, [[2.0, 170, 0.4], [4, 170, 0.4], [7.6, 247, 0.4], [5.6, 247, 0.4]], { cornerSegments: 4 }).translate(83, 0, 16);
    const coll = kit.rectLathe(39, 29, 7.5, [[6.5, 246.5, 0.3], [9.5, 246.5, 0.3], [9.5, 249.5, 0.6], [6.5, 249.5, 0.3]], { cornerSegments: 4, closed: true }).translate(83, 0, 16);
    P({ number: '453', name: 'Pulvertrichter', material: 'PA66', spec: 'Einlauf 40 × 30, Auslauf 30 × 20, Wand 2, antistatisch', mesh: merge([g, coll]), mat: 'plasticBlack', parent: grp, explode: [0, 60, -10], step: 472 });
    P({ number: '457', name: 'Trester-Leitblech', material: '1.4301', spec: 't = 0,8, 40° geneigt, leitet Puck in den Bodenschacht', mesh: kit.bentSheet([[0, 0], [0, 6, 2], [14, 20]], 0.8, 40).rotateY(-Math.PI / 2).translate(67, 64.6, 4), mat: 'steelBrushed', parent: grp, explode: [0, -20, -10], step: 425 });
  }

  // ---- 456 Pulverrutsche mit Einlauftrichter (nimmt Mehl aus grinder.chute bei x 38 / z 32 auf, führt über
  //      die hintere obere Ecke der linken Schale in den Pulvertrichter 453)
  {
    const p0 = [18, 241.4], p1 = [69, 235.5];
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    const slab = (y0, y1, z0, z1) => box(0, L, y0, y1, z0, z1, 0.4).rotateZ(ang).translate(p0[0], p0[1], 0);
    const floor = slab(-1.5, 0, 4, 22), wb = slab(0, 7, 4, 5.5), wf = slab(0, 7, 20.5, 22);
    const ribs = [30, 50].map((xr) => box(xr - 0.6, xr + 0.6, -4, -1.4, 6, 20, 0.3).translate(0, p0[1] + (xr - p0[0]) * Math.tan(ang), 0));
    const hb = box(18, 20, 239, 249.5, 4, 50, 0.6), hl = box(18, 44, 239.5, 249.5, 4, 5.5, 0.4);
    const sl = Math.atan2(249.5 - 241, 50 - 22);
    const hf = box(18, 44, -0.75, 0.75, 0, Math.hypot(28, 8.5), 0.4).rotateX(-sl).translate(0, 241, 21.5);
    const hr = box(42.5, 44, 241, 249.5, 21, 50, 0.4);
    P({ number: '456', name: 'Pulverrutsche mit Einlauftrichter', material: 'PA66', spec: 'Rinne 15 × 7, Neigung 7°, Einlauf 24 × 46 unter Mühlenauslass (grinder.chute), antistatisch, in linke Schale eingeclipst',
      mesh: merge([floor, wb, wf, ...ribs, hb, hl, hf, hr]), mat: 'plasticBlack', parent: grp, explode: [-20, 45, 0], step: 473 });
  }

  // ---- 419/426 Gehäuseschalen (zweischalig, Teilung x = 80)
  const ZF = 104, YB = 64, YT = 250, RS = 6, T = 2.5;
  function frameSlices(x0, x1, cuts) {
    const out = [];
    const mk = (xa, xb, o) => {
      const L = xb - xa; if (L < 0.05) return;
      const tb = (z0, z1) => box(xa, xb, YT - T, YT, z0, z1, 0.3);
      // oben
      const yBT = o.backTop ?? YT - RS;
      if (o.top) { if (o.top[0] - RS > 0.2) out.push(tb(RS, o.top[0])); if (ZF - RS - o.top[1] > 0.2) out.push(tb(Math.max(RS, o.top[1]), ZF - RS)); } else out.push(tb(RS, ZF - RS));
      // hinten
      if (o.back) { out.push(box(xa, xb, YB + RS, o.back[0], 0, T, 0.3), box(xa, xb, o.back[1], yBT, 0, T, 0.3)); } else out.push(box(xa, xb, YB + RS, yBT, 0, T, 0.3));
      // vorn
      if (o.front) { out.push(box(xa, xb, YB + RS, o.front[0], ZF - T, ZF, 0.3), box(xa, xb, o.front[1], YT - RS, ZF - T, ZF, 0.3)); } else out.push(box(xa, xb, YB + RS, YT - RS, ZF - T, ZF, 0.3));
      // Boden: hintere Leiste + vordere Platte (Mitte offen: Fußstück/Schacht)
      out.push(box(xa, xb, YB, YB + T, RS, 4.2, 0.3), box(xa, xb, YB, YB + T, 84, ZF - RS, 0.3));
      // Ecken R6 (Viertelringe entlang X)
      const q = (cy, cz, ph) => toX(kit.lathe([[RS - T, 0], [RS, 0], [RS, L], [RS - T, L]], { segments: 6, phiStart: ph, phiLength: 90, closed: true })).translate(xa, cy, cz);
      if (o.backTop == null) out.push(q(YT - RS, RS, 180));
      out.push(q(YT - RS, ZF - RS, 270), q(YB + RS, ZF - RS, 0), q(YB + RS, RS, 90));
    };
    const xs = [...new Set([x0, x1, ...cuts.flatMap((c) => [clamp(c.x[0], x0, x1), clamp(c.x[1], x0, x1)])])].sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) {
      const xa = xs[i], xb = xs[i + 1], xm = (xa + xb) / 2, o = {};
      for (const c of cuts) if (xm > c.x[0] && xm < c.x[1]) Object.assign(o, c.o);
      mk(xa, xb, o);
    }
    return out;
  }
  // Seitenwand-Konturen
  const sideOutline = (holes) => kit.perforate(rectZY(0, ZF, YB, YT, RS), holes);
  {
    // linke Schale
    const holesL = [circZY(AX[1], AX[0], 11.2, 40), circZY(AD[1], AD[0], 4.3, 24), circZY(PV[1], PV[0], 3.05, 20)];
    const sideL = extX(kit.perforate(shapeZY([[0, YB, RS], [ZF, YB, RS], [ZF, YT, RS], [24, YT, 1], [24, 235.5, 2], [0, 235.5, 1.5]]), holesL), 44, 3, { bevel: 0.8 });
    const fr = frameSlices(47, 80, [{ x: [47, 64], o: { top: [RS, 24], backTop: 235.5 } }, { x: [64, 80], o: { top: [2, 30.5] } }]);
    const bosses = [ringX(13.5, 11.2, 47, 0.8, { segments: 48 }).translate(0, AX[0], AX[1]), ringX(5, 3.05, 47, 1.5, { segments: 24 }).translate(0, PV[0], PV[1]), ringX(9, 6.3, 41.5, 2.5, { segments: 32 }).translate(0, AD[0], AD[1])];
    const ribs = [box(47, 49, 70, 245, 50, 52, 0.4), box(47, 49, 136, 138, 4, 100, 0.4)].map((g, i) => (i === 0 ? null : g)).filter(Boolean);
    const domes = [[97, 243], [98.2, 69], [50, 245]].map(([z, y]) => ringX(3.4, 1.25, 66, 14, { segments: 20 }).translate(0, y, z));
    const snaps = [120, 200].map((y) => box(78, 81.6, y - 3, y + 3, 1.2, 2.4, 0.3));
    // Relief: Achsmarke (Kerbe) an der Kurbelachse außen + Pfeil
    const mark = extX(shapeZY([[AX[1] - 1, AX[0] + 15], [AX[1] + 1, AX[0] + 15], [AX[1] + 1, AX[0] + 21], [AX[1] + 3, AX[0] + 21], [AX[1], AX[0] + 25], [AX[1] - 3, AX[0] + 21], [AX[1] - 1, AX[0] + 21]]), 43.4, 0.6, { bevel: 0.15 });
    P({ number: '419', name: 'Gehäuseschale links', material: 'PA66-GF30', spec: 'Wand 2,5–3, Lageraugen Kurbelwelle/Schwenkachse/Antriebsrad, Schraubdome ST2,9, Rastnasen, Öffnung Pulvereinlauf, Bodenschacht',
      mesh: merge([sideL, ...fr, ...bosses, ...ribs, ...domes, ...snaps, mark]), mat: 'plasticDark', parent: grp, explode: [-55, 0, 0], step: 420 });
    // Gleitlager 425 (Kurbelwelle) 2×
    P({ number: '425', name: 'Gleitlagerbuchse Kurbelwelle (2×)', material: 'CuSn8', spec: 'Bundbuchse Ø8 × 11 × 6, Bund Ø14', mesh: merge([ringX(5.5, 4.05, 44, 3, { segments: 20 }), ringX(7, 4.05, 43.2, 0.8, { segments: 20 }), ringX(6.5, 4.05, 47, 0.8, { segments: 20 })]).translate(0, AX[0], AX[1]), mat: 'brass', parent: grp, explode: [-20, 0, 0], step: 421 });
    // rechte Schale
    const holesR = [circZY(PV[1], PV[0], 3.05, 20), circZY(97, 243, 3.6, 16), circZY(98.2, 69, 3.6, 16), circZY(50, 245, 3.6, 16)];
    const sideR = extX(sideOutline(holesR), 109.5, 2.5, { bevel: 0.8 });
    const frR = frameSlices(80, 109.5, [{ x: [80, 102], o: { top: [2, 30.5] } }, { x: [97, 103], o: { front: [NIP[1] - 4, NIP[1] + 4] } }, { x: [102.5, 109.5], o: { back: [195, 205] } }]);
    const domesR = [[97, 243], [98.2, 69], [50, 245]].map(([z, y]) => ringX(3.6, 1.6, 80, 29.5, { segments: 20 }).translate(0, y, z));
    // Griffmulde (Tasche, nach innen gewölbt) + Rippen + Pfeil-Relief beim Hebel
    const grip = kit.rectLathe(26, 24, 5, [[0, 0], [5, 0, 1.5], [5, 8, 1.5], [3, 8], [3, 1.5], [0, 1.5]], { cornerSegments: 5 }).rotateZ(Math.PI / 2).translate(112, 228, 88);
    const gripRibs = [-6, 0, 6].map((d) => box(104.6, 106, 216, 240, 88 + d - 0.5, 88 + d + 0.5, 0.2));
    const arrowR = extX(shapeZY([[60, 108], [60, 124], [56, 124], [64, 132], [72, 124], [68, 124], [68, 108]]), 111.6, 0.6, { bevel: 0.15 });
    const lockSym = merge([extX(rectZY(30, 40, 108, 116, 1), 111.6, 0.6, { bevel: 0.1 }), extX(shapeZY([[32, 116], [32, 120, 3], [38, 120, 3], [38, 116], [36.5, 116], [36.5, 118.5], [33.5, 118.5], [33.5, 116]]), 111.6, 0.6, { bevel: 0.1 })]);
    const pivotBoss = ringX(4.5, 2.1, 111.9, 0.6, { segments: 20 }).translate(0, 84, 90);
    P({ number: '426', name: 'Gehäuseschale rechts', material: 'PA66-GF30', spec: 'Wand 2,5, Griffmulde 26 × 24 × 8 mit Rippen, Schraubdome mit Senkung, Durchbruch Zulauf/Auslass, Reliefsymbole Verriegelung',
      mesh: merge([sideR, ...frR, ...domesR, grip, ...gripRibs, arrowR, lockSym, pivotBoss]), mat: 'plasticDark', parent: grp, explode: [55, 0, 0], step: 490 });
    for (const [z, y] of [[97, 243], [98.2, 69], [50, 245]]) norm.tappingScrew(asm, { size: 'ST2.9x16', at: [109.5 - 19.5, y, z], dir: [-1, 0, 0], parent: grp, step: 491, explode: [80, 0, 0] });
  }
  // ---- 420 Verriegelungshebel (rechts außen) + Achse
  {
    const sh = shapeZY([[-80, -9, 4], [8, -9, 6], [8, 9, 6], [-80, 9, 4]], [kit.slot(16, 4, 60, 0, 0), circZY(0, 0, 2.1, 16)]);
    const lever = extX(sh, 0, 3.4, { bevel: 0.8 });
    const grip = [-74, -70, -66].map((z) => box(2.9, 3.6, -7, 7, z - 0.6, z + 0.6, 0.3));
    const hook = box(0.2, 3.4, -16, -8.5, -78, -72, 0.6);
    P({ number: '420', name: 'Verriegelungshebel', material: 'PA66-GF30', spec: '88 × 18 × 3,4, Griffmulde mit Rillen, Rasthaken in Einschubschiene, Drehpunkt Ø4', mesh: merge([lever, ...grip, hook]), mat: 'plasticOrange', parent: leverG, explode: [25, 0, 0], step: 495 });
    norm.screw(asm, { iso: 'ISO 14581', size: 'M4x8', at: [3.4, 0, 0], dir: [-1, 0, 0], parent: leverG, step: 495.5 });
  }
  // ---- Gruppen-Zulaufnippel (Rohr durch Rückwand, Spitze in Kupplungsmuffe)
  {
    const pts = [[106, WC[0], 4], [106, WC[0], -3], [102, WC[0], WC[1]], [58.5, WC[0], WC[1]]];
    P({ number: '449', name: 'Zulaufrohr Gruppe (Kupplungsstecker)', material: '1.4301', spec: 'Rohr Ø6 × 1, Steckspitze mit Fase, Biegeradius 6', mesh: merge([kit.hose(pts, 3, 2, { bend: 5, radial: 16 }), toX(kit.lathe([[2, 0], [3, 0], [3, 1.5], [2.3, 2.6], [2, 2.6]], { segments: 16 })).rotateY(Math.PI).translate(58.5, WC[0], WC[1])]), mat: 'steelBrushed', parent: grp, explode: [0, 0, -30], step: 466 });
    P({ number: '482', name: 'Durchführungstülle Zulauf', material: 'EPDM', spec: 'Ø10 × 4, Rastnut für Rückwand', mesh: toZ(kit.lathe([[3, -1], [5, -1, 0.5], [5, 0], [4, 0], [4, 2.5], [5, 2.5], [5, 3.5, 0.5], [3, 3.5]], { segments: 24 })).translate(106, WC[0], 0), mat: 'rubber', parent: grp, explode: [0, 0, -20], step: 466.5 });
  }

  // ---- Kaffeebett (Puck)
  const puckMat = M('coffee').clone();
  const puckDry = new THREE.Color(0x6b4a30), puckWetC = new THREE.Color(0x2a1a10);
  const puck = P({ number: '455', name: 'Kaffeebett (Puck, Simulation)', material: 'Kaffee', spec: 'Ø40 × 12 bei voller Dosis (≈ 10 g), Farbe nach Durchfeuchtung', mesh: kit.cylinder(19.9, 1, { segments: 40, fillet: 0.08 }), mat: puckMat, parent: grp, explode: [0, 0, 0], step: 480, pickable: true, cap: false, meta: { medium: true } });
  puck.object.matrixAutoUpdate = false;

  // ---- dynamische Schläuche (Geometrie wird bei Bewegung neu erzeugt)
  function dynHose(o) {
    const p = P({ number: o.number, name: o.name, material: 'VMQ', spec: o.spec, mesh: kit.hose(o.points(0, 0), o.od / 2, o.id / 2, { radial: 12 }), mat: 'silicone', parent: o.parent, explode: o.explode, step: o.step });
    let last = null;
    p.set = (a, b) => {
      const key = `${a.toFixed(1)}|${b.toFixed(1)}`; if (key === last) return; last = key;
      const g = kit.hose(o.points(a, b), o.od / 2, o.id / 2, { radial: 12 });
      p.object.geometry.dispose(); p.object.geometry = g; p._vol = null;
    };
    return p;
  }
  const hoseWater = dynHose({ number: '445', name: 'Zulaufschlauch Oberkolben (flexibel)', od: 6, id: 3, spec: 'Silikon Ø6×3, L ≈ 95 mm, folgt dem Kolbenhub', parent: grp, explode: [0, 40, -10], step: 467,
    points: (D) => [[106, WC[0], 4.5], [106, WC[0], 9], [106, 222 - D * 0.3, 14], [103, 234 - D * 0.55, 26], [100, 238 - D, 36], [100, 234.6 - D, 40]].map((p, i) => (i === 4 ? [100, Math.max(234.6 - D + 4, 236 - D), 40] : p)) });
  const hoseCoffeeA = dynHose({ number: '446', name: 'Kaffeeschlauch Stößel → Crema-Ventil', od: 4, id: 2, spec: 'Silikon Ø4×2, L ≈ 60 mm, folgt Auswurfhub', parent: cradleG, explode: [0, -20, 10], step: 463,
    points: (L) => [cl(X_CH + 9.6, Y_FOOT0 - 1 + L, Z_CH), cl(X_CH + 12.5, Y_FOOT0 - 1 + L, Z_CH), cl(96, 74 + L * 0.5, 66), cl(CV[0] - 9.5, CV[1] + PV[0], CV[2] + PV[1] - 5), cl(CV[0] - 10.6, CV[1] + PV[0], CV[2] + PV[1] - 5)].map(([x, y, z]) => [x, y, z]) });
  const hoseCoffeeB = dynHose({ number: '447', name: 'Kaffeeschlauch Crema-Ventil → Auslassrohr', od: 6, id: 3, spec: 'Silikon Ø6×3, L ≈ 40 mm, folgt der Schwenkbewegung', parent: grp, explode: [0, -10, 25], step: 468,
    points: (phi) => {
      const out = [16, 18].map((dz) => { const r = rotYZ(CV[1], CV[2] + dz, phi); return [CV[0], PV[0] + r[0], PV[1] + r[1]]; });
      const t0 = [NIP[0], NIP[1], NIP[2] - 6];
      return [out[0], out[1], [(out[1][0] + t0[0]) / 2, (out[1][1] + t0[1]) / 2, (out[1][2] + t0[2]) / 2 + 1], [t0[0], t0[1], t0[2] - 2], [t0[0], t0[1], t0[2] + 3]];
    } });
  for (const [x, y, z] of [[106, WC[0], 8]]) norm.earClamp(asm, { d: 6.6, at: [x, y, z], dir: [0, 0, 1], parent: grp, step: 467.5 });
  
  norm.cableTie(asm, { d: 6.2, width: 2.5, at: [100, 231, 40], dir: [0, 1, 0], parent: carrierG, step: 467.6 });

  // ================================================================ Animation
  const kin = { c: 0, phi: 0, D: 0, lift: 0, rho: RHO0, slide: 0, puckVisible: false };
  let rem = 0, lastPuck = 0, lastC = 0;
  const tmpM = new THREE.Matrix4(), tmpM2 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  // Puck-Fallbeginn bestimmen (deterministisch über c)
  let cFall = 0.83;
  for (let c = 0.72; c < 0.9; c += 0.0005) { if (puckSlide(c, PUCK_H) > 20) { cFall = c; break; } }
  // (Fallbeginn ab hier zeitlich über c gesteuert)

  function setPuck(c, state) {
    const pk = clamp(state.puck ?? 0), wet = clamp(state.puckWet ?? 0);
    if (pk > 0.02) lastPuck = pk;
    if (c < 0.1 && pk < 0.02) lastPuck = 0;
    let amount = pk > 0.02 ? pk : (c > 0.6 && c < cFall + 0.06 ? lastPuck : 0);
    if (c > cFall + 0.06 || c < 0.05) amount = pk > 0.02 && c < 0.05 ? pk : 0;
    const h = Math.max(1.5, PUCK_H * amount);
    kin.puckVisible = amount > 0.02;
    puck.object.visible = kin.puckVisible;
    if (!kin.puckVisible) { tmpM.makeRotationX(kin.phi).setPosition(0, PV[0], PV[1]).multiply(new THREE.Matrix4().makeTranslation(X_CH, Y_LP + H_LP + kin.lift - PV[0], Z_CH - PV[1])).multiply(tmpM2.makeScale(1, 1.5, 1)); puck.object.matrix.copy(tmpM); return; }
    puckMat.color.copy(puckDry).lerp(puckWetC, wet);
    const yBase = Y_LP + H_LP + kin.lift - PV[0]; // lokal relativ Schwenkachse
    let s = c > 0.7 ? Math.min(puckSlide(c, h), 20) : 0;
    let fall = c > cFall ? clamp((c - cFall) / 0.06) : 0;
    if (c < cFall) s = Math.min(s, 20);
    kin.slide = s;
    // Lokale Matrix im Schlittenrahmen: Basis-Ursprung auf Siebmitte, verschoben um −s in z
    tmpM.makeRotationX(kin.phi).setPosition(0, PV[0], PV[1]);
    const local = new THREE.Matrix4();
    if (fall > 0) {
      // Kippen um die hintere Siebkante, dann Fallen
      const ang = -100 * DEG * Math.min(1, fall * 1.6);
      const edge = new THREE.Matrix4().makeTranslation(X_CH, yBase, Z_CH - PV[1] - 20);
      const rot = new THREE.Matrix4().makeRotationX(ang);
      const back = new THREE.Matrix4().makeTranslation(0, 0, 20 - s);
      local.multiplyMatrices(edge, rot).multiply(back);
      const drop = new THREE.Matrix4().makeTranslation(0, -130 * fall * fall, -4 * fall);
      tmpM.premultiply(drop);
    } else local.makeTranslation(X_CH, yBase, Z_CH - PV[1] - s);
    tmpM2.makeScale(1, h, 1);
    tmpM.multiply(local).multiply(tmpM2);
    if (fall >= 1) { puck.object.visible = false; kin.puckVisible = false; }
    puck.object.matrix.copy(tmpM);
    puck.object.matrixWorldNeedsUpdate = true;
  }

  function pose(c, state) {
    c = ((c % 1) + 1) % 1;
    kin.c = c;
    const th = c * TAU;
    const phi = tiltAt(c), D = pressAt(c), { lift, delta } = liftFromTilt(phi), { rho } = rhoAt(phi);
    Object.assign(kin, { phi, D, lift, rho, delta });
    discG.rotation.x = th;
    drvPart.object.rotation.x = -th + gearPhase2(Math.atan2(-AD_DIR[1], -AD_DIR[0]), 36) - gearPhase1(Math.atan2(AD_DIR[1], AD_DIR[0])) * 0;
    cradleG.rotation.x = phi;
    lpG.position.y = Y_LP - PV[0] + lift;
    hubG.rotation.x = delta + FORK_A0 + Math.PI / 2;
    rodG.position.set(0, AX[0] + rho * ROD.w[0], AX[1] + rho * ROD.w[1]);
    springRod.setLength(12 - (rho - RHO0) * 0.55);
    carrierG.position.y = -D;
    const pk = clamp(state.puck ?? lastPuck ?? 0);
    const puckTop = Y_LP + H_LP + PUCK_H * Math.max(pk, 0);
    const comp = clamp(puckTop - (Y_TP - D), 0, 4);
    tpG.position.y = Y_TP + comp;
    springTP.setLength(24 - comp - 4);
    springLP.setLength(17.9 + 9 * Math.sin(FORK_REST - delta) - 9 * Math.sin(FORK_REST));
    hoseWater.set(D, 0);
    hoseCoffeeA.set(lift, 0);
    hoseCoffeeB.set(phi, 0);
    const zb = bladeAt(c); bladeG.position.z = zb - Z_BLADE; for (const sp of springsBlade) sp.setLength(Math.max(2, zb - 3.2 - 73));
    // Maschinenseite
    const outAng = -th;
    for (const g of gears) g.obj.rotation.x = g.phase + outAng * g.ratio;
    // Endschalter: Hebel fällt in die Kerbe bei c ≈ 0
    const dc = Math.abs(((c + 0.5) % 1) - 0.5);
    swLever._grp.rotation.x = (dc < 0.045 ? -6 : 0) * DEG;
    setPuck(c, state);
  }

  pose(0, {});
  const api = {
    _kin: kin, _pose: pose, _info: { camRmin, camRmax, cFall, rod: ROD, shafts: SH, grooveLoops: gLoops.length },
    update(state = {}, dt = 0) {
      const t = state.t ?? 0;
      let c = demo && state.crank == null ? (t / 16) % 1 : state.crank ?? 0;
      const inserted = state.groupInserted !== false;
      rem = clamp(rem + (inserted ? -1 : 1) * Math.min(0.1, dt) / 1.8);
      if (rem > 0.001) c = lastC; else lastC = c;
      pose(c, state);
      const r1 = sstep(0, 0.25, rem), r2 = sstep(0.2, 1, rem);
      leverG.rotation.x = r1 * 80 * DEG;
      grp.position.set(r2 * 165, r2 * 4, r2 * 26);
      presPlunger._g.position.x = sstep(0.18, 0.3, rem) * 1.8;
    },
    ports: {},
  };
  return api;
}
