// Brühwerk 2 — Front (Nr. 800–899): Bedienfeld mit TFT, Kombi-Auslauf (höhenverstellbar),
// Abtropfschale mit Edelstahlgitter & Schwimmer (Einschub links/Mitte), Tresterbehälter mit eigener Frontblende
// (Einschub rechts neben dem Tassenbereich, unter der Brühgruppe), Tassenabstellung, Tasse.
// Alle Maße mm, Welt: Ursprung Bodenmitte, +X rechts, +Y oben, +Z vorne.
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

const DEG = Math.PI / 180;
const TILT = 15;                         // Neigung Bedienfeld (Oberkante nach hinten)
const PANEL_POS = [0, 306.8, 194.5];     // Mitte Rahmen-Vorderfläche
const GRID_Y = 40;                       // Oberkante Abstellgitter = Tassenstandfläche
const CUP_Z = 172;                       // Tassenmitte / Milchdüse
const NOZ_X = 14, NOZ_Z = 157;           // Kaffeedüsen (±x), hinter dem Venturi-Bauraum
const MILK_Z = 185;                      // Schaumauslauf Venturi (milk.js: milk.frother.out)
// Venturi-Bauraum (milk.js) relativ zur Düsenspitze: x −7…25, y ≥ 13, z 165…214 → im Schlitten frei gelassen
const H_DEF = 105, H_MIN = 70, H_MAX = 140;
const DETENTS = [70, 84, 98, 112, 126, 140];
const DETENT_Y = 33;                     // Rastkugel im Schlitten (lokal über Düsenspitze)
const TRAY_PULL = 170;                   // Auszugsweg Schaleneinschub: Schale + Kontaktstifte komplett vor der Gehäusefront (z > 215)
const TRESTER_PULL = 255;                // Auszugsweg Tresterbehälter (eigener Einschub rechts): Rückwand z −34 → 221 > 215
const RACK_PITCH_X = 14.25, GEAR_R = 5;  // Zahnstange m1, Ritzel z10
const STREAM_SPLIT_Y = 90;               // Zonengrenze Auslauf / Schale

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => (Number.isFinite(v) ? v : d);

