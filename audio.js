// All sound is synthesised here: effects and one original tune per world.
let ac, master, sfxBus, musBus, noise, roll, timer, step = 0, next = 0, tune = null, sfxOn = true, musOn = true;

export function unlock() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    sfxBus = ac.createGain(); musBus = ac.createGain(); sfxBus.connect(master); musBus.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = ac.createBufferSource(); n.buffer = noise; n.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; roll = ac.createGain(); roll.gain.value = 0;
    n.connect(f).connect(roll).connect(sfxBus); n.start(); apply();
    timer = setInterval(tick, 50);
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume().catch(() => {}); });
const apply = () => { if (ac) { sfxBus.gain.value = sfxOn ? .9 : 0; musBus.gain.value = musOn ? .26 : 0; } };
export const setSfx = v => { sfxOn = v; apply(); };
export const setMusic = v => { musOn = v; apply(); };

function tone(f, t, d, type = 'triangle', v = .2, to = f, bus = sfxBus) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + d);
  o.connect(g).connect(bus); o.start(t); o.stop(t + d + .02);
}
function hiss(t, d, freq, q, v, bus = sfxBus, type = 'bandpass') {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f).connect(g).connect(bus); s.start(t, Math.random() * .8, d + .02);
}
export const rolling = v => { if (ac) roll.gain.setTargetAtTime(v * .9, ac.currentTime, .06); };
let lastHit = 0;
export const fx = {
  pin(v) { if (!ac) return; const t = ac.currentTime; if (t - lastHit < .012) return; lastHit = t; const k = Math.min(1, v / 14), p = 780 + Math.random() * 620; hiss(t, .07 + k * .06, p, 5, .5 + k * 1.3); tone(p * .9, t, .09, 'triangle', .1 + k * .22, p * .7); if (k > .5) hiss(t, .16, 320, 1.5, k * .9); },
  floor(v) { if (!ac) return; const t = ac.currentTime; if (t - lastHit < .02) return; lastHit = t; hiss(t, .08, 420 + Math.random() * 300, 3, Math.min(.6, v / 14)); },
  bumper() { if (!ac) return; const t = ac.currentTime; tone(210, t, .22, 'sine', .35, 520); tone(420, t, .12, 'triangle', .12, 800); },
  gutter() { if (!ac) return; const t = ac.currentTime; [330, 294, 262, 196].forEach((f, i) => tone(f, t + i * .17, .22, 'triangle', .2, f * .94)); hiss(t, .25, 160, 1, .9); },
  throw() { if (!ac) return; const t = ac.currentTime; hiss(t, .22, 900, .8, .3); tone(130, t, .16, 'sine', .5, 60); },
  tap() { if (!ac) return; const t = ac.currentTime; tone(620, t, .07, 'triangle', .16, 930); },
  sweep() { if (!ac) return; const t = ac.currentTime; tone(110, t, .8, 'sawtooth', .035, 150); hiss(t, .7, 500, 1, .1); },
  good() { if (!ac) return; const t = ac.currentTime; [523, 659, 784].forEach((f, i) => tone(f, t + i * .07, .2, 'triangle', .18)); },
  spare() { if (!ac) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => { tone(f, t + i * .09, .32, 'triangle', .22); tone(f * 2, t + i * .09, .2, 'sine', .07); }); cheer(t, 1.1, .16); },
  strike() { if (!ac) return; const t = ac.currentTime; tone(90, t, .6, 'sine', .7, 38); [392, 523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, t + .08 + i * .075, .5, 'triangle', .2); tone(f * 1.005, t + .08 + i * .075, .4, 'sawtooth', .05); }); [1047, 1319, 1568].forEach(f => tone(f, t + .6, .9, 'triangle', .13)); cheer(t + .15, 2, .3); },
  win() { if (!ac) return; const t = ac.currentTime; [523, 523, 659, 784, 659, 784, 1047].forEach((f, i) => { tone(f, t + i * .14, .3, 'triangle', .2); tone(f / 2, t + i * .14, .3, 'square', .05); }); cheer(t + .4, 2.6, .3); },
};
function cheer(t, d, v) { for (const f of [900, 1500, 2300]) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * .25); g.gain.linearRampToValueAtTime(0, t + d); s.connect(b).connect(g).connect(sfxBus); s.start(t); s.stop(t + d); } }

