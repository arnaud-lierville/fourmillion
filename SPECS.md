# Fourmillion — spécifications

Ce document dit **ce que fait l'app**. L'ordre de réalisation est dans `PLAN.md`.
Les choix marqués ◆ ont été proposés par Claude et peuvent encore changer.

## 1. Principe

Un grand nombre N d'objets fourmille à l'écran. Pour savoir combien il y en a, l'élève les groupe par 10, puis groupe les groupes par 10, et ainsi de suite. À la fin, les boîtes et les objets restants donnent l'écriture de N.

Usages : projection au tableau, ordinateur, tablette.

## 2. Vocabulaire

| Terme | Sens | Dans le code |
|---|---|---|
| objet | une pastille | `Item` d'ordre 0 |
| boîte | b éléments du même ordre, rangés | `Item` d'ordre ≥ 1 |
| élément | objet ou boîte | `Item` |
| ordre | 0 pour un objet, 1 pour une boîte de b, 2 pour une boîte de b²… | `order` |
| libre | qui n'est dans aucune boîte | présent dans `Collection.items` |
| cadre | une zone de la scène avec sa collection | `Panel` |

## 3. Rangement

Tout se juge **dans la sélection**, jamais sur le reste de la collection. Un ordre y est *fini* s'il compte moins de b éléments sélectionnés.

1. Prendre le plus petit ordre **non fini** de la sélection.
2. Former **autant de boîtes complètes que possible** avec les éléments de cet ordre, en regroupant des voisins.
   Les éléments en trop restent libres : ce sont les plus éloignés du centre de la sélection, souvent pris par mégarde au bord du lasso. Puis, tant qu'il en reste, l'élément le plus excentré forme une boîte avec ses b − 1 plus proches voisins.
3. Vider la sélection.
4. Un geste traite un seul ordre, sans cascade.

Si tous les ordres sont finis, rien n'est rangé et la sélection est conservée pour être complétée.

Exemples de référence (b = 10), à reprendre tels quels dans les tests :

| Sélection | Ordre traité | Résultat |
|---|---|---|
| 7 objets | aucun | inchangé |
| 23 objets | 0 | 3 objets, 2 boîtes de 10 |
| 17 objets, 12 boîtes de 10 | 0 | 7 objets, 13 boîtes de 10 |
| 7 objets, 12 boîtes de 10 | 1 | 7 objets, 2 boîtes de 10, 1 boîte de 100 |
| 7 objets, 4 boîtes de 10, 3 boîtes de 100 | aucun | inchangé |

**Ouvrir une boîte** libère ses b éléments, de l'ordre juste en dessous. Une boîte de 100 redonne 10 boîtes de 10. Par défaut, ils sortent en désordre : au hasard autour du centre de la boîte, sans se chevaucher, chacun incliné au hasard. Un réglage les sort plutôt en grille, avec l'inclinaison de la boîte. Ils prennent plus de place qu'elle, donc les voisins s'écartent.

**Collection finie** : il reste moins de b éléments libres de chaque ordre.

**Invariant** : après toute action, la somme des b^ordre des éléments libres vaut N.

## 4. Gestes

| Action | Souris et clavier | Tactile |
|---|---|---|
| Sélectionner, désélectionner | clic | toucher |
| Lasso | glisser depuis le vide | glisser à un doigt depuis le vide |
| Déplacer un élément | glisser depuis l'élément | glisser à un doigt depuis l'élément |
| Lasso forcé, où que l'on parte | Maj + glisser | — |
| Ranger | fin du lasso, ou Entrée | fin du lasso, ou bouton |
| Ouvrir une boîte | double-clic | double toucher |
| Vider la sélection | Échap, ou clic dans le vide | toucher dans le vide |
| Zoomer, se déplacer | molette ; pavé tactile : pincer, glisser à deux doigts ; Espace + glisser, ou bouton du milieu | deux doigts |
| Vue d'ensemble, zoomer, dézoomer | 0 ; + ; − | — |
| Annuler, rétablir | Ctrl/Cmd + Z ; Ctrl/Cmd + Maj + Z | boutons |

