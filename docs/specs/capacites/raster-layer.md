---
type: spec-capacite
title: raster-layer — une image empilée entre les couches de données
capability_id: raster-layer
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 3d4167b7e
date: 27 décembre 2026
---

# raster-layer — une image empilée entre les couches de données

**Type :** capacité in-core (**de politique**) · **Code :** `packages/core/src/capabilities/raster-layer/` ·
**Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (b86634424).** Une couche qui porte un bloc `time` est demandée à sa première date (`atFirstDate`), et son entrée au registre garde l'adresse d'origine (`rasterTemplate`), que le greffon `timeline` relit pour les autres dates. Sans bloc `time`, l'adresse est inchangée.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (contre-recette des profils de démonstration).** `fc9fa171e` : crédit nettoyé avant la source (RL-11), et posé sur la source vivante pour une image. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**.

> ⚠️ **Comme `vector-tiles`, cette capacité ne suit pas le patron des autres** : ni `config.ts`, ni
> `lifecycle.ts`, ni `module.ts`, ni `public-api.ts`, ni façade ESM, ni `gate`, ni `configSchema`.
> Sa configuration est **par couche**.

---

## Périmètre

### Ce que la capacité fait

Une couche dont la définition porte un bloc `data.raster` est une **image** — tuiles XYZ, WMS tuilé,
WMTS, ou image géoréférencée par ses quatre coins — dessinée **à son rang** parmi les couches de
données, et non sous elles comme un fond de carte. Elle a sa ligne au gestionnaire de couches, avec
un curseur d'opacité ; les thèmes l'allument et l'éteignent ; la légende montre son image ; un
changement de fond la garde à sa place ; une source tuilée qui le déclare est préparée hors ligne.

### Ce qu'elle ne fait pas

- **Aucune entité** : la couche ne porte ni popup, ni infobulle, ni filtre, ni table, ni étiquette.
  Le schéma refuse à côté de `data.raster` tout bloc qui agit sur des entités (`styles`, `join`,
  `cluster`, `table`, `write`, `labels`, `offline` de lecture…).
- **Pas de fond de carte** : l'état des fonds reste seul de son espèce. Les résolveurs des fonds sont
  appelés (`kernel/basemaps/index.ts`), jamais recopiés.
- **Pas de lecture de GeoTIFF** : un COG se décode dans le greffon `cog`, qui rend une image.

---

## Le patron absent, et le motif de chaque absence

| Fichier du patron       | Présent ? | Motif                                                                                                           |
| ----------------------- | --------- | --------------------------------------------------------------------------------------------------------------- |
| `install.ts`            | ✅        | Pose `_RasterLayer` et abonne le curseur d'opacité à la couture des lignes du gestionnaire                      |
| `<id>-capability.ts`    | ✅        | La déclaration, sans `gate` ni `configSchema`                                                                   |
| `config.ts`             | ❌        | La configuration est **par couche** (`data.raster`) ; `scaffold-taxonomy.test.ts` → `NO_CONFIG_ACCESSOR`        |
| `module.ts`             | ❌        | Capacité **de politique** : le chargeur l'interroge à la demande, elle ne possède aucun cycle de vie            |
| `lifecycle.ts`          | ❌        | Corollaire : l'unique écouteur (la couture des lignes) est posé une fois par l'installeur                       |
| `public-api.ts`         | ❌        | Un intégrateur déclare `data.raster` ; `GeoLeaf.Layers.create(def)` charge une couche raster par le même chemin |
| `gate` / `configSchema` | ❌        | Le contrat autorise l'absence de gate ; la source de vérité est le schéma **de couche**                         |

---

## Fonctionnalités

