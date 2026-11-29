// Brühwerk 2 — Baugruppe Wasser (water, Nr. 200–299, order 20)
// Wassertank links (SAN, entnehmbar nach oben) mit Deckel/Einfüllklappe, Griff, Filterpatrone, Schwimmer + Magnet,
// Bodenventil; Tankaufnahme mit Öffnerdorn und Reed-Kontakt; Pumpenträger mit Vibrationspumpe auf Gummilagern,
// OPV, Rückschlagventil, T-Stück mit Drucksensor; Hall-Flowmeter über der Pumpe.
// Alle Maße mm, Welt-Koordinaten laut spec/KONZEPT.md. Geometrie ist überwiegend direkt in Welt-mm gebaut
// (Teil-pos = 0); bewegte Teile (Anker, Turbine, OPV-Teller, Schwimmer, Wasser) haben ihren Drehpunkt als pos.
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

// ---------------------------------------------------------------- Hauptmaße
// Tank
const TX = -86, TZ = -69, TW = 54, TD = 158, TY0 = 56, TH = 244, TRC = 8;
const FLOOR = TY0 + 2;                 // Oberkante Tankboden innen
const LMAX = 217;                      // Wasserhöhe bei tankLevel = 1 (≈ 1,65 l, MAX-Marke)
const AIN = (TW - 4) * (TD - 4) - (4 - Math.PI) * 36; // Innenquerschnitt mm²
const VX = -86, VZ = -115;             // Bodenventil / Filter
const SX = -86, SZ = -60;              // Schwimmer / Reed
// Pumpe (Achse entlang +Z, Einlass hinten)
const PX = -25, PY = 56.25;
// Flowmeter
const FX = -25, FY0 = 88.5, FZ = -160;

const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- lokale Geometrie-Helfer
/** +Y-Drehkörper auf die Pumpenachse legen: y = 0 bei z0, Richtung +Z (s = 1) oder −Z (s = −1) */
const onZ = (geo, z0, s = 1, x = PX, y = PY) => kit.xform(geo, { pos: [x, y, z0], rot: [s > 0 ? 90 : -90, 0, 0] });
/** +Y-Drehkörper entlang +X legen */
const onX = (geo, x0, y, z) => kit.xform(geo, { pos: [x0, y, z], rot: [0, 0, -90] });
const at = (geo, x, y, z) => kit.xform(geo, { pos: [x, y, z] });
/** verrundeter Quader mit an die Größe angepasster Segmentzahl (Dreiecksbudget) */
const rb = (w, h, d, r) => kit.roundedBox(w, h, d, r, { segments: r <= 0.5 || Math.min(w, h, d) < 3 ? 1 : 2 });
/** Extrusion mit reduzierter Kurven-/Fasenauflösung */
const ex = (shape, depth, o = {}) => kit.extrude(shape, depth, { curveSegments: 10, bevelSegments: 1, ...o });
/** Flächen umdrehen (Innenwand eines Hohlkörpers) */
function invert(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i += 3) for (const A of [P, N, g.attributes.uv].filter(Boolean)) {
    const s = A.itemSize;
    for (let c = 0; c < s; c++) { const t = A.array[(i + 1) * s + c]; A.array[(i + 1) * s + c] = A.array[(i + 2) * s + c]; A.array[(i + 2) * s + c] = t; }
  }
  for (let i = 0; i < N.array.length; i++) N.array[i] = -N.array[i];
  return g;
}
/** Hohlkörper aus Außen- und Innen-Vollkörper (gleiche Lage) */
const shell = (outer, inner) => kit.mergeParts([outer, invert(inner)]);

/** Schlauchtülle (Achse +Y ab y = 0 = Fuß): Sägezahn-Rippen, Bohrung */
function barb(L, rCore, rRidge, rBore, nRidges = 3, rBase = rRidge + 1.2, baseLen = 1.6) {
  const p = [[rBore, 0], [rBase, 0, 0.2], [rBase, baseLen, 0.3], [rCore, baseLen + 0.3]];
  const s = (L - baseLen - 1.2) / nRidges;
  for (let i = 0; i < nRidges; i++) { const y = baseLen + 0.6 + i * s; p.push([rCore, y], [rRidge, y + 0.12], [rCore + 0.05, y + s * 0.92]); }
  p.push([rCore, L - 0.4], [rCore - 0.3, L], [rBore, L]);
  return kit.lathe(p, { segments: 20, closed: true });
}

/** Strichschrift (Relief) – Segmente [x1,y1,x2,y2] in Einheiten (Zeichenhöhe 2) */
const SEG7 = { a: [0, 2, 1, 2], b: [1, 2, 1, 1], c: [1, 1, 1, 0], d: [0, 0, 1, 0], e: [0, 0, 0, 1], f: [0, 1, 0, 2], g: [0, 1, 1, 1] };
const DIG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const LET = {
  M: [[0, 0, 0, 2], [0, 2, 0.5, 1.1], [0.5, 1.1, 1, 2], [1, 2, 1, 0]], A: [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.25, 0.8, 0.75, 0.8]],
  X: [[0, 0, 1, 2], [0, 2, 1, 0]], I: [[0.2, 0, 0.2, 2]], N: [[0, 0, 0, 2], [0, 2, 1, 0], [1, 0, 1, 2]], ',': [[0.2, 0, 0, -0.45]], l: [[0.25, 0, 0.25, 2]],
};
const WID = { I: 0.4, ',': 0.4, l: 0.5 };
function textSegs(text, h) {
  const u = h / 2, out = []; let x = 0;
  for (const ch of text) {
    const segs = DIG[ch] != null ? [...DIG[ch]].map((k) => SEG7[k]) : LET[ch] || [];
    for (const s of segs) out.push([x + s[0] * u, s[1] * u, x + s[2] * u, s[3] * u]);
    x += ((WID[ch] ?? 1) + 0.55) * u;
  }
  return { segs: out, width: x - 0.55 * u };
}
/** Relief-Geometrie aus Segmenten: Ebene XY, Höhe +Z ab 0 */
function relief(segs, w, depth, dx = 0, dy = 0) {
  return kit.mergeParts(segs.map(([x1, y1, x2, y2]) => {
    const L = Math.hypot(x2 - x1, y2 - y1);
    return { geo: kit.box(L + w, w, depth), pos: [(x1 + x2) / 2 + dx, (y1 + y2) / 2 + dy, depth / 2], rot: [0, 0, Math.atan2(y2 - y1, x2 - x1) / DEG] };
  }));
}
/** geschlossene Rundrechteck-Bahn in XZ-Ebene (Mitte cx,cz), für Dichtungs-Sweeps */
function rrPath(w, d, r, y, cx, cz, n = 6) {
  const hx = w / 2 - r, hz = d / 2 - r, pts = [];
  const C = [[hx, hz, 0], [-hx, hz, 90], [-hx, -hz, 180], [hx, -hz, 270]];
  for (const [x, z, a0] of C) for (let i = 0; i <= n; i++) { const a = (a0 + (90 * i) / n) * DEG; pts.push([cx + x + Math.cos(a) * r, y, cz + z + Math.sin(a) * r]); }
  return kit.curve(pts, true);
}

