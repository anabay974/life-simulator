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
    rodriguez_gompertz: { titre: 'G. Rodríguez (Princeton), ajustement de Gompertz à la table de mortalité (pente 0,0858 ; doublement en 8 ans)', url: 'https://grodri.github.io/demography/us2002gompertz' },
    insee_fqp_origine: { titre: 'INSEE, France portrait social 2018, diplômés du supérieur selon la profession du père (FQP 2014-2015)', url: 'https://insee.fr/fr/statistiques/fichier/3646143/FPORSOC18n5_F5.5.pdf' },
    francetravail_duree: { titre: 'France Travail, Durée de chômage au 3e trimestre 2023 (indicateur conjoncturel : 328 jours)', url: 'https://www.francetravail.org/files/live/sites/peorg/files/documents/Statistiques-et-analyses/S%26I/si_24.006_duree_de_chomage_au_troisieme_trimestre_2023.pdf' },
    drees_retraite: { titre: 'DREES, Les retraités et les retraites 2025, fiche 15 : âge moyen de départ (62 ans et 8 mois en 2023)', url: 'https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-07/Fiche%2015%20-%20L%27%C3%A2ge%20moyen%20de%20d%C3%A9part%20%C3%A0%20la%20retraite%20et%20son%20%C3%A9volution.pdf' },
    jorda_2019: { titre: 'Jordà et al., The Rate of Return on Everything (rendements réels 1870-2015 : actifs sûrs 1-3 %, logement et actions ≈ 7 %)', url: 'https://cepr.org/article/rate-return-everything' },
    fagereng_2020: { titre: 'Fagereng, Guiso, Malacrino, Pistaferri (2020), Heterogeneity and Persistence in Returns to Wealth, Econometrica (500 points de base entre 10e et 90e centile)', url: 'https://www.nber.org/papers/w22822' },
    bonnet_2022: { titre: 'Bonnet, Thuilliez, d\'Albis (2022), mortalité grippale en France depuis 1950 (pics de 1957 et 1969), Demographic Research', url: 'https://www.demographic-research.org/volumes/vol47/19' },
    insee_pib_2020: { titre: 'INSEE, Évolution du PIB, données annuelles (2020 : -7,9 %)', url: 'https://www.insee.fr/fr/statistiques/2830613' },
    evs_cnrs: { titre: 'CNRS Le journal (2019), enquête European Values Study 1981-2018 : indice de libéralisme des mœurs de 4,3 à 6,4 sur 10', url: 'https://news.cnrs.fr/node/1465' },
    sp_succession: { titre: 'Service-public.fr, droits de succession selon le lien avec le défunt (abattement de 100 000 € par enfant, barème de 5 % à 45 %)', url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F35794' },
    ipp_ifi: { titre: 'Institut des politiques publiques, barème de l\'impôt sur la fortune immobilière depuis 2018', url: 'https://baremes.ipp.eu/parameters/taxation-du-capital/taxation_capital.impot_fortune_immobiliere_ifi_partir_2018.bareme/table/' },
    bercy_pfu: { titre: 'economie.gouv.fr, prélèvement forfaitaire unique (31,4 % depuis 2026)', url: 'https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mes-autres-impots-et-taxes/comment-fonctionne-le-prelevement-forfaitaire-unique-pfu' },
    chauvin_muellbauer: { titre: 'Chauvin et Muellbauer (2018), Consommation des ménages et effets de richesse en France, Économie et Statistique n°500-502', url: 'https://www.insee.fr/fr/statistiques/fichier/3622027/500-501-502_Chauvin-Muellbauer_FR.pdf' },
    insee_composition: { titre: 'INSEE, Composition du patrimoine brut par décile (enquête Histoire de vie et Patrimoine, début 2021)', url: 'https://www.insee.fr/fr/statistiques/5213910' },
    sp_livret_a: { titre: 'Service-public.fr, Livret A : taux de 1,7 %, plafond de 22 950 €, intérêts exonérés d\'impôt et de prélèvements sociaux', url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F2365' },
    jorda_nber: { titre: 'Jordà et al. (2019), The Rate of Return on Everything, 1870-2015, document NBER w24112 (rendements réels moyens : logement 7,06 %, actions 6,88 %, obligations 2,53 %, bons du Trésor 1,03 % ; plus-values immobilières réelles ≈ 1 % par an)', url: 'https://www.nber.org/papers/w24112.pdf' },
    sdes_proprietaires: { titre: 'SDES, Chiffres clés du logement : 57,7 % des ménages propriétaires de leur résidence principale (2021)', url: 'https://www.statistiques.developpement-durable.gouv.fr/edition-numerique/chiffres-cles-du-logement/7-proprietaires-occupants.php' },
    bdf_panorama: { titre: 'Banque de France, Panorama des prêts à l\'habitat des ménages (octobre 2026) : taux moyen 3,37 %, durée moyenne 22 ans et 8 mois, emprunt moyen ≈ 200 000 €, apport moyen ≈ 40 000 €', url: 'https://www.banque-france.fr/system/files/2026-12/Panorama_prets_immobiliers_menages_octobre_2026.pdf' },
    hcsf: { titre: 'Haut Conseil de stabilité financière, norme contraignante depuis le 1er janvier 2022 : taux d\'effort maximal de 35 % (assurance comprise), durée maximale de 25 ans', url: 'https://www.lafinancepourtous.com/2021/09/15/credit-immobilier-des-regles-plus-contraignantes/' },
    sdes_taux_effort: { titre: 'SDES, Le poids des dépenses de logement dans le revenu des locataires en 2020 (taux d\'effort net : 26,5 % parc privé, 23,1 % parc social)', url: 'https://www.statistiques.developpement-durable.gouv.fr/le-poids-des-depenses-de-logement-dans-le-revenu-des-locataires-en-2020?list-actu=true' },
    insee_statut_occupation: { titre: 'INSEE, Propriétaires – Locataires (2019) : 37,7 % propriétaires sans emprunt, 20,0 % accédants, 22,9 % locataires du privé, 17,0 % du parc social', url: 'https://www.insee.fr/fr/statistiques/4277733' },
    pap_notaire: { titre: 'PAP, Les frais de notaire dans l\'ancien : 7 à 8 % du prix de vente', url: 'https://www.pap.fr/acheteur/frais-notaire/les-frais-de-notaire/a1307' },
    insee_epargne_quintile: { titre: 'INSEE Première n°1815 (2020), Plus d\'épargne chez les plus aisés : taux d\'épargne 2,7 % pour les 20 % les plus modestes, 28,4 % pour les 20 % les plus aisés, 15,9 % en moyenne (2017)', url: 'https://www.insee.fr/fr/statistiques/fichier/version-html/4764600/ip1815.pdf' },
    insee_uc: { titre: 'INSEE, Unité de consommation (échelle de l\'OCDE modifiée : 1 ; 0,5 par personne de 14 ans ou plus ; 0,3 par enfant)', url: 'https://www.insee.fr/fr/metadonnees/definition/c1802' },
    ined_desir_enfant: { titre: 'INED, enquête ERFI 2 (2024), nombre d\'enfants souhaités à 18-49 ans : 0 pour 12 %, 1 pour 18 %, 2 pour 46 %, 3 ou plus pour 23 %', url: 'https://www.ined.fr/sites/default/files/inline-files/-ined-2602-fiche-01.pdf' },
    alderotti_2021: { titre: 'Alderotti, Vignoli, Baccini, Matysiak (2021), Employment Instability and Fertility in Europe: A Meta-Analysis, Demography (chômage : rapport de chances 1,08 pour les femmes, 0,91 pour les hommes)', url: 'https://flore.unifi.it/bitstream/2158/1215460/5/Alderotti%20et%20al%202021.pdf' },
    balbo_barban_2014: { titre: 'Balbo et Barban (2014), Does Fertility Behavior Spread among Friends?, American Sociological Review (effet probit 0,137, maximal 1 à 3 ans après la naissance chez l\'ami·e)', url: 'https://www.asanet.org/wp-content/uploads/savvy/journals/ASR/Jun14ASRFeature.pdf' },
    eliason_2012: { titre: 'Eliason (2012), Lost jobs, broken marriages, Journal of Population Economics (fermetures d\'usines : risque de divorce × 1,22 après la perte d\'emploi de l\'épouse, × 1,09 après celle du mari, jusqu\'à 13 ans)', url: 'https://www.iser.essex.ac.uk/wp-content/uploads/files/working-papers/iser/2004-21.pdf' },
    moretti_2010: { titre: 'Moretti (2010), Local Multipliers, American Economic Review (chaque emploi industriel crée 1,6 emploi dans les services locaux de la même ville)', url: 'https://eml.berkeley.edu/~moretti/multipliers.pdf' },
    mcfadden_1974: { titre: 'McFadden (1974), Conditional logit analysis of qualitative choice behavior (modèle de choix à utilité aléatoire)', url: 'https://bibbase.org/network/publication/mcfadden-conditionallogitanalysisofqualitativechoicebehavior-1974' },
    ghcn_nantes: { titre: 'NOAA, GHCN-Daily, relevés quotidiens de Nantes-Bouguenais 1945-2026 (7 canicules de 2006 à 2026 selon les seuils de Loire-Atlantique)', url: 'https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/FRM00007222.csv' },
    masselot_2023: { titre: 'Masselot et al. (2023), Lancet Planetary Health, mortalité due au froid et à la chaleur dans 854 villes d\'Europe (France : 5,96 % des décès pour le froid)', url: 'https://researchonline.lshtm.ac.uk/id/eprint/4669282/7/Masselot-etal-2023-Excess-mortality-attributed-to-heat.pdf' },
    spf_chaleur_2024: { titre: 'Vie publique d\'après Santé publique France, été 2024 (34 000 décès dus à la chaleur en 8 étés, dont 9 700 pendant les canicules)', url: 'https://www.vie-publique.fr/en-bref/297779-ete-2024-la-chaleur-provoque-plus-de-3-700-deces' },
    spf_chaleur_2022: { titre: 'Santé.fr d\'après Santé publique France, décès dus à la chaleur 2014-2022 (les deux tiers ont 75 ans ou plus)', url: 'https://www.sante.fr/node/7024633' },
    codes06_2022: { titre: 'CODES 06 d\'après Santé publique France, bilan canicule 2022 (surmortalité de 16,7 % pendant les canicules, 17 000 passages aux urgences)', url: 'https://www.codes06.org/actualites/actualites-a-la-une/bilan-canicule-et-sante--un-ete-marque-par-des-phenomenes-climatiques-multiples-et-un-impact-sanitaire-important' },
    inserm_2003: { titre: 'Hémon et Jougla (INSERM), surmortalité de la canicule d\'août 2003 par âge et sexe', url: 'https://www.inserm.fr/wp-content/uploads/2017-11/inserm-rapportthematique-surmortalitecaniculeaout2003-rapportfinal.pdf' },
    bouchama_2007: { titre: 'Bouchama et al. (2007), Archives of Internal Medicine, facteurs de risque de décès pendant les vagues de chaleur (méta-analyse)', url: 'https://pubmed.ncbi.nlm.nih.gov/17698676/' },
    insee_deces_hiver: { titre: 'INSEE Focus n°209, Depuis plus d\'un siècle, les décès sont les plus nombreux en hiver (2010-2019 : janvier +14,6 %, août -9,3 %)', url: 'https://www.insee.fr/fr/statistiques/4804802' },
    demontigny_2012: { titre: 'De Montigny, Ling et Zacharias, effet de la météo sur la marche en ville', url: 'https://www.mcgill.ca/channels/news/walk-or-not-walk-question-175296' },
    injep_sport_2024: { titre: 'CREDOC et INJEP, Baromètre national des pratiques sportives 2024 (58 % de pratique régulière ; par âge, sexe, diplôme)', url: 'https://www.credoc.fr/download/pdf/Sou/Sou2025-5022.pdf' },
    arem_2015: { titre: 'Arem et al. (2015), JAMA Internal Medicine, activité physique de loisir et mortalité, 661 137 adultes', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4451435' },
    rhodes_2006: { titre: 'Rhodes et Smith (2006), personnalité et activité physique, méta-analyse', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2577457' },
    aral_2017: { titre: 'Aral et Nicolaides (2017), Nature Communications, contagion de l\'exercice physique entre amis', url: 'https://www.nature.com/articles/ncomms14753' },
    deps_2018: { titre: 'Ministère de la Culture, Cinquante ans de pratiques culturelles en France (2018 : 44 % vont au musée, à une exposition ou dans un monument)', url: 'https://www.culture.gouv.fr/Media/medias-creation-rapide/CE-2020-2_Cinquante-ans-de-pratiques-culturelles-en-France.pdf' },
    deps_fiche: { titre: 'Ministère de la Culture, chiffres clés 2022, pratiques culturelles (visites 3,8 fois plus fréquentes chez les diplômés du supérieur)', url: 'https://www.culture.gouv.fr/Media/medias-creation-rapide/Chiffres-cles-2022_DEPS_Pratiques-culturelles_Fiche.pdf' },
    fancourt_2019: { titre: 'Fancourt et Steptoe (2019), BMJ, sorties culturelles et mortalité, 14 ans de suivi', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7190042' },
    insee_trajets: { titre: 'INSEE Première n°1835, aller travailler à vélo, à pied ou en voiture (trajets de 5 km ou moins)', url: 'https://www.insee.fr/fr/statistiques/5013868' },
    celis_2017: { titre: 'Celis-Morales et al. (2017), BMJ, aller au travail à vélo et mortalité (-41 %), université de Glasgow', url: 'https://www.gla.ac.uk/news/archiveofnews/2017/may/headline_522765_en.html' },
    kraus_koch_2021: { titre: 'Kraus et Koch (2021), pistes cyclables provisoires et pratique du vélo dans les villes d\'Europe', url: 'https://arxiv.org/abs/2008.05883' },
    insee_environnement: { titre: 'INSEE Première n°2113 (2026), préoccupation et pratiques environnementales', url: 'https://www.insee.fr/fr/statistiques/fichier/9013289/IP2113.pdf' },
    soutter_2020: { titre: 'Soutter, Bates et Mõttus (2020), personnalité et écologie, méta-analyse (résumé de la British Psychological Society)', url: 'https://bps.org.uk/research-digest/here-are-personality-traits-most-strongly-associated-being-environmentally' },
    insee_empreinte: { titre: 'Vie publique d\'après l\'INSEE, empreinte carbone des ménages selon leur niveau de vie (rapport de 1 à 3,8)', url: 'https://www.vie-publique.fr/en-bref/291764-consommation-et-empreinte-carbone-des-differences-selon-les-menages' },
    barometre_numerique: { titre: 'Baromètre du numérique 2026 (CREDOC, Arcep), usage de l\'IA en 2025 par âge', url: 'https://www.vie-publique.fr/files/rapport/pdf/301998.pdf' },
    humlum_2025: { titre: 'Humlum et Vestergaard (2025), Large Language Models, Small Labor Market Effects', url: 'https://bfi.uchicago.edu/working-papers/large-language-models-small-labor-market-effects' },
    senat_sciences: { titre: 'Sénat (2025), féminiser les sciences (13 % des diplômées et 40 % des diplômés en sciences et technologie)', url: 'https://www.senat.fr/rap/r25-009-1/r25-009-15.html' },
    sies_masters: { titre: 'SIES, insertion des diplômés de master 2018, salaire net médian par domaine', url: 'https://www.enseignementsup-recherche.gouv.fr/sites/default/files/2021-12/nf-sies-2021-29-15589.pdf' },
    insee_residence_1an: { titre: 'INSEE, lieu de résidence un an auparavant selon l\'âge, recensement 2023', url: 'https://www.insee.fr/fr/statistiques/5431018' },
    insee_regions: { titre: 'INSEE Première n°1540, déménager pour une autre région (3 arrivants sur 10 connaissent déjà la région)', url: 'https://www.insee.fr/fr/statistiques/fichier/1288041/ip1540.pdf' },
    beine_2009: { titre: 'Beine, Docquier et Özden (2009), Diasporas (10 % de compatriotes en plus déjà installés, environ 7 % d\'arrivées en plus)', url: 'https://www.ifo.de/DocDL/cesifo1_wp2607.pdf' },
    insee_fecondite_immigrees: { titre: 'INSEE Première n°1939 (2023), 2,35 enfants par femme immigrée, 1,90 pour les descendantes, 1,86 pour les autres', url: 'https://www.insee.fr/fr/statistiques/6801884' },
    jedwab_2019: { titre: 'Jedwab, Johnson et Koyama, la peste noire et les villes : retour à la population d\'avant en un à deux siècles, grâce aux migrations', url: 'https://cepr.org/voxeu/columns/pandemics-places-and-populations-evidence-black-death' },
    villes_histoire: { titre: 'Encyclopedia of Population, histoire démographique des villes : Londres et Paris vivaient des arrivées, avec plus de décès que de naissances', url: 'https://www.encyclopedia.com/social-sciences/encyclopedias-almanacs-transcripts-and-maps/cities-demographic-history' },
    insee_recession_2009: { titre: 'INSEE Première n°1294, Comptes de la Nation 2009 (reculs du PIB : 1975 -1,0 %, 1993 -0,9 %, 2009 -2,6 %)', url: 'https://www.insee.fr/fr/statistiques/1281253' }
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
      gompertzB: { valeur: 0.0858, src: 'rodriguez_gompertz', note: 'estimée sur une table américaine ; à réestimer sur les quotients INSEE par âge' },
      // Odds ratio de survie pour les personnes bien entourées vs isolées
      isolementOR: { valeur: 1.5, src: 'holt_lunstad' },
      // Corrélations entre personnalité et mortalité (Roberts 2007) : conscienciosité .09, extraversion .07, névrosisme .05
      personnalite: { cons: -0.09, extra: -0.07, nevr: 0.05, src: 'roberts_2007' },
      // Épidémie majeure : +9 % de décès sur l'année (référence 2020)
      epidemieSurmortalite: { valeur: 0.09, src: 'insee_deces_2020' }
    },

    // Météo : effets du temps qu'il fait sur la santé et les rencontres. Le temps lui-même est tiré au sort par meteo.js.
    meteo: {
      // Température moyenne du jour où le risque de décès est le plus bas : 90e centile (Nantes, 2006-2026) ; froid extrême : 1er centile
      tempIdeale: { valeur: 20.7, src: 'masselot_2023', src2: 'ghcn_nantes' },
      tempFroidExtreme: { valeur: -0.2, src: 'ghcn_nantes' },
      canicules: { parAn: 7 / 21, src: 'ghcn_nantes', note: '7 épisodes en 21 ans, dont 4 en 2026 (3 en 30 ans sur 1991-2020) ; moyenne gardée constante, sans réchauffement futur' },
      // Part de tous les décès due au froid, aux chaleurs hors canicule ; surmortalité pendant les jours de canicule
      partFroid: { valeur: 0.0596, src: 'masselot_2023' },
      partChaleurHorsCanicule: { valeur: (34000 - 9700) / 8 / 640000, src: 'spf_chaleur_2024', note: '34 000 décès en 8 étés, moins les 9 700 des canicules, pour environ 640 000 décès par an' },
      surmortaliteCanicule: { valeur: 0.167, src: 'codes06_2022' },
      janvier: { valeur: 0.146, aout: -0.093, src: 'insee_deces_hiver', note: 'le froid n\'en explique qu\'une partie ; le reste (grippe et autres virus) suit une courbe saisonnière' },
      // Excès de risque selon l'âge, rapporté à celui de 85 ans : [âge, froid, chaleur]
      parAge: { points: [[45, 0.2, 0.3], [65, 0.21 / 0.36, 0.21 / 0.27], [85, 1, 1]], src: 'masselot_2023', note: 'valeurs à 45 ans : hypothèse, l\'étude dit seulement que la courbe y est bien plus plate' },
      // Excès de décès pendant la canicule d'août 2003 : [âge du début de la tranche, hommes, femmes]
      caniculeParAge: { points: [[0, 0.12, 0], [35, 0.27, 0.01], [45, 0.29, 0.23], [55, 0.21, 0.35], [65, 0.31, 0.49], [75, 0.45, 0.68], [85, 0.59, 0.94], [95, 0.85, 1.03]], src: 'inserm_2003' },
      // Pendant une canicule, l'excès de risque est multiplié par 2,5 sans proches et par 2,48 en mauvaise santé
      caniculeIsole: { valeur: 1 / 0.40, src: 'bouchama_2007' },
      caniculeMalade: { valeur: 2.48, seuilSante: 0.4, src: 'bouchama_2007', note: 'rapport de chances des maladies cardiovasculaires, appliqué sous 0,4 de santé' },
      // Passages aux urgences pour coup de chaleur ou déshydratation : 17 000 en 2022 pour environ 7 000 décès, dont 51 % à 75 ans et plus
      urgences: { parDeces: 17000 / 7000, part75: 0.51, src: 'codes06_2022', src2: 'spf_chaleur_2022' },
      // Sorties dans le quartier : -32 % les jours de pluie ou de neige, +14 % par tranche de 5 °C
      sorties: { pluie: 0.68, par5deg: 1.14, src: 'demontigny_2012' }
    },

    // Sport, loisirs, écologie, sciences et technologie : habitudes que chacun choisit et réexamine de temps en temps
    habitudes: {
      reexamen: { valeur: 5, statut: 'hypothese', note: 'chaque habitude est reconsidérée en moyenne tous les 5 ans' },
      sport: {
        taux: { valeur: 0.58, src: 'injep_sport_2024' },
        parAge: { '18-24': 0.72, '25-39': 0.63, '40+': 0.55, src: 'injep_sport_2024' }, femmes: 0.56, hommes: 0.60, avantBac: 0.48, bacEtPlus: 0.68, src: 'injep_sport_2024',
        personnalite: { extra: 0.23, cons: 0.20, nevr: -0.11, src: 'rhodes_2006' },
        mortalite: { valeur: 0.80, src: 'arem_2015', note: 'risque relatif du premier niveau d\'activité (moins de 7,5 MET-h par semaine) : choix prudent' },
        club: { valeur: 0.26, src: 'injep_sport_2024' }
      },
      // Part de l'activité des proches qui se transmet : 3 km de plus pour 10 km courus par les amis
      influenceProches: { valeur: 0.3, src: 'aral_2017', note: 'mesurée sur la course à pied ; étendue aux autres habitudes par hypothèse' },
      culture: {
        taux: { valeur: 0.44, src: 'deps_2018' },
        rapportDiplome: { valeur: 3.8, src: 'deps_fiche' },
        curiosite: { valeur: 0.3, statut: 'hypothese', note: 'corrélation entre curiosité et sorties culturelles' },
        mortalite: { valeur: 0.86, src: 'fancourt_2019', note: 'risque relatif des sorties peu fréquentes (une ou deux fois par an) : choix prudent' }
      },
      rencontres: { valeur: 0.5, statut: 'hypothese', note: 'part des rencontres hors travail faites au club ou en sortie, pour ceux qui en ont' },
      trajet: {
        parts: { marche: 0.177, velo: 0.050, voiture: 0.603, bus: 0.147 }, src: 'insee_trajets',
        cadres: { marche: 0.176, velo: 0.083, voiture: 0.493, bus: 0.221 }, ouvriers: { marche: 0.142, velo: 0.051, voiture: 0.658, bus: 0.113 },
        femmes: { marche: 0.198, velo: 0.039, voiture: 0.582, bus: 0.172 }, hommes: { marche: 0.154, velo: 0.063, voiture: 0.627, bus: 0.120 },
        marcheParKm: { valeur: -0.78, src: 'insee_trajets', note: 'déduit des parts jusqu\'à 2 km et de 2 à 5 km' },
        kmParCarte: { valeur: 4, statut: 'hypothese', note: 'largeur de la ville en kilomètres' },
        mortaliteVelo: { valeur: 0.59, src: 'celis_2017' },
        parCran: { valeur: 0.006 * 11.5, src: 'kraus_koch_2021', note: '+0,6 % de vélo par km de piste, 11,5 km par ville en moyenne' }
      },
      ecologie: {
        curiosite: { valeur: 0.2, statut: 'hypothese', note: 'lien établi (Soutter 2020, curiosité au premier rang), valeur approchée' },
        diplome: { sup: 0.18, peu: 0.05, src: 'insee_environnement' }, age: { jeunes: 0.12, vieux: 0.06, src: 'insee_environnement' },
        trajet: { valeur: 0.3, statut: 'hypothese', note: 'poids de l\'intérêt pour l\'écologie dans le choix de se passer de voiture' },
        vote: { ecologie: 1, cycliste: 0.7, voiture: -0.5, statut: 'hypothese', note: 'poids des raisons de voter pour des aménagements cyclables' },
        empreinte: { moyenne: 9.2, rapport: 3.8, src: 'insee_empreinte' }
      },
      sciences: { femmes: 0.13, hommes: 0.40, src: 'senat_sciences', curiosite: { valeur: 0.3, statut: 'hypothese', note: 'poids de la curiosité dans le choix d\'une filière scientifique' },
        parent: { valeur: 0.5, statut: 'hypothese', note: 'un parent scientifique augmente la note de la filière' },
        salaire: { sciences: 2160, autres: 1980, src: 'sies_masters', note: 'autres : moyenne des trois autres domaines (2 200, 1 800 et 1 750 €), pondérée par hypothèse à 45, 40 et 15 %' } },
      ia: { parAge: { points: [[18, 0.85], [25, 0.73], [40, 0.48], [60, 0.33], [70, 0.15]], src: 'barometre_numerique' }, superieur: { valeur: 0.65, src: 'barometre_numerique' }, ensemble: { valeur: 0.48, src: 'barometre_numerique' },
        salaire: { valeur: 0, src: 'humlum_2025', note: 'aucun effet sur le salaire ni les heures dans l\'étude' },
        generation: { valeur: 1, statut: 'hypothese', note: 'l\'usage suit l\'année de naissance : les générations gardent leur aisance en vieillissant' } }
    },

    // Migrations : départs, arrivées et retours. Sans elles, une ville à 1,6 enfant par femme s'éteint en quatre ou cinq siècles.
    migrations: {
      // Part des habitants qui quittent le département en un an, par âge (autre département, autre région ou étranger)
      departParAn: { points: [[0, 0.025], [15, 0.0643], [25, 0.0608], [40, 0.0204], [55, 0.0157], [65, 0.0113], [80, 0.0095]], src: 'insee_residence_1an' },
      // Âge des arrivants adultes : [âge minimum, âge maximum, effectifs de ceux qui ont changé de département]
      agesArrivants: { points: [[18, 25, 525793], [25, 40, 735641], [40, 55, 266347], [55, 65, 137762], [65, 80, 120887], [80, 90, 43156]], src: 'insee_residence_1an' },
      // Les arrivées augmentent moins vite que la population déjà là : une ville qui se vide attire plus, par habitant, qu'une ville pleine
      reseau: { valeur: 0.7, src: 'beine_2009', note: 'élasticité mesurée entre pays selon la taille de la diaspora ; appliquée à la population de la ville par hypothèse' },
      tailleHabituelle: { valeur: 1, statut: 'hypothese', note: 'à long terme (an 60 à 300), la ville garde en moyenne sa population de fondation' },
      retours: { valeur: 0.3, src: 'insee_regions', note: 'part des arrivants qui connaissaient déjà la ville : anciens habitants, s\'il y en a' },
      etranger: { valeur: 0.2, statut: 'hypothese', note: 'part des ménages arrivants venus de l\'étranger' },
      feconditeImmigrees: { valeur: 2.35 / 1.86, src: 'insee_fecondite_immigrees', note: 'appliquée à la première génération seulement ; les descendantes rejoignent la moyenne (1,90)' },
      raisons: { chomage: 0.8, seul: 0.4, proches: -0.4, proprietaire: -0.8, conjoncture: 6, bienEtre: 2, statut: 'hypothese', note: 'poids des raisons de partir ou de venir ; le sens est établi, pas la valeur' },
      pionniers: { valeur: 0.5, statut: 'hypothese', note: 'ménages par an attirés par les logements vides, même dans une ville déserte' }
    },

    fecondite: {
      // Naissances pour 100 femmes par an, par groupe d'âge (2024)
      asfr: { '15-24': 1.9, '25-29': 8.8, '30-34': 11.1, '35-39': 6.7, '40-50': 1.0, src: 'insee_fecondite' },
      icf: { valeur: 1.62, src: 'insee_fecondite' },
      ageMoyenMaternite: { valeur: 31.1, src: 'insee_fecondite' },
      // Décision d'avoir un enfant : chaque partenaire a un nombre d'enfants souhaité
      enfantsSouhaites: { parts: [0.12, 0.18, 0.46, 0.17, 0.06], src: 'ined_desir_enfant', note: '3 ou plus (23 %) réparti en 3 (17 %) et 4 (6 %) : hypothèse' },
      liensValeursSouhait: { valeur: 0.5, statut: 'hypothese', note: 'corrélation entre valeurs traditionnelles et nombre d\'enfants souhaité ; le sens est établi, pas la valeur' },
      auDelaDuSouhait: { valeur: 0.15, statut: 'hypothese', note: 'quand le couple a déjà les enfants souhaités, les naissances (non prévues) tombent à 15 % du rythme habituel' },
      chomage: { F: 1.08, M: 0.91, src: 'alderotti_2021' },
      amisParents: { probit: 0.137, deMois: 12, aMois: 36, src: 'balbo_barban_2014', note: 'coefficient probit converti en logit (× 1,6)' }
    },

    education: {
      // Accès à l'enseignement supérieur selon l'origine
      superieur: { populaire: 0.39, ensemble: 0.53, src: 'depp_origine' },
      // 65,4 % de diplômés du supérieur quand le père est cadre ou profession intermédiaire (FQP).
      // Séparé ici en 61 % (moyenne) et 80 % (aisée) pour respecter cette moyenne pondérée et les 55 % de bac+5 des enfants de cadres (Céreq).
      superieurCadresEtInter: { valeur: 0.654, src: 'insee_fqp_origine' },
      superieurMoyenne: { valeur: 0.61, src: 'insee_fqp_origine', note: 'répartition déduite de la moyenne FQP' },
      superieurAise: { valeur: 0.80, src: 'cereq_452', note: 'répartition déduite : au moins 55 % (bac+5) et cohérente avec la moyenne FQP' },
      // Diplômés du supérieur long (bac+5)
      superieurLong: { populaire: 0.11, aisee: 0.55, src: 'cereq_452' },
      // Sans diplôme du second cycle
      sansDiplome: { populaire: 0.22, aisee: 0.09, src: 'depp_origine' }
    },

    emploi: {
      // Taux de chômage par diplôme (2023) : sans diplôme, bac (CAP-BEP 7,3 % et bac 8,8 %), supérieur
      chomage: { sansDiplome: 0.133, bac: 0.085, superieurCourt: 0.05, superieurLong: 0.04, ensemble: 0.073, src: 'insee_chomage', note: 'supérieur long : taux des cadres (3,7 %)' },
      dureeMoyenneChomageMois: { valeur: 328 / 30.4, src: 'francetravail_duree' },
      // Part des emplois trouvés grâce aux relations personnelles ou professionnelles
      viaReseau: { valeur: 0.247, src: 'insee_reseau' },
      ageRetraite: { valeur: 62 + 8 / 12, src: 'drees_retraite' }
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
      personnaliteDivorce: { nevr: 0.17, cons: -0.13, src: 'roberts_2007' },
      perteEmploiDivorce: { F: 1.22, M: 1.09, ans: 13, src: 'eliason_2012' }
    },

    patrimoine: {
      gini: { valeur: 0.637, src: 'insee_patrimoine' },
      partTop10: { valeur: 0.46, src: 'insee_patrimoine' },
      medianBrut: { valeur: 163100, src: 'insee_patrimoine' },
      // Composition du patrimoine selon son niveau : [patrimoine brut moyen, part financière, part immobilière, part professionnelle].
      // Parts de l'INSEE par tranche de décile, recalculées sans le patrimoine « résiduel » (voitures, meubles), que le modèle n'a pas.
      composition: {
        points: [[1900, 0.994, 0, 0.006], [8300, 0.923, 0.003, 0.074], [21500, 0.897, 0.060, 0.043], [64300, 0.558, 0.401, 0.040], [142100, 0.222, 0.745, 0.033], [211500, 0.157, 0.825, 0.017], [285900, 0.160, 0.822, 0.018], [383300, 0.177, 0.794, 0.028], [559800, 0.214, 0.734, 0.052], [1487700, 0.242, 0.559, 0.199]],
        src: 'insee_composition'
      },
      // Rendements réels annuels par type de bien
      actifs: {
        epargne: { reel: 0.0103, plafond: 22950, exonere: true, src: 'jorda_nber', src2: 'sp_livret_a', note: 'rendement réel des bons du Trésor ; intérêts exonérés comme ceux du Livret A' },
        immobilier: { plusValue: 0.01, src: 'jorda_nber', note: 'le loyer évité par le propriétaire (le reste des 7 % du logement) est consommé, il ne s\'accumule pas ; plus-value de la résidence principale non imposée' },
        placements: { reel: (0.0253 + 0.0688) / 2, src: 'jorda_nber', note: 'moitié obligations, moitié actions : la répartition est une hypothèse' },
        professionnel: { reel: 0.0688, src: 'jorda_nber', note: 'rendement des actions' }
      },
      // Talent d'investisseur : écart durable de rendement propre à chacun (effet fixe individuel), en partie transmis aux enfants
      talentRendement: { ecartType: 0.05 * 0.086 / 0.221, transmission: 0.10, src: 'fagereng_2020', note: 'écart-type des effets fixes individuels ≈ 5 points, ramené à ≈ 2 points en pondérant par le patrimoine (écart-type des rendements 8,6 % pondéré contre 22,1 % non pondéré, même étude) ; pente rang-rang parents-enfants 0,10 pour la composante durable ; appliqué aux placements et biens professionnels' },
      // Fiscalité du patrimoine
      impotRevenusCapital: { valeur: 0.314, src: 'bercy_pfu', note: 'appliqué aux placements et au patrimoine professionnel ; l\'épargne réglementée est exonérée' },
      ifi: { seuil: 1300000, tranches: [[800000, 0.005], [1300000, 0.007], [2570000, 0.01], [5000000, 0.0125], [10000000, 0.015]], src: 'ipp_ifi', note: 'appliqué au seul patrimoine immobilier' },
      succession: { abattementEnfant: 100000, tranches: [[0, 0.05], [8072, 0.10], [12109, 0.15], [15932, 0.20], [552324, 0.30], [902838, 0.40], [1805677, 0.45]], conjointExonere: true, src: 'sp_succession' },
      // Dépense prélevée chaque année sur le patrimoine (effet richesse) :
      // 14 centimes par euro d'actifs liquides, 2,2 centimes par euro d'actifs financiers illiquides, 1,3 centime par euro d'immobilier
      consommation: { liquide: 0.14, illiquide: 0.022, immobilier: 0.013, src: 'chauvin_muellbauer' }
    },

    budget: {
      // Part du revenu épargnée selon le niveau de vie du ménage ; le reste est consommé (logement compris)
      tauxEpargne: { premierQuintile: 0.027, dernierQuintile: 0.284, moyenne: 0.159, src: 'insee_epargne_quintile', note: 'interpolation linéaire entre le 1er et le 5e quintile (moyenne obtenue 15,6 %)' },
      uniteConsommation: { adulte: 0.5, enfant: 0.3, ageEnfant: 14, src: 'insee_uc' }
    },
    logement: {
      // Locataires : loyer et charges, nets des aides, en part du revenu ; la classe populaire est logée dans le parc social
      tauxEffortLocataire: { prive: 0.265, social: 0.231, src: 'sdes_taux_effort' },
      // Crédit immobilier aux conditions actuelles et sous la norme du HCSF
      credit: { taux: 0.0337, dureeMois: 272, src: 'bdf_panorama', note: 'taux nominal appliqué dans un modèle en euros constants : simplification' },
      tauxEffortMax: { valeur: 0.35, dureeMaxAns: 25, src: 'hcsf' },
      prixMoyen: { valeur: 240000, src: 'bdf_panorama', note: 'emprunt moyen ≈ 200 000 € + apport moyen ≈ 40 000 €' },
      fraisNotaire: { valeur: 0.075, src: 'pap_notaire', note: 'doivent être couverts par l\'apport' },
      partProprietaires: { valeur: 0.577, src: 'sdes_proprietaires' },
      partAccedantsParmiProprietaires: { valeur: 0.20 / 0.577, src: 'insee_statut_occupation' }
    },
    mobilite: {
      autreGroupeQueParents: { valeur: 0.65, src: 'insee_mobilite', note: 'hommes vs père, grille à 6 groupes ; attendu plus faible avec 3 classes' }
    },

    histoire: {
      // Années de recul du PIB en France depuis 1950 : 1975, 1993, 2009, 2020, soit 4 en 75 ans
      // Années de recul du PIB depuis 1950 : 1975, 1993, 2009 (INSEE n°1294) et 2020 (INSEE PIB), soit 4 en 75 ans
      recessionParAn: { valeur: 4 / 75, src: 'insee_recession_2009', src2: 'insee_pib_2020' },
      // Épidémies majeures depuis 1950 : grippes de 1957 et 1969 (Bonnet et al. 2022), Covid-19 en 2020 (INSEE)
      epidemieMajeureParAn: { valeur: 3 / 75, src: 'bonnet_2022', src2: 'insee_deces_2020' },
      recessionProfondeur: { valeur: 0.45, statut: 'hypothese', note: 'baisse de la demande adressée aux entreprises qui vendent hors de la ville pendant une récession nationale' }
    },
    // Économie locale : les entreprises qui vendent hors de la ville suivent la conjoncture nationale ;
    // commerces et services suivent les dépenses des habitants (multiplicateur local)
    economie: {
      multiplicateurLocal: { valeur: 1.6, src: 'moretti_2010', note: 'cible de contrôle ; dans le modèle, il découle des dépenses des habitants' },
      ajustementEmploi: { valeur: 0.1, statut: 'hypothese', note: 'part des sureffectifs licenciée chaque mois quand la demande d\'un secteur baisse' }
    },
    // Décisions : chaque option reçoit une note (somme de raisons), le choix garde une part de hasard (logit, McFadden 1974)
    decisions: {
      modele: { src: 'mcfadden_1974' },
      offresEmploi: { valeur: 3, statut: 'hypothese', note: 'nombre maximal d\'offres comparées par un chômeur qui en reçoit' },
      poidsSalaire: { valeur: 4, statut: 'hypothese', note: 'note par unité de log-salaire dans le choix d\'une offre' },
      poidsReseau: { valeur: 1.5, statut: 'hypothese', note: 'bonus d\'une offre là où travaille un proche' },
      achatPoidsFinancier: { valeur: 10, statut: 'hypothese', note: 'note par part du revenu économisée en achetant plutôt qu\'en louant' },
      achatFamille: { valeur: 0.7, statut: 'hypothese', note: 'bonus d\'achat pour un couple avec enfants' },
      dureeDetentionAns: { valeur: 10, statut: 'hypothese', note: 'durée de détention sur laquelle l\'acheteur étale les frais de notaire' },
      electionTousLesAns: { valeur: 5, note: 'rythme des élections nationales (présidentielle, législatives)' },
      vote: { valeurs: 2, enfants: 0.5, impots: -0.6, diplome: 0.3, statut: 'hypothese', note: 'poids des raisons de voter pour plus de bourses d\'études' },
      effetBourses: { valeur: 0.15, statut: 'hypothese', note: 'hausse de la note des études supérieures quand une majorité vote les bourses' }
    },

    valeurs: {
      // Indice de libéralisme des mœurs (EVS) : 4,3 en 1981, 6,4 en 2018 sur une échelle de 1 à 10.
      // Dans le modèle, traditionalisme = 1 - (indice - 1) / 9 : 0,63 en 1981, 0,40 en 2018.
      tradActuel: { valeur: 0.40, src: 'evs_cnrs' },
      tendanceAnnuelle: { valeur: -(6.4 - 4.3) / 9 / 37, src: 'evs_cnrs', note: 'environ -0,006 par an' },
      // Les valeurs se forment dans l'enfance et changent peu ensuite : influence des proches faible après 30 ans
      stabiliteAdulte: { valeur: 0.3, src: 'evs_cnrs', note: 'qualitatif dans la source ; le coefficient lui-même est une hypothèse' }
    },

    // Paramètres internes réglés par calibrate.js (ne pas modifier à la main)
    ajuste: {"migrations":{"depart":1.56,"arrivee":0.0301},"habitudes":{"sport":0.334,"culture":-1.05,"cultureDiplome":1.16,"velo":-0.151,"marche":0.0117,"bus":-0.0296,"ia":-0.488},"meteo":{"froid":0.181,"chaleur":0.0274,"canicule":0.00831,"hiver":0.108,"charge":0.271,"sorties":0.914},"gompertzA":{"M":0.00003858,"F":0.00002396},"classeMult":{"M":[1.24,1,0.807],"F":[1.14,1,0.879]},"fecondite":{"15-24":0.128,"25-29":0.231,"30-34":0.329,"35-39":0.222,"40-50":0.0337},"rencontre":0.00923,"achat":0.0387,"sigmaPatrimoine":0.803,"separation":0.00175}
  };

  root.CAL = CAL;
})(typeof window !== 'undefined' ? window : globalThis);
