# Simulateur de société (POC)

Prototype technique d'un « jeu » où l'on regarde une société humaine vivre de façon autonome, à l'échelle d'une petite ville.

## Lancer

Aucune installation : ouvrir `index.html` dans un navigateur (ou servir le dossier, par exemple `python3 -m http.server`).

## Ce que fait le POC

- **Habitants** : sexe, âge, classe sociale, diplôme, santé, patrimoine, traits (sociabilité, ambition), famille, biographie.
- **Vie autonome** : école, études, emploi et chômage, couple, mariage, séparation, naissances, maladie, retraite, décès, héritage, mobilité sociale.
- **Ville** : trois quartiers (populaire, moyen, aisé) et des lieux de travail ; les habitants se déplacent selon l'heure simulée.
- **Timelines immuables** : une timeline est définie par une graine, une population, une vitesse (ex. 1 h réelle = 10 jours) et une heure de départ. Le jour simulé se déduit de l'heure réelle : pas de pause, pas de modification. À la réouverture, l'histoire est recalculée jusqu'au jour courant.
- **Comparaison** : courbes de plusieurs timelines superposées (population, chômage, Gini, bien-être…).

## Fichiers

- `engine.js` : moteur de simulation, déterministe (même graine + même nombre de jours = même monde), utilisable aussi sous Node.
- `index.html` : interface (carte, fiche individu, chronique, statistiques, gestion des timelines).

## Modèle actuel (à calibrer)

- Mortalité : loi de Gompertz, modulée par sexe, classe et santé.
- Reproduction sociale : accès aux études supérieures selon la classe d'origine et l'ambition.
- Couples : homogamie d'âge et de classe ; séparation plus probable en cas de stress financier.
- Économie : cycle de 8 ans et récessions aléatoires ; rendement du patrimoine.

Les coefficients sont des ordres de grandeur choisis à la main, pas encore sourcés. Prochaine étape : les remplacer par des valeurs issues d'études (INSEE, sociologie de la mobilité, démographie).

## Temps réel vs accéléré

Le moteur étant déterministe, deux timelines de même graine donnent la même histoire à jour simulé égal, quelle que soit leur vitesse. Pour que la vitesse réelle influe, il faudra des entrées extérieures liées au temps réel (interventions, données réelles, événements datés).