// ================================================================== build
export function build(ctx) {
  const asm = registry.assembly('water', { name: 'Wasser & Pumpe', number: '200', explode: [-1, 0, 0], order: 20 });
  const P = (o) => registry.part(asm, o);
  const ports = {};
  const portOf = (name, pos, dir, d, kind) => { registry.port(name, pos, { dir, d, kind, asm }); ports[name] = pos; };

  // =============================================================== Pumpenträger / Halteblech (Pumpenbauraum)
  // Abstandsbolzen (4×, Instanzen)
  const SPACERS = [[PX - 20, -160], [PX + 20, -160], [PX - 20, -100], [PX + 20, -100]];
  const spacerGeo = ex(kit.perforate(kit.hexShape(8), [{ at: [0, 0], d: 3.3 }]), 6, { bevel: 0.4, axis: 'y' });
  for (const [x, z] of SPACERS) P({ number: '229', name: 'Abstandsbolzen SW8 × 6', material: 'CuZn39Pb3', spec: 'Sechskant SW 8, L 6, Innengewinde M4, vernickelt', mesh: spacerGeo, pos: [x, 20, z], mat: 'steel', step: 200, explode: [0, -55, 0] });

  // Halteblech (Grundblech) mit Durchzügen für die Gummilager-Schrauben und Erleichterungs-Langlöchern
  const GROM = [[PX - 17, -188], [PX + 17, -188], [PX - 17, -124], [PX + 17, -124]];
  {
    const sh = kit.roundedRectShape(48, 136, 3);
    // Shape-y → Welt −z (axis 'y'); Zentrum z = −130
    kit.perforate(sh, [...SPACERS.map(([x, z]) => ({ at: [x - PX, -(z + 130)], d: 4.5 })), ...GROM.map(([x, z]) => ({ at: [x - PX, -(z + 130)], d: 3.4 })),
      kit.slot(26, 7, 0, -(-156 + 130), 0), kit.slot(26, 7, 0, -(-104 + 130), 0), kit.slot(16, 5, 0, -(-78 + 130), 90)]);
    const plate = at(ex(sh, 1.5, { bevel: 0.3, axis: 'y' }), PX, 26, -130);
    const collars = GROM.map(([x, z]) => at(kit.ring(2.6, 1.7, 2.5, { segments: 20 }), x, 23.5, z));
    // seitliche Versteifungssicken (Kantung nach unten an beiden Längsseiten)
    const flanges = [-1, 1].map((s) => rb(1.5, 5, 130, 0.5).translate(PX + s * 23.25, 24.5, -130));
    P({ number: '228', name: 'Halteblech Pumpe/Ventile', material: 'DC01 verzinkt', spec: '48 × 136 × 1,5, Durchzüge M4 (4×), Kantung 5 mm, Langlöcher', mesh: kit.mergeParts([plate, ...collars, ...flanges]), mat: 'steelZinc', step: 201, explode: [0, -35, 0] });
  }
  for (const [x, z] of SPACERS) norm.screw(asm, { iso: 'ISO 14583', size: 'M4x6', at: [x, 27.5, z], dir: [0, -1, 0], step: 201.5 });

  // Gummilager (Tüllen) im Pumpenträger
  for (const [x, z] of GROM) norm.rubberMount(asm, { type: 'grommet', d: 12, h: 8, sheet: 1.5, bore: 4.5, at: [x, 31.5, z], dir: [0, 1, 0], number: '214', name: 'Gummilager Pumpe Ø12 × 8', material: 'EPDM', spec: 'Ø12 × 8, Bohrung Ø4,5, Nut für Blech 1,5, EPDM 50 Shore A', step: 203 });

  // Pumpenträger: Platte mit Lager-Bohrungen + Steg mit Auflage für das T-Stück
  {
    const sh = kit.roundedRectShape(48, 103, 3);
    kit.perforate(sh, [...GROM.map(([x, z]) => ({ at: [x - PX, -(z + 143.5)], d: 8.4 })), { at: [0, -(-187 + 143.5)], d: 3.4 }, { at: [0, -(-131 + 143.5)], d: 3.4 }, kit.slot(20, 6, 0, -(-158 + 143.5), 90)]);
    const plate = at(ex(sh, 1.5, { bevel: 0.3, axis: 'y' }), PX, 30.75, -143.5);
    const riser = kit.xform(kit.bentSheet([[-97, 31.5], [-90, 31.5, 2], [-90, 48.5, 2], [-72, 48.5]], 1.5, 20), { pos: [PX + 10, 0, 0], rot: [0, -90, 0] });
    P({ number: '227', name: 'Pumpenträger (schwimmend gelagert)', material: 'DC01 verzinkt', spec: '48 × 125 × 1,5, 4 Tüllenbohrungen Ø8,4, Steg 20 breit mit Auflage T-Stück', mesh: kit.mergeParts([plate, riser]), mat: 'steelZinc', step: 204, explode: [0, -12, 0] });
  }
  for (const [x, z] of GROM) norm.screwSet(asm, { iso: 'ISO 14583', size: 'M4x10', at: [x, 35.5, z], dir: [0, -1, 0], washer: true, step: 204.5 });

  // =============================================================== Vibrationspumpe
  // Joch: zwei Stirnbleche mit Füßen + zwei Seitenbleche
  {
    const plateShape = (front) => {
      const s = kit.roundedRectShape(44, 48, 3);
      kit.perforate(s, [{ at: [0, 0], d: 14.6 }, ...(front ? [{ at: [-10, -10], d: 4.2 }, { at: [10, 10], d: 4.2 }] : [])]);
      return s;
    };
    const rear = at(ex(plateShape(false), 2, { bevel: 0.3 }), PX, PY, -183);
    const front = at(ex(plateShape(true), 2, { bevel: 0.3 }), PX, PY, -137);
    const feet = [rb(20, 1.5, 9, 0.5).translate(PX, PY - 23.25, -187), rb(20, 1.5, 9, 0.5).translate(PX, PY - 23.25, -131)];
    const straps = [-1, 1].map((s) => rb(2, 40, 46, 0.6).translate(PX + s * 21, PY, -159));
    P({ number: '210', name: 'Pumpenjoch (Magnetrückschluss)', material: 'DC01 verzinkt', spec: '44 × 48 × 52, Blech 2, Stirnbleche mit Füßen M3, Seitenbleche', mesh: kit.mergeParts([rear, front, ...feet, ...straps]), mat: 'steelZinc', step: 206, explode: [0, 0, 0] });
  }
  for (const z of [-187, -131]) norm.screwSet(asm, { size: 'M3x6', at: [PX, PY - 22.5, z], dir: [0, -1, 0], washer: false, grip: 3, step: 206.5 });

  // Spulenkörper mit Klemmenträger
  {
    const bob = onZ(kit.lathe([[7.2, 0], [19, 0, 0.5], [19, 1.5, 0.4], [8.4, 1.5], [8.4, 41.5], [19, 41.5, 0.4], [19, 43, 0.5], [7.2, 43]], { segments: 40, closed: true }), -180.5);
    const block = rb(22, 13, 20, 1.2).translate(PX, PY + 23.75, -162);
    const ribs = [-1, 1].map((s) => rb(1.5, 4, 20, 0.4).translate(PX + s * 10, PY + 18.5, -162));
    // erhabene Polaritätsmarke "+" am Klemmenträger
    const plus = kit.xform(relief([[-1.5, 0, 1.5, 0], [0, -1.5, 0, 1.5]], 0.6, 0.4), { pos: [PX - 5, PY + 30.25, -165], rot: [-90, 0, 0] });
    P({ number: '211', name: 'Spulenkörper mit Klemmenträger', material: 'PA66-GF30', spec: 'Ø38 × 43, Flansche 1,5, Klemmenträger 22 × 13 × 20 für 2 × Faston 6,3', mesh: kit.mergeParts([bob, block, ...ribs, plus]), mat: 'plasticBlack', step: 207, explode: [0, 45, 0] });
  }
  // Wicklung (Kupferlackdraht, Lagen als Rillen)
  {
    const prof = [[8.45, 0], [17.3, 0, 0.3]];
    for (let y = 0.6; y < 39; y += 1.3) prof.push([17.6, y + 0.32], [17.3, y + 0.65]);
    prof.push([17.3, 40, 0.3], [8.45, 40]);
    P({ number: '222', name: 'Pumpenwicklung', material: 'Cu-ETP', spec: 'CuL Ø0,4, ca. 600 Wdg., Wickelraum Ø17 / Ø35 × 40', mesh: onZ(kit.lathe(prof, { segments: 40, closed: true }), -179), mat: 'copper', step: 208, explode: [0, 45, 0], mass: 140 });
  }
  // Ankerführungsrohr
  P({ number: '223', name: 'Ankerführungsrohr', material: '1.4301', spec: 'Ø14 × 0,7, L 55, unmagnetisch', mesh: onZ(kit.ring(7, 6.3, 55, { segments: 32 }), -186), mat: 'steel', step: 209, explode: [0, 0, -75] });
  norm.oring(asm, { id: 13.5, cs: 1.5, at: [PX, PY, -184.5], dir: [0, 0, 1], step: 209.5 });
  norm.oring(asm, { id: 13.5, cs: 1.5, at: [PX, PY, -131.6], dir: [0, 0, 1], step: 209.5 });

  // Anker (bewegt) + Rückstellfedern
  const ANK0 = -175;
  const anchor = P({
    number: '212', name: 'Pumpenanker mit Kolben', material: 'Weicheisen vernickelt', spec: 'Ø12 × 40, Kolbenstange Ø4,4 × 7, Längsbohrung Ø1,6, Hub ±1,5',
    mesh: onZ(kit.lathe([[0.8, 0], [6, 0, 0.6], [6, 9.5], [5.6, 10], [5.6, 11], [6, 11.5], [6, 28.5], [5.6, 29], [5.6, 30], [6, 30.5], [6, 40, 0.6], [2.2, 40, 0.2], [2.2, 47, 0.3], [0.8, 47]], { segments: 36, closed: true }), 0, 1, 0, 0),
    pos: [PX, PY, ANK0], mat: 'steelPolished', step: 212, explode: [0, 0, -100],
  });
  // Masse Weicheisen ≈ Stahl
  anchor.massOverride = (anchor.volume() / 1000) * 7.85;
  const springRear = norm.spring(asm, { dOuter: 9, dWire: 0.7, length: 10, turns: 5, at: [PX, PY, -185], dir: [0, 0, 1], step: 211, explode: [0, 0, -88] });
  const springFront = norm.spring(asm, { dOuter: 8, dWire: 0.6, length: 5, turns: 3, at: [PX, PY, -130], dir: [0, 0, -1], step: 213, explode: [0, 0, 18] });

  // Einlasskappe mit Schlauchtülle (pump.in)
  P({
    number: '224', name: 'Einlasskappe mit Schlauchtülle', material: 'PA66-GF30', spec: 'Ø20 × 9, Tülle für Silikon 6×3, Aufnahme Ankerrohr Ø14',
    mesh: onZ(kit.lathe([[1.5, 0], [2.0, 0, -0.3], [2.6, 2.5], [2.15, 2.6], [2.6, 5.1], [2.15, 5.2], [2.15, 7.5], [4, 8, 0.3], [4, 9], [10, 9, 1], [10, 16, 1], [7.05, 16, 0.3], [7.05, 12], [1.5, 12]], { segments: 32, closed: true }), -199),
    mat: 'plasticBlack', step: 214, explode: [0, 0, -45],
  });
  portOf('pump.in', [PX, PY, -199], [0, 0, -1], 6);

  // Messingkopf mit Flansch, OPV-Bohrung oben, Auslass vorne
  {
    const fl = kit.roundedRectShape(28, 28, 3);
    kit.perforate(fl, [{ at: [-10, -10], d: 4.5 }, { at: [10, 10], d: 4.5 }, { at: [0, 0], d: 14.2 }]);
    const flange = at(ex(fl, 3, { bevel: 0.4 }), PX, PY, -135);
    const body = onZ(kit.lathe([[3, 0], [10, 0, 0.4], [10, 23, 1], [4.9, 23, 0.3], [4.9, 17], [1.5, 16], [1.5, 8], [3, 7]], { segments: 40, closed: true }), -132);
    const boss = at(kit.lathe([[2, 0], [7, 0], [7, 12, 0.6], [4.9, 12, 0.3], [4.9, 6], [1.2, 5.5], [1.2, 0]], { segments: 32, closed: true }), PX, PY, -121);
    P({ number: '213', name: 'Messingkopf (Druckkopf)', material: 'CuZn39Pb3', spec: 'Ø20 × 26, Flansch 28 × 28 mit 2 × M4, Ventilsitz Ø6, Auslass G1/8 IG, Anschluss OPV G1/8 IG', mesh: kit.mergeParts([flange, body, boss]), mat: 'brass', step: 215, explode: [0, 0, 40] });
  }
  P({ number: '225', name: 'Pumpenventil-Teller', material: 'EPDM', spec: 'Ø5,6 × 1,2, auf Ventilsitz Ø6 (Druckseite)', mesh: onZ(kit.cylinder(2.8, 1.2, { fillet: 0.3, segments: 24 }), -128), mat: 'rubberEPDM', step: 215.2, explode: [0, 0, 28] });
  norm.spring(asm, { dOuter: 5, dWire: 0.4, length: 5, turns: 3, at: [PX, PY, -126.8], dir: [0, 0, 1], step: 215.3, explode: [0, 0, 32] });
  norm.screw(asm, { size: 'M4x5', at: [PX - 10, PY - 10, -132], dir: [0, 0, -1], step: 215.5 });
  norm.screw(asm, { size: 'M4x5', at: [PX + 10, PY + 10, -132], dir: [0, 0, -1], step: 215.5 });

  // Faston-Flachstecker am Klemmenträger + Steckhülsen (elec.pump)
  const fast = [];
  for (const [x, c] of [[PX - 5, 'red'], [PX + 5, 'blue']]) {
    norm.faston(asm, { type: 'male', at: [x, PY + 27.75, -172], dir: [0, 0, -1], step: 216 });
    fast.push(norm.faston(asm, { type: 'female', color: c, at: [x, PY + 27.75, -172.5], dir: [0, 0, -1], step: 216.5, explode: [0, 0, -18] }));
  }
  {
    const a = fast[0].meta.wireExit, b = fast[1].meta.wireExit;
    portOf('elec.pump', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [0, 0, -1], 2.2, 'elec');
  }
  // Entstördiode seitlich am Klemmenträger
  {
    const dy = PY + 23.75, dx = PX - 13.5;
    const sleeve = onZ(kit.cylinder(2.5, 10, { fillet: 0.6, segments: 24 }), -170, 1, dx, dy);
    const band = onZ(kit.ring(2.55, 2.3, 1.4, { segments: 24 }), -168.6, 1, dx, dy);
    const legs = [kit.tube([[dx, dy, -170.2], [dx, dy, -171.2], [PX - 11, dy, -171.2]], 0.4, { bend: 0.8, radial: 8 }), kit.tube([[dx, dy, -159.8], [dx, dy, -158.8], [PX - 11, dy, -158.8]], 0.4, { bend: 0.8, radial: 8 })];
    P({ number: '215', name: 'Entstördiode 1N4007 mit Schrumpfschlauch', material: 'Epoxid', spec: 'Ø5 × 10 (geschrumpft), parallel zur Spule, Kathodenring hinten, Drähte im Klemmenträger verlötet', mesh: [{ geo: sleeve, mat: 'plasticBlack' }, { geo: band, mat: 'plasticSilver' }, { geo: kit.mergeParts(legs), mat: 'tin' }], step: 217, explode: [-14, 10, 0] });
  }

  // ---------------------------------------------------------------- OPV auf dem Messingkopf
  const OY = PY + 13.5, OZ = -121; // Unterkante OPV-Sechskant (über Cu-Ring)
  P({ number: '219', name: 'Dichtring G1/8 Cu', material: 'Cu', spec: 'Ø9,8 / Ø14 × 1,5, weich', mesh: at(kit.ring(7, 4.9, 1.5, { segments: 32 }), PX, OY - 1.5, OZ), mat: 'copper', step: 218, explode: [0, 30, 0] });
  {
    const hex = at(ex(kit.perforate(kit.hexShape(10), [{ at: [0, 0], d: 2.4 }]), 6, { bevel: 0.5, axis: 'y' }), PX, OY, OZ);
    const body = at(kit.lathe([[1.2, -6], [4.75, -6, -0.4], [4.75, 0], [5, 0], [5, 6], [6, 6.2, 0.4], [6, 26, 0.5], [3.9, 26], [3.9, 8], [1.2, 7]], { segments: 32, closed: true }), PX, OY, OZ);
    const drain = onX(barb(10.5, 1.45, 1.85, 0.8, 3, 2.6, 1.2), PX + 5.5, OY + 9.25, OZ);
    // Prägung "15" (Öffnungsdruck bar) auf dem Federgehäuse
    const t = textSegs('15', 3);
    const mark = kit.xform(relief(t.segs, 0.45, 0.3, -t.width / 2, -1.5), { pos: [PX, OY + 19, OZ + 6], rot: [0, 0, 0] });
    P({ number: '217', name: 'Überdruckventil (OPV)', material: 'CuZn39Pb3', spec: 'Ø12 × 35, G1/8 AG, SW 10, Ablauf-Tülle Ø4 für PTFE 4×2, Öffnungsdruck 15 bar', mesh: kit.mergeParts([hex, body, drain, mark]), mat: 'brass', step: 219, explode: [0, 50, 0] });
  }
  portOf('opv.drain', [PX + 16, OY + 9.25, OZ], [1, 0, 0], 4);
  const tellerY = OY + 7;
  const teller = P({
    number: '232', name: 'OPV-Ventilteller mit Dichtung', material: 'CuZn39Pb3', spec: 'Teller Ø6,8 × 1,5, Führungszapfen Ø2, Dichtscheibe EPDM Ø4',
    mesh: [{ geo: kit.lathe([[0, 0.3], [3.4, 0.3, 0.3], [3.4, 1.5, 0.3], [1, 1.5], [1, 4.5, 0.3], [0, 4.5]], { segments: 28 }), mat: 'brass' }, { geo: kit.cylinder(2, 0.6, { fillet: 0.15, segments: 24 }).translate(0, -0.3, 0), mat: 'rubberEPDM' }],
    pos: [PX, tellerY, OZ], step: 220, explode: [0, 62, 0],
  });
  const OSPR = 8.5;
  const opvSpring = norm.spring(asm, { dOuter: 6, dWire: 0.8, length: OSPR, turns: 4, at: [0, 1.5, 0], dir: [0, 1, 0], parent: teller, step: 220.5, name: 'Druckfeder OPV Ø6 × 0,8 × 8,5', explode: [0, 4, 0] });
  {
    const yS = OY + 17;
    const th = at(kit.thread(8, 1.25, 16, { segments: 24 }), PX, yS, OZ);
    const head = [0, 180].map((a) => at(kit.lathe([[0, 0], [3.9, 0], [3.9, 1.6, 0.3], [0, 1.6]], { segments: 16, phiStart: a + 4, phiLength: 172 }), PX, yS + 16, OZ));
    P({ number: '230', name: 'OPV-Stellschraube M8', material: 'CuZn39Pb3', spec: 'M8 × 1,25 × 17,6, Schlitz 1,0, stellt Federvorspannung', mesh: kit.mergeParts([th, ...head]), mat: 'brass', step: 221, explode: [0, 80, 0] });
  }
  norm.nut(asm, { size: 'M8', at: [PX, OY + 26, OZ], dir: [0, 1, 0], number: '231', name: 'Kontermutter M8 (OPV)', material: 'CuZn39Pb3', mat: 'brass', step: 222, explode: [0, 70, 0] });

  // ---------------------------------------------------------------- Rückschlagventil (zweiteilig, Kugel + Feder)
  P({ number: '219', name: 'Dichtring G1/8 Cu', material: 'Cu', spec: 'Ø9,8 / Ø14 × 1,5, weich', mesh: onZ(kit.ring(7, 4.9, 1.5, { segments: 32 }), -109), mat: 'copper', step: 224, explode: [0, 0, 55] });
  P({
    number: '216', name: 'Rückschlagventil Gehäuse Eingang', material: 'POM', spec: 'Ø14 × 22 gesamt, G1/8 AG, SW 14, Ventilsitz Ø4',
    mesh: kit.mergeParts([onZ(kit.lathe([[2, 0], [4.8, 0, -0.4], [4.8, 6.2], [6.5, 6.2], [6.5, 16, 0.4], [5.2, 16], [5.2, 12], [3, 11], [2, 11]], { segments: 32, closed: true }), -115), at(ex(kit.perforate(kit.hexShape(14), [{ at: [0, 0], d: 4 }]), 6, { bevel: 0.6 }), PX, PY, -107.5)]),
    mat: 'plasticWhite', step: 225, explode: [0, 0, 70],
  });
  P({ number: '234', name: 'Ventilkugel Ø6', material: '1.4401', spec: 'Kugel Ø6 G10, Rückschlagventil', mesh: at(kit.lathe(Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [Math.cos(a) * 3, Math.sin(a) * 3]; }), { segments: 24 }), PX, PY, -100.6), mat: 'steelPolished', step: 225.2, explode: [0, 0, 78] });
  norm.spring(asm, { dOuter: 6, dWire: 0.3, length: 6.5, turns: 4, at: [PX, PY, -97.6], dir: [0, 0, 1], step: 225.3, explode: [0, 0, 84] });
  norm.oring(asm, { id: 10, cs: 1.5, at: [PX, PY, -99.6], dir: [0, 0, 1], step: 225.4, explode: [0, 0, 74] });
  P({
    number: '235', name: 'Rückschlagventil Gehäuse Ausgang', material: 'POM', spec: 'Ø14, Federanschlag, G1/8 AG zum T-Stück',
    mesh: onZ(kit.lathe([[1.5, 0], [7, 0, 0.4], [7, 8, 0.6], [4.6, 9], [4.6, 14, -0.4], [1.5, 14], [1.5, 9], [3.2, 7], [3.2, 1], [2.5, 1]], { segments: 32, closed: true }), -99),
    mat: 'plasticWhite', step: 226, explode: [0, 0, 90],
  });

  // ---------------------------------------------------------------- T-Stück mit Drucksensor und Auslass-Tülle (pump.out)
  P({
    number: '236', name: 'T-Stück Messing mit Auslasstülle', material: 'CuZn39Pb3', spec: '16 × 14 × 14, 2 × G1/8 IG, Tülle für Silikon 6×3, M3 unten',
    mesh: kit.mergeParts([rb(16, 14, 14, 1.5).translate(PX, PY, -82), at(kit.lathe([[4.9, 0], [7.5, 0], [7.5, 2.6, 0.5], [4.9, 2.6, 0.3]], { segments: 32, closed: true }), PX, PY + 6.4, -82), onZ(barb(12, 1.8, 2.35, 1.2, 3, 4, 1.6), -75)]),
    mat: 'brass', step: 228, explode: [0, 0, 110],
  });
  portOf('pump.out', [PX, PY, -63], [0, 0, 1], 6);
  norm.screw(asm, { size: 'M3x6', at: [PX, PY - 8.5, -80], dir: [0, 1, 0], step: 228.5 });
  const SY = PY + 9;
  P({ number: '219', name: 'Dichtring G1/8 Cu', material: 'Cu', spec: 'Ø9,8 / Ø14 × 1,5, weich', mesh: at(kit.ring(7, 4.9, 1.5, { segments: 32 }), PX, SY, -82), mat: 'copper', step: 230, explode: [0, 40, 110] });
  {
    const thr = at(kit.thread(9.73, 0.907, 7, { segments: 24, chamferEnd: false }), PX, SY - 7, -82);
    const hex = at(ex(kit.hexShape(14), 6, { bevel: 0.6, axis: 'y' }), PX, SY + 1.5, -82);
    const body = at(kit.lathe([[0, 0], [6.6, 0], [7, 0.4], [7, 9], [6.4, 9.4], [6.4, 10.4], [7, 10.8], [7, 13, 0.6], [0, 13]], { segments: 32 }), PX, SY + 7.5, -82);
    P({ number: '218', name: 'Drucksensor 0–25 bar', material: '1.4305', spec: 'Ø14 × 25, G1/8 AG, SW 14, Membran 1.4305, 0,5–4,5 V ratiometrisch', mesh: kit.mergeParts([thr, hex, body]), mat: 'steel', step: 230.5, explode: [0, 50, 110] });
  }
  {
    const y0 = SY + 20.5;
    const collar = at(kit.cylinder(7.5, 2, { fillet: 0.5, segments: 32 }), PX, y0, -82);
    const shroud = at(kit.rectLathe(11, 9, 1.5, [[0, 0], [1.5, 0, 0.3], [1.5, 8.5, 0.3], [0.8, 8.5, 0.2], [0.8, 2], [0, 2]], { cornerSegments: 4 }), PX, y0 + 2, -82);
    const latch = rb(4, 3, 1.4, 0.4).translate(PX, y0 + 7.5, -82 + 4.9);
    const pins = [-2.54, 0, 2.54].map((dx) => rb(0.64, 6, 0.64, 0.1).translate(PX + dx, y0 + 7, -82));
    P({ number: '237', name: 'Stecker Drucksensor 3-polig', material: 'PA66-GF30', spec: 'Kragen Ø15, 3 Kontakte RM 2,54, Verriegelung', mesh: [{ geo: kit.mergeParts([collar, shroud, latch]), mat: 'plasticBlack' }, { geo: kit.mergeParts(pins), mat: 'gold' }], step: 231, explode: [0, 70, 110] });
    portOf('elec.pressure', [PX, y0 + 10.5, -82], [0, 1, 0], 4, 'elec');
  }
  portOf('pressure.port', [PX, SY, -82], [0, 1, 0], 9.7);

  // =============================================================== Hall-Flowmeter
  P({
    number: '238', name: 'Halter Flowmeter', material: 'DC01 verzinkt', spec: 'Winkel 1,5 × 12, Höhe 61, Ri 1,5',
    mesh: kit.xform(kit.bentSheet([[-38, 28.25], [-49.25, 28.25, 1.5], [-49.25, 87.75, 1.5], [-31, 87.75]], 1.5, 12), { pos: [0, 0, -155] }), mat: 'steelZinc', step: 234, explode: [-10, 0, 0],
  });
  norm.screwSet(asm, { size: 'M3x6', at: [-43, 29, -149], dir: [0, -1, 0], washer: false, grip: 3, step: 234.5 });
  norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [-35, 87, -149], dir: [0, 1, 0], step: 234.5 });

  // Unterteil: Wanne + Turbinenkammer + Kanäle + Dome + Rippen + Tüllen + Bypass
  const FDOME = [[-9.6, -12.6], [9.6, -12.6], [-9.6, 12.6], [9.6, 12.6]];
  {
    const tub = at(kit.rectLathe(26, 32, 3, [[0, 0], [3, 0, 0.8], [3, 14, 0.4], [1.4, 14, 0.3], [1.4, 1.6, 0.6], [0, 1.6]], { cornerSegments: 5 }), FX, FY0, FZ);
    const chamber = at(kit.ring(9, 7.8, 12.4, { segments: 32 }), FX, FY0 + 1.6, FZ);
    const ch = [onZ(kit.ring(2.6, 1.6, 8.2, { segments: 20 }), FZ + 7.8, 1, FX, FY0 + 7), onZ(kit.ring(2.6, 1.6, 8.2, { segments: 20 }), FZ - 7.8, -1, FX, FY0 + 7)];
    const barbs = [onZ(barb(10, 1.8, 2.35, 1.2), FZ + 16, 1, FX, FY0 + 7), onZ(barb(10, 1.8, 2.35, 1.2), FZ - 16, -1, FX, FY0 + 7)];
    const domes = FDOME.map(([x, z]) => at(kit.ring(2.2, 0.85, 12.4, { segments: 16 }), FX + x, FY0 + 1.6, FZ + z));
    const ribs = [];
    for (const z of [-10, 0, 10]) ribs.push(rb(1, 11, 1.2, 0.3).translate(FX - 13.4, FY0 + 7.5, FZ + z));
    for (const z of [-11.5, 11.5]) ribs.push(rb(1, 11, 1.2, 0.3).translate(FX + 13.4, FY0 + 7.5, FZ + z));
    for (const x of [-7, 7]) for (const s of [-1, 1]) ribs.push(rb(1.2, 11, 1, 0.3).translate(FX + x, FY0 + 7.5, FZ + s * 16.4));
    const bypassM = kit.xform(kit.lathe([[0, 0], [2, 0], [2, 4.2, 0.6], [0, 4.2]], { segments: 20 }), { pos: [FX - 13, FY0 + 7, FZ + 8], rot: [0, 0, 90] });
    const standoffs = [-8, 8].map((z) => onX(kit.cylinder(1.8, 1.6, { segments: 16 }), FX + 13, FY0 + 7, FZ + z));
    // Durchflusspfeil (Relief) auf dem Boden-Rand der Längsseite
    const arrow = kit.xform(relief([[-6, 0, 6, 0], [6, 0, 3.5, 2], [6, 0, 3.5, -2]], 0.7, 0.4), { pos: [FX - 13.9, FY0 + 3, FZ], rot: [0, -90, 0] });
    P({ number: '209', name: 'Flowmeter-Gehäuse Unterteil', material: 'PA66-GF30', spec: '32 × 26 × 14, Wand 1,4, Turbinenkammer Ø16, Tüllen Ø4,7 für Silikon 6×3, Bypass Ø4 verschlossen, 4 Schraubdome', mesh: kit.mergeParts([tub, chamber, ...ch, ...barbs, ...domes, ...ribs, bypassM, ...standoffs, arrow]), mat: 'plasticDark', step: 236, explode: [0, 35, 0] });
  }
  portOf('flowmeter.in', [FX, FY0 + 7, FZ + 26], [0, 0, 1], 6);
  portOf('flowmeter.out', [FX, FY0 + 7, FZ - 26], [0, 0, -1], 6);
  P({ number: '242', name: 'Turbinenachse Ø1', material: '1.4401', spec: 'Ø1 × 12,4, poliert', mesh: at(kit.cylinder(0.5, 12.4, { segments: 12 }), FX, FY0 + 1.6, FZ), mat: 'steelPolished', step: 237, explode: [0, 50, 0] });
  // Turbinenrad (dreht) mit Ringmagnet
  const turbine = P({
    number: '241', name: 'Turbinenrad 6 Flügel', material: 'POM', spec: 'Ø12 × 6, 6 Flügel 0,8, Nabe Ø4,8',
    mesh: kit.mergeParts([kit.lathe([[0.55, 0], [2.4, 0, 0.3], [2.4, 6, 0.3], [0.55, 6]], { segments: 24, closed: true }), ...Array.from({ length: 6 }, (_, i) => ({ geo: rb(3.8, 5, 0.8, 0.25), pos: [Math.cos(i * 60 * DEG) * 4.1, 3, -Math.sin(i * 60 * DEG) * 4.1], rot: [0, i * 60, 12] }))]),
    pos: [FX, FY0 + 4, FZ], mat: 'plasticWhite', step: 238, explode: [0, 58, 0],
  });
  P({ number: '243', name: 'Ringmagnet Turbine (2-polig)', material: 'Ferrit', spec: 'Ø4,6 / Ø1,2 × 1,4, diametral magnetisiert', mesh: kit.ring(2.3, 0.6, 1.4, { segments: 24 }).translate(0, 6, 0), mat: 'ferrite', parent: turbine, step: 238.2, explode: [0, 4, 0] });
  norm.oring(asm, { id: 16, cs: 1, at: [FX, FY0 + 14, FZ], dir: [0, 1, 0], step: 239 });
  {
    const sh = kit.roundedRectShape(26, 32, 3);
    kit.perforate(sh, [{ at: [0, 0], d: 16 }, ...FDOME.map(([x, z]) => ({ at: [x, -z], d: 2.6 }))]);
    const plate = at(ex(sh, 3, { bevel: 0.6, axis: 'y' }), FX, FY0 + 14, FZ);
    const rim = at(kit.ring(9.6, 8, 0.6, { segments: 32 }), FX, FY0 + 17, FZ);
    P({ number: '239', name: 'Flowmeter-Deckel', material: 'PA66-GF30', spec: '32 × 26 × 3, Sichtfenster-Öffnung Ø16, 4 Schraublöcher Ø2,6', mesh: kit.mergeParts([plate, rim]), mat: 'plasticDark', step: 240, explode: [0, 70, 0] });
  }
  P({ number: '240', name: 'Sichtfenster Flowmeter', material: 'PC', spec: 'Ø15,9 × 2,8, eingepresst', mesh: at(kit.lathe([[0, 0], [7.95, 0, 0.2], [7.95, 2.8, 0.4], [0, 2.9]], { segments: 32 }), FX, FY0 + 14.1, FZ), mat: 'san', step: 241, explode: [0, 80, 0] });
  for (const [x, z] of FDOME) norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [FX + x, FY0 + 17, FZ + z], dir: [0, -1, 0], step: 242 });
  // Hall-Platine
  {
    const pcb = rb(1.6, 12, 22, 0.3).translate(FX + 15.3, FY0 + 7, FZ);
    const pads = [-8, 8].map((z) => at(kit.ring(1.6, 1.15, 0.05, { segments: 16 }), 0, 0, 0).rotateZ(-Math.PI / 2).translate(FX + 16.15, FY0 + 7, FZ + z));
    P({ number: '244', name: 'Hall-Sensorplatine', material: 'FR-4', spec: '22 × 12 × 1,6, 2 Befestigungslöcher, Abblock-C 100 nF', mesh: [{ geo: pcb, mat: 'pcb' }, { geo: kit.mergeParts(pads), mat: 'gold' }, { geo: kit.mergeParts([rb(0.8, 1.25, 2, 0.1).translate(FX + 16.5, FY0 + 10, FZ + 4), rb(0.8, 1.25, 2, 0.1).translate(FX + 16.5, FY0 + 3.5, FZ + 4)]), mat: 'ceramic' }], step: 243, explode: [25, 40, 0] });
    P({ number: '245', name: 'Hall-IC (SOT-23)', material: 'Epoxid', spec: '2,9 × 1,3 × 1,1, unipolar, Open-Drain', mesh: [{ geo: rb(1.1, 2.9, 1.3, 0.15).translate(FX + 13.95, FY0 + 7, FZ), mat: 'icBlack' }, { geo: kit.mergeParts([-0.95, 0.95].map((dy) => kit.box(0.3, 0.4, 0.6).translate(FX + 14.35, FY0 + 7 + dy, FZ + 0.9))), mat: 'tin' }], step: 243.2, explode: [15, 40, 0] });
    const hx = FX + 16.1;
    const housing = rb(5.5, 6, 9, 0.5).translate(hx + 2.75, FY0 + 7, FZ - 4);
    const pins = [-2.54, 0, 2.54].map((dz) => rb(2.6, 0.64, 0.64, 0.1).translate(hx + 6.8, FY0 + 7, FZ - 4 + dz));
    P({ number: '246', name: 'Stiftleiste Flowmeter 3-polig', material: 'PA66', spec: 'RM 2,54, 3 Kontakte vergoldet, liegend', mesh: [{ geo: housing, mat: 'plasticWhite' }, { geo: kit.mergeParts(pins), mat: 'gold' }], step: 243.4, explode: [35, 40, 0] });
    portOf('elec.flowmeter', [hx + 8.1, FY0 + 7, FZ - 4], [1, 0, 0], 3, 'elec');
    for (const z of [-8, 8]) norm.tappingScrew(asm, { size: 'ST2.2x4.5', at: [FX + 16.1, FY0 + 7, FZ + z], dir: [-1, 0, 0], step: 243.6 });
  }

  // =============================================================== Tankaufnahme (Dock), Reed-Kontakt
  {
    const base = at(ex(kit.roundedRectShape(60, 110, 4), 4, { bevel: 0.6, axis: 'y' }), -86, 40, -95);
    const socket = at(kit.lathe([[6.6, 44], [9, 44], [9, 54, 0.6], [6.6, 54, 0.4]], { segments: 32, closed: true }), VX, 0, VZ);
    const outlet = kit.xform(kit.lathe([[0, 0], [5, 0], [5, 9, 0.5], [0, 9]], { segments: 28 }), { pos: [VX, 48, VZ], rot: [-90, 0, 0] });
    const posts = [[-108, -142], [-64, -142], [-108, -46], [-64, -46], [-108, -95], [-64, -95]].map(([x, z]) => at(kit.cylinder(3.5, 12, { topFillet: 1, segments: 20 }), x, 44, z));
    const walls = [rb(2, 28, 110, 0.8).translate(-115, 58, -95), rb(2, 28, 110, 0.8).translate(-57, 58, -95), rb(56, 14, 1.5, 0.5).translate(-86, 65, -149.25)];
    // Einführschrägen innen an den Seitenwänden
    const domes = [[-104, -80], [-68, -132]].map(([x, z]) => at(kit.lathe([[2.2, 0], [4, 0], [4, 3, 0.5], [2.2, 3]], { segments: 24, closed: true }), x, 44, z));
    const ribs = [[-86, -88, 60, 0], [-86, -132, 40, 0]].map(([x, z, l]) => rb(l, 2.5, 1.6, 0.5).translate(x, 45.25, z));
    // Relief-Symbol Wassertropfen-Ersatz: Pfeil "Tank einsetzen" auf der Rückwand
    const arrow = kit.xform(relief([[0, 4, 0, -4], [0, -4, -2.5, -1.5], [0, -4, 2.5, -1.5]], 0.8, 0.4), { pos: [-86, 65, -148.5], rot: [0, 0, 0] });
    P({ number: '247', name: 'Tankaufnahme (Dock)', material: 'PA66-GF30', spec: '60 × 110 × 32, Bodenplatte 4, Ventilaufnahme Ø18 mit Bohrung Ø13,2, Führungswände mit Einführschrägen, 6 Auflagedome', mesh: kit.mergeParts([base, socket, outlet, ...posts, ...walls, ...domes, ...ribs, arrow]), mat: 'plasticBlack', step: 250, explode: [0, -30, 0] });
  }
  for (const [x, z] of [[-104, -80], [-68, -132]]) norm.screw(asm, { iso: 'ISO 14583', size: 'M4x6', at: [x, 47, z], dir: [0, -1, 0], step: 250.5 });
  P({ number: '248', name: 'Öffnerdorn Tankventil', material: '1.4301', spec: 'Ø2,6 × 5,5 mit Fuß Ø6, eingepresst', mesh: at(kit.lathe([[0, 0], [3, 0, 0.3], [3, 1, 0.3], [1.3, 1.2], [1.3, 5, -0.4], [0, 5.5]], { segments: 24 }), VX, 44, VZ), mat: 'steelPolished', step: 251, explode: [0, -20, 0] });
  const pin = norm.pushIn(asm, { tube: 6, type: 'male', at: [VX, 48, VZ - 14], dir: [0, 0, -1], bodyMat: 'plasticWhite', ringMat: 'plasticBlue', step: 252, explode: [0, 0, -25] });
  portOf('tank.out', pin.meta.ends[0].pos, pin.meta.ends[0].dir, 6);

  // Reed-Kontakt im Halter unter dem Schwimmer
  {
    const base = rb(30, 2, 7, 0.5).translate(SX, 45, SZ);
    const sides = [-1, 1].map((s) => rb(30, 4.5, 1.4, 0.4).translate(SX, 48.25, SZ + s * 2.8));
    const lugs = [rb(7, 1.5, 7, 0.5).translate(SX + 18, 44.75, SZ)];
    const clip = [-8, 8].map((dx) => rb(2, 1.2, 4.2, 0.3).translate(SX + dx, 50.4, SZ));
    P({ number: '249', name: 'Reed-Halter', material: 'PBT-GF30', spec: '37 × 7 × 7,4, U-Kanal mit Rastbügeln, Schraublasche', mesh: kit.mergeParts([base, sides, ...lugs, ...clip].flat()), mat: 'plasticGrey', step: 253, explode: [0, -45, 0] });
  }
  norm.tappingScrew(asm, { size: 'ST2.2x4.5', at: [SX + 19, 45.5, SZ], dir: [0, -1, 0], step: 253.5 });
  {
    const glass = onX(kit.lathe([[0, 0], [0.6, 0], [1.75, 1.2, 0.5], [1.75, 12.8, 0.5], [0.6, 14], [0, 14]], { segments: 20 }), SX - 7, 48.4, SZ);
    const leads = [onX(kit.cylinder(0.3, 4, { segments: 8 }), SX - 11, 48.4, SZ), onX(kit.cylinder(0.3, 4, { segments: 8 }), SX + 7, 48.4, SZ)];
    const blades = [kit.box(7.5, 0.25, 0.9).translate(SX - 2.4, 48.55, SZ), kit.box(7.5, 0.25, 0.9).translate(SX + 2.4, 48.25, SZ)];
    P({ number: '207', name: 'Reed-Kontakt (Schließer)', material: 'Glas', spec: 'Glaskolben Ø3,5 × 14, L 22 mit Anschlüssen, 10 W / 0,5 A, Ansprechen 15–20 AT', mesh: [{ geo: glass, mat: 'glass' }, { geo: kit.mergeParts([...leads, ...blades]), mat: 'tin' }], step: 254, explode: [0, -60, 0] });
  }
  // Steckergehäuse 2-polig an der Dockwand + Litzen
  {
    const cx = -63.5;
    P({ number: '253', name: 'Steckergehäuse Reed 2-polig', material: 'PA66', spec: 'RM 2,54, 5 × 5 × 7, Rastlasche', mesh: [{ geo: kit.mergeParts([rb(5, 5, 7, 0.5).translate(cx, 48, SZ), rb(1.2, 2.5, 3, 0.3).translate(cx, 51, SZ)]), mat: 'plasticWhite' }, { geo: kit.mergeParts([-1.27, 1.27].map((dz) => rb(1.5, 0.64, 0.64, 0.1).translate(cx + 3.2, 48, SZ + dz))), mat: 'gold' }], step: 256, explode: [10, -45, 0] });
    norm.wire(asm, { points: [[SX + 11, 48.4, SZ], [SX + 13, 48.4, SZ - 1.27], [cx - 2.5, 48, SZ - 1.27]], d: 1.1, color: 'wireWhite', cross: '0,25', step: 255, name: 'Litze Reed 0,25 mm² weiß' });
    norm.wire(asm, { points: [[SX - 11, 48.4, SZ], [SX - 13, 47.5, SZ + 3.6], [SX + 10, 47.5, SZ + 3.6], [cx - 6, 47.6, SZ + 1.27], [cx - 2.5, 48, SZ + 1.27]], d: 1.1, color: 'wireWhite', cross: '0,25', step: 255, name: 'Litze Reed 0,25 mm² weiß' });
    portOf('elec.reed', [cx + 3.9, 48, SZ], [1, 0, 0], 2, 'elec');
  }

  // =============================================================== Wassertank
  const TANKUP = 150; // Explode des Tanks nach oben
  {
    const prof = [[0, 0], [TRC, 0, 2.5], [TRC, TH - 20, 4], [TRC - 3, TH - 10, 3], [TRC - 3, TH, 0.4], [TRC - 5, TH, 0.4], [TRC - 5, TH - 10.6, 3], [TRC - 2, TH - 20.6, 4], [TRC - 2, 2, 1.5], [0, 2]];
    const body = at(kit.rectLathe(TW, TD, TRC, prof, { cornerSegments: 8 }), TX, TY0, TZ);
    // Füllstandsskala (Relief, Frontfläche z = TZ + TD/2)
    const zf = TZ + TD / 2 - 0.05, segs = [];
    const yOf = (l) => 2 + (l * 1e6) / AIN;
    for (let l = 0.25; l < 1.66; l += 0.25) segs.push([-22, yOf(l), l % 0.5 < 1e-6 ? -12 : -17, yOf(l)]);
    const marks = [['MAX', 1.65], ['MIN', 0.2], ['1,5', 1.5], ['1,0', 1.0], ['0,5', 0.5]];
    for (const [t, l] of marks) {
      if (t === 'MAX' || t === 'MIN') segs.push([-24, yOf(l), -10, yOf(l)]);
      const ts = textSegs(t, 4.4);
      for (const s of ts.segs) segs.push([s[0] - 7, s[1] + yOf(l) - 2.2, s[2] - 7, s[3] + yOf(l) - 2.2]);
    }
    const lit = textSegs('l', 4.4);
    for (const s of lit.segs) segs.push([s[0] + 6, s[1] + yOf(1.65) + 6, s[2] + 6, s[3] + yOf(1.65) + 6]);
    segs.push([-17, yOf(0.2), -17, yOf(1.65)]); // senkrechte Skalenlinie
    const scale = at(relief(segs, 0.8, 0.6), TX, TY0, zf);
    // Standfläche: Bodenrippen (Kufen) und Ventilaufnahme-Ring
    const runners = [-1, 1].map((s) => rb(3, 2, TD - 24, 0.8).translate(TX + s * 20, TY0 - 0.6, TZ));
    const vring = at(kit.ring(12, 10.3, 2.4, { segments: 32 }), VX, FLOOR - 0.2, VZ);
    // Schraubdome für den Griff (innen, Frontwand)
    const gdomes = [-15, 15].map((dx) => onZ(kit.ring(3, 1.2, 3, { segments: 20 }), TZ + TD / 2 - 2, -1, TX + dx, TY0 + TH - 26));
    P({ number: '201', name: 'Wassertank 1,8 l', material: 'SAN', spec: `${TW} × ${TH} × ${TD}, Wand 2,0, R${TRC}, schräge Schulter, Füllskala MIN/0,5/1,0/1,5/MAX erhaben, Nutzvolumen ≈ ${(LMAX * AIN / 1e6).toFixed(2).replace('.', ',')} l`, mesh: kit.mergeParts([body, scale, ...runners, vring, ...gdomes]), mat: 'san', step: 260, explode: [0, TANKUP, 0], cap: false });
  }
  // Bodenventil
  P({ number: '208', name: 'Tankventil-Körper', material: 'POM', spec: 'Ø14 × 26, Ventilsitz Ø6, Stutzen Ø12 mit O-Ring-Nut, Flansch Ø20', mesh: at(kit.lathe([[3, -10, 0.2], [6, -10, 0.6], [6, -6.4], [5.1, -6.4], [5.1, -3.6], [6, -3.6], [6, 2], [10, 2, 0.4], [10, 4, 0.8], [7, 4, 0.5], [7, 16, 0.4], [4.5, 16, 0.3], [4.5, -6], [3, -7.5]], { segments: 32, closed: true }), VX, TY0, VZ), mat: 'plasticWhite', step: 261, explode: [0, TANKUP - 40, 0] });
  norm.oring(asm, { id: 10, cs: 1.8, at: [VX, TY0 - 5, VZ], dir: [0, 1, 0], step: 261.5, explode: [0, TANKUP - 52, 0] });
  const plunger = P({ number: '250', name: 'Ventilstößel', material: 'POM', spec: 'Stange Ø2,8 × 16,5, Teller Ø8,4, Hub 2,5 (offen bei eingesetztem Tank)', mesh: at(kit.lathe([[0, 49.5], [1.4, 49.5, 0.3], [1.4, 52.5], [4.2, 52.5, 0.3], [4.2, 54, 0.3], [1.4, 54], [1.4, 66, 0.4], [0, 66]], { segments: 28 }), VX, 0, VZ), mat: 'plasticWhite', step: 262, explode: [0, TANKUP - 25, 0] });
  norm.oring(asm, { id: 4.5, cs: 1.5, at: [VX, 51.75, VZ], dir: [0, 1, 0], step: 262.5, explode: [0, TANKUP - 32, 0] });
  norm.spring(asm, { dOuter: 8, dWire: 0.5, length: 16, turns: 7, at: [VX, 54, VZ], dir: [0, 1, 0], step: 263, explode: [0, TANKUP - 5, 0] });
  P({ number: '252', name: 'Federteller Tankventil', material: 'POM', spec: 'Ø8,9 × 2, Führung Ø3,2, 3 Durchflussfenster', mesh: kit.mergeParts([at(kit.ring(4.45, 1.6, 2, { segments: 28 }), VX, 70, VZ), ...[0, 120, 240].map((a) => rb(1.2, 0.8, 1.6, 0.2).translate(VX + Math.cos(a * DEG) * 4.4, 71.6, VZ + Math.sin(a * DEG) * 4.4))]), mat: 'plasticWhite', step: 264, explode: [0, TANKUP + 10, 0] });
  // Filterhalter
  P({
    number: '221', name: 'Wasserfilter-Halter', material: 'PP', spec: 'Ø34 × 15, Bajonett-Aufnahme 2 Nocken, Einrastkante, Boden mit Durchfluss Ø20,4',
    mesh: kit.mergeParts([at(kit.lathe([[10.2, 0], [17, 0, 0.6], [17, 15, 0.6], [14.5, 15, 0.4], [14.5, 3], [10.2, 3]], { segments: 40, closed: true }), VX, FLOOR + 2, VZ), ...[90, 270].map((a) => rb(1.4, 2, 5, 0.3).translate(VX + Math.cos(a * DEG) * 13.9, FLOOR + 12, VZ + Math.sin(a * DEG) * 13.9).rotateY(0))]),
    mat: 'plasticWhite', step: 265, explode: [0, TANKUP + 25, 0],
  });

  // Schwimmer-Führungsrohr (Käfig mit Endanschlag) – Stäbe dienen als Führungsschiene
  {
    const r0 = at(kit.lathe([[14.5, 0], [17.5, 0, 0.4], [17.5, 1.2, 0.3], [16, 1.6], [16, 4, 0.4], [14.5, 4, 0.4]], { segments: 32, closed: true }), SX, FLOOR, SZ);
    const r1 = at(kit.ring(16, 14.5, 2, { segments: 32 }), SX, FLOOR + 55, SZ);
    const r2 = at(kit.lathe([[11, 106], [16, 106, 0.3], [16, 110, 0.5], [11, 110, 0.4]], { segments: 32, closed: true }), SX, FLOOR, SZ);
    const bars = [45, 135, 225, 315].map((a) => ({ geo: rb(1.5, 104, 4, 0.5), pos: [SX + Math.cos(a * DEG) * 15.25, FLOOR + 55, SZ + Math.sin(a * DEG) * 15.25], rot: [0, -a, 0] }));
    P({ number: '220', name: 'Schwimmer-Führungsrohr mit Schiene', material: 'PA66', spec: 'Ø32 × 110, 4 Führungsstäbe 1,5 × 4, Endanschlag Ø22, Rastfuß', mesh: kit.mergeParts([r0, r1, r2, ...bars]), mat: 'plasticWhite', step: 266, explode: [0, TANKUP + 40, 0] });
  }
  // Schwimmer (bewegt) + Magnet
  const floatG = registry.group(asm, { name: 'Schwimmer', pos: [SX, FLOOR + 3, SZ] });
  const floatPart = (() => {
    const outer = kit.lathe([[0, 0], [12.5, 0, 4], [12.5, 35, 4], [0, 35]], { segments: 36 });
    const inner = kit.lathe([[0, -16.3], [11.3, -16.3, 3], [11.3, 16.3, 3], [0, 16.3]], { segments: 36 });
    const cav = invert(inner).translate(0, 17.5, 0);
    const pocket = kit.ring(3.8, 3.05, 3.2, { segments: 20 }).translate(0, 1.2, 0);
    const lugs = [0, 180].map((a) => ({ geo: rb(1.8, 14, 3, 0.5), pos: [Math.cos(a * DEG) * 13.3, 17.5, Math.sin(a * DEG) * 13.3], rot: [0, -a, 0] }));
    return P({ number: '205', name: 'Schwimmer', material: 'PP', spec: 'Ø25 × 35, Wand 1,2, hohl, Magnettasche Ø6, 2 Führungsnasen', mesh: kit.mergeParts([outer, cav, pocket, ...lugs]), mat: 'plasticOrange', parent: floatG, step: 267, explode: [0, TANKUP + 110, 0] });
  })();
  P({ number: '206', name: 'Magnet Schwimmer', material: 'NdFeB', spec: 'Ø6 × 3, N35, vernickelt, eingeklebt', mesh: kit.cylinder(3, 3, { chamfer: 0.2, segments: 24 }).translate(0, 1.2, 0), mat: 'chrome', parent: floatPart, step: 267.5, explode: [0, -12, 0] });

  // Filterpatrone
  const FY = FLOOR + 4;
  {
    const ring0 = at(kit.lathe([[11.2, 0, 0.3], [14, 0, 0.5], [14, 2.4], [12.5, 2.4], [12.5, 5.6], [14, 5.6], [14, 11, 0.5], [11.2, 11]], { segments: 32, closed: true }), VX, FY, VZ);
    const ring1 = at(kit.lathe([[12.5, 37], [14, 37, 0.5], [14, 50, 0.4], [12.5, 50]], { segments: 32, closed: true }), VX, FY, VZ);
    const ribs = Array.from({ length: 16 }, (_, i) => ({ geo: kit.box(1.4, 26.5, 1.3), pos: [VX + Math.cos((i * 22.5) * DEG) * 13.3, FY + 24, VZ + Math.sin((i * 22.5) * DEG) * 13.3], rot: [0, -i * 22.5, 0] }));
    const lugs = [0, 180].map((a) => ({ geo: rb(1.2, 2, 5, 0.3), pos: [VX + Math.cos(a * DEG) * 14.4, FY + 1.2, VZ + Math.sin(a * DEG) * 14.4], rot: [0, -a, 0] }));
    // Einsetzmarke (Pfeil) über dem Datumsring
    const arrow = kit.xform(relief([[0, 0, 0, 3], [0, 0, -1.2, 1.3], [0, 0, 1.2, 1.3]], 0.5, 0.3), { pos: [VX, FY + 47.6, VZ + 13.95], rot: [0, 0, 180] });
    P({ number: '204', name: 'Filterpatrone (Gehäuse)', material: 'PP', spec: 'Ø28 × 55, Wand 1,5, 16 Schlitze, Bajonett 2 Nocken, O-Ring-Nut 25 × 2,5', mesh: kit.mergeParts([ring0, ring1, ...ribs, ...lugs, arrow]), mat: 'plasticWhite', step: 269, explode: [0, TANKUP + 75, 0] });
  }
  P({ number: '256', name: 'Filterfüllung Ionentauscher/Aktivkohle', material: 'Ionenharz', spec: 'Ø25 × 48, Harzkugeln + Aktivkohle, Vlies oben/unten', mesh: at(kit.cylinder(12.45, 48, { fillet: 1, segments: 36 }), VX, FY + 1.5, VZ), mat: mat.color(0x6a4524, { rough: 0.85, label: 'Ionenharz' }), step: 268, explode: [0, TANKUP + 75, 0], mass: 22 });
  norm.oring(asm, { id: 25, cs: 2.5, at: [VX, FY + 4, VZ], dir: [0, 1, 0], step: 270, explode: [0, TANKUP + 60, 0] });
  {
    const ring = at(kit.lathe([[14.02, 41], [15.2, 41, 0.3], [15.2, 47, 0.3], [14.02, 47]], { segments: 40, closed: true }), VX, FY, VZ);
    const items = [];
    for (let m = 1; m <= 12; m++) {
      const a = (m - 1) * 30;
      const t = textSegs(String(m), 2.2);
      const g = relief(t.segs, 0.35, 0.3, -t.width / 2, -1.1);
      items.push({ geo: g, pos: [VX + Math.sin(a * DEG) * 15.15, FY + 44.6, VZ + Math.cos(a * DEG) * 15.15], rot: [0, a, 0] });
      items.push({ geo: kit.box(0.4, 1, 0.3), pos: [VX + Math.sin((a + 15) * DEG) * 15.25, FY + 44, VZ + Math.cos((a + 15) * DEG) * 15.25], rot: [0, a + 15, 0] });
    }
    P({ number: '254', name: 'Datumsring Filterwechsel', material: 'PP', spec: 'Ø30,4 × 6, Monate 1–12 erhaben, drehbar mit Rastung', mesh: kit.mergeParts([ring, ...items]), mat: 'plasticBlue', step: 271, explode: [0, TANKUP + 90, 0] });
  }
  {
    const cap = at(kit.lathe([[0, 0], [14.2, 0, 0.4], [14.2, 3, 1.5], [10, 5, 1], [0, 5]], { segments: 32 }), VX, FY + 50, VZ);
    const bow = kit.tube(Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return [VX - Math.cos(a) * 9, FY + 54.2 + Math.sin(a) * 7, VZ]; }), 1.6, { radial: 12 });
    const grip = kit.knurl(6, 2, { pitch: 1, type: 'straight' });
    P({ number: '255', name: 'Filterkappe mit Griffbügel', material: 'PP', spec: 'Ø28,4 × 5, Bügel Ø3,2 Spannweite 18', mesh: kit.mergeParts([cap, bow, at(grip, VX, FY + 54.5, VZ)]), mat: 'plasticBlue', step: 272, explode: [0, TANKUP + 100, 0] });
  }

  // Tankgriff (Frontseite oben) mit Griffmulde, 2 Rastnasen, 2 Schrauben von innen
  {
    const gy = TY0 + TH - 50, gz = TZ + TD / 2;
    const prof = [[0, 0], [3, 0, 0.8], [7, 4, 3], [15, 6, 4], [21, 4, 3], [24, 0.5, 1], [25, 3, 1], [25, 36, 4], [19, 40, 3], [0, 40]];
    const g = kit.xform(ex(prof, 50, { bevel: 0.8 }), { pos: [TX + 25, gy, gz], rot: [0, -90, 0] });
    const noses = [-16, 16].map((dx) => rb(6, 2, 3, 0.4).translate(TX + dx, gy + 38, gz - 1));
    const riffel = [];
    for (let i = 0; i < 7; i++) riffel.push(rb(44, 0.8, 0.6, 0.2).translate(TX, gy + 12 + i * 3.4, gz + 25.2));
    P({ number: '203', name: 'Tankgriff', material: 'ABS', spec: '50 × 40 × 25 Ausladung, Griffmulde 22 mm tief, Riffelung, 2 Rastnasen', mesh: kit.mergeParts([g, ...noses, ...riffel]), mat: 'plasticDark', step: 274, explode: [0, TANKUP, 40] });
    for (const dx of [-15, 15]) norm.tappingScrew(asm, { size: 'ST2.9x9.5', at: [TX + dx, TY0 + TH - 26, gz - 5], dir: [0, 0, 1], step: 274.5, explode: [0, TANKUP, -14] });
  }
  // Tankdeckel: Schürze + Deckplatte mit Einfüllöffnung, Dichtlippe, Einfüllklappe mit Scharnier
  const LY0 = TY0 + TH - 10;
  const flapZ = TZ + TD / 2 - 12 - 29; // Mitte Öffnung
  {
    const skirt = at(kit.rectLathe(TW, TD, TRC, [[5.3, 0, 0.4], [8, 0, 0.8], [8, 14.5], [5.3, 14.5]], { closed: true, cornerSegments: 8 }), TX, LY0, TZ);
    const ledge = at(kit.rectLathe(TW, TD, TRC, [[3, 12], [5.4, 12], [5.4, 14.5], [3, 14.5]], { closed: true, cornerSegments: 8 }), TX, LY0, TZ);
    const sh = kit.roundedRectShape(TW, TD, TRC);
    sh.holes.push(kit.roundedRectShape(40, 58, 4, 0, -(flapZ - TZ)));
    const panel = at(ex(sh, 3, { bevel: 1, axis: 'y' }), TX, LY0 + 14, TZ);
    const hz = flapZ - 29.6;
    const knuckles = [-1, 1].map((s) => onX(kit.cylinder(2.5, 8, { fillet: 0.5, segments: 20 }), TX + s * 12 - (s > 0 ? 0 : 8), LY0 + 16.5, hz));
    const latch = [-1, 1].map((s) => rb(1.2, 3, 10, 0.4).translate(TX + s * 24.4, LY0 + 3, TZ));
    P({ number: '202', name: 'Tankdeckel', material: 'ABS', spec: `${TW} × 17,5 × ${TD}, Wand 2,7, Einfüllöffnung 40 × 58, Scharnieraugen, 2 Rastnasen`, mesh: kit.mergeParts([skirt, ledge, panel, ...knuckles, ...latch]), mat: 'plasticDark', step: 277, explode: [0, TANKUP + 150, 0] });
  }
  P({ number: '258', name: 'Dichtlippe Tankdeckel', material: 'VMQ', spec: 'Lippenprofil 2,8 × 2,6, umlaufend 46 × 150', mesh: kit.sweep([[-1.4, 0], [1.4, 0], [0.5, -2.6, 0.2], [-0.5, -2.6, 0.2]], rrPath(TW - 2 * TRC + 8, TD - 2 * TRC + 8, 4, LY0 + 12, TX, TZ), { closed: true, up: [0, 1, 0], segments: 110 }), mat: 'siliconeRed', step: 276, explode: [0, TANKUP + 130, 0] });
  {
    const hz = flapZ - 29.6;
    const flap = at(ex(kit.roundedRectShape(39.2, 57.2, 3.6), 3, { bevel: 0.8, axis: 'y' }), TX, LY0 + 14, flapZ);
    const kn = onX(kit.cylinder(2.5, 15, { fillet: 0.5, segments: 20 }), TX - 7.5, LY0 + 16.5, hz);
    const lip = rb(16, 1.6, 3, 0.7).translate(TX, LY0 + 17.4, flapZ + 26.5);
    const t = textSegs('MAX', 3);
    const grooves = [0, 1, 2].map((i) => rb(20, 0.6, 0.8, 0.25).translate(TX, LY0 + 17.2, flapZ + 18 - i * 2));
    P({ number: '257', name: 'Einfüllklappe', material: 'ABS', spec: '39 × 57 × 3, Scharnierauge Ø5, Griffleiste, Riffelung', mesh: kit.mergeParts([flap, kn, lip, ...grooves]), mat: 'plasticDark', step: 278, explode: [0, TANKUP + 175, 0] });
    void t;
    norm.dowel(asm, { d: 2, length: 34, at: [TX, LY0 + 16.5, hz], dir: [1, 0, 0], step: 278.5, name: 'Scharnierstift ISO 8734 2 × 34', explode: [40, TANKUP + 175, 0] });
  }

  // Wasserfüllung (Anzeige, skaliert mit tankLevel)
  const water = P({ number: '259', name: 'Wasserfüllung (Anzeige)', material: 'Wasser', spec: 'Füllhöhe 0–217 mm', mesh: kit.rectLathe(TW - 4.1, TD - 4.1, TRC - 2.05, [[0, 0], [TRC - 2.05, 0], [TRC - 2.05, 1], [0, 1]], { cornerSegments: 6 }), mat: 'water', pos: [TX, FLOOR, TZ], step: 280, explode: [0, TANKUP, 0], pickable: false, cap: false, castShadow: false, mass: 0 });

  // ---------------------------------------------------------------- Animation
  let level = -1, turbAng = 0, vib = 0;
  const setLevel = (l) => {
    l = clamp(l, 0, 1);
    if (Math.abs(l - level) < 1e-4) return;
    level = l;
    const h = l * LMAX;
    water.object.visible = h > 0.4;
    water.object.scale.y = Math.max(0.01, h);
    // Schwimmer: ca. 10 mm Eintauchtiefe, zwischen Fußring und Endanschlag
    floatG.position.y = clamp(FLOOR + h - 10, FLOOR + 3, FLOOR + 106 - 35);
  };
  setLevel(0.75);

  return {
    ports,
    update(state, dt) {
      dt = Number.isFinite(dt) ? Math.min(dt, 0.1) : 0;
      setLevel(state.tankLevel ?? 0.75);
      // Turbine: ca. 2 Umdrehungen je ml (visuell begrenzt)
      const flow = Math.max(0, state.pumpFlow || 0);
      turbAng = (turbAng + Math.min(flow * 2, 12) * 2 * Math.PI * dt) % (2 * Math.PI);
      turbine.object.rotation.y = turbAng;
      // Anker: Vibration (Darstellung verlangsamt, 50 Hz wären unsichtbar)
      let dz = 0;
      if (state.pumpOn) { vib = (vib + dt * 2 * Math.PI * 11) % (2 * Math.PI); dz = Math.sin(vib) * 1.4; }
      anchor.object.position.z = dz;
      springRear.setLength(10 + dz);
      springFront.setLength(5 - dz);
      // OPV-Teller hebt bei Überdruck-Abfluss
      const lift = clamp((state.opvFlow || 0) / 2, 0, 1) * 1.6;
      teller.object.position.y = lift;
      opvSpring.setLength(OSPR - lift);
    },
  };
}
