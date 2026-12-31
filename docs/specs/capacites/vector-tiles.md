---
type: spec-capacite
title: vector-tiles — les couches métier en tuiles vectorielles MVT
capability_id: vector-tiles
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# vector-tiles — les couches métier en tuiles vectorielles MVT

**Type :** capacité in-core (**de politique**) · **Code :** `packages/core/src/capabilities/vector-tiles/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Core 4.2.0 : des tuiles activées sans `tilesUrl` absolue le disent dans le journal ; `tilesDirectory` est dépréciée. Relu : VT-11 et §Configuration.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre** — `5fac634b7` ne touche du sujet que des commentaires : les citations de suites de test passées de `.js` à `.ts`. Le code ne change pas.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Cette capacité ne suit pas le patron des autres.** Elle n'a **ni `config.ts`, ni
> `lifecycle.ts`, ni `module.ts`, ni `public-api.ts`, ni façade ESM, ni `gate`, ni `configSchema`**.
> Aucune de ces absences n'est un oubli : chacune a un motif, écrit dans le code et repris ici. La
> section §Le patron absent les rassemble — c'est la section à lire en premier si l'on vient d'une
> autre fiche.

---

## Périmètre

### Ce que la capacité fait

Elle rend une **couche métier** en **tuiles vectorielles MVT** (Mapbox Vector Tile) au lieu de la
charger en GeoJSON : quand le bloc `vectorTiles` d'une couche porte `enabled: true` et une URL de tuiles **absolue**, le
chargeur GeoJSON lui passe la main, et elle installe une source MapLibre native de type `vector`
plus ses sous-couches de rendu.

C'est ce qui rend affichable un jeu de plusieurs dizaines de milliers d'entités : le navigateur ne
récupère que les tuiles dans le champ de vue, au niveau de généralisation du zoom courant.

### Ce qu'elle ne fait pas

- ⚠️ **Elle ne rend pas les FONDS de carte vectoriels.** Plusieurs profils pointent leur
  `basemaps.json` vers un style MapLibre (par exemple une couche IGN dont l'URL contient
  `vectorTiles`) : ces fonds sont rendus nativement par MapLibre à travers le module
  _baselayers_ et **ne touchent jamais ce code**. C'est la confusion la plus probable sur cette
  capacité.
- **Elle ne construit rien côté MapLibre.** Depuis le socle B.1, la construction moteur vit dans
  `adapters/maplibre/maplibre-vector-tiles.ts` ; la capacité résout et délègue à
  `IMapAdapter.addVectorTileLayer` / `updateVectorTileLayerStyle`.
- **Elle ne s'active pas globalement.** Il n'y a pas de `modules.vectorTiles.enabled` — voir
  §Configuration.
- **Elle ne génère pas les tuiles.** Produire les `.pbf` est une tâche de préparation de données,
  hors du core.
- **Elle n'est pas obligatoire.** Ses deux consommateurs retombent sur le chemin GeoJSON en son
  absence, sans configuration particulière.

### Quand basculer une couche — la doctrine, pour que la question ne se repose pas

Le mode GeoJSON charge le **jeu entier** côté client : chaque entité est téléchargée, parsée et
tenue en mémoire, quel que soit le champ de vue. Ce coût croît avec la donnée, pas avec l'usage —
et c'est le seul facteur : le mécanisme lui-même n'a pas de seuil au-delà duquel il « casse ».

**La sortie structurelle est cette capacité, couche par couche** — pas la simplification des
données, qui abaisse le coût d'un facteur constant et se refait à chaque croissance. Les tuiles
inversent la dépendance : le navigateur ne récupère que le champ de vue, au niveau de
généralisation du zoom courant, et le volume total du jeu cesse d'être ce qui gouverne.

Les signes qui commandent la bascule se **mesurent**, ils ne s'estiment pas :

- le chargement d'une couche pèse visiblement sur le premier affichage — l'attribution du reveal
  de `scripts/probe-boot-waterfall.mjs` la nomme, avec son poids et son instant de fin ;
- l'interaction dégrade après chargement (filtres, survol) sur cette couche seule ;
- la donnée est re-téléchargée entière pour des sessions qui n'en regardent qu'une fraction.

La bascule est **réversible et localisée** : ajouter `data.vectorTiles.enabled: true` et une
`tilesUrl` **absolue** à la définition de la couche (la recette de réarmement est portée en
`_comment` par les couches désarmées des profils livrés) ; retirer `enabled` la rend au GeoJSON
(vrai depuis la 3.23.0 : seul `enabled: false` le faisait, `shouldUseVectorTiles`).
Aucun autre fichier ne bouge, aucune autre couche n'est affectée.

⚠️ **Mais la couche basculée perd le filtre du panneau** (VT-15). Le filtre juge les entités en
mémoire, et une couche en tuiles n'en garde aucune : sous n'importe quel champ, elle reste entière.
Une couche que les utilisateurs filtrent ne se bascule donc pas sans renoncer à ce filtre. La
recherche locale (`GeoLeaf.Layers.search`) ne la lit pas non plus : même cause, et c'est écrit dans
[`CDC_kernel.md`](../CDC_kernel.md). Les étiquettes, elles, suivent la couche (VT-14).

**Ce que la bascule exige et que le dépôt ne fournit pas** : les tuiles elles-mêmes. Produire les
`.pbf` est une préparation de données, hors du core — c'est le prix de l'inversion, et il est
payé une fois par jeu, pas à chaque session.

---

## Le patron absent, et le motif de chaque absence

| Fichier du patron         | Présent ? | Motif                                                                                                                                                                                                                               |
| ------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `install.ts`              | ✅        | Ancre unique — l'importer est la seule chose qu'un preset fait pour embarquer la capacité                                                                                                                                           |
| `<id>-capability.ts`      | ✅        | La déclaration, sans `gate` ni `configSchema`                                                                                                                                                                                       |
| `config.ts`               | ❌        | La configuration est **par couche** (`data.vectorTiles`), pas app-globale : il n'y a pas de bloc `modules.*` à lire. Motif inscrit dans `__tests__/capabilities/scaffold-taxonomy.test.ts` → `NO_CONFIG_ACCESSOR`                   |
| `module.ts`               | ❌        | Capacité **de politique** (_pull-based_), comme `cluster` : elle ne possède aucun cycle de vie `ICoreModule` et ne branche aucun écouteur. Le chargeur l'interroge à la demande                                                     |
| `lifecycle.ts`            | ❌        | Corollaire : rien à monter, rien à démonter                                                                                                                                                                                         |
| `public-api.ts`           | ❌        | Sa surface est **interne** : le seam `GeoLeaf._VectorTiles`, pas une API d'intégrateur                                                                                                                                              |
| Façade `api/geoleaf.*.ts` | ❌        | Corollaire du précédent, et `bundle-esm-entry.ts` le dit sur place                                                                                                                                                                  |
| `gate`                    | ❌        | Le contrat l'autorise (`contracts/capability.contract.ts` : _« No `gate` → always enabled »_). Inventer `modules.vectorTiles.enabled` ajouterait un paramètre public qui ne garde rien que la configuration de couche ne garde déjà |
| `configSchema`            | ❌        | Ses clés devraient correspondre à des champs sous un chemin de configuration de capacité, et cette capacité n'en a aucun. La source de vérité est le schéma **de couche**                                                           |

### Pourquoi c'est une capacité, alors

Avant le S5, elle était importée **statiquement** par `globals/globals.geojson.ts` — un module
kernel — ce qui l'épinglait dans la clôture eager de **tous** les bundles, y compris celui d'un
consommateur qui ne servira jamais une tuile. La reclasser en capacité a coupé cette arête ; le
socle B.1 a ensuite sorti la construction MapLibre vers l'adaptateur, réduisant encore
l'orchestrateur.

Elle est atteinte par exactement **deux** sites, qui retombent sur un autre chemin en son absence :
c'est aussi le trajet de toute couche dont le bloc n'est pas activé.

---

## Fonctionnalités

| ID    | Fonctionnalité                                                 | Entrée                                                                                                        | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Code                                                                                                                       |
| ----- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| VT-01 | Décision « cette couche passe en MVT »                         | `data.vectorTiles` portant `enabled: true` et une `tilesUrl` **absolue** (`http(s)://`, `//`, `/` ou PMTiles) | `shouldUseVectorTiles(def)` rend `true` ; le chargeur sort par cette branche avant OGC API et avant le GeoJSON                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `vector-tiles.ts` → `shouldUseVectorTiles`                                                                                 |
| VT-02 | Refus d'une URL relative                                       | `tilesUrl` relative, ou `enabled` autre que `true`, ou pas de bloc                                            | `false` — la couche suit le chemin GeoJSON, **par choix** : un chemin relatif est dérivé et les `.pbf` peuvent ne pas exister                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `vector-tiles.ts` → `shouldUseVectorTiles`                                                                                 |
| VT-03 | Lecture du bloc aux deux emplacements                          | `def.vectorTiles` **ou** `def.data.vectorTiles`                                                               | Le premier trouvé gagne (racine avant `data`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `vector-tiles.ts` → `_getVTConfig`                                                                                         |
| VT-04 | Résolution du gabarit d'URL                                    | Bloc de configuration résolu                                                                                  | L'URL absolue est renvoyée telle quelle — une archive PMTiles (fichier `.pmtiles`, chaîne de requête admise, ou adresse `pmtiles://`) l'est en adresse `pmtiles://`, que l'adaptateur déclare en `url` de source et non en gabarit (VT-16) ; sinon un chemin `…/{z}/{x}/{y}.pbf` est dérivé du profil (voir VT-11)                                                                                                                                                                                                                                                                                                                                                                                                                        | `vector-tiles.ts` → `_resolveTileUrl`                                                                                      |
| VT-05 | Chargement du style par défaut                                 | `def.styles.default` déclaré                                                                                  | Style chargé via `_GeoJSONLayerConfig.loadDefaultStyle` ; un échec est **journalisé et absorbé**, la couche se charge quand même                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `vector-tiles.ts` → `_loadVtStyle`                                                                                         |
| VT-06 | Installation de la source et des sous-couches                  | Spécification résolue                                                                                         | L'adaptateur crée **une** source `vector` et les sous-couches de la géométrie déclarée — remplissage et contour pour un polygone, ligne (et son liseré s'il est activé, et sa bande de saisie — VT-07) pour une ligne, cercle pour un point, extrusion seule pour `fill-extrusion` — **une fois le style de la carte chargé** (`utils/general/style-ready.ts`, `whenStyleReady`). Jusqu'au 27/09/2026 la couche se construisait sans l'attendre : au boot le chargeur de profil l'atteignait pendant le chargement du style, MapLibre JETAIT « Style is not done loading », la couche était journalisée en échec et seul un passage différé de l'applicateur de thème la recréait (`e2e/65`, vu rouge sur la console)                     | `vector-tiles.ts` → `_buildVtSpec` puis `addVectorTileLayer`                                                               |
| VT-07 | Liaison des interactions                                       | `interactive` différent de `false`                                                                            | Infobulles et popups branchées par le lieur GeoJSON partagé, sur les sous-couches créées. Une ligne reçoit sous son trait une bande transparente `hit`, large de 2 × la tolérance, liée au même écouteur : elle se clique à côté de son trait (3.24.0). Tolérance : `interaction.lineHitTolerance` de la couche, sinon `ui.lineHitTolerance`, sinon 6 ; `0` ou `false`, et des tuiles non interactives, ne posent aucune bande. Toujours confinée aux lignes, couche « mixed » ou non ; un restyle ne la touche pas                                                                                                                                                                                                                       | `vector-tiles.ts` → `bindFeatureInteractionEvents`                                                                         |
| VT-08 | Enregistrement dans l'état partagé                             | Couche chargée                                                                                                | Une entrée portant `isVectorTile: true` dans `GeoJSONShared.state.layers`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `vector-tiles-layer-data.ts` → `buildVtLayerData`                                                                          |
| VT-09 | Recalcul de visibilité par zoom                                | Couche chargée                                                                                                | `_GeoJSONLayerManager.updateLayerVisibilityByZoom()` est appelé s'il est monté                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `vector-tiles.ts` → `loadVectorTileLayer`                                                                                  |
| VT-10 | Restylage à chaud                                              | `setLayerStyle` sur une couche MVT                                                                            | Le style est appliqué aux sous-couches via `updateVectorTileLayerStyle` — `defaultStyle`, sinon `style`, sinon le style plat que remet le sélecteur de styles (3.23.0 : sans lui, un changement de style rendait la couche à ses défauts) ; **inerte** si la couche n'est pas MVT                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `vector-tiles.ts` → `updateLayerStyle`                                                                                     |
| VT-11 | Repli « répertoire de tuiles »                                 | Aucune URL absolue                                                                                            | Chemin dérivé `<basePath>/<profil>/<répertoire de couche>/<tilesDirectory>/{z}/{x}/{y}.pbf` — **inatteignable en production**, et des tuiles activées sans URL absolue le disent dans le journal                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `vector-tiles.ts` → `_resolveTileUrl`, voir §Décisions                                                                     |
| VT-12 | Échecs francs                                                  | Pas de bloc, URL irrésolue, adaptateur sans support MVT                                                       | Une exception explicite, préfixée `[VectorTiles]` — la couche échoue, pas la carte                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `vector-tiles.ts` → `loadVectorTileLayer`, `_resolveVtAdapter`                                                             |
| VT-13 | Seam additif et idempotent                                     | `registerGlobals(gl)` appelé une ou plusieurs fois                                                            | `GeoLeaf._VectorTiles` posé, sans écraser le reste du namespace                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `install.ts`                                                                                                               |
| VT-14 | Étiquettes de la couche                                        | Style portant un objet `label`, ou `labels.enabled` dans la définition                                        | Les étiquettes sont armées au chargement, comme sur le chemin GeoJSON, et la couche de symboles lit la _source-layer_ que l'adaptateur a enregistrée pour la couche. Jusqu'au 26/09/2026, elle n'en nommait aucune : MapLibre la refusait (un événement `error`, jamais une exception) et le bouton restait allumé sans rien dessiner. Une couche créée par `Layers.create()` n'armait pas non plus ses étiquettes                                                                                                                                                                                                                                                                                                                        | `vector-tiles.ts` → `loadVectorTileLayer`, `capabilities/labels/label-renderer.ts`                                         |
| VT-15 | **Aucun filtre du panneau**                                    | Filtre appliqué, `Layers.setVisibleSubset`                                                                    | La couche reste entière : le prédicat du filtre s'exécute sur les entités en mémoire, et l'entrée d'une couche MVT n'en porte aucune (`features: []`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `kernel/geojson/geojson-filter.ts` → `_applyFeatureVisibilityForLayer`                                                     |
| VT-16 | Couche sur une archive PMTiles                                 | `tilesUrl` en `.pmtiles` ou `pmtiles://`                                                                      | La source est déclarée par `url: "pmtiles://…"` : le protocole branché à l'initialisation de l'adaptateur (`adapters/maplibre/maplibre-pmtiles.ts`, bibliothèque chargée à la première requête) rend un TileJSON lu dans l'en-tête de l'archive — plage de zoom et emprise comprises, qui remplacent `minZoom`, `maxNativeZoom`, `scheme` et `bounds` du bloc pour la source — puis lit chaque tuile par plage d'octets. Jusqu'au 14/12/2026 une archive en `https://` partait comme gabarit (fichier entier demandé à chaque tuile, couche vide sans erreur) et une adresse `pmtiles://` était refusée par VT-01 (`e2e/141`, vu rouge)                                                                                                   | `vector-tiles.ts` → `_engineTileUrl` ; `adapters/maplibre/maplibre-vector-tiles.ts` → `_buildVtSourceConfig`               |
| VT-19 | Une couche « mixed » confine chaque sous-couche à sa géométrie | `geometryType: "mixed"` — une source-layer portant points, lignes et polygones                                | Les sous-couches fill, line et circle reçoivent à leur construction la garde de géométrie des couches GeoJSON (`withGeometryGuard`) : le moteur ne contrôle pas le type au remplissage des buckets, et sans elle un cercle se dessinait sur chaque sommet de ligne et de polygone. Une source-layer homogène ne reçoit aucun filtre. Établi sur une tuile réelle portant les six géométries (`e2e/72-vector-tile-mixed-geometry.spec.ts`). ⚠️ Aucun profil du dépôt n'en déclare. `"mixed"` est dans l'énumération du schéma de couche (`geometry`, `geometryType`), qui le refuse sur toute couche sans bloc de tuiles nommant son URL (`profiles/schemas/layer-config.schema.json`) : ailleurs, il ne nomme aucune famille de géométrie | `adapters/maplibre/maplibre-vector-tiles.ts` (`_addVtSubLayer`)                                                            |
| VT-17 | La couche prend son rang parmi les autres                      | `zIndex` de la définition (défaut `0`)                                                                        | Les sous-couches sont insérées sous la couche de rang strictement supérieur le plus bas, GeoJSON comprises, au-dessus de leurs égales — le même calcul que pour une couche GeoJSON. Une couche sans `zIndex` est donc **sous** toutes les autres                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `adapters/maplibre/maplibre-vector-tiles.ts` → `getInsertBeforeId`                                                         |
| VT-18 | Crédit de la couche                                            | `data.attribution`, `data.licence`                                                                            | « crédit · licence » (l'un seul si l'autre manque) dans l'attribution de la carte tant que la couche est dessinée : la capacité le passe dans la spécification (`attribution`), l'adaptateur le nettoie (`sanitizeAttribution`) et le pose sur la source vectorielle, archive PMTiles comprise ; rien sans l'un ni l'autre (3.29.0)                                                                                                                                                                                                                                                                                                                                                                                                       | `vector-tiles.ts` → `_buildVtSpec` · `utils/general/layer-credit.ts` · `maplibre-vector-tiles.ts` → `_buildVtSourceConfig` |

Les tests qui couvrent ces lignes sont **répartis**, contrairement aux autres capacités :
`__tests__/capabilities/vector-tiles/install.test.ts` pour l'installeur (dont les assertions
« aucun gate », « aucun `createModule` », « aucun `sharedLifecycle` » — les absences sont
_testées_, pas seulement documentées), puis `__tests__/geojson/vector-tiles.test.ts` et
`__tests__/config/s13-layer-data.test.ts` pour la résolution et l'assemblage.

