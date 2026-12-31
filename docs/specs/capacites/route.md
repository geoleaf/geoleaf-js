---
type: spec-capacite
title: route — la décoration des extrémités d'un itinéraire
capability_id: route
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# route — la décoration des extrémités d'un itinéraire

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** La description de `layers` au schéma cite `via` et `showVia` ; commentaires accordés au code. Relu : §Configuration. Aucun comportement ne change.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (f3be26f1f).** `f3be26f1f` : au passage du filtre, les marqueurs sont remplacés dans leur sous-couche, qui reste en place (RT-19) ; retirée et reposée, elle relançait le filtre sans fin. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (0d5d93d4e).** Les marqueurs suivent le filtre de leur couche ; la légende lit la même décoration que la carte. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

**Type :** capacité in-core (**de surcouche**) · **Code :** `packages/core/src/capabilities/route/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Cette capacité n'a ni `public-api.ts` ni façade ESM, et son `registerGlobals` est vide** —
> une quatrième forme, après le patron canonique, la capacité de politique et l'atypique
> [`vector-tiles`](vector-tiles.md). Le contrat exige la méthode, pas une écriture : la façade
> impérative `GeoLeaf.Route` a été **dissoute**, et c'est une décision, pas un manque. Voir
> §Contrat exposé.

---

## Périmètre

### Ce que la capacité fait

Sur une couche de **polylignes désignée**, elle dérive automatiquement un **marqueur de départ** et
un **marqueur d'arrivée** stylables, et les rend dans une sous-couche de points dédiée. C'est la
seule valeur que n'apportent ni le moteur GeoJSON — qui rend le tracé — ni le plugin
`file-import` — qui lit les GPX / KML.

**Et depuis le 21/08/2026, elle a une SECONDE source de marqueurs** (RT-10) : si la couche porte
déjà des points marqués d'un `properties.role` — ce que publie `@geoleaf-plugins/routing` par
`GeoLeaf.Layers.setData` (`packages/plugins/routing/src/publish.ts`) — ce sont **eux** qui sont
stylés, et rien n'est dérivé. 🛑 **Jamais les deux à la fois.** Une couche qui porte ses étapes et se verrait ajouter des
extrémités dérivées rendrait **deux marqueurs superposés** à chaque bout — indiscernables à l'œil,
doublés au clic, et impossibles à expliquer depuis la donnée.

### Ce qu'elle ne fait pas

- **Elle ne rend pas le tracé.** La ligne est rendue par le moteur GeoJSON, avec le style de couche
  ordinaire. Cette capacité ne fait qu'y **ajouter** des extrémités : aucun pipeline de rendu
  parallèle.
- **Elle ne possède aucune donnée.** Elle lit les entités de la couche par un seam générique et en
  dérive des points ; rien n'est stocké.
- **Elle ne décore pas tout.** Une couche doit être **désignée nommément** dans
  `modules.route.layers`, sinon rien ne se passe — même capacité activée.
- **Elle ne lit aucun fichier.** GPX, KML, KMZ relèvent de `@geoleaf-plugins/file-import`.
- **Elle n'agrège pas un itinéraire multi-segments** : les extrémités sont dérivées **par entité**.
  ⚠️ Cette ligne disait aussi « et ne pose pas d'étapes intermédiaires » — **faux depuis le
  21/08/2026** (RT-10/RT-11). Elle n'en _dérive_ toujours aucune, et c'est le point qui compte :
  rien, dans une suite de sommets, ne dit lesquels sont des étapes, donc les dériver reviendrait à
  en inventer. Elle sait en revanche **styler** celles que la donnée porte déjà.
- **Elle n'étiquette pas les étapes.** Un numéro d'étape lisible sur la carte demande une
  sous-couche de texte, que le contrat de l'adaptateur n'expose pas aujourd'hui. Les points portent
  `properties.step` : l'étiquette est une ligne de style le jour où cette couture existe.
- **Ses extrémités ne sont pas interactives** : ni popup ni infobulle. Le seam d'interaction du
  moteur GeoJSON existe et pourrait être réutilisé, mais ce n'est pas fait.

---

## Fonctionnalités

| ID    | Fonctionnalité                                     | Entrée                                                                  | Sortie observable                                                                                                                                                                                                                                                                                                                  | Code                                                              |
| ----- | -------------------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| RT-01 | Décoration à l'ajout d'une couche                  | `geoleaf:layer:added` sur une couche **désignée** et **ligne**          | Une sous-couche `route-<id>-endpoints` (`gl-route-<id>-endpoints-circle` dans le style ; jusqu'en 3.20.5 l'identifiant portait déjà `gl-`, et l'adaptateur l'ajoutait une seconde fois) ajoutée par l'adaptateur                                                                                                                   | `lifecycle.ts` → `onLayerAdded` ; `apply.ts` → `applyToLayer`     |
| RT-02 | **Report jusqu'aux entités**                       | idem                                                                    | La dérivation attend que les entités soient dans le seam — l'événement part **pendant** la construction de la couche, et le chargeur attend le style avant de les enregistrer : une micro-tâche, puis des relectures espacées (environ 3 s en tout ; 3.23.0 — la micro-tâche seule ratait toute couche chargée après le démarrage) | `lifecycle.ts` → `decorateWhenStored`                             |
| RT-03 | Balayage des couches déjà présentes                | `geoleaf:map:ready`, **puis `geoleaf:app:ready`**                       | Toute couche déjà enregistrée, désignée et ligne, reçoit ses extrémités ; le balayage qui trouve les couches du boot est celui de `geoleaf:app:ready` — `geoleaf:map:ready` part au `load` du moteur, avant elles (3.20.6)                                                                                                         | `lifecycle.ts` → `sweep`                                          |
| RT-04 | Extrémités d'une `LineString`                      | Entité ligne                                                            | Départ = **premier** sommet, arrivée = **dernier**                                                                                                                                                                                                                                                                                 | `endpoint-deriver.ts` → `firstLastPositions`                      |
| RT-05 | Extrémités d'une `MultiLineString`                 | Entité multi-segments                                                   | Départ = premier point du **premier segment non vide**, arrivée = dernier point du **dernier segment non vide**                                                                                                                                                                                                                    | `endpoint-deriver.ts` → `firstLastPositions`                      |
| RT-06 | Entités non-lignes ignorées                        | Points, polygones dans la même couche                                   | Elles ne contribuent à rien, sans erreur                                                                                                                                                                                                                                                                                           | `endpoint-deriver.ts` → `deriveEndpoints`                         |
| RT-07 | Identifiant d'itinéraire reporté                   | Entité portant `id` ou `properties.id`                                  | Chaque point dérivé porte `properties.routeId` (et `properties.role`)                                                                                                                                                                                                                                                              | `endpoint-deriver.ts` → `featureRouteId`                          |
| RT-08 | **Une seule sous-couche pour les deux rôles**      | Couche décorée                                                          | Une source, une sous-couche ; départ et arrivée distingués par `properties.role`                                                                                                                                                                                                                                                   | `apply.ts` → `endpointsLayerId`, `toEndpointStyleOptions`         |
| RT-09 | Styles distincts par règle pilotée par la donnée   | Styles de départ et d'arrivée différents                                | Le style de départ est la base ; arrivée et étape sont **deux règles** pilotées par la donnée (`role == "end"`, `role == "via"`) — **rayon compris**, pas seulement la couleur. Toujours **une seule** sous-couche : RT-08 tient                                                                                                   | `apply.ts` → `toEndpointStyleOptions`                             |
| RT-10 | **Deux sources de marqueurs, jamais cumulées**     | Couche portant des points à `properties.role`                           | Les points **publiés** sont stylés tels quels ; la dérivation ne s'exécute pas. Sans point rôlé, RT-04/05 s'appliquent inchangés                                                                                                                                                                                                   | `endpoint-deriver.ts` → `collectRoledPoints` ; `apply.ts`         |
| RT-11 | Le rôle `via`, et sa traduction                    | Point publié `origin` / `via` / `destination` — ou déjà `start` / `end` | Traduits vers le vocabulaire du marqueur — `start` / `via` / `end` ; `start` et `end` passent tels quels — pour que la règle RT-09 continue de mordre. `index` et `step` sont conservés                                                                                                                                            | `endpoint-deriver.ts` → `PUBLISHED_ROLE`                          |
| RT-12 | Rôle inconnu écarté                                | Point sans rôle, ou rôle absent de `PUBLISHED_ROLE`                     | Ignoré, sans erreur — une couche mixte n'est pas une couche d'itinéraire, et prendre un point quelconque pour un marqueur ferait de n'importe quelle donnée des étapes                                                                                                                                                             | `endpoint-deriver.ts` → `collectRoledPoints`                      |
| RT-18 | Masquage d'une extrémité                           | `showStart: false` ou `showEnd: false`                                  | L'autre extrémité seule, **toujours dans une sous-couche unique**                                                                                                                                                                                                                                                                  | `apply.ts` → `applyToLayer`                                       |
| RT-19 | Rafraîchissement idempotent                        | Nouvelle application sur la même couche                                 | La sous-couche précédente est retirée **avant** d'être reconstruite ; au passage du filtre, seuls ses marqueurs sont remplacés                                                                                                                                                                                                     | `apply.ts` → `clearEndpoints`                                     |
| RT-20 | Aucune sous-couche vide                            | Aucune extrémité dérivée (couche sans ligne exploitable)                | Rien n'est ajouté                                                                                                                                                                                                                                                                                                                  | `apply.ts` → `applyToLayer`                                       |
| RT-13 | Couche non désignée ⇒ inerte                       | Couche ligne absente de `layers`                                        | Aucune extrémité — la polyligne s'affiche seule                                                                                                                                                                                                                                                                                    | `resolver.ts` → `resolveLayerBinding`                             |
| RT-14 | Styles par défaut                                  | Désignation sans surcharge                                              | Départ bleu, arrivée orange, les deux affichées                                                                                                                                                                                                                                                                                    | `resolver.ts` → `resolveEndpointConfig`                           |
| RT-15 | Dégradation quand la capacité est désactivée       | `modules.route.enabled` absent ou `false`                               | Les écouteurs sont posés mais **ne font rien** — aucune extrémité, aucune erreur                                                                                                                                                                                                                                                   | `lifecycle.ts`                                                    |
| RT-16 | Démontage complet                                  | `RouteModule.destroy()` / `_reset()`                                    | Écouteurs détachés **et** sous-couches d'extrémités retirées de **toutes** les couches enregistrées                                                                                                                                                                                                                                | `lifecycle.ts` → `_reset`                                         |
| RT-17 | Déclaration introspectable                         | —                                                                       | `getAllCapabilities()` la liste, `getCapabilitySchema("route")` rend son schéma sans `loader`                                                                                                                                                                                                                                      | `route-capability.ts`                                             |
| RT-21 | La sous-couche **suit la visibilité** de sa couche | `geoleaf:layer:toggle` (toutes sources, zoom compris)                   | Masquée et réaffichée avec la couche qu'elle décore ; créée masquée quand cette couche l'est (3.20.6 : elle restait visible, des marqueurs sans ligne)                                                                                                                                                                             | `lifecycle.ts` → `onLayerToggle`, `apply.ts` → `followVisibility` |
| RT-22 | La sous-couche prend le **rang** de sa couche      | Création de la sous-couche                                              | Même `zIndex` que la couche décorée, donc dessinée juste au-dessus d'elle (3.20.6 : rang 0, sous toutes les couches GeoLeaf — les points de la couche couvraient les marqueurs)                                                                                                                                                    | `apply.ts` → `applyToLayer`                                       |
| RT-23 | Les marqueurs suivent le **filtre**                | `geoleaf:filters:applied`                                               | Seules les lignes que le filtre garde (`Layers.getVisibleSubset`) ont leurs marqueurs ; tous reviennent quand il est levé. Une passe qui ne filtre pas la couche ne redessine rien                                                                                                                                                 | `lifecycle.ts` → `onFiltersApplied`, `apply.ts` → `followsFilter` |
| RT-24 | Les marqueurs sont dits à la **légende**           | Dérivation des extrémités                                               | « Départ », « Étape », « Arrivée », chacun avec son style et seulement s'il est dessiné                                                                                                                                                                                                                                            | `apply.ts` → `sayMarkers`                                         |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/route/` — dont un test qui
vérifie explicitement que le style d'arrivée passe par **une règle de données et non une seconde
couche**, et un autre que le report en micro-tâche est bien attendu.

