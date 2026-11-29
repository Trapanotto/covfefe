// Brühwerk 2 — Materialbibliothek (PBR) + Werkstofftabelle (Dichte)
// Node-sicher: nur DataTextures, kein DOM.
import * as THREE from '../vendor/three.module.js';

// ---------------------------------------------------------------- Prozedurale Texturen
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function dataTex(size, fill, { repeat = [1, 1], srgb = false } = {}) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const c = fill(x, y);
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// gebürstet: Riefen entlang U (Zeilen variieren), Werte um 0.75..1.0 (× roughness)
function brushedTexture(size = 256) {
  const r = rng(11);
  const rows = new Float32Array(size);
  for (let y = 0; y < size; y++) rows[y] = r();
  const scratches = [];
  for (let k = 0; k < 40; k++) scratches.push({ y: Math.floor(r() * size), x0: r() * size, len: 20 + r() * 140, v: r() });
  return dataTex(size, (x, y) => {
    let v = 0.5 * rows[y] + 0.25 * rows[(y + 1) % size] + 0.25 * rows[(y + size - 1) % size];
    v = 0.82 + (v - 0.5) * 0.32 + (r() - 0.5) * 0.05;
    for (const s of scratches) if (s.y === y) {
      const dx = (x - s.x0 + size) % size;
      if (dx < s.len) v += (s.v - 0.5) * 0.25;
    }
    const g = Math.max(0, Math.min(255, Math.round(v * 255)));
    return [g, g, g];
  }, { repeat: [3, 6] });
}

// Druckguss / Sandstrahl: Wertrauschen
function noiseTexture(size = 128, seed = 3, lo = 0.75, hi = 1.0) {
  const r = rng(seed);
  const n = 16, grid = [];
  for (let i = 0; i < n * n; i++) grid.push(r());
  const smp = (x, y) => {
    const gx = (x / size) * n, gy = (y / size) * n;
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const g = (a, b) => grid[((b % n) * n + (a % n))];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
  };
  return dataTex(size, (x, y) => {
    const v = lo + (hi - lo) * (0.6 * smp(x, y) + 0.4 * r());
    const g = Math.round(v * 255);
    return [g, g, g];
  }, { repeat: [4, 4] });
}

// grün-gelbe Schutzleiter-Streifen (entlang U)
function stripeTexture() {
  const a = [40, 140, 60], b = [215, 190, 40];
  return dataTex(64, (x, y) => (((x + y) % 64) < 32 ? a : b), { repeat: [30, 1], srgb: true });
}

const TEX = {};
function tex(name) {
  if (!TEX[name]) {
    if (name === 'brushed') TEX[name] = brushedTexture();
    else if (name === 'cast') TEX[name] = noiseTexture(128, 5, 0.7, 1.0);
    else if (name === 'satin') TEX[name] = noiseTexture(128, 9, 0.85, 1.0);
    else if (name === 'stripe') TEX[name] = stripeTexture();
  }
  return TEX[name];
}

// ---------------------------------------------------------------- Materialfabrik
function std(key, label, p) {
  const m = new THREE.MeshStandardMaterial(p);
  m.name = key; m.userData.key = key; m.userData.label = label;
  return m;
}
function phys(key, label, p) {
  const m = new THREE.MeshPhysicalMaterial(p);
  m.name = key; m.userData.key = key; m.userData.label = label;
  return m;
}

export const mat = {};
const def = (m) => { mat[m.userData.key] = m; return m; };

