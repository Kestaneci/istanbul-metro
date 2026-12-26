// Gökyüzü kubbesi (gradyan + güneş + hale + bulut + yıldız), İstanbul için güneş konumu, ışık/sis/ortam güncellemesi.
import * as THREE from 'three';

const LAT = 41.03 * Math.PI / 180;
// gün (yılın günü), saat (yerel, UTC+3) → güneş yönü (x doğu, y yukarı, z güney)
export function sunDir(hour, doy, out = new THREE.Vector3()) {
  const dec = -23.44 * Math.PI / 180 * Math.cos(2 * Math.PI / 365 * (doy + 10));
  const B = 2 * Math.PI * (doy - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B); // dakika
  const solar = hour - 3 + (28.98 / 15) + eot / 60; // UTC+3, boylam 28.98
  const H = (solar - 12) * 15 * Math.PI / 180;
  const sinAlt = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H);
  const alt = Math.asin(sinAlt);
  const cosAz = (Math.sin(dec) - Math.sin(alt) * Math.sin(LAT)) / (Math.cos(alt) * Math.cos(LAT));
  let az = Math.acos(Math.max(-1, Math.min(1, cosAz))); if (H > 0) az = 2 * Math.PI - az; // kuzeyden saat yönü
  return out.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}

const vert = `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position,1.0)).xyz - cameraPosition); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`;
const frag = `
uniform vec3 sunDir, zenith, horizon, sunCol, groundCol; uniform float dayK, starsK, cloud, time, sunK;
varying vec3 vDir;
float hash(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = hash(vec3(i,0.)), b = hash(vec3(i+vec2(1,0),0.)), c = hash(vec3(i+vec2(0,1),0.)), d = hash(vec3(i+vec2(1,1),0.)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i=0;i<5;i++){ v += a*n2(p); p = p*2.03 + 7.1; a *= 0.5; } return v; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  float hk = pow(max(h, 0.0), 0.42);
  vec3 col = mix(horizon, zenith, hk);
  float cs = dot(d, sunDir);
  // gün batımı kızıllığı: güneş tarafında ufuk
  float sunLow = clamp(1.0 - sunDir.y * 4.0, 0.0, 1.0) * dayK;
  col = mix(col, sunCol * 1.15, sunLow * exp(-abs(h) * 6.0) * pow(max(cs * 0.5 + 0.5, 0.0), 3.0) * 0.8);
  // hale + güneş diski
  col += sunCol * (pow(max(cs, 0.0), 220.0) * 1.6 + pow(max(cs, 0.0), 12.0) * 0.22) * sunK;
  col += sunCol * smoothstep(0.99975, 0.9999, cs) * 18.0 * sunK;
  // bulutlar
  if (cloud > 0.01 && h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(time * 0.004, time * 0.0015);
    float c = fbm(uv * 1.3);
    float cov = smoothstep(1.0 - cloud * 0.95, 1.0 - cloud * 0.95 + 0.35, c);
    vec3 cc = mix(vec3(0.62, 0.64, 0.67) * (0.25 + 0.75 * dayK), vec3(1.0) * (0.15 + 0.95 * dayK), clamp(c * 1.3 - 0.2, 0.0, 1.0));
    cc += sunCol * pow(max(cs, 0.0), 6.0) * 0.4 * sunK;
    col = mix(col, cc, cov * smoothstep(0.0, 0.18, h) * 0.95);
  }
  // yıldızlar
  if (starsK > 0.01 && h > 0.0) { vec3 q = floor(d * 420.0); float s = hash(q); col += vec3(step(0.9975, s) * (0.5 + 0.5 * sin(time * 2.0 + s * 90.0))) * starsK * (1.0 - cloud); }
  // ufkun altı: deniz/yer pusu
  col = mix(col, groundCol, smoothstep(0.0, -0.08, h));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.u = { sunDir: { value: new THREE.Vector3(0, 1, 0) }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, groundCol: { value: new THREE.Color() }, dayK: { value: 1 }, starsK: { value: 0 }, cloud: { value: 0.25 }, time: { value: 0 }, sunK: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, fog: false });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    scene.add(this.mesh);
    // ışıklar
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 10; sc.far = 900;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x5a5448, 1.0); scene.add(this.hemi);
    this.amb = new THREE.AmbientLight(0xffffff, 0.05); scene.add(this.amb);
    // ortam yansıması için ayrı sahne
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat.clone()); this.envSky.material.uniforms = this.u; this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(renderer); this._envT = 999; this._envKey = '';
    this.doy = dayOfYear(new Date());
    this.nightK = 0; this.dayK = 1;
    this.weather = 'clear';
  }
  setShadowSize(n) { this.sun.shadow.mapSize.set(n, n); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
  update(hour, dt, focus, fog) {
    const u = this.u, d = sunDir(hour, this.doy, u.sunDir.value);
    const el = d.y;
    const dayK = THREE.MathUtils.smoothstep(el, -0.1, 0.12); // 0 gece – 1 gündüz
    const golden = THREE.MathUtils.smoothstep(el, -0.04, 0.05) * (1 - THREE.MathUtils.smoothstep(el, 0.08, 0.3));
    this.dayK = dayK; this.nightK = 1 - THREE.MathUtils.smoothstep(el, -0.12, 0.02);
    const wx = this.weather, overcast = wx === 'rain' ? 0.85 : wx === 'snow' ? 0.8 : wx === 'cloudy' ? 0.55 : 0;
    u.dayK.value = dayK; u.starsK.value = this.nightK * (1 - overcast); u.time.value += dt; u.sunK.value = (1 - overcast * 0.95) * THREE.MathUtils.smoothstep(el, -0.03, 0.02);
    u.cloud.value = wx === 'clear' ? 0.28 : 0.45 + overcast * 0.55;
    const Z = new THREE.Color(), Hc = new THREE.Color(), S = new THREE.Color();
    Z.setRGB(0.10, 0.28, 0.62).lerp(new THREE.Color(0.012, 0.02, 0.05), 1 - dayK);
    Hc.setRGB(0.62, 0.74, 0.88).lerp(new THREE.Color(0.95, 0.55, 0.32), golden * 0.75).lerp(new THREE.Color(0.03, 0.045, 0.08), 1 - dayK);
    S.setRGB(1.0, 0.93, 0.82).lerp(new THREE.Color(1.0, 0.52, 0.22), golden);
    // bulutlu gece: şehir ışığıyla hafif turuncu-kahve, koyu
    const grey = new THREE.Color(0.055, 0.045, 0.038).lerp(new THREE.Color(0.55, 0.58, 0.62), dayK);
    Z.lerp(grey, overcast * 0.85); Hc.lerp(grey.clone().multiplyScalar(1.1), overcast * 0.8);
    u.zenith.value.copy(Z); u.horizon.value.copy(Hc); u.sunCol.value.copy(S); u.groundCol.value.copy(Hc).multiplyScalar(0.7);
    // güneş ışığı (golge kamerası odak noktasını izler)
    const sunI = 3.2 * THREE.MathUtils.smoothstep(el, -0.02, 0.18) * (1 - overcast * 0.82);
    this.sun.intensity = sunI; this.sun.color.copy(S);
    this.sun.castShadow = sunI > 0.25 && !this.noShadow;
    this.sun.position.copy(focus).addScaledVector(d, 420); this.sun.target.position.copy(focus);
    // gölge kamerası: tekselleri sabitle (kıpırtı olmasın)
    this.hemi.color.setRGB(0.62, 0.72, 0.9).lerp(new THREE.Color(0.08, 0.1, 0.16), 1 - dayK).lerp(grey, overcast * 0.6);
    this.hemi.groundColor.setRGB(0.36, 0.33, 0.29).multiplyScalar(0.25 + 0.75 * dayK);
    this.hemi.intensity = (0.55 + 0.5 * dayK + overcast * 0.6 * dayK) * (this.noEnv ? 1.18 : 1);
    this.amb.intensity = 0.04 + 0.05 * this.nightK;
    if (fog) { fog.color.copy(Hc).lerp(grey, 0.3); fog.near = wx === 'rain' ? 60 : wx === 'snow' ? 40 : 300; fog.far = wx === 'rain' ? 900 : wx === 'snow' ? 600 : 2600 + 600 * dayK; }
    this.mesh.position.copy(focus);
    // ortam haritası (yansıma): değişince yenile
    this._envT += dt;
    const key = (Math.round(hour * 4)) + wx;
    if (this.noEnv) { if (this.scene.environment) this.scene.environment = null; }
    else if (this._envT > 6 && key !== this._envKey) { this._envT = 0; this._envKey = key; const rt = this.pmrem.fromScene(this.envScene, 0.02, 0.1, 500); if (this._env) this._env.dispose(); this._env = rt; this.scene.environment = rt.texture; }
  }
}
export function dayOfYear(d) { const s = new Date(d.getFullYear(), 0, 0); return Math.floor((d - s) / 86400000); }
