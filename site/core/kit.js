// Brühwerk 2 — Geometrie-Kit (alle Maße in mm, Winkel in Grad)
// Konventionen:
//   - Rotationskörper (lathe, cylinder, ring, thread, spring, knurl, torus): Achse = +Y, Basis bei y = 0.
//   - Extrusionen (extrude, gear, bentSheet): Shape in XY, Tiefe entlang +Z von 0..depth (opt. axis:'y').
//   - roundedBox / box: zentriert im Ursprung.
//   - Profile: Punkte [r, y] bzw. [x, y] – optional 3. Wert = Eckenradius (>0) oder Fase (<0).
// Node-sicher (kein DOM).
import * as THREE from '../vendor/three.module.js';

const { Vector2, Vector3, Matrix4, Quaternion, Euler, BufferGeometry, Float32BufferAttribute, Shape, Path, ShapeUtils } = THREE;
const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- Hilfen
const v3 = (p) => (p && p.isVector3 ? p.clone() : new Vector3(p[0], p[1], p[2]));
const p2 = (p) => (p.isVector2 ? { x: p.x, y: p.y, f: 0 } : Array.isArray(p) ? { x: p[0], y: p[1], f: p[2] || 0 } : { x: p.x ?? p.r, y: p.y, f: p.f || 0 });

/** Matrix aus { pos:[mm], rot:[deg XYZ], quat, scale } */
function matrixFrom(t = {}) {
  if (t.isMatrix4) return t;
  const m = new Matrix4();
  const pos = t.pos ? v3(t.pos) : new Vector3();
  const q = t.quat ? (t.quat.isQuaternion ? t.quat : new Quaternion(...t.quat)) : new Quaternion().setFromEuler(new Euler(...(t.rot || [0, 0, 0]).map((a) => a * DEG)));
  const s = t.scale == null ? new Vector3(1, 1, 1) : typeof t.scale === 'number' ? new Vector3(t.scale, t.scale, t.scale) : v3(t.scale);
  return m.compose(pos, q, s);
}

/** Geometrie-Baukasten mit Winding-Kontrolle */
class Builder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.idx = []; }
  get count() { return this.pos.length / 3; }
  vert(p, n, u = 0, v = 0) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v);
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /** Dreieck so orientieren, dass es zur Normalen n zeigt */
  triFix(a, b, c, n) {
    const P = this.pos;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const e1x = P[b * 3] - ax, e1y = P[b * 3 + 1] - ay, e1z = P[b * 3 + 2] - az;
    const e2x = P[c * 3] - ax, e2y = P[c * 3 + 1] - ay, e2z = P[c * 3 + 2] - az;
    const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
    if (cx * n.x + cy * n.y + cz * n.z < 0) this.idx.push(a, c, b); else this.idx.push(a, b, c);
  }
  /** Prüft alle Dreiecke gegen Vertex-Normalen und dreht bei Mehrheit falsch herum alles um */
  autoWinding(start = 0) {
    const P = this.pos, N = this.nor, I = this.idx;
    let vote = 0;
    for (let i = start; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2];
      const e1x = P[b * 3] - P[a * 3], e1y = P[b * 3 + 1] - P[a * 3 + 1], e1z = P[b * 3 + 2] - P[a * 3 + 2];
      const e2x = P[c * 3] - P[a * 3], e2y = P[c * 3 + 1] - P[a * 3 + 1], e2z = P[c * 3 + 2] - P[a * 3 + 2];
      const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x;
      const d = cx * (N[a * 3] + N[b * 3] + N[c * 3]) + cy * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + cz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
      vote += Math.sign(d);
    }
    if (vote < 0) for (let i = start; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// ---------------------------------------------------------------- 2D-Profile: Radien / Fasen
/**
 * Eckpunkte mit 3. Wert expandieren: f > 0 = Radius, f < 0 = Fase (Länge).
 * @returns {{x,y}[]}
 */
export function expandCorners(input, closed = false, quality = 1) {
  const p = input.map(p2);
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const b = p[i];
    const hasPrev = closed || i > 0, hasNext = closed || i < n - 1;
    if (!b.f || !hasPrev || !hasNext) { out.push({ x: b.x, y: b.y }); continue; }
    const a = p[(i - 1 + n) % n], c = p[(i + 1) % n];
    let ux = a.x - b.x, uy = a.y - b.y, vx = c.x - b.x, vy = c.y - b.y;
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-9 || lv < 1e-9) { out.push({ x: b.x, y: b.y }); continue; }
    ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    const phi = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy)));
    if (phi > Math.PI - 1e-3 || phi < 1e-3) { out.push({ x: b.x, y: b.y }); continue; }
    const fa = a.f && (closed || i - 1 > 0) ? 0.5 : 0.98;
    const fc = c.f && (closed || i + 1 < n - 1) ? 0.5 : 0.98;
    const maxT = Math.min(lu * fa, lv * fc);
    if (b.f < 0) {
      const L = Math.min(-b.f, maxT);
      out.push({ x: b.x + ux * L, y: b.y + uy * L }, { x: b.x + vx * L, y: b.y + vy * L });
      continue;
    }
    let r = b.f, t = r / Math.tan(phi / 2);
    if (t > maxT) { t = maxT; r = t * Math.tan(phi / 2); }
    let bx = ux + vx, by = uy + vy; const lb = Math.hypot(bx, by); bx /= lb; by /= lb;
    const dc = r / Math.sin(phi / 2);
    const cx = b.x + bx * dc, cy = b.y + by * dc;
    const a1 = Math.atan2(b.y + uy * t - cy, b.x + ux * t - cx);
    const a2 = Math.atan2(b.y + vy * t - cy, b.x + vx * t - cx);
    let da = a2 - a1; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    const segs = Math.max(2, Math.ceil((Math.abs(da) / (Math.PI / 2)) * 6 * quality));
    for (let s = 0; s <= segs; s++) { const ang = a1 + (da * s) / segs; out.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r }); }
  }
  // Duplikate entfernen
  const res = [];
  for (const q of out) { const l = res[res.length - 1]; if (!l || Math.hypot(l.x - q.x, l.y - q.y) > 1e-7) res.push(q); }
  if (closed && res.length > 2 && Math.hypot(res[0].x - res[res.length - 1].x, res[0].y - res[res.length - 1].y) < 1e-7) res.pop();
  return res;
}

