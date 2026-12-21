# Calibration du simulateur

Généré par `node calibrate.js` le 2026-12-21. Mesures sur 8 villes de 400 habitants, 40 ans simulés après 25 ans de mise en route.

- **calé** : le moteur a un paramètre interne ajusté automatiquement pour atteindre la cible.
- **contrôle** : la valeur découle des règles du modèle ; l'écart avec la cible montre ce qui reste à améliorer.

| Indicateur | Réel (étude) | Simulé | Type | Source |
|---|---|---|---|---|
| Espérance de vie hommes | 80,0 ans | 80,2 ans | calé | [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166) |
| Espérance de vie femmes | 85,7 ans | 85,9 ans | calé | [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166) |
| Écart cadres-ouvriers (h / f) | 5 / 3 ans | 5 / 3 ans (par construction) | calé | [INSEE, Tables de mortalité par catégorie sociale et par diplôme, 2020-2022](https://www.insee.fr/fr/statistiques/8208818) |
| Fécondité 15-24 ans (naissances / 100 femmes) | 1,9 | 1,7 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 25-29 ans (naissances / 100 femmes) | 8,8 | 7,5 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 30-34 ans (naissances / 100 femmes) | 11,1 | 12,0 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 35-39 ans (naissances / 100 femmes) | 6,7 | 6,3 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 40-50 ans (naissances / 100 femmes) | 1,0 | 1,1 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Indicateur conjoncturel de fécondité | 1,62 | 1,57 | contrôle | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Femmes en couple à 20 ans | 11,6 % | 12,2 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 35 ans | 72,5 % | 70,1 % | calé | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 60 ans | 64,4 % | 72,9 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 80 ans | 40,3 % | 45,8 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Divorces pour 100 mariages | 44 | 43 | calé | [INSEE Première n°1599, Divorces en 2014](https://insee.fr/fr/statistiques/2121566) |
| Âge moyen au mariage (f / h) | 37,5 / 39,8 ans | 44,3 / 44,0 ans | contrôle | [INSEE, Âge moyen des mariés selon le sexe (2025)](https://www.insee.fr/fr/statistiques/2381500) |
| Couples formés dans l'entourage | 52 % | 56,8 % | contrôle | [Bozon et Rault, Population 2012, lieux de rencontre du premier conjoint (INED)](https://www.ined.fr/fichier/s_rubrique/177/publi_pdf1_population_fr_2012.3_lieux.de_rencontre_couple.fr.pdf) |
| Couples de même classe (3 classes) | 38,5 % (5 groupes) | 66,0 % | contrôle | [INSEE, France portrait social 2023, homogamie sociale](https://www.insee.fr/fr/statistiques/7666901) |
| Accès au supérieur, origine populaire | 39 % | 34,6 % | contrôle | [DEPP, L'état de l'École, Le niveau d'études selon le milieu social (2007)](https://cache.media.education.gouv.fr/file/etat19/78/9/11.Le_niveau_d_etudes_selon_le_milieu_social_129789.pdf) |
| Accès au supérieur, origine aisée | ≈ 80 % | 77,3 % | contrôle | hypothèse |
| Bac+5, origine populaire / aisée | 11 % / 55 % | 10,3 % / 50,9 % | contrôle | [Céreq Bref n°452 (2024), Génération 2017, diplôme selon l'origine sociale](https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf) |
| Chômage sans diplôme | 13,3 % | 9,1 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Chômage niveau bac | 8,5 % | 7,8 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Chômage supérieur court / long | 5,0 % / 3,7 % | 5,3 % / 3,6 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Emplois trouvés par relations | 24,7 % | 22,0 % | contrôle | [INSEE, Comment recherche-t-on un emploi ? (enquête Emploi 2016)](https://insee.fr/fr/statistiques/2901587) |
| Gini du patrimoine | 0,637 | 0,59 | contrôle | [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758) |
| Part du patrimoine des 10 % les plus dotés | 46 % | 39,9 % | contrôle | [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758) |
| Adultes dans une autre classe que leur origine | 65 % (6 groupes) | 43,2 % | contrôle | [INSEE Première n°2006 (2024), mobilité sociale, enquêtes Emploi 2019-2020](https://www.insee.fr/fr/statistiques/8229690) |

## Effets tirés d'études et appliqués directement

- Isolement social : risque de décès × 1.5 pour les personnes ayant moins de 2 proches ([Holt-Lunstad 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2910600)).
- Personnalité : corrélations publiées converties en effet par écart-type (d de Cohen) ([Roberts et al. 2007](https://classdat.appstate.edu/COB/MGT/VillanPD/OB%20Fall%202021/Unit%201%20-%20Inference/Personality%20Articles/The%20Power%20of%20Personality%202007.pdf)) : conscienciosité et extraversion protègent de la mortalité ; névrosisme et faible conscienciosité augmentent le risque de divorce.
- Chômage par diplôme : risques mensuels d'entrée et de sortie du chômage dérivés des taux INSEE 2023 et d'une durée moyenne de chômage.
- Salaires : médianes INSEE par diplôme, du début de carrière au niveau après environ 15 ans d'expérience.
- Épidémie majeure : +9 % de décès sur l'année (INSEE, 2020).

## Paramètres encore non sourcés

- `mortalite.gompertzB` : à ajuster sur les quotients de mortalité par âge de l'INSEE
- `education.superieurAise` : déduit : 55 % des enfants de cadres atteignent bac+5 (Céreq) ; la part ayant accédé au supérieur est forcément plus haute
- `emploi.dureeMoyenneChomageMois` : à sourcer (DARES, durée moyenne d'inscription)
- `emploi.ageRetraite` : âge légal variable selon la génération et les réformes
- `patrimoine.rendementAnnuel` : à sourcer (rendement moyen du patrimoine des ménages)
- `histoire.epidemieMajeureParAn` : grippes de 1957 et 1968, Covid-19 en 2020
- `histoire.reformeEducativeParAn` : à sourcer
- `histoire.mouvementValeursParAn` : à sourcer
