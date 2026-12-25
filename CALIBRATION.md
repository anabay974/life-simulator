# Calibration du simulateur

Généré par `node calibrate.js` le 2026-12-25. Mesures finales sur 24 villes de 400 habitants, 40 ans simulés après 25 ans de mise en route.

- **calé** : le moteur a un paramètre interne ajusté automatiquement pour atteindre la cible.
- **contrôle** : la valeur découle des règles du modèle ; l'écart avec la cible montre ce qui reste à améliorer.

| Indicateur | Réel (étude) | Simulé | Type | Source |
|---|---|---|---|---|
| Espérance de vie hommes | 80,0 ans | 79,9 ans | calé | [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166) |
| Espérance de vie femmes | 85,7 ans | 85,6 ans | calé | [INSEE, Bilan démographique 2023, espérance de vie et mortalité](https://www.insee.fr/fr/statistiques/7746166) |
| Écart cadres-ouvriers (h / f) | 5 / 3 ans | 5 / 3 ans (par construction) | calé | [INSEE, Tables de mortalité par catégorie sociale et par diplôme, 2020-2022](https://www.insee.fr/fr/statistiques/8208818) |
| Habitants qui quittent la ville chaque année | 2,7 % (taux par âge) | 2,9 % | calé | [INSEE, lieu de résidence un an auparavant selon l'âge, recensement 2023](https://www.insee.fr/fr/statistiques/5431018) |
| Arrivées chaque année | compensent départs et déficit des naissances (hypothèse) | 3,4 % (naissances moins décès : -0,6 %) | calé | hypothèse |
| Population moyenne de l'an 60 à l'an 300, par rapport à la fondation | 1 (hypothèse) | 0,95 | calé | hypothèse |
| Population après 65 ans, par rapport à la fondation | aucune | 0,99 | contrôle | hypothèse |
| Arrivants qui connaissaient déjà la ville | 30 % | 28,8 % | contrôle | [INSEE Première n°1540, déménager pour une autre région (3 arrivants sur 10 connaissent déjà la région)](https://www.insee.fr/fr/statistiques/fichier/1288041/ip1540.pdf) |
| Sport au moins une fois par semaine | 58 % | 56,5 % | calé | [CREDOC et INJEP, Baromètre national des pratiques sportives 2024 (58 % de pratique régulière ; par âge, sexe, diplôme)](https://www.credoc.fr/download/pdf/Sou/Sou2025-5022.pdf) |
| Sport à 18-24 / 25-39 / 40 ans et plus | 72 % / 63 % / 55 % | 72,6 % / 66,0 % / 52,8 % | contrôle | [CREDOC et INJEP, Baromètre national des pratiques sportives 2024 (58 % de pratique régulière ; par âge, sexe, diplôme)](https://www.credoc.fr/download/pdf/Sou/Sou2025-5022.pdf) |
| Sport, femmes / hommes | 56 % / 60 % | 54,1 % / 59,1 % | contrôle | [CREDOC et INJEP, Baromètre national des pratiques sportives 2024 (58 % de pratique régulière ; par âge, sexe, diplôme)](https://www.credoc.fr/download/pdf/Sou/Sou2025-5022.pdf) |
| Sport, sans le bac / bac et plus | 48 % / 68 % | 44,1 % / 63,7 % (jusqu'au bac / supérieur) | contrôle | [CREDOC et INJEP, Baromètre national des pratiques sportives 2024 (58 % de pratique régulière ; par âge, sexe, diplôme)](https://www.credoc.fr/download/pdf/Sou/Sou2025-5022.pdf) |
| Musée, exposition ou monument dans l'année | 44 % | 44,5 % | calé | [Ministère de la Culture, Cinquante ans de pratiques culturelles en France (2018 : 44 % vont au musée, à une exposition ou dans un monument)](https://www.culture.gouv.fr/Media/medias-creation-rapide/CE-2020-2_Cinquante-ans-de-pratiques-culturelles-en-France.pdf) |
| Rapport des visites, diplômés du supérieur / peu diplômés | 3,8 | 3,7 | calé | [Ministère de la Culture, chiffres clés 2022, pratiques culturelles (visites 3,8 fois plus fréquentes chez les diplômés du supérieur)](https://www.culture.gouv.fr/Media/medias-creation-rapide/Chiffres-cles-2022_DEPS_Pratiques-culturelles_Fiche.pdf) |
| Trajet au travail : voiture / bus / vélo / à pied | 60 / 15 / 5 / 18 % | 60 / 14 / 7 / 18 % (après 65 ans, avec les pistes cyclables votées) | calé | [INSEE Première n°1835, aller travailler à vélo, à pied ou en voiture (trajets de 5 km ou moins)](https://www.insee.fr/fr/statistiques/5013868) |
| Filière scientifique, étudiantes / étudiants | 13 % / 40 % | 15,4 % / 45,4 % | contrôle | [Sénat (2025), féminiser les sciences (13 % des diplômées et 40 % des diplômés en sciences et technologie)](https://www.senat.fr/rap/r25-009-1/r25-009-15.html) |
| Adultes qui utilisent l'IA au départ | 48 % (12 ans et plus) | 47,8 % | calé | [Baromètre du numérique 2026 (CREDOC, Arcep), usage de l'IA en 2025 par âge](https://www.vie-publique.fr/files/rapport/pdf/301998.pdf) |
| Part des décès due au froid | 6,0 % | 5,9 % | calé | [Masselot et al. (2023), Lancet Planetary Health, mortalité due au froid et à la chaleur dans 854 villes d'Europe (France : 5,96 % des décès pour le froid)](https://researchonline.lshtm.ac.uk/id/eprint/4669282/7/Masselot-etal-2023-Excess-mortality-attributed-to-heat.pdf) |
| Part des décès due à la chaleur, hors canicule | 0,5 % | 0,5 % | calé | [Vie publique d'après Santé publique France, été 2024 (34 000 décès dus à la chaleur en 8 étés, dont 9 700 pendant les canicules)](https://www.vie-publique.fr/en-bref/297779-ete-2024-la-chaleur-provoque-plus-de-3-700-deces) |
| Surmortalité pendant une canicule | 16,7 % | 16,8 % | calé | [CODES 06 d'après Santé publique France, bilan canicule 2022 (surmortalité de 16,7 % pendant les canicules, 17 000 passages aux urgences)](https://www.codes06.org/actualites/actualites-a-la-une/bilan-canicule-et-sante--un-ete-marque-par-des-phenomenes-climatiques-multiples-et-un-impact-sanitaire-important) |
| Excès de décès en janvier | 14,6 % | 14,7 % | calé | [INSEE Focus n°209, Depuis plus d'un siècle, les décès sont les plus nombreux en hiver (2010-2019 : janvier +14,6 %, août -9,3 %)](https://www.insee.fr/fr/statistiques/4804802) |
| Excès de décès en août | -9,3 % | -12,0 % | contrôle | [INSEE Focus n°209, Depuis plus d'un siècle, les décès sont les plus nombreux en hiver (2010-2019 : janvier +14,6 %, août -9,3 %)](https://www.insee.fr/fr/statistiques/4804802) |
| Décès de chaleur survenus pendant une canicule | 28,5 % (France) | 13,9 % (climat de Nantes) | contrôle | [Vie publique d'après Santé publique France, été 2024 (34 000 décès dus à la chaleur en 8 étés, dont 9 700 pendant les canicules)](https://www.vie-publique.fr/en-bref/297779-ete-2024-la-chaleur-provoque-plus-de-3-700-deces) |
| Décès de chaleur à 75 ans ou plus | 70 à 75 % | 81,1 % | contrôle | [Santé.fr d'après Santé publique France, décès dus à la chaleur 2014-2022 (les deux tiers ont 75 ans ou plus)](https://www.sante.fr/node/7024633) |
| Fécondité 15-24 ans (naissances / 100 femmes) | 1,9 | 1,7 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 25-29 ans (naissances / 100 femmes) | 8,8 | 9,1 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 30-34 ans (naissances / 100 femmes) | 11,1 | 11,0 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 35-39 ans (naissances / 100 femmes) | 6,7 | 6,4 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Fécondité 40-50 ans (naissances / 100 femmes) | 1,0 | 1,0 | calé | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Indicateur conjoncturel de fécondité | 1,62 | 1,60 | contrôle | [INSEE Première n°2033, Bilan démographique 2024 (fécondité par âge)](https://insee.fr/fr/statistiques/8327319) |
| Femmes en couple à 20 ans | 11,6 % | 15,2 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 35 ans | 72,5 % | 71,2 % | calé | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 60 ans | 64,4 % | 72,2 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Femmes en couple à 80 ans | 40,3 % | 49,8 % | contrôle | [INSEE Première, Vivre en couple selon l'âge (2019)](https://www.insee.fr/fr/statistiques/6799089) |
| Divorces pour 100 mariages | 44 | 45 | calé | [INSEE Première n°1599, Divorces en 2014](https://insee.fr/fr/statistiques/2121566) |
| Âge moyen au mariage (f / h) | 37,5 / 39,8 ans | 49,4 / 49,1 ans | contrôle | [INSEE, Âge moyen des mariés selon le sexe (2025)](https://www.insee.fr/fr/statistiques/2381500) |
| Couples formés dans l'entourage | 52 % | 53,9 % | contrôle | [Bozon et Rault, Population 2012, lieux de rencontre du premier conjoint (INED)](https://www.ined.fr/fichier/s_rubrique/177/publi_pdf1_population_fr_2012.3_lieux.de_rencontre_couple.fr.pdf) |
| Couples de même classe (3 classes) | 38,5 % (5 groupes) | 52,8 % | contrôle | [INSEE, France portrait social 2023, homogamie sociale](https://www.insee.fr/fr/statistiques/7666901) |
| Accès au supérieur, origine populaire | 39 % | 41,7 % | contrôle | [DEPP, L'état de l'École, Le niveau d'études selon le milieu social (2007)](https://cache.media.education.gouv.fr/file/etat19/78/9/11.Le_niveau_d_etudes_selon_le_milieu_social_129789.pdf) |
| Accès au supérieur, origine moyenne | 61 % (déduit) | 65,7 % | contrôle | [INSEE, France portrait social 2018, diplômés du supérieur selon la profession du père (FQP 2014-2015)](https://insee.fr/fr/statistiques/fichier/3646143/FPORSOC18n5_F5.5.pdf) |
| Accès au supérieur, origine aisée | 80 % (déduit) | 80,5 % | contrôle | [Céreq Bref n°452 (2024), Génération 2017, diplôme selon l'origine sociale](https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf) |
| Bac+5, origine populaire / aisée | 11 % / 55 % | 11,6 % / 57,0 % | contrôle | [Céreq Bref n°452 (2024), Génération 2017, diplôme selon l'origine sociale](https://www.cereq.fr/sites/default/files/2024-11/C%C3%A9req%20Bref%20452.pdf) |
| Chômage sans diplôme | 13,3 % | 11,9 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Chômage niveau bac | 8,5 % | 10,2 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Chômage supérieur court / long | 5,0 % / 3,7 % | 5,1 % / 5,3 % | contrôle | [INSEE, Inégalités face au chômage, enquête Emploi 2023](https://www.insee.fr/fr/statistiques/7767057) |
| Emplois trouvés par relations | 24,7 % | 15,2 % | contrôle | [INSEE, Comment recherche-t-on un emploi ? (enquête Emploi 2016)](https://insee.fr/fr/statistiques/2901587) |
| Gini du patrimoine des ménages | 0,637 | 0,61 | contrôle | [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758) |
| Part du patrimoine des 10 % des ménages les plus dotés | 46 % | 45,7 % (46 % au départ) | contrôle | [INSEE Focus, 10 % des ménages détiennent près de la moitié du patrimoine (2018)](https://www.insee.fr/fr/statistiques/4265758) |
| Ménages propriétaires de leur logement | 57,7 % | 57,0 % | calé | [SDES, Chiffres clés du logement : 57,7 % des ménages propriétaires de leur résidence principale (2021)](https://www.statistiques.developpement-durable.gouv.fr/edition-numerique/chiffres-cles-du-logement/7-proprietaires-occupants.php) |
| Propriétaires qui remboursent un crédit | 34,7 % | 45,4 % | contrôle | [INSEE, Propriétaires – Locataires (2019) : 37,7 % propriétaires sans emprunt, 20,0 % accédants, 22,9 % locataires du privé, 17,0 % du parc social](https://www.insee.fr/fr/statistiques/4277733) |
| Emplois locaux par emploi exportateur (multiplicateur local) | 1,6 (long terme, avec migrations) | 0,02 (sur 3 ans) | contrôle | [Moretti (2010), Local Multipliers, American Economic Review (chaque emploi industriel crée 1,6 emploi dans les services locaux de la même ville)](https://eml.berkeley.edu/~moretti/multipliers.pdf) |
| Adultes dans une autre classe que leur origine | 65 % (6 groupes) | 45,6 % | contrôle | [INSEE Première n°2006 (2024), mobilité sociale, enquêtes Emploi 2019-2020](https://www.insee.fr/fr/statistiques/8229690) |

## Effets tirés d'études et appliqués directement

- **Décisions** : pour chaque grand choix, l'habitant note ses options en additionnant des raisons, et choisit avec une part de hasard (modèle logit à utilité aléatoire, [McFadden 1974](https://bibbase.org/network/publication/mcfadden-conditionallogitanalysisofqualitativechoicebehavior-1974)). Les raisons sont gardées dans sa fiche.
- Avoir un enfant : décision du couple, selon l'âge de la mère (rythme calé sur l'INSEE), le nombre d'enfants que chacun souhaite (INED 2024 : 0 pour 12 %, 1 pour 18 %, 2 pour 46 %, 3 ou plus pour 23 %), le chômage de l'un ou l'autre (rapports de chances 1,08 pour les femmes et 0,91 pour les hommes, [Alderotti et al. 2021](https://flore.unifi.it/bitstream/2158/1215460/5/Alderotti%20et%20al%202021.pdf)) et les naissances récentes chez les ami·es ([Balbo et Barban 2014](https://www.asanet.org/wp-content/uploads/savvy/journals/ASR/Jun14ASRFeature.pdf)).
- Se mettre en couple : chacun choisit parmi les célibataires croisés (âge, milieu, valeurs, caractère) ou préfère rester seul·e ; l'autre doit accepter à son tour.
- Se séparer : chacun des deux peut décider de partir ; une perte d'emploi récente multiplie le risque par 1,22 (celle de l'épouse) ou 1,09 (celle du mari) pendant 13 ans ([Eliason 2012](https://www.iser.essex.ac.uk/wp-content/uploads/files/working-papers/iser/2004-21.pdf)).
- Emploi : un chômeur compare jusqu'à trois offres (salaire, présence d'un proche). Les entreprises qui vendent hors de la ville suivent la conjoncture nationale ; commerces et services suivent les dépenses des habitants (multiplicateur local, [Moretti 2010](https://eml.berkeley.edu/~moretti/multipliers.pdf)). Le multiplicateur obtenu reste proche de zéro : à améliorer.
- Logement : un ménage qui peut emprunter compare le loyer au coût de l'achat, et tient compte de sa famille et du chômage autour de lui.
- Élections tous les 5 ans : chaque adulte vote pour ou contre plus de bourses d'études selon ses valeurs, ses enfants, sa classe et son diplôme ; le résultat change l'accès aux études.
- Isolement social : risque de décès × 1.5 pour les personnes ayant moins de 2 proches ([Holt-Lunstad 2010](https://pmc.ncbi.nlm.nih.gov/articles/PMC2910600)).
- Personnalité : corrélations publiées converties en effet par écart-type (d de Cohen) ([Roberts et al. 2007](https://classdat.appstate.edu/COB/MGT/VillanPD/OB%20Fall%202021/Unit%201%20-%20Inference/Personality%20Articles/The%20Power%20of%20Personality%202007.pdf)) : conscienciosité et extraversion protègent de la mortalité ; névrosisme et faible conscienciosité augmentent le risque de divorce.
- Chômage par diplôme : risques mensuels d'entrée et de sortie du chômage dérivés des taux INSEE 2023 et d'une durée moyenne de chômage.
- Salaires : médianes INSEE par diplôme, du début de carrière au niveau après environ 15 ans d'expérience.
- Migrations : chaque mois, chaque adulte pèse son départ (rythme par âge de l'[INSEE](https://www.insee.fr/fr/statistiques/5431018)) selon le chômage, ses proches et son logement ; le ménage part ensemble. Des ménages de l'extérieur choisissent de venir selon l'emploi, l'ambiance et les logements libres ; d'anciens habitants reviennent.
- Taille des villes : les arrivées suivent la population à la puissance 0,7 ([Beine et al. 2009](https://www.ifo.de/DocDL/cesifo1_wp2607.pdf)), donc une ville qui se vide attire davantage par habitant. L'histoire va dans ce sens : après la peste noire, les villes ont retrouvé leur population en un à deux siècles grâce aux migrations ([Jedwab et al.](https://cepr.org/voxeu/columns/pandemics-places-and-populations-evidence-black-death)), et les grandes villes d'avant 1800 vivaient des arrivées ([histoire des villes](https://www.encyclopedia.com/social-sciences/encyclopedias-almanacs-transcripts-and-maps/cities-demographic-history)).
- Habitudes : tous les 5 ans environ, chaque adulte reconsidère sa pratique du sport, ses sorties culturelles et son trajet. Pèsent l'âge, le sexe, le diplôme, la santé, la personnalité ([Rhodes et Smith 2006](https://pmc.ncbi.nlm.nih.gov/articles/PMC2577457)) et les habitudes des proches ([Aral et Nicolaides 2017](https://www.nature.com/articles/ncomms14753)).
- Risque de décès × 0,80 avec un sport régulier ([Arem et al. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4451435)), × 0,59 en allant au travail à vélo ([Celis-Morales et al. 2017](https://www.gla.ac.uk/news/archiveofnews/2017/may/headline_522765_en.html)), × 0,86 avec des sorties culturelles ([Fancourt et Steptoe 2019](https://pmc.ncbi.nlm.nih.gov/articles/PMC7190042)). Ces études observent des liens : une partie peut venir d'autres différences entre les personnes.
- Pistes cyclables : votées aux élections ; chaque vote favorable augmente le vélo de 7 % ([Kraus et Koch 2021](https://arxiv.org/abs/2008.05883)).
- Sciences et technologie : filière choisie à l'entrée dans le supérieur, salaires de sortie du SIES ([masters 2018](https://www.enseignementsup-recherche.gouv.fr/sites/default/files/2021-12/nf-sies-2021-29-15589.pdf)). L'usage de l'IA se transmet par génération et par les proches ; il ne change pas les salaires, faute d'effet mesuré ([Humlum et Vestergaard 2025](https://bfi.uchicago.edu/working-papers/large-language-models-small-labor-market-effects)).
- Météo : le temps de chaque jour (`meteo.js`, climat de Nantes) agit sur les décès selon l'âge, le sexe, la santé et l'entourage. Froid et chaleur : écart à une température idéale de 20,7 °C en moyenne sur la journée ([Masselot et al. 2023](https://researchonline.lshtm.ac.uk/id/eprint/4669282/7/Masselot-etal-2023-Excess-mortality-attributed-to-heat.pdf)). Pendant une canicule, l'effet de l'âge vient d'août 2003 ([INSERM](https://www.inserm.fr/wp-content/uploads/2017-11/inserm-rapportthematique-surmortalitecaniculeaout2003-rapportfinal.pdf)), et l'excès de risque est multiplié par 2,5 sans proches et par 2,48 en mauvaise santé ([Bouchama et al. 2007](https://pubmed.ncbi.nlm.nih.gov/17698676/)).
- Canicules : 7 épisodes en 21 ans à Nantes (2006-2026), de 3 à 9 jours, comptés dans les relevés quotidiens de la station avec les seuils de Loire-Atlantique, 34 °C le jour et 20 °C la nuit ([NOAA, GHCN-Daily](https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/FRM00007222.csv)). Cette fréquence reste constante : le réchauffement futur n'est pas simulé.
- Rencontres dans le quartier : moins fréquentes par temps de pluie ou de neige (-32 % de sorties à pied), plus fréquentes quand il fait doux (+14 % par tranche de 5 °C) ([De Montigny et al.](https://www.mcgill.ca/channels/news/walk-or-not-walk-question-175296)).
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
- [Banque de France, Panorama des prêts à l'habitat des ménages (octobre 2026) : taux moyen 3,37 %, durée moyenne 22 ans et 8 mois, emprunt moyen ≈ 200 000 €, apport moyen ≈ 40 000 €](https://www.banque-france.fr/system/files/2026-12/Panorama_prets_immobiliers_menages_octobre_2026.pdf)
- [Haut Conseil de stabilité financière, norme contraignante depuis le 1er janvier 2022 : taux d'effort maximal de 35 % (assurance comprise), durée maximale de 25 ans](https://www.lafinancepourtous.com/2021/09/15/credit-immobilier-des-regles-plus-contraignantes/)
- [SDES, Le poids des dépenses de logement dans le revenu des locataires en 2020 (taux d'effort net : 26,5 % parc privé, 23,1 % parc social)](https://www.statistiques.developpement-durable.gouv.fr/le-poids-des-depenses-de-logement-dans-le-revenu-des-locataires-en-2020?list-actu=true)
- [INSEE, Propriétaires – Locataires (2019) : 37,7 % propriétaires sans emprunt, 20,0 % accédants, 22,9 % locataires du privé, 17,0 % du parc social](https://www.insee.fr/fr/statistiques/4277733)
- [PAP, Les frais de notaire dans l'ancien : 7 à 8 % du prix de vente](https://www.pap.fr/acheteur/frais-notaire/les-frais-de-notaire/a1307)
- [INSEE Première n°1815 (2020), Plus d'épargne chez les plus aisés : taux d'épargne 2,7 % pour les 20 % les plus modestes, 28,4 % pour les 20 % les plus aisés, 15,9 % en moyenne (2017)](https://www.insee.fr/fr/statistiques/fichier/version-html/4764600/ip1815.pdf)
- [INSEE, Unité de consommation (échelle de l'OCDE modifiée : 1 ; 0,5 par personne de 14 ans ou plus ; 0,3 par enfant)](https://www.insee.fr/fr/metadonnees/definition/c1802)
- [INED, enquête ERFI 2 (2024), nombre d'enfants souhaités à 18-49 ans : 0 pour 12 %, 1 pour 18 %, 2 pour 46 %, 3 ou plus pour 23 %](https://www.ined.fr/sites/default/files/inline-files/-ined-2602-fiche-01.pdf)
- [Alderotti, Vignoli, Baccini, Matysiak (2021), Employment Instability and Fertility in Europe: A Meta-Analysis, Demography (chômage : rapport de chances 1,08 pour les femmes, 0,91 pour les hommes)](https://flore.unifi.it/bitstream/2158/1215460/5/Alderotti%20et%20al%202021.pdf)
- [Balbo et Barban (2014), Does Fertility Behavior Spread among Friends?, American Sociological Review (effet probit 0,137, maximal 1 à 3 ans après la naissance chez l'ami·e)](https://www.asanet.org/wp-content/uploads/savvy/journals/ASR/Jun14ASRFeature.pdf)
- [Eliason (2012), Lost jobs, broken marriages, Journal of Population Economics (fermetures d'usines : risque de divorce × 1,22 après la perte d'emploi de l'épouse, × 1,09 après celle du mari, jusqu'à 13 ans)](https://www.iser.essex.ac.uk/wp-content/uploads/files/working-papers/iser/2004-21.pdf)
- [Moretti (2010), Local Multipliers, American Economic Review (chaque emploi industriel crée 1,6 emploi dans les services locaux de la même ville)](https://eml.berkeley.edu/~moretti/multipliers.pdf)
- [McFadden (1974), Conditional logit analysis of qualitative choice behavior (modèle de choix à utilité aléatoire)](https://bibbase.org/network/publication/mcfadden-conditionallogitanalysisofqualitativechoicebehavior-1974)
- [NOAA, GHCN-Daily, relevés quotidiens de Nantes-Bouguenais 1945-2026 (7 canicules de 2006 à 2026 selon les seuils de Loire-Atlantique)](https://noaa-ghcn-pds.s3.amazonaws.com/csv/by_station/FRM00007222.csv)
- [Masselot et al. (2023), Lancet Planetary Health, mortalité due au froid et à la chaleur dans 854 villes d'Europe (France : 5,96 % des décès pour le froid)](https://researchonline.lshtm.ac.uk/id/eprint/4669282/7/Masselot-etal-2023-Excess-mortality-attributed-to-heat.pdf)
- [Vie publique d'après Santé publique France, été 2024 (34 000 décès dus à la chaleur en 8 étés, dont 9 700 pendant les canicules)](https://www.vie-publique.fr/en-bref/297779-ete-2024-la-chaleur-provoque-plus-de-3-700-deces)
- [Santé.fr d'après Santé publique France, décès dus à la chaleur 2014-2022 (les deux tiers ont 75 ans ou plus)](https://www.sante.fr/node/7024633)
- [CODES 06 d'après Santé publique France, bilan canicule 2022 (surmortalité de 16,7 % pendant les canicules, 17 000 passages aux urgences)](https://www.codes06.org/actualites/actualites-a-la-une/bilan-canicule-et-sante--un-ete-marque-par-des-phenomenes-climatiques-multiples-et-un-impact-sanitaire-important)
- [Hémon et Jougla (INSERM), surmortalité de la canicule d'août 2003 par âge et sexe](https://www.inserm.fr/wp-content/uploads/2017-11/inserm-rapportthematique-surmortalitecaniculeaout2003-rapportfinal.pdf)
- [Bouchama et al. (2007), Archives of Internal Medicine, facteurs de risque de décès pendant les vagues de chaleur (méta-analyse)](https://pubmed.ncbi.nlm.nih.gov/17698676/)
- [INSEE Focus n°209, Depuis plus d'un siècle, les décès sont les plus nombreux en hiver (2010-2019 : janvier +14,6 %, août -9,3 %)](https://www.insee.fr/fr/statistiques/4804802)
- [De Montigny, Ling et Zacharias, effet de la météo sur la marche en ville](https://www.mcgill.ca/channels/news/walk-or-not-walk-question-175296)
- [CREDOC et INJEP, Baromètre national des pratiques sportives 2024 (58 % de pratique régulière ; par âge, sexe, diplôme)](https://www.credoc.fr/download/pdf/Sou/Sou2025-5022.pdf)
- [Arem et al. (2015), JAMA Internal Medicine, activité physique de loisir et mortalité, 661 137 adultes](https://pmc.ncbi.nlm.nih.gov/articles/PMC4451435)
- [Rhodes et Smith (2006), personnalité et activité physique, méta-analyse](https://pmc.ncbi.nlm.nih.gov/articles/PMC2577457)
- [Aral et Nicolaides (2017), Nature Communications, contagion de l'exercice physique entre amis](https://www.nature.com/articles/ncomms14753)
- [Ministère de la Culture, Cinquante ans de pratiques culturelles en France (2018 : 44 % vont au musée, à une exposition ou dans un monument)](https://www.culture.gouv.fr/Media/medias-creation-rapide/CE-2020-2_Cinquante-ans-de-pratiques-culturelles-en-France.pdf)
- [Ministère de la Culture, chiffres clés 2022, pratiques culturelles (visites 3,8 fois plus fréquentes chez les diplômés du supérieur)](https://www.culture.gouv.fr/Media/medias-creation-rapide/Chiffres-cles-2022_DEPS_Pratiques-culturelles_Fiche.pdf)
- [Fancourt et Steptoe (2019), BMJ, sorties culturelles et mortalité, 14 ans de suivi](https://pmc.ncbi.nlm.nih.gov/articles/PMC7190042)
- [INSEE Première n°1835, aller travailler à vélo, à pied ou en voiture (trajets de 5 km ou moins)](https://www.insee.fr/fr/statistiques/5013868)
- [Celis-Morales et al. (2017), BMJ, aller au travail à vélo et mortalité (-41 %), université de Glasgow](https://www.gla.ac.uk/news/archiveofnews/2017/may/headline_522765_en.html)
- [Kraus et Koch (2021), pistes cyclables provisoires et pratique du vélo dans les villes d'Europe](https://arxiv.org/abs/2008.05883)
- [INSEE Première n°2113 (2026), préoccupation et pratiques environnementales](https://www.insee.fr/fr/statistiques/fichier/9013289/IP2113.pdf)
- [Soutter, Bates et Mõttus (2020), personnalité et écologie, méta-analyse (résumé de la British Psychological Society)](https://bps.org.uk/research-digest/here-are-personality-traits-most-strongly-associated-being-environmentally)
- [Vie publique d'après l'INSEE, empreinte carbone des ménages selon leur niveau de vie (rapport de 1 à 3,8)](https://www.vie-publique.fr/en-bref/291764-consommation-et-empreinte-carbone-des-differences-selon-les-menages)
- [Baromètre du numérique 2026 (CREDOC, Arcep), usage de l'IA en 2025 par âge](https://www.vie-publique.fr/files/rapport/pdf/301998.pdf)
- [Humlum et Vestergaard (2025), Large Language Models, Small Labor Market Effects](https://bfi.uchicago.edu/working-papers/large-language-models-small-labor-market-effects)
- [Sénat (2025), féminiser les sciences (13 % des diplômées et 40 % des diplômés en sciences et technologie)](https://www.senat.fr/rap/r25-009-1/r25-009-15.html)
- [SIES, insertion des diplômés de master 2018, salaire net médian par domaine](https://www.enseignementsup-recherche.gouv.fr/sites/default/files/2021-12/nf-sies-2021-29-15589.pdf)
- [INSEE, lieu de résidence un an auparavant selon l'âge, recensement 2023](https://www.insee.fr/fr/statistiques/5431018)
- [INSEE Première n°1540, déménager pour une autre région (3 arrivants sur 10 connaissent déjà la région)](https://www.insee.fr/fr/statistiques/fichier/1288041/ip1540.pdf)
- [Beine, Docquier et Özden (2009), Diasporas (10 % de compatriotes en plus déjà installés, environ 7 % d'arrivées en plus)](https://www.ifo.de/DocDL/cesifo1_wp2607.pdf)
- [INSEE Première n°1939 (2023), 2,35 enfants par femme immigrée, 1,90 pour les descendantes, 1,86 pour les autres](https://www.insee.fr/fr/statistiques/6801884)
- [Jedwab, Johnson et Koyama, la peste noire et les villes : retour à la population d'avant en un à deux siècles, grâce aux migrations](https://cepr.org/voxeu/columns/pandemics-places-and-populations-evidence-black-death)
- [Encyclopedia of Population, histoire démographique des villes : Londres et Paris vivaient des arrivées, avec plus de décès que de naissances](https://www.encyclopedia.com/social-sciences/encyclopedias-almanacs-transcripts-and-maps/cities-demographic-history)
- [INSEE Première n°1294, Comptes de la Nation 2009 (reculs du PIB : 1975 -1,0 %, 1993 -0,9 %, 2009 -2,6 %)](https://www.insee.fr/fr/statistiques/1281253)

## Paramètres encore non sourcés

- `habitudes.reexamen` : chaque habitude est reconsidérée en moyenne tous les 5 ans
- `habitudes.culture.curiosite` : corrélation entre curiosité et sorties culturelles
- `habitudes.rencontres` : part des rencontres hors travail faites au club ou en sortie, pour ceux qui en ont
- `habitudes.trajet.kmParCarte` : largeur de la ville en kilomètres
- `habitudes.ecologie.curiosite` : lien établi (Soutter 2020, curiosité au premier rang), valeur approchée
- `habitudes.ecologie.trajet` : poids de l'intérêt pour l'écologie dans le choix de se passer de voiture
- `habitudes.ecologie.vote` : poids des raisons de voter pour des aménagements cyclables
- `habitudes.sciences.curiosite` : poids de la curiosité dans le choix d'une filière scientifique
- `habitudes.sciences.parent` : un parent scientifique augmente la note de la filière
- `habitudes.ia.generation` : l'usage suit l'année de naissance : les générations gardent leur aisance en vieillissant
- `migrations.tailleHabituelle` : à long terme (an 60 à 300), la ville garde en moyenne sa population de fondation
- `migrations.etranger` : part des ménages arrivants venus de l'étranger
- `migrations.raisons` : poids des raisons de partir ou de venir ; le sens est établi, pas la valeur
- `migrations.pionniers` : ménages par an attirés par les logements vides, même dans une ville déserte
- `fecondite.liensValeursSouhait` : corrélation entre valeurs traditionnelles et nombre d'enfants souhaité ; le sens est établi, pas la valeur
- `fecondite.auDelaDuSouhait` : quand le couple a déjà les enfants souhaités, les naissances (non prévues) tombent à 15 % du rythme habituel
- `histoire.recessionProfondeur` : baisse de la demande adressée aux entreprises qui vendent hors de la ville pendant une récession nationale
- `economie.ajustementEmploi` : part des sureffectifs licenciée chaque mois quand la demande d'un secteur baisse
- `decisions.offresEmploi` : nombre maximal d'offres comparées par un chômeur qui en reçoit
- `decisions.poidsSalaire` : note par unité de log-salaire dans le choix d'une offre
- `decisions.poidsReseau` : bonus d'une offre là où travaille un proche
- `decisions.achatPoidsFinancier` : note par part du revenu économisée en achetant plutôt qu'en louant
- `decisions.achatFamille` : bonus d'achat pour un couple avec enfants
- `decisions.dureeDetentionAns` : durée de détention sur laquelle l'acheteur étale les frais de notaire
- `decisions.vote` : poids des raisons de voter pour plus de bourses d'études
- `decisions.effetBourses` : hausse de la note des études supérieures quand une majorité vote les bourses
