// All sound is synthesized. Nothing here loads a file.
import { G, clamp, rand, insideTank } from './state.js';

let ctx, master, muffle, verb, noiseBuf;
let eng = null, wind = null, drone = null, hiss = null, radioBus = null, voiceBed = null;
let voiceSrc = null, voiceId = 0;
const voiceCache = new Map();
let heartT = 0;

function makeNoise() {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function makeImpulse(sec, decay) {
  const len = ctx.sampleRate * sec;
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}

function loopNoise(type, f, q, gain, dest = muffle) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(fl); fl.connect(g); g.connect(dest); s.start();
  return { s, fl, g };
}

// Short filtered-noise hit. The building block for almost every impact.
function burst({ f = 800, q = 1, type = 'bandpass', dur = 0.2, vol = 0.4, pan = 0, attack = 0.002, wet = 0.15, slide = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (slide) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
  s.connect(fl); fl.connect(g); g.connect(p); p.connect(muffle);
  if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w); w.connect(verb); }
  s.start(t, Math.random() * 1.5, dur + 0.05);
}

function tone({ f = 200, type = 'sine', dur = 0.3, vol = 0.3, pan = 0, slide = 0, wet = 0.1, delay = 0, dest = null }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(10, f * slide), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
  o.connect(g); g.connect(p); p.connect(dest || muffle);
  if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w); w.connect(verb); }
  o.start(t); o.stop(t + dur + 0.05);
}

// A falling sub-bass sweep. Goes under every impact so hits land in the chest.
function punch(vol, pan = 0, f = 130, dur = 0.34, delay = 0) {
  tone({ f, dur, vol, pan, slide: 0.28, wet: 0.08, delay });
  tone({ f: f * 2, type: 'triangle', dur: dur * 0.4, vol: vol * 0.4, pan, slide: 0.35, wet: 0, delay });
}

