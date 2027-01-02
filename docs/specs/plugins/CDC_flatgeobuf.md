---
type: spec-plugin
title: flatgeobuf — la lecture de vecteur binaire, filtrée par emprise
plugin_id: flatgeobuf
package: "@geoleaf-plugins/flatgeobuf"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 386dcc701
date: 2 janvier 2027
---

# flatgeobuf — la lecture de vecteur binaire, filtrée par emprise

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/flatgeobuf` ·
**Code :** `packages/plugins/flatgeobuf/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409).** Commentaires et documentation : aucun comportement ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (b2c46b8ef, e7994ebbb).** Serveur muet abandonné après quinze secondes sans un octet (FG-08d) ; exemple du README. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (JSON reçu lu membre par membre).** `bc40286eb` : un fichier de style dont `style` n'est pas un objet ne donne aucune clé plate (un texte s'étalait en une clé par caractère). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (licences tierces régénérées).** `895497ace` : le fichier des licences tierces du paquet est régénéré après les montées de dépendances ; aucune source modifiée, rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (réunion de deux lignes de travail).** `0ded85168` réunit dans le sujet deux séries de changements menées à part, chacune décrite par son paragraphe ci-dessous ; aucune ne défait l'autre. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (octets hostiles, flatgeobuf 1.1.0).** `4bf1a64d9` : en-tête jugé avant lecture et plafond d'octets (FG-08b, FG-08c), option `maxBytes`, `FgbRefusedError` et `FgbRefusalCode` exportés ; la bibliothèque `flatgeobuf` monte en 4.8.0 et se lit par trois de ses modules profonds (la collection générique, la feature GeoJSON et le lecteur HTTP), son entrée GeoJSON tirant des modules Node. Le reste de la fiche, relu, reste vrai.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Comme [`cog`](CDC_cog.md), ce plugin est utilisable
> _déclarativement_.** Une couche de profil portant `"plugin": "flatgeobuf"` est rendue sans une
> ligne de code d'intégration, via un **chargeur de couche enregistré** — une quatrième étape
> d'`entry.ts` absente du squelette figé.

---

## Périmètre

### Ce que le plugin fait

Il lit un fichier **FlatGeobuf** — format vecteur binaire portant son propre **index spatial
R-tree** — et en rend les entités sur la carte. Grâce à cet index et aux requêtes HTTP partielles,
il peut ne récupérer **que les entités d'une emprise donnée**, sans télécharger le fichier entier.

Il s'utilise de deux façons : **impérativement** (les fonctions de son namespace) ou
**déclarativement** (une couche de profil qui le désigne).

### Ce qu'il ne fait pas

- **Une couche tracée par ses fonctions impératives n'est pas une couche du core.** `loadAsLayer`
  et `loadBboxAsLayer` dessinent sur la carte sans rien inscrire : ni panneau, ni légende, ni
  tableau. Une couche **déclarée par un profil**, elle, est une couche comme les autres (§Le seam de
  rendu).
- **Il ne convertit pas vers FlatGeobuf** : il lit, il n'écrit pas.
- **Il ne suit pas l'emprise tout seul** — le rafraîchissement au déplacement de carte est
  **opt-in**.
- **Il ne détecte pas le format** : c'est le plugin `connector` qui décide qu'une URL est du
  FlatGeobuf.
- **Il ne lit aucun bloc `modules.flatgeobuf`.** Sa configuration déclarative vit dans la
  **définition de couche**, pas dans un bloc de plugin — voir §Configuration.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                               |
| ------------ | ------------------------------------ |
| `name`       | `flatgeobuf`                         |
| `label`      | `FlatGeobuf (spatial binary vector)` |
| `requires`   | `[]`                                 |
| `optional`   | `[]`                                 |
| `namespace`  | `GeoLeaf.FlatGeobuf`                 |
| `paquet npm` | `@geoleaf-plugins/flatgeobuf`        |

