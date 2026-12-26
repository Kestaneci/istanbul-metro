// CAF M4 metro seti – prosedürel model (dış, iç, kokpit), giydirmeler, kapı/boji/pantograf animasyonu.
import * as THREE from 'three';
import * as T from './tex.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox, tube } from './geo.js';

export const CAR = {
  L: 22.6,          // vagon aralığı (körük dahil)
  body: 22.0,       // gövde uzunluğu
  W: 1.45,          // yarı genişlik
  floor: 1.1,       // taban yüksekliği (raydan)
  roof: 3.7,
  doorZ: [-8.655, -2.885, 2.885, 8.655],
  doorW: 1.4, doorH: 1.95,
  bogie: 7.8,
};

// gövde yarım kesiti (x>=0), alttan üste
const HALF = [[1.30, 0.42], [1.40, 0.55], [1.44, 0.95], [1.45, 1.2], [1.45, 2.7], [1.43, 2.95], [1.36, 3.2], [1.18, 3.45], [0.85, 3.62], [0.4, 3.69], [0, 3.71]];
const FULL = [...HALF.map(([x, y]) => [-x, y]).reverse().slice(0, -1), ...HALF].reverse(); // sağdan sola
// (kesit: x sağ(+)… sol(−))

// ---------- giydirmeler ----------
export const LIVERIES = {
  marti: { name: 'Martı (mavi)', cars: 4, roof: '#cfd6dc', front: 'marti' },
  kirmizi: { name: 'Kırmızı-beyaz', cars: 8, roof: '#d6d6d6', front: 'kirmizi' },
  turuncu: { name: 'Turuncu', cars: 8, roof: '#d0d0d0', front: 'turuncu' },
};
const LW = 2048, LH = 320; // yan doku: u = z (−11..11), v = y (0.42..3.72)
const yToV = y => (1 - (y - 0.42) / 3.3) * LH;
function sideTexture(kind, carIdx, mirror) {
  return T.memo(`liv_${kind}_${carIdx % 4}_${mirror}`, () => {
    const c = T.canvas(LW, LH), g = c.getContext('2d');
    const zx = z => ((z + 11) / 22) * LW;
    if (kind === 'marti') {
      let gr = g.createLinearGradient(0, 0, 0, LH);
      gr.addColorStop(0, '#8fd3f2'); gr.addColorStop(0.45, '#5bbbe6'); gr.addColorStop(0.62, '#3a9bd8'); gr.addColorStop(1, '#1650a8');
      g.fillStyle = gr; g.fillRect(0, 0, LW, LH);
      // deniz dalgaları (yeşil-turkuaz) ve lacivert alt dalga
      const wave = (y0, amp, len, ph, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, LH); for (let x = 0; x <= LW; x += 16) g.lineTo(x, yToV(y0) + Math.sin(x / len + ph) * amp); g.lineTo(LW, LH); g.closePath(); g.fill(); };
      wave(2.35, 26, 210, carIdx * 1.7, 'rgba(146,224,196,0.55)');
      wave(1.9, 22, 160, carIdx * 2.3 + 1, 'rgba(70,170,200,0.55)');
      wave(1.25, 18, 130, carIdx * 1.1 + 2, 'rgba(25,90,170,0.85)');
      wave(0.85, 10, 90, carIdx + 3, '#123f8c');
      // martılar
      const gull = (x, y, s, col, a) => {
        g.save(); g.translate(x, y); g.scale(s * (mirror ? -1 : 1), s); g.rotate(a); g.fillStyle = col; g.beginPath();
        g.moveTo(-60, -8); g.quadraticCurveTo(-25, -32, 0, -4); g.quadraticCurveTo(25, -32, 60, -8); g.quadraticCurveTo(25, -18, 6, 6); g.lineTo(0, 14); g.lineTo(-6, 6); g.quadraticCurveTo(-25, -18, -60, -8); g.fill(); g.restore();
      };
      const r = mulberry(carIdx * 13 + 5);
      for (let i = 0; i < 9; i++) gull(r() * LW, yToV(1.4 + r() * 1.8), 0.4 + r() * 0.9, r() < 0.6 ? 'rgba(255,255,255,0.92)' : 'rgba(20,70,150,0.7)', (r() - 0.5) * 0.5);
      logoIBB(g, zx(-6), yToV(1.05), mirror);
    } else if (kind === 'kirmizi') {
      g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, LW, LH);
      g.fillStyle = '#c4122f'; g.fillRect(0, yToV(1.15), LW, LH);
      g.fillStyle = '#7d0c1f'; g.fillRect(0, yToV(0.62), LW, LH);
      // lale çizgileri
      g.strokeStyle = '#c4122f'; g.lineWidth = 5;
      for (let i = 0; i < 14; i++) {
        const x0 = (i / 14) * LW + 40; g.beginPath(); g.moveTo(x0, yToV(1.15)); g.bezierCurveTo(x0 + 30, yToV(1.9), x0 + 90, yToV(2.4), x0 + 160, yToV(2.75)); g.stroke();
      }
      g.fillStyle = '#c4122f'; g.fillRect(0, yToV(2.95), LW, 8);
      logoIBB(g, zx(-6), yToV(0.95), mirror, '#fff');
    } else {
      g.fillStyle = '#ef7d1a'; g.fillRect(0, 0, LW, LH);
      let gr = g.createLinearGradient(0, 0, 0, LH); gr.addColorStop(0, 'rgba(255,255,255,0.15)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); g.fillStyle = gr; g.fillRect(0, 0, LW, LH);
      g.fillStyle = '#f7f4ee'; g.fillRect(0, yToV(1.12), LW, yToV(0.95) - yToV(1.12));
      g.fillStyle = '#3b3b3b'; g.fillRect(0, yToV(0.7), LW, LH);
      g.fillStyle = '#f7f4ee'; g.fillRect(0, yToV(3.0), LW, 6);
      logoIBB(g, zx(-6), yToV(0.9), mirror, '#fff');
    }
    // vagon numarası
    g.fillStyle = 'rgba(30,30,30,0.85)'; g.font = 'bold 22px Arial'; g.textAlign = 'center';
    g.save(); if (mirror) { g.translate(LW, 0); g.scale(-1, 1); }
    g.fillText(String(3100 + carIdx * 7 + (mirror ? 1 : 0)), mirror ? LW - zx(10.2) : zx(10.2), yToV(1.32)); g.restore();
    const t = T.toTex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  });
}
function logoIBB(g, x, y, mirror, col = '#fff') {
  g.save(); g.translate(x, y); if (mirror) g.scale(-1, 1);
  g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(0, -14, 14, 0, 7); g.stroke();
  g.fillStyle = col; g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.fillText('İBB', 0, -11);
  g.font = 'bold 13px Arial'; g.textAlign = 'left'; g.fillText('İSTANBUL', 22, -18); g.font = '10px Arial'; g.fillText('BÜYÜKŞEHİR BELEDİYESİ', 22, -5);
  g.restore();
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// kabin dokuları
function cabWallTex() { return T.memo('cabWall', () => { const c = T.canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#e6e1d5'; g.fillRect(0, 0, 256, 256); const im = g.getImageData(0, 0, 256, 256), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); return T.toTex(c, { repeat: [3, 3] }); }); }
function rubberTex() { return T.memo('rubber', () => { const c = T.canvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#4a4d50'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) { const ox = (y / 32) % 2 ? 16 : 0; const gr = g.createRadialGradient(x + ox + 12, y + 12, 1, x + ox + 14, y + 14, 11); gr.addColorStop(0, '#6c6f72'); gr.addColorStop(1, '#3b3d40'); g.fillStyle = gr; g.beginPath(); g.arc(x + ox + 14, y + 14, 10, 0, 7); g.fill(); } return T.toTex(c, { repeat: [10, 10] }); }); }
function fabricTex() { return T.memo('seatFabric', () => { const c = T.canvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#3a3c3f'; g.fillRect(0, 0, 128, 128); for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) { const v = ((x + y) / 2) % 2 ? 70 : 48; g.fillStyle = `rgb(${v},${v + 2},${v + 5})`; g.fillRect(x, y, 2, 2); } return T.toTex(c, { repeat: [6, 6] }); }); }

// iç mekân dokuları
function floorTex() {
  return T.memo('trainFloor', () => {
    const c = T.canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#b8c0c4'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(120,135,145,0.7)'; g.lineWidth = 6;
    for (let k = 0; k < 8; k++) { g.beginPath(); for (let x = 0; x <= 512; x += 8) g.lineTo(x, k * 64 + 32 + Math.sin(x / 40 + k) * 14); g.stroke(); }
    g.strokeStyle = 'rgba(230,235,238,0.6)'; g.lineWidth = 3;
    for (let k = 0; k < 8; k++) { g.beginPath(); for (let x = 0; x <= 512; x += 8) g.lineTo(x, k * 64 + 46 + Math.sin(x / 40 + k + 1) * 12); g.stroke(); }
    return T.toTex(c);
  });
}
function ceilTex() {
  return T.memo('trainCeil', () => {
    const c = T.canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#f1f3f4'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#151515'; g.lineCap = 'round';
    const r = mulberry(77);
    for (let i = 0; i < 14; i++) {
      g.lineWidth = 1.5 + r() * 3.5; g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { const nx = x + (r() - 0.5) * 220, ny = y + (r() - 0.5) * 140; g.quadraticCurveTo(x + (r() - 0.5) * 200, y + (r() - 0.5) * 200, nx, ny); x = nx; y = ny; }
      g.stroke();
    }
    return T.toTex(c);
  });
}
function seatTex() {
  return T.memo('seat', () => {
    const c = T.canvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#1d4fd0'; g.fillRect(0, 0, 128, 128);
    const gr = g.createLinearGradient(0, 0, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(0,0,30,0.25)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return T.toTex(c);
  });
}

// ---------- geometri yardımcıları ----------
function sweepZ(prof, z0, z1, closed = false) {
  // x,y profil, z yönünde düz süpürme
  const np = prof.length + (closed ? 1 : 0), pos = [], uv = [], idx = [];
  let acc = [0]; for (let i = 1; i < np; i++) { const a = prof[i - 1], b = prof[i % prof.length]; acc.push(acc[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  for (const z of [z0, z1]) for (let i = 0; i < np; i++) { const [x, y] = prof[i % prof.length]; pos.push(x, y, z); uv.push((z - z0) / (z1 - z0), acc[i] / acc[np - 1]); }
  for (let i = 0; i < np - 1; i++) { const a = i, b = i + 1, c = i + np, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// yan duvar: z-y düzleminde, pencere/kapı boşluklu
function sideWall(x, holes, mirror, z0, z1, y0, y1) {
  const sh = new THREE.Shape([new THREE.Vector2(z0, y0), new THREE.Vector2(z1, y0), new THREE.Vector2(z1, y1), new THREE.Vector2(z0, y1)]);
  for (const h of holes) sh.holes.push(roundRect(h[0], h[1], h[2], h[3], h[4] ?? 0.12));
  const g = new THREE.ShapeGeometry(sh, 4);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i), y = p.getY(i);
    p.setXYZ(i, x, y, z);
    uv.setXY(i, mirror ? 1 - (z + 11) / 22 : (z + 11) / 22, (y - 0.42) / 3.3);
  }
  g.computeVertexNormals();
  return g;
}
function roundRect(z0, y0, z1, y1, r) {
  const p = new THREE.Path();
  p.moveTo(z0 + r, y0); p.lineTo(z1 - r, y0); p.quadraticCurveTo(z1, y0, z1, y0 + r); p.lineTo(z1, y1 - r); p.quadraticCurveTo(z1, y1, z1 - r, y1);
  p.lineTo(z0 + r, y1); p.quadraticCurveTo(z0, y1, z0, y1 - r); p.lineTo(z0, y0 + r); p.quadraticCurveTo(z0, y0, z0 + r, y0);
  return p;
}
function rrGeo(w, h, r, depth = 0) {
  const s = new THREE.Shape(); const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return depth ? new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(s, 4);
}

// ---------- tren ----------
export class Train {
  constructor({ livery = 'marti', units = 1 } = {}) {
    this.livery = livery; this.units = units;
    const nCars = 4 * units; this.nCars = nCars;
    this.group = new THREE.Group(); this.group.name = 'train';
    this.cars = []; this.doors = []; this.wheels = []; this.pantos = []; this.lights = {};
    this.screens = []; this.destCanvas = null;
    this._mats();
    for (let i = 0; i < nCars; i++) {
      const cabFront = i === 0 || (units > 1 && i === 4);   // her ünitenin baş vagonu (ön yönde)
      const cabRear = i === nCars - 1 || (units > 1 && i === 3);
      const car = this._buildCar(i, cabFront && i === 0 ? 'front' : null, cabRear && i === nCars - 1 ? 'rear' : null, (units > 1 && (i === 3 || i === 4)));
      this.cars.push(car); this.group.add(car.g);
    }
    for (const c of this.cars) this._merge(c);
    this.doorOpen = { L: 0, R: 0 }; this.doorTarget = { L: 0, R: 0 };
    this.pantoUp = 1; this.pantoTarget = 1;
    this.wheelAngle = 0;
  }
  get length() { return this.nCars * CAR.L; }
  _mats() {
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, ...o });
    const roofC = LIVERIES[this.livery].roof;
    this.m = {
      roof: std({ color: roofC, roughness: 0.55, metalness: 0.2 }),
      under: std({ color: 0x2a2b2d, roughness: 0.85 }),
      bogie: std({ color: 0x1f2022, roughness: 0.7, metalness: 0.3 }),
      wheel: new THREE.MeshStandardMaterial({ color: 0x77787a, roughness: 0.35, metalness: 0.85 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x1a2a30, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
      glassDark: new THREE.MeshPhysicalMaterial({ color: 0x0b0f12, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
      black: std({ color: 0x0e0f10, roughness: 0.35, metalness: 0.2 }),
      rubber: std({ color: 0x141414, roughness: 0.9 }),
      grey: std({ color: 0x8a9096, roughness: 0.4, metalness: 0.5 }),
      steel: new THREE.MeshStandardMaterial({ color: 0xc7ccd0, roughness: 0.22, metalness: 0.9 }),
      doorSteel: std({ color: 0xb4babe, roughness: 0.3, metalness: 0.75 }),
      // iç mekân: kendinden aydınlatmalı (emissive) – tavandaki LED şeritleri gibi
      inWall: std({ color: 0xe9ecee, roughness: 0.6, emissive: 0xb9bcbe, emissiveIntensity: 0.55, side: THREE.DoubleSide }),
      inFloor: std({ map: floorTex(), roughness: 0.7, emissive: 0xffffff, emissiveMap: floorTex(), emissiveIntensity: 0.45 }),
      inCeil: std({ map: ceilTex(), roughness: 0.8, emissive: 0xffffff, emissiveMap: ceilTex(), emissiveIntensity: 0.75, side: THREE.DoubleSide }),
      seat: std({ map: seatTex(), roughness: 0.25, metalness: 0.05, emissive: 0x1d4fd0, emissiveIntensity: 0.35 }),
      seatFrame: std({ color: 0x9aa1a7, roughness: 0.4, metalness: 0.6, emissive: 0x555a5e, emissiveIntensity: 0.4 }),
      pole: new THREE.MeshStandardMaterial({ color: 0xdfe4e8, roughness: 0.15, metalness: 0.95, emissive: 0x777b7e, emissiveIntensity: 0.5 }),
      led: new THREE.MeshBasicMaterial({ color: 0xf4fbff }),
      headOn: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      headOff: std({ color: 0x9aa0a6, roughness: 0.1, metalness: 0.9 }),
      tailOn: new THREE.MeshBasicMaterial({ color: 0xff1a1a }),
      tailOff: std({ color: 0x4a0d0d, roughness: 0.2 }),
      bellows: std({ color: 0x1b1b1b, roughness: 0.95 }),
      cabDesk: std({ color: 0x2c3034, roughness: 0.55, metalness: 0.1, emissive: 0x16181a, emissiveIntensity: 0.6 }),
      cabWall: std({ color: 0xbfc4c8, roughness: 0.6, emissive: 0x6c7074, emissiveIntensity: 0.35, side: THREE.DoubleSide }),
      cabSeat: std({ color: 0x161616, roughness: 0.8, emissive: 0x050505 }),
    };
    this.m.side = {};
  }
  _sideMat(i, mirror) {
    const k = i + '_' + mirror;
    if (!this.m.side[k]) {
      const t = sideTexture(this.livery, i, mirror);
      this.m.side[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.32, metalness: 0.15, side: THREE.DoubleSide });
    }
    return this.m.side[k];
  }
  _buildCar(i, front, rear, innerCoupled) {
    const m = this.m, g = new THREE.Group(), L2 = CAR.body / 2;
    const car = { g, i, doors: [], wheels: [], bogies: [] };
    // --- yan duvarlar: pencereler + kapı boşlukları ---
    const holes = [];
    const dz = CAR.doorZ, dw = CAR.doorW / 2;
    for (const z of dz) holes.push([z - dw, CAR.floor + 0.02, z + dw, CAR.floor + CAR.doorH, 0.06]);
    // kapılar arası pencereler (her bölmede 2)
    const bays = [[-L2 + 0.6, dz[0] - dw - 0.25], [dz[0] + dw + 0.25, dz[1] - dw - 0.25], [dz[1] + dw + 0.25, dz[2] - dw - 0.25], [dz[2] + dw + 0.25, dz[3] - dw - 0.25], [dz[3] + dw + 0.25, L2 - 0.6]];
    if (front) bays[4][1] = L2 - 2.25; if (rear) bays[0][0] = -L2 + 2.25;
    for (const [a, b] of bays) {
      const n = (b - a) > 3 ? 2 : 1, w = (b - a - 0.25 * (n - 1)) / n;
      for (let k = 0; k < n; k++) { const z0 = a + k * (w + 0.25); holes.push([z0, 1.55, z0 + w, 2.55, 0.14]); }
    }
    // kabin yan camı
    if (front) holes.push([L2 - 1.95, 1.62, L2 - 0.42, 2.66, 0.14]);
    if (rear) holes.push([-L2 + 0.42, 1.62, -L2 + 1.95, 2.66, 0.14]);
    const zA = rear ? -L2 + 0.25 : -L2, zB = front ? L2 - 0.25 : L2;
    for (const side of [1, -1]) {
      // side=+1: sağ (x+), −1: sol
      const wall = new THREE.Mesh(sideWall(side * 1.45, holes, side > 0, zA, zB, 1.2, 2.7), this._sideMat(i, false));
      g.add(wall);
      // camlar
      for (const h of holes) {
        if (h[1] < 1.3) continue;
        const gl = new THREE.Mesh(rrGeo(h[2] - h[0], h[3] - h[1], h[4]), m.glass);
        gl.rotation.y = Math.PI / 2; gl.position.set(side * 1.43, (h[1] + h[3]) / 2, (h[0] + h[2]) / 2); g.add(gl);
        // siyah conta
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.03, h[3] - h[1] + 0.06, h[2] - h[0] + 0.06), m.rubber);
        fr.position.copy(gl.position); fr.position.x = side * 1.465; fr.scale.set(1, 1, 1);
      }
    }
    // alt ve üst gövde (süpürme)
    const lowerProf = HALF.slice(0, 4).map(([x, y]) => [x, y]);
    const lower = [...lowerProf.map(([x, y]) => [-x, y]).reverse(), ...lowerProf];
    const upperProf = HALF.slice(4);
    const upper = [...upperProf.map(([x, y]) => [-x, y]).reverse(), ...upperProf.slice(1)].reverse();
    const lowerG = sweepZ([...lowerProf.slice().reverse().map(([x, y]) => [x, y]), ...lowerProf.map(([x, y]) => [-x, y])], zA, zB);
    // alt bölüm için giydirme dokusu (u=z, v=y)
    const liv = this._sideMat(i, false);
    const mapUV = (geo) => { const p = geo.attributes.position, uv = geo.attributes.uv; for (let k = 0; k < p.count; k++) { const u = (p.getZ(k) + 11) / 22; uv.setXY(k, p.getX(k) > 0 ? 1 - u : u, (p.getY(k) - 0.42) / 3.3); } };
    mapUV(lowerG);
    g.add(new THREE.Mesh(lowerG, liv));
    const shoulder = HALF.slice(4, 7);
    const shG = sweepZ([...shoulder.map(([x, y]) => [-x, y]).reverse(), ...[]], zA, zB); mapUV(shG); g.add(new THREE.Mesh(shG, liv));
    const shG2 = sweepZ([...shoulder], zA, zB); mapUV(shG2); g.add(new THREE.Mesh(shG2, liv));
    const roofP = HALF.slice(6); const roofG = sweepZ([...roofP.map(([x, y]) => [-x, y]).reverse(), ...roofP.slice(1)].reverse(), zA, zB);
    g.add(new THREE.Mesh(roofG, m.roof));
    // taban altı (şasi + teçhizat kutuları)
    const ch = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, CAR.body - 1), m.under); ch.position.y = 0.55; g.add(ch);
    for (let k = -3; k <= 3; k++) { if (Math.abs(k) === 2) continue; const bx = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 1.6 + (k % 2) * 0.5), m.under); bx.position.set(0, 0.32, k * 2.3); g.add(bx); }
    // klima üniteleri
    for (const z of [-6.5, 6.5]) { const ac = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 3.2), m.roof); ac.position.set(0, 3.78, z); g.add(ac); const gr = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 2.6), m.grey); gr.position.set(0, 3.93, z); g.add(gr); }
    // --- kapılar (dış kayar kapı, iki kanat) ---
    for (const side of [1, -1]) for (const z of dz) {
      const leaves = [];
      for (const lr of [-1, 1]) {
        const dg = new THREE.Group();
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.05, CAR.doorH - 0.02, dw - 0.01), m.doorSteel);
        leaf.position.set(0, 0, lr * (dw / 2)); dg.add(leaf);
        const win = new THREE.Mesh(rrGeo(dw - 0.3, 1.0, 0.1), m.glass); win.rotation.y = Math.PI / 2; win.position.set(side * 0.03, 0.25, lr * (dw / 2)); dg.add(win);
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.06, CAR.doorH - 0.02, 0.04), m.rubber); edge.position.set(0, 0, lr * 0.02); dg.add(edge);
        // kapı rengi giydirmeye uyumlu şerit (alt kısım)
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.35, dw - 0.02), this._doorBandMat()); band.position.set(0, -CAR.doorH / 2 + 0.25, lr * (dw / 2)); dg.add(band);
        dg.position.set(side * 1.47, CAR.floor + CAR.doorH / 2, z);
        dg.userData = { z, lr, side, keep: true };
        g.add(dg); leaves.push(dg);
      }
      // kapı üstü ikaz lambası (dış)
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.2), new THREE.MeshBasicMaterial({ color: 0x331d00 })); lamp.position.set(side * 1.47, CAR.floor + CAR.doorH + 0.12, z); lamp.userData.keep = true; g.add(lamp);
      car.doors.push({ side: side > 0 ? 'L' : 'R', z, leaves, lamp }); // model +x = dünyada sol
    }
    // --- bojiler ---
    for (const bz of [-CAR.bogie, CAR.bogie]) {
      const bg = new THREE.Group(); bg.position.set(0, 0, bz); bg.userData.keep = true;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.35, 2.9), m.bogie); fr.position.y = 0.5; bg.add(fr);
      for (const sx of [-1, 1]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12), m.rubber); sp.position.set(sx * 0.95, 0.75, 0); bg.add(sp); }
      for (const az of [-1.1, 1.1]) {
        const ax = new THREE.Group(); ax.position.set(0, 0.42, az);
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 10), m.grey); axle.rotation.z = Math.PI / 2; ax.add(axle);
        for (const sx of [-1, 1]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.13, 22), m.wheel); w.rotation.z = Math.PI / 2; w.position.x = sx * 0.75; ax.add(w);
          const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.15, 6), m.bogie); sp.rotation.z = Math.PI / 2; sp.position.x = sx * 0.75; ax.add(sp);
        }
        bg.add(ax); car.wheels.push(ax); this.wheels.push(ax);
        // fren ünitesi
        for (const sx of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.25, 0.3), m.bogie); b.position.set(sx * 0.75, 0.5, az + (az > 0 ? -0.55 : 0.55)); bg.add(b); }
      }
      // motor (motorlu vagon)
      const mot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 12), m.bogie); mot.rotation.z = Math.PI / 2; mot.position.set(0, 0.45, 0); bg.add(mot);
      g.add(bg); car.bogies.push(bg);
    }
    // --- pantograf (2. ve 3. vagon) ---
    if (i % 4 === 1 || i % 4 === 2) this._pantograph(g, car);
    // --- körük ---
    if (!front && i > 0 && !(innerCoupled && i === 4)) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.4, CAR.L - CAR.body + 0.1), m.bellows); b.position.set(0, CAR.floor + 1.15, L2 + (CAR.L - CAR.body) / 2 - (CAR.L - CAR.body)); b.position.z = -L2 - (CAR.L - CAR.body) / 2; g.add(b);
    }
    // --- iç mekân ---
    this._interior(g, car, front, rear);
    // --- burunlar ---
    if (front) this._nose(g, car, 1, 'front');
    if (rear) this._nose(g, car, -1, 'rear');
    if (innerCoupled) this._nose(g, car, i === 3 ? -1 : 1, 'inner');
    return car;
  }
  // hareketsiz parçaları malzemeye göre tek ağa birleştir (çizim çağrısı azaltma)
  _merge(car) {
    const g = car.g; g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const buckets = new Map(), rm = [];
    g.traverse(o => {
      if (o === g || !o.isMesh || o.isInstancedMesh) return;
      for (let p = o; p && p !== g; p = p.parent) if (p.userData.keep) return;
      let geo = o.geometry.clone();
      if (!geo.index) { const n = geo.attributes.position.count; geo.setIndex([...Array(n).keys()]); }
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      const wantColor = !!o.material.vertexColors;
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', ...(wantColor ? ['color'] : [])].includes(k)) geo.deleteAttribute(k);
      geo.morphAttributes = {}; geo.clearGroups();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const key = o.material.uuid;
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], ro: o.renderOrder });
      buckets.get(key).geos.push(geo); rm.push(o);
    });
    for (const o of rm) o.parent.remove(o);
    for (const { mat, geos, ro } of buckets.values()) {
      const mg = mergeGeometries(geos, false); if (!mg) continue;
      const me = new THREE.Mesh(mg, mat); me.renderOrder = ro; g.add(me);
    }
  }
  _doorBandMat() {
    if (!this.m.doorBand) {
      const col = { marti: 0x1650a8, kirmizi: 0xc4122f, turuncu: 0xef7d1a }[this.livery];
      this.m.doorBand = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, metalness: 0.2 });
    }
    return this.m.doorBand;
  }
  _pantograph(g, car) {
    const m = this.m, pg = new THREE.Group(); pg.position.set(0, 3.75, 2.5); pg.userData.keep = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 1.6), m.grey); pg.add(base);
    for (const sx of [-0.5, 0.5]) { const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0x7a2a1a, roughness: 0.4 })); ins.position.set(sx, -0.08, 0); pg.add(ins); }
    const lower = new THREE.Group(); lower.position.set(0, 0.08, -0.6); pg.add(lower);
    const la = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.3), m.grey); la.position.z = 0.65; lower.add(la);
    const upper = new THREE.Group(); upper.position.set(0, 0, 1.3); lower.add(upper);
    const ua = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.25), m.grey); ua.position.z = -0.62; upper.add(ua);
    const head = new THREE.Group(); head.position.set(0, 0, -1.25); upper.add(head);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.1), m.black); bow.position.y = 0.08; head.add(bow);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.07), new THREE.MeshStandardMaterial({ color: 0x333333 })); strip.position.y = 0.12; head.add(strip);
    for (const sx of [-0.78, 0.78]) { const h = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.08), m.black); h.position.set(sx, 0.05, 0); h.rotation.z = sx > 0 ? -0.4 : 0.4; head.add(h); }
    g.add(pg);
    const p = { pg, lower, upper, head };
    car.panto = p; this.pantos.push(p);
    this._setPanto(p, 1);
  }
  _setPanto(p, k) {
    // kontak yüksekliği: üst kollar ile 0..0.62 m (rijit katener 4.35 m)
    const H = 0.05 + 0.55 * k;
    const a = Math.asin(Math.min(0.99, H / 2 / 1.28));
    p.lower.rotation.x = -a; p.upper.rotation.x = 2 * a; p.head.rotation.x = -a;
  }
  _interior(g, car, front, rear) {
    const m = this.m, L2 = CAR.body / 2;
    const zA = rear ? -L2 + 2.0 : -L2 + 0.15, zB = front ? L2 - 2.0 : L2 - 0.15;
    const len = zB - zA, zc = (zA + zB) / 2;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.7, len), m.inFloor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, CAR.floor + 0.01, zc);
    fl.material.map.repeat.set(2, len / 2.7); g.add(fl);
    // iç duvar (pencere altı ve üstü) – iki yanda
    for (const side of [1, -1]) {
      const lo = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.45), m.inWall); lo.rotation.y = -side * Math.PI / 2; lo.position.set(side * 1.38, CAR.floor + 0.22, zc); g.add(lo);
      const up = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.45), m.inWall); up.rotation.y = -side * Math.PI / 2; up.position.set(side * 1.36, 2.78, zc); g.add(up);
    }
    // tavan (eğik kenarlar + düz orta)
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(1.5, len), m.inCeil); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 3.2, zc); ceil.material.map.repeat.set(1, len / 2.2); g.add(ceil);
    for (const side of [1, -1]) {
      const sl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, len), m.inWall); sl.rotation.set(Math.PI / 2, side * 0.55, 0); sl.rotation.order = 'YXZ'; sl.rotation.set(Math.PI / 2, 0, 0); sl.position.set(side * 1.08, 3.05, zc);
      sl.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), side * 0.5); g.add(sl);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, len - 0.4), m.led); led.position.set(side * 0.72, 3.18, zc); g.add(led);
    }
    // koltuklar (boyuna, mavi) – kapı aralarında
    const dz = CAR.doorZ, dw = CAR.doorW / 2 + 0.12;
    const segs = [[zA + 0.1, dz[0] - dw], [dz[0] + dw, dz[1] - dw], [dz[1] + dw, dz[2] - dw], [dz[2] + dw, dz[3] - dw], [dz[3] + dw, zB - 0.1]];
    const seatG = new THREE.BoxGeometry(0.46, 0.08, 0.44), backG = new THREE.BoxGeometry(0.08, 0.55, 0.44);
    const seatsM = [], backsM = [], frames = [];
    for (const [a, b] of segs) {
      const n = Math.floor((b - a) / 0.47); if (n < 1) continue;
      const off = a + ((b - a) - n * 0.47) / 2 + 0.235;
      for (const side of [1, -1]) {
        for (let k = 0; k < n; k++) {
          const z = off + k * 0.47;
          seatsM.push(new THREE.Matrix4().makeTranslation(side * 1.08, CAR.floor + 0.45, z));
          backsM.push(new THREE.Matrix4().makeRotationZ(side * 0.12).setPosition(side * 1.33, CAR.floor + 0.78, z));
        }
        frames.push([side, (a + b) / 2, b - a]);
      }
    }
    const im = (geo, mat, arr) => { const x = new THREE.InstancedMesh(geo, mat, arr.length); arr.forEach((mm, k) => x.setMatrixAt(k, mm)); x.computeBoundingSphere(); g.add(x); };
    im(seatG, m.seat, seatsM); im(backG, m.seat, backsM);
    for (const [side, z, l] of frames) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, l - 0.1), m.seatFrame); base.position.set(side * 1.12, CAR.floor + 0.22, z); g.add(base);
      // yatay tutunma barı (tavan altı, koltuk üstü)
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, l, 8), m.pole); bar.rotation.x = Math.PI / 2; bar.position.set(side * 0.78, 2.98, z); g.add(bar);
    }
    // kapı yanı direkler + yay şeklinde dikey direkler
    const poleG = new THREE.CylinderGeometry(0.019, 0.019, 2.1, 8);
    for (const z of dz) for (const side of [1, -1]) {
      for (const e of [-1, 1]) { const p = new THREE.Mesh(poleG, m.pole); p.position.set(side * 0.95, CAR.floor + 1.05, z + e * (CAR.doorW / 2 + 0.08)); g.add(p); }
    }
    for (const [a, b] of segs.slice(1, 4)) {
      const zc2 = (a + b) / 2;
      const vp = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 8), m.pole); vp.position.set(0, CAR.floor + 0.75, zc2); g.add(vp);
      for (const sx of [1, -1]) {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, CAR.floor + 1.45, zc2), new THREE.Vector3(sx * 0.12, CAR.floor + 1.85, zc2), new THREE.Vector3(sx * 0.45, 2.85, zc2), new THREE.Vector3(sx * 0.78, 2.98, zc2)]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.019, 6), m.pole));
      }
    }
    // tutamak kayışları
    // kayış (düşey bant) + altında üçgenimsi tutamak; düzlemi araç eksenine paralel
    const band = new THREE.BoxGeometry(0.008, 0.2, 0.03); band.translate(0, -0.1, 0);
    const ring = new THREE.TorusGeometry(0.055, 0.011, 5, 10); ring.rotateY(Math.PI / 2); ring.translate(0, -0.25, 0);
    const strap = mergeGeometries([band.toNonIndexed(), ring.toNonIndexed()]);
    const sm = new THREE.MeshStandardMaterial({ color: 0x2d2d2d, roughness: 0.6, emissive: 0x111111 });
    const straps = [];
    for (const [side, z, l] of frames) for (let k = -l / 2 + 0.3; k < l / 2 - 0.2; k += 0.6) straps.push(new THREE.Matrix4().makeTranslation(side * 0.78, 2.96, z + k));
    im(strap, sm, straps);
    // kapı üstü ekranlar (LCD) – canlı
    const scrC = T.canvas(512, 160), scrT = T.toTex(scrC, { mip: false });
    const scrM = new THREE.MeshBasicMaterial({ map: scrT });
    for (const z of [dz[1], dz[2]]) for (const side of [1, -1]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.2), scrM); s.position.set(side * 1.3, CAR.floor + CAR.doorH + 0.22, z); s.rotation.y = -side * Math.PI / 2; g.add(s);
      const bz = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.25, 0.7), m.black); bz.position.set(side * 1.33, CAR.floor + CAR.doorH + 0.22, z); g.add(bz);
    }
    this.screens.push({ canvas: scrC, tex: scrT, car: car.i });
    // uç duvarlar (geçiş kapısız geniş körük açıklığı: kenar panelleri)
    for (const e of [[zA, rear], [zB, front]]) {
      if (e[1]) continue;
      for (const side of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 2.1), m.inWall); p.position.set(side * 1.32, CAR.floor + 1.05, e[0]); g.add(p); }
    }
    // iç ışık (tek nokta ışığı değil: emissive) – dış için pencere parlaması yeterli
  }
  _nose(g, car, dir, kind) {
    // dir: +1 ön (z+), −1 arka (z−). kind: front/rear/inner
    const m = this.m, L2 = CAR.body / 2;
    const ng = new THREE.Group(); ng.scale.z = dir; ng.position.z = 0; g.add(ng);
    const z0 = L2 - 0.25; // gövde bitişi
    // burun: profil halkaları, öne doğru daralan, üstü geriye eğik
    const rings = 9, pos = [], idx = [], uv = [], col = [];
    const prof = FULL; const np = prof.length;
    const frontCol = new THREE.Color({ marti: '#46b3e6', kirmizi: '#c4122f', turuncu: '#ef7d1a' }[this.livery]);
    const lowCol = new THREE.Color({ marti: '#1650a8', kirmizi: '#f3f3f1', turuncu: '#3b3b3b' }[this.livery]);
    const blk = new THREE.Color(0x0b0c0d);
    for (let k = 0; k <= rings; k++) {
      const t = k / rings, d = 0.95 * Math.sin(t * Math.PI / 2);
      const sx = 1 - 0.1 * t * t, sy = 1 - 0.04 * t * t;
      for (let i = 0; i < np; i++) {
        let [x, y] = prof[i];
        const slant = Math.max(0, y - 1.3) * 0.28 * t; // üst kısım geriye
        pos.push(x * sx, 0.42 + (y - 0.42) * sy, z0 + d - slant);
        uv.push(i / np, t);
        const c = (y > 1.0 && y < 3.33 && Math.abs(x) < 1.2) ? blk : (y <= 0.98 ? lowCol : frontCol);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let k = 0; k < rings; k++) for (let i = 0; i < np - 1; i++) { const a = k * np + i, b = a + 1, c = a + np, d2 = c + 1; idx.push(a, c, b, b, c, d2); }
    // ön kapak: son halka dış hat, ön cam boşluklu (cam arkası kabin görünsün)
    const last = rings * np, outline = [];
    for (let i = 0; i < np - 1; i++) outline.push(new THREE.Vector2(pos[(last + i) * 3], pos[(last + i) * 3 + 1]));
    const capShape = new THREE.Shape(outline);
    const WS = { w: 2.42, y0: 1.47, y1: 3.2, r: 0.22 };
    capShape.holes.push(roundRect(-WS.w / 2, WS.y0, WS.w / 2, WS.y1, WS.r));
    const capG = new THREE.ShapeGeometry(capShape, 6);
    { const cp = capG.attributes.position, cc = [];
      for (let k = 0; k < cp.count; k++) { const x = cp.getX(k), y = cp.getY(k); cp.setXYZ(k, x, y, z0 + 0.95 - Math.max(0, y - 1.3) * 0.28); const c = y > 1.02 && y < 3.32 && Math.abs(x) < 1.17 + Math.min(0.1, (y - 1.02) * 0.2) ? blk : (y < 0.95 ? lowCol : frontCol); cc.push(c.r, c.g, c.b); }
      capG.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); capG.computeVertexNormals(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    // ön yüz renkleri: alt bölüm (y<1.32) giydirme rengi, cam çevresi siyah
    const p = geo.attributes.position, cl = geo.attributes.color;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k), x = p.getX(k), z = p.getZ(k);
      if (z > z0 + 0.6) { const c = y > 1.02 && y < 3.3 && Math.abs(x) < 1.2 ? blk : (y < 0.95 ? lowCol : frontCol); cl.setXYZ(k, c.r, c.g, c.b); }
    }
    const noseM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.2, side: THREE.DoubleSide });
    // tünelde ön yüz tamamen kararmasın: köşe rengine orantılı hafif öz ışıma (siyah çerçeve siyah kalır)
    noseM.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.22;'); };
    ng.add(new THREE.Mesh(geo, noseM));
    ng.add(new THREE.Mesh(capG, noseM));
    const frontZ = z0 + 0.95;
    if (kind === 'inner') return; // iç kuplaj: cam/far ekleme
    // ön cam (eğik, şeffaf koyu)
    const wsW = 2.46, wsH = 1.77, wsY = 2.335;
    // ön cam: sadece dış yüz çizilir → dışarıdan koyu/yansıtıcı, içeriden net görüş
    this.m.wsGlass ||= new THREE.MeshStandardMaterial({ color: 0x0b1117, transparent: true, opacity: 0.74, roughness: 0.04, metalness: 0.7, side: THREE.FrontSide, depthWrite: false });
    const ws = new THREE.Mesh(rrGeo(wsW, wsH, 0.22), this.m.wsGlass);
    ws.position.set(0, wsY, frontZ - Math.max(0, wsY - 1.3) * 0.28 + 0.015); ws.rotation.x = -Math.atan(0.28); ng.add(ws);
    // farlar + stop lambaları (alt köşeler)
    const headM = kind === 'front' ? m.headOn : m.headOff, tailM = kind === 'rear' ? m.tailOn : m.tailOff;
    const lamps = { head: [], tail: [] };
    for (const sx of [-1, 1]) {
      const hous = new THREE.Mesh(roundedBox(0.46, 0.26, 0.06, 0.04), m.black); hous.position.set(sx * 0.93, 1.18, frontZ - 0.01); ng.add(hous);
      const hr = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 6, 20), this.m.chrome || m.grey); hr.position.set(sx * 1.05, 1.18, frontZ + 0.03); ng.add(hr);
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.075, 16), headM); h.position.set(sx * 1.05, 1.18, frontZ + 0.035); h.userData.keep = true; ng.add(h);
      const t = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), tailM); t.position.set(sx * 0.84, 1.18, frontZ + 0.035); t.userData.keep = true; ng.add(t);
      lamps.head.push(h); lamps.tail.push(t);
    }
    // varış yeri LED tabelası (ön cam üstü, camın arkasında)
    const dc = T.canvas(512, 64), dt = T.toTex(dc, { mip: false });
    const dm = new THREE.MeshBasicMaterial({ map: dt });
    const dsp = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.17), dm); dsp.position.set(0, 3.0, frontZ - (3.0 - 1.3) * 0.28 - 0.04); dsp.rotation.x = -Math.atan(0.28); ng.add(dsp);
    if (!this.destCanvas || kind === 'front') { this.destCanvas = dc; this.destTex = dt; }
    (this.dests ||= []).push({ canvas: dc, tex: dt, kind });
    // kuplör + ön etek
    const cp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.8), m.black); cp.position.set(0, 0.72, frontZ + 0.15); ng.add(cp);
    const cph = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.12), m.grey); cph.position.set(0, 0.72, frontZ + 0.55); ng.add(cph);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 0.1), m.black); skirt.position.set(0, 0.42, frontZ - 0.15); ng.add(skirt);
    // tırmanma önleyici (anti-climber): yatay siyah kaburgalar
    for (let k = 0; k < 5; k++) { const rb = new THREE.Mesh(roundedBox(1.25, 0.035, 0.16, 0.012), m.black); rb.position.set(0, 0.62 + k * 0.055, frontZ + 0.02); ng.add(rb); }
    const acp = new THREE.Mesh(roundedBox(1.35, 0.32, 0.08, 0.02), m.grey); acp.position.set(0, 0.73, frontZ - 0.05); ng.add(acp);
    // ön numara etiketi (kırmızı-beyaz)
    const nt = T.memo('frontNo', () => { const c = T.canvas(128, 96), q = c.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 128, 96); q.fillStyle = '#c4122f'; q.font = 'bold 64px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('14', 64, 52); return T.toTex(c); });
    const nm = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.12), new THREE.MeshBasicMaterial({ map: nt, color: 0xcccccc })); nm.position.set(-0.98, 2.05, frontZ - (2.05 - 1.3) * 0.28 + 0.02); nm.rotation.x = -Math.atan(0.28); ng.add(nm);
    // logo (ön yüz, İBB amblemi)
    const lc = T.memo('frontLogo', () => { const c = T.canvas(128, 128), q = c.getContext('2d'); q.strokeStyle = '#fff'; q.lineWidth = 8; q.beginPath(); q.arc(64, 64, 52, 0, 7); q.stroke(); q.fillStyle = '#fff'; q.font = 'bold 34px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('İBB', 64, 66); return T.toTex(c); });
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: lc, transparent: true, color: 0xdddddd })); logo.position.set(0, 1.12, frontZ + 0.04); ng.add(logo);
    // silecek
    const wp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.02), m.black); wp.position.set(0.25, 1.55, frontZ - 0.05); wp.geometry.translate(0, 0.45, 0); wp.userData.keep = true; ng.add(wp);
    car.wiper = wp;
    if (kind === 'front') { this.lights.head = lamps.head; this.lights.tailFront = lamps.tail; this.frontZ = frontZ; this.cabCar = car; this._cab(g, car); }
    if (kind === 'rear') { this.lights.tail = lamps.tail; this.lights.headRear = lamps.head; }
  }
  _cab(g, car) {
    // CAF M4 kabini (kullanıcı fotoğrafına göre): krem fiberglas duvarlar, arkada camlı geçiş kapısı + dolaplar,
    // yüksek sırtlı siyah sürücü koltuğu, kırmızı yangın tüpü. Konsol ve kumandalar cab.js'de.
    const m = this.m, L2 = CAR.body / 2, F = CAR.floor;
    const cab = new THREE.Group(); cab.name = 'cab'; cab.userData.keep = true; g.add(cab); this.cab = cab;
    const zR = L2 - 2.05; // arka duvar
    const cream = new THREE.MeshStandardMaterial({ map: cabWallTex(), color: 0xe9e4d8, roughness: 0.55, emissive: 0x6e6a62, emissiveIntensity: 0.28, side: THREE.DoubleSide });
    const greyP = new THREE.MeshStandardMaterial({ color: 0x8d9195, roughness: 0.5, metalness: 0.3, emissive: 0x2a2c2e, emissiveIntensity: 0.5 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c2f, roughness: 0.7, emissive: 0x0c0d0e, emissiveIntensity: 0.6, side: THREE.DoubleSide });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.18, metalness: 0.95, emissive: 0x333333 });
    this.m.cabCream = cream; this.m.cabDark = dark; this.m.chrome = chrome;
    const add = (geo, mat, x, y, z, par = cab) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); par.add(me); return me; };
    // --- arka duvar (kapı boşluklu) ---
    const rw = new THREE.Shape([new THREE.Vector2(-1.4, 0), new THREE.Vector2(1.4, 0), new THREE.Vector2(1.4, 2.12), new THREE.Vector2(-1.4, 2.12)]);
    rw.holes.push(roundRect(-0.36, 0.02, 0.36, 1.95, 0.05));
    add(new THREE.ShapeGeometry(rw), cream, 0, F, zR);
    // geçiş kapısı: üst yarı camlı, krom kol
    const door = new THREE.Group(); door.position.set(0, F, zR - 0.02); cab.add(door);
    const ds = new THREE.Shape([new THREE.Vector2(-0.35, 0.02), new THREE.Vector2(0.35, 0.02), new THREE.Vector2(0.35, 1.94), new THREE.Vector2(-0.35, 1.94)]);
    ds.holes.push(roundRect(-0.2, 1.08, 0.2, 1.78, 0.06));
    const dg = new THREE.ExtrudeGeometry(ds, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2 });
    add(dg, new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.45, emissive: 0x5d5a54, emissiveIntensity: 0.45 }), 0, 0, 0, door);
    add(rrGeo(0.4, 0.7, 0.06), m.glass, 0, 1.43, 0.025, door);
    { const fr = new THREE.Shape([new THREE.Vector2(-0.23, 1.05), new THREE.Vector2(0.23, 1.05), new THREE.Vector2(0.23, 1.81), new THREE.Vector2(-0.23, 1.81)]); fr.holes.push(roundRect(-0.2, 1.08, 0.2, 1.78, 0.06)); add(new THREE.ExtrudeGeometry(fr, { depth: 0.012, bevelEnabled: false }), dark, 0, 0, 0.05, door); }
    // kol: sağda, yatay krom manivela + rozet
    add(roundedBox(0.05, 0.1, 0.02, 0.008), chrome, 0.27, 1.02, 0.06, door);
    const hl = add(roundedBox(0.14, 0.022, 0.025, 0.01), chrome, 0.22, 1.04, 0.085, door);
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.03, 8), chrome, 0.27, 0.93, 0.065, door).rotation.x = Math.PI / 2; // anahtar deliği
    // --- arka köşe dolapları ---
    for (const sx of [1, -1]) {
      const cx = sx * 0.9, cw = 0.95;
      const cbn = add(roundedBox(cw, 2.0, 0.34, 0.025), cream, cx, F + 1.0, zR + 0.17);
      // kapak çizgileri + kilitler
      for (const y of [0.55, 1.35]) { add(new THREE.BoxGeometry(cw - 0.06, 0.006, 0.004), dark, cx, F + y, zR + 0.342); }
      add(new THREE.BoxGeometry(0.006, 1.9, 0.004), dark, cx + sx * -0.02, F + 1.0, zR + 0.342);
      for (const y of [0.3, 0.95, 1.7]) { const lk = add(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), chrome, cx - sx * 0.08, F + y, zR + 0.345); lk.rotation.x = Math.PI / 2; add(new THREE.BoxGeometry(0.004, 0.02, 0.004), dark, cx - sx * 0.08, F + y, zR + 0.352); }
      // havalandırma ızgarası
      for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(cw * 0.5, 0.008, 0.006), dark, cx + sx * 0.12, F + 1.82 - k * 0.025, zR + 0.343);
    }
    // sol arka: yangın tüpü (kırmızı, siyah hortum, braket)
    { const fe = new THREE.Group(); fe.position.set(0.95, F, zR + 0.48); cab.add(fe);
      const red = new THREE.MeshStandardMaterial({ color: 0xc8141c, roughness: 0.35, metalness: 0.1, emissive: 0x3a0406, emissiveIntensity: 0.6 });
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 18), red, 0, 0.3, 0, fe);
      add(new THREE.SphereGeometry(0.075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red, 0, 0.54, 0, fe);
      add(new THREE.CylinderGeometry(0.022, 0.03, 0.06, 10), chrome, 0, 0.6, 0, fe);
      add(roundedBox(0.1, 0.02, 0.03, 0.006), dark, 0.03, 0.64, 0, fe);
      fe.add(new THREE.Mesh(tube([[0, 0.6, 0.02], [0.05, 0.55, 0.08], [0.07, 0.35, 0.085], [0.06, 0.2, 0.08]], 0.009, 16), dark));
      const lb = T.memo('feLabel', () => { const c = T.canvas(128, 128), q = c.getContext('2d'); q.fillStyle = '#f2f2f2'; q.fillRect(0, 0, 128, 128); q.fillStyle = '#c8141c'; q.font = 'bold 22px Arial'; q.textAlign = 'center'; q.fillText('YANGIN', 64, 40); q.fillText('SÖNDÜRÜCÜ', 64, 66); q.fillStyle = '#222'; q.font = '14px Arial'; q.fillText('ABC 6 kg', 64, 96); return T.toTex(c); });
      const lbm = add(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial({ map: lb }), 0, 0.33, 0.0755, fe);
      add(new THREE.BoxGeometry(0.17, 0.04, 0.1), dark, 0, 0.36, -0.06, fe);
    }
    // --- yan duvar iç kaplaması (yan cam boşluklu) ---
    for (const side of [1, -1]) {
      const sh = new THREE.Shape([new THREE.Vector2(zR, 0), new THREE.Vector2(L2 + 0.25, 0), new THREE.Vector2(L2 + 0.25, 2.1), new THREE.Vector2(zR, 2.1)]);
      sh.holes.push(roundRect(L2 - 1.93, 1.62 - F + 0.02, L2 - 0.44, 2.66 - F - 0.02, 0.12));
      const gg = new THREE.ShapeGeometry(sh, 6); const pp = gg.attributes.position;
      for (let i = 0; i < pp.count; i++) { const z = pp.getX(i), y = pp.getY(i); pp.setXYZ(i, side * (1.405 - Math.max(0, y - 1.55) * 0.12), F + y, z); }
      gg.computeVertexNormals(); cab.add(new THREE.Mesh(gg, cream));
      // pencere iç çerçevesi + güneşlik
      add(roundedBox(0.03, 0.05, 1.55, 0.012), dark, side * 1.37, 1.6, L2 - 1.19);
      add(roundedBox(0.03, 0.05, 1.55, 0.012), dark, side * 1.33, 2.68, L2 - 1.19);
      // tutamak (krom, kapı yanında)
      cab.add(new THREE.Mesh(tube([[side * 1.36, F + 0.95, zR + 0.62], [side * 1.31, F + 0.97, zR + 0.64], [side * 1.31, F + 1.53, zR + 0.64], [side * 1.36, F + 1.55, zR + 0.62]], 0.014, 16), chrome));
    }
    // --- zemin (tırtıllı kauçuk) + tavan ---
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.7), new THREE.MeshStandardMaterial({ map: rubberTex(), color: 0x6a6d70, roughness: 0.92, emissive: 0x141516, emissiveIntensity: 0.6 }));
    fl.rotation.x = -Math.PI / 2; fl.position.set(0, F + 0.005, L2 - 0.7); cab.add(fl);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.2), cream); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, F + 2.1, zR + 1.1); cab.add(ceil);
    // tavan lambası (opal panel) + havalandırma
    this.cabLamp = add(roundedBox(0.62, 0.025, 0.34, 0.01), new THREE.MeshBasicMaterial({ color: 0x333333 }), 0.1, F + 2.09, zR + 1.05);
    add(roundedBox(0.68, 0.03, 0.4, 0.012), greyP, 0.1, F + 2.1, zR + 1.05);
    for (let k = 0; k < 8; k++) add(new THREE.BoxGeometry(0.5, 0.004, 0.012), dark, -0.85 + 0.0, F + 2.095, zR + 0.6 + k * 0.04);
    // ön cam iç çerçevesi: açık gri fiberglas çerçeve (fotoğraftaki gibi), A sütunları, üst başlık
    const shellG = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.45, metalness: 0.05, emissive: 0x4a4c50, emissiveIntensity: 0.3, side: THREE.DoubleSide });
    this.m.cabShell = shellG;
    { const slantZ = y => L2 - 0.25 + 0.95 - Math.max(0, y - 1.3) * 0.28;
      const mk = new THREE.Shape([new THREE.Vector2(-1.42, 1.0), new THREE.Vector2(1.42, 1.0), new THREE.Vector2(1.42, 3.42), new THREE.Vector2(-1.42, 3.42)]);
      mk.holes.push(roundRect(-1.18, 1.49, 1.18, 3.18, 0.2));
      const mg = new THREE.ShapeGeometry(mk, 10), mp = mg.attributes.position;
      for (let i = 0; i < mp.count; i++) { const x = mp.getX(i), y = mp.getY(i); mp.setXYZ(i, x, y, slantZ(y) - 0.05); }
      mg.computeVertexNormals(); cab.add(new THREE.Mesh(mg, shellG));
      // cam çevresi kalın yuvarlak lastik/conta (koyu) – iç kenar
      { const pts = []; const r = 0.2, x0 = -1.18, x1 = 1.18, y0 = 1.49, y1 = 3.18; const P = roundRect(x0, y0, x1, y1, r).getPoints(12);
        for (const v of P) pts.push(new THREE.Vector3(v.x, v.y, slantZ(v.y) - 0.055));
        cab.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.018, 6, true), dark)); }
      // A sütunları: gövde yan duvarından cam kenarına kalın, yuvarlak kaplama
      for (const sx of [1, -1]) {
        const q = new THREE.BufferGeometry(), zA = L2 - 0.45;
        const P = [];
        const ys = [F - 0.05, 1.6, 2.2, 2.8, 3.42];
        for (const y of ys) { const zB = slantZ(y) - 0.06; P.push([sx * 1.42, y, zA], [sx * 1.33, y, zA + (zB - zA) * 0.45], [sx * 1.2, y, zB]); }
        const pos = [], idx = [];
        P.forEach(p => pos.push(...p));
        for (let r = 0; r < ys.length - 1; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c, b = a + 1, d = a + 3, e = d + 1; idx.push(a, b, d, b, e, d); }
        q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); cab.add(new THREE.Mesh(q, shellG));
      }
      add(new THREE.CylinderGeometry(0.03, 0.03, 2.25, 12), greyP, 0, 3.15, slantZ(3.15) - 0.1).rotation.z = Math.PI / 2;
      const bl = add(new THREE.PlaneGeometry(1.1, 0.14), new THREE.MeshStandardMaterial({ color: 0x1b1d20, transparent: true, opacity: 0.8, roughness: 0.9, side: THREE.DoubleSide }), -0.4, 3.06, slantZ(3.06) - 0.09); bl.rotation.x = -0.27;
      // cam altı: ön burun iç tabanı (konsolun önü) koyu
      add(new THREE.BoxGeometry(2.8, 0.02, 0.9), dark, 0, F + 0.01, L2 + 0.25);
    }
    // --- sürücü koltuğu: yüksek sırt, kafalık, kolçaklar, amortisörlü ayak ---
    const seat = new THREE.Group(); seat.position.set(0, F, L2 - 1.4); cab.add(seat); this.seat = seat;
    const fab = new THREE.MeshStandardMaterial({ map: fabricTex(), color: 0x55585c, roughness: 0.95, emissive: 0x101112, emissiveIntensity: 0.6 });
    const lea = new THREE.MeshStandardMaterial({ color: 0x141516, roughness: 0.55, metalness: 0.05, emissive: 0x060606 });
    add(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 24), dark, 0, 0.02, 0, seat);
    add(new THREE.CylinderGeometry(0.055, 0.07, 0.34, 14), greyP, 0, 0.2, 0, seat);
    add(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 10), chrome, 0, 0.4, 0, seat);
    add(roundedBox(0.44, 0.04, 0.42, 0.015), dark, 0, 0.46, 0.0, seat);
    add(roundedBox(0.52, 0.1, 0.5, 0.045, 4), lea, 0, 0.53, 0.02, seat);           // oturak kenar
    add(roundedBox(0.4, 0.04, 0.42, 0.02, 3), fab, 0, 0.585, 0.03, seat);           // kumaş orta
    const back = new THREE.Group(); back.position.set(0, 0.6, -0.22); back.rotation.x = -0.16; seat.add(back);
    add(roundedBox(0.52, 0.78, 0.12, 0.05, 4), lea, 0, 0.4, 0, back);
    add(roundedBox(0.36, 0.62, 0.03, 0.02, 3), fab, 0, 0.36, 0.06, back);
    add(roundedBox(0.09, 0.6, 0.06, 0.03, 3), lea, 0.2, 0.36, 0.07, back); add(roundedBox(0.09, 0.6, 0.06, 0.03, 3), lea, -0.2, 0.36, 0.07, back); // yan destekler
    add(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 8), chrome, 0.08, 0.84, 0, back); add(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 8), chrome, -0.08, 0.84, 0, back);
    add(roundedBox(0.32, 0.2, 0.11, 0.05, 4), lea, 0, 0.96, 0.01, back);            // kafalık
    for (const sx of [1, -1]) {
      add(roundedBox(0.03, 0.2, 0.05, 0.012), dark, sx * 0.29, 0.66, -0.16, seat);
      add(roundedBox(0.075, 0.06, 0.38, 0.025, 3), lea, sx * 0.3, 0.77, -0.01, seat);  // kolçak
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), chrome, sx * 0.27, 0.73, -0.17, seat).rotation.z = Math.PI / 2;
    }
    // ayak pedalı (ölü adam) – konsol altı
    add(roundedBox(0.26, 0.03, 0.2, 0.01), dark, 0.0, F + 0.06, L2 - 0.5).rotation.x = -0.25;
    add(roundedBox(0.3, 0.05, 0.24, 0.01), greyP, 0.0, F + 0.025, L2 - 0.48);
    this.eye = new THREE.Vector3(0, F + 1.47, L2 - 1.0); // oturan sürücü gözü: konsol göstergeleri okunur mesafede
  }
  // ---------- çalışma zamanı ----------
  setDoors(side, open) { this.doorTarget[side] = open ? 1 : 0; }
  // salon aydınlatması: iç yüzeylerin öz ışıması (lamba şeritleri) – kapalıyken acil aydınlatma seviyesi
  setSalonLights(on) {
    const m = this.m, k = on ? 1 : 0.12;
    this._salonBase ||= { inWall: m.inWall.emissiveIntensity, inFloor: m.inFloor.emissiveIntensity, inCeil: m.inCeil.emissiveIntensity, seat: m.seat.emissiveIntensity, seatFrame: m.seatFrame.emissiveIntensity };
    for (const [n, v] of Object.entries(this._salonBase)) m[n].emissiveIntensity = v * k;
  }
  update(dt, v) {
    // kapılar: dışa açılıp kayar
    for (const side of ['L', 'R']) {
      const tg = this.doorTarget[side]; let o = this.doorOpen[side];
      const sp = tg > o ? 0.42 : 0.38;
      o += Math.max(-sp * dt, Math.min(sp * dt, tg - o)); this.doorOpen[side] = o;
    }
    for (const car of this.cars) for (const d of car.doors) {
      const o = this.doorOpen[d.side], k = smooth(o);
      for (const leaf of d.leaves) {
        const ud = leaf.userData;
        const plug = Math.min(1, o * 6) * 0.06;  // önce dışa çıkar
        leaf.position.x = ud.side * (1.47 + plug);
        leaf.position.z = ud.z + ud.lr * k * (CAR.doorW / 2 - 0.02);
      }
      d.lamp.material.color.setHex(o > 0.01 && o < 0.99 ? ((performance.now() / 250 | 0) % 2 ? 0xffa000 : 0x331d00) : (o >= 0.99 ? 0xffa000 : 0x331d00));
    }
    // tekerlekler
    this.wheelAngle += v * dt / 0.42;
    for (const w of this.wheels) w.rotation.x = this.wheelAngle;
    // pantograf
    this.pantoUp += Math.max(-dt * 0.5, Math.min(dt * 0.5, this.pantoTarget - this.pantoUp));
    for (const p of this.pantos) this._setPanto(p, this.pantoUp);
  }
  setHeadlights(mode) { // 0 kapalı, 1 kısa, 2 uzun
    for (const h of this.lights.head || []) h.material = mode ? this.m.headOn : this.m.headOff;
    this.headMode = mode;
  }
  setDest(text, color = '#ff9a1a') {
    for (const d of this.dests || []) {
      const g = d.canvas.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, 512, 64);
      g.fillStyle = color; g.font = 'bold 40px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      // LED nokta efekti
      g.fillText(text.toLocaleUpperCase('tr'), 256, 34);
      g.fillStyle = 'rgba(0,0,0,0.45)'; for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 512, 1); for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1, 64);
      d.tex.needsUpdate = true;
    }
  }
  // tren konumu: her vagonun boji noktaları hat üzerinde
  place(track, sHead, dirSign = 1, dt = 0, dyn = null) {
    const L2 = CAR.body / 2;
    const ph = this._ph ||= new THREE.Vector3(), pt = this._pt ||= new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    this.susp ||= this.cars.map(() => ({ r: 0, rv: 0, p: 0, pv: 0, h: 0, hv: 0, y: 0, yv: 0, w: 0, wv: 0 }));
    const v = dyn ? Math.abs(dyn.v) : 0, A = this.irrAmp ?? 1;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      const sc = sHead - dirSign * (L2 + 0.95 + i * CAR.L);
      const sF = sc + dirSign * CAR.bogie, sB = sc - dirSign * CAR.bogie;
      track.pos(sF, ph); track.pos(sB, pt);
      const mid = ph.clone().add(pt).multiplyScalar(0.5);
      const fwd = ph.clone().sub(pt).normalize();
      const roll = Math.atan2(track.cant(sc), 1.5);
      const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
      const u = new THREE.Vector3().crossVectors(right, fwd).normalize();
      if (roll) { right.applyAxisAngle(fwd, -roll); u.applyAxisAngle(fwd, -roll); }
      // yerel: model +x = sol, +y = yukarı, +z = ileri
      const mtx = new THREE.Matrix4().makeBasis(right.clone().negate(), u, fwd);
      // ---- süspansiyon: ray düzensizliği + yanal ivme + boyuna ivme → yay-sönüm (yalpa, baş vurma, zıplama, yanal, sapma) ----
      if (dt > 0 && dyn) {
        const S = this.susp[i], h = Math.min(dt, 0.033);
        const vF = irr(sF, 1), vB = irr(sB, 1), cF = irr(sF, 2), cB = irr(sB, 2), lF = irr(sF, 3), lB = irr(sB, 3);
        // viraj yönü: teğet değişimi sağa mı
        const t1 = track.tangent(sc - 6), t2 = track.tangent(sc + 6);
        const turnR = Math.sign(t2.clone().sub(t1).dot(right)) || 0;
        const latA = (dyn.latAcc || 0) * turnR * dirSign;
        const tgt = {
          h: (vF + vB) * 0.5 * 0.006 * A,
          p: ((vF - vB) / (2 * CAR.bogie)) * 0.006 * A + (-dyn.a * dirSign) * 0.0032,
          r: (cF + cB) * 0.5 * 0.0045 * A - latA * 0.021,
          y: (lF + lB) * 0.5 * 0.005 * A,
          w: ((lF - lB) / (2 * CAR.bogie)) * 0.005 * A,
        };
        const sd = (k, f, z) => { const w = 2 * Math.PI * f; const acc = w * w * (tgt[k] - S[k]) - 2 * z * w * S[k + 'v']; S[k + 'v'] += acc * h; S[k] += S[k + 'v'] * h; };
        // ray ekleri (25 m): her boji geçişinde küçük düşey darbe + ses olayı
        S.j ||= [Math.floor(sF / 25), Math.floor(sB / 25)];
        [sF, sB].forEach((sb, b) => { const j = Math.floor(sb / 25); if (j !== S.j[b]) { S.j[b] = j; if (v > 0.8) { const k = Math.min(1, v / 20); S.hv -= 0.012 * k * A; S.rv += (j % 2 ? 1 : -1) * 0.004 * k * A; this.onJoint?.(i, b, v); } } });
        sd('r', 0.95, 0.22); sd('p', 1.35, 0.3); sd('h', 1.15, 0.28); sd('y', 0.85, 0.2); sd('w', 1.1, 0.3);
        // hızla artan ince titreşim (gövde)
        const t = performance.now() / 1000, vib = Math.min(1, v / 22) * 0.0009 * A;
        const yc = 1.05; // yalpa merkezi yüksekliği
        const loc = new THREE.Matrix4().makeTranslation(S.y, S.h + vib * Math.sin(t * 61 + i) + yc, 0)
          .multiply(new THREE.Matrix4().makeRotationY(S.w))
          .multiply(new THREE.Matrix4().makeRotationZ(S.r + vib * 0.3 * Math.sin(t * 47 + i * 2)))
          .multiply(new THREE.Matrix4().makeRotationX(S.p))
          .multiply(new THREE.Matrix4().makeTranslation(0, -yc, 0));
        mtx.multiply(loc);
      }
      c.g.matrixAutoUpdate = false;
      c.g.matrix.copy(mtx).premultiply(new THREE.Matrix4().makeTranslation(mid.x, mid.y, mid.z));
      c.g.matrixWorldNeedsUpdate = true;
      // bojiler hat yönüne döner
      const inv = new THREE.Matrix4().copy(c.g.matrix).invert();
      for (let b = 0; b < 2; b++) {
        const sb = b === 0 ? sB : sF;
        const local = track.tangent(sb).clone().transformDirection(inv);
        c.bogies[b].rotation.y = Math.atan2(local.x, local.z);
      }
      c.s = sc;
    }
  }
}
// ray geometri düzensizliği (deterministik, -1..1 civarı): 1 düşey, 2 dever farkı, 3 yanal
function irr(s, k) {
  return 0.42 * Math.sin(s * 0.151 + k * 2.3) + 0.3 * Math.sin(s * 0.37 + k * 4.1) + 0.2 * Math.sin(s * 0.83 + k * 1.7) + 0.1 * Math.sin(s * 2.31 + k * 0.7) + 0.08 * Math.sin(s * 5.1 + k * 3.3);
}
function smooth(x) { return x * x * (3 - 2 * x); }
