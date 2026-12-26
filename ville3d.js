// Vue 3D de la ville. Elle lit l'état de la simulation et ne le modifie jamais :
// les trajets montrés ici sont une mise en scène, sans effet sur les décisions des habitants.
// Dépend de three.js (r159, version « classique »), chargé à la demande par index.html.
(function (root) {
  'use strict';

  // ---------- Dimensions (en mètres) ----------
  const LARG = 640, PROF = 440;               // le plan 0..1 × 0..1 devient 640 × 440 m
  const VX = [12, 70, 128, 185, 236, 287, 339, 390, 449, 508, 567, 625]; // rues nord-sud
  const HZ = [25, 74, 122, 171, 220, 269, 318, 366, 415];                // rues est-ouest
  const CHAUSSEE = 4, TROTTOIR = 6.6, PAS = 5.3; // demi-chaussée, bord extérieur du trottoir, axe de marche
  const JOUR_S = 1080;                         // une journée montrée dure 18 minutes réelles

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const lisse = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const hash = n => { n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const hashTxt = s => { let h = 7; for (let i = 0; i < s.length; i++) h = Math.imul(h, 31) + s.charCodeAt(i) | 0; return h; };

  // ---------- Horloge de la scène ----------
  // Les heures de trajet durent plus longtemps que la nuit et le milieu de journée,
  // pour que chacun ait le temps de marcher à allure normale.
  const REPERES = [[0, 0], [5.5, 60], [9, 470], [15.5, 570], [20.5, 880], [24, 1080]]; // [heure, secondes]
  function horloge(ratio) {
    const synchro = ratio <= 3, lineaire = ratio <= 1;
    const L = synchro ? 3600 / ratio : JOUR_S;
    const k = L / JOUR_S;
    const interp = (x, i, j) => { for (let n = 1; n < REPERES.length; n++) if (x <= REPERES[n][i]) { const a = REPERES[n - 1], b = REPERES[n]; return a[j] + (b[j] - a[j]) * (x - a[i]) / (b[i] - a[i]); } return REPERES[REPERES.length - 1][j]; };
    return {
      L, synchro, lineaire,
      secondes: h => lineaire ? h / 24 * L : interp(h, 0, 1) * k,
      heure: t => lineaire ? t / L * 24 : interp(t / k, 1, 0)
    };
  }

  // ---------- Météo ----------
  const SOURCES = [
    { titre: 'Météo-France, fiche climatologique de Nantes-Bouguenais, moyennes 1991-2020', url: 'https://object.files.data.gouv.fr/meteofrance/data/synchro_ftp/REF_STATION/FICHECLIM_44020001.pdf' },
    { titre: 'Tutiempo, Nantes, jours d\'orage et de brouillard 2000-2024', url: 'https://fr.tutiempo.net/climat/ws-72220.html' },
    { titre: 'Nantes Métropole, seuils de canicule en Loire-Atlantique', url: 'https://metropole.nantes.fr/actualites/ilot-de-chaleur-canicule-le-lexique-qui-donne-chaud' },
    { titre: 'INSEE, Organisation du temps de travail 2025, travail de nuit et du week-end (vue 3D)', url: 'https://www.insee.fr/fr/statistiques/8733073' },
    { titre: 'Microsoft Rocketbox, personnages et mouvements de la vue 3D (licence MIT)', url: 'https://github.com/microsoft/Microsoft-Rocketbox' },
    { titre: 'ambientCG et Poly Haven, matières photographiées de la vue 3D (domaine public)', url: 'https://ambientcg.com' }
  ];
  // Tirage du temps : partagé avec le moteur (meteo.js), pour que l'histoire et la 3D vivent la même météo
  const { meteo, soleilDu } = root.Meteo;
  const averse = (m, h) => { let x = 0; for (const [a, b] of m.plages) x = Math.max(x, Math.min(lisse(a - 0.3, a + 0.3, h), 1 - lisse(b - 0.3, b + 0.3, h))); return x * (m.forte ? 1 : 0.6); };
  const temperature = (m, h) => { const k = h < m.lever ? 0.12 : h < 15 ? (h - m.lever) / (15 - m.lever) : 1 - (h - 15) / 14; return lerp(m.min, m.max, clamp(Math.sin(clamp(k, 0, 1) * 1.5708), 0, 1)); };

  function monter(canvas, opts) {
    const T = root.THREE, E = opts.E;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const rendu = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    rendu.shadowMap.enabled = true;
    rendu.shadowMap.type = T.PCFSoftShadowMap;
    rendu.toneMapping = T.CustomToneMapping; rendu.toneMappingExposure = 0.6;
    const R = root.Rendu3D(T), MAT = R.MAT, u3 = R.u;
    const scene = new T.Scene();
    scene.fog = new T.Fog(0xbfdbe6, 220, 900);
    const cam = new T.PerspectiveCamera(58, 1, 0.4, 1800);

    // ================= Construction de la ville =================
    const solides = [];      // boîtes pour la caméra et le toucher
    const vitres = [];       // fenêtres, éclairées la nuit
    const arbres = [], buissons = [], palmiers = [], lampes = [], voitures = [], volets = [];
    const lots = [], lieux = {};
    let temps = 0;           // secondes depuis l'ouverture

    // Géométrie statique regroupée par secteur, pour limiter le nombre d'appels de dessin
    const secteurs = new Map();
    const couleurs = new Map();
    const col = c => { if (!couleurs.has(c)) { const k = new T.Color(TEINTES.get(c) ?? c); k.mt = MATIERES.get(c); couleurs.set(c, k); } return couleurs.get(c); };
    function secteur(x, z) {
      const k = Math.floor(x / 170) + ':' + Math.floor(z / 170);
      if (!secteurs.has(k)) secteurs.set(k, { p: [], n: [], c: [], m: [] });
      return secteurs.get(k);
    }
    // La matière se déduit de la couleur ; « matiere » l'impose pour les pièces qui suivent
    const MATIERES = new Map(Object.entries({ BRIQUE: [0xb9694c, 0xc98f6b, 0xa7553f, 0xb5674c, 0x9b6650, 0x8c5a48, 0xb8664c], HERBE: [0x7fa75c, 0x94a06a, 0x8aa866, 0x74a457], BITUME: [0x565c62, 0x5d6368], DALLE: [0xbdb8ad, 0xd2c4ab, 0xc9cdca, 0xd8ccb4, 0xc3c8ca, 0xb9b39c, 0xd6d0c2, 0xc9c1b2, 0x8d8f8c, 0x9a9c98], BOIS: [0x8a5b35, 0x9b7448], HAIE: [0x4f7f45], TOLE: [0x4f7f95, 0x3d7f8c], BASSIN: [0x3fb7cf, 0x4aa9c0] }).flatMap(([k, l]) => l.map(c => [c, MAT[k]])));
    // Teintes adoucies : les couleurs d'origine servaient un rendu en aplats
    const TEINTES = new Map([[0x565c62, 0x5a5c5e], [0x7fa75c, 0x6c8a43], [0x94a06a, 0x788148], [0x8aa866, 0x708a46], [0x74a457, 0x5f8a3c], [0x4f7f45, 0x3f6a30], [0xbdb8ad, 0xb7b1a6], [0x3fb7cf, 0x2ba3bd], [0x4aa9c0, 0x3a8297], [0xf0c05a, 0xe2b663]]);
    let matiere = null;
    function face(s, pts, c) {
      const mt = matiere ?? c.mt ?? 0;
      const [a, b, d] = pts;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      for (let i = 1; i < pts.length - 1; i++) for (const q of [pts[0], pts[i], pts[i + 1]]) { s.p.push(q[0], q[1], q[2]); s.n.push(nx, ny, nz); s.c.push(c.r, c.g, c.b); s.m.push(mt); }
    }
    const foule = root.Foule3D();
    const gene = (y, haut) => y < 1.7 && haut > 0.28 && haut - y > 0.1; // à hauteur de corps : on ne passe pas au travers
    const rects = []; // emprises au sol, pour savoir où poussent les brins d'herbe
    function boite(cx, y, cz, w, h, d, couleur, toit) {
      const s = secteur(cx, cz), c = col(couleur), x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, Y = y + h;
      if (y < 0.7) rects.push({ x0, z0, x1, z1, y: h < 0.7 && Y < 0.75 ? Y : 9, c, herbe: h < 0.7 && c.mt === MAT.HERBE });
      if (gene(y, Y)) foule.rect(x0, x1, z0, z1);
      face(s, [[x0, y, z1], [x1, y, z1], [x1, Y, z1], [x0, Y, z1]], c);
      face(s, [[x1, y, z0], [x0, y, z0], [x0, Y, z0], [x1, Y, z0]], c);
      face(s, [[x1, y, z1], [x1, y, z0], [x1, Y, z0], [x1, Y, z1]], c);
      face(s, [[x0, y, z0], [x0, y, z1], [x0, Y, z1], [x0, Y, z0]], c);
      face(s, [[x0, Y, z1], [x1, Y, z1], [x1, Y, z0], [x0, Y, z0]], toit ? col(toit) : c);
    }
    function banc(cx, y, cz, selonZ, cote) { // assise et dossier en lattes sur deux pieds de fonte ; cote : où se trouve le dossier
      const B = (u, h, v, lu, lh, lv, c) => selonZ ? boite(cx - v * cote, y + h, cz + u, lv, lh, lu, c) : boite(cx + u, y + h, cz - v * cote, lu, lh, lv, c);
      for (const v of [-0.17, -0.02, 0.13]) B(0, 0.43, v, 1.9, 0.04, 0.12, 0x8a5b35);
      for (const h of [0.56, 0.72, 0.88]) B(0, h, 0.25 + (h - 0.56) * 0.12, 1.9, 0.12, 0.035, 0x8a5b35);
      for (const u of [-0.78, 0.78]) { B(u, 0, -0.17, 0.05, 0.43, 0.05, 0x23282a); B(u, 0, 0.2, 0.05, 0.98, 0.05, 0x23282a); B(u, 0.38, 0, 0.05, 0.05, 0.42, 0x23282a); B(u, 0.62, -0.02, 0.05, 0.035, 0.4, 0x23282a); }
    }
    function pignon(cx, y, cz, w, h, d, couleur, mur, selonZ) { // toit à deux pans, faîtage selon x (ou z)
      const s = secteur(cx, cz), c = col(couleur), m = col(mur), Y = y + h;
      const a = (selonZ ? d : w) / 2, b = (selonZ ? w : d) / 2;
      const P = (u, yy, v) => selonZ ? [cx - v, yy, cz + u] : [cx + u, yy, cz + v];
      const e = Math.min(0.2, h * 0.12), avant = matiere; matiere = h > 1 ? MAT.TUILE : avant;
      face(s, [P(-a, y, b), P(a, y, b), P(a, Y, 0), P(-a, Y, 0)], c);
      face(s, [P(a, y, -b), P(-a, y, -b), P(-a, Y, 0), P(a, Y, 0)], c);
      matiere = MAT.LISSE; // épaisseur du toit : gouttières, rives et dessous
      const g = col(0xd9d4c8), o = col(0xb3a58f);
      for (const q of [1, -1]) {
        const t = (l) => q > 0 ? l : l.reverse();
        face(s, t([P(-a, y - e, b * q), P(a, y - e, b * q), P(a, y, b * q), P(-a, y, b * q)]), g);
        face(s, t([P(a, y - e, b * q), P(-a, y - e, b * q), P(-a, Y - e, 0), P(a, Y - e, 0)]), o);
        for (const r of [1, -1]) face(s, q * r > 0 ? [P(a * r, y - e, b * q), P(a * r, Y - e, 0), P(a * r, Y, 0), P(a * r, y, b * q)] : [P(a * r, Y - e, 0), P(a * r, y - e, b * q), P(a * r, y, b * q), P(a * r, Y, 0)], g);
      }
      matiere = avant;
      const r = Math.max(0, a - 0.28); // le pignon est en retrait sous la rive
      face(s, [P(r, y, b), P(r, y, -b), P(r, Y, 0)], m);
      face(s, [P(-r, y, -b), P(-r, y, b), P(-r, Y, 0)], m);
    }
    function tube(cx, y, cz, r0, r1, h, n, couleur) {
      const s = secteur(cx, cz), c = col(couleur), Y = y + h, haut = [];
      if (gene(y, Y)) foule.rond(cx, cz, y < 0.5 ? r0 : Math.max(r0, r1));
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.28318, b = (i + 1) / n * 6.28318;
        const A = [cx + Math.sin(a) * r0, y, cz + Math.cos(a) * r0], B = [cx + Math.sin(b) * r0, y, cz + Math.cos(b) * r0];
        const D = [cx + Math.sin(b) * r1, Y, cz + Math.cos(b) * r1], F = [cx + Math.sin(a) * r1, Y, cz + Math.cos(a) * r1];
        face(s, r1 > 0 ? [A, B, D, F] : [A, B, D], c); haut.push(F);
      }
      if (r1 > 0) face(s, haut, c);
    }
    const solide = (cx, cz, w, d, h, ref) => solides.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y1: h, ref });

    // Fenêtres régulières sur les façades choisies (n, s, e, o)
    function facade(cx, cz, w, d, etages, y0, hEtage, site, o = {}) {
      const lw = o.lw || 1.1, lh = o.lh || 1.4, pas = o.pas || 2.6, cotes = o.cotes || 'nseo';
      for (const cote of cotes) {
        const enX = cote === 'n' || cote === 's', long = enX ? w : d, n = Math.max(1, Math.floor((long - 1) / pas));
        for (let e = 0; e < etages; e++) for (let i = 0; i < n; i++) {
          const u = (i - (n - 1) / 2) * pas;
          if (o.porte === cote && e === 0 && Math.abs(u) < 1.2) continue;
          const y = y0 + e * hEtage + hEtage * 0.52, ec = 0.05;
          vitres.push(enX ? { x: cx + u, y, z: cz + (cote === 's' ? d / 2 + ec : -d / 2 - ec), a: cote === 's' ? 0 : Math.PI, w: lw, h: lh, site }
            : { x: cx + (cote === 'e' ? w / 2 + ec : -w / 2 - ec), y, z: cz + u, a: cote === 'e' ? Math.PI / 2 : -Math.PI / 2, w: lw, h: lh, site });
          if (o.volets != null && enX) for (const g of [-1, 1]) volets.push({ x: cx + u + g * (lw / 2 + 0.36), y, z: cz + (cote === 's' ? d / 2 : -d / 2), h: lh + 0.1, c: o.volets });
        }
      }
    }
    const arbre = (x, z, t = 1, pin = false) => arbres.push({ x, z, t, pin });

    // Sol, mer, relief lointain
    const plan = (w, d, c, x, y, z, mat) => { const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mat || new T.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); scene.add(m); return m; };
    const cote = VX[VX.length - 1] + 10; // trait de côte, juste après la dernière rue
    const geoRelief = R.relief(cote, LARG, PROF), mer = plan(3200, 4600, 0, cote + 1600, -1.6, PROF / 2, R.matMer); R.matMer.uniforms.uCote.value = cote;
    boite((VX[0] + cote) / 2 - 3, -0.1, PROF / 2, cote - VX[0] + 6, 0.1, HZ[8] - HZ[0] + 8, 0x565c62);
    boite(cote - 1, -2.4, PROF / 2, 3, 2.75, 560, 0xb9b3a6);
    solide(cote - 1, PROF / 2, 3, 560, 0.35);

    // Quel pâté de maisons accueille quel lieu : le plus proche de sa position sur le plan
    const pates = [];
    for (let i = 0; i < VX.length - 1; i++) for (let j = 0; j < HZ.length - 1; j++) pates.push({ i, j, cx: (VX[i] + VX[i + 1]) / 2, cz: (HZ[j] + HZ[j + 1]) / 2, q: i < 3 ? 2 : i < 7 ? 1 : 0, lieu: null });
    for (const l of E.LIEUX) {
      let best = null, bd = 1e9;
      for (const p of pates) { if (p.lieu || (l.nom === 'Port' && p.i !== VX.length - 2)) continue; const d = Math.hypot(p.cx - l.x * LARG, p.cz - l.y * PROF); if (d < bd) { bd = d; best = p; } }
      best.lieu = l.nom;
    }

    // Un « site » est un endroit où l'on entre : portail sur le trottoir, porte, zone extérieure
    function site(o) { o.x = o.x ?? o.gx; o.gz = HZ[o.r] + o.s * PAS; return o; }

    const VOLETS = [0x5d7f8c, 0x6f8a6a, 0x8c4a3e, 0xe6e1d4, 0x4a5a66, 0x9c7a4e];
    const MURS = [[0xc98f6b, 0xb9694c, 0xd3b592, 0xc0a489], [0xe9dcc3, 0xdfc49c, 0xd6d7ca, 0xe3bfa4, 0xcbd3d4, 0xd9a988], [0xf1ece0, 0xe9ddca, 0xe0e3e1]];
    const TOITS = [[0x96523c, 0x7a5f55], [0x59626a, 0xa65a40, 0x86503d], [0x4a535b, 0xb0674c]];

    const lucarnes = [];
    function balcon(x, y, z, w, d, f) { // dalle et garde-corps à barreaux
      matiere = MAT.LISSE; boite(x, y - 0.12, z + f * d / 2, w, 0.13, d, 0xd8d2c6); const fer = 0x23282c;
      boite(x, y + 0.9, z + f * d, w, 0.05, 0.05, fer); for (const s of [-1, 1]) boite(x + s * w / 2, y + 0.9, z + f * d / 2, 0.05, 0.05, d, fer);
      for (let i = 0; i <= 8; i++) boite(x - w / 2 + i * w / 8, y, z + f * d, 0.03, 0.9, 0.03, fer); matiere = null;
    }
    function maison(p, cx, larg, sud, k) {
      const x0z = HZ[p.j] + TROTTOIR, x1z = HZ[p.j + 1] - TROTTOIR, f = sud ? 1 : -1, bord = sud ? x1z : x0z;
      const h1 = hash(k * 131 + 7), h2 = hash(k * 77 + 3), h3 = hash(k * 19 + 11);
      const mur = MURS[p.q][Math.floor(h1 * MURS[p.q].length)], toit = TOITS[p.q][Math.floor(h2 * TOITS[p.q].length)];
      const lot = site({ type: 'maison', id: lots.length, q: p.q, r: sud ? p.j + 1 : p.j, s: sud ? -1 : 1, gx: cx, cap: 1, charge: 0 });
      let w, d, h, recul;
      if (p.q === 0 && larg > 25) { // immeuble des Docks
        w = larg - 4; d = 9; recul = 5.5; const et = 4 + Math.floor(h3 * 3); h = et * 2.8 + 0.6; lot.cap = et * 2;
        const cz = bord - f * (recul + d / 2);
        boite(cx, 0.15, cz, w, h, d, mur, 0x77716b); boite(cx, h + 0.15, cz, w + 0.4, 0.5, d + 0.4, 0xe4dccf);
        for (let e = 1; e < et; e++) for (const u of [-w / 4, w / 4]) boite(cx + u, e * 2.8 + 0.3, cz + f * (d / 2 + 0.55), 5, 0.14, 1.1, 0xcfc8ba), boite(cx + u, e * 2.8 + 0.42, cz + f * (d / 2 + 1.06), 5, 0.85, 0.06, h1 < 0.5 ? 0x5e8b93 : 0xc58a55);
        boite(cx, 0.15, cz, w + 0.1, 0.5, d + 0.1, 0x8f897d);
        facade(cx, cz, w, d, et, 0.5, 2.8, lot, { pas: 3, porte: sud ? 's' : 'n', cotes: 'ns' });
        lot.cz = cz;
      } else if (p.q === 0) { // petite maison ouvrière
        w = larg - 2.5; d = 7.5; recul = 5; h = 3.2 + (h3 < 0.5 ? 2.6 : 0);
        const cz = bord - f * (recul + d / 2);
        boite(cx, 0.15, cz, w, h, d, mur); pignon(cx, h + 0.15, cz, w + 0.6, 2.2, d + 0.8, toit, mur);
        boite(cx + w * 0.3, h + 0.8, cz, 0.7, 2.1, 0.7, 0x8c5a48);
        facade(cx, cz, w, d, h > 4 ? 2 : 1, 0.3, 2.8, lot, { pas: 3.2, porte: sud ? 's' : 'n', cotes: 'ns', volets: h2 < 0.7 ? VOLETS[k % 6] : null });
        lot.cz = cz; lot.cap = 2;
      } else if (p.q === 1) { // maison de ville du Centre
        w = larg - 0.3; d = 9.5; recul = 3.6; const et = 2 + Math.floor(h3 * 2.6); h = et * 3 + 0.4; lot.cap = et;
        const cz = bord - f * (recul + d / 2);
        boite(cx, 0.15, cz, w, h, d, mur); pignon(cx, h + 0.15, cz, w, 2.8, d + 0.6, toit, mur);
        boite(cx, 3.1, cz, w + 0.1, 0.18, d + 0.2, 0xe8e1d2); boite(cx, h - 0.12, cz, w + 0.1, 0.27, d + 0.35, 0xe8e1d2); boite(cx, 0.15, cz, w + 0.06, 0.62, d + 0.12, 0xa8a092);
        for (const u of (h3 < 0.6 ? [-w / 4, w / 4] : [0])) { const lz = cz + f * d * 0.3; boite(cx + u, h + 0.5, lz, 1.5, 1.35, 1.9, mur); pignon(cx + u, h + 1.85, lz, 1.9, 0.6, 2.3, toit, mur, true); lucarnes.push({ x: cx + u, y: h + 1.2, z: lz + f * 0.96, a: f > 0 ? 0 : Math.PI, w: 0.85, h: 0.95, site: lot }); }
        if (et > 2 || h1 > 0.6) for (const j of new Set([0, Math.floor((w - 1) / 3) - 1])) balcon(cx + (j - (Math.floor((w - 1) / 3) - 1) / 2) * 3, 3.32, cz + f * d / 2, 1.9, 0.75, f);
        boite(cx + w * 0.33, h + 1.4, cz + 1, 0.8, 2.2, 0.8, 0x9b6650);
        facade(cx, cz, w, d, et, 0.4, 3, lot, { pas: 3, lh: 1.6, porte: sud ? 's' : 'n', cotes: 'ns', volets: h2 < 0.75 ? VOLETS[(k * 5 + 1) % 6] : null });
        lot.cz = cz;
      } else { // villa des Hauts
        w = Math.min(13, larg - 6); d = 8; recul = 6; h = 5.8;
        const cz = bord - f * (recul + d / 2), aile = h1 < 0.5 ? 1 : -1;
        boite(cx, 0.15, cz, w, h, d, mur);
        if (h2 < 0.45) { boite(cx, h + 0.15, cz, w + 1.2, 0.4, d + 1.2, 0x4a545c); boite(cx + aile * 2, h + 0.5, cz, w * 0.5, 2.3, d * 0.7, mur, 0x4a545c); }
        else pignon(cx, h + 0.15, cz, w + 1, 2.8, d + 1.2, toit, mur);
        boite(cx + aile * (w / 2 + 1.8), 0.15, cz, 3.6, 3, 6.5, mur, 0x5b6670);
        facade(cx, cz, w, d, 2, 0.3, 2.9, lot, { pas: 3, lw: 1.7, lh: 1.7, porte: sud ? 's' : 'n' });
        const px = cx - aile * (w / 2 + 2.6); // piscine et haie
        boite(px, 0.16, cz, 3.4, 0.12, 6.4, 0xe9e2d2); boite(px, 0.2, cz, 2.6, 0.12, 5.6, 0x3fb7cf);
        for (const c of [-1, 1]) boite(cx + c * (larg / 2 - 0.5), 0.15, bord - f * 8, 0.8, 1.3, 15, 0x4f7f45);
        lot.cz = cz; lot.cap = 1;
      }
      lot.cx = cx; lot.h = h;
      const devant = lot.cz + f * d / 2;
      lot.dx = cx; lot.dz = devant + f * 0.5;
      boite(cx, 0.15, devant + f * 0.06, 1.2, 2.3, 0.14, [0x2f5d6b, 0x7a2f3a, 0x3d5a3a, 0x5b4636][Math.floor(h3 * 4)]); // porte
      boite(cx, 0.15, (devant + bord) / 2, 1.5, 0.04, Math.abs(bord - devant), 0xc9c1b2);                            // allée
      const za = devant + f * 0.8, zb = bord - f * 0.5;
      lot.zone = { x0: cx - w / 2 + 0.6, x1: cx + w / 2 - 0.6, z0: Math.min(za, zb), z1: Math.max(za, zb) };
      if (h2 > 0.35) arbre(cx + (h1 < 0.5 ? -1 : 1) * (larg / 2 - 1.6), bord - f * (recul + d + 2.6), 0.75 + h3 * 0.5, h1 > 0.85);
      for (let i = 0; i < (p.q === 2 ? 5 : p.q === 1 ? 2 : 1); i++) { const a = hash(k * 41 + i * 7), b = hash(k * 43 + i * 11); buissons.push({ x: cx + (a < 0.5 ? -1 : 1) * (larg / 2 - 0.9 - b * 1.2), z: bord - f * (1.2 + hash(k * 47 + i) * (recul + d * 0.2)), t: 0.7 + b * 0.8 }); }
      if (h1 > 0.3) for (const c of [-1, 1]) { // massifs au pied de la façade
        const mx = cx + c * (w / 4 + 0.5), mz = devant + f * 0.32; boite(mx, 0.15, mz, w / 2 - 2.2, 0.3, 0.5, 0x4f7f45);
        for (let n = -1; n <= 1; n++) boite(mx + n * (w / 8 - 0.3), 0.42, mz, 0.34, 0.2, 0.34, [0xe8577a, 0xf2c84b, 0xffffff, 0xb46bd1][Math.floor(hash(k * 7 + n + c * 3) * 4)]);
      }
      if (p.q !== 0 || larg < 25) boite(cx + larg * 0.18, 0.15, bord - f * 0.35, 0.3, 1.05, 0.3, [0xc9452f, 0x2f5d6b, 0xe0b23c][k % 3]); // boîte aux lettres
      solide(cx, lot.cz, w, d, h + 2, lot);
      lots.push(lot);
    }

    function voiture(x, z, a, k) { voitures.push({ x, z, a, c: [0xd8dde0, 0x2f3a42, 0xb8332f, 0x2d6ea3, 0xe0b23c, 0x6d8f7a][Math.floor(hash(k * 53 + 5) * 6)] }); }

    // ---------- Lieux ----------
    // Tous ouvrent au sud, avec un parvis où l'on peut voir les gens.
    function batir(p) {
      const n = p.lieu, cx = p.cx, W = VX[p.i + 1] - VX[p.i] - 2 * TROTTOIR, z0 = HZ[p.j] + TROTTOIR, z1 = HZ[p.j + 1] - TROTTOIR;
      const L = lieux[n] = site({ type: 'lieu', nom: n, r: p.j + 1, s: -1, gx: cx, cx, dehors: 0.3 });
      let d = 19, cz = z0 + 1.5 + d / 2, w = W - 3, h = 8;
      const parvis = c => boite(cx, 0.15, (cz + d / 2 + z1) / 2, W, 0.03, z1 - cz - d / 2, c);
      if (n === 'Parc') {
        d = 0; h = 1; cz = (z0 + z1) / 2;
        boite(cx, 0.15, cz, 2.4, 0.04, z1 - z0, 0xd9c79c); boite(cx, 0.15, cz, W, 0.04, 2.4, 0xd9c79c);
        tube(cx - W * 0.27, 0.15, z0 + 9, 6.2, 6.2, 0.12, 14, 0xd8cfb8); tube(cx - W * 0.27, 0.2, z0 + 9, 5.5, 5.5, 0.12, 14, 0x4aa9c0);
        tube(cx + W * 0.28, 0.15, z0 + 9, 3.6, 3.6, 0.5, 8, 0xe9e2d2); for (let i = 0; i < 8; i++) tube(cx + W * 0.28 + Math.sin(i * 0.785) * 3.2, 0.6, z0 + 9 + Math.cos(i * 0.785) * 3.2, 0.12, 0.12, 2.8, 5, 0xffffff);
        tube(cx + W * 0.28, 3.4, z0 + 9, 4.3, 0, 2, 8, 0x2f7a6d);
        for (const [u, v] of [[-0.43, 0.1], [-0.12, 0.08], [0.1, 0.1], [0.44, 0.12], [-0.44, 0.92], [-0.2, 0.9], [0.22, 0.92], [0.43, 0.88], [-0.42, 0.55], [0.44, 0.6]]) arbre(cx + u * W, z0 + v * (z1 - z0), 1.1 + hash(u * 991 | 0) * 0.5);
        for (const u of [-9, -4, 4, 9]) banc(cx + u, 0.15, cz + 2.2, 0, 1);
        { const jx = cx + W * 0.24, jz = cz + 6; boite(jx, 0.15, jz, 11, 0.04, 6.5, 0xe6cf98); // aire de jeux
          for (const s of [-1.6, 1.6]) { boite(jx - 3 + s, 0.15, jz, 0.12, 2.3, 0.12, 0xc9452f); } boite(jx - 3, 2.4, jz, 3.4, 0.12, 0.12, 0xc9452f); for (const s of [-0.7, 0.7]) { boite(jx - 3 + s, 0.65, jz, 0.55, 0.07, 0.3, 0x2f3a42); boite(jx - 3 + s, 0.7, jz, 0.04, 1.7, 0.04, 0xcccccc); }
          boite(jx + 3, 0.15, jz - 1.4, 1.1, 1.8, 1.1, 0x2d6ea3); for (let n = 0; n < 5; n++) boite(jx + 3, 0.15, jz - 0.6 + n * 0.5, 0.9, 1.6 - n * 0.33, 0.5, 0xf2c84b); }
        L.dx = cx; L.dz = z1 - 3; L.zone = { x0: cx - W * 0.4, x1: cx + W * 0.4, z0: cz + 3, z1: z1 - 2 }; L.dehors = 1;
      } else {
        L.dehors = { 'École': 0.8, 'Université': 0.6, 'Port': 0.7 }[n] ?? 0.3;
        if (n === 'Usine Delmas') {
          h = 8; parvis(0x8d8f8c); boite(cx, 0.15, cz, w, h, d, 0xa7553f);
          for (let i = 0; i < 4; i++) { const x = cx - w / 2 + (i + 0.5) * w / 4; pignon(x, h + 0.15, cz, w / 4, 2.6, d, 0x5e6b73, 0xa7553f, true); }
          for (const u of [-0.32, -0.18]) { tube(cx + u * w, 0.15, z0 + 4, 1.5, 1, 25, 9, 0xb8664c); tube(cx + u * w, 22, z0 + 4, 1.2, 1.15, 1.4, 9, 0xf0ebe2); }
          facade(cx, cz, w, d, 1, 1.5, 5, L, { pas: 4.4, lw: 3, lh: 2.6, porte: 's' });
          fumees.push([cx - 0.32 * w, 26, z0 + 4], [cx - 0.18 * w, 26, z0 + 4]);
        } else if (n === 'Entrepôt Nord') {
          h = 9; parvis(0x8d8f8c); boite(cx, 0.15, cz, w, h, d, 0x4f7f95, 0xb8c2c6); boite(cx, h - 1.6, cz, w + 0.2, 1, d + 0.2, 0xf2efe6);
          for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * 7.4; if (i !== 2) boite(x, 0.15, cz + d / 2 + 0.05, 4.6, 4.4, 0.2, 0xdfe4e6); }
          boite(cx - 14.8, 1.1, cz + d / 2 + 5, 2.6, 3, 8, 0xf5f2ea); boite(cx - 14.8, 0.6, cz + d / 2 + 10.2, 2.5, 2.6, 2, 0xc9452f);
          boite(cx - 14.8, 0.35, cz + d / 2 + 6, 2.2, 0.8, 9, 0x2b2f33);
        } else if (n === 'Port') {
          h = 6.5; w = 20; parvis(0x9a9c98); const px = cx - 11; boite(px, 0.15, cz, w, h, d, 0x3d7f8c); pignon(px, h + 0.15, cz, w + 1, 2.6, d + 1, 0xdfe4e6, 0x3d7f8c);
          facade(px, cz, w, d, 1, 1, 4.4, L, { pas: 4, lw: 2.4, porte: 's' });
          const teintes = [0xc9452f, 0x2d6ea3, 0xe0b23c, 0x4c8a5b, 0xd98a45];
          for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) for (let e = 0; e <= Math.floor(hash(i * 7 + j * 31) * 3); e++) matiere = MAT.TOLE, boite(cx + 7 + i * 5, 0.15 + e * 2.6, z0 + 3 + j * 4.4, 2.5 * 1.7, 2.5, 3.6, teintes[Math.floor(hash(i * 5 + j * 11 + e * 3) * 5)]), matiere = null;
          solide(cx + 12, z0 + 9.6, 15, 18, 5);
          for (const gz of [cz - 22, cz + 24]) { // grues portuaires, de l'autre côté du quai
            const gx = cote + 1; for (const u of [-3.4, 3.4]) boite(gx, 0.2, gz + u, 1, 17, 1, 0xe0702f);
            boite(gx, 17, gz, 2, 1.6, 8.6, 0xe0702f); boite(gx + 9, 18.6, gz, 34, 1.4, 1.8, 0xe0702f); boite(gx - 4, 20, gz, 5, 2.6, 3, 0xf2efe6); boite(gx + 19, 10, gz, 0.15, 8.6, 0.15, 0x2b2f33); boite(gx + 19, 7.6, gz, 4.2, 2.5, 2.5, 0x2d6ea3);
          }
          const bx = cote + 21; // cargo
          boite(bx, -2, cz, 13, 5, 74, 0x243b4a); boite(bx, 3, cz, 13.2, 0.7, 74.2, 0xc9452f); boite(bx, 3.7, cz + 30, 11, 9, 9, 0xf5f2ea); tube(bx, 12.7, cz + 31, 1.6, 1.3, 4, 8, 0xc9452f); facade(bx, cz + 30, 11, 9, 2, 5, 3.6, L, { pas: 2.2, lw: 1.3, lh: 1.1 });
          for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) for (let e = 0; e < 1 + Math.floor(hash(i * 3 + j * 17) * 3); e++) matiere = MAT.TOLE, boite(bx - 3.6 + j * 3.6, 3.7 + e * 2.5, cz + 20 - i * 6, 3.3, 2.4, 5.6, teintes[Math.floor(hash(i * 13 + j * 5 + e) * 5)]), matiere = null;
          L.gx = px; L.x = px; L.cx = px;
        } else if (n === 'Supermarché') {
          h = 6; d = 16; cz = z0 + 1 + d / 2; parvis(0x5d6368); boite(cx, 0.15, cz, w, h, d, 0xf2efe6, 0xa9b0b2); boite(cx, 4.4, cz + 0.2, w + 0.3, 1.9, d + 0.2, 0xd23c3a);
          for (let i = -4; i <= 4; i++) if (i && Math.abs(i) < 8) vitres.push({ x: cx + i * 4, y: 2.2, z: cz + d / 2 + 0.06, a: 0, w: 3.4, h: 3.2, site: L });
          for (let i = 0; i < 9; i++) { if (Math.abs(i - 4) < 1) continue; const x = cx + (i - 4) * 4.2; boite(x + 2.1, 0.18, z1 - 4, 0.14, 0.03, 4.8, 0xffffff); if (hash(i * 71) < 0.7) voiture(x, z1 - 4, 0, i + 900); }
        } else if (n === 'Commerces') {
          h = 6.4; d = 12; cz = z0 + 5 + d / 2; parvis(0xd2c4ab); const t = [0xe8a33d, 0x3f8f9e, 0xc84f5e, 0x5d8a55, 0x7a5a96], m = w / 5;
          for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * m; const hh = 5.4 + (i % 2) * 1.6; boite(x, 0.15, cz, m - 0.15, hh, d, [0xf0e3c8, 0xe5cdb4, 0xf3efe4][i % 3]); boite(x, 2.7, cz + d / 2 + 0.8, m - 0.7, 0.3, 1.7, t[i]); boite(x, 3.3, cz + d / 2 + 0.1, m - 1, 0.8, 0.2, t[i]); if (i !== 2) vitres.push({ x, y: 1.6, z: cz + d / 2 + 0.06, a: 0, w: m - 2, h: 2, site: L }); }
          for (const [u, c] of [[-17, 0x3f8f9e], [-5.2, 0xe8a33d], [5.2, 0xc84f5e], [17, 0x5d8a55]]) { // étals du marché
            boite(cx + u, 0.15, z1 - 9.5, 3, 0.9, 1.5, 0x9b7448); for (const s of [-1.4, 1.4]) tube(cx + u + s, 0.15, z1 - 8.7, 0.05, 0.05, 2.3, 4, 0xffffff); pignon(cx + u, 2.4, z1 - 9.3, 3.4, 0.6, 2.4, c, 0xffffff);
            for (let i = 0; i < 4; i++) boite(cx + u - 1.05 + i * 0.7, 1.05, z1 - 9.5, 0.55, 0.22, 1.1, [0xd23c3a, 0xf2c84b, 0x6ea84a, 0xe88a35][i]);
          }
          for (const u of [-14, -9, 9, 14]) { tube(cx + u, 0.15, z1 - 4, 0.08, 0.08, 2.3, 5, 0x6d5a45); tube(cx + u, 2.2, z1 - 4, 1.7, 0, 0.8, 8, u % 2 ? 0xc84f5e : 0xe8a33d); tube(cx + u, 0.75, z1 - 4, 0.7, 0.7, 0.08, 8, 0xffffff); }
        } else if (n === 'Hôpital') {
          h = 19; d = 13; cz = z0 + 4 + d / 2; parvis(0xc9cdca); boite(cx, 0.15, cz, w * 0.72, h, d, 0xf6f7f4, 0xb9c1c4); boite(cx, 0.15, cz + 3, w, 6.4, d, 0xe6ebe9, 0xb9c1c4);
          facade(cx, cz, w * 0.72, d, 4, 6.6, 3.1, L, { pas: 2.8, lw: 1.8 }); facade(cx, cz + 3, w, d, 2, 0.4, 3.1, L, { pas: 3.2, lw: 2, cotes: 'seo', porte: 's' });
          boite(cx, 14.6, cz + d / 2 + 0.2, 1.2, 4, 0.3, 0xd62f3a); boite(cx, 16, cz + d / 2 + 0.2, 4, 1.2, 0.3, 0xd62f3a); boite(cx, 3, cz + d / 2 + 4.6, 7, 0.4, 3.4, 0xd62f3a);
          d = 19;
        } else if (n === 'Mairie') {
          h = 9.5; d = 13; cz = z0 + 4 + d / 2; parvis(0xd8ccb4); boite(cx, 0.15, cz, w * 0.86, h, d, 0xf3e6ca); pignon(cx, h + 0.15, cz, w * 0.86 + 1, 3.4, d + 1, 0x4d5c68, 0xf3e6ca);
          boite(cx, 0.15, cz + 1.5, 10, h + 2, d, 0xfbf3df); pignon(cx, h + 2.15, cz + 1.5, 10.6, 2.6, d + 0.6, 0x4d5c68, 0xfbf3df, true);
          for (const u of [-4, -2, 2, 4]) tube(cx + u, 0.15, cz + d / 2 + 2.3, 0.42, 0.36, 7.2, 8, 0xffffff); boite(cx, 7.3, cz + d / 2 + 2, 10, 0.8, 1.6, 0xffffff);
          boite(cx, h + 2, cz - 1, 3.6, 7.5, 3.6, 0xfbf3df); tube(cx, h + 9.5, cz - 1, 2.9, 0, 4.6, 4, 0x4d5c68);
          tube(cx, h + 14, cz - 1, 0.07, 0.07, 3.6, 5, 0xdddddd); boite(cx + 0.5, h + 16.2, cz - 1, 0.7, 1.3, 0.06, 0x244f9e); boite(cx + 1.2, h + 16.2, cz - 1, 0.7, 1.3, 0.06, 0xffffff); boite(cx + 1.9, h + 16.2, cz - 1, 0.7, 1.3, 0.06, 0xd62f3a);
          vitres.push({ x: cx, y: h + 7, z: cz + 0.86, a: 0, w: 2, h: 2, site: L, tjs: 1 });
          for (const u of [-1, 1]) facade(cx + u * 11.3, cz, 11, d, 2, 0.6, 4.4, L, { pas: 3, lh: 2.2, cotes: 'ns' });
          d = 17;
        } else if (n === 'Bureaux Horizon') {
          h = 40; d = 15; cz = z0 + 3 + d / 2; parvis(0xc3c8ca);
          boite(cx - 8, 0.15, cz, 15, h, d, 0x3c6478, 0x8fa1a9); boite(cx + 9.5, 0.15, cz, 13, h * 0.6, d - 2, 0x527f92, 0x8fa1a9); boite(cx, 0.15, cz + 1, w, 4.6, d, 0xd7dee0);
          for (let e = 1; e < 12; e++) boite(cx - 8, e * 3.3 + 0.6, cz, 15.2, 0.3, d + 0.2, 0xdfe8ea);
          facade(cx - 8, cz, 15, d, 10, 5, 3.3, L, { pas: 2.4, lw: 2.1, lh: 2.3 }); facade(cx + 9.5, cz, 13, d - 2, 5, 5, 3.4, L, { pas: 2.4, lw: 2.1, lh: 2.2 });
          solide(cx - 8, cz, 15, d, h, L); h = 24;
        } else if (n === 'Cabinet Laurent') {
          h = 7.6; w = 20; d = 11; cz = z0 + 7 + d / 2; parvis(0xb9b39c); boite(cx, 0.15, cz, w, h, d, 0xe7dfd0); boite(cx, h, cz, w + 1, 0.6, d + 1, 0x37424a); boite(cx, 0.15, cz + d / 2 + 0.3, 5, 3.6, 0.6, 0x37424a);
          facade(cx, cz, w, d, 2, 0.4, 3.7, L, { pas: 3, lw: 1.5, lh: 2.2, porte: 's' });
          for (const u of [-16, 16]) { arbre(cx + u, z0 + 8, 1.2); arbre(cx + u, z1 - 6, 1); }
        } else if (n === 'Banque') {
          h = 9; w = 26; d = 13; cz = z0 + 4 + d / 2; parvis(0xd6d0c2); boite(cx, 0.15, cz, w, h, d, 0xe9e2d0); boite(cx, 0.15, cz + d / 2 + 2, w - 4, 0.6, 4, 0xd0c8b6);
          for (let i = 0; i < 6; i++) if (i) tube(cx - 12.5 + i * 4.2, 0.6, cz + d / 2 + 2.6, 0.55, 0.46, 7.6, 9, 0xfaf5e8); boite(cx, 8.2, cz + 2, w - 2, 1, d, 0xfaf5e8); pignon(cx, 9.2, cz + 2, w - 2, 3, d, 0x77858a, 0xf3ecd9, true);
          facade(cx, cz, w, d, 2, 0.6, 4, L, { pas: 4, lh: 2.2, cotes: 'neo' }); d = 18;
        } else if (n === 'École') {
          h = 6.8; d = 10; cz = z0 + 1.5 + d / 2; parvis(0xb98a68); boite(cx, 0.15, cz, w, h, d, 0xf0c05a); pignon(cx, h + 0.15, cz, w + 0.8, 2.4, d + 0.8, 0xb5533c, 0xf0c05a);
          const ax = cx + w / 2 - 3.5; boite(ax, 0.15, cz + d / 2 + 5, 7, 4, 10, 0x4f9bb0, 0xe4dccf); solide(ax, cz + d / 2 + 5, 7, 10, 4, L);
          facade(cx, cz, w, d, 2, 0.4, 3.2, L, { pas: 3, lw: 1.9, porte: 's', cotes: 'ns' });
          boite(cx - 13, 0.18, z1 - 7, 0.12, 0.03, 9, 0xffffff); boite(cx - 5, 0.18, z1 - 7, 0.12, 0.03, 9, 0xffffff); boite(cx - 9, 0.18, z1 - 7, 8, 0.03, 0.12, 0xffffff);
          for (const u of [-13, -5]) { tube(cx + u, 0.15, z1 - 7, 0.09, 0.09, 3, 5, 0xdddddd); boite(cx + u, 2.8, z1 - 7, 0.15, 1, 1.5, 0xffffff); }
        } else if (n === 'Université') {
          h = 10; d = 13; cz = z0 + 2 + d / 2; boite(cx, 0.15, cz, w, h, d, 0xb5674c); pignon(cx, h + 0.15, cz, w + 0.8, 3, d + 0.8, 0x4f5c63, 0xb5674c);
          boite(cx, 0.15, cz + 1.4, 11, h + 2.4, d, 0xf3e6ca); tube(cx, h + 2.5, cz + 1, 4, 4, 3.4, 12, 0xfaf5e8); tube(cx, h + 5.9, cz + 1, 4.4, 1, 3.6, 12, 0x4d8a7d); tube(cx, h + 9.4, cz + 1, 0.8, 0, 2.4, 8, 0xe0b23c);
          for (const u of [-1, 1]) facade(cx + u * 14.2, cz, 15, d, 3, 0.4, 3.1, L, { pas: 2.6, cotes: 'ns' });
          boite(cx, 0.15, (cz + d / 2 + z1) / 2, 4, 0.04, z1 - cz - d / 2, 0xd9c79c); for (const u of [-17, -10, 10, 17]) arbre(cx + u, z1 - 4, 1);
          d = 16;
        }
        const devant = cz + d / 2;
        L.dx = L.gx; L.dz = devant + 0.6;
        const lz = n === 'École' ? [cx - w / 2 + 2, cx + w / 2 - 9] : [L.gx - Math.min(w, 34) / 2 + 2, L.gx + Math.min(w, 34) / 2 - 2];
        L.zone = { x0: lz[0], x1: lz[1], z0: Math.min(devant + 1.2, z1 - 3), z1: z1 - 1 };
        boite(L.gx, 0.15, devant + 0.1, 2.4, 2.7, 0.2, 0x2c3a42);
        solide(L.gx, cz, w, d, h + 1, L);
      }
      L.cz = cz; L.h = h;
      if (n === 'Bureaux Horizon') L.haut = 45;
      if (n === 'Usine Delmas') L.haut = 30;
      if (n === 'Mairie') L.haut = 30;
    }
    const fumees = [];

    // ---------- Pâtés de maisons ----------
    let k = 0;
    for (const p of pates) {
      const x0 = VX[p.i], x1 = VX[p.i + 1], z0 = HZ[p.j], z1 = HZ[p.j + 1], W = x1 - x0, D = z1 - z0, e = TROTTOIR - CHAUSSEE;
      const gris = 0xbdb8ad;
      boite(p.cx, 0, z0 + CHAUSSEE + e / 2, W - 2 * CHAUSSEE, 0.15, e, gris); boite(p.cx, 0, z1 - CHAUSSEE - e / 2, W - 2 * CHAUSSEE, 0.15, e, gris);
      boite(x0 + CHAUSSEE + e / 2, 0, p.cz, e, 0.15, D - 2 * TROTTOIR, gris); boite(x1 - CHAUSSEE - e / 2, 0, p.cz, e, 0.15, D - 2 * TROTTOIR, gris);
      boite(p.cx, 0, p.cz, W - 2 * TROTTOIR, 0.15, D - 2 * TROTTOIR, p.lieu ? 0x7fa75c : [0x94a06a, 0x8aa866, 0x74a457][p.q]);
      if (p.lieu) batir(p);
      else {
        const immeuble = p.q === 0 && hash(p.i * 17 + p.j * 5 + 1) < 0.5, n = p.q === 2 ? 2 : immeuble ? 1 : 3, larg = (W - 2 * TROTTOIR) / n;
        for (const sud of [true, false]) for (let i = 0; i < n; i++) maison(p, x0 + TROTTOIR + (i + 0.5) * larg, larg, sud, ++k);
      }
      for (const [x, z] of [[x0 + 4.7, z0 + 4.7], [p.cx, z1 - 4.4], [x1 - 4.7, z0 + 16]]) lampes.push([x, z]);
      for (let i = 0; i < 3; i++) if (hash(p.i * 91 + p.j * 37 + i * 3) < 0.5) voiture(x0 + 13 + i * 11, z1 - 2.9, Math.PI / 2, k * 5 + i);
    }
    for (const x of [VX[3], VX[7]]) for (let j = 0; j < HZ.length - 1; j++) for (const u of [0.3, 0.5, 0.7]) for (const c of [-1, 1]) arbre(x + c * 6.5, lerp(HZ[j], HZ[j + 1], u), 0.72, false); // avenues plantées
    for (let j = 0; j < HZ.length - 1; j++) { const z = lerp(HZ[j], HZ[j + 1], 0.5), x = cote - 2.4; if (z > 235 && z < 305) continue; banc(x, 0, z, 1, 1); } // bancs face à la mer
    // Marquage : axes et passages piétons
    for (const z of HZ) for (let i = 0; i < VX.length - 1; i++) for (let x = VX[i] + 10; x < VX[i + 1] - 8; x += 6) boite(x, 0, z, 2.6, 0.03, 0.16, 0xe8e6dc);
    for (const x of VX) for (let j = 0; j < HZ.length - 1; j++) for (let z = HZ[j] + 10; z < HZ[j + 1] - 8; z += 6) boite(x, 0, z, 0.16, 0.03, 2.6, 0xe8e6dc);
    for (const x of VX) for (const z of HZ) for (let i = -3; i <= 3; i++) for (const c of [-1, 1]) {
      if (z + c * 5.3 > HZ[0] - 4 && z + c * 5.3 < HZ[8] + 4) boite(x + i * 1.1, 0, z + c * 5.3, 0.55, 0.03, 2, 0xf2f0e8);
      if (x + c * 5.3 > VX[0] - 4 && x + c * 5.3 < VX[11] + 4) boite(x + c * 5.3, 0, z + i * 1.1, 2, 0.03, 0.55, 0xf2f0e8);
    }
    // Trottoirs extérieurs, campagne, collines
    for (const z of [HZ[0] - 5.3, HZ[8] + 5.3]) boite((VX[0] + VX[11]) / 2, 0, z, VX[11] - VX[0] + 13.2, 0.15, 2.6, 0xbdb8ad);
    boite(VX[0] - 5.3, 0, PROF / 2, 2.6, 0.15, HZ[8] - HZ[0] + 8, 0xbdb8ad); boite(VX[11] + 5.3, 0, PROF / 2, 2.6, 0.15, HZ[8] - HZ[0] + 8, 0xbdb8ad);
    for (let i = 0; i < 330; i++) {
      const a = hash(i * 3 + 1), b = hash(i * 7 + 2), c = hash(i * 11 + 5);
      const [x, z] = i % 3 === 0 ? [-10 - a * 150, b * 520 - 40] : [a * 720 - 90, i % 3 === 1 ? 10 - b * 140 : PROF - 8 + b * 140];
      if (x < cote - 8) arbre(x, z, 1 + c * 0.9, c > 0.5);
    }
    for (const x of [VX[0] + 60, VX[4] + 20, VX[7] + 10]) for (const c of [-1, 1]) arbre(x, (c < 0 ? HZ[0] : HZ[8]) + c * 11, 1.3);
    for (let j = 0; j < 8; j++) for (const u of [0.22, 0.78]) { const z = lerp(HZ[j], HZ[j + 1], u); if (z > 232 && z < 308) continue; palmiers.push({ x: cote - 3.6, z, t: 0.9 + hash(j * 9 + u * 5) * 0.35 }); } // promenade du front de mer
    const matVille = R.matiere(new T.MeshLambertMaterial({ vertexColors: true }), { ville: true });
    { const blanc = new Float32Array(geoRelief.attributes.position.count * 3).fill(1); geoRelief.setAttribute('color', new T.BufferAttribute(blanc, 3)); const m = new T.Mesh(geoRelief, matVille); m.receiveShadow = true; scene.add(m); }
    R.photos(); const brins = R.pelouse(rects, -25, -15, 690, 470, mobile); rects.length = 0; scene.add(brins); R.sol(-40, -20, 730, 480, solides.filter(s => s.y1 > 2), arbres.concat(palmiers.map(p => ({ ...p, t: 0.6 }))), lampes);
    vitres.push(...lucarnes);
    for (const s of secteurs.values()) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(s.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(s.c, 3)); g.setAttribute('mat', new T.Float32BufferAttribute(s.m, 1));
      const m = new T.Mesh(g, matVille); m.castShadow = m.receiveShadow = true; scene.add(m);
    }
    secteurs.clear();

    // ---------- Ce que les passants contournent, en plus des murs et du mobilier ----------
    for (const a of arbres) foule.rond(a.x, a.z, a.pin ? 1.15 * a.t : 0.27 * a.t); for (const a of palmiers) foule.rond(a.x, a.z, 0.26 * a.t);
    for (const b of buissons) foule.rond(b.x, b.z, 0.75 * b.t); for (const [x, z] of lampes) foule.rond(x, z, 0.17);
    for (const v of voitures) { const c = Math.abs(Math.cos(v.a)) > 0.7; foule.rect(v.x - (c ? 0.95 : 2.15), v.x + (c ? 0.95 : 2.15), v.z - (c ? 2.15 : 0.95), v.z + (c ? 2.15 : 0.95)); }
    for (const l of [...lots, ...Object.values(lieux)]) l.ote = foule.degager(l.dx, l.dz, 0.3) + foule.degager(l.gx, l.gz, 0.3);

    // ---------- Voiliers ----------
    const voiliers = [[cote + 90, 90], [cote + 150, 330], [cote + 70, 420], [cote + 210, 190]].map(([x, z], i) => {
      const g = new T.Group(), m = (geo, c, px, py, pz) => { const o = new T.Mesh(geo, new T.MeshLambertMaterial({ color: c, side: T.DoubleSide, flatShading: true })); o.position.set(px, py, pz); g.add(o); };
      m(new T.CylinderGeometry(1.5, 0.7, 1.4, 6).scale(1, 1, 3), [0xf5f2ea, 0xc9452f, 0x2d6ea3, 0xe0b23c][i], 0, 0.4, 0); m(new T.CylinderGeometry(0.09, 0.09, 11, 5), 0x7a5a40, 0, 6, 0.4);
      const v = new T.BufferGeometry(); v.setAttribute('position', new T.Float32BufferAttribute([0, 1.8, 0.2, 0, 11, 0.3, 0.7, 1.8, -4.2, 0, 1.6, 0.8, 0, 9.5, 0.6, 0.4, 1.6, 4], 3)); v.computeVertexNormals(); m(v, 0xffffff, 0, 0, 0);
      g.position.set(x, -1.6, z); g.rotation.y = i * 1.3 + 0.4; scene.add(g); return g;
    });

    // ---------- Éléments répétés ----------
    const M = new T.Matrix4(), Q = new T.Quaternion(), P3 = new T.Vector3(), S3 = new T.Vector3(), HAUT = new T.Vector3(0, 1, 0), C = new T.Color();
    function repete(geo, mat, n, poser, ombre) {
      const m = new T.InstancedMesh(geo, mat, Math.max(1, n)); m.count = n;
      for (let i = 0; i < n; i++) poser(i, m);
      m.castShadow = !!ombre; m.frustumCulled = false; scene.add(m); return m;
    }
    // Même chose pour ce qui ne bouge pas, réparti par carrés : ce qui est hors du champ (ou de la zone d'ombre) n'est pas dessiné.
    // « portee » : distance au-delà de laquelle ces petits éléments ne se voient plus.
    const carres = [];
    function fixe(geo, mat, n, poser, ombre, portee = 1e9, cote = 125) {
      const cases = new Map(), ou = [], mats = [], teintes = []; poser && [...Array(n).keys()].forEach(i => poser(i, { setMatrixAt(k, m) { mats[k] = m.clone(); }, setColorAt(k, c) { teintes[k] = c.clone(); } }));
      mats.forEach((m, i) => { const k = Math.floor(m.elements[12] / cote) + ':' + Math.floor(m.elements[14] / cote); if (!cases.has(k)) cases.set(k, []); cases.get(k).push(i); });
      const l = []; for (const idx of cases.values()) {
        const m = new T.InstancedMesh(geo, mat, idx.length); idx.forEach((i, k) => { m.setMatrixAt(k, mats[i]); if (teintes[i]) m.setColorAt(k, teintes[i]); ou[i] = [m, k]; });
        m.castShadow = !!ombre; m.computeBoundingSphere(); m.boundingSphere.radius += 1; m.portee = portee; scene.add(m); l.push(m); carres.push(m);
      }
      return { count: n, setColorAt(i, c) { ou[i][0].setColorAt(ou[i][1], c); }, fini() { for (const m of l) m.instanceColor.needsUpdate = true; }, set retire(v) { for (const m of l) m.retire = v; }, set receiveShadow(v) { for (const m of l) m.receiveShadow = v; } };
    }
    function trier() { const p = cam.position; for (const m of carres) { const s = m.boundingSphere; m.visible = !m.retire && Math.hypot(s.center.x - p.x, s.center.y - p.y, s.center.z - p.z) - s.radius < m.portee; } }
    const poseM = (m, i, x, y, z, a, sx, sy, sz) => m.setMatrixAt(i, M.compose(P3.set(x, y, z), Q.setFromAxisAngle(HAUT, a), S3.set(sx, sy, sz)));
    const details = []; // petits éléments retirés si l'appareil peine
    const feuillus = arbres.filter(a => !a.pin), pins = arbres.filter(a => a.pin), matCaduc = R.feuille(false, true), matFeuille = R.feuille(false), matPin = R.feuille(true);
    const matBois = R.matiere(new T.MeshLambertMaterial({ color: 0x6b5644 }), { ecorce: true });
    fixe(R.tronc, matBois, arbres.length, (i, m) => { const a = arbres[i]; poseM(m, i, a.x, 1.3 * a.t, a.z, hash(i) * 6, a.t, a.t, a.t); }, true);
    fixe(R.branches, matBois, arbres.length, (i, m) => { const a = arbres[i]; poseM(m, i, a.x, 1.3 * a.t, a.z, hash(i) * 6, a.t * 0.72, a.t * 0.78, a.t * 0.72); }, false, 260);
    // Trois silhouettes de feuillus ; chaque maillage garde le rang de ses arbres pour la couleur des saisons
    const feuillages = R.couronnes.map((g, s) => { const l = feuillus.map((a, i) => i).filter(i => i % 3 === s); const m = fixe(g, matCaduc, l.length, (n, m) => { const a = feuillus[l[n]], h = hash(l[n] * 3 + 8); poseM(m, n, a.x, 4.1 * a.t, a.z, h * 6, a.t * 1.12, a.t * (1 + h * 0.3), a.t * 1.12); m.setColorAt(n, C.set(0xffffff)); }, true); m.rangs = l; return m; });
    fixe(R.conifere, matPin, pins.length, (i, m) => { const a = pins[i], h = hash(i * 3 + 9); poseM(m, i, a.x, 4.6 * a.t, a.z, h * 6, a.t * 1.05, a.t * 1.2, a.t * 1.05); m.setColorAt(i, C.setHSL(0.3 + h * 0.05, 0.36, 0.2 + h * 0.07)); }, true);
    details.push(fixe(R.buisson, matFeuille, buissons.length, (i, m) => { const a = buissons[i], h = hash(i * 5 + 2); poseM(m, i, a.x, 0.5 * a.t, a.z, h * 6, a.t, a.t, a.t); m.setColorAt(i, h > 0.86 ? C.setHSL(0.93, 0.42, 0.56) : C.setHSL(0.24 + h * 0.08, 0.42, 0.27 + h * 0.08)); }, false, mobile ? 190 : 320));
    // Bois sur les collines, au loin
    fixe(R.buisson, matFeuille, mobile ? 420 : 760, (i, m) => {
      let x = 0, z = 0, y = -1; for (let e = 0; e < 12 && y < 3; e++) { x = cote - 260 - hash(i * 3 + e * 71) * 760; z = PROF / 2 + (hash(i * 7 + e * 37) - 0.5) * 1700; if (x > -170 && z > -170 && z < PROF + 170) { y = -1; continue; } y = geoRelief.alt(x, z); }
      const h = hash(i * 11), t = 7 + h * 6; poseM(m, i, x, y + t * 0.24, z, h * 6, t, t * 0.9, t); m.setColorAt(i, C.setHSL(0.24 + h * 0.07, 0.36, 0.17 + h * 0.09));
    }, false, 1e9, 420);
    // Palmiers du front de mer
    const palmes = fixe(R.palme, R.matiere(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), { balance: true, feuille: true }), palmiers.length, (i, m) => { const a = palmiers[i]; poseM(m, i, a.x, 7.4 * a.t, a.z, hash(i * 3) * 6, a.t, a.t, a.t); }, true);
    fixe(R.stipe, matBois, palmiers.length, (i, m) => { const a = palmiers[i]; poseM(m, i, a.x, 0, a.z, hash(i * 3) * 6, a.t, a.t, a.t); }, true);
    fixe(R.berline, R.matAuto, voitures.length, (i, m) => { const v = voitures[i]; poseM(m, i, v.x, 0.02, v.z, v.a, 1, 1, 1); m.setColorAt(i, C.set(v.c)); }, true);
    const fonte = R.matiere(new T.MeshLambertMaterial({ color: 0x2c3438 }));
    fixe(R.lampadaire, fonte, lampes.length, (i, m) => poseM(m, i, lampes[i][0], 0.1, lampes[i][1], 0, 1, 1, 1), true);
    // Appuis de fenêtre et volets
    const appuis = vitres.filter(v => v.w < 1.6 && v.h > 1.2);
    details.push(fixe(R.cube(1, 1, 1, 0, 0, 0), R.matiere(new T.MeshLambertMaterial({ color: 0xd9d3c6 })), appuis.length, (i, m) => { const v = appuis[i]; poseM(m, i, v.x + Math.sin(v.a) * 0.05, v.y - v.h / 2 - 0.1, v.z + Math.cos(v.a) * 0.05, v.a, v.w + 0.34, 0.1, 0.24); }, false, mobile ? 150 : 280));
    fixe(R.volet, R.matiere(new T.MeshLambertMaterial(), { ville: true }), volets.length, (i, m) => { const v = volets[i]; poseM(m, i, v.x, v.y, v.z, 0, 0.56, v.h, 1); m.setColorAt(i, C.set(v.c)); }, false);
    const matLampe = new T.MeshBasicMaterial({ color: 0xffffff });
    fixe(R.cube(0.2, 0.24, 0.2, 0, 0, 0), matLampe, lampes.length, (i, m) => poseM(m, i, lampes[i][0], 4.46, lampes[i][1], 0, 1, 1, 1), false);
    // Halo autour de chaque lanterne la nuit
    const matHalo = new T.PointsMaterial({ map: R.tache(255, 200, 120), size: 5, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0, fog: false, toneMapped: false });
    const halos = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lampes.flatMap(l => [l[0], 4.46, l[1]]), 3)), matHalo); halos.frustumCulled = false; scene.add(halos);
    const meshVitres = fixe(new T.PlaneGeometry(1, 1), R.matVitre, vitres.length, (i, m) => { const v = vitres[i]; poseM(m, i, v.x, v.y, v.z, v.a, v.w + 0.12, v.h + 0.12, 1); m.setColorAt(i, C.setRGB(0, hash(i * 13 + 5), v.w > 1.75 ? 1 : 0)); }, false); meshVitres.receiveShadow = true;
    const bouffees = repete(new T.PlaneGeometry(4.4, 4.4), new T.MeshLambertMaterial({ color: 0xe9e7e2, map: R.tache(255, 255, 255), transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }), fumees.length * 6, () => {}, false);

    // Feuillage selon la date de la simulation : printemps clair, été vert, automne roux, hiver gris-brun
    const SAISONS = [[0.09, 0.2, 0.3], [0.235, 0.52, 0.36], [0.255, 0.5, 0.27], [0.075, 0.68, 0.36]]; // hiver, printemps, été, automne
    let moisVu = -1;
    function saison(jour) {
      const q = Math.floor(jour % 365 / 10); if (q === moisVu) return; moisVu = q; { const j = (jour % 365) / 365; u3.uNu.value = j > 0.5 ? lisse(0.84, 0.95, j) : 1 - lisse(0.18, 0.31, j); }
      const x = ((jour % 365) / 365 * 4 + 3.65) % 4, i = Math.floor(x), k = lisse(0.55, 1, x - i), a = SAISONS[i], b = SAISONS[(i + 1) % 4];
      const A = new T.Color().setHSL(...a), B = new T.Color().setHSL(...b);
      for (const f of feuillages) { for (let i = 0; i < f.count; i++) { const h = hash(f.rangs[i] * 3 + 8); f.setColorAt(i, C.copy(A).lerp(B, clamp(k * 1.6 - h * 0.6, 0, 1)).offsetHSL((h - 0.5) * 0.05, 0, (h - 0.5) * 0.09)); }
      f.fini(); }
    }

    // Nuages et mouettes
    const mouettes = (() => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.35, 1.5, 1, -0.25, 0, 0, 0.35, -1.5, 1, -0.25, 0, 0, -0.35], 3)); return repete(g, new T.MeshBasicMaterial({ color: 0xf6f6f2, side: T.DoubleSide }), 12, () => {}, false); })();
    function ambiance() {
      const houle = 1 + temps3.vent * 2;
      mouettes.visible = nuit < 0.7 && temps3.pluie < 0.3 && temps3.brume < 0.6;
      for (let i = 0; i < 12; i++) { const a = temps * (0.16 + hash(i) * 0.12) + i * 1.7, r = 16 + hash(i * 3 + 1) * 34, k = 0.9; poseM(mouettes, i, cote + 14 + Math.cos(a) * r, 20 + hash(i * 5) * 16 + Math.sin(a * 2) * 2, 250 + (i % 3) * 55 + Math.sin(a) * r, -a, k, k * (0.35 + Math.sin(temps * 7 + i * 2) * 0.45), k); }
      mouettes.instanceMatrix.needsUpdate = true;
      voiliers.forEach((g, i) => { g.position.y = -1.6 + Math.sin(temps * 0.9 + i) * 0.18 * houle; g.rotation.z = Math.sin(temps * 0.7 + i * 2) * 0.05 * houle; });
    }

    // ---------- Pluie, neige, flaques, éclairs ----------
    // Les gouttes suivent la caméra ; tout le mouvement est calculé par la carte graphique.
    const uChute = { uT: { value: 0 }, uCam: { value: new T.Vector3() }, uDerive: { value: 0 }, uForce: { value: 0 }, uTeinte: { value: new T.Color(0xcfe0ea) }, uEchelle: { value: 1 } };
    function chute(n, geo, fragment, vitesse, traits) {
      const p = [], bout = [], rang = [];
      for (let i = 0; i < n; i++) for (let b = 0; b < (traits ? 2 : 1); b++) { p.push(hash(i * 3 + 1) * 40, hash(i * 5 + 2) * 26, hash(i * 7 + 3) * 40); bout.push(b); rang.push(i / n); }
      geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); geo.setAttribute('bout', new T.Float32BufferAttribute(bout, 1)); geo.setAttribute('rang', new T.Float32BufferAttribute(rang, 1));
      const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: uChute, fragmentShader: 'uniform vec3 uTeinte;varying float vA;void main(){' + fragment + '\n#include <colorspace_fragment>\n}',
        vertexShader: `attribute float bout,rang;uniform float uT,uDerive,uForce,uEchelle;uniform vec3 uCam;varying float vA;void main(){
          float v=${vitesse.toFixed(1)}*(.85+rang*.3);vec3 q=position-vec3(-uDerive*uT*${traits ? '1.' : '.5'},v*uT,0.);${traits ? '' : 'q.x+=sin(uT*.9+rang*60.)*.9;q.z+=cos(uT*.7+rang*40.)*.9;'}
          vec3 b=vec3(40.,26.,40.);vec3 w=mod(q-uCam+b*.5,b)-b*.5+uCam;${traits ? 'w+=bout*vec3(-uDerive*.03,.75,0.);' : ''}
          vec4 e=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*e;gl_PointSize=uEchelle*13./max(1.,-e.z*.35);
          vA=step(rang,uForce)*step(.1,w.y)*(1.-smoothstep(12.,20.,length(w-uCam)));}` });
      const o = traits ? new T.LineSegments(geo, mat) : new T.Points(geo, mat); o.frustumCulled = false; o.visible = false; scene.add(o); return o;
    }
    const gouttes = chute(1500, new T.BufferGeometry(), 'gl_FragColor=vec4(uTeinte,vA*.62);', 24, true);
    const flocons = chute(1300, new T.BufferGeometry(), 'float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(uTeinte,vA*.92*(1.-smoothstep(.3,.5,d)));', 1.7, false);
    const matFlaque = new T.MeshBasicMaterial({ color: 0x9fb4c0, transparent: true, opacity: 0, depthWrite: false });
    const flaques = repete(new T.CircleGeometry(1, 12).rotateX(-Math.PI / 2), matFlaque, 150, (i, m) => {
      const ew = i % 2, a = hash(i * 3 + 11), b = hash(i * 5 + 17), c = hash(i * 7 + 23), bord = c < 0.5 ? -3 : 3; // le long des caniveaux
      const x = ew ? lerp(VX[0], VX[11], a) : VX[Math.floor(b * 12)] + bord, z = ew ? HZ[Math.floor(b * 9)] + bord : lerp(HZ[0], HZ[8], a);
      poseM(m, i, x, 0.035, z, 0, ew ? 1 + c * 2 : 0.5 + c * 0.4, 1, ew ? 0.5 + c * 0.4 : 1 + c * 2);
    }, false);
    const eclair = new T.Line(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(30), 3)), new T.LineBasicMaterial({ color: 0xf4f0ff, fog: false, transparent: true }));
    eclair.frustumCulled = false; eclair.visible = false; scene.add(eclair);
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lueur = 0, prochain = 6;
    // État du ciel à l'instant montré
    const temps3 = { pluie: 0, neige: 0, brume: 0, couvert: 0, vent: 0, temp: 15, sol: 0, mouille: 0 };
    function ciel3(h, dt) {
      const m = temps3.m, a = averse(m, h), x = temps3;
      x.pluie = m.neige ? 0 : a; x.neige = m.neige ? a : 0; x.vent = m.vent ? 1 : m.orage ? lerp(0.2, 0.8, a) : 0.2; x.temp = temperature(m, h);
      x.brume = m.brouillard ? lerp(1, m.max < 11 ? 0.45 : 0.1, lisse(9, 12, h)) : 0;
      x.couvert = m.humide ? lerp(m.couvert * 0.62, m.couvert, m.neige ? 1 : Math.min(1, a / 0.6)) : Math.max(m.couvert, x.brume * 0.8);
      x.sol = m.neige ? lisse(m.plages[0][0], m.plages[0][0] + 4, h) * 0.95 : temps3.veille; // la neige d'hier tient s'il fait froid
      let s = 0; if (!m.neige) for (const [d, f] of m.plages) if (h > d) s = Math.max(s, Math.min(1, (h - d) * 1.5) * (1 - lisse(f, f + 3, h))); x.mouille = s;
      u3.uNeige.value = x.sol; u3.uVent.value = x.vent * x.vent; u3.uTemps.value = temps; u3.uMouille.value = x.mouille; u3.uCouvert.value = x.couvert;
      uChute.uT.value = temps % 600; uChute.uCam.value.copy(cam.position); uChute.uDerive.value = 1 + x.vent * 7; uChute.uForce.value = a; uChute.uEchelle.value = rendu.getPixelRatio() * H / 700;
      uChute.uTeinte.value.set(m.neige ? 0xffffff : 0xcfe0ea).multiplyScalar(lerp(1, 0.55, nuit));
      gouttes.visible = x.pluie > 0.02; flocons.visible = x.neige > 0.02;
      matFlaque.opacity = x.mouille * 0.4; flaques.visible = x.mouille > 0.02; matFlaque.color.copy(u3.uBas.value).lerp(u3.uHaut.value, 0.4);
      lueur = Math.max(0, lueur - dt * 2.2);
      if (m.orage && a > 0.4 && (prochain -= dt) < 0) { // un éclair doux, jamais plus d'un toutes les 8 secondes
        prochain = 8 + Math.random() * 12; lueur = calme ? 0 : 1; const d = cam.getWorldDirection(P3), g = Math.atan2(d.x, d.z) + (Math.random() - 0.5) * 0.9, p = eclair.geometry.attributes.position; let ex = cam.position.x + Math.sin(g) * 420, ez = cam.position.z + Math.cos(g) * 420;
        for (let i = 0; i < 10; i++) { p.setXYZ(i, ex, 200 - i * 21, ez); ex += (Math.random() - 0.5) * 30; ez += (Math.random() - 0.5) * 30; } p.needsUpdate = true;
      }
      eclair.visible = lueur > 0.35; eclair.material.opacity = lueur;
    }

    // ---------- Circulation ----------
    // Voitures de décor : chacune fait le tour d'un quartier, à droite, et s'arrête devant les piétons.
    const roulantes = [];
    for (let i = 0; i < 16; i++) {
      const c0 = Math.floor(hash(i * 13 + 3) * 8), l0 = Math.floor(hash(i * 17 + 5) * 6), c1 = c0 + 2 + Math.floor(hash(i * 19 + 1) * (9 - c0)), l1 = Math.min(8, l0 + 2 + Math.floor(hash(i * 23 + 7) * 3)), horaire = i % 2 === 0;
      const e = horaire ? 1.9 : -1.9, x0 = VX[c0] + e, x1 = VX[Math.min(11, c1)] - e, z0 = HZ[l0] + (horaire ? 1.9 : -0.95), z1 = HZ[l1] - (horaire ? 0.95 : -1.9), R = 4.2, pts = [];
      for (const [cx, cz, a0] of [[x1 - R, z0 + R, 0], [x1 - R, z1 - R, 1], [x0 + R, z1 - R, 2], [x0 + R, z0 + R, 3]]) for (let k = 0; k <= 5; k++) { const a = (a0 + k / 5) * Math.PI / 2; pts.push([cx + Math.sin(a) * R, cz - Math.cos(a) * R]); }
      if (!horaire) pts.reverse();
      const v = { pts, i: Math.floor(hash(i * 29) * 24), x: 0, z: 0, dx: 1, dz: 0, v: 0, vmax: 7 + hash(i * 31) * 2.5, camion: i % 5 === 4, c: [0xd8dde0, 0xb8332f, 0x2d6ea3, 0xe0b23c, 0x4c8a5b, 0x2f3a42][i % 6], attente: 0 };
      [v.x, v.z] = pts[v.i]; v.long = v.camion ? 2.35 : 2.1; roulantes.push(v); foule.vehicules.push(v);
    }
    const nR = roulantes.length, matPhare = new T.MeshBasicMaterial({ color: 0xffffff }), matFeu = new T.MeshBasicMaterial({ color: 0xc02020 });
    const cars = roulantes.filter(v => !v.camion), camions = roulantes.filter(v => v.camion); // une forme par type de véhicule
    const rCaisse = repete(R.berline, R.matAuto, cars.length, (i, m) => m.setColorAt(i, C.set(cars[i].c)), true), rFourgon = repete(R.fourgon, R.matAuto, camions.length, (i, m) => m.setColorAt(i, C.set(i % 2 ? 0xe9e6dd : 0x9db3bf)), true);
    cars.forEach((v, i) => { v.m = rCaisse; v.n = i; }); camions.forEach((v, i) => { v.m = rFourgon; v.n = i; });
    const rPhares = repete(R.feux, matPhare, nR, () => {}, false), rFeux = repete(R.feux, matFeu, nR, () => {}, false);
    function circulation(dt) {
      for (let i = 0; i < nR; i++) {
        const v = roulantes[i]; let q = v.pts[(v.i + 1) % v.pts.length], libreDevant = 14;
        const devant = (x, z, demi) => { const rx = x - v.x, rz = z - v.z, av = rx * v.dx + rz * v.dz; return av > 0 && av < 14 && Math.abs(rx * v.dz - rz * v.dx) < demi ? av : 99; };
        for (const a of agents.values()) if (a.vu && a.etat === 'marche') libreDevant = Math.min(libreDevant, devant(a.rx, a.rz, 1.7) - 3.4);
        if (v.attente < 6) for (let j = 0; j < nR; j++) if (j !== i) { const b = roulantes[j], meme = b.dx * v.dx + b.dz * v.dz > 0.5; if (meme || j < i) libreDevant = Math.min(libreDevant, devant(b.x, b.z, meme ? 1.5 : 2.6) - 6); }
        const but = clamp(libreDevant * 0.9, 0, v.vmax * (1 - 0.3 * Math.max(temps3.sol, temps3.brume, temps3.pluie * 0.7)) * (Math.hypot(q[0] - v.x, q[1] - v.z) < 3 ? 0.6 : 1));
        v.v += clamp(but - v.v, -11 * dt, 3 * dt); v.attente = v.v < 0.2 ? v.attente + dt : Math.max(0, v.attente - dt * 3);
        let d = Math.max(0, v.v) * dt;
        while (d > 0) { q = v.pts[(v.i + 1) % v.pts.length]; const dx = q[0] - v.x, dz = q[1] - v.z, l = Math.hypot(dx, dz); if (l <= d) { v.x = q[0]; v.z = q[1]; v.i = (v.i + 1) % v.pts.length; d -= l; } else { v.x += dx / l * d; v.z += dz / l * d; d = 0; v.vx = dx / l; v.vz = dz / l; } }
        if (v.vx !== undefined) { const f = 1 - Math.exp(-dt * 7); v.dx += (v.vx - v.dx) * f; v.dz += (v.vz - v.dz) * f; const l = Math.hypot(v.dx, v.dz) || 1; v.dx /= l; v.dz /= l; }
        const a = Math.atan2(v.dx, v.dz), c = v.dz, s = v.dx, k = v.camion;
        poseM(v.m, v.n, v.x, 0.02, v.z, a, 1, 1, 1); const L = k ? 2.32 : 2.05;
        poseM(rPhares, i, v.x + s * L, 0.72, v.z + c * L, a, 1, 1, 1); poseM(rFeux, i, v.x - s * L, 0.78, v.z - c * L, a, 1, 1, 1);
      }
      for (const m of [rCaisse, rFourgon, rPhares, rFeux]) m.instanceMatrix.needsUpdate = true;
      matPhare.color.set(0xb9c0c0).lerp(C.set(0xfff2c4).multiplyScalar(2), Math.max(nuit, temps3.brume, temps3.pluie));
    }

    // ---------- Ciel et lumière ----------
    const ciel = R.ciel; scene.add(ciel);
    const etoiles = (() => { const p = []; for (let i = 0; i < 500; i++) { const a = hash(i * 3) * 6.283, y = 0.08 + hash(i * 7 + 1) * 0.92, r = Math.sqrt(1 - y * y); p.push(Math.cos(a) * r * 1300, y * 1300, Math.sin(a) * r * 1300); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })); })();
    etoiles.renderOrder = -1; etoiles.frustumCulled = false; scene.add(etoiles);
    const hemi = new T.HemisphereLight(0xffffff, 0x8a8a70, 1.6), soleil = new T.DirectionalLight(0xffffff, 2.6);
    soleil.castShadow = true; soleil.shadow.mapSize.set(mobile ? 1536 : 2048, mobile ? 1536 : 2048); soleil.shadow.bias = -0.0006; soleil.shadow.normalBias = 0.25;
    { const o = soleil.shadow.camera; o.left = o.bottom = -85; o.right = o.top = 85; o.near = 10; o.far = 520; }
    scene.add(hemi, soleil, soleil.target);

    // Teintes du ciel et de la lumière : journée claire, heure dorée, crépuscule, nuit
    const CJ = { hautN: new T.Color(0x0a1330), hautJ: new T.Color(0x2f7dc4), hautA: new T.Color(0x5a6fa8), basN: new T.Color(0x1f2f52), basJ: new T.Color(0xc4e0ee), basA: new T.Color(0xffa35c), basR: new T.Color(0xf07f7a), solJ: new T.Color(0xffe9c4), solA: new T.Color(0xff9a48), hemN: new T.Color(0x5f7fc8), hemJ: new T.Color(0xcfe4ff), hemA: new T.Color(0xe9c3c4) };
    let nuit = 0, etendue = 0;
    function lumiere(h, foc) {
      const m = temps3.m, cv = temps3.couvert, br = temps3.brume, a = clamp((h - m.lever) / (m.coucher - m.lever) * Math.PI, -1.5708, 4.7124), elev = Math.sin(a), jour = lisse(-0.16, 0.2, elev), aube = lisse(-0.17, -0.01, elev) * (1 - lisse(0.1, 0.62, elev));
      nuit = 1 - jour; const haut = u3.uHaut.value, bas = u3.uBas.value;
      haut.lerpColors(CJ.hautN, CJ.hautJ, jour).lerp(CJ.hautA, aube * 0.55 * (1 - cv));
      bas.lerpColors(CJ.basN, CJ.basJ, jour).lerp(C.copy(CJ.basR).lerp(CJ.basA, lisse(-0.1, 0.12, elev)), aube * 0.8 * (1 - cv));
      const gris = Math.max(lisse(0.3, 0.9, cv), br), sombre = 1 - temps3.pluie * 0.32; // ciel bouché
      C.set(0xa9b6be).multiplyScalar(sombre * lerp(0.07, 1, jour)); haut.lerp(C, gris * 0.92); C.set(0xc5ced2).multiplyScalar(sombre * lerp(0.1, 1, jour)); bas.lerp(C, gris);
      if (m.canicule) bas.lerp(C.set(0xf3dfb4).multiplyScalar(lerp(0.1, 1, jour)), 0.45);
      if (lueur) { C.set(0xdcd8ff); haut.lerp(C, lueur * 0.45); bas.lerp(C, lueur * 0.45); }
      const y = Math.max(elev, 0.24); // les ombres restent d'une longueur raisonnable
      P3.set(Math.cos(a), y, 0.55).normalize();
      u3.uSoleil.value.set(Math.cos(a), elev, 0.55).normalize(); u3.uLune.value.set(-0.45, 0.42, -0.78).normalize();
      const dore = lisse(0.02, 0.62, elev), force = lisse(-0.04, 0.16, elev);
      u3.uEclat.value.copy(CJ.solA).lerp(CJ.solJ, dore).multiplyScalar(lisse(-0.14, 0.04, elev) * (1 - gris)); u3.uNuit.value = nuit; u3.uAube.value = aube * (1 - gris); u3.uJour.value = jour;
      soleil.intensity = 5.2 * force * (1 - Math.min(1, gris * 1.05) * 0.72) + 0.001; soleil.color.lerpColors(CJ.solA, CJ.solJ, dore);
      // Ombres : plus nettes quand on est près du sol, plus étendues quand on s'élève
      const demi = suivi != null ? 38 : cam.position.y < 9 ? 55 : cam.position.y < 28 ? 85 : 135;
      if (demi !== etendue) { etendue = demi; const o = soleil.shadow.camera; o.left = o.bottom = -demi; o.right = o.top = demi; o.updateProjectionMatrix(); soleil.shadow.normalBias = 0.1 + demi / 550; }
      const pas = 2 * demi / soleil.shadow.mapSize.x * 4, fx = Math.round(foc.x / pas) * pas, fz = Math.round(foc.z / pas) * pas;
      soleil.target.position.set(fx, 0, fz); soleil.position.set(fx + P3.x * 260, P3.y * 260, fz + P3.z * 260);
      hemi.intensity = lerp(0.95, 1.9 + gris * 0.75 - temps3.pluie * 0.5, jour) + lueur * 1.2; hemi.color.lerpColors(CJ.hemN, CJ.hemJ, jour).lerp(CJ.hemA, aube * 0.6 * (1 - gris)); hemi.groundColor.set(0xa39678).multiplyScalar(lerp(0.4, 1.5, jour));
      scene.fog.color.copy(bas); const voile = Math.max(temps3.pluie * 0.45, temps3.neige * 0.75);
      scene.fog.near = lerp(lerp(120, 40, voile), 4, br); scene.fog.far = lerp(lerp(1500, 460, voile), 95, Math.sqrt(br));
      etoiles.material.opacity = nuit * nuit * 0.9 * (1 - Math.min(1, gris * 1.2)); etoiles.visible = nuit > 0.05;
      const lampesA = Math.max(lisse(0.45, 0.85, nuit), br * 0.5); matHalo.opacity = lampesA * 0.85; halos.visible = lampesA > 0.02;
      matLampe.color.set(0xb9bfbd).lerp(C.set(0xffd08a).multiplyScalar(2.2), lampesA);
    }
    let vitresA = -1;
    const NUIT = new Set(['Hôpital', 'Usine Delmas', 'Port']); // lieux ouverts la nuit
    function fenetres(h, force) {
      const cle = Math.floor(h * 3) + Math.round(nuit * 12) * 100;
      if (cle === vitresA && !force) return; vitresA = cle;
      for (let i = 0; i < vitres.length; i++) {
        const v = vitres[i], r = hash(i * 13 + 5), s = v.site; let on;
        if (s.type === 'maison') on = s.charge > 0 && (h > 17 && h < 21.6 + r * 2.2 ? r < 0.75 : h < 9 && h > 5.6 + r ? r < 0.5 : false);
        else on = v.tjs || (NUIT.has(s.nom) ? r < 0.6 : s.nom === 'Commerces' && h > 17 && h < 23.9 ? true : h > 6.5 && h < 19.5 ? r < 0.7 : r < 0.08);
        C.setRGB(on ? 1 : 0, r, v.w > 1.75 ? 1 : 0);
        meshVitres.setColorAt(i, C);
      }
      meshVitres.fini();
    }

    // ================= Habitants =================
    let S = null, def = null, hor = null, t = 0, ancre = 0, jourN = 0, jourBase = 0, dateScene = 0, graine = 0, retard = false, dernierJour = -1, agents = new Map(), foyers = new Map();
    const versLot = home => {
      const cle = home.x.toFixed(5) + ':' + home.y.toFixed(5); let l = foyers.get(cle); if (l) return l;
      const q = home.x > 0.61 ? 0 : home.x > 0.29 ? 1 : 2; let bd = 1e9;
      for (const x of lots) { if (x.q !== q) continue; const d = Math.hypot(x.cx - home.x * LARG, x.cz - home.y * PROF) + (x.charge / x.cap) * 70; if (d < bd) { bd = d; l = x; } }
      l.charge++; foyers.set(cle, l); return l;
    };

    // Part du personnel présent un samedi ou un dimanche donné. Calée pour retrouver les chiffres de l'INSEE :
    // sur quatre semaines, 36 % des salariés travaillent au moins un samedi et 21 % au moins un dimanche.
    const WEEKEND = { 'Hôpital': [0.24, 0.2], 'Supermarché': [0.45, 0.13], 'Commerces': [0.45, 0.13], 'Port': [0.06, 0.04], 'Usine Delmas': [0.05, 0.03], 'Entrepôt Nord': [0.06, 0.02] };
    const jourSem = () => dateScene % 7, weekend = () => jourSem() >= 5; // 0 = lundi
    function destination(p) {
      const age = E.ageOf(S, p), we = weekend();
      if (p.statut === 'enfant') return age >= 3 && !we ? lieux['École'] : null;
      if (p.statut === 'étudiant') return we ? null : lieux['Université'];
      if (p.statut === 'actif' && p.job) return !we || hash(p.id * 41 + dateScene * 13) < (WEEKEND[p.job]?.[jourSem() - 5] ?? 0) ? lieux[p.job] || null : null;
      return null;
    }
    // Équipes de nuit, par semaine : 11 % des salariés travaillent au moins une nuit sur quatre semaines (INSEE)
    const deNuit = a => a.p.statut === 'actif' && NUIT.has(a.p.job) && a.age < 62 && hash(a.id * 53 + Math.floor(dateScene / 7) * 17) < 0.105 && (!weekend() || a.p.job === 'Hôpital');

    // Trajet le long des trottoirs. Chaque point porte le type du tronçon qui y mène :
    // h = rue est-ouest, v = rue nord-sud, d = entre le trottoir et la porte.
    function trajet(de, but, id) {
      const pts = [], z1 = but.gz; let x, z, r, s;
      const finir = () => { pts.push({ x: but.gx, z: z1, k: 'h', r: but.r, s: but.s }, { x: but.dx, z: but.dz, k: 'd', site: but }); return pts; };
      if (de.k === 'v') { pts.push({ x: de.x, z: z1, k: 'v' }); return finir(); }
      if (de.k === 'd') { ({ gx: x, gz: z, r, s } = de.site); pts.push({ x, z, k: 'd', site: de.site }); }
      else ({ x, z, r, s } = de);
      if (r === but.r && s === but.s) return finir();
      const a = Math.min(x, but.gx), b = Math.max(x, but.gx), entre = VX.filter(v => v > a + 6 && v < b - 6);
      let v; if (entre.length) v = entre[Math.floor(hash(id * 9 + but.r) * entre.length)];
      else { let bd = 1e9; for (const u of VX) { const d = Math.abs(u - x) + Math.abs(u - but.gx); if (d < bd) { bd = d; v = u; } } }
      const vx = v + (Math.abs(v - PAS - x) + Math.abs(v - PAS - but.gx) < Math.abs(v + PAS - x) + Math.abs(v + PAS - but.gx) ? -PAS : PAS);
      pts.push({ x: vx, z, k: 'h', r, s }, { x: vx, z: z1, k: 'v' });
      return finir();
    }
    const longueur = (x, z, pts) => { let l = 0; for (const q of pts) { l += Math.abs(q.x - x) + Math.abs(q.z - z); x = q.x; z = q.z; } return l; };

    function creer(p) {
      const o = hash(p.id * 3 + 1), o2 = hash(p.id * 7 + 4), o3 = hash(p.id * 11 + 9);
      return { p, id: p.id, o, o2, o3, lot: null, dest: null, but: null, prog: [], seg: null, cle: '', vitSeg: 1.3, ecart: 0, etat: 'la', dehors: false, x: 0, z: 0, rx: 0, rz: 0, cap: o * 6, pts: [], i: 0, de: null, phase: o * 6, anim: 0, pause: 0, cible: null, vu: false, fx: 0, fz: 0, ux: 0, uz: 1, vit2: 0, vise: 0, retard: 0, force: 0, file: 0, rayon: 0.25, groupe: p.id,
        peau: [0xf2cdb0, 0xe5b48f, 0xc98f68, 0x9a6546, 0x6e4631][Math.floor(hash(hashTxt(p.nom)) * 5)], cheveux: [0x2a201b, 0x4a3324, 0x7a4f2d, 0xb98a4a, 0x8c3f22][Math.floor(hash(hashTxt(p.nom) + (o2 < 0.3 ? 5 : 1)) * 5)], pantalon: [0x2f3b4d, 0x4a4a4f, 0x6a5a48, 0x38506e, 0x23282e][Math.floor(o3 * 5)] };
    }
    function majIdentite(a) { // relit l'état de la simulation : âge, logement, activité
      const p = a.p, age = E.ageOf(S, p), lot = versLot(p.home), dest = destination(p);
      a.age = age; a.taille = age >= 17 ? 0.94 + a.o2 * 0.1 : 0.42 + 0.52 * Math.pow(age / 17, 0.75);
      a.vit = (age < 10 ? 1.2 : age > 70 ? 1.05 : 1.38) * (0.92 + a.o3 * 0.16);
      // La teinte du haut dit la classe sociale, avec des nuances
      a.haut = new T.Color(opts.couleur(p.cls)).offsetHSL((a.o - 0.5) * 0.03, -0.14 - a.o2 * 0.16, (a.o3 - 0.45) * 0.2).getHex(); a.poil = age > 62 ? 0xd5d3cd : age > 50 && a.o < 0.5 ? 0x8d8a85 : a.cheveux;
      a.modele = null; a.rayon = 0.15 + 0.11 * Math.min(1, a.taille); a.lot = lot; a.nuit = deNuit(a); a.dest = a.nuit ? lieux[p.job] : dest; a.parc = p.statut === 'retraité' && hash(p.id * 5 + 2) < 0.5;
      a.fragile = age > 66 || p.health < 0.45; // supporte mal le froid et la chaleur
      a.tolerance = clamp(0.1 + 0.35 * p.ouv + 0.25 * p.extra - 0.25 * p.nevr - (a.fragile ? 0.12 : 0), 0.02, 0.6);
      a.parapluie = age >= 11 && hash(p.id * 23 + dateScene) < (0.3 + 0.5 * p.cons + (age > 50 ? 0.12 : 0)) * (temps3.m.vent ? 0.5 : 1); // les plus prévoyants y pensent
    }

    // ---------- Journée de chacun ----------
    // Une suite d'étapes { t, site, motif } tirée au sort par habitant et par jour montré.
    // Les visites se font chez de vrais proches de la simulation. Rien n'est renvoyé au moteur.
    const alea = (id, k) => hash(id * 31 + jourN * 1009 + k * 7877);
    const mouille = (h1, h2) => { let x = 0; for (let h = h1; h <= h2; h += 0.5) x = Math.max(x, averse(temps3.m, h)); return x; };
    // Envie de sortir : +14 % par tranche de 5 °C et -32 % les jours de pluie ou de neige (De Montigny et al.)
    const envie = () => clamp(1 + 0.14 * (Math.min(temps3.m.max, 27) - 15) / 5, 0.6, 1.35);
    const soiree = a => { const x = alea(a.id, 1), k = envie() * (mouille(17, 21) > 0.2 ? 0.68 : 1); return a.age < 18 ? 'maison' : x < 0.24 * k ? 'courses' : x > 1 - 0.24 * k ? 'visite' : 'maison'; };
    const sortSoir = a => a.age >= 18 && a.age < 78 && !a.enfants && !a.nuit && alea(a.id, 20) < (0.03 + 0.24 * a.p.extra) * (jourSem() === 4 || jourSem() === 5 ? 1.9 : 1) * (a.age > 60 ? 0.45 : 1) * envie() * (mouille(19.5, 23) > 0.2 ? 0.68 : 1);
    // Heure qui convient pour une sortie : l'heure voulue, sinon un créneau plus favorable, sinon rien
    function creneau(a, voulu, k) {
      const m = temps3.m, brave = alea(a.id, k) < a.tolerance * 0.5; let motif = '';
      const gene = h => mouille(h, h + 1.5) > 0.2 && !brave ? (m.neige ? 'neige' : m.orage ? 'orage' : 'pluie') : Math.max(temperature(m, h), temperature(m, h + 2)) > (a.fragile ? 30 : brave ? 99 : 33) ? 'chaleur' : a.fragile && !brave && temperature(m, h) < 1 ? 'froid' : '';
      motif = gene(voulu); if (!motif) return { h: voulu };
      if (alea(a.id, k + 1) < 0.55) for (let d = 1; d < 9; d++) for (const h of [voulu + d, voulu - d]) if (h >= 9 && h <= 19 && !gene(h)) return { h, motif };
      return { h: null, motif };
    }
    const duree = (de, vers, vit, idr) => longueur(de.dx, de.dz, trajet({ k: 'd', site: de }, vers, idr)) / vit;
    const PAS_ENFANT = 1.15;
    function proche(a, ok, k) { // un proche vivant, qui habite ailleurs, parmi les liens les plus forts et la famille
      const p = a.p, vus = new Set(), l = [];
      const liens = Object.keys(p.ties).map(Number).sort((x, y) => p.ties[y] - p.ties[x]).slice(0, 8);
      for (const id of [...p.parents, ...p.children, ...liens]) { const b = agents.get(id); if (b && !vus.has(id) && b.age >= 18 && b.lot !== a.lot && ok(b)) { vus.add(id); l.push(b); } }
      return l.length ? l[Math.floor(alea(a.id, k) * l.length)] : null;
    }
    function programme(a, enfants, meneur) {
      const h = hor.secondes, u = hor.L / JOUR_S, al = k => alea(a.id, k), ecole = lieux['École'], prog = a.prog = [a.nuit ? { t: 0, site: a.dest, motif: 'nuit' } : { t: 0, site: a.lot, motif: '' }];
      const m = temps3.m, we = weekend(), FIN = 1060 * u; a.notes = [];
      let fin = h(a.nuit ? 5.8 : 5.5), ici = prog[0].site;
      const aller = (site, o) => { // o.t = départ, ou o.arr = heure d'arrivée visée
        if (site === ici) return; const vit = o.vit || a.vit, idr = o.idr || a.id, d = duree(ici, site, vit, idr), dep = Math.max(o.t != null && o.arr != null ? Math.max(o.t, o.arr - d) : o.t ?? o.arr - d, fin + (prog.length > 1 ? 6 : 0));
        prog.push({ t: dep, site, motif: o.motif || '', qui: o.qui, vit, idr, sac: o.sac, ecart: o.ecart, avec: o.avec }); fin = dep + d; ici = site;
      };
      const magasin = k => { const m = lieux[al(k) < 0.5 ? 'Supermarché' : 'Commerces']; return m === a.dest ? lieux[m.nom === 'Commerces' ? 'Supermarché' : 'Commerces'] : m; };
      const courses = o => { aller(magasin(2), { ...o, motif: 'courses' }); };
      const rentrer = o => aller(a.lot, o || { t: fin });
      if (meneur) { // jeune enfant : même départ, même chemin et même pas que son parent
        const i = { vit: PAS_ENFANT, idr: meneur.id, ecart: meneur.enfants.indexOf(a) % 2 ? -0.75 : 0.75, qui: E.nameOf(meneur.p) };
        if (we) { for (const g of meneur.prog) if (g.avec) prog.push({ ...g, ...i, avec: false }); return; } // sortie en famille
        const m = meneur.ecole; if (!m) return;
        aller(ecole, { t: m.dep, motif: 'ecole', ...i }); if (m.rdv) rentrer({ t: m.rdv, ...i }); else rentrer({ t: h(16.4) + al(4) * 40 * u });
        return;
      }
      const noms = enfants && enfants.map(b => b.p.prenom).join(' et '), mene = { vit: PAS_ENFANT, idr: a.id, ecart: 0.001, qui: noms };
      // une sortie choisie : on la garde, on la décale ou on y renonce selon le temps
      const LIB = { promenade: 'Promenade', courses: 'Courses', visite: 'Visite' }, CAUSE = { pluie: 'la pluie', orage: 'l\'orage', neige: 'la neige', chaleur: 'la chaleur', froid: 'le froid' };
      const sortir = (site, voulu, motif, sejour, o = {}) => {
        if (site === a.lot) return false; const c = creneau(a, voulu, o.k), d = duree(a.lot, site, o.vit || a.vit, o.idr || a.id);
        if (c.motif) a.notes.push({ h: voulu, texte: LIB[motif] + (c.h == null ? ' annulée' : ' décalée') + (motif === 'courses' ? 's' : '') + ' à cause de ' + CAUSE[c.motif] });
        if (c.h == null || Math.max(h(c.h), fin + d) + sejour * u + d > FIN) return false;
        aller(site, { ...o, arr: h(c.h), motif }); rentrer({ ...o, t: fin + sejour * u, sac: motif === 'courses', qui: o.avec && o.qui }); return true;
      };
      const soir = () => { // les plus sociables ressortent dîner ou boire un verre
        if (!sortSoir(a)) return; const site = lieux['Commerces'], d = duree(a.lot, site, a.vit, a.id), arr = Math.max(h(20 + al(21) * 1.2), fin + 12 * u + d); if (arr + 40 * u + d > FIN + 40 * u) return;
        const b = proche(a, x => sortSoir(x) && x.dest !== site, 22);
        aller(site, { arr, motif: 'sortie', qui: b && E.nameOf(b.p) }); rentrer({ t: Math.max(fin + 40 * u, Math.min(h(22 + al(23) * 1.7), FIN + 30 * u - d)) });
      };
      a.ecole = null;
      if (a.nuit) {
        rentrer({ t: h(5.8) + al(4) * 15 * u });
        if (enfants && !we) { aller(ecole, { arr: h(8.4), motif: 'accompagne', ...mene }); a.ecole = { dep: prog[prog.length - 1].t, rdv: null }; rentrer({ t: fin + 8 }); chercher(); }
        else if (al(7) < 0.35) sortir(magasin(2), 16.5, 'courses', 35, { k: 30 });
        aller(a.dest, { arr: h(20.6 + al(5) * 0.6), motif: 'nuit' }); return;
      }
      if (enfants && !we) { aller(ecole, { arr: h(8.1 + a.o * 0.5), motif: 'accompagne', ...mene }); a.ecole = { dep: prog[1].t, rdv: null }; }
      function chercher() { // retour de l'école, si le parent peut y être à temps
        const d = duree(ici, ecole, a.vit, a.id), R = Math.max(h(16.3) + al(5) * 50 * u, fin + 20 * u + d); if (R > h(20)) return false;
        aller(ecole, { arr: R, motif: 'chercher', qui: noms }); a.ecole.rdv = fin + 8; rentrer({ t: a.ecole.rdv, ...mene }); return true;
      }
      if (a.dest) {
        const famille = enfants && !we;
        aller(a.dest, famille ? { t: fin + 8, motif: 'travail' } : { arr: h(8 + a.o), motif: a.p.statut === 'actif' ? 'travail' : 'ecole' });
        if (famille && chercher()) return;
        const dm = duree(a.dest, a.lot, a.vit, a.id), depart = Math.max(h(15), h(17.8 + a.o2 * 2.6) - dm, fin + 40 * u), choix = enfants ? 'maison' : soiree(a);
        if (!enfants && sortSoir(a) && a.dest !== lieux['Commerces']) { // directement après le travail ou les cours
          const site = lieux['Commerces'], d2 = duree(site, a.lot, a.vit, a.id), b = proche(a, x => sortSoir(x) && x.dest !== site, 22);
          aller(site, { t: depart, arr: h(19.6), motif: 'sortie', qui: b && E.nameOf(b.p) }); rentrer({ t: Math.max(fin + 40 * u, Math.min(h(21.8 + al(23) * 1.9), FIN + 30 * u - d2)) }); return;
        }
        if (choix === 'visite') {
          const tient = b => depart + duree(a.dest, b.lot, a.vit, a.id) + 45 * u + duree(b.lot, a.lot, a.vit, a.id) < FIN + 20 * u; // rentrer vers minuit au plus tard
          const b = proche(a, x => !x.nuit && soiree(x) === 'maison' && !sortSoir(x) && tient(x), 3);
          if (b) { const d2 = duree(b.lot, a.lot, a.vit, a.id); aller(b.lot, { t: depart, motif: 'visite', qui: E.nameOf(b.p) }); rentrer({ t: Math.max(fin + 45 * u, Math.min(h(22.6), FIN - d2)) }); return; }
        }
        if (choix === 'courses' && depart + (duree(a.dest, magasin(2), a.vit, a.id) + duree(magasin(2), a.lot, a.vit, a.id)) < h(21)) { courses({ t: Math.max(h(15), depart - 40 * u) }); rentrer({ t: fin + (35 + al(6) * 25) * u, sac: true }); soir(); return; }
        rentrer({ t: depart }); soir(); return;
      }
      if (a.age < 16) return;
      // journée libre : courses, promenade, visites ; plus souvent dehors le week-end et par beau temps
      const beau = m.couvert < 0.4 && m.max > 16, k = envie();
      if (enfants && we) { // en famille au parc
        if (al(7) < 0.62 * k) sortir(lieux['Parc'], 10 + al(9) * 5, 'promenade', 60 + al(6) * 50, { k: 30, ...mene, avec: true });
        if (al(8) < 0.3) sortir(magasin(2), 16.5, 'courses', 30, { k: 34 }); return;
      }
      if (enfants) { if (al(7) < 0.5) { courses({ t: fin + 8 }); rentrer({ t: fin + (30 + al(6) * 25) * u, sac: true }); } else rentrer({ t: fin + 8 }); chercher(); return; }
      if (al(7) < (a.parc || we ? 0.78 : 0.66) * k) {
        if (al(8) < (a.parc ? 0.85 : beau ? 0.55 : 0.32)) sortir(lieux['Parc'], 9.4 + al(9) * 4.5, 'promenade', 45 + al(6) * 60, { k: 30 });
        else sortir(magasin(2), 9.3 + al(9) * 3.5, 'courses', 30 + al(6) * 25, { k: 30 });
      }
      if (al(10) < (we ? 0.6 : 0.48) * k) { // chez quelqu'un qui reste chez soi, sinon au parc
        const b = proche(a, x => !x.dest && !x.enfants && alea(x.id, 10) >= (we ? 0.6 : 0.48) * k, 11);
        if (b) sortir(b.lot, 15.8 + al(12) * 1.8, 'visite', 55 + al(13) * 50, { k: 32, qui: E.nameOf(b.p) }); else if (beau) sortir(lieux['Parc'], 15.8 + al(12) * 1.8, 'promenade', 50 + al(13) * 50, { k: 32 });
      }
      soir();
    }
    function etape(a) { let i = a.prog.length - 1; while (i > 0 && a.prog[i].t > t) i--; return i; }
    // Dehors ou à l'intérieur une fois arrivé, selon le lieu, l'heure et le temps qu'il fait
    function veutDehors(a) {
      const h = hor.heure(t), s = a.but, m = a.seg?.motif, w = temps3; if (m === 'accompagne' || m === 'chercher' || s.nom === 'Parc') return true;
      let p = s.type === 'lieu' ? (m === 'courses' || m === 'sortie' ? 0.55 : m === 'nuit' ? 0.15 : s.dehors) : a.age >= 4 && h > 8.5 && h < Math.min(21.5, w.m.coucher + 0.3) ? (m === 'visite' ? 0.6 : 0.3) : 0;
      if (w.pluie > 0.15) p *= s.nom === 'Port' ? 0.4 : 0; else if (w.neige > 0.15 || w.sol > 0.3) p *= a.age >= 4 && a.age < 14 ? 1.4 : 0.25;
      if (w.temp < 10) p *= m === 'sortie' ? 0.2 : s.nom === 'École' ? 0.9 : 0.5; else if (w.temp > 18 && w.temp < 29 && w.couvert < 0.4) p *= 1.3;
      if (w.temp > 31) p *= a.fragile ? 0.05 : 0.3; if (w.brume > 0.6) p *= 0.6;
      return a.o3 < p;
    }
    const enPlace = a => { a.dehors = veutDehors(a); };
    const allure = a => { // on presse le pas sous l'eau, on ralentit sur la neige ou par forte chaleur
      const w = temps3, groupe = a.seg?.vit === PAS_ENFANT; let k = 1;
      if (w.pluie > 0.15) k = groupe ? 1.12 : a.parapluie || a.age > 68 ? 1.1 : 1.45;
      if (w.sol > 0.3) k *= 0.88; if (w.temp > 31) k *= groupe ? 0.92 : a.fragile ? 0.78 : 0.92; return k;
    };
    const dansZone = z => ({ x: lerp(z.x0, z.x1, Math.random()), z: lerp(z.z0, z.z1, Math.random()) });
    const degage = (x, z, q) => { const l = Math.hypot(q.x - x, q.z - z), n = Math.ceil(l / 0.5); for (let i = 1; i <= n; i++) if (!foule.libre(x + (q.x - x) * i / n, z + (q.z - z) * i / n, 0.3)) return false; return true; };
    function point(a, z, dela) { let q; for (let i = 0; i < 12; i++) { q = dansZone(z); if (foule.libre(q.x, q.z, 0.32) && (!dela || degage(a.x, a.z, q))) return q; } return dela ? null : q; }
    function partir(a, seg) {
      const but = seg.site; a.seg = seg; a.vitSeg = seg.vit || a.vit; a.ecart = seg.ecart ?? (a.o - 0.5) * 1.7;
      const de = a.etat === 'marche' ? (() => { const q = a.pts[a.i]; return q.k === 'd' ? { k: 'd', site: q.site } : { k: q.k, x: a.x, z: a.z, r: q.r, s: q.s }; })() : { k: 'd', site: a.but };
      a.pts = trajet(de, but, seg.idr || a.id); a.i = 0; a.but = but; a.etat = 'marche'; a.dehors = true; a.cible = null;
    }
    function poserAgent(a) { // place un habitant là où il doit être à l'instant t
      const i = etape(a), seg = a.prog[i], but = seg.site; a.etat = 'la'; a.but = but; a.seg = seg; a.cible = null; a.pause = Math.random() * 8;
      const dep = i > 0 ? a.prog[i - 1].site : null, ecoule = t - seg.t;
      if (dep && ecoule < duree(dep, but, seg.vit, seg.idr)) {
        a.but = dep; a.x = dep.dx; a.z = dep.dz; partir(a, seg); avancer(a, ecoule * a.vitSeg);
      } else { enPlace(a); const q = a.dehors ? point(a, but.zone) : { x: but.dx, z: but.dz }; a.x = q.x; a.z = q.z; }
      a.rx = a.x; a.rz = a.z; a.fx = a.fz = 0; if (a.etat === 'marche' || a.dehors) foule.sortir(a, a.rayon || 0.25);
    }
    function avancer(a, d) {
      while (d > 0 && a.i < a.pts.length) {
        const q = a.pts[a.i], dx = q.x - a.x, dz = q.z - a.z, l = Math.hypot(dx, dz);
        if (l <= d) { a.x = q.x; a.z = q.z; a.i++; d -= l; } else { a.x += dx / l * d; a.z += dz / l * d; d = 0; }
      }
      if (a.i >= a.pts.length) { a.etat = 'la'; a.pts = []; a.i = 0; enPlace(a); a.pause = 1; return true; }
    }

    let dateDe = null;
    function nouveauJour() {
      temps3.m = meteo(graine, dateScene); const h = dateScene > 0 ? meteo(graine, dateScene - 1) : null;
      temps3.veille = h && h.neige && temps3.m.max < 6 && !temps3.m.humide ? 0.6 : 0; ciel3(hor.heure(t), 0);
    }
    function synchroniser(tout) {
      if (jourN !== dateDe) { dateScene = hor.synchro ? jourN : Math.max(S.day, dateDe == null ? 0 : dateScene + 1); dateDe = jourN; nouveauJour(); }
      const vus = new Set();
      for (const l of lots) l.charge = 0;
      const utiles = new Map();
      for (const p of S.people) if (p.alive) { const c = p.home.x.toFixed(5) + ':' + p.home.y.toFixed(5); if (foyers.has(c) && !utiles.has(c)) { utiles.set(c, foyers.get(c)); foyers.get(c).charge++; } }
      foyers = utiles;
      for (const p of S.people) {
        if (!p.alive) continue; vus.add(p.id);
        let a = agents.get(p.id); const neuf = !a;
        if (neuf) { a = creer(p); agents.set(p.id, a); }
        a.p = p; majIdentite(a); if (neuf) a.neuf = true;
      }
      for (const id of agents.keys()) if (!vus.has(id)) agents.delete(id);
      // de 3 à 10 ans, un parent du même foyer emmène l'enfant ; on préfère celui qui ne travaille pas
      const menes = new Map(), guide = new Map();
      for (const a of agents.values()) if (a.age >= 3 && a.age < 11 && (a.dest || weekend())) {
        const l = a.p.parents.map(id => agents.get(id)).filter(b => b && b.lot === a.lot && b.age >= 18).sort((x, y) => x.nuit - y.nuit || !!x.dest - !!y.dest || x.id - y.id);
        if (l[0]) { guide.set(a, l[0]); if (!menes.has(l[0])) menes.set(l[0], []); menes.get(l[0]).push(a); }
      }
      for (const a of agents.values()) a.enfants = menes.get(a) || null;
      // les adultes d'abord : le programme d'un enfant dépend de celui de son parent
      const base = a => a.lot.id + '/' + (a.dest?.nom || '') + '/' + (a.age >= 16) + (a.age >= 18);
      for (const enfant of [false, true]) for (const a of agents.values()) {
        if (guide.has(a) !== enfant) continue;
        const g = guide.get(a), e = menes.get(a), cle = jourN + ':' + dateScene + base(a) + (g ? '>' + g.id + g.cle : '') + (e ? '<' + e.map(b => b.id) : '');
        if (cle !== a.cle) { a.cle = cle; programme(a, e, g); }
        if (a.neuf || tout) { a.neuf = false; poserAgent(a); }
      }
      dernierJour = S.day; vitresA = -1;
    }

    // Corps en formes simples, un maillage répété par partie du corps
    const MAXP = 1600, corps = {};
    const cyl = (r0, r1, h, y, n = 7) => new T.CylinderGeometry(r0, r1, h, n).translate(0, y, 0);
    const pieces = R.corps, matCorps = R.matiere(new T.MeshLambertMaterial({ vertexColors: true }), { absolu: true });
    for (const [n, g] of Object.entries(pieces)) {
      const m = new T.InstancedMesh(g, matCorps, MAXP); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.castShadow = !['main', 'pied', 'sac', 'tel', 'manche', 'visage'].includes(n); m.receiveShadow = true; scene.add(m); corps[n] = m;
    }
    function piece(n, X, Y, Z, c, s, k, px, py, pz, a, couleur) { // position, cap, échelle, pivot, rotation avant-arrière
      const m = corps[n], i = m.count++; if (i >= MAXP) { m.count = MAXP; return; }
      const e = m.instanceMatrix.array, o = i * 16, sa = Math.sin(a), ca = Math.cos(a);
      e[o] = c * k; e[o + 1] = 0; e[o + 2] = -s * k; e[o + 3] = 0;
      e[o + 4] = s * sa * k; e[o + 5] = ca * k; e[o + 6] = c * sa * k; e[o + 7] = 0;
      e[o + 8] = s * ca * k; e[o + 9] = -sa * k; e[o + 10] = c * ca * k; e[o + 11] = 0;
      e[o + 12] = X + (c * px + s * pz) * k; e[o + 13] = Y + py * k; e[o + 14] = Z + (-s * px + c * pz) * k; e[o + 15] = 1;
      const q = col(couleur), u = m.instanceColor.array; u[i * 3] = q.r; u[i * 3 + 1] = q.g; u[i * 3 + 2] = q.b;
    }

    // Vrais modèles humains, chargés peu à peu ; les silhouettes simples ci-dessus servent en attendant (ou hors connexion)
    const perso = root.Personnages3D ? root.Personnages3D(T, R, scene, mobile) : null;
    const claires = { jeuneF: ['f01', 'f08', 'f14', 'f17', 'f03', 'f12'], F: ['f01', 'f05', 'f07', 'f08', 'f14', 'f15', 'f02', 'f09', 'f03'], mureF: ['f09', 'f02', 'fb3', 'f15', 'f05'], vieuxF: ['fb2', 'fb3', 'f09', 'f02'], jeuneM: ['m01', 'm06', 'm16', 'm11'], M: ['m02', 'm06', 'm11', 'm16', 'm01', 'ml1'], mureM: ['m02', 'm14', 'm05', 'm03'], vieuxM: ['m03', 'm05', 'mb7', 'm14'] };
    const FROID = { fm1: 'fm2', f08: 'f07', f17: 'f01', f03: 'f05', m01: 'm02', m11: 'm06', m16: 'm06' }; // tenue d'été, tenue d'hiver
    const HABITS = [0x8c2f2b, 0x2f4a6b, 0x46604a, 0xd8d2c4, 0x35383d, 0x7a8a99, 0xb08a4c, 0x6b3f52, 0x3f6f78, 0xb9654a, 0x9a9c94, 0x57462f].map(c => new T.Color(c)), POILS = [0x17110d, 0x2b1c12, 0x452b19, 0x6e4a2a, 0x8a6038, 0x5a2c17].map(c => new T.Color(c)), GRIS = [0x8d8a86, 0xb9b6b1, 0x6f6a65].map(c => new T.Color(c));
    function modeleDe(a) { // âge, sexe, origine de la famille, métier et milieu : toujours le même pour une même personne
      const p = a.p, F = p.sex === 'F', f = Math.floor(hash(hashTxt(p.nom)) * 5), noire = f === 4, mate = f === 3, o = a.o2, choix = l => l[Math.floor(o * l.length) % l.length]; let id;
      if (a.age < 13) id = F ? (mate ? 'ef2' : 'ef1') : noire || mate ? 'em2' : 'em1';
      else if (p.job === 'Hôpital' && a.o3 < 0.55) id = F ? (noire || mate ? 'fm1' : a.o < 0.6 ? 'fm2' : 'fm1') : 'mm1';
      else if ((p.job === 'Usine Delmas' || p.job === 'Port') && !F && a.o3 < 0.6) id = noire ? 'mc3' : 'mc5';
      else if (a.age > 22 && a.age < 66 && (p.cls === 2 || p.job === 'Banque' || p.job === 'Bureaux Horizon') && a.o3 < 0.6) id = F ? (noire || mate ? 'fb1' : a.age > 48 ? 'fb2' : 'fb3') : noire || mate ? 'mb5' : 'mb2';
      else if (noire) id = F ? 'fb1' : o < 0.55 ? 'm12' : 'm04';
      else if (mate) id = F ? (o < 0.4 ? 'f06' : 'fm1') : o < 0.6 ? 'm17' : 'mb5';
      else id = choix(claires[(a.age < 24 ? 'jeune' : a.age > 62 ? 'vieux' : a.age > 45 ? 'mure' : '') + (F ? 'F' : 'M')]);
      if (id === 'fm1' && p.job !== 'Hôpital') id = 'fb1';
      if (temps3.m.max < 15 && FROID[id]) id = FROID[id];
      a.modele = id; a.ton = a.o < 0.3 ? null : HABITS[Math.floor(a.o3 * HABITS.length)];
      a.toison = a.age > 66 || (a.age > 54 && a.o < 0.5) ? GRIS[Math.floor(a.o2 * 3)] : noire || mate ? POILS[0] : a.o3 < 0.35 ? null : POILS[Math.floor(hash(a.id * 17 + 3) * 6)];
    }
    // Deux personnes arrêtées l'une près de l'autre se tournent et se parlent
    let prochainCercle = 0;
    function cercles() {
      if (temps < prochainCercle) return; prochainCercle = temps + 1.5; const l = []; for (const a of agents.values()) { a.vis = null; if (a.vu && a.anim < 0.2 && a.age > 3) l.push(a); }
      for (const a of l) { if (a.vis) continue; let b = null, bd = 2.6; for (const c of l) { if (c === a || c.vis) continue; const d = Math.hypot(c.rx - a.rx, c.rz - a.rz); if (d < bd) { bd = d; b = c; } } if (b) { a.vis = b; b.vis = a; } }
    }
    const mains = new T.Vector3();
    function incarner(a, dt, dist, pp) {
      if (!a.modele) modeleDe(a); const e0 = perso.modeles.get(a.modele), w = temps3, enfant = a.modele[0] === 'e';
      const marche = a.anim > (a.clip && a.clip.startsWith('marche') ? 0.35 : 0.5), tour = Math.floor(temps / 14 + a.o * 9) % 5;
      const clip = marche ? (pp ? 'marcheP' : a.seg.sac && a.etat === 'marche' ? 'marcheS' : 'marche') : pp ? 'idleP' : a.vis ? ((a.id < a.vis.id) === (tour % 2 > 0) ? 'parle' : 'ecoute') : a.age > 11 && a.age < 60 && a.o2 > 0.45 && tour === 1 ? 'tel' : 'idle';
      if (a.clip !== clip) { a.clip2 = a.clip; a.phase2 = a.phase1; a.clip = clip; a.fondu = a.clip2 ? 1 : 0; a.phase1 = clip.startsWith('marche') && a.clip2?.startsWith('marche') ? a.phase1 : a.o; }
      a.fondu = Math.max(0, (a.fondu || 0) - dt * 3.2);
      // Le modèle fait environ 1,75 m (1,43 m pour un enfant) : on l'ajuste à la taille de la personne
      const reel = a.taille * (enfant ? 1.24 : a.age < 18 ? 1.02 : 1), k = reel * clamp(dist / 70, 1, 2);
      if (e0?.etat === 'pret') a.phase1 += clip.startsWith('marche') ? dt * Math.max(0.5, a.pasV || 0) / (perso.foulee(e0) * reel) : dt / perso.duree(e0, clip);
      if (a.vis && !marche) { let g = Math.atan2(a.vis.rx - a.rx, a.vis.rz - a.rz) - a.cap; g = Math.atan2(Math.sin(g), Math.cos(g)); a.cap += g * (1 - Math.exp(-dt * 3)); }
      const e = perso.dessiner({ id: a.modele, x: a.rx, y: 0.15, z: a.rz, cap: a.cap, k, dist, clip, phase: a.phase1 || 0, clip2: a.clip2, phase2: a.phase2 || 0, fondu: a.fondu, haut: a.ton, poil: a.toison });
      if (!e) return false;
      if (dist < 70 && pieds.count < 400) poseM(pieds, pieds.count++, a.rx, 0.165, a.rz, a.cap, 0.75 * k, 1, (marche ? 1.15 : 0.7) * k);
      if (clip === 'tel' && dist < 30 && a.fondu < 0.4) { const h = e.os.mains.tel, c = Math.cos(a.cap), s = Math.sin(a.cap); piece('tel', a.rx, 0.15, a.rz, c, s, k, h.x + 0.03, h.y + 0.06, h.z + 0.07, 0.95, 0x17191c); }
      if (pp || clip === 'marcheS') { // l'objet suit la main du modèle
        const h = mains.copy(e.os.mains[clip]), c = Math.cos(a.cap), s = Math.sin(a.cap);
        if (pp) { const q = TOILES[Math.floor(a.o * 6)], kp = k * 1.05; piece('parapluie', a.rx, 0.15, a.rz, c, s, kp, h.x, h.y + 0.3, h.z + 0.02, 0.06, q); if (dist < 60) piece('manche', a.rx, 0.15, a.rz, c, s, kp, h.x, h.y + 0.3, h.z + 0.02, 0.06, 0x3c3f45); }
        else if (dist < 110) piece('sac', a.rx, 0.15, a.rz, c, s, k, h.x, h.y + 0.62, h.z, Math.sin(a.phase1 * 6.28) * 0.06, a.o < 0.5 ? 0xf2efe6 : 0x4c8a5b);
      }
      return true;
    }

    let nPas = 0; const presents = [], sorties = [];
    function habitants(dt) {
      for (const n in corps) corps[n].count = 0;
      perso?.debut(); pieds.count = 0; cercles(); presents.length = sorties.length = 0; nPas++;
      // 1. Où chacun veut aller
      for (const a of agents.values()) {
        const v = a.prog[etape(a)];
        if (v.site !== a.but) partir(a, v); else if (v !== a.seg) { a.seg = v; if (a.etat === 'la') enPlace(a); }
        if (!a.vu && (a.etat === 'marche' || a.dehors)) { // à la porte, on sort l'un après l'autre
          if (!sansCollision && a.file < 6 && (foule.occupe(a.x, a.z, 0.55) || sorties.some(q => Math.hypot(q.x - a.x, q.z - a.z) < 0.55))) { a.file += dt; a.rx = a.x; a.rz = a.z; continue; }
          a.file = 0; sorties.push({ x: a.x, z: a.z });
        }
        let bouge = 0, ox = 0, oz = 0, ux = a.ux, uz = a.uz, reste = 9, large = 1.9; const deja = a.vu;
        if (a.etat === 'marche') {
          const q = a.pts[a.i]; bouge = a.vitSeg * allure(a); const dx = q.x - a.x, dz = q.z - a.z, l = Math.hypot(dx, dz); if (l > 0.02) { ux = dx / l; uz = dz / l; } reste = l + (a.i < a.pts.length - 1 ? 0.6 : 0.1);
          avancer(a, bouge * dt); if (q.k === 'h') oz = a.ecart; else if (q.k === 'v') ox = a.ecart;
        } else if (a.dehors) { // flâne dans la cour, sur le parvis ou au jardin
          if (a.cible) { const dx = a.cible.x - a.x, dz = a.cible.z - a.z, l = Math.hypot(dx, dz), v = a.cible.fin ? 1.9 : 0.8, d = v * dt; if (l > 0.02) { ux = dx / l; uz = dz / l; } reste = l; large = 3; if (l <= d) { if (a.cible.fin) a.dehors = false; a.cible = null; a.pause = 5 + Math.random() * 16; } else { a.x += dx / l * d; a.z += dz / l * d; bouge = v; } }
          else if ((a.pause -= dt) < 0) { a.cible = veutDehors(a) ? point(a, a.but.zone, true) : { x: a.but.dx, z: a.but.dz, fin: true }; if (!a.cible) a.pause = 2; }
          if (temps3.pluie > 0.15 && !a.cible?.fin && Math.random() < dt * 0.6 && !veutDehors(a)) a.cible = { x: a.but.dx, z: a.but.dz, fin: true }; // file se mettre à l'abri
        }
        a.vu = a.etat === 'marche' || a.dehors; if (!a.vu) { a.x = a.rx = a.but.dx; a.z = a.rz = a.but.dz; a.fx = a.fz = 0; a.vit2 = 0; a.pause -= dt; if (a.pause < -20) { a.pause = 0; enPlace(a); } continue; }
        if (!deja) a.force = 0;
        a.ux = ux; a.uz = uz; a.vit2 = bouge; a.groupe = a.seg.idr ?? a.id; a.pasV = bouge; const bx = a.x + ox, bz = a.z + oz; // (fx, fz) : écart en cours, il change en douceur, aussi dans les virages
        // 2. De combien s'écarter pour passer, réévalué une image sur trois
        if (!bouge) a.vise = 0; else if (sansCollision) a.vise = 0; else if ((nPas + a.id) % 3 === 0) { const e = foule.ecart(a, bx, bz, ux, uz, a.rayon, large, bouge, reste, (a.fx - ox) * uz - (a.fz - oz) * ux); if (e !== null) a.vise = e; }
        const ex = ox + uz * a.vise - a.fx, ez = oz - ux * a.vise - a.fz, el = Math.hypot(ex, ez), pas = Math.min(el, dt * (bouge ? 0.95 * Math.max(1, bouge) : 0.6)); if (el > 1e-4) { a.fx += ex / el * pas; a.fz += ez / el * pas; }
        a.ax = a.rx; a.az = a.rz; const tx = a.x + a.fx, tz = a.z + a.fz, f = 1 - Math.exp(-dt * 5);
        a.retard = Math.hypot(tx - a.rx, tz - a.rz) > 1.6 && deja ? a.retard + dt : 0; if (a.retard > 1.5) a.force = 1.5; a.force = Math.max(0, a.force - dt); // vraiment coincé : on le laisse rejoindre son trajet
        const dl = Math.hypot(tx - a.rx, tz - a.rz) * f, fr = deja && !sansCollision ? f * Math.min(1, dt * (bouge * 1.5 + 0.8) / (dl || 1)) : f; // il presse le pas pour rattraper son retard, sans glisser
        a.rx += (tx - a.rx) * fr; a.rz += (tz - a.rz) * fr; presents.push(a);
      }
      // 3. Personne ne traverse personne, ni les murs, ni le mobilier
      if (!sansCollision) foule.separer(presents);
      for (const a of presents) {
        const dx = a.rx - a.ax, dz = a.rz - a.az, l = Math.hypot(dx, dz), bouge = a.vit2;
        if (!bouge && l > 1e-4 && !sansCollision) { a.x = a.rx; a.z = a.rz; a.fx = a.fz = 0; } // arrêté puis bousculé : il reste où il est
        if (bouge && l > dt * 0.15) { let e = Math.atan2(dx, dz) - a.cap; e = Math.atan2(Math.sin(e), Math.cos(e)); a.cap += e * (1 - Math.exp(-dt * 7)); }
        a.anim += ((bouge ? 1 : 0) - a.anim) * (1 - Math.exp(-dt * 8)); a.phase += dt * (bouge || 0.6) * 4.6 / a.taille;
        dessiner(a, dt);
      }
      perso?.fin(); pieds.instanceMatrix.needsUpdate = true;
      for (const n in corps) { corps[n].instanceMatrix.needsUpdate = true; corps[n].instanceColor.needsUpdate = true; }
    }
    let sansCollision = false; // pour comparer avant / après
    const BONNETS = [0xc9452f, 0x2f5d6b, 0xe8e2d4, 0x5d4a6b, 0x3c3f45], TOILES = [0x23282e, 0xc9452f, 0x2d6ea3, 0xe0b23c, 0x4c8a5b, 0x5d4a6b];
    function dessiner(a, dt) {
      const dist = Math.hypot(a.rx - cam.position.x, cam.position.y, a.rz - cam.position.z);
      if (perso && perso.etat !== 'absent' && incarner(a, dt, dist, (temps3.pluie > 0.12 || temps3.neige > 0.12) && a.parapluie)) return;
      const k = a.taille * clamp(dist / 70, 1, 2), c = Math.cos(a.cap), s = Math.sin(a.cap), pas = Math.sin(a.phase) * 0.55 * a.anim;
      const X = a.rx, Z = a.rz, Y = 0.15 + Math.abs(Math.cos(a.phase)) * 0.035 * a.anim, vo = a.age > 74 ? 0.16 : temps3.vent > 0.7 ? 0.1 : 0.02;
      const w = temps3, eau = w.pluie > 0.12 || w.neige > 0.12, pp = eau && a.parapluie, capuche = eau && !pp, bonnet = !capuche && w.temp < 7 && a.o3 < 0.65, chaud = w.temp > 21;
      const poil = capuche ? (a.age < 12 ? 0xf2c230 : a.haut) : bonnet ? BONNETS[Math.floor(a.o2 * 5)] : a.poil, haut = capuche && a.age < 12 ? 0xf2c230 : a.haut;
      piece('bassin', X, Y, Z, c, s, k, 0, 0.88, 0, 0, a.pantalon);
      piece('torse', X, Y, Z, c, s, k, 0, 0.9, 0, vo, haut);
      if (w.temp < 12 || capuche) piece('manteau', X, Y, Z, c, s, k, 0, 0.94, 0, 0, haut);
      piece('jambe', X, Y, Z, c, s, k, 0.095, 0.86, 0, pas, a.pantalon); piece('jambe', X, Y, Z, c, s, k, -0.095, 0.86, 0, -pas, a.pantalon);
      const kt = a.age < 13 ? k * 1.22 : k, ht = 1.7 * k / kt - (kt > k ? 0.02 : 0), av = Math.sin(vo) * 0.75;
      piece('tete', X, Y, Z, c, s, kt, 0, ht, av, 0, a.peau); piece('cheveux', X, Y, Z, c, s, kt, 0, ht + 0.015, av - 0.012, 0, poil);
      if (dist < 45) piece('visage', X, Y, Z, c, s, kt, 0, ht, av, 0, 0xffffff);
      if (pp) { const q = TOILES[Math.floor(a.o * 6)]; piece('parapluie', X, Y, Z, c, s, k * 1.08, 0.12, 1.42, 0.12, 0.08, q); if (dist < 60) piece('manche', X, Y, Z, c, s, k * 1.08, 0.12, 1.42, 0.12, 0.08, 0x3c3f45); }
      if (a.p.sex === 'F' && a.o2 < 0.8 && !capuche) piece('long', X, Y, Z, c, s, kt, 0, ht - 0.1, av - 0.12, 0, a.poil);
      if (dist < 110) {
        piece('pied', X, Y, Z, c, s, k, 0.095, 0.86, 0, pas, 0x2a2523); piece('pied', X, Y, Z, c, s, k, -0.095, 0.86, 0, -pas, 0x2a2523);
        const bd = pp ? -1.9 : -pas * 0.8, tb = chaud ? a.peau : haut;
        piece('bras', X, Y, Z, c, s, k, 0.208, 1.42, 0, bd, tb); piece('bras', X, Y, Z, c, s, k, -0.208, 1.42, 0, pas * 0.8, tb);
        piece('main', X, Y, Z, c, s, k, 0.208, 1.42, 0, bd, a.peau); piece('main', X, Y, Z, c, s, k, -0.208, 1.42, 0, pas * 0.8, a.peau);
        if (chaud) { piece('courte', X, Y, Z, c, s, k, 0.208, 1.42, 0, bd, haut); piece('courte', X, Y, Z, c, s, k, -0.208, 1.42, 0, pas * 0.8, haut); }
        if (a.seg.sac && a.etat === 'marche') piece('sac', X, Y, Z, c, s, k, -0.3, 1.47, 0, pas * 0.4, a.o < 0.5 ? 0xf2efe6 : 0x4c8a5b);
      }
    }

    // Ombre de contact sous les pieds : elle pose les gens au sol, même par temps couvert
    const pieds = (() => {
      const n = 64, o = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const r = Math.hypot(i - 31.5, j - 31.5) / 31.5; o[(j * n + i) * 4 + 3] = 255 * Math.pow(Math.max(0, 1 - r), 1.6); }
      const t = new T.DataTexture(o, n, n); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true;
      const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, color: 0, transparent: true, depthWrite: false, opacity: 0.46, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 400);
      m.count = 0; m.frustumCulled = false; m.renderOrder = 1; m.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(m); return m;
    })();

    // Repère de la personne choisie
    const anneau = new T.Mesh(new T.RingGeometry(0.55, 0.75, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xff2f96, transparent: true, opacity: 0.95, fog: false, depthWrite: false }));
    const fleche = new T.Mesh(new T.ConeGeometry(0.22, 0.42, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color: 0xff2f96, fog: false }));
    anneau.visible = fleche.visible = false; scene.add(anneau, fleche);

    // ================= Caméra =================
    const V = { x: 366, y: 34, z: 305, cap: -0.86, inc: -0.3 };          // vol libre ; cap 0 = vers le nord (-z)
    const orbite = { cap: 0, inc: 0.3, dist: 7, geste: -99, f: new T.Vector3(), prete: false };
    const cmd = { x: 0, y: 0, haut: 0, vite: false };                   // joystick ou clavier
    const vitesse = { x: 0, y: 0, z: 0 };
    const touches = new Set();
    let choisi = null, suivi = null, W = 1, H = 1;

    const dans = (s, x, y, z, m) => x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m && y < s.y1 + m;
    function rayon(ox, oy, oz, dx, dy, dz, max) { // premier bâtiment touché
      let best = null, bt = max;
      for (const s of solides) {
        let a = 0, b = bt; let ok = true;
        for (const [o, d, lo, hi] of [[ox, dx, s.x0, s.x1], [oy, dy, 0, s.y1], [oz, dz, s.z0, s.z1]]) {
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
          let u = (lo - o) / d, v = (hi - o) / d; if (u > v) [u, v] = [v, u]; if (u > a) a = u; if (v < b) b = v; if (a > b) { ok = false; break; }
        }
        if (ok && a < bt) { bt = a; best = s; }
      }
      return best && { s: best, t: bt };
    }

    function libre(dt) {
      let x = cmd.x, y = cmd.y, h = cmd.haut, vite = cmd.vite;
      const k = c => touches.has(c);
      if (k('KeyW') || k('ArrowUp')) y += 1; if (k('KeyS') || k('ArrowDown')) y -= 1; if (k('KeyD') || k('ArrowRight')) x += 1; if (k('KeyA') || k('ArrowLeft')) x -= 1;
      if (k('KeyE') || k('Space')) h += 1; if (k('KeyQ') || k('KeyC')) h -= 1; if (k('ShiftLeft') || k('ShiftRight')) vite = true;
      const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; }
      const base = clamp(4 + V.y * 0.55, 5, 60) * (vite ? 3 : 1), s = Math.sin(V.cap), c = Math.cos(V.cap), f = 1 - Math.exp(-dt * 7);
      vitesse.x += ((s * y + c * x) * base - vitesse.x) * f; vitesse.z += ((-c * y + s * x) * base - vitesse.z) * f; vitesse.y += (h * clamp(base * 0.7, 4, 30) - vitesse.y) * f;
      deplacer(vitesse.x * dt, vitesse.y * dt, vitesse.z * dt);
      cam.position.set(V.x, V.y, V.z); cam.rotation.set(V.inc, -V.cap, 0, 'YXZ');
    }
    function deplacer(dx, dy, dz) {
      const pris = (x, y, z) => solides.some(s => dans(s, x, y, z, 0.6)), deja = pris(V.x, V.y, V.z);
      const x = clamp(V.x + dx, -160, LARG + 200), y = clamp(V.y + dy, 1.6, 260), z = clamp(V.z + dz, -160, PROF + 160);
      if (deja || !pris(x, V.y, V.z)) V.x = x; if (deja || !pris(V.x, V.y, z)) V.z = z; if (deja || !pris(V.x, y, V.z)) V.y = y;
      if (deja) V.y += 0.4;
    }

    const but3 = new T.Vector3(), cam3 = new T.Vector3();
    function suivre(dt) {
      const a = agents.get(suivi); if (!a) { arreter(); return; }
      let dist, inc = orbite.inc;
      if (a.vu) { but3.set(a.rx, 0.15 + 1.35 * a.taille, a.rz); dist = orbite.dist; }
      else { but3.set(a.but.cx, a.but.h * 0.4, a.but.cz); dist = Math.max(24 + a.but.h * 0.9, orbite.dist); inc = Math.max(inc, 0.42); }
      if (a.vu && a.anim > 0.5 && temps - orbite.geste > 3.5) { let e = a.cap + Math.PI - orbite.cap; e = Math.atan2(Math.sin(e), Math.cos(e)); orbite.cap += e * (1 - Math.exp(-dt * 0.9)); }
      if (!orbite.prete) { orbite.f.copy(but3); orbite.prete = true; orbite.k = 2.2; }
      orbite.k = Math.min(9, orbite.k + dt * 3); const f = 1 - Math.exp(-dt * orbite.k);
      const dx = Math.sin(orbite.cap) * Math.cos(inc), dy = Math.sin(inc), dz = Math.cos(orbite.cap) * Math.cos(inc);
      if (a.vu) { const r = rayon(but3.x, but3.y, but3.z, dx, dy, dz, dist); if (r && r.t > 0.3) dist = Math.max(1.6, r.t - 0.5);
        for (const q of arbres) { // passer devant le feuillage plutôt que dedans
          const ax = q.x - but3.x, az = q.z - but3.z; if (Math.abs(ax) > dist + 3 || Math.abs(az) > dist + 3) continue;
          const ay = 3.7 * q.t - but3.y, R = 2.1 * q.t, p = ax * dx + ay * dy + az * dz, e = ax * ax + ay * ay + az * az - p * p; if (p > 0 && e < R * R) { const g = p - Math.sqrt(R * R - e); if (g > 0.5 && g < dist) dist = Math.max(1.8, g - 0.4); }
        }
      }
      cam3.set(but3.x + dx * dist, Math.max(0.7, but3.y + dy * dist), but3.z + dz * dist);
      cam.position.lerp(cam3, f); orbite.f.lerp(but3, f); cam.up.set(0, 1, 0); cam.lookAt(orbite.f);
    }
    function arreter() { // la caméra libre reprend d'où elle est
      if (suivi == null) return; suivi = null;
      const d = cam.getWorldDirection(new T.Vector3()); V.x = cam.position.x; V.y = Math.max(1.6, cam.position.y); V.z = cam.position.z; V.cap = Math.atan2(d.x, -d.z); V.inc = Math.asin(clamp(d.y, -1, 1));
      vitesse.x = vitesse.y = vitesse.z = 0; opts.surSuivi?.(null);
    }

    // ---------- Gestes ----------
    const doigts = new Map(); let ecart = 0, milieu = null, parcours = 0, debut = 0;
    function regarder(dx, dy) {
      const k = 0.0042 * (mobile ? 1.15 : 1);
      if (suivi != null) { orbite.cap -= dx * k * 1.3; orbite.inc = clamp(orbite.inc + dy * k, -0.05, 1.45); orbite.geste = temps; }
      else { V.cap -= dx * k; V.inc = clamp(V.inc + dy * k, -1.5, 0.9); }
    }
    function zoomer(m) {
      if (suivi != null) orbite.dist = clamp(orbite.dist * Math.exp(-m * 0.012), 2.4, 90);
      else { const v = m * clamp(V.y * 0.012, 0.03, 0.7), ci = Math.cos(V.inc); deplacer(Math.sin(V.cap) * ci * v, Math.sin(V.inc) * v, -Math.cos(V.cap) * ci * v); }
    }
    canvas.addEventListener('pointerdown', e => {
      canvas.focus({ preventScroll: true }); try { canvas.setPointerCapture(e.pointerId); } catch {}
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (doigts.size === 1) { parcours = 0; debut = performance.now(); } else parcours = 99;
      ecart = 0; milieu = null;
    });
    canvas.addEventListener('pointermove', e => {
      const d = doigts.get(e.pointerId); if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; parcours += Math.abs(dx) + Math.abs(dy);
      if (doigts.size === 1) { if (parcours > 6) regarder(dx, dy); return; }
      const [a, b] = [...doigts.values()], l = Math.hypot(a.x - b.x, a.y - b.y), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (milieu) {
        zoomer(l - ecart);
        const mx = m.x - milieu.x, my = m.y - milieu.y, s = Math.sin(V.cap), c = Math.cos(V.cap), v = clamp(V.y * 0.004, 0.02, 0.35);
        if (suivi == null) deplacer((-c * mx + s * my) * v, 0, (-s * mx - c * my) * v); else regarder(mx / 2, my / 2);
      }
      ecart = l; milieu = m;
    });
    const lever = e => {
      if (!doigts.delete(e.pointerId)) return; milieu = null;
      if (e.type === 'pointerup' && !doigts.size && parcours <= 8 && performance.now() - debut < 600) toucher(e.clientX, e.clientY, e.pointerType !== 'mouse');
    };
    canvas.addEventListener('pointerup', lever); canvas.addEventListener('pointercancel', lever);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoomer(clamp(-e.deltaY * (e.deltaMode ? 20 : 1), -160, 160) * 0.35); }, { passive: false });
    const TOUCHES = /^(Key[WASDQEC]|Arrow\w+|Space|Shift\w+)$/;
    canvas.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || !TOUCHES.test(e.code)) return; if (suivi != null && !e.code.startsWith('Shift')) arreter(); touches.add(e.code); e.preventDefault(); });
    addEventListener('keyup', e => touches.delete(e.code)); addEventListener('blur', () => touches.clear()); canvas.addEventListener('blur', () => touches.clear());

    function toucher(cx, cy, doigt) {
      const r = canvas.getBoundingClientRect(), mx = cx - r.left, my = cy - r.top; let best = null, bd = doigt ? 34 : 20;
      for (const a of agents.values()) {
        if (!a.vu) continue; P3.set(a.rx, 0.15 + 0.95 * a.taille, a.rz); const dist = P3.distanceTo(cam.position);
        const ox = P3.x - cam.position.x, oy = P3.y - cam.position.y, oz = P3.z - cam.position.z; P3.project(cam); if (P3.z > 1 || dist > 420) continue;
        const ex = Math.max(0, Math.abs((P3.x + 1) / 2 * W - mx) - 200 / dist), ey = Math.max(0, Math.abs((1 - P3.y) / 2 * H - my) - 620 / dist), d = Math.hypot(ex, ey) + dist * 0.02;
        if (d < bd) { const c = rayon(cam.position.x, cam.position.y, cam.position.z, ox / dist, oy / dist, oz / dist, dist - 0.8); if (!c) { bd = d; best = a; } }
      }
      if (best) { opts.surHabitant(best.id); return; }
      P3.set(mx / W * 2 - 1, 1 - my / H * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      const c = rayon(cam.position.x, cam.position.y, cam.position.z, P3.x, P3.y, P3.z, 600);
      let s = c?.s.ref; if (!s && P3.y < 0) { const u = -cam.position.y / P3.y, x = cam.position.x + P3.x * u, z = cam.position.z + P3.z * u, q = lieux['Parc']; if (!c && Math.abs(x - q.cx) < 19 && Math.abs(z - q.cz) < 18) s = q; }
      if (s) opts.surBatiment(batiment(s)); else opts.surVide?.();
    }
    function batiment(s) {
      const ici = [], habitent = [], visites = [];
      for (const a of agents.values()) { if (a.lot === s) habitent.push(a.id); if (a.etat === 'la' && a.but === s) { ici.push(a.id); if (a.lot !== s) visites.push(a.id); } }
      return { type: s.type, nom: s.type === 'lieu' ? s.nom : E.QUARTIERS[s.q].nom, habitent, ici, visites };
    }

    // ---------- Étiquettes des lieux ----------
    const etiq = Object.values(lieux).map(l => { const d = document.createElement('div'); d.className = 'v3-lieu'; d.textContent = l.nom; opts.etiquettes.append(d); return { l, d, y: (l.haut || l.h + 3) + 3 }; });
    const nom = document.createElement('div'); nom.className = 'v3-nom'; opts.etiquettes.append(nom);
    function poserEtiq(d, x, y, z, max) {
      P3.set(x, y, z); const dist = P3.distanceTo(cam.position); P3.project(cam);
      const ok = P3.z < 1 && Math.abs(P3.x) < 1.1 && Math.abs(P3.y) < 1.1 && dist < max && dist > 1; d.hidden = !ok;
      if (ok) { d.style.transform = 'translate(-50%,-100%) translate(' + ((P3.x + 1) / 2 * W).toFixed(1) + 'px,' + ((1 - P3.y) / 2 * H).toFixed(1) + 'px)'; d.style.opacity = clamp(1.6 - dist / max * 1.6, 0.25, 1).toFixed(2); }
    }

    // ---------- Qualité adaptée à l'appareil ----------
    let bas = 0, qualite = 0, lent = 0, images = 0;
    function taille() {
      W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
      rendu.setPixelRatio(Math.min(devicePixelRatio || 1, [mobile ? 1.75 : 2, mobile ? 1.4 : 1.5, 1.15, 1, 0.75][qualite])); rendu.setSize(W, H, false);
      cam.aspect = W / H; cam.fov = W < H ? 68 : 56; cam.setViewOffset(W, H, 0, bas / 2, W, H);
    }
    function surveiller(dt) {
      if (dt > 0.5) return; images++; lent += dt;
      if (images < 90) return; const moy = lent / images; images = 0; lent = 0;
      if (moy > 1 / 27 && qualite < 4) { qualite++; perso?.alleger(qualite); for (const m of details) m.retire = qualite >= 2; if (qualite >= 3) soleil.castShadow = false; taille(); }
    }

    // ================= Boucle =================
    let dernier = 0;
    function image(maintenant, occupe) {
      if (!S) return;
      const brut = dernier ? (maintenant - dernier) / 1000 : 0.016; dernier = maintenant; const dt = Math.min(brut, 0.1); temps += dt;
      const avant = t; caler();
      const saut = ((t - avant) % hor.L + hor.L) % hor.L;
      if (brut > 3 && saut > 3) synchroniser(true);
      else if (jourN !== jourVu) { jourVu = jourN; synchroniser(false); }
      else if (S.day !== dernierJour && (temps - dernierMaj > 1 || dernierMaj < 0)) { dernierMaj = temps; synchroniser(false); }
      if (occupe) retard = true; // après un long recalcul, on montre la date atteinte
      else if (retard) { retard = false; if (!hor.synchro && def.ratio < 2000 && S.day - dateScene > 20) { dateDe = null; synchroniser(true); } }
      ciel3(hor.heure(t), dt); habitants(brut > 3 ? 0.016 : Math.min(brut, 0.5));
      if (suivi != null) suivre(dt); else libre(dt);
      const h = hor.heure(t), d = cam.getWorldDirection(but3), av = suivi != null ? 0 : clamp(cam.position.y * 1.2, 25, 90), l = Math.hypot(d.x, d.z) || 1;
      lumiere(h, suivi != null ? orbite.f : { x: cam.position.x + d.x / l * av, z: cam.position.z + d.z / l * av }); fenetres(h);
      circulation(dt); ambiance(); saison(dateScene);
      ciel.position.copy(cam.position); etoiles.position.copy(cam.position);
      for (let i = 0; i < bouffees.count; i++) { const f = fumees[Math.floor(i / 6)], u = (temps * 0.05 + (i % 6) / 6 + (i >= 6 ? 0.08 : 0)) % 1, r = (1 + u * 4) * Math.min(1, (1 - u) * 3); poseM(bouffees, i, f[0] - u * 16, f[1] + u * 15, f[2] + u * 5, Math.atan2(cam.position.x - f[0], cam.position.z - f[2]), r, r, r); }
      bouffees.instanceMatrix.needsUpdate = true;
      const a = choisi != null ? agents.get(choisi) : null, vis = !!a && a.vu; anneau.visible = vis; fleche.visible = vis && suivi == null; // en suivant quelqu'un, son nom est déjà dans la fiche du bas
      anneau.material.opacity = suivi == null ? 0.95 : 0.45;
      if (vis) { const k = clamp(cam.position.distanceTo(P3.set(a.rx, 1, a.rz)) / 22, 1, 7), g = clamp(k * 22 / 70, 1, 2); anneau.position.set(a.rx, 0.24, a.rz); anneau.scale.setScalar(Math.min(k, 3)); const y = 0.15 + 2.05 * a.taille * g + 0.25 * k + Math.sin(temps * 3) * 0.06 * k; fleche.position.set(a.rx, y, a.rz); fleche.scale.setScalar(k); fleche.rotation.y = temps; }
      cam.updateMatrixWorld();
      for (const e of etiq) { // au ras du sol, seuls les lieux proches et visibles gardent leur nom
        const c = cam.position, bas = c.y < 16, dx = e.l.cx - c.x, dy = e.y - c.y, dz = e.l.cz - c.z, l = Math.hypot(dx, dy, dz);
        if (bas && l < 150) { const r = rayon(c.x, c.y, c.z, dx / l, dy / l, dz / l, l); if (r && r.s.ref !== e.l) { e.d.hidden = true; continue; } }
        poserEtiq(e.d, e.l.cx, e.y, e.l.cz, bas ? 150 : 420);
      }
      if (a && suivi == null) { if (nom.textContent !== E.nameOf(a.p)) nom.textContent = E.nameOf(a.p); if (vis) poserEtiq(nom, a.rx, fleche.position.y + 0.35 * fleche.scale.x, a.rz, 900); else poserEtiq(nom, a.but.cx, a.but.h + 2.5, a.but.cz, 900); } else nom.hidden = true;
      { const k = brins.portee * 0.36; brins.visible = qualite < 3 && cam.position.y < 9; const c = cam.position; if (brins.visible) brins.viser(c.x + d.x / l * k, c.z + d.z / l * k); }
      trier(); u3.uDegage.value = suivi != null ? Math.min(12, cam.position.distanceTo(orbite.f) + 0.6) : 1; // le feuillage s'efface devant la personne suivie
      if (mobile && nImage++ % 2) rendu.shadowMap.needsUpdate = true; // sur téléphone, les ombres sont recalculées une image sur deux
      rendu.render(scene, cam);
      if (!occupe) surveiller(brut);
    }
    let nImage = 1; if (mobile) { rendu.shadowMap.autoUpdate = false; rendu.shadowMap.needsUpdate = true; }
    let dernierMaj = -1, jourVu = -1;
    function caler() {
      if (hor.synchro) { const j = Math.max(0, (Date.now() - def.startedAt) / 3600000 * def.ratio); jourN = Math.floor(j); t = (j - jourN) * hor.L; }
      else { const s = Math.max(0, (Date.now() - ancre) / 1000), n = Math.floor(s / hor.L); jourN = jourBase + n; t = s - n * hor.L; }
    }

    const ro = new ResizeObserver(taille); ro.observe(canvas); taille();

    return {
      ville(s, d) { // affiche une timeline
        if (S === s) return; S = s; def = d; hor = horloge(d.ratio); agents = new Map(); foyers = new Map(); choisi = null; arreter();
        if (!hor.synchro) { ancre = Date.now() - hor.secondes(clamp(soleilDu(s.day).lever + 0.35, 7.7, 8.6)) * 1000; jourBase = d.id.length + s.day; }
        graine = root.Meteo.graineDe(d.id); dateDe = null; dateScene = 0; dernier = 0; caler(); synchroniser(true);
      },
      image, commandes: cmd,
      degager(px) { if (px !== bas) { bas = px; cam.setViewOffset(W, H, 0, bas / 2, W, H); } }, // recentre la vue au-dessus de la fiche
      reprendre() { dernier = 0; if (S) { caler(); synchroniser(true); } taille(); },
      choisir(id) { choisi = id; if (suivi != null && suivi !== id) arreter(); },
      suivre(id) {
        if (id == null) { arreter(); return; } const a = agents.get(id); if (!a) return;
        const dx = cam.position.x - a.rx, dz = cam.position.z - a.rz; choisi = suivi = id; orbite.prete = false; orbite.dist = mobile ? 4.6 : 5; orbite.inc = 0.2;
        orbite.cap = a.anim > 0.5 ? a.cap + Math.PI : Math.atan2(dx, dz); orbite.geste = -99; opts.surSuivi?.(id);
      },
      suivi: () => suivi,
      passant() { // quelqu'un qui marche, de préférence avec encore du chemin à faire
        const l = [...agents.values()].filter(a => a.vu && a.age >= 6); if (!l.length) return null;
        const reste = a => a.etat === 'marche' ? longueur(a.x, a.z, a.pts.slice(a.i)) : 0, loin = l.filter(a => reste(a) > 90), c = loin.length ? loin : l;
        return c[Math.floor(Math.random() * c.length)].id;
      },
      activite(id) {
        const a = agents.get(id); if (!a) return '';
        const g = a.seg, q = g.qui, lieu = a.but.nom;
        if (a.etat === 'marche') {
          const s = longueur(a.x, a.z, a.pts.slice(a.i)) / a.vitSeg;
          return intitule(g, lieu) + (temps3.pluie > 0.15 ? (a.parapluie ? ', sous son parapluie' : ', presse le pas sous la pluie') : '') + (s > 50 ? ', encore ' + Math.round(s / 60 + 0.2) + ' min de marche' : ', presque sur place');
        }
        if (g.motif === 'visite') return 'En visite chez ' + q;
        if (g.motif === 'courses') return 'Fait ses courses : ' + lieu;
        if (g.motif === 'promenade') return 'Se promène au parc';
        if (g.motif === 'accompagne') return 'Dépose ' + q + ' à l\'école';
        if (g.motif === 'chercher') return 'Récupère ' + q + ' à l\'école';
        if (g.motif === 'nuit') return 'Travaille de nuit : ' + lieu;
        if (g.motif === 'sortie') return 'Passe la soirée aux Commerces' + (q ? ' avec ' + q : '');
        if (a.but.type === 'maison' && !a.dehors && (hor.heure(t) > 23 || hor.heure(t) < 5.6 || (a.nuit && hor.heure(t) < 14))) return 'Dort chez soi';
        if (a.but.type === 'maison') return a.dehors ? 'Devant chez soi' : 'Chez soi, à l\'intérieur';
        return 'Sur place : ' + lieu + (a.dehors ? '' : ' (à l\'intérieur)');
      },
      journee(id) { // les étapes du jour montré, avec leur heure de départ
        const a = agents.get(id); if (!a) return []; const n = etape(a);
        const l = a.prog.slice(1).map((g, i) => ({ h: hor.heure(Math.min(g.t, hor.L - 1)), texte: intitule(g, g.site.nom), encours: i + 1 === n }));
        return l.concat(a.notes || []).sort((x, y) => x.h - y.h);
      },
      heure: () => hor.heure(t),
      date: () => dateScene,
      ciel() { // résumé affiché sous l'heure
        const w = temps3, m = w.m, n = nuit > 0.6;
        const x = w.neige > 0.12 ? 'Neige' : w.pluie > 0.12 ? (m.orage ? 'Orage' : m.forte ? 'Forte pluie' : 'Pluie') : w.brume > 0.4 ? 'Brouillard' : m.canicule ? 'Canicule' : m.vent ? 'Vent fort' : w.couvert > 0.45 ? 'Nuageux' : n ? 'Nuit claire' : 'Soleil';
        return x + ', ' + Math.round(w.temp) + ' °C';
      },
      synchro: () => hor.synchro,
      journees: () => hor.synchro ? 1 : Math.max(1, Math.round(hor.L * def.ratio / 3600)),
      avancerHeure() { // passe au moment suivant : matin, midi, fin d'après-midi, soirée, nuit
        if (hor.synchro) return; const h = hor.heure(t), n = [7.7, 12.5, 17.2, 21.3, 23.2].find(x => x > h + 0.2) ?? 7.7;
        jourBase = jourN + (n < h ? 1 : 0);
        ancre = Date.now() - hor.secondes(n) * 1000; caler(); synchroniser(true);
      },
      _debug: { foule, set sansCollision(v) { sansCollision = v; }, avancerFoule(dt) { ancre -= dt * 1000; caler(); habitants(dt); circulation(dt); }, get S() { return S; }, get def() { return def; }, temps3, forcer(o) { Object.assign(temps3.m, o); for (const a of agents.values()) a.cle = ''; synchroniser(true); }, aller(d, h) { dateScene = d - 1; dateDe = -1; ancre = Date.now() - hor.secondes(h) * 1000; jourBase++; caler(); dateDe = jourN; dateScene = d; nouveauJour(); synchroniser(true); }, voitures: roulantes, get liste() { return [...agents.values()]; }, V, solides, lots, lieux, rendu, get t() { return t; }, get qualite() { return qualite; }, HZ, VX, PAS }
    };
  }

  function intitule(g, lieu) {
    const q = g.qui;
    switch (g.motif) {
      case 'nuit': return 'Prend son service de nuit : ' + lieu;
      case 'sortie': return 'Sort aux Commerces' + (q ? ' retrouver ' + q : '');
      case 'visite': return 'Va voir ' + q;
      case 'courses': return 'Va faire ses courses : ' + lieu;
      case 'promenade': return 'Va se promener au parc' + (q ? ' avec ' + q : '');
      case 'accompagne': return 'Emmène ' + q + ' à l\'école';
      case 'chercher': return 'Va chercher ' + q + ' à l\'école';
      case 'ecole': return 'Va en cours : ' + lieu + (q ? ', avec ' + q : '');
      case 'travail': return 'Va au travail : ' + lieu;
      default: return 'Rentre chez soi' + (q ? ' avec ' + q : g.sac ? ' avec ses courses' : '');
    }
  }

  root.Ville3D = { monter, meteo, averse, temperature, SOURCES };
})(window);