| ID    | Fonctionnalité              | Entrée                                                               | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Code                                                                                                                           |
| ----- | --------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| RL-01 | Résolution de la source     | `data.raster` (`kind` xyz, wms, wmts, image)                         | Une spécification moteur : gabarits de tuiles (sous-domaines dépliés, GetMap WMS à `{bbox-epsg-3857}`, WMTS lu dans ses GetCapabilities) ou image et ses coins — adresse http, https, data, ou `geoleaf-<nom>://` qu'un greffon a enregistrée auprès du moteur, tout autre schéma refusé ; `null` pour une source qui ne se résout pas                                                                                                                                                      | `kernel/basemaps/raster-source.ts`                                                                                             |
| RL-02 | Dessin au rang de la couche | `zIndex` de la définition                                            | Une source et une sous-couche `raster` (`gl-<id>-raster`), sous la couche de rang supérieur le plus bas et sous la sentinelle des points d'intérêt — le même calcul que pour une couche GeoJSON                                                                                                                                                                                                                                                                                             | `adapters/maplibre/maplibre-raster.ts`                                                                                         |
| RL-03 | Entrée dans l'état partagé  | Couche dessinée                                                      | Une entrée `isRaster: true`, `geometryType: "raster"`, sans entité : la ligne du gestionnaire, la visibilité des thèmes et la plage de zoom en découlent sans code propre                                                                                                                                                                                                                                                                                                                   | `raster-layer.ts`                                                                                                              |
| RL-04 | Thèmes                      | `layers[].visible` d'un thème                                        | La couche s'allume et s'éteint comme une autre ; montrée par un thème après le boot, elle est créée par le chargeur différé, qui reconnaît `data.raster` comme une source                                                                                                                                                                                                                                                                                                                   | `kernel/themes/theme-applier/deferred.ts`                                                                                      |
| RL-05 | Opacité au gestionnaire     | Ligne d'une couche raster **chargée**                                | Un curseur natif (clavier, nom de la couche, valeur lue en pourcentage) ; la ligne d'une couche vecteur reste telle quelle                                                                                                                                                                                                                                                                                                                                                                  | `opacity-control.ts`                                                                                                           |
| RL-06 | Légende                     | `legendUrl`, ou `"auto"` sur une source WMS                          | Une image (URL vérifiée avant le DOM, posée en propriété) ; `auto` demande `GetLegendGraphic` sur la première couche WMS ; une image en échec retire son seul item                                                                                                                                                                                                                                                                                                                          | `capabilities/legend/legend-raster.ts`                                                                                         |
| RL-07 | Hors ligne                  | `offline: true`, `offlineBounds`, `cacheMin/MaxZoom`                 | Les tuiles de l'emprise, sous l'adresse exacte que la carte demande (gabarit choisi par x + y, ligne retournée en TMS, bbox du moteur pour WMS) ; une image n'en a aucune                                                                                                                                                                                                                                                                                                                   | `capabilities/offline/cache/raster-layer-tiles.ts`                                                                             |
| RL-08 | Changement de fond          | Bascule raster → vecteur → raster                                    | La sous-couche est portée d'un style à l'autre, au même rang, comme toute sous-couche du registre                                                                                                                                                                                                                                                                                                                                                                                           | `adapters/maplibre/maplibre-adapter.ts` (transformation)                                                                       |
| RL-09 | Échecs francs               | Source irrésolue, adaptateur sans raster, capacité absente           | Une exception préfixée `[GeoLeaf.RasterLayer]` : la couche échoue, les autres se chargent ; sans la capacité, le chargeur refuse la couche en la nommant                                                                                                                                                                                                                                                                                                                                    | `raster-layer.ts`, `kernel/geojson/loader/single-layer.ts`                                                                     |
| RL-10 | Fusion des images           | `blend` (un des dix-sept modes de `raster-layer-blend`, moteur 6.22) | `raster-layer-blend` dans le `paint` de la sous-couche, à côté de `raster-opacity` ; sans la clé, rien n'est écrit et l'image se dessine par-dessus ; une valeur inconnue est écartée avec un avertissement, et la couche se dessine quand même                                                                                                                                                                                                                                             | `kernel/basemaps/raster-source.ts`, `adapters/maplibre/maplibre-raster.ts`                                                     |
| RL-11 | Crédit de la couche         | `data.raster.attribution` ou `data.attribution`, puis `data.licence` | « crédit · licence » sur la source, dans l'attribution de la carte tant que la couche est dessinée : `data.raster.attribution`, s'il est donné, tient la place de `data.attribution` ; la licence suit l'un ou l'autre (3.29.0). Le crédit est nettoyé par `sanitizeAttribution` (`kernel/security/map-credit.ts`) avant d'être posé sur la source du moteur, quelle que soit sa sorte (tuiles ou image), comme tout autre crédit de carte ; un crédit que le nettoyage vide n'est pas posé | `raster-layer.ts` → `loadRasterLayer` · `utils/general/layer-credit.ts` · `adapters/maplibre/maplibre-raster.ts` → `_sourceOf` |

---

## Configuration

### Il n'y a pas de bloc de capacité

Cette capacité **ne déclare aucun paramètre sous `modules.*`**. Une couche est raster parce que sa
définition porte `data.raster`, famille B5 de
[`inventaire_config_parametres.md`](../../reference/inventaire_config_parametres.md), qui en porte une
ligne par clé avec son lecteur. C'est cette absence que la gate documentaire enregistre nommément —
`__tests__/guards/doc-capability-config.guard.test.ts` → `NO_CAPABILITY_CONFIG`.

### La vraie source de vérité — `profiles/schemas/layer-config.schema.json`

Le bloc `data.raster` y est fermé (`additionalProperties: false`) et chaque `kind` sur ses clés : ce
qui n'y figure pas est **rejeté** par `node scripts/validate-profiles.cjs`. Trois refus portent une
décision :

