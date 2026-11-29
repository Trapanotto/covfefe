// Leistungs- und Steuerplatine (2-Zonen HV 230 V AC / LV 5-24 V DC) mit Isolationsschlitzen,
// Kühlkörper-TRIAC, Schaltnetzteil, QFP-48 Mikrocontroller, 6 Live-Status-LEDs und vollständigem Kabelbaum.
export function addControllerDetail({ THREE, internal, anchors = {} }) {
  if (!THREE || !internal?.isObject3D) {
    throw new TypeError('THREE und eine Innenraum-Group werden benötigt.');
  }

  const root = new THREE.Group();
  root.name = 'control-board-assembly';
  // Lokales +X -> Welt -Z, lokales +Y -> Welt +Y, lokales +Z -> Welt +X (zur Tankseite hin)
  const BOARD_ORIGIN = new THREE.Vector3(1.125, 2.46, -0.35);
  root.position.copy(BOARD_ORIGIN);
  root.rotation.y = Math.PI / 2;
  internal.add(root);

  const toWorld = (lx, ly, lz) => new THREE.Vector3(
    BOARD_ORIGIN.x + lz,
    BOARD_ORIGIN.y + ly,
    BOARD_ORIGIN.z - lx
  );

  const mat = (color, metalness = 0.15, roughness = 0.35, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

  const copper = mat(0xc78f47, 0.78, 0.25);
  const solder = mat(0xa8b0a8, 0.85, 0.21);
  const aluminum = mat(0xb8c0bd, 0.88, 0.24);
  const darkSink = mat(0x28302e, 0.65, 0.36);
  const viaDark = mat(0x11251f, 0.20, 0.44);
  const chipBody = mat(0x181c1e, 0.22, 0.30);
  const chipTop = mat(0x2d3334, 0.16, 0.38);
  const ceramic = mat(0xd8cfb8, 0.08, 0.32);
  const capSleeve = mat(0x2b4156, 0.28, 0.28);
  const x2Blue = mat(0x2a5c8a, 0.10, 0.34);
  const movRed = mat(0xa33e32, 0.08, 0.38);
  const kaptonYellow = mat(0xc9962c, 0.14, 0.32);
  const optoWhite = mat(0xe6e4dc, 0.05, 0.35);
  const relayBlue = mat(0x1e4f68, 0.10, 0.32);
  const connectorWhite = mat(0xe3e1d6, 0.08, 0.40);
  const connectorBlack = mat(0x222826, 0.14, 0.40);
  const connectorKey = mat(0xb8bdb4, 0.78, 0.24);
  const spacerMat = mat(0x7c8580, 0.84, 0.24);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9ecea, metalness: 0.05, roughness: 0.1,
    transparent: true, opacity: 0.45, depthWrite: false,
  });

  // Kabelfarben
  const wireBrown = mat(0x6b3d24, 0.06, 0.48);
  const wireRed = mat(0xa83e31, 0.06, 0.46);
  const wireBlue = mat(0x2c6184, 0.06, 0.46);
  const wireOrange = mat(0xc97434, 0.06, 0.46);
  const wireCream = mat(0xd8cfb2, 0.06, 0.46);
  const wireGrey = mat(0x757d7a, 0.06, 0.48);
  const wireBlack = mat(0x1d2122, 0.06, 0.50);
  const wireEarth = mat(0x5b8e43, 0.06, 0.50);
  const wireYellow = mat(0xd6be42, 0.06, 0.48);
  const ribbonMat = mat(0x9ca3a0, 0.05, 0.54);
  const tieMat = mat(0x1c2120, 0.05, 0.60);

  // 1. HOCHAUFLÖSENDE 2-ZONEN-LEITERPLATTE (1024x1536)
  const boardWidth = 0.94;
  const boardHeight = 1.32;
  const bw = 1024;
  const bh = 1536;
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = bw;
  boardCanvas.height = bh;
  const ctx = boardCanvas.getContext('2d');

  // Lötstopplack FR-4 Dunkelgrün
  ctx.fillStyle = '#153b2f';
  ctx.fillRect(0, 0, bw, bh);

  // Kupfer-Massefläche (Copper Pour) in der LV-Zone (links, x < 515)
  ctx.fillStyle = 'rgba(29, 76, 60, 0.85)';
  ctx.fillRect(36, 48, 468, bh - 96);

  // HV-Zonen-Abgrenzung (rechts, x > 550) mit Warn-Schraffur am Rand
  ctx.strokeStyle = 'rgba(232, 189, 86, 0.72)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(558, 48, 430, bh - 96);
  ctx.setLineDash([]);

  // Gefräste Isolationsschlitze (Luft-/Kriechstrecken zwischen 230V HV und 5-24V LV)
  ctx.fillStyle = '#091713';
  for (const [sy, sh] of [[180, 260], [510, 310], [890, 290]]) {
    ctx.beginPath();
    ctx.roundRect(520, sy, 22, sh, 10);
    ctx.fill();
    ctx.strokeStyle = '#d4c38e';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Realistische 45-Grad-Leiterbahnen
  const traces = [
    // LV-Logik-Busse (links)
    [[140, 220], [140, 360], [220, 440], [220, 560]],
    [[165, 220], [165, 345], [245, 425], [245, 560]],
    [[190, 220], [190, 330], [270, 410], [270, 560]],
    [[100, 620], [180, 620], [230, 670], [320, 670]],
    [[100, 645], [170, 645], [220, 695], [320, 695]],
    [[240, 820], [240, 960], [190, 1010], [190, 1260]],
    [[275, 820], [275, 975], [235, 1015], [235, 1260]],
    [[310, 820], [310, 990], [280, 1020], [280, 1260]],
    [[120, 920], [190, 920], [230, 880], [420, 880]],
    // Optokoppler-Brücken über die Isolationsbarriere
    [[440, 500], [500, 500], [560, 500], [630, 500]],
    [[440, 600], [500, 600], [560, 600], [630, 600]],
    // Breite HV-Leistungsbahnen (rechts)
    [[880, 1260], [880, 1040], [810, 970], [810, 640]],
    [[790, 1260], [790, 1080], [720, 1010], [720, 640]],
    [[880, 230], [880, 420], [790, 510], [790, 600]],
    [[640, 1250], [640, 1040], [680, 1000], [680, 760]],
  ];

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traces.forEach((pts, idx) => {
    const isPower = idx >= 11;
    ctx.strokeStyle = isPower ? 'rgba(205, 148, 72, 0.85)' : 'rgba(179, 132, 65, 0.74)';
    ctx.lineWidth = isPower ? 12 : 5;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();

    ctx.strokeStyle = 'rgba(240, 206, 134, 0.38)';
    ctx.lineWidth = isPower ? 3 : 1.5;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  });

  // Via-Stitching & Lötaugen
  for (let y = 120; y <= 1400; y += 110) {
    for (const x of [70, 470, 595, 955]) {
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fillStyle = '#cfa35e'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fillStyle = '#0c1f19'; ctx.fill();
    }
  }

  // Bestückungsdruck (Silkscreen)
  ctx.fillStyle = 'rgba(232, 238, 224, 0.92)';
  ctx.font = 'bold 26px ui-monospace, monospace';
  ctx.fillText('BRUEHWERK CTRL v2.4', 52, 92);
  ctx.font = '18px ui-monospace, monospace';
  ctx.fillText('LV 5V / 24V DC', 52, 122);
  ctx.fillStyle = '#f2c86b';
  ctx.fillText('! HV 230V AC 50Hz', 585, 92);
  ctx.font = '15px ui-monospace, monospace';
  ctx.fillText('CREEPAGE > 6.4 mm', 585, 118);

  ctx.fillStyle = '#e2e9d8';
  ctx.font = 'bold 16px ui-monospace, monospace';
  const labels = [
    [95, 178, 'J5 DISP'], [115, 480, 'J6 MOT'], [220, 610, 'U1 STM32'], [370, 560, 'Y1'],
    [130, 1225, 'J4 SENS'], [440, 1225, 'J3 PUMP/VLV'], [820, 1225, 'J1 MAINS'],
    [820, 210, 'J2 HEATER'], [720, 370, 'TR1 BTA16'], [735, 815, 'K1 24V'],
    [605, 855, 'T1 SMPS'], [900, 990, 'F1 T10A'], [820, 1085, 'MOV1'], [680, 1055, 'CX2'],
    [560, 485, 'IC1 MOC'], [560, 585, 'IC2 MOC'], [105, 760, 'PWR HEAT PUMP VLV GRD FLT'],
  ];
  for (const [x, y, txt] of labels) ctx.fillText(txt, x, y);

  const boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace = THREE.SRGBColorSpace;
  boardTex.anisotropy = 4;
  const boardBump = new THREE.CanvasTexture(boardCanvas);
  const boardMaterial = mat(0xffffff, 0.24, 0.34, {
    map: boardTex,
    bumpMap: boardBump,
    bumpScale: 0.0025,
    side: THREE.DoubleSide,
  });

  const boardShape = new THREE.Shape();
  const hw = boardWidth / 2;
  const hh = boardHeight / 2;
  const cr = 0.05;
  boardShape.moveTo(-hw + cr, -hh);
  boardShape.lineTo(hw - cr, -hh);
  boardShape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  boardShape.lineTo(hw, hh - cr);
  boardShape.quadraticCurveTo(hw, hh, hw - cr, hh);
  boardShape.lineTo(-hw + cr, hh);
  boardShape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  boardShape.lineTo(-hw, -hh + cr);
  boardShape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const boardMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(boardShape, {
      depth: 0.022, bevelEnabled: true, bevelSegments: 2, bevelThickness: 0.003, bevelSize: 0.004, curveSegments: 6,
    }),
    boardMaterial
  );
  const posAttr = boardMesh.geometry.attributes.position;
  const uvAttr = boardMesh.geometry.attributes.uv;
  for (let i = 0; i < uvAttr.count; i += 1) {
    uvAttr.setXY(i, posAttr.getX(i) / boardWidth + 0.5, posAttr.getY(i) / boardHeight + 0.5);
  }
  boardMesh.castShadow = boardMesh.receiveShadow = true;
  root.add(boardMesh);

  function block(size, pos, surface, parent = root) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), surface);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function cylZ(r, len, x, y, z, surface, segs = 24, parent = root) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segs), surface);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  // Abstandshalter (Messing/Stahl) auf der Rückseite zur Tragschiene
  for (const x of [-0.39, 0.39]) for (const y of [-0.57, 0.57]) {
    cylZ(0.024, 0.048, x, y, -0.016, spacerMat, 18);
    cylZ(0.012, 0.012, x, y, 0.028, solder, 12);
  }

  // 2. HOCHSPANNUNGS- & NETZTEILSTUFE (Rechte Platinenseite lx > 0)
  // Glassicherung F1 (T10A 250V) in vernickelten Sicherungsclips
  for (const dy of [-0.075, 0.075]) {
    block([0.042, 0.022, 0.052], [0.36, -0.18 + dy, 0.048], aluminum);
  }
  cylZ(0.020, 0.145, 0.36, -0.18, 0.055, glassMat, 16).rotation.x = 0;
  for (const dy of [-0.062, 0.062]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.026, 16), solder);
    cap.position.set(0.36, -0.18 + dy, 0.055);
    root.add(cap);
  }

  // Varistor MOV1 (rote Scheibe) & X2-Entstörkondensator (blauer Quader)
  const mov = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.022, 24), movRed);
  mov.rotation.z = Math.PI / 2;
  mov.position.set(0.28, -0.28, 0.070);
  root.add(mov);
  block([0.11, 0.065, 0.088], [0.16, -0.27, 0.068], x2Blue);

  // Ringkern-Entstördrossel (Toroid mit Kupferwicklung)
  const toroid = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.020, 12, 24), copper);
  toroid.position.set(0.34, -0.02, 0.068);
  root.add(toroid);

  // Schaltnetzteil-Trafo T1 (gelbes Kapton-Tape + Ferritkern)
  block([0.125, 0.135, 0.095], [0.15, -0.06, 0.072], darkSink);
  block([0.095, 0.095, 0.105], [0.15, -0.06, 0.075], kaptonYellow);

  // 24V Relais K1 (Mahlwerk/Brühgruppen-Antrieb)
  block([0.105, 0.14, 0.105], [0.29, 0.08, 0.076], relayBlue);

  // Heizungs-TRIAC BTA16 auf geripptem Aluminium-Strangkühlkörper
  const heatsink = new THREE.Group();
  heatsink.position.set(0.24, 0.34, 0.082);
  root.add(heatsink);
  block([0.21, 0.17, 0.024], [0, 0, -0.04], aluminum, heatsink);
  for (let i = -3; i <= 3; i += 1) {
    block([0.014, 0.165, 0.085], [i * 0.028, 0, 0.015], aluminum, heatsink);
  }
  // TO-220 TRIAC-Gehäuse am Kühlkörper verschraubt
  block([0.068, 0.075, 0.028], [0, -0.02, -0.062], chipBody, heatsink);
  cylZ(0.012, 0.014, 0, 0.02, -0.065, solder, 12, heatsink);
  for (const dx of [-0.02, 0, 0.02]) block([0.008, 0.05, 0.008], [dx, -0.075, -0.055], solder, heatsink);

  // Optotriacs IC1, IC2 (weiße DIP-6 Isolationsbrücken)
  for (const y of [0.22, 0.11]) {
    block([0.095, 0.068, 0.036], [0.02, y, 0.042], optoWhite);
    for (const dy of [-0.022, 0, 0.022]) {
      block([0.115, 0.008, 0.010], [0.02, y + dy, 0.028], solder);
    }
  }

  // Zwei Radial-Elkos (400V HV-Elko & 35V Sekundär-Elko) mit Sicherheitskreuz
  for (const [x, y, h, r] of [[0.14, 0.12, 0.125, 0.052], [-0.08, -0.19, 0.115, 0.048]]) {
    cylZ(r, h, x, y, 0.022 + h / 2, capSleeve, 28);
    cylZ(r * 0.90, 0.010, x, y, 0.027 + h, aluminum, 28);
    block([r * 0.65, 0.003, 0.002], [x, y, 0.034 + h], darkSink);
    block([0.003, r * 0.65, 0.002], [x, y, 0.034 + h], darkSink);
  }

  // 3. LOGIKSTUFE (Linke Platinenseite lx < 0)
  // QFP-48 Mikrocontroller U1 mit echten Gull-Wing-Pins
  block([0.23, 0.23, 0.048], [-0.21, 0.13, 0.050], chipBody);
  block([0.19, 0.19, 0.004], [-0.21, 0.13, 0.076], chipTop);
  cylZ(0.010, 0.004, -0.14, 0.20, 0.078, solder, 12); // Pin-1-Punkt
  const pins = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 8; i += 1) {
    const offset = -0.088 + i * 0.025;
    pins.push([-0.34, 0.13 + offset, 0.034, 0.026, 0.010]);
    pins.push([-0.08, 0.13 + offset, 0.034, 0.026, 0.010]);
    pins.push([-0.21 + offset, 0.26, 0.034, 0.010, 0.026]);
    pins.push([-0.21 + offset, 0.00, 0.034, 0.010, 0.026]);
  }
  const pinMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), solder, pins.length);
  pins.forEach(([x, y, z, sx, sy], idx) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx / 0.01, sy / 0.01, 1);
    dummy.updateMatrix();
    pinMesh.setMatrixAt(idx, dummy.matrix);
  });
  pinMesh.instanceMatrix.needsUpdate = true;
  root.add(pinMesh);

  // Schwingquarz Y1 (Metallgehäuse 16 MHz) + SOT-223 Spannungsregler
  block([0.042, 0.095, 0.028], [-0.07, 0.18, 0.040], aluminum);
  block([0.068, 0.046, 0.026], [-0.22, 0.34, 0.038], chipBody);
  block([0.035, 0.022, 0.012], [-0.22, 0.37, 0.032], solder);

  // SMD-Widerstände & Keramikkondensatoren
  const smdRows = [
    { y: 0.38, xs: [-0.34, -0.28, -0.14] },
    { y: 0.28, xs: [-0.36, -0.07] },
    { y: -0.09, xs: [-0.35, -0.26, -0.17, -0.08] },
    { y: -0.25, xs: [-0.35, -0.26, -0.17] },
  ];
  smdRows.forEach((row, ri) => row.xs.forEach((x, idx) => {
    const bodyMat = (ri + idx) % 2 === 0 ? chipBody : ceramic;
    block([0.046, 0.022, 0.014], [x, row.y, 0.033], bodyMat);
    for (const s of [-1, 1]) block([0.008, 0.020, 0.016], [x + s * 0.023, row.y, 0.033], solder);
  }));

  // 4. SECHS LIVE-STATUS-SMD-LEDS (PWR, HEAT, PUMP, VLV, GRD, FLT)
  const ledSpecs = [
    { key: 'pwr', x: -0.36, y: 0.01, color: 0x56c978, emissive: 0x20803c },
    { key: 'heat', x: -0.30, y: 0.01, color: 0xee7b3a, emissive: 0xb83c10 },
    { key: 'pump', x: -0.24, y: 0.01, color: 0x5fb8d6, emissive: 0x1b6d8a },
    { key: 'valve', x: -0.18, y: 0.01, color: 0xdfb24c, emissive: 0x8f6614 },
    { key: 'grind', x: -0.12, y: 0.01, color: 0xc2b968, emissive: 0x73691f },
    { key: 'fault', x: -0.06, y: 0.01, color: 0xd94f43, emissive: 0x8a1e16 },
  ];
  const leds = {};
  for (const spec of ledSpecs) {
    const ledMat = mat(spec.color, 0.1, 0.2, { emissive: spec.emissive, emissiveIntensity: 0.1 });
    const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.018), ledMat);
    ledMesh.position.set(spec.x, spec.y, 0.035);
    root.add(ledMesh);
    leds[spec.key] = { mat: ledMat, spec };
  }

  // 5. KODIERTE STECKVERBINDER J1..J6
  function addHeader(lx, ly, w, h, d, pinsCount, bodyMat, horizontal = true) {
    block([w, h, d], [lx, ly, 0.025 + d / 2], bodyMat);
    const step = (horizontal ? w : h) / (pinsCount + 1);
    for (let i = 1; i <= pinsCount; i += 1) {
      const px = horizontal ? lx - w / 2 + i * step : lx;
      const py = horizontal ? ly : ly - h / 2 + i * step;
      cylZ(0.008, 0.032, px, py, 0.025 + d + 0.005, connectorKey, 10);
    }
  }

  addHeader(0.30, -0.50, 0.22, 0.09, 0.085, 3, connectorBlack, true);  // J1 Netz 230V (L, N, PE)
  addHeader(0.30, 0.51, 0.18, 0.09, 0.085, 2, connectorBlack, true);   // J2 Heizung 230V
  addHeader(0.02, -0.50, 0.26, 0.09, 0.085, 5, connectorWhite, true);  // J3 Pumpe + 3-Wege-Ventil
  addHeader(-0.28, -0.50, 0.24, 0.085, 0.075, 6, connectorWhite, true);// J4 Sensoren (NTC, Flow, Endschalter)
  addHeader(-0.28, 0.52, 0.26, 0.075, 0.065, 8, connectorBlack, true); // J5 Display Flachband
  addHeader(-0.34, 0.34, 0.08, 0.16, 0.075, 4, connectorWhite, false); // J6 24V Motoren

  // 6. DURCHGÄNGIGER, GEBÜNDELTER KABELBAUM IN WELTKOORDINATEN
  const harness = new THREE.Group();
  harness.name = 'Maschinen-Kabelbaum';
  internal.add(harness);

  function wire(points, radius, surface, segments = 32) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), false, 'centripetal', 0.3);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, false), surface);
    m.castShadow = true;
    harness.add(m);
    return m;
  }

  function cableTie(pos, dirVec, radius = 0.036) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.006, 6, 18), tieMat);
    t.position.copy(pos);
    t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirVec.clone().normalize());
    harness.add(t);
  }

  // J1: Netzeingang vom hinteren EMV-Netzfilter (-0.01, 1.63, -1.04)
  const j1L = toWorld(0.24, -0.50, 0.11);
  const j1N = toWorld(0.30, -0.50, 0.11);
  const j1PE = toWorld(0.36, -0.50, 0.11);
  const emiL = anchors.emiLive || [-0.01, 1.69, -1.04];
  const emiN = anchors.emiNeutral || [-0.01, 1.63, -1.04];
  const emiPE = anchors.emiEarth || [-0.01, 1.57, -1.04];

  wire([j1L, [1.24, 1.84, -0.62], [1.06, 1.69, -0.96], [0.42, 1.69, -1.04], emiL], 0.015, wireBrown);
  wire([j1N, [1.24, 1.80, -0.68], [1.04, 1.63, -0.98], [0.42, 1.63, -1.04], emiN], 0.015, wireBlue);
  wire([j1PE, [1.24, 1.76, -0.74], [1.02, 1.57, -1.00], [0.42, 1.57, -1.04], emiPE], 0.015, wireEarth);

  // Schutzleiter-Abzweig zum Thermoblock (über untere Schiene)
  const heaterPeTarget = anchors.heaterPe || [-0.695, 1.845, 1.042];
  wire([
    j1PE, [1.22, 1.72, -0.55], [0.95, 1.24, 0.25], [-0.88, 1.24, 0.78],
    [-0.86, 1.64, 0.96], heaterPeTarget,
  ], 0.014, wireEarth);
  wire([
    [1.22, 1.72, -0.55], [0.95, 1.245, 0.25], [-0.88, 1.245, 0.78],
    [-0.865, 1.645, 0.96], heaterPeTarget,
  ], 0.005, wireYellow);

  // J2: Heizung (230V Hochtemperatur-Silikonleitungen zum Thermoblock)
  const j2Pos = toWorld(0.24, 0.51, 0.11);
  const j2Neg = toWorld(0.36, 0.51, 0.11);
  const heaterPosTarget = anchors.heaterPos || [-0.72, 2.90, 0.968];
  const heaterNegTarget = anchors.heaterNeg || [-0.39, 2.68, 0.942];

  wire([
    j2Pos, [1.26, 3.04, -0.55], [0.90, 3.16, 0.35], [-0.20, 3.14, 0.94],
    [-0.84, 2.95, 1.01], heaterPosTarget,
  ], 0.016, wireRed);
  wire([
    j2Neg, [1.26, 3.01, -0.66], [0.88, 3.12, 0.38], [-0.22, 3.08, 0.98],
    [-0.44, 2.62, 1.01], heaterNegTarget,
  ], 0.016, wireBlue);

  // J2 Abzweig zum hinteren Dampf-Thermoblock
  const steamA = anchors.steamHeaterA || [-0.82, 2.84, -0.61];
  const steamB = anchors.steamHeaterB || [-0.54, 2.84, -0.61];
  wire([j2Pos, [1.18, 3.06, -0.58], [0.35, 3.10, -0.62], [-0.80, 3.02, -0.62], steamA], 0.014, wireRed);
  wire([j2Neg, [1.18, 3.02, -0.66], [0.35, 3.06, -0.66], [-0.52, 2.98, -0.64], steamB], 0.014, wireBlue);

  // J3: Pumpe & 3-Wege-Magnetventil
  const j3PumpL = toWorld(-0.06, -0.50, 0.11);
  const j3PumpN = toWorld(-0.01, -0.50, 0.11);
  const j3ValveL = toWorld(0.04, -0.50, 0.11);
  const j3ValveN = toWorld(0.09, -0.50, 0.11);
  const j3ValvePE = toWorld(0.14, -0.50, 0.11);

  const pumpL = anchors.pumpLive || [0.635, 1.52, 0.97];
  const pumpN = anchors.pumpNeutral || [0.805, 1.52, 0.97];
  wire([j3PumpL, [1.23, 1.80, -0.25], [1.14, 1.24, 0.48], [0.58, 1.25, 0.96], pumpL], 0.014, wireRed);
  wire([j3PumpN, [1.23, 1.78, -0.30], [1.12, 1.22, 0.50], [0.84, 1.25, 0.96], pumpN], 0.014, wireBlue);

  const vL = anchors.valveLive || [0.135, 2.88, 0.85];
  const vN = anchors.valveNeutral || [0.135, 2.83, 0.85];
  const vPE = anchors.valvePe || [0.135, 2.78, 0.85];
  wire([j3ValveL, [1.24, 1.92, -0.36], [1.06, 2.78, 0.32], [0.42, 2.90, 0.84], vL], 0.012, wireOrange);
  wire([j3ValveN, [1.24, 1.90, -0.41], [1.06, 2.75, 0.34], [0.42, 2.84, 0.84], vN], 0.012, wireBlue);
  wire([j3ValvePE, [1.24, 1.88, -0.46], [1.06, 2.72, 0.36], [0.42, 2.79, 0.84], vPE], 0.011, wireEarth);

  // J4: Sensoren (NTC-Fühler, Hall-Flowmeter, Brühgruppen-Endschalter)
  const j4NtcA = toWorld(-0.36, -0.50, 0.10);
  const j4NtcB = toWorld(-0.33, -0.50, 0.10);
  const j4Fm1 = toWorld(-0.29, -0.50, 0.10);
  const j4Fm2 = toWorld(-0.26, -0.50, 0.10);
  const j4Lim = toWorld(-0.21, -0.50, 0.10);

  const ntcTarget = anchors.heaterNtc || [-0.69, 2.38, 1.031];
  wire([
    j4NtcA, [1.20, 1.78, 0.04], [0.96, 1.26, 0.68], [-0.88, 1.28, 0.86],
    [-0.90, 2.28, 1.02], ntcTarget,
  ], 0.009, wireGrey);
  wire([
    j4NtcB, [1.20, 1.76, 0.01], [0.94, 1.24, 0.70], [-0.86, 1.26, 0.88],
    [-0.88, 2.26, 1.04], [ntcTarget[0] + 0.018, ntcTarget[1], ntcTarget[2]],
  ], 0.009, wireCream);

  const fmTarget = anchors.flowmeterSensor || [1.20, 1.44, 0.70];
  wire([j4Fm1, [1.22, 1.75, 0.08], [1.24, 1.54, 0.45], fmTarget], 0.009, wireRed);
  wire([j4Fm2, [1.22, 1.73, 0.05], [1.24, 1.50, 0.45], [fmTarget[0], fmTarget[1] - 0.02, fmTarget[2]]], 0.009, wireBlack);
  wire([j4Lim, [1.20, 1.82, 0.10], [0.98, 2.66, 0.56], [0.64, 2.74, 0.58]], 0.009, wireYellow);

  // J4 Leckagesensor (Aquastop in der Bodenwanne)
  const leakTarget = anchors.leakSensor || [-0.26, 0.88, -0.48];
  wire([j4NtcA, [1.16, 1.65, -0.25], [1.02, 1.10, -0.50], [0.35, 0.82, -0.52], leakTarget], 0.008, wireCream);
  wire([j4NtcB, [1.16, 1.63, -0.28], [1.00, 1.08, -0.52], [0.35, 0.80, -0.54], [leakTarget[0], leakTarget[1], leakTarget[2] - 0.02]], 0.008, wireBlack);

  // J5: Graues IDC-Flachbandkabel zum Front-OLED-Display (-0.10, 3.51, 1.20)
  const j5Origin = toWorld(-0.28, 0.52, 0.10);
  const ribbonCurve = new THREE.CatmullRomCurve3([
    j5Origin,
    new THREE.Vector3(1.22, 3.22, -0.02),
    new THREE.Vector3(1.10, 3.46, 0.58),
    new THREE.Vector3(0.55, 3.52, 1.08),
    new THREE.Vector3(-0.10, 3.51, 1.18),
  ]);
  // Flachband aus 8 eng parallelen Adern (mit roter Pin-1-Markierung)
  const ribbonBase = new THREE.Mesh(
    new THREE.TubeGeometry(ribbonCurve, 44, 0.022, 6, false),
    ribbonMat
  );
  ribbonBase.scale.set(1, 0.42, 1);
  ribbonBase.castShadow = true;
  harness.add(ribbonBase);
  const pin1Stripe = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ribbonCurve.getPoints(24).map((p) => p.clone().add(new THREE.Vector3(0, 0.011, 0)))),
      44, 0.004, 6, false
    ),
    wireRed
  );
  harness.add(pin1Stripe);

  // J6: 24V DC Motoren (Mahlwerk unter Bohnenbehälter, Brühgruppenantrieb) & Gehäuselüfter
  const j6Grind = toWorld(-0.34, 0.38, 0.10);
  const j6Brew = toWorld(-0.34, 0.30, 0.10);
  const j6Fan = toWorld(-0.34, 0.24, 0.10);
  const fanTarget = anchors.fanPower || [0.34, 3.04, -1.14];
  wire([j6Grind, [1.14, 2.98, -0.18], [0.65, 3.44, -0.30], [-0.19, 3.48, -0.32]], 0.011, wireRed);
  wire([j6Brew, [1.18, 2.86, 0.12], [0.95, 2.15, 0.48], [0.56, 1.94, 0.56]], 0.011, wireBlack);
  wire([j6Fan, [1.12, 2.90, -0.68], [0.85, 3.08, -1.04], fanTarget], 0.009, wireRed);
  wire([j6Fan, [1.10, 2.88, -0.71], [0.83, 3.06, -1.07], [fanTarget[0] - 0.02, fanTarget[1], fanTarget[2]]], 0.009, wireBlack);

  // Kabelbinder am Hauptstrang
  cableTie(new THREE.Vector3(1.23, 1.78, -0.35), new THREE.Vector3(0, 1, 0), 0.042);
  cableTie(new THREE.Vector3(1.06, 2.76, 0.34), new THREE.Vector3(-1, 0, 0), 0.036);
  cableTie(new THREE.Vector3(-0.88, 1.25, 0.80), new THREE.Vector3(1, 0, 0), 0.040);

  // Befestigungsschellen entlang der linken Führungsschiene
  const fasteners = [
    [-0.935, 2.57, 0.976], [-0.927, 2.28, 0.968], [-0.925, 1.75, 0.909],
    [-0.56, 1.23, 0.74], [0.10, 1.22, 0.77],
  ];
  const screwMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 6), aluminum, fasteners.length);
  const screwDummy = new THREE.Object3D();
  screwDummy.rotation.x = Math.PI / 2;
  fasteners.forEach(([x, y, z], idx) => {
    const clampBody = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.047, 0.058), wireBlack);
    clampBody.position.set(x, y, z);
    harness.add(clampBody);
    const clampTab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.046, 0.022), aluminum);
    clampTab.position.set(x, y, z - 0.036);
    harness.add(clampTab);
    screwDummy.position.set(x - 0.052, y, z - 0.019);
    screwDummy.updateMatrix();
    screwMesh.setMatrixAt(idx, screwDummy.matrix);
  });
  screwMesh.instanceMatrix.needsUpdate = true;
  harness.add(screwMesh);

  function update(state = {}) {
    const phase = String(state.phase || 'Bereit');
    const active = Boolean(state.active);
    const act = state.actuators || {};
    const duty = THREE.MathUtils.clamp(Number(state.heaterDuty) || 0, 0, 1);
    const trouble = /nachfüllen|fehler/i.test(phase);

    // PWR-LED immer an (Standby 0.35, Aktiv 0.85)
    leds.pwr.mat.emissiveIntensity = active ? 0.9 : 0.35;
    // HEAT-LED dimmt proportional zum PID-TRIAC-Tastgrad
    leds.heat.mat.emissiveIntensity = act.heater || duty > 0.04 ? 0.25 + duty * 0.95 : 0.04;
    // PUMP-LED aktiv beim Pumpen
    leds.pump.mat.emissiveIntensity = act.pump || (active && (phase === 'Vorbrühen' || phase === 'Extraktion' || phase === 'Abkühlen')) ? 0.95 : 0.04;
    // VLV-LED aktiv bei offenem 3-Wege-Magnetventil
    leds.valve.mat.emissiveIntensity = act.solenoid || state.solenoidOpen ? 0.95 : 0.04;
    // GRD-LED aktiv beim Mahlen oder Pressen (Motor-Relais K1)
    leds.grind.mat.emissiveIntensity = act.grinder || act.brewMotor || phase === 'Mahlen' || phase === 'Pressen' ? 0.95 : 0.04;
    // FLT-LED bei Warnung / Nachfüllen
    leds.fault.mat.emissiveIntensity = trouble ? 1.0 : 0.03;
  }

  update();
  return { update };
}
