// ATOM SPACE — الأساس + مدير النوافذ
import { HandTracker, drawHands } from './hands.js';
import { WindowManager } from './windows.js';
import { browserApp } from './browser.js';
import { Keyboard } from './keyboard.js';
import { game2048, memoryGame } from './games.js';
import { tasksApp, timerApp } from './productivity.js';
import { mediaApp, galleryApp } from './media.js';
import { systemApp, initQuick } from './system.js';
import { initOnboarding } from './onboarding.js';

const $ = id => document.getElementById(id);
const cam = $('cam'), fx = $('fx'), fctx = fx.getContext('2d');
const space = $('space'), cursorEl = $('cursor');

const S = {
  hands: { on: true, skel: false, sens: 0.45, quality: 'auto', trackW: 480, detectMs: 0 },
  glass: 18, facing: 'environment', stream: null
};

const tracker = new HandTracker({ numHands: 2, mirror: false });
const wm = new WindowManager(space, { onFocus: () => {} });
let engineReady = false, hands = [], started = false;
const pinchState = new Map();
let grab = null, two = null, smooth = null, prevPinch = 0, pinchClick = false, resize = null, scrollGrab = null;

// ---------- أدوات ----------
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.innerHTML = '<span></span>';
  t.firstChild.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), ms);
}

// ---------- تطبيقات النوافذ ----------
const APPS_BASE = {
  clock: {
    title: 'الساعة',
    w: 320,
    html: () => `<div class="clock" data-clock>--:--</div><div class="date" data-date>…</div>
      <div class="notes">مساحتك الشخصية — اقرص على النافذة واسحبها بإيدك</div>`,
    tick(el) {
      const c = el.querySelector('[data-clock]'), d = el.querySelector('[data-date]');
      if (c) c.textContent = timeFmt.format(new Date());
      if (d) d.textContent = dateFmt.format(new Date());
    }
  },
  notes: {
    title: 'ملاحظات',
    w: 330,
    html: () => `<textarea class="note" data-note placeholder="اكتب ملاحظتك هنا…"></textarea>
      <div class="tiny" data-saved>بتتحفظ على جهازك</div>`,
    init(el) {
      const ta = el.querySelector('[data-note]');
      ta.value = localStorage.getItem('atom.note') || '';
      ta.addEventListener('input', () => {
        localStorage.setItem('atom.note', ta.value);
        const s = el.querySelector('[data-saved]');
        s.textContent = 'اتحفظت ✓';
        clearTimeout(ta._t); ta._t = setTimeout(() => s.textContent = 'بتتحفظ على جهازك', 1200);
      });
    }
  },
  calc: {
    title: 'حاسبة',
    w: 300,
    html: () => `<div class="calc-screen" data-out>0</div>
      <div class="calc-grid" dir="ltr">${['C', '÷', '×', '⌫', '7', '8', '9', '−', '4', '5', '6', '+', '1', '2', '3', '=', '0', '.', '%', ''].map(k => k ? `<button class="ck" data-k="${k}">${k}</button>` : '<span></span>').join('')}</div>`,
    init(el) {
      const out = el.querySelector('[data-out]');
      let expr = '';
      const draw = () => out.textContent = expr || '0';
      el.addEventListener('click', e => {
        const k = e.target.dataset && e.target.dataset.k;
        if (!k) return;
        if (k === 'C') expr = '';
        else if (k === '⌫') expr = expr.slice(0, -1);
        else if (k === '=') {
          try {
            const v = Function('"use strict";return (' + expr.replace(/÷/g, '/').replace(/×/g, '*').replace(/−/g, '-').replace(/%/g, '/100') + ')')();
            expr = String(Math.round(v * 1e10) / 1e10);
          } catch { expr = 'خطأ'; }
        } else expr += k;
        draw();
      });
      draw();
    }
  },
  about: {
    title: 'ATOM SPACE',
    w: 300,
    html: () => `<div class="notes" style="border:0;padding:0;margin:0">مساحة عايمة بتتحكم فيها بإيدك.<br>
      اقرص على أي نافذة واسحبها.<br>قرصة بإيدين = تكبير.<br><span class="tiny">المرحلة: الأساس + مدير نوافذ</span></div>`
  }
};

