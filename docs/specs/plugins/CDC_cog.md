---
type: spec-plugin
title: cog — l'affichage direct de Cloud Optimized GeoTIFF sur la carte
plugin_id: cog
package: "@geoleaf-plugins/cog"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 561acf484
date: 11 décembre 2026
---

# cog — l'affichage direct de Cloud Optimized GeoTIFF sur la carte

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/cog` ·
**Code :** `packages/plugins/cog/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa
>    place. Les versions se lisent par `npm run versions:check`, jamais en prose.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre (cog 2.0.0).** `006730133`, puis `561acf484` (numéro de version seul) : sur la carte du core qui tient les couches raster, l'image devient une couche de la carte (CG-14, CG-17, CG-19), et une couche déclarée `"plugin": "cog"` se charge sans code (CG-20). Le reste de la fiche, relu, reste vrai.

> ⚠️ **Première fiche de plugin du dépôt : elle fixe la forme.** Un plugin n'a ni gate de
> capacité, ni `configSchema`, ni installeur de preset. Ce qui tient sa place, c'est le
> **manifeste d'enregistrement** — la section gatée ci-dessous — et le contrat gelé
> [`PLUGIN_ARCHITECTURE_SPEC.md`](../contrats/PLUGIN_ARCHITECTURE_SPEC.md).

---

## Périmètre

### Ce que le plugin fait

Il affiche un fichier **Cloud Optimized GeoTIFF** sur une carte MapLibre à partir de sa seule URL.
Il lit les en-têtes TIFF par requêtes HTTP partielles, choisit l'aperçu adapté à la largeur de la
fenêtre, décode les pixels et les peint sur un canevas. Sur la carte que pilote le core, l'image
devient une **couche de la carte** (CG-14) ; ailleurs, elle est posée comme **source image**
géoréférencée plus une **couche raster**.

Sans lui, afficher ce format demande un serveur de tuiles intermédiaire — latence, coût
d'infrastructure et complexité opérationnelle en plus.

### Ce qu'il ne fait pas

- **Il ne diffuse pas tuile par tuile.** Il charge **un aperçu entier** en une requête. Sur un
  fichier volumineux dont les aperçus sont mal préparés, la garde de volume se déclenche — et c'est
  le comportement voulu.
- **Il ne reprojette pas.** L'emprise est extraite, les pixels ne sont pas reprojetés : un fichier
  en projection non géographique apparaîtra déformé sur une carte en Web Mercator. Le fichier doit
  être servi en **EPSG:4326**. ⚠️ Cette ligne a écrit « EPSG:4326 ou 3857 », et 3857 ne place pas :
  `injectImageSource` passe l'emprise rendue par `getBoundingBox()` **telle quelle** dans les
  `coordinates` de la source image MapLibre, qui sont des degrés — sur un fichier en 3857 ce sont
  des mètres, et l'image se pose hors du monde. Aucune conversion n'existe dans le plugin. Le même
  énoncé vit dans `packages/plugins/cog/README.md` §Limitations : les deux se corrigent ensemble.
- **Il ne re-rend pas au zoom.** La couche est une image **statique** : zoomer après le chargement
  pixelise. Un rendu tuilé dynamique demande une solution serveur.
- **Il ne gère pas un TIFF non géoréférencé** : sans clés géographiques ni échelle de pixel, il n'y
  a pas d'emprise exploitable.
- **Il ne lit aucune configuration de module** et **n'ajoute aucun bouton**. Voir §Configuration.
- **Il ne lit pas le pipeline de données du core** : il décode son fichier seul, puis remet
  l'image au core par son API publique (`GeoLeaf.Layers.create`), comme le ferait un intégrateur.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.js`, qui la compare à `entry.ts` et
à `package.json` — un `label` retouché ou une dépendance ajoutée sans passer ici fait rougir
`ci:local`.

| Champ        | Valeur                                               |
| ------------ | ---------------------------------------------------- |
| `name`       | `cog`                                                |
| `label`      | `Cloud Optimized GeoTIFF (satellite/aerial imagery)` |
| `requires`   | `[]`                                                 |
| `optional`   | `[]`                                                 |
| `namespace`  | `GeoLeaf.COG`                                        |
| `paquet npm` | `@geoleaf-plugins/cog`                               |

