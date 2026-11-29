// Volltiefer Maschinen-Innenausbau: Chassis-Rahmen, Bodenwanne mit Aquastop-Leckagesensor,
// temperaturgesteuerter 80-mm-Gehäuselüfter, EMV-Netzfilter, sekundärer Dampf-Thermoblock,
// Dampf-/Kondensat-Abscheider (Schalldämpferbox) und Trester-Auswurfschacht mit Kaffeepucks.
export function addRearDetail({ THREE, internal }) {
  if (!THREE || !internal?.isObject3D) {
    throw new TypeError('THREE und eine Innenraum-Group werden benötigt.');
  }

  const group = new THREE.Group();
  group.name = 'Rückraum- und Chassis-Baugruppen';
  internal.add(group);

  const mat = (color, metalness = 0.25, roughness = 0.4, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

  const chassisDark = mat(0x202728, 0.35, 0.55);
  const frameSteel = mat(0x7c8885, 0.82, 0.28);
  const aluminum = mat(0xb2bab7, 0.86, 0.24);
  const tinSteel = mat(0xc4cbc8, 0.88, 0.22);
  const brass = mat(0xc09350, 0.78, 0.27);
  const ceramic = mat(0xe8e2d3, 0.04, 0.52);
  const darkPlastic = mat(0x191e20, 0.12, 0.46);
  const whitePlastic = mat(0xe4e5dc, 0.05, 0.38);
  const redAccent = mat(0xa83e31, 0.08, 0.44);
  const blueClip = mat(0x28678a, 0.10, 0.40);
  const brownWire = mat(0x6b3d24, 0.06, 0.48);
  const blueWire = mat(0x2c6184, 0.06, 0.46);
  const earthWire = mat(0x5b8e43, 0.06, 0.50);
  const puckMat = mat(0x3b2316, 0.04, 0.88);
  const smokePoly = new THREE.MeshPhysicalMaterial({
    color: 0x3b4849, metalness: 0.04, roughness: 0.22,
    transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide,
  });
  const ptfeMat = new THREE.MeshPhysicalMaterial({
    color: 0xefede4, metalness: 0.02, roughness: 0.26,
    transparent: true, opacity: 0.62, depthWrite: false,
  });
  const drainSilicone = new THREE.MeshPhysicalMaterial({
    color: 0xcfe0de, metalness: 0.02, roughness: 0.20,
    transparent: true, opacity: 0.40, depthWrite: false,
  });

  const vec = (p) => new THREE.Vector3(...p);
  const upAxis = new THREE.Vector3(0, 1, 0);

  function box(size, pos, surface, parent = group) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...size), surface);
    m.position.set(...pos);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function rod(from, to, radius, surface, sides = 20, parent = group) {
    const a = vec(from);
    const b = vec(to);
    const dir = b.clone().sub(a);
    const len = Math.max(0.0005, dir.length());
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, sides), surface);
    m.position.copy(a.clone().lerp(b, 0.5));
    m.quaternion.setFromUnitVectors(upAxis, dir.normalize());
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function tube(points, radius, surface, segments = 32, parent = group) {
    const curve = new THREE.CatmullRomCurve3(points.map(vec), false, 'centripetal', 0.3);
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 10, false), surface);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  // 1. VOLLTIEFER CHASSIS-RAHMEN, BODENWANNE & HITZESCHUTZBLECH
  box([2.44, 0.06, 2.16], [0, 0.69, -0.14], chassisDark);
  for (const z of [-0.95, -0.45, 0.05, 0.55]) {
    box([2.36, 0.03, 0.04], [0, 0.735, z], chassisDark);
  }
  // 4 vertikale Eckpfosten + durchgehende Längs-/Querträger
  for (const x of [-1.14, 1.14]) {
    for (const z of [-1.16, 0.52]) {
      box([0.075, 2.98, 0.075], [x, 2.21, z], frameSteel);
    }
    box([0.07, 0.07, 1.76], [x, 1.12, -0.32], frameSteel);
    box([0.07, 0.07, 1.76], [x, 3.70, -0.32], frameSteel);
  }
  for (const z of [-1.16, 0.52]) {
    box([2.32, 0.07, 0.07], [0, 1.12, z], frameSteel);
    box([2.32, 0.07, 0.07], [0, 3.70, z], frameSteel);
  }

  // Gelochtes Aluminium-Hitzeschutzblech zwischen heißem Bereich und Elektronikplatine
  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(0.88, 2.42, -0.46);
  group.add(shieldGroup);
  box([0.022, 1.38, 0.80], [0, 0, 0], aluminum, shieldGroup);
  const holeDummy = new THREE.Object3D();
  const holeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.026, 12), chassisDark, 24);
  let hIdx = 0;
  for (let row = 0; row < 6; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      holeDummy.position.set(0, -0.50 + row * 0.20, -0.27 + col * 0.18);
      holeDummy.rotation.set(0, 0, Math.PI / 2);
      holeDummy.updateMatrix();
      holeMesh.setMatrixAt(hIdx++, holeDummy.matrix);
    }
  }
  holeMesh.instanceMatrix.needsUpdate = true;
  shieldGroup.add(holeMesh);

  // Aquastop- / Leckagesensor (Schwimmerschalter) in der Bodenwanne
  const leakGroup = new THREE.Group();
  leakGroup.position.set(-0.32, 0.78, -0.48);
  group.add(leakGroup);
  box([0.20, 0.10, 0.20], [0, 0, 0], darkPlastic, leakGroup);
  rod([0, -0.02, 0], [0, 0.04, 0], 0.068, whitePlastic, 20, leakGroup); // Styropor/POM-Schwimmer
  box([0.09, 0.05, 0.07], [0.05, 0.07, 0], chassisDark, leakGroup); // Mikroschalter oben
  box([0.04, 0.03, 0.04], [0.06, 0.10, 0], whitePlastic, leakGroup); // 2-poliger Stecker

  // 2. 80-MM-AXIALLÜFTER HINTER DEN RÜCKWAND-LÜFTUNGSSCHLITZEN
  const fanGroup = new THREE.Group();
  fanGroup.position.set(0, 3.30, -1.16);
  group.add(fanGroup);

  // Quadratischer Lüfterrahmen mit 4 Stegen & Schutzring
  box([0.66, 0.07, 0.14], [0, 0.295, 0], darkPlastic, fanGroup);
  box([0.66, 0.07, 0.14], [0, -0.295, 0], darkPlastic, fanGroup);
  box([0.07, 0.52, 0.14], [-0.295, 0, 0], darkPlastic, fanGroup);
  box([0.07, 0.52, 0.14], [0.295, 0, 0], darkPlastic, fanGroup);
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.13, 36, 1, true), darkPlastic);
  shroud.rotation.x = Math.PI / 2;
  shroud.material = darkPlastic.clone();
  shroud.material.side = THREE.DoubleSide;
  fanGroup.add(shroud);
  for (const sx of [-0.27, 0.27]) {
    for (const sy of [-0.27, 0.27]) {
      rod([sx, sy, -0.075], [sx, sy, 0.075], 0.018, aluminum, 8, fanGroup);
    }
  }
  // Schutzgitter-Ringe auf der Rückseite
  for (const r of [0.12, 0.21]) {
    const gr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 32), frameSteel);
    gr.position.z = -0.072;
    fanGroup.add(gr);
  }
  // Rotierendes 7-Blatt-Lüfterrad
  const fanBlades = new THREE.Group();
  fanGroup.add(fanBlades);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.10, 24), chassisDark);
  hub.rotation.x = Math.PI / 2;
  fanBlades.add(hub);
  for (let i = 0; i < 7; i += 1) {
    const a = (i * Math.PI * 2) / 7;
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.z = a;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.068, 0.014), darkPlastic);
    blade.position.set(0.17, 0, 0);
    blade.rotation.x = 0.52;
    bladeHolder.add(blade);
    fanBlades.add(bladeHolder);
  }
  // 2-poliger Lüfteranschluss rechts unten am Rahmen
  box([0.07, 0.06, 0.05], [0.34, -0.26, 0.02], whitePlastic, fanGroup);

  // 3. EMV-NETZFILTER & HAUPTSCHALTER-ANSCHLUSSBOX
  const emiGroup = new THREE.Group();
  emiGroup.position.set(-0.28, 1.63, -1.08);
  group.add(emiGroup);
  box([0.44, 0.24, 0.22], [0, 0, 0], tinSteel, emiGroup);
  box([0.48, 0.04, 0.24], [0, -0.11, 0], frameSteel, emiGroup);

  const emiCanvas = document.createElement('canvas');
  emiCanvas.width = 256;
  emiCanvas.height = 128;
  const ectx = emiCanvas.getContext('2d');
  ectx.fillStyle = '#dce2df';
  ectx.fillRect(0, 0, 256, 128);
  ectx.strokeStyle = '#25302d';
  ectx.lineWidth = 4;
  ectx.strokeRect(8, 8, 240, 112);
  ectx.fillStyle = '#18211f';
  ectx.font = 'bold 24px monospace';
  ectx.fillText('EMI FILTER', 24, 42);
  ectx.font = '18px monospace';
  ectx.fillText('250V~ 10A 50Hz', 24, 72);
  ectx.fillText('L / N / PE', 24, 102);
  const emiTex = new THREE.CanvasTexture(emiCanvas);
  emiTex.colorSpace = THREE.SRGBColorSpace;
  const emiLabel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.16),
    mat(0xffffff, 0.1, 0.4, { map: emiTex })
  );
  emiLabel.position.set(0, 0.01, 0.112);
  emiGroup.add(emiLabel);

  // Faston-Klemmen am EMV-Filter (Ausgang Richtung Platine J1)
  for (const [dy, col] of [[0.06, brownWire], [0, blueWire], [-0.06, earthWire]]) {
    box([0.07, 0.022, 0.036], [0.24, dy, 0.04], brass, emiGroup);
    box([0.05, 0.032, 0.042], [0.27, dy, 0.04], col, emiGroup);
  }
  // Hintere Netzschalter-Klemmbox bei (-0.75, 1.62, -1.16) & interne Netzbrücken
  box([0.16, 0.22, 0.12], [-0.75, 1.62, -1.16], darkPlastic);
  tube([[-0.28, 1.63, -1.25], [-0.28, 1.63, -1.18]], 0.016, brownWire, 12);
  tube([[-0.35, 1.60, -1.14], [-0.55, 1.60, -1.15], [-0.72, 1.62, -1.14]], 0.015, brownWire, 16);
  tube([[-0.72, 1.58, -1.14], [-0.52, 1.56, -1.10], [-0.36, 1.58, -1.08]], 0.015, blueWire, 16);

  // 4. SEKUNDÄRER DAMPF-THERMOBLOCK BEI (-0.68, 2.38, -0.72)
  const steamGroup = new THREE.Group();
  steamGroup.position.set(-0.68, 2.38, -0.72);
  group.add(steamGroup);

  box([0.46, 0.72, 0.34], [0, 0, 0], aluminum, steamGroup);
  for (let i = -3; i <= 3; i += 1) {
    box([0.52, 0.024, 0.40], [0, i * 0.095, 0], frameSteel, steamGroup);
  }
  // Sichtbare Heizwendel-Schlaufe & leichte thermische Glut
  const steamGlowMat = mat(0xd5763a, 0.28, 0.34, { emissive: 0xe64e18, emissiveIntensity: 0 });
  const steamCoilPts = [];
  for (let i = 0; i <= 90; i += 1) {
    const a = (i * Math.PI) / 10;
    steamCoilPts.push(vec([Math.cos(a) * 0.15, -0.28 + i * 0.0062, Math.sin(a) * 0.10]));
  }
  steamGroup.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(steamCoilPts), 90, 0.020, 8, false),
    steamGlowMat
  ));
  // Klixon-Thermostat & zwei Keramik-Heizanschlüsse oben
  rod([0, 0.36, 0.04], [0, 0.41, 0.04], 0.055, darkPlastic, 20, steamGroup);
  rod([0, 0.40, 0.04], [0, 0.42, 0.04], 0.048, tinSteel, 20, steamGroup);
  for (const dx of [-0.14, 0.14]) {
    rod([dx, 0.36, 0.08], [dx, 0.43, 0.10], 0.036, ceramic, 16, steamGroup);
    rod([dx, 0.42, 0.10], [dx, 0.46, 0.11], 0.020, brass, 12, steamGroup);
  }
  // Messing-Push-In-Fittings unten (Zulauf) und oben (Dampf-Auslass)
  rod([-0.14, -0.42, -0.06], [-0.14, -0.35, -0.06], 0.048, brass, 6, steamGroup);
  rod([-0.14, -0.45, -0.06], [-0.14, -0.41, -0.06], 0.038, blueClip, 16, steamGroup);
  rod([0.16, 0.35, -0.06], [0.16, 0.43, -0.06], 0.048, brass, 6, steamGroup);
  rod([0.16, 0.42, -0.06], [0.16, 0.46, -0.06], 0.038, redAccent, 16, steamGroup);

  // PTFE-Zuleitung vom OPV-Hochdruck-T-Stück nach hinten in den Dampfblock & Dampfleitung zum Dampf-/Heißwasser-Ventilblock
  tube([
    [0.54, 1.62, 0.78], [0.30, 1.56, 0.25], [-0.35, 1.62, -0.42],
    [-0.82, 1.76, -0.78], [-0.82, 1.94, -0.78],
  ], 0.034, ptfeMat, 40);
  tube([
    [-0.52, 2.83, -0.78], [-0.50, 3.06, -0.52], [-0.78, 3.22, 0.20],
    [-0.98, 3.25, 0.70], [-0.95, 3.25, 0.88],
  ], 0.034, ptfeMat, 40);

  // 5. DAMPF- / KONDENSAT-ABSCHEIDER (SCHALLDÄMPFERBOX) BEI (0.22, 1.24, -0.84)
  const mufflerGroup = new THREE.Group();
  mufflerGroup.position.set(0.22, 1.24, -0.84);
  group.add(mufflerGroup);
  box([0.52, 0.42, 0.34], [0, 0, 0], smokePoly, mufflerGroup);
  box([0.54, 0.045, 0.36], [0, 0.21, 0], darkPlastic, mufflerGroup);
  // Interne Prallwände zur Dampfkondensation
  box([0.025, 0.28, 0.28], [-0.09, -0.04, 0], frameSteel, mufflerGroup);
  box([0.025, 0.28, 0.28], [0.09, 0.04, 0], frameSteel, mufflerGroup);
  // Anschlüsse oben (Zulauf vom 3-Wege-Ventil) & unten (Kondensat-Ablauf zur Frontschale)
  rod([-0.14, 0.22, 0.05], [-0.14, 0.29, 0.05], 0.036, brass, 16, mufflerGroup);
  rod([0.16, -0.22, 0.08], [0.16, -0.28, 0.08], 0.032, brass, 16, mufflerGroup);

  tube([
    [-0.02, 2.99, 0.88], [-0.08, 3.04, 0.42], [-0.06, 2.40, -0.35],
    [0.06, 1.78, -0.74], [0.08, 1.52, -0.79],
  ], 0.026, drainSilicone, 44);
  tube([
    [0.38, 0.96, -0.76], [0.38, 0.84, -0.42], [0.36, 0.82, 0.45], [0.34, 0.84, 1.26],
  ], 0.024, drainSilicone, 40);

  // 6. TRESTER-AUSWURFSCHACHT & KAFFEESATZBEHÄLTER MIT GEBRAUCHTEN PUCKS
  const tresterGroup = new THREE.Group();
  tresterGroup.position.set(0.34, 1.38, -0.08);
  group.add(tresterGroup);

  // Rauchig-transluzenter Sammelbehälter + Boden + vordere Griffblende
  box([0.62, 0.78, 0.66], [0, 0, 0], smokePoly, tresterGroup);
  box([0.62, 0.04, 0.66], [0, -0.38, 0], darkPlastic, tresterGroup);
  box([0.56, 0.04, 0.60], [0, 0.40, 0], darkPlastic, tresterGroup);
  box([0.28, 0.10, 0.06], [0, -0.18, 0.34], chassisDark, tresterGroup);

  // Schräge Edelstahl-Trester-Auswurfrutsche von der Brühgruppe in den Behälter
  const chutePoints = [
    [0.52, 2.12, 0.48],
    [0.45, 1.98, 0.32],
    [0.36, 1.80, 0.12],
  ];
  tube(chutePoints, 0.14, frameSteel, 16);

  // Bis zu 8 gestapelte verbrauchte Kaffeepucks im Tresterbehälter (gesteuert durch completedShots)
  const spentPucks = [];
  for (let i = 0; i < 8; i += 1) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = -0.12 + col * 0.24 + ((i * 17) % 5) * 0.012;
    const py = -0.31 + row * 0.12;
    const pz = -0.11 + ((i % 3) - 1) * 0.14;
    const pk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.10, 20), puckMat);
    pk.position.set(px, py, pz);
    pk.rotation.set(((i % 3) - 1) * 0.18, i * 0.8, ((i % 2) - 0.5) * 0.2);
    pk.castShadow = true;
    pk.visible = false;
    tresterGroup.add(pk);
    spentPucks.push(pk);
  }

  // Exakte Weltkoordinaten-Anker für den Kabelbaum in controller-detail.mjs
  const anchors = {
    fanPower: [0.34, 3.04, -1.14],
    emiLive: [-0.01, 1.69, -1.04],
    emiNeutral: [-0.01, 1.63, -1.04],
    emiEarth: [-0.01, 1.57, -1.04],
    leakSensor: [-0.26, 0.88, -0.48],
    steamHeaterA: [-0.82, 2.84, -0.61],
    steamHeaterB: [-0.54, 2.84, -0.61],
  };

  let lastUpdateMs = performance.now();

  function update(state = {}) {
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - lastUpdateMs) / 1000));
    lastUpdateMs = now;

    // 1. Gehäuselüfter-Drehung nach fanRpm
    const rpm = Number(state.fanRpm) || 0;
    if (rpm > 0) {
      fanBlades.rotation.z -= dt * (rpm / 60) * 0.8;
    }

    // 2. Dampf-Thermoblock Heizglühen gedämpft anhand der Maschinentemperatur
    const temp = Number(state.steamTemperature ?? state.blockTemperature) || 22;
    const steamDuty = THREE.MathUtils.clamp(Number(state.steamDuty) || 0, 0, 1);
    steamGlowMat.emissiveIntensity = THREE.MathUtils.clamp((temp - 40) / 120 + steamDuty * 0.45, 0, 0.9);

    // 3. Sichtbare verbrauchte Kaffeepucks im Tresterbehälter
    const shots = Math.max(0, Math.min(spentPucks.length, Math.floor(Number(state.tresterCount ?? state.completedShots) || 0)));
    for (let i = 0; i < spentPucks.length; i += 1) {
      spentPucks[i].visible = i < shots;
    }
  }

  update();
  return { update, anchors };
}
