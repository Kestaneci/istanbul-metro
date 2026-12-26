// Prosedürel dokular (canvas). Fotoğraf kopyalanmaz; referans fotoğraflara bakılarak çizilir.
import * as THREE from 'three';

const cache = new Map();
export let ANISO = 8;
export function setAniso(a) { ANISO = a; }

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function toTex(c, { repeat = [1, 1], srgb = true, mip = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}
export function memo(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }

// gürültü lekeleri
function stains(g, w, h, r, n, col, a0, a1, rmin, rmax) {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, rad = rmin + r() * (rmax - rmin);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const a = a0 + r() * (a1 - a0);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}
function grain(g, w, h, r, amt) {
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const v = (r() - 0.5) * amt; d[i] += v; d[i + 1] += v; d[i + 2] += v; }
  g.putImageData(id, 0, 0);
}

// TBM tünel segment halkası: 1.5 m halka, 6 segment; koyu gri, su izleri, cıvata cepleri
export function tunnelConcrete() {
  return memo('tunnelConcrete', () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(7);
    g.fillStyle = '#77736c'; g.fillRect(0, 0, W, H);
    stains(g, W, H, r, 60, '30,28,25', 0.12, 0.38, 20, 90);
    stains(g, W, H, r, 40, '95,92,85', 0.1, 0.3, 15, 70);
    // dikey su/kireç izleri
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * H, l = 40 + r() * 160;
      g.strokeStyle = `rgba(${r() < 0.5 ? '25,24,22' : '140,135,120'},${0.12 + r() * 0.2})`; g.lineWidth = 1 + r() * 4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + l); g.stroke();
    }
    // halka derzleri (v yönünde: 1 doku = 3 m → 2 halka), segment derzleri (u yönünde)
    for (let k = 0; k < 2; k++) {
      const y = k * H / 2;
      // halka derzi: koyu oluk + kenar gölgesi/ışığı (derinlik)
      const gr = g.createLinearGradient(0, y, 0, y + 22); gr.addColorStop(0, 'rgba(10,9,8,0.55)'); gr.addColorStop(1, 'rgba(10,9,8,0)'); g.fillStyle = gr; g.fillRect(0, y, W, 22);
      const gr2 = g.createLinearGradient(0, y - 14, 0, y); gr2.addColorStop(0, 'rgba(200,195,185,0)'); gr2.addColorStop(1, 'rgba(200,195,185,0.22)'); g.fillStyle = gr2; g.fillRect(0, y - 14, W, 14);
      g.fillStyle = 'rgba(8,7,6,0.95)'; g.fillRect(0, y, W, 7);
    }
    g.strokeStyle = 'rgba(15,14,12,0.85)';
    g.lineWidth = 2;
    for (let k = 0; k < 2; k++) for (let j = 0; j < 3; j++) {
      const x = ((j + (k % 2) * 0.5) / 3) * W;
      g.beginPath(); g.moveTo(x, k * H / 2); g.lineTo(x, (k + 1) * H / 2); g.stroke();
    }
    // cıvata cepleri
    g.fillStyle = 'rgba(20,19,17,0.9)';
    for (let k = 0; k < 2; k++) for (let j = 0; j < 6; j++) {
      const x = (j / 6 + 0.08) * W, y = k * H / 2 + 6; g.fillRect(x, y, 10, 7); g.fillRect(x, y + H / 2 - 20, 10, 7);
    }
    grain(g, W, H, r, 22);
    return toTex(c);
  });
}
// kaba püskürtme beton (istasyon tonozu, tünel bağlantıları)
export function shotcrete(tint = '#3d3c39') {
  return memo('shot' + tint, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(11);
    g.fillStyle = tint; g.fillRect(0, 0, W, H);
    stains(g, W, H, r, 140, '20,20,18', 0.12, 0.4, 6, 50);
    stains(g, W, H, r, 80, '100,98,92', 0.08, 0.25, 6, 40);
    grain(g, W, H, r, 40);
    return toTex(c);
  });
}
export function slabConcrete() {
  return memo('slab', () => {
    const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(5);
    g.fillStyle = '#5b5852'; g.fillRect(0, 0, W, H);
    stains(g, W, H, r, 50, '25,24,22', 0.2, 0.5, 8, 50);
    stains(g, W, H, r, 20, '70,55,40', 0.1, 0.3, 8, 40); // pas lekesi
    grain(g, W, H, r, 30);
    return toTex(c);
  });
}
// çift bloklu travers / beton blok
export function rustSteel() {
  return memo('rust', () => {
    const W = 64, H = 64, c = canvas(W, H), g = c.getContext('2d'), r = rnd(3);
    g.fillStyle = '#5a4535'; g.fillRect(0, 0, W, H);
    stains(g, W, H, r, 30, '90,60,40', 0.3, 0.6, 3, 12); grain(g, W, H, r, 30);
    return toTex(c);
  });
}

