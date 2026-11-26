// aircraft.js — Caldera Skies 3D aircraft.
// "CALDERA AIR", an original orange/white high-wing bush plane built from
// three.js primitives: fuselage, high wing, tail, spinning propeller and
// navigation lights. No model files, no textures — the mesh is the art.

export function buildAircraft() {
  const plane = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf5f2ea });
  const orange = new THREE.MeshLambertMaterial({ color: 0xe8542f });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2e3440 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x9fd4ef, shininess: 120 });

  // fuselage: cylinder along z (nose toward -z) + rounded nose and tail cone
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.5, 11, 12), white);
  body.rotation.x = Math.PI / 2;
  plane.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), white);
  nose.position.z = -5.5;
  nose.scale.z = 0.8;
  plane.add(nose);
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4.5, 10), white);
  tailCone.rotation.x = -Math.PI / 2;
  tailCone.position.z = 7.5;
  plane.add(tailCone);
  // orange cheatline along the fuselage
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.7, 10.6), orange);
  stripe.position.y = -0.3;
  plane.add(stripe);

  // cockpit windows: dark glass canopy on top of the nose
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 8), glass);
  canopy.position.set(0, 1.5, -3.2);
  canopy.scale.set(1, 0.75, 1.5);
  plane.add(canopy);

  // high wing: one long orange slab above the fuselage, slight dihedral
  const wing = new THREE.Mesh(new THREE.BoxGeometry(20, 0.55, 3.4), orange);
  wing.position.set(0, 2.1, -0.6);
  wing.rotation.z = 0; // dihedral faked by the two tip pods below
  plane.add(wing);
  const tipL = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.35, 3.2), white);
  tipL.position.set(-10.2, 2.3, -0.6);
  plane.add(tipL);
  const tipR = tipL.clone();
  tipR.position.x = 10.2;
  plane.add(tipR);
  // wing struts
  const strutMat = dark;
  for (const sx of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.4, 6), strutMat);
    strut.position.set(sx * 3.4, 0.9, -0.6);
    strut.rotation.z = sx * 0.5;
    plane.add(strut);
  }

  // tail: vertical fin + horizontal stabiliser
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.4, 2.6), orange);
  fin.position.set(0, 2.2, 8.6);
  fin.rotation.x = 0.25;
  plane.add(fin);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.4, 2.2), white);
  stab.position.set(0, 0.9, 8.8);
  plane.add(stab);

  // propeller: spinner cone + hub + two blades, spins around the nose axis
  const prop = new THREE.Group();
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.8, 10), orange);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -0.6;
  prop.add(spinner);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), dark);
  prop.add(hub);
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0x22242a });
  for (const a of [0, Math.PI]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.5, 0.28), bladeMat);
    blade.position.y = 0;
    const holder = new THREE.Group();
    holder.rotation.z = a;
    holder.add(blade);
    blade.position.y = 3.4;
    prop.add(holder);
  }
  // blur disc: a faint disc so the spinning prop reads at speed
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(7.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, side: THREE.DoubleSide }),
  );
  prop.add(disc);
  prop.position.z = -6.4;
  plane.add(prop);

  // navigation lights: red left, green right, white tail (emissive)
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
  navL.position.set(-10.6, 2.2, -0.6);
  plane.add(navL);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2aff66 }));
  navR.position.set(10.6, 2.2, -0.6);
  plane.add(navR);
  const navT = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  navT.position.set(0, 0.8, 9.9);
  plane.add(navT);

  // landing gear: two fixed wheels, visible on approach
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.2, 6), dark);
    leg.position.set(sx * 1.6, -2.6, -1.5);
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.5, 10), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(sx * 1.6, -3.6, -1.5);
    plane.add(wheel);
  }

  // "CALDERA AIR" titles on both sides of the fuselage (canvas decal)
  const decalCanvas = document.createElement('canvas');
  decalCanvas.width = 512;
  decalCanvas.height = 64;
  const dctx = decalCanvas.getContext('2d');
  dctx.font = 'bold 44px sans-serif';
  dctx.textAlign = 'center';
  dctx.textBaseline = 'middle';
  dctx.fillStyle = '#e8542f';
  dctx.fillText('CALDERA AIR', 256, 32);
  const decalTex = new THREE.CanvasTexture(decalCanvas);
  for (const sx of [-1, 1]) {
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 1),
      new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, side: THREE.DoubleSide }),
    );
    decal.position.set(sx * 2.16, 0.9, -1.2);
    decal.rotation.y = sx * Math.PI / 2;
    plane.add(decal);
  }

  // panel lines: thin dark seams across the fuselage and wing roots
  for (const pz of [-4.2, 0.4, 4.6]) {
    const seam = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.12, 0.12), dark);
    seam.position.set(0, 0.6, pz);
    plane.add(seam);
  }

  // every mesh casts a real shadow onto the land and sea below
  plane.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  return { group: plane, prop };
}

// Pose the aircraft mesh from the flight state. Rotation order YXZ:
// yaw = -heading (three.js +y is counter-clockwise from above, heading is
// clockwise from north), pitch = nose up, roll = -bank (right wing down).
export function poseAircraft(mesh, flight) {
  mesh.group.position.set(flight.x, flight.y, flight.z);
  mesh.group.rotation.order = 'YXZ';
  mesh.group.rotation.y = -flight.heading;
  mesh.group.rotation.x = flight.pitch;
  mesh.group.rotation.z = -flight.bank;
}

// Spin the propeller: faster with throttle, blurred disc always on.
export function spinPropeller(mesh, flight, dt, time) {
  const rate = 4 + flight.throttle * 26;
  mesh.prop.rotation.z += rate * dt;
  void time;
}
