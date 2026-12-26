// Kokpit: Alstom Citadis (İstanbul T1) sürücü konsolu – tools/ref/ref_8.jpg'ye göre:
//  açık gri saran konsol; solda kolçaklı joystick (ana kumanda), en solda koyu yan pod (LCD, düğmeler, anahtar);
//  ortada koyu üst panel: kare analog gösterge, beyaz halkalı yön anahtarı, kırmızı/turuncu düğmeler, çerçeve tuşlu MFD,
//  geniş kamera monitörü (canlı ayna-kamera görüntüsü); sağda aşağı eğimli koyu kanat: renkli yuvarlak düğme ızgarası,
//  küçük eğik durum ekranı, beyaz döner anahtar, sarı yakalı kırmızı acil mantar; sağ duvarda spiral kablolu ahize + bardaklık.
//  Diz boşluğunda zil pedalı. Tüm kumandalar işlevli (ipucu, ışık, basma animasyonu).
import * as THREE from 'three';
import * as T from '../tex.js';
import { Cab } from '../cab.js';
import { NOTCHES } from '../game.js';
import { roundedBox, coil } from '../geo.js';
import { TRAM, noseRing } from './tram.js';
import { mergeGeometries as mergeGeos } from 'three/addons/utils/BufferGeometryUtils.js';