La `version` du manifeste n'est **pas** dans cette table, délibérément : `entry.ts` porte le jeton
de build `__GEOLEAF_VERSION__`, remplacé par la version du paquet à la construction. Le contrat le
**figé** ainsi (PC-11), précisément parce que les exemples historiques utilisaient la version du
**core** — le registre rapportait alors une fausse version. Recopier un numéro ici recréerait le
même défaut d'un cran plus loin.

### La forme de `entry.ts`, et ce que `cog` en utilise

Le squelette figé du contrat (§4) a **trois** étapes : i18n, montage du namespace,
auto-enregistrement. `cog` n'en exerce que **deux** :

| Étape du squelette       | `cog` ?                                                       |
| ------------------------ | ------------------------------------------------------------- |
| 1 — dictionnaires i18n   | ❌ aucun libellé à traduire : pas d'interface                 |
| 2 — montage du namespace | ✅ `GeoLeaf.COG = buildPublicApi()`                           |
| 3 — auto-enregistrement  | ✅ avec `healthCheck` vérifiant que le namespace est un objet |

⚠️ **La recette du §2.4 de la roadmap annonce « 6 étapes numérotées ».** C'est la forme des
plugins **d'interface** (voir `geocoding`, qui les a toutes : i18n, montage, cycle de vie,
enregistrement, créneau de barre d'outils avec sa `profileKey`, écouteur d'action). `cog` prouve le
minimum : un plugin peut n'avoir ni interface, ni cycle de vie, ni configuration.

L'auto-enregistrement d'`entry.ts` est **immédiat** : il appelle `plugins.register`, pas
`registerLazy`. ⚠️ **Cela ne dit rien de la façon dont le bundle ARRIVE, et confondre les deux est
le piège.** Depuis le 07/08/2026 l'application déployable charge `cog` **paresseusement** —
`gl.plugins.registerLazy("cog", () => import("./dist/geoleaf-cog.plugin.js"))` dans
`apps/geoleaf-app/init.js` —, et sa balise `<script>` a quitté `index.html` pour cette raison : il
était le plus lourd de la flotte, sur le chemin critique de chaque chargement, pour une API que la
plupart des pages n'appellent jamais. L'appel vit entre une paire de marqueurs
`GEOLEAF-DEPLOY:GATED-BLOCK cog` que `build-deploy.cjs` retire des variantes qui n'embarquent pas
le bundle — sans ce retrait `isLazyAvailable("cog")` rendrait vrai et le premier
`plugins.load("cog")` partirait sur un 404 (gardé par APP-07). **Le plugin ne s'enregistre pas
paresseusement ; c'est l'hôte qui le charge paresseusement**, et rien ne le déclenche de lui-même —
ni écouteur, ni créneau de barre d'outils, ni couche déclarative : le consommateur appelle
`plugins.load("cog")`.

---

## Fonctionnalités