⚠️ **Le nom `GeoLeaf.FGB` n'existe pas, et deux commentaires l'annonçaient.** Mesuré : les deux
seules occurrences du dépôt étaient les en-têtes de `public-api.ts` et de `fgb-api.ts` — **deux
commentaires qui se pointaient l'un l'autre**, aucun montage réel. `entry.ts` monte `FlatGeobuf`,
`global.d.ts` déclare `FlatGeobuf`. Les deux en-têtes sont **corrigés** le 27/07/2026, avec la
mesure sur place. Un intégrateur qui suivait l'un des deux cherchait une API non montée.

### La forme de `entry.ts` — quatre étapes, dont une hors squelette

| Étape                                          | `flatgeobuf` ?                                    |
| ---------------------------------------------- | ------------------------------------------------- |
| 1 — dictionnaires i18n                         | ❌ aucune interface, donc aucun libellé           |
| 2 — montage du namespace                       | ✅ `GeoLeaf.FlatGeobuf = buildPublicApi()`        |
| 3 — auto-enregistrement                        | ✅ avec `healthCheck` sur le namespace            |
| **4 — enregistrement d'un chargeur de couche** | ✅ `plugins.registerLayerLoader("flatgeobuf", …)` |

La quatrième étape **n'est pas dans le squelette figé** du contrat (§4), qui n'en décrit que trois.
Elle est ce qui rend le plugin utilisable sans code : les deux dispatchers du core —
`kernel/geojson/loader/profile.ts` (au boot) et `kernel/geojson/loader/single-layer.ts` (thème et
chargement à la demande) — interrogent `GeoLeaf.plugins.getLayerLoader` pour toute couche portant
`"plugin": "<id>"`.

⚠️ **Et cette interrogation a désormais un PRÉALABLE, sans lequel elle rend `undefined`.** Les deux
dispatchers attendent d'abord `ensurePluginLoaded(pluginId)` (posé dans
`globals/globals.geojson.ts`), qui charge le bundle quand le registre sait le résoudre
paresseusement. Le motif est que la résolution, elle, est **synchrone** : un plugin enregistré par
`registerLazy` n'a pas encore exécuté son `registerLayerLoader()` au moment où on le cherche, donc
sa couche serait sautée, et comptée parmi les couches en échec. `flatgeobuf` est justement dans ce cas :
l'application de référence l'enregistre par `registerLazy` (`apps/geoleaf-app/init.js`), sans
balise, et c'est ce préalable qui charge son bundle à la première couche qui le nomme. Cette fiche
sert de patron aux plugins déclaratifs suivants : l'omettre ferait refaire le défaut.

⚠️ **Conséquence pour l'écriture des fiches suivantes** : le squelette d'`entry.ts` est un
**minimum**, pas un gabarit. `cog` et `flatgeobuf` y ajoutent un chargeur de couche, `geocoding` six.

---

## Fonctionnalités

