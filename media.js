// مركز الوسائط: فيديو/صوت من ملفات المستخدم + معرض صور — مفيش أي موسيقى مضافة
export const mediaApp = {
  title: 'وسائط',
  w: 340,
  html: () => `
    <div class="md-pick">
      <label class="md-btn">فيديو أو صوت<input type="file" data-file accept="video/*,audio/*" hidden></label>
      <span class="tiny" data-name>مفيش ملف</span>
    </div>
    <div class="md-stage" data-stage>
      <div class="md-empty">اختار ملف فيديو أو صوت من جهازك</div>
    </div>
    <div class="md-bar" data-bar hidden>
      <button class="md-b" data-act="toggle">▶</button>
      <input class="md-seek" data-seek type="range" min="0" max="1000" value="0">
      <span class="md-time" data-time>0:00</span>
      <button class="md-b" data-act="mute">🔊</button>
    </div>
    <div class="tiny">الصوت بيشتغل من الملف اللي بتختاره بس — التطبيق نفسه مش بيضيف أي صوت.</div>`,
  init(el) {
    const $ = s => el.querySelector(s);
    const stage = $('[data-stage]'), bar = $('[data-bar]'), seek = $('[data-seek]'), timeEl = $('[data-time]'), nameEl = $('[data-name]');
    let media = null, url = null;

    function fmt(t) {
      if (!isFinite(t)) return '0:00';
      const m = Math.floor(t / 60), s = Math.floor(t % 60);
      return m + ':' + String(s).padStart(2, '0');
    }

    el.querySelector('[data-file]').addEventListener('change', e => {
      const f = e.target.files[0];
      if (!f) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(f);
      const isVideo = f.type.startsWith('video');
      stage.innerHTML = '';
      media = document.createElement(isVideo ? 'video' : 'audio');
      media.src = url;
      media.controls = false;
      media.playsInline = true;
      media.preload = 'metadata';
      media.className = 'md-media';
      stage.appendChild(media);
      bar.hidden = false;
      nameEl.textContent = f.name.slice(0, 26);
      media.addEventListener('timeupdate', () => {
        if (!media.duration) return;
        seek.value = Math.round(media.currentTime / media.duration * 1000);
        timeEl.textContent = fmt(media.currentTime);
      });
      media.addEventListener('loadedmetadata', () => { timeEl.textContent = '0:00 / ' + fmt(media.duration); });
      media.addEventListener('play', () => el.querySelector('[data-act="toggle"]').textContent = '⏸');
      media.addEventListener('pause', () => el.querySelector('[data-act="toggle"]').textContent = '▶');
      e.target.value = '';
    });

    el.addEventListener('click', e => {
      const a = e.target.closest('[data-act]');
      if (!a || !media) return;
      if (a.dataset.act === 'toggle') media.paused ? media.play().catch(() => {}) : media.pause();
      if (a.dataset.act === 'mute') { media.muted = !media.muted; a.textContent = media.muted ? '🔇' : '🔊'; }
    });
    seek.addEventListener('input', () => {
      if (media && media.duration) media.currentTime = seek.value / 1000 * media.duration;
    });
    const obs = new MutationObserver(() => {
      if (!document.body.contains(el)) { if (media) media.pause(); obs.disconnect(); }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
};

export const galleryApp = {
  title: 'معرض',
  w: 330,
  html: () => `
    <label class="md-btn wide">اختار صور<input type="file" data-pick accept="image/*" multiple hidden></label>
    <div class="gl-grid" data-grid><div class="tiny">اختار صور من جهازك</div></div>`,
  init(el) {
    const grid = el.querySelector('[data-grid]');
    el.querySelector('[data-pick]').addEventListener('change', e => {
      const files = [...e.target.files].slice(0, 24);
      if (!files.length) return;
      grid.innerHTML = '';
      files.forEach(f => {
        const url = URL.createObjectURL(f);
        const img = document.createElement('img');
        img.src = url;
        img.className = 'gl-img';
        img.onclick = () => {
          const big = el.querySelector('.gl-big');
          if (big) big.remove();
          const v = document.createElement('img');
          v.src = url; v.className = 'gl-big';
          v.onclick = () => v.remove();
          el.appendChild(v);
        };
        grid.appendChild(img);
      });
      e.target.value = '';
    });
  }
};
