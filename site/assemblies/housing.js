// Brühwerk 2 — Gehäuse (housing, Teilenummern 100–199, order 10)
// Chassis aus verzinktem Stahlblech, Bodenwanne, Füße, Seitenschalen, Rückwand mit Lüftungsgitter,
// Deckel mit Edelstahl-Tassenwärmer, Servicetür rechts (Scharnier + Magnet), Frontrahmen mit Brühnische.
// Alle Maße mm, Welt: Ursprung Bodenmitte, +X rechts, +Y oben, +Z vorne.
//
// Höhenlagen (y):  Füße 0…10 · Bodenwanne 6…30 · Bodenrahmen 12…13,5 · Seitenschalen/Rückwand 30…340 · Deckel 340…345
// Seitenwangen x = ±(116…117,5) liegen direkt innen an den Schalen (6-mm-Innenrand der Hülle).
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

const DEG = Math.PI / 180;

// ---------------------------------------------------------------- 2D-Hilfen (Ebenenkoordinaten a, b)
const rr = (a0, a1, b0, b1, r = 0) => [[a0, b0, r], [a1, b0, r], [a1, b1, r], [a0, b1, r]];
const circ = (a, b, r, n = 20) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [a + Math.cos(t) * r, b + Math.sin(t) * r]; });
/** Langloch (Stadion), Länge len entlang a (vertical: entlang b) */
function slotP(a, b, len, w, vertical = false, n = 6) {
  const r = w / 2, l = Math.max(0.05, len / 2 - r), pts = [];
  for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (i / n) * Math.PI; pts.push([l + Math.cos(t) * r, Math.sin(t) * r]); }
  for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + (i / n) * Math.PI; pts.push([-l + Math.cos(t) * r, Math.sin(t) * r]); }
  return pts.map(([x, y]) => (vertical ? [a + y, b + x] : [a + x, b + y]));
}
const mapYZ = (p) => [-p[0], p[1], p[2] || 0]; // (z, y) → Shape (−z, y)
const mapXZ = (p) => [p[0], -p[1], p[2] || 0]; // (x, z) → Shape (x, −z)
const shapeOf = (outer, holes, map) => kit.polyShape(outer.map(map), holes.map((h) => h.map(map)));

/** Platte in der YZ-Ebene: Kontur in (z, y), Dicke t in +X ab x0 */
function plateYZ(outer, holes, x0, t, o = {}) {
  const g = kit.extrude(shapeOf(outer, holes, mapYZ), t, { bevel: o.bevel ?? 0.6, bevelSegments: o.seg ?? 2 });
  g.rotateY(Math.PI / 2); g.translate(x0, 0, 0);
  return g;
}
/** Platte in der XY-Ebene: Kontur in (x, y), Dicke t in +Z ab z0 */
function plateXY(outer, holes, z0, t, o = {}) {
  const g = kit.extrude(kit.polyShape(outer, holes), t, { bevel: o.bevel ?? 0.6, bevelSegments: o.seg ?? 2 });
  g.translate(0, 0, z0);
  return g;
}
/** Platte in der XZ-Ebene: Kontur in (x, z), Dicke t in +Y ab y0 */
function plateXZ(outer, holes, y0, t, o = {}) {
  const g = kit.extrude(shapeOf(outer, holes, mapXZ), t, { bevel: o.bevel ?? 0.6, bevelSegments: o.seg ?? 2, axis: 'y' });
  g.translate(0, y0, 0);
  return g;
}
/** Quader über Grenzen, leicht verrundet */
function bx(x0, x1, y0, y1, z0, z1, r = 0.3) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  return kit.roundedBox(w, h, d, Math.min(r, w / 2.1, h / 2.1, d / 2.1), { segments: 1 }).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
/** Hohlzylinder ohne Fillets (Durchzug-Kragen, Dome), Achse +Y, 0..h */
const sleeve = (ro, ri, h, seg = 16) => kit.lathe([[ri, 0], [ro, 0], [ro, h], [ri, h]], { segments: seg, closed: true });
/** Geometrie entlang Achse ausrichten: lokales +Y → dir */
function along(geo, dir, pos) {
  const q = kit.alignY(dir);
  geo.applyQuaternion(q);
  if (pos) geo.translate(pos[0], pos[1], pos[2]);
  return geo;
}
/** Blechprofil (Mittellinie in Shape-Ebene) als Shape-Extrusion entlang Y (Höhe h ab y0); Punkte in (x, z) */
function profileY(points, t, y0, h, o = {}) {
  const sh = kit.thickPolyline(points.map(mapXZ), t);
  const g = kit.extrude(sh, h, { bevel: o.bevel ?? 0.6, bevelSegments: o.seg ?? 2, axis: 'y' });
  g.translate(0, y0, 0);
  return g;
}
const mirrorX = (g) => kit.mirror(g, 'x');