const N0 = 8, F = TRAM.F, FL = F + 0.2; // kabin tabanı
const T1COL = '#0a62b0';
function plasticTex() { return T.memo('tcPlastic', () => { const c = T.canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256); const im = g.getImageData(0, 0, 256, 256), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); return T.toTex(c, { repeat: [4, 4] }); }); }
function carpetTex() { return T.memo('tcCarpet', () => { const c = T.canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#26292d'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 7000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(70,74,80,0.6)' : 'rgba(10,10,12,0.6)'; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1 + Math.random() * 2); } return T.toTex(c, { repeat: [3, 3] }); }); }

export class TramCab extends Cab {
  // ---------- kumanda tanımları ----------
  _defs() {
    const g = () => this.game, tr = this.train;
    const doorLamp = s => () => { const o = tr.doorOpen[s]; return o > 0.02 && o < 0.98 ? 2 : o >= 0.98 ? 1 : 0; };
    const onoff = v => v ? 'AÇIK' : 'KAPALI';
    this.defs = {
      master: { tip: 'Ana kumanda joystick – ileri İVME, geri FREN, tam geri ACİL + ray freni (W/S · sürükle · tekerlek)', state: () => g().notchName },
      dir: { tip: 'Yön anahtarı GERİ / 0 / İLERİ (R)', key: 'KeyR', state: () => ['GERİ', 'NÖTR', 'İLERİ'][g().dirSel + 1] },
      key: { tip: 'Kabin anahtarı – kabini aktif et / akü', act: 'key', state: () => g().battery ? 'AKTİF' : 'PASİF' },
      eb: { tip: 'ACİL FREN mantarı (Backspace) – manyetik ray freni dahil; kilitlenir, RESET ile bırak', key: 'Backspace', lamp: () => g().ebPressed ? 1 : 0, state: () => g().ebPressed ? 'BASILI' : 'serbest' },
      bell: { tip: 'Zil / gong (H · basılı tut) – yaya ve araçları uyar', hold: 'KeyH' },
      bellPedal: { tip: 'Zil pedalı (ayak) – basılı tut (H)', hold: 'KeyH' },
      horn: { tip: 'Elektronik korna (J · basılı tut)', hold: 'KeyJ' },
      doorL: { tip: 'SOL kapıları serbest bırak / aç (A) – ada peron', key: 'KeyA', lamp: doorLamp('L') },
      doorR: { tip: 'SAĞ kapıları serbest bırak / aç (D) – yan peron', key: 'KeyD', lamp: doorLamp('R') },
      doorC: { tip: 'Kapıları kapat – ikaz + kapanma (C)', key: 'KeyC', lamp: () => g().closing > 0 ? 2 : (!g().doorsOpen() ? 1 : 0) },
      chime: { tip: 'Kapı ikaz sesi', act: 'chime' },
      pa: { tip: 'Anons: sonraki durak (M)', key: 'KeyM', lamp: () => this.sound.annPlaying ? 1 : 0 },
      intercom: { tip: 'Yolcu interkomu', act: 'intercom', lamp: () => g().intercom ? 1 : 0, state: () => onoff(g().intercom) },
      ptt: { tip: 'Telsiz BAS-KONUŞ (OKK çağrı)', act: 'ptt' },
      cabl: { tip: 'Kabin lambası (K)', key: 'KeyK', lamp: () => g().cabLightOn ? 1 : 0, state: () => onoff(g().cabLightOn) },
      salon: { tip: 'Salon aydınlatması', act: 'salon', lamp: () => g().salonOn ? 1 : 0, state: () => onoff(g().salonOn) },
      dest: { tip: 'Hedef tabelası seç', act: 'dest', state: () => g().destList[g().destIdx] },
      hvac: { tip: 'Salon kliması aç/kapa', act: 'hvac', lamp: () => g().faults.some(f => f.code === 'HVAC' && !f.done) ? 2 : g().hvac.on ? 1 : 0, state: () => `${onoff(g().hvac.on)} · ${g().hvac.temp.toFixed(1)} °C` },
      sand: { tip: 'Kumlama (Z · basılı tut) – ıslak/karlı rayda yapışma', act: 'sand', holdAct: true, lamp: () => g().sandHeld ? 1 : 0 },
      tb: { tip: 'Manyetik ray freni (U · basılı tut) – yapışmadan bağımsız', act: 'tb', holdAct: true, lamp: () => g().tbOn ? 1 : 0 },
      washer: { tip: 'Cam yıkama (basılı tut)', act: 'washer', holdAct: true, lamp: () => g().washer ? 1 : 0 },
      wiper: { tip: 'Silecek: 0 / 1 / 2 (I)', key: 'KeyI', lamp: () => g().wiper ? 1 : 0, state: () => ['KAPALI', 'YAVAŞ', 'HIZLI'][g().wiper] },
      park: { tip: 'Park freni (F)', act: 'park', lamp: () => g().parkBrake ? 1 : 0, state: () => g().parkBrake ? 'ÇEKİLİ' : 'bırakılmış' },
      lamptest: { tip: 'Lamba testi (basılı tut)', act: 'lamptest', holdAct: true },
      ready: { tip: 'Hazır lambası: kabin aktif, enerji var, kapılar kilitli' },
      reset: { tip: 'RESET – acil fren / arıza sıfırla (V)', act: 'reset', lamp: () => (g().ebPressed || g().faults.some(f => !f.done && f.reset)) ? 2 : 0 },
      panto: { tip: 'Pantograf yukarı/aşağı (P)', key: 'KeyP', lamp: () => g().pantoUp ? 1 : 0, state: () => g().pantoUp ? 'YUKARI' : 'AŞAĞI' },
      hscb: { tip: 'Ana şalter (B)', key: 'KeyB', lamp: () => g().hscb ? 1 : 0, state: () => g().hscb ? 'KAPALI (enerji var)' : 'AÇIK' },
      bypass: { tip: 'Kapı kilidi BYPASS (dikkat!)', act: 'bypass', lamp: () => g().doorBypass ? 2 : 0, state: () => onoff(g().doorBypass) },
      mute: { tip: 'Alarm sustur / onayla', act: 'mute', lamp: () => g().faults.some(f => !f.done) && !g().alarmMute ? 2 : 0 },
      radioUp: { tip: 'Telsiz kanal +', act: 'radioUp', state: () => 'Kanal ' + g().radioCh },
      radioDn: { tip: 'Telsiz kanal −', act: 'radioDn', state: () => 'Kanal ' + g().radioCh },
      head: { tip: 'Far seçici: KAPALI / KISA / UZUN (L)', key: 'KeyL', state: () => ['KAPALI', 'KISA', 'UZUN'][g().headMode] },
      bright: { tip: 'Ekran parlaklığı', act: 'bright', state: () => ['', 'düşük', 'orta', 'yüksek'][g().bright] },
      vol: { tip: 'Ses seviyesi', act: 'vol', state: () => ['%15', '%45', '%80', '%100'][g().vol] },
      hazard: { tip: 'Dörtlü flaşör (Y)', act: 'hazard', lamp: () => g().hazard ? 2 : 0, state: () => onoff(g().hazard) },
      indL: { tip: 'Sol sinyal (,)', act: 'indL', lamp: () => g().ind < 0 ? 2 : 0 },
      indR: { tip: 'Sağ sinyal (.)', act: 'indR', lamp: () => g().ind > 0 ? 2 : 0 },
      mheat: { tip: 'Ayna-kamera ısıtma (buğu/kar)', act: 'mheat', lamp: () => g().mheat ? 1 : 0, state: () => onoff(g().mheat) },
      blind: { tip: 'Güneşlik perdesi indir / kaldır', act: 'blind', lamp: () => g().blind ? 1 : 0, state: () => g().blind ? 'İNİK' : 'TOPLU' },
      camSel: { tip: 'Kamera monitörü: sonraki kamera', act: 'camSel', state: () => this._camName() },
      camAuto: { tip: 'Kamera otomatik (kapı açılınca peron tarafı)', act: 'camAuto', lamp: () => this.camAuto ? 1 : 0, state: () => this.camAuto ? 'OTOMATİK' : 'MANUEL' },
      cut: { tip: 'ACİL ENERJİ KESME (kapaklı – onay için iki kez)', act: 'cut', confirm: true },
      evac: { tip: 'ACİL TAHLİYE (kapaklı – onay için iki kez · G)', act: 'evac', confirm: true },
      gauge: { tip: 'Analog hız göstergesi (km/h)' },
      monitor: { tip: 'Kamera monitörü – tıkla: sonraki kamera', act: 'camSel', state: () => this._camName() },
      handset: { tip: 'Telsiz ahizesi – kaldır & konuş (OKK)', act: 'ptt' },
      cup: { tip: 'Bardaklık' },
      eng: { tip: 'Mühendis paneli (X)', key: 'KeyX', lamp: () => g().settings.eng ? 1 : 0 },
    };
  }
  _camName() { return ['K1 · SOL AYNA', 'K2 · SAĞ AYNA', 'K3 · SALON', 'K4 · ARKA'][this.camIdx]; }
  // ---------- yapı ----------
  _build() {
    const tr = this.train, car = tr.cabCar, root = new THREE.Group(); root.name = 'tramcab'; car.g.add(root); this.root = root;
    this.camAuto = true; this.camIdx = 0; this.mfd = { L: { page: 0 } };
    const Mu = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.12, emissive: c, emissiveIntensity: 0.08, ...o });
    const _mc = new Map(); const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!_mc.has(k)) _mc.set(k, Mu(c, o)); return _mc.get(k); };
    const shell = new THREE.MeshStandardMaterial({ map: plasticTex(), color: 0xc9ccce, roughness: 0.5, metalness: 0.03, emissive: 0x505356, emissiveIntensity: 0.3 });
    const panel = new THREE.MeshStandardMaterial({ map: plasticTex(), color: 0x1e2126, roughness: 0.42, metalness: 0.1, emissive: 0x0a0b0d, emissiveIntensity: 0.6 });
    const wingM = new THREE.MeshStandardMaterial({ map: plasticTex(), color: 0x2a2f37, roughness: 0.38, metalness: 0.12, emissive: 0x0e1014, emissiveIntensity: 0.6 });
    const black = M(0x0b0b0c, { roughness: 0.35 }), chrome = M(0xcfd4d8, { metalness: 0.9, roughness: 0.22, emissiveIntensity: 0.02 }), rubber = M(0x1d1f22, { roughness: 0.85 });
    const white = M(0xeeeeec, { roughness: 0.3, emissiveIntensity: 0.15 });
    this.mats = { shell, panel, wingM };
    const add = (par, geo, mat, x, y, z, name) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); par.add(me); if (name) { me.userData.ctl = name; this.ctl.push(me); } return me; };
    // panel grubu: yerel x = sürücünün sağı, z = sürücüye doğru, y = yüzey normali; yaw: sürücüye dönüş, tilt: öne eğim
    const mkPanel = (x, y, z, yaw, tilt, w, d, mat, th = 0.03, r = 0.012) => {
      const g = new THREE.Group(); g.rotation.order = 'YXZ'; g.position.set(x, y, z); g.rotation.set(tilt, Math.PI + yaw, 0); root.add(g);
      if (mat) add(g, roundedBox(w, th, d, r), mat, 0, -th / 2, 0);
      return g;
    };
    // etiket/gravür tuvali (panel yüzeyine)
    const labels = (par, w, d, ppm = 1700, bg = null) => {
      const W = Math.round(w * ppm), H = Math.round(d * ppm), c = T.canvas(W, H), q = c.getContext('2d');
      if (bg) { q.fillStyle = bg; q.fillRect(0, 0, W, H); }
      const U = x => (x + w / 2) / w * W, V = z => (z + d / 2) / d * H;
      const lab = (t, x, z, size = 15, col = '#dfe4ea', bold = true) => { q.fillStyle = col; q.font = `${bold ? 'bold ' : ''}${size}px Arial`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, U(x), V(z)); };
      const box = (x0, z0, x1, z1, col = 'rgba(220,225,235,0.25)') => { q.strokeStyle = col; q.lineWidth = 2; q.beginPath(); q.roundRect(U(x0), V(z0), U(x1) - U(x0), V(z1) - V(z0), 8); q.stroke(); };
      const fin = (y = 0.0007, emi = 0.18) => { const t = T.toTex(c); const pl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.6, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: emi, depthWrite: !!bg })); pl.rotation.x = -Math.PI / 2; pl.position.y = y; par.add(pl); return pl; };
      return { q, U, V, lab, box, fin };
    };
    // ekran yüzü (panel içinde): X sağ, Y yukarı (uzak kenar), Z normal
    const face = (par, x, z, lift = 0) => { const f = new THREE.Group(); f.position.set(x, lift, z); f.rotation.x = -Math.PI / 2; par.add(f); return f; };
    // ---- buton / döner / kapaklı ----
    const G = {
      ring: new THREE.TorusGeometry(0.0145, 0.0028, 8, 26).rotateX(Math.PI / 2), hous: new THREE.CylinderGeometry(0.014, 0.014, 0.007, 22),
      cap: new THREE.CylinderGeometry(0.0112, 0.0116, 0.009, 22), capS: new THREE.CylinderGeometry(0.0085, 0.009, 0.008, 18), ringS: new THREE.TorusGeometry(0.011, 0.0024, 6, 22).rotateX(Math.PI / 2),
    };
    const btn = (par, x, z, col, name, label, S, small = false) => {
      add(par, small ? G.ringS : G.ring, chrome, x, 0.004, z); add(par, G.hous, black, x, 0.0035, z);
      const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.28, metalness: 0.05, emissive: col, emissiveIntensity: 0.1 });
      const cap = add(par, small ? G.capS : G.cap, mat, x, 0.0105, z, name); cap.userData.base = cap.position.clone(); cap.userData.axis = 'y';
      this.lamps.push(this.defs[name]?.lamp ? { m: mat, f: this.defs[name].lamp, col } : { m: mat, f: () => 0, col, dim: true });
      if (label && S) S.lab(label, x, z + (small ? 0.02 : 0.025), 11);
      return cap;
    };
    const rotary = (par, x, z, name, labels_, S, n = 3, whiteRing = false) => {
      if (whiteRing) { add(par, new THREE.CylinderGeometry(0.024, 0.026, 0.012, 28), white, x, 0.006, z); add(par, new THREE.CylinderGeometry(0.016, 0.016, 0.013, 22), black, x, 0.0068, z); }
      else add(par, new THREE.CylinderGeometry(0.019, 0.021, 0.007, 24), chrome, x, 0.0035, z);
      const k = new THREE.Group(); k.position.set(x, whiteRing ? 0.013 : 0.007, z); par.add(k);
      const knob = add(k, new THREE.CylinderGeometry(0.011, 0.013, 0.014, 18), whiteRing ? M(0x2a2a2a) : white, 0, 0.007, 0, name);
      const bar = add(k, roundedBox(0.007, 0.01, 0.03, 0.003), whiteRing ? M(0x3a3a3a, { metalness: 0.6 }) : white, 0, 0.017, 0, name);
      add(k, new THREE.BoxGeometry(0.0025, 0.002, 0.01), M(0xff5a3c, { emissiveIntensity: 0.6 }), 0, 0.0225, -0.009);
      this.rotaries.push({ g: k, name, n });
      if (S && labels_) labels_.forEach((l, i) => { const a = (i - (n - 1) / 2) * 0.75; S.lab(l, x + Math.sin(a) * 0.036, z - Math.cos(a) * 0.036, 10, '#c9d2dc'); });
      return k;
    };
    const covered = (par, x, z, name, label, S) => {
      add(par, roundedBox(0.044, 0.01, 0.044, 0.006), M(0xb3121b), x, 0.005, z);
      add(par, new THREE.CylinderGeometry(0.011, 0.011, 0.009, 16), M(0xe01b24, { emissiveIntensity: 0.2 }), x, 0.014, z);
      const hinge = new THREE.Group(); hinge.position.set(x, 0.012, z - 0.023); par.add(hinge);
      const cov = new THREE.Mesh(roundedBox(0.05, 0.026, 0.05, 0.007), new THREE.MeshStandardMaterial({ color: 0xff3a30, transparent: true, opacity: 0.42, roughness: 0.08, emissive: 0x400000 })); cov.position.set(0, 0.011, 0.024); hinge.add(cov);
      cov.userData.ctl = name; this.ctl.push(cov); this.covers.push({ h: hinge, name, open: 0 });
      if (S) S.lab(label, x, z + 0.036, 10, '#ff8a80');
    };
    const lamp = (par, x, z, col, f, name, r = 0.005) => {
      const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.06, roughness: 0.25 });
      add(par, new THREE.CylinderGeometry(r + 0.002, r + 0.002, 0.004, 14), chrome, x, 0.002, z);
      add(par, new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), m, x, 0.003, z, name);
      this.lamps.push({ m, f, col });
    };

    // ================= ALT GÖVDE (açık gri kabuk) =================
    const zN = car.L / 2 - 1.15;
    // konsol üst kapağı (cam dibine kadar, burun planını izler)
    { const y = 1.16;
      const sh = new THREE.Shape(); const ring = noseRing(y, 0.05); const zb = 3.42 - zN; sh.moveTo(ring[0][0], zb); for (const [x, z] of ring) if (z > zb) sh.lineTo(x, z); sh.lineTo(ring[ring.length - 1][0], zb); sh.closePath();
      const tg = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }); tg.rotateX(Math.PI / 2); tg.translate(0, y, zN); add(root, tg, shell, 0, 0, 0);
      // defroster ızgarası
      for (let k = 0; k < 18; k++) add(root, new THREE.BoxGeometry(0.05, 0.004, 0.012), black, -0.85 + k * 0.1, y + 0.002, 3.93);
      // ön duvar (kapak ile taban arası) – diz boşluğu arkası
      add(root, roundedBox(2.36, y - FL, 0.04, 0.01), shell, 0, (y + FL) / 2, 3.62);
    }
    // üst panel altı raf (gri, koyu panelin oturduğu)
    add(root, roundedBox(0.76, 0.12, 0.6, 0.04, 3), shell, -0.04, 1.2, 3.27);
    { const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.74, 16), shell); lip.rotation.z = Math.PI / 2; lip.position.set(-0.04, 1.232, 2.985); root.add(lip); }
    // diz boşluğu: tavan + arka duvar + yan duvarlar, zil pedalı
    add(root, new THREE.BoxGeometry(0.64, 0.02, 0.62), M(0x9da2a6, { roughness: 0.6 }), -0.01, 1.135, 3.28);
    add(root, new THREE.BoxGeometry(0.64, 1.135 - FL, 0.02), M(0xb4b8bb, { roughness: 0.6, emissiveIntensity: 0.15 }), -0.01, (1.135 + FL) / 2, 3.58);
    { const fr = add(root, roundedBox(0.5, 0.12, 0.34, 0.02), shell, -0.01, FL + 0.06, 3.38); const top = add(root, new THREE.BoxGeometry(0.42, 0.012, 0.26), M(0x2a2c2f, { roughness: 0.8 }), -0.01, FL + 0.125, 3.37);
      top.rotation.x = -0.25; // ayak dayama
      const ped = new THREE.Group(); ped.position.set(0.14, FL + 0.135, 3.32); root.add(ped); const pm = add(ped, roundedBox(0.09, 0.016, 0.16, 0.006), M(0x34373a, { metalness: 0.6, roughness: 0.4 }), 0, 0.008, 0, 'bellPedal'); pm.rotation.x = -0.3; this.pedal = ped;
      for (let k = 0; k < 5; k++) add(ped, new THREE.BoxGeometry(0.08, 0.003, 0.006), rubber, 0, 0.018 + k * 0.004, -0.06 + k * 0.03).rotation.x = -0.3; }
    // sağ kanat altı gövde (kanat yönünde)
    { const pg = new THREE.Group(); pg.position.set(-0.62, 0, 3.08); pg.rotation.y = Math.PI - 0.5; root.add(pg);
      add(pg, roundedBox(0.5, 1.17 - FL, 0.44, 0.05, 3), shell, 0, (1.17 + FL) / 2, 0);
      add(pg, new THREE.BoxGeometry(0.46, 0.015, 0.004), M(0x6d7277), 0, 0.82, 0.222); }
    // sol joystick konsolu
    add(root, roundedBox(0.34, 1.19 - FL, 1.12, 0.05, 3), shell, 0.47, (1.19 + FL) / 2, 2.88);
    const lt = mkPanel(0.47, 1.19, 2.88, 0, 0.0, 0.32, 1.1, null);
    { const S = labels(lt, 0.32, 1.1, 900);
      S.q.fillStyle = 'rgba(40,44,50,0.25)'; S.q.fillRect(S.U(-0.15), S.V(-0.5), S.U(0.15) - S.U(-0.15), S.V(0.5) - S.V(-0.5));
      // sarı-siyah uyarı etiketi
      for (let k = 0; k < 6; k++) { S.q.fillStyle = k % 2 ? '#111' : '#f2c21a'; S.q.fillRect(S.U(-0.15 + k * 0.012), S.V(-0.52), 11, 20); }
      S.lab('İVME', 0.05, -0.32, 22, '#2b2f35'); S.lab('FREN', 0.05, -0.12, 22, '#2b2f35'); S.fin(0.0012, 0.08); }
    // kolçak (siyah ped)
    { const ar = add(root, roundedBox(0.13, 0.06, 0.42, 0.025, 3), M(0x16181b, { roughness: 0.75 }), 0.49, 1.235, 2.6); ar.rotation.y = -0.12; ar.rotation.x = 0.06; }
    // joystick (ana kumanda): körük + çubuk + tutamak + üst buton
    { const base = new THREE.Group(); base.position.set(0.44, 1.19, 3.1); root.add(base);
      add(base, new THREE.CylinderGeometry(0.045, 0.05, 0.012, 24), black, 0, 0.006, 0);
      add(base, new THREE.BoxGeometry(0.012, 0.004, 0.16), M(0x050505), 0, 0.013, 0); // kılavuz yarığı
      const lever = new THREE.Group(); lever.position.y = 0.01; base.add(lever); this.lever = lever;
      const boot = add(lever, new THREE.CylinderGeometry(0.02, 0.04, 0.05, 16), rubber, 0, 0.025, 0);
      const sh = add(lever, new THREE.CylinderGeometry(0.009, 0.01, 0.08, 10), chrome, 0, 0.085, 0, 'master');
      const grip = add(lever, new THREE.CylinderGeometry(0.019, 0.022, 0.11, 18), M(0x141516, { roughness: 0.6 }), 0, 0.17, 0.005, 'master'); grip.rotation.x = 0.12;
      const top = add(lever, new THREE.SphereGeometry(0.024, 18, 10), M(0x141516, { roughness: 0.55 }), 0, 0.232, 0.012, 'master'); top.scale.set(1, 0.75, 1.1);
      const hb = add(lever, new THREE.CylinderGeometry(0.008, 0.008, 0.008, 14), M(0xe6e6e6, { emissiveIntensity: 0.2 }), 0, 0.25, 0.018, 'horn'); hb.rotation.x = 0.4;
      boot.userData.ctl = 'master'; this.ctl.push(boot);
      // konum etiketleri (yanında)
      const S = labels(mkPanel(0.44 - 0.07, 1.192, 3.1, 0, 0, 0.06, 0.2, null), 0.06, 0.2, 1700);
      NOTCHES.forEach((t, i) => { const zz = -(i - N0) / 8 * 0.16; const col = t === 'EB' ? '#ff5a4f' : t[0] === 'P' ? '#44d07e' : t === 'N' ? '#fff' : '#ffb84d'; if (i % 2 === 0 || t === 'N' || t === 'EB') S.lab(t, 0, zz, 13, col); });
      S.fin(0.0008, 0.2); }
    // en sol yan pod (koyu, sürücüye dönük) + kaidesi
    { const pg = new THREE.Group(); pg.position.set(0.86, 0, 2.98); pg.rotation.y = Math.PI + 0.95; root.add(pg); add(pg, roundedBox(0.34, 1.16 - FL, 0.26, 0.05, 3), shell, 0, (1.16 + FL) / 2, 0.01); }
    const pod = mkPanel(0.86, 1.25, 2.98, 0.95, 0.72, 0.36, 0.26, panel, 0.04, 0.02);
    { const S = labels(pod, 0.36, 0.26, 1700);
      btn(pod, -0.13, -0.075, 0x2c6fd1, 'ptt', 'TELSİZ', S); btn(pod, -0.07, -0.075, 0xe8e8e8, 'radioDn', 'KNL −', S); btn(pod, -0.01, -0.075, 0xe8e8e8, 'radioUp', 'KNL +', S);
      btn(pod, -0.13, 0.015, 0xf29a1a, 'bypass', 'BYPASS', S); btn(pod, -0.07, 0.015, 0xe8e8e8, 'eng', 'PANEL', S);
      rotary(pod, 0.0, 0.02, 'vol', ['0', '1', '2', '3'], S, 4); S.lab('SES', 0.0, 0.065, 10);
      rotary(pod, 0.1, 0.035, 'key', ['0', 'I'], S, 2, true); S.lab('KABİN', 0.1, 0.085, 10);
      covered(pod, -0.11, 0.085, 'cut', 'ENERJİ KES', S); covered(pod, -0.03, 0.085, 'evac', 'TAHLİYE', S);
      S.box(-0.165, -0.115, 0.025, 0.04); S.fin();
      // küçük LCD (telsiz)
      const lf = face(pod, 0.09, -0.065, 0.002);
      const c = T.canvas(256, 104), tex = T.toTex(c, { mip: false }); this._podLcd = { c, tex };
      add(lf, roundedBox(0.125, 0.056, 0.008, 0.004), black, 0, 0, 0.002);
      add(lf, new THREE.PlaneGeometry(0.11, 0.045), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, 0.0065); }

    // ================= ÜST KOYU PANEL (orta) =================
    const hood = mkPanel(0.05, 1.40, 3.30, 0, 1.05, 0.98, 0.30, panel, 0.035, 0.03);
    this.hood = hood;
    // arka gövde (panelin arkası, koyu kapak)
    add(root, roundedBox(1.0, 0.34, 0.3, 0.08, 3), panel, 0.05, 1.37, 3.53);
    { const S = labels(hood, 0.98, 0.30, 1500);
      lamp(hood, -0.455, -0.125, 0x2ee66b, () => this.game.battery && this.dyn.ePower ? 1 : 0, 'ready', 0.0045);
      // kare analog hız göstergesi
      { const gf = face(hood, -0.37, -0.055, 0.0);
        add(gf, roundedBox(0.084, 0.084, 0.03, 0.008), black, 0, 0, 0.01);
        const c = T.canvas(256, 256), q = c.getContext('2d'); q.fillStyle = '#111'; q.fillRect(0, 0, 256, 256); q.fillStyle = '#f2f2ee'; q.beginPath(); q.arc(128, 128, 112, 0, 7); q.fill();
        const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, A = v => a0 + (a1 - a0) * v / 80; q.strokeStyle = '#111'; q.fillStyle = '#111';
        for (let v = 0; v <= 80; v += 5) { const a = A(v), r1 = v % 10 ? 98 : 88; q.lineWidth = v % 10 ? 2 : 4; q.beginPath(); q.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); q.lineTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106); q.stroke(); if (v % 20 === 0) { q.font = 'bold 24px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(v, 128 + Math.cos(a) * 68, 128 + Math.sin(a) * 68); } }
        q.strokeStyle = '#c4122f'; q.lineWidth = 7; q.beginPath(); q.arc(128, 128, 100, A(70), A(80)); q.stroke(); q.font = 'bold 18px Arial'; q.fillText('km/h', 128, 176);
        add(gf, new THREE.CircleGeometry(0.036, 32), new THREE.MeshStandardMaterial({ map: T.toTex(c), roughness: 0.4, emissive: 0xffffff, emissiveMap: T.toTex(c), emissiveIntensity: 0.3 }), 0, 0, 0.0255, 'gauge');
        const nd = new THREE.Group(); nd.position.z = 0.027; gf.add(nd);
        add(nd, new THREE.BoxGeometry(0.0022, 0.03, 0.001), M(0xd01818, { emissiveIntensity: 0.4 }), 0, 0.011, 0); add(nd, new THREE.CircleGeometry(0.0035, 12), M(0x111111), 0, 0, 0.0007);
        add(gf, new THREE.PlaneGeometry(0.078, 0.078), new THREE.MeshStandardMaterial({ color: 0, transparent: true, opacity: 0.15, roughness: 0.05, metalness: 1 }), 0, 0, 0.029);
        this.gSpd = { nd, max: 80, a0, a1, v: 0 }; }
      btn(hood, -0.275, -0.085, 0x8d9297, 'lamptest', 'L.TEST', S, true);
      lamp(hood, -0.275, -0.025, 0xffa21a, () => this.dyn.slip > 0.3 ? 2 : 0, 'lSlip');
      this.defs.lSlip = { tip: 'Kayma/patinaj lambası' };
      btn(hood, -0.445, 0.07, 0xd2141f, 'park', 'PARK', S); btn(hood, -0.39, 0.07, 0xf29a1a, 'horn', 'KORNA', S);
      this.dirKnob = rotary(hood, -0.31, 0.065, 'dir', ['G', '0', 'İ'], S, 3, true); S.lab('YÖN', -0.31, 0.118, 10);
      // MFD üstü etiket şeridi
      S.q.fillStyle = '#d9dde2'; S.q.fillRect(S.U(-0.12), S.V(-0.142), S.U(-0.04) - S.U(-0.12), 13); S.q.fillStyle = '#222'; S.q.font = 'bold 10px Arial'; S.q.textAlign = 'center'; S.q.fillText('TCMS · MPU', S.U(-0.08), S.V(-0.142) + 7);
      S.fin(0.0008, 0.18);
      // MFD (çerçeve tuşlu) – küçültülmüş
      const mf = face(hood, -0.085, 0.005, 0.0); mf.scale.setScalar(0.7);
      this.mfdL = this._mfd(mf, 'L', black, M);
      add(mf, roundedBox(0.4, 0.27, 0.01, 0.012), M(0x101215, { roughness: 0.5 }), 0, 0.004, 0.0);
      // kamera monitörü (canlı)
      const mon = face(hood, 0.255, 0.0, 0.0); mon.rotation.x = -Math.PI / 2 + 0.12;
      add(mon, roundedBox(0.3, 0.2, 0.032, 0.012), black, 0, 0, 0.016, 'monitor');
      const rt = new THREE.WebGLRenderTarget(480, 300, { samples: 0 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
      const pl = add(mon, new THREE.PlaneGeometry(0.272, 0.17), new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false }), 0, 0.004, 0.0325, 'monitor');
      const ov = T.canvas(512, 320), ovt = T.toTex(ov, { mip: false }); this._monOv = { c: ov, tex: ovt };
      add(mon, new THREE.PlaneGeometry(0.272, 0.17), new THREE.MeshBasicMaterial({ map: ovt, transparent: true, toneMapped: false, depthWrite: false }), 0, 0.004, 0.0332);
      add(mon, new THREE.PlaneGeometry(0.272, 0.17), new THREE.MeshStandardMaterial({ color: 0, transparent: true, opacity: 0.1, roughness: 0.04, metalness: 1, depthWrite: false }), 0, 0.004, 0.0336);
      this.cctv = { rt, pl, cam: new THREE.PerspectiveCamera(62, 480 / 300, 0.08, 260), k: 0 }; }

    // ================= SAĞ KANAT (eğimli koyu masa) =================
    const wing = mkPanel(-0.62, 1.25, 3.08, -0.5, 0.3, 0.5, 0.44, wingM, 0.035, 0.03);
    { const S = labels(wing, 0.5, 0.44, 1600);
      const cols = [-0.205, -0.15, -0.095, -0.04, 0.015], rows = [-0.165, -0.09, -0.015, 0.06];
      const grid = [
        [['doorL', 0xf2f2f2, 'SOL KAPI'], ['doorC', 0xf2f2f2, 'KAPAT'], ['pa', 0x2c6fd1, 'ANONS'], ['doorR', 0xf2f2f2, 'SAĞ KAPI'], ['chime', 0xd2141f, 'İKAZ']],
        [['salon', 0xf2f2f2, 'SALON'], ['intercom', 0x2c6fd1, 'İNTERKOM'], ['sand', 0xf29a1a, 'KUM'], ['cabl', 0xf2f2f2, 'KABİN'], ['hazard', 0xd2141f, 'DÖRTLÜ']],
        [['indL', 0xf2c21a, '◄ SİNYAL'], ['bell', 0xf2c21a, 'ZİL'], ['tb', 0xf29a1a, 'RAY FR.'], ['indR', 0xf2c21a, 'SİNYAL ►'], ['mute', 0xf2f2f2, 'SUSTUR']],
        [['wiper', 0xf2f2f2, 'SİLECEK'], ['washer', 0x2c6fd1, 'YIKAMA'], ['hvac', 0xf2f2f2, 'KLİMA'], ['dest', 0xf2f2f2, 'HEDEF'], ['reset', 0xf2c21a, 'RESET']],
      ];
      grid.forEach((r, i) => r.forEach((b, j) => b && btn(wing, cols[j], rows[i], b[1], b[0], b[2], S)));
      const near = [['panto', 0xf2c21a, 'PANTO'], ['hscb', 0xf2f2f2, 'ŞALTER'], ['mheat', 0xf29a1a, 'AYNA ISI'], ['blind', 0xf2f2f2, 'GÜNEŞLİK']];
      near.forEach((b, j) => btn(wing, cols[j], 0.15, b[1], b[0], b[2], S));
      btn(wing, 0.085, -0.02, 0x2c6fd1, 'camSel', 'KAMERA', S); btn(wing, 0.085, 0.055, 0xf2f2f2, 'camAuto', 'OTO', S);
      rotary(wing, 0.175, 0.04, 'head', ['0', 'K', 'U'], S, 3); S.lab('FAR', 0.175, 0.088, 10);
      S.box(-0.235, -0.205, 0.045, 0.115); S.box(-0.235, 0.12, 0.045, 0.2);
      // sarı yakalı acil mantar
      add(wing, new THREE.CylinderGeometry(0.03, 0.032, 0.008, 26), M(0xf2c21a, { emissiveIntensity: 0.15 }), 0.175, 0.004, 0.16);
      add(wing, new THREE.CylinderGeometry(0.011, 0.011, 0.022, 12), M(0x8a8a8a, { metalness: 0.8 }), 0.175, 0.015, 0.16);
      const mush = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0xd2141f, roughness: 0.3, emissive: 0xd2141f, emissiveIntensity: 0.2 }));
      mush.scale.y = 0.8; mush.position.set(0.175, 0.016, 0.16); wing.add(mush); mush.userData.ctl = 'eb'; this.ctl.push(mush); this.ebBtn = mush; this._ebBase = mush.position.y;
      const rim = add(wing, new THREE.CylinderGeometry(0.023, 0.023, 0.007, 24), mush.material, 0.175, 0.03, 0.16, 'eb'); this.ebRim = rim;
      S.lab('ACİL', 0.175, 0.2, 11, '#ff6b5f');
      S.fin();
      // küçük eğik durum ekranı (kanadın uzak sağında)
      const sb = new THREE.Group(); sb.position.set(0.15, 0.0, -0.14); sb.rotation.x = 0.85; wing.add(sb);
      add(sb, roundedBox(0.19, 0.05, 0.13, 0.015), wingM, 0, 0.02, 0);
      const sf = face(sb, 0, 0, 0.046);
      add(sf, roundedBox(0.15, 0.1, 0.008, 0.006), black, 0, 0, 0.002);
      const c = T.canvas(320, 200), tex = T.toTex(c, { mip: false }); this._stat = { c, tex };
      add(sf, new THREE.PlaneGeometry(0.135, 0.084), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, 0.0065); }

    // ================= SAĞ DUVAR: ahize + bardaklık =================
    { const hg = new THREE.Group(); hg.position.set(-1.12, 1.36, 2.78); hg.rotation.y = -Math.PI / 2 + 0.5; root.add(hg);
      add(hg, roundedBox(0.09, 0.23, 0.04, 0.012), M(0x2a2d31), 0, 0, 0);
      const hs = add(hg, roundedBox(0.055, 0.21, 0.04, 0.018, 3), M(0x141517, { roughness: 0.5 }), 0, 0.0, 0.035, 'handset');
      for (const y of [0.085, -0.085]) add(hg, roundedBox(0.062, 0.05, 0.05, 0.02, 3), hs.material, 0, y, 0.04, 'handset');
      add(hg, roundedBox(0.012, 0.028, 0.006, 0.002), M(0x3a3d41), 0.03, 0.02, 0.058);
      const cg = coil([0, -0.12, 0.03], [0.02, -0.5, 0.06], 22, 0.011, 0.0028, 0.05); hg.add(new THREE.Mesh(cg, M(0x0d0d0e)));
      const cup = new THREE.Group(); cup.position.set(-1.1, 1.0, 2.56); cup.rotation.y = -Math.PI / 2 + 0.3; root.add(cup);
      add(cup, roundedBox(0.12, 0.09, 0.22, 0.02), M(0xd3d6d8, { roughness: 0.5 }), 0, 0, 0, 'cup');
      for (const z of [-0.05, 0.05]) add(cup, new THREE.CylinderGeometry(0.038, 0.038, 0.004, 20), M(0x1c1e21), 0, 0.044, z);
      // sağ duvar alt kaplama
      add(root, roundedBox(0.06, 0.6, 0.9, 0.02), shell, -1.21, FL + 0.3, 2.55); add(root, roundedBox(0.06, 0.6, 0.9, 0.02), shell, 1.21, FL + 0.3, 2.55); }
    // ================= güneşlik perdesi =================
    { const bz = 3.62, by = 2.62;
      const hs = add(root, new THREE.CylinderGeometry(0.03, 0.03, 1.3, 14), M(0x3a3d41), 0, by, bz, 'blind'); hs.rotation.z = Math.PI / 2;
      const bl = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1), new THREE.MeshStandardMaterial({ color: 0x141618, transparent: true, opacity: 0.72, roughness: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      bl.geometry.translate(0, -0.5, 0); bl.position.set(0, by - 0.03, bz + 0.02); bl.rotation.x = -0.24; bl.scale.y = 0.001; root.add(bl); this.blindM = bl; this._blind = 0; }
    // kabin zemini halısı
    { const cp = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), new THREE.MeshStandardMaterial({ map: carpetTex(), roughness: 0.95 })); cp.rotation.x = -Math.PI / 2; cp.position.set(0, FL + 0.003, 2.65); root.add(cp); }
    // dış sinyal lambaları (burun yanları)
    this.blinkers = [];
    for (const sx of [1, -1]) { const m = new THREE.MeshBasicMaterial({ color: 0x3a2400 }); const b = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), m); b.position.set(sx * (TRAM.W + 0.008), 0.86, zN + 0.1); b.rotation.y = sx * Math.PI / 2; car.g.add(b); this.blinkers.push({ m, side: sx > 0 ? -1 : 1 }); }
    // sabit parçaları birleştir: kumanda ve hareketliler hariç
    root.updateMatrixWorld(true);
    const keep = new Set([...this.ctl, this.lever, this.pedal, this.gSpd.nd, this.blindM, this.mfdL.scr.mesh, ...this.rotaries.map(r => r.g), ...this.covers.map(c => c.h)]);
    mergeKeep(root, o => keep.has(o) || (o.isMesh && (this.lamps.some(l => l.m === o.material) || o.material.map?.isRenderTargetTexture || o.material.map === this._monOv.tex || o.material.map === this._stat.tex || o.material.map === this._podLcd.tex)));
  }
  // ---------- MFD sayfaları ----------
  _pages(side) {
    const g = this.game;
    return [
      { name: 'SÜRÜŞ', draw: q => this._pgDriveT1(q), bottom: [['ZİL', () => { g.act('bell', true); setTimeout(() => g.act('bell', false), 600); }], ['KUM', () => { g.act('sand', true); setTimeout(() => g.act('sand', false), 1500); }], ['RESET', () => g.act('reset')], ['DÖRTLÜ', () => g.act('hazard')], ['', null], ['GECE', () => { this.night = !this.night; }], ['ANONS', () => g.key('KeyM', true)]] },
      { name: 'HAT', draw: q => this._pgLineT1(q), bottom: [] },
      { name: 'SEFER', draw: q => this._pgTrip(q), bottom: [] },
      { name: 'KAPI', draw: q => this._pgDoorsT1(q), bottom: [['SOL AÇ', () => g.key('KeyA', true)], ['SAĞ AÇ', () => g.key('KeyD', true)], ['KAPAT', () => g.key('KeyC', true)], ['İKAZ', () => g.act('chime')], ['BYPASS', () => g.act('bypass')], ['', null], ['', null]] },
      { name: 'ENERJİ', draw: q => this._pgPower(q), bottom: [['PANTO', () => g.key('KeyP', true)], ['ŞALTER', () => g.key('KeyB', true)], ['', null], ['', null], ['', null], ['', null], ['', null]] },
      { name: 'KLİMA', draw: q => this._pgHvac(q), bottom: [['AÇ/KAPA', () => g.act('hvac')], ['− 0.5°', () => g.act('hvacDn')], ['+ 0.5°', () => g.act('hvacUp')], ['SALON', () => g.act('salon')], ['', null], ['', null], ['', null]] },
      { name: 'ARIZA', draw: q => this._pgFault(q), bottom: [['ONAY', () => { g.alarmMute = true; }], ['RESET', () => g.act('reset')], ['', null], ['', null], ['', null], ['', null], ['', null]] },
    ];
  }
  _hdr(q, title, sub) {
    q.fillStyle = '#102236'; q.fillRect(0, 0, 1024, 56);
    q.fillStyle = T1COL; q.beginPath(); q.roundRect(12, 9, 64, 38, 7); q.fill(); q.fillStyle = '#fff'; q.font = 'bold 26px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('T1', 44, 29);
    q.textAlign = 'left'; q.font = 'bold 26px Arial'; q.fillStyle = '#cfe3ff'; q.fillText(title, 90, 29);
    if (sub) { q.font = '20px Arial'; q.fillStyle = '#8fa6bd'; q.fillText(sub, 90 + q.measureText(title).width + 110, 29); }
    q.textAlign = 'right'; q.fillStyle = '#fff'; q.font = 'bold 26px Arial'; q.fillText(this.game.timeStr(), 1010, 29);
    q.textBaseline = 'alphabetic';
  }
  _pgDriveT1(q) {
    const g = this.game, d = this.dyn, tr = g.track, w = g.world, W = 1024, H = 640;
    const lim = w.limitAt(d.s), nl = w.nextLimit(d.s, 200);
    this._hdr(q, 'SÜRÜŞ', `Hız sınırı ${lim} km/h`);
    const kmh = Math.abs(d.v * 3.6);
    const cx = 250, cy = 300, R = 190, vmax = 80, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = v => a0 + (a1 - a0) * Math.min(1, v / vmax);
    q.lineWidth = 22; q.strokeStyle = '#1b2b3c'; q.beginPath(); q.arc(cx, cy, R, a0, a1); q.stroke();
    q.strokeStyle = '#7a2222'; q.beginPath(); q.arc(cx, cy, R, ang(lim), a1); q.stroke();
    q.lineWidth = 3; q.strokeStyle = '#9fb3c8'; q.fillStyle = '#cfe3ff'; q.font = 'bold 24px Arial'; q.textAlign = 'center';
    for (let v = 0; v <= vmax; v += 10) { const a = ang(v), r1 = R - 14, r2 = R + (v % 20 ? 4 : 12); q.beginPath(); q.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); q.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); q.stroke(); if (v % 20 === 0) q.fillText(v, cx + Math.cos(a) * (R - 46), cy + Math.sin(a) * (R - 46) + 8); }
    // sınır işareti
    { const a = ang(lim); q.fillStyle = '#ffcc33'; q.beginPath(); q.moveTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18)); q.lineTo(cx + Math.cos(a + 0.06) * (R + 34), cy + Math.sin(a + 0.06) * (R + 34)); q.lineTo(cx + Math.cos(a - 0.06) * (R + 34), cy + Math.sin(a - 0.06) * (R + 34)); q.closePath(); q.fill(); }
    const over = kmh > lim + 2;
    const na = ang(kmh); q.strokeStyle = over ? '#ff4d3d' : '#ffffff'; q.lineWidth = 9; q.lineCap = 'round'; q.beginPath(); q.moveTo(cx - Math.cos(na) * 24, cy - Math.sin(na) * 24); q.lineTo(cx + Math.cos(na) * (R - 26), cy + Math.sin(na) * (R - 26)); q.stroke(); q.lineCap = 'butt';
    q.fillStyle = '#0d1a28'; q.beginPath(); q.arc(cx, cy, 70, 0, 7); q.fill(); q.strokeStyle = '#3d5770'; q.lineWidth = 3; q.stroke();
    q.fillStyle = over ? '#ff6b5f' : '#fff'; q.font = 'bold 64px Arial'; q.fillText(kmh.toFixed(0), cx, cy + 18); q.font = '22px Arial'; q.fillStyle = '#9fb3c8'; q.fillText('km/h', cx, cy + 48);
    const n = g.notchName; q.fillStyle = n === 'EB' ? '#b3121b' : n[0] === 'P' ? '#0a7d3b' : n[0] === 'B' ? '#b06a00' : '#3a4654'; q.beginPath(); q.roundRect(cx - 62, cy + 112, 124, 52, 8); q.fill();
    q.fillStyle = '#fff'; q.font = 'bold 36px Arial'; q.fillText(n, cx, cy + 151);
    // hız levhası (beyaz daire) + sonraki
    const sign = (x, y, v, r, dim) => { q.fillStyle = dim ? '#c9ced4' : '#fff'; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); q.strokeStyle = '#111'; q.lineWidth = r * 0.12; q.stroke(); q.fillStyle = '#111'; q.font = `bold ${r * 0.9}px Arial`; q.textAlign = 'center'; q.fillText(v, x, y + r * 0.32); };
    sign(560, 120, lim, 46); if (nl) { sign(680, 120, nl.v, 30, true); q.fillStyle = '#9fb3c8'; q.font = '22px Arial'; q.fillText(nl.at.toFixed(0) + ' m', 680, 178); }
    // durak mesafesi
    const ns = g.nextSt, here = g.currentSt && Math.abs(d.v) < 0.3;
    const st = here ? g.currentSt : ns, dist = st ? this._mark(st) - d.s : null, X = 760;
    q.textAlign = 'left'; q.fillStyle = '#9fb3c8'; q.font = 'bold 22px Arial'; q.fillText(here ? 'DURAKTA' : 'DURAĞA', X, 96);
    q.fillStyle = '#cfe3ff'; q.font = 'bold 26px Arial'; q.fillText(st ? st.name : '—', X, 128);
    if (dist != null) { const ad = Math.abs(dist), txt = ad >= 1000 ? (ad / 1000).toFixed(2) + ' km' : ad >= 100 ? ad.toFixed(0) + ' m' : ad.toFixed(1) + ' m'; const bd = d.v * d.v / (2 * 0.9), warn = !here && dist > 0 && bd > dist - 12; q.fillStyle = here ? (ad < 0.6 ? '#3fe08a' : '#ffd04d') : dist < 0 ? '#ff6b5f' : warn ? '#ffb000' : '#fff'; q.font = 'bold 56px Arial'; q.fillText((dist < 0 ? '−' : '') + txt, X, 190); if (warn && (performance.now() / 300 | 0) % 2) { q.font = 'bold 24px Arial'; q.fillText('▼ FREN', X, 222); } }
    // sinyal durumu (önümüzdeki geçit)
    const sig = g.nextSignal?.(); q.font = 'bold 22px Arial'; q.fillStyle = '#9fb3c8'; q.textAlign = 'left'; q.fillText('SİNYAL', 520, 262);
    if (sig) { const dd = sig.at - d.s; q.fillStyle = '#0c1118'; q.beginPath(); q.roundRect(520, 278, 70, 96, 10); q.fill(); q.fillStyle = '#f4f4f4';
      if (sig.state === 'stop') q.fillRect(532, 320, 46, 12); else if (sig.state === 'warn') { q.beginPath(); q.moveTo(555, 296); q.lineTo(578, 342); q.lineTo(532, 342); q.closePath(); q.fill(); } else q.fillRect(549, 296, 12, 66);
      q.fillStyle = '#fff'; q.font = 'bold 34px Arial'; q.fillText(dd.toFixed(0) + ' m', 606, 330); q.font = '22px Arial'; q.fillStyle = sig.state === 'stop' ? '#ff6b5f' : '#3fe08a'; q.fillText(sig.state === 'stop' ? 'DUR' : sig.state === 'warn' ? 'DİKKAT' : 'GEÇ', 606, 362); }
    else { q.fillStyle = '#6b7c8e'; q.font = '22px Arial'; q.fillText('—', 530, 320); }
    // yapışma + hava
    const mu = d.adhesion * (d.sanding ? 1.55 : 1);
    q.fillStyle = '#9fb3c8'; q.font = 'bold 22px Arial'; q.fillText('RAY', 780, 262); q.fillStyle = mu < 0.12 ? '#ff6b5f' : mu < 0.2 ? '#ffb000' : '#3fe08a'; q.font = 'bold 30px Arial'; q.fillText(mu < 0.12 ? 'KAYGAN' : mu < 0.2 ? 'ISLAK' : 'KURU', 780, 300); q.font = '22px Arial'; q.fillStyle = '#cfe3ff'; q.fillText('μ ' + mu.toFixed(2), 780, 332);
    q.font = 'bold 20px Arial';
    const chips = [['KAPI', !g.doorsOpen() && !g.doorFault ? '#1f8f4a' : '#b06a00'], ['PARK', g.parkBrake ? '#b3121b' : '#2a3644'], ['ENERJİ', d.ePower ? '#1f5fa8' : '#b3121b'], ['RAY FR', g.tbOn ? '#b06a00' : '#2a3644'], ['KUM', g.sandHeld ? '#b06a00' : '#2a3644']];
    chips.forEach(([t, c], i) => { q.fillStyle = c; q.beginPath(); q.roundRect(520 + i * 98, 400, 92, 34, 6); q.fill(); q.fillStyle = '#fff'; q.textAlign = 'center'; q.fillText(t, 566 + i * 98, 424); });
    // hat şeridi
    const sts = tr.stations, yL = 560, scale = 0.25, cxp = 380;
    q.fillStyle = '#0d1a28'; q.fillRect(0, 500, W, H - 500);
    q.strokeStyle = T1COL; q.lineWidth = 10; q.beginPath(); q.moveTo(0, yL); q.lineTo(W, yL); q.stroke();
    for (const sg of w.signals) { const x = cxp + (sg.at - d.s) * scale; if (x < 0 || x > W) continue; q.fillStyle = sg.state === 'stop' ? '#ff5a4f' : '#3fe08a'; q.fillRect(x - 3, yL - 26, 6, 18); }
    q.textAlign = 'center';
    for (const x0 of sts) { const x = cxp + (x0.s - d.s) * scale; if (x < -80 || x > W + 80) continue; q.fillStyle = '#fff'; q.strokeStyle = T1COL; q.lineWidth = 4; q.beginPath(); q.arc(x, yL, 10, 0, 7); q.fill(); q.stroke(); q.fillStyle = x0 === ns ? '#7fc4ff' : '#cfe3ff'; q.font = (x0 === ns ? 'bold ' : '') + '20px Arial'; q.fillText(x0.name, x, yL + 40); }
    q.fillStyle = '#ffd04d'; q.beginPath(); q.moveTo(cxp + 14, yL - 18); q.lineTo(cxp - 12, yL - 28); q.lineTo(cxp - 12, yL - 8); q.closePath(); q.fill();
    q.textAlign = 'left'; q.fillStyle = '#9fb3c8'; q.font = '20px Arial'; q.fillText(`km ${(d.s / 1000).toFixed(2)} · Puan ${g.score.total}`, 14, H - 8);
  }
  _pgLineT1(q) {
    const g = this.game, d = this.dyn, sts = g.track.stations;
    this._hdr(q, 'HAT', 'T1 Kabataş – Bağcılar (Sirkeci kesimi)');
    const x0 = 120, y0 = 110, dy = Math.min(80, 440 / Math.max(1, sts.length - 1));
    q.strokeStyle = T1COL; q.lineWidth = 12; q.beginPath(); q.moveTo(x0, y0); q.lineTo(x0, y0 + dy * (sts.length - 1)); q.stroke();
    const v = Math.max(5, Math.abs(d.v));
    const tx = { 'Kabataş': 'F1 Füniküler · Vapur', 'Karaköy': 'F2 Tünel · Vapur', 'Eminönü': 'Vapur', 'Sirkeci': 'Marmaray', 'Fındıklı': '', 'Tophane': '' };
    sts.forEach((s, i) => {
      const y = y0 + i * dy, passed = s.s < d.s - 5;
      q.fillStyle = passed ? '#556' : '#fff'; q.strokeStyle = T1COL; q.lineWidth = 4; q.beginPath(); q.arc(x0, y, 12, 0, 7); q.fill(); q.stroke();
      q.fillStyle = s === g.nextSt ? '#7fc4ff' : passed ? '#6b7c8e' : '#e6edf5'; q.font = (s === g.nextSt ? 'bold ' : '') + '28px Arial'; q.textAlign = 'left'; q.fillText(s.full || s.name, x0 + 34, y + 9);
      if (tx[s.name]) { q.fillStyle = '#8fa6bd'; q.font = '20px Arial'; q.fillText(tx[s.name], x0 + 34, y + 34); }
      const dist = this._mark(s) - d.s;
      if (!passed) { q.fillStyle = '#9fb3c8'; q.font = '22px Arial'; q.textAlign = 'right'; q.fillText(`${dist > 1000 ? (dist / 1000).toFixed(2) + ' km' : dist.toFixed(0) + ' m'} · ~${Math.max(1, Math.ceil(dist / (v * 0.7) / 60))} dk`, 980, y + 9); }
      q.fillStyle = '#6b7c8e'; q.font = '18px Arial'; q.textAlign = 'right'; q.fillText(s.type === 'island' ? 'ada peron · SOL' : 'yan peron · SAĞ', 980, y + 34);
    });
    let idx = sts.findIndex(s => s.s > d.s); if (idx < 0) idx = sts.length - 1;
    const a = sts[Math.max(0, idx - 1)], b = sts[idx], f = b === a ? 0 : Math.max(0, Math.min(1, (d.s - a.s) / (b.s - a.s)));
    const ty = y0 + (Math.max(0, idx - 1) + f) * dy;
    q.fillStyle = '#ffd04d'; q.beginPath(); q.moveTo(x0 - 40, ty - 14); q.lineTo(x0 - 16, ty); q.lineTo(x0 - 40, ty + 14); q.closePath(); q.fill();
  }
  _carDiagram(q, y0, fill) {
    const cars = this.train.cars, tot = this.train.length, W = 1024, sc = (W - 80) / tot;
    cars.forEach((c, i) => {
      const x = W - 40 - (c.u0 + c.L) * sc, cw = c.L * sc;
      q.fillStyle = '#1b2733'; q.beginPath(); q.roundRect(x + 2, y0, cw - 4, 70, c.def.cab ? 22 : 6); q.fill();
      q.strokeStyle = '#4b6075'; q.lineWidth = 2; q.stroke();
      fill(q, i, x + 2, y0, cw - 4, c);
      q.fillStyle = '#9fb0c0'; q.font = 'bold 18px Arial'; q.textAlign = 'center'; q.fillText('M' + (c.mi + 1), x + cw / 2, y0 + 104);
    });
  }
  _pgDoorsT1(q) {
    const g = this.game, tr = this.train;
    this._hdr(q, 'KAPI', g.doorBypass ? 'BYPASS AKTİF' : '');
    const sc = (1024 - 80) / tr.length;
    this._carDiagram(q, 220, (q, i, x, y, w, c) => {
      for (const dd of c.def.doors) {
        const dx = x + w / 2 - dd * sc - 14;
        for (const [sd, yy] of [['L', y - 46], ['R', y + 82]]) {
          const o = tr.doorOpen[sd], flt = g.doorFault && i === 2;
          q.fillStyle = flt ? ((performance.now() / 300 | 0) % 2 ? '#ff2a2a' : '#5a0a0e') : o > 0.98 ? '#ffb000' : o > 0.02 ? '#ffe08a' : '#2ecc71';
          q.fillRect(dx, yy, 28, 34); q.fillStyle = '#081018'; q.fillRect(dx + 13, yy, 2, 34);
        }
      }
      if (c.def.panto) { q.strokeStyle = g.pantoUp ? '#ffd23f' : '#666'; q.lineWidth = 3; q.beginPath(); q.moveTo(x + w / 2 - 16, y - 60); q.lineTo(x + w / 2, y - 80); q.lineTo(x + w / 2 + 16, y - 60); q.stroke(); }
    });
    q.font = '24px Arial'; q.fillStyle = '#9fb3c8'; q.textAlign = 'left';
    q.fillText('Üst sıra: SOL kapılar · Alt sıra: SAĞ kapılar', 40, 130);
    q.fillText('Ada peron → SOL (A) · Yan peron → SAĞ (D)', 40, 440);
    q.fillStyle = g.doorsOpen() ? '#ffb000' : '#3fe08a'; q.font = 'bold 30px Arial'; q.fillText(g.doorsOpen() ? 'KAPILAR AÇIK – çekiş kilitli' : 'TÜM KAPILAR KAPALI', 40, 500);
  }
  _pgTrip(q) {
    const g = this.game, d = this.dyn, sc = g.score;
    this._hdr(q, 'SEFER', `Citadis · ${this.train.units === 2 ? 'çift dizi' : 'tek dizi'}`);
    const rows = [['Durak sayısı', sc.stops], ['Toplam puan', sc.total], ['Konfor', sc.comfort.toFixed(0) + ' %'], ['Son duruş', sc.last ? `${sc.last.st} ${sc.last.err >= 0 ? '+' : ''}${sc.last.err.toFixed(2)} m (+${sc.last.pts})` : '—'], ['Hız aşımı', (g.overT || 0).toFixed(0) + ' s'], ['Kırmızı geçiş', g.redRuns || 0], ['Yolcu', `${d.load} (%${Math.round(d.loadRatio * 100)})`], ['Kütle', (d.mass / 1000).toFixed(1) + ' t'], ['Kilometre sayacı', (d.odometer / 1000).toFixed(2) + ' km']];
    rows.forEach(([k, v], i) => { const y = 110 + i * 50; q.fillStyle = i % 2 ? '#0c1724' : '#0f1d2d'; q.fillRect(30, y - 34, 964, 46); q.font = '26px Arial'; q.fillStyle = '#8fa6bd'; q.textAlign = 'left'; q.fillText(k, 50, y); q.fillStyle = '#fff'; q.textAlign = 'right'; q.fillText(String(v), 980, y); });
    if (g.log.length) { q.textAlign = 'left'; q.fillStyle = '#ff9a8a'; q.font = '22px Arial'; q.fillText('Olaylar: ' + g.log.slice(-3).join(' · '), 40, 600); }
  }
  // ---------- etkileşim: kamera monitörü tıklanınca kamera değişir ----------
  // ---------- her kare ----------
  update(dt) {
    const g = this.game, d = this.dyn; if (!g || !this.lever) return;
    const k = (g.notch - N0) / 8;
    this._lk = (this._lk ?? k) + (k - (this._lk ?? k)) * Math.min(1, dt * 16);
    this.lever.rotation.x = this._lk * 0.5;
    for (const r of this.rotaries) {
      const v = r.name === 'dir' ? g.dirSel + 1 : r.name === 'head' ? g.headMode : r.name === 'bright' ? g.bright - 1 : r.name === 'vol' ? g.vol : r.name === 'key' ? (g.battery ? 1 : 0) : 0;
      const tgt = r.n === 2 ? (v ? -0.8 : 0) : -(v - (r.n - 1) / 2) * 0.75;
      r.g.rotation.y += (tgt - r.g.rotation.y) * Math.min(1, dt * 20);
    }
    for (const c of this.covers) { c.open += ((c.target || 0) - c.open) * Math.min(1, dt * 10); c.h.rotation.x = -c.open * 1.6; }
    const ebY = g.ebPressed ? this._ebBase - 0.008 : this._ebBase; this.ebBtn.position.y = ebY; this.ebRim.position.y = ebY + 0.014;
    this.pedal.rotation.x = g.bellOn ? 0.12 : 0;
    // lambalar
    const blink = (performance.now() / 380 | 0) % 2, on = g.battery;
    for (const l of this.lamps) { let v = g.lampTest && on ? 1 : on ? l.f() : 0; if (v === 2) v = blink; l.m.emissiveIntensity = l.dim ? (g.lampTest && on ? 1.2 : 0.1) : v ? 1.6 : 0.07; }
    // dış sinyaller
    const bl = (performance.now() / 360 | 0) % 2;
    for (const b of this.blinkers) b.m.color.setHex(on && bl && (g.hazard || g.ind === b.side) ? 0xffa21a : 0x3a2400);
    // hız ibresi
    { const G = this.gSpd; G.v += (Math.abs(d.v) * 3.6 - G.v) * Math.min(1, dt * 6); const a = G.a0 + (G.a1 - G.a0) * Math.min(1, G.v / G.max); G.nd.rotation.z = -a - Math.PI / 2; }
    // güneşlik
    this._blind += ((g.blind ? 1 : 0) - this._blind) * Math.min(1, dt * 3); this.blindM.scale.y = Math.max(0.001, this._blind * 0.62); this.blindM.visible = this._blind > 0.01;
    // ekran parlaklığı
    const br = !on ? 0 : (this.night ? 0.45 : 1) * [0, 0.55, 0.8, 1][g.bright];
    this.mfdL.scr.mesh.material.color.setScalar(br * 1.15); this.cctv.pl.material.color.setScalar(br);
    this.cctv.pl.visible = on;
    // otomatik kamera: kapı açılınca peron tarafı
    if (this.camAuto) { const ds = this.train.doorTarget.L || this.train.doorOpen.L > 0.02 ? 0 : this.train.doorTarget.R || this.train.doorOpen.R > 0.02 ? 1 : null; if (ds != null) this.camIdx = ds; }
    this._t -= dt; if (this._t > 0) return; this._t = 0.1;
    if (!on) { this._blank(); return; }
    this._blanked = false;
    this._drawMfd('L'); this._drawStat(g, d); this._drawPod(g); this._drawMonOv(g);
  }
  _blank() { if (this._blanked) return; this._blanked = true; for (const s of [this._stat, this._podLcd, this._monOv]) { const q = s.c.getContext('2d'); q.clearRect(0, 0, s.c.width, s.c.height); if (s !== this._monOv) { q.fillStyle = '#000'; q.fillRect(0, 0, s.c.width, s.c.height); } s.tex.needsUpdate = true; } const m = this.mfdL.scr; m.g.fillStyle = '#000'; m.g.fillRect(0, 0, m.w, m.h); m.t.needsUpdate = true; }
  _drawStat(g, d) {
    const { c, tex } = this._stat, q = c.getContext('2d'), W = 320, H = 200;
    q.fillStyle = '#04080d'; q.fillRect(0, 0, W, H); q.fillStyle = '#10243a'; q.fillRect(0, 0, W, 34);
    q.fillStyle = '#cfe3ff'; q.font = 'bold 20px Arial'; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText('DURUM', 10, 18); q.textAlign = 'right'; q.fillText(g.timeStr().slice(0, 5), W - 10, 18);
    const rows = [['Kapı', g.doorsOpen() ? 'AÇIK' : 'KİLİTLİ', g.doorsOpen() ? '#ffb000' : '#3fe08a'], ['Fren', g.notch === 0 || g.ebPressed ? 'ACİL' : g.notch < N0 ? 'SERVİS' : g.parkBrake ? 'PARK' : '—', g.notch === 0 || g.ebPressed ? '#ff5a4f' : '#e6edf5'], ['Ray freni', g.tbOn ? 'İNDİ' : 'yukarı', g.tbOn ? '#ffb000' : '#8fa6bd'], ['Hat', d.lineV.toFixed(0) + ' V', d.ePower ? '#e6edf5' : '#ff5a4f'], ['Kamera', this._camName().slice(0, 2), '#7fc4ff']];
    q.font = '19px Arial';
    rows.forEach(([k, v, col], i) => { const y = 54 + i * 29; q.textAlign = 'left'; q.fillStyle = '#8fa6bd'; q.fillText(k, 12, y); q.textAlign = 'right'; q.fillStyle = col; q.fillText(v, W - 12, y); });
    tex.needsUpdate = true;
  }
  _drawPod(g) {
    const { c, tex } = this._podLcd, q = c.getContext('2d');
    q.fillStyle = '#0a1410'; q.fillRect(0, 0, 256, 104); q.fillStyle = '#5dff9a'; q.font = 'bold 30px Courier New'; q.textBaseline = 'middle'; q.textAlign = 'left';
    q.fillText(`TETRA K${g.radioCh}`, 10, 32); q.font = '20px Courier New'; q.fillText(['', 'OKK HAT', 'DEPO', 'BAKIM', 'GÜVENLİK', 'DURAK', 'ACİL', 'TEST', 'YEDEK'][g.radioCh] + (g.intercom ? ' · İKM' : ''), 10, 76);
    tex.needsUpdate = true;
  }
  _drawMonOv(g) {
    const { c, tex } = this._monOv, q = c.getContext('2d');
    q.clearRect(0, 0, 512, 320);
    q.fillStyle = 'rgba(0,0,0,0.45)'; q.fillRect(0, 0, 512, 30); q.fillStyle = '#ffd04d'; q.font = 'bold 18px Arial'; q.textAlign = 'left'; q.textBaseline = 'middle'; q.fillText('● ' + this._camName() + (this.camAuto ? '  OTO' : ''), 10, 15);
    q.textAlign = 'right'; q.fillStyle = '#fff'; q.fillText(g.timeStr(), 502, 15);
    // ayna kılavuz çizgileri (yan kameralar)
    if (this.camIdx < 2) { q.strokeStyle = 'rgba(255,210,60,0.55)'; q.lineWidth = 2; const sx = this.camIdx === 0 ? 1 : -1, x0 = this.camIdx === 0 ? 330 : 182; q.beginPath(); q.moveTo(x0, 320); q.lineTo(256 + sx * 20, 170); q.stroke(); q.strokeStyle = 'rgba(255,80,60,0.55)'; q.beginPath(); q.moveTo(x0 - sx * 70, 320); q.lineTo(x0 - sx * 40, 270); q.stroke(); }
    tex.needsUpdate = true;
  }
  // canlı kamera: K1/K2 ayna-kamera (arkaya, yan), K3 salon, K4 arka uç
  renderCCTV(renderer, scene) {
    if (!this.cctv.pl.visible) return;
    if ((this.cctv.k = (this.cctv.k + 1) % 3) !== 0) return;
    const tr = this.train, c = this.cctv.cam, i = this.camIdx;
    let car = tr.cars[0], P;
    const zN = car.L / 2 - 1.15;
    if (i === 0) P = [TRAM.W + 0.3, 2.66, zN + 0.12, TRAM.W + 0.05, 0.9, zN - 30];
    else if (i === 1) P = [-(TRAM.W + 0.3), 2.66, zN + 0.12, -(TRAM.W + 0.05), 0.9, zN - 30];
    else if (i === 2) { car = tr.cars[Math.min(2, tr.cars.length - 1)]; P = [0, 2.5, car.L / 2 - 0.3, 0, 1.0, -car.L / 2]; }
    else { car = tr.cars[tr.cars.length - 1]; P = [0, 2.9, -car.L / 2 + 1.0, 0, 0.6, -car.L / 2 - 40]; }
    const pos = new THREE.Vector3(P[0], P[1], P[2]).applyMatrix4(car.g.matrix), tgt = new THREE.Vector3(P[3], P[4], P[5]).applyMatrix4(car.g.matrix);
    c.position.copy(pos); c.up.set(0, 1, 0); c.lookAt(tgt);
    this.cctv.pl.scale.x = i < 2 ? -1 : 1; // ayna görüntüsü (yan kameralar)
    c.updateMatrixWorld();
    const old = renderer.getRenderTarget(); renderer.setRenderTarget(this.cctv.rt); renderer.render(scene, c); renderer.setRenderTarget(old);
  }
}
// statik meshleri malzemeye göre birleştir (keep olanlar hariç) – kök grubun yerelinde
function mergeKeep(root, keepFn) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map(), rm = [];
  const kept = new Set(); root.traverse(o => { if (keepFn(o)) { kept.add(o); o.traverse(c => kept.add(c)); } });
  root.traverse(o => {
    if (o === root || !o.isMesh || kept.has(o)) return;
    let geo = o.geometry.clone(); if (geo.index) geo = geo.toNonIndexed();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    geo.clearGroups(); geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = o.material.uuid; if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], ro: o.renderOrder }); buckets.get(key).geos.push(geo); rm.push(o);
  });
  for (const o of rm) o.parent.remove(o);
  for (const { mat, geos, ro } of buckets.values()) { const mg = mergeGeos(geos); if (!mg) continue; const me = new THREE.Mesh(mg, mat); me.renderOrder = ro; me.receiveShadow = true; root.add(me); }
}