const signedArea = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p.x * q.y - q.x * p.y; } return a / 2; };

/** Profil in Segmente mit 2D-Normalen zerlegen (harte Kanten ab smoothAngle) */
function profileSegments(pts, closed, smoothAngle = 30) {
  const n = pts.length, segN = closed ? n : n - 1, segs = [];
  let acc = 0;
  for (let i = 0; i < segN; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1e-9;
    segs.push({ a, b, n: { x: dy / l, y: -dx / l }, v0: acc, v1: acc + l });
    acc += l;
  }
  const cosLim = Math.cos(smoothAngle * DEG);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const prev = i > 0 ? segs[i - 1] : closed ? segs[segs.length - 1] : null;
    const next = i < segs.length - 1 ? segs[i + 1] : closed ? segs[0] : null;
    const blend = (o) => {
      if (!o) return s.n;
      const d = o.n.x * s.n.x + o.n.y * s.n.y;
      if (d < cosLim) return s.n;
      const x = o.n.x + s.n.x, y = o.n.y + s.n.y, l = Math.hypot(x, y) || 1;
      return { x: x / l, y: y / l };
    };
    s.na = blend(prev); s.nb = blend(next);
  }
  const total = acc || 1;
  for (const s of segs) { s.v0 /= total; s.v1 /= total; }
  return segs;
}

/** Profil entlang Frames ziehen. frame = { o:Vector3, x:Vector3, y:Vector3, u } */
function sweepCore(B, segs, frames) {
  const start = B.idx.length;
  const P = new Vector3(), N = new Vector3();
  const F = frames.length;
  for (const s of segs) {
    const base = B.count;
    for (const f of frames) {
      P.copy(f.o).addScaledVector(f.x, s.a.x).addScaledVector(f.y, s.a.y);
      N.copy(f.x).multiplyScalar(s.na.x).addScaledVector(f.y, s.na.y).normalize();
      B.vert(P, N, f.u, s.v0);
      P.copy(f.o).addScaledVector(f.x, s.b.x).addScaledVector(f.y, s.b.y);
      N.copy(f.x).multiplyScalar(s.nb.x).addScaledVector(f.y, s.nb.y).normalize();
      B.vert(P, N, f.u, s.v1);
    }
    for (let k = 0; k < F - 1; k++) {
      const a = base + k * 2, b = base + (k + 1) * 2, c = a + 1, d = b + 1;
      B.tri(a, b, c); B.tri(b, d, c);
    }
  }
  B.autoWinding(start);
}

/** Geschlossenes Profil als Deckel an einem Frame */
function capAt(B, pts, f, normal) {
  const contour = pts.map((p) => new Vector2(p.x, p.y));
  const tris = ShapeUtils.triangulateShape(contour, []);
  const base = B.count, P = new Vector3();
  for (const p of pts) { P.copy(f.o).addScaledVector(f.x, p.x).addScaledVector(f.y, p.y); B.vert(P, normal, p.x * 0.05, p.y * 0.05); }
  for (const t of tris) B.triFix(base + t[0], base + t[1], base + t[2], normal);
}

function prepProfile(profile, closed, quality, orient = true) {
  let raw = profile.map(p2);
  if (raw.length > 2) {
    const f = raw[0], l = raw[raw.length - 1];
    if (Math.hypot(f.x - l.x, f.y - l.y) < 1e-7) { raw = raw.slice(0, -1); closed = true; }
  }
  if (closed === undefined || closed === null) closed = raw[0].x > 1e-6 && raw[raw.length - 1].x > 1e-6;
  let pts = expandCorners(raw, closed, quality);
  if (orient && signedArea(pts) < 0) pts = pts.reverse();
  return { pts, closed };
}

// ---------------------------------------------------------------- Rotationskörper
/**
 * Drehkörper um +Y. profile: [[r, y, fillet?], ...] (r ≥ 0).
 * Offene Profile sollten auf der Achse (r=0) beginnen/enden, geschlossene Profile (Hohlkörper) werden automatisch erkannt.
 * @param {Array} profile
 * @param {{segments?:number, phiStart?:number(deg), phiLength?:number(deg), closed?:boolean, smoothAngle?:number, quality?:number}} o
 */
export function lathe(profile, o = {}) {
  const segments = o.segments ?? 48;
  const phi0 = (o.phiStart ?? 0) * DEG, phiL = (o.phiLength ?? 360) * DEG;
  const { pts, closed } = prepProfile(profile, o.closed, o.quality ?? 1);
  const segs = profileSegments(pts, closed, o.smoothAngle ?? 30);
  const frames = [];
  for (let k = 0; k <= segments; k++) {
    const phi = phi0 + (phiL * k) / segments;
    frames.push({ o: new Vector3(), x: new Vector3(Math.sin(phi), 0, Math.cos(phi)), y: new Vector3(0, 1, 0), u: k / segments });
  }
  const B = new Builder();
  sweepCore(B, segs, frames);
  if (phiL < TAU - 1e-6) {
    const f0 = frames[0], f1 = frames[frames.length - 1];
    capAt(B, pts, f0, new Vector3(-Math.cos(phi0), 0, Math.sin(phi0)));
    capAt(B, pts, f1, new Vector3(Math.cos(phi0 + phiL), 0, -Math.sin(phi0 + phiL)));
  }
  return B.build();
}

/**
 * "Rechteck-Drehkörper": Profil läuft um ein Rechteck mit Eckradius rc (Gehäuse, Wannen, Tanks).
 * Profil-r = Abstand vom Kernrechteck; r = rc entspricht genau der Grundfläche w × d.
 * Profilendpunkte mit r = 0 werden mit ebener Fläche geschlossen.
 */