- Le lasso est à main levée et se ferme tout seul. Un élément est pris si son centre est dedans.
- Le lasso ajoute à la sélection en cours, puis tente le rangement. Un clic ne range jamais : il faut Entrée ou le bouton.
- Le clic vise l'élément le plus proche, dans une tolérance de 12 px (22 px au doigt). ◆ Au-delà, c'est le vide.
- Un glissement de moins de 6 px compte comme un clic. ◆
- Le double-clic ne change pas la sélection : ses deux clics s'annulent.
- La molette de souris à crans zoome autour du pointeur. Sur un pavé tactile, pincer zoome et glisser à deux doigts déplace la vue. Le navigateur ne distingue pas toujours les deux : la détection est approchée.
- Le zoom va de la vue d'ensemble à un objet de 90 px ; le monde ne sort pas du cadre plus que nécessaire.
- Poser un second doigt pendant un lasso ou un déplacement l'abandonne, et on zoome.
- Une boîte se sélectionne en bloc, jamais son contenu.

**Déplacer.**
- Glisser un élément non sélectionné le déplace seul, sans changer la sélection. Glisser un élément sélectionné déplace toute la sélection. ◆
- Déplacer ne range jamais. Poser un élément sur une boîte ne le met pas dedans. ◆
- L'élément reste où on le pose, et ceux qui gênent sont poussés à côté. Il ne sort pas de son cadre.
- Pendant le glissement, l'élément passe par-dessus les autres : ceux qui gênent ne s'écartent qu'au lâcher.
- Un déplacement s'annule comme un rangement.
- Annuler redonne aussi la sélection d'avant l'action : après un lasso qui a trop pris, on retire les éléments en trop d'un clic, puis Entrée.
- Pour déplacer, il faut partir exactement de l'élément, sans la tolérance du clic : le lasso reste ainsi facile à lancer dans une collection dense. ◆
- Un élément qui mesure moins de 12 px à l'écran (24 px au doigt) ne se déplace pas : le geste trace un lasso. Il suffit de zoomer pour le déplacer. ◆

## 5. Ne pas dévoiler N

N est masqué par défaut. Or un compteur exact le trahirait : au départ, « 347 objets libres » donne la réponse, et un lasso autour de tout aussi. Donc, **tant que N est masqué** : ◆

- dans le tableau de comptage, une colonne affiche « ? » tant qu'il reste au moins b éléments libres de cet ordre, puis leur nombre ;
- le compteur de sélection affiche « 7 / 10 », puis « au moins 10 » ;
- aucun texte accessible, titre de page ou message ne contient N.

