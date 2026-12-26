// Simge yapılar: camiler (kubbe, yarım kubbe, kasnak, minare + şerefe), Ayasofya, Galata Kulesi, saat kuleleri, Beyazıt Kulesi,
// Galata Köprüsü (alt kat lokantalar, korkuluk, direkler, balıkçılar).
import * as THREE from 'three';
import * as CT from './ctex.js';
import { mergeStatic } from '../geo.js';
import { personGeo } from '../passengers.js';

const QIBLA = 151.6 * Math.PI / 180; // kuzeyden saat yönü
function mats() {
  if (mats.m) return mats.m;
  const st = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
  const stoneT = CT.stone('#d3ccbf', 41); stoneT.wrapS = stoneT.wrapT = THREE.RepeatWrapping;
  mats.m = {
    stone: st(0xffffff, { map: stoneT }), stoneD: st(0xbdb5a6, { map: stoneT }),
    pink: st(0xe8b49a, { map: stoneT }),
    lead: st(0xa9b3b7, { map: CT.lead(), roughness: 0.42, metalness: 0.6 }),
    gold: st(0xd4a73a, { roughness: 0.3, metalness: 0.9 }),
    win: st(0x1c2226, { roughness: 0.2, metalness: 0.3, emissive: 0xffb060, emissiveIntensity: 0 }),
    steel: st(0x5d6b78, { roughness: 0.45, metalness: 0.7 }), rail: st(0x7d8b96, { roughness: 0.4, metalness: 0.75 }),
    deck: st(0x8f8a82), white: st(0xf1eee8), glass: st(0x2a3a44, { roughness: 0.1, metalness: 0.3, emissive: 0xffc070, emissiveIntensity: 0 }),
    awning: st(0x8e1f1f), awning2: st(0x1d4f8f), clock: st(0xf5f1e6, { emissive: 0xfff2d0, emissiveIntensity: 0 }), dark: st(0x2a2622),
    rod: new THREE.LineBasicMaterial({ color: 0x333333 }),
  };
  return mats.m;
}
// ---------- cami ----------
export function mosque(o) {
  const M = mats(), g = new THREE.Group(), D = o.D, R = D / 2;
  const wallM = o.pink ? M.pink : M.stone;
  const Hw = o.Hw ?? (D * 0.62 + 4);
  const side = o.hall ?? D * 1.5;
  const hall = new THREE.Mesh(new THREE.BoxGeometry(side, Hw, side * (o.deep ?? 1)), wallM); hall.position.y = Hw / 2; g.add(hall);
  // pencere sıraları (koyu kemerli dikdörtgenler)
  const winG = new THREE.BoxGeometry(1.2, 2.6, 0.2);
  for (const f of [0, 1, 2, 3]) for (const row of [0.32, 0.62]) {
    const n = Math.max(2, Math.floor(side / 4.2));
    for (let i = 0; i < n; i++) { const w = new THREE.Mesh(winG, M.win), t = (i + 0.5) / n - 0.5; const a = f * Math.PI / 2; w.position.set(Math.sin(a) * side / 2 * 1.002 + Math.cos(a) * t * side, Hw * row, Math.cos(a) * side / 2 * (o.deep ?? 1) * 1.002 - Math.sin(a) * t * side); w.rotation.y = a; g.add(w); }
  }
  // köşe ağırlık kuleleri
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(D * 0.07, D * 0.075, Hw * 0.35, 8), wallM); t.position.set(sx * side * 0.45, Hw + Hw * 0.17, sz * side * 0.45 * (o.deep ?? 1)); g.add(t);
    const c = new THREE.Mesh(new THREE.SphereGeometry(D * 0.072, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.lead); c.position.copy(t.position); c.position.y += Hw * 0.175; g.add(c);
  }
  // yarım kubbeler
  const semis = o.semis ?? 0;
  for (let i = 0; i < semis; i++) {
    const a = (semis === 2 ? i * 2 : i) * Math.PI / 2;
    const sm = new THREE.Mesh(new THREE.SphereGeometry(R * 0.98, 24, 10, -Math.PI / 2, Math.PI, 0, Math.PI / 2), M.lead);
    sm.position.set(Math.sin(a) * R * 0.98, Hw, Math.cos(a) * R * 0.98); sm.rotation.y = a; g.add(sm);
    const dr = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.8, 24, 1, true, -Math.PI / 2, Math.PI), wallM); dr.position.copy(sm.position); dr.position.y -= 0.4; dr.rotation.y = a; g.add(dr);
  }
  // kasnak + pencereler + ana kubbe + alem
  const drumH = o.drum ?? D * 0.14;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.06, drumH, 32), wallM); drum.position.y = Hw + drumH / 2; g.add(drum);
  const nW = Math.max(8, Math.round(D * 0.9));
  for (let i = 0; i < nW; i++) { const a = i / nW * Math.PI * 2, w = new THREE.Mesh(new THREE.BoxGeometry(Math.min(1.2, D * 0.06), drumH * 0.6, 0.3), M.win); w.position.set(Math.sin(a) * R * 1.03, Hw + drumH * 0.5, Math.cos(a) * R * 1.03); w.rotation.y = a; g.add(w); }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.lead); dome.position.y = Hw + drumH; dome.scale.y = o.domeK ?? 0.92; g.add(dome);
  const topY = Hw + drumH + R * (o.domeK ?? 0.92);
  const alem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 2.2, 6), M.gold); alem.position.y = topY + 1.1; g.add(alem);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), M.gold); ball.position.y = topY + 0.7; g.add(ball);
  // son cemaat yeri (giriş revakı): küçük kubbe dizisi, kuzeybatı (yerel −z)
  if (o.porch !== false) {
    const pd = Math.max(5, D * 0.32), n = Math.max(3, Math.round(side / pd));
    const por = new THREE.Mesh(new THREE.BoxGeometry(side, Hw * 0.45, pd), wallM); por.position.set(0, Hw * 0.225, -side * (o.deep ?? 1) / 2 - pd / 2); g.add(por);
    for (let i = 0; i < n; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(pd * 0.42, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.lead); c.position.set((i + 0.5) / n * side - side / 2, Hw * 0.45, -side * (o.deep ?? 1) / 2 - pd / 2); g.add(c); }
  }
  // avlu (büyük camiler)
  if (o.court) {
    const cw = side * 1.05, cd = side * 0.95, z0 = -side * (o.deep ?? 1) / 2 - (o.porch !== false ? Math.max(5, D * 0.32) : 0);
    for (const [w, d, x, z] of [[cw, 1.2, 0, z0 - cd], [1.2, cd, -cw / 2, z0 - cd / 2], [1.2, cd, cw / 2, z0 - cd / 2]]) { const wl = new THREE.Mesh(new THREE.BoxGeometry(w, 7, d), wallM); wl.position.set(x, 3.5, z); g.add(wl); }
    const n = Math.round(cw / 7);
    for (let i = 0; i < n; i++) for (const z of [z0 - cd + 3]) { const c = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.lead); c.position.set((i + 0.5) / n * cw - cw / 2, 7, z); g.add(c); }
  }
  // minareler
  for (const mn of o.minarets || []) {
    const [mx, mz, H, ser] = mn;
    const r = o.mR ?? Math.max(1.1, Math.min(2.2, H / 34));
    const base = new THREE.Mesh(new THREE.BoxGeometry(r * 2.6, H * 0.12, r * 2.6), wallM); base.position.set(mx, H * 0.06, mz); g.add(base);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, H * 0.82, 16), wallM); shaft.position.set(mx, H * 0.12 + H * 0.41, mz); g.add(shaft);
    for (let k = 0; k < ser; k++) {
      const y = H * (0.48 + 0.4 * (ser === 1 ? 0.75 : k / Math.max(1, ser - 1) * 0.9 + 0.05));
      const bal = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.55, r * 1.0, 0.9, 16), wallM); bal.position.set(mx, y, mz); g.add(bal);
      const rl = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.55, r * 1.55, 0.9, 16, 1, true), M.stoneD); rl.position.set(mx, y + 0.9, mz); g.add(rl);
    }
    const capY = H * 0.94;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 1.05, H * 0.16 + 3, 16), M.lead); cap.position.set(mx, capY + (H * 0.16 + 3) / 2, mz); g.add(cap);
    const al = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 1.8, 5), M.gold); al.position.set(mx, capY + H * 0.16 + 3 + 0.9, mz); g.add(al);
  }
  g.position.set(o.x, o.y, o.z);
  g.rotation.y = Math.PI - QIBLA + (o.rot || 0); // yerel +z kıble (güneydoğu)
  mergeStatic(g);
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}
// minare yerleşimi yardımcıları: kuzeybatı köşeler (giriş tarafı)
const NW2 = (side, H, ser) => [[-side * 0.62, -side * 0.62, H, ser], [side * 0.62, -side * 0.62, H, ser]];

