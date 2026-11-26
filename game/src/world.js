// world.js — Caldera Skies 3D world: one island archipelago in three.js.
// Terrain, sea, sky, volcano, town, lighthouse, palms, runway, rings and
// checkpoints are built from three.js primitives + procedural geometry.
// terrainHeight() is the same function the flight model uses for collisions,
// so what you see is what you hit. Everything is seeded and deterministic.

export const WORLD = {
  island: { x: 0, z: -300, r: 1700 },
  volcano: { x: -350, z: -700, r: 600, h: 650 },
  town: { x: 450, z: 1000 },
  lighthouse: { x: -1500, z: 700 },
  runway: { x0: -380, x1: 380, z0: 1250, z1: 1320, height: 8 },
};

// --- deterministic seeded random (mulberry32) ---
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- procedural canvas textures (generated in code — no asset files) ---
// Soft speckle so ground and sea read as textured, not flat colour.
function makeNoiseTexture(seed, size, speckAlpha) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const rng = mulberry32(seed);
  for (let i = 0; i < (size * size) / 12; i++) {
    const g = Math.floor(rng() * 255);
    ctx.fillStyle = `rgba(${g},${g},${g},${speckAlpha})`;
    const s = 1 + rng() * 2;
    ctx.fillRect(rng() * size, rng() * size, s, s);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Sea base with faint ripple arcs; the texture scrolls slowly so the water
// shimmers, and the Phong specular gives a sun glint path.
function makeSeaTexture(seed) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2a6ea3';
  ctx.fillRect(0, 0, 256, 256);
  const rng = mulberry32(seed);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 90; i++) {
    ctx.beginPath();
    ctx.arc(rng() * 256, rng() * 256, 4 + rng() * 14, rng() * Math.PI, rng() * Math.PI + 1.2 + rng());
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(10,40,70,0.12)';
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.arc(rng() * 256, rng() * 256, 6 + rng() * 18, rng() * Math.PI, rng() * Math.PI + 1 + rng());
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function smooth(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}
function bump(x, z, cx, cz, r, h) {
  const d = Math.hypot(x - cx, z - cz);
  const t = 1 - d / r;
  return t <= 0 ? 0 : h * smooth(t);
}

// Height of the ground in metres at world (x, z). Sea level is 0.
export function terrainHeight(x, z) {
  let h = 0;
  h += bump(x, z, WORLD.island.x, WORLD.island.z, WORLD.island.r, 130);
  h += bump(x, z, WORLD.volcano.x, WORLD.volcano.z, WORLD.volcano.r, WORLD.volcano.h);
  h += bump(x, z, 800, -900, 700, 90);
  h += bump(x, z, -1500, 700, 420, 60);
  h += bump(x, z, 900, 300, 500, 55);
  // the airstrip is flat: blend the ground down to runway height near it
  const rx = Math.max(WORLD.runway.x0, Math.min(WORLD.runway.x1, x));
  const rz = Math.max(WORLD.runway.z0, Math.min(WORLD.runway.z1, z));
  const dEdge = Math.hypot(x - rx, z - rz);
  const flat = 1 - smooth(dEdge / 220);
  h = h * (1 - flat) + WORLD.runway.height * flat;
  return h;
}

// --- three.js scene ---
export function buildWorld() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xcfe8f5, 3200, 9000);

  // lights: warm sun (casts real shadows) + cool sky fill
  const sun = new THREE.DirectionalLight(0xfff2cc, 1.15);
  sun.position.set(4200, 3800, -5200);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -2600;
  sun.shadow.camera.right = 2600;
  sun.shadow.camera.top = 2600;
  sun.shadow.camera.bottom = -2600;
  sun.shadow.camera.near = 1000;
  sun.shadow.camera.far = 14000;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 3;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0x9cc8ee, 0x3d7a44, 0.75));

  // procedural textures for ground and sea
  const groundTex = makeNoiseTexture(11, 256, 0.05);
  groundTex.repeat.set(28, 28);
  const seaTex = makeSeaTexture(23);
  seaTex.repeat.set(48, 48);

  // sky dome: gradient shader, back side, far away
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f6fb8) },
      mid: { value: new THREE.Color(0x7fb6e4) },
      low: { value: new THREE.Color(0xcfe8f5) },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 low; void main(){ float h = normalize(vP).y; vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(low, mid, smoothstep(-0.08, 0.12, h)); gl_FragColor = vec4(c, 1.0); }',
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(8800, 24, 14), skyMat));

  // sun disc: bright sphere far off in the sky
  const sunBall = new THREE.Mesh(
    new THREE.SphereGeometry(190, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false }),
  );
  sunBall.position.set(5200, 3400, -6400);
  scene.add(sunBall);

  // sea: one big plane, glossy blue, ripple texture scrolling slowly
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(18000, 18000),
    new THREE.MeshPhongMaterial({ map: seaTex, color: 0xffffff, shininess: 110, specular: 0xaaddff }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0;
  sea.receiveShadow = true;
  scene.add(sea);

  // island: displaced plane with vertex colours (sand / grass / rock / snow),
  // more segments now so the volcano and coastline curve smoothly
  const rng = mulberry32(20261126);
  const terrainGeo = new THREE.PlaneGeometry(7600, 7600, 160, 160);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -300);
  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xe8d9a0);
  const grass = new THREE.Color(0x6fae5f);
  const grass2 = new THREE.Color(0x5d9c52);
  const rock = new THREE.Color(0x8a7a6a);
  const snow = new THREE.Color(0xf4f6f8);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const dv = bump(x, z, WORLD.volcano.x, WORLD.volcano.z, WORLD.volcano.r, 1);
    if (h < 7) c.copy(sand);
    else if (h < 140) c.copy(rng() > 0.5 ? grass : grass2);
    else if (h < 420) c.copy(rock);
    else c.copy(dv > 0.55 ? snow : rock);
    // gentle variation so the ground does not read flat
    const v = 0.94 + rng() * 0.12;
    colors[i * 3] = c.r * v;
    colors[i * 3 + 1] = c.g * v;
    colors[i * 3 + 2] = c.b * v;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true, map: groundTex }),
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // volcano: rock cone + snow cap + dark crater rim + drifting smoke
  const v = WORLD.volcano;
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(v.r * 0.95, v.h + 60, 24),
    new THREE.MeshLambertMaterial({ color: 0x8a7a6a }),
  );
  cone.position.set(v.x, (v.h + 60) / 2 - 10, v.z);
  cone.castShadow = true;
  scene.add(cone);
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(v.r * 0.3, 190, 16),
    new THREE.MeshLambertMaterial({ color: 0xf4f6f8 }),
  );
  cap.position.set(v.x, v.h + 55, v.z);
  cap.castShadow = true;
  scene.add(cap);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(v.r * 0.11, 9, 8, 24),
    new THREE.MeshLambertMaterial({ color: 0x5a4a3c }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.set(v.x, v.h + 52, v.z);
  scene.add(rim);
  const smokeMat = new THREE.MeshLambertMaterial({ color: 0xe6e6e6, transparent: true, opacity: 0.7 });
  const smoke = [];
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(26 + i * 12, 10, 8), smokeMat);
    puff.position.set(v.x + 20 + i * 30, v.h + 130 + i * 45, v.z);
    puff.scale.y = 0.7;
    scene.add(puff);
    smoke.push(puff);
  }

  // town: warm little houses with pyramid roofs
  const houseColors = [0xe8b04b, 0xd96f4e, 0x7fae7a, 0xe6e0d0];
  for (let i = 0; i < 26; i++) {
    const hx = WORLD.town.x + (rng() - 0.5) * 320;
    const hz = WORLD.town.z + (rng() - 0.5) * 240;
    const w = 14 + rng() * 12;
    const hh = 10 + rng() * 10;
    const gy = terrainHeight(hx, hz);
    const house = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, hh, w * 0.9),
      new THREE.MeshLambertMaterial({ color: houseColors[i % 4] }),
    );
    body.position.y = hh / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    house.add(body);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.72, w * 0.45, 4),
      new THREE.MeshLambertMaterial({ color: 0xb0503c }),
    );
    roof.position.y = hh + w * 0.22;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    house.add(roof);
    house.position.set(hx, gy, hz);
    scene.add(house);
  }

  // lighthouse on the headland: white tower, red band, glowing lamp
  const lh = WORLD.lighthouse;
  const lg = terrainHeight(lh.x, lh.z);
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(6, 9, 55, 12),
    new THREE.MeshLambertMaterial({ color: 0xf2ede2 }),
  );
  tower.position.set(lh.x, lg + 27, lh.z);
  tower.castShadow = true;
  scene.add(tower);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 7.8, 14, 12),
    new THREE.MeshLambertMaterial({ color: 0xc0392b }),
  );
  band.position.set(lh.x, lg + 24, lh.z);
  scene.add(band);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(5, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff096 }),
  );
  lamp.position.set(lh.x, lg + 58, lh.z);
  scene.add(lamp);

  // palm groves around the island
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5a3a });
  const frondMat = new THREE.MeshLambertMaterial({ color: 0x4c9a44 });
  for (let i = 0; i < 60; i++) {
    const a = rng() * Math.PI * 2;
    const d = 900 + rng() * 700;
    const px = Math.cos(a) * d;
    const pz = -300 + Math.sin(a) * d * 0.8;
    const gy = terrainHeight(px, pz);
    if (gy < 6) continue; // palms grow on land, not on the beach
    const palm = new THREE.Group();
    const s = 0.7 + rng() * 0.7;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.6, 13 * s, 6), trunkMat);
    trunk.position.y = 6.5 * s;
    palm.add(trunk);
    for (let k = 0; k < 5; k++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(2.2 * s, 9 * s, 5), frondMat);
      const fa = (k / 5) * Math.PI * 2;
      frond.position.set(Math.cos(fa) * 3.4 * s, 13.5 * s, Math.sin(fa) * 3.4 * s);
      frond.rotation.z = Math.cos(fa) * 1.1;
      frond.rotation.x = -Math.sin(fa) * 1.1;
      palm.add(frond);
    }
    palm.position.set(px, gy, pz);
    scene.add(palm);
  }

  // runway: dark strip, centre dashes, threshold bars, windsock
  const r = WORLD.runway;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0),
    new THREE.MeshLambertMaterial({ color: 0x4a4a52 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set((r.x0 + r.x1) / 2, r.height + 0.5, (r.z0 + r.z1) / 2);
  strip.receiveShadow = true;
  scene.add(strip);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5d76e });
  for (let i = 0; i < 9; i++) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(46, 7), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(r.x0 + ((i + 0.5) / 9) * (r.x1 - r.x0), r.height + 1, (r.z0 + r.z1) / 2);
    scene.add(dash);
  }
  const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const cx of [r.x0 + 30, r.x1 - 30]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(28, 60), barMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(cx, r.height + 1, (r.z0 + r.z1) / 2);
    scene.add(bar);
  }
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 26, 6),
    new THREE.MeshLambertMaterial({ color: 0x666666 }),
  );
  pole.position.set(r.x1 + 60, terrainHeight(r.x1 + 60, r.z1 + 40) + 13, r.z1 + 40);
  scene.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(4, 22, 8),
    new THREE.MeshLambertMaterial({ color: 0xff7f2a }),
  );
  sock.rotation.z = -Math.PI / 2;
  sock.position.set(r.x1 + 72, terrainHeight(r.x1 + 60, r.z1 + 40) + 24, r.z1 + 40);
  scene.add(sock);

  // clouds: soft white blobs, drifting slowly
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
  const clouds = [];
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Group();
    const cr = 90 + rng() * 160;
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(cr * (0.55 + rng() * 0.3), 10, 8), cloudMat);
      puff.position.set((k - 1) * cr * 0.55, (rng() - 0.5) * cr * 0.15, (rng() - 0.5) * cr * 0.3);
      puff.scale.y = 0.38;
      cloud.add(puff);
    }
    cloud.position.set((rng() - 0.5) * 8000, 700 + rng() * 500, (rng() - 0.5) * 8000);
    scene.add(cloud);
    clouds.push(cloud);
  }

  // boats: three little boats circling the island, each with a faint wake
  const boats = [];
  const boatSpecs = [
    { r: 2300, a: 0.4, speed: 0.004, hull: 0xffffff },
    { r: 2600, a: 2.2, speed: -0.003, hull: 0xf2ede2 },
    { r: 2100, a: 4.0, speed: 0.005, hull: 0xe8b04b },
  ];
  for (const spec of boatSpecs) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(20, 3, 7), new THREE.MeshLambertMaterial({ color: spec.hull }));
    hull.position.y = 1.5;
    boat.add(hull);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 5), new THREE.MeshLambertMaterial({ color: 0xe8542f }));
    cabin.position.set(-2, 5, 0);
    boat.add(cabin);
    const wake = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 10),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
    );
    wake.rotation.x = -Math.PI / 2;
    wake.position.set(-18, 0.6, 0);
    boat.add(wake);
    scene.add(boat);
    boats.push({ group: boat, ...spec });
  }

  // birds: five gulls circling the lighthouse, wings flapping
  const birds = [];
  const wingMat = new THREE.MeshBasicMaterial({ color: 0x2e3440, side: THREE.DoubleSide });
  const wgf = new THREE.BoxGeometry(2.2, 0.25, 7);
  wgf.translate(0, 0, 3.5);
  const wgb = new THREE.BoxGeometry(2.2, 0.25, 7);
  wgb.translate(0, 0, -3.5);
  for (let i = 0; i < 5; i++) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(3, 0.6, 1.4), wingMat);
    bird.add(body);
    const wr = new THREE.Mesh(wgf, wingMat);
    const wl = new THREE.Mesh(wgb, wingMat);
    bird.add(wr, wl);
    scene.add(bird);
    birds.push({
      group: bird, wr, wl,
      r: 60 + rng() * 70, h: 330 + rng() * 90,
      a: rng() * Math.PI * 2, speed: 0.25 + rng() * 0.15, phase: rng() * 6,
    });
  }

  // mission rings and checkpoints are added by missions.js; this returns
  // the hooks it needs plus the per-frame world animation.
  return {
    scene,
    update(time) {
      for (let i = 0; i < clouds.length; i++) {
        clouds[i].position.x = ((clouds[i].position.x + time * 0.06 + 4000) % 8000) - 4000;
      }
      for (let i = 0; i < smoke.length; i++) {
        smoke[i].position.y = v.h + 130 + i * 45 + Math.sin(time * 0.7 + i * 1.7) * 8;
        smoke[i].position.x = v.x + 20 + i * 30 + Math.sin(time * 0.4 + i) * 10;
      }
      // sea shimmer: the ripple texture drifts slowly
      seaTex.offset.x = time * 0.004;
      seaTex.offset.y = time * 0.002;
      // boats sail their circles around the island
      for (const b of boats) {
        const a = b.a + time * b.speed;
        const bx = Math.cos(a) * b.r;
        const bz = -300 + Math.sin(a) * b.r * 0.8;
        b.group.position.set(bx, 0, bz);
        b.group.rotation.y = Math.atan2(-Math.cos(a) * 0.8, -Math.sin(a)) * Math.sign(b.speed);
      }
      // birds circle the lighthouse, wings flapping
      for (const b of birds) {
        const a = b.a + time * b.speed;
        const bx = WORLD.lighthouse.x + Math.cos(a) * b.r;
        const bz = WORLD.lighthouse.z + Math.sin(a) * b.r;
        b.group.position.set(bx, b.h + Math.sin(time * 0.9 + b.phase) * 6, bz);
        b.group.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        const flap = Math.sin(time * 6 + b.phase) * 0.55;
        b.wr.rotation.x = flap;
        b.wl.rotation.x = -flap;
      }
    },
  };
}

// --- camera ---
// Chase camera: sits behind and above the plane, looks along its heading,
// lagged so it never fights the pilot. Cockpit view sits at the nose.
export function createCamera() {
  return new THREE.PerspectiveCamera(62, 1280 / 720, 0.5, 20000);
}

export function updateCamera(camera, plane, dt, cockpit) {
  const fx = Math.sin(plane.heading) * Math.cos(plane.pitch);
  const fy = Math.sin(plane.pitch);
  const fz = -Math.cos(plane.heading) * Math.cos(plane.pitch);
  if (cockpit) {
    camera.position.set(
      plane.x + fx * 3,
      plane.y + 1.6,
      plane.z + fz * 3,
    );
    camera.lookAt(plane.x + fx * 120, plane.y + fy * 120, plane.z + fz * 120);
    return;
  }
  const tx = plane.x - fx * 58;
  const ty = plane.y + 15;
  const tz = plane.z - fz * 58;
  const k = Math.min(1, 3.2 * dt);
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (ty - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;
  camera.lookAt(plane.x + fx * 90, plane.y + plane.pitch * 40, plane.z + fz * 90);
}
