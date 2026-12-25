// Calibration du moteur sur les statistiques réelles de calibration.js.
// Usage : node calibrate.js  (réécrit la ligne `ajuste:` de calibration.js et produit CALIBRATION.md)
'use strict';
const fs = require('fs');
const path = require('path');
const { Worker, isMainThread, workerData, parentPort, receiveMessageOnPort, MessageChannel } = require('worker_threads');
require('./calibration.js');
const CAL = globalThis.CAL;
const A = CAL.ajuste;
const B = CAL.mortalite.gompertzB.valeur;
const SHARES = [0.35, 0.5, 0.15]; // répartition des classes dans la ville
const round = (x, d) => +x.toPrecision(d);

// 1) Mortalité : multiplicateurs de classe tirés de l'écart cadres-ouvriers, puis niveau A calé sur e0
function lifeExpectancy(a, mults) {
  let e = 0;
  for (let c = 0; c < 3; c++) {
    let surv = 1 - CAL.mortalite.mortaliteInfantile.valeur, years = 0.5 * (1 + surv);
    for (let age = 1; age < 130; age++) { const next = surv * Math.exp(-a * Math.exp(B * (age + 0.5)) * mults[c]); years += (surv + next) / 2; surv = next; }
    e += SHARES[c] * years;
  }
  return e;
}
function solveA(target, mults) {
  let lo = 1e-7, hi = 1e-2;
  for (let i = 0; i < 80; i++) { const mid = Math.sqrt(lo * hi); if (lifeExpectancy(mid, mults) > target) lo = mid; else hi = mid; }
  return Math.sqrt(lo * hi);
}
const corr = { M: 1, F: 1 };
function setMortality() {
  for (const sex of ['M', 'F']) {
    const gap = CAL.mortalite.ecartCadresOuvriers[sex];
    const m = [Math.exp(gap * B / 2), 1, Math.exp(-gap * B / 2)];
    A.classeMult[sex] = m.map(x => round(x, 3));
    A.gompertzA[sex] = round(solveA(CAL.mortalite.e0[sex], A.classeMult[sex]) / corr[sex], 4);
  }
}

// Ménages : une personne seule ou un couple, hors enfants et étudiants (comme l'INSEE, qui mesure le patrimoine par ménage)
function households(E, S) {
  const hh = new Map();
  for (const p of S.people) {
    if (!p.alive || E.ageOf(S, p) < 18 || p.statut === 'étudiant') continue;
    const k = p.partner ? Math.min(p.id, p.partner) : p.id, h = hh.get(k) || { w: 0, own: false, dette: false };
    h.w += p.wealth; if (p.parts && p.parts.im > 0) h.own = true; if (p.parts && p.parts.dette > 0) h.dette = true; hh.set(k, h);
  }
  return [...hh.values()];
}
const gini = a => { a = a.slice().sort((x, y) => x - y); let s = 0, c = 0; a.forEach((x, i) => { s += x; c += (i + 1) * x; }); return 2 * c / (a.length * s) - (a.length + 1) / a.length; };
const top10 = a => { a = a.map(x => Math.max(0, x)).sort((x, y) => x - y); return a.slice(Math.floor(a.length * 0.9)).reduce((s, x) => s + x, 0) / a.reduce((s, x) => s + x, 0); };

// 2) Patrimoine de départ : dispersion choisie pour que la ville commence avec la concentration observée en France
function initialTop10(sigma) {
  A.sigmaPatrimoine = sigma;
  delete require.cache[require.resolve('./engine.js')]; require('./engine.js');
  const E = globalThis.Societe; let t = 0;
  for (let i = 0; i < 30; i++) t += top10(households(E, E.create({ id: 'ini' + i, seed: 1000 + i, fate: 77 + i * 13, pop: 400 })).map(h => h.w));
  return t / 30;
}
function setInitialWealth() {
  let lo = 0.2, hi = 2;
  for (let i = 0; i < 25; i++) { const mid = (lo + hi) / 2; if (initialTop10(mid) < CAL.patrimoine.partTop10.valeur) lo = mid; else hi = mid; }
  A.sigmaPatrimoine = round((lo + hi) / 2, 3);
}

