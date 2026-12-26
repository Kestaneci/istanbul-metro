// Ekran üstü bilgiler + açılır mühendislik paneli + menü
import { M4_CONST } from './world_m4.js';

const $ = id => document.getElementById(id);
export class Hud {
  constructor() {
    this.el = $('hud'); this.eng = $('eng'); this.m = $('msg');
    this.mT = 0; this.tick = ''; this._t = 0;
  }
  msg(html, dur = 3, cls = '') { this.m.innerHTML = `<span class="${cls}">${html}</span>`; this.m.style.opacity = 1; this.mT = dur; }
  ticker(t) { this.tick = t; }
  toggleEng(on) { this.eng.classList.toggle('hidden', !on); }
  toggleMenu(game) {
    const mn = $('menu');
    if (mn.classList.contains('on')) { mn.classList.remove('on'); return; }
    if (game.helpHtml) { mn.innerHTML = game.helpHtml(); mn.classList.add('on'); $('mClose').onclick = () => mn.classList.remove('on'); const mm = $('mMenu'); if (mm) mm.onclick = () => { location.href = 'index.html'; }; return; }
    mn.innerHTML = `<div class="card"><h2>Duraklatıldı</h2>
      <div class="keys">
      <b>Sürüş</b><br>W / ↑ : kol ileri (çekiş)<br>S / ↓ : kol geri (fren)<br>N : nötr<br>Boşluk : acil fren (EB)<br>R : yön (İleri/Nötr/Geri)<br>
      <b>Kapılar</b><br>A : sol kapılar aç<br>D : sağ kapılar aç<br>C : kapıları kapat (ikazlı)<br>
      <b>Sinyal</b><br>H : ıslık-korna (istasyona giriş)<br>J : korna<br>L : farlar<br>K : kabin lambası<br>I : silecek<br>M : anons tekrarı<br>
      <b>Sistem</b><br>P : pantograf<br>B : ana şalter<br>X / F1 : mühendis paneli<br>T : zaman hızı<br>
      <b>Kamera</b><br>1 kokpit · 2 vagon içi (Q/E yürü) · 3 dış · 4 peron<br>Fare sürükle: bakış · Tekerlek: yakınlaştır · <b>Sağ tık basılı</b>: imlecin gösterdiği göstergeye yaklaş<br>Kokpitte düğmelere tıklayabilirsin.
      </div><p><button class="go" id="mClose">Devam</button></p></div>`;
    mn.classList.add('on');
    $('mClose').onclick = () => mn.classList.remove('on');
  }
  update(d, g, tr, fps) {
    const dt = 1 / 60;
    if (this.mT > 0) { this.mT -= dt; if (this.mT <= 0) this.m.style.opacity = 0; }
    this._t -= dt; if (this._t > 0) return; this._t = 0.1;
    const kmh = Math.abs(d.v * 3.6);
    const n = g.notchName, cls = n === 'EB' ? 'n-EB' : n[0] === 'P' ? 'n-P' : n[0] === 'B' ? 'n-B' : '';
    const ns = g.nextSt;
    let stopInfo = '';
    if (ns) {
      const mark = ns.s + tr.platformLen / 2 - 2, dist = mark - d.s;
      stopInfo = `Sonraki: <b>${ns.name}</b> · durma noktasına <b>${dist > 1000 ? (dist / 1000).toFixed(2) + ' km' : dist.toFixed(dist < 20 ? 1 : 0) + ' m'}</b>`;
    }
    // büyük "durağa kalan" göstergesi (üst orta)
    if (!this.dist) { this.dist = document.createElement('div'); this.dist.id = 'distBox'; document.body.appendChild(this.dist); }
    { let st = ns, mark = st ? st.s + tr.platformLen / 2 - 2 : 0, dist = mark - d.s;
      const here = g.currentSt && Math.abs(d.v) < 0.3 && Math.abs(g.currentSt.s + tr.platformLen / 2 - 2 - d.s) < 8;
      if (here && g.currentSt === st) { const nx = g.track.nextStation(mark + 12, 1); if (nx) { st = nx; mark = nx.s + tr.platformLen / 2 - 2; dist = mark - d.s; } }
      const bd = d.v * d.v / 1.8, warn = dist > 0 && bd > dist - 15 && Math.abs(d.v) > 1;
      const txt = !st ? '' : Math.abs(dist) >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.abs(dist) >= 100 ? dist.toFixed(0) + ' m' : dist.toFixed(1) + ' m';
      this.dist.className = warn ? 'warn' : dist < 0 ? 'over' : '';
      this.dist.innerHTML = st ? `<small>${here ? 'SONRAKİ DURAK' : 'DURAĞA KALAN'} · ${st.name}</small><b>${txt}</b>${warn ? '<em>FREN ZAMANI</em>' : ''}` : ''; }
    const doors = g.doorsOpen() ? '<span class="warn">KAPILAR AÇIK</span>' : 'Kapılar kapalı';
    const dir = g.dirSel === 1 ? 'İleri' : g.dirSel === 0 ? 'Nötr' : 'Geri';
    const warn = [];
    if (!g.pantoUp) warn.push('Pantograf aşağı'); if (!g.hscb) warn.push('Ana şalter açık'); if (d.slip > 0.3) warn.push('PATİNAJ/KAYMA'); if (g.ebPressed) warn.push('ACİL FREN BUTONU');
    if (Math.abs(d.latAcc) > 1.0) warn.push(`Yanal ivme ${d.latAcc.toFixed(1)} m/s²`);
    this.el.innerHTML = `<div class="row"><div class="spd">${kmh.toFixed(0)}<span class="unit">km/h</span></div><div class="notch ${cls}">${n}</div></div>
      <div class="info">${stopInfo}<br>${doors} · Yön: ${dir} · Yük: ${d.load} yolcu (%${Math.round(d.loadRatio * 100)}) · ${g.timeStr()}
      ${g.score.last ? `<br>Son durma: ${g.score.last.st} ${g.score.last.err >= 0 ? '+' : ''}${g.score.last.err.toFixed(2)} m · Puan ${g.score.total} · Konfor %${g.score.comfort.toFixed(0)}` : ''}
      ${warn.length ? `<br><span class="warn">${warn.join(' · ')}</span>` : ''}
      <br><span style="opacity:.6">Esc: tuşlar/menü</span></div>`;
    if (!this.eng.classList.contains('hidden')) {
      const bar = (v, max, col = '#3fa9f5') => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, v / max * 100))}%;background:${col}"></i></div>`;
      const tr_ = d.cmd > 0 ? d.cmd : 0, br = d.eb ? 1 : d.cmd < 0 ? -d.cmd : 0;
      this.eng.innerHTML = `<h3>Mühendis paneli (X)</h3>
        <span class="k">Çekiş komutu</span><span class="v">%${(tr_ * 100).toFixed(0)}</span>${bar(tr_, 1, '#2ecc71')}
        <span class="k">Fren komutu</span><span class="v">%${(br * 100).toFixed(0)}${d.eb ? ' (ACİL)' : ''}</span>${bar(br, 1, '#e67e22')}
        <span class="k">Katener gerilimi</span><span class="v">${d.lineV.toFixed(0)} V</span>${bar(d.lineV, 1800, '#f1c40f')}
        <span class="k">Hat akımı</span><span class="v">${d.current.toFixed(0)} A ${d.current < -5 ? '(rejeneratif)' : ''}</span>${bar(Math.abs(d.current), 2200, d.current < 0 ? '#9b59b6' : '#3fa9f5')}
        <span class="k">Çekiş gücü</span><span class="v">${(d.power / 1000).toFixed(0)} kW</span>
        <span class="k">İvme</span><span class="v">${d.a.toFixed(2)} m/s²</span>
        <span class="k">Fren silindiri</span><span class="v">${d.brakeCyl.toFixed(1)} bar</span>${bar(d.brakeCyl, 4.5, '#e74c3c')}
        <span class="k">Elektrikli fren</span><span class="v">${br > 0 && Math.abs(d.v) > 3.2 ? 'AKTİF' : 'pasif'}</span>
        <span class="k">Tutma freni</span><span class="v">${d.holding ? 'UYGULANDI' : 'serbest'}</span>
        <span class="k">Kütle</span><span class="v">${(d.mass / 1000).toFixed(1)} t</span>
        <span class="k">Yapışma (μ)</span><span class="v">${d.adhesion.toFixed(2)} ${d.slip > 0.3 ? '· KAYMA' : ''}</span>
        <span class="k">Eğim</span><span class="v">‰ ${(tr.grade(d.s) * 1000).toFixed(1)}</span>
        <span class="k">Viraj yarıçapı</span><span class="v">${Math.abs(tr.radius(d.s)) > 5000 ? 'düz' : Math.abs(tr.radius(d.s)) + ' m'}</span>
        <span class="k">Dever</span><span class="v">${(tr.cant(d.s) * 1000).toFixed(0)} mm</span>
        <span class="k">Yanal ivme</span><span class="v">${d.latAcc.toFixed(2)} m/s²</span>
        <span class="k">Motor sıcaklığı</span><span class="v">${d.motorTemp.toFixed(0)} °C</span>
        <span class="k">Konum (km)</span><span class="v">${(d.s / 1000).toFixed(3)}</span>
        <span class="k">Kilometre sayacı</span><span class="v">${(d.odometer / 1000).toFixed(2)} km</span>
        <span class="k">FPS</span><span class="v">${fps.toFixed(0)}</span>`;
    }
  }
}
