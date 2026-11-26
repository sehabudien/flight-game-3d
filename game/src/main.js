// main.js — Caldera Skies 3D: game loop, input, states and screenshots.
// States: start -> fly -> (pause) -> crash | done. Keyboard flies the plane,
// the mouse works the menus. Shot presets (?shot=...) freeze the world so
// screenshots are reproducible: same seed, same frame, every time.

import { createFlight, stepFlight, scrapeCheck, resetFlight, windAt } from './flight.js';
import { buildWorld, createCamera, updateCamera, terrainHeight, WORLD } from './world.js';
import { buildAircraft, poseAircraft, spinPropeller } from './aircraft.js';
import {
  createMission, stepMission, scoreLanding, buildMissionMeshes,
  updateMissionMeshes, targetOnScreen, RINGS, CHECKPOINTS, BONUS_RINGS,
} from './missions.js';
import { drawHUD, setStatus } from './hud.js';
import {
  startAudio, setEngine, ringChime, checkpointChime,
  warnBeep, crashThud, landingFanfare,
} from './audio.js';

const canvas = document.getElementById('game');
const overlay = document.getElementById('overlay');

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const MANUAL = params.has('manual'); // headless play-test: the driver steps the sim
const SEED = Number(params.get('seed') || 1);
void SEED;

// --- three.js renderer: HD look — ACES filmic tone mapping, sRGB output,
// PCFSoft shadows, and up to 2x pixel ratio for sharp edges.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

function resize() {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

const world = buildWorld();
const camera = createCamera();
const aircraft = buildAircraft();
world.scene.add(aircraft.group);
const missionMeshes = buildMissionMeshes(world.scene);
window.addEventListener('resize', resize);
resize();

// --- game state ---
const flight = createFlight();
const mission = createMission();
let state = 'start'; // start | fly | pause | crash | done
let cockpit = false;
let time = 0;
let simTime = 0; // simulation seconds: drives the wind, so a fixed-step
// play-test stays deterministic whatever the real clock does
let sortieTime = 0; // seconds since this sortie started (for the tip line)
let lastTs = 0;
let stallBeepAt = 0;
let framesRendered = 0;
let shotReady = false;

const input = {
  pitch: 0, roll: 0,
  throttleUp: false, throttleDown: false,
  flapsEdge: false,
};

const keys = {};
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys[e.key.toLowerCase()] = true;
  startAudio();
  if (e.key === ' ' && state === 'fly') input.flapsEdge = true;
  if (e.key.toLowerCase() === 'r' && (state === 'crash' || state === 'done' || state === 'fly')) restart();
  if (e.key.toLowerCase() === 'p' && state === 'fly') state = 'pause';
  else if (e.key.toLowerCase() === 'p' && state === 'pause') state = 'fly';
  if (e.key.toLowerCase() === 'c' && state === 'fly') cockpit = !cockpit;
  if (e.key === 'Enter' && state === 'start') startSortie();
});
window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});
overlay.addEventListener('click', (e) => {
  startAudio();
  if (e.target && e.target.id === 'takeoffBtn') startSortie();
  else if (state === 'crash' || state === 'done') restart();
});

function readKeys() {
  const up = keys['arrowup'] || keys['w'];
  const down = keys['arrowdown'] || keys['s'];
  const left = keys['arrowleft'] || keys['a'];
  const right = keys['arrowright'] || keys['d'];
  input.pitch = (up ? 1 : 0) - (down ? 1 : 0);
  input.roll = (right ? 1 : 0) - (left ? 1 : 0);
  input.throttleUp = !!keys['shift'];
  input.throttleDown = !!keys['control'];
}

function startSortie() {
  resetFlight(flight, { x: 0, y: 300, z: 2600, heading: 0 });
  Object.assign(mission, createMission());
  simTime = 0;
  sortieTime = 0;
  state = 'fly';
  overlay.style.display = 'none';
  setStatus('Flying. Leg 1: ring run.');
}

