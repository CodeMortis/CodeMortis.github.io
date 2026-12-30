"use strict";
// Схемы форматов 64 на 48: столбики табличек, точки и линии
const ART = (() => {
  const bars = (x, w, ...ys) => ys.map(y => `<rect x="${x}" y="${y}" width="${w}" height="7" fill="currentColor" rx="1"/>`).join("");
  const dots = (r, ...ps) => ps.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`).join("");
  const line = (d, w) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w || 2.5}"/>`;
  const four = [3, 14, 27, 38], end = dots(4, [58, 24]);
  return {
    se: bars(2, 14, ...four) + bars(30, 14, 8.5, 32.5) + line("M16 6.5H24V17.5H16M24 12H30M16 30.5H24V41.5H16M24 36H30M44 12H52V36H44M52 24H56") + end,
    de: bars(2, 14, 3, 14) + bars(14, 14, 28, 39) + line("M16 6.5H24V17.5H16M24 12H46M28 31.5H36V42.5H28M36 37H46M46 12V37M46 24H54") + end,
    rr: dots(4, [32, 7], [51, 20], [44, 41], [20, 41], [13, 20]) + line("M32 7L51 20L44 41L20 41L13 20ZM32 7L44 41L13 20L51 20L20 41Z", 1.5),
    sw: bars(2, 12, ...four) + bars(26, 12, ...four) + bars(50, 12, ...four) + line("M14 6.5L26 17.5M14 17.5L26 6.5M14 30.5L26 41.5M14 41.5L26 30.5M38 6.5H50M38 17.5L50 30.5M38 30.5L50 17.5M38 41.5H50", 2),
    gp: line("M3 3H23V21H3ZM3 9H23M3 15H23M3 27H23V45H3ZM3 33H23M3 39H23M23 12H34V36H23M34 24H42") + '<rect x="42" y="19.5" width="18" height="9" fill="currentColor" rx="1"/>',
    mx: dots(5.5, ...[10, 54].flatMap(x => [8, 24, 40].map(y => [x, y]))) + line("M17 8H24L40 40H47M17 40H24L40 8H47M17 24H47")
  };
})();