| ID     | Fonctionnalité                        | Entrée                                                                                                                                                                                                                     | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Code                                                            |
| ------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| FG-01  | Lecture complète                      | `load(url, opts?)`                                                                                                                                                                                                         | Une collection d'entités GeoJSON et son décompte ; les métadonnées d'en-tête ne sont jointes **que si `onHeader` est fourni**, jamais du seul fait que le fichier les porte. L'en-tête se lit par le rappel `headerMetaFn` de `deserialize` (1.0.6) : la bibliothèque ne pose aucun `header` sur l'itérateur, et `onHeader` recevait `{}`                                                                                                                                                 | `fgb-loader.ts` → `loadFgb` ; `internal.ts` → `collectFeatures` |
| FG-02  | Lecture filtrée par emprise           | `loadBbox(url, bbox, opts?)`                                                                                                                                                                                               | Seules les entités de l'emprise, obtenues par **index R-tree + requêtes partielles**                                                                                                                                                                                                                                                                                                                                                                                                      | `fgb-bbox-filter.ts`                                            |
| FG-03  | Rendu direct sur la carte             | `loadAsLayer(url, opts?)`                                                                                                                                                                                                  | Source et sous-couches créées par l'adaptateur du core ; rend l'identifiant de couche. Sans style, un défaut lisible : contour contrasté sur remplissage translucide (l'aplat gris opaque de l'adaptateur couvrait le fond) ; les options n'offrent pas de style                                                                                                                                                                                                                          | `fgb-api.ts` → `loadAsLayer`                                    |
| FG-04  | Rendu filtré sur la carte             | `loadBboxAsLayer(url, bbox, opts?)`                                                                                                                                                                                        | Idem, sur l'emprise seule                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `fgb-api.ts` → `loadBboxAsLayer`                                |
| FG-05  | **Chargement déclaratif**             | Couche de profil portant `"plugin": "flatgeobuf"`                                                                                                                                                                          | Rendue **sans code d'intégration**, par le chargeur enregistré. Un échec (fichier en erreur, chargeur absent) **rejette** côté `single-layer.ts`, comme une couche ordinaire : le bouton du gestionnaire reste éteint et une notification nomme la couche (`toast.layer.load_failed`, toute couche chargée au clic). Chargée, la couche est une couche du core, au magasin comme les autres ; seule celle qui déclare `bbox` et `autoRefresh` est dessinée par le plugin, hors du magasin | `entry.ts` ; `config-loader.ts` → `readLayerFromConfig`         |
| FG-06  | Rafraîchissement au déplacement       | `autoRefresh: true`                                                                                                                                                                                                        | Les entités sont re-cherchées sur la nouvelle emprise à chaque fin de déplacement, **et remplacées en place**. Seule la réponse à la dernière demande est dessinée ; une fois la couche retirée de l'adaptateur, le déplacement suivant retire l'écouteur sans rien chercher                                                                                                                                                                                                              | `fgb-api.ts` ; `fgb-bbox-filter.ts`                             |
| FG-07  | Anti-rebond du rafraîchissement       | Déplacements rapprochés                                                                                                                                                                                                    | Une seule requête après le délai d'anti-rebond, réglable                                                                                                                                                                                                                                                                                                                                                                                                                                  | `fgb-bbox-filter.ts`                                            |
| FG-08  | Plafond d'entités                     | Fichier plus gros que la limite                                                                                                                                                                                            | L'accumulation **s'arrête** au plafond — garde anti-déni de service                                                                                                                                                                                                                                                                                                                                                                                                                       | `internal.ts` → `collectFeatures`                               |
| FG-08b | **En-tête contrôlé avant lecture**    | Fichier dont l'en-tête annonce un index sur zéro entité, une taille d'en-tête hors borne, ou qui n'est pas un FlatGeobuf                                                                                                   | `FgbRefusedError`, dont le `code` nomme le motif (`not-flatgeobuf`, `header-size`, `malformed-header`, `empty-index`) — **aucun octet n'est remis à la bibliothèque avant ce verdict**. Le fichier de quelques dizaines d'octets qui figeait l'onglet (index annoncé sur zéro entité) est refusé ici ; gardé par `src/__tests__/hostile-bytes.test.ts`                                                                                                                                    | `fgb-header-check.ts` → `checkFgbHeader`                        |
| FG-08c | **Plafond d'octets**                  | Fichier, ou cumul des plages lues, au-delà de `maxBytes` ; serveur qui ignore `Range`                                                                                                                                      | `FgbRefusedError` de code `too-large` — la lecture est **coupée en cours**, une longueur annoncée trop grande est refusée avant lecture ; `range-ignored` quand une plage demandée loin du début revient en fichier entier                                                                                                                                                                                                                                                                | `fgb-guards.ts` → `guardFgbStream`, `GuardedRangeClient`        |
| FG-08d | **Serveur muet**                      | Requête acceptée, puis quinze secondes sans un octet                                                                                                                                                                       | Lecture abandonnée, l'erreur nomme l'adresse et la couche est signalée ; un fichier lent continue tant que ses octets arrivent                                                                                                                                                                                                                                                                                                                                                            | `silence.ts` → `watchSilence`                                   |
| FG-08e | **Géométrie contrôlée avant lecture** | Entité dont la géométrie est mal formée, s'emboîte sur plus de huit niveaux, fait dépasser 5 000 000 de sommets au chargement, ou se déplie en plus de quatre fois son propre poids (la même partie nommée plusieurs fois) | `FgbRefusedError` de code `malformed-geometry` ou `too-many-vertices` : tout le chargement est refusé, aucune entité n'est dessinée. Un `maxBytes` au-dessus de 80 Mo relève le plafond de sommets, d'un pour 16 octets                                                                                                                                                                                                                                                                   | `fgb-feature-guard.ts`                                          |
| FG-09  | Validation d'URL déléguée au core     | Toute URL                                                                                                                                                                                                                  | Passe par la validation du core quand elle est disponible ; **repli** sur une liste blanche de protocoles locale                                                                                                                                                                                                                                                                                                                                                                          | `internal.ts` → validation                                      |
| FG-10  | Abandon avant démarrage               | Signal déjà abandonné                                                                                                                                                                                                      | Échec immédiat, **aucune requête émise**                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `internal.ts` → `validateLoadPreconditions`                     |
| FG-11  | Abandon en cours                      | Signal abandonné pendant l'itération                                                                                                                                                                                       | L'accumulation s'interrompt                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `internal.ts` → `collectFeatures`                               |
| FG-12  | Validation de l'emprise               | Emprise portant `NaN` ou l'infini                                                                                                                                                                                          | Refusée avant toute requête                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `fgb-bbox-filter.ts` → validation d'emprise                     |
| FG-13  | Identifiant de couche                 | `layerId` absent                                                                                                                                                                                                           | Identifiant auto-incrémenté                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `fgb-api.ts`                                                    |
| FG-14  | Carte absente                         | Appel avant l'initialisation de la carte                                                                                                                                                                                   | Erreur explicite plutôt qu'un échec silencieux                                                                                                                                                                                                                                                                                                                                                                                                                                            | `fgb-api.ts` → résolution de l'adaptateur                       |

