// Météo de la ville, partagée par le moteur (engine.js) et la vue 3D (ville3d.js).
//
// Le temps de chaque jour est tiré au sort, toujours le même pour une date et une timeline données.
// Moyennes mensuelles 1991-2020 de Nantes-Bouguenais (Météo-France) : climat océanique d'une ville portuaire.
// Canicules : relevés quotidiens de la même station (réseau mondial GHCN-Daily, NOAA).
(function moteurMeteo(root) {
  'use strict';
  const lerp = (a, b, k) => a + (b - a) * k;
  const hash = n => { n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const graineDe = id => { let h = 7; id = String(id); for (let i = 0; i < id.length; i++) h = Math.imul(h, 31) + id.charCodeAt(i) | 0; return h & 0xffffff; };

  const CLIMAT = {
    tx: [9.3, 10.5, 13.5, 16.2, 19.6, 23, 25.1, 25.4, 22.4, 17.6, 12.9, 9.8], tn: [3.4, 3, 4.9, 6.6, 9.8, 12.7, 14.3, 14.2, 11.8, 9.5, 5.9, 3.7],
    pluie: [12.5, 10.6, 9.4, 9.7, 9.6, 7.6, 7.1, 7.2, 7.8, 11.8, 13, 13.5], forte: [2.6, 1.9, 1.6, 1.8, 1.9, 1, 1.1, 1.6, 2, 3, 3.1, 3.6],
    vent: [6.3, 5.5, 4.7, 4.3, 2.7, 1.7, 1.1, 1.2, 1.7, 3.5, 3.8, 6.3], neige: [1.3, 2, 0.3, 0, 0, 0, 0, 0, 0, 0, 0.3, 0.9],
    soleil: [72.6, 102.3, 147.3, 182.7, 203.4, 213.1, 229, 232.6, 198.7, 122.7, 91.3, 77.6],
    // totaux annuels sourcés (13,7 et 54,4 jours) ; leur répartition par mois est une hypothèse
    orage: [0.2, 0.2, 0.4, 1, 2.2, 2.5, 2.4, 2.4, 1.3, 0.6, 0.3, 0.2], brouillard: [7.5, 5.5, 4, 2.5, 2, 1.6, 1.5, 2.6, 5, 7.5, 7.4, 7.3]
  };
  const CANICULE = { parAn: 7 / 21, durees: [3, 3, 4, 4, 6, 7, 9], pics: [35.3, 35.7, 38.6, 39.6, 40.4, 42, 42.2] };
  const soleilDu = jour => { const c = Math.cos((jour % 365 - 10) / 365 * 6.28318); return { lever: 7.5 + 1.3 * c, coucher: 19.7 - 2.4 * c }; };
  function meteo(graine, jour) {
    const al = k => hash(graine + jour * 7919 + k * 104729), an = Math.floor(jour / 365), doy = jour % 365, x = doy / 30.42, m = Math.min(11, Math.floor(x)), nj = 30.42;
    const v = (x + 11.5) % 12, i = Math.floor(v), entre = l => lerp(l[i], l[(i + 1) % 12], v - i);
    // écart à la normale : varie lentement d'un jour à l'autre
    const g = (n, k) => (hash(graine + n * 6151 + k) + hash(graine + n * 3571 + k * 7 + 1) + hash(graine + n * 9973 + k * 3 + 2) - 1.5) * 2;
    const q = jour / 5, qi = Math.floor(q), ecart = lerp(g(qi, 1), g(qi + 1, 1), q - qi) * 4.6 + g(jour, 5) * 1.6;
    // Canicule : 3 jours et 3 nuits au-dessus des seuils de Loire-Atlantique (34 °C et 20 °C en moyenne glissante).
    // Fréquence, durée et intensité relevées à Nantes sur 2006-2026 : 7 épisodes en 21 ans, de 3 à 9 jours, pics de 35 à 42 °C.
    let canicule = false, pic = 0, bord = 0;
    if (doy >= 170 && doy < 250) {
      const c = hash(graine + an * 8101 + Math.floor(doy / 10) * 977), j = doy % 10;
      if (c < CANICULE.parAn / 8) { const u = c / (CANICULE.parAn / 8), n = CANICULE.durees[Math.floor(u * CANICULE.durees.length)]; canicule = j < n; pic = CANICULE.pics[Math.floor(u * 7919 % 1 * CANICULE.pics.length)]; bord = Math.abs(j - (n - 1) / 2) / (n / 2); }
    }
    const pP = CLIMAT.pluie[m] / nj, humide = !canicule && al(1) < pP, neige = humide && al(2) < CLIMAT.neige[m] / CLIMAT.pluie[m], orage = humide && !neige && al(3) < CLIMAT.orage[m] / CLIMAT.pluie[m];
    const forte = orage || al(4) < CLIMAT.forte[m] / CLIMAT.pluie[m], pv = CLIMAT.vent[m] / nj, vent = !canicule && al(5) < (humide ? pv * 1.4 : pv * (1 - 1.4 * pP) / (1 - pP));
    const brouillard = !humide && !vent && !canicule && al(6) < CLIMAT.brouillard[m] / nj / ((1 - pP) * (1 - pv)), sj = soleilDu(jour), part = CLIMAT.soleil[m] / nj / (sj.coucher - sj.lever);
    const couvert = canicule ? 0.05 : humide ? (forte ? 1 : 0.85) : al(7) < part * 1.35 ? 0.12 + al(8) * 0.2 : 0.5 + al(8) * 0.3;
    let max = entre(CLIMAT.tx) + ecart + (humide ? -1.2 : 0.6), min = entre(CLIMAT.tn) + ecart * 0.7 + (couvert > 0.5 ? 0.8 : -0.8);
    if (canicule) { max = 34.2 + (pic - 34.2) * (1 - bord * bord) + al(9) * 0.4; min = 20.2 + (pic - 34) * 0.35 * (1 - bord) + al(10) * 1.5; } else max = Math.min(max, 33.9);
    if (neige) { max = Math.min(max, 1.5 + al(9)); min = Math.min(min, -1.5); } if (min > max - 2) min = max - 2;
    const plages = [];
    if (orage) { const d = 15 + al(11) * 4; plages.push([d, d + 1.5 + al(12) * 2]); }
    else if (humide) { if (al(11) < 0.35 || neige) plages.push([5 + al(12) * 4, 17 + al(13) * 6]); else { const d = 6 + al(12) * 8; plages.push([d, d + 1.5 + al(13) * 3.5]); if (al(14) < 0.5) plages.push([d + 6, d + 7.5 + al(15) * 2]); } }
    return { jour, humide, neige, orage, forte, vent, brouillard, couvert, canicule, max, min, plages, lever: sj.lever, coucher: sj.coucher };
  }

  root.Meteo = { source: moteurMeteo.toString(), meteo, graineDe, soleilDu, CLIMAT, CANICULE };
})(typeof window !== 'undefined' ? window : globalThis);
