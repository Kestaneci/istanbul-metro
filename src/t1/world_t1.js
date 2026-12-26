// T1 dünyası: hat (oluklu ray, beton plak yol), katener, duraklar (kanopi, tabela, turnike, PIDS), çit/direk/lamba,
// tramvay sinyalleri, hız levhaları, Galata Köprüsü, simge yapılar + şehir (city_t1).
import * as THREE from 'three';
import * as CT from './ctex.js';
import * as T from '../tex.js';
import { City, TrackIndex } from './city_t1.js';
import { LANDMARKS, galataTower, clockTower, beyazitTower, galataBridge, genericMosque, mergeMosqueCells, lightLandmarks, setBridgeNight } from './landmarks_t1.js';
import { mergeStatic, roundedBox } from '../geo.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const T1C = { P_LEN: 72, PL_H: 0.30, PL_W: 3.2, EDGE: 1.45, OTHER: -4.0, ISL: -6.1, WIRE: 5.8, GAUGE: 1.435 };
const SEG = 100;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class WorldT1 {
  constructor(scene, track, cityData, opts = {}) {
    this.scene = scene; this.track = track; this.q = opts.quality || 'high';
    this.P_LEN = T1C.P_LEN;
    this.TI = new TrackIndex(track);
    this.lights = []; this.signals = []; this.pids = []; this.lampMats = [];
    this._offArr();
    this.bridge = track.d.bridge || null;
    this.landmarkNames = new Set([...Object.keys(LANDMARKS), 'Galata Kulesi', 'Tophane Saat Kulesi', 'Dolmabahçe Saat Kulesi', 'Beyazıt Kulesi Anıt Müzesi']);
    this.genericMosque = genericMosque;
    this.g = new THREE.Group(); this.g.name = 'trackworld'; scene.add(this.g);
    this.city = new City(scene, cityData, track, this, opts); mergeMosqueCells(this.city);
    this._mats();
    this._landmarks(cityData);
    this._limits();
    this._bed();
    this._catenary();
    for (const st of track.stations) this._station(st);
    this._furniture();
    if (this.bridge) { const bg = galataBridge(this, this.bridge[0], this.bridge[1], -23, 19); this.g.add(bg); for (const l of bg.userData.lamps) this.lights.push({ ...l, night: true }); }
    this._signals();
    this._speedSigns();
    this._bufferStops();
    this.bufferS = (track.d.buffer || 6);
    this.zones = this._zones();
    // statik parçaları malzemeye göre birleştir (sinyaller, levha yüzleri vb. hariç)
    const keepIt = o => o.userData.keep || o.isInstancedMesh;
    for (const sg of this.signals) for (const lens of sg.carHeads) for (const [, l] of lens) l.parent.userData.keep = true;
    mergeStatic(this.g, keepIt);
    this.g.children.forEach(o => { if (o.isMesh && !o.isInstancedMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  }
  // ---------- yardımcılar ----------
  _offArr() {
    const tr = this.track, n = tr.pts.length, a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * tr.step; let o = T1C.OTHER;
      for (const st of tr.stations) if (st.type === 'island') { const h = T1C.P_LEN / 2 + 6; const k = sstep(st.s - h - 34, st.s - h, s) * (1 - sstep(st.s + h, st.s + h + 34, s)); o = Math.min(o, T1C.OTHER + (T1C.ISL - T1C.OTHER) * k); }
      a[i] = o;
    }
    this.offA = a;
  }
  otherOff(s) { const tr = this.track, f = Math.max(0, Math.min(tr.pts.length - 1.001, s / tr.step)), i = f | 0, t = f - i; return this.offA[i] * (1 - t) + this.offA[i + 1] * t; }
  stationNear(s, m = 0) { for (const st of this.track.stations) if (Math.abs(s - st.s) < T1C.P_LEN / 2 + m) return st; return null; }
  bridgeAt(s, m = 0) { return this.bridge && s > this.bridge[0] - m && s < this.bridge[1] + m; }
  frame(s) {
    const tr = this.track, p = tr.pos(s), f = tr.tangent(s), r = new THREE.Vector3(-f.z, 0, f.x).normalize(); // sağ (x doğu z güney)
    return { p, f, r };
  }
  worldAt(s, lat, h = 0, out = new THREE.Vector3()) { const { p, r } = this.frame(s); return out.set(p.x + r.x * lat, p.y + h, p.z + r.z * lat); }
  _zones() {
    const z = [], tr = this.track, b = this.bridge;
    const marks = [0]; for (const st of tr.stations) marks.push(st.s - T1C.P_LEN / 2, st.s + T1C.P_LEN / 2); if (b) marks.push(b[0], b[1]); marks.push(tr.len); marks.sort((a, c) => a - c);
    for (let i = 0; i < marks.length - 1; i++) { const m = (marks[i] + marks[i + 1]) / 2; z.push([marks[i], marks[i + 1], this.stationNear(m) ? 'station' : this.bridgeAt(m) ? 'bridge' : 'street']); }
    return z;
  }
  zoneAt(s) { for (const z of this.zones) if (s >= z[0] && s < z[1]) return z; return this.zones[this.zones.length - 1]; }
  lightWorld(l, out) { return out.copy(l.pos); }
  // ---------- malzemeler ----------
  _mats() {
    const std = o => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
    const bed = CT.trackbed().clone(); bed.needsUpdate = true; bed.wrapS = bed.wrapT = THREE.RepeatWrapping;
    const pave = CT.paving('#c4bdb1', 8, 33).clone(); pave.needsUpdate = true; pave.wrapS = pave.wrapT = THREE.RepeatWrapping;
    this.M = {
      bed: Object.assign(std({ map: bed, roughness: 0.9 }), { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      railHead: std({ color: 0xc9ced2, roughness: 0.22, metalness: 0.95 }),
      groove: std({ color: 0x17181a, roughness: 0.9 }),
      curb: std({ color: 0xbfbcb4, roughness: 0.8, map: CT.stone('#c3c0b8', 81) }),
      plat: std({ map: pave, roughness: 0.85 }),
      coping: std({ color: 0xdedbd2, roughness: 0.6 }),
      tactile: std({ map: T.tactile(), roughness: 0.6 }),
      white: std({ color: 0xf2f2ee, roughness: 0.5 }),
      pole: std({ color: 0x5a6268, roughness: 0.45, metalness: 0.7 }),
      wire: std({ color: 0x5b4a3c, roughness: 0.4, metalness: 0.8 }),
      ins: std({ color: 0x6b3a22, roughness: 0.4 }),
      steel: std({ color: 0xaab2b8, roughness: 0.3, metalness: 0.85 }),
      roof: std({ color: 0xf4f6f7, roughness: 0.35, metalness: 0.0, emissive: 0xffffff, emissiveIntensity: 0.08, side: THREE.DoubleSide }),
      fence: std({ color: 0x1d1f21, roughness: 0.5, metalness: 0.6 }),
      blue: std({ color: 0x21409a, roughness: 0.5 }),
      dark: std({ color: 0x25282b, roughness: 0.6 }),
      lampOff: std({ color: 0xe8e4d8, roughness: 0.3, emissive: 0xffd8a0, emissiveIntensity: 0 }),
      led: new THREE.MeshBasicMaterial({ color: 0xf6fbff }),
      wood: std({ map: T.wood('#9a6a3e', 4), roughness: 0.7 }),
      sigOn: new THREE.MeshBasicMaterial({ color: 0xffffff }), sigOff: std({ color: 0x1a1a1a, roughness: 0.4 }),
      red: new THREE.MeshBasicMaterial({ color: 0xff2a1a }), amber: new THREE.MeshBasicMaterial({ color: 0xffb000 }), green: new THREE.MeshBasicMaterial({ color: 0x18e070 }), lensOff: std({ color: 0x101010, roughness: 0.3 }),
      buffer: std({ color: 0xc8231d, roughness: 0.5 }), bufferW: std({ color: 0xf2f2f2, roughness: 0.5 }),
    };
    this.lampMats.push(this.M.lampOff);
  }
  // ---------- simge yapılar ----------
  _landmarks(cd) {
    const best = new Map();
    for (const b of cd.b) if (b.n && this.landmarkNames.has(b.n)) {
      const r = b.r, n = r.length / 2; let cx = 0, cz = 0, a = 0; for (let i = 0; i < n; i++) { cx += r[2 * i]; cz += r[2 * i + 1]; const j = (i + 1) % n; a += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; } a = Math.abs(a / 2);
      const o = { cx: cx / n, cz: cz / n, x: cx / n, z: cz / n, y: b.y, area: a, t: b.t };
      if (!best.has(b.n) || best.get(b.n).area < a) best.set(b.n, o);
    }
    for (const [name, b] of best) {
      let g;
      if (LANDMARKS[name]) g = LANDMARKS[name](b);
      else if (name === 'Galata Kulesi') g = galataTower(b);
      else if (name === 'Tophane Saat Kulesi') g = clockTower(b, 15, 6.5);
      else if (name === 'Dolmabahçe Saat Kulesi') g = clockTower(b, 27, 8);
      else if (name === 'Beyazıt Kulesi Anıt Müzesi') g = beyazitTower(b);
      if (g) { g.name = name; this.city.group.add(g); }
    }
  }
  // ---------- hız sınırı profili ----------
  _limits() {
    const tr = this.track, n = tr.pts.length, v = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = i * tr.step; let lim = 50;
      // viraj: 1.0 m/s² yanal ivme (konfor), 5'e yuvarla
      for (let k = -15; k <= 15; k++) { const R = Math.abs(tr.radius(s + k * 2)); if (R < 400) lim = Math.min(lim, Math.max(10, Math.floor(Math.sqrt(1.0 * R) * 3.6 / 5) * 5)); }
      for (const w of tr.switches) if (Math.abs(s - w.s) < 20) lim = Math.min(lim, 15);
      for (const x of tr.d.roadX || []) if (Math.abs(s - x.s) < 25) lim = Math.min(lim, 30);
      if (this.stationNear(s, 15)) lim = Math.min(lim, 30);
      if (s > 2780 && s < 3000) lim = Math.min(lim, 25); // Eminönü yaya bölgesi
      if (s < 60) lim = 15;
      v[i] = lim;
    }
    // kısa adaları birleştir (en az 40 m)
    this.limA = v;
  }
  limitAt(s) { const tr = this.track, i = Math.max(0, Math.min(tr.pts.length - 1, Math.round(s / tr.step))); return this.limA[i]; }
  nextLimit(s, ahead = 250) { const cur = this.limitAt(s); for (let x = 2; x < ahead; x += 2) { const l = this.limitAt(s + x); if (l !== cur) return { at: x, v: l }; } return null; }
  // ---------- hat yolu + raylar ----------
  _bed() {
    const tr = this.track, M = this.M, len = tr.len;
    for (let s0 = 0; s0 < len; s0 += SEG) {
      const s1 = Math.min(len, s0 + SEG), n = Math.max(1, Math.ceil((s1 - s0) / 2));
      const strips = { bed: [], railHead: [], groove: [], curb: [] };
      const ribbon = (key, latF, yF, uvF) => { // latF(s) -> [lat0, lat1]
        const pos = [], uv = [], idx = [];
        for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, { p, r } = this.frame(s), [l0, l1] = latF(s), [y0, y1] = yF ? yF(s) : [0, 0];
          pos.push(p.x + r.x * l0, p.y + y0, p.z + r.z * l0, p.x + r.x * l1, p.y + y1, p.z + r.z * l1);
          if (uvF) uv.push(...uvF(s, l0, l1)); else uv.push(l0 / 4, s / 8, l1 / 4, s / 8);
          if (i) { const v = pos.length / 3 - 4; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        strips[key].push(g);
      };
      const edgeR = 2.25, edgeL = s => this.otherOff(s) - 2.25;
      ribbon('bed', s => [edgeR, edgeL(s)], () => [-0.012, -0.012]);
      // bordürler (granit, 0.3 m)
      ribbon('curb', s => [edgeR + 0.3, edgeR], () => [0.05, 0.05]); ribbon('curb', s => [edgeR + 0.3, edgeR + 0.3], () => [-0.22, 0.05], (s) => [0, s / 3, 0.1, s / 3]);
      ribbon('curb', s => [edgeL(s), edgeL(s) - 0.3], () => [0.05, 0.05]); ribbon('curb', s => [edgeL(s) - 0.3, edgeL(s) - 0.3], () => [0.05, -0.22], (s) => [0, s / 3, 0.1, s / 3]);
      ribbon('curb', s => [edgeR, edgeR], () => [-0.012, 0.05], s => [0, s / 3, 0.05, s / 3]); ribbon('curb', s => [edgeL(s), edgeL(s)], () => [0.05, -0.012], s => [0, s / 3, 0.05, s / 3]);
      // raylar: her hat için iki oluklu ray (baş + oluk)
      for (const trk of [0, 1]) for (const sd of [1, -1]) {
        const c = s => (trk ? this.otherOff(s) : 0) + sd * (T1C.GAUGE / 2 + 0.032);
        ribbon('railHead', s => sd > 0 ? [c(s) + 0.03, c(s) - 0.03] : [c(s) + 0.03, c(s) - 0.03], () => [0.0, 0.0]);
        const gin = s => c(s) - sd * 0.032; // ölçü yüzü (iç)
        ribbon('groove', s => sd > 0 ? [gin(s), gin(s) - 0.038] : [gin(s) + 0.038, gin(s)], () => [-0.006, -0.006]);
      }
      const grp = new THREE.Group();
      for (const [k, geos] of Object.entries(strips)) { if (!geos.length) continue; const m = new THREE.Mesh(mergeGeometries(geos), M[k]); m.receiveShadow = true; grp.add(m); }
      this.g.add(grp);
    }
    // makas: dil rayları ve bağlantı (görsel) + makas motoru kutusu
    for (const w of tr.switches) {
      const p = this.worldAt(w.s, 2.0, 0.15), box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.8), M.dark); box.position.copy(p); box.rotation.y = tr.heading(w.s); this.g.add(box);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.005, 14), M.railHead); const o = this.otherOff(w.s); cross.position.copy(this.worldAt(w.s, o / 2, 0.001)); cross.rotation.y = tr.heading(w.s) + Math.atan2(-o, 14); this.g.add(cross);
    }
  }
  // ---------- katener ----------
  _catenary() {
    const tr = this.track, M = this.M, len = tr.len, poles = [], arms = [], ins = [], heads = [];
    const H = T1C.WIRE, spacing = 30;
    const zig = s => ((Math.round(s / spacing) % 2) ? 0.2 : -0.2);
    const poleGeo = new THREE.CylinderGeometry(0.085, 0.13, 7.6, 10); poleGeo.translate(0, 3.8, 0);
    const baseGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.25, 10); baseGeo.translate(0, 0.12, 0);
    const capGeo = new THREE.SphereGeometry(0.11, 8, 6); capGeo.translate(0, 7.62, 0);
    const pg = mergeGeometries([poleGeo, baseGeo, capGeo]);
    const mtx = [];
    this.poleS = [];
    for (let s = 12; s < len - 4; s += spacing) {
      if (this.bridgeAt(s, -6) && false) continue;
      const lat = this.otherOff(s) / 2, p = this.worldAt(s, lat, 0), hd = tr.heading(s);
      const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hd), new THREE.Vector3(1, 1, 1)); mtx.push(m);
      this.poleS.push(s);
      // kollar: direkten her iki hattın üstüne
      for (const tl of [0, this.otherOff(s)]) {
        const z = zig(s) * (tl ? -1 : 1), a = this.worldAt(s, lat, 6.55), b = this.worldAt(s, tl + z, 6.55), c = this.worldAt(s, tl + z, H + 0.02);
        arms.push(tubeSeg(a, b, 0.035)); arms.push(tubeSeg(b, c, 0.02));
        const d = this.worldAt(s, lat + (tl - lat) * 0.25, 6.55); ins.push(tubeSeg(d, this.worldAt(s, lat + (tl - lat) * 0.38, 6.55), 0.06));
        // kayar kol (registration) – telle direk arası eğik
        arms.push(tubeSeg(this.worldAt(s, lat + (tl - lat) * 0.6, 6.0), this.worldAt(s, tl + z, H + 0.03), 0.016));
      }
      // direk üstü sokak lambası (yola doğru, sağ)
      if (!this.stationNear(s, 4)) { const lp = this.worldAt(s, lat + 2.6, 7.9); heads.push([this.worldAt(s, lat, 7.9), lp]); if (this.q !== 'low' && (Math.round(s / spacing) % 2 === 0)) this.lights.push({ pos: this.worldAt(s, lat + 2.8, 7.6), color: 0xffcf8a, intensity: 30, dist: 28, night: true }); }
    }
    const pim = new THREE.InstancedMesh(pg, M.pole, mtx.length); mtx.forEach((m, i) => pim.setMatrixAt(i, m)); pim.castShadow = true; this.g.add(pim);
    for (const [a, b] of heads) { arms.push(tubeSeg(a, b, 0.04)); }
    const am = new THREE.Mesh(mergeGeometries(arms), M.pole); am.castShadow = true; this.g.add(am);
    const im = new THREE.Mesh(mergeGeometries(ins), M.ins); this.g.add(im);
    // lamba başları
    const hg = []; for (const [, b] of heads) { const g = new THREE.BoxGeometry(0.5, 0.12, 0.28); g.translate(b.x, b.y - 0.06, b.z); hg.push(g); }
    if (hg.length) { const hm = new THREE.Mesh(mergeGeometries(hg), M.lampOff); this.g.add(hm); }
    // kontak telleri: her hat için zigzag polyline (ince çapraz şerit)
    const wires = [];
    for (const trk of [0, 1]) {
      const pts = [];
      for (let s = 0; s <= len; s += 3) { const base = trk ? this.otherOff(s) : 0; const k = ((s - 12) / spacing), i0 = Math.floor(k), t = k - i0; const z0 = (i0 % 2 ? 0.2 : -0.2) * (trk ? -1 : 1), z1 = ((i0 + 1) % 2 ? 0.2 : -0.2) * (trk ? -1 : 1); pts.push(this.worldAt(s, base + z0 + (z1 - z0) * t, H)); }
      wires.push(wireGeo(pts, 0.0065));
      // besleme teli direk tepelerinde (sarkmalı)
    }
    const fpts = []; for (let i = 0; i < this.poleS.length - 1; i++) { const a = this.poleS[i], b = this.poleS[i + 1]; for (let k = 0; k < 6; k++) { const s = a + (b - a) * k / 6, sag = Math.sin(Math.PI * k / 6) * 0.35; fpts.push(this.worldAt(s, this.otherOff(s) / 2, 7.45 - sag)); } }
    if (fpts.length > 2) wires.push(wireGeo(fpts, 0.012));
    const wm = new THREE.Mesh(mergeGeometries(wires), M.wire); this.g.add(wm);
  }
  // ---------- duraklar ----------
  _station(st) {
    const M = this.M, tr = this.track, P = T1C.P_LEN, half = P / 2, g = new THREE.Group(); g.name = 'durak_' + st.name;
    const H = T1C.PL_H, E = T1C.EDGE, W = T1C.PL_W;
    const off = this.otherOff(st.s);
    // peronlar: [lat0 (hat tarafı kenarı), lat1 (arka)], kenar yönleri
    const plats = st.type === 'island' ? [{ a: -E, b: off + E, edges: [-E, off + E], ours: true }] : [{ a: E, b: E + W, edges: [E], ours: true }, { a: off - E, b: off - E - W, edges: [off - E], ours: false }];
    const s0 = st.s - half, s1 = st.s + half, ramp = 5;
    for (const pl of plats) {
      const lo = Math.min(pl.a, pl.b), hi = Math.max(pl.a, pl.b);
      const hAt = s => s < s0 ? H * Math.max(0, 1 - (s0 - s) / ramp) : s > s1 ? H * Math.max(0, 1 - (s - s1) / ramp) : H;
      // üst yüz (rampalar dahil)
      g.add(this._ribbonMesh(s0 - ramp, s1 + ramp, s => [lo + 0.32, hi - 0.32], s => [hAt(s), hAt(s)], M.plat, (s, l0, l1) => [l0 / 3, s / 3, l1 / 3, s / 3]));
      // kenar taşı (coping) + yan yüzler
      for (const e of [lo, hi]) {
        const inner = e === lo ? lo + 0.32 : hi - 0.32;
        g.add(this._ribbonMesh(s0 - ramp, s1 + ramp, s => [e, inner].sort((x, y) => x - y), s => [hAt(s) + 0.004, hAt(s) + 0.004], M.coping));
        g.add(this._ribbonMesh(s0 - ramp, s1 + ramp, s => [e, e], s => [-0.012, hAt(s) + 0.004], M.coping, null, e === hi));
      }
      // hissedilebilir sarı şerit (hat tarafı kenarlarından 0.5 m)
      for (const e of pl.edges) { const sg = e === lo ? 1 : -1; g.add(this._ribbonMesh(s0, s1, s => [e + sg * 0.5, e + sg * 0.9].sort((x, y) => x - y), () => [H + 0.008, H + 0.008], M.tactile, (s, l0, l1) => [0, s / 0.6, 1, s / 0.6])); g.add(this._ribbonMesh(s0, s1, s => [e + sg * 0.33, e + sg * 0.4].sort((x, y) => x - y), () => [H + 0.008, H + 0.008], M.white)); }
      // kanopi
      const cs0 = st.s - 26, cs1 = st.s + 26;
      const rA = st.type === 'island' ? lo - 0.25 : (pl.ours ? lo - 0.2 : lo - 0.5), rB = st.type === 'island' ? hi + 0.25 : (pl.ours ? hi + 0.5 : hi + 0.2);
      const colLat = st.type === 'island' ? (lo + hi) / 2 : (pl.ours ? hi - 0.35 : lo + 0.35);
      const roofY = l => { const t = (l - rA) / (rB - rA); return H + 3.05 + Math.sin(Math.PI * t) * 0.32; };
      // çatı kabuğu (çok şeritli)
      const nl = 8; for (let k = 0; k < nl; k++) { const l0 = rA + (rB - rA) * k / nl, l1 = rA + (rB - rA) * (k + 1) / nl; g.add(this._ribbonMesh(cs0, cs1, () => [l0, l1], () => [roofY(l0), roofY(l1)], M.roof)); }
      // kenar kirişleri + LED şerit
      for (const l of [rA, rB]) { g.add(this._ribbonMesh(cs0, cs1, () => [l, l], () => [roofY(l) - 0.22, roofY(l) + 0.02], M.pole, null, l === rB)); }
      g.add(this._ribbonMesh(cs0, cs1, () => [colLat - 0.06, colLat + 0.06], () => [roofY(colLat) - 0.06, roofY(colLat) - 0.06], M.led));
      // kolonlar + kemer kaburgalar
      for (let s = cs0 + 1; s <= cs1 - 1; s += 6.5) {
        const p = this.worldAt(s, colLat, H), c = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, roofY(colLat) - H, 12), M.steel); c.position.set(p.x, p.y + (roofY(colLat) - H) / 2, p.z); c.castShadow = true; g.add(c);
        const rib = []; for (let k = 0; k <= 10; k++) { const l = rA + (rB - rA) * k / 10; rib.push(this.worldAt(s, l, roofY(l) - 0.05)); } g.add(new THREE.Mesh(wireGeo(rib, 0.04), M.pole));
      }
      // durak adı tabelaları (hat tarafına bakan, kiriş altında)
      for (const e of pl.edges) {
        const lat = e === lo ? rA : rB, face = e === lo ? -1 : 1;
        for (const s of [st.s - 18, st.s, st.s + 18]) g.add(this._sign(CT.stopSign(st.name), s, lat + face * 0.02, roofY(lat) - 0.45, 2.1, 0.39, face));
      }
      // yön tabelası kanopi uçlarında (yaklaşan tramvaya dönük)
      for (const [s, dir] of [[cs0 + 0.5, -1], [cs1 - 0.5, 1]]) { const sg = this._sign(CT.dirSign('Kabataş', 'Bağcılar'), s, colLat, roofY(colLat) - 0.55, 2.4, 0.3, 0, dir); g.add(sg); }
      // PIDS (iki yüzlü, kanopiden asılı)
      for (const s of [st.s - 11, st.s + 11]) { const pd = this._pids(st, s, colLat + (st.type === 'island' ? 0 : (pl.ours ? -0.9 : 0.9)), roofY(colLat) - 0.75); g.add(pd); }
      // banklar (ahşap) + çöp kutusu + reklam panosu
      for (const s of [st.s - 6, st.s + 4]) { const b = this._bench(); const p = this.worldAt(s, colLat + (st.type === 'island' ? 0 : (pl.ours ? -0.3 : 0.3)), H); b.position.copy(p); b.rotation.y = tr.heading(s) + (st.type === 'island' ? 0 : pl.ours ? Math.PI / 2 : -Math.PI / 2) + (st.type === 'island' ? Math.PI / 2 : 0); g.add(b); }
      { const ad = this._adBox((st.name.length * 7) % 6); const p = this.worldAt(st.s + 15, colLat, H); ad.position.copy(p); ad.rotation.y = tr.heading(st.s); g.add(ad); }
      // arka korkuluk (yan peron)
      if (st.type !== 'island') { const bl = pl.ours ? hi - 0.05 : lo + 0.05; g.add(this._railing(s0 + 2, s1 - 2, bl, H)); }
      // giriş: turnikeler + mavi başlık (Kabataş tarafı uç, s0)
      this._entrance(g, st, s0 + 1.2, lo, hi, H);
      // ışıklar (gece)
      for (const s of [st.s - 18, st.s + 8]) this.lights.push({ pos: this.worldAt(s, colLat, roofY(colLat) - 0.4), color: 0xf2f6ff, intensity: 14, dist: 16, night: false, station: true });
    }
    mergeStatic(g, o => o.userData.keep);
    g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    this.g.add(g);
  }
  _ribbonMesh(s0, s1, latF, yF, mat, uvF = null, flip = false) {
    const n = Math.max(1, Math.ceil((s1 - s0) / 2)), pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, { p, r } = this.frame(s), [l0, l1] = latF(s), [y0, y1] = yF(s);
      pos.push(p.x + r.x * l0, p.y + y0, p.z + r.z * l0, p.x + r.x * l1, p.y + y1, p.z + r.z * l1);
      if (uvF) uv.push(...uvF(s, l0, l1)); else uv.push(0, s / 4, Math.abs(l1 - l0) / 4 + Math.abs(y1 - y0) / 4, s / 4);
      if (i) { const v = pos.length / 3 - 4; if (flip) idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); else idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  }
  // tabela: face=±1 yanal yöne bakar; along=±1 ise hat boyunca bakar
  _sign(tex, s, lat, y, w, h, face, along = 0) {
    const g = new THREE.Group(), p = this.worldAt(s, lat, y), hd = this.track.heading(s);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 });
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.06), this.M.pole); g.add(fr);
    const a = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); a.position.z = 0.032; g.add(a);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); b.position.z = -0.032; b.rotation.y = Math.PI; g.add(b);
    for (const sx of [-w * 0.4, w * 0.4]) { const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), this.M.pole); rod.position.set(sx, h / 2 + 0.2, 0); g.add(rod); }
    g.position.copy(p);
    g.rotation.y = along ? hd + (along > 0 ? Math.PI : 0) : hd + (face > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI;
    this.lampMats.push(mat); mat.userData.signGlow = true;
    return g;
  }
  _pids(st, s, lat, y) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex });
    const g = new THREE.Group(); g.userData.keep = true;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.48, 0.14), this.M.dark); g.add(box);
    for (const z of [0.072, -0.072]) { const sc = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.375), mat); sc.position.z = z; if (z < 0) sc.rotation.y = Math.PI; g.add(sc); }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), this.M.pole); rod.position.y = 0.52; g.add(rod);
    g.position.copy(this.worldAt(s, lat, y)); g.rotation.y = this.track.heading(s);
    this.pids.push({ c, tex, st, t0: Math.random() * 120 });
    return g;
  }
  _bench() {
    const g = new THREE.Group(), M = this.M;
    for (let k = 0; k < 4; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.03, 0.09), M.wood); sl.position.set(0, 0.45, -0.18 + k * 0.11); g.add(sl); }
    for (let k = 0; k < 3; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.03), M.wood); sl.position.set(0, 0.62 + k * 0.12, -0.24); sl.rotation.x = -0.12; g.add(sl); }
    for (const sx of [-0.75, 0.75]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.45), M.fence); lg.position.set(sx, 0.22, -0.05); g.add(lg); const bk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), M.fence); bk.position.set(sx, 0.7, -0.26); g.add(bk); }
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.75, 12), M.steel); bin.position.set(1.25, 0.37, 0); g.add(bin);
    return g;
  }
  _adBox(i) {
    const g = new THREE.Group(), tex = T.adPanel(i);
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.3 });
    const box = new THREE.Mesh(roundedBox(1.3, 1.9, 0.22, 0.03), this.M.steel); box.position.y = 1.15; g.add(box);
    for (const z of [0.112, -0.112]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.74), mat); p.position.set(0, 1.15, z); if (z < 0) p.rotation.y = Math.PI; g.add(p); }
    return g;
  }
  _railing(s0, s1, lat, H) {
    const pts = [], g = new THREE.Group();
    const top = [], mid = [], bot = [];
    for (let s = s0; s <= s1; s += 3) { top.push(this.worldAt(s, lat, H + 1.05)); mid.push(this.worldAt(s, lat, H + 0.55)); bot.push(this.worldAt(s, lat, H + 0.12)); }
    const geos = [wireGeo(top, 0.03), wireGeo(mid, 0.015), wireGeo(bot, 0.02)];
    for (let s = s0; s <= s1; s += 0.14) { const a = this.worldAt(s, lat, H + 0.12), b = this.worldAt(s, lat, H + 1.05); geos.push(tubeSeg(a, b, 0.009, 3)); }
    for (let s = s0; s <= s1; s += 3) { const a = this.worldAt(s, lat, H), b = this.worldAt(s, lat, H + 1.1); geos.push(tubeSeg(a, b, 0.03, 6)); const k = this.worldAt(s, lat, H + 1.13); const ball = new THREE.SphereGeometry(0.045, 6, 4); ball.translate(k.x, k.y, k.z); geos.push(ball.toNonIndexed()); }
    const m = new THREE.Mesh(mergeGeometries(geos.map(x => x.index ? x.toNonIndexed() : x)), this.M.fence); return m;
  }
  _entrance(g, st, s, lo, hi, H) {
    const M = this.M, w = hi - lo, c = (lo + hi) / 2, hd = this.track.heading(s);
    // başlık kutusu iki direk üstünde
    const head = new THREE.Group();
    const bx = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.62, 0.22), M.blue); head.add(bx);
    const tex = CT.entranceSign(st.name), sm = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, roughness: 0.4 }); this.lampMats.push(sm); sm.userData.signGlow = true;
    for (const z of [0.115, -0.115]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.1, 0.56), sm); p.position.z = z; if (z < 0) p.rotation.y = Math.PI; head.add(p); }
    for (const sx of [-w / 2, w / 2]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 10), M.steel); pl.position.set(sx, -1.45, 0); head.add(pl); }
    head.position.copy(this.worldAt(s - 0.6, c, H + 2.95)); head.rotation.y = hd; g.add(head);
    // turnikeler (paslanmaz kabin + cam kanat), kart okuyucu
    const n = Math.max(2, Math.floor(w / 0.85));
    for (let i = 0; i <= n; i++) {
      const lat = lo + 0.2 + (w - 0.4) * i / n, p = this.worldAt(s, lat, H);
      const cab = new THREE.Mesh(roundedBox(0.22, 1.0, 0.9, 0.03), M.steel); cab.position.set(p.x, p.y + 0.5, p.z); cab.rotation.y = hd; g.add(cab);
      const rd = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.2), new THREE.MeshBasicMaterial({ color: 0x2a6fd0 })); rd.position.set(p.x, p.y + 1.011, p.z); rd.rotation.y = hd; g.add(rd);
      if (i < n) { const fl = new THREE.Mesh(new THREE.BoxGeometry((w - 0.4) / n - 0.3, 0.55, 0.012), new THREE.MeshStandardMaterial({ color: 0x9fc4d6, transparent: true, opacity: 0.45, roughness: 0.05 })); const q = this.worldAt(s, lat + (w - 0.4) / n / 2, H + 0.72); fl.position.copy(q); fl.rotation.y = hd + Math.PI / 2; g.add(fl); }
    }
  }
  // ---------- çit, lamba, direk ----------
  _furniture() {
    const tr = this.track, M = this.M, len = tr.len;
    const gaps = []; for (const x of tr.d.roadX || []) gaps.push([x.s - 9, x.s + 9]); for (const x of tr.d.xings || []) gaps.push([x.s - 3, x.s + 3]);
    for (const st of tr.stations) gaps.push([st.s - T1C.P_LEN / 2 - 10, st.s + T1C.P_LEN / 2 + 10]);
    if (this.bridge) gaps.push([this.bridge[0] - 4, this.bridge[1] + 4]);
    const free = s => !gaps.some(([a, b]) => s > a && s < b);
    // çit paneli (2 m): üst/alt lama + dikmeler + süs
    const fg = []; const top = new THREE.BoxGeometry(2.0, 0.04, 0.03); top.translate(0, 0.95, 0); fg.push(top); const b2 = top.clone(); b2.translate(0, -0.8, 0); fg.push(b2);
    const post = new THREE.BoxGeometry(0.06, 1.1, 0.06); post.translate(-1.0, 0.55, 0); fg.push(post);
    const fenceG = mergeGeometries(fg.map(x => x.index ? x.toNonIndexed() : x));
    // dikmeler: alfa dokulu tek panel (sivri uçlu çubuklar)
    const barTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const q = c.getContext('2d'); q.clearRect(0, 0, 512, 128); q.fillStyle = '#fff';
      for (let k = 0; k < 16; k++) { const x = 16 + k * 32; q.fillRect(x - 2, 10, 4, 118); q.beginPath(); q.moveTo(x - 5, 12); q.lineTo(x, 0); q.lineTo(x + 5, 12); q.closePath(); q.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
    const barG = new THREE.PlaneGeometry(2.0, 0.9); barG.translate(0, 0.55, 0);
    const barM = new THREE.MeshStandardMaterial({ color: M.fence.color, roughness: M.fence.roughness, metalness: M.fence.metalness, map: barTex, alphaTest: 0.5, side: THREE.DoubleSide });
    const fm = [];
    for (const side of [1, -1]) for (let s = 4; s < len - 2; s += 2.0) {
      if (!free(s)) continue;
      const lat = side > 0 ? 2.55 : this.otherOff(s) - 2.55, p = this.worldAt(s + 1, lat, 0.05);
      fm.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr.heading(s + 1) + Math.PI / 2), new THREE.Vector3(1, 1, 1)));
    }
    // 250 m'lik parçalar (görüş/gölge ayıklaması için)
    for (let k0 = 0; k0 < fm.length; k0 += 120) { const part = fm.slice(k0, k0 + 120);
      const fim = new THREE.InstancedMesh(fenceG, M.fence, part.length), bim = new THREE.InstancedMesh(barG, barM, part.length);
      part.forEach((m, i) => { fim.setMatrixAt(i, m); bim.setMatrixAt(i, m); }); fim.computeBoundingSphere(); bim.computeBoundingSphere(); fim.castShadow = bim.castShadow = true; this.g.add(fim); this.g.add(bim); }
    // süslü çift başlı sokak lambası (sağ kaldırım, Tophane fotoğrafı)
    const lg = [];
    const lp = new THREE.CylinderGeometry(0.07, 0.12, 4.6, 10); lp.translate(0, 2.3, 0); lg.push(lp);
    const lb = new THREE.CylinderGeometry(0.16, 0.2, 0.5, 10); lb.translate(0, 0.25, 0); lg.push(lb);
    for (const sx of [-0.55, 0.55]) { const arm = new THREE.TorusGeometry(0.3, 0.025, 6, 12, Math.PI); arm.rotateZ(sx > 0 ? 0 : Math.PI); arm.rotateY(0); arm.translate(sx * 0.45, 4.35, 0); lg.push(arm.toNonIndexed()); const cap = new THREE.ConeGeometry(0.2, 0.2, 8); cap.translate(sx * 1.0, 4.45, 0); lg.push(cap.toNonIndexed()); }
    const lampG = mergeGeometries(lg.map(x => x.index ? x.toNonIndexed() : x));
    const globeG = mergeGeometries([-0.55, 0.55].map(sx => { const g = new THREE.CylinderGeometry(0.13, 0.09, 0.38, 8); g.translate(sx * 1.0, 4.17, 0); return g.toNonIndexed(); }));
    const lm = [];
    for (let s = 20; s < len - 10; s += 34) { if (!free(s) || this.bridgeAt(s, 10)) continue; const p = this.worldAt(s, 4.6, 0.12); lm.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), tr.heading(s)), new THREE.Vector3(1, 1, 1))); if ((lm.length % 2) === 0) this.lights.push({ pos: this.worldAt(s, 4.6, 4.3), color: 0xffd39a, intensity: 18, dist: 20, night: true }); }
    const li = new THREE.InstancedMesh(lampG, M.fence, lm.length), gi = new THREE.InstancedMesh(globeG, M.lampOff, lm.length);
    lm.forEach((m, i) => { li.setMatrixAt(i, m); gi.setMatrixAt(i, m); }); li.castShadow = true; this.g.add(li); this.g.add(gi);
    // bollardlar (yaya geçitlerinde)
    const bg = new THREE.CylinderGeometry(0.06, 0.07, 0.8, 8); bg.translate(0, 0.4, 0); const bm = [];
    for (const x of tr.d.xings || []) for (const lat of [2.7, this.otherOff(x.s) - 2.7]) for (const d of [-2.5, 2.5]) { const p = this.worldAt(x.s + d, lat, 0.05); bm.push(new THREE.Matrix4().setPosition(p)); }
    if (bm.length) { const bi = new THREE.InstancedMesh(bg, M.fence, bm.length); bm.forEach((m, i) => bi.setMatrixAt(i, m)); this.g.add(bi); }
    // yaya geçidi çizgileri (zebra) hat üzerinde
    const zg = [];
    for (const x of tr.d.xings || []) for (let k = -2; k <= 2; k += 0.8) { const g = this._ribbonGeo(x.s + k - 0.25, x.s + k + 0.25, this.otherOff(x.s) - 2.2, 2.2, 0.003); zg.push(g); }
    if (zg.length) this.g.add(new THREE.Mesh(mergeGeometries(zg), Object.assign(M.white.clone(), { polygonOffset: true, polygonOffsetFactor: -2 })));
  }
  _ribbonGeo(s0, s1, l0, l1, y) {
    const pos = [], idx = [];
    for (const s of [s0, s1]) { const a = this.worldAt(s, l0, y), b = this.worldAt(s, l1, y); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    idx.push(0, 1, 2, 1, 3, 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // ---------- sinyaller (tramvay: yatay çizgi DUR, dikey çizgi GEÇ) + araç trafik ışıkları ----------
  _signals() {
    const tr = this.track, M = this.M;
    for (const x of tr.d.roadX || []) {
      const s = x.s - 9, g = new THREE.Group(); g.userData.keep = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.2, 8), M.pole); pole.position.y = 1.6; g.add(pole);
      const head = new THREE.Mesh(roundedBox(0.34, 0.62, 0.16, 0.03), M.dark); head.position.set(0, 2.95, 0); g.add(head);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.18), M.dark); hood.position.set(0, 3.27, 0.06); g.add(hood);
      const bg1 = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), M.lensOff); bg1.position.set(0, 3.1, 0.082); g.add(bg1);
      const bg2 = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), M.lensOff); bg2.position.set(0, 2.8, 0.082); g.add(bg2);
      const hBar = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.045), M.sigOff.clone()); hBar.position.set(0, 3.1, 0.085); g.add(hBar);
      const vBar = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.2), M.sigOff.clone()); vBar.position.set(0, 2.8, 0.085); g.add(vBar);
      // A (dikkat) üçgen lambası
      const p = this.worldAt(s, 2.05, 0.05); g.position.copy(p); g.rotation.y = tr.heading(s) + Math.PI;
      this.g.add(g);
      // araç ışıkları: geçidin iki yanında, yola bakan
      const carHeads = [];
      for (const sd of [1, -1]) {
        const cg = new THREE.Group(); const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 3.4, 8), M.pole); cp.position.y = 1.7; cg.add(cp);
        const ch = new THREE.Mesh(roundedBox(0.3, 0.86, 0.22, 0.03), M.dark); ch.position.y = 3.2; cg.add(ch);
        const lens = [['red', 3.47], ['amber', 3.2], ['green', 2.93]].map(([c, y]) => { const l = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), M.lensOff); l.position.set(0, y, 0.112); cg.add(l); const l2 = l.clone(); l2.position.z = -0.112; l2.rotation.y = Math.PI; cg.add(l2); return [c, l, l2]; });
        const q = this.worldAt(x.s + sd * 6, sd > 0 ? 3.2 : this.otherOff(x.s) - 3.2, 0.05); cg.position.copy(q); cg.rotation.y = tr.heading(x.s) + Math.PI / 2;
        this.g.add(cg); carHeads.push(lens);
      }
      this.signals.push({ s: x.s, at: s, kind: 'cross', x, hBar, vBar, carHeads, state: 'stop', car: 'green' });
    }
  }
  setSignal(sig, tram, car) {
    if (sig.state !== tram) { sig.state = tram; sig.hBar.material = tram === 'stop' ? this.M.sigOn : this.M.sigOff; sig.vBar.material = tram === 'go' ? this.M.sigOn : this.M.sigOff; }
    if (sig.car !== car) { sig.car = car; for (const lens of sig.carHeads) for (const [c, l, l2] of lens) { const on = c === car; l.material = on ? this.M[c] : this.M.lensOff; l2.material = l.material; } }
  }
  // ---------- hız levhaları ----------
  _speedSigns() {
    const tr = this.track, len = tr.len; let prev = null;
    const placed = [];
    for (let s = 0; s < len; s += 2) {
      const l = this.limitAt(s);
      if (l !== prev) {
        // düşüşte levha düşüşün 20 m önüne, artışta noktaya
        const at = prev != null && l < prev ? s - 20 : s;
        if (!placed.length || at - placed[placed.length - 1] > 25) {
          const g = new THREE.Group(), tex = CT.speedSign(l), m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), this.M.pole); pole.position.y = 1.2; g.add(pole);
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), m); pl.position.set(0, 2.25, 0.03); g.add(pl);
          const bk = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), this.M.pole); bk.position.set(0, 2.25, 0.02); bk.rotation.y = Math.PI; g.add(bk);
          const p = this.worldAt(Math.max(1, at), 2.35, 0.05); g.position.copy(p); g.rotation.y = tr.heading(at) + Math.PI;
          this.g.add(g); placed.push(at);
        }
        prev = l;
      }
    }
  }
  _bufferStops() {
    const M = this.M, tr = this.track;
    for (const [s, dir] of [[tr.d.buffer || 6, -1], [tr.len - 4, 1]]) {
      const g = new THREE.Group();
      const blk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.8), M.dark); blk.position.y = 0.45; g.add(blk);
      for (let k = 0; k < 6; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.05), k % 2 ? M.buffer : M.bufferW); st.position.set(-1.0 + k * 0.4, 0.75, 0.43 * (dir < 0 ? 1 : -1)); g.add(st); }
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M.red); lamp.position.set(0, 1.0, 0); g.add(lamp);
      g.position.copy(this.worldAt(s, 0, 0)); g.rotation.y = tr.heading(s); this.g.add(g);
    }
  }
  // ---------- çalışma zamanı ----------
  update(sCam, camPos) { }
  updateDynamic(game, dt) {
    const night = game.sky ? game.sky.nightK : 0;
    this.M.lampOff.emissiveIntensity = night * 2.2;
    for (const m of this.lampMats) if (m.userData.signGlow) m.emissiveIntensity = 0.2 + night * 0.7;
    this.M.roof.emissiveIntensity = 0.06 + night * 0.35;
    lightLandmarks(night); setBridgeNight(night);
    // PIDS (5 sn'de bir)
    this._pT = (this._pT || 0) - dt; if (this._pT > 0) return; this._pT = 5;
    for (const p of this.pids) {
      const g = p.c.getContext('2d'); g.fillStyle = '#05080c'; g.fillRect(0, 0, 512, 160);
      g.fillStyle = '#ffb21a'; g.font = 'bold 34px Consolas, monospace'; g.textBaseline = 'middle';
      const t = game.clock + p.t0, m1 = Math.max(1, Math.round(((Math.floor(t / 300) + 1) * 300 - t) / 60)), m2 = m1 + 5;
      g.textAlign = 'left'; g.fillText('T1 Bağcılar', 18, 40); g.textAlign = 'right'; g.fillText(m1 + ' dk', 494, 40);
      g.textAlign = 'left'; g.fillText('T1 Bağcılar', 18, 92); g.textAlign = 'right'; g.fillText(m2 + ' dk', 494, 92);
      g.fillStyle = '#8fd0ff'; g.font = '24px Consolas, monospace'; g.textAlign = 'left'; g.fillText(p.st.name.toLocaleUpperCase('tr') + '  ' + game.timeStr().slice(0, 5), 18, 138);
      p.tex.needsUpdate = true;
    }
  }
}
// ---------- geometri yardımcıları ----------
function tubeSeg(a, b, r, rad = 6) {
  const d = b.clone().sub(a), L = d.length(); const g = new THREE.CylinderGeometry(r, r, L, rad, 1, true);
  g.translate(0, L / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.applyQuaternion(q); g.translate(a.x, a.y, a.z);
  return g.toNonIndexed();
}
function wireGeo(pts, r) { // çapraz iki şerit (ucuz tel)
  const pos = [];
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], d = b.clone().sub(a).normalize(), s = new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(r), u = new THREE.Vector3(0, r, 0);
    for (const o of [s, u]) pos.push(a.x - o.x, a.y - o.y, a.z - o.z, b.x - o.x, b.y - o.y, b.z - o.z, b.x + o.x, b.y + o.y, b.z + o.z, a.x - o.x, a.y - o.y, a.z - o.z, b.x + o.x, b.y + o.y, b.z + o.z, a.x + o.x, a.y + o.y, a.z + o.z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}
export { tubeSeg, wireGeo };