export function rectLathe(w, d, rc, profile, o = {}) {
  rc = Math.max(0.01, Math.min(rc, w / 2, d / 2));
  const hx = w / 2 - rc, hz = d / 2 - rc, cs = o.cornerSegments ?? 8;
  const { pts, closed } = prepProfile(profile, o.closed, o.quality ?? 1);
  const segs = profileSegments(pts, closed, o.smoothAngle ?? 30);
  const centers = [[hx, hz], [-hx, hz], [-hx, -hz], [hx, -hz]];
  const frames = [];
  let u = 0, last = null;
  for (let q = 0; q < 4; q++) for (let s = 0; s <= cs; s++) {
    const a = (q + s / cs) * (Math.PI / 2);
    const o3 = new Vector3(centers[q][0], 0, centers[q][1]);
    const x = new Vector3(Math.cos(a), 0, Math.sin(a));
    const p = o3.clone().addScaledVector(x, rc);
    if (last) u += p.distanceTo(last);
    last = p;
    frames.push({ o: o3, x, y: new Vector3(0, 1, 0), u });
  }
  const f0 = frames[0];
  u += f0.o.clone().addScaledVector(f0.x, rc).distanceTo(last);
  frames.push({ ...f0, u });
  for (const f of frames) f.u /= u || 1;
  const B = new Builder();
  sweepCore(B, segs, frames);
  if (!closed) {
    for (const [pt, seg] of [[pts[0], segs[0]], [pts[pts.length - 1], segs[segs.length - 1]]]) {
      if (Math.abs(pt.x) > 1e-6) continue;
      const nrm = new Vector3(0, Math.sign(seg.n.y) || 1, 0);
      const b = B.count;
      for (const [cx, cz] of centers) B.vert(new Vector3(cx, pt.y, cz), nrm, 0, 0);
      B.triFix(b, b + 1, b + 2, nrm); B.triFix(b, b + 2, b + 3, nrm);
    }
  }
  return B.build();
}

/** Zylinder (Achse +Y, 0..h) mit optionalen Kantenradien/Fasen. */
export function cylinder(r, h, o = {}) {
  const ft = o.topFillet ?? o.fillet ?? (o.chamfer ? -o.chamfer : 0);
  const fb = o.bottomFillet ?? o.fillet ?? (o.chamfer ? -o.chamfer : 0);
  return lathe([[0, 0], [r, 0, fb], [r, h, ft], [0, h]], { segments: o.segments ?? 48 });
}

/** Ring / Rohrstück (Achse +Y, 0..h) – Hohlkörper über geschlossenes Profil. */
export function ring(rOuter, rInner, h, o = {}) {
  const f = o.fillet ?? Math.min(0.3, (rOuter - rInner) * 0.3, h * 0.3);
  return lathe([[rInner, 0, f], [rOuter, 0, f], [rOuter, h, f], [rInner, h, f]], { segments: o.segments ?? 48, closed: true });
}

// ---------------------------------------------------------------- Boxen
/**
 * Quader mit gleichmäßig verrundeten Kanten, zentriert.
 * @param {number} w X @param {number} h Y @param {number} d Z @param {number} r Kantenradius
 */
export function roundedBox(w, h, d, r = 1, o = {}) {
  const s = o.segments ?? 3;
  const half = [w / 2, h / 2, d / 2];
  r = Math.max(0, Math.min(r, Math.min(...half) * 0.999));
  const inner = half.map((a) => a - r);
  const coords = (a) => {
    if (r <= 1e-6) return [-a, a];
    const l = [];
    for (let k = 0; k <= s; k++) l.push(-a + r - r * Math.tan((Math.PI / 4) * (1 - k / s)));
    for (let k = 0; k <= s; k++) l.push(a - r + r * Math.tan((Math.PI / 4) * (k / s)));
    return l;
  };
  const B = new Builder();
  const P = new Vector3(), Q = new Vector3(), D = new Vector3();
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const ua = (ax + 1) % 3, va = (ax + 2) % 3;
    const Lu = coords(half[ua]), Lv = coords(half[va]);
    const fn = new Vector3(); fn.setComponent(ax, sg);
    const base = B.count;
    for (let j = 0; j < Lv.length; j++) for (let i = 0; i < Lu.length; i++) {
      P.setComponent(ax, sg * half[ax]); P.setComponent(ua, Lu[i]); P.setComponent(va, Lv[j]);
      for (let c = 0; c < 3; c++) Q.setComponent(c, Math.max(-inner[c], Math.min(inner[c], P.getComponent(c))));
      D.subVectors(P, Q);
      const len = D.length();
      if (r > 1e-6 && len > 1e-9) { D.multiplyScalar(1 / len); P.copy(Q).addScaledVector(D, r); } else D.copy(fn);
      B.vert(P, D, i / (Lu.length - 1), j / (Lv.length - 1));
    }
    const nu = Lu.length;
    for (let j = 0; j < Lv.length - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = base + j * nu + i, b = a + 1, c = a + nu, dd = c + 1;
      B.triFix(a, b, dd, fn); B.triFix(a, dd, c, fn);
    }
  }
  return B.build();
}

