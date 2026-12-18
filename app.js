// ATOM SPACE — المرحلة الأولى: نافذة زجاجية عايمة بتتحكم فيها بإيدك
import { HandTracker, drawHands } from './hands.js';

const $ = id => document.getElementById(id);
const cam = $('cam'), fx = $('fx'), fctx = fx.getContext('2d');
const win = $('win'), space = $('space'), cursorEl = $('cursor');

const S = {
  hands: { on: true, skel: false, sens: 0.45, quality: 'auto', trackW: 480, detectMs: 0 },
  glass: 18,
  facing: 'environment',
  stream: null,
  win: { cx: 0, cy: 0, w: 300, s: 1, grabbed: false }
};

const tracker = new HandTracker({ numHands: 2, mirror: false });
let engineReady = false, hands = [], started = false;
const pinchState = new Map();
let grab = null, two = null, smooth = null;

// ---------- أدوات ----------
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.innerHTML = '<span></span>';
  t.firstChild.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), ms);
}

function layoutWindow() {
  const h = win.offsetHeight || 220;
  win.style.transform = `translate3d(${S.win.cx - S.win.w / 2}px, ${S.win.cy - h / 2}px, 0) scale(${S.win.s})`;
  win.style.width = S.win.w + 'px';
  S.win.h = h;
}

function centerWindow() {
  S.win.cx = innerWidth / 2;
  S.win.cy = innerHeight * 0.44;
  S.win.s = 1;
  S.win.w = Math.min(340, innerWidth - 56);
  layoutWindow();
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
    toast('مفيش كاميرا. تقدر تسحب النافذة باللمس.');
    return false;
  }
}

async function startEngine() {
  if (engineReady) return;
  $('hint').textContent = 'بحمّل محرك تتبع اليد…';
  try {
    await tracker.init({ wasmDir: './', modelPath: './hand_landmarker.task', onStatus: t => $('hint').textContent = t });
    engineReady = true;
    $('hint').textContent = 'قرّب إيدك — اقرص على النافذة واسحبها، وبإيديك الاتنين كبّرها.';
    $('btn-start').classList.add('ready');
  } catch (e) {
    $('hint').textContent = 'تتبع اليد ما اشتغلش على المتصفح ده — اللمس شغال عادي.';
    toast('تتبع اليد مش متاح هنا. استخدم اللمس.');
  }
}

async function begin() {
  if (started) { $('sheet').classList.remove('open'); return; }
  started = true;
  $('btn-start').innerHTML = '<span>◉</span>شغال';
  const ok = await startCamera();
  if (ok) await startEngine();
}

// ---------- المؤشر والقرصة ----------
function smoothPoint(p) {
  if (!smooth) { smooth = { x: p.x, y: p.y }; return smooth; }
  const d = Math.hypot(p.x - smooth.x, p.y - smooth.y);
  const a = d > 28 ? 0.75 : d > 8 ? 0.45 : 0.22;      // أسرع لما الإيد بتتحرك، ثابت لما بتقف
  if (d < 1.2) return smooth;                          // منطقة ميتة: منع الاهتزاز
  smooth.x += (p.x - smooth.x) * a;
  smooth.y += (p.y - smooth.y) * a;
  return smooth;
}

