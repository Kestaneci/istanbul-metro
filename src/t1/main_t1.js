// İstanbul T1 tramvay sürüşü: Kabataş → Fındıklı → Tophane → Karaköy → (Galata Köprüsü) → Eminönü → Sirkeci.
import * as THREE from 'three';
import { Track } from '../track.js';
import { TrainDynamics, CITADIS } from '../physics.js';
import { Hud } from '../hud.js';
import { Passengers } from '../passengers.js';
import * as TEX from '../tex.js';
import { WorldT1, T1C } from './world_t1.js';
import { Tram, TRAM } from './tram.js';
import { TramCab } from './tramcab.js';
import { GameT1 } from './game_t1.js';
import { TramSound } from './sound_t1.js';
import { Traffic } from './traffic.js';
import { Weather } from './weather.js';
import { Sky } from './sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { pickQuality, AutoQuality, msaaOff } from '../quality.js';

const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
const setLoad = (t, p) => { $('loadTxt').textContent = t; $('loadBar').style.width = (p * 100) + '%'; };

export const settings = Object.assign({ quality: 'auto', hour: 8.5, fov: 72, vol: 0.9, eng: false, weather: 'clear', units: 2 }, JSON.parse(localStorage.getItem('t1set') || '{}'));
if (Q.has('hour')) settings.hour = +Q.get('hour');
if (Q.has('weather')) settings.weather = Q.get('weather');
if (Q.has('units')) settings.units = +Q.get('units');
const QN = pickQuality(Q); // high: MSAA×4+parlama+2048 gölge · mid: MSAA×2, 1024 gölge, uzak bina sınırı · low: son işlem/gölge yok

