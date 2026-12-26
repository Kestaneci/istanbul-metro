// Grafik kalitesi: ekran kartını tanı → başlangıç kademesi; oyunda kare hızına göre kademeli düşür.
let _gpu = null;
export function gpuInfo() {
  if (_gpu) return _gpu;
  let name = '';
  try {
    const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl');
    const e = g && g.getExtension('WEBGL_debug_renderer_info');
    name = String(g ? (e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)) : '');
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { }
  const discrete = /nvidia|geforce|rtx|gtx|quadro|radeon\s*(rx|pro|r9|vii)|arc\(tm\)\s*a\d|arc a\d|apple m\d\s*(pro|max|ultra)/i.test(name);
  const mobile = /adreno|mali|powervr|apple gpu|videocore/i.test(name) || /android|iphone|ipad/i.test(navigator.userAgent);
  const integrated = !discrete && !mobile && /intel|uhd|iris|radeon\(tm\)\s*graphics|radeon graphics|vega|apple m\d/i.test(name);
  const tier = discrete ? 'high' : mobile ? 'low' : 'mid';
  const short = (name.split(',')[1] || name).replace(/\(0x.*$/, '').replace(/^ANGLE \(/, '').trim();
  _gpu = { name, short, discrete, integrated, mobile, tier };
  return _gpu;
}
// URL ?q= > kayıtlı ayar ('auto' ise ekran kartına göre)
export function pickQuality(Q, saved) {
  const q = Q.get('q') || saved || 'auto';
  return ['high', 'mid', 'low'].includes(q) ? q : gpuInfo().tier;
}
// Otomatik kalite: kare hızı hedefin altındaysa sıradaki (henüz uygulanmamış) adımı uygular.
// steps: [{ name, apply() → true ise uygulandı (false: zaten kapalı/yok, sıradakine geç), below?: yalnız fps bunun altındaysa }]
export class AutoQuality {
  constructor(steps, { target = 50, warm = 2.5, win = 2.5, off = false } = {}) { this.steps = steps; this.i = 0; this.t = -warm; this.n = 0; this.target = target; this.win = win; this.off = off; this.level = 0; }
  update(dt) {
    if (this.off || this.i >= this.steps.length) return;
    this.t += dt; if (this.t < 0) return; this.n++;
    if (this.t < this.win) return;
    const f = this.n / this.t; this.t = 0; this.n = 0;
    if (f >= this.target) return;
    while (this.i < this.steps.length) { const s = this.steps[this.i]; if (s.below && f >= s.below) return; this.i++; if (s.apply()) { this.level++; this.t = -0.8; console.log('otomatik kalite', this.level, s.name, f.toFixed(0) + ' fps'); break; } }
  }
}
// composer hedeflerinde MSAA kapat
export function msaaOff(composer) {
  if (!composer || !composer.renderTarget1.samples) return false;
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) { rt.samples = 0; rt.dispose(); }
  return true;
}
