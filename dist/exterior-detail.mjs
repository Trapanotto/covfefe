// Manufactured exterior details for the coffee machine. All visible elements are geometry;
// canvas textures are limited to fine surface grain and printed component labels.
export function addExteriorDetail({ THREE, machine, cup }) {
  if (!THREE || !machine?.isObject3D) throw new TypeError("THREE und eine Maschinen-Group werden benötigt.");

  const materials = [];
  const mat = (color, metalness, roughness, extra = {}) => {
    const value = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    materials.push(value);
    return value;
  };
  const panelMaterial = mat(0xe1dfd2, 0.12, 0.42);
  const satinMaterial = mat(0xabb2ad, 0.76, 0.28);
  const darkMaterial = mat(0x252d2b, 0.34, 0.34);
  const recessMaterial = mat(0x111817, 0.18, 0.47);
  const screwMaterial = mat(0x7e8984, 0.86, 0.23);
  const gasketMaterial = mat(0x303835, 0.1, 0.58);
  const inkMaterial = mat(0xe9e7dc, 0.12, 0.42);
  const ledMaterial = mat(0x4c9b65, 0.12, 0.24, { emissive: 0x1d7037, emissiveIntensity: 0.38 });

  // Subtle molded resin grain: the same canvas supplies color variation and a very shallow bump.
  const grainCanvas = document.createElement("canvas");
  grainCanvas.width = grainCanvas.height = 256;
  const grain = grainCanvas.getContext("2d");
  grain.fillStyle = "#bcbdb6";
  grain.fillRect(0, 0, 256, 256);
  let seed = 0x31a7;
  for (let i = 0; i < 3500; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed & 255;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed & 255;
    const light = 125 + (seed & 63);
    grain.fillStyle = `rgba(${light},${light},${light},0.17)`;
    grain.fillRect(x, y, 1, 1);
  }
  // Fine directional tooling marks read as satin injection-mold texture in close views.
  for (let y = 3; y < 256; y += 7) {
    grain.fillStyle = "rgba(80,88,83,.055)";
    grain.fillRect(0, y, 256, 1);
  }
  const grainTexture = new THREE.CanvasTexture(grainCanvas);
  grainTexture.wrapS = grainTexture.wrapT = THREE.RepeatWrapping;
  grainTexture.repeat.set(2, 2);
  grainTexture.colorSpace = THREE.SRGBColorSpace;
  const texturedPanel = panelMaterial.clone();
  texturedPanel.map = grainTexture;
  texturedPanel.bumpMap = grainTexture;
  texturedPanel.bumpScale = 0.009;
  texturedPanel.needsUpdate = true;
  materials.push(texturedPanel);

  function roundedShape(width, height, radius) {
    const x = -width / 2, y = -height / 2, r = Math.min(radius, width / 2, height / 2);
    const shape = new THREE.Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + width - r, y); shape.quadraticCurveTo(x + width, y, x + width, y + r);
    shape.lineTo(x + width, y + height - r); shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    shape.lineTo(x + r, y + height); shape.quadraticCurveTo(x, y + height, x, y + height - r);
    shape.lineTo(x, y + r); shape.quadraticCurveTo(x, y, x + r, y);
    return shape;
  }

  function plate(parent, width, height, depth, radius, material, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedShape(width, height, radius), {
      depth, bevelEnabled: true, bevelSegments: 2,
      bevelThickness: Math.min(0.008, depth * 0.3), bevelSize: Math.min(0.008, depth * 0.3), curveSegments: 5,
    }), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function box(parent, width, height, depth, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function axialCylinder(parent, radius, length, x, y, z, material, segments = 24) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, segments), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function torxShape(outer = 0.014, inner = 0.009) {
    const shape = new THREE.Shape();
    for (let i = 0; i < 12; i += 1) {
      const angle = i * Math.PI / 6 - Math.PI / 2;
      const radius = i % 2 ? inner : outer;
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }

  function fastener(parent, x, y, z, style = "torx") {
    axialCylinder(parent, 0.034, 0.012, x, y, z + 0.006, screwMaterial, 32);
    if (style === "torx") {
      const socket = new THREE.Mesh(new THREE.ExtrudeGeometry(torxShape(), {
        depth: 0.0015, bevelEnabled: false, curveSegments: 2,
      }), recessMaterial);
      socket.position.set(x, y, z + 0.011);
      parent.add(socket);
    } else {
      box(parent, 0.042, 0.004, 0.002, x, y, z + 0.012, recessMaterial);
    }
  }

  function printedLabel(parent, x, y, z, rotateZ = 0) {
    const canvas = document.createElement("canvas");
    canvas.width = 384; canvas.height = 144;
    const c = canvas.getContext("2d");
    c.fillStyle = "#26332e"; c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = "#d7dfd5"; c.font = "600 20px system-ui, sans-serif"; c.fillText("KAFFEE LABOR", 18, 31);
    c.fillStyle = "#aabbb0"; c.font = "15px ui-monospace, monospace"; c.fillText("BREW UNIT  /  230 V", 18, 61);
    c.fillStyle = "#b99161"; c.fillRect(18, 77, 348, 2);
    c.fillStyle = "#d7dfd5"; c.font = "13px ui-monospace, monospace"; c.fillText("SERVICE  ·  RINSE  ·  9 bar", 18, 108);
    c.fillStyle = "#84968a"; c.font = "11px ui-monospace, monospace"; c.fillText("REV. 03   IPX1", 18, 130);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const labelMaterial = mat(0xffffff, 0.08, 0.4, { map: texture, side: THREE.DoubleSide });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.145), labelMaterial);
    label.position.set(x, y, z);
    label.rotation.z = rotateZ;
    parent.add(label);
  }

  // Local side coordinates: local z points outward; local x runs along the machine depth.
  // The right flank is prominent in the default front-right orbit, while the opposite flank
  // remains equally detailed for a full user-controlled turn-around.
  const sideAssemblies = [];
  for (const sign of [-1, 1]) {
    const side = new THREE.Group();
    side.position.set(sign * 1.565, 0, 0);
    side.rotation.y = sign * Math.PI / 2;
    machine.add(side);
    sideAssemblies.push(side);

    // Rear and lower louvres: repeated recessed apertures and inset backing are real geometry.
    // Rechts liegt der Wassertank (z -0.98..0.66) vor der Flanke: dort nur schmale Lüftungsfelder
    // im freien Streifen hinter dem Tank, keine Servicetür.
    const tankSide = sign > 0;
    const louvres = tankSide
      ? [[1.16, 3.54, 2, 3], [1.16, 1.02, 2, 2]]
      : [[-sign * -1.05, 3.54, 8, 3], [-sign * 0.98, 1.02, 7, 2]];
    for (const [u0, y0, columns, rows] of louvres) {
      const width = columns * 0.105 + 0.08;
      plate(side, width, rows * 0.052 + 0.07, 0.018, 0.035, darkMaterial, u0, y0, 0.006);
      const aperture = new THREE.InstancedMesh(new THREE.BoxGeometry(0.079, 0.014, 0.006), recessMaterial, columns * rows);
      const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.056, 0.004, 0.004), satinMaterial, columns * rows);
      const dummy = new THREE.Object3D();
      let index = 0;
      for (let row = 0; row < rows; row += 1) for (let col = 0; col < columns; col += 1) {
        const x = u0 - ((columns - 1) * 0.105) / 2 + col * 0.105;
        const y = y0 + ((rows - 1) * 0.052) / 2 - row * 0.052;
        dummy.position.set(x, y, 0.028); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); aperture.setMatrixAt(index, dummy.matrix);
        dummy.position.set(x, y - 0.004, 0.034); dummy.rotation.z = -0.11; dummy.updateMatrix(); slats.setMatrixAt(index, dummy.matrix);
        index += 1;
      }
      aperture.instanceMatrix.needsUpdate = slats.instanceMatrix.needsUpdate = true;
      side.add(aperture, slats);
    }
    if (tankSide) continue;

    // Framed service hatch, perimeter gasket, and a two-piece rotary latch.
    const hatchU = -sign * -0.27;
    const hatchY = 2.34;
    plate(side, 0.92, 1.32, 0.022, 0.075, satinMaterial, hatchU, hatchY, 0.012);
    plate(side, 0.872, 1.272, 0.012, 0.062, gasketMaterial, hatchU, hatchY, 0.034);
    plate(side, 0.84, 1.24, 0.018, 0.052, texturedPanel, hatchU, hatchY, 0.042);
    // Shallow folded reinforcement lips along the access-door edge.
    box(side, 0.022, 1.12, 0.014, hatchU + 0.385, hatchY, 0.064, satinMaterial);
    box(side, 0.022, 1.12, 0.014, hatchU - 0.385, hatchY, 0.064, satinMaterial);

    for (const du of [-0.34, 0.34]) for (const dy of [-0.52, 0.52]) {
      fastener(side, hatchU + du, hatchY + dy, 0.063, (Math.abs(du + dy) < 0.001) ? "slotted" : "torx");
    }

    const latchU = hatchU + 0.27;
    box(side, 0.12, 0.21, 0.022, latchU, hatchY, 0.064, darkMaterial);
    axialCylinder(side, 0.043, 0.025, latchU, hatchY + 0.035, 0.078, screwMaterial, 32);
    const lever = box(side, 0.022, 0.105, 0.022, latchU, hatchY - 0.034, 0.09, satinMaterial);
    lever.rotation.z = -0.22;
    axialCylinder(side, 0.013, 0.028, latchU, hatchY - 0.095, 0.087, darkMaterial, 20);

    // Small service indicator and legible printed panel marking.
    box(side, 0.32, 0.19, 0.018, hatchU, 1.46, 0.043, darkMaterial);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), ledMaterial);
    led.position.set(hatchU - 0.105, 1.46, 0.075);
    side.add(led);
    side.userData.statusLed = ledMaterial;
    printedLabel(side, hatchU + 0.09, 1.46, 0.054);
    // A small raised index mark shows the service panel's closed/locked position.
    box(side, 0.006, 0.07, 0.008, hatchU + 0.34, hatchY + 0.43, 0.071, screwMaterial);
  }

  // Rear service panel and exhaust: oriented toward negative Z for a distinct rear orbit view.
  const rear = new THREE.Group();
  rear.position.set(0, 0, -1.345);
  rear.rotation.y = Math.PI;
  machine.add(rear);
  sideAssemblies.push(rear);
  plate(rear, 2.85, 2.76, 0.018, 0.08, panelMaterial, 0, 2.35, 0.008);
  plate(rear, 1.62, 0.78, 0.014, 0.06, darkMaterial, 0, 3.30, 0.032);
  const rearVents = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.018, 0.006), recessMaterial, 32);
  const rearSlats = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.004, 0.004), satinMaterial, 32);
  const dummy = new THREE.Object3D();
  let n = 0;
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 8; col += 1) {
    const x = -0.62 + col * 0.177, y = 3.54 - row * 0.15;
    dummy.position.set(x, y, 0.055); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); rearVents.setMatrixAt(n, dummy.matrix);
    dummy.position.set(x, y - 0.005, 0.06); dummy.rotation.z = -0.08; dummy.updateMatrix(); rearSlats.setMatrixAt(n, dummy.matrix);
    n += 1;
  }
  rearVents.instanceMatrix.needsUpdate = rearSlats.instanceMatrix.needsUpdate = true;
  rear.add(rearVents, rearSlats);
  plate(rear, 0.78, 1.1, 0.018, 0.055, texturedPanel, -0.72, 2.18, 0.035);
  for (const x of [-1.25, 1.25]) for (const y of [1.14, 3.58]) fastener(rear, x, y, 0.046, "torx");
  box(rear, 0.55, 0.16, 0.012, 0.72, 2.17, 0.055, darkMaterial);
  printedLabel(rear, 0.72, 2.17, 0.064);

  // Rear mains inlet: chamfered socket mouth, recessed contact cavity and three blades.
  const inlet=new THREE.Group();
  inlet.position.set(.28,1.63,.045);
  rear.add(inlet);
  plate(inlet,.63,.29,.025,.035,darkMaterial,0,0,0);
  const mouth=new THREE.Shape();
  const contour=[[-.20,-.105],[.20,-.105],[.20,.035],[.135,.107],[-.135,.107],[-.20,.035]];
  contour.forEach(([x,y],index)=>index?mouth.lineTo(x,y):mouth.moveTo(x,y));
  mouth.closePath();
  const cavity=new THREE.Path();
  [...contour].reverse().forEach(([x,y],index)=>index?cavity.lineTo(x*.86,y*.77):cavity.moveTo(x*.86,y*.77));
  cavity.closePath();mouth.holes.push(cavity);
  const socketFrame=new THREE.Mesh(new THREE.ExtrudeGeometry(mouth,{depth:.038,
    bevelEnabled:true,bevelThickness:.004,bevelSize:.004,bevelSegments:2}),satinMaterial);
  socketFrame.position.z=.027;inlet.add(socketFrame);
  for(const [x,y] of [[-.081,-.027],[.081,-.027],[0,.039]])
    box(inlet,.014,.043,.033,x,y,.045,screwMaterial);
  for(const x of [-.256,.256])fastener(inlet,x,0,.035,'torx');
  plate(rear,.18,.27,.026,.026,darkMaterial,.75,1.62,.05);
  const rocker=box(rear,.126,.185,.035,.75,1.62,.086,gasketMaterial);
  rocker.rotation.x=.21;
  box(rear,.008,.034,.005,.75,1.665,.109,inkMaterial);
  // Lower access door, gasket and removable screws sit proud of the service skin.
  plate(rear,.78,1.10,.013,.045,gasketMaterial,-.72,2.18,.059);
  plate(rear,.745,1.065,.022,.038,texturedPanel,-.72,2.18,.073);
  for(const x of [-1.02,-.42])for(const y of [1.74,2.62])fastener(rear,x,y,.097,'torx');
  box(rear,.23,.036,.045,-.72,2.54,.106,darkMaterial);

  // Drainage openings and rolled edges on the actual tray plane; each is an instanced recess.
  const trayCenters = [];
  for (let col = 0; col < 7; col += 1) for (let row = 0; row < 3; row += 1) {
    trayCenters.push([-0.35 + col * 0.18, 1.27 + row * 0.19]);
  }
  const rims = new THREE.InstancedMesh(new THREE.TorusGeometry(0.031, 0.0035, 6, 20), satinMaterial, trayCenters.length);
  const trayDummy = new THREE.Object3D();
  trayCenters.forEach(([x, z], index) => {
    trayDummy.position.set(x, 0.846, z); trayDummy.rotation.set(Math.PI / 2, 0, 0); trayDummy.updateMatrix(); rims.setMatrixAt(index, trayDummy.matrix);
  });
  rims.instanceMatrix.needsUpdate = true;
  machine.add(rims);

  // Fine ceramic foot and twin underglaze bands belong to the existing removable cup mesh.
  let cupDetails = null;
  if (cup?.isObject3D) {
    cupDetails = new THREE.Group();
    cup.add(cupDetails);
    const ceramic = mat(0x9a6c45, 0.08, 0.34);
    for (const [radius, tube, y] of [[0.285, 0.009, 0.91], [0.35, 0.006, 1.295], [0.356, 0.004, 1.318]]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 56), ceramic);
      band.rotation.x = Math.PI / 2;
      band.position.set(0.20, y, 1.48);
      cupDetails.add(band);
    }
  }

  let cutaway = false;
  let transparency = 0;
  function setView(cut, amount = 0) {
    cutaway = Boolean(cut);
    transparency = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    const opacity = (1 - transparency) ** 1.6;
    for (const root of sideAssemblies) root.visible = !cutaway && opacity > 0.005;
    if (cupDetails) cupDetails.visible = !cutaway && opacity > 0.005;
    rims.visible = !cutaway && opacity > 0.005;
    for (const material of materials) {
      material.transparent = opacity < 0.999;
      material.opacity = opacity;
      material.depthWrite = opacity >= 0.999;
      material.needsUpdate = true;
    }
    // InstancedMesh materials share the owned detail material and follow the same fade.
    for (const object of [rims, ...sideAssemblies]) object.traverse((child) => {
      if (child.isMesh && child.material && !materials.includes(child.material)) {
        child.material.transparent = opacity < 0.999;
        child.material.opacity = opacity;
        child.material.depthWrite = opacity >= 0.999;
      }
    });
  }

  function update(state = {}) {
    const phase = String(state.phase || "Bereit");
    const active = Boolean(state.active);
    const trouble = /nachfüllen|fehler/i.test(phase);
    const color = trouble ? 0xb54d35 : active ? (phase === "Mahlen" ? 0xd59a4b : 0x4d9a68) : 0x64766b;
    for (const root of sideAssemblies) {
      const led = root.userData.statusLed;
      if (!led) continue;
      led.color.setHex(color);
      led.emissive.setHex(trouble ? 0x712015 : active ? 0x1d7037 : 0x26362b);
      led.emissiveIntensity = active ? 0.75 : 0.16;
    }
  }

  setView(false, 0);
  return { update, setView };
}
