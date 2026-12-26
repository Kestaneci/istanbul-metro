// T1 şehri: arazi (EU-DEM + kıyı), deniz, yollar (asfalt / Arnavut kaldırımı / yaya), parklar, iskeleler,
// OSM binaları (İstanbul cephe atlası, dükkân katı, gece pencere ışıkları, çatı eşyaları), ağaçlar, uzak silüet (Anadolu yakası).
import * as THREE from 'three';
import * as CT from './ctex.js';
import * as T from '../tex.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const CHUNK = 400;
const BLD = new Set(['wall', 'parapet', 'roof', 'tile', 'stone', 'lead', 'win', 'glass', 'shop', 'awning']); // uzakta gizlenen bina katmanları

// ---------- yükseklik ızgarası ----------
export class HeightGrid {
  constructor(g) {
    this.x0 = g.x0; this.z0 = g.z0; this.dx = g.dx; this.nx = g.nx; this.nz = g.nz;
    const bin = atob(g.h), n = bin.length / 2, a = new Int16Array(n);
    for (let i = 0; i < n; i++) a[i] = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    this.h = new Float32Array(n); for (let i = 0; i < n; i++) this.h[i] = a[i] / 10;
  }
  at(x, z) {
    const fx = Math.max(0, Math.min(this.nx - 1.001, (x - this.x0) / this.dx)), fz = Math.max(0, Math.min(this.nz - 1.001, (z - this.z0) / this.dx));
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, n = this.nx, h = this.h;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }
}

// hat yakınlık sorgusu (ızgara karma): en yakın hat noktası → s, yanal (sağ +)
export class TrackIndex {
  constructor(track) {
    this.t = track; this.cell = 24; this.map = new Map();
    const n = track.pts.length;
    for (let i = 0; i < n; i++) { const [x, z] = track.pts[i]; const k = this._k(x, z); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(i); }
  }
  _k(x, z) { return Math.floor(x / this.cell) + ',' + Math.floor(z / this.cell); }
  near(x, z, maxD = 60) {
    const c = this.cell, r = Math.ceil(maxD / c), cx = Math.floor(x / c), cz = Math.floor(z / c);
    let best = maxD * maxD, bi = -1; const P = this.t.pts;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const L = this.map.get((cx + a) + ',' + (cz + b)); if (!L) continue; for (const i of L) { const dx = P[i][0] - x, dz = P[i][1] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } } }
    if (bi < 0) return null;
    const i = Math.min(bi, P.length - 2), a = P[i], b2 = P[i + 1], tx = b2[0] - a[0], tz = b2[1] - a[1], L = Math.hypot(tx, tz) || 1;
    const lat = ((x - a[0]) * (-tz) + (z - a[1]) * tx) / L; // sağ + (x doğu z güney: sağ = (-tz, tx))
    const lon = ((x - a[0]) * tx + (z - a[1]) * tz) / L;
    return { d: Math.sqrt(best), i: bi, s: i * this.t.step + lon, lat };
  }
}

// yatay şerit/alan geometrisi yukarı baksın (sarım ters ise çevir)
function faceUp(g) {
  const p = g.attributes.position, ix = g.index; let ny = 0;
  const tri = (a, b, c) => { const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b) - ax, bz = p.getZ(b) - az, cx = p.getX(c) - ax, cz = p.getZ(c) - az; return bz * cx - bx * cz; };
  const n = ix ? ix.count : p.count;
  for (let i = 0; i < n; i += 3) ny += ix ? tri(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)) : tri(i, i + 1, i + 2);
  if (ny >= 0) return g;
  if (ix) { const a = ix.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } ix.needsUpdate = true; }
  else for (const k of Object.keys(g.attributes)) { const at = g.attributes[k], sz = at.itemSize, a = at.array; for (let i = 0; i < at.count; i += 3) for (let c = 0; c < sz; c++) { const t = a[(i + 1) * sz + c]; a[(i + 1) * sz + c] = a[(i + 2) * sz + c]; a[(i + 2) * sz + c] = t; } }
  g.computeVertexNormals(); return g;
}
function pip(x, z, r) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1]; if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c; } return c; }

