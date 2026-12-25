// Moteur du POC "Simulateur de société".
//
// Hasard : chaque timeline reçoit à sa création un "destin" tiré au hasard (graine secrète).
// - La graine de ville fixe seulement la population de départ : deux timelines peuvent partir de la même ville.
// - Le destin gouverne tout ce qui arrive ensuite : rencontres, chance, choix. Deux timelines de même ville divergent.
// - Le passé d'une timeline reste fixe : rouvrir la page rejoue la même histoire jusqu'à aujourd'hui,
//   mais personne (ni le joueur, ni le code) ne connaît l'avenir avant qu'il arrive.
//
// Les choix individuels combinent : chance (tirage), rencontres (réseau de connaissances),
// position sociale (classe, diplôme), personnalité, valeurs culturelles héritées et contexte historique.
(function moteurSociete(root) {
  'use strict';

  function rng(seed) {
    let s = seed >>> 0;
    const f = function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.etat = () => s;
    return f;
  }
  function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  const CAL = root.CAL || (typeof require !== 'undefined' ? (require('./calibration.js'), globalThis.CAL) : null);
  const MET = root.Meteo || (typeof require !== 'undefined' ? (require('./meteo.js'), globalThis.Meteo) : null);
  const A = CAL.ajuste;
  const Y = 365, M = 30;
  // Effet d'un trait de personnalité (tiré uniformément entre 0 et 1) exprimé en écarts-types
  const zOf = x => (x - 0.5) / 0.2887;
  // Effet multiplicatif sur un risque à partir d'une corrélation publiée (r → d de Cohen, utilisé comme log-risque par écart-type)
  const rEffect = (r, x) => Math.exp(CAL.rToD(r) * zOf(x));
  const logit = p => Math.log(p / (1 - p));
  const ln = Math.log;

  // ===== Décisions =====
  // Chaque option reçoit une note : la somme de raisons [libellé, poids]. Le choix garde une part de hasard
  // (modèle logit à utilité aléatoire, McFadden 1974) : l'option la mieux notée l'emporte le plus souvent, pas toujours.
  function choose(S, opts) {
    let mx = -Infinity;
    for (const o of opts) { o.u = o.terms.reduce((s, t) => s + t[1], 0); if (o.u > mx) mx = o.u; }
    let z = 0; for (const o of opts) { o.w = Math.exp(o.u - mx); z += o.w; }
    let x = S.r() * z, k = 0;
    while (k < opts.length - 1 && (x -= opts[k].w) > 0) k++;
    opts[k].prob = opts[k].w / z;
    return opts[k];
  }
  // Décision oui / non : « non » vaut 0 ; les raisons sont celles de l'option « oui »
  function decide(S, terms) { const o = choose(S, [{ terms }, { terms: [] }]); return o.terms === terms ? o.prob : 0; }
  // Garde en mémoire les grandes décisions et leurs principales raisons
  function remember(S, p, quoi, terms, prob) {
    const why = terms.filter(t => t[0] && Math.abs(t[1]) >= 0.08).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4).map(t => [t[0], t[1] > 0 ? 1 : -1]);
    (p.choix || (p.choix = [])).push({ d: S.day, q: quoi, p: Math.round(100 * prob), why });
    if (p.choix.length > 25) p.choix.shift();
  }
  // Cibles d'éducation par classe d'origine (populaire, moyenne, aisée)
  const ED = CAL.education;
  const P_SUP = [ED.superieur.populaire, ED.superieurMoyenne.valeur, ED.superieurAise.valeur];
  const P_LONG_SI_SUP = [ED.superieurLong.populaire / P_SUP[0], 0.45, ED.superieurLong.aisee / P_SUP[2]];
  const P_SANS = [ED.sansDiplome.populaire, (ED.sansDiplome.populaire + ED.sansDiplome.aisee) / 2, ED.sansDiplome.aisee];
  // Chômage d'équilibre par diplôme : u = s / (s + f) avec f = 1 / durée moyenne du chômage
  const CH = CAL.emploi.chomage;
  const U = [CH.sansDiplome, CH.bac, CH.superieurCourt, CH.superieurLong];
  const F_FIND = 1 / CAL.emploi.dureeMoyenneChomageMois.valeur;
  const S_LOSE = U.map(u => F_FIND * u / (1 - u));
  const AGE_RETRAITE = CAL.emploi.ageRetraite.valeur;
  const FEC_GROUPS = [['15-24', 15, 25], ['25-29', 25, 30], ['30-34', 30, 35], ['35-39', 35, 40], ['40-50', 40, 50]];
  const fecGroup = a => { for (const g of FEC_GROUPS) if (a >= g[1] && a < g[2]) return g[0]; return null; };
  const PRENOMS = {
    F: ['Marie', 'Camille', 'Léa', 'Chloé', 'Manon', 'Inès', 'Sarah', 'Emma', 'Julie', 'Nadia', 'Sophie', 'Lucie', 'Yasmine', 'Claire', 'Anaïs', 'Fatou', 'Élise', 'Jeanne', 'Rose', 'Aïcha', 'Louise', 'Mathilde', 'Zoé', 'Nina', 'Agathe', 'Lina', 'Margaux', 'Hélène', 'Céline', 'Amandine'],
    M: ['Lucas', 'Hugo', 'Louis', 'Nathan', 'Karim', 'Thomas', 'Paul', 'Jules', 'Léo', 'Mehdi', 'Antoine', 'Julien', 'Marc', 'Samuel', 'Yanis', 'Bastien', 'Moussa', 'Pierre', 'Victor', 'Adam', 'Gabriel', 'Raphaël', 'Omar', 'Théo', 'Maxime', 'Nicolas', 'Damien', 'Kevin', 'Arthur', 'Simon']
  };
  const NOMS = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'Andre', 'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'Francois', 'Martinez', 'Benali', 'Diallo', 'Nguyen', 'Haddad', 'Lopez', 'Fontaine', 'Chevalier', 'Robin', 'Masson', 'Sanchez', 'Gauthier'];
  const CLASSES = ['populaire', 'moyenne', 'aisée'];
  const EDU = ['sans diplôme', 'bac', 'licence', 'master'];
  const TRAITS = { ouv: 'Ouverture', cons: 'Conscienciosité', extra: 'Extraversion', nevr: 'Anxiété' };

  const QUARTIERS = [
    { nom: 'Les Docks', x0: 0.62, x1: 0.97, y0: 0.08, y1: 0.92 },
    { nom: 'Centre', x0: 0.30, x1: 0.60, y0: 0.08, y1: 0.92 },
    { nom: 'Les Hauts', x0: 0.03, x1: 0.28, y0: 0.08, y1: 0.92 }
  ];
  const LIEUX = [
    // secteur : « export » vend hors de la ville (suit la conjoncture nationale), « local » vend aux habitants, « public »
    { nom: 'Usine Delmas', type: 'travail', edu: 0, secteur: 'export', x: 0.86, y: 0.20 },
    { nom: 'Port', type: 'travail', edu: 0, secteur: 'export', x: 0.92, y: 0.62 },
    { nom: 'Entrepôt Nord', type: 'travail', edu: 0, secteur: 'export', x: 0.72, y: 0.12 },
    { nom: 'Supermarché', type: 'travail', edu: 0, secteur: 'local', x: 0.70, y: 0.80 },
    { nom: 'Commerces', type: 'travail', edu: 1, secteur: 'local', x: 0.45, y: 0.80 },
    { nom: 'Hôpital', type: 'travail', edu: 1, secteur: 'public', x: 0.52, y: 0.22 },
    { nom: 'Mairie', type: 'travail', edu: 1, secteur: 'public', x: 0.40, y: 0.48 },
    { nom: 'Bureaux Horizon', type: 'travail', edu: 2, secteur: 'export', x: 0.34, y: 0.20 },
    { nom: 'Cabinet Laurent', type: 'travail', edu: 3, secteur: 'local', x: 0.18, y: 0.30 },
    { nom: 'Banque', type: 'travail', edu: 2, secteur: 'local', x: 0.22, y: 0.70 },
    { nom: 'École', type: 'ecole', edu: 0, x: 0.56, y: 0.55 },
    { nom: 'Université', type: 'fac', edu: 0, x: 0.26, y: 0.50 },
    { nom: 'Parc', type: 'parc', edu: 0, x: 0.47, y: 0.62 }
  ];

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const bareme = (x, tr) => { let t = 0; for (let i = 0; i < tr.length; i++) { const lo = tr[i][0], hi = i + 1 < tr.length ? tr[i + 1][0] : Infinity; if (x > lo) t += (Math.min(x, hi) - lo) * tr[i][1]; } return t; };

  // Composition typique du patrimoine selon son montant (INSEE), interpolée sur une échelle logarithmique
  function targetMix(w) {
    const pts = CAL.patrimoine.composition.points;
    if (w <= pts[0][0]) return pts[0].slice(1);
    if (w >= pts[pts.length - 1][0]) return pts[pts.length - 1].slice(1);
    for (let i = 1; i < pts.length; i++) if (w < pts[i][0]) {
      const a = pts[i - 1], b = pts[i], k = Math.log(w / a[0]) / Math.log(b[0] / a[0]);
      return [1, 2, 3].map(j => a[j] + (b[j] - a[j]) * k);
    }
  }
  // Comptes de chaque habitant : épargne disponible (ep), logement (im), placements financiers (pl), biens professionnels (pro)
  function initParts(w) {
    if (w <= 0) return { ep: w, im: 0, pl: 0, pro: 0, dette: 0, mens: 0 };
    const [fin, imm, pro] = targetMix(w), plaf = CAL.patrimoine.actifs.epargne.plafond;
    const finW = w * fin, ep = Math.min(finW, plaf);
    return { ep, im: imm > 0.3 ? w * imm : 0, pl: finW - ep + (imm > 0.3 ? 0 : w * imm), pro: w * pro, dette: 0, mens: 0 };
  }
  const partsSum = P => P.ep + P.im + P.pl + P.pro - (P.dette || 0);
  const partsOf = p => p.parts || (p.parts = initParts(p.wealth));
  // Mensualité constante d'un prêt et capital empruntable pour une mensualité donnée
  const annuite = (L, t, n) => L * (t / 12) / (1 - Math.pow(1 + t / 12, -n));
  const capital = (m, t, n) => m * (1 - Math.pow(1 + t / 12, -n)) / (t / 12);

  // Un mois de patrimoine : épargne du mois, rendement de chaque type de bien, impôts, dépense prélevée sur le patrimoine
  function wealthMonth(S, p, net) {
    const PT = CAL.patrimoine, AC = PT.actifs, CO = PT.consommation;
    const P = partsOf(p);
    P.ep += p.wealth - partsSum(P); // héritage, loto, cambriolage… arrivent sur l'épargne
    P.ep += net;
    const gEp = Math.max(0, P.ep) * AC.epargne.reel / 12;             // épargne réglementée : exonérée
    const gIm = P.im * AC.immobilier.plusValue / 12;                   // résidence principale : non imposée
    const talent = (p.rt || 0) * PT.talentRendement.ecartType;          // écart durable de rendement (Fagereng et al.)
    const gPl = P.pl * (AC.placements.reel + talent) / 12, gPro = P.pro * (AC.professionnel.reel + talent) / 12;
    const tCap = Math.max(0, gPl + gPro) * PT.impotRevenusCapital.valeur; // prélèvement forfaitaire unique
    if (P.dette > 0) {                                                  // remboursement du crédit immobilier
      const it = P.dette * CAL.logement.credit.taux / 12, pay = Math.min(P.mens, P.dette + it);
      P.ep -= pay; P.dette -= pay - it;
      if (P.dette < 1) { P.dette = 0; P.mens = 0; ev(S, p, 'A fini de rembourser son crédit immobilier.'); }
    }
    const ifi = P.im >= PT.ifi.seuil ? bareme(P.im, PT.ifi.tranches) / 12 : 0; // IFI : immobilier seulement
    const spend = (Math.max(0, P.ep) * CO.liquide + (P.pl + P.pro) * CO.illiquide + P.im * CO.immobilier) / 12;
    P.ep += gEp - spend - ifi - tCap; P.im += gIm; P.pl += gPl; P.pro += gPro;
    if (P.ep < 0 && P.pl > 0) { const m = Math.min(P.pl, -P.ep); P.pl -= m; P.ep += m; }
    const tax = tCap + ifi;
    if (S.obs) S.obs.impots = (S.obs.impots || 0) + tax;
    S.totals.impots = (S.totals.impots || 0) + tax;
    p.wealth = partsSum(P);
  }
  // Achat du logement : apport (épargne et placements) qui couvre au moins les frais de notaire,
  // emprunt limité par un taux d'effort de 35 % du revenu du ménage (norme HCSF), aux taux et durée moyens actuels.
  function tryBuy(S, p, P, w, imm) {
    const L = CAL.logement, q = p.partner ? S.byId.get(p.partner) : null;
    if (!p.job || (q && q.parts && q.parts.im > 0)) return;
    const revenu = p.salaire + (q && q.job ? q.salaire : 0);
    const t = L.credit.taux, n = L.credit.dureeMois, f = L.fraisNotaire.valeur;
    const apport = Math.max(0, P.ep) + Math.max(0, P.pl);
    const maxEmprunt = capital(L.tauxEffortMax.valeur * revenu, t, n);
    if (apport < f * maxEmprunt && apport < f * L.prixMoyen.valeur) return; // apport insuffisant pour les frais
    const prixMax = (apport + maxEmprunt) / (1 + f);
    const prix = Math.min(prixMax, Math.max(L.prixMoyen.valeur, w * imm));
    if (apport < f * prix) return;
    const emprunt = Math.max(0, prix * (1 + f) - apport), cash = prix * (1 + f) - emprunt;
    // Décision : comparer chaque mois le loyer actuel au coût d'un achat (intérêts, rendement perdu de l'apport,
    // frais de notaire étalés, moins la plus-value attendue), puis la famille et la sécurité de l'emploi
    const DC = CAL.decisions, TE = L.tauxEffortLocataire, loyer = revenu * (p.cls === 0 ? TE.social : TE.prive);
    const cout = emprunt * t / 12 + (cash - prix * f) * CAL.patrimoine.actifs.placements.reel / 12 + prix * f / (12 * DC.dureeDetentionAns.valeur) - prix * CAL.patrimoine.actifs.immobilier.plusValue / 12;
    const terms = [['envie de devenir propriétaire', logit(A.achat)], [loyer > cout ? 'moins cher que le loyer' : 'plus cher que le loyer', DC.achatPoidsFinancier.valeur * (loyer - cout) / revenu]];
    const kids = p.children.some(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 18; });
    if (q && kids) terms.push(['famille à loger', DC.achatFamille.valeur]);
    const chom = tieList(S, p).filter(x => x.statut === 'actif');
    if (chom.length >= 3) { const u = chom.filter(x => !x.job).length / chom.length; if (u > 0.1) terms.push(['chômage autour de soi', -5 * (u - 0.1)]); }
    const pr = decide(S, terms);
    if (!pr) return;
    remember(S, p, 'Décide d\'acheter un logement à ' + Math.round(prix).toLocaleString('fr-FR') + ' €', terms, pr);
    const fromEp = Math.min(Math.max(0, P.ep), cash); P.ep -= fromEp; P.pl -= cash - fromEp;
    P.im = prix; P.dette = emprunt; P.mens = emprunt > 0 ? annuite(emprunt, t, n) : 0;
    p.wealth = partsSum(P);
    ev(S, p, 'Achète son logement (' + Math.round(prix).toLocaleString('fr-FR') + ' €' + (emprunt > 0 ? ', emprunt de ' + Math.round(emprunt).toLocaleString('fr-FR') + ' € remboursé ' + Math.round(P.mens) + ' €/mois' : ', sans crédit') + ').');
  }
  // Une fois par an, chacun se rapproche de la composition typique de son niveau de patrimoine
  function rebalance(S, p) {
    const P = p.parts; if (!P) return;
    const w = partsSum(P); if (w <= 0) return;
    const [, imm, pro] = targetMix(w), plaf = CAL.patrimoine.actifs.epargne.plafond;
    if (P.im === 0) { tryBuy(S, p, P, w, imm); return; }
    if (P.dette > 0) return; // pas de revente partielle tant que le crédit court
    const k = 0.3;
    P.im += (w * imm - P.im) * k; P.pro += (w * pro - P.pro) * k;
    const finW = w - P.im - P.pro;
    P.ep = Math.min(finW, plaf); P.pl = finW - P.ep;
  }

  // Revenu mensuel propre (salaire, allocation chômage, pension, aide des parents pour les étudiants)
  function incomeOf(p) {
    if (p.statut === 'actif') return p.job ? p.salaire : 650;
    if (p.statut === 'retraité') return p.salaire;
    if (p.statut === 'étudiant') return 400 + (p.clsOrig === 2 ? 700 : p.clsOrig === 1 ? 250 : 0);
    return 0;
  }
  // Niveau de vie : revenu du ménage par unité de consommation
  function niveauDeVie(S, p) {
    const UC = CAL.budget.uniteConsommation, q = p.partner ? S.byId.get(p.partner) : null;
    let uc = 1 + (q ? UC.adulte : 0), hh = incomeOf(p) + (q ? incomeOf(q) : 0);
    for (const id of p.children) { const c = S.byId.get(id); if (c && c.alive) { const a = ageOf(S, c); if (a < 18) uc += a < UC.ageEnfant ? UC.enfant : UC.adulte; } }
    return hh / uc;
  }
  // Rang dans la distribution des niveaux de vie de la ville (mise à jour chaque année), puis taux d'épargne
  function tauxEpargne(S, nv) {
    if (!S.nvSorted) S.nvSorted = S.people.filter(x => x.alive && x.statut !== 'enfant').map(x => niveauDeVie(S, x)).sort((a, b) => a - b);
    const rank = rangDe(S, nv), T = CAL.budget.tauxEpargne;
    return T.premierQuintile + (T.dernierQuintile - T.premierQuintile) * clamp((rank - 0.1) / 0.8, 0, 1);
  }
  function rangDe(S, nv) {
    const arr = S.nvSorted || []; let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < nv) lo = m + 1; else hi = m; }
    return arr.length ? lo / arr.length : 0.5;
  }

  const healthCap = age => Math.max(0.2, 1 - age / 140);
  // Risque annuel de décès (Gompertz) par sexe et classe
  const hazard = (sex, cls, age) => A.gompertzA[sex] * Math.exp(CAL.mortalite.gompertzB.valeur * age) * A.classeMult[sex][cls];

  // ===== Habitudes : sport, sorties culturelles, trajets, IA =====
  const HB = CAL.habitudes, dLogit = (a, b) => logit(a) - logit(b);
  // Intérêt pour l'écologie, en écart à la moyenne : diplôme et âge (INSEE 2026), curiosité (Soutter 2020)
  function ecolo(S, p) {
    const E = HB.ecologie, age = ageOf(S, p);
    return dLogit(E.diplome.sup, E.diplome.peu) * ((p.edu >= 2 ? 1 : 0) - 0.4) + dLogit(E.age.jeunes, E.age.vieux) * (age < 35 ? 0.5 : age >= 65 ? -0.5 : 0) + CAL.rToD(E.curiosite.valeur) * zOf(p.ouv);
  }
  // Influence des proches : écart entre la part de proches qui ont l'habitude et la part observée dans toute la ville.
  // Un effet de 0,3 en probabilité vaut environ 1,2 sur l'échelle des notes (logit).
  function proches(ties, quoi, moyenne) {
    const adultes = ties.filter(q => q.statut !== 'enfant');
    if (adultes.length < 2) return 0;
    return 4 * HB.influenceProches.valeur * (adultes.filter(q => q[quoi]).length / adultes.length - moyenne);
  }
  const entourage = (plus, moins, x) => [x < 0 ? moins : plus, x];
  function raisonsSport(S, p, ties) {
    const H = HB.sport, age = ageOf(S, p), P = H.personnalite, t = CAL.rToD;
    return [[null, A.habitudes.sport],
      ['âge', logit(age < 25 ? H.parAge['18-24'] : age < 40 ? H.parAge['25-39'] : H.parAge['40+']) - logit(H.taux.valeur)],
      ['temps et habitudes selon le sexe', dLogit(H.hommes, H.femmes) * (p.sex === 'M' ? 0.5 : -0.5)],
      ['niveau d\'études', dLogit(H.bacEtPlus, H.avantBac) * (p.edu >= 2 ? 0.5 : -0.5)],
      ['tempérament', t(P.extra) * zOf(p.extra) + t(P.cons) * zOf(p.cons) + t(P.nevr) * zOf(p.nevr)],
      ['mauvaise santé', p.health < 0.4 ? -1 : 0],
      entourage('proches sportifs', 'peu de proches sportifs', proches(ties, 'sport', H.taux.valeur))];
  }
  function raisonsCulture(S, p, ties) {
    return [[null, A.habitudes.culture], ['niveau d\'études', A.habitudes.cultureDiplome * (p.edu - 1.3)],
      ['curiosité', CAL.rToD(HB.culture.curiosite.valeur) * zOf(p.ouv)], entourage('proches qui sortent', 'proches qui sortent peu', proches(ties, 'culture', HB.culture.taux.valeur))];
  }
  function raisonsIA(S, p, ties) {
    const I = HB.ia, naissance = -p.birth / Y; // âge à la fondation de la ville : effet de génération
    return [['génération', A.habitudes.ia + logit(palier(I.parAge.points, naissance, 1))], ['niveau d\'études', dLogit(I.superieur.valeur, I.ensemble.valeur) * (p.edu >= 2 ? 1 : -0.6)],
      entourage('proches qui s\'en servent', 'proches qui s\'en servent peu', proches(ties, 'ia', S.partIA ?? I.ensemble.valeur))];
  }
  const HABITUDES = {
    sport: { raisons: raisonsSport, oui: 'Se met à faire du sport chaque semaine', non: 'Arrête le sport régulier' },
    culture: { raisons: raisonsCulture, oui: 'Prend goût aux musées, expositions et spectacles', non: 'Ne fait plus de sorties culturelles' },
    ia: { raisons: raisonsIA, oui: 'Commence à utiliser l\'intelligence artificielle', non: null }
  };
  function choisirHabitude(S, p, quoi, ties, log) {
    if (quoi === 'ia' && p.ia && log) return; // une fois adoptée, la technologie reste
    const H = HABITUDES[quoi], terms = H.raisons(S, p, ties).filter(t => t[1]), avant = !!p[quoi];
    let pr;
    if (quoi === 'ia') { // chacun a sa réticence, fixe : il adopte l'outil quand ses raisons la dépassent
      p.reticence ??= S.r();
      const q = sig(terms.reduce((s, t) => s + t[1], 0)); pr = q > p.reticence ? q : 0;
    } else pr = decide(S, terms);
    p[quoi] = !!pr;
    if (quoi === 'sport') p.club = pr ? (avant && p.club !== undefined ? p.club : S.r() < HB.sport.club.valeur) : false;
    if (!log || avant === p[quoi]) return;
    const contre = terms.map(t => [t[0], -t[1]]);
    ev(S, p, (pr ? H.oui : H.non) + '.');
    remember(S, p, pr ? H.oui : H.non, pr ? terms : contre, pr || 1 - sig(terms.reduce((s, t) => s + t[1], 0)));
  }
  // Trajet vers le travail : à pied, à vélo, en bus ou en voiture
  const TRAJETS = { voiture: 'en voiture', bus: 'en bus', velo: 'à vélo', marche: 'à pied' };
  function kmTravail(p) { const l = p.job && placeOf(p.job); return l && l.x != null ? Math.hypot(l.x - p.home.x, l.y - p.home.y) * HB.trajet.kmParCarte.valeur : 0; }
  function choisirTrajet(S, p, log) {
    if (!p.job) { p.trajet = null; return; }
    const T = HB.trajet, km = kmTravail(p), eco = HB.ecologie.trajet.valeur * ecolo(S, p), avant = p.trajet;
    const rap = (a, b, m) => ln(a[m] / b[m]) - ln(a.voiture / b.voiture);
    const opts = [{ m: 'voiture', terms: [['confort de la voiture', 0]] }];
    for (const m of ['bus', 'velo', 'marche']) {
      const t = [['habitudes de la ville', A.habitudes[m] + ln(T.parts[m] / T.parts.voiture)], ['écologie', eco],
        ['milieu social', p.cls === 1 ? 0 : rap(p.cls === 2 ? T.cadres : T.ouvriers, T.parts, m)], ['habitudes selon le sexe', rap(p.sex === 'F' ? T.femmes : T.hommes, T.parts, m)]];
      if (m === 'marche') t.push([km < 1.5 ? 'travail tout près' : 'travail trop loin', T.marcheParKm.valeur * (km - 1.5)]);
      if (m === 'velo' && S.ctx.velo) t.push(['pistes cyclables', ln(1 + T.parCran.valeur * S.ctx.velo)]);
      opts.push({ m, terms: t });
    }
    const c = choose(S, opts); p.trajet = c.m;
    if (log && avant && avant !== c.m) { ev(S, p, 'Va désormais au travail ' + TRAJETS[c.m] + '.'); if (c.m !== 'voiture') remember(S, p, 'Choisit d\'aller au travail ' + TRAJETS[c.m], c.terms, c.prob); }
  }
  // Filière d'études supérieures : sciences et technologie ou autre domaine
  function choisirFiliere(S, p, log) {
    const F = HB.sciences, par = p.parents.map(id => S.byId.get(id)).find(q => q && q.sciences);
    const t = [[p.sex === 'F' ? 'filières encore peu ouvertes aux femmes' : 'orientation fréquente chez les hommes', logit(p.sex === 'F' ? F.femmes : F.hommes)], ['curiosité', F.curiosite.valeur * zOf(p.ouv)]];
    if (par) t.push(['parent scientifique', F.parent.valeur]);
    const pr = decide(S, t); p.sciences = !!pr;
    if (S.obs && log) { const O = S.obs.sciences || (S.obs.sciences = { F: [0, 0], M: [0, 0] }); O[p.sex][0] += pr ? 1 : 0; O[p.sex][1]++; }
    if (pr && log) { ev(S, p, 'S\'oriente vers les sciences et la technologie.'); remember(S, p, 'Choisit une filière scientifique', t, pr); }
  }
  // Empreinte carbone estimée (tonnes par an) : 3,8 fois plus entre les plus modestes et les plus aisés (INSEE)
  function empreinte(S, p) {
    const E = HB.ecologie.empreinte, moy = (E.rapport - 1) / Math.log(E.rapport);
    return E.moyenne * Math.pow(E.rapport, clamp((rangDe(S, niveauDeVie(S, p)) - 0.05) / 0.9, 0, 1)) / moy;
  }
  // Mesures par groupe, pour comparer aux enquêtes
  function partHabitudes(S) {
    const o = {}, add = (k, v) => { const c = o[k] || (o[k] = [0, 0]); c[0] += v ? 1 : 0; c[1]++; };
    for (const p of S.people) {
      if (!p.alive || p.statut === 'enfant') continue;
      const a = ageOf(S, p), g = a < 25 ? '18-24' : a < 40 ? '25-39' : '40+';
      add('sport', p.sport); add('sport' + g, p.sport); add('sport' + p.sex, p.sport); add(p.edu >= 2 ? 'sportSup' : 'sportPeu', p.sport);
      add('culture', p.culture); add(p.edu >= 2 ? 'cultureSup' : 'culturePeu', p.culture); add('ia', p.ia);
      if (p.job) for (const m in TRAJETS) add(m, p.trajet === m);
    }
    return o;
  }

  // ===== Météo =====
  // Temps du mois écoulé, jour par jour (le même que dans la vue 3D), résumé en charges de froid et de chaleur
  const interpole = (pts, x, k) => {
    if (x <= pts[0][0]) return pts[0][k];
    for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[k] + (b[k] - a[k]) * (x - a[0]) / (b[0] - a[0]); }
    return pts[pts.length - 1][k];
  };
  function palier(pts, x, k) { let v = pts[0][k]; for (const t of pts) if (x >= t[0]) v = t[k]; return v; }
  function tempsDuMois(S) {
    const W = CAL.meteo, graine = S.graine ?? (S.graine = MET.graineDe(S.def.id)), t0 = W.tempIdeale.valeur, ecart = t0 - W.tempFroidExtreme.valeur;
    const T = { froid: 0, chaleur: 0, canicule: 0, saison: 0, sorties: 0, jours: 0 };
    S.episodes = S.episodes || {};
    const finis = [];
    const suivre = (nom, vrai, j, val, pire) => {
      const e = S.episodes[nom];
      if (vrai) { if (e) { e.n++; e.val = pire(e.val, val); e.fin = j; } else S.episodes[nom] = { nom, n: 1, val, fin: j, morts: 0 }; }
      else if (e) { finis.push(e); S.episodes[nom] = null; }
    };
    for (let j = S.day - M + 1; j <= S.day; j++) {
      const m = MET.meteo(graine, j), t = (m.max + m.min) / 2;
      if (m.canicule) { T.canicule += t - t0; T.jours++; }
      else if (t > t0) T.chaleur += t - t0;
      else T.froid += (t0 - t) / ecart;
      T.saison += Math.cos(2 * Math.PI * (j % Y - 20) / Y); // virus de l'hiver, au plus haut vers le 20 janvier
      T.sorties += (m.humide ? W.sorties.pluie : 1) * Math.pow(W.sorties.par5deg, (t - 12.7) / 5);
      suivre('canicule', m.canicule, j, m.max, Math.max);
      suivre('froid', t <= -1, j, m.min, Math.min);
    }
    for (const k of ['froid', 'chaleur', 'canicule', 'saison', 'sorties']) T[k] /= M;
    T.finis = finis;
    return T;
  }
  // Part de risque ajoutée par le temps du mois, selon l'âge, le sexe, la santé et l'entourage
  function risqueMeteo(T, p, age, seul) {
    const W = CAL.meteo, a = A.meteo;
    return {
      froid: a.froid * T.froid * interpole(W.parAge.points, age, 1),
      chaleur: T.chaleur ? a.chaleur * T.chaleur * interpole(W.parAge.points, age, 2) : 0,
      canicule: T.canicule ? a.canicule * T.canicule * palier(W.caniculeParAge.points, age, p.sex === 'F' ? 2 : 1) * (seul ? W.caniculeIsole.valeur : 1) * (p.health < W.caniculeMalade.seuilSante ? W.caniculeMalade.valeur : 1) : 0
    };
  }
  // Canicules et vagues de froid terminées : une ligne dans l'histoire, à la date où l'épisode s'achève
  function bilanMeteo(S, T) {
    for (const e of T.finis) {
      const c = e.nom === 'canicule';
      if (!c && e.n < 3) continue;
      const fait = c ? 'Canicule : ' + e.n + ' jours, jusqu\'à ' + Math.round(e.val) + ' °C.' : 'Vague de froid : ' + e.n + ' jours, jusqu\'à ' + Math.round(e.val) + ' °C.';
      const txt = fait + (!c ? '' : e.morts ? ' ' + e.morts + (e.morts > 1 ? ' habitant·es en meurent.' : ' habitant·e en meurt.') : ' Personne n\'en meurt.');
      for (const L of [S.history, S.chron]) { let i = L.length; while (i > 0 && L[i - 1].d > e.fin) i--; L.splice(i, 0, L === S.chron ? { d: e.fin, t: txt, id: null } : { d: e.fin, t: txt }); }
      S.totals[c ? 'canicules' : 'vaguesFroid'] = (S.totals[c ? 'canicules' : 'vaguesFroid'] || 0) + 1;
    }
  }
  const sig = x => 1 / (1 + Math.exp(-x));
  const ageOf = (S, p) => ((p.death ?? S.day) - p.birth) / Y;
  const ageAt = (p, d) => (d - p.birth) / Y;
  const nameOf = p => p.prenom + ' ' + p.nom;
  const districtOf = home => home.x > 0.61 ? 0 : home.x > 0.29 ? 1 : 2;

  function create(def) {
    // 1) La ville de départ vient de la graine de ville
    const r0 = rng(def.seed);
    const fate = def.fate != null ? def.fate >>> 0 : hashStr(String(def.id || '') + ':' + def.seed);
    const S = {
      def, r: r0, day: 0, people: [], byId: new Map(), next: 1,
      chron: [], stats: [], history: [],
      ctx: { trad: CAL.valeurs.tradActuel.valeur, econ: 1, recession: 0, boom: 0, epidemie: 0, eduBoost: 0 },
      totals: { naissances: 0, deces: 0, mariages: 0, separations: 0 },
      month: { naissances: 0, deces: 0, arrivees: 0, departs: 0 }, partis: []
    };
    const target = clamp(def.pop | 0, 20, 600);
    while (S.people.length < target) {
      const r = S.r;
      const cls = r() < 0.35 ? 0 : r() < 0.77 ? 1 : 2;
      const age = 20 + Math.floor(Math.pow(r(), 1.3) * 65);
      const nom = pick(S, NOMS);
      const home = newHome(S, cls);
      const hTrad = clamp(S.ctx.trad - (age - 45) * CAL.valeurs.tendanceAnnuelle.valeur + norm(S) * 0.15, 0, 1); // les générations anciennes sont plus traditionnelles (EVS)
      const a = person(S, { sex: r() < 0.5 ? 'F' : 'M', age, cls, nom, home, trad: hTrad });
      initAdult(S, a);
      if (r() < 0.62 && age < 82) {
        const sex2 = r() < 0.95 ? (a.sex === 'F' ? 'M' : 'F') : a.sex;
        const cls2 = r() < 0.8 ? cls : clamp(cls + (r() < 0.5 ? -1 : 1), 0, 2);
        const b = person(S, { sex: sex2, age: clamp(age + Math.round(norm(S) * 3), 18, 95), cls: cls2, nom: r() < 0.5 ? nom : pick(S, NOMS), home, trad: clamp(hTrad + norm(S) * 0.08, 0, 1) });
        initAdult(S, b);
        couple(S, a, b, true);
        if (r() < 0.35 + 0.5 * hTrad) a.married = b.married = true;
        tie(a, b, 1);
        if (a.sex !== b.sex && age >= 24 && age <= 58) {
          const k = Math.floor(r() * (cls === 2 ? 3 : 4));
          for (let i = 0; i < k; i++) {
            const ca = Math.floor(r() * Math.min(age - 20, 22));
            if (ca >= 18 && r() < 0.6) continue;
            const c = person(S, { sex: r() < 0.5 ? 'F' : 'M', age: ca, cls, nom: (a.sex === 'M' ? a : b).nom, home, trad: inheritTrad(S, a, b) });
            c.parents = [a.id, b.id]; a.children.push(c.id); b.children.push(c.id);
            tie(c, a, 1); tie(c, b, 1);
            if (ca >= 18) initAdult(S, c);
          }
        }
      }
    }
    // Quelques liens de départ entre voisins et collègues
    for (let i = 0; i < 4; i++) socialize(S, true);
    // Habitudes de départ : deux passages, le second tient compte de celles des proches
    for (let i = 0; i < 2; i++) for (const p of S.people) if (p.statut !== 'enfant') { const t = i ? tieList(S, p) : []; for (const k in HABITUDES) choisirHabitude(S, p, k, t, false); if (i) choisirTrajet(S, p, false); }
    for (const p of S.people) p.log = [];

    // 2) Tout ce qui suit dépend du destin de la timeline
    S.r = rng(fate);
    S.n0 = S.people.length;
    chron(S, 'Fondation de la ville : ' + S.people.length + ' habitants.');
    record(S);
    return S;
  }

  const pick = (S, a) => a[Math.floor(S.r() * a.length)];
  function norm(S) { let u = 0, v = 0; while (!u) u = S.r(); while (!v) v = S.r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function newHome(S, cls) {
    const q = QUARTIERS[cls], r = S.r;
    return { x: q.x0 + r() * (q.x1 - q.x0), y: q.y0 + r() * (q.y1 - q.y0) };
  }

  function person(S, o) {
    const r = S.r;
    const p = {
      id: S.next++, sex: o.sex, prenom: pick(S, PRENOMS[o.sex]), nom: o.nom,
      birth: S.day - o.age * Y - Math.floor(r() * Y), cls: o.cls, clsOrig: o.cls,
      edu: 0, statut: o.age >= 18 ? 'actif' : 'enfant', job: null, salaire: 0,
      wealth: 0, health: clamp(1 - o.age / 160 + norm(S) * 0.05, 0.3, 1), happy: 0.6,
      // personnalité (inspirée du modèle des Big Five), stable au cours de la vie
      ouv: r(), cons: r(), extra: r(), nevr: r(), amb: r(),
      trad: clamp(o.trad ?? 0.5, 0, 1),
      rt: o.rt ?? norm(S), // talent d'investisseur, en écarts-types
      desired: 0, lastBirth: -1e9, jobLoss: -1e9,
      ties: {}, partner: null, since: 0, married: false,
      parents: [], children: [], home: { x: o.home.x, y: o.home.y }, alive: true, death: null, cause: null, log: [],
      // champs remplis plus tard, déclarés ici pour que toutes les personnes aient la même forme (calcul plus rapide)
      exp: undefined, parts: undefined, loyer: undefined, choix: undefined, sport: undefined, club: undefined, culture: undefined, ia: undefined, reticence: undefined,
      trajet: undefined, sciences: undefined, parti: undefined, retour: undefined, arrive: undefined, etranger: undefined, nl: 0
    };
    p.desired = desiredKids(S, p.trad);
    S.people.push(p); S.byId.set(p.id, p);
    return p;
  }

  // Le souhait d'enfants dépend de l'écart aux valeurs de l'époque : sans cela, il s'effondrerait à mesure que les valeurs changent
  const ECART_TRAD = 0.5 - CAL.valeurs.tradActuel.valeur;
  // Nombre d'enfants souhaité (INED 2024), plus élevé chez les personnes aux valeurs traditionnelles
  function desiredKids(S, trad) {
    const F = CAL.fecondite, k = F.liensValeursSouhait.valeur, z = k * zOf(0.5 + trad - (S.ctx.trad + ECART_TRAD)) + Math.sqrt(1 - k * k) * norm(S);
    const u = 0.5 * (1 + erf(z / Math.SQRT2)), parts = F.enfantsSouhaites.parts;
    let c = 0; for (let i = 0; i < parts.length; i++) { c += parts[i]; if (u < c) return i; }
    return parts.length - 1;
  }
  function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }

  function inheritTrad(S, a, b) {
    // transmission culturelle : parents + air du temps + part individuelle
    return clamp(0.5 * (a.trad + b.trad) / 2 + 0.3 * S.ctx.trad + 0.2 * S.r() + norm(S) * 0.05, 0, 1);
  }

  function initAdult(S, p) {
    const r = S.r, age = ageOf(S, p);
    p.edu = eduDraw(S, p, 0);
    if (p.edu >= 2) choisirFiliere(S, p, false);
    // Patrimoine initial : médiane INSEE ≈ 163 000 € par ménage, soit ≈ 80 000 € par adulte, très dispersé
    p.wealth = Math.round([20000, 80000, 300000][p.cls] * Math.exp(norm(S) * A.sigmaPatrimoine) * Math.min(1.5, 0.3 + age / 50));
    p.exp = Math.max(0, age - 20);
    if (age >= AGE_RETRAITE) { p.statut = 'retraité'; p.salaire = Math.round(salaryFor(S, p) * 0.7); }
    else if (age < 22 && p.edu >= 2) { p.statut = 'étudiant'; }
    else { p.statut = 'actif'; if (r() < 0.9) hire(S, p, null, true); }
  }

  // Probabilité d'études supérieures : la moyenne par classe d'origine est calée sur les données DEPP/Céreq ;
  // personnalité, normes de genre, entourage et politiques publiques déplacent la probabilité autour de cette moyenne.
  function studyTerms(S, p, tieEffect) {
    const t = [['milieu familial', logit(P_SUP[p.clsOrig])],
      ['ambition', 0.5 * zOf(p.amb) * 0.6], ['curiosité', 0.3 * zOf(p.ouv) * 0.6], ['sérieux', CAL.rToD(0.2) * zOf(p.cons) * 0.6]];
    if (p.sex === 'F' && p.trad > 0.6) t.push(['normes de genre', -1.6 * (p.trad - 0.6)]);
    if (S.ctx.eduBoost) t.push(['bourses d\'études', S.ctx.eduBoost]);
    if (tieEffect) t.push([tieEffect > 0 ? 'proches diplômés' : 'peu de proches diplômés', tieEffect]);
    return t;
  }
  const studyProb = (S, p, tieEffect) => sig(studyTerms(S, p, tieEffect).reduce((s, x) => s + x[1], 0));
  function eduDraw(S, p, tieEffect, log) {
    const r = S.r, terms = studyTerms(S, p, tieEffect), pr = decide(S, terms);
    if (pr) {
      const long = [['milieu familial', logit(P_LONG_SI_SUP[p.clsOrig])], ['ambition', 0.6 * zOf(p.amb) * 0.6]];
      const pl = decide(S, long);
      if (log) remember(S, p, 'Choisit des études supérieures ' + (pl ? 'longues' : 'courtes'), pl ? terms.concat(long) : terms, pr);
      return pl ? 3 : 2;
    }
    return r() < P_SANS[p.clsOrig] / (1 - P_SUP[p.clsOrig]) ? 0 : 1;
  }

  // Salaire médian net INSEE selon le diplôme, du début de carrière (1-4 ans) au niveau d'ensemble (après ~15 ans)
  function salaryFor(S, p) {
    const SA = CAL.salaires, e = p.edu, k = Math.min(1, (p.exp || 0) / 15);
    return (SA.debut[e] + (SA.ensemble[e] - SA.debut[e]) * k) * (0.85 + p.amb * 0.3) * (e < 2 ? 1 : p.sciences ? SAL_SCI : SAL_AUTRE);
  }

  // Écart de salaire des filières scientifiques (SIES), sans changer la moyenne des diplômés (environ 25 % de scientifiques)
  const SAL_MOY = 0.25 * HB.sciences.salaire.sciences + 0.75 * HB.sciences.salaire.autres, SAL_SCI = HB.sciences.salaire.sciences / SAL_MOY, SAL_AUTRE = HB.sciences.salaire.autres / SAL_MOY;
  const placeOf = nom => LIEUX.find(l => l.nom === nom) || { edu: 0, secteur: 'public' };
  // Tension d'un secteur : emplois que ses clients font vivre, rapportés aux emplois occupés (> 1 : il embauche ; < 1 : il licencie)
  const demandOf = (S, nom) => (S.ctx.tension || {})[placeOf(nom).secteur] ?? 1;
  // Embauche : la personne compare les offres reçues (salaire, proche dans l'entreprise) et en choisit une
  function hire(S, p, via, silent) {
    const D = CAL.decisions, r = S.r, offers = [];
    if (via && via.job && placeEdu(via.job) <= p.edu) offers.push({ place: via.job, via });
    const pool = LIEUX.filter(l => l.type === 'travail' && l.edu <= p.edu && l.edu >= p.edu - 2);
    const nOff = silent ? 1 : 1 + Math.floor(r() * D.offresEmploi.valeur);
    for (let i = offers.length; i < nOff; i++) {
      // les entreprises dont la demande est forte proposent davantage d'offres
      const tot = pool.reduce((s, l) => s + demandOf(S, l.nom), 0); let x = r() * tot, l = pool[0];
      for (const c of pool) { x -= demandOf(S, c.nom); if (x <= 0) { l = c; break; } }
      offers.push({ place: l.nom, via: null });
    }
    const base = salaryFor(S, p);
    const opts = offers.map(o => {
      const sal = Math.round(base * (0.92 + 0.16 * r()));
      const ami = tieList(S, p).find(q => q.job === o.place);
      const terms = [['salaire proposé', D.poidsSalaire.valeur * ln(sal / base)]];
      if (o.via || ami) terms.push(['un·e proche y travaille', D.poidsReseau.valeur]);
      return { terms, o, sal, ami: o.via || ami };
    });
    const c = opts.length > 1 ? choose(S, opts) : (opts[0].prob = 1, opts[0]);
    p.job = c.o.place;
    p.salaire = c.sal;
    via = c.o.via;
    if (!silent) choisirTrajet(S, p, true);
    if (S.obs && !silent) { S.obs.hires = (S.obs.hires || 0) + 1; if (via) S.obs.hiresVia = (S.obs.hiresVia || 0) + 1; }
    if (!silent) {
      ev(S, p, 'Embauche à ' + p.job + ' (' + p.salaire + ' €/mois)' + (via ? ', grâce à ' + nameOf(via) : '') + (opts.length > 1 ? ', parmi ' + opts.length + ' offres' : '') + '.');
      if (opts.length > 1) remember(S, p, 'Choisit un emploi à ' + p.job + ' parmi ' + opts.length + ' offres', c.terms, c.prob);
    }
  }
  const placeEdu = nom => (LIEUX.find(l => l.nom === nom) || { edu: 0 }).edu;

  function ev(S, p, txt) { p.log.push({ d: S.day, t: txt }); if (p.log.length > 120) p.log.shift(); }
  function chron(S, txt, id) { S.chron.push({ d: S.day, t: txt, id: id || null }); if (S.chron.length > 300) S.chron.shift(); }
  function hist(S, txt) { S.history.push({ d: S.day, t: txt }); chron(S, txt); }

  function tie(a, b, w) {
    if (a === b) return;
    a.ties[b.id] = Math.min(1, (a.ties[b.id] || 0) + w);
    b.ties[a.id] = Math.min(1, (b.ties[a.id] || 0) + w);
  }

  function couple(S, a, b, silent) {
    a.partner = b.id; b.partner = a.id; a.since = b.since = S.day;
    if (!silent) {
      const home = newHome(S, Math.max(a.cls, b.cls));
      for (const x of [a, b]) moveWithKids(S, x, home);
    }
  }

  function moveWithKids(S, p, home) {
    const old = p.home;
    for (const cid of p.children) {
      const c = S.byId.get(cid);
      if (c && c.alive && ageOf(S, c) < 18 && c.home.x === old.x && c.home.y === old.y) c.home = { x: home.x, y: home.y };
    }
    p.home = { x: home.x, y: home.y };
  }

  // Lieu de rencontre principal d'une personne
  function venueOf(S, p) {
    const age = ageOf(S, p);
    if (p.statut === 'enfant') return age >= 3 ? 'École' : null;
    if (p.statut === 'étudiant') return 'Université';
    if (p.statut === 'actif' && p.job) return p.job;
    return null;
  }

  // Club de sport ou sorties : les lieux de loisirs où l'on croise d'autres habitués
  const loisirOf = (S, p) => p.club && p.culture ? (S.day / M + p.id) % 2 ? 'club' : 'sorties' : p.club ? 'club' : p.culture ? 'sorties' : null;

  // Les gens se croisent au travail, à l'école, dans le quartier ; les liens s'usent s'ils ne sont pas entretenus
  function socialize(S, init) {
    const r = S.r, venues = new Map(), quartier = 1 - 0.3 * (S.temps && !init ? S.temps.sorties / A.meteo.sorties : 1);
    const add = (k, p) => { if (!venues.has(k)) venues.set(k, []); venues.get(k).push(p); };
    const alive = S.people.filter(p => p.alive);
    for (const p of alive) {
      const v = venueOf(S, p); if (v) add(v, p);
      if (ageOf(S, p) >= 12) add('quartier' + districtOf(p.home), p);
      if (p.club) add('club', p);
      if (p.culture) add('sorties', p);
    }
    for (const p of alive) {
      if (ageOf(S, p) < 4) continue;
      const tries = (init ? 1 : 0) + (r() < 0.25 + 0.6 * p.extra ? 1 : 0);
      for (let i = 0; i < tries; i++) {
        // le quartier compte pour 30 % des rencontres, davantage par beau temps, moins sous la pluie et dans le froid
        const travail = r() < quartier, lo = loisirOf(S, p);
        const v = travail ? venueOf(S, p) || lo : lo && r() < HB.rencontres.valeur ? lo : 'quartier' + districtOf(p.home);
        const pool = v && venues.get(v);
        if (!pool || pool.length < 2) continue;
        const q = pool[Math.floor(r() * pool.length)];
        if (q === p) continue;
        // affinité : âge, classe, valeurs proches et un peu de hasard
        const aff = Math.exp(-Math.abs(ageOf(S, q) - ageOf(S, p)) / 15) * (q.cls === p.cls ? 1 : 0.6) * (1 - Math.abs(q.trad - p.trad)) * (0.5 + r());
        if (aff > 0.35) tie(p, q, 0.25);
      }
      if (!init) {
        for (const id in p.ties) {
          const q = S.byId.get(+id);
          if (!q || !q.alive) { delete p.ties[id]; continue; }
          if (id == p.partner || p.parents.includes(+id) || p.children.includes(+id)) continue;
          p.ties[id] -= 0.01;
          if (p.ties[id] <= 0) delete p.ties[id];
        }
      }
    }
  }

  const tieList = (S, p) => { const l = []; for (const id in p.ties) { const q = S.byId.get(+id); if (q && q.alive) l.push(q); } return l; };

  function step(S) {
    S.day++;
    if (S.day % M !== 0) return;
    const r = S.r, C = S.ctx;
    const newYear = Math.floor(S.day / Y) !== Math.floor((S.day - M) / Y);
    if (newYear) archiver(S);
    if (newYear) { yearEvents(S); S.nvSorted = null; }
    // Demande adressée aux entreprises : nationale pour celles qui vendent hors de la ville,
    // dépenses des habitants du mois précédent pour les commerces et services locaux (multiplicateur local, Moretti 2010)
    const conso = S.lastConso || 0;
    C.consoRef = C.consoRef ? C.consoRef + (conso - C.consoRef) / 36 : conso;
    C.demande = {
      export: 1 - (C.recession ? CAL.histoire.recessionProfondeur.valeur : 0),
      local: C.consoRef > 0 ? clamp(conso / C.consoRef, 0.3, 2) : 1,
      public: 1
    };
    const N = { export: 0, local: 0, public: 0 };
    for (const p of S.people) if (p.alive && p.statut === 'actif' && p.job) N[placeOf(p.job).secteur]++;
    // Chaque secteur vise ses effectifs habituels (moyenne sur 10 ans) multipliés par la demande du moment
    C.nref = C.nref || {}; C.tension = {};
    for (const k in N) {
      C.nref[k] = C.nref[k] == null ? N[k] : C.nref[k] + (N[k] - C.nref[k]) / 120;
      C.tension[k] = clamp(C.nref[k] * C.demande[k] / Math.max(1, N[k]), 0.3, 2);
    }
    C.econ = (C.demande.export + C.demande.local + 1) / 3;

    const T = S.temps = tempsDuMois(S);
    socialize(S, false);
    const alive = S.people.filter(p => p.alive);
    const n = alive.length;
    const singles = [];
    for (const p of alive) { monthPerson(S, p, n); if (p.alive && !p.partner && ageOf(S, p) >= 18) singles.push(p); }
    migrations(S, n);
    bilanMeteo(S, T);

    // Rencontres amoureuses : l'occasion vient de l'entourage ou du hasard ; chacun choisit parmi les personnes croisées
    // ou préfère rester seul·e, et l'autre doit accepter à son tour
    const attrait = (x, y) => [
      ['écart d\'âge', -Math.abs(ageOf(S, x) - ageOf(S, y)) / 5],
      ['milieu social', x.cls === y.cls ? 0 : ln(0.75)],
      ['valeurs', ln(1.2 - Math.abs(x.trad - y.trad))],
      ['caractère sociable', ln(0.5 + y.extra)]
    ];
    const SEUL = ln(0.15);
    for (const p of singles) {
      if (p.partner || !p.alive) continue;
      const age = ageOf(S, p);
      const pm = A.rencontre * rEffect(0.15, p.extra) * (age < 22 ? 0.5 : age < 35 ? 1.2 : age < 55 ? 0.7 : 0.3);
      if (r() > pm) continue;
      const wantSame = r() < 0.06;
      const fromTies = tieList(S, p).filter(q => !q.partner && ageOf(S, q) >= 18);
      const opts = [{ terms: [['rester seul·e', SEUL]], q: null }], seen = new Set();
      for (let i = 0; i < 12; i++) {
        const q = (fromTies.length && r() < CAL.couple.rencontreDansEntourage.valeur * 0.7) ? fromTies[Math.floor(r() * fromTies.length)] : singles[Math.floor(r() * singles.length)];
        if (q === p || q.partner || !q.alive || seen.has(q.id)) continue;
        if ((q.sex === p.sex) !== wantSame) continue;
        if (p.parents.includes(q.id) || q.parents.includes(p.id) || (p.parents.length && p.parents[0] === q.parents[0])) continue;
        seen.add(q.id); opts.push({ terms: attrait(p, q), q });
      }
      const c = choose(S, opts), best = c.q;
      if (!best) continue;
      // l'autre personne décide à son tour
      const back = attrait(best, p); back.push(['plutôt que rester seul·e', -SEUL]);
      const pb = decide(S, back);
      if (!pb) continue;
      const met = p.ties[best.id] ? 'rencontré·e dans son entourage' : 'rencontré·e par hasard';
      if (S.obs) { S.obs.unions = (S.obs.unions || 0) + 1; if (p.ties[best.id]) S.obs.unionsTies = (S.obs.unionsTies || 0) + 1; if (best.cls === p.cls) S.obs.unionsSameCls = (S.obs.unionsSameCls || 0) + 1; }
      couple(S, p, best); tie(p, best, 1);
      ev(S, p, 'Se met en couple avec ' + nameOf(best) + ' (' + met + ').');
      ev(S, best, 'Se met en couple avec ' + nameOf(p) + '.');
      remember(S, p, 'Choisit ' + nameOf(best) + ' parmi ' + (opts.length - 1) + ' personne' + (opts.length > 2 ? 's' : '') + ' rencontrée' + (opts.length > 2 ? 's' : ''), c.terms, c.prob);
      remember(S, best, 'Accepte de se mettre en couple avec ' + nameOf(p), back, pb);
    }
    // Les normes collectives suivent lentement les valeurs des habitants, avec une tendance séculaire à la modernisation
    const adults = alive.filter(p => p.alive && ageOf(S, p) >= 18);
    if (adults.length) {
      const mean = adults.reduce((s, p) => s + p.trad, 0) / adults.length;
      C.trad = clamp(C.trad + 0.02 * (mean - C.trad) + CAL.valeurs.tendanceAnnuelle.valeur / 12 * C.trad * (1 - C.trad) / 0.24, 0, 1); // la tendance s'essouffle près des extrêmes
    }
    if (newYear) reclass(S);
    if (S.def.observe) observe(S, alive);
    record(S);
  }

  // Événements historiques : l'histoire de la ville n'est pas écrite d'avance
  function yearEvents(S) {
    const r = S.r, C = S.ctx;
    if (C.recession > 0) { if (!--C.recession) hist(S, 'Fin de la récession.'); }
    else if (r() < CAL.histoire.recessionParAn.valeur) { C.recession = 1; hist(S, 'Récession nationale : les entreprises qui vendent hors de la ville perdent des commandes.'); }
    // Le commerce local suit les dépenses des habitants : ralentissement ou reprise qui naissent dans la ville
    const dl = C.demande ? C.demande.local : 1;
    if (!C.localBas && dl < 0.93) { C.localBas = true; hist(S, 'Les habitants dépensent moins : les commerces et services de la ville ralentissent.'); }
    else if (C.localBas && dl > 0.98) { C.localBas = false; hist(S, 'Les dépenses des habitants repartent : le commerce local se redresse.'); }
    if (C.epidemie > 0) { if (!--C.epidemie) hist(S, 'L\'épidémie recule.'); }
    else if (r() < CAL.histoire.epidemieMajeureParAn.valeur) { C.epidemie = 1; hist(S, 'Une épidémie touche la ville.'); }
    if (Math.floor(S.day / Y) % CAL.decisions.electionTousLesAns.valeur === 0) { election(S); voteVelo(S); }
  }
  // Élections : chaque adulte vote pour ou contre davantage de bourses d'études, selon ses valeurs et ses intérêts
  function election(S) {
    const V = CAL.decisions.vote, C = S.ctx;
    let oui = 0, n = 0;
    for (const p of S.people) {
      if (!p.alive || ageOf(S, p) < 18) continue;
      const jeunes = ageOf(S, p) < 30 || p.children.some(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 18; });
      const terms = [['valeurs progressistes', V.valeurs * (0.5 - p.trad)]];
      if (jeunes) terms.push(['enfants ou jeunesse', V.enfants]);
      if (p.cls === 2) terms.push(['impôts plus lourds', V.impots]);
      if (p.edu >= 2) terms.push(['diplômé·e du supérieur', V.diplome]);
      n++; if (decide(S, terms)) oui++;
    }
    if (!n) return;
    const part = oui / n, pc = Math.round(100 * part) + ' %', E = CAL.decisions.effetBourses.valeur;
    // la ville part du niveau actuel de bourses (0) ; chaque élection peut l'augmenter ou le réduire d'un cran, dans une limite de deux crans
    if (part > 0.5 && C.eduBoost < 2 * E - 1e-9) { C.eduBoost += E; hist(S, 'Élections : ' + pc + ' des électeurs votent pour plus de bourses d\'études, qui sont augmentées.'); }
    else if (part < 0.5 && C.eduBoost > -2 * E + 1e-9) { C.eduBoost -= E; hist(S, 'Élections : seulement ' + pc + ' pour les bourses d\'études, qui sont réduites.'); }
    else hist(S, 'Élections : ' + pc + ' pour plus de bourses d\'études ; rien ne change.');
  }

  // Au même scrutin, les habitants se prononcent sur des aménagements cyclables
  function voteVelo(S) {
    const V = HB.ecologie.vote, C = S.ctx; let oui = 0, n = 0;
    if (C.velo >= 5) return; // réseau complet
    for (const p of S.people) {
      if (!p.alive || ageOf(S, p) < 18) continue;
      const terms = [['écologie', V.ecologie * ecolo(S, p)]];
      if (p.trajet === 'velo' || p.trajet === 'marche') terms.push(['se déplace à vélo ou à pied', V.cycliste]);
      if (p.trajet === 'voiture') terms.push(['tient à la voiture', V.voiture]);
      n++; if (decide(S, terms)) oui++;
    }
    if (!n) return;
    const pc = Math.round(100 * oui / n) + ' %', c = C.velo || 0;
    if (oui / n > 0.5) { C.velo = c + 1; hist(S, 'Vote sur les pistes cyclables : ' + pc + ' pour. La ville en construit' + (c === 4 ? ', le réseau est complet.' : '.')); }
    else hist(S, 'Vote sur les pistes cyclables : ' + pc + ' pour. Le projet est rejeté.');
  }

  // ===== Migrations =====
  // Ménage : la personne, son ou sa partenaire et leurs enfants mineurs qui vivent avec eux
  function menage(S, p) {
    const g = [p], q = p.partner ? S.byId.get(p.partner) : null;
    if (q && q.alive) g.push(q);
    for (const x of g.slice()) for (const id of x.children) { const c = S.byId.get(id); if (c && c.alive && c.statut === 'enfant' && c.home.x === x.home.x && c.home.y === x.home.y && !g.includes(c)) g.push(c); }
    return g;
  }
  const liste = g => g.length === 1 ? nameOf(g[0]) : g.filter(x => x.statut !== 'enfant').map(nameOf).join(' et ') + (g.some(x => x.statut === 'enfant') ? ' et ' + (k => k + (k > 1 ? ' enfants' : ' enfant'))(g.filter(x => x.statut === 'enfant').length) : '');
  function migrations(S, n) {
    const r = S.r, C = S.ctx, W = CAL.migrations, R = W.raisons, O = S.obs && (S.obs.migr || (S.obs.migr = { dep: 0, arr: 0, att: 0, expo: 0, expoRes: 0, retours: 0 }));
    const actifs = S.people.filter(p => p.alive && p.statut === 'actif'), adultes = S.people.filter(p => p.alive && p.statut !== 'enfant');
    const chomage = actifs.length > 20 ? actifs.filter(p => !p.job).length / actifs.length : CAL.emploi.chomage.ensemble, dCho = clamp(chomage - CAL.emploi.chomage.ensemble, -0.1, 0.2);
    // --- Départs : chaque adulte pèse le pour et le contre ; le ménage part ensemble ---
    let vivants = n;
    for (const p of adultes) {
      if (!p.alive) continue;
      const age = ageOf(S, p), q = p.partner ? S.byId.get(p.partner) : null, nt = p.nl, taux = palier(W.departParAn.points, age, 1);
      if (O) { O.att += taux / 12; for (const id of p.children) { const c = S.byId.get(id); if (c && c.alive && c.statut === 'enfant') O.att += palier(W.departParAn.points, ageOf(S, c), 1) / 24; } }
      const terms = [[null, logit(A.migrations.depart * taux / 12 / (q ? 2 : 1))]];
      if (p.statut === 'actif' && !p.job) terms.push(['chômage', R.chomage]);
      if (nt < 2) terms.push(['peu d\'attaches', R.seul]); else if (nt >= 8) terms.push(['nombreux proches sur place', R.proches]);
      if ((p.parts && p.parts.im > 0) || (q && q.parts && q.parts.im > 0)) terms.push(['propriétaire de son logement', R.proprietaire]);
      if (Math.abs(dCho) > 0.01) terms.push([dCho > 0 ? 'peu d\'emplois en ville' : 'emploi facile en ville', R.conjoncture * dCho]);
      const pr = decide(S, terms); if (!pr) continue;
      const g = menage(S, p), motif = p.statut === 'actif' && !p.job ? 'pour chercher du travail ailleurs' : p.statut === 'étudiant' ? 'pour ses études' : p.statut === 'retraité' ? 'pour sa retraite' : p.job && r() < 0.6 ? 'pour un emploi ailleurs' : 'pour changer de vie';
      remember(S, p, 'Décide de quitter la ville ' + motif, terms, pr);
      for (const x of g) {
        if (x.job) emploisSuivent(S, x.job, -1);
        x.alive = false; x.parti = S.day; x.job = null; if (x.statut !== 'retraité') x.salaire = 0;
        ev(S, x, 'Quitte la ville' + (g.length > 1 ? ' avec sa famille' : '') + ' ' + motif + '.');
        const P = partsOf(x); P.ep += P.im - (P.dette || 0); P.im = 0; P.dette = 0; P.mens = 0; x.wealth = partsSum(P); // le logement est vendu
        for (const id in x.ties) { const y = S.byId.get(+id); if (y && y.alive && x.ties[id] >= 0.75 && !g.includes(y)) ev(S, y, nameOf(x) + ' quitte la ville.'); }
      }
      S.partis.push(g.map(x => x.id)); if (S.partis.length > 400) S.partis.shift();
      chron(S, liste(g) + (g.length > 1 ? ' quittent' : ' quitte') + ' la ville ' + motif + '.', p.id);
      vivants -= g.length; S.totals.departs = (S.totals.departs || 0) + g.length; S.month.departs += g.length; if (O) O.dep += g.length;
    }
    // --- Arrivées : la région compte toujours des candidats ; leur nombre suit la taille de la ville, moins que proportionnellement ---
    const res = Math.pow(Math.max(0, vivants), W.reseau.valeur) * Math.pow(S.n0, 1 - W.reseau.valeur);
    if (O) { O.expo += vivants / 12; O.expoRes += res / 12; }
    let cand = (A.migrations.arrivee * res / MENAGE_MOYEN + W.pionniers.valeur) / 12 * 2; // un candidat sur deux renonce en temps normal
    const bonheur = adultes.length ? adultes.reduce((s, p) => s + p.happy, 0) / adultes.length : 0.7;
    while (cand > 0) {
      if (r() < cand) {
        const terms = [];
        if (Math.abs(dCho) > 0.01) terms.push([dCho > 0 ? 'peu d\'emplois en ville' : 'emploi facile en ville', -R.conjoncture * dCho]);
        if (Math.abs(bonheur - 0.7) > 0.01) terms.push([bonheur > 0.7 ? 'bonne ambiance en ville' : 'ville morose', R.bienEtre * (bonheur - 0.7)]);
        if (vivants < 0.6 * S.n0) terms.push(['logements libres', 0.5]);
        if (vivants > 1.4 * S.n0) terms.push(['logements rares', -3 * (vivants / S.n0 - 1.4)]);
        const pr = decide(S, terms);
        if (pr) { const g = (r() < W.retours.valeur && revenir(S)) || nouveauMenage(S); accueillir(S, g, terms, pr); vivants += g.length; if (O) { O.arr += g.length; if (g[0].retour) O.retours += g.length; } }
      }
      cand--;
    }
    if (S.vide && vivants > 0) { S.vide = false; hist(S, 'La ville renaît : de nouveaux habitants s\'installent dans les logements abandonnés.'); }
    else if (!vivants && !S.vide) { S.vide = true; hist(S, 'La ville est déserte. Elle attend de nouveaux arrivants.'); }
  }
  // Les emplois suivent les habitants : qui s'installe avec un travail ajoute un poste aux effectifs habituels, qui part l'emporte
  function emploisSuivent(S, nom, d) { const N = S.ctx.nref, k = placeOf(nom).secteur; if (N && N[k] != null) N[k] = Math.max(1, N[k] + d); }
  const MENAGE_MOYEN = 1.75; // personnes par ménage arrivant (enfants compris)
  // D'anciens habitants reviennent, avec leur famille, un à quinze ans après leur départ
  function revenir(S) {
    for (let i = 0; i < 4 && S.partis.length; i++) {
      const k = Math.floor(S.r() * S.partis.length), g = S.partis[k].map(id => S.byId.get(id)), ans = (S.day - g[0].parti) / Y;
      if (ans < 1 || ageOf(S, g[0]) > 80) continue;
      S.partis.splice(k, 1);
      const home = newHome(S, g[0].cls);
      for (const x of g) {
        x.alive = true; x.parti = undefined; x.retour = true; x.home = { x: home.x, y: home.y }; x.health = Math.min(x.health, healthCap(ageOf(S, x)));
        if (!S.people.includes(x)) S.people.push(x);
        // On revient le plus souvent avec un travail, comme les autres arrivants
        if (x.statut === 'actif' && ageOf(S, x) < AGE_RETRAITE && S.r() < 0.9) { hire(S, x, null, true); emploisSuivent(S, x.job, 1); }
        for (const id in x.ties) { const y = S.byId.get(+id); if (!y || (!y.alive && !g.includes(y))) delete x.ties[id]; else if (y.alive) y.ties[x.id] = Math.max(y.ties[x.id] || 0, x.ties[id]); }
      }
      return g;
    }
    return null;
  }
  const HORS_ORIGINE = 0.46; // part des adultes dans une autre classe que leurs parents, comme chez les habitants nés en ville
  // Un ménage venu d'ailleurs : âge des personnes qui changent de département (INSEE)
  function nouveauMenage(S) {
    const r = S.r, W = CAL.migrations, pts = W.agesArrivants.points;
    let x = r() * pts.reduce((s, t) => s + t[2], 0), t = pts[0]; for (const u of pts) { t = u; if ((x -= u[2]) <= 0) break; }
    const age = t[0] + r() * (t[1] - t[0]), cls = r() < 0.35 ? 0 : r() < 0.77 ? 1 : 2, nom = pick(S, NOMS), home = newHome(S, cls), etr = r() < W.etranger.valeur;
    const trad = () => clamp(S.ctx.trad - (age - 45) * CAL.valeurs.tendanceAnnuelle.valeur * S.ctx.trad * (1 - S.ctx.trad) / 0.24 + norm(S) * 0.15, 0, 1);
    const neuf = o => { const p = person(S, { cls, home, nom, trad: trad(), ...o }); p.arrive = S.day; if (etr) p.etranger = true;
      // Il arrive déjà adulte, avec son histoire : sa classe n'est pas forcément celle de ses parents
      if (o.age >= 25 && r() < HORS_ORIGINE) p.clsOrig = cls === 1 ? (r() < 0.6 ? 0 : 2) : 1;
      return p;
    };
    // Avant la retraite, l'ancien logement est vendu : on arrive locataire, avec son épargne, et on rachète plus tard
    const installe = p => {
      initAdult(S, p);
      if (p.job) emploisSuivent(S, p.job, 1);
      if (p.statut === 'retraité') return;
      const P = partsOf(p), plaf = CAL.patrimoine.actifs.epargne.plafond, w = P.ep + P.im + P.pl;
      P.im = 0; P.ep = Math.min(w, plaf); P.pl = w - P.ep;
    };
    const a = neuf({ sex: r() < 0.5 ? 'F' : 'M', age }), g = [a]; installe(a);
    if (r() < (age < 25 ? 0.12 : age < 30 ? 0.45 : age < 55 ? 0.6 : age < 70 ? 0.55 : age < 80 ? 0.45 : 0.25)) {
      const b = neuf({ sex: r() < 0.95 ? (a.sex === 'F' ? 'M' : 'F') : a.sex, age: clamp(age + norm(S) * 3, 18, 95), nom: pick(S, NOMS) });
      installe(b); couple(S, a, b, true); if (r() < (age < 30 ? 0.2 : age < 40 ? 0.5 : age < 60 ? 0.7 : 0.9)) a.married = b.married = true; tie(a, b, 1); g.push(b);
      if (a.sex !== b.sex && age >= 25 && age < 55) for (let i = Math.floor(r() * 3.4); i > 0; i--) {
        const c = neuf({ sex: r() < 0.5 ? 'F' : 'M', age: r() * Math.min(17, age - 22), nom: (a.sex === 'M' ? a : b).nom });
        c.parents = [a.id, b.id]; a.children.push(c.id); b.children.push(c.id); tie(c, a, 1); tie(c, b, 1); g.push(c);
      }
    }
    return g;
  }
  function accueillir(S, g, terms, pr) {
    const a = g[0], motif = a.retour ? 'de retour après une absence' : a.statut === 'étudiant' ? 'pour ses études' : a.statut === 'retraité' ? 'pour sa retraite' : a.job ? 'pour un emploi' : 'pour chercher du travail';
    for (const x of g) ev(S, x, (x.retour ? 'Revient vivre en ville' : 'Arrive en ville' + (x.etranger ? ', venu·e de l\'étranger' : '')) + (g.length > 1 ? ' avec sa famille' : '') + (x === a && !a.retour ? ' ' + motif : '') + '.');
    remember(S, a, a.retour ? 'Choisit de revenir en ville' : 'Choisit de s\'installer en ville ' + motif, terms, pr);
    chron(S, liste(g) + (g.length > 1 ? (a.retour ? ' reviennent en ville' : ' s\'installent en ville') : (a.retour ? ' revient en ville' : ' s\'installe en ville')) + (a.retour ? '' : ' ' + motif) + '.', a.id);
    S.totals.arrivees = (S.totals.arrivees || 0) + g.length; S.month.arrivees += g.length;
  }
  // Chaque année, les disparus sortent de la liste active ; leurs fiches restent, allégées après 60 ans
  function archiver(S) {
    S.partis = S.partis.filter(g => { const a = S.byId.get(g[0]); return a && !a.alive && S.day - a.parti <= 15 * Y; });
    const partis = S.people.filter(p => !p.alive);
    if (partis.length) S.people = S.people.filter(p => p.alive);
    S.archives = S.archives || []; S.anciens = S.anciens || [];
    for (const p of partis) S.archives.push(p);
    let k = 0; while (k < S.archives.length && S.day - (S.archives[k].death ?? S.archives[k].parti ?? S.day) > 60 * Y) {
      const p = S.archives[k++]; if (p.alive) continue;
      p.log = p.log.slice(-6); p.choix = undefined; p.ties = {}; p.parts = undefined; S.anciens.push(p);
    }
    if (k) S.archives.splice(0, k);
    // On oublie ceux dont aucun habitant n'est l'enfant ou le parent, et on ne garde qu'un relevé par an au-delà d'un siècle
    if (Math.floor(S.day / Y) % 10 === 0) {
      const cites = new Set(); for (const p of S.people) { for (const id of p.parents) cites.add(id); for (const id of p.children) cites.add(id); }
      S.anciens = S.anciens.filter(p => p.alive ? false : cites.has(p.id) || (S.byId.delete(p.id), false));
      const lim = S.day - 100 * Y; let an = -1;
      S.stats = S.stats.filter(x => { if (x.d > lim) return true; const a = Math.floor(x.d / Y); if (a === an) return false; an = a; return true; });
    }
    // Une ligne tous les dix ans sur le mouvement de la population
    const an = Math.floor(S.day / Y);
    if (an % 10 === 0) {
      const T = S.totals, d = S.bilan10 || {}, f = x => (T[x] || 0) - (d[x] || 0);
      hist(S, 'Bilan de dix ans : ' + f('naissances') + ' naissances, ' + f('deces') + ' décès, ' + f('arrivees') + ' arrivées, ' + f('departs') + ' départs. La ville compte ' + S.people.length + ' habitants.');
      S.bilan10 = { ...T };
    }
  }

  function monthPerson(S, p, n) {
    const r = S.r, C = S.ctx, age = ageOf(S, p);
    const ties = tieList(S, p); p.nl = ties.length;

    // --- Influence de l'entourage sur les valeurs (plus forte chez les jeunes et les esprits ouverts) ---
    if (ties.length && age >= 12) {
      const m = ties.reduce((s, q) => s + q.trad, 0) / ties.length;
      p.trad = clamp(p.trad + (m - p.trad) * 0.01 * (0.5 + p.ouv) * (age < 30 ? 1 : CAL.valeurs.stabiliteAdulte.valeur), 0, 1);
    }

    // --- Santé ---
    p.health -= 0.0006 * Math.max(0, age - 30) / 10;
    const ill = 0.004 * (1 + age / 30) * (C.epidemie ? 2 : 1);
    if (r() < ill) { const g = 0.1 + r() * 0.25; p.health -= g; ev(S, p, g > 0.25 ? 'Grave maladie.' : (C.epidemie ? 'Attrape la maladie de l\'épidémie.' : 'Tombe malade.')); }
    p.health = clamp(p.health + 0.008, 0.02, healthCap(age));

    // Coup de chaleur ou déshydratation : passages aux urgences, répartis selon la chaleur du mois
    const T = S.temps, chaud = T.chaleur + T.canicule, UR = CAL.meteo.urgences;
    if (chaud > 0) {
      const parAn = UR.parDeces * 4250 / 68e6 * (age >= 75 ? UR.part75 / 0.10 : (1 - UR.part75) / 0.90);
      if (r() < parAn / 12 * chaud / A.meteo.charge) { p.health = Math.max(0.02, p.health - 0.1 - r() * 0.15); S.totals.urgencesChaleur = (S.totals.urgencesChaleur || 0) + 1; ev(S, p, 'Passe aux urgences : ' + (T.canicule ? 'coup de chaleur pendant la canicule.' : 'déshydratation par forte chaleur.')); }
    }

    // --- Mortalité : loi de Gompertz, modulée par sexe, classe, santé, isolement ---
    // Base : Gompertz calé sur l'espérance de vie INSEE 2023 ; classe : écart cadres-ouvriers INSEE ;
    // santé relative à la normale pour l'âge ; isolement (Holt-Lunstad 2010) ; personnalité (Roberts 2007) ; épidémie (INSEE 2020)
    const MO = CAL.mortalite;
    let h = age < 1 ? MO.mortaliteInfantile.valeur : hazard(p.sex, p.cls, age);
    h *= Math.exp(2 * (healthCap(age) - p.health));
    if (age >= 18) h *= (ties.length < 2 ? MO.isolementOR.valeur : 1) * rEffect(MO.personnalite.cons, p.cons) * rEffect(MO.personnalite.extra, p.extra) * rEffect(MO.personnalite.nevr, p.nevr);
    // Sport régulier (Arem 2015), vélo quotidien (Celis-Morales 2017), sorties culturelles (Fancourt 2019)
    if (p.sport) h *= HB.sport.mortalite.valeur;
    if (p.trajet === 'velo') h *= HB.trajet.mortaliteVelo.valeur;
    if (p.culture) h *= HB.culture.mortalite.valeur;
    if (C.epidemie) h *= 1 + MO.epidemieSurmortalite.valeur;
    // Saison et météo : le froid, la chaleur et les canicules ajoutent un risque ; le niveau moyen reste calé sur l'espérance de vie
    const hs = h * (1 + A.meteo.hiver * T.saison), rm = risqueMeteo(T, p, age, ties.length < 2);
    const hf = hs * rm.froid, hc = hs * rm.chaleur, hk = hs * rm.canicule;
    h = hs + hf + hc + hk;
    if (S.obs) {
      const O = S.obs.meteo || (S.obs.meteo = { h: 0, froid: 0, chaleur: 0, canicule: 0, chaleur75: 0, canBase: 0, charge: 0, sorties: 0, n: 0, mois: new Array(12).fill(0), pm: new Array(12).fill(0) });
      const mo = Math.floor(((S.day - M / 2) % Y) / Y * 12);
      O.h += h; O.froid += hf; O.chaleur += hc; O.canicule += hk; if (age >= 75) O.chaleur75 += hc + hk;
      O.canBase += (hs + hf) * T.jours / M; O.charge += chaud; O.sorties += T.sorties; O.n++; O.mois[mo] += h; O.pm[mo]++;
    }
    if (S.obs && age >= 30) { const b = hazard(p.sex, p.cls, age); S.obs.hBase = (S.obs.hBase || 0) + b; S.obs.hFinal = (S.obs.hFinal || 0) + h; }
    const sort = r() * 12;
    if (sort < h) {
      const quoi = sort < hs ? null : sort < hs + hf ? 'froid' : sort < hs + hf + hc ? 'chaleur' : 'canicule';
      if (quoi) { S.totals[quoi] = (S.totals[quoi] || 0) + 1; if (quoi === 'canicule') { const e = S.episodes.canicule || T.finis.find(x => x.nom === 'canicule'); if (e) e.morts++; } }
      if (quoi) return die(S, p, quoi === 'froid' ? 'maladie aggravée par le froid' : quoi === 'chaleur' ? 'forte chaleur' : 'canicule');
      return die(S, p, p.health < 0.4 ? (C.epidemie ? 'épidémie' : 'maladie') : age > 70 ? 'vieillesse' : 'accident');
    }

    // --- Parcours scolaire : l'entourage compte (part des proches diplômés) ---
    if (p.statut === 'enfant' && age >= 18) {
      const educated = ties.length ? ties.filter(q => q.edu >= 2).length / ties.length : 0;
      p.edu = eduDraw(S, p, 1.0 * (educated - 0.3), true);
      if (S.obs) { const O = S.obs.edu || (S.obs.edu = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); O[p.clsOrig][p.edu]++; }
      if (p.edu >= 2) { p.statut = 'étudiant'; ev(S, p, 'Obtient le bac et entre dans le supérieur.'); choisirFiliere(S, p, true); }
      else { p.statut = 'actif'; ev(S, p, p.edu ? 'Obtient un diplôme du secondaire et cherche un emploi.' : 'Quitte l\'école sans diplôme.'); }
    }
    if (p.statut === 'étudiant' && age >= (p.edu === 3 ? 23 : 21)) {
      if (r() < 0.1 * (1 - p.cons)) { p.edu = 1; p.statut = 'actif'; ev(S, p, 'Abandonne ses études.'); }
      else { p.statut = 'actif'; ev(S, p, 'Diplômé·e (' + EDU[p.edu] + ').'); }
    }
    if ((p.statut === 'actif' || p.statut === 'au foyer') && age >= AGE_RETRAITE) {
      p.statut = 'retraité'; const pen = Math.round((p.job ? p.salaire : salaryFor(S, p) * 0.6) * 0.7);
      p.job = null; p.salaire = pen; ev(S, p, 'Part à la retraite (' + pen + ' €/mois).');
    }

    // --- Emploi : le réseau aide à trouver (force des liens faibles) ---
    if (p.statut === 'actif') {
      if (p.job) {
        // licenciements habituels, plus une partie des sureffectifs quand la demande baisse
        const dem = demandOf(S, p.job), lose = S_LOSE[p.edu] * rEffect(-0.1, p.cons) / dem + (dem < 1 ? CAL.economie.ajustementEmploi.valeur * (1 - dem) : 0);
        if (r() < lose) { ev(S, p, 'Perd son emploi à ' + p.job + (dem < 0.95 ? ', faute de commandes' : '') + '.'); p.job = null; p.salaire = 0; p.jobLoss = S.day; }
        else if (r() < 0.003 * rEffect(0.2, p.cons) * dem) { p.amb = Math.min(1, p.amb + 0.15); p.salaire = Math.round(salaryFor(S, p)); ev(S, p, 'Promotion, salaire porté à ' + p.salaire + ' €/mois.'); }
        else if (S.day % Y < M) p.salaire = Math.round(salaryFor(S, p)); // progression à l'ancienneté
        else if (p.partner && p.children.some(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 6; })) {
          // Rester au foyer pour élever ses enfants : valeurs, normes de genre, écart de salaire avec le conjoint
          const q = S.byId.get(p.partner);
          if (q && q.job && p.trad > 0.5) {
            const terms = [['envie de s\'occuper des enfants', ln(0.008 * (p.trad - 0.5))], ['salaire du conjoint plus élevé', ln(q.salaire / Math.max(1, p.salaire))]];
            if (p.sex === 'M') terms.push(['normes de genre', ln(0.15)]);
            const pr = decide(S, terms);
            if (pr) { ev(S, p, 'Quitte son emploi pour élever ses enfants.'); remember(S, p, 'Quitte son emploi pour élever ses enfants', terms, pr); p.job = null; p.salaire = 0; p.statut = 'au foyer'; }
          }
        }
      } else {
        // Un quart des emplois sont trouvés par relations (INSEE) : sans réseau, on cherche un peu moins vite
        const working = ties.filter(q => q.job);
        const net = Math.min(1, working.length / 3);
        const dPool = LIEUX.filter(l => l.type === 'travail' && l.edu <= p.edu && l.edu >= p.edu - 2);
        const dem = dPool.reduce((s, l) => s + demandOf(S, l.nom), 0) / dPool.length;
        const find = F_FIND * dem * (0.8 + 0.4 * net);
        if (r() < find) hire(S, p, working.length && r() < CAL.emploi.viaReseau.valeur / Math.max(0.3, net) * net ? pick(S, working) : null);
      }
    } else if (p.statut === 'au foyer' && (!p.partner || r() < 0.01 * (1 - p.trad))) {
      p.statut = 'actif'; ev(S, p, 'Reprend une recherche d\'emploi.');
    }

    // --- Coups de chance et de malchance ---
    if (age >= 18) {
      const x = r();
      if (x < 0.00008) { p.wealth += 250000; ev(S, p, 'Gagne au loto (250 000 €) !'); chron(S, nameOf(p) + ' gagne au loto.', p.id); }
      else if (x < 0.0012) { const g = Math.round(2000 + r() * 20000); p.wealth += g; ev(S, p, 'Petit héritage inattendu (' + g + ' €).'); }
      else if (x < 0.0022) { p.health -= 0.25; ev(S, p, 'Accident de la route.'); }
      else if (x < 0.0032) { const l = Math.round(1000 + r() * 5000); p.wealth -= l; ev(S, p, 'Cambriolage (' + l + ' € de pertes).'); }
      else if (x < 0.0037 && p.job) { p.wealth -= 15000; ev(S, p, 'Mauvais placement financier.'); }
    }

    // --- Budget : chacun épargne une part de son revenu qui dépend du niveau de vie du ménage (INSEE) ---
    if (p.statut !== 'enfant') {
      const P = partsOf(p), q = p.partner ? S.byId.get(p.partner) : null;
      const inc = incomeOf(p), rate = tauxEpargne(S, niveauDeVie(S, p));
      let net = rate * inc;
      S.month.conso = (S.month.conso || 0) + inc - net;
      // Un ménage qui rembourse son logement y consacre ce qu'il paierait en loyer (la mensualité sort de l'épargne du titulaire du crédit)
      const owner = P.im > 0 ? P : q && q.parts && q.parts.im > 0 ? q.parts : null;
      const TE = CAL.logement.tauxEffortLocataire, h = p.cls === 0 ? TE.social : TE.prive;
      p.loyer = owner ? 0 : p.statut === 'étudiant' ? 0 : Math.round(inc * h);
      if (owner && owner.dette > 0) net += h * inc;
      wealthMonth(S, p, net);
      if (S.day % Y < M) rebalance(S, p);
      if (p.job) p.exp = (p.exp || 0) + 1 / 12;
    }

    // --- Couple : mariage, séparation, naissances ---
    if (p.partner) {
      const q = S.byId.get(p.partner);
      if (q && p.id < q.id) {
        const tr = (p.trad + q.trad) / 2;
        if (!p.married && S.day - p.since > Y && r() < 0.008 * (0.3 + 1.4 * tr)) {
          p.married = q.married = true; S.totals.mariages++; p.since = q.since = S.day;
          if (S.obs) { const O = S.obs; O.mariages = (O.mariages || 0) + 1; for (const x of [p, q]) { O['ageMar' + x.sex] = (O['ageMar' + x.sex] || 0) + ageOf(S, x); O['nMar' + x.sex] = (O['nMar' + x.sex] || 0) + 1; } }
          ev(S, p, 'Se marie avec ' + nameOf(q) + '.'); ev(S, q, 'Se marie avec ' + nameOf(p) + '.');
          chron(S, 'Mariage de ' + nameOf(p) + ' et ' + nameOf(q) + '.', p.id);
        } else {
          // Chacun des deux peut décider de partir : base calée, tensions du couple, personnalité, valeurs, perte d'emploi récente
          const PD = CAL.couple.personnaliteDivorce, PE = CAL.couple.perteEmploiDivorce;
          const recent = x => S.day - x.jobLoss < PE.ans * Y;
          const vues = [p, q].map(x => {
            const t = [['usure du couple', ln(A.separation / 2)]];
            if (p.wealth + q.wealth < 0) t.push(['dettes', ln(1.8)]);
            t.push(['bien-être', ln(1 + 1.5 * (0.6 - x.happy))]);
            t.push(['tempérament anxieux', CAL.rToD(PD.nevr) * zOf(x.nevr)]);
            t.push(['peu de constance', CAL.rToD(PD.cons) * zOf(x.cons)]);
            t.push(['valeurs', ln(1.6 - 1.2 * tr)]);
            t.push([p.married ? 'engagement du mariage' : 'union libre', ln(p.married ? 0.7 : 1.4)]);
            const fe = [p, q].find(y => y.sex === 'F' && recent(y)), ho = [p, q].find(y => y.sex === 'M' && recent(y));
            if (fe) t.push(['perte d\'emploi de ' + (fe === x ? 'soi' : nameOf(fe)), ln(PE.F)]);
            if (ho) t.push(['perte d\'emploi de ' + (ho === x ? 'soi' : nameOf(ho)), ln(PE.M)]);
            return t;
          });
          const pp = decide(S, vues[0]), pq = pp ? 0 : decide(S, vues[1]);
          if (pp || pq) {
            const who = pp ? p : q; remember(S, who, 'Décide de quitter ' + nameOf(pp ? q : p), vues[pp ? 0 : 1], pp || pq);
            if (p.married) { S.totals.divorces = (S.totals.divorces || 0) + 1; if (S.obs) S.obs.divorces = (S.obs.divorces || 0) + 1; }
            p.partner = q.partner = null; p.married = q.married = false; S.totals.separations++;
            ev(S, p, 'Se sépare de ' + nameOf(q) + '.'); ev(S, q, 'Se sépare de ' + nameOf(p) + '.');
            chron(S, 'Séparation de ' + nameOf(p) + ' et ' + nameOf(q) + '.', p.id);
            const mover = who; moveWithKids(S, mover, newHome(S, mover.cls));
            if (mover.statut === 'au foyer') mover.statut = 'actif';
          }
        }
        const f = p.sex === 'F' ? p : q.sex === 'F' ? q : null, m = p.sex === 'M' ? p : q.sex === 'M' ? q : null;
        if (f && m && f.alive && m.alive && f.partner === m.id) {
          const fa = ageOf(S, f);
          const common = f.children.filter(id => m.children.includes(id)).length;
          const g = fecGroup(fa);
          if (g && common < 8) {
            // Décision du couple : rythme de base par âge (calé sur l'INSEE), nombre d'enfants souhaité par chacun (INED),
            // emploi (Alderotti 2021), naissances récentes chez les amis (Balbo et Barban 2014)
            const FE = CAL.fecondite, terms = [['âge de la mère', logit(A.fecondite[g] / 12)]];
            for (const x of [f, m]) {
              const gap = x.desired - x.children.length;
              if (gap <= 0) terms.push([(x === f ? 'elle' : 'lui') + ' : a déjà les enfants souhaités', ln(FE.auDelaDuSouhait.valeur) / 2]);
              else terms.push([(x === f ? 'elle' : 'lui') + ' : souhaite ' + (x.children.length ? 'un autre enfant' : 'un enfant'), 0]);
            }
            if (f.statut === 'actif' && !f.job) terms.push(['elle : au chômage', ln(FE.chomage.F)]);
            if (m.statut === 'actif' && !m.job) terms.push(['lui : au chômage', ln(FE.chomage.M)]);
            const AP = FE.amisParents, amis = [f, m].some(x => tieList(S, x).some(y => !x.parents.includes(y.id) && !x.children.includes(y.id) && S.day - y.lastBirth >= AP.deMois * M && S.day - y.lastBirth <= AP.aMois * M));
            if (amis) terms.push(['des ami·es viennent d\'avoir un enfant', 1.6 * AP.probit]);
            if (f.etranger && ageAt(f, f.arrive) >= 5) terms.push(['elle : a grandi dans un pays aux familles plus nombreuses', ln(CAL.migrations.feconditeImmigrees.valeur)]);
            const cap = n > 900 ? Math.pow(900 / n, 3) : 1;
            if (cap < 1) terms.push(['', ln(cap)]);
            const pr = decide(S, terms);
            if (pr) { birth(S, f, m); if (f.children.length <= f.desired) { remember(S, f, 'Décide avec ' + nameOf(m) + ' d\'avoir un enfant', terms, pr); remember(S, m, 'Décide avec ' + nameOf(f) + ' d\'avoir un enfant', terms, pr); } }
          }
        }
      }
    }

    // --- Habitudes : chacun réexamine de temps en temps son sport, ses sorties, ses trajets et ses outils ---
    if (p.statut !== 'enfant') {
      if (p.sport === undefined) { for (const k in HABITUDES) choisirHabitude(S, p, k, ties, true); }
      else {
        const pr = 1 / (12 * HB.reexamen.valeur);
        for (const k in HABITUDES) if (r() < (k === 'ia' ? 1 / 12 : pr)) choisirHabitude(S, p, k, ties, true);
        if (p.job ? !p.trajet || r() < pr : p.trajet) choisirTrajet(S, p, true);
      }
    }

    // --- Départ du foyer parental ---
    if (age >= 19 && age < 32 && !p.partner && p.parents.length && p.statut !== 'enfant') {
      const par = S.byId.get(p.parents[0]);
      if (par && par.home.x === p.home.x && par.home.y === p.home.y && (p.job || p.statut === 'étudiant') && r() < 0.03 * (1.3 - 0.6 * p.trad)) {
        p.home = newHome(S, p.cls); ev(S, p, 'Quitte le domicile familial.');
      }
    }

    // --- Bien-être : santé, activité, couple, liens sociaux, rang économique, tempérament ---
    const act = p.statut === 'actif' ? (p.job ? 1 : 0.15) : 0.8;
    const rel = 1 / (1 + Math.exp(-(p.wealth - 15000) / 25000));
    const soc = Math.min(1, ties.length / 8);
    const target = 0.27 * p.health + 0.2 * act + 0.18 * (p.partner ? 1 : 0.35) + 0.15 * soc + 0.2 * rel - 0.15 * (p.nevr - 0.5);
    p.happy = clamp(p.happy * 0.85 + target * 0.15, 0, 1);
  }

  function birth(S, f, m) {
    const r = S.r;
    const c = person(S, { sex: r() < 0.51 ? 'M' : 'F', age: 0, cls: Math.max(f.cls, m.cls), nom: r() < 0.75 ? m.nom : f.nom, home: f.home, trad: inheritTrad(S, f, m),
      rt: CAL.patrimoine.talentRendement.transmission * ((f.rt || 0) + (m.rt || 0)) / 2 + Math.sqrt(1 - CAL.patrimoine.talentRendement.transmission ** 2) * norm(S) });
    c.birth = S.day; c.health = 0.95; c.parents = [f.id, m.id]; f.lastBirth = m.lastBirth = S.day;
    f.children.push(c.id); m.children.push(c.id);
    tie(c, f, 1); tie(c, m, 1);
    S.totals.naissances++; S.month.naissances++;
    if (S.obs) { const g = fecGroup(ageOf(S, f)); if (g) S.obs.births[g] = (S.obs.births[g] || 0) + 1; }
    ev(S, c, 'Naissance, ' + (c.sex === 'F' ? 'fille' : 'fils') + ' de ' + nameOf(f) + ' et ' + nameOf(m) + '.');
    ev(S, f, 'Naissance de ' + c.prenom + '.'); ev(S, m, 'Naissance de ' + c.prenom + '.');
    chron(S, 'Naissance de ' + nameOf(c) + '.', c.id);
  }

  function die(S, p, cause) {
    p.alive = false; p.death = S.day; p.cause = cause;
    // l'assurance emprunteur solde le crédit immobilier au décès
    const P = partsOf(p); if (P.dette > 0) { P.dette = 0; P.mens = 0; p.wealth = partsSum(P); }
    if (S.obs && p.birth >= 0) (S.obs.deaths || (S.obs.deaths = [])).push({ sex: p.sex, cls: p.clsOrig, age: ageOf(S, p) });
    S.totals.deces++; S.month.deces++;
    ev(S, p, 'Décès (' + cause + ') à ' + Math.floor(ageOf(S, p)) + ' ans.');
    chron(S, 'Décès de ' + nameOf(p) + ', ' + Math.floor(ageOf(S, p)) + ' ans (' + cause + ').', p.id);
    for (const id in p.ties) {
      const q = S.byId.get(+id);
      if (q && q.alive && p.ties[id] >= 0.75 && id != p.partner) { q.happy *= 0.9; ev(S, q, 'Deuil : perd ' + nameOf(p) + '.'); }
    }
    if (p.partner) {
      const q = S.byId.get(p.partner);
      if (q) { q.partner = null; q.married = false; q.wealth += Math.max(0, p.wealth) * 0.6;
        if (P.im > 0 && partsOf(q).im === 0) { const h = Math.min(P.im, Math.max(0, p.wealth) * 0.6); const Q = partsOf(q); Q.ep += q.wealth - partsSum(Q); Q.ep -= h; Q.im += h; q.wealth = partsSum(Q); } q.happy *= 0.7; if (q.statut === 'au foyer') q.statut = 'actif'; ev(S, q, 'Perd son/sa conjoint·e ' + nameOf(p) + '.'); }
    }
    const heirs = p.children.map(id => S.byId.get(id)).filter(c => c && c.alive);
    const share = Math.max(0, p.wealth) * (p.partner ? 0.4 : 1) / Math.max(1, heirs.length);
    // Droits de succession en ligne directe (le conjoint est exonéré)
    const SU = CAL.patrimoine.succession;
    const droits = bareme(Math.max(0, share - SU.abattementEnfant), SU.tranches);
    if (heirs.length) for (const c of heirs) {
      c.wealth += share - droits;
      S.totals.impots = (S.totals.impots || 0) + droits;
      if (share > 5000) ev(S, c, 'Hérite de ' + Math.round(share - droits) + ' €' + (droits > 0 ? ' (après ' + Math.round(droits) + ' € de droits de succession)' : '') + '.');
    }
    p.partner = null;
  }

  // Mesures utilisées par calibrate.js pour comparer la ville simulée aux statistiques réelles
  function observe(S, alive) {
    const O = S.obs || (S.obs = { expo: {}, births: {}, coupleF: {}, nF: {} });
    for (const p of alive) {
      if (!p.alive || p.sex !== 'F') continue;
      const a = ageOf(S, p), g = fecGroup(a);
      if (g) O.expo[g] = (O.expo[g] || 0) + 1 / 12;
      const k = Math.round(a / 5) * 5;
      if ([20, 35, 40, 60, 70, 80].includes(k)) { O.nF[k] = (O.nF[k] || 0) + 1; if (p.partner) O.coupleF[k] = (O.coupleF[k] || 0) + 1; }
    }
  }

  function reclass(S) {
    const adults = S.people.filter(p => p.alive && ageOf(S, p) >= 25);
    if (adults.length < 10) return;
    const score = p => p.wealth + 60 * (p.salaire || 0);
    const sorted = adults.slice().sort((a, b) => score(a) - score(b));
    sorted.forEach((p, i) => {
      const q = i / sorted.length, c = q < 0.35 ? 0 : q < 0.85 ? 1 : 2;
      if (c !== p.cls) { ev(S, p, (c > p.cls ? 'Ascension' : 'Déclassement') + ' : passe en classe ' + CLASSES[c] + '.'); p.cls = c; }
    });
  }

  function gini(xs) {
    const a = xs.map(x => Math.max(0, x)).sort((x, y) => x - y), n = a.length;
    const sum = a.reduce((s, x) => s + x, 0);
    if (!n || !sum) return 0;
    let acc = 0; a.forEach((x, i) => { acc += (2 * (i + 1) - n - 1) * x; });
    return acc / (n * sum);
  }

  function record(S) {
    const alive = S.people.filter(p => p.alive);
    const adults = alive.filter(p => ageOf(S, p) >= 18);
    const actifs = alive.filter(p => p.statut === 'actif');
    const cls = [0, 0, 0]; for (const p of adults) cls[p.cls]++;
    const avg = (arr, f) => arr.length ? arr.reduce((s, p) => s + f(p), 0) / arr.length : 0;
    const act = adults.filter(p => p.job); S.partIA = avg(adults, p => p.ia ? 1 : 0);
    S.stats.push({
      sport: avg(adults, p => p.sport ? 1 : 0), culture: avg(adults, p => p.culture ? 1 : 0), ia: S.partIA, sansVoiture: avg(act, p => p.trajet && p.trajet !== 'voiture' ? 1 : 0),
      d: S.day, pop: alive.length,
      chomage: actifs.length ? actifs.filter(p => !p.job).length / actifs.length : 0,
      gini: gini(adults.map(p => p.wealth)),
      bonheur: avg(alive, p => p.happy),
      age: avg(alive, p => ageOf(S, p)),
      aisee: adults.length ? cls[2] / adults.length : 0,
      trad: avg(adults, p => p.trad),
      liens: avg(adults, p => p.nl),
      mobilite: adults.length ? adults.filter(p => p.cls !== p.clsOrig).length / adults.length : 0,
      naissances: S.month.naissances, deces: S.month.deces, arrivees: S.month.arrivees, departs: S.month.departs
    });
    S.lastConso = S.month.conso || 0;
    S.month = { naissances: 0, deces: 0, conso: 0, arrivees: 0, departs: 0 };
  }

  // Sauvegarde : l'état complet d'une ville, pour ne pas rejouer des siècles à chaque ouverture.
  // La version change dès que les règles changent : une sauvegarde faite avec d'autres règles est ignorée.
  const VERSION = hashStr(moteurSociete.toString() + MET.source + JSON.stringify(CAL)).toString(36);
  const figer = S => ({ version: VERSION, day: S.day, hasard: S.r.etat(), S: { ...S, r: null } });
  const degeler = g => { if (!g || g.version !== VERSION) return null; g.S.r = rng(g.hasard); return g.S; };

  root.Societe = { VERSION, figer, degeler, create, step, ageOf, nameOf, tieList, hazard, empreinte, partHabitudes, TRAJETS, CAL, CLASSES, EDU, TRAITS, QUARTIERS, LIEUX, Y, M };
})(typeof window !== 'undefined' ? window : globalThis);

