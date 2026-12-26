// Tren dinamiği: çekiş/fren eğrileri, direnç, eğim, viraj, yapışma (adhezyon), raydan çıkma.
// Değerler CAF M4 setine yakın tahminlerdir (resmi veri yok): 4 vagon ~92 m, boş ~132 t, 1500 V DC.

export const CAF4 = {
  name: 'CAF M4', cars: 4, carLen: 22.6, width: 2.9,
  massEmpty: 132000,          // kg (4 vagon)
  paxCap: 1309,               // 4 vagon kapasite (ayakta 6 kişi/m²)
  paxMass: 72,                // kg / yolcu
  vmax: 90 / 3.6,             // tasarım azami hızı (m/s) – hat işletme hızı 80
  fStart: 152000,             // N, kalkış çekiş kuvveti (4 vagon, 8 motor)
  pMax: 2_300_000,            // W, sürekli güç (tekerde)
  loadComp: 0.55,             // yük kompanzasyonu (1 = yük ne olursa olsun aynı ivme)
  serviceDecel: 1.15,         // m/s² tam servis freni
  emergDecel: 1.4,            // m/s² acil fren
  jerk: 0.9,                  // m/s³ ivme değişim sınırı
  davis: [2800, 60, 6.2],     // A (N), B (N/(m/s)), C (N/(m/s)²) – tünelde C*1.6
  eBrakeFade: 3.2,            // m/s altında elektrikli fren biter, sürtünme freni devralır
  gaugeM: 1.435,
  notches: { P: 4, B: 7 },
};

export const CITADIS = {
  name: 'Alstom Citadis X04', cars: 5, carLen: 6.6, width: 2.65,
  massEmpty: 41000, paxCap: 300, paxMass: 72, vmax: 70 / 3.6,
  fStart: 52000, pMax: 720_000, loadComp: 0.4, serviceDecel: 1.2, emergDecel: 2.7,
  jerk: 1.2, davis: [900, 25, 2.4], eBrakeFade: 2.0, gaugeM: 1.435,
  notches: { P: 4, B: 7 },
};

const G = 9.81;

export class TrainDynamics {
  constructor(spec, opts = {}) {
    this.spec = spec;
    this.v = 0;            // m/s (+ ileri)
    this.s = opts.s || 0;  // hat üzerindeki konum (m)
    this.a = 0;            // gerçekleşen ivme
    this.cmd = 0;          // -1..1 sürücü kolu (−: fren, +: çekiş), EB ayrı
    this.eb = false;       // acil fren
    this.holding = true;   // park/tutma freni
    this.dir = 1;          // yön kolu: 1 ileri, -1 geri, 0 nötr
    this.load = 0;         // yolcu sayısı
    this.coupled = 1;      // 1 = 4 vagon, 2 = 8 vagon
    this.adhesion = 0.3;   // kuru ray ~0.30, ıslak ~0.12-0.18, karlı/yapraklı ~0.08
    this.sanding = false;
    this.slip = 0;         // 0..1 patinaj/kayma göstergesi
    this.wheelV = 0;       // tekerlek çevresel hızı (patinaj için)
    this.aCmd = 0;         // jerk limitli hedef ivme
    this.lineV = 1500; this.current = 0; this.power = 0;
    this.brakeCyl = 0;     // bar (görsel)
    this.ePower = true;    // katener enerjisi var mı
    this.derailed = false; this.derailInfo = null;
    this.latAcc = 0; this.comfort = 0;
    this.odometer = 0;
    this.motorTemp = 35;
  }
  get mass() { return this.spec.massEmpty * this.coupled + this.load * this.spec.paxMass; }
  get length() { return this.spec.cars * this.spec.carLen * this.coupled; }
  get loadRatio() { return this.load / (this.spec.paxCap * this.coupled); }

