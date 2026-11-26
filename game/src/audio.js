// audio.js — Caldera Skies 3D sounds.
// All WebAudio, no files: an engine hum tied to the throttle, a ring chime,
// a checkpoint chime, a stall warning beep, a crash thud and a landing
// fanfare. Audio starts only after the first user gesture.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let engineFilter = null;

export function startAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    ctx = null;
    return;
  }
  // engine: two detuned saws through a low-pass, gain follows the throttle
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  const osc2 = ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.value = 58;
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 320;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineOsc.connect(engineFilter);
  osc2.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(ctx.destination);
  engineOsc.start();
  osc2.start();
}

export function setEngine(throttle, flying) {
  if (!ctx || !engineGain) return;
  const target = flying ? 0.02 + throttle * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.15);
  if (engineOsc) engineOsc.frequency.setTargetAtTime(45 + throttle * 55, ctx.currentTime, 0.2);
}

function tone(freq, dur, type, vol, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol || 0.12, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function ringChime() {
  tone(880, 0.35, 'sine', 0.14);
  tone(1318, 0.4, 'sine', 0.1, 0.08);
}

export function checkpointChime() {
  tone(659, 0.25, 'triangle', 0.12);
  tone(988, 0.35, 'triangle', 0.1, 0.1);
}

export function warnBeep() {
  tone(440, 0.18, 'square', 0.06);
}

export function crashThud() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(120, t);
  osc.frequency.exponentialRampToValueAtTime(35, t + 0.4);
  gain.gain.setValueAtTime(0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.5);
  tone(160, 0.3, 'sawtooth', 0.08);
}

export function landingFanfare() {
  tone(523, 0.2, 'triangle', 0.12);
  tone(659, 0.2, 'triangle', 0.12, 0.12);
  tone(784, 0.45, 'triangle', 0.14, 0.24);
}