---

## Configuration

### Il n'y a pas de bloc de capacité

Cette capacité **ne déclare aucun paramètre sous `modules.*`**. Son activation est décidée
**couche par couche**, ce qui est la forme honnête : `shouldUseVectorTiles()` lit
`data.vectorTiles` de la définition de couche, une famille de configuration existante et
inventoriée (famille B5 de
[`inventaire_config_parametres.md`](../../reference/inventaire_config_parametres.md)).

C'est cette absence que la gate documentaire enregistre nommément —
`__tests__/guards/doc-capability-config.guard.test.ts` → `NO_CAPABILITY_CONFIG`.

### La vraie source de vérité — `profiles/schemas/layer-config.schema.json`

Bloc `data.vectorTiles` d'une définition de couche. Le schéma est en
`additionalProperties: false` : ce qui n'y figure pas est **rejeté** par
`node scripts/validate-profiles.cjs`.

| Clé              | Type               | Rôle                                                                                                                     |
| ---------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `enabled`        | `boolean`          | `true` est requis : toute autre valeur, ou la clé absente, laisse la couche en GeoJSON                                   |
| `tilesUrl`       | `string`           | Gabarit `{z}/{x}/{y}`, fichier `.pmtiles` ou adresse `pmtiles://` (VT-16). **Doit être absolu** pour que VT-01 déclenche |
| `tilesDirectory` | `string`           | **Dépréciée, sans effet** : le chemin dérivé (VT-11) n'est jamais atteint. Retrait à la 5.0                              |
| `layerName`      | `string`           | Nom de la _source-layer_ dans le MVT ; repli sur l'`id` de la couche                                                     |
| `minZoom`        | `number`           | Zoom minimal — porté à la fois sur la source et sur les sous-couches                                                     |
| `maxZoom`        | `number`           | Zoom maximal des sous-couches                                                                                            |
| `maxNativeZoom`  | `number`           | Zoom natif maximal servi par la source (`maxzoom` MapLibre)                                                              |
| `interactive`    | `boolean`          | `false` : ni popup ni infobulle branchée, ni bande de saisie des lignes                                                  |
| `scheme`         | `"xyz"` \| `"tms"` | Grille de tuiles — `"tms"` (y vers le haut, par exemple la Géoplateforme IGN)                                            |