// 3) Simulation : mesures agrégées sur plusieurs villes
function measure(nSims, years, burn, premier = 0) {
  delete require.cache[require.resolve('./engine.js')];
  require('./engine.js');
  const E = globalThis.Societe;
  const tot = {};
  const add = (k, v) => { tot[k] = (tot[k] || 0) + v; };
  const finals = [];
  for (let i = premier; i < premier + nSims; i++) {
    const S = E.create({ id: 'cal' + i, seed: 1000 + i, fate: 77 + i * 13, pop: 400, observe: false });
    for (let d = 0; d < (burn + years) * 365; d++) { if (d === burn * 365) S.def.observe = true, S.obs = null, S.t0 = { ...S.totals }; E.step(S); }
    const O = S.obs;
    for (const g in O.expo) { add('expo' + g, O.expo[g]); add('births' + g, O.births[g] || 0); }
    for (const k in O.nF) { add('nF' + k, O.nF[k]); add('cF' + k, O.coupleF[k] || 0); }
    for (const k of ['hires', 'hiresVia', 'unions', 'unionsTies', 'unionsSameCls', 'mariages', 'divorces', 'ageMarF', 'ageMarM', 'nMarF', 'nMarM', 'hBase', 'hFinal']) add(k, O[k] || 0);
    if (O.meteo) for (const k in O.meteo) { if (Array.isArray(O.meteo[k])) O.meteo[k].forEach((v, i) => add('w_' + k + i, v)); else add('w_' + k, O.meteo[k]); }
    if (O.edu) O.edu.forEach((row, c) => row.forEach((v, e) => add('edu' + c + e, v)));
    const alive = S.people.filter(p => p.alive);
    const actifs = alive.filter(p => p.statut === 'actif');
    for (let e = 0; e < 4; e++) { const a = actifs.filter(p => p.edu === e); add('act' + e, a.length); add('cho' + e, a.filter(p => !p.job).length); }
    const H = households(E, S);
    const ph = E.partHabitudes(S); for (const k in ph) { add('ho_' + k, ph[k][0]); add('hn_' + k, ph[k][1]); }
    if (O.sciences) for (const x of ['F', 'M']) { add('so_' + x, O.sciences[x][0]); add('sn_' + x, O.sciences[x][1]); }
    { const D = E.create({ id: 'ia' + i, seed: 1000 + i, fate: 7 + i, pop: 400 }), q = E.partHabitudes(D).ia; add('ia0', q[0]); add('ian', q[1]); }
    add('crans', S.ctx.velo || 0); for (const k in O.migr) add('mg_' + k, O.migr[k]);
    add('mg_naiss', S.totals.naissances - S.t0.naissances); add('mg_dec', S.totals.deces - S.t0.deces); add('taille', alive.length / S.n0);
    add('top10', top10(H.map(h => h.w))); add('gini', gini(H.map(h => h.w)));
    add('proprio', H.filter(h => h.own).length / H.length);
    add('accedants', H.filter(h => h.dette).length / Math.max(1, H.filter(h => h.own).length));
    add('mobilite', S.stats.at(-1).mobilite); add('pop', alive.length);
    finals.push(S);
  }
  tot.n = nSims;
  return tot;
}

// Taille moyenne d'une ville de l'an 60 à l'an 300, rapportée à sa fondation (moyenne géométrique)
function taille(nSims, premier) {
  delete require.cache[require.resolve('./engine.js')]; require('./engine.js');
  const E = globalThis.Societe, tot = { logTaille: 0, n: nSims };
  for (let i = premier; i < premier + nSims; i++) {
    const S = E.create({ id: 'lg' + i, seed: 3000 + i, fate: 55 + i * 17, pop: 300 }); let s = 0;
    for (let d = 1; d <= 365 * 300; d++) { E.step(S); if (d > 365 * 60 && d % 365 === 0) s += S.people.filter(p => p.alive).length; }
    tot.logTaille += Math.log(Math.max(1, s / 240) / S.n0);
  }
  return tot;
}

// Les villes de test sont réparties sur quatre fils d'exécution ; les mesures s'additionnent
const TACHES = { measure: (a, n, i) => measure(n, a.years, a.burn, i), taille: (a, n, i) => taille(n, i) };
if (!isMainThread) {
  Object.assign(CAL.ajuste, workerData.ajuste);
  workerData.port.postMessage(TACHES[workerData.nom](workerData.args, workerData.n, workerData.premier));
  Atomics.add(workerData.fini, 0, 1); Atomics.notify(workerData.fini, 0);
  return;
}
function repartir(nom, args, nSims) {
  const F = 4, fini = new Int32Array(new SharedArrayBuffer(4)), ports = [];
  for (let f = 0, premier = 0; f < F; f++) {
    const n = Math.floor(nSims / F) + (f < nSims % F ? 1 : 0); if (!n) continue;
    const { port1, port2 } = new MessageChannel(); ports.push(port1);
    new Worker(__filename, { workerData: { nom, args, n, premier, port: port2, fini, ajuste: JSON.parse(JSON.stringify(A)) }, transferList: [port2] });
    premier += n;
  }
  for (let v; (v = Atomics.load(fini, 0)) < ports.length;) if (Atomics.wait(fini, 0, v, 600000) === 'timed-out') throw new Error('Une ville de test ne répond pas');
  const tot = {};
  for (const p of ports) { const t = receiveMessageOnPort(p).message; for (const k in t) tot[k] = (tot[k] || 0) + t[k]; p.close(); }
  return tot;
}

