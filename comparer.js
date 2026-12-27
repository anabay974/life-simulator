// Comparaison d'une même personne dans deux sociétés parties de la même ville avec les mêmes réglages.
//
// 1) Rejouer : les deux histoires sont recalculées depuis la fondation (le moteur redonne toujours la même), en suivant la personne.
// 2) Mesurer : pour savoir ce qu'un événement a changé, on repart de l'état de la ville juste avant, puis juste après, et on
//    rejoue la suite de nombreuses fois avec d'autres hasards. L'écart entre les deux séries est l'effet de l'événement.
//    On fait de même depuis la fondation, pour savoir ce que la personne pouvait attendre au départ.
// Rien n'est joué au-delà du jour comparé : l'avenir des timelines reste inconnu.
//
// Ce fichier lit le moteur sans le modifier. Il sert dans la page, dans un Web Worker et sous Node.
(function comparaison(root) {
  'use strict';
  const auto = typeof window === 'undefined' && typeof importScripts === 'function';
  if (auto && !root.Societe) importScripts('calibration.js', 'meteo.js', 'engine.js');
  const E = root.Societe || (require('./engine.js'), globalThis.Societe);
  const M = E.M, Y = E.Y;

  // Bilan d'une vie, jusqu'au jour comparé. « type » : comment résumer une série de vies (médiane, moyenne ou part)
  const MESURES = {
    vie: { l: 'En vie', type: 'part' },
    annees: { l: 'Années vécues en ville', type: 'moyenne' },
    couple: { l: 'Années en couple', type: 'moyenne' },
    enfants: { l: 'Enfants', type: 'moyenne' },
    revenu: { l: 'Revenu mensuel moyen, adulte', type: 'mediane' },
    patrimoine: { l: 'Dernier patrimoine connu', type: 'mediane' },
    bienetre: { l: 'Bien-être moyen', type: 'moyenne' }
  };
  const CLES = Object.keys(MESURES);

  const revenuDe = p => p.statut === 'actif' ? (p.job ? p.salaire : 650) : p.statut === 'retraité' ? p.salaire : p.statut === 'étudiant' ? 400 + [0, 250, 700][p.clsOrig] : 0;
  // État du mois, et cumuls depuis la fondation. Hors de la ville ou après un décès, rien ne s'ajoute.
  function relever(p, r) {
    r = r || { n: 0, nc: 0, na: 0, sr: 0, sb: 0, revenu: 0, patrimoine: 0, bienetre: 0, enfants: 0, vie: 1 };
    if (!p.alive) return { ...r, vie: p.death == null ? 1 : 0 };
    const rev = revenuDe(p), adulte = p.statut !== 'enfant' ? 1 : 0, b = 100 * p.happy;
    return { n: r.n + 1, nc: r.nc + (p.partner ? 1 : 0), na: r.na + adulte, sr: r.sr + (adulte ? rev : 0), sb: r.sb + b, revenu: rev, patrimoine: p.wealth, bienetre: b, enfants: p.children.length, vie: 1 };
  }
  const bilan = r => ({ vie: r.vie, annees: r.n * M / Y, couple: r.nc * M / Y, enfants: r.enfants, revenu: r.na ? r.sr / r.na : 0, patrimoine: r.patrimoine, bienetre: r.sb / Math.max(1, r.n) });
  const COURBES = ['patrimoine', 'revenu', 'bienetre'];
  const mois = S => { for (let i = 0; i < M; i++) E.step(S); };

  // ===== Événements d'une vie =====
  // Poids : importance habituelle dans une vie (choisit les événements à mesurer). Origine : d'où vient l'événement.
  const REGLES = [
    [/^Personnalité modifiée par le joueur/, 'joueur', 7, 'joueur'],
    [/^Décès \(/, 'deces', 6, 'hasard'],
    [/^Gagne au loto/, 'argent', 6, 'hasard'],
    [/^Se met en couple avec/, 'couple', 5, 'rencontre'],
    [/^Se sépare de/, 'separation', 5, 'choix'],
    [/^Perd son\/sa conjoint/, 'veuvage', 5, 'hasard'],
    [/^Obtient le bac et entre/, 'etudes', 5, 'choix'],
    [/^(Quitte l'école|Obtient un diplôme du secondaire)/, 'etudes', 5, 'choix'],
    [/^Abandonne ses études/, 'abandon', 5, 'hasard'],
    [/^Quitte la ville/, 'depart', 5, 'choix'],
    [/^Revient vivre en ville/, 'retour', 4, 'choix'],
    [/^Quitte son emploi pour élever/, 'foyer', 4, 'choix'],
    [/^Naissance de/, 'enfant', 4, 'choix'],
    [/^Perd son emploi.*faute de commandes/, 'chomage', 4, 'ville'],
    [/^Perd son emploi/, 'chomage', 4, 'hasard'],
    [/^Achète son logement/, 'logement', 4, 'choix'],
    [/^Grave maladie/, 'sante', 3, 'hasard'],
    [/^Hérite de/, 'heritage', 3, 'famille'],
    [/^Embauche à/, 'emploi', 3, 'rencontre'],
    [/^Accident de la route/, 'sante', 2.5, 'hasard'],
    [/^Mauvais placement/, 'argent', 2.5, 'hasard'],
    [/^Promotion/, 'emploi', 2.5, 'hasard'],
    [/^Se marie avec/, 'mariage', 2.5, 'choix'],
    [/^Attrape la maladie de l'épidémie/, 'sante', 2, 'ville'],
    [/^Passe aux urgences/, 'sante', 2, 'hasard'],
    [/^(Ascension|Déclassement)/, 'classe', 2, null],
    [/^Part à la retraite/, 'retraite', 2, null],
    [/^Deuil/, 'deuil', 2, 'famille'],
    [/^(Petit héritage|Cambriolage)/, 'argent', 1.5, 'hasard']
  ];
  const ORIGINES = { joueur: 'Votre modification', hasard: 'Coup du sort', rencontre: 'Rencontre', choix: 'Choix', ville: 'Histoire de la ville', famille: 'Famille' };
  function classer(t) {
    for (const [re, type, poids, origine] of REGLES) if (re.test(t)) {
      const m = /^Hérite de (\d+)/.exec(t), g = m ? +m[1] : 0;
      // Une embauche sans l'aide d'un proche n'est pas une rencontre
      return { type, poids: g > 50000 ? 5 : poids, origine: type === 'emploi' && !/grâce à/.test(t) ? 'hasard' : origine };
    }
    return { type: 'autre', poids: 0, origine: null };
  }

  // ===== 1) Rejouer une histoire en suivant tous les fondateurs =====
  // Seuls les habitants présents à la fondation existent dans les deux sociétés : ceux qui naissent ou arrivent ensuite diffèrent.
  // Une seule lecture suffit pour tous. Elle s'arrête au jour demandé, ou quand plus aucun fondateur ne peut revenir en ville.
  const PAS = 3; // un relevé tous les trois mois
  const RETOUR = 16 * Y; // au-delà, un ancien habitant ne revient plus
  const MOTS = { couple: /mettre en couple|^Choisit .* rencontrée?s?$/, separation: /^Décide de quitter (?!la ville)/, depart: /^Décide de quitter la ville/, etudes: /^Choisit des études/, enfant: /^Décide avec/, foyer: /^Quitte son emploi/, emploi: /^Choisit un emploi/, logement: /^Décide d'acheter/ };
  function* rejouer(def, jour, dire) {
    const S = E.create(def), jobs = [];
    const nomDe = id => { const q = id && S.byId.get(id); return q ? E.nameOf(q) : null; };
    for (const p of S.people) jobs.push({
      p, fini: false, log: null, choix: null, val: relever(p), suivi: [],
      vie: { id: p.id, nom: E.nameOf(p), sexe: p.sex, age: E.ageOf(S, p), cls: p.cls, statut: p.statut, edu: p.edu, traits: Object.fromEntries(Object.keys(E.REGLABLES).map(k => [k, p[k]])), partenaire: nomDe(p.partner), enfants: p.children.length, evts: [], choix: [] }
    });
    const noter = j => { for (const k of COURBES) j.suivi.push(j.val[k]); };
    const clore = j => {
      const p = j.p, v = j.vie; j.fini = true;
      Object.assign(v, { suivi: Float32Array.from(j.suivi), fin: bilan(j.val), jour: p.alive ? S.day : p.death ?? p.parti, mort: p.death != null, cause: p.cause, parti: !p.alive && p.death == null, ageFin: ((p.alive ? S.day : p.death ?? p.parti) - p.birth) / Y, clsFin: p.cls, eduFin: p.edu, statutFin: p.statut, jobFin: p.job, partenaireFin: nomDe(p.partner) });
      // Rattache à chaque événement les raisons notées le même mois
      for (const e of v.evts) { const c = MOTS[e.type] && v.choix.find(c => c.m === e.m && MOTS[e.type].test(c.q)); if (c) e.choix = { q: c.q, p: c.p, why: c.why }; }
      delete v.choix;
    };
    jobs.forEach(noter);
    let n = 0, reste = jobs.length;
    while (S.day + M <= jour && reste) {
      mois(S); n++;
      for (const j of jobs) {
        if (j.fini) continue;
        const p = j.p, L = p.log, C = p.choix;
        // Les événements portent le numéro du mois simulé, qui sert à retrouver l'état de la ville juste avant
        if (L.length) { for (let i = L.lastIndexOf(j.log) + 1; i < L.length; i++) j.vie.evts.push({ d: L[i].d, m: n, t: L[i].t, ...classer(L[i].t) }); j.log = L[L.length - 1]; }
        if (C && C.length) { for (let i = C.lastIndexOf(j.choix) + 1; i < C.length; i++) j.vie.choix.push({ ...C[i], m: n }); j.choix = C[C.length - 1]; }
        j.val = relever(p, j.val);
        if (n % PAS === 0) noter(j);
        if (p.death != null || (p.parti != null && !p.alive && S.day - p.parti > RETOUR)) { clore(j); reste--; }
      }
      if (n % 6 === 0 && dire) dire({ avance: Math.max(S.day / jour, 1 - reste / jobs.length) });
      yield;
    }
    for (const j of jobs) if (!j.fini) clore(j);
    return { jour: S.day, vies: jobs.map(j => j.vie), histoire: S.history.slice() };
  }
  // Mène un calcul jusqu'au bout, d'une traite
  const finir = g => { let r; while (!(r = g.next()).done); return r.value; };

  // ===== Choix des événements à mesurer =====
  // Les plus importants de chaque vie, sauf ceux que l'autre vie connaît aussi vers la même date, qui n'expliquent pas un écart
  function aMesurer(A, B, nb) {
    const pick = (X, Z, s) => {
      const parMois = new Map();
      for (const e of X.evts) {
        if (!e.origine || e.type === 'deces') continue; // après un décès il n'y a plus de suite à mesurer
        const pareil = z => z.type === e.type && Math.abs(z.m - e.m) <= 24 && (e.type !== 'etudes' || z.t === e.t) && e.type !== 'couple' && e.type !== 'joueur';
        const note = e.poids * (Z.evts.some(pareil) ? 0.4 : 1), g = parMois.get(e.m);
        if (!g) parMois.set(e.m, { s, m: e.m, note, e }); else if (note > g.note) { g.note = note; g.e = e; }
      }
      const pris = [], parType = {};
      for (const g of [...parMois.values()].sort((a, b) => b.note - a.note || a.m - b.m)) {
        if (pris.length >= nb || g.note < 2) break;
        if ((parType[g.e.type] || 0) >= 2) continue;
        parType[g.e.type] = (parType[g.e.type] || 0) + 1; pris.push(g);
      }
      return pris;
    };
    return [...pick(A, B, 0), ...pick(B, A, 1)].sort((a, b) => a.m - b.m || a.s - b.s).map((g, i) => ({ s: g.s, m: g.m, note: g.note, i }));
  }

  // ===== 2) Rejouer la suite avec d'autres hasards =====
  // Copie de la ville, sans ce que le moteur ne relit jamais (journaux, courbes) : plus légère à recopier
  function photo(S) {
    const g = structuredClone(E.figer({ ...S, stats: [], chron: [], history: [], def: { ...S.def } }));
    for (const q of g.S.byId.values()) { q.log = []; q.choix = undefined; }
    // Les modifications du joueur déjà faites restent ; les suivantes ne font pas partie de ce que l'on mesure
    if (g.S.def.modifs) g.S.def.modifs = g.S.def.modifs.slice(0, (g.S.faites || []).length);
    return g;
  }
  const melange = (...xs) => { let h = 2166136261; for (const x of xs) { h = Math.imul(h ^ x, 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; } return h >>> 0; };
  function* suite(g, id, jour, graine) {
    const c = structuredClone(g); c.hasard = graine;
    const S = E.degeler(c), p = S.byId.get(id);
    S.graine = melange(graine, 77) & 0xffffff; // la météo à venir fait aussi partie du hasard
    let r = g.dernier, n = 0;
    while (S.day + M <= jour && p.death == null && !(p.parti != null && !p.alive && S.day - p.parti > RETOUR)) { mois(S); r = relever(p, r); if (++n % 3 === 0) yield; }
    r = bilan(r); return CLES.map(k => r[k]);
  }

  // Prépare les photos (avant et après chaque événement, et à la fondation), puis rejoue la suite tour par tour.
  // Chaque tour ajoute une vie à chaque série ; « part » et « parts » répartissent les tours entre plusieurs calculateurs.
  function* mesurer(o, dire) {
    const photos = new Map(), cle = (s, m) => s + ':' + m;
    for (const s of [0, 1]) {
      const voulus = new Set(o.moments.filter(x => x.s === s).flatMap(x => [x.m - 1, x.m])); if (s === 0) voulus.add(0);
      if (!voulus.size) continue;
      const S = E.create(o.defs[s]), max = Math.max(...voulus), p = S.byId.get(o.id);
      // Point de départ commun : la ville à sa fondation, sans aucune modification du joueur
      let dernier = relever(p);
      for (let m = 0; m <= max; m++) {
        if (m) { mois(S); dernier = relever(p, dernier); }
        if (voulus.has(m)) { const g = photo(S); g.dernier = dernier; photos.set(cle(s, m), g); }
        if (m % 3 === 0) yield;
      }
    }
    for (let k = o.part; k < o.tours; k += o.parts) {
      dire({ serie: 'base', k, v: yield* suite(photos.get(cle(0, 0)), o.id, o.jour, melange(o.graine, k, 1)) });
      for (const x of o.moments) for (const [j, nom] of [[-1, 'avant'], [0, 'apres']]) {
        dire({ serie: x.i + nom, k, v: yield* suite(photos.get(cle(x.s, x.m + j)), o.id, o.jour, melange(o.graine, k, x.i + 2, j + 5)) });
      }
    }
  }

  // ===== Statistiques =====
  const moyenne = v => v.reduce((s, x) => s + x, 0) / v.length;
  const mediane = v => { const a = v.slice().sort((x, y) => x - y), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  const resume = (k, v) => MESURES[k].type === 'mediane' ? mediane(v) : moyenne(v);
  // Test de Mann et Whitney (rangs, ex aequo corrigés) : les deux séries diffèrent-elles plus que par hasard ?
  function ecartReduit(a, b) {
    const t = [...a.map(x => [x, 0]), ...b.map(x => [x, 1])].sort((x, y) => x[0] - y[0]), n = t.length;
    let R = 0, T = 0;
    for (let i = 0; i < n;) { let j = i; while (j < n && t[j][0] === t[i][0]) j++; const rang = (i + 1 + j) / 2, c = j - i; T += c * c * c - c; for (let q = i; q < j; q++) if (t[q][1]) R += rang; i = j; }
    const na = a.length, nb = b.length, v = na * nb / 12 * (n + 1 - T / (n * (n - 1)));
    return v > 0 ? (R - nb * (nb + 1) / 2 - na * nb / 2) / Math.sqrt(v) : 0;
  }
  // Effets assez nets pour être annoncés. Le seuil est sévère (3,5) car on teste plusieurs événements et plusieurs mesures à la fois.
  const SEUIL = 3.5, MINI = 16;
  function effets(avant, apres) {
    if (avant.length < MINI || apres.length < MINI) return null;
    return CLES.map((k, i) => { const a = avant.map(v => v[i]), b = apres.map(v => v[i]); return { k, z: ecartReduit(a, b), avant: resume(k, a), apres: resume(k, b) }; })
      .filter(e => Math.abs(e.z) >= SEUIL && e.avant !== e.apres).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  }
  // Place d'une valeur parmi les vies rejouées : part des vies au-dessous (les ex aequo comptent pour moitié)
  const place = (vals, x) => vals.reduce((s, v) => s + (v < x ? 1 : v === x ? 0.5 : 0), 0) / vals.length;

  // Ce qui sépare deux vies, pour proposer d'abord les plus différentes : somme des écarts, chacun ramené à une échelle courante
  function distance(a, b) {
    const f = a.fin, g = b.fin, an = v => v.jour / Y, ln = x => Math.log(Math.max(3000, x));
    return Math.abs(an(a) - an(b)) / 15 + Math.abs(f.couple - g.couple) / 15 + Math.abs(f.enfants - g.enfants) / 1.5 + Math.abs(f.revenu - g.revenu) / 600 + Math.abs(ln(f.patrimoine) - ln(g.patrimoine)) / 1.2 + Math.abs(f.bienetre - g.bienetre) / 8;
  }

  // Un calcul demandé par la page, dans un Web Worker ou par petites tranches
  function* tache(o, dire) {
    if (o.quoi === 'rejouer') dire({ histoire: yield* rejouer(o.def, o.jour, dire) });
    else yield* mesurer(o, dire);
  }

  root.Comparer = { MESURES, CLES, COURBES, ORIGINES, MINI, PAS, tache, rejouer, finir, aMesurer, mesurer, photo, effets, place, resume, distance, classer };

  if (auto) root.onmessage = e => {
    try { finir(tache(e.data, m => root.postMessage(m))); root.postMessage({ fini: true }); }
    catch (x) { root.postMessage({ erreur: String(x) }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
