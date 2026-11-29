import * as THREE from './vendor/three.module.js';
import { OrbitControls } from './vendor/OrbitControls.js';

import { addMechanicalDetail } from './mechanical-detail.mjs';
import { addHydraulicDetail } from './hydraulic-detail.mjs';
import { addRearDetail } from './rear-detail.mjs';
import { addExteriorDetail } from './exterior-detail.mjs';
import { addControllerDetail } from './controller-detail.mjs';
import { addSystemDetail } from './system-detail.mjs';
import { createBeans, createCrema, createPuckMaterial } from './coffee-detail.mjs';

export function initScene(container) {
  let renderer;
  let needsRender = true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (_) {
    container.innerHTML = '<div style="height:100%;min-height:320px;display:grid;place-items:center;color:#626960;text-align:center;font:14px sans-serif"><div style="font-size:64px;line-height:1">☕</div><div>3D-Ansicht nicht verfügbar.<br>Die Laborwerte bleiben bedienbar.</div></div>';
    return { update() {}, setCutaway() {}, setTransparency() {}, resetView() {}, focusPart() {}, onAction() {} };
  }

  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  renderer.domElement.setAttribute('aria-label', 'Drehbare 3D-Ansicht des Kaffeevollautomaten');
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  // Studio-Lichtzelt für realistische metallische und gläserne Reflexionen
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x3f4748);
  const softbox = (w, h, x, y, z, power) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(power), side: THREE.DoubleSide })
    );
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  };
  softbox(2.6, 8.2, 5.2, 4.2, 5.0, 5.4);
  softbox(2.2, 6.4, -6.0, 3.2, 2.2, 3.8);
  softbox(7.5, 3.2, 0, 8.2, -2.0, 2.8);
  softbox(5.2, 5.2, 0, 3.0, -7.2, 1.7);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.05).texture;
  pmrem.dispose();

  const textureCanvas = document.createElement('canvas');
  textureCanvas.width = 256;
  textureCanvas.height = 256;
  const tx = textureCanvas.getContext('2d');
  tx.fillStyle = '#a7aeaa';
  tx.fillRect(0, 0, 256, 256);
  let seed = 17;
  for (let y = 0; y < 256; y += 1) {
    seed = (seed * 16807) % 2147483647;
    const v = 120 + (seed % 100);
    tx.fillStyle = `rgba(${v},${v},${v},.22)`;
    tx.fillRect(0, y, 256, 1);
  }
  const brushed = new THREE.CanvasTexture(textureCanvas);
  brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping;
  brushed.repeat.set(2, 2);
  brushed.colorSpace = THREE.SRGBColorSpace;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(4.56, 3.86, 8.37);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 2.15, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 0.55;
  controls.maxDistance = 15;
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = Math.PI * 0.58;

  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-description', 'Mit den Pfeiltasten drehen. Mit Plus und Minus zoomen.');
  renderer.domElement.addEventListener('keydown', (event) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '−'];
    if (!keys.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    cameraGoal = null;
    targetGoal = null;
    const orbit = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (event.key === 'ArrowLeft') orbit.theta -= 0.10;
    if (event.key === 'ArrowRight') orbit.theta += 0.10;
    if (event.key === 'ArrowUp') orbit.phi -= 0.08;
    if (event.key === 'ArrowDown') orbit.phi += 0.08;
    if (['+', '='].includes(event.key)) orbit.radius *= 0.88;
    if (['-', '−'].includes(event.key)) orbit.radius /= 0.88;
    orbit.phi = THREE.MathUtils.clamp(orbit.phi, controls.minPolarAngle, controls.maxPolarAngle);
    orbit.radius = THREE.MathUtils.clamp(orbit.radius, controls.minDistance, controls.maxDistance);
    camera.position.setFromSpherical(orbit).add(controls.target);
    controls.update();
    needsRender = true;
  });

  const ambient = new THREE.HemisphereLight(0xffffff, 0x848c88, 1.38);
  scene.add(ambient);
  const key = new THREE.DirectionalLight(0xfff5df, 3.1);
  key.position.set(4, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -3.8;
  key.shadow.camera.right = 3.8;
  key.shadow.camera.top = 6;
  key.shadow.camera.bottom = -3;
  key.shadow.normalBias = 0.009;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdce9ec, 1.05);
  fill.position.set(-5, 4, -4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 2.05);
  rim.position.set(-4, 6, -7);
  scene.add(rim);

  const mat = (color, metalness = 0, roughness = 0.5, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });

  const cream = mat(0xd8d6c9, 0.15, 0.40);
  const creamLight = mat(0xebe9dc, 0.10, 0.42);
  const dark = mat(0x252d2b, 0.35, 0.33);
  const black = mat(0x111a18, 0.10, 0.50);
  const metal = mat(0xaab1ad, 0.84, 0.23);
  const steel = mat(0x687571, 0.76, 0.29);
  const brass = mat(0xb88d50, 0.72, 0.28);
  const coffee = mat(0x4a2414, 0.05, 0.28);
  const water = mat(0x7cb9be, 0.12, 0.18, { transparent: true, opacity: 0.58 });
  const glass = mat(0xc4e0dd, 0.05, 0.11, { transparent: true, opacity: 0.30, depthWrite: false });
  metal.map = brushed;
  metal.needsUpdate = true;
  steel.map = brushed;
  steel.needsUpdate = true;

  const machine = new THREE.Group();
  scene.add(machine);

  function box(parent, w, h, d, x, y, z, material, bevel = 0.08) {
    const shape = new THREE.Shape();
    const r = Math.min(bevel, w / 2, h / 2);
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const bt = Math.min(0.035, d * 0.3);
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.001, d - bt * 2),
        bevelEnabled: true,
        bevelThickness: bt,
        bevelSize: bt,
        bevelSegments: 3,
        curveSegments: 8,
      }),
      material
    );
    mesh.position.set(x, y, z - d / 2 + bt);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cyl(parent, r1, r2, h, x, y, z, material, segments = 32) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, segments), material);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }

  function pipe(parent, points, radius, material) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const o = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, radius, 8, false), material);
    parent.add(o);
    return o;
  }

  // Gehäusebasis, Korpus und Frontblende
  box(machine, 3.35, 0.32, 2.75, 0, 0.35, 0, dark, 0.12);
  box(machine, 3.24, 0.14, 2.6, 0, 0.57, 0, steel, 0.05);
  box(machine, 3.14, 3.5, 2.45, 0, 2.35, -0.12, cream, 0.22);
  box(machine, 2.97, 0.32, 2.42, 0, 4.12, -0.12, creamLight, 0.12);
  box(machine, 3.05, 0.13, 2.48, 0, 3.94, -0.10, dark, 0.04);

  // Brühnische & Abtropfschale
  box(machine, 2.05, 2.14, 0.12, 0.20, 1.84, 1.13, dark, 0.18);
  box(machine, 1.77, 1.77, 0.08, 0.20, 1.72, 1.20, black, 0.12);
  box(machine, 2.13, 0.17, 1.05, 0.20, 0.68, 1.45, dark, 0.05);
  box(machine, 1.82, 0.06, 0.80, 0.20, 0.79, 1.5, metal, 0.02);
  for (let i = 0; i < 9; i += 1) box(machine, 0.075, 0.012, 0.67, -0.52 + i * 0.18, 0.827, 1.5, black, 0.01);

  box(machine, 3.13, 0.045, 2.46, 0, 3.93, -0.12, steel, 0.015);
  for (const x of [-1.10, 1.10]) {
    for (const z of [-0.75, 0.75]) cyl(machine, 0.15, 0.15, 0.12, x, 0.20, z, black, 24);
  }
  for (const x of [-1.25, 1.25]) {
    for (const y of [1.12, 3.80]) {
      const screw = cyl(machine, 0.034, 0.034, 0.014, x, y, 1.18, steel, 16);
      screw.rotation.x = Math.PI / 2;
    }
  }

  // Frontblende & scharfes OLED-Statusdisplay
  box(machine, 2.91, 0.70, 0.15, 0, 3.49, 1.16, dark, 0.10);
  box(machine, 1.17, 0.43, 0.04, -0.10, 3.50, 1.26, black, 0.06);
  box(machine, 0.91, 0.25, 0.018, -0.10, 3.51, 1.288, mat(0x283e38, 0.15, 0.35), 0.025);
  const displayCanvas = document.createElement('canvas');
  displayCanvas.width = 512;
  displayCanvas.height = 160;
  const displayContext = displayCanvas.getContext('2d');
  const displayTexture = new THREE.CanvasTexture(displayCanvas);
  displayTexture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.89, 0.245),
    new THREE.MeshBasicMaterial({ map: displayTexture })
  );
  screen.position.set(-0.10, 3.51, 1.305);
  machine.add(screen);

  let lastDisplay = '';
  function drawDisplay(state) {
    const p = Number(state.pressure) || 0;
    const v = Number(state.volume) || 0;
    const t = Number(state.displayTemperature ?? state.temperature);
    const duty = Math.max(Number(state.heaterDuty) || 0, Number(state.steamDuty) || 0);
    const powered = state.powered !== false;
    const keyStr = `${powered}|${state.phase}|${Math.round(t)}|${p.toFixed(1)}|${Math.round(v)}|${duty > 0.05 ? 1 : 0}|${state.mode}|${Math.round(state.hotWater || 0)}`;
    if (keyStr === lastDisplay) return;
    lastDisplay = keyStr;

    const c = displayContext;
    if (!powered) {
      c.fillStyle = '#05080a';
      c.fillRect(0, 0, 512, 160);
      displayTexture.needsUpdate = true;
      return;
    }
    c.fillStyle = '#142622';
    c.fillRect(0, 0, 512, 160);

    // Kopfzeile + Heiz-Indikator
    c.fillStyle = '#92b9a6';
    c.font = 'bold 20px ui-monospace, monospace';
    c.fillText('BRUEHWERK PID', 24, 32);
    if (duty > 0.05) {
      c.fillStyle = '#ef8843';
      c.fillRect(210, 17, 14, 14);
      c.font = 'bold 16px ui-monospace, monospace';
      c.fillText('HEAT', 230, 30);
    }

    // Aktive Phase
    c.fillStyle = '#f2f7ec';
    c.font = 'bold 31px sans-serif';
    c.fillText(String(state.phase || 'Bereit').toUpperCase().slice(0, 16), 24, 80);

    // Live-Druckbalken (0..12 bar)
    c.fillStyle = '#253f38';
    c.fillRect(24, 108, 220, 16);
    c.fillStyle = p > 8.8 ? '#e39a50' : '#65b887';
    c.fillRect(24, 108, Math.min(220, (p / 12) * 220), 16);
    c.fillStyle = '#cfe0d4';
    c.font = '18px ui-monospace, monospace';
    c.fillText(`${p.toFixed(1)} bar`, 24, 146);

    // Rechts: Temperatur & Volumen
    c.textAlign = 'right';
    c.fillStyle = '#f2f7ec';
    c.font = 'bold 30px ui-monospace, monospace';
    c.fillText(Number.isFinite(t) ? `${Math.round(t)}°C` : '— °C', 488, 78);
    c.fillStyle = '#b4ccb8';
    c.font = '22px ui-monospace, monospace';
    const shown = state.mode === 'hotwater' ? Number(state.hotWater) || 0 : v;
    c.fillText(`${Math.round(shown)} ml`, 488, 138);
    c.textAlign = 'left';
    displayTexture.needsUpdate = true;
  }

  cyl(machine, 0.18, 0.18, 0.09, 1.05, 3.49, 1.28, metal).rotation.x = Math.PI / 2;
  cyl(machine, 0.095, 0.095, 0.10, 1.05, 3.49, 1.30, dark).rotation.x = Math.PI / 2;
  box(machine, 0.22, 2.85, 0.16, -1.40, 2.04, 1.15, creamLight, 0.08);
  box(machine, 0.22, 2.85, 0.16, 1.40, 2.04, 1.15, creamLight, 0.08);

  // Doppelauslauf & exakt darunter zentrierte Keramiktasse (z = 1.61)
  box(machine, 0.82, 0.43, 0.49, 0.20, 2.70, 1.34, steel, 0.12);
  box(machine, 0.66, 0.15, 0.52, 0.20, 2.49, 1.36, dark, 0.04);
  for (const x of [-0.02, 0.42]) {
    cyl(machine, 0.095, 0.075, 0.24, x, 2.35, 1.61, metal);
    cyl(machine, 0.047, 0.047, 0.04, x, 2.21, 1.61, black);
  }
  const cup = new THREE.Group();
  machine.add(cup);
  cup.position.z = 0.13; // 1.48 + 0.13 = 1.61, exakt unter den Ausläufen!

  const glaze = new THREE.MeshPhysicalMaterial({
    color: 0xe9dfc9, roughness: 0.26, clearcoat: 0.78, clearcoatRoughness: 0.16, metalness: 0,
  });
  const cupProfile = [
    [0, 0.854], [0.235, 0.854], [0.245, 0.86], [0.249, 0.88], [0.25, 0.892],
    [0.27, 0.898], [0.28, 0.906], [0.293, 0.925], [0.302, 0.953], [0.315, 1.006], [0.344, 1.12],
    [0.372, 1.25], [0.384, 1.31], [0.391, 1.351], [0.389, 1.365], [0.382, 1.374], [0.370, 1.376],
    [0.362, 1.370], [0.357, 1.357], [0.352, 1.321], [0.341, 1.268], [0.320, 1.15],
    [0.292, 1.046], [0.274, 0.99], [0.257, 0.961], [0.236, 0.95], [0.19, 0.945], [0, 0.945],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const cupBody = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 96), glaze);
  cupBody.position.set(0.20, 0, 1.48);
  cupBody.castShadow = true;
  cup.add(cupBody);

  const liquid = cyl(cup, 1, 1, 0.012, 0.20, 1, 1.48, coffee, 48);
  const cremaMaterial = mat(0xffffff, 0.025, 0.39);
  cremaMaterial.map = createCrema(THREE);
  const crema = cyl(cup, 1, 1, 0.008, 0.20, 1.009, 1.48, cremaMaterial, 48);
  const foamRipple = new THREE.MeshStandardMaterial({
    color: 0xd5a76b, roughness: 0.42, transparent: true, opacity: 0.54, depthWrite: false,
  });
  const ripples = [];
  for (const x of [-0.02, 0.42]) {
    for (let i = 0; i < 2; i += 1) {
      const wave = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.004, 6, 40), foamRipple);
      wave.rotation.x = -Math.PI / 2;
      cup.add(wave);
      ripples.push(wave);
      wave.position.set(x, 1, 1.48);
    }
  }
  const gripCurve = new THREE.CatmullRomCurve3([
    [0.537, 1.291, 1.48], [0.613, 1.318, 1.48], [0.742, 1.32, 1.48], [0.809, 1.269, 1.48],
    [0.808, 1.19, 1.48], [0.746, 1.11, 1.48], [0.626, 1.035, 1.48], [0.505, 1.013, 1.48],
  ].map((p) => new THREE.Vector3(...p)));
  const handle = new THREE.Mesh(new THREE.TubeGeometry(gripCurve, 64, 0.049, 16, false), glaze);
  handle.castShadow = true;
  cup.add(handle);

  // Dampf-Partikel über der heißen Tasse
  const steamCanvas = document.createElement('canvas');
  steamCanvas.width = steamCanvas.height = 64;
  const stx = steamCanvas.getContext('2d');
  const sGrad = stx.createRadialGradient(32, 32, 2, 32, 32, 30);
  sGrad.addColorStop(0, 'rgba(246, 245, 238, 0.42)');
  sGrad.addColorStop(0.5, 'rgba(240, 242, 236, 0.16)');
  sGrad.addColorStop(1, 'rgba(240, 242, 236, 0)');
  stx.fillStyle = sGrad;
  stx.fillRect(0, 0, 64, 64);
  const steamTex = new THREE.CanvasTexture(steamCanvas);
  const steamParticles = Array.from({ length: 10 }, (_, idx) => {
    const spMat = new THREE.SpriteMaterial({
      map: steamTex, transparent: true, opacity: 0, depthWrite: false,
    });
    const sprite = new THREE.Sprite(spMat);
    sprite.position.set(0.20, 1.45, 1.61);
    machine.add(sprite);
    return { sprite, mat: spMat, phaseOffset: idx / 10 };
  });

  // Bohnenbehälter mit einzelnen Bohnen
  cyl(machine, 0.65, 0.47, 0.59, -0.55, 4.52, -0.16, glass, 72);
  cyl(machine, 0.665, 0.665, 0.085, -0.55, 4.845, -0.16, dark, 48);
  cyl(machine, 0.43, 0.43, 0.05, -0.55, 4.23, -0.16, dark, 48);
  const beans = createBeans(THREE, machine);
  const funnelProfile = [
    [0.116, 3.955], [0.119, 4.035], [0.45, 4.257], [0.465, 4.29],
    [0.451, 4.296], [0.440, 4.267], [0.107, 4.047], [0.104, 3.955],
  ].map((p) => new THREE.Vector2(...p));
  const funnel = new THREE.Mesh(new THREE.LatheGeometry(funnelProfile, 72), steel);
  funnel.position.set(-0.55, 0, -0.16);
  machine.add(funnel);
  cyl(machine, 0.48, 0.48, 0.035, -0.55, 4.90, -0.16, steel, 48);
  cyl(machine, 0.12, 0.12, 0.07, -0.55, 4.945, -0.16, dark, 32);
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6;
    const groove = box(machine, 0.015, 0.025, 0.16, -0.55 + Math.sin(angle) * 0.31, 4.27, -0.16 + Math.cos(angle) * 0.31, steel, 0.004);
    groove.rotation.y = angle;
  }

  // Wassertank rechts
  box(machine, 0.48, 2.55, 1.65, 1.58, 2.26, -0.16, glass, 0.12);
  const tankWater = box(machine, 0.38, 1.9, 1.48, 1.60, 2.03, -0.16, water, 0.05);
  const waterSurface = box(
    machine, 0.374, 0.012, 1.468, 1.60, 2.98, -0.16,
    new THREE.MeshPhysicalMaterial({
      color: 0x82d8d6, roughness: 0.08, metalness: 0.18,
      transparent: true, opacity: 0.66, depthWrite: false, clearcoat: 1.0,
    }),
    0.004
  );
  water.opacity = 0.29;
  waterSurface.castShadow = false;
  tankWater.castShadow = false;

  const scaleCanvas = document.createElement('canvas');
  scaleCanvas.width = 256;
  scaleCanvas.height = 512;
  const scaleContext = scaleCanvas.getContext('2d');
  scaleContext.fillStyle = '#335952';
  scaleContext.font = '600 26px monospace';
  for (let i = 0; i <= 20; i += 1) {
    const y = 484 - i * 22;
    scaleContext.fillRect(6, y, i % 4 === 0 ? 49 : 19, 3);
    if (i % 4 === 0 && i > 0) scaleContext.fillText(String(i * 0.0625).replace('.', ','), 68, y + 8);
  }
  scaleContext.fillText('L', 170, 53);
  const scaleMat = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(scaleCanvas),
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const tankScale = new THREE.Mesh(new THREE.PlaneGeometry(0.51, 2.18), scaleMat);
  tankScale.rotation.y = Math.PI / 2;
  tankScale.position.set(1.86, 2.02, 0.26);
  machine.add(tankScale);
  box(machine, 0.51, 0.13, 1.68, 1.58, 3.59, -0.16, dark, 0.05);

  // Innenleben (Schnitt- & Röntgenmodus, offenes volltiefes Chassis über rear-detail.mjs)
  const internal = new THREE.Group();
  machine.add(internal);
  internal.visible = false;

  // Gerippter Aluminium-Druckguss-Thermoblock mit sichtbarer Heizwendel & Wasserkanal
  const boiler = cyl(internal, 0.39, 0.39, 1.06, -0.55, 2.25, 0.60, metal);
  cyl(internal, 0.29, 0.29, 0.12, -0.55, 2.83, 0.60, brass);
  cyl(internal, 0.29, 0.29, 0.12, -0.55, 1.67, 0.60, brass);
  for (let i = 0; i < 10; i += 1) {
    const finY = 1.80 + i * 0.10;
    const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.425, 0.024, 36), metal);
    fin.position.set(-0.55, finY, 0.60);
    internal.add(fin);
  }
  for (const y of [1.90, 2.56]) {
    cyl(internal, 0.415, 0.415, 0.06, -0.55, y, 0.60, steel);
    const screw = cyl(internal, 0.042, 0.042, 0.03, -0.55, y, 1.01, brass, 16);
    screw.rotation.x = Math.PI / 2;
  }

  // Interne Edelstahl-Wasserwendel + Heizspirale im Thermoblock
  const hotChannel = [];
  for (let i = 0; i <= 180; i += 1) {
    const angle = (i * Math.PI) / 14;
    hotChannel.push(new THREE.Vector3(-0.55 + 0.24 * Math.cos(angle), 1.80 + i * 0.0050, 0.60 + 0.24 * Math.sin(angle)));
  }
  internal.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hotChannel), 180, 0.030, 8, false),
    mat(0x9ea9a6, 0.78, 0.28)
  ));

  const heatGlow = mat(0xd5763a, 0.28, 0.34, { emissive: 0xe64e18, emissiveIntensity: 0 });
  const heaterCoilPts = [];
  for (let i = 0; i <= 160; i += 1) {
    const angle = (i * Math.PI) / 12 + Math.PI * 0.5;
    heaterCoilPts.push(new THREE.Vector3(-0.55 + 0.30 * Math.cos(angle), 1.84 + i * 0.0052, 0.60 + 0.30 * Math.sin(angle)));
  }
  internal.add(new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(heaterCoilPts), 160, 0.024, 8, false),
    heatGlow
  ));

  // Brühgruppen-Seitenführungen
  for (const x of [0.17, 0.87]) {
    cyl(internal, 0.046, 0.046, 0.92, x, 2.35, 0.70, metal);
    for (const y of [1.94, 2.76]) cyl(internal, 0.076, 0.076, 0.08, x, y, 0.70, steel);
  }
  box(internal, 0.82, 0.075, 0.25, 0.52, 1.94, 0.72, steel, 0.035);

  // Mahlwerk-Gehäuse exakt senkrecht unter dem Bohnenbehälter (-0.55, 4.52, -0.16)
  const grinder = new THREE.Group();
  grinder.position.set(-0.55, 3.46, -0.16);
  internal.add(grinder);
  const carrier = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.16, 64, 1, true, 1.4, 3.8), steel);
  carrier.position.y = 0.18;
  grinder.add(carrier);
  const upperBurr = cyl(grinder, 0.29, 0.22, 0.11, 0, 0.04, 0, metal);
  const lowerBurr = cyl(grinder, 0.24, 0.29, 0.11, 0, -0.10, 0, brass);
  pipe(internal, [[-0.55, 3.96, -0.16], [-0.55, 3.82, -0.16], [-0.55, 3.68, -0.16]], 0.12, dark);
  const chute = mat(0xc6d5ca, 0.04, 0.22, { transparent: true, opacity: 0.16, depthWrite: false });
  pipe(internal, [[-0.55, 3.18, -0.16], [-0.18, 3.04, 0.18], [0.22, 2.86, 0.56], [0.52, 2.69, 0.74]], 0.115, chute);

  // Offene Brühkammer & Kolben
  box(internal, 0.64, 0.70, 0.20, 0.52, 2.36, 0.56, steel, 0.06);
  const chamber = cyl(internal, 0.25, 0.25, 0.48, 0.52, 2.31, 0.78, glass);
  const chamberWall = new THREE.Mesh(
    new THREE.CylinderGeometry(0.263, 0.263, 0.51, 64, 1, true, Math.PI * 0.48, Math.PI * 1.13),
    steel.clone()
  );
  chamberWall.material.side = THREE.DoubleSide;
  chamberWall.position.set(0.52, 2.32, 0.78);
  internal.add(chamberWall);
  for (const y of [2.065, 2.56]) {
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.015, 8, 64), metal);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.set(0.52, y, 0.78);
    internal.add(rimRing);
  }
  const piston = new THREE.Group();
  internal.add(piston);
  cyl(piston, 0.20, 0.20, 0.10, 0.52, 2.58, 0.78, metal);
  cyl(piston, 0.065, 0.065, 0.32, 0.52, 2.78, 0.78, steel);
  const grounds = createPuckMaterial(THREE);
  const puck = cyl(internal, 0.22, 0.22, 0.20, 0.52, 2.20, 0.78, grounds);

  // Kaffeestrahlen aus den Ausläufen (exakt bei z = 1.61)
  const flowMat = mat(0x7c3e1a, 0.12, 0.22, { transparent: true, opacity: 0.92 });
  const streams = [-0.02, 0.42].map((x) => {
    const m = cyl(machine, 0.026, 0.017, 0.75, x, 1.82, 1.61, flowMat, 12);
    m.visible = false;
    return m;
  });

  // Schnitt- & Röntgenmaterialien
  const shell = machine.children.filter((o) => o !== internal && o !== cup && !streams.includes(o) && !steamParticles.some((sp) => sp.sprite === o));
  const hiddenInCut = shell.filter((o) =>
    (o.geometry?.type === 'ExtrudeGeometry' && ((o.position.y > 1 && o.position.y < 4.1 && o.position.z < 1.2 && o.position.x < 1.45) || (o.position.y > 3.1 && o.position.z > 1)))
    || o === screen
    || (o.geometry?.type === 'CylinderGeometry' && o.position.z > 1.17 && (o.position.y > 3.2 || (Math.abs(o.position.x) > 1.2 && o.position.y > 1)))
  );
  const casing = new Set(shell);
  const xrayShell = shell.filter((o) =>
    o.isMesh && o !== tankWater && o !== waterSurface && o !== beans.mesh && o.position.y > 0.9
    && (o.geometry?.type === 'ExtrudeGeometry' || o === screen || (o.geometry?.type === 'CylinderGeometry' && (o.position.y > 3.2 || (Math.abs(o.position.x) > 1.2 && o.position.z > 1))))
  );
  const shellMaterials = [...xrayShell, boiler, chamber, cupBody, handle].map((o) => {
    const original = o.material;
    const ghost = original.clone();
    ghost.transparent = true;
    ghost.depthWrite = false;
    ghost.side = THREE.DoubleSide;
    return { object: o, original, ghost, castShadow: o.castShadow };
  });

  glass.depthWrite = false;
  glass.side = THREE.DoubleSide;
  water.depthWrite = false;
  water.side = THREE.DoubleSide;

  for (const x of [-0.02, 0.42]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 8, 24), metal);
    ring.position.set(x, 2.235, 1.61);
    ring.rotation.x = Math.PI / 2;
    machine.add(ring);
  }
  for (let i = 0; i < 7; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      cyl(machine, 0.025, 0.025, 0.008, -0.35 + i * 0.18, 0.835, 1.27 + j * 0.19, black, 12);
    }
  }

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0.17;
  ground.receiveShadow = true;
  scene.add(ground);

  const mechanical = addMechanicalDetail({ THREE, internal, machine, grinder, upperBurr, lowerBurr, piston });
  const hydraulic = addHydraulicDetail({ THREE, internal, machine });
  const rear = addRearDetail({ THREE, internal });
  const controller = addControllerDetail({ THREE, internal, anchors: { ...hydraulic.anchors, ...rear.anchors } });
  const exterior = addExteriorDetail({ THREE, machine, cup });
  const system = addSystemDetail({ THREE, machine, internal });

  // Gemeinsame Rauigkeitskarte für gebürstetes Metall
  const finishCanvas = document.createElement('canvas');
  finishCanvas.width = 512;
  finishCanvas.height = 256;
  const finish = finishCanvas.getContext('2d');
  finish.fillStyle = '#dedede';
  finish.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 1) {
    seed = (seed * 16807) % 2147483647;
    const grain = 148 + (seed % 99);
    finish.fillStyle = `rgb(${grain},${grain},${grain})`;
    finish.fillRect(0, y, 512, 1);
    if (y % 7 === 0) finish.fillRect(seed % 342, (y + 1) % 256, 30 + (seed % 130), 1);
  }
  const roughMap = new THREE.CanvasTexture(finishCanvas);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;
  machine.traverse((object) => {
    const material = object.material;
    if (!object.geometry?.attributes.uv || !material?.isMeshStandardMaterial
      || material.metalness < 0.54 || material.transparent || material.roughnessMap) return;
    material.roughnessMap = roughMap;
    material.needsUpdate = true;
  });

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 192;
  const shadowContext = shadowCanvas.getContext('2d');
  const gradient = shadowContext.createRadialGradient(96, 96, 4, 96, 96, 96);
  gradient.addColorStop(0, 'rgba(12,20,18,.8)');
  gradient.addColorStop(0.6, 'rgba(12,20,18,.42)');
  gradient.addColorStop(1, 'rgba(12,20,18,0)');
  shadowContext.fillStyle = gradient;
  shadowContext.fillRect(0, 0, 192, 192);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 4.8),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false })
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.16;
  scene.add(contact);

  let current = {};
  let cut = false;
  let transparency = 0;
  let selected = '';

  const INTERNAL_FOCUS_PARTS = new Set([
    'grinder', 'heater', 'pump', 'group', 'controller', 'flowmeter', 'valve', 'hoses', 'rear', 'steam', 'trester',
    'sensors', 'powder', 'steamwand',
  ]);

  function update(state = {}) {
    needsRender ||= Boolean(state.active)
      || state.phase !== current.phase
      || Math.round(state.temperature) !== Math.round(current.temperature)
      || state.grind !== current.grind
      || state.completedShots !== current.completedShots
      || (Number(state.fanRpm) || 0) > 0
      || (Number(state.volume) > 2 && Number(state.temperature) > 55);
    current = { ...current, ...state };

    mechanical.update(current);
    hydraulic.update(current);
    rear.update(current);
    controller.update(current);
    exterior.update(current);
    needsRender = system.update(current) || needsRender;
    beans.update(current.beans ?? 180);
    drawDisplay(current);

    const t = Number(current.tank);
    if (Number.isFinite(t)) {
      const f = THREE.MathUtils.clamp(t / 1250, 0, 1);
      tankWater.visible = f > 0;
      tankWater.scale.y = f;
      tankWater.position.y = 1.08 + 0.95 * f;
      waterSurface.position.y = 1.08 + 1.9 * f;
      waterSurface.visible = f > 0;
    }

    const vol = Number(current.volume);
    const level = THREE.MathUtils.clamp((Number.isFinite(vol) ? vol : 0) / 120, 0, 1);
    liquid.position.y = 0.96 + level * 0.37;
    crema.position.y = liquid.position.y + 0.009;
    const radius = 0.255 + level * 0.073;
    liquid.scale.set(radius, 1, radius);
    crema.scale.set(radius * 0.94, 1, radius * 0.94);
    liquid.visible = crema.visible = level > 0.01;

    const flowing = Number(current.spoutFlow ?? current.flow) > 0.05;
    streams.forEach((s) => { s.visible = flowing; });

    const temperature = Number(current.temperature);
    const duty = THREE.MathUtils.clamp(Number(current.heaterDuty) || 0, 0, 1);
    const tempGlow = Number.isFinite(temperature) ? THREE.MathUtils.clamp((temperature - 35) / 85, 0, 0.75) : 0;
    heatGlow.emissiveIntensity = Math.min(1.1, tempGlow + duty * 0.55);

    const pressure = Number(current.pressure);
    flowMat.roughness = Number.isFinite(pressure) ? THREE.MathUtils.clamp(0.4 - pressure * 0.015, 0.12, 0.4) : 0.22;
  }

  function syncView() {
    needsRender = true;
    internal.visible = cut || transparency > 0;
    const internalFocus = INTERNAL_FOCUS_PARTS.has(selected);
    exterior.setView(cut, internalFocus && transparency > 0 ? Math.max(transparency, 0.96) : transparency);
    system.setView(cut, transparency, internalFocus);
    const behindTank = selected === 'controller';
    water.opacity = behindTank ? 0.018 : 0.29;
    waterSurface.material.opacity = behindTank ? 0.03 : 0.66;
    tankScale.visible = !behindTank;
    scaleMat.opacity = 1 - transparency * 0.45;
    hiddenInCut.forEach((object) => { object.visible = !cut; });
    for (const item of shellMaterials) {
      const { object, original, ghost } = item;
      const isCupPart = object === cupBody || object === handle;
      const transparent = transparency > 0 && !(selected === 'cup' && isCupPart);
      const macro = INTERNAL_FOCUS_PARTS.has(selected);
      ghost.opacity = original.opacity * (1 - transparency) ** 1.6;
      if (macro && casing.has(object)) ghost.opacity *= 0.065;
      if (object === screen) object.visible = !cut && !(macro && transparent);
      object.material = transparent ? ghost : original;
      object.castShadow = transparent ? false : item.castShadow;
      object.renderOrder = transparent ? (object.parent === internal ? 1 : 2) : 0;
    }
  }

  function setCutaway(on) { cut = Boolean(on); syncView(); }
  function setTransparency(value) { transparency = THREE.MathUtils.clamp(Number(value) || 0, 0, 1); syncView(); }

  let cameraGoal = null;
  let targetGoal = null;
  const parts = {
    grinder: [[-0.55, 3.46, -0.16], [-1.55, 0.55, 1.85]],
    controller: [[1.14, 2.45, -0.35], [2.65, 0.22, 0.30]],
    heater: [[-0.58, 2.27, 0.68], [-1.05, 0.30, 2.15]],
    pump: [[0.72, 1.38, 0.88], [0.55, 0.36, 1.95]],
    flowmeter: [[1.08, 1.38, 0.70], [1.45, 0.42, 1.55]],
    valve: [[0.28, 2.20, 0.90], [0.65, 0.45, 2.35]],
    hoses: [[0.25, 2.05, 0.82], [0.65, 0.55, 3.10]],
    rear: [[0.0, 2.38, -0.78], [-1.45, 0.60, -3.45]],
    steam: [[-0.68, 2.38, -0.72], [-1.65, 0.40, -1.75]],
    trester: [[0.34, 1.48, -0.08], [0.95, 1.10, 2.05]],
    group: [[0.52, 2.38, 0.78], [0.60, 0.42, 1.75]],
    cup: [[0.20, 1.45, 1.61], [0.85, 0.58, 2.25]],
    hopper: [[-0.55, 4.38, -0.16], [0.88, 0.56, 2.38]],
    service: [[0, 2.25, -1.34], [-1.02, 0.31, -3.25]],
    ui: [[-0.2, 3.48, 1.25], [0.45, 0.12, 2.7]],
    steamwand: [[-0.62, 2.05, 1.3], [-1.05, 0.25, 3.3]],
    sensors: [[0.2, 1.9, 0.1], [3.3, 1.9, 4.3]],
    powder: [[0.35, 3.85, 0.35], [1.35, 1.25, 2.3]],
    tank: [[1.58, 1.85, -0.1], [1.75, 0.35, 3.1]],
    drip: [[0.4, 0.9, 1.5], [1.05, 1.05, 2.1]],
  };

  function focusPart(key) {
    if (!parts[key]) return;
    selected = key;
    syncView();
    needsRender = true;
    const [target, offset] = parts[key];
    targetGoal = new THREE.Vector3(...target);
    cameraGoal = targetGoal.clone().add(new THREE.Vector3(...offset));
  }

  function resetView() {
    selected = '';
    syncView();
    needsRender = true;
    cameraGoal = new THREE.Vector3(4.56, 3.86, 8.37);
    targetGoal = new THREE.Vector3(0, 2.5, 0);
  }

  const markers = [...document.querySelectorAll('[data-focus]')].map((button) => ({
    button,
    location: new THREE.Vector3(...parts[button.dataset.focus][0]),
  }));
  const projected = new THREE.Vector3();

  function placeMarkers() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    for (const { button, location } of markers) {
      button.hidden = Boolean(selected) || !internal.visible || w < 650 || controls.getDistance() < 6;
      if (button.hidden) continue;
      projected.copy(location).project(camera);
      button.style.left = `${((projected.x + 1) * w) / 2}px`;
      button.style.top = `${((1 - projected.y) * h) / 2}px`;
    }
  }

  resetView();

  function resize() {
    needsRender = true;
    const w = container.clientWidth || 600;
    const h = container.clientHeight || 480;
    camera.aspect = w / h;
    // Bauteil-Leiste links: Bildmitte um die halbe Leistenbreite nach rechts verschieben
    const shift = w >= 820 ? 80 : 0;
    if (shift) camera.setViewOffset(w, h, -shift, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  update({});

  let lastFrame = performance.now();
  controls.addEventListener('change', () => { needsRender = true; });
  controls.addEventListener('start', () => { cameraGoal = null; targetGoal = null; });

  function animate() {
    if (!container.isConnected) {
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      return;
    }
    requestAnimationFrame(animate);
    const now = performance.now();
    const blend = 1 - Math.exp(-Math.min(1, (now - lastFrame) / 1000) * 5.5);
    lastFrame = now;

    if (cameraGoal) {
      camera.position.lerp(cameraGoal, blend);
      controls.target.lerp(targetGoal, blend);
      if (camera.position.distanceTo(cameraGoal) < 0.01 && controls.target.distanceTo(targetGoal) < 0.01) {
        camera.position.copy(cameraGoal);
        controls.target.copy(targetGoal);
        cameraGoal = null;
        targetGoal = null;
      }
    }
    controls.update();

    const steaming = (Number(current.volume) || 0) > 2 && (Number(current.puckTemperature) || 22) > 52;
    const fanSpinning = (Number(current.fanRpm) || 0) > 0;
    const systemBusy = system.animate(now);
    const continuousAnim = Boolean(current.active) || steaming || fanSpinning || systemBusy;
    if (!needsRender && !cameraGoal && !continuousAnim) return;
    needsRender = false;

    // Während aktivem Betrieb auch Hydraulik (Turbinenrad, Schläuche, Pumpe) & Lüfter flüssig auf 60fps halten
    if (continuousAnim) {
      hydraulic.update(current);
      rear.update(current);
    }

    const elapsed = current.phaseElapsed || 0;
    if (current.phase === 'Mahlen') {
      upperBurr.rotation.y = elapsed * 14;
      lowerBurr.rotation.y = -elapsed * 6;
    }

    const compressed = ['Vorbrühen', 'Extraktion', 'Nachlauf'].includes(current.phase);
    const compaction = THREE.MathUtils.clamp(current.compression || 0, 0, 1);
    puck.scale.y = 1 - 0.6 * compaction;
    puck.position.y = 2.10 + 0.10 * puck.scale.y;
    const contactOffset = puck.position.y + 0.10 * puck.scale.y - 2.510;
    const ejecting = current.phase === 'Auswurf';
    piston.position.y = current.phase === 'Pressen'
      ? contactOffset * Math.min(1, elapsed / 0.28)
      : compressed ? contactOffset
        : ejecting ? contactOffset * Math.max(0, 1 - elapsed / 0.5) : 0;

    const flow = current.flow || 0;
    const time = current.elapsed || 0;
    const width = Math.sqrt(Math.min(6, Math.max(flow, Number(current.spoutFlow) || 0)) / 3);
    const grinding = current.phase === 'Mahlen';
    const filled = compressed || current.phase === 'Pressen';
    // Auswurf: Kolben hebt ab, Abstreifer schiebt den Puck zur Trester-Rutsche
    const slide = ejecting ? THREE.MathUtils.clamp((elapsed - 0.35) / 0.6, 0, 1) : 0;
    puck.visible = filled || grinding || (ejecting && slide < 1);
    puck.position.z = 0.78 - 0.4 * slide;
    if (ejecting) {
      puck.scale.y = 0.4;
      puck.position.y = 2.14 - 0.12 * slide * slide;
    }
    const wetness = Math.min(1, (current.retainedWater || 0) / 8);
    grounds.roughness = 0.90 - 0.44 * wetness;
    grounds.color.setRGB(1 - 0.53 * wetness, 1 - 0.58 * wetness, 1 - 0.64 * wetness);
    if (grinding) {
      puck.scale.y = Math.max(0.005, Math.min(1, elapsed * 0.43));
      puck.position.y = 2.10 + 0.10 * puck.scale.y;
    }

    crema.rotation.y = (current.volume || 0) * 0.015;
    for (let index = 0; index < ripples.length; index += 1) {
      const wave = ripples[index];
      wave.visible = flow > 0.25 && liquid.visible;
      const age = (time * (1.5 + 0.18 * flow) + index * 0.5) % 1;
      wave.scale.setScalar(0.2 + 0.98 * age);
      wave.position.y = crema.position.y + 0.005;
    }

    const streamTop = 2.21;
    const streamBottom = liquid.visible ? liquid.position.y : 0.94;
    const streamLength = Math.max(0.01, streamTop - streamBottom);
    for (const stream of streams) {
      stream.scale.x = stream.scale.z = width;
      stream.scale.y = streamLength / 0.75;
      stream.position.y = (streamTop + streamBottom) / 2;
    }

    // Aufsteigender Dampf über heißer Tasse
    const clockSec = now * 0.001;
    for (const sp of steamParticles) {
      if (!steaming) {
        sp.mat.opacity = 0;
        sp.sprite.visible = false;
        continue;
      }
      sp.sprite.visible = true;
      const age = (clockSec * 0.42 + sp.phaseOffset) % 1;
      const baseY = (liquid.visible ? liquid.position.y : 1.0) + 0.16;
      sp.sprite.position.set(
        0.20 + Math.sin(age * 5.5 + sp.phaseOffset * 12) * (0.04 + age * 0.12),
        baseY + age * 0.78,
        1.61 + Math.cos(age * 4.2 + sp.phaseOffset * 9) * (0.03 + age * 0.08)
      );
      const s = 0.16 + age * 0.34;
      sp.sprite.scale.set(s, s, 1);
      sp.mat.opacity = Math.sin(age * Math.PI) * 0.38;
    }

    renderer.render(scene, camera);
    placeMarkers();
  }

  // Klickbare Bedienelemente an der Maschine (Tasten, Drehgeber, Wählrad, Pulverdeckel)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDown = null;
  let actionHandler = null;
  let lastHover = 0;
  const shown = (object) => {
    for (let o = object; o; o = o.parent) if (!o.visible) return false;
    return true;
  };
  function pick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(system.clickables.filter(shown), false)[0];
    return hit?.object.userData.action || null;
  }
  renderer.domElement.addEventListener('pointerdown', (event) => {
    pointerDown = [event.clientX, event.clientY];
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!pointerDown) return;
    const moved = Math.hypot(event.clientX - pointerDown[0], event.clientY - pointerDown[1]);
    pointerDown = null;
    if (moved > 6) return;
    const action = pick(event);
    if (!action) return;
    system.press(action);
    needsRender = true;
    actionHandler?.(action);
  });
  renderer.domElement.addEventListener('pointermove', (event) => {
    if (event.buttons || performance.now() - lastHover < 60) return;
    lastHover = performance.now();
    renderer.domElement.style.cursor = pick(event) ? 'pointer' : '';
  });
  function onAction(handler) { actionHandler = handler; }

  animate();
  return { update, setCutaway, setTransparency, resetView, focusPart, onAction };
}