Les tests qui couvrent ces lignes : `packages/plugins/flatgeobuf/src/__tests__/` (PC-09).

---

## Configuration

**Aucun bloc `modules.flatgeobuf`.** Comme [`cog`](CDC_cog.md), ce plugin n'a pas de configuration
de plugin — mais pour une raison différente, et c'est la nuance à retenir : **il a bien une
configuration déclarative, elle vit dans la définition de couche.**

### La configuration déclarative de couche

`config-loader.ts` → `FgbLayerJsonConfig` décrit la forme qu'une couche de profil peut porter :

| Clé                | Rôle                                                                                                                                                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | Identifiant, réutilisé comme identifiant de source et de couche                                                                                                                                                                                      |
| `label`            | Nom lisible                                                                                                                                                                                                                                          |
| `plugin`           | **Doit valoir `"flatgeobuf"`** — c'est ce qui route la couche vers ce plugin                                                                                                                                                                         |
| `data.url`         | URL du fichier `.fgb`, absolue ou relative au profil actif ; une adresse relative se résout contre l'adresse du document (1.0.6), un chemin `/…` contre l'origine                                                                                    |
| `data.bbox`        | Emprise de filtrage `[O, S, E, N]` ; si présente, l'index R-tree est utilisé                                                                                                                                                                         |
| `data.limit`       | Plafond d'entités                                                                                                                                                                                                                                    |
| `data.autoRefresh` | Re-chercher au déplacement de carte                                                                                                                                                                                                                  |
| `data.debounceMs`  | Délai d'anti-rebond du rafraîchissement                                                                                                                                                                                                              |
| `defaultVisible`   | Visibilité initiale                                                                                                                                                                                                                                  |
| `cluster`          | Regroupement des points, dessiné dans le style du profil (`modules.cluster.style`, core 3.30.0) ; pas de style propre à la couche                                                                                                                    |
| `styles`           | Bloc de style du format de profil (`directory`, `default`) : le fichier par défaut est lu, clés à plat et `styleRules` (1.0.6), en 10 s au plus : au-delà, la couche se charge sans lui. Lu sur la définition, **pas typé** sur `FgbLayerJsonConfig` |

