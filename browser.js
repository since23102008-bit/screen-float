// وحدة المتصفح: تبويبات + شريط عنوان + سجل + مفضلة + رجوع/تقدم/تحديث
const LS_BM = 'atom.bookmarks';

function readBookmarks() {
  try { return JSON.parse(localStorage.getItem(LS_BM) || '[]'); } catch { return []; }
}
function writeBookmarks(list) { localStorage.setItem(LS_BM, JSON.stringify(list.slice(0, 30))); }

function normalize(input) {
  const s = (input || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(s)) return 'https://' + s;
  return 'https://duckduckgo.com/?q=' + encodeURIComponent(s);
}

export const browserApp = {
  title: 'متصفح',
  w: 350,
  html: () => `
    <div class="br-tabs" data-tabs></div>
    <div class="br-bar">
      <button class="br-b" data-act="back" title="رجوع">‹</button>
      <button class="br-b" data-act="fwd" title="تقدم">›</button>
      <button class="br-b" data-act="reload" title="تحديث">⟳</button>
      <input class="br-url" data-url placeholder="اكتب رابط أو بحث…" inputmode="url" dir="ltr">
      <button class="br-b go" data-act="go" title="فتح">↵</button>
    </div>
    <div class="br-sub">
      <button class="br-t" data-act="hist">السجل</button>
      <button class="br-t" data-act="bm">المفضلة</button>
      <button class="br-t" data-act="star">☆ احفظ</button>
      <button class="br-t" data-act="newtab">+ تاب</button>
      <button class="br-t" data-act="external">↗ خارجي</button>
    </div>
    <div class="br-note" data-note hidden></div>
    <div class="br-list" data-list hidden></div>
    <div class="br-frame"><iframe data-frame src="./start.html" title="محتوى"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"></iframe></div>`,

  init(el) {
    const state = {
      tabs: [{ url: './start.html', hist: ['./start.html'], idx: 0, title: 'البداية' }],
      cur: 0
    };
    const $ = s => el.querySelector(s);
    const frame = $('[data-frame]'), urlInput = $('[data-url]');
    const tabsEl = $('[data-tabs]'), listEl = $('[data-list]'), noteEl = $('[data-note]');
    let loadTimer = null;

    const tab = () => state.tabs[state.cur];

    function renderTabs() {
      tabsEl.innerHTML = '';
      state.tabs.forEach((t, i) => {
        const b = document.createElement('button');
        b.className = 'br-tab' + (i === state.cur ? ' on' : '');
        b.innerHTML = '<span></span><i>✕</i>';
        b.firstChild.textContent = t.title || 'تاب';
        b.onclick = e => {
          if (e.target.tagName === 'I') {
            if (state.tabs.length === 1) return;
            state.tabs.splice(i, 1);
            state.cur = Math.min(state.cur, state.tabs.length - 1);
            load(state.tabs[state.cur].url, false);
          } else {
            state.cur = i;
            load(state.tabs[i].url, false);
          }
          renderTabs();
        };
        tabsEl.appendChild(b);
      });
    }

    function load(url, push = true) {
      const t = tab();
      if (!url) return;
      t.url = url;
      if (push) { t.hist = t.hist.slice(0, t.idx + 1); t.hist.push(url); t.idx = t.hist.length - 1; }
      t.title = (url.replace(/^https?:\/\//, '').split('/')[0] || 'تاب').slice(0, 18);
      urlInput.value = url === './start.html' ? '' : url;
      frame.src = url;
      noteEl.hidden = true;
      clearTimeout(loadTimer);
      loadTimer = setTimeout(() => {
        noteEl.hidden = false;
        noteEl.textContent = 'لو الصفحة فاضية، الموقع ده بيمنع العرض جوه إطار — جرّب "↗ خارجي".';
      }, 3500);
      frame.onload = () => { clearTimeout(loadTimer); noteEl.hidden = true; };
      renderTabs();
    }

    function go(delta) {
      const t = tab();
      const ni = t.idx + delta;
      if (ni < 0 || ni >= t.hist.length) return;
      t.idx = ni;
      load(t.hist[ni], false);
    }

    function showList(kind) {
      if (!listEl.hidden && listEl.dataset.kind === kind) { listEl.hidden = true; return; }
      listEl.dataset.kind = kind;
      listEl.hidden = false;
      listEl.innerHTML = '';
      const items = kind === 'hist' ? tab().hist.slice().reverse() : readBookmarks();
      if (!items.length) { listEl.innerHTML = '<div class="tiny">فاضي</div>'; return; }
      items.forEach(u => {
        const b = document.createElement('button');
        b.className = 'br-item';
        b.textContent = kind === 'hist' ? u.replace(/^https?:\/\//, '') : (u.title || u.url);
        b.onclick = () => { listEl.hidden = true; load(kind === 'hist' ? u : u.url); };
        listEl.appendChild(b);
      });
    }

    el.addEventListener('click', e => {
      const act = e.target.dataset && e.target.dataset.act;
      if (!act) return;
      if (act === 'back') go(-1);
      if (act === 'fwd') go(1);
      if (act === 'reload') load(tab().url, false);
      if (act === 'go') load(normalize(urlInput.value));
      if (act === 'hist') showList('hist');
      if (act === 'bm') showList('bm');
      if (act === 'newtab') {
        state.tabs.push({ url: './start.html', hist: ['./start.html'], idx: 0, title: 'تاب جديد' });
        state.cur = state.tabs.length - 1;
        load('./start.html', false);
      }
      if (act === 'star') {
        const url = tab().url;
        const bm = readBookmarks();
        if (!bm.some(b => b.url === url)) { bm.unshift({ url, title: tab().title }); writeBookmarks(bm); }
        noteEl.hidden = false; noteEl.textContent = 'اتحفظت في المفضلة ✓';
        setTimeout(() => noteEl.hidden = true, 1600);
      }
      if (act === 'external') window.open(tab().url, '_blank', 'noopener');
    });

    urlInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); load(normalize(urlInput.value)); }
    });

    // روابط صفحة البداية المحلية
    frame.addEventListener('load', () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        doc.addEventListener('click', ev => {
          const a = ev.target.closest && ev.target.closest('[data-go]');
          if (!a) return;
          ev.preventDefault();
          load(a.dataset.go);
        });
      } catch (err) { /* صفحة خارجية — مفيش وصول */ }
    });

    renderTabs();
    load('./start.html', false);
  }
};