function restart() {
  startSortie();
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'ring') {
      ringChime();
      setStatus(`Ring ${ev.index + 1} cleared! +${ev.gain} (combo x${ev.combo})`);
    } else if (ev.type === 'checkpoint') {
      checkpointChime();
      setStatus(`${ev.name} checkpoint! +150`);
    } else if (ev.type === 'bonus-ring') {
      ringChime();
      setStatus(`Golden bonus ring — ${ev.name}! +${ev.gain}`);
    } else if (ev.type === 'stall') {
      warnBeep();
    } else if (ev.type === 'fuel-empty') {
      setStatus('Out of fuel — gliding!');
    } else if (ev.type === 'scrape') {
      warnBeep();
      setStatus(`Terrain scrape! Damage ${Math.round(flight.damage)}%`);
    } else if (ev.type === 'hard-landing') {
      setStatus('Hard landing! Damage taken.');
    } else if (ev.type === 'landed') {
      const bonus = scoreLanding(mission, flight);
      landingFanfare();
      state = 'done';
      setStatus(`Landed — ${mission.landingRating}! Bonus +${bonus}. Score ${mission.score}.`);
      showResults();
    } else if (ev.type === 'crash') {
      crashThud();
      state = 'crash';
      setStatus(`Crashed: ${ev.reason}. Press R to fly again.`);
      showCrash();
    }
  }
}

function step(dt) {
  if (state !== 'fly') return;
  readKeys();
  if (input.flapsEdge) {
    flight.flaps = !flight.flaps;
    input.flapsEdge = false;
  }
  simTime += dt;
  sortieTime += dt;
  const events = stepFlight(flight, input, dt, terrainHeight, WORLD.runway, simTime);
  const scrape = scrapeCheck(flight, terrainHeight, dt, WORLD.runway);
  if (scrape) events.push(scrape);
  events.push(...stepMission(mission, flight, dt));
  if (flight.crashed) {
    handleEvents(events);
    return;
  }
  if (flight.stall && time - stallBeepAt > 0.9) {
    stallBeepAt = time;
    warnBeep();
  }
  setEngine(flight.throttle, true);
  handleEvents(events);
}

function render() {
  updateCamera(camera, flight, 1 / 60, cockpit);
  poseAircraft(aircraft, flight);
  spinPropeller(aircraft, flight, 1 / 60, time);
  updateMissionMeshes(missionMeshes, mission, SHOT ? 0 : time);
  world.update(SHOT ? 0 : time);
  renderer.render(world.scene, camera);
  // one-line tip for the first 10 seconds of a sortie (never in shots)
  const tip = document.getElementById('tip');
  if (!SHOT && state === 'fly' && sortieTime < 10) {
    tip.style.display = 'block';
    tip.textContent = 'Tip: follow the golden ring — the arrow points the way. Wind pushes you sideways; watch the WIND readout.';
  } else {
    tip.style.display = 'none';
  }
  if (state !== 'start') {
    const target = targetOnScreen(mission, flight, camera, canvas.clientWidth, canvas.clientHeight);
    drawHUD(flight, mission, target, SHOT ? 0 : time);
  }
  document.getElementById('hud').style.display = state === 'start' ? 'none' : 'block';
}

function showStart() {
  overlay.style.display = 'flex';
  overlay.innerHTML = `
    <h1>CALDERA SKIES 3D</h1>
    <p>One island. Three legs. One bush plane. Land it.</p>
    <div class="box" style="text-align:left;max-width:640px">
      <b style="color:#ffb347">HOW TO FLY — one sortie, three legs</b><br>
      <b>1 · Ring run</b> — fly the 5 gold rings in order; the arrow points the way.<br>
      <b>2 · Island tour</b> — lighthouse, volcano rim, town.<br>
      <b>3 · Landing</b> — slow, centred, flaps out. Smoothness is rated PERFECT / GOOD / HARD.<br>
      <b>Wind</b> — gusts push you sideways; watch the WIND readout under the compass.<br>
      <b>Golden bonus rings (+150 each)</b> — one low over the eastern sea, one in the volcano smoke. Risky, but worth it.<br>
      <b>Fuel</b> — one tank fits one sortie; landing refuels. Stall below minimum speed.<br>
      <b>Controls</b> — ↑/↓ or W/S pitch · ←/→ or A/D bank · SHIFT/CTRL throttle · SPACE flaps
    </div>
    <button id="takeoffBtn">TAKE OFF ▶</button>
    <p style="font-size:13px;color:#cfe8f5">or press Enter — C toggles cockpit view, P pauses</p>`;
}