const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: true });
const dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });

const APPS = Object.assign(APPS_BASE, { browser: browserApp, g2048: game2048, memory: memoryGame, tasks: tasksApp, timer: timerApp, media: mediaApp, gallery: galleryApp, system: systemApp });

function openApp(key, opts = {}) {
  const app = APPS[key];
  if (!app) return null;
  const n = wm.wins.length;
  const dxs = [0, 40, -40, 26, -26];
  const dys = [0, 64, 128, 24, 190];
  const baseX = innerWidth / 2 + dxs[n % dxs.length];
  const baseY = innerHeight * 0.32 + dys[n % dys.length];
  const win = wm.create({
    title: app.title,
    body: app.html(),
    w: Math.max(230, Math.min(app.w || 300, innerWidth - 96)),
    cx: opts.cx ?? baseX, cy: opts.cy ?? baseY
  });
  win.appKey = key;
  if (app.init) app.init(win.bodyEl);
  if (app.tick) app.tick(win.bodyEl);
  wm.layout(win);
  return win;
}

// ---------- الكاميرا ----------
async function startCamera(face) {
  if (face) S.facing = face;
  $('chip-cam').textContent = 'كاميرا: بنطلب الإذن…';
  try {
    if (S.stream) S.stream.getTracks().forEach(t => t.stop());
    const base = { width: { ideal: 1280 }, height: { ideal: 720 } };
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { ...base, facingMode: { ideal: S.facing } }, audio: false });
    } catch (e1) {
      stream = await navigator.mediaDevices.getUserMedia({ video: base, audio: false });
    }
    S.stream = stream;
    cam.srcObject = stream;
    await cam.play().catch(() => {});
    cam.classList.toggle('mirror', S.facing === 'user');
    tracker.mirror = S.facing === 'user';
    const track = stream.getVideoTracks()[0] || {};
    const label = (track.label || '').replace(/\s+/g, ' ').slice(0, 18);
    $('chip-cam').textContent = 'كاميرا: ' + (S.facing === 'user' ? 'أمامية' : 'خلفية') + (label ? ' · ' + label : '');
    return true;
  } catch (e) {
    $('chip-cam').textContent = 'كاميرا: مرفوضة ✗';
    toast('مفيش كاميرا. تقدر تسحب النوافذ باللمس.');
    return false;
  }
}

async function startEngine() {
  if (engineReady) return;
  $('hint').textContent = 'بحمّل محرك تتبع اليد…';
  try {
    await tracker.init({ wasmDir: './', modelPath: './hand_landmarker.task', onStatus: t => $('hint').textContent = t });
    engineReady = true;
    $('hint').textContent = 'اقرص على النافذة واسحبها، وللتكبير اقرص على المقبض في ركنها.';
    $('btn-start').classList.add('ready');
  } catch (e) {
    $('hint').textContent = 'تتبع اليد ما اشتغلش على المتصفح ده — اللمس شغال عادي.';
    toast('تتبع اليد مش متاح هنا. استخدم اللمس.');
  }
}

async function begin() {
  if (started) return;
  started = true;
  $('btn-start').innerHTML = '<span>◉</span>شغال';
  const ok = await startCamera();
  if (ok) await startEngine();
}

// ---------- المؤشر والإيماءات ----------
function smoothPoint(p) {
  if (!smooth) { smooth = { x: p.x, y: p.y }; return smooth; }
  const d = Math.hypot(p.x - smooth.x, p.y - smooth.y);
  const a = d > 28 ? 0.75 : d > 8 ? 0.45 : 0.22;
  if (d < 1.2) return smooth;
  smooth.x += (p.x - smooth.x) * a;
  smooth.y += (p.y - smooth.y) * a;
  return smooth;
}

function scrollableAncestor(el) {
  while (el && el !== document.body) {
    const cs = getComputedStyle(el);
    if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4) return el;
    el = el.parentElement;
  }
  return null;
}