// Modifications de personnalité faites par le joueur.
// Elles sont rangées dans la définition de la timeline (def.modifs) : { d: jour simulé, t: heure réelle, id, qui, v: { trait: valeur } }.
// Chacune s'applique à son jour, jamais avant : le passé reste intact, et rejouer l'histoire redonne le même résultat.
// Ce bloc est volontairement hors du moteur : les règles ne changent pas, donc VERSION non plus et les villes déjà sauvegardées restent valables.
(function modifications(root) {
  'use strict';
  const E = root.Societe, avancer = E.step;
  const REGLABLES = { ...E.TRAITS, amb: 'Ambition' };
  const cle = m => m.d + ':' + m.t + ':' + m.id;
  const ordre = (a, b) => a.d - b.d || a.t - b.t || a.id - b.id;
  const qui = p => p.prenom + ' ' + p.nom + ' ' + p.birth; // évite de toucher quelqu'un d'autre si les règles du moteur changent un jour
  const cent = x => Math.round(x * 100);

  // Vérifie et range une liste venue du navigateur ou de la base (doublons retirés)
  function lireModifs(l) {
    const vus = new Map();
    for (const m of Array.isArray(l) ? l : []) {
      if (!m || !Number.isInteger(m.d) || m.d < 0 || !Number.isInteger(m.id) || !Number.isFinite(m.t) || typeof m.qui !== 'string' || !m.v) continue;
      const v = {};
      for (const k in REGLABLES) if (Number.isFinite(m.v[k])) v[k] = Math.min(1, Math.max(0, m.v[k]));
      if (Object.keys(v).length) vus.set(cle(m), { d: m.d, t: m.t, id: m.id, qui: m.qui.slice(0, 80), v });
    }
    return [...vus.values()].sort(ordre);
  }
  // Applique les modifications arrivées à leur jour et pas encore faites
  function appliquer(S) {
    const l = S.def.modifs; if (!l) return;
    const faites = S.faites || (S.faites = []);
    while (faites.length < l.length && l[faites.length].d <= S.day) {
      const m = l[faites.length], p = S.byId.get(m.id); faites.push(cle(m));
      if (!p || !p.alive || qui(p) !== m.qui) continue;
      const t = [];
      for (const k in m.v) { t.push(REGLABLES[k].toLowerCase() + ' de ' + cent(p[k]) + ' à ' + cent(m.v[k])); p[k] = m.v[k]; }
      p.log.push({ d: S.day, t: 'Personnalité modifiée par le joueur : ' + t.join(', ') + '.' }); if (p.log.length > 120) p.log.shift();
      S.chron.push({ d: S.day, t: 'Le joueur modifie la personnalité de ' + E.nameOf(p) + '.', id: p.id }); if (S.chron.length > 300) S.chron.shift();
    }
  }
  // Une ville est à jour si elle a vécu exactement les modifications prévues jusqu'à son jour ; sinon il faut rejouer son histoire
  function coherent(S, def) {
    const l = def.modifs || [], f = S.faites || [];
    return f.length <= l.length && f.every((c, i) => c === cle(l[i])) && (f.length === l.length || l[f.length].d >= S.day);
  }
  // Modifie un habitant aujourd'hui. Seuls les traits vraiment changés sont gardés. Renvoie false s'il n'y a rien à faire.
  function modifier(S, id, valeurs, t) {
    const p = S.byId.get(id), l = S.def.modifs || [], v = {}; if (!p || !p.alive) return false;
    if (l.length && l[l.length - 1].d > S.day) return false;
    for (const k in REGLABLES) if (Number.isFinite(valeurs[k]) && cent(valeurs[k]) !== cent(p[k])) v[k] = valeurs[k];
    if (!Object.keys(v).length) return false;
    if (l.length && l[l.length - 1].d === S.day) t = Math.max(t, l[l.length - 1].t + 1);
    S.def.modifs = lireModifs([...l, { d: S.day, t, id, qui: qui(p), v }]);
    appliquer(S);
    return true;
  }
  function step(S) { appliquer(S); avancer(S); }

  Object.assign(E, { step, REGLABLES, modifier, lireModifs, coherent });
})(typeof window !== 'undefined' ? window : globalThis);
