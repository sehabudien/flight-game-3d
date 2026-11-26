// missions.js — Caldera Skies 3D sorties.
// One sortie, three legs: (1) a ring run of five glowing 3D rings in order,
// (2) an island tour of three generous checkpoints, (3) a landing back on
// the strip. Score rewards clean flying; damage takes it away again.
// Rings and checkpoints are real torus meshes in the world, not drawings.

export const RINGS = [
  { x: 0, y: 480, z: 1800, r: 90 },
  { x: -650, y: 650, z: 900, r: 90 },
  { x: -450, y: 850, z: -200, r: 90 },
  { x: 600, y: 750, z: -800, r: 90 },
  { x: 150, y: 550, z: -1500, r: 90 },
];

export const CHECKPOINTS = [
  { name: 'Lighthouse', x: -1500, y: 320, z: 700, r: 230 },
  { name: 'Volcano rim', x: -350, y: 1050, z: -700, r: 260 },
  { name: 'Town', x: 450, y: 420, z: 1000, r: 230 },
];

// Bonus golden rings, hidden off the main path: a risk/reward detour for
// skilled pilots. One low over the eastern sea, one in the volcano's smoke.
// Worth +150 each; they never gate a leg, so skipping them costs nothing.
export const BONUS_RINGS = [
  { name: 'Sea gold', x: 1400, y: 150, z: 500, r: 70 },
  { name: 'Volcano gold', x: -350, y: 820, z: -700, r: 70 },
];

export function createMission() {
  return {
    leg: 1, // 1 rings, 2 tour, 3 landing, 4 done
    ringIndex: 0,
    checkpointIndex: 0,
    score: 0,
    combo: 0,
    ringsHit: 0,
    checkpointsHit: 0,
    bonusHit: 0,
    bonusRingsHit: [false, false],
    landingBonus: 0,
    landingRating: '',
    objective: 'LEG 1 — RING RUN',
    detail: 'Fly through ring 1 of 5',
    lastRingDist: 0,
  };
}

function dist3(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function nextTarget(m) {
  if (m.leg === 1) return RINGS[m.ringIndex] || null;
  if (m.leg === 2) return CHECKPOINTS[m.checkpointIndex] || null;
  if (m.leg === 3) return { x: 0, y: 60, z: 1285, r: 0, name: 'Runway' };
  return null;
}

// Build the ring and checkpoint meshes and add them to the scene.
// Each ring faces the direction the plane approaches from (the previous
// target), so it reads as a gate to fly through, not a flat disc.
export function buildMissionMeshes(scene) {
  const ringMeshes = [];
  const ringMatNext = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.95 });
  const ringMatLater = new THREE.MeshBasicMaterial({ color: 0xa0dcff, transparent: true, opacity: 0.55 });
  let prev = { x: 0, y: 300, z: 2600 };
  for (let i = 0; i < RINGS.length; i++) {
    const ring = RINGS[i];
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(ring.r, 6, 12, 48), ringMatLater.clone());
    mesh.position.set(ring.x, ring.y, ring.z);
    const dx = ring.x - prev.x;
    const dz = ring.z - prev.z;
    mesh.rotation.y = Math.atan2(dx, dz);
    scene.add(mesh);
    ringMeshes.push(mesh);
    prev = ring;
  }
  const cpMeshes = [];
  const cpLabels = [];
  const cpMat = new THREE.MeshBasicMaterial({ color: 0x7fd07f, transparent: true, opacity: 0.55 });
  prev = RINGS[RINGS.length - 1];
  for (let i = 0; i < CHECKPOINTS.length; i++) {
    const cp = CHECKPOINTS[i];
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(cp.r, 5, 10, 48), cpMat.clone());
    mesh.position.set(cp.x, cp.y, cp.z);
    const dx = cp.x - prev.x;
    const dz = cp.z - prev.z;
    mesh.rotation.y = Math.atan2(dx, dz);
    scene.add(mesh);
    cpMeshes.push(mesh);
    // floating name label, drawn on a canvas sprite (leg 2 only)
    const label = makeLabel(cp.name.toUpperCase());
    label.position.set(cp.x, cp.y + cp.r + 60, cp.z);
    label.visible = false;
    scene.add(label);
    cpLabels.push(label);
    prev = cp;
  }
  // bonus golden rings: solid gold, smaller, always visible until taken
  const bonusMeshes = [];
  for (let i = 0; i < BONUS_RINGS.length; i++) {
    const b = BONUS_RINGS[i];
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(b.r, 5, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.9 }),
    );
    mesh.position.set(b.x, b.y, b.z);
    mesh.rotation.y = 0.5;
    scene.add(mesh);
    bonusMeshes.push(mesh);
  }
  return { ringMeshes, cpMeshes, cpLabels, ringMatNext, bonusMeshes };
}

function makeLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(127,208,127,0.95)';
  ctx.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(320, 60, 1);
  return sprite;
}

