// Brühwerk 2 — Elektronik (electronics, Nr. 700–799, order 70)
// Netzteilplatine, Steuerplatine, Platinenträger, Abschirmblech, Lüfter 60 mm, EMV-Filter,
// Kaltgerätebuchse C14 mit Sicherungsfach, Netzschalter, Kabelkanal und Kabelbaum (connect).
// Bauraum: x[60,116] y[20,250] z[−210,−45]; C14/Schalter sitzen in der Rückwand (z ≈ −215), Leitungen verlassen den Bauraum.
//
// Platinen-Koordinaten ("Board-Raum"): u entlang der Platine, v nach oben, w aus der Platine heraus.
// Platinen-Gruppen sind um +90° um Y gedreht: lokal u → Welt −z, v → y, w → +x.
import * as THREE from '../vendor/three.module.js';
import { kit } from '../core/kit.js';
import { mat } from '../core/materials.js';
import * as norm from '../core/normparts.js';
import { registry } from '../core/registry.js';

const DEG = Math.PI / 180;
const T = 1.6; // Leiterplattendicke
const fmt = (x) => String(+x.toFixed(1)).replace('.', ',');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const A = (v) => [v.x, v.y, v.z];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const zUp = (g) => g.rotateX(Math.PI / 2); // Drehkörper (+Y) → Board-Raum (+w)
// Quader mit Kantenradius; Kleinstteile (< 2 mm) scharfkantig, sonst 1–2 Radiensegmente (Dreiecksbudget)
const rb = (w, h, d, r, x = 0, y = 0, z = 0, seg) => {
  const small = Math.min(w, h, d) < 2;
  return kit.roundedBox(w, h, d, small && seg == null ? 0 : r, { segments: seg ?? (Math.min(w, h, d) > 12 ? 2 : 1) }).translate(x, y, z);
};

// Hauptmaße (Welt-mm)
const PLATE_X = 63.5, PLATE_T = 1.5, PF = PLATE_X + PLATE_T; // Platinenträger
const CTRL = { x: 75, y: 198, z: -134, w: 150, h: 100 }; // Steuerplatine (Rückseite bei x = 75)
const PSU = { x: 73, y: 89, z: -119.3, w: 60, h: 110 }; // Netzteilplatine (hochkant)
const FAN = { y: 116, z: -179.5 }; // Lüftermitte, Ansaugseite bei x = PF
const EMV = { x0: 66, x1: 106, y0: 28, y1: 88, z0: -88, z1: -58 };
const DUCT = { x0: PF, x1: 86, y0: 24, y1: 246, z0: -57, z1: -46 };

// ---------------------------------------------------------------- Leiterplatten-Textur (DataTexture, node-sicher)
const PCB_C = { mask: [22, 84, 50], cu: [46, 124, 72], gap: [15, 62, 37], tin: [206, 207, 201], silk: [232, 232, 226], dark: [12, 44, 27] };
function pcbTexture(W, H, ppm, draw) {
  const w = Math.round(W * ppm), h = Math.round(H * ppm);
  const data = new Uint8Array(w * h * 4);
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < w * h; i++) { const n = (rnd() - 0.5) * 6; data[i * 4] = PCB_C.mask[0] + n; data[i * 4 + 1] = PCB_C.mask[1] + n; data[i * 4 + 2] = PCB_C.mask[2] + n; data[i * 4 + 3] = 255; }
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = (y * w + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; };
  const X = (u) => (u + W / 2) * ppm, Y = (v) => (v + H / 2) * ppm;
  const api = {
    rect(u0, v0, u1, v1, c) {
      const x0 = Math.round(X(Math.min(u0, u1))), x1 = Math.round(X(Math.max(u0, u1))), y0 = Math.round(Y(Math.min(v0, v1))), y1 = Math.round(Y(Math.max(v0, v1)));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, c);
    },
    disc(u, v, r, c) {
      const cx = X(u), cy = Y(v), R = Math.max(0.6, r * ppm);
      for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= R * R) put(x, y, c);
    },
    line(pts, t, c) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L * ppm * 1.2));
        for (let k = 0; k <= n; k++) api.disc(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, t / 2, c);
      }
    },
    trace(pts, t) { api.line(pts, t + 0.7, PCB_C.gap); api.line(pts, t, PCB_C.cu); },
    frame(u0, v0, u1, v1, t = 0.25, c = PCB_C.silk) { api.rect(u0, v0, u1, v0 + t, c); api.rect(u0, v1 - t, u1, v1, c); api.rect(u0, v0, u0 + t, v1, c); api.rect(u1 - t, v0, u1, v1, c); },
    pad(u, v, a, b = a) { api.rect(u - a / 2, v - b / 2, u + a / 2, v + b / 2, PCB_C.tin); },
    via(u, v) { api.disc(u, v, 0.45, PCB_C.tin); api.disc(u, v, 0.18, PCB_C.dark); },
  };
  draw(api);
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8;
  tex.repeat.set(1 / W, 1 / H); tex.offset.set(0.5, 0.5);
  tex.needsUpdate = true;
  return tex;
}
function pcbMaterial(tex) {
  const m = mat.custom('pcb', { color: 0xffffff }, 'Leiterplatte Lötstopp grün (mit Leiterbild)');
  m.map = tex; m.needsUpdate = true;
  return m;
}

// ---------------------------------------------------------------- Bauteil-Geometrien (Board-Raum, Basis bei w = 0)
function elkoGeo(d, h) {
  const r = d / 2;
  const body = zUp(kit.lathe([[0, 0.5], [r - 0.5, 0.5, 0.2], [r, 1.1, 0.4], [r, h - 2.0], [r - 0.45, h - 1.5, 0.2], [r, h - 1.0, 0.2], [r, h - 0.3, 0.2], [r - 0.6, h - 0.05], [0, h - 0.05]], { segments: 18 }));
  const top = zUp(kit.cylinder(r - 0.6, 0.12, { segments: 18 }).translate(0, h - 0.1, 0));
  const vent = kit.mergeParts([rb(d * 0.62, 0.35, 0.1, 0, 0, 0, h + 0.03, 1), rb(0.35, d * 0.62, 0.1, 0, 0, 0, h + 0.03, 1)]);
  const stripe = zUp(kit.lathe([[r + 0.04, 1.6], [r + 0.04, h - 2.2]], { segments: 6, phiStart: 160, phiLength: 50 }));
  const seal = zUp(kit.cylinder(r - 0.7, 0.55, { segments: 20 }));
  return { body, top, vent, stripe, seal };
}
function elkoMesh(d, h, sleeve) {
  const g = elkoGeo(d, h);
  return [{ geo: g.body, mat: sleeve }, { geo: g.top, mat: 'aluAnodized' }, { geo: g.vent, mat: 'steelBlack' }, { geo: g.stripe, mat: 'plasticGrey' }, { geo: g.seal, mat: 'rubber' }];
}
/** Gull-Wing-Anschluss (entlang +x, Fuß auf w = 0) */
function gullLead(len, width, rise, t = 0.15) {
  const prof = kit.thickPolyline([[0, rise], [len * 0.35, rise, 0.2], [len * 0.62, t / 2, 0.2], [len, t / 2]], t);
  return kit.extrude(prof, width, { bevel: 0, curveSegments: 2 }).translate(0, 0, -width / 2).rotateX(Math.PI / 2);
}
function qfpGeo(n = 16, body = 10, pitch = 0.5) {
  const lead = gullLead(1.0, 0.22, 0.75);
  const leads = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * pitch;
    const rot = [0, 0, s * 90];
    const m = new THREE.Matrix4().makeRotationZ(s * 90 * DEG).multiply(new THREE.Matrix4().makeTranslation(body / 2 - 0.05, off, 0));
    leads.push({ geo: lead, pos: new THREE.Vector3().setFromMatrixPosition(m).toArray(), rot });
  }
  return {
    body: kit.mergeParts([rb(body, body, 1.4, 0.15, 0, 0, 0.15 + 0.7)]),
    dot: kit.cylinder(0.45, 0.06, { segments: 12 }).rotateX(Math.PI / 2).translate(-body / 2 + 1.2, body / 2 - 1.2, 1.56),
    leads: kit.mergeParts(leads),
  };
}
function dpakGeo() {
  const lead = gullLead(2.6, 0.75, 1.1, 0.5);
  return {
    body: rb(6.5, 6.1, 2.3, 0.2, 0, 0, 1.15),
    metal: kit.mergeParts([rb(5.3, 1.6, 0.5, 0.1, 0, 3.6, 0.25), { geo: lead.clone(), pos: [-2.28, -3.05, 0], rot: [0, 0, -90] }, { geo: lead.clone(), pos: [2.28, -3.05, 0], rot: [0, 0, -90] }]),
  };
}
function dipGeo(pins, bodyL, bodyW = 6.4, h = 3.3) {
  const n = pins / 2, legs = [];
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const u = (i - (n - 1) / 2) * 2.54;
    legs.push(kit.mergeParts([rb(1.4, 0.4, 0.25, 0.05, u, s * (bodyW / 2 + 0.2), 1.6), rb(0.5, 0.25, 2.6, 0.05, u, s * (bodyW / 2 + 0.4), 0.3)]));
  }
  return { body: kit.mergeParts([rb(bodyL, bodyW, h, 0.4, 0, 0, 0.6 + h / 2)]), notch: kit.cylinder(0.8, 0.08, { segments: 14 }).rotateX(Math.PI / 2).translate(-bodyL / 2 + 1.4, 0, 0.6 + h), legs: kit.mergeParts(legs) };
}
function to220Geo() {
  // Gehäuse: Breite u (10), Dicke v (4,5), Höhe w; Kühlfahne an Rückseite v = 0; Beine nach unten
  const tab = kit.extrude(kit.polyShape([[-5, 0], [5, 0], [5, 6.3, 0.4], [3.6, 6.3], [3.6, 5.4], [-3.6, 5.4], [-3.6, 6.3], [-5, 6.3, 0.4]], [kit.circleShape(1.8, 0, 2.8, 20)]), 1.27, { bevel: 0.1 });
  tab.rotateX(Math.PI / 2).translate(0, 1.27, 9.2); // Fahne v 0..1,27 über dem Gehäuse
  const legs = [-2.54, 0, 2.54].map((u) => kit.mergeParts([rb(0.8, 0.5, 4.5, 0.08, u, 2.4, 3.0), rb(1.3, 0.5, 1.2, 0.1, u, 2.4, 5.6)]));
  return { body: rb(10, 4.5, 9.2, 0.35, 0, 2.25, 4.6 + 0.05), tab: kit.mergeParts([tab, rb(10, 1.27, 9.0, 0.1, 0, 0.64, 4.6)]), legs: kit.mergeParts(legs) };
}
function ledGeo(r = 1.5) {
  return zUp(kit.lathe([[0, 0], [r + 0.3, 0, 0.1], [r + 0.3, 1.0, 0.1], [r, 1.0], [r, 3.6], ...Array.from({ length: 7 }, (_, i) => { const a = ((i + 1) / 8) * (Math.PI / 2); return [r * Math.cos(a), 3.6 + r * Math.sin(a)]; }), [0, 3.6 + r]], { segments: 12 }));
}

