// Hat geometrisi: OSM'den gelen 4 m aralıklı orta eksen + durak derinliklerinden düşey profil.
import * as THREE from 'three';

export class Track {
  constructor(data, opts = {}) {
    this.d = data;
    this.step = data.step;
    this.pts = data.pts;
    this.len = data.length;
    this.stations = data.stations;
    this.switches = data.switches || [];
    this.radiusArr = data.radius;
    this.platformLen = opts.platformLen || 186;
    this.designV = opts.designV || 80;
    this.surfaceY = opts.surfaceY ?? 0;
    this.underground = opts.underground ?? true;
    this._buildProfile(opts);
    this._v = new THREE.Vector3();
  }
  _buildProfile(opts) {
    if (this.d.y) { // hazır düşey profil (T1) – dever yok (cadde hattı)
      this.y = Float32Array.from(this.d.y);
      this.cantArr = new Float32Array(this.pts.length);
      return;
    }
    // durak raylarında y = -derinlik; aralarda yumuşak geçiş (maks. eğim ~%3.5)
    const st = this.stations.filter(s => s.depth != null);
    const n = this.pts.length;
    const y = new Float32Array(n);
    const half = this.platformLen / 2 + 20;
    for (let i = 0; i < n; i++) {
      const s = i * this.step;
      let k = 0;
      while (k < st.length - 1 && st[k + 1].s < s) k++;
      const a = st[k], b = st[Math.min(k + 1, st.length - 1)];
      if (a === b || s <= a.s + half) { y[i] = -a.depth; continue; }
      const s0 = a.s + half, s1 = b.s - half;
      if (s >= s1) { y[i] = -b.depth; continue; }
      let t = (s - s0) / Math.max(1, s1 - s0);
      t = t * t * (3 - 2 * t);
      // aradaki alçalma: tüneller vadilerin altında daha derine iner (drenaj için hafif sehim)
      const sag = Math.sin(Math.PI * t) * Math.min(6, (s1 - s0) / 400);
      y[i] = -(a.depth + (b.depth - a.depth) * t) - sag;
    }
    // derinlik verisi olmayan uç bölge: son bilinen derinliği koru
    this.y = y;
    // dever (cant) – denge devrinin %60'ı, 120 mm sınır
    const cant = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const R = this.radiusArr[i];
      const aR = Math.abs(R);
      let e = aR < 3000 ? Math.min(0.12, 0.6 * 0.0118 * this.designV * this.designV / aR) : 0;
      cant[i] = e * Math.sign(R);
    }
    // dever peronlarda sıfır
    for (const s of this.stations) {
      const i0 = Math.max(0, Math.floor((s.s - this.platformLen / 2 - 30) / this.step)), i1 = Math.min(n - 1, Math.ceil((s.s + this.platformLen / 2 + 30) / this.step));
      for (let i = i0; i <= i1; i++) cant[i] = 0;
    }
    // yumuşat
    const c2 = new Float32Array(n);
    for (let i = 0; i < n; i++) { let acc = 0, c = 0; for (let j = -10; j <= 10; j++) { const k = i + j; if (k >= 0 && k < n) { acc += cant[k]; c++; } } c2[i] = acc / c; }
    this.cantArr = c2;
  }
  _idx(s) { const f = Math.max(0, Math.min(this.pts.length - 1.001, s / this.step)); const i = Math.floor(f); return [i, f - i]; }
  pos(s, out = new THREE.Vector3()) {
    const [i, t] = this._idx(s); const a = this.pts[i], b = this.pts[i + 1];
    return out.set(a[0] + (b[0] - a[0]) * t, this.y[i] + (this.y[i + 1] - this.y[i]) * t, a[1] + (b[1] - a[1]) * t);
  }
  tangent(s, out = new THREE.Vector3()) {
    const a = this.pos(s - 2, this._v.clone()), b = this.pos(s + 2, out);
    return b.sub(a).normalize();
  }
  heading(s) { const t = this.tangent(s); return Math.atan2(t.x, t.z); }
  grade(s) { const [i] = this._idx(s); const j = Math.min(this.pts.length - 1, i + 1); return Math.atan((this.y[j] - this.y[i]) / this.step); }
  radius(s) { const [i] = this._idx(s); return this.radiusArr[i]; }
  cant(s) { const [i, t] = this._idx(s); return this.cantArr[i] + (this.cantArr[i + 1] - this.cantArr[i]) * t; }
  tunnel() { return this.underground; }
  // konum + yön + dever açısı ile bir çerçeve (sağ, yukarı, ileri)
  frame(s, o = {}) {
    const p = this.pos(s, o.p || new THREE.Vector3());
    const f = this.tangent(s, o.f || new THREE.Vector3());
    const up0 = new THREE.Vector3(0, 1, 0);
    const r = (o.r || new THREE.Vector3()).crossVectors(f, up0).normalize();
    const roll = Math.atan2(this.cant(s), 1.5);
    const u = (o.u || new THREE.Vector3()).crossVectors(r, f).normalize();
    if (roll) { r.applyAxisAngle(f, -roll); u.applyAxisAngle(f, -roll); }
    return { p, f, r, u, roll };
  }
  stationAt(s, margin = 0) {
    for (const st of this.stations) if (Math.abs(s - st.s) <= this.platformLen / 2 + margin) return st;
    return null;
  }
  nextStation(s, dir = 1) {
    let best = null;
    for (const st of this.stations) { const d = (st.s - s) * dir; if (d > -this.platformLen / 2 + 5 && (!best || d < (best.s - s) * dir)) best = st; }
    return best;
  }
  switchAt(s) {
    for (const w of this.switches) if (Math.abs(s - w.s) < 12) return w;
    return null;
  }
}