⚠️ **Cette forme est décrite à DEUX endroits, et le partage n'est pas celui qu'on croit.** Le TSDoc
du plugin la porte entière, avec un exemple. `profiles/schemas/layer-config.schema.json` en porte la
part que le core doit reconnaître — `plugin`, `data.url` (dont la description nomme explicitement
flatgeobuf), `data.limit`, `data.autoRefresh`, plus `geometry` et `zIndex` à la racine — et sa
**racine est fermée** (`additionalProperties: false`). Ce schéma est appliqué à chaque
`layers/<id>/<id>_config.json` par `scripts/validate-profiles.cjs`, gaté dans `ci:local` :

```bash
npm run validate:profiles
```

🛑 **Donc « aucune gate ne la vérifie » est faux, et ce qui reste vrai est bien plus étroit :** le
bloc `data` est `additionalProperties: true`, si bien qu'une clé mal orthographiée **sous `data`**
passe en silence — pas une clé mal orthographiée **à la racine**, qui rougit. Et deux clés que le
plugin lit vraiment, `data.bbox` et `data.debounceMs`, ne sont déclarées dans aucun schéma : elles
ne survivent que par la permissivité du bloc. Ce qui demeure **conforme au contrat** (§5 : le core
ne déclare, ne valide et ne défaute pas la configuration d'un plugin), c'est que le schéma
n'attribue à aucune de ces clés une SÉMANTIQUE flatgeobuf — il en atteste le type, pas l'effet.

📌 L'inventaire des paramètres (§28 de
`docs/reference/GEOLEAF-JS_GUIDE_CONFIGURATIONS_COMPLET.md`) documente bien ce plugin, mais son
**API impérative** seulement : la forme déclarative n'y figure pas.

Les valeurs par défaut vivent dans le code du plugin (plafond d'entités, délai d'anti-rebond), pas
dans un schéma.

---

## Contrat exposé

### API publique — `GeoLeaf.FlatGeobuf`

Montée par `entry.ts`. `public-api.ts` est une **pure ré-exportation** de `fgb-api.ts`
(INV-FACADE — elle a été vidée pour cela : elle portait l'état de rafraîchissement et la
construction de couche).

| Membre                              | Rend / fait                                              |
| ----------------------------------- | -------------------------------------------------------- |
| `load(url, opts?)`                  | Les entités, sans toucher à la carte                     |
| `loadBbox(url, bbox, opts?)`        | Idem, filtré par emprise                                 |
| `loadAsLayer(url, opts?)`           | Charge **et** rend ; rend l'identifiant de couche        |
| `loadBboxAsLayer(url, bbox, opts?)` | Idem, filtré par emprise, avec rafraîchissement possible |
| `loadLayerFromConfig(def)`          | Le chemin déclaratif, exposé aussi impérativement        |

Les types sont **ré-exportés depuis `entry.ts`** — `FgbBbox`, `FgbLoadOptions`, `FgbBboxOptions`,
`FgbLayerOptions`, `FgbLoadResult`, `FgbLayerJsonConfig`.

**Le namespace est déclaré par le core et typé par le greffon.** `global.d.ts` porte
`FlatGeobuf?: GeoLeafPluginApi<"FlatGeobuf">` — la lecture d'un registre que `src/entry.ts` augmente
de `FlatGeobuf: FlatGeobufApi`. Typé pour qui installe le paquet, `unknown` sinon — comme tous les
namespaces montés par des plugins ; leur liste se lit, elle ne se recopie pas :

