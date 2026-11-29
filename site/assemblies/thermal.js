// Brühwerk 2 — Baugruppe Thermik (thermal, Nr. 300–399, order 30)
// Kaffee-Thermoblock, Dampf-Thermoblock, 3/2-Wege-Magnetventil, Dampf-/Milchventil, Drainageventil,
// Trägerplatte + Konsole, sowie in connect(): ALLE Wasser-/Dampfschläuche der Maschine.
// Alle Maße mm, Welt: Ursprung Bodenmitte, +X rechts, +Y oben, +Z vorne. Zone x[-50,60] y[110,260] z[-205,-40].
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const qY = (dir) => kit.alignY(dir);
const DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ------------------------------------------------------------------ Layout (mm)
const PLATE = { y: 114.5, t: 1.5, x0: -48, x1: 58, z0: -199, z1: -60 };       // Trägerplatte 321
const CONS = { y: 186, t: 1.5, x0: -48, x1: 58, z0: -203, z1: -54 };           // Konsole 322
const CB = { cx: -22, cy: 148, z0: -176, z1: -84, w: 48, h: 48 };            // Kaffee-Thermoblock 301
const SB = { cx: -19, cy: 219.5, z0: -160, z1: -80, w: 48, h: 52 };          // Dampf-Thermoblock 306
const STANDOFFS = [[-45, -194], [1, -194], [54, -194], [-45, -64], [-20, -64], [54, -64]];

// Fluid-Farben
const FLUID = {
  cold: { color: 0x5aa9e6, emissive: 0x0a2a44 },
  hot: { color: 0xe6a35a, emissive: 0x3a1a04 },
  steam: { color: 0xf2f4f6, emissive: 0x303438 },
  coffee: { color: 0x4a2412, emissive: 0x120600 },
  drain: { color: 0x9fb4c4, emissive: 0x0a1218 },
};

