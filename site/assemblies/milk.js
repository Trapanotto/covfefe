// Brühwerk 2 — Milchsystem (milk, Nr. 600–699, order 60)
// Milchstation rechts neben der Maschine (Sockel, Ventilsäule, 2/2-Magnetventil, Milchsensor),
// doppelwandiger Milchbehälter 0,5 l mit Deckel, Dichtung, Ansaugrohr + Filtersieb, Winkelnippel,
// Milchschläuche (Silikon 8×4) und zerlegbarer Venturi-Aufschäumer im Auslauf-Bauraum.
// Alle Maße mm, Welt-Koordinaten laut spec/KONZEPT.md.
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry, ZONES } from '../core/registry.js';

// ---------------------------------------------------------------- Hauptmaße
const CX = 170, CZ = 145;            // Behälterachse
const Y0 = 10;                        // Unterkante Außenmantel (auf Sockel)
const RIM = 130;                      // Oberkante Behälterrand
const R_OUT = 43, R_SH_IN = 41.4;     // Außenmantel SAN, Wand 1,6
const R_V_OUT = 40.2, R_V_IN = 38.6;  // Innenbehälter PP, Wand 1,6, Luftspalt 1,2 (Isolierung)
const SH_BOT = Y0 + 2.2;              // Innenboden Außenmantel
const IB = SH_BOT + 1.5 + 1.6;        // Innenboden Milchraum (15,3)
const MM_PER_L = 1e6 / (Math.PI * R_V_IN * R_V_IN); // Füllhöhe je Liter (213,6 mm/l)
const FILL_H = 0.5 * MM_PER_L;        // 0,5 l Nutzvolumen
const TUBE_Z = CZ - 32;               // Ansaugrohr-Achse (hinten im Deckel)
const PORT_Y = 152;                   // Höhe der Schlauchnippel (Deckel / Ventil)
const VX = 160, VY = 146, VZ = 62;    // Milchventil: Achse, Unterkante Ventilkörper (Eingang x 170 = Deckelnippel, Ausgang x 150)
const COL_Z = 58;                     // Ventilsäule (z 43…73, hinter dem Henkel)
const OUT_X = VX - 10;                // Ausgangstülle Ventil → Milchschlauch zum Aufschäumer (links, zur Maschine hin)
const BASE_Z = 115.5;                 // Sockelmitte (z 42…189)
// Aufschäumer (im Auslauf-Bauraum von front.js: x[−40,40] y[90,240] z[130,215])
const FX = 0, FY0 = 172, FZ = 185;    // Achse, Unterkante Venturi-Gehäuse
const SPOUT_REF = 105;                // spoutHeight, bei der die Baulage gilt (Mitte 70…140)

const DEG = Math.PI / 180;
const X = (g, t) => kit.xform(g, t);
const alongZ = (g) => X(g, { rot: [90, 0, 0] });   // +Y → +Z
const alongNZ = (g) => X(g, { rot: [-90, 0, 0] }); // +Y → −Z
const alongX = (g) => X(g, { rot: [0, 0, -90] });  // +Y → +X
const hL = (liters) => IB + liters * MM_PER_L;

/** Schlauchtülle (Hohlkörper), Achse +Y, Spitze bei y = L: Bund, Schaft, zwei Widerhaken */
function barb(L, o = {}) {
  const rb = o.rBore ?? 1.3, rs = o.rShank ?? 2.2, rh = o.rBarb ?? 2.8, base = o.base ?? 4, rB = o.rBase ?? 3.5, s = o.start ?? -3;
  return kit.lathe([
    [rb, s], [rB, s], [rB, base, 0.3], [rs, base + 0.5], [rs, L - 9], [rh, L - 6], [rs, L - 5.8], [rs, L - 4], [rh, L - 1], [rs + 0.1, L], [rb, L],
  ], { segments: o.segments ?? 24, closed: true });
}

/** Strömungstextur (Milch mit Luftblasen), läuft entlang uv.x */
function flowTexture() {
  const W = 64, H = 8, d = new Uint8Array(W * H * 4);
  let s = 7;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    let v = 0.9 + 0.06 * Math.sin((x / W) * Math.PI * 4) + (r() - 0.5) * 0.05;
    if ((x % 16 > 3 && x % 16 < 6) && y % 4 < 2) v = 1.0; // Bläschen
    if (x % 32 === 20) v = 0.8;
    const c = Math.max(0, Math.min(1, v));
    d[i] = 250 * c; d[i + 1] = 246 * c; d[i + 2] = 236 * c; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
/** Schaumtextur (Rauschen), läuft entlang uv.y */
function foamTexture() {
  const N = 32, d = new Uint8Array(N * N * 4);
  let s = 3;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < N * N; i++) { const v = 0.82 + r() * 0.18; d[i * 4] = 255 * v; d[i * 4 + 1] = 250 * v; d[i * 4 + 2] = 240 * v; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
const scaleU = (geo, k) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k); uv.needsUpdate = true; return geo; };

/** Visual-Mesh (Fluid) ohne BOM/Zone/Picking/Schnittfüllung – Kern kennt kein eigenes Flag, daher isCap */
function fxMesh(geo, material) {
  const m = new THREE.Mesh(geo, material);
  m.userData.isCap = true; m.userData.noCap = true; m.userData.fx = true;
  m.raycast = () => {};
  m.castShadow = false; m.receiveShadow = false;
  return m;
}

