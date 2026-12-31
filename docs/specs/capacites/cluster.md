---
type: spec-capacite
title: cluster — la politique de regroupement des points
capability_id: cluster
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# cluster — la politique de regroupement des points

**Type :** capacité in-core (**de politique**) · **Code :** `packages/core/src/capabilities/cluster/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Commentaires et TSDoc accordés au code : le gate se lit dans `init()`, sur la configuration fusionnée. Aucun comportement ne change ; la fiche ne portait pas les phrases corrigées.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (core 3.30.0).** `714389d57` : le dessin se règle par `style`, au profil et à la couche (§Le style, CL-16 à CL-18) ; la capacité remplit le relais des couches créées par l'adaptateur. Le reste n'a pas été re-mesuré. `c8e2e0cef` ne fait que renommer un module, sans changer de comportement.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Capacité de politique, comme [`vector-tiles`](vector-tiles.md)** : elle n'a **ni `module.ts`
> ni `lifecycle.ts`** — rien à monter, rien à démonter, aucun écouteur. Elle **répond** à des
> questions que le chargeur GeoJSON lui pose. Mais contrairement à `vector-tiles`, elle a un
> `configSchema`, un `config.ts`, une API publique **et** une façade : sa forme est un troisième
> patron, pas une copie.

---

## Périmètre

### Ce que la capacité fait

Elle **décide** si une couche de points doit être regroupée, avec quels paramètres, et comment ses
clusters sont dessinés. Elle est
purement décisionnelle : deux résolveurs sans état, interrogés à la demande. ⚠️ « Sans effet de
bord » serait faux du second : `applyGeoJSONClusterOptions` **mute en place** le sac d'options
qu'on lui passe, et journalise. Ce qu'aucun des deux ne touche, c'est la carte, le DOM ou un état
partagé.

- `getClusteringStrategy(def, data)` → `{ shouldCluster }` : cette couche doit-elle être
  regroupée ? Une couche regroupée a **toujours sa propre source** : aucun cluster n'est partagé
  entre couches.
- `applyGeoJSONClusterOptions(options, def, layerId, Log)` : renseigne rayon, zoom de coupure et
  **style résolu** dans le sac d'options de l'adaptateur.
- `resolveClusterStyle(déclaré, base, où)` (`style-resolve.ts`) : contrôle un bloc `style` et le pose, clé
  par clé, sur celui qu'il surcharge.

**La décision descend du profil vers la source, jamais l'inverse.** `getClusterOptions()` du moteur
dit avec quelles options une source a été créée, ce qui découle déjà de cette décision : la relire
serait un aller-retour. Conséquence à connaître : une configuration modifiée après la création de
la source ne change pas cette source.

Le regroupement lui-même est **natif MapLibre** (`cluster: true`) : aucune dépendance externe de
type supercluster.

### Ce qu'elle ne fait pas

- **Elle ne crée aucune source et n'installe aucune couche.** Les primitives natives — création de
  la source regroupée, câblage du clic pour éclater un amas — vivent dans l'adaptateur MapLibre.
  Cette capacité ne possède que la **politique**, les **défauts** et le **style** — des valeurs ; c'est
  l'adaptateur qui en fait de la peinture (`maplibre-style-converter.ts`).
- **Elle ne fixe aucun plafond au zoom de coupure.** `clusterMaxZoom` n'est borné que par
  `sourceMaxZoom - 1` (CL-12) : un profil peut demander des grappes jusqu'au zoom le plus profond.
  Le plafond de 17 qu'appliquait l'ancien rendu POI n'a jamais valu pour une couche GeoJSON.
- **Elle ne fournit pas le repli de l'adaptateur.** L'adaptateur porte son propre rayon de repli
  (50, `adapters/maplibre/maplibre-cluster.ts`) pour une source regroupée qui n'en reçoit aucun ;
  une couche passée par la capacité en reçoit toujours un (CL-11), donc ce repli ne la touche pas.
- **Elle n'a pas de cycle de vie.** Aucun `ICoreModule`, aucun écouteur ; le gate est appliqué par
  le lecteur de configuration, pas au boot.
- **Elle ne regroupe pas ce qui n'a pas de points.** Une couche sans géométrie `Point` n'est jamais
  regroupée, quelle que soit la configuration.

---

## Fonctionnalités

| ID    | Fonctionnalité                        | Entrée                                                                   | Sortie observable                                                                                                                                                                                                                                          | Code                                                              |
| ----- | ------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| CL-01 | Gate de capacité                      | `modules.cluster.enabled: false`                                         | `{ shouldCluster: false }` — sortie immédiate, plus aucune décision                                                                                                                                                                                        | `strategy.ts` → `getClusteringStrategy`                           |
| CL-02 | Refus explicite par couche            | `def.clustering.enabled === false`                                       | Aucun regroupement, même si le défaut global l'active ; une couche qui écrit `clustering: null` ne déclare rien et suit le réglage global                                                                                                                  | `strategy.ts` → `_resolveClusteringConfig`                        |
| CL-03 | Double gate global / par couche       | `clustering: false` et aucun opt-in de couche                            | Aucun regroupement. Un `def.clustering.enabled: true` suffit à passer outre                                                                                                                                                                                | `strategy.ts` → `getClusteringStrategy`                           |
| CL-04 | Sonde de géométrie                    | Données qui montrent des entités, dont aucune `Point` ; ou données vides | Aucun regroupement. Vides (ou sans `features`), la couche est regroupée si elle déclare une géométrie de la famille point (`geometry` / `geometryType`) : une source se décide à la création, et une couche née vide puis remplie n'était jamais regroupée | `strategy.ts` → `_mayHoldPoints`                                  |
| CL-05 | Réglage propre à la couche            | `maxClusterRadius` ou `disableClusteringAtZoom`                          | Ne décide **pas** du regroupement : il façonne les grappes de cette couche (CL-11, CL-12)                                                                                                                                                                  | `options.ts` → `applyGeoJSONClusterOptions`                       |
| CL-06 | Stratégie `unified`                   | `clusterStrategy: "unified"` (le défaut)                                 | Toute couche de points est regroupée, chacune dans sa propre source                                                                                                                                                                                        | `strategy.ts` → `_resolveStrategyResult`                          |
| CL-07 | Stratégie `by-layer`                  | `clusterStrategy: "by-layer"`                                            | Regroupé **seulement** si la couche l'a demandé (`clustering: true` ou `clustering.enabled: true`) — le défaut global seul ne regroupe rien sous cette stratégie                                                                                           | `strategy.ts` → `_resolveStrategyResult`                          |
| CL-08 | Stratégie `by-source`                 | `clusterStrategy: "by-source"`                                           | Regroupé sauf si `clusterStrategies["by-source"].sources.geojson === false` — une couche qui a demandé le regroupement l'obtient quand même : la stratégie ne décide que pour les couches qui ne disent rien                                               | `strategy.ts` → `getClusteringStrategy`, `_resolveStrategyResult` |
| CL-09 | Stratégie `json-only`                 | `clusterStrategy: "json-only"`                                           | Regroupé **seulement** si `clusterStrategies["json-only"].geojsonClustering === true`, ou si la couche l'a demandé (`clustering: true` ou `clustering.enabled: true`), qui l'emporte sur toute stratégie                                                   | `strategy.ts` → `getClusteringStrategy`, `_resolveStrategyResult` |
| CL-10 | Stratégie inconnue                    | `clusterStrategy: "n-importe-quoi"`                                      | Avertissement journalisé **puis repli sur `unified`** — jamais d'échec                                                                                                                                                                                     | `strategy.ts` → `_resolveStrategyResult`                          |
| CL-11 | Résolution du rayon                   | Couche chargée avec regroupement                                         | `clusterRadius` = def de couche → `modules.cluster` → constante partagée, dans cet ordre                                                                                                                                                                   | `options.ts` → `applyGeoJSONClusterOptions`                       |
| CL-12 | Résolution du zoom de coupure         | idem                                                                     | `clusterMaxZoom` résolu selon la même précédence, **puis borné à `sourceMaxZoom - 1`**                                                                                                                                                                     | `options.ts` → `applyGeoJSONClusterOptions`                       |
| CL-13 | Journalisation des valeurs appliquées | Couche regroupée                                                         | Un `Log.info` nommant la couche, le rayon et le zoom de coupure **effectivement retenus**                                                                                                                                                                  | `options.ts`                                                      |
| CL-14 | Deux surfaces montées                 | `registerGlobals(gl)`                                                    | `GeoLeaf.Cluster` (publique, deux lectures) **et** `GeoLeaf._Cluster` (privée, les deux résolveurs)                                                                                                                                                        | `install.ts`                                                      |
| CL-15 | Déclaration introspectable            | —                                                                        | `getAllCapabilities()` la liste, `getCapabilitySchema("cluster")` rend son schéma, `clusterStrategy` avec son `enum`                                                                                                                                       | `cluster-capability.ts`                                           |
| CL-16 | Style d'un cluster (3.30.0)           | `modules.cluster.style`, `clustering.style`                              | Disque, contour et nombre dessinés selon couche → `modules.cluster` → défaut, **clé par clé** ; `steps` remplacé en entier ; un `color` de couche l'emporte sur les `steps[].color` du profil                                                              | `style-resolve.ts` → `resolveClusterStyle`                        |
| CL-17 | Style faux                            | valeur hors bornes, couleur non hexadécimale, `steps` mal ordonnés       | Clé ignorée, un avertissement **une fois** nommant l'endroit et la clé, le niveau au-dessous s'applique                                                                                                                                                    | `style-resolve.ts`                                                |
| CL-18 | Couche créée sans le chargeur         | greffon qui appelle `addGeoJSONLayer(…, { cluster: true })`              | Dessinée dans le style du profil, par le relais de `kernel/shared/cluster-style-slot.ts` ; sans la capacité, dans le style par défaut                                                                                                                      | `install.ts`                                                      |

Les tests qui couvrent ces lignes : `packages/core/__tests__/capabilities/cluster/` — déclaration,
stratégie, options, style. En navigateur : `e2e/144-cluster-style-from-profile.spec.ts`, sur la peinture
évaluée par le moteur, bascule de fond et changement de thème compris.

---

## Configuration

Bloc `modules.cluster` d'un profil. Conformité de cette table au code gardée par
`__tests__/guards/doc-capability-config.guard.test.ts`.

| Paramètre                 | Type      | Défaut                                                                                                                                                                                                                                                                                                                             | Où c'est lu                                                                                                                |
| ------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `enabled`                 | `boolean` | `true`                                                                                                                                                                                                                                                                                                                             | `constants.ts` → `clusterConfigDefaults()` ; gate **opt-out**, appliqué par `strategy.ts`                                  |
| `clustering`              | `boolean` | `false`                                                                                                                                                                                                                                                                                                                            | `strategy.ts` → `getClusteringStrategy` — le défaut **global** pour les couches de points GeoJSON                          |
| `clusterRadius`           | `number`  | `80`                                                                                                                                                                                                                                                                                                                               | `options.ts` → `applyGeoJSONClusterOptions`                                                                                |
| `disableClusteringAtZoom` | `number`  | `14`                                                                                                                                                                                                                                                                                                                               | idem, puis **borné** à `sourceMaxZoom - 1`                                                                                 |
| `clusterStrategy`         | `string`  | `"unified"`                                                                                                                                                                                                                                                                                                                        | `strategy.ts` → `_resolveStrategyResult` ; `enum` déclaré : `unified`, `by-layer`, `by-source`, `json-only`                |
| `clusterStrategies`       | `object`  | `{}`                                                                                                                                                                                                                                                                                                                               | `strategy.ts` — **deux entrées seulement sont lues**, voir ci-dessous                                                      |
| `style`                   | `object`  | `{"steps":[{"from":0,"fillColor":"#51bbd6","radius":18},{"from":100,"fillColor":"#f1f075","radius":24},{"from":750,"fillColor":"#f28cb1","radius":32}],"fillOpacity":1,"blur":0,"color":"#ffffff","weight":2,"opacity":1,"label":{"color":"#333333","font":{"sizePt":9},"buffer":{"enabled":false,"color":"#ffffff","sizePx":2}}}` | `config.ts` → `getClusterConfig`, puis `style-resolve.ts` ; surchargé par `clustering.style` d'une couche ; voir §Le style |

### Deux gates superposés, et ils ne disent pas la même chose

C'est le point le plus facile à documenter de travers sur cette capacité :

| Clé          | Rôle                                                                 | Défaut               |
| ------------ | -------------------------------------------------------------------- | -------------------- |
| `enabled`    | La capacité **répond-elle** ? `false` → plus aucune décision         | `true` (**opt-out**) |
| `clustering` | Les couches de points GeoJSON sont-elles regroupées **par défaut** ? | `false`              |

Une capacité **active** dont le défaut global est **désactivé** n'est pas une contradiction : le
gate `enabled` est opt-out pour préserver le comportement d'avant la migration (le regroupement
POI était actif par défaut), tandis que `clustering: false` signifie qu'une **couche GeoJSON**
n'est pas regroupée sans qu'elle le demande. Un `def.clustering.enabled: true` passe outre.

⚠️ `clustering: false` n'est pas un choix de style : `getClusteringStrategy` teste
`!config.clustering`, pour quoi une clé absente et `false` sont **la même chose**. Le TSDoc du type
a annoncé `true` par erreur — c'est écrit sur place, avec la correction.

### `clusterStrategies` — deux entrées lues, le reste ignoré

Le schéma annonce un objet libre, mais **deux chemins seulement** sont lus :

| Chemin                            | Effet                                                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `["by-source"].sources.geojson`   | `false` ⇒ les couches GeoJSON ne sont pas regroupées sous `by-source`. **Toute autre valeur** ⇒ elles le sont |
| `["json-only"].geojsonClustering` | Doit valoir **exactement `true`** pour que `json-only` regroupe                                               |

Ignoré sous `unified` et `by-layer`. Les deux sites de lecture retombent sur un objet vide, donc
**absent ≡ `{}`**.

### Le style

Les clés, leurs bornes et leurs défauts se lisent dans le schéma
([`PROFILE_SCHEMA_REFERENCE.md`](../../reference/PROFILE_SCHEMA_REFERENCE.md)) et, en mots, dans le
[guide de configuration](../../reference/GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md) §16. Ce qu'ils
ne disent pas :

- **Le défaut est l'aspect de la 3.29.1**, et vit à un seul endroit, `defaultClusterStyle()`
  (`kernel/shared/cluster-style-slot.ts`) : la capacité l'annonce et l'applique, l'adaptateur y
  retombe quand la capacité manque.
- **Le bloc d'une couche est remonté en `clusterStyle`** par `clustering-normalize.ts` : le chargeur
  remplace l'objet `clustering` par un booléen, et le style y serait perdu.
- **Le contraste n'est pas contrôlé à l'exécution.** La validation (studio, MCP) avertit sous 4,5:1.
- **La police n'est pas une clé** : elle vient du serveur de glyphes du fond de carte.

### Les trois copies des défauts, et le fichier qui les a réunies

`constants.ts` répare une divergence **mesurée**, et celle-ci était plus grave que celle de
[`branding`](branding.md) parce que les valeurs ne concordaient pas :

| Endroit                                      | Rayon annoncé / appliqué                   |
| -------------------------------------------- | ------------------------------------------ |
| Schéma d'introspection (valeur **annoncée**) | 50, et **aucun** défaut de zoom de coupure |
| `options.ts` (valeur **appliquée**)          | 80 / 14                                    |
| `strategy.ts` (référence de **comparaison**) | 80 / 18                                    |

Deux conséquences réelles : un auteur de profil lisant `getCapabilitySchema("cluster")` **ne
pouvait pas prédire** le rayon obtenu ; et une couche réglée explicitement sur le zoom de coupure
réellement appliqué (14) était classée « réglage propre » à tort, donc sortie du cluster partagé.
Cette comparaison a disparu depuis, avec le drapeau de partage qu'elle servait : plus aucun rendu ne
le lisait.

Le schéma (annoncé) et le lecteur (appliqué) importent la **même fabrique**, `clusterConfigDefaults()` — égalité par construction, la divergence ne peut plus
se réouvrir. Le principe des deux nombres a été élargi à **tout** le jeu de défauts : le schéma
annonçait cinq défauts que le lecteur ne matérialisait pas, chaque consommateur réappliquant son
propre repli.

C'est une **fabrique**, pas une constante partagée, précisément parce que `clusterStrategies` est un
objet **mutable** : la carte remise à un appelant ne doit jamais être celle dont part le suivant.

⚠️ **Les replis `?? …` des consommateurs subsistent, et ce n'est pas de la redondance** : ils
protègent les appelants qui construisent une configuration **à la main** — tests, fusions par
couche — sans passer par le lecteur.

---

## Contrat exposé

### Deux surfaces, une publique et une privée

`install.ts` monte **deux** choses, et la distinction est le cœur du dispositif :

| Surface            | Contenu                                                      | Pour qui                                                                         |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `GeoLeaf.Cluster`  | `isEnabled()`, `getConfig()` — deux lectures, aucune logique | Intégrateurs et le futur studio no-code. Façade ESM `src/api/geoleaf.cluster.ts` |
| `GeoLeaf._Cluster` | `{ getClusteringStrategy, applyGeoJSONClusterOptions }`      | **Le chargeur GeoJSON**, par localisateur de service. Aucune façade, préfixe `_` |

| Membre de `GeoLeaf.Cluster` | Rend                                               |
| --------------------------- | -------------------------------------------------- |
| `isEnabled()`               | `true` quand `modules.cluster.enabled !== false`   |
| `getConfig()`               | Le bloc `modules.cluster` fusionné sur les défauts |

⚠️ **`isEnabled()` teste `!== false`, pas `=== true`** — c'est la traduction fidèle du gate
opt-out : absent signifie actif. ⚠️ **Cette ligne ajoutait « les autres capacités de ce palier
testent `=== true`, parce qu'elles sont opt-in », et c'était faux des deux moitiés** : l'opt-out
est le régime MAJORITAIRE des déclarations du core, et plusieurs sœurs testent exactement le même
`!== false`. Le partage se mesure, il ne se recopie pas —
`grep -rn "enableWhenAbsent" packages/core/src/capabilities/*/*-capability.ts` pour les gates,
`grep -rn "isEnabled" packages/core/src/capabilities/*/public-api.ts` pour les formes. Les deux
formes décrivent bien des gates opposés, et il ne faut pas les aligner « par cohérence » — mais ce
n'est pas cette capacité qui fait exception, et la lecture du gate reste le seul arbitre.

Typage publié : `src/global.d.ts`, section des capacités (`Cluster?:` et `_Cluster?:`).
`Cluster?:` référence un **type nommé et exporté**, `ClusterPublicApi`, déclaré dans
`capabilities/cluster/public-api.ts` — le patron que suivent les autres capacités.
⚠️ **L'ambient a déclaré `typeof import(…).Cluster`, un membre que ce module n'a JAMAIS exporté.**
La déclaration compile partout où `skipLibCheck: true` — le réglage courant — et rend `TS2694` dès
qu'un intégrateur le coupe. Le paquet publiant son ambient (`scripts/emit-ambient-types.cjs`), la
fausse déclaration serait partie **gravée** dans la version publiée : npm fige un `.d.ts` par
version, et la corriger après aurait coûté un correctif de version. Ce n'est pas une relecture qui
l'a trouvée, c'est l'épreuve hors monorepo sur tarballs packés — la seule que les liens
symboliques d'un monorepo ne masquent pas. `_Cluster`, lui, reste une forme **structurelle**
(`typeof import(…)` des deux résolveurs), et figure aussi dans `kernel/api/module-catalog.ts`, que
l'introspection énumère. Ne pas citer de numéro de ligne pour `global.d.ts`.

### Le consommateur, et son repli

`kernel/geojson/loader/single-layer.ts` lit `_Cluster` par le localisateur de service
`_deps.getCluster()`, câblé dans `globals/globals.geojson.ts`. En l'absence de la capacité, le
chargeur retombe sur `{ shouldCluster: false }` — **exactement le même résultat** qu'une capacité
présente mais désactivée. C'est ce qui rend le retrait indolore.

**Le conseil d'une couche lourde non regroupée nomme la vraie cause** (3.20.6). Au-delà de 1 000
points non regroupés, le chargeur avertit : capacité absente du bundle, il le dit ; éteinte, il
nomme `modules.cluster.enabled` ; présente et allumée, il conseille `clustering` sur la couche ou
`modules.cluster.clustering`. Jusqu'en 3.20.5 il conseillait toujours ces deux clés, inopérantes
sans la capacité — le profil de la recette les portait déjà.

**Les compteurs de grappes sont dessinés au-dessus de tous les cercles** (3.20.6). Chaque couche
regroupe à part ; le cercle d'une couche de rang supérieur couvrait le compteur d'une grappe voisine
d'une autre couche. La sous-couche du compteur se pose en haut de la bande des couches classées
(juste sous la sentinelle des POI), le cercle garde le rang de sa couche, et un reclassement ne
déplace pas le compteur (`maplibre-cluster-builders.ts`, `maplibre-layer-order.ts`).

⚠️ **La bande tient quel que soit l'ordre d'ajout (3.23.1).** Une couche de rang le plus haut
s'ancrait sur la sentinelle, donc au-dessus des compteurs déjà posés : ajoutée APRÈS une couche
regroupée de rang inférieur, elle couvrait son compteur — le défaut de la 3.20.6, rejoué par le
chargement par lots. Faute de couche de rang supérieur, l'ancre est désormais le compteur le plus bas
de l'ordre du style (`getInsertBeforeId(…, map.getLayersOrder())`, `maplibre-layer-registry.ts`), à
l'ajout, au reclassement et pour une couche tuilée.

### Événements

**Aucun** émis, **aucun** écouté. La capacité est une fonction de la configuration et de la
définition de couche ; elle n'a pas d'état à annoncer.

---

## Décisions de conception

| Décision                                                                                   | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                            | Alternative écartée                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Capacité de politique**, sans `ICoreModule`                                              | Deux résolveurs purs interrogés à la demande : rien à initialiser, rien à détruire, aucun écouteur. Le gate est appliqué par le lecteur de configuration, pas au boot                                                                                                                                                                                                                                                               | Un module de cycle de vie — un nœud de plus dans le tri topologique pour du code sans état de montage                                                                                                                                                        |
| **Gate opt-out** (`enableWhenAbsent: true`)                                                | Le regroupement des points était actif par défaut avant la migration : le rendre opt-in aurait changé le rendu de tous les profils existants sans qu'ils touchent à rien                                                                                                                                                                                                                                                            | L'opt-in — le régime MINORITAIRE ici, contrairement à ce que cette cellule affirmait : `grep -rn "enableWhenAbsent" packages/core/src/capabilities/*/*-capability.ts` rend le partage                                                                        |
| **Une couche servie VIDE est regroupée sur sa DÉCLARATION (3.16.0)**                       | Une source est regroupée ou non pour de bon, à sa création, et la stratégie ne lisait que le premier lot : une couche de points créée vide puis remplie n'était jamais regroupée, quoi que demande sa configuration. Une collection vide ne dit rien de ce qu'elle portera ; la déclaration (`geometry` ou `geometryType`, famille des points) répond pour elle. Une donnée qui montre des entités reste crue contre la déclaration | Regrouper toute couche servie vide — une source regroupée n'indexe que des points : les lignes et polygones écrits ensuite ne seraient pas dessinés. Rebâtir la source à la première écriture — elle perdrait ses sous-couches, ses filtres et ses écouteurs |
| **Deux surfaces séparées** (`Cluster` publique / `_Cluster` privée)                        | Le chargeur a besoin des résolveurs, l'intégrateur a besoin de lire l'état. Les mélanger publierait deux fonctions internes dans le contrat d'API                                                                                                                                                                                                                                                                                   | Une seule surface — soit on publie l'interne, soit le chargeur importe statiquement la capacité et la rend non retirable                                                                                                                                     |
| **Lecture paresseuse par localisateur de service**                                         | Un import statique depuis `kernel/geojson/loader/` épinglerait la capacité dans la clôture eager de tous les bundles. Relire le seam à l'appel rend l'ordre d'écriture indifférent                                                                                                                                                                                                                                                  | L'import statique — l'état antérieur, celui qui épinglait la capacité dans la clôture eager                                                                                                                                                                  |
| **Le repli de l'adaptateur reste côté adaptateur**                                         | L'adaptateur MapLibre **ne doit pas importer `capabilities/`** : la frontière moteur est à sens unique. Son rayon de repli vit donc dans `adapters/maplibre/maplibre-cluster.ts`, et cette capacité ne possède que la politique GeoJSON                                                                                                                                                                                             | Le centraliser ici — inverserait la frontière moteur                                                                                                                                                                                                         |
| **Le style passe par les options de couche, plus un relais dans `kernel/shared`** (3.30.0) | Le dessin était figé dans l'adaptateur : un profil ne pouvait changer ni une couleur ni un rayon. Les options suivent le chemin du rayon ; le relais sert les couches qu'un greffon crée par l'adaptateur sans passer par le chargeur                                                                                                                                                                                               | Laisser l'adaptateur lire `modules.cluster` — il importerait la configuration d'une capacité. Faire lire le style par chaque greffon — autant de copies de la résolution                                                                                     |
| **Deux niveaux, profil et couche**                                                         | Mêmes niveaux que le rayon et le zoom de coupure                                                                                                                                                                                                                                                                                                                                                                                    | Le fichier de style d'une couche, ou une variante par thème clair et sombre : écartés sans demande                                                                                                                                                           |
| **Une fabrique de défauts partagée** (`constants.ts`)                                      | Trois copies avaient **divergé en valeur**, pas seulement en emplacement : annoncé 50, appliqué 80, comparé 80/18. Un auteur de profil ne pouvait pas prédire ce qu'il obtiendrait                                                                                                                                                                                                                                                  | Trois littéraux et un test qui les compare — le test aurait signalé la divergence, pas empêché sa réouverture                                                                                                                                                |
| **Fabrique plutôt que constante partagée**                                                 | `clusterStrategies` est un objet mutable : une constante partagée laisserait un appelant modifier les défauts du suivant                                                                                                                                                                                                                                                                                                            | Un objet gelé exporté                                                                                                                                                                                                                                        |
| **Les replis `?? …` des consommateurs subsistent**                                         | Ils couvrent les appelants qui fabriquent une configuration à la main (tests, fusions par couche) sans passer par le lecteur — défense en profondeur, pas duplication                                                                                                                                                                                                                                                               | Les retirer maintenant que le lecteur matérialise tout                                                                                                                                                                                                       |
| **Une stratégie inconnue avertit puis retombe sur `unified`**                              | Une faute de frappe dans un profil ne doit pas faire disparaître le regroupement en silence, ni casser le chargement d'une couche                                                                                                                                                                                                                                                                                                   | Lever, ou ignorer sans rien dire                                                                                                                                                                                                                             |
| **Le zoom de coupure est borné à `sourceMaxZoom - 1`**                                     | Sans cela, un amas pourrait ne jamais pouvoir être éclaté : il faut qu'il reste un niveau de zoom vers lequel voler                                                                                                                                                                                                                                                                                                                 | Honorer la valeur telle quelle                                                                                                                                                                                                                               |
| **Regroupement natif MapLibre**                                                            | `cluster: true` est fourni par le moteur ; une bibliothèque tierce ajouterait du poids pour un service déjà rendu                                                                                                                                                                                                                                                                                                                   | Une dépendance de type supercluster                                                                                                                                                                                                                          |
| Pas de `loader`                                                                            | Inline : la capacité est universelle et mince, c'est la configuration qui décide                                                                                                                                                                                                                                                                                                                                                    | Un `import()` paresseux                                                                                                                                                                                                                                      |

---

## Dépendances et frontières

### Aucune dépendance de cycle de vie

Pas de `module.ts`, donc aucune arête dans le tri topologique. Le manifeste
`presets/manifest.full.ts` la place dans le lot des capacités d'API simples, dans un ordre qui
**reproduit celui de l'ancien bloc de déclaration au boot** (taxonomy → feature-info → cluster) pour
que l'ordre d'insertion vu par l'introspection reste identique à l'octet. `registerPresetModules`
saute les installeurs sans fabrique — le même non-événement que l'ancien bloc.

### Frontière `capabilities/` → `kernel/` (règle ESLint R.8)

| Import                                              | Statut vis-à-vis de R.8                          |
| --------------------------------------------------- | ------------------------------------------------ |
| `kernel/config/config-primitives.js`                | **Exception** nommée par la règle                |
| `kernel/geojson/loader/loader-types.js` (type seul) | **Hub de types** — exception nommée par la règle |
| `kernel/config/index.js` (`geometryFamily`)         | **Baril** — conforme                             |
| `kernel/shared/index.js`                            | **Baril** — conforme                             |

Le reste passe par `utils/general/di-accessors` (`getLog`). **Aucun import de
`adapters/maplibre/`** — une règle ESLint l'interdit à tout `capabilities/**`, et c'est
exactement ce qui explique où vit le repli de l'adaptateur.

### Frontière moteur, dans les deux sens

C'est la capacité où la frontière est la plus visible :

- **Elle ne construit rien** : les primitives natives restent dans l'adaptateur.
- **L'adaptateur ne la lit pas** : il porte son propre rayon de repli plutôt que d'importer
  `capabilities/`.

Les deux moitiés de cette frontière expliquent pourquoi le repli de l'adaptateur (50) et le défaut
de la capacité (80) sont deux nombres : une couche passée par la capacité reçoit toujours le second.

### Aucune feuille de style

La capacité est décisionnelle : elle n'a pas de DOM, donc pas de CSS. Le rendu des amas appartient
à l'adaptateur et aux styles de couches.

**Aucune référence à un plugin** — règle `no-plugin-in-core`, vérifiée par
`scripts/verify-core-standalone.cjs`.
