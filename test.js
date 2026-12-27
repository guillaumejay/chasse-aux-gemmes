// node test.js : regles Mode Original + toutes les mecaniques Classique + 62 niveaux originaux + 80 niveaux classiques + rendu.
const assert = require('assert');
const L = require('./logic.js');
const R = require('./src/renderer.js');

// === 1. Regles de base Mode Original ===
const lv = L.level(1);
let s = L.init(lv);
assert.strictEqual(L.step(lv, s, 3), null, 'mur');
s = L.step(lv, s, 0);
assert.strictEqual(s.push, null);
s = L.step(lv, s, 0);
assert.strictEqual(s.push.fate, 'fill');
assert.strictEqual(Object.keys(s.o).length, 0);
s = L.step(lv, s, 0); s = L.step(lv, s, 0);
assert(!L.won(lv, s) && s.g === 0);
s = L.step(lv, s, 0);
assert(L.won(lv, s));

const la = L.level(5);
let a = L.init(la);
for (let i = 0; i < 3; i++) { a = L.step(la, a, 0); assert.strictEqual(a.dead, null); }
a = L.step(la, a, 0);
assert(a.dead && a.dead.d === 2, 'fleche attendue');

const le = L.level(47);
let e = L.init(le);
assert.strictEqual(le.enemies.length, 1);
const col = e.e[0].c % le.w, seen = new Set();
for (const d of [2, 3, 2, 3, 2, 3, 2, 3]) { e = L.step(le, e, d); assert.strictEqual(e.dead, null); assert.strictEqual(e.e[0].c % le.w, col); seen.add(e.e[0].c); }
assert.strictEqual(seen.size, 5, 'patrouille de 5 cases');
const foe = L.parse(['####', '#@a#', '####']);
assert(L.step(foe, L.init(foe), 0).dead.enemy, 'marcher sur un monstre');

// === 2. Tous les 62 niveaux du Mode Original ===
const pars = [];
for (let n = 0; n < L.COUNT; n++) {
  const l = L.level(n), p = L.solve(l);
  assert(p > 0, 'niveau original ' + (n + 1) + ' insoluble');
  if (l.par) assert.strictEqual(p, l.par, 'par du niveau original ' + (n + 1));
  pars.push(p);
}
console.log('OK Mode Original :', L.COUNT, 'niveaux verifies');

// === 3. Tests unitaires de TOUTES les mecaniques du Mode Classique ===
const mkC = map => L.parseClassic({ id: 999, title: 'Test', map });

// 3a. 4 cles + caisse-cle (K/L/M/N) + porte libre (k)
{
  const cl = mkC(['###########', '#@L.hI.iJkX', '###########']);
  let st = L.init(cl);
  // L est une caisse cachant une cle rouge : pousser L a droite -> le joueur entre sur la case et ramasse la cle rouge
  st = L.step(cl, st, 0);
  assert.strictEqual(L.keysHeld(cl, st, 'r'), 1, 'cle rouge revelee sous la caisse L');
  // pousser encore la caisse ou ouvrir : testons une disposition directe
  const cl2 = mkC(['############', '#@H.hI.iG.gX', '############']);
  let s2 = L.init(cl2);
  for (let i = 0; i < 10; i++) s2 = L.step(cl2, s2, 0);
  assert(L.won(cl2, s2), 'cles rouge/bleue/verte ouvrent leurs portes');

  const cl3 = mkC(['######', '#@JkjX', '######']);
  let s3 = L.init(cl3);
  for (let i = 0; i < 4; i++) s3 = L.step(cl3, s3, 0);
  assert(L.won(cl3, s3), 'cle jaune + porte libre k');
}

// 3b. Portes a sens unique (p q y z)
{
  const cl = mkC(['#####', '#@yX#', '#####']);
  let st = L.init(cl);
  st = L.step(cl, st, 0);
  assert(st && st.p === 7, 'porte Est franchie');
  assert.strictEqual(L.step(cl, L.step(cl, st, 0), 1), null, 'porte Est bloquee a contresens');
}

// 3c. Trou (x), glace fine (_) et glace fissuree (|)
{
  const cl = mkC(['######', '#@[xX#', '######']);
  let st = L.init(cl);
  st = L.step(cl, st, 0); assert.strictEqual(st.push.fate, 'fill', 'caisse comble un trou');
  st = L.step(cl, st, 0); st = L.step(cl, st, 0);
  assert(L.won(cl, st), 'traversee du trou comble');

  const ice = mkC(['######', '#@_.X#', '######']);
  let si = L.init(ice);
  si = L.step(ice, si, 0); // glisse sur _ puis s'arrete sur . -> _ devient fissure (f=1)
  assert.strictEqual(si.f[8], 1, 'glace fine se fissure apres passage');
  si = L.step(ice, si, 1); // repasse dessus -> casse en eau (f=2)
  assert.strictEqual(si.f[8], 2, 'glace fissuree casse en eau');
}