---

## Configuration

Bloc `modules.route` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre | Type      | Défaut  | Où c'est lu                                                                                                 |
| --------- | --------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| `enabled` | `boolean` | `false` | `config.ts` → `getRouteConfig()` ; gate réel appliqué **tardivement** par `lifecycle.ts`                    |
| `layers`  | `object`  | `{}`    | `resolver.ts` → `resolveLayerBinding()`. **Sous-arbre opaque** : les clés sont les ids de couches du profil |

### ⚠️ `layers` — divergence connue entre le défaut annoncé et le défaut appliqué

Le schéma **annonce** `{}`, mais `getRouteConfig()` ne matérialise **que** `enabled` : la clé
`layers` est absente de l'objet rendu. C'est une divergence **connue et mise en quarantaine** —
elle figure dans `KNOWN_DEFAULT_DRIFT` de
`__tests__/capabilities/config-schema-defaults.test.ts`, dont l'en-tête explique pourquoi elle est
tolérée : le repli est **observationnellement équivalent** aujourd'hui (`config.layers?.[id] ?? null`,
donc absent ≡ `{}`), mais il est réappliqué à chaque site de lecture au lieu d'être matérialisé une
fois.

La gate documentaire **lit cette quarantaine** dans le fichier qui la possède plutôt que d'en
tenir une copie : le jour où l'entrée en sort, la fiche est immédiatement re-vérifiée contre le
défaut appliqué.

