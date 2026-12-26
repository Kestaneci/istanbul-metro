// M4 dünyası: TBM tüneli, kutu tünel, istasyon tonozları; 100 m'lik parçalar halinde akış (streaming).
import * as THREE from 'three';
import * as T from './tex.js';
import { styleFor } from './stations_m4.js';
import { roundedBox, mergeStatic } from './geo.js';

const CH = 100;              // parça uzunluğu (m)
const P_LEN = 186;           // peron uzunluğu (8 vagon)
const ST_PAD = 6;            // peron sonundaki duvar payı
const BOX = 45;              // istasyon uçlarındaki kutu tünel uzunluğu
const GAUGE = 1.435;

// ---------- ortak malzemeler ----------
let M = null;
function mats() {
  if (M) return M;
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });
  const tc = T.tunnelConcrete(); tc.repeat.set(2, 1);
  M = {
    tunnel: std({ map: tc, color: 0xd8d4cc, roughness: 0.92, side: THREE.DoubleSide }),
    shot: std({ map: T.shotcrete(), color: 0x9c9890, roughness: 1, side: THREE.DoubleSide }),
    boxWall: std({ map: T.shotcrete('#55534e'), color: 0xc9c5bc, roughness: 0.95, side: THREE.DoubleSide }),
    slab: std({ map: T.slabConcrete(), color: 0xa9a59c, roughness: 0.95, side: THREE.DoubleSide }),
    invert: std({ map: T.slabConcrete(), color: 0x6d6a64, roughness: 1, side: THREE.DoubleSide }),
    rail: new THREE.MeshStandardMaterial({ color: 0x6d6660, metalness: 0.7, roughness: 0.45 }),
    railHead: new THREE.MeshStandardMaterial({ color: 0xc9cdd2, metalness: 0.95, roughness: 0.18 }),
    block: std({ color: 0x77736b, roughness: 0.95 }),
    clip: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, metalness: 0.5, roughness: 0.6 }),
    alu: new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 0.8, roughness: 0.35 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb87a4b, metalness: 0.9, roughness: 0.3 }),
    cable: std({ color: 0x1b1b1b, roughness: 0.7 }),
    cableRed: std({ color: 0x7a1d17, roughness: 0.7 }),
    pipe: std({ color: 0x8b1c1c, roughness: 0.5, metalness: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x8a8d90, metalness: 0.75, roughness: 0.4 }),
    yellowRail: std({ color: 0xd7b21a, roughness: 0.6 }),
    lampHousing: std({ color: 0x555555, roughness: 0.6 }),
    lampGlow: new THREE.MeshBasicMaterial({ color: 0xfff3dc }),
    ledRed: new THREE.MeshBasicMaterial({ color: 0xff2030 }),
    ledGreen: new THREE.MeshBasicMaterial({ color: 0x20ff80 }),
    ledOff: new THREE.MeshBasicMaterial({ color: 0x220808 }),
    ledBlue: new THREE.MeshBasicMaterial({ color: 0x3050ff }),
    black: std({ color: 0x151515, roughness: 0.6 }),
    doorGreen: std({ color: 0x2e6b46, roughness: 0.6 }),
    exitSign: new THREE.MeshBasicMaterial({ map: T.textPanel(['ACİL ÇIKIŞ  ⟶'], { w: 256, h: 64, bg: '#0a8a3c', fg: '#fff', font: 'bold 30px Arial' }) }),
    white: std({ color: 0xf2f2f0, roughness: 0.5 }),
    platformEdge: std({ color: 0x4a4a4a, roughness: 0.9 }),
    tactile: std({ map: T.tactile(), roughness: 0.7 }),
    redEdge: std({ color: 0xb22424, roughness: 0.75 }),
    blueEdge: std({ color: 0x1f8fd6, roughness: 0.75 }),
    ceilingLight: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }),
    bench: new THREE.MeshStandardMaterial({ color: 0xa36b3a, roughness: 0.6 }),
    vault: std({ map: T.shotcrete('#2c2b29'), color: 0x8a8781, roughness: 1, side: THREE.DoubleSide }),
    buffer: std({ color: 0xd8b31d, roughness: 0.5, metalness: 0.2 }),
    bufferRed: std({ color: 0xb0201a, roughness: 0.5 }),
    shotSt: std({ map: T.shotcrete('#4a4844'), color: 0xb5b0a6, roughness: 0.95, emissive: 0x2a2926, side: THREE.DoubleSide }),
    skirt: std({ color: 0x3b3a38, roughness: 0.3, side: THREE.DoubleSide }),
    voidCeil: std({ color: 0x141414, roughness: 1, side: THREE.DoubleSide }),
    baffle: std({ color: 0x1a1b1c, roughness: 0.6, metalness: 0.3, emissive: 0x060606 }),
    coping: std({ color: 0x9a9893, roughness: 0.8, emissive: 0x222120, side: THREE.DoubleSide }),
    greyBand: std({ color: 0x6d6f72, roughness: 0.7, emissive: 0x1a1b1c, side: THREE.DoubleSide }),
    stainless: new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 0.9, roughness: 0.28, emissive: 0x303234 }),
    fireRed: std({ color: 0xc0151c, roughness: 0.4, emissive: 0x3a0405 }),
    helpYellow: std({ color: 0xf2c230, roughness: 0.45, emissive: 0x3a2e08 }),
  };
  return M;
}
const styleMats = new Map();
function smat(name) {
  if (styleMats.has(name)) return styleMats.get(name);
  const st = styleFor(name);
  const emis = (c, k = 0.22) => new THREE.Color(c).multiplyScalar(k);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, ...o });
  const wt = T.wallTile(st.wall, st.joint, 2, 4, name.length); wt.repeat.set(1 / 1.2, 1 / 2.4);
  const fl = st.floorWood ? T.wood('#c6a57b', 3) : T.floorStone(st.floor, 4, name.length); fl.repeat.set(1 / 2.4, 1 / 2.4);
  const cp = T.ceilingPanel(st.ceil); cp.repeat.set(1 / 1.2, 1 / 1.2);
  let accTex;
  const a = st.accent;
  if (a.type === 'mosaic') accTex = T.mosaic(a.colors, name.length);
  else if (a.type === 'checker') accTex = T.checker(a.colors, 6, 6, name.length);
  else if (a.type === 'wood') accTex = T.wood(a.base, 5);
  if (accTex) accTex.repeat.set(1 / 3, 1 / 3);
  let pilTex; const p = st.pillars;
  if (p.type === 'mosaic') pilTex = T.mosaic(p.colors, name.length + 3);
  else if (p.type === 'checker') pilTex = T.checker(p.colors, 4, 8, name.length + 2);
  const m = {
    st,
    wall: std({ map: wt, roughness: 0.25, emissive: emis(st.wall, 0.42), emissiveMap: wt, side: THREE.DoubleSide }),
    band: std({ color: st.band, roughness: 0.5, emissive: emis(st.band, 0.35), side: THREE.DoubleSide }),
    floor: std({ map: fl, roughness: 0.3, emissive: emis(st.floor, 0.34), emissiveMap: fl, side: THREE.DoubleSide }),
    ceil: std({ map: cp, roughness: 0.7, emissive: emis(st.ceil, 0.5), emissiveMap: cp, side: THREE.DoubleSide }),
    accent: accTex ? std({ map: accTex, roughness: 0.3, emissive: new THREE.Color(0x777777), emissiveMap: accTex, side: THREE.DoubleSide })
      : std({ color: a.color, roughness: 0.4, emissive: emis(a.color, 0.2), side: THREE.DoubleSide }),
    pillar: pilTex ? std({ map: pilTex, roughness: 0.35, emissive: new THREE.Color(0x666666), emissiveMap: pilTex })
      : std({ color: p.color, roughness: 0.4, emissive: emis(p.color, 0.15) }),
    sign: new THREE.MeshBasicMaterial({ map: T.stationSignRed(name) }),
  };
  // v2
  const v = st.v2;
  const bt = T.bigTile(v.tile, v.joint, name.length);
  m.tile = std({ map: bt, roughness: 0.16, metalness: 0.0, emissive: new THREE.Color(v.tile).multiplyScalar(0.2), emissiveMap: bt, side: THREE.DoubleSide });
  const gt = T.granite(v.floor, name.length + 7);
  m.granite = std({ map: gt, roughness: 0.2, metalness: 0.0, emissive: new THREE.Color(v.floor).multiplyScalar(0.2), emissiveMap: gt, side: THREE.DoubleSide });
  const pk = v.ceil === 'grid' ? T.ceilingPanel(v.ceilCol) : T.ceilPlank(v.ceilCol);
  m.ceil2 = std({ map: pk, roughness: 0.6, emissive: new THREE.Color(v.ceilCol).multiplyScalar(0.32), emissiveMap: pk, side: THREE.DoubleSide });
  m.slat = std({ map: T.wood(v.ceilCol, 7), color: 0xffffff, roughness: 0.55, emissive: new THREE.Color(v.ceilCol).multiplyScalar(0.28) });
  m.fascia = std({ color: v.ceil === 'slats' ? 0x2a2b2d : 0xe9e9e6, roughness: 0.5, emissive: v.ceil === 'slats' ? 0x0b0b0c : 0x5a5a58, side: THREE.DoubleSide });
  m.band2 = v.band ? std({ color: v.band, roughness: 0.35, emissive: new THREE.Color(v.band).multiplyScalar(0.25), side: THREE.DoubleSide }) : null;
  m.edgeCol = std({ color: v.edge === 'blue' ? 0x1f8fd6 : 0xc22a2a, roughness: 0.6, emissive: v.edge === 'blue' ? 0x0a2f48 : 0x3a0c0c, side: THREE.DoubleSide });
  m.portal = v.portal === 'black' ? std({ color: 0x161718, roughness: 0.35, metalness: 0.2, emissive: 0x050505 }) : std({ color: 0xb9bdc1, roughness: 0.25, metalness: 0.85, emissive: 0x2a2b2c });
  styleMats.set(name, m);
  return m;
}