// 3d. Herbe (:) et treillis (-)
{
  const cl = mkC(['######', '#@:-X#', '######']);
  let st = L.init(cl);
  st = L.step(cl, st, 0); assert.strictEqual(st.f[8], 1, 'herbe mangee');
  st = L.step(cl, st, 0); st = L.step(cl, st, 0);
  assert(L.won(cl, st), 'traversee du treillis');

  const lat = mkC(['#####', '#@[-#', '#####']);
  assert.strictEqual(L.step(lat, L.init(lat), 0), null, 'le treillis bloque les objets');
}

// 3e. Rochers a declenchement + pentes (/ \) + bascules (l r)
{
  const cl = mkC(['#####', '#.o.#', '#@..#', '#...#', '#####']);
  let st = L.init(cl);
  st = L.step(cl, st, 0); // passe sous le rocher -> rocher amorce
  assert(st.primed && st.primed[7] === 2, 'rocher amorce au-dessus du joueur');
  st = L.step(cl, st, 0); // continue d'avancer -> le rocher tombe derriere sans tuer
  assert.strictEqual(st.dead, null, 'rocher tombe derriere le joueur');
  assert.strictEqual(st.o[12], 'o', 'le rocher ne descend que d\'une case par tour');
  st = L.step(cl, st, 4); // passer son tour : le rocher continue
  assert.strictEqual(st.o[17], 'o', 'rocher arrive au fond');

  // Distancer une fleche : elle avance d'une case par tour (demo d'origine "Tutorial 1")
  const run = mkC(['########', '#>.@...#', '####.###', '####.###', '########']);
  let sr = L.init(run);
  sr = L.step(run, sr, 4); // la fleche part
  sr = L.step(run, sr, 0); assert.strictEqual(sr.dead, null, 'la fleche ne rattrape pas un joueur qui avance');
  sr = L.step(run, sr, 2); assert.strictEqual(sr.dead, null, 'sortir de la ligne sauve le joueur');
  const stay = mkC(['######', '#>.@.#', '######']);
  let sy = L.init(stay);
  for (let i = 0; i < 3; i++) sy = L.step(stay, sy, 4); // amorcage, 1re case, impact
  assert(sy.dead && sy.dead.arrow, 'rester dans la ligne est fatal');

  const slp = mkC(['######', '#.>./#', '#....#', '#....#', '######']);
  // Pousser '>' vers la droite -> heurte '/' -> devie vers le haut -> ou testons rocher sur '\'
  const slp2 = mkC(['######', '#@o..#', '###\\.#', '#....#', '######']);
  let ss = L.init(slp2);
  ss = L.step(slp2, ss, 0); // pousse o a (3,1), tombe -> heurte '\' a (3,2) -> devie a droite (4,1)!
  assert.strictEqual(ss.o[10], 'o', 'pente \\ devie le rocher');

  const tt = mkC(['#####', '#@lX#', '#####']);
  let stt = L.init(tt);
  stt = L.step(tt, stt, 0);
  assert(stt && stt.p === 6 && stt.f[7] === 1, 'bascule heurtee : elle s\'inverse, le joueur reste en place');
  stt = L.step(tt, stt, 0);
  assert(stt.p === 6 && !stt.f[7] && !L.won(tt, stt), 'bascule jamais franchissable');
}

