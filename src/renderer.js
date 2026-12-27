// Rendu Canvas 2D isometrique + camera intelligente avec zoom pour grands niveaux.
(function (root) {
  const C = typeof module !== 'undefined' ? require('./constants.js') : root.GemConst;
  const { DIRS, ONEWAY, KEY_META, TP_COLORS, GEM_COLORS } = C;

  const WT = 0.42; // epaisseur des cloisons en fraction de case

  function createRenderer(canvas, engine) {
    const ctx = canvas.getContext('2d');
    let lv = null, levelSeed = 1;
    let cw = 640, ch = 400;
    let TW = 48, TH = 24, WH = 20, SLAB = 7, ox = 0, oy = 0;
    let camX = 0, camY = 0, camInit = false;
    let zoomMode = 'auto'; // 'auto' | 'fit' | 'close'

    const iso = (x, y) => [ox + (x - y) * TW / 2 - camX, oy + (x + y + 1) * TH / 2 - camY];
    const isoWorld = (x, y) => [ox + (x - y) * TW / 2, oy + (x + y + 1) * TH / 2];
    const cellXY = c => [c % lv.w, (c / lv.w) | 0];
    const dist = (a, b) => { const A = cellXY(a), B = cellXY(b); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]); };
    const lerpCell = (a, b, f) => { const A = cellXY(a), B = cellXY(b); return [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]; };
    const cellHash = (x, y) => ((x * 73856093) ^ (y * 19349663) ^ (levelSeed * 83492791)) >>> 0;

    function setLevel(levelObj, seed) {
      lv = levelObj;
      levelSeed = (seed || 0) + 1;
      camInit = false;
      // Precalcul des haies bordant les zones jouables
      lv.hedge = lv.tiles.map((t, c) => t === '#' && [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => {
        const x = c % lv.w + dx, y = ((c / lv.w) | 0) + dy;
        return x >= 0 && y >= 0 && x < lv.w && y < lv.h && !'# '.includes(lv.tiles[y * lv.w + x]);
      })));
      resize();
    }

    function setZoom(z) { zoomMode = z; camInit = false; resize(); }
    function getZoom() { return zoomMode; }

    function resize() {
      if (!lv) return;
      const n = (lv.w + lv.h) / 2;
      const maxW = Math.max(280, Math.min(window.innerWidth - 24, 960));
      const maxH = Math.max(220, window.innerHeight - 270);
      const hFor = tw => tw * 0.5 * n + tw * 0.42 + tw * 0.14 + 14;
      const fitTW = Math.min((maxW - 8) / n, (maxH - 14) / (0.5 * n + 0.56));

      let useCamera = false;
      if (zoomMode === 'fit') {
        TW = Math.max(8, fitTW);
      } else if (zoomMode === 'close') {
        TW = Math.max(46, Math.min(64, fitTW * 1.45));
        useCamera = TW > fitTW * 1.02;
      } else {
        // 'auto' : affiche tout si les tuiles sont lisibles, sinon active la camera qui suit le joueur
        const minComfortable = Math.min(44, Math.max(32, maxW / 18));
        if (fitTW < minComfortable) { TW = minComfortable; useCamera = true; }
        else TW = fitTW;
      }

      TH = TW / 2; WH = TW * 0.42; SLAB = TW * 0.14;
      ox = 4 + lv.h * TW / 2; oy = WH + 6;

      if (useCamera) {
        cw = maxW;
        ch = Math.min(maxH, Math.max(300, Math.round(hFor(TW))));
      } else {
        cw = Math.round(TW * n + 8);
        ch = Math.round(hFor(TW));
        camX = 0; camY = 0;
      }
      lv._useCamera = useCamera;

      const dpr = window.devicePixelRatio || 1;
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function updateCamera(px, py) {
      if (!lv._useCamera) { camX = 0; camY = 0; return; }
      const [wx, wy] = isoWorld(px, py);
      const totalW = (lv.w + lv.h) * TW / 2 + 8;
      const totalH = (lv.w + lv.h) * TH / 2 + WH + SLAB + 16;
      const targetX = Math.max(0, Math.min(Math.max(0, totalW - cw), wx - cw / 2));
      const targetY = Math.max(0, Math.min(Math.max(0, totalH - ch), wy - ch / 2));
      if (!camInit) { camX = targetX; camY = targetY; camInit = true; }
      else { camX += (targetX - camX) * 0.22; camY += (targetY - camY) * 0.22; }
    }

    // --- primitives geometriques ---
    function poly(pts, fill) {
      ctx.beginPath();
      pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
    }
    const diamond = (cx, cy, s = 1) => [[cx, cy - TH / 2 * s], [cx + TW / 2 * s, cy], [cx, cy + TH / 2 * s], [cx - TW / 2 * s, cy]];
    const pt = (u, v, z = 0) => { const p = iso(u - 0.5, v - 0.5); return [p[0], p[1] - z]; };

    function drawBlock(cx, cy, h, top, left, right, s = 1) {
      const a = TW / 2 * s, b = TH / 2 * s;
      poly([[cx - a, cy], [cx, cy + b], [cx, cy + b - h], [cx - a, cy - h]], left);
      poly([[cx + a, cy], [cx, cy + b], [cx, cy + b - h], [cx + a, cy - h]], right);
      poly(diamond(cx, cy - h, s), top);
    }

    function box(u0, v0, u1, v1, h, top, left, right) {
      poly([pt(u0, v1), pt(u1, v1), pt(u1, v1, h), pt(u0, v1, h)], left);
      poly([pt(u1, v0), pt(u1, v1), pt(u1, v1, h), pt(u1, v0, h)], right);
      poly([pt(u0, v0, h), pt(u1, v0, h), pt(u1, v1, h), pt(u0, v1, h)], top);
    }

    const isConcealed = (c, world) => !!(lv.hidden && lv.hidden[c] && !(world.rev && world.rev[c]));

    const wallish = (i, j, world) => {
      if (i < 0 || j < 0 || i >= lv.w || j >= lv.h) return false;
      const c = j * lv.w + i, t = lv.tiles[c];
      return 'RBGKJu'.includes(t) || lv.hedge[c] || ((t === 'b' || t === 'd' || t === 'e') && (world.f[c] || 0) < 3);
    };

    function drawBar(x, y, h, colors, world) {
      const a = 0.5 - WT / 2, b = 0.5 + WT / 2;
      if (wallish(x - 1, y, world) || wallish(x + 1, y, world)) box(x, y + a, x + 1, y + b, h, ...colors);
      else box(x + a, y, x + b, y + 1, h, ...colors);
    }

    // --- decors et tuiles ---
    function drawTree(x, y) {
      const [cx, cy] = iso(x, y), hsh = cellHash(x, y), k = 0.85 + (hsh % 5) * 0.08, u = TW * k;
      const ball = (dx, dy, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx + dx * u, cy + dy * u, r * u, 0, 7); ctx.fill(); };
      ctx.fillStyle = 'rgba(0,0,0,.22)';
      ctx.beginPath(); ctx.ellipse(cx, cy, u * 0.3, u * 0.14, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(cx - u * 0.04, cy - u * 0.26, u * 0.08, u * 0.26);
      const dark = hsh % 3 === 0;
      ball(0, -0.36, 0.27, dark ? '#256b2f' : '#2f7a33');
      ball(-0.14, -0.44, 0.2, dark ? '#2f7f38' : '#3c9440');
      ball(0.13, -0.47, 0.19, dark ? '#2f7f38' : '#3c9440');
      ball(-0.02, -0.58, 0.19, dark ? '#3f9646' : '#56b052');
      ball(-0.08, -0.64, 0.07, dark ? '#58ad5c' : '#7ccb6e');
    }

    function drawWall(x, y, world) {
      const c = y * lv.w + x;
      if (!lv.hedge[c]) return drawTree(x, y);
      const W = (i, j) => wallish(i, j, world);
      const H = WH * 0.8, a = 0.5 - WT / 2, b = 0.5 + WT / 2;
      const ivy = lv.ivy && lv.ivy[c];
      const C = ivy ? ['#598c4a', '#446e38', '#34572b'] : ['#4f9a3a', '#3b7a2c', '#2f6524'];
      const tufts = [[0.5, 0.5]];
      if (W(x, y - 1)) { box(x + a, y, x + b, y + a, H, ...C); tufts.push([0.5, 0.14]); }
      if (W(x - 1, y)) { box(x, y + a, x + a, y + b, H, ...C); tufts.push([0.14, 0.5]); }
      box(x + a, y + a, x + b, y + b, H, ...C);
      if (W(x + 1, y)) { box(x + b, y + a, x + 1, y + b, H, ...C); tufts.push([0.86, 0.5]); }
      if (W(x, y + 1)) { box(x + a, y + b, x + b, y + 1, H, ...C); tufts.push([0.5, 0.86]); }
      const hsh = cellHash(x, y);
      tufts.forEach(([u, v], i) => {
        const q = pt(x + u, y + v, H), j = ((hsh >> (i * 3)) % 5 - 2) * TW * 0.012;
        ctx.fillStyle = '#69b84c'; ctx.beginPath(); ctx.ellipse(q[0] + j, q[1], TW * 0.075, TW * 0.045, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#8fd66a'; ctx.beginPath(); ctx.ellipse(q[0] + j - TW * 0.02, q[1] - TW * 0.012, TW * 0.03, TW * 0.018, 0, 0, 7); ctx.fill();
        if (ivy || (hsh >> (i + 9)) % 6 === 0) {
          ctx.fillStyle = ivy ? '#ffe066' : '#ff8fb0';
          ctx.beginPath(); ctx.arc(q[0] - j, q[1] + TW * 0.01, TW * 0.018, 0, 7); ctx.fill();
        }
      });
    }

    function drawBreakWall(x, y, t, dmg, turn) {
      const H = WH * 0.88;
      const colors = t === 'b' ? ['#9b8d79', '#7a6e5d', '#615648']
        : t === 'd' ? ['#c4885a', '#99643d', '#754b2c']
        : ['#a87759', '#82573d', '#63412d'];
      box(x + 0.1, y + 0.1, x + 0.9, y + 0.9, H, ...colors);
      const q = pt(x + 0.5, y + 0.5, H);
      // fissures visibles
      ctx.strokeStyle = '#33281e'; ctx.lineWidth = Math.max(1, TW * 0.024); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(q[0] - TW * 0.14, q[1] - TH * 0.05); ctx.lineTo(q[0], q[1] + TH * 0.04); ctx.lineTo(q[0] + TW * 0.12, q[1] - TH * 0.08);
      if (dmg >= 1) { ctx.moveTo(q[0], q[1] + TH * 0.04); ctx.lineTo(q[0] - TW * 0.08, q[1] + TH * 0.16); }
      if (dmg >= 2) { ctx.moveTo(q[0], q[1] + TH * 0.04); ctx.lineTo(q[0] + TW * 0.15, q[1] + TH * 0.12); }
      ctx.stroke();
      if (t === 'd' || t === 'e') {
        const rem = Math.max(1, (t === 'd' ? 3 : 10) - turn);
        ctx.fillStyle = '#fff3d1';
        ctx.font = 'bold ' + Math.max(9, Math.round(TW * 0.24)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(rem), q[0], q[1]);
      }
    }

    function drawSlope(x, y, kind) {
      // '/' = diagonale SW-NE (u+v=1), '\' = diagonale NW-SE (u=v)
      const H = WH * 0.78;
      if (kind === '/') {
        const A = pt(x + 0.12, y + 0.88), B = pt(x + 0.88, y + 0.12), C1 = pt(x + 0.88, y + 0.88);
        const At = pt(x + 0.12, y + 0.88, H), Bt = pt(x + 0.88, y + 0.12, H), Ct = pt(x + 0.88, y + 0.88, H);
        poly([A, C1, Ct, At], '#6e7b85');
        poly([C1, B, Bt, Ct], '#53606b');
        poly([At, Bt, Ct], '#a7b5bf');
        ctx.strokeStyle = '#e5eef5'; ctx.lineWidth = Math.max(1.5, TW * 0.035);
        ctx.beginPath(); ctx.moveTo(At[0], At[1]); ctx.lineTo(Bt[0], Bt[1]); ctx.stroke();
      } else {
        const A = pt(x + 0.12, y + 0.12), B = pt(x + 0.88, y + 0.88), C1 = pt(x + 0.12, y + 0.88);
        const At = pt(x + 0.12, y + 0.12, H), Bt = pt(x + 0.88, y + 0.88, H), Ct = pt(x + 0.12, y + 0.88, H);
        poly([C1, B, Bt, Ct], '#53606b');
        poly([A, C1, Ct, At], '#6e7b85');
        poly([At, Bt, Ct], '#a7b5bf');
        ctx.strokeStyle = '#e5eef5'; ctx.lineWidth = Math.max(1.5, TW * 0.035);
        ctx.beginPath(); ctx.moveTo(At[0], At[1]); ctx.lineTo(Bt[0], Bt[1]); ctx.stroke();
      }
    }

    function drawTeeter(x, y, orient) {
      const [cx, cy] = iso(x, y);
      const p1 = orient === 'l' ? pt(x + 0.16, y + 0.84, WH * 0.22) : pt(x + 0.16, y + 0.16, WH * 0.22);
      const p2 = orient === 'l' ? pt(x + 0.84, y + 0.16, WH * 0.22) : pt(x + 0.84, y + 0.84, WH * 0.22);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(3, TW * 0.11); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1] + WH * 0.18); ctx.lineTo(p2[0], p2[1] + WH * 0.18); ctx.stroke();
      ctx.strokeStyle = '#e89d41'; ctx.lineWidth = Math.max(2.5, TW * 0.09);
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
      ctx.fillStyle = '#d9dfe6'; ctx.beginPath(); ctx.arc(cx, cy - WH * 0.22, TW * 0.08, 0, 7); ctx.fill();
      ctx.fillStyle = '#4a5560'; ctx.beginPath(); ctx.arc(cx, cy - WH * 0.22, TW * 0.035, 0, 7); ctx.fill();
    }

    function drawBouncer(cx, cy) {
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(cx, cy + TH * 0.04, TW * 0.3, TH * 0.28, 0, 0, 7); ctx.fill();
      const y = cy - TW * 0.12;
      ctx.fillStyle = '#c83e3b'; ctx.beginPath(); ctx.ellipse(cx, y + TW * 0.04, TW * 0.27, TH * 0.27, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.ellipse(cx, y, TW * 0.27, TH * 0.25, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.ellipse(cx, y, TW * 0.15, TH * 0.14, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff5d6'; ctx.beginPath(); ctx.ellipse(cx - TW * 0.05, y - TH * 0.03, TW * 0.06, TH * 0.05, 0, 0, 7); ctx.fill();
    }

    function drawOneWay(x, y, d) {
      const [cx, cy] = iso(x, y), [dx, dy] = DIRS[d];
      poly(diamond(cx, cy, 0.86), '#4c6570');
      poly(diamond(cx, cy, 0.72), '#334852');
      const a = pt(x + 0.5 - dx * 0.22, y + 0.5 - dy * 0.22, 0);
      const b = pt(x + 0.5 + dx * 0.24, y + 0.5 + dy * 0.24, 0);
      const l = pt(x + 0.5 + dx * 0.02 - dy * 0.18, y + 0.5 + dy * 0.02 + dx * 0.18, 0);
      const r = pt(x + 0.5 + dx * 0.02 + dy * 0.18, y + 0.5 + dy * 0.02 - dx * 0.18, 0);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = Math.max(1.5, TW * 0.045); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(l[0], l[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
    }

    function drawShooter(x, y, d) {
      const H = WH * 1.4, [dx, dy] = DIRS[d];
      box(x + 0.2, y + 0.2, x + 0.8, y + 0.8, H, '#d6cfba', '#a39b87', '#857d6c');
      ctx.fillStyle = '#2b1b1b';
      if (d === 0) { const p = pt(x + 0.8, y + 0.5, H * 0.55); ctx.beginPath(); ctx.ellipse(p[0], p[1], TW * 0.05, TW * 0.07, 0, 0, 7); ctx.fill(); }
      if (d === 2) { const p = pt(x + 0.5, y + 0.8, H * 0.55); ctx.beginPath(); ctx.ellipse(p[0], p[1], TW * 0.05, TW * 0.07, 0, 0, 7); ctx.fill(); }
      const a = pt(x + 0.5 - dx * 0.2, y + 0.5 - dy * 0.2, H), b = pt(x + 0.5 + dx * 0.2, y + 0.5 + dy * 0.2, H);
      const l = pt(x + 0.5 + dx * 0.04 - dy * 0.13, y + 0.5 + dy * 0.04 + dx * 0.13, H);
      const r = pt(x + 0.5 + dx * 0.04 + dy * 0.13, y + 0.5 + dy * 0.04 - dx * 0.13, H);
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(1.5, TW * 0.035); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.moveTo(l[0], l[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
    }

    function drawFlyingArrow(from, to, f) {
      const A = iso(...cellXY(from)), B = iso(...cellXY(to)), z = TW * 0.34;
      const x = A[0] + (B[0] - A[0]) * f, y = A[1] + (B[1] - A[1]) * f - z;
      const n = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / n, uy = (B[1] - A[1]) / n, len = TW * 0.42;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = Math.max(2, TW * 0.035);
      ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = '#e8e8ee'; ctx.lineWidth = Math.max(2, TW * 0.05);
      ctx.beginPath(); ctx.moveTo(x - ux * len * 0.12, y - uy * len * 0.12); ctx.lineTo(x, y); ctx.stroke();
      ctx.strokeStyle = '#c0392b';
      ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x - ux * len * 0.8, y - uy * len * 0.8); ctx.stroke();
    }

    // --- objets poussables & items ---
    function drawRock(cx, cy, primed, time) {
      const jx = primed ? Math.sin(time * 40) * TW * 0.025 : 0;
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(cx + jx, cy + TH * 0.08, TW * 0.3, TH * 0.28, 0, 0, 7); ctx.fill();
      const r = TW * 0.29, y = cy - TW * 0.17;
      if (primed) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = Math.max(1.5, TW * 0.03); ctx.beginPath(); ctx.ellipse(cx + jx, y, r * 1.12, r, 0, 0, 7); ctx.stroke(); }
      ctx.fillStyle = '#6f6f80'; ctx.beginPath(); ctx.ellipse(cx + jx, y, r, r * 0.88, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#9d9db0'; ctx.beginPath(); ctx.ellipse(cx + jx - r * 0.12, y - r * 0.14, r * 0.78, r * 0.66, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c4c4d4'; ctx.beginPath(); ctx.ellipse(cx + jx - r * 0.3, y - r * 0.36, r * 0.3, r * 0.2, -0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#5a5a6a'; ctx.lineWidth = Math.max(1, TW * 0.015);
      ctx.beginPath(); ctx.moveTo(cx + jx + r * 0.1, y + r * 0.1); ctx.lineTo(cx + jx + r * 0.4, y + r * 0.3); ctx.lineTo(cx + jx + r * 0.35, y + r * 0.55); ctx.stroke();
    }

    function drawCrate(cx, cy) {
      const h = TW * 0.34, s = 0.66;
      drawBlock(cx, cy, h, '#dcae66', '#b27c3c', '#8f5f2a', s);
      poly(diamond(cx, cy - h, s * 0.72), '#c9984f');
      ctx.strokeStyle = '#6e4720'; ctx.lineWidth = Math.max(1, TW * 0.018);
      const a = TW / 2 * s, b = TH / 2 * s;
      ctx.beginPath();
      ctx.moveTo(cx - a, cy - h); ctx.lineTo(cx, cy + b); ctx.moveTo(cx - a, cy); ctx.lineTo(cx, cy + b - h);
      ctx.moveTo(cx + a, cy - h); ctx.lineTo(cx, cy + b); ctx.moveTo(cx + a, cy); ctx.lineTo(cx, cy + b - h);
      ctx.stroke();
    }

    function drawPushArrow(x, y, dir, primed, time) {
      const [cx, cy] = iso(x, y);
      const j = primed ? Math.sin(time * 40) * TW * 0.025 : 0;
      const [dx, dy] = DIRS[dir]; // 0 = Est (+x), 1 = Ouest (-x)
      const z = TW * 0.22;
      const tail = pt(x + 0.5 - dx * 0.3, y + 0.5 - dy * 0.3, z);
      const tip  = pt(x + 0.5 + dx * 0.32, y + 0.5 + dy * 0.32, z);
      const wL   = pt(x + 0.5 + dx * 0.06 - dy * 0.16, y + 0.5 + dy * 0.06 + dx * 0.16, z);
      const wR   = pt(x + 0.5 + dx * 0.06 + dy * 0.16, y + 0.5 + dy * 0.06 - dx * 0.16, z);
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(cx, cy + TH * 0.04, TW * 0.28, TH * 0.16, 0, 0, 7); ctx.fill();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = primed ? '#ff5a5a' : '#d69e5c'; ctx.lineWidth = Math.max(2.5, TW * 0.065);
      ctx.beginPath(); ctx.moveTo(tail[0] + j, tail[1]); ctx.lineTo(tip[0] + j, tip[1]); ctx.stroke();
      ctx.strokeStyle = primed ? '#ffd166' : '#e8eef5'; ctx.lineWidth = Math.max(2, TW * 0.055);
      ctx.beginPath(); ctx.moveTo(wL[0] + j, wL[1]); ctx.lineTo(tip[0] + j, tip[1]); ctx.lineTo(wR[0] + j, wR[1]); ctx.stroke();
    }

    function drawBomb(cx, cy, fused, time) {
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); ctx.ellipse(cx, cy + TH * 0.06, TW * 0.24, TH * 0.22, 0, 0, 7); ctx.fill();
      const r = TW * 0.22, y = cy - TW * 0.18;
      ctx.fillStyle = fused && Math.floor(time * 16) % 2 ? '#c0392b' : '#262930';
      ctx.beginPath(); ctx.arc(cx, y, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#535a68'; ctx.beginPath(); ctx.arc(cx - r * 0.3, y - r * 0.3, r * 0.32, 0, 7); ctx.fill();
      // meche et etincelle
      ctx.strokeStyle = '#c8a670'; ctx.lineWidth = Math.max(1.5, TW * 0.03);
      ctx.beginPath(); ctx.moveTo(cx + r * 0.2, y - r * 0.85); ctx.quadraticCurveTo(cx + r * 0.7, y - r * 1.4, cx + r * 0.9, y - r * 1.1); ctx.stroke();
      const sp = 0.7 + 0.3 * Math.sin(time * (fused ? 35 : 14));
      ctx.fillStyle = '#ff6b35'; ctx.beginPath(); ctx.arc(cx + r * 0.9, y - r * 1.1, TW * 0.075 * sp, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff08a'; ctx.beginPath(); ctx.arc(cx + r * 0.9, y - r * 1.1, TW * 0.04 * sp, 0, 7); ctx.fill();
    }

    function drawPill(cx, cy, time, i) {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(cx, cy, TW * 0.14, TH * 0.14, 0, 0, 7); ctx.fill();
      const y = cy - TW * (0.24 + 0.04 * Math.sin(time * 4 + i));
      const r = TW * 0.13;
      ctx.save(); ctx.translate(cx, y); ctx.rotate(-0.5);
      ctx.fillStyle = '#ff4d8d'; ctx.beginPath(); ctx.roundRect(-r * 1.4, -r * 0.75, r * 1.5, r * 1.5, [r, 0, 0, r]); ctx.fill();
      ctx.fillStyle = '#4de8ff'; ctx.beginPath(); ctx.roundRect(0, -r * 0.75, r * 1.4, r * 1.5, [0, r, r, 0]); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fillRect(-r * 0.9, -r * 0.45, r * 1.6, r * 0.26);
      ctx.restore();
    }

    function drawKey(cx, cy, kind, time, i) {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(cx, cy, TW * 0.14, TH * 0.14, 0, 0, 7); ctx.fill();
      const y = cy - TW * (0.22 + 0.03 * Math.sin(time * 3 + i)), u = TW;
      const line = (col, w) => {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(cx - u * 0.1, y, u * 0.075, 0, 7);
        ctx.moveTo(cx - u * 0.025, y); ctx.lineTo(cx + u * 0.19, y);
        ctx.moveTo(cx + u * 0.11, y); ctx.lineTo(cx + u * 0.11, y + u * 0.07);
        ctx.moveTo(cx + u * 0.18, y); ctx.lineTo(cx + u * 0.18, y + u * 0.07);
        ctx.stroke();
      };
      line('rgba(0,0,0,.45)', u * 0.085);
      line((KEY_META[kind] && KEY_META[kind].hex) || '#ffffff', u * 0.05);
    }

    function drawGem(cx, cy, color, time, i) {
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(cx, cy, TW * 0.16, TH * 0.16, 0, 0, 7); ctx.fill();
      const s = TW * 0.78, gy = cy - TW * (0.24 + 0.03 * Math.sin(time * 3 + i));
      const P = [[-0.3, -0.08], [-0.16, -0.28], [0.16, -0.28], [0.3, -0.08], [0, 0.32]].map(([x, y]) => [cx + x * s, gy + y * s]);
      poly(P, color);
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, TW * 0.02);
      ctx.beginPath();
      ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[3][0], P[3][1]);
      ctx.moveTo(cx - 0.1 * s, gy - 0.08 * s); ctx.lineTo(P[4][0], P[4][1]); ctx.lineTo(cx + 0.1 * s, gy - 0.08 * s);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath(); ctx.arc(cx - 0.12 * s, gy - 0.17 * s, TW * 0.028, 0, 7); ctx.fill();
    }

    function drawFoe(cx, cy, kind, time, i) {
      const u = TW, y = cy - u * (0.2 + 0.025 * Math.abs(Math.sin(time * 6 + i))), r = u * 0.2;
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(cx, cy, u * 0.2, TH * 0.2, 0, 0, 7); ctx.fill();
      if (kind === 'spider') {
        ctx.strokeStyle = '#1b1d22'; ctx.lineWidth = Math.max(1.5, u * 0.032); ctx.lineCap = 'round';
        for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
          const ang = (k - 1.5) * 0.35 + Math.sin(time * 10 + k + i) * 0.12;
          ctx.beginPath(); ctx.moveTo(cx + s * r * 0.4, y); ctx.lineTo(cx + s * r * 1.45, y + Math.sin(ang) * r * 1.2 + r * 0.55); ctx.stroke();
        }
        ctx.fillStyle = '#2a2c34'; ctx.beginPath(); ctx.ellipse(cx, y, r * 0.95, r * 0.75, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff3b3b';
        ctx.beginPath(); ctx.arc(cx - r * 0.3, y - r * 0.1, r * 0.16, 0, 7); ctx.arc(cx + r * 0.3, y - r * 0.1, r * 0.16, 0, 7); ctx.fill();
        return;
      }
      if (kind === 'robot') {
        ctx.fillStyle = '#5a7084'; ctx.beginPath(); ctx.roundRect(cx - r * 0.95, y - r * 1.15, r * 1.9, r * 1.85, r * 0.3); ctx.fill();
        ctx.fillStyle = '#8fa9be'; ctx.beginPath(); ctx.roundRect(cx - r * 0.78, y - r * 1.0, r * 1.56, r * 1.5, r * 0.22); ctx.fill();
        ctx.fillStyle = '#182026'; ctx.fillRect(cx - r * 0.62, y - r * 0.65, r * 1.24, r * 0.46);
        const scan = Math.sin(time * 8 + i) * r * 0.32;
        ctx.fillStyle = '#ff4444'; ctx.beginPath(); ctx.arc(cx + scan, y - r * 0.42, r * 0.18, 0, 7); ctx.fill();
        ctx.strokeStyle = '#c4d4e0'; ctx.lineWidth = Math.max(1.5, u * 0.03);
        ctx.beginPath(); ctx.moveTo(cx, y - r * 1.15); ctx.lineTo(cx, y - r * 1.55); ctx.stroke();
        ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(cx, y - r * 1.6, r * 0.16, 0, 7); ctx.fill();
        return;
      }
      const pal = kind === 'alien' ? ['#58b947', '#94e673', '#2e7d24']
        : kind === 'wall' ? ['#e8792b', '#f6a45a', '#a94f12']
        : ['#8a4fd0', '#b184ea', '#5a2c96'];
      const [A, B, C3] = pal;
      poly([[cx - r * 0.8, y - r * 0.5], [cx - r * 1.05, y - r * 1.45], [cx - r * 0.3, y - r * 0.9]], C3);
      poly([[cx + r * 0.8, y - r * 0.5], [cx + r * 1.05, y - r * 1.45], [cx + r * 0.3, y - r * 0.9]], C3);
      ctx.fillStyle = A; ctx.beginPath(); ctx.ellipse(cx, y, r, r * 0.92, 0, 0, 7); ctx.fill();
      ctx.fillStyle = B; ctx.beginPath(); ctx.ellipse(cx - r * 0.2, y - r * 0.3, r * 0.6, r * 0.42, -0.3, 0, 7); ctx.fill();
      for (const k of [-1, 1]) {
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + k * r * 0.38, y - r * 0.08, r * (kind === 'alien' ? 0.33 : 0.26), 0, 7); ctx.fill();
        ctx.fillStyle = '#1d1026'; ctx.beginPath(); ctx.arc(cx + k * r * 0.38, y - r * 0.02, r * 0.13, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = '#1d1026'; ctx.lineWidth = Math.max(1, u * 0.02); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - r * 0.7, y - r * 0.5); ctx.lineTo(cx - r * 0.15, y - r * 0.3);
      ctx.moveTo(cx + r * 0.7, y - r * 0.5); ctx.lineTo(cx + r * 0.15, y - r * 0.3); ctx.stroke();
      poly([[cx - r * 0.4, y + r * 0.42], [cx + r * 0.4, y + r * 0.42], [cx + r * 0.2, y + r * 0.62], [cx, y + r * 0.45], [cx - r * 0.2, y + r * 0.62]], '#fff');
    }

    function drawPlayer(cx, cy, time, facing, moving, power) {
      const back = facing === 1 || facing === 3;
      const flip = facing === 0 || facing === 3 ? 1 : -1;
      const ph = moving ? Math.sin(time * 16) : 0, bob = moving ? Math.abs(ph) * 2 : Math.sin(time * 3) * 0.8;
      const SKIN = '#eec3a0', HAIR = '#aaa49b', HAIR2 = '#cdc8c0', TOP = '#c2315f', TRIM = '#8f1f43';
      const LEGS = '#3b4a7a', DARK = '#2b1b3d', RED = '#d63a3a';
      const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
      const limb = (x1, y1, x2, y2, w, c) => {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      };
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(TW / 100, TW / 100);
      if (power > 0) {
        const pulse = 24 + 4 * Math.sin(time * 10);
        ctx.strokeStyle = 'rgba(77,232,255,.85)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.ellipse(0, -4, pulse, pulse * 0.45, 0, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath(); ctx.ellipse(0, 0, 17, 7, 0, 0, 7); ctx.fill();
      ctx.scale(flip, 1); ctx.translate(0, -bob);
      limb(-5, -28, -5 + ph * 7, -4, 8, LEGS); limb(5, -28, 5 - ph * 7, -4, 8, LEGS);
      dot(-4 + ph * 7, -2, 4.5, DARK); dot(6 - ph * 7, -2, 4.5, DARK);
      const hair = () => { ctx.fillStyle = HAIR; ctx.beginPath(); ctx.roundRect(-16, -81, 32, 43, [14, 14, 7, 7]); ctx.fill(); };
      if (!back) hair();
      limb(-11, -50, -15 - ph * 6, -33, 6, TOP); dot(-15 - ph * 6, -31, 3.5, SKIN);
      ctx.fillStyle = TOP; ctx.beginPath(); ctx.roundRect(-12, -56, 24, 30, 8); ctx.fill();
      ctx.fillStyle = TRIM; ctx.fillRect(-12, -31, 24, 4);
      limb(11, -50, 15 + ph * 6, -33, 6, TOP); dot(15 + ph * 6, -31, 3.5, SKIN);
      if (back) {
        hair();
        limb(-6, -76, -7, -43, 2, HAIR2); limb(5, -76, 6, -43, 2, HAIR2);
      } else {
        ctx.fillStyle = TRIM; ctx.beginPath(); ctx.roundRect(-6, -58, 12, 5, 2.5); ctx.fill();
        dot(0, -68, 13, SKIN);
        ctx.fillStyle = HAIR;
        ctx.beginPath(); ctx.arc(0, -68, 13.8, Math.PI * 0.9, Math.PI * 2.1); ctx.quadraticCurveTo(6, -78, -13, -64); ctx.fill();
        limb(-12.5, -68, -13, -45, 5, HAIR); limb(12.5, -66, 13, -45, 4, HAIR);
        limb(-9, -78, -12, -50, 1.5, HAIR2);
        dot(1, -66, 1.7, DARK); dot(8, -66, 1.7, DARK);
        ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(-2.8, -69.5, 7, 6.2, 2); ctx.roundRect(5.2, -69.5, 7, 6.2, 2); ctx.stroke();
        limb(-3.5, -69.6, 12.6, -69.6, 2, RED);
        dot(-3, -60.5, 2.4, 'rgba(255,120,140,.4)');
        ctx.strokeStyle = DARK; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(4.5, -62, 4, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
      }
      ctx.restore();
    }

    function drawFloor(x, y, c, world, st, time) {
      const t = lv.tiles[c];
      if (t === ' ') return;
      const [cx, cy] = iso(x, y);
      if (cx < -TW || cx > cw + TW || cy < -TW * 1.5 || cy > ch + TW * 1.5) return;

      if (y === lv.h - 1) poly([[cx - TW / 2, cy], [cx, cy + TH / 2], [cx, cy + TH / 2 + SLAB], [cx - TW / 2, cy + SLAB]], '#7a5536');
      if (x === lv.w - 1) poly([[cx + TW / 2, cy], [cx, cy + TH / 2], [cx, cy + TH / 2 + SLAB], [cx + TW / 2, cy + SLAB]], '#5f4129');

      if (isConcealed(c, world)) {
        poly(diamond(cx, cy), (x + y) % 2 ? '#4d5d66' : '#44535c');
        poly(diamond(cx, cy, 0.82), '#3b4952');
        ctx.fillStyle = 'rgba(215,230,238,.55)';
        ctx.font = 'bold ' + Math.max(8, Math.round(TW * 0.28)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', cx, cy + TH * 0.03);
        return;
      }

      const wave = 0.5 + 0.5 * Math.sin(time * 2.5 + x * 1.3 + y * 0.9);
      if (t === '~') {
        if (world.f[c]) { poly(diamond(cx, cy), '#5d5d6c'); poly(diamond(cx, cy, 0.8), '#7c7c8e'); }
        else {
          poly(diamond(cx, cy), '#b3261e');
          poly(diamond(cx, cy, 0.86), `rgb(255,${Math.round(90 + 70 * wave)},40)`);
          poly(diamond(cx + TW * 0.08, cy - TH * 0.05, 0.3 + 0.15 * wave), '#ffd166');
        }
        return;
      }
      if (t === '=' || ((t === 't' || t === '|') && (world.f[c] === 2 || world.f[c] === 3))) {
        const bridged = (t === '=' && world.f[c]) || world.f[c] === 3;
        if (bridged) { poly(diamond(cx, cy), '#1f5f9e'); poly(diamond(cx, cy, 0.82), '#c9984f'); poly(diamond(cx, cy, 0.58), '#dcae66'); }
        else {
          poly(diamond(cx, cy), '#1f5f9e');
          poly(diamond(cx, cy, 0.9), '#2f86d6');
          poly(diamond(cx - TW * 0.1 + TW * 0.12 * wave, cy, 0.28), 'rgba(255,255,255,.35)');
        }
        return;
      }
      if (t === 'x') {
        if (world.f[c]) { poly(diamond(cx, cy), '#4a3520'); poly(diamond(cx, cy, 0.84), '#b69056'); poly(diamond(cx, cy, 0.62), '#cfa667'); }
        else { poly(diamond(cx, cy), '#4a3520'); poly(diamond(cx, cy + TH * 0.07, 0.82), '#17110a'); }
        return;
      }

      // Sol de base (prairie)
      poly(diamond(cx, cy), (x + y) % 2 ? '#6fae4e' : '#67a548');
      if (t === '.') {
        const hsh = cellHash(x, y), k = hsh % 7;
        const fx = cx + ((hsh >> 4) % 9 - 4) * TW * 0.03, fy = cy + ((hsh >> 8) % 7 - 3) * TH * 0.05;
        if (k === 0) {
          ctx.fillStyle = ['#ffffff', '#ffe066', '#ffb3c7'][(hsh >> 12) % 3];
          for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(fx + Math.cos(i * 1.257) * TW * 0.028, fy + Math.sin(i * 1.257) * TW * 0.02, TW * 0.018, 0, 7); ctx.fill(); }
          ctx.fillStyle = '#e09a1f'; ctx.beginPath(); ctx.arc(fx, fy, TW * 0.014, 0, 7); ctx.fill();
        } else if (k < 3) {
          ctx.strokeStyle = '#4c8a36'; ctx.lineWidth = Math.max(1, TW * 0.018); ctx.lineCap = 'round';
          ctx.beginPath();
          for (const o of [-1, 0, 1]) { ctx.moveTo(fx + o * TW * 0.025, fy); ctx.lineTo(fx + o * TW * 0.05, fy - TW * 0.07); }
          ctx.stroke();
        } else if (k === 3) {
          ctx.fillStyle = '#9a9488'; ctx.beginPath(); ctx.ellipse(fx, fy, TW * 0.035, TW * 0.02, 0, 0, 7); ctx.fill();
        }
      }

      if (t === 'i' || t === 'V' || t === 't' || t === '|') {
        const cracked = t === '|' || (t === 't' && world.f[c] === 1);
        const thin = t === 't' && !world.f[c];
        poly(diamond(cx, cy), cracked ? '#9fd1ea' : thin ? '#bce4f6' : ((x + y) % 2 ? '#d3ecf8' : '#c3e3f4'));
        ctx.strokeStyle = cracked ? '#2c6b8e' : 'rgba(255,255,255,.8)';
        ctx.lineWidth = Math.max(1, TW * 0.02); ctx.lineCap = 'round';
        ctx.beginPath();
        if (cracked) {
          ctx.moveTo(cx - TW * 0.24, cy - TH * 0.05); ctx.lineTo(cx - TW * 0.04, cy + TH * 0.06); ctx.lineTo(cx + TW * 0.16, cy - TH * 0.1);
          ctx.moveTo(cx - TW * 0.04, cy + TH * 0.06); ctx.lineTo(cx + TW * 0.1, cy + TH * 0.18);
        } else if (thin) {
          ctx.moveTo(cx - TW * 0.18, cy); ctx.lineTo(cx + TW * 0.08, cy + TH * 0.06);
        } else {
          ctx.moveTo(cx - TW * 0.18, cy); ctx.lineTo(cx - TW * 0.02, cy - TH * 0.16);
          ctx.moveTo(cx + TW * 0.04, cy + TH * 0.1); ctx.lineTo(cx + TW * 0.14, cy);
        }
        ctx.stroke();
      } else if (t === ':' && !world.f[c]) {
        // herbe dense a couper
        poly(diamond(cx, cy, 0.96), '#3d7d2e');
        ctx.strokeStyle = '#6ec44f'; ctx.lineWidth = Math.max(1.2, TW * 0.026); ctx.lineCap = 'round';
        ctx.beginPath();
        for (const [ox1, oy1] of [[-0.2, 0.05], [-0.08, -0.05], [0.06, 0.06], [0.18, -0.03], [0, 0.12]]) {
          ctx.moveTo(cx + ox1 * TW, cy + oy1 * TH); ctx.lineTo(cx + ox1 * TW + TW * 0.03, cy + oy1 * TH - TW * 0.12);
        }
        ctx.stroke();
      } else if (t === '-') {
        // treillis metallique
        poly(diamond(cx, cy, 0.92), '#2b333a');
        ctx.strokeStyle = '#9aa8b3'; ctx.lineWidth = Math.max(1, TW * 0.024);
        ctx.beginPath();
        for (const k of [0.25, 0.5, 0.75]) {
          const a1 = pt(x + k, y + 0.1), b1 = pt(x + k, y + 0.9);
          const a2 = pt(x + 0.1, y + k), b2 = pt(x + 0.9, y + k);
          ctx.moveTo(a1[0], a1[1]); ctx.lineTo(b1[0], b1[1]);
          ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]);
        }
        ctx.stroke();
      } else if (t === '_') {
        const ch = lv.plateCh[c] || 0;
        const pal = TP_COLORS[ch || 1];
        const on = world.p === c || world.o[c] || (world.e && world.e.some(m => m.c === c));
        poly(diamond(cx, cy, 0.66), pal[2]);
        poly(diamond(cx, cy - (on ? 0 : TH * 0.08), 0.52), on ? pal[1] : pal[0]);
      } else if (t === '1' || t === '2') {
        const rgb = t === '1' ? '170,90,255' : '255,150,40';
        for (const r of [0.4, 0.27, 0.14]) {
          const k = r * (0.88 + 0.12 * Math.sin(time * 4 + r * 20));
          ctx.strokeStyle = 'rgba(' + rgb + ',.9)'; ctx.lineWidth = Math.max(1.5, TW * 0.03);
          ctx.beginPath(); ctx.ellipse(cx, cy, TW * k, TH * k, 0, 0, 7); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(' + rgb + ',.5)'; ctx.beginPath(); ctx.ellipse(cx, cy, TW * 0.08, TH * 0.08, 0, 0, 7); ctx.fill();
      } else if (t === '%') {
        if (world.f[c]) { poly(diamond(cx, cy), '#4a3520'); poly(diamond(cx, cy + TH * 0.07, 0.82), '#17110a'); }
        else {
          poly(diamond(cx, cy, 0.96), '#c2ab7c');
          ctx.strokeStyle = '#6e5a3a'; ctx.lineWidth = Math.max(1, TW * 0.018); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(cx - TW * 0.22, cy - TH * 0.05); ctx.lineTo(cx - TW * 0.05, cy + TH * 0.04); ctx.lineTo(cx + TW * 0.02, cy - TH * 0.14);
          ctx.moveTo(cx - TW * 0.05, cy + TH * 0.04); ctx.lineTo(cx + TW * 0.16, cy + TH * 0.12); ctx.stroke();
        }
      } else if (t in C.DOOR_TO_KEY && world.f[c]) {
        poly(diamond(cx, cy, 0.5), KEY_META[C.DOOR_TO_KEY[t]].pad);
      } else if (t === 'u' && world.f[c]) {
        poly(diamond(cx, cy, 0.5), 'rgba(217,177,124,.35)');
      } else if (t in ONEWAY) {
        drawOneWay(x, y, ONEWAY[t]);
      }

      if (t === 'E') {
        const open = engine.gemsLeft(lv, st.g) === 0;
        poly(diamond(cx, cy, 0.84), open ? '#c9b458' : '#8a8577');
        poly(diamond(cx, cy, 0.6), open ? `rgba(255,244,160,${0.6 + 0.4 * wave})` : '#6d695e');
        if (open) {
          const g = ctx.createLinearGradient(0, cy - TW * 0.9, 0, cy);
          g.addColorStop(0, 'rgba(255,244,160,0)'); g.addColorStop(1, 'rgba(255,244,160,.45)');
          poly([[cx - TW * 0.28, cy], [cx + TW * 0.28, cy], [cx + TW * 0.2, cy - TW * 0.9], [cx - TW * 0.2, cy - TW * 0.9]], g);
        }
      }
    }

    function drawObject(x, y, kind, c, world, time) {
      const [cx, cy] = iso(x, y);
      if (cx < -TW || cx > cw + TW || cy < -TW * 1.5 || cy > ch + TW * 1.5) return;
      const primed = !!((world.primed && world.primed[c] !== undefined) || (world.fly && world.fly[c] !== undefined));
      if (kind === 'o') drawRock(cx, cy, primed, time);
      else if (kind === 'c') drawCrate(cx, cy);
      else if (kind === '<') drawPushArrow(x, y, 1, primed, time);
      else if (kind === '>') drawPushArrow(x, y, 0, primed, time);
      else if (kind === '^') drawBomb(cx, cy, !!(world.fused && world.fused[c]), time);
    }

    function draw(st, anim, shot, blastFx, facing, time) {
      if (!lv) return;
      const { w, h } = lv;
      const world = anim ? anim.prev : st;

      let px, py;
      if (anim && anim.path && anim.path.length) {
        const k = Math.min(Math.floor(anim.t), anim.path.length - 1), f = Math.min(1, anim.t - k);
        const a = k ? anim.path[k - 1] : anim.prev.p, b = anim.path[k];
        [px, py] = dist(a, b) === 1 ? lerpCell(a, b, f) : cellXY(f < 0.5 ? a : b);
      } else [px, py] = cellXY(st.p);
      updateCamera(px, py);

      ctx.clearRect(0, 0, cw, ch);

      // 1. Sols
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) drawFloor(x, y, y * w + x, world, st, time);

      // 2. Lignes de tir (statues du Mode Original)
      for (const sh of lv.shooters) for (const c of engine.line(lv, world, sh)) {
        const [cx, cy] = iso(...cellXY(c));
        poly(diamond(cx, cy, 0.16), 'rgba(200,40,30,.6)');
      }

      // 3. Entites mobiles (joueur, objet pousse, monstres)
      const movers = [{ x: px, y: py, kind: '@' }];
      if (anim && anim.push) {
        const q = anim.push, n = q.tp ? 0 : dist(q.from, q.to);
        const [mx, my] = n ? lerpCell(q.from, q.to, Math.min(1, anim.t / n)) : cellXY(anim.t < 0.5 ? q.from : q.to);
        movers.push({ x: mx, y: my, kind: q.kind, c: q.from });
      }
      const prevMap = anim ? new Map(anim.prev.e.map(m => [m.id, m.c])) : null;
      st.e.forEach(m => {
        const fromC = prevMap && prevMap.has(m.id) ? prevMap.get(m.id) : m.c;
        const [ex, ey] = anim ? lerpCell(fromC, m.c, Math.min(1, anim.t)) : cellXY(m.c);
        movers.push({ x: ex, y: ey, kind: 'e', foeKind: m.kind, id: m.id });
      });
      movers.sort((a, b) => a.x + a.y - b.x - b.y);

      // Index des movers par diagonale d = floor(x+y) pour tri peintre O(w*h)
      const byDiag = new Map();
      for (const m of movers) {
        const d = Math.floor(m.x + m.y + 1e-6);
        if (!byDiag.has(d)) byDiag.set(d, []);
        byDiag.get(d).push(m);
      }

      // 4. Reliefs, murs, portes, objets, items dans l'ordre du peintre
      for (let d = 0; d <= w + h - 2; d++) {
        for (let x = Math.max(0, d - h + 1); x <= Math.min(w - 1, d); x++) {
          const y = d - x, c = y * w + x;
          const [cx, cy] = iso(x, y);
          if (cx < -TW * 1.5 || cx > cw + TW * 1.5 || cy < -TW * 2 || cy > ch + TW * 2) continue;

          const o = world.o[c], it = lv.itemAt[c], t = lv.tiles[c];
          if (isConcealed(c, world)) continue;

          if (t in C.DOOR_TO_KEY && !world.f[c]) drawBar(x, y, WH, KEY_META[C.DOOR_TO_KEY[t]].bar, world);
          else if (t === 'u' && !world.f[c]) drawBar(x, y, WH * 0.92, ['#d9b17c', '#a87d48', '#7d5a30'], world);
          else if (t === 'G') {
            const ch = lv.doorCh[c] || 0;
            const open = engine.channelOpen(lv, world.o, world.p, world.e, ch);
            const pal = TP_COLORS[ch || 1];
            drawBar(x, y, open ? WH * 0.1 : WH * 0.9, pal, world);
          }

          if (t === '#') { drawWall(x, y, world); if (c in lv.shootAt) drawShooter(x, y, lv.shootAt[c]); }
          else if (t === '3') box(x + 0.12, y + 0.12, x + 0.88, y + 0.88, WH * 0.82, '#8b99a3', '#67757f', '#515e67');
          else if ((t === 'b' || t === 'd' || t === 'e') && (world.f[c] || 0) < 3) drawBreakWall(x, y, t, world.f[c] || 0, world.turn || 0);
          else if (t === '/' || t === '\\') drawSlope(x, y, t);
          else if (t === 'l' || t === 'r') drawTeeter(x, y, engine.teeterDir(lv, world.f, c));
          else if (t === 'O' || t === 'V') drawBouncer(cx, cy);
          else if (o && !(anim && anim.push && anim.push.from === c)) drawObject(x, y, o, c, world, time);
          else if (it !== undefined && engine.bitOn(st.g, it, lv.bigItems) && !o) {
            const type = lv.items[it].t;
            if (type === '*') drawGem(cx, cy, GEM_COLORS[it % GEM_COLORS.length], time, c);
            else if (type === '!') drawPill(cx, cy, time, c);
            else drawKey(cx, cy, type, time, c);
          }
        }
        const dm = byDiag.get(d);
        if (dm) for (const m of dm) {
          const [cx, cy] = iso(m.x, m.y);
          if (m.kind === '@') drawPlayer(cx, cy, time, facing, !!anim, st.power || 0);
          else if (m.kind === 'e') drawFoe(cx, cy, m.foeKind, time, m.id);
          else drawObject(m.x, m.y, m.kind, m.c, world, time);
        }
      }

      // 5. Effets d'explosion de bombes
      if (blastFx && blastFx.cells.length) {
        const a = Math.max(0, 1 - blastFx.t);
        for (const bc of blastFx.cells) {
          const [cx, cy] = iso(...cellXY(bc));
          ctx.fillStyle = `rgba(255,140,30,${(a * 0.7).toFixed(2)})`;
          ctx.beginPath(); ctx.ellipse(cx, cy - TW * 0.1, TW * (0.25 + 0.3 * blastFx.t), TH * (0.25 + 0.3 * blastFx.t), 0, 0, 7); ctx.fill();
          ctx.fillStyle = `rgba(255,245,160,${(a * 0.85).toFixed(2)})`;
          ctx.beginPath(); ctx.ellipse(cx, cy - TW * 0.12, TW * (0.14 + 0.14 * blastFx.t), TH * (0.14 + 0.14 * blastFx.t), 0, 0, 7); ctx.fill();
        }
      }

      if (shot) drawFlyingArrow(shot.from, shot.to, Math.min(1, shot.t));
    }

    return { setLevel, setZoom, getZoom, resize, draw, dist, cellXY };
  }

  const api = { createRenderer };
  if (typeof module !== 'undefined') module.exports = api; else root.GemRenderer = api;
})(this);
