// Controleur UI : menu 2 modes (Original / Classique 80 niveaux), HUD, commandes et boucle de jeu.
(function (root) {
  const L = root.GemLogic;
  const C = root.GemConst;
  const R = root.GemRenderer;

  const $ = id => document.getElementById(id);
  const SPEED = 8; // pas par seconde
  const STORAGE_KEY = 'chasse-aux-gemmes-3';
  const ZOOM_CYCLE = ['auto', 'fit', 'close'];
  const ZOOM_LABEL = { auto: 'Zoom : Auto', fit: 'Zoom : Vue', close: 'Zoom : Proche' };

  // Categories du Mode Original
  const CATS = [
    { name: 'Tutoriel', desc: 'Des niveaux courts pour apprendre chaque règle.', ids: [] },
    { name: 'Simples', desc: 'Moins de 30 coups.', ids: [] },
    { name: 'Moyens', desc: 'De 30 à 60 coups.', ids: [] },
    { name: 'Difficiles', desc: 'Plus de 60 coups.', ids: [] },
  ];
  for (let i = 0; i < L.COUNT; i++) {
    const par = L.level(i).par;
    CATS[L.HINTS[i] ? 0 : par < 30 ? 1 : par <= 60 ? 2 : 3].ids.push(i);
  }
  for (const c of CATS.slice(1)) c.ids.sort((a, b) => L.level(a).par - L.level(b).par);

  const catOf = i => CATS.find(c => c.ids.includes(i));
  const stars = n => n ? '★'.repeat(n) + '☆'.repeat(3 - n) : '☆☆☆';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Persistance locale
  let save = { mode: 'original', last: 0, best: {}, classicLast: 0, classicBest: {} };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')); } catch (e) {}
  if (!save.best) save.best = {};
  if (!save.classicBest) save.classicBest = {};
  const persist = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); } catch (e) {} };

  const renderer = R.createRenderer($('c'), L);

  let menuMode = save.mode === 'classic' ? 'classic' : 'original';
  let classicQuery = '';
  let mode = menuMode;
  let li = 0, lv = null, st = null, moves = 0, hist = [];
  let anim = null, queued = null, won = false, dead = false, shot = null, blastFx = null, facing = 0;

  // --- Menu principal (Original / Classique) ---
  function renderMenu() {
    document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('active', b.dataset.mode === menuMode));
    if (menuMode === 'original') {
      $('menuSub').textContent = 'Mode Original — les 62 niveaux créés';
      $('cats').innerHTML = CATS.map(c => {
        const done = c.ids.filter(i => save.best[i]).length;
        return '<div class="cat"><h2>' + c.name + '<span>' + done + ' / ' + c.ids.length + ' réussis</span></h2><p>' + c.desc + '</p><div class="lvls">'
          + c.ids.map((i, k) => '<button data-i="' + i + '"><b>' + (k + 1) + '</b><i>' + L.level(i).par + ' coups</i><em>' + stars(save.best[i]) + '</em></button>').join('')
          + '</div></div>';
      }).join('');
      $('cats').querySelectorAll('button').forEach(b => b.onclick = () => { $('menu').hidden = true; start(+b.dataset.i, 'original'); });
      return;
    }

    const done = L.CLASSIC.filter(m => save.classicBest[m.id]).length;
    $('menuSub').textContent = 'Mode Classique — les 80 niveaux officiels de Rich Diamond (1999)';
    const q = classicQuery.trim().toLowerCase();
    const list = L.CLASSIC.map((m, i) => ({ m, i })).filter(({ m }) =>
      !q || m.title.toLowerCase().includes(q) || String(m.id) === q || ('#' + m.id) === q
    );

    $('cats').innerHTML = '<div class="cat">'
      + '<div class="classic-bar">'
      + '<h2>Rich Diamond <span>' + done + ' / ' + L.CLASSIC.length + ' réussis</span></h2>'
      + '<input id="cSearch" type="search" placeholder="Filtrer par titre ou n°..." value="' + esc(classicQuery) + '">'
      + '</div>'
      + '<div class="classic-list">'
      + list.map(({ m, i }) => {
          const rec = save.classicBest[m.id];
          const stTxt = rec ? stars(typeof rec === 'number' ? rec : rec.stars) : '☆☆☆';
          const gemsTxt = m.gems + ' diamant' + (m.gems > 1 ? 's' : '');
          const infoTxt = rec && rec.moves ? 'record ' + rec.moves + ' coups' : (m.par ? m.par + ' coups min.' : '');
          return '<button data-i="' + i + '" class="playable">'
            + '<div class="c-top"><span class="c-title">#' + m.id + ' · ' + esc(m.title) + '</span><span class="c-stars">' + stTxt + '</span></div>'
            + '<div class="c-meta"><span>' + m.w + '×' + m.h + ' · ' + gemsTxt + '</span><span>' + infoTxt + '</span></div>'
            + '</button>';
        }).join('')
      + '</div></div>';

    const inp = $('cSearch');
    if (inp) {
      inp.oninput = () => {
        classicQuery = inp.value;
        const pos = inp.selectionStart;
        renderMenu();
        const nextInp = $('cSearch');
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
      };
    }
    $('cats').querySelectorAll('.classic-list button').forEach(b => b.onclick = () => { $('menu').hidden = true; start(+b.dataset.i, 'classic'); });
  }

  function showMenu() {
    menuMode = mode;
    renderMenu();
    $('menu').hidden = false;
  }

  // --- Cycle de vie d'un niveau ---
  function start(i, m = mode) {
    mode = m;
    if (mode === 'classic') {
      li = Math.max(0, Math.min(L.CLASSIC_COUNT - 1, i || 0));
      lv = L.classicLevel(li);
      save.classicLast = li;
    } else {
      li = Math.max(0, Math.min(L.COUNT - 1, i || 0));
      lv = L.level(li);
      save.last = li;
    }
    save.mode = mode; persist();
    renderer.setLevel(lv, mode === 'classic' ? 1000 + lv.id : li);
    st = L.init(lv);
    moves = 0; hist = []; anim = null; queued = null; won = false; dead = false; shot = null; blastFx = null; facing = 0;
    $('win').hidden = true;
    $('bWait').hidden = mode !== 'classic';
    $('hint').textContent = mode === 'classic' ? (L.CLASSIC_HINTS[lv.id] || '') : (L.HINTS[li] || '');
    hud();
  }

  function hud() {
    const left = L.gemsLeft(lv, st.g);
    $('hKeys').innerHTML = ['r', 'b', 'k', 'j'].map(col => {
      const n = Math.max(0, L.keysHeld(lv, st, col));
      return n ? '<b style="color:' + C.KEY_META[col].hud + '">' + '●'.repeat(n) + '</b>' : '';
    }).join('') + (st.power > 0 ? ' <b style="color:#4de8ff">⚡' + st.power + '</b>' : '');

    if (mode === 'classic') {
      $('hLevel').textContent = 'Classique #' + lv.id + ' · ' + lv.title;
      const rec = save.classicBest[lv.id];
      const b = rec ? (typeof rec === 'number' ? rec : rec.stars) : 0;
      $('hBest').textContent = b ? stars(b) : (lv.par ? 'objectif ' + lv.par : lv.w + '×' + lv.h);
      $('bPrev').disabled = li <= 0;
      $('bFwd').disabled = li >= L.CLASSIC_COUNT - 1;
    } else {
      const cat = catOf(li), pos = cat.ids.indexOf(li);
      $('hLevel').textContent = cat.name + ' ' + (pos + 1) + ' / ' + cat.ids.length;
      const b = save.best[li];
      $('hBest').textContent = b ? stars(b) : 'objectif ' + lv.par;
      $('bPrev').disabled = pos === 0;
      $('bFwd').disabled = pos >= cat.ids.length - 1;
    }
    $('hGems').textContent = (lv.gems.length - left) + ' / ' + lv.gems.length;
    $('hMoves').textContent = moves;
    $('bUndo').disabled = !hist.length;
    $('bZoom').textContent = ZOOM_LABEL[renderer.getZoom()];
  }

  function move(d) {
    if (won || dead || shot) return;
    if (anim) { queued = d; return; }
    if (d < 4) facing = d; // 4 = passer son tour (Mode Classique)
    const ns = L.step(lv, st, d);
    if (!ns) return;
    hist.push({ st, moves });
    const stepCount = Math.max(ns.path.length || 1, ns.push && !ns.push.tp ? renderer.dist(ns.push.from, ns.push.to) : 1);
    anim = { prev: st, t: 0, push: ns.push, path: ns.path, n: stepCount };
    if (ns.blasts) blastFx = { cells: ns.blasts, t: 0 };
    st = ns; moves++; hud();
  }

  function undo() {
    if (anim || shot || !hist.length) return;
    const s = hist.pop();
    st = s.st; moves = s.moves; won = false; dead = false; queued = null; blastFx = null;
    $('win').hidden = true; hud();
  }

  function victory() {
    won = true;
    const stCount = lv.par ? (moves <= Math.ceil(lv.par * 1.1) ? 3 : moves <= lv.par * 1.5 ? 2 : 1) : 3;
    if (mode === 'classic') {
      const prev = save.classicBest[lv.id];
      const prevStars = prev ? (typeof prev === 'number' ? prev : prev.stars) : 0;
      const prevMoves = prev && prev.moves ? prev.moves : Infinity;
      save.classicBest[lv.id] = { stars: Math.max(prevStars, stCount), moves: Math.min(prevMoves, moves) };
      persist(); hud();
      const last = li >= L.CLASSIC_COUNT - 1;
      $('winTitle').textContent = '#' + lv.id + ' · ' + lv.title;
      $('stars').textContent = stars(stCount);
      $('winText').textContent = lv.par ? moves + ' coups (minimum possible : ' + lv.par + ')' : 'Réussi en ' + moves + ' coups !';
      $('bNext').textContent = last ? 'Retour au menu' : 'Niveau suivant';
    } else {
      save.best[li] = Math.max(save.best[li] || 0, stCount);
      persist(); hud();
      const cat = catOf(li), last = cat.ids.indexOf(li) === cat.ids.length - 1;
      $('winTitle').textContent = last ? cat.name + ' : terminé !' : 'Bravo !';
      $('stars').textContent = stars(stCount);
      $('winText').textContent = moves + ' coups (minimum possible : ' + lv.par + ')';
      $('bNext').textContent = last ? 'Retour au menu' : 'Niveau suivant';
    }
    $('win').hidden = false;
  }

  function killed() {
    dead = true;
    const d = st.dead || {};
    let title = 'Aïe !', text = 'Annule ce coup pour essayer autrement.';
    if (d.enemy) {
      title = d.enemy === 'spider' ? 'Dévoré par l\'araignée !' : d.enemy === 'robot' ? 'Zappé par le robot !' : 'Aïe, un monstre !';
      text = 'Observe le mouvement des monstres ou bloque-les avant de passer.';
    } else if (d.crushed) {
      title = 'Écrasé par un rocher !';
      text = 'Un rocher déclenché descend d\'une case par tour : avance ou écarte-toi, sans t\'arrêter dessous.';
    } else if (d.arrow) {
      title = 'Touché par une flèche !';
      text = 'Une flèche lancée avance d\'une case par tour : cours devant elle ou sors de sa ligne.';
    } else if (d.bomb) {
      title = 'Boum ! Explosion !';
      text = 'Éloigne-toi d\'au moins deux cases avant qu\'une bombe n\'explose.';
    } else if (d.hazard) {
      title = d.hazard === 'lava' ? 'Tombé dans la lave !' : d.hazard === 'pit' ? 'Tombé dans le trou !' : 'Plouf ! Dans l\'eau !';
      text = 'Attention aux glissades sur la glace vers un piège.';
    } else if (d.c !== undefined) {
      title = 'Aïe, une flèche !';
      text = 'Les statues tirent en ligne droite : abrite-toi derrière un rocher ou une caisse.';
    }
    $('winTitle').textContent = title;
    $('stars').textContent = '';
    $('winText').textContent = text;
    $('bNext').textContent = 'Annuler ce pas';
    $('win').hidden = false;
  }

  const near = k => {
    if (mode === 'classic') { const n = li + k; return n >= 0 && n < L.CLASSIC_COUNT ? n : undefined; }
    const ids = catOf(li).ids;
    return ids[ids.indexOf(li) + k];
  };

  function cycleZoom() {
    const idx = (ZOOM_CYCLE.indexOf(renderer.getZoom()) + 1) % ZOOM_CYCLE.length;
    renderer.setZoom(ZOOM_CYCLE[idx]);
    hud();
  }

  // --- Boucle d'animation ---
  let lastT = 0;
  function frame(ms) {
    const t = ms / 1000, dt = Math.min(0.05, t - lastT); lastT = t;
    if (anim) {
      anim.t += dt * SPEED * (anim.n > 1 ? 1.8 : 1);
      if (anim.t >= anim.n) {
        anim = null;
        if (st.dead) {
          queued = null;
          if (st.dead.c !== undefined) shot = { t: 0, from: st.dead.c, to: st.p };
          else killed();
        } else if (L.won(lv, st)) victory();
        else if (queued !== null) { const d = queued; queued = null; move(d); }
      }
    }
    if (shot) {
      const A = renderer.cellXY(shot.from), B = renderer.cellXY(shot.to);
      shot.t += dt * 16 / Math.max(1, Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]));
      if (shot.t >= 1) { shot = null; killed(); }
    }
    if (blastFx) {
      blastFx.t += dt * 3.5;
      if (blastFx.t >= 1) blastFx = null;
    }
    renderer.draw(st, anim, shot, blastFx, facing, t);
    requestAnimationFrame(frame);
  }

  // --- Commandes clavier, tactile et boutons ---
  const KEYS = { ArrowRight: 0, d: 0, ArrowLeft: 1, q: 1, a: 1, ArrowDown: 2, s: 2, ArrowUp: 3, z: 3, w: 3 };
  addEventListener('keydown', e => {
    if (!$('menu').hidden) return;
    if (e.key === 'Escape') return showMenu();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k in KEYS) { e.preventDefault(); move(KEYS[k]); }
    else if (k === ' ' || k === 'p') { e.preventDefault(); move(4); }
    else if (k === 'Backspace' || k === 'u') undo();
    else if (k === 'r') start(li, mode);
    else if (k === 'v') cycleZoom();
    else if (k === 'Enter' && (won || dead)) $('bNext').click();
  });

  let down = null;
  $('c').addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  addEventListener('pointerup', e => {
    if (!down) return;
    const dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null;
    if (Math.hypot(dx, dy) < 20) return;
    const gx = dx + 2 * dy, gy = 2 * dy - dx;
    move(Math.abs(gx) >= Math.abs(gy) ? (gx > 0 ? 0 : 1) : (gy > 0 ? 2 : 3));
  });

  document.querySelectorAll('#modes button').forEach(b => b.onclick = () => {
    menuMode = b.dataset.mode; save.mode = menuMode; persist(); renderMenu();
  });
  document.querySelectorAll('#pad button').forEach(b => b.onclick = () => move(+b.dataset.d));
  $('bUndo').onclick = undo;
  $('bWait').onclick = () => move(4);
  $('bReset').onclick = () => start(li, mode);
  $('bZoom').onclick = cycleZoom;
  $('bPrev').onclick = () => { const n = near(-1); if (n !== undefined) start(n, mode); };
  $('bFwd').onclick = () => { const n = near(1); if (n !== undefined) start(n, mode); };
  $('bMenu').onclick = showMenu;
  $('bNext').onclick = () => {
    if (dead) return undo();
    const n = near(1);
    return n === undefined ? showMenu() : start(n, mode);
  };
  addEventListener('resize', () => renderer.resize());

  start(mode === 'classic' ? save.classicLast : save.last, mode);
  showMenu();
  requestAnimationFrame(frame);
})(this);
