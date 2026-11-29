// Systembaugruppen, die einen echten Vollautomaten vervollständigen:
// Bedienfeld mit Tastplatine & Drehgeber, Dampf-/Heißwasser-Ventilblock mit Dampflanze & Cappuccinatore,
// Sensorik (Drucksensor, Tank-Reed & Schwimmer, Schale-voll-Schwimmer, Schalen-Kontakte, Trester-Mikroschalter,
// Servicetür-Schalter, Bohnen-Hall-Sensor, unterer Endschalter), Rückschlagventil, Drosselblende, Crema-Ventil,
// Brühgruppen-Stirnradstufe mit Abstreifer, Pulverklappe, Pulverschacht, Mahlgrad-Stellmotor mit Zahnriemen,
// Mahlgrad-Wählrad, Wasserfilter-Patrone, Tassenwärmer, Klixon am Kaffee-Thermoblock und Netzkabel.
// Alle Koordinaten sind Weltkoordinaten der Maschine (machine/internal liegen im Ursprung).
export function addSystemDetail({ THREE, machine, internal }) {
  if (!THREE || !machine?.isObject3D || !internal?.isObject3D) {
    throw new TypeError('THREE, machine und internal werden benötigt.');
  }

  const V = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));
  const UP = new THREE.Vector3(0, 1, 0);

  // Drei Zonen mit eigenen Materialien, damit sie unabhängig ein-/ausgeblendet werden können
  const ext = new THREE.Group();      // Gehäuseteile außen (blenden mit der Hülle aus)
  const controls = new THREE.Group(); // Bedienelemente (bleiben im Röntgenmodus bedienbar)
  const fixed = new THREE.Group();    // freiliegende Teile (Dampflanze, Kabel, Tank-Innenleben)
  const inner = new THREE.Group();    // Innenleben (nur Schnitt/Röntgen)
  ext.name = 'Systemteile außen';
  controls.name = 'Bedienelemente';
  fixed.name = 'Freiliegende Systemteile';
  inner.name = 'Systemteile innen';
  machine.add(ext, controls, fixed);
  internal.add(inner);

  function palette() {
    const list = [];
    const m = (color, metalness, roughness, extra = {}) => {
      const material = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
      material.userData.base = material.opacity;
      material.userData.alpha = Boolean(extra.transparent);
      list.push(material);
      return material;
    };
    return {
      list,
      m,
      steel: m(0xaeb8b3, 0.86, 0.24),
      chrome: m(0xe2e6e4, 0.96, 0.1),
      darkSteel: m(0x3a4341, 0.7, 0.38),
      brass: m(0xc29752, 0.78, 0.27),
      nickel: m(0xcecfc5, 0.86, 0.2),
      black: m(0x161b1c, 0.12, 0.48),
      dark: m(0x252d2b, 0.34, 0.36),
      rubber: m(0x1d2223, 0.02, 0.8),
      red: m(0xb0402f, 0.06, 0.42),
      pom: m(0xe4e5dc, 0.04, 0.38),
      cream: m(0xe1dfd2, 0.12, 0.42),
      fr4: m(0x1f4b36, 0.1, 0.5),
      gold: m(0xd7b45a, 0.9, 0.2),
      copper: m(0xb86634, 0.82, 0.25),
      blue: m(0x2f6f9c, 0.08, 0.4),
      white: m(0xeeeee8, 0.05, 0.35),
      wireRed: m(0xa83e31, 0.06, 0.46),
      wireBlack: m(0x1d2122, 0.06, 0.5),
      wireBlue: m(0x2c6184, 0.06, 0.46),
      wireGrey: m(0x757d7a, 0.06, 0.48),
      wireYellow: m(0xd6be42, 0.06, 0.48),
      clear: m(0xdff0ee, 0.04, 0.12, { transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide }),
      smoke: m(0x8d8f88, 0.05, 0.2, { transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }),
      ptfe: m(0xefede4, 0.02, 0.3, { transparent: true, opacity: 0.72 }),
    };
  }
  const PE = palette();
  const PC = palette();
  const PF = palette();
  const PI = palette();

  // ── Geometrie-Helfer ────────────────────────────────────────────────────
  function mesh(parent, geometry, material, pos = [0, 0, 0], shadow = true) {
    const o = new THREE.Mesh(geometry, material);
    o.position.copy(V(pos));
    o.castShadow = shadow;
    o.receiveShadow = shadow;
    parent.add(o);
    return o;
  }
  const box = (parent, size, pos, material) => mesh(parent, new THREE.BoxGeometry(...size), material, pos);
  const cyl = (parent, r1, r2, h, pos, material, seg = 24) =>
    mesh(parent, new THREE.CylinderGeometry(r1, r2, h, seg), material, pos);
  function rod(parent, from, to, radius, material, seg = 18) {
    const a = V(from);
    const b = V(to);
    const dir = b.clone().sub(a);
    const o = mesh(parent, new THREE.CylinderGeometry(radius, radius, Math.max(0.0005, dir.length()), seg), material);
    o.position.copy(a.lerp(b, 0.5));
    o.quaternion.setFromUnitVectors(UP, dir.normalize());
    return o;
  }
  function tube(parent, points, radius, material, seg = 40, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map(V), closed, 'centripetal', 0.4);
    const o = mesh(parent, new THREE.TubeGeometry(curve, seg, radius, 10, closed), material);
    o.userData.curve = curve;
    return o;
  }
  const zDisc = (parent, r, h, pos, material, seg = 32) => {
    const o = cyl(parent, r, r, h, pos, material, seg);
    o.rotation.x = Math.PI / 2;
    return o;
  };
  const xDisc = (parent, r, h, pos, material, seg = 32) => {
    const o = cyl(parent, r, r, h, pos, material, seg);
    o.rotation.z = Math.PI / 2;
    return o;
  };
  function torus(parent, r, t, pos, material, axis = 'z') {
    const o = mesh(parent, new THREE.TorusGeometry(r, t, 8, 40), material, pos, false);
    if (axis === 'y') o.rotation.x = Math.PI / 2;
    if (axis === 'x') o.rotation.y = Math.PI / 2;
    return o;
  }
  function indicator(parent, geometry, pos, color = 0x39c08e) {
    const material = new THREE.MeshStandardMaterial({
      color: 0x2a3330, metalness: 0.1, roughness: 0.3, emissive: color, emissiveIntensity: 0,
    });
    material.userData.base = 1;
    material.userData.on = color;
    const o = mesh(parent, geometry, material, pos, false);
    return { mesh: o, material };
  }
  function setIndicator(ind, on, color) {
    const c = color ?? ind.material.userData.on;
    ind.material.color.setHex(on ? c : 0x2a3330);
    ind.material.emissive.setHex(c);
    ind.material.emissiveIntensity = on ? 0.95 : 0;
  }

  // Zahnrad als extrudierte Kontur, Achse = Y
  function gearGeometry(radius, teeth, thickness) {
    const shape = new THREE.Shape();
    const root = radius * 0.88;
    for (let i = 0; i < teeth; i += 1) {
      const a0 = (i / teeth) * Math.PI * 2;
      const step = (Math.PI * 2) / teeth;
      const pts = [
        [root, a0], [radius, a0 + step * 0.18], [radius, a0 + step * 0.46], [root, a0 + step * 0.64],
      ];
      pts.forEach(([r, a], j) => {
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0 && j === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      });
    }
    shape.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, radius * 0.18, 0, Math.PI * 2, true);
    shape.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -thickness / 2, 0);
    g.computeVertexNormals();
    return g;
  }

  // Konvexe Hülle zweier Kreise (Zahnriemen-Verlauf) in der XZ-Ebene
  function beltCurve(c1, r1, c2, r2, y) {
    const pts = [];
    for (const [c, r] of [[c1, r1], [c2, r2]]) {
      for (let i = 0; i < 72; i += 1) {
        const a = (i / 72) * Math.PI * 2;
        pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]);
      }
    }
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (const p of pts) {
      while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (const p of [...pts].reverse()) {
      while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop();
      upper.push(p);
    }
    const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
    // Lange Trume zwischen den Kreisen gleichmäßig unterteilen
    const dense = [];
    for (let i = 0; i < hull.length; i += 1) {
      const a = hull[i];
      const b = hull[(i + 1) % hull.length];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.04));
      for (let k = 0; k < n; k += 1) {
        dense.push(new THREE.Vector3(a[0] + ((b[0] - a[0]) * k) / n, y, a[1] + ((b[1] - a[1]) * k) / n));
      }
    }
    return new THREE.CatmullRomCurve3(dense, true, 'catmullrom', 0.1);
  }

  // ── Canvas-Texturen (Symbole & Beschriftungen) ──────────────────────────
  function canvasTexture(w, h, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  function drawIcon(c, kind) {
    c.clearRect(0, 0, 128, 128);
    c.strokeStyle = '#eef2ee';
    c.fillStyle = '#eef2ee';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    if (kind === 'power') {
      c.arc(64, 68, 34, -Math.PI * 0.32, Math.PI * 1.32);
      c.moveTo(64, 20);
      c.lineTo(64, 64);
    } else if (kind === 'cup') {
      c.moveTo(30, 52); c.lineTo(36, 96); c.lineTo(84, 96); c.lineTo(90, 52); c.closePath();
      c.moveTo(90, 60); c.quadraticCurveTo(110, 62, 104, 78); c.quadraticCurveTo(100, 88, 87, 86);
      c.moveTo(48, 40); c.quadraticCurveTo(42, 30, 50, 22);
      c.moveTo(70, 40); c.quadraticCurveTo(64, 30, 72, 22);
    } else if (kind === 'steam') {
      for (const x of [38, 64, 90]) {
        c.moveTo(x, 104);
        c.bezierCurveTo(x - 16, 84, x + 16, 64, x, 44);
        c.bezierCurveTo(x - 10, 34, x + 6, 26, x, 18);
      }
    } else if (kind === 'drop') {
      c.moveTo(64, 16);
      c.bezierCurveTo(64, 16, 30, 62, 30, 80);
      c.arc(64, 80, 34, Math.PI, 0, true);
      c.bezierCurveTo(98, 62, 64, 16, 64, 16);
    } else if (kind === 'rinse') {
      c.arc(64, 64, 36, Math.PI * 0.2, Math.PI * 1.75);
      c.moveTo(100, 30); c.lineTo(98, 52); c.lineTo(76, 48);
    } else if (kind === 'powder') {
      c.moveTo(28, 40); c.lineTo(100, 40); c.lineTo(72, 76); c.lineTo(72, 104); c.lineTo(56, 104); c.lineTo(56, 76); c.closePath();
      c.moveTo(46, 26); c.lineTo(46, 26.1); c.moveTo(64, 22); c.lineTo(64, 22.1); c.moveTo(82, 26); c.lineTo(82, 26.1);
    }
    c.stroke();
  }
  function label(parent, text, pos, w = 0.22, h = 0.045, color = '#c9d2cc', palette = PC) {
    const tex = canvasTexture(256, 52, (c) => {
      c.fillStyle = color;
      c.font = '600 30px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 128, 28);
    });
    const material = palette.m(0xffffff, 0, 0.6, { map: tex, transparent: true, depthWrite: false });
    return mesh(parent, new THREE.PlaneGeometry(w, h), material, pos, false);
  }

  const clickables = [];
  const buttons = {};

  // ── 1. BEDIENFELD: 6 Tasten mit LED-Ring, Drehgeber, Tastplatine ─────────
  const FRONT = 1.235;
  const buttonSpecs = [
    { action: 'power', icon: 'power', text: 'EIN/AUS', x: -1.12, y: 3.64, color: 0x39c08e },
    { action: 'brew', icon: 'cup', text: 'KAFFEE', x: -0.86, y: 3.64, color: 0xd97b38 },
    { action: 'steam', icon: 'steam', text: 'DAMPF', x: -1.12, y: 3.34, color: 0xe2e6e8 },
    { action: 'hotwater', icon: 'drop', text: 'WASSER', x: -0.86, y: 3.34, color: 0x4da8d6 },
    { action: 'rinse', icon: 'rinse', text: 'SPÜLEN', x: 0.66, y: 3.64, color: 0x4da8d6 },
    { action: 'powder', icon: 'powder', text: 'PULVER', x: 0.66, y: 3.34, color: 0xe2b04a },
  ];
  for (const spec of buttonSpecs) {
    torus(controls, 0.085, 0.012, [spec.x, spec.y, FRONT + 0.004], PC.chrome);
    const ring = indicator(controls, new THREE.TorusGeometry(0.073, 0.006, 8, 40), [spec.x, spec.y, FRONT + 0.008], spec.color);
    const cap = new THREE.Group();
    cap.position.set(spec.x, spec.y, 0);
    controls.add(cap);
    const capMesh = zDisc(cap, 0.064, 0.035, [0, 0, FRONT + 0.02], PC.dark, 40);
    const iconMaterial = PC.m(0xffffff, 0, 0.5, {
      map: canvasTexture(128, 128, (c) => drawIcon(c, spec.icon)), transparent: true, depthWrite: false,
    });
    const icon = mesh(cap, new THREE.PlaneGeometry(0.085, 0.085), iconMaterial, [0, 0, FRONT + 0.0385], false);
    label(controls, spec.text, [spec.x, spec.y - 0.118, FRONT + 0.002]);
    for (const o of [capMesh, icon]) {
      o.userData.action = spec.action;
      clickables.push(o);
    }
    buttons[spec.action] = { cap, ring, pressedAt: -1e9, spec };
  }

  // Drehgeber (Zielmenge) am vorhandenen Drehknopf: Rändelung + Zeiger
  const dial = new THREE.Group();
  dial.position.set(1.05, 3.49, 1.28);
  controls.add(dial);
  const knurl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.014, 0.085), PC.darkSteel, 40);
  const knurlDummy = new THREE.Object3D();
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    knurlDummy.position.set(Math.cos(a) * 0.182, Math.sin(a) * 0.182, 0);
    knurlDummy.rotation.set(0, 0, a);
    knurlDummy.updateMatrix();
    knurl.setMatrixAt(i, knurlDummy.matrix);
  }
  knurl.instanceMatrix.needsUpdate = true;
  dial.add(knurl);
  const dialPointer = new THREE.Group();
  dial.add(dialPointer);
  box(dialPointer, [0.014, 0.075, 0.006], [0, 0.05, 0.073], PC.white);
  const dialHit = zDisc(dial, 0.185, 0.12, [0, 0, 0.02], PC.m(0, 0, 1, { transparent: true, opacity: 0, depthWrite: false }));
  dialHit.userData.action = 'dial';
  clickables.push(dialHit);
  for (const [i, v] of [20, 40, 60, 80, 100, 120].entries()) {
    const a = Math.PI * 1.25 - (i / 5) * Math.PI * 1.5;
    label(controls, String(v), [1.05 + Math.cos(a) * 0.245, 3.49 + Math.sin(a) * 0.245, FRONT + 0.002], 0.08, 0.03, '#9fb0a6');
  }

  // Tastplatine hinter der Frontblende mit Tact-Schaltern und Drehgeber-Gehäuse
  box(inner, [2.45, 0.64, 0.018], [-0.025, 3.48, 1.065], PI.fr4);
  for (const spec of buttonSpecs) {
    box(inner, [0.06, 0.06, 0.012], [spec.x, spec.y, 1.079], PI.black);
    zDisc(inner, 0.018, 0.008, [spec.x, spec.y, 1.087], PI.steel, 16);
    box(inner, [0.022, 0.012, 0.006], [spec.x + 0.05, spec.y + 0.05, 1.077], PI.white); // SMD-LED
  }
  box(inner, [0.13, 0.13, 0.05], [1.05, 3.49, 1.05], PI.darkSteel);
  zDisc(inner, 0.03, 0.06, [1.05, 3.49, 1.1], PI.steel, 18);
  for (let i = 0; i < 5; i += 1) box(inner, [0.012, 0.04, 0.012], [1.0 + i * 0.025, 3.405, 1.07], PI.gold);
  box(inner, [0.2, 0.05, 0.03], [1.12, 3.24, 1.065], PI.white); // Steckverbinder Tastplatine

  // ── 2. DAMPF-/HEISSWASSER-VENTILBLOCK & DAMPFLANZE ───────────────────────
  const manifold = [-0.78, 3.25, 0.88];
  box(inner, [0.34, 0.1, 0.12], manifold, PI.brass);
  box(inner, [0.4, 0.02, 0.14], [-0.78, 3.19, 0.88], PI.steel);
  rod(inner, [-0.95, 3.25, 0.88], [-1.0, 3.25, 0.88], 0.03, PI.brass, 6);
  rod(inner, [-0.78, 3.25, 0.94], [-0.78, 3.25, 1.0], 0.026, PI.brass, 6);
  const valveIndicators = {};
  for (const [key, x] of [['steam', -0.87], ['hot', -0.69]]) {
    rod(inner, [x, 3.3, 0.88], [x, 3.5, 0.88], 0.028, PI.steel);
    box(inner, [0.12, 0.13, 0.12], [x, 3.385, 0.88], PI.black);
    rod(inner, [x, 3.45, 0.88], [x, 3.47, 0.88], 0.036, PI.brass, 6);
    valveIndicators[key] = indicator(inner, new THREE.CylinderGeometry(0.026, 0.026, 0.012, 20), [x, 3.481, 0.88], key === 'steam' ? 0xe8eef0 : 0x4da8d6);
    for (const dz of [-0.03, 0.03]) box(inner, [0.02, 0.03, 0.012], [x + 0.065, 3.4, 0.88 + dz], PI.brass);
  }
  tube(inner, [[-0.78, 3.25, 1.0], [-0.74, 3.2, 1.1], [-0.66, 3.12, 1.2], [-0.62, 3.07, 1.29]], 0.026, PI.ptfe, 24);

  // Dampflanze mit Kugelgelenk, Isoliergriff und Cappuccinatore (freiliegend)
  cyl(fixed, 0.075, 0.075, 0.03, [-0.62, 3.1, 1.32], PF.chrome, 32);
  cyl(fixed, 0.055, 0.055, 0.06, [-0.62, 3.045, 1.32], PF.chrome, 6);
  mesh(fixed, new THREE.SphereGeometry(0.045, 24, 16), PF.chrome, [-0.62, 3.0, 1.32]);
  const wandCurve = new THREE.CatmullRomCurve3([
    [-0.62, 3.0, 1.32], [-0.625, 2.7, 1.37], [-0.645, 2.25, 1.46], [-0.675, 1.8, 1.55], [-0.69, 1.6, 1.59],
  ].map(V));
  mesh(fixed, new THREE.TubeGeometry(wandCurve, 48, 0.021, 14, false), PF.chrome);
  const segment = (from, to, n = 12) => Array.from({ length: n + 1 }, (_, i) => wandCurve.getPointAt(from + ((to - from) * i) / n));
  mesh(fixed, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(segment(0.05, 0.32)), 24, 0.04, 16, false), PF.rubber);
  for (const t of [0.05, 0.32]) {
    const p = wandCurve.getPointAt(t);
    const ring = torus(fixed, 0.04, 0.008, p, PF.chrome);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), wandCurve.getTangentAt(t));
  }
  mesh(fixed, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(segment(0.78, 0.995)), 16, 0.056, 20, false), PF.black);
  const airHole = wandCurve.getPointAt(0.84);
  mesh(fixed, new THREE.SphereGeometry(0.018, 12, 8), PF.chrome, [airHole.x + 0.05, airHole.y, airHole.z + 0.01]);
  const wandTip = wandCurve.getPointAt(1);
  cyl(fixed, 0.03, 0.022, 0.03, [wandTip.x, wandTip.y - 0.005, wandTip.z], PF.chrome, 16);

  const steamTexture = canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(248,248,244,0.6)');
    g.addColorStop(0.55, 'rgba(240,242,238,0.2)');
    g.addColorStop(1, 'rgba(240,242,238,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const wandSteam = Array.from({ length: 16 }, (_, i) => {
    const material = new THREE.SpriteMaterial({ map: steamTexture, transparent: true, opacity: 0, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    fixed.add(sprite);
    return { sprite, material, offset: i / 16 };
  });
  const hotStreamMat = new THREE.MeshStandardMaterial({
    color: 0xbfe6ef, metalness: 0.05, roughness: 0.08, transparent: true, opacity: 0.62, depthWrite: false,
  });
  const hotStream = cyl(fixed, 0.018, 0.014, 1, [wandTip.x, (wandTip.y + 0.83) / 2, wandTip.z], hotStreamMat, 12);
  hotStream.scale.y = wandTip.y - 0.83;
  hotStream.visible = false;

  // ── 3. BRÜHGRUPPE: Stirnradstufe, Abstreifer, unterer Endschalter, Crema-Ventil
  const spindleGear = mesh(inner, gearGeometry(0.135, 30, 0.032), PI.pom, [0.52, 2.875, 0.58]);
  rod(inner, [0.52, 2.84, 0.58], [0.52, 2.91, 0.58], 0.032, PI.steel, 16);
  const pinion = mesh(inner, gearGeometry(0.105, 23, 0.036), PI.brass, [0.7, 2.875, 0.42]);
  rod(inner, [0.7, 2.1, 0.42], [0.7, 2.93, 0.42], 0.018, PI.steel, 14);
  for (const y of [2.2, 2.81]) box(inner, [0.075, 0.045, 0.075], [0.7, y, 0.42], PI.pom);
  const scraper = new THREE.Group();
  scraper.position.set(0.7, 2.13, 0.42);
  inner.add(scraper);
  cyl(scraper, 0.035, 0.035, 0.05, [0, 0, 0], PI.darkSteel, 16);
  box(scraper, [0.55, 0.03, 0.026], [0.275, 0, 0], PI.steel);
  box(scraper, [0.03, 0.07, 0.16], [0.54, -0.005, 0], PI.steel);
  box(scraper, [0.012, 0.075, 0.165], [0.558, -0.005, 0], PI.red);
  box(inner, [0.08, 0.045, 0.045], [0.63, 2.02, 0.58], PI.dark);
  box(inner, [0.06, 0.008, 0.018], [0.57, 2.04, 0.58], PI.steel);
  // Crema-Ventil am Brühkammer-Auslass (federbelastet, öffnet ab ~1,2 bar)
  rod(inner, [0.52, 2.05, 0.78], [0.52, 2.04, 1.03], 0.022, PI.steel, 14);
  rod(inner, [0.52, 2.04, 1.03], [0.52, 2.04, 1.14], 0.042, PI.brass, 20);
  rod(inner, [0.52, 2.04, 1.055], [0.52, 2.04, 1.085], 0.06, PI.brass, 6);
  rod(inner, [0.52, 2.04, 1.14], [0.52, 2.04, 1.16], 0.03, PI.nickel, 16);
  torus(inner, 0.042, 0.008, [0.52, 2.04, 1.035], PI.red);
  const cremaSpring = [];
  for (let i = 0; i <= 60; i += 1) {
    const f = i / 60;
    const a = f * Math.PI * 12;
    cremaSpring.push([0.52 + Math.cos(a) * 0.03, 2.04 + Math.sin(a) * 0.03, 1.09 + f * 0.05]);
  }
  tube(inner, cremaSpring, 0.004, PI.steel, 80);
  // Mehl-Auffangschale unter der Brühgruppe
  box(inner, [0.5, 0.06, 0.3], [-0.15, 0.8, 0.42], PI.smoke);
  box(inner, [0.5, 0.012, 0.3], [-0.15, 0.772, 0.42], PI.dark);

  // ── 4. MAHLWERK: Hall-Sensor, Mahlgrad-Stellmotor, Zahnriemen, Pulverklappe
  xDisc(inner, 0.05, 0.02, [0.115, 3.48, -0.32], PI.darkSteel, 20);
  box(inner, [0.012, 0.1, 0.1], [0.145, 3.48, -0.32], PI.fr4);
  box(inner, [0.03, 0.03, 0.06], [0.16, 3.42, -0.32], PI.white);
  const hallLed = indicator(inner, new THREE.BoxGeometry(0.006, 0.014, 0.02), [0.152, 3.51, -0.3], 0xe2b04a);

  box(inner, [0.16, 0.14, 0.16], [0.2, 3.86, 0.7], PI.dark);
  for (const y of [3.785, 3.935]) box(inner, [0.165, 0.012, 0.165], [0.2, y, 0.7], PI.steel);
  rod(inner, [0.2, 3.68, 0.7], [0.2, 3.79, 0.7], 0.01, PI.steel, 10);
  const stepperPulley = new THREE.Group();
  stepperPulley.position.set(0.2, 3.7, 0.7);
  inner.add(stepperPulley);
  mesh(stepperPulley, gearGeometry(0.05, 20, 0.036), PI.nickel);
  cyl(stepperPulley, 0.062, 0.062, 0.006, [0, 0.021, 0], PI.nickel, 24);
  cyl(stepperPulley, 0.062, 0.062, 0.006, [0, -0.021, 0], PI.nickel, 24);
  mesh(inner, new THREE.TubeGeometry(beltCurve([-0.55, -0.16], 0.347, [0.2, 0.7], 0.058, 3.69), 240, 0.011, 6, true), PI.rubber);
  box(inner, [0.07, 0.03, 0.05], [0.2, 3.86, 0.8], PI.white); // 4-poliger Stepper-Stecker
  // Drehgeber unter dem Mahlgrad-Wählrad
  box(inner, [0.16, 0.01, 0.16], [0.2, 4.02, 0.7], PI.fr4);
  box(inner, [0.1, 0.06, 0.1], [0.2, 4.06, 0.7], PI.darkSteel);
  rod(inner, [0.2, 4.09, 0.7], [0.2, 4.29, 0.7], 0.014, PI.steel, 10);

  // Pulverklappe am Ende der Mahlgutrutsche
  const chuteEnd = new THREE.Vector3(0.52, 2.69, 0.74);
  const chuteDir = new THREE.Vector3(0.3, -0.17, 0.18).normalize();
  const flapMount = new THREE.Group();
  flapMount.position.copy(chuteEnd);
  flapMount.quaternion.setFromUnitVectors(UP, chuteDir);
  inner.add(flapMount);
  torus(flapMount, 0.118, 0.012, [0, 0, 0], PI.darkSteel, 'y');
  const flapHinge = new THREE.Group();
  flapHinge.position.set(0, 0.006, 0.112);
  flapMount.add(flapHinge);
  cyl(flapHinge, 0.108, 0.108, 0.01, [0, 0, -0.112], PI.steel, 32);
  xDisc(flapHinge, 0.012, 0.08, [0, 0, 0], PI.steel, 10);

  // Pulverschacht: Deckel außen, Trichter innen bis zur Brühkammer
  box(ext, [0.36, 0.03, 0.32], [0.75, 4.29, 0.55], PE.dark);
  const powderLid = new THREE.Group();
  powderLid.position.set(0.75, 4.312, 0.4);
  controls.add(powderLid);
  const lidMesh = box(powderLid, [0.32, 0.02, 0.28], [0, 0, 0.14], PC.cream);
  box(powderLid, [0.12, 0.012, 0.03], [0, 0.012, 0.265], PC.dark);
  const lidIcon = mesh(powderLid, new THREE.PlaneGeometry(0.14, 0.14), PC.m(0x26332e, 0, 0.6, {
    map: canvasTexture(128, 128, (c) => {
      drawIcon(c, 'powder');
    }), transparent: true, depthWrite: false,
  }), [0, 0.0115, 0.13], false);
  lidIcon.rotation.x = -Math.PI / 2;
  for (const o of [lidMesh, lidIcon]) {
    o.userData.action = 'powder';
    clickables.push(o);
  }
  cyl(inner, 0.13, 0.05, 0.22, [0.75, 4.15, 0.55], PI.smoke, 32);
  tube(inner, [[0.75, 4.04, 0.55], [0.7, 3.55, 0.6], [0.6, 3.05, 0.68], [0.53, 2.8, 0.72]], 0.045, PI.smoke, 40);

  // Mahlgrad-Wählrad oben (Eingabe → Drehgeber → Steuerung → Stellmotor)
  const scaleTex = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#20282a';
    c.beginPath();
    c.arc(128, 128, 126, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#d8ddd6';
    c.font = '600 24px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 1; i <= 9; i += 1) {
      const a = -Math.PI * 1.25 + ((i - 1) / 8) * Math.PI * 1.5;
      c.fillText(String(i), 128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
    }
  });
  const scaleDisc = cyl(ext, 0.125, 0.125, 0.008, [0.2, 4.284, 0.7], PE.dark, 40);
  const scaleFace = mesh(ext, new THREE.CircleGeometry(0.125, 40), PE.m(0xffffff, 0, 0.6, { map: scaleTex }), [0.2, 4.289, 0.7], false);
  scaleFace.rotation.x = -Math.PI / 2;
  scaleDisc.receiveShadow = true;
  const grindKnob = new THREE.Group();
  grindKnob.position.set(0.2, 4.29, 0.7);
  controls.add(grindKnob);
  const knobBody = cyl(grindKnob, 0.07, 0.075, 0.06, [0, 0.03, 0], PC.dark, 32);
  const knobFin = box(grindKnob, [0.022, 0.045, 0.13], [0, 0.075, 0], PC.dark);
  box(grindKnob, [0.008, 0.004, 0.05], [0, 0.099, -0.045], PC.white);
  for (const o of [knobBody, knobFin]) {
    o.userData.action = 'grind';
    clickables.push(o);
  }

  // ── 5. HYDRAULIK-ERGÄNZUNGEN ─────────────────────────────────────────────
  // Drucksensor (0–16 bar, Edelstahl-Membran) am OPV-T-Stück
  rod(inner, [0.6, 1.62, 0.8], [0.6, 1.7, 0.8], 0.02, PI.brass, 14);
  cyl(inner, 0.042, 0.042, 0.03, [0.6, 1.715, 0.8], PI.brass, 6);
  cyl(inner, 0.045, 0.045, 0.12, [0.6, 1.79, 0.8], PI.steel, 24);
  torus(inner, 0.046, 0.006, [0.6, 1.79, 0.8], PI.blue, 'y');
  cyl(inner, 0.032, 0.032, 0.04, [0.6, 1.87, 0.8], PI.black, 16);
  // Rückschlagventil in Leitung D hinter dem Pumpenkopf
  const cvA = new THREE.Vector3(0.72, 1.46, 1.2);
  const cvB = new THREE.Vector3(0.64, 1.57, 1.1);
  const cvDir = cvB.clone().sub(cvA).normalize();
  const cvMid = cvA.clone().lerp(cvB, 0.5);
  rod(inner, cvMid.clone().addScaledVector(cvDir, -0.07), cvMid.clone().addScaledVector(cvDir, 0.07), 0.048, PI.brass, 20);
  for (const s of [-0.075, 0.075]) rod(inner, cvMid.clone().addScaledVector(cvDir, s - 0.012), cvMid.clone().addScaledVector(cvDir, s + 0.012), 0.058, PI.brass, 6);
  rod(inner, cvMid.clone().addScaledVector(cvDir, -0.02), cvMid.clone().addScaledVector(cvDir, 0.03), 0.05, PI.red, 3);
  // Drosselblende (Gicleur 0,7 mm) im Flowmeter-Auslass
  cyl(inner, 0.042, 0.042, 0.02, [1.06, 1.565, 0.72], PI.brass, 20);
  torus(inner, 0.043, 0.004, [1.06, 1.575, 0.72], PI.red, 'y');
  // Klixon-Sicherheitsthermostat (145 °C) an der Rückseite des Kaffee-Thermoblocks
  box(inner, [0.2, 0.05, 0.02], [-0.55, 2.25, 0.17], PI.steel);
  zDisc(inner, 0.065, 0.035, [-0.55, 2.25, 0.15], PI.white, 28);
  zDisc(inner, 0.058, 0.012, [-0.55, 2.25, 0.128], PI.steel, 28);
  for (const dx of [-0.035, 0.035]) box(inner, [0.018, 0.05, 0.006], [-0.55 + dx, 2.31, 0.135], PI.brass);
  tube(inner, [[-0.585, 2.335, 0.135], [-0.9, 2.45, 0.3], [-0.95, 2.82, 0.8], [-0.74, 2.9, 0.96]], 0.011, PI.wireRed, 40);
  tube(inner, [[-0.515, 2.335, 0.135], [-0.86, 2.47, 0.32], [-0.9, 2.84, 0.82], [-0.72, 2.9, 0.968]], 0.011, PI.wireRed, 40);

  // ── 6. WASSERTANK: Griff, Filterpatrone, Schwimmer mit Magnet, Reed-Kontakt
  tube(ext, [[1.58, 3.655, -0.62], [1.58, 3.78, -0.5], [1.58, 3.81, -0.16], [1.58, 3.78, 0.18], [1.58, 3.655, 0.3]], 0.03, PE.dark, 40);
  cyl(fixed, 0.105, 0.105, 0.62, [1.6, 1.42, 0.32], PF.white, 32);
  for (let i = 0; i < 6; i += 1) torus(fixed, 0.106, 0.006, [1.6, 1.16 + i * 0.1, 0.32], PF.blue, 'y');
  cyl(fixed, 0.09, 0.105, 0.06, [1.6, 1.76, 0.32], PF.blue, 32);
  cyl(fixed, 0.03, 0.03, 0.04, [1.6, 1.81, 0.32], PF.blue, 16);
  cyl(fixed, 0.11, 0.11, 0.03, [1.6, 1.1, 0.32], PF.pom, 32);
  cyl(fixed, 0.06, 0.06, 1.85, [1.6, 2.0, -0.75], PF.clear, 20);
  const tankFloat = new THREE.Group();
  fixed.add(tankFloat);
  cyl(tankFloat, 0.045, 0.045, 0.09, [0, 0, 0], PF.red, 24);
  cyl(tankFloat, 0.028, 0.028, 0.03, [0, 0, 0], PF.darkSteel, 16);
  tankFloat.position.set(1.6, 1.2, -0.75);
  box(inner, [0.05, 0.12, 0.16], [1.31, 1.22, -0.75], PI.dark);
  rod(inner, [1.33, 1.22, -0.81], [1.33, 1.22, -0.69], 0.012, PI.clear, 12);
  rod(inner, [1.33, 1.22, -0.79], [1.33, 1.22, -0.71], 0.004, PI.gold, 6);
  const reedLed = indicator(inner, new THREE.SphereGeometry(0.012, 10, 8), [1.335, 1.27, -0.75], 0xe05a47);

  // ── 7. ABTROPFSCHALE: Schale-voll-Schwimmer & Einsetz-Kontakte ───────────
  torus(ext, 0.044, 0.008, [1.02, 0.832, 1.8], PE.chrome, 'y');
  const trayFloat = new THREE.Group();
  fixed.add(trayFloat);
  cyl(trayFloat, 0.034, 0.034, 0.09, [0, 0, 0], PF.red, 20);
  cyl(trayFloat, 0.036, 0.036, 0.012, [0, 0.05, 0], PF.white, 20);
  trayFloat.position.set(1.02, 0.78, 1.8);
  box(inner, [0.16, 0.06, 0.06], [-0.55, 0.7, 0.885], PI.dark);
  for (const dx of [-0.04, 0.04]) {
    rod(inner, [-0.55 + dx, 0.7, 0.915], [-0.55 + dx, 0.7, 0.945], 0.008, PI.gold, 10);
    box(inner, [0.03, 0.04, 0.005], [-0.55 + dx, 0.7, 0.95], PI.gold);
  }

  // ── 8. TRESTER-MIKROSCHALTER, SERVICETÜR-SCHALTER, LECKAGE bereits vorhanden
  box(inner, [0.1, 0.05, 0.06], [0.34, 1.08, -0.47], PI.black);
  const tresterLever = box(inner, [0.11, 0.006, 0.02], [0.33, 1.11, -0.44], PI.steel);
  tresterLever.rotation.z = 0.12;
  xDisc(inner, 0.01, 0.018, [0.28, 1.115, -0.425], PI.pom, 12);
  const tresterLed = indicator(inner, new THREE.SphereGeometry(0.011, 10, 8), [0.39, 1.11, -0.47], 0xe05a47);

  box(inner, [0.06, 0.1, 0.06], [-1.46, 2.95, -0.27], PI.black);
  const doorPlunger = rod(inner, [-1.49, 2.95, -0.27], [-1.53, 2.95, -0.27], 0.011, PI.steel, 10);
  const doorLed = indicator(inner, new THREE.SphereGeometry(0.011, 10, 8), [-1.43, 3.01, -0.27], 0xe05a47);

  // ── 9. TASSENWÄRMER oben (Edelstahlplatte + Heizfolie) ───────────────────
  box(ext, [1.1, 0.012, 0.85], [0.65, 4.288, -0.72], PE.steel);
  for (let i = 0; i < 8; i += 1) rod(ext, [0.12, 4.3, -1.08 + i * 0.1], [1.18, 4.3, -1.08 + i * 0.1], 0.008, PE.chrome, 8);
  const warmerFoilMat = PI.m(0xc9962c, 0.14, 0.32, { emissive: 0xa33a10, emissiveIntensity: 0 });
  box(inner, [1.0, 0.006, 0.75], [0.65, 4.262, -0.72], warmerFoilMat);
  box(inner, [0.04, 0.008, 0.04], [0.65, 4.268, -0.72], PI.black);

  // ── 10. ZUSATZ-STECKVERBINDER J7/J8 & SENSOR-/AKTORKABEL ─────────────────
  const J7 = [1.21, 2.16, 0.07];
  const J8 = [1.21, 2.34, 0.07];
  box(inner, [0.07, 0.07, 0.2], J7, PI.white);
  box(inner, [0.07, 0.07, 0.16], J8, PI.black);
  const cables = [
    [PI.wireGrey, [J7, [1.18, 2.0, 0.35], [0.95, 1.95, 0.75], [0.62, 1.9, 0.8]]], // Drucksensor
    [PI.wireBlack, [J7, [1.24, 1.9, -0.2], [1.3, 1.4, -0.6], [1.31, 1.29, -0.75]]], // Tank-Reed
    [PI.wireGrey, [J7, [1.18, 1.6, 0.3], [0.9, 1.0, 0.6], [-0.3, 0.76, 0.8], [-0.55, 0.72, 0.86]]], // Schalen-Kontakte
    [PI.wireBlack, [J7, [1.18, 1.7, 0.0], [0.9, 1.12, -0.4], [0.4, 1.08, -0.5]]], // Trester-Schalter
    [PI.wireYellow, [J7, [1.15, 2.9, 0.1], [0.4, 3.55, -0.1], [-1.0, 3.5, -0.25], [-1.43, 3.0, -0.27]]], // Türschalter
    [PI.wireRed, [J7, [1.15, 2.95, 0.0], [0.6, 3.4, -0.25], [0.16, 3.44, -0.32]]], // Hall-Sensor
    [PI.wireYellow, [J7, [1.1, 2.06, 0.4], [0.67, 2.02, 0.58]]], // unterer Endschalter
    [PI.wireGrey, [J7, [1.22, 2.6, 0.4], [1.18, 3.15, 0.95], [1.12, 3.24, 1.05]]], // Tastplatine
    [PI.wireBlack, [J7, [1.15, 3.0, 0.3], [0.5, 3.9, 0.6], [0.24, 4.02, 0.7]]], // Wählrad-Drehgeber
    [PI.wireRed, [J8, [1.15, 3.1, 0.3], [0.2, 3.6, 0.7], [-0.6, 3.55, 0.9], [-0.78, 3.46, 0.94]]], // Dampfventile
    [PI.wireBlue, [J8, [1.15, 3.2, -0.2], [0.9, 4.0, -0.6], [0.7, 4.26, -0.72]]], // Tassenwärmer
    [PI.wireBlack, [J8, [1.12, 3.0, 0.4], [0.4, 3.75, 0.75], [0.22, 3.86, 0.8]]], // Mahlgrad-Stepper
  ];
  for (const [material, pts] of cables) tube(inner, pts, 0.008, material, 40);

  // ── 11. NETZKABEL mit Kaltgerätestecker (C13) und Schutzkontaktstecker ───
  box(fixed, [0.36, 0.22, 0.16], [-0.28, 1.63, -1.5], PF.black);
  for (let i = 0; i < 4; i += 1) box(fixed, [0.37, 0.012, 0.012], [-0.28, 1.56 + i * 0.045, -1.582], PF.dark);
  rod(fixed, [-0.28, 1.63, -1.58], [-0.28, 1.63, -1.7], 0.05, PF.black, 16);
  tube(fixed, [[-0.28, 1.63, -1.69], [-0.28, 1.52, -1.86], [-0.25, 0.9, -1.96], [-0.1, 0.22, -2.06], [0.4, 0.19, -2.5], [1.3, 0.19, -2.9]], 0.03, PF.black, 80);
  const plug = new THREE.Group();
  plug.position.set(1.42, 0.25, -2.95);
  plug.rotation.y = -0.42;
  fixed.add(plug);
  box(plug, [0.2, 0.13, 0.26], [0, 0, 0], PF.black);
  for (const dx of [-0.05, 0.05]) rod(plug, [dx, 0, 0.13], [dx, 0, 0.22], 0.012, PF.nickel, 12);
  box(plug, [0.2, 0.02, 0.02], [0, 0.07, 0.11], PF.nickel);

  // ── Ansichtssteuerung ────────────────────────────────────────────────────
  function fade(group, palettes, opacity) {
    for (const p of palettes) for (const material of p.list) {
      const base = material.userData.base ?? 1;
      const value = base * opacity;
      const alpha = material.userData.alpha;
      if (material.transparent !== (alpha || value < 0.999)) material.needsUpdate = true;
      material.transparent = alpha || value < 0.999;
      material.opacity = value;
      material.depthWrite = !alpha && value >= 0.999;
    }
    group.visible = opacity > 0.005;
  }

  function setView(cut, amount = 0, macro = false) {
    const t = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    const shell = (1 - (macro ? Math.max(t, 0.96) : t)) ** 1.6;
    fade(ext, [PE], cut ? 0 : shell);
    fade(controls, [PC], macro && t > 0 ? 0.2 : Math.max(0.68, (1 - t) ** 1.6));
    fade(fixed, [PF], 1);
  }

  // ── Zustand & Animation ──────────────────────────────────────────────────
  let current = {};
  let lastSignature = '';
  let shownGrind = 5;
  let pulleyAngle = 0;
  let gearAngle = 0;
  let lastFrame = performance.now();

  function press(action) {
    if (buttons[action]) buttons[action].pressedAt = performance.now();
  }

  function update(state = {}) {
    current = state;
    const s = state.sensors || {};
    const mode = state.mode || 'brew';
    const active = Boolean(state.active);
    const powered = state.powered !== false;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.008);

    setIndicator(buttons.power.ring, powered, powered ? 0x39c08e : 0x2a3330);
    for (const key of ['brew', 'steam', 'hotwater', 'rinse']) {
      const ring = buttons[key].ring;
      const running = active && mode === key;
      setIndicator(ring, powered && (running || !active));
      ring.material.emissiveIntensity = !powered ? 0 : running ? 0.6 + 0.5 * pulse : 0.28;
    }
    setIndicator(buttons.powder.ring, powered && Boolean(state.powder));

    const target = Number(state.target) || 40;
    dialPointer.rotation.z = Math.PI * 0.75 - ((target - 20) / 100) * Math.PI * 1.5;

    setIndicator(valveIndicators.steam, Boolean(state.steamValveOpen));
    setIndicator(valveIndicators.hot, Boolean(state.hotValveOpen));
    setIndicator(reedLed, Boolean(s.tankLow));
    setIndicator(tresterLed, Boolean(s.tresterFull));
    setIndicator(doorLed, Boolean(state.doorOpen));
    setIndicator(hallLed, Boolean(state.actuators?.grinder));
    doorPlunger.position.x = state.doorOpen ? -1.535 : -1.51;

    const tankFill = THREE.MathUtils.clamp((Number(state.tank) || 0) / 1250, 0, 1);
    tankFloat.position.y = THREE.MathUtils.clamp(1.08 + 1.9 * tankFill - 0.03, 1.13, 2.86);
    const trayFill = THREE.MathUtils.clamp((Number(state.trayWater) || 0) / (Number(state.trayCapacity) || 450), 0, 1);
    trayFloat.position.y = 0.775 + 0.095 * trayFill;

    const grind = Number(state.grind) || 5;
    grindKnob.rotation.y = -(-Math.PI * 1.25 + ((grind - 1) / 8) * Math.PI * 1.5) - Math.PI / 2;
    powderLid.rotation.x = state.powder ? -1.05 : 0;
    warmerFoilMat.emissiveIntensity = powered ? 0.12 : 0;

    const signature = [
      powered, mode, active, state.powder, target, grind, state.steamValveOpen, state.hotValveOpen,
      s.tankLow, s.trayFull, s.tresterFull, state.doorOpen, Math.round(tankFill * 60), Math.round(trayFill * 40),
    ].join('|');
    const changed = signature !== lastSignature;
    lastSignature = signature;
    return changed;
  }

  function animate(now = performance.now()) {
    const dt = Math.min(0.08, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    let busy = false;

    for (const b of Object.values(buttons)) {
      const age = (now - b.pressedAt) / 1000;
      const depth = age < 0.22 ? Math.sin((age / 0.22) * Math.PI) * 0.012 : 0;
      b.cap.position.z = -depth;
      busy ||= age < 0.25;
    }
    for (const key of ['brew', 'steam', 'hotwater', 'rinse']) {
      if (current.active && (current.mode || 'brew') === key) busy = true;
    }

    // Mahlgrad-Stellmotor fährt dem eingestellten Wert nach (Zahnriemen 347:58)
    const grind = Number(current.grind) || 5;
    const diff = grind - shownGrind;
    if (Math.abs(diff) > 0.002) {
      const stepSize = Math.sign(diff) * Math.min(Math.abs(diff), dt * 3.2);
      shownGrind += stepSize;
      pulleyAngle -= stepSize * 0.28 * (0.347 / 0.058);
      busy = true;
    }
    stepperPulley.rotation.y = pulleyAngle;

    const phase = String(current.phase || '');
    const elapsed = Number(current.phaseElapsed) || 0;
    if (phase === 'Pressen' || phase === 'Auswurf') {
      gearAngle += dt * 9;
      busy = true;
    }
    spindleGear.rotation.y = gearAngle;
    pinion.rotation.y = -gearAngle * (0.135 / 0.105);
    const eject = phase === 'Auswurf' ? THREE.MathUtils.clamp(elapsed / 1.1, 0, 1) : 0;
    scraper.rotation.y = -2.25 * Math.sin(Math.PI * eject);
    flapHinge.rotation.x = phase === 'Mahlen' ? -1.1 : 0;

    const steaming = Boolean(current.steamValveOpen);
    const hotFlow = Boolean(current.hotValveOpen);
    hotStream.visible = hotFlow;
    if (hotFlow) {
      hotStreamMat.opacity = 0.5 + 0.12 * Math.sin(now * 0.02);
      busy = true;
    }
    const clock = now * 0.001;
    for (const p of wandSteam) {
      p.sprite.visible = steaming;
      if (!steaming) continue;
      const age = (clock * 1.4 + p.offset) % 1;
      p.sprite.position.set(
        wandTip.x + Math.sin(age * 7 + p.offset * 20) * (0.03 + age * 0.22),
        wandTip.y - 0.04 - age * 0.35 + age * age * 0.9,
        wandTip.z + Math.cos(age * 5 + p.offset * 13) * (0.03 + age * 0.18)
      );
      const size = 0.08 + age * 0.42;
      p.sprite.scale.set(size, size, 1);
      p.material.opacity = Math.sin(age * Math.PI) * 0.55;
    }
    busy ||= steaming;
    return busy;
  }

  setView(false, 0, false);
  return { update, animate, setView, press, clickables };
}