export const Sfx = {
  init() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 7; comp.attack.value = 0.004; comp.release.value = 0.22;
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 18000;
    // The weight: boosted lows into soft saturation, so big hits thicken instead of clipping.
    const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 130; shelf.gain.value = 8;
    const sat = ctx.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) curve[i] = Math.tanh((i / 511.5 - 1) * 1.8);
    sat.curve = curve; sat.oversample = '2x';
    muffle.connect(shelf); shelf.connect(sat); sat.connect(master); master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = makeNoise();
    verb = ctx.createConvolver(); verb.buffer = makeImpulse(2.6, 2.4);
    const vg = ctx.createGain(); vg.gain.value = 0.55; verb.connect(vg); vg.connect(muffle);

    hiss = loopNoise('highpass', 5000, 0.5, 0.002, master);
    wind = loopNoise('bandpass', 420, 0.8, 0.03);
    // Radio: narrow band and mildly overdriven. Goes straight to master, so a ringing blast
    // can muffle the world while the voices stay perfectly clear. They aren't coming through your ears.
    radioBus = ctx.createBiquadFilter(); radioBus.type = 'highpass'; radioBus.frequency.value = 380; radioBus.Q.value = 0.7;
    const radioLow = ctx.createBiquadFilter(); radioLow.type = 'lowpass'; radioLow.frequency.value = 3100; radioLow.Q.value = 0.9;
    const radioPeak = ctx.createBiquadFilter(); radioPeak.type = 'peaking'; radioPeak.frequency.value = 1700; radioPeak.gain.value = 7;
    const drive = ctx.createWaveShaper();
    const driveCurve = new Float32Array(512);
    for (let i = 0; i < 512; i++) driveCurve[i] = Math.tanh((i / 255.5 - 1) * 3);
    drive.curve = driveCurve;
    const rg = ctx.createGain(); rg.gain.value = 0.75;
    radioBus.connect(radioPeak); radioPeak.connect(drive); drive.connect(radioLow); radioLow.connect(rg); rg.connect(master);
    voiceBed = loopNoise('bandpass', 2400, 0.6, 0, radioBus);

    // Engine: two detuned low oscillators and rumble noise.
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 32;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 48;
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 240;
    const g = ctx.createGain(); g.gain.value = 0;
    const o1g = ctx.createGain(); o1g.gain.value = 0.5;
    const o2g = ctx.createGain(); o2g.gain.value = 0.22;
    o1.connect(o1g); o2.connect(o2g); o1g.connect(fl); o2g.connect(fl); fl.connect(g); g.connect(muffle);
    o1.start(); o2.start();
    const rum = loopNoise('lowpass', 160, 0.7, 0, g);
    eng = { o1, o2, fl, g, rum };

    // Drone: slow beating sines that Dread pushes up.
    const d1 = ctx.createOscillator(); d1.frequency.value = 54;
    const d2 = ctx.createOscillator(); d2.frequency.value = 54.7;
    const d3 = ctx.createOscillator(); d3.frequency.value = 81.3;
    const dg = ctx.createGain(); dg.gain.value = 0.03;
    [d1, d2, d3].forEach((o) => { o.connect(dg); o.start(); });
    dg.connect(muffle);
    drone = { dg };
  },

  suspend() { ctx?.suspend(); },
  resume() { ctx?.resume(); },

  spatial(x, z, range = 200) {
    const cam = G.camera;
    if (!cam) return { vol: 1, pan: 0 };
    const px = insideTank() ? G.tank.pos.x : cam.position.x;
    const pz = insideTank() ? G.tank.pos.z : cam.position.z;
    const dx = x - px, dz = z - pz;
    const d = Math.hypot(dx, dz);
    const yaw = insideTank() ? G.tank.yaw + (G.mode === 'interior' ? G.player.yaw : 0) : G.player.yaw;
    const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    return { vol: clamp(1 - d / range, 0, 1) ** 1.5, pan: d > 0.1 ? clamp(side / Math.max(d, 8), -0.9, 0.9) : 0, d };
  },

  update(dt) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const tank = G.tank;
    const inside = insideTank();
    const load = tank ? clamp(Math.abs(tank.speed) / 9, 0, 1) : 0;
    const on = tank?.engineOn;
    const base = inside ? 0.42 : 0.2 * clamp(1 - (tank ? tank.pos.distanceTo(G.player.pos) : 0) / 160, 0.05, 1);
    const duck = voiceSrc ? 0.5 : 1; // The engine drops under speech so the words stay clear.
    eng.g.gain.setTargetAtTime(on ? base * (0.65 + load * 0.5) * duck : 0, t, 0.25);
    eng.o1.frequency.setTargetAtTime(30 + load * 34 + (tank?.throttle || 0) * 8, t, 0.3);
    eng.o2.frequency.setTargetAtTime(45.5 + load * 52, t, 0.3);
    eng.fl.frequency.setTargetAtTime(200 + load * 500, t, 0.3);
    eng.rum.g.gain.setTargetAtTime(on ? 0.4 + load * 0.4 : 0, t, 0.3);
    wind.g.gain.setTargetAtTime(inside ? 0.012 : 0.06, t, 0.4);
    wind.fl.frequency.setTargetAtTime(380 + Math.sin(G.t * 0.3) * 160, t, 1);
    drone.dg.gain.setTargetAtTime(0.02 + G.dread * 0.0011, t, 0.8);
    hiss.g.gain.setTargetAtTime(0.002 + G.wear * 0.001 + G.dread * 0.00006, t, 1);

    if (G.dread > 62 && G.running) {
      heartT -= dt;
      if (heartT <= 0) {
        heartT = 1.15 - (G.dread - 62) * 0.012;
        const v = 0.12 + (G.dread - 62) * 0.006;
        tone({ f: 58, dur: 0.14, vol: v, wet: 0, slide: 0.6 });
        tone({ f: 52, dur: 0.16, vol: v * 0.75, wet: 0, slide: 0.6, delay: 0.2 });
      }
    }
  },

  // Interior hull hit. pan is -1 left to +1 right relative to the cabin.
  knock(pan = 0, vol = 0.5) {
    punch(vol * 0.9, pan, 115, 0.22);
    tone({ f: 96, dur: 0.16, vol, pan, slide: 0.7, wet: 0.2 });
    tone({ f: 233, type: 'triangle', dur: 0.09, vol: vol * 0.45, pan, wet: 0.2 });
    burst({ f: 700, q: 2, dur: 0.05, vol: vol * 0.5, pan, wet: 0.1 });
  },
  clang(vol = 0.7, pan = 0) {
    punch(vol * 0.85, pan, 105, 0.4);
    [310, 487, 713, 1171, 1693].forEach((f, i) => tone({ f, type: 'triangle', dur: 1.1 - i * 0.14, vol: vol * 0.3 / (i + 1), pan, wet: 0.4 }));
    burst({ f: 1800, q: 1, dur: 0.1, vol: vol * 0.5, pan });
  },
  ratchet(vol = 0.42) {
    punch(0.16, 0, 150, 0.07);
    burst({ f: 2600, q: 5, dur: 0.035, vol, wet: 0.1 });
    tone({ f: 420 + rand(-20, 20), type: 'square', dur: 0.02, vol: vol * 0.3, wet: 0 });
  },
  thud(vol = 0.5) {
    punch(vol * 1.1, 0, 95, 0.42);
    tone({ f: 70, dur: 0.24, vol, slide: 0.5, wet: 0.2 });
    burst({ f: 500, q: 1, dur: 0.07, vol: vol * 0.4 });
  },
  chain(vol = 0.1) { burst({ f: 3400, q: 3, dur: 0.05, vol, wet: 0.05 }); },
  switchClick() { burst({ f: 3000, q: 4, dur: 0.02, vol: 0.2, wet: 0 }); tone({ f: 900, type: 'square', dur: 0.015, vol: 0.05, wet: 0 }); },
  dryClick() { burst({ f: 1900, q: 6, dur: 0.03, vol: 0.45, wet: 0.15 }); },
  breech() { punch(0.5, 0, 90, 0.3); tone({ f: 130, type: 'sawtooth', dur: 0.3, vol: 0.18, slide: 0.6 }); burst({ f: 1200, q: 2, dur: 0.14, vol: 0.4 }); },
  pin() { burst({ f: 5200, q: 8, dur: 0.05, vol: 0.3 }); tone({ f: 1800, dur: 0.08, vol: 0.08 }); },
  shot(vol = 0.7, pan = 0) {
    punch(vol * 1.2, pan, 165, 0.3);
    burst({ f: 3800, type: 'highpass', q: 0.5, dur: 0.05, vol: vol * 0.8, pan, wet: 0.5 }); // crack
    burst({ f: 2200, type: 'lowpass', q: 0.5, dur: 0.22, vol, pan, wet: 0.5, slide: 0.15 });
    tone({ f: 150, dur: 0.12, vol: vol * 0.6, pan, slide: 0.4, wet: 0.2 });
  },
  starter() {
    for (let i = 0; i < 8; i++) tone({ f: 40 + i * 2, type: 'sawtooth', dur: 0.17, vol: 0.2, delay: i * 0.24, wet: 0, slide: 1.3 });
  },
  mortarFire() {
    // Crack, chest-punch, then a long sub roll while dust and rivets rain on the plate.
    burst({ f: 4200, type: 'highpass', q: 0.5, dur: 0.09, vol: 1, wet: 0.6 });
    punch(1.2, 0, 150, 0.9);
    punch(0.9, 0, 62, 2.8, 0.05);
    tone({ f: 38, dur: 4, vol: 0.7, slide: 0.7, wet: 0.3, delay: 0.1 });
    for (let i = 0; i < 12; i++) setTimeout(() => burst({ f: rand(2500, 6000), q: 6, dur: 0.03, vol: rand(0.05, 0.16), pan: rand(-0.8, 0.8), wet: 0.2 }), 500 + i * rand(90, 240));
    burst({ f: 900, type: 'lowpass', q: 0.4, dur: 3.2, vol: 1.0, wet: 0.7, slide: 0.08 });
    tone({ f: 54, dur: 2.2, vol: 0.95, slide: 0.35, wet: 0.5 });
    tone({ f: 90, type: 'sawtooth', dur: 0.8, vol: 0.5, slide: 0.3, wet: 0.5 });
    burst({ f: 2600, type: 'highpass', q: 0.4, dur: 1.5, vol: 0.28, wet: 0.5, attack: 0.1 }); // rocket whoosh
    this.deafen(4.5);
  },
  explosion(x, z) {
    const s = this.spatial(x, z, 1500);
    const v = Math.max(0.2, s.vol);
    // Sound travels at 340 m/s: you see the flash, then wait for it to reach you.
    setTimeout(() => {
      punch(v * 1.3, s.pan, 120, 1.1);
      punch(v, s.pan, 55, 3);
      if (s.d < 300) burst({ f: 3000, type: 'highpass', q: 0.5, dur: 0.08, vol: v * 0.8, pan: s.pan, wet: 0.6 });
      burst({ f: 700, type: 'lowpass', q: 0.4, dur: 3.6, vol: v, pan: s.pan, wet: 0.9, slide: 0.1 });
      tone({ f: 42, dur: 2.6, vol: v * 0.9, pan: s.pan, slide: 0.5, wet: 0.6 });
      if (s.d < 80) this.deafen(3);
      G.shake = Math.max(G.shake, v * 0.5);
    }, Math.min((s.d || 0) / 340, 3) * 1000);
  },
  deafen(sec) {
    if (!ctx) return;
    const t = ctx.currentTime;
    muffle.frequency.cancelScheduledValues(t);
    muffle.frequency.setValueAtTime(420, t);
    muffle.frequency.exponentialRampToValueAtTime(18000, t + sec);
    tone({ f: 4100, dur: sec, vol: 0.05, wet: 0, dest: master });
  },
  groan(pan = 0, vol = 0.25) {
    if (!ctx) return;
    tone({ f: rand(70, 110), type: 'sawtooth', dur: rand(0.7, 1.4), vol: vol * 0.45, pan, slide: 0.65, wet: 0.5 });
    burst({ f: rand(500, 800), q: 6, dur: 0.9, vol: vol * 0.5, pan, attack: 0.15, wet: 0.5 });
  },
  whisper(pan = rand(-0.8, 0.8)) { for (let i = 0; i < 5; i++) setTimeout(() => burst({ f: rand(2200, 5000), q: 7, dur: rand(0.08, 0.22), vol: 0.1, pan, attack: 0.03, wet: 0.7 }), i * rand(70, 150)); },
  sting() {
    [220, 233, 311, 466, 622].forEach((f) => tone({ f, type: 'sawtooth', dur: 1.1, vol: 0.13, slide: 0.94, wet: 0.5 }));
    burst({ f: 3000, q: 0.6, dur: 0.6, vol: 0.4, wet: 0.5 });
  },
  bell(vol = 0.8, pan = 0) {
    punch(vol, pan, 70, 1.6);
    tone({ f: 42, dur: 9, vol: vol * 0.45, pan, wet: 0.5 });
    [0.56, 1, 1.19, 1.5, 2, 2.74, 3.76, 5.4].forEach((r, i) => tone({ f: 84 * r, dur: 9 - i * 0.8, vol: vol * 0.32 / (1 + i * 0.5), pan, wet: 0.8 }));
    burst({ f: 500, q: 1, dur: 0.1, vol: vol * 0.5, pan, wet: 0.7 });
  },
  dogFire(x, z) {
    const s = this.spatial(x, z, 400);
    punch(0.9 * s.vol + 0.25, s.pan, 110, 0.8);
    tone({ f: 80, dur: 0.9, vol: 0.6 * s.vol + 0.1, pan: s.pan, slide: 0.4, wet: 0.7 });
    burst({ f: 1500, type: 'lowpass', dur: 0.8, vol: 0.5 * s.vol + 0.1, pan: s.pan, wet: 0.8, slide: 0.2 });
  },
  dogMove(x, z) {
    const s = this.spatial(x, z, 180);
    if (s.vol <= 0) return;
    burst({ f: 240, q: 5, dur: 0.5, vol: 0.2 * s.vol, pan: s.pan, attack: 0.2, wet: 0.6 });
    tone({ f: 620 + rand(-70, 70), type: 'triangle', dur: 0.5, vol: 0.03 * s.vol, pan: s.pan, slide: 1.1, wet: 0.6 });
  },
  step(soft = true) { burst({ f: soft ? 620 : 900, q: 1.1, dur: 0.09, vol: soft ? 0.09 : 0.17, wet: 0.05 }); },
  pickup() { burst({ f: 2200, q: 4, dur: 0.08, vol: 0.2 }); tone({ f: 660, dur: 0.1, vol: 0.06, type: 'square', wet: 0 }); },
  cough() { burst({ f: 900, q: 1.3, dur: 0.14, vol: 0.2, wet: 0.1 }); setTimeout(() => burst({ f: 780, q: 1.3, dur: 0.18, vol: 0.2, wet: 0.1 }), 220); },
  flare() { burst({ f: 3000, type: 'highpass', q: 0.5, dur: 1.2, vol: 0.2, attack: 0.1, wet: 0.5 }); tone({ f: 500, dur: 0.1, vol: 0.2, type: 'square' }); },
  splat() { punch(0.55, 0, 100, 0.26); burst({ f: 340, q: 0.8, dur: 0.26, vol: 0.5, slide: 0.4, wet: 0.2 }); tone({ f: 60, dur: 0.18, vol: 0.4, slide: 0.6, wet: 0 }); },
  crunch() { punch(0.5, 0, 85, 0.45); burst({ f: 900, q: 0.8, dur: 0.5, vol: 0.32, slide: 0.3, wet: 0.2 }); },
  fieldPhone() { for (let i = 0; i < 2; i++) for (let k = 0; k < 8; k++) tone({ f: 1080, type: 'square', dur: 0.04, vol: 0.05, delay: i * 0.5 + k * 0.05, wet: 0.4 }); },

  // Plays one pre-rendered line through the radio. Newer lines replace older ones.
  async voice(key, b64, dur, pitch) {
    if (!ctx) return;
    const id = ++voiceId;
    this.stopVoice(true);
    let buf = voiceCache.get(key);
    if (!buf) {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      try {
        buf = await ctx.decodeAudioData(bytes.buffer);
      } catch {
        // A browser that can't decode Ogg still gets radio chatter under the subtitles.
        if (id === voiceId) this.babble(Math.min(dur, 6), pitch);
        return;
      }
      voiceCache.set(key, buf);
    }
    if (id !== voiceId) return;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain(); g.gain.value = 1.5;
    s.connect(g); g.connect(radioBus);
    s.onended = () => { if (voiceSrc === s) this.stopVoice(); };
    voiceSrc = s;
    voiceBed.g.gain.setTargetAtTime(0.03, ctx.currentTime, 0.04);
    this.static(0.09, 0.09);
    s.start(ctx.currentTime + 0.05);
  },
  stopVoice(keepBed = false) {
    if (voiceSrc) { const s = voiceSrc; voiceSrc = null; s.onended = null; try { s.stop(); } catch { /* not started yet */ } }
    if (!ctx || keepBed) return;
    voiceId++;
    voiceBed.g.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    this.static(0.06, 0.07); // the squelch when the key lifts
  },

  // Formant-ish gibberish through the radio filter; the subtitles carry the words.
  babble(dur, base = 130) {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const n = Math.floor(dur * 7);
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.16) continue;
      const t = t0 + i / 7 + rand(0, 0.03);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * rand(0.88, 1.24), t);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = rand(500, 1900); f.Q.value = 3;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + rand(0.09, 0.15));
      o.connect(f); f.connect(g); g.connect(radioBus);
      o.start(t); o.stop(t + 0.18);
    }
    this.static(0.12, 0.05);
    setTimeout(() => this.static(0.1, 0.05), dur * 1000);
  },
  static(dur = 0.4, vol = 0.14) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const g = ctx.createGain(); const t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(g); g.connect(radioBus); s.start(t, Math.random(), dur + 0.02);
  },
  harmonica() {
    const notes = [392, 440, 494, 440, 392, 330, 392, 294];
    notes.forEach((f, i) => {
      tone({ f, type: 'square', dur: 0.62, vol: 0.05, delay: i * 0.55, wet: 0.2, dest: radioBus });
      tone({ f: f * 1.5, type: 'triangle', dur: 0.58, vol: 0.022, delay: i * 0.55, wet: 0.2, dest: radioBus });
    });
  },
  rewind(sec = 1.8) {
    if (!ctx) return;
    tone({ f: 500, type: 'sawtooth', dur: sec, vol: 0.09, slide: 3.6, wet: 0, dest: master });
    burst({ f: 3500, q: 0.6, dur: sec, vol: 0.2, wet: 0, attack: 0.06 });
  },
  tapeIn() {
    burst({ f: 1600, q: 2, dur: 0.1, vol: 0.5, wet: 0 });
    setTimeout(() => burst({ f: 700, q: 2, dur: 0.16, vol: 0.5, wet: 0 }), 300);
  },
};
