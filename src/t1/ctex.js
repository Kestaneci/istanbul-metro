// T1 şehir dokuları (tuvalde üretilir): İstanbul cephe atlası (gece pencere maskesi alfa kanalında), dükkân katı,
// asfalt, Arnavut kaldırımı, kaldırım taşı, tramvay yolu döşemesi, çatı, çim, su dalga normali.
import * as THREE from 'three';
import * as T from '../tex.js';

function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noiseFill(g, w, h, amt, r) { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0); }
function stains(g, w, h, r, n, col, a0, a1, s0, s1) { for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, rad = s0 + r() * (s1 - s0); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, col.replace('A', (a0 + r() * (a1 - a0)).toFixed(3))); gr.addColorStop(1, col.replace('A', '0')); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }

// ---------- cephe atlası ----------
// 8x8 hücre, her hücre 256 px = 1 kat (3.3 m) x 1 bölme (3.2 m). Satır 0-5: üst kat stilleri (her stil 8 varyant), satır 6-7: zemin kat dükkânları.
export const ATLAS_N = 8;
export const FACADE_STYLES = 6;
const PLASTER = ['#e8dcc4', '#d9c3a0', '#c98f6b', '#e4d7b0', '#bfc5c4', '#efe9df', '#d2a679', '#a9b8b0', '#dcb7a2', '#f0e2c2', '#9e8f80', '#c9c0b0'];
export function facadeAtlas() {
  return T.memo('t1facade', () => {
    const S = 256, N = ATLAS_N, c = T.canvas(S * N, S * N), g = c.getContext('2d');
    const r = rnd(77);
    const alpha = T.canvas(S * N, S * N), ga = alpha.getContext('2d'); ga.fillStyle = '#000'; ga.fillRect(0, 0, S * N, S * N);
    for (let row = 0; row < N; row++) for (let col = 0; col < N; col++) {
      const x0 = col * S, y0 = row * S;
      g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip();
      if (row < FACADE_STYLES) upperCell(g, ga, x0, y0, S, row, col, r);
      else shopCell(g, ga, x0, y0, S, row, col, r);
      g.restore();
    }
    // ince gren (pencere maskesi ayrı dokuda: canvas alfa ön-çarpımı rengi bozar)
    const im = g.getImageData(0, 0, S * N, S * N);
    for (let i = 0; i < im.data.length; i += 4) { const n = (r() - 0.5) * 14; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; }
    g.putImageData(im, 0, 0);
    const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = T.ANISO; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    const t = mk(c, true); t.userData.mask = mk(alpha, false);
    return t;
  });
}
function win(g, ga, x, y, w, h, frame, glassTone, r, opts = {}) {
  // pencere: söve, cam, kayıt, panjur/perde
  if (opts.lintel) { g.fillStyle = opts.lintel; g.fillRect(x - 10, y - 16, w + 20, 14); g.fillRect(x - 6, y + h, w + 12, 10); }
  if (opts.arch) { g.fillStyle = frame; g.beginPath(); g.ellipse(x + w / 2, y + 2, w / 2 + 6, w / 3, 0, Math.PI, 0); g.fill(); }
  g.fillStyle = frame; g.fillRect(x - 5, y - 5, w + 10, h + 10);
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, glassTone[0]); gr.addColorStop(1, glassTone[1]);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (opts.arch) { g.fillStyle = gr; g.beginPath(); g.ellipse(x + w / 2, y + 2, w / 2, w / 3 - 5, 0, Math.PI, 0); g.fill(); }
  // perde / stor
  const cur = r();
  if (cur < 0.45) { g.fillStyle = ['#e9e2d2', '#d8cfc0', '#bfb6a6', '#efe8dc'][r() * 4 | 0]; g.globalAlpha = 0.85; g.fillRect(x + 2, y + 2, w - 4, h * (0.2 + r() * 0.5)); g.globalAlpha = 1; }
  // kayıt
  g.strokeStyle = frame; g.lineWidth = 4; g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); if (h > 90) { g.moveTo(x, y + h * 0.33); g.lineTo(x + w, y + h * 0.33); } g.stroke();
  // yansıma
  g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(x, y + h * 0.7); g.lineTo(x + w * 0.6, y); g.lineTo(x + w * 0.8, y); g.lineTo(x, y + h * 0.95); g.fill();
  // gece maskesi
  ga.fillStyle = '#fff'; ga.fillRect(x, y, w, h);
  if (cur < 0.45) { ga.fillStyle = '#9a9a9a'; ga.fillRect(x + 2, y + 2, w - 4, h * 0.4); }
  // panjur (ahşap kepenk) bazen
  if (opts.shutter && r() < 0.5) { g.fillStyle = opts.shutter; for (const sx of [x - 5 - w * 0.45, x + w + 5]) { g.fillRect(sx, y - 3, w * 0.45, h + 6); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < h; k += 8) g.fillRect(sx, y + k, w * 0.45, 2); g.fillStyle = opts.shutter; } }
}
function upperCell(g, ga, x0, y0, S, style, v, r) {
  const base = PLASTER[(style * 3 + v) % PLASTER.length];
  g.fillStyle = base; g.fillRect(x0, y0, S, S);
  // sıva lekeleri, yağmur izi
  for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + r() * 0.04})`; const s = 10 + r() * 50; g.fillRect(x0 + r() * S, y0 + r() * S, s, s * (0.3 + r())); }
  const gl = [['#2c3a44', '#596b76'], ['#1f2a30', '#43525a'], ['#3a4850', '#7d8d96']][v % 3];
  const frame = ['#f4f1ea', '#e6e0d4', '#5b4a3a', '#ffffff', '#3d3a36'][(style + v) % 5];
  // kat silmesi (yatay bant)
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x0, y0 + S - 18, S, 10); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x0, y0 + S - 8, S, 4);
  if (style === 0) { // klasik Beyoğlu apartmanı: söveli uzun pencere, balkon (bazı varyant)
    win(g, ga, x0 + 72, y0 + 50, 112, 160, frame, gl, r, { lintel: 'rgba(255,255,255,0.35)', shutter: v % 2 ? null : '#6e5a42' });
    if (v % 3 === 0) { g.fillStyle = '#2b2b2b'; g.fillRect(x0 + 40, y0 + 196, S - 80, 6); for (let k = x0 + 44; k < x0 + S - 40; k += 12) g.fillRect(k, y0 + 160, 3, 40); g.fillRect(x0 + 40, y0 + 158, S - 80, 4); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 + 40, y0 + 202, S - 80, 10); }
  } else if (style === 1) { // modern beton apartman: geniş pencere, şerit
    g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(x0, y0 + 30, S, 6);
    win(g, ga, x0 + 30, y0 + 70, 196, 120, '#d9d9d6', gl, r, {});
    if (v % 2) { g.fillStyle = '#cfd2d3'; g.fillRect(x0, y0 + 196, S, 14); g.fillStyle = 'rgba(80,80,80,0.55)'; g.fillRect(x0, y0 + 210, S, 3); g.fillStyle = '#9ca1a3'; for (let k = x0; k < x0 + S; k += 16) g.fillRect(k, y0 + 160, 2, 40); g.fillRect(x0, y0 + 158, S, 3); }
  } else if (style === 2) { // tarihi taş han / Galata: kemerli pencere, kesme taş derzleri
    g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 2; for (let yy = y0; yy < y0 + S; yy += 32) { g.beginPath(); g.moveTo(x0, yy); g.lineTo(x0 + S, yy); g.stroke(); for (let xx = x0 + ((yy - y0) / 32 % 2) * 40; xx < x0 + S; xx += 80) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy + 32); g.stroke(); } }
    win(g, ga, x0 + 80, y0 + 70, 96, 140, '#4a4038', gl, r, { arch: true });
    g.fillStyle = '#2a2622'; for (let k = 0; k < 5; k++) g.fillRect(x0 + 84 + k * 22, y0 + 70, 3, 140); // demir parmaklık
  } else if (style === 3) { // ahşap cumbalı ev görünümü (renkli boya, dar pencereler)
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2; for (let yy = y0 + 6; yy < y0 + S; yy += 14) { g.beginPath(); g.moveTo(x0, yy); g.lineTo(x0 + S, yy); g.stroke(); }
    win(g, ga, x0 + 40, y0 + 60, 70, 140, '#f4efe6', gl, r, {}); win(g, ga, x0 + 146, y0 + 60, 70, 140, '#f4efe6', gl, r, {});
  } else if (style === 4) { // ofis / otel: cam giydirme cephe
    g.fillStyle = '#4d5c66'; g.fillRect(x0, y0, S, S);
    const gr = g.createLinearGradient(x0, y0, x0 + S, y0 + S); gr.addColorStop(0, '#5f7684'); gr.addColorStop(1, '#2c3a44'); g.fillStyle = gr; g.fillRect(x0 + 6, y0 + 20, S - 12, S - 48);
    g.fillStyle = '#8a969c'; g.fillRect(x0, y0 + S - 28, S, 28); g.fillRect(x0 + S / 2 - 3, y0, 6, S);
    ga.fillStyle = r() < 0.6 ? '#fff' : '#555'; ga.fillRect(x0 + 6, y0 + 20, S - 12, S - 48);
  } else { // neoklasik cephe: plaster, pilaster, alınlıklı pencere
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x0, y0, 22, S); g.fillRect(x0 + S - 22, y0, 22, S);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x0 + 22, y0, 4, S); g.fillRect(x0 + S - 26, y0, 4, S);
    win(g, ga, x0 + 80, y0 + 62, 96, 150, '#f1ece2', gl, r, { lintel: '#f3eee6' });
    g.fillStyle = '#f3eee6'; g.beginPath(); g.moveTo(x0 + 64, y0 + 46); g.lineTo(x0 + 128, y0 + 22); g.lineTo(x0 + 192, y0 + 46); g.fill();
  }
  // klima dış ünitesi / çanak anten (rastgele)
  if (r() < 0.22) { g.fillStyle = '#e6e6e2'; g.fillRect(x0 + 18, y0 + 150, 46, 34); g.fillStyle = '#9a9a96'; g.beginPath(); g.arc(x0 + 41, y0 + 167, 12, 0, 7); g.fill(); }
}
const SHOPS = ['BAKKAL', 'BÜFE', 'KAFE', 'ECZANE', 'LOKANTA', 'BALIK', 'TERZİ', 'OPTİK', 'DÖNER', 'SİMİT', 'BANKA', 'OTEL', 'BERBER', 'KUYUMCU', 'ÇAY EVİ', 'MARKET'];
function shopCell(g, ga, x0, y0, S, row, col, r) {
  // zemin kat: 1 bölme genişliğinde vitrin, üstte tabela, tente
  const k = (row - FACADE_STYLES) * ATLAS_N + col;
  g.fillStyle = ['#cfc6b6', '#7a6f62', '#bdb3a3', '#d8d2c6', '#5c5550', '#e6dfd0'][k % 6]; g.fillRect(x0, y0, S, S);
  const sign = ['#c0392b', '#1f5fa8', '#2e7d32', '#f2b705', '#6a1b9a', '#111', '#d35400', '#00796b'][k % 8];
  // tabela
  g.fillStyle = sign; g.fillRect(x0 + 8, y0 + 18, S - 16, 44);
  g.fillStyle = k % 8 === 3 ? '#111' : '#fff'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SHOPS[k % SHOPS.length], x0 + S / 2, y0 + 41);
  ga.fillStyle = '#ddd'; ga.fillRect(x0 + 8, y0 + 18, S - 16, 44);
  // vitrin
  const gr = g.createLinearGradient(x0, y0 + 70, x0, y0 + 240); gr.addColorStop(0, '#26323a'); gr.addColorStop(1, '#53636c');
  g.fillStyle = '#2a2a2a'; g.fillRect(x0 + 10, y0 + 66, S - 20, 186);
  g.fillStyle = gr; g.fillRect(x0 + 16, y0 + 72, S - 32, 176);
  // içerik (raflar, ürünler)
  for (let i = 0; i < 18; i++) { g.fillStyle = `hsl(${r() * 360},${30 + r() * 40}%,${35 + r() * 30}%)`; g.fillRect(x0 + 22 + r() * (S - 60), y0 + 120 + r() * 100, 8 + r() * 18, 8 + r() * 26); }
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.moveTo(x0 + 16, y0 + 200); g.lineTo(x0 + 120, y0 + 72); g.lineTo(x0 + 150, y0 + 72); g.lineTo(x0 + 16, y0 + 240); g.fill();
  ga.fillStyle = '#fff'; ga.fillRect(x0 + 16, y0 + 72, S - 32, 176);
  // kapı / kepenk (bazı hücreler kapalı kepenk)
  if (k % 5 === 2) { g.fillStyle = '#9aa0a3'; g.fillRect(x0 + 16, y0 + 72, S - 32, 176); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let yy = y0 + 76; yy < y0 + 248; yy += 7) g.fillRect(x0 + 16, yy, S - 32, 2); ga.fillStyle = '#000'; ga.fillRect(x0 + 16, y0 + 72, S - 32, 176); }
  else { g.strokeStyle = '#1b1b1b'; g.lineWidth = 6; g.strokeRect(x0 + 150, y0 + 100, 70, 148); }
  // tente
  if (k % 3 !== 1) { const ac = ['#b71c1c', '#1b5e20', '#0d47a1', '#e65100', '#4e342e'][k % 5]; for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? ac : '#f1ede4'; g.fillRect(x0 + 8 + i * (S - 16) / 8, y0 + 62, (S - 16) / 8 + 1, 14); } }
}

// ---------- zemin dokuları ----------
export function asphalt() {
  return T.memo('t1asphalt', () => {
    const S = 512, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(5);
    g.fillStyle = '#58595b'; g.fillRect(0, 0, S, S);
    const im = g.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 34 + (r() < 0.02 ? 30 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0);
    for (let k = 0; k < 30; k++) { const x = r() * S, y = r() * S, s = 20 + r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${r() < 0.5 ? '20,20,22' : '90,90,92'},${0.12 + r() * 0.15})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    // çatlak ve yama
    g.strokeStyle = 'rgba(15,15,15,0.5)'; g.lineWidth = 1.5; for (let k = 0; k < 10; k++) { g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y); for (let j = 0; j < 8; j++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
    for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(25,25,27,0.55)'; g.fillRect(r() * S, r() * S, 40 + r() * 80, 30 + r() * 60); }
    return T.toTex(c, { repeat: [1, 1] });
  });
}
export function cobble() { // Arnavut kaldırımı
  return T.memo('t1cobble', () => {
    const S = 512, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(9);
    g.fillStyle = '#4a4744'; g.fillRect(0, 0, S, S);
    const n = 16, cs = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * cs + (j % 2) * cs / 2 + (r() - 0.5) * 4, y = j * cs + (r() - 0.5) * 4, w = cs * (0.82 + r() * 0.12), h = cs * (0.8 + r() * 0.12);
      const v = 105 + r() * 60, gr = g.createRadialGradient(x + w * 0.4, y + h * 0.35, 1, x + w / 2, y + h / 2, w * 0.7);
      gr.addColorStop(0, `rgb(${v + 25},${v + 22},${v + 18})`); gr.addColorStop(1, `rgb(${v - 30},${v - 32},${v - 34})`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, (r() - 0.5) * 0.3, 0, 7); g.fill();
      if (x + w > S) { g.beginPath(); g.ellipse(x + w / 2 - S, y + h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); }
    }
    return T.toTex(c);
  });
}
export function paving(base = '#b9b3a8', size = 8, seed = 3) { // kaldırım taşı (kilitli parke)
  return T.memo('t1pave' + base + size, () => {
    const S = 512, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = '#6f6a62'; g.fillRect(0, 0, S, S);
    const cs = S / size;
    for (let j = 0; j < size; j++) for (let i = 0; i < size * 2; i++) {
      const x = i * cs / 2 + (j % 2) * cs / 4, y = j * cs;
      const v = (r() - 0.5) * 22; g.fillStyle = T.shade(base, v); g.fillRect(x + 2, y + 2, cs / 2 - 4, cs - 4);
    }
    noiseFill(g, S, S, 16, r);
    for (let k = 0; k < 25; k++) { const x = r() * S, y = r() * S, s = 10 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(30,25,20,${0.08 + r() * 0.12})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    return T.toTex(c);
  });
}
export function trackbed() { // tramvay yolu: gri beton plak + granit bordür, u = yanal (m/8), v = boyuna
  return T.memo('t1bed', () => {
    const S = 512, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(13);
    g.fillStyle = '#8a8680'; g.fillRect(0, 0, S, S);
    noiseFill(g, S, S, 26, r);
    // plak derzleri (her 2 m)
    g.fillStyle = 'rgba(40,38,35,0.55)'; for (let y = 0; y < S; y += S / 4) g.fillRect(0, y, S, 3);
    for (let x = 0; x < S; x += S / 4) g.fillRect(x, 0, 2, S);
    for (let k = 0; k < 40; k++) { const x = r() * S, y = r() * S, s = 10 + r() * 50, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${r() < 0.6 ? '35,32,30' : '150,148,140'},${0.1 + r() * 0.15})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    return T.toTex(c);
  });
}
export function roofTex() {
  return T.memo('t1roof', () => {
    const S = 256, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(21);
    g.fillStyle = '#7d7a75'; g.fillRect(0, 0, S, S); noiseFill(g, S, S, 30, r);
    for (let k = 0; k < 18; k++) { const x = r() * S, y = r() * S, s = 10 + r() * 40, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(40,38,35,${0.15 + r() * 0.2})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    return T.toTex(c);
  });
}
export function tileRoof() { // kiremit
  return T.memo('t1tile', () => {
    const S = 256, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(23);
    g.fillStyle = '#8e4a32'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) for (let x = (y / 16 % 2) * 8; x < S; x += 16) { const v = (r() - 0.5) * 40; g.fillStyle = `rgb(${160 + v},${80 + v * 0.6},${55 + v * 0.4})`; g.beginPath(); g.ellipse(x + 8, y + 10, 8, 9, 0, 0, Math.PI); g.fill(); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, y + 14, 16, 2); }
    return T.toTex(c);
  });
}
export function grass() {
  return T.memo('t1grass', () => {
    const S = 256, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(31);
    g.fillStyle = '#4f6e2f'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) { const v = r(); g.fillStyle = `rgba(${60 + v * 60},${90 + v * 70},${30 + v * 30},0.6)`; g.fillRect(r() * S, r() * S, 1, 2 + r() * 3); }
    return T.toTex(c);
  });
}
export function stone(base = '#c9c2b5', seed = 41) { // cami / kule kesme taşı
  return T.memo('t1stone' + base, () => {
    const S = 512, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 32) for (let x = ((y / 32) % 2) * 40; x < S + 80; x += 80) { g.fillStyle = T.shade(base, (r() - 0.5) * 22); g.fillRect(x - 80 + 2, y + 2, 76, 28); }
    noiseFill(g, S, S, 14, r);
    for (let k = 0; k < 40; k++) { const x = r() * S, y = r() * S, s = 8 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(40,35,30,${0.05 + r() * 0.12})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, 2 * s, 2 * s); }
    return T.toTex(c);
  });
}
export function lead() { // kurşun kubbe kaplaması
  return T.memo('t1lead', () => {
    const S = 256, c = T.canvas(S, S), g = c.getContext('2d'), r = rnd(43);
    g.fillStyle = '#7c878b'; g.fillRect(0, 0, S, S);
    for (let x = 0; x < S; x += 16) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 2, S); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 2, 0, 2, S); }
    noiseFill(g, S, S, 18, r);
    return T.toTex(c);
  });
}
// su için dalga normal haritası (ardışık sinüs + gürültü), döşenebilir
export function waterNormal() {
  return T.memo('t1waterN', () => {
    const S = 256, c = T.canvas(S, S), g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
    const h = new Float32Array(S * S), r = rnd(57);
    const waves = []; for (let i = 0; i < 26; i++) waves.push([1 + (r() * 9 | 0), (r() * 9 | 0) - 4, r() * 6.28, 0.3 + r() * 0.7]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const [a, b, p, amp] of waves) v += amp / (a + Math.abs(b)) * Math.sin(2 * Math.PI * (a * x + b * y) / S + p); h[y * S + x] = v; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = h[y * S + (x + 1) % S] - h[y * S + (x - 1 + S) % S], dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const nx = -dx * 2.2, ny = -dy * 2.2, nz = 1, L = Math.hypot(nx, ny, nz), i = (y * S + x) * 4;
      d[i] = (nx / L * 0.5 + 0.5) * 255; d[i + 1] = (ny / L * 0.5 + 0.5) * 255; d[i + 2] = (nz / L * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = T.ANISO; return t;
  });
}
// durak tabelası: beyaz zemin, mavi yazı, mavi çerçeve (Tophane fotoğrafı)
export function stopSign(name) {
  return T.memo('t1sign' + name, () => {
    const c = T.canvas(1024, 192), g = c.getContext('2d');
    g.fillStyle = '#1d3f8f'; g.beginPath(); g.roundRect(0, 0, 1024, 192, 34); g.fill();
    g.fillStyle = '#f7f7f5'; g.beginPath(); g.roundRect(10, 10, 1004, 172, 28); g.fill();
    g.fillStyle = '#1d3f8f'; g.font = 'bold 104px "Segoe UI", Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name.toLocaleUpperCase('tr'), 512, 100);
    return T.toTex(c, { mip: true });
  });
}
export function dirSign(left, right) { // mavi zemin beyaz yazı: ← Kabataş | Bağcılar →
  return T.memo('t1dir' + left + right, () => {
    const c = T.canvas(1024, 128), g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#1d3f8f'; g.fillRect(6, 6, 1012, 116);
    g.fillStyle = '#fff'; g.font = 'bold 60px "Segoe UI", Arial'; g.textBaseline = 'middle';
    g.textAlign = 'left'; g.fillText('← ' + left, 34, 66); g.textAlign = 'right'; g.fillText(right + ' →', 990, 66);
    g.fillRect(511, 22, 4, 84);
    return T.toTex(c);
  });
}
export function entranceSign(name) { // "T1 AKSARAY İSTASYONU" giriş başlığı
  return T.memo('t1ent' + name, () => {
    const c = T.canvas(1024, 160), g = c.getContext('2d');
    g.fillStyle = '#21409a'; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#e9ecf2'; g.fillRect(0, 104, 1024, 56);
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(22, 20, 88, 66, 12); g.fill(); g.fillStyle = '#21409a'; g.font = 'bold 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T1', 66, 55);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = 'bold 62px "Segoe UI", Arial'; g.fillText((name + ' İSTASYONU').toLocaleUpperCase('tr'), 132, 56);
    g.fillStyle = '#21409a'; g.font = 'bold 36px "Segoe UI", Arial'; g.textAlign = 'right'; g.fillText('Bağcılar →', 1000, 133);
    return T.toTex(c);
  });
}
export function speedSign(v) { // tramvay hız levhası: beyaz zemin, siyah kenar, sayı
  return T.memo('t1spd' + v, () => {
    const c = T.canvas(128, 160), g = c.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, 128, 160); g.fillStyle = '#f6f6f2'; g.fillRect(8, 8, 112, 144);
    g.fillStyle = '#111'; g.font = 'bold 74px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v), 64, 72);
    g.font = 'bold 20px Arial'; g.fillText('km/h', 64, 128);
    return T.toTex(c);
  });
}
export function adBoard(i) { return T.adPanel(i); }