**Voir**, quatre niveaux, choisis dans un menu sous le bouton de la barre (l'icône du bouton est celle du niveau) ; « N = … » ne s'affiche jamais :

| Niveau | Bas de chaque cadre | Icône |
|---|---|---|
| rien (par défaut) | aucun repère : le bas du cadre disparaît, la scène prend la place | `eye-off` |
| tableau à « ? » | le tableau ci-dessus | `circle-question-mark` |
| phrase | une phrase à la place du tableau : « 2 cartons [icône] et 3 œufs [icône] et 1 camion [icône] » | `message-square-text` |
| tableau | le tableau avec tous ses nombres, même 370 lots non rangés | `table` |

- Le même menu porte, sous un trait, la case « Compteur de sélection ». Ni l'un ni l'autre n'est dans la modale de réglages.
- La phrase donne chaque rang présent (rangs à 0 omis), son nombre, son nom accordé (1 œuf, 3 œufs) et son icône dans la couleur du rang. L'ordre des termes est tiré au hasard et change à chaque geste qui modifie la collection ; elle vaut toujours N. En base 2, les lots portent leur contenance (« 1 lot de 8 »).
- Un bouton « Ordonner » (`arrow-down-wide-narrow`) suit la phrase : il la range du plus grand rang au plus petit, comme l'écriture de N, jusqu'au prochain geste qui change la collection.
- Aux niveaux phrase et tableau, le compteur de sélection donne les nombres exacts ; aux niveaux rien et tableau à « ? », « 7 / 10 » puis « au moins 10 ».

## 6. Formes et disposition

**Des boîtes fermées.** Une boîte est opaque : on ne voit rien de son contenu, à aucun zoom, et rien ne permet de le dénombrer. On sait qu'elle contient b éléments parce qu'on l'a vue se remplir, et on peut l'ouvrir.

**Reconnaître l'ordre d'un coup d'œil.** Un objet et chaque sorte de boîte ont un dessin différent, de plus en plus grand, qui suggère l'ordre. En base 10 : ◆

| Ordre | Valeur | Silhouette | Contour |
|---|---|---|---|
| 0 | 1 | pastille ronde | aucun |
| 1 | 10 | barquette allongée, coins très arrondis | 1 trait |
| 2 | 100 | caisse presque carrée | 2 traits |
| 3 | 1 000 | grande palette allongée, coins peu arrondis | 3 traits |
| 4 | 10 000 | conteneur presque carré, coins droits | 4 traits |

- Quatre indices concordent : la taille, la silhouette, le nombre de traits et la couleur (aplat opaque). Aucun nombre n'est écrit sur les boîtes.
- On transporte des œufs. Les objets sont des œufs : petits ovales couleur coquille, pointus vers le haut (un rond quand ils font moins de 3 px). On les attrape dans le même cercle qu'avant.
- Au centre de chaque boîte, un emblème de la logistique, dans la couleur de l'ordre ; il disparaît quand la boîte est trop petite à l'écran. Une icône Lucide par rang, et son nom dans les textes (tableau, compteur, lecteurs d'écran), suivi du nombre d'œufs contenus (« 4 cartons de 100 œufs ») :

  | Rang | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
  |---|---|---|---|---|---|---|---|---|
  | Nom | boîte (d'œufs) | carton | lot | palette | conteneur | camion | cargo | entrepôt |
  | Icône | `egg` | `package` | `boxes` | `forklift` | `container` | `truck` | `ship` | `warehouse` |

- Huit rangs suffisent dès la base 3 (au plus 8 rangs avec 10 000 objets). En base 2 (jusqu'à 13 rangs) : boîtes de 2 œufs au rang 1, puis des lots à tous les rangs au-dessus (« lots de 4 œufs », « lots de 8 œufs »…).
- La silhouette de chaque ordre, dans le tableau et le compteur, porte aussi l'icône : dedans si elle y tient, sinon au-dessus.
- La taille ne vient pas du contenu : la surface est multipliée par √b à chaque ordre (au moins par 1,6), et toutes les boîtes d'un même ordre sont identiques. En base 10, le conteneur fait environ 10 fois la largeur d'un objet.
- Les proportions suivent la grille du contenu (ci-dessous). Au-delà de l'ordre 4, le nombre de traits reste à 4 : la taille et la couleur prennent le relais.

**Grille du contenu.** Elle ne se voit pas : c'est là que les éléments vont se ranger pendant l'animation, et là qu'ils sortent à l'ouverture si le réglage le demande. 5 × 2 pour b = 10. Pour les autres bases, la grille exacte la plus proche du carré (4 × 3 pour 12, 3 × 3 pour 9), ou deux rangées inégales pour 5, 7 et 11 (3 + 2, 4 + 3, 6 + 5). Le sens de la grille alterne d'un ordre à l'autre, pour que les boîtes restent compactes.

**Les objets au départ.** Répartis au hasard dans le cadre, sans chevauchement ni alignement visible. Ils couvrent environ 15 % du cadre : le lasso passe entre eux, et les boîtes ont de quoi se poser.

**Les nouvelles boîtes.**
- Chacune se pose au plus près du centre des éléments qu'elle range, inclinée de quelques degrés au hasard (± 12°). ◆
- Pas de chevauchement. Si des éléments gênent, ils sont poussés vers la place libre la plus proche. Un élément ne bouge de lui-même que dans ce cas, ou quand on en pose un autre sur lui.
- S'il n'y a vraiment plus de place, le monde s'agrandit (léger dézoom) dans tous les cadres : les éléments s'écartent du centre dans la même proportion. À l'écran, rien ne bouge, tout rétrécit un peu.

**L'échelle.** Un objet a la même taille dans tous les cadres. C'est le cadre le plus contraint qui la fixe. Le zoom est commun, le déplacement est propre à chaque cadre.

## 7. Interface

**Barre** (en haut) : nouveau tirage, recommencer, nombre de cadres, ranger, annuler, rétablir, vue d'ensemble, voir (menu à 4 niveaux), plein écran, réglages, mode clair/sombre, aide. « Tout ranger » (baguette, `wand-sparkles`) suit « Ranger ».

- **Question d'accueil** : à chaque nouvelle partie (arrivée, nouveau tirage, changement du nombre de cadres, réglages qui recommencent tous les cadres), une question s'affiche au centre de l'écran, en gros, par-dessus la scène : « Qui a le plus d’œufs ? » avec plusieurs cadres, « Combien y a-t-il d’œufs ? » avec un seul. Elle ne bloque rien et s'efface au premier geste dans un cadre, au premier bouton qui agit sur un cadre ou à la première touche ; jamais d'elle-même. Pas sur « Recommencer » ni sur le changement de base d'un cadre : c'est la même collection.
- « Recommencer » revient aux objets de départ, au même endroit. C'est une action comme une autre : elle s'annule, sans confirmation. « Nouveau tirage » tire un autre N.
- **Tableau de comptage** (en bas) : une colonne par ordre, du plus grand présent jusqu'aux objets, chacune sous la silhouette de son ordre. Il se lit comme l'écriture de N.
- **Compteur de sélection** : il flotte au bas de la scène, une pastille par ordre sélectionné (« 7 / 10 », « au moins 10 »).
- **Tout ranger** (toujours actif) : le bouton ouvre un menu, une ligne par rang de la base du cadre actif, avec son icône et sa touche : « jusqu'aux cartons   z ». Sans nombre, sauf en base 2 (« jusqu'aux lots de 8 »). Il range tout le cadre actif jusqu'à ce rang (ou au plus haut possible), et s'annule. Le menu liste tous les rangs de la base, pas seulement ceux que N atteint, pour ne rien trahir. Au clavier : a, z, e, r, t… (rangs 1, 2, 3…), et dans le menu flèches, Entrée, Échap.

- **Mode clair / sombre** : au départ celui du système (et il le suit) ; le bouton (icône Lucide du mode où il mène : `sun` en sombre, `moon` en clair) bascule, et ce choix est conservé dans le navigateur. En clair : fond gris très clair, œufs roux, boîtes de la même teinte par rang en plus foncé ; la sélection reste bleue, la fin verte.
- **Aide** (bouton `info` tout à droite, touche « ? ») : une modale courte pour l'élève, tutoyé : le but (ranger les œufs dans des boîtes pour savoir combien il y en a), les quatre étapes (entourer, se ranger, ranger les boîtes, lire), une ligne pour plusieurs cadres, un tableau des gestes. Ni N, ni nombre, ni « Tout ranger », ni ses touches, ni le menu « Voir ». Elle se ferme par la croix, Échap ou un clic à côté.

**Modale de réglages** (élément `<dialog>`, jamais `alert` ni `confirm`) :

| Réglage | Choix | Par défaut |
|---|---|---|
| Plage de tirage | jusqu'à 100, 1 000, 3 000 ou 10 000 ; ou choisir N (écrit en base dix) | jusqu'à 3 000 |
| Base b | de 2 à 12 | 10 |
| Même base dans tous les cadres | oui, non | oui |
| Tirage des cadres | indépendants, proches | proches |
| Ouverture d'une boîte | en désordre, en grille | en désordre |

- Nombre de cadres (bouton de la barre) : 2 par défaut. Compteur de sélection (menu « Voir ») : affiché par défaut.
- Les réglages, et les choix du menu « Voir », sont conservés dans le navigateur.
- Changer N, la base commune ou le tirage des cadres recommence tous les cadres ; la modale le dit avant de valider.

**Tirage.**
- Au hasard dans la tranche de la plage : 20 à 100, 101 à 1 000, 1 001 à 3 000, 3 001 à 10 000. Si la limite des cadres tombe sous la tranche (4 cadres jusqu'à 10 000), on prend la tranche du dessous : 1 001 à 2 500.
- Le total des cadres ne dépasse pas 10 000 objets : avec 2 cadres, N va jusqu'à 5 000, avec 4 jusqu'à 2 500. ◆
- Les N des cadres sont toujours différents : il s'agit de comparer des collections différentes, rangées par regroupements successifs.
- « Proches » : même nombre de chiffres, et deux chiffres échangés (1 304 et 1 340) ou un écart d'au plus 5 %. Avec un N choisi, il va au premier cadre et les autres en sont proches.

**Fin de collection** : signal visuel discret, sans confettis ni score : le tableau de comptage passe au vert, avec un halo bref. Il se lit alors comme l'écriture de N en base b. N reste caché s'il l'était : c'est l'élève qui lit l'écriture ; « Voir N » permet de vérifier. La phrase passe aussi au vert ; au niveau « rien », c'est le contour du cadre. Les colonnes contiennent des nombres (10 et 11 possibles en base 12), jamais de lettres.

**Apparence.**
- Thème sombre du dépôt de référence, lisible en vidéoprojection.
- Chaque ordre a sa couleur, en plus de sa forme (§6). Les petites bases donnent beaucoup d'ordres (14 tailles, de 0 à 13, pour 10 000 en base 2) : les couleurs se répètent par cycle.
- Rangement animé en moins de 600 ms, sans bloquer le geste suivant : les éléments glissent dans la boîte, puis elle se ferme. À l'ouverture, ils ressortent. `prefers-reduced-motion` supprime l'animation.
- Icônes Lucide uniquement, recopiées depuis la source officielle. Infobulle et nom accessible sur chaque bouton.
- Textes en français, espace insécable dans les grands nombres (3 407).

## 8. Cadres

- Paysage : côte à côte pour 2 et 3 cadres, 2 × 2 pour 4. Portrait : empilés, 2 × 2 pour 4.
- Chaque cadre a sa collection, sa sélection et son historique. Un lasso ne sort pas de son cadre.
- Le nombre de cadres se choisit avec un bouton de la barre, qui passe de 1 à 2, 3, 4, puis 1 ; son icône montre la disposition.
- Le clavier et les boutons agissent sur le dernier cadre utilisé, qui est signalé. « Nouveau tirage » fait exception : il retire tous les cadres ensemble.
- Si les bases diffèrent (« Même base dans tous les cadres : non »), chaque cadre affiche en haut à gauche « [œuf] boîtes de [10 ▾] œufs » ; changer la base recommence ce cadre, avec le même N. La base commune, dans la modale, a la même forme, sans « b = ».
- Changer le nombre de cadres conserve les collections encore affichées, sauf celles qui dépassent la nouvelle limite : elles sont retirées au sort.

## 9. Technique

- Stack de https://github.com/arnaud-lierville/prime-factor-decomposition : TypeScript sans framework, Vite (`base: './'`), Vitest, Canvas 2D, aucune dépendance à l'exécution, GitHub Pages.
- La logique ne touche pas au DOM. Le hasard passe par un générateur à graine, pour des tests reproductibles.
- Le modèle change tout de suite, l'animation ne fait que le rejoindre. On peut donc agir pendant une animation.
- L'état d'une collection est immuable. L'historique garde les états successifs, qui partagent leurs éléments.

| Module | Rôle |
|---|---|
| `model.ts` | types, tirage, collection, invariant |
| `group.ts` | règle de rangement, regroupement des voisins, ouverture |
| `box.ts` | grille interne et dimensions d'une boîte |
| `place.ts` | dispersion initiale, pose sans chevauchement |
| `history.ts` | annuler, rétablir |
| `drag.ts` | déplacement d'un élément ou de la sélection |
| `shape.ts` | emprise d'un élément, recouvrements |
| `grid.ts` | recherche rapide des éléments (clic, lasso, collisions) |
| `lasso.ts` | tracé et appartenance |
| `anim.ts` | animation d'un état au suivant (rangement, ouverture, annuler…) |
| `camera.ts` | vue d'ensemble, zoom, déplacement de la vue |
| `renderer.ts` | dessin |
| `input.ts` | souris, doigt, clavier |
| `panel.ts` | un cadre : collection, sélection, historique |
| `frame.ts` | un cadre à l'écran : scène, gestes, animation, tableau |
| `settings.ts` | réglages et modale |
| `text.ts`, `tooltip.ts` | textes, infobulles |
| `tally.ts` | tableau de comptage, compteur de sélection |
| `main.ts` | assemblage |

**Performance visée** avec 10 000 objets au total : lasso à 60 images par seconde, rangement calculé en moins de 100 ms, sur un ordinateur portable courant. Pour y arriver : un canevas fixe et un canevas superposé (lasso, sélection, animations), redessinés seulement si nécessaire. Si Canvas 2D ne suffit pas, présenter les mesures avant de proposer WebGL ou PixiJS.

## 10. Hors périmètre

Comptes, score, chronomètre, serveur, sauvegarde en ligne, N au-delà de 10 000.