async function boot() {
  { const h = document.querySelector('#loading h1'); if (h) h.textContent = 'T1 Kabataş – Eminönü – Sirkeci'; }
  setLoad('Renderer…', 0.03);
  const canvas = $('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, QN === 'high' ? 1.5 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = QN !== 'low'; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
  TEX.setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xaabbcc, 300, 3000);
  const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 6000);
  let composer = null, bloom = null;
  if (QN !== 'low') {
    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: Q.has('nomsaa') ? 0 : QN === 'high' ? 4 : 2 });
    composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
    if (QN === 'high') { bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.28, 0.4, 0.9); composer.addPass(bloom); }
    composer.addPass(new OutputPass());
  }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } }
  addEventListener('resize', resize); resize();
  // gök + güneş
  const sky = new Sky(scene, renderer); sky.weather = settings.weather; sky.setShadowSize(QN === 'high' ? 2048 : 1024); sky.noEnv = QN === 'low';
  // ---------- veri ----------
  setLoad('Hat ve şehir verisi (OpenStreetMap)…', 0.08);
  const [data, cityData] = await Promise.all([fetch('src/data/t1_track.json').then(r => r.json()), fetch('src/data/t1_city.json').then(r => r.json())]);
  const track = new Track(data, { platformLen: T1C.P_LEN, designV: 50, underground: false });
  setLoad('Şehir, binalar, camiler, Galata Köprüsü…', 0.2);
  await new Promise(r => setTimeout(r, 20));
  const world = new WorldT1(scene, track, cityData, { quality: QN });
  setLoad('Citadis tramvayı…', 0.55);
  const units = Math.max(1, Math.min(2, settings.units || 2));
  const tram = new Tram({ units }); scene.add(tram.group);
  tram.group.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  tram.nCars = tram.cars.length; tram.livery = 'Citadis';
  tram.eye.set(0, TRAM.F + 0.2 + 1.42, tram.cars[0].L / 2 - 1.53); // konsol tamamen görünür, göstergeler yakın
  const dyn = new TrainDynamics(Object.assign({}, CITADIS, { emergDecel: 1.5 }));
  dyn.coupled = units;
  const startSt = track.stations.find(s => s.name === Q.get('st')) || track.stations[0];
  dyn.s = startSt.s + T1C.P_LEN / 2 - 2; if (Q.get('s')) dyn.s = +Q.get('s');
  tram.place(track, dyn.s, 1);
  setLoad('Sesler…', 0.62);
  const sound = new TramSound(); await sound.load((t, p) => setLoad(t, 0.62 + p * 0.2));
  const hud = new Hud();
  setLoad('Kabin…', 0.84);
  const cab = new TramCab(tram, dyn, sound);
  const plSide = st => st.type === 'island' ? 'L' : 'R';
  const doorS = (st, g) => { const mark = st.s + T1C.P_LEN / 2 - 2, out = []; for (const c of tram.cars) for (const z of c.def.doors) out.push(mark - (c.u0 + c.L / 2) + z); return out; };
  const pax = new Passengers(scene, track, world, { plY: T1C.PL_H, side: st => st.type === 'island' ? -1 : 1, doorSide: plSide, busy: ['Eminönü', 'Karaköy', 'Kabataş', 'Sirkeci'], wait: [1.7, 1.0, 1.3], edge: 1.6, alightX: 1.7, exitX: 3.0, exitAlong: 38, crowd: 60, doorS });
  const traffic = new Traffic(scene, world, track, { quality: QN });
  const weather = new Weather(scene, tram, QN); weather.set(settings.weather);
  const game = new GameT1({ track, world, train: tram, dyn, sound, hud, cab, pax, settings, weather: settings.weather });
  game.sky = sky; game.traffic = traffic; game.cab = cab; cab.game = game;
  // farlar + kabin ışıkları
  const heads = []; const zF = tram.cars[0].L / 2 - 0.1;
  for (const sx of [-0.75, 0.75]) { const sp = new THREE.SpotLight(0xf4f6ff, 0, 90, 0.42, 0.55, 1.2); sp.position.set(sx, 0.75, zF); sp.target.position.set(sx * 0.4, 0.0, zF + 30); tram.cabCar.g.add(sp); tram.cabCar.g.add(sp.target); heads.push(sp); }
  const cabLight = new THREE.PointLight(0xfff4e0, 0, 3.2, 2); cabLight.position.set(0, 2.55, tram.cars[0].L / 2 - 1.4); tram.cabCar.g.add(cabLight);
  const cabFill = new THREE.PointLight(0xfff2e2, 0.6, 3.6, 2); cabFill.position.set(0, 2.4, tram.cars[0].L / 2 - 1.2); tram.cabCar.g.add(cabFill);
  game.heads = heads; game.cabLight = cabLight; game.cabFill = cabFill;
  // ışık havuzu (gece: durak lambaları, köprü lambaları)
  const POOL_N = QN === 'low' ? 4 : QN === 'mid' ? 8 : 12, pool = [];
  for (let i = 0; i < POOL_N; i++) { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); scene.add(l); pool.push(l); }
  // ---------- kamera ----------
  const camS = { mode: Q.get('cam') || 'cab', yaw: 0, pitch: -0.3, pitch0: -0.3, dist: 26, oyaw: 2.6, opitch: 0.22, inCar: 1, inZ: 0, plat: null, fov: settings.fov, zoom: 0, zoomT: 0, zt: performance.now() };
  game.cam = camS;
  let drag = null;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // sağ tık basılı: imlecin gösterdiği yere yakınlaş (sürücü öne eğilir)
  const zAim = e => { const r = canvas.getBoundingClientRect(), nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((e.clientY - r.top) / r.height) * 2, t = Math.tan(camera.fov * Math.PI / 360); camS.zx = Math.atan(nx * t * camera.aspect); camS.zy = Math.atan(ny * t); };
  canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: 0, b: e.button }; canvas.setPointerCapture(e.pointerId); if (e.button === 2) { zAim(e); camS.zoomT = 1; return; } cab.pointerDown(e, camera, canvas); });
  canvas.addEventListener('pointermove', e => {
    cab.hover(e, camera, canvas); if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (cab.dragging) { cab.dragMove(dx, dy); return; }
    if (camS.mode === 'ext') { camS.oyaw -= dx * 0.005; camS.opitch = Math.max(-0.05, Math.min(1.35, camS.opitch + dy * 0.004)); }
    else { camS.yaw -= dx * 0.0035; camS.pitch = Math.max(-1.2, Math.min(1.0, camS.pitch - dy * 0.0035)); }
  });
  canvas.addEventListener('pointerup', e => { if (e.button === 2) { camS.zoomT = 0; drag = null; return; } if (drag && drag.moved < 6) cab.click(e, camera, canvas); cab.dragEnd(); drag = null; });
  canvas.addEventListener('wheel', e => { if (camS.mode === 'ext') camS.dist = Math.max(8, Math.min(220, camS.dist * (e.deltaY > 0 ? 1.1 : 0.9))); else if (!cab.wheel(e, camera, canvas)) { camS.fov = Math.max(30, Math.min(85, camS.fov + (e.deltaY > 0 ? 3 : -3))); } }, { passive: true });
  const keys = {};
  addEventListener('keydown', e => { if (e.repeat && !['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'KeyQ', 'KeyE'].includes(e.code)) return; keys[e.code] = true; game.key(e.code, true, e); });
  addEventListener('keyup', e => { keys[e.code] = false; game.key(e.code, false, e); });
  game.keys = keys;
  const tv = new THREE.Vector3(), tq = new THREE.Quaternion();
  function updateCamera() {
    const c0 = tram.cars[0];
    camera.near = 0.05;
    { const t = performance.now(), zdt = Math.min(0.1, (t - camS.zt) / 1000); camS.zt = t; camS.zoom += (camS.zoomT - camS.zoom) * Math.min(1, zdt * 9);
      const f = camS.fov + (Math.min(camS.fov, 30) - camS.fov) * camS.zoom; if (Math.abs(f - camera.fov) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
    if (camS.mode === 'cab') {
      tv.copy(tram.eye); tv.z += 0.22 * camS.zoom; tv.y -= 0.06 * camS.zoom; tv.applyMatrix4(c0.g.matrix); camera.position.copy(tv);
      tq.setFromRotationMatrix(c0.g.matrix); camera.quaternion.copy(tq); camera.rotateY(Math.PI + camS.yaw); camera.rotateX(camS.pitch);
      if (camS.zoom > 0.001) { camera.rotateY(-(camS.zx || 0) * camS.zoom); camera.rotateX((camS.zy || 0) * camS.zoom); }
      if (game.shake) { camera.position.x += (Math.random() - 0.5) * game.shake; camera.position.y += (Math.random() - 0.5) * game.shake; }
    } else if (camS.mode === 'in') {
      const car = tram.cars[Math.min(tram.cars.length - 1, camS.inCar)];
      tv.set(0, TRAM.F + 1.62, camS.inZ).applyMatrix4(car.g.matrix); camera.position.copy(tv);
      camera.quaternion.setFromRotationMatrix(car.g.matrix); camera.rotateY(Math.PI + camS.yaw); camera.rotateX(camS.pitch);
    } else if (camS.mode === 'ext') {
      const mid = tram.cars[Math.min(2, tram.cars.length - 1)];
      const ctr = new THREE.Vector3(0, 2.0, 0).applyMatrix4(mid.g.matrix), fwd = new THREE.Vector3(0, 0, 1).transformDirection(mid.g.matrix);
      const yaw0 = Math.atan2(fwd.x, fwd.z) + camS.oyaw, d = camS.dist;
      camera.position.set(ctr.x + Math.sin(yaw0) * Math.cos(camS.opitch) * d, ctr.y + Math.sin(camS.opitch) * d, ctr.z + Math.cos(yaw0) * Math.cos(camS.opitch) * d);
      const gy = world.city.hAt(camera.position.x, camera.position.z); if (camera.position.y < gy + 1.2) camera.position.y = gy + 1.2;
      camera.lookAt(ctr);
    } else if (camS.mode === 'plat') {
      const st = track.nextStation(dyn.s - 20, 1) || track.stations[0];
      if (camS.plat !== st.name) { camS.plat = st.name; const sd = st.type === 'island' ? -1 : 1; camS.platPos = world.worldAt(st.s + T1C.P_LEN / 2 - 3, sd * 2.6, T1C.PL_H + 1.65); camS.platLook = world.worldAt(st.s - 40, sd * 0.6, 1.4); }
      camera.position.copy(camS.platPos); camera.lookAt(camS.platLook); camera.rotateY(camS.yaw); camera.rotateX(camS.pitch);
    }
    camera.updateMatrixWorld();
  }
  let poolT = 0;
  function updatePool(dt, night) {
    poolT -= dt; if (poolT > 0) return; poolT = 0.2;
    const cp = camera.position, cand = [];
    if (night > 0.05) for (const l of world.lights) { const d = l.pos.distanceToSquared(cp); if (d < 140 * 140) cand.push([d, l]); }
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < pool.length; i++) { const c = cand[i]; if (!c) { pool[i].intensity = 0; continue; } const l = c[1]; pool[i].position.copy(l.pos); pool[i].color.setHex(l.color); pool[i].intensity = l.intensity * (l.night ? night : 1); pool[i].distance = l.dist; }
  }
  // otomatik kalite: hedefin altında sırayla parlama → MSAA → çözünürlük → gölge → uzak binalar → yansıma
  const setPR = pr => { if (renderer.getPixelRatio() <= pr + 0.01) return false; renderer.setPixelRatio(pr); resize(); return true; };
  const city = world.city;
  const aq = new AutoQuality([
    { name: 'parlama kapalı', apply: () => !!bloom && bloom.enabled && !(bloom.enabled = false) },
    { name: 'MSAA kapalı', apply: () => msaaOff(composer) },
    { name: 'çözünürlük 1.0', apply: () => setPR(Math.min(1, devicePixelRatio)) },
    { name: 'uzak binalar 1700 m', apply: () => { if (city.farD <= 1700) return false; city.farD = 1700; city._lodT = 0; return true; } },
    { name: 'gölge 1024', apply: () => { if (sky.sun.shadow.mapSize.x <= 1024) return false; sky.setShadowSize(1024); return true; } },
    { name: 'uzak binalar 1100 m', apply: () => { if (city.farD <= 1100) return false; city.farD = 1100; city._lodT = 0; return true; } },
    { name: 'gölge kapalı', apply: () => { if (sky.noShadow || !renderer.shadowMap.enabled) return false; sky.noShadow = true; return true; } },
    { name: 'yansıma kapalı', apply: () => { if (sky.noEnv) return false; sky.noEnv = true; return true; } },
    { name: 'çözünürlük 0.85', apply: () => setPR(0.85), below: 42 },
    { name: 'çözünürlük 0.7', apply: () => setPR(0.7), below: 30 },
  ], { target: 50, off: Q.has('noaq') });
  const autoQuality = dt => aq.update(dt);
  // ---------- döngü ----------
  let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 60;
  const fpsEl = document.createElement('div'); fpsEl.style.cssText = 'position:fixed;left:6px;top:4px;font:12px monospace;color:#8f8;pointer-events:none;z-index:9'; if (Q.has('fps')) document.body.appendChild(fpsEl);
  const focus = new THREE.Vector3();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; fpsEl.textContent = fps.toFixed(0) + ' fps · ' + renderer.info.render.calls + ' dc · ' + (renderer.info.render.triangles / 1000).toFixed(0) + 'k tri'; }
    const sub = 4; for (let i = 0; i < sub; i++) { game.step(dt / sub); dyn.step(dt / sub, track); }
    tram.update(dt, dyn.v);
    tram.place(track, dyn.s, 1, dt, dyn);
    if (dyn.derailed) game.derailVisual(dt);
    game.update(dt);
    const hour = game.clock / 3600;
    track.pos(dyn.s, focus);
    traffic.update(dt, game, focus);
    world.updateDynamic(game, dt);
    cab.update(dt);
    pax.update(dt, game);
    updateCamera();
    sky.update(hour, dt, camS.mode === 'ext' ? camera.position : focus, scene.fog);
    const night = sky.nightK;
    world.city.update(dt, night, settings.weather, camera.position);
    weather.update(dt, camera, camS.mode, game);
    tram.setSalonLights(game.salonOn && game.battery);
    tram.m.screen.opacity = camS.mode === 'cab' ? 0.12 : 0.38;
    for (const h of heads) h.intensity = game.battery ? (game.headMode === 0 ? 0 : game.headMode === 1 ? 26 : 70) * (0.3 + 0.7 * night) : 0;
    updatePool(dt, night);
    sound.update(dt, dyn, game, camS.mode, world.zoneAt(dyn.s)[2]);
    hud.update(dyn, game, track, fps);
    cab.renderCCTV(renderer, scene);
    renderer.info.reset();
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    autoQuality(dt);
  }
  window.G = { track, world, train: tram, tram, dyn, game, cab, sound, camera, renderer, scene, camS, pax, traffic, weather, sky, composer, settings };
  updateCamera(); sky.update(settings.hour, 0.016, focus, scene.fog);
  traffic.init(game, track.pos(dyn.s));
  setLoad('Hazır', 1);
  setTimeout(() => $('loading').style.display = 'none', 150);
  game.start();
  requestAnimationFrame(frame);
}
export function start() { boot().catch(e => { console.error(e); $('loadTxt').textContent = 'Hata: ' + e.message; }); }