// Metalle
def(phys('steelBrushed', 'Edelstahl gebürstet', { color: 0xc8ccd1, metalness: 1, roughness: 0.36, roughnessMap: tex('brushed'), anisotropy: 0.35 }));
def(std('steel', 'Edelstahl blank', { color: 0xd2d5d9, metalness: 1, roughness: 0.2 }));
def(std('steelPolished', 'Edelstahl poliert', { color: 0xe2e4e7, metalness: 1, roughness: 0.08 }));
def(std('steelZinc', 'Stahl verzinkt', { color: 0xb9bec4, metalness: 1, roughness: 0.38, roughnessMap: tex('satin') }));
def(std('steelBlack', 'Stahl schwarz', { color: 0x2b2c2f, metalness: 0.85, roughness: 0.42 }));
def(std('springSteel', 'Federstahl', { color: 0x9ea2a7, metalness: 1, roughness: 0.32 }));
def(std('aluCast', 'Alu-Druckguss', { color: 0xa9acb0, metalness: 1, roughness: 0.58, roughnessMap: tex('cast') }));
def(std('aluAnodized', 'Alu eloxiert natur', { color: 0xc6c9cd, metalness: 1, roughness: 0.42, roughnessMap: tex('satin') }));
def(std('aluAnodizedBlack', 'Alu eloxiert schwarz', { color: 0x1e2023, metalness: 0.8, roughness: 0.38, roughnessMap: tex('satin') }));
def(std('brass', 'Messing', { color: 0xd8b66e, metalness: 1, roughness: 0.3 }));
def(std('copper', 'Kupfer', { color: 0xdc8a5c, metalness: 1, roughness: 0.28 }));
def(std('chrome', 'verchromt', { color: 0xebebed, metalness: 1, roughness: 0.05 }));
def(std('gold', 'vergoldet', { color: 0xf1c46c, metalness: 1, roughness: 0.25 }));
def(std('tin', 'verzinnt', { color: 0xd0d3d6, metalness: 1, roughness: 0.3 }));

// Kunststoffe
def(phys('plasticGloss', 'Kunststoff schwarz hochglanz', { color: 0x121316, metalness: 0, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.08 }));
def(std('plasticDark', 'Kunststoff anthrazit matt (PA)', { color: 0x2a2c30, metalness: 0, roughness: 0.62 }));
def(std('plasticBlack', 'Kunststoff schwarz matt', { color: 0x18191b, metalness: 0, roughness: 0.55 }));
def(std('plasticGrey', 'Kunststoff grau', { color: 0x6c7077, metalness: 0, roughness: 0.55 }));
def(std('plasticWhite', 'POM weiß', { color: 0xe8e6e0, metalness: 0, roughness: 0.42 }));
def(std('plasticNatural', 'PP natur', { color: 0xe2ddcf, metalness: 0, roughness: 0.5 }));
def(phys('plasticSilver', 'ABS silber lackiert', { color: 0xa7abb1, metalness: 0.55, roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.2 }));
def(std('plasticRed', 'Kunststoff rot', { color: 0xa8281e, metalness: 0, roughness: 0.45 }));
def(std('plasticBlue', 'Kunststoff blau', { color: 0x1f4f9a, metalness: 0, roughness: 0.45 }));
def(std('plasticOrange', 'Kunststoff orange', { color: 0xd8692a, metalness: 0, roughness: 0.45 }));
def(std('plasticBeige', 'PA66 natur', { color: 0xd9cfb4, metalness: 0, roughness: 0.55 }));
def(std('nylon', 'PA66 natur (Kabelbinder)', { color: 0xe4dcc7, metalness: 0, roughness: 0.5 }));

// Elastomere
def(std('rubber', 'Gummi schwarz', { color: 0x1b1b1c, metalness: 0, roughness: 0.86 }));
def(std('rubberEPDM', 'EPDM schwarz', { color: 0x161617, metalness: 0, roughness: 0.8 }));
def(std('rubberFKM', 'FKM braun', { color: 0x3d2a1f, metalness: 0, roughness: 0.7 }));
def(phys('silicone', 'Silikon transluzent', { color: 0xece6d6, metalness: 0, roughness: 0.48, transmission: 0.55, thickness: 1.5, ior: 1.41 }));
def(phys('siliconeRed', 'Silikon rot', { color: 0xb8402c, metalness: 0, roughness: 0.5, transmission: 0.25, thickness: 1.0, ior: 1.41 }));