const TARGET = CAL.fecondite.asfr;
function round1(it, n) {
  const m = repartir('measure', { years: 40, burn: 25 }, n || 16);
  const res = {};
  res.asfr = {}; for (const g of ['15-24', '25-29', '30-34', '35-39', '40-50']) res.asfr[g] = 100 * m['births' + g] / m['expo' + g];
  res.icf = (res.asfr['15-24'] * 10 + (res.asfr['25-29'] + res.asfr['30-34'] + res.asfr['35-39']) * 5 + res.asfr['40-50'] * 10) / 100;
  res.couple = {}; for (const k of [20, 35, 40, 60, 70, 80]) res.couple[k] = m['cF' + k] / m['nF' + k];
  res.divortialite = m.divorces / m.mariages;
  res.extraMort = m.hFinal / m.hBase;
  res.proprio = m.proprio / m.n;
  // Migrations : départs rapportés aux taux INSEE par âge, arrivées qui compensent les départs et le déficit des naissances
  res.migr = { depart: m.mg_dep / m.mg_expo, attendu: m.mg_att / m.mg_expo, arrivee: m.mg_arr / m.mg_expo, naturel: (m.mg_naiss - m.mg_dec) / m.mg_expo, taille: m.taille / m.n, retours: m.mg_retours / m.mg_arr };
  const pr = k => m['ho_' + k] / m['hn_' + k];
  res.hab = {}; for (const k of ['sport', 'sport18-24', 'sport25-39', 'sport40+', 'sportF', 'sportM', 'sportSup', 'sportPeu', 'culture', 'cultureSup', 'culturePeu', 'voiture', 'bus', 'velo', 'marche', 'ia']) res.hab[k] = pr(k);
  // Météo : parts des décès dues au froid et à la chaleur, surmortalité en canicule, rythme des saisons
  const saison = i => m['w_mois' + i] / m['w_pm' + i] / (m.w_h / m.w_n) - 1;
  res.meteo = { froid: m.w_froid / m.w_h, chaleur: m.w_chaleur / m.w_h, canicule: m.w_canicule / m.w_canBase, partCanicule: m.w_canicule / (m.w_canicule + m.w_chaleur), part75: m.w_chaleur75 / (m.w_canicule + m.w_chaleur), janvier: saison(0), aout: saison(7), charge: m.w_charge / m.w_n, sorties: m.w_sorties / m.w_n };
  res.m = m;
  console.log('Tour', it, JSON.stringify({ icf: res.icf.toFixed(2), couple35: res.couple[35].toFixed(2), div: res.divortialite.toFixed(2), extra: res.extraMort.toFixed(2), proprio: res.proprio.toFixed(2), dep: res.migr.depart.toFixed(4), att: res.migr.attendu.toFixed(4), arr: res.migr.arrivee.toFixed(4), nat: res.migr.naturel.toFixed(4), taille: res.migr.taille.toFixed(2), sport: res.hab.sport.toFixed(3), culture: res.hab.culture.toFixed(3), rapCult: (res.hab.cultureSup / res.hab.culturePeu).toFixed(2), velo: res.hab.velo.toFixed(3), marche: res.hab.marche.toFixed(3), bus: res.hab.bus.toFixed(3), ia: (m.ia0 / m.ian).toFixed(3), froid: res.meteo.froid.toFixed(4), chaleur: res.meteo.chaleur.toFixed(4), canicule: res.meteo.canicule.toFixed(3), janvier: res.meteo.janvier.toFixed(3), top10: (m.top10 / m.n).toFixed(2), pop: (m.pop / m.n).toFixed(0) }));
  return res;
}

