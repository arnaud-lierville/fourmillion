# Fourmillion

Des centaines ou des milliers d'œufs à l'écran. Combien y en a-t-il ? Pour le savoir, on les range dans des boîtes de 10 au lasso, puis les boîtes dans des cartons de 10 boîtes, et ainsi de suite. Une fois tout rangé, les boîtes et les œufs qui restent donnent l'écriture du nombre.

Pour la classe : au tableau, sur ordinateur ou sur tablette. Avec plusieurs cadres, la question devient « Qui a le plus d’œufs ? ».

- Le nombre est tiré au hasard et reste caché ; on peut le choisir dans les réglages.
- Bases de 2 à 12 ; jusqu'à 4 cadres à comparer ; jusqu'à 10 000 œufs en tout.
- Le menu « Voir » choisit ce que montre le bas de chaque cadre : rien, un tableau à « ? », une phrase ou le tableau complet.
- Bouton d'aide (touche « ? ») pour les gestes.

## Développement

TypeScript sans framework, Vite, Vitest, Canvas 2D, aucune dépendance à l'exécution.

```sh
npm install
npm run dev     # serveur local
npm test        # tests
npm run build   # site statique dans dist/
```

Le comportement attendu est décrit dans [`SPECS.md`](SPECS.md), les étapes dans [`PLAN.md`](PLAN.md).

## Licence et crédits

Code sous licence [MIT](LICENSE), © 2026 Arnaud Lierville.


Icônes [Lucide](https://lucide.dev) (licence ISC), recopiées de la source officielle.