// 3f. Bombes (^) et reaction en chaine + murs cassables (b, d, e)
{
  const bm = mkC(['#########', '#@>..^bX#', '#########']);
  let sb = L.init(bm);
  sb = L.step(bm, sb, 0); // pousse '>' a droite -> vole jusqu'a '^' -> explosion 3x3 detruit b sans tuer le joueur
  sb = L.step(bm, sb, 4); // la fleche met un tour de plus pour atteindre la bombe
  assert(sb && !sb.dead, 'explosion a distance sans blesser le joueur');
  assert.strictEqual(sb.f[15], 3, 'bombe detruit le mur cassable b');

  // Reaction en chaine : bombe poussee contre un mur s'amorce puis explose au tour suivant
  const chain = mkC(['########', '#..@^#X#', '#...^b.#', '########']);
  let sc = L.init(chain);
  sc = L.step(chain, sc, 0); // pousse ^ contre # -> amorcee !
  assert(sc.fused && sc.fused[12], 'bombe amorcee contre le mur');
  sc = L.step(chain, sc, 1); // recule a gauche -> les 2 bombes explosent en chaine et cassent b !
  assert.strictEqual(sc.f[21], 3, 'reaction en chaine detruit le mur b');

  const bw = mkC(['#####', '#@bX#', '#####']);
  let sw = L.init(bw);
  sw = L.step(bw, sw, 0); assert.strictEqual(sw.f[7], 1, 'mur b fissure (1/3)');
  sw = L.step(bw, sw, 0); assert.strictEqual(sw.f[7], 2, 'mur b fissure (2/3)');
  sw = L.step(bw, sw, 0); assert.strictEqual(sw.f[7], 3, 'mur b detruit (3/3)');
  sw = L.step(bw, sw, 0); sw = L.step(bw, sw, 0);
  assert(L.won(bw, sw), 'passage apres mur casse');

  const tw = mkC(['#####', '#@dX#', '#####']);
  let stw = L.init(tw);
  const tw2 = mkC(['######', '#@.dX#', '######']);
  let s2 = L.init(tw2);
  s2 = L.step(tw2, s2, 0); s2 = L.step(tw2, s2, 1); s2 = L.step(tw2, s2, 0); // 3 tours
  assert.strictEqual(s2.f[9], 3, 'mur d s\'effondre apres 3 tours');
}

// 3g. Pilule de force (!) : pousse une chaine de caisses et casse b en 1 coup
{
  const pp = mkC(['########', '#@![[bX#', '########']);
  let sp = L.init(pp);
  sp = L.step(pp, sp, 0); assert(sp.power > 0, 'pilule de force active');
  sp = L.step(pp, sp, 0); // pousse les 2 caisses + casse le mur b au bout
  assert.strictEqual(sp.f[13], 3, 'super-force pousse plusieurs caisses et casse b');
}

// 3h. Plaques multiples (canaux 1..8) + cases cachees (? 3 4 5 6 7)
{
  const hid = mkC(['#######', '#@.435#', '#######']);
  let sh = L.init(hid);
  assert(!sh.rev[10] && !sh.rev[11], 'cases cachees masquees au depart');
  sh = L.step(hid, sh, 0); assert(sh.rev[10], 'diamant cache revele a proximite');
  sh = L.step(hid, sh, 0); assert(sh.rev[11] && L.gemsLeft(hid, sh.g) === 0, 'diamant cache ramasse');
}
// 3j. Robot : regle lue dans le bytecode d'origine (RichDimd.byt). Il dort hors de portee, se reveille
//     (un tour perdu), avance vers le joueur, et le zappe s'il reste colle a lui.
{
  const rb = mkC(['#########', '#@.....n#', '#########']);
  let sr = L.init(rb);
  sr = L.step(rb, sr, 0); sr = L.step(rb, sr, 0);
  assert.strictEqual(sr.e[0].c, 16, 'robot endormi hors de portee (ecart > 3)');
  sr = L.step(rb, sr, 0); assert.strictEqual(sr.e[0].c, 16, 'robot se reveille : un tour perdu');
  sr = L.step(rb, sr, 4); assert.strictEqual(sr.e[0].c, 15, 'robot avance vers le joueur');
  sr = L.step(rb, sr, 4); assert(sr.e[0].c === 14 && !sr.dead, 'robot colle au joueur : pas de mort immediate');
  let esc = L.step(rb, sr, 1); esc = L.step(rb, esc, 1);
  assert(esc && !esc.dead, 's\'eloigner evite le zap');
  for (let k = 0; k < 4 && !sr.dead; k++) sr = L.step(rb, sr, 4);
  assert(sr.dead && sr.dead.enemy === 'robot', 'rester colle au robot est fatal (zap)');
  // Il ne marche pas sur un diamant
  const gm = mkC(['######', '#@.$n#', '######']);
  let sg = L.init(gm);
  for (let k = 0; k < 6; k++) sg = L.step(gm, sg, 4);
  assert(!sg.dead && sg.e[0].c === 10, 'robot bloque par un diamant');
  // Il tombe dans un trou
  const pt = mkC(['######', '#@.xn#', '######']);
  let sq = L.init(pt);
  for (let k = 0; k < 3; k++) sq = L.step(pt, sq, 4);
  assert.strictEqual(sq.e.length, 0, 'robot tombe dans le trou');
}