export function build(ctx) {
  const asm = registry.assembly('electronics', { name: 'Elektronik', number: '700', explode: [1, 0, 0], order: 70 });
  const P = (o) => registry.part(asm, o);
  const leds = {}; // Name → { mat, color }
  const ledMat = (name, color) => {
    const m = mat.custom('led', { color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35).getHex(), emissive: color, emissiveIntensity: 0.04, roughness: 0.25 }, `LED ${name}`);
    leds[name] = { mat: m, color };
    return m;
  };
  const anim = { relays: [], rocker: null, rotor: null, fanAngle: 0 };

  // ================================================================ 738 Platinenträger (Blech, YZ-Ebene)
  const plateShape = kit.roundedRectShape(162, 226, 4, 128, 135);
  const plateHoles = [];
  for (const [u, v] of [[-71, -46], [-71, 46], [71, -46], [71, 46]]) plateHoles.push({ at: [-CTRL.z + u, CTRL.y + v], d: 3.4 });
  for (const [u, v] of [[-25, -50], [-25, 50], [25, -50], [25, 50]]) plateHoles.push({ at: [-PSU.z + u, PSU.y + v], d: 3.4 });
  for (const [a, b] of [[-25, -25], [-25, 25], [25, -25], [25, 25]]) plateHoles.push({ at: [-FAN.z + a, FAN.y + b], d: 3.0 });
  plateHoles.push({ at: [73, 24.5], d: 3.4 }, { at: [73, 91.5], d: 3.4 }, { at: [200, 26], d: 4.3 }, { at: [73, 124], d: 4.3 }, { at: [135, 26], d: 2.5 }, { at: [105, 26], d: 2.5 });
  for (const y of [40, 135, 230]) plateHoles.push({ at: [51.5, y], d: 2.5 });
  plateHoles.push({ at: [145, 146], d: 2.5 }, { at: [103, 146], d: 2.5 });
  kit.perforate(plateShape, plateHoles);
  kit.perforate(plateShape, { grid: [9, 9], pitch: [6.2, 5.4], d: 5, shape: 'hex', stagger: true, center: [-FAN.z, FAN.y], clip: (x, y) => Math.hypot(x + FAN.z, y - FAN.y) < 25.5 });
  kit.perforate(plateShape, [kit.slot(60, 6, 128, 236), kit.slot(60, 6, 128, 34)]); // Kabeldurchführungen zum Thermik-Raum
  const plateGeo = kit.extrude(plateShape, PLATE_T, { bevel: 0.2, curveSegments: 6 });
  P({
    number: '738', name: 'Platinenträger', material: 'DC01 verzinkt', spec: '162 × 226 × 1,5, Lüfterausschnitt Wabe Ø 51, Durchzüge M3, 2 Kabeldurchführungen 60 × 6 (Befestigung am Chassis: housing)',
    mesh: plateGeo, mat: 'steelZinc',
    pos: [PLATE_X, 0, 0], rot: [0, 90, 0], explode: [0, 0, -15], step: 700,
  });

  // ================================================================ 702 Steuerplatine
  const ctrlG = registry.group(asm, { name: 'Steuerplatine', pos: [CTRL.x, CTRL.y, CTRL.z], rot: [0, 90, 0] });
  const psuG = registry.group(asm, { name: 'Netzteilplatine', pos: [PSU.x, PSU.y, PSU.z], rot: [0, 90, 0] });
  ctrlG.updateMatrix(); psuG.updateMatrix();
  const toW = (G, p) => A(V(p).applyMatrix4(G.matrix));
  const dirW = (G, d) => A(V(d).transformDirection(G.matrix));

  // --- Bauteil-Plan Steuerplatine (u, v in mm)
  const RELAYS = [{ ref: 'K1', u: -41.5, fn: 'Kaffeeheizung' }, { ref: 'K2', u: -9.5, fn: 'Dampfheizung' }, { ref: 'K3', u: 22.5, fn: 'Mahlmotor' }];
  const TRIACS = [{ ref: 'Q1', u: 5.0, fn: 'Kaffee-Heizpatrone' }, { ref: 'Q2', u: 19.6, fn: 'Dampf-Heizpatrone' }, { ref: 'Q3', u: 34.3, fn: 'Pumpe 230 V (Bestückungsoption)' }];
  const MOSFETS = [[26, 12], [38, 12], [50, 12], [26, 25], [38, 25], [50, 25]];
  const LED_ROW = ['Netz', 'Pumpe', 'Heizung', 'Dampf', 'Ventil', 'Milch', 'Mühle', 'Brüheinheit', 'Fehler'];
  const JDEF = [
    { ref: 'J1', n: 2, pitch: 7.5, axis: 'v', u: 67, v: -26, kind: 'power', label: 'Netz L/N ein' },
    { ref: 'J2', n: 4, pitch: 7.5, axis: 'v', u: -63, v: -33, kind: 'power', label: 'Heizungen 230 V (Q1, Q2, Q3, N)' },
    { ref: 'J3', n: 3, pitch: 5.0, axis: 'v', u: -63, v: -7, kind: 'power', label: 'Sicherheitskette (Thermosicherungen)' },
    { ref: 'J4', n: 4, pitch: 3.96, axis: 'v', u: -63, v: 12, kind: 'mid', label: 'Versorgung 24 V / 5 V vom Netzteil' },
    { ref: 'J5', n: 6, pitch: 3.0, axis: 'v', u: -63, v: 33, kind: 'mid', label: 'Pumpe, Magnetventile 24 V' },
    { ref: 'J6', n: 6, pitch: 2.54, axis: 'u', u: -24, v: 44, kind: 'sig', label: 'Motoren 24 V' },
    { ref: 'J7', n: 8, pitch: 2.54, axis: 'u', u: 0, v: 44, kind: 'sig', label: 'Analoge Sensoren (NTC, Druck)' },
    { ref: 'J8', n: 12, pitch: 2.54, axis: 'u', u: 31, v: 44, kind: 'sig', label: 'Digitale Sensoren (Durchfluss, Reed, Schalter)' },
    { ref: 'J9', n: 3, pitch: 2.54, axis: 'u', u: 58, v: 44, kind: 'sig', label: 'Lüfter' },
  ];
  const JSTYLE = { power: { W: 10, H: 10, plugH: 8, hdr: 'plasticWhite', plug: 'plasticBeige' }, mid: { W: 8, H: 8.5, plugH: 6.5, hdr: 'plasticWhite', plug: 'plasticWhite' }, sig: { W: 6, H: 6.5, plugH: 6, hdr: 'plasticWhite', plug: 'plasticNatural' } };

  const ctrlTex = pcbTexture(CTRL.w, CTRL.h, 5, (d) => {
    // Massefläche Logikteil
    d.rect(-74, 4, 74, 49, PCB_C.cu);
    // Netzleitungen (dicke Kupferbahnen, 2,5–3 mm)
    d.trace([[67, -22], [67, -12], [58, -12], [58, -24]], 3);
    d.trace([[58, -46], [58, -48.5], [-40, -48.5]], 2.5);
    for (const t of TRIACS) d.trace([[t.u - 2.54, -27], [t.u - 2.54, -24]], 1.8);
    for (const [i, r] of RELAYS.entries()) { d.trace([[r.u - 12, -8], [-58, -8 - i * 3], [-63, -8 - i * 3]], 2); d.trace([[r.u + 12, -8], [r.u + 12, -24 + i]], 2); }
    d.trace([[-63, -44.25], [-55, -44.25], [-55, -27], [TRIACS[0].u, -27]], 2.5);
    d.trace([[-63, -36.75], [-50, -36.75], [-50, -26], [TRIACS[1].u, -26]], 2.5);
    d.trace([[-63, -29.25], [-45, -29.25], [-45, -25], [TRIACS[2].u, -25]], 2.5);
    d.trace([[-63, -21.75], [67, -21.75], [67, -29.75]], 3);
    // Logik: MCU-Fächer
    for (let i = 0; i < 16; i++) {
      const o = (i - 7.5) * 0.5;
      d.trace([[-6.2, 20 + o], [-9, 20 + o * 2.6], [-20, 20 + o * 2.6], [-22, 24 + o * 2]], 0.25);
      d.trace([[6.2, 20 + o], [9, 20 + o * 2.2], [21, 20 + o * 2.2], [22, 15 + o * 1.5]], 0.25);
      d.trace([[o, 26.2], [o * 2.6, 29], [o * 4, 38], [o * 6, 41]], 0.25);
      if (i % 2) d.trace([[o, 13.8], [o * 2, 9], [o * 7 - 30, 6.5]], 0.25);
    }
    for (const [u, v] of MOSFETS) { d.trace([[u, v - 4], [u, v - 6.5], [-63, v - 6.5]], 0.6); d.pad(u, v + 3.6, 5.6, 2); d.pad(u - 2.28, v - 4.6, 1, 2.4); d.pad(u + 2.28, v - 4.6, 1, 2.4); }
    for (let i = 0; i < LED_ROW.length; i++) { const u = -34 + i * 3.5; d.trace([[u, 29], [u, 27], [-14 + i * 0.8, 26.5]], 0.3); d.pad(u - 1.27, 33, 1.3); d.pad(u + 1.27, 33, 1.3); }
    for (let i = 0; i < 30; i++) d.via(-70 + (i % 10) * 15 + (i > 9 ? 4 : 0), 6 + Math.floor(i / 10) * 18);
    // Bestückungsdruck (Umrisse, keine Schrift)
    for (const r of RELAYS) d.frame(r.u - 15, -14.6, r.u + 15, -1.4);
    d.frame(-14.5, -48.8, 46.5, -29.6);
    d.frame(-7, 13, 7, 27); d.frame(-16.8, 14, -11.2, 26);
    for (const j of JDEF) { const L = j.n * j.pitch + 2.4, W = JSTYLE[j.kind].W; if (j.axis === 'v') d.frame(j.u - W / 2 - 0.6, j.v - L / 2 - 0.6, j.u + W / 2 + 0.6, j.v + L / 2 + 0.6); else d.frame(j.u - L / 2 - 0.6, j.v - W / 2 - 0.6, j.u + L / 2 + 0.6, j.v + W / 2 + 0.6); }
    d.frame(-57.8, 39, -36.2, 49); d.frame(53.6, -46.6, 62.4, -23.4);
    // Kriechstrecken-Markierung neben dem Schlitz
    d.rect(-58, 0.2, 66, 0.5, PCB_C.silk); d.rect(-58, 3.5, 66, 3.8, PCB_C.silk);
    for (const [u, v] of [[-71, -46], [-71, 46], [71, -46], [71, 46]]) { d.disc(u, v, 3.2, PCB_C.tin); }
  });
  const ctrlShape = kit.roundedRectShape(CTRL.w, CTRL.h, 2.5);
  kit.perforate(ctrlShape, [[-71, -46], [-71, 46], [71, -46], [71, 46]].map(([u, v]) => ({ at: [u, v], d: 3.2 })));
  kit.perforate(ctrlShape, [kit.slot(124, 1.6, 4, 2), kit.slot(18, 1.6, -4.5 + 52, -38, 90)]);
  const ctrlBoardGeo = kit.extrude(ctrlShape, T, { bevel: 0.12, curveSegments: 8 });
  const ctrlBoard = new THREE.Mesh(ctrlBoardGeo, [pcbMaterial(ctrlTex), mat.fr4]);
  P({ number: '702', name: 'Steuerplatine (MCU-Board)', material: 'FR-4', spec: '150 × 100 × 1,6, 2 Lagen Cu 35 µm, Lötstopp grün, Schlitz 124 × 1,6 (Kriechstrecke ≥ 8 mm Netz/SELV)', mesh: ctrlBoard, parent: ctrlG, explode: [0, 0, 40], step: 720 });

  // Abstandsbolzen (instanziert) + Schrauben
  const standoff = (L) => kit.extrude(kit.perforate(kit.hexShape(5.5), [{ at: [0, 0], d: 2.5 }]), L, { bevel: 0.25, curveSegments: 6 });
  const ctrlHoles = [[-71, -46], [-71, 46], [71, -46], [71, 46]];
  P({ number: '739', name: 'Abstandsbolzen M3 × 10 (Steuerplatine)', material: 'CuZn39Pb3', spec: 'Sechskant SW 5,5, Innengewinde M3 beidseitig, vernickelt', mesh: kit.instance(standoff(CTRL.x - PF), ctrlHoles.map(([u, v]) => ({ pos: [u, v, -(CTRL.x - PF)] })), mat.chrome), parent: ctrlG, explode: [0, 0, 18], step: 712 });
  for (const [u, v] of ctrlHoles) {
    norm.screw(asm, { iso: 'ISO 14583', size: 'M3x6', at: [u, v, T], dir: [0, 0, -1], parent: ctrlG, step: 721, explode: [0, 0, 60] });
    norm.washer(asm, { size: 'M3', at: toW(ctrlG, [u, v, -(CTRL.x - PF)]).map((x, i) => (i === 0 ? PLATE_X : x)), dir: [-1, 0, 0], step: 711 });
    norm.screw(asm, { iso: 'ISO 14580', size: 'M3x6', at: [PLATE_X - 0.5, CTRL.y + v, CTRL.z - u], dir: [1, 0, 0], step: 711, explode: [-20, 0, 0] });
  }

  // --- MCU QFP-64
  const qfp = qfpGeo();
  P({ number: '703', name: 'Mikrocontroller QFP-64', material: 'Epoxid', spec: 'LQFP-64, Gehäuse 10 × 10 × 1,4, 64 Anschlüsse, Raster 0,5, Gull-Wing, Pin-1-Marke als Mulde', mesh: [{ geo: qfp.body, mat: 'icBlack' }, { geo: qfp.dot, mat: 'plasticGrey' }, { geo: qfp.leads, mat: 'tin' }], parent: ctrlG, pos: [0, 20, T], explode: [0, 0, 30], step: 722 });
  // Quarz HC-49/US mit Lastkondensatoren
  const xtal = zUp(kit.rectLathe(11, 4.65, 2.3, [[0, 0.4], [2.3, 0.4, 0.2], [2.3, 3.6, 0.7], [0, 3.6]], { cornerSegments: 4 })).rotateZ(Math.PI / 2);
  P({ number: '730', name: 'Quarz 8 MHz HC-49/US', material: 'Neusilber', spec: '11,0 × 4,65 × 3,6, Grundton 8,000 MHz, CL 18 pF, Isolierfuß', mesh: [{ geo: xtal, mat: 'steelPolished' }, { geo: rb(4.8, 11.4, 0.4, 0.15, 0, 0, 0.2), mat: 'plasticBlack' }], parent: ctrlG, pos: [-14, 20, T], explode: [0, 0, 30], step: 722 });
  // Spannungsregler + 6 MOSFET-Motortreiber (DPAK, instanziert)
  const dp = dpakGeo();
  P({ number: '731', name: 'Spannungsregler 5 V → 3,3 V (LDO)', material: 'Epoxid', spec: 'TO-252 (DPAK), 1 A, Dropout 0,4 V', mesh: [{ geo: dp.body, mat: 'icBlack' }, { geo: dp.metal, mat: 'tin' }], parent: ctrlG, pos: [16, 33, T], rot: [0, 0, 180], explode: [0, 0, 30], step: 722 });
  const mosT = MOSFETS.map(([u, v]) => ({ pos: [u, v, T] }));
  const mosG = new THREE.Group(); mosG.add(kit.instance(dp.body, mosT, mat.icBlack), kit.instance(dp.metal, mosT, mat.tin));
  const mos = P({ number: '732', name: 'MOSFET-Leistungstreiber 24 V (Low-Side)', material: 'Epoxid', spec: 'N-Kanal 60 V / 30 A, RDS(on) 12 mΩ, TO-252; Pumpe, 3 Ventile, Brühmotor, Stellmotor', mesh: mosG, parent: ctrlG, explode: [0, 0, 30], step: 722 });
  mos.quantity = MOSFETS.length;
  // SMD-Kleinteile (0805, instanziert): Abblockkondensatoren, Widerstände, Freilaufdioden
  const smd = [];
  for (let i = 0; i < 4; i++) smd.push([-8.5, 15 + i * 3.4, 90], [8.5, 15 + i * 3.4, 90]);
  for (let i = 0; i < LED_ROW.length; i++) smd.push([-34 + i * 3.5, 29.5, 90]);
  for (const [u, v] of MOSFETS) smd.push([u - 5.2, v + 1, 90], [u + 5.2, v + 1, 90]);
  for (const r of RELAYS) smd.push([r.u - 3, 7.2, 0], [r.u + 3, 7.2, 0], [r.u, 9.6, 0]);
  for (let i = 0; i < 6; i++) smd.push([-48 + i * 4, 9.5, 0], [-44 + i * 4, 30, 90]);
  smd.push([-14, 11.5, 0], [-14, 28.5, 0], [12, 27, 0], [20, 27, 0], [-24, 15, 90], [-24, 19, 90], [-24, 23, 90]);
  const smdT = smd.map(([u, v, r]) => ({ pos: [u, v, T], rot: [0, 0, r] }));
  const smdGrp = new THREE.Group();
  smdGrp.add(kit.instance(rb(1.3, 1.25, 0.5, 0, 0, 0, 0.25), smdT, mat.icBlack), kit.instance(kit.mergeParts([rb(0.38, 1.27, 0.52, 0, -0.83, 0, 0.26), rb(0.38, 1.27, 0.52, 0, 0.83, 0, 0.26)]), smdT, mat.tin));
  const smdP = P({ number: '737', name: 'SMD-Widerstände/-Kondensatoren 0805', material: 'Keramik', spec: '2,0 × 1,25 × 0,5, Abblock 100 nF X7R, Vorwiderstände, Gate-Widerstände', mesh: smdGrp, parent: ctrlG, explode: [0, 0, 22], step: 722 });
  smdP.quantity = smd.length;
  // Elkos 470 µF / 35 V
  for (const v of [16, 29]) P({ number: '707', name: 'Elko 470 µF / 35 V', material: 'Al-Elektrolyt', spec: 'Ø 10 × 20, radial RM 5, 105 °C, Sollbruch-Kreuz', mesh: elkoMesh(10, 20, mat.color(0x1d2a3c, { rough: 0.45, label: 'Elko-Hülse blau' })), parent: ctrlG, pos: [66, v, T], explode: [0, 0, 45], step: 724 });
  // Status-LEDs (3 mm, je eigenes Material für die Animation)
  const ledG = ledGeo();
  const LED_COL = { Netz: 0x22ff44, Pumpe: 0xffb020, Heizung: 0xff6a10, Dampf: 0xff6a10, Ventil: 0xffd030, Milch: 0x40a0ff, 'Mühle': 0xffd030, 'Brüheinheit': 0x40a0ff, Fehler: 0xff1a10 };
  LED_ROW.forEach((name, i) => P({ number: '736', name: 'Status-LED 3 mm', material: 'PC', spec: `LD${i + 1} „${name}“, diffus, 2 mA, RM 2,54`, mesh: ledG, mat: ledMat(name, LED_COL[name]), parent: ctrlG, pos: [-34 + i * 3.5, 33, T + 1.5], explode: [0, 0, 26], step: 724, meta: { ref: `LD${i + 1}` } }));
  // Programmier-Pfostenstecker 1 × 5
  const pinRow = (n, pitch) => kit.mergeParts(Array.from({ length: n }, (_, i) => rb(0.64, 0.64, 11.5, 0, (i - (n - 1) / 2) * pitch, 0, 5.75 - 3)));
  P({ number: '735', name: 'Pfostenstecker 1 × 5 (Programmierung)', material: 'PBT-GF30', spec: 'RM 2,54, Stifte 0,64 vergoldet, Isolierkörper 2,5', mesh: [{ geo: rb(12.7, 2.5, 2.5, 0.2, 0, 0, 1.25), mat: 'plasticBlack' }, { geo: pinRow(5, 2.54), mat: 'gold' }], parent: ctrlG, pos: [-30, 9, T], explode: [0, 0, 30], step: 724 });

  // --- Relais K1–K3 (transparente Haube, sichtbarer Anker)
  const relayCover = zUp(kit.rectLathe(29, 12, 1.2, [[0, 0], [1.2, 0, 0.1], [1.2, 15, 0.7], [0.45, 15], [0.45, 0.6], [0, 0.6]], { cornerSegments: 3, closed: true }));
  const coverMat = mat.custom('plasticBlue', { transparent: true, opacity: 0.38, depthWrite: false, roughness: 0.2 }, 'PC transparent blau');
  const coil = kit.mergeParts([kit.cylinder(4.1, 11, { segments: 20 }).rotateZ(-Math.PI / 2).translate(-12, 0, 6.5)]);
  const bobbin = kit.mergeParts([kit.cylinder(5.2, 0.9, { segments: 20 }).rotateZ(-Math.PI / 2).translate(-12.9, 0, 6.5), kit.cylinder(5.2, 0.9, { segments: 20 }).rotateZ(-Math.PI / 2).translate(-1.0, 0, 6.5), rb(28.2, 11.2, 1.4, 0.3, 0, 0, 0.7)]);
  const yoke = kit.bentSheet([[-13.6, 1.4], [-13.6, 12.2, 0.8], [0.9, 12.2]], 1.0, 8).translate(0, 0, -4).rotateX(Math.PI / 2);
  const contacts = kit.mergeParts([rb(0.4, 6, 10, 0.1, 10.5, 0, 6.4), rb(0.4, 6, 10, 0.1, 13.2, 0, 6.4), kit.cylinder(0.9, 0.5, { segments: 10 }).rotateZ(Math.PI / 2).translate(10.3, 0, 9.5), kit.cylinder(0.9, 0.5, { segments: 10 }).rotateZ(-Math.PI / 2).translate(13.4, 0, 9.5)]);
  const armGeo = kit.mergeParts([rb(1.0, 7.5, 9.5, 0.2, 0.5, 0, -4.9), rb(10.5, 3, 0.35, 0.1, 6.0, 0, -0.4), kit.cylinder(0.8, 0.5, { segments: 10 }).rotateZ(-Math.PI / 2).translate(11.0, 0, -2.6)]);
  const armSpring = kit.spring(2.4, 0.3, 4, 5, { radial: 5, segmentsPerTurn: 12 }).rotateZ(Math.PI / 2).translate(-3.6, 0, 13.2);
  for (const r of RELAYS) {
    const g = registry.group(asm, { name: `Relais ${r.ref}`, parent: ctrlG, pos: [r.u, -8, T] });
    P({ number: '704', name: 'Relais 24 V / 16 A', material: 'PBT-GF30', spec: `${r.ref} (${r.fn}), Spule 24 V DC 400 mW, 1 Schließer 16 A / 250 V AC, 29 × 12 × 15, RM 5`, mesh: [{ geo: relayCover, mat: coverMat }, { geo: bobbin, mat: 'plasticBlack' }, { geo: coil, mat: 'copper' }, { geo: yoke, mat: 'steelZinc' }, { geo: contacts, mat: 'brass' }, { geo: armSpring, mat: 'springSteel' }], parent: g, explode: [0, 0, 34], step: 725, meta: { ref: r.ref } });
    const pivot = registry.group(asm, { name: `Anker ${r.ref}`, parent: g, pos: [1.4, 0, 12.0] });
    P({ number: '704', name: 'Relais-Anker mit Kontaktfeder', material: 'Weicheisen / CuBe2', spec: `${r.ref}: Klappanker 9,5 × 7,5 × 1, Kontaktniet AgSnO2`, mesh: armGeo, mat: 'steelZinc', parent: pivot, explode: [0, 0, 34], step: 725 });
    anim.relays.push({ ref: r.ref, pivot });
    P({ number: '736', name: 'Status-LED 0805 grün', material: 'PC', spec: `Relais ${r.ref} angezogen`, mesh: rb(2, 1.25, 0.7, 0.15, 0, 0, 0.35), mat: ledMat(r.ref, 0x30ff50), parent: ctrlG, pos: [r.u + 8, 7.2, T], explode: [0, 0, 22], step: 724 });
  }

  // --- TRIACs auf gemeinsamem Kühlkörper
  const hsU0 = -14, hsU1 = 46, hsBase = -30; // Basisfläche bei v = −30 (TRIAC-Seite), Rippen nach −v
  const fins = [];
  for (let i = 0; i < 9; i++) fins.push(rb(1.5, 15, 30, 0.35, hsU0 + 0.75 + (i * (hsU1 - hsU0 - 1.5)) / 8, hsBase - 3 - 7.5, 1.0 + 15.0));
  const hsGeo = kit.mergeParts([rb(hsU1 - hsU0, 3, 32, 0.5, (hsU0 + hsU1) / 2, hsBase - 1.5, 16), ...fins]);
  const hsPins = kit.mergeParts([kit.cylinder(0.9, 4, { segments: 10 }).rotateX(Math.PI / 2).translate(hsU0 + 4, hsBase - 1.5, 0.1), kit.cylinder(0.9, 4, { segments: 10 }).rotateX(Math.PI / 2).translate(hsU1 - 4, hsBase - 1.5, 0.1)]);
  P({ number: '706', name: 'Kühlkörper TRIAC (gemeinsam)', material: 'EN AW-6063', spec: '60 × 18 × 32, Basis 3, 9 Rippen 1,5 × 15, schwarz eloxiert, 2 Lötstifte, Rth 3,2 K/W', mesh: [{ geo: hsGeo, mat: 'aluAnodizedBlack' }, { geo: hsPins, mat: 'tin' }], parent: ctrlG, pos: [0, 0, T], explode: [0, 0, 55], step: 726 });
  const tg = to220Geo();
  const micaGeo = rb(13, 0.15, 19, 0.5, 0, 0.075, 9.6);
  for (const t of TRIACS) {
    P({ number: '705', name: 'TRIAC 16 A / 600 V (TO-220)', material: 'Epoxid', spec: `${t.ref} ${t.fn}, BTA16-Typ isoliert, IGT 35 mA`, mesh: [{ geo: tg.body, mat: 'icBlack' }, { geo: tg.tab, mat: 'tin' }, { geo: tg.legs, mat: 'tin' }], parent: ctrlG, pos: [t.u, hsBase + 0.15, T + 3], explode: [0, 18, 36], step: 727, meta: { ref: t.ref } });
    P({ number: '748', name: 'Glimmerscheibe TO-220', material: 'Glimmer', spec: '13 × 19 × 0,1 mit Wärmeleitpaste', mesh: micaGeo, mat: mat.custom('plasticGrey', { transparent: true, opacity: 0.6, color: 0xb9b0a0 }, 'Glimmer'), parent: ctrlG, pos: [t.u, hsBase, T + 3], explode: [0, 10, 36], step: 727 });
    norm.screwSet(asm, { size: 'M3x10', at: [t.u, hsBase + 1.42, T + 3 + 9.2 + 2.8], dir: [0, -1, 0], washer: true, grip: 4.45, parent: ctrlG, step: 728 });
  }
  // Snubber (X2 10 nF + 39 Ω/1 W) je TRIAC, Optotriac-Treiber über dem Schlitz
  const x2Mat = mat.color(0xd8b23a, { rough: 0.45, label: 'X2-Kondensator gelb' });
  const resGeo = kit.mergeParts([kit.lathe([[0, 0], [1.25, 0, 0.4], [1.0, 2.2], [1.0, 5.8], [1.25, 8.0, 0.4], [0, 8.0]], { segments: 14 }).rotateZ(-Math.PI / 2).translate(-4, 0, 3.2)]);
  const resLegs = kit.mergeParts([rb(2.5, 0.6, 0.6, 0.1, -5.2, 0, 3.2), rb(2.5, 0.6, 0.6, 0.1, 5.2, 0, 3.2), rb(0.6, 0.6, 3.4, 0.1, -6.2, 0, 1.6), rb(0.6, 0.6, 3.4, 0.1, 6.2, 0, 1.6)]);
  const dip6 = dipGeo(6, 8.8);
  for (const [i, t] of TRIACS.entries()) {
    P({ number: '733', name: 'Snubber-Kondensator X2 10 nF', material: 'PP-Folie', spec: `${t.ref}: MKP X2 275 V AC, 13 × 6 × 12, RM 10`, mesh: rb(13, 6, 12, 0.9, 0, 0, 6), mat: x2Mat, parent: ctrlG, pos: [t.u, -20.5, T], explode: [0, 0, 30], step: 727 });
    P({ number: '733', name: 'Snubber-Widerstand 39 Ω / 1 W', material: 'Metalloxid', spec: `${t.ref}: axial Ø 2,5 × 8, RM 12,5`, mesh: [{ geo: resGeo, mat: mat.color(0x7a9fbf, { label: 'Widerstand lackiert' }) }, { geo: resLegs, mat: 'tin' }], parent: ctrlG, pos: [t.u, -15.6, T], explode: [0, 0, 26], step: 727 });
    P({ number: '726', name: 'Optotriac-Treiber DIP-6', material: 'Epoxid', spec: `${t.ref}: Nullspannungsschalter, 5 kV Isolation, überbrückt den Kriechstreckenschlitz`, mesh: [{ geo: dip6.body, mat: 'plasticWhite' }, { geo: dip6.notch, mat: 'plasticGrey' }, { geo: dip6.legs, mat: 'tin' }], parent: ctrlG, pos: [41 + i * 9, 2, T], rot: [0, 0, 90], explode: [0, 0, 26], step: 722 });
  }
  // Sicherung im Halter + Varistor
  const clip = kit.bentSheet([[-2.6, 0], [-2.6, 6, 1.6], [0, 8.4, 0], [2.6, 6, 1.6], [2.6, 0]], 0.35, 4);
  const clipsGeo = kit.mergeParts([{ geo: clip, pos: [0, 0, -2 - 8.4], rot: [0, 0, 0] }, { geo: clip, pos: [0, 0, 6.4], rot: [0, 0, 0] }]).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2);
  P({ number: '734', name: 'Sicherungshalter 5 × 20', material: 'CuSn6 verzinnt', spec: 'Printclips RM 22,6, 10 A, Isolierkappe', mesh: [{ geo: clipsGeo, mat: 'tin', pos: [0, 0, 0] }, { geo: rb(6, 22.6, 1.2, 0.3, 0, 0, 0.6), mat: 'plasticBlack' }], parent: ctrlG, pos: [58, -35, T], explode: [0, 0, 22], step: 723 });
  const fuseGeo = kit.mergeParts([kit.cylinder(2.5, 4.9, { segments: 16, fillet: 0.3 }), kit.cylinder(2.5, 4.9, { segments: 16, fillet: 0.3 }).translate(0, 15.1, 0)]);
  P({ number: '752', name: 'G-Sicherung 5 × 20 T 6,3 A', material: 'Glas', spec: 'träge, 250 V, Schaltvermögen 35 A', mesh: [{ geo: kit.cylinder(2.3, 20, { segments: 16 }).rotateX(-Math.PI / 2).translate(0, 10, 0).rotateX(Math.PI), mat: 'glass' }, { geo: fuseGeo.clone().rotateX(Math.PI / 2).translate(0, -10, 0).rotateX(0), mat: 'steelPolished' }, { geo: rb(0.25, 18, 0.25, 0.05, 0, 0, 0), mat: 'tin' }], parent: ctrlG, pos: [58, -35, T + 6.8], explode: [0, 0, 40], step: 729 });
  P({ number: '729', name: 'Varistor 275 V (Netz)', material: 'ZnO', spec: 'Scheibe Ø 10, 275 V AC, 4,5 kA', mesh: [{ geo: kit.cylinder(5, 4, { segments: 20, fillet: 1.2 }).rotateZ(Math.PI / 2).translate(2, 0, 7.5), mat: mat.color(0x2c4f9e, { label: 'Varistor blau' }) }, { geo: kit.mergeParts([rb(0.6, 0.6, 3, 0.1, 0, -2.5, 1.5), rb(0.6, 0.6, 3, 0.1, 0, 2.5, 1.5)]), mat: 'tin' }], parent: ctrlG, pos: [67, -10, T], explode: [0, 0, 30], step: 723 });

  // --- Steckverbinder J1–J10 (Stiftwanne + kodierter Stecker)
  const J = {};
  for (const j of JDEF) {
    const st = JSTYLE[j.kind], L = j.n * j.pitch + 2.4, W = st.W, H = st.H;
    const shroud = zUp(kit.rectLathe(L, W, 1.2, [[0, 0], [1.2, 0, 0.15], [1.2, H, 0.2], [0.35, H, 0.1], [0.35, 2.2, 0.1], [0, 2.2]], { cornerSegments: 2 }));
    const key = rb(2.4, 0.9, H - 1.5, 0.2, -L / 2 + 3, -W / 2 - 0.4, (H - 1.5) / 2);
    const plug = kit.mergeParts([rb(L - 1.0, W - 1.0, st.plugH + H - 2.4, 0.5, 0, 0, 2.4 + (st.plugH + H - 2.4) / 2), rb(L * 0.3, 1.4, st.plugH * 0.9, 0.3, 0, W / 2 - 0.3, H + st.plugH * 0.45), rb(2.0, 1.0, H - 3, 0.2, -L / 2 + 3, -W / 2 + 0.2, 2.4 + (H - 3) / 2)]);
    const rot = j.axis === 'v' ? [0, 0, 90] : [0, 0, 0];
    P({ number: '709', name: `Stiftwanne ${j.ref} (${j.n}-pol., RM ${fmt(j.pitch)})`, material: 'PA66', spec: `${j.label}; Verriegelung, Kodierrippe, Kontakte CuSn verzinnt`, mesh: [{ geo: shroud, mat: st.hdr }, { geo: key, mat: st.hdr }], parent: ctrlG, pos: [j.u, j.v, T], rot, explode: [0, 0, 24], step: 724, meta: { ref: j.ref } });
    P({ number: '747', name: `Buchsengehäuse ${j.ref} (${j.n}-pol.)`, material: 'PA66', spec: `${j.label}; Rastnase, Kodiernut, Crimpkontakte`, mesh: plug, mat: st.plug, parent: ctrlG, pos: [j.u, j.v, T], rot, explode: [0, 0, 60], step: 780, meta: { ref: j.ref } });
    const top = T + H + st.plugH;
    const pins = [];
    for (let i = 0; i < j.n; i++) {
      const o = (i - (j.n - 1) / 2) * j.pitch;
      const lp = j.axis === 'v' ? [j.u, j.v + o, top] : [j.u + o, j.v, top];
      pins.push(toW(ctrlG, lp));
    }
    J[j.ref] = { ...j, pins, next: 0, top: toW(ctrlG, [j.u, j.v, top]) };
  }
  // J10: Wannenstecker 2 × 5 für Flachbandkabel zum Bedienfeld
  const j10 = { u: -47, v: 44 };
  const boxHdr = zUp(kit.rectLathe(20.3, 8.9, 1.0, [[0, 0], [1.0, 0, 0.15], [1.0, 9, 0.2], [0.2, 9, 0.1], [0.2, 2.5, 0.1], [0, 2.5]], { cornerSegments: 2 }));
  P({ number: '709', name: 'Wannenstecker J10 (2 × 5, RM 2,54)', material: 'PBT-GF30', spec: 'Bedienfeld, Kodiernut mittig, 10 Stifte 0,64 vergoldet', mesh: [{ geo: boxHdr, mat: 'plasticBlack' }, { geo: kit.mergeParts([pinRow(5, 2.54).translate(0, -1.27, 0), pinRow(5, 2.54).translate(0, 1.27, 0)]), mat: 'gold' }], parent: ctrlG, pos: [j10.u, j10.v, T], explode: [0, 0, 24], step: 724 });
  const idcGeo = kit.mergeParts([rb(18.6, 7.2, 8.5, 0.4, 0, 0, 2.5 + 4.25), rb(20.6, 9.6, 3.2, 0.4, 0, 0, 11.3 + 1.6), rb(4, 1.0, 6, 0.2, 0, -3.9, 5.5)]);
  P({ number: '745', name: 'IDC-Pfostenbuchse 2 × 5', material: 'PBT-GF30', spec: 'Schneidklemm-Anschluss für Flachband 1,27, Zugentlastungsbügel, Kodiernase', mesh: idcGeo, mat: 'plasticGrey', parent: ctrlG, pos: [j10.u, j10.v, T], explode: [0, 0, 60], step: 781 });
  const j10Top = toW(ctrlG, [j10.u, j10.v, T + 14.5]);

  // ================================================================ 701 Netzteilplatine (Schaltnetzteil 24 V / 5 V)
  const psuTex = pcbTexture(PSU.w, PSU.h, 6, (d) => {
    d.rect(-29, 14, 29, 54, PCB_C.cu); // Sekundär-Massefläche
    d.trace([[-2.54, -50], [-2.54, -43], [-17, -43], [-17, -32]], 2.5); d.trace([[2.54, -50], [2.54, -44], [14, -44]], 2.5);
    d.trace([[-10, -32], [4, -31]], 2); d.trace([[23, -31], [23, -12], [-6, -12]], 2.2); d.trace([[-14, -4], [-8, 2.5]], 1.6);
    d.trace([[12, -16], [12, 2.5]], 1.6); d.trace([[14, -3], [20, 9]], 0.4);
    d.trace([[-8, 22], [-20, 26], [-20, 30]], 2); d.trace([[8, 22], [20, 40]], 2); d.trace([[-14, 42], [-5, 50]], 2.2); d.trace([[6, 44], [5.94, 50]], 0.5);
    for (const [u, v] of [[-2.54, -50], [2.54, -50], [-10, 2.5], [-5, 2.5], [0, 2.5], [5, 2.5], [10, 2.5], [-10, 22], [-5, 22], [0, 22], [5, 22], [10, 22]]) d.disc(u, v, 1.1, PCB_C.tin);
    d.frame(-13.5, 1, 13.5, 23.5); d.frame(-28, -22, -4, -2); d.frame(-3.5, -24, 27.5, -8); d.frame(-24.5, -41.5, -5.5, -22.5);
    d.rect(-28, 10.6, 28, 10.9, PCB_C.silk); d.rect(-28, 13.1, 28, 13.4, PCB_C.silk);
    for (const [u, v] of [[-25, -50], [-25, 50], [25, -50], [25, 50]]) d.disc(u, v, 3.0, PCB_C.tin);
  });
  const psuShape = kit.roundedRectShape(PSU.w, PSU.h, 2.5);
  kit.perforate(psuShape, [[-25, -50], [-25, 50], [25, -50], [25, 50]].map(([u, v]) => ({ at: [u, v], d: 3.2 })));
  kit.perforate(psuShape, [kit.slot(54, 1.5, 0, 12), kit.slot(10, 1.5, 21, 7, 90)]);
  P({ number: '701', name: 'Netzteilplatine (Schaltnetzteil 24 V / 5 V)', material: 'FR-4', spec: '60 × 110 × 1,6, Cu 35 µm, Sperrwandler 120 W, Schlitze 54 × 1,5 / 10 × 1,5 für Kriechstrecken', mesh: new THREE.Mesh(kit.extrude(psuShape, T, { bevel: 0.12, curveSegments: 8 }), [pcbMaterial(psuTex), mat.fr4]), parent: psuG, explode: [0, 0, 40], step: 705 });
  const psuHoles = [[-25, -50], [-25, 50], [25, -50], [25, 50]];
  P({ number: '739', name: 'Abstandsbolzen M3 × 8 (Netzteil)', material: 'CuZn39Pb3', spec: 'Sechskant SW 5,5, Innengewinde M3, vernickelt', mesh: kit.instance(standoff(PSU.x - PF), psuHoles.map(([u, v]) => ({ pos: [u, v, -(PSU.x - PF)] })), mat.chrome), parent: psuG, explode: [0, 0, 18], step: 703 });
  for (const [u, v] of psuHoles) {
    norm.screw(asm, { iso: 'ISO 14583', size: 'M3x6', at: [u, v, T], dir: [0, 0, -1], parent: psuG, step: 706, explode: [0, 0, 60] });
    norm.screw(asm, { iso: 'ISO 14580', size: 'M3x6', at: [PLATE_X - 0.5, PSU.y + v, PSU.z - u], dir: [1, 0, 0], step: 702, explode: [-20, 0, 0] });
  }
  const PP = (o) => P({ parent: psuG, step: 707, explode: [0, 0, 30], ...o });
  // Eingangsklemme
  const termScrew = kit.mergeParts([kit.cylinder(1.6, 0.8, { segments: 14 }).rotateX(Math.PI / 2).translate(-2.54, 0, 10), kit.cylinder(1.6, 0.8, { segments: 14 }).rotateX(Math.PI / 2).translate(2.54, 0, 10)]);
  PP({ number: '723', name: 'Schraubklemme 2-pol. RM 5,08 (Netz ein)', material: 'PA66', spec: '10,2 × 7,6 × 10, Klemmbereich 0,2–2,5 mm², Käfigzugbügel', mesh: [{ geo: kit.mergeParts([rb(10.2, 7.6, 9.2, 0.6, 0, 0, 4.6), rb(9.6, 3, 2, 0.4, 0, 2.4, 9.8)]), mat: mat.color(0x2d8a4a, { label: 'Klemme grün' }) }, { geo: termScrew, mat: 'steelZinc' }, { geo: kit.mergeParts([rb(3.4, 0.4, 3.4, 0.2, -2.54, -3.82, 4.5), rb(3.4, 0.4, 3.4, 0.2, 2.54, -3.82, 4.5)]), mat: 'plasticBlack' }], pos: [0, -49, T], rot: [0, 0, 0] });
  // NTC-Einschaltstrombegrenzer, X2-Kondensator, Gleichtaktdrossel (Ringkern mit Wicklungen)
  PP({ number: '728', name: 'NTC-Einschaltstrombegrenzer 5 Ω', material: 'Keramik', spec: 'Scheibe Ø 9, 5 Ω / 3 A', mesh: kit.cylinder(4.5, 4, { segments: 20, fillet: 1.2 }).rotateZ(Math.PI / 2).translate(2, 0, 6.5), mat: mat.color(0x2a3a2c, { label: 'NTC lackiert' }), pos: [-17, -46, T] });
  PP({ number: '728', name: 'X2-Kondensator 100 nF (Netzfilter)', material: 'PP-Folie', spec: 'MKP X2 275 V AC, 18 × 8 × 14, RM 15', mesh: rb(18, 8, 14, 1, 0, 0, 7), mat: x2Mat, pos: [14, -43, T] });
  const R0 = 6.2, rc = 2.6;
  const torGeo = kit.torus(R0, rc, { radial: 12, tubular: 32 }).rotateX(Math.PI / 2);
  const winding = (a0, a1) => {
    const pts = [], N = 180, turns = 14;
    for (let i = 0; i <= N; i++) { const t = a0 + ((a1 - a0) * i) / N, ph = t * turns * (2 * Math.PI) / (a1 - a0) * ((a1 - a0) / (2 * Math.PI)) * 2.2; const rr = R0 + (rc + 0.35) * Math.cos(ph); pts.push([rr * Math.cos(t), rr * Math.sin(t), (rc + 0.35) * Math.sin(ph)]); }
    return kit.tube(pts, 0.35, { radial: 5, segments: N });
  };
  PP({ number: '728', name: 'Stromkompensierte Drossel 2 × 10 mH', material: 'Ferrit / Cu-Lack', spec: 'Ringkern R 12,4 × 5,2, 2 × 14 Wdg. Ø 0,7, Trennsteg', mesh: [{ geo: torGeo, mat: 'ferrite' }, { geo: kit.mergeParts([winding(0.25, Math.PI - 0.25), winding(Math.PI + 0.25, 2 * Math.PI - 0.25)]), mat: 'copper' }, { geo: rb(1.2, 14, 6, 0.3, 0, 0, 0), mat: 'plasticBlack' }], pos: [-15, -32, T + 3.2], rot: [90, 0, 0] });
  // Brückengleichrichter GBU, Zwischenkreis-Elko 400 V
  PP({ number: '724', name: 'Brückengleichrichter 4 A / 800 V (GBU)', material: 'Epoxid', spec: '22 × 3,6 × 18, 4 Anschlüsse RM 5,08, Fase an Pin +', mesh: [{ geo: kit.extrude(kit.polyShape([[-11, 0], [11, 0], [11, 17], [9.5, 18.5], [-11, 18.5]]), 3.6, { bevel: 0.3 }).rotateX(Math.PI / 2).translate(0, 1.8, 2.5), mat: 'icBlack' }, { geo: kit.mergeParts([-7.62, -2.54, 2.54, 7.62].map((u) => rb(0.8, 0.5, 3, 0.1, u, 0, 1.4))), mat: 'tin' }], pos: [12, -31, T] });
  PP({ number: '725', name: 'Elko 47 µF / 400 V (Zwischenkreis)', material: 'Al-Elektrolyt', spec: 'Ø 16 × 25, 105 °C, Snap-in-Kreuzkerbe', mesh: elkoMesh(16, 25, mat.color(0x1a2c55, { rough: 0.4, label: 'Elko-Hülse dunkelblau' })), pos: [-16, -12, T], explode: [0, 0, 50] });
  // Primär-MOSFET auf Kühlkörper 30 × 20 × 15
  const hs2 = kit.mergeParts([rb(30, 2.5, 20, 0.4, 0, 0, 10), ...[-13, -6.5, 0, 6.5, 13].map((u) => rb(1.4, 12.5, 20, 0.3, u, -7.5, 10))]);
  PP({ number: '727', name: 'Kühlkörper Netzteil 30 × 20 × 15', material: 'EN AW-6063', spec: 'Strangpressprofil, 5 Rippen, natur eloxiert, 2 Lötstifte', mesh: hs2, mat: 'aluAnodized', pos: [12, -10, T] });
  PP({ number: '727', name: 'Schalt-MOSFET 800 V (TO-220)', material: 'Epoxid', spec: 'N-Kanal 800 V / 6 A, isoliert montiert', mesh: [{ geo: tg.body, mat: 'icBlack' }, { geo: tg.tab, mat: 'tin' }, { geo: tg.legs, mat: 'tin' }], pos: [12, -8.6, T + 2.5] });
  norm.screwSet(asm, { size: 'M3x8', at: [12, -7.15, T + 2.5 + 12], dir: [0, -1, 0], washer: true, grip: 3.8, parent: psuG, step: 708 });
  const dip8 = dipGeo(8, 9.5);
  PP({ number: '727', name: 'PWM-Controller DIP-8', material: 'Epoxid', spec: 'Sperrwandler-Regler 65 kHz, Stromregelung, Burst-Mode', mesh: [{ geo: dip8.body, mat: 'icBlack' }, { geo: dip8.notch, mat: 'plasticGrey' }, { geo: dip8.legs, mat: 'tin' }], pos: [14, 1, T], rot: [0, 0, 0] });
  // Übertrager EE25 (Spulenkörper, Wicklungspaket, Ferrit-E-Kerne mit Luftspalt-Fuge)
  const eHalf = kit.mergeParts([rb(25.4, 6.4, 3.0, 0.3, 0, 0, 1.5), rb(3.2, 6.4, 6.5, 0.2, -11.1, 0, 3 + 3.25), rb(3.2, 6.4, 6.5, 0.2, 11.1, 0, 3 + 3.25), rb(6.3, 6.4, 6.5, 0.2, 0, 0, 3 + 3.25)]);
  const core = kit.mergeParts([{ geo: eHalf, pos: [0, 0, 4.0] }, { geo: eHalf, pos: [0, 0, 4.0 + 19.1], rot: [180, 0, 0] }]);
  const bob = kit.mergeParts([rb(22, 25, 4, 0.6, 0, 0, 2), rb(17.8, 15.4, 12.4, 1.6, 0, 0, 4 + 6.6)]);
  const bobPins = kit.mergeParts([-10, -5, 0, 5, 10].flatMap((u) => [rb(0.7, 0.7, 3.5, 0.1, u, -10.5, -0.5), rb(0.7, 0.7, 3.5, 0.1, u, 10.5, -0.5)]));
  PP({ number: '723', name: 'Übertrager EE25 (Sperrwandler)', material: 'Ferrit N87 / Cu', spec: 'Kern EE25/13/7 mit Luftspalt 0,3, Spulenkörper PBT 10-pol., Prim. 62 Wdg., Sek. 14 + 4 Wdg., Isolierband 3 Lagen, 4 kV', mesh: [{ geo: core, mat: 'ferrite' }, { geo: bob, mat: 'plasticBlack' }, { geo: rb(18.2, 15.8, 9, 1.6, 0, 0, 4 + 6.6), mat: mat.color(0xd9b84a, { rough: 0.35, label: 'Isolierband gelb' }) }, { geo: bobPins, mat: 'tin' }], pos: [0, 12, T], explode: [0, 0, 55] });
  PP({ number: '726', name: 'Optokoppler DIP-4', material: 'Epoxid', spec: 'CTR 100 %, 5 kV, Rückkopplung Sekundär → Primär über Schlitz', mesh: (() => { const g = dipGeo(4, 4.6, 6.5, 3.5); return [{ geo: g.body, mat: 'plasticWhite' }, { geo: g.notch, mat: 'plasticGrey' }, { geo: g.legs, mat: 'tin' }]; })(), pos: [21, 12, T], rot: [0, 0, 90] });
  PP({ number: '728', name: 'Y1-Kondensator 2,2 nF', material: 'Keramik', spec: 'Scheibe Ø 8, Y1 400 V AC, Abstand Anschlüsse 10', mesh: [{ geo: kit.cylinder(4, 4, { segments: 18, fillet: 1.2 }).rotateZ(Math.PI / 2).translate(2, 0, 8.5), mat: mat.color(0x2f62b0, { label: 'Y-Kondensator blau' }) }, { geo: kit.mergeParts([rb(0.6, 0.6, 5, 0.1, 0, -2.5, 2.5), rb(0.6, 0.6, 5, 0.1, 0, 2.5, 2.5)]), mat: 'tin' }], pos: [-22, 12, T], rot: [0, 0, 90] });
  // Sekundärseite
  PP({ number: '724', name: 'Schottky-Gleichrichter 100 V / 10 A (TO-220)', material: 'Epoxid', spec: 'Doppeldiode, freistehend', mesh: [{ geo: tg.body, mat: 'icBlack' }, { geo: tg.tab, mat: 'tin' }, { geo: tg.legs, mat: 'tin' }], pos: [20, 41, T + 3], rot: [0, 0, 180] });
  for (const u of [-20, -9]) PP({ number: '708', name: 'Elko 1000 µF / 10 V', material: 'Al-Elektrolyt', spec: 'Ø 8 × 15, Low-ESR, 5-V-Glättung', mesh: elkoMesh(8, 15, mat.color(0x2a2a2e, { rough: 0.45, label: 'Elko-Hülse schwarz' })), pos: [u, 31, T], explode: [0, 0, 45] });
  for (const u of [5, 17]) PP({ number: '707', name: 'Elko 470 µF / 35 V', material: 'Al-Elektrolyt', spec: 'Ø 10 × 20, Low-ESR, 24-V-Glättung', mesh: elkoMesh(10, 20, mat.color(0x1d2a3c, { rough: 0.45, label: 'Elko-Hülse blau' })), pos: [u, 31.5, T], explode: [0, 0, 45] });
  PP({ number: '729', name: 'Ausgangsdrossel 22 µH', material: 'Ferrit / Cu-Lack', spec: 'Trommelkern Ø 8 × 10, 3 A', mesh: [{ geo: zUp(kit.lathe([[0, 0], [4, 0, 0.3], [4, 1.2, 0.2], [2.4, 1.4], [2.4, 8.6], [4, 8.8, 0.2], [4, 10, 0.3], [0, 10]], { segments: 20 })), mat: 'ferrite' }, { geo: zUp(kit.cylinder(3.5, 6.8, { segments: 20 }).translate(0, 1.6, 0)), mat: 'copper' }], pos: [-14, 43, T] });
  PP({ number: '731', name: 'Abwärtsregler 5 V / 2 A (SO-8)', material: 'Epoxid', spec: 'Synchron-Buck 500 kHz', mesh: (() => { const l = gullLead(1.0, 0.4, 0.8); const ls = []; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) ls.push({ geo: l, pos: [(i - 1.5) * 1.27, s * 1.95, 0], rot: [0, 0, s * 90] }); return [{ geo: rb(4.9, 3.9, 1.5, 0.15, 0, 0, 0.95), mat: 'icBlack' }, { geo: kit.mergeParts(ls), mat: 'tin' }]; })(), pos: [5, 45, T] });
  P({ number: '736', name: 'Status-LED 0805 grün', material: 'PC', spec: 'Netzteil: 24 V vorhanden', mesh: rb(2, 1.25, 0.7, 0.15, 0, 0, 0.35), mat: ledMat('PSU', 0x30ff50), parent: psuG, pos: [-24, 45, T], explode: [0, 0, 22], step: 707 });
  // Ausgangsstecker J102 (4-pol. 3,96)
  const j102 = { n: 4, pitch: 3.96, u: 0, v: 50 };
  { const st = JSTYLE.mid, L = j102.n * j102.pitch + 2.4;
    PP({ number: '709', name: 'Stiftwanne J102 (4-pol., RM 3,96)', material: 'PA66', spec: 'Ausgang 24 V / 0 V / 5 V / 0 V', mesh: zUp(kit.rectLathe(L, st.W, 1.2, [[0, 0], [1.2, 0, 0.15], [1.2, st.H, 0.2], [0.35, st.H, 0.1], [0.35, 2.2, 0.1], [0, 2.2]], { cornerSegments: 2 })), mat: st.hdr, pos: [j102.u, j102.v, T] });
    PP({ number: '747', name: 'Buchsengehäuse J102 (4-pol.)', material: 'PA66', spec: 'Rastnase, Crimpkontakte 0,75 mm²', mesh: rb(L - 1, st.W - 1, st.plugH + st.H - 2.4, 0.5, 0, 0, 2.4 + (st.plugH + st.H - 2.4) / 2), mat: st.plug, pos: [j102.u, j102.v, T], explode: [0, 0, 60], step: 780 }); }
  const j102Pins = Array.from({ length: 4 }, (_, i) => toW(psuG, [j102.u + (i - 1.5) * j102.pitch, j102.v, T + JSTYLE.mid.H + JSTYLE.mid.plugH]));
  const psuTermIn = [-2.54, 2.54].map((u) => toW(psuG, [u, -49 - 3.8, T + 4.5]));

  // ================================================================ 740 Abschirmblech (über dem Netzteil)
  const shield = kit.bentSheet([[PF + 1, 156], [PF + 1, 146, 1.2], [102, 146, 1.2], [102, 142]], 1.0, 62).translate(0, 0, -150);
  P({ number: '740', name: 'Abschirmblech Netzteil', material: 'DC01 verzinkt', spec: 't = 1,0, 62 × 37 mit Lasche 10 und Abkantung 4, Berührschutz Primärseite, an Platinenträger geschraubt', mesh: shield, mat: 'steelZinc', explode: [30, 20, 0], step: 732 });
  for (const z of [-140, -98]) norm.tappingScrew(asm, { size: 'ST2.9x6.5', at: [PF + 1.5, 152, z], dir: [-1, 0, 0], step: 733 });

  // ================================================================ 710 Lüfter 60 × 60 × 25 (Achse +x)
  const fanG = registry.group(asm, { name: 'Lüfter', pos: [PF, FAN.y, FAN.z], rot: [0, 0, -90] }); // lokal +Y → Welt +x
  const flangeShape = kit.roundedRectShape(60, 60, 4);
  kit.perforate(flangeShape, [{ at: [0, 0], d: 57.2 }, ...[[-25, -25], [-25, 25], [25, -25], [25, 25]].map((p) => ({ at: p, d: 4.3 }))]);
  const flange = kit.extrude(flangeShape, 3.5, { bevel: 0.3, axis: 'y', curveSegments: 10 });
  const struts = [45, 135, 225, 315].map((a) => ({ geo: rb(14.6, 3.5, a === 45 ? 3.4 : 2.4, 0.3, 21.6, 23.25, 0, 1), rot: [0, a, 0] }));
  const frameGeo = kit.mergeParts([flange, { geo: flange, pos: [0, 21.5, 0] }, kit.ring(30, 28.6, 25, { segments: 36 }), ...[[-25, -25], [-25, 25], [25, -25], [25, 25]].map(([x, z]) => ({ geo: kit.ring(3.6, 2.15, 18, { segments: 16 }), pos: [x, 3.5, z] })), kit.cylinder(15, 3.5, { segments: 32, fillet: 0.5 }).translate(0, 21.5, 0), ...struts]);
  P({ number: '710', name: 'Lüfter 60 × 60 × 25 – Rahmen', material: 'PBT-GF30', spec: '24 V DC, 0,1 A, 20 m³/h, Gleitlager, Befestigung 4 × Ø 4,3 im Raster 50, Motorträger mit 4 Streben', mesh: frameGeo, mat: 'plasticBlack', parent: fanG, explode: [0, 25, 0], step: 742 });
  const bladeShape = kit.polyShape([[12.2, -5.5], [19, -7.5], [27.6, -8.6, 2.5], [27.6, 7.2, 2.5], [19, 6.6], [12.2, 4.6]]);
  const blade = kit.extrude(bladeShape, 1.0, { bevel: 0.25, curveSegments: 4, center: true }).rotateX(55 * DEG).translate(0, 14, 0);
  const rotorGeo = kit.mergeParts([kit.cylinder(12.6, 13, { segments: 36, fillet: 1.2 }).translate(0, 7.5, 0), ...Array.from({ length: 7 }, (_, k) => ({ geo: blade, rot: [0, (k * 360) / 7, 0] })), kit.cylinder(2.5, 1.2, { segments: 16 }).translate(0, 6.6, 0)]);
  anim.rotor = P({ number: '741', name: 'Lüfterrad 7 Schaufeln', material: 'PBT-GF30', spec: 'Ø 55,2, Nabe Ø 25,2 mit Ringmagnet, Schaufelanstellwinkel 35°', mesh: rotorGeo, mat: 'plasticBlack', parent: fanG, explode: [0, 55, 0], step: 743 });
  const guardRings = kit.mergeParts([10, 17, 24].map((R) => kit.torus(R, 0.6, { radial: 6, tubular: 48 })).concat([0, 90, 180, 270].map((a) => ({ geo: kit.cylinder(0.6, 26, { segments: 6 }).rotateZ(-Math.PI / 2).translate(4, 0, 0), rot: [0, a + 45, 0] })), [[-25, -25], [-25, 25], [25, -25], [25, 25]].map(([x, z]) => ({ geo: kit.torus(2.6, 0.6, { radial: 6, tubular: 14 }), pos: [x, 0, z] })), [45, 135, 225, 315].map((a) => ({ geo: kit.cylinder(0.6, 11.4, { segments: 6 }).rotateZ(-Math.PI / 2).translate(24.4, 0, 0), rot: [0, a, 0] }))));
  P({ number: '742', name: 'Lüfter-Schutzgitter 60 mm', material: 'Stahldraht verzinkt', spec: 'Draht Ø 1,2, 3 Ringe, 4 Speichen, Ösen für Schrauben', mesh: guardRings, mat: 'chrome', parent: fanG, pos: [0, 25.7, 0], explode: [0, 70, 0], step: 744 });
  for (const [x, z] of [[-25, -25], [-25, 25], [25, -25], [25, 25]]) norm.tappingScrew(asm, { size: 'ST3.5x28', at: [x, 26.3, z], dir: [0, -1, 0], parent: fanG, step: 745 });
  fanG.updateMatrix();
  const fanCable = [[9.2, 22.4, 9.2], [21.0, 22.6, 21.0], [27.5, 23.5, 27.5]].map((p) => toW(fanG, p));

  // ================================================================ 711 EMV-Netzfilter
  const emvC = [(EMV.x0 + EMV.x1) / 2, (EMV.y0 + EMV.y1) / 2, (EMV.z0 + EMV.z1) / 2];
  const emvFl = kit.roundedRectShape(30, 74, 2, -emvC[2], 58);
  kit.perforate(emvFl, [kit.slot(7, 3.4, -emvC[2], 24.5), kit.slot(7, 3.4, -emvC[2], 91.5)]);
  P({ number: '711', name: 'EMV-Netzfilter 10 A', material: 'DC01 verzinkt', spec: '60 × 40 × 30, X 2 × 0,1 µF, Y 2 × 2,2 nF, stromkompensierte Drossel 2 × 1,8 mH, Ableitwiderstand 1 MΩ, Faston 6,3, Schutzleiterbolzen M4', mesh: [{ geo: rb(EMV.x1 - EMV.x0, EMV.y1 - EMV.y0, EMV.z1 - EMV.z0, 1.6, ...emvC, 3), mat: 'steelZinc' }, { geo: rb(EMV.x1 - EMV.x0 - 0.2, 4, EMV.z1 - EMV.z0 + 0.4, 0.6, emvC[0], EMV.y1 - 6, emvC[2], 2), mat: 'steelZinc' }, { geo: rb(1.0, 74, 30, 0.3, PF + 0.5, 58, emvC[2]), mat: 'steelZinc' }, { geo: rb(0.4, 30, 18, 0.3, EMV.x1 + 0.2, emvC[1], emvC[2], 1), mat: 'plasticWhite' }, { geo: kit.extrude(kit.polyShape([[0, 0], [8, 0], [8, -2], [12, 2], [8, 6], [8, 4], [0, 4]]), 0.3, { bevel: 0 }).rotateY(Math.PI / 2).translate(EMV.x1 + 0.4, emvC[1] - 2, emvC[2] + 4), mat: 'plasticGrey' }], explode: [40, 0, 0], step: 750 });
  void emvFl;
  for (const y of [24.5, 91.5]) norm.screwSet(asm, { size: 'M3x6', at: [PF + 1, y, emvC[2]], dir: [-1, 0, 0], washer: true, step: 751 });
  const emvTab = { inL: [76, EMV.y1, -83], inN: [96, EMV.y1, -83], outL: [76, EMV.y1, -63], outN: [96, EMV.y1, -63] };
  for (const p of Object.values(emvTab)) norm.faston(asm, { type: 'male', at: p, dir: [0, 1, 0], step: 751 });
  P({ number: '711', name: 'Schutzleiterbolzen M4 (EMV-Filter)', material: 'Stahl verzinkt', spec: 'Einpressbolzen M4 × 10', mesh: kit.thread(4, 0.7, 10, { segments: 12 }), mat: 'steelZinc', pos: [86, EMV.y1, -73], explode: [40, 10, 0], step: 751 });

  // ================================================================ 712 Kaltgerätebuchse C14 + 713 Netzschalter (in der Rückwand)
  const inletPort = registry.getPort('housing.inlet');
  const IN = inletPort ? [clamp(inletPort[0], 78, 92), clamp(inletPort[1], 38, 50), -215] : [85, 42, -215];
  const swPort = registry.getPort('housing.switch');
  const SW = swPort ? [clamp(swPort[0], 78, 92), clamp(swPort[1], IN[1] + 26, 72), -215] : [IN[0], IN[1] + 27, -215];
  const key = (dy = 0) => kit.polyShape([[-12.2, -8 + dy, 1], [12.2, -8 + dy, 1], [12.2, 4.6 + dy], [8.6, 8 + dy], [-8.6, 8 + dy], [-12.2, 4.6 + dy]]);
  const c14Fl = kit.roundedRectShape(34, 26, 2); c14Fl.holes.push(key(3));
  const c14Front = kit.roundedRectShape(29.6, 21.6, 1); c14Front.holes.push(key(3));
  const c14Geo = kit.mergeParts([kit.extrude(c14Fl, 2.5, { bevel: 0.4 }).translate(0, 0, -2.5), kit.extrude(c14Front, 10, { bevel: 0.2 }), rb(29.6, 21.6, 12, 1, 0, 0, 16), rb(10, 1.2, 3, 0.3, 0, 11.2, 4.2), rb(10, 1.2, 3, 0.3, 0, -11.2, 4.2)]);
  const c14Pins = kit.mergeParts([rb(1.8, 4.2, 9, 0.2, -7, 0.5, 5.5), rb(1.8, 4.2, 9, 0.2, 7, 0.5, 5.5), rb(1.8, 4.2, 9.8, 0.2, 0, 7.2, 5.1)]);
  P({ number: '712', name: 'Kaltgerätebuchse C14 mit Sicherungsfach', material: 'PA66', spec: 'IEC 60320 C14, 10 A / 250 V, Snap-in für Ausschnitt 30 × 22, Rastnasen für Wand 1–3 mm, Faston 6,3', mesh: [{ geo: c14Geo, mat: 'plasticBlack' }, { geo: c14Pins, mat: 'steelPolished' }], pos: IN, explode: [0, 0, -45], step: 755 });
  P({ number: '753', name: 'Sicherungsschublade C14', material: 'PA66', spec: 'für G-Sicherung 5 × 20, Griffmulde, Ersatzsicherungsfach', mesh: kit.mergeParts([rb(20, 6, 1.4, 0.5, 0, -9, -2.2), rb(18, 5, 17, 0.4, 0, -9, 6.5), rb(6, 0.8, 0.6, 0.3, 0, -10.6, -2.9)]), mat: 'plasticBlack', pos: IN, explode: [0, 0, -75], step: 756 });
  P({ number: '752', name: 'G-Sicherung 5 × 20 T 6,3 A', material: 'Glas', spec: 'Gerätesicherung in Schublade, träge, 250 V', mesh: [{ geo: kit.cylinder(2.3, 20, { segments: 16 }).rotateZ(Math.PI / 2).translate(10, -9, 7), mat: 'glass' }, { geo: kit.mergeParts([kit.cylinder(2.5, 4.9, { segments: 16, fillet: 0.3 }).rotateZ(Math.PI / 2).translate(10, -9, 7), kit.cylinder(2.5, 4.9, { segments: 16, fillet: 0.3 }).rotateZ(Math.PI / 2).translate(-5.1, -9, 7)]), mat: 'steelPolished' }], pos: IN, explode: [0, 0, -95], step: 757 });
  const c14Tab = { L: [IN[0] - 7, IN[1] - 2, IN[2] + 22], N: [IN[0] + 7, IN[1] - 2, IN[2] + 22], PE: [IN[0], IN[1] + 6, IN[2] + 22] };
  for (const p of Object.values(c14Tab)) norm.faston(asm, { type: 'male', at: p, dir: [0, 0, 1], step: 756 });
  // Netzschalter (Wippe beleuchtet, 2-polig)
  const bez = kit.roundedRectShape(32, 25, 2); bez.holes.push(kit.roundedRectShape(26, 19, 1.5));
  P({ number: '713', name: 'Netzschalter 2-polig beleuchtet', material: 'PA66', spec: 'Wippschalter 16 A / 250 V, Ausschnitt 30 × 22, Rastfedern, Glimmlampe, 4 × Faston 6,3', mesh: [{ geo: kit.mergeParts([kit.extrude(bez, 3, { bevel: 0.5 }).translate(0, 0, -3), rb(29.6, 21.6, 22, 1, 0, 0, 3 + 11 - 3), rb(12, 0.9, 4, 0.3, 0, 11.2, 4.5), rb(12, 0.9, 4, 0.3, 0, -11.2, 4.5), rb(26, 19, 1, 0.6, 0, 0, -0.5)]), mat: 'plasticBlack' }], pos: SW, explode: [0, 0, -45], step: 758 });
  const rockPivot = registry.group(asm, { name: 'Wippe', pos: [SW[0], SW[1], SW[2] - 1] });
  const rockMat = mat.custom('plasticRed', { emissive: 0xff3010, emissiveIntensity: 0, transparent: true, opacity: 0.92, roughness: 0.3 }, 'Wippe rot transluzent');
  const rockerGeo = kit.mergeParts([rb(25.2, 18.2, 3.6, 1.3, 0, 0, -1.2), rb(1.4, 5.2, 0.6, 0.25, 0, 4.4, -3.2), kit.torus(2.2, 0.45, { radial: 8, tubular: 24 }).rotateX(Math.PI / 2).translate(0, -4.4, -3.05)]);
  P({ number: '713', name: 'Schaltwippe mit Symbol I/O (Relief)', material: 'PC', spec: 'rot transluzent, Kippwinkel ±10°', mesh: rockerGeo, mat: rockMat, parent: rockPivot, explode: [0, 0, -65], step: 759 });
  anim.rocker = { pivot: rockPivot, mat: rockMat };
  const swTab = { L1: [SW[0] - 6, SW[1] + 5, SW[2] + 25], N1: [SW[0] + 6, SW[1] + 5, SW[2] + 25], L2: [SW[0] - 6, SW[1] - 5, SW[2] + 25], N2: [SW[0] + 6, SW[1] - 5, SW[2] + 25] };
  for (const p of Object.values(swTab)) norm.faston(asm, { type: 'male', at: p, dir: [0, 0, 1], step: 759 });

  // ================================================================ 721 Erdungsfahnen
  const fahne = (pos, zs, label) => {
    P({ number: '721', name: 'Erdungsfahne', material: 'Stahl verzinkt', spec: `${label}: 20 × 8 × 1, Fächerscheibe, Flachstecker 6,3`, mesh: kit.mergeParts([rb(1, 8, Math.abs(zs[zs.length - 1] - zs[0]) + 9, 0.3, 0, 0, 0)]), mat: 'steelZinc', pos: [PF + 0.5, pos[1], (zs[0] + zs[zs.length - 1]) / 2], explode: [20, 0, 0], step: 760 });
    norm.screw(asm, { iso: 'ISO 14580', size: 'M4x5', at: [PF + 1, pos[1], pos[2]], dir: [-1, 0, 0], step: 761 });
    return zs.map((z) => { const at = [PF + 1, pos[1], z]; norm.faston(asm, { type: 'male', at, dir: [1, 0, 0], step: 761 }); return at; });
  };
  const fahne1 = fahne([0, 26, -200], [-204, -197, -190], 'Schutzleiter Netz'); // Tabs: C14-PE, EMV, Verteiler
  const fahne2 = fahne([0, 124, -73], [-80, -73, -66], 'Schutzleiter-Verteiler Heizungen');

  // ================================================================ 746 Kabelkanal, 722 Kabelhalter
  const fingerT = [];
  for (let y = DUCT.y0 + 3; y < DUCT.y1 - 2; y += 9) for (const z of [DUCT.z0 + 0.6, DUCT.z1 - 0.6]) fingerT.push({ pos: [78.75, y + 3, z] });
  const ductG = new THREE.Group();
  const ductBase = kit.mergeParts([rb(1.5, DUCT.y1 - DUCT.y0, DUCT.z1 - DUCT.z0, 0.3, PF + 0.75, (DUCT.y0 + DUCT.y1) / 2, (DUCT.z0 + DUCT.z1) / 2), rb(5, DUCT.y1 - DUCT.y0, 1.2, 0.3, PF + 1.5 + 2.5, (DUCT.y0 + DUCT.y1) / 2, DUCT.z0 + 0.6), rb(5, DUCT.y1 - DUCT.y0, 1.2, 0.3, PF + 1.5 + 2.5, (DUCT.y0 + DUCT.y1) / 2, DUCT.z1 - 0.6)]);
  const fingerGeo = kit.roundedBox(14.5, 6, 1.2, 0.3, { segments: 1 });
  ductG.add(new THREE.Mesh(kit.mergeParts([ductBase, ...fingerT.map((f) => ({ geo: fingerGeo, pos: f.pos }))]), mat.plasticGrey));
  const duct = P({ number: '746', name: 'Verdrahtungskanal 21 × 11', material: 'PVC-U', spec: `Länge ${DUCT.y1 - DUCT.y0}, Schlitzwände mit ${fingerT.length} Fingern 6 / 3, ohne Deckel (Servicezugang), selbstverlöschend`, mesh: ductG, explode: [25, 0, 10], step: 765 });
  void duct;
  for (const y of [40, 135, 230]) norm.tappingScrew(asm, { size: 'ST2.9x6.5', at: [PF + 1.5, y, (DUCT.z0 + DUCT.z1) / 2], dir: [-1, 0, 0], step: 766 });
  const LOW = { x: 71, y: 27.5 }; // Netz-Strang unter dem Netzteil
  for (const z of [-135, -105]) {
    P({ number: '722', name: 'Kabelbaum-Halter', material: 'PA66', spec: 'Sattelhalter mit Rastbügel, Bündel Ø 6–9, Schraube ST 2,9', mesh: [{ geo: kit.mergeParts([rb(5, 12, 9, 1, PF + 2.5, LOW.y, z), kit.torus(4.4, 0.9, { radial: 8, tubular: 24, arc: 250 }).rotateZ(-35 * DEG).rotateX(Math.PI / 2).translate(LOW.x + 1.5, LOW.y, z)]), mat: 'plasticWhite' }], explode: [25, 0, 0], step: 767 });
    norm.tappingScrew(asm, { size: 'ST2.9x6.5', at: [PF + 5, LOW.y - 4, z], dir: [-1, 0, 0], step: 768 });
  }

  // ================================================================ Kabelbaum-Werkzeuge
  const wireGeo = (pts, d) => {
    const clean = [pts[0]];
    for (const p of pts.slice(1)) if (Math.hypot(p[0] - clean[clean.length - 1][0], p[1] - clean[clean.length - 1][1], p[2] - clean[clean.length - 1][2]) > 0.3) clean.push(p);
    if (clean.length < 2) clean.push(add(clean[0], [0, 0.5, 0]));
    const bend = Math.max(2.5, d * 2.4);
    const len = kit.route(clean, bend).getLength();
    return { geo: kit.tube(clean, d / 2, { bend, radial: d > 2.6 ? 7 : 5, segments: Math.max(4, Math.ceil(len / 6)) }), len };
  };
  const cable = (o) => {
    let len = 0;
    const mesh = o.wires.map((w) => { const g = wireGeo(w.pts, w.d); len += g.len; return { geo: g.geo, mat: w.mat }; });
    return P({ number: o.number, name: o.name, material: o.material || 'PVC', spec: `${o.spec}; Gesamtlänge Adern ${Math.round(len)} mm`, mesh, explode: [0, 0, 0], step: o.step ?? 785, castShadow: false, cap: false, meta: { cable: true, length: len } });
  };
  const fem = (at, dir, color = 'red', step = 784, meta) => norm.faston(asm, { type: 'female', at: add(at, dir, 0.6), dir, color, step, meta }).meta.wireExit;
  /** Kabelbinder; head = Wunschrichtung des Verschlusskopfes (lokal +X), wählt den passenden spin */
  const tie = (at, dir, d, width = 2.5, head = null, meta) => {
    dir = nrm(dir);
    let spin = 0;
    if (head) {
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(dir));
      let best = -2;
      for (let s = 0; s < 360; s += 15) { const x = new THREE.Vector3(Math.cos(s * DEG), 0, -Math.sin(s * DEG)).applyQuaternion(q); const k = x.dot(V(nrm(head))); if (k > best) { best = k; spin = s; } }
    }
    return norm.cableTie(asm, { d: +Math.max(3, d).toFixed(1), width, at, dir, spin, step: 786, meta });
  };
  const HM = { cable: true }; // Kabelbaum-Teile (Ausnahme vom Bauraum laut Spec)
  const W15 = 3.0, W25 = 3.6, W075 = 2.3, W025 = 1.5; // Aderdurchmesser

  // --- Interne Netzverdrahtung (C14 → Schalter → EMV → Netzteil / Steuerplatine, Schutzleiter)
  const eC14 = { L: fem(c14Tab.L, [0, 0, 1], 'blue'), N: fem(c14Tab.N, [0, 0, 1], 'blue'), PE: fem(c14Tab.PE, [0, 0, 1], 'blue') };
  const eSw = Object.fromEntries(Object.entries(swTab).map(([k, p]) => [k, fem(p, [0, 0, 1], 'blue')]));
  const eEmv = Object.fromEntries(Object.entries(emvTab).map(([k, p]) => [k, fem(p, [0, 1, 0], 'blue')]));
  const eF1 = fahne1.map((p) => fem(p, [1, 0, 0], 'yellow'));
  const eF2 = fahne2.map((p) => fem(p, [1, 0, 0], 'yellow'));
  const lowRun = (ox, oz) => [[LOW.x + ox, LOW.y + oz, -158], [LOW.x + ox, LOW.y + oz, -98], [110 + ox, LOW.y + 1 + oz, -93]];
  cable({ number: '714', name: 'Netzverdrahtung C14 → Netzschalter', material: 'PVC H07V-K', spec: '2 × 1,5 mm² (braun, blau), Flachsteckhülsen 6,3 vollisoliert', step: 770, wires: [
    { pts: [eC14.L, add(eC14.L, [0, 0, 5]), add(eSw.L1, [0, -8, 6]), add(eSw.L1, [0, 0, 3]), eSw.L1], d: W15, mat: 'wireBrown' },
    { pts: [eC14.N, add(eC14.N, [0, 0, 5]), add(eSw.N1, [0, -8, 6]), add(eSw.N1, [0, 0, 3]), eSw.N1], d: W15, mat: 'wireBlue' }] });
  cable({ number: '714', name: 'Netzverdrahtung Netzschalter → EMV-Filter / Schutzleiter', material: 'PVC H07V-K', spec: '2 × 1,5 mm² (braun, blau) + 2 × 1,5 mm² grün-gelb, Schutzleiter sternförmig an Erdungsfahne', step: 771, wires: [
    { pts: [eSw.L2, add(eSw.L2, [0, 0, 4]), [eSw.L2[0], LOW.y + 6, -160], ...lowRun(0, 0), [110, 112, -90], [eEmv.inL[0], 116, -88], add(eEmv.inL, [0, 3, 0]), eEmv.inL], d: W15, mat: 'wireBrown' },
    { pts: [eSw.N2, add(eSw.N2, [0, 0, 4]), [eSw.N2[0] - 4, LOW.y + 6, -160], ...lowRun(3.0, 0), [113, 114, -88], [eEmv.inN[0], 118, -86], add(eEmv.inN, [0, 3, 0]), eEmv.inN], d: W15, mat: 'wireBlue' },
    { pts: [eC14.PE, add(eC14.PE, [0, 0, 4]), [96, 34, -168], [97, 26, -190], [96, 26, -204], add(eF1[0], [3, 0, 0]), eF1[0]], d: W15, mat: 'wireGnYe' },
    { pts: [eF1[1], add(eF1[1], [4, 0, 0]), [93, 24, -180], [LOW.x + 1.5, LOW.y + 2.6, -160], ...lowRun(1.5, 2.6), [111, 95, -76], [100, 90.5, -73], [96, 89.6, -73]], d: W15, mat: 'wireGnYe' },
    { pts: [eF1[2], add(eF1[2], [4, 0, 0]), [92, 24, -178], [LOW.x + 1.5, LOW.y - 2.6, -158], ...lowRun(1.5, -2.6), [111.5, 120, -86], [100, 124, -80], add(eF2[0], [3, 0, 0]), eF2[0]], d: W15, mat: 'wireGnYe' }] });
  P({ number: '754', name: 'Ringkabelschuh M4 (Schutzleiter)', material: 'Cu verzinnt', spec: '1,5–2,5 mm², Ring Ø 4,3, isoliert', mesh: [{ geo: kit.mergeParts([kit.ring(3.6, 2.15, 0.8, { segments: 20 }), rb(5, 0.8, 3, 0.3, 5, 0.4, 0)]), mat: 'tin' }, { geo: kit.cylinder(1.9, 7, { segments: 14 }).rotateZ(-Math.PI / 2).translate(7.5, 1.4, 0), mat: 'wireYellow' }], pos: [86, EMV.y1 + 0.1, -73], explode: [30, 10, 0], step: 772 });
  norm.nut(asm, { size: 'M4', at: [86, EMV.y1 + 1.0, -73], dir: [0, 1, 0], step: 773 });
  const pJ1 = J.J1.pins, pJ4 = J.J4.pins;
  cable({ number: '714', name: 'Netzverdrahtung EMV-Filter → Netzteil / Steuerplatine', material: 'PVC H07V-K', spec: '4 × 1,5 mm² (braun, blau), Doppelcrimp in Flachsteckhülse', step: 774, wires: [
    { pts: [eEmv.outL, add(eEmv.outL, [0, 5, 0]), [109, 114, -70], [109, 40, -86], [82, 27, -114], [psuTermIn[0][0], psuTermIn[0][1] - 5, psuTermIn[0][2]], psuTermIn[0]], d: W15, mat: 'wireBrown' },
    { pts: [eEmv.outN, add(eEmv.outN, [0, 4, 0]), [111.5, 113, -72], [111.5, 40, -88], [84, 29, -118], [psuTermIn[1][0], psuTermIn[1][1] - 5, psuTermIn[1][2]], psuTermIn[1]], d: W15, mat: 'wireBlue' },
    { pts: [add(eEmv.outL, [1.2, 0, 0]), add(eEmv.outL, [1.2, 7, 0]), [111, 118, -76], [111, 150, -120], [111, pJ1[0][1], -190], [pJ1[0][0] + 6, pJ1[0][1], pJ1[0][2]], pJ1[0]], d: W15, mat: 'wireBrown' },
    { pts: [add(eEmv.outN, [1.2, 0, 0]), add(eEmv.outN, [1.2, 6, 0]), [112.8, 116, -78], [112.8, 150, -122], [112.8, pJ1[1][1], -192], [pJ1[1][0] + 6, pJ1[1][1], pJ1[1][2]], pJ1[1]], d: W15, mat: 'wireBlue' }] });
  tie([111.9, 140, -110], [0, 1, -1.3], 6, 2.5, [-1, 0, 0]);
  tie([110.8, 60, -84], [0, -1, -0.3], 8, 2.5, [-1, 0, 0]);
  tie([LOW.x + 1.5, LOW.y, -150], [0, 0, 1], 9.5, 3.6, [0, 1, 0]);
  // Netzteil-Ausgang → J4
  const dcCol = ['wireRed', 'wireBlack', 'wireWhite', 'wireBlack'];
  cable({ number: '716', name: 'Versorgung 24 V / 5 V Netzteil → Steuerplatine', spec: '4 × 0,75 mm² (rot 24 V, schwarz 0 V, weiß 5 V, schwarz 0 V), Crimpkontakte RM 3,96', step: 775, wires: j102Pins.map((p, i) => ({ pts: [p, add(p, [5, 0, 0]), [104 + (i % 2) * 2.4, 139 + Math.floor(i / 2) * 2.4, p[2] + 6], [107 + (i % 2) * 2.4, 170 + Math.floor(i / 2) * 2.4, -98 + i], [103, pJ4[i][1], pJ4[i][2] - 2], [pJ4[i][0] + 5, pJ4[i][1], pJ4[i][2]], pJ4[i]], d: W075, mat: dcCol[i] })) });
  tie([105.5, 152, -108], [0.1, 1, 0.4], 6, 2.5, [-1, 0, 0]);
  // Lüfter → J9 (über die Oberkante)
  const pJ9 = J.J9.pins;
  cable({ number: '716', name: 'Lüfterkabel', spec: '3 × 0,25 mm² (rot, schwarz, gelb Tacho), L 300, Buchsengehäuse 3-pol.', step: 776, wires: ['wireRed', 'wireBlack', 'wireYellow'].map((m, i) => ({ pts: [...fanCable.map((p) => add(p, [0.3, 0, (i - 1) * 1.3])), [97, 88, -152 + (i - 1) * 1.6], [111 + i * 1.6, 100, -150], [111 + i * 1.6, 236, -160], [101, 249, -186 + i * 1.6], [pJ9[i][0] + 5, pJ9[i][1] + 2, pJ9[i][2]], pJ9[i]], d: W025 + 0.2, mat: m })) });
  tie([112.6, 180, -153], [0, 1, -0.05], 5, 2.5, [-1, 0, 0]);

  // ================================================================ Leiterplatten-Durchkontakte → Port-Ausgabe
  const ports = {
    'mains.inlet': [IN[0], IN[1] + 3, IN[2] - 2.5],
    'electronics.fan': [PF + 25, FAN.y, FAN.z],
  };
  registry.port('mains.inlet', ports['mains.inlet'], { dir: [0, 0, -1], d: 20, kind: 'mains' });

  // ================================================================ connect(): Kabelbaum zu allen elec.*-Ports
  function connect() {
    const list = registry.listPorts('elec.').filter((p) => p && p.asm !== 'electronics' && Array.isArray(p.pos) && p.pos.every(Number.isFinite));
    if (!list.length) return;
    let lane = 0;
    const laneAt = () => { const i = lane++, c = i % 5, r = Math.floor(i / 5) % 3, layer = Math.floor(i / 15); return [68.2 + c * 3.4 + (layer % 3) * 1.1, -54.2 + r * 2.7 + (layer % 2) * 0.6]; };
    const topRun = { n: 0 };
    const topOff = () => { const i = topRun.n++, ring = [[0, 0], [2.4, 0], [-2.4, 0], [1.2, 2.1], [-1.2, 2.1], [1.2, -2.1], [-1.2, -2.1], [3.6, 2.1], [-3.6, 2.1], [3.6, -2.1], [-3.6, -2.1]]; const o = ring[i % ring.length]; return [97 + o[0] + Math.floor(i / ring.length) * 0.8, 249 - 2.1 + o[1]]; };
    const classify = (name) => {
      const n = name.toLowerCase().slice(5);
      if (n === 'ui' || /display|panel|bedien/.test(n)) return 'ui';
      if (/^(ground|gnd|earth|erde|pe)|ground|schutzleiter/.test(n)) return 'pe';
      if (/fuse|klixon|thermostat|sicher|cutoff/.test(n)) return 'chain';
      if (/(heater|heiz|cartridge|patrone|boiler)/.test(n) && !/cup|warm|ntc|temp/.test(n)) return 'mains';
      if (/ntc|temp|press|druck/.test(n)) return 'analog';
      if (/hall|sensor|reed|switch|schalter|level|float|flow|presence|full/.test(n)) return 'digital';
      if (/pump|valve|ventil|solenoid|coil|warmer|cup|heatpad/.test(n)) return 'power24';
      if (/motor|grind|mahl|brew|crank|doser|stell|gear/.test(n)) return 'motor';
      return 'digital';
    };
    const tieCount = { n: 0 };
    const usedTie = (at, dir, d) => { if (tieCount.n++ < 40) tie(at, dir, d, 2.5, null, HM); };
    for (const port of list) {
      const cls = classify(port.name);
      const Tp = port.pos;
      const D = port.dir ? nrm(port.dir) : nrm([CTRL.x + 20 - Tp[0], 150 - Tp[1], -50 - Tp[2]]);
      if (cls === 'ui') { ribbon(Tp, D); continue; }
      // Adern je Funktion
      const ad = {
        mains: { J: 'J2', d: W25, cols: ['wireBrown', 'wireBlue', 'wireGnYe'], cross: '3 × 2,5 mm² Silikon (braun, blau, grün-gelb)', number: '715', mat: 'VMQ' },
        pe: { J: 'J2', d: W15, cols: ['wireGnYe'], cross: '1 × 1,5 mm² grün-gelb (Schutzleiter vom Verteiler)', number: '714', mat: 'PVC H07V-K' },
        chain: { J: 'J3', d: W15, cols: ['wireBrown', 'wireBrown'], cross: '2 × 1,5 mm² Silikon (braun)', number: '715', mat: 'VMQ' },
        power24: { J: 'J5', d: W075, cols: ['wireRed', 'wireBlack'], cross: '2 × 0,75 mm² (rot +24 V, schwarz geschaltet)', number: '716' },
        motor: { J: 'J6', d: W075, cols: ['wireRed', 'wireBlack'], cross: '2 × 0,75 mm² (rot, schwarz)', number: '716' },
        analog: { J: 'J7', d: W025, cols: /press|druck/.test(port.name.toLowerCase()) ? ['wireBrown', 'wireWhite', 'wireGrey'] : ['wireWhite', 'wireYellow'], cross: 'Signal 0,25 mm²', number: '717' },
        digital: { J: 'J8', d: W025, cols: /flow|hall|durchfl|sensor/.test(port.name.toLowerCase()) ? ['wireBrown', 'wireWhite', 'wireYellow'] : ['wireWhite', 'wireGrey'], cross: 'Signal 0,25 mm²', number: '717' },
      }[cls];
      const conn = J[ad.J];
      const n = ad.cols.length;
      // Gegenstück liefert die Fremdbaugruppe selbst (Pumpe: Faston-Hülsen, Reed: 2-pol. Stecker) → nur Adern bis zum Port
      const foreignEnd = /pump|reed/i.test(port.name.slice(5));
      const useFaston = !foreignEnd && (cls === 'mains' || cls === 'chain' || cls === 'pe' || (port.d != null && port.d >= 6));
      // Endstück am Port
      const e1 = nrm(Math.abs(D[1]) > 0.8 ? [1, 0, 0] : [-D[2], 0, D[0]]);
      const pitch = useFaston ? 9.5 : 2.5;
      const ends = [], approach = [];
      for (let i = 0; i < n; i++) {
        const at = add(Tp, e1, (i - (n - 1) / 2) * pitch);
        if (foreignEnd) { const ex = add(Tp, e1, (i - (n - 1) / 2) * Math.min(pitch, 3)); ends.push(ex); approach.push(add(ex, D, 16)); }
        else if (useFaston) { const ex = fem(at, D, ad.d > 2.6 ? 'blue' : 'red', 787, HM); ends.push(ex); approach.push(add(ex, D, 10)); }
        else { const ex = add(at, D, 10.5); ends.push(ex); approach.push(add(ex, D, 12)); }
      }
      if (!useFaston && !foreignEnd) {
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(D));
        const xAx = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
        const spin = Math.atan2(V(e1).dot(new THREE.Vector3(0, 0, 1).applyQuaternion(q)), V(e1).dot(xAx));
        const qq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -spin));
        P({ number: '747', name: `Crimpgehäuse ${n}-pol. RM 2,5`, material: 'PA66', spec: `Stecker zu ${port.name.slice(5)}, Rastnase, Crimpkontakte verzinnt`, mesh: kit.mergeParts([rb(n * 2.5 + 1.6, 10, 4.6, 0.5, 0, 5, 0), rb(3, 3, 1.2, 0.3, 0, 6, 2.8)]), mat: 'plasticWhite', pos: Tp, quat: qq, explode: A(V(D).multiplyScalar(18)), step: 787, meta: HM });
      }
      // Ausstieg aus dem Kanal
      const top = Tp[1] > 238;
      const yE = top ? DUCT.y1 - 2 : clamp(Tp[1], DUCT.y0 + 8, DUCT.y1 - 8);
      const cA = add(approach[(n - 1) >> 1], D, 8);
      const outsideRight = Tp[0] > 118; // Milchstation außen rechts: Außenleitung durch die rechte Seitenwand
      const center = top
        ? [[76, 254, -51.5], [76, Math.max(256, cA[1]), clamp(cA[2], -40, 400)], cA]
        : outsideRight
          ? [[76, yE, -41.5], [112, yE, -44], [128, yE, -44], [cA[0], yE, Math.min(cA[2], -10)], cA]
          : [[76, yE, -41.5], [cA[0], yE, -41.5], cA];
      const offs = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI + 0.4, r = n > 1 ? ad.d * 0.62 : 0; const u = nrm([1, -1, 0]), w = nrm([1, 1, -2]); return add(add([0, 0, 0], u, Math.cos(a) * r), w, Math.sin(a) * r); });
      const wires = [];
      for (let i = 0; i < n; i++) {
        const [lx, lz] = laneAt();
        let head;
        if ((cls === 'mains' && i === 2) || cls === 'pe') {
          const k = (registry._peIdx = ((registry._peIdx ?? 0) + 1)) % 2 + 1;
          const ex = eF2[k];
          head = [add(ex, [3, 0, 0]), [92, ex[1], ex[2]], [92, ex[1], lz], [lx, ex[1] + 2, lz]];
          head.unshift(ex);
        } else {
          let pinIdx = conn.next++ % conn.n;
          if (cls === 'mains') pinIdx = i === 1 ? 3 : (/steam|dampf/i.test(port.name) ? 1 : 0);
          const pin = conn.pins[pinIdx];
          if (conn.axis === 'v') head = [pin, add(pin, [5, 0, 0]), [pin[0] + 5, pin[1], lz], [lx, pin[1], lz]];
          else { const [ox, oy] = topOff(); head = [pin, add(pin, [4, 0, 0]), [ox, oy, pin[2] + 2], [ox, oy, -64], [lx, DUCT.y1 - 4, lz]]; }
        }
        const yIn = head[head.length - 1][1];
        const pts = [...head];
        if (Math.abs(yIn - yE) > 1) pts.push([lx, yE, lz]);
        if (top) pts.push([lx, DUCT.y1 + 3, lz]);
        for (const c of center) pts.push(add(c, offs[i]));
        pts.push(approach[i], ends[i]);
        wires.push({ pts, d: ad.d, mat: ad.cols[i] });
      }
      cable({ number: ad.number, name: `Leitung ${port.name.slice(5)} (${ad.J})`, material: ad.mat || 'PVC', spec: `${ad.cross}${outsideRight ? ', Außenleitung H05RR-F durch rechte Seitenwand' : ''}, ${foreignEnd ? 'Endstück an Fremdbaugruppe' : useFaston ? 'Flachsteckhülsen 6,3' : 'Crimpgehäuse RM 2,5'} → ${ad.J} ${conn.label}`, wires });
      if (outsideRight) P({ number: '755', name: 'Kabeldurchführungstülle Ø 8', material: 'TPE', spec: 'Seitenwand rechts, Zugentlastung', mesh: kit.mergeParts([kit.ring(5.5, 3.2, 1.5, { segments: 14, fillet: 0 }), kit.ring(4.2, 3.2, 5, { segments: 14, fillet: 0 }).translate(0, -1.75, 0)]), mat: 'rubber', pos: [120, yE, -44], rot: [0, 0, -90], explode: [20, 0, 0], step: 789, meta: HM });
      if (n > 1) {
        const bd = ad.d * (n > 2 ? 2.25 : 2.0) + 0.4;
        const c0 = add(center[0], [0, 0, 0]), c1 = center[1];
        const dir0 = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]];
        if (Math.hypot(...dir0) > 14) usedTie(add(c0, nrm(dir0), 7), dir0, bd);
        const dir1 = [cA[0] - c1[0], cA[1] - c1[1], cA[2] - c1[2]];
        if (Math.hypot(...dir1) > 30) usedTie(add(c1, nrm(dir1), Math.hypot(...dir1) * 0.5), dir1, bd);
      }
    }
    // Kabelbinder am oberen Strang
    if (topRun.n > 1) for (const z of [-90, -125, -160]) usedTie([97, 249 - 2.1, z], [0, 0, 1], 9);
  }
  function ribbon(Tp, D) {
    const p0 = j10Top, p1 = add(p0, [6, 0, 0]);
    const A1 = add(Tp, D, 25);
    const pts = [p0, p1, [p1[0] + 4, 255, p0[2]], [p1[0] + 4, Math.max(258, A1[1]), clamp(A1[2] - 30, p0[2], 400)], A1, add(Tp, D, 9)];
    const prof = [[-0.6, -6.35], [0.6, -6.35], [0.6, 6.35], [-0.6, 6.35]];
    const path = kit.route(pts, 10);
    const up = [0.62, 0.48, 0.62];
    P({ number: '744', name: 'Flachbandkabel 10-pol. zum Bedienfeld', material: 'PVC', spec: `Raster 1,27, 28 AWG, Ader 1 rot markiert, L = ${Math.round(path.getLength())} mm`, mesh: [{ geo: kit.sweep(prof, path, { up }), mat: 'wireGrey' }, { geo: kit.sweep([[-0.65, 5.6], [0.65, 5.6], [0.65, 6.4], [-0.65, 6.4]], path, { up }), mat: 'wireRed' }], explode: [0, 0, 0], step: 788, castShadow: false, cap: false, meta: { cable: true } });
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), V(D));
    P({ number: '745', name: 'IDC-Pfostenbuchse 2 × 5', material: 'PBT-GF30', spec: 'Gegenstück am Bedienfeld', mesh: rb(18.6, 9, 8.6, 0.4, 0, 4.5, 0), mat: 'plasticGrey', pos: Tp, quat: q, explode: A(V(D).multiplyScalar(20)), step: 788, meta: HM });
    tie(add(p1, [4, 6, 0]), [0, 1, 0], 4, 2.5, [-1, 0, 0]);
  }

  // ================================================================ update(): Animation nach Zustandsvertrag
  let lastCrank = 0, brewActivity = 0;
  const setLed = (name, level) => { const l = leds[name]; if (l) l.mat.emissiveIntensity = 0.04 + 2.6 * clamp(level, 0, 1); };
  function update(state = {}, dt = 0) {
    const t = state.t ?? 0;
    const powered = state.powered ?? true;
    const on = (x) => (powered ? (x ? 1 : 0) : 0);
    const pwm = (duty) => (powered && duty > 0 ? ((t * 2.0) % 1 < duty ? 1 : 0.15) : 0);
    // Lüfter (Anzeige bis 900 min⁻¹ echt, darüber gedrosselt gegen Stroboskop-Effekt)
    const rpm = powered ? state.fanRpm ?? 0 : 0;
    const vis = rpm <= 900 ? rpm : 900 + (rpm - 900) * 0.08;
    anim.fanAngle = (anim.fanAngle + (vis / 60) * 2 * Math.PI * (dt || 0)) % (2 * Math.PI);
    if (anim.rotor) anim.rotor.object.rotation.y = anim.fanAngle;
    // Brühmotor-Aktivität aus crank-Änderung
    const crank = state.crank ?? 0;
    const dc = Math.abs(crank - lastCrank); lastCrank = crank;
    brewActivity = Math.max(dc > 1e-4 ? 1 : 0, brewActivity - (dt || 0) * 2);
    const err = /fehler|error/i.test(state.phase || '');
    setLed('Netz', on(true)); setLed('PSU', on(true));
    setLed('Pumpe', on(state.pumpOn));
    setLed('Heizung', pwm(state.heaterDuty ?? 0));
    setLed('Dampf', pwm(state.steamDuty ?? 0));
    setLed('Ventil', on(state.valve3Open || state.drainValveOpen));
    setLed('Milch', on(state.steamValveOpen || state.milkValveOpen));
    setLed('Mühle', on((state.grinderRpm ?? 0) > 0));
    setLed('Brüheinheit', on(brewActivity > 0.05));
    setLed('Fehler', err && powered ? ((t * 2) % 1 < 0.5 ? 1 : 0) : 0);
    const relayOn = { K1: powered && (state.heaterDuty ?? 0) > 0, K2: powered && (state.steamDuty ?? 0) > 0, K3: powered && (state.grinderRpm ?? 0) > 0 };
    for (const r of anim.relays) { r.pivot.rotation.y = relayOn[r.ref] ? 0 : -5 * DEG; setLed(r.ref, relayOn[r.ref] ? 1 : 0); }
    if (anim.rocker) { anim.rocker.pivot.rotation.x = (powered ? 1 : -1) * 9 * DEG; anim.rocker.mat.emissiveIntensity = powered ? 1.4 : 0; }
  }
  update({}, 0);

  return { update, connect, ports };
}
