// الإنتاجية: مهام + مؤقت/ستوب ووتش — حفظ محلي على الجهاز
const LS_TASKS = 'atom.tasks';

function readTasks() { try { return JSON.parse(localStorage.getItem(LS_TASKS) || '[]'); } catch { return []; } }
function writeTasks(list) { localStorage.setItem(LS_TASKS, JSON.stringify(list.slice(0, 100))); }

export const tasksApp = {
  title: 'مهام',
  w: 320,
  html: () => `
    <div class="tk-add">
      <input class="tk-input" data-new placeholder="مهمة جديدة…">
      <button class="tk-btn" data-add>+</button>
    </div>
    <div class="tk-list" data-list></div>
    <div class="tiny" data-count>0 مفتوحة</div>`,
  init(el) {
    const input = el.querySelector('[data-new]');
    const listEl = el.querySelector('[data-list]');
    const countEl = el.querySelector('[data-count]');
    let tasks = readTasks();

    function paint() {
      listEl.innerHTML = tasks.map((t, i) =>
        `<div class="tk-row${t.done ? ' done' : ''}">
           <button class="tk-check" data-i="${i}">${t.done ? '✓' : ''}</button>
           <span class="tk-text" data-i="${i}">${escapeHtml(t.text)}</span>
           <button class="tk-del" data-del="${i}">✕</button>
         </div>`).join('') || '<div class="tiny">مفيش مهام لسه</div>';
      countEl.textContent = tasks.filter(t => !t.done).length + ' مفتوحة';
      writeTasks(tasks);
    }
    function escapeHtml(s) { return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

    function add() {
      const v = input.value.trim();
      if (!v) return;
      tasks.unshift({ text: v, done: false, at: Date.now() });
      input.value = '';
      paint();
    }

    el.addEventListener('click', e => {
      const addBtn = e.target.closest('[data-add]');
      if (addBtn) return add();
      const chk = e.target.closest('.tk-check');
      if (chk) { const i = Number(chk.dataset.i); tasks[i].done = !tasks[i].done; return paint(); }
      const del = e.target.closest('[data-del]');
      if (del) { tasks.splice(Number(del.dataset.del), 1); return paint(); }
    });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    paint();
  }
};

export const timerApp = {
  title: 'مؤقت',
  w: 300,
  html: () => `
    <div class="tm-screen" data-out>00:00</div>
    <div class="tm-modes">
      <button class="tm-m" data-mode="timer">مؤقت</button>
      <button class="tm-m" data-mode="stop">ستوب ووتش</button>
    </div>
    <div class="tm-presets" data-presets>
      <button class="tm-p" data-min="1">1د</button>
      <button class="tm-p" data-min="5">5د</button>
      <button class="tm-p" data-min="10">10د</button>
      <button class="tm-p" data-min="25">25د</button>
    </div>
    <div class="tm-ctrl">
      <button class="tm-b" data-act="start">ابدأ</button>
      <button class="tm-b" data-act="pause">وقف</button>
      <button class="tm-b" data-act="reset">صفّر</button>
    </div>`,
  init(el) {
    const out = el.querySelector('[data-out]');
    let mode = 'timer';
    let total = 5 * 60 * 1000;   // مدة المؤقت
    let left = total;
    let elapsed = 0;
    let running = false;
    let last = 0;
    let raf = null;

    const fmt = ms => {
      const s = Math.max(0, Math.floor(ms / 1000));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const sec = s % 60;
      const pad = n => String(n).padStart(2, '0');
      return (h ? pad(h) + ':' : '') + pad(m) + ':' + pad(sec);
    };

    function paint() { out.textContent = fmt(mode === 'timer' ? left : elapsed); }

    function tick(now) {
      if (!running) return;
      const dt = now - last;
      last = now;
      if (mode === 'timer') {
        left -= dt;
        if (left <= 0) { left = 0; running = false; el.classList.add('tm-done'); }
      } else elapsed += dt;
      paint();
      if (running) raf = requestAnimationFrame(tick);
    }

    function start() {
      if (running) return;
      running = true; last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    function pause() { running = false; cancelAnimationFrame(raf); }
    function reset() { running = false; cancelAnimationFrame(raf); left = total; elapsed = 0; el.classList.remove('tm-done'); paint(); }

    el.addEventListener('click', e => {
      const modeBtn = e.target.closest('[data-mode]');
      if (modeBtn) {
        mode = modeBtn.dataset.mode;
        el.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
        el.querySelector('[data-presets]').style.display = mode === 'timer' ? '' : 'none';
        reset();
        return;
      }
      const p = e.target.closest('[data-min]');
      if (p) { total = Number(p.dataset.min) * 60 * 1000; reset(); return; }
      const a = e.target.closest('[data-act]');
      if (!a) return;
      if (a.dataset.act === 'start') start();
      if (a.dataset.act === 'pause') pause();
      if (a.dataset.act === 'reset') reset();
    });

    el.querySelector('[data-mode="timer"]').classList.add('on');
    paint();
    // تنضيف لما النافذة تتقفل
    const obs = new MutationObserver(() => {
      if (!document.body.contains(el)) { pause(); obs.disconnect(); }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
};
