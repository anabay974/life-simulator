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
- **Timelines immuables** : une timeline est définie par une ville de départ, une population, une vitesse (ex. 1 h réelle = 10 jours), un destin tiré au hasard et une heure de départ. Pas de pause, pas de modification. Le passé reste fixe : à la réouverture, la même histoire est rejouée jusqu'au jour courant.
- **Comparaison** : « Même ville, autre destin » relance la même population de départ avec un autre tirage, pour mesurer la part du hasard. Courbes superposées (population, chômage, Gini, bien-être, valeurs, mobilité sociale…).

## Fichiers

- `engine.js` : moteur de simulation, utilisable aussi sous Node.
- `index.html` : interface (carte, fiche individu, chronique, histoire, statistiques, gestion des timelines).

## Limites

Les coefficients sont des ordres de grandeur choisis à la main, pas encore sourcés. Prochaine étape : les remplacer par des valeurs issues d'études (INSEE, sociologie de la mobilité, démographie historique).

## Temps réel vs accéléré

Chaque timeline a son propre destin, donc deux timelines divergent toujours, même avec la même ville. Pour savoir si la vitesse influe, il faut comparer plusieurs timelines par vitesse et vérifier si l'écart entre vitesses dépasse l'écart dû au seul hasard. Dans ce POC, la vitesse ne change pas les règles ; elle ne pourra compter que si des entrées extérieures suivent le temps réel (interventions du joueur, données réelles, événements datés).
