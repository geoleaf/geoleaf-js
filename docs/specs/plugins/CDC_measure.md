---
type: spec-plugin
title: measure — la mesure éphémère, et ses annotations
plugin_id: measure
package: "@geoleaf-plugins/measure"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 34460e560
date: 25 décembre 2026
---

# measure — la mesure éphémère, et ses annotations

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/measure` ·
**Code :** `packages/plugins/measure/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (20a34e77c).** Le menu se tient sous le bandeau de synchronisation, même apparu après son ouverture : la feuille borne son haut par `--gl-map-top-inset`, compté depuis le bord de la carte (`--gl-measure-map-top`, posé par `positionMeasureMenuNear`) ; gardé par `e2e/221-text-size-and-strip.spec.ts`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (4b09dd9e1, 345ae8a77, 614fbe34d, b1498f85c, eca69765d).** La précision suit la grandeur sans `decimals` déclaré ; le menu passe devant les barres d'un téléphone (`--gl-z-panel-overlay`, sous 768 px de large ou 500 px de haut) et sous un panneau du bas ; flèches et poignée tiennent 24 px ; treize textes sans lecteur retirés. `b1498f85c` : les deux décimales sont toujours présentes dans la configuration résolue, `undefined` quand le profil n'en fixe pas. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (372b41359).** L'infobulle du menu suit son déplacement (`followTooltip`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (cbdee049d).** Les icônes du menu flottant sont des données de tracé, construites en nœuds ; poids de démarrage inchangé. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lecteurs qui vérifient).** `169b4d0de` : la collection restaurée du stockage local est filtrée, une entrée qui n'est pas une mesure (sans géométrie ou sans propriétés) est laissée de côté. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (licences tierces régénérées).** `895497ace` : le fichier des licences tierces du paquet est régénéré après les montées de dépendances ; aucune source modifiée, rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (nom du bouton d'unité, 1.0.19).** `82eddbafc` : le nom accessible du bouton d'unité contient le texte affiché (ME-11). `f2626855b` : dépendances de développement, aucune source modifiée. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (dépendances à jour).** `ae21ccafa` : montée de version de dépendances, aucune source du paquet modifiée ; rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre** — measure 1.0.19. `53c5e37b1` : les étiquettes déclarent une `text-font` lue sur le style courant, relue à `geoleaf:basemap:change` (ME-29, §Événements). Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre** — measure 1.0.18. `5354098d3` : l'écoute de l'action de barre d'outils passe par `onToolbarAction` de `@geoleaf/host-runtime` (1.3.0) au lieu d'un `document.addEventListener` écrit dans le greffon ; même filtre, même effet, abonnement au chargement. Le reste n'a pas été re-mesuré.

> ⚠️ **Ce que l'estampille du 10/12/2026 couvre** — measure 1.0.17. `f59ffa03d` ne touche du paquet que sa version : il embarque `@geoleaf/host-runtime`, dont le piège de focus ne répond plus que pour la fenêtre du dessus — Échap, sur une fenêtre ouverte au-dessus d'une autre, ne ferme qu'elle. Le reste n'a pas été re-mesuré.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **« Éphémère » est le mot qui sépare ce plugin d'`editor`.** Ce qu'on trace
> ici n'est pas une donnée du profil : c'est une couche de travail, persistée **localement** dans le
> navigateur, exportable, et sans aucun aller-retour serveur. `editor` écrit dans les données ;
> `measure` écrit à côté.

---

## Périmètre

### Ce que le plugin fait

Il donne cinq façons de **mesurer** — polyligne, rectangle, cercle, polygone, trace GPS — plus
l'**annotation** libre, avec un récapitulatif chiffré, la persistance locale, l'export, et un pont
vers [`print`](CDC_print.md) pour porter les annotations sur une planche imprimée.

### Ce qu'il ne fait pas

- **Il ne touche pas aux données du profil.** Rien de ce qu'il produit ne rejoint une couche
  déclarée.
- **Il n'a aucun cycle de vie.** Comme [`print`](CDC_print.md), il ne s'abonne à rien au démarrage.
- **Il n'a pas d'onglet de bureau.** Créneau **mobile uniquement** — voir §Le créneau.
- **Il ne synchronise rien.** La persistance est un stockage navigateur, pas une file de
  synchronisation.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                     |
| ------------ | -------------------------- |
| `name`       | `measure`                  |
| `label`      | `Mesure & annotation`      |
| `requires`   | `[]`                       |
| `optional`   | `[]`                       |
| `namespace`  | `GeoLeaf.Measure`          |
| `paquet npm` | `@geoleaf-plugins/measure` |

⚠️ **`optional` est vide, alors qu'une relation avec `print` existe bel et bien** — et c'est **le bon
choix**, contrairement à ce qu'on pourrait croire. La relation va dans l'autre sens : c'est `print`
qui **lit** `measure`, par le namespace, pour récupérer les annotations imprimables. `measure`, lui,
n'a besoin de rien. Déclarer `optional: ["print"]` aurait inversé la dépendance dans la
documentation même du manifeste.

Ses deux champs de dépendance sont **exacts** : `requires: []` et `optional: []`, comme `entry.ts`
les déclare.

⚠️ **Cette phrase disait « le seul des quatre manifestes de ce lot », en opposant `table`, `print` et
`addpoi`.** `addpoi` **n'existe plus** — fusionné dans `editor` au S5 —, donc la comparaison a perdu
son quatrième terme, et un lecteur n'a aucun moyen de la vérifier. L'exactitude de chaque manifeste
se constate désormais fiche par fiche, par sa propre garde
(`doc-plugin-manifest.guard.test.ts`), pas par un classement recopié ici.

---

## Les étapes de `src/entry.ts`

| Étape  | Ce qu'elle fait                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Enregistre les six dictionnaires sous l'espace `measure`, **en premier**                                                           |
| 2      | Monte `GeoLeaf.Measure`, **seulement si le core est présent**                                                                      |
| 3      | S'enregistre au registre de plugins                                                                                                |
| 4 et 5 | Inscrit son module au registre du core (démontage, et créneau de barre sur le chemin eager) **et** câble l'action — sous condition |

⚠️ **Même patron que [`print`](CDC_print.md)** : les deux dernières étapes sont sous
`if (getMeasureConfig().enabled !== false)`. Éteindre le plugin par la configuration ne cache pas
seulement le bouton — le créneau n'est **jamais déclaré** et l'écouteur **jamais posé**. L'API
programmatique reste vivante.

⚠️ **Depuis le 21/08/2026 le CRÉNEAU porte une seconde condition** : il n'est joint que tant que
`registry.isInitialized() !== true`. Le créneau ne se déclare que sur le chemin **eager** — chargé
avant `boot()`, où cet appel est sa seule déclaration et où il dessine le bouton ; après `init()` la
barre est déjà construite, un créneau inscrit y serait stocké, non dessiné avant le montage suivant,
et n'aurait pour effet qu'un avertissement sans audience. La condition est `!== true` et non
`=== false` **à dessein** : un hôte dépourvu d'`isInitialized` obtient quand même son créneau — un
avertissement de trop coûte une ligne de console, un créneau manquant coûte le bouton. Le tri des
deux chemins est fait par `registerPluginModule` (`@geoleaf/host-runtime`).

🛑 **Le PÉRIMÈTRE de cette condition est le sujet.** Du 21 au 25/08/2026 elle enveloppait **tout le
bloc**, écouteurs compris : sur le chemin **paresseux** (`isInitialized === true`) le plugin montait
son API et ne câblait **jamais** son interface — pas de racine, pas de gestionnaire, pas d'erreur.
Seul le créneau dépend du chemin ; **tout le reste, démontage compris, court sur les deux**.

### Le démontage — tout ce que le menu bâtit tient UNE carte (1.0.9)

Le premier usage (`_ensureMenu()`) bâtit le moteur, les couches, les overlays d'annotation et le
menu flottant, et tout cela ferme sur la carte du moment — derrière un verrou qui n'était jamais
relâché. `GeoLeaf.mount()` démonte l'application et la reboote sur une carte neuve ; mesuré dans un
navigateur, après ce remontage le menu de l'application précédente était encore dans la page, et
une mesure commencée ne créait **aucune** couche sur la nouvelle carte : les couches n'y avaient
jamais été créées, les gestionnaires étaient sur l'ancienne.

Le module inscrit au registre porte désormais `destroyMeasure()`, sur les deux chemins de
chargement, carte encore vivante :

1. les outils sont désarmés — gestionnaires, curseur, mode exclusif, et l'observateur de mutation
   qui tient le curseur ;
2. **la sauvegarde en attente est écrite AVANT que la collection ne soit vidée** : une écriture
   différée qui courrait après enregistrerait une collection vide par-dessus les mesures ;
3. les overlays d'annotation quittent la page et rendent leurs deux écouteurs de carte ; aucun
   rappel ne court, la collection n'est pas touchée par ce chemin ;
4. la collection en mémoire est vidée, puis — dans un `finally` — le menu est retiré, la carte
   oubliée, et les trois verrous relâchés (`_menuInitialized`, l'ancre, le premier placement).

**Les mesures ne sont pas perdues quand le profil les persiste** (`persist`, vrai par défaut) :
l'activation suivante rebâtit tout sur la carte alors vivante et les restaure du stockage. Le
stockage lui-même n'est pas touché — `clearAll()` est le geste de l'utilisateur, pas celui d'un
démontage. Sans persistance, elles partent avec l'application, comme à un rechargement de page.
Depuis 1.0.19, le greffon inscrit sa part de « oublier cet appareil » auprès de
`GeoLeaf.Storage.forgetDevice()` (`forgetMeasures`, `measure-api.ts`) : la collection sauvegardée
est effacée d'abord, l'écriture différée en attente avec elle — une sauvegarde tardive déferait
l'effacement —, puis, si l'outil a été ouvert sur cette page, ce qu'il a dessiné. Un core
antérieur à 3.32.0 n'inscrit rien.
Gardé par `src/__tests__/measure-api.test.ts` et `e2e/75-remount-plugins.spec.ts`.

### Le créneau, et deux singularités

⚠️ **Créneau `mobileIcon` SEUL — pas d'onglet de bureau.** C'est le seul des quatre plugins de ce lot
dans ce cas : `table`, `print` et `addpoi` déclarent les deux surfaces. Conséquence observable :
sur un poste de bureau, l'outil de mesure n'est atteignable **que** par la barre mobile si elle est
rendue, ou par l'API. Rien dans le code ne dit si c'est une décision ou un oubli — c'est un écart de
surface, relevé ici pour être tranché une fois. Versé au registre du
registre.

⚠️ **L'action est la seule des quatre à transporter l'élément déclencheur.** Les trois autres
appellent une méthode du namespace sans argument ; celle-ci passe `ce.detail?.element` à
`openMeasureMenu(...)` — parce que le menu flottant se **positionne par rapport au bouton cliqué**.
Et elle appelle une **fonction de module**, pas un membre du namespace : `openMeasureMenu` est
exporté par `public-api.ts` **à côté** de la façade, pas dedans.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                | Entrée                                                                                                   | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Code                                                                                           |
| ----- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ME-01 | Menu flottant positionné sur le bouton                        | Action de barre d'outils                                                                                 | Le menu s'ouvre près du déclencheur, pas à une position fixe                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `floating-menu.ts`                                                                             |
| ME-02 | Mesure de distance en polyligne                               | Clics successifs                                                                                         | Longueur cumulée, segment par segment, mise à jour en continu. **Trois gestes de fermeture** : double-clic, barre d'espace **focus sur la carte ou nulle part** (ME-26), ou **re-clic sur le dernier sommet** dès deux sommets. ⚠️ Le troisième est ce qui rend la mesure finissable **au doigt** — un double-tap ne synthétise pas de `dblclick` ici, et ces taps tombaient jusqu'au 25/08/2026 dans la garde anti-doublon, qui les avalait : au tactile, la distance ne pouvait pas se terminer. Preuve navigateur : `e2e/34-measure-close.touch.spec.ts`                                                                                                                                                                                           | `tools/tool-distance.ts`, `compute.ts`                                                         |
| ME-03 | Surface par rectangle                                         | Glisser — souris **ou un doigt** ; deux points au clavier (ME-25)                                        | Aire et périmètre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `tools/tool-rect.ts`                                                                           |
| ME-04 | Surface par cercle                                            | Centre + rayon, par glissement (souris ou doigt) ; deux points au clavier (ME-25)                        | Aire, avec un cercle approché par un nombre de segments configurable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `tools/tool-circle.ts`                                                                         |
| ME-05 | Surface par polygone                                          | Clics successifs, fermeture (accrochage, double-clic, ou C focus sur la carte — ME-26)                   | Aire et périmètre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `tools/tool-polygon.ts`                                                                        |
| ME-06 | Mesure par trace GPS                                          | Position du terminal                                                                                     | La trace se construit au déplacement réel                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `tools/tool-gps.ts`                                                                            |
| ME-07 | Rejet des sauts GPS aberrants                                 | Point trop rapide                                                                                        | Le point est écarté au-delà d'une vitesse plafond — sinon un saut de localisation fausserait toute la mesure                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `tools/tool-gps.ts`                                                                            |
| ME-08 | Fermeture PROPOSÉE de la trace GPS                            | Retour près du point de départ                                                                           | Dès trois sommets, si la position revient sous le seuil, une **modale demande** de fermer en polygone — elle ne ferme rien d'elle-même. « Oui » ferme **et arrête** l'outil ; « Non » la ré-arme, de sorte qu'un second passage près du départ la reproposera                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `tools/tool-gps.ts`                                                                            |
| ME-09 | Annotation libre, UNE forme                                   | Outil d'annotation                                                                                       | Une bulle redimensionnable et éditable, ancrée à une coordonnée. ⚠️ L'« étiquette simple » n'existe plus : `createOverlay` pose toujours `annotationKind: "tooltip"`, et la relecture du stockage **migre** en `"tooltip"` toute entité `"label"` d'un profil ancien. Le texte n'est PAS plafonné — voir `labelMaxChars` au §Configuration                                                                                                                                                                                                                                                                                                                                                                                                            | `tools/tool-annotation.ts`                                                                     |
| ME-10 | Récapitulatif chiffré                                         | Toute mesure en cours                                                                                    | Un encart lisible, dont les décimales sont configurables séparément pour distance et surface                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `recap-box.ts`                                                                                 |
| ME-11 | Unités configurables, avec mode automatique                   | `defaultDistanceUnit`, `defaultAreaUnit`                                                                 | Mètre / kilomètre, mètre carré / hectare / kilomètre carré — ou choix automatique selon l'ordre de grandeur, le défaut. Le bouton d'unité parcourt aussi le mode automatique (`~ m` pour la distance, `~ m²` pour la surface) ; son nom accessible dit la grandeur et l'unité courante, dans la langue active (`unit-labels.ts`), et contient toujours le texte que le bouton affiche : en mode automatique, « Unité des distances : automatique, ~ m » (WCAG 2.5.3). Les nombres sont groupés au format de la langue active (`Intl.NumberFormat`)                                                                                                                                                                                                    | `config.ts`, `compute.ts`                                                                      |
| ME-12 | Persistance locale                                            | `persist`                                                                                                | Les mesures survivent au rechargement, sous une clé de stockage configurable. L'écriture est différée (~300 ms), et **une écriture en attente est vidée à `pagehide` et au passage de la page en arrière-plan** : sans ce vidage, une mesure terminée juste avant un rechargement était perdue — sous charge, le délai réel dépassait 600 ms                                                                                                                                                                                                                                                                                                                                                                                                          | `persistence.ts`                                                                               |
| ME-13 | Plafond du nombre de mesures                                  | `maxFeatures`                                                                                            | 🛑 **Rien n'est tronqué.** Au-delà du plafond, `scheduleSave` **abandonne l'écriture** en avertissant — la sauvegarde précédente reste donc en place, **plus ancienne que l'écran** — et `measure-api.ts` **refuse toute annotation neuve**. Les mesures déjà dessinées ne sont ni supprimées ni bornées                                                                                                                                                                                                                                                                                                                                                                                                                                              | `config.ts`, `persistence.ts`                                                                  |
| ME-14 | Export de la collection                                       | Action d'export                                                                                          | Un fichier géographique, dont le nom est configurable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `geojson-export.ts`                                                                            |
| ME-15 | Accrochage au PREMIER sommet, pour FERMER                     | `snapPx`                                                                                                 | À partir de trois sommets, quand le pointeur revient dans un rayon en pixels du **premier** sommet, le curseur passe à `pointer` et un clic **ferme l'anneau**. Rien ne s'aimante : aucun point n'est déplacé, c'est la fermeture qui est offerte — et le **polygone est le seul outil concerné**                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `tools/tool-polygon.ts`                                                                        |
| ME-16 | Types de mesure **extensibles PAR CODE**                      | `registerMeasureType` + `startMeasure`                                                                   | Un tiers enregistre son outil et l'arme depuis SA propre interface. Le plugin pose l'enveloppe (mode exclusif, curseur, garde) ; aucun bouton n'apparaît au menu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `measure-api.ts`, `tools/tool-custom.ts`                                                       |
| ME-17 | Pont vers l'impression                                        | `getPrintableAnnotations()`                                                                              | [`print`](CDC_print.md) récupère les annotations pour les porter sur la planche — **par le namespace**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `measure-api.ts`, `annotation-overlays.ts`                                                     |
| ME-18 | Configuration **validée**, pas seulement fusionnée            | Valeurs hors bornes                                                                                      | Les énumérations sont vérifiées, les nombres bornés, et une position de menu invalide retombe sur le défaut avec un avertissement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `config.ts`                                                                                    |
| ME-19 | **L'ancrage d'un glissement est PEINT dès la pression**       | Pression sur la carte, cercle ou rectangle                                                               | Un sommet marque l'endroit touché **avant** que le tracé soit assez grand pour dessiner quoi que ce soit. ⚠️ Sans lui, le cercle ne rend rien sous 1 m de rayon (seuil dépendant du zoom) et le rectangle rien sous deux points : l'utilisateur n'avait AUCUN retour au moment du geste. La couche existait et était stylée ; elle n'était simplement jamais alimentée — le défaut valait donc **aussi à la souris**, où le curseur en croix tenait lieu de repère                                                                                                                                                                                                                                                                                    | `tools/tool-shared.ts`, `draw-layers.ts`                                                       |
| ME-20 | **Un geste tactile confisqué ABANDONNE, il ne mesure pas**    | `touchcancel` en cours de glissement                                                                     | La mesure n'est pas commitée et l'état du geste est défait — un geste retiré par l'OS n'est pas un geste terminé                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `tools/tool-shared.ts`                                                                         |
| ME-21 | **La suppression d'une annotation est atteignable au doigt**  | Tap sur une annotation                                                                                   | Le tap ouvre l'édition **et** révèle le bouton de suppression, dont la cible s'élargit sur pointeur grossier. 🛑 Il n'était révélé que par un survol : sur écran tactile la suppression était donc **impossible**, alors que déplacer et éditer la même annotation fonctionnaient déjà                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `annotation-overlays.ts`                                                                       |
| ME-22 | **Les mesures traversent un changement de fond**              | Basculement vers ou depuis un fond vectoriel — le style est remplacé                                     | Les sources et couches `gl-measure-*` sont portées dans le style entrant, avec les mesures qu'elles contiennent : `initLayers` les déclare à l'adaptateur qui pilote la carte (`declareOwnedStyleIds`, core ≥ 3.10.0). ⚠️ Posées hors du registre de l'adaptateur, elles étaient effacées par le diff, et chaque mesure terminée avec elles. Un cœur plus ancien : comportement d'avant, sans erreur                                                                                                                                                                                                                                                                                                                                                  |
| ME-23 | **Un appel venu avant la carte est DIT, ni muet ni levé**     | `openMeasureMenu()` ou `startMeasure()` avant que la carte existe, ou pendant le chargement de son style | Rien n'est initialisé et un avertissement de console le dit, avec le signal à attendre (`geoleaf:app:ready`) ; rien n'est verrouillé, l'appel suivant initialise. ⚠️ Sans carte l'appel était muet ; pendant le chargement du style, `addSource` levait dans un écouteur de la barre d'outils — une erreur non capturée sur la page (1.0.8)                                                                                                                                                                                                                                                                                                                                                                                                           | `measure-api.ts` → `_ensureMenu`                                                               |
| ME-24 | **Un outil qui s'arrête rend le curseur au moteur**           | Sortie de tout outil qui pose un curseur                                                                 | Le canvas ne garde **aucun** curseur en ligne (`setCursor("")`) : le moteur peint `grab` au repos et `grabbing` pendant un glissement, par ses propres classes. 🛑 Les outils écrivaient `grab` : identique au repos, mais la règle `:active` du moteur ne l'atteignait plus, et le déplacement de la carte restait sur `grab` pour toute la vie de la page. Gardé par `e2e/13-measure.spec.ts`, vu rouge avant correctif                                                                                                                                                                                                                                                                                                                             | `draw-layers.ts`, `tools/tool-shared.ts`                                                       |
| ME-25 | **Chaque outil de pointage se mène au clavier**               | Bouton d'outil pressé au clavier ou par une aide technique (`click` de `detail` nul)                     | L'outil mesure par le pointeur clavier du cœur (capacité `map-access`) : flèches, coordonnées saisies ou clic, dans un seul panneau. Distance et polygone par une session de points (Retour arrière retire le dernier sommet ; une session finie sous deux sommets, trois pour le polygone, est écartée comme une annulation), rectangle et cercle par **deux points** au lieu d'un appui-glisser (deux coins opposés ; le centre puis un point du bord), annotation par un point. La session mesure **une fois** et rend l'outil : bouton désarmé, focus rendu à ce bouton. Le GPS n'en a pas : il mesure en se déplaçant. Un pointeur garde les gestes d'avant. Sans la capacité, l'outil arme ses gestes de pointeur et le dit une fois en console | `tools/tool-keyboard.ts`, `measure-api.ts`, `floating-menu.ts`                                 |
| ME-26 | **Espace et C ne sont captés que pour la carte**              | Espace (distance, GPS) ou C (polygone), outil armé                                                       | La touche n'agit que si le focus est sur la carte (hors de ses contrôles) ou nulle part. Espace sur un bouton presse le bouton, C tapé dans un champ s'écrit. L'écouteur reste posé sur `document`, filtré par `isMapKeystroke`. 🛑 Avant, Espace sur un bouton terminait la mesure de distance ou la mesure GPS, et C tapé dans un champ fermait le polygone                                                                                                                                                                                                                                                                                                                                                                                         | `tools/tool-shared.ts`, `tools/tool-distance.ts`, `tools/tool-polygon.ts`, `tools/tool-gps.ts` |
| ME-27 | **Chaque mesure terminée est annoncée**                       | Mesure ajoutée à la collection (distance, polygone, rectangle, cercle, GPS)                              | Une annonce polie, une fois : la distance, ou la surface et le périmètre, aux unités et décimales en vigueur. Une annotation n'est pas annoncée. Sans elle, le résultat n'était que dessiné : le récapitulatif montre la mesure en cours et se vide quand elle se termine                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `recap-box.ts` (`announceMeasureResult`), `measure-api.ts`                                     |
| ME-28 | **Le récapitulatif et le texte d'une annotation sont nommés** | Lecteur d'écran                                                                                          | Le tableau du récapitulatif porte une légende (`caption`, masquée à l'écran) ; le champ de texte d'une annotation en édition a un nom (`aria-label`), le texte indicatif n'en tenant pas lieu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `recap-box.ts`, `annotation-overlays.ts`, `css/geoleaf-measure.css`                            |
| ME-29 | **Les étiquettes prennent la police du fond** (1.0.19)        | Pose des couches de mesure ; changement de fond                                                          | La couche des étiquettes (`gl-measure-labels-layer`) déclare `text-font` : la première pile de polices qu'une couche `symbol` du style courant nomme en tableau simple — une expression n'est pas lue —, `Noto Sans Regular` quand le style ne porte aucun texte. Le moteur demande ses glyphes par nom de police au serveur du style, qui sert les polices de ses propres couches : sans `text-font`, la couche demandait la pile par défaut du moteur, un 404 par plage de glyphes et des étiquettes absentes. La pile est relue à chaque `geoleaf:basemap:change` : la couche traverse le changement (ME-22) avec la police qu'elle avait, et le style entrant peut venir avec un autre serveur de glyphes                                         |

Les tests qui couvrent ces lignes : `packages/plugins/measure/src/__tests__/`, plus un scénario
navigateur dédié sous `e2e/`.

⚠️ **ME-03, ME-04, ME-19 et ME-20 ne sont pas éprouvables par la souris synthétique de
Playwright** — c'est écrit dans l'en-tête d'`e2e/13-measure.spec.ts` depuis toujours. Leur preuve
navigateur est `e2e/33-measure-drag.touch.spec.ts`, dans le projet **`chromium-touch`**, où le
glissement passe par CDP. La limite portait sur la souris de Playwright, pas sur son entrée
tactile.

---

## Accessibilité

Ce que le plugin doit à un utilisateur au clavier seul ou au lecteur d'écran, et la garde qui le
tient. Le détail de chaque comportement est dans la ligne de `## Fonctionnalités` citée.

- **Clavier — le menu.** Le menu flottant est une barre d'outils (`wireFloatingPanel` de
  `@geoleaf/host-runtime`, partagée avec l'éditeur) : l'ouvrir porte le focus sur l'outil courant ;
  les flèches, Début et Fin parcourent les outils actifs ; Échap le ferme et rend le focus à ce qui
  était focalisé à l'ouverture — le bouton de la barre de la carte. Sa poignée est un contrôle nommé
  (`measure.aria.dragMenu`) que les flèches déplacent, Maj pour un grand pas, borné à la carte comme
  le glisser : elle était cachée aux technologies d'assistance comme une commodité de souris, et le
  clavier n'avait aucun moyen de déplacer le menu. Les flèches de défilement restent hors de la
  tabulation : parcourir les outils fait défiler celui qui a le focus. Le bouton d'unité garde le
  focus quand on le presse au clavier : son infobulle affichée suit le nouveau libellé
  (`refreshTooltip` de `@geoleaf/host-runtime`, appelé par `_syncUnitBtn`), sans observateur qui
  survivrait au menu. L'infobulle affichée suit aussi le menu quand il est placé
  (`setMenuPosition` rappelle `showTooltip` pour le bouton qui a le focus) : à l'ouverture, le focus
  précède le placement, et l'infobulle restée à la première position couvrait des boutons.
- **Clavier — les outils.** Un outil **pressé au clavier** (ou par une aide technique : un `click`
  de `detail` nul) ne s'arme pas pour la souris : il mesure par le pointeur clavier du cœur (ME-25).
- **Clavier — Espace et C** ne sont captés que pour la carte (ME-26) : sur un bouton ou dans un
  champ, la touche fait ce qu'elle fait partout ailleurs.
- **Annonces.** Chaque mesure terminée est annoncée une fois, poliment, par l'annonceur du socle
  (ME-27) ; une annotation ne l'est pas.
- **Noms et rôles.** Le récapitulatif est un tableau à légende, le texte d'une annotation un champ
  nommé (ME-28) ; les flèches de défilement du menu sont nommées par le dictionnaire.
- **Langue.** Chaque libellé, nom accessible compris, vient du dictionnaire du paquet
  (`src/lang/`, six langues, égalité des clés gardée par `src/__tests__/lang.test.ts`) et suit la
  langue de la carte.
- **Ce que le socle porte.** `wireFloatingPanel` et `refreshTooltip` (`@geoleaf/host-runtime`),
  l'annonceur et le pointeur clavier de la capacité `map-access` du core. Sans cette capacité dans
  le bundle, les outils de pointage n'ont que leurs gestes de souris et de doigt.
- **Reflow.** Dans une fenêtre basse, le menu se borne à la hauteur qui reste sous lui et le
  récapitulatif à la largeur qui reste à sa droite : ils défilent au lieu de sortir de l'écran
  (`geoleaf-measure.css`).
- **Gardes.** `e2e/116-map-input-plugins-keyboard.spec.ts` (mesurer une surface au clavier seul),
  `e2e/112-a11y-surfaces.spec.ts` (menu et récapitulatif ouverts, scannés par axe),
  `e2e/118-reflow-and-spacing.spec.ts` (320 px, zoom 200 %, espacement du texte, cibles) ;
  `src/__tests__/floating-menu.test.ts`, `tool-keyboard.test.ts`, `recap-box.test.ts`.

---

## Configuration

Bloc `modules.measure` d'un profil. ⚠️ **Cette table n'est PAS gatée** — le garde de cette fiche ne
lit que le manifeste.

| Clé                   | Type      | Défaut                                                                   | Rôle                                                                                                                                                                                                                |
| --------------------- | --------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`             | `boolean` | `true`                                                                   | Commande la **surface d'interface**                                                                                                                                                                                 |
| `showButton`          | `boolean` | `true`                                                                   | Avec repli sur `ui.showMeasure` — voir ci-dessous                                                                                                                                                                   |
| `position`            | `string`  | `"left"`                                                                 | 🛑 **CLÉ MORTE** — déclarée dans `types.ts`, défaultée dans `config.ts`, **lue nulle part**. L'ancrage du bouton est décidé par le créneau de barre d'outils, jamais par elle                                       |
| `menuPosition`        | —         | `"top-left"`                                                             | Position du menu ; accepte aussi un couple de coordonnées                                                                                                                                                           |
| `defaultDistanceUnit` | `string`  | `"auto"`                                                                 | Parmi mètre, kilomètre, automatique                                                                                                                                                                                 |
| `defaultAreaUnit`     | `string`  | `"auto"`                                                                 | Parmi mètre carré, hectare, kilomètre carré, automatique                                                                                                                                                            |
| `snapPx`              | `number`  | `12`                                                                     | Rayon d'accrochage, borné par le bas                                                                                                                                                                                |
| `circleSteps`         | `number`  | `64`                                                                     | Segments du cercle, borné des deux côtés                                                                                                                                                                            |
| `enabledTools`        | `array`   | `["distance", "rect", "circle", "polygon", "gps", "annotation-tooltip"]` | **Filtré** contre la liste connue                                                                                                                                                                                   |
| `tooltipDefaultSize`  | `object`  | `{ "width": 160, "height": 80 }`                                         | Taille initiale d'une bulle d'annotation                                                                                                                                                                            |
| `labelMaxChars`       | `number`  | `120`                                                                    | 🛑 **CLÉ MORTE** — même cas que `position` : `grep -rn labelMaxChars packages/plugins/measure/src` ne rend que sa déclaration (`types.ts`) et son défaut (`config.ts`). **Aucun texte d'annotation n'est plafonné** |
| `persist`             | `boolean` | `true`                                                                   | Persistance locale                                                                                                                                                                                                  |
| `storageKey`          | `string`  | `"geoleaf.measure.fc"`                                                   | Clé de stockage navigateur                                                                                                                                                                                          |
| `maxFeatures`         | `number`  | `500`                                                                    | Plafond de la collection, borné par le bas                                                                                                                                                                          |
| `gpsCloseThresholdM`  | `number`  | `15`                                                                     | Seuil de fermeture automatique d'une boucle GPS                                                                                                                                                                     |
| `gpsMaxJumpMps`       | `number`  | `25`                                                                     | Vitesse au-delà de laquelle un point GPS est écarté                                                                                                                                                                 |
| `decimals`            | `object`  | `{}`                                                                     | Fixe les décimales, **séparément** pour distance et surface (entier de 0 à 20). Absent, la précision suit la grandeur : trois chiffres significatifs (`4,31 km`, `43,1 km`, `431 km`)                               |
| `exportFileName`      | `string`  | `"mesures.geojson"`                                                      | Nom du fichier exporté                                                                                                                                                                                              |

⚠️ **Ce plugin VALIDE sa configuration**, au lieu de simplement fusionner sur des défauts : les deux
émunérations d'unités sont vérifiées, `enabledTools` est **filtré** contre la liste des outils
connus, une position de menu invalide retombe sur le défaut **avec un avertissement**, dit une fois par valeur, et un jeu de
valeurs numériques est borné.

⚠️ **Cette ligne a écrit « sept valeurs numériques sont bornées » — un chiffre recopié dans une fiche
qui interdit d'en recopier un, et qui était déjà faux à la vérification.** Le compte se lit à la
commande, jamais ici :

```bash
grep -n 'Math.max\|Math.min' packages/plugins/measure/src/config.ts
```

⚠️ **`showButton` a un repli sur `ui.showMeasure`**, l'ancienne clé racine — c'est le seul reste de
migration lisible dans ce plugin, et il est **délibéré**.

⚠️ **Cette ligne a dit « la `profileKey` du créneau, elle, pointe toujours `ui.showMeasure` », et
c'est l'inverse depuis le 17/08/2026** : le créneau déclare
`profileKey: "modules.measure.showButton"` et garde `ui.showMeasure` en **`legacyProfileKey`** —
un repli qui ne parle que dans le silence de la clé canonique (`ui-slot-builder.ts`,
`_configuredVisibility`). La lecture de `config.ts` reflète délibérément la même précédence.
Les deux clés cohabitent donc **des deux côtés**, la clé de module prioritaire dans les deux, et il
n'y a plus de « reste de migration » asymétrique à signaler.

⚠️ **La clé racine `measureConfig` n'est PLUS acceptée** — même constat que pour
[`print`](CDC_print.md) : un profil resté sur l'ancienne forme est ignoré **en silence**.

---

## Contrat exposé

### API publique — `GeoLeaf.Measure`

| Membre                                 | Rend / fait                                                                                                                             |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `startMeasure(type)` · `stopMeasure()` | Démarre / arrête un outil                                                                                                               |
| `clearAll()`                           | Vide la collection, aussitôt ; le bouton « Effacer » du menu demande d'abord confirmation quand il y a quelque chose à effacer (1.0.16) |
| `getCollection()`                      | Les mesures, en données géographiques                                                                                                   |
| `exportGeoJSON()`                      | Déclenche l'export fichier                                                                                                              |
| `setUnits(...)` · `getUnits()`         | Les unités actives                                                                                                                      |
| `getPrintableAnnotations()`            | **Le pont vers [`print`](CDC_print.md)**                                                                                                |
| `registerMeasureType(type, def)`       | Enregistre un outil, armable ensuite par `startMeasure(type)` — **sans bouton au menu**                                                 |

⚠️ **`openMeasureMenu` n'est PAS sur le namespace.** Il est exporté par `public-api.ts` au niveau du
module, à côté de la façade, et l'action de barre d'outils l'appelle **directement**. Un intégrateur
ne peut donc pas ouvrir le menu par `GeoLeaf.Measure` — il n'y a pas de membre pour ça. C'est
cohérent avec le fait que le menu a besoin d'un élément d'ancrage que le namespace ne transporte pas,
mais c'est une asymétrie que la surface publique ne signale pas.

### Événements

**Un émis** — `geoleaf:submenu:open`, `detail.id = "measure"`, à chaque ouverture du menu flottant
(`floating-menu.ts`, `_open()`). C'est le protocole d'**exclusion mutuelle des sous-menus** : le
plugin l'écoute aussi et **ferme le sien** dès qu'un autre `id` l'émet. ⚠️ La fiche a écrit « aucun
émis » ; l'émission était déjà là au moment de la vérification — l'énoncé était faux à sa date.

**Quatre écoutés :**

| Événement                         | Où                  | Pourquoi                                                                                                     |
| --------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `geoleaf:toolbar:action`          | `entry.ts`          | filtré sur `measure` — ouvre le menu, en transportant l'élément déclencheur                                  |
| `geoleaf:submenu:open`            | `floating-menu.ts`  | ferme ce menu quand un autre sous-menu s'ouvre                                                               |
| `geoleaf:geolocation:statechange` | `tools/tool-gps.ts` | sur le conteneur de carte, outil GPS armé : coupe la mesure si la géolocalisation est arrêtée de l'extérieur |
| `geoleaf:basemap:change`          | `draw-layers.ts`    | des couches posées à `clearAll()` : relit la police des étiquettes sur le style entrant (ME-29)              |

🛑 **L'outil GPS n'allume la veille du cœur que si elle est éteinte, et ne l'éteint en sortant que
s'il l'a allumée** — il lit son état par `isGeolocationWatching()` de `@geoleaf/host-runtime`, parce
que le clic sur le contrôle du cœur BASCULE la veille, qu'elle ait sa position ou la cherche encore
(1.0.16 : il lisait `isGeolocationActive()`, faux pendant la recherche ; il éteignait alors une veille
qui cherchait, et laissait allumée en sortant celle qu'il avait lancée). Jusqu'au 15/10/2026 il lisait
`GeoLeaf.UI._geolocationActive`, un champ que le cœur n'a jamais eu : toujours faux, il cliquait
toujours. Une mesure GPS lancée GPS allumé l'éteignait, et l'`active: false` qui suivait, écouté
ci-dessus, arrêtait la mesure elle-même. Les tests simulaient le même champ inventé. Sa propre
`watchPosition` reste : il lui faut chaque position pour ses sommets, et le cœur ne rend que la
dernière.

⚠️ **Le troisième s'appelait `gl:geoloc:statechange` jusqu'au 16/08/2026** (EM-03 : un littéral
d'événement qui contient un `:` doit commencer par `geoleaf:`). Il est émis par le core avec
`bubbles: true` et écouté ici : il **franchit la frontière core → plugin**, c'est donc un contrat
public quel que soit le nom qu'il porte. Le recensement se refait, il ne se recopie pas :

```bash
grep -rn 'geoleaf:' packages/plugins/measure/src --include=*.ts | grep -v __tests__
```

---

## Décisions de conception

| Décision                                                                                    | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Alternative écartée                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Mesure éphémère, pas édition**                                                            | Ce qu'on mesure n'est pas une donnée du profil. Confondre les deux aurait demandé un schéma, une validation et une synchronisation — c'est le rôle d'`editor`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Écrire dans une couche                                                     |
| **Persistance locale, pas serveur**                                                         | Une mesure de terrain doit survivre à un rechargement sans exiger de connexion ni de compte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Une file de synchronisation                                                |
| **La configuration est validée, pas seulement fusionnée**                                   | Les valeurs pilotent de la géométrie : un `circleSteps` à 2 ou un `snapPx` négatif produisent un rendu absurde plutôt qu'une erreur. Borner en amont est ce qui rend l'échec impossible                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Faire confiance au profil                                                  |
| **`enabledTools` est filtré contre la liste connue**                                        | Un nom d'outil inconnu dans un profil serait sinon transmis au menu, qui rendrait une entrée morte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Passer la liste telle quelle                                               |
| **Décimales séparées pour distance et surface**                                             | Une distance au mètre et une aire au mètre carré n'ont pas la même précision utile — un réglage unique aurait forcé à choisir                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Un seul réglage                                                            |
| **Rejet des sauts GPS**                                                                     | Une perte de fixation produit un saut de plusieurs centaines de mètres. Sans plafond de vitesse, ce saut entre dans la mesure et la fausse **définitivement**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Accepter tous les points                                                   |
| **Fermeture PROPOSÉE, jamais automatique, sur la boucle GPS**                               | Mesurer une parcelle en la longeant est le cas d'usage terrain, et exiger un clic de fermeture **exact** au retour serait impraticable — mais fermer sans demander confisquerait une trace que l'opérateur voulait peut-être poursuivre. Le compromis retenu est une modale au passage près du départ (`_showCloseModal`), refusable et re-proposée au tour suivant                                                                                                                                                                                                                                                                                                                                                           | Une fermeture manuelle                                                     |
| **Le pont vers `print` est une LECTURE, par le namespace**                                  | `measure` ne connaît pas `print`. C'est `print` qui vient chercher, et seulement s'il est là. Aucune des deux directions n'est un import                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Une dépendance déclarée                                                    |
| **Les types de mesure sont extensibles PAR CODE**                                           | Les mesures métier (dénivelé, emprise réglementaire) ne peuvent pas être livrées ; un registre les rend possibles sans modifier le paquet. ⚠️ **Cette ligne a annoncé l'extensibilité du 10/06 au 14/08/2026 alors que `registerMeasureType()` écrivait dans un registre qu'AUCUN code ne lisait** — le dispatch était une chaîne de `else if` sur les six types codés en dur. L'intégrateur appelait une fonction sans effet, sans le moindre avertissement                                                                                                                                                                                                                                                                  | Un jeu figé                                                                |
| **L'enveloppe d'un outil tiers est posée par le PLUGIN**                                    | Trois invariants font qu'un outil se comporte en outil GeoLeaf — le mode exclusif, entré sur l'adaptateur, le curseur, et sa garde — et **aucun des trois n'est atteignable depuis `onActivate(map: unknown)`** : `setCursor` et `startCursorGuard` ne sont pas exportés sur le namespace. Un tiers qui les ignorerait se ferait voler son curseur par les gestionnaires de survol du cœur. Le reste — écouteurs, état de dessin, production d'entités — lui appartient (`tools/tool-custom.ts`)                                                                                                                                                                                                                              | Laisser le tiers tout faire                                                |
| **Un outil enregistré n'a PAS de bouton au menu**                                           | Les boutons viennent d'une table statique portant icône et clés i18n, que `MeasureTypeDef` ne fournit pas ; `enabledTools` **filtre** cette table et ne peut rien y ajouter. Plutôt qu'élargir `MeasureTypeDef` à de l'iconographie — une fonctionnalité, pas une correction —, l'outil tiers s'arme depuis l'interface de l'intégrateur                                                                                                                                                                                                                                                                                                                                                                                      | Élargir `MeasureTypeDef` à l'icône                                         |
| **Rien au démarrage, un démontage**                                                         | Rien à faire tant que l'utilisateur ne demande rien : le menu, les couches et la relecture du stockage attendent la première activation (`_ensureMenu`). Seul le démontage est inscrit au registre du core, `destroyMeasure()` (§Le démontage)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Un abonnement au démarrage                                                 |
| **Tout outil armé porte un garde-fou de curseur**                                           | **Cinq** des six outils posent `crosshair` sur le canvas — distance, polygone, annotation, cercle et rectangle. ⚠️ **L'outil GPS n'écrit AUCUN curseur** : `tools/tool-gps.ts` ne contient pas un seul `setCursor`, et n'a donc pas de garde-fou non plus — il ne se pilote pas au pointeur, la trace vient de `watchPosition`. La règle porte sur les outils qui dessinent au pointeur, pas sur « les six ». D'autres gestionnaires écrivent le même style au survol des entités. Les outils au clic avaient un `MutationObserver` depuis le S5 ; `createDragTool` — donc **cercle et rectangle** — n'en avait aucun, et perdait sa croix au premier `mouseleave` de POI, définitivement. Mesuré au navigateur le 14/08/2026 | Compter sur le seul `setCursor` initial                                    |
| **Le déplacement de la carte reste ACTIF outil armé**                                       | Une distance qui dépasse l'écran, ou un sommet hors cadre, exigent de recadrer entre deux clics. C'est le curseur en croix qui porte l'information « outil engagé », pas le blocage du geste. Arbitré avec Mattieu le 14/08/2026                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `dragPan.disable()` à l'armement                                           |
| **Sans contrôle de géolocalisation du cœur, l'outil GPS centre la carte lui-même** (1.0.15) | Le contrôle du cœur centre la carte au premier relevé et dessine le point de position. Sans lui (capacité absente ou éteinte), l'outil mesurait sur sa propre veille et traçait hors de vue, la carte restée ailleurs. Il centre désormais sur son premier sommet accepté, au zoom 16 du premier relevé du cœur (jamais en dézoomant une carte déjà plus proche), et l'absence de la capacité est dite en console                                                                                                                                                                                                                                                                                                             | Refuser l'outil : il fonctionne sans la capacité, seul le cadrage manquait |

---

## Dépendances et frontières

| Dépendance                                                                            | Nature         | Note                                                                                                               |
| ------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------ |
| `@geoleaf/core`                                                                       | **pair**       | `^3.17.0` depuis 1.0.12 (le mode exclusif de l'adaptateur) ; doublé en `devDependencies` pour construire et typer  |
| `@turf/distance` · `@turf/area` · `@turf/circle` · `@turf/centroid` · `@turf/helpers` | **production** | Cinq modules, importés séparément plutôt que le paquet entier — c'est ce qui garde le coût proportionnel à l'usage |
| `maplibre-gl`                                                                         | **pair**       | Hors paquet                                                                                                        |
| `@geoleaf/host-runtime`                                                               | développement  | Regroupée à la construction                                                                                        |

**Frontière avec `print` : le namespace, dans un seul sens.** Aucun import statique entre les deux
paquets.

🛑 **Frontière avec `@geoleaf/host-runtime` : `src/internal.ts`, et ses trois enveloppes sont un
CONTRAT DE PUBLICATION, pas du style.** Le paquet emprunte cinq primitives partagées
(`getNativeMap`, `warnNoCore`, `createEl`, `applyStyleText`, `tLabel`) sous le vocabulaire local du
plugin. Trois d'entre elles sont des **fonctions locales à signature écrite**, jamais des
ré-exports : un `export { createEl as _el } from "@geoleaf/host-runtime"` fait émettre par `tsc` le
nom du paquet dans `dist/types/internal.d.ts` — or `host-runtime` est `private: true`, donc **404
sur npm pour toujours**. Vert ici par le lien de workspace, `TS2307` chez **tout** intégrateur.
⚠️ Dériver les signatures par `typeof createEl` ré-introduit la même fuite avec **moins** de
visibilité. Gardé par `scripts/check-shipped-specifiers.cjs` (SHIP-SPEC). Les autres imports de
`host-runtime` — `getGeoLeaf`, les utilitaires de menu, `downloadBlob`, `coreConfigGet` et, depuis la
1.0.6, `declareOwnedStyleIds` dans `draw-layers.ts` (ME-22) — sont DIRECTS : consommés dans le
corps, jamais ré-exportés, ils ne nomment pas le paquet dans les `.d.ts` émis.

`README.md` **est** dans `files[]`, comme celui de [`print`](CDC_print.md).

---

## Écarts au CDC source

Le CDC `CDC_plugin-measure.md` (v0.9.0, 23/07/2026) a été **consommé** en écrivant cette fiche, puis
**supprimé** du dossier de tri — ligne au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                             | Ce que dit le code                                                                                                      |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| §1.7 — configuration sous `measureConfig` | **Le bloc est `modules.measure`.** La clé racine n'est plus lue, et son abandon est **silencieux**                      |
| §1.9 — cadrage « Hors périmètre **V1** »  | Le plugin est publié en MIT sur le registre public ; le versionnage annoncé est caduc                                   |
| §1.2, étapes 1 à 10 — le parcours         | ✅ **Vérifié exact** : ouverture, choix d'outil, les cinq mesures, l'annotation, l'export, et le passage à l'impression |
| §1.1 — « éphémère, pas un éditeur »       | ✅ **Vérifié exact**, et c'est la ligne la plus utile du document — elle nomme la frontière avec `editor`               |
| §1.7 — les clés et leurs défauts          | ✅ **Vérifiés exacts**, à la racine près                                                                                |

⚠️ **Ce que le CDC ne dit pas, et que la fiche ajoute** : le créneau est **mobile seul** (aucun onglet
de bureau, seul cas du lot), `openMeasureMenu` n'est **pas** sur le namespace, et le gate ne commande
que la surface d'interface. Le premier point est versé au registre.

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le positionnement « outil éphémère,
pas éditeur », les quatre scénarios d'usage — dont la mesure GPS de terrain, qui explique les deux
seuils —, les limites connues, et les alternatives écartées de la table §Décisions.