### ⚠️ Deux clés que le code lit et que le schéma refuse

Mesuré sur `profiles/schemas/layer-config.schema.json` au SHA de vérification :

| Clé lue par le code                        | Statut dans le schéma                                                       | Conséquence                                                                                                                                                     |
| ------------------------------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data.vectorTiles.bounds` (`number[]`)     | **Absente**, et le bloc est `additionalProperties: false`                   | `_buildVtSpec` la transmet à l'adaptateur, mais un profil qui la déclare est **rejeté** par le validateur : le chemin est inatteignable depuis un profil valide |
| `vectorTiles` **à la racine** d'une couche | **Absente** de la racine du schéma, elle-même `additionalProperties: false` | `_getVTConfig` la cherche en premier, mais aucun profil valide ne peut la porter                                                                                |

Ce n'est **pas** couvert par `scripts/check-config-coverage.cjs` : cette gate est bidirectionnelle entre
les **schémas** et l'**inventaire**, pas entre le **code** et les schémas. Écart consigné ici et
versé au registre de dette technique du dépôt de travail. Il n'est **pas** corrigé
dans cette passe : trancher demande de décider si l'on élargit le schéma (les deux formes
deviennent utilisables) ou si l'on resserre le code (les deux lectures tombent), et c'est une
décision de contrat de profil.

---

## Contrat exposé

### Aucune API publique, un seam interne

`install.ts` → `registerGlobals(gl)` pose `gl._VectorTiles = VectorTiles`. Le préfixe `_` est la
convention du dépôt pour une surface **interne** : pas de façade ESM, pas d'entrée dans la surface
d'intégrateur. `bundle-esm-entry.ts` l'énonce sur place.

Typage publié : `src/global.d.ts`, entrée `_VectorTiles?`. Son en-tête consigne un défaut réparé au
passage — **deux** modules kernel écrivaient chacun leur propre type structurel étroit, et les deux
étaient **disjoints**. Ne pas citer de numéro de ligne pour ce fichier.

`_VectorTiles` figure aussi dans le catalogue de modules (`kernel/api/module-catalog.ts`), qui est
ce que l'introspection énumère.

### Les deux consommateurs, et leur repli

| Site                                    | Lecture                                                                                                 | Repli en l'absence de la capacité                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `kernel/geojson/loader/single-layer.ts` | Par le localisateur de service `_loaderDeps.getVectorTiles()` (câblé dans `globals/globals.geojson.ts`) | Sortie ignorée → OGC API, worker, ou GeoJSON simple                                        |
| `kernel/geojson/layers/style.ts`        | Directement sur `GeoLeaf._VectorTiles`                                                                  | `adapter.setLayerStyle` — et **doublement sûr** : seule cette capacité pose `isVectorTile` |

La lecture est **paresseuse** dans les deux cas : le seam est relu à l'appel, donc l'ordre d'écriture
par rapport à l'initialisation du noyau GeoJSON est indifférent.

### Événements

**Aucun** émis, **aucun** écouté directement. Les interactions d'entité (popup, infobulle) sont
branchées par le lieur GeoJSON partagé, qui appartient au kernel : les événements observés sur une
couche MVT sont donc ceux du chemin GeoJSON, pas des événements propres à cette capacité.

---

## Décisions de conception

| Décision                                                              | Pourquoi                                                                                                                                                                                                                                                                  | Alternative écartée                                                                                                                                                      |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Capacité de politique**, sans `ICoreModule`                         | Elle est interrogée à la demande par le chargeur ; rien à initialiser, rien à détruire, aucun écouteur. Le registre de modules reste inchangé (un test l'affirme)                                                                                                         | Un module de cycle de vie — aurait ajouté un nœud au tri topologique pour du code qui n'a pas d'état de montage                                                          |
| **Aucun `gate`**                                                      | Le contrat autorise l'absence de gate (« toujours activée »), et l'activation réelle se décide par couche. Un `modules.vectorTiles.enabled` serait un paramètre public qui ne garde rien de plus                                                                          | Un gate global — ferait croire à un interrupteur qui ne commande pas ce qu'il semble commander                                                                           |
| **Déclenchement sur URL ABSOLUE seulement**                           | Un chemin relatif est **dérivé** de la structure du profil : les `.pbf` correspondants peuvent ne pas exister. Exiger l'absolu, c'est exiger un engagement explicite de l'auteur du profil                                                                                | Déclencher dès que `enabled: true` — c'est précisément ce qui a produit six couches d'un profil annonçant des tuiles inexistantes, **désarmées depuis dans les profils** |
| **Le repli « répertoire de tuiles » (VT-11) est conservé, pas purgé** | Il est couvert par de nombreuses assertions dans deux fichiers de test, dont plusieurs visent le chemin dérivé lui-même ; et il redevient vivant dès qu'on relâche la garde d'URL absolue — ce que « armer » les tuiles d'un profil voudrait dire                         | Le supprimer comme code mort — aurait effacé un comportement testé pour corriger ce qui était en réalité un problème de données                                          |
| **Aucun import de `adapters/maplibre/`**                              | La frontière moteur est à sens unique : un moteur autre que MapLibre ne doit demander de toucher que l'adaptateur, pas les capacités. Une règle ESLint l'interdit à tout `capabilities/**`                                                                                | Construire les couches ici — c'était l'état avant le socle B.1                                                                                                           |
| **`getNativeMap()` + lieur partagé** pour les interactions            | Passer par l'interface et par un utilitaire kernel n'est **pas** un import moteur : le patron est exactement celui du chargeur GeoJSON, ce qui garde un seul comportement d'interaction pour les deux chemins                                                             | Réimplémenter la liaison ici — deux comportements à maintenir en phase                                                                                                   |
| **Échec du style absorbé, échec de l'adaptateur fatal**               | Un style par défaut manquant dégrade l'apparence ; un adaptateur sans support MVT rendrait une couche silencieusement vide. Le premier se journalise, le second lève                                                                                                      | Traiter les deux pareil                                                                                                                                                  |
| **Surface interne (`_VectorTiles`), pas d'API publique**              | Un intégrateur n'a rien à piloter : il déclare `data.vectorTiles` sur sa couche et le chargeur fait le reste. Publier une surface créerait un second chemin d'activation                                                                                                  | `GeoLeaf.VectorTiles` avec une façade                                                                                                                                    |
| **Découpage en trois fichiers**                                       | `types.ts` et `vector-tiles-layer-data.ts` ont d'abord été extraits pour tenir la limite de taille de fichier ; depuis le socle B.1 l'orchestrateur est largement en dessous, et la séparation tient sur son propre mérite — une frontière de types, et un assembleur pur | Refusionner — reperdrait un assembleur sans effet de bord, aisément testable                                                                                             |

---

## Dépendances et frontières

### Aucune dépendance de cycle de vie

Pas de `module.ts`, donc aucune arête dans le tri topologique. Sa position dans
`presets/manifest.full.ts` est **libre** — le manifeste le dit sur place : elle ne possède ni module
ni fonction de menu, donc l'appendre à la fin laisse tous les index d'enregistrement
antérieurs intacts, ce qui compte parce que l'ordre d'insertion est observable par introspection.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                              | Statut vis-à-vis de R.8                          |
| --------------------------------------------------- | ------------------------------------------------ |
| `kernel/geojson/index.js`                           | **Baril** — conforme                             |
| `kernel/config/index.js` (`layerGeometry`)          | **Baril** — conforme                             |
| `kernel/geojson/core-types.js` (type seul)          | **Hub de types** — exception nommée par la règle |
| `kernel/geojson/loader/loader-types.js` (type seul) | **Hub de types** — exception nommée par la règle |

`bindFeatureInteractionEvents` et `GeoJSONShared` sont donc consommés **par le baril**, pas en
import profond. Si un symbole manque sur le baril, l'élargir est le geste que la règle désigne.

### Frontière moteur

`contracts/map-adapter.contract.ts` — `VectorTileLayerSpec`, et les méthodes
`addVectorTileLayer` / `updateVectorTileLayerStyle` / `getNativeMap`. **Aucun import de
`adapters/maplibre/`** : une règle ESLint l'interdit à tout `capabilities/**`, et cette capacité est
celle qui a motivé le déplacement de la construction moteur vers l'adaptateur.

### Accès au namespace global

La capacité lit `GeoLeaf.Config`, `GeoLeaf.Core`, `GeoLeaf._GeoJSONLayerConfig` et
`GeoLeaf._GeoJSONLayerManager` via `getGeoLeaf()`, en accès **défensif** et **typé structurellement**
(`types.ts` → `LayerConfigModuleLike`, `LayerManagerModuleLike`). Elle lit aussi `GeoLeaf.Labels`,
pour armer les étiquettes d'une couche chargée (VT-14) : ce membre-là est typé sur le namespace
lui-même, sans type structurel local. Depuis le core 3.33.0 aucune
façade du namespace ne porte de traîne `unknown` : un membre qui n'y est pas nommé ne se lit plus
par ce type, et le typage **ne s'élargit jamais en arrière vers `any`**.

**Aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
`scripts/verify-core-standalone.cjs`.