setMortality();
setInitialWealth();
console.log('Dispersion du patrimoine de départ', A.sigmaPatrimoine);
let res;
// Les décisions rendent chaque ville plus variable : pas d'ajustement amorti, puis moyenne des derniers tours
const NIT = 9, KEEP = 4, hist = [];
for (let it = 1; it <= NIT; it++) {
  res = round1(it);
  const damp = it <= 3 ? 1 : 0.5;
  for (const g in TARGET) if (g !== 'src' && res.asfr[g] > 0) A.fecondite[g] = round(A.fecondite[g] * Math.pow(TARGET[g] / res.asfr[g], 0.7 * damp), 3);
  A.rencontre = round(A.rencontre * Math.pow(CAL.couple.partEnCouple.F[35] / res.couple[35], 1.5 * damp), 3);
  A.separation = round(A.separation * Math.pow(CAL.couple.divortialite.valeur / res.divortialite, 0.7 * damp), 3);
  A.achat = round(A.achat * Math.pow(CAL.logement.partProprietaires.valeur / res.proprio, 1.5 * damp), 3);
  const mg = res.m, G = A.migrations;
  G.depart = round(G.depart * Math.pow(mg.mg_att / mg.mg_dep, damp), 3);
  const ia0 = res.m.ia0 / res.m.ian;
  const Q = CAL.habitudes, q = res.hab, lg = x => Math.log(x / (1 - x)), H = A.habitudes;
  H.sport = round(H.sport + (lg(Q.sport.taux.valeur) - lg(q.sport)) * damp, 3);
  H.ia = round(H.ia + (lg(Q.ia.ensemble.valeur) - lg(ia0)) * damp, 3);
  H.culture = round(H.culture + (lg(Q.culture.taux.valeur) - lg(q.culture)) * damp, 3);
  H.cultureDiplome = round(H.cultureDiplome * Math.pow(Math.log(Q.culture.rapportDiplome.valeur) / Math.log(q.cultureSup / q.culturePeu), damp), 3);
  // le vélo part de sa part actuelle, puis grandit avec les pistes votées : la cible est relevée d'autant
  const pistes = k => k === 'velo' ? 1 + Q.trajet.parCran.valeur * res.m.crans / res.m.n : 1;
  for (const k of ['velo', 'marche', 'bus']) H[k] = round(H[k] + (Math.log(pistes(k) * Q.trajet.parts[k] / Q.trajet.parts.voiture) - Math.log(q[k] / q.voiture)) * damp, 3);
  const W = CAL.meteo, w = res.meteo;
  A.meteo.froid = round(A.meteo.froid * Math.pow(W.partFroid.valeur / w.froid, damp), 3);
  A.meteo.chaleur = round(A.meteo.chaleur * Math.pow(W.partChaleurHorsCanicule.valeur / w.chaleur, damp), 3);
  A.meteo.canicule = round(A.meteo.canicule * Math.pow(W.surmortaliteCanicule.valeur / w.canicule, damp), 3);
  A.meteo.hiver = round(A.meteo.hiver + (W.janvier.valeur - w.janvier) * damp, 3);
  A.meteo.charge = round(w.charge, 3); A.meteo.sorties = round(w.sorties, 3);
  corr.M = corr.F = res.extraMort; setMortality();
  if (it > NIT - KEEP) hist.push(JSON.parse(JSON.stringify({ fecondite: A.fecondite, rencontre: A.rencontre, separation: A.separation, achat: A.achat, meteo: A.meteo, habitudes: A.habitudes, migrations: A.migrations })));
}
const avg = f => round(hist.reduce((s, h) => s + f(h), 0) / hist.length, 3);
for (const g in A.fecondite) A.fecondite[g] = avg(h => h.fecondite[g]);
A.rencontre = avg(h => h.rencontre); A.separation = avg(h => h.separation); A.achat = avg(h => h.achat);
for (const k in A.meteo) A.meteo[k] = avg(h => h.meteo[k]);
for (const k in A.migrations) A.migrations[k] = avg(h => h.migrations[k]);
for (const k in A.habitudes) A.habitudes[k] = avg(h => h.habitudes[k]);
// Arrivées : à l'équilibre, la taille varie comme les arrivées à la puissance 1 / (1 - 0,7)
let tl;
for (let it = 1; it <= 4; it++) {
  const t = repartir('taille', {}, 12); tl = Math.exp(t.logTaille / t.n);
  console.log('Taille à long terme', it, tl.toFixed(3), 'arrivée', A.migrations.arrivee);
  if (Math.abs(tl - 1) < 0.05 || it === 4) break;
  A.migrations.arrivee = round(A.migrations.arrivee * Math.pow(tl, -(1 - CAL.migrations.reseau.valeur)), 3);
}
res = round1('final', 24);

// Contrôle : emplois locaux gagnés ou perdus quand les emplois des entreprises exportatrices varient (variations sur 3 ans)
function multiplier() {
  delete require.cache[require.resolve('./engine.js')]; require('./engine.js');
  const E = globalThis.Societe, sect = n => (E.LIEUX.find(l => l.nom === n) || {}).secteur;
  let sxy = 0, sxx = 0;
  for (let i = 0; i < 8; i++) {
    const S = E.create({ id: 'mul' + i, seed: 2000 + i, fate: 91 + i * 7, pop: 400 }), X = [], L = [];
    for (let d = 0; d < 365 * 55; d++) { E.step(S); if (d > 365 * 15 && d % 365 === 0) { let x = 0, l = 0; for (const p of S.people) if (p.alive && p.job) { const k = sect(p.job); if (k === 'export') x++; else if (k === 'local') l++; } X.push(x); L.push(l); } }
    for (let t = 3; t < X.length; t++) { const dx = X[t] - X[t - 3]; sxy += dx * (L[t] - L[t - 3]); sxx += dx * dx; }
  }
  return sxy / sxx;
}
const mult = multiplier();
console.log('Multiplicateur local', mult.toFixed(2));

