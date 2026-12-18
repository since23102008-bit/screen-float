// مراقبة النظام + مركز التحكم السريع — أرقام حقيقية من الـAPIs بس، من غير أي تزويق
function row(label, value, cls = '') {
  return `<div class="sy-row"><span>${label}</span><b class="${cls}" data-v>${value}</b></div>`;
}

export const systemApp = {
  title: 'مراقبة النظام',
  w: 320,
  html: () => `
    <div class="sy-list">
      ${row('البطارية', '…', 'batt')}
      ${row('الذاكرة (JS)', '…', 'mem')}
      ${row('الشبكة', '…', 'net')}
      ${row('الكاميرا', '…', 'cam')}
      ${row('تتبع اليد', '…', 'track')}
      ${row('الشاشة', '…', 'screen')}
      ${row('التخزين', '…', 'store')}
    </div>
    <div class="tiny">القيم دي بتتقري من المتصفح مباشرة. اللي المتصفح مايدعموش بيظهر "مش متاح" — مش رقم مزوّق.</div>`,
  init(el) {
    const q = s => el.querySelector(s);
    const set = (cls, v) => { const n = q('.' + cls); if (n) n.textContent = v; };

    async function refresh() {
      // الشبكة
      const on = navigator.onLine;
      const c = navigator.connection || {};
      set('net', (on ? 'متصل' : 'منقطع') + (c.effectiveType ? ' · ' + c.effectiveType : '') + (c.downlink ? ' · ' + c.downlink + 'Mbps' : ''));

      // الذاكرة
      const m = performance.memory;
      set('mem', m ? Math.round(m.usedJSHeapSize / 1048576) + ' / ' + Math.round(m.jsHeapSizeLimit / 1048576) + ' ميجا' : 'مش متاح');

      // البطارية
      try {
        if (navigator.getBattery) {
          const b = await navigator.getBattery();
          set('batt', Math.round(b.level * 100) + '%' + (b.charging ? ' · بتتشحن' : ''));
        } else set('batt', 'مش متاح');
      } catch { set('batt', 'مش متاح'); }

      // الشاشة
      set('screen', innerWidth + '×' + innerHeight + ' · ' + (devicePixelRatio || 1).toFixed(1) + 'x');

      // التخزين
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const e = await navigator.storage.estimate();
          set('store', (e.usage / 1048576).toFixed(1) + ' / ' + (e.quota / 1048576).toFixed(0) + ' ميجا');
        } else set('store', 'مش متاح');
      } catch { set('store', 'مش متاح'); }

      // الكاميرا + التتبع (من حالة التطبيق)
      const A = window.__atom;
      if (A) {
        const st = A.S.stream;
        const track = st && st.getVideoTracks()[0];
        if (track) {
          const s = track.getSettings ? track.getSettings() : {};
          set('cam', (s.width || '?') + '×' + (s.height || '?') + ' · ' + (A.S.facing === 'user' ? 'أمامية' : 'خلفية'));
        } else set('cam', 'مقفولة');
        set('track', A.tracker.delegate ? A.tracker.delegate + ' · ' + (A.S.hands.trackW) + 'px' + (A.S.hands.on ? '' : ' · موقوف') : 'مش شغال');
      }
    }
    refresh();
    const iv = setInterval(refresh, 1000);
    const obs = new MutationObserver(() => { if (!document.body.contains(el)) { clearInterval(iv); obs.disconnect(); } });
    obs.observe(document.body, { childList: true, subtree: true });
  }
};

// مركز التحكم السريع
export function initQuick(api) {
  const sheet = document.getElementById('quick');
  if (!sheet) return;
  const setOn = (k, on) => {
    const b = sheet.querySelector(`[data-q="${k}"]`);
    if (b) b.classList.toggle('on', !!on);
  };
  function sync() {
    setOn('hands', api.S.hands.on);
    setOn('skel', api.S.hands.skel);
    const qb = sheet.querySelector('[data-q="quality"] b');
    if (qb) qb.textContent = api.S.hands.quality === 'auto' ? 'تلقائي' : api.S.hands.trackW;
  }
  sheet.addEventListener('click', async e => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    const k = b.dataset.q;
    if (k === 'hands') { api.S.hands.on = !api.S.hands.on; const cb = document.getElementById('opt-hand'); if (cb) cb.checked = api.S.hands.on; }
    if (k === 'skel') { api.S.hands.skel = !api.S.hands.skel; const cb = document.getElementById('opt-skel'); if (cb) cb.checked = api.S.hands.skel; }
    if (k === 'flip') await api.flipCamera();
    if (k === 'quality') {
      const order = ['auto', 360, 480, 640];
      const i = order.indexOf(api.S.hands.quality === 'auto' ? 'auto' : Number(api.S.hands.quality));
      const next = order[(i + 1) % order.length];
      api.S.hands.quality = next;
      api.S.hands.trackW = next === 'auto' ? 480 : Number(next);
      const sel = document.getElementById('opt-quality'); if (sel) sel.value = String(next);
    }
    if (k === 'glass') {
      api.S.glass = api.S.glass > 24 ? 8 : api.S.glass + 8;
      document.documentElement.style.setProperty('--glass-a', api.S.glass);
    }
    if (k === 'arrange') api.wm.arrange();
    if (k === 'closeall') { [...api.wm.wins].forEach(w => api.wm.close(w.id)); }
    if (k === 'system') { api.openApp('system'); sheet.classList.remove('open'); }
    if (k === 'settings') { sheet.classList.remove('open'); document.getElementById('sheet').classList.add('open'); }
    sync();
  });
  sync();
  return sync;
}
