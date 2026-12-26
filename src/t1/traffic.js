// T1 trafiği: OSM ana yollarındaki şeritlerde araçlar (otomobil, sarı taksi, SUV, dolmuş, İETT otobüsü, kamyonet),
// tramvay öncelikli sinyal döngüsü, kavşak/hemzemin geçitte durma, yayalar (geçitte bekleyen + kaçak geçen), kaldırım yürüyenleri,
// karşı hattan gelen ve önde giden tramvaylar (yapay zekâ), çarpışma algılama.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../geo.js';
import { personGeo, SHIRTS, PANTS, SKIN, HAIR } from '../passengers.js';
import { Tram } from './tram.js';

const V = THREE.Vector3;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- araç geometrileri (yerel: x genişlik, y yukarı, z ileri) ----------
function part(geo, col, x = 0, y = 0, z = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo; g.translate(x, y, z);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), cc = new THREE.Color(col);
  for (let i = 0; i < n; i++) { c[3 * i] = cc.r; c[3 * i + 1] = cc.g; c[3 * i + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const wheel = (r, w) => new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2);
function vehicleGeo(type) {
  const B = [], D = [], Lm = [];
  const GL = 0x1c2630, TY = 0x111111, RIM = 0x9a9ea2, HL = 0xfff3d6, TL = 0xd01010;
  const wheels = (xs, zs, r, w = 0.22) => { for (const x of xs) for (const z of zs) { D.push(part(wheel(r, w), TY, x, r, z)); D.push(part(wheel(r * 0.6, w + 0.01), RIM, x, r, z)); } };
  const lamps = (hw, y, zf, zb, s = 0.16) => { for (const sx of [-1, 1]) { Lm.push(part(new THREE.BoxGeometry(s * 1.6, s * 0.7, 0.05), HL, sx * (hw - s), y, zf)); Lm.push(part(new THREE.BoxGeometry(s * 1.6, s * 0.8, 0.05), TL, sx * (hw - s), y + 0.05, zb)); } };
  if (type === 'sedan' || type === 'taxi') {
    B.push(part(roundedBox(1.78, 0.62, 4.5, 0.14, 2), 0xffffff, 0, 0.6, 0));
    B.push(part(roundedBox(1.5, 0.52, 2.15, 0.16, 2), 0xffffff, 0, 1.14, -0.2));
    D.push(part(roundedBox(1.56, 0.38, 2.28, 0.12, 2), GL, 0, 1.1, -0.2));
    D.push(part(new THREE.BoxGeometry(1.5, 0.14, 0.06), 0x1a1a1a, 0, 0.5, 2.24)); // ızgara
    wheels([-0.79, 0.79], [-1.4, 1.38], 0.31); lamps(0.89, 0.72, 2.25, -2.25);
    if (type === 'taxi') { Lm.push(part(roundedBox(0.62, 0.16, 0.26, 0.04, 1), 0xfff1a0, 0, 1.47, -0.3)); }
  } else if (type === 'suv') {
    B.push(part(roundedBox(1.84, 0.8, 4.4, 0.16, 2), 0xffffff, 0, 0.72, 0));
    B.push(part(roundedBox(1.66, 0.6, 2.7, 0.14, 2), 0xffffff, 0, 1.38, -0.25));
    D.push(part(roundedBox(1.72, 0.44, 2.82, 0.12, 2), GL, 0, 1.36, -0.25));
    wheels([-0.82, 0.82], [-1.38, 1.36], 0.36); lamps(0.92, 0.9, 2.2, -2.2);
  } else if (type === 'van') { // dolmuş / minibüs
    B.push(part(roundedBox(2.0, 2.0, 5.6, 0.2, 2), 0xffffff, 0, 1.3, 0));
    D.push(part(roundedBox(2.04, 0.7, 4.9, 0.1, 2), GL, 0, 1.75, -0.25));
    D.push(part(new THREE.BoxGeometry(1.8, 0.9, 0.08), GL, 0, 1.75, 2.78));
    B.push(part(new THREE.BoxGeometry(2.02, 0.12, 5.4), 0xf2c21a, 0, 0.75, 0)); // sarı şerit
    wheels([-0.88, 0.88], [-1.9, 1.75], 0.36); lamps(1.0, 0.85, 2.8, -2.8);
  } else if (type === 'bus') { // İETT
    B.push(part(roundedBox(2.55, 2.75, 12.0, 0.16, 2), 0xffffff, 0, 1.72, 0));
    B.push(part(new THREE.BoxGeometry(2.57, 0.5, 11.9), 0x1d4f9c, 0, 0.62, 0));
    B.push(part(new THREE.BoxGeometry(2.57, 0.12, 11.9), 0xe23b2e, 0, 0.92, 0));
    D.push(part(new THREE.BoxGeometry(2.59, 1.35, 11.2), GL, 0, 2.05, -0.25));
    D.push(part(new THREE.BoxGeometry(2.3, 1.9, 0.08), GL, 0, 1.85, 6.0));
    Lm.push(part(new THREE.BoxGeometry(1.6, 0.22, 0.05), 0xffa21a, 0, 2.9, 6.02)); // hedef LED
    wheels([-1.08, 1.08], [-3.4, 3.6], 0.48, 0.3); lamps(1.27, 0.75, 6.02, -6.02, 0.2);
  } else { // kamyonet
    B.push(part(roundedBox(1.9, 1.5, 1.8, 0.12, 2), 0xffffff, 0, 1.25, 1.75));
    D.push(part(roundedBox(1.94, 0.6, 1.4, 0.08, 2), GL, 0, 1.55, 1.95));
    B.push(part(new THREE.BoxGeometry(2.0, 1.9, 3.4), 0xdcdcdc, 0, 1.65, -0.9));
    B.push(part(new THREE.BoxGeometry(1.9, 0.3, 5.2), 0x333333, 0, 0.55, 0));
    wheels([-0.86, 0.86], [-1.7, 1.75], 0.38); lamps(0.95, 0.85, 2.66, -2.62);
  }
  return { body: mergeGeometries(B), dark: mergeGeometries(D), lamp: mergeGeometries(Lm) };
}
const TYPES = {
  sedan: { L: 4.5, W: 1.8, v: 13, w: 0.46, cap: 70, cols: [0xf2f2f2, 0xf2f2f2, 0xb8bcc0, 0x6d7176, 0x1a1b1e, 0x1f2f56, 0x8f1b1b, 0xc9b48a, 0x2d4a3a] },
  taxi: { L: 4.5, W: 1.8, v: 14, w: 0.22, cap: 40, cols: [0xf3c300] },
  suv: { L: 4.4, W: 1.85, v: 13, w: 0.14, cap: 26, cols: [0xf2f2f2, 0x1a1b1e, 0x6d7176, 0x3a2a1f, 0xb8bcc0] },
  van: { L: 5.6, W: 2.0, v: 12, w: 0.09, cap: 16, cols: [0xf4f4f4, 0xe9e9e9] },
  bus: { L: 12.0, W: 2.55, v: 10.5, w: 0.05, cap: 10, cols: [0xf4f4f4] },
  truck: { L: 5.3, W: 2.0, v: 11, w: 0.04, cap: 10, cols: [0xf4f4f4, 0x2c6fd1, 0xd23a2a] },
};

export class Traffic {
  constructor(scene, world, track, opts = {}) {
    this.scene = scene; this.world = world; this.track = track; this.city = world.city;
    this.q = opts.quality || 'high'; this.rnd = mulberry(77);
    this.target = { high: 70, mid: 45, low: 24 }[this.q] || 60;
    this.cars = []; this.peds = []; this.trams = [];
    this._lanes(); this._meshes(); this._pedMeshes();
    this.night = 0;
  }
  // ---------- şerit ön işleme: uzunluk, tramvay hattı ile çakışma bölgeleri ----------
  _lanes() {
    const TI = this.world.TI, sigs = this.world.signals;
    this.lanes = this.city.lanes.filter(l => l.pts.length > 2).map((l, li) => {
      const P = l.pts, acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
      // tramvay koridoru ile kesişim: ana hat (lat 0) ve karşı hat (lat ≈ −4..−6) arası ±3 m
      const zones = []; let cur = null, run = 0, bad = false;
      for (let i = 0; i < P.length; i++) {
        const n = TI.near(P[i][0], P[i][2], 12); const inC = n && n.lat < 3.2 && n.lat > this.world.otherOff(n.s) - 3.2;
        if (n && n.lat < 2.6 && n.lat > this.world.otherOff(n.s) - 2.6) { if (++run * 6 > 30) bad = true; } else run = 0;
        if (inC) { if (!cur) cur = { i0: i, i1: i, s0: n.s, s1: n.s }; cur.i1 = i; cur.s0 = Math.min(cur.s0, n.s); cur.s1 = Math.max(cur.s1, n.s); }
        else if (cur) { zones.push(cur); cur = null; }
      }
      if (cur) zones.push(cur);
      const cz = [];
      for (const z of zones) {
        const t0 = acc[Math.max(0, z.i0 - 1)], t1 = acc[Math.min(P.length - 1, z.i1 + 1)], s = (z.s0 + z.s1) / 2;
        if (t1 - t0 > 40) continue; // hatla paralel uzun bölüm: durma çizgisi yok
        let sig = null, bd = 30; for (const g of sigs) { const d = Math.abs(g.s - s); if (d < bd) { bd = d; sig = g; } }
        cz.push({ t0, t1, s0: z.s0 - 3, s1: z.s1 + 3, s, sig });
      }
      let cx = 0, czz = 0; for (const p of P) { cx += p[0]; czz += p[2]; }
      return { bad, P, acc, len: acc[acc.length - 1], zones: cz, cx: cx / P.length, cz: czz / P.length, major: l.w > 9, name: l.name, cars: [], next: null };
    }).filter(l => l.len > 25 && !l.bad);
    // şerit sonu → devam eden şerit (uç noktası 8 m içinde başlayan)
    const starts = this.lanes.map(l => l.P[0]);
    for (const l of this.lanes) { const e = l.P[l.P.length - 1], c = []; this.lanes.forEach((m, j) => { if (m !== l && Math.hypot(starts[j][0] - e[0], starts[j][2] - e[2]) < 8) c.push(m); }); l.next = c; }
  }
  _meshes() {
    this.V = {};
    const body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.4 });
    this.lampMat = new THREE.MeshBasicMaterial({ vertexColors: true }); this.lampMat.color.setScalar(0.55);
    for (const [k, t] of Object.entries(TYPES)) {
      const g = vehicleGeo(k), cap = Math.round(t.cap * (this.q === 'low' ? 0.5 : 1));
      const mk = (geo, mat, sh) => { const im = new THREE.InstancedMesh(geo, mat, cap); im.count = 0; im.frustumCulled = false; im.castShadow = sh; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im); return im; };
      this.V[k] = { body: mk(g.body, body, this.q !== 'low'), dark: mk(g.dark, dark, false), lamp: mk(g.lamp, this.lampMat, false), cap, n: 0 };
      this.V[k].body.setColorAt(0, new THREE.Color(1, 1, 1));
    }
    this.wet = body;
  }
  _pedMeshes() {
    const g = personGeo(), MAX = this.q === 'low' ? 60 : 140; this.PMAX = MAX;
    const mk = (geo, rough = 0.85) => { const m = new THREE.MeshStandardMaterial({ roughness: rough, emissive: 0x111111 }); const im = new THREE.InstancedMesh(geo, m, MAX); im.count = 0; im.frustumCulled = false; im.castShadow = this.q === 'high'; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im); return im; };
    this.P = { shirt: mk(g.shirt), pants: mk(g.pants), skin: mk(g.skin, 0.6), hair: mk(g.hair, 0.9), face: mk(g.face, 0.7) };
    this.P.face.material.color.setHex(0x1c1410);
    const umb = new THREE.ConeGeometry(0.55, 0.22, 10, 1, true); umb.translate(0, 2.0, 0); const st = new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4); st.translate(0.0, 1.6, 0);
    this.P.umb = mk(mergeGeometries([umb.toNonIndexed(), st.toNonIndexed()]), 0.6); this.P.umb.material.side = THREE.DoubleSide;
  }
  // ---------- yapay zekâ tramvayları ----------
  _otherTrack() {
    if (this._ot) return this._ot;
    const w = this.world, tr = this.track;
    return this._ot = { pos: (s, o = new V()) => w.worldAt(s, w.otherOff(s), 0, o), tangent: (s, o = new V()) => { const a = w.worldAt(s - 1, w.otherOff(s - 1), 0), b = w.worldAt(s + 1, w.otherOff(s + 1), 0); return o.subVectors(b, a).normalize(); }, radius: s => tr.radius(s) };
  }
  addTram(dir, s, units = 1, state = 'run') {
    const t = new Tram({ units, lod: true }); this.scene.add(t.group);
    t.group.traverse(o => { if (o.isMesh) { o.castShadow = this.q !== 'low'; } });
    const ai = { t, dir, s, v: dir > 0 ? 0 : 0, state, dwell: 0, units, len: t.length, lastSt: null, id: this.trams.length };
    t.setDest(dir > 0 ? 'Bağcılar' : 'Kabataş'); t.setHeadlights(1);
    this.trams.push(ai); return ai;
  }
  _aiTram(ai, dt, game) {
    const w = this.world, tr = this.track, sts = tr.stations, half = w.P_LEN / 2;
    // hedef: sonraki durak durma noktası (yönüne göre)
    let next = null;
    for (const st of sts) { const mark = ai.dir > 0 ? st.s + half - 2 : st.s - half + 2; const d = (mark - ai.s) * ai.dir; if (d > -0.5 && st !== ai.lastSt && (!next || d < next.d)) next = { st, mark, d }; }
    if (ai.state === 'dwell') {
      ai.dwell -= dt; ai.t.setDoors(ai.dir > 0 ? (ai.lastSt.type === 'island' ? 'L' : 'R') : (ai.lastSt.type === 'island' ? 'L' : 'R'), ai.dwell > 3);
      if (ai.dwell <= 0) ai.state = 'run';
    } else {
      let vt = w.limitAt(ai.s) / 3.6 * 0.92;
      // ilerideki hız düşüşü
      for (let x = 4; x < 80; x += 8) { const l = w.limitAt(ai.s + ai.dir * x) / 3.6; vt = Math.min(vt, Math.sqrt(l * l + 2 * 0.8 * x)); }
      if (next) vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 0.9 * (next.d - 0.3))));
      // önündeki tramvay (aynı yön) + oyuncu (aynı hat)
      for (const o of this.trams) if (o !== ai && o.dir === ai.dir) { const gap = (o.s - ai.s) * ai.dir - o.len; if (gap > 0 && gap < 150) vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 0.9 * (gap - 15)))); }
      if (ai.dir > 0 && game) { const gap = game.dyn.s - game.dyn.length - ai.s; if (gap > -2 && gap < 150) vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 0.9 * (gap - 15)))); }
      // sinyal (aynı yön, DUR)
      if (ai.dir > 0) for (const g of w.signals) { const d = g.at - ai.s; if (d > 0 && d < 60 && g.state === 'stop') vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * 0.9 * (d - 2)))); }
      const a = vt > ai.v ? Math.min(1.0, (vt - ai.v) * 1.5) : Math.max(-1.3, (vt - ai.v) * 2.5);
      ai.v = Math.max(0, ai.v + a * dt); ai.s += ai.dir * ai.v * dt;
      if (next && next.d < 0.6 && ai.v < 0.3) { ai.v = 0; ai.state = 'dwell'; ai.dwell = 18 + Math.random() * 12; ai.lastSt = next.st; }
    }
    ai.t.update(dt, ai.v);
    ai.t.place(ai.dir > 0 ? tr : this._otherTrack(), ai.s, ai.dir, dt, { v: ai.v * ai.dir, a: 0, latAcc: 0 });
  }
  _tramsUpdate(dt, game) {
    const tr = this.track, gs = game.dyn.s;
    for (const ai of this.trams) this._aiTram(ai, dt, game);
    // uçlardan çıkanlar: kaldır
    for (let i = this.trams.length - 1; i >= 0; i--) { const ai = this.trams[i]; if ((ai.dir < 0 && ai.s < 30) || (ai.dir > 0 && ai.s > tr.len - 12)) { this.scene.remove(ai.t.group); this.trams.splice(i, 1); } }
    // karşı yönden yeni tramvay (Sirkeci ucundan) ~4–6 dakikada bir
    this._spawnT = (this._spawnT ?? 60) - dt * (game.timeScale > 1 ? Math.min(game.timeScale, 8) : 1);
    if (this._spawnT <= 0 && this.trams.filter(t => t.dir < 0).length < 3) { this._spawnT = 240 + Math.random() * 120; this.addTram(-1, tr.len - 14, game.dyn.coupled); }
    // çarpışma: önde giden tramvay
    for (const ai of this.trams) if (ai.dir > 0) {
      const gap = ai.s - ai.len - gs; if (gap < 0.3 && gap > -6 && game.dyn.v > ai.v + 0.2) { const rel = (game.dyn.v - ai.v) * 3.6; game.dyn.v = ai.v; game.collide?.('önde giden tramvay', rel); }
    }
  }
  _occupied(s0, s1, game) { // hat koridorunda [s0,s1] aralığında tramvay var mı (+yaklaşan)
    const d = game.dyn; if (d.s + 2 > s0 && d.s - d.length - 2 < s1) return true;
    if (d.v > 1 && s0 - d.s > 0 && s0 - d.s < Math.max(15, d.v * 5)) return true;
    for (const ai of this.trams) { const h = ai.s, t = ai.s - ai.dir * ai.len, lo = Math.min(h, t), hi = Math.max(h, t); if (hi + 2 > s0 && lo - 2 < s1) return true; const ah = (s0 - h) * ai.dir; if (ai.v > 1 && ah > 0 && ah < ai.v * 5) return true; }
    return false;
  }
  // ---------- tramvay öncelikli sinyaller ----------
  _signals(dt, game) {
    const w = this.world, d = game.dyn;
    for (const g of w.signals) {
      g.ph ??= 'car'; g.t = (g.t || 0) + dt;
      // istek: oyuncu (≤130 m, kapılar kapalı) veya YZ tramvayları
      let req = false;
      const dd = g.at - d.s; if (dd > -2 && dd < 130 && !game.doorsOpen() && (d.v > 0.5 || game.notch > 8 || dd < 40)) req = true;
      for (const ai of this.trams) { const a = ai.dir > 0 ? g.at - ai.s : ai.s - (g.s + 9); if (a > -2 && a < 110 && ai.state === 'run') req = true; }
      const occ = (d.s > g.s - 10 && d.s - d.length < g.s + 8) || this.trams.some(ai => { const lo = Math.min(ai.s, ai.s - ai.dir * ai.len), hi = Math.max(ai.s, ai.s - ai.dir * ai.len); return hi > g.s - 10 && lo < g.s + 8; });
      switch (g.ph) {
        case 'car': if (req && g.t > 7) { g.ph = 'amber'; g.t = 0; } break;
        case 'amber': if (g.t > 3) { g.ph = 'allred'; g.t = 0; } break;
        case 'allred': if (g.t > 1.2) { g.ph = 'tram'; g.t = 0; } break;
        case 'tram': if ((!req && !occ && g.t > 4) || (g.t > 32 && !occ)) { g.ph = 'clear'; g.t = 0; } break;
        case 'clear': if (g.t > 2.5) { g.ph = 'car'; g.t = 0; } break;
      }
      w.setSignal(g, g.ph === 'tram' ? 'go' : 'stop', g.ph === 'car' ? 'green' : g.ph === 'amber' ? 'amber' : 'red');
    }
  }
  // ---------- araçlar ----------
  _spawnCar(focus, far = false) {
    const r = this.rnd, near = this.lanes.filter(l => Math.hypot(l.cx - focus.x, l.cz - focus.z) < 420 + l.len / 2);
    if (!near.length) return;
    const l = near[(r() * near.length) | 0];
    let t = r() * l.len;
    const p = this._lanePos(l, t, new V()); const dist = p.distanceTo(focus);
    if (dist > 420 || (dist < 70 && !far)) return;
    for (const c of l.cars) if (Math.abs(c.t - t) < 14) return;
    let type = 'sedan'; { let u = r(), acc = 0; for (const [k, tt] of Object.entries(TYPES)) { acc += tt.w; if (u < acc) { type = k; break; } } }
    if (type === 'bus' && !l.major) type = 'van';
    const T = TYPES[type];
    if (this.cars.filter(c => c.type === type).length >= this.V[type].cap) return;
    const car = { lane: l, t, v: T.v * (0.6 + r() * 0.3), v0: T.v * (l.major ? 1 : 0.75) * (0.85 + r() * 0.3), type, L: T.L, W: T.W, col: T.cols[(r() * T.cols.length) | 0], x: 0, z: 0, y: 0, yaw: 0, hit: 0, honk: 0 };
    l.cars.push(car); this.cars.push(car);
  }
  _lanePos(l, t, out) {
    const A = l.acc, P = l.P; let i = 0, j = A.length - 1;
    while (j - i > 1) { const m = (i + j) >> 1; if (A[m] <= t) i = m; else j = m; }
    const f = (t - A[i]) / Math.max(1e-3, A[j] - A[i]), a = P[i], b = P[j];
    out.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f); out.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
    return out;
  }
  _carsUpdate(dt, game, focus) {
    const tmp = new V(), r = this.rnd;
    // doldur
    for (let k = 0; k < 3 && this.cars.length < this.target; k++) this._spawnCar(focus, this._warm);
    for (const l of this.lanes) if (l.cars.length > 1) l.cars.sort((a, b) => a.t - b.t);
    const d = game.dyn;
    for (const l of this.lanes) {
      const cs = l.cars;
      for (let k = cs.length - 1; k >= 0; k--) {
        const c = cs[k];
        if (c.hit > 0) { c.hit -= dt; c.v = Math.max(0, c.v - 6 * dt); }
        // lider
        let gap = 1e9, dv = 0;
        const lead = cs[k + 1]; if (lead) { gap = lead.t - lead.L / 2 - (c.t + c.L / 2); dv = c.v - lead.v; }
        else if (l.next.length && c.t > l.len - 40) { const nl = c.nextLane || (c.nextLane = l.next[(r() * l.next.length) | 0]); const f = nl.cars[0]; if (f) { gap = l.len - c.t + f.t - f.L / 2 - c.L / 2; dv = c.v - f.v; } }
        // durma çizgileri (tramvay geçitleri)
        for (const z of l.zones) {
          const toStop = z.t0 - 2.5 - (c.t + c.L / 2); if (toStop < -1 || toStop > 90) continue;
          let stop = false;
          if (z.sig) { const cs_ = z.sig.car; stop = cs_ === 'red' || (cs_ === 'amber' && toStop > c.v * c.v / 6); }
          if (!stop && this._occupied(z.s0, z.s1, game)) stop = true;
          if (stop && toStop < gap) { gap = Math.max(0.01, toStop); dv = c.v; }
        }
        // IDM
        const a0 = 1.6, b = 2.4, s0 = 2.2, T = 1.2, v0 = c.v0;
        const ss = s0 + Math.max(0, c.v * T + c.v * dv / (2 * Math.sqrt(a0 * b)));
        let a = a0 * (1 - Math.pow(c.v / v0, 4) - (gap < 1e8 ? (ss / Math.max(0.1, gap)) ** 2 : 0));
        a = Math.max(-7, Math.min(a0, a));
        if (c.hit > 0) a = Math.min(a, 0);
        c.v = Math.max(0, c.v + a * dt); c.t += c.v * dt;
        // korna: tramvay geçitte bekletiyorsa (eğlence)
        if (c.v < 0.2 && gap < 6 && (c.honk -= dt) < 0) { c.honk = 25 + r() * 40; if (r() < 0.12 && focus.distanceToSquared(tmp.set(c.x, c.y, c.z)) < 120 * 120) game.sound?.carHorn?.(Math.min(1, 30 / Math.max(10, Math.sqrt(focus.distanceToSquared(tmp))))); }
      }
    }
    // şerit sonu → devam / kaldır, konum güncelle, çarpışma
    const hd = d.s, tl = d.s - d.length, TI = this.world.TI;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i]; let l = c.lane;
      if (c.t > l.len) {
        const li = l.cars.indexOf(c); if (li >= 0) l.cars.splice(li, 1);
        const nl = c.nextLane || (l.next.length ? l.next[(r() * l.next.length) | 0] : null);
        if (nl) { c.t -= l.len; c.lane = nl; c.nextLane = null; nl.cars.unshift(c); l = nl; } else { this.cars.splice(i, 1); continue; }
      }
      const p = this._lanePos(l, c.t, tmp); c.x = p.x; c.y = p.y; c.z = p.z; c.yaw = p.yaw;
      if (p.distanceToSquared(focus) > 480 * 480) { l.cars.splice(l.cars.indexOf(c), 1); this.cars.splice(i, 1); continue; }
      // tramvay ile çarpışma (oyuncu)
      const n = TI.near(c.x, c.z, 8);
      if (n && Math.abs(n.lat) < 1.33 + c.W / 2 + 0.1 && n.s < hd + c.L / 2 && n.s > tl - c.L / 2 && c.hit <= 0) {
        const kmh = Math.abs(d.v) * 3.6 + c.v * 1.5;
        if (kmh > 1.5) { c.hit = 30; c.v = 0; c.t -= 1.5; game.collide?.(c.type === 'bus' ? 'İETT otobüsü' : c.type === 'taxi' ? 'taksi' : 'araç', kmh); if (Math.abs(d.v) > 0.5) d.v *= c.type === 'bus' ? 0.4 : 0.75; }
      }
    }
  }
  // ---------- yayalar ----------
  _pedsUpdate(dt, game, focus) {
    const tr = this.track, w = this.world, d = game.dyn, r = this.rnd;
    const xs = tr.d.xings || [];
    this._pedT = (this._pedT || 0) - dt;
    if (this._pedT <= 0 && this.peds.length < this.PMAX - 6) {
      this._pedT = 0.6 + r() * 1.2;
      // geçit seç (oyuncunun ±300 m'si)
      const cand = xs.filter(x => Math.abs(x.s - d.s) < 300);
      if (cand.length) {
        const x = cand[(r() * cand.length) | 0], from = r() < 0.5 ? 1 : -1, oo = w.otherOff(x.s);
        const n = 1 + (r() < 0.3 ? (r() * 3) | 0 : 0), jay = r() < 0.08;
        for (let k = 0; k < n; k++) this.peds.push(this._mkPed({ kind: 'cross', s: x.s + (r() - 0.5) * 3, lat: from > 0 ? 6 + r() * 2 : oo - 6 - r() * 2, tlat: from > 0 ? oo - 6.5 - r() * 2 : 6.5 + r() * 2, jay, wait: 0 }));
      }
      // kaçak geçiş (Eminönü – Karaköy kalabalık bölgeler)
      if (r() < 0.12) { const s = d.s + 40 + r() * 160, busy = (s > 2780 && s < 3000) || (s > 2100 && s < 2240) || (s > 1450 && s < 1520); if (busy && s < tr.len - 20) { const oo = w.otherOff(s), from = r() < 0.5 ? 1 : -1; this.peds.push(this._mkPed({ kind: 'cross', s, lat: from > 0 ? 7 : oo - 7, tlat: from > 0 ? oo - 7 : 7, jay: true, wait: 0 })); } }
      // kaldırım yürüyenleri
      const sw = this.peds.filter(p => p.kind === 'walk').length;
      if (sw < (this.q === 'low' ? 18 : 46)) { const s = Math.max(10, Math.min(tr.len - 10, d.s + (r() - 0.3) * 400)); const side = r() < 0.5 ? 1 : -1, lat = side > 0 ? 8 + r() * 3 : w.otherOff(s) - 8 - r() * 3; if (!this.city.insideBuilding?.(...this._xz(s, lat))) this.peds.push(this._mkPed({ kind: 'walk', s, lat, dir: r() < 0.5 ? 1 : -1 })); }
    }
    const hd = d.s, tl = d.s - d.length, bellNear = game.bellOn || game.horn;
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i]; p.ph += dt * p.sp * 6;
      if (p.down > 0) { p.down -= dt; if (p.down <= 0) this.peds.splice(i, 1); continue; }
      if (p.kind === 'walk') { p.s += p.dir * p.sp * dt; p.yaw = p.dir > 0 ? 0 : Math.PI; if (Math.abs(p.s - d.s) > 320 || p.s < 2 || p.s > tr.len - 2) this.peds.splice(i, 1); continue; }
      // geçiş: rayın önündeyken tramvay yaklaşıyorsa bekle (kaçak geçen hariç; zil duyunca durur/koşar)
      if ((p.waitT > 45 && Math.abs(p.s - d.s) > 60) || Math.abs(p.s - d.s) > 350) { this.peds.splice(i, 1); continue; } // vazgeçti / uzakta kaldı
      const dirL = Math.sign(p.tlat - p.lat), oo = w.otherOff(p.s);
      const onTrack = lat => lat < 2.2 && lat > oo - 2.2;
      const nextLat = p.lat + dirL * p.sp * dt;
      const tramDist = p.s - hd; // + ise tramvay yaklaşıyor
      // geçiş süresi: rayları tamamen temizleyene kadar (+ güven payı); hareketsiz tramvayın da önüne yakın mesafede atlamaz
      const crossT = Math.min(16, Math.abs(p.tlat - p.lat) / Math.max(0.8, p.sp)) + 2.5;
      // burun geçtikten sonra da gövde boyunca bekle (−uzunluk)
      const body = tramDist <= -2 && tramDist > -(d.length + 3);
      const danger = tramDist > -2 && (d.v > 0.3 ? tramDist < Math.max(25, d.v * crossT + 8) : tramDist < 7 && game.notch > 1);
      const aiHere = (ai, tc) => { const dd = (p.s - ai.s) * ai.dir; return (dd <= -2 && dd > -(ai.len + 3)) || (dd > -2 && dd < Math.max(30, ai.v * tc + 8) && ai.v > 0.5); };
      const aiDanger = this.trams.some(ai => aiHere(ai, crossT));
      // hat zarfına (gövde ±1.33 + pay) adım: o hatta tramvay varsa/geliyorsa hatlar arasında bekle
      const env = 1.75, enterOur = Math.abs(p.lat) >= env && Math.abs(nextLat) < env, enterOth = Math.abs(p.lat - oo) >= env && Math.abs(nextLat - oo) < env;
      const tc1 = env * 2 / Math.max(0.8, p.sp) + 1.5;
      const ourBlock = body || (tramDist > -2 && d.v > 0.3 && tramDist < d.v * tc1 + 6 && (!p.jay || bellNear)) || this.trams.some(ai => ai.dir > 0 && aiHere(ai, tc1));
      const othBlock = this.trams.some(ai => ai.dir < 0 && aiHere(ai, tc1));
      if ((enterOur && ourBlock) || (enterOth && othBlock)) { p.waitT = (p.waitT || 0) + dt; continue; }
      if (!onTrack(p.lat) && onTrack(nextLat) && (((danger || aiDanger) && (!p.jay || (bellNear && tramDist < 45))))) { p.waitT = (p.waitT || 0) + dt; p.yaw = Math.atan2(dirL, 0) ; continue; }
      if (onTrack(p.lat) && bellNear && danger && tramDist < 45) p.sp = Math.max(p.sp, 2.6); // zil: koş
      p.lat = nextLat; p.yaw = dirL > 0 ? Math.PI / 2 : -Math.PI / 2;
      if ((p.tlat - p.lat) * dirL <= 0) { this.peds.splice(i, 1); continue; }
      // çarpma
      if (Math.abs(p.lat) < 1.45 && p.s < hd + 0.4 && p.s > tl && Math.abs(d.v) > 0.6) { p.down = 12; p.fall = 0; game.collide?.('yaya', Math.abs(d.v) * 3.6); d.v *= 0.9; }
    }
  }
  _xz(s, lat) { const v = this.world.worldAt(s, lat, 0); return [v.x, v.z]; }
  _mkPed(o) { const r = this.rnd; return Object.assign({ ph: r() * 6, sp: 1.1 + r() * 0.5, sc: 0.9 + r() * 0.18, shirt: SHIRTS[(r() * SHIRTS.length) | 0], pants: PANTS[(r() * PANTS.length) | 0], skin: SKIN[(r() * SKIN.length) | 0], hair: HAIR[(r() * HAIR.length) | 0], down: 0, umb: r() < 0.7 }, o); }
  pedAhead(s, dist) { for (const p of this.peds) if (p.kind === 'cross' && p.s > s && p.s - s < dist && p.lat < 4 && p.lat > this.world.otherOff(p.s) - 4) return p; return null; }
  // ---------- çizim ----------
  _draw(night, wx) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new V(1, 1, 1), pos = new V(), col = new THREE.Color(), up = new V(0, 1, 0);
    for (const k in this.V) this.V[k].n = 0;
    for (const c of this.cars) {
      const Vt = this.V[c.type]; if (Vt.n >= Vt.cap) continue;
      q.setFromAxisAngle(up, c.yaw + (c.hit > 0 ? Math.sin(c.t) * 0.3 : 0)); pos.set(c.x, c.y + 0.02, c.z); m.compose(pos, q, sc);
      const i = Vt.n++; Vt.body.setMatrixAt(i, m); Vt.dark.setMatrixAt(i, m); Vt.lamp.setMatrixAt(i, m); Vt.body.setColorAt(i, col.setHex(c.col));
    }
    for (const k in this.V) { const Vt = this.V[k]; for (const im of [Vt.body, Vt.dark, Vt.lamp]) { im.count = Vt.n; im.instanceMatrix.needsUpdate = true; } if (Vt.body.instanceColor) Vt.body.instanceColor.needsUpdate = true; }
    this.lampMat.color.setScalar(0.5 + night * 1.4);
    // yayalar
    const P = this.P, n = Math.min(this.PMAX, this.peds.length); let nu = 0;
    for (let i = 0; i < n; i++) {
      const p = this.peds[i], wp = this.world.worldAt(p.s, p.lat, 0.04, pos), fr = this.world.frame(p.s).f, head = Math.atan2(fr.x, fr.z);
      const walk = Math.sin(p.ph);
      q.setFromAxisAngle(up, head + p.yaw);
      if (p.down > 0) q.multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), Math.min(1.45, (12 - p.down) * 6)));
      sc.set(p.sc, p.sc * (1 + Math.abs(walk) * 0.012), p.sc); wp.y += p.down > 0 ? 0.15 : Math.abs(walk) * 0.025;
      m.compose(wp, q, sc);
      for (const k of ['shirt', 'pants', 'skin', 'hair']) { P[k].setMatrixAt(i, m); P[k].setColorAt(i, col.setHex(p[k])); }
      P.face.setMatrixAt(i, m);
      if (wx === 'rain' && p.umb && p.down <= 0) { P.umb.setMatrixAt(nu, m); P.umb.setColorAt(nu++, col.setHex([0x1a1a1a, 0x2b3f8c, 0x8c1f2b, 0x225533, 0x555555][i % 5])); }
    }
    sc.set(1, 1, 1);
    for (const k of ['shirt', 'pants', 'skin', 'hair', 'face']) { P[k].count = n; P[k].instanceMatrix.needsUpdate = true; if (P[k].instanceColor) P[k].instanceColor.needsUpdate = true; }
    P.umb.count = nu; P.umb.instanceMatrix.needsUpdate = true; if (P.umb.instanceColor) P.umb.instanceColor.needsUpdate = true;
  }
  init(game, focus) {
    // başlangıç: araçları her yere serp, YZ tramvayları yerleştir
    this._warm = true; for (let i = 0; i < 400 && this.cars.length < this.target; i++) this._spawnCar(focus, true); this._warm = false;
    const tr = this.track, gs = game.dyn.s, u = game.dyn.coupled;
    const ahead = tr.stations.find(st => st.s > gs + 250);
    if (ahead) { const a = this.addTram(1, ahead.s + this.world.P_LEN / 2 - 2, u, 'dwell'); a.dwell = 25; a.lastSt = ahead; }
    this.addTram(-1, Math.min(tr.len - 30, gs + 900), u);
    this.addTram(-1, Math.min(tr.len - 30, gs + 2300), u);
  }
  update(dt, game, focus) {
    this._signals(dt, game);
    this._tramsUpdate(dt, game);
    this._carsUpdate(dt, game, focus);
    this._pedsUpdate(dt, game, focus);
    this._draw(game.sky ? game.sky.nightK : 0, game.weather);
    this.wet.roughness = game.weather === 'rain' ? 0.12 : 0.32;
  }
}