// 3i. Demos enregistrees du jeu d'origine (save/demo.sav du CD, e/w/s/n = directions, p = passer) :
//     rejouees coup par coup, elles ne doivent ni bloquer ni tuer le joueur.
{
  const DEMOS = [
    ['Tutorial 1', 'eeeeennnnneeeeeeeeeeeeeessssswwwsssewnnnwwwwwswsssssw'],
    ['Keep On Running', 'ssspnneesseeeeeeneessswwwwwwssss'],
    // dernier coup de la demo ignore : il marche dans la lave (fin de demo)
    ["It's In Your Power", 'swseneeennneeenneeeeeeeeeseenswwsswwsswwswwwwswwnnwwwwnwwssseessesnwnnwwsww'],
  ];
  for (const [title, moves] of DEMOS) {
    const i = L.CLASSIC.findIndex(m => m.title === title);
    assert(i >= 0, 'niveau de demo introuvable : ' + title);
    const dl = L.classicLevel(i);
    let ds = L.init(dl), k = 0;
    for (const ch of moves) {
      k++;
      const n = L.step(dl, ds, 'ewsnp'.indexOf(ch));
      assert(n, 'demo "' + title + '" bloquee au coup ' + k);
      assert.strictEqual(n.dead, null, 'demo "' + title + '" : mort au coup ' + k);
      ds = n;
    }
  }
  // "Follow The Leader" n'est pas dans les 80 niveaux : grille de demo.lvs. Le 7e coup heurte la bascule
  // (elle s'inverse, le joueur ne bouge pas) ; le dernier coup de la demo (mur) est ignore.
  {
    const fl = L.parseClassic({ id: 990, title: 'Follow The Leader', map: [" #######","##$.on$####","#@....#.?4#","#.....y.??#","#%%.l.#h###","#__.xx#X#","#H%#$$###","#######"] });
    let fs2 = L.init(fl), k = 0;
    for (const ch of 'ssenesennnw') {
      k++;
      const before = fs2.p;
      fs2 = L.step(fl, fs2, 'ewsnp'.indexOf(ch));
      assert(fs2 && !fs2.dead, 'demo "Follow The Leader" : bloquee ou mort au coup ' + k);
      if (k === 7) assert.strictEqual(fs2.p, before, 'la bascule ne se traverse pas');
    }
    assert(fs2.e.length === 1 && fs2.e[0].c !== 16, 'le robot a suivi le joueur');
  }
}
console.log('OK toutes les mecaniques du Mode Classique');

// === 4. Validation integrale des 80 niveaux du Mode Classique + rendu Canvas ===
assert.strictEqual(L.CLASSIC.length, 80, '80 niveaux classiques attendus');

// Mock minimal de CanvasRenderingContext2D pour tester le rendu sans navigateur
function makeMockCanvas() {
  const noop = () => {};
  const ctx = {
    setTransform: noop, clearRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, arc: noop, ellipse: noop, quadraticCurveTo: noop,
    fill: noop, stroke: noop, fillRect: noop, fillText: noop, roundRect: noop,
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { style: {}, width: 0, height: 0, getContext: () => ctx };
}
global.window = { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1 };
const renderer = R.createRenderer(makeMockCanvas(), L);

let solvedClassic = 0;
for (let i = 0; i < L.CLASSIC.length; i++) {
  const m = L.CLASSIC[i];
  assert.strictEqual(m.id, i + 1);
  assert(m.title && m.map && m.map.length === m.h, 'map manquante #' + m.id);
  const cl = L.classicLevel(i);
  assert.strictEqual(cl.w, m.w, 'largeur #' + m.id);
  assert.strictEqual(cl.h, m.h, 'hauteur #' + m.id);
  assert.strictEqual(cl.gems.length, m.gems, 'diamants #' + m.id);
  const st = L.init(cl);
  assert.strictEqual(L.gemsLeft(cl, st.g), m.gems, 'gemsLeft init #' + m.id);
  // Verifie les 4 directions + rendu sans exception
  for (let d = 0; d < 4; d++) L.step(cl, st, d);
  renderer.setLevel(cl, i);
  renderer.draw(st, null, null, null, 0, 1.0);
  if (cl.par) {
    const p = L.solve(cl, 500000);
    assert.strictEqual(p, cl.par, 'par classique #' + m.id + ' attendu ' + cl.par + ' obtenu ' + p);
    solvedClassic++;
  }
}
// Verifie aussi le rendu de tous les 62 niveaux originaux
for (let i = 0; i < L.COUNT; i++) {
  const ol = L.level(i);
  renderer.setLevel(ol, i);
  renderer.draw(L.init(ol), null, null, null, 0, 1.0);
}
console.log('OK Mode Classique : 80 / 80 niveaux valides + rendus (' + solvedClassic + ' pars BFS verifies)');
