// Tiny WebAudio sound kit: every sound is synthesized, no audio files.
// The context is created on the first user gesture, as browsers require.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.015); },
  bump() { tone(90, 0.09, 'square', 0.03); },
  key() { tone(880, 0.12, 'sine', 0.07); tone(1318, 0.18, 'sine', 0.07, 0.09); },
  gem() { tone(1568, 0.1, 'sine', 0.06); tone(2093, 0.16, 'sine', 0.05, 0.07); },
  chalk() { tone(2400, 0.05, 'sawtooth', 0.012); },
  gate() { tone(196, 0.5, 'triangle', 0.09, 0, 392); tone(294, 0.5, 'sine', 0.06, 0.12, 588); },
  wisp() { tone(620, 0.35, 'sine', 0.08, 0, 140); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, i * 0.11)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, i * 0.16)); },
  click() { tone(660, 0.06, 'sine', 0.04); },
};
