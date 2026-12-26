// Peron yolcuları: saate göre yoğunluk, çeşitli tipler, kapılara yürüyüp binme / inme.
import * as THREE from 'three';
import { M4_CONST } from './world_m4.js';
import { CAR } from './train.js';

const SHIRTS = [0x1f3a5f, 0x8b1e2d, 0x2e2e2e, 0xd9d4c7, 0x4a6b3a, 0x6b4a8b, 0xc46a1e, 0x3c7fb0, 0xe8e8e8, 0x5a3b2a, 0x9aa3ad, 0xb0306a, 0x203020, 0xf0c040];
const PANTS = [0x1c2433, 0x2b2b2b, 0x3d4a5c, 0x5b4a3a, 0x7a7a72, 0x1a1a1a, 0x384c6e];
const SKIN = [0xf1c9a5, 0xe0ac86, 0xc68e68, 0x9b6b4a, 0xf6d7bd];
const HAIR = [0x1b1410, 0x3a2416, 0x5c3b22, 0x8c8c8c, 0xd8c39a, 0x2a2a2a];
const MAXP = 220;

function personGeo() {
  // gövde/kollar (gömlek), bacaklar (pantolon), baş (ten), saç
  const torso = new THREE.CylinderGeometry(0.17, 0.15, 0.62, 10); torso.translate(0, 1.2, 0);
  const sh = new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); sh.scale(1.15, 0.5, 0.8); sh.translate(0, 1.5, 0);
  const armL = new THREE.CylinderGeometry(0.05, 0.045, 0.6, 6); armL.translate(0.22, 1.2, 0); const armR = armL.clone(); armR.translate(-0.44, 0, 0);
  const shirt = mergeGeos([torso, sh, armL, armR]);
  const legL = new THREE.CylinderGeometry(0.075, 0.06, 0.86, 7); legL.translate(0.09, 0.45, 0); const legR = legL.clone(); legR.translate(-0.18, 0, 0);
  const shoeL = new THREE.BoxGeometry(0.1, 0.07, 0.24); shoeL.translate(0.09, 0.035, 0.04); const shoeR = shoeL.clone(); shoeR.translate(-0.18, 0, 0);
  const pants = mergeGeos([legL, legR, shoeL, shoeR]);
  const head = new THREE.SphereGeometry(0.11, 12, 10); head.scale(0.9, 1.1, 0.95); head.translate(0, 1.7, 0);
  const neck = new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6); neck.translate(0, 1.56, 0);
  const handL = new THREE.SphereGeometry(0.045, 6, 4); handL.translate(0.22, 0.88, 0); const handR = handL.clone(); handR.translate(-0.44, 0, 0);
  const skin = mergeGeos([head, neck, handL, handR]);
  const hair = new THREE.SphereGeometry(0.115, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6); hair.rotateX(-0.62); hair.scale(0.95, 1.05, 1.02); hair.translate(0, 1.715, -0.012);
  // yüz: göz, kaş, burun, ağız (koyu küçük parçalar, baş önünde +z)
  const f = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.SphereGeometry(0.013, 6, 4); eye.scale(1.2, 0.8, 0.5); eye.translate(sx * 0.036, 1.72, 0.103); f.push(eye);
    const brow = new THREE.BoxGeometry(0.034, 0.008, 0.01); brow.rotateZ(sx * -0.12); brow.translate(sx * 0.037, 1.741, 0.104); f.push(brow);
  }
  const mouth = new THREE.BoxGeometry(0.04, 0.007, 0.01); mouth.translate(0, 1.652, 0.099); f.push(mouth);
  const face = mergeGeos(f);
  const nose = new THREE.ConeGeometry(0.014, 0.04, 5); nose.rotateX(Math.PI / 2 + 0.5); nose.translate(0, 1.69, 0.107);
  const skinAll = mergeGeos([skin, nose]);
  return { shirt, pants, skin: skinAll, hair, face };
}
function mergeGeos(arr) {
  // basit birleştirme (aynı öznitelik seti)
  let n = 0, ni = 0; for (const g of arr) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), idx = []; let o = 0;
  for (const g of arr) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); const id = g.index ? g.index.array : [...Array(g.attributes.position.count).keys()]; for (const i of id) idx.push(i + o); o += g.attributes.position.count; }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); r.setIndex(idx); return r;
}
export { personGeo, SHIRTS, PANTS, SKIN, HAIR };
export function hourDensity(h) {
  // 0..1 yoğunluk: sabah 07:30–09:00 ve akşam 17:30–19:00 zirve
  const peak = (c, w) => Math.exp(-(((h - c) / w) ** 2));
  const base = h < 6 ? 0.03 : h < 6.5 ? 0.15 : h > 23.5 ? 0.06 : 0.28;
  return Math.min(1, base + 0.75 * peak(8.1, 1.0) + 0.7 * peak(18.2, 1.1) + 0.15 * peak(13, 2));
}
export class Passengers {
  constructor(scene, track, world, cfg = {}) {
    this.scene = scene; this.track = track; this.world = world;
    // hat-bağımsız peron ayarları (M4 varsayılan: peron solda, x<0)
    this.cfg = Object.assign({ plY: M4_CONST.PL_Y, side: () => -1, doorSide: () => 'L', busy: ['Kadıköy', 'Ünalan', 'Ayrılık Çeşmesi'], wait: [2.6, 1.6, 3.2], edge: 1.6, alightX: 1.7, exitX: 6.0, exitAlong: 23, crowd: 150, mark: null }, cfg);
    const g = personGeo();
    const mk = (geo, rough = 0.85) => { const m = new THREE.MeshStandardMaterial({ roughness: rough, emissive: 0x1a1a1a }); const im = new THREE.InstancedMesh(geo, m, MAXP); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); return im; };
    this.m = { shirt: mk(g.shirt), pants: mk(g.pants), skin: mk(g.skin, 0.6), hair: mk(g.hair, 0.9), face: mk(g.face, 0.7) };
    this.m.face.material.color.setHex(0x1c1410); this.m.face.material.emissive.setHex(0x000000);
    const bag = new THREE.BoxGeometry(0.4, 0.55, 0.22); bag.translate(0.35, 0.32, 0); const back = new THREE.BoxGeometry(0.3, 0.4, 0.16); back.translate(0, 1.25, -0.2);
    this.m.bag = mk(bag); this.m.back = mk(back);
    this.p = []; this.st = null; this.rnd = Math.random;
    this._mtx = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._v = new THREE.Vector3();
  }
  // istasyona yaklaşırken kalabalık oluştur
  populate(st, game) {
    this.st = st; this.p = [];
    const h = game.clock / 3600, dens = hourDensity(h);
    const C = this.cfg, sd = C.side(st);
    const n = Math.min(MAXP - 20, Math.round(6 + dens * C.crowd * (C.busy.includes(st.name) ? 1.25 : 1) * (0.8 + Math.random() * 0.4)));
    const half = this.track.platformLen / 2;
    const doorPos = C.doorS ? C.doorS(st, game) : null;
    for (let i = 0; i < n; i++) {
      const r = this.rnd;
      const type = r() < 0.06 ? 'child' : r() < 0.12 ? 'old' : 'adult';
      // kapı hizalarında kümelenme (insanlar kapı oklarının yanında bekler)
      const doorS = doorPos ? doorPos[Math.floor(r() * doorPos.length)] : st.s + half - 2 - (Math.floor(r() * (game.dyn.coupled * 4)) * CAR.L + 2.65 + Math.floor(r() * 4) * 5.77);
      const s = r() < 0.7 ? doorS + (r() - 0.5) * 3 : st.s + (r() - 0.5) * (this.track.platformLen - 10);
      const x = sd * (r() < 0.7 ? C.wait[0] + 0.3 + r() * C.wait[1] : C.wait[0] + r() * C.wait[2]);
      this.p.push({
        s, x, y: C.plY, yaw: sd * -Math.PI / 2 + (r() - 0.5) * 0.8, type,
        sc: type === 'child' ? 0.62 + r() * 0.1 : (0.92 + r() * 0.16) * (r() < 0.5 ? 1 : 0.94),
        shirt: SHIRTS[Math.floor(r() * SHIRTS.length)], pants: PANTS[Math.floor(r() * PANTS.length)], skin: SKIN[Math.floor(r() * SKIN.length)], hair: type === 'old' ? 0x9a9a9a : HAIR[Math.floor(r() * HAIR.length)],
        bag: r() < 0.08, back: r() < 0.3, speed: type === 'old' ? 0.7 : type === 'child' ? 1.0 : 1.15 + r() * 0.35,
        state: 'wait', phase: r() * 6, board: r() < 0.93,
      });
    }
    this.dirty = true;
  }
  doorsClosed() { for (const p of this.p) if (p.state === 'toDoor') { p.state = 'wait'; p.left = true; } }
  update(dt, game) {
    const tr = this.track, d = game.dyn;
    // en yakın ileri istasyonu takip et
    const ns = game.currentSt || game.nextSt;
    if (ns && ns !== this.st && Math.abs(ns.s - d.s) < 800) this.populate(ns, game);
    if (!this.st) return;
    const half = this.track.platformLen / 2, C = this.cfg, sd = C.side(this.st), dsd = C.doorSide(this.st);
    const inSt = game.currentSt === this.st && Math.abs(d.v) < 0.05;
    const dOpenL = game.train.doorOpen[dsd] > 0.85;
    // kapı konumları (s cinsinden)
    if (inSt && dOpenL) {
      if (!this.doorList) {
        this.doorList = [];
        game.train.cars.forEach((c, i) => c.doors.forEach(dd => { if (dd.side === dsd) this.doorList.push(c.s + dd.z); }));
        // inenler
        const alight = Math.round(d.load * (this.st.name === 'Kadıköy' || game.nextSt === game._terminus?.() ? 0.25 : 0.12 + Math.random() * 0.18));
        for (let k = 0; k < alight && this.p.length < MAXP - 2; k++) {
          const ds = this.doorList[Math.floor(Math.random() * this.doorList.length)];
          const ex = this.st.s + (Math.random() < 0.5 ? -1 : 1) * C.exitAlong;
          this.p.push({ s: ds + (Math.random() - 0.5) * 0.8, x: sd * C.alightX, y: C.plY, yaw: sd * Math.PI / 2, type: 'adult', sc: 0.92 + Math.random() * 0.16, shirt: SHIRTS[k % SHIRTS.length], pants: PANTS[k % PANTS.length], skin: SKIN[k % SKIN.length], hair: HAIR[k % HAIR.length], bag: Math.random() < 0.06, back: Math.random() < 0.3, speed: 1.2 + Math.random() * 0.3, state: 'alight', tx: sd * C.exitX, ts: ex, delay: k * 0.35 / Math.max(1, this.doorList.length / 4), phase: 0 });
          d.load = Math.max(0, d.load - 1);
        }
        this.boardStart = performance.now();
      }
      for (const p of this.p) if (p.state === 'wait' && p.board && !p.left) {
        let best = 1e9, bs = 0; for (const ds of this.doorList) { const dd = Math.abs(ds - p.s); if (dd < best) { best = dd; bs = ds; } }
        p.state = 'toDoor'; p.ts = bs + (Math.random() - 0.5) * 0.9; p.tx = sd * C.edge; p.delay = 0.6 + Math.random() * 2.5 + (d.loadRatio > 0.8 ? 2 : 0);
      }
    } else if (!dOpenL) this.doorList = null;
    // hareket
    let boarding = 0;
    for (const p of this.p) {
      if (p.state === 'toDoor' || p.state === 'alight' || p.state === 'exit') {
        if (p.delay > 0) { p.delay -= dt; if (p.state === 'toDoor') boarding++; continue; }
        const ds = p.ts - p.s, dx = p.tx - p.x, L = Math.hypot(ds, dx);
        const sp = p.speed * (d.loadRatio > 0.9 && p.state === 'toDoor' ? 0.45 : 1);
        if (L < 0.25) {
          if (p.state === 'toDoor') { p.state = 'gone'; if (d.load < d.spec.paxCap * d.coupled * 1.15) d.load++; }
          else if (p.state === 'alight') { p.state = 'exit'; p.tx = sd * (C.exitX - 0.4); }
          else p.state = 'gone';
        } else {
          p.s += ds / L * sp * dt; p.x += dx / L * sp * dt; p.yaw = Math.atan2(dx, ds) ; p.phase += dt * sp * 6;
          if (p.state === 'toDoor') boarding++;
        }
      } else if (p.state === 'wait') p.phase += dt * 0.5;
    }
    this.boarding = boarding;
    if (this.p.length > 0 && this.p.some(p => p.state === 'gone')) this.p = this.p.filter(p => p.state !== 'gone');
    this._draw();
  }
  _draw() {
    const M = this.m, n = Math.min(MAXP, this.p.length), w = this.world;
    for (const k of Object.keys(M)) M[k].count = 0;
    let nb = 0, nk = 0;
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const p = this.p[i];
      w.worldAt(p.s, p.x, p.y, this._v);
      const head = this.track.heading(p.s);
      const walk = p.state !== 'wait' ? Math.sin(p.phase) : 0;
      this._q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), head + Math.PI + (p.yaw || 0) * -1 + Math.PI);
      this._s.set(p.sc, p.sc * (1 + Math.abs(walk) * 0.015), p.sc);
      this._v.y += Math.abs(walk) * 0.03 * p.sc;
      this._mtx.compose(this._v, this._q, this._s);
      for (const k of ['shirt', 'pants', 'skin', 'hair']) { M[k].setMatrixAt(i, this._mtx); M[k].setColorAt(i, col.setHex(p[k])); }
      M.face.setMatrixAt(i, this._mtx);
      if (p.bag) { M.bag.setMatrixAt(nb, this._mtx); M.bag.setColorAt(nb++, col.setHex(0x2b2b33)); }
      if (p.back) { M.back.setMatrixAt(nk, this._mtx); M.back.setColorAt(nk++, col.setHex(p.pants)); }
    }
    M.face.count = n; M.face.instanceMatrix.needsUpdate = true;
    for (const k of ['shirt', 'pants', 'skin', 'hair']) { M[k].count = n; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true; }
    M.bag.count = nb; M.back.count = nk;
    for (const k of ['bag', 'back']) { M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true; }
  }
}
