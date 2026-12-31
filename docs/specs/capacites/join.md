---
type: spec-capacite
title: join — la jointure attributaire d'une table sans géométrie, et les styles par classes
capability_id: join
package: "@geoleaf/core"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: ce304a78e
date: 27 décembre 2026
---

# join — la jointure attributaire d'une table sans géométrie, et les styles par classes

**Type :** capacité in-core (**chunk**, sans cycle de vie) · **Code :** `packages/core/src/capabilities/join/` ·
**Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (b86634424).** Les classes d'un champ daté (`time.as`) se calculent sur toutes ses colonnes, et non sur la seule date montrée : une couleur garde son sens d'une date à l'autre. Un champ sans date se classe comme avant.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (249f3daba).** Un champ classé qui ne porte aucun nombre se dit en console après dix secondes, et plus du tout si une valeur est écrite entre-temps : un champ calculé par une jointure spatiale arrive après sa couche. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (e6c767098).** Une table écrite `profiles/<ce profil>/…` se lit dans le dossier du profil, comme l'écriture relative ; celle qui nomme un autre dossier reste lue depuis la page. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (b2c46b8ef).** TSDoc de `table-keep.ts` seul : l'adresse attendue est celle que rend `tableAddress`, pas `join.table.url`. Relu : §hors ligne, déjà juste. Aucun fichier exécuté ne change.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (37c800de3).** `a7e362db5` : la lecture d'une table de correspondance (`recode-entry.ts`, `recode-build.ts`) et le magasin des tables gardées (`table-keep.ts`) sont chargés à la demande, chacun dans son chunk ; `code-recode.ts` garde ce que la boucle applique. Comportement inchangé. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (11569c911).** Une table de jointure à chemin relatif se lit depuis le dossier du profil actif (`resolveProfileTablePath`), l'écriture `profiles/…` restant lue depuis la page. La table gardée hors ligne l'est sous son adresse placée (`tableAddress`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 11/12/2026 couvre (core 3.27.0).** `dab05cc1b` : la table de correspondance des codes (`recode`) — §Périmètre (point 1 et « ce qu'elle ne fait pas »), §Fonctionnalités, JN-19, §Le déroulé, §Ce que le rapport dit, §La vraie source de vérité, §Hors ligne, JNM-14, §Décisions de conception. Le reste de la fiche, relu, reste vrai.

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
> `module.ts`, ni `lifecycle.ts`, ni `gate`, ni `configSchema`** : sa configuration est **par
> couche** (bloc `join`) et **par style** (bloc `classes`), jamais un bloc `modules.*`. Elle
> n'agit que lorsqu'une couche ou un style le demande, par deux emplacements du noyau.

---

## Périmètre

### Ce que la capacité fait

Les sources statistiques publiques servent des **tables sans géométrie** : chaque ligne porte un
code de territoire (code de commune, de département, NUTS, ISO 3166) et des valeurs. Les contours
de ces territoires sont publiés ailleurs, avec le même code. La capacité fait la jointure **au
chargement de la couche** : l'intégrateur déclare les contours (la source habituelle de la couche),
la table et la clé de chaque côté.

1. **Jointure** — lire la table (CSV ou JSON), garder les lignes utiles (`where`), normaliser les
   clés des deux côtés (`keys`), puis écrire les champs déclarés (`fields`) sur chaque entité.
   Une **table de correspondance** déclarée (`recode`) réécrit, entre normalisation et
   comparaison, les codes d'un millésime en ceux de l'autre, d'un seul côté.
2. **Rapport de jointure** — ce qui a été joint, ce qui ne l'a pas été des deux côtés, les clés en
   double, les cellules illisibles. Émis en événement, écrit dans la console, gardé par couche. **Il
   ne se désactive pas** : une jointure qui perd des territoires sans le dire produit une carte
   fausse et crédible.
3. **Styles par classes** — un bloc `classes` dans un document de style : les bornes (quantiles,
   seuils naturels, intervalles égaux) sont calculées sur les valeurs chargées, puis traduites en
   règles de style ordinaires. La légende titre les classes par la méthode (« Quantiles, 1 classe »
   au singulier). Les lignes de console d'une résolution ne sont réécrites que si elles changent :
   un style résolu au chargement puis à l'application du thème ne les dit qu'une fois.
4. **Avertissement de représentation** — une choroplèthe sur un effectif brut (`kind: "count"`), ou
   sur un champ joint qui ne dit pas s'il est un taux, est signalée dans la console et le rapport,
   jamais bloquée. Le conseil d'un effectif renvoie au bloc `proportional` du style (cercles
   proportionnels, résolus par le noyau sans la capacité), qui peut se tenir à côté de classes
   posées sur un taux.

Une fois joint, un champ se lit comme un champ natif : style par règles, légende, fiche
d'information, filtre, greffon `table`. Démonstration : les profils `profiles/monde/` et `profiles/metropole/`.

### Ce qu'elle ne fait pas

- **Pas de jointure spatiale** (point dans polygone) : elle joint par un code, jamais par la
  géométrie.
- **Pas d'agrégation** : plusieurs lignes retenues pour une même clé sont **refusées** et listées
  (`duplicateKeys`), jamais sommées ni choisies. Une table longue se sélectionne par `where`.
- **Pas de correspondance devinée entre millésimes de codes** : elle ne se fait que par une table
  déclarée (`recode`), correspondance exacte. Une scission (un code, deux cibles), une chaîne ou
  un cycle sont refusés et listés, jamais résolus ; une fusion n'est jamais agrégée — côté
  entités, chaque ancien contour reçoit la ligne du territoire fusionné.
- **Pas d'expression régulière** dans la normalisation : préfixes littéraux, remplissage, casse.
- **Pas de format statistique avancé** (SDMX-ML, JSON-stat, OData) : CSV et JSON plat.
- **Pas d'authentification** vers la source de la table : la requête part sans identifiants.
- **Pas de symboles proportionnels** pour les effectifs : l'avertissement de représentation les
  désigne, la capacité ne les dessine pas.
- **`GeoLeaf.Layers.patchFeature` et `GeoJSONCore.updateLayerData` ne repassent pas par la
  jointure** : un patch qui change la clé ne rejoint pas l'entité, et une collection écrite par
  `updateLayerData` (le chemin des mises à jour temps réel) arrive sans ses champs joints.
- **Une table servie sans en-tête CORS ne se lit pas** depuis le navigateur. Le rapport le dit sous
  la cause `network` : le navigateur ne laisse pas distinguer un refus CORS d'une panne réseau.

---

## Le patron absent, et le motif de chaque absence

| Fichier du patron           | Présent ? | Motif                                                                                                                 |
| --------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------- |
| `install.ts`                | ✅        | Ancre unique. Monte `GeoLeaf.Join` et remplit deux emplacements du noyau ; n'importe **jamais** statiquement un chunk |
| `join-capability.ts`        | ✅        | La déclaration, avec un `loader` (capacité chunk), sans `gate` ni `configSchema`                                      |
| `public-api.ts`             | ✅        | L'objet monté sur `GeoLeaf.Join` ; lire un rapport ne charge pas le moteur                                            |
| `config.ts`                 | ❌        | La configuration est par couche (`join`) et par style (`classes`) : aucun bloc `modules.*` à lire                     |
| `module.ts`, `lifecycle.ts` | ❌        | Aucun cycle de vie `ICoreModule` : la capacité agit quand le chargeur ou un style l'appelle, par les emplacements     |

---

## Fonctionnalités

| Fonctionnalité                         | Où                                                                      | Ce qui la garde                                         |
| -------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------- |
| Lecture réseau plafonnée               | `table-fetch.ts`, `table-limits.ts`                                     | `__tests__/capabilities/join/table-fetch.test.ts`       |
| Analyse CSV et JSON, forme contrôlée   | `table-parse.ts` (papaparse en mode tableau, lignes à prototype nul)    | `table-parse.test.ts`                                   |
| Conversion des cellules typées         | `cell-conversion.ts`                                                    | `cell-conversion.test.ts`                               |
| Normalisation déclarée des clés        | `key-normalization.ts`                                                  | `key-normalization.test.ts`                             |
| Table de correspondance des codes      | `code-recode.ts`, `recode-entry.ts`, `recode-build.ts`, `key-sample.ts` | `code-recode.test.ts`, `join-engine-entry.test.ts`      |
| Jointure et cardinalité                | `join-engine.ts`                                                        | `join-engine.test.ts`                                   |
| Rapport, événement, mémoire par couche | `join-report.ts`, `report-store.ts`                                     | `join-engine-entry.test.ts`                             |
| Orchestration et table relue           | `join-engine-entry.ts` (racine du chunk de jointure)                    | `join-engine-entry.test.ts`                             |
| Table gardée hors ligne                | `table-keep.ts`                                                         | `offline-table.test.ts`                                 |
| Bornes des classes                     | `class-breaks.ts`                                                       | `class-breaks.test.ts`                                  |
| Règles de style des classes            | `class-rules.ts`, `classes-entry.ts` (racine du chunk des classes)      | `class-rules.test.ts`, `representation-warning.test.ts` |
| Installation et emplacements           | `install.ts`                                                            | `install.test.ts`                                       |

Les tests sont sous `packages/core/__tests__/capabilities/join/`. Aucun ne nomme une source réelle :
les fixtures sont synthétiques.

### Exigences

Ce que la capacité garantit, vu de l'intégrateur, et ce qui le prouve. Un fichier de test sans
racine se lit sous `packages/core/__tests__/capabilities/join/`.

| ID    | Exigence                                                                                                                                                                                      | Ce qui la garde                                                                                                                                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JN-01 | Une jointure se déclare dans la définition d'une couche : la table, la clé côté contours, la clé côté table                                                                                   | Bloc `join` **fermé** de `profiles/schemas/layer-config.schema.json` : une clé mal écrite est une erreur de schéma                                                                                                                                                     |
| JN-02 | Une table CSV (séparateur déclaré, BOM toléré, guillemets RFC 4180) ou JSON (tableau d'objets, à la racine ou sous un chemin déclaré) se lit                                                  | `table-parse.test.ts`                                                                                                                                                                                                                                                  |
| JN-03 | Une table longue se réduit par égalité sur des colonnes (`where`), **avant** la jointure                                                                                                      | `table-parse.test.ts`, `join-engine.test.ts`                                                                                                                                                                                                                           |
| JN-04 | Les clés des deux côtés se normalisent selon une déclaration explicite et littérale : préfixes, remplissage à gauche, casse, tableau à un élément, sentinelles                                | `key-normalization.test.ts`                                                                                                                                                                                                                                            |
| JN-05 | Seules les colonnes déclarées sont jointes, typées dès la lecture ; une valeur illisible devient `null` et se compte                                                                          | `cell-conversion.test.ts`, `join-engine.test.ts`                                                                                                                                                                                                                       |
| JN-06 | Chaque jointure émet son rapport — événement, console, mémoire par couche — et il ne se désactive pas                                                                                         | `join-engine-entry.test.ts` ; E2E `e2e/124-join-layer-boot.spec.ts`                                                                                                                                                                                                    |
| JN-07 | Une jointure partielle ou vide ne bloque pas la couche : les contours s'affichent, le rapport dit l'écart                                                                                     | `join-engine.test.ts` ; E2E 124 (table d'un autre millésime)                                                                                                                                                                                                           |
| JN-08 | Une table illisible donne `table-unavailable` et nomme sa cause ; la couche s'affiche sans valeurs                                                                                            | `table-fetch.test.ts`, `table-parse.test.ts` ; E2E 124 (table illisible)                                                                                                                                                                                               |
| JN-09 | Les champs joints sont les mêmes au premier chargement, à la relecture hors ligne et au rafraîchissement OGC                                                                                  | `packages/core/__tests__/geojson/layer-enrichment.test.ts` (raisons `load`, `reread`, `refresh`)                                                                                                                                                                       |
| JN-10 | Un profil sans jointure ne paie rien au boot                                                                                                                                                  | `npm run size` (`LAZY_CHUNK_BUDGETS_GZ_KB`)                                                                                                                                                                                                                            |
| JN-11 | Un champ joint se lit sans code dédié par le style, la légende, la fiche, le filtre et le greffon `table`                                                                                     | Suites des surfaces : `packages/core/__tests__/capabilities/feature-info/empty-text.test.ts` et `field-label.test.ts`, `packages/core/__tests__/capabilities/filter/apply.test.ts`, `packages/plugins/table/src/__tests__/table-modules.test.ts` (vides en fin de tri) |
| JN-12 | Des classes se calculent sur un champ numérique, joint ou non — quantiles, seuils naturels, intervalles égaux — et deviennent des règles de style                                             | `class-breaks.test.ts`, `class-rules.test.ts`, `packages/core/__tests__/geojson/style-classes.test.ts`                                                                                                                                                                 |
| JN-13 | La légende d'un style par classes affiche les bornes et le nom de la méthode                                                                                                                  | `class-rules.test.ts`                                                                                                                                                                                                                                                  |
| JN-14 | Des classes sur un effectif, ou sur un champ joint sans `kind`, sont signalées dans la console et le rapport, sans jamais bloquer                                                             | `representation-warning.test.ts`                                                                                                                                                                                                                                       |
| JN-15 | La table d'une couche jointe est disponible hors ligne quand la couche l'est                                                                                                                  | `offline-table.test.ts` ; E2E `e2e/125-join-table-follows-pull.spec.ts`                                                                                                                                                                                                |
| JN-16 | Des plafonds de taille (octets, lignes, colonnes, longueur de cellule) refusent une table trop grosse et le disent                                                                            | `table-fetch.test.ts`, `table-parse.test.ts`                                                                                                                                                                                                                           |
| JN-17 | Aucune source ni fournisseur n'est nommé ou détecté dans la logique ; aucune correction implicite selon l'URL                                                                                 | `scripts/check-workshop-refs.cjs` (WREF) ; relecture                                                                                                                                                                                                                   |
| JN-18 | Une couche écrite par `GeoLeaf.Layers.setData`, `mergeFeatures` ou `addFeature` garde ses champs joints, et ces membres restent synchrones                                                    | `packages/core/__tests__/geojson/layers-join-write.test.ts`                                                                                                                                                                                                            |
| JN-19 | Une table de correspondance déclarée (`recode`) réécrit les codes d'un côté ; un écart de millésime partiel (`partial`) ou entier (`empty`) se joint, et le rapport compte les clés réécrites | `code-recode.test.ts`, `join-engine-entry.test.ts`, `offline-table.test.ts`                                                                                                                                                                                            |

### Le déroulé d'une couche jointe

1. Le chargeur prépare les données de la couche (`kernel/geojson/loader/single-layer.ts`), puis
   appelle l'emplacement d'enrichissement par `kernel/geojson/loader/layer-enrichment.ts`, sur
   **les trois chemins** : premier chargement, relecture depuis le magasin hors ligne,
   rafraîchissement OGC. Les champs joints sont donc les mêmes quel que soit le chemin.
2. Le premier appel charge le chunk de jointure (`join-engine-entry.ts`). Un profil sans `join` ne
   le charge jamais.
3. La table est lue **une fois par chargement** de couche ; la relecture, le rafraîchissement et
   les écritures de `GeoLeaf.Layers` la réutilisent et ne refont que la jointure. Une fois lue, elle
   est aussi gardée analysée : `setData`, `mergeFeatures` et `addFeature` joignent les entités
   **avant** de les écrire, en une seule écriture (`kernel/geojson/layers-join.ts`). Si elle n'est
   pas encore lue, l'écriture part sans les champs joints, puis la couche est réécrite une fois
   jointe — sauf si un appel suivant a remplacé ces entités entre-temps. Une table de
   correspondance déclarée est lue **en même temps** et suit le même régime ; son échec n'est
   pas gardé : le rafraîchissement suivant la relit.
4. Chaque champ déclaré est écrit sur **toutes** les entités — `null` faute de ligne, ou quand la
   table est illisible — avant le diagnostic de champs et avant le style.
5. Le rapport est publié : événement `geoleaf:join:report`, une ligne de console, et la mémoire
   par couche que lit `GeoLeaf.Join.getReport`.
6. Si le style de la couche déclare `classes`, l'emplacement des classes charge le second chunk
   (`classes-entry.ts`), calcule les bornes sur les valeurs chargées et rend des règles ordinaires.

### Ce que le rapport dit

| Champ                                       | Sens                                                                                                                                      |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `status`                                    | `complete`, `partial`, `empty` ou `table-unavailable`                                                                                     |
| `cause`                                     | Si la table est illisible : `url`, `network`, `http-status`, `format`, `missing-columns`, `limit`                                         |
| `rowsRead`, `malformedRows`, `rowsSelected` | Lignes lues, écartées pour forme invalide, retenues par `where`                                                                           |
| `joined`                                    | Entités qui ont reçu une ligne                                                                                                            |
| `featuresWithoutRow`                        | Entités dont la clé n'a trouvé aucune ligne (compte exact, échantillon plafonné)                                                          |
| `rowsWithoutFeature`                        | Lignes retenues sans entité — souvent des agrégats, pas une alarme en soi                                                                 |
| `duplicateKeys`                             | Clés portées par plusieurs lignes retenues : refusées                                                                                     |
| `ignoredKeys`                               | Clés écartées par `ignore`, des deux côtés                                                                                                |
| `invalidValues`                             | Cellules converties en `null`, par champ                                                                                                  |
| `overwrittenFields`                         | Propriétés des contours remplacées par un champ joint homonyme et de valeur différente                                                    |
| `representationWarning`                     | `count-field` ou `kind-missing`, posé par un style par classes                                                                            |
| `recode`                                    | Si `recode` est déclaré : `status` (`applied`, `unavailable` et sa `cause`), `rowsRead`, `recoded`, `notInTable`, `refused`, `sharedRows` |

Le contrat fait foi : `contracts/join.contract.ts` (`JoinReport`, `JoinStatus`,
`JoinFailureCause`).

```mermaid
stateDiagram-v2
    [*] --> Lecture
    Lecture --> TableIndisponible: url, network, http-status,<br/>format, missing-columns, limit
    Lecture --> Selection: colonnes déclarées présentes
    Selection --> Jointure: lignes retenues (where)
    Jointure --> Complete: toutes les entités jointes
    Jointure --> Partial: une partie des entités jointes
    Jointure --> Empty: aucune entité jointe
    TableIndisponible --> [*]: avertissement, couche sans valeurs
    Complete --> [*]: information
    Partial --> [*]: avertissement, clés d'exemple
    Empty --> [*]: avertissement, formes de code à comparer
    state "table-unavailable" as TableIndisponible
    state "complete" as Complete
    state "Sélection" as Selection
    state "partial" as Partial
    state "empty" as Empty
```

---

## Configuration

### Il n'y a pas de bloc de capacité

Aucun `modules.join` : la capacité est embarquée par le bundle complet
(`presets/manifest.full.ts`) et n'a rien à activer. Une couche la sollicite en déclarant `join`, un
style en déclarant `classes`. Dans un bundle qui ne l'embarque pas, les deux emplacements restent
vides : la couche se dessine sans les valeurs jointes, le style retombe sur son style par défaut,
et la console dit pourquoi.

**Une table refusée se dit** (3.33.0). Quand la table ne se lit pas, la couche entre dans le message
des couches en échec, et le style reçoit une règle « Sans donnée », en gris, tant que les valeurs
manquent : la couleur par défaut d'un style se lisait comme une classe. La légende montre la même
entrée. Une entité sans ligne dans une table LUE garde le défaut choisi par le profil. Gardé par
`packages/core/__tests__/geojson/missing-values.test.ts` et l'E2E 191.

### La vraie source de vérité — les deux schémas

- **`join`** : `profiles/schemas/layer-config.schema.json`, bloc **fermé** — une clé inconnue est
  une erreur de schéma, jamais une option ignorée. Clés : `table` (`url`, `format`, `delimiter`,
  `itemsPath`, `decimal`, `limits`), `on` (`feature`, `table`), `where`, `keys` (`feature`, `table` :
  `stripPrefix`, `padStart`, `case`, `unwrap`, `ignore`), `fields` (`column`, `type`, `kind`),
  `recode` (`table` sans `decimal`, `from`, `to`, `apply`).
- **`classes`** : `profiles/schemas/style.schema.json`, exclusif de `styleRules`. Clés : `field`,
  `method` (`quantile`, `jenks`, `equal`), `count` (2 à 9), `colors`, `noDataColor`, `decimals`.
- **`display.emptyText`** d'un champ d'attribut (`layer-config.schema.json`) : le texte affiché à
  la place d'une valeur absente — utile pour un champ joint dont l'absence est une information.
- **`display.presentation.label`** du même champ : son libellé affiché avec sa valeur — une mesure
  nue (« 16,8 ») ne dit ni ce qu'elle mesure ni son unité.

Chaque clé, son type et son défaut : l'inventaire
[`inventaire_config_parametres.md`](../../reference/inventaire_config_parametres.md) (`join.*`). Le
parcours de l'intégrateur : [guide des configurations](../../reference/GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md)
§7.11.

### Les plafonds de lecture

Défauts dans `table-limits.ts` (`DEFAULT_JOIN_LIMITS`), surchargeables par couche
(`join.table.limits`), **jamais désactivables** : une valeur qui n'est pas un entier strictement
positif reprend le défaut.
Le plafond d'octets se vérifie sur `Content-Length` **et** sur le flux lu.

---

## Contrat exposé

### `GeoLeaf.Join`

Façade `api/geoleaf.join.ts`, implémentée par `public-api.ts`. Référence générée :
[`packages/core/docs/API_REFERENCE.md`](../../../packages/core/docs/API_REFERENCE.md).

| Membre                      | Rôle                                                                                                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getReport(layerId)`        | Le dernier rapport de la couche (copie), ou `null`. Ne charge pas le moteur                                                                                                              |
| `classify(values, options)` | Les bornes d'une liste de valeurs (`method`, `count`) — le calcul d'un bloc `classes`, offert à qui propose des bornes avant d'écrire un style. Asynchrone : charge le chunk des classes |

### Événement

`geoleaf:join:report`, détail `JoinReport`, déclaré dans `GeoLeafEventMap`
(`contracts/event-bus.contract.ts`). Émis à chaque jointure, y compris quand la table est
illisible — sauf pour `mergeFeatures` et `addFeature`, qui ne joignent que les entités ajoutées :
leurs comptes remplaceraient le rapport de la couche par une fraction de lui.

### Emplacements du noyau

| Emplacement                                 | Rempli par   | Appelé par                                                                                                                                                   |
| ------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kernel/shared/layer-data-enricher-slot.ts` | `install.ts` | le chargeur (trois chemins) ; les écritures de `GeoLeaf.Layers` (`enrichNow`, puis `enrich` si la table n'est pas lue) ; le rapatriement hors ligne (`keep`) |
| `kernel/shared/style-classes-slot.ts`       | `install.ts` | premier chargement, sélecteur de style, application de thème ; la légende lit la dernière résolution                                                         |

---

## Hors ligne

Une couche **`offline.enabled`** lit la table que son dernier rapatriement a rangée, avant le
réseau : ses champs joints viennent du même instantané que ses entités. Le rapatriement
(`capabilities/offline/pull/layer-pull.ts`) range le texte de la table, validé sous les plafonds et
contre les colonnes, dans le magasin `preferences` (`table-keep.ts`). Le texte relu repasse les
plafonds et l'analyse : le stockage de l'origine n'est pas une source sûre.

Une couche **sans** `offline.enabled` lit sa table sur le réseau à chaque chargement, comme ses
contours.

La **table de correspondance** (`recode`) suit sa table : rangée au même rapatriement, sous les
mêmes contrôles, et lue d'abord par une couche `offline.enabled`. Son échec au rapatriement ne
défait pas le rangement de la table — la jointure fonctionne sans elle, et le rapport le dit.

---

## Sécurité

La capacité lit des contenus qu'elle ne maîtrise pas, venus d'un tiers, et les mêle aux données
affichées. **Biens protégés** : la page hôte (son DOM, sa session) ; la **vérité de la carte** (une
valeur attribuée au mauvais territoire, ou absente sans le dire) ; la mémoire et la réactivité de
l'onglet. La liste est un plancher : une évolution qui ouvre une entrée neuve l'ajoute ici avant son
code. Les fichiers de test sont sous `packages/core/__tests__/capabilities/join/`.

| N°     | Menace                                                                                   | Parade                                                                                                                 | Ce qui la garde                                        |
| ------ | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| JNM-01 | Pollution de prototype par un en-tête, une clé ou un nom de champ `__proto__`            | Lignes à prototype nul, seules les colonnes utiles copiées ; `isUnsafeKey`, `hasUnsafeSegment`                         | `table-parse.test.ts`, `join-engine.test.ts`           |
| JNM-02 | Table géante qui gèle l'onglet                                                           | Plafond d'octets sur `Content-Length` **et** sur le flux lu ; plafond de lignes                                        | `table-fetch.test.ts`, `table-parse.test.ts`           |
| JNM-03 | Cellule géante, colonnes innombrables                                                    | Plafonds de longueur de cellule et de nombre de colonnes (`limit`)                                                     | `table-parse.test.ts`                                  |
| JNM-04 | CSV piégé : guillemets, séparateur dans une cellule, BOM, ligne à colonne de trop        | Lecteur RFC 4180 en mode tableau ; une ligne hors forme est comptée et écartée, jamais décalée                         | `table-parse.test.ts`                                  |
| JNM-05 | Cellule à formule (`=HYPERLINK(…)`) réexportée vers un tableur                           | Valeurs gardées en texte, jamais évaluées                                                                              | `cell-conversion.test.ts`                              |
| JNM-06 | URL `javascript:`, `data:`, `file:`, `http:`                                             | `https:`, ou chemin relatif, placé dans le dossier du profil et restant sur l'origine ; refus avant la requête (`url`) | `table-fetch.test.ts`                                  |
| JNM-07 | Valeur ou clé rendue comme du HTML                                                       | Aucun `innerHTML` dans la capacité ; les surfaces existantes et leurs helpers d'assainissement                         | `cell-conversion.test.ts` ; surfaces de `feature-info` |
| JNM-08 | **Jointure silencieusement fausse** : millésime différent, zéro de tête perdu, préfixe   | Rapport non désactivable ; clés toujours en chaîne ; échantillons des deux côtés                                       | `join-engine.test.ts` ; E2E 124 (autre millésime)      |
| JNM-09 | Expression régulière piégée (ReDoS)                                                      | Aucune expression venue du profil : préfixes littéraux, schéma fermé                                                   | `key-normalization.test.ts`                            |
| JNM-10 | Fuite d'identifiants vers un tiers                                                       | `credentials: "omit"`, aucun en-tête d'authentification                                                                | `table-fetch.test.ts`                                  |
| JNM-11 | Page d'erreur servie en succès (HTML, quota) prise pour une table                        | Contrôle des colonnes déclarées (`missing-columns`)                                                                    | `table-parse.test.ts`                                  |
| JNM-12 | Coercition numérique muette (`"1 234,5"`, `"12%"`, `"N/A"`)                              | Type et séparateur décimal déclarés ; cellule illisible `null` et comptée (`invalidValues`)                            | `cell-conversion.test.ts`, `join-engine.test.ts`       |
| JNM-13 | Propriété des contours écrasée sans le dire                                              | Écrasement admis mais listé (`overwrittenFields`)                                                                      | `join-engine.test.ts`                                  |
| JNM-14 | **Table de correspondance qui fait deviner** : scission, chaîne, cycle, code `__proto__` | Correspondance exacte en `Map` ; scission, chaîne et cycle refusés et listés (`recode.refused`)                        | `code-recode.test.ts`                                  |

---

## Décisions de conception

| Décision                 | Retenue                                                                         | Écartée, et pourquoi                                                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Placement                | Capacité chunk, deux emplacements du noyau                                      | Dans le noyau : chaque bundle paierait le lecteur CSV ; en greffon : le core ne peut pas l'appeler                                                                        |
| Clé                      | Toujours une chaîne                                                             | Conversion numérique : perte des zéros de tête                                                                                                                            |
| Normalisation            | Déclarée, littérale                                                             | Expressions régulières (ReDoS) ; heuristiques implicites (correction fausse et invisible)                                                                                 |
| Doublons                 | Refusés et listés                                                               | Choisir ou agréger en silence                                                                                                                                             |
| Champs joints            | Nommés par le profil                                                            | Nommés par l'en-tête de la source : un renommage amont casserait le style                                                                                                 |
| Table illisible          | Couche affichée, rapport `table-unavailable`                                    | Couche refusée : on perdrait les contours, qui sont justes                                                                                                                |
| Rapport                  | Toujours émis, non désactivable                                                 | Optionnel : une jointure muette est une carte fausse et crédible                                                                                                          |
| Classes                  | Traduites en règles de style ordinaires                                         | Un moteur de style propre : la légende et le moteur savent déjà lire des règles                                                                                           |
| Calcul des classes       | Second chunk de la capacité                                                     | Dans le chunk de la jointure : un champ natif chargerait le lecteur CSV pour rien                                                                                         |
| Absence en fiche         | `display.emptyText`, sur déclaration                                            | Toujours affichée : changerait la fiche de tout profil livré                                                                                                              |
| Table hors ligne         | Rangée au rapatriement, lue d'abord par une couche `offline.enabled`            | Rangée à la première lecture réseau : figerait la table d'une couche jamais rapatriée                                                                                     |
| Correspondance de codes  | Table déclarée (`recode`), lue par URL comme la table                           | Table écrite dans le profil : une table de passage de plusieurs milliers de lignes alourdirait le profil ; heuristique : correction fausse et invisible                   |
| Côté réécrit             | Un seul, déclaré (`apply`), `feature` par défaut                                | Les deux côtés : une fusion changerait ses doublons en refus des deux côtés ; un côté imposé : le cas « contours récents, statistiques anciennes » resterait sans réponse |
| Correspondance illisible | Jointure poursuivie sans recodage, `recode.status` `unavailable`, avertissement | `table-unavailable` : la carte perdrait des valeurs justes pour une table secondaire                                                                                      |
| Écritures de l'API       | Jointes avant l'écriture, avec la table gardée analysée ; membres synchrones    | `setData` asynchrone : signature publique changée ; écrire puis réécrire toujours : deux écritures, et un style par classes sans valeurs un instant                       |

---

## Dépendances et frontières

- **Coût au boot** : seuls la déclaration, l'installateur, la façade et les emplacements entrent
  dans la clôture de boot ; tout le reste vit dans des chunks chargés à la demande. Mesure et budgets :
  `npm run size` (`LAZY_CHUNK_BUDGETS_GZ_KB` de `scripts/check-bundle-size.cjs`).
- **Dépendance tierce** : `papaparse`, dans le seul chunk de jointure.
- **Frontière `capabilities/` → `kernel/` (règle ESLint R.8)** : la capacité ne passe que par des barils —
  `kernel/shared/index.ts` pour remplir les emplacements et ranger la table, `kernel/api/index.ts`,
  `kernel/events/index.ts` et `kernel/security/index.ts` (`validateUrl`).
- **Aucune dépendance à un greffon** : le greffon `table`, la fiche et le filtre lisent les champs
  joints comme des propriétés natives, sans connaître la capacité.
- **Agnostique** : aucune source, aucun fournisseur, aucun domaine n'est nommé dans la logique ;
  une source se décrit entièrement en données, dans le profil.
