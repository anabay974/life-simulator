// Moteur du POC "Simulateur de société".
// Déterministe : une même graine + un même nombre de jours simulés donne toujours le même monde,
// quelle que soit la vitesse réelle à laquelle ces jours ont été parcourus.
(function (root) {
  'use strict';

  // Générateur pseudo-aléatoire reproductible (mulberry32)
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const Y = 365, M = 30;
  const PRENOMS = {
    F: ['Marie', 'Camille', 'Léa', 'Chloé', 'Manon', 'Inès', 'Sarah', 'Emma', 'Julie', 'Nadia', 'Sophie', 'Lucie', 'Yasmine', 'Claire', 'Anaïs', 'Fatou', 'Élise', 'Jeanne', 'Rose', 'Aïcha', 'Louise', 'Mathilde', 'Zoé', 'Nina', 'Agathe', 'Lina', 'Margaux', 'Hélène', 'Céline', 'Amandine'],
    M: ['Lucas', 'Hugo', 'Louis', 'Nathan', 'Karim', 'Thomas', 'Paul', 'Jules', 'Léo', 'Mehdi', 'Antoine', 'Julien', 'Marc', 'Samuel', 'Yanis', 'Bastien', 'Moussa', 'Pierre', 'Victor', 'Adam', 'Gabriel', 'Raphaël', 'Omar', 'Théo', 'Maxime', 'Nicolas', 'Damien', 'Kevin', 'Arthur', 'Simon']
  };
  const NOMS = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'Andre', 'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'Francois', 'Martinez', 'Benali', 'Diallo', 'Nguyen', 'Haddad', 'Lopez', 'Fontaine', 'Chevalier', 'Robin', 'Masson', 'Sanchez', 'Gauthier'];
  const CLASSES = ['populaire', 'moyenne', 'aisée'];
  const EDU = ['sans diplôme', 'bac', 'licence', 'master'];

  // La ville : trois quartiers (un par classe d'origine) et des lieux de travail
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

  function create(def) {
    const r = rng(def.seed);
    const S = {
      def, r, day: 0, people: [], byId: new Map(), next: 1,
      chron: [], stats: [], econ: 1, recession: 0,
      totals: { naissances: 0, deces: 0, mariages: 0, separations: 0 },
      month: { naissances: 0, deces: 0 }
    };
    const pick = a => a[Math.floor(r() * a.length)];
    const norm = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    S.pick = pick; S.norm = norm;

    // ----- Population initiale -----
    const target = clamp(def.pop | 0, 20, 600);
    while (S.people.length < target) {
      const cls = r() < 0.35 ? 0 : r() < 0.77 ? 1 : 2;
      const age = 20 + Math.floor(Math.pow(r(), 1.3) * 65);
      const nom = pick(NOMS);
      const home = newHome(S, cls);
      const a = person(S, { sex: r() < 0.5 ? 'F' : 'M', age, cls, nom, home });
      initAdult(S, a);
      if (r() < 0.62 && age < 82) {
        const sex2 = r() < 0.95 ? (a.sex === 'F' ? 'M' : 'F') : a.sex;
        const cls2 = r() < 0.8 ? cls : clamp(cls + (r() < 0.5 ? -1 : 1), 0, 2);
        const b = person(S, { sex: sex2, age: clamp(age + Math.round(norm() * 3), 18, 95), cls: cls2, nom: r() < 0.5 ? nom : pick(NOMS), home });
        initAdult(S, b);
        couple(S, a, b, true);
        if (r() < 0.6) { a.married = b.married = true; }
        if (a.sex !== b.sex && age >= 24 && age <= 58) {
          const k = Math.floor(r() * (cls === 2 ? 3 : 4));
          for (let i = 0; i < k; i++) {
            const ca = Math.floor(r() * Math.min(age - 20, 22));
            if (ca >= 18 && r() < 0.6) continue;
            const c = person(S, { sex: r() < 0.5 ? 'F' : 'M', age: ca, cls, nom: (a.sex === 'M' ? a : b).nom, home });
            c.parents = [a.id, b.id]; a.children.push(c.id); b.children.push(c.id);
            if (ca >= 18) initAdult(S, c);
          }
        }
      }
    }
    for (const p of S.people) p.log = [];
    chron(S, 'Fondation de la ville : ' + S.people.length + ' habitants.');
    record(S);
    return S;
  }

  function newHome(S, cls) {
    const q = QUARTIERS[cls], r = S.r;
    return { x: q.x0 + r() * (q.x1 - q.x0), y: q.y0 + r() * (q.y1 - q.y0) };
  }

  function person(S, o) {
    const r = S.r;
    const p = {
      id: S.next++, sex: o.sex, prenom: S.pick(PRENOMS[o.sex]), nom: o.nom,
      birth: S.day - o.age * Y - Math.floor(r() * Y), cls: o.cls, clsOrig: o.cls,
      edu: 0, statut: o.age >= 18 ? 'actif' : 'enfant', job: null, salaire: 0,
      wealth: 0, health: clamp(1 - o.age / 160 + S.norm() * 0.05, 0.3, 1), happy: 0.6,
      soc: r(), amb: r(), partner: null, since: 0, married: false,
      parents: [], children: [], home: { x: o.home.x, y: o.home.y }, alive: true, death: null, cause: null, log: []
    };
    S.people.push(p); S.byId.set(p.id, p);
    return p;
  }

  function initAdult(S, p) {
    const r = S.r, age = ageOf(S, p);
    const pHigh = [0.25, 0.45, 0.75][p.cls];
    p.edu = r() < pHigh ? (r() < 0.45 ? 3 : 2) : (r() < 0.7 ? 1 : 0);
    p.wealth = Math.round([3000, 25000, 160000][p.cls] * Math.exp(S.norm() * 0.6) * (0.4 + age / 50));
    if (age >= 64) { p.statut = 'retraité'; p.salaire = Math.round(salaryFor(S, p) * 0.7); }
    else if (age < 22 && p.edu >= 2) { p.statut = 'étudiant'; }
    else { p.statut = 'actif'; if (r() < 0.9) hire(S, p, true); }
  }

  function salaryFor(S, p) {
    return [1450, 1850, 2500, 3500][p.edu] * (p.cls === 2 ? 1.15 : 1) * (0.85 + p.amb * 0.3);
  }

  function hire(S, p, silent) {
    const opts = LIEUX.filter(l => l.type === 'travail' && l.edu <= p.edu && l.edu >= p.edu - 2);
    p.job = S.pick(opts).nom;
    p.salaire = Math.round(salaryFor(S, p));
    if (!silent) ev(S, p, 'Embauche à ' + p.job + ' (' + p.salaire + ' €/mois).');
  }

  const ageOf = (S, p) => ((p.death ?? S.day) - p.birth) / Y;
  const nameOf = p => p.prenom + ' ' + p.nom;

  function ev(S, p, txt) {
    p.log.push({ d: S.day, t: txt });
    if (p.log.length > 120) p.log.shift();
  }
  function chron(S, txt, id) {
    S.chron.push({ d: S.day, t: txt, id: id || null });
    if (S.chron.length > 300) S.chron.shift();
  }

  function couple(S, a, b, silent) {
    a.partner = b.id; b.partner = a.id; a.since = b.since = S.day;
    if (!silent) {
      const home = newHome(S, Math.max(a.cls, b.cls));
      for (const x of [a, b]) moveWithKids(S, x, home);
      ev(S, a, 'Se met en couple avec ' + nameOf(b) + '.');
      ev(S, b, 'Se met en couple avec ' + nameOf(a) + '.');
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

  // ----- Pas de simulation : 1 jour. La plupart des décisions sont prises chaque mois. -----
  function step(S) {
    S.day++;
    if (S.day % M !== 0) return;
    const r = S.r;
    // Conjoncture économique : cycle lent + récessions aléatoires
    if (S.day % Y === 0) {
      if (S.recession > 0) { S.recession--; if (!S.recession) chron(S, 'Fin de la récession.'); }
      else if (r() < 0.08) { S.recession = 1 + Math.floor(r() * 2); chron(S, 'Une récession frappe la ville.'); }
    }
    S.econ = 1 + 0.2 * Math.sin(2 * Math.PI * S.day / (Y * 8)) - (S.recession ? 0.45 : 0);

    const alive = S.people.filter(p => p.alive);
    const n = alive.length;
    const singles = [];
    for (const p of alive) { monthPerson(S, p, n); if (p.alive && !p.partner && ageOf(S, p) >= 18) singles.push(p); }
    // Rencontres (homogamie d'âge et de classe)
    for (const p of singles) {
      if (p.partner || !p.alive) continue;
      const age = ageOf(S, p);
      const pm = 0.03 * (0.4 + p.soc) * (age < 35 ? 1.2 : age < 55 ? 0.6 : 0.25);
      if (r() > pm) continue;
      const wantSame = r() < 0.06;
      let best = null, bs = 0.15;
      for (let i = 0; i < 14; i++) {
        const q = singles[Math.floor(r() * singles.length)];
        if (q === p || q.partner || !q.alive) continue;
        if ((q.sex === p.sex) !== wantSame) continue;
        if (p.parents.includes(q.id) || q.parents.includes(p.id) || (p.parents.length && p.parents[0] === q.parents[0])) continue;
        const da = Math.abs(ageOf(S, q) - age);
        const sc = Math.exp(-da / 5) * (q.cls === p.cls ? 1 : 0.35) * (0.5 + q.soc);
        if (sc > bs) { bs = sc; best = q; }
      }
      if (best) couple(S, p, best);
    }
    // Mobilité sociale : reclassement annuel selon patrimoine + revenus
    if (S.day % Y === 0) reclass(S);
    record(S);
  }

  function monthPerson(S, p, n) {
    const r = S.r, age = ageOf(S, p);
    // --- Santé ---
    p.health -= 0.0006 * Math.max(0, age - 30) / 10;
    const ill = 0.004 * (1 + age / 30) * [1.4, 1, 0.7][p.cls];
    if (r() < ill) { const g = 0.1 + r() * 0.25; p.health -= g; ev(S, p, g > 0.25 ? 'Grave maladie.' : 'Tombe malade.'); }
    p.health = clamp(p.health + 0.008, 0.02, Math.max(0.2, 1 - age / 140));
    // --- Mortalité (loi de Gompertz, modulée par sexe, classe, santé) ---
    let h = age < 1 ? 0.0035 : 5.6e-5 * Math.exp(0.085 * age);
    h *= (p.sex === 'M' ? 1.3 : 1) * [1.25, 1, 0.8][p.cls] * (1 + 2.5 * (1 - p.health));
    if (r() < h / 12) return die(S, p, p.health < 0.4 ? 'maladie' : age > 70 ? 'vieillesse' : 'accident');

    // --- Parcours de vie ---
    if (p.statut === 'enfant' && age >= 18) {
      const pHigh = [0.28, 0.5, 0.8][p.clsOrig] * (0.7 + 0.6 * p.amb);
      if (r() < pHigh) { p.edu = r() < 0.45 ? 3 : 2; p.statut = 'étudiant'; ev(S, p, 'Obtient le bac et entre à l\'université.'); }
      else { p.edu = r() < 0.72 ? 1 : 0; p.statut = 'actif'; ev(S, p, p.edu ? 'Obtient le bac et cherche un emploi.' : 'Quitte l\'école sans diplôme.'); }
    }
    if (p.statut === 'étudiant' && age >= (p.edu === 3 ? 23 : 21)) {
      p.statut = 'actif'; ev(S, p, 'Diplômé·e (' + EDU[p.edu] + ').');
    }
    if (p.statut === 'actif' && age >= 64) {
      p.statut = 'retraité'; const pen = Math.round((p.job ? p.salaire : salaryFor(S, p) * 0.6) * 0.7);
      p.job = null; p.salaire = pen; ev(S, p, 'Part à la retraite (' + pen + ' €/mois).');
    }
    // --- Emploi ---
    if (p.statut === 'actif') {
      if (p.job) {
        const lose = 0.008 * [1.7, 1.1, 0.8, 0.6][p.edu] / S.econ;
        if (r() < lose) { ev(S, p, 'Perd son emploi à ' + p.job + '.'); p.job = null; p.salaire = 0; }
      } else {
        const find = 0.11 * [0.55, 1, 1.3, 1.5][p.edu] * (p.cls === 2 ? 1.2 : 1) * S.econ;
        if (r() < find) hire(S, p);
      }
    }
    // --- Budget du foyer ---
    let income = p.statut === 'actif' ? (p.job ? p.salaire : 650) : p.statut === 'retraité' ? p.salaire : 0;
    if (p.statut === 'étudiant') income = 400 + (p.clsOrig === 2 ? 700 : p.clsOrig === 1 ? 250 : 0);
    if (p.statut !== 'enfant') {
      const kids = p.children.filter(id => { const c = S.byId.get(id); return c && c.alive && ageOf(S, c) < 18; }).length;
      const cost = (p.partner ? 750 : 1000) + kids * 220 + [0, 250, 900][p.cls];
      p.wealth += income - cost + p.wealth * 0.002; // rendement du patrimoine (plus il est grand, plus il rapporte)
    }
    // --- Couple : mariage, séparation ---
    if (p.partner) {
      const q = S.byId.get(p.partner);
      if (q && p.id < q.id) {
        if (!p.married && S.day - p.since > Y && r() < 0.012) {
          p.married = q.married = true; S.totals.mariages++;
          ev(S, p, 'Se marie avec ' + nameOf(q) + '.'); ev(S, q, 'Se marie avec ' + nameOf(p) + '.');
          chron(S, 'Mariage de ' + nameOf(p) + ' et ' + nameOf(q) + '.', p.id);
          p.since = q.since = S.day;
        }
        const justMarried = p.married && S.day - p.since < 1;
        const stress = (p.wealth + q.wealth < 0 ? 1.8 : 1) * (1 + 2 * (1 - (p.happy + q.happy) / 2));
        if (!justMarried && r() < 0.0025 * stress * (p.married ? 0.7 : 1.3)) {
          p.partner = q.partner = null; p.married = q.married = false; S.totals.separations++;
          ev(S, p, 'Se sépare de ' + nameOf(q) + '.'); ev(S, q, 'Se sépare de ' + nameOf(p) + '.');
          chron(S, 'Séparation de ' + nameOf(p) + ' et ' + nameOf(q) + '.', p.id);
          const mover = r() < 0.5 ? p : q; moveWithKids(S, mover, newHome(S, mover.cls));
        }
        // --- Naissances ---
        const f = p.sex === 'F' ? p : q.sex === 'F' ? q : null, m = p.sex === 'M' ? p : q.sex === 'M' ? q : null;
        if (f && m && f.alive && m.alive && f.partner === m.id) {
          const fa = ageOf(S, f);
          const common = f.children.filter(id => m.children.includes(id)).length;
          if (fa >= 18 && fa < 45 && common < 4) {
            const fert = Math.exp(-((fa - 30) ** 2) / 50);
            const cap = n > 900 ? Math.pow(900 / n, 3) : 1; // capacité de logement de la ville
            if (r() < 0.022 * fert * [1.1, 1, 0.9][f.cls] * (common === 0 ? 1.3 : common >= 2 ? 0.4 : 1) * cap) birth(S, f, m);
          }
        }
      }
    }
    // --- Départ du foyer parental ---
    if (age >= 19 && age < 32 && !p.partner && p.parents.length && p.statut !== 'enfant') {
      const par = S.byId.get(p.parents[0]);
      if (par && par.home.x === p.home.x && par.home.y === p.home.y && (p.job || p.statut === 'étudiant') && r() < 0.03) {
        p.home = newHome(S, p.cls); ev(S, p, 'Quitte le domicile familial.');
      }
    }
    // --- Bien-être (santé, activité, lien social, rang économique relatif) ---
    const act = p.statut === 'actif' ? (p.job ? 1 : 0.15) : 0.8;
    const rel = 1 / (1 + Math.exp(-(p.wealth - 15000) / 25000));
    const target = 0.32 * p.health + 0.24 * act + 0.2 * (p.partner ? 1 : 0.35) + 0.24 * rel;
    p.happy = clamp(p.happy * 0.85 + target * 0.15, 0, 1);
  }

  function birth(S, f, m) {
    const r = S.r;
    const c = person(S, { sex: r() < 0.51 ? 'M' : 'F', age: 0, cls: Math.max(f.cls, m.cls), nom: r() < 0.75 ? m.nom : f.nom, home: f.home });
    c.birth = S.day; c.health = 0.95; c.parents = [f.id, m.id];
    f.children.push(c.id); m.children.push(c.id);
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
    if (p.partner) {
      const q = S.byId.get(p.partner);
      if (q) { q.partner = null; q.married = false; q.wealth += Math.max(0, p.wealth) * 0.6; q.happy *= 0.7; ev(S, q, 'Perd son/sa conjoint·e ' + nameOf(p) + '.'); }
    }
    // héritage aux enfants vivants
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
      if (c !== p.cls) {
        ev(S, p, (c > p.cls ? 'Ascension' : 'Déclassement') + ' : passe en classe ' + CLASSES[c] + '.');
        p.cls = c;
      }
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
    S.stats.push({
      d: S.day, pop: alive.length,
      chomage: actifs.length ? actifs.filter(p => !p.job).length / actifs.length : 0,
      gini: gini(adults.map(p => p.wealth)),
      bonheur: alive.length ? alive.reduce((s, p) => s + p.happy, 0) / alive.length : 0,
      age: alive.length ? alive.reduce((s, p) => s + ageOf(S, p), 0) / alive.length : 0,
      aisee: adults.length ? cls[2] / adults.length : 0,
      populaire: adults.length ? cls[0] / adults.length : 0,
      naissances: S.month.naissances, deces: S.month.deces
    });
    S.month = { naissances: 0, deces: 0 };
  }

  root.Societe = { create, step, ageOf, nameOf, CLASSES, EDU, QUARTIERS, LIEUX, Y, M };
})(typeof window !== 'undefined' ? window : globalThis);
