// Oyun mantığı: kumanda kademeleri, kapılar, istasyon durma puanı, anonslar, olaylar, raydan çıkma.
import * as THREE from 'three';
import { M4_CONST } from './world_m4.js';
import { TRANSFER_TEXT } from './stations_m4.js';

export const NOTCHES = ['EB', 'B7', 'B6', 'B5', 'B4', 'B3', 'B2', 'B1', 'N', 'P1', 'P2', 'P3', 'P4'];
const N0 = 8; // 'N' indeksi

export class Game {
  constructor(o) {
    Object.assign(this, o);
    this.notch = 1;              // B7 ile başla (tren duruyor)
    this.dirSel = 1;             // yön: 1 ileri, 0 nötr, -1 geri
    this.doorsReleased = { L: false, R: false };
    this.clock = (o.settings.hour || 8.5) * 3600; // saniye (gün içi)
    this.timeScale = 1;
    this.msgT = 0; this.events = []; this.log = [];
    this.score = { stops: 0, total: 0, last: null, comfort: 100, late: 0 };
    this.state = 'dwell';        // dwell | run | approach
    this.currentSt = null; this.nextSt = null;
    this.announced = {};
    this.shake = 0; this.powerCut = false;
    this.horn = false; this.wiper = 0; this.headMode = 1; this.cabLightOn = false;
    this.pantoUp = true; this.hscb = true;
    this.dwellT = 0; this.ato = false;
    // kabin sistemleri (tüm tuşlar işlevli)
    this.parkBrake = false; this.lampTest = false; this.battery = true; this.salonOn = true; this.sandHeld = false; this.washer = false;
    this.hvac = { on: true, set: 22, temp: 23.4 }; this.atpOn = false; this.atpTrip = false;
    this.mr = 9.1; this.comp = false; this.compManual = false; this.destIdx = 0; this.bright = 2; this.vol = 2; this.doorBypass = false;
    this.radioCh = 1; this.radioLog = []; this.faults = []; this.tracFactor = 1; this.faultT = 240 + Math.random() * 300;
    this.doorFault = false; this.chimeT = 0;
  }
  get destList() { return [this._terminus().name, 'Servis Dışı', 'Deneme Seferi', 'Depo / Garaj', this.track.stations[0].name]; }
  // tek bir yerden tüm kabin işlevleri
  act(id, down = true) {
    const snd = this.sound;
    switch (id) {
      case 'park': this.parkBrake = !this.parkBrake; snd.air?.(0.4); this.msg(this.parkBrake ? 'Park freni ÇEKİLDİ' : 'Park freni BIRAKILDI', 1.8); break;
      case 'lamptest': this.lampTest = down; break;
      case 'sand': this.sandHeld = down; if (down) snd.sand?.(true); else snd.sand?.(false); break;
      case 'washer': this.washer = down; if (down) { this.wiper = Math.max(this.wiper, 1); snd.washer?.(); } break;
      case 'salon': this.salonOn = !this.salonOn; this.train.setSalonLights?.(this.salonOn); snd.click(); break;
      case 'key': if (Math.abs(this.dyn.v) > 0.1) { this.msg('Tren hareket halinde – kabin anahtarı çevrilemez', 2, 'warn'); break; } this.battery = !this.battery; snd.breaker(this.battery); this.msg(this.battery ? 'Kabin AKTİF – akü devrede' : 'Kabin pasif – akü kapalı', 2); if (!this.battery) { this.headMode = 0; this.train.setHeadlights(0); } else { this.headMode = 1; this.train.setHeadlights(1); } break;
      case 'atp': this.atpOn = !this.atpOn; snd.click(); this.msg(this.atpOn ? 'ATP AKTİF – 80 km/h üstü izlenir' : 'ATP KESİK – hız denetimi yok', 2); break;
      case 'ato': if (this.ato) { this.ato = false; this.msg('ATO kapatıldı – manuel sürüş', 1.8); } else { if (this.doorsOpen()) { this.msg('ATO: önce kapıları kapat', 2, 'warn'); break; } if (this.parkBrake) { this.msg('ATO: park freni çekili', 2, 'warn'); break; } this.ato = true; this._atoSt = null; this.dirSel = 1; this.msg('ATO BAŞLADI – sonraki istasyona otomatik sürüş (W/S ile iptal)', 2.5); } snd.click(); break;
      case 'reset': snd.click();
        if (this.atpTrip && Math.abs(this.dyn.v) < 0.1) { this.atpTrip = false; this.msg('ATP acil freni sıfırlandı', 2); }
        if (this.ebPressed && Math.abs(this.dyn.v) < 0.1) { this.ebPressed = false; this.msg('Acil fren sıfırlandı', 2); }
        for (const f of this.faults) if (!f.done && f.reset && Math.abs(this.dyn.v) < 0.5) { if (Math.random() < 0.7) { f.done = true; f.fix?.(); this.msg(`${f.text}: RESET başarılı`, 2.5); } else this.msg(`${f.text}: RESET başarısız – tekrar dene`, 2.5, 'warn'); }
        this.applyNotch(); break;
      case 'comp': this.compManual = !this.compManual; snd.click(); this.msg(this.compManual ? 'Kompresör manuel ÇALIŞTIR' : 'Kompresör OTOMATİK', 1.8); break;
      case 'hvac': this.hvac.on = !this.hvac.on; snd.click(); const hf = this.faults.find(f => f.code === 'HVAC' && !f.done); if (hf && this.hvac.on) { hf.done = true; this.msg('Klima yeniden başlatıldı – arıza giderildi', 2.5); } break;
      case 'hvacUp': this.hvac.set = Math.min(27, this.hvac.set + 0.5); snd.click(); break;
      case 'hvacDn': this.hvac.set = Math.max(18, this.hvac.set - 0.5); snd.click(); break;
      case 'dest': this.destIdx = (this.destIdx + 1) % this.destList.length; snd.click(); this.msg('Hedef tabelası: ' + this.destList[this.destIdx], 1.8); break;
      case 'chime': snd.play?.('door_chime', 0.6); break;
      case 'intercom': this.intercom = !this.intercom; snd.play?.('ding', 0.5); this.msg(this.intercom ? 'Yolcu interkomu: hat açık (salon hoparlörü)' : 'İnterkom kapatıldı', 2); break;
      case 'ptt': if (down) { snd.play?.('ding', 0.3); this._radio(`Tren 14 → OKK: ${this.nextSt ? this.nextSt.name + ' yaklaşımı' : 'hat'}, her şey normal.`); setTimeout(() => this._radio('OKK → Tren 14: Anlaşıldı, iyi seferler.'), 1800); } break;
      case 'radioUp': this.radioCh = this.radioCh % 8 + 1; snd.click(); break;
      case 'radioDn': this.radioCh = (this.radioCh + 6) % 8 + 1; snd.click(); break;
      case 'bypass': this.doorBypass = !this.doorBypass; snd.click(); this.msg(this.doorBypass ? '⚠ KAPI BYPASS AKTİF – kapı kilidi devre dışı' : 'Kapı bypass kapalı', 2.5, this.doorBypass ? 'warn' : ''); break;
      case 'bright': this.bright = this.bright % 3 + 1; snd.click(); break;
      case 'vol': this.vol = (this.vol + 1) % 4; this.sound.setMaster?.([0.15, 0.45, 0.8, 1][this.vol]); snd.click(); break;
      case 'cut': this.pantoUp = false; this.hscb = false; this.train.pantoTarget = 0; this.sound.breaker(false); this.msg('ACİL ENERJİ KESME – pantograf indi, şalter açıldı', 3, 'bad'); break;
      case 'evac': this.key('KeyG', true); return;
      case 'deadman': this.dmT = 0; break;
      case 'mute': this.alarmMute = true; snd.click(); break;
    }
    this.applyNotch();
  }
  _radio(t) { this.radioLog.push([this.timeStr().slice(0, 5), t]); if (this.radioLog.length > 6) this.radioLog.shift(); this.msg('📻 ' + t, 2.5); }
  addFault(code) {
    const D = {
      COMP: { text: 'Kompresör 1 arızası', sev: 2, help: 'KOMPRESÖR tuşu ile yedek (manuel) çalıştır', reset: false, on: () => { this.compFail = true; }, fix: () => { this.compFail = false; } },
      TRAC: { text: 'Çekiş ünitesi 3 izole', sev: 2, help: 'Dur, RESET bas (çekiş %75)', reset: true, on: () => { this.tracFactor = 0.75; }, fix: () => { this.tracFactor = 1; } },
      HVAC: { text: 'Salon klima arızası (V2)', sev: 1, help: 'KLİMA tuşu: kapat-aç', reset: false, on: () => { this.hvac.on = false; }, fix: () => {} },
      DOOR: { text: 'Kapı 2.3 kilit sensörü', sev: 3, help: 'Kapıları tekrar kapat veya KAPI BYPASS', reset: false, on: () => { this.doorFault = true; }, fix: () => { this.doorFault = false; } },
      PWR: { text: 'Katener gerilimi yok (OKK)', sev: 3, help: 'Bekle – enerji geri gelecek', reset: false, on: () => { this.powerCut = true; this.dyn.ePower = false; setTimeout(() => { this.powerCut = false; f.done = true; this.applyNotch(); this.msg('Katener gerilimi geri geldi', 2.5); }, 22000); }, fix: () => {} },
    };
    const d = D[code]; if (!d) return; if (this.faults.some(x => x.code === code && !x.done)) return;
    const f = { code, ...d, t: this.timeStr().slice(0, 5), done: false };
    this.faults.unshift(f); if (this.faults.length > 12) this.faults.pop();
    d.on(); this.sound.beep?.(3); this.msg(`⚠ ARIZA: ${f.text} – ${f.help}`, 5, f.sev > 2 ? 'bad' : 'warn');
    this.applyNotch();
  }
  start() {
    const st = this.track.stationAt(this.dyn.s, 10);
    this.currentSt = st; this.nextSt = this._next();
    this.train.setDest(this._terminus().name);
    this.msg(`${st ? st.name : ''} · Hazırlık: kapılar kapalı, kolu B7'de tut. W/↑ çekiş, S/↓ fren.`, 6);
    this.applyNotch();
  }
  _terminus() { const sts = this.track.stations.filter(s => s.depth != null); return sts[sts.length - 1]; }
  _next() { return this.track.nextStation(this.dyn.s + 5, 1); }
  msg(t, dur = 3, cls = '') { this.hud.msg(t, dur, cls); }
  get notchName() { return NOTCHES[this.notch]; }
  setNotch(i) { this.notch = Math.max(0, Math.min(NOTCHES.length - 1, i)); this.applyNotch(); this.sound.click(); }
  applyNotch() {
    const n = this.notch, d = this.dyn;
    d.eb = n === 0 || this.ebPressed || !!this.deadman;
    if (n > N0) { d.cmd = (n - N0) / 4; d.holding = false; }
    else if (n < N0 && n > 0) { d.cmd = -(N0 - n) / 7; }
    else d.cmd = 0;
    if (n > N0 && (this.doorsOpen() || this.doorFault) && !this.doorBypass) { d.cmd = 0; } // kapı kilidi: kapılar açıkken çekiş yok
    if (d.cmd > 0) d.cmd *= this.tracFactor ?? 1;
    if (n <= N0 - 1) d.holding = d.holding || Math.abs(d.v) < 0.05;
    if (this.parkBrake) { d.cmd = n > N0 ? 0 : Math.min(d.cmd, -0.45); d.holding = true; }
    d.dir = this.dirSel;
    if (!this.pantoUp || !this.hscb || this.battery === false) d.ePower = false; else if (!this.powerCut) d.ePower = true;
    if (this.mr < 5.0 || this.atpTrip) d.eb = true;
    d.sanding = !!this.sandHeld;
  }
  doorsOpen() { return this.train.doorOpen.L > 0.02 || this.train.doorOpen.R > 0.02 || this.train.doorTarget.L || this.train.doorTarget.R; }
  key(code, down, e) {
    if (!down) { if (code === 'KeyH' || code === 'KeyJ') { this.horn = false; this.sound.hornStop(); } if (code === 'KeyZ') this.act('sand', false); return; }
    switch (code) {
      case 'KeyW': case 'ArrowUp': if (this.ato) { this.ato = false; this.msg('ATO iptal – manuel', 1.5); } if (this.parkBrake && this.notch >= N0) this.msg('Park freni çekili! (F)', 1.5, 'warn'); this.setNotch(this.notch + 1); break;
      case 'KeyS': case 'ArrowDown': if (this.ato) { this.ato = false; this.msg('ATO iptal – manuel', 1.5); } this.setNotch(this.notch - 1); break;
      case 'KeyF': this.act('park'); break;
      case 'KeyZ': this.act('sand', true); break;
      case 'KeyO': this.act('ato'); break;
      case 'KeyV': this.act('reset'); break;
      case 'KeyN': this.setNotch(N0); break;
      case 'KeyG': if (Math.abs(this.dyn.v) > 0.05) { this.msg('Tahliye için tren tamamen durmalı', 2, 'warn'); break; } this.evac = true; this.parkBrake = true; this.train.setDoors('L', true); this.sound.doorOpen(); this.pax.evacuate?.(); this.msg('ACİL TAHLİYE: kapılar açıldı, yolcular yürüme yolundan en yakın çıkışa yönlendiriliyor', 5, 'bad'); this.applyNotch(); break;
      case 'Space': this.setNotch(0); e?.preventDefault(); break;
      case 'Backspace': this.ebPressed = !this.ebPressed; this.applyNotch(); this.sound.click(); break;
      case 'KeyA': this.openDoors('L'); break;
      case 'KeyD': this.openDoors('R'); break;
      case 'KeyC': this.closeDoors(); break;
      case 'KeyH': this.horn = 'whistle'; this.sound.horn('whistle'); break;
      case 'KeyJ': this.horn = 'horn'; this.sound.horn('horn'); break;
      case 'KeyL': this.headMode = (this.headMode + 1) % 3; this.train.setHeadlights(this.headMode); this.sound.click(); break;
      case 'KeyK': this.cabLightOn = !this.cabLightOn; this.sound.click(); break;
      case 'KeyR': this.dirSel = this.dirSel === 1 ? 0 : this.dirSel === 0 ? -1 : 1; if (Math.abs(this.dyn.v) > 0.1) { this.dirSel = 1; this.msg('Tren hareket halindeyken yön değiştirilemez', 2, 'warn'); } this.applyNotch(); this.sound.click(); break;
      case 'KeyP': this.pantoUp = !this.pantoUp; this.train.pantoTarget = this.pantoUp ? 1 : 0; this.applyNotch(); this.sound.click(); this.msg(this.pantoUp ? 'Pantograf kaldırılıyor' : 'Pantograf indiriliyor', 2); break;
      case 'KeyB': this.hscb = !this.hscb; this.applyNotch(); this.sound.breaker(this.hscb); this.msg(this.hscb ? 'Ana şalter (HSCB) kapatıldı' : 'Ana şalter açıldı – çekiş yok', 2); break;
      case 'KeyI': this.wiper = (this.wiper + 1) % 3; this.sound.click(); break;
      case 'KeyM': this.announceNext(true); break;
      case 'F1': case 'KeyX': e?.preventDefault(); this.settings.eng = !this.settings.eng; this.hud.toggleEng(this.settings.eng); break;
      case 'Digit1': this.cam.mode = 'cab'; this.cam.yaw = 0; this.cam.pitch = this.cam.pitch0 ?? -0.1; break;
      case 'Digit2': this.cam.mode = 'in'; this.cam.yaw = 0; this.cam.pitch = 0; break;
      case 'Digit3': this.cam.mode = 'ext'; break;
      case 'Digit4': this.cam.mode = 'plat'; this.cam.plat = null; this.cam.yaw = 0; this.cam.pitch = 0; break;
      case 'KeyQ': if (this.cam.mode === 'in') this.walk(-1); break;
      case 'KeyE': if (this.cam.mode === 'in') this.walk(1); break;
      case 'KeyT': this.timeScale = this.timeScale === 1 ? 30 : this.timeScale === 30 ? 120 : 1; this.msg('Zaman hızı ×' + this.timeScale, 1.5); break;
      case 'Escape': this.hud.toggleMenu(this); break;
    }
  }
  walk(d) {
    const c = this.cam; c.inZ += d * 0.6;
    const lim = 10.6; if (c.inZ > lim) { if (c.inCar > 0) { c.inCar--; c.inZ = -lim + 0.5; } else c.inZ = lim; }
    if (c.inZ < -lim) { if (c.inCar < this.train.cars.length - 1) { c.inCar++; c.inZ = lim - 0.5; } else c.inZ = -lim; }
  }
  openDoors(side) {
    if (Math.abs(this.dyn.v) > 0.05) { this.msg('Tren dururken kapı açılabilir', 2, 'warn'); return; }
    const st = this.track.stationAt(this.dyn.s - this.dyn.length / 2, 0);
    const plSide = st ? (this.platSide ? this.platSide(st) : 'L') : null;
    if (st && side !== plSide) { this.msg(plSide === 'L' ? 'Peron solda! Sağ kapılar yanlış tarafa açıldı.' : 'Peron sağda! Sol kapılar yanlış tarafa açıldı.', 2.5, 'bad'); this.score.total -= 50; this.log.push('Yanlış taraf kapı'); }
    if (!st && !this.evac) { this.msg('Peron yok – kapı açılmaz (acil tahliye için G)', 2.5, 'warn'); return; }
    this.train.setDoors(side, true); this.sound.doorOpen(); this.mr -= 0.12;
    this.applyNotch();
    if (st && !this.stopScored) this._scoreStop(st);
  }
  closeDoors() {
    if (!this.train.doorTarget.L && !this.train.doorTarget.R) return;
    this.sound.doorClose();
    this.closing = 2.6; // ikaz sesi sonrası kapanma
  }
  _scoreStop(st) {
    this.stopScored = true;
    const mark = st.s + this.track.platformLen / 2 - 2;
    const err = this.dyn.s - mark;
    const pts = Math.max(0, Math.round(100 - Math.abs(err) * 35));
    this.score.stops++; this.score.total += pts; this.score.last = { st: st.name, err, pts };
    const q = Math.abs(err) < 0.5 ? 'Mükemmel' : Math.abs(err) < 1.5 ? 'İyi' : Math.abs(err) < 4 ? 'Kabul edilebilir' : 'Kötü';
    this.msg(`${st.name}: durma hatası ${err >= 0 ? '+' : ''}${err.toFixed(2)} m · ${q} (+${pts})`, 4, Math.abs(err) < 1.5 ? '' : 'warn');
  }
  announceNext(manual) {
    const ns = this.nextSt; if (!ns) return;
    this.sound.announce(ns.name, ns === this._terminus() ? 'last' : 'next');
    this.hud.ticker(`Gelecek istasyon: ${ns.name}` + (TRANSFER_TEXT[ns.name] ? ' · ' + TRANSFER_TEXT[ns.name] : ''));
  }
  step(dt) {
    // simülasyon adımı (dyn.step'ten hemen önce)
    this.applyNotch();
  }
  update(dt) {
    const d = this.dyn, tr = this.track;
    this.clock = (this.clock + dt * this.timeScale) % 86400;
    if (this.closing > 0) {
      this.closing -= dt;
      if (this.closing <= 0) { this.train.setDoors('L', false); this.train.setDoors('R', false); this.closing = 0; this.stopScored = false; this.pax.doorsClosed(); this.mr -= 0.1; const df = this.faults.find(f => f.code === 'DOOR' && !f.done); if (df && this._doorTries++ > 0 && Math.random() < 0.6) { df.done = true; df.fix(); this.msg('Kapı 2.3 kilitlendi – arıza giderildi', 2.5); } }
    }
    // istasyon durumu
    const st = tr.stationAt(d.s - 3, 4);
    if (Math.abs(d.v) < 0.05 && st) {
      if (this.currentSt !== st) { this.currentSt = st; this.arrived(st); }
    } else if (Math.abs(d.v) > 1) {
      if (this.currentSt && !tr.stationAt(d.s - d.length, 0)) { this.departed(this.currentSt); this.currentSt = null; }
    }
    this.nextSt = this.currentSt && Math.abs(d.v) < 1 ? this.currentSt : this._next();
    // istasyona yaklaşma anonsu: istasyon başlangıcına ~250 m kala (gerçek trenlerde kalkıştan sonra)
    if (this.nextSt && !this.announced[this.nextSt.name] && d.v > 3) {
      const toSt = this.nextSt.s - this.track.platformLen / 2 - d.s;
      const leftSt = this.lastDepart && d.s - this.lastDepart.s > 130;
      if (leftSt || toSt < 420) { this.announced[this.nextSt.name] = true; this.announceNext(); }
    }
    // istasyona girişte ıslık-korna (oyuncu yapmazsa ipucu)
    if (this.nextSt && d.v > 3) {
      const toEnt = this.nextSt.s - this.track.platformLen / 2 - d.s;
      if (toEnt < 60 && toEnt > 0 && !this.hornHint?.[this.nextSt.name]) { (this.hornHint ||= {})[this.nextSt.name] = true; if (!this.hornUsed) this.msg('İstasyona giriş: H ile ıslık-korna çal', 2.5); }
    }
    if (this.horn) this.hornUsed = true;
    // tampon (Kadıköy kuyruk hattı)
    const buf = this.world.bufferS;
    if (d.s - 0 < buf + 0.6 && d.v < 0) {
      const sp = -d.v * 3.6;
      if (sp > 12) { d.derail('tampon', { speed: sp }); } else { d.v = 0; d.s = buf + 0.6; if (sp > 3) this.msg('Tampona çarpıldı!', 2, 'bad'); }
    }
    // konfor
    if (Math.abs(d.latAcc) > 1.2 || Math.abs(d.a) > 1.6) { this.score.comfort = Math.max(0, this.score.comfort - dt * 6); if (!this._cw || performance.now() - this._cw > 4000) { this._cw = performance.now(); this.msg('Yolcular sarsılıyor!', 1.5, 'warn'); } }
    // raydan çıkma
    if (d.derailed && !this.derailShown) {
      this.derailShown = true;
      const inf = d.derailInfo;
      const why = inf.kind === 'makas' ? `makasa ${inf.speed.toFixed(0)} km/h ile girildi (sınır ${inf.limit})` : inf.kind === 'tampon' ? `tampona ${inf.speed.toFixed(0)} km/h ile çarpıldı` : `virajda ${inf.speed.toFixed(0)} km/h (R=${inf.radius.toFixed(0)} m)`;
      this.msg('⚠ TREN RAYDAN ÇIKTI – ' + why + '<br><small>G: yolcuları tünelden tahliye et</small>', 8, 'bad');
      this.sound.crash();
      this.shake = 0.08;
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 0.03);
    this._systems(dt);
    // kabin ışığı
    if (this.cabLight) this.cabLight.intensity = this.cabLightOn && this.battery ? 2.2 : 0;
    if (this.cabFill) this.cabFill.intensity = this.battery ? 0.9 : 0.05;
    for (const h of this.heads || []) h.intensity = this.headMode === 0 ? 0 : this.headMode === 1 ? 45 : 140;
    // silecek
    const cw = this.train.cabCar?.wiper; if (cw) { this._wp = (this._wp || 0) + dt * (this.wiper === 2 ? 4 : this.wiper === 1 ? 2.2 : 0); cw.rotation.z = this.wiper ? Math.sin(this._wp) * 0.9 - 0.2 : -1.1; }
    this.train.setDest(this.battery ? this.destList[this.destIdx] : ' ');
  }
  _systems(dt) {
    const d = this.dyn, kmh = Math.abs(d.v) * 3.6;
    // ana hava deposu: fren silindiri dolumu + kaçak tüketir, kompresör 8.0–10.0 bar arası çevrim
    const dBc = Math.max(0, d.brakeCyl - (this._lastBc ?? d.brakeCyl)); this._lastBc = d.brakeCyl;
    this.mr -= dBc * 0.05 + dt * 0.0035 + (d.sanding ? dt * 0.02 : 0);
    const powered = this.battery && (d.ePower || this.mr < 6.5);
    if (powered && (!this.compFail || this.compManual)) { if (this.mr < 8.0 || this.compManual) this.comp = true; if (this.mr >= 10.0) { this.comp = false; this.compManual = false; } } else this.comp = false;
    if (this.comp) this.mr += dt * 0.055;
    this.mr = Math.max(0, Math.min(10.2, this.mr));
    if (this.mr < 6.2 && !this._mrWarn) { this._mrWarn = true; this.msg('⚠ Ana hava basıncı düşük! (<6 bar) – 5 bar altında acil fren', 3, 'bad'); this.sound.beep?.(2); }
    if (this.mr > 7) this._mrWarn = false;
    this.sound.setCompressor?.(this.comp, this.cam?.mode);
    // klima
    const H = this.hvac, outT = 27 + 4 * this.dyn.loadRatio;
    H.temp += ((H.on ? H.set : outT) - H.temp) * dt * (H.on ? 0.01 : 0.004);
    // ATP (aktifse): 80 km/h izleme
    if (this.atpOn && !this.atpTrip) {
      if (kmh > 82 && (!this._atpB || performance.now() - this._atpB > 700)) { this._atpB = performance.now(); this.sound.beep?.(1); }
      if (kmh > 86) { this.atpTrip = true; this.ato = false; this.msg('ATP: AŞIRI HIZ – ACİL FREN (durunca RESET)', 4, 'bad'); this.applyNotch(); }
    }
    // ATO: hedef hız profili (hat hızı, viraj, durma eğrisi) → kademe
    if (this.ato) this._atoStep(dt);
    // rastgele arızalar
    if (this.settings.faults !== false && Math.abs(d.v) > 3 && !d.derailed) {
      this.faultT -= dt;
      if (this.faultT < 0) { this.faultT = 300 + Math.random() * 420; const c = ['COMP', 'TRAC', 'HVAC', 'DOOR', 'PWR'][Math.random() * 5 | 0]; if (c === 'DOOR') this._doorTries = 0; this.addFault(c); }
    }
    // silecek yıkama
    if (this.washer) this.wiper = Math.max(1, this.wiper);
  }
  _atoStep(dt) {
    const d = this.dyn, tr = this.track, v = Math.abs(d.v);
    let st = this.nextSt;
    if (st && st === this.currentSt && Math.abs(st.s + this.track.platformLen / 2 - 2 - d.s) < 8) st = this.track.nextStation(d.s + 30, 1);
    if (this._atoSt && this._atoSt.s + this.track.platformLen / 2 + 15 > d.s) st = this._atoSt; this._atoSt = st;
    if (!st) { this.ato = false; return; }
    const mark = st.s + this.track.platformLen / 2 - 2, dist = mark - d.s;
    if (dist < 0.4 && v < 0.15) { this.ato = false; this._atoSt = null; this.setNotch(1); this.msg(`ATO: ${st.name} – durma noktasında (${dist >= 0 ? '+' : ''}${(-dist).toFixed(2)} m). Kapıları aç (A)`, 3); return; }
    // hat/viraj hız sınırı (önümüzdeki 260 m)
    let vL = 78 / 3.6;
    for (let x = 0; x <= 260; x += 20) { const R = Math.abs(tr.radius(d.s + x)); if (R < 3000) { const vc = Math.sqrt(0.75 * R); vL = Math.min(vL, Math.sqrt(vc * vc + 2 * 0.6 * x)); } }
    const dStop = Math.max(0.05, dist - 0.25), need = v * v / (2 * dStop), n0 = 8;
    if (dist > 400 || need < 0.12 && dist > 60) this._atoBrk = false;
    let n;
    if (dist < 0.35) n = 1;
    else if (need > 0.6 || v > vL + 0.4 || (this._atoBrk && need > 0.22)) {
      if (need > 0.6 || dist < 300) this._atoBrk = true;
      const want = Math.max(need * 1.12, (v - vL) * 0.9, 0.1);
      n = n0 - Math.max(1, Math.min(7, Math.ceil(want / 1.15 * 7)));
    } else if (dist < 4 && v < 0.6) n = n0 + 1; // son metreler: sürünme
    else { const e = vL - v; n = e > 3 ? n0 + 4 : e > 1.5 ? n0 + 3 : e > 0.6 ? n0 + 2 : e > 0.2 ? n0 + 1 : n0; }
    this._atoHold = (this._atoHold || 0) - dt;
    if (n !== this.notch && (this._atoHold <= 0 || n < this.notch)) { this.notch = n; this.applyNotch(); this._atoHold = 0.25; }
  }
  arrived(st) {
    this.dwellT = 0;
    this.sound.arrivalAnn(st.name);
    if (st === this._terminus()) this.msg(`${st.name} – son istasyon`, 3);
  }
  departed(st) {
    this.lastDepart = st;
    delete this.announced[st.name];
  }
  derailVisual(dt) {
    // vagonları yana yatır (görsel)
    const inf = this.dyn.derailInfo; if (!inf) return;
    const k = Math.min(1, inf.t / 1.2);
    this.train.cars.forEach((c, i) => {
      const a = (i % 2 ? -1 : 1) * 0.06 * k * (1 + i * 0.3), tilt = 0.04 * k * (i % 3 - 1);
      c.g.matrix.multiply(new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ(tilt)).setPosition((i % 2 ? 1 : -1) * 0.25 * k, -0.15 * k, 0));
    });
  }
  timeStr() { const t = this.clock; const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = Math.floor(t) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }
}
