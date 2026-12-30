// All sound is synthesized, no audio files.
let ac, master, eng, noiseBuf, siren, sirenG, wind, windG, skidG, rotorG;
export const audio = { on: true };
export function initAudio() {
  if (ac) { if (ac.state !== 'running') ac.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  ac = new C(); master = ac.createGain(); master.gain.value = audio.on ? .8 : 0;
  const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // engine: two saws + square sub through a waveshaper and lowpass
  const g = ac.createGain(), lp = ac.createBiquadFilter(), ws = ac.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) cv[i] = Math.tanh((i / 128 - 1) * 3.2); ws.curve = cv; lp.type = 'lowpass'; lp.frequency.value = 900; g.gain.value = 0;
  const o = ['sawtooth', 'sawtooth', 'square'].map((t, i) => { const x = ac.createOscillator(), k = ac.createGain(); x.type = t; k.gain.value = [.35, .22, .3][i]; x.connect(k); k.connect(ws); x.start(); return x; });
  const trem = ac.createOscillator(), tg = ac.createGain(); tg.gain.value = 0; trem.connect(tg); tg.connect(g.gain); trem.start();
  ws.connect(lp); lp.connect(g); g.connect(master); eng = { o, g, lp, trem, tg };
  const loop = (type, f, q) => { const n = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); n.buffer = noiseBuf; n.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; n.connect(b); b.connect(v); v.connect(master); n.start(); return [b, v]; };
  [wind, windG] = loop('bandpass', 600, .5); [, skidG] = loop('bandpass', 1900, 5); [, rotorG] = loop('lowpass', 160, 1);
  const rl = ac.createOscillator(), rk = ac.createGain(); rl.frequency.value = 11; rk.gain.value = .0; rl.connect(rk); rk.connect(rotorG.gain); rl.start(); rotorG._k = rk;
  siren = ac.createOscillator(); siren.type = 'triangle'; sirenG = ac.createGain(); sirenG.gain.value = 0; const sf = ac.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1100; sf.Q.value = .8; siren.connect(sf); sf.connect(sirenG); sirenG.connect(master); siren.start();
}
export function setSound(on) { audio.on = on; if (ac) master.gain.setTargetAtTime(on ? .8 : 0, ac.currentTime, .05); }
export const suspend = s => ac && (s ? ac.suspend() : ac.resume());
export function quiet() { if (!ac) return; for (const g of [eng.g, sirenG, windG, skidG, rotorG]) g.gain.setTargetAtTime(0, ac.currentTime, .08); rotorG._k.gain.value = 0; eng.tg.gain.value = 0; }
export function tick(kind, rpm, load, v, sir, skid, heli, t) {
  if (!ac) return; const n = ac.currentTime, S = (p, x, k = .04) => p.setTargetAtTime(x, n, k);
  const base = { pedal: 0, ev: 150 + rpm * 620, four: 42 + rpm * 105, two: 62 + rpm * 190 }[kind];
  if (kind === 'pedal') { S(eng.g.gain, 0); eng.tg.gain.value = 0; if (v > 1.5 && load < .1) { audio._c = (audio._c || 0) + v * .28; if (audio._c > 4) { audio._c = 0; blip(2600, .012, .05, 'square'); } } }
  else {
    S(eng.o[0].frequency, base); S(eng.o[1].frequency, base * (kind === 'ev' ? 2.01 : 1.503)); S(eng.o[2].frequency, base / 2);
    S(eng.lp.frequency, kind === 'ev' ? 700 + rpm * 900 : 420 + rpm * 1500 + load * 1100); S(eng.g.gain, kind === 'ev' ? .015 + load * .035 + rpm * .02 : .05 + load * .07 + rpm * .03);
    eng.trem.frequency.value = Math.max(4, base / 4); eng.tg.gain.value = kind === 'ev' ? 0 : .03;
  }
  S(windG.gain, Math.min(.12, v * v * .0001)); S(skidG.gain, skid ? .09 : 0, .05);
  S(rotorG.gain, heli * .5, .1); rotorG._k.gain.value = heli * .4;
  const cyc = t % 9 < 5 ? 950 + 420 * Math.sin(t * 2.1) : 950 + 420 * Math.sin(t * 17); S(siren.frequency, cyc, .015); S(sirenG.gain, sir * .13, .1);
}
export function blip(f, d, v = .15, type = 'triangle', to = f, at = 0) { if (!ac) return; const n = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), n + d); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + d); o.connect(g); g.connect(master); o.start(n); o.stop(n + d + .02); }
export function crash(v = 1) { if (!ac) return; const n = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(3200 * v + 500, n); f.frequency.exponentialRampToValueAtTime(180, n + .35); g.gain.setValueAtTime(.5 * v, n); g.gain.exponentialRampToValueAtTime(.001, n + .4); s.connect(f); f.connect(g); g.connect(master); s.start(n, Math.random() * .5); s.stop(n + .45); blip(120, .18, .35 * v, 'sine', 40); }
export const cash = () => { blip(880, .09, .1); blip(1320, .16, .1, 'triangle', 1320, .07); };
export const horn = v => { blip(390, .32, .07 * v, 'square'); blip(490, .32, .06 * v, 'square'); };
export const win = () => [523, 659, 784, 1046].forEach((f, i) => blip(f, .22, .12, 'triangle', f, i * .09));
export const lose = () => [330, 262, 196].forEach((f, i) => blip(f, .3, .13, 'sawtooth', f * .96, i * .16));
