// الإعداد الأول + معايرة حساسية القرصة على إيد المستخدم فعليًا
const LS = 'atom.onboard';

export function initOnboarding(api) {
  if (localStorage.getItem(LS) === '1') return;
  const el = document.createElement('div');
  el.id = 'onb';
  el.className = 'glass';
  el.innerHTML = `
    <div class="onb-step" data-step="1">
      <div class="onb-logo">◈</div>
      <h2>ATOM SPACE</h2>
      <p>مساحة عايمة جوه كاميرتك، بتتحكم فيها بإيدك من غير ما تلمس الشاشة.</p>
      <p class="tiny">كل حاجة بتشتغل على جهازك — الكاميرا ما بتترفعش على أي سيرفر، ومفيش صوت ولا موسيقى.</p>
      <button class="onb-btn" data-next="2">التالي</button>
    </div>

    <div class="onb-step" data-step="2" hidden>
      <h2>الإيماءات</h2>
      <div class="onb-list">
        <div class="onb-row"><span>☝️</span><div><b>المؤشر</b><br>بيتحرك مع سبابتك وينعّم الحركة</div></div>
        <div class="onb-row"><span>👆</span><div><b>نقر وتمرير</b><br>اقرص على أي زرار = نقر · اقرص على قائمة واسحب فوق/تحت = تمرير</div></div>
        <div class="onb-row"><span>🤏</span><div><b>قرصة</b><br>قرّب الإبهام من السبابة = مسك / نقر</div></div>
        <div class="onb-row"><span>✋</span><div><b>سحب</b><br>وانت ماسك، حرّك إيدك تنقل النافذة</div></div>
        <div class="onb-row"><span>⤢</span><div><b>تكبير</b><br>اقرص على المقبض في ركن النافذة واسحب فوق/تحت</div></div>
      </div>
      <button class="onb-btn" data-next="3">التالي</button>
    </div>

    <div class="onb-step" data-step="3" hidden>
      <h2>معايرة القرصة</h2>
      <p class="tiny">هنقيس قرصتك الحقيقية عشان الحساسية تظبط على إيدك.</p>
      <div class="onb-calib">
        <div class="onb-val">قيمة القرصة: <b data-val>—</b></div>
        <div class="onb-bar"><i data-bar></i></div>
      </div>
      <p class="tiny" data-hint>دوس "ابدأ المعايرة" وقرّب إبهامك من سبابتك ٣ مرات، وبعدين افتح إيدك.</p>
      <div class="onb-actions">
        <button class="onb-btn ghost" data-skip>تخطي</button>
        <button class="onb-btn" data-calib>ابدأ المعايرة</button>
      </div>
      <button class="onb-btn done" data-done hidden>يلا نبدأ ✓</button>
    </div>`;
  document.body.appendChild(el);

  const $ = s => el.querySelector(s);
  const show = n => {
    el.querySelectorAll('.onb-step').forEach(s => s.hidden = s.dataset.step !== String(n));
  };

  let calib = null;
  el.addEventListener('click', async e => {
    const nx = e.target.closest('[data-next]');
    if (nx) return show(Number(nx.dataset.next));

    if (e.target.closest('[data-skip]')) return finish();

    if (e.target.closest('[data-calib]')) {
      const btn = e.target.closest('[data-calib]');
      btn.disabled = true;
      btn.textContent = 'بنقيس…';
      await api.begin();
      calib = { min: 9, max: 0, n: 0, start: performance.now() };
      $('[data-hint]').textContent = 'اقرص ٣ مرات… وافتح إيدك بينهم.';
      return;
    }
    if (e.target.closest('[data-done]')) return finish();
  });

  function tick() {
    if (!calib) return;
    const hands = api.getHands() || [];
    if (hands.length) {
      const r = hands[0].pinchRatio;
      calib.n++;
      $('[data-val]').textContent = r.toFixed(2);
      $('[data-bar]').style.width = Math.min(100, Math.max(0, (1 - r) * 100)) + '%';
      if (r < calib.min) calib.min = r;
      if (r > calib.max) calib.max = r;
    }
    const spread = calib.max - calib.min;
    const elapsed = performance.now() - calib.start;
    const good = calib.n >= 6 && spread > 0.08;
    if (good || elapsed > 20000) {
      if (good) {
        const th = Math.min(0.6, Math.max(0.2, (calib.min + calib.max) / 2));
        api.setSens(th);
        $('[data-hint]').textContent = 'تمام — الحساسية اتظبطت على ' + th.toFixed(2) + ' (قست ' + calib.n + ' عيّنة)';
      } else {
        $('[data-hint]').textContent = 'مقدرناش نقيس. تقدر تظبط الحساسية من الإعدادات في أي وقت.';
      }
      calib = null;
      $('[data-done]').hidden = false;
      const b = $('[data-calib]');
      b.disabled = false; b.textContent = 'إعادة المعايرة';
    }
  }

  function finish() {
    localStorage.setItem(LS, '1');
    el.classList.add('gone');
    setTimeout(() => el.remove(), 350);
  }

  // أخذ العينات على مؤقت ثابت (مش rAF) عشان يشتغل حتى لو الصفحة مش في المقدمة
  setInterval(() => { if (calib) tick(); }, 120);
  show(1);
  return { finish };
}