// istasyon seramiği: büyük formatlı krem karo (60x120), derzler
export function wallTile(base = '#e8e2d2', joint = '#bdb6a6', cols = 2, rows = 4, seed = 1) {
  return memo('tile' + base + joint + cols + rows + seed, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    const tw = W / cols, th = H / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const v = (r() - 0.5) * 10;
      g.fillStyle = shade(base, v); g.fillRect(i * tw, j * th, tw, th);
      // hafif parlama gradyanı
      const gr = g.createLinearGradient(i * tw, j * th, i * tw + tw, j * th + th);
      gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.05)');
      g.fillStyle = gr; g.fillRect(i * tw, j * th, tw, th);
    }
    g.strokeStyle = joint; g.lineWidth = 3;
    for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * tw, 0); g.lineTo(i * tw, H); g.stroke(); }
    for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * th); g.lineTo(W, j * th); g.stroke(); }
    return toTex(c);
  });
}
export function shade(hex, v) {
  const n = parseInt(hex.slice(1), 16);
  const cl = x => Math.max(0, Math.min(255, Math.round(x)));
  return `rgb(${cl((n >> 16) + v)},${cl(((n >> 8) & 255) + v)},${cl((n & 255) + v)})`;
}
// zemin taşı: bej/gri granit karolar
export function floorStone(base = '#c9c1b2', size = 4, seed = 3) {
  return memo('floor' + base + size + seed, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    const t = W / size;
    for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) {
      g.fillStyle = shade(base, (r() - 0.5) * 14); g.fillRect(i * t, j * t, t, t);
      for (let k = 0; k < 140; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,55,50' : '255,250,240'},${0.06 + r() * 0.12})`; g.fillRect(i * t + r() * t, j * t + r() * t, 1 + r() * 3, 1 + r() * 3); }
    }
    g.strokeStyle = 'rgba(90,85,78,0.6)'; g.lineWidth = 2;
    for (let i = 0; i <= size; i++) { g.beginPath(); g.moveTo(i * t, 0); g.lineTo(i * t, H); g.stroke(); g.beginPath(); g.moveTo(0, i * t); g.lineTo(W, i * t); g.stroke(); }
    stains(g, W, H, r, 12, '120,110,95', 0.05, 0.12, 20, 80);
    return toTex(c);
  });
}
// sarı hissedilebilir (kabartmalı) yüzey
export function tactile() {
  return memo('tactile', () => {
    const W = 128, H = 128, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#e8b81e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const x = 10 + i * 21.5, y = 10 + j * 21.5;
      const gr = g.createRadialGradient(x - 2, y - 2, 1, x, y, 8);
      gr.addColorStop(0, '#fbe27a'); gr.addColorStop(1, '#c7960c');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(120,90,10,0.6)'; g.strokeRect(0, 0, W, H);
    return toTex(c);
  });
}
// mozaik panel (istasyona özel renk vurgusu)
export function mosaic(colors, seed = 9, n = 24) {
  return memo('mos' + colors.join() + seed, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    const t = W / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      // dalgalı desen: kolonlara göre renk geçişi
      const f = (Math.sin(i * 0.35 + j * 0.12) + Math.sin(j * 0.27 - i * 0.1) + 2) / 4 + (r() - 0.5) * 0.35;
      const k = Math.max(0, Math.min(colors.length - 1, Math.floor(f * colors.length)));
      g.fillStyle = shade(colors[k], (r() - 0.5) * 24); g.fillRect(i * t + 1, j * t + 1, t - 2, t - 2);
    }
    return toTex(c);
  });
}
// dama (Ünalan: turuncu/kahve/krem kareler)
export function checker(colors, cols = 6, rows = 6, seed = 4) {
  return memo('chk' + colors.join() + cols + rows + seed, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    const tw = W / cols, th = H / rows;
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      g.fillStyle = shade(colors[Math.floor(r() * colors.length)], (r() - 0.5) * 8); g.fillRect(i * tw, j * th, tw, th);
    }
    g.strokeStyle = 'rgba(80,70,60,0.5)'; g.lineWidth = 2;
    for (let i = 0; i <= cols; i++) { g.beginPath(); g.moveTo(i * tw, 0); g.lineTo(i * tw, H); g.stroke(); }
    for (let j = 0; j <= rows; j++) { g.beginPath(); g.moveTo(0, j * th); g.lineTo(W, j * th); g.stroke(); }
    return toTex(c);
  });
}
// ahşap panel (Ayrılık Çeşmesi)
export function wood(base = '#b27a45', seed = 6) {
  return memo('wood' + base + seed, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) {
      const y = r() * H; g.strokeStyle = `rgba(${r() < 0.5 ? '80,45,20' : '220,170,110'},${0.08 + r() * 0.15})`; g.lineWidth = 1 + r() * 2;
      g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3); g.stroke();
    }
    g.strokeStyle = 'rgba(60,35,15,0.7)'; g.lineWidth = 3;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(0, k * H / 4); g.lineTo(W, k * H / 4); g.stroke(); }
    return toTex(c);
  });
}
// tavan paneli (krem metal panel + derz)
export function ceilingPanel(base = '#d9d2c1') {
  return memo('ceil' + base, () => {
    const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d'), r = rnd(2);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(255,255,255,${r() * 0.05})`; g.fillRect(r() * W, r() * H, 2, 2); }
    g.strokeStyle = 'rgba(120,112,98,0.7)'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
    // perfore ızgara
    g.fillStyle = 'rgba(110,100,90,0.18)';
    for (let i = 8; i < W; i += 8) for (let j = 8; j < H; j += 8) g.fillRect(i, j, 1.5, 1.5);
    return toTex(c);
  });
}