/** Einfacher Quader, zentriert. */
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// ---------------------------------------------------------------- Shapes (2D)
/** Rechteck mit Eckradius, zentriert. r kann Zahl oder [ul, ur, or, ol]... → [tl,tr,br,bl] sein. */
export function roundedRectShape(w, h, r = 0, cx = 0, cy = 0) {
  const rr = Array.isArray(r) ? r : [r, r, r, r];
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
  return polyShape([[x0, y0, rr[3]], [x1, y0, rr[2]], [x1, y1, rr[1]], [x0, y1, rr[0]]]);
}
/** Polygon mit Eckradien/Fasen je Punkt ([x,y,f]); holes: Array von Path/Shape/Punktlisten */
export function polyShape(points, holes = []) {
  const pts = expandCorners(points, true);
  const s = new Shape(pts.map((p) => new Vector2(p.x, p.y)));
  for (const h of holes) s.holes.push(h instanceof Path ? h : new Path(expandCorners(h, true).map((p) => new Vector2(p.x, p.y))));
  return s;
}
export function circleShape(r, cx = 0, cy = 0, segments = 48) {
  const s = new Shape();
  for (let i = 0; i < segments; i++) { const a = (i / segments) * TAU; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath();
  return s;
}
/** Kreisring als Shape */
export function ringShape(rOuter, rInner, segments = 48) {
  const s = circleShape(rOuter, 0, 0, segments);
  s.holes.push(circleShape(rInner, 0, 0, segments));
  return s;
}
/** Regelmäßiges Vieleck (Umkreisradius), z. B. Sechskant: polygonShape(6, s/√3) */
export function polygonShape(n, rCirc, rotDeg = 0) {
  const s = new Shape();
  for (let i = 0; i < n; i++) { const a = rotDeg * DEG + (i / n) * TAU; const x = Math.cos(a) * rCirc, y = Math.sin(a) * rCirc; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath();
  return s;
}
/** Sechskant über Schlüsselweite s */
export const hexShape = (s) => polygonShape(6, s / Math.sqrt(3), 30);
/** Langloch (Stadion) entlang X: Gesamtlänge len, Breite w, zentriert – auch als Loch verwendbar. */
export function slot(len, w, cx = 0, cy = 0, angleDeg = 0, segments = 12) {
  const r = w / 2, l = Math.max(0, len / 2 - r), ca = Math.cos(angleDeg * DEG), sa = Math.sin(angleDeg * DEG);
  const pts = [];
  for (let i = 0; i <= segments; i++) { const a = -Math.PI / 2 + (i / segments) * Math.PI; pts.push([l + Math.cos(a) * r, Math.sin(a) * r]); }
  for (let i = 0; i <= segments; i++) { const a = Math.PI / 2 + (i / segments) * Math.PI; pts.push([-l + Math.cos(a) * r, Math.sin(a) * r]); }
  return new Shape(pts.map(([x, y]) => new Vector2(cx + x * ca - y * sa, cy + x * sa + y * ca)));
}
/** Torx-/Hexalobular-Kontur, A = Außenmaß (z. B. T10 → 2.80) */
export function torxShape(A, segments = 72) {
  const ro = A / 2, ri = ro * 0.72, s = new Shape();
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * TAU;
    const k = Math.pow((1 + Math.cos(6 * a)) / 2, 0.6);
    const r = ri + (ro - ri) * k;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}
/**
 * Blechprofil: offene Mittellinie (Punkte mit optionalem Biegeradius) mit Dicke t als geschlossene Shape.
 */
export function thickPolyline(points, t, o = {}) {
  const c = expandCorners(points, false, o.quality ?? 1);
  const off = o.align === 'left' ? t / 2 : o.align === 'right' ? -t / 2 : 0;
  const L = [], R = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[Math.max(0, i - 1)], b = c[i], d = c[Math.min(c.length - 1, i + 1)];
    let n1 = null, n2 = null;
    if (i > 0) { const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; n1 = { x: -dy / l, y: dx / l }; }
    if (i < c.length - 1) { const dx = d.x - b.x, dy = d.y - b.y, l = Math.hypot(dx, dy) || 1; n2 = { x: -dy / l, y: dx / l }; }
    let n = n1 && n2 ? { x: n1.x + n2.x, y: n1.y + n2.y } : n1 || n2;
    const ln = Math.hypot(n.x, n.y) || 1; n = { x: n.x / ln, y: n.y / ln };
    const ref = n1 || n2, miter = 1 / Math.max(0.3, n.x * ref.x + n.y * ref.y);
    const hl = (t / 2) * miter;
    L.push(new Vector2(b.x + n.x * (hl + off), b.y + n.y * (hl + off)));
    R.push(new Vector2(b.x - n.x * (hl - off), b.y - n.y * (hl - off)));
  }
  return new Shape(L.concat(R.reverse()));
}

/**
 * Löcher in eine Shape stanzen.
 * pattern: Array von { at:[x,y], d } | Path  ODER  Raster { grid:[nx,ny], pitch:p|[px,py], d, center:[x,y], stagger, shape:'circle'|'hex'|'slot'|'square', w, h, clip:(x,y)=>bool }
 */
export function perforate(shape, pattern) {
  const list = Array.isArray(pattern) ? pattern : [pattern];
  for (const p of list) {
    if (p instanceof Path) { shape.holes.push(p); continue; }
    if (p.grid) {
      const [nx, ny] = p.grid, [px, py] = Array.isArray(p.pitch) ? p.pitch : [p.pitch, p.pitch];
      const [cx, cy] = p.center || [0, 0];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        let x = cx + (i - (nx - 1) / 2) * px; const y = cy + (j - (ny - 1) / 2) * py;
        if (p.stagger && j % 2) { if (i === nx - 1) continue; x += px / 2; }
        if (p.clip && !p.clip(x, y)) continue;
        shape.holes.push(holeAt(p, x, y));
      }
    } else shape.holes.push(holeAt(p, p.at[0], p.at[1]));
  }
  return shape;
}
function holeAt(p, x, y) {
  const d = p.d ?? (p.r ? p.r * 2 : 2);
  switch (p.shape) {
    case 'hex': { const s = polygonShape(6, d / 2, 30); return new Path(s.getPoints().map((q) => new Vector2(q.x + x, q.y + y))); }
    case 'slot': return slot(p.w ?? d * 2, p.h ?? d, x, y, p.angle ?? 0);
    case 'square': return roundedRectShape(p.w ?? d, p.h ?? d, p.r ?? 0, x, y);
    default: return circleShape(d / 2, x, y, p.segments ?? Math.max(12, Math.min(40, Math.round(d * 6))));
  }
}
export const holes = perforate;

