// İstanbul Raylı Sistemler – M4 sürüş (faz 1)
import * as THREE from 'three';
import { Track } from './track.js';
import { WorldM4, M4_CONST } from './world_m4.js';
import { Train, CAR, LIVERIES } from './train.js';
import { TrainDynamics, CAF4 } from './physics.js';
import { Cab } from './cab.js';
import { Sound } from './audio.js';
import { Hud } from './hud.js';
import { Passengers } from './passengers.js';
import { Game } from './game.js';
import * as TEX from './tex.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const setLoad = (t, p) => { $('loadTxt').textContent = t; $('loadBar').style.width = (p * 100) + '%'; };

// ---------- ayarlar ----------
export const settings = Object.assign({ quality: 'high', livery: 'marti', units: 0, hour: 8.5, speedGame: 1, fov: 76, vol: 0.9, eng: false, touch: 'auto' }, JSON.parse(localStorage.getItem('m4set') || '{}'));
export function saveSettings() { localStorage.setItem('m4set', JSON.stringify(settings)); }

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, settings.quality === 'low' ? 1 : 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.info.autoReset = false;
TEX.setAniso(renderer.capabilities.getMaxAnisotropy() > 8 ? 8 : renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
scene.fog = new THREE.Fog(0x020202, 80, 520);
if (settings.fov === 70) settings.fov = 76;
const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 900);
scene.add(new THREE.AmbientLight(0x9aa4b0, 0.06));
const hemi = new THREE.HemisphereLight(0xfff1dd, 0x221d18, 0.05); scene.add(hemi);
// yansıma ortamı (parlak zemin, metal, cam) – düşük yoğunluk; tünelin karanlığını bozmaz
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = settings.quality === 'low' ? 0.08 : 0.16; }
// son işlem: MSAA + parlama (bloom) + hızda radyal hareket bulanıklığı + ton eşleme
const Qn = Q.get('q') || settings.quality;
let composer = null, bloom = null, blurPass = null;
const RadialBlur = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, strength: { value: 0 }, center: { value: new THREE.Vector2(0.5, 0.47) }, cameraNear: { value: 0.05 }, cameraFar: { value: 900 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `#include <packing>
    uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform float strength, cameraNear, cameraFar; uniform vec2 center; varying vec2 vUv;
    float far_(vec2 uv){ float z = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar); return smoothstep(2.4, 5.0, z); }
    void main(){ vec4 base = texture2D(tDiffuse, vUv); float m0 = far_(vUv); if (m0 < 0.01) { gl_FragColor = base; return; }
      vec2 d = vUv - center; float k = strength * smoothstep(0.04, 0.5, length(d)) * m0;
      vec4 c = base; float w = 1.0;
      for (int i = 1; i < 10; i++) { float t = float(i) / 9.0; vec2 uv = vUv - d * k * t; float wi = (1.0 - t * 0.6) * far_(uv); c += texture2D(tDiffuse, uv) * wi; w += wi; }
      gl_FragColor = c / w; }`,
};
if (Qn !== 'low') {
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: Q.has('nomsaa') ? 0 : Qn === 'high' ? 4 : 2 });
  rt.depthTexture = new THREE.DepthTexture(innerWidth, innerHeight); rt.depthTexture.type = THREE.UnsignedIntType;
  composer = new EffectComposer(renderer, rt);
  composer.renderTarget2.depthTexture = new THREE.DepthTexture(innerWidth, innerHeight); composer.renderTarget2.depthTexture.type = THREE.UnsignedIntType;
  composer.addPass(new RenderPass(scene, camera));
  blurPass = new ShaderPass(RadialBlur); composer.addPass(blurPass);
  if (Qn === 'high') { bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.45, 0.86); composer.addPass(bloom); }
  composer.addPass(new OutputPass());
}
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } }
addEventListener('resize', resize); resize();

// ışık havuzu (en yakın sabit sayıda nokta ışığı)
const POOL_N = settings.quality === 'low' ? 6 : settings.quality === 'mid' ? 10 : 14;
const pool = [];
for (let i = 0; i < POOL_N; i++) { const l = new THREE.PointLight(0xffffff, 0, 20, 1.5); scene.add(l); pool.push(l); }

