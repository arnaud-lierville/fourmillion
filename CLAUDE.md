# Fourmillion

App web statique : grouper N objets par b, au lasso, jusqu'à lire l'écriture de N.

- `SPECS.md` : ce que fait l'app. Il fait autorité ; en cas de doute ou de contradiction, demander.
- `PLAN.md` : les étapes. Lire son état avant de commencer.

## Méthode

- Une seule étape à la fois, puis s'arrêter et dire quoi essayer.
- Avant de coder une étape, poser en une fois les questions qui changent le résultat, avec une recommandation. S'il n'y en a pas, le dire et commencer.
- Si une décision change le comportement, mettre à jour `SPECS.md` et le journal de `PLAN.md` dans le même commit.

## Commandes

`npm run dev` · `npm test` · `npm run build`

## Conventions

- Identifiants en anglais, commentaires et interface en français, petits modules.
- Aucune dépendance à l'exécution, pas de framework, sans accord préalable.
- La logique (`model`, `group`, `box`, `place`, `history`) n'importe rien du DOM.
- Pas de `Math.random()` dans la logique : utiliser le générateur à graine.
- Icônes Lucide recopiées depuis la source officielle, jamais redessinées de mémoire.