```bash
grep -n '@geoleaf-plugins/' packages/core/src/global.d.ts
```

Conséquence exacte : une **faute de frappe sur le nom du namespace** ne compile plus, et **l'arité
et la forme des appels sont vérifiées** pour qui installe le paquet — c'est le gain du registre.

🛑 **Et il faut nommer la bonne garde.** L'énoncé « tout namespace monté par un plugin est déclaré
dans `GeoLeafGlobal` » est tenu par
`packages/core/__tests__/guards/plugin-namespace-declared.guard.test.ts`. Il n'est **pas** tenu par
`scripts/check-namespace-typing-coverage.cjs`, dont le corpus est `EXPECTED_FACADE_KEYS`
(`scripts/lib/namespace-surface.mjs`) : cette liste ne contient **aucun** namespace de plugin, et
`FlatGeobuf` n'a jamais figuré dans sa baseline. Se fier à cette gate ici, c'est croire surveillé
ce que personne ne regarde.

### Le seam de rendu, et ce qu'il n'atteint pas

Le greffon a **deux chemins de rendu**, et ils ne donnent pas la même couche.

**Couche déclarée par un profil (`"plugin": "flatgeobuf"`) — le greffon LIT, le core charge.** Le
chargeur que le greffon enregistre (`readLayerFromConfig`, dans `src/config-loader.ts`) lit le
fichier et **rend ses entités au core**, qui les charge par son chemin ordinaire à la place d'un
téléchargement. La couche entre donc au magasin des couches : elle prend son style du bloc `styles`
de sa configuration, figure à la légende, au tableau et au panneau, répond à
`GeoLeaf.Layers.hasLayer()` et `getFeatureCount()`, et un thème la montre ou la cache. Un `bbox`
déclaré restreint la lecture à cette fenêtre, par l'index du fichier. Le contrat est celui du core
(`PluginLayerLoader`, [`CDC_kernel.md`](../CDC_kernel.md)) ; il demande un core qui le comprend,
d'où la plage de dépendance du paquet.

⚠️ **Le magasin tient ce qui a été lu, pas le fichier** : avec `limit` ou `bbox`, le tableau et la
recherche ne voient que les entités chargées.

⚠️ **Une couche lue par emprise (`data.bbox`) n'est pas préparée hors ligne.** La préparation du
cache ne télécharge que des fichiers entiers : le fichier d'une couche sans `data.bbox` l'est, celui
d'une couche qui en déclare un ne l'est jamais. Le sélecteur de couches du hors-ligne le dit sur sa
ligne — « Non disponible hors ligne », case désactivée
([`CDC_offline-ui.md`](CDC_offline-ui.md), OU-03).

**Fonctions impératives (`loadAsLayer`, `loadBboxAsLayer`) et fenêtre rafraîchie
(`bbox` + `autoRefresh`) — le greffon DESSINE.** Le rendu passe par `addGeoJSONLayer` de
l'adaptateur du core, le rafraîchissement par un remplacement de données en place. 🛑 **Cette
couche-là n'entre pas au magasin, et tout ce qui le lit l'ignore** : `hasLayer()` rend `false`,
`getFeatureCount()` rend 0, le rafraîchissement n'émet aucun `geoleaf:layer:updated`, ni tableau, ni
filtre, ni légende, et aucun thème ne peut la cacher. Elle est un tracé, pas une couche de données.
Une fenêtre qui suit la carte ne se range pas dans un magasin qui tient un jeu fixe : la brancher
resterait une fonctionnalité, à spécifier comme telle.

### Événements et i18n

**Aucun** événement émis, **aucun** dictionnaire i18n. Le plugin **écoute** en revanche la fin de
déplacement de carte, mais seulement quand le rafraîchissement automatique est demandé.

---

## Décisions de conception

