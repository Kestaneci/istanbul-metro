// Ortak geometri yardımcıları: yuvarlatılmış kutu, profil süpürme (extrude), yay borular.
import * as THREE from 'three';

// köşeleri r yarıçapıyla yuvarlatılmış kutu (segmentli kutunun köşe noktalarını küreselleştirir)
export function roundedBox(w, h, d, r = 0.02, seg = 3) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    v.sub(c); if (v.lengthSq() > 0) v.setLength(r); v.add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// (z, y) profilini x ekseni boyunca w genişliğinde süpür; x ∈ [x0-w/2, x0+w/2]
export function sweepX(profile, w, bevel = 0.012, curveSeg = 8) {
  const sh = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curveSeg });
  // yerel x→z, yerel z (süpürme)→x
  g.rotateY(-Math.PI / 2); g.translate(w / 2 - bevel, 0, 0);
  g.computeVertexNormals();
  return g;
}

// yuvarlak köşeli dikdörtgen yol (z0,y0)-(z1,y1)
export function rrPath(x0, y0, x1, y1, r, P = THREE.Path) {
  const p = new P();
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1);
  p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0);
  return p;
}

// nokta listesinden boru
export function tube(points, r = 0.01, seg = 24, radial = 6) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), seg, r, radial);
}

// spiral (telefon kablosu)
export function coil(a, b, turns = 22, rad = 0.012, wire = 0.0035, sag = 0.12) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), pts = [];
  const dir = B.clone().sub(A), L = dir.length(); dir.normalize();
  const n1 = new THREE.Vector3(0, 1, 0).cross(dir).normalize(); if (n1.lengthSq() < 0.1) n1.set(1, 0, 0);
  const n2 = dir.clone().cross(n1).normalize();
  const N = turns * 10;
  for (let i = 0; i <= N; i++) {
    const t = i / N, ang = t * turns * Math.PI * 2;
    const p = A.clone().addScaledVector(dir, t * L).addScaledVector(n1, Math.cos(ang) * rad).addScaledVector(n2, Math.sin(ang) * rad);
    p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N, wire, 4);
}

// Statik alt ağaçları malzemeye göre birleştir (çizim çağrısı azaltma). keep(o) true dönen nesneler (ve çocukları) dokunulmaz.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function mergeStatic(g, keep = () => false) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const buckets = new Map(), rm = [];
  g.traverse(o => {
    if (o === g || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    for (let p = o; p && p !== g; p = p.parent) if (p.userData.keep || keep(p)) return;
    const mat = o.material; if (Array.isArray(mat)) return;
    let geo = o.geometry.clone();
    if (!geo.index) { const n = geo.attributes.position.count; geo.setIndex([...Array(n).keys()]); }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    const wantColor = !!mat.vertexColors;
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', ...(wantColor ? ['color'] : [])].includes(k)) geo.deleteAttribute(k);
    geo.morphAttributes = {}; geo.clearGroups();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = mat.uuid + (wantColor ? 'c' : '');
    if (!buckets.has(key)) buckets.set(key, { mat, geos: [], ro: o.renderOrder });
    buckets.get(key).geos.push(geo); rm.push(o);
  });
  if (rm.length < 2) return 0;
  for (const o of rm) { o.parent.remove(o); }
  let n = 0;
  for (const { mat, geos, ro } of buckets.values()) {
    const mg = mergeGeometries(geos, false); if (!mg) continue;
    const me = new THREE.Mesh(mg, mat); me.renderOrder = ro; g.add(me); n++;
  }
  return rm.length - n;
}