// ---------- geometri yardımcıları ----------
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
function frameAt(track, s, roll) {
  track.pos(s, _p); track.tangent(s, _f);
  _r.set(_f.z, 0, -_f.x).normalize().multiplyScalar(-1); // sağ (yatay)
  _r.crossVectors(_f, new THREE.Vector3(0, 1, 0)).normalize();
  _u.set(0, 1, 0);
  if (roll) { const a = Math.atan2(track.cant(s), 1.5); _r.applyAxisAngle(_f, -a); _u.applyAxisAngle(_f, -a); }
  return { p: _p, f: _f, r: _r, u: _u };
}
// profil boyunca halkalar; prof: [[x,y],...] (x sağ, y yukarı)
function sweep(track, s0, s1, prof, O, { ds = 4, roll = false, uScale = 1, vScale = 1, closed = false, xo = 0, yo = 0 } = {}) {
  const n = Math.max(1, Math.ceil((s1 - s0) / ds));
  const np = prof.length + (closed ? 1 : 0);
  const pos = new Float32Array((n + 1) * np * 3), uv = new Float32Array((n + 1) * np * 2);
  const lens = [0];
  for (let i = 1; i < np; i++) { const a = prof[i - 1], b = prof[i % prof.length]; lens.push(lens[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  for (let k = 0; k <= n; k++) {
    const s = s0 + (s1 - s0) * k / n;
    const { p, r, u } = frameAt(track, s, roll);
    for (let i = 0; i < np; i++) {
      const [x, y] = prof[i % prof.length];
      const o = (k * np + i) * 3;
      pos[o] = p.x + r.x * (x + xo) + u.x * (y + yo) - O.x;
      pos[o + 1] = p.y + r.y * (x + xo) + u.y * (y + yo) - O.y;
      pos[o + 2] = p.z + r.z * (x + xo) + u.z * (y + yo) - O.z;
      uv[(k * np + i) * 2] = lens[i] / uScale; uv[(k * np + i) * 2 + 1] = s / vScale;
    }
  }
  const idx = [];
  for (let k = 0; k < n; k++) for (let i = 0; i < np - 1; i++) {
    const a = k * np + i, b = a + 1, c = a + np, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const arc = (cx, cy, rx, ry, a0, a1, n) => { const out = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return out; };
const tube = (cx, cy, r, n = 6) => { const o = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
// ray profili (UIC54'e yakın, basitleştirilmiş): taban, gövde, mantar
const RAIL_FOOT = [[-0.075, 0], [0.075, 0], [0.075, 0.012], [0.012, 0.03], [0.009, 0.125], [0.036, 0.135], [0.036, 0.16]];
const railProf = (side) => {
  const half = RAIL_FOOT.map(([x, y]) => [x, y - 0.16]);
  const full = [...half, [-0.036, 0], ...half.slice().reverse().map(([x, y]) => [-x, y]).slice(1)];
  return full;
};
function matAt(track, s, x, y, O, roll = false, yaw = 0, m = new THREE.Matrix4()) {
  const { p, f, r, u } = frameAt(track, s, roll);
  const pos = new THREE.Vector3(p.x + r.x * x + u.x * y - O.x, p.y + r.y * x + u.y * y - O.y, p.z + r.z * x + u.z * y - O.z);
  // yerel eksen: x=sol, y=yukarı, z=ileri (sağ-el sistemi). yaw>0: düzlem sağa (+r) bakar
  m.makeBasis(r.clone().negate(), u.clone(), f.clone());
  if (yaw) m.multiply(new THREE.Matrix4().makeRotationY(-yaw));
  m.setPosition(pos);
  return m;
}
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function instanced(geo, mat, mats_) { const im = new THREE.InstancedMesh(geo, mat, mats_.length); mats_.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); return im; }

// ---------- kesitler ----------
const TUN_R = 2.9, TUN_CY = 1.95;
const aBot = Math.asin((-0.35 - TUN_CY) / TUN_R);
const TUNNEL_SHELL = arc(0, TUN_CY, TUN_R, TUN_R, aBot, Math.PI - aBot, 40);
const WALK_X = -1.75, WALK_Y = 0.85;
const walkWallX = -Math.sqrt(TUN_R * TUN_R - (WALK_Y - TUN_CY) ** 2);
const TUNNEL_WALK = [[walkWallX, WALK_Y], [WALK_X, WALK_Y], [WALK_X, -0.35]];
const BOX_W0 = -3.0, BOX_W1 = 3.0, BOX_H = 5.0;
const BOX_SHELL = [[BOX_W0, WALK_Y], [BOX_W0, BOX_H], [BOX_W1, BOX_H], [BOX_W1, -0.35]];
const BOX_WALK = [[BOX_W0, WALK_Y], [WALK_X, WALK_Y], [WALK_X, -0.35]];
const INVERT = (x0, x1) => [[x0, -0.35], [-1.32, -0.35], [-1.32, -0.18], [-0.12, -0.18], [-0.12, -0.3], [0.12, -0.3], [0.12, -0.18], [1.32, -0.18], [1.32, -0.35], [x1, -0.35]];
// istasyon (peron solda) — v2 kesit (Kadıköy ve ahşap çıtalı istasyon fotoğraflarına göre)
const PL_Y = 1.05, PL_EDGE = -1.55, PL_WALL = -6.35, ST_TW = 3.1;
const PC = 5.05; // peron asma tavanı
const ST_WALL2 = [[-6.35, 1.17], [-6.35, 2.6], ...arc(-5.25, 2.6, 1.1, 2.45, Math.PI, Math.PI / 2, 18).slice(1)];
const ST_SKIRT = [[-6.33, PL_Y], [-6.33, 1.17]];
const ST_CEIL2 = [[-5.25, PC], [-1.55, PC]];
const ST_FASCIA = [[-1.55, PC], [-1.55, 4.55], [-1.1, 4.55], [-1.1, 5.3]];
const ST_FASCIA_LED = [[-1.5, 4.545], [-1.15, 4.545]];
const ST_TRACKSIDE = [[ST_TW, -0.35], [ST_TW, 5.0], [2.6, 5.4], [1.6, 5.62], [0.5, 5.65], [-0.5, 5.52], [-1.1, 5.3]];
// eski adlar (başka yerlerde kullanılan)
const ST_VAULT = ST_TRACKSIDE.slice(1).reverse();
const ST_WALL = ST_WALL2;

export class WorldM4 {
  constructor(scene, track, opts = {}) {
    this.scene = scene; this.track = track; this.opts = opts;
    this.root = new THREE.Group(); scene.add(this.root);
    this.chunks = new Map(); this.stDress = new Map();
    this.lights = [];       // { pos: Vector3 (dünya), color, intensity, dist, key }
    this.dynamic = [];      // her kare güncellenen nesneler (saat, ekran)
    this.signals = [];
    this.queue = [];
    this.range = opts.range || 700;
    mats();
    this.zones = this._zones();
    this._buffer();
  }
  _zones() {
    // [s0, s1, tip, istasyon]
    const z = [];
    const sts = this.track.stations.filter(s => s.depth != null);
    let cur = 0;
    for (const st of sts) {
      const a = st.s - P_LEN / 2 - ST_PAD, b = st.s + P_LEN / 2 + ST_PAD;
      const isTerm = st === sts[0];
      if (isTerm) { z.push([0, a, 'box', null]); }
      else { z.push([cur, a - BOX, 'tunnel', null]); z.push([a - BOX, a, 'box', null]); }
      z.push([a, b, 'station', st]);
      z.push([b, b + BOX, 'box', null]);
      cur = b + BOX;
    }
    z.push([cur, this.track.len, 'tunnel', null]);
    return z.filter(([a, b]) => b > a);
  }
  zoneAt(s) { for (const z of this.zones) if (s >= z[0] && s < z[1]) return z; return this.zones[this.zones.length - 1]; }
  _buffer() {
    // Kadıköy kuyruk hattı sonunda tampon
    this.bufferS = this.track.d.buffer || 8;
  }
  update(sCam, camPos) {
    const k0 = Math.floor((sCam - this.range * 0.45) / CH), k1 = Math.floor((sCam + this.range) / CH);
    const want = new Set();
    for (let k = Math.max(0, k0); k <= k1; k++) { if (k * CH < this.track.len) want.add(k); }
    for (const [k, g] of this.chunks) if (!want.has(k)) { this._dispose(g); this.chunks.delete(k); this.lights = this.lights.filter(l => l.key !== 'c' + k); }
    // en yakından başlayarak sıraya koy
    const order = [...want].filter(k => !this.chunks.has(k)).sort((a, b) => Math.abs(a * CH - sCam) - Math.abs(b * CH - sCam));
    let built = 0;
    for (const k of order) { if (built >= (this.chunks.size < 3 ? 12 : 1)) break; this.chunks.set(k, this._buildChunk(k)); built++; }
    // istasyon süslemeleri
    for (const st of this.track.stations) {
      if (st.depth == null) continue;
      const near = Math.abs(st.s - sCam) < this.range + 150;
      if (near && !this.stDress.has(st.name)) this.stDress.set(st.name, this._buildStation(st));
      else if (!near && this.stDress.has(st.name)) { this._dispose(this.stDress.get(st.name)); this.stDress.delete(st.name); this.lights = this.lights.filter(l => l.key !== 's' + st.name); this.dynamic = this.dynamic.filter(d => d.key !== st.name); }
    }
  }
  // peron yolcu bilgilendirme ekranları + saatler (0.5 s'de bir çizilir)
  updateDynamic(game, dt) {
    this._dynT = (this._dynT || 0) - dt; if (this._dynT > 0 || !this.dynamic.length) return; this._dynT = 0.5;
    const t = game.clock, d = game.dyn, h = t / 3600;
    const headway = h < 6.2 || h > 23 ? 600 : (h > 7 && h < 9.5) || (h > 17 && h < 19.8) ? 240 : 360;
    const en = Math.floor(t / 4) % 2 === 1; // TR/EN dönüşümlü
    const dest = game._terminus ? game._terminus().name : 'Kartal';
    const mark = st => st.s + P_LEN / 2 - 2;
    for (const e of this.dynamic) {
      const g = e.canvas.getContext('2d'), W = e.canvas.width, H = e.canvas.height;
      if (e.kind === 'clock') {
        const R = W / 2; g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, W, H);
        g.save(); g.translate(R, R); g.strokeStyle = '#222';
        for (let i = 0; i < 60; i++) { g.lineWidth = i % 5 ? 3 : 9; g.beginPath(); g.moveTo(0, -R * 0.93); g.lineTo(0, -R * (i % 5 ? 0.86 : 0.76)); g.stroke(); g.rotate(Math.PI / 30); }
        const hand = (a, len, w, col) => { g.save(); g.rotate(a); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, R * 0.12); g.lineTo(0, -R * len); g.stroke(); g.restore(); };
        const s = Math.floor(t) % 60, m = (t / 60) % 60, hh = (t / 3600) % 12;
        hand(hh / 12 * Math.PI * 2, 0.5, 14, '#111'); hand(m / 60 * Math.PI * 2, 0.74, 9, '#111'); hand(s / 60 * Math.PI * 2, 0.8, 4, '#c8102e');
        g.fillStyle = '#c8102e'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.restore();
        e.tex.needsUpdate = true; continue;
      }
      // pid: oyuncu trenine göre kalan süre
      const st = e.st, rem = mark(st) - d.s;
      let eta, here = game.currentSt === st && Math.abs(d.v) < 0.3;
      if (rem > 3) {
        let between = 0; for (const o of this.track.stations) if (o.s > d.s + 20 && o.s < st.s - 20) between++;
        eta = rem / 13 + between * 30;
        e.left = null;
      } else if (!here) {
        if (e.left == null) e.left = t; // tren gitti → sanal sonraki tren
        eta = headway - ((t - e.left + 86400) % 86400);
        if (eta < 20) { e.left = t; eta = headway; }
      }
      const minTxt = v => { const mm = Math.max(0, Math.round(v / 60)); return mm < 1 ? (en ? 'Arriving' : 'Geliyor') : mm + (en ? ' min' : ' dk'); };
      g.fillStyle = '#05070c'; g.fillRect(0, 0, W, H);
      // M4 rozeti
      g.fillStyle = '#e4007c'; g.beginPath(); g.roundRect(10, 10, 62, 52, 8); g.fill();
      g.fillStyle = '#fff'; g.font = 'bold 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M4', 41, 37);
      g.textAlign = 'left'; g.font = 'bold 34px Arial'; g.fillStyle = '#ffffff';
      g.fillText(dest.toLocaleUpperCase('tr'), 86, 37);
      g.textAlign = 'right';
      if (here) { g.fillStyle = (Math.floor(t * 2) % 2) ? '#ffb000' : '#ffd770'; g.fillText(en ? 'At platform' : 'Peronda', W - 14, 37); }
      else { const soon = eta < 60; g.fillStyle = soon && Math.floor(t * 2) % 2 ? '#ffd770' : '#ffb000'; g.fillText(minTxt(eta), W - 14, 37); }
      // alt satır: sonraki tren + dijital saat
      g.fillStyle = '#1a2330'; g.fillRect(0, 72, W, H - 72);
      g.font = '24px Arial'; g.textAlign = 'left'; g.fillStyle = '#9fb3c8';
      const second = here || eta == null ? headway : eta + headway;
      g.fillText((en ? 'Next: ' : 'Sonraki: ') + dest + ' · ' + minTxt(second), 14, 93);
      g.textAlign = 'right'; g.fillStyle = '#ffffff';
      g.fillText(`${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}`, W - 14, 93);
      e.tex.needsUpdate = true;
    }
  }
  _dispose(g) {
    this.root.remove(g);
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material._own) { o.material.map?.dispose(); o.material.dispose(); } });
  }
  _buildChunk(k) {
    const tr = this.track, s0 = k * CH, s1 = Math.min(tr.len, s0 + CH);
    const O = tr.pos(s0).clone().round();
    const g = new THREE.Group(); g.position.copy(O); g.name = 'chunk' + k;
    // bölgelere böl
    const cuts = [s0];
    for (const z of this.zones) { if (z[0] > s0 && z[0] < s1) cuts.push(z[0]); }
    cuts.push(s1);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.01) continue;
      const z = this.zoneAt((a + b) / 2);
      if (z[2] === 'tunnel') this._tunnel(g, a, b, O, k);
      else if (z[2] === 'box') this._box(g, a, b, O, k);
      else this._stationShell(g, a, b, O, z[3], k);
      this._trackBed(g, a, b, O, z[2]);
    }
    // bölge geçişlerinde ön duvarlar
    for (const z of this.zones) if (z[0] >= s0 && z[0] < s1 && z[0] > 0) this._headwall(g, z[0], O, this.zoneAt(z[0] - 0.5)[2], z[2]);
    if (this.bufferS >= s0 && this.bufferS < s1) this._bufferStop(g, O);
    mergeStatic(g);
    this.root.add(g);
    return g;
  }
  _tunnel(g, a, b, O, k) {
    const tr = this.track, m = M;
    const ds = Math.abs(tr.radius((a + b) / 2)) < 1500 ? 3 : 6;
    g.add(new THREE.Mesh(sweep(tr, a, b, TUNNEL_SHELL, O, { ds, uScale: TUN_R * Math.PI * 2 / 3 / 2, vScale: 3 }), m.tunnel));
    g.add(new THREE.Mesh(sweep(tr, a, b, TUNNEL_WALK, O, { ds, uScale: 2, vScale: 3 }), m.slab));
    // kablolar (sağ duvar) ve yangın borusu
    const cab = [];
    [[1.0, 0.035], [1.15, 0.03], [1.3, 0.04], [1.45, 0.028], [1.6, 0.03]].forEach(([y, r], i) => {
      const x = Math.sqrt(TUN_R * TUN_R - (y - TUN_CY) ** 2) - 0.12;
      cab.push(new THREE.Mesh(sweep(tr, a, b, tube(x, y, r, 5), O, { ds: ds * 2, closed: true }), i === 2 ? m.cableRed : m.cable));
    });
    const py = 0.35, px = Math.sqrt(TUN_R * TUN_R - (py - TUN_CY) ** 2) - 0.2;
    cab.push(new THREE.Mesh(sweep(tr, a, b, tube(px, py, 0.08, 8), O, { ds: ds * 2, closed: true }), m.pipe));
    // sol duvar korkuluğu
    const hx = -Math.sqrt(TUN_R * TUN_R - (1.85 - TUN_CY) ** 2) + 0.08;
    cab.push(new THREE.Mesh(sweep(tr, a, b, tube(hx, 1.85, 0.025, 5), O, { ds: ds * 2, closed: true }), m.steel));
    cab.forEach(c => g.add(c));
    this._catenary(g, a, b, O, 4.35, 'tunnel');
    // yakın plan ritmik elemanlar (hız hissi): korkuluk dikmeleri + kablo konsolları her 1.5 m (TBM halka aralığı)
    { const posts = [], brk = [], brk2 = [];
      const cx = Math.sqrt(TUN_R * TUN_R - (1.3 - TUN_CY) ** 2) - 0.06;
      for (let s = Math.ceil(a / 1.5) * 1.5; s < b; s += 1.5) {
        posts.push(matAt(tr, s, hx + 0.02, 1.36, O, false, 0));
        brk.push(matAt(tr, s, cx, 1.3, O, false, 0)); brk2.push(matAt(tr, s, cx - 0.1, 0.92, O, false, 0));
      }
      if (posts.length) {
        g.add(instanced(new THREE.BoxGeometry(0.04, 0.98, 0.04), m.steel, posts));
        g.add(instanced(new THREE.BoxGeometry(0.16, 0.74, 0.05), m.clip, brk));
        g.add(instanced(new THREE.BoxGeometry(0.3, 0.03, 0.05), m.clip, brk2));
      }
    }
    // lambalar: 12.5 m'de bir, sol duvar
    const lamps = [], glows = [];
    for (let s = Math.ceil(a / 12.5) * 12.5; s < b; s += 12.5) {
      const ly = 2.75, lx = -Math.sqrt(TUN_R * TUN_R - (ly - TUN_CY) ** 2) + 0.08;
      lamps.push(matAt(tr, s, lx, ly, O, false, 0)); glows.push(matAt(tr, s, lx + 0.06, ly - 0.02, O, false, 0));
      this.lights.push({ pos: tr.pos(s).add(new THREE.Vector3()).clone(), off: [lx + 0.4, ly], s, color: 0xffeed8, intensity: 9, dist: 14, key: 'c' + k });
    }
    if (lamps.length) {
      g.add(instanced(new THREE.BoxGeometry(0.12, 0.16, 1.2), M.lampHousing, lamps));
      g.add(instanced(new THREE.BoxGeometry(0.02, 0.08, 1.05), M.lampGlow, glows));
    }
    // geçiş galerisi / acil çıkış: ~350 m'de bir
    for (let s = Math.ceil(a / 350) * 350 + 175; s < b; s += 350) this._crossPassage(g, s, O);
    // km tabelası: her 100 m (sağ duvar)
    for (let s = Math.ceil(a / 100) * 100; s < b; s += 100) this._kmBoard(g, s, O, 1.7, Math.sqrt(TUN_R * TUN_R - (1.7 - TUN_CY) ** 2) - 0.06);
  }
  _box(g, a, b, O, k) {
    const tr = this.track, m = M;
    g.add(new THREE.Mesh(sweep(tr, a, b, BOX_SHELL, O, { ds: 4, uScale: 3, vScale: 3 }), m.boxWall));
    g.add(new THREE.Mesh(sweep(tr, a, b, BOX_WALK, O, { ds: 4, uScale: 2, vScale: 3 }), m.slab));
    // yürüme yolu korkuluğu (dikmeler + iki boru)
    const posts = [];
    for (let s = Math.ceil(a / 2) * 2; s < b; s += 2) posts.push(matAt(tr, s, WALK_X + 0.06, WALK_Y + 0.55, O));
    if (posts.length) g.add(instanced(new THREE.BoxGeometry(0.04, 1.1, 0.04), m.yellowRail, posts));
    [1.4, 1.95].forEach(y => g.add(new THREE.Mesh(sweep(tr, a, b, tube(WALK_X + 0.06, y, 0.022, 5), O, { ds: 4, closed: true }), m.yellowRail)));
    [[1.1, 0.04], [1.3, 0.035], [1.5, 0.03]].forEach(([y, r]) => g.add(new THREE.Mesh(sweep(tr, a, b, tube(BOX_W1 - 0.1, y, r, 5), O, { ds: 6, closed: true }), m.cable)));
    this._catenary(g, a, b, O, 4.35, 'box');
    const lamps = [];
    for (let s = Math.ceil(a / 12) * 12; s < b; s += 12) {
      lamps.push(matAt(tr, s, BOX_W0 + 0.08, 3.2, O));
      this.lights.push({ pos: tr.pos(s).clone(), off: [BOX_W0 + 0.5, 3.2], s, color: 0xfff0dd, intensity: 6, dist: 16, key: 'c' + k });
    }
    if (lamps.length) { g.add(instanced(new THREE.BoxGeometry(0.12, 0.16, 1.2), M.lampHousing, lamps)); g.add(instanced(new THREE.BoxGeometry(0.14, 0.06, 1.05), M.lampGlow, lamps)); }
  }
  _stationShell(g, a, b, O, st, k) {
    const tr = this.track, sm = smat(st.name), m = M, v = sm.st.v2;
    const add = (prof, mat, o = {}) => g.add(new THREE.Mesh(sweep(tr, a, b, prof, O, { ds: 6, ...o }), mat));
    // hat tarafı: ham beton duvar + tonoz
    add(ST_TRACKSIDE, M.shotSt, { uScale: 3, vScale: 3 });
    // peron duvarı: büyük format karo (derzler kavis boyunca), alt süpürgelik koyu granit
    add(ST_WALL2, sm.tile, { uScale: v.tileH, vScale: v.tileW });
    add(ST_SKIRT, M.skirt);
    if (sm.band2) add([[-6.345, PL_Y + 2.05], [-6.345, PL_Y + 2.35]], sm.band2); // renkli şerit
    // tavan + kenar perdesi + boydan boya ışık bandı
    if (v.ceil === 'slats') add(ST_CEIL2, M.voidCeil);
    else add(ST_CEIL2, sm.ceil2, { uScale: 0.3, vScale: 1.2 });
    add(ST_FASCIA, sm.fascia);
    const pa = Math.max(a, st.s - P_LEN / 2), pb = Math.min(b, st.s + P_LEN / 2);
    if (pb > pa) g.add(new THREE.Mesh(sweep(tr, pa, pb, ST_FASCIA_LED, O, { ds: 6 }), m.ceilingLight));
    // zemin: granit + sarı kabartmalı şerit + renkli kenar bandı + kenar taşı
    add([[PL_WALL, PL_Y], [-2.62, PL_Y]], sm.granite, { uScale: 0.8, vScale: 0.8 });
    add([[-2.62, PL_Y + 0.004], [-2.02, PL_Y + 0.004]], m.tactile, { uScale: 0.6, vScale: 0.6 });
    const zoneA = st.s + P_LEN / 2 - 96; // 4'lü vagon bölgesi (ön uç)
    const ea = Math.max(a, st.s - P_LEN / 2 - ST_PAD), eb = Math.min(b, st.s + P_LEN / 2 + ST_PAD);
    const band = [[-2.02, PL_Y + 0.003], [-1.68, PL_Y + 0.003]];
    if (eb > ea) {
      const c = Math.max(ea, Math.min(eb, zoneA));
      if (c > ea) g.add(new THREE.Mesh(sweep(tr, ea, c, band, O, { ds: 6 }), v.edge === 'blue' ? M.greyBand : sm.edgeCol));
      if (eb > c) g.add(new THREE.Mesh(sweep(tr, c, eb, band, O, { ds: 6 }), m.blueEdge));
      g.add(new THREE.Mesh(sweep(tr, ea, eb, [[-1.68, PL_Y + 0.002], [PL_EDGE, PL_Y + 0.002], [PL_EDGE, PL_Y - 0.03]], O, { ds: 6 }), M.coping));
      g.add(new THREE.Mesh(sweep(tr, ea, eb, [[PL_EDGE, PL_Y - 0.03], [PL_EDGE, PL_Y - 0.25], [-1.9, PL_Y - 0.25], [-1.9, -0.35]], O, { ds: 6 }), m.platformEdge));
    }
    this._catenary(g, a, b, O, 4.35, 'station');
    // tavan tipleri
    const inP = s => Math.abs(s - st.s) <= P_LEN / 2 + ST_PAD - 0.5;
    if (v.ceil === 'slats') {
      // ahşap çıtalar: boyuna, farklı boylarda, şaşırtmalı (fotoğraftaki gibi) + üstte kablo tavaları
      const sl = [], r = mulberry32(Math.floor(a * 7 + 3));
      for (let x = -5.05; x < -1.6; x += 0.19) { let s0 = a + r() * 2; while (s0 < b - 0.5) { const len = 1.2 + r() * 3.2; const s1 = Math.min(b, s0 + len); if (inP((s0 + s1) / 2)) { const mm = matAt(tr, (s0 + s1) / 2, x, PC - 0.22 - (r() < 0.3 ? 0.08 : 0), O); mm.multiply(new THREE.Matrix4().makeScale(1, 1, (s1 - s0))); sl.push(mm); } s0 = s1 + 0.25 + r() * 0.9; } }
      if (sl.length) g.add(instanced(new THREE.BoxGeometry(0.07, 0.05, 1), sm.slat, sl));
      for (const x of [-4.4, -2.6]) g.add(new THREE.Mesh(sweep(tr, a, b, [[x - 0.2, PC - 0.05], [x - 0.2, PC - 0.11], [x + 0.2, PC - 0.11], [x + 0.2, PC - 0.05]], O, { ds: 8 }), m.steel));
      // aralarda gömme spotlar
      const sp = []; for (let s = Math.ceil(a / 6) * 6; s < b; s += 6) if (inP(s)) sp.push(matAt(tr, s, -3.5, PC - 0.3, O));
      if (sp.length) g.add(instanced(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), m.ceilingLight, sp));
    } else if (v.ceil === 'panels') {
      // beyaz lamel tavan + iki sıra sürekli LED çizgisi
      for (const x of [-4.3, -2.65]) { if (pb > pa) g.add(new THREE.Mesh(sweep(tr, pa, pb, [[x - 0.05, PC - 0.012], [x + 0.05, PC - 0.012]], O, { ds: 6 }), m.ceilingLight)); g.add(new THREE.Mesh(sweep(tr, a, b, [[x - 0.08, PC - 0.002], [x - 0.08, PC - 0.03], [x + 0.08, PC - 0.03], [x + 0.08, PC - 0.002]], O, { ds: 6 }), M.alu)); }
    } else {
      // perfore panel + gömme kare armatürler
      const cl = []; for (let s = Math.ceil(a / 2.4) * 2.4; s < b; s += 2.4) if (inP(s)) cl.push(matAt(tr, s, -4.4, PC - 0.01, O), matAt(tr, s + 1.2, -2.7, PC - 0.01, O));
      if (cl.length) g.add(instanced(new THREE.BoxGeometry(0.6, 0.02, 0.6), m.ceilingLight, cl));
    }
    // hat üstü: siyah lameller (perde) veya ham beton + kablo tavaları
    if (v.trackCeil === 'baffles') {
      const bf = []; for (let s = Math.ceil(a / 0.3) * 0.3; s < b; s += 0.3) bf.push(matAt(tr, s, 0.9, 4.95, O));
      if (bf.length) g.add(instanced(new THREE.BoxGeometry(4.0, 0.32, 0.025), M.baffle, bf));
    }
    [[2.75, 3.6], [2.75, 3.25]].forEach(([x, y]) => g.add(new THREE.Mesh(sweep(tr, a, b, [[x + 0.3, y], [x, y], [x, y + 0.08]], O, { ds: 8 }), m.steel)));
    [[2.9, 3.66, 0.03], [2.82, 3.66, 0.025], [2.9, 3.31, 0.035]].forEach(([x, y, r]) => g.add(new THREE.Mesh(sweep(tr, a, b, tube(x, y, r, 5), O, { ds: 8, closed: true }), m.cable)));
    // ışık kaynakları (havuzdan en yakınları seçilir)
    for (let s = Math.ceil(a / 12) * 12; s < b; s += 12) {
      if (!inP(s)) continue;
      this.lights.push({ pos: tr.pos(s).clone(), off: [-3.6, 4.6], s, color: 0xfff4e6, intensity: 22, dist: 28, key: 'c' + k, st: true });
    }
  }
  _trackBed(g, a, b, O, zone) {
    const tr = this.track, m = M;
    const x0 = zone === 'tunnel' ? -1.75 : zone === 'box' ? WALK_X : -1.9, x1 = zone === 'tunnel' ? Math.sqrt(TUN_R * TUN_R - (-0.35 - TUN_CY) ** 2) : zone === 'box' ? BOX_W1 : ST_TW;
    g.add(new THREE.Mesh(sweep(tr, a, b, INVERT(x0, x1), O, { ds: 4, uScale: 1.5, vScale: 3 }), m.slab));
    // raylar
    const ds = Math.abs(tr.radius((a + b) / 2)) < 1500 ? 2 : 4;
    for (const side of [-1, 1]) {
      const xo = side * (GAUGE / 2 + 0.036);
      g.add(new THREE.Mesh(sweep(tr, a, b, railProf(), O, { ds, roll: true, xo, yo: 0, closed: false }), m.rail));
      g.add(new THREE.Mesh(sweep(tr, a, b, [[-0.036, 0.0], [0.036, 0.0]], O, { ds, roll: true, xo, yo: 0.001 }), m.railHead));
    }
    // beton bloklar + bağlantı elemanları (0.65 m)
    const blocks = [], clips = [];
    for (let s = Math.ceil(a / 0.65) * 0.65; s < b; s += 0.65) {
      for (const side of [-1, 1]) {
        blocks.push(matAt(tr, s, side * 0.79, -0.2, O, true));
        clips.push(matAt(tr, s, side * (GAUGE / 2 + 0.036) - side * 0.07, -0.15, O, true), matAt(tr, s, side * (GAUGE / 2 + 0.036) + side * 0.07, -0.15, O, true));
      }
    }
    if (blocks.length) { g.add(instanced(new THREE.BoxGeometry(0.55, 0.1, 0.28), m.block, blocks)); g.add(instanced(new THREE.BoxGeometry(0.06, 0.035, 0.12), m.clip, clips)); }
  }
  _catenary(g, a, b, O, h, zone) {
    const tr = this.track, m = M;
    // rijit katener: alüminyum profil + bakır kontak teli
    g.add(new THREE.Mesh(sweep(tr, a, b, [[-0.055, h + 0.11], [0.055, h + 0.11], [0.055, h + 0.04], [0.02, h + 0.01], [-0.02, h + 0.01], [-0.055, h + 0.04]], O, { ds: 4, closed: true }), m.alu));
    g.add(new THREE.Mesh(sweep(tr, a, b, tube(0, h, 0.0065, 5), O, { ds: 4, closed: true }), m.copper));
    const sup = [];
    for (let s = Math.ceil(a / 10) * 10; s < b; s += 10) sup.push(matAt(tr, s, 0, h + (zone === 'station' ? 0.68 : zone === 'box' ? 0.36 : 0.32), O));
    const len = zone === 'station' ? 1.12 : zone === 'box' ? 0.5 : 0.44;
    if (sup.length) { g.add(instanced(new THREE.BoxGeometry(0.06, len, 0.08), m.steel, sup)); g.add(instanced(new THREE.BoxGeometry(0.5, 0.06, 0.1), m.steel, sup.map(x => x.clone().multiply(new THREE.Matrix4().makeTranslation(0, len / 2, 0))))); }
  }
  _crossPassage(g, s, O) {
    const tr = this.track, m = M;
    const wx = -Math.sqrt(TUN_R * TUN_R - (1.9 - TUN_CY) ** 2) + 0.05;
    const add = (geo, mat, x, y, z = 0) => { const me = new THREE.Mesh(geo, mat); me.applyMatrix4(matAt(tr, s + z, x, y, O)); g.add(me); return me; };
    add(new THREE.BoxGeometry(0.15, 2.3, 1.4), m.black, wx + 0.05, 2.0);
    add(new THREE.BoxGeometry(0.06, 2.0, 1.1), m.doorGreen, wx + 0.12, 1.95);
    add(new THREE.BoxGeometry(0.02, 0.22, 0.9), m.exitSign, wx + 0.17, 3.35);
    add(new THREE.BoxGeometry(0.04, 0.05, 0.05), m.ledBlue, wx + 0.12, 3.05, 0.9);
    // acil telefon (turuncu kutu) + yangın dolabı
    add(new THREE.BoxGeometry(0.18, 0.4, 0.3), new THREE.MeshStandardMaterial({ color: 0xe46b12, roughness: 0.5 }), wx + 0.12, 1.6, 2.2);
    add(new THREE.BoxGeometry(0.2, 0.6, 0.7), new THREE.MeshStandardMaterial({ color: 0xb3141b, roughness: 0.5 }), wx + 0.14, 1.4, -2.4);
  }
  _kmBoard(g, s, O, y, x) {
    const tr = this.track;
    const t = T.textPanel([(s / 1000).toFixed(1).replace('.', ',')], { w: 128, h: 64, bg: '#f4f4f0', fg: '#111', font: 'bold 40px Arial' });
    const mat = new THREE.MeshBasicMaterial({ map: t, color: 0x888888 }); mat._own = true;
    const me = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), mat);
    me.applyMatrix4(matAt(tr, s, x, y, O, false, -Math.PI / 2));
    g.add(me);
  }
  _headwall(g, s, O, from, to) {
    const tr = this.track;
    const key = [from, to].sort().join('-');
    let outer, inner;
    const ST_OUT = [[ST_TW, -0.4], ...ST_TRACKSIDE.slice(1), [-1.1, PC + 0.01], ...ST_WALL2.slice().reverse().map(([x, y]) => [x - 0.05, Math.min(PC + 0.01, y)]), [-6.4, 1.05], [-1.9, 1.05], [-1.9, -0.4]];
    const BOX_HOLE_ST = [[BOX_W1 - 0.05, -0.3], [BOX_W1 - 0.05, BOX_H - 0.05], [BOX_W0 + 0.05, BOX_H - 0.05], [BOX_W0 + 0.05, 1.1], [-1.85, 1.1], [-1.85, -0.3]];
    const BOX_OUT = [[BOX_W1, -0.42], [BOX_W1, BOX_H], [BOX_W0, BOX_H], [BOX_W0, -0.42]];
    const TUN_OUT = TUNNEL_SHELL.map(([x, y]) => [x * 0.995, Math.max(-0.34, y * 0.995 + 0.005)]);
    if (key === 'box-station') { outer = ST_OUT; inner = BOX_HOLE_ST; }
    else if (key === 'box-tunnel') { outer = BOX_OUT; inner = TUN_OUT; }
    else return;
    // yerel x sola baktığı için x'ler ters çevrilir
    const V = ([x, y]) => new THREE.Vector2(-x, y);
    const shape = new THREE.Shape(outer.map(V));
    shape.holes.push(new THREE.Path(inner.map(V)));
    const geo = new THREE.ShapeGeometry(shape, 24);
    const mat = key === 'box-station' ? M.shot : M.tunnel;
    const me = new THREE.Mesh(geo, mat.clone()); me.material.side = THREE.DoubleSide; me.material._own = true;
    me.applyMatrix4(matAt(tr, s, 0, 0, O));
    // ShapeGeometry XY düzleminde; matAt yerel x=sağ, y=yukarı, z=ileri → doğru
    g.add(me);
    if (key === 'box-station') {
      // peron sonu duvarı (peron üstünde, kutu tünel solunda): krem duvar + kapı
      const sm = smat(this.zoneAt(s + (to === 'station' ? 1 : -1))[3]?.name || 'x');
      const w = new THREE.Mesh(new THREE.PlaneGeometry(BOX_W0 - PL_WALL + 0.1, PC - PL_Y), sm.wall);
      w.material.side = THREE.DoubleSide;
      w.applyMatrix4(matAt(tr, s + (to === 'station' ? 0.05 : -0.05), (PL_WALL + BOX_W0) / 2, (PL_Y + PC) / 2, O));
      g.add(w);
      const d = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.08), new THREE.MeshStandardMaterial({ color: 0x8d9399, metalness: 0.5, roughness: 0.4 }));
      d.applyMatrix4(matAt(tr, s + (to === 'station' ? 0.06 : -0.06), -4.6, PL_Y + 1.05, O)); g.add(d);
    }
  }
  _bufferStop(g, O) {
    const tr = this.track, s = this.bufferS, m = M;
    const add = (geo, mat, x, y, z = 0) => { const me = new THREE.Mesh(geo, mat); me.applyMatrix4(matAt(tr, s + z, x, y, O)); g.add(me); };
    add(new THREE.BoxGeometry(2.4, 0.5, 0.6), m.buffer, 0, 0.75);
    add(new THREE.BoxGeometry(0.3, 0.3, 0.5), m.black, -0.8, 0.75, 0.5);
    add(new THREE.BoxGeometry(0.3, 0.3, 0.5), m.black, 0.8, 0.75, 0.5);
    for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.4, 0.5, 0.62), m.bufferRed, -1.0 + i * 0.5, 0.75);
    add(new THREE.BoxGeometry(0.2, 0.2, 0.05), m.ledRed, 0, 1.4);
    add(new THREE.BoxGeometry(BOX_W1 - BOX_W0, BOX_H + 0.35, 0.3), m.boxWall, (BOX_W0 + BOX_W1) / 2, (BOX_H - 0.35) / 2, -3);
  }
  // ---------- istasyon donatıları ----------
  _buildStation(st) {
    const tr = this.track, sm = smat(st.name), m = M, sty = sm.st, v = sty.v2;
    const O = tr.pos(st.s).clone().round();
    const g = new THREE.Group(); g.position.copy(O); g.name = 'st_' + st.name;
    const add = (geo, mat, s, x, y, yaw = 0) => { const me = new THREE.Mesh(geo, mat); me.applyMatrix4(matAt(tr, s, x, y, O, false, yaw)); g.add(me); return me; };
    const half = P_LEN / 2, Y = PL_Y;
    const wallX = y => { // peron duvarının y yüksekliğindeki x konumu (kavis)
      if (y <= 2.6) return PL_WALL; const t = Math.min(1, (y - 2.6) / 2.45); return -5.25 - 1.1 * Math.sqrt(Math.max(0, 1 - t * t)); };
    const own = mat => { mat._own = true; return mat; };
    const acc = sty.accent.len || 24;
    // orta bölüm: vurgu kaplaması (duvarın alt 2,3 m'si)
    g.add(new THREE.Mesh(sweep(tr, st.s - acc / 2, st.s + acc / 2, [[PL_WALL + 0.015, Y + 0.12], [PL_WALL + 0.015, Y + 2.3]], O, { ds: 3, uScale: 1.5, vScale: 1.5 }), sm.accent));
    for (const e of [-1, 1]) add(new THREE.BoxGeometry(0.03, 2.2, 0.06), m.steel, st.s + e * acc / 2, PL_WALL + 0.03, Y + 1.22);
    // ---- çıkış portalları (merdiven/yürüyen merdiven holüne açılan) ----
    const exitS = [st.s - acc / 2 - 9, st.s + acc / 2 + 9];
    exitS.forEach((es, i) => {
      const W = 4.0, H = 2.9, D = 0.9;
      add(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0xe7e2d6 }), es, PL_WALL + 0.02, Y + H / 2, Math.PI / 2);   // aydınlık koridor
      add(new THREE.PlaneGeometry(W * 0.7, H * 0.55), new THREE.MeshBasicMaterial({ color: 0xc9c2b2 }), es, PL_WALL + 0.025, Y + H * 0.3, Math.PI / 2); // merdiven gölgesi
      for (const sd of [-1, 1]) add(new THREE.BoxGeometry(D, H + 0.25, 0.14), sm.portal, es + sd * (W / 2 + 0.07), PL_WALL + D / 2 - 0.05, Y + (H + 0.25) / 2);
      add(new THREE.BoxGeometry(D, 0.45, W + 0.28), sm.portal, es, PL_WALL + D / 2 - 0.05, Y + H + 0.22);
      // çıkış tabelası (yeşil) + aktarma
      const lines = [['ÇIKIŞ', 30, 60], ['EXIT', 300, 42, '#cfe9d8']];
      const et = T.hangSign(lines, 512, 128); const em = own(new THREE.MeshBasicMaterial({ map: et }));
      add(new THREE.PlaneGeometry(1.6, 0.4), em, es, PL_WALL + D - 0.04, Y + H + 0.22, Math.PI / 2);
      // asma yön tabelası (peron ortasında)
      const tx = sty.transfer.length ? ['ÇIKIŞ · AKTARMA', 24, 50] : ['ÇIKIŞ / EXIT', 24, 54];
      const ht = T.hangSign([tx, [sty.transfer[0] || (i ? 'Yukarı çıkış ↗' : '↖ Yukarı çıkış'), 24, 34, '#f2c230']], 1024, 192);
      const hm = own(new THREE.MeshBasicMaterial({ map: ht }));
      const hs = es + (i ? -7 : 7);
      add(new THREE.BoxGeometry(2.8, 0.55, 0.1), m.black, hs, -3.9, 3.85);
      for (const sd of [-1, 1]) add(new THREE.PlaneGeometry(2.7, 0.5), hm, hs + sd * 0.055, -3.9, 3.85, sd > 0 ? 0 : Math.PI);
      for (const dx of [-1.1, 1.1]) add(new THREE.BoxGeometry(0.03, PC - 4.12, 0.03), m.steel, hs, -3.9 + dx, (PC + 4.12) / 2);
    });
    // ---- istasyon adı tabelaları (duvar, 16 m'de bir) + hat şeması ----
    const signY = Y + 1.95;
    for (let s = st.s - half + 6; s < st.s + half - 3; s += 16) {
      if (Math.abs(s - st.s) < acc / 2 + 14) continue;
      add(new THREE.BoxGeometry(0.04, 0.5, 2.8), m.white, s, wallX(signY) + 0.03, signY);
      add(new THREE.PlaneGeometry(2.74, 0.46), sm.sign, s, wallX(signY) + 0.06, signY, Math.PI / 2);
    }
    const mapT = T.lineMap(st.name), mapM = own(new THREE.MeshStandardMaterial({ map: mapT, roughness: 0.3, emissive: 0xffffff, emissiveMap: mapT, emissiveIntensity: 0.55 }));
    for (const o of [-24, 24, -64, 64]) {
      const s = st.s + o; if (Math.abs(o) > half - 6) continue;
      add(new THREE.BoxGeometry(0.06, 0.82, 3.0), m.steel, s, PL_WALL + 0.04, Y + 1.45);
      add(new THREE.PlaneGeometry(2.92, 0.73), mapM, s, PL_WALL + 0.075, Y + 1.45, Math.PI / 2);
    }
    // ---- ışıklı reklam panoları (duvar) ----
    for (let i = 0; i < sty.ads + 2; i++) {
      const s = st.s + (i % 2 ? 1 : -1) * (acc / 2 + 30 + Math.floor(i / 2) * 32); if (Math.abs(s - st.s) > half - 8) continue;
      add(new THREE.BoxGeometry(0.14, 1.95, 1.35), m.stainless, s, PL_WALL + 0.08, Y + 1.4);
      const at = T.adPanel(i + st.name.length); const am = own(new THREE.MeshStandardMaterial({ map: at, emissive: 0xffffff, emissiveMap: at, emissiveIntensity: 0.85, roughness: 0.2 }));
      add(new THREE.PlaneGeometry(1.18, 1.76), am, s, PL_WALL + 0.155, Y + 1.4, Math.PI / 2);
    }
    // ---- banklar + çöp kutuları ----
    const benchW = [], benchS = [], legs = [];
    for (let s = st.s - half + 13; s < st.s + half - 8; s += 20) {
      if (Math.abs(s - st.s) < acc / 2 + 16) continue;
      if (v.bench === 'wood') {
        for (let k = 0; k < 5; k++) benchW.push(matAt(tr, s, PL_WALL + 0.32 + k * 0.085, Y + 0.45, O));
        for (const dz of [-0.75, 0.75]) legs.push(matAt(tr, s + dz, PL_WALL + 0.5, Y + 0.22, O));
      } else {
        for (const dz of [-0.62, 0, 0.62]) benchS.push(matAt(tr, s + dz, PL_WALL + 0.48, Y + 0.46, O));
        for (const dz of [-0.95, 0.95]) legs.push(matAt(tr, s + dz, PL_WALL + 0.48, Y + 0.22, O));
      }
      // paslanmaz çöp kutusu
      add(new THREE.CylinderGeometry(0.22, 0.2, 0.78, 18, 1, true), m.stainless, s + 2.6, PL_WALL + 0.35, Y + 0.39);
      add(new THREE.CylinderGeometry(0.235, 0.235, 0.06, 18), m.black, s + 2.6, PL_WALL + 0.35, Y + 0.8);
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 18), m.black, s + 2.6, PL_WALL + 0.35, Y + 0.01);
    }
    if (benchW.length) g.add(instanced(new THREE.BoxGeometry(0.075, 0.045, 1.9), m.bench, benchW));
    if (benchS.length) { g.add(instanced(roundedBox(0.48, 0.05, 0.56, 0.02), m.stainless, benchS)); g.add(instanced(roundedBox(0.05, 0.42, 0.56, 0.02), m.stainless, benchS.map(x => x.clone().multiply(new THREE.Matrix4().makeTranslation(0.24, 0.23, 0)).multiply(new THREE.Matrix4().makeRotationZ(0.12))))); }
    if (legs.length) g.add(instanced(roundedBox(0.42, 0.44, 0.06, 0.02), m.black, legs));
    // ---- yangın dolapları + acil çağrı noktaları ----
    const feT = T.memo('fireCab', () => T.textPanel(['YANGIN DOLABI', 'FIRE HOSE'], { w: 256, h: 96, bg: '#c0151c', fg: '#fff', font: 'bold 30px Arial' }));
    const feM = own(new THREE.MeshBasicMaterial({ map: feT }));
    const hpT = T.memo('helpPt', () => T.textPanel(['ACİL ÇAĞRI', 'SOS'], { w: 256, h: 128, bg: '#f2c230', fg: '#111', font: 'bold 40px Arial' }));
    const hpM = own(new THREE.MeshBasicMaterial({ map: hpT }));
    for (const o of [-80, -40, 40, 80]) {
      const s = st.s + o + 3.5; if (Math.abs(o) > half - 4) continue;
      add(new THREE.BoxGeometry(0.2, 0.9, 0.75), m.fireRed, s, PL_WALL + 0.1, Y + 1.0);
      add(new THREE.PlaneGeometry(0.62, 0.66), new THREE.MeshStandardMaterial({ color: 0x9fb8c8, transparent: true, opacity: 0.35, roughness: 0.05 }), s, PL_WALL + 0.205, Y + 1.0, Math.PI / 2);
      add(new THREE.TorusGeometry(0.2, 0.05, 8, 20), m.fireRed, s, PL_WALL + 0.12, Y + 1.0, Math.PI / 2);
      add(new THREE.PlaneGeometry(0.6, 0.22), feM, s, PL_WALL + 0.07, Y + 1.66, Math.PI / 2);
      const hs = s + 2.2;
      add(roundedBox(0.12, 0.42, 0.3, 0.03), m.helpYellow, hs, PL_WALL + 0.06, Y + 1.35);
      add(new THREE.PlaneGeometry(0.28, 0.14), hpM, hs, PL_WALL + 0.122, Y + 1.48, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), new THREE.MeshBasicMaterial({ color: 0xd2141f }), hs, PL_WALL + 0.13, Y + 1.27).rotateZ(Math.PI / 2);
    }
    // ---- hat tarafı duvar: büyük istasyon adları + ışıklı reklamlar ----
    for (let s = st.s - half + 22; s < st.s + half - 10; s += 30) {
      add(new THREE.BoxGeometry(0.05, 0.62, 3.6), m.white, s, ST_TW - 0.03, 2.55);
      add(new THREE.PlaneGeometry(3.54, 0.58), sm.sign, s, ST_TW - 0.06, 2.55, -Math.PI / 2);
    }
    if (sty.trackWall === 'ads' || st.name === 'Kadıköy' || st.name === 'Ünalan') {
      for (let i = 0; i < 4; i++) {
        const s = st.s - 52 + i * 30 + 15; const at = T.adPanel(i + 2);
        add(new THREE.BoxGeometry(0.1, 2.1, 3.2), m.stainless, s, ST_TW - 0.05, 1.9);
        add(new THREE.PlaneGeometry(3.0, 1.95), own(new THREE.MeshStandardMaterial({ map: at, emissive: 0xffffff, emissiveMap: at, emissiveIntensity: 0.9 })), s, ST_TW - 0.105, 1.9, -Math.PI / 2);
      }
    }
    // ---- zemin işaretleri: kapı önü etiketleri + kırmızı bekleme çizgileri ----
    const doorOff = []; for (let car = 0; car < 8; car++) for (let d = 0; d < 4; d++) doorOff.push(car * 22.6 + 2.65 + d * 5.77);
    const front = st.s + half - 2.0;
    const flat = (s, x, rotZ = Math.PI / 2) => matAt(tr, s, x, Y + 0.006, O).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(rotZ));
    const dec = [], red = [], prio = [];
    for (const o of doorOff) { const ds = front - o; dec.push(flat(ds, -3.0)); for (const dx of [-0.9, 0.9]) red.push(flat(ds + dx, -3.3)); }
    for (let s = st.s - half + 12; s < st.s + half; s += 24) prio.push(flat(s, -2.75));
    const decM = new THREE.MeshStandardMaterial({ map: T.doorDecal(), roughness: 0.5, emissive: 0xffffff, emissiveMap: T.doorDecal(), emissiveIntensity: 0.3, transparent: true });
    g.add(instanced(new THREE.PlaneGeometry(1.25, 0.62), decM, dec));
    g.add(instanced(new THREE.PlaneGeometry(0.06, 1.4), new THREE.MeshStandardMaterial({ color: 0xc22a2a, roughness: 0.6, emissive: 0x3a0a0a }), red.map(x => x.clone().multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)))));
    g.add(instanced(new THREE.PlaneGeometry(3.0, 0.2), new THREE.MeshStandardMaterial({ map: T.priorityDecal(), roughness: 0.5, emissive: 0xffffff, emissiveMap: T.priorityDecal(), emissiveIntensity: 0.3 }), prio));
    // asma tabela: sonraki tren göstergesi (LED) + saat — dinamik
    for (const e of [-1, 1]) {
      const s = st.s + e * 35;
      add(new THREE.BoxGeometry(0.05, PC - 3.42, 0.05), m.steel, s, -3.8, (PC + 3.42) / 2);
      const box = add(new THREE.BoxGeometry(2.0, 0.42, 0.18), m.black, s, -3.8, 3.2);
      const c = T.canvas(512, 112), tex = T.toTex(c, { mip: false });
      const scr = new THREE.MeshBasicMaterial({ map: tex }); scr._own = true;
      for (const side of [-1, 1]) add(new THREE.PlaneGeometry(1.92, 0.38), scr, s + side * 0.095, -3.8, 3.2, side > 0 ? 0 : Math.PI);
      this.dynamic.push({ key: st.name, kind: 'pid', canvas: c, tex, st, s });
      // saat
      const cs = s + 2.4;
      add(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 28), m.white, cs, -3.8, 3.25, 0).rotateX(Math.PI / 2);
      const cc = T.canvas(256, 256), ct = T.toTex(cc, { mip: false });
      const cm = new THREE.MeshBasicMaterial({ map: ct }); cm._own = true;
      for (const side of [-1, 1]) add(new THREE.CircleGeometry(0.3, 28), cm, cs + side * 0.045, -3.8, 3.25, side > 0 ? 0 : Math.PI);
      add(new THREE.BoxGeometry(0.03, PC - 3.57, 0.03), m.steel, cs, -3.8, (PC + 3.57) / 2);
      this.dynamic.push({ key: st.name, kind: 'clock', canvas: cc, tex: ct });
    }
    // güvenlik kameraları + hoparlörler
    for (let s = st.s - half + 20; s < st.s + half; s += 40) {
      add(new THREE.BoxGeometry(0.12, 0.12, 0.28), m.white, s, -1.4, 3.6);
      add(new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), m.black, s + 6, -4.0, PC - 0.01).rotateX(Math.PI);
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 14), m.white, s + 6, -4.0, PC - 0.01);
      add(new THREE.CylinderGeometry(0.11, 0.09, 0.12, 14), m.white, s + 14, -2.2, PC - 0.07);
    }
    // durma işaret levhaları (hat tarafı duvar): 4 ve 8 vagon
    const stopSign = (txt, col) => { const t = T.textPanel([txt], { w: 128, h: 128, bg: col, fg: '#fff', font: 'bold 80px Arial' }); const mm = new THREE.MeshBasicMaterial({ map: t }); mm._own = true; return mm; };
    add(new THREE.PlaneGeometry(0.5, 0.5), stopSign('8', '#c71b1b'), st.s + half - 1.5, ST_TW - 0.04, 2.0, -Math.PI / 2);
    add(new THREE.PlaneGeometry(0.5, 0.5), stopSign('4', '#1f6fd0'), st.s + half - 1.5, ST_TW - 0.04, 2.6, -Math.PI / 2);
    // "4'LÜ VAGON BÖLGESİ" yazısı (mavi kenar)
    const zt = T.textPanel(["4'LÜ VAGON BÖLGESİ  ·  4-CAR AREA"], { w: 1024, h: 64, bg: '#1f8fd6', fg: '#ffffff', font: 'bold 38px Arial' });
    const zm = new THREE.MeshBasicMaterial({ map: zt }); zm._own = true;
    for (const o of [10, 40, 70]) { const me = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.26), zm); me.applyMatrix4(matAt(tr, st.s + half - o, -1.85, PL_Y + 0.008, O).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2))); g.add(me); }
    if (sty.orangeGuide) {
      const og = new THREE.Mesh(sweep(tr, st.s - acc / 2 - 12, st.s + acc / 2 + 12, [[-3.7, PL_Y + 0.005], [-3.3, PL_Y + 0.005]], O, { ds: 3 }), new THREE.MeshStandardMaterial({ color: 0xe0782a, roughness: 0.5, emissive: 0x301804 }));
      og.geometry.translate(0, 0, 0); g.add(og);
    }
    mergeStatic(g);
    this.root.add(g);
    return g;
  }
  // nesne dünya konumu
  worldAt(s, x, y, out = new THREE.Vector3()) { const { p, r, u } = frameAt(this.track, s, false); return out.set(p.x + r.x * x + u.x * y, p.y + r.y * x + u.y * y, p.z + r.z * x + u.z * y); }
  lightWorld(l, out) { return this.worldAt(l.s, l.off[0], l.off[1], out); }
}
export const M4_CONST = { P_LEN, PL_Y, PL_EDGE, PL_WALL, CH };