export class City {
  constructor(scene, data, track, world, opts = {}) {
    this.scene = scene; this.d = data; this.track = track; this.world = world; this.q = opts.quality || 'high'; this.farD = this.q === 'low' ? 1100 : this.q === 'mid' ? 1700 : 1e9;
    this.H = new HeightGrid(data.grid); this.TI = world.TI;
    this.group = new THREE.Group(); this.group.name = 'city'; scene.add(this.group);
    this.chunks = new Map();
    this._mats();
    this._terrain();
    this._water();
    this._areas();
    this._roads();
    this._buildings();
    this._trees();
    this._far();
    for (const c of this.chunks.values()) this._finishChunk(c);
  }
  hAt(x, z) { return this.H.at(x, z); }
  _chunk(x, z) {
    const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
    if (!this.chunks.has(k)) this.chunks.set(k, { k, cx: (Math.floor(x / CHUNK) + 0.5) * CHUNK, cz: (Math.floor(z / CHUNK) + 0.5) * CHUNK, geos: new Map() });
    return this.chunks.get(k);
  }
  _add(x, z, matKey, geo) { const c = this._chunk(x, z); if (!c.geos.has(matKey)) c.geos.set(matKey, []); c.geos.get(matKey).push(geo); }
  _finishChunk(c) {
    const g = new THREE.Group(); g.name = 'chunk' + c.k;
    for (let [key, geos] of c.geos) {
      if (geos.some(x => !x.index) && geos.some(x => x.index)) geos = geos.map(x => x.index ? x.toNonIndexed() : x);
      const names = Object.keys(geos[0].attributes).filter(n => geos.every(x => x.attributes[n]));
      for (const x of geos) { for (const n of Object.keys(x.attributes)) if (!names.includes(n)) x.deleteAttribute(n); x.morphAttributes = {}; }
      const mg = mergeGeometries(geos, false); if (!mg) { console.warn('birleşme hatası', key, geos.length); continue; }
      mg.computeBoundingSphere();
      const m = new THREE.Mesh(mg, this.M[key]); m.userData.key = key;
      m.castShadow = m.userData.cs = ['wall', 'roof', 'tile', 'stone', 'parapet'].includes(key); m.receiveShadow = true;
      if (this.M[key].userData.ro) m.renderOrder = this.M[key].userData.ro;
      g.add(m);
    }
    this.group.add(g); c.g = g;
  }
  // ---------- malzemeler ----------
  _mats() {
    const std = o => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
    const tex = (t, r) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; if (r) c.repeat.set(r, r); return c; };
    const off = (m, f, ro) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f; m.userData.ro = ro; return m; };
    const atlas = CT.facadeAtlas();
    this.nightU = { value: 0 };
    const wall = std({ roughness: 0.82, vertexColors: true });
    wall.onBeforeCompile = sh => {
      sh.uniforms.atlas = { value: atlas }; sh.uniforms.amask = { value: atlas.userData.mask }; sh.uniforms.nightK = this.nightU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec2 aCell; varying vec2 vUvW; varying vec2 vCell;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvW = aUv; vCell = aCell;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D atlas; uniform sampler2D amask; uniform float nightK; varying vec2 vUvW; varying vec2 vCell;\nfloat h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
        .replace('#include <map_fragment>', `vec2 fu = fract(vUvW); vec2 auv = (vec2(vCell.x, 7.0 - vCell.y) + fu * 0.996 + 0.002) / 8.0; vec2 gx = dFdx(vUvW) / 8.0, gy = dFdy(vUvW) / 8.0;
          vec4 tcol = textureGrad(atlas, auv, gx, gy); diffuseColor.rgb *= tcol.rgb; float wmask = textureGrad(amask, auv, gx, gy).r;`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, wmask * 0.85);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float lit = step(h21(floor(vUvW) + vCell * 17.0), 0.42 + 0.18 * nightK) * nightK; vec3 wc = mix(vec3(1.0, 0.78, 0.45), vec3(0.85, 0.9, 1.0), step(0.75, h21(floor(vUvW).yx + 3.1)));
          totalEmissiveRadiance += wc * wmask * lit * 1.4;`);
    };
    wall.customProgramCacheKey = () => 'facadeAtlas';
    this.M = {
      wall,
      parapet: std({ color: 0xd8cfc0, roughness: 0.9, vertexColors: true }),
      roof: std({ map: tex(CT.roofTex(), 1), roughness: 0.95 }),
      tile: std({ map: tex(CT.tileRoof(), 1), roughness: 0.8 }),
      stone: std({ map: tex(CT.stone(), 1), roughness: 0.9 }),
      lead: std({ map: tex(CT.lead(), 1), color: 0xb8c2c6, roughness: 0.45, metalness: 0.55 }),
      terrain: std({ map: tex(CT.paving('#a8a299', 6, 17), 1), roughness: 0.95, vertexColors: true }),
      asphalt: off(std({ map: tex(CT.asphalt(), 1), roughness: 0.9 }), -2, 1),
      cobble: off(std({ map: tex(CT.cobble(), 1), roughness: 0.92 }), -2, 1),
      walk: off(std({ map: tex(CT.paving('#bdb6aa', 8, 5), 1), roughness: 0.9 }), -3, 2),
      curb: std({ color: 0xb9b8b2, roughness: 0.8 }),
      mark: off(std({ color: 0xe9e9e4, roughness: 0.6 }), -4, 3),
      markY: off(std({ color: 0xe8b62a, roughness: 0.6 }), -4, 3),
      grass: off(std({ map: tex(CT.grass(), 1), roughness: 1 }), -3, 2),
      plaza: off(std({ map: tex(CT.paving('#c9c0b0', 6, 9), 1), roughness: 0.88 }), -1, 1),
      pier: std({ color: 0x9b968c, map: tex(CT.paving('#aaa49a', 4, 2), 1), roughness: 0.9 }),
      pierSide: std({ color: 0x5c5a55, roughness: 0.9 }),
      trunk: std({ color: 0x6b5a48, roughness: 0.95 }),
      leaves: std({ color: 0xffffff, roughness: 0.9, vertexColors: true }),
      far: std({ color: 0xffffff, roughness: 0.95, vertexColors: true }),
      clutter: std({ color: 0xffffff, roughness: 0.7, metalness: 0.2, vertexColors: true }),
    };
    // gece: uzak binaların pencere noktaları
    const fw = this.M.far; fw.onBeforeCompile = sh => {
      sh.uniforms.nightK = this.nightU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float nightK; varying vec3 vWp; float h31(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 cw = floor(vWp / vec3(3.2, 3.3, 3.2)); float w = step(0.62, h31(cw)) * step(0.25, fract(vWp.y / 3.3)) * step(fract(vWp.y / 3.3), 0.8);
          totalEmissiveRadiance += vec3(1.0, 0.8, 0.5) * w * nightK * 0.9;`);
    };
    fw.customProgramCacheKey = () => 'farWin';
  }
  // ---------- arazi ----------
  _terrain() {
    const H = this.H, step = this.q === 'low' ? 2 : 1, n = Math.ceil(CHUNK / H.dx / step);
    const col = new THREE.Color();
    for (let cz = Math.floor(H.z0 / CHUNK); cz * CHUNK < H.z0 + H.nz * H.dx; cz++) for (let cx = Math.floor(H.x0 / CHUNK); cx * CHUNK < H.x0 + H.nx * H.dx; cx++) {
      const X0 = Math.max(H.x0, cx * CHUNK), Z0 = Math.max(H.z0, cz * CHUNK), X1 = Math.min(H.x0 + (H.nx - 1) * H.dx, (cx + 1) * CHUNK), Z1 = Math.min(H.z0 + (H.nz - 1) * H.dx, (cz + 1) * CHUNK);
      if (X1 <= X0 || Z1 <= Z0) continue;
      const nx = Math.max(1, Math.round((X1 - X0) / (H.dx * step))), nz = Math.max(1, Math.round((Z1 - Z0) / (H.dx * step)));
      let any = false;
      const pos = [], uv = [], cl = [], idx = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = X0 + (X1 - X0) * i / nx, z = Z0 + (Z1 - Z0) * j / nz, y = H.at(x, z);
        if (y > -0.5) any = true;
        pos.push(x, y, z); uv.push(x / 9, z / 9);
        const k = Math.max(0, Math.min(1, (y - 2) / 70));
        col.setRGB(0.86 + 0.1 * k, 0.86 + 0.08 * k, 0.84 + 0.04 * k);
        if (y < 0.3) col.setRGB(0.55, 0.5, 0.42); // kıyı taşları
        cl.push(col.r, col.g, col.b);
      }
      if (!any) continue;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
      this._add((X0 + X1) / 2, (Z0 + Z1) / 2, 'terrain', g);
    }
    // rıhtım duvarı: kıyı çizgisi boyunca dikey taş duvar (0 → 1.8 m)
    const geos = [];
    for (const r of this.d.coast) {
      const pts = []; for (let i = 0; i < r.length; i += 2) pts.push([r[i], r[i + 1]]);
      const pos = [], idx = [], uv = [];
      let acc = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i]; if (i) acc += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
        const top = Math.max(0.6, H.at(x, z)) ; pos.push(x, -1.5, z, x, Math.min(top, 3.2), z); uv.push(acc / 6, 0, acc / 6, 0.6);
        if (i) { const b = pos.length / 3 - 4; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
      }
      if (pos.length < 12) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      geos.push(g);
    }
    if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: CT.stone('#8f8a80', 61), roughness: 0.95, side: THREE.DoubleSide })); m.receiveShadow = true; this.group.add(m); }
  }
  // ---------- deniz ----------
  _water() {
    const nt = CT.waterNormal(); nt.repeat.set(220, 220);
    const m = new THREE.MeshPhysicalMaterial({ color: 0x0f3a4c, roughness: 0.06, metalness: 0.0, normalMap: nt, normalScale: new THREE.Vector2(0.55, 0.55), clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 1.25 });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), m); w.rotation.x = -Math.PI / 2; w.position.set(0, 0, 1500); w.receiveShadow = true; w.renderOrder = 0;
    this.scene.add(w); this.water = w; this.waterMat = m;
    // ikinci dalga katmanı (çapraz akış) – aynı dokunun farklı ölçeği
    const nt2 = nt.clone(); nt2.needsUpdate = true; nt2.repeat.set(57, 57); m.clearcoatNormalMap = nt2; m.clearcoatNormalScale = new THREE.Vector2(0.35, 0.35);
    this._wt = 0;
  }
  updateWater(dt, wx) {
    this._wt += dt; const m = this.waterMat; if (!m) return;
    m.normalMap.offset.set(this._wt * 0.0011, this._wt * 0.0006); m.clearcoatNormalMap.offset.set(-this._wt * 0.0009, this._wt * 0.0012);
    const rough = wx === 'rain' ? 0.22 : wx === 'snow' ? 0.18 : 0.06; m.roughness += (rough - m.roughness) * 0.02;
  }
  // ---------- alanlar (park, meydan, iskele, köprü) ----------
  _areas() {
    for (const a of this.d.areas) {
      const r = a.r; if (r.length < 6) continue;
      if (a.k === 'park' || a.k === 'plaza') this._drape(r, a.k === 'park' ? 'grass' : 'plaza', a.k === 'park' ? 0.06 : 0.05);
      else if (a.k === 'pier') this._pier(r);
      else if (a.k === 'water') this._drape(r, 'plaza', 0.05);
    }
  }
  _drape(r, key, off) {
    const pts = []; for (let i = 0; i < r.length; i += 2) pts.push(new THREE.Vector2(r[i], r[i + 1]));
    if (THREE.ShapeUtils.area(pts) < 0) pts.reverse();
    let tris; try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { return; }
    // büyük üçgenleri böl, araziye otur
    const pos = [], uv = [];
    const push = (a, b, c, depth) => {
      const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      if (L > 14 && depth < 5) { const ab = a.clone().add(b).multiplyScalar(0.5), bc = b.clone().add(c).multiplyScalar(0.5), ca = c.clone().add(a).multiplyScalar(0.5); push(a, ab, ca, depth + 1); push(ab, b, bc, depth + 1); push(ca, bc, c, depth + 1); push(ab, bc, ca, depth + 1); return; }
      for (const p of [a, c, b]) { const n = this.TI.near(p.x, p.y, 30); let y = this.hAt(p.x, p.y) + off; if (n && n.d < 8) y = Math.min(y, this.track.y[Math.min(n.i, this.track.y.length - 1)] - 0.03); pos.push(p.x, y, p.y); uv.push(p.x / 4, p.y / 4); }
    };
    for (const [i, j, k] of tris) push(pts[i], pts[j], pts[k], 0);
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); faceUp(g);
    this._add(pts[0].x, pts[0].y, key, g);
  }
  _pier(r) {
    const pts = []; for (let i = 0; i < r.length; i += 2) pts.push(new THREE.Vector2(r[i], r[i + 1]));
    if (THREE.ShapeUtils.area(pts) < 0) pts.reverse();
    const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 2.4, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, -0.9, 0);
    // UV dünya ölçeği
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4, p.getZ(i) / 4);
    this._add(pts[0].x, pts[0].y, 'pier', g);
  }
  // ---------- yollar ----------
  _roads() {
    const TI = this.TI, tr = this.track, W = this.world;
    const cls = { primary: 'asphalt', primary_link: 'asphalt', secondary: 'asphalt', secondary_link: 'asphalt', tertiary: 'asphalt', tertiary_link: 'asphalt', busway: 'asphalt', unclassified: 'asphalt', service: 'asphalt', residential: 'cobble', living_street: 'cobble', pedestrian: 'plaza', footway: 'walk', steps: 'walk', path: 'walk', cycleway: 'walk' };
    const lift = { asphalt: 0.05, cobble: 0.05, plaza: 0.06, walk: 0.1 };
    this.lanes = []; // trafik için şerit yolları
    for (const rd of this.d.roads) {
      const key = cls[rd.c] || 'asphalt';
      const P = []; for (let i = 0; i < rd.p.length; i += 2) P.push([rd.p[i], rd.p[i + 1]]);
      // yeniden örnekle (6 m)
      const S = []; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 6)); for (let k = 0; k < n; k++) S.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
      S.push(P[P.length - 1]);
      if (S.length < 2) continue;
      const w = rd.w / 2;
      // her nokta: hat koridorunda mı? köprü mü?
      const info = S.map(([x, z]) => { const n = TI.near(x, z, 40); let y = this.hAt(x, z), inCor = false;
        if (n) { const ty = tr.y[Math.min(n.i, tr.y.length - 1)], off = W.otherOff(n.s); if (n.lat > off - 2.6 && n.lat < 2.6) inCor = true; if (rd.b || n.d < 16) y = rd.b ? ty - 0.02 : Math.min(y, ty - 0.02) + (n.d < 16 ? 0 : 0); }
        return { y: y + lift[key], inCor, n }; });
      const pos = [], uv = [], idx = [];
      let acc = 0;
      for (let i = 0; i < S.length; i++) {
        const [x, z] = S[i], a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)];
        let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
        const rx = -tz, rz = tx; if (i) acc += Math.hypot(x - S[i - 1][0], z - S[i - 1][1]);
        const y = info[i].y - (info[i].inCor ? 0.12 : 0);
        pos.push(x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w);
        if (key === 'asphalt') uv.push(-w / 6, acc / 6, w / 6, acc / 6); else uv.push((x - rx * w) / 3, (z - rz * w) / 3, (x + rx * w) / 3, (z + rz * w) / 3);
        if (i) { const v = pos.length / 3 - 4; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); faceUp(g);
      this._add(S[0][0], S[0][1], key, g);
      // ana yollarda: orta çizgi (kesikli) + kenar çizgileri + kaldırım/bordür
      const major = ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'busway'].includes(rd.c);
      if (major) {
        const mp = [], mi = [], sp = [], si = [], cp = [], ci = [];
        const strip = (arr, ia, i, o0, o1, yOff) => { const [x, z] = S[i], a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; const rx = -tz, rz = tx, y = info[i].y + yOff; arr.push(x + rx * o0, y, z + rz * o0, x + rx * o1, y, z + rz * o1); };
        for (let i = 0; i < S.length; i++) {
          // orta kesikli çizgi (tek yön değilse)
          // tek yönlü çok şeritli: şerit ayırıcı kesikli
          if (rd.o && rd.w > 9 && i < S.length - 1 && i % 2 === 0 && !info[i].inCor) { const v = mp.length / 3; strip(mp, mi, i, -0.07, 0.07, 0.012); strip(mp, mi, i + 1, -0.07, 0.07, 0.012); mi.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
          if (!rd.o && i < S.length - 1 && i % 2 === 0 && !info[i].inCor) { const v = mp.length / 3; strip(mp, mi, i, -0.06, 0.06, 0.012); strip(mp, mi, i + 1, -0.06, 0.06, 0.012); mi.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
        }
        // kenar çizgisi + bordür + kaldırım (hat koridorunda yok)
        for (const sd of [-1, 1]) {
          for (let i = 0; i < S.length - 1; i++) {
            if (info[i].inCor || info[i + 1].inCor) continue;
            if (info[i].n && info[i].n.d < 9) continue;
            let v = mp.length / 3; strip(mp, mi, i, sd * (w - 0.35), sd * (w - 0.23), 0.012); strip(mp, mi, i + 1, sd * (w - 0.35), sd * (w - 0.23), 0.012); mi.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
            v = sp.length / 3; strip(sp, si, i, sd * w, sd * (w + 2.6), 0.16); strip(sp, si, i + 1, sd * w, sd * (w + 2.6), 0.16); si.push(...(sd > 0 ? [v, v + 2, v + 1, v + 1, v + 2, v + 3] : [v, v + 1, v + 2, v + 1, v + 3, v + 2]));
            // bordür yüzü: yol (0) → kaldırım (0.16)
            v = cp.length / 3;
            for (const k of [i, i + 1]) { const [x, z] = S[k], a2 = S[Math.max(0, k - 1)], b2 = S[Math.min(S.length - 1, k + 1)]; let tx = b2[0] - a2[0], tz = b2[1] - a2[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; const ex = x - tz * sd * w, ez = z + tx * sd * w, y = info[k].y; cp.push(ex, y - 0.02, ez, ex, y + 0.16, ez); }
            ci.push(...(sd > 0 ? [v, v + 1, v + 2, v + 1, v + 3, v + 2] : [v, v + 2, v + 1, v + 1, v + 2, v + 3]));
          }
        }
        const mk = (p, ix, key2, uvw) => { if (!ix.length) return; const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (uvw) { const u = []; for (let k = 0; k < p.length; k += 3) u.push(p[k] / 3, p[k + 2] / 3); g2.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); } g2.setIndex(ix); g2.computeVertexNormals(); if (key2 !== 'curb') faceUp(g2); this._add(S[0][0], S[0][1], key2, g2); };
        mk(mp, mi, 'mark'); mk(sp, si, 'walk', true); mk(cp, ci, 'curb');
        // şerit yolları (trafik): sağdan gidiş
        const lanes = rd.w > 9 ? 2 : 1;
        const lp = S.map((p, i) => [p[0], info[i].y - (info[i].inCor ? 0.12 : 0), p[1]]);
        for (let l = 0; l < lanes; l++) {
          const o = rd.o ? (lanes === 1 ? 0 : (l - 0.5) * 3.2) : 1.7 + l * 3.2;
          this.lanes.push({ pts: offsetLine(lp, o), road: this.d.roads.indexOf(rd), name: rd.n, w: rd.w, oneway: rd.o, dir: 1 });
          if (!rd.o) this.lanes.push({ pts: offsetLine(lp.slice().reverse(), o), road: this.d.roads.indexOf(rd), name: rd.n, w: rd.w, oneway: 0, dir: -1 });
        }
      }
    }
  }
  // ---------- binalar ----------
  _buildings() {
    const M = this.M, r0 = mulberry(1234), tr = this.track;
    const LM = this.world.landmarkNames || new Set();
    const clutter = []; // [x,y,z,type,rot,scale]
    this.bRings = [];
    for (let bi = 0; bi < this.d.b.length; bi++) {
      const b = this.d.b[bi], r = b.r, n = r.length / 2;
      if (n < 3) continue;
      if (b.n && LM.has(b.n)) { this.bRings.push(b); continue; }
      const rnd = mulberry(bi * 7919 + 13);
      let cx = 0, cz = 0; for (let i = 0; i < n; i++) { cx += r[2 * i]; cz += r[2 * i + 1]; } cx /= n; cz /= n;
      let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += r[2 * i] * r[2 * j + 1] - r[2 * j] * r[2 * i + 1]; } area = Math.abs(area / 2);
      const base = b.y, top = Math.max(b.t, base + 3.2);
      const isMosque = b.k === 'mosque', isReligious = isMosque || b.k === 'church';
      // stil seçimi (bölgeye göre)
      const zone = cz > 1500 ? 'tarihi' : cx < -900 ? 'galata' : 'beyoglu';
      let style;
      if (b.k === 'hotel' || b.k === 'office' || b.k === 'commercial') style = rnd() < 0.55 ? 4 : 5;
      else if (b.k === 'palace' || b.k === 'train_statio' || b.k === 'public' || b.k === 'university' || b.k === 'government') style = 5;
      else if (zone === 'tarihi') style = [0, 2, 5, 2, 1][rnd() * 5 | 0];
      else if (zone === 'galata') style = [0, 2, 5, 0, 4][rnd() * 5 | 0];
      else style = [0, 1, 3, 0, 5, 1][rnd() * 6 | 0];
      const variant = rnd() * 8 | 0;
      const shopRow = 6 + (rnd() * 2 | 0);
      const hasShops = !isReligious && b.d < 420 && (top - base) > 7 && style !== 4;
      const gH = hasShops ? 4.2 : 0;
      const tint = new THREE.Color().setHSL(0.08 + rnd() * 0.05, 0.05 + rnd() * 0.1, 0.92 + rnd() * 0.08);
      if (isReligious) tint.setRGB(0.95, 0.93, 0.88);
      // duvarlar
      const pos = [], uvA = [], cell = [], col = [], idx = [];
      let acc = 0;
      const quad = (x0, z0, x1, z1, y0, y1, u0, u1, v0, v1, cxl, cyl, sh) => {
        const v = pos.length / 3;
        pos.push(x0, y0, z0, x1, y0, z1, x1, y1, z1, x0, y1, z0);
        uvA.push(u0, v0, u1, v0, u1, v1, u0, v1);
        for (let k = 0; k < 4; k++) { cell.push(cxl, cyl); col.push(tint.r * sh, tint.g * sh, tint.b * sh); }
        idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
      };
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, x0 = r[2 * i], z0 = r[2 * i + 1], x1 = r[2 * j], z1 = r[2 * j + 1];
        const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.05) continue;
        // bölme sayısı tam sayı olsun (pencere kesik görünmesin)
        const bays = Math.max(1, Math.round(L / 3.2)), u0 = acc, u1 = acc + bays; acc = Math.ceil(u1) + 0;
        const sh = 0.94 + 0.06 * Math.abs(Math.sin(Math.atan2(z1 - z0, x1 - x0)));
        if (isReligious) { quad(x0, z0, x1, z1, base - 0.5, top, u0, u1, 0.05, 0.3, 0, 2, sh); continue; }
        if (gH) quad(x0, z0, x1, z1, base - 0.5, base + gH, u0, u1, -0.12, 1, (variant + i) % 8, shopRow, sh);
        const floors = Math.max(1, Math.round((top - base - gH) / 3.3));
        quad(x0, z0, x1, z1, base + gH, top, u0, u1, 0, floors, variant, style, sh);
        // parapet (üst bant, sıva rengi)
        quad(x0, z0, x1, z1, top, top + 0.8, u0, u1, 0.82, 0.98, variant, style, sh * 0.97);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(uvA, 2)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
      this._add(cx, cz, 'wall', g);
      // çatı
      const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(r[2 * i], r[2 * i + 1]));
      let tris; try { tris = THREE.ShapeUtils.triangulateShape(pts, []); } catch (e) { tris = []; }
      const hip = !isReligious && area < 260 && b.lv <= 4 && rnd() < 0.7 && n <= 8;
      const rp = [], ru = [];
      if (hip) {
        const ay = top + Math.min(3.2, Math.sqrt(area) * 0.28);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; rp.push(r[2 * i], top, r[2 * i + 1], cx, ay, cz, r[2 * j], top, r[2 * j + 1]); const L = Math.hypot(r[2 * j] - r[2 * i], r[2 * j + 1] - r[2 * i + 1]); ru.push(0, 0, L / 6, Math.hypot(cx - r[2 * i], cz - r[2 * i + 1]) / 3, L / 3, 0); }
      } else for (const [a, bq, c] of tris) for (const k of [a, c, bq]) { rp.push(pts[k].x, top + (isReligious ? 0 : 0.05), pts[k].y); ru.push(pts[k].x / 5, pts[k].y / 5); }
      if (rp.length) { const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); rg.computeVertexNormals(); this._add(cx, cz, hip ? 'tile' : isReligious ? 'stone' : 'roof', rg); }
      // cami: kubbe + minare (genel)
      if (isMosque && area > 60) this.world.genericMosque?.(this, cx, cz, top, area, r);
      // çatı eşyası: su deposu, güneş paneli, çanak anten, baca
      if (!hip && !isReligious && area > 70 && b.d < 700) {
        const k = 1 + (rnd() * Math.min(4, area / 120) | 0);
        for (let q = 0; q < k; q++) { const px = cx + (rnd() - 0.5) * Math.sqrt(area) * 0.6, pz = cz + (rnd() - 0.5) * Math.sqrt(area) * 0.6; if (!pip(px, pz, r)) continue; clutter.push([px, top + 0.05, pz, rnd() * 4 | 0, rnd() * 6.28, 0.8 + rnd() * 0.4]); }
      }
      this.bRings.push(b);
    }
    this._clutter(clutter);
  }
  _clutter(list) {
    if (!list.length) return;
    // 0 su deposu (silindir), 1 güneş kolektörü (eğik panel + depo), 2 çanak anten, 3 klima/baca kutusu
    const geos = [];
    const tank = new THREE.CylinderGeometry(0.55, 0.55, 1.4, 10); tank.rotateZ(Math.PI / 2); tank.translate(0, 0.9, 0);
    const legs = new THREE.BoxGeometry(1.2, 0.2, 0.8); legs.translate(0, 0.1, 0);
    const panel = new THREE.BoxGeometry(2.0, 0.06, 1.2); panel.rotateX(-0.6); panel.translate(0, 0.7, 0.2);
    const ptank = new THREE.CylinderGeometry(0.28, 0.28, 2.0, 8); ptank.rotateZ(Math.PI / 2); ptank.translate(0, 1.15, -0.3);
    const dish = new THREE.SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, 0.9); dish.rotateX(-1.1); dish.translate(0, 0.9, 0); const mast = new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4); mast.translate(0, 0.45, 0);
    const box = new THREE.BoxGeometry(0.9, 0.7, 0.6); box.translate(0, 0.35, 0); const chim = new THREE.BoxGeometry(0.4, 1.4, 0.4); chim.translate(0.8, 0.7, 0.5);
    const colr = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); const cc = new THREE.Color(c); for (let i = 0; i < n; i++) { a[3 * i] = cc.r; a[3 * i + 1] = cc.g; a[3 * i + 2] = cc.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
    const types = [mergeGeometries([colr(tank, 0xd9d6cf), colr(legs, 0x555555)]), mergeGeometries([colr(panel, 0x1d2a3a), colr(ptank, 0xcfcfcf)]), mergeGeometries([colr(dish, 0xe8e8e8), colr(mast, 0x666666)]), mergeGeometries([colr(box, 0xbab8b2), colr(chim, 0x8a7a6a)])];
    const byChunk = new Map();
    for (const [x, y, z, t, rot, s] of list) { const g = types[t].clone(); g.scale(s, s, s); g.rotateY(rot); g.translate(x, y, z); this._add(x, z, 'clutter', g); }
  }
  // ---------- ağaçlar ----------
  _trees() {
    const pts = [], r = mulberry(99), tr = this.track, TI = this.TI, W = this.world;
    const ok = (x, z) => { const n = TI.near(x, z, 12); if (n && n.lat > W.otherOff(n.s) - 3.2 && n.lat < 3.4) return false; for (const b of this._nearRings(x, z)) if (pip(x, z, b.r)) return false; return this.hAt(x, z) > 0.4; };
    this._ringIndex();
    const t = this.d.trees; for (let i = 0; i < t.length; i += 2) if (ok(t[i], t[i + 1])) pts.push([t[i], t[i + 1], 0]);
    // parklar
    for (const a of this.d.areas) if (a.k === 'park') {
      const R = a.r; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < R.length; i += 2) { x0 = Math.min(x0, R[i]); x1 = Math.max(x1, R[i]); z0 = Math.min(z0, R[i + 1]); z1 = Math.max(z1, R[i + 1]); }
      const nTry = Math.min(400, (x1 - x0) * (z1 - z0) / 110);
      for (let k = 0; k < nTry; k++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (pip(x, z, R) && ok(x, z)) pts.push([x, z, r() < 0.15 ? 1 : 0]); }
    }
    // hat boyunca kaldırım ağaçları (sağ tarafta, ~14 m)
    for (let s = 20; s < tr.len - 20; s += 13 + r() * 6) {
      if (W.stationNear(s, 50) || W.bridgeAt(s)) continue;
      for (const lat of [7.5 + r() * 2, W.otherOff(s) - 7 - r() * 2]) { if (r() < 0.45) continue; const p = W.worldAt(s, lat, 0); if (ok(p.x, p.z)) pts.push([p.x, p.z, 0]); }
    }
    this.treePts = pts;
    // geometri: gövde + 3 küre taç (gürültülü), iki tür
    const crown = (rad, seed, det = 1) => { const g = new THREE.IcosahedronGeometry(rad, det), p = g.attributes.position, rr = mulberry(seed); for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(0.82 + 0.3 * rr()); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
    const plane = [crown(2.6, 1).translate(0, 6.2, 0), crown(2.1, 2).translate(1.4, 5.2, 0.6), crown(2.0, 3).translate(-1.2, 5.4, -0.7), crown(1.8, 4).translate(0.2, 7.6, 0.3)];
    const cyp = [new THREE.ConeGeometry(1.1, 7.5, 9).translate(0, 5.2, 0), crown(1.0, 5).translate(0, 2.4, 0)];
    const vcol = (g, c1) => { const p = g.attributes.position, a = new Float32Array(p.count * 3), rr = mulberry(7); for (let i = 0; i < p.count; i++) { const k = 0.75 + 0.35 * (p.getY(i) / 9) + (rr() - 0.5) * 0.15; a[3 * i] = c1[0] * k; a[3 * i + 1] = c1[1] * k; a[3 * i + 2] = c1[2] * k; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const G = [mergeGeometries(plane.map(g => vcol(g.toNonIndexed(), [0.36, 0.5, 0.22]))), mergeGeometries(cyp.map(g => vcol(g.toNonIndexed(), [0.16, 0.3, 0.16])))];
    // uzak LOD: tek düşük çokgen taç (gövdesiz)
    const GF = [vcol(crown(3.0, 1, 0).scale(1.1, 0.95, 1.1).translate(0, 6.0, 0).toNonIndexed(), [0.34, 0.47, 0.21]), vcol(new THREE.ConeGeometry(1.1, 8.5, 5).translate(0, 4.8, 0).toNonIndexed(), [0.16, 0.3, 0.16])];
    const trunkG = [new THREE.CylinderGeometry(0.18, 0.3, 5, 6).translate(0, 2.5, 0), new THREE.CylinderGeometry(0.12, 0.18, 2, 5).translate(0, 1, 0)];
    const CELL = 260, cells = new Map();
    for (const p of pts) { const k = Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
    this.treeCells = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
    for (const list0 of cells.values()) {
      let cx = 0, cz = 0; for (const p of list0) { cx += p[0]; cz += p[1]; } cx /= list0.length; cz /= list0.length;
      const cell = { cx, cz, near: [], far: [] };
      for (let ty = 0; ty < 2; ty++) {
        const list = list0.filter(p => p[2] === ty); if (!list.length) continue;
        const im = new THREE.InstancedMesh(G[ty], this.M.leaves, list.length), it = new THREE.InstancedMesh(trunkG[ty], this.M.trunk, list.length), fm = new THREE.InstancedMesh(GF[ty], this.M.leaves, list.length);
        list.forEach(([x, z], i) => { const k = 0.75 + r() * 0.5; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28); sc.set(k, k * (0.9 + r() * 0.2), k); m.compose(new THREE.Vector3(x, this.hAt(x, z) + 0.1, z), q, sc); im.setMatrixAt(i, m); it.setMatrixAt(i, m); fm.setMatrixAt(i, m); c.setHSL(0.22 + r() * 0.08, 0.35 + r() * 0.2, 0.36 + r() * 0.14); im.setColorAt(i, c); fm.setColorAt(i, c); });
        for (const x of [im, it, fm]) { x.computeBoundingSphere(); this.group.add(x); }
        im.castShadow = it.castShadow = true; im.receiveShadow = true; fm.visible = false;
        cell.near.push(im, it); cell.far.push(fm); (this.treeMeshes ||= []).push(im, fm);
      }
      this.treeCells.push(cell);
    }
  }
  // kamera mesafesine göre: ağaç LOD + şehir parçası detay katmanları
  _lod(camPos) {
    for (const c of this.treeCells) { const d = Math.hypot(c.cx - camPos.x, c.cz - camPos.z); const near = d < 420; for (const m of c.near) m.visible = near; for (const m of c.far) m.visible = !near && d < 2600; }
    for (const ch of this.chunks.values()) { if (!ch.g) continue; const d = Math.hypot(ch.cx - camPos.x, ch.cz - camPos.z); for (const m of ch.g.children) { const k = m.userData.key; if (k === 'mark' || k === 'curb' || k === 'clutter' || k === 'walk') m.visible = d < Math.min(750, this.farD); else if (k === 'pier') m.visible = d < 1600; else if (BLD.has(k)) m.visible = d < this.farD; m.castShadow = m.userData.cs && d < 500; } }
  }
  _ringIndex() {
    this.rIdx = new Map(); const C = 50;
    for (const b of this.bRings) { const r = b.r; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
      for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let c = Math.floor(z0 / C); c <= Math.floor(z1 / C); c++) { const k = a + ',' + c; if (!this.rIdx.has(k)) this.rIdx.set(k, []); this.rIdx.get(k).push(b); } }
  }
  _nearRings(x, z) { return this.rIdx?.get(Math.floor(x / 50) + ',' + Math.floor(z / 50)) || []; }
  insideBuilding(x, z) { for (const b of this._nearRings(x, z)) if (pip(x, z, b.r)) return true; return false; }
  // ---------- uzak silüet: Anadolu yakası, Çamlıca kulesi + camii, Şişli gökdelenleri ----------
  _far() {
    const r = mulberry(4242);
    const shore = [[3400, -2600], [3149, -284], [1876, 931], [1271, 1484], [1300, 2100], [1460, 2700], [2216, 4136], [2719, 4910], [2500, 7000]];
    const shoreX = z => { for (let i = 0; i < shore.length - 1; i++) { const [x0, z0] = shore[i], [x1, z1] = shore[i + 1]; if (z >= z0 && z <= z1) return x0 + (x1 - x0) * (z - z0) / (z1 - z0); } return 3000; };
    const hill = (x, z) => { const d = x - shoreX(z); return Math.max(0, Math.min(1, d / 80)) * (4 + 55 * Math.max(0, 1 - Math.hypot(x - 6300, z - 700) / 4200) ** 1.5 + 30 * Math.max(0, 1 - Math.hypot(x - 3600, z + 900) / 1500) + 18 * Math.sin(x / 700) * Math.cos(z / 900) * Math.min(1, d / 600)); };
    // arazi şeridi
    const nx = 60, nz = 80, X0 = 1000, X1 = 9500, Z0 = -3500, Z1 = 7500, pos = [], idx = [], cl = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = X0 + (X1 - X0) * i / nx, z = Z0 + (Z1 - Z0) * j / nz, land = x > shoreX(z) - 20; const y = land ? hill(x, z) : -8; pos.push(x, y, z); const k = 0.5 + 0.2 * r(); cl.push(0.45 * k + 0.2, 0.47 * k + 0.2, 0.42 * k + 0.18); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    const farGround = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); this.group.add(farGround);
    // binalar (örnekleme ile kutular)
    const boxes = [];
    const cols = [0xe8dccb, 0xd8cdb8, 0xc9b9a0, 0xefe8dd, 0xbfc2c0, 0xd9b8a0, 0xe3d6c0];
    for (let k = 0; k < (this.q === 'low' ? 1400 : 3200); k++) {
      const z = Z0 + 500 + r() * (Z1 - Z0 - 1500), sx = shoreX(z), x = sx + 40 + Math.pow(r(), 1.4) * 3600;
      if (Math.hypot(x - 6300, z - 700) < 260) continue;
      const w = 10 + r() * 22, d = 10 + r() * 18, h = 7 + r() * 16 + (r() < 0.05 ? 25 : 0), y = hill(x, z);
      const bg = new THREE.BoxGeometry(w, h, d); bg.translate(x, y + h / 2 - 1, z); bg.rotateY(0);
      const c = new THREE.Color(cols[r() * cols.length | 0]); const n = bg.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const sh = bg.attributes.normal.getY(i) > 0.5 ? 0.75 : 1; a[3 * i] = c.r * sh; a[3 * i + 1] = c.g * sh; a[3 * i + 2] = c.b * sh; } bg.setAttribute('color', new THREE.BufferAttribute(a, 3)); bg.deleteAttribute('uv');
      boxes.push(bg);
    }
    // Şişli/Levent gökdelenleri (kuzey ufkunda)
    for (let k = 0; k < 40; k++) { const x = -2500 + r() * 3500, z = -4200 - r() * 3200, w = 22 + r() * 25, h = 60 + r() * 150; const bg = new THREE.BoxGeometry(w, h, w * (0.7 + r() * 0.6)); bg.translate(x, h / 2 + 40, z); const n = bg.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(r() < 0.5 ? 0x8fa3b4 : 0xb9c2c8); for (let i = 0; i < n; i++) { a[3 * i] = c.r; a[3 * i + 1] = c.g; a[3 * i + 2] = c.b; } bg.setAttribute('color', new THREE.BufferAttribute(a, 3)); bg.deleteAttribute('uv'); boxes.push(bg); }
    const fm = new THREE.Mesh(mergeGeometries(boxes), this.M.far); this.group.add(fm);
    // Çamlıca TV kulesi (369 m) + Çamlıca camii (6 minare)
    const cy = hill(6383, 772);
    const tw = new THREE.Group(); tw.position.set(6383, cy, 772);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4, 14, 220, 12), new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.6 })); shaft.position.y = 110; tw.add(shaft);
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(16, 10, 40, 16), new THREE.MeshStandardMaterial({ color: 0x9fb4c4, roughness: 0.2, metalness: 0.4 })); pod.position.y = 220; tw.add(pod);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 3, 110, 8), shaft.material); ant.position.y = 295; tw.add(ant);
    this.group.add(tw);
    const camY = hill(5600, 1100);
    const cm = new THREE.Group(); cm.position.set(5600, camY, 1100);
    const sm = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.7 }), lm = this.M.lead;
    const hall = new THREE.Mesh(new THREE.BoxGeometry(70, 22, 70), sm); hall.position.y = 11; cm.add(hall);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lm); dome.position.y = 30; cm.add(dome);
    for (const [x, z] of [[-40, -40], [40, -40], [-40, 40], [40, 40], [-60, 0], [60, 0]]) { const mn = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 100, 8), sm); mn.position.set(x, 50, z); cm.add(mn); const cap = new THREE.Mesh(new THREE.ConeGeometry(1.8, 10, 8), lm); cap.position.set(x, 105, z); cm.add(cap); }
    this.group.add(cm);
    // Kız Kulesi
    const kk = new THREE.Group(); kk.position.set(956, 0, 1480);
    const isl = new THREE.Mesh(new THREE.CylinderGeometry(24, 28, 3, 16), new THREE.MeshStandardMaterial({ color: 0x8b8378, roughness: 0.95 })); isl.position.y = 0.5; kk.add(isl);
    const kb = new THREE.Mesh(new THREE.BoxGeometry(26, 8, 14), new THREE.MeshStandardMaterial({ map: CT.stone('#d6cdbd', 71), roughness: 0.85 })); kb.position.set(4, 6, 0); kk.add(kb);
    const kt = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 18, 12), kb.material); kt.position.set(-6, 11, 0); kk.add(kt);
    const kc = new THREE.Mesh(new THREE.ConeGeometry(4.8, 7, 12), lm); kc.position.set(-6, 23.5, 0); kk.add(kc);
    const kf = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 6), lm); kf.position.set(-6, 28.5, 0); kk.add(kf);
    this.group.add(kk);
  }
  update(dt, night, wx, camPos) {
    this.nightU.value = night;
    if (camPos) { this._lodT = (this._lodT || 0) - dt; if (this._lodT <= 0) { this._lodT = 0.5; this._lod(camPos); } }
    this.updateWater(dt, wx);
    // ıslak zemin: yağmurda pürüzlülük düşer, renk koyulaşır
    const wet = wx === 'rain' ? 1 : 0, snow = wx === 'snow' ? 1 : 0;
    this._wet = (this._wet ?? wet) + (wet - (this._wet ?? wet)) * Math.min(1, dt * 0.2);
    this._snow = (this._snow ?? snow) + (snow - (this._snow ?? snow)) * Math.min(1, dt * 0.05);
    for (const k of ['asphalt', 'cobble', 'walk', 'plaza', 'terrain']) { const m = this.M[k]; m.roughness = (k === 'asphalt' ? 0.9 : 0.92) - this._wet * 0.68; const c = 1 - this._wet * 0.35; m.color.setRGB(c, c, c).lerp(new THREE.Color(1, 1, 1), this._snow * 0.0); }
    // kar örtüsü: doku rengini bastır + beyaz (gündüz ışığıyla ölçekli) yayılım → çimen/çatı gerçekten beyazlar
    const sk = this._snow, lightK = 0.12 + 0.88 * (1 - night);
    const cover = { roof: 0.85, tile: 0.8, grass: 0.9, terrain: 0.7, walk: 0.55, plaza: 0.6, cobble: 0.5 };
    for (const k in cover) { const m = this.M[k], a = sk * cover[k]; if (!m) continue; if (k === 'roof' || k === 'tile' || k === 'grass') m.color.setRGB(1, 1, 1); m.color.multiplyScalar(1 - a * 0.75); m.emissive.setRGB(0.78, 0.8, 0.84).multiplyScalar(a * lightK * 0.85); }
    this.M.leaves.color.setRGB(1, 1, 1).multiplyScalar(1 - sk * 0.35); this.M.leaves.emissive.setRGB(0.72, 0.74, 0.78).multiplyScalar(sk * 0.38 * lightK);
  }
}
function offsetLine(P, o) {
  const out = [];
  for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let tx = b[0] - a[0], tz = b[2] - a[2]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L; out.push([P[i][0] - tz * o, P[i][1], P[i][2] + tx * o]); }
  return out;
}
