// T1 oyun mantığı (Game'den türetilir): ada/yan peron kapı tarafı, zil (gong), elektronik korna, manyetik ray freni,
// havaya göre ray yapışması, hız levhası denetimi, tramvay sinyalleri (kırmızı geçiş cezası), çarpışmalar, T1 anonsları.
import { Game } from '../game.js';
import { slugify } from '../audio.js';

const N0 = 8;
export const ADHESION = { clear: 0.30, cloudy: 0.27, rain: 0.13, snow: 0.075 };

export class GameT1 extends Game {
  constructor(o) {
    super(o);
    this.bellOn = false; this.hazard = false; this.ind = 0; this.tbOn = false; this.tbHeld = false; this.mheat = false; this.blind = 0;
    this.mr = 9.4; this.overT = 0; this.redRuns = 0; this.collisions = 0;
    this.weather = o.weather || 'clear';
    this.hornHint = {}; for (const st of this.track.stations) this.hornHint[st.name] = true; // M4 ıslık ipucunu kapat
    this.destIdx = 0;
  }
  get destList() { return ['Bağcılar', 'Sirkeci', 'Kabataş', 'Eminönü', 'Servis Dışı', 'Depo / Garaj']; }
  platSide(st) { return st.type === 'island' ? 'L' : 'R'; }
  _terminus() { const s = this.track.stations; return s[s.length - 1]; }
  helpHtml() {
    return `<div class="card"><h2>T1 Kabataş – Sirkeci · Duraklatıldı</h2>
      <div class="keys">
      <b>Sürüş (joystick)</b><br>W / ↑ : ileri (çekiş)<br>S / ↓ : geri (fren) · tam geri = ACİL + ray freni<br>N : nötr · Boşluk : acil fren · Backspace : acil mantar<br>U (basılı) : manyetik ray freni · Z (basılı) : kum · R : yön · F : park freni<br>
      <b>Kapılar</b><br>A : SOL kapılar (ada peron: Kabataş, Fındıklı, Tophane, Sirkeci)<br>D : SAĞ kapılar (yan peron: Karaköy, Eminönü)<br>C : kapat (ikazlı)<br>
      <b>Uyarı</b><br>H (basılı) : zil / gong · J (basılı) : korna<br>, / . : sol / sağ sinyal · Y : dörtlü<br>L : far · K : kabin lambası · I : silecek · M : anons<br>
      <b>Kurallar</b><br>Sinyalde yatay beyaz çizgi = DUR, dikey çizgi = GEÇ.<br>Hız levhalarına uy (viraj, makas, durak). Islak/karlı rayda fren mesafesi uzar – kum ve ray freni kullan.<br>Yayalara ve araçlara zil çal; çarpışma büyük ceza.<br>
      <b>Kamera</b><br>1 kabin · 2 salon (Q/E yürü) · 3 dış · 4 durak · Fare: bakış · Tekerlek: yakınlaştır · <b>Sağ tık basılı</b>: göstergeye yaklaş<br>Kabindeki tüm düğmeler tıklanabilir.
      </div><p><button class="go" id="mClose">Devam</button> <button class="go" id="mMenu" style="background:#555">Ana menü</button></p></div>`;
  }
  start() {
    const st = this.track.stationAt(this.dyn.s, 10) || this.track.stations[0];
    this.currentSt = st; this.nextSt = this._next(); this.stopScored = true; // başlangıç durağı puanlanmaz
    this.train.setDest(this.destList[this.destIdx], st.name);
    this.msg(`${st.full || st.name} · T1 Bağcılar yönü. Kapılar kapalı, joystick B7'de. W ileri – S fren – H zil. Peron ${this.platSide(st) === 'L' ? 'SOLDA (A)' : 'SAĞDA (D)'}.`, 7);
    this.applyNotch();
  }
  act(id, down = true) {
    const snd = this.sound;
    switch (id) {
      case 'bell': this.bellOn = down; if (down) snd.bell?.(true); else snd.bell?.(false); return;
      case 'horn': if (down) { this.horn = 'horn'; snd.horn('horn'); } else { this.horn = false; snd.hornStop(); } return;
      case 'tb': this.tbHeld = down; snd.click(); this.applyNotch(); return;
      case 'hazard': this.hazard = !this.hazard; snd.click(); this.msg(this.hazard ? 'Dörtlü flaşör AÇIK' : 'Dörtlü kapalı', 1.5); return;
      case 'indL': this.ind = this.ind === -1 ? 0 : -1; snd.click(); return;
      case 'indR': this.ind = this.ind === 1 ? 0 : 1; snd.click(); return;
      case 'mheat': this.mheat = !this.mheat; snd.click(); this.msg(this.mheat ? 'Ayna-kamera ısıtma açık' : 'Ayna ısıtma kapalı', 1.5); return;
      case 'blind': this.blind = this.blind ? 0 : 1; snd.click(); return;
      case 'camSel': if (this.cab) { this.cab.camAuto = false; this.cab.camIdx = (this.cab.camIdx + 1) % 4; } snd.click(); return;
      case 'camAuto': if (this.cab) this.cab.camAuto = !this.cab.camAuto; snd.click(); return;
      case 'ato': this.msg('T1 görüş esaslı sürülür – ATO yok', 2, 'warn'); return;
      case 'atp': return;
      case 'comp': return;
    }
    super.act(id, down);
  }
  key(code, down, e) {
    if (code === 'KeyH') { this.act('bell', down); return; }
    if (code === 'KeyJ') { this.act('horn', down); return; }
    if (code === 'KeyU') { this.act('tb', down); return; }
    if (!down) { if (code === 'KeyZ') this.act('sand', false); return; }
    switch (code) {
      case 'KeyY': this.act('hazard'); return;
      case 'Comma': this.act('indL'); return;
      case 'Period': this.act('indR'); return;
      case 'KeyO': this.act('ato'); return;
    }
    super.key(code, down, e);
  }
  applyNotch() {
    super.applyNotch();
    const d = this.dyn;
    // acil (EB kademesi, mantar) → manyetik ray freni otomatik iner
    this.tbOn = !!(this.tbHeld || d.eb) && this.battery !== false;
    this.train.setTrackBrake?.(this.tbOn);
  }
  walk(dir) {
    const c = this.cam, cars = this.train.cars; c.inZ += dir * 0.6;
    const lim = cars[c.inCar].L / 2 - 0.3;
    if (c.inZ > lim) { if (c.inCar > 0) { c.inCar--; c.inZ = -cars[c.inCar].L / 2 + 0.4; } else c.inZ = lim; }
    if (c.inZ < -lim) { if (c.inCar < cars.length - 1) { c.inCar++; c.inZ = cars[c.inCar].L / 2 - 0.4; } else c.inZ = -lim; }
  }
  step(dt) {
    super.step(dt);
    const d = this.dyn, v = Math.abs(d.v);
    // ray yapışması: hava + kirli oluklu ray (Eminönü-Sirkeci yokuşu) + ayna-kamera ısıtma etkisi yok
    let mu = ADHESION[this.weather] ?? 0.3;
    if (this.weather === 'rain' && this._rainT < 120) mu *= 0.85; // yağmurun ilk dakikaları: en kaygan (pas + yağ filmi)
    d.adhesion = mu;
    // manyetik ray freni: yapışmadan bağımsız ek yavaşlama (~1.3 m/s², ıslakta biraz düşer)
    if (this.tbOn && v > 0.3 && !d.derailed) { const a = (this.weather === 'rain' ? 1.15 : this.weather === 'snow' ? 1.0 : 1.3) * dt; d.v = v <= a ? 0 : d.v - Math.sign(d.v) * a; }
  }
  nextSignal() { const s = this.dyn.s; let best = null; for (const sg of this.world.signals) { const dd = sg.at - s; if (dd > -2 && dd < 260 && (!best || sg.at < best.at)) best = sg; } return best; }
  update(dt) {
    this._rainT = (this._rainT || 0) + dt;
    super.update(dt);
    const d = this.dyn, kmh = Math.abs(d.v) * 3.6, w = this.world;
    // 750 V DC katener (fizik 1500 V varsayar → ölçekle)
    if (d.ePower) { d.lineV = 750 + (d.lineV - 1500) * 0.5; d.current = d.power / Math.max(1, d.lineV) / 0.92; }
    // hız sınırı
    const lim = w.limitAt(d.s);
    if (kmh > lim + 3 && !d.derailed) {
      this.overT += dt;
      if (!this._ovB || performance.now() - this._ovB > 900) { this._ovB = performance.now(); this.sound.beep?.(1); }
      if (!this._ovM || performance.now() - this._ovM > 5000) { this._ovM = performance.now(); this.msg(`HIZ SINIRI ${lim} km/h – yavaşla!`, 2, 'warn'); }
      if (kmh > lim + 12) { this._ovP = (this._ovP || 0) + dt; if (this._ovP > 1) { this._ovP = 0; this.score.total -= 5; } }
    }
    // tramvay sinyali: DUR'da geçiş
    for (const sg of w.signals) {
      const prev = this._sPrev ?? d.s;
      if (prev < sg.at && d.s >= sg.at && d.v > 0.3) {
        if (sg.state === 'stop') { this.redRuns++; this.score.total -= 150; this.log.push('Kırmızı geçiş'); this.msg('⚠ DUR sinyalinde geçildi! (−150)', 3.5, 'bad'); this.sound.beep?.(3); }
      }
    }
    this._sPrev = d.s;
    // Sirkeci sonu tamponu
    const endS = this.track.len - 4.6;
    if (d.s > endS && d.v > 0) { const sp = d.v * 3.6; if (sp > 12) d.derail('tampon', { speed: sp }); else { d.v = 0; d.s = endS; if (sp > 3) this.msg('Hat sonu tamponuna çarpıldı!', 2, 'bad'); } }
    // hedef tabelası: dış hedef + iç "sonraki durak"
    const ns = this.nextSt;
    this.train.setDest(this.battery ? this.destList[this.destIdx] : ' ', this.battery ? (ns ? (this.currentSt === ns && Math.abs(d.v) < 0.5 ? ns.name : '> ' + ns.name) : this.destList[this.destIdx]) : ' ');
    // zil ipucu: yaya geçidine yaklaşırken
    const tf = this.traffic; if (tf && d.v > 3) { const ped = tf.pedAhead?.(d.s, 45); if (ped && !this.bellOn && (!this._pedH || performance.now() - this._pedH > 9000)) { this._pedH = performance.now(); this.msg('Önde yaya – H ile zil çal', 2); } }
  }
  _systems(dt) {
    const d = this.dyn;
    // hidrolik fren (Citadis): basınçlı hava yok → ana hava sabit
    this.mr = 9.4; this.comp = false; this.sound.setCompressor?.(false, this.cam?.mode);
    const H = this.hvac, outT = (this.weather === 'snow' ? 2 : this.weather === 'rain' ? 12 : 24) + 4 * d.loadRatio;
    H.temp += ((H.on ? H.set : outT) - H.temp) * dt * (H.on ? 0.01 : 0.004);
    if (this.settings.faults !== false && Math.abs(d.v) > 3 && !d.derailed) {
      this.faultT -= dt;
      if (this.faultT < 0) { this.faultT = 360 + Math.random() * 480; const c = ['TRAC', 'HVAC', 'DOOR', 'PWR'][Math.random() * 4 | 0]; if (c === 'DOOR') this._doorTries = 0; this.addFault(c); }
    }
    if (this.washer) this.wiper = Math.max(1, this.wiper);
  }
  collide(what, kmh) {
    if (this._colT && performance.now() - this._colT < 2500) return;
    this._colT = performance.now(); this.collisions++;
    const pen = Math.round(80 + kmh * 12);
    this.score.total -= pen; this.log.push('Çarpışma: ' + what);
    this.shake = Math.min(0.08, 0.01 + kmh * 0.003);
    this.sound.crash?.(Math.min(1, 0.3 + kmh / 30));
    this.msg(`⚠ ÇARPIŞMA – ${what} (${kmh.toFixed(0)} km/h) −${pen}`, 4, 'bad');
  }
  announceNext() {
    const ns = this.nextSt; if (!ns) return;
    const sl = slugify(ns.full === 'Fındıklı - MSÜ' ? 'Fındıklı Mimar Sinan Üniversitesi' : ns.name), snd = this.sound;
    const k = 't1_next_' + sl;
    if (snd.buf[k]) { snd.annQ.push([k, 1]); if (ns.name === 'Sirkeci' && snd.buf.t1_sirkeci_marmaray) snd.annQ.push(['t1_sirkeci_marmaray', 1]); }
    else snd._tts(`Gelecek durak ${ns.name}. Next stop ${ns.name}.`);
    const tx = { 'Kabataş': 'F1 Taksim füniküleri · vapur', 'Karaköy': 'F2 Tünel · vapur', 'Eminönü': 'vapur iskeleleri', 'Sirkeci': 'Marmaray aktarması' }[ns.name];
    this.hud.ticker(`Gelecek durak: ${ns.full || ns.name}` + (tx ? ' · ' + tx : ''));
  }
  arrived(st) {
    this.dwellT = 0;
    const sl = slugify(st.full === 'Fındıklı - MSÜ' ? 'Fındıklı Mimar Sinan Üniversitesi' : st.name), k = 't1_arr_' + sl;
    if (this.sound.buf[k]) this.sound.annQ.push([k, 1]);
    if (st === this._terminus()) this.msg(`${st.name} – bu sürümde hattın son durağı (devamı Bağcılar yönü)`, 4);
    else this.msg(`${st.full || st.name} · kapılar ${this.platSide(st) === 'L' ? 'SOL (A)' : 'SAĞ (D)'}`, 2.5);
  }
}
