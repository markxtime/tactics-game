// audio.js — every sound is synthesized with WebAudio: no files, no
// network. Short enveloped oscillators for UI and combat, filtered
// noise for fire and footsteps, and a slow minor-key lute-ish loop
// under the battle.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startMusic();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, vol = 0.2, filterFreq = 1200, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  select: () => tone(660, 0.09, 'triangle', 0.12),
  cursor: () => tone(440, 0.05, 'triangle', 0.05),
  confirm: () => { tone(523, 0.1, 'triangle', 0.14); tone(784, 0.14, 'triangle', 0.12, null, 0.07); },
  cancel: () => tone(330, 0.1, 'triangle', 0.1, 220),
  step: () => noise(0.07, 0.05, 700),
  sword: () => { noise(0.16, 0.22, 3800); tone(1180, 0.12, 'square', 0.05, 340); },
  bow: () => { noise(0.2, 0.14, 2600); tone(920, 0.18, 'sine', 0.08, 380); },
  fire: () => { noise(0.55, 0.3, 900); tone(140, 0.5, 'sawtooth', 0.1, 60); },
  hex: () => { tone(880, 0.3, 'sine', 0.1, 440); tone(932, 0.3, 'sine', 0.07, 466, 0.05); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.35, 'sine', 0.1, null, i * 0.09)),
  hurt: () => tone(180, 0.18, 'square', 0.12, 90),
  miss: () => noise(0.14, 0.1, 3000),
  death: () => { tone(392, 0.4, 'triangle', 0.14, 196); noise(0.3, 0.1, 500, 0.05); },
  shield: () => { tone(262, 0.25, 'square', 0.08); tone(392, 0.3, 'square', 0.06, null, 0.06); },
  horn: () => { tone(196, 0.5, 'sawtooth', 0.1); tone(294, 0.6, 'sawtooth', 0.09, null, 0.12); },
  bell: () => { tone(1046, 1.1, 'sine', 0.16); tone(1568, 0.8, 'sine', 0.07); tone(2093, 0.5, 'sine', 0.04); },
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.14, null, i * 0.14)),
  defeat: () => [392, 370, 349, 311].forEach((f, i) => tone(f, 0.55, 'triangle', 0.13, null, i * 0.18)),
};

// A slow plucked figure in D minor — two bars of lute and a low drone
// note each bar. Quiet enough to sit under tactics thinking.
const MELODY = [293.7, 0, 349.2, 440, 0, 392, 349.2, 0, 293.7, 0, 261.6, 293.7, 0, 220, 0, 0];
const BASS = [73.4, 0, 0, 0, 87.3, 0, 0, 0, 65.4, 0, 0, 0, 73.4, 0, 0, 0];

function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted || ctx.state !== 'running') return;
    const note = MELODY[musicStep % MELODY.length];
    const bass = BASS[musicStep % BASS.length];
    if (note) tone(note, 0.55, 'triangle', 0.045);
    if (bass) tone(bass, 1.6, 'sine', 0.07);
    musicStep++;
  }, 420);
}