// ---------------------------------------------------------------- Extrusion
/**
 * Shape entlang +Z (0..depth) extrudieren, Kontur maßhaltig, Kanten mit Fase/Radius `bevel` (mm).
 * @param {THREE.Shape|Array} shape  Shape oder Punktliste [[x,y,f],...]
 * @param {number} depth
 * @param {{bevel?:number, bevelSegments?:number, curveSegments?:number, center?:boolean, axis?:'z'|'y'}} o
 */
export function extrude(shape, depth, o = {}) {
  if (Array.isArray(shape)) shape = polyShape(shape);
  let bevel = o.bevel ?? Math.min(0.4, depth * 0.2);
  bevel = Math.min(bevel, depth * 0.45);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(1e-4, depth - 2 * bevel),
    bevelEnabled: bevel > 1e-4,
    bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
    bevelSegments: o.bevelSegments ?? 2,
    curveSegments: o.curveSegments ?? 16,
  });
  g.translate(0, 0, bevel > 1e-4 ? bevel : 0);
  if (o.center) g.translate(0, 0, -depth / 2);
  if (o.axis === 'y') g.rotateX(-Math.PI / 2);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/** Abgekantetes Blech: Mittellinie (XY, mit Biegeradien) × Dicke t × Breite width (entlang Z). */
export function bentSheet(points, t, width, o = {}) {
  return extrude(thickPolyline(points, t, o), width, { bevel: o.bevel ?? Math.min(0.15, t * 0.25), ...o });
}

// ---------------------------------------------------------------- Pfade, Rohre, Schläuche
/** Polylinie mit Biegeradien → THREE.CurvePath (Leitungsverlegung) */
export function route(points, bend = 10) {
  const P = points.map(v3);
  const path = new THREE.CurvePath();
  let cur = P[0].clone();
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    if (!(bend > 1e-6)) { if (cur.distanceTo(b) > 1e-6) path.add(new THREE.LineCurve3(cur.clone(), b.clone())); cur = b.clone(); continue; }
    const u = a.clone().sub(b), v = c.clone().sub(b);
    const lu = u.length(), lv = v.length(); u.normalize(); v.normalize();
    const phi = Math.acos(Math.max(-1, Math.min(1, u.dot(v))));
    if (phi > Math.PI - 1e-3 || lu < 1e-6 || lv < 1e-6) continue;
    let t = bend / Math.tan(phi / 2);
    t = Math.min(t, lu * (i === 1 ? 0.98 : 0.5), lv * (i === P.length - 2 ? 0.98 : 0.5));
    const p1 = b.clone().addScaledVector(u, t), p2 = b.clone().addScaledVector(v, t);
    if (cur.distanceTo(p1) > 1e-6) path.add(new THREE.LineCurve3(cur.clone(), p1));
    path.add(new THREE.QuadraticBezierCurve3(p1, b.clone(), p2));
    cur = p2;
  }
  path.add(new THREE.LineCurve3(cur, P[P.length - 1].clone()));
  return path;
}
/** Glatte Kurve durch Punkte (Catmull-Rom, zentripetal) */
export const curve = (points, closed = false) => new THREE.CatmullRomCurve3(points.map(v3), closed, 'centripetal');

function toCurve(path, o) {
  if (path instanceof THREE.Curve) return path;
  return o.bend != null ? route(path, o.bend) : curve(path, !!o.closed);
}

function pathFrames(path, o = {}) {
  const c = toCurve(path, o);
  const len = c.getLength();
  const step = Math.min(3, (o.bend ?? 6) * 0.4);
  const n = o.segments ?? Math.max(8, Math.min(1500, Math.ceil(len / Math.max(0.3, step))));
  const closed = !!o.closed;
  const frames = [];
  if (o.up) {
    const up = v3(o.up).normalize();
    for (let i = 0; i <= n; i++) {
      const t = i / n, T = c.getTangentAt(Math.min(t, 1));
      const Bv = up.clone().addScaledVector(T, -up.dot(T)).normalize();
      const Nv = new Vector3().crossVectors(Bv, T).normalize();
      frames.push({ o: c.getPointAt(Math.min(t, 1)), x: Nv, y: Bv, u: t, T });
    }
  } else {
    const fr = c.computeFrenetFrames(n, closed);
    for (let i = 0; i <= n; i++) frames.push({ o: c.getPointAt(Math.min(i / n, 1)), x: fr.normals[i].clone(), y: fr.binormals[i].clone(), u: i / n, T: fr.tangents[i].clone() });
  }
  if (closed) { frames[n] = { ...frames[0], u: 1 }; }
  return { frames, curve: c, length: len };
}
const circlePts = (r, n) => Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * TAU) * r, y: Math.sin((i / n) * TAU) * r }));

/**
 * Profil (geschlossen, [x,y,f]) entlang Pfad ziehen.
 * path: Punktliste [[x,y,z],..] oder THREE.Curve; o: { closed, bend, segments, up:[x,y,z] (fester Oben-Vektor), caps:true }
 */
export function sweep(profile, path, o = {}) {
  const { pts } = prepProfile(profile, true, o.quality ?? 1, o.orient !== false);
  const segs = profileSegments(pts, true, o.smoothAngle ?? 30);
  const { frames } = pathFrames(path, o);
  const B = new Builder();
  sweepCore(B, segs, frames);
  if (!o.closed && o.caps !== false) {
    const f0 = frames[0], f1 = frames[frames.length - 1];
    capAt(B, pts, f0, f0.T.clone().negate());
    capAt(B, pts, f1, f1.T.clone());
  }
  return B.build();
}

