// كيبورد افتراضي عربي/إنجليزي/أرقام — بيشتغل في أي حقل جوه التطبيق
const AR = [
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط'],
  ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'ذ']
];
const EN = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm']
];
const NUM = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['-', '/', ':', ';', '(', ')', '،', '؟', '!', '.'],
  ['@', '#', '%', '&', '*', '+', '=', '"', "'", 'ّ']
];
const AR_SHIFT = [
  ['ً', 'ٌ', 'ٍ', 'ً', 'ّ', 'ِ', 'ْ', 'ـ', '،', '؛', '\\', '['],
  ['َ', 'س', 'ي', 'ب', 'ل', 'أ', 'ت', 'ن', 'م', 'ك', 'ط'],
  ['إ', 'آ', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'ذ']
];

export class Keyboard {
  constructor() {
    this.layout = 'ar';
    this.shift = false;
    this.target = null;
    this.el = document.createElement('div');
    this.el.id = 'kb';
    this.el.className = 'glass';
    this.el.hidden = true;
    document.body.appendChild(this.el);
    this.el.addEventListener('pointerdown', e => e.preventDefault());
    this.el.addEventListener('click', e => {
      const k = e.target.closest('[data-k]');
      if (k) return this.press(k.dataset.k);
      const a = e.target.closest('[data-act]');
      if (a) this.act(a.dataset.act);
    });
    // فحص دوري (أضمن من focusin على كل المتصفحات)
    this._watch = setInterval(() => {
      const a = document.activeElement;
      const isField = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
      if (isField && !this.el.contains(a)) {
        if (this.target !== a) this.show(a);
      }
    }, 250);
    document.addEventListener('focusout', e => {
      if (e.target === this.target) setTimeout(() => {
        const a = document.activeElement;
        if (!a || (a.tagName !== 'INPUT' && a.tagName !== 'TEXTAREA')) this.hide();
      }, 120);
    });
  }

  show(target) {
    this.target = target;
    this.el.hidden = false;
    this.render();
  }

  hide() {
    this.el.hidden = true;
    this.target = null;
  }

  act(a) {
    if (a === 'close') return this.hide();
    if (a === 'shift') { this.shift = !this.shift; return this.render(); }
    if (a === 'layout') { this.layout = this.layout === 'ar' ? 'en' : this.layout === 'en' ? 'num' : 'ar'; this.shift = false; return this.render(); }
    if (a === 'space') return this.press(' ');
    if (a === 'back') return this.press('\b');
    if (a === 'enter') return this.press('\n');
  }

  press(k) {
    const t = this.target;
    if (!t) return;
    const isField = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA';
    if (k === '\b') {
      if (isField) {
        const s = t.selectionStart ?? t.value.length, e = t.selectionEnd ?? t.value.length;
        if (s !== e) t.value = t.value.slice(0, s) + t.value.slice(e);
        else if (s > 0) { t.value = t.value.slice(0, s - 1) + t.value.slice(s); t.selectionStart = t.selectionEnd = s - 1; }
      }
    } else if (k === '\n') {
      if (t.tagName === 'TEXTAREA') {
        const s = t.selectionStart ?? t.value.length;
        t.value = t.value.slice(0, s) + '\n' + t.value.slice(s);
        t.selectionStart = t.selectionEnd = s + 1;
      } else { t.blur(); return; }
    } else {
      if (isField) {
        const s = t.selectionStart ?? t.value.length, e = t.selectionEnd ?? t.value.length;
        t.value = t.value.slice(0, s) + k + t.value.slice(e);
        t.selectionStart = t.selectionEnd = s + k.length;
      }
    }
    t.dispatchEvent(new Event('input', { bubbles: true }));
    t.focus({ preventScroll: true });
    if (this.shift && this.layout === 'en') { this.shift = false; this.render(); }
  }

  rows() {
    if (this.layout === 'num') return NUM;
    if (this.layout === 'en') return EN.map(r => r.map(c => this.shift ? c.toUpperCase() : c));
    return this.shift ? AR_SHIFT : AR;
  }

  render() {
    const rows = this.rows();
    const label = this.layout === 'ar' ? 'ع' : this.layout === 'en' ? 'EN' : '123';
    const html = rows.map((row, i) => `<div class="kb-row">${row.map(c => `<button class="kb-k" data-k="${c}">${c}</button>`).join('')}</div>`).join('');
    this.el.innerHTML = `
      <div class="kb-top">
        <button class="kb-t" data-act="layout">${label}</button>
        <button class="kb-t" data-act="shift">${this.shift ? '⇧' : '⇪'}</button>
        <span class="kb-grow"></span>
        <button class="kb-t" data-act="close">✕</button>
      </div>
      ${html}
      <div class="kb-row">
        <button class="kb-k wide" data-act="layout">${label}</button>
        <button class="kb-k space" data-act="space">مسافة</button>
        <button class="kb-k" data-act="back">⌫</button>
        <button class="kb-k go" data-act="enter">↵</button>
      </div>`;
  }
}