// Écrit les paramètres ajustés
const calPath = path.join(__dirname, 'calibration.js');
const src = fs.readFileSync(calPath, 'utf8').replace(/ajuste: \{.*\}\n/, 'ajuste: ' + JSON.stringify(A) + '\n');
fs.writeFileSync(calPath, src);

// Rapport
const m = res.m, pct = x => (100 * x).toFixed(1).replace('.', ',') + ' %', num = (x, d = 2) => x.toFixed(d).replace('.', ',');
const S = CAL.SRC, link = k => k && S[k] ? '[' + S[k].titre + '](' + S[k].url + ')' : 'hypothèse';
const rows = [];
const row = (nom, cible, simu, src, calib) => rows.push('| ' + nom + ' | ' + cible + ' | ' + simu + ' | ' + (calib ? 'calé' : 'contrôle') + ' | ' + link(src) + ' |');
const eSim = sex => { // espérance de vie du modèle (table du moment, facteurs individuels moyens inclus)
  let e = 0; for (let c = 0; c < 3; c++) { let surv = 1 - CAL.mortalite.mortaliteInfantile.valeur, y = 0.5 * (1 + surv); for (let a = 1; a < 130; a++) { const n = surv * Math.exp(-A.gompertzA[sex] * Math.exp(B * (a + 0.5)) * A.classeMult[sex][c] * res.extraMort); y += (surv + n) / 2; surv = n; } e += SHARES[c] * y; } return e; };
