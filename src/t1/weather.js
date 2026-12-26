// Hava efektleri: kamera çevresinde GPU'da düşen yağmur çizgileri / kar taneleri (araç içinde gizlenir),
// ön camda damlalar (hızla yukarı/yana akar, durunca aşağı süzülür) + silecek süpürmesi, karda cama yapışan taneler.
import * as THREE from 'three';
import { TRAM, noseFront } from './tram.js';

const VS_RAIN = `
uniform float time, speed, len; uniform vec3 camPos, box, wind; uniform mat4 invCar; uniform vec3 half_; uniform float inCar;
attribute float tip; varying float vA;
void main(){
  vec3 off = vec3(wind.x * time, -speed * time, wind.z * time);
  vec3 o = camPos - box * 0.5;
  vec3 wp = o + mod(position + off - o, box);
  vec3 vel = normalize(vec3(wind.x, -speed, wind.z));
  wp -= vel * len * tip;
  vec3 lc = (invCar * vec4(wp, 1.0)).xyz;
  vA = 1.0;
  if (inCar > 0.5 && abs(lc.x) < half_.x && lc.y > -0.2 && lc.y < half_.y && abs(lc.z) < half_.z) vA = 0.0;
  float d = distance(wp, camPos); vA *= smoothstep(0.6, 2.5, d) * (1.0 - smoothstep(box.x * 0.35, box.x * 0.5, d));
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const FS_RAIN = `uniform vec3 col; uniform float alpha; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(col, alpha * vA); }`;
const VS_SNOW = `
uniform float time, speed; uniform vec3 camPos, box, wind; uniform mat4 invCar; uniform vec3 half_; uniform float inCar, size;
attribute float seed; varying float vA;
void main(){
  vec3 off = vec3(wind.x * time + sin(time * 0.9 + seed * 6.28) * 0.6, -speed * time * (0.7 + 0.6 * fract(seed * 7.1)), wind.z * time + cos(time * 0.7 + seed * 4.1) * 0.6);
  vec3 o = camPos - box * 0.5;
  vec3 wp = o + mod(position + off - o, box);
  vec3 lc = (invCar * vec4(wp, 1.0)).xyz;
  vA = 1.0;
  if (inCar > 0.5 && abs(lc.x) < half_.x && lc.y > -0.2 && lc.y < half_.y && abs(lc.z) < half_.z) vA = 0.0;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float d = -mv.z; vA *= smoothstep(0.3, 1.2, d) * (1.0 - smoothstep(box.x * 0.35, box.x * 0.5, length(wp - camPos)));
  gl_PointSize = size * (0.6 + fract(seed * 13.7)) / max(0.5, d);
  gl_Position = projectionMatrix * mv;
}`;
const FS_SNOW = `uniform vec3 col; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float r = length(c); if (r > 0.5 || vA < 0.01) discard; gl_FragColor = vec4(col, (1.0 - r * 2.0) * 0.9 * vA); }`;

export class Weather {
  constructor(scene, tram, quality = 'high') {
    this.scene = scene; this.tram = tram; this.kind = 'clear'; this.t = 0; this.k = 0;
    const N = quality === 'low' ? 3500 : quality === 'mid' ? 6000 : 9000, box = new THREE.Vector3(46, 22, 46);
    this.box = box;
    const U = () => ({ time: { value: 0 }, speed: { value: 9 }, len: { value: 0.55 }, camPos: { value: new THREE.Vector3() }, box: { value: box }, wind: { value: new THREE.Vector3(1.2, 0, 0.6) }, invCar: { value: new THREE.Matrix4() }, half_: { value: new THREE.Vector3(1.4, 3.4, 4.5) }, inCar: { value: 0 }, col: { value: new THREE.Color(0.75, 0.8, 0.86) }, alpha: { value: 0.32 }, size: { value: 34 } });
    // yağmur: çizgi parçaları
    { const pos = new Float32Array(N * 6), tip = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { const x = Math.random() * box.x, y = Math.random() * box.y, z = Math.random() * box.z; pos.set([x, y, z, x, y, z], i * 6); tip[i * 2] = 0; tip[i * 2 + 1] = 1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
      this.rainU = U(); this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.rainU, vertexShader: VS_RAIN, fragmentShader: FS_RAIN, transparent: true, depthWrite: false }));
      this.rain.frustumCulled = false; this.rain.visible = false; this.rain.renderOrder = 5; scene.add(this.rain); }
    // kar: noktalar
    { const M = Math.round(N * 0.8), pos = new Float32Array(M * 3), seed = new Float32Array(M);
      for (let i = 0; i < M; i++) { pos.set([Math.random() * box.x, Math.random() * box.y, Math.random() * box.z], i * 3); seed[i] = Math.random(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
      this.snowU = U(); this.snowU.speed.value = 1.1; this.snowU.col.value.setRGB(0.95, 0.96, 1.0);
      this.snow = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.snowU, vertexShader: VS_SNOW, fragmentShader: FS_SNOW, transparent: true, depthWrite: false }));
      this.snow.frustumCulled = false; this.snow.visible = false; this.snow.renderOrder = 5; scene.add(this.snow); }
    this._glass();
  }
  // ön cam damla katmanı: cam düzleminin 1 cm içinde (orta düz bölüm)
  _glass() {
    const car = this.tram.cabCar, zN = car.L / 2 - 1.15, y0 = 1.16, y1 = 2.86, hw = 0.82;
    const c = document.createElement('canvas'); c.width = 512; c.height = 640; this.gc = c; this.gq = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; this.gtex = tex;
    const z0 = zN + noseFront(y0) - 0.012, z1 = zN + noseFront(y1) - 0.012;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([hw, y0, z0, -hw, y0, z0, -hw, y1, z1, hw, y0, z0, -hw, y1, z1, hw, y1, z1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); g.computeVertexNormals();
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0.9 });
    this.gm = new THREE.Mesh(g, m); this.gm.renderOrder = 8; this.gm.visible = false; car.g.add(this.gm);
    this.drops = []; this.flakes = 0; this._gT = 0;
    this.gW = { hw, y0, y1 }; this.wPrev = -1.1;
  }
  set(kind) { this.kind = kind; this.rain.visible = kind === 'rain'; this.snow.visible = kind === 'snow'; this.gm.visible = kind === 'rain' || kind === 'snow'; }
  update(dt, camera, camMode, game) {
    this.t += dt; const U = this.kind === 'snow' ? this.snowU : this.rainU;
    for (const u of [this.rainU, this.snowU]) { u.time.value = this.t; u.camPos.value.copy(camera.position); }
    // araç içi gizleme: kameranın bulunduğu modül
    const inside = camMode === 'cab' || camMode === 'in';
    const car = camMode === 'in' ? this.tram.cars[Math.min(this.tram.cars.length - 1, game.cam.inCar)] : this.tram.cars[0];
    for (const u of [this.rainU, this.snowU]) { u.inCar.value = inside ? 1 : 0; u.invCar.value.copy(car.g.matrix).invert(); u.half_.value.set(1.36, 3.4, car.L / 2 + 0.3); }
    // gece: yağmur daha koyu ama far ışığında parlar
    const night = game.sky ? game.sky.nightK : 0;
    this.rainU.col.value.setRGB(0.72, 0.77, 0.83).multiplyScalar(1 - night * 0.55); this.rainU.alpha.value = 0.3 - night * 0.08;
    this.snowU.col.value.setScalar(1 - night * 0.45);
    this._updateGlass(dt, game);
  }
  _updateGlass(dt, game) {
    if (!this.gm.visible) return;
    const d = game.dyn, v = Math.abs(d.v), rain = this.kind === 'rain', W = 512, H = 640, hw = this.gW.hw, yr = this.gW.y1 - this.gW.y0;
    // yeni damlalar: hızla artar
    const rate = (rain ? 14 : 5) * (1 + v * 0.12) * dt;
    for (let n = Math.floor(rate + Math.random()); n > 0 && this.drops.length < 420; n--) this.drops.push({ x: Math.random(), y: Math.random(), r: rain ? 1.5 + Math.random() * 4.5 : 2 + Math.random() * 3, age: 0, slide: rain && Math.random() < 0.3 ? 0.02 + Math.random() * 0.06 : 0 });
    // hava akımı: hızda yukarı ve kenarlara; dururken aşağı
    for (const p of this.drops) {
      p.age += dt;
      if (rain) { if (v > 4) { p.y += dt * (v - 4) * 0.012 * (p.r / 4); p.x += (p.x - 0.5) * dt * v * 0.004; } else p.y -= p.slide * dt; }
      else { if (p.age > 25) p.dead = true; }
    }
    // silecek süpürmesi: pivot (0.5, 0) – kol 1.05 m, açı sektörü (son ↔ şimdi)
    const wp = this.tram.cabCar.wiper, a = wp ? wp.rotation.z : -1.1, a0 = Math.min(a, this.wPrev), a1 = Math.max(a, this.wPrev); this.wPrev = a;
    if (game.wiper && a1 - a0 > 1e-4) for (const p of this.drops) { const px = (0.5 - p.x) * 2 * hw, py = p.y * yr, ang = Math.atan2(-px, py), dist = Math.hypot(px, py); if (dist < 1.08 && ang >= a0 - 0.05 && ang <= a1 + 0.05) p.dead = true; }
    this.drops = this.drops.filter(p => !p.dead && p.y < 1.02 && p.y > -0.02 && p.x > -0.02 && p.x < 1.02);
    // çiz (iki karede bir)
    this._gT -= dt; if (this._gT > 0) return; this._gT = 1 / 30;
    const q = this.gq; q.clearRect(0, 0, W, H);
    for (const p of this.drops) {
      const x = p.x * W, y = (1 - p.y) * H, r = p.r * (rain ? 1 : 1.1);
      if (rain) {
        const g = q.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(170,185,200,0.22)'); g.addColorStop(1, 'rgba(20,30,40,0.35)');
        q.fillStyle = g; q.beginPath(); q.ellipse(x, y, r * 0.85, r, 0, 0, 7); q.fill();
        if (p.slide && v < 4) { q.strokeStyle = 'rgba(200,210,220,0.12)'; q.lineWidth = r * 0.6; q.beginPath(); q.moveTo(x, y); q.lineTo(x, y - p.slide * 600); q.stroke(); }
      } else { q.fillStyle = `rgba(245,248,255,${Math.max(0, 0.75 - p.age / 30)})`; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); }
    }
    // silecek izi (yarım daire, hafif sis)
    if (game.wiper) { q.strokeStyle = 'rgba(200,210,220,0.05)'; q.lineWidth = 3; q.beginPath(); q.arc(W / 2, H, H * 0.98, Math.PI * 1.1, Math.PI * 1.9); q.stroke(); }
    this.gtex.needsUpdate = true;
  }
}