| ID    | Fonctionnalité                               | Entrée                                                                   | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Code                                                                                                         |
| ----- | -------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| CG-01 | Lecture des métadonnées seule                | `getInfo(url)`                                                           | Emprise, dimensions, nombre de bandes, valeur de transparence, nombre d'aperçus, code EPSG — **aucun pixel chargé**                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `cog-loader.ts` → `getCogInfo`                                                                               |
| CG-02 | Validation de l'URL                          | URL relative, ou protocole autre que `http(s)`                           | `TypeError` explicite, **avant** toute requête                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `cog-loader.ts` → `validateCogUrl`                                                                           |
| CG-03 | Extraction du code EPSG, deux chemins        | Fichier ouvert                                                           | Code projeté préféré au code géographique ; **repli** sur l'ancienne disposition brute ; `null` si indéterminable — **ne jette jamais**                                                                                                                                                                                                                                                                                                                                                                                                                                        | `cog-loader.ts`                                                                                              |
| CG-04 | Choix automatique de l'aperçu                | `overview: "auto"` (le défaut)                                           | L'aperçu le plus adapté à la largeur de fenêtre courante ; `512` en environnement sans fenêtre                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `cog-api.ts` → `resolveViewportWidth` ; `cog-loader.ts` → `selectOverview`                                   |
| CG-05 | Aperçu forcé                                 | `overview: <n>`                                                          | L'index demandé, **borné** au nombre d'images du fichier                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `cog-loader.ts` → `loadViewportRasters`                                                                      |
| CG-06 | **Garde de volume**                          | Estimation dépassant `maxBytes`                                          | `RangeError` nommant les deux valeurs **et** la sortie de secours (aperçu plus haut, ou limite relevée)                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `cog-loader.ts` → `loadViewportRasters`                                                                      |
| CG-07 | Décodage monobande en niveaux de gris        | Fichier à une bande                                                      | Canal unique répliqué sur les trois composantes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `cog-renderer.ts` → `rastersToCanvas`                                                                        |
| CG-08 | Décodage RVB et RVBA                         | Fichier à trois ou quatre bandes                                         | Chaque composante est **étirée** sur 0-255 par le min/max de sa bande (CG-12), même une bande déjà en 8 bits ; alpha opaque, ou repris **tel quel** de la quatrième bande quand le fichier en a quatre                                                                                                                                                                                                                                                                                                                                                                         | `cog-renderer.ts`                                                                                            |
| CG-09 | Sélection de bandes (fausses couleurs)       | `bands: [4, 3, 2]` (indices **à partir de 1**)                           | Les bandes choisies sont mappées sur rouge, vert, bleu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `cog-renderer.ts` → résolution des indices                                                                   |
| CG-10 | Palette pour une bande unique                | `colorMap` de 256 entrées                                                | La valeur normalisée sert d'index dans la palette ; **repli** en niveaux de gris si l'entrée manque                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `cog-renderer.ts` → `writePixelsToImageData`                                                                 |
| CG-11 | Transparence des pixels sans donnée          | Valeur du fichier, ou `nodata` explicite                                 | Ces pixels restent **entièrement transparents** — jamais peints                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `cog-renderer.ts`                                                                                            |
| CG-12 | Normalisation des valeurs                    | Toute bande — entier 8 ou 16 bits, flottant                              | Ramenées sur l'intervalle 8 bits par min/max mesuré sur la bande, **hors** pixels sans donnée (CG-11) — sans exception pour une bande déjà en 8 bits : une image sombre en sort étirée                                                                                                                                                                                                                                                                                                                                                                                         | `cog-renderer.ts`                                                                                            |
| CG-13 | Canevas hors écran quand UTILISABLE          | `OffscreenCanvas` rendant un contexte 2D                                 | Décodage sur `OffscreenCanvas` ; **repli** sur un canevas de document sinon — ⚠️ la condition est l'obtention effective du contexte, pas la seule présence du constructeur                                                                                                                                                                                                                                                                                                                                                                                                     | `cog-renderer.ts`                                                                                            |
| CG-14 | Pose sur la carte                            | Canevas prêt                                                             | Sur la carte que pilote le core, quand ce core tient les couches image (capacité `raster-layer`, core ≥ 3.27.0) : une **couche raster de la carte**, créée par `GeoLeaf.Layers.create` avec un bloc `data.raster` de sorte `image` — rangée par `zIndex` parmi les couches de données, listée au gestionnaire sous `label` avec son curseur d'opacité, sous les identifiants moteur du registre (`gl-src-<id>`, `gl-<id>-raster`). Sur toute autre carte, ou avec un core plus ancien : une **source image** plus une **couche raster** au-dessus des autres, sous `handle.id` | `host-layer.ts` → `hostLayerFactory`, `createHostImageLayer` ; repli `cog-renderer.ts` → `injectImageSource` |
| CG-15 | Identifiant de couche                        | `id` absent                                                              | Identifiant unique dérivé de l'horodatage et d'un compteur interne                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `cog-api.ts` → `generateLayerId`                                                                             |
| CG-16 | Mise à jour à chaud                          | `handle.update({ opacity: 0.5 })`                                        | La couche est retirée puis re-rendue à partir du `CogInfo` **mémorisé** : `getCogInfo` n'est pas rappelé. ⚠️ Les en-têtes TIFF, eux, **sont bien relus** — `executeCogPipeline` passe par `loadViewportRasters`, qui rouvre le fichier par `openCog` → `fromUrl`. Ce qui est épargné est un appel de métadonnées, pas un aller-retour réseau                                                                                                                                                                                                                                   | `cog-api.ts` → `addLayer`                                                                                    |
| CG-17 | Retrait                                      | `handle.remove()` ou `removeLayer(map, id)`                              | Couche **et** source retirées — par le core (`GeoJSON.removeLayer`) quand il tient la couche, sinon directement sur la carte ; les images remises au moteur sont libérées                                                                                                                                                                                                                                                                                                                                                                                                      | `cog-api.ts` → `removeCogLayer`                                                                              |
| CG-18 | Annulation                                   | `signal` d'un contrôleur d'abandon                                       | La promesse rejette aussitôt sur un `AbortError` — ⚠️ **la requête en vol n'est PAS interrompue** : `signal` n'est jamais transmis à `fromUrl`, l'abandon est une simple **course de promesses**. Et seule l'ouverture est courue : `readRasters` ne l'est pas, donc un abandon pendant le décodage ne fait rien                                                                                                                                                                                                                                                               | `cog-loader.ts` → `openCog`                                                                                  |
| CG-19 | **La couche traverse un changement de fond** | Basculement vers ou depuis un fond vectoriel — le style est remplacé     | Sur la carte du core qui tient les couches image : par le registre de l'adaptateur, comme toute couche. Sinon, `injectImageSource` déclare source et couche à l'adaptateur qui pilote la carte REÇUE (`declareOwnedStyleIds`, core ≥ 3.10.0 — cherché parmi les cartes de l'hôte), `removeImageSource` retire la déclaration. ⚠️ Posées hors du registre, elles étaient effacées par le diff. Une carte que l'intégrateur pilote seul : rien n'est déclaré, comportement d'avant                                                                                               | `host-layer.ts` ; repli `cog-renderer.ts`                                                                    |
| CG-20 | Couche déclarée dans un profil               | Configuration de couche `"plugin": "cog"`, `data.url`, `label`, `zIndex` | Le chargeur que le greffon enregistre (`plugins.registerLayerLoader("cog", …)`) charge le fichier sur la carte du core, comme CG-14 ; une carte absente rejette en nommant la couche. Une URL relative est refusée par la garde d'URL (CG-02)                                                                                                                                                                                                                                                                                                                                  | `cog-api.ts` → `loadDeclaredLayer`, `entry.ts`                                                               |

Les tests qui couvrent ces lignes : `packages/plugins/cog/src/__tests__/` — emplacement imposé par
le contrat (PC-09) — **et `e2e/17-cog.spec.js`**, que cette ligne omettait ; CG-19 a aussi sa preuve
navigateur, `e2e/58-style-swap-keeps-foreign-layers.spec.js`. Le spec est le seul
endroit qui éprouve le plugin de bout en bout : il vise `deploy-full`, appelle explicitement
`plugins.load("cog")`, et sert un vrai GeoTIFF (`e2e/fixtures/sample-cog.tif`, engendré dans le
dépôt par `e2e/fixtures/_gen-cog.cjs`) par des requêtes HTTP **à plage**, pour que le `geotiff.js`
réellement empaqueté décode de vrais octets. C'est lui qui verrouille `getInfo().epsg`, donc le
chemin `getGeoKeys()` de CG-03 — celui qu'aucune doublure de test ne prend.

---

## Configuration

**Le plugin n'a aucune configuration de module.** Aucun bloc `modules.cog`, aucune lecture de
`GeoLeaf.Config`, aucun gate. Vérifiable : `grep -rn "Config" packages/plugins/cog/src/` ne rend
rien.

**Une couche, en revanche, peut le nommer (2.0.0).** Une configuration de couche portant
`"plugin": "cog"` et `data.url` (absolue, http ou https) est rendue par son chargeur déclaratif
(CG-20), avec son `label` et son `zIndex` : c'est la forme de `flatgeobuf`, et le schéma de couche
n'a rien de propre à `cog`.

Ce n'est pas un manque — c'est la conséquence de sa nature. Le contrat (§5) prévoit qu'un plugin
qui a une configuration la place sous `modules.<id>`, mais rien n'oblige un plugin **impératif** à
en avoir : `cog` n'agit que lorsque l'intégrateur l'appelle, avec les options passées à l'appel.
Il n'y a donc rien à décider avant que la carte existe.

Toutes ses options sont des **options d'appel**, documentées dans le contrat exposé ci-dessous.

⚠️ **Conséquence pratique** : rien ne peut « désactiver » ce plugin **par profil**. Il n'est pas
pour autant toujours livré — et c'est un contrat que cette fiche ignorait. Son `package.json` porte
sous la clé `geoleaf` le **descripteur de livraison** que lit `scripts/lib/discover-plugins.cjs` :
`bundle`, `lazyChunks` et `includeFlag`, **tous trois obligatoires**. Un descripteur absent ou
incomplet **arrête** le build au lieu de prendre un défaut, et le motif est écrit sur place : un
défaut ne distingue pas « décidé » d'« oublié », or ce manifeste décide de ce qui part chez un
client. `cog` est l'un des rares plugins dont l'`includeFlag` n'est pas nul — c'est `includeCog` :
`deploy-full` l'embarque, `deploy-core` non, et `build-deploy.cjs` retire alors sa balise et son
bloc gaté d'`init.js`. La matrice des variantes vit dans `scripts/build-deploy.cjs` ; elle ne se
recopie pas ici.

---

## Contrat exposé

### API publique — `GeoLeaf.COG`

Montée par `entry.ts`, construite par `public-api.ts`, qui est une **pure ré-exportation** de
`cog-api.ts` (INV-FACADE — la façade ne porte aucune logique, et elle a été vidée pour cela : elle
tenait auparavant le compteur de couches, la sonde de fenêtre et tout le pipeline).

| Membre                      | Rend / fait                                                                  |
| --------------------------- | ---------------------------------------------------------------------------- |
| `addLayer(url, map, opts?)` | Charge, décode, pose (CG-14). Rend une **poignée** — le seul chemin d'entrée |
| `removeLayer(map, layerId)` | Retire la couche par identifiant (CG-17)                                     |
| `getInfo(url, opts?)`       | Métadonnées seules, aucun pixel                                              |

La poignée rendue porte `id`, `remove()` et `update(opts)`.

### Options d'appel

| Option     | Effet                                                                                  |
| ---------- | -------------------------------------------------------------------------------------- |
| `id`       | Identifiant de couche et de source ; auto-généré s'il est absent                       |
| `opacity`  | Opacité de la couche raster                                                            |
| `overview` | `"auto"` (défaut) ou un index d'aperçu — `0` étant la pleine résolution                |
| `bands`    | Trois indices pour du RVB, un seul pour une bande unique — **numérotés à partir de 1** |
| `colorMap` | Palette de 256 entrées RVBA, appliquée **seulement** en bande unique                   |
| `nodata`   | Force la valeur de transparence, par-dessus celle du fichier                           |
| `signal`   | Signal d'abandon                                                                       |
| `maxBytes` | Plafond de la garde de volume (CG-06)                                                  |
| `zIndex`   | Rang parmi les couches, sur la carte du core (CG-14) ; `0` par défaut                  |
| `label`    | Nom au gestionnaire de couches, sur la carte du core (CG-14) ; l'identifiant à défaut  |

Les types correspondants sont **ré-exportés depuis `entry.ts`** — `CogInfo`, `CogLayerHandle`,
`CogLayerOptions`, `CogLoadOptions`, `CogRasterData` —, donc utilisables par un consommateur typé
sans importer un chemin interne.

### Événements et i18n

**Aucun** événement émis, **aucun** écouté, **aucun** dictionnaire i18n. Le plugin n'a pas
d'interface : il n'a rien à annoncer ni à traduire.

⚠️ Un événement le concerne malgré tout, mais il ne vient pas de lui : le core émet
`geoleaf:plugin:loaded` **après** l'appel d'enregistrement, et la liste des plugins chargés se lit
par `GeoLeaf.plugins.getLoadedPlugins()`.

---

## Décisions de conception

| Décision                                                                     | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Alternative écartée                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plugin séparé, pas une capacité in-core**                                  | Il porte une dépendance de décodage TIFF que 100 % des bundles paieraient pour un format que peu de déploiements servent. Un plugin publié se charge quand on en a besoin                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Une capacité in-core — le poids serait dans toutes les entrées                                                                                                                                                                |
| **Une image statique, pas un rendu tuilé**                                   | Le tuilage dynamique demande un service serveur ; l'intérêt du COG est justement de s'en passer. L'image statique couvre le cas « fond de référence » sans infrastructure                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Réimplémenter un tuileur côté navigateur                                                                                                                                                                                      |
| **Garde de volume plutôt qu'un chargement paresseux du fichier entier**      | Un aperçu mal préparé peut représenter un volume qui épuiserait la mémoire de l'onglet. Échouer avec un message qui **nomme la sortie de secours** vaut mieux qu'un onglet figé                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Charger sans plafond                                                                                                                                                                                                          |
| **Estimation pessimiste du volume** (4 octets par échantillon)               | La taille réelle dépend du type de données du fichier ; surestimer fait échouer tôt plutôt que pendant le décodage                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Lire le type puis estimer — un aller-retour de plus pour un plafond de sécurité                                                                                                                                               |
| **Choix d'aperçu sur la largeur de fenêtre**                                 | Décoder plus de pixels que l'écran n'en affiche est du travail perdu, et c'est le principal levier de coût de ce plugin                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Toujours la pleine résolution                                                                                                                                                                                                 |
| **Métadonnées mémorisées pour la mise à jour**                               | Changer une opacité ou une palette ne change pas le fichier : re-télécharger ses en-têtes serait un aller-retour réseau gratuit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Re-lire à chaque mise à jour                                                                                                                                                                                                  |
| **Deux chemins d'extraction du code EPSG**                                   | La bibliothèque de lecture a changé de représentation entre deux versions majeures ; l'ancien chemin sert encore les doublures de test. Aucun des deux ne jette                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | N'en garder qu'un — casserait soit les fichiers réels, soit les tests                                                                                                                                                         |
| **Canevas hors écran quand il est UTILISABLE, pas quand il existe**          | Décoder un gros raster sur le canevas du document bloque le fil principal ; le repli reste correct, simplement moins fluide. ⚠️ La condition porte sur l'**obtention effective** du contexte 2D : un environnement peut exposer le constructeur et rendre `null` — la sonde ne coûte rien, deux `getContext("2d")` sur une même surface rendent le même contexte                                                                                                                                                                                                                                                                            | Exiger le canevas hors écran — exclurait des navigateurs encore en service · se fier au seul `typeof OffscreenCanvas` — c'est la forme qui a rendu une surface sans contexte, et `rastersToCanvas` jetait une ligne plus loin |
| **Une couche du core, et le repli sur la carte** (2.0.0)                     | Une image posée par-dessus tout ne s'empile pas entre les données, n'a pas de ligne au gestionnaire et échappe aux thèmes. Le core tient désormais des couches image (`docs/specs/capacites/raster-layer.md`) : le plugin lui remet la sienne par l'API publique, comme un intégrateur, au lieu d'ouvrir un second chemin. Le repli garde le comportement d'avant pour une carte que le core ne pilote pas et pour un core plus ancien                                                                                                                                                                                                      |
| **L'image passe au moteur par un protocole, jamais par une URL** (1.0.7)     | MapLibre 6 charge une source `image` par `fetch()`, une URL `blob:` comme une `data:` : toutes deux relèvent du `connect-src` de la page, et la politique livrée (`'self' https:`) les refusait — la source ne se chargeait jamais, la tuile ne s'affichait pas, le style disait tout en place. Le plugin enregistre le protocole `geoleaf-cog` (`maplibregl.addProtocol`), qui rend l'`ImageBitmap` dessiné sans aucune requête ; les bitmaps d'une couche sont fermés à son retrait. Sans registre de protocoles chez l'hôte, repli sur l'URL de données d'avant. Gardé par `e2e/17-cog.spec.js` (image chargée, aucune violation de CSP) | Élargir `connect-src` à `blob:` ou `data:` : une ouverture de la CSP des deux livrables pour un seul plugin                                                                                                                   |
| **Indices de bandes numérotés à partir de 1**                                | C'est la convention du domaine géospatial (GDAL, QGIS) ; l'intégrateur lit son fichier avec ces outils                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Compter à partir de 0, comme le tableau interne                                                                                                                                                                               |
| **Pixels sans donnée laissés transparents**                                  | Le tampon de pixels est créé à zéro : ne rien écrire **est** la transparence. C'est plus sûr que de peindre puis d'effacer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Peindre une couleur de fond                                                                                                                                                                                                   |
| **La façade a été vidée de sa logique**                                      | `public-api.ts` **était** l'implémentation, ce que le contrat interdit (INV-FACADE) : une façade doit pouvoir être lue en dix secondes pour savoir ce qui est public                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Laisser le pipeline dans la façade                                                                                                                                                                                            |
| **Enregistrement immédiat dans `entry.ts`, chargement PARESSEUX par l'hôte** | Le plugin n'a ni action de barre d'outils ni écouteur à attendre : une fois son bundle évalué, son API doit être là. Mais le bundle, lui, n'a pas à être sur le chemin critique — c'était le plus lourd de la flotte —, d'où le `registerLazy` d'`init.js` depuis le 07/08/2026, déclenché par un `plugins.load("cog")` explicite                                                                                                                                                                                                                                                                                                           | Une balise `<script>` eager dans `index.html` : c'était la forme d'origine, et elle a été retirée pour ce motif                                                                                                               |

---

## Dépendances et frontières

### Conformité au contrat gelé

Le plugin est vérifié par `scripts/verify-plugin-contract.cjs`, câblé **en mode bloquant** dans
`ci:local` **et** dans `.husky/pre-commit` (`--fail`).

⚠️ **Deux « 13 » se ressemblent et ne désignent pas la même chose.** Le §2.4 de la roadmap écrit
« PC-01…PC-13, 13/13 conformes » ; mesuré, ce sont **deux faits distincts** qui coïncident :

| Ce qu'on croit lire | Ce que la gate mesure                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 13 contrôles        | **Il n'y a pas de PC-06** — les contrôles sont PC-01…PC-05 et PC-07…**PC-15**, plus PC-04-WIDE. ⚠️ Cette case s'est arrêtée à PC-13, puis à PC-14 : `PC-14` (la `profileKey` d'un plugin sous `modules.<pluginId>`) a été posé le 17/08/2026, `PC-15` (le schéma de profil nomme exactement les blocs `modules.<id>` qu'un plugin lit) le 28/09/2026, et l'énumération se relit dans l'en-tête de `scripts/verify-plugin-contract.cjs`, jamais ici                                |
| 13 conformes        | **Autant de plugins que le dépôt en publie** — `node scripts/verify-plugin-contract.cjs` rend le ratio. ⚠️ Cette case a recopié « **13** plugins », puis « **12** » après la fusion d'`addpoi` dans `editor` — justes à leur date, faux depuis : la flotte a grandi (`position-share`, puis `routing` et `navigation`). Un compte recopié dans la case même qui pose qu'il se **mesure** se périme comme les autres ; il se lit à la commande qui précède, et nulle part ailleurs |

Les contrôles qui portent sur cette fiche : PC-01 (`entry.ts` existe), PC-02 et PC-03
(l'enregistrement et la complétude de son manifeste), PC-11 (le jeton de version), PC-05
(`package.json`), PC-12 (nom et format du bundle produit), PC-08 (taille de fichier), PC-09
(emplacement des tests). PC-07, PC-13 et **PC-14** ne le concernent pas : **il n'écrit ni HTML ni CSS**, et il ne déclare aucune `profileKey` — `grep -rn "profileKey" packages/plugins/cog/src/` ne rend rien, ce qui est la conséquence directe du §Configuration ci-dessus. **PC-15** tient ce même §Configuration du côté du schéma : aucun bloc `modules.cog` n'est lu, donc aucun n'est nommé dans `profile.schema.json`.

### Dépendances

| Dépendance                   | Nature                                                                                                                                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`              | Dépendance d'espace de travail — le plugin se charge **après** le core et **avant** `GeoLeaf.boot()`                                                                                    |
| Bibliothèque de lecture TIFF | La seule dépendance de production tierce — c'est elle qui justifie le plugin séparé                                                                                                     |
| `@geoleaf/host-runtime`      | Déclarée en **dépendance de développement**, regroupée à la construction : un type dans `entry.ts` et `host-layer.ts`, et le seam `declareOwnedStyleIds` dans `cog-renderer.ts` (CG-19) |

⚠️ **`cog` consomme `host-runtime` à deux niveaux, et le premier reste un écart de génération.**
`entry.ts` n'en prend qu'un type (`GeoLeafHost`) et écrit `globalThis as { GeoLeaf?: … }` à la main,
là où les plugins plus récents importent la fonction d'accès (`getGeoLeaf()`) — ce n'est pas une
non-conformité, aucun contrôle du contrat ne l'exige, et la forme récente est celle de `geocoding`.
Depuis la 1.0.4, `cog-renderer.ts` en importe aussi une **valeur** : `declareOwnedStyleIds`, le seam
par lequel sa couche traverse un changement de fond (CG-19). ⚠️ Cette fiche a longtemps dit « **en
type seulement** » : c'était vrai jusque-là, et ne l'est plus.

**Aucune dépendance sur MapLibre** : le plugin reçoit la carte en argument et n'en consomme qu'une
vue **structurelle** locale (`types.ts` → `MapLike` : six méthodes). PC-10 ne s'applique donc pas —
il n'y a rien à déclarer en dépendance de pair.

### Frontières

- **Au-delà du montage, deux accès au namespace.** CG-14 lit `GeoLeaf._RasterLayer` (présence
  seule), `GeoLeaf.Core.getMap().getNativeMap()` pour reconnaître la carte du core, puis appelle
  `GeoLeaf.Layers.create`, `Layers.hasLayer` et `GeoJSON.removeLayer` (`host-layer.ts`). Le repli
  de CG-19 lit `GeoLeaf.Core` (`listMaps`, `getMap`), par le seam de `host-runtime`, pour trouver
  l'adaptateur qui pilote la carte reçue. Ni la configuration, ni l'état des couches. ⚠️ Ce montage
  a une **contrepartie dans le core** que cette fiche ne nommait pas : `COG` est déclaré
  dans `packages/core/src/global.d.ts`, faute de quoi un intégrateur compilant contre les types
  publiés prend un `TS2339` sur une API que le plugin monte pourtant à l'exécution. La chaîne est
  gardée aux deux bouts — `plugin-namespace-declared.guard.test.js` refuse un namespace monté et
  non déclaré, `scripts/verify-host-contract-sync.cjs` (`npm run check:host-sync`) refuse un membre
  déclaré et absent d'un boot core seul sans motif écrit. Le core ne peut pas typer ce membre —
  il n'importe aucun greffon — : il lit le registre `GeoLeafPluginApis`, que `src/entry.ts` augmente
  de `COG: CogApi`. Qui installe le paquet a `GeoLeaf.COG` typé ; sans lui le membre reste `unknown`,
  jamais `any`.
- **Aucune CSS**, aucune écriture de HTML : rien à assainir, rien à purger.
- **Aucun couplage à un autre plugin** — `requires` et `optional` sont vides, et c'est vrai au sens
  fort : il n'y a aucune lecture d'un namespace de plugin.
- Sur la carte du core, la couche produite est une couche du core : rang, opacité, visibilité et
  thèmes sont les siens (`docs/specs/capacites/raster-layer.md`). Le plugin n'a pas à les gérer.

---

## Écarts au CDC source

Le CDC `CDC_plugin-cog.md` (v1.2.0, 16/06/2026) a été **consommé** en écrivant cette fiche, puis
retiré du dossier de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                                                                                                  | Ce que dit le dépôt                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « le plugin est **lazy-loadé** »                                                                                               | **Vrai de l'hôte, faux du plugin** : `entry.ts` appelle bien `plugins.register`, mais `init.js` le déclare par `registerLazy` depuis le 07/08/2026. Cette case a rendu « Faux » sans réserve — le CDC avait raison sur le chargement, tort sur l'enregistrement |
| « même modèle que **`plugin-storage`** »                                                                                       | Ce paquet s'appelle **`offline-ui`** depuis la restructuration                                                                                                                                                                                                  |
| « `geotiff.js` ajoute **~30 KB gzip** », « moins de 5 % en ont besoin »                                                        | Chiffres mesurables ou estimés recopiés en prose — non repris, par la règle 1                                                                                                                                                                                   |
| « **Node.js ≥ 18** »                                                                                                           | Le dépôt exige **≥ 22** — `.nvmrc` et le champ `engines.node` de `package.json` en sont la source                                                                                                                                                               |
| ✅ Les **limites** du §1.14 (pas de streaming, pas de reprojection, image statique, TIFF non géoréférencé, canevas hors écran) | **Toutes exactes**, et reprises au §Périmètre — c'est la partie la plus utile du CDC                                                                                                                                                                            |
| ✅ Le tableau des contraintes techniques du §2.15                                                                              | Exact hormis la version de Node ci-dessus                                                                                                                                                                                                                       |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le positionnement (le COG est un
standard de l'industrie géospatiale lisible par morceaux via HTTP, ce qui le rend utilisable sur le
web même pour de très gros fichiers), l'audience visée, ce que voit l'utilisateur final — dont la
pixelisation au zoom, qui est la conséquence directe de l'image statique —, et les alternatives
écartées de la table §Décisions.
