// Kokpit: CAF M4 (İstanbul) sürücü konsolu – kullanıcı fotoğraflarına göre:
//  açık gri fiberglas kabuk (kalın yuvarlak ön kenar), siyah üst gösterge paneli: sol MFD (çerçeve tuşlu) +
//  orta TCMS ekranı + iki analog manometre + dik telsiz ahizesi + anahtarlar, sağ MFD (çerçeve tuşlu);
//  koyu alt masa: metal halkalı ışıklı yuvarlak butonlar, ortada kırmızı acil fren mantarı, sağda FREN/İVME T-kolu.
//  Tüm tuşlar işlevli: ışık geri bildirimi, basma animasyonu, durum bilgili ipucu.
import * as THREE from 'three';
import * as T from './tex.js';
import { NOTCHES } from './game.js';
import { M4_CONST } from './world_m4.js';
import { roundedBox, sweepX, tube, coil, mergeStatic } from './geo.js';

function plasticTex() { return T.memo('cabPlastic', () => { const c = T.canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); const im = g.getImageData(0, 0, 256, 256), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); return T.toTex(c, { repeat: [5, 5] }); }); }
function grilleTex() { return T.memo('grille', () => { const c = T.canvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#1d2026'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#05060a'; for (let y = 4; y < 128; y += 9) for (let x = 4 + ((y / 9 | 0) % 2) * 4; x < 128; x += 9) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); } return T.toTex(c); }); }

const N0 = 8;
const MFD_W = 0.29, MFD_H = 0.165; // ekran alanı (m)
const CW = 1024, CH = 582;          // MFD tuval
export class Cab {
  constructor(train, dyn, sound) {
    this.train = train; this.dyn = dyn; this.sound = sound;
    this.ray = new THREE.Raycaster(); this.ctl = [];
    this.tip = document.getElementById('tip');
    this.dragging = null; this._acc = 0; this._t = 0; this._tm = 0;
    this.lamps = []; this.rotaries = []; this.covers = [];
    this.mfd = { L: { page: 0 }, R: { page: 0 } };
    this.camIdx = 0; this.night = false;
    this._defs();
    this._build();
  }
  // ---------- kumanda tanımları: ipucu, tuş, ışık durumu ----------
  _defs() {
    const g = () => this.game, tr = this.train;
    const doorLamp = s => () => { const o = tr.doorOpen[s]; return o > 0.02 && o < 0.98 ? 2 : o >= 0.98 ? 1 : 0; };
    const onoff = v => v ? 'AÇIK' : 'KAPALI';
    this.defs = {
      master: { tip: 'Ana kumanda kolu – ileri İVME, geri FREN (W/S · sürükle · tekerlek)', state: () => g().notchName },
      dir: { tip: 'Yön anahtarı İLERİ / 0 / GERİ (R)', key: 'KeyR', state: () => ['GERİ', 'NÖTR', 'İLERİ'][g().dirSel + 1] },
      eb: { tip: 'ACİL FREN mantarı (Backspace) – kilitlenir; tekrar bas veya RESET', key: 'Backspace', lamp: () => g().ebPressed ? 1 : 0, state: () => g().ebPressed ? 'BASILI' : 'serbest' },
      whistle: { tip: 'Islık-korna (H · basılı tut)', hold: 'KeyH' },
      horn: { tip: 'Korna (J · basılı tut)', hold: 'KeyJ' },
      doorL: { tip: 'SOL kapıları aç (A)', key: 'KeyA', lamp: doorLamp('L') },
      doorR: { tip: 'SAĞ kapıları aç (D)', key: 'KeyD', lamp: doorLamp('R') },
      doorC1: { tip: 'Kapıları kapat – ikaz + kapanma (C)', key: 'KeyC', lamp: () => g().closing > 0 ? 2 : 0 },
      doorC2: { tip: 'Kapıları kapat – ikaz + kapanma (C)', key: 'KeyC', lamp: () => g().closing > 0 ? 2 : 0 },
      chime: { tip: 'Kapı ikaz sesi', act: 'chime' },
      pa: { tip: 'Anons: sonraki istasyon (M)', key: 'KeyM', lamp: () => this.sound.annPlaying ? 1 : 0 },
      intercom: { tip: 'Yolcu interkomu', act: 'intercom', lamp: () => g().intercom ? 1 : 0, state: () => onoff(g().intercom) },
      ptt: { tip: 'Telsiz BAS-KONUŞ (OKK çağrı)', act: 'ptt', lamp: () => 0 },
      cabl: { tip: 'Kabin lambası (K)', key: 'KeyK', lamp: () => g().cabLightOn ? 1 : 0, state: () => onoff(g().cabLightOn) },
      salon: { tip: 'Salon aydınlatması', act: 'salon', lamp: () => g().salonOn ? 1 : 0, state: () => onoff(g().salonOn) },
      dest: { tip: 'Hedef tabelası seç', act: 'dest', state: () => g().destList[g().destIdx] },
      hvac: { tip: 'Salon kliması aç/kapa', act: 'hvac', lamp: () => g().faults.some(f => f.code === 'HVAC' && !f.done) ? 2 : g().hvac.on ? 1 : 0, state: () => `${onoff(g().hvac.on)} · ${g().hvac.temp.toFixed(1)} °C` },
      sand: { tip: 'Kumlama (Z · basılı tut) – kaygan rayda yapışma', act: 'sand', holdAct: true, lamp: () => g().sandHeld ? 1 : 0 },
      washer: { tip: 'Cam yıkama (basılı tut)', act: 'washer', holdAct: true, lamp: () => g().washer ? 1 : 0 },
      park: { tip: 'Park freni (F)', act: 'park', lamp: () => g().parkBrake ? 1 : 0, state: () => g().parkBrake ? 'ÇEKİLİ' : 'bırakılmış' },
      comp: { tip: 'Kompresör manuel çalıştır', act: 'comp', lamp: () => g().compFail && !g().compManual ? 2 : g().comp ? 1 : 0, state: () => `${g().mr.toFixed(1)} bar · ${g().comp ? 'çalışıyor' : 'bekliyor'}` },
      lamptest: { tip: 'Lamba testi (basılı tut)', act: 'lamptest', holdAct: true },
      eng: { tip: 'Mühendis paneli (X)', key: 'KeyX', lamp: () => g().settings.eng ? 1 : 0 },
      ato: { tip: 'ATO – otomatik sürüş başlat/durdur (O)', act: 'ato', lamp: () => g().ato ? 1 : 0, state: () => g().ato ? 'AKTİF' : 'kapalı' },
      reset: { tip: 'RESET – acil fren / ATP / arıza sıfırla (V)', act: 'reset', lamp: () => (g().atpTrip || g().ebPressed || g().faults.some(f => !f.done && f.reset)) ? 2 : 0 },
      panto: { tip: 'Pantograf yukarı/aşağı (P)', key: 'KeyP', lamp: () => g().pantoUp ? 1 : 0, state: () => g().pantoUp ? 'YUKARI' : 'AŞAĞI' },
      hscb: { tip: 'Ana şalter HSCB (B)', key: 'KeyB', lamp: () => g().hscb ? 1 : 0, state: () => g().hscb ? 'KAPALI (enerji var)' : 'AÇIK' },
      bypass: { tip: 'Kapı kilidi BYPASS (dikkat!)', act: 'bypass', lamp: () => g().doorBypass ? 2 : 0, state: () => onoff(g().doorBypass) },
      mute: { tip: 'Alarm sustur / onayla', act: 'mute', lamp: () => g().faults.some(f => !f.done) && !g().alarmMute ? 2 : 0 },
      radioUp: { tip: 'Telsiz kanal +', act: 'radioUp', state: () => 'Kanal ' + g().radioCh },
      radioDn: { tip: 'Telsiz kanal −', act: 'radioDn', state: () => 'Kanal ' + g().radioCh },
      head: { tip: 'Far seçici: KAPALI / KISA / UZUN (L)', key: 'KeyL', state: () => ['KAPALI', 'KISA', 'UZUN'][g().headMode] },
      wiper: { tip: 'Silecek: 0 / 1 / 2 (I)', key: 'KeyI', state: () => ['KAPALI', 'YAVAŞ', 'HIZLI'][g().wiper] },
      bright: { tip: 'Ekran parlaklığı', act: 'bright', state: () => ['', 'düşük', 'orta', 'yüksek'][g().bright] },
      vol: { tip: 'Ses seviyesi', act: 'vol', state: () => ['%15', '%45', '%80', '%100'][g().vol] },
      key: { tip: 'Kabin anahtarı – akü / kabin aktif', act: 'key', state: () => g().battery ? 'AKTİF' : 'PASİF' },
      atp: { tip: 'ATP anahtarı (aktif / kesik)', act: 'atp', state: () => g().atpOn ? 'AKTİF' : 'KESİK' },
      cut: { tip: 'ACİL ENERJİ KESME (kapaklı – onay için iki kez)', act: 'cut', confirm: true },
      evac: { tip: 'ACİL TAHLİYE (kapaklı – onay için iki kez · G)', act: 'evac', confirm: true },
    };
  }
  _build() {
    const tr = this.train, cab = tr.cab; if (!cab) return;
    const L2 = 11.0, F = 1.1, z0 = L2 - 0.62;
    const Mu = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.15, emissive: c, emissiveIntensity: 0.08, ...o });
    const _mc = new Map(); const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!_mc.has(k)) _mc.set(k, Mu(c, o)); return _mc.get(k); };
    const shell = new THREE.MeshStandardMaterial({ map: plasticTex(), color: 0xc3c6ca, roughness: 0.42, metalness: 0.04, emissive: 0x44474b, emissiveIntensity: 0.32 });
    const panelBlk = new THREE.MeshStandardMaterial({ map: plasticTex(), color: 0x17191c, roughness: 0.45, metalness: 0.1, emissive: 0x08090a, emissiveIntensity: 0.7 });
    const deskD = new THREE.MeshStandardMaterial({ map: plasticTex(), color: 0x2a303a, roughness: 0.5, metalness: 0.08, emissive: 0x0e1115, emissiveIntensity: 0.7 });
    const black = M(0x0b0b0c, { roughness: 0.35 }), chrome = tr.m.chrome || M(0xcfd4d8, { metalness: 0.9, roughness: 0.2 });
    const rubber = M(0x2c2f33, { roughness: 0.85 });
    this.mats = { shell, panelBlk, deskD };
    // ---- konsol kabuğu: (z, y) profili x boyunca süpürülür ----
    const P = [[0.32, 0], [0.30, 0.52], [0.10, 0.66], [0.035, 0.705], [0.0, 0.74], [-0.006, 0.80], [0.008, 0.852], [0.045, 0.875], [0.50, 0.93], [0.53, 0.936], [0.68, 1.15], [0.705, 1.168], [0.75, 1.174]];
    const abs = pr => pr.map(([z, y]) => [z0 + z, F + y]);
    cab.add(new THREE.Mesh(sweepX(abs([...P, [0.78, 1.17], [0.8, 1.1], [0.8, 0]]), 1.26, 0.014), shell));
    // cam dibine kadar uzanan konsol üstü (burnun içine girer)
    cab.add(new THREE.Mesh(sweepX(abs([[0.7, 0.95], [0.7, 1.165], [1.0, 1.158], [1.03, 1.12], [1.03, 0.95]]), 2.36, 0.012), shell));
    // defroster ızgarası (cam dibinde)
    for (let k = 0; k < 22; k++) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.004, 0.012), black); v.position.set(-1.0 + k * 0.095, F + 1.16, z0 + 0.93); cab.add(v); }
    // yan kanatlar: sürücüye doğru dönük (fotoğraftaki saran konsol)
    const WA = 0.28, wings = {};
    const wingP = abs([...P.slice(0, -1), [0.73, 1.172], [0.75, 1.1], [0.75, 0]]).map(([z, y]) => [z - z0, y]);
    for (const sx of [1, -1]) {
      const w = new THREE.Group(); w.position.set(sx * 0.63, 0, z0); w.rotation.y = sx * WA; cab.add(w);
      const gm = sweepX(wingP, 0.52, 0.014); gm.translate(sx * 0.26, 0, 0); w.add(new THREE.Mesh(gm, shell));
      wings[sx] = w;
    }
    // diz boşluğu iç kaplaması + ayak dayama
    { const fr = new THREE.Mesh(roundedBox(0.7, 0.04, 0.18, 0.01), rubber); fr.position.set(0, F + 0.07, z0 + 0.22); fr.rotation.x = -0.4; cab.add(fr); }
    // ---- yüzey grupları ----
    const dA = Math.atan2(0.055, 0.455), DL = Math.hypot(0.455, 0.055);
    const pA = Math.atan2(0.214, 0.15), PL = Math.hypot(0.15, 0.214);
    const mkDesk = (par, x) => { const d = new THREE.Group(); d.position.set(x, F + 0.875, (par === cab ? z0 : 0) + 0.045); d.rotation.x = -dA; d.translateY(0.0135); par.add(d); return d; };
    const mkPanel = (par, x) => { const p = new THREE.Group(); p.position.set(x, F + 0.936, (par === cab ? z0 : 0) + 0.53); p.rotation.x = -pA; p.translateY(0.0135); par.add(p); return p; };
    const deskC = mkDesk(cab, 0), deskL = mkDesk(wings[1], 0), deskR = mkDesk(wings[-1], 0);
    const panC = mkPanel(cab, 0), panL = mkPanel(wings[1], 0), panR = mkPanel(wings[-1], 0);
    this.desk = deskC;
    const put = (par, geo, mat, x, z, h = 0, name) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, h, z); par.add(me); if (name) { me.userData.ctl = name; this.ctl.push(me); } return me; };
    // yüzey etiket tuvali: [xa,xb] × derinlik L
    const surface = (par, xa, xb, L, ppm = 1700, bg = null) => {
      const W = Math.round((xb - xa) * ppm), H = Math.round(L * ppm), c = T.canvas(W, H), q = c.getContext('2d');
      if (bg) { q.fillStyle = bg; q.fillRect(0, 0, W, H); } else q.clearRect(0, 0, W, H);
      const U = x => (xb - x) / (xb - xa) * W, V = t => (1 - t) * H;
      const lab = (txt, x, t, size = 20, col = '#e6e9ee', bold = true) => { q.fillStyle = col; q.font = `${bold ? 'bold ' : ''}${size}px Arial`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, U(x), V(t)); };
      const fin = (y = 0.0086, emi = 0.16) => { const t = T.toTex(c); const pl = new THREE.Mesh(new THREE.PlaneGeometry(xb - xa, L), new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.7, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emi, depthWrite: !!bg })); pl.position.set((xa + xb) / 2, y, L / 2); pl.rotation.set(-Math.PI / 2, 0, Math.PI); par.add(pl); return pl; };
      return { q, U, V, lab, fin, W, H };
    };
    // yüz (ekran/kadran) grubu: yerel X = ekranda sağ, Y = yukarı, Z = sürücüye
    const face = (par, x, t, L, lift) => { const f = new THREE.Group(); f.position.set(x, lift, t * L); f.rotation.set(-Math.PI / 2, 0, Math.PI); par.add(f); return f; };
    // ---- koyu masa kaplamaları (gri kenar payı kalır) ----
    put(deskC, roundedBox(1.16, 0.008, 0.41, 0.03), deskD, 0, DL / 2, 0.004);
    put(deskL, roundedBox(0.47, 0.008, 0.41, 0.03), deskD, 0.265, DL / 2, 0.004);
    put(deskR, roundedBox(0.47, 0.008, 0.41, 0.03), deskD, -0.265, DL / 2, 0.004);
    // ---- siyah üst paneller ----
    put(panC, roundedBox(1.0, 0.026, 0.244, 0.016), panelBlk, 0, PL / 2, 0.013);
    put(panL, roundedBox(0.46, 0.03, 0.25, 0.018), panelBlk, 0.262, PL / 2, 0.015);
    put(panR, roundedBox(0.46, 0.03, 0.25, 0.018), panelBlk, -0.262, PL / 2, 0.015);
    // ---- buton üretici: metal halka + siyah gövde + ışıklı başlık ----
    const G = {
      ring: new THREE.TorusGeometry(0.0155, 0.0032, 8, 28).rotateX(Math.PI / 2),
      hous: new THREE.CylinderGeometry(0.0148, 0.0148, 0.008, 24),
      cap: new THREE.CylinderGeometry(0.0118, 0.0122, 0.009, 24),
      capBig: new THREE.CylinderGeometry(0.019, 0.02, 0.01, 28), ringBig: new THREE.TorusGeometry(0.023, 0.0038, 8, 32).rotateX(Math.PI / 2),
    };
    const bpos = [];
    const btn = (par, x, t, col, name, label, S, big = false) => {
      put(par, big ? G.ringBig : G.ring, chrome, x, t * DL, 0.009);
      put(par, G.hous, black, x, t * DL, 0.008);
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.3, metalness: 0.05, emissive: col, emissiveIntensity: 0.1 });
      const cap = put(par, big ? G.capBig : G.cap, mat, x, t * DL, 0.0145, name);
      cap.userData.base = cap.position.clone(); cap.userData.axis = 'y';
      if (this.defs[name]?.lamp) this.lamps.push({ m: mat, f: this.defs[name].lamp, col });
      else this.lamps.push({ m: mat, f: () => 0, col, dim: true });
      if (label && S) { const ls = Array.isArray(label) ? label : [label]; ls.forEach((l, i) => S.lab(l, x, t - 0.085 - i * 0.05, 17)); }
      return cap;
    };
    const rotary = (par, x, t, name, labels, S, n = 3) => {
      put(par, new THREE.CylinderGeometry(0.022, 0.024, 0.008, 24), chrome, x, t * DL, 0.008);
      const k = new THREE.Group(); k.position.set(x, 0.012, t * DL); par.add(k);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.018, 20), black); knob.position.y = 0.009; k.add(knob);
      const bar = new THREE.Mesh(roundedBox(0.008, 0.012, 0.036, 0.003), M(0x1c1c1e)); bar.position.y = 0.022; k.add(bar);
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.002, 0.012), M(0xffffff, { emissiveIntensity: 0.6 })); dot.position.set(0, 0.0285, 0.011); k.add(dot);
      for (const o of [knob, bar]) { o.userData.ctl = name; this.ctl.push(o); }
      this.rotaries.push({ g: k, name, n });
      if (S) { labels.forEach((l, i) => { const a = (i - (n - 1) / 2) * 0.75; S.lab(l, x - Math.sin(a) * 0.04, t + Math.cos(a) * 0.04 / DL, 13); }); }
      return k;
    };
    const covered = (par, x, t, name, label, S) => {
      put(par, roundedBox(0.05, 0.012, 0.05, 0.006), M(0xb3121b), x, t * DL, 0.008);
      put(par, new THREE.CylinderGeometry(0.012, 0.012, 0.01, 18), M(0xe01b24, { emissiveIntensity: 0.2 }), x, t * DL, 0.018);
      const hinge = new THREE.Group(); hinge.position.set(x, 0.016, t * DL + 0.026); par.add(hinge);
      const cov = new THREE.Mesh(roundedBox(0.058, 0.03, 0.056, 0.008), new THREE.MeshStandardMaterial({ color: 0xff3a30, transparent: true, opacity: 0.42, roughness: 0.08, emissive: 0x400000 })); cov.position.set(0, 0.012, -0.027); hinge.add(cov);
      cov.userData.ctl = name; this.ctl.push(cov); this.covers.push({ h: hinge, name, open: 0 });
      if (S) S.lab(label, x, t - 0.1, 15, '#ff8a80');
    };
    // ======== ORTA MASA ========
    const SC = surface(deskC, -0.58, 0.58, DL);
    { const q = SC.q;
      // ince gravür çerçeveler
      const box = (xa, xb, ta, tb) => { q.strokeStyle = 'rgba(220,225,235,0.28)'; q.lineWidth = 2; q.beginPath(); q.roundRect(SC.U(xb), SC.V(tb), SC.U(xa) - SC.U(xb), SC.V(ta) - SC.V(tb), 8); q.stroke(); };
      box(0.1, 0.34, 0.08, 0.95); box(-0.14, 0.1, 0.08, 0.95); box(-0.32, -0.15, 0.08, 0.95);
    }
    // acil fren mantarı: siyah taban + kırmızı mantar
    put(deskC, new THREE.CylinderGeometry(0.04, 0.044, 0.012, 28), black, -0.01, 0.6 * DL, 0.01);
    put(deskC, new THREE.CylinderGeometry(0.012, 0.012, 0.024, 12), M(0x8a8a8a, { metalness: 0.8 }), -0.01, 0.6 * DL, 0.026);
    { const mush = new THREE.Mesh(new THREE.SphereGeometry(0.036, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ color: 0xd2141f, roughness: 0.32, emissive: 0xd2141f, emissiveIntensity: 0.2 }));
      mush.scale.y = 0.75; mush.position.set(-0.01, 0.018, 0.6 * DL); deskC.add(mush); mush.userData.ctl = 'eb'; this.ctl.push(mush); this.ebBtn = mush; this._ebBase = mush.position.y;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 28), mush.material); rim.position.set(-0.01, 0.034, 0.6 * DL); deskC.add(rim); rim.userData.ctl = 'eb'; this.ctl.push(rim); this.ebRim = rim; }
    SC.lab('ACİL FREN', -0.01, 0.36, 18, '#ff6b5f');
    // ıslık / korna (büyük siyah) + ikaz / anons
    btn(deskC, 0.26, 0.68, 0x1a1a1a, 'whistle', 'ISLIK', SC, true); btn(deskC, 0.17, 0.68, 0x5b5e62, 'horn', 'KORNA', SC, true);
    btn(deskC, 0.26, 0.3, 0xf29a1a, 'chime', 'İKAZ', SC); btn(deskC, 0.17, 0.3, 0x2c6fd1, 'pa', 'ANONS', SC);
    // yön anahtarı (3 konumlu döner) + ölü adam/uyanıklık tuşu
    this.dirKnob = rotary(deskC, -0.215, 0.62, 'dir', ['GERİ', '0', 'İLERİ'], SC);
    SC.lab('YÖN', -0.215, 0.33, 16, '#9aa4b2');
    btn(deskC, 0.07, 0.3, 0xe8e8e8, 'deadmanBtn', null, null);
    SC.lab('UYANIKLIK', 0.07, 0.2, 13);
    this.defs.deadmanBtn = { tip: 'Uyanıklık (vigilance) onayı', act: 'deadman' };
    // ======== ANA KUMANDA KOLU (T kol) – FREN / İVME kadranı ========
    const MX = -0.44;
    put(deskC, new THREE.BoxGeometry(0.022, 0.006, 0.31), M(0x020202), MX, 0.5 * DL, 0.0095);
    put(deskC, new THREE.BoxGeometry(0.03, 0.003, 0.32), chrome, MX, 0.5 * DL, 0.0085);
    { const q = SC.q, xa = MX + 0.085, xb = MX - 0.085;
      q.fillStyle = '#16191e'; q.strokeStyle = 'rgba(220,225,235,0.35)'; q.lineWidth = 3; q.beginPath(); q.roundRect(SC.U(xa), SC.V(0.95), SC.U(xb) - SC.U(xa), SC.V(0.05) - SC.V(0.95), 14); q.fill(); q.stroke();
      NOTCHES.forEach((t, i) => { const tt = 0.5 + (i - N0) / 8 * 0.62; const col = t === 'EB' ? '#ff5a4f' : t[0] === 'P' ? '#9cf0bd' : t === 'N' ? '#fff' : '#ffc46b'; q.fillStyle = col; q.fillRect(SC.U(MX + 0.02), SC.V(tt) - 2, 30, 4); SC.lab(t, MX + 0.05, tt, 15, col); });
      const big = (txt, t, col) => { q.save(); q.translate(SC.U(MX - 0.045), SC.V(t)); q.rotate(-Math.PI / 2); q.fillStyle = col; q.font = 'bold 44px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(txt, 0, 0); q.restore(); };
      big('FREN', 0.27, '#f0f0f0'); big('İVME', 0.76, '#f0f0f0');
    }
    const lever = new THREE.Group(); lever.position.set(MX, -0.05, 0.5 * DL); deskC.add(lever);
    { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.16, 12), chrome); sh.position.y = 0.1; lever.add(sh);
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.03, 14), rubber); boot.position.y = 0.075; lever.add(boot);
      const hub = new THREE.Mesh(roundedBox(0.05, 0.035, 0.04, 0.012), M(0x101010, { roughness: 0.5 })); hub.position.y = 0.18; lever.add(hub);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.13, 20).rotateZ(Math.PI / 2), M(0x141414, { roughness: 0.62 })); grip.position.y = 0.2; lever.add(grip);
      for (const sx of [1, -1]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 8), grip.material); cap.scale.x = 0.4; cap.position.set(sx * 0.065, 0.2, 0); lever.add(cap); }
      const dm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 14), M(0xd2141f, { emissiveIntensity: 0.3 })); dm.position.set(0, 0.223, 0); lever.add(dm);
      for (const o of [sh, hub, grip, dm]) { o.userData.ctl = 'master'; this.ctl.push(o); } }
    this.lever = lever;
    SC.fin();
    // ======== SOL KANAT MASASI (kapı, ışık, sistem) ========
    const SL = surface(deskL, 0.03, 0.5, DL);
    const colX = [0.085, 0.175, 0.265, 0.355], rowT = [0.83, 0.6, 0.37, 0.14];
    const gridL = [
      [['doorL', 0x1fa64a, 'SOL AÇ'], ['doorC1', 0xf2f2f2, 'KAPAT'], ['intercom', 0x2c6fd1, 'İNTERKOM'], ['ptt', 0x2c6fd1, 'TELSİZ']],
      [['cabl', 0xf6f2e0, 'KABİN'], ['salon', 0xf6f2e0, 'SALON'], ['dest', 0xf6f2e0, 'HEDEF'], ['hvac', 0x1fa64a, 'KLİMA']],
      [['sand', 0xf29a1a, 'KUM'], ['washer', 0x2c6fd1, 'YIKAMA'], ['park', 0xd2141f, 'PARK FR.'], ['comp', 0x2c6fd1, 'KOMPR.']],
      [['lamptest', 0xf6f2e0, 'L. TEST'], ['eng', 0x9aa0a8, 'PANEL'], null, null],
    ];
    gridL.forEach((r, i) => r.forEach((b, j) => b && btn(deskL, colX[j], rowT[i], b[1], b[0], b[2], SL)));
    rotary(deskL, colX[2], rowT[3] + 0.02, 'bright', ['1', '2', '3'], SL); SL.lab('EKRAN', colX[2], rowT[3] - 0.1, 14);
    rotary(deskL, colX[3], rowT[3] + 0.02, 'vol', ['0', '1', '2', '3'], SL, 4); SL.lab('SES', colX[3], rowT[3] - 0.1, 14);
    { const q = SL.q; q.strokeStyle = 'rgba(220,225,235,0.25)'; q.lineWidth = 2; for (const [ta, tb] of [[0.5, 0.97], [0.03, 0.48]]) { q.beginPath(); q.roundRect(SL.U(0.41), SL.V(tb), SL.U(0.04) - SL.U(0.41), SL.V(ta) - SL.V(tb), 8); q.stroke(); } }
    // hoparlör ızgarası
    { const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.2), new THREE.MeshStandardMaterial({ map: grilleTex(), roughness: 0.8 })); sp.position.set(0.452, 0.0092, 0.55 * DL); sp.rotation.set(-Math.PI / 2, 0, Math.PI); deskL.add(sp); }
    SL.fin();
    // ======== SAĞ KANAT MASASI (kapı sağ, sürüş sistemleri, acil) ========
    const SR = surface(deskR, -0.5, -0.03, DL);
    const gridR = [
      [['doorR', 0x1fa64a, 'SAĞ AÇ'], ['doorC2', 0xf2f2f2, 'KAPAT'], ['ato', 0x1fa64a, 'ATO'], ['reset', 0xf29a1a, 'RESET']],
      [['panto', 0x2c6fd1, 'PANTO'], ['hscb', 0xd2141f, 'HSCB'], ['bypass', 0xf29a1a, 'BYPASS'], ['mute', 0xf6f2e0, 'SUSTUR']],
      [null, null, ['radioDn', 0x9aa0a8, 'KANAL −'], ['radioUp', 0x9aa0a8, 'KANAL +']],
    ];
    gridR.forEach((r, i) => r.forEach((b, j) => b && btn(deskR, -colX[j], rowT[i], b[1], b[0], b[2], SR)));
    rotary(deskR, -colX[0], rowT[2] + 0.02, 'head', ['0', 'K', 'U'], SR); SR.lab('FAR', -colX[0], rowT[2] - 0.1, 14);
    rotary(deskR, -colX[1], rowT[2] + 0.02, 'wiper', ['0', '1', '2'], SR); SR.lab('SİLECEK', -colX[1], rowT[2] - 0.1, 14);
    covered(deskR, -colX[0] - 0.02, rowT[3] + 0.02, 'cut', 'ENERJİ KES', SR);
    covered(deskR, -colX[2], rowT[3] + 0.02, 'evac', 'TAHLİYE', SR);
    SR.fin();
    // ======== ORTA ÜST PANEL: manometreler + TCMS + lambalar + anahtarlar + telsiz ========
    const FC = face(panC, 0, 0.5, PL, 0.0265);
    const dial = (X, Y, max, red, title) => {
      const c = T.canvas(256, 256), q = c.getContext('2d');
      q.fillStyle = '#f4f4f0'; q.beginPath(); q.arc(128, 128, 126, 0, 7); q.fill();
      const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, A = v => a0 + (a1 - a0) * v / max;
      q.strokeStyle = '#c4122f'; q.lineWidth = 10; q.beginPath(); q.arc(128, 128, 100, A(red), A(max)); q.stroke();
      q.strokeStyle = '#111'; q.fillStyle = '#111';
      for (let v = 0; v <= max * 5; v++) { const a = A(v / 5), r1 = v % 5 ? 104 : 94; q.lineWidth = v % 5 ? 2 : 4; q.beginPath(); q.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); q.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114); q.stroke(); if (v % 5 === 0 && (max <= 6 || (v / 5) % 2 === 0)) { q.font = 'bold 26px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(v / 5, 128 + Math.cos(a) * 74, 128 + Math.sin(a) * 74); } }
      q.font = 'bold 20px Arial'; q.fillText('bar', 128, 172); q.font = '15px Arial'; q.fillText(title, 128, 200);
      const g = new THREE.Group(); g.position.set(X, Y, 0); FC.add(g);
      const bz = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.043, 0.014, 32).rotateX(Math.PI / 2), black); bz.position.z = 0.002; g.add(bz);
      const rg = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.003, 8, 36), chrome); rg.position.z = 0.009; g.add(rg);
      const fc = new THREE.Mesh(new THREE.CircleGeometry(0.036, 36), new THREE.MeshStandardMaterial({ map: T.toTex(c), roughness: 0.4, emissive: 0xffffff, emissiveMap: T.toTex(c), emissiveIntensity: 0.35 })); fc.position.z = 0.0092; g.add(fc);
      const nd = new THREE.Group(); nd.position.z = 0.011; g.add(nd);
      const nm = new THREE.Mesh(new THREE.BoxGeometry(0.0026, 0.033, 0.001), M(0xd01818, { emissiveIntensity: 0.4 })); nm.position.y = 0.012; nd.add(nm);
      const hub = new THREE.Mesh(new THREE.CircleGeometry(0.004, 14), M(0x111111)); hub.position.z = 0.0008; nd.add(hub);
      return { nd, max, a0, a1, v: 0 };
    };
    this.gBc = dial(-0.235, 0.055, 6, 4.5, 'FREN SİLİNDİRİ');
    this.gMr = dial(0.235, 0.055, 12, 10.5, 'ANA HAVA DEPOSU');
    // gösterge lambaları (8)
    const lampDefs = [
      ['KAPI', 0x2ee66b, () => !this.game.doorsOpen() && !this.game.doorFault ? 1 : 0], ['FREN', 0xffa21a, () => this.dyn.brakeCyl > 0.3 ? 1 : 0],
      ['PARK', 0xff2a2a, () => this.game.parkBrake ? 1 : 0], ['ENERJİ', 0xf4f4f4, () => this.dyn.ePower ? 1 : 0],
      ['KOMPR', 0x3d8bff, () => this.game.comp ? 1 : 0], ['KAYMA', 0xffa21a, () => this.dyn.slip > 0.3 ? 1 : 0],
      ['ATO', 0x2ee66b, () => this.game.ato ? 1 : 0], ['ARIZA', 0xff2a2a, () => this.game.faults.some(f => !f.done) ? 2 : 0],
    ];
    const SP = surface(panC, -0.5, 0.5, PL, 1600);
    lampDefs.forEach(([t, col, f], i) => {
      const x = 0.165 - i * 0.047, tt = 0.15;
      put(panC, new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 18), chrome, x, tt * PL, 0.028);
      const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.06, roughness: 0.25 });
      const l = put(panC, new THREE.SphereGeometry(0.0068, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m, x, tt * PL, 0.031, 'lamp' + i);
      this.defs['lamp' + i] = { tip: 'Gösterge lambası: ' + t };
      this.lamps.push({ m, f, col });
      SP.lab(t, x, 0.075, 12);
    });
    // anahtarlar (kabin aktif, ATP)
    const keySw = (x, tt, name, label) => {
      put(panC, new THREE.CylinderGeometry(0.017, 0.017, 0.008, 22), chrome, x, tt * PL, 0.03);
      const k = new THREE.Group(); k.position.set(x, 0.034, tt * PL); panC.add(k);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 18), M(0x3a3a3a, { metalness: 0.7 })); k.add(cyl);
      const kb = new THREE.Mesh(roundedBox(0.028, 0.004, 0.006, 0.0015), M(name === 'key' ? 0xc4122f : 0x2c6fd1, { emissiveIntensity: 0.15 })); kb.position.y = 0.012; k.add(kb);
      const ks = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.012, 0.0025), chrome); ks.position.y = 0.005; k.add(ks);
      for (const o of [cyl, kb]) { o.userData.ctl = name; this.ctl.push(o); }
      this.rotaries.push({ g: k, name, n: 2 });
      SP.lab(label, x, tt - 0.17, 13);
    };
    keySw(-0.33, 0.45, 'key', 'KABİN');
    keySw(-0.41, 0.45, 'atp', 'ATP');
    SP.lab('AKTİF', -0.33, 0.63, 11, '#9aa4b2'); SP.lab('AKTİF', -0.41, 0.63, 11, '#9aa4b2');
    SP.fin(0.0268, 0.18);
    // TCMS ekranı (ortada)
    const tcmsScr = this._screen(FC, 0, 0.012, 0.215, 0.132, 768, 470, black, 0.25, 0.168);
    this.tcms = tcmsScr;
    // dik telsiz ahizesi (orta panel solunda) + spiral kablo
    { const hg = new THREE.Group(); hg.position.set(-0.445, 0.02, 0.0); FC.add(hg);
      const cr = new THREE.Mesh(roundedBox(0.05, 0.19, 0.03, 0.01), black); cr.position.z = 0.012; hg.add(cr);
      const hs = new THREE.Mesh(roundedBox(0.042, 0.2, 0.035, 0.016, 3), M(0x1a1b1d, { roughness: 0.5 })); hs.position.z = 0.04; hg.add(hs);
      for (const y of [0.085, -0.085]) { const e = new THREE.Mesh(roundedBox(0.05, 0.045, 0.045, 0.018, 3), hs.material); e.position.set(0, y, 0.05); hg.add(e); }
      const ptt = new THREE.Mesh(roundedBox(0.012, 0.03, 0.006, 0.002), M(0x3a3d41)); ptt.position.set(0.022, 0.02, 0.04); hg.add(ptt);
      hs.userData.ctl = 'ptt'; this.ctl.push(hs);
    }
    // ======== MFD'ler (sol ve sağ kanat) ========
    const FL = face(panL, 0.262, 0.5, PL, 0.0305), FR = face(panR, -0.262, 0.5, PL, 0.0305);
    this.mfdL = this._mfd(FL, 'L', black, M);
    this.mfdR = this._mfd(FR, 'R', black, M);
    // sağ MFD kamera katmanı (CCTV)
    { const rt = new THREE.WebGLRenderTarget(512, 288, { samples: 0 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(MFD_W * 0.8, MFD_H * 0.8), new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false }));
      pl.position.set(0, 0.002, 0.0089); pl.visible = false; FR.add(pl);
      this.cctv = { rt, pl, cam: new THREE.PerspectiveCamera(58, 512 / 288, 0.08, 250), k: 0 }; }
    // ---- masa altı: TETRA telsiz ünitesi + el mikrofonu (fotoğraftaki gibi sol altta) ----
    { const ru = new THREE.Group(); ru.position.set(0.86, F + 0.52, z0 + 0.06); ru.rotation.y = 0.28; cab.add(ru);
      const bx = new THREE.Mesh(roundedBox(0.2, 0.07, 0.12, 0.01), black); ru.add(bx);
      const rd = T.canvas(256, 64), rq = rd.getContext('2d'); rq.fillStyle = '#0a1410'; rq.fillRect(0, 0, 256, 64); rq.fillStyle = '#5dff9a'; rq.font = 'bold 26px Courier New'; rq.fillText('TETRA  KNL 1', 10, 42);
      this._radioCanvas = rd; this._radioTex = T.toTex(rd, { mip: false });
      const dp = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.022), new THREE.MeshBasicMaterial({ map: this._radioTex, toneMapped: false })); dp.position.set(0.03, 0.01, -0.0605); dp.rotation.y = Math.PI; ru.add(dp);
      for (let i = 0; i < 12; i++) { const k = new THREE.Mesh(roundedBox(0.012, 0.009, 0.004, 0.002), M(0x2c2e31)); k.position.set(-0.03 - (i % 4) * 0.016, 0.018 - (i / 4 | 0) * 0.013, -0.061); ru.add(k); }
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 14).rotateX(Math.PI / 2), M(0x222222)); knob.position.set(0.085, 0.02, -0.064); ru.add(knob);
      const mic = new THREE.Mesh(roundedBox(0.05, 0.075, 0.025, 0.012), M(0x1a1b1d)); mic.position.set(0.14, -0.05, -0.05); ru.add(mic);
      ru.add(new THREE.Mesh(coil([0.14, -0.09, -0.05], [0.02, -0.04, -0.02], 18, 0.008, 0.0025, 0.14), M(0x111111)));
      mic.userData.ctl = 'ptt'; this.ctl.push(mic); }
    // statik parçaları birleştir (kumandalar, ekranlar, ibreler, kol hariç)
    const keepSet = new Set([...this.ctl, this.lever, tr.cabLamp, this.gBc.nd, this.gMr.nd, this.cctv.pl, ...this.rotaries.map(r => r.g), ...this.covers.map(c => c.h), this.tcms.mesh, this.mfdL.scr.mesh, this.mfdR.scr.mesh]);
    cab.userData.keep = false;
    mergeStatic(cab, o => keepSet.has(o) || (o.isMesh && this.lamps.some(l => l.m === o.material)));
    cab.userData.keep = true;
  }
  // çerçeveli ekran (yüz grubuna)
  _screen(par, X, Y, w, h, cw, ch, black, bw, bh) {
    const c = T.canvas(cw, ch), t = T.toTex(c, { mip: false });
    const g = new THREE.Group(); g.position.set(X, Y, 0); par.add(g);
    if (bw) { const bez = new THREE.Mesh(roundedBox(bw, bh, 0.012, 0.008), black); bez.position.z = 0.002; g.add(bez); }
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); s.position.z = 0.0085; g.add(s);
    // cam yansıması (hafif parlak katman)
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: 0x000000, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 1 })); gl.position.z = 0.0092; g.add(gl);
    return { c, t, g: c.getContext('2d'), w: cw, h: ch, mesh: s, grp: g };
  }
  // çok işlevli ekran + çerçeve tuşları (üst 7, alt 7, yanlarda 4'er)
  _mfd(par, side, black, M) {
    const scr = this._screen(par, 0, 0.004, MFD_W, MFD_H, CW, CH, black, 0, 0);
    // ekran kenarı çerçevesi (ince parlak siyah)
    const fr = new THREE.Mesh(roundedBox(MFD_W + 0.012, MFD_H + 0.012, 0.004, 0.004), M(0x050505, { roughness: 0.2 })); fr.position.set(0, 0.004, 0.0055); par.add(fr);
    const keys = [];
    const kg = roundedBox(0.021, 0.015, 0.008, 0.003), km = M(0x34373b, { roughness: 0.6 });
    const add = (X, Y, slot) => { const k = new THREE.Mesh(kg, km); k.position.set(X, Y, 0.006); par.add(k); const id = `mfd${side}_${slot}`; k.userData.ctl = id; k.userData.base = k.position.clone(); k.userData.axis = 'z'; this.ctl.push(k); keys.push({ id, X, Y, slot }); this.defs[id] = { mfd: side, slot }; };
    for (let k = 0; k < 7; k++) { const X = -MFD_W / 2 + (k + 0.5) * MFD_W / 7; add(X, 0.004 + MFD_H / 2 + 0.019, 't' + k); add(X, 0.004 - MFD_H / 2 - 0.019, 'b' + k); }
    for (let k = 0; k < 4; k++) { const Y = 0.06 - k * 0.04 + 0.004; add(-MFD_W / 2 - 0.024, Y, 'l' + k); add(MFD_W / 2 + 0.024, Y, 'r' + k); }
    // parlaklık sensörü + durum ledi
    const led = new THREE.Mesh(new THREE.CircleGeometry(0.0025, 10), new THREE.MeshBasicMaterial({ color: 0x33ff66 })); led.position.set(MFD_W / 2 + 0.024, -0.1, 0.0065); par.add(led);
    return { scr, keys, side };
  }
  // ---------- MFD sayfaları ----------
  _pages(side) {
    const g = this.game;
    if (side === 'L') return [
      { name: 'SÜRÜŞ', draw: q => this._pgDrive(q), bottom: [['ATO', () => g.act('ato')], ['ATP', () => g.act('atp')], ['RESET', () => g.act('reset')], ['', null], ['', null], ['GECE', () => { this.night = !this.night; }], ['', null]] },
      { name: 'HAT', draw: q => this._pgLine(q), bottom: [] },
      { name: 'SEFER', draw: q => this._pgTrip(q), bottom: [] },
      { name: 'TELSİZ', draw: q => this._pgRadio(q), bottom: [['KNL −', () => g.act('radioDn')], ['KNL +', () => g.act('radioUp')], ['ÇAĞRI', () => g.act('ptt')], ['', null], ['', null], ['', null], ['', null]] },
      { name: 'AYAR', draw: q => this._pgSet(q), bottom: [['☀ −', () => { g.bright = Math.max(1, g.bright - 1); }], ['☀ +', () => { g.bright = Math.min(3, g.bright + 1); }], ['SES', () => g.act('vol')], ['FOV −', () => this._fov(-3)], ['FOV +', () => this._fov(3)], ['ARIZA', () => { g.settings.faults = g.settings.faults === false; }], ['', null]] },
    ];
    return [
      { name: 'TREN', draw: q => this._pgTrain(q), bottom: [] },
      { name: 'KAPI', draw: q => this._pgDoors(q), bottom: [['SOL AÇ', () => g.key('KeyA', true)], ['SAĞ AÇ', () => g.key('KeyD', true)], ['KAPAT', () => g.key('KeyC', true)], ['İKAZ', () => g.act('chime')], ['BYPASS', () => g.act('bypass')], ['', null], ['', null]] },
      { name: 'FREN', draw: q => this._pgBrake(q), bottom: [['PARK', () => g.act('park')], ['KUM', () => { g.act('sand', true); setTimeout(() => g.act('sand', false), 1500); }], ['KOMPR', () => g.act('comp')], ['RESET', () => g.act('reset')], ['', null], ['', null], ['', null]] },
      { name: 'ENERJİ', draw: q => this._pgPower(q), bottom: [['PANTO', () => g.key('KeyP', true)], ['HSCB', () => g.key('KeyB', true)], ['', null], ['', null], ['', null], ['', null], ['', null]] },
      { name: 'KLİMA', draw: q => this._pgHvac(q), bottom: [['AÇ/KAPA', () => g.act('hvac')], ['− 0.5°', () => g.act('hvacDn')], ['+ 0.5°', () => g.act('hvacUp')], ['SALON', () => g.act('salon')], ['', null], ['', null], ['', null]] },
      { name: 'ARIZA', draw: q => this._pgFault(q), bottom: [['ONAY', () => { g.alarmMute = true; }], ['RESET', () => g.act('reset')], ['', null], ['', null], ['', null], ['', null], ['', null]] },
      { name: 'KAMERA', draw: q => this._pgCam(q), bottom: [['K1', () => this.camIdx = 0], ['K2', () => this.camIdx = 1], ['K3', () => this.camIdx = 2], ['K4', () => this.camIdx = 3], ['K5', () => this.camIdx = 4], ['', null], ['', null]] },
    ];
  }
  _fov(d) { const c = window.G?.camera; if (!c) return; c.fov = Math.max(50, Math.min(90, c.fov + d)); c.updateProjectionMatrix(); this.game.settings.fov = c.fov; }
  _mfdKey(side, slot) {
    const st = this.mfd[side], pages = this._pages(side), g = this.game;
    const k = +slot.slice(1), row = slot[0];
    if (row === 't') { if (k < pages.length) { st.page = k; this.sound.click(); } return; }
    if (row === 'b') { const b = pages[st.page].bottom?.[k]; if (b && b[1]) { b[1](); this.sound.click(); } return; }
    if (row === 'l') { [() => { g.bright = Math.min(3, g.bright + 1); }, () => { g.bright = Math.max(1, g.bright - 1); }, () => { this.night = !this.night; }, () => { g.alarmMute = true; }][k](); this.sound.click(); return; }
    if (row === 'r') { st.scroll = Math.max(0, (st.scroll || 0) + (k === 0 ? -1 : k === 1 ? 1 : 0)); if (k === 2) st.page = (st.page + 1) % pages.length; if (k === 3) st.page = 0; this.sound.click(); }
  }
  _keyLabel(side, slot) {
    const pages = this._pages(side), st = this.mfd[side], k = +slot.slice(1), row = slot[0];
    if (row === 't') return pages[k] ? 'Sayfa: ' + pages[k].name : 'Boş tuş';
    if (row === 'b') { const b = pages[st.page].bottom?.[k]; return b && b[0] ? pages[st.page].name + ' · ' + b[0] : 'Boş tuş'; }
    if (row === 'l') return ['Parlaklık +', 'Parlaklık −', 'Gece modu', 'Alarm sustur'][k];
    return ['Yukarı kaydır', 'Aşağı kaydır', 'Sonraki sayfa', 'Ana sayfa'][k];
  }
  // ---------- etkileşim ----------
  _hit(e, camera, canvas) {
    const r = canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(p, camera);
    const hits = this.ray.intersectObjects(this.ctl, false);
    return hits.length && hits[0].distance < 2.5 ? hits[0].object : null;
  }
  _tipText(id) {
    const d = this.defs[id]; if (!d) return id;
    if (d.mfd) return `${d.mfd === 'L' ? 'Sol' : 'Sağ'} ekran tuşu – ${this._keyLabel(d.mfd, d.slot)}`;
    let s = d.tip; if (d.state) { try { s += ' — ' + d.state(); } catch (_) { } }
    return s;
  }
  hover(e, camera, canvas) {
    if (this.game?.cam.mode !== 'cab') { this.tip.style.display = 'none'; return; }
    const o = this._hit(e, camera, canvas);
    if (o) { this.tip.style.display = 'block'; this.tip.style.left = e.clientX + 14 + 'px'; this.tip.style.top = e.clientY + 10 + 'px'; this.tip.textContent = this._tipText(o.userData.ctl); canvas.style.cursor = 'pointer'; }
    else { this.tip.style.display = 'none'; canvas.style.cursor = this.dragging ? 'ns-resize' : 'default'; }
    this._hov = o;
  }
  pointerDown(e, camera, canvas) {
    if (this.game?.cam.mode !== 'cab') return;
    const o = this._hit(e, camera, canvas); if (!o) return;
    const id = o.userData.ctl, d = this.defs[id] || {};
    if (id === 'master') { this.dragging = 'master'; this._acc = 0; return; }
    if (d.hold) { this.game.key(d.hold, true); this._held = d; this._press(o, true); }
    else if (d.holdAct) { this.game.act(d.act, true); this._held = d; this._press(o, true); }
  }
  dragMove(dx, dy) { if (this.dragging === 'master') { this._acc += dy; while (this._acc > 22) { this._acc -= 22; this.game.key('KeyS', true); } while (this._acc < -22) { this._acc += 22; this.game.key('KeyW', true); } } }
  dragEnd() {
    this.dragging = null;
    if (this._held) { const d = this._held; if (d.hold) this.game.key(d.hold, false); else if (d.holdAct) this.game.act(d.act, false); this._held = null; }
    if (this._pressed) { this._press(this._pressed, false); }
  }
  wheel(e, camera, canvas) {
    if (this.game?.cam.mode !== 'cab') return false;
    const o = this._hit(e, camera, canvas);
    if (o && o.userData.ctl === 'master') { this.game.key(e.deltaY > 0 ? 'KeyS' : 'KeyW', true); return true; }
    return false;
  }
  _press(o, down) {
    const b = o.userData.base; if (!b) return;
    const ax = o.userData.axis || 'y';
    o.position[ax] = b[ax] - (down ? (ax === 'y' ? 0.004 : 0.003) : 0);
    this._pressed = down ? o : null;
  }
  click(e, camera, canvas) {
    if (this.game?.cam.mode !== 'cab') return;
    const o = this._hit(e, camera, canvas); if (!o) return;
    const id = o.userData.ctl, d = this.defs[id] || {}, g = this.game;
    if (d.hold || d.holdAct || id === 'master') return;
    if (d.mfd) { this._mfdKey(d.mfd, d.slot); this._press(o, true); setTimeout(() => this._press(o, false), 120); return; }
    if (d.confirm) {
      const c = this.covers.find(x => x.name === id);
      if (!c.armed || performance.now() - c.armed > 2500) { c.armed = performance.now(); c.target = 1; g.msg('Kapak açıldı – onay için tekrar bas', 2, 'warn'); this.sound.click(); setTimeout(() => { if (c.armed && performance.now() - c.armed >= 2500) c.target = 0; }, 2600); return; }
      c.armed = 0; c.target = 0;
    }
    if (d.key) g.key(d.key, true); else if (d.act) g.act(d.act, true);
    this._press(o, true); setTimeout(() => this._press(o, false), 130);
    this.hover(e, camera, canvas);
  }
  // ---------- her kare ----------
  update(dt) {
    const g = this.game, d = this.dyn; if (!g || !this.lever) return;
    // kol: P4 (ileri) … EB (geri), pivot etrafında döner
    const k = (g.notch - N0) / 8; // −1..0.5
    this._lk = (this._lk ?? k) + (k - (this._lk ?? k)) * Math.min(1, dt * 16);
    this.lever.rotation.x = this._lk * 0.62;
    // döner anahtarlar
    for (const r of this.rotaries) {
      const v = r.name === 'dir' ? g.dirSel + 1 : r.name === 'head' ? g.headMode : r.name === 'wiper' ? g.wiper : r.name === 'bright' ? g.bright - 1 : r.name === 'vol' ? g.vol : r.name === 'key' ? (g.battery ? 1 : 0) : r.name === 'atp' ? (g.atpOn ? 1 : 0) : 0;
      const tgt = r.n === 2 ? (v ? -0.8 : 0) : -(v - (r.n - 1) / 2) * 0.75;
      r.g.rotation.y += (tgt - r.g.rotation.y) * Math.min(1, dt * 20);
    }
    // kapaklar
    for (const c of this.covers) { c.open += ((c.target || 0) - c.open) * Math.min(1, dt * 10); c.h.rotation.x = c.open * 1.6; }
    // acil fren mantarı
    const ebY = g.ebPressed ? this._ebBase - 0.01 : this._ebBase; this.ebBtn.position.y = ebY; this.ebRim.position.y = ebY + 0.016;
    // lambalar
    const blink = (performance.now() / 380 | 0) % 2, on = g.battery;
    for (const l of this.lamps) {
      let v = g.lampTest && on ? 1 : on ? l.f() : 0;
      if (v === 2) v = blink;
      l.m.emissiveIntensity = l.dim ? (g.lampTest && on ? 1.2 : 0.1) : v ? 1.6 : 0.07;
    }
    // manometre ibreleri
    const needle = (G, val) => { G.v += (val - G.v) * Math.min(1, dt * 5); const a = G.a0 + (G.a1 - G.a0) * Math.min(1, Math.max(0, G.v / G.max)); G.nd.rotation.z = -a - Math.PI / 2; };
    needle(this.gBc, d.brakeCyl); needle(this.gMr, g.mr);
    // ekranlar
    const br = !on ? 0 : (this.night ? 0.45 : 1) * [0, 0.55, 0.8, 1][g.bright];
    for (const s of [this.tcms, this.mfdL.scr, this.mfdR.scr]) s.mesh.material.color.setScalar(br * 1.15);
    this.cctv.pl.material.color.setScalar(br);
    this.cctv.pl.visible = on && this._pages('R')[this.mfd.R.page].name === 'KAMERA';
    this._t -= dt; if (this._t > 0) return; this._t = 0.1;
    if (!on) return;
    this._drawTcms(g, d); this._drawMfd('L'); this._drawMfd('R');
    this._drawSaloon(g, d); this._drawRadioUnit(g);
  }
  // CCTV: sağ MFD kamera sayfası açıkken düşük çözünürlükte sahne render
  renderCCTV(renderer, scene) {
    if (!this.cctv.pl.visible) return;
    if ((this.cctv.k = (this.cctv.k + 1) % 3) !== 0) return;
    const tr = this.train, c = this.cctv.cam, car = tr.cars[this.camIdx === 3 ? Math.min(1, tr.cars.length - 1) : 0];
    const P = [[1.62, 3.05, 10.4, 1.9, 1.2, -30], [-1.62, 3.05, 10.4, -1.9, 1.2, -30], [0.0, 3.1, 8.4, 0, 1.2, -6], [0.0, 3.1, 8.4, 0, 1.2, -6], [0, 3.2, 11.3, 0, 1.0, 80]][this.camIdx];
    const pos = new THREE.Vector3(P[0], P[1], P[2]).applyMatrix4(car.g.matrix), tgt = new THREE.Vector3(P[3], P[4], P[5]).applyMatrix4(car.g.matrix);
    c.position.copy(pos); c.up.set(0, 1, 0); c.lookAt(tgt); c.updateMatrixWorld();
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(this.cctv.rt); renderer.render(scene, c); renderer.setRenderTarget(old);
  }
  // ---------- MFD çizimi ----------
  _drawMfd(side) {
    const s = side === 'L' ? this.mfdL.scr : this.mfdR.scr, q = s.g, st = this.mfd[side], pages = this._pages(side), pg = pages[st.page];
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.fillStyle = '#060b12'; q.fillRect(0, 0, CW, CH);
    // üst sekmeler
    for (let k = 0; k < 7; k++) {
      const x = k * CW / 7, p = pages[k];
      q.fillStyle = k === st.page ? '#1f5fa8' : '#0f1b2a'; q.fillRect(x + 3, 2, CW / 7 - 6, 36);
      if (p) { q.fillStyle = k === st.page ? '#fff' : '#9fb3c8'; q.font = 'bold 21px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(p.name, x + CW / 14, 21); }
    }
    // alt tuş etiketleri
    for (let k = 0; k < 7; k++) {
      const b = pg.bottom?.[k], x = k * CW / 7;
      q.fillStyle = '#0f1b2a'; q.fillRect(x + 3, CH - 38, CW / 7 - 6, 36);
      if (b && b[0]) { q.fillStyle = '#e6edf5'; q.font = 'bold 19px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(b[0], x + CW / 14, CH - 20); }
    }
    // yan etiketler
    q.font = 'bold 17px Arial'; q.textBaseline = 'middle';
    ['☀+', '☀−', 'GECE', 'SUS'].forEach((t, k) => { q.fillStyle = '#7f95a8'; q.textAlign = 'left'; q.fillText(t, 8, 79 + k * 141); });
    ['▲', '▼', 'SAYFA', 'ANA'].forEach((t, k) => { q.fillStyle = '#7f95a8'; q.textAlign = 'right'; q.fillText(t, CW - 8, 79 + k * 141); });
    // içerik alanı: 1024×640 tasarım koordinatı → (102..922 × 42..540)
    q.save(); q.beginPath(); q.rect(86, 42, CW - 172, CH - 84); q.clip();
    q.setTransform(0.816, 0, 0, 0.778, 94, 42);
    q.textBaseline = 'alphabetic';
    pg.draw(q);
    q.restore();
    q.setTransform(1, 0, 0, 1, 0, 0);
    s.t.needsUpdate = true;
  }
  _hdr(q, title, sub) {
    q.fillStyle = '#102236'; q.fillRect(0, 0, 1024, 56);
    q.fillStyle = '#e4007c'; q.beginPath(); q.roundRect(12, 9, 64, 38, 7); q.fill(); q.fillStyle = '#fff'; q.font = 'bold 26px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('M4', 44, 29);
    q.textAlign = 'left'; q.font = 'bold 26px Arial'; q.fillStyle = '#cfe3ff'; q.fillText(title, 90, 29);
    if (sub) { q.font = '20px Arial'; q.fillStyle = '#8fa6bd'; q.fillText(sub, 90 + q.measureText(title).width + 120, 29); }
    q.textAlign = 'right'; q.fillStyle = '#fff'; q.font = 'bold 26px Arial'; q.fillText(this.game.timeStr(), 1010, 29);
    q.textBaseline = 'alphabetic';
  }
  _mark(st) { return st.s + this.game.track.platformLen / 2 - 2; }
  // sürüş ekranı (DMI): hız ibresi + durağa kalan mesafe + fren tavsiyesi + hat şeridi
  _pgDrive(q) {
    const g = this.game, d = this.dyn, tr = g.track, W = 1024, H = 640;
    this._hdr(q, 'SÜRÜŞ', g.ato ? 'ATO AKTİF' : g.atpOn ? 'ATP AKTİF' : 'ATP KESİK');
    const kmh = Math.abs(d.v * 3.6);
    const cx = 250, cy = 300, R = 190, vmax = 100, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = v => a0 + (a1 - a0) * Math.min(1, v / vmax);
    q.lineWidth = 22; q.strokeStyle = '#1b2b3c'; q.beginPath(); q.arc(cx, cy, R, a0, a1); q.stroke();
    q.strokeStyle = '#7a2222'; q.beginPath(); q.arc(cx, cy, R, ang(80), a1); q.stroke();
    q.lineWidth = 3; q.strokeStyle = '#9fb3c8'; q.fillStyle = '#cfe3ff'; q.font = 'bold 24px Arial'; q.textAlign = 'center';
    for (let v = 0; v <= vmax; v += 10) { const a = ang(v), r1 = R - 14, r2 = R + (v % 20 ? 4 : 12); q.beginPath(); q.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); q.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); q.stroke(); if (v % 20 === 0) q.fillText(v, cx + Math.cos(a) * (R - 46), cy + Math.sin(a) * (R - 46) + 8); }
    const na = ang(kmh); q.strokeStyle = kmh > 80 ? '#ff4d3d' : '#ffffff'; q.lineWidth = 9; q.lineCap = 'round'; q.beginPath(); q.moveTo(cx - Math.cos(na) * 24, cy - Math.sin(na) * 24); q.lineTo(cx + Math.cos(na) * (R - 26), cy + Math.sin(na) * (R - 26)); q.stroke(); q.lineCap = 'butt';
    q.fillStyle = '#0d1a28'; q.beginPath(); q.arc(cx, cy, 70, 0, 7); q.fill(); q.strokeStyle = '#3d5770'; q.lineWidth = 3; q.stroke();
    q.fillStyle = '#fff'; q.font = 'bold 64px Arial'; q.fillText(kmh.toFixed(0), cx, cy + 18); q.font = '22px Arial'; q.fillStyle = '#9fb3c8'; q.fillText('km/h', cx, cy + 48);
    const n = g.notchName; q.fillStyle = n === 'EB' ? '#b3121b' : n[0] === 'P' ? '#0a7d3b' : n[0] === 'B' ? '#b06a00' : '#3a4654'; q.beginPath(); q.roundRect(cx - 62, cy + 112, 124, 52, 8); q.fill();
    q.fillStyle = '#fff'; q.font = 'bold 36px Arial'; q.fillText(n, cx, cy + 151);
    const ns = g.nextSt, here = g.currentSt && Math.abs(d.v) < 0.3;
    const st = here ? g.currentSt : ns, dist = st ? this._mark(st) - d.s : null, X = 520;
    q.textAlign = 'left'; q.fillStyle = '#9fb3c8'; q.font = 'bold 26px Arial'; q.fillText(here ? 'İSTASYONDA' : 'DURAĞA KALAN', X, 96);
    q.fillStyle = '#cfe3ff'; q.font = 'bold 34px Arial'; q.fillText(st ? st.name : '—', X, 140);
    if (dist != null) {
      const ad = Math.abs(dist), txt = ad >= 1000 ? (ad / 1000).toFixed(2) + ' km' : ad >= 100 ? ad.toFixed(0) + ' m' : ad.toFixed(1) + ' m';
      const brakeDist = d.v * d.v / (2 * 0.9), warn = !here && dist > 0 && brakeDist > dist - 15;
      q.fillStyle = here ? (ad < 0.5 ? '#3fe08a' : ad < 2 ? '#ffd04d' : '#ff6b5f') : dist < 0 ? '#ff6b5f' : warn ? '#ffb000' : '#ffffff';
      q.font = 'bold 92px Arial'; q.fillText((dist < 0 ? '−' : '') + txt, X, 240);
      q.font = 'bold 26px Arial';
      if (here) q.fillText(ad < 0.5 ? 'DURUŞ: MÜKEMMEL' : dist > 0 ? `DURUŞ: ${ad.toFixed(1)} m GERİDE` : `DURUŞ: ${ad.toFixed(1)} m İLERİDE`, X, 286);
      else if (dist < 0) q.fillText('DURMA NOKTASI GEÇİLDİ', X, 286);
      else if (warn && (performance.now() / 300 | 0) % 2) { q.font = 'bold 30px Arial'; q.fillText('▼ FREN ZAMANI', X, 288); }
      const bx = W - 70, by0 = 84, by1 = 470, f = v => 1 - Math.log10(1 + Math.min(1000, Math.max(0, v))) / 3;
      q.fillStyle = '#16263a'; q.fillRect(bx, by0, 36, by1 - by0);
      q.fillStyle = '#9fb3c8'; q.font = '18px Arial'; q.textAlign = 'right';
      for (const v of [0, 10, 25, 50, 100, 250, 500, 1000]) { const y = by0 + (by1 - by0) * f(v); q.fillRect(bx - 10, y - 1, 8, 2); q.fillText(v, bx - 14, y + 6); }
      const yv = by0 + (by1 - by0) * f(Math.max(0, dist)); q.fillStyle = warn ? '#ffb000' : '#3d8bff'; q.fillRect(bx, yv, 36, by1 - yv);
      if (!here) { const yb = by0 + (by1 - by0) * f(brakeDist); q.fillStyle = '#ff6b5f'; q.fillRect(bx - 4, yb - 2, 44, 4); }
      q.textAlign = 'left';
    }
    // sistem durumu satırı
    q.font = 'bold 20px Arial';
    const chips = [['KAPI', !g.doorsOpen() && !g.doorFault ? '#1f8f4a' : '#b06a00'], ['PARK', g.parkBrake ? '#b3121b' : '#2a3644'], ['ENERJİ', d.ePower ? '#1f5fa8' : '#b3121b'], [`HAVA ${g.mr.toFixed(1)}`, g.mr < 6.5 ? '#b3121b' : '#2a3644'], ['KUM', g.sandHeld ? '#b06a00' : '#2a3644']];
    chips.forEach(([t, c], i) => { q.fillStyle = c; q.beginPath(); q.roundRect(520 + i * 92, 330, 86, 34, 6); q.fill(); q.fillStyle = '#fff'; q.textAlign = 'center'; q.fillText(t, 563 + i * 92, 354); });
    const sts = tr.stations.filter(x => x.depth != null), yL = 560, scale = 0.06, cxp = 380;
    q.fillStyle = '#0d1a28'; q.fillRect(0, 500, W, H - 500);
    q.strokeStyle = '#e4007c'; q.lineWidth = 10; q.beginPath(); q.moveTo(0, yL); q.lineTo(W, yL); q.stroke();
    q.textAlign = 'center';
    for (const x0 of sts) { const x = cxp + (x0.s - d.s) * scale; if (x < -80 || x > W + 80) continue; q.fillStyle = '#fff'; q.strokeStyle = '#e4007c'; q.lineWidth = 4; q.beginPath(); q.arc(x, yL, 10, 0, 7); q.fill(); q.stroke(); q.fillStyle = x0 === ns ? '#ff7ac0' : '#cfe3ff'; q.font = (x0 === ns ? 'bold ' : '') + '20px Arial'; q.fillText(x0.name, x, yL + 40); }
    q.fillStyle = '#ffd04d'; q.beginPath(); q.moveTo(cxp + 14, yL - 18); q.lineTo(cxp - 12, yL - 28); q.lineTo(cxp - 12, yL - 8); q.closePath(); q.fill();
    q.textAlign = 'left'; q.fillStyle = '#9fb3c8'; q.font = '20px Arial'; q.fillText(`km ${(d.s / 1000).toFixed(2)} · Puan ${g.score.total}`, 14, H - 8);
  }
  _pgLine(q) {
    const g = this.game, d = this.dyn, sts = g.track.stations.filter(x => x.depth != null);
    this._hdr(q, 'HAT', 'M4 ' + sts[0].name + ' – ' + sts[sts.length - 1].name);
    const x0 = 120, y0 = 110, dy = Math.min(60, 460 / Math.max(1, sts.length - 1));
    q.strokeStyle = '#e4007c'; q.lineWidth = 12; q.beginPath(); q.moveTo(x0, y0); q.lineTo(x0, y0 + dy * (sts.length - 1)); q.stroke();
    const v = Math.max(8, Math.abs(d.v));
    sts.forEach((s, i) => {
      const y = y0 + i * dy, passed = s.s < d.s - 5;
      q.fillStyle = passed ? '#556' : '#fff'; q.strokeStyle = '#e4007c'; q.lineWidth = 4; q.beginPath(); q.arc(x0, y, 12, 0, 7); q.fill(); q.stroke();
      q.fillStyle = s === g.nextSt ? '#ff7ac0' : passed ? '#6b7c8e' : '#e6edf5'; q.font = (s === g.nextSt ? 'bold ' : '') + '26px Arial'; q.textAlign = 'left'; q.fillText(s.name, x0 + 34, y + 9);
      const dist = this._mark(s) - d.s;
      if (!passed) { q.fillStyle = '#9fb3c8'; q.font = '22px Arial'; q.textAlign = 'right'; q.fillText(`${(dist / 1000).toFixed(2)} km · ~${Math.ceil(dist / (v * 0.75) / 60 + i * 0)} dk`, 980, y + 9); }
    });
    // tren konumu
    let idx = sts.findIndex(s => s.s > d.s); if (idx < 0) idx = sts.length - 1;
    const a = sts[Math.max(0, idx - 1)], b = sts[idx], f = b === a ? 0 : Math.max(0, Math.min(1, (d.s - a.s) / (b.s - a.s)));
    const ty = y0 + (Math.max(0, idx - 1) + f) * dy;
    q.fillStyle = '#ffd04d'; q.beginPath(); q.moveTo(x0 - 40, ty - 14); q.lineTo(x0 - 16, ty); q.lineTo(x0 - 40, ty + 14); q.closePath(); q.fill();
  }
  _pgTrip(q) {
    const g = this.game, d = this.dyn, sc = g.score;
    this._hdr(q, 'SEFER', 'Tren 14 · ' + (this.train.nCars) + ' vagon');
    q.textAlign = 'left'; q.font = 'bold 28px Arial'; q.fillStyle = '#cfe3ff'; q.fillText('Sefer özeti', 40, 110);
    const rows = [['Durak sayısı', sc.stops], ['Toplam puan', sc.total], ['Konfor', sc.comfort.toFixed(0) + ' %'], ['Son duruş', sc.last ? `${sc.last.st} ${sc.last.err >= 0 ? '+' : ''}${sc.last.err.toFixed(2)} m (+${sc.last.pts})` : '—'], ['Yolcu', `${d.load} (%${Math.round(d.loadRatio * 100)})`], ['Kütle', (d.mass / 1000).toFixed(1) + ' t'], ['Kilometre sayacı', (d.odometer / 1000).toFixed(2) + ' km'], ['Motor sıcaklığı', d.motorTemp.toFixed(0) + ' °C'], ['Enerji', (this._kwh = (this._kwh || 0) + Math.max(0, d.power) * 0.1 / 3.6e6).toFixed(2) + ' kWh']];
    rows.forEach(([k, v], i) => { const y = 160 + i * 46; q.fillStyle = i % 2 ? '#0c1724' : '#0f1d2d'; q.fillRect(30, y - 32, 964, 44); q.font = '26px Arial'; q.fillStyle = '#8fa6bd'; q.textAlign = 'left'; q.fillText(k, 50, y); q.fillStyle = '#fff'; q.textAlign = 'right'; q.fillText(String(v), 980, y); });
    if (g.log.length) { q.textAlign = 'left'; q.fillStyle = '#ff9a8a'; q.font = '22px Arial'; q.fillText('Olaylar: ' + g.log.slice(-3).join(' · '), 40, 600); }
  }
  _pgRadio(q) {
    const g = this.game;
    this._hdr(q, 'TELSİZ', 'TETRA');
    q.textAlign = 'left'; q.fillStyle = '#5dff9a'; q.font = 'bold 64px Courier New'; q.fillText(`KANAL ${g.radioCh}`, 40, 150);
    q.font = '26px Arial'; q.fillStyle = '#8fa6bd'; q.fillText(['', 'OKK Ana Hat', 'Depo', 'Bakım', 'Güvenlik', 'İstasyon', 'Acil', 'Test', 'Yedek'][g.radioCh], 40, 196);
    q.fillStyle = '#0f1d2d'; q.fillRect(30, 230, 964, 320);
    q.font = '24px Arial';
    g.radioLog.slice(-6).forEach(([t, m], i) => { q.fillStyle = '#9fb3c8'; q.fillText(t, 50, 270 + i * 48); q.fillStyle = m.startsWith('OKK') ? '#ffd04d' : '#e6edf5'; q.fillText(m.slice(0, 62), 140, 270 + i * 48); });
    if (!g.radioLog.length) { q.fillStyle = '#6b7c8e'; q.fillText('Kayıt yok – ÇAĞRI tuşu veya ahize ile OKK’yı ara', 50, 300); }
  }
  _pgSet(q) {
    const g = this.game, c = window.G?.camera;
    this._hdr(q, 'AYAR');
    const rows = [['Ekran parlaklığı', ['', 'düşük', 'orta', 'yüksek'][g.bright]], ['Gece modu', this.night ? 'AÇIK' : 'KAPALI'], ['Ses', ['%15', '%45', '%80', '%100'][g.vol]], ['Görüş açısı (FOV)', (c ? c.fov.toFixed(0) : '-') + '°'], ['Rastgele arızalar', g.settings.faults === false ? 'KAPALI' : 'AÇIK'], ['ATP', g.atpOn ? 'AKTİF' : 'KESİK'], ['Kabin', g.battery ? 'AKTİF' : 'PASİF']];
    rows.forEach(([k, v], i) => { const y = 130 + i * 62; q.fillStyle = i % 2 ? '#0c1724' : '#0f1d2d'; q.fillRect(30, y - 40, 964, 56); q.font = '28px Arial'; q.fillStyle = '#8fa6bd'; q.textAlign = 'left'; q.fillText(k, 50, y); q.fillStyle = '#fff'; q.textAlign = 'right'; q.fillText(v, 980, y); });
  }
  _carDiagram(q, y0, fill) {
    const nC = this.train.nCars, W = 1024, cw = (W - 80) / nC;
    for (let i = 0; i < nC; i++) {
      const x = 40 + (nC - 1 - i) * cw;
      q.fillStyle = '#1b2733'; q.beginPath(); if (i === 0) { q.moveTo(x + 4, y0); q.lineTo(x + cw - 40, y0); q.quadraticCurveTo(x + cw - 4, y0 + 4, x + cw - 4, y0 + 40); q.lineTo(x + cw - 4, y0 + 70); q.lineTo(x + 4, y0 + 70); q.closePath(); } else q.roundRect(x + 4, y0, cw - 8, 70, 8); q.fill();
      q.strokeStyle = '#4b6075'; q.lineWidth = 2; q.stroke();
      fill(q, i, x + 4, y0, cw - 8);
      q.fillStyle = '#9fb0c0'; q.font = 'bold 20px Arial'; q.textAlign = 'center'; q.fillText(String(i + 1), x + cw / 2, y0 + 108);
    }
  }
  _pgTrain(q) {
    const g = this.game, d = this.dyn, tr = this.train;
    this._hdr(q, 'TREN', `${tr.nCars} vagon · ${tr.livery}`);
    this._carDiagram(q, 130, (q, i, x, y, w) => {
      for (let k = 0; k < 4; k++) { const dx = x + (k + 0.5) * w / 4 - 9; q.fillStyle = tr.doorOpen.L > 0.02 ? '#ffb000' : '#2ecc71'; q.fillRect(dx, y - 12, 18, 9); q.fillStyle = tr.doorOpen.R > 0.02 ? '#ffb000' : '#2ecc71'; q.fillRect(dx, y + 73, 18, 9); }
      if (i % 4 === 1 || i % 4 === 2) { q.strokeStyle = g.pantoUp ? '#ffd23f' : '#666'; q.lineWidth = 3; q.beginPath(); q.moveTo(x + w / 2 - 16, y - 16); q.lineTo(x + w / 2, y - 36); q.lineTo(x + w / 2 + 16, y - 16); q.stroke(); }
      q.fillStyle = d.brakeCyl > 0.3 ? '#e67e22' : '#2c3e50'; q.fillRect(x + 10, y + 26, w - 20, 16);
      q.fillStyle = '#cfe3ff'; q.font = '18px Arial'; q.textAlign = 'center'; q.fillText(`${(g.hvac.temp + i * 0.3).toFixed(1)}°`, x + w / 2, y + 62);
    });
    q.textAlign = 'left'; q.font = '24px Arial';
    const info = [['Hız', (Math.abs(d.v) * 3.6).toFixed(1) + ' km/h'], ['Katener', d.lineV.toFixed(0) + ' V'], ['Akım', d.current.toFixed(0) + ' A'], ['Ana hava', g.mr.toFixed(2) + ' bar'], ['Fren sil.', d.brakeCyl.toFixed(2) + ' bar'], ['Yük', `%${Math.round(d.loadRatio * 100)}`]];
    info.forEach(([k, v], i) => { const x = 40 + (i % 3) * 330, y = 330 + (i / 3 | 0) * 60; q.fillStyle = '#0f1d2d'; q.fillRect(x, y - 36, 310, 50); q.fillStyle = '#8fa6bd'; q.fillText(k, x + 14, y); q.fillStyle = '#fff'; q.textAlign = 'right'; q.fillText(v, x + 296, y); q.textAlign = 'left'; });
    const act = g.faults.filter(f => !f.done); q.font = 'bold 24px Arial'; q.fillStyle = act.length ? '#ff6b5f' : '#3fe08a'; q.fillText(act.length ? '⚠ ' + act.map(f => f.text).join(' · ') : '✓ Tüm sistemler normal', 40, 500);
  }
  _pgDoors(q) {
    const g = this.game, tr = this.train;
    this._hdr(q, 'KAPI', g.doorBypass ? 'BYPASS AKTİF' : '');
    this._carDiagram(q, 200, (q, i, x, y, w) => {
      for (let k = 0; k < 4; k++) {
        const dx = x + (k + 0.5) * w / 4 - 14;
        for (const [sd, yy] of [['L', y - 46], ['R', y + 82]]) {
          const o = tr.doorOpen[sd]; const flt = g.doorFault && i === 1 && k === 2;
          q.fillStyle = flt ? ((performance.now() / 300 | 0) % 2 ? '#ff2a2a' : '#5a0a0e') : o > 0.98 ? '#ffb000' : o > 0.02 ? '#ffe08a' : '#2ecc71';
          q.fillRect(dx, yy, 28, 34); q.fillStyle = '#081018'; q.fillRect(dx + 13, yy, 2, 34);
        }
      }
    });
    q.font = '24px Arial'; q.fillStyle = '#9fb3c8'; q.textAlign = 'left';
    q.fillText('Üst sıra: SOL kapılar · Alt sıra: SAĞ kapılar', 40, 150);
    q.fillText('Yeşil: kapalı-kilitli · Sarı: açık · Kırmızı: arıza', 40, 420);
    q.fillStyle = g.doorsOpen() ? '#ffb000' : '#3fe08a'; q.font = 'bold 30px Arial'; q.fillText(g.doorsOpen() ? 'KAPILAR AÇIK – çekiş kilitli' : 'TÜM KAPILAR KAPALI', 40, 480);
  }
  _pgBrake(q) {
    const g = this.game, d = this.dyn;
    this._hdr(q, 'FREN', g.parkBrake ? 'PARK FRENİ ÇEKİLİ' : '');
    const bar = (x, label, v, max, col, unit) => { const h = 300, y0 = 470; q.fillStyle = '#16263a'; q.fillRect(x, y0 - h, 90, h); q.fillStyle = col; q.fillRect(x, y0 - h * Math.min(1, v / max), 90, h * Math.min(1, v / max)); q.fillStyle = '#e6edf5'; q.font = 'bold 26px Arial'; q.textAlign = 'center'; q.fillText(v.toFixed(1) + unit, x + 45, y0 + 40); q.font = '20px Arial'; q.fillStyle = '#8fa6bd'; q.fillText(label, x + 45, y0 - h - 14); };
    bar(80, 'Fren sil.', d.brakeCyl, 6, '#e67e22', ' bar');
    bar(230, 'Ana hava', g.mr, 12, g.mr < 6.5 ? '#ff4d3d' : '#3d8bff', ' bar');
    bar(380, 'Elektrikli fr.', Math.max(0, -d.power / 1e6), 3, '#9b59b6', ' MW');
    q.textAlign = 'left'; q.font = '26px Arial';
    const rows = [['Kompresör', g.comp ? 'ÇALIŞIYOR' : g.compFail ? 'ARIZA' : 'BEKLEMEDE'], ['Park freni', g.parkBrake ? 'ÇEKİLİ' : 'BIRAKILMIŞ'], ['Kumlama', g.sandHeld ? 'AKTİF' : 'kapalı'], ['Kayma koruma', d.slip > 0.3 ? 'DEVREDE' : 'normal'], ['Yapışma μ', (d.adhesion * (d.sanding ? 1.55 : 1)).toFixed(2)], ['Acil fren', d.eb ? 'UYGULANDI' : 'serbest']];
    rows.forEach(([k, v], i) => { const y = 150 + i * 56; q.fillStyle = '#8fa6bd'; q.fillText(k, 560, y); q.fillStyle = /ARIZA|UYGULANDI|ÇEKİLİ|DEVREDE/.test(v) ? '#ffb000' : '#fff'; q.textAlign = 'right'; q.fillText(v, 990, y); q.textAlign = 'left'; });
  }
  _pgPower(q) {
    const g = this.game, d = this.dyn;
    this._hdr(q, 'ENERJİ');
    q.strokeStyle = '#3d5770'; q.lineWidth = 6; q.beginPath(); q.moveTo(60, 120); q.lineTo(960, 120); q.stroke();
    q.fillStyle = d.lineV > 1000 ? '#ffd23f' : '#666'; q.font = 'bold 26px Arial'; q.textAlign = 'left'; q.fillText(`Katener ${d.lineV.toFixed(0)} V DC`, 60, 100);
    const node = (x, label, on) => { q.fillStyle = on ? '#1f8f4a' : '#5a1a1a'; q.beginPath(); q.roundRect(x - 80, 180, 160, 70, 10); q.fill(); q.fillStyle = '#fff'; q.font = 'bold 22px Arial'; q.textAlign = 'center'; q.fillText(label, x, 222); };
    node(160, g.pantoUp ? 'PANTO ↑' : 'PANTO ↓', g.pantoUp); node(400, g.hscb ? 'HSCB KAPALI' : 'HSCB AÇIK', g.hscb); node(640, 'İNVERTÖR', d.ePower); node(870, 'MOTORLAR', d.ePower && g.tracFactor === 1);
    q.strokeStyle = '#3d5770'; for (const x of [240, 480, 720]) { q.beginPath(); q.moveTo(x, 215); q.lineTo(x + 70, 215); q.stroke(); }
    q.textAlign = 'left'; q.font = '26px Arial';
    const rows = [['Güç', (d.power / 1e6).toFixed(2) + ' MW'], ['Akım', d.current.toFixed(0) + ' A'], ['Geri kazanım', d.power < 0 ? 'AKTİF' : '—'], ['Çekiş kapasitesi', Math.round(g.tracFactor * 100) + ' %'], ['Akü', g.battery ? '110 V – şarjda' : 'KAPALI'], ['Motor sıcaklığı', d.motorTemp.toFixed(0) + ' °C']];
    rows.forEach(([k, v], i) => { const x = 60 + (i % 2) * 480, y = 330 + (i / 2 | 0) * 64; q.fillStyle = '#0f1d2d'; q.fillRect(x - 16, y - 40, 450, 56); q.fillStyle = '#8fa6bd'; q.fillText(k, x, y); q.fillStyle = '#fff'; q.textAlign = 'right'; q.fillText(v, x + 420, y); q.textAlign = 'left'; });
  }
  _pgHvac(q) {
    const g = this.game, H = g.hvac;
    this._hdr(q, 'KLİMA', H.on ? 'AÇIK' : 'KAPALI');
    q.textAlign = 'center'; q.fillStyle = '#fff'; q.font = 'bold 120px Arial'; q.fillText(H.temp.toFixed(1) + '°', 300, 300);
    q.font = '28px Arial'; q.fillStyle = '#8fa6bd'; q.fillText('salon sıcaklığı', 300, 350);
    q.fillStyle = '#3d8bff'; q.font = 'bold 80px Arial'; q.fillText(H.set.toFixed(1) + '°', 760, 290); q.font = '28px Arial'; q.fillStyle = '#8fa6bd'; q.fillText('ayar', 760, 340);
    const flt = g.faults.find(f => f.code === 'HVAC' && !f.done);
    q.font = 'bold 28px Arial'; q.fillStyle = flt ? '#ff6b5f' : H.on ? '#3fe08a' : '#ffb000'; q.fillText(flt ? '⚠ V2 klima arızası – AÇ/KAPA ile yeniden başlat' : H.on ? 'Otomatik – fan kademe 2' : 'Klima kapalı', 512, 450);
  }
  _pgFault(q) {
    const g = this.game;
    this._hdr(q, 'ARIZA', `${g.faults.filter(f => !f.done).length} aktif`);
    if (!g.faults.length) { q.fillStyle = '#3fe08a'; q.font = 'bold 34px Arial'; q.textAlign = 'center'; q.fillText('✓ Arıza kaydı yok', 512, 300); return; }
    q.textAlign = 'left';
    g.faults.slice(0, 8).forEach((f, i) => {
      const y = 110 + i * 64; q.fillStyle = f.done ? '#0f1d2d' : f.sev > 2 ? '#4a1014' : '#3a2a08'; q.fillRect(30, y - 38, 964, 56);
      q.font = 'bold 24px Arial'; q.fillStyle = f.done ? '#6b7c8e' : '#fff'; q.fillText(`${f.t}  ${f.text}`, 46, y - 6);
      q.font = '19px Arial'; q.fillStyle = f.done ? '#56677a' : '#ffd04d'; q.fillText(f.done ? 'giderildi' : f.help, 46, y + 14);
      q.textAlign = 'right'; q.font = 'bold 22px Arial'; q.fillStyle = f.sev > 2 ? '#ff6b5f' : '#ffb000'; q.fillText(['', 'BİLGİ', 'UYARI', 'KRİTİK'][f.sev], 980, y); q.textAlign = 'left';
    });
  }
  _pgCam(q) {
    const names = ['K1 · SOL DIŞ (peron)', 'K2 · SAĞ DIŞ', 'K3 · SALON V1', 'K4 · SALON V2', 'K5 · ÖN KAMERA'];
    q.fillStyle = '#000'; q.fillRect(0, 0, 1024, 640);
    q.fillStyle = '#ffd04d'; q.font = 'bold 26px Arial'; q.textAlign = 'left'; q.fillText('● REC  ' + names[this.camIdx], 20, 36);
    q.textAlign = 'right'; q.fillStyle = '#fff'; q.fillText(this.game.timeStr(), 1004, 36);
  }
  _drawTcms(g, d) {
    const s = this.tcms, q = s.g;
    q.setTransform(s.w / 768, 0, 0, s.h / 470, 0, 0); const W = 768, H = 470;
    q.fillStyle = '#05080c'; q.fillRect(0, 0, W, H);
    q.fillStyle = '#0e2134'; q.fillRect(0, 0, W, 44); q.fillStyle = '#9fd3ff'; q.font = 'bold 22px Arial'; q.textAlign = 'left'; q.textBaseline = 'alphabetic'; q.fillText('TCMS · CAF M4', 12, 29);
    q.textAlign = 'right'; q.fillStyle = '#fff'; q.fillText(g.timeStr(), W - 12, 29);
    const cx = 170, cy = 245, R = 135, kmh = Math.abs(d.v * 3.6), vmax = 100, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    q.lineWidth = 16; q.strokeStyle = '#1c2a38'; q.beginPath(); q.arc(cx, cy, R, a0, a1); q.stroke();
    q.strokeStyle = kmh > 80 ? '#ff5a3c' : '#2ecc71'; q.beginPath(); q.arc(cx, cy, R, a0, a0 + (a1 - a0) * Math.min(1, kmh / vmax)); q.stroke();
    q.fillStyle = '#9fb0c0'; q.font = '16px Arial'; q.textAlign = 'center';
    for (let v = 0; v <= vmax; v += 20) { const a = a0 + (a1 - a0) * v / vmax; q.fillText(v, cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34) + 6); }
    q.fillStyle = '#fff'; q.font = 'bold 64px Arial'; q.fillText(kmh.toFixed(0), cx, cy + 18); q.font = '18px Arial'; q.fillStyle = '#9fb0c0'; q.fillText('km/h', cx, cy + 46);
    const n = g.notchName; q.fillStyle = n === 'EB' ? '#b3121b' : n[0] === 'P' ? '#0a7d3b' : n[0] === 'B' ? '#b06a00' : '#333'; q.fillRect(cx - 50, cy + 66, 100, 40);
    q.fillStyle = '#fff'; q.font = 'bold 28px Arial'; q.fillText(n, cx, cy + 96);
    q.textAlign = 'left'; q.font = '19px Consolas, monospace';
    const row = (k, v, y, col = '#fff') => { q.fillStyle = '#7f95a8'; q.fillText(k, 345, y); q.fillStyle = col; q.textAlign = 'right'; q.fillText(v, W - 14, y); q.textAlign = 'left'; };
    row('Katener', d.lineV.toFixed(0) + ' V', 80, d.lineV < 1000 ? '#ff5050' : '#fff');
    row('Akım', d.current.toFixed(0) + ' A', 106, d.current < 0 ? '#c38fff' : '#fff');
    row('İvme', d.a.toFixed(2) + ' m/s²', 132);
    row('Fren sil.', d.brakeCyl.toFixed(1) + ' bar', 158);
    row('Ana hava', g.mr.toFixed(1) + ' bar', 184, g.mr < 6.5 ? '#ff5050' : '#fff');
    row('Yön', g.dirSel === 1 ? 'İLERİ' : g.dirSel === 0 ? 'NÖTR' : 'GERİ', 210);
    row('Panto/HSCB', (g.pantoUp ? 'YUKARI' : 'AŞAĞI') + '/' + (g.hscb ? 'KAPALI' : 'AÇIK'), 236, g.pantoUp && g.hscb ? '#2ecc71' : '#ffcc33');
    row('Yük', `${d.load} (%${Math.round(d.loadRatio * 100)})`, 262);
    row('Salon', g.hvac.temp.toFixed(1) + ' °C', 288);
    const ns = g.nextSt; row('Sonraki', ns ? ns.name : '-', 314, '#9fd3ff');
    if (ns) row('Mesafe', Math.max(0, this._mark(ns) - d.s).toFixed(0) + ' m', 340);
    const al_ = [];
    if (d.slip > 0.3) al_.push('KAYMA'); if (g.ebPressed || n === 'EB') al_.push('ACİL FREN'); if (!d.ePower) al_.push('ENERJİ YOK'); if (g.doorsOpen()) al_.push('KAPI AÇIK'); if (d.derailed) al_.push('RAYDAN ÇIKMA'); if (g.parkBrake) al_.push('PARK FRENİ'); if (g.atpTrip) al_.push('ATP'); for (const f of g.faults) if (!f.done) al_.push(f.code);
    if (al_.length) { q.fillStyle = (performance.now() / 500 | 0) % 2 ? '#b3121b' : '#5a0a0e'; q.fillRect(0, H - 40, W, 40); q.fillStyle = '#fff'; q.font = 'bold 20px Arial'; q.fillText('⚠ ' + al_.join(' · '), 12, H - 13); }
    else { q.fillStyle = '#0f2a1a'; q.fillRect(0, H - 40, W, 40); q.fillStyle = '#3fe08a'; q.font = 'bold 20px Arial'; q.fillText('✓ SİSTEM NORMAL', 12, H - 13); }
    s.t.needsUpdate = true;
  }
  _drawRadioUnit(g) {
    const q = this._radioCanvas.getContext('2d'); q.fillStyle = '#0a1410'; q.fillRect(0, 0, 256, 64); q.fillStyle = '#5dff9a'; q.font = 'bold 26px Courier New'; q.fillText(`TETRA  KNL ${g.radioCh}`, 10, 42); this._radioTex.needsUpdate = true;
  }
  _drawSaloon(g, d) {
    const ns = g.nextSt; const tick = (performance.now() / 4000 | 0) % 2;
    for (const sc of this.train.screens) {
      const q = sc.canvas.getContext('2d'), W = 512, H = 160;
      q.fillStyle = '#f5f6f7'; q.fillRect(0, 0, W, H); q.fillStyle = '#e1176f'; q.fillRect(0, 0, W, 38);
      q.fillStyle = '#fff'; q.font = 'bold 22px Arial'; q.textAlign = 'left'; q.fillText('M4', 12, 27); q.textAlign = 'right'; q.fillText(g.timeStr().slice(0, 5), W - 12, 27);
      q.fillStyle = '#222'; q.textAlign = 'center';
      if (ns) { q.font = '20px Arial'; q.fillText(tick ? 'Next station' : (Math.abs(d.v) < 0.5 && g.currentSt === ns ? 'İstasyon' : 'Gelecek istasyon'), W / 2, 72); q.font = 'bold 40px Arial'; q.fillStyle = '#e1176f'; q.fillText(ns.name, W / 2, 120); }
      q.fillStyle = g.doorsOpen() ? '#1fa64a' : '#aaa'; q.font = '16px Arial'; q.fillText(g.doorsOpen() ? 'Kapılar sol taraftan açılacaktır · Doors open on the left' : '', W / 2, 150);
      sc.tex.needsUpdate = true;
    }
  }
}
