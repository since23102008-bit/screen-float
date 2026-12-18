// مدير النوافذ: فتح/غلق/تحريك/تكبير/ترتيب/شفافية — DOM + زجاج، بدون مكتبات
let uid = 0;

export class WindowManager {
  constructor(host, { onFocus = () => {} } = {}) {
    this.host = host;
    this.wins = [];
    this.z = 10;
    this.onFocus = onFocus;
    this.onChange = () => {};
  }

  create({ title = 'نافذة', body = '', w = 300, cx = null, cy = null, kind = 'card', closable = true, accent = '' } = {}) {
    const id = 'w' + (++uid);
    const el = document.createElement('article');
    el.className = 'win glass' + (accent ? ' ' + accent : '');
    el.dataset.id = id;
    el.innerHTML = `
      <div class="win-head">
        <span class="dot"></span>
        <span class="win-title"></span>
        <span class="win-tools">
          <button class="wt" data-act="opacity" title="شفافية">◐</button>
          ${closable ? '<button class="wt" data-act="close" title="غلق">✕</button>' : ''}
        </span>
      </div>
      <div class="win-body"></div>
      <div class="win-handle" data-handle title="اسحب للتكبير"></div>`;
    el.querySelector('.win-title').textContent = title;
    const bodyEl = el.querySelector('.win-body');
    if (typeof body === 'string') bodyEl.innerHTML = body; else bodyEl.appendChild(body);

    const win = {
      id, el, bodyEl, kind, title,
      cx: cx ?? innerWidth / 2, cy: cy ?? innerHeight * 0.42,
      w, s: 1, z: ++this.z, opacity: 1, h: 200, grabbed: false
    };
    this.wins.push(win);
    this.host.appendChild(el);
    el.style.zIndex = win.z;
    el.addEventListener('pointerdown', e => this.focus(id));
    el.querySelector('[data-act="close"]')?.addEventListener('click', e => { e.stopPropagation(); this.close(id); });
    el.querySelector('[data-act="opacity"]')?.addEventListener('click', e => {
      e.stopPropagation();
      win.opacity = win.opacity > 0.75 ? 0.55 : win.opacity > 0.4 ? 0.32 : 1;
      el.style.opacity = win.opacity;
    });
    this.layout(win);
    this.focus(id);
    this.onChange();
    return win;
  }

  layout(win) {
    const h = win.el.offsetHeight || win.h || 200;
    win.h = h;
    win.el.style.width = win.w + 'px';
    win.el.style.transform = `translate3d(${win.cx - win.w / 2}px, ${win.cy - h / 2}px, 0) scale(${win.s})`;
  }

  relayoutAll() { for (const w of this.wins) this.layout(w); }

  focus(id) {
    const w = this.wins.find(x => x.id === id);
    if (!w) return;
    if (w.z !== this.z) { w.z = ++this.z; w.el.style.zIndex = w.z; }
    this.wins.forEach(x => x.el.classList.toggle('focused', x.id === id));
    this.onFocus(w);
  }

  close(id) {
    const i = this.wins.findIndex(x => x.id === id);
    if (i < 0) return;
    this.wins[i].el.remove();
    this.wins.splice(i, 1);
    this.onChange();
  }

  get active() { return this.wins.slice().sort((a, b) => b.z - a.z)[0] || null; }

  // أعلى نافذة تحت النقطة
  hit(x, y) {
    const sorted = this.wins.slice().sort((a, b) => b.z - a.z);
    for (const w of sorted) {
      const hw = (w.w * w.s) / 2, hh = (w.h * w.s) / 2;
      if (Math.abs(x - w.cx) <= hw && Math.abs(y - w.cy) <= hh) return w;
    }
    return null;
  }

  find(id) { return this.wins.find(w => w.id === id) || null; }

  // ترتيب تلقائي (شبكة بسيطة) لأي عدد نوافذ
  arrange() {
    const n = this.wins.length;
    if (!n) return;
    const cols = n > 1 ? 2 : 1;
    const rows = Math.ceil(n / cols);
    const cw = innerWidth / cols, chh = (innerHeight * 0.86) / rows;
    this.wins.forEach((w, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      w.cx = cw * (c + 0.5);
      w.cy = innerHeight * 0.1 + chh * (r + 0.5);
      w.s = 1;
      w.w = Math.min(320, cw - 40);
      this.layout(w);
    });
    this.onChange();
  }
}