function updateGestures(W, H) {
  const sensIn = S.hands.sens, sensOut = S.hands.sens + 0.17;
  for (const h of hands) {
    const was = pinchState.get(h.slot) || false;
    h.pinching = was ? h.pinchRatio < sensOut : h.pinchRatio < sensIn;
    pinchState.set(h.slot, h.pinching);
  }
  const pinching = hands.filter(h => h.pinching);
  const active = hands[0];

  if (active) {
    const p = smoothPoint({ x: active.index.x * W, y: active.index.y * H });
    cursorEl.classList.add('on');
    cursorEl.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    cursorEl.classList.toggle('pinch', pinching.length > 0);
  } else {
    cursorEl.classList.remove('on');
    smooth = null;
  }
  if (!S.hands.on) { grab = null; two = null; return; }

  // قرصة على مقبض الركن = تكبير/تصغير بإيد واحدة
  if (pinching.length === 1 && prevPinch === 0) {
    const h = pinching[0];
    const el = document.elementFromPoint(h.index.x * W, h.index.y * H);
    const sc = el && scrollableAncestor(el);
    if (sc) {
      scrollGrab = { el: sc, y0: h.index.y * H, top0: sc.scrollTop };
      pinchClick = true;
    }
    const handle = el && el.closest('.win-handle');
    if (handle) {
      const winEl = handle.closest('.win');
      const w = wm.find(winEl.dataset.id);
      if (w) {
        resize = { id: w.id, y0: h.index.y * H, x0: h.index.x * W, s0: w.s };
        w.el.classList.add('resizing');
        wm.focus(w.id);
        pinchClick = true;
      }
    }
  }
  if (scrollGrab) {
    if (pinching.length === 1) {
      const h = pinching[0];
      scrollGrab.el.scrollTop = scrollGrab.top0 - (h.index.y * H - scrollGrab.y0);
      prevPinch = pinching.length;
      return;
    }
    scrollGrab = null;
  }

  if (resize) {
    const w = wm.find(resize.id);
    if (w && pinching.length === 1) {
      const h = pinching[0];
      const dy = resize.y0 - h.index.y * H;         // فوق = أكبر
      const dx = h.index.x * W - resize.x0;         // يمين = أكبر
      const f = 1 + (dy + dx) / 220;
      w.s = Math.min(2.4, Math.max(0.45, resize.s0 * f));
      wm.layout(w);
      prevPinch = pinching.length;
      return;
    }
    if (w) w.el.classList.remove('resizing');
    resize = null;
  }

  // نقرة بالقرصة على أي زرار/خلية جوه النوافذ
  if (pinching.length === 1 && prevPinch === 0) {
    const h = pinching[0];
    const el = document.elementFromPoint(h.index.x * W, h.index.y * H);
    const hit = el && el.closest('button, [data-k], [data-dir], .mcard, .gl-img, .gl-big, .wt, .br-tab, .br-item, .appbtn, .qbtn, .dock-btn, input, textarea, select');
    if (hit && !hit.closest('#kb')) {
      hit.click();
      pinchClick = true;
    }
  }
  if (pinching.length === 0) pinchClick = false;
  prevPinch = pinching.length;

  if (pinching.length >= 2) {
    const [a, b] = pinching;
    const d = Math.hypot((a.index.x - b.index.x) * W, (a.index.y - b.index.y) * H);
    const mx = (a.index.x + b.index.x) / 2 * W, my = (a.index.y + b.index.y) / 2 * H;
    let target = grab ? wm.find(grab.id) : wm.hit(mx, my) || wm.active;
    if (!target) return;
    if (!two) two = { id: target.id, d0: Math.max(40, d), s0: target.s, cx0: target.cx, cy0: target.cy, mx0: mx, my0: my };
    const w = wm.find(two.id);
    if (!w) { two = null; return; }
    w.s = Math.min(2.2, Math.max(0.5, two.s0 * (d / two.d0)));
    w.cx = two.cx0 + (mx - two.mx0);
    w.cy = two.cy0 + (my - two.my0);
    w.el.classList.add('grabbed');
    wm.layout(w);
    grab = { id: w.id };
    return;
  }
  two = null;

  if (pinching.length === 1) {
    const h = pinching[0];
    const x = h.index.x * W, y = h.index.y * H;
    if (!grab && !pinchClick) {
      const target = wm.hit(x, y);
      if (target) { grab = { id: target.id, dx: x - target.cx, dy: y - target.cy }; wm.focus(target.id); target.el.classList.add('grabbed'); }
    }
    if (grab) {
      const w = wm.find(grab.id);
      if (w) { w.cx = x - grab.dx; w.cy = y - grab.dy; wm.layout(w); }
    }
  } else {
    if (grab) { const w = wm.find(grab.id); if (w) w.el.classList.remove('grabbed'); }
    grab = null;
  }
}