| Décision                                                                                  | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Alternative écartée                                                                     |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Un chargeur de couche enregistré, en plus de l'API impérative**                         | C'est ce qui rend le plugin utilisable **par configuration seule**, dans l'esprit d'un dépôt piloté par des profils JSON. Sans lui, chaque intégration demanderait du code                                                                                                                                                                                                                                                                                                                                                      | N'exposer que l'API impérative                                                          |
| **Filtrage par emprise via l'index du format**                                            | FlatGeobuf porte son propre index spatial : l'exploiter avec des requêtes partielles évite de télécharger un fichier entier pour en afficher un coin                                                                                                                                                                                                                                                                                                                                                                            | Tout charger puis filtrer côté client                                                   |
| **Plafond d'entités par défaut**                                                          | Un fichier vecteur peut porter des millions d'entités : sans plafond, un profil mal réglé fige l'onglet. Le plafond est une garde, pas une limite de conception                                                                                                                                                                                                                                                                                                                                                                 | Aucun plafond                                                                           |
| **Rafraîchissement opt-in, avec anti-rebond**                                             | Re-chercher à chaque déplacement est coûteux, et souvent inutile pour une couche de référence. Quand c'est demandé, l'anti-rebond évite une rafale de requêtes                                                                                                                                                                                                                                                                                                                                                                  | Rafraîchir toujours, ou jamais                                                          |
| **Remplacement des données en place**                                                     | Retirer puis recréer la couche à chaque rafraîchissement provoquerait un clignotement et perdrait l'ordre des couches                                                                                                                                                                                                                                                                                                                                                                                                           | Recréer la couche                                                                       |
| **Validation d'URL déléguée au core, avec repli local**                                   | Le core porte la politique de sécurité des URL ; la dupliquer la ferait dériver. Le repli couvre le cas où le plugin est chargé sans elle                                                                                                                                                                                                                                                                                                                                                                                       | Une liste blanche locale seule                                                          |
| **Abandon vérifié avant ET pendant**                                                      | Un signal déjà abandonné doit éviter la requête entière ; un abandon en cours doit interrompre l'accumulation. Les deux points sont distincts                                                                                                                                                                                                                                                                                                                                                                                   | Ne vérifier qu'au départ                                                                |
| **Rendu par l'adaptateur, pas par une API de données du core**                            | C'est le chemin réellement vivant en mode MapLibre ; l'autre serait un non-événement silencieux — le pire des deux échecs                                                                                                                                                                                                                                                                                                                                                                                                       | Passer par l'API de données                                                             |
| **La façade a été vidée de sa logique**                                                   | `public-api.ts` portait l'état de rafraîchissement et la construction de couche, ce que le contrat interdit (INV-FACADE)                                                                                                                                                                                                                                                                                                                                                                                                        | Laisser l'implémentation dans la façade                                                 |
| **Aucun bloc `modules.flatgeobuf`**                                                       | La configuration utile est **par couche**, pas globale : deux couches du même profil peuvent avoir des emprises et des plafonds différents                                                                                                                                                                                                                                                                                                                                                                                      | Un bloc de plugin — il ne saurait pas dire _quelle_ couche il configure                 |
| **La couche déclarée se résout contre l'adresse du document, et porte son style** (1.0.6) | Résolue contre `location.origin`, l'adresse d'une couche répondait 404 sous une application servie dans un sous-chemin — même correctif que le sprite du profil. Le bloc `styles` de la couche n'était pas lu : elle se peignait en aplat gris opaque au lieu de ses règles. Le fichier de style par défaut est lu comme le chargeur GeoJSON du cœur le lit (clés à plat et `styleRules`) et passé au dessin sous une clé interne ; un appel impératif garde les défauts de l'adaptateur, et `FgbLayerJsonConfig` ne change pas | Ajouter le style aux options publiques : un appel impératif n'a pas de fichier de style |

---

## Dépendances et frontières

### Conformité au contrat gelé

