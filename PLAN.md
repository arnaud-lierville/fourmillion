# Fourmillion — plan

Le comportement attendu est dans `SPECS.md` (§ = section).
Une étape à la fois. Une étape est finie quand ses critères sont remplis, que `npm test` et `npm run build` passent, que les cases sont cochées et qu'un commit est fait. Ensuite, s'arrêter et dire à Arnaud quoi essayer.

**État : étape 5 faite, étape 6 à faire.**

## À trancher

- [ ] Choix marqués ◆ dans `SPECS.md`. Sans réponse d'Arnaud, appliquer ce qui est écrit.

## Étape 0 — Socle

- [x] Lire le dépôt de référence : `package.json`, `renderer.ts`, `tooltip.ts`, `style.css`, `deploy.yml`.
- [x] Vite, TypeScript, Vitest, `.gitignore`, page vide au thème sombre, `git init`.

Critère : `npm run dev` affiche une scène vide ; tests et build passent.

## Étape 1 — Logique, sans écran

- [x] `model.ts` : éléments, collection, tirage avec graine, vérification de l'invariant.
- [x] `group.ts` : ordre à traiter, regroupement des voisins, rangement, ouverture (§3).
- [x] `box.ts` : grilles et dimensions pour b de 2 à 12 (§6).
- [x] `history.ts` : annuler, rétablir.

Critères :
- les cinq exemples du §3 sont des tests ;
- ranger puis ouvrir redonne les mêmes éléments ;
- une suite de 200 actions au hasard, pour plusieurs b et N, conserve toujours l'invariant.

## Étape 2 — Un cadre jouable

- [x] `place.ts` : dispersion initiale, pose des boîtes, éléments poussés, agrandissement du monde (§6).
- [x] `grid.ts`, `lasso.ts` : clic avec tolérance, lasso.
- [x] `renderer.ts` : objets, dessin propre à chaque ordre (§6), sélection, tracé du lasso.
- [x] `drag.ts` : déplacer un élément ou la sélection, éléments gênants poussés (§4).
- [x] `input.ts` : clic, lasso, déplacement, Entrée, Échap.

Critères :
- 347 se range entièrement en 3 boîtes de 100, 4 boîtes de 10 et 7 objets, à la souris ;
- pastille, boîte de 10, de 100 et de 1 000 se distinguent d'un coup d'œil, même en niveaux de gris ;
- glisser depuis le vide trace un lasso, glisser depuis un élément le déplace, sans confusion ;
- aucun chevauchement, vérifié par un test sur des parties complètes, avec des déplacements au hasard, pour 100, 1 000 et 10 000 objets, en base 10 et en base 2 ;
- un lasso de 7 objets ne range rien, et un second lasso complète la sélection.

**Point d'arrêt important** : Arnaud juge ici le dessin des boîtes, le lasso et le déplacement avant de continuer.

## Étape 3 — Confort et performance

- [x] Animation du rangement et de l'ouverture.
- [x] Double-clic pour ouvrir, annuler et rétablir.
- [x] Zoom, déplacement, vue d'ensemble.
- [x] Tactile : lasso et déplacement à un doigt, zoom à deux, double toucher.
- [x] Mesures avec 10 000 objets.

Critères : objectifs de performance du §9 mesurés et notés ici ; on peut lancer un lasso pendant une animation ; poser un second doigt pendant un lasso annule le lasso et zoome.

