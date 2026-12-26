// Alstom Citadis (İstanbul T1) – 5 modül (M1 kabin, M2 asılı, M3 orta+pantograf, M4 asılı, M5 kabin), tek/çift dizi.
// Dış: kırmızı-turuncu burun maskesi, sarmal siyah ön cam, beyaz-gümüş gövde, kırmızı etek; iç: gri duvar, turkuaz tutamaklar,
// mavi koltuklar, LED tavan, turuncu LED hedef ekranı. Konum: boji modülleri boji noktasına, asılı modüller komşu uçlarına oturur.
import * as THREE from 'three';
import * as T from '../tex.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from '../geo.js';

export const TRAM = {
  W: 1.325, F: 0.35, roof: 3.26, wallTop: 2.7,
  // modüller: uzunluk, boji var mı, kapılar (modül merkezine göre z)
  mods: [{ L: 8.2, bogie: true, doors: [-1.35], cab: 1 }, { L: 4.5, bogie: false, doors: [0] }, { L: 6.0, bogie: true, doors: [0], panto: true }, { L: 4.5, bogie: false, doors: [0] }, { L: 8.2, bogie: true, doors: [1.35], cab: -1 }],
  gap: 0.35, unitLen: 32.8, couple: 0.7,
  doorW: 1.3, doorH: 2.05, winY0: 1.0, winY1: 2.55,
  wheelR: 0.295, bogieB: 1.8,
};
const W = TRAM.W, F = TRAM.F;
const RED = '#d8341f', RED2 = '#b8261a', BODY = '#e9eaea', BODY2 = '#d3d6d8';

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function vinylTex() { return T.memo('tramFloor', () => { const c = T.canvas(512, 512), g = c.getContext('2d'), r = mulberry(3); g.fillStyle = '#7c8285'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(40,42,44,0.5)' : 'rgba(200,205,208,0.45)'; g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); } g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = 0; y < 512; y += 128) g.fillRect(0, y, 512, 2); return T.toTex(c, { repeat: [2, 6] }); }); }
function seatTex() { return T.memo('tramSeat', () => { const c = T.canvas(256, 256), g = c.getContext('2d'), r = mulberry(9); g.fillStyle = '#25356e'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1800; i++) { const v = r(); g.fillStyle = v < 0.3 ? '#3e57a8' : v < 0.55 ? '#16224d' : v < 0.62 ? '#7a8fd0' : '#2c3f80'; g.fillRect(r() * 256, r() * 256, 2 + r() * 5, 1 + r() * 2); } return T.toTex(c, { repeat: [2, 2] }); }); }
function ceilTex() { return T.memo('tramCeil', () => { const c = T.canvas(256, 512), g = c.getContext('2d'); g.fillStyle = '#eceeee'; g.fillRect(0, 0, 256, 512); g.fillStyle = 'rgba(0,0,0,0.08)'; for (let y = 0; y < 512; y += 128) g.fillRect(0, y, 256, 3); g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(124, 0, 8, 512); return T.toTex(c, { repeat: [1, 3] }); }); }

// yan giydirme (modül i, ayna): u = z (-L/2..L/2) → 0..1, v = y (0.36..2.7)
function sideTex(mi, L, holes, mirror) {
  return T.memo('tramSide' + mi + mirror, () => {
    const Wp = 1024, Hp = 256, c = T.canvas(Wp, Hp), g = c.getContext('2d');
    const zx = z => ((mirror ? -z : z) + L / 2) / L * Wp, yv = y => (1 - (y - 0.36) / (2.7 - 0.36)) * Hp;
    const gr = g.createLinearGradient(0, 0, 0, Hp); gr.addColorStop(0, '#f2f3f3'); gr.addColorStop(0.5, BODY); gr.addColorStop(1, BODY2); g.fillStyle = gr; g.fillRect(0, 0, Wp, Hp);
    // pencere kuşağı (siyah, camların çevresi) – Citadis'in koyu bant görünümü
    g.fillStyle = '#121314'; g.fillRect(0, yv(2.62), Wp, yv(0.94) - yv(2.62));
    // kapı çevresi kırmızı çerçeve
    for (const h of holes) if (h.door) { g.fillStyle = RED; const x0 = zx(h.z0) , x1 = zx(h.z1); g.fillRect(Math.min(x0, x1) - 10, yv(2.48), Math.abs(x1 - x0) + 20, yv(0.36) - yv(2.48)); }
    // alt kırmızı şerit
    g.fillStyle = RED; g.fillRect(0, yv(0.62), Wp, yv(0.36) - yv(0.62)); g.fillStyle = RED2; g.fillRect(0, yv(0.42), Wp, yv(0.36) - yv(0.42));
    // ince beyaz ayırıcı
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, yv(0.64), Wp, 2);
    // logo + filo no (kabin modüllerinde)
    if (mi === 0 || mi === 4) {
      g.save(); const lx = zx(mi === 0 ? -3.2 : 3.2); g.translate(lx, yv(0.8)); g.fillStyle = '#1d3f8f'; g.font = 'bold 26px Arial'; g.textAlign = 'center'; g.fillText('metro istanbul', 0, 0); g.restore();
      g.fillStyle = '#222'; g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.fillText(String(800 + mi + 6), zx(mi === 0 ? 2.6 : -2.6), yv(0.8));
    }
    if (mi === 2) { g.fillStyle = '#21409a'; g.beginPath(); g.roundRect(zx(-2.6) - 34, yv(0.86) - 20, 68, 30, 6); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 22px Arial'; g.textAlign = 'center'; g.fillText('T1', zx(-2.6), yv(0.86)); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = T.ANISO; return t;
  });
}
function frontTex() {
  return T.memo('tramFront', () => {
    const c = T.canvas(512, 256), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#ec5430'); gr.addColorStop(1, '#c42b1b'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    // logo (metro istanbul): beyaz yuvarlak köşeli rozet, M harfi
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(222, 54, 68, 72, 14); g.fill(); g.fillStyle = '#1d3f8f'; g.font = 'bold 56px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', 256, 93);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = 'bold 15px Arial'; g.fillText('metro istanbul', 256, 142);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
}
function shapeRR(x0, y0, x1, y1, r, path) { const p = path || new THREE.Shape(); p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1); p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0); return p; }
// yan duvar (z,y düzleminde delikli), x = side*X
function wallGeo(side, X, z0, z1, y0, y1, holes, uvL, inward = false) {
  const sh = new THREE.Shape(); sh.moveTo(z0, y0); sh.lineTo(z1, y0); sh.lineTo(z1, y1); sh.lineTo(z0, y1); sh.lineTo(z0, y0);
  for (const h of holes) { const p = new THREE.Path(); shapeRR(h.z0, h.y0, h.z1, h.y1, h.r || 0.1, p); sh.holes.push(p); }
  const sg = new THREE.ShapeGeometry(sh, 6), p = sg.attributes.position, n = p.count;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const u = p.getX(i), v = p.getY(i); pos[3 * i] = side * X; pos[3 * i + 1] = v; pos[3 * i + 2] = u; uv[2 * i] = (u + uvL / 2) / uvL; uv[2 * i + 1] = (v - y0) / (y1 - y0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const idx = Array.from(sg.index.array); const flip = (side > 0) !== inward; if (flip) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// profil (x,y) listesini z boyunca süpür
function sweepZ(prof, z0, z1, uvL) {
  const pos = [], uv = [], idx = [], n = prof.length;
  let acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  for (const [k, z] of [[0, z0], [1, z1]]) for (let i = 0; i < n; i++) { pos.push(prof[i][0], prof[i][1], z); uv.push((z + uvL / 2) / uvL, acc[i] / acc[n - 1]); }
  for (let i = 0; i < n - 1; i++) idx.push(i, i + n, i + 1, i + 1, i + n, i + n + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const ROOF = [[1.325, 2.7], [1.318, 2.82], [1.28, 2.94], [1.18, 3.06], [0.98, 3.16], [0.62, 3.23], [0.25, 3.255], [0, 3.26]];
const SKIRT = [[1.29, 0.1], [1.31, 0.2], [1.322, 0.3], [1.325, 0.36]];

// burun plan eğrisi (yükseklik y'de: yan → ön yuvarlak → yan), z yerel 0 = burun başı
const NOSE_LV = [0.1, 0.36, 0.7, 1.05, 1.12, 1.6, 2.2, 2.75, 2.92, 3.08, 3.2, 3.26];
export function noseFront(y) { return y < 1.12 ? 1.08 - (y < 0.36 ? (0.36 - y) * 0.3 : 0) : y < 2.92 ? 1.08 - (y - 1.12) * 0.24 : 1.08 - 0.432 - Math.pow((y - 2.92) / 0.34, 1.6) * 0.62; }
function noseHalfW(y) { return y < 0.36 ? 1.29 + (y - 0.1) / 0.26 * 0.035 : y < 2.7 ? W : ROOF.reduce((a, [x, yy]) => (y >= yy ? x : a), W) * (y > 3.2 ? 0.6 : 1); }
export function noseRing(y, inset = 0) {
  const hw = Math.min(noseHalfW(y), W) - inset, f = noseFront(y) - inset, r = Math.min(0.5 + Math.max(0, y - 2.4) * 0.5, hw * 0.95, f * 0.95), pts = [], NA = 14;
  pts.push([hw, 0]); pts.push([hw, f - r]);
  for (let k = 1; k <= NA; k++) { const a = k / NA * Math.PI / 2; pts.push([hw - r + Math.cos(a) * r, f - r + Math.sin(a) * r]); }
  const half = pts.slice(); for (let k = half.length - 2; k >= 0; k--) pts.push([-half[k][0], half[k][1]]);
  return pts;
}
// burun planından düz levha (y yüksekliğinde, zBack'ten buruna), kalınlık th
function nosePlate(y, inset, zN, zBack, th) {
  const R = noseRing(y, inset), sh = new THREE.Shape(); sh.moveTo(R[0][0], zBack - zN);
  for (const [x, z] of R) sh.lineTo(x, z); sh.lineTo(R[R.length - 1][0], zBack - zN); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false, curveSegments: 4 }); g.rotateX(Math.PI / 2); g.translate(0, y, zN); return g;
}

export class Tram {
  constructor({ units = 2, lod = false } = {}) {
    this.units = units; this.lod = lod;
    this.group = new THREE.Group(); this.group.name = 'tram';
    this.cars = []; this.wheels = []; this.pantos = []; this.lights = { head: [], tail: [], pos: [] }; this.dests = []; this.inDests = [];
    this._mats();
    this.mods = [];
    let u = 0;
    for (let un = 0; un < units; un++) {
      TRAM.mods.forEach((md, mi) => {
        const front = un === 0 && mi === 0, rear = un === units - 1 && mi === 4;
        const car = this._module(md, mi, un, { front, rear });
        car.u0 = u; car.u1 = u + md.L; car.L = md.L; car.def = md; car.unit = un; car.mi = mi;
        u += md.L + (mi < 4 ? TRAM.gap : 0);
        this.cars.push(car); this.group.add(car.g); this.mods.push(car);
      });
      u += TRAM.couple;
    }
    this.totalLen = u - TRAM.couple;
    for (const c of this.cars) this._merge(c);
    this._doorInst();
    this.doorOpen = { L: 0, R: 0 }; this.doorTarget = { L: 0, R: 0 };
    this.pantoUp = 1; this.pantoTarget = 1; this.wheelAngle = 0;
    this.cabCar = this.cars[0];
    this.eye = new THREE.Vector3(0, F + 1.62, TRAM.mods[0].L / 2 - 1.55);
    this.setHeadlights(1); this.setDest('KABATAŞ');
  }
  get length() { return this.totalLen; }
  _mats() {
    const std = o => new THREE.MeshStandardMaterial({ roughness: 0.5, ...o });
    this.m = {
      roof: std({ color: 0xeef0f0, roughness: 0.42, metalness: 0.1 }),
      skirt: std({ color: 0xcf3320, roughness: 0.38, metalness: 0.1 }),
      under: std({ color: 0x2a2b2d, roughness: 0.85 }),
      bogie: std({ color: 0x1e1f21, roughness: 0.7, metalness: 0.3 }),
      wheel: std({ color: 0x7a7b7d, roughness: 0.35, metalness: 0.85 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x223038, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }),
      screen: new THREE.MeshPhysicalMaterial({ color: 0x0c1418, roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 }),
      black: std({ color: 0x111213, roughness: 0.4 }), rubber: std({ color: 0x151515, roughness: 0.9 }),
      grey: std({ color: 0x8a9096, roughness: 0.4, metalness: 0.5 }), steel: std({ color: 0xc8cdd1, roughness: 0.25, metalness: 0.9 }),
      red: std({ color: 0xd8391f, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
      front: std({ map: frontTex(), roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
      bodyW: std({ color: 0xeceeee, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }),
      door: std({ color: 0xe3e5e6, roughness: 0.35, metalness: 0.2 }),
      doorRed: std({ color: 0xd2321f, roughness: 0.35 }),
      bellows: std({ color: 0x1c1c1c, roughness: 0.95 }),
      inWall: std({ color: 0xe6e8e8, roughness: 0.6, emissive: 0xbfc3c4, emissiveIntensity: 0.45, side: THREE.DoubleSide }),
      cabTrim: std({ color: 0xb9bec1, roughness: 0.55, emissive: 0x2a2d2f, emissiveIntensity: 0.4 }),
      inFloor: std({ map: vinylTex(), roughness: 0.6, emissive: 0xffffff, emissiveMap: vinylTex(), emissiveIntensity: 0.32 }),
      inCeil: std({ map: ceilTex(), roughness: 0.7, emissive: 0xffffff, emissiveMap: ceilTex(), emissiveIntensity: 0.62, side: THREE.DoubleSide }),
      ledStrip: new THREE.MeshBasicMaterial({ color: 0xf4f8ff }),
      pole: std({ color: 0x6cb9b1, roughness: 0.3, metalness: 0.25, emissive: 0x2f5c58, emissiveIntensity: 0.5 }),
      strap: std({ color: 0x8b8f92, roughness: 0.6, emissive: 0x3a3c3e, emissiveIntensity: 0.4 }),
      seat: std({ map: seatTex(), roughness: 0.8, emissive: 0x1a2a6a, emissiveIntensity: 0.35 }),
      seatShell: std({ color: 0xb9bdbf, roughness: 0.4, emissive: 0x5a5d5f, emissiveIntensity: 0.4 }),
      podium: std({ color: 0x9da2a5, roughness: 0.6, emissive: 0x4a4d4f, emissiveIntensity: 0.4 }),
      headOn: new THREE.MeshBasicMaterial({ color: 0xffffff }), headOff: std({ color: 0xaab0b4, roughness: 0.1, metalness: 0.9 }),
      tailOn: new THREE.MeshBasicMaterial({ color: 0xff1a12 }), tailOff: std({ color: 0x4a0d0d, roughness: 0.2 }),
      posOn: new THREE.MeshBasicMaterial({ color: 0xfff6e0 }),
      cabWall: std({ color: 0xc6cacd, roughness: 0.55, emissive: 0x707478, emissiveIntensity: 0.32, side: THREE.DoubleSide }),
      cabFloor: std({ color: 0x3a3d40, roughness: 0.9, emissive: 0x111111 }),
      cabSeat: std({ color: 0x1b1d20, roughness: 0.8, emissive: 0x060606 }),
    };
    this.m.side = {};
  }
  _sideMat(mi, mirror, L, holes) { const k = mi + '_' + mirror; if (!this.m.side[k]) this.m.side[k] = new THREE.MeshStandardMaterial({ map: sideTex(mi, L, holes, mirror), roughness: 0.32, metalness: 0.12 }); return this.m.side[k]; }
  _module(md, mi, un, { front, rear }) {
    const m = this.m, g = new THREE.Group(), L = md.L, L2 = L / 2;
    const car = { g, doors: [], wheels: [], bogies: [], mi, un };
    const cabF = md.cab === 1, cabR = md.cab === -1;
    // gövde z aralığı (burun bölgesi hariç)
    const zA = cabR ? -L2 + 1.15 : -L2, zB = cabF ? L2 - 1.15 : L2;
    // delikler: kapılar + pencereler
    const holes = [], dw = TRAM.doorW / 2;
    for (const z of md.doors) holes.push({ z0: z - dw, z1: z + dw, y0: F + 0.01, y1: F + TRAM.doorH, r: 0.08, door: true });
    const segs = []; let a = zA + 0.25;
    const doorsS = [...md.doors].sort((p, q) => p - q);
    for (const z of doorsS) { segs.push([a, z - dw - 0.22]); a = z + dw + 0.22; }
    segs.push([a, zB - 0.25]);
    if (cabF) segs[segs.length - 1][1] = L2 - 2.15; if (cabR) segs[0][0] = -L2 + 2.15;
    for (const [s0, s1] of segs) { const len = s1 - s0; if (len < 0.5) continue; const n = len > 2.6 ? 2 : 1, w = (len - 0.16 * (n - 1)) / n; for (let k = 0; k < n; k++) { const z0 = s0 + k * (w + 0.16); holes.push({ z0, z1: z0 + w, y0: TRAM.winY0, y1: TRAM.winY1, r: 0.14 }); } }
    // kabin yan camı (küçük, burun öncesi)
    if (cabF) holes.push({ z0: L2 - 1.95, z1: L2 - 1.25, y0: 1.1, y1: 2.55, r: 0.1 });
    if (cabR) holes.push({ z0: -L2 + 1.25, z1: -L2 + 1.95, y0: 1.1, y1: 2.55, r: 0.1 });
    for (const side of [1, -1]) {
      const mat = this._sideMat(mi, side < 0, L, holes);
      g.add(new THREE.Mesh(wallGeo(side, W, zA, zB, 0.36, TRAM.wallTop, holes, L), mat));
      if (!this.lod) {
        g.add(new THREE.Mesh(wallGeo(side, W - 0.07, zA, zB, F, TRAM.wallTop, holes, L, true), m.inWall));
        // pencere/kapı söveleri (kalınlık)
        for (const h of holes) { const rv = this._reveal(side, h); if (rv) g.add(new THREE.Mesh(rv, h.door ? m.black : m.inWall)); }
      }
      for (const h of holes) if (!h.door) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(h.z1 - h.z0, h.y1 - h.y0), m.glass); gl.rotation.y = Math.PI / 2; gl.position.set(side * (W - 0.02), (h.y0 + h.y1) / 2, (h.z0 + h.z1) / 2); g.add(gl); }
    }
    // etek + çatı
    const sk = side => SKIRT.map(([x, y]) => [side * x, y]);
    g.add(new THREE.Mesh(sweepZ(sk(1).reverse(), zA, zB, L), m.skirt)); g.add(new THREE.Mesh(sweepZ(sk(-1), zA, zB, L), m.skirt));
    const roofP = [...ROOF.map(([x, y]) => [x, y]), ...ROOF.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    g.add(new THREE.Mesh(sweepZ(roofP, zA, zB, L), m.roof));
    // taban altı
    const ch = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, zB - zA), m.under); ch.position.set(0, 0.28, (zA + zB) / 2); g.add(ch);
    // çatı donanımı (beyaz kaporta) – klima / konvertör / direnç
    { const len = (zB - zA) - (md.panto ? 3.4 : 1.2); if (len > 1) { const box = new THREE.Mesh(roundedBox(1.9, 0.34, len, 0.12, 2), m.roof); box.position.set(0, 3.38, md.panto ? zA + 0.6 + len / 2 : (zA + zB) / 2); g.add(box); const gr = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.02, Math.min(1.6, len - 0.4)), m.grey); gr.position.set(0, 3.56, box.position.z); g.add(gr); } }
    // kapılar (çizim: Tram._doorInst – tüm kanatlar tek örneklenmiş mesh)
    for (const side of [1, -1]) for (const z of md.doors) car.doors.push({ side: side > 0 ? 'L' : 'R', sx: side, z });
    // boji (alçak tabanlı: küçük tekerlek, etek arkasında)
    if (md.bogie) {
      const bg = new THREE.Group(); bg.userData.keep = !this.lod; bg.position.set(0, 0, 0);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 2.4), m.bogie); fr.position.y = 0.34; bg.add(fr);
      for (const az of [-TRAM.bogieB / 2, TRAM.bogieB / 2]) {
        const ax = new THREE.Group(); ax.position.set(0, TRAM.wheelR, az);
        for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(TRAM.wheelR, TRAM.wheelR, 0.11, 20), m.wheel); w.rotation.z = Math.PI / 2; w.position.x = sx * 0.72; ax.add(w); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.13, 8), m.bogie); hub.rotation.z = Math.PI / 2; hub.position.x = sx * 0.72; ax.add(hub); }
        bg.add(ax); if (!this.lod) { car.wheels.push(ax); this.wheels.push(ax); }
      }
      // manyetik ray freni pabuçları
      for (const sx of [-0.72, 0.72]) { const mb = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.0), m.grey); mb.position.set(sx, 0.06, 0); mb.userData.trackBrake = true; bg.add(mb); (car.tb ||= []).push(mb); }
      g.add(bg); car.bogies.push(bg);
    }
    // pantograf (M3)
    if (md.panto) this._pantograph(g, car, zB - 1.6);
    // körük (arka uçta, sonraki modüle)
    if (mi < 4) { const b = new THREE.Mesh(this._bellowsGeo(), m.bellows); b.position.z = -L2 - TRAM.gap / 2; g.add(b); }
    // iç mekân
    if (!this.lod) this._interior(g, car, md, L, zA, zB, holes);
    // burunlar
    if (cabF) this._nose(g, car, 1, front ? 'front' : 'inner', L);
    if (cabR) this._nose(g, car, -1, rear ? 'rear' : 'inner', L);
    if (cabF && front && !this.lod) this._cabInterior(g, car, L);
    return car;
  }
  _bellowsGeo() {
    if (this._bg) return this._bg;
    const geos = [];
    for (let k = 0; k < 5; k++) { const b = roundedBox(2.42 - (k % 2) * 0.05, 2.75 - (k % 2) * 0.05, TRAM.gap / 5 + 0.01, 0.12, 2); b.translate(0, F + 1.4, -TRAM.gap / 2 + (k + 0.5) * TRAM.gap / 5); geos.push(b); }
    return this._bg = mergeGeometries(geos);
  }
  _reveal(side, h) {
    // delik kenarı boyunca dış duvar ile iç duvar arasındaki kalınlık (dikdörtgen yaklaşık)
    const x0 = side * W, x1 = side * (W - 0.07), pos = [];
    const P = [[h.z0, h.y0], [h.z1, h.y0], [h.z1, h.y1], [h.z0, h.y1], [h.z0, h.y0]];
    for (let i = 0; i < 4; i++) { const [za, ya] = P[i], [zb, yb] = P[i + 1]; pos.push(x0, ya, za, x1, ya, za, x1, yb, zb, x0, ya, za, x1, yb, zb, x0, yb, zb); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    return g;
  }
  _pantograph(g, car, z) {
    const m = this.m, pg = new THREE.Group(); pg.position.set(0, 3.42, z); pg.userData.keep = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.3), m.grey); pg.add(base);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.5, 0.5]) { const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0x7a2a1a, roughness: 0.4 })); ins.position.set(sx, -0.08, sz); pg.add(ins); }
    const lower = new THREE.Group(); lower.position.set(0, 0.08, 0.55); pg.add(lower);
    const la = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 1.65), m.grey); la.position.z = -0.825; lower.add(la);
    const upper = new THREE.Group(); upper.position.set(0, 0, -1.65); lower.add(upper);
    const ua = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.7), m.grey); ua.position.z = 0.85; upper.add(ua);
    const head = new THREE.Group(); head.position.set(0, 0, 1.7); upper.add(head);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.045, 0.08), m.black); bow.position.y = 0.06; head.add(bow);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.028, 0.06), new THREE.MeshStandardMaterial({ color: 0x2e2e2e })); strip.position.y = 0.095; head.add(strip);
    for (const sx of [-0.7, 0.7]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.07), m.black); h.position.set(sx, 0.04, 0); h.rotation.z = sx > 0 ? -0.45 : 0.45; head.add(h); }
    const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8), m.black); spring.rotation.x = Math.PI / 2; spring.position.set(0.25, 0.1, 0.2); pg.add(spring);
    g.add(pg);
    const p = { pg, lower, upper, head }; car.panto = p; this.pantos.push(p); this._setPanto(p, 1);
  }
  _setPanto(p, k) {
    // tel 5.8 m; alt kol mafsalı ~3.5 m → temas yüksekliği d (mafsal üstü). Alt kol α, üst kol −φ, baş yatay kalır.
    const d = 0.12 + 2.08 * k, a1 = 1.65, a2 = 1.7;
    const al = Math.asin(Math.min(0.99, d / (a1 + a2))), ph = Math.acos(Math.min(1, a1 * Math.cos(al) / a2));
    p.lower.rotation.x = al; p.upper.rotation.x = -ph - al; p.head.rotation.x = ph;
  }
  _interior(g, car, md, L, zA, zB, holes) {
    const m = this.m, L2 = L / 2;
    const iz0 = md.cab === -1 ? -L2 + 2.1 : zA + 0.05, iz1 = md.cab === 1 ? L2 - 2.1 : zB - 0.05, len = iz1 - iz0, zc = (iz0 + iz1) / 2;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.55, len), m.inFloor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, F + 0.005, zc); g.add(fl);
    // tavan: düz orta + eğimli kenarlar, iki LED şerit
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(1.5, len), m.inCeil); ce.rotation.x = Math.PI / 2; ce.position.set(0, 2.6, zc); g.add(ce);
    for (const sx of [1, -1]) {
      const sl = new THREE.Mesh(new THREE.PlaneGeometry(0.55, len), m.inCeil); sl.rotation.x = Math.PI / 2; sl.rotation.y = sx * 0.42; sl.position.set(sx * 1.0, 2.5, zc); g.add(sl);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(0.16, len - 0.3), m.ledStrip); led.rotation.x = Math.PI / 2; led.position.set(sx * 0.6, 2.592, zc); g.add(led);
      // tavan bagaj/kanal (koyu)
      const du = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, len), m.seatShell); du.position.set(sx * 1.24, 2.38, zc); g.add(du);
    }
    // turkuaz tavan rayları + askı kayışları
    const rails = [], straps = [];
    for (const sx of [0.62, -0.62]) {
      const r = new THREE.CylinderGeometry(0.017, 0.017, len - 0.2, 8); r.rotateX(Math.PI / 2); r.translate(sx, 2.05, zc); rails.push(r);
      for (let z = iz0 + 0.3; z < iz1 - 0.2; z += 0.42) { const s = new THREE.TorusGeometry(0.075, 0.012, 5, 12); s.translate(sx, 1.82, z); straps.push(s); const b = new THREE.BoxGeometry(0.025, 0.16, 0.012); b.translate(sx, 1.96, z); straps.push(b); }
      // tavana bağlantı
      for (let z = iz0 + 0.6; z < iz1; z += 1.6) { const c = new THREE.CylinderGeometry(0.012, 0.012, 0.55, 6); c.translate(sx, 2.32, z); rails.push(c); }
    }
    // dikey direkler: kapı kenarları + koltuk köşeleri
    const poleAt = (x, z, y0 = F, y1 = 2.6) => { const p = new THREE.CylinderGeometry(0.019, 0.019, y1 - y0, 10); p.translate(x, (y0 + y1) / 2, z); rails.push(p); };
    for (const z of md.doors) for (const sx of [0.78, -0.78]) { poleAt(sx, z); }
    // koltuk grupları: pencere bölgelerinde, 2+2 karşılıklı
    const seats = [], shells = [], pods = [];
    for (const h of holes) if (!h.door && h.y0 < 1.2 && Math.abs(h.z1 - h.z0) > 0.8 && h.z0 > iz0 - 0.1 && h.z1 < iz1 + 0.1) {
      const zc2 = (h.z0 + h.z1) / 2, wlen = h.z1 - h.z0;
      for (const sx of [1, -1]) {
        const pairs = wlen > 1.5 ? [[-1, zc2 - 0.42], [1, zc2 + 0.42]] : [[sx, zc2]];
        for (const [face, z] of pairs) {
          const x = sx * 0.78, pod = md.bogie ? 0.18 : 0;
          if (pod) { const pd = new THREE.BoxGeometry(1.0, pod, 0.9); pd.translate(x, F + pod / 2, z); pods.push(pd); }
          const y = F + pod;
          const cush = new THREE.BoxGeometry(0.92, 0.1, 0.44); cush.translate(x, y + 0.44, z); seats.push(cush);
          const back = new THREE.BoxGeometry(0.92, 0.58, 0.08); back.rotateX(face * 0.12); back.translate(x, y + 0.8, z - face * 0.22); seats.push(back);
          const sh = new THREE.BoxGeometry(0.96, 0.66, 0.04); sh.rotateX(face * 0.12); sh.translate(x, y + 0.79, z - face * 0.27); shells.push(sh);
          const leg = new THREE.BoxGeometry(0.9, 0.36, 0.06); leg.translate(x, y + 0.2, z - face * 0.05); shells.push(leg);
          // tutamak (koltuk arkası üst) + koridor direği
          const gh = new THREE.CylinderGeometry(0.014, 0.014, 0.9, 6); gh.rotateZ(Math.PI / 2); gh.translate(x, y + 1.13, z - face * 0.27); rails.push(gh);
          poleAt(sx * 0.33, z - face * 0.27, y + 0.4);
        }
      }
    }
    const mk = (arr, mat) => { if (arr.length) g.add(new THREE.Mesh(mergeGeometries(arr.map(x => x.index ? x.toNonIndexed() : x)), mat)); };
    mk(rails, m.pole); mk(straps, m.strap); mk(seats, m.seat); mk(shells, m.seatShell); mk(pods, m.podium);
    // iç LED hedef/sonraki durak ekranı (turuncu nokta matris) – modül uçlarında
    if (md.L > 5) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 64; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.08), m.black); box.position.set(0, 2.42, md.cab === 1 ? iz1 - 0.15 : md.cab === -1 ? iz0 + 0.15 : iz1 - 0.15); g.add(box);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.105), new THREE.MeshBasicMaterial({ map: tex })); scr.position.copy(box.position); scr.position.z += md.cab === -1 ? 0.041 : -0.041; scr.rotation.y = md.cab === -1 ? 0 : Math.PI; scr.userData.keep = true; g.add(scr);
      this.inDests.push({ canvas: c, tex });
    }
    // geçit portalları (modül uçlarında kavisli çerçeve)
    for (const [z, sg] of [[zA + 0.02, 1], [zB - 0.02, -1]]) {
      if ((md.cab === 1 && sg < 0) || (md.cab === -1 && sg > 0)) continue;
      const sh = new THREE.Shape(); shapeRR(-1.3, F, 1.3, 2.62, 0.05, sh); sh.holes.push(shapeRR(-0.95, F + 0.02, 0.95, 2.28, 0.35, new THREE.Path()));
      const pg = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }); pg.translate(0, 0, z - (sg > 0 ? 0 : 0.05));
      g.add(new THREE.Mesh(pg, m.inWall));
      // döner tabla
      const tt = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24, 0, Math.PI), m.steel); tt.rotation.x = -Math.PI / 2; tt.position.set(0, F + 0.008, z); tt.rotation.z = sg > 0 ? Math.PI : 0; g.add(tt);
    }
    // iç körük tüneli
    if (md.cab !== 1 || car.mi !== 0) { }
  }
  _nose(g, car, dir, kind, L) {
    const m = this.m, L2 = L / 2;
    const zN = dir * (L2 - 1.15), zT = dir * L2; // burun başı / uç
    const lv = NOSE_LV, front = noseFront, ring = noseRing;
    const bands = [[0, 3, 'red'], [3, 4, 'red'], [4, 8, 'glass'], [8, lv.length - 1, 'cap']];
    const geoBand = (i0, i1, frontOnly) => {
      const pos = [], uv = [], idx = []; let cols = 0;
      for (let i = i0; i <= i1; i++) { const y = lv[i], R = ring(y); cols = R.length; for (const [x, z] of R) { pos.push(x, y, zN + dir * z); uv.push((x + W) / (2 * W), (y - lv[i0]) / (lv[i1] - lv[i0] || 1)); } }
      for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < cols - 1; k++) { const a = i * cols + k, b = a + 1, c = a + cols, d = c + 1; if (dir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
    };
    // alt: kırmızı (logo dokusu), etek koyu
    g.add(new THREE.Mesh(geoBand(1, 4), m.front));
    g.add(new THREE.Mesh(geoBand(0, 1), m.under));
    // ön cam (sarmal) + A direkleri (kırmızı şerit)
    const scr = new THREE.Mesh(geoBand(4, 8), m.screen); scr.renderOrder = 2; g.add(scr);
    // cam arkası koyu çerçeve iç (cam kenar contası)
    // üst başlık (beyaz) – hedef ekranı bu bölümün içinde
    g.add(new THREE.Mesh(geoBand(8, lv.length - 1), m.bodyW));
    // burun kapağı (tepe) kapama: üst seviye halkasını üçgenle
    { const R = ring(lv[lv.length - 1]), pos = [], y = lv[lv.length - 1]; for (let k = 0; k < R.length - 1; k++) pos.push(0, y, zN, R[k][0], y, zN + dir * R[k][1], R[k + 1][0], y, zN + dir * R[k + 1][1]); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); const me = new THREE.Mesh(geo, m.bodyW); g.add(me); }
    // A direkleri (kırmızı): cam bandı üstünde köşe yayının başında
    for (const sx of [1, -1]) {
      const pts = []; for (let i = 4; i <= 8; i++) { const y = lv[i], R = ring(y), k = 2 + 3; const [x, z] = R[k]; pts.push(new THREE.Vector3(sx * x * 1.002, y, zN + dir * z * 1.002)); }
      const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.055, 6); g.add(new THREE.Mesh(tg, m.red));
      // içeriden: açık gri iç kaplama dikmesi (ref_8) – dış kırmızıyı kapatır
      if (kind !== 'inner' && !this.lod) {
        const ip = pts.map(p => new THREE.Vector3(p.x * 0.965, p.y, zN + (p.z - zN) * 0.965));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ip), 10, 0.068, 8), m.cabTrim));
      }
    }
    if (kind !== 'inner' && !this.lod) {
      // iç cam alt çerçevesi (gri) – konsol kenarında kırmızı görünmesin
      const R = ring(1.13), ip = R.map(([x, z]) => new THREE.Vector3(x * 0.975, 1.13, zN + dir * z * 0.975));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ip), 60, 0.045, 6), m.cabTrim));
    }
    // cam alt/üst çerçeve şeritleri
    for (const yy of [1.12, 2.92]) { const R = ring(yy), pts = R.map(([x, z]) => new THREE.Vector3(x * 1.003, yy, zN + dir * z * 1.003)); g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.03, 5), yy < 2 ? m.red : m.black)); }
    // farlar: alt köşelerde iki LED grubu, üstte konum lambaları
    const lampsH = [], lampsT = [], lampsP = [];
    for (const sx of [1, -1]) {
      const R = ring(0.72), k = 4 + 6, [x, z] = R[k];
      const hg = new THREE.Group(); hg.position.set(sx * x * 0.98, 0.72, zN + dir * z * 0.99); hg.rotation.y = dir > 0 ? sx * 0.55 : Math.PI - sx * 0.55; g.add(hg);
      const hous = new THREE.Mesh(roundedBox(0.34, 0.15, 0.06, 0.04), m.black); hg.add(hous);
      for (const ox of [-0.08, 0.08]) { const h = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), m.headOff); h.position.set(ox, 0, 0.032); h.userData.keep = kind !== 'inner'; hg.add(h); lampsH.push(h); }
      const t = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.05), m.tailOff); t.position.set(sx * 0.0 + (dir * sx > 0 ? 0.13 : -0.13), 0.0, 0.033); t.userData.keep = kind !== 'inner'; hg.add(t); lampsT.push(t);
      const pl = new THREE.Mesh(new THREE.CircleGeometry(0.03, 10), m.headOff); const R2 = ring(3.0), [x2, z2] = R2[6]; pl.position.set(sx * x2 * 1.01, 2.99, zN + dir * z2 * 1.01); pl.rotation.y = dir > 0 ? sx * 0.6 : Math.PI - sx * 0.6; pl.userData.keep = kind !== 'inner'; g.add(pl); lampsP.push(pl);
    }
    if (kind === 'front') { this.lights.head.push(...lampsH); this.lights.pos.push(...lampsP); this.lights.tailFront = lampsT; }
    if (kind === 'rear') { this.lights.tail.push(...lampsT); this.lights.rearHead = lampsH; }
    // hedef ekranı (cam arkası üst)
    if (kind !== 'inner' || !this.lod) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 64; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const d = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.17), new THREE.MeshBasicMaterial({ map: tex })); const zf = front(2.72) - 0.12;
      d.position.set(0, 2.72, zN + dir * zf); d.rotation.y = dir > 0 ? 0 : Math.PI; d.rotation.x = -dir * 0.24 * dir; d.userData.keep = true; g.add(d);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 0.05), m.black); bk.position.copy(d.position); bk.position.z -= dir * 0.03; bk.rotation.copy(d.rotation); g.add(bk);
      this.dests.push({ canvas: c, tex });
    }
    // silecek (büyük, tek)
    if (kind === 'front') {
      const wp = new THREE.Group(); wp.position.set(0.0, 1.16, zN + dir * (front(1.16) + 0.02)); wp.rotation.x = -0.24; wp.userData.keep = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.05, 0.02), m.black); arm.position.y = 0.52; wp.add(arm);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.1, 0.03), m.rubber); bl.position.set(0.02, 0.62, 0.01); wp.add(bl);
      g.add(wp); car.wiper = wp;
      // ayna-kamera kolları
      for (const sx of [1, -1]) { const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.05), m.black); arm2.position.set(sx * (W + 0.12), 2.75, zN + dir * 0.15); g.add(arm2); const cam = new THREE.Mesh(roundedBox(0.1, 0.16, 0.2, 0.03), m.black); cam.position.set(sx * (W + 0.26), 2.7, zN + dir * 0.18); g.add(cam); }
    }
    // kapama: burun başında iç bölme (kabin arka duvarı değil – gövde ucu boşluğu)
    car.frontZ = zT;
  }
  _cabInterior(g, car, L) {
    const m = this.m, L2 = L / 2, zP = L2 - 2.1; // kabin bölmesi
    // bölme duvarı (yolcu tarafı), kapı penceresi
    const sh = new THREE.Shape(); sh.moveTo(-W + 0.08, F); sh.lineTo(W - 0.08, F); sh.lineTo(W - 0.08, 2.62); sh.lineTo(-W + 0.08, 2.62); sh.lineTo(-W + 0.08, F);
    sh.holes.push(shapeRR(-0.35, 1.25, 0.35, 2.1, 0.06, new THREE.Path()));
    const pw = new THREE.Mesh(new THREE.ShapeGeometry(sh), m.cabWall); pw.position.z = zP; g.add(pw);
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.85), m.glass); pg.position.set(0, 1.675, zP); g.add(pg);
    // kabin tabanı (yükseltilmiş platform), tavan, yan kaplama
    const zN = L2 - 1.15;
    g.add(new THREE.Mesh(nosePlate(F + 0.2, 0.04, zN, zP, 0.2), m.cabFloor));
    g.add(new THREE.Mesh(nosePlate(2.68, 0.03, zN, zP, 0.02), m.cabWall));
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), m.ledStrip); lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 2.655, zP + 0.7); g.add(lamp);
    // sürücü koltuğu (ortada, koyu kumaş, kolçaklı)
    const seat = new THREE.Group(); seat.position.set(0, F + 0.2, L2 - 1.55);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.42, 10), m.grey); base.position.y = 0.21; seat.add(base);
    const cush = new THREE.Mesh(roundedBox(0.52, 0.12, 0.5, 0.05), m.cabSeat); cush.position.y = 0.48; seat.add(cush);
    const back = new THREE.Mesh(roundedBox(0.5, 0.72, 0.1, 0.05), m.cabSeat); back.position.set(0, 0.88, -0.27); back.rotation.x = -0.14; seat.add(back);
    const hr = new THREE.Mesh(roundedBox(0.3, 0.18, 0.08, 0.04), m.cabSeat); hr.position.set(0, 1.34, -0.33); seat.add(hr);
    const arm = new THREE.Mesh(roundedBox(0.08, 0.06, 0.38, 0.02), m.cabSeat); arm.position.set(-0.3, 0.68, -0.02); seat.add(arm);
    g.add(seat);
    car.cabZ = zP;
  }
  // statik parçaları birleştir
  _merge(car) {
    const g = car.g; g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), buckets = new Map(), rm = [];
    g.traverse(o => {
      if (o === g || !o.isMesh || o.isInstancedMesh) return;
      for (let p = o; p && p !== g; p = p.parent) if (p.userData.keep) return;
      let geo = o.geometry.clone(); if (geo.index) geo = geo.toNonIndexed();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      geo.morphAttributes = {}; geo.clearGroups();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const key = o.material.uuid; if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], ro: o.renderOrder });
      buckets.get(key).geos.push(geo); rm.push(o);
    });
    for (const o of rm) o.parent.remove(o);
    for (const { mat, geos, ro } of buckets.values()) { const mg = mergeGeometries(geos, false); if (!mg) continue; const me = new THREE.Mesh(mg, mat); me.renderOrder = ro; me.castShadow = !mat.transparent; me.receiveShadow = true; g.add(me); }
  }
  setDoors(side, open) { this.doorTarget[side] = open ? 1 : 0; }
  setSalonLights(on) {
    const m = this.m, k = on ? 1 : 0.1;
    this._sb ||= { inWall: m.inWall.emissiveIntensity, inFloor: m.inFloor.emissiveIntensity, inCeil: m.inCeil.emissiveIntensity, seat: m.seat.emissiveIntensity, seatShell: m.seatShell.emissiveIntensity, pole: m.pole.emissiveIntensity, podium: m.podium.emissiveIntensity };
    for (const [n, v] of Object.entries(this._sb)) m[n].emissiveIntensity = v * k; m.ledStrip.color.setScalar(on ? 0.96 : 0.12);
  }
  setHeadlights(mode) {
    for (const h of this.lights.head || []) h.material = mode ? this.m.headOn : this.m.headOff;
    for (const h of this.lights.pos || []) h.material = mode ? this.m.posOn : this.m.headOff;
    for (const t of this.lights.tail || []) t.material = this.m.tailOn;
    for (const t of this.lights.tailFront || []) t.material = this.m.tailOff;
    this.headMode = mode;
  }
  setDest(text, next) {
    const draw = (d, t) => { const g = d.canvas.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#ff9a1a'; g.font = 'bold 42px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.toLocaleUpperCase('tr'), 256, 34); g.fillStyle = 'rgba(0,0,0,0.5)'; for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 512, 1); for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1, 64); d.tex.needsUpdate = true; };
    if (text !== this._destT) { this._destT = text; for (const d of this.dests) draw(d, text); }
    const nt = next || text; if (nt !== this._nextT) { this._nextT = nt; for (const d of this.inDests) draw(d, nt); }
  }
  update(dt, v) {
    for (const side of ['L', 'R']) { const tg = this.doorTarget[side]; let o = this.doorOpen[side]; const sp = tg > o ? 0.5 : 0.42; o += Math.max(-sp * dt, Math.min(sp * dt, tg - o)); this.doorOpen[side] = o; }
    const blink = (performance.now() / 250 | 0) % 2;
    for (const side of ['L', 'R']) { const o = this.doorOpen[side]; this._lampCol[side] = o > 0.01 && o < 0.99 ? (blink ? 0xffa000 : 0x331d00) : (o >= 0.99 ? 0xffa000 : 0x331d00); }
    this.wheelAngle += v * dt / TRAM.wheelR; for (const w of this.wheels) w.rotation.x = this.wheelAngle;
    this.pantoUp += Math.max(-dt * 0.4, Math.min(dt * 0.4, this.pantoTarget - this.pantoUp)); for (const p of this.pantos) this._setPanto(p, this.pantoUp);
  }
  // manyetik ray freni pabuçları (görsel iniş)
  setTrackBrake(on) { for (const c of this.cars) for (const b of c.tb || []) b.position.y = on ? 0.015 : 0.06; }
  // konum: boji modülleri boji noktasında hat teğetiyle, asılı modüller komşu uç noktaları arasında
  place(track, sHead, dirSign = 1, dt = 0, dyn = null) {
    const up = new THREE.Vector3(0, 1, 0), v = dyn ? Math.abs(dyn.v) : 0;
    this.susp ||= this.cars.map(() => ({ r: 0, rv: 0, p: 0, pv: 0, h: 0, hv: 0 }));
    const ends = [];
    const pose = (i, mid, fwd) => {
      const c = this.cars[i], right = new THREE.Vector3().crossVectors(fwd, up).normalize(), u = new THREE.Vector3().crossVectors(right, fwd).normalize();
      const mtx = new THREE.Matrix4().makeBasis(right.clone().negate(), u, fwd);
      if (dt > 0 && dyn) {
        const S = this.susp[i], h = Math.min(dt, 0.033), sc = c.s;
        const turn = Math.sign(track.radius(sc)) || 0;
        const latA = (dyn.latAcc || 0) * -turn;
        const tgt = { r: irr(sc, 2) * 0.0022 - latA * 0.012, p: irr(sc, 1) * 0.0015 - dyn.a * 0.0022, h: irr(sc, 3) * 0.003 };
        const sd = (k, f, z) => { const w = 2 * Math.PI * f; S[k + 'v'] += (w * w * (tgt[k] - S[k]) - 2 * z * w * S[k + 'v']) * h; S[k] += S[k + 'v'] * h; };
        sd('r', 1.1, 0.25); sd('p', 1.4, 0.3); sd('h', 1.5, 0.3);
        // ray eki / kaynak (12 m) darbesi
        S.j ??= Math.floor(sc / 12); const j = Math.floor(sc / 12); if (j !== S.j) { S.j = j; if (v > 1 && c.def.bogie) { const k = Math.min(1, v / 15); S.hv -= 0.006 * k; S.rv += (j % 2 ? 1 : -1) * 0.002 * k; this.onJoint?.(i, 0, v); } }
        const t = performance.now() / 1000, vib = Math.min(1, v / 18) * 0.0006;
        const loc = new THREE.Matrix4().makeTranslation(0, S.h + vib * Math.sin(t * 57 + i) + 0.9, 0).multiply(new THREE.Matrix4().makeRotationZ(S.r)).multiply(new THREE.Matrix4().makeRotationX(S.p)).multiply(new THREE.Matrix4().makeTranslation(0, -0.9, 0));
        mtx.multiply(loc);
      }
      c.g.matrixAutoUpdate = false; c.g.matrix.copy(mtx).premultiply(new THREE.Matrix4().makeTranslation(mid.x, mid.y, mid.z)); c.g.matrixWorldNeedsUpdate = true;
      // bojiler hat yönüne döner
      if (c.bogies.length) { const inv = new THREE.Matrix4().copy(c.g.matrix).invert(), loc2 = track.tangent(c.s).clone().transformDirection(inv); c.bogies[0].rotation.y = Math.atan2(loc2.x, loc2.z); }
    };
    // 1) boji modülleri
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]; if (!c.def.bogie) continue;
      const sc = sHead - dirSign * (c.u0 + c.L / 2); c.s = sc;
      const mid = track.pos(sc), fwd = track.tangent(sc).multiplyScalar(dirSign);
      pose(i, mid, fwd);
      ends[i] = { f: mid.clone().addScaledVector(fwd, c.L / 2 + TRAM.gap / 2), r: mid.clone().addScaledVector(fwd, -c.L / 2 - TRAM.gap / 2) };
    }
    // 2) asılı modüller: önceki modülün arka eklem noktası ↔ sonrakinin ön eklem noktası
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]; if (c.def.bogie) continue;
      const a = ends[i - 1].r, b = ends[i + 1].f; const mid = a.clone().add(b).multiplyScalar(0.5), fwd = a.clone().sub(b).normalize();
      c.s = sHead - dirSign * (c.u0 + c.L / 2); pose(i, mid, fwd);
    }
    this._updLeaves();
  }
  // ---------- kapı kanatları: tek InstancedMesh (gövde) + cam + kapı lambaları ----------
  _doorInst() {
    const m = this.m, dw = TRAM.doorW / 2, H = TRAM.doorH - 0.04, lw = dw - 0.015, T = 0.045;
    const col = (g, c) => { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3), cc = new THREE.Color(c); for (let i = 0; i < n; i++) { a[3 * i] = cc.r; a[3 * i + 1] = cc.g; a[3 * i + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g; };
    // çerçeve: pencere delikli levha (yerel: x dışa, y yukarı, z kanat genişliği; kanat ortası 0)
    const sh = new THREE.Shape(); sh.moveTo(-lw / 2, -H / 2); sh.lineTo(lw / 2, -H / 2); sh.lineTo(lw / 2, H / 2); sh.lineTo(-lw / 2, H / 2); sh.closePath();
    sh.holes.push(shapeRR(-lw / 2 + 0.07, -H / 2 + 0.42, lw / 2 - 0.07, H / 2 - 0.1, 0.06, new THREE.Path()));
    const fr = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 3 }); fr.rotateY(-Math.PI / 2); fr.translate(T / 2, 0, 0);
    const low = new THREE.BoxGeometry(T + 0.004, 0.3, lw - 0.02); low.translate(0, -H / 2 + 0.2, 0);
    const edge = new THREE.BoxGeometry(T + 0.012, H, 0.03); edge.translate(0, 0, -lw / 2 + 0.012); const edge2 = edge.clone(); edge2.translate(0, 0, lw - 0.024);
    const btn = new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12); btn.rotateZ(Math.PI / 2); btn.translate(T / 2 + 0.006, 0.05, lw / 2 - 0.11);
    const body = mergeGeometries([col(fr, 0xe3e5e6), col(low, 0xd2321f), col(edge, 0x151515), col(edge2, 0x151515), col(btn, 0x23c45a)]);
    const glass = new THREE.PlaneGeometry(lw - 0.14, H - 0.52); glass.rotateY(Math.PI / 2); glass.translate(0, 0.16, 0);
    this.leaves = [];
    for (const car of this.cars) for (const d of car.doors) for (const lr of [-1, 1]) this.leaves.push({ car, d, lr });
    const N = this.leaves.length;
    m.doorV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 });
    this.leafIM = new THREE.InstancedMesh(body, m.doorV, N); this.glassIM = new THREE.InstancedMesh(glass, m.glass, N);
    const lamps = []; for (const car of this.cars) for (const d of car.doors) lamps.push({ car, d });
    this.lampIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.04, 0.18), new THREE.MeshBasicMaterial({ color: 0xffffff }), lamps.length); this.doorLamps = lamps;
    for (const im of [this.leafIM, this.glassIM, this.lampIM]) { im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); }
    this.leafIM.castShadow = true; this.leafIM.receiveShadow = true;
    this._lampCol = { L: 0x331d00, R: 0x331d00 };
    this._lm = new THREE.Matrix4(); this._rotS = new THREE.Matrix4().makeRotationY(Math.PI); this._c = new THREE.Color();
  }
  _updLeaves() {
    const dw = TRAM.doorW / 2, M = this._lm, Ml = new THREE.Matrix4();
    this.leaves.forEach((L, i) => {
      const { car, d, lr } = L, o = this.doorOpen[d.side], k = o * o * (3 - 2 * o), plug = Math.min(1, o * 5) * 0.07;
      Ml.makeTranslation(d.sx * (W + 0.005 + plug), F + TRAM.doorH / 2, d.z + lr * (dw / 2 + k * (dw - 0.04)));
      if (d.sx < 0) Ml.multiply(this._rotS); else if (lr < 0) { /* sol kanat: düğme yok farkı önemsiz */ }
      M.multiplyMatrices(car.g.matrix, Ml); this.leafIM.setMatrixAt(i, M); this.glassIM.setMatrixAt(i, M);
    });
    this.doorLamps.forEach((L, i) => { Ml.makeTranslation(L.d.sx * (W + 0.01), F + TRAM.doorH + 0.1, L.d.z); M.multiplyMatrices(L.car.g.matrix, Ml); this.lampIM.setMatrixAt(i, M); this.lampIM.setColorAt(i, this._c.setHex(this._lampCol[L.d.side])); });
    for (const im of [this.leafIM, this.glassIM, this.lampIM]) im.instanceMatrix.needsUpdate = true;
    if (this.lampIM.instanceColor) this.lampIM.instanceColor.needsUpdate = true;
  }
}
function irr(s, k) { return 0.42 * Math.sin(s * 0.151 + k * 2.3) + 0.3 * Math.sin(s * 0.37 + k * 4.1) + 0.2 * Math.sin(s * 0.83 + k * 1.7) + 0.1 * Math.sin(s * 2.31 + k * 0.7); }