Vérifié par `scripts/verify-plugin-contract.cjs`, bloquant dans `ci:local` et
`.husky/pre-commit`. Comme [`cog`](CDC_cog.md), le plugin n'a **ni CSS ni écriture de HTML** :
PC-07 et PC-13 ne le concernent pas.

### Le descripteur d'embarquement — `package.json` → `geoleaf`

Contrat posé **après** la rédaction de cette fiche. Tout paquet publié déclare désormais **comment
il s'embarque** : le nom de son bundle, s'il émet des chunks latéraux à recopier, et le drapeau de
variante qui décide dans quels `deploy/*` il part. Les trois clés sont **obligatoires** —
`scripts/lib/discover-plugins.cjs` **jette** si l'une manque ou n'a pas le bon type, et le motif est
écrit sur place : un `includeFlag` oublié qui vaudrait « toujours » par défaut expédierait un plugin
optionnel dans toutes les variantes, un `lazyChunks` oublié qui vaudrait `false` perdrait
silencieusement les chunks d'un plugin découpé. Un défaut implicite y serait donc pire qu'une
erreur. Les valeurs se lisent, elles ne se recopient pas :

```bash
node -p "JSON.stringify(require('./packages/plugins/flatgeobuf/package.json').geoleaf)"
```

### Dépendances

| Dépendance                         | Nature                                                                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@geoleaf/core`                    | **`peerDependency`** (plage dans `package.json`), doublée d'une `devDependency` d'atelier ; chargé **après** le core, à la demande dans l'application livrée |
| Bibliothèque de lecture FlatGeobuf | Importée par son **chemin ESM explicite** — c'est ce qui garde le plugin ESM pur (INV-ESM)                                                                   |
| `@geoleaf/host-runtime`            | Le type `GeoLeafHost`, et `readProfilesBasePath` — la copie des greffons de la règle du core pour la base des profils                                        |

**Aucune dépendance sur MapLibre** : le plugin passe par l'adaptateur du core, dont il ne consomme
qu'une vue **structurelle** locale. PC-10 ne s'applique pas.

### Frontières

- **Une seule lecture de configuration du core, et elle est nécessaire** : `config-loader.ts` →
  `resolveProfileUrl` lit `data.profilesBasePath` par `readProfilesBasePath` de
  `@geoleaf/host-runtime` (espaces et slash final retirés, repli `"profiles"` si le core ne répond
  pas) — la même règle que le core, pour qu'une base distante écrite avec son slash final ne
  produise pas `…//<profil>/…`. Le motif de la lecture n'est pas le confort : le validateur d'URL
  du core **exige une URL absolue**, donc une `data.url` relative au profil doit être racinée AVANT
  d'être soumise à FG-09, faute de quoi elle est refusée. Tout le reste de ce que lit le plugin
  vient de la définition de couche qu'on lui passe.
- **Aucune CSS**, aucune écriture de HTML.

---

## Écarts au CDC source

Le CDC `CDC_plugin-flatgeobuf.md` a été **consommé** en écrivant cette fiche, puis retiré du dossier
de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                              | Ce que dit le dépôt                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Le namespace nommé **`GeoLeaf.FGB`** dans la documentation | **Le nom n'existe nulle part** : deux en-têtes de code le portaient, corrigés dans la passe. Le montage est `FlatGeobuf` |
| Chiffres de volume et de gain recopiés en prose            | Non repris, par la règle 1                                                                                               |
| ✅ L'index R-tree et les requêtes partielles               | **Exacts**, et c'est le cœur du plugin                                                                                   |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : le positionnement du format
(vecteur binaire indexé, lisible par morceaux — l'équivalent vecteur de ce que le COG est au
raster), les cas d'usage, et les alternatives écartées de la table §Décisions.

⚠️ **Retenu aussi, parce que le code ne le disait pas assez fort** : une couche tracée par le greffon
n'apparaît pas dans le gestionnaire de couches. La question a été tranchée pour les couches
déclarées par un profil — le greffon rend ses entités, le core charge — et reste ouverte pour les
fonctions impératives.
