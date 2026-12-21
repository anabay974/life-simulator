// Données de calibration du simulateur.
// Chaque valeur cible vient d'une étude ou d'une statistique publique (champ `src`).
// Les valeurs marquées `statut: 'hypothese'` ne sont pas encore sourcées ; elles sont listées pour être remplacées.
// Les valeurs marquées `statut: 'ajuste'` sont des paramètres internes du moteur, réglés par `calibrate.js`
// pour que la ville simulée reproduise les cibles sourcées.
//
// Correspondance des classes du modèle avec la nomenclature INSEE :
//   populaire ≈ ouvriers et employés ; moyenne ≈ professions intermédiaires ; aisée ≈ cadres.
(function (root) {
  'use strict';

  const SRC = {
    insee_ev_2023: { titre: 'INSEE, Bilan démographique 2023, espérance de vie et mortalité', url: 'https://www.insee.fr/fr/statistiques/7746166' },
    insee_ev_categorie: { titre: 'INSEE, Tables de mortalité par catégorie sociale et par diplôme, 2020-2022', url: 'https://www.insee.fr/fr/statistiques/8208818' },
    insee_ev_niveau_vie: { titre: 'INSEE Première n°1687, Espérance de vie par niveau de vie (2012-2016)', url: 'https://www.insee.fr/fr/statistiques/3319895' },
    insee_fecondite: { titre: 'INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)', url: 'https://insee.fr/fr/statistiques/8327319' },
    insee_chomage: { titre: 'INSEE, Inégalités face au chômage, enquête Emploi 2023', url: 'https://www.insee.fr/fr/statistiques/7767057' },
    insee_salaires: { titre: 'INSEE, Formations et emploi 2025, salaires selon le diplôme (2021-2023)', url: 'https://www.insee.fr/fr/statistiques/8305524' },
    depp_origine: { titre: 'DEPP, L\'état de l\'École, Le niveau d\'études selon le milieu social (2007)', url: 'https://cache.media.education.gouv.fr/file/etat19/78/9/11.Le_niveau_d_etudes_selon_le_milieu_social_129789.pdf' },
    cereq_452: { titre: 'Céreq Bref n°452 (2024), Génération 2017, diplôme selon l\'origine sociale', url: 'https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf' },
    sies_bac2008: { titre: 'SIES note n°6 (2018), bacheliers 2008, via Observatoire des inégalités', url: 'https://www.inegalites.fr/parcours-generation-milieu-social' },
    insee_homogamie: { titre: 'INSEE, France portrait social 2023, homogamie sociale', url: 'https://www.insee.fr/fr/statistiques/7666901' },
    insee_couple_age: { titre: 'INSEE Première, Vivre en couple selon l\'âge (2019)', url: 'https://www.insee.fr/fr/statistiques/6799089' },
    insee_divorces: { titre: 'INSEE Première n°1599, Divorces en 2014', url: 'https://insee.fr/fr/statistiques/2121566' },
    insee_age_mariage: { titre: 'INSEE, Âge moyen des mariés selon le sexe (2025)', url: 'https://www.insee.fr/fr/statistiques/2381500' },
    ined_rencontres: { titre: 'Bozon et Rault, Population 2012, lieux de rencontre du premier conjoint (INED)', url: 'https://www.ined.fr/fichier/s_rubrique/177/publi_pdf1_population_fr_2012.3_lieux.de_rencontre_couple.fr.pdf' },
    insee_reseau: { titre: 'INSEE, Comment recherche-t-on un emploi ? (enquête Emploi 2016)', url: 'https://insee.fr/fr/statistiques/2901587' },
    insee_patrimoine: { titre: 'INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)', url: 'https://www.insee.fr/fr/statistiques/4265758' },
    insee_mobilite: { titre: 'INSEE Première n°2006 (2024), mobilité sociale, enquêtes Emploi 2019-2020', url: 'https://www.insee.fr/fr/statistiques/8229690' },
    holt_lunstad: { titre: 'Holt-Lunstad, Smith et Layton (2010), Social relationships and mortality risk, PLoS Medicine', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2910600' },
    roberts_2007: { titre: 'Roberts et al. (2007), The Power of Personality, Perspectives on Psychological Science', url: 'https://classdat.appstate.edu/COB/MGT/VillanPD/OB%20Fall%202021/Unit%201%20-%20Inference/Personality%20Articles/The%20Power%20of%20Personality%202007.pdf' },
    insee_deces_2020: { titre: 'INSEE Première, Décès en 2020 : +9 % par rapport à 2019', url: 'https://www.insee.fr/fr/statistiques/5347349' },
    insee_recession_2009: { titre: 'INSEE, Comptes de la Nation 2009, récession sans précédent depuis l\'après-guerre', url: 'https://www.insee.fr/fr/statistiques/1281253' }
  };

  // Convertit une corrélation r en écart standardisé d (Cohen) : d = 2r / sqrt(1 - r²)
  const rToD = r => 2 * r / Math.sqrt(1 - r * r);

  const CAL = {
    SRC, rToD,

    mortalite: {
      e0: { M: 80.0, F: 85.7, src: 'insee_ev_2023' },
      mortaliteInfantile: { valeur: 0.004, src: 'insee_ev_2023' },
      // Écart d'espérance de vie entre cadres et ouvriers (années)
      ecartCadresOuvriers: { M: 5, F: 3, src: 'insee_ev_categorie' },
      // Pente de Gompertz : le risque de décès augmente d'environ 9 % par année d'âge adulte (ordre de grandeur classique en démographie)
      gompertzB: { valeur: 0.09, statut: 'hypothese', note: 'à ajuster sur les quotients de mortalité par âge de l\'INSEE' },
      // Odds ratio de survie pour les personnes bien entourées vs isolées
      isolementOR: { valeur: 1.5, src: 'holt_lunstad' },
      // Corrélations entre personnalité et mortalité (Roberts 2007) : conscienciosité .09, extraversion .07, névrosisme .05
      personnalite: { cons: -0.09, extra: -0.07, nevr: 0.05, src: 'roberts_2007' },
      // Épidémie majeure : +9 % de décès sur l'année (référence 2020)
      epidemieSurmortalite: { valeur: 0.09, src: 'insee_deces_2020' }
    },

    fecondite: {
      // Naissances pour 100 femmes par an, par groupe d'âge (2024)
      asfr: { '15-24': 1.9, '25-29': 8.8, '30-34': 11.1, '35-39': 6.7, '40-50': 1.0, src: 'insee_fecondite' },
      icf: { valeur: 1.62, src: 'insee_fecondite' },
      ageMoyenMaternite: { valeur: 31.1, src: 'insee_fecondite' }
    },

    education: {
      // Accès à l'enseignement supérieur selon l'origine
      superieur: { populaire: 0.39, ensemble: 0.53, src: 'depp_origine' },
      superieurAise: { valeur: 0.80, statut: 'hypothese', note: 'déduit : 55 % des enfants de cadres atteignent bac+5 (Céreq) ; la part ayant accédé au supérieur est forcément plus haute' },
      // Diplômés du supérieur long (bac+5)
      superieurLong: { populaire: 0.11, aisee: 0.55, src: 'cereq_452' },
      // Sans diplôme du second cycle
      sansDiplome: { populaire: 0.22, aisee: 0.09, src: 'depp_origine' }
    },

    emploi: {
      // Taux de chômage par diplôme (2023) : sans diplôme, bac (CAP-BEP 7,3 % et bac 8,8 %), supérieur
      chomage: { sansDiplome: 0.133, bac: 0.085, superieurCourt: 0.05, superieurLong: 0.04, ensemble: 0.073, src: 'insee_chomage', note: 'supérieur long : taux des cadres (3,7 %)' },
      dureeMoyenneChomageMois: { valeur: 9, statut: 'hypothese', note: 'à sourcer (DARES, durée moyenne d\'inscription)' },
      // Part des emplois trouvés grâce aux relations personnelles ou professionnelles
      viaReseau: { valeur: 0.247, src: 'insee_reseau' },
      ageRetraite: { valeur: 64, statut: 'hypothese', note: 'âge légal variable selon la génération et les réformes' }
    },

    salaires: {
      // Salaire mensuel net médian en équivalent temps plein (2021-2023)
      debut: [1300, 1410, 1550, 2000],
      ensemble: [1600, 1750, 2090, 2500],
      src: 'insee_salaires',
      note: 'niveaux du modèle : sans diplôme, bac (CAP-BEP compris), supérieur court, supérieur long'
    },

    couple: {
      homogamieSociale: { valeur: 0.385, src: 'insee_homogamie', note: 'part des couples dans le même groupe social, grille à 5 groupes' },
      partEnCouple: { F: { 20: 0.116, 35: 0.725, 40: 0.717, 60: 0.644, 70: 0.593, 80: 0.403 }, src: 'insee_couple_age' },
      divortialite: { valeur: 0.44, src: 'insee_divorces', note: '44 divorces pour 100 mariages' },
      dureeMoyenneMariageAvantDivorce: { valeur: 15, src: 'insee_divorces' },
      ageMoyenMariage: { F: 37.5, M: 39.8, src: 'insee_age_mariage' },
      // Lieux de rencontre du premier conjoint (1984-2006) : entourage (amis, études, travail, famille, domicile) ≈ 52 %
      rencontreDansEntourage: { valeur: 0.52, src: 'ined_rencontres', note: 'soirée entre amis 18 %, études 15 %, travail 10 %, famille 6 %, domicile privé 3 %' },
      // Corrélations personnalité-divorce (Roberts 2007) : névrosisme .17, conscienciosité .13
      personnaliteDivorce: { nevr: 0.17, cons: -0.13, src: 'roberts_2007' }
    },

    patrimoine: {
      gini: { valeur: 0.637, src: 'insee_patrimoine' },
      partTop10: { valeur: 0.46, src: 'insee_patrimoine' },
      medianBrut: { valeur: 163100, src: 'insee_patrimoine' },
      rendementAnnuel: { valeur: 0.024, statut: 'hypothese', note: 'à sourcer (rendement moyen du patrimoine des ménages)' }
    },

    mobilite: {
      autreGroupeQueParents: { valeur: 0.65, src: 'insee_mobilite', note: 'hommes vs père, grille à 6 groupes ; attendu plus faible avec 3 classes' }
    },

    histoire: {
      // Années de recul du PIB en France depuis 1950 : 1975, 1993, 2009, 2020, soit 4 en 75 ans
      recessionParAn: { valeur: 4 / 75, src: 'insee_recession_2009', note: 'liste des années de recul du PIB à vérifier sur les séries longues INSEE' },
      epidemieMajeureParAn: { valeur: 3 / 75, statut: 'hypothese', note: 'grippes de 1957 et 1968, Covid-19 en 2020' },
      reformeEducativeParAn: { valeur: 0.03, statut: 'hypothese' },
      mouvementValeursParAn: { valeur: 0.03, statut: 'hypothese' }
    },

    // Paramètres internes réglés par calibrate.js (ne pas modifier à la main)
    ajuste: {"gompertzA":{"M":0.00002638,"F":0.00001604},"classeMult":{"M":[1.25,1,0.799],"F":[1.14,1,0.874]},"fecondite":{"15-24":0.0993,"25-29":0.16,"30-34":0.203,"35-39":0.131,"40-50":0.0212},"rencontre":0.00479,"separation":0.00276}
  };

  root.CAL = CAL;
})(typeof window !== 'undefined' ? window : globalThis);
