// T1 ses motoru: Sound'dan türetilir. CAF M4 kayıtları yerine Citadis'e uygun sentez:
//  IGBT evirici (asenkron taşıyıcı → senkron kipler), dişli uğultusu, oluklu rayda yuvarlanma + viraj gıcırtısı (Sound),
//  zil/gong (çan kipleri), elektronik korna, kapı ikaz bipleri, sinyal rölesi tıkırtısı, şehir uğultusu, martılar, vapur düdüğü, yağmur.
import { Sound } from '../audio.js';

export class TramSound extends Sound {
  constructor() {
    super();
    // açık hava: tünel yankısını kıs
    this.verbAtt = this.ctx.createGain(); this.verbAtt.gain.value = 0.18;
    this.verbGain.disconnect(); this.verbGain.connect(this.verbAtt); this.verbAtt.connect(this.lp);
    this.amb = this.ctx.createGain(); this.amb.gain.value = 1; this.amb.connect(this.master); // ortam (filtresiz, kabinde kısık)
  }
  _setupLayers() {
    super._setupLayers();
    const ctx = this.ctx, L = this.layers;
    // M4 kayıt katmanlarını devre dışı bırak (tramvayda sentez)
    this.man = Object.assign({}, this.man, { map: {} }); delete L.cruise; delete L.idle; this.vvvf = [];
    // IGBT evirici: 3 ton + dişli
    this.igbt = [];
    for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(); o.type = i === 0 ? 'square' : 'triangle'; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6; const g = ctx.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.bus); o.start(); this.igbt.push({ o, f, g }); }
    { const o = ctx.createOscillator(); o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; const g = ctx.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.bus); o.start(); this.gear = { o, f, g }; }
    { const o = ctx.createOscillator(); o.type = 'sine'; const g = ctx.createGain(); g.gain.value = 0; o.connect(g); g.connect(this.bus); o.start(); this.mot = { o, g }; }
    // yardımcı konvertör / klima uğultusu (duruşta duyulur)
    { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = ctx.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(this.bus); o.start(); this.aux = { g };
      const fan = this._loop(this._noise(3, 'pink'), 0, 1, this.bus, { type: 'bandpass', f: 520, q: 0.6 }); this.fan = fan; }
    // ortam: şehir trafiği uğultusu, rüzgâr, yağmur
    const pink = this._noise(4, 'pink'), brown = this._noise(4, 'brown');
    this.city = this._loop(brown, 0, 1, this.amb, { type: 'lowpass', f: 420, q: 0.5 });
    this.cityHi = this._loop(pink, 0, 0.8, this.amb, { type: 'bandpass', f: 1400, q: 0.4 });
    this.rain = this._loop(pink, 0, 1, this.amb, { type: 'highpass', f: 1800, q: 0.4 });
    this.rainRoof = this._loop(pink, 0, 0.7, this.bus, { type: 'bandpass', f: 4200, q: 0.7 });
    this.sea = this._loop(brown, 0, 0.5, this.amb, { type: 'lowpass', f: 260, q: 0.6 });
    this._gullT = 4 + Math.random() * 8; this._shipT = 40 + Math.random() * 60; this._tickT = 0; this._bellT = 0;
  }
  // ---- zil (gong): çan kipleri, basılı tutulunca tekrar ----
  bell(on) { this._bellOn = on; if (on && this.ok) { this._strike(1); this._bellT = 0.34; } }
  _strike(vol = 1) {
    const ctx = this.ctx, t = ctx.currentTime, f0 = 742, out = ctx.createGain(); out.gain.value = 0.5 * vol; out.connect(this.ui);
    for (const [r, a, dec] of [[1, 1, 1.4], [2.0, 0.42, 0.9], [2.76, 0.5, 0.7], [4.07, 0.22, 0.45], [5.4, 0.14, 0.3], [6.9, 0.08, 0.2]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r * (1 + (Math.random() - 0.5) * 0.003);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dec + 0.05);
    }
    const s = ctx.createBufferSource(); s.buffer = this._clk || (this._clk = this._noise(0.08, 'pink')); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000; const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.5 * vol, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.03); s.connect(f); f.connect(g2); g2.connect(out); s.start(t); s.stop(t + 0.05);
  }
  // ---- elektronik korna (iki tonlu) ----
  horn() {
    this.hornStop(true); if (!this.ok) return;
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.setValueAtTime(0.22, t + 3.9); g.gain.linearRampToValueAtTime(0, t + 4);
    g.connect(bp); bp.connect(this.bus); const osc = [];
    for (const f of [554, 698]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = 0.35; o.connect(og); og.connect(g); o.start(t); o.stop(t + 4.1); osc.push(o); }
    this._hornSyn = { g, osc };
  }
  // ---- kapılar: elektrikli sürgülü-kayar kapı motoru + kilit ----
  doorOpen() { this._doorMotor(1.6); }
  doorClose() {
    const ctx = this.ctx, t0 = ctx.currentTime;
    for (let i = 0; i < 9; i++) { const t = t0 + i * 0.28, o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 2150; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.01); g.gain.setValueAtTime(0.05, t + 0.13); g.gain.linearRampToValueAtTime(0, t + 0.15); o.connect(g); g.connect(this.ui); o.start(t); o.stop(t + 0.17); }
    setTimeout(() => this._doorMotor(1.9, true), 2500);
  }
  _doorMotor(dur, lock) {
    if (!this.ok) return; const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140, t); o.frequency.linearRampToValueAtTime(190, t + dur * 0.5); o.frequency.linearRampToValueAtTime(120, t + dur);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.1); g.gain.setValueAtTime(0.05, t + dur - 0.15); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(f); f.connect(g); g.connect(this.bus); o.start(t); o.stop(t + dur + 0.05);
    this.air(0.25);
    setTimeout(() => this._thump(this.ctx.currentTime, lock ? 0.35 : 0.2, 2), dur * 1000);
  }
  _gull() {
    const ctx = this.ctx, t = ctx.currentTime, n = 2 + (Math.random() * 4 | 0), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null, out = ctx.createGain(); out.gain.value = 0.05 + Math.random() * 0.06;
    if (pan) { pan.pan.value = Math.random() * 2 - 1; out.connect(pan); pan.connect(this.amb); } else out.connect(this.amb);
    for (let i = 0; i < n; i++) { const t0 = t + i * (0.28 + Math.random() * 0.15), o = ctx.createOscillator(); o.type = 'sawtooth'; const base = 1500 + Math.random() * 500;
      o.frequency.setValueAtTime(base * 0.75, t0); o.frequency.linearRampToValueAtTime(base * 1.25, t0 + 0.06); o.frequency.exponentialRampToValueAtTime(base * 0.6, t0 + 0.24);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = base; f.Q.value = 2.5; const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
      o.connect(f); f.connect(g); g.connect(out); o.start(t0); o.stop(t0 + 0.3); }
  }
  _ship() {
    const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.4); g.gain.setValueAtTime(0.07, t + 2.4); g.gain.linearRampToValueAtTime(0, t + 3.2); g.connect(lp); lp.connect(this.amb);
    for (const f of [112, 141, 168]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + 3.3); }
  }
  _relay(hi) { const ctx = this.ctx, t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = this._clk || (this._clk = this._noise(0.08, 'pink')); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hi ? 3200 : 2100; f.Q.value = 3; const g = ctx.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03); s.connect(f); f.connect(g); g.connect(this.ui); s.start(t); s.stop(t + 0.05); }
  carHorn(vol = 0.5) { if (!this.ok) return; const ctx = this.ctx, t = ctx.currentTime, g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 520; lp.Q.value = 0.9; const d = 0.25 + Math.random() * 0.5;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06 * vol, t + 0.02); g.gain.setValueAtTime(0.06 * vol, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.05); g.connect(lp); lp.connect(this.amb);
    const f0 = 380 + Math.random() * 120; for (const f of [f0, f0 * 1.26]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + d + 0.1); } }
  joint() { } // kaynaklı oluklu ray: ek darbesi yok
  update(dt, dyn, game, camMode, zone) {
    if (!this.ok) return;
    super.update(dt, dyn, game, camMode, 'street');
    const ctx = this.ctx, now = ctx.currentTime, v = Math.abs(dyn.v), inside = camMode === 'cab' || camMode === 'in';
    const set = (g, val, tc = 0.08) => g && g.gain.setTargetAtTime(val, now, tc);
    // ---- IGBT evirici + dişli + motor ----
    const trac = dyn.cmd > 0 && dyn.ePower ? dyn.cmd : 0;
    const brk = (dyn.cmd < 0 || dyn.eb) && v > 1.8 ? Math.min(1, dyn.eb ? 1 : -dyn.cmd) : 0;
    const k = Math.max(trac * (0.45 + 0.55 * Math.min(1, v / 3 + 0.3)), brk * 0.75 * Math.min(1, v / 4));
    const fe = v * 7.1; // motor elektrik frekansı (Hz)
    let fr;
    if (v < 5.5) { const fc = 1180; fr = [fc, fc + 2 * fe * 3, Math.max(200, fc - 2 * fe * 3)]; } // asenkron taşıyıcı + yan bantlar
    else if (v < 9) fr = [21 * fe, 19 * fe, 23 * fe];
    else if (v < 13) fr = [11 * fe, 9 * fe, 13 * fe];
    else fr = [5 * fe, 3 * fe, 7 * fe];
    const amp = k * (inside ? 0.065 : 0.1);
    this.igbt.forEach((x, i) => { x.o.frequency.setTargetAtTime(Math.max(60, fr[i]), now, 0.04); x.f.frequency.setTargetAtTime(Math.max(80, fr[i]), now, 0.04); set(x.g, amp * (i ? 0.45 : 1) * (v > 16 ? 0.6 : 1), 0.06); });
    const gm = v * 80; this.gear.o.frequency.setTargetAtTime(Math.max(30, gm), now, 0.05); this.gear.f.frequency.setTargetAtTime(Math.max(40, gm), now, 0.05);
    set(this.gear.g, v > 0.5 ? (0.012 + 0.03 * k) * Math.min(1, v / 8) : 0, 0.1);
    this.mot.o.frequency.setTargetAtTime(Math.max(20, 2 * fe), now, 0.05); set(this.mot.g, k * 0.05 * Math.min(1, v / 2 + 0.2), 0.08);
    const pw = game.pantoUp && game.hscb && game.battery !== false;
    set(this.aux.g, pw ? 0.018 : 0, 0.4); set(this.fan.g, pw && game.hvac?.on ? (inside ? 0.035 : 0.015) : 0, 0.5);
    // ---- zil tekrarı ----
    if (this._bellOn) { this._bellT -= dt; if (this._bellT <= 0) { this._strike(0.9); this._bellT = 0.34; } }
    // ---- sinyal rölesi ----
    if (game.hazard || game.ind) { this._tickT -= dt; if (this._tickT <= 0) { this._tickT = 0.36; this._tk = !this._tk; this._relay(this._tk); } }
    // ---- ortam ----
    const wx = game.weather || 'clear', night = game.sky ? game.sky.nightK : 0;
    const cityL = (0.06 + 0.05 * (1 - night)) * (inside ? 0.35 : 1);
    set(this.city.g, cityL, 0.6); set(this.cityHi.g, cityL * 0.25, 0.6);
    set(this.sea.g, (zone === 'bridge' ? 0.08 : 0.03) * (inside ? 0.4 : 1), 1);
    const rain = wx === 'rain' ? 1 : 0;
    set(this.rain.g, rain * (inside ? 0.025 : 0.09), 1); set(this.rainRoof.g, rain * (inside ? 0.05 : 0.015), 1);
    this.amb.gain.setTargetAtTime(inside ? 0.7 : 1, now, 0.3);
    this._gullT -= dt; if (this._gullT <= 0) { this._gullT = (wx === 'rain' ? 25 : 6) + Math.random() * 16; if (night < 0.7) this._gull(); }
    this._shipT -= dt; if (this._shipT <= 0) { this._shipT = 70 + Math.random() * 110; this._ship(); }
  }
}
