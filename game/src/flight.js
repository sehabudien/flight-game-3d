// flight.js — Caldera Skies 3D flight model.
// A small, honest bush-plane model: throttle sets target speed, pitch trades
// speed for altitude, bank turns the heading, and a stall drops the nose.
// Units: metres, metres/second, radians. Heading 0 = north (-z), clockwise.
// Display conversions (feet, knots) live in hud.js.

export const STALL_SPEED = 31; // m/s, clean
export const STALL_SPEED_FLAPS = 24; // m/s, flaps out
export const MAX_LANDING_SPEED = 46; // m/s, above this a runway touchdown is a crash
export const MAX_LANDING_SINK = 9; // m/s downward, above this a touchdown is hard

export function createFlight() {
  return {
    x: 0, // east
    y: 300, // up (metres above sea level)
    z: 2600, // south is +z; north is -z
    heading: 0, // 0 = north, grows clockwise
    pitch: 0, // + = nose up
    bank: 0, // + = bank right
    speed: 62, // m/s
    throttle: 0.65, // 0..1
    flaps: false,
    fuel: 100, // percent
    damage: 0, // percent
    stall: false,
    onGround: false,
    crashed: false,
    crashReason: '',
    landed: false,
    verticalSpeed: 0,
    // wind: gentle gusts from the north-west, shown on the HUD
    windX: 0, // m/s east
    windZ: 0, // m/s south
    windKt: 0, // knots, for the HUD
    windFromDeg: 315, // compass direction the wind comes FROM
    // smoothed control positions (so the plane answers, never snaps)
    pitchIn: 0,
    bankIn: 0,
    _fuelWarned: false,
    _scrapeCd: 0,
  };
}

// Wind at sim time t (deterministic): base 5 m/s from the north-west with a
// slow gust that never exceeds 7.5 m/s — enough to push the plane sideways
// and make rings and landings livelier, never enough to be unfair. Shared
// with the shot presets so the screenshots show the gusts the pilot flies in.
export function windAt(t) {
  const gust = Math.sin(t * 0.13) + 0.6 * Math.sin(t * 0.31 + 1.7);
  const windSpeed = 5 + 2.5 * gust;
  const windToward = Math.PI * 0.75 + 0.12 * Math.sin(t * 0.07); // toward SE
  return { speed: windSpeed, toward: windToward };
}