function stripeTexture() {
  const W = 64, H = 4, data = new Uint8Array(W * H * 4);
  for (let x = 0; x < W; x++) {
    const s = 0.5 + 0.5 * Math.sin((x / W) * Math.PI * 2);
    const v = Math.round(110 + 145 * Math.pow(s, 3));
    for (let y = 0; y < H; y++) { const i = (y * W + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

export function build(ctx) {
  const asm = registry.assembly('thermal', { name: 'Thermik & Hydraulik', number: '300', explode: [0, 0.45, -0.9], order: 30 });
  const P = (o) => registry.part(asm, o);
  const anim = { heaters: [], blocks: [], valves: [], fluids: [] };
  const elecPorts = {};
  const own = {}; // eigene Anschluss-Endpunkte { pos, dir }

  // ================================================================== 321 Trägerplatte
  {
    const w = PLATE.x1 - PLATE.x0, d = PLATE.z1 - PLATE.z0;
    const cx = (PLATE.x0 + PLATE.x1) / 2, cz = (PLATE.z0 + PLATE.z1) / 2;
    const sh = kit.roundedRectShape(w, d, 4, cx, -cz);
    const holes = [];
    for (const [x, z] of STANDOFFS) holes.push({ at: [x, -z], d: 4.5 });
    for (const sx of [-16, 16]) for (const z of [CB.z0 - 5, CB.z1 + 5]) holes.push({ at: [CB.cx + sx, -z], d: 4.5 }); // Gummipuffer M4
    holes.push({ at: [40, 95], d: 4.5 }, { at: [40, 69], d: 4.5 });            // 3/2-Ventil M4
    holes.push({ at: [44, 192], d: 13 }, { at: [44, 168], d: 9 });              // Durchführungen Pumpe/Drucksensor
    holes.push({ at: [43, 120], d: 9 }, { at: [51, 120], d: 9 });               // Ablaufsammler
    holes.push({ at: [34, 120], d: 3.4 });                                       // Sammler-Befestigung
    for (let i = 0; i < 5; i++) holes.push({ at: [-30 + i * 14, 140], d: 0 });   // Platzhalter (keine)
    kit.perforate(sh, holes.filter((h) => h.d > 0));
    // Langlöcher zur Chassis-Befestigung (Querträger hinten/vorne)
    kit.perforate(sh, [kit.slot(12, 4.5, -30, 196, 0), kit.slot(12, 4.5, 30, 196, 0), kit.slot(12, 4.5, -30, 63, 0), kit.slot(12, 4.5, 30, 63, 0)]);
    const plate = kit.extrude(sh, PLATE.t, { bevel: 0.3, axis: 'y' }).translate(0, PLATE.y, 0);
    const fl = (z) => kit.roundedBox(w - 8, 4, PLATE.t, 0.5).translate(cx, PLATE.y - 2 + 0.3, z);
    // Versteifungssicke (geprägt, erhaben)
    const bead = kit.roundedBox(70, 1.2, 5, 0.55).translate(cx - 10, PLATE.y + PLATE.t + 0.2, -128);
    P({
      number: '321', name: 'Trägerplatte Thermik', material: 'DC01', spec: `${w} × ${d} × 1,5 mm, verzinkt, Abkantungen 4 mm, Durchführungen Ø13/Ø9, Langlöcher 12×4,5`,
      mesh: kit.mergeParts([plate, fl(PLATE.z0 + 0.75), fl(PLATE.z1 - 0.75), bead]), mat: 'steelZinc', step: 300, explode: [0, -20, 0],
    });
  }

  // ================================================================== 323 Abstandsbolzen + 322 Konsole
  {
    const L = CONS.y - (PLATE.y + PLATE.t);
    const sh = kit.hexShape(7); sh.holes.push(kit.circleShape(1.65, 0, 0, 16));
    const geo = kit.extrude(sh, L, { bevel: 0.4, axis: 'y' });
    for (const [x, z] of STANDOFFS) P({
      number: '323', name: 'Abstandsbolzen M4 SW7', material: 'CuZn39Pb3', spec: `SW 7 × ${L} mm, Innengewinde M4 beidseitig, vernickelt`,
      mesh: geo, mat: 'steelZinc', pos: [x, PLATE.y + PLATE.t, z], step: 301, explode: [0, 10, 0],
    });
    for (const [x, z] of STANDOFFS) norm.screwSet(asm, { size: 'M4x8', at: [x, PLATE.y, z], dir: [0, 1, 0], step: 301.5 });

    const w = CONS.x1 - CONS.x0, d = CONS.z1 - CONS.z0, cx = (CONS.x0 + CONS.x1) / 2, cz = (CONS.z0 + CONS.z1) / 2;
    const sh2 = kit.roundedRectShape(w, d, 4, cx, -cz);
    const holes = STANDOFFS.map(([x, z]) => ({ at: [x, -z], d: 4.5 }));
    for (const sx of [-14, 14]) for (const z of [SB.z0 - 5, SB.z1 + 5]) holes.push({ at: [SB.cx + sx, -z], d: 4.5 });
    holes.push({ at: [34, 154], d: 12 }, { at: [16, 195], d: 12 });             // Schlauchdurchführungen
    holes.push({ at: [44, 84], d: 4.5 }, { at: [44, 62], d: 4.5 }, { at: [44, 198.5], d: 4.5 }, { at: [44, 176.5], d: 4.5 }); // Ventile
    kit.perforate(sh2, holes);
    kit.perforate(sh2, { grid: [6, 2], pitch: [7, 9], d: 3, center: [-19, 120], stagger: true }); // Lüftungslochung unter Dampfblock
    const plate = kit.extrude(sh2, CONS.t, { bevel: 0.3, axis: 'y' }).translate(0, CONS.y, 0);
    const fl = (x) => kit.roundedBox(CONS.t, 4, d - 8, 0.5).translate(x, CONS.y - 2 + 0.3, cz);
    P({
      number: '322', name: 'Konsole Dampfblock/Ventile', material: 'DC01', spec: `${w} × ${d} × 1,5 mm, verzinkt, 6 Abstandsbolzen, Abkantungen seitlich 4 mm`,
      mesh: kit.mergeParts([plate, fl(CONS.x0 + 0.75), fl(CONS.x1 - 0.75)]), mat: 'steelZinc', step: 360, explode: [0, 50, 0],
    });
    for (const [x, z] of STANDOFFS) norm.screwSet(asm, { size: 'M4x8', at: [x, CONS.y + CONS.t, z], dir: [0, -1, 0], step: 360.5 });
    // Durchführungstüllen
    norm.rubberMount(asm, { type: 'grommet', d: 14, h: 6, sheet: 1.5, bore: 6.5, at: [34, CONS.y + 0.75, -154], dir: [0, 1, 0], number: '339', step: 361 });
    norm.rubberMount(asm, { type: 'grommet', d: 14, h: 6, sheet: 1.5, bore: 6.5, at: [16, CONS.y + 0.75, -195], dir: [0, 1, 0], number: '339', step: 361 });
    norm.rubberMount(asm, { type: 'grommet', d: 15, h: 6, sheet: 1.5, bore: 11, at: [44, PLATE.y + 0.75, -192], dir: [0, 1, 0], number: '339', step: 302 });
    norm.rubberMount(asm, { type: 'grommet', d: 11, h: 5, sheet: 1.5, bore: 6.5, at: [44, PLATE.y + 0.75, -168], dir: [0, 1, 0], number: '339', step: 302 });
  }

  // ================================================================== Thermoblock-Helfer
  function finnedShape(hw, hh, r, finsSide, finsBottom, finD, finT = 2.4, sideSign = 1) {
    // Kontur gegen Uhrzeigersinn; Rippen an Seite (sideSign: +1 = +x, -1 = -x) und unten
    const pts = [];
    const fb = finsBottom.slice().sort((a, b) => a - b);
    pts.push([-hw, -hh, r]);
    for (const x of fb) pts.push([x - finT / 2, -hh, 0.7], [x - finT / 2, -hh - finD * 0.8, 0.5], [x + finT / 2, -hh - finD * 0.8, 0.5], [x + finT / 2, -hh, 0.7]);
    pts.push([hw, -hh, r]);
    const fs = finsSide.slice().sort((a, b) => a - b);
    if (sideSign > 0) for (const y of fs) pts.push([hw, y - finT / 2, 0.7], [hw + finD, y - finT / 2, 0.5], [hw + finD, y + finT / 2, 0.5], [hw, y + finT / 2, 0.7]);
    pts.push([hw, hh, r], [-hw, hh, r]);
    if (sideSign < 0) for (const y of fs.slice().reverse()) pts.push([-hw, y + finT / 2, 0.7], [-hw - finD, y + finT / 2, 0.5], [-hw - finD, y - finT / 2, 0.5], [-hw, y - finT / 2, 0.7]);
    return pts;
  }
  function lugGeo(x, yBot, zFace, outward, t = 4) {
    // Lasche 14 breit, 4 in den Block, 10 nach außen, Bohrung Ø4,5 bei 5 mm, mit Stützrippe
    const zc = zFace + outward * 3;
    const sh = kit.roundedRectShape(14, 14, 2.5, x, -zc);
    sh.holes.push(kit.circleShape(2.25, x, -(zFace + outward * 5), 24));
    const lug = kit.extrude(sh, t, { bevel: 0.4, axis: 'y' }).translate(0, yBot, 0);
    const rib = kit.extrude(kit.polyShape([[0, 0], [6, 0], [0, 8]]), 2, { bevel: 0.2 });
    // Rippe in Ebene (z, y): x-Dicke 2 → drehen
    rib.rotateY(outward > 0 ? -Math.PI / 2 : Math.PI / 2);
    rib.translate(x + (outward > 0 ? 1 : -1), yBot + t, zFace);
    return [lug, rib];
  }
  function helixPoints(cx, cy, R, zA, zB, th0, th1, perTurn = 20) {
    const n = Math.ceil((Math.abs(th1 - th0) / 360) * perTurn), out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, th = (th0 + (th1 - th0) * t) * DEG; out.push([cx + R * Math.cos(th), cy + R * Math.sin(th), zA + (zB - zA) * t]); }
    return out;
  }
  function blockMaterial() { return mat.custom('aluCast', {}, 'Alu-Druckguss (Temperaturfarbe)'); }

  // Messinghülse + NTC (Achse dir), at = Auflage auf Blockfläche
  function ntcSensor(at, dir, numSleeve, numNtc, label, step) {
    const q = qY(dir);
    const sleeve = kit.mergeParts([
      kit.thread(4, 0.7, 6, { segments: 16 }).translate(0, -6, 0),
      kit.extrude(kit.hexShape(7), 3.5, { bevel: 0.35, axis: 'y' }),
      kit.lathe([[1.4, 3.5], [2.6, 3.5, 0.4], [2.6, 9, 0.6], [1.4, 9]], { segments: 24, closed: true }),
    ]);
    P({ number: numSleeve, name: `Messinghülse ${label}`, material: 'CuZn39Pb3', spec: 'M4 × 6, SW 7, Fühlerbohrung Ø4,1, Vergussmasse', mesh: sleeve, mat: 'brass', pos: at, quat: q, step, explode: add([0, 0, 0], dir, 18) });
    P({ number: numNtc, name: `NTC-Fühler 10 kΩ ${label}`, material: 'Keramik', spec: 'NTC 10 kΩ @ 25 °C, B25/85 = 3435 K, Ø4 × 6, Epoxid-vergossen',
      mesh: kit.cylinder(1.95, 6, { fillet: 0.8, segments: 20 }).translate(0, -6.2, 0), mat: 'ceramic', pos: at, quat: q, step: step + 0.2, explode: add([0, 0, 0], dir, 26) });
    // Leitungen
    const p0 = add(at, dir, 9);
    return p0;
  }

  // ================================================================== 301 Kaffee-Thermoblock
  const cbMat = blockMaterial();
  {
    const { cx, cy, z0, z1, w, h } = CB, L = z1 - z0, hw = w / 2, hh = h / 2;
    const prof = finnedShape(hw, hh, 4, [-16, -8, 0, 8, 16], [-15, -5, 5, 15], 5, 2.4, 1);
    const shBore = kit.polyShape(prof); shBore.holes.push(kit.circleShape(4.1, 0, 0, 28));
    const body = kit.extrude(shBore, L - 3, { bevel: 0.8 });
    const cap = kit.extrude(kit.polyShape(prof), 3, { bevel: 0.8 }).translate(0, 0, L - 3 - 0.01);
    const G = [];
    G.push(body, cap);
    // Laschen (lokal: Ursprung = (cx, cy, z0))
    for (const sx of [-16, 16]) {
      G.push(...lugGeo(sx, -hh, 0, -1));
      G.push(...lugGeo(sx, -hh, L, 1));
    }
    // Heizpatronen-Nabe hinten
    G.push(kit.ring(9, 4.1, 3, { segments: 36, fillet: 0.6 }).rotateX(-Math.PI / 2).translate(0, 0, 0.01));
    // Einlass-Pad (+x Seite, hinten) und Auslass-Nabe (vorne)
    G.push(kit.cylinder(6.5, 6, { fillet: 0.8, segments: 28 }).rotateZ(-Math.PI / 2).translate(hw, -11.6, 10));
    G.push(kit.cylinder(6, 2, { fillet: 0.5, segments: 28 }).rotateX(Math.PI / 2).translate(13.8, 11.6, L));
    // NTC-Nabe vorne, Erdungs-Pad vorne
    G.push(kit.cylinder(5, 2, { fillet: 0.5, segments: 24 }).rotateX(Math.PI / 2).translate(-12, 12, L));
    G.push(kit.roundedBox(10, 10, 1.2, 0.4).translate(-20, -13, L + 0.6));
    // Schraubendome oben (Sicherungsbügel, Klixon)
    for (const [x, z] of [[-22.9, 70], [-9.1, 70], [9.1, 70], [22.9, 70], [0, 68.5], [0, 91.5]]) G.push(kit.cylinder(3.2, 1, { fillet: 0.3, segments: 16 }).translate(x, hh, z));
    // Gießrelief: Fließpfeile an der +x Seite (zwischen Rippen) und Kennziffer-Balken oben
    const arrow = kit.extrude(kit.polyShape([[0, -1], [8, -1], [8, -2.4], [12, 0], [8, 2.4], [8, 1], [0, 1]]), 0.5, { bevel: 0.1 });
    G.push(kit.xform(arrow.clone(), { rot: [0, -90, 0], pos: [hw + 0.01, 12, 30] }));
    G.push(kit.xform(arrow.clone(), { rot: [0, -90, 0], pos: [hw + 0.01, 4, 50] }));
    for (let i = 0; i < 4; i++) G.push(kit.roundedBox(1.2, 0.5, 6 - i, 0.2).translate(-20 + i * 2.4, hh + 0.2, 20));
    const part = P({
      number: '301', name: 'Kaffee-Thermoblock (Körper)', material: 'AlSi9Cu3',
      spec: `EN AC-46000 Druckguss, ${w} × ${h} × ${L} mm (mit Rippen 58 × 52), Bohrung Ø8,2 × ${L - 3}, 4 Laschen Ø4,5, G1/8-Anschlüsse`,
      mesh: kit.mergeParts(G), mat: cbMat, pos: [cx, cy, z0], step: 310, explode: [0, 20, 0],
    });
    anim.blocks.push({ mat: cbMat, key: 'blockTemp', base: new THREE.Color(0xa9acb0), cur: 20 });
    void part;

    // 302 Wasserwendel
    const R = 18, zA = z0 + 10, zB = z1 - 4;
    const hel = helixPoints(cx, cy, R, zA, zB, -40, 40 + 360 * 12, 18);
    const s = hel[0], e = hel[hel.length - 1];
    const pts = [[cx + hw + 4, s[1], zA], [cx + hw - 2, s[1], zA], [s[0] + 3, s[1], zA + 0.8], ...hel.slice(1, -1), [e[0], e[1], zB + 1.2], [e[0], e[1], z1 + 1.5]];
    pts[2] = s; // Start exakt
    const curve = kit.curve(pts);
    const coil = kit.hose(curve, 3, 2, { radial: 8, segments: hel.length + 24 });
    P({ number: '302', name: 'Wasserwendel Kaffee (eingegossen)', material: '1.4301', spec: 'Rohr Ø6 × 1, Wickel-Ø 36, 12¼ Windungen, Steigung 6,4, gestreckt ≈ 1,45 m', mesh: coil, mat: 'steelBrushed', step: 309, explode: [0, 0, 0], cap: true });

    // Einlass/Auslass Push-In (G1/8 eingeschraubt)
    const pIn = norm.pushIn(asm, { tube: 4, type: 'male', at: [cx + hw + 6 + 5, cy - 11.6, z0 + 10], dir: [1, 0, 0], number: '319', ringMat: 'plasticBlue', step: 312 });
    const pOut = norm.pushIn(asm, { tube: 4, type: 'male', at: [cx + 13.8, cy + 11.6, z1 + 2 + 5], dir: [0, 0, 1], number: '319', ringMat: 'plasticBlue', step: 312 });
    own.cbIn = pIn.meta.ends[0]; own.cbOut = pOut.meta.ends[0];
    registry.port('cbHeater.in', own.cbIn.pos, { dir: own.cbIn.dir, d: 4, kind: 'water' });
    registry.port('cbHeater.out', own.cbOut.pos, { dir: own.cbOut.dir, d: 4, kind: 'water' });

    // 303 Heizpatrone (hinten eingeschoben)
    const hMat = mat.custom('steelBrushed', { emissive: 0xff3a0a, emissiveIntensity: 0 }, 'Edelstahl 1.4841 (glühend)');
    const ins = L - 3, out = 110 - ins; // 89 innen
    const active = kit.cylinder(4, 90, { segments: 24, fillet: 0.5 }).translate(0, 1.5, 0);
    const cold = kit.cylinder(4, out + 0.5, { segments: 24, bottomFillet: 0.4 }).translate(0, -(out - 1), 0);
    const endCap = kit.lathe([[0, -out - 1.5], [3.4, -out - 1.5, 0.5], [3.6, -out + 1], [0, -out + 1]], { segments: 20 });
    // Achse: lokal +Y → Welt +Z, Ursprung = Bohrungsboden-Eintritt (z0 - 3)
    const hq = qY([0, 0, 1]);
    P({
      number: '303', name: 'Heizpatrone Kaffee 1300 W', material: '1.4841', spec: 'Ø8 × 110, aktive Länge 90, 230 V / 1300 W, MgO-Füllung, Anschlussfahnen 6,3',
      mesh: [{ geo: active, mat: hMat }, { geo: cold, mat: 'steel' }, { geo: endCap, mat: 'ceramic' }],
      pos: [cx, cy, z0 - 3], quat: hq, step: 313, explode: [0, 0, -60],
    });
    anim.heaters.push({ mat: hMat, key: 'heaterDuty', cur: 0 });
    const tabZ = z0 - 3 - out - 0.6;
    for (const sx of [-3.5, 3.5]) norm.faston(asm, { type: 'male', at: [cx + sx, cy + 3.2, tabZ], dir: [0, 1, 0], spin: 90, number: '346', step: 313.2, explode: [0, 0, -60] });

    // Gummipuffer + Muttern an den Laschen
    for (const sx of [-16, 16]) for (const zz of [z0 - 5, z1 + 5]) {
      norm.rubberMount(asm, { type: 'buffer', d: 10, h: 8, thread: 'M4', studLength: 6, at: [cx + sx, PLATE.y + PLATE.t, zz], dir: [0, 1, 0], number: '347', step: 305 });
      norm.washer(asm, { size: 'M4', at: [cx + sx, cy - hh + 4, zz], dir: [0, 1, 0], step: 314 });
      norm.nut(asm, { size: 'M4', at: [cx + sx, cy - hh + 4.8, zz], dir: [0, 1, 0], step: 314 });
      norm.nut(asm, { size: 'M4', at: [cx + sx, PLATE.y, zz], dir: [0, -1, 0], step: 305.5 });
    }

    // 304 NTC vorne in Messinghülse
    const ntcAt = [cx - 12, cy + 12, z1 + 2];
    const wOut = ntcSensor(ntcAt, [0, 0, 1], '343', '304', 'Kaffee', 316);
    const conn = [cx - 12, cy + 12, -58];
    for (const [dx, col] of [[-0.9, 'wireWhite'], [0.9, 'wireWhite']]) norm.wire(asm, { points: [add(wOut, [dx, 0, -1]), add(wOut, [dx, 0, 4]), [conn[0] + dx * 1.6, conn[1] - 0.5, conn[2] - 8], [conn[0] + dx * 1.6, conn[1], conn[2] - 4]], d: 1.1, color: col, cross: '0,14', step: 316.5 });
    P({ number: '336', name: 'Steckergehäuse NTC 2-pol.', material: 'PA66', spec: 'Rastermaß 2,54, Verriegelung, Kodierung', mesh: kit.mergeParts([kit.roundedBox(6.5, 5, 8, 0.6), kit.roundedBox(2.4, 1.4, 5, 0.3).translate(0, 3, -1)]), mat: 'plasticWhite', pos: [conn[0], conn[1], conn[2]], step: 316.6 });
    elecPorts['elec.ntc'] = { pos: [conn[0], conn[1], conn[2] + 4], dir: [0, 0, 1], d: 3 };

    // 326 Erdungsfahne vorne
    {
      const ex = cx - 20, ey = cy - 13, ez = z1 + 1.2;
      const strip = kit.mergeParts([
        kit.extrude(kit.perforate(kit.roundedRectShape(8, 20, 1.5, 0, 6), [{ at: [0, 0], d: 4.3 }]), 1, { bevel: 0.15 }),
      ]);
      P({ number: '326', name: 'Erdungsfahne', material: 'DX51D', spec: '20 × 8 × 1, verzinkt, Bohrung Ø4,3, Flachstecker 6,3 angeformt', mesh: strip, mat: 'steelZinc', pos: [ex, ey, ez], step: 317, explode: [0, 0, 14] });
      norm.screw(asm, { iso: 'ISO 14583', size: 'M4x8', at: [ex, ey, ez + 1], dir: [0, 0, -1], step: 317.2 });
      norm.faston(asm, { type: 'male', at: [ex, ey + 16, ez + 0.5], dir: [0, 1, 0], number: '346', step: 317.3 });
    }

    // 327 Klixon-Thermostat oben vorne
    {
      const kx = cx, ky = cy + hh + 1, kz = z0 + 80;
      const ears = kit.extrude(kit.perforate(kit.roundedRectShape(10, 30, 3), [{ at: [0, 11.5], d: 3.2 }, { at: [0, -11.5], d: 3.2 }]), 0.8, { bevel: 0.15, axis: 'y' });
      const cup = kit.lathe([[0, 0.8], [7.5, 0.8, 0.6], [7.5, 5.2, 1.2], [6, 6.4, 0.8], [0, 6.4]], { segments: 36 });
      const disc = kit.lathe([[0, 0], [6.2, 0, 0.3], [6.2, 0.6], [0, 0.6]], { segments: 36 }).translate(0, 0.2, 0);
      P({ number: '327', name: 'Klixon-Thermostat 145 °C (Schutzbegrenzer)', material: 'PBT-GF30', spec: 'Bimetall-Schnappscheibe, Öffner 145 °C, 16 A / 250 V, Flansch 30 × 10, Flachstecker 6,3',
        mesh: [{ geo: ears, mat: 'steelZinc' }, { geo: cup, mat: 'plasticDark' }, { geo: disc, mat: 'steel' }], pos: [kx, ky - 1, kz], step: 318, explode: [0, 25, 0] });
      for (const dz of [-11.5, 11.5]) norm.screw(asm, { iso: 'ISO 14583', size: 'M3x6', at: [kx, ky - 0.2, kz + dz], dir: [0, -1, 0], step: 318.2 });
      for (const dx of [-3.5, 3.5]) {
        norm.faston(asm, { type: 'male', at: [kx + dx, ky + 4, kz - 5], dir: [0, 0, -1], number: '346', step: 318.3 });
        const f = norm.faston(asm, { type: 'female', at: [kx + dx, ky + 4, kz - 5.3], dir: [0, 0, -1], color: 'red', step: 318.4 });
        anim._kl = anim._kl || []; anim._kl.push(f.meta.wireExit);
      }
    }
    // 305 Thermosicherungen (2×, längs) mit 328 Haltebügeln
    anim._fuseLeads = [];
    for (const fx of [cx - 16, cx + 16]) {
      const fy = cy + hh + 4, fz = z0 + 70;
      const fuse = kit.lathe([[0, -9], [3.2, -9, 0.4], [4, -7.5, 0.4], [4, 7.5, 0.4], [3.2, 9, 0.4], [0, 9]], { segments: 24 });
      const leads = kit.mergeParts([kit.cylinder(0.5, 5, { segments: 8 }).translate(0, 8.8, 0), kit.cylinder(0.5, 5, { segments: 8 }).translate(0, -13.8, 0)]);
      P({ number: '305', name: 'Thermosicherung 145 °C (Schmelzlot)', material: 'Keramik', spec: 'Ø8 × 18, Tf 145 °C, 10 A / 250 V, axiale Anschlussdrähte Ø1',
        mesh: [{ geo: fuse, mat: 'ceramic' }, { geo: leads, mat: 'tin' }], pos: [fx, fy, fz], rot: [90, 0, 0], step: 319, explode: [0, 22, 0] });
      const strap = kit.bentSheet([[-8.5, 0.4], [-5, 0.4, 0.8], [-5, 8.6, 2.6], [5, 8.6, 2.6], [5, 0.4, 0.8], [8.5, 0.4]], 0.8, 6);
      P({ number: '328', name: 'Haltebügel Thermosicherung', material: '1.4310', spec: 'Omega-Bügel 17 × 6 × 0,8, federhart, 2 × Ø2,7', mesh: strap, mat: 'springSteel', pos: [fx, cy + hh, fz - 3], step: 319.2, explode: [0, 30, 0] });
      for (const dx of [-6.9, 6.9]) norm.screw(asm, { iso: 'ISO 14583', size: 'M2.5x6', at: [fx + dx, cy + hh + 1.2, fz], dir: [0, -1, 0], step: 319.4 });
      for (const sgn of [-1, 1]) {
        const at = [fx, fy, fz + sgn * 17];
        P({ number: '348', name: 'Stoßverbinder isoliert', material: 'Cu-ETP', spec: '0,5–1,5 mm², Ø3,5 × 8, verzinnt, Silikonhülse', mesh: kit.lathe([[1.0, -4], [1.75, -4, 0.4], [1.75, 4, 0.4], [1.0, 4]], { segments: 16, closed: true }), mat: 'siliconeRed', pos: at, rot: [90, 0, 0], step: 319.6 });
        anim._fuseLeads.push(add(at, [0, 0, sgn * 4]));
      }
    }

    // 325 Isolierhaube (U-Haube über Oberseite und Flanken)
    {
      const hood = kit.bentSheet([[cx - hw - 1.6, cy + 6], [cx - hw - 1.6, cy + hh + 1.6, 3], [cx + hw + 5 + 1.6, cy + hh + 1.6, 3], [cx + hw + 5 + 1.6, cy + 6]], 3, 30);
      P({ number: '325', name: 'Isolierhaube Kaffee-Thermoblock', material: 'VMQ', spec: 'Silikonschaum 3 mm, alukaschiert, U-Form 59 × 22 × 30, bis 230 °C', mesh: hood, mat: 'aluAnodized', pos: [0, 0, z0 + 16], step: 320, explode: [0, 35, 0] });
    }

    // Verdrahtung Heizkreis → Sammelpunkt (elec.cbHeater)
    const hub = [cx - 22, cy + 34, z0 - 12];
    const tabExit = [];
    for (const sx of [-3.5, 3.5]) {
      const f = norm.faston(asm, { type: 'female', at: [cx + sx, cy + 3.5, tabZ], dir: [0, 1, 0], spin: 90, color: 'blue', step: 321 });
      tabExit.push(f.meta.wireExit);
    }
    const wires = [];
    tabExit.forEach((e, i) => wires.push([e, add(e, [0, 4, 0]), [hub[0] + i * 2.4, hub[1], hub[2] + 6], [hub[0] + i * 2.4, hub[1], hub[2]]]));
    (anim._kl || []).forEach((e, i) => wires.push([e, add(e, [0, 2, -6]), [cx - hw + 2 + i * 2.4, cy + hh + 9, z0 + 30], [hub[0] + 5 + i * 2.4, hub[1] - 1, hub[2] + 14], [hub[0] + 5 + i * 2.4, hub[1] - 1, hub[2]]]));
    anim._fuseLeads.forEach((e, i) => wires.push([e, add(e, [0, 3, Math.sign(e[2] - (z0 + 70)) * 2]), [cx - hw + 3 + i * 2.4, cy + hh + 11, z0 + 44], [cx - hw + 3 + i * 2.4, cy + hh + 11, z0 + 8], [hub[0] - 4 + i * 2, hub[1] + 1, hub[2]]]));
    const cols = ['wireBrown', 'wireBlue', 'wireBrown', 'wireBrown', 'wireBrown', 'wireBlue', 'wireBlue', 'wireBlue'];
    wires.forEach((p, i) => norm.wire(asm, { points: p, d: 2.4, color: cols[i % cols.length], cross: '1,0', bend: 5, name: 'Silikonlitze SiF 1,0 mm² (Heizkreis)', material: 'VMQ', step: 321.5 }));
    norm.cableTie(asm, { d: 7, width: 2.5, at: [cx - hw + 2, cy + hh + 10, z0 + 30], dir: [0, 0, 1], spin: 90, step: 321.8 });
    norm.cableTie(asm, { d: 8, width: 2.5, at: [hub[0], hub[1], hub[2] + 2], dir: [0, 0, 1], spin: 90, step: 321.8 });
    elecPorts['elec.cbHeater'] = { pos: hub, dir: [0, 0, -1], d: 8 };
  }

  // ================================================================== 306 Dampf-Thermoblock (auf Konsole)
  const sbMat = blockMaterial();
  {
    const { cx, cy, z0, z1, w, h } = SB, L = z1 - z0, hw = w / 2, hh = h / 2;
    const prof = finnedShape(hw, hh, 4, [-18, -9, 0, 9, 18], [], 4, 2.4, -1);
    const sh = kit.polyShape(prof); sh.holes.push(kit.circleShape(4.1, 0, 0, 28));
    const G = [kit.extrude(sh, L - 2, { bevel: 0.8 }).translate(0, 0, 2), kit.extrude(kit.polyShape(prof), 2.01, { bevel: 0.6 })];
    for (const sx of [-14, 14]) { G.push(...lugGeo(sx, -hh, 0, -1)); G.push(...lugGeo(sx, -hh, L, 1)); }
    G.push(kit.ring(8, 4.1, 3, { segments: 32, fillet: 0.6 }).rotateX(Math.PI / 2).translate(0, 0, L));
    G.push(kit.cylinder(6, 1.5, { fillet: 0.4, segments: 28 }).rotateZ(-Math.PI / 2).translate(hw, 16.5, 6));
    G.push(kit.cylinder(6, 1.5, { fillet: 0.4, segments: 28 }).rotateZ(-Math.PI / 2).translate(hw, -20.5, 30));
    for (const [x, z] of [[-11, 50], [5.6, 50], [20.4, 50]]) G.push(kit.cylinder(3, 1, { fillet: 0.3, segments: 16 }).translate(x, hh, z));
    const arrow = kit.extrude(kit.polyShape([[0, -1], [7, -1], [7, -2.2], [10, 0], [7, 2.2], [7, 1], [0, 1]]), 0.5, { bevel: 0.1 });
    G.push(kit.xform(arrow, { rot: [0, -90, 90], pos: [hw + 0.01, -6, 14] }));
    P({
      number: '306', name: 'Dampf-Thermoblock (Körper)', material: 'AlSi9Cu3',
      spec: `EN AC-46000, ${w} × ${h} × ${L} mm (mit Rippen 52 × 52), Bohrung Ø8,2 × 78, Dampfauslass G1/8, Zulauf G1/8, 4 Laschen`,
      mesh: kit.mergeParts(G), mat: sbMat, pos: [cx, cy, z0], step: 365, explode: [0, 40, 0],
    });
    anim.blocks.push({ mat: sbMat, key: 'steamTemp', base: new THREE.Color(0xa9acb0), cur: 20 });

    // 342 Dampfwendel mit Rücklaufschenkel
    const R = 14, zA = z0 + 6, zB = z1 - 6;
    const hel = helixPoints(cx, cy, R, zA, zB, 60, 50 + 360 * 9, 18);
    const s = hel[0], e = hel[hel.length - 1];
    const pts = [[cx + hw + 1, cy + 16.5, zA], [cx + hw - 3, cy + 16.5, zA], [cx + 13, cy + 14.5, zA], s, ...hel.slice(1),
      [e[0], e[1], zB + 3], [cx + 17, cy - 20.5, zB + 3], [cx + 17, cy - 20.5, zB - 6], [cx + 17, cy - 20.5, z0 + 34], [cx + hw - 3, cy - 20.5, z0 + 30], [cx + hw + 1, cy - 20.5, z0 + 30]];
    P({ number: '342', name: 'Dampfwendel (eingegossen)', material: '1.4301', spec: 'Rohr Ø6 × 1, Wickel-Ø 28, 9 Windungen, Rücklaufschenkel', mesh: kit.hose(kit.curve(pts), 3, 2, { radial: 8, segments: hel.length + 40 }), mat: 'steelBrushed', step: 364 });

    const pIn = norm.pushIn(asm, { tube: 4, type: 'male', at: [cx + hw + 1.5 + 5, cy + 16.5, z0 + 6], dir: [1, 0, 0], number: '319', ringMat: 'plasticBlue', step: 366 });
    const pOut = norm.pushIn(asm, { tube: 4, type: 'male', at: [cx + hw + 1.5 + 5, cy - 20.5, z0 + 30], dir: [1, 0, 0], number: '319', ringMat: 'plasticRed', step: 366 });
    own.sbIn = pIn.meta.ends[0]; own.sbOut = pOut.meta.ends[0];
    registry.port('steamHeater.in', own.sbIn.pos, { dir: own.sbIn.dir, d: 4, kind: 'water' });
    registry.port('steamHeater.out', own.sbOut.pos, { dir: own.sbOut.dir, d: 4, kind: 'steam' });

    // 307 Heizpatrone Dampf (vorne)
    const hMat = mat.custom('steelBrushed', { emissive: 0xff3a0a, emissiveIntensity: 0 }, 'Edelstahl 1.4841 (glühend)');
    const ins = 78, out = 12;
    P({
      number: '307', name: 'Heizpatrone Dampf 800 W', material: '1.4841', spec: 'Ø8 × 90, aktive Länge 75, 230 V / 800 W, Anschlussfahnen 6,3',
      mesh: [{ geo: kit.cylinder(4, 75, { segments: 24, fillet: 0.5 }).translate(0, -ins, 0), mat: hMat },
        { geo: kit.cylinder(4, out + 3, { segments: 24 }).translate(0, -3, 0), mat: 'steel' },
        { geo: kit.lathe([[0, out], [3.4, out, 0.4], [3.4, out + 2.2], [0, out + 2.2]], { segments: 20 }), mat: 'ceramic' }],
      pos: [cx, cy, z1 + 3], quat: qY([0, 0, 1]), step: 367, explode: [0, 0, 50],
    });
    anim.heaters.push({ mat: hMat, key: 'steamDuty', cur: 0 });
    const tz = z1 + 3 + out + 1;
    for (const sx of [-3.5, 3.5]) norm.faston(asm, { type: 'male', at: [cx + sx, cy + 3.2, tz], dir: [0, 1, 0], spin: 90, number: '346', step: 367.2, explode: [0, 0, 50] });
    elecPorts['elec.steamHeater'] = { pos: [cx, cy + 11.5, tz], dir: [0, 1, 0], d: 6.3 };

    // 308 NTC oben, 309 Dampfthermostat mit Bügel
    ntcSensor([cx - 11, cy + hh + 1, z0 + 50], [0, 1, 0], '343', '308', 'Dampf', 368);
    {
      const tx = cx + 13, ty = cy + hh + 5, tzz = z0 + 50;
      const body = kit.mergeParts([kit.lathe([[0, -11], [4.2, -11, 0.5], [5, -9, 0.6], [5, 9, 0.6], [4.2, 11, 0.5], [0, 11]], { segments: 28 })]);
      const tabs = kit.mergeParts([kit.roundedBox(2.5, 7, 0.8, 0.2).translate(-2, 14.5, 0), kit.roundedBox(2.5, 7, 0.8, 0.2).translate(2, 14.5, 0)]);
      P({ number: '309', name: 'Dampfthermostat 160 °C', material: 'PBT-GF30', spec: 'Ø10 × 22, Öffner 160 °C, Metallkappe, Fahnen 6,3', mesh: [{ geo: body, mat: 'steelBrushed' }, { geo: tabs, mat: 'tin' }],
        pos: [tx, ty, tzz], rot: [90, 0, 0], step: 369, explode: [0, 20, 0] });
      const strap = kit.xform(kit.bentSheet([[-9, 0.4], [-5.8, 0.4, 0.8], [-5.8, 10.4, 2.8], [5.8, 10.4, 2.8], [5.8, 0.4, 0.8], [9, 0.4]], 0.8, 6), { rot: [0, 0, 0] });
      P({ number: '328', name: 'Haltebügel Dampfthermostat', material: '1.4310', spec: 'Omega-Bügel 18 × 6 × 0,8', mesh: strap, mat: 'springSteel', pos: [tx, cy + hh, tzz - 3], step: 369.2 });
      for (const dx of [-7.4, 7.4]) norm.screw(asm, { iso: 'ISO 14583', size: 'M3x6', at: [tx + dx, cy + hh + 1.2, tzz], dir: [0, -1, 0], step: 369.4 });
    }
    // Gummipuffer auf der Konsole + Muttern
    for (const sx of [-14, 14]) for (const zz of [z0 - 5, z1 + 5]) {
      norm.rubberMount(asm, { type: 'buffer', d: 10, h: 6, thread: 'M4', studLength: 6, at: [cx + sx, CONS.y + CONS.t, zz], dir: [0, 1, 0], number: '347', step: 362 });
      norm.washer(asm, { size: 'M4', at: [cx + sx, cy - hh + 4, zz], dir: [0, 1, 0], step: 370 });
      norm.nut(asm, { size: 'M4', at: [cx + sx, cy - hh + 4.8, zz], dir: [0, 1, 0], step: 370 });
      norm.nut(asm, { size: 'M4', at: [cx + sx, CONS.y, zz], dir: [0, -1, 0], step: 362.5 });
    }
  }

  // ================================================================== Magnetventile
  function barbGeo(len = 11, rIn = 1.2, rRib = 2.2) {
    return kit.lathe([[rIn, 0], [3.2, 0, 0.3], [3.2, 2, 0.3], [rRib * 0.82, 2.2], [rRib * 0.82, 4], [rRib, 6.5], [rRib * 0.82, 6.6], [rRib * 0.82, 7.4], [rRib, 9.6], [rRib * 0.75, len], [rIn, len]], { segments: 24, closed: true });
  }
  /**
   * o: { prefix, title, num:{body,tube,arm,coil,clip,barb}, x, yb, z0, L, W, H, coilZ, coilD, coilH, bodyMat, bodyMaterial,
   *      ports:[{ id, face:'-x'|'+z'|'-z'|'top', y?, z?, kind:'push'|'barb', ring }], drainTop?, connSide:+1|-1, step, mount:'plate'|'console', elec }
   */
  function valve(o) {
    const cx = o.x, yb = o.yb, z0 = o.z0, L = o.L, W = o.W, H = o.H;
    const zc = z0 + L / 2, yTop = yb + H, czc = o.coilZ;
    const G = [kit.roundedBox(W, H - 2, L, 1.6).translate(cx, yb + 2 + (H - 2) / 2, zc)];
    // Standfüße mit Gewinde M4
    for (const dz of [-L / 2 + 6, L / 2 - 6]) G.push(kit.cylinder(4.5, 2.01, { fillet: 0.4, segments: 20 }).translate(cx, yb, zc + dz));
    // Spulensitz
    G.push(kit.cylinder(8, 1.5, { fillet: 0.5, segments: 28 }).translate(cx, yTop, czc));
    const ends = {};
    const portList = [];
    for (const pt of o.ports) {
      let at, dir;
      if (pt.face === 'top') { dir = [0, 1, 0]; at = [cx, yTop, pt.z]; G.push(kit.cylinder(5.6, 1.5, { fillet: 0.4, segments: 24 }).translate(cx, yTop, pt.z)); }
      else if (pt.face === '+z') { dir = [0, 0, 1]; at = [cx, pt.y, z0 + L]; G.push(kit.cylinder(5.6, 1.5, { fillet: 0.4, segments: 24 }).rotateX(Math.PI / 2).translate(cx, pt.y, z0 + L)); }
      else if (pt.face === '-z') { dir = [0, 0, -1]; at = [cx, pt.y, z0]; G.push(kit.cylinder(5.6, 1.5, { fillet: 0.4, segments: 24 }).rotateX(-Math.PI / 2).translate(cx, pt.y, z0)); }
      else { dir = [-1, 0, 0]; at = [cx - W / 2, pt.y, pt.z]; G.push(kit.cylinder(5.6, 1.5, { fillet: 0.4, segments: 24 }).rotateZ(Math.PI / 2).translate(cx - W / 2, pt.y, pt.z)); }
      portList.push({ pt, at: add(at, dir, 1.5), dir });
    }
    P({ number: o.num.body, name: `${o.title} – Ventilkörper`, material: o.bodyMaterial, spec: `${W} × ${H} × ${L} mm, Anschlüsse G1/8, Sitz Ø2,0, Standfüße M4`, mesh: kit.mergeParts(G), mat: o.bodyMat, step: o.step, explode: [0, -10, 0] });
    for (const { pt, at, dir } of portList) {
      if (pt.kind === 'push') {
        const pi = norm.pushIn(asm, { tube: pt.tube || 4, type: 'male', at: add(at, dir, 5), dir, number: '319', ringMat: pt.ring || 'plasticBlue', step: o.step + 0.4 });
        ends[pt.id] = pi.meta.ends[0];
      } else {
        const q = qY(dir);
        P({ number: o.num.barb, name: `Schlauchtülle Ø6 (G1/8) ${o.title}`, material: 'CuZn39Pb3', spec: 'für Silikon 6×3, 2 Widerhaken, Dichtring', mesh: kit.mergeParts([barbGeo(), kit.extrude(kit.hexShape(10), 3, { bevel: 0.3, axis: 'y' })]), mat: 'brass', pos: at, quat: q, step: o.step + 0.4 });
        ends[pt.id] = { pos: add(at, dir, 4), dir };
      }
    }
    // Ankerrohr (331) mit Festkern, Anker (332), Feder
    const tH = o.coilH + 6;
    const tube = kit.lathe([[4.2, 0], [5, 0, 0.3], [5, tH, 1], [0, tH], [0, tH - 9], [4.2, tH - 9]], { segments: 28, closed: true });
    const tubeParts = [{ geo: tube, mat: 'steelBrushed' }, { geo: kit.extrude(kit.hexShape(14), 2.5, { bevel: 0.3, axis: 'y' }).translate(0, -0.2, 0), mat: o.bodyMat }];
    if (o.drainTop) tubeParts.push({ geo: kit.cylinder(1.6, 3, { segments: 16 }).translate(0, tH, 0), mat: 'steelBrushed' });
    P({ number: o.num.tube, name: `${o.title} – Ankerführungsrohr`, material: '1.4305', spec: `Ø10 × ${tH}, Festkern eingeschweißt${o.drainTop ? ', Entlüftungsbohrung Ø1,2' : ''}, Einschraubsechskant SW14`, mesh: tubeParts, pos: [cx, yTop + 1.5, czc], step: o.step + 1, explode: [0, 50, 0] });
    const armG = registry.group(asm, { name: `${o.title} Anker`, pos: [cx, yTop + 1.5, czc] });
    P({ number: o.num.arm, name: `${o.title} – Anker mit Dichtung`, material: '1.4105', spec: 'Ø8 × 16, ferritischer Edelstahl, FKM-Dichtsitz Ø3', mesh: [{ geo: kit.cylinder(3.95, 15, { chamfer: 0.4, segments: 24 }).translate(0, 1, 0), mat: 'steelPolished' }, { geo: kit.cylinder(1.6, 1.2, { segments: 16 }), mat: 'rubberFKM' }], parent: armG, step: o.step + 0.8, explode: [0, 60, 0] });
    norm.spring(asm, { dOuter: 5, dWire: 0.4, length: 6, turns: 5, at: [0, 16, 0], dir: [0, 1, 0], parent: armG, step: o.step + 0.85 });
    // Spule (333) mit Steckanschluss + LED
    const R = o.coilD / 2, cH = o.coilH;
    const coil = kit.lathe([[5.2, 0], [R, 0, 1.2], [R, cH, 1.2], [5.2, cH]], { segments: 40, closed: true });
    const cs = o.connSide || 1;
    const connBox = kit.roundedBox(7, 16, 14, 1).translate(cs * (R + 2.5), cH / 2 + 2, 0);
    const ledMat = mat.custom('led', { emissive: o.ledColor || 0x3cff6a, emissiveIntensity: 0, color: 0x2a3a2a }, 'LED');
    const led = kit.cylinder(1.5, 1.2, { fillet: 0.5, segments: 16 }).rotateX(Math.PI / 2).translate(cs * (R + 2.5), cH / 2 + 5, 7);
    P({ number: o.num.coil, name: `${o.title} – Magnetspule 24 V DC`, material: 'PA66-GF30', spec: `Ø${o.coilD} × ${cH}, 24 V DC / 6 W, ED 100 %, Isolierstoffklasse H, Flachstecker 6,3, Kontroll-LED`,
      mesh: [{ geo: kit.mergeParts([coil, connBox]), mat: 'plasticBlack' }, { geo: led, mat: ledMat }], pos: [cx, yTop + 1.5, czc], step: o.step + 2, explode: [0, 70, 0] });
    const tabs = [];
    for (const dz of [-3.5, 3.5]) tabs.push(norm.faston(asm, { type: 'male', at: [cx + cs * (R + 2.5), yTop + 1.5 + cH / 2 + 10, czc + dz], dir: [0, 1, 0], spin: 90, number: '346', step: o.step + 2.2, explode: [0, 70, 0] }));
    elecPorts[o.elec] = { pos: [cx + cs * (R + 2.5), yTop + 1.5 + cH / 2 + 18, czc], dir: [0, 1, 0], d: 6.3 };
    // Halteklammer (334): U-Bügel über Spule, Schenkel entlang ±z, Rastnasen
    const clip = kit.bentSheet([[-R - 0.6, -cH * 0.55], [-R - 0.6, 0.4, 1.2], [-3, 0.4], [3, 0.4], [R + 0.6, 0.4, 1.2], [R + 0.6, -cH * 0.55], [R - 0.4, -cH * 0.55 - 1.4]], 0.7, 8);
    P({ number: o.num.clip, name: `${o.title} – Halteklammer`, material: '1.4310', spec: 'Federstahl 0,7 × 8, Rastschenkel, sichert Spule auf Ankerrohr', mesh: kit.xform(clip, { rot: [0, 90, 0] }), mat: 'springSteel', pos: [cx - 4, yTop + 1.5 + cH, czc], step: o.step + 2.5, explode: [0, 90, 0] });
    // Befestigung
    const yS = o.mount === 'console' ? CONS.y : PLATE.y;
    for (const dz of [-L / 2 + 6, L / 2 - 6]) norm.screwSet(asm, { size: 'M4x8', at: [cx, yS, zc + dz], dir: [0, 1, 0], step: o.step - 0.5 });
    const v = { armG, ledMat, key: o.stateKey, cur: 0, y0: armG.position.y };
    anim.valves.push(v);
    return { ends, top: [cx, yTop + 1.5 + tH, czc], tabs };
  }

  // 310 3/2-Wege-Ventil (unten rechts vorne)
  const v3 = valve({
    title: '3/2-Wege-Magnetventil', num: { body: '310', tube: '331', arm: '332', coil: '333', clip: '334', barb: '335' },
    x: 40, yb: PLATE.y + PLATE.t, z0: -101, L: 38, W: 20, H: 20, coilZ: -88, coilD: 26, coilH: 28, bodyMat: 'brass', bodyMaterial: 'CuZn39Pb3',
    ports: [{ id: 'in', face: '-x', y: PLATE.y + PLATE.t + 11, z: -70, kind: 'push' }, { id: 'out', face: '+z', y: PLATE.y + PLATE.t + 11, kind: 'push' }],
    drainTop: true, connSide: 1, step: 340, mount: 'plate', elec: 'elec.valve3', stateKey: 'valve3Open', ledColor: 0x3cff6a,
  });
  // Ablass-Winkeltülle auf dem Festkern
  {
    const at = v3.top;
    const elbow = kit.mergeParts([kit.cylinder(3, 5, { fillet: 0.4, segments: 20 }), kit.xform(barbGeo(10, 1, 2.0), { rot: [0, 0, 90], pos: [0, 3, 0] })]);
    P({ number: '335', name: 'Winkeltülle Ablass 3/2-Ventil', material: 'CuZn39Pb3', spec: 'M5 eingeschraubt, Tülle Ø4 für Silikon 6×3', mesh: elbow, mat: 'brass', pos: at, step: 342.6 });
    own.v3drain = { pos: [at[0] - 9.5, at[1] + 3, at[2]], dir: [-1, 0, 0] };
  }
  own.v3in = v3.ends.in; own.v3out = v3.ends.out;
  registry.port('valve3.in', own.v3in.pos, { dir: own.v3in.dir, d: 4, kind: 'water' });
  registry.port('valve3.out', own.v3out.pos, { dir: own.v3out.dir, d: 4, kind: 'water' });
  registry.port('valve3.drain', own.v3drain.pos, { dir: own.v3drain.dir, d: 4, kind: 'water' });

  // 312 Dampf-/Milchventil (Konsole vorne rechts)
  const sv = valve({
    title: 'Dampf-/Milchventil 2/2', num: { body: '312', tube: '351', arm: '352', coil: '353', clip: '354', barb: '355' },
    x: 44, yb: CONS.y + CONS.t, z0: -90, L: 34, W: 20, H: 22, coilZ: -72, coilD: 26, coilH: 26, bodyMat: 'brass', bodyMaterial: 'CuZn39Pb3',
    ports: [{ id: 'in', face: '-z', y: 199, kind: 'push', ring: 'plasticRed' }, { id: 'out', face: '-x', y: 199, z: -64, kind: 'push', ring: 'plasticRed' }],
    connSide: -1, step: 375, mount: 'console', elec: 'elec.steamValve', stateKey: 'steamValveOpen', ledColor: 0xffb040,
  });
  own.svIn = sv.ends.in; own.svOut = sv.ends.out;
  registry.port('steamValve.out', own.svOut.pos, { dir: own.svOut.dir, d: 4, kind: 'steam' });

  // 311 Drainageventil (Konsole hinten rechts, Kunststoffkörper)
  const dv = valve({
    title: 'Drainageventil 2/2', num: { body: '311', tube: '356', arm: '357', coil: '358', clip: '359', barb: '360' },
    x: 44, yb: CONS.y + CONS.t, z0: -204.5, L: 34, W: 20, H: 22, coilZ: -192, coilD: 24, coilH: 24, bodyMat: 'plasticDark', bodyMaterial: 'PA66-GF30',
    ports: [{ id: 'in', face: '+z', y: 199, kind: 'push', ring: 'plasticRed' }, { id: 'out', face: '-x', y: 196, z: -195, kind: 'barb' }],
    connSide: -1, step: 380, mount: 'console', elec: 'elec.drainValve', stateKey: 'drainValveOpen', ledColor: 0x40a0ff,
  });
  own.dvIn = dv.ends.in; own.dvOut = dv.ends.out;

  // T-Stück Dampfleitung (SB.out → Dampfventil / Drainageventil)
  {
    const t3 = norm.pushIn(asm, { tube: 4, type: 'tee', at: [44, 199, -130], dir: [0, 0, -1], spin: 180, number: '320', bodyMat: 'plasticWhite', ringMat: 'plasticRed', step: 385 });
    own.t3 = t3.meta.ends; // [ -z, +z, branch ]
  }
  // 337 Ablaufsammler (auf Trägerplatte)
  {
    const c = [47, PLATE.y + PLATE.t + 12, -120];
    const body = kit.mergeParts([kit.roundedBox(16, 12, 14, 2.5).translate(0, 6, 0), kit.extrude(kit.perforate(kit.roundedRectShape(10, 10, 2, -12, 0), [{ at: [-13, 0], d: 3.4 }]), 2, { bevel: 0.3, axis: 'y' }).translate(0, -12, 0)]);
    const barbs = [];
    const bTop = [c[0] + 0, c[1] + 12, c[2]], bSide = [c[0] - 8, c[1] + 6, c[2]], bB1 = [c[0] - 4, c[1], c[2]], bB2 = [c[0] + 4, c[1], c[2]];
    barbs.push(kit.xform(barbGeo(10, 1.2, 2.2), { pos: [0, 12, 0] }));
    barbs.push(kit.xform(barbGeo(10, 1.2, 2.2), { pos: [-8, 6, 0], rot: [0, 0, 90] }));
    barbs.push(kit.xform(barbGeo(10, 1.2, 2.2), { pos: [-4, 0, 0], rot: [180, 0, 0] }));
    barbs.push(kit.xform(barbGeo(10, 1.2, 2.2), { pos: [4, 0, 0], rot: [180, 0, 0] }));
    // Stelzen auf die Platte
    const legs = [[-6, -5], [6, -5], [-6, 5], [6, 5]].map(([x, z]) => kit.cylinder(1.6, 12, { segments: 12 }).translate(x, -12, z));
    P({ number: '337', name: 'Ablaufsammler 3-in-1', material: 'PP', spec: '16 × 12 × 14, 4 Tüllen Ø4 für Silikon 6×3, Stelzen 12 mm', mesh: kit.mergeParts([body, ...barbs, ...legs]), mat: 'plasticNatural', pos: c, step: 330 });
    norm.tappingScrew(asm, { size: 'ST2.9x6.5', at: [c[0] - 13, PLATE.y + PLATE.t + 2, c[2]], dir: [0, -1, 0], step: 330.5 });
    own.colTop = { pos: add(bTop, [0, 9, 0]), dir: [0, 1, 0] };
    own.colSide = { pos: add(bSide, [-9, 0, 0]), dir: [-1, 0, 0] };
    own.colB1 = { pos: add(bB1, [0, -9, 0]), dir: [0, -1, 0] };
    own.colB2 = { pos: add(bB2, [0, -9, 0]), dir: [0, -1, 0] };
  }
  // Verteiler-T-Stücke Hochdruck (über der Trägerplatte)
  {
    const t2 = norm.pushIn(asm, { tube: 4, type: 'tee', at: [44, 160, -192], dir: [0, 1, 0], spin: -90, number: '320', bodyMat: 'plasticWhite', ringMat: 'plasticBlue', step: 325 });
    own.t2 = t2.meta.ends; // [ +y, -y, branch(+z) ]
    const t1 = norm.pushIn(asm, { tube: 4, type: 'tee', at: [44, 127, -192], dir: [0, 1, 0], spin: -90, number: '320', bodyMat: 'plasticWhite', ringMat: 'plasticBlue', step: 324 });
    own.t1 = t1.meta.ends;
  }

  for (const [n, e] of Object.entries(elecPorts)) registry.port(n, e.pos, { dir: e.dir, d: e.d, kind: 'elec' });

  // ================================================================== Schläuche (connect)
  const stripe = stripeTexture();
  const hoses = [];
  // Leitungen laufen zonenübergreifend (laut KONZEPT erlaubt) → eigene Unterbaugruppe ohne Bauraum
  let lines = null;
  const L_ = () => {
    if (!lines) {
      const prev = registry.current;
      lines = registry.assembly('thermal.lines', { name: 'Hydraulikleitungen', number: '390', explode: [0, 0.45, -0.9], order: 31 });
      registry.current = prev;
    }
    return lines;
  };
  const PL = (o) => registry.part(L_(), o);
  function hoseLine(o) {
    // o: { number, name, pts, od, id, material, fluid, flow(state), bend, clamps:[0|1], ends: 'ear'|... }
    const bend = o.bend ?? (o.od <= 4 ? 10 : 12);
    const pts = o.pts.filter((p, i, a) => i === 0 || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1], p[2] - a[i - 1][2]) > 0.5);
    if (pts.length < 2) return null;
    const curve = kit.route(pts, bend);
    const len = curve.getLength();
    const seg = clamp(Math.ceil(len / 6), 12, 90);
    const geo = kit.hose(curve, o.od / 2, o.id / 2, { radial: o.od <= 4 ? 10 : 12, segments: seg });
    const isPTFE = /ptfe/i.test(o.material);
    const part = PL({
      number: o.number, name: o.name, material: o.material, spec: `${isPTFE ? 'PTFE' : 'Silikon VMQ'} Ø${o.od}×${o.id}, L = ${Math.round(len)} mm${o.spec ? ', ' + o.spec : ''}`,
      mesh: geo, mat: isPTFE ? mat.custom('plasticWhite', { transparent: true, opacity: 0.78, roughness: 0.35 }, 'PTFE natur') : 'silicone', step: o.step, explode: o.explode || [0, 0, 0], meta: { length: len, hose: true },
    });
    // Fluidkern
    const F = FLUID[o.fluid] || FLUID.cold;
    const tex = stripe.clone(); tex.needsUpdate = true; tex.repeat.set(Math.max(1, len / 9), 1);
    const fm = new THREE.MeshStandardMaterial({ color: F.color, emissive: F.emissive, emissiveIntensity: 1, emissiveMap: tex, map: tex, roughness: 0.2, metalness: 0, transparent: true, opacity: 0.85 });
    fm.userData = { key: 'fluid', label: 'Fluid' };
    const core = new THREE.Mesh(kit.tube(curve, o.id / 2 * 0.86, { radial: 6, segments: seg, caps: false }), fm);
    core.userData.noCap = true; core.userData.isFluid = true; core.userData.partId = part.id;
    core.castShadow = false; core.raycast = () => {};
    part.object.add(core);
    hoses.push({ part, tex, mat: fm, len, area: Math.PI * (o.id / 2) ** 2, flow: o.flow, r: o.id / 2, fill: 1 });
    // Ohrklemmen an Silikonenden
    if (!isPTFE) for (const which of o.clamps ?? [0, 1]) {
      const t = which ? 1 - 6 / len : 6 / len;
      const p = curve.getPointAt(clamp(t, 0, 1)), d = curve.getTangentAt(clamp(t, 0, 1));
      norm.earClamp(L_(), { d: o.od + 0.6, width: 5, at: p.toArray(), dir: d.toArray(), spin: 30, number: '318', step: o.step + 0.3, meta: { hose: true } });
    }
    return { part, curve, len };
  }
  function clipAt(h, t, foot) {
    if (!h) return;
    const p = h.curve.getPointAt(t), d = h.curve.getTangentAt(t);
    const q = qY(d.toArray());
    const ring = kit.ring(4.4, 3.3, 5, { segments: 20 }).translate(0, -2.5, 0);
    PL({ number: '338', name: 'Schlauchclip', material: 'PA66', spec: 'Clip für Ø6/Ø4-Schläuche, Rastfuß Ø5', mesh: ring, mat: 'plasticBlack', pos: p.toArray(), quat: q, step: 395 });
    if (foot) {
      const a = p.toArray(), b = foot;
      const dir = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) - 4;
      if (len > 1) PL({ number: '338', name: 'Schlauchclip', material: 'PA66', spec: 'Rastfuß mit Spreizdorn', mesh: kit.mergeParts([kit.roundedBox(4, Math.max(1, len), 3, 0.8).translate(0, len / 2 + 4, 0), kit.cylinder(3, 1.2, { segments: 16 }).translate(0, len + 3, 0)]), mat: 'plasticBlack', pos: a, quat: qY(dir), step: 395 });
    }
  }
  const info = (n) => registry.portInfo(n);
  const pEnd = (n, fallbackDir) => { const i = info(n); if (!i) return null; return { pos: i.pos, dir: i.dir ? nrm(i.dir) : fallbackDir, d: i.d }; };
  const lead = (e, L) => add(e.pos, e.dir, L);
  const toward = (a, b) => nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const LP = (o) => hoseLine({ od: 6, id: 3, material: 'VMQ', ...o });
  const HP = (o) => hoseLine({ od: 4, id: 2, material: 'PTFE', clamps: [], ...o });

  function connect(c) {
    // ---- Niederdruck: Tank → Flowmeter → Pumpe
    const tank = pEnd('tank.out', [0, -1, 0]), fmIn = pEnd('flowmeter.in', [0, -1, 0]), fmOut = pEnd('flowmeter.out', [0, 1, 0]), pIn = pEnd('pump.in', [-1, 0, 0]), pOut = pEnd('pump.out', [1, 0, 0]);
    if (tank && fmIn) {
      const a = tank, b = { ...fmIn, dir: fmIn.dir || toward(fmIn.pos, tank.pos) };
      const mid = [(a.pos[0] + b.pos[0]) / 2, Math.min(a.pos[1], b.pos[1]) - 12, (a.pos[2] + b.pos[2]) / 2];
      LP({ number: '313', name: 'Silikonschlauch Tank → Flowmeter', pts: [a.pos, lead(a, 14), mid, lead(b, 14), b.pos], fluid: 'cold', flow: (s) => s.pumpFlow || 0, step: 386 });
    }
    if (fmOut && pIn) {
      const a = fmOut, b = { ...pIn, dir: pIn.dir || toward(pIn.pos, fmOut.pos) };
      LP({ number: '313', name: 'Silikonschlauch Flowmeter → Pumpe', pts: [a.pos, lead(a, 14), lead(b, 14), b.pos], fluid: 'cold', flow: (s) => s.pumpFlow || 0, step: 386 });
    }
    // ---- Hochdruck: Pumpe → T1 (Drucksensor) → T2 → Kaffee-/Dampfblock
    const press = pEnd('pressure.port', [0, 1, 0]);
    const t1Bot = { pos: own.t1[1].pos, dir: [0, -1, 0] }, t1Top = { pos: own.t1[0].pos, dir: [0, 1, 0] }, t1Br = { pos: own.t1[2].pos, dir: own.t1[2].dir };
    const t2Bot = { pos: own.t2[1].pos, dir: [0, -1, 0] }, t2Top = { pos: own.t2[0].pos, dir: [0, 1, 0] }, t2Br = { pos: own.t2[2].pos, dir: own.t2[2].dir };
    const feed = press ? t1Bot : t2Bot;
    if (pOut) {
      const a = { ...pOut, dir: pOut.dir || [0, 1, 0] };
      const below = [feed.pos[0], PLATE.y - 16, feed.pos[2]];
      HP({ number: '314', name: 'PTFE-Druckleitung Pumpe → Verteiler', pts: [a.pos, lead(a, 12), [below[0], below[1] - 10, (a.pos[2] + below[2]) / 2], below, feed.pos], fluid: 'cold', flow: (s) => s.pumpFlow || 0, step: 387, spec: 'Push-In 4 mm, 16 bar / 100 °C' });
    }
    if (press) {
      HP({ number: '314', name: 'PTFE-Verbindung T-Stück → Verteiler', pts: [t1Top.pos, t2Bot.pos], fluid: 'cold', flow: (s) => s.pumpFlow || 0, step: 387 });
      const b = { ...press, dir: press.dir || [0, 1, 0] };
      HP({ number: '314', name: 'PTFE-Messleitung → Drucksensor', pts: [t1Br.pos, [44, 127, -170], [44, PLATE.y - 6, -168], lead(b, 14), b.pos], fluid: 'cold', flow: () => 0, step: 387 });
    }
    // T2 → Kaffee-Thermoblock
    const hCB = HP({ number: '314', name: 'PTFE-Leitung Verteiler → Kaffee-Thermoblock', pts: [t2Br.pos, [44, 158, -170], [44, own.cbIn.pos[1], own.cbIn.pos[2]], add(own.cbIn.pos, own.cbIn.dir, 6), own.cbIn.pos], fluid: 'cold', flow: (s) => s.pumpFlow || 0, step: 388 });
    // T2 → Dampf-Thermoblock (unter der Konsole nach vorne, durch Tülle hoch)
    const hSBin = HP({ number: '314', name: 'PTFE-Leitung Verteiler → Dampf-Thermoblock', pts: [t2Top.pos, [44, 180, -192], [34, 180, -172], [34, 182, -154], [34, own.sbIn.pos[1], -154], add(own.sbIn.pos, own.sbIn.dir, 4), own.sbIn.pos], fluid: 'cold', flow: (s) => (s.steamValveOpen && s.pumpOn ? (s.pumpFlow || 0) * 0.3 : 0), step: 388, bend: 7 });
    // ---- Kaffee-Thermoblock → 3/2-Ventil
    HP({ number: '315', name: 'PTFE-Heißwasserleitung Thermoblock → 3/2-Ventil', pts: [own.cbOut.pos, add(own.cbOut.pos, [0, 0, 1], 12), [own.cbOut.pos[0] + 3, own.v3in.pos[1] + 6, -50], [-1, own.v3in.pos[1], -52], [-1, own.v3in.pos[1], own.v3in.pos[2]], own.v3in.pos], fluid: 'hot', flow: (s) => s.pumpFlow || 0, step: 389, bend: 8 });
    // ---- 3/2-Ventil → Brühgruppe
    const bw = pEnd('brew.water.in', [0, 1, 0]);
    if (bw) {
      const b = { ...bw, dir: bw.dir || toward(bw.pos, own.v3out.pos) };
      HP({ number: '315', name: 'PTFE-Brühwasserleitung 3/2-Ventil → Brühgruppe', pts: [own.v3out.pos, add(own.v3out.pos, own.v3out.dir, 14), lead(b, 16), b.pos], fluid: 'hot', flow: (s) => (s.valve3Open ? s.pumpFlow || 0 : 0), step: 389, bend: 12 });
    }
    // ---- Brühgruppe → Kaffeeauslauf
    const bc = pEnd('brew.coffee.out', [0, 0, 1]), sc = pEnd('spout.coffee.in', [0, 1, 0]);
    if (bc && sc) {
      const a = { ...bc, dir: bc.dir || toward(bc.pos, sc.pos) }, b = sc;
      const top = Math.max(a.pos[1], b.pos[1]) + 18;
      LP({ number: '341', name: 'Silikonschlauch Kaffee Brühgruppe → Auslauf', pts: [a.pos, lead(a, 10), [a.pos[0], top, (a.pos[2] + b.pos[2]) / 2], lead(b, 14), b.pos], fluid: 'coffee', flow: (s) => s.coffeeFlow || 0, step: 392 });
    }
    // ---- Dampf: SB → T3 → Dampfventil / Drainageventil
    const t3m = own.t3[0], t3p = own.t3[1], t3b = own.t3[2];
    HP({ number: '316', name: 'PTFE-Dampfleitung Dampfblock → T-Stück', pts: [own.sbOut.pos, t3b.pos], fluid: 'steam', flow: (s) => (s.steamValveOpen || s.drainValveOpen ? 1.2 : 0), step: 390 });
    // T3 Enden: own.t3[0] = +y-lokal (dir -z → Richtung -z), [1] = Gegenrichtung (+z)
    const toSV = Math.abs(t3p.pos[2] - own.svIn.pos[2]) < Math.abs(t3m.pos[2] - own.svIn.pos[2]) ? t3p : t3m;
    const toDV = toSV === t3p ? t3m : t3p;
    HP({ number: '316', name: 'PTFE-Dampfleitung T-Stück → Dampfventil', pts: [toSV.pos, own.svIn.pos], fluid: 'steam', flow: (s) => (s.steamValveOpen ? 1.2 : 0), step: 390 });
    HP({ number: '316', name: 'PTFE-Dampfleitung T-Stück → Drainageventil', pts: [toDV.pos, own.dvIn.pos], fluid: 'steam', flow: (s) => (s.drainValveOpen ? 1.5 : 0), step: 390 });
    // Dampfventil → Venturi-Aufschäumer (Fallback Milchauslauf)
    const fr = pEnd('milk.frother.steam', [0, 1, 0]) || pEnd('spout.milk.in', [0, 1, 0]);
    if (fr) {
      const b = { ...fr, dir: fr.dir || [0, 1, 0] };
      const a = own.svOut;
      const yHi = clamp(Math.max(b.pos[1] + 22, 236), 236, 252);
      HP({ number: '317', name: 'PTFE-Dampfleitung Dampfventil → Aufschäumer', pts: [a.pos, add(a.pos, a.dir, 8), [4, a.pos[1], -48], [4, yHi, -20], [b.pos[0] + 2, yHi, b.pos[2] - 30], lead(b, 18), b.pos], fluid: 'steam', flow: (s) => (s.steamValveOpen ? 1.2 : 0), step: 391, bend: 14, spec: 'Push-In 4 mm, 260 °C' });
    }
    // ---- Drainage: 3/2-Ventil, Drainageventil, OPV → Sammler → Abtropfschale
    const hV3d = LP({ number: '340', name: 'Silikonschlauch Ablass 3/2-Ventil → Sammler', pts: [own.v3drain.pos, add(own.v3drain.pos, [-1, 0, 0], 5), [25, 170, -100], [27, 166, -114], [own.colTop.pos[0], 166, own.colTop.pos[2]], add(own.colTop.pos, [0, 1, 0], 4), own.colTop.pos], fluid: 'drain', flow: (s) => (s._v3burst || 0), step: 393, bend: 6 });
    const hDV = LP({ number: '340', name: 'Silikonschlauch Drainageventil → Sammler', pts: [own.dvOut.pos, add(own.dvOut.pos, [-1, 0, 0], 2), [16, 190, -195], [16, 124, -195], [16, 122, -185], [16, 122, -128], [22, own.colSide.pos[1], own.colSide.pos[2]], own.colSide.pos], fluid: 'drain', flow: (s) => (s.drainValveOpen ? 1.5 : 0), step: 393, bend: 7 });
    const opv = pEnd('opv.drain', [0, 1, 0]);
    if (opv) {
      const a = { ...opv, dir: opv.dir || [0, 1, 0] };
      LP({ number: '340', name: 'Silikonschlauch OPV → Sammler', pts: [a.pos, lead(a, 10), [own.colB1.pos[0], PLATE.y - 22, own.colB1.pos[2]], own.colB1.pos], fluid: 'drain', flow: (s) => s.opvFlow || 0, step: 393 });
    }
    const tray = pEnd('drain.tray', [0, 1, 0]);
    if (tray) {
      const b = tray;
      LP({ number: '340', name: 'Silikonschlauch Sammler → Abtropfschale', pts: [own.colB2.pos, [own.colB2.pos[0], PLATE.y - 20, own.colB2.pos[2]], [own.colB2.pos[0], PLATE.y - 24, -45], [b.pos[0] * 0.5 + 8, b.pos[1] + 26, b.pos[2] - 30], lead(b, 16), b.pos], fluid: 'drain', flow: (s) => (s._v3burst || 0) + (s.drainValveOpen ? 1.5 : 0) + (s.opvFlow || 0), step: 394 });
    }
    // Schlauchclips
    clipAt(hDV, 0.62, [10, 122, -150]);
    clipAt(hSBin, 0.22, [39, CONS.y, -183]);
    clipAt(hV3d, 0.45, null);
    void hCB;
  }

  // ================================================================== Animation
  let v3prev = false, burst = 0;
  const cHot = new THREE.Color(0xc98a5a), cGlow = new THREE.Color(0x7a1e06);
  function update(state = {}, dt = 0) {
    const s = state;
    dt = Math.min(0.1, Math.max(0, dt || 0));
    const k = 1 - Math.exp(-dt * 2.5);
    for (const h of anim.heaters) {
      const duty = s.powered === false ? 0 : clamp(+s[h.key] || 0, 0, 1);
      h.cur += (duty - h.cur) * k;
      h.mat.emissiveIntensity = h.cur * 2.2;
      h.mat.emissive.setRGB(1, 0.18 + 0.25 * h.cur, 0.03);
    }
    for (const b of anim.blocks) {
      const T = Number.isFinite(+s[b.key]) ? +s[b.key] : 20;
      b.cur += (T - b.cur) * k;
      const t = clamp((b.cur - 25) / 125, 0, 1);
      b.mat.color.copy(b.base).lerp(cHot, t * 0.55);
      b.mat.emissive.copy(cGlow).multiplyScalar(t * t * 0.6);
    }
    for (const v of anim.valves) {
      const on = !!s[v.key] && s.powered !== false;
      v.cur += ((on ? 1 : 0) - v.cur) * (1 - Math.exp(-dt * 30));
      v.armG.position.y = v.y0 + v.cur * 0.8;
      v.ledMat.emissiveIntensity = v.cur * 3;
    }
    // Entlastungsstoß beim Schließen des 3/2-Ventils
    const v3on = !!s.valve3Open;
    if (v3prev && !v3on) burst = 1.6;
    v3prev = v3on;
    burst = Math.max(0, burst - dt * 0.8);
    const sx = { ...s, _v3burst: burst * 2 };
    for (const h of hoses) {
      const q = Math.max(0, +h.flow(sx) || 0); // ml/s
      const vel = Math.min(260, (q * 1000) / h.area); // mm/s
      h.tex.offset.x -= (vel * dt) / 9;
      if (h.tex.offset.x < -1000) h.tex.offset.x += 1000;
      h.mat.emissiveIntensity = 0.4 + Math.min(1, q / 3) * 1.2;
    }
  }

  return { update, connect, ports: {} };
}