row('Espérance de vie hommes', '80,0 ans', num(eSim('M'), 1) + ' ans', 'insee_ev_2023', true);
row('Espérance de vie femmes', '85,7 ans', num(eSim('F'), 1) + ' ans', 'insee_ev_2023', true);
row('Écart cadres-ouvriers (h / f)', '5 / 3 ans', '5 / 3 ans (par construction)', 'insee_ev_categorie', true);
const mv = res.migr;
row('Habitants qui quittent la ville chaque année', pct(mv.attendu) + ' (taux par âge)', pct(mv.depart), 'insee_residence_1an', true);
row('Arrivées chaque année', 'compensent départs et déficit des naissances (hypothèse)', pct(mv.arrivee) + ' (naissances moins décès : ' + pct(mv.naturel) + ')', null, true);
row('Population moyenne de l\'an 60 à l\'an 300, par rapport à la fondation', '1 (hypothèse)', num(tl), null, true);
row('Population après 65 ans, par rapport à la fondation', 'aucune', num(mv.taille), null, false);
row('Arrivants qui connaissaient déjà la ville', '30 %', pct(mv.retours), 'insee_regions', false);
const hb = res.hab, HA = CAL.habitudes;
row('Sport au moins une fois par semaine', '58 %', pct(hb.sport), 'injep_sport_2024', true);
row('Sport à 18-24 / 25-39 / 40 ans et plus', '72 % / 63 % / 55 %', pct(hb['sport18-24']) + ' / ' + pct(hb['sport25-39']) + ' / ' + pct(hb['sport40+']), 'injep_sport_2024', false);
row('Sport, femmes / hommes', '56 % / 60 %', pct(hb.sportF) + ' / ' + pct(hb.sportM), 'injep_sport_2024', false);
row('Sport, sans le bac / bac et plus', '48 % / 68 %', pct(hb.sportPeu) + ' / ' + pct(hb.sportSup) + ' (jusqu\'au bac / supérieur)', 'injep_sport_2024', false);
row('Musée, exposition ou monument dans l\'année', '44 %', pct(hb.culture), 'deps_2018', true);
row('Rapport des visites, diplômés du supérieur / peu diplômés', '3,8', num(hb.cultureSup / hb.culturePeu, 1), 'deps_fiche', true);
row('Trajet au travail : voiture / bus / vélo / à pied', '60 / 15 / 5 / 18 %', ['voiture', 'bus', 'velo', 'marche'].map(k => num(100 * hb[k], 0)).join(' / ') + ' % (après 65 ans, avec les pistes cyclables votées)', 'insee_trajets', true);
row('Filière scientifique, étudiantes / étudiants', '13 % / 40 %', pct(m.so_F / m.sn_F) + ' / ' + pct(m.so_M / m.sn_M), 'senat_sciences', false);
row('Adultes qui utilisent l\'IA au départ', '48 % (12 ans et plus)', pct(m.ia0 / m.ian), 'barometre_numerique', true);
const W = CAL.meteo, mt = res.meteo;
row('Part des décès due au froid', pct(W.partFroid.valeur), pct(mt.froid), 'masselot_2023', true);
row('Part des décès due à la chaleur, hors canicule', pct(W.partChaleurHorsCanicule.valeur), pct(mt.chaleur), 'spf_chaleur_2024', true);
row('Surmortalité pendant une canicule', '16,7 %', pct(mt.canicule), 'codes06_2022', true);
row('Excès de décès en janvier', '14,6 %', pct(mt.janvier), 'insee_deces_hiver', true);
row('Excès de décès en août', '-9,3 %', pct(mt.aout), 'insee_deces_hiver', false);
row('Décès de chaleur survenus pendant une canicule', '28,5 % (France)', pct(mt.partCanicule) + ' (climat de Nantes)', 'spf_chaleur_2024', false);
row('Décès de chaleur à 75 ans ou plus', '70 à 75 %', pct(mt.part75), 'spf_chaleur_2022', false);
for (const g of ['15-24', '25-29', '30-34', '35-39', '40-50']) row('Fécondité ' + g + ' ans (naissances / 100 femmes)', num(TARGET[g], 1), num(res.asfr[g], 1), 'insee_fecondite', true);
row('Indicateur conjoncturel de fécondité', '1,62', num(res.icf), 'insee_fecondite', false);
for (const k of [20, 35, 60, 80]) row('Femmes en couple à ' + k + ' ans', pct(CAL.couple.partEnCouple.F[k]), pct(res.couple[k]), 'insee_couple_age', k === 35);
row('Divorces pour 100 mariages', '44', num(100 * res.divortialite, 0), 'insee_divorces', true);
row('Âge moyen au mariage (f / h)', '37,5 / 39,8 ans', num(m.ageMarF / m.nMarF, 1) + ' / ' + num(m.ageMarM / m.nMarM, 1) + ' ans', 'insee_age_mariage', false);
row('Couples formés dans l\'entourage', '52 %', pct(m.unionsTies / m.unions), 'ined_rencontres', false);
row('Couples de même classe (3 classes)', '38,5 % (5 groupes)', pct(m.unionsSameCls / m.unions), 'insee_homogamie', false);
const sup = c => (m['edu' + c + '2'] + m['edu' + c + '3']) / [0, 1, 2, 3].reduce((s, e) => s + m['edu' + c + e], 0);
const lng = c => m['edu' + c + '3'] / [0, 1, 2, 3].reduce((s, e) => s + m['edu' + c + e], 0);
row('Accès au supérieur, origine populaire', '39 %', pct(sup(0)), 'depp_origine', false);
row('Accès au supérieur, origine moyenne', '61 % (déduit)', pct(sup(1)), 'insee_fqp_origine', false);
row('Accès au supérieur, origine aisée', '80 % (déduit)', pct(sup(2)), 'cereq_452', false);
row('Bac+5, origine populaire / aisée', '11 % / 55 %', pct(lng(0)) + ' / ' + pct(lng(2)), 'cereq_452', false);
const ch = e => m['cho' + e] / m['act' + e];
row('Chômage sans diplôme', '13,3 %', pct(ch(0)), 'insee_chomage', false);
row('Chômage niveau bac', '8,5 %', pct(ch(1)), 'insee_chomage', false);
row('Chômage supérieur court / long', '5,0 % / 3,7 %', pct(ch(2)) + ' / ' + pct(ch(3)), 'insee_chomage', false);
row('Emplois trouvés par relations', '24,7 %', pct(m.hiresVia / m.hires), 'insee_reseau', false);
row('Gini du patrimoine des ménages', '0,637', num(m.gini / m.n), 'insee_patrimoine', false);
row('Part du patrimoine des 10 % des ménages les plus dotés', '46 %', pct(m.top10 / m.n) + ' (46 % au départ)', 'insee_patrimoine', false);
row('Ménages propriétaires de leur logement', '57,7 %', pct(m.proprio / m.n), 'sdes_proprietaires', true);
row('Propriétaires qui remboursent un crédit', '34,7 %', pct(m.accedants / m.n), 'insee_statut_occupation', false);
row('Emplois locaux par emploi exportateur (multiplicateur local)', '1,6 (long terme, avec migrations)', num(mult) + ' (sur 3 ans)', 'moretti_2010', false);
row('Adultes dans une autre classe que leur origine', '65 % (6 groupes)', pct(m.mobilite / m.n), 'insee_mobilite', false);

const hyp = [];
(function walk(o, p) { for (const k in o) { const v = o[k]; if (v && typeof v === 'object' && !Array.isArray(v)) { if (v.statut === 'hypothese') hyp.push('- `' + p + k + '` : ' + (v.note || 'à sourcer')); else walk(v, p + k + '.'); } } })(CAL, '');

