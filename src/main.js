// Giriş: hat seçimi menüsü → M4 metro ya da T1 tramvay modülünü yükler.
const Q = new URLSearchParams(location.search);
const $ = id => document.getElementById(id);
import { gpuInfo } from './quality.js';
const S = Object.assign({ line: '', hour: 8.5, weather: 'clear', tramUnits: 2, quality: 'auto' }, JSON.parse(localStorage.getItem('railMenu') || '{}'));

function go(line) {
  S.line = line; localStorage.setItem('railMenu', JSON.stringify(S));
  const q = new URLSearchParams(location.search); q.set('line', line); q.set('q', S.quality || 'auto');
  if (line === 't1') { q.set('hour', S.hour); q.set('weather', S.weather); q.set('units', S.tramUnits); }
  location.search = q.toString();
}
function menu() {
  const L = $('loading'), gpu = gpuInfo();
  L.innerHTML = `<div class="start">
    <h1>İstanbul Raylı Sistemler</h1><p class="sub">Sürmek istediğin hattı seç</p>
    <div class="lines">
      <button class="line m4" id="pickM4"><span class="badge">M4</span><b>Kadıköy – Kartal</b><small>Metro · CAF dizisi · tünel · 16 istasyon</small></button>
      <button class="line t1" id="pickT1"><span class="badge">T1</span><b>Kabataş – Eminönü – Sirkeci</b><small>Tramvay · Alstom Citadis · Galata Köprüsü · 6 durak</small></button>
    </div>
    <div class="opts2">
      <label>Saat <select id="oHour">${[6, 7.5, 8.5, 12, 15, 17.5, 18.5, 20, 22.5].map(h => `<option value="${h}" ${+S.hour === h ? 'selected' : ''}>${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}</option>`).join('')}</select></label>
      <label>Hava (T1) <select id="oWx">${[['clear', 'Açık'], ['cloudy', 'Bulutlu'], ['rain', 'Yağmurlu'], ['snow', 'Karlı']].map(([k, t]) => `<option value="${k}" ${S.weather === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Tramvay dizisi <select id="oUnits"><option value="1" ${S.tramUnits == 1 ? 'selected' : ''}>Tek Citadis (33 m)</option><option value="2" ${S.tramUnits == 2 ? 'selected' : ''}>Çift Citadis (66 m)</option></select></label>
      <label>Grafik <select id="oQ">${[['auto', 'Otomatik'], ['high', 'Yüksek'], ['mid', 'Orta'], ['low', 'Düşük']].map(([k, t]) => `<option value="${k}" ${S.quality === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    </div>
    ${gpu.integrated ? `<p class="gpuwarn">Oyun dahili ekran kartında çalışıyor (${gpu.short}). Bilgisayarında ayrı bir ekran kartı (NVIDIA / AMD) varsa: Windows Ayarlar → Ekran → Grafik → tarayıcını seç → <b>Yüksek performans</b>, sonra tarayıcıyı yeniden başlat.</p>` : ''}
    <p class="hint">Oyun içinde Esc: tuşlar ve menü · Hat değiştirmek için Esc → Ana menü</p></div>`;
  $('oHour').onchange = e => { S.hour = +e.target.value; };
  $('oWx').onchange = e => { S.weather = e.target.value; };
  $('oUnits').onchange = e => { S.tramUnits = +e.target.value; };
  $('oQ').onchange = e => { S.quality = e.target.value; };
  $('pickM4').onclick = () => go('m4');
  $('pickT1').onclick = () => go('t1');
}
const line = Q.get('line');
if (line === 't1') import('./t1/main_t1.js').then(m => m.start()).catch(e => { console.error(e); $('loadTxt').textContent = 'Hata: ' + e.message; });
else if (line === 'm4' || Q.has('st') || Q.has('s') || Q.has('cam') || Q.has('liv')) import('./main_m4.js').then(m => m.start());
else menu();