  // track: { grade(s) -> rad, radius(s) -> m (signed), cant(s) -> m, tunnel(s) -> bool }
  step(dt, track) {
    const sp = this.spec, m = this.mass, v = this.v, av = Math.abs(v);
    if (this.derailed) { this._derailStep(dt); return; }
    // ---- hedef ivme (sürücü komutu) ----
    let target = 0, traction = 0, brake = 0;
    const emptyM = sp.massEmpty * this.coupled;
    if (this.eb) brake = sp.emergDecel;
    else if (this.cmd < -0.001) brake = -this.cmd * sp.serviceDecel;
    else if (this.cmd > 0.001 && this.dir !== 0 && this.ePower) traction = this.cmd;
    // çekiş kuvveti: sabit kuvvet bölgesi -> sabit güç bölgesi -> vmax üzeri düşüş
    let F = 0;
    if (traction > 0) {
      const comp = 1 + sp.loadComp * (m / emptyM - 1); // yüke göre artırılmış kuvvet
      const fMax = sp.fStart * this.coupled * comp;
      const pMax = sp.pMax * this.coupled;
      let f = fMax;
      if (av > 0.5) f = Math.min(fMax, pMax / av);
      if (av > sp.vmax - 0.6) f *= Math.max(0, 1 - (av - sp.vmax + 0.6) / 0.8);
      F = f * traction;
    }
    // ---- dirençler ----
    const [A, B, C] = sp.davis;
    const tunnel = track.tunnel ? track.tunnel(this.s) : false;
    const R = (A * this.coupled + B * av + C * (tunnel ? 1.6 : 1) * av * av * (this.coupled > 1 ? 1.25 : 1)) * (m / (sp.massEmpty * this.coupled)) ** 0.5;
    const grade = track.grade ? track.grade(this.s) : 0; // + yokuş
    const Fg = m * G * Math.sin(grade);
    const rad = track.radius ? Math.abs(track.radius(this.s)) : 1e5;
    const Fc = rad < 2000 ? m * G * (0.5 / Math.max(rad, 50)) * 1.2 : 0; // viraj direnci
    // ---- fren kuvveti (servis/acil) ----
    let Fb = brake * m;
    // ---- yapışma sınırı (patinaj / kayma) ----
    const mu = this.adhesion * (this.sanding ? 1.55 : 1);
    const motorW = 0.5; // ağırlığın tahrik edilen akslar üzerindeki payı
    const Fadh = mu * m * G * (traction > 0 ? motorW : 1);
    let slipping = false;
    if (F > Fadh) { slipping = true; F = Fadh * 0.82 + (F - Fadh) * 0.05; }
    if (Fb > Fadh * 1.0 && av > 0.3) { slipping = true; Fb = Fadh * 0.75; }
    this.slip += ((slipping ? 1 : 0) - this.slip) * Math.min(1, dt * 4);
    // ---- net ----
    const dirSign = v !== 0 ? Math.sign(v) : (this.dir || 1);
    let Fnet = F * (this.dir || 0) - Fg - (R + Fc) * dirSign;
    let aNoBrake = Fnet / m;
    target = aNoBrake;
    // jerk limiti (fren & çekiş)
    const jl = sp.jerk * (this.eb ? 4 : 1);
    this.aCmd += Math.max(-jl * dt, Math.min(jl * dt, F / m - this.aCmd));
    const tractionA = this.aCmd * (this.dir || 0);
    this._brakeA = (this._brakeA || 0) + Math.max(-jl * dt * 1.4, Math.min(jl * dt * 1.4, Fb / m - (this._brakeA || 0)));
    let a = tractionA - Fg / m - (R + Fc) * dirSign / m;
    // fren hızı sıfıra götürür, geri itmez
    const bA = this._brakeA;
    let nv = v + a * dt;
    if (bA > 0) {
      const sgn = Math.sign(nv) || Math.sign(v);
      const dv = bA * dt;
      if (Math.abs(nv) <= dv) nv = 0; else nv -= sgn * dv;
    }
    // tutma freni
    if (this.holding && Math.abs(nv) < 0.05 && F < Fg + 1) nv = 0;
    if (Math.abs(nv) < 0.02 && traction === 0 && (brake > 0 || this.holding)) nv = 0;
    this.a = (nv - v) / dt;
    this.v = nv;
    this.s += nv * dt;
    this.odometer += Math.abs(nv * dt);
    // ---- elektrik değerleri (gösterge için) ----
    const pw = F * av + (brake > 0 && av > sp.eBrakeFade ? -Math.min(Fb, sp.fStart * this.coupled) * av * 0.8 : 0);
    this.power = pw;
    this.lineV = this.ePower ? 1500 + (pw < 0 ? 140 * Math.min(1, -pw / 2e6) : -160 * Math.min(1, pw / 3e6)) + Math.sin(performance.now() / 700) * 6 : 0;
    this.current = this.ePower ? pw / Math.max(1, this.lineV) / 0.92 : 0;
    this.brakeCyl = this.eb ? 4.2 : (brake > 0 ? (av < sp.eBrakeFade ? 3.6 * brake / sp.serviceDecel : 0.6 + 0.8 * brake / sp.serviceDecel) : (this.holding && av < 0.1 ? 2.2 : 0));
    this.motorTemp += (35 + Math.abs(pw) / 2.3e6 * 70 - this.motorTemp) * dt * 0.004;
    // ---- yanal ivme & raydan çıkma ----
    const cant = track.cant ? track.cant(this.s) : 0;
    const latA = rad < 5000 ? nv * nv / rad - G * Math.abs(cant) / sp.gaugeM : 0;
    this.latAcc = latA;
    this.comfort = Math.max(Math.abs(latA) / 1.0, Math.abs(this.a) / 1.5);
    // dışa devrilme: dengelenmemiş ~3.2 m/s² üzeri (yolcu yüküyle ağırlık merkezi yükselir)
    const limit = 3.3 - 0.4 * this.loadRatio;
    if (Math.abs(latA) > limit) this.derail('viraj', { speed: av * 3.6, radius: rad, latA });
    // makas
    if (track.switchAt) {
      const sw = track.switchAt(this.s);
      if (sw && sw.diverging && av * 3.6 > (sw.limit || 40) * 1.7) this.derail('makas', { speed: av * 3.6, limit: sw.limit || 40 });
    }
  }
  derail(kind, info) {
    if (this.derailed) return;
    this.derailed = true; this.derailInfo = { kind, ...info, t: 0 };
    this.eb = true;
  }
  _derailStep(dt) {
    const d = this.derailInfo; d.t += dt;
    // raydan çıkan tren kısa mesafede sürtünerek durur (~4 m/s²)
    const dec = 4.2;
    const sg = Math.sign(this.v);
    this.v = Math.abs(this.v) <= dec * dt ? 0 : this.v - sg * dec * dt;
    this.s += this.v * dt;
    this.a = -sg * dec;
    this.lineV = 0; this.current = 0; this.power = 0; this.ePower = false;
  }
  // durma mesafesi (m) verilen fren ivmesiyle
  stopDistance(dec = this.spec.serviceDecel * 0.85) { return this.v * this.v / (2 * dec); }
}