export const LANDMARKS = {
  'Yeni Camii': b => mosque({ ...b, D: 17.5, semis: 4, court: true, Hw: 16, minarets: NW2(17.5 * 1.5, 52, 3) }),
  'Süleymaniye Camii': b => mosque({ ...b, D: 26.5, semis: 2, court: true, Hw: 22, hall: 58, minarets: [[-31, -30, 72, 3], [31, -30, 72, 3], [-31, -92, 56, 2], [31, -92, 56, 2]] }),
  'Rüstem Paşa Camii': b => mosque({ ...b, y: b.y + 5, D: 15.2, Hw: 11, hall: 22, porch: true, minarets: [[-12, -9, 38, 1]] }),
  'Nusretiye Camii': b => mosque({ ...b, D: 11.5, Hw: 13, hall: 20, drum: 6, domeK: 1.0, mR: 1.0, minarets: [[-12, -6, 42, 2], [12, -6, 42, 2]] }),
  'Kılıç Ali Paşa Camii': b => mosque({ ...b, D: 12.7, semis: 1, Hw: 11, hall: 20, deep: 1.2, minarets: [[-12, -10, 34, 1]] }),
  'Molla Çelebi Cami (Fındıklı Camii)': b => mosque({ ...b, D: 9, Hw: 8, hall: 14, minarets: [[-8, -6, 26, 1]] }),
  'Bezmialem Valide Sultan Camii': b => mosque({ ...b, D: 12, Hw: 13, hall: 20, drum: 5, domeK: 1.05, mR: 1.0, minarets: [[-11, -8, 40, 2], [11, -8, 40, 2]] }),
  'Nuruosmaniye Camisi': b => mosque({ ...b, D: 25, Hw: 20, hall: 36, minarets: NW2(36, 50, 2) }),
  'Mahmut Paşa Camii': b => mosque({ ...b, D: 11, Hw: 10, hall: 26, deep: 1.4, minarets: [[-14, -14, 30, 1]] }),
  'Ayasofya': b => mosque({ ...b, pink: true, D: 31, semis: 2, Hw: 30, hall: 72, deep: 1.05, drum: 5, domeK: 0.55, porch: false, minarets: [[-40, -40, 56, 2], [40, -40, 56, 2], [-40, 40, 56, 1], [40, 40, 56, 1]], rot: 0.35 }),
};
// küçük mahalle camisi (OSM 'mosque')
export function genericMosque(city, cx, cz, top, area, ring) {
  const D = Math.max(5, Math.min(13, Math.sqrt(area) * 0.5)), base = top - 9;
  const g = mosque({ x: cx, y: base, z: cz, D, Hw: Math.max(7, D * 0.55 + 3), hall: Math.sqrt(area) * 0.85, porch: area > 200, minarets: [[-Math.sqrt(area) * 0.45, -Math.sqrt(area) * 0.3, 18 + D * 1.5, 1]] });
  // 400 m hücrelerde topla; şehir kurulunca hücre başına malzeme sayısı kadar tek ağa birleştirilir (mergeMosqueCells)
  const key = Math.floor(cx / 400) + ',' + Math.floor(cz / 400), cells = (city.gmCells ||= new Map());
  let cg = cells.get(key); if (!cg) { cg = new THREE.Group(); cg.name = 'camiler ' + key; city.group.add(cg); cells.set(key, cg); }
  cg.add(g);
}
export function mergeMosqueCells(city) {
  for (const cg of city.gmCells?.values() || []) { mergeStatic(cg); for (const c of [...cg.children]) if (!c.isMesh) cg.remove(c); cg.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); }
}