// input: { pitch: -1..1 (up positive), roll: -1..1 (right positive),
//          throttleUp, throttleDown, flapsToggle (edge) }
// terrainHeight: (x, z) => metres. runway: { x0, x1, z0, z1, height }
// time: accumulated simulation seconds (wind is a function of it, so the
// flight stays deterministic for a fixed step size).
// Returns events: [] of { type: 'stall' | 'scrape' | 'crash' | 'landed' | ... }
export function stepFlight(f, input, dt, terrainHeight, runway, time) {
  const events = [];
  if (f.crashed || f.landed) return events;

  // --- wind: gentle, readable gusts from the north-west ---
  const t = time || 0;
  const { speed: windSpeed, toward: windToward } = windAt(t);
  f.windX = Math.sin(windToward) * windSpeed;
  f.windZ = -Math.cos(windToward) * windSpeed;
  f.windKt = windSpeed * 1.94384;
  f.windFromDeg = ((windToward + Math.PI) * 180 / Math.PI + 360) % 360;

  // --- throttle ---
  if (input.throttleUp) f.throttle = Math.min(1, f.throttle + 0.45 * dt);
  if (input.throttleDown) f.throttle = Math.max(0, f.throttle - 0.45 * dt);
  if (f.fuel <= 0) f.throttle = 0; // out of fuel: glide only

  // --- smooth the stick ---
  const stick = 2.6 * dt;
  f.pitchIn += (input.pitch - f.pitchIn) * Math.min(1, stick);
  f.bankIn += (input.roll - f.bankIn) * Math.min(1, stick);

  const stallSpeed = f.flaps ? STALL_SPEED_FLAPS : STALL_SPEED;
  const wasStall = f.stall;
  // hysteresis: stall below the line, recover only 4 m/s above it, so the
  // warning does not chatter when the speed sits on the edge
  if (!f.stall && f.speed < stallSpeed) f.stall = true;
  else if (f.stall && f.speed > stallSpeed + 4) f.stall = false;
  if (f.stall && !wasStall) events.push({ type: 'stall' });

  // --- pitch: the stick asks, the stall answers ---
  const pitchTarget = f.pitchIn * 0.38;
  f.pitch += (pitchTarget - f.pitch) * Math.min(1, 2.2 * dt);
  if (f.stall) f.pitch -= 0.55 * dt; // nose drops
  f.pitch = Math.max(-0.5, Math.min(0.55, f.pitch));

  // --- bank: the stick asks, the wings level themselves ---
  const bankTarget = f.bankIn * 0.85;
  f.bank += (bankTarget - f.bank) * Math.min(1, 2.4 * dt);
  if (Math.abs(input.roll) < 0.05) f.bank *= Math.max(0, 1 - 1.4 * dt);
  f.bank = Math.max(-1.1, Math.min(1.1, f.bank));

  // --- speed: throttle pulls, the climb bleeds, the dive gives back ---
  const targetSpeed = 25 + f.throttle * 62;
  f.speed += (targetSpeed - f.speed) * Math.min(1, 0.28 * dt);
  f.speed -= Math.sin(f.pitch) * 13 * dt;
  f.speed -= (f.flaps ? 4 : 0) * dt;
  f.speed = Math.max(0, Math.min(110, f.speed));

  // --- heading follows the bank ---
  const turnRate = (9.81 * Math.tan(f.bank)) / Math.max(f.speed, 22);
  f.heading += turnRate * dt * 0.85;

  // --- move ---
  const climb = f.speed * Math.sin(f.pitch);
  f.verticalSpeed = climb;
  f.y += climb * dt;
  f.x += Math.sin(f.heading) * f.speed * Math.cos(f.pitch) * dt;
  f.z -= Math.cos(f.heading) * f.speed * Math.cos(f.pitch) * dt;
  // the wind pushes the plane sideways, gently, whatever it does
  f.x += f.windX * dt;
  f.z += f.windZ * dt;

  // --- fuel burns with throttle: a full sortie fits in one tank ---
  // (0.22%/s at full throttle: ~450 s of full-power flying, ~700 s at
  // cruise — a complete ring run + tour + landing fits with margin)
  f.fuel = Math.max(0, f.fuel - f.throttle * 0.22 * dt);
  if (f.fuel <= 0 && !f._fuelWarned) {
    f._fuelWarned = true;
    events.push({ type: 'fuel-empty' });
  }

  // --- ground ---
  const ground = terrainHeight(f.x, f.z);
  const overRunway =
    f.x > runway.x0 && f.x < runway.x1 && f.z > runway.z0 && f.z < runway.z1;
  if (f.y <= ground + 2) {
    f.y = ground + 2;
    if (overRunway) {
      const sink = -f.verticalSpeed;
      const aligned =
        Math.abs(Math.sin(f.heading - Math.PI / 2)) < 0.45 ||
        Math.abs(Math.sin(f.heading + Math.PI / 2)) < 0.45;
      if (f.speed > MAX_LANDING_SPEED) {
        crash(f, 'TOO FAST TO LAND', events);
      } else if (!aligned) {
        crash(f, 'LANDED SIDEWAYS', events);
      } else if (sink > MAX_LANDING_SINK + 4) {
        crash(f, 'HARD LANDING', events);
      } else {
        f.landed = true;
        f.onGround = true;
        f.fuel = 100; // landing at the strip refuels the plane
        f.speed = Math.max(0, f.speed - 30 * dt);
        if (sink > MAX_LANDING_SINK) {
          f.damage = Math.min(100, f.damage + 18);
          events.push({ type: 'hard-landing', damage: f.damage });
        }
        events.push({ type: 'landed', sink, speed: f.speed });
      }
    } else if (f.y <= 2.5 && ground <= 1) {
      crash(f, 'DITCHED IN THE SEA', events);
    } else {
      crash(f, 'TERRAIN STRIKE', events);
    }
  }

  // --- soft ceiling: the sky is not a wall, just thin air ---
  if (f.y > 2400) {
    f.y = 2400;
    f.pitch = Math.min(f.pitch, 0);
  }
  return events;
}

function crash(f, reason, events) {
  f.crashed = true;
  f.crashReason = reason;
  events.push({ type: 'crash', reason });
}

// Scrape damage when the belly grazes terrain without a full strike.
// Cooldown of 1.5 s between scrapes, so one low pass cannot shred the plane.
// Never over the runway: a low final over the flat strip is flying, not grazing.
export function scrapeCheck(f, terrainHeight, dt, runway) {
  f._scrapeCd = Math.max(0, (f._scrapeCd || 0) - (dt || 0));
  const ground = terrainHeight(f.x, f.z);
  const overRunway = runway &&
    f.x > runway.x0 && f.x < runway.x1 && f.z > runway.z0 && f.z < runway.z1;
  if (!f.crashed && !f.landed && !overRunway && f._scrapeCd <= 0 && ground > 1 && f.y - ground < 6 && f.y - ground > 2) {
    f._scrapeCd = 1.5;
    f.damage = Math.min(100, f.damage + 12);
    if (f.damage >= 100) {
      f.crashed = true;
      f.crashReason = 'AIRFRAME FAILURE';
      return { type: 'crash', reason: 'AIRFRAME FAILURE' };
    }
    return { type: 'scrape', damage: f.damage };
  }
  return null;
}

// Reset for a new sortie, keeping nothing but the aircraft.
export function resetFlight(f, start) {
  const fresh = createFlight();
  Object.assign(f, fresh, start || {});
  f._fuelWarned = false;
}

// Forward unit vector of the plane (x east, y up, z south).
export function forwardOf(f) {
  const cp = Math.cos(f.pitch);
  return {
    x: Math.sin(f.heading) * cp,
    y: Math.sin(f.pitch),
    z: -Math.cos(f.heading) * cp,
  };
}