- `offline` sur une `image` : une image n'a pas de tuiles à préparer ;
- `legendUrl: "auto"` hors WMS : seul WMS sert une légende par requête ;
- `offline: true` sans `offlineBounds` : la préparation est bornée, comme pour les fonds.

`blend` est commun aux quatre `kind`, et son énumération est celle de la spécification de style
épinglée : un test compare les deux listes, et rougit si l'une bouge sans l'autre.

---

## Contrat exposé

`install.ts` pose `GeoLeaf._RasterLayer` — surface **interne** (`shouldUseRaster`,
`loadRasterLayer`, `setOpacity`, `getOpacity`), typée dans `src/global.d.ts`. Le chargeur la lit
paresseusement par `_loaderDeps.getRasterLayer()`. Côté moteur, deux membres optionnels du contrat
`IMapAdapter` : `addRasterLayer` et `setRasterOpacity` (`contracts/map-adapter.contract.ts`), sur la
spécification `RasterLayerSpec` (`contracts/raster-layer.contract.ts`).

**Événements** : aucun émis. Un seul écouté, la couture brute `geoleaf:layer-item:controls`
(`kernel/layer-manager/item-controls-seam.ts`), pour poser le curseur.

---

## Décisions de conception

| Décision                                              | Pourquoi                                                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Un bloc `data.raster`**, fermé par `kind`           | Il suit `data.vectorTiles` et `data.ogcApi`, et aucune clé existante ne change de sens : un champ de nature `type: "raster"` aurait donné un sens à `type`, étiquette libre qu'emploient des profils    |
| **`offline` refusé au schéma sur une `image`**        | Une image n'a pas de tuiles à préparer : l'erreur se voit à la validation plutôt que sur le terrain ; WMS, tuilé par GetMap, reste préparable                                                           |
| **Capacité de politique**, embarquée par `full`       | Mesuré à la création (`npm run size`) : l'écart au boot ne justifie pas un chunk ; le régime est celui de `vector-tiles`                                                                                |
| **Baril étroit de `kernel/basemaps`**                 | La règle R.8 interdit l'import profond ; le baril n'expose que le résolveur de source et une lecture du registre (`getBaseLayers`, une copie, pour la capacité `labels`), rien qui change le fond actif |
| **Le curseur par la couture du gestionnaire**         | Le gestionnaire ne sait rien des couches raster ; une ligne dessinée avant le chargement reçoit son curseur au chargement                                                                               |
| **La clé de cache est l'adresse du moteur**           | Le cache répond à une adresse : une tuile mise en cache sous une autre forme n'est jamais relue. Le calcul suit celui du moteur, et un test le fige sur ses valeurs                                     |
| **`offline` dans `data.raster`**                      | Le bloc `offline` de la racine d'une couche décrit la lecture des entités ; la préparation d'une image suit le modèle des fonds (`offlineBounds`, `cacheMin/MaxZoom`)                                   |
| **Un mode de fusion inconnu écarté par le résolveur** | Le moteur refuse une couche entière pour une valeur de paint qu'il ne connaît pas : le schéma la rejette à la validation, et un profil non validé perd la fusion, jamais l'image                        |

---

## Dépendances et frontières

- **R.8** : `kernel/geojson/index.js` et `kernel/basemaps/index.js` sont des barils ;
  `kernel/layer-manager/item-controls-seam.js` est une couture nommée par la règle.
- **Frontière moteur** : aucun import de `adapters/maplibre/` ; le dessin passe par `IMapAdapter`.
- **Aucune référence à un plugin** (`scripts/verify-core-standalone.cjs`). Le greffon `cog` charge
  son image par `GeoLeaf.Layers.create` avec un bloc `data.raster` de `kind: "image"`.

---

## Tests

| Ce qui est éprouvé                                                 | Où                                                                  |
| ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| Schéma : chaque refus                                              | `packages/core/__tests__/config/layer-raster-schema.test.ts`        |
| Résolution des quatre sortes                                       | `packages/core/__tests__/basemaps/raster-source.test.ts`            |
| Ordre, sentinelle, opacité, fusion côté moteur                     | `packages/core/__tests__/adapters/maplibre-raster.test.ts`          |
| Chargeur, état partagé, curseur                                    | `packages/core/__tests__/capabilities/raster-layer/`                |
| Sources reconnues au boot, au thème, à la légende du boot          | `packages/core/__tests__/geojson/raster-layer-source-paths.test.ts` |
| Légende et tuiles hors ligne                                       | `legend-raster.test.ts`, `offline/raster-layer-tiles.test.ts`       |
| Dans le bundle livré : ordre, thèmes, deux fonds, curseur, légende | `e2e/133-raster-layer-between-vectors.spec.ts`                      |