/** Massiver Rundstab/Draht entlang Pfad. o: { radial=16, bend, segments, caps=true, closed } */
export function tube(path, r, o = {}) {
  const radial = o.radial ?? 16;
  const segs = profileSegments(circlePts(r, radial), true, 60);
  const { frames } = pathFrames(path, o);
  const B = new Builder();
  sweepCore(B, segs, frames);
  if (!o.closed && o.caps !== false) {
    const pts = circlePts(r, radial);
    capAt(B, pts, frames[0], frames[0].T.clone().negate());
    capAt(B, pts, frames[frames.length - 1], frames[frames.length - 1].T.clone());
  }
  return B.build();
}

/** Hohlschlauch (Außen-/Innenwand + Stirnringe). o: { radial=20, bend, segments } */
export function hose(path, rOuter, rInner, o = {}) {
  const radial = o.radial ?? 20;
  const { frames } = pathFrames(path, o);
  const B = new Builder();
  sweepCore(B, profileSegments(circlePts(rOuter, radial), true, 60), frames);
  const inner = circlePts(rInner, radial).reverse();
  sweepCore(B, profileSegments(inner, true, 60), frames);
  if (!o.closed) {
    for (const [f, sgn] of [[frames[0], -1], [frames[frames.length - 1], 1]]) {
      const n = f.T.clone().multiplyScalar(sgn), base = B.count, P = new Vector3();
      for (let i = 0; i <= radial; i++) {
        const a = (i / radial) * TAU, c = Math.cos(a), s = Math.sin(a);
        P.copy(f.o).addScaledVector(f.x, c * rOuter).addScaledVector(f.y, s * rOuter); B.vert(P, n, i / radial, 1);
        P.copy(f.o).addScaledVector(f.x, c * rInner).addScaledVector(f.y, s * rInner); B.vert(P, n, i / radial, 0);
      }
      for (let i = 0; i < radial; i++) { const a = base + i * 2; B.triFix(a, a + 2, a + 1, n); B.triFix(a + 2, a + 3, a + 1, n); }
    }
  }
  return B.build();
}

/** Torus, Achse +Y (O-Ringe). R = Mittenradius, r = Schnurradius. */
export function torus(R, r, o = {}) {
  const g = new THREE.TorusGeometry(R, r, o.radial ?? 16, o.tubular ?? 48, (o.arc ?? 360) * DEG);
  g.rotateX(Math.PI / 2);
  return g;
}

// ---------------------------------------------------------------- Zahnrad
/**
 * Evolventen-Stirnrad. Achse +Z (0..width), Mittelpunkt im Ursprung.
 * o: { bore (Ø), boreFlat (Abflachung: Abstand Fläche–Mitte), pressureAngle=20, bevel, hub:{ d, length }, spokes:{ n, rIn, rOut, w }, axis:'z'|'y' }
 * Achsabstand zweier Räder: kit.gearCenterDistance(m, z1, z2)
 */
export function gear(teeth, module, width, o = {}) {
  const z = teeth, m = module, al = (o.pressureAngle ?? 20) * DEG;
  const rp = (m * z) / 2, rb = rp * Math.cos(al), ra = rp + m, rf = rp - 1.25 * m;
  const inv = (a) => Math.tan(a) - a;
  const psiP = Math.PI / (2 * z);
  const psi = (r) => psiP + inv(al) - inv(Math.acos(Math.min(1, rb / r)));
  const r0 = Math.max(rb, rf);
  let rTip = ra; while (psi(rTip) < 0.02 / z && rTip > rp) rTip -= 0.01 * m;
  const N = 6, pts = [];
  const pol = (r, a) => new Vector2(Math.cos(a) * r, Math.sin(a) * r);
  for (let k = 0; k < z; k++) {
    const c = (k / z) * TAU;
    if (rf < rb) pts.push(pol(rf, c - psi(r0)));
    for (let i = 0; i <= N; i++) { const r = r0 + ((rTip - r0) * i) / N; pts.push(pol(r, c - psi(r))); }
    pts.push(pol(rTip, c));
    for (let i = N; i >= 0; i--) { const r = r0 + ((rTip - r0) * i) / N; pts.push(pol(r, c + psi(r))); }
    if (rf < rb) pts.push(pol(rf, c + psi(r0)));
    const a1 = c + psi(r0), a2 = c + TAU / z - psi(r0);
    for (let i = 1; i < 3; i++) pts.push(pol(rf, a1 + ((a2 - a1) * i) / 3));
  }
  const shape = new Shape(pts);
  if (o.bore) {
    if (o.boreFlat) {
      const rB = o.bore / 2, f = Math.min(o.boreFlat, rB * 0.95), a = Math.acos(f / rB), h = new Path();
      for (let i = 0; i <= 32; i++) { const t = a + ((TAU - 2 * a) * i) / 32; i ? h.lineTo(Math.cos(t) * rB, Math.sin(t) * rB) : h.moveTo(Math.cos(t) * rB, Math.sin(t) * rB); }
      h.closePath(); shape.holes.push(h);
    } else shape.holes.push(circleShape(o.bore / 2, 0, 0, 40));
  }
  if (o.spokes) {
    const { n = 5, rIn = (o.bore || m * 3) * 0.9, rOut = rf - 2 * m, w = m * 2 } = o.spokes;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + (w / ((rIn + rOut) / 2)) / 2, a1 = ((i + 1) / n) * TAU - (w / ((rIn + rOut) / 2)) / 2;
      const h = [];
      for (let s = 0; s <= 10; s++) { const a = a0 + ((a1 - a0) * s) / 10; h.push([Math.cos(a) * rOut, Math.sin(a) * rOut]); }
      for (let s = 10; s >= 0; s--) { const a = a0 + ((a1 - a0) * s) / 10; h.push([Math.cos(a) * rIn, Math.sin(a) * rIn]); }
      shape.holes.push(new Path(h.map(([x, y]) => new Vector2(x, y))));
    }
  }
  let g = extrude(shape, width, { bevel: o.bevel ?? Math.min(0.15 * m, width * 0.1), curveSegments: 6 });
  if (o.hub) {
    const hd = o.hub.d ?? (o.bore || m * 3) * 2, hl = o.hub.length ?? width;
    const hubG = o.bore ? ring(hd / 2, o.bore / 2, hl + width * 0.5) : cylinder(hd / 2, hl + width * 0.5, { fillet: 0.3 });
    hubG.rotateX(Math.PI / 2); hubG.translate(0, 0, width * 0.5);
    g = mergeParts([g, hubG]);
  }
  if (o.axis === 'y') g.rotateX(-Math.PI / 2);
  g.userData.gear = { z, m, rp, rb, ra, rf };
  return g;
}
export const gearCenterDistance = (m, z1, z2) => (m * (z1 + z2)) / 2;