// ---------- اللمس ----------
let drag = null, pinchTouch = null, touchResize = null;
space.addEventListener('pointerdown', e => {
  const handle = e.target.closest && e.target.closest('.win-handle');
  if (handle) {
    const winEl = handle.closest('.win');
    const w = wm.find(winEl.dataset.id);
    if (w) {
      touchResize = { id: w.id, x0: e.clientX, y0: e.clientY, s0: w.s };
      w.el.classList.add('resizing');
      e.preventDefault();
      return;
    }
  }
  const w = wm.hit(e.clientX, e.clientY);
  if (!w) return;
  wm.focus(w.id);
  drag = { id: w.id, dx: e.clientX - w.cx, dy: e.clientY - w.cy, pid: e.pointerId };
  w.el.classList.add('grabbed');
  e.target.setPointerCapture?.(e.pointerId);
});
addEventListener('pointermove', e => {
  if (touchResize) {
    const w = wm.find(touchResize.id);
    if (w) {
      const f = 1 + ((touchResize.y0 - e.clientY) + (e.clientX - touchResize.x0)) / 220;
      w.s = Math.min(2.4, Math.max(0.45, touchResize.s0 * f));
      wm.layout(w);
    }
    return;
  }
  if (!drag || drag.pid !== e.pointerId) return;
  const w = wm.find(drag.id);
  if (!w) return;
  w.cx = e.clientX - drag.dx;
  w.cy = e.clientY - drag.dy;
  wm.layout(w);
});
addEventListener('pointerup', () => {
  if (drag) { const w = wm.find(drag.id); if (w) w.el.classList.remove('grabbed'); }
  if (touchResize) { const w = wm.find(touchResize.id); if (w) w.el.classList.remove('resizing'); }
  drag = null; touchResize = null;
});
space.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    const w = wm.hit((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2) || wm.active;
    if (!w) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    pinchTouch = { id: w.id, d0: Math.max(30, d), s0: w.s };
  }
}, { passive: true });
space.addEventListener('touchmove', e => {
  if (pinchTouch && e.touches.length === 2) {
    const w = wm.find(pinchTouch.id);
    if (!w) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    w.s = Math.min(2.2, Math.max(0.5, pinchTouch.s0 * (d / pinchTouch.d0)));
    wm.layout(w);
  }
}, { passive: true });
space.addEventListener('touchend', () => { pinchTouch = null; }, { passive: true });

// ---------- الحلقة ----------
function sizeFx() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  fx.width = Math.round(innerWidth * dpr);
  fx.height = Math.round(innerHeight * dpr);
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', () => { sizeFx(); wm.relayoutAll(); });

let fpsN = 0, fpsT = performance.now();
function loop() {
  requestAnimationFrame(loop);
  const W = innerWidth, H = innerHeight;
  if (engineReady && cam.readyState >= 2) {
    const t0 = performance.now();
    const res = tracker.detect(cam, performance.now(), S.hands.trackW);
    S.hands.detectMs = S.hands.detectMs * 0.9 + (performance.now() - t0) * 0.1;
    hands = tracker.read(res);
    if (S.hands.quality === 'auto' && fpsN % 15 === 0 && S.hands.detectMs > 0) {
      if (S.hands.detectMs > 60 && S.hands.trackW > 360) S.hands.trackW = S.hands.trackW === 640 ? 480 : 360;
      else if (S.hands.detectMs < 28 && S.hands.trackW < 640) S.hands.trackW = S.hands.trackW === 360 ? 480 : 640;
      $('v-q').textContent = 'تلقائي (' + S.hands.trackW + ')';
    }
    updateGestures(W, H);
  }
  fctx.clearRect(0, 0, W, H);
  if (S.hands.skel && hands.length) drawHands(fctx, hands, { w: W, h: H, grabbed: !!grab });
  fpsN++;
  const now = performance.now();
  if (now - fpsT > 500) {
    $('chip-fps').textContent = Math.round(fpsN * 1000 / (now - fpsT)) + ' إطار/ث';
    $('chip-hands').textContent = 'أيدي: ' + hands.length;
    fpsN = 0; fpsT = now;
  }
}

