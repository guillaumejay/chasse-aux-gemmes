// Facade retro-compatible regroupant le moteur (src/engine.js) et les catalogues de niveaux.
(function (root) {
  const E = typeof module !== 'undefined' ? require('./src/engine.js') : root.GemEngine;
  const O = typeof module !== 'undefined' ? require('./src/levels-original.js') : root.GemOriginalLevels;
  const CL = typeof module !== 'undefined' ? require('./src/levels-classic.js') : root.GemClassicLevels;

  const cache = {}, classicCache = {};
  const level = n => cache[n] || (cache[n] = E.parse(O.MAPS[n], O.PARS[n]));
  const classicLevel = n => {
    if (classicCache[n]) return classicCache[n];
    const meta = CL.CLASSIC[n];
    if (!meta || !meta.map) return null;
    return (classicCache[n] = E.parseClassic(meta));
  };

  const api = Object.assign({}, E, {
    MAPS: O.MAPS,
    PARS: O.PARS,
    HINTS: O.HINTS,
    CLASSIC: CL.CLASSIC,
    CLASSIC_HINTS: CL.CLASSIC_HINTS,
    COUNT: O.MAPS.length,
    CLASSIC_COUNT: CL.CLASSIC.length,
    level,
    classicLevel,
  });

  if (typeof module !== 'undefined') module.exports = api; else root.GemLogic = api;
})(this);