function hitWin(x, y) {
  const h = S.win.h, w = S.win.w * S.win.s, hh = h * S.win.s;
  return Math.abs(x - S.win.cx) <= w / 2 && Math.abs(y - S.win.cy) <= hh / 2;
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

  if (pinching.length >= 2) {
    grab = null;
    const [a, b] = pinching;
    const d = Math.hypot((a.index.x - b.index.x) * W, (a.index.y - b.index.y) * H);
    const mx = (a.index.x + b.index.x) / 2 * W, my = (a.index.y + b.index.y) / 2 * H;
    if (!two) two = { d0: Math.max(40, d), s0: S.win.s, cx0: S.win.cx, cy0: S.win.cy, mx0: mx, my0: my };
    S.win.s = Math.min(2.2, Math.max(0.5, two.s0 * (d / two.d0)));
    S.win.cx = two.cx0 + (mx - two.mx0);
    S.win.cy = two.cy0 + (my - two.my0);
    S.win.grabbed = true;
    win.classList.add('grabbed');
    layoutWindow();
    return;
  }
  two = null;

  if (pinching.length === 1) {
    const h = pinching[0];
    const x = h.index.x * W, y = h.index.y * H;
    if (!grab && hitWin(x, y)) {
      grab = { dx: x - S.win.cx, dy: y - S.win.cy };
      S.win.grabbed = true; win.classList.add('grabbed');
    }
    if (grab) {
      S.win.cx = x - grab.dx;
      S.win.cy = y - grab.dy;
      layoutWindow();
    }
  } else {
    grab = null;
    S.win.grabbed = false; win.classList.remove('grabbed');
  }
}

// ---------- اللمس (بديل) ----------
let touch = null;
win.addEventListener('pointerdown', e => {
  win.setPointerCapture(e.pointerId);
  touch = { id: e.pointerId, dx: e.clientX - S.win.cx, dy: e.clientY - S.win.cy };
  win.classList.add('grabbed');
});
win.addEventListener('pointermove', e => {
  if (!touch || touch.id !== e.pointerId) return;
  S.win.cx = e.clientX - touch.dx;
  S.win.cy = e.clientY - touch.dy;
  layoutWindow();
});
const endTouch = () => { touch = null; win.classList.remove('grabbed'); };
win.addEventListener('pointerup', endTouch);
win.addEventListener('pointercancel', endTouch);

let pinchTouch = null;
space.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    pinchTouch = { d0: Math.max(30, d), s0: S.win.s };
  }
}, { passive: true });
space.addEventListener('touchmove', e => {
  if (pinchTouch && e.touches.length === 2) {
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    S.win.s = Math.min(2.2, Math.max(0.5, pinchTouch.s0 * (d / pinchTouch.d0)));
    layoutWindow();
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
addEventListener('resize', () => { sizeFx(); layoutWindow(); });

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

// ---------- الساعة ----------
const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: true });
const dateFmt = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
function tick() {
  const d = new Date();
  $('clock').textContent = timeFmt.format(d);
  $('date').textContent = dateFmt.format(d);
}
setInterval(tick, 1000); tick();

// ---------- الواجهة ----------
$('btn-start').onclick = begin;
$('btn-flip').onclick = async () => { await startCamera(S.facing === 'user' ? 'environment' : 'user'); };
$('btn-center').onclick = () => { centerWindow(); toast('اتوسّطت'); };
$('btn-settings').onclick = () => $('sheet').classList.toggle('open');
$('btn-close').onclick = () => $('sheet').classList.remove('open');
$('opt-hand').onchange = e => { S.hands.on = e.target.checked; };
$('opt-skel').onchange = e => { S.hands.skel = e.target.checked; };
$('opt-sens').oninput = e => { S.hands.sens = Number(e.target.value) / 100; $('v-sens').textContent = S.hands.sens.toFixed(2); };
$('opt-quality').onchange = e => {
  S.hands.quality = e.target.value;
  S.hands.trackW = e.target.value === 'auto' ? 480 : Number(e.target.value);
  $('v-q').textContent = e.target.value === 'auto' ? 'تلقائي' : e.target.value;
};
$('opt-glass').oninput = e => { S.glass = Number(e.target.value); document.documentElement.style.setProperty('--glass-a', S.glass); $('v-glass').textContent = S.glass; };

// ---------- PWA ----------
if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// ---------- البدء ----------
sizeFx();
centerWindow();
loop();
window.__atom = { S, get hands() { return hands; }, tracker, startCamera, startEngine, updateGestures, begin };