export function build(ctx) {
  const asm = registry.assembly('milk', { name: 'Milchsystem', number: '600', explode: [1, 0, 0.25], explodeDist: 160, order: 60 });

  // Der Aufschäumer sitzt laut KONZEPT im Auslauf-Bauraum – Zone dort ergänzen (Laufzeit, ohne Kern-Änderung)
  if (ZONES.milk && !ZONES.milk.some((z) => z.label === 'Aufschäumer')) ZONES.milk.push({ x: [-40, 40], y: [90, 240], z: [130, 215], label: 'Aufschäumer' });

  // ---------------------------------------------------------------- Materialien
  const mPP = mat.custom('san', { color: 0xf3f5f2, roughness: 0.16, transmission: 0.88, thickness: 1.6, attenuationColor: 0xeef1e8, attenuationDistance: 80 }, 'PP transparent');
  const mSAN = mat.custom('san', { roughness: 0.05 }, 'SAN klar');
  const mMilk = mat.custom('milkFoam', { color: 0xf7f3ea, roughness: 0.3 }, 'Milch');
  const flowTex = flowTexture();
  const mFlow = new THREE.MeshStandardMaterial({ color: 0xffffff, map: flowTex, roughness: 0.35, metalness: 0 });
  mFlow.name = 'milkFlow'; mFlow.userData = { key: 'milkFlow', label: 'Milch (Strömung)' };
  const foamTex = foamTexture();
  const mFoam = mat.custom('milkFoam', { roughness: 0.8 }, 'Milchschaum');
  mFoam.map = foamTex;
  const fxMats = [mMilk, mFlow, mFoam];

  // ================================================================ Milchstation (Sockel, Säule)
  const S = 600; // Montageschritte 600…699
  const base = registry.part(asm, {
    number: '618', name: 'Sockelplatte Milchstation', material: 'ABS', spec: '86 × 147 × 7, R10, Zentrierring Ø89,2 × 3',
    mesh: kit.mergeParts([
      kit.rectLathe(86, 147, 10, [[0, 3], [10, 3, 1.2], [10, 10, 2], [0, 10]], { cornerSegments: 6 }),
      { geo: kit.ring(44.6, 43.4, 3, { segments: 64 }), pos: [0, 10, CZ - BASE_Z] },
      // Kabelkanal-Abdeckung zur Säule
      { geo: kit.roundedBox(10, 2, 26, 0.8), pos: [VX - CX, 11, 42.5 - BASE_Z + 30] },
    ]), mat: 'plasticDark', pos: [CX, 0, BASE_Z], explode: [0, -30, 0], step: S,
  });
  const footGeo = kit.lathe([[0, 0], [5, 0, 0.8], [4.4, 3, 0.6], [0, 3]], { segments: 20 });
  registry.part(asm, {
    number: '619', name: 'Gerätefuß Milchstation (4×)', material: 'TPE', spec: 'Ø10 × 3, Shore 60',
    mesh: kit.instance(footGeo, [[-35, -65], [35, -65], [-35, 65], [35, 65]].map(([x, z]) => ({ pos: [x, 0, z] })), mat.rubber),
    pos: [CX, 0, BASE_Z], explode: [0, -45, 0], step: S + 1,
  });
  const column = registry.part(asm, {
    number: '620', name: 'Ventilsäule', material: 'ABS', spec: '44 × 136 × 30, R3, 2 Gewindedome M3',
    mesh: kit.mergeParts([
      kit.roundedBox(44, 136, 30, 3),
      // Versteifungsrippen zur Sockelplatte
      { geo: kit.extrude([[0, 0], [14, 0], [0, 30]], 2, { bevel: 0.3 }), pos: [-11, -68, 15], rot: [0, -90, 0] },
      { geo: kit.extrude([[0, 0], [14, 0], [0, 30]], 2, { bevel: 0.3 }), pos: [13, -68, 15], rot: [0, -90, 0] },
    ]), mat: 'plasticDark', pos: [VX, Y0 + 68, COL_Z], explode: [0, 0, -40], step: S + 2,
  });
  for (const dx of [-12, 12]) norm.tappingScrew(asm, { size: 'ST3.5x16', at: [VX + dx, 3, COL_Z], dir: [0, 1, 0], step: S + 3, explode: [0, -30, 0] });

  // ================================================================ 607 Milchventil (2/2-Wege, 24 V DC)
  const vPos = [VX, VY, VZ];
  const lug = kit.roundedRectShape(48, 12, 6);
  kit.perforate(lug, [{ at: [-19.5, 0], d: 3.4 }, { at: [19.5, 0], d: 3.4 }]);
  registry.part(asm, {
    number: '607', name: 'Milchventil – Ventilkörper', material: 'PA66-GF30', spec: '2/2-Wege NC, Ø28 × 12, Sitz Ø2,4, 2 Tüllen für Schlauch 8×4, Flansch 48 × 12',
    mesh: kit.mergeParts([
      kit.lathe([[0, 0], [14, 0, 1.2], [14, 12, 1.2], [4.5, 12], [4.5, 5, 0.3], [2.2, 5], [2.2, 5.8, 0.2], [1.2, 5.8], [1.2, 2], [0, 2]], { segments: 48 }),
      kit.extrude(lug, 4, { bevel: 0.5, axis: 'y' }),
      { geo: alongZ(barb(18)), pos: [-10, 6, 10] },
      { geo: alongZ(barb(18)), pos: [10, 6, 10] },
      // Durchflusspfeil als Relief auf dem Flansch
      // Durchfluss von x+ (Deckel) nach x− (Aufschäumer)
      { geo: kit.extrude([[-4, -0.6], [2, -0.6], [2, -1.8], [5, 0], [2, 1.8], [2, 0.6], [-4, 0.6]], 0.4, { bevel: 0.1, axis: 'y' }), pos: [0, 4, -8], rot: [0, 180, 0] },
    ]), mat: 'plasticGrey', pos: vPos, explode: [0, 0, 0], step: S + 4,
  });
  const armature = registry.part(asm, {
    number: '625', name: 'Magnetanker', material: '1.4105', spec: 'Ø7,2 × 14, ferritischer Edelstahl, Federsitz',
    mesh: kit.lathe([[0, 7], [3.6, 7, 0.4], [3.6, 21, 0.4], [1.6, 21], [1.6, 19], [0, 19]], { segments: 28 }),
    mat: 'steelBrushed', pos: vPos, explode: [0, 70, 0], step: S + 5,
  });
  registry.part(asm, {
    number: '626', name: 'Ventildichtung Anker', material: 'EPDM', spec: 'Ø5,2 × 1,2, Lebensmittelqualität',
    mesh: kit.cylinder(2.6, 1.2, { fillet: 0.3, segments: 20 }).translate(0, 5.8, 0), mat: 'rubberEPDM', parent: armature, explode: [0, -8, 0], step: S + 5,
  });
  const vSpring = norm.spring(asm, { dOuter: 3, dWire: 0.4, length: 13, turns: 7, at: [VX, VY + 33, VZ], dir: [0, -1, 0], step: S + 6, explode: [0, 85, 0] });
  vSpring.setLength(12);
  registry.part(asm, {
    number: '624', name: 'Ankerführungsrohr mit Polstück', material: '1.4404', spec: 'Ø8,8 × 0,5, L 27, Polstück verschweißt',
    mesh: kit.lathe([[3.9, 6], [4.4, 6], [4.4, 33, 0.6], [0, 33], [0, 30], [3.9, 30]], { segments: 32, closed: true }),
    mat: 'steel', pos: vPos, explode: [0, 100, 0], step: S + 7,
  });
  registry.part(asm, {
    number: '623', name: 'Magnetspule 24 V DC', material: 'PA66-GF30', spec: 'Ø35 × 20, 24 V / 5 W, umspritzt, ED 100 %',
    mesh: kit.mergeParts([
      kit.lathe([[4.6, 12, 0.3], [17.5, 12, 1], [17.5, 30, 2], [12, 32, 1], [4.6, 32, 0.3]], { segments: 48, closed: true }),
      // Kühlrippen
      ...[0, 1, 2, 3].map((i) => ({ geo: kit.roundedBox(1.2, 14, 3, 0.4, { segments: 1 }), pos: [Math.sin((45 + i * 90) * DEG) * 17.8, 21, Math.cos((45 + i * 90) * DEG) * 17.8], rot: [0, 45 + i * 90, 0] })),
    ]), mat: 'plasticBlack', pos: vPos, explode: [0, 120, 0], step: S + 8,
  });
  registry.part(asm, {
    number: '627', name: 'Steckersockel Magnetspule', material: 'PA66', spec: '16 × 10 × 4, 2 Flachstecker 6,3, Steckrichtung nach hinten (Kabel verdeckt hinter der Station)',
    mesh: kit.roundedBox(16, 10, 4, 1.2).translate(0, 22, -19.5), mat: 'plasticBlack', pos: vPos, explode: [0, 130, 0], step: S + 8,
  });
  for (const dx of [-4.75, 4.75]) norm.faston(asm, { type: 'male', at: [VX + dx, VY + 22, VZ - 21.5], dir: [0, 0, -1], step: S + 9, explode: [0, 0, -40], meta: { allowOutside: 'Flachstecker Ventilspule, Steckseite hinten' } });
  for (const dx of [-19.5, 19.5]) {
    norm.washer(asm, { size: 'M3', at: [VX + dx, VY + 4, VZ], dir: [0, 1, 0], step: S + 9, explode: [0, 20, 0] });
    norm.screw(asm, { iso: 'ISO 14580', size: 'M3x10', at: [VX + dx, VY + 4.5, VZ], dir: [0, -1, 0], step: S + 9, explode: [0, 35, 0] });
  }
  registry.port('elec.milkValve', [VX, VY + 22, VZ - 29.3], { dir: [0, 0, -1], d: 6.3, kind: 'elec' });

  // ================================================================ Behälter
  const cPos = [CX, 0, CZ];
  // Außenmantel mit Rastnut, Standring, Füllmarken (Relief)
  const ticks = [];
  for (const [l, len] of [[0.1, 8], [0.2, 8], [0.25, 22], [0.3, 8], [0.4, 8], [0.5, 22]]) {
    const y = hL(l);
    ticks.push(kit.lathe([[R_OUT - 0.2, y - 0.5], [R_OUT + 0.5, y - 0.4, 0.2], [R_OUT + 0.5, y + 0.4, 0.2], [R_OUT - 0.2, y + 0.5]], { segments: 6, phiStart: -len / 2, phiLength: len, closed: true }));
  }
  for (const [l, n] of [[0.25, 1], [0.5, 2]]) for (let i = 0; i < n; i++) {
    const a = (14 + i * 4) * DEG;
    ticks.push({ geo: alongZ(kit.cylinder(0.9, 0.9, { fillet: 0.3, segments: 12 })), pos: [Math.sin(a) * (R_OUT - 0.3), hL(l), Math.cos(a) * (R_OUT - 0.3)], rot: [0, a / DEG, 0] });
  }
  registry.part(asm, {
    number: '612', name: 'Außenmantel Milchbehälter', material: 'SAN', spec: 'Ø86 × 120, Wand 1,6, Rastnut, Marken 0,1…0,5 l erhaben',
    mesh: kit.mergeParts([
      kit.lathe([
        [0, SH_BOT], [R_SH_IN, SH_BOT, 2.5], [R_SH_IN, RIM - 1.5], [R_OUT, RIM - 1.5, 0.3], [R_OUT, RIM - 2.5, 0.2], [R_OUT - 0.6, RIM - 3, 0.2],
        [R_OUT - 0.6, RIM - 5, 0.2], [R_OUT, RIM - 5.5, 0.2], [R_OUT, Y0, 3], [38.5, Y0, 0.4], [38, Y0 + 0.6, 0.3], [0, Y0 + 0.6],
      ], { segments: 56 }),
      ...ticks,
    ]), mat: mSAN, pos: cPos, explode: [0, 0, 0], step: S + 10,
  });
  const vessel = registry.part(asm, {
    number: '601', name: 'Milchbehälter (Innenbehälter)', material: 'PP', spec: `Ø80,4 × ${(RIM - IB + 1.6).toFixed(1).replace('.', ',')}, Wand 1,6, Nutzvolumen 0,5 l, Rand verschweißt`,
    mesh: kit.lathe([[0, IB], [R_V_IN, IB, 3], [R_V_IN, RIM, 0.3], [R_OUT, RIM, 0.4], [R_OUT, RIM - 1.5, 0.3], [R_V_OUT, RIM - 1.5], [R_V_OUT, IB - 1.6, 3], [0, IB - 1.6]], { segments: 56 }),
    mat: mPP, pos: cPos, explode: [0, 60, 0], step: S + 11,
  });
  // Milchfüllung (Visual, skaliert nach milkLevel)
  const milkGeo = kit.lathe([[0, 0], [R_V_IN - 0.25, 0, 2.6], [R_V_IN - 0.25, FILL_H + 0.5, 0.6], [R_V_IN - 2, FILL_H], [0, FILL_H]], { segments: 48 });
  const milk = fxMesh(milkGeo, mMilk);
  milk.position.y = IB;
  vessel.object.add(milk);
  // Henkel
  const hp = [[0, 95, -(R_OUT - 0.5)], [0, 95, -66], [0, 52, -66], [0, 52, -(R_OUT - 0.5)]];
  registry.part(asm, {
    number: '613', name: 'Henkel', material: 'PP', spec: '26 × 43, Querschnitt 12 × 7, verclipst',
    mesh: kit.mergeParts([
      kit.sweep([[-3.5, -6, 3], [3.5, -6, 3], [3.5, 6, 3], [-3.5, 6, 3]], hp, { bend: 10, up: [1, 0, 0] }),
      { geo: kit.roundedBox(16, 12, 3, 1.2), pos: [0, 95, -R_OUT - 0.8] },
      { geo: kit.roundedBox(16, 12, 3, 1.2), pos: [0, 52, -R_OUT - 0.8] },
    ]), mat: 'plasticDark', pos: cPos, explode: [0, 0, -35], step: S + 12,
  });

  // Filtersieb am Ansaugrohr (Edelstahl, Boden gelocht, Käfig)
  const sieveBottom = kit.circleShape(6, 0, 0, 32);
  kit.perforate(sieveBottom, { grid: [5, 5], pitch: 1.9, d: 0.9, clip: (x, y) => Math.hypot(x, y) < 4.6 });
  const sieveBars = [];
  for (let i = 0; i < 8; i++) sieveBars.push(kit.lathe([[5.3, 1.2], [6, 1.2], [6, 8], [5.3, 8]], { segments: 2, phiStart: i * 45, phiLength: 12, closed: true }));
  const sieveMesh = [];
  for (let i = 0; i < 8; i++) sieveMesh.push(kit.lathe([[5.45, 1.2], [5.6, 1.2], [5.6, 8], [5.45, 8]], { segments: 4, phiStart: i * 45 + 12, phiLength: 33, closed: true }));
  registry.part(asm, {
    number: '614', name: 'Filtersieb Ansaugrohr', material: '1.4301', spec: 'Ø12 × 12, Boden 21 × Ø0,9, Käfig 8 Stege, Gewebe 0,3 mm',
    mesh: [
      { geo: kit.mergeParts([kit.extrude(sieveBottom, 1.2, { bevel: 0.2, axis: 'y' }), ...sieveBars, kit.ring(6, 4.05, 4, { segments: 32 }).translate(0, 8, 0)]), mat: 'steelBrushed' },
      { geo: kit.mergeParts(sieveMesh), mat: 'steelZinc' },
    ],
    pos: [CX, IB + 0.8, TUBE_Z], explode: [0, -25, 0], step: S + 14,
  });
  // 603 Ansaugrohr Ø8×5 mit Rastnasen
  const tubeY = IB + 8.8 + 1.2; // Einstecktiefe im Sieb
  const tubeLen = 146 - tubeY;
  const tube = registry.part(asm, {
    number: '603', name: 'Ansaugrohr Milch', material: 'PP', spec: `Ø8 × 5, L = ${Math.round(tubeLen)}, 2 Rastnasen am Deckel`,
    mesh: kit.mergeParts([
      kit.ring(4, 2.5, tubeLen, { segments: 24 }),
      kit.lathe([[3.9, 133 - tubeY], [4.6, 133.6 - tubeY], [4.6, 134.8 - tubeY], [3.9, 135.4 - tubeY]], { segments: 4, phiStart: 80, phiLength: 20, closed: true }),
      kit.lathe([[3.9, 133 - tubeY], [4.6, 133.6 - tubeY], [4.6, 134.8 - tubeY], [3.9, 135.4 - tubeY]], { segments: 4, phiStart: 260, phiLength: 20, closed: true }),
    ]), mat: mPP, pos: [CX, tubeY, TUBE_Z], explode: [0, 120, 0], step: S + 15,
  });
  const tubeCoreGeo = scaleU(kit.tube([[0, 0.5, 0], [0, tubeLen - 0.5, 0]], 2.35, { radial: 10, bend: 5 }), tubeLen / 16);
  const tubeCore = fxMesh(tubeCoreGeo, mFlow);
  tube.object.add(tubeCore);

  // 602 Deckel mit Dichtnut, Zentrierbund, Schürze, 2 Rastnasen, Griffleiste, Rohrdurchführung
  const nase = (phi) => kit.lathe([[42.4, RIM - 4.8], [43.3, RIM - 5.2], [43.3, RIM - 3], [42.6, RIM - 3.4]], { segments: 4, phiStart: phi - 8, phiLength: 16, closed: true });
  registry.part(asm, {
    number: '602', name: 'Milchbehälter-Deckel', material: 'ABS', spec: 'Ø89 × 20, Dichtnut 2,8 × 1,9, Rastnasen 2×, Durchführung Ø8',
    mesh: kit.mergeParts([
      kit.lathe([
        [0, RIM + 10], [30, RIM + 8.5, 20], [44.5, RIM + 3, 4], [44.5, RIM - 6, 0.6], [43.2, RIM - 6, 0.4], [43.2, RIM], [42.7, RIM], [42.7, RIM + 1.9, 0.2],
        [39.9, RIM + 1.9, 0.2], [39.9, RIM], [38.6, RIM], [38.6, RIM - 8, 0.6], [37.2, RIM - 8, 0.6], [37.2, RIM + 2.5, 2], [30, RIM + 6], [0, RIM + 7.5],
      ], { segments: 56 }),
      nase(90), nase(270),
      { geo: kit.roundedBox(34, 5, 7, 2.2), pos: [0, RIM + 10, 12] },
      { geo: kit.ring(6.5, 4.1, 3.2, { segments: 24 }), pos: [0, RIM + 6.8, TUBE_Z - CZ] },
    ]), mat: 'plasticDark', pos: cPos, explode: [0, 150, 0], step: S + 17,
  });
  norm.oring(asm, { id: 80, cs: 2.5, at: [CX, RIM + 1.0, CZ], dir: [0, 1, 0], material: 'EPDM', step: S + 16, explode: [0, 135, 0] });

  // 615 Winkelnippel (steckt auf dem Ansaugrohr, Tülle nach hinten)
  registry.part(asm, {
    number: '615', name: 'Winkelnippel Ansaugrohr', material: 'PP', spec: 'Muffe Ø8, Tülle für Schlauch 8×4, 90°',
    mesh: kit.mergeParts([
      kit.ring(5.6, 4.05, 7, { segments: 24 }).translate(0, 144.5, 0),
      kit.hose([[0, 148, 0], [0, PORT_Y, 0], [0, PORT_Y, -4.5]], 3.6, 1.3, { bend: 3, radial: 16 }),
      { geo: alongNZ(barb(14, { start: 0 })), pos: [0, PORT_Y, -4] },
    ]), mat: 'plasticNatural', pos: [CX, 0, TUBE_Z], explode: [0, 185, 0], step: S + 18,
  });

  // ================================================================ Milchschläuche
  const hoses = [];
  /** path: Punktliste (mit bend → Polylinie mit Biegeradien) oder THREE.Curve; o.segments fest → Geometrie später gleich groß neu berechenbar */
  function milkHose(number, name, path, bend, o = {}) {
    const od = 8, id = 4;
    const c = path instanceof THREE.Curve ? path : kit.route(path, bend);
    const geo = kit.hose(c, od / 2, id / 2, { radial: 18, segments: o.segments });
    const len = c.getLength();
    const p = registry.part(asm, {
      number, name, material: 'VMQ', spec: `Ø${od}×${id} mm, L = ${Math.round(len)} mm, lebensmittelecht, Biegeradius ≥ 25`,
      mesh: geo, mat: 'silicone', norm: 'Meterware', castShadow: true, explode: o.explode, step: o.step, meta: { length: len, hose: true },
    });
    p.volume(); // Masse ohne Fluid-Visual
    const core = fxMesh(scaleU(kit.tube(c, id / 2 - 0.2, { radial: 10, segments: o.segments }), len / 16), mFlow);
    p.object.add(core);
    const h = { part: p, geo, core, len };
    hoses.push(h);
    return h;
  }
  // Deckel → Ventil (Flussrichtung)
  milkHose('604', 'Milchschlauch Behälter → Ventil', [[CX, PORT_Y, 105], [CX, PORT_Y, VZ + 17]], 10, { explode: [0, 160, 0], step: S + 20 });
  norm.earClamp(asm, { number: '611', d: 8, width: 5, at: [CX, PORT_Y, 100], dir: [0, 0, 1], spin: 90, step: S + 21, explode: [0, 175, 0] });
  norm.earClamp(asm, { number: '611', d: 8, width: 5, at: [CX, PORT_Y, VZ + 21.5], dir: [0, 0, 1], spin: 90, step: S + 21, explode: [0, 175, 0] });
  norm.earClamp(asm, { number: '611', d: 8, width: 5, at: [OUT_X, PORT_Y, VZ + 21.5], dir: [0, 0, 1], spin: 90, step: S + 61, explode: [0, 40, 0] });

  // 609 Milchsensor (optisch, klemmt auf den Schlauch Ventil → Auslauf, über dem Deckel; Kabeltülle zur Maschine −X)
  const sZ = 100;
  registry.part(asm, {
    number: '609', name: 'Milchsensor (IR-Durchlicht)', material: 'PP', spec: 'Ø12 × 35, Klemmgehäuse für Schlauch Ø8, IR-LED 940 nm + Fototransistor',
    mesh: [
      { geo: kit.mergeParts([
        alongZ(kit.lathe([[4.1, 0, 0.2], [5.4, 0, 0.6], [6, 3, 0.6], [6, 32, 0.6], [5.4, 35, 0.6], [4.1, 35, 0.2]], { segments: 32, closed: true })),
        { geo: kit.cylinder(2.8, 7, { fillet: 0.6, segments: 16 }), pos: [0, 4.5, 17.5] }, // Kabeltülle
        { geo: kit.roundedBox(3, 6, 10, 1), pos: [6, 0, 17.5] },  // Rastlasche
        { geo: kit.roundedBox(3, 6, 10, 1), pos: [-6, 0, 17.5] },
      ]), mat: 'plasticWhite' },
      { geo: kit.roundedBox(1, 4, 5, 0.4).translate(-6.1, 0, 9), mat: 'glassSmoked' }, // IR-Fenster
    ],
    pos: [OUT_X, PORT_Y, sZ], rot: [0, 0, 90], explode: [0, 30, 0], step: S + 62,
  });
  registry.port('elec.milkSensor', [OUT_X - 11.5, PORT_Y, sZ + 17.5], { dir: [-0.45, 0, -0.893], d: 3.5, kind: 'elec' });

  // ================================================================ Venturi-Aufschäumer (folgt der Auslaufhöhe)
  const fg = registry.group(asm, { name: 'Aufschäumer', pos: [0, 0, 0] });
  const fPos = [FX, FY0, FZ];
  const aPos = [FX, FY0 + 24, FZ]; // Achse Luftregelventil / Milcheingang
  const F = S + 40;
  registry.part(asm, {
    number: '605', name: 'Venturi-Gehäuse', material: 'PA66', spec: 'Ø14 × 45, Mischkammer Ø10, Steg Ø4, Luftdom Ø11, Milchdom Ø9,2, Gewinde G1/8 Dampf',
    mesh: kit.mergeParts([
      kit.lathe([[5, 0, 0.2], [7, 0, 0.6], [7, 45, 0.8], [4.9, 45, 0.3], [4.9, 31], [2, 31, 0.2], [2, 29, 0.2], [5, 29]], { segments: 40, closed: true }),
      { geo: alongX(kit.ring(4.6, 3.1, 4, { segments: 24 })), pos: [5.5, 24, 0] },
      { geo: alongZ(kit.ring(5.5, 1.6, 5, { segments: 24 })), pos: [0, 24, 5] },
      // Längsrippen
      ...[135, 225].map((a) => ({ geo: kit.roundedBox(1.2, 30, 1.6, 0.4, { segments: 1 }), pos: [Math.sin(a * DEG) * 7.2, 16, Math.cos(a * DEG) * 7.2], rot: [0, a, 0] })),
    ]), mat: 'plasticGrey', pos: fPos, parent: fg, explode: [0, 0, 0], step: F,
  });
  // 631 Mischkammer-Einsatz mit Ringkanal und 4 Fenstern
  const win = [];
  for (let i = 0; i < 4; i++) win.push(kit.lathe([[1.1, 22.5], [4.0, 22.5], [4.0, 25.5], [1.1, 25.5]], { segments: 6, phiStart: i * 90 + 15, phiLength: 60, closed: true }));
  registry.part(asm, {
    number: '631', name: 'Mischkammer-Einsatz (Venturi)', material: 'PP', spec: 'Ø9,9 × 17, Kehle Ø2,2, Diffusor 6°, Ringkanal, 4 Fenster',
    mesh: kit.mergeParts([
      kit.lathe([[3, 12], [4.95, 12, 0.2], [4.95, 21.5], [4.0, 21.5], [4.0, 22.5], [1.1, 22.5]], { segments: 32, closed: true }),
      kit.lathe([[1.1, 25.5], [4.0, 25.5], [4.0, 26.5], [4.95, 26.5], [4.95, 29, 0.2], [2.2, 29], [1.1, 26]], { segments: 32, closed: true }),
      ...win,
    ]), mat: 'plasticNatural', pos: fPos, parent: fg, explode: [0, -45, 0], step: F + 1,
  });
  // 632 Schaumauslauf mit Einschraubzapfen
  const outlet = registry.part(asm, {
    number: '632', name: 'Schaumauslauf', material: 'PP', spec: 'Ø14 → Ø6,4, Bohrung Ø4, Zapfen Ø9,7 mit O-Ring',
    mesh: kit.lathe([[2, -14], [3.2, -14, 0.4], [5.6, -3, 1.5], [7, -2, 0.4], [7, 0, 0.3], [4.85, 0], [4.85, 1.5], [4.1, 1.5], [4.1, 3.3], [4.85, 3.3], [4.85, 12, 0.3], [3, 12], [2, 8]], { segments: 40, closed: true }),
    mat: 'plasticWhite', pos: fPos, parent: fg, explode: [0, -70, 0], step: F + 3,
  });
  norm.oring(asm, { id: 8.2, cs: 1.2, at: [FX, FY0 + 2.4, FZ], dir: [0, 1, 0], parent: fg, step: F + 2, explode: [0, -60, 0] });
  // Schaumstrahl (Visual) am Auslauf
  const streamGeo = kit.lathe([[0, 0], [1.9, 0], [1.6, -0.15], [1.75, -0.45], [1.55, -0.75], [2.1, -1], [0, -1]], { segments: 18 });
  const stream = fxMesh(streamGeo, mFoam);
  stream.position.y = -14;
  stream.visible = false;
  outlet.object.add(stream);
  // 630 Dampfdüse
  registry.part(asm, {
    number: '630', name: 'Dampfdüse', material: 'CuZn39Pb3', spec: 'Ø9,6 × 6,5, Düse Ø0,8, Einlauf Ø3',
    mesh: kit.lathe([[0.4, 27.5], [1.0, 27.5, 0.1], [1.8, 30], [1.8, 31], [4.8, 31, 0.2], [4.8, 34, 0.3], [1.5, 34], [1.5, 31.5], [0.4, 30.5]], { segments: 32, closed: true }),
    mat: 'brass', pos: fPos, parent: fg, explode: [0, 40, 0], step: F + 4,
  });
  norm.oring(asm, { id: 6.7, cs: 1.5, at: [FX, FY0 + 34.8, FZ], dir: [0, 1, 0], material: 'FKM', parent: fg, step: F + 5, explode: [0, 50, 0] });
  const piSteam = norm.pushIn(asm, { tube: 4, type: 'male', at: [FX, FY0 + 50, FZ], dir: [0, 1, 0], bodyMat: 'plasticWhite', ringMat: 'plasticRed', parent: fg, step: F + 6, explode: [0, 65, 0] });
  const se = piSteam.meta.ends[0];
  registry.port('milk.frother.steam', se.pos, { dir: se.dir, d: 4, kind: 'steam' });
  // 610 Milchanschlussstutzen: seitlich (+X) eingesteckt, 90°-Winkel, Tülle nach vorne (+Z) – Schlauch verlässt die Auslauf-Aussparung frontseitig
  const EX = 12; // Winkelachse relativ zum Stutzenfuß
  registry.part(asm, {
    number: '610', name: 'Milchanschlussstutzen (Winkel 90°)', material: 'PA66', spec: 'Zapfen Ø6, SW10, Winkel 90° nach vorne, Tülle für Schlauch 8×4, Bohrung Ø2,6',
    mesh: kit.mergeParts([
      kit.mergeParts([
        kit.lathe([[1.3, 0], [3.0, 0, 0.2], [3.0, 4.7], [1.3, 4.7]], { segments: 24, closed: true }),
        kit.extrude(kit.perforate(kit.hexShape(10), [{ at: [0, 0], d: 2.6 }]), 3, { bevel: 0.3, axis: 'y' }).translate(0, 4.7, 0),
      ]).applyMatrix4(new THREE.Matrix4().makeRotationZ(-Math.PI / 2)),
      kit.hose([[7.2, 0, 0], [EX, 0, 0], [EX, 0, 6]], 3.0, 1.3, { bend: 3.6, radial: 20 }),
      { geo: alongZ(barb(16, { start: 5.5, base: 6, rBase: 3.0 })), pos: [EX, 0, 0] },
    ]), mat: 'plasticGrey', pos: [FX + 5.8, FY0 + 24, FZ], parent: fg, explode: [30, 0, 0], step: F + 8,
  });
  norm.oring(asm, { id: 6.1, cs: 1, at: [FX + 10, FY0 + 24, FZ], dir: [1, 0, 0], parent: fg, step: F + 7, explode: [18, 0, 0] });
  const milkIn = [FX + 5.8 + EX, FY0 + 24, FZ + 16];      // Tüllenspitze (Schlauch steckt bis z FZ + 6,5)
  const hoseEnd = [milkIn[0], milkIn[1], FZ + 6.5];
  registry.port('milk.frother.milk', milkIn, { dir: [0, 0, 1], d: 8, kind: 'milk' });
  registry.port('milk.hose.out', milkIn, { dir: [0, 0, 1], d: 8, kind: 'milk' });
  registry.port('milk.frother.out', [FX, FY0 - 15, FZ], { dir: [0, -1, 0], d: 4, kind: 'milk' });

  // 606 Luftregelventil (Gehäuse), 634 Nadel, 633 Drehknopf
  const scale = [0, 45, 90].map((a) => ({ geo: kit.roundedBox(0.8, 0.7, 2.5, 0.25, { segments: 1 }), pos: [-Math.sin(a * DEG) * 8.15, Math.cos(a * DEG) * 8.15, 18], rot: [0, 0, a] }));
  registry.part(asm, {
    number: '606', name: 'Luftregelventil – Gehäuse', material: 'POM', spec: 'Ø16 × 14, Luftbohrung Ø1,5, Nadelsitz Ø2,4, Skala 0–90°',
    mesh: kit.mergeParts([
      alongZ(kit.lathe([[5.55, 6], [8, 6, 0.6], [8, 20, 1], [2.5, 20], [2.5, 15], [1.2, 15], [1.2, 11], [5.55, 11]], { segments: 40, closed: true })),
      { geo: kit.ring(1.4, 0.75, 1.2, { segments: 12 }), pos: [0, 7.6, 13] },
      ...scale,
    ]), mat: 'plasticWhite', pos: aPos, parent: fg, explode: [0, 0, 22], step: F + 10,
  });
  norm.oring(asm, { id: 5.8, cs: 1, at: [FX, FY0 + 24, FZ + 10.5], dir: [0, 0, 1], parent: fg, step: F + 9, explode: [0, 0, 14] });
  const needle = registry.part(asm, {
    number: '634', name: 'Regelnadel Luftregler', material: '1.4305', spec: 'Kegel 20°, Ø2,3, Gewinde M5 × 0,5, Vierkant 3',
    mesh: alongZ(kit.lathe([[0, 10.6], [0.25, 10.6], [1.15, 13], [1.15, 16.2], [2.4, 16.4], [2.4, 19.8], [1.5, 20], [1.5, 23, 0.2], [0, 23]], { segments: 24 })),
    mat: 'steelPolished', pos: aPos, parent: fg, explode: [0, 0, 36], step: F + 11,
  });
  norm.oring(asm, { id: 2.4, cs: 1, at: [0, 0, 15.6], dir: [0, 0, 1], parent: needle, step: F + 11, explode: [0, 0, 6] });
  const ribs = [];
  for (let i = 0; i < 12; i++) { const a = i * 30; ribs.push({ geo: kit.roundedBox(1.0, 1.4, 6.6, 0.4, { segments: 1 }), pos: [Math.cos(a * DEG) * 7.1, Math.sin(a * DEG) * 7.1, 24.7], rot: [0, 0, a] }); }
  const knob = registry.part(asm, {
    number: '633', name: 'Drehknopf Luftregler', material: 'PA66', spec: 'Ø14 × 9, 12 Griffrippen, Zeigermarke',
    mesh: kit.mergeParts([
      alongZ(kit.lathe([[1.5, 20.3], [6.6, 20.3, 0.6], [6.6, 29, 1.6], [0, 29], [0, 23.2], [1.5, 23.2]], { segments: 36, closed: true })),
      ...ribs,
      { geo: kit.roundedBox(0.9, 4.2, 0.6, 0.25), pos: [0, 3.6, 29] },
    ]), mat: 'plasticDark', pos: aPos, parent: fg, explode: [0, 0, 50], step: F + 12,
  });
  // 636 Halteklammer mit 2 Schrauben zum Auslaufkörper
  registry.part(asm, {
    number: '636', name: 'Halteklammer Aufschäumer', material: '1.4310', spec: 'Band 6 × 0,6, Lasche 26 × 7 × 1,2, 2 Bohrungen Ø2,7',
    mesh: kit.mergeParts([
      kit.ring(7.65, 7.05, 6, { segments: 36 }).translate(0, 36, 0),
      { geo: kit.roundedBox(5, 6, 5, 0.5), pos: [0, 39, -9] },
      { geo: kit.roundedBox(26, 7, 1.2, 0.4), pos: [0, 39, -11.8] },
    ]), mat: 'steelBrushed', pos: fPos, parent: fg, explode: [0, 0, -25], step: F + 14,
  });
  for (const dx of [-9, 9]) norm.screw(asm, { iso: 'ISO 14583', size: 'M2.5x8', at: [FX + dx, FY0 + 39, FZ - 11.2], dir: [0, 0, -1], parent: fg, step: F + 15, explode: [0, 0, 22] });

  // ---------------------------------------------------------------- Milchschlauch Ventil → Aufschäumer (frei hängend vor der Front)
  // Über den Deckel nach vorne, an der rechten Frontecke vorbei (z ≥ 220, Gehäusefront z 215) mit Durchhang zum Winkelstutzen.
  // Die Stützpunkte folgen der Auslaufhöhe: Ende voll, Mitte mit Durchhang-Zuschlag (tiefer Auslauf → mehr Durchhang, hoch → gestreckter).
  const HOSE_SEG = 220;
  const hoseKnots = [
    // [x, y, z, Anteil Hub, Durchhang-Zuschlag]
    [OUT_X, PORT_Y, VZ + 17, 0, 0],
    [OUT_X, PORT_Y, 150, 0, 0],
    [OUT_X - 3, PORT_Y - 1.5, 192, 0, 0],
    [128, 147, 221, 0.08, 0.12],
    [95, 143, 230, 0.25, 0.28],
    [58, 150, 231, 0.5, 0.3],
    [33, 174, 226, 0.82, 0.15],
    [hoseEnd[0], hoseEnd[1], 210, 1, 0],
    [...hoseEnd, 1, 0],
  ];
  const hoseCurve = (dy) => kit.curve(hoseKnots.map(([x, y, z, k, sag]) => [x, y + dy * (k + sag), z]));
  const outHose = milkHose('604', 'Milchschlauch Ventil → Aufschäumer', hoseCurve(0), null, { explode: [0, 40, 0], step: S + 60, segments: HOSE_SEG });
  norm.earClamp(asm, { number: '611', d: 8, width: 5, at: [hoseEnd[0], hoseEnd[1], FZ + 11], dir: [0, 0, 1], spin: 90, parent: fg, step: S + 61, explode: [0, 0, 20] });

  // ---------------------------------------------------------------- Zustand / Animation
  const anim = { lift: 0, air: 0.75, dy: 0, dyApplied: 0, tex: 0 };
  /** Schlauchgeometrie für Auslaufhöhe dy neu berechnen (gleiche Vertexzahl → Puffer in place überschreiben) */
  function bendHose(dy) {
    const c = hoseCurve(dy);
    const pairs = [[outHose.geo, kit.hose(c, 4, 2, { radial: 18, segments: HOSE_SEG })], [outHose.core.geometry, kit.tube(c, 1.8, { radial: 10, segments: HOSE_SEG })]];
    for (const [dst, src] of pairs) {
      for (const key of ['position', 'normal']) {
        const D = dst.attributes[key], S2 = src.attributes[key];
        if (D && S2 && D.array.length === S2.array.length) { D.array.set(S2.array); D.needsUpdate = true; }
      }
      dst.computeBoundingSphere(); dst.computeBoundingBox();
      src.dispose();
    }
  }

  return {
    ports: {},
    connect(c) {
      if (c && c.viewer && Array.isArray(c.viewer.clipPlanes)) for (const m of fxMats) m.clippingPlanes = c.viewer.clipPlanes;
    },
    update(state, dt) {
      const s = state || {};
      dt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
      const k = dt > 0 ? 1 - Math.exp(-dt * 10) : 1;
      const flow = Math.max(0, +s.milkFlow || 0);
      // Milchstand
      const level = Math.max(0, Math.min(1, s.milkLevel ?? 0.8));
      milk.visible = level > 0.004;
      milk.scale.y = Math.max(0.004, level);
      // Milchventil: Anker hebt 1,2 mm, Feder wird gestaucht
      const open = s.milkValveOpen ?? flow > 0;
      anim.lift += ((open ? 1.2 : 0) - anim.lift) * k;
      armature.object.position.y = anim.lift;
      vSpring.setLength(12 - anim.lift);
      // Luftregler 0…1 → Knopf 0…90°, Nadel 0…1,5 mm
      const airT = s.milkAir ?? s.frothAir ?? (/heißmilch|heissmilch/i.test(s.phase || '') ? 0 : 0.75);
      anim.air += (Math.max(0, Math.min(1, +airT || 0)) - anim.air) * k;
      knob.object.rotation.z = anim.air * 90 * DEG;
      needle.object.position.z = anim.air * 1.5;
      // Aufschäumer + Schlauchende folgen der Auslaufhöhe
      const dy = Number.isFinite(s.spoutHeight) ? Math.max(-35, Math.min(35, s.spoutHeight - SPOUT_REF)) : 0;
      anim.dy += (dy - anim.dy) * k;
      fg.position.y = anim.dy;
      if (Math.abs(anim.dy - anim.dyApplied) > 0.25 || (anim.dy !== anim.dyApplied && Math.abs(dy - anim.dy) < 0.01)) {
        bendHose(anim.dy);
        anim.dyApplied = anim.dy;
      }
      // Milchfluss im Schlauch (Textur läuft mit Strömungsgeschwindigkeit, Ø4 → 80 mm/s je ml/s, Darstellung gedämpft)
      const flowing = flow > 0.01;
      for (const h of hoses) h.core.visible = flowing;
      tubeCore.visible = flowing;
      if (flowing) { anim.tex -= dt * Math.min(6, flow * 80 / 16 * 0.35); flowTex.offset.x = anim.tex % 1; }
      // Schaumstrahl
      stream.visible = flowing;
      if (flowing) {
        const f = Math.min(1, flow / 1.5);
        const tipY = FY0 - 14 + anim.dy;
        const L = Math.max(20, Math.min(140, tipY - 100));
        const t = s.t ?? 0;
        stream.scale.set(0.55 + 0.45 * f + 0.05 * Math.sin(t * 23), L, 0.55 + 0.45 * f + 0.05 * Math.cos(t * 19));
        stream.rotation.y = t * 3;
        foamTex.offset.y = (foamTex.offset.y - dt * 2.5) % 1;
      }
    },
  };
}