// ---------------------------------------------------------------- Geometrie-Helfer
/** Zylinder entlang Z von zFront (vorne) nach zBack (hinten), Mitte x/y */
function zCyl(r, zFront, zBack, x = 0, y = 0, o = {}) {
  const g = kit.cylinder(r, zFront - zBack, { segments: o.segments ?? 24, chamfer: o.chamfer, fillet: o.fillet });
  g.rotateX(-Math.PI / 2); // +Y → −Z
  return g.translate(x, y, zFront);
}
function zRing(rO, rI, zFront, zBack, x = 0, y = 0, seg = 24) {
  const g = kit.ring(rO, rI, zFront - zBack, { segments: seg });
  g.rotateX(-Math.PI / 2);
  return g.translate(x, y, zFront);
}
/** Achse +Y → +Z */
const toZ = (g) => g.rotateX(Math.PI / 2);
/** Shape (XY) → extrudiert entlang Z ab z0 */
const ext = (shape, depth, z0 = 0, o = {}) => kit.extrude(shape, depth, o).translate(0, 0, z0);
/** Shape (x, −z) liegend, Dicke in +Y ab y0, um (cx, cz) */
function flat(shape, t, y0, cx = 0, cz = 0, o = {}) {
  return kit.extrude(shape, t, { axis: 'y', ...o }).translate(cx, y0, cz);
}
/** Seitenprofil (X = Welt-Y, Y = Welt-Z) über Breite in X extrudieren */
function sideExtrude(shape, width, x0, o = {}) {
  const g = kit.extrude(shape, width, o);
  kit.xform(g, new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
  return g.translate(x0, 0, 0);
}

/** dynamischer Kegelstumpf (Flüssigkeitssäule): setFrustum(y0, y1, r0, r1) */
function makeFrustum(seg = 48) {
  const n = seg, side = 2 * (n + 1), cap = n + 2;
  const count = side + 2 * cap;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const idx = [];
  for (let i = 0; i < n; i++) { const a = i * 2, b = a + 2; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const top = side, bot = side + cap;
  for (let i = 0; i < n; i++) { idx.push(top, top + 1 + i + 1, top + 1 + i); idx.push(bot, bot + 1 + i, bot + 1 + i + 1); }
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    nor.set([s, 0, c], i * 6); nor.set([s, 0, c], i * 6 + 3);
    nor.set([0, 1, 0], (top + 1 + i) * 3); nor.set([0, -1, 0], (bot + 1 + i) * 3);
    uv.set([i / n, 0, i / n, 1], i * 4);
  }
  nor.set([0, 1, 0], top * 3); nor.set([0, -1, 0], bot * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.setFrustum = (y0, y1, r0, r1) => {
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      pos.set([s * r0, y0, c * r0], i * 6); pos.set([s * r1, y1, c * r1], i * 6 + 3);
      pos.set([s * r1, y1, c * r1], (top + 1 + i) * 3); pos.set([s * r0, y0, c * r0], (bot + 1 + i) * 3);
    }
    pos.set([0, y1, 0], top * 3); pos.set([0, y0, 0], bot * 3);
    g.attributes.position.needsUpdate = true;
    g.computeBoundingBox(); g.computeBoundingSphere();
  };
  return g;
}

/** Rohr mit Schrägschnitt am unteren Ende (Achse +Y, oben y = len, unten Schräge mit Winkel ang) */
function bevelTube(rO, rI, len, ang, seg = 24) {
  const k = Math.tan(ang * DEG);
  const pos = [], idx = [];
  const ring = (r, y0f) => { const base = pos.length / 3; for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; pos.push(x, y0f(x), z); } return base; };
  const oB = ring(rO, (x) => (x + rO) * k), oT = ring(rO, () => len), iB = ring(rI, (x) => (x + rO) * k), iT = ring(rI, () => len);
  for (let i = 0; i < seg; i++) {
    idx.push(oB + i, oB + i + 1, oT + i, oT + i, oB + i + 1, oT + i + 1);        // außen
    idx.push(iB + i, iT + i, iB + i + 1, iT + i, iT + i + 1, iB + i + 1);        // innen
    idx.push(oT + i, oT + i + 1, iT + i, iT + i, oT + i + 1, iT + i + 1);        // Stirn oben
    idx.push(oB + i, iB + i, oB + i + 1, iB + i, iB + i + 1, oB + i + 1);        // Schrägschnitt
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return kit.mergeParts([g]);
}

// ---------------------------------------------------------------- Display (CanvasTexture)
function drawDisplay(g, s, W, H) {
  const phase = String(s.phase ?? (s.powered === false ? 'Aus' : 'Bereit'));
  const steam = /dampf|milch/i.test(phase);
  const temp = num(steam ? s.steamTemp : s.blockTemp, steam ? 20 : 20);
  const bar = num(s.pressure, 0);
  const vol = num(s.cupVolume, 0) + num(s.milkFoam, 0);
  const err = /fehler/i.test(phase);
  g.fillStyle = '#06090d'; g.fillRect(0, 0, W, H);
  if (s.powered === false) { g.fillStyle = '#1a1e24'; g.font = '24px sans-serif'; g.textAlign = 'center'; g.fillText('Standby', W / 2, H / 2); g.textAlign = 'left'; return; }
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#111821'); grd.addColorStop(1, '#06090d');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // Kopfzeile
  g.fillStyle = err ? '#5a1612' : '#18222e'; g.fillRect(0, 0, W, 60);
  g.fillStyle = err ? '#ff6b5a' : '#d97b38'; g.font = 'bold 32px sans-serif'; g.textBaseline = 'middle';
  g.fillText(phase.slice(0, 18), 22, 31);
  g.fillStyle = '#8fa0b2'; g.font = '20px sans-serif'; g.textAlign = 'right';
  const t = num(s.t, 0); g.fillText(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`, W - 20, 31);
  g.textAlign = 'left';
  // Temperatur groß
  g.fillStyle = '#eef2f6'; g.font = 'bold 88px sans-serif';
  g.fillText(`${Math.round(temp)}°`, 24, 128);
  g.fillStyle = '#8fa0b2'; g.font = '20px sans-serif'; g.fillText(steam ? 'Dampf' : 'Brühwasser', 30, 186);
  // Druckanzeige (Bogen)
  const cx = 384, cy = 150, R = 74;
  g.lineWidth = 14; g.lineCap = 'round';
  g.strokeStyle = '#223040'; g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.8, Math.PI * 2.2); g.stroke();
  const f = clamp(bar / 15, 0, 1);
  g.strokeStyle = bar > 11 ? '#e8553f' : '#d97b38'; g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.8, Math.PI * (0.8 + 1.4 * f)); g.stroke();
  g.fillStyle = '#eef2f6'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center';
  g.fillText(bar.toFixed(1), cx, cy - 4);
  g.fillStyle = '#8fa0b2'; g.font = '18px sans-serif'; g.fillText('bar', cx, cy + 30);
  g.textAlign = 'left';
  // Menge + Fortschritt
  g.fillStyle = '#18222e'; g.fillRect(20, 232, W - 40, 70);
  g.fillStyle = '#eef2f6'; g.font = 'bold 40px sans-serif'; g.fillText(`${Math.round(vol)} ml`, 36, 268);
  const p = clamp(vol / 180, 0, 1);
  g.fillStyle = '#223040'; g.fillRect(220, 258, W - 260, 14);
  g.fillStyle = '#d97b38'; g.fillRect(220, 258, (W - 260) * p, 14);
  // Fußzeile: Softkeys
  const labels = ['Espresso', 'Kaffee', 'Cappuccino', 'Heißwasser'];
  g.font = '17px sans-serif'; g.textAlign = 'center';
  labels.forEach((l, i) => { const x = 20 + (i + 0.5) * ((W - 40) / 4); g.fillStyle = '#1c2733'; g.fillRect(x - 56, 322, 112, 40); g.fillStyle = '#b8c4d0'; g.fillText(l, x, 343); });
  g.textAlign = 'left';
}

// ---------------------------------------------------------------- Baugruppe
export function build(ctx) {
  const asm = registry.assembly('front', { name: 'Front (Bedienung, Auslauf, Schale)', number: '800', explode: [0, 0, 1], order: 80 });
  const P = (o) => registry.part(asm, o);

  // Materialien (Varianten)
  const M = {
    porcelain: mat.custom('ceramic', { color: 0xf8f6f1, roughness: 0.14 }, 'Porzellan glasiert'),
    smokePP: mat.custom('plasticGrey', { color: 0x4b5057, roughness: 0.32, transparent: true, opacity: 0.72, depthWrite: false }, 'PP rauchgrau transluzent'),
    trayPP: mat.custom('plasticBlack', { color: 0x1e1f22, roughness: 0.48 }, 'PP schwarz'),
    lightGuide: mat.custom('plasticNatural', { color: 0xf4f1ea, roughness: 0.3, transparent: true, opacity: 0.8 }, 'PC-Lichtleiter opal'),
    icon: mat.custom('led', { color: 0xffffff, emissive: 0xf2e8da, emissiveIntensity: 1.1 }, 'Symbol hinterleuchtet'),
    polyimide: mat.custom('plasticOrange', { color: 0xb5701c, roughness: 0.35 }, 'Polyimid-Folie'),
    crema: mat.custom('coffee', { color: 0x9a5a2c, roughness: 0.6 }, 'Crema'),
    stream: mat.custom('coffee', { color: 0x3a1d0c, roughness: 0.1 }, 'Kaffeestrahl'),
    trayWater: mat.custom('coffee', { color: 0x6b4a30, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }, 'Restwasser'),
    hotWater: mat.custom('steelPolished', { color: 0xd8e8f2, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.55 }, 'Heißwasser'),
    reedGlass: mat.custom('glass', {}, 'Glasröhrchen'),
  };

  // =====================================================================================
  // 1) BEDIENFELD (geneigt 15°) – lokales System: x rechts, y entlang Blende, z = Flächennormale
  // =====================================================================================
  const panelG = registry.group(asm, { name: 'Bedienfeld (geneigt)', pos: PANEL_POS, rot: [-TILT, 0, 0] });
  const KEYS = [[-4, 13], [14, 13], [-4, -13], [14, -13]];
  const TFT_X = -60, KNOB_X = 76;

  // 801 Rahmen: Frontplatte 2,5 mit Fenstern + umlaufender Rand 4 tief + Dome
  {
    const sh = kit.roundedRectShape(224, 66, 3);
    kit.perforate(sh, [
      kit.roundedRectShape(74, 56, 1.5, TFT_X, 0),
      ...KEYS.map(([x, y]) => kit.roundedRectShape(12.6, 12.6, 2, x, y)),
      { at: [KNOB_X, 0], d: 7.6 },
      ...[[-100, 29.5], [-100, -29.5], [-20, 29.5], [-20, -29.5]].map(([x, y]) => ({ at: [x, y], d: 2.2, segments: 12 })),
    ]);
    const plate = ext(sh, 2.5, -2.5, { bevel: 0.4, curveSegments: 4, bevelSegments: 1 });
    const rim = kit.rectLathe(224, 66, 3, [[1.2, 0, 0.3], [3, 0, 0.3], [3, 4, 0.4], [1.2, 4, 0.3]], { closed: true, cornerSegments: 4 });
    rim.rotateX(-Math.PI / 2);
    const bosses = [
      ...[[-12, 24], [-12, -24], [20, 24], [20, -24], [62, -14], [90, 14]].map(([x, y]) => zRing(2.5, 1.0, -2.5, -8.0, x, y, 16)), // Platinen-Dome
      ...[[-106, 26], [-106, -26], [106, 26], [106, -26]].map(([x, y]) => zRing(2.6, 1.0, -2.5, -13.0, x, y, 16)),                // Schalen-Dome
    ];
    const ribs = [kit.roundedBox(1.2, 58, 3, 0.4).translate(40, 0, -4)]; // Versteifungsrippe zwischen Tastenfeld und Drehgeber
    P({ number: '801', name: 'Bedienfeld-Rahmen', material: 'ABS', spec: '224 × 66 × 6, R3, Hochglanz, TFT-Fenster 74 × 56, 4 Tastenfenster 12,6², Dome für ST2,2', mesh: kit.mergeParts([plate, rim, ...bosses, ...ribs]), mat: 'plasticGloss', parent: panelG, explode: [0, 0, 45], step: 860 });
  }

  // 803 TFT 3,5" (Modul + Display-Fläche + FPC)
  let displayMat = mat.display, canvas = null, g2d = null, tex = null;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 384;
    g2d = canvas.getContext('2d');
    if (g2d) {
      tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      displayMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      displayMat.name = 'tftContent'; displayMat.userData = { key: 'tftContent', label: 'TFT-Anzeige' };
    }
  }
  {
    const body = kit.roundedBox(84, 62, 4.2, 0.6).translate(TFT_X, 0, -5.4);
    const bezel = kit.roundedBox(78, 58, 0.8, 0.3).translate(TFT_X, 0, -2.9);
    const screen = new THREE.PlaneGeometry(70, 52.5).translate(TFT_X, 0, -2.48);
    const fpc = kit.sweep([[-0.1, -13], [0.1, -13], [0.1, 13], [-0.1, 13]], [[TFT_X, -30.4, -5.5], [TFT_X, -30.4, -10.4], [TFT_X, -22.5, -10.4]], { bend: 1.4, up: [1, 0, 0] });
    P({ number: '803', name: 'TFT-Display 3,5" (320 × 240)', material: 'Glas', spec: 'Modul 84 × 62 × 5, aktiv 70 × 52,5, FPC 0,5 mm 40-pol., Befestigung 4× M2', mesh: [{ geo: body, mat: 'steelZinc' }, { geo: bezel, mat: 'display' }, { geo: screen, mat: displayMat }, { geo: fpc, mat: M.polyimide }], parent: panelG, explode: [0, 0, 22], step: 861 });
    for (const [x, y] of [[-100, 29.5], [-100, -29.5], [-20, 29.5], [-20, -29.5]]) norm.screw(asm, { iso: 'ISO 14581', size: 'M2x4', at: [x, y, 0], dir: [0, 0, -1], parent: panelG, step: 861.5 });
  }

  // 818 Symbol-Lichtleiter (4 Symbole) + 805 kapazitive Tasten + Kontaktfedern + LEDs
  {
    const icons = [];
    const cup = (cx, cy, w, h) => {
      const body = kit.polyShape([[cx - w / 2, cy - h / 2, 0.5], [cx + w / 2, cy - h / 2, 0.5], [cx + w / 2 + 0.4, cy + h / 2], [cx - w / 2 - 0.4, cy + h / 2]]);
      const hd = kit.circleShape(1.5, cx + w / 2 + 1.1, cy + 0.3, 16); hd.holes.push(kit.circleShape(0.8, cx + w / 2 + 1.1, cy + 0.3, 12));
      return [body, hd, kit.roundedRectShape(w + 3, 0.6, 0.3, cx + 0.4, cy - h / 2 - 0.9)];
    };
    const [k1, k2, k3, k4] = KEYS;
    icons.push(...cup(k1[0] - 0.8, k1[1], 3.6, 2.6));                                   // Espresso
    icons.push(...cup(k2[0] - 0.8, k2[1] - 0.5, 4.2, 4.6));                             // Kaffee
    icons.push(...cup(k3[0] - 0.8, k3[1] - 1, 4.4, 3.6));                               // Cappuccino
    for (let i = 0; i < 3; i++) icons.push(kit.circleShape(0.9, k3[0] - 2.2 + i * 1.4, k3[1] + 1.6, 12)); // Schaumhaube
    for (let i = 0; i < 3; i++) {                                                       // Heißwasser/Dampf: Wellen
      const pts = []; for (let j = 0; j <= 10; j++) { const y = -3 + j * 0.6; pts.push([k4[0] - 2 + i * 2 + Math.sin(j * 0.9) * 0.5, k4[1] + y]); }
      icons.push(kit.thickPolyline(pts, 0.5));
    }
    const iconGeo = kit.mergeParts(icons.map((s) => ext(s, 0.25, -0.3, { bevel: 0, curveSegments: 4 })));
    const guides = kit.mergeParts(KEYS.map(([x, y]) => kit.roundedBox(12.4, 12.4, 2.2, 1.8).translate(x, y, -1.4)));
    P({ number: '818', name: 'Symbol-Lichtleiter (4 Symbole)', material: 'PC', spec: 'PC opal 12,4² × 2,2, Symbole Espresso/Kaffee/Cappuccino/Heißwasser als Relief 0,25', mesh: [{ geo: guides, mat: M.lightGuide }, { geo: iconGeo, mat: M.icon }], parent: panelG, explode: [0, 0, 32], step: 862, cap: false });
    P({ number: '805', name: 'Kapazitive Taste (Elektrode)', material: 'Cu-ETP', spec: '12 × 12 × 1,5, Cu-Leitfläche auf PET, Federkontakt zur UI-Platine', mesh: kit.instance(kit.roundedBox(12, 12, 1.5, 0.4), KEYS.map(([x, y]) => ({ pos: [x, y, -3.25] })), mat.copper), parent: panelG, explode: [0, 0, 26], step: 863 });
    for (const [x, y] of KEYS) norm.spring(asm, { dOuter: 5, dWire: 0.3, length: 4, turns: 4, at: [x, y, -8], dir: [0, 0, 1], parent: panelG, step: 863.5, name: 'Kontaktfeder Taste Ø5×0,3×4' });
  }

  // 804 UI-Platine + Bauteile
  {
    const sh = kit.roundedRectShape(124, 54, 1, -38, 0);
    kit.perforate(sh, [[-12, 24], [-12, -24], [20, 24], [20, -24]].map(([x, y]) => ({ at: [x, y], d: 2.4, segments: 12 })));
    P({ number: '804', name: 'UI-Platine', material: 'FR-4', spec: '124 × 54 × 1,2, 4-lagig, kapazitive Tastenkontakte, LED-Hinterleuchtung, FFC- & FPC-Stecker', mesh: ext(sh, 1.2, -9.2, { bevel: 0.1, curveSegments: 6 }), mat: 'pcb', parent: panelG, explode: [0, 0, -14], step: 864 });
    // Touch-Controller SOIC-16 mit Beinchen
    const ic = kit.roundedBox(10, 4, 1.5, 0.15).translate(4, -6, -9.95);
    const legs = kit.instance(kit.box(0.42, 1.0, 0.25), Array.from({ length: 16 }, (_, i) => ({ pos: [4 - 4.445 + (i % 8) * 1.27, -6 + (i < 8 ? -2.4 : 2.4), -9.33] })), mat.tin);
    P({ number: '821', name: 'Touch-Controller (SOIC-16)', material: 'Epoxid', spec: '8-Kanal kapazitiv, I²C, 10 × 4 × 1,5', mesh: [{ geo: ic, mat: 'icBlack' }, legs], parent: panelG, explode: [0, 0, -20], step: 864.2 });
    // FFC-Stecker (Flachbandanschluss elec.ui) + FPC-Stecker TFT
    const ffcBody = kit.roundedBox(18, 5, 2.4, 0.2).translate(-75, 12, -10.4);
    const ffcLever = kit.roundedBox(17, 1.6, 1.0, 0.2).translate(-75, 14.2, -11.2);
    P({ number: '822', name: 'FFC-Steckverbinder 12-pol. (Flachbandanschluss)', material: 'PA66', spec: 'Raster 1,0 mm, ZIF, liegend', mesh: [{ geo: ffcBody, mat: 'plasticBeige' }, { geo: ffcLever, mat: 'plasticBlack' }], parent: panelG, explode: [0, 0, -20], step: 864.3 });
    P({ number: '823', name: 'FPC-Steckverbinder TFT 40-pol.', material: 'PA66', spec: 'Raster 0,5 mm, ZIF, Klappbügel', mesh: [{ geo: kit.roundedBox(28, 4, 1.8, 0.2).translate(TFT_X, -22.5, -10.1), mat: 'plasticBeige' }, { geo: kit.roundedBox(27, 1.2, 0.8, 0.2).translate(TFT_X, -20.6, -10.8), mat: 'plasticBlack' }], parent: panelG, explode: [0, 0, -20], step: 864.3 });
    P({ number: '824', name: 'LED Hinterleuchtung (PLCC-2)', material: 'Epoxid', spec: '3,5 × 2,8 × 1,9, warmweiß', mesh: kit.instance(kit.roundedBox(3.5, 2.8, 1.9, 0.3), KEYS.map(([x, y]) => ({ pos: [x, y - 4.6, -7.05] })), mat.led), parent: panelG, explode: [0, 0, 10], step: 864.1 });
    // passive SMD 0603
    const rnd = (i) => ((Math.sin(i * 91.7) * 43758.5) % 1 + 1) % 1;
    const smd = [];
    for (let i = 0; i < 28; i++) smd.push({ pos: [-96 + rnd(i) * 112, -22 + rnd(i + 50) * 44, -9.45], rot: [0, 0, rnd(i + 99) > 0.5 ? 90 : 0] });
    P({ number: '826', name: 'SMD-Bauteile 0603 (R/C)', material: 'Keramik', spec: '1,6 × 0,8 × 0,5', mesh: kit.instance(kit.box(1.6, 0.8, 0.5), smd, mat.ceramic), parent: panelG, explode: [0, 0, -18], step: 864.1 });
    for (const [x, y] of [[-12, 24], [-12, -24], [20, 24], [20, -24]]) norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [x, y, -9.2], dir: [0, 0, 1], parent: panelG, step: 864.5 });
    // FFC-Kabel aus der Rückschale heraus
    const ffc = kit.sweep([[-0.08, -5.5], [0.08, -5.5], [0.08, 5.5], [-0.08, 5.5]], [[-75, 12, -11.6], [-75, 12, -15], [-75, 7, -20]], { bend: 2, up: [1, 0, 0] });
    P({ number: '825', name: 'Flachbandkabel FFC 12-pol. (Abgang elec.ui)', material: 'PET', spec: 'Raster 1,0, Kontaktenden verzinnt, Länge bis Steuerplatine (Electronics)', mesh: ffc, mat: M.polyimide, parent: panelG, explode: [0, 0, -30], step: 869 });
  }

  // 820 Encoder-Platine + 819 Drehgeber + 844 Verbindungsleitung
  {
    const sh = kit.roundedRectShape(36, 36, 2, KNOB_X, 0);
    kit.perforate(sh, [{ at: [62, -14], d: 2.4, segments: 12 }, { at: [90, 14], d: 2.4, segments: 12 }]);
    P({ number: '820', name: 'Encoder-Platine', material: 'FR-4', spec: '36 × 36 × 1,2, Drehgeber + Taster', mesh: ext(sh, 1.2, -9.2, { bevel: 0.1, curveSegments: 6 }), mat: 'pcb', parent: panelG, explode: [0, 0, -14], step: 865 });
    for (const [x, y] of [[62, -14], [90, 14]]) norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [x, y, -9.2], dir: [0, 0, 1], parent: panelG, step: 865.5 });
    const can = kit.roundedBox(12.5, 13.5, 4.6, 0.4).translate(KNOB_X, 0, -5.3);
    const base = kit.roundedBox(12.5, 13.5, 0.6, 0.1).translate(KNOB_X, 0, -7.7);
    const bush = toZ(kit.thread(7, 0.75, 7.5, { segments: 20 })).translate(KNOB_X, 0, -3);
    const shaft = toZ(kit.lathe([[0, 0], [3, 0], [3, 10.5, 0.3], [0, 10.5]], { segments: 24 })).translate(KNOB_X, 0, 4.5);
    const pins = kit.instance(kit.box(0.8, 0.5, 3), [-2.5, 0, 2.5].map((x) => ({ pos: [KNOB_X + x, -7.5, -9.6] })).concat([-6, 6].map((y) => ({ pos: [KNOB_X + 6.5, y, -9.6] }))), mat.tin);
    P({ number: '819', name: 'Drehgeber mit Taster (Inkremental)', material: 'Stahl', spec: '24 Rasten/24 Impulse, Buchse M7 × 0,75, Achse Ø6 × 11 (D-Fläche), Hub 0,5', mesh: [{ geo: can, mat: 'steelZinc' }, { geo: base, mat: 'plasticBlack' }, { geo: bush, mat: 'brass' }, { geo: shaft, mat: 'steel' }, pins], parent: panelG, explode: [0, 0, -24], step: 865.2 });
    const nutSh = kit.hexShape(9); nutSh.holes.push(kit.circleShape(3.5, 0, 0, 24));
    P({ number: '843', name: 'Sechskantmutter M7 × 0,75 (Drehgeber)', material: 'CuZn39Pb3', spec: 'SW 9 × 2, vernickelt (Zubehör Drehgeber, nicht ISO 4032)', mesh: ext(nutSh, 2, 2, { bevel: 0.25, curveSegments: 8 }).translate(KNOB_X, 0, 0), mat: 'chrome', parent: panelG, explode: [0, 0, 30], step: 870 });
    const lead = kit.sweep([[-0.08, -3], [0.08, -3], [0.08, 3], [-0.08, 3]], [[59, 0, -10.0], [40, 0, -11.5], [25, 0, -10.0]], { up: [0, 1, 0] });
    P({ number: '844', name: 'Verbindungsleitung Encoder–UI (FFC 5-pol.)', material: 'PET', spec: 'Raster 1,0, Länge 36', mesh: lead, mat: M.polyimide, parent: panelG, explode: [0, 0, -22], step: 865.4 });
  }

  // 802 Schutzscheibe (PMMA) – mit Bohrung für Drehgeberbuchse
  {
    const sh = kit.roundedRectShape(224, 66, 3); sh.holes.push(kit.circleShape(4.2, KNOB_X, 0, 32));
    P({ number: '802', name: 'Schutzscheibe (Frontglas)', material: 'PMMA', spec: '224 × 66 × 2,0, Kanten facettiert 0,4, rückseitig verklebt (VHB 0,2)', mesh: ext(sh, 2, 0, { bevel: 0.4, curveSegments: 8 }), mat: 'glass', parent: panelG, explode: [0, 0, 62], step: 866, cap: false });
  }

  // 816 Rückschale (Frontblende) mit Rastnasen + 827 Kabeltülle
  {
    const shell = kit.rectLathe(224, 66, 3, [[0, 16], [3, 16, 1.5], [3, 4, 0.3], [1.2, 4, 0.2], [1.2, 14.2, 0.8], [0, 14.2]], { cornerSegments: 4 });
    shell.rotateX(-Math.PI / 2);
    const hooks = [-80, 0, 80].map((x) => kit.mergeParts([kit.roundedBox(10, 2.2, 3, 0.4).translate(x, 34, -9), kit.extrude(kit.polyShape([[-5, 0], [5, 0], [5, 1.2], [-5, 0.2]]), 3).rotateX(Math.PI / 2).translate(x, 35.1, -7.5)]));
    const domes = [[-106, 26], [-106, -26], [106, 26], [106, -26]].map(([x, y]) => zRing(2.6, 1.2, -14.2, -16, x, y, 16));
    P({ number: '816', name: 'Bedienfeld-Rückschale (Frontblende)', material: 'ABS', spec: '224 × 66 × 12, Wand 1,8, 3 Rastnasen 10 × 2 zum Gehäuse, Durchbruch FFC', mesh: kit.mergeParts([shell, ...hooks, ...domes]), mat: 'plasticDark', parent: panelG, explode: [0, 0, -48], step: 868 });
    for (const [x, y] of [[-106, 26], [-106, -26], [106, 26], [106, -26]]) norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [x, y, -16], dir: [0, 0, 1], parent: panelG, step: 868.5 });
    const gr = kit.rectLathe(15, 3.2, 1.2, [[0.4, 0], [1.6, 0, 0.3], [1.6, 3.6, 0.3], [0.4, 3.6]], { closed: true, cornerSegments: 3 });
    gr.rotateX(-Math.PI / 2); gr.translate(-75, 12, -13.4);
    P({ number: '827', name: 'Kabeltülle FFC', material: 'TPE', spec: 'Schlitz 12 × 0,6, Rahmen 15 × 3,2', mesh: gr, mat: 'rubber', parent: panelG, explode: [0, 0, -36], step: 868.6 });
  }

  // 806 Drehdrücksteller-Knopf (Rändel 24 Rippen) + Gewindestift
  let knob;
  {
    const skirt = kit.lathe([[7, 0], [14.5, 0, 0.5], [14.5, 4, 0.2], [7, 4]], { segments: 48, closed: true });
    const grip = kit.knurl(30, 7.4, { pitch: (Math.PI * 30) / 24, depth: 0.9, type: 'straight' }).translate(0, 4, 0);
    const cap = kit.lathe([[0, 11.2], [13.8, 11.2], [14.6, 12, 0.8], [14.2, 13.6, 0.6], [12, 14], [0, 13.4]], { segments: 48 });
    const geo = toZ(kit.mergeParts([skirt, grip, cap])).translate(0, 0, 3);
    const mark = kit.roundedBox(1.2, 7, 0.4, 0.2).translate(0, 7.5, 16.6);
    knob = P({ number: '806', name: 'Drehdrücksteller-Knopf', material: 'PA66', spec: 'Ø30 × 14, Rändelung 24 Rippen, Alu-Optik, D-Bohrung Ø6, Leuchtmarke', mesh: [{ geo, mat: 'aluAnodizedBlack' }, { geo: mark, mat: M.icon }], pos: [KNOB_X, 0, 0], parent: panelG, explode: [0, 0, 85], step: 871 });
    norm.setScrew(asm, { size: 'M3x4', at: [0, 14.5, 5], dir: [0, -1, 0], parent: knob, step: 871.5 });
  }

  // =====================================================================================
  // 2) KOMBI-AUSLAUF – feste Führung (810) + Schlitten (slideG, lokal y = 0 an Düsenspitze)
  // =====================================================================================
  {
    // Führungsschiene: Querschnitt (Grundplatte + T-Steg) entlang Y, Rastkerben im Kopf, Zahnstange m1
    // flat(): Shape-Koordinaten (x, −z)
    const base = flat(kit.polyShape([[-12, 134, 1], [12, 134, 1], [12, 138, 0.4], [-12, 138, 0.4]].map(([x, z, f]) => [x, -z, f])), 129.5, 110, 0, 0, { bevel: 0.5 });
    const stem = flat(kit.polyShape([[-5, 137.6], [5, 137.6], [5, 141.2], [-5, 141.2]].map(([x, z]) => [x, -z])), 128, 110.8, 0, 0, { bevel: 0.2 });
    // Kopf mit Rastkerben: Seitenprofil (Welt-y, Welt-z)
    const head = [[110.8, 141], [238.7, 141], [238.7, 144, 0.5]];
    const notchY = DETENTS.map((h) => GRID_Y + h + DETENT_Y).sort((a, b) => b - a);
    for (const y of notchY) head.push([y + 1.6, 144], [y, 143, 0.3], [y - 1.6, 144]);
    head.push([110.8, 144, 0.5]);
    const headG = sideExtrude(kit.polyShape(head), 16, -8, { bevel: 0.3, curveSegments: 4 });
    // Zahnstange m1 an der rechten Grundplattenkante (x 12 … 15,5)
    const rack = [], m = 1, p = Math.PI * m, tA = Math.tan(20 * DEG);
    const y0 = 116, y1 = 233;
    rack.push([y0, 12]);
    for (let y = y0 + 0.4; y + p < y1; y += p) {
      const c = y + p / 2;
      rack.push([c - p / 4 - 1.25 * tA, RACK_PITCH_X - 1.25], [c - p / 4 + 1.0 * tA - 0.0, RACK_PITCH_X + 1.0], [c + p / 4 - 1.0 * tA, RACK_PITCH_X + 1.0], [c + p / 4 + 1.25 * tA, RACK_PITCH_X - 1.25]);
    }
    rack.push([y1, RACK_PITCH_X - 1.25], [y1, 12]);
    const rackG = kit.extrude(kit.polyShape(rack), 4, { bevel: 0.1, curveSegments: 2 });
    kit.xform(rackG, new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)));
    rackG.translate(0, 0, 134);
    // Höhenskala als Relief (Striche je Raststufe) auf linkem Flansch
    const ticks = notchY.map((y, i) => kit.roundedBox(i % 2 ? 3 : 5, 0.7, 0.4, 0.15).translate(-9, y, 138.2));
    P({ number: '810', name: 'Führungsschiene Auslauf mit Zahnstange', material: 'PA66-GF30', spec: 'Schiene 129,5 × 24 × 10, T-Führung 16 × 3, 6 Rastkerben (Hub 70–140, Teilung 14), Zahnstange m1, Skala als Relief', mesh: kit.mergeParts([base, stem, headG, rackG, ...ticks]), mat: 'plasticDark', explode: [0, 0, -30], step: 800 });
    for (const y of [113.5, 236.5]) for (const x of [-8.5, 8.5]) norm.screw(asm, { iso: 'ISO 14580', size: 'M3x6', at: [x, y, 138], dir: [0, 0, -1], step: 800.5 });
  }

  const slideG = registry.group(asm, { name: 'Auslauf-Schlitten', pos: [0, GRID_Y + H_DEF, 0] });
  let gearPart;
  {
    // 807 Schlitten-Körper: unterer Ring (y 8…13) + obere Wände mit Aussparung für den Venturi (milk.js) + Deckplatte
    // Plan-Koordinaten (x, s) mit s = 176 − z; Aussparung x −8…26, z ≥ 164 (s ≤ 12)
    const ringLow = kit.rectLathe(78, 60, 14, [[11.5, 8, 0.4], [14, 8, 1.2], [14, 13], [11.5, 13]], { closed: true, cornerSegments: 8 }).translate(0, 0, 176);
    const outerU = [[-39, 30, 14], [39, 30, 14], [39, -30, 12], [26, -30, 1], [26, 12, 1.5], [-8, 12, 1.5], [-8, -30, 1], [-39, -30, 12]];
    const innerU = [[-36.5, 27.5, 11.5], [36.5, 27.5, 11.5], [36.5, -27.5, 9.5], [28.5, -27.5, 0.5], [28.5, 14.5, 0.5], [-10.5, 14.5, 0.5], [-10.5, -27.5, 0.5], [-36.5, -27.5, 9.5]];
    const wallsUp = flat(kit.polyShape(outerU, [innerU]), 38.2, 12.9, 0, 176, { bevel: 0.2, curveSegments: 6 });
    const walls = kit.mergeParts([ringLow, wallsUp]);
    const topSh = kit.polyShape(outerU, [kit.circleShape(4.2, -24, -14, 20).getPoints().map((q) => [q.x, q.y])]);
    const top = flat(topSh, 3, 51, 0, 176, { bevel: 1.2, curveSegments: 10 });
    const domes = [-30, 30].map((x) => kit.ring(3, 1.0, 41, { segments: 16 }).translate(x, 10, 196));
    const detBoss = zRing(4, 2.2, 156, 148.5, 0, DETENT_Y, 20);
    P({ number: '807', name: 'Kombi-Auslauf Schlitten (Körper)', material: 'PA66-GF30', spec: '78 × 46 × 60, Wand 2,5, R14, Dome ST2,2, frontseitige Aussparung 34 × 42 für Venturi-Aufschäumer (milk.js), Rastkugelbohrung', mesh: kit.mergeParts([walls, top, ...domes, detBoss]), mat: 'plasticSilver', parent: slideG, explode: [0, 0, 40], step: 840 });

    // 829 Gleitschuh (POM) mit T-Nut
    const shoe = kit.polyShape([[-13, 138.5, 0.4], [-5.5, 138.5], [-5.5, 140.6], [-8.5, 140.6], [-8.5, 144.4], [8.5, 144.4], [8.5, 140.6], [5.5, 140.6], [5.5, 138.5], [13, 138.5, 0.4], [13, 146], [-13, 146]].map(([x, z, f]) => [x, -z, f ?? 0]));
    P({ number: '829', name: 'Gleitschuh Schlitten', material: 'POM', spec: 'C-Profil 26 × 7,5 × 44, T-Nut 17 × 3,8, Spiel 0,2', mesh: flat(shoe, 44, 8, 0, 0, { bevel: 0.3, curveSegments: 4 }), mat: 'plasticWhite', parent: slideG, explode: [0, 0, -25], step: 841 });

    // Rastung: Kugel + Feder + Gewindestift als Verschluss
    P({ number: '828', name: 'Rastkugel Ø4', material: '1.4401', spec: 'Ø4 G28, gegen Kerben der Führungsschiene', mesh: kit.lathe(Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [Math.cos(a) * 2, Math.sin(a) * 2]; }), { segments: 20 }).rotateX(Math.PI / 2).translate(0, DETENT_Y, 145.6), mat: 'steelPolished', parent: slideG, explode: [0, 0, -15], step: 842 });
    norm.spring(asm, { dOuter: 3.6, dWire: 0.4, length: 4.4, turns: 4, at: [0, DETENT_Y, 147.6], dir: [0, 0, 1], parent: slideG, step: 842.3, name: 'Rastfeder Ø3,6×0,4×4,4' });
    norm.setScrew(asm, { size: 'M4x4', at: [0, DETENT_Y, 156], dir: [0, 0, -1], parent: slideG, step: 842.5 });

    // 839 Rotationsdämpfer + 840 Ritzel (z10, m1) auf Zahnstange
    const gx = RACK_PITCH_X + GEAR_R, gy = 20;
    const hous = kit.mergeParts([zCyl(6, 146, 138, gx, gy, { segments: 28, fillet: 0.6 }), kit.roundedBox(12, 10, 2.5, 0.6).translate(gx - 4, gy, 144.75), zCyl(1.5, 138.2, 134.6, gx, gy, { segments: 12 })]);
    P({ number: '839', name: 'Rotationsdämpfer (Silikonöl)', material: 'PA66', spec: 'Ø12 × 8, Dämpfmoment 0,3 N·cm, sanftes Absenken des Schlittens', mesh: hous, mat: 'plasticBlack', parent: slideG, explode: [10, 0, -10], step: 843 });
    const gear = kit.gear(10, 1, 3, { bore: 3 });
    gearPart = P({ number: '840', name: 'Dämpfer-Ritzel z10 m1', material: 'POM', spec: 'z = 10, m = 1, b = 3, kämmt mit Zahnstange 810', mesh: gear, mat: 'plasticWhite', pos: [gx, gy, 134.5], parent: slideG, explode: [12, 0, -10], step: 843.2 });

    // 830 Venturi-Aufnahme: 2 Gewindeeinsätze M2,5 in der Anlagewand (z 164) für die Halteklammer von milk.js + O-Ring am Schaumauslauf
    const insert = toZ(kit.lathe([[1.1, 0], [1.9, 0, 0.2], [1.7, 1], [1.9, 2], [1.7, 3], [1.9, 4, 0.2], [1.1, 4]], { segments: 16, closed: true })).translate(0, 0, 160.2);
    P({ number: '830', name: 'Venturi-Aufnahme (Gewindeeinsatz M2,5)', material: 'CuZn39Pb3', spec: 'Rändeleinsatz M2,5 × 4, warm eingebettet, Anlagefläche z 164 für Halteklammer Venturi 605 (Schrauben −Z)', mesh: kit.instance(insert, [[2, 34], [16, 34]].map(([x, y]) => ({ pos: [x, y, 0] })), mat.brass), parent: slideG, explode: [0, 0, 25], step: 844 });
    norm.oring(asm, { id: 6, cs: 1.5, at: [0, 11, MILK_Z], dir: [0, 1, 0], parent: slideG, step: 844.5 });

    // 808 Kaffeeauslauf: Schlauchtülle, Y-Verteiler, 2 Düsen
    const tr = 2.0, ro = 4.0;
    const trunk = kit.hose([[-24, 52, 190], [-24, 24, 190], [-24, 24, NOZ_Z], [NOZ_X, 24, NOZ_Z], [NOZ_X, 8.6, NOZ_Z]], ro, tr, { bend: 6, radial: 16 });
    const branch = kit.hose([[-NOZ_X, 24, NOZ_Z], [-NOZ_X, 8.6, NOZ_Z]], ro, tr, { bend: 4, radial: 16 });
    const tee = kit.lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + (i / 8) * Math.PI; return [Math.cos(a) * 4.6, Math.sin(a) * 4.6]; }), { segments: 16 }).translate(-NOZ_X, 24, NOZ_Z);
    const barb = kit.lathe([[2, 49], [4.4, 49], [4.4, 54.8], [3, 54.8], [3.45, 57], [2.95, 57.2], [3.35, 59.6, 0.2], [2, 60]], { segments: 24, closed: true }).translate(-24, 0, 190);
    const nozzle = kit.lathe([[1.6, 0], [2.6, 0, 0.3], [3.2, 1.2], [4.6, 5.5], [5, 9.6, 0.4], [1.9, 9.6]], { segments: 28, closed: true });
    const noz = [-NOZ_X, NOZ_X].map((x) => nozzle.clone().translate(x, 0, NOZ_Z));
    P({ number: '808', name: 'Kaffeeauslauf mit Y-Verteiler (2 Düsen)', material: 'PA66', spec: 'Schlauchtülle Ø6, Verteiler Ø8/4, 2 Düsen Ø4 mit Abtropfkante, Abstand 28', mesh: kit.mergeParts([trunk, branch, tee, barb, ...noz]), mat: 'plasticBlack', parent: slideG, explode: [0, -30, 20], step: 845 });

    // 809 Milch-/Schaumdüse: Edelstahl-Steigrohr mit Schrägschnitt + Düsenhülse
    const tube = bevelTube(3, 2, 15, 30, 24).translate(0, -3, MILK_Z);
    const sleeve = kit.lathe([[3.05, 0.5], [4.2, 0.5, 0.4], [6, 6.8], [6, 8, 0.3], [3.05, 8]], { segments: 32, closed: true }).translate(0, 0, MILK_Z);
    P({ number: '809', name: 'Milch-/Schaumdüse mit Steigrohr', material: '1.4301', spec: 'Rohr Ø6 × 4 × 15 mit Schrägschnitt 30°, Düsenhülse POM Ø12, steckt im Schaumauslauf Venturi 605 (milk.frother.out)', mesh: [{ geo: tube, mat: 'steelPolished' }, { geo: sleeve, mat: 'plasticWhite' }], parent: slideG, explode: [0, -45, 0], step: 846 });

    // 831 Bodenplatte + Schrauben
    const bp = kit.roundedRectShape(72.6, 54.6, 11.2);
    bp.holes.push(kit.circleShape(5.3, -NOZ_X, 176 - NOZ_Z, 24), kit.circleShape(5.3, NOZ_X, 176 - NOZ_Z, 24), kit.circleShape(3.3, 0, 176 - MILK_Z, 20), kit.circleShape(1.3, -30, -20, 10), kit.circleShape(1.3, 30, -20, 10));
    P({ number: '831', name: 'Bodenplatte Schlitten', material: 'PA66-GF30', spec: '72,6 × 54,6 × 2, Durchbrüche Düsen Ø10,6 / Milch Ø6,6', mesh: flat(bp, 2, 8, 0, 176, { bevel: 0.4, curveSegments: 8 }), mat: 'plasticDark', parent: slideG, explode: [0, -60, 0], step: 847 });
    for (const x of [-30, 30]) norm.tappingScrew(asm, { size: 'ST2.2x6.5', at: [x, 8, 196], dir: [0, 1, 0], parent: slideG, step: 847.5 });

    // 817 Blende Auslauf (Chromoptik) mit Rastnasen
    const bl = kit.mergeParts([kit.roundedBox(28, 18, 2, 0.9).translate(-23.5, 42, 207), kit.roundedBox(11, 18, 2, 0.9).translate(32.5, 42, 207), ...[-23.5, 32.5].map((x) => kit.roundedBox(5, 3, 2.4, 0.3).translate(x, 42, 205.2))]);
    P({ number: '817', name: 'Blende Auslauf', material: 'ABS', spec: '2-teilig 28 + 11 × 18 × 2 (beidseits der Venturi-Aussparung), galvanisch verchromt, 2 Rastnasen', mesh: bl, mat: 'chrome', parent: slideG, explode: [0, 0, 30], step: 848 });
  }

  // =====================================================================================
  // 3) SCHALE / TRESTER / TASSE – zwei Einschübe (trayG, trestG, ziehen getrennt nach +Z heraus)
  // =====================================================================================
  // Aufteilung der unteren Front (zwei getrennte Einschübe, Fuge x 55,75…57,25 mit Fugensteg housing 128 dahinter):
  //   links/Mitte  x −112…55,75: Schaleneinschub (trayG) – Schale, Gitter, Schwimmer, Tasse, L-förmige Schalenblende 838
  //   rechts       x 57,25…112 : Tresterbehälter (trestG) – eigene Frontblende 847 mit Griffmulde, Behälter läuft auf
  //                              Führungsleisten 848 bis unter die Brühgruppe (Puckfall durch Halteplatte 423 bei x ≈ 86, z ≈ 30)
  const trayG = registry.group(asm, { name: 'Schalen-Einschub', pos: [0, 0, 0] });
  const trestG = registry.group(asm, { name: 'Trester-Einschub', pos: [0, 0, 0] });
  const TZ = 135; // Mitte Schale (z)
  const TX0 = -110, TX1 = 54, TW = TX1 - TX0, TCX = (TX0 + TX1) / 2; // Schale x −110…54
  const TRAY_Y0 = 15;     // Unterkante Schale/Trester (über Bodenrahmen y 13,5, frei von Bodenwanne/Füßen)
  const FLOAT_Y = TRAY_Y0 + 3; // Schwimmer-Ruhelage (auf dem Schalenboden)
  const BL_TOP = 90.5;    // Oberkante beider Blenden (Frontrahmen 118 ab y 92 → Fuge 1,5)
  const JL = 55.75, JR = 57.25; // Fuge zwischen Schalen- und Trester-Blende
  // 811 Abtropfschale PP
  P({ number: '811', name: 'Abtropfschale', material: 'PP', spec: `${TW} × 25 × 150, Wand 2,5, Boden 2,5, Auflageabsatz für Rost, Volumen ≈ 0,4 l`, mesh: kit.rectLathe(TW, 150, 12, [[0, TRAY_Y0], [12, TRAY_Y0, 3], [12, 40, 1.2], [9.5, 40, 0.8], [9.5, 26, 0.5], [8, 25, 0.5], [8, TRAY_Y0 + 2.5, 2], [0, TRAY_Y0 + 2.5]], { cornerSegments: 8 }).translate(TCX, 0, TZ), mat: M.trayPP, parent: trayG, explode: [0, -20, 40], step: 820 });
  // 838 Schalen-Frontblende (L-förmig): unterer Streifen y 6…41 unter dem Tassenraum bis zur Trester-Fuge, linker Flügel bis
  // y 90,5 (Unterkante Brühnische 90,6); rechts davon liegt die Trester-Blende 847.
  const NIX = 55; // halbe Nischenbreite (housing 118)
  {
    const sh = kit.polyShape([[-112, 6, 3], [-32, 6, 2], [-27, 13, 3], [27, 13, 3], [32, 6, 2], [JL, 6, 1.5], [JL, 41, 1.5], [-NIX, 41, 5], [-NIX, BL_TOP, 1], [-112, BL_TOP, 8]]);
    const front = ext(sh, 4, 210, { bevel: 0.8, curveSegments: 8 });
    const line = kit.roundedBox(150, 1.0, 0.5, 0.2).translate(-30, 33, 214.1);
    const clips = [-80, 20].map((x) => kit.roundedBox(10, 4, 3, 0.5).translate(x, 30, 208.6));
    const ribs = [-100, -75].map((x) => kit.roundedBox(1.2, 40, 3, 0.4).translate(x, 64, 208.6));
    P({ number: '838', name: 'Schalen-Frontblende', material: 'PP', spec: '168 × 84,5 × 4 L-förmig (Streifen 111 × 35 unter dem Tassenraum + Flügel links 57 × 84,5), Hochglanz, Griffmulde 54 × 7, Zierlinie als Relief, 2 Rasthaken, 2 Rippen', mesh: kit.mergeParts([front, line, ...clips, ...ribs]), mat: 'plasticGloss', parent: trayG, explode: [0, 0, 55], step: 821 });
    // 845 Nischen-Unterteil: Wangen + Rückwand setzen die Brühnische (housing 118/119) bis aufs Gitter fort
    const cheeks = [-1, 1].map((sx) => kit.roundedBox(2.5, 49, 83.5, 0.6).translate(sx * (NIX - 1.25), 65.5, 171.75));
    const back = kit.roundedBox(2 * NIX, 49, 2.5, 0.6).translate(0, 65.5, 128.75);
    const feet = [-1, 1].map((sx) => kit.roundedBox(8, 1.2, 8, 0.4).translate(sx * (NIX - 5), 41.6, 133));
    P({ number: '845', name: 'Nischen-Unterteil Schaleneinschub', material: 'PP', spec: 'Wangen 2,5 × 49 × 83,5 + Rückwand 110 × 49 × 2,5, mit Blende 838 verschweißt, deckt den Raum hinter der Tasse (Ablauf) und die Flanke zum Tresterbehälter ab', mesh: kit.mergeParts([...cheeks, back, ...feet]), mat: M.trayPP, parent: trayG, explode: [0, 25, 70], step: 821.5 });
  }
  // 837 Schwimmer-Führungsrohr + 813 Schwimmer (vorne links, Sichtloch im Gitter)
  const FL = [-90, 185];
  P({ number: '837', name: 'Schwimmer-Führungsrohr', material: 'PP', spec: 'Ø24 / Ø21,6 × 19,5, 4 Durchflussschlitze, eingeklipst', mesh: kit.mergeParts([kit.ring(12, 10.8, 19.5, { segments: 24 }).translate(FL[0], TRAY_Y0 + 2.5, FL[1]), ...[0, 90, 180, 270].map((a) => kit.roundedBox(2.4, 6, 2, 0.4).translate(FL[0] + Math.cos(a * DEG) * 12.4, TRAY_Y0 + 5.5, FL[1] + Math.sin(a * DEG) * 12.4))]), mat: M.trayPP, parent: trayG, explode: [0, 20, 40], step: 822 });
  const float = (() => {
    const body = kit.lathe([[4, 0], [9.6, 0, 1.5], [9.8, 16, 1.5], [4, 16], [4, 14.8], [8.6, 14.8, 0.8], [8.6, 1.2, 0.8], [4, 1.2]], { segments: 32, closed: true });
    const stem = kit.lathe([[0, 15], [4, 15], [4, 16.2, 0.6], [0, 17]], { segments: 24 }); // Anzeigekappe: ragt bei voller Schale durch das Sichtloch
    const core = kit.cylinder(4, 15, { segments: 20 });
    const mag = kit.cylinder(3, 3, { segments: 16 }).translate(0, 1.4, 0);
    return P({ number: '813', name: 'Schwimmer Abtropfschale (Füllstandsanzeige)', material: 'PP', spec: 'Ø20 × 17, Hohlkörper Wand 1,2, rote Anzeigekappe Ø8, Magnet Ø6 × 3 NdFeB', mesh: [{ geo: body, mat: 'plasticWhite' }, { geo: core, mat: 'plasticWhite' }, { geo: stem, mat: 'plasticRed' }, { geo: mag, mat: 'chrome' }], pos: [FL[0], FLOAT_Y, FL[1]], parent: trayG, explode: [0, 50, 0], step: 823 });
  })();
  // 832 Kontaktstifte + 833 Magnet (Präsenz)
  const PINS = [-64, -44];
  P({ number: '832', name: 'Kontaktstift Füllstand', material: '1.4301', spec: 'Ø3 × 16, Bund Ø5, eingepresst in Rückwand, Elektrode „Schale voll“', mesh: kit.instance(toZ(kit.lathe([[0, 0], [1.5, 0, -0.4], [1.5, 9.5], [2.5, 9.5, 0.3], [2.5, 10.5, 0.3], [1.5, 10.5], [1.5, 16, 0.4], [0, 16]], { segments: 20 })).translate(0, 20, 52), PINS.map((x) => ({ pos: [x, 0, 0] })), mat.steelPolished), parent: trayG, explode: [0, 0, -20], step: 824 });
  P({ number: '833', name: 'Magnet Schalenerkennung', material: 'NdFeB', spec: 'Ø6 × 3, N35, vernickelt, eingeklebt', mesh: zCyl(3, 63, 60, -24, 20, { segments: 20, chamfer: 0.2 }), mat: 'chrome', parent: trayG, explode: [0, 0, -15], step: 824.2 });
  // 815 Tassenabstellung (Stützrost) + 812 Abstellgitter Edelstahl
  {
    const GW = TW - 6;
    const tRod = kit.cylinder(3, GW - 8, { segments: 12, chamfer: 0.5 }).translate(0, -(GW - 8) / 2, 0).rotateZ(-Math.PI / 2).translate(TCX, 36, 0);
    const lRod = toZ(kit.cylinder(3, 136, { segments: 12, chamfer: 0.5 }).translate(0, -68, 0)).translate(0, 30, TZ);
    const ti = kit.instance(tRod, [75, 95, 115, 135, 155, 175, 195].map((z) => ({ pos: [0, 0, z] })), mat.plasticGrey);
    const li = kit.instance(lRod, [-90, -50, -10, 30].map((x) => ({ pos: [x, 0, 0] })), mat.plasticGrey);
    const frame = kit.rectLathe(GW, 144, 10, [[8, 25], [10, 25, 0.4], [10, 33, 0.4], [8, 33]], { closed: true, cornerSegments: 6 }).translate(TCX, 0, TZ);
    P({ number: '815', name: 'Tassenabstellung (Stützrost)', material: 'ABS', spec: `${GW} × 14 × 144, Gitterstäbe Ø6 (7 quer, 4 längs), Rahmen 2 × 8, trägt Abstellgitter`, mesh: [ti, li, { geo: frame, mat: 'plasticGrey' }], parent: trayG, explode: [0, 35, 0], step: 825 });
    const sh = kit.roundedRectShape(GW, 144, 8);
    const fx = FL[0] - TCX, fs = TZ - FL[1];
    kit.perforate(sh, { grid: [17, 15], pitch: [9, 9], d: 5, center: [0, 0], stagger: true, segments: 10, clip: (x, y) => Math.abs(x) < GW / 2 - 7 && Math.abs(y) < 64 && Math.hypot(x - fx, y - fs) > 11 });
    sh.holes.push(kit.circleShape(6, fx, fs, 24));
    const plate = flat(sh, 1, GRID_Y - 1, TCX, TZ, { bevel: 0 });
    const rim = kit.rectLathe(GW, 144, 8, [[7.2, GRID_Y - 4.5], [8, GRID_Y - 4.5, 0.3], [8, GRID_Y - 0.9, 0.6], [7.2, GRID_Y - 0.9]], { closed: true, cornerSegments: 6 }).translate(TCX, 0, TZ);
    P({ number: '812', name: 'Abstellgitter Edelstahl (gestanzt)', material: '1.4301', spec: `${GW} × 144 × 1,0, Rundloch Ø5 versetzt Teilung 9, Bördelrand 4,5, Sichtloch Schwimmer Ø12`, mesh: kit.mergeParts([plate, rim]), mat: 'steelBrushed', parent: trayG, explode: [0, 60, 0], step: 826 });
  }

  // ---- Tresterbehälter (eigener Einschub rechts) --------------------------------------------------------------
  // Unterteil (Puckraum) x 58,5…111,5, z −34…200, y 15…58,5 (unter der Halteplatte 423, y 60); Haube vorne z 133…200 bis
  // y 87 (hinter Kaffeeschlauch/Auslassnippel der Brühgruppe, z ≤ 130); Frontkappe 847 z 200…214 mit Griffmulde.
  const BX0 = 58.5, BX1 = 111.5, BXC = (BX0 + BX1) / 2, BW = BX1 - BX0;
  const BZ0 = -34, BZ1 = 200, TR_TOP = 58.5, HOOD_Z0 = 133, HOOD_TOP = 87;
  {
    const lower = kit.rectLathe(BW, BZ1 - BZ0, 6, [[0, TRAY_Y0], [6, TRAY_Y0, 2], [6, TR_TOP - 1.5, 0.6], [6.4, TR_TOP, 0.4], [3.8, TR_TOP, 0.4], [3.8, TRAY_Y0 + 2.2, 1.5], [0, TRAY_Y0 + 2.2]], { cornerSegments: 6 }).translate(BXC, 0, (BZ0 + BZ1) / 2);
    const hood = kit.rectLathe(BW, BZ1 - HOOD_Z0, 6, [[0, HOOD_TOP], [6, HOOD_TOP, 1.5], [6, TR_TOP - 2], [3.8, TR_TOP - 2], [3.8, HOOD_TOP - 2.2, 1], [0, HOOD_TOP - 2.2]], { cornerSegments: 6 }).translate(BXC, 0, (HOOD_Z0 + BZ1) / 2);
    // Prallrippe: hält die Pucks im Puckraum unter dem Schacht
    const baffle = kit.roundedBox(BW - 5, 14, 1.6, 0.6).translate(BXC, TRAY_Y0 + 9, 120);
    P({ number: '814', name: 'Tresterbehälter', material: 'PP', spec: `${BW} × 72 × ${BZ1 - BZ0}, Wand 2,2, PP rauchgrau, Puckraum 49 × 41 × 140 (12 Pucks ≈ 0,5 l), Haube vorne, Prallrippe, Boden gleitet auf Führungsleisten 848; Öffnung oben unter dem Tresterschacht der Brühgruppe, einzeln nach vorn ausziehbar (${TRESTER_PULL} mm)`, mesh: kit.mergeParts([lower, hood, baffle]), mat: M.smokePP, parent: trestG, explode: [30, 40, 50], step: 828, cap: false });
  }
  // 847 Trester-Frontblende (Frontkappe): Sichtplatte x 57,25…112, y 6…90,5, z 210…214 mit Griffmulde + Zarge z 200…210
  {
    const GR = { x: 85, y: 76, w: 34, h: 9 };
    const sh = kit.polyShape([[JR, 6, 1.5], [112, 6, 3], [112, BL_TOP, 8], [JR, BL_TOP, 1.5]], [kit.roundedRectShape(GR.w, GR.h, 4, GR.x, GR.y).getPoints().map((q) => [q.x, q.y])]);
    const plate = ext(sh, 4, 210, { bevel: 0.8, curveSegments: 8 });
    const R = 4, zW = 1.8;
    const skirt = kit.rectLathe(BW, HOOD_TOP - TRAY_Y0, R, [[R - zW, 0], [R, 0], [R, 10], [R - zW, 10]], { closed: true, cornerSegments: 4 }).rotateX(Math.PI / 2).translate(BXC, (HOOD_TOP + TRAY_Y0) / 2, 200);
    const pocket = kit.rectLathe(GR.w + 3, GR.h + 3, 5.5, [[0, 0], [5.5, 0, 1], [5.5, 7.5], [4, 7.5], [4, 1.5, 0.8], [0, 1.5]], { cornerSegments: 6 }).rotateX(Math.PI / 2).translate(GR.x, GR.y, 202.6);
    const line = kit.roundedBox(42, 1.0, 0.5, 0.2).translate(86, 33, 214.1);              // Zierlinie (fluchtet mit 838)
    const icon = [-1, 0, 1].map((i) => kit.roundedBox(6, 1.2, 0.4, 0.5).translate(85 + i * 7.5, 52, 214.1)); // Puck-Symbol (3 Striche)
    P({ number: '847', name: 'Trester-Frontblende mit Griffmulde', material: 'PP', spec: '54,75 × 84,5 × 4, Hochglanz wie 838, Griffmulde 34 × 9 × 7,5 R4 oben, Zarge 53 × 72 × 10 (Wand 1,8) auf Behälter 814 verrastet, Zierlinie + Symbol als Relief', mesh: kit.mergeParts([plate, skirt, pocket, line, ...icon]), mat: 'plasticGloss', parent: trestG, explode: [0, 0, 70], step: 829 });
  }
  // 848 Führungsleisten Tresterbehälter (maschinenseitig auf dem Bodenrahmen 101)
  {
    const rail = (x) => kit.roundedBox(7, 1.5, 230, 0.4).translate(x, 14.25, 85);
    P({ number: '848', name: 'Führungsleiste Tresterbehälter (2×)', material: 'POM', spec: 'Gleitleiste 7 × 1,5 × 230, x 64 / 106, auf Bodenrahmen geklebt (z −30…200), seitliche Führung durch Führungskragen 128 und Fugensteg', mesh: kit.mergeParts([rail(64), rail(106)]), mat: 'plasticWhite', explode: [0, -15, 0], step: 806 });
  }
  // 891 Trester-Pucks (sichtbar nach tresterCount) – liegen im Puckraum unter dem Tresterschacht (Fallpunkt x ≈ 86, z ≈ 30)
  const puckGeo = kit.lathe([[0, 0], [18.8, 0, 1.5], [19.4, 10.5, 2.5], [16.5, 12.3, 3], [0, 12.9]], { segments: 20 });
  const rnd = (i) => ((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1;
  const puckT = [];
  const PZ = [26, 58, -6, 90];
  for (let i = 0; i < 12; i++) {
    const layer = Math.floor(i / 4), k = i % 4;
    puckT.push({ pos: [BXC + (rnd(i) - 0.5) * 4, TRAY_Y0 + 2.4 + layer * 13.2 + rnd(i + 7) * 0.4, PZ[k] + (rnd(i + 3) - 0.5) * 6], rot: [(rnd(i + 11) - 0.5) * 5, rnd(i + 5) * 360, (rnd(i + 13) - 0.5) * 6] });
  }
  const pucks = kit.instance(puckGeo, puckT, mat.coffee);
  pucks.count = 0;
  P({ number: '891', name: 'Trester-Pucks (Visualisierung)', material: 'Kaffee', spec: 'Ø39 × 13, je ≈ 18 g nass', mesh: pucks, parent: trestG, explode: [30, 40, 50], step: 899, mass: 0, pickable: false, meta: { medium: true } });
  // 890 Restwasser in der Schale
  const waterGeo = kit.box(TW - 12, 1, 138).translate(0, 0.5, 0);
  const water = P({ number: '890', name: 'Restwasser Abtropfschale (Visualisierung)', material: 'Wasser', spec: 'Füllstand nach trayLevel', mesh: waterGeo, mat: M.trayWater, pos: [TCX, TRAY_Y0 + 2.6, TZ], parent: trayG, step: 899, mass: 0, pickable: false, cap: false, meta: { medium: true } });
  water.object.scale.y = 0.01;

  // 841 Tasse (Porzellan) mit Henkel – steht auf dem Gitter unter dem Auslauf
  const cupG = registry.group(asm, { name: 'Tasse', pos: [0, GRID_Y, CUP_Z], parent: trayG });
  {
    const prof = [[0, 1.6], [21.5, 1.6, 0.4], [22.5, 0, 0.5], [25.5, 0, 0.5], [27, 2.5, 0.8], [34, 7, 8], [39, 28, 14], [40.2, 48.5, 1.2], [39.4, 50, 0.6], [38.2, 50, 0.6], [37.6, 48.5], [31.4, 6, 2], [0, 6]];
    const body = kit.lathe(prof, { segments: 48 });
    // Henkel um 40° schräg nach vorn-rechts gedreht (frei von den Nischenwangen 845)
    const hp = [[39.3, 41, 0], [47, 42.5, 0], [53.5, 37, 0], [54.5, 26, 0], [49, 16, 0], [38.2, 13.5, 0]];
    const handle = kit.sweep([[-2.6, -4.2, 2.2], [2.6, -4.2, 2.2], [2.6, 4.2, 2.2], [-2.6, 4.2, 2.2]], kit.curve(hp), { up: [0, 0, 1], segments: 40 });
    P({ number: '841', name: 'Tasse 180 ml (Porzellan)', material: 'Keramik', spec: 'Ø80 × 50, Wand 2,5–4,5, Standring Ø51, Henkel 16 × 30, glasiert, Nutzvolumen ≈ 170 ml', mesh: kit.mergeParts([body, handle]).rotateY(-40 * DEG), mat: M.porcelain, parent: cupG, explode: [0, 90, 0], step: 830 });
  }
  // Füllung: Kaffee + Crema/Milchschaum (dynamische Kegelstümpfe)
  const CUP_Y0 = 6.2, CUP_YMAX = 47.5;
  const rWall = (y) => 31.4 + ((37.6 - 31.4) / (48.5 - 6)) * (y - 6);
  const rLiq = (y) => rWall(y) - 0.6 - (y < 8 ? 1.6 : 0);
  const volTab = [0];
  for (let y = CUP_Y0, i = 0; y < CUP_YMAX; y += 0.25, i++) { const r = rWall(y + 0.125) - 0.6; volTab.push(volTab[i] + (Math.PI * r * r * 0.25) / 1000); }
  const yForVol = (ml) => { if (ml <= 0) return CUP_Y0; for (let i = 1; i < volTab.length; i++) if (volTab[i] >= ml) return CUP_Y0 + (i - 1 + (ml - volTab[i - 1]) / (volTab[i] - volTab[i - 1])) * 0.25; return CUP_YMAX; };
  const liqGeo = makeFrustum(48), foamGeo = makeFrustum(48);
  liqGeo.setFrustum(CUP_Y0, CUP_Y0 + 0.05, rLiq(CUP_Y0), rLiq(CUP_Y0));
  foamGeo.setFrustum(CUP_Y0, CUP_Y0 + 0.05, rLiq(CUP_Y0), rLiq(CUP_Y0));
  const liq = P({ number: '892', name: 'Kaffee in der Tasse (Visualisierung)', material: 'Wasser', spec: 'Füllhöhe nach cupVolume', mesh: liqGeo, mat: 'coffee', parent: cupG, step: 899, mass: 0, pickable: false, cap: false, meta: { medium: true } });
  const foam = P({ number: '893', name: 'Crema / Milchschaum (Visualisierung)', material: 'Wasser', spec: 'Schichtdicke nach milkFoam bzw. Crema', mesh: foamGeo, mat: M.crema, parent: cupG, step: 899, mass: 0, pickable: false, cap: false, meta: { medium: true } });
  liq.object.visible = false; foam.object.visible = false;

  // =====================================================================================
  // 4) MASCHINENSEITIG FEST: Kontaktleiste (Präsenz/Voll), Ablauftrichter
  // =====================================================================================
  {
    const block = kit.mergeParts([
      kit.roundedBox(68, 16, 8, 1.2).translate(-46, 20, 48),
      kit.roundedBox(64, 2, 10, 0.6).translate(-46, 13, 39),                       // Fußflansch mit Schraublaschen
      ...PINS.map((x) => zRing(3.6, 2.2, 52.6, 50.5, x, 20, 20)),                   // Einführkragen
    ]);
    P({ number: '834', name: 'Kontaktleiste Abtropfschale (maschinenseitig)', material: 'PA66-GF30', spec: '68 × 16 × 8, 2 Kontaktbuchsen gefedert, Reed-Kontakt, 4 Flachstecker 6,3', mesh: block, mat: 'plasticDark', explode: [0, 0, -20], step: 802 });
    P({ number: '835', name: 'Kontaktbuchse gefedert', material: 'CuSn6', spec: 'Ø4,4 × 5, versilbert, Hub 1,5', mesh: kit.instance(toZ(kit.lathe([[1.6, 0], [2.2, 0, 0.2], [2.2, 4.6, 0.3], [1.6, 4.6]], { segments: 20, closed: true })).translate(0, 20, 47.6), PINS.map((x) => ({ pos: [x, 0, 0] })), mat.gold), explode: [0, 0, 12], step: 802.2 });
    for (const x of PINS) norm.spring(asm, { dOuter: 3.4, dWire: 0.35, length: 4, turns: 4, at: [x, 20, 44.2], dir: [0, 0, 1], step: 802.3, name: 'Kontaktfeder Ø3,4×0,35×4' });
    const reed = [{ geo: kit.cylinder(1.25, 14, { segments: 14 }).rotateZ(Math.PI / 2).translate(-17, 20, 50), mat: M.reedGlass }, { geo: kit.cylinder(0.3, 22, { segments: 6 }).rotateZ(Math.PI / 2).translate(-13, 20, 50), mat: 'tin' }];
    P({ number: '836', name: 'Reed-Kontakt Schalenerkennung', material: 'Glas', spec: 'Glasröhrchen Ø2,5 × 14, Schließer, 10 W', mesh: reed, explode: [0, 12, 0], step: 802.4, cap: false });
    for (const x of [...PINS, -26, -18]) norm.faston(asm, { type: 'male', at: [x, 20, 44], dir: [0, 0, -1], step: 802.6 });
    for (const x of [-74, -18]) norm.tappingScrew(asm, { size: 'ST2.9x9.5', at: [x, 14, 39], dir: [0, -1, 0], step: 802.8 });
    // Ablauftrichter mit Halterarm
    const fz = 74, fx = -46;
    const funnel = kit.lathe([[3, 44], [4.5, 44, 0.3], [4.5, 52], [13, 70], [13, 80, 0.6], [11.5, 80, 0.5], [11.5, 71], [3, 53.5]], { segments: 36, closed: true }).translate(fx, 0, fz);
    const arm = kit.mergeParts([kit.roundedBox(10, 38, 2.5, 0.8).translate(fx, 47, 57.5), kit.roundedBox(12, 2.5, 12, 0.8).translate(fx, 29.25, 52), kit.roundedBox(10, 4, 6, 0.8).translate(fx, 64, 61)]);
    P({ number: '842', name: 'Ablauftrichter Drainage (drain.tray)', material: 'PP', spec: 'Ø26 → Ø9, Halterarm auf Kontaktleiste, Eingang Schlauch Ø6', mesh: kit.mergeParts([funnel, arm]), mat: 'plasticNatural', explode: [0, 30, -10], step: 804 });
    norm.tappingScrew(asm, { size: 'ST2.9x9.5', at: [fx, 30.5, 49], dir: [0, -1, 0], step: 804.5 });
  }

  // =====================================================================================
  // 5) STRÖME (Visualisierung): Kaffee links/rechts, Milch/Heißwasser mittig – je oben/unten geteilt
  // =====================================================================================
  const sGeo = new THREE.CylinderGeometry(1, 0.72, 1, 10, 1, true).translate(0, -0.5, 0);
  const mkStream = (number, name, xs, z, m) => {
    const list = xs.map((x) => { const me = new THREE.Mesh(sGeo, mat.get(m)); me.position.set(x, 100, z); me.scale.set(1, 1, 1); me.visible = false; return me; });
    const g = new THREE.Group(); list.forEach((me) => g.add(me));
    const p = P({ number, name, material: 'Wasser', spec: 'Visualisierung, Ø nach Durchfluss', mesh: g, step: 899, mass: 0, pickable: false, cap: false, castShadow: false, meta: { medium: true } });
    return { p, list };
  };
  const sCU = mkStream('894', 'Kaffeestrahl Düse → Tassenzone', [-NOZ_X, NOZ_X], NOZ_Z, M.stream);
  const sCL = mkStream('895', 'Kaffeestrahl in der Tasse', [-NOZ_X, NOZ_X], NOZ_Z, M.stream);
  const sMU = mkStream('896', 'Milchschaum-/Heißwasserstrahl Düse → Tassenzone', [0], MILK_Z, 'milkFoam');
  const sML = mkStream('897', 'Milchschaum-/Heißwasserstrahl in der Tasse', [0], MILK_Z, 'milkFoam');
  const placeStreams = (tipY, surfY, rC, rM, showC, showM) => {
    const up = Math.max(0.05, tipY - STREAM_SPLIT_Y), lo = Math.max(0.05, STREAM_SPLIT_Y - surfY);
    for (const me of sCU.list) { me.position.y = tipY; me.scale.set(rC, up, rC); me.visible = showC; }
    for (const me of sCL.list) { me.position.y = STREAM_SPLIT_Y; me.scale.set(rC * 0.72, lo, rC * 0.72); me.visible = showC; }
    for (const me of sMU.list) { me.position.y = tipY - 2; me.scale.set(rM, Math.max(0.05, up - 2), rM); me.visible = showM; }
    for (const me of sML.list) { me.position.y = STREAM_SPLIT_Y; me.scale.set(rM * 0.72, lo, rM * 0.72); me.visible = showM; }
  };
  placeStreams(GRID_Y + H_DEF, GRID_Y + CUP_Y0, 1, 1, false, false);

  // =====================================================================================
  // 6) PORTS
  // =====================================================================================
  panelG.updateMatrix(); slideG.updateMatrix();
  const pw = (v) => new THREE.Vector3(...v).applyMatrix4(panelG.matrix).toArray().map((a) => +a.toFixed(2));
  const pd = (v) => new THREE.Vector3(...v).transformDirection(panelG.matrix).toArray().map((a) => +a.toFixed(4));
  const tipDef = GRID_Y + H_DEF;
  registry.port('spout.coffee.in', [-24, tipDef + 60, NOZ_Z], { dir: [0, 1, 0], d: 6, kind: 'coffee' });
  registry.port('spout.milk.in', [14.5, tipDef + 51, MILK_Z], { dir: [0, 1, 0], d: 8, kind: 'milk' }); // = milk.frother.milk (14.5, 196, 185) bei 105 mm
  registry.port('elec.ui', pw([-75, 7, -20]), { dir: pd([0, -0.5, -1]), d: 12, kind: 'elec' });
  registry.port('elec.trayFull', [-54, 20, 34], { dir: [0, 0, -1], d: 3, kind: 'elec' });
  registry.port('elec.trayPresence', [-22, 20, 34], { dir: [0, 0, -1], d: 3, kind: 'elec' });
  const ports = {};
  if (!registry.hasPort('drain.tray')) registry.port('drain.tray', [-46, 80, 74], { dir: [0, 1, 0], d: 6, kind: 'water' });
  else ports['drain.tray'] = [-46, 80, 74];

  // =====================================================================================
  // 7) ANIMATION
  // =====================================================================================
  let curH = H_DEF, curPull = 0, curTrPull = 0, lastKey = '', lastPhase = null, press = 0;
  const gearBase = gearPart.object.rotation.z;
  function update(s = {}, dt = 0.016) {
    dt = clamp(num(dt, 0.016), 0, 0.2);
    const k = 1 - Math.exp(-dt * 8);
    // Auslaufhöhe
    const hT = clamp(num(s.spoutHeight, H_DEF), H_MIN, H_MAX);
    curH += (hT - curH) * k;
    const tipY = GRID_Y + curH;
    slideG.position.y = tipY;
    gearPart.object.rotation.z = gearBase - ((curH - H_DEF) / GEAR_R);
    // Schale ein/aus
    const pullT = s.trayInserted === false ? TRAY_PULL : 0;
    curPull += (pullT - curPull) * (1 - Math.exp(-dt * 5));
    trayG.position.z = curPull;
    // Tresterbehälter ein/aus (unabhängig von der Schale)
    const trT = s.tresterInserted === false ? TRESTER_PULL : 0;
    curTrPull += (trT - curTrPull) * (1 - Math.exp(-dt * 5));
    if (Math.abs(trT - curTrPull) < 0.05) curTrPull = trT;
    trestG.position.z = curTrPull;
    // Restwasser + Schwimmer
    const lvl = clamp(num(s.trayLevel, 0), 0, 1);
    water.object.scale.y = Math.max(0.01, lvl * 16);
    water.object.visible = lvl > 0.005;
    float.object.position.y = FLOAT_Y + lvl * 9;
    // Pucks
    pucks.count = clamp(Math.round(num(s.tresterCount, 0)), 0, 12);
    // Tasse: Kaffee + Crema/Schaum
    const vol = clamp(num(s.cupVolume, 0), 0, 400), fm = clamp(num(s.milkFoam, 0), 0, 400);
    const yL = yForVol(vol);
    if (vol > 0.3) { liqGeo.setFrustum(CUP_Y0, yL, rLiq(CUP_Y0), rLiq(yL)); liq.object.visible = true; } else liq.object.visible = false;
    let yF = yL, foamMat = M.crema;
    if (fm > 0.3) { yF = yForVol(vol + fm); foamMat = mat.milkFoam; }
    else if (vol > 3) yF = Math.min(CUP_YMAX, yL + clamp(0.4 + vol * 0.04, 0, 3));
    if (yF > yL + 0.05) {
      const dome = fm > 0.3 ? Math.min(1.5, (yF - yL) * 0.15) : 0;
      foamGeo.setFrustum(yL, Math.min(CUP_YMAX + 1, yF + dome), rLiq(yL), rLiq(Math.min(CUP_YMAX, yF)));
      foam.object.visible = true; foam.object.material = foamMat;
    } else foam.object.visible = false;
    // Ströme
    const cf = Math.max(0, num(s.coffeeFlow, 0)), mf = Math.max(0, num(s.milkFlow, 0)), hw = Math.max(0, num(s.hotWaterFlow, 0));
    const tWob = num(s.t, 0);
    const rC = 0.55 + Math.sqrt(cf / 2) * 0.9 + Math.sin(tWob * 23) * 0.04;
    const rM = 0.8 + Math.sqrt(Math.max(mf, hw)) * 0.9 + Math.sin(tWob * 17) * 0.06;
    const surf = curPull > 2 ? 2 : GRID_Y + Math.max(yL, yF);
    placeStreams(tipY, Math.min(STREAM_SPLIT_Y - 0.1, surf), rC, rM, cf > 0.02, mf > 0.02 || hw > 0.02);
    const mm = mf > 0.02 ? mat.milkFoam : M.hotWater;
    for (const me of [...sMU.list, ...sML.list]) me.material = mm;
    // Drehdrücksteller: kurzer Druckhub bei Phasenwechsel
    const ph = String(s.phase ?? 'Bereit');
    if (lastPhase !== null && ph !== lastPhase) press = 1;
    lastPhase = ph;
    press = Math.max(0, press - dt * 4);
    knob.object.position.z = -0.5 * Math.sin(press * Math.PI);
    // Display
    if (g2d) {
      const key = [ph, s.powered, Math.round(num(s.blockTemp, 0)), Math.round(num(s.steamTemp, 0)), num(s.pressure, 0).toFixed(1), Math.round(vol + fm), Math.floor(num(s.t, 0))].join('|');
      if (key !== lastKey) { lastKey = key; drawDisplay(g2d, s, canvas.width, canvas.height); tex.needsUpdate = true; }
    }
  }
  update(ctx && ctx.state ? { ...ctx.state, t: 0 } : {}, 0);
  // Ausgangslage exakt (ohne Glättung) für Zonenprüfung/Ports
  curH = H_DEF; slideG.position.y = GRID_Y + H_DEF; trayG.position.z = 0; curPull = 0; trestG.position.z = 0; curTrPull = 0;

  return { update, ports };
}
