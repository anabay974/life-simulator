# Simulateur de société (POC)

Prototype technique d'un « jeu » où l'on regarde une société humaine vivre de façon autonome, à l'échelle d'une petite ville.

## Lancer

Aucune installation : ouvrir `index.html` dans un navigateur (ou servir le dossier, par exemple `python3 -m http.server`).

## Ce que fait le POC

- **Habitants** : sexe, âge, classe sociale, diplôme, santé, patrimoine, personnalité (ouverture, conscienciosité, extraversion, anxiété, ambition), valeurs plus ou moins traditionnelles, famille, proches, biographie.
- **Choix non écrits d'avance** : chaque décision (études, emploi, couple, mariage, enfants, séparation, départ du foyer) est un tirage dont la probabilité dépend de l'origine sociale, de la personnalité, des valeurs, de l'entourage et du contexte historique.
- **Rencontres** : les habitants se croisent au travail, à l'école, à l'université, dans leur quartier. Les liens se créent et s'usent ; ils servent à trouver un conjoint, un emploi (force des liens faibles) et influencent l'orientation et les valeurs.
- **Culture** : valeurs transmises par les parents et l'air du temps, puis influencées par les proches. Elles pèsent sur mariage, divorce, fécondité, études et emploi des femmes.
- **Histoire** : récessions, prospérité, épidémies, réformes éducatives, libéralisation ou retour aux traditions, tirés au sort chaque année.
- **Chance** : promotions, héritages, loto, accidents, cambriolages, mauvais placements.
- **Ville** : trois quartiers (populaire, moyen, aisé) et des lieux de travail ; les habitants se déplacent selon l'heure simulée.
- **Vue 3D** : bouton « Visiter en 3D ». Ville stylisée avec cycle jour/nuit, caméra libre (clavier et souris, ou joystick et gestes tactiles), fiche en touchant un habitant ou un bâtiment, et bouton « Suivre ». La 3D lit la simulation sans la modifier. Les habitants y marchent à allure normale : une journée montrée dure 18 minutes réelles, donc quand la timeline va plus vite, seule une partie des journées est montrée. Les habitants vont au travail ou en cours, font des courses, se promènent, rendent visite à de vrais proches et emmènent leurs jeunes enfants à l'école ; la fiche 3D liste leur journée. Horaires, chemins, sorties et circulation sont une mise en scène, sans effet sur l'histoire.
- **Migrations** : départs, arrivées et retours choisis par les ménages, pour que la ville vive sur des siècles sans s'éteindre. L'état des villes est gardé dans le navigateur, pour rouvrir la page sans tout recalculer.
- **Sport, loisirs, écologie, sciences et technologie** : sport régulier, sorties culturelles, trajet vers le travail, filière scientifique, usage de l'IA et vote sur les pistes cyclables sont des décisions des habitants, avec des effets sur la santé, les rencontres et les salaires. Sources et hypothèses dans `CALIBRATION.md`.
- **Météo dans l'histoire** : le froid, la chaleur et les canicules agissent sur les décès selon l'âge, la santé et l'entourage, et la pluie sur les rencontres du quartier. Effets et fréquence des canicules tirés d'études et des relevés de Nantes, recalés sur les chiffres français (voir `CALIBRATION.md`).
- **Météo, nuit et week-ends (vue 3D)** : le même temps que dans l'histoire ; soleil, pluie, orage, neige, brouillard, vent et canicule tirés selon le mois d'après les moyennes de Nantes (Météo-France) ; parapluies, pas pressé, sorties décalées ou annulées selon l'âge, la santé et la personnalité ; équipes de nuit, sorties du soir, week-ends réglés sur l'INSEE. Sources dans `ville3d.js`, `calibration.js` et dans la page.
- **Timelines immuables** : une timeline est définie par une ville de départ, une population, une vitesse (ex. 1 h réelle = 10 jours), un destin tiré au hasard et une heure de départ. Pas de pause, pas de retour en arrière. Le passé reste fixe : à la réouverture, la même histoire est rejouée jusqu'au jour courant.
- **Modifier une personnalité** : choisir un habitant (plan, recherche ou 3D), puis « Modifier la personnalité » dans sa fiche. Cinq traits se règlent de 0 à 100 : ouverture, conscienciosité, extraversion, anxiété, ambition. Le changement prend effet le jour où il est fait et pèse sur les décisions suivantes ; le passé ne change pas. Il est enregistré avec la timeline, donc rejoué au même jour si l'histoire est recalculée, et noté dans la biographie et la chronique. « Même ville, autre destin » repart de la ville d'origine, sans ces modifications.
- **Comparaison** : « Même ville, autre destin » relance la même population de départ avec un autre tirage, pour mesurer la part du hasard. Courbes superposées (population, chômage, Gini, bien-être, valeurs, mobilité sociale…).
- **Une même personne dans deux sociétés** : pour deux timelines de même ville et de même population (ou une timeline et une autre histoire tirée au hasard), la page rejoue les deux histoires, suit un habitant présent à la fondation et compare ses deux vies. Elle mesure ensuite l'effet des événements marquants : elle repart de l'état de la ville juste avant et juste après chacun, rejoue la suite jusqu'à 40 fois avec d'autres hasards, et n'annonce un effet que s'il est net (Mann et Whitney, seuil de 3,5 écarts-types). Rien n'est joué au-delà du jour comparé.

