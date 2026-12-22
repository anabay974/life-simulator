# Calibration du simulateur

Généré par `node calibrate.js` le 2026-12-22. Mesures finales sur 24 villes de 400 habitants, 40 ans simulés après 25 ans de mise en route.

- **calé** : le moteur a un paramètre interne ajusté automatiquement pour atteindre la cible.
- **contrôle** : la valeur découle des règles du modèle ; l'écart avec la cible montre ce qui reste à améliorer.

| Indicateur | Réel (étude) | Simulé | Type | Source |
|---|---|---|---|---|
| Espérance de vie hommes | 80,0 ans | 80,0 ans | calé | [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166) |
| Espérance de vie femmes | 85,7 ans | 85,7 ans | calé | [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166) |
| Écart cadres-ouvriers (h / f) | 5 / 3 ans | 5 / 3 ans (par construction) | calé | [INSEE, Tables de mortalité par catégorie sociale et par diplôme, 2020-2022](https://www.insee.fr/fr/statistiques/8208818) |
| Fécondité 15-24 ans (naissances / 100 femmes) | 1,9 | 1,8 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 25-29 ans (naissances / 100 femmes) | 8,8 | 8,6 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 30-34 ans (naissances / 100 femmes) | 11,1 | 10,8 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 35-39 ans (naissances / 100 femmes) | 6,7 | 6,9 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 40-50 ans (naissances / 100 femmes) | 1,0 | 1,0 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Indicateur conjoncturel de fécondité | 1,62 | 1,59 | contrôle | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Femmes en couple à 20 ans | 11,6 % | 12,2 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 35 ans | 72,5 % | 71,8 % | calé | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 60 ans | 64,4 % | 70,7 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 80 ans | 40,3 % | 46,7 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Divorces pour 100 mariages | 44 | 44 | calé | [INSEE Première n°1599, Divorces en 2014](https://insee.fr/fr/statistiques/2121566) |
| Âge moyen au mariage (f / h) | 37,5 / 39,8 ans | 45,5 / 45,2 ans | contrôle | [INSEE, Âge moyen des mariés selon le sexe (2025)](https://www.insee.fr/fr/statistiques/2381500) |
| Couples formés dans l'entourage | 52 % | 59,0 % | contrôle | [Bozon et Rault, Population 2012, lieux de rencontre du premier conjoint (INED)](https://www.ined.fr/fichier/s_rubrique/177/publi_pdf1_population_fr_2012.3_lieux.de_rencontre_couple.fr.pdf) |
| Couples de même classe (3 classes) | 38,5 % (5 groupes) | 59,0 % | contrôle | [INSEE, France portrait social 2023, homogamie sociale](https://www.insee.fr/fr/statistiques/7666901) |
| Accès au supérieur, origine populaire | 39 % | 42,9 % | contrôle | [DEPP, L'état de l'École, Le niveau d'études selon le milieu social (2007)](https://cache.media.education.gouv.fr/file/etat19/78/9/11.Le_niveau_d_etudes_selon_le_milieu_social_129789.pdf) |
| Accès au supérieur, origine moyenne | 61 % (déduit) | 64,2 % | contrôle | [INSEE, France portrait social 2018, diplômés du supérieur selon la profession du père (FQP 2014-2015)](https://insee.fr/fr/statistiques/fichier/3646143/FPORSOC18n5_F5.5.pdf) |
| Accès au supérieur, origine aisée | 80 % (déduit) | 82,9 % | contrôle | [Céreq Bref n°452 (2024), Génération 2017, diplôme selon l'origine sociale](https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf) |
| Bac+5, origine populaire / aisée | 11 % / 55 % | 10,2 % / 51,7 % | contrôle | [Céreq Bref n°452 (2024), Génération 2017, diplôme selon l'origine sociale](https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf) |
| Chômage sans diplôme | 13,3 % | 10,5 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Chômage niveau bac | 8,5 % | 7,1 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Chômage supérieur court / long | 5,0 % / 3,7 % | 4,4 % / 5,1 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Emplois trouvés par relations | 24,7 % | 22,0 % | contrôle | [INSEE, Comment recherche-t-on un emploi ? (enquête Emploi 2016)](https://insee.fr/fr/statistiques/2901587) |
| Gini du patrimoine | 0,637 | 0,54 | contrôle | [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758) |
| Part du patrimoine des 10 % les plus dotés | 46 % | 35,9 % | contrôle | [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758) |
| Propriétaires de leur logement | 57,7 % des ménages | 76,9 % des adultes | contrôle | [SDES, Chiffres clés du logement : 57,7 % des ménages propriétaires de leur résidence principale (2021)](https://www.statistiques.developpement-durable.gouv.fr/edition-numerique/chiffres-cles-du-logement/7-proprietaires-occupants.php) |
| Adultes dans une autre classe que leur origine | 65 % (6 groupes) | 45,2 % | contrôle | [INSEE Première n°2006 (2024), mobilité sociale, enquêtes Emploi 2019-2020](https://www.insee.fr/fr/statistiques/8229690) |

## Effets tirés d'études et appliqués directement

- Isolement social : risque de décès × 1.5 pour les personnes ayant moins de 2 proches ([Holt-Lunstad 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2910600)).
- Personnalité : corrélations publiées converties en effet par écart-type (d de Cohen) ([Roberts et al. 2007](https://classdat.appstate.edu/COB/MGT/VillanPD/OB%20Fall%202021/Unit%201%20-%20Inference/Personality%20Articles/The%20Power%20of%20Personality%202007.pdf)) : conscienciosité et extraversion protègent de la mortalité ; névrosisme et faible conscienciosité augmentent le risque de divorce.
- Chômage par diplôme : risques mensuels d'entrée et de sortie du chômage dérivés des taux INSEE 2023 et d'une durée moyenne de chômage.
- Salaires : médianes INSEE par diplôme, du début de carrière au niveau après environ 15 ans d'expérience.
- Épidémie majeure : +9 % de décès sur l'année (INSEE, 2020), 3 épidémies majeures en 75 ans (1957, 1969, 2020).
- Récessions : 4 années de recul du PIB depuis 1950 (1975, 1993, 2009, 2020).
- Rendement réel du patrimoine : de 1 % pour l'épargne modeste à 6 % pour les gros patrimoines (Jordà et al. 2019 ; Fagereng et al. 2020).
- Patrimoine en quatre comptes par habitant (épargne disponible, logement, placements, biens professionnels), dont la composition suit celle observée par l'INSEE selon le niveau de patrimoine. Rendements réels : épargne 1,0 % (exonérée), logement 1 % de plus-value (le loyer évité est consommé), placements 4,7 %, biens professionnels 6,9 % (Jordà et al.).
- Fiscalité : prélèvement forfaitaire unique de 31,4 % sur les placements et biens professionnels, impôt sur la fortune immobilière sur le seul logement au-delà de 1,3 million d'euros, droits de succession en ligne directe (abattement de 100 000 € par enfant, barème de 5 % à 45 %, conjoint exonéré).
- Dépense prélevée sur le patrimoine (effet richesse, Chauvin et Muellbauer 2018) : 14 % par an de l'épargne disponible, 2,2 % des placements, 1,3 % du logement.
- Durée moyenne du chômage : 328 jours (France Travail, 2023). Âge moyen de départ à la retraite : 62 ans et 8 mois (DREES, 2023).
- Valeurs : traditionalisme de départ 0,40 et recul d'environ 0,006 par an, d'après l'indice de libéralisme des mœurs de l'enquête European Values Study (4,3 en 1981, 6,4 en 2018).

## Toutes les sources

- [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166)
- [INSEE, Tables de mortalité par catégorie sociale et par diplôme, 2020-2022](https://www.insee.fr/fr/statistiques/8208818)
- [INSEE Première n°1687, Espérance de vie par niveau de vie (2012-2016)](https://www.insee.fr/fr/statistiques/3319895)
- [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319)
- [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057)
- [INSEE, Formations et emploi 2025, salaires selon le diplôme (2021-2023)](https://www.insee.fr/fr/statistiques/8305524)
- [DEPP, L'état de l'École, Le niveau d'études selon le milieu social (2007)](https://cache.media.education.gouv.fr/file/etat19/78/9/11.Le_niveau_d_etudes_selon_le_milieu_social_129789.pdf)
- [Céreq Bref n°452 (2024), Génération 2017, diplôme selon l'origine sociale](https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf)
- [SIES note n°6 (2018), bacheliers 2008, via Observatoire des inégalités](https://www.inegalites.fr/parcours-generation-milieu-social)
- [INSEE, France portrait social 2023, homogamie sociale](https://www.insee.fr/fr/statistiques/7666901)
- [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089)
- [INSEE Première n°1599, Divorces en 2014](https://insee.fr/fr/statistiques/2121566)
- [INSEE, Âge moyen des mariés selon le sexe (2025)](https://www.insee.fr/fr/statistiques/2381500)
- [Bozon et Rault, Population 2012, lieux de rencontre du premier conjoint (INED)](https://www.ined.fr/fichier/s_rubrique/177/publi_pdf1_population_fr_2012.3_lieux.de_rencontre_couple.fr.pdf)
- [INSEE, Comment recherche-t-on un emploi ? (enquête Emploi 2016)](https://insee.fr/fr/statistiques/2901587)
- [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758)
- [INSEE Première n°2006 (2024), mobilité sociale, enquêtes Emploi 2019-2020](https://www.insee.fr/fr/statistiques/8229690)
- [Holt-Lunstad, Smith et Layton (2010), Social relationships and mortality risk, PLoS Medicine](https://pmc.ncbi.nlm.nih.gov/articles/PMC2910600)
- [Roberts et al. (2007), The Power of Personality, Perspectives on Psychological Science](https://classdat.appstate.edu/COB/MGT/VillanPD/OB%20Fall%202021/Unit%201%20-%20Inference/Personality%20Articles/The%20Power%20of%20Personality%202007.pdf)
- [INSEE Première, Décès en 2020 : +9 % par rapport à 2019](https://www.insee.fr/fr/statistiques/5347349)
- [G. Rodríguez (Princeton), ajustement de Gompertz à la table de mortalité (pente 0,0858 ; doublement en 8 ans)](https://grodri.github.io/demography/us2002gompertz)
- [INSEE, France portrait social 2018, diplômés du supérieur selon la profession du père (FQP 2014-2015)](https://insee.fr/fr/statistiques/fichier/3646143/FPORSOC18n5_F5.5.pdf)
- [France Travail, Durée de chômage au 3e trimestre 2023 (indicateur conjoncturel : 328 jours)](https://www.francetravail.org/files/live/sites/peorg/files/documents/Statistiques-et-analyses/S%26I/si_24.006_duree_de_chomage_au_troisieme_trimestre_2023.pdf)
- [DREES, Les retraités et les retraites 2025, fiche 15 : âge moyen de départ (62 ans et 8 mois en 2023)](https://drees.solidarites-sante.gouv.fr/sites/default/files/2025-07/Fiche%2015%20-%20L%27%C3%A2ge%20moyen%20de%20d%C3%A9part%20%C3%A0%20la%20retraite%20et%20son%20%C3%A9volution.pdf)
- [Jordà et al., The Rate of Return on Everything (rendements réels 1870-2015 : actifs sûrs 1-3 %, logement et actions ≈ 7 %)](https://cepr.org/article/rate-return-everything)
- [Fagereng, Guiso, Malacrino, Pistaferri (2020), Heterogeneity and Persistence in Returns to Wealth, Econometrica (500 points de base entre 10e et 90e centile)](https://www.nber.org/papers/w22822)
- [Bonnet, Thuilliez, d'Albis (2022), mortalité grippale en France depuis 1950 (pics de 1957 et 1969), Demographic Research](https://www.demographic-research.org/volumes/vol47/19)
- [INSEE, Évolution du PIB, données annuelles (2020 : -7,9 %)](https://www.insee.fr/fr/statistiques/2830613)
- [CNRS Le journal (2019), enquête European Values Study 1981-2018 : indice de libéralisme des mœurs de 4,3 à 6,4 sur 10](https://news.cnrs.fr/node/1465)
- [Service-public.fr, droits de succession selon le lien avec le défunt (abattement de 100 000 € par enfant, barème de 5 % à 45 %)](https://www.service-public.gouv.fr/particuliers/vosdroits/F35794)
- [Institut des politiques publiques, barème de l'impôt sur la fortune immobilière depuis 2018](https://baremes.ipp.eu/parameters/taxation-du-capital/taxation_capital.impot_fortune_immobiliere_ifi_partir_2018.bareme/table/)
- [economie.gouv.fr, prélèvement forfaitaire unique (31,4 % depuis 2026)](https://www.economie.gouv.fr/particuliers/impots-et-fiscalite/gerer-mes-autres-impots-et-taxes/comment-fonctionne-le-prelevement-forfaitaire-unique-pfu)
- [Chauvin et Muellbauer (2018), Consommation des ménages et effets de richesse en France, Économie et Statistique n°500-502](https://www.insee.fr/fr/statistiques/fichier/3622027/500-501-502_Chauvin-Muellbauer_FR.pdf)
- [INSEE, Composition du patrimoine brut par décile (enquête Histoire de vie et Patrimoine, début 2021)](https://www.insee.fr/fr/statistiques/5213910)
- [Service-public.fr, Livret A : taux de 1,7 %, plafond de 22 950 €, intérêts exonérés d'impôt et de prélèvements sociaux](https://www.service-public.gouv.fr/particuliers/vosdroits/F2365)
- [Jordà et al. (2019), The Rate of Return on Everything, 1870-2015, document NBER w24112 (rendements réels moyens : logement 7,06 %, actions 6,88 %, obligations 2,53 %, bons du Trésor 1,03 % ; plus-values immobilières réelles ≈ 1 % par an)](https://www.nber.org/papers/w24112.pdf)
- [SDES, Chiffres clés du logement : 57,7 % des ménages propriétaires de leur résidence principale (2021)](https://www.statistiques.developpement-durable.gouv.fr/edition-numerique/chiffres-cles-du-logement/7-proprietaires-occupants.php)
- [INSEE Première n°1294, Comptes de la Nation 2009 (reculs du PIB : 1975 -1,0 %, 1993 -0,9 %, 2009 -2,6 %)](https://www.insee.fr/fr/statistiques/1281253)

## Paramètres encore non sourcés

- `histoire.reformeEducativeParAn` : aucune étude trouvée qui chiffre la fréquence et l'effet des réformes sur l'accès au supérieur
- `histoire.mouvementValeursParAn` : chocs ponctuels ; la tendance de fond, elle, est sourcée (valeurs.tendanceAnnuelle)
