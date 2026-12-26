// Ses motoru: gerçek CAF M4 kayıtlarından granüler çekiş/fren (hız eşlemeli), yuvarlanma, tünel, korna, kapı, anonslar.
// Kayıtlar assets/audio altında; manifest: assets/audio/sounds.json (tools/cut_audio.py üretir).
const AC = window.AudioContext || window.webkitAudioContext;

export class Sound {
  constructor() {
    this.ctx = new AC(); this.buf = {}; this.ok = false;
    this.master = this.ctx.createGain(); this.master.gain.value = 0.9;
    // tünel yankısı (sentetik dürtü yanıtı)
    this.verb = this.ctx.createConvolver(); this.verb.buffer = this._ir(1.6, 2.2);
    this.verbGain = this.ctx.createGain(); this.verbGain.gain.value = 0.35;
    this.dry = this.ctx.createGain();
    this.bus = this.ctx.createGain(); // tren sesleri
    this.bus.connect(this.dry); this.bus.connect(this.verb); this.verb.connect(this.verbGain);
    // kabin/iç filtre (dış ses kabinde boğuk)
    this.lp = this.ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 9000;
    this.dry.connect(this.lp); this.verbGain.connect(this.lp); this.lp.connect(this.master);
    this.ui = this.ctx.createGain(); this.ui.connect(this.master); // anons/ikaz (filtresiz)
    this.master.connect(this.ctx.destination);
    this.layers = {}; this.grain = { trac: 0, brake: 0 };
    this._t = 0; this.annQ = []; this.annPlaying = null;
    addEventListener('pointerdown', () => this.ctx.resume(), { once: false });
    addEventListener('keydown', () => this.ctx.resume(), { once: false });
  }
  _ir(sec, decay) {
    const sr = this.ctx.sampleRate, n = sr * sec, b = this.ctx.createBuffer(2, n, sr);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < sr * 0.012 ? 0.2 : 1); } }
    return b;
  }
  _noise(sec = 2, color = 'pink') {
    const sr = this.ctx.sampleRate, n = sr * sec, b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18; }
    }
    return b;
  }
  async load(prog) {
    let man = {};
    try { man = await (await fetch('assets/audio/sounds.json')).json(); } catch (e) { console.warn('ses manifesti yok', e); }
    this.man = man;
    const keys = Object.keys(man.files || {});
    let k = 0;
    await Promise.all(keys.map(async key => {
      try { const ab = await (await fetch('assets/audio/' + man.files[key])).arrayBuffer(); this.buf[key] = await this.ctx.decodeAudioData(ab); } catch (e) { console.warn('ses yüklenemedi', key); }
      prog && prog('Sesler: ' + key, ++k / Math.max(1, keys.length));
    }));
    this._setupLayers();
    this.ok = true;
  }
  _loop(buf, gain = 0, rate = 1, dest = this.bus, filt) {
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain;
    let node = src;
    if (filt) { const f = this.ctx.createBiquadFilter(); Object.assign(f, { type: filt.type }); f.frequency.value = filt.f; f.Q.value = filt.q || 0.7; src.connect(f); node = f; g._f = f; }
    node.connect(g); g.connect(dest);
    src.start(this.ctx.currentTime + Math.random() * 0.1, Math.random() * buf.duration * 0.9);
    return { src, g, f: g._f };
  }
  _setupLayers() {
    const L = this.layers, b = this.buf;
    // sentetik katmanlar (her zaman var)
    const pink = this._noise(3, 'pink'), brown = this._noise(3, 'brown');
    L.roll = this._loop(brown, 0, 1, this.bus, { type: 'lowpass', f: 400, q: 0.8 });
    L.rollHi = this._loop(pink, 0, 1, this.bus, { type: 'bandpass', f: 1800, q: 0.9 });
    L.wind = this._loop(pink, 0, 0.6, this.bus, { type: 'lowpass', f: 700, q: 0.5 });
    L.flange = this._loop(pink, 0, 1, this.bus, { type: 'bandpass', f: 3200, q: 12 }); // viraj gıcırtısı (gürültü bileşeni)
    // ray pürüzlülüğü gürültüsü: alçak gümbürtü + orta bant uğultu (hızla artar)
    L.rumble = this._loop(brown, 0, 1, this.bus, { type: 'lowpass', f: 160, q: 0.9 });
    L.roar = this._loop(pink, 0, 1, this.bus, { type: 'bandpass', f: 750, q: 0.7 });
    L.grind = this._loop(pink, 0, 1, this.bus, { type: 'bandpass', f: 2400, q: 2.5 }); // virajda flanş sürtünmesi
    // tekerlek dönüş ritmi (gümbürtüye genlik modülasyonu)
    this.wheelLfo = this.ctx.createOscillator(); this.wheelLfo.frequency.value = 1; this.wheelDepth = this.ctx.createGain(); this.wheelDepth.gain.value = 0;
    this.wheelLfo.connect(this.wheelDepth); this.wheelDepth.connect(L.rumble.g.gain); this.wheelLfo.start();
    // tonal viraj gıcırtısı: 3 sinüs (kayan frekans) + titreşim
    this.sq = [];
    const sqBus = this.ctx.createGain(); sqBus.gain.value = 0; sqBus.connect(this.bus); this.sqBus = sqBus;
    for (const [f, a] of [[2870, 1], [3410, 0.55], [5740, 0.25]]) { const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = this.ctx.createGain(); g.gain.value = a * 0.5; o.connect(g); g.connect(sqBus); o.start(); this.sq.push({ o, g, f, a }); }
    // fren gıcırtısı (sentetik, kayıt yoksa)
    this.bsq = []; const bBus = this.ctx.createGain(); bBus.gain.value = 0; bBus.connect(this.bus); this.bsqBus = bBus;
    for (const [f, a] of [[4180, 1], [6230, 0.4], [2090, 0.3]]) { const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = this.ctx.createGain(); g.gain.value = a * 0.4; o.connect(g); g.connect(bBus); o.start(); this.bsq.push({ o, f }); }
    // kompresör: motor uğultusu + piston darbeleri
    { const ctx = this.ctx, g = ctx.createGain(); g.gain.value = 0; g.connect(this.bus); this.compG = g;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 98; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; o.connect(lp);
      const am = ctx.createGain(); am.gain.value = 0.6; lp.connect(am); am.connect(g);
      const pl = ctx.createOscillator(); pl.frequency.value = 12.5; const pg = ctx.createGain(); pg.gain.value = 0.4; pl.connect(pg); pg.connect(am.gain);
      const nz = this._loop(brown, 0.5, 1, g, { type: 'bandpass', f: 300, q: 1.2 });
      o.start(); pl.start(); this.compNz = nz; }
    // kumlama tıslaması
    L.sand = this._loop(pink, 0, 1, this.bus, { type: 'highpass', f: 2500, q: 0.6 });
    // gerçek kayıt döngüleri
    if (b.cruise) L.cruise = this._loop(b.cruise, 0, 1);
    if (b.idle) L.idle = this._loop(b.idle, 0, 1);
    if (b.squeal) L.squeal = this._loop(b.squeal, 0, 1);
    // granüler çekiş & fren
    this.gTrac = this.ctx.createGain(); this.gTrac.gain.value = 0; this.gTrac.connect(this.bus);
    this.gBrake = this.ctx.createGain(); this.gBrake.gain.value = 0; this.gBrake.connect(this.bus);
    this.gNext = 0;
    // sentetik VVVF (kayıt yoksa ya da kayda ek: yüksek frekanslı kademeli ıslık)
    this.vvvf = [];
    for (let i = 0; i < 3; i++) { const o = this.ctx.createOscillator(); o.type = i === 0 ? 'sawtooth' : 'triangle'; const g = this.ctx.createGain(); g.gain.value = 0; const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 4; f.frequency.value = 1000; o.connect(f); f.connect(g); g.connect(this.bus); o.start(); this.vvvf.push({ o, g, f }); }
  }
  // granüler: kayıttaki hız eşlemeli konumdan kısa parçalar
  _grains(dt, dyn, tracK, brakeK) {
    const ctx = this.ctx, now = ctx.currentTime, m = this.man.map || {};
    if (this.gNext < now) this.gNext = now;
    const v = Math.abs(dyn.v);
    while (this.gNext < now + 0.12) {
      const t0 = this.gNext;
      const len = 0.16, step = 0.055;
      const doGrain = (key, k, mapA) => {
        const buf = this.buf[key]; if (!buf || k < 0.01 || !mapA) return;
        // mapA: [başlangıç saniyesi, ivme m/s², maksimum hız m/s] – hız→kayıt zamanı
        const [ts, acc, vmax, dir] = mapA;
        let pos = dir > 0 ? ts + Math.min(v, vmax) / acc : ts - Math.min(v, vmax) / acc;
        pos += (Math.random() - 0.5) * 0.05;
        pos = Math.max(0, Math.min(buf.duration - len, pos));
        const src = ctx.createBufferSource(); src.buffer = buf;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(k, t0 + len * 0.5); g.gain.linearRampToValueAtTime(0, t0 + len);
        src.connect(g); g.connect(key === 'accel' ? this.gTrac : this.gBrake);
        src.start(t0, pos, len); src.stop(t0 + len + 0.02);
      };
      doGrain('accel', tracK, m.accel);
      doGrain('decel', brakeK, m.decel);
      this.gNext += step;
    }
  }
  update(dt, dyn, game, camMode, zone) {
    if (!this.ok) return;
    const ctx = this.ctx, now = ctx.currentTime, L = this.layers, v = Math.abs(dyn.v);
    const set = (g, val, tc = 0.08) => g && g.gain.setTargetAtTime(val, now, tc);
    // ortam: kabin içi → yüksek frekanslar biraz kesik; dış kamera → açık
    const inside = camMode === 'cab' || camMode === 'in'; this._inside = inside;
    this.lp.frequency.setTargetAtTime(inside ? 5200 : 12000, now, 0.2);
    this.verbGain.gain.setTargetAtTime(zone === 'station' ? 0.5 : zone === 'box' ? 0.35 : 0.28, now, 0.3);
    const dist = camMode === 'plat' ? 0.55 : 1;
    // çekiş ve fren yoğunluğu
    const trac = dyn.cmd > 0 && dyn.ePower ? dyn.cmd : 0;
    const eBrake = (dyn.cmd < 0 || dyn.eb) && v > 1.5 ? Math.min(1, (dyn.eb ? 1 : -dyn.cmd)) : 0;
    const tracK = trac > 0 && v < 30 ? (0.35 + 0.65 * trac) * Math.min(1, 0.3 + v / 2) : 0;
    const brakeK = eBrake * Math.min(1, v / 3) * 0.9;
    this._grains(dt, dyn, tracK * dist, brakeK * dist);
    set(this.gTrac, 1); set(this.gBrake, 1);
    // sentetik VVVF ıslığı (kayıt kalitesine katkı, düşük seviye)
    const fe = v * 4.93; // motor elektrik frekansı (Hz) ~ hız
    const modes = [[0, 4.5, 'async'], [4.5, 9, 27], [9, 14, 15], [14, 20, 9], [20, 99, 3]];
    let fc = 1650, pulses = 'async';
    for (const [a, b, p] of modes) if (v >= a && v < b) pulses = p;
    const tone = Math.max(tracK, brakeK) * (this.buf.accel ? 0.05 : 0.22);
    const fr = pulses === 'async' ? [fc, fc + 2 * fe * 6, fc - 2 * fe * 6] : [pulses * fe, (pulses + 2) * fe, (pulses - 2) * fe];
    this.vvvf.forEach((x, i) => { x.o.frequency.setTargetAtTime(Math.max(60, fr[i]), now, 0.03); x.f.frequency.setTargetAtTime(Math.max(80, fr[i]), now, 0.03); set(x.g, tone * (i === 0 ? 1 : 0.6) * (v > 25 ? 0.3 : 1), 0.05); });
    // yuvarlanma
    const rk = Math.min(1, v / 22);
    set(L.roll.g, (0.08 + 0.3 * rk) * (v > 0.2 ? rk : 0) * dist * (zone === 'station' ? 0.8 : 1));
    L.roll.f.frequency.setTargetAtTime(150 + v * 22, now, 0.2);
    set(L.rollHi.g, rk * rk * 0.06 * dist);
    L.rollHi.f.frequency.setTargetAtTime(900 + v * 60, now, 0.2);
    if (L.cruise) { set(L.cruise.g, Math.min(1, v / 12) * 0.4 * dist); L.cruise.src.playbackRate.setTargetAtTime(0.75 + 0.35 * Math.min(1, v / 22), now, 0.3); }
    if (L.idle) set(L.idle.g, (game.pantoUp && game.hscb ? 0.35 : 0.05) * (v < 6 ? 1 : 0.5) * dist);
    // ---- ray / tekerlek sesleri ----
    const R = Math.abs(game.track.radius(dyn.s)), irrW = 0.75 + 0.25 * Math.sin(dyn.s * 0.37) * Math.sin(dyn.s * 0.11 + 1);
    const tun = zone === 'tunnel' ? 1.25 : zone === 'box' ? 1.1 : 0.85;
    const vk = Math.min(1.2, v / 22);
    set(L.rumble.g, (v > 0.3 ? 0.08 + 0.55 * Math.pow(vk, 1.3) : 0) * irrW * dist * tun, 0.15);
    L.rumble.f.frequency.setTargetAtTime(90 + v * 6, now, 0.3);
    set(L.roar.g, (v > 0.5 ? Math.pow(vk, 1.6) * 0.32 : 0) * dist * tun * (inside ? 0.8 : 1), 0.2);
    L.roar.f.frequency.setTargetAtTime(420 + v * 26, now, 0.3);
    this.wheelLfo.frequency.setTargetAtTime(Math.max(0.2, v / (2 * Math.PI * 0.42)), now, 0.1);
    this.wheelDepth.gain.setTargetAtTime(v > 0.5 && v < 15 ? 0.1 * Math.min(1, v / 4) : v > 0.3 ? 0.03 : 0, now, 0.2);
    // viraj: tonal gıcırtı (R<520, 3–22 m/s), flanş sürtünmesi (R<900)
    const cK = Math.max(0, Math.min(1, (520 - R) / 280)) * Math.min(1, Math.max(0, (v - 2.5) / 4)) * Math.max(0, 1 - Math.max(0, v - 18) / 8);
    this._sqPh = (this._sqPh || 0) + dt;
    const flutter = 0.55 + 0.45 * Math.sin(this._sqPh * 2.3) * Math.sin(this._sqPh * 0.71 + 2) + (Math.random() - 0.5) * 0.25;
    this.sqBus.gain.setTargetAtTime(cK * 0.16 * Math.max(0, flutter) * dist, now, 0.05);
    this.sq.forEach((x, i) => x.o.frequency.setTargetAtTime(x.f * (1 + 0.012 * Math.sin(this._sqPh * (1.3 + i) + i)), now, 0.08));
    const gK = Math.max(0, Math.min(1, (900 - R) / 500)) * Math.min(1, v / 8);
    set(L.grind.g, gK * 0.09 * dist, 0.25);
    set(L.flange.g, cK * 0.05 * dist, 0.2);
    // tünel hava akımı + portal geçiş vuuşu
    set(L.wind.g, (v / 22) ** 2 * (zone === 'tunnel' ? 0.55 : zone === 'box' ? 0.4 : 0.18) * dist, 0.4);
    L.wind.f.frequency.setTargetAtTime(500 + v * 25, now, 0.4);
    if (this._zone && zone !== this._zone && v > 6) this._whoosh(Math.min(1, v / 20) * (inside ? 0.5 : 0.9));
    this._zone = zone;
    // sürtünme freni gıcırtısı (son metreler)
    const fric = (dyn.cmd < 0 || dyn.eb) && v > 0.05 && v < 3.2;
    if (L.squeal) set(L.squeal.g, fric ? 0.45 * dist : 0, 0.05);
    else { this.bsqBus.gain.setTargetAtTime(fric ? 0.05 * Math.min(1, (3.2 - v) / 1.2) * Math.min(1, v * 3) * dist : 0, now, 0.06); this.bsq.forEach((x, i) => x.o.frequency.setTargetAtTime(x.f * (1 - 0.04 * (3.2 - v) / 3.2) * (1 + 0.004 * Math.sin(now * 9 + i)), now, 0.05)); }
    // kum
    set(L.sand.g, dyn.sanding && v > 0.2 ? 0.05 + Math.min(0.08, v / 200) : dyn.sanding ? 0.03 : 0, 0.1);
    // durunca hava tahliyesi
    if (this._lastV > 0.15 && v <= 0.02) this.air(0.5);
    this._lastV = v;
    // makas tıkırtısı
    const sw = game.track.switchAt(dyn.s);
    if (sw && v > 1 && sw !== this._lastSw) { this._lastSw = sw; this._clack(v, game.dyn.length); }
    if (!sw) this._lastSw = null;
    // patinaj sesi
    if (dyn.slip > 0.3 && v > 0.5) { if (!this._slipT || now - this._slipT > 0.3) { this._slipT = now; this.play('squeal_s', 0.25 * dyn.slip); } }
    // anons kuyruğu
    if (!this.annPlaying && this.annQ.length) { const [key, vol] = this.annQ.shift(); this.annPlaying = this.play(key, vol, this.ui); if (this.annPlaying) this.annPlaying.onended = () => this.annPlaying = null; else this.annPlaying = null; }
  }
  // ray eki: boji geçişi başına "ta-tak" (iki aks, 2.5 m aks aralığı)
  joint(carIdx, bogie, v) {
    if (!this.ok) return;
    const ctx = this.ctx, t0 = ctx.currentTime, k = Math.min(1, v / 18), att = 1 / (1 + carIdx * 0.9 + (bogie ? 0.5 : 0));
    const vol = (0.18 + 0.32 * k) * att * (this._inside ? 0.9 : 1.1);
    const gap = 2.5 / Math.max(1, v);
    for (const dt of [0, gap]) this._thump(t0 + dt, vol * (dt ? 0.85 : 1), v);
  }
  _thump(t, vol, v) {
    const ctx = this.ctx;
    // gövde: düşük frekans darbe
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95 + v * 1.5, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 1.2, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.14);
    // metal tık
    const src = ctx.createBufferSource(); src.buffer = this._clk || (this._clk = this._noise(0.08, 'pink'));
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300 + Math.random() * 500; f.Q.value = 1.6;
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(vol * 1.6, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f); f.connect(g2); g2.connect(this.bus); src.start(t, Math.random() * 0.02); src.stop(t + 0.06);
  }
  _whoosh(vol) {
    const ctx = this.ctx, t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = this._wh || (this._wh = this._noise(2.2, 'pink'));
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1400, t + 0.5); f.frequency.exponentialRampToValueAtTime(400, t + 1.8);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * 0.5, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 2);
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(t); src.stop(t + 2.1);
  }
  setCompressor(on, mode) { if (!this.ok) return; const v = on ? (mode === 'cab' ? 0.05 : 0.12) : 0; this.compG.gain.setTargetAtTime(v, this.ctx.currentTime, on ? 0.6 : 0.3); }
  beep(n = 1) {
    if (!this.ok) return; const ctx = this.ctx;
    for (let i = 0; i < n; i++) { const t = ctx.currentTime + i * 0.28, o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 2350; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.01); g.gain.setValueAtTime(0.07, t + 0.16); g.gain.linearRampToValueAtTime(0, t + 0.18); o.connect(g); g.connect(this.ui); o.start(t); o.stop(t + 0.2); }
  }
  air(vol = 0.4) {
    if (this.play('air', vol)) return; const ctx = this.ctx, t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = this._wh || (this._wh = this._noise(2.2, 'pink'));
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; const g = ctx.createGain(); g.gain.setValueAtTime(vol * 0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(t); src.stop(t + 1);
  }
  sand() { }
  washer() { const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 180; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 1.2); const lp = ctx.createBiquadFilter(); lp.frequency.value = 600; o.connect(lp); lp.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 1.3); }
  setMaster(v) { this.master.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.05); }
  _clack(v, trainLen) {
    // her boji geçişi için çift tık (4 vagon → 8 boji)
    const n = Math.round(trainLen / 22.6) * 2;
    const sp = Math.max(1, v);
    for (let i = 0; i < n; i++) {
      const t = (i * 11.3 + (i % 2) * 2.2) / sp;
      setTimeout(() => this._tick(0.35 + Math.random() * 0.2), t * 1000);
    }
  }
  _tick(vol) {
    const ctx = this.ctx, b = this.buf.clack;
    if (b) { this.play('clack', vol); return; }
    const src = ctx.createBufferSource(); src.buffer = this._clk || (this._clk = this._noise(0.08, 'pink'));
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.2;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    src.connect(f); f.connect(g); g.connect(this.bus); src.start();
  }
  play(key, vol = 1, dest = this.bus, rate = 1) {
    const b = this.buf[key]; if (!b) return null;
    const src = this.ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = vol; src.connect(g); g.connect(dest); src.start();
    return src;
  }
  click() { this.play('click', 0.5, this.ui) || this._tick(0.15); }
  breaker(on) { this.play(on ? 'breaker_on' : 'breaker_off', 0.6) || this._tick(0.6); }
  // H = istasyona giriş ıslığı, J = korna. Hangi kaydın kullanılacağı canlı ekrandan seçilebilir (localStorage).
  hornChoice(kind) {
    try { return localStorage.getItem(kind === 'whistle' ? 'm4whistle' : 'm4horn') || (kind === 'whistle' ? 'whistle_b' : 'synth'); } catch (e) { return kind === 'whistle' ? 'whistle_b' : 'synth'; }
  }
  horn(kind) {
    this.hornStop(true);
    const key = this.hornChoice(kind);
    if (key !== 'synth' && this.buf[key]) { this._hornSrc = this.play(key, 0.95); return; }
    this._synthHorn(kind);
  }
  hornStop(now) {
    const h = this._hornSyn; if (!h) return; this._hornSyn = null;
    const t = this.ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(h.g.gain.value, t); h.g.gain.linearRampToValueAtTime(0, t + (now ? 0.03 : 0.14));
    for (const o of h.osc) o.stop(t + 0.2);
  }
  _synthHorn(kind) {
    // basınçlı hava kornası: iki ton, testere dişi + biçimlendirici bant geçiren, hafif titreşim; tuş bırakılana kadar çalar (en çok 4 s)
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), bp = ctx.createBiquadFilter(), sh = ctx.createBiquadFilter();
    const whistle = kind === 'whistle';
    bp.type = 'bandpass'; bp.frequency.value = whistle ? 2200 : 950; bp.Q.value = whistle ? 1.4 : 0.9;
    sh.type = 'highshelf'; sh.frequency.value = 2500; sh.gain.value = whistle ? 3 : -6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32, t + 0.06); g.gain.setValueAtTime(0.32, t + 3.8); g.gain.linearRampToValueAtTime(0, t + 4);
    g.connect(bp); bp.connect(sh); sh.connect(this.bus);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.5; lg.gain.value = whistle ? 6 : 2.5; lfo.connect(lg);
    const osc = [lfo];
    for (const f of whistle ? [1480, 1865] : [311, 370]) {
      const o = ctx.createOscillator(); o.type = whistle ? 'triangle' : 'sawtooth'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.08);
      lg.connect(o.frequency); const og = ctx.createGain(); og.gain.value = 0.5; o.connect(og); og.connect(g); osc.push(o);
    }
    for (const o of osc) { o.start(t); o.stop(t + 4.1); }
    this._hornSyn = { g, osc };
  }
  doorOpen() { this.play('door_open', 0.7) || this._tick(0.4); }
  doorClose() { this.play('door_chime', 0.8, this.ui); setTimeout(() => this.play('door_close', 0.7), 2400); }
  crash() { this.play('crash', 1) || (() => { const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this._noise(2.5, 'brown'); const g = ctx.createGain(); g.gain.setValueAtTime(1.2, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 2.4); s.connect(g); g.connect(this.bus); s.start(); })(); }
  announce(station, kind) {
    const slug = slugify(station);
    const key = kind === 'last' ? 'ann_last_' + slug : 'ann_next_' + slug;
    if (this.buf[key]) this.annQ.push([key, 1]);
    else if (this.buf['ann_next_' + slug]) this.annQ.push(['ann_next_' + slug, 1]);
    else this._tts(`Gelecek istasyon ${station}. Next station ${station}.`);
  }
  arrivalAnn(station) { const k = 'ann_arr_' + slugify(station); if (this.buf[k]) this.annQ.push([k, 1]); }
  _tts(text) { try { const u = new SpeechSynthesisUtterance(text); u.lang = 'tr-TR'; u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { } }
}
export function slugify(s) {
  return s.toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
