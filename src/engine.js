// Moteur de jeu pur (regles Mode Original + Mode Classique Rich Diamond + solveur BFS).
(function (root) {
  const C = typeof module !== 'undefined' ? require('./constants.js') : root.GemConst;
  const { DIRS, CW, CCW, SHOOT, ONEWAY, DEFLECT_L, DEFLECT_R, FOES, DOOR_TO_KEY, RD_PLATES, RD_DOORS, POWER_PILL_TURNS } = C;

  // --- helpers masque d'items (Number <= 30 items pour compatibilite/vitesse, BigInt au-dela) ---
  const initMask = (n, big) => big ? (1n << BigInt(n)) - 1n : (1 << n) - 1;
  const bitOn = (g, i, big) => big ? ((g >> BigInt(i)) & 1n) === 1n : ((g >> i) & 1) === 1;
  const bitOff = (g, i, big) => big ? (g & ~(1n << BigInt(i))) : (g & ~(1 << i));
  const gemsLeft = (lv, g) => {
    let m = lv.bigItems ? (g & lv.gemMask) : (g & lv.gemMask);
    let cnt = 0;
    if (lv.bigItems) { while (m > 0n) { if (m & 1n) cnt++; m >>= 1n; } }
    else { while (m) { cnt += m & 1; m >>>= 1; } }
    return cnt;
  };
  const allGemsCollected = (lv, g) => lv.bigItems ? (g & lv.gemMask) === 0n : (g & lv.gemMask) === 0;

  // --- parsing Mode Original ---
  function parse(rows, par) {
    const h = rows.length, w = Math.max(...rows.map(r => r.length));
    const lv = {
      classic: false, w, h, tiles: [], ivy: null,
      items: [], itemAt: {}, gems: [], gemMask: 0, bigItems: false,
      objs: {}, shooters: [], shootAt: {},
      plates: [], platesByCh: { 0: [] }, plateCh: {}, doorCh: {},
      doors: { r: [], b: [], k: [], j: [] }, twin: {},
      enemies: [], hidden: {}, hasHidden: false, timedWalls: [],
      start: 0, par: par || 0,
    };
    const tele = {};
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = rows[y][x] || ' ', c = y * w + x;
      let t = '.';
      if ('# ~=EiG_RBKJ%12pqyzx?3'.includes(ch)) t = ch;
      else if (ch === '4') {
        t = '?'; lv.gems.push(c);
        lv.itemAt[c] = lv.items.length; lv.items.push({ c, t: '*' });
      }
      else if (ch in SHOOT) { t = '#'; lv.shootAt[c] = SHOOT[ch]; lv.shooters.push({ c, d: SHOOT[ch] }); }
      else if (ch === '@') lv.start = c;
      else if (ch === '*' || ch === 'r' || ch === 'b' || ch === 'k' || ch === 'j') {
        if (ch === '*') lv.gems.push(c);
        lv.itemAt[c] = lv.items.length; lv.items.push({ c, t: ch });
      }
      else if (ch === 'o' || ch === 'c') lv.objs[c] = ch;
      else if (FOES.includes(ch)) {
        const k = FOES.indexOf(ch);
        lv.enemies.push({ id: lv.enemies.length, c, d: k % 4, turn: k >= 4, kind: k >= 4 ? 'wall' : 'patrol' });
      }
      if (ch === '?' || ch === '3' || ch === '4') { lv.hidden[c] = 1; lv.hasHidden = true; }
      if (t === '_') { lv.plates.push(c); lv.platesByCh[0].push(c); lv.plateCh[c] = 0; }
      if (t === 'G') lv.doorCh[c] = 0;
      if (t in DOOR_TO_KEY) lv.doors[DOOR_TO_KEY[t]].push(c);
      if (t === '1' || t === '2') { if (t in tele) { lv.twin[c] = tele[t]; lv.twin[tele[t]] = c; } else tele[t] = c; }
      lv.tiles[c] = t;
    }
    finalizeItems(lv);
    return lv;
  }

  // --- parsing Mode Classique (format natif Rich Diamond 1999) ---
  function parseClassic(meta) {
    const rows = meta.map;
    const h = rows.length, w = Math.max(...rows.map(r => r.length));
    const lv = {
      classic: true, id: meta.id, title: meta.title, w, h, tiles: [], ivy: {},
      items: [], itemAt: {}, gems: [], gemMask: 0, bigItems: false,
      objs: {}, shooters: [], shootAt: {},
      plates: [], platesByCh: {}, plateCh: {}, doorCh: {},
      doors: { r: [], b: [], k: [], j: [] }, twin: {},
      enemies: [], hidden: {}, hasHidden: false, timedWalls: [],
      start: 0, par: meta.par || 0,
    };
    const addItem = (c, type) => {
      if (type === '*') lv.gems.push(c);
      lv.itemAt[c] = lv.items.length;
      lv.items.push({ c, t: type });
    };
    const addEnemy = (c, d, kind) => {
      lv.enemies.push({ id: lv.enemies.length, c, d, turn: kind === 'alien', kind });
    };
    const BOX_KEY = { K: 'k', L: 'r', M: 'b', N: 'j' };
    const RD_KEY = { H: 'r', I: 'b', G: 'k', J: 'j' };
    const RD_KEY_DOOR = { h: 'R', i: 'B', g: 'K', j: 'J' };
    const RD_ALIEN = { s: 2, t: 3, u: 0, v: 1 };

    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ch = rows[y][x] || ' ', c = y * w + x;
      let t = '.';
      if (ch === ' ' || ch === '#' || ch === '.') t = ch;
      else if (ch === '0' || ch === '1' || ch === '2') { t = '#'; lv.ivy[c] = +ch + 1; }
      else if (ch === '@') lv.start = c;
      else if (ch === 'X') t = 'E';
      else if (ch === '$') addItem(c, '*');
      else if (ch === '!') addItem(c, '!');
      else if (ch === 'o') lv.objs[c] = 'o';
      else if (ch === '[') lv.objs[c] = 'c';
      else if (ch === '<' || ch === '>' || ch === '^') lv.objs[c] = ch;
      else if (ch in BOX_KEY) { lv.objs[c] = 'c'; addItem(c, BOX_KEY[ch]); }
      else if (ch === '~') t = '='; // eau
      else if (ch === '*') t = '~'; // lave
      else if (ch === 'x') t = 'x'; // trou
      else if (ch === '%') t = 'i'; // glace
      else if (ch === '_') t = 't'; // glace fine
      else if (ch === '|') t = '|'; // glace fissuree
      else if (ch === ':') t = ':'; // herbe
      else if (ch === '-') t = '-'; // treillis
      else if (ch === '/' || ch === '\\' || ch === 'l' || ch === 'r') t = ch;
      else if (ch === 'O') t = 'O'; // rebondisseur (sol)
      else if (ch === 'B') t = 'V'; // rebondisseur (glace)
      else if (ch === 'b') t = 'b'; // mur cassable
      else if (ch === 'd') { t = 'd'; lv.timedWalls.push({ c, turn: 3 }); }
      else if (ch === 'e') { t = 'e'; lv.timedWalls.push({ c, turn: 10 }); }
      else if (ch === 'k' || ch === 'm') t = 'u'; // porte non verrouillee
      else if (ch in ONEWAY) t = ch;
      else if (ch in RD_KEY) addItem(c, RD_KEY[ch]);
      else if (ch in RD_KEY_DOOR) { t = RD_KEY_DOOR[ch]; lv.doors[DOOR_TO_KEY[t]].push(c); }
      else if (ch in RD_PLATES) {
        const k = RD_PLATES[ch];
        t = '_'; lv.plates.push(c); lv.plateCh[c] = k;
        (lv.platesByCh[k] || (lv.platesByCh[k] = [])).push(c);
      }
      else if (ch in RD_DOORS) { t = 'G'; lv.doorCh[c] = RD_DOORS[ch]; }
      else if (ch in RD_ALIEN) addEnemy(c, RD_ALIEN[ch], 'alien');
      else if (ch === 'f') addEnemy(c, 2, 'spider');
      else if (ch === 'n') addEnemy(c, 2, 'robot');
      else if (ch === '?') { t = '?'; lv.hidden[c] = 1; lv.hasHidden = true; }
      else if (ch === '3') { t = '3'; lv.hidden[c] = 1; lv.hasHidden = true; }
      else if (ch === '4') { t = '?'; addItem(c, '*'); lv.hidden[c] = 1; lv.hasHidden = true; }
      else if (ch === '5') { t = 'i'; lv.hidden[c] = 1; lv.hasHidden = true; }
      else if (ch === '6') { t = 'O'; lv.hidden[c] = 1; lv.hasHidden = true; }
      else if (ch === '7') { t = 'V'; lv.hidden[c] = 1; lv.hasHidden = true; }
      lv.tiles[c] = t;
    }
    finalizeItems(lv);
    return lv;
  }

  function finalizeItems(lv) {
    lv.bigItems = lv.items.length > 30;
    let mask = lv.bigItems ? 0n : 0;
    for (let i = 0; i < lv.items.length; i++) {
      if (lv.items[i].t === '*') mask |= lv.bigItems ? (1n << BigInt(i)) : (1 << i);
    }
    lv.gemMask = mask;
  }

  // --- helpers geometrie & requetes d'etat ---
  const nbd = (lv, c, d) => {
    const x = c % lv.w + DIRS[d][0], y = ((c / lv.w) | 0) + DIRS[d][1];
    return x < 0 || y < 0 || x >= lv.w || y >= lv.h ? -1 : y * lv.w + x;
  };
  const isDoor = t => t in DOOR_TO_KEY;
  const isBreakWall = t => t === 'b' || t === 'd' || t === 'e';
  const isBouncer = t => t === 'O' || t === 'V';
  const isIceTile = (lv, f, c) => {
    const t = lv.tiles[c];
    return t === 'i' || (t === 't' && (f[c] || 0) < 2) || (t === '|' && (f[c] || 0) < 2);
  };
  const isWaterHazard = (lv, f, c) => {
    const t = lv.tiles[c];
    return (t === '=' && !f[c]) || ((t === 't' || t === '|') && f[c] === 2);
  };
  const teeterDir = (lv, f, c) => {
    const t = lv.tiles[c];
    return f[c] ? (t === 'l' ? 'r' : 'l') : t;
  };
  const hasItem = (lv, g, c) => lv.itemAt[c] !== undefined && bitOn(g, lv.itemAt[c], lv.bigItems);

  function channelOpen(lv, o, p, e, ch) {
    const list = lv.platesByCh[ch];
    if (!list || !list.length) return false;
    if (!lv.classic && ch === 0) return list.every(c => p === c || !!o[c]);
    return list.some(c => p === c || !!o[c] || (e && e.some(m => m.c === c)));
  }
  const gatesOpen = (lv, s, ch = 0) => channelOpen(lv, s.o, s.p, s.e, ch);
  const doorOpen = (lv, o, f, p, e, c) => {
    const t = lv.tiles[c];
    if (isDoor(t)) return !!f[c];
    if (t === 'u') return !!f[c];
    if (t === 'G') return channelOpen(lv, o, p, e, lv.doorCh[c] || 0);
    return true;
  };

  const keysHeld = (lv, s, col) => {
    let have = 0;
    for (let i = 0; i < lv.items.length; i++) {
      if (lv.items[i].t === col && !bitOn(s.g, i, lv.bigItems)) have++;
    }
    return have - lv.doors[col].filter(c => s.f[c]).length;
  };

  // Infranchissable pour le joueur (en pas normal)
  function fixed(lv, f, c) {
    const t = lv.tiles[c];
    if (t === '#' || t === '3' || t === ' ' || t === '/' || t === '\\' || isBouncer(t)) return true;
    if (isBreakWall(t) && (f[c] || 0) < 3) return true;
    if ((t === '~' || t === '=' || t === 'x') && !f[c]) return true;
    if ((t === 't' || t === '|') && f[c] === 2) return true;
    if (t === '%' && !!f[c]) return true;
    return false;
  }

  // Infranchissable pour un objet pousse/roulant ou un monstre (inclut herbe non coupee & treillis)
  function solidForEntity(lv, f, c) {
    const t = lv.tiles[c];
    if (t === '#' || t === '3' || t === ' ' || t === '-' || isBouncer(t)) return true;
    if (t === ':' && !f[c]) return true;
    if (isBreakWall(t) && (f[c] || 0) < 3) return true;
    if (t === '%' && !!f[c]) return true;
    return false;
  }

  function revealAround(lv, prev, cells) {
    let rev = prev;
    const mark = c => {
      if (c >= 0 && lv.hidden[c] && !rev[c]) {
        if (rev === prev) rev = Object.assign({}, prev);
        rev[c] = 1;
      }
    };
    for (const c of cells) {
      mark(c);
      for (let d = 0; d < 4; d++) mark(nbd(lv, c, d));
    }
    return rev;
  }

  function init(lv) {
    return {
      p: lv.start,
      g: initMask(lv.items.length, lv.bigItems),
      o: lv.objs,
      f: {},
      e: lv.enemies.map(m => ({ id: m.id, c: m.c, d: m.d, kind: m.kind })),
      rev: lv.hasHidden ? revealAround(lv, {}, [lv.start]) : null,
      primed: lv.classic ? {} : null,
      fly: lv.classic ? {} : null,
      fused: lv.classic ? {} : null,
      power: 0,
      turn: 0,
      push: null,
      path: [],
      blasts: null,
      dead: null,
    };
  }

  const won = (lv, s) => !s.dead && allGemsCollected(lv, s.g) && lv.tiles[s.p] === 'E';

  // Statues tireuses (Mode Original)
  function line(lv, s, sh) {
    const [dx, dy] = DIRS[sh.d], out = [];
    let x = sh.c % lv.w + dx, y = ((sh.c / lv.w) | 0) + dy;
    while (x >= 0 && y >= 0 && x < lv.w && y < lv.h) {
      const c = y * lv.w + x, t = lv.tiles[c];
      if (t === '#' || t === '3' || t === ' ' || s.o[c] || (isDoor(t) && !s.f[c]) || (t === 'G' && !channelOpen(lv, s.o, s.p, s.e, lv.doorCh[c] || 0))) break;
      out.push(c); x += dx; y += dy;
    }
    return out;
  }
  const hit = (lv, s) => lv.shooters.find(sh => line(lv, s, sh).includes(s.p)) || null;

  // --- explosion de bombes (3x3 avec reaction en chaine) ---
  function detonate(lv, startCells, ctx) {
    const queue = [...startCells];
    const exploded = new Set();
    while (queue.length) {
      const bc = queue.shift();
      if (exploded.has(bc)) continue;
      exploded.add(bc);
      if (ctx.o[bc] === '^') { ctx.o = copyOnce(ctx.o, ctx.o0); delete ctx.o[bc]; }
      const bx = bc % lv.w, by = (bc / lv.w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = bx + dx, ny = by + dy;
        if (nx < 0 || ny < 0 || nx >= lv.w || ny >= lv.h) continue;
        const nc = ny * lv.w + nx, nt = lv.tiles[nc];
        if (nt === '#' || nt === '3' || nt === ' ') continue;
        ctx.blasts.push(nc);
        if (nc === ctx.pos) ctx.dead = { bomb: true };
        if (ctx.o[nc] === '^' && !exploded.has(nc)) queue.push(nc);
        else if (ctx.o[nc]) { ctx.o = copyOnce(ctx.o, ctx.o0); delete ctx.o[nc]; }
        if (isBreakWall(nt) && (ctx.f[nc] || 0) < 3) { ctx.f = copyOnce(ctx.f, ctx.f0); ctx.f[nc] = 3; }
        if (nt === ':' && !ctx.f[nc]) { ctx.f = copyOnce(ctx.f, ctx.f0); ctx.f[nc] = 1; }
        ctx.e = ctx.e.filter(m => m.c !== nc);
      }
    }
  }

  function copyOnce(cur, orig) { return cur === orig ? Object.assign({}, cur) : cur; }

  // --- un rocher qui tombe/roule ou une fleche qui vole avance d'UNE case par tour (Mode Classique) ---
  // Fidele au jeu d'origine (demos enregistrees sur le CD) : on peut distancer un projectile.
  // Retourne { c, d } s'il reste en mouvement, null s'il s'arrete ou disparait.
  function advanceProjectile(lv, c, d, kind, ctx) {
    for (let guard = 0; guard < 4; guard++) {
      const n = nbd(lv, c, d);
      if (n < 0) return null;
      const t = lv.tiles[n];
      // Pente : devie de 90 degres sans entrer sur la pente
      if (t === '/' || t === '\\') {
        const nd = t === '/' ? DEFLECT_L[d] : DEFLECT_R[d];
        if (nbd(lv, c, nd) < 0) return null;
        d = nd;
        continue;
      }
      // Bascule (teeter-totter) : devie selon son orientation actuelle puis bascule
      if (t === 'l' || t === 'r') {
        const orient = teeterDir(lv, ctx.f, n);
        ctx.f = copyOnce(ctx.f, ctx.f0);
        ctx.f[n] = ctx.f[n] ? 0 : 1;
        d = orient === 'l' ? DEFLECT_L[d] : DEFLECT_R[d];
        continue;
      }
      // Obstacle dur ou porte fermee
      if (solidForEntity(lv, ctx.f, n) || t === 'E') return null;
      if (!doorOpen(lv, ctx.o, ctx.f, ctx.pos, ctx.e, n)) return null;
      if (t in ONEWAY && ONEWAY[t] !== d) return null;
      // Bombe -> explosion immediate, le projectile est detruit
      if (ctx.o[n] === '^') {
        ctx.o = copyOnce(ctx.o, ctx.o0);
        delete ctx.o[c];
        detonate(lv, [n], ctx);
        return null;
      }
      // Autre objet ou item (gemme/cle/pilule) bloque le projectile
      if (ctx.o[n] || hasItem(lv, ctx.g, n)) return null;
      ctx.o = copyOnce(ctx.o, ctx.o0);
      delete ctx.o[c];
      // Joueur sur la case -> ecrase ou transperce !
      if (n === ctx.pos) {
        ctx.dead = kind === 'o' ? { crushed: true } : { arrow: true };
        ctx.o[n] = kind;
        return null;
      }
      // Monstre sur la case -> elimine !
      const hitEnemy = ctx.e.findIndex(m => m.c === n);
      if (hitEnemy !== -1) ctx.e = ctx.e.slice(0, hitEnemy).concat(ctx.e.slice(hitEnemy + 1));
      // Eau : coule. Lave / trou : un rocher comble, une fleche est perdue.
      if (isWaterHazard(lv, ctx.f, n)) return null;
      if ((t === '~' || t === 'x') && !ctx.f[n]) {
        if (kind === 'o') { ctx.f = copyOnce(ctx.f, ctx.f0); ctx.f[n] = 1; }
        return null;
      }
      ctx.o[n] = kind;
      return { c: n, d };
    }
    return null;
  }

  // Verification de ligne de vue libre entre un rocher/fleche et le joueur
  function seesPlayer(lv, o, f, e, from, d, playerPos) {
    let c = from;
    for (;;) {
      c = nbd(lv, c, d);
      if (c < 0) return false;
      if (c === playerPos) return true;
      const t = lv.tiles[c];
      if (solidForEntity(lv, f, c) || t === '/' || t === '\\' || t === 'l' || t === 'r' || t === 'E') return false;
      if (!doorOpen(lv, o, f, playerPos, e, c)) return false;
      if (t in ONEWAY && ONEWAY[t] !== d) return false;
      if (o[c]) return false;
      if (isWaterHazard(lv, f, c) || (t === '~' && !f[c]) || (t === 'x' && !f[c])) return false;
    }
  }

  // --- Robot (Mode Classique) ---
  // Regle lue dans le bytecode d'origine (RichDimd.byt, classe 0x0C, interprete par cceng.exe) :
  //  - il dort tant que le joueur est hors de portee (|dx| <= 3, |dy| <= 3 et |dx|+|dy| <= 4) et se rendort s'il en sort ;
  //  - a portee il se reveille (un tour perdu) puis avance d'une case vers le joueur : axe du plus grand ecart d'abord,
  //    vertical a egalite, l'autre axe en repli ; parfaitement aligne, il ne contourne que si la diagonale est libre ;
  //  - il ne marche que sur le sol nu, les cles, les plaques et les grilles ouvertes (jamais sur un diamant, une pilule,
  //    l'herbe ou une porte), et meurt dans l'eau, la lave ou un trou ;
  //  - colle au joueur (N, S, E, O) il ne lui marche pas dessus : il le "zappe" apres un delai si le joueur reste en place.
  // Approximation : un "tick" du script d'origine = un tour de jeu ici (z = tours restants avant le zap).
  function robotCell(lv, o, f, p, g, occupied, n) {
    if (n < 0 || n === p || o[n] || occupied.has(n)) return false;
    if (g !== undefined && hasItem(lv, g, n)) {
      const it = lv.items[lv.itemAt[n]].t;
      if (it === '*' || it === '!') return false;
    }
    const t = lv.tiles[n];
    if (t === '.' || t === '?' || t === '_' || t === '-' || t === 'i' || t === 't' || t === '|' || t === '=' || t === '~' || t === 'x') return true;
    if (t === ':') return !!f[n];
    if (isBreakWall(t)) return (f[n] || 0) >= 3;
    if (t === 'G') return doorOpen(lv, o, f, p, null, n);
    return false;
  }
  const ROBOT_SIDES = [[3, 2], [3, 2], [0, 1], [0, 1]]; // contournement : N puis S pour E/O, E puis O pour N/S
  function robotPlan(dx, dy) {
    const ax = Math.abs(dx), ay = Math.abs(dy);
    const H = dx > 0 ? 0 : 1, V = dy > 0 ? 2 : 3;
    if (ax === 0) return [V, -1];
    if (ay === 0) return [H, -1];
    return ax > ay ? [H, V] : [V, H];
  }
  function robotTurn(lv, o, f, p, m, power, g, occupied) {
    let c = m.c, d = m.d, w = m.w || 0, z = m.z || 0;
    let zd = m.zd === undefined ? -1 : m.zd, ps = m.ps === undefined ? -1 : m.ps;
    const res = extra => Object.assign({ c, d, w, z, zd, ps }, extra);
    const free = n => robotCell(lv, o, f, p, g, occupied, n);
    const adjacent = () => { for (const k of [3, 2, 0, 1]) if (nbd(lv, c, k) === p) return k; return -1; };
    const strong = power > 0;
    // Zap en cours de charge
    if (z > 0) {
      z--;
      if (z > 0) return res();
      const hit = zd >= 0 && nbd(lv, c, zd) === p && !strong;
      zd = -1;
      if (hit) return res({ zap: true });
    }
    const a = adjacent();
    if (a >= 0 && !strong) { z = w ? 2 : 3; w = 1; zd = a; d = a; ps = -1; return res(); }
    let plan;
    if (ps >= 0) { plan = [ps & 3, ps >= 8 ? -1 : (ps >> 2) & 3]; ps = -1; }
    else {
      const dx = p % lv.w - c % lv.w, dy = ((p / lv.w) | 0) - ((c / lv.w) | 0);
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax > 3 || ay > 3 || ax + ay > 4 || ax + ay < 1) { w = 0; return res(); }
      plan = robotPlan(dx, dy);
      if (!w) { w = 1; ps = plan[1] < 0 ? 8 + plan[0] : plan[0] + plan[1] * 4; return res(); } // reveil : un tour perdu
    }
    const [D, M] = plan;
    let dir = -1;
    const fwd = nbd(lv, c, D);
    if (free(fwd)) dir = D;
    else if (M >= 0) { if (free(nbd(lv, c, M))) dir = M; }
    else {
      for (const sd of ROBOT_SIDES[D]) {
        if (free(nbd(lv, c, sd)) && fwd >= 0 && free(nbd(lv, fwd, sd))) { dir = sd; break; }
      }
    }
    if (dir < 0) return res();
    c = nbd(lv, c, dir); d = dir;
    const t = lv.tiles[c];
    if (isWaterHazard(lv, f, c) || ((t === '~' || t === 'x') && !f[c])) return res({ died: true });
    const b = adjacent();
    if (b >= 0 && !strong) { z = 3; zd = b; }
    return res();
  }

  // --- deplacement des monstres ---
  function moveEnemies(lv, o, f, p, e, power, g) {
    const out = [];
    let killedPlayer = false;
    const occupied = new Set(e.map(m => m.c));
    for (let i = 0; i < e.length; i++) {
      const m = e[i];
      occupied.delete(m.c);
      const canEnter = (n, d, allowHazard) => {
        if (n < 0) return false;
        const t = lv.tiles[n];
        if (solidForEntity(lv, f, n) || t === '/' || t === '\\') return false;
        if (o[n] || (lv.classic && occupied.has(n))) return false;
        if (!doorOpen(lv, o, f, p, e, n)) return false;
        if (t in ONEWAY && ONEWAY[t] !== d) return false;
        if (!allowHazard && (isWaterHazard(lv, f, n) || (t === '~' && !f[n]) || (t === 'x' && !f[n]))) return false;
        return true;
      };

      let nextC = m.c, nextD = m.d, died = false;
      if (m.kind === 'robot') {
        const r = robotTurn(lv, o, f, p, m, power, g, occupied);
        if (r.zap) killedPlayer = 'robot';
        if (r.died) continue;
        occupied.add(r.c);
        out.push({ id: m.id, c: r.c, d: r.d, kind: 'robot', w: r.w, z: r.z, zd: r.zd, ps: r.ps });
        continue;
      } else if (m.kind === 'spider') {
        const mx = m.c % lv.w, my = (m.c / lv.w) | 0;
        const px = p % lv.w, py = (p / lv.w) | 0;
        const dx = px - mx, dy = py - my;
        const tries = [];
        const hDir = dx > 0 ? 0 : dx < 0 ? 1 : -1;
        const vDir = dy > 0 ? 2 : dy < 0 ? 3 : -1;
        if (Math.abs(dx) > Math.abs(dy)) { // a egalite : vertical d'abord (demo d'origine "Keep On Running")
          if (hDir >= 0) tries.push(hDir);
          if (vDir >= 0) tries.push(vDir);
        } else {
          if (vDir >= 0) tries.push(vDir);
          if (hDir >= 0) tries.push(hDir);
        }
        for (const d of tries) {
          const n = nbd(lv, m.c, d);
          if (canEnter(n, d, true)) {
            nextC = n; nextD = d;
            // Araignee glisse sur la glace
            if (m.kind === 'spider') {
              while (isIceTile(lv, f, nextC) && nextC !== p) {
                const sn = nbd(lv, nextC, d);
                if (!canEnter(sn, d, true)) break;
                nextC = sn;
              }
            }
            break;
          }
        }
        const nt = lv.tiles[nextC];
        if (isWaterHazard(lv, f, nextC) || (nt === '~' && !f[nextC]) || (nt === 'x' && !f[nextC])) died = true;
      } else {
        const tries = m.kind === 'alien' ? [m.d, CCW[m.d], CW[m.d], m.d ^ 1]
          : m.kind === 'wall' ? [m.d, CW[m.d], CCW[m.d], m.d ^ 1]
          : [m.d, m.d ^ 1];
        for (const d of tries) {
          const n = nbd(lv, m.c, d);
          if (canEnter(n, d, false)) { nextC = n; nextD = d; break; }
        }
      }

      if (died) continue;
      if (nextC === p) {
        if (power > 0) continue; // super-force ecrase le monstre
        killedPlayer = m.kind;
      }
      occupied.add(nextC);
      out.push({ id: m.id, c: nextC, d: nextD, kind: m.kind });
    }
    return { e: out, killedPlayer };
  }

  // --- un coup dans la direction d ---
  // d = 0..3 : deplacement ; d = 4 : passer son tour (Mode Classique uniquement)
  function step(lv, s, d) {
    if (d === 4) {
      if (!lv.classic || s.dead) return null;
      return finishClassicTurn(lv, s, {
        pos: s.p, g: s.g, o: s.o, o0: s.o, f: s.f, f0: s.f, e: s.e || [], power: s.power || 0,
        turn: (s.turn || 0) + 1, fused: Object.assign({}, s.fused || {}), blasts: [], path: [s.p], push: null, dead: null,
      });
    }
    const w = lv.w, [dx, dy] = DIRS[d];
    const nb = c => {
      const x = c % w + dx, y = ((c / w) | 0) + dy;
      return x < 0 || y < 0 || x >= w || y >= lv.h ? -1 : y * w + x;
    };
    const o0 = s.o, f0 = s.f;
    let o = o0, f = f0, g = s.g, push = null;
    let E = s.e || [];
    const foeAt = c => E.some(m => m.c === c);
    let power = s.power || 0;
    let fused = lv.classic ? Object.assign({}, s.fused || {}) : null;
    const blasts = [];
    const turn = lv.classic ? (s.turn || 0) + 1 : 0;

    const c0 = nb(s.p);
    if (c0 < 0) return null;

    // Mode Classique : taper contre un mur cassable 'b' le fissure / le detruit
    if (lv.classic && lv.tiles[c0] === 'b' && (f[c0] || 0) < 3) {
      f = copyOnce(f, f0);
      f[c0] = Math.min(3, (f[c0] || 0) + (power > 0 ? 3 : 1));
      return finishClassicTurn(lv, s, { pos: s.p, g, o, o0, f, f0, e: E, power, turn, fused, blasts, path: [s.p], push: null, dead: null });
    }

    // Mode Classique : la bascule n'est pas franchissable (script du joueur d'origine : seules certaines tuiles
    // sont praticables) ; la heurter l'inverse, comme le message "pousse" que le joueur envoie a tout objet.
    if (lv.classic && (lv.tiles[c0] === 'l' || lv.tiles[c0] === 'r') && !o[c0]) {
      f = copyOnce(f, f0);
      f[c0] = f[c0] ? 0 : 1;
      return finishClassicTurn(lv, s, { pos: s.p, g, o, o0, f, f0, e: E, power, turn, fused, blasts, path: [s.p], push: null, dead: null });
    }

    if (fixed(lv, f, c0)) return null;
    if (lv.tiles[c0] in ONEWAY && ONEWAY[lv.tiles[c0]] !== d) return null;
    // Porte de plaque fermee ou porte a cle sans cle : bloque
    if (lv.tiles[c0] === 'G' && !channelOpen(lv, o, -1, E, lv.doorCh[c0] || 0)) {
      if (!o[c0]) return null;
    }

    // --- poussee d'objet(s) ---
    const pushedProjectiles = [];
    let fly = s.fly || null;
    if (o[c0]) {
      // Marcher contre un projectile qui arrive en face : fatal
      if (fly && fly[c0] === (d ^ 1)) {
        return finishClassicTurn(lv, s, { pos: s.p, g, o, o0, f, f0, e: E, power, turn, fused, blasts, path: [s.p], push: null, dead: o[c0] === 'o' ? { crushed: true } : { arrow: true } });
      }
      // Un objet pousse n'est plus en vol
      if (fly && fly[c0] !== undefined) { fly = Object.assign({}, fly); delete fly[c0]; }
      // Super-force : peut pousser une file d'objets contigus
      if (lv.classic && power > 0) {
        const chain = [];
        let cur = c0;
        while (cur >= 0 && o[cur]) { chain.push(cur); cur = nb(cur); }
        if (cur < 0) return null;
        const nt = lv.tiles[cur];
        if (nt === 'b' && (f[cur] || 0) < 3) {
          // casse le mur au bout de la chaine
          f = copyOnce(f, f0); f[cur] = 3;
        }
        const canSlideEnd = !solidForEntity(lv, f, cur) && nt !== 'E' && nt !== '/' && nt !== '\\'
          && !foeAt(cur) && !hasItem(lv, g, cur)
          && doorOpen(lv, o, f, s.p, E, cur) && !(nt in ONEWAY && ONEWAY[nt] !== d);
        if (!canSlideEnd) return null;
        o = copyOnce(o, o0);
        // decale la chaine du bout vers le debut
        const lastCell = chain[chain.length - 1], lastKind = o[lastCell];
        delete o[lastCell];
        let endFate = 'move';
        if (isWaterHazard(lv, f, cur)) {
          if (lastKind === 'c') { f = copyOnce(f, f0); f[cur] = lv.tiles[cur] === '=' ? 1 : 3; endFate = 'fill'; } else endFate = 'lost';
        } else if (nt === '~' && !f[cur]) {
          if (lastKind === 'o') { f = copyOnce(f, f0); f[cur] = 1; endFate = 'fill'; } else endFate = 'lost';
        } else if (nt === 'x' && !f[cur]) {
          if (lastKind === 'o' || lastKind === 'c') { f = copyOnce(f, f0); f[cur] = 1; endFate = 'fill'; } else endFate = 'lost';
        } else {
          o[cur] = lastKind;
        }
        for (let i = chain.length - 2; i >= 0; i--) {
          o[chain[i + 1]] = o[chain[i]];
          delete o[chain[i]];
        }
        // Chaque rocher deplace tombe s'il a du vide dessous ; une fleche poussee dans son sens part
        const moved = chain.slice(1).concat(endFate === 'move' ? [cur] : []);
        for (const mc of moved) {
          const mk = o[mc];
          if (mk === 'o') pushedProjectiles.push({ c: mc, d: 2 });
          else if ((mk === '<' && d === 1) || (mk === '>' && d === 0)) pushedProjectiles.push({ c: mc, d });
          if (fly && fly[mc] !== undefined) { fly = Object.assign({}, fly); delete fly[mc]; }
        }
        push = { from: c0, to: chain.length > 1 ? chain[1] : cur, kind: o0[c0], fate: endFate, tp: false };
      } else {
        // Poussee classique d'un seul objet
        const kind = o[c0];
        o = copyOnce(o, o0);
        delete o[c0];
        let pos = c0, fate = 'move', tp = false, slideD = d;
        for (;;) {
          const n = nbd(lv, pos, slideD), t = n < 0 ? '#' : lv.tiles[n];
          // Bombe poussee contre un obstacle dur -> amorcee (explose au prochain tour)
          if (lv.classic && kind === '^' && pos === c0 && (solidForEntity(lv, f, n) || o[n])) {
            o[c0] = '^';
            fused[c0] = 1;
            return finishClassicTurn(lv, s, { pos: s.p, g, o, o0, f, f0, e: E, power, turn, fused, blasts, path: [s.p], push: null, dead: null });
          }
          // Pente ou bascule pour rocher/fleche poussee
          if (lv.classic && (kind === 'o' || kind === '<' || kind === '>') && (t === '/' || t === '\\' || t === 'l' || t === 'r')) {
            const orient = (t === 'l' || t === 'r') ? teeterDir(lv, f, n) : t;
            if (t === 'l' || t === 'r') { f = copyOnce(f, f0); f[n] = f[n] ? 0 : 1; }
            slideD = (orient === '/' || orient === 'l') ? DEFLECT_L[slideD] : DEFLECT_R[slideD];
            const nextAfter = nbd(lv, pos, slideD);
            if (nextAfter < 0 || solidForEntity(lv, f, nextAfter) || o[nextAfter]) break;
            continue;
          }
          // Rocher ou fleche poussee directement dans une bombe -> detonation immediate !
          if (lv.classic && (kind === 'o' || kind === '<' || kind === '>') && o[n] === '^') {
            pos = n; fate = 'bomb'; break;
          }
          if (solidForEntity(lv, f, n) || t === '/' || t === '\\' || t === 'E' || o[n]
            || foeAt(n) || hasItem(lv, g, n)
            || !doorOpen(lv, o, f, s.p, E, n)
            || (t in ONEWAY && ONEWAY[t] !== slideD)) break;
          pos = n;
          if (isWaterHazard(lv, f, n)) {
            if (kind === 'c') { f = copyOnce(f, f0); f[n] = lv.tiles[n] === '=' ? 1 : 3; fate = 'fill'; } else fate = 'lost';
            break;
          }
          if (t === '~' && !f[n]) {
            if (kind === 'o') { f = copyOnce(f, f0); f[n] = 1; fate = 'fill'; }
            else if (kind === '^') { fate = 'bomb'; }
            else fate = 'lost';
            break;
          }
          if (t === 'x' && !f[n]) {
            if (kind === 'o' || kind === 'c') { f = copyOnce(f, f0); f[n] = 1; fate = 'fill'; } else fate = 'lost';
            break;
          }
          const q = lv.twin[n];
          if (q !== undefined && !o[q] && q !== s.p) { pos = q; tp = true; break; }
          if (!isIceTile(lv, f, n)) break;
        }
        if (pos === c0) return null;
        if (fate === 'move') {
          o[pos] = kind;
          if (lv.classic && kind === 'o') pushedProjectiles.push({ c: pos, d: 2 });
          if (lv.classic && kind === '<' && d === 1) pushedProjectiles.push({ c: pos, d: 1 });
          if (lv.classic && kind === '>' && d === 0) pushedProjectiles.push({ c: pos, d: 0 });
        } else if (fate === 'bomb') {
          const ctx = { pos: s.p, g, o, o0, f, f0, e: E, blasts, dead: null };
          detonate(lv, [pos], ctx);
          o = ctx.o; f = ctx.f; E = ctx.e;
        }
        push = { from: c0, to: pos, kind, fate, tp };
      }
    }

    // --- deplacement du joueur (et glissade sur glace) ---
    const path = [];
    let pos = s.p, c = c0, dead = null;
    for (;;) {
      const t = lv.tiles[c], first = !path.length;
      if (!first) {
        // Glissade sur glace dans un danger (eau/lave/trou) en Mode Classique : fatal !
        if (lv.classic && (isWaterHazard(lv, f, c) || (t === '~' && !f[c]) || (t === 'x' && !f[c]))) {
          pos = c; path.push(c);
          dead = { hazard: t === '~' ? 'lava' : t === 'x' ? 'pit' : 'water' };
          break;
        }
        if (fixed(lv, f, c) || o[c] || (t in ONEWAY && ONEWAY[t] !== d)) break;
      }
      if (isDoor(t) && !f[c]) {
        if (!first || keysHeld(lv, { g, f }, DOOR_TO_KEY[t]) < 1) break;
        f = copyOnce(f, f0); f[c] = 1;
      }
      if (t === 'u' && !f[c]) {
        if (!first) break;
        f = copyOnce(f, f0); f[c] = 1;
      }
      if (t === 'G' && !channelOpen(lv, o, -1, E, lv.doorCh[c] || 0)) break;

      // Effets en quittant la case precedente `pos`
      const prevT = lv.tiles[pos];
      if (prevT === '%') { f = copyOnce(f, f0); f[pos] = 1; }
      else if (prevT === 't') { f = copyOnce(f, f0); f[pos] = (f[pos] || 0) + 1; }
      else if (prevT === '|') { f = copyOnce(f, f0); f[pos] = 2; }
      else if (prevT === 'l' || prevT === 'r') { f = copyOnce(f, f0); f[pos] = f[pos] ? 0 : 1; }

      pos = c; path.push(c);

      // Manger l'herbe en marchant dessus
      if (t === ':' && !f[c]) { f = copyOnce(f, f0); f[c] = 1; }

      // Ramasser un item (gemme, cle, pilule de force)
      if (hasItem(lv, g, c)) {
        const idx = lv.itemAt[c];
        g = bitOff(g, idx, lv.bigItems);
        if (lv.items[idx].t === '!') power = POWER_PILL_TURNS + 1; // sera decremente de 1 en fin de tour
      }

      const q = lv.twin[c], tele = q !== undefined && !o[q];
      if (tele) { pos = q; path.push(q); }
      dead = hit(lv, { p: pos, o, f, e: E });
      if (dead || tele || !isIceTile(lv, f, pos)) break;
      c = nb(pos);
      if (c < 0) break;
    }
    if (!path.length) return null;

    if (!lv.classic) {
      // --- Fin de tour Mode Original (100% identique a la logique d'origine) ---
      let e = E;
      if (E.length) {
        if (!dead && path.some(foeAt)) dead = { enemy: true };
        const res = moveEnemies(lv, o, f, pos, E, 0);
        e = res.e;
        if (!dead && res.killedPlayer) dead = { enemy: true };
      }
      const rev = lv.hasHidden ? revealAround(lv, s.rev || {}, path) : null;
      return { p: pos, g, o, f, e, rev, primed: null, fused: null, power: 0, turn: 0, push, path, blasts: null, dead };
    }

    return finishClassicTurn(lv, s, { pos, g, o, o0, f, f0, e: E, power, turn, fused, blasts, path, push, dead, pushedProjectiles, fly });
  }

  function finishClassicTurn(lv, s, ctx) {
    // 1. Murs temporises (d = 3 tours, e = 10 tours)
    for (const tw of lv.timedWalls) {
      if (ctx.turn >= tw.turn && (ctx.f[tw.c] || 0) < 3) {
        ctx.f = copyOnce(ctx.f, ctx.f0);
        ctx.f[tw.c] = 3;
      }
    }

    // 2. Contact joueur -> monstre pendant le deplacement
    if (!ctx.dead && ctx.e.length) {
      for (const pc of ctx.path) {
        const idx = ctx.e.findIndex(m => m.c === pc);
        if (idx !== -1) {
          if (ctx.power > 0) ctx.e = ctx.e.slice(0, idx).concat(ctx.e.slice(idx + 1));
          else { ctx.dead = { enemy: ctx.e[idx].kind }; break; }
        }
      }
    }

    // 3. Bombes amorcees au tour precedent
    const prevFused = Object.keys(s.fused || {}).map(Number).filter(c => ctx.o[c] === '^');
    if (prevFused.length) {
      for (const c of prevFused) delete ctx.fused[c];
      detonate(lv, prevFused, ctx);
    }

    // 4. Projectiles : ceux deja en vol, ceux amorces au tour precedent, et le rocher/fleche qu'on vient de pousser.
    //    Chacun avance d'une seule case par tour.
    const movers = [], queuedAt = {};
    const addMover = (c, d) => {
      const kind = ctx.o[c];
      if (queuedAt[c] || !(kind === 'o' || kind === '<' || kind === '>')) return;
      queuedAt[c] = 1; movers.push({ c, d, kind });
    };
    for (const [k, dir] of Object.entries(ctx.fly || s.fly || {})) addMover(Number(k), dir);
    for (const [k, dir] of Object.entries(s.primed || {})) addMover(Number(k), dir);
    for (const pp of ctx.pushedProjectiles || []) addMover(pp.c, pp.d);
    // Le projectile de tete d'abord, pour qu'une file avance ensemble
    const lead = m => DIRS[m.d][0] * (m.c % lv.w) + DIRS[m.d][1] * ((m.c / lv.w) | 0);
    movers.sort((a, b) => lead(b) - lead(a));
    const fly = {};
    for (const m of movers) {
      if (ctx.o[m.c] !== m.kind) continue;
      const r = advanceProjectile(lv, m.c, m.d, m.kind, ctx);
      if (r) fly[r.c] = r.d;
    }

    // 5. Deplacement des monstres
    if (ctx.e.length) {
      const res = moveEnemies(lv, ctx.o, ctx.f, ctx.pos, ctx.e, ctx.power, ctx.g);
      ctx.e = res.e;
      if (!ctx.dead && res.killedPlayer) ctx.dead = { enemy: res.killedPlayer };
    }

    // 6. Amorcer les rochers au-dessus et fleches pointees vers le joueur pour le tour suivant
    const primed = {};
    if (!ctx.dead) {
      for (const [k, kind] of Object.entries(ctx.o)) {
        const c = Number(k);
        if (fly[c] !== undefined) continue;
        if (kind === 'o' && seesPlayer(lv, ctx.o, ctx.f, ctx.e, c, 2, ctx.pos)) primed[c] = 2;
        else if (kind === '<' && seesPlayer(lv, ctx.o, ctx.f, ctx.e, c, 1, ctx.pos)) primed[c] = 1;
        else if (kind === '>' && seesPlayer(lv, ctx.o, ctx.f, ctx.e, c, 0, ctx.pos)) primed[c] = 0;
      }
    }

    // 7. Decrementer la pilule de force + reveler les cases cachees
    const nextPower = ctx.power > 0 ? ctx.power - 1 : 0;
    const rev = lv.hasHidden ? revealAround(lv, s.rev || {}, ctx.path) : null;

    return {
      p: ctx.pos, g: ctx.g, o: ctx.o, f: ctx.f, e: ctx.e, rev,
      primed, fly, fused: ctx.fused, power: nextPower, turn: ctx.turn,
      push: ctx.push, path: ctx.path,
      blasts: ctx.blasts.length ? ctx.blasts : null,
      dead: ctx.dead,
    };
  }

  const key = s => s.p + '|' + s.g + '|' + Object.keys(s.o).map(k => k + s.o[k]).join() + '|' + Object.keys(s.f).map(k => k + ':' + s.f[k]).join() + '|' + s.e.map(m => m.c * 4 + m.d + (m.kind === 'robot' ? 'r' + (m.w || 0) + (m.z || 0) + (m.zd === undefined ? -1 : m.zd) + ',' + (m.ps === undefined ? -1 : m.ps) : '')).join() + (s.fly ? '|' + Object.keys(s.fly).map(k => k + ':' + s.fly[k]).join() : '');

  // BFS : nombre minimal de coups, -1 si insoluble (ou au-dela de max etats).
  function solve(lv, max = 3e6) {
    let cur = [init(lv)], depth = 0;
    const seen = new Set([key(cur[0])]);
    while (cur.length) {
      const next = [];
      for (const s of cur) {
        if (won(lv, s)) return depth;
        for (let d = 0; d < (lv.classic ? 5 : 4); d++) {
          const n = step(lv, s, d);
          if (!n || n.dead) continue;
          const k = key(n);
          if (seen.has(k)) continue;
          if (seen.size >= max) return -1;
          seen.add(k); next.push(n);
        }
      }
      cur = next; depth++;
    }
    return -1;
  }

  const api = {
    DIRS, ONEWAY, parse, parseClassic, init, step, won, line, gatesOpen, channelOpen,
    keysHeld, gemsLeft, bitOn, teeterDir, isIceTile, isWaterHazard, solve,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.GemEngine = api;
})(this);