// ---------------------------------------------------------------- Feder
class HelixCurve extends THREE.Curve {
  constructor(R, table) { super(); this.R = R; this.table = table; }
  getPoint(t, target = new Vector3()) {
    const T = this.table, n = T.y.length - 1, f = Math.min(n, Math.max(0, t * n)), i = Math.min(n - 1, Math.floor(f)), w = f - i;
    const y = T.y[i] * (1 - w) + T.y[i + 1] * w;
    const th = t * T.theta;
    return target.set(Math.cos(th) * this.R, y, Math.sin(th) * this.R);
  }
}
/**
 * Schraubendruckfeder, Achse +Y von 0..length. Endwindungen angelegt (closedEnds).
 * @param {number} dOuter Außen-Ø @param {number} dWire Draht-Ø @param {number} length ungespannte Länge @param {number} turns federnde Windungen
 */
export function spring(dOuter, dWire, length, turns, o = {}) {
  const endT = o.closedEnds === false ? 0 : 1;
  const total = turns + 2 * endT;
  let pa = (length - dWire * (1 + 2 * endT)) / turns;
  if (pa < dWire * 1.05) pa = dWire * 1.05;
  const S = 600, ys = [0];
  const pitchAt = (tau) => {
    const s = (x) => Math.min(1, Math.max(0, x));
    const blend = s((tau - endT + 0.15) / 0.3) * s((total - endT + 0.15 - tau) / 0.3);
    return dWire + (pa - dWire) * blend;
  };
  for (let i = 1; i <= S; i++) { const tau = (i / S) * total; ys.push(ys[i - 1] + pitchAt(tau) * (total / S)); }
  const yMax = ys[S], span = length - dWire;
  const table = { y: ys.map((y) => dWire / 2 + (y / yMax) * span), theta: total * TAU };
  const c = new HelixCurve((dOuter - dWire) / 2, table);
  const g = tube(c, dWire / 2, { radial: o.radial ?? 10, segments: Math.ceil(total * (o.segmentsPerTurn ?? 28)) });
  g.userData.spring = { dOuter, dWire, length, turns };
  return g;
}

// ---------------------------------------------------------------- Gewinde
/**
 * Metrisches Außen-/Innengewinde mit echten Helix-Flanken. Achse +Y, 0..length.
 * o: { internal=false, segments=24, chamferStart=true (y=0), chamferEnd=true (y=L), tip=0 (Spitzenlänge für Blechschrauben), caps=true }
 */
export function thread(dMajor, pitch, length, o = {}) {
  const p = pitch, R = dMajor / 2, N = o.segments ?? 24, internal = !!o.internal;
  const h = internal ? 0.5413 * p : 0.6134 * p;
  const rMaj = R, rMin = R - h;
  const keys = [[0, rMaj], [p / 8, rMaj], [(7 * p) / 16, rMin], [(11 * p) / 16, rMin]];
  const rows = [];
  for (let n = -2; n <= Math.ceil(length / p) + 1; n++) for (const k of keys) rows.push([n * p + k[0], k[1]]);
  const cs = o.chamferStart !== false, ce = o.chamferEnd !== false, tip = o.tip || 0;
  const rLim = (y) => {
    let lim = Infinity;
    if (internal) return lim;
    if (tip > 0) lim = Math.min(lim, rMin * 0.3 + (y / tip) * (rMaj - rMin * 0.3));
    else if (cs) lim = Math.min(lim, rMin * 0.97 + y);
    if (ce) lim = Math.min(lim, rMin * 0.97 + (length - y));
    return lim;
  };
  const rLow = (y) => {
    if (!internal) return 0;
    let lim = 0;
    if (cs) lim = Math.max(lim, rMaj + 0.3 * p - y);
    if (ce) lim = Math.max(lim, rMaj + 0.3 * p - (length - y));
    return lim;
  };
  const pos = [], uv = [], idx = [];
  const cols = N + 1;
  for (let i = 0; i < rows.length; i++) for (let j = 0; j <= N; j++) {
    const th = (j / N) * TAU;
    const y = Math.min(length, Math.max(0, rows[i][0] + (p * j) / N));
    const r = Math.max(rLow(y), Math.min(rows[i][1], rLim(y)));
    pos.push(Math.sin(th) * r, y, Math.cos(th) * r);
    uv.push(j / N, y / length);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < N; j++) {
    const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
    if (internal) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  let g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Naht glätten: (i, N) ≙ (i+4, 0)
  const nr = g.attributes.normal;
  for (let i = 0; i + 4 < rows.length; i++) {
    const a = i * cols + N, b = (i + 4) * cols;
    const x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1;
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  if (!internal && o.caps !== false) {
    const r0 = tip > 0 ? rMin * 0.3 : cs ? rMin * 0.97 : rMaj;
    const r1 = ce ? rMin * 0.97 : rMaj;
    const c0 = lathe([[0, 0], [r0 + 1e-3, 0]], { segments: N, closed: false });
    const c1 = lathe([[r1 + 1e-3, length], [0, length]], { segments: N, closed: false });
    g = mergeParts([g, c0, c1]);
  }
  g.userData.thread = { dMajor, pitch, length, rMin, internal };
  return g;
}

// ---------------------------------------------------------------- Rändel
/**
 * Rändel-Zylinder (Achse +Y, 0..length). o: { pitch=0.8, depth, type:'diamond'|'straight', angle=30 }
 */
export function knurl(d, length, o = {}) {
  const pitch = o.pitch ?? 0.8, depth = o.depth ?? pitch * 0.32, R = d / 2;
  const teeth = Math.max(6, Math.round((Math.PI * d) / pitch));
  const cols = teeth * 4, rowsN = Math.max(4, Math.ceil(length / (pitch / 4)));
  const diamond = (o.type ?? 'diamond') === 'diamond';
  const k = Math.tan((o.angle ?? 30) * DEG) * (teeth / (Math.PI * d));
  const tri = (s) => 1 - Math.abs(2 * (s - Math.floor(s)) - 1);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rowsN; i++) for (let j = 0; j <= cols; j++) {
    const y = (i / rowsN) * length, th = (j / cols) * TAU, s = (j / cols) * teeth;
    const gr = diamond ? Math.max(tri(s + y * k), tri(s - y * k)) : tri(s);
    let r = R - depth * gr;
    r = Math.min(r, R - depth + Math.min(y, length - y));
    pos.push(Math.sin(th) * r, y, Math.cos(th) * r); uv.push(j / cols, y / length);
  }
  for (let i = 0; i < rowsN; i++) for (let j = 0; j < cols; j++) {
    const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, dd = c + 1;
    idx.push(a, b, c, b, dd, c);
  }
  let g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const rc = R - depth + 1e-3;
  g = mergeParts([g, lathe([[0, 0], [rc, 0]], { segments: 48 }), lathe([[rc, length], [0, length]], { segments: 48 })]);
  return g;
}

// ---------------------------------------------------------------- Zusammenführen / Transformieren
/** Geometrie-Transformation backen: { pos, rot(deg), scale } – Spiegelung (det<0) dreht Winding. */
export function xform(geo, t = {}) {
  const m = matrixFrom(t);
  geo.applyMatrix4(m);
  if (m.determinant() < 0) flipWinding(geo);
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  return geo;
}
function flipWinding(geo) {
  if (geo.index) { const a = geo.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } geo.index.needsUpdate = true; }
  else {
    for (const name of Object.keys(geo.attributes)) {
      const at = geo.attributes[name], s = at.itemSize, arr = at.array;
      for (let i = 0; i < at.count; i += 3) for (let c = 0; c < s; c++) { const t = arr[(i + 1) * s + c]; arr[(i + 1) * s + c] = arr[(i + 2) * s + c]; arr[(i + 2) * s + c] = t; }
      at.needsUpdate = true;
    }
  }
}

