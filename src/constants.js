// Constantes partagees entre le moteur (engine.js), le rendu (renderer.js) et l'interface (app.js).
(function (root) {
  // Directions : 0 = Est (+x), 1 = Ouest (-x), 2 = Sud (+y), 3 = Nord (-y)
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const CW = [2, 3, 1, 0];   // quart de tour horaire
  const CCW = [3, 2, 0, 1];  // quart de tour anti-horaire

  // Statues tireuses (Mode Original)
  const SHOOT = { '>': 0, '<': 1, 'v': 2, '^': 3 };

  // Portes a sens unique (Mode Classique) : direction autorisee pour entrer sur la case
  const ONEWAY = { y: 0, z: 1, q: 2, p: 3 };

  // Reflexion sur pentes :
  // '/' (Left Slope / bascule 'l') : S->O, N->E, E->N, O->S
  // '\' (Right Slope / bascule 'r') : S->E, N->O, E->S, O->N
  const DEFLECT_L = [3, 2, 1, 0]; // '/' : 0(E)->3(N), 1(O)->2(S), 2(S)->1(O), 3(N)->0(E)
  const DEFLECT_R = [2, 3, 0, 1]; // '\' : 0(E)->2(S), 1(O)->3(N), 2(S)->0(E), 3(N)->1(O)

  // Monstres du Mode Original : direction = indice % 4, tourneur = indice >= 4
  const FOES = 'daswDASW';

  // Couleurs des cles et portes (r=rouge, b=bleue, k=verte, j=jaune)
  const KEY_META = {
    r: { door: 'R', hex: '#ff5a5a', hud: '#e04848', bar: ['#f07a7a', '#d04444', '#a83232'], pad: 'rgba(224,72,72,.4)' },
    b: { door: 'B', hex: '#5a9bff', hud: '#4a86e8', bar: ['#7aa6f0', '#4a7ad6', '#3560b0'], pad: 'rgba(74,134,232,.4)' },
    k: { door: 'K', hex: '#48d178', hud: '#48d178', bar: ['#7af0a3', '#44c472', '#2d9452'], pad: 'rgba(72,209,120,.4)' },
    j: { door: 'J', hex: '#ffd166', hud: '#f0be3d', bar: ['#ffe28a', '#e6b432', '#b88b1e'], pad: 'rgba(240,190,61,.4)' },
  };
  const DOOR_TO_KEY = { R: 'r', B: 'b', K: 'k', J: 'j' };

  // 8 canaux de plaques de pression / grilles (Mode Classique)
  // Channel 1..8 : plateChar -> canal, doorChar -> canal, couleur distinctive
  const TP_COLORS = [
    null,
    ['#d5d9e2', '#8a8f9c', '#5c606b'], // 1: gris acier
    ['#f5a962', '#d97a2b', '#a35617'], // 2: cuivre / orange
    ['#7fd8f5', '#3da9cc', '#257691'], // 3: cyan
    ['#d98cf5', '#a64ec7', '#783294'], // 4: violet
    ['#f58cb4', '#cc4b7e', '#962e58'], // 5: rose
    ['#a8eb7a', '#6eb83e', '#4c8528'], // 6: vert clair
    ['#f7e479', '#cfb734', '#9c881e'], // 7: or
    ['#ff9980', '#d95b43', '#9e3b28'], // 8: corail
  ];
  const RD_PLATES = { A: 1, C: 2, W: 3, '9': 4, '}': 5, ')': 6, '"': 7, ';': 8 };
  const RD_DOORS  = { a: 1, c: 2, w: 3, '8': 4, '{': 5, '(': 6, "'": 7, '=': 8 };

  const GEM_COLORS = ['#5ee6c4', '#ff8fa3', '#ffd166', '#7cc6ff', '#c79bff', '#ff9f68'];
  const POWER_PILL_TURNS = 15;

  const api = {
    DIRS, CW, CCW, SHOOT, ONEWAY, DEFLECT_L, DEFLECT_R, FOES,
    KEY_META, DOOR_TO_KEY, TP_COLORS, RD_PLATES, RD_DOORS, GEM_COLORS, POWER_PILL_TURNS,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.GemConst = api;
})(this);
