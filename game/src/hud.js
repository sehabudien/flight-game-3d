// hud.js — Caldera Skies 3D instruments.
// A DOM overlay (dark glass, amber/white numerals) on top of the 3D view:
// altimeter + vertical speed, compass strip, airspeed + throttle, fuel and
// damage gauges, attitude indicator, mission objective, score, stall and
// low-fuel warnings, and an off-screen arrow to the next target.

export const feet = (m) => m * 3.28084;
export const knots = (ms) => ms * 1.94384;

const $ = (id) => document.getElementById(id);
const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

let compassBuilt = false;
function buildCompass() {
  if (compassBuilt) return;
  compassBuilt = true;
  const inner = $('compassInner');
  // one full 360° strip, repeated three times so it can scroll either way
  let html = '';
  for (let rep = 0; rep < 3; rep++) {
    for (let d = 0; d < 360; d += 45) {
      const label = d % 90 === 0 ? CARDINALS[d / 45] : String(d).padStart(3, '0');
      html += `<span>${label}</span>`;
    }
  }
  inner.innerHTML = html;
}

export function drawHUD(flight, mission, target, time) {
  buildCompass();
  const hdgDeg = ((flight.heading * 180) / Math.PI % 360 + 360) % 360;
  $('altVal').textContent = `${Math.round(feet(flight.y))} FT`;
  const vsi = Math.round(feet(flight.verticalSpeed) * 60);
  $('vsiVal').textContent = `${vsi >= 0 ? '▲' : '▼'} ${Math.abs(vsi)} FPM`;
  $('hdgVal').textContent = `${String(Math.round(hdgDeg)).padStart(3, '0')}°`;
  // compass strip: 60 px per 45°, centre on the current heading
  const inner = $('compassInner');
  const pxPerDeg = 60 / 45;
  const centre = 360 * pxPerDeg + hdgDeg * pxPerDeg;
  inner.style.transform = `translateX(${150 - centre}px)`;
  $('spdVal').textContent = `${Math.round(knots(flight.speed))} KT`;
  $('thrFill').style.width = `${Math.round(flight.throttle * 100)}%`;
  $('thrVal').textContent = `THR ${Math.round(flight.throttle * 100)}%${flight.flaps ? '  •  FLAPS' : ''}`;
  // wind: compass direction it comes FROM + speed in knots
  const windEl = $('windVal');
  if (windEl) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const from = flight.windFromDeg || 315;
    windEl.textContent = `WIND FROM ${dirs[Math.round(from / 45) % 8]} ${Math.round(flight.windKt || 0)} KT`;
  }
  const fuelFill = $('fuelFill');
  fuelFill.style.width = `${Math.round(flight.fuel)}%`;
  fuelFill.style.background = flight.fuel < 25 ? '#e8542f' : '#7fd07f';
  $('dmgFill').style.width = `${Math.round(flight.damage)}%`;
  $('objVal').textContent = mission.objective;
  $('detVal').textContent = mission.detail;
  $('scoreLine').textContent = `SCORE ${mission.score}`;

  // attitude indicator: horizon bar rolls with the bank, slides with pitch
  const horizon = $('horizon');
  const rollDeg = (-flight.bank * 180) / Math.PI;
  const pitchPx = flight.pitch * 90;
  horizon.style.transform = `translateY(${52 - pitchPx}px) rotate(${rollDeg}deg)`;

  // warnings: stall flashes, low fuel warns
  const warn = $('warn');
  if (flight.stall) {
    warn.style.display = 'block';
    warn.textContent = 'STALL';
    warn.style.color = Math.sin(time * 10) > 0 ? '#ff5a3c' : '#ffb347';
  } else if (flight.fuel < 20 && flight.fuel > 0) {
    warn.style.display = 'block';
    warn.textContent = 'LOW FUEL';
    warn.style.color = '#ffb347';
  } else if (flight.fuel <= 0) {
    warn.style.display = 'block';
    warn.textContent = 'OUT OF FUEL — GLIDING';
    warn.style.color = '#ff5a3c';
  } else {
    warn.style.display = 'none';
  }

  // off-screen arrow to the next target
  const arrow = $('arrow');
  const arrowDist = $('arrowDist');
  if (target && !target.onScreen && mission.leg < 4) {
    arrow.style.display = 'block';
    arrowDist.style.display = 'block';
    // arrow char points right at 0°; screen y is down, so flip the angle
    const deg = (-target.angle * 180) / Math.PI;
    arrow.style.transform = `translate(-50%, -50%) rotate(${deg}deg)`;
    arrowDist.textContent = target.dist;
  } else {
    arrow.style.display = 'none';
    arrowDist.style.display = 'none';
  }
}

export function setStatus(text) {
  const el = $('status');
  if (el) el.textContent = text;
}