/**
 * Mehrere Geometrien zu einer indizierten Geometrie zusammenfassen.
 * items: BufferGeometry | Mesh (mit Transform) | { geo, pos, rot, scale }
 */
export function mergeParts(items) {
  const pos = [], nor = [], uv = [], idx = [];
  let off = 0;
  for (const it of items.flat()) {
    if (!it) continue;
    let g, m = null;
    if (it.isBufferGeometry) g = it;
    else if (it.isMesh) { it.updateMatrix(); g = it.geometry; m = it.matrix; }
    else { g = it.geo; m = matrixFrom(it); }
    g = g.clone();
    if (m) { g.applyMatrix4(m); if (m.determinant() < 0) flipWinding(g); }
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off);
    else for (let i = 0; i < P.count; i++) idx.push(i + off);
    off += P.count;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  out.setIndex(off > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

/**
 * Spiegeln an Ebene axis = 0 ('x' | 'y' | 'z').
 * BufferGeometry → neue gespiegelte Geometrie (Winding korrigiert). Object3D → Gruppe mit negativer Skalierung (Klon, teilt Geometrie).
 */
export function mirror(target, axis = 'x') {
  const s = { x: [-1, 1, 1], y: [1, -1, 1], z: [1, 1, -1] }[axis];
  if (target.isBufferGeometry) return xform(target.clone(), { scale: s });
  const g = new THREE.Group();
  g.add(target.clone());
  g.scale.set(...s);
  return g;
}

/**
 * InstancedMesh aus Geometrie/Mesh und Transform-Liste [{ pos, rot(deg), scale } | Matrix4].
 */
export function instance(src, transforms, material) {
  const geo = src.isMesh ? src.geometry : src;
  const m = material || (src.isMesh ? src.material : new THREE.MeshStandardMaterial());
  const im = new THREE.InstancedMesh(geo, m, transforms.length);
  transforms.forEach((t, i) => im.setMatrixAt(i, matrixFrom(t)));
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingBox(); im.computeBoundingSphere();
  return im;
}

// ---------------------------------------------------------------- Messen
/** Volumen (mm³) einer geschlossenen Geometrie (Spat-Methode). */
export function volume(geo) {
  const P = geo.attributes.position; if (!P) return 0;
  const I = geo.index; let v = 0;
  const n = I ? I.count : P.count;
  for (let i = 0; i < n; i += 3) {
    const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
    const ax = P.getX(a), ay = P.getY(a), az = P.getZ(a), bx = P.getX(b), by = P.getY(b), bz = P.getZ(b), cx = P.getX(c), cy = P.getY(c), cz = P.getZ(c);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return Math.abs(v / 6);
}

/** Orientierung: Matrix/Quaternion, die +Y auf dir dreht (für achsbezogene Teile). */
export function alignY(dir) {
  const d = v3(dir).normalize();
  return new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d);
}

export { matrixFrom, DEG, Builder };

/** Sammelobjekt laut Spezifikation: import { kit } from '../core/kit.js' */
export const kit = {
  roundedBox, box, lathe, rectLathe, cylinder, ring, extrude, bentSheet,
  roundedRectShape, polyShape, circleShape, ringShape, polygonShape, hexShape, slot, torxShape, thickPolyline,
  perforate, holes, expandCorners,
  route, curve, sweep, tube, hose, torus,
  gear, gearCenterDistance, spring, thread, knurl,
  mergeParts, mirror, instance, xform, volume, alignY, matrixFrom, DEG,
};
export default kit;
