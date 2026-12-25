// Every sound a game makes, worked out on the spot: no files. Quiet enough for a classroom, and one button
// turns all of them off. A browser lets a page make sound only after someone has touched it.
let ac = null,
  out = null,
  noise = null,
  last = 0;
export const sound = { on: true };

function start() {
  if (!sound.on || typeof window === 'undefined') return null;
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      out = ac.createDynamicsCompressor();
      out.connect(ac.destination);
      noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.25), ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  } catch (_) {
    return null;
  }
  return ac;
}
// Call this from a tap, so the first real sound isn't lost.
export const wake = () => void start();

function tone(f, dur, { type = 'sine', gain = 0.1, when = 0, to } = {}) {
  const a = start();
  if (!a) return;
  const t = a.currentTime + when,
    o = a.createOscillator(),
    g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.03);
}
function knock(freq, dur, gain, q = 1.2, when = 0) {
  const a = start();
  if (!a) return;
  const t = a.currentTime + when,
    s = a.createBufferSource(),
    f = a.createBiquadFilter(),
    g = a.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.1, dur + 0.02);
}
export const sfx = {
  // two enamelled things meeting; `hard` from 0 to 1
  clack(hard = 0.5, low = false) {
    const now = performance.now();
    if (now - last < 14) return; // five dice landing together are one clatter, not five
    last = now;
    knock((low ? 520 : 1900) + Math.random() * 500, low ? 0.07 : 0.035, 0.1 + 0.5 * hard, 1.6);
    if (!low) tone(2400 + Math.random() * 900, 0.04, { type: 'triangle', gain: 0.02 + 0.05 * hard });
  },
  // a disc landing in a rack of discs: a duller, woodier knock than a die on felt
  disc: (hard = 0.5) => (knock(1150 + Math.random() * 250, 0.045, 0.12 + 0.5 * hard, 1.4), tone(410 + Math.random() * 60, 0.07, { gain: 0.03 + 0.09 * hard, to: 300 })),
  tick: () => knock(2600, 0.012, 0.07, 3),
  press: () => (knock(700, 0.05, 0.3), tone(180, 0.07, { gain: 0.12, to: 120 })),
  pick: () => tone(620, 0.07, { type: 'triangle', gain: 0.06, to: 880 }),
  put: () => (knock(900, 0.04, 0.25), tone(300, 0.05, { gain: 0.05 })),
  count: (i) => tone(660 * 2 ** (Math.min(i, 10) / 12), 0.09, { type: 'triangle', gain: 0.07 }),
  keep: () => [784, 1047].forEach((f, i) => tone(f, 0.2, { type: 'triangle', gain: 0.08, when: i * 0.08 })),
  none: () => tone(330, 0.22, { gain: 0.07, to: 247 }),
  flap: (i) => knock(1300 + (i % 5) * 90, 0.02, 0.12, 2),
  great: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.26, { type: 'triangle', gain: 0.09, when: i * 0.07 })),
  bell: () => [1, 2.02, 2.76, 4.1].forEach((k, i) => [0, 0.32].forEach((when) => tone(980 * k, 1.3 - i * 0.22, { gain: 0.09 / (i + 1), when }))),
  win: () => {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.7 : 0.18, { type: 'triangle', gain: 0.1, when: i * 0.13 }));
    [1319, 1568].forEach((f) => tone(f, 0.7, { type: 'triangle', gain: 0.05, when: 0.65 }));
  },
};