const md = `# Calibration du simulateur

Généré par \`node calibrate.js\` le ${new Date().toISOString().slice(0, 10)}. Mesures finales sur 24 villes de 400 habitants, 40 ans simulés après 25 ans de mise en route.

- **calé** : le moteur a un paramètre interne ajusté automatiquement pour atteindre la cible.
- **contrôle** : la valeur découle des règles du modèle ; l'écart avec la cible montre ce qui reste à améliorer.

| Indicateur | Réel (étude) | Simulé | Type | Source |
|---|---|---|---|---|
${rows.join('\n')}

## Effets tirés d'études et appliqués directement

- **Décisions** : pour chaque grand choix, l'habitant note ses options en additionnant des raisons, et choisit avec une part de hasard (modèle logit à utilité aléatoire, [McFadden 1974](${S.mcfadden_1974.url})). Les raisons sont gardées dans sa fiche.
- Avoir un enfant : décision du couple, selon l'âge de la mère (rythme calé sur l'INSEE), le nombre d'enfants que chacun souhaite (INED 2024 : 0 pour 12 %, 1 pour 18 %, 2 pour 46 %, 3 ou plus pour 23 %), le chômage de l'un ou l'autre (rapports de chances 1,08 pour les femmes et 0,91 pour les hommes, [Alderotti et al. 2021](${S.alderotti_2021.url})) et les naissances récentes chez les ami·es ([Balbo et Barban 2014](${S.balbo_barban_2014.url})).
- Se mettre en couple : chacun choisit parmi les célibataires croisés (âge, milieu, valeurs, caractère) ou préfère rester seul·e ; l'autre doit accepter à son tour.
- Se séparer : chacun des deux peut décider de partir ; une perte d'emploi récente multiplie le risque par 1,22 (celle de l'épouse) ou 1,09 (celle du mari) pendant 13 ans ([Eliason 2012](${S.eliason_2012.url})).
- Emploi : un chômeur compare jusqu'à trois offres (salaire, présence d'un proche). Les entreprises qui vendent hors de la ville suivent la conjoncture nationale ; commerces et services suivent les dépenses des habitants (multiplicateur local, [Moretti 2010](${S.moretti_2010.url})). Le multiplicateur obtenu reste proche de zéro : à améliorer.
- Logement : un ménage qui peut emprunter compare le loyer au coût de l'achat, et tient compte de sa famille et du chômage autour de lui.
- Élections tous les 5 ans : chaque adulte vote pour ou contre plus de bourses d'études selon ses valeurs, ses enfants, sa classe et son diplôme ; le résultat change l'accès aux études.
- Isolement social : risque de décès × ${CAL.mortalite.isolementOR.valeur} pour les personnes ayant moins de 2 proches ([Holt-Lunstad 2010](${S.holt_lunstad.url})).
- Personnalité : corrélations publiées converties en effet par écart-type (d de Cohen) ([Roberts et al. 2007](${S.roberts_2007.url})) : conscienciosité et extraversion protègent de la mortalité ; névrosisme et faible conscienciosité augmentent le risque de divorce.
- Chômage par diplôme : risques mensuels d'entrée et de sortie du chômage dérivés des taux INSEE 2023 et d'une durée moyenne de chômage.
- Salaires : médianes INSEE par diplôme, du début de carrière au niveau après environ 15 ans d'expérience.
- Migrations : chaque mois, chaque adulte pèse son départ (rythme par âge de l'[INSEE](${S.insee_residence_1an.url})) selon le chômage, ses proches et son logement ; le ménage part ensemble. Des ménages de l'extérieur choisissent de venir selon l'emploi, l'ambiance et les logements libres ; d'anciens habitants reviennent.
- Taille des villes : les arrivées suivent la population à la puissance 0,7 ([Beine et al. 2009](${S.beine_2009.url})), donc une ville qui se vide attire davantage par habitant. L'histoire va dans ce sens : après la peste noire, les villes ont retrouvé leur population en un à deux siècles grâce aux migrations ([Jedwab et al.](${S.jedwab_2019.url})), et les grandes villes d'avant 1800 vivaient des arrivées ([histoire des villes](${S.villes_histoire.url})).
- Habitudes : tous les 5 ans environ, chaque adulte reconsidère sa pratique du sport, ses sorties culturelles et son trajet. Pèsent l'âge, le sexe, le diplôme, la santé, la personnalité ([Rhodes et Smith 2006](${S.rhodes_2006.url})) et les habitudes des proches ([Aral et Nicolaides 2017](${S.aral_2017.url})).
- Risque de décès × 0,80 avec un sport régulier ([Arem et al. 2015](${S.arem_2015.url})), × 0,59 en allant au travail à vélo ([Celis-Morales et al. 2017](${S.celis_2017.url})), × 0,86 avec des sorties culturelles ([Fancourt et Steptoe 2019](${S.fancourt_2019.url})). Ces études observent des liens : une partie peut venir d'autres différences entre les personnes.
- Pistes cyclables : votées aux élections ; chaque vote favorable augmente le vélo de 7 % ([Kraus et Koch 2021](${S.kraus_koch_2021.url})).
- Sciences et technologie : filière choisie à l'entrée dans le supérieur, salaires de sortie du SIES ([masters 2018](${S.sies_masters.url})). L'usage de l'IA se transmet par génération et par les proches ; il ne change pas les salaires, faute d'effet mesuré ([Humlum et Vestergaard 2025](${S.humlum_2025.url})).
- Météo : le temps de chaque jour (\`meteo.js\`, climat de Nantes) agit sur les décès selon l'âge, le sexe, la santé et l'entourage. Froid et chaleur : écart à une température idéale de 20,7 °C en moyenne sur la journée ([Masselot et al. 2023](${S.masselot_2023.url})). Pendant une canicule, l'effet de l'âge vient d'août 2003 ([INSERM](${S.inserm_2003.url})), et l'excès de risque est multiplié par 2,5 sans proches et par 2,48 en mauvaise santé ([Bouchama et al. 2007](${S.bouchama_2007.url})).
- Canicules : 7 épisodes en 21 ans à Nantes (2006-2026), de 3 à 9 jours, comptés dans les relevés quotidiens de la station avec les seuils de Loire-Atlantique, 34 °C le jour et 20 °C la nuit ([NOAA, GHCN-Daily](${S.ghcn_nantes.url})). Cette fréquence reste constante : le réchauffement futur n'est pas simulé.
- Rencontres dans le quartier : moins fréquentes par temps de pluie ou de neige (-32 % de sorties à pied), plus fréquentes quand il fait doux (+14 % par tranche de 5 °C) ([De Montigny et al.](${S.demontigny_2012.url})).
- Épidémie majeure : +9 % de décès sur l'année (INSEE, 2020), 3 épidémies majeures en 75 ans (1957, 1969, 2020).
- Récessions : 4 années de recul du PIB depuis 1950 (1975, 1993, 2009, 2020).
- Rendement réel du patrimoine : de 1 % pour l'épargne modeste à 6 % pour les gros patrimoines (Jordà et al. 2019 ; Fagereng et al. 2020).
- Patrimoine en quatre comptes par habitant (épargne disponible, logement, placements, biens professionnels), dont la composition suit celle observée par l'INSEE selon le niveau de patrimoine. Rendements réels : épargne 1,0 % (exonérée), logement 1 % de plus-value (le loyer évité est consommé), placements 4,7 %, biens professionnels 6,9 % (Jordà et al.).
- Talent d'investisseur : chaque habitant a un écart de rendement durable sur ses placements et biens professionnels, tiré avec un écart-type d'environ 2 points (les 5 points mesurés sur tous les individus, pondérés par le patrimoine détenu) ; un enfant hérite de 10 % de l'écart moyen de ses parents (Fagereng et al. 2020).
- Budget : chacun épargne une part de son revenu qui monte avec le niveau de vie du ménage, de 2,7 % pour les 20 % les plus modestes à 28,4 % pour les 20 % les plus aisés (INSEE, 2017) ; le niveau de vie suit l'échelle d'unités de consommation de l'INSEE.
- Logement : les locataires consacrent 23,1 % (parc social, classe populaire) ou 26,5 % (parc privé) de leur revenu au loyer (SDES, 2020). Pour acheter, un ménage doit avoir un emploi et un apport qui couvre au moins 7,5 % de frais de notaire ; il emprunte au taux moyen de 3,37 % sur 22 ans et 8 mois, avec une mensualité limitée à 35 % de son revenu (Banque de France 2026, HCSF). Pendant le crédit, le loyer évité sert à rembourser. Au décès, l'assurance emprunteur solde le crédit et le conjoint garde le logement.
- Patrimoine de départ : sa dispersion est réglée pour que la ville commence avec 46 % du patrimoine détenu par les 10 % des ménages les plus dotés ; l'évolution ensuite découle des règles du modèle.
- Fiscalité : prélèvement forfaitaire unique de 31,4 % sur les placements et biens professionnels, impôt sur la fortune immobilière sur le seul logement au-delà de 1,3 million d'euros, droits de succession en ligne directe (abattement de 100 000 € par enfant, barème de 5 % à 45 %, conjoint exonéré).
- Dépense prélevée sur le patrimoine (effet richesse, Chauvin et Muellbauer 2018) : 14 % par an de l'épargne disponible, 2,2 % des placements, 1,3 % du logement.
- Durée moyenne du chômage : 328 jours (France Travail, 2023). Âge moyen de départ à la retraite : 62 ans et 8 mois (DREES, 2023).
- Valeurs : traditionalisme de départ 0,40 et recul d'environ 0,006 par an, d'après l'indice de libéralisme des mœurs de l'enquête European Values Study (4,3 en 1981, 6,4 en 2018).

## Toutes les sources

${Object.values(S).map(x => '- [' + x.titre + '](' + x.url + ')').join('\n')}

## Paramètres encore non sourcés

${hyp.join('\n')}
`;
fs.writeFileSync(path.join(__dirname, 'CALIBRATION.md'), md);
console.log(md);