// ---------- yükleme ----------
async function boot() {
  setLoad('Hat verisi (OpenStreetMap)…', 0.1);
  const data = await (await fetch('src/data/m4_track.json')).json();
  const track = new Track(data, { platformLen: M4_CONST.P_LEN, designV: 80 });
  setLoad('Tünel ve istasyonlar…', 0.3);
  const world = new WorldM4(scene, track, { range: settings.quality === 'low' ? 450 : 700 });
  const liv = Q.get('liv') || settings.livery;
  const units = +(Q.get('units') || settings.units || LIVERIES[liv].cars / 4);
  const train = new Train({ livery: liv, units });
  scene.add(train.group);
  const dyn = new TrainDynamics(CAF4);
  dyn.coupled = units;
  const kad = track.stations[0];
  const startSt = track.stations.find(s => s.name === Q.get('st')) || kad;
  dyn.s = startSt.s + M4_CONST.P_LEN / 2 - 2;
  if (Q.get('s')) dyn.s = +Q.get('s');
  train.place(track, dyn.s, 1);
  setLoad('Sesler…', 0.55);
  const sound = new Sound();
  await sound.load((t, p) => setLoad(t, 0.55 + p * 0.35));
  const hud = new Hud();
  const cab = new Cab(train, dyn, sound);
  train.onJoint = (i, b, v) => sound.joint(i, b, v);
  const pax = new Passengers(scene, track, world);
  const game = new Game({ track, world, train, dyn, sound, hud, cab, pax, settings });
  cab.game = game;
  // farlar
  const heads = [];
  for (const sx of [-0.9, 0.9]) {
    const sp = new THREE.SpotLight(0xf4f8ff, 60, 160, 0.5, 0.6, 1.0);
    sp.position.set(sx, 1.2, CAR.body / 2 + 1.2); sp.target.position.set(sx * 0.3, 0.6, CAR.body / 2 + 40);
    train.cabCar.g.add(sp); train.cabCar.g.add(sp.target); heads.push(sp);
  }
  const cabLight = new THREE.PointLight(0xfff4e0, 0, 3.5, 2); cabLight.position.set(0, 3.0, CAR.body / 2 - 0.9); train.cabCar.g.add(cabLight);
  // kabin dolgu ışığı (her zaman açık, loş): tavandan konsola – yüzeylerde gölgelenme
  const cabFill = new THREE.PointLight(0xfff2e2, 0.9, 4.2, 2); cabFill.position.set(0, CAR.floor + 2.02, CAR.body / 2 - 0.75); train.cabCar.g.add(cabFill);
  game.heads = heads; game.cabLight = cabLight; game.cabFill = cabFill;
  train.setHeadlights(1);

  // ---------- kamera ----------
  const camS = { mode: Q.get('cam') || 'cab', yaw: 0, pitch: -0.06, dist: 18, oyaw: 0.6, opitch: 0.25, inCar: 1, inZ: 0, plat: null };
  game.cam = camS;
  let drag = null;
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0, b: e.button }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    cab.hover(e, camera, canvas);
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (cab.dragging) { cab.dragMove(dx, dy); return; }
    if (camS.mode === 'ext') { camS.oyaw -= dx * 0.005; camS.opitch = Math.max(-0.2, Math.min(1.3, camS.opitch + dy * 0.004)); }
    else { camS.yaw -= dx * 0.0035; camS.pitch = Math.max(-1.2, Math.min(1.0, camS.pitch - dy * 0.0035)); }
  });
  canvas.addEventListener('pointerup', e => { if (drag && drag.moved < 6) cab.click(e, camera, canvas); cab.dragEnd(); drag = null; });
  canvas.addEventListener('pointerdown', e => cab.pointerDown(e, camera, canvas));
  canvas.addEventListener('wheel', e => { if (camS.mode === 'ext') camS.dist = Math.max(6, Math.min(120, camS.dist * (e.deltaY > 0 ? 1.1 : 0.9))); else if (cab.wheel(e, camera, canvas)) { } else { camera.fov = Math.max(30, Math.min(85, camera.fov + (e.deltaY > 0 ? 3 : -3))); camera.updateProjectionMatrix(); } }, { passive: true });
  const keys = {};
  addEventListener('keydown', e => { if (e.repeat && !['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'KeyQ', 'KeyE'].includes(e.code)) return; keys[e.code] = true; game.key(e.code, true, e); });
  addEventListener('keyup', e => { keys[e.code] = false; game.key(e.code, false, e); });
  game.keys = keys;

  const tmpM = new THREE.Matrix4(), tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  function updateCamera(dt) {
    const c0 = train.cars[0];
    if (camS.mode === 'cab') {
      const shake = game.shake;
      tmpV.copy(train.eye).applyMatrix4(c0.g.matrix);
      camera.position.copy(tmpV);
      tmpQ.setFromRotationMatrix(c0.g.matrix);
      camera.quaternion.copy(tmpQ);
      // model +z ileri; kamera −z'ye bakar → 180°
      camera.rotateY(Math.PI + camS.yaw); camera.rotateX(camS.pitch);
      if (shake) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; }
      camera.near = 0.05;
    } else if (camS.mode === 'in') {
      const car = train.cars[Math.min(train.cars.length - 1, camS.inCar)];
      tmpV.set(0, CAR.floor + 1.62, camS.inZ).applyMatrix4(car.g.matrix);
      camera.position.copy(tmpV);
      camera.quaternion.setFromRotationMatrix(car.g.matrix); camera.rotateY(Math.PI + camS.yaw); camera.rotateX(camS.pitch);
      camera.position.y += Math.sin(performance.now() / 300) * 0.002 * Math.min(1, Math.abs(dyn.v) / 10);
    } else if (camS.mode === 'ext') {
      const mid = train.cars[Math.min(1, train.cars.length - 1)];
      const ctr = new THREE.Vector3(0, 2, 6).applyMatrix4(c0.g.matrix);
      const fwd = new THREE.Vector3(0, 0, 1).transformDirection(c0.g.matrix);
      const yaw0 = Math.atan2(fwd.x, fwd.z) + camS.oyaw;
      // tünel içinde kamera tünelin içinde kalmalı → mesafe sınırı yok ama yanal sınır
      const d = camS.dist;
      const off = new THREE.Vector3(Math.sin(yaw0) * Math.cos(camS.opitch) * d, Math.sin(camS.opitch) * d, Math.cos(yaw0) * Math.cos(camS.opitch) * d);
      // yanal kaçış: hat ekseninden en çok 1.9 m (tünel), istasyonda 4 m
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      // hat başı/sonu: kamera tampon duvarın arkasına geçmesin
      { const sc = dyn.s + off.dot(fwd), lo = (world.bufferS || 8) + 1.5, hi = track.len - 2;
        if (sc < lo) off.addScaledVector(fwd, lo - sc); else if (sc > hi) off.addScaledVector(fwd, hi - sc); }
      const zone = world.zoneAt(dyn.s + off.dot(fwd))[2];
      const lat = off.dot(right), lo = zone === 'station' ? -5.6 : -1.5, hi = zone === 'station' ? 2.6 : 1.5;
      const cl = Math.max(lo, Math.min(hi, lat)); off.addScaledVector(right, cl - lat);
      const yMax = zone === 'station' ? 4.4 : 2.4, yMin = zone === 'station' && cl < -1.6 ? 0.9 : -0.6;
      off.y = Math.max(yMin, Math.min(yMax, off.y));
      camera.position.copy(ctr).add(off); camera.lookAt(ctr);
    } else if (camS.mode === 'plat') {
      const st = track.nextStation(dyn.s - 30, 1) || track.stations[0];
      if (camS.plat !== st.name) { camS.plat = st.name; camS.platPos = world.worldAt(st.s + M4_CONST.P_LEN / 2 - 6, -4.8, M4_CONST.PL_Y + 1.65); camS.platLook = world.worldAt(st.s - 40, -1.0, M4_CONST.PL_Y + 1.2); }
      camera.position.copy(camS.platPos); camera.lookAt(camS.platLook); camera.rotateY(camS.yaw); camera.rotateX(camS.pitch);
    }
  }
  // ---------- ışık havuzu ----------
  let poolT = 0; const lw = new THREE.Vector3();
  function updatePool(dt) {
    poolT -= dt; if (poolT > 0) return; poolT = 0.15;
    const cp = camera.position;
    const cand = [];
    for (const l of world.lights) { world.lightWorld(l, lw); const d = lw.distanceToSquared(cp); if (d < 160 * 160) cand.push([d, l, lw.clone()]); }
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < pool.length; i++) {
      const c = cand[i];
      if (!c) { pool[i].intensity = 0; continue; }
      const [, l, p] = c; pool[i].position.copy(p); pool[i].color.setHex(l.color); pool[i].intensity = l.intensity * (game.powerCut ? 0.08 : 1); pool[i].distance = l.dist;
    }
  }

  // ---------- otomatik kalite: düşük kare hızında çözünürlük → parlama → MSAA kademeli düşer ----------
  let aqT = 0, aqN = 0, aqLevel = 0;
  function autoQuality(dt) {
    if (settings.autoQ === false || Q.has('noaq')) return;
    aqT += dt; aqN++; if (aqT < 4) return;
    const f = aqN / aqT; aqT = 0; aqN = 0;
    if (f < 38 && aqLevel < 4) {
      aqLevel++;
      if (aqLevel === 1) renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
      else if (aqLevel === 2 && bloom) bloom.enabled = false;
      else if (aqLevel === 3) renderer.setPixelRatio(1);
      else if (aqLevel === 4) renderer.setPixelRatio(0.85);
      resize(); console.log('otomatik kalite seviyesi', aqLevel, f.toFixed(0) + ' fps');
    }
  }
  // ---------- döngü ----------
  let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 60;
  const fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;left:6px;top:4px;font:12px monospace;color:#8f8;pointer-events:none;z-index:9'; if (Q.has('fps')) document.body.appendChild(fpsEl);
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsEl.textContent = fps.toFixed(0) + ' fps · ' + renderer.info.render.calls + ' dc · ' + (renderer.info.render.triangles / 1000).toFixed(0) + 'k tri'; }
    const sub = 4; for (let i = 0; i < sub; i++) { game.step(dt / sub); dyn.step(dt / sub, track); }
    train.update(dt, dyn.v);
    train.place(track, dyn.s, 1, dt, dyn);
    if (dyn.derailed) game.derailVisual(dt);
    world.update(dyn.s, camera.position);
    world.updateDynamic(game, dt);
    game.update(dt);
    cab.update(dt);
    pax.update(dt, game);
    updateCamera(dt);
    updatePool(dt);
    sound.update(dt, dyn, game, camS.mode, world.zoneAt(dyn.s)[2]);
    hud.update(dyn, game, track, fps);
    cab.renderCCTV(renderer, scene);
    if (composer) {
      const vk = Math.abs(dyn.v) * 3.6;
      blurPass.uniforms.strength.value = (camS.mode === 'cab' || camS.mode === 'ext') && settings.blur !== false ? Math.max(0, Math.min(0.12, (vk - 20) / 65 * 0.12)) : 0;
      blurPass.enabled = blurPass.uniforms.strength.value > 0.002;
      blurPass.uniforms.tDepth.value = composer.readBuffer.depthTexture; blurPass.uniforms.cameraNear.value = camera.near; blurPass.uniforms.cameraFar.value = camera.far;
      renderer.info.reset();
      composer.render(dt);
    } else { renderer.info.reset(); renderer.render(scene, camera); }
    autoQuality(dt);
  }
  window.G = { track, world, train, dyn, game, cab, sound, camera, renderer, scene, camS, pax, composer, blurPass };
  // ilk parçaları hemen üret
  for (let i = 0; i < 6; i++) world.update(dyn.s, camera.position);
  setLoad('Hazır', 1);
  setTimeout(() => $('loading').style.display = 'none', 150);
  game.start();
  requestAnimationFrame(frame);
}
export function start() { boot().catch(e => { console.error(e); $('loadTxt').textContent = 'Hata: ' + e.message; }); }