function showCrash() {
  overlay.style.display = 'flex';
  overlay.innerHTML = `
    <h1>CRASHED — ${flight.crashReason}</h1>
    <p>Press R or click to fly again</p>
    <div class="rows">Rings cleared: ${mission.ringsHit} of 5 &nbsp;•&nbsp; Checkpoints: ${mission.checkpointsHit} of 3<br>
    Score ${mission.score} &nbsp;•&nbsp; Damage ${Math.round(flight.damage)}%</div>`;
}

function showResults() {
  overlay.style.display = 'flex';
  overlay.innerHTML = `
    <h1>SORTIE COMPLETE</h1>
    <div class="score">SCORE ${mission.score}</div>
    <div class="rows">
      Rings cleared: ${mission.ringsHit} of 5<br>
      Checkpoints: ${mission.checkpointsHit} of 3<br>
      Golden bonus rings: ${mission.bonusHit} of 2<br>
      Landing: ${mission.landingRating} (+${mission.landingBonus})<br>
      Fuel left: ${Math.round(flight.fuel)}% &nbsp; Damage: ${Math.round(flight.damage)}%
    </div>
    <p style="font-size:15px;color:#cfe8f5">Press R or click to fly another sortie</p>`;
}

function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 1 / 60);
  lastTs = ts;
  if (!SHOT) time += dt;
  if (!SHOT && !MANUAL) step(dt);
  // In manual (headless play-test) mode the driver steps the sim itself and
  // never needs a rendered frame: skipping the software-GL render here keeps
  // a full sortie fast. __game.step() still renders when asked.
  if (!MANUAL) render();
  framesRendered++;
  if (SHOT && !shotReady && framesRendered >= 5) {
    shotReady = true;
    window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}

// --- deterministic shot presets ---
function applyShot() {
  if (!SHOT) return;
  if (SHOT === 'start') {
    resetFlight(flight, { x: 0, y: 10, z: 1285, heading: Math.PI / 2, speed: 0, throttle: 0 });
    state = 'start';
  } else if (SHOT === 'fly') {
    // cover: chase view over the coast, ring 1 ahead-left, volcano on the horizon
    resetFlight(flight, { x: 400, y: 380, z: 2300, heading: -0.15, speed: 62, throttle: 0.7 });
    Object.assign(mission, createMission());
    state = 'fly';
  } else if (SHOT === 'rings') {
    // mid ring-run, low over the sea south of the island, ring 2 ahead
    resetFlight(flight, { x: 300, y: 560, z: 1500, heading: -1.01, speed: 66, throttle: 0.72 });
    Object.assign(mission, createMission());
    mission.ringIndex = 1;
    mission.ringsHit = 1;
    mission.score = 100;
    mission.combo = 1;
    mission.detail = 'Fly through ring 2 of 5';
    state = 'fly';
  } else if (SHOT === 'landing') {
    // final approach: flaps out, low over the sea, runway ahead
    resetFlight(flight, { x: 600, y: 90, z: 1285, heading: -Math.PI / 2, speed: 40, throttle: 0.35, flaps: true });
    Object.assign(mission, createMission());
    mission.leg = 3;
    mission.objective = 'LEG 3 — LANDING';
    mission.detail = 'Runway 600 m — land slow, flaps help';
    state = 'fly';
  }
  // The wind is computed in stepFlight, which never runs in shot mode —
  // seed the HUD values from the same formula so the screenshots show the
  // gusts the pilot actually flies in (a mid-sortie gust, t = 120 s).
  const w = windAt(120);
  flight.windKt = w.speed * 1.94384;
  flight.windFromDeg = ((w.toward + Math.PI) * 180 / Math.PI + 360) % 360;
  // settle the camera on the preset before the first frame
  for (let i = 0; i < 40; i++) updateCamera(camera, flight, 1 / 30, cockpit);
  window.__shotReady = false;
}
applyShot();
if (state === 'start') showStart();

// --- debug hook for headless play-testing (never used by the game itself) ---
window.__game = {
  get state() { return state; },
  get simTime() { return simTime; },
  flight, mission, input, terrainHeight,
  targets: { rings: RINGS, checkpoints: CHECKPOINTS, bonus: BONUS_RINGS },
  startSortie, restart,
  setKeys(k) { Object.assign(keys, k); },
  toggleFlaps() { input.flapsEdge = true; },
  step(dt, noRender) { step(dt); if (!noRender) render(); },
};

requestAnimationFrame(frame);