Mesures du 2026-12-20, 10 000 objets en base 10, Chrome sans fenêtre sur le Mac d'Arnaud, fenêtre 1400 × 850 (temps de calcul et d'envoi du dessin) :
- canevas fixe : 10 000 objets 2 à 2,5 ms (vue d'ensemble ou zoom × 4), 10 000 sélectionnés 5,5 ms, 1 000 boîtes 1,2 ms ;
- lasso : image du tracé (600 points) moins de 0,1 ms ; fin du lasso, qui est dedans : 4,8 ms ; index des éléments : 2,3 ms ;
- ranger 10 000 objets d'un coup (calcul et pose) : 15 ms, objectif 100 ms ;
- animation : préparation 3 ms, image 2,4 ms ; déplacement de 1 000 boîtes : 1,3 ms l'image.
Tout tient largement dans les 16 ms d'une image à 60 par seconde : Canvas 2D suffit.

## Étape 4 — Interface

- [x] Barre, icônes Lucide, infobulles.
- [x] Modale de réglages, conservation des réglages.
- [x] Tableau de comptage, compteur de sélection.
- [x] N masqué partout où il doit l'être (§5).
- [x] Signal de fin, plein écran, mise en page de 375 px à la vidéoprojection.

Critères : avec N masqué, rien à l'écran ni dans les textes accessibles ne le donne avant la fin ; l'app s'utilise sans souris, sauf le lasso, le choix et le déplacement d'un élément.

## Étape 5 — Cadres

- [x] De 1 à 4 cadres, cadre actif, échelle et zoom communs (§8).
- [x] Tirages indépendants, proches (« identiques » retiré).
- [x] Base propre à chaque cadre.

Critères : un objet mesure le même nombre de pixels dans tous les cadres, à tout moment ; annuler dans un cadre ne touche pas les autres ; 4 × 2 500 objets restent fluides.

## Étape 6 — Publication

- [x] README court, favicon.
- [x] Dépôt GitHub et GitHub Pages, après accord d'Arnaud.
- [ ] Essai sur tablette et en vidéoprojection.

## Plus tard, peut-être

- Liens tout prêts pour la classe (N, base et cadres dans l'adresse).
- « Aligner » : ranger les éléments de la collection finie du plus grand au plus petit.
- N jusqu'au million, avec WebGL.

## Journal

Décisions prises en cours de route : date, choix, raison.

- 2026-12-20 — L'ordre à traiter se juge dans la sélection, pas dans la collection.
- 2026-12-20 — Un lasso forme toujours autant de boîtes complètes que possible.
- 2026-12-20 — Objets et boîtes se déplacent à la main. Le point de départ du geste distingue lasso (vide) et déplacement (élément).
- 2026-12-20 — Chaque ordre a un dessin distinct, de plus en plus grand, qui suggère l'ordre.
- 2026-12-20 — Au rangement, les éléments en trop sont les plus éloignés du centre de la sélection ; chaque boîte part de l'élément le plus excentré et prend ses plus proches voisins. Raison : boîtes compactes, et le bord du lasso est souvent pris par mégarde.
- 2026-12-20 — Une boîte ouverte libère ses éléments en grille autour de son centre (remplace : « là où on les voyait », puisque les boîtes sont désormais fermées).
- 2026-12-20 — Annuler redonne la sélection d'avant l'action. Raison : corriger un lasso d'un clic.
- 2026-12-20 — Écarts et marges des boîtes : une part fixe plus une petite part de la taille du contenu (et non une part seule). Raison : en base 2, sur 14 ordres, les boîtes devenaient démesurées. Base 10 : barquette 2,3, caisse 1,15, palette 2,2, conteneur 1,15 (rapport des côtés). (Dépassé par les boîtes fermées, plus bas : il n'y a plus de marge intérieure.)
- 2026-12-20 — Déplacer : les éléments gênants ne s'écartent qu'au lâcher. Raison : geste fluide, rien ne bouge sans raison.
- 2026-12-20 — Densité de départ : environ 15 % du cadre couvert.
- 2026-12-20 — Agrandir le monde écarte les éléments du centre dans la même proportion : à l'écran, tout rétrécit sans bouger. La place libre se cherche à proximité ; au-delà, le monde s'agrandit. Raison : un rangement en base 2 de 10 000 objets passait de 10 s à moins de 50 ms.
- 2026-12-20 — Provisoire jusqu'à l'étape 4 : `?n=347&b=10&seed=1` dans l'adresse fixe N, la base et la graine.
- 2026-12-20 — Boîtes fermées : opaques, rien du contenu ne se voit ni ne se compte. Ordre lu à la silhouette, aux traits, à la couleur et à la taille ; emblème Lucide `package` commun à toutes. Surface ×√b par ordre (au moins ×1,6), indépendante du contenu. Raison : l'élève ne doit pas pouvoir recompter l'intérieur d'une boîte. L'animation de l'étape 3 montrera le remplissage et l'ouverture.
- 2026-12-20 — Rangement rapide au clavier : a range jusqu'au rang 1, z jusqu'au rang 2, e jusqu'au rang 3… (azertyuiop), sur toute la collection, en une seule action à annuler. Actif en développement seulement ; à décider pour la production, car il donne l'écriture de N d'un coup (§5).
- 2026-12-20 — Pavé tactile : pincer zoome, glisser à deux doigts déplace la vue ; la molette à crans zoome (détection approchée). Aussi : 0 pour la vue d'ensemble, + et −, bouton du milieu pour déplacer la vue.
- 2026-12-20 — Une même animation sert à tout changement de collection (rangement, ouverture, déplacement, annuler, rétablir) : les éléments rangés glissent à leur place dans la boîte puis s'effacent pendant qu'elle se ferme ; à l'ouverture, ils partent de son centre. Une animation interrompue repart de ce qu'on voit.
- 2026-12-20 — Ouvrir une boîte sort son contenu en désordre par défaut (au hasard autour du centre, sans chevauchement, inclinaisons au hasard) ; un réglage le sort en grille. Raison : demande d'Arnaud. En attendant la modale (étape 4), `?ouverture=grille` dans l'adresse.
- 2026-12-20 — Interface : barre en haut, tableau de comptage en bas (hauteur fixe, la scène ne bouge pas), compteur de sélection flottant au bas de la scène.
- 2026-12-20 — Fin de collection : le tableau passe au vert, N reste masqué ; « Afficher N » pour vérifier.
- 2026-12-20 — Rangement rapide (a, z, e…) : actif seulement quand N est affiché (toujours en développement).
- 2026-12-20 — « Recommencer » revient au même départ et s'annule ; « Nouveau tirage » tire un autre N.
- 2026-12-20 — Plein écran : icônes expand / shrink, pour ne pas confondre avec la vue d'ensemble (scan). L'adresse ?n=…&b=…&seed=… impose encore le premier tirage, sans être conservée.
- 2026-12-20 — Cadres : les N sont toujours différents ; le tirage « identiques » est retiré (il s'agit de comparer des collections différentes).
- 2026-12-20 — Base propre à chaque cadre : sélecteur « b = … » dans le cadre ; changer la base recommence ce cadre avec le même N.
- 2026-12-20 — « Nouveau tirage » retire tous les cadres ; les autres boutons et le clavier agissent sur le cadre actif.
- 2026-12-20 — Nombre de cadres : un bouton qui fait défiler 1 → 4 (icônes square, columns-2, columns-3, layout-grid).
- 2026-12-20 — Emblèmes de la logistique par rang (colis, lot, palette, conteneur, camion, train, cargo, entrepôt), avec ces noms dans les textes ; base 2 : `package` et « boîtes » partout ; icône aussi dans les silhouettes du tableau.
- 2026-12-20 — On transporte des œufs : objets dessinés en œufs ; échelle boîte (egg), carton, lot, palette, conteneur, camion, cargo, entrepôt ; textes « … de 100 œufs » ; base 2 : boîte puis lots.
- 2026-12-20 — « Afficher N » devient « Voir N » à trois niveaux : caché (tableau à « ? »), phrase (ordre au hasard, change à chaque geste, remplace le tableau), tableau (tous les nombres). Plus de « N = … ».
- 2026-12-20 — Rangement rapide toujours actif ; bouton « Tout ranger » (wand-sparkles) avec un menu des rangs de la base (icône, nom, touche).
- 2026-12-20 — Barre en 375 px : boutons de 30 px pour tenir sur une ligne.
- 2026-12-20 — « Voir » à quatre niveaux dans un menu (rien, tableau à « ? », phrase, tableau) avec la case « Compteur de sélection » ; la section Affichage et « Voir N » quittent la modale. Au niveau rien : la scène prend la place du bas du cadre, et la fin colore le contour du cadre.
- 2026-12-20 — Phrase : bouton « Ordonner » (du plus grand rang au plus petit, jusqu'au prochain geste) ; en base 2, « 1 lot de 8 ». Modale : « choisir N », champ « N (écrit en base dix) » ; listes avec le chevron Lucide.
- 2026-12-20 — Menu « Tout ranger » : noms courts sans nombre (« jusqu'aux cartons »), sauf en base 2 (« jusqu'aux lots de 8 »).
- 2026-12-20 — Paramètres par défaut choisis par Arnaud : jusqu'à 3 000 (nouveau cran, tranche 1 001 à 3 000 ; « jusqu'à 10 000 » devient 3 001 à 10 000), base 10, Voir : rien, compteur affiché, ouverture en désordre, 2 cadres, même base, tirage proches. Les réglages déjà conservés dans un navigateur sont gardés.
- 2026-12-20 — Base : « boîtes de [b] œufs » au lieu de « b = », dans chaque cadre et dans la modale (« lot de » écarté : c'est le nom du rang 3).
- 2026-12-20 — Question d'accueil au centre de l'écran : « Qui a le plus d’œufs ? » (plusieurs cadres), « Combien y a-t-il d’œufs ? » (un seul), à chaque nouvelle partie ; elle s'efface au premier geste, sans délai automatique. Raison : demande d'Arnaud, poser l'enjeu de la comparaison.
- 2026-12-20 — Question d'accueil sur une étiquette sombre presque opaque, bordée. Raison : sans fond, les œufs clairs se mêlaient aux lettres.
- 2026-12-20 — Bouton Aide (`info`, touche « ? ») tout à droite : modale courte pour l'élève, sans rien qui dévoile N ni raccourci de rangement. Icône `info` et non « ? », déjà pris par le niveau « tableau à ? ». Barre en 375 px : boutons de 28 px pour faire place au douzième.
- 2026-12-20 — Licence MIT, au nom d'Arnaud Lierville. Raison : app de classe faite pour circuler librement.
- 2026-12-20 — Mode clair / sombre : celui du système jusqu'au premier choix, puis conservé ; bouton soleil/lune entre Réglages et Aide ; scène avec sa palette claire (œufs roux, boîtes plus foncées). Barre en 375 px : boutons de 26 px pour 13 boutons.
- 2026-12-20 — Publication : dépôt arnaud-lierville/fourmillion, GitHub Pages par GitHub Actions (tests puis build à chaque push sur main), workflow repris du dépôt de référence.