export function build(ctx) {
  const viewer = ctx && ctx.viewer;
  const asm = registry.assembly('housing', { name: 'Gehäuse & Chassis', number: '100', explode: [0, -0.15, 0], order: 10 });
  const P = (o) => registry.part(asm, o);

  // ================================================================ 102 Bodenwanne (ABS)
  {
    // Boden y 6…8,5 mit Fußtöpfen und Aquastop-Mulde, Wände y 6…30, vorne offen (Schale/Trester)
    // vorne endet der Boden bei z 209,5 hinter der Schalen-Frontblende (z 210…214), Wände bei z 212 hinter dem Einschubrahmen 128
    const floor = plateXZ(rr(-117.5, 117.5, -212.5, 209.5, 3), [
      ...[[-95, -190], [95, -190], [-95, 190], [95, 190]].map(([x, z]) => circ(x, z, 14.5, 28)),
      circ(-85, -170, 20, 32),
    ], 6, 2.5, { bevel: 0.6 });
    const walls = profileY([[-118.75, 212], [-118.75, -213.75, 3], [118.75, -213.75, 3], [118.75, 212]], 2.5, 6, 24, { bevel: 1.0 });
    const pocket = kit.lathe([[5.2, 10], [14.5, 10], [14.5, 6], [16, 6], [16, 12, 0.5], [5.2, 12]], { segments: 28, closed: true });
    const pockets = [[-95, -190], [95, -190], [-95, 190], [95, 190]].map(([x, z]) => pocket.clone().translate(x, 0, z));
    // Aquastop-Mulde (Ø40, 5 mm tiefer) mit zwei Elektroden-Aufnahmen
    const mulde = kit.lathe([[0, 3.5], [21.5, 3.5, 2], [21.5, 8.5], [20, 8.5], [20, 6, 1.5], [0, 6]], { segments: 32 }).translate(-85, 0, -170);
    const elec = [-8, 8].map((dx) => sleeve(2.5, 1.1, 4.5, 12).translate(-85 + dx, 6, -170));
    // Versteifungsrippen h 3,5 (tragen den Bodenrahmen), Rippen der Ablaufrinne
    const ribs = [];
    for (const x of [30, 75]) ribs.push(bx(x - 0.75, x + 0.75, 8.5, 12, -205, 205));
    ribs.push(bx(-105.75, -104.25, 8.5, 12, -140, 170), bx(104.25, 105.75, 8.5, 12, -170, 170));
    for (const z of [0, 75, 150]) ribs.push(bx(-114, 114, 8.5, 12, z - 0.75, z + 0.75));
    // Ablaufrinne: Kanal zwischen zwei Rippen von vorne-mitte zur Mulde, mit Gefälle-Stufen
    const rin = [[-14, -45], [-40, -95], [-72, -152]];
    for (const off of [-6, 6]) {
      const pts = rin.map(([x, z], i) => [x + off * 0.9, z - off * 0.45 * (i ? 1 : 0)]);
      ribs.push(profileY(pts, 1.4, 8.5, 3.0, { bevel: 0.3, seg: 1 }));
    }
    for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4; const x = -14 + (-72 + 14) * t, z = -45 + (-152 + 45) * t; ribs.push(bx(x - 4, x + 4, 8.5, 8.9, z - 0.6, z + 0.6, 0.2)); }
    P({ number: '102', name: 'Bodenwanne', material: 'ABS', spec: '240 × 430 × 24, Wand 2,5; Ablaufrinne, Aquastop-Mulde Ø40, 4 Fußtöpfe, Rippen h 3,5', mesh: kit.mergeParts([floor, walls, ...pockets, mulde, ...elec, ...ribs]), mat: 'plasticDark', explode: [0, -50, 0], step: 100 });
  }

  // ================================================================ 109 Füße + 120 Stahleinlagen + Gewindestifte
  const FEET = [[-95, -190], [95, -190], [-95, 190], [95, 190]];
  {
    const prof = [[0, 0.6], [4.5, 0.6], [5, 0], [7.5, 0], [8, 0.6], [9, 0.6], [9.5, 0], [12.5, 0, 0.8], [14, 1.6, 1], [14, 8.6, 1.2], [12.8, 10, 0.6], [9, 10], [9, 7.5], [0, 7.5]];
    const foot = kit.lathe(prof, { segments: 36 });
    P({ number: '109', name: 'Gerätefuß (4×)', material: 'TPE', spec: 'Ø28 × 10, TPE Shore 60, Rillen-Lauffläche, Tasche für Stahleinlage', mesh: kit.instance(foot, FEET.map(([x, z]) => ({ pos: [x, 0, z] })), mat.rubber), explode: [0, -90, 0], step: 101 });
    const ins = kit.lathe([[2.6, 7.5], [8.9, 7.5, 0.3], [8.9, 10, 0.3], [2.6, 10]], { segments: 28, closed: true });
    P({ number: '120', name: 'Stahleinlage Fuß (4×)', material: 'DC01 verzinkt', spec: 'Ø17,8 × 2,5, Bohrung M6 (Einpressgewinde), einvulkanisiert', mesh: kit.instance(ins, FEET.map(([x, z]) => ({ pos: [x, 0, z] })), mat.steelZinc), explode: [0, -75, 0], step: 101 });
    for (const [x, z] of FEET) norm.setScrew(asm, { size: 'M6x12', at: [x, 13.5, z], dir: [0, -1, 0], step: 101.5, explode: [0, -60, 0] });
  }

  // ================================================================ 101 Bodenrahmen (DC01 verzinkt 1,5)
  const M4D = (x, z) => sleeve(3.1, 1.65, 2.5, 16).translate(x, 9.5, z); // Durchzug M4 nach unten
  const SW_BOT = [-190, -120, -55];
  const STRUT_BOT = [-90, -20, 30];
  {
    const holes = [];
    for (const [x, z] of FEET) holes.push(circ(x, z, 2.5, 16));
    for (const s of [-1, 1]) for (const z of SW_BOT) holes.push(circ(s * 110, z, 1.65, 12));
    for (const x of STRUT_BOT) holes.push(circ(x, -200, 1.65, 12));
    holes.push(circ(12, -50, 1.3, 10), circ(28, -50, 1.3, 10), circ(56, -180, 1.65, 12), circ(10, -130, 8.2, 28));
    // Langlöcher im Bereich unter der Schale (Ablauf / Gewichtsreduktion), Rasterbohrungen Ø4,5 hinten
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) holes.push(slotP(-66 + i * 44, 30 + j * 42, 30, 8));
    for (let i = 0; i < 6; i++) holes.push(circ(-20 + i * 20, -100, 2.25, 12));
    const plate = plateXZ(rr(-116, 116, -212, 208, 4), holes, 12, 1.5, { bevel: 0.3, seg: 1 });
    const parts = [plate];
    // Abkantungen nach unten (Steifigkeit), Biegeradius als Fase; vorne bei z 208 (hinter der Schalen-Frontblende)
    parts.push(bx(-116, -114.5, 9, 12.6, -212, 208, 0.5), bx(114.5, 116, 9, 12.6, -212, 208, 0.5));
    parts.push(bx(-114.5, 114.5, 9, 12.6, 206.5, 208, 0.5), bx(-114.5, 114.5, 9, 12.6, -212, -210.5, 0.5));
    // Sicken (nach oben, 1,5 hoch) im hinteren Bereich
    for (const x of [-85, 45, 88]) parts.push(kit.roundedBox(8, 3, 120, 1.4, { segments: 2 }).translate(x, 13.5, -120));
    parts.push(kit.roundedBox(150, 3, 8, 1.4, { segments: 2 }).translate(-20, 13.5, -165));
    // Durchzüge mit Gewinde (M6 Füße, M4 Wangen/Streben/Erdung)
    for (const [x, z] of FEET) parts.push(sleeve(4.6, 2.5, 2.5, 20).translate(x, 9.5, z));
    for (const s of [-1, 1]) for (const z of SW_BOT) parts.push(M4D(s * 110, z));
    for (const x of STRUT_BOT) parts.push(M4D(x, -200));
    parts.push(M4D(56, -180));
    P({ number: '101', name: 'Bodenrahmen', material: 'DC01 verzinkt', spec: '232 × 420 × 1,5, Abkantung 3,5, 4 Sicken, 13 Durchzüge M4/M6 (Gewinde geformt), Langlöcher 30 × 8', mesh: kit.mergeParts(parts), mat: 'steelZinc', explode: [0, -20, 0], step: 102 });
    // Kabeldurchführung, Erdungsbolzen
    norm.rubberMount(asm, { type: 'grommet', d: 20, h: 6, sheet: 1.5, bore: 12, at: [10, 12.75, -130], dir: [0, 1, 0], step: 102.5 });
    norm.screwSet(asm, { size: 'M4x6', at: [56, 13.5, -180], dir: [0, -1, 0], step: 102.5 });
  }

  // ================================================================ 113/114 Seitenwangen
  const HOOKS_TOP = [-120, -20, 80];       // z, y = 322
  const HOOKS_REAR = [[-193, 270]];        // z, y
  const HOOKS_FRONT = [[190, 120], [190, 240]];
  const MILK = [190, 150];                 // z, y Milchschlauch-Durchführung rechts
  const TOP_SCREWS = [-197, -167];          // z der Strebenverschraubung auf der Wange
  function wange(s) {
    const x0 = s > 0 ? 116 : -117.5;
    const holes = [rr(-185, 175, 35, 305, 10)];
    const hk = (z, y) => rr(z - 6.5, z + 6.5, y - 3.5, y + 3.5, 1);
    for (const z of HOOKS_TOP) holes.push(hk(z, 322));
    for (const [z, y] of [...HOOKS_REAR, ...HOOKS_FRONT]) holes.push(hk(z, y));
    for (let z = -175; z <= 165; z += 20) holes.push(circ(z, 24, 2.25, 12));
    for (const y of [60, 110, 160, 210]) holes.push(slotP(-193, y, 20, 6, true));
    holes.push(slotP(190, 200, 22, 6, true));
    if (s > 0) holes.push(circ(MILK[0], MILK[1], 10, 28));
    const parts = [plateYZ(rr(-201, 205, 13.5, 333.5, 3), holes, x0, 1.5, { bevel: 0.3, seg: 1 })];
    // obere Abkantung (Auflage Querstreben) mit Durchzügen, untere Abkantung hinten
    const xi = s > 0 ? [104, 116.2] : [-116.2, -104];
    parts.push(plateXZ(rr(xi[0], xi[1], -201, 145, 1.5), [], 332, 1.5, { bevel: 0.3, seg: 1 }));
    for (const z of TOP_SCREWS) parts.push(sleeve(3.1, 1.65, 3, 16).translate(s * 110, 329, z));
    parts.push(plateXZ(rr(xi[0], xi[1], -201, -42, 1.5), [], 13.5, 1.5, { bevel: 0.3, seg: 1 }));
    // vordere Laschen (Frontrahmen-Verschraubung)
    const lx = s > 0 ? [96, 116.2] : [-116.2, -96];
    for (const y of [120, 240]) parts.push(plateXY(rr(lx[0], lx[1], y - 10, y + 10, 2), [circ(s * 100, y, 1.6, 12)], 203.5, 1.5, { bevel: 0.3, seg: 1 }));
    return kit.mergeParts(parts);
  }
  P({ number: '113', name: 'Seitenwange links', material: 'DC01 verzinkt', spec: 'Blech 1,5, 406 × 320, Fenster 360 × 270 R10, Abkantungen oben/unten, Rastschlitze 13 × 7, Raster Ø4,5, Langlöcher 20 × 6', mesh: wange(-1), mat: 'steelZinc', explode: [-60, 0, 0], step: 104 });
  P({ number: '114', name: 'Seitenwange rechts', material: 'DC01 verzinkt', spec: 'wie 113 gespiegelt, Durchführung Ø20 Milchschlauch', mesh: wange(1), mat: 'steelZinc', explode: [60, 0, 0], step: 104 });
  for (const s of [-1, 1]) for (const z of SW_BOT) norm.screwSet(asm, { size: 'M4x6', at: [s * 110, 15, z], dir: [0, -1, 0], step: 104.5 });

  // ================================================================ 115–117 Querstreben
  {
    // 115 hinten unten: L 26,5 × 22 × 1,5 (Steg z −212,5…−211, Schenkel auf Bodenrahmen)
    const l1 = kit.bentSheet([[211.75, 40], [211.75, 14.25, 2], [190, 14.25]], 1.5, 214);
    l1.rotateY(Math.PI / 2); l1.translate(-107, 0, 0);
    const d1 = [-90, -20, 45].map((x) => along(sleeve(3.1, 1.65, 3, 16), [0, 0, 1], [x, 35, -211]));
    P({ number: '115', name: 'Querstrebe hinten unten', material: 'DC01 verzinkt', spec: 'L-Profil 26,5 × 22 × 1,5, L 214, 3 Durchzüge M4 (Rückwand)', mesh: kit.mergeParts([l1, ...d1]), mat: 'steelZinc', explode: [0, 0, -50], step: 106 });
    for (const x of STRUT_BOT) norm.screwSet(asm, { size: 'M4x6', at: [x, 15, -200], dir: [0, -1, 0], step: 106.5 });

    // 116 hinten oben: L 39 × 28 × 1,5, Auflage-Laschen auf Seitenwangen, Durchzüge Deckel + Rückwand
    const l2 = kit.bentSheet([[211.75, 296], [211.75, 334.25, 2], [183, 334.25]], 1.5, 214);
    l2.rotateY(Math.PI / 2); l2.translate(-107, 0, 0);
    const p2 = [l2];
    for (const s of [-1, 1]) p2.push(plateXZ(rr(s > 0 ? 107.5 : -116, s > 0 ? 116 : -107.5, -209.5, -183, 1.5), [], 333.5, 1.5, { bevel: 0.3, seg: 1 }));
    for (const x of [-90, 0, 90]) p2.push(along(sleeve(3.1, 1.65, 3, 16), [0, 0, 1], [x, 315, -211]));
    for (const x of [-20, 25, 70]) p2.push(sleeve(3.1, 1.65, 3, 16).translate(x, 330.5, -195));
    P({ number: '116', name: 'Querstrebe hinten oben', material: 'DC01 verzinkt', spec: 'L-Profil 39 × 28 × 1,5, L 232 mit Auflagelaschen, 6 Durchzüge M4', mesh: kit.mergeParts(p2), mat: 'steelZinc', explode: [0, 60, -20], step: 106 });

    // 117 Mitte oben: U-Profil 22 × 9 × 1,5 (nach unten offen) hinter dem Tankschacht
    const u = kit.bentSheet([[178, 326], [178, 334.25, 2], [156, 334.25, 2], [156, 326]], 1.5, 206);
    u.rotateY(Math.PI / 2); u.translate(-103, 0, 0);
    const p3 = [u];
    for (const s of [-1, 1]) p3.push(plateXZ(rr(s > 0 ? 102 : -116, s > 0 ? 116 : -102, -178.75, -155.25, 1.5), [], 333.5, 1.5, { bevel: 0.3, seg: 1 }));
    for (const x of [-20, 25, 70]) p3.push(sleeve(3.1, 1.65, 3, 16).translate(x, 330.5, -167));
    P({ number: '117', name: 'Querstrebe Mitte oben', material: 'DC01 verzinkt', spec: 'U-Profil 22 × 9 × 1,5, L 232, 3 Durchzüge M4 (Deckel), hinter dem Tankschacht', mesh: kit.mergeParts(p3), mat: 'steelZinc', explode: [0, 70, 0], step: 106 });
    for (const s of [-1, 1]) for (const z of TOP_SCREWS) norm.screw(asm, { iso: 'ISO 14581', size: 'M4x8', at: [s * 110, 335, z], dir: [0, -1, 0], step: 106.5, explode: [0, 80, 0] });
  }

  // ================================================================ 127 Ablauftrichter (drain.tray)
  {
    const body = kit.lathe([[6.5, 62], [8, 60.5, 0.8], [8, 92], [5, 99, 1], [4.2, 100], [3, 101], [3, 104], [3.6, 105.5], [3, 107], [3, 110, 0.3], [2, 110], [2, 101], [6.5, 92]], { segments: 28, closed: true });
    const bottom = kit.cylinder(8, 2, { fillet: 0.8, segments: 28 }).translate(0, 59, 0);
    const spout = kit.hose([[0, 66, 0], [0, 66, 10], [0, 59, 12]], 4.5, 3, { bend: 4, radial: 18 });
    const legs = [-1, 1].map((s) => bx(s * 8 - 2, s * 8 + 2, 13.5, 60, -4, 4, 0.6));
    const foot = plateXZ(rr(-12, 12, -6, 6, 2), [circ(-8, 0, 1.6, 10), circ(8, 0, 1.6, 10)], 13.5, 2, { bevel: 0.4 });
    const g = kit.mergeParts([body, bottom, spout, ...legs, foot]).translate(20, 0, -50);
    P({ number: '127', name: 'Ablauftrichter', material: 'PP', spec: 'Ø16 × 50, Wand 1,5, Schlauchtülle Ø6 mit Wulst, Auslauf Ø9 zur Abtropfschale, 2 Füße', mesh: g, mat: 'plasticNatural', explode: [0, 40, 30], step: 108 });
    for (const x of [12, 28]) norm.tappingScrew(asm, { size: 'ST2.9x6.5', at: [x, 15.5, -50], dir: [0, -1, 0], step: 108.5 });
    registry.port('drain.tray', [20, 110, -50], { dir: [0, 1, 0], d: 6, kind: 'water' });
  }

  // ================================================================ 105 Rückwand + 111 Lüftungsgitter
  const SHELL_DOMES = { '-1': [40, 175, 310], '1': [262, 310] };
  {
    const C14 = rr(73, 103, 41, 63, 1.5), SW = rr(73, 103, 75, 97, 1.5), GRID = rr(-92, 92, 205, 255, 3);
    const wall = plateXY(rr(-120, 120, 30, 340, 1.5), [C14, SW, GRID], -215, 2.5, { bevel: 1.2 });
    const parts = [wall];
    for (const x of [-80, -40, 0, 40]) parts.push(bx(x - 0.75, x + 0.75, 45, 200, -212.6, -208.5));
    parts.push(bx(-100, 56, 190, 191.5, -212.6, -209.5));
    // Kragen um Gerätebuchse/Schalter (Stützrahmen)
    for (const r of [[73, 103, 41, 63], [73, 103, 75, 97]]) {
      parts.push(bx(r[0] - 2, r[1] + 2, r[2] - 2, r[2], -212.6, -211), bx(r[0] - 2, r[1] + 2, r[3], r[3] + 2, -212.6, -211));
    }
    P({ number: '105', name: 'Rückwand', material: 'ABS', spec: '240 × 310 × 2,5, Ausschnitte 30 × 22 (Kaltgerätebuchse, Netzschalter), Gitterausschnitt 184 × 50, Rippen', mesh: kit.mergeParts(parts), mat: 'plasticBlack', explode: [0, 0, -120], step: 110 });
    // Lüftungsgitter: Schlitze 3 × 20, Steg 1,5, Flansch hinter der Rückwand, 4 Rasthaken
    const sl = [];
    for (const y of [218.5, 241.5]) for (let i = 0; i < 39; i++) sl.push(slotP(-85.5 + i * 4.5, y, 20, 3, true, 4));
    const face = plateXY(rr(-91.5, 91.5, 205.5, 254.5, 2.5), sl, -215, 2.5, { bevel: 0.3, seg: 1 });
    const flange = plateXY(rr(-96, 96, 200.5, 259.5, 3), [rr(-91.5, 91.5, 205.5, 254.5, 2.5)], -212.5, 1.2, { bevel: 0.2, seg: 1 });
    const hooks = [];
    for (const x of [-60, 60]) for (const y of [200.5, 259.5]) hooks.push(bx(x - 5, x + 5, y - (y < 230 ? 1.5 : 0), y + (y < 230 ? 0 : 1.5), -212.5, -209.6, 0.4));
    P({ number: '111', name: 'Lüftungsgitter Rückwand', material: 'ABS', spec: '183 × 49 × 2,5, 78 Schlitze 3 × 20, Steg 1,5, Flansch 192 × 59, 4 Rasthaken', mesh: kit.mergeParts([face, flange, ...hooks]), mat: 'plasticDark', explode: [0, 0, -160], step: 111 });
    for (const x of [-90, 0, 90]) norm.screw(asm, { iso: 'ISO 14581', size: 'M4x8', at: [x, 315, -215], dir: [0, 0, 1], step: 110.5, explode: [0, 0, -140] });
    for (const x of [-90, -20, 45]) norm.screw(asm, { iso: 'ISO 14581', size: 'M4x8', at: [x, 35, -215], dir: [0, 0, 1], step: 110.5, explode: [0, 0, -140] });
    for (const s of [-1, 1]) for (const y of SHELL_DOMES[s]) norm.screw(asm, { iso: 'ISO 14581', size: 'M3x10', at: [s * 112, y, -215], dir: [0, 0, 1], step: 112.5, explode: [0, 0, -140] });
  }

  // ================================================================ 103/104 Seitenschalen (ABS 2,5)
  const DOOR = { z0: -115, z1: 165, y0: 45, y1: 295, r: 10 };
  const AX = [115.5, -116]; // Scharnierachse (x, z)
  const MAG = [230, 154];   // Haftmagnet (y, z)
  function shell(s) {
    const xo = s > 0 ? 117.5 : -120;   // Wand x0 (Dicke +2,5)
    const xin = s > 0 ? 117.5 : -117.5; // Innenfläche
    const holes = [];
    for (const y of [95, 150]) for (let i = 0; i < 6; i++) holes.push(slotP(-178 + i * 9.5, y, 40, 6, true));
    if (s > 0) { holes.push(rr(DOOR.z0, DOOR.z1, DOOR.y0, DOOR.y1, DOOR.r)); holes.push(circ(MILK[0], MILK[1], 8, 28)); }
    const parts = [plateYZ(rr(-206, 210, 30, 340, 0.5), holes, xo, 2.5, { bevel: 0.8 })];
    // hintere Ecke R3 + Innenflansch (hinter der Rückwand), vordere Ecke R4
    const rear = profileY([[118.75, -205], [118.75, -211.25, 2.5], [108, -211.25]], 2.5, 30, 310, { bevel: 0.8 });
    const front = profileY([[118.75, 209], [118.75, 213.75, 2.75], [116, 213.75]], 2.5, 30, 310, { bevel: 0.8 });
    parts.push(s > 0 ? rear : mirrorX(rear), s > 0 ? front : mirrorX(front));
    const X = (x) => s * x; // Spiegelhilfe (x positiv gedacht)
    const box = (x0, x1, y0, y1, z0, z1, r) => (s > 0 ? bx(x0, x1, y0, y1, z0, z1, r) : bx(-x1, -x0, y0, y1, z0, z1, r));
    // Schraubdome hinten (Rückwand-Verschraubung M3), mit Stützrippen
    for (const y of SHELL_DOMES[s]) {
      parts.push(along(sleeve(4, 1.3, 8, 18), [0, 0, 1], [X(112), y, -210]));
      parts.push(box(115.6, 117.5, y - 0.6, y + 0.6, -210, -203.5), box(110.5, 113.5, y + 3.6, y + 5, -210, -204));
    }
    // Innenrippen (2 mm hoch) im Fensterbereich der Seitenwange
    if (s < 0) {
      for (const y of [120, 230]) parts.push(box(115.5, 117.6, y - 0.75, y + 0.75, -120, 170));
      for (const z of [-100, 0, 100]) parts.push(box(115.5, 117.6, 40, 300, z - 0.75, z + 0.75));
      for (const y of [72, 122.5, 173]) parts.push(box(115.5, 117.6, y - 0.75, y + 0.75, -183, -125));
    } else {
      for (const y of [72, 122.5, 173, 260]) parts.push(box(115.5, 117.6, y - 0.75, y + 0.75, -183, -125.5));
    }
    // Rastnasen 12 × 6 (durch Schlitze der Seitenwange, Haken hinter dem Blech)
    const hook = (z, y) => { parts.push(box(115.8, 117.6, y - 3, y + 1, z - 6, z + 6, 0.3), box(114, 116, y - 1, y + 5, z - 6, z + 6, 0.5)); };
    for (const z of HOOKS_TOP) hook(z, 322);
    for (const [z, y] of [...HOOKS_REAR, ...HOOKS_FRONT]) hook(z, y);
    if (s > 0) {
      // Türfalz (Anschlagrahmen) 1,5 mm, 10 mm breit, Scharnierlager (Knöchel) mit Stegen
      parts.push(plateYZ(rr(DOOR.z0 - 8, DOOR.z1 + 8, DOOR.y0 - 8, DOOR.y1 + 8, 14), [rr(DOOR.z0 + 2, DOOR.z1 - 2, DOOR.y0 + 2, DOOR.y1 - 2, 8)], 116, 1.5, { bevel: 0.3, seg: 1 }));
      for (const [y0, y1] of [[50, 59.6], [75.4, 85], [255, 264.6], [280.4, 290]]) {
        parts.push(kit.cylinder(2, y1 - y0, { segments: 16, chamfer: 0.3 }).translate(AX[0], y0, AX[1]));
        parts.push(bx(114.6, 116.5, y0, y1, -122, -117.2, 0.3));
      }
      // Magnethalter (Topf) auf Konsole hinter der Dichtung, Anbindung an den Falz
      parts.push(kit.lathe([[3.1, 0], [4.6, 0], [4.6, 3.5, 0.4], [3.1, 3.5]], { segments: 20, closed: true }).rotateZ(Math.PI / 2).translate(117.5, MAG[0], MAG[1]));
      parts.push(bx(112.5, 114.1, MAG[0] - 6, MAG[0] + 6, MAG[1] - 4, 172, 0.4), bx(112.5, 116.1, MAG[0] - 6, MAG[0] + 6, 164, 172, 0.4));
      // Milchschlauch-Kragen
      parts.push(along(sleeve(10, 8, 3.5, 28), [-1, 0, 0], [117.6, MILK[1], MILK[0]]));
    }
    return kit.mergeParts(parts);
  }
  P({ number: '103', name: 'Seitenschale links', material: 'ABS', spec: '430 × 310 × 2,5, Lüftungsschlitze 12 × (40 × 6), 6 Rastnasen 12 × 6, 3 Schraubdome Ø8, Innenrippen', mesh: shell(-1), mat: 'plasticSilver', explode: [-140, 0, 0], step: 112 });
  P({ number: '104', name: 'Seitenschale rechts', material: 'ABS', spec: 'Spiegel zu 103, Ausschnitt Servicetür 280 × 250 R10 mit Türfalz, Scharnierlager, Milchschlauchdurchführung Ø16', mesh: shell(1), mat: 'plasticSilver', explode: [140, 0, 0], step: 112 });

  // Scharnierachsen + Rastlaschen, Haftmagnet (statisch an der Schale)
  {
    const pin = kit.cylinder(1, 37, { chamfer: 0.2, segments: 12 });
    P({ number: '123', name: 'Scharnierachse (2×)', material: '1.4305', spec: 'Ø2 h9 × 37, Fasen 0,2', mesh: kit.instance(pin, [{ pos: [AX[0], 49.5, AX[1]] }, { pos: [AX[0], 254.5, AX[1]] }], mat.steelPolished), explode: [0, -30, 0], step: 116.5 });
    const clip = kit.extrude(kit.polyShape([[-2.6, -2.6, 0.8], [2.6, -2.6, 0.8], [2.6, 2.6, 0.8], [-2.6, 2.6, 0.8]], [circ(0, 0, 0.95, 12)]), 1.2, { bevel: 0.2, axis: 'y' });
    const cpos = [48.3, 86.5, 253.3, 291.5].map((y) => ({ pos: [AX[0], y, AX[1]] }));
    P({ number: '124', name: 'Achs-Rastlasche (4×)', material: 'POM', spec: '5,2 × 5,2 × 1,2, Klemmbohrung Ø1,9', mesh: kit.instance(clip, cpos, mat.plasticWhite), explode: [0, -15, 0], step: 116.6 });
    const mag = kit.cylinder(3, 2.5, { chamfer: 0.2, segments: 20 }).rotateZ(Math.PI / 2).translate(117, MAG[0], MAG[1]);
    P({ number: '125', name: 'Haftmagnet Servicetür', material: 'NdFeB', spec: 'Ø6 × 2,5, N42, axial magnetisiert, im Topf eingeklebt', mesh: mag, mat: 'chrome', explode: [30, 0, 0], step: 112.6 });
  }

  // ================================================================ 112 Türdichtung (EPDM, statisch am Falz)
  P({ number: '112', name: 'Dichtung Servicetür', material: 'EPDM', spec: `Profil 4 × 3, Umfang ${Math.round(2 * (DOOR.z1 - DOOR.z0 + DOOR.y1 - DOOR.y0 - 24))} mm, Shore 50`, mesh: plateYZ(rr(DOOR.z0 + 2, DOOR.z1 - 2, DOOR.y0 + 2, DOOR.y1 - 2, 8), [rr(DOOR.z0 + 6, DOOR.z1 - 6, DOOR.y0 + 6, DOOR.y1 - 6, 6)], 114.5, 3, { bevel: 0.8 }), mat: 'rubberEPDM', explode: [40, 0, 0], step: 115 });

  // ================================================================ 108 Servicetür (bewegliche Gruppe)
  const doorGroup = registry.group(asm, { name: 'Servicetür (Scharnier)', pos: [AX[0], 0, AX[1]] });
  {
    const g = 0.8;
    const panel = plateYZ(rr(DOOR.z0 + g, DOOR.z1 - g, DOOR.y0 + g, DOOR.y1 - g, DOOR.r - g), [rr(143, 157, 140, 200, 6.8)], 117.5, 2.5, { bevel: 0.9 });
    const parts = [panel];
    // Griffmulde (Tasche 15 × 60 × 3,5) hinter dem Durchbruch
    const pocket = kit.rectLathe(17.4, 63.4, 8.4, [[0, 3.6], [8.4, 3.6, 1], [8.4, 0], [6.9, 0], [6.9, 2.1, 0.8], [0, 2.1]], { cornerSegments: 6 });
    const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)).setPosition(117.6, 170, 150);
    pocket.applyMatrix4(M);
    parts.push(pocket);
    // Versteifungsrippen innen
    for (const y of [110, 230]) parts.push(bx(115.5, 117.6, y - 0.75, y + 0.75, -100, 138));
    for (const z of [-40, 60]) parts.push(bx(115.5, 117.6, 60, 280, z - 0.75, z + 0.75));
    // Scharnierknöchel (Tür) mit Stegen
    for (const [y0, y1] of [[60, 75], [265, 280]]) {
      parts.push(kit.cylinder(2, y1 - y0, { segments: 16, chamfer: 0.3 }).translate(AX[0], y0, AX[1]));
      parts.push(bx(114.6, 117.6, y0, y1, -115.2, -113.2, 0.3));
    }
    const geo = kit.mergeParts(parts).translate(-AX[0], 0, -AX[1]);
    P({ number: '108', name: 'Servicetür rechts', material: 'ABS', spec: '278 × 248 × 2,5 R9, Griffmulde 15 × 60, Scharnierknöchel Ø4 (Achse Ø2), Rippen, Magnetverschluss', mesh: geo, mat: 'plasticSilver', parent: doorGroup, explode: [90, 0, 0], step: 116 });
    // Haftblech (Gegenstück zum Magneten), eingeklebt
    P({ number: '126', name: 'Haftblech Servicetür', material: 'DC01 verzinkt', spec: '12 × 9 × 0,5, eingeklebt', mesh: bx(117.0, 117.5, MAG[0] - 6, MAG[0] + 6, MAG[1] - 5, MAG[1] + 4, 0.15).translate(-AX[0], 0, -AX[1]), mat: 'steelZinc', parent: doorGroup, explode: [70, 0, 0], step: 116.2 });
  }

  // ================================================================ 118 Frontrahmen + 119 Nischen-Rückwand
  const NX = 55, NY0 = 90.6, NY1 = 252.5, NZ = 130;
  {
    const outline = [[-116, 92], [-NX, 92], [-NX, NY1, 6], [NX, NY1, 6], [NX, 92], [116, 92], [116, 268, 4], [-116, 268, 4]];
    const plate = plateXY(outline, [], 212.5, 2.5, { bevel: 0.9 });
    const inner = [];
    for (const s of [-1, 1]) {
      // Nischenwangen reichen bis y 90,6 – darunter setzen die Wangen des Schaleneinsatzes (front 845) bündig fort
      inner.push(plateYZ(rr(NZ, 212.6, NY0, NY1 + 2.5, 0), [], s > 0 ? NX - 2.5 : -NX, 2.5, { bevel: 0.5 }));
      // Dome für ST 2,9 von hinten + Rippen
      for (const y of [120, 240]) inner.push(along(sleeve(4, 1.2, 7.5, 18), [0, 0, 1], [s * 100, y, 205]));
      for (const x of [70, 88, 108]) inner.push(bx(s * x - 0.6, s * x + 0.6, 95, 265, 205.5, 212.6));
      inner.push(bx(s > 0 ? 58 : -114, s > 0 ? 114 : -58, 180 - 0.6, 180 + 0.6, 205.5, 212.6));
    }
    inner.push(plateXZ(rr(-NX, NX, NZ, 212.6, 0), [], NY1, 2.5, { bevel: 0.5 }));
    // Tropfkante vorne an der Nischendecke
    inner.push(bx(-NX + 2.5, NX - 2.5, NY1 - 1.5, NY1, 208, 210, 0.4));
    P({ number: '118', name: 'Frontrahmen mit Brühnische', material: 'ABS', spec: '232 × 176 × 2,5; Nische 110 × 163 × 82, Aussparungen Bedienfeld (oben), Schale/Trester (unten), 4 Dome', mesh: [{ geo: plate, mat: 'plasticGloss' }, { geo: kit.mergeParts(inner), mat: 'plasticBlack' }], explode: [0, 0, 140], step: 114 });
    for (const s of [-1, 1]) for (const y of [120, 240]) norm.tappingScrew(asm, { size: 'ST2.9x9.5', at: [s * 100, y, 203.5], dir: [0, 0, 1], step: 114.5, explode: [0, 0, -30] });

    // 119 Nischen-Rückwand mit Auslauf-Schlitz, Seitenflanschen, Rippen
    // Schlitz 24 × 138 für die Führungsschiene (front 810, x ±12, y 110…239,5) und die Dampfleitung (oben, y ≈ 245);
    // Kragen 3,6 tief schließt den Spalt bis zur Schienen-Grundplatte (z 134), oben Bürstendichtung 131
    const SL = rr(-12, 12, 111, 249, 4);
    const rw = plateXY(rr(-NX + 2.5, NX - 2.5, NY0, NY1, 2), [SL], NZ - 2.5, 2.5, { bevel: 0.6 });
    const rp = [rw, plateXY(rr(-13.4, 13.4, 109.6, 250.4, 5.4), [SL], NZ - 0.2, 3.8, { bevel: 0.3, seg: 1 })];
    for (const s of [-1, 1]) {
      rp.push(plateYZ(rr(NZ, NZ + 10, 100, 240, 2), [], s > 0 ? NX - 4 : -NX + 2.5, 1.5, { bevel: 0.3, seg: 1 }));
      for (const x of [30, 45]) rp.push(bx(s * x - 0.6, s * x + 0.6, 95, 250, 122, NZ - 2.4));
    }
    rp.push(bx(-50, 50, 170 - 0.6, 170 + 0.6, 122, NZ - 2.4));
    P({ number: '119', name: 'Rückwand Brühnische', material: 'ABS', spec: '105 × 162 × 2,5, Schlitz 24 × 138 mit Kragen 3,6 (dicht zur Führungsschiene 810), Durchlass Dampfleitung mit Bürstendichtung 131, Rippen', mesh: kit.mergeParts(rp), mat: 'plasticDark', explode: [0, 0, 90], step: 113 });
    for (const s of [-1, 1]) for (const y of [120, 220]) norm.tappingScrew(asm, { size: 'ST2.2x4.5', at: [s * (NX - 4), y, NZ + 5], dir: [s, 0, 0], step: 113.5 });
    // 131 Bürstendichtung im Schlitz oberhalb der Führungsschiene (Durchlass Dampfleitung zwischen den Bürsten)
    {
      const brush = [];
      for (const [x0, x1] of [[-12, 0.2], [4.6, 12]]) {
        brush.push(bx(x0, x1, 239.8, 249, NZ - 2.6, NZ - 1.2, 0.3));                 // Halteprofil (Alu)
        for (let x = x0 + 0.6; x < x1 - 0.3; x += 0.9) brush.push(bx(x - 0.2, x + 0.2, 240.2, 248.6, NZ - 1.2, NZ + 1.8, 0.1)); // Borstenreihen
      }
      P({ number: '131', name: 'Bürstendichtung Auslaufschlitz', material: 'PA6', spec: 'Borsten PA6 Ø0,15 auf Halteprofil, 2 Segmente 12,2 + 7,4 × 9,2, Durchlass 4,4 für PTFE-Dampfleitung', mesh: kit.mergeParts(brush), mat: 'plasticBlack', explode: [0, 0, 60], step: 113.6 });
    }

    // 128 Einschubrahmen Schale/Trester: seitliche Rahmenschenkel (z 212,5…215 bündig mit Frontrahmen) von der
    // Bodenwanne bis zur Frontrahmen-Unterkante, Öffnung 226 × 86 mit Radius R9 oben, Führungskragen nach hinten und
    // Abdeckleiste hinter der Fuge über der Schalenblende (y 87,5…92, außerhalb der Nische). Öffnung ≥ Blende/Behälter.
    const RO = 113, RR = 9, RY = 92 - RR;        // Öffnung x ±113, oben R9 (Mittelpunkt x ±104, y 83)
    const legPts = [[RO, 6], [120, 6, 1.5], [120, 30], [116, 30], [116, 92], [RO - RR, 92]];
    for (let i = 1; i < 8; i++) { const a = Math.PI / 2 - (i / 8) * (Math.PI / 2); legPts.push([RO - RR + Math.cos(a) * RR, RY + Math.sin(a) * RR]); }
    legPts.push([RO, RY]);
    const legR = [plateXY(legPts, [], 212.5, 2.5, { bevel: 0.6 })];
    legR.push(bx(RO, RO + 1.5, 6, RY, 200, 212.6, 0.4));                  // Führungskragen (seitlich, 1 mm Spiel zur Blende)
    legR.push(bx(NX + 0.5, RO + 1.5, 87.5, 92, 205.5, 209.5, 0.4));       // Abdeckleiste hinter der Blendenfuge (Blende z 210…214)
    legR.push(bx(RO + 1.5, 116, 87.5, 92, 205.5, 212.6, 0.4));
    for (const y of [20, 50, 75]) legR.push(bx(RO + 1.5, 116.2, y - 0.6, y + 0.6, 204, 212.6, 0.3)); // Stützrippen zur Wange
    const legRG = kit.mergeParts(legR);
    // Fugensteg zwischen Schalenblende (bis x 55,75) und Trester-Blende (ab x 57,25): deckt die senkrechte Fuge der beiden
    // getrennten Einschübe ab (x 55,3…57,7 zwischen Nischenwange 845 und Tresterbehälter 814), oben in die Abdeckleiste
    // übergehend; unten vor der Bodenrahmen-Abkantung (z 206,5…208) nur flach.
    const MUL = [55.3, 57.7];
    const mullion = [
      bx(MUL[0], MUL[1], 13.6, 92, 200, 209.5, 0.4),
      bx(MUL[0], MUL[1], 8.6, 13.6, 208.2, 209.5, 0.3),
      bx(MUL[0] - 0.8, MUL[1] + 0.8, 13.6, 15.2, 196, 206.2, 0.3),        // Fuß auf dem Bodenrahmen
    ];
    P({ number: '128', name: 'Einschubrahmen Abtropfschale/Trester', material: 'ABS', spec: '2 Rahmenschenkel 7/3 × 86 × 2,5, Öffnung 226 × 86 R9 (≥ Blenden 168 + 55 × 84,5), Fugensteg 2,4 × 83 zwischen Schalen- und Trester-Einschub, Führungskragen 12,5 tief, Abdeckleiste 58 × 4,5 je Seite hinter der Blendenfuge, Rippen', mesh: kit.mergeParts([legRG, mirrorX(legRG), ...mullion]), mat: 'plasticGloss', explode: [0, -20, 130], step: 114.2 });

    // 129 Schachtrückwand (hinter dem Tresterbehälter): schließt den Einschubschacht nach hinten; Höhe folgt den
    // Nachbarn (links unter Wasser-Dock/Tank bis y 52, Mitte bis y 88, rechts unter Brühgruppen-Halteplatte bis y 57).
    // 2 Durchbrüche Ø11 mit Tüllen für die Leitungen zur Kontaktleiste (front 834).
    const SW_Z = -38, CAB = [[-54.2, 30.5], [-22.4, 30.5]];
    const swOut = [[-113, 13.6, 1], [113, 13.6, 1], [113, 57, 2], [8, 57, 1.5], [8, 90.5], [-56, 90.5], [-56, 52, 1.5], [-113, 52, 2]];
    const sw = [plateXY(swOut, CAB.map(([x, y]) => circ(x, y, 5.5, 24)), SW_Z, 1.2, { bevel: 0.3, seg: 1 })];
    for (const x of [-100, -30, 40, 100]) sw.push(bx(x - 6, x + 6, 13.6, 15, SW_Z - 6, SW_Z + 0.2, 0.3)); // Schraublaschen auf Bodenrahmen
    for (const x of [-95, -75, 50, 90]) sw.push(bx(x - 0.6, x + 0.6, 15, 50, SW_Z - 1.4, SW_Z + 0.2, 0.3)); // Rippen hinten (flach, Leitungen dahinter)
    P({ number: '129', name: 'Schachtrückwand Schaleneinschub', material: 'ABS', spec: 'Wand 1,2, 226 × 77 (gestuft), 4 Schraublaschen, Rippen, 2 Kabeldurchbrüche Ø11', mesh: kit.mergeParts(sw), mat: 'plasticBlack', explode: [0, 40, -60], step: 108.2 });

    // 132 Schachtdecke links/Mitte + Abschlusswand vor dem Tankschacht: deckt den Einschubschacht oben ab, soweit dort
    // keine Brühgruppe sitzt (x ≤ 9,5; rechts bildet die Halteplatte/Unterseite der entnehmbaren Brühgruppe die Decke)
    const ceil = plateXZ([[-113, 11.5, 2], [-57.5, 11.5], [-57.5, SW_Z, 1], [9.5, SW_Z, 1], [9.5, NZ - 2.8, 1], [-NX - 0.5, NZ - 2.8], [-NX - 0.5, 205, 1], [-113, 205, 2]], [], NY0, 1.2, { bevel: 0.3, seg: 1 });
    const tankWall = plateXY(rr(-113, -57.5, 15.2, NY0, 1), [], 11.5, 1.2, { bevel: 0.3, seg: 1 });
    const cr = [ceil, tankWall];
    for (const z of [40, 100, 160]) cr.push(bx(-112, -58, NY0 - 1.4, NY0 + 0.2, z - 0.6, z + 0.6, 0.3)); // Rippen unten (sichtseitig glatt oben)
    P({ number: '132', name: 'Schachtdecke mit Tankschacht-Abschluss', material: 'ABS', spec: 'Decke 1,2 (L-förmig 122 × 243), Abschlusswand 55,5 × 75 vor dem Wassertank, Rippen, eingehängt in Frontrahmen und Schachtrückwand', mesh: kit.mergeParts(cr), mat: 'plasticBlack', explode: [0, 60, 40], step: 108.6 });
    for (const x of [-100, -30, 40, 100]) norm.tappingScrew(asm, { size: 'ST2.9x6.5', at: [x, 15, SW_Z - 3], dir: [0, -1, 0], step: 108.3 });
    const tul = kit.lathe([[2.4, -1.4], [7, -1.4, 0.5], [7, -0.2], [5.5, -0.2], [5.5, 1.4], [7, 1.4], [7, 2.6, 0.5], [2.4, 2.6]], { segments: 24, closed: true });
    tul.rotateX(Math.PI / 2);
    P({ number: '130', name: 'Kabeltülle Schachtrückwand (2×)', material: 'TPE', spec: 'Ø14 × 4, Nut für Wand 1,2, Durchlass Ø4,8 (2 Litzen), Shore 60', mesh: kit.instance(tul, CAB.map(([x, y]) => ({ pos: [x, y, SW_Z + 0.6] })), mat.rubber), explode: [0, 0, 25], step: 108.4 });
  }

  // ================================================================ 106 Deckel + 110 Clips + Tassenwärmer
  const REC = { x0: -44, x1: 92, z0: -200, z1: -68 };
  const LID_SCREWS = [];
  for (const z of [-195, -167]) for (const x of [-20, 25, 70]) LID_SCREWS.push([x, z]);
  {
    const holes = [
      circ(6, 95, 56, 64),                              // Bohnenbehälter Ø112
      circ(39, 12, 21, 36),                             // Pulverschacht-Deckel Ø42
      rr(-116, -56, -152, 14, 8),                       // Wassertank-Schacht 60 × 166 (Tank x −113…−59, z −148…10)
      rr(REC.x0, REC.x1, REC.z0, REC.z1, 4),            // Tassenwärmer
    ];
    const slab = plateXZ(rr(-120, 120, -215, 215, 8), holes, 340, 5, { bevel: 2.2, seg: 3 });
    const parts = [slab];
    // Schachtkragen Wassertank
    parts.push(kit.rectLathe(60, 166, 8, [[8, 332, 0.4], [9.5, 332, 0.4], [9.5, 340.2], [8, 340.2]], { cornerSegments: 6 }).translate(-86, 0, -69));
    // Tassenwärmer-Mulde (Boden 2,5) mit Durchbrüchen
    parts.push(kit.rectLathe(REC.x1 - REC.x0, REC.z1 - REC.z0, 4, [[0, 335], [6.5, 335, 1], [6.5, 340.2], [4, 340.2], [4, 337.5, 0.8], [0, 337.5]], { cornerSegments: 6 }).translate((REC.x0 + REC.x1) / 2, 0, (REC.z0 + REC.z1) / 2));
    // Unterseitige Rippen
    parts.push(bx(107.4, 108.6, 335.2, 340.2, -205, 145), bx(-108.6, -107.4, 335.2, 340.2, -205, -158), bx(-108.6, -107.4, 335.2, 340.2, 20, 145));
    parts.push(bx(-52, 116, 335.2, 340.2, -63.6, -62.4));
    P({ number: '106', name: 'Deckel', material: 'ABS', spec: '240 × 430 × 5, Kanten R2,2; Ausschnitte Bohnenbehälter Ø112 und Pulverschacht Ø42, Tankschacht 60 × 166 mit Kragen, Tassenwärmer-Mulde 136 × 132, Rippen', mesh: kit.mergeParts(parts), mat: 'plasticGloss', explode: [0, 160, 0], step: 118 });

    // 110 Halteclips (POM) – rasten unter die obere Abkantung der Seitenwangen
    const clipR = kit.mergeParts([bx(96, 104, 329.5, 340.2, -15, 15, 1), kit.extrude(kit.polyShape([[103.5, 329.5], [107, 329.5], [107, 330.3], [103.5, 331.8]]), 30, { bevel: 0.2 }).translate(0, 0, -15)]);
    const clipL = mirrorX(clipR);
    const tr = [];
    for (const z of [-130, -20, 110]) tr.push({ pos: [0, 0, z] });
    P({ number: '110', name: 'Deckel-Halteclip rechts (3×)', material: 'POM', spec: '30 × 9 × 8, Rastnase 3 mm, Eingriff unter Wangen-Abkantung', mesh: kit.instance(clipR, tr, mat.plasticWhite), explode: [0, 140, 0], step: 117 });
    P({ number: '110', name: 'Deckel-Halteclip links (3×)', material: 'POM', spec: '30 × 9 × 8, Rastnase 3 mm, Eingriff unter Wangen-Abkantung', mesh: kit.instance(clipL, [40, 85, 128].map((z) => ({ pos: [0, 0, z] })), mat.plasticWhite), explode: [0, 140, 0], step: 117 });
    for (const [x, z] of LID_SCREWS) norm.screw(asm, { iso: 'ISO 14583', size: 'M4x8', at: [x, 337.5, z], dir: [0, -1, 0], step: 118.5, explode: [0, 180, 0] });

    // 122 Abstandshalter, 121 Heizfolie, 107 Tassenwärmerplatte
    const PL = { x0: REC.x0 + 2, x1: REC.x1 - 2, z0: REC.z0 + 2, z1: REC.z1 - 2 };
    const SP = [[PL.x0 + 6, PL.z0 + 6], [PL.x1 - 6, PL.z0 + 6], [PL.x0 + 6, PL.z1 - 6], [PL.x1 - 6, PL.z1 - 6]];
    P({ number: '122', name: 'Abstandshalter Tassenwärmer (4×)', material: 'PA66', spec: 'Ø8 / Ø4,8 × 5,5, wärmeisolierend', mesh: kit.instance(sleeve(4, 2.4, 5.5, 20), SP.map(([x, z]) => ({ pos: [x, 337.5, z] })), mat.plasticBeige), explode: [0, 175, 0], step: 119 });
    for (const [x, z] of SP) norm.tappingScrew(asm, { size: 'ST2.9x8', at: [x, 335, z], dir: [0, 1, 0], step: 119.5, explode: [0, 150, 0] });
    const foil = kit.mergeParts([bx(PL.x0 + 14, PL.x1 - 14, 342.55, 342.95, PL.z0 + 14, PL.z1 - 14, 0.15), bx(PL.x1 - 14.1, PL.x1 - 8, 342.55, 342.95, -156, -144, 0.15)]);
    P({ number: '121', name: 'Heizfolie Tassenwärmer', material: 'Silikon', spec: '24 V / 50 W, 104 × 100 × 0,4, selbstklebend, Anschlusslitzen 0,5 mm²', mesh: foil, mat: 'siliconeRed', explode: [0, 190, 0], step: 120 });
    const bead = (i) => plateXZ(rr(PL.x0 + i, PL.x1 - i, PL.z0 + i, PL.z1 - i, 6), [rr(PL.x0 + i + 2.5, PL.x1 - i - 2.5, PL.z0 + i + 2.5, PL.z1 - i - 2.5, 4)], 344.2, 0.5, { bevel: 0.22, seg: 2 });
    const plate = kit.mergeParts([
      plateXZ(rr(PL.x0, PL.x1, PL.z0, PL.z1, 4), [], 343, 1.2, { bevel: 0.4 }),
      bead(9), bead(22),
      ...SP.map(([x, z]) => sleeve(2.2, 1.2, 1.6, 14).translate(x, 341.4, z)),
    ]);
    P({ number: '107', name: 'Tassenwärmerplatte', material: '1.4301', spec: `${PL.x1 - PL.x0} × ${PL.z1 - PL.z0} × 1,2 gebürstet, 2 umlaufende Versteifungssicken 2,5 × 0,5, 4 Durchzüge ST2,9`, mesh: plate, mat: 'steelBrushed', explode: [0, 220, 0], step: 121 });
    // Anschlusslitzen der Heizfolie nach unten (Übergabe an Elektronik)
    const wx = PL.x1 - 9, wz = -150;
    const W = [[wx - 1.2, 342.4, wz - 1.2], [wx + 1.5, 339, wz - 1.2], [wx + 1.5, 334, wz - 1.2], [wx + 1.5, 326, wz - 1.2]];
    norm.wire(asm, { points: W, d: 1.6, color: 'wireRed', cross: '0,5', step: 120.5, explode: [0, 190, 0] });
    norm.wire(asm, { points: W.map((p) => [p[0], p[1], p[2] + 2.4]), d: 1.6, color: 'wireBlack', cross: '0,5', step: 120.5, explode: [0, 190, 0] });
    norm.cableTie(asm, { d: 4, width: 2.5, at: [wx + 1.5, 330, wz], dir: [0, 1, 0], spin: 90, step: 120.6 });
    registry.port('elec.cupwarmer', [wx + 1.5, 326, wz], { dir: [0, -1, 0], d: 4, kind: 'elec' });
  }
  registry.port('elec.ground', [56, 18, -180], { dir: [0, 1, 0], d: 4, kind: 'elec' });

  // ================================================================ Animation
  let doorAng = 0; // Grad
  return {
    ports: {},
    update(state = {}, dt = 1 / 60) {
      const o = state.doorOpen;
      const target = (typeof o === 'number' ? Math.max(0, Math.min(1, o)) : o ? 1 : 0) * 100;
      if (Math.abs(target - doorAng) < 0.02) { if (doorAng !== target) { doorAng = target; doorGroup.rotation.y = doorAng * DEG; viewer?.shadowsDirty?.(); } return; }
      const k = 1 - Math.exp(-Math.max(0, Math.min(0.1, dt || 0)) * 5);
      doorAng += (target - doorAng) * Math.max(k, 0.02);
      doorGroup.rotation.y = doorAng * DEG;
      viewer?.shadowsDirty?.();
    },
  };
}