// Pulse the next ring and hide finished ones. Call every frame.
export function updateMissionMeshes(meshes, m, time) {
  for (let i = 0; i < meshes.ringMeshes.length; i++) {
    const mesh = meshes.ringMeshes[i];
    const done = m.leg > 1 || i < m.ringIndex;
    const next = m.leg === 1 && i === m.ringIndex;
    mesh.visible = !done;
    if (next) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 5);
      mesh.material.color.setHex(0xffb347);
      mesh.material.opacity = pulse;
      const s = 1 + 0.02 * Math.sin(time * 5);
      mesh.scale.set(s, s, s);
    } else if (!done) {
      mesh.material.color.setHex(0xa0dcff);
      mesh.material.opacity = 0.55;
    }
  }
  for (let i = 0; i < meshes.cpMeshes.length; i++) {
    const mesh = meshes.cpMeshes[i];
    const done = m.leg > 2 || i < m.checkpointIndex;
    const next = m.leg === 2 && i === m.checkpointIndex;
    mesh.visible = m.leg === 2 && !done;
    if (meshes.cpLabels && meshes.cpLabels[i]) {
      meshes.cpLabels[i].visible = m.leg === 2 && !done;
    }
    if (next) mesh.material.opacity = 0.65 + 0.3 * Math.sin(time * 4);
    else mesh.material.opacity = 0.4;
  }
  // bonus rings pulse gold until taken, then vanish
  for (let i = 0; i < meshes.bonusMeshes.length; i++) {
    const mesh = meshes.bonusMeshes[i];
    const taken = m.bonusRingsHit[i];
    mesh.visible = !taken && m.leg < 4;
    if (!taken) {
      mesh.material.opacity = 0.75 + 0.25 * Math.sin(time * 3 + i * 2);
      const s = 1 + 0.02 * Math.sin(time * 3 + i * 2);
      mesh.scale.set(s, s, s);
    }
  }
}

// Advance the mission from the plane's position. Returns events.
export function stepMission(m, plane, dt) {
  const events = [];
  const target = nextTarget(m);
  if (!target) return events;

  // bonus golden rings: checked on every leg, never gated, +150 each
  for (let i = 0; i < BONUS_RINGS.length; i++) {
    if (m.bonusRingsHit[i]) continue;
    const b = BONUS_RINGS[i];
    if (dist3(plane, b) < b.r * 0.85) {
      m.bonusRingsHit[i] = true;
      m.bonusHit++;
      m.score += 150;
      events.push({ type: 'bonus-ring', index: i, name: b.name, gain: 150 });
    }
  }

  if (m.leg === 1) {
    const ring = RINGS[m.ringIndex];
    const d = dist3(plane, ring);
    m.lastRingDist = d;
    // passed when the plane comes within the ring's disc
    if (d < ring.r * 0.85) {
      m.ringsHit++;
      m.combo = Math.min(5, m.combo + 1);
      const gain = Math.round(100 * (1 + 0.1 * (m.combo - 1)));
      m.score += gain;
      events.push({ type: 'ring', index: m.ringIndex, gain, combo: m.combo });
      m.ringIndex++;
      if (m.ringIndex >= RINGS.length) {
        m.leg = 2;
        m.objective = 'LEG 2 — ISLAND TOUR';
        m.detail = 'Pass the lighthouse';
      } else {
        m.detail = `Fly through ring ${m.ringIndex + 1} of ${RINGS.length}`;
      }
    }
  } else if (m.leg === 2) {
    const cp = CHECKPOINTS[m.checkpointIndex];
    const d = dist3(plane, cp);
    m.lastRingDist = d;
    if (d < cp.r) {
      m.checkpointsHit++;
      m.score += 150;
      events.push({ type: 'checkpoint', index: m.checkpointIndex, name: cp.name });
      m.checkpointIndex++;
      if (m.checkpointIndex >= CHECKPOINTS.length) {
        m.leg = 3;
        m.objective = 'LEG 3 — LANDING';
        m.detail = 'Return to the runway and land';
      } else {
        m.detail = `Pass ${CHECKPOINTS[m.checkpointIndex].name}`;
      }
    }
  } else if (m.leg === 3) {
    const d = Math.hypot(plane.x - 0, plane.z - 1285);
    m.lastRingDist = d;
    m.detail = plane.landed
      ? 'Sortie complete'
      : `Runway ${Math.round(d)} m — land slow, flaps help`;
  }
  return events;
}

// Landing quality, judged once at touchdown (plane.landed, on the strip).
// The smoothness rating reads the landing as what happened: sink rate and
// centreline alignment decide PERFECT / GOOD / HARD.
export function scoreLanding(m, plane) {
  const centre = 1 - Math.min(1, Math.abs(plane.z - 1285) / 35);
  const sink = Math.max(0, -plane.verticalSpeed);
  const gentle = 1 - Math.min(1, sink / 9);
  const bonus = Math.round(300 * (0.4 + 0.35 * centre + 0.25 * gentle));
  m.landingBonus = bonus;
  m.landingRating = (sink <= 2.5 && centre >= 0.75) ? 'PERFECT'
    : (sink <= 5 && centre >= 0.45) ? 'GOOD' : 'HARD';
  m.score += bonus;
  m.leg = 4;
  m.objective = 'SORTIE COMPLETE';
  m.detail = `Landing ${m.landingRating} — bonus +${bonus}`;
  return bonus;
}

// Where the next target sits on screen (or off it). Returns
// { onScreen, angle, dist } — angle points from screen centre toward the
// target when it is off screen; dist is the 3D distance in metres.
export function targetOnScreen(m, plane, camera, w, h) {
  const target = nextTarget(m);
  if (!target || m.leg === 4) return { onScreen: true, angle: 0, dist: '' };
  const v = new THREE.Vector3(target.x, target.y, target.z).project(camera);
  const onScreen = v.z < 1 && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.8;
  const d = Math.round(dist3(plane, target));
  if (onScreen) return { onScreen: true, angle: 0, dist: `${d} m` };
  let angle;
  if (v.z < 1) {
    angle = Math.atan2(v.y, v.x);
  } else {
    // behind the camera: point backwards
    angle = Math.atan2(-Math.sin(plane.heading), 1);
    angle = Math.PI / 2;
  }
  return { onScreen: false, angle, dist: `${d} m` };
}
