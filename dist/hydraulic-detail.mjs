// Detaillierte Hydraulikbaugruppe: Tankdock, Partikelfilter, Hall-Flowmeter,
// Ulka-Vibrationspumpe, Expansionsventil (OPV), 3-Wege-Magnetventil,
// Thermoblock-Sensorik und durchgängige, animierte Silikon-/PTFE-Schläuche.
export function addHydraulicDetail({ THREE, internal, machine }) {
  const assembly = new THREE.Group();
  assembly.name = 'Hydraulik- und Schlauchsystem';
  (internal ?? machine).add(assembly);

  const mat = (color, metalness = 0.2, roughness = 0.4, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

  const steel = mat(0xa6b2b5, 0.84, 0.26);
  const darkSteel = mat(0x3a4341, 0.75, 0.36);
  const brass = mat(0xc29752, 0.78, 0.26);
  const nickel = mat(0xcecfc5, 0.86, 0.20);
  const copper = mat(0xb86634, 0.82, 0.25);
  const ceramic = mat(0xeae4d6, 0.04, 0.52);
  const rubber = mat(0x1f2526, 0.02, 0.80);
  const coilBobbin = new THREE.MeshPhysicalMaterial({
    color: 0xa83c2b, metalness: 0.05, roughness: 0.32,
    transparent: true, opacity: 0.56, depthWrite: false, side: THREE.DoubleSide,
  });
  const blackResin = mat(0x181d1e, 0.12, 0.44);
  const pomWhite = mat(0xe4e5dc, 0.04, 0.38);
  const clearCover = new THREE.MeshPhysicalMaterial({
    color: 0xdff0ee, metalness: 0.04, roughness: 0.12,
    transparent: true, opacity: 0.38, depthWrite: false, clearcoat: 0.8, side: THREE.DoubleSide,
  });
  const siliconeOuterMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9e8e6, metalness: 0.02, roughness: 0.18,
    transparent: true, opacity: 0.38, depthWrite: false, clearcoat: 0.65,
  });
  const ptfeOuterMat = new THREE.MeshPhysicalMaterial({
    color: 0xefede4, metalness: 0.02, roughness: 0.26,
    transparent: true, opacity: 0.56, depthWrite: false, clearcoat: 0.35,
  });
  const clipBlue = mat(0x28678a, 0.10, 0.40);
  const clipRed = mat(0xa63c2e, 0.10, 0.40);
  const earthMat = mat(0x5a8c44, 0.05, 0.52);
  const yellowMat = mat(0xd8bd46, 0.05, 0.48);
  const signalBlue = mat(0x3a6a85, 0.06, 0.46);
  const valveSeal = mat(0x6b2820, 0.06, 0.58);

  const vec = (p) => new THREE.Vector3(...p);
  const upAxis = new THREE.Vector3(0, 1, 0);

  function addMesh(geometry, surface, parent = assembly, shadow = true) {
    const m = new THREE.Mesh(geometry, surface);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    parent.add(m);
    return m;
  }

  function rod(from, to, radius, surface, sides = 20, parent = assembly, shadow = true) {
    const a = vec(from);
    const b = vec(to);
    const dir = b.clone().sub(a);
    const len = Math.max(0.0005, dir.length());
    const m = addMesh(new THREE.CylinderGeometry(radius, radius, len, sides), surface, parent, shadow);
    m.position.copy(a.clone().lerp(b, 0.5));
    m.quaternion.setFromUnitVectors(upAxis, dir.normalize());
    return m;
  }

  function block(size, pos, surface, parent = assembly) {
    const m = addMesh(new THREE.BoxGeometry(...size), surface, parent);
    m.position.copy(vec(pos));
    return m;
  }

  function collar(point, radius, thickness, surface, sides = 24, parent = assembly) {
    const [x, y, z] = point;
    return rod([x, y, z - thickness / 2], [x, y, z + thickness / 2], radius, surface, sides, parent);
  }

  // Prozedurale Strömungstextur für animierte Fluidkerne in den Schläuchen
  function makeFlowTexture(baseRgb, streakRgb, bubbleAlpha = 0.55) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = baseRgb;
    ctx.fillRect(0, 0, 256, 64);
    let seed = 0x13572468;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 42; i += 1) {
      const x = rand() * 256;
      const y = rand() * 64;
      const w = 14 + rand() * 34;
      ctx.fillStyle = streakRgb;
      ctx.globalAlpha = 0.28 + rand() * 0.35;
      ctx.fillRect(x, y, w, 2 + rand() * 3);
    }
    for (let i = 0; i < 36; i += 1) {
      const x = rand() * 256;
      const y = 6 + rand() * 52;
      const r = 1.2 + rand() * 2.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${bubbleAlpha})`;
      ctx.globalAlpha = 0.35 + rand() * 0.45;
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const coldTex = makeFlowTexture('#5da8bd', '#cdeef7', 0.72);
  const hotTex = makeFlowTexture('#cf6f3e', '#ffd99e', 0.65);
  const coffeeTex = makeFlowTexture('#4a2210', '#9f6132', 0.35);
  const drainTex = makeFlowTexture('#6aa3ad', '#e6f7fa', 0.85);

  const animatedStreams = [];
  function createHose({
    points,
    outerRadius = 0.044,
    innerRadius = 0.025,
    kind = 'silicone',
    fluid = 'cold',
    clampEnds = true,
    pushInEnds = false,
    clipMat = clipBlue,
    segments = 48,
  }) {
    const curve = new THREE.CatmullRomCurve3(points.map(vec), false, 'centripetal', 0.35);
    const outerMat = kind === 'ptfe' ? ptfeOuterMat : siliconeOuterMat;
    const outerMesh = addMesh(new THREE.TubeGeometry(curve, segments, outerRadius, 16, false), outerMat, assembly, false);
    outerMesh.renderOrder = 2;

    const tex = (fluid === 'hot' ? hotTex : fluid === 'coffee' ? coffeeTex : fluid === 'drain' ? drainTex : coldTex).clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.max(3, Math.round(curve.getLength() * 3.5)), 1);

    const fluidMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: fluid === 'hot' ? 0xf29f66 : fluid === 'coffee' ? 0x6f361a : 0xaadbe6,
      roughness: 0.2,
      metalness: 0.05,
      transparent: true,
      opacity: fluid === 'drain' ? 0.12 : 0.78,
      emissive: fluid === 'hot' ? 0x5c2208 : 0x000000,
      emissiveIntensity: fluid === 'hot' ? 0.25 : 0,
    });
    const innerMesh = addMesh(new THREE.TubeGeometry(curve, segments, innerRadius, 10, false), fluidMat, assembly, false);
    innerMesh.renderOrder = 1;

    // Anschlussarmaturen (Oetiker-Schellen oder Push-In-Steckverbinder)
    const endPairs = [[0, 0.03], [1, 0.97]];
    for (const [tEnd, tDir] of endPairs) {
      const pEnd = curve.getPointAt(tEnd);
      const pIn = curve.getPointAt(tDir);
      const tangent = pIn.clone().sub(pEnd).normalize();
      if (pushInEnds) {
        const hex = addMesh(new THREE.CylinderGeometry(outerRadius * 1.55, outerRadius * 1.55, 0.048, 6), brass);
        hex.position.copy(pEnd);
        hex.quaternion.setFromUnitVectors(upAxis, tangent);
        const collet = addMesh(new THREE.CylinderGeometry(outerRadius * 1.24, outerRadius * 1.24, 0.026, 16), clipMat);
        collet.position.copy(pEnd).addScaledVector(tangent, 0.032);
        collet.quaternion.setFromUnitVectors(upAxis, tangent);
      } else if (clampEnds) {
        const crimp = addMesh(new THREE.CylinderGeometry(outerRadius * 1.18, outerRadius * 1.18, 0.032, 16), steel);
        crimp.position.copy(pEnd).addScaledVector(tangent, 0.028);
        crimp.quaternion.setFromUnitVectors(upAxis, tangent);
      }
    }

    const stream = { tex, fluidMat, fluid, baseOpacity: fluid === 'drain' ? 0.12 : 0.78 };
    animatedStreams.push(stream);
    return stream;
  }

  // 1. TANKDOCK, PARTIKELFILTER & HALL-EFFEKT-FLOWMETER
  // Tank-Bodendockventil unter der rechten Tankfront
  rod([1.58, 1.07, 0.32], [1.58, 0.98, 0.32], 0.095, blackResin, 24);
  rod([1.58, 0.99, 0.32], [1.58, 0.93, 0.32], 0.055, nickel, 20);
  rod([1.58, 0.95, 0.32], [1.46, 0.95, 0.42], 0.040, pomWhite, 16);

  // Inline-Partikelfilter (transparentes Gehäuse + feines Edelstahlsieb)
  const filterGroup = new THREE.Group();
  filterGroup.position.set(1.22, 1.14, 0.62);
  filterGroup.rotation.z = -0.35;
  filterGroup.rotation.y = 0.55;
  assembly.add(filterGroup);
  addMesh(new THREE.CylinderGeometry(0.068, 0.068, 0.17, 24), clearCover, filterGroup, false);
  addMesh(new THREE.CylinderGeometry(0.044, 0.044, 0.12, 16), steel, filterGroup);
  addMesh(new THREE.CylinderGeometry(0.072, 0.052, 0.035, 20), pomWhite, filterGroup).position.y = 0.095;
  addMesh(new THREE.CylinderGeometry(0.052, 0.072, 0.035, 20), pomWhite, filterGroup).position.y = -0.095;

  // Hall-Effekt-Turbinen-Flowmeter bei (1.06, 1.44, 0.72)
  const flowmeterGroup = new THREE.Group();
  flowmeterGroup.position.set(1.06, 1.44, 0.72);
  assembly.add(flowmeterGroup);
  // Unteres POM-Gehäuse + durchsichtige Kammer für das Turbinenrad
  const fmBase = addMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.055, 32), pomWhite, flowmeterGroup);
  fmBase.rotation.x = Math.PI / 2;
  fmBase.position.z = -0.025;
  const fmDome = addMesh(new THREE.CylinderGeometry(0.118, 0.122, 0.065, 32), clearCover, flowmeterGroup, false);
  fmDome.rotation.x = Math.PI / 2;
  fmDome.position.z = 0.032;
  const fmRing = addMesh(new THREE.TorusGeometry(0.122, 0.011, 10, 32), steel, flowmeterGroup);
  fmRing.position.z = 0.005;
  // Einlass-/Auslassstutzen am Flowmeter
  rod([0, -0.155, 0], [0, -0.115, 0], 0.036, pomWhite, 16, flowmeterGroup);
  rod([0, 0.115, 0], [0, 0.155, 0], 0.036, pomWhite, 16, flowmeterGroup);
  // Hall-Sensor-Platine + 3-poliger JST-Stecker seitlich
  block([0.075, 0.11, 0.032], [0.115, 0, -0.01], darkSteel, flowmeterGroup);
  block([0.055, 0.07, 0.042], [0.14, 0, -0.02], pomWhite, flowmeterGroup);
  // Sichtbar rotierendes 6-Blatt-Turbinenrad im Flowmeter
  const impeller = new THREE.Group();
  impeller.position.z = 0.018;
  flowmeterGroup.add(impeller);
  const hub = addMesh(new THREE.CylinderGeometry(0.026, 0.026, 0.038, 16), clipBlue, impeller);
  hub.rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.075, 0.028), i % 2 === 0 ? pomWhite : clipBlue);
    blade.position.set(Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0);
    blade.rotation.z = a + Math.PI / 2;
    impeller.add(blade);
  }

  // 2. ULKA-VIBRATIONSPUMPE auf Stahlschiene & Elastomerlagern bei (0.72, 1.35, 0.86)
  block([0.64, 0.06, 0.38], [0.72, 1.14, 0.66], steel);
  for (const x of [0.49, 0.95]) {
    block([0.13, 0.055, 0.22], [x, 1.192, 0.74], rubber);
    block([0.115, 0.046, 0.24], [x, 1.222, 0.75], steel);
    rod([x, 1.242, 0.848], [x, 1.264, 0.848], 0.032, nickel, 6);
  }
  block([0.12, 0.09, 0.22], [0.72, 1.15, 0.40], steel);

  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(0.72, 1.35, 0.86);
  assembly.add(pumpGroup);

  // Geblechtes Eisenjoch (U-Kern um die Spule)
  block([0.38, 0.042, 0.36], [0, -0.145, 0], darkSteel, pumpGroup);
  block([0.042, 0.29, 0.36], [-0.175, 0, 0], darkSteel, pumpGroup);
  block([0.042, 0.29, 0.36], [0.175, 0, 0], darkSteel, pumpGroup);
  // Spulenkörper-Flansche & transluzentes Spulengehäuse
  for (const z of [-0.165, 0.165]) {
    const fl = addMesh(new THREE.CylinderGeometry(0.155, 0.155, 0.024, 36), blackResin, pumpGroup);
    fl.rotation.x = Math.PI / 2;
    fl.position.z = z;
  }
  const bobbinShell = addMesh(new THREE.CylinderGeometry(0.154, 0.154, 0.31, 36), coilBobbin, pumpGroup, false);
  bobbinShell.rotation.x = Math.PI / 2;
  // Sichtbare Kupferwicklung im Inneren
  const coilPoints = [];
  for (let i = 0; i <= 180; i += 1) {
    const angle = i * Math.PI / 5;
    coilPoints.push(new THREE.Vector3(0.126 * Math.cos(angle), 0.126 * Math.sin(angle), -0.15 + i * 0.00167));
  }
  addMesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 220, 0.009, 8, false), copper, pumpGroup);
  // Beweglicher Edelstahl-Schwinganker im Zentrum
  const armature = new THREE.Group();
  pumpGroup.add(armature);
  const armCore = addMesh(new THREE.CylinderGeometry(0.056, 0.056, 0.37, 24), steel, armature);
  armCore.rotation.x = Math.PI / 2;
  const armPiston = addMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 16), nickel, armature);
  armPiston.rotation.x = Math.PI / 2;
  armPiston.position.z = 0.22;

  // Hinterer Ansaugstutzen & vorderer Messing-Hochdruckkopf
  const pumpInletStem = addMesh(new THREE.CylinderGeometry(0.042, 0.052, 0.14, 20), blackResin, pumpGroup);
  pumpInletStem.rotation.x = Math.PI / 2;
  pumpInletStem.position.z = -0.25;
  const pumpOutletHead = addMesh(new THREE.CylinderGeometry(0.095, 0.118, 0.12, 6), brass, pumpGroup);
  pumpOutletHead.rotation.x = Math.PI / 2;
  pumpOutletHead.position.z = 0.23;
  const pumpOutletNeck = addMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.065, 20), brass, pumpGroup);
  pumpOutletNeck.rotation.x = Math.PI / 2;
  pumpOutletNeck.position.z = 0.305;

  // Elektrischer Anschlussblock + Entstördiode + zwei 6,3-mm-Flachstecker
  block([0.24, 0.065, 0.10], [0, 0.155, 0.01], blackResin, pumpGroup);
  rod([-0.06, 0.175, 0.045], [0.06, 0.175, 0.045], 0.013, blackResin, 12, pumpGroup); // Freilaufdiode
  for (const [dx, col] of [[-0.085, clipRed], [0.085, signalBlue]]) {
    block([0.028, 0.008, 0.06], [dx, 0.17, 0.075], brass, pumpGroup);
    block([0.046, 0.036, 0.065], [dx, 0.17, 0.11], col, pumpGroup);
  }

  // 3. ÜBERDRUCKVENTIL (OPV / EXPANSIONSVENTIL) bei (0.60, 1.62, 0.96)
  rod([0.60, 1.62, 0.80], [0.60, 1.62, 1.00], 0.048, brass);
  collar([0.60, 1.62, 0.985], 0.088, 0.076, brass, 6);
  collar([0.60, 1.62, 1.04], 0.068, 0.028, nickel);
  collar([0.60, 1.62, 1.18], 0.068, 0.038, brass, 6);
  collar([0.60, 1.62, 1.21], 0.048, 0.030, nickel);
  for (const [dx, dy] of [[-0.048, 0], [0.048, 0], [0, -0.047]]) {
    rod([0.60 + dx, 1.62 + dy, 1.042], [0.60 + dx, 1.62 + dy, 1.17], 0.010, nickel);
  }
  const valvePoppet = new THREE.Group();
  valvePoppet.position.set(0.60, 1.62, 1.048);
  assembly.add(valvePoppet);
  rod([0, 0, -0.011], [0, 0, 0.008], 0.038, valveSeal, 24, valvePoppet);
  rod([0, 0, -0.01], [0, 0, 0.062], 0.015, nickel, 16, valvePoppet);

  const valveSpring = new THREE.Group();
  valveSpring.position.set(0.60, 1.62, 1.17);
  assembly.add(valveSpring);
  const opvWinding = Array.from({ length: 85 }, (_, idx) => {
    const f = idx / 84;
    const a = f * 5 * Math.PI * 2;
    return [Math.cos(a) * 0.028, Math.sin(a) * 0.028, -0.112 * f];
  });
  const opvSpringCurve = new THREE.CatmullRomCurve3(opvWinding.map(vec));
  addMesh(new THREE.TubeGeometry(opvSpringCurve, 100, 0.005, 8, false), steel, valveSpring);

  collar([0.60, 1.62, 1.235], 0.033, 0.031, brass, 6);
  rod([0.60, 1.62, 1.242], [0.598, 1.605, 1.272], 0.025, brass);

  // 4. 3-WEGE-MAGNETVENTIL bei (-0.02, 2.70, 0.88)
  const solenoidGroup = new THREE.Group();
  solenoidGroup.position.set(-0.02, 2.70, 0.88);
  assembly.add(solenoidGroup);
  // Messing-Ventilblock (Einlass links, Ausgang rechts zur Brühgruppe, Rücklauf oben über Spule)
  block([0.16, 0.11, 0.14], [0, 0, 0], brass, solenoidGroup);
  rod([-0.10, 0, 0], [-0.05, 0, 0], 0.044, brass, 6, solenoidGroup);
  rod([0.05, 0, 0], [0.10, 0, 0], 0.044, brass, 6, solenoidGroup);
  // Ankerrohr & vergossene Magnetspule
  rod([0, 0.05, 0], [0, 0.25, 0], 0.044, steel, 20, solenoidGroup);
  block([0.18, 0.15, 0.18], [0, 0.145, 0], blackResin, solenoidGroup);
  rod([0, 0.225, 0], [0, 0.255, 0], 0.038, brass, 6, solenoidGroup);
  rod([0, 0.255, 0], [0, 0.295, 0], 0.024, brass, 16, solenoidGroup); // Entlastungsstutzen oben
  // Schaltstatus-Indikator (kleiner beweglicher Ankerstift / Leuchtring oben)
  const solenoidIndMat = mat(0x2a453b, 0.1, 0.3, { emissive: 0x000000, emissiveIntensity: 0 });
  const solenoidIndicator = addMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 20), solenoidIndMat, solenoidGroup, false);
  solenoidIndicator.position.set(0, 0.222, 0);
  // Haltewinkel am Chassis & 3 Flachstecker (L, N, PE) Richtung +X
  block([0.22, 0.025, 0.14], [0, -0.068, -0.03], steel, solenoidGroup);
  for (const [dy, col] of [[0.18, clipRed], [0.13, signalBlue], [0.08, earthMat]]) {
    block([0.05, 0.022, 0.03], [0.11, dy, -0.03], brass, solenoidGroup);
    block([0.045, 0.028, 0.036], [0.135, dy, -0.03], col, solenoidGroup);
  }

  // 5. THERMOBLOCK-ANSCHLÜSSE, THERMOSICHERUNGEN, NTC-SONDE & SCHUTZLEITER
  for (const [y, dir] of [[1.62, -1], [2.88, 1]]) {
    rod([-0.55, y - dir * 0.03, 0.60], [-0.55, y + dir * 0.03, 0.60], 0.086, brass, 6);
    rod([-0.55, y + dir * 0.025, 0.60], [-0.55, y + dir * 0.055, 0.60], 0.064, nickel, 20);
  }
  // Zwei Keramik-Heizdurchführungen
  for (const [x, col] of [[-0.72, clipRed], [-0.40, signalBlue]]) {
    rod([x, 2.75, 0.81], [x, 2.86, 0.90], 0.042, ceramic);
    rod([x, 2.855, 0.896], [x, 2.89, 0.935], 0.024, brass);
    rod([x, 2.887, 0.93], [x, 2.90, 0.968], 0.020, col);
  }
  // Axial montierte Thermosicherungen rechts & links mit Haltebügeln
  rod([-0.39, 2.70, 0.95], [-0.39, 2.80, 0.97], 0.028, ceramic);
  rod([-0.39, 2.68, 0.942], [-0.39, 2.714, 0.951], 0.022, nickel);
  rod([-0.39, 2.786, 0.967], [-0.39, 2.82, 0.973], 0.022, nickel);
  block([0.072, 0.034, 0.070], [-0.39, 2.742, 0.917], steel);
  const fuseBridgeCurve = new THREE.CatmullRomCurve3([
    vec([-0.40, 2.90, 0.968]), vec([-0.365, 2.87, 0.99]), vec([-0.39, 2.82, 0.973]),
  ]);
  addMesh(new THREE.TubeGeometry(fuseBridgeCurve, 24, 0.013, 8, false), signalBlue);

  // Zweite Thermosicherung links an der Heizung
  rod([-0.71, 2.66, 0.94], [-0.71, 2.76, 0.96], 0.026, ceramic);
  block([0.068, 0.032, 0.065], [-0.71, 2.71, 0.91], steel);

  // NTC-Temperatursensor in Messing-Sechskantaufnahme
  collar([-0.69, 2.38, 0.958], 0.068, 0.054, brass, 6);
  collar([-0.69, 2.38, 0.994], 0.043, 0.027, nickel);
  collar([-0.69, 2.38, 1.018], 0.033, 0.031, rubber);

  // Schutzleiter-Ringkabelschuh (PE) am Thermoblock-Gehäuse
  block([0.095, 0.041, 0.031], [-0.58, 1.905, 1.004], brass);
  collar([-0.55, 1.905, 1.029], 0.031, 0.019, steel, 6);
  rod([-0.62, 1.90, 1.016], [-0.66, 1.87, 1.029], 0.022, brass);
  rod([-0.65, 1.88, 1.027], [-0.69, 1.85, 1.038], 0.019, earthMat);
  rod([-0.67, 1.865, 1.033], [-0.695, 1.845, 1.042], 0.008, yellowMat);

  // 6. DURCHGÄNGIGE SCHLÄUCHE MIT ANIMIERTEN FLUIDKERNEN
  // A) Tankdock -> Inline-Partikelfilter (Silikon, Kaltwasser)
  const tankToFilter = createHose({
    points: [
      [1.46, 0.95, 0.42],
      [1.36, 0.96, 0.50],
      [1.27, 1.05, 0.57],
    ],
    outerRadius: 0.045,
    innerRadius: 0.026,
    kind: 'silicone',
    fluid: 'cold',
    clampEnds: true,
  });

  // B) Partikelfilter -> Flowmeter Einlass (Silikon, Kaltwasser)
  const filterToFlowmeter = createHose({
    points: [
      [1.16, 1.23, 0.67],
      [1.09, 1.26, 0.71],
      [1.06, 1.31, 0.72],
    ],
    outerRadius: 0.045,
    innerRadius: 0.026,
    kind: 'silicone',
    fluid: 'cold',
    clampEnds: true,
  });

  // C) Flowmeter Auslass -> Ulka-Pumpe Ansaugstutzen (Silikon, Kaltwasser)
  const flowmeterToPump = createHose({
    points: [
      [1.06, 1.57, 0.72],
      [1.04, 1.68, 0.64],
      [0.88, 1.58, 0.52],
      [0.72, 1.42, 0.52],
      [0.72, 1.35, 0.57],
    ],
    outerRadius: 0.046,
    innerRadius: 0.027,
    kind: 'silicone',
    fluid: 'cold',
    clampEnds: true,
  });

  // D) Ulka-Pumpe Hochdruckkopf -> OPV T-Stück (PTFE Hochdruck mit Push-In)
  const pumpToOpv = createHose({
    points: [
      [0.72, 1.35, 1.19],
      [0.72, 1.46, 1.20],
      [0.64, 1.57, 1.10],
      [0.60, 1.62, 0.98],
    ],
    outerRadius: 0.042,
    innerRadius: 0.022,
    kind: 'ptfe',
    fluid: 'cold',
    pushInEnds: true,
    clipMat: clipBlue,
  });

  // E) OPV T-Stück -> Thermoblock Kalteinlass unten (PTFE Hochdruck mit Push-In)
  const opvToHeater = createHose({
    points: [
      [0.60, 1.62, 0.80],
      [0.44, 1.68, 0.84],
      [0.10, 1.63, 0.88],
      [-0.28, 1.51, 0.75],
      [-0.55, 1.60, 0.60],
    ],
    outerRadius: 0.042,
    innerRadius: 0.022,
    kind: 'ptfe',
    fluid: 'cold',
    pushInEnds: true,
    clipMat: clipBlue,
  });

  // F) Thermoblock Heißauslass oben -> 3-Wege-Magnetventil Einlass (PTFE Hochdruck, Heißwasser)
  const heaterToValve = createHose({
    points: [
      [-0.55, 2.91, 0.60],
      [-0.45, 3.03, 0.72],
      [-0.26, 2.92, 0.84],
      [-0.12, 2.70, 0.88],
    ],
    outerRadius: 0.042,
    innerRadius: 0.022,
    kind: 'ptfe',
    fluid: 'hot',
    pushInEnds: true,
    clipMat: clipRed,
  });

  // G) 3-Wege-Magnetventil Ausgang -> Brühgruppen-Kammer oben (PTFE Hochdruck, Heißwasser)
  const valveToGroup = createHose({
    points: [
      [0.08, 2.70, 0.88],
      [0.20, 2.66, 0.85],
      [0.31, 2.55, 0.80],
      [0.40, 2.42, 0.78],
    ],
    outerRadius: 0.042,
    innerRadius: 0.022,
    kind: 'ptfe',
    fluid: 'hot',
    pushInEnds: true,
    clipMat: clipRed,
  });

  // H) Crema-Ventil am Brühgruppen-Auslass -> Kaffee-Doppelauslauf (Silikon/PTFE, Espresso)
  const groupToSpout = createHose({
    points: [
      [0.52, 2.04, 1.16],
      [0.34, 2.12, 1.2],
      [0.21, 2.34, 1.24],
      [0.20, 2.60, 1.38],
    ],
    outerRadius: 0.039,
    innerRadius: 0.022,
    kind: 'silicone',
    fluid: 'coffee',
    clampEnds: true,
  });

  // I) OPV Entlastungsrücklauf -> Auffangschale (Silikon transparent, Drain)
  const opvDrain = createHose({
    points: [
      [0.598, 1.605, 1.272],
      [0.56, 1.50, 1.29],
      [0.46, 1.22, 1.30],
      [0.40, 1.02, 1.32],
      [0.40, 0.86, 1.34],
    ],
    outerRadius: 0.028,
    innerRadius: 0.015,
    kind: 'silicone',
    fluid: 'drain',
    clampEnds: false,
  });

  // J) 3-Wege-Magnetventil Entlastungsschlauch -> Auffangschale (Silikon transparent, Drain)
  const valveDrain = createHose({
    points: [
      [-0.02, 2.995, 0.88],
      [-0.02, 3.07, 0.94],
      [0.10, 2.95, 1.08],
      [0.18, 2.25, 1.15],
      [0.25, 1.45, 1.24],
      [0.31, 0.86, 1.33],
    ],
    outerRadius: 0.028,
    innerRadius: 0.015,
    kind: 'silicone',
    fluid: 'drain',
    clampEnds: true,
  });

  // Abtropfstutzen in die Auffangschale
  block([0.22, 0.04, 0.14], [0.355, 0.86, 1.335], steel);
  rod([0.40, 0.823, 1.34], [0.40, 0.863, 1.34], 0.019, nickel);
  rod([0.31, 0.823, 1.33], [0.31, 0.863, 1.33], 0.019, nickel);

  const reliefFlowMat = mat(0x679b9d, 0.16, 0.24, { transparent: true, opacity: 0.55 });
  const reliefWindow = rod([0.40, 0.79, 1.34], [0.40, 0.826, 1.34], 0.014, reliefFlowMat, 16, assembly, false);
  const valveReliefWindow = rod([0.31, 0.79, 1.33], [0.31, 0.826, 1.33], 0.014, reliefFlowMat, 16, assembly, false);

  // Chassishalterungen für Kabelführung & Leitungen (werden vom Kabelbaum mitgenutzt)
  block([0.04, 1.35, 0.055], [-0.96, 2.15, 0.86], steel);
  block([1.22, 0.11, 0.10], [-0.42, 1.176, 0.71], steel);
  block([0.19, 0.08, 0.20], [-0.91, 1.19, 0.62], steel);
  for (const y of [1.55, 2.72]) block([0.16, 0.055, 0.33], [-0.98, y, 0.66], steel);

  // Exakte Weltkoordinaten-Anker für den Kabelbaum in controller-detail.mjs
  const anchors = {
    heaterPos: [-0.72, 2.90, 0.968],
    heaterNeg: [-0.39, 2.68, 0.942],
    heaterNtc: [-0.69, 2.38, 1.031],
    heaterPe: [-0.695, 1.845, 1.042],
    pumpLive: [0.635, 1.52, 0.97],
    pumpNeutral: [0.805, 1.52, 0.97],
    valveLive: [0.135, 2.88, 0.85],
    valveNeutral: [0.135, 2.83, 0.85],
    valvePe: [0.135, 2.78, 0.85],
    flowmeterSensor: [1.20, 1.44, 0.70],
  };

  let lastUpdateMs = performance.now();

  function update(state = {}) {
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - lastUpdateMs) / 1000));
    lastUpdateMs = now;

    const pressure = THREE.MathUtils.clamp(Number(state.pressure) || 0, 0, 15);
    const pumpFlow = THREE.MathUtils.clamp(Number(state.pumpFlow) || 0, 0, 12);
    const opvFlow = THREE.MathUtils.clamp(Number(state.opvFlow) || 0, 0, 10);
    const cupFlow = THREE.MathUtils.clamp(Number(state.flow) || 0, 0, 10);
    const inletTemp = Number.isFinite(Number(state.inletTemperature)) ? Number(state.inletTemperature) : 22;
    const phase = String(state.phase || 'Bereit');
    const pumping = Boolean(state.active) && ['Vorbrühen', 'Extraktion', 'Abkühlen', 'Spülen', 'Dampf', 'Heißwasser'].includes(phase);
    const relieving = Boolean(state.active) && (phase === 'Nachlauf' || phase === 'Abkühlen');
    const solenoidOpen = Boolean(state.solenoidOpen) || relieving;
    const t = Number(state.elapsed) || 0;

    // 1. Flowmeter-Turbinenrad dreht proportional zum Pumpenstrom
    if (pumpFlow > 0.02) {
      impeller.rotation.z -= dt * (2.5 + pumpFlow * 4.2);
    }

    // 2. Ulka-Pumpe: Anker-Schwingung & feine Gehäuse-Mikrovibration auf den Gummilagern
    if (pumping && pumpFlow > 0.02) {
      const vib = Math.sin(now * 0.095);
      armature.position.z = vib * 0.016;
      pumpGroup.position.set(0.72 + vib * 0.004, 1.35 + Math.cos(now * 0.12) * 0.004, 0.86);
    } else {
      armature.position.z = 0;
      pumpGroup.position.set(0.72, 1.35, 0.86);
    }

    // 3. OPV-Ventilteller & Feder
    const opvLift = opvFlow > 0.02
      ? 0.028 * Math.min(1, opvFlow / 4.5)
      : relieving
        ? 0.018 * (pressure / (pressure + 1))
        : pumping
          ? 0.003 * (pressure / 10) * (0.5 + 0.5 * Math.sin(t * Math.PI * 16))
          : 0;
    valvePoppet.position.z = 1.048 + opvLift;
    valveSpring.scale.z = Math.max(0.65, 1 - opvLift / 0.112);

    // 4. 3-Wege-Magnetventil Statusindikator
    solenoidIndMat.color.setHex(solenoidOpen ? 0xd98f4a : 0x2a453b);
    solenoidIndMat.emissive.setHex(solenoidOpen ? 0x9c4e18 : 0x000000);
    solenoidIndMat.emissiveIntensity = solenoidOpen ? 0.75 : 0;

    // 5. Schlauch-Fluid-Animation (Offset & Temperatur-Färbung)
    const heatMix = THREE.MathUtils.clamp((inletTemp - 25) / 68, 0, 1);
    const coldSpeed = pumpFlow * 0.48;
    const hotSpeed = ['Vorbrühen', 'Extraktion', 'Spülen'].includes(phase) ? Math.max(cupFlow, pumpFlow * 0.65) * 0.48 : 0;
    const coffeeSpeed = Math.max(cupFlow, Number(state.spoutFlow) || 0) * 0.55;
    const opvSpeed = opvFlow * 0.65;
    const valveDrainSpeed = solenoidOpen ? (phase === 'Abkühlen' ? 1.8 : 0.4 + pressure * 0.3) : 0;

    for (const s of [tankToFilter, filterToFlowmeter, flowmeterToPump, pumpToOpv, opvToHeater]) {
      s.tex.offset.x -= dt * coldSpeed;
      s.fluidMat.opacity = 0.55 + Math.min(0.35, pumpFlow * 0.12);
    }
    for (const s of [heaterToValve, valveToGroup]) {
      s.tex.offset.x -= dt * hotSpeed;
      s.fluidMat.color.setRGB(0.45 + 0.50 * heatMix, 0.76 - 0.18 * heatMix, 0.88 - 0.52 * heatMix);
      s.fluidMat.emissiveIntensity = heatMix * 0.35;
      s.fluidMat.opacity = 0.58 + Math.min(0.35, hotSpeed * 0.2);
    }
    groupToSpout.tex.offset.x -= dt * coffeeSpeed;
    groupToSpout.fluidMat.opacity = Math.max(cupFlow, Number(state.spoutFlow) || 0) > 0.04 ? 0.88 : (phase === 'Fertig' || phase === 'Nachlauf' ? 0.35 : 0.08);

    opvDrain.tex.offset.x -= dt * opvSpeed;
    opvDrain.fluidMat.opacity = opvFlow > 0.04 ? 0.78 : 0.10;

    valveDrain.tex.offset.x -= dt * valveDrainSpeed;
    valveDrain.fluidMat.opacity = valveDrainSpeed > 0.08 ? 0.80 : 0.10;

    reliefWindow.visible = opvFlow > 0.04;
    valveReliefWindow.visible = solenoidOpen && (pressure > 0.08 || phase === 'Abkühlen');
    reliefFlowMat.opacity = 0.25 + 0.45 * Math.min(1, Math.max(opvFlow / 3, pressure / 6));
  }

  update();
  return { update, anchors };
}