### Sans `layers`, la capacité est inerte même activée

`enabled: true` **seul** ne décore rien : `resolveLayerBinding` rend `null` pour toute couche, donc
aucune extrémité n'est jamais dessinée. C'est écrit dans la description du schéma, et c'est le
piège de configuration principal de cette capacité.

Forme d'une désignation, par identifiant de couche :

| Clé         | Type      | Défaut | Rôle                                                                                               |
| ----------- | --------- | ------ | -------------------------------------------------------------------------------------------------- |
| `start`     | objet     | —      | Surcharge du style du marqueur de départ (`radius`, `color`, `fillColor`, `fillOpacity`, `weight`) |
| `end`       | objet     | —      | Idem pour l'arrivée                                                                                |
| `via`       | objet     | —      | Idem pour les étapes intermédiaires — jamais dérivées, lues sur la donnée                          |
| `showStart` | `boolean` | `true` | Afficher le marqueur de départ                                                                     |
| `showEnd`   | `boolean` | `true` | Afficher le marqueur d'arrivée                                                                     |
| `showVia`   | `boolean` | `true` | Afficher les marqueurs d'étape                                                                     |

Les styles par défaut sont dans `resolver.ts` (départ bleu, arrivée orange, étape gris-bleu et d'un
pixel plus petite — un arrêt qui se lit aussi fort que la destination ferait de l'itinéraire un
ensemble de points égaux, quand toute sa forme est que l'un d'eux est là où l'on va) et ne sont
**pas** dans le `configSchema` : ce sont des défauts de **rendu**, pas des paramètres de
configuration.

### Le double gate

C'est la capacité où ce mécanisme est le plus contre-intuitif, et le code l'explique longuement sur
place :

| Étage                                            | Valeur                         | Ce qu'il décide                                                   |
| ------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------- |
| Gate de déclaration (`route-capability.ts`)      | `enableWhenAbsent: **true**`   | Le passage de l'`init()` du module (`gatedModule`), sur la fusion |
| Gate tardif (`lifecycle.ts`, à chaque événement) | `config.enabled` sur la fusion | Si quoi que ce soit est décoré                                    |

⚠️ **Le motif de cette inversion est tombé.** Le gate de boot tournait sur la configuration
**pré-fusion**, avant le chargement des ressources du profil actif : `modules.route.enabled` y
valait `undefined`, et un gate opt-in n'aurait **jamais** enregistré le module — piège découvert au
smoke runtime, partagé avec `legend`, `filter` et `theme-selector`. Depuis, chaque module de
capacité est enregistré, et son gate évalué à son `init()`, sur la configuration **fusionnée**
(`presets/apply-preset.ts` → `gatedModule`). L'opt-out de déclaration demeure : son effet est un module monté — et déclaré allumé
par `getCapabilityStatus()` — sur un profil qui ne dit rien, sans rien décorer.

Le comportement visible reste donc **opt-in** : pas de désignation, ou `enabled` absent ⇒ aucune
extrémité.

---

## Contrat exposé

### Aucune surface publique — et c'est une décision

`registerGlobals()` est **vide**. Le contrat d'installeur exige la méthode, pas une écriture.

La façade impérative `GeoLeaf.Route` — `loadFromConfig`, `show`, `hide`, `clear`,
`filterVisibility` — a été **dissoute** : la capacité est pilotée **entièrement** par la
configuration `modules.route.*` et par ses écouteurs. Le dynamique passe par le seam
générique `GeoLeaf.Layers.setData(layerId, …)`, qui réécrit les entités de la couche — c'est par là
qu'un plugin d'itinéraire publie ses points rôlés.

🛑 **Mais `setData` ne déclenche AUCUNE re-dérivation de cette capacité.** Depuis la 3.12.0,
`setData` annonce bien `geoleaf:layer:updated` (le refus de l'émettre, dans
`kernel/geojson/layers-public-api.ts`, est tombé avec ses deux premiers abonnés, le tableau et le
filtre) ; la capacité ne l'écoute pas. Trois déclencheurs décorent une couche —
`geoleaf:layer:added`, émis par l'adaptateur à la **construction** d'une couche GeoJSON
(`adapters/maplibre/maplibre-layer-builders.ts`, son seul site d'émission), `geoleaf:map:ready`,
tiré une fois par carte, et `geoleaf:app:ready` (`whenAppReady`), dont le balayage décore les
couches du boot. `geoleaf:filters:applied` redérive les couches filtrées ; `geoleaf:layer:toggle` ne fait que leur faire suivre la visibilité de la couche,
sans rien redériver. Une donnée réécrite après le boot n'est donc redécorée qu'à la
**reconstruction** de la couche (changement de thème, de profil). L'**application**, elle, est bien
idempotente : la ligne « Rafraîchissement idempotent » du tableau ci-dessus tient, `clearEndpoints`
précédant toute reconstruction.

Il n'y a donc **ni `public-api.ts`, ni `src/api/geoleaf.route.ts`**, et `GeoLeaf.Route` est sorti de
l'oracle des clés de façade attendues.

⚠️ **Une seconde chose que cet installeur portait a disparu**, et le CDC source la donnait comme
conservée : la contribution du filtre d'itinéraire. L'installeur poussait `filterRouteList` dans un
seam de `capabilities/filter/` à l'import, pour que `GeoLeaf.Filters.filterRouteList()` fonctionne
dès qu'un preset embarquait `route`. Toute la chaîne est partie avec `GeoLeaf.Filters`, son **seul**
appelant atteignable — voir §Écarts au CDC.

### Ce que la capacité consomme

| Surface                                                          | Usage                                                                    |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `Core.getMap()` (façade `packages/core/src/api/geoleaf.core.ts`) | Obtenir l'adaptateur actif — chemin canonique, jamais un accès direct    |
| `Layers.getFeatures(layerId)` (façade)                           | Lire les entités de la couche : **la différence clé avec `taxonomy`**    |
| `Layers.getVisibleSubset` / `Layers.isVisible` (façade)          | Ne marquer que les lignes montrées, et suivre la visibilité de la couche |
| `adapter.updateLayerData`, `showLayer` / `hideLayer`             | Mettre à jour la sous-couche, la montrer ou la masquer avec sa ligne     |
| `adapter.addGeoJSONLayer` / `removeLayer`                        | Rendre et retirer la sous-couche d'extrémités                            |
| `adapter.getLayerRegistry()`                                     | Énumérer les couches lors du balayage et du démontage                    |

⚠️ **C'est ce qui distingue `route` de `taxonomy`**, dont elle reprend par ailleurs le patron :
`taxonomy` n'applique que du style, `route` a besoin des **coordonnées** pour calculer les
extrémités — d'où la lecture des entités par le seam générique.

### Événements

| Événement                                | Sens       | Rôle                                                                                         |
| ---------------------------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| `geoleaf:layer:added`                    | **écouté** | Une couche vient d'être construite : `{ layerId, sourceId, geometryTypes }`                  |
| `geoleaf:map:ready`, `geoleaf:app:ready` | **écouté** | Déclenchent le balayage des couches déjà présentes ; celles du boot sont toutes là au second |
| `geoleaf:layer:toggle`                   | **écouté** | Les extrémités suivent la visibilité de leur ligne                                           |
| `geoleaf:filters:applied`                | **écouté** | Une ligne masquée par le filtre emporte ses extrémités                                       |

La capacité **n'émet aucun événement**.

⚠️ **Le report en micro-tâche de RT-02 n'est pas une précaution de style.**
`geoleaf:layer:added` est émis par l'adaptateur **pendant** la construction de la couche, donc
**avant** que le chargeur n'ait écrit les entités dans le seam `Layers`. La dérivation lit ces
entités : sans le report, elle lirait une couche vide. Le report a un second effet, voulu — une
couche chargée **après** le boot (changement de thème, activation manuelle) obtient aussi ses
extrémités, et pas seulement celles que le balayage attrape.

---

## Décisions de conception

| Décision                                                       | Pourquoi                                                                                                                                                                              | Alternative écartée                                                                     |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Capacité de surcouche, sans données propres**                | La ligne est déjà rendue par le moteur GeoJSON. N'ajouter que les extrémités évite un second pipeline de rendu — le défaut exact de l'ancien module `route` et de l'ancien POI        | Un pipeline `routes[]` de premier niveau — c'est la dette que cette capacité a dissoute |
| **Piloté par les événements, sur le patron `taxonomy`**        | Une couche peut apparaître au boot ou bien après ; les écouteurs couvrent les deux cas sans câblage impératif                                                                         | Une initialisation impérative au boot — elle raterait tout ajout ultérieur              |
| **Gate de déclaration opt-out, gate réel tardif**              | Le module est monté, et le gate tardif, relu à chaque événement sur la configuration fusionnée, décide seul de décorer : un profil qui ne dit rien n'affiche rien                     | Un gate opt-in dès la déclaration                                                       |
| **Désignation par couche**                                     | Sans elle, toute couche ligne recevrait des marqueurs — sur une couche « réseau » cela produirait une explosion de marqueurs illisible                                                | Décorer toute couche ligne                                                              |
| **Une seule sous-couche, deux rôles distingués par la donnée** | Deux sous-couches signifiaient deux sources MapLibre par itinéraire là où une suffit. Le fusionnement est possible parce que la dérivation étiquette déjà chaque point avec son rôle  | Deux couches `-start` / `-end` — c'est l'état d'avant, et il doublait les sources       |
| **Règles pilotées par la donnée, pas seulement une couleur**   | La composition de style rend un rendu complet par règle, **rayon compris** : départ et arrivée peuvent différer en taille, pas seulement en teinte                                    | Ne faire varier que la couleur                                                          |
| **Report en micro-tâche de la dérivation**                     | L'événement part **avant** que les entités ne soient dans le seam : sans report, la dérivation lit une couche vide                                                                    | Dériver dans l'écouteur                                                                 |
| **Rafraîchissement idempotent (retirer puis ajouter)**         | La même couche peut être décorée plusieurs fois (nouvelle donnée, balayage après ajout). Sans retrait préalable, les sous-couches s'accumuleraient                                    | Mettre à jour en place                                                                  |
| **Aucune sous-couche vide**                                    | Une source sans entité coûte pour rien et brouille l'inspection de la carte                                                                                                           | Ajouter systématiquement                                                                |
| **Façade impérative dissoute**                                 | Cinq méthodes de pilotage doublaient ce que la configuration et le seam générique de données font déjà. Une rupture assumée, sans coût réel : aucun profil ne suivait l'ancien modèle | Conserver `GeoLeaf.Route`                                                               |
| **Extrémités par entité en V1**                                | Agréger un itinéraire multi-segments est un autre problème, avec son propre modèle. Le faire à moitié aurait figé une forme. Les **étapes** sont sorties de ce report                 | Agréger tout de suite                                                                   |
| **Extrémités non interactives**                                | Rien ne demande de popup sur un marqueur de départ ; le seam d'interaction du moteur GeoJSON est disponible si le besoin apparaît                                                     | Brancher les interactions par défaut                                                    |
| **Adaptateur atteint par `Core.getMap()`**                     | C'est le chemin canonique ; le capturer à l'`init()` échouerait au balayage si la carte est recréée                                                                                   | Mémoriser l'adaptateur reçu par le module                                               |
| Pas de `loader`                                                | Inline : la capacité est légère, et c'est le gate tardif qui décide                                                                                                                   | Un `import()` paresseux                                                                 |

---

## Dépendances et frontières

### Dépendance de cycle de vie

`module.ts` → `RouteModule` : `id = "route"`, `dependencies = ["geojson"]` — la source de
`geoleaf:layer:added`, et **pas** `ui`. Les écouteurs sont posés pendant l'initialisation
**synchrone** des modules, donc avant que le chargement asynchrone de la carte n'émette
`geoleaf:map:ready` : le balayage initial est capté.

Sa position dans `presets/manifest.full.ts` **n'est pas libre** : `route` est enregistrée **avant**
`filter`, parce que l'ancien boot enregistrait le module d'itinéraire en premier et que le tri
topologique départage à égalité de dépendances sur l'ordre d'enregistrement. Le manifeste documente
cette contrainte sur place.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

Deux accès kernel : `kernel/config/config-primitives.js`, **exception** nommée par la règle, et le
baril de médiation `kernel/shared/index.js` (`whenAppReady`), que la règle désigne. Le
reste de ce que la capacité consomme passe par les **façades publiques** du core
(`api/geoleaf.core.js`, `api/geoleaf.layers.js`) — pas par des imports profonds.

⚠️ **Passer par les façades est ici un choix, pas une contrainte de la règle** : ce sont les
surfaces publiques et stables, et le seam `Layers` est précisément celui qui a remplacé les accès
directs aux données lors de la dissolution de l'ancien POI.

### Contrats et types

`contracts/map-adapter.contract.js` et `contracts/core-module.contract.js` pour les signatures.
Comme [`branding`](branding.md) et [`coordinates`](coordinates.md), la capacité se donne une vue
**structurelle** locale de l'adaptateur (`types.ts` → `RouteMapAdapter` : `addGeoJSONLayer`,
`updateLayerData`, `removeLayer`, `showLayer`, `hideLayer`, `getLayerRegistry`), délibérément permissive et resserrée à la frontière. Elle ne
touche jamais MapLibre directement.

### Aucune feuille de style

Les extrémités sont rendues **par l'adaptateur**, avec des styles issus de la configuration : il n'y
a pas de DOM propre à cette capacité, donc pas de CSS.

**Aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
`scripts/verify-core-standalone.cjs`. En particulier, la lecture des fichiers GPX / KML reste chez
`@geoleaf-plugins/file-import`, sans lien de code.

---

## Écarts au CDC source

Le CDC `CDC_capacite-route.md` a été **consommé** en écrivant cette fiche, puis retiré du dossier de
tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                                                     | Ce que dit le code                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Décision 6 — « **`GeoLeaf.Filters.filterRouteList` conservé** », API publique découplée du module | **Partie.** Toute la chaîne (installeur → seam de filtre → baril) est tombée avec `GeoLeaf.Filters`, son seul appelant atteignable. L'installeur ne porte plus que son module — ce que sa propre documentation annonçait déjà |
| « la capacité est **exclue du build Lite** »                                                      | **Il n'y a plus de build Lite** : [`CDC_kernel.md`](../CDC_kernel.md) l'énonce. Une entrée qui veut moins de capacités écrit son propre manifeste                                                                             |
| Deux sous-couches `-start` / `-end` implicites dans le modèle                                     | **Une seule** sous-couche `route-<id>-endpoints`, les deux rôles distingués par `properties.role` — fusion faite depuis, motif écrit dans `apply.ts`                                                                          |
| Décision 5 — retrait de la façade `GeoLeaf.Route`                                                 | ✅ **Exact** : `registerGlobals` est vide, il n'y a ni `public-api.ts` ni façade ESM                                                                                                                                          |
| Décision 2 — gate de boot opt-out obligatoire                                                     | ✅ **Exact**, et le CDC note lui-même que le piège a été découvert au smoke runtime                                                                                                                                           |
| Décision 4 — extrémités par entité, `MultiLineString` premier/dernier segment                     | ✅ **Exact**, y compris le détail « premier segment **non vide** »                                                                                                                                                            |
| Le report en **micro-tâche** de la dérivation                                                     | **Absent du CDC** : ajouté depuis, et c'est ce qui rend la capacité correcte à l'ajout d'une couche. Documenté dans `lifecycle.ts`                                                                                            |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage (couche déjà chargée
au boot, couche ajoutée dynamiquement, mise à jour de données par un backend d'itinéraire, couche
non désignée), la dette dissoute — l'ancien module `route` portait un **second modèle de données
parallèle**, largement mort, avec une configuration non opaque —, et les alternatives écartées de la
table §Décisions.
