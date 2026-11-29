// Mechanische Detailbaugruppe: Konische Mahlkegel mit Einstellring & Schneckengetriebemotor,
// Förderschnecke mit Granulat, Brühgruppen-Spindelantrieb mit Endschaltern,
// doppelte Silikon-Kolbendichtungen und gelochtes Edelstahl-Duschsieb.
export function addMechanicalDetail({ THREE, internal, machine, grinder, upperBurr, lowerBurr, piston }) {
  const standard = (color, metalness = 0.7, roughness = 0.32) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });

  const steel = standard(0xaeb8b3, 0.88, 0.24);
  const dark = standard(0x2c3431, 0.65, 0.40);
  const brass = standard(0xbe8d52, 0.80, 0.28);
  const rubber = standard(0x1f2523, 0.08, 0.72);
  const siliconeRed = standard(0xa8382a, 0.06, 0.45);
  const copper = standard(0xb56634, 0.78, 0.28);
  const coffee = standard(0x684027, 0.05, 0.65);

  const add = (parent, geometry, material, x, y, z) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cylinder = (parent, r1, r2, h, x, y, z, material, n = 32) =>
    add(parent, new THREE.CylinderGeometry(r1, r2, h, n), material, x, y, z);
  const ring = (parent, r, t, x, y, z, material) => {
    const m = add(parent, new THREE.TorusGeometry(r, t, 10, 48), material, x, y, z);
    m.rotation.x = Math.PI / 2;
    return m;
  };
  const instances = (parent, geometry, material, count, place) => {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      place(dummy, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Konische Mahlkegel mit gekrümmten Schneidnuten
  function burrGeometry(top, bottom, height, teeth, twist, invert = false) {
    const radial = 288;
    const vertical = 24;
    const positions = [];
    const indices = [];
    for (let j = 0; j <= vertical; j += 1) {
      const v = j / vertical;
      const y = (v - 0.5) * height;
      for (let i = 0; i <= radial; i += 1) {
        const angle = (i / radial) * Math.PI * 2;
        const phase = ((angle / (Math.PI * 2) * teeth + v * twist) % 1 + 1) % 1;
        const flute = phase < 0.12 ? phase / 0.12
          : phase < 0.42 ? 1
            : phase < 0.9 ? Math.pow(1 - (phase - 0.42) / 0.48, 1.5) : 0;
        const radius = bottom + (top - bottom) * v - (invert ? -0.052 : 0.052) * flute;
        positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      }
    }
    for (let j = 0; j < vertical; j += 1) {
      for (let i = 0; i < radial; i += 1) {
        const a = j * (radial + 1) + i;
        const b = a + radial + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  for (const child of [...lowerBurr.children]) {
    lowerBurr.remove(child);
    child.geometry?.dispose();
  }
  upperBurr.geometry.dispose();
  upperBurr.geometry = burrGeometry(0.16, 0.255, 0.18, 12, 0.85);
  lowerBurr.geometry.dispose();
  lowerBurr.geometry = burrGeometry(0.30, 0.24, 0.18, 16, -0.8);

  cylinder(upperBurr, 0.065, 0.105, 0.23, 0, 0.16, 0, steel, 32);
  cylinder(upperBurr, 0.12, 0.12, 0.045, 0, 0.29, 0, dark, 32);
  ring(upperBurr, 0.095, 0.012, 0, 0.32, 0, brass);
  ring(lowerBurr, 0.275, 0.016, 0, -0.075, 0, dark);

  // Drehbarer Mahlgrad-Einstellring (1..9) auf dem Mahlwerk-Träger
  const grindRing = new THREE.Group();
  grindRing.position.set(0, 0.22, 0);
  grinder.add(grindRing);
  ring(grindRing, 0.315, 0.024, 0, 0.02, 0, brass);
  instances(grindRing, new THREE.BoxGeometry(0.013, 0.068, 0.016), dark, 48, (d, i) => {
    const a = (i * Math.PI * 2) / 48;
    d.position.set(Math.sin(a) * 0.322, -0.015, Math.cos(a) * 0.322);
    d.rotation.set(0, a, 0);
    d.scale.set(1, 1, 1);
  });
  // Deutliche Markiernase am Einstellring
  add(grindRing, new THREE.BoxGeometry(0.036, 0.052, 0.055), siliconeRed, 0, 0.02, 0.335);
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    cylinder(grinder, 0.024, 0.024, 0.018, Math.sin(a) * 0.27, 0.255, Math.cos(a) * 0.27, steel, 12);
  }

  // DC-Mahlwerksmotor & Schneckengetriebegehäuse seitlich am Mahlwerk (Ziel für J6-Kabel)
  const grinderMotor = new THREE.Group();
  grinderMotor.position.set(0.36, 0.02, -0.16);
  grinder.add(grinderMotor);
  const gmBody = cylinder(grinderMotor, 0.145, 0.145, 0.36, 0.08, 0, 0, dark, 28);
  gmBody.rotation.z = Math.PI / 2;
  const gmCap = cylinder(grinderMotor, 0.148, 0.135, 0.06, 0.26, 0, 0, steel, 28);
  gmCap.rotation.z = Math.PI / 2;
  // Schneckengetriebeblock zwischen Motor und unterem Mahlkegel
  add(grinderMotor, new THREE.BoxGeometry(0.22, 0.19, 0.22), steel, -0.18, -0.04, 0.08);
  add(grinderMotor, new THREE.BoxGeometry(0.05, 0.06, 0.06), copper, 0.26, 0.04, 0);

  // Diagonale Förderschnecke vom Mahlwerk (-0.55, 3.18, -0.16) vorwärts in die Brühkammer (0.42, 2.74, 0.72)
  const start = new THREE.Vector3(-0.55, 3.18, -0.16);
  const end = new THREE.Vector3(0.42, 2.74, 0.72);
  const axis = end.clone().sub(start);
  const direction = axis.clone().normalize();
  const ref = Math.abs(direction.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(direction, ref).normalize();
  const v = new THREE.Vector3().crossVectors(direction, u).normalize();
  const shaft = cylinder(internal, 0.025, 0.025, axis.length(), 0, 0, 0, dark, 20);
  shaft.position.copy(start).add(end).multiplyScalar(0.5);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);

  const vertices = [];
  const faces = [];
  const steps = 240;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = t * Math.PI * 12;
    const center = start.clone().addScaledVector(axis, t);
    const radial = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
    for (const r of [0.028, 0.095]) {
      const p = center.clone().addScaledVector(radial, r);
      vertices.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < steps; i += 1) {
    const n = i * 2;
    faces.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const screwGeo = new THREE.BufferGeometry();
  screwGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  screwGeo.setIndex(faces);
  screwGeo.computeVertexNormals();
  const screwMaterial = steel.clone();
  screwMaterial.side = THREE.DoubleSide;
  add(internal, screwGeo, screwMaterial, 0, 0, 0);

  const granules = instances(internal, new THREE.IcosahedronGeometry(0.022, 1), coffee, 36, (d, i) => {
    d.position.copy(start);
    d.rotation.set(i * 0.7, i * 0.4, i * 0.9);
    d.scale.set(1, 0.75, 1.2);
  });
  granules.visible = false;

  // Brühgruppen-Kolben mit doppelten roten Silikon-O-Ringen & Rückstellfeder
  ring(piston, 0.20, 0.022, 0.52, 2.525, 0.78, siliconeRed);
  ring(piston, 0.20, 0.020, 0.52, 2.568, 0.78, siliconeRed);
  ring(piston, 0.20, 0.012, 0.52, 2.600, 0.78, brass);
  ring(piston, 0.067, 0.012, 0.52, 2.70, 0.78, dark);

  const springPoints = [];
  for (let i = 0; i <= 100; i += 1) {
    const f = i / 100;
    const a = f * Math.PI * 10;
    springPoints.push(new THREE.Vector3(0.52 + Math.cos(a) * 0.105, 2.65 + f * 0.25, 0.78 + Math.sin(a) * 0.105));
  }
  add(piston, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPoints), 120, 0.012, 6, false), steel, 0, 0, 0);

  // Brühgruppen-Antriebsmotor, Gewindespindel & Endschalter (Ziel für J4/J6-Kabel)
  cylinder(internal, 0.13, 0.13, 0.26, 0.52, 1.76, 0.54, dark, 24);
  cylinder(internal, 0.09, 0.09, 0.06, 0.52, 1.91, 0.54, steel, 20);
  add(internal, new THREE.BoxGeometry(0.14, 0.08, 0.16), brass, 0.52, 1.95, 0.56);
  // Gewindespindel hinter der Brühkammer
  const leadScrew = cylinder(internal, 0.032, 0.032, 0.88, 0.52, 2.40, 0.58, steel, 16);
  for (let y = 2.02; y <= 2.78; y += 0.045) {
    ring(internal, 0.036, 0.006, 0.52, y, 0.58, dark);
  }
  // Oberer Mikroschalter (Endschalter Brühkolben)
  add(internal, new THREE.BoxGeometry(0.08, 0.045, 0.045), dark, 0.63, 2.74, 0.58);
  add(internal, new THREE.BoxGeometry(0.06, 0.008, 0.018), steel, 0.57, 2.76, 0.58);

  // Gelochtes Edelstahl-Duschsieb mit Zentralschraube
  cylinder(internal, 0.205, 0.205, 0.025, 0.52, 2.075, 0.78, steel, 48);
  instances(internal, new THREE.CylinderGeometry(0.008, 0.008, 0.004, 8), rubber, 61, (d, i) => {
    const a = i * 2.399;
    const r = 0.178 * Math.sqrt(i / 61);
    d.position.set(0.52 + Math.cos(a) * r, 2.090, 0.78 + Math.sin(a) * r);
    d.rotation.set(0, 0, 0);
    d.scale.set(1, 1, 1);
  });
  cylinder(internal, 0.028, 0.028, 0.012, 0.52, 2.092, 0.78, brass, 16);
  ring(internal, 0.21, 0.014, 0.52, 2.09, 0.78, brass);

  const grainTransform = new THREE.Object3D();

  return {
    update(next = {}) {
      const grind = Number(next.grind);
      if (Number.isFinite(grind)) {
        grindRing.rotation.y = (grind - 5) * 0.28;
      }

      const phase = String(next.phase || '');
      const grinding = phase.toLowerCase().includes('mahl');
      granules.visible = grinding;
      if (grinding) {
        const elapsed = Number(next.phaseElapsed) || 0;
        for (let i = 0; i < 36; i += 1) {
          const t = (elapsed * 0.34 + i / 36) % 1;
          const a = i * 2.399 + elapsed * 4.2;
          grainTransform.position
            .copy(start)
            .addScaledVector(axis, t)
            .addScaledVector(u, Math.cos(a) * 0.036)
            .addScaledVector(v, Math.sin(a) * 0.036);
          grainTransform.rotation.set(i * 0.7 + elapsed, i * 0.4, i * 0.9);
          grainTransform.scale.set(1, 0.75, 1.2);
          grainTransform.updateMatrix();
          granules.setMatrixAt(i, grainTransform.matrix);
        }
        granules.instanceMatrix.needsUpdate = true;
      }

      if (phase === 'Pressen' || phase === 'Nachlauf') {
        leadScrew.rotation.y = (Number(next.phaseElapsed) || 0) * 18;
      }
    },
  };
}