// istasyon adı tabelası: beyaz zemin, solda M4 rozeti, kırmızı-macenta alt şerit
export function stationSign(name, opts = {}) {
  return memo('sign' + name + (opts.w || ''), () => {
    const W = 1024, H = 192, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e1176f'; g.fillRect(0, H - 26, W, 26);
    // M4 rozeti
    g.fillStyle = '#e1176f'; g.beginPath(); g.arc(90, 82, 54, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 58px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M4', 90, 85);
    g.fillStyle = '#1d1d1b'; g.textAlign = 'left';
    let fs = 96; g.font = `bold ${fs}px Arial`;
    while (g.measureText(name.toLocaleUpperCase('tr')).width > W - 210 && fs > 40) { fs -= 4; g.font = `bold ${fs}px Arial`; }
    g.fillText(name.toLocaleUpperCase('tr'), 170, 86);
    return toTex(c, { repeat: [1, 1] });
  });
}
// genel yazı paneli
export function textPanel(lines, { w = 512, h = 128, bg = '#111', fg = '#fff', font = 'bold 44px Arial', align = 'center' } = {}) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = font; g.textAlign = align; g.textBaseline = 'middle';
  const n = lines.length; lines.forEach((l, i) => g.fillText(l, align === 'center' ? w / 2 : 16, h * (i + 0.5) / n));
  return toTex(c, { mip: false });
}
// basit reklam panosu (kurmaca reklamlar)
const ADS = [
  ['#1f4e9e', '#ffd23f', 'İSTANBUL KART', 'Her yere tek kart'],
  ['#b5121b', '#ffffff', 'KADIKÖY FESTİVALİ', 'Hafta sonu Moda sahilinde'],
  ['#0d7a5f', '#ffffff', 'YEŞİL İSTANBUL', 'Toplu taşıma kullan, karbonu azalt'],
  ['#222222', '#f2c14e', 'KİTAP FUARI', 'TÜYAP · Kasım'],
  ['#6a1b9a', '#ffffff', 'BOĞAZ TURU', 'Şehir Hatları ile keşfet'],
  ['#e65100', '#ffffff', 'SİMİT & ÇAY', 'Her istasyonda sıcak'],
];
export function adPanel(i) {
  return memo('ad' + i, () => {
    const [bg, fg, t1, t2] = ADS[i % ADS.length];
    const W = 256, H = 384, c = canvas(W, H), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, bg); gr.addColorStop(1, shade(bg, -40));
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(W * 0.7, H * 0.35, 90, 0, 7); g.fill();
    g.fillStyle = fg; g.textAlign = 'center'; g.font = 'bold 30px Arial';
    wrap(g, t1, W / 2, H * 0.62, W - 30, 34); g.font = '18px Arial'; wrap(g, t2, W / 2, H * 0.82, W - 30, 22);
    return toTex(c);
  });
}
function wrap(g, text, x, y, mw, lh) {
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > mw && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = t; }
  g.fillText(line, x, yy);
}