## Fichiers

- `calibration.js` : toutes les données réelles utilisées (valeur, source, lien) et les paramètres internes ajustés.
- `calibrate.js` : script de calibration (`node calibrate.js`). Il fait tourner des villes de test, compare aux statistiques réelles, ajuste les paramètres et régénère `CALIBRATION.md`.
- `CALIBRATION.md` : tableau réel vs simulé pour chaque indicateur, avec ses sources.
- `meteo.js` : temps de chaque jour (climat de Nantes), partagé par le moteur et la vue 3D.
- `engine.js` : moteur de simulation, utilisable aussi sous Node.
- `comparer.js` : comparaison d'une même personne dans deux sociétés et mesure des causes (page, Web Worker ou Node). Lit le moteur sans le modifier.
- `rendu3d.js` : matières, lumière du ciel, nuages, mer, collines, arbres, brins d'herbe et voitures de la vue 3D.
- `matieres/` : photos de vraies matières (enduit, brique, tuile, herbe, bitume…), domaine public (CC0), de [ambientCG](https://ambientcg.com) et [Poly Haven](https://polyhaven.com) ; détail dans `matieres/SOURCES.md`.
- `personnages3d.js` : chargement et animation des habitants de la vue 3D.
- `personnages/` : 39 personnages et leurs mouvements, tirés de la bibliothèque [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (licence MIT, © Microsoft, texte joint), allégés pour le navigateur.
- `ville3d.js` : vue 3D (ville, trajets, caméra). Utilise [three.js](https://threejs.org) r159, téléchargé à l'ouverture de la vue ; il faut donc une connexion pour la 3D.
- `foule3d.js` : déplacements à pied de la vue 3D ; les passants contournent les obstacles et les voitures arrêtées, et s'évitent entre eux.
- `index.html` : interface (carte, fiche individu, chronique, histoire, statistiques, gestion des timelines, sources).

## Calibration

Le moteur n'utilise plus de coefficients choisis à la main pour ses décisions principales. Les cibles viennent de l'INSEE, de la DEPP, du Céreq, de l'INED et de méta-analyses (Holt-Lunstad 2010 sur les liens sociaux et la mortalité, Roberts et al. 2007 sur la personnalité). L'économie des ménages suit aussi des données publiées : taux d'épargne par niveau de vie (INSEE), loyers (SDES), crédit immobilier (Banque de France, HCSF), rendements du patrimoine et leur hétérogénéité durable (Jordà et al. 2019, Fagereng et al. 2020), fiscalité du patrimoine. Voir `CALIBRATION.md` pour le détail et la liste des paramètres encore non sourcés.

## Temps réel vs accéléré

Chaque timeline a son propre destin, donc deux timelines divergent toujours, même avec la même ville. Pour savoir si la vitesse influe, il faut comparer plusieurs timelines par vitesse et vérifier si l'écart entre vitesses dépasse l'écart dû au seul hasard. Dans ce POC, la vitesse ne change pas les règles ; elle ne pourra compter que si des entrées extérieures suivent le temps réel (interventions du joueur, données réelles, événements datés).
