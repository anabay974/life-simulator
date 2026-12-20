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

  const Y = 365, M = 30;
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
      ctx: { trad: 0.55, econ: 1, recession: 0, boom: 0, epidemie: 0, eduBoost: 0 },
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
      const hTrad = clamp(S.ctx.trad + (age - 45) * 0.004 + norm(S) * 0.15, 0, 1); // les aînés plus traditionnels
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
    p.edu = r() < studyProb(S, p, 0) ? (r() < 0.45 ? 3 : 2) : (r() < 0.7 ? 1 : 0);
    p.wealth = Math.round([3000, 25000, 160000][p.cls] * Math.exp(norm(S) * 0.6) * (0.4 + age / 50));
    if (age >= 64) { p.statut = 'retraité'; p.salaire = Math.round(salaryFor(S, p) * 0.7); }
    else if (age < 22 && p.edu >= 2) { p.statut = 'étudiant'; }
    else { p.statut = 'actif'; if (r() < 0.9) hire(S, p, null, true); }
  }

  // Probabilité d'études supérieures : origine sociale, personnalité, normes de genre, entourage, politiques publiques
  function studyProb(S, p, tieEffect) {
    let u = -1.1 + [0, 0.9, 1.9][p.clsOrig] + 1.6 * (p.amb - 0.5) + 1.0 * (p.ouv - 0.5) + 0.8 * (p.cons - 0.5);
    if (p.sex === 'F') u -= 1.6 * Math.max(0, p.trad - 0.45);
    u += S.ctx.eduBoost + tieEffect;
    return sig(u);
  }

  function salaryFor(S, p) {
    return [1450, 1850, 2500, 3500][p.edu] * (p.cls === 2 ? 1.15 : 1) * (0.85 + p.amb * 0.3);
  }

  function hire(S, p, via, silent) {
    let place;
    if (via && via.job && placeEdu(via.job) <= p.edu) place = via.job;
    else place = pick(S, LIEUX.filter(l => l.type === 'travail' && l.edu <= p.edu && l.edu >= p.edu - 2)).nom;
    p.job = place;
    p.salaire = Math.round(salaryFor(S, p));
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
    if (newYear) yearEvents(S);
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
      const pm = 0.035 * (0.4 + p.extra) * (age < 35 ? 1.2 : age < 55 ? 0.6 : 0.25);
      if (r() > pm) continue;
      const wantSame = r() < 0.06;
      const fromTies = tieList(S, p).filter(q => !q.partner && ageOf(S, q) >= 18);
      let best = null, bs = 0.15;
      for (let i = 0; i < 12; i++) {
        const q = (fromTies.length && r() < 0.75) ? fromTies[Math.floor(r() * fromTies.length)] : singles[Math.floor(r() * singles.length)];
        if (q === p || q.partner || !q.alive) continue;
        if ((q.sex === p.sex) !== wantSame) continue;
        if (p.parents.includes(q.id) || q.parents.includes(p.id) || (p.parents.length && p.parents[0] === q.parents[0])) continue;
        const da = Math.abs(ageOf(S, q) - age);
        const sc = Math.exp(-da / 5) * (q.cls === p.cls ? 1 : 0.4) * (1.2 - Math.abs(q.trad - p.trad)) * (0.5 + q.extra) * (0.4 + 1.2 * r()); // part de coup de foudre
        if (sc > bs) { bs = sc; best = q; }
      }
      if (best) {
        const met = p.ties[best.id] ? 'rencontré·e dans son entourage' : 'rencontré·e par hasard';
        couple(S, p, best); tie(p, best, 1);
        ev(S, p, 'Se met en couple avec ' + nameOf(best) + ' (' + met + ').');
        ev(S, best, 'Se met en couple avec ' + nameOf(p) + '.');
      }
    }
    // Les normes collectives suivent lentement les valeurs des habitants, avec une tendance séculaire à la modernisation
    const adults = alive.filter(p => p.alive && ageOf(S, p) >= 18);
    if (adults.length) {
      const mean = adults.reduce((s, p) => s + p.trad, 0) / adults.length;
      C.trad = clamp(C.trad + 0.05 * (mean - C.trad) - 0.0003, 0, 1);
    }
    if (newYear) reclass(S);
    record(S);
  }

  // Événements historiques : l'histoire de la ville n'est pas écrite d'avance
  function yearEvents(S) {
    const r = S.r, C = S.ctx;
    if (C.recession > 0) { if (!--C.recession) hist(S, 'Fin de la récession.'); }
    else if (!C.boom && r() < 0.08) { C.recession = 1 + Math.floor(r() * 2); hist(S, 'Une récession frappe la ville.'); }
    if (C.boom > 0) { if (!--C.boom) hist(S, 'Fin de la période de prospérité.'); }
    else if (!C.recession && r() < 0.05) { C.boom = 2 + Math.floor(r() * 2); hist(S, 'Période de prospérité : les entreprises embauchent.'); }
    if (C.epidemie > 0) { if (!--C.epidemie) hist(S, 'L\'épidémie recule.'); }
    else if (r() < 0.025) { C.epidemie = 1; hist(S, 'Une épidémie touche la ville.'); }
    if (C.eduBoost < 1 && r() < 0.03) { C.eduBoost += 0.25; hist(S, 'Réforme éducative : bourses pour les études supérieures.'); }
    if (r() < 0.03) { shiftValues(S, -0.06); hist(S, 'Mouvement social : les mœurs se libéralisent.'); }
    else if (r() < 0.025) { shiftValues(S, +0.06); hist(S, 'Retour des valeurs traditionnelles.'); }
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
      p.trad = clamp(p.trad + (m - p.trad) * 0.01 * (0.5 + p.ouv) * (age < 30 ? 1.5 : 0.7), 0, 1);
    }

    // --- Santé ---
    p.health -= 0.0006 * Math.max(0, age - 30) / 10;
    const ill = 0.004 * (1 + age / 30) * [1.4, 1, 0.7][p.cls] * (C.epidemie ? 3 : 1);
    if (r() < ill) { const g = 0.1 + r() * 0.25; p.health -= g; ev(S, p, g > 0.25 ? 'Grave maladie.' : (C.epidemie ? 'Attrape la maladie de l\'épidémie.' : 'Tombe malade.')); }
    p.health = clamp(p.health + 0.008 + (p.partner ? 0.002 : 0), 0.02, Math.max(0.2, 1 - age / 140));

    // --- Mortalité : loi de Gompertz, modulée par sexe, classe, santé, isolement ---
    let h = age < 1 ? 0.0035 : 5.6e-5 * Math.exp(0.085 * age);
    h *= (p.sex === 'M' ? 1.3 : 1) * [1.25, 1, 0.8][p.cls] * (1 + 2.5 * (1 - p.health)) * (ties.length < 2 && age > 50 ? 1.3 : 1) * (C.epidemie && age > 60 ? 2 : 1);
    if (r() < h / 12) return die(S, p, p.health < 0.4 ? (C.epidemie ? 'épidémie' : 'maladie') : age > 70 ? 'vieillesse' : 'accident');

    // --- Parcours scolaire : l'entourage compte (part des proches diplômés) ---
    if (p.statut === 'enfant' && age >= 18) {
      const educated = ties.length ? ties.filter(q => q.edu >= 2).length / ties.length : 0;
      if (r() < studyProb(S, p, 1.2 * (educated - 0.3))) { p.edu = r() < 0.3 + 0.3 * p.cons ? 3 : 2; p.statut = 'étudiant'; ev(S, p, 'Obtient le bac et entre à l\'université.'); }
      else { p.edu = r() < 0.55 + 0.3 * p.cons ? 1 : 0; p.statut = 'actif'; ev(S, p, p.edu ? 'Obtient le bac et cherche un emploi.' : 'Quitte l\'école sans diplôme.'); }
    }
    if (p.statut === 'étudiant' && age >= (p.edu === 3 ? 23 : 21)) {
      if (r() < 0.15 * (1 - p.cons)) { p.edu = 1; p.statut = 'actif'; ev(S, p, 'Abandonne ses études.'); }
      else { p.statut = 'actif'; ev(S, p, 'Diplômé·e (' + EDU[p.edu] + ').'); }
    }
    if ((p.statut === 'actif' || p.statut === 'au foyer') && age >= 64) {
      p.statut = 'retraité'; const pen = Math.round((p.job ? p.salaire : salaryFor(S, p) * 0.6) * 0.7);
      p.job = null; p.salaire = pen; ev(S, p, 'Part à la retraite (' + pen + ' €/mois).');
    }

    // --- Emploi : le réseau aide à trouver (force des liens faibles) ---
    if (p.statut === 'actif') {
      if (p.job) {
        const lose = 0.008 * [1.7, 1.1, 0.8, 0.6][p.edu] * (1.4 - 0.8 * p.cons) / C.econ;
        if (r() < lose) { ev(S, p, 'Perd son emploi à ' + p.job + '.'); p.job = null; p.salaire = 0; }
        else if (r() < 0.004 * (0.5 + p.cons + p.amb) * C.econ) { p.salaire = Math.round(p.salaire * 1.12); ev(S, p, 'Promotion, salaire porté à ' + p.salaire + ' €/mois.'); }
        else if (p.sex === 'F' && p.partner && r() < 0.004 * Math.max(0, p.trad - 0.5) * 2 && p.children.some(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 6; })) {
          ev(S, p, 'Quitte son emploi pour élever ses enfants.'); p.job = null; p.salaire = 0; p.statut = 'au foyer';
        }
      } else {
        const working = ties.filter(q => q.job);
        const network = Math.min(1, working.length * 0.12);
        const find = 0.09 * [0.55, 1, 1.3, 1.5][p.edu] * (p.cls === 2 ? 1.15 : 1) * C.econ * (1 + network);
        if (r() < find) hire(S, p, working.length && r() < network ? pick(S, working) : null);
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

    // --- Budget ---
    let income = p.statut === 'actif' ? (p.job ? p.salaire : 650) : p.statut === 'retraité' ? p.salaire : 0;
    if (p.statut === 'étudiant') income = 400 + (p.clsOrig === 2 ? 700 : p.clsOrig === 1 ? 250 : 0);
    if (p.statut === 'au foyer' && p.partner) { const q = S.byId.get(p.partner); if (q && q.job) { income = q.salaire * 0.3; } }
    if (p.statut !== 'enfant') {
      const kids = p.children.filter(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 18; }).length;
      const cost = (p.partner ? 750 : 1000) + kids * 220 + [0, 250, 900][p.cls];
      p.wealth += income - cost + p.wealth * 0.002;
    }

    // --- Couple : mariage, séparation, naissances ---
    if (p.partner) {
      const q = S.byId.get(p.partner);
      if (q && p.id < q.id) {
        const tr = (p.trad + q.trad) / 2;
        if (!p.married && S.day - p.since > Y && r() < 0.015 * (0.3 + 1.4 * tr)) {
          p.married = q.married = true; S.totals.mariages++; p.since = q.since = S.day;
          ev(S, p, 'Se marie avec ' + nameOf(q) + '.'); ev(S, q, 'Se marie avec ' + nameOf(p) + '.');
          chron(S, 'Mariage de ' + nameOf(p) + ' et ' + nameOf(q) + '.', p.id);
        } else {
          const stress = (p.wealth + q.wealth < 0 ? 1.8 : 1) * (1 + 2 * (1 - (p.happy + q.happy) / 2)) * (0.7 + 0.6 * (p.nevr + q.nevr) / 2) * (1.7 - 1.4 * tr);
          if (r() < 0.0022 * stress * (p.married ? 0.7 : 1.3)) {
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
          const want = 1 + Math.round(tr * 4); // nombre d'enfants désiré selon les valeurs
          if (fa >= 18 && fa < 45 && common < Math.max(1, want)) {
            const fert = Math.exp(-((fa - 30) ** 2) / 50);
            const cap = n > 900 ? Math.pow(900 / n, 3) : 1;
            if (r() < 0.02 * fert * (0.6 + 0.8 * tr) * (common === 0 ? 1.3 : 1) * (C.recession ? 0.8 : 1) * cap) birth(S, f, m);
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
    const c = person(S, { sex: r() < 0.51 ? 'M' : 'F', age: 0, cls: Math.max(f.cls, m.cls), nom: r() < 0.75 ? m.nom : f.nom, home: f.home, trad: inheritTrad(S, f, m) });
    c.birth = S.day; c.health = 0.95; c.parents = [f.id, m.id];
    f.children.push(c.id); m.children.push(c.id);
    tie(c, f, 1); tie(c, m, 1);
    S.totals.naissances++; S.month.naissances++;
    ev(S, c, 'Naissance, ' + (c.sex === 'F' ? 'fille' : 'fils') + ' de ' + nameOf(f) + ' et ' + nameOf(m) + '.');
    ev(S, f, 'Naissance de ' + c.prenom + '.'); ev(S, m, 'Naissance de ' + c.prenom + '.');
    chron(S, 'Naissance de ' + nameOf(c) + '.', c.id);
  }

  function die(S, p, cause) {
    p.alive = false; p.death = S.day; p.cause = cause;
    S.totals.deces++; S.month.deces++;
    ev(S, p, 'Décès (' + cause + ') à ' + Math.floor(ageOf(S, p)) + ' ans.');
    chron(S, 'Décès de ' + nameOf(p) + ', ' + Math.floor(ageOf(S, p)) + ' ans (' + cause + ').', p.id);
    for (const id in p.ties) {
      const q = S.byId.get(+id);
      if (q && q.alive && p.ties[id] >= 0.75 && id != p.partner) { q.happy *= 0.9; ev(S, q, 'Deuil : perd ' + nameOf(p) + '.'); }
    }
    if (p.partner) {
      const q = S.byId.get(p.partner);
      if (q) { q.partner = null; q.married = false; q.wealth += Math.max(0, p.wealth) * 0.6; q.happy *= 0.7; if (q.statut === 'au foyer') q.statut = 'actif'; ev(S, q, 'Perd son/sa conjoint·e ' + nameOf(p) + '.'); }
    }
    const heirs = p.children.map(id => S.byId.get(id)).filter(c => c && c.alive);
    const share = Math.max(0, p.wealth) * (p.partner ? 0.4 : 1) / Math.max(1, heirs.length);
    if (heirs.length) for (const c of heirs) { c.wealth += share; if (share > 5000) ev(S, c, 'Hérite de ' + Math.round(share) + ' €.'); }
    p.partner = null;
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

  root.Societe = { create, step, ageOf, nameOf, tieList, CLASSES, EDU, TRAITS, QUARTIERS, LIEUX, Y, M };
})(typeof window !== 'undefined' ? window : globalThis);