// ======== istasyon v2 dokuları (fotoğraflara göre) ========
// büyük format parlak duvar karosu: bir doku = bir karo (kenarlarda derz)
export function bigTile(base = '#f1f1ee', joint = '#c9cac6', seed = 1, sheen = 0.12) {
  return memo('bt' + base + joint + seed, () => {
    const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    // hafif seramik dalgalanması + parlama
    for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.025})`; g.beginPath(); g.ellipse(r() * W, r() * H, 20 + r() * 120, 8 + r() * 40, r() * 3, 0, 7); g.fill(); }
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, `rgba(255,255,255,${sheen})`); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(0,0,0,${sheen * 0.4})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = joint; g.lineWidth = 10; g.strokeRect(0, 0, W, H);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12);
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2; g.strokeRect(9, 9, W - 18, H - 18);
    return toTex(c);
  });
}
// cilalı granit zemin karosu (bir doku = bir karo)
export function granite(base = '#b5b4b0', seed = 3, dark = 0.5) {
  return memo('gr' + base + seed, () => {
    const W = 512, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 9000; k++) { const v = r(); g.fillStyle = v < 0.45 ? `rgba(40,38,36,${0.15 + r() * 0.35 * dark})` : v < 0.8 ? `rgba(255,255,250,${0.1 + r() * 0.3})` : `rgba(120,105,95,${0.2 + r() * 0.3})`; const s = 1 + r() * 3.2; g.fillRect(r() * W, r() * H, s, s); }
    const gr = g.createRadialGradient(W * 0.3, H * 0.3, 10, W * 0.5, H * 0.5, W * 0.7); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.06)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(70,68,64,0.75)'; g.lineWidth = 3; g.strokeRect(0, 0, W, H);
    return toTex(c);
  });
}
// asma tavan lamelleri (beyaz metal, uzun parçalar)
export function ceilPlank(base = '#eeeeea', seed = 2) {
  return memo('cpk' + base + seed, () => {
    const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d'), r = rnd(seed);
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 300; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.03})`; g.fillRect(r() * W, r() * H, 2, 2); }
    g.fillStyle = 'rgba(60,60,60,0.55)'; g.fillRect(0, 0, 3, H); g.fillRect(0, 0, W, 2);
    return toTex(c);
  });
}
// kırmızı bantlı istasyon adı tabelası (Kadıköy fotoğrafındaki gibi)
export function stationSignRed(name) {
  return memo('sgr' + name, () => {
    const W = 1536, H = 256, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#d0202e'; g.beginPath(); g.roundRect(150, 34, W - 180, H - 68, 26); g.fill();
    // metro logosu: beyaz zemin üstünde kırmızı daire + M
    g.fillStyle = '#d0202e'; g.beginPath(); g.arc(88, H / 2, 64, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 14; g.lineJoin = 'round'; g.beginPath(); g.moveTo(58, 160); g.lineTo(58, 96); g.lineTo(88, 136); g.lineTo(118, 96); g.lineTo(118, 160); g.stroke();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const t = name.toLocaleUpperCase('tr'); let fs = 120; g.font = `bold ${fs}px Arial`;
    while (g.measureText(t).width > W - 300 && fs > 50) { fs -= 4; g.font = `bold ${fs}px Arial`; }
    g.fillText(t, 200, H / 2 + 6);
    // M4 rozeti sağda
    g.fillStyle = '#e4007c'; g.beginPath(); g.roundRect(W - 150, 70, 100, 116, 18); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 58px Arial'; g.textAlign = 'center'; g.fillText('M4', W - 100, H / 2 + 4);
    return toTex(c);
  });
}
// kapı bölgesi zemin etiketi ("Bu alanda beklemeyiniz" + yeşil oklar)
export function doorDecal() {
  return memo('doorDecal', () => {
    const W = 512, H = 256, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#f2c230'; g.beginPath(); g.roundRect(4, 4, W - 8, H - 8, 18); g.fill();
    g.strokeStyle = '#1a1a1a'; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#1a1a1a'; g.font = 'bold 46px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Bu alanda', W / 2, 82); g.fillText('beklemeyiniz!', W / 2, 136);
    const arr = (x, dir) => { g.fillStyle = '#1e9e43'; g.save(); g.translate(x, 205); g.scale(dir, 1); g.beginPath(); g.moveTo(-40, -14); g.lineTo(10, -14); g.lineTo(10, -30); g.lineTo(44, 0); g.lineTo(10, 30); g.lineTo(10, 14); g.lineTo(-40, 14); g.closePath(); g.fill(); g.restore(); };
    arr(110, -1); arr(W - 110, 1);
    return toTex(c);
  });
}
// "Lütfen önce inenlere öncelik tanıyınız" şerit etiketi
export function priorityDecal() {
  return memo('prioDecal', () => {
    const W = 1024, H = 128, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, W, H); g.fillStyle = '#1a1a1a'; g.font = 'bold 52px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Lütfen önce inenlere öncelik tanıyınız', W / 2, H / 2 + 2);
    return toTex(c);
  });
}
// M4 hat şeması (duvar paneli)
export function lineMap(cur) {
  return memo('lmap' + cur, () => {
    const st = ['Kadıköy', 'Ayrılık Çeşmesi', 'Acıbadem', 'Ünalan', 'Göztepe', 'Yenisahra', 'Kozyatağı', 'Bostancı', 'Küçükyalı', 'Maltepe', 'Huzurevi', 'Gülsuyu', 'Esenkent', 'Hastane-Adliye', 'Soğanlık', 'Kartal', 'Yakacık', 'Pendik', 'Tavşantepe', 'Fevzi Çakmak', 'Yayalar', 'Kurtköy', 'Sabiha Gökçen'];
    const W = 2048, H = 512, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e4007c'; g.beginPath(); g.roundRect(30, 26, 110, 70, 14); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 50px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M4', 85, 63);
    g.fillStyle = '#222'; g.textAlign = 'left'; g.font = 'bold 44px Arial'; g.fillText('Kadıköy – Sabiha Gökçen Havalimanı', 165, 63);
    const x0 = 80, x1 = W - 80, y = 300;
    g.strokeStyle = '#e4007c'; g.lineWidth = 22; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    st.forEach((n, i) => {
      const x = x0 + (x1 - x0) * i / (st.length - 1), here = n === cur;
      g.fillStyle = '#fff'; g.strokeStyle = here ? '#1a1a1a' : '#e4007c'; g.lineWidth = here ? 10 : 7; g.beginPath(); g.arc(x, y, here ? 22 : 15, 0, 7); g.fill(); g.stroke();
      g.save(); g.translate(x - 6, y - 36); g.rotate(-0.75); g.fillStyle = here ? '#e4007c' : '#222'; g.font = (here ? 'bold 34px' : '28px') + ' Arial'; g.textAlign = 'left'; g.fillText(n, 0, 0); g.restore();
    });
    g.fillStyle = '#666'; g.font = '26px Arial'; g.textAlign = 'left'; g.fillText('Bulunduğunuz istasyon · You are here: ' + cur, 80, 430);
    return toTex(c);
  });
}
// asılı yön tabelası (siyah zemin, beyaz yazı, ok)
export function hangSign(lines, w = 1024, h = 192) {
  const c = canvas(w, h), g = c.getContext('2d');
  g.fillStyle = '#161a1f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2c230'; g.fillRect(0, h - 10, w, 10);
  g.fillStyle = '#fff'; g.textBaseline = 'middle';
  lines.forEach(([t, x, size, col, align], i) => { g.fillStyle = col || '#fff'; g.font = `bold ${size || 54}px Arial`; g.textAlign = align || 'left'; g.fillText(t, x, h * (i + 0.5) / lines.length); });
  return toTex(c, { mip: false });
}