// ---------- الساعة في كل نوافذ الساعة ----------
setInterval(() => {
  for (const w of wm.wins) if (w.appKey === 'clock') APPS.clock.tick(w.bodyEl);
}, 1000);

// ---------- الواجهة ----------
$('btn-start').onclick = begin;
$('btn-flip').onclick = () => startCamera(S.facing === 'user' ? 'environment' : 'user');
$('btn-add').onclick = () => {
  const menu = $('appmenu');
  menu.classList.toggle('open');
};
$('btn-quick').onclick = () => $('quick').classList.toggle('open');
$('btn-close-quick').onclick = () => $('quick').classList.remove('open');
$('btn-settings').onclick = () => $('sheet').classList.toggle('open');
$('btn-close').onclick = () => $('sheet').classList.remove('open');
$('btn-close-menu').onclick = () => $('appmenu').classList.remove('open');
$('opt-hand').onchange = e => { S.hands.on = e.target.checked; };
$('opt-skel').onchange = e => { S.hands.skel = e.target.checked; };
$('opt-sens').oninput = e => { S.hands.sens = Number(e.target.value) / 100; $('v-sens').textContent = S.hands.sens.toFixed(2); };
$('opt-quality').onchange = e => {
  S.hands.quality = e.target.value;
  S.hands.trackW = e.target.value === 'auto' ? 480 : Number(e.target.value);
  $('v-q').textContent = e.target.value === 'auto' ? 'تلقائي' : e.target.value;
};
$('opt-glass').oninput = e => { S.glass = Number(e.target.value); document.documentElement.style.setProperty('--glass-a', S.glass); $('v-glass').textContent = S.glass; };

// قائمة التطبيقات
document.querySelectorAll('[data-open]').forEach(b => {
  b.addEventListener('click', () => {
    const key = b.dataset.open;
    const n = wm.wins.filter(w => w.appKey === key).length;
    openApp(key, { cx: innerWidth / 2 + (n % 3 - 1) * 26, cy: innerHeight * 0.4 + (n % 3) * 34 });
    $('appmenu').classList.remove('open');
  });
});

// ---------- PWA ----------
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));

// ---------- الكيبورد ----------
new Keyboard();

// ---------- مركز التحكم السريع ----------
initQuick({ S, wm, openApp, flipCamera: () => startCamera(S.facing === 'user' ? 'environment' : 'user') });

// ---------- تلميح أول مرة ----------
(function coach() {
  const box = document.getElementById('coach');
  if (!box) return;
  if (localStorage.getItem('atom.onboard') !== '1') return;
  if (localStorage.getItem('atom.coach') === '1') return;
  box.innerHTML = '<span>اقرص على النافذة واسحبها · اقرص على المقبض في ركنها واسحب فوق/تحت للتكبير · اقرص على أي زرار تنقره.</span>';
  setTimeout(() => { box.classList.add('gone'); localStorage.setItem('atom.coach', '1'); }, 9000);
})();

// ---------- البدء ----------
sizeFx();
openApp('clock');
loop();
initOnboarding({
  begin, getHands: () => hands,
  setSens: v => { S.hands.sens = v; const sl = document.getElementById('opt-sens'); if (sl) sl.value = Math.round(v * 100); const lb = document.getElementById('v-sens'); if (lb) lb.textContent = v.toFixed(2); }
});

window.__atom = { S, wm, openApp, startCamera, get hands() { return hands; }, tracker, startCamera, startEngine, updateGestures, begin };