// Tunes: semitone steps from a root, one character of rhythm per 16th note.
const _ = null;
const TUNES = {
  space: { bpm: 104, root: 45, bass: [0, _, _, 0, _, _, 0, _, 5, _, _, 5, _, _, 7, _, 8, _, _, 8, _, _, 8, _, 3, _, _, 3, _, 7, 10, _], lead: [24, _, 31, _, 29, _, 27, _, _, _, 24, _, 27, _, 22, _, 20, _, 27, _, 32, _, 31, _, _, _, 27, _, 29, 27, 26, _], lt: 'triangle', bt: 'sawtooth', kick: 'x...x...x...x...', hat: '..x...x...x...x.' },
  cars: { bpm: 138, root: 40, bass: [0, _, 0, 0, _, 0, 3, 5, 0, _, 0, 0, _, 0, 10, 7, 5, _, 5, 5, _, 5, 8, 10, 7, _, 7, 7, 5, _, 3, _], lead: [_, _, 24, _, 27, 29, _, 24, _, _, 31, _, 29, 27, _, _, _, _, 29, _, 32, 34, _, 29, 31, _, _, 29, 27, _, 22, _], lt: 'square', bt: 'sawtooth', kick: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx' },
  critters: { bpm: 116, root: 48, bass: [0, _, _, _, 7, _, _, _, 5, _, _, _, 0, _, _, _, 9, _, _, _, 4, _, _, _, 5, _, _, _, 7, _, _, _], lead: [12, _, 16, 19, _, 16, _, 21, 19, _, 17, _, 16, _, _, _, 21, _, 24, 21, _, 19, _, 16, 17, _, 21, _, 19, _, 14, _], lt: 'sine', bt: 'triangle', kick: 'x.......x.......', hat: '..x...x...x..xx.' },
};
export const play = id => { if (tune !== TUNES[id]) { tune = TUNES[id]; step = 0; next = 0; } };
const hz = n => 440 * 2 ** ((n - 69) / 12);
function tick() {
  if (!tune || !musOn || ac.state !== 'running') { next = 0; return; }
  if (!next || next < ac.currentTime) next = ac.currentTime + .06;
  const s16 = 60 / tune.bpm / 4;
  while (next < ac.currentTime + .18) {
    const i = step % 32, k = step % 16, t = next, bar = Math.floor(step / 32) % 4;
    if (tune.bass[i] !== _) tone(hz(tune.root + tune.bass[i] - 12), t, s16 * 2.4, tune.bt, tune.bt === 'triangle' ? .5 : .2, undefined, musBus);
    if (tune.lead[i] !== _ && bar !== 3) { tone(hz(tune.root + tune.lead[i]), t, s16 * 3, tune.lt, tune.lt === 'square' ? .1 : .28, undefined, musBus); if (tune.lt === 'sine') tone(hz(tune.root + tune.lead[i] + 24), t, .06, 'sine', .1, undefined, musBus); }
    if (bar >= 1 && k % 4 === 2) for (const n of [12, 19]) tone(hz(tune.root + (tune.bass[i & ~7] ?? 0) + n), t, s16 * 1.6, 'triangle', .1, undefined, musBus);
    if (tune.kick[k] === 'x') tone(120, t, .16, 'sine', .7, 42, musBus);
    if (tune.snare?.[k] === 'x') hiss(t, .14, 1900, .7, .45, musBus);
    if (tune.hat[k] === 'x') hiss(t, .04, 7500, 1, .22, musBus, 'highpass');
    next += s16; step++;
  }
}