// ---------- Galata Kulesi ----------
export function galataTower(b) {
  const M = mats(), g = new THREE.Group(), r = 8.6, H = 51.5;
  const st = M.stoneD;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r * 1.04, H - 10, 32), st); body.position.y = (H - 10) / 2; g.add(body);
  // mazgal pencereler
  for (let k = 0; k < 7; k++) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + k * 0.4, w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.4), M.win); w.position.set(Math.sin(a) * r * 1.0, 6 + k * 5, Math.cos(a) * r * 1.0); w.rotation.y = a; g.add(w); }
  // seyir katı: kemerli pencereler, balkon
  const up = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.95, r * 0.95, 8, 32), M.stone); up.position.y = H - 6; g.add(up);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, w = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.4, 0.5), M.glass); w.position.set(Math.sin(a) * r * 0.97, H - 6, Math.cos(a) * r * 0.97); w.rotation.y = a; g.add(w); }
  const bal = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.0, 1.0, 32), M.stone); bal.position.y = H - 10.4; g.add(bal);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.18, 1.1, 32, 1, true), M.steel); rail.position.y = H - 9.4; g.add(rail);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 1.0, 14.5, 32), M.lead); cone.position.y = H - 2 + 7.25; g.add(cone);
  const al = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 3, 6), M.gold); al.position.y = H + 12.5 + 1.5; g.add(al);
  g.position.set(b.cx, b.y, b.cz); mergeStatic(g); g.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
  return g;
}
export function clockTower(b, H = 15, w = 6.5) {
  const M = mats(), g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, H * 0.65, w), M.stone); base.position.y = H * 0.325; g.add(base);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.8, H * 0.25, w * 0.8), M.white); mid.position.y = H * 0.65 + H * 0.125; g.add(mid);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = new THREE.Mesh(new THREE.CircleGeometry(w * 0.28, 24), M.clock); c.position.set(Math.sin(a) * w * 0.405, H * 0.77, Math.cos(a) * w * 0.405); c.rotation.y = a; g.add(c); (g.userData.clocks ||= []).push(c); }
  const top = new THREE.Mesh(new THREE.SphereGeometry(w * 0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.lead); top.position.y = H * 0.9; g.add(top);
  const al = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 1.6, 5), M.gold); al.position.y = H * 0.9 + w * 0.36 + 0.8; g.add(al);
  g.position.set(b.cx, b.y, b.cz); mergeStatic(g); g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return g;
}
export function beyazitTower(b) {
  const M = mats(), g = new THREE.Group();
  const sh = new THREE.Mesh(new THREE.BoxGeometry(11, 52, 11), M.stone); sh.position.y = 26; g.add(sh);
  const sh2 = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 14, 12), M.white); sh2.position.y = 59; g.add(sh2);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(5.2, 8, 12), M.lead); cap.position.y = 70; g.add(cap);
  g.position.set(b.cx, b.y, b.cz); mergeStatic(g); return g;
}
export function lightLandmarks(night) { const M = mats(); M.win.emissiveIntensity = night * 0.9; M.glass.emissiveIntensity = night * 1.1; M.clock.emissiveIntensity = night * 0.8; }