// Transparente
def(phys('glass', 'Glas', { color: 0xffffff, metalness: 0, roughness: 0.03, transmission: 1, thickness: 2, ior: 1.5 }));
def(phys('glassSmoked', 'Glas getönt', { color: 0x7d8288, metalness: 0, roughness: 0.04, transmission: 0.9, thickness: 2, ior: 1.5 }));
def(phys('san', 'SAN klar', { color: 0xf2f7fb, metalness: 0, roughness: 0.06, transmission: 0.96, thickness: 2.5, ior: 1.57, attenuationColor: new THREE.Color(0xdbe8f2), attenuationDistance: 60 }));
def(phys('water', 'Wasser', { color: 0xeaf4fa, metalness: 0, roughness: 0.02, transmission: 1, thickness: 20, ior: 1.33, attenuationColor: new THREE.Color(0xbfdcea), attenuationDistance: 120 }));
def(std('coffee', 'Kaffee', { color: 0x2b170c, metalness: 0, roughness: 0.15 }));
def(std('milkFoam', 'Milchschaum', { color: 0xf3ede2, metalness: 0, roughness: 0.75 }));
def(std('beans', 'Kaffeebohnen', { color: 0x3e2414, metalness: 0, roughness: 0.55 }));

// Elektronik
def(std('fr4', 'FR-4 roh', { color: 0xc3b384, metalness: 0, roughness: 0.6 }));
def(phys('pcb', 'Leiterplatte Lötstopp grün', { color: 0x1d5a37, metalness: 0, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 }));
def(phys('pcbBlack', 'Leiterplatte Lötstopp schwarz', { color: 0x151617, metalness: 0, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 }));
def(std('ceramic', 'Keramik', { color: 0xefede6, metalness: 0, roughness: 0.5 }));
def(std('ferrite', 'Ferrit', { color: 0x3a3a3c, metalness: 0.1, roughness: 0.72 }));
def(std('icBlack', 'Epoxid-Gehäuse', { color: 0x1a1a1c, metalness: 0, roughness: 0.6 }));
def(std('display', 'Display', { color: 0x05070a, metalness: 0.2, roughness: 0.15, emissive: new THREE.Color(0x0a1420), emissiveIntensity: 1 }));
def(std('led', 'LED', { color: 0xffd9b0, emissive: new THREE.Color(0xd97b38), emissiveIntensity: 2 }));
def(std('wireBlack', 'PVC schwarz', { color: 0x141414, roughness: 0.5 }));
def(std('wireBrown', 'PVC braun', { color: 0x5a3320, roughness: 0.5 }));
def(std('wireBlue', 'PVC blau', { color: 0x1f4da0, roughness: 0.5 }));
def(std('wireRed', 'PVC rot', { color: 0xb02a20, roughness: 0.5 }));
def(std('wireWhite', 'PVC weiß', { color: 0xe7e7e2, roughness: 0.5 }));
def(std('wireGrey', 'PVC grau', { color: 0x7d8086, roughness: 0.5 }));
def(std('wireYellow', 'PVC gelb', { color: 0xd8b52a, roughness: 0.5 }));
def(std('wireGnYe', 'PVC grün-gelb', { color: 0xffffff, roughness: 0.5, map: tex('stripe') }));

// Hilfsfunktionen (nicht aufzählbar)
Object.defineProperties(mat, {
  /** Material per Schlüssel ('steelBrushed') oder Material durchreichen. */
  get: { value: (k) => (k && k.isMaterial ? k : (mat[k] || mat.plasticGrey)) },
  /** Variante eines Bibliotheksmaterials: mat.custom('plasticDark', { color: 0x334455 }) */
  custom: {
    value: (base, over = {}, label) => {
      const b = mat.get(base);
      const m = b.clone();
      for (const [k, v] of Object.entries(over)) {
        if (k === 'color' || k === 'emissive' || k === 'attenuationColor') m[k] = new THREE.Color(v);
        else m[k] = v;
      }
      m.userData = { ...b.userData, key: b.userData.key + '*', label: label || b.userData.label };
      return m;
    },
  },
  /** schnelle Farbvariante: mat.color(0x334455, { rough: .5, metal: 0 }) */
  color: {
    value: (hex, { rough = 0.5, metal = 0, label = 'Lackierung' } = {}) =>
      std('color#' + hex.toString(16), label, { color: hex, roughness: rough, metalness: metal }),
  },
  /** Liste aller Bibliotheksmaterialien */
  list: { value: () => Object.values(mat).filter((m) => m.isMaterial) },
});

