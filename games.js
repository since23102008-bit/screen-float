// مركز الألعاب: 2048 + لعبة ذاكرة — بالإيماءات أو اللمس
const LS = 'atom.games';

function loadScores() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } }
function saveScore(game, score) {
  const s = loadScores();
  if (!s[game] || score > s[game]) s[game] = score;
  localStorage.setItem(LS, JSON.stringify(s));
}
function best(game) { return loadScores()[game] || 0; }

/* ================= 2048 ================= */
function make2048() {
  let grid = [];
  let score = 0;
  const SIZE = 4;

  function reset() {
    grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
    score = 0;
    add(); add();
  }
  function add() {
    const empty = [];
    for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (!grid[r][c]) empty.push([r, c]);
    if (!empty.length) return;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    grid[r][c] = Math.random() < 0.9 ? 2 : 4;
  }
  function slideRow(row) {
    const vals = row.filter(v => v);
    const out = [];
    for (let i = 0; i < vals.length; i++) {
      if (vals[i] === vals[i + 1]) { out.push(vals[i] * 2); score += vals[i] * 2; i++; }
      else out.push(vals[i]);
    }
    while (out.length < SIZE) out.push(0);
    return out;
  }
  function move(dir) {
    const before = JSON.stringify(grid);
    for (let i = 0; i < SIZE; i++) {
      let line;
      if (dir === 'left') line = grid[i].slice();
      else if (dir === 'right') line = grid[i].slice().reverse();
      else if (dir === 'up') line = grid.map(r => r[i]);
      else line = grid.map(r => r[i]).reverse();
      line = slideRow(line);
      if (dir === 'left') grid[i] = line;
      else if (dir === 'right') grid[i] = line.reverse();
      else if (dir === 'up') line.forEach((v, r) => grid[r][i] = v);
      else line.reverse().forEach((v, r) => grid[r][i] = v);
    }
    if (JSON.stringify(grid) !== before) { add(); saveScore('2048', score); return true; }
    return false;
  }
  reset();
  return { get grid() { return grid; }, get score() { return score; }, move, reset };
}

export const game2048 = {
  title: '2048',
  w: 320,
  html: () => `<div class="g-top"><span>النقاط: <b data-score>0</b></span><span class="tiny">أفضل: <b data-best>0</b></span></div>
    <div class="g-2048" data-grid dir="ltr"></div>
    <div class="g-dirs" dir="ltr">
      <button class="gd" data-dir="up">▲</button>
      <div><button class="gd" data-dir="left">◀</button><button class="gd" data-dir="down">▼</button><button class="gd" data-dir="right">▶</button></div>
    </div>`,
  init(el) {
    const g = make2048();
    const gridEl = el.querySelector('[data-grid]');
    const scoreEl = el.querySelector('[data-score]');
    const bestEl = el.querySelector('[data-best]');
    function paint() {
      gridEl.innerHTML = g.grid.flat().map(v => `<div class="cell${v ? ' v' + Math.min(11, Math.log2(v)) : ''}">${v || ''}</div>`).join('');
      scoreEl.textContent = g.score;
      bestEl.textContent = best('2048');
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-dir]');
      if (b) { g.move(b.dataset.dir); paint(); }
    });
    let sx = 0, sy = 0;
    el.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      g.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      paint();
    }, { passive: true });
    paint();
  }
};

/* ================= لعبة الذاكرة ================= */
const FACES = ['◈', '★', '▲', '●', '◆', '■', '✦', '❖'];

export const memoryGame = {
  title: 'لعبة ذاكرة',
  w: 320,
  html: () => `<div class="g-top"><span>حركات: <b data-moves>0</b></span><span class="tiny">أفضل: <b data-best>0</b></span></div>
    <div class="g-mem" data-grid dir="ltr"></div>
    <button class="g-reset" data-reset>لعبة جديدة</button>`,
  init(el) {
    const gridEl = el.querySelector('[data-grid]');
    let cards = [], open = [], moves = 0, lock = false;
    function deal() {
      cards = [...FACES, ...FACES].sort(() => Math.random() - 0.5).map(f => ({ f, up: false, done: false }));
      open = []; moves = 0; lock = false;
      paint();
    }
    function paint() {
      gridEl.innerHTML = cards.map((c, i) =>
        `<button class="mcard${c.up ? ' up' : ''}${c.done ? ' done' : ''}" data-i="${i}">${c.up || c.done ? c.f : ''}</button>`).join('');
      el.querySelector('[data-moves]').textContent = moves;
      el.querySelector('[data-best]').textContent = best('memory');
    }
    gridEl.addEventListener('click', e => {
      const b = e.target.closest('[data-i]');
      if (!b || lock) return;
      const i = Number(b.dataset.i), c = cards[i];
      if (c.up || c.done) return;
      c.up = true;
      open.push(i);
      paint();
      if (open.length === 2) {
        moves++;
        const [a, bb] = open;
        if (cards[a].f === cards[bb].f) {
          cards[a].done = cards[bb].done = true;
          open = [];
          const done = cards.filter(x => x.done).length;
          if (done === cards.length) { saveScore('memory', Math.max(1, 100 - moves * 3)); }
          paint();
        } else {
          lock = true;
          setTimeout(() => {
            cards[a].up = cards[bb].up = false;
            open = []; lock = false; paint();
          }, 700);
        }
      }
    });
    el.querySelector('[data-reset]').onclick = deal;
    deal();
  }
};