// ---------- Galata Köprüsü ----------
// track: Track; s0..s1 köprü; lat0..lat1 yanal tabliye kenarları (hat eksenine göre, sağ +)
export function galataBridge(world, s0, s1, latL, latR) {
  const M = mats(), tr = world.track, g = new THREE.Group(); g.name = 'galata';
  const step = 4, ns = Math.ceil((s1 - s0) / step);
  const P = (s, lat, y) => world.worldAt(s, lat, y);
  // tabliye üst yüzü + kenar kirişleri + alt kat tavanı
  const strip = (lat0, lat1, y0, y1, mat, vert = false) => {
    const pos = [], idx = [], uv = [];
    for (let i = 0; i <= ns; i++) {
      const s = s0 + (s1 - s0) * i / ns, a = P(s, lat0, y0), b = P(s, lat1, y1);
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(0, s / 4, vert ? (y1 - y0) / 4 : (lat1 - lat0) / 4, s / 4);
      if (i) { const v = pos.length / 3 - 4; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); return m;
  };
  const deckM = new THREE.MeshStandardMaterial({ map: CT.paving('#a39d93', 6, 27), roughness: 0.9, side: THREE.DoubleSide });
  deckM.map.wrapS = deckM.map.wrapT = THREE.RepeatWrapping;
  strip(latL, latR, -0.03, -0.03, deckM);
  // yan kirişler (mavi-gri çelik) ve alt yüz
  strip(latL, latL, -1.5, -0.03, M.steel, true); strip(latR, latR, -0.03, -1.5, M.steel, true);
  strip(latL, latR, -1.5, -1.5, M.steel);
  // alt kat: iki yanda lokanta sırası (tabliye altında), dış gezinti yolu
  const yLow = -tr.pos(s0 + 30).y + 1.1; // denizden ~1.1 m (hat yüksekliğine göre bağıl)
  for (const [lo, hi, outer] of [[latL + 1.2, latL + 9, latL], [latR - 9, latR - 1.2, latR]]) {
    strip(outer, outer < 0 ? hi : lo, yLow, yLow, deckM); // alt gezinti + lokanta zemini
    // vitrin cephesi (dışa bakan)
    const face = outer < 0 ? lo : hi;
    const pos = [], idx = [], uv = [];
    for (let i = 0; i <= ns; i++) { const s = s0 + (s1 - s0) * i / ns, a = P(s, face, yLow), b = P(s, face, -1.5); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(s / 3.2, 0, s / 3.2, 1); if (i) { const v = pos.length / 3 - 4; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const shopM = shopFront(); const m = new THREE.Mesh(geo, shopM); g.add(m);
    // tenteler
    for (let s = s0 + 6; s < s1 - 6; s += 9) { const p = P(s, face + (outer < 0 ? -1.1 : 1.1), -1.75), aw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 8.2), (s / 9 | 0) % 2 ? M.awning : M.awning2); aw.position.copy(p); aw.rotation.y = tr.heading(s); aw.rotation.z = outer < 0 ? -0.25 : 0.25; g.add(aw); }
    // alt kat korkuluğu
    strip(outer, outer, yLow, yLow + 1.0, M.rail, true);
  }
  // ayaklar (dubalar) denize
  for (let s = s0 + 12; s < s1 - 8; s += 24) for (const lat of [latL + 3, (latL + latR) / 2, latR - 3]) {
    const p = P(s, lat, 0); const c = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, p.y + 2.5, 10), M.steel); c.position.set(p.x, (p.y - 5.5) / 2, p.z); g.add(c);
  }
  // üst korkuluk + aydınlatma direkleri
  for (const lat of [latL + 0.15, latR - 0.15]) strip(lat, lat, 0.0, 1.05, M.rail, true);
  const lamps = [];
  for (let s = s0 + 10; s < s1; s += 26) for (const lat of [latL + 0.4, latR - 0.4]) {
    const p = P(s, lat, 0), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 9, 8), M.steel); pole.position.set(p.x, p.y + 4.5, p.z); g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.8), M.steel); arm.position.set(p.x, p.y + 8.9, p.z); arm.rotation.y = tr.heading(s) + Math.PI / 2; g.add(arm);
    lamps.push({ pos: new THREE.Vector3(p.x, p.y + 8.6, p.z), color: 0xffd9a0, intensity: 26, dist: 26 });
  }
  mergeStatic(g); g.traverse(m => { if (m.isMesh) m.receiveShadow = true; });
  // balıkçılar (korkuluğa yaslanmış, olta denize)
  const pg = personGeo(), fish = [], rods = [];
  const r = mulberry(5);
  for (const lat of [latL + 0.7, latR - 0.7]) for (let s = s0 + 8; s < s1 - 8; s += 3.2 + r() * 4) {
    if (r() < 0.35) continue;
    const p = P(s, lat, 0), h = tr.heading(s), out = lat < 0 ? -1 : 1;
    fish.push([p, h + (out < 0 ? Math.PI / 2 : -Math.PI / 2) + Math.PI, r()]);
    const a = P(s, lat + out * 0.3, 1.3), b = P(s + (r() - 0.5) * 2, lat + out * 3.2, 3.6); rods.push(a.x, a.y, a.z, b.x, b.y, b.z);
    rods.push(b.x, b.y, b.z, b.x, 0.05, b.z); // misina
  }
  const SH = [0x2e3b4e, 0x5a4a3a, 0x7a2020, 0x3b5a3b, 0x444444, 0x23395d, 0x8a7a5a];
  const parts = [['shirt', 0.85], ['pants', 0.9], ['skin', 0.6], ['hair', 0.9]];
  for (const [k, rough] of parts) {
    const im = new THREE.InstancedMesh(pg[k], new THREE.MeshStandardMaterial({ roughness: rough }), fish.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), col = new THREE.Color();
    fish.forEach(([p, h, rr], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h); sc.setScalar(0.95 + rr * 0.1); m.compose(p, q, sc); im.setMatrixAt(i, m); im.setColorAt(i, col.setHex(k === 'shirt' ? SH[(rr * 7) | 0] : k === 'pants' ? 0x222428 : k === 'skin' ? 0xd5a27c : 0x2a2420)); });
    im.castShadow = true; g.add(im);
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rods, 3)); g.add(new THREE.LineSegments(rg, M.rod));
  g.userData.lamps = lamps;
  return g;
}
function shopFront() {
  if (shopFront.m) return shopFront.m;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#3a3532'; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 4; i++) { const x = i * 128; g.fillStyle = ['#4a2c1e', '#1e3a4a', '#3a1e3a', '#2a3a1e'][i]; g.fillRect(x + 6, 20, 116, 28); g.fillStyle = '#ffd890'; g.font = 'bold 18px Arial'; g.textAlign = 'center'; g.fillText(['BALIK', 'RESTORAN', 'NARGİLE', 'KAFE'][i], x + 64, 40);
    const gr = g.createLinearGradient(0, 60, 0, 250); gr.addColorStop(0, '#d9a867'); gr.addColorStop(1, '#6b4a2a'); g.fillStyle = gr; g.fillRect(x + 8, 60, 112, 190);
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 6; k++) g.fillRect(x + 14 + k * 18, 120 + (k % 2) * 10, 10, 60); g.fillStyle = '#222'; g.fillRect(x + 62, 60, 4, 190); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  shopFront.m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.15, side: THREE.DoubleSide });
  return shopFront.m;
}
export function setBridgeNight(k) { if (shopFront.m) shopFront.m.emissiveIntensity = 0.12 + k * 0.9; }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