// ---------------------------------------------------------------- Werkstofftabelle
// Dichte in g/cm³, visual = Schlüssel in `mat`
export const werkstoffe = {
  '1.4301': { name: 'X5CrNi18-10 (1.4301)', density: 7.9, visual: 'steelBrushed' },
  'X5CrNi18-10': { name: 'X5CrNi18-10 (1.4301)', density: 7.9, visual: 'steelBrushed' },
  '1.4305': { name: 'X8CrNiS18-9 (1.4305)', density: 7.9, visual: 'steel' },
  '1.4310': { name: 'Federstahl X10CrNi18-8 (1.4310)', density: 7.9, visual: 'springSteel' },
  '1.4401': { name: 'X5CrNiMo17-12-2 (1.4401)', density: 7.98, visual: 'steel' },
  '1.4016': { name: 'X6Cr17 ferritisch (1.4016)', density: 7.7, visual: 'steel' },
  'A2-70': { name: 'Edelstahl A2-70', density: 7.9, visual: 'steel' },
  'A2': { name: 'Edelstahl A2', density: 7.9, visual: 'steel' },
  'A4': { name: 'Edelstahl A4', density: 7.98, visual: 'steel' },
  'Federstahl': { name: 'Federstahldraht', density: 7.85, visual: 'springSteel' },
  'Stahl verzinkt': { name: 'Stahl verzinkt', density: 7.85, visual: 'steelZinc' },
  '8.8': { name: 'Stahl 8.8 verzinkt', density: 7.85, visual: 'steelZinc' },
  'DC01': { name: 'Kaltband DC01', density: 7.85, visual: 'steelZinc' },
  'DX51D': { name: 'Stahlblech DX51D+Z', density: 7.85, visual: 'steelZinc' },
  'Stahl': { name: 'Stahl', density: 7.85, visual: 'steelZinc' },
  'AlSi9Cu3': { name: 'Alu-Druckguss AlSi9Cu3', density: 2.76, visual: 'aluCast' },
  'AlSi12': { name: 'Alu-Druckguss AlSi12', density: 2.65, visual: 'aluCast' },
  'EN AW-6060': { name: 'EN AW-6060', density: 2.7, visual: 'aluAnodized' },
  'EN AW-6082': { name: 'EN AW-6082', density: 2.7, visual: 'aluAnodized' },
  'EN AW-5754': { name: 'EN AW-5754', density: 2.67, visual: 'aluAnodized' },
  'EN AW-1050': { name: 'EN AW-1050', density: 2.71, visual: 'aluAnodized' },
  'Alu': { name: 'Aluminium', density: 2.7, visual: 'aluAnodized' },
  'CuZn39Pb3': { name: 'Messing CuZn39Pb3 (CW614N)', density: 8.47, visual: 'brass' },
  'CW614N': { name: 'Messing CuZn39Pb3 (CW614N)', density: 8.47, visual: 'brass' },
  'CuZn37': { name: 'Messing CuZn37', density: 8.44, visual: 'brass' },
  'Messing': { name: 'Messing', density: 8.45, visual: 'brass' },
  'Cu-ETP': { name: 'Kupfer Cu-ETP', density: 8.93, visual: 'copper' },
  'Cu': { name: 'Kupfer', density: 8.93, visual: 'copper' },
  'CuSn6': { name: 'Bronze CuSn6', density: 8.8, visual: 'brass' },
  'PA66-GF30': { name: 'PA66-GF30', density: 1.36, visual: 'plasticDark' },
  'PA6-GF30': { name: 'PA6-GF30', density: 1.36, visual: 'plasticDark' },
  'PA66': { name: 'PA66', density: 1.14, visual: 'plasticBeige' },
  'PA6': { name: 'PA6', density: 1.13, visual: 'plasticBeige' },
  'PA12': { name: 'PA12', density: 1.01, visual: 'plasticNatural' },
  'POM': { name: 'POM-C', density: 1.41, visual: 'plasticWhite' },
  'PP-T20': { name: 'PP-T20', density: 1.05, visual: 'plasticGrey' },
  'PP': { name: 'PP', density: 0.905, visual: 'plasticNatural' },
  'PC/ABS': { name: 'PC/ABS', density: 1.15, visual: 'plasticDark' },
  'ABS': { name: 'ABS', density: 1.05, visual: 'plasticGloss' },
  'PC': { name: 'PC', density: 1.2, visual: 'glass' },
  'SAN': { name: 'SAN', density: 1.08, visual: 'san' },
  'PMMA': { name: 'PMMA', density: 1.19, visual: 'glass' },
  'PBT-GF30': { name: 'PBT-GF30', density: 1.53, visual: 'plasticBlack' },
  'PBT': { name: 'PBT', density: 1.31, visual: 'plasticBlack' },
  'PPS-GF40': { name: 'PPS-GF40', density: 1.65, visual: 'plasticBeige' },
  'PE-HD': { name: 'PE-HD', density: 0.95, visual: 'plasticNatural' },
  'PTFE': { name: 'PTFE', density: 2.17, visual: 'plasticWhite' },
  'PVC': { name: 'PVC weich', density: 1.38, visual: 'wireBlack' },
  'PEEK': { name: 'PEEK', density: 1.31, visual: 'plasticBeige' },
  'EPDM': { name: 'EPDM', density: 1.15, visual: 'rubberEPDM' },
  'NBR': { name: 'NBR', density: 1.3, visual: 'rubber' },
  'FKM': { name: 'FKM', density: 1.85, visual: 'rubberFKM' },
  'VMQ': { name: 'Silikon VMQ', density: 1.2, visual: 'silicone' },
  'Silikon': { name: 'Silikon VMQ', density: 1.2, visual: 'silicone' },
  'TPE': { name: 'TPE', density: 1.0, visual: 'rubber' },
  'Gummi': { name: 'Gummi', density: 1.2, visual: 'rubber' },
  'FR-4': { name: 'FR-4', density: 1.85, visual: 'pcb' },
  'Borosilikat': { name: 'Borosilikatglas', density: 2.23, visual: 'glass' },
  'Glas': { name: 'Kalk-Natron-Glas', density: 2.5, visual: 'glass' },
  'Al2O3': { name: 'Keramik Al₂O₃', density: 3.9, visual: 'ceramic' },
  'Keramik': { name: 'Keramik', density: 3.0, visual: 'ceramic' },
  'Ferrit': { name: 'Ferrit', density: 4.8, visual: 'ferrite' },
  'NdFeB': { name: 'Neodym-Magnet NdFeB', density: 7.5, visual: 'chrome' },
  'Epoxid': { name: 'Epoxid', density: 1.8, visual: 'icBlack' },
  'Wasser': { name: 'Wasser', density: 1.0, visual: 'water' },
};

const KEYS = Object.keys(werkstoffe).sort((a, b) => b.length - a.length);
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');

/** Werkstoffeintrag zu beliebigem Text ('PA66-GF30', 'Edelstahl 1.4301', 'EPDM 70 Shore A'). */
export function werkstoff(text) {
  if (!text) return null;
  const t = norm(text);
  for (const k of KEYS) if (norm(k) === t) return { key: k, ...werkstoffe[k] };
  for (const k of KEYS) if (t.includes(norm(k))) return { key: k, ...werkstoffe[k] };
  return null;
}
/** Dichte in g/cm³ (Fallback 1,2 bei unbekanntem Werkstoff). */
export function density(text) {
  const w = werkstoff(text);
  return w ? w.density : 1.2;
}
/** Passendes Bibliotheksmaterial zu einem Werkstoff. */
export function visualFor(text) {
  const w = werkstoff(text);
  return mat.get(w ? w.visual : 'plasticGrey');
}
