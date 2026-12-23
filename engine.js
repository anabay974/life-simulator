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
(function (root) {
  'use strict';

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  const CAL = root.CAL || (typeof require !== 'undefined' ? (require('./calibration.js'), globalThis.CAL) : null);
  const A = CAL.ajuste;
  const Y = 365, M = 30;
  // Effet d'un trait de personnalité (tiré uniformément entre 0 et 1) exprimé en écarts-types
  const zOf = x => (x - 0.5) / 0.2887;
  // Effet multiplicatif sur un risque à partir d'une corrélation publiée (r → d de Cohen, utilisé comme log-risque par écart-type)
  const rEffect = (r, x) => Math.exp(CAL.rToD(r) * zOf(x));
  const logit = p => Math.log(p / (1 - p));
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
    { nom: 'Usine Delmas', type: 'travail', edu: 0, x: 0.86, y: 0.20 },
    { nom: 'Port', type: 'travail', edu: 0, x: 0.92, y: 0.62 },
    { nom: 'Entrepôt Nord', type: 'travail', edu: 0, x: 0.72, y: 0.12 },
    { nom: 'Supermarché', type: 'travail', edu: 0, x: 0.70, y: 0.80 },
    { nom: 'Commerces', type: 'travail', edu: 1, x: 0.45, y: 0.80 },
    { nom: 'Hôpital', type: 'travail', edu: 1, x: 0.52, y: 0.22 },
    { nom: 'Mairie', type: 'travail', edu: 1, x: 0.40, y: 0.48 },
    { nom: 'Bureaux Horizon', type: 'travail', edu: 2, x: 0.34, y: 0.20 },
    { nom: 'Cabinet Laurent', type: 'travail', edu: 3, x: 0.18, y: 0.30 },
    { nom: 'Banque', type: 'travail', edu: 2, x: 0.22, y: 0.70 },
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
    if (S.r() >= A.achat) return; // envie et occasion d'acheter cette année (paramètre calé sur le taux de propriétaires)
    const revenu = p.salaire + (q && q.job ? q.salaire : 0);
    const t = L.credit.taux, n = L.credit.dureeMois, f = L.fraisNotaire.valeur;
    const apport = Math.max(0, P.ep) + Math.max(0, P.pl);
    const maxEmprunt = capital(L.tauxEffortMax.valeur * revenu, t, n);
    if (apport < f * maxEmprunt && apport < f * L.prixMoyen.valeur) return; // apport insuffisant pour les frais
    const prixMax = (apport + maxEmprunt) / (1 + f);
    const prix = Math.min(prixMax, Math.max(L.prixMoyen.valeur, w * imm));
    if (apport < f * prix) return;
    const emprunt = Math.max(0, prix * (1 + f) - apport), cash = prix * (1 + f) - emprunt;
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
    const arr = S.nvSorted; let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < nv) lo = m + 1; else hi = m; }
    const rank = arr.length ? lo / arr.length : 0.5, T = CAL.budget.tauxEpargne;
    return T.premierQuintile + (T.dernierQuintile - T.premierQuintile) * clamp((rank - 0.1) / 0.8, 0, 1);
  }

  const healthCap = age => Math.max(0.2, 1 - age / 140);
  // Risque annuel de décès (Gompertz) par sexe et classe
  const hazard = (sex, cls, age) => A.gompertzA[sex] * Math.exp(CAL.mortalite.gompertzB.valeur * age) * A.classeMult[sex][cls];
  const sig = x => 1 / (1 + Math.exp(-x));
  const ageOf = (S, p) => ((p.death ?? S.day) - p.birth) / Y;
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
      month: { naissances: 0, deces: 0 }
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
    for (const p of S.people) p.log = [];

    // 2) Tout ce qui suit dépend du destin de la timeline
    S.r = rng(fate);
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
      ties: {}, partner: null, since: 0, married: false,
      parents: [], children: [], home: { x: o.home.x, y: o.home.y }, alive: true, death: null, cause: null, log: []
    };
    S.people.push(p); S.byId.set(p.id, p);
    return p;
  }

  function inheritTrad(S, a, b) {
    // transmission culturelle : parents + air du temps + part individuelle
    return clamp(0.5 * (a.trad + b.trad) / 2 + 0.3 * S.ctx.trad + 0.2 * S.r() + norm(S) * 0.05, 0, 1);
  }

  function initAdult(S, p) {
    const r = S.r, age = ageOf(S, p);
    p.edu = eduDraw(S, p, 0);
    // Patrimoine initial : médiane INSEE ≈ 163 000 € par ménage, soit ≈ 80 000 € par adulte, très dispersé
    p.wealth = Math.round([20000, 80000, 300000][p.cls] * Math.exp(norm(S) * A.sigmaPatrimoine) * Math.min(1.5, 0.3 + age / 50));
    p.exp = Math.max(0, age - 20);
    if (age >= AGE_RETRAITE) { p.statut = 'retraité'; p.salaire = Math.round(salaryFor(S, p) * 0.7); }
    else if (age < 22 && p.edu >= 2) { p.statut = 'étudiant'; }
    else { p.statut = 'actif'; if (r() < 0.9) hire(S, p, null, true); }
  }

  // Probabilité d'études supérieures : la moyenne par classe d'origine est calée sur les données DEPP/Céreq ;
  // personnalité, normes de genre, entourage et politiques publiques déplacent la probabilité autour de cette moyenne.
  function studyProb(S, p, tieEffect) {
    let u = logit(P_SUP[p.clsOrig]) + 0.5 * zOf(p.amb) * 0.6 + 0.3 * zOf(p.ouv) * 0.6 + CAL.rToD(0.2) * zOf(p.cons) * 0.6;
    if (p.sex === 'F') u -= 1.6 * Math.max(0, p.trad - 0.6);
    u += S.ctx.eduBoost + tieEffect;
    return sig(u);
  }
  function eduDraw(S, p, tieEffect) {
    const r = S.r;
    if (r() < studyProb(S, p, tieEffect)) return r() < P_LONG_SI_SUP[p.clsOrig] ? 3 : 2;
    return r() < P_SANS[p.clsOrig] / (1 - P_SUP[p.clsOrig]) ? 0 : 1;
  }

  // Salaire médian net INSEE selon le diplôme, du début de carrière (1-4 ans) au niveau d'ensemble (après ~15 ans)
  function salaryFor(S, p) {
    const SA = CAL.salaires, e = p.edu, k = Math.min(1, (p.exp || 0) / 15);
    return (SA.debut[e] + (SA.ensemble[e] - SA.debut[e]) * k) * (0.85 + p.amb * 0.3);
  }

  function hire(S, p, via, silent) {
    let place;
    if (via && via.job && placeEdu(via.job) <= p.edu) place = via.job;
    else { via = null; place = pick(S, LIEUX.filter(l => l.type === 'travail' && l.edu <= p.edu && l.edu >= p.edu - 2)).nom; }
    p.job = place;
    p.salaire = Math.round(salaryFor(S, p));
    if (S.obs && !silent) { S.obs.hires = (S.obs.hires || 0) + 1; if (via) S.obs.hiresVia = (S.obs.hiresVia || 0) + 1; }
    if (!silent) ev(S, p, 'Embauche à ' + p.job + ' (' + p.salaire + ' €/mois)' + (via ? ', grâce à ' + nameOf(via) : '') + '.');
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

  // Les gens se croisent au travail, à l'école, dans le quartier ; les liens s'usent s'ils ne sont pas entretenus
  function socialize(S, init) {
    const r = S.r, venues = new Map();
    const add = (k, p) => { if (!venues.has(k)) venues.set(k, []); venues.get(k).push(p); };
    const alive = S.people.filter(p => p.alive);
    for (const p of alive) {
      const v = venueOf(S, p); if (v) add(v, p);
      if (ageOf(S, p) >= 12) add('quartier' + districtOf(p.home), p);
    }
    for (const p of alive) {
      if (ageOf(S, p) < 4) continue;
      const tries = (init ? 1 : 0) + (r() < 0.25 + 0.6 * p.extra ? 1 : 0);
      for (let i = 0; i < tries; i++) {
        const v = r() < 0.7 ? venueOf(S, p) : 'quartier' + districtOf(p.home);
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

  const tieList = (S, p) => Object.keys(p.ties).map(id => S.byId.get(+id)).filter(q => q && q.alive);

  function step(S) {
    S.day++;
    if (S.day % M !== 0) return;
    const r = S.r, C = S.ctx;
    const newYear = Math.floor(S.day / Y) !== Math.floor((S.day - M) / Y);
    if (newYear) { yearEvents(S); S.nvSorted = null; }
    C.econ = 1 + 0.2 * Math.sin(2 * Math.PI * S.day / (Y * 8)) - (C.recession ? 0.45 : 0) + (C.boom ? 0.3 : 0);

    socialize(S, false);
    const alive = S.people.filter(p => p.alive);
    const n = alive.length;
    const singles = [];
    for (const p of alive) { monthPerson(S, p, n); if (p.alive && !p.partner && ageOf(S, p) >= 18) singles.push(p); }

    // Rencontres amoureuses : surtout dans l'entourage, parfois par hasard
    for (const p of singles) {
      if (p.partner || !p.alive) continue;
      const age = ageOf(S, p);
      const pm = A.rencontre * rEffect(0.15, p.extra) * (age < 22 ? 0.5 : age < 35 ? 1.2 : age < 55 ? 0.7 : 0.3);
      if (r() > pm) continue;
      const wantSame = r() < 0.06;
      const fromTies = tieList(S, p).filter(q => !q.partner && ageOf(S, q) >= 18);
      let best = null, bs = 0.15;
      for (let i = 0; i < 12; i++) {
        const q = (fromTies.length && r() < CAL.couple.rencontreDansEntourage.valeur * 0.7) ? fromTies[Math.floor(r() * fromTies.length)] : singles[Math.floor(r() * singles.length)];
        if (q === p || q.partner || !q.alive) continue;
        if ((q.sex === p.sex) !== wantSame) continue;
        if (p.parents.includes(q.id) || q.parents.includes(p.id) || (p.parents.length && p.parents[0] === q.parents[0])) continue;
        const da = Math.abs(ageOf(S, q) - age);
        const sc = Math.exp(-da / 5) * (q.cls === p.cls ? 1 : 0.75) * (1.2 - Math.abs(q.trad - p.trad)) * (0.5 + q.extra) * (0.4 + 1.2 * r()); // part de coup de foudre
        if (sc > bs) { bs = sc; best = q; }
      }
      if (best) {
        const met = p.ties[best.id] ? 'rencontré·e dans son entourage' : 'rencontré·e par hasard';
        if (S.obs) { S.obs.unions = (S.obs.unions || 0) + 1; if (p.ties[best.id]) S.obs.unionsTies = (S.obs.unionsTies || 0) + 1; if (best.cls === p.cls) S.obs.unionsSameCls = (S.obs.unionsSameCls || 0) + 1; }
        couple(S, p, best); tie(p, best, 1);
        ev(S, p, 'Se met en couple avec ' + nameOf(best) + ' (' + met + ').');
        ev(S, best, 'Se met en couple avec ' + nameOf(p) + '.');
      }
    }
    // Les normes collectives suivent lentement les valeurs des habitants, avec une tendance séculaire à la modernisation
    const adults = alive.filter(p => p.alive && ageOf(S, p) >= 18);
    if (adults.length) {
      const mean = adults.reduce((s, p) => s + p.trad, 0) / adults.length;
      C.trad = clamp(C.trad + 0.02 * (mean - C.trad) + CAL.valeurs.tendanceAnnuelle.valeur / 12, 0, 1);
    }
    if (newYear) reclass(S);
    if (S.def.observe) observe(S, alive);
    record(S);
  }

  // Événements historiques : l'histoire de la ville n'est pas écrite d'avance
  function yearEvents(S) {
    const r = S.r, C = S.ctx;
    if (C.recession > 0) { if (!--C.recession) hist(S, 'Fin de la récession.'); }
    else if (!C.boom && r() < CAL.histoire.recessionParAn.valeur) { C.recession = 1; hist(S, 'Une récession frappe la ville.'); }
    if (C.boom > 0) { if (!--C.boom) hist(S, 'Fin de la période de prospérité.'); }
    else if (!C.recession && r() < 0.05) { C.boom = 2 + Math.floor(r() * 2); hist(S, 'Période de prospérité : les entreprises embauchent.'); }
    if (C.epidemie > 0) { if (!--C.epidemie) hist(S, 'L\'épidémie recule.'); }
    else if (r() < CAL.histoire.epidemieMajeureParAn.valeur) { C.epidemie = 1; hist(S, 'Une épidémie touche la ville.'); }
    if (C.eduBoost < 1 && r() < CAL.histoire.reformeEducativeParAn.valeur) { C.eduBoost += 0.15; hist(S, 'Réforme éducative : bourses pour les études supérieures.'); }
    if (r() < CAL.histoire.mouvementValeursParAn.valeur) { shiftValues(S, -0.06); hist(S, 'Mouvement social : les mœurs se libéralisent.'); }
    else if (r() < CAL.histoire.mouvementValeursParAn.valeur * 0.8) { shiftValues(S, +0.06); hist(S, 'Retour des valeurs traditionnelles.'); }
  }
  function shiftValues(S, d) {
    S.ctx.trad = clamp(S.ctx.trad + d, 0, 1);
    for (const p of S.people) if (p.alive) p.trad = clamp(p.trad + d * (ageOf(S, p) < 35 ? 1.3 : 0.6) * (0.5 + p.ouv), 0, 1);
  }

  function monthPerson(S, p, n) {
    const r = S.r, C = S.ctx, age = ageOf(S, p);
    const ties = tieList(S, p);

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

    // --- Mortalité : loi de Gompertz, modulée par sexe, classe, santé, isolement ---
    // Base : Gompertz calé sur l'espérance de vie INSEE 2023 ; classe : écart cadres-ouvriers INSEE ;
    // santé relative à la normale pour l'âge ; isolement (Holt-Lunstad 2010) ; personnalité (Roberts 2007) ; épidémie (INSEE 2020)
    const MO = CAL.mortalite;
    let h = age < 1 ? MO.mortaliteInfantile.valeur : hazard(p.sex, p.cls, age);
    h *= Math.exp(2 * (healthCap(age) - p.health));
    if (age >= 18) h *= (ties.length < 2 ? MO.isolementOR.valeur : 1) * rEffect(MO.personnalite.cons, p.cons) * rEffect(MO.personnalite.extra, p.extra) * rEffect(MO.personnalite.nevr, p.nevr);
    if (C.epidemie) h *= 1 + MO.epidemieSurmortalite.valeur;
    if (S.obs && age >= 30) { const b = hazard(p.sex, p.cls, age); S.obs.hBase = (S.obs.hBase || 0) + b; S.obs.hFinal = (S.obs.hFinal || 0) + h; }
    if (r() < h / 12) return die(S, p, p.health < 0.4 ? (C.epidemie ? 'épidémie' : 'maladie') : age > 70 ? 'vieillesse' : 'accident');

    // --- Parcours scolaire : l'entourage compte (part des proches diplômés) ---
    if (p.statut === 'enfant' && age >= 18) {
      const educated = ties.length ? ties.filter(q => q.edu >= 2).length / ties.length : 0;
      p.edu = eduDraw(S, p, 1.0 * (educated - 0.3));
      if (S.obs) { const O = S.obs.edu || (S.obs.edu = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]); O[p.clsOrig][p.edu]++; }
      if (p.edu >= 2) { p.statut = 'étudiant'; ev(S, p, 'Obtient le bac et entre dans le supérieur.'); }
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
        const lose = S_LOSE[p.edu] * rEffect(-0.1, p.cons) / C.econ;
        if (r() < lose) { ev(S, p, 'Perd son emploi à ' + p.job + '.'); p.job = null; p.salaire = 0; }
        else if (r() < 0.003 * rEffect(0.2, p.cons) * C.econ) { p.amb = Math.min(1, p.amb + 0.15); p.salaire = Math.round(salaryFor(S, p)); ev(S, p, 'Promotion, salaire porté à ' + p.salaire + ' €/mois.'); }
        else if (S.day % Y < M) p.salaire = Math.round(salaryFor(S, p)); // progression à l'ancienneté
        else if (p.sex === 'F' && p.partner && r() < 0.004 * Math.max(0, p.trad - 0.5) * 2 && p.children.some(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 6; })) {
          ev(S, p, 'Quitte son emploi pour élever ses enfants.'); p.job = null; p.salaire = 0; p.statut = 'au foyer';
        }
      } else {
        // Un quart des emplois sont trouvés par relations (INSEE) : sans réseau, on cherche un peu moins vite
        const working = ties.filter(q => q.job);
        const net = Math.min(1, working.length / 3);
        const find = F_FIND * C.econ * (0.8 + 0.4 * net);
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
          const PD = CAL.couple.personnaliteDivorce;
          const stress = (p.wealth + q.wealth < 0 ? 1.8 : 1) * (1 + 1.5 * (0.6 - (p.happy + q.happy) / 2)) * rEffect(PD.nevr, (p.nevr + q.nevr) / 2) * rEffect(PD.cons, (p.cons + q.cons) / 2) * (1.6 - 1.2 * tr);
          if (r() < A.separation * stress * (p.married ? 0.7 : 1.4)) {
            if (p.married) { S.totals.divorces = (S.totals.divorces || 0) + 1; if (S.obs) S.obs.divorces = (S.obs.divorces || 0) + 1; }
            p.partner = q.partner = null; p.married = q.married = false; S.totals.separations++;
            ev(S, p, 'Se sépare de ' + nameOf(q) + '.'); ev(S, q, 'Se sépare de ' + nameOf(p) + '.');
            chron(S, 'Séparation de ' + nameOf(p) + ' et ' + nameOf(q) + '.', p.id);
            const mover = r() < 0.5 ? p : q; moveWithKids(S, mover, newHome(S, mover.cls));
            if (mover.statut === 'au foyer') mover.statut = 'actif';
          }
        }
        const f = p.sex === 'F' ? p : q.sex === 'F' ? q : null, m = p.sex === 'M' ? p : q.sex === 'M' ? q : null;
        if (f && m && f.alive && m.alive && f.partner === m.id) {
          const fa = ageOf(S, f);
          const common = f.children.filter(id => m.children.includes(id)).length;
          const g = fecGroup(fa);
          if (g && common < 6) {
            // Taux par âge calés sur l'INSEE (voir calibrate.js) ; les valeurs et le nombre d'enfants déjà nés modulent autour de la moyenne
            const cap = n > 900 ? Math.pow(900 / n, 3) : 1;
            const parity = common === 0 ? 1.2 : common === 1 ? 1.1 : common === 2 ? 0.45 : 0.3;
            if (r() < A.fecondite[g] / 12 * (0.6 + 0.8 * tr) * parity * (C.recession ? 0.9 : 1) * cap) birth(S, f, m);
          }
        }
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
    c.birth = S.day; c.health = 0.95; c.parents = [f.id, m.id];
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
    S.stats.push({
      d: S.day, pop: alive.length,
      chomage: actifs.length ? actifs.filter(p => !p.job).length / actifs.length : 0,
      gini: gini(adults.map(p => p.wealth)),
      bonheur: avg(alive, p => p.happy),
      age: avg(alive, p => ageOf(S, p)),
      aisee: adults.length ? cls[2] / adults.length : 0,
      trad: avg(adults, p => p.trad),
      liens: avg(adults, p => Object.keys(p.ties).length),
      mobilite: adults.length ? adults.filter(p => p.cls !== p.clsOrig).length / adults.length : 0,
      naissances: S.month.naissances, deces: S.month.deces
    });
    S.month = { naissances: 0, deces: 0 };
  }

  root.Societe = { create, step, ageOf, nameOf, tieList, hazard, CAL, CLASSES, EDU, TRAITS, QUARTIERS, LIEUX, Y, M };
})(typeof window !== 'undefined' ? window : globalThis);
