---
type: spec-plugin
title: file-import — la conversion de fichiers géographiques vers GeoJSON
plugin_id: file-import
package: "@geoleaf-plugins/file-import"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 2ad13a26e
date: 31 décembre 2026
---

# file-import — la conversion de fichiers géographiques vers GeoJSON

**Type :** plugin publié · **Paquet :** `@geoleaf-plugins/file-import` ·
**Code :** `packages/plugins/file-import/` · **Vérifié contre :** voir `verifie_contre` en tête — une seconde empreinte vivait ici, que rien ne gardait ; cf. `__tests__/guards/spec-single-stamp.guard.test.ts`.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Version 1.1.7 : TSDoc de `import-api.ts` seulement. Aucun comportement ne change.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** README du paquet remis d'accord avec le code, version en patch ; aucun code ne change. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d).** Commentaires et documentation : aucun comportement ne change. Corrigé ici aussi : l’exemple de convertisseur. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (73f1925dc, 78bfbcff6).** Une colonne de codes à zéro initial reste du texte (FI-06i) ; en-tête de `decode-text.ts`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (ac6c90261).** les colonnes d'attributs d'un CSV sont choisies une fois par fichier. Aucun comportement ne change. Relu : §Fonctionnalités, lignes FI-06d à FI-06h. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fb2b90f74).** `7094e9b23` : séparateur et décimales d'un CSV lus ensemble, encodage reconnu, coordonnées projetées dites, avertissements en codes (FI-06e à FI-06h). `fb2b90f74` : trois phrases raccourcies. Relu : §Fonctionnalités, lignes FI-01 à FI-09. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (b2c46b8ef).** `836f527b0` : chaque dossier KML est lu une fois, son chemin borné à trente-deux niveaux et mille caractères, un dossier sans nom n'en prend plus un ; seule la première entrée `.kml` d'un KMZ est ouverte (FI-05). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (6cb15dcee).** `files[]` écarte `src/__tests__/` : le tarball n'emporte plus les tests, aucun fichier exécuté ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion de main).** `9a94909a1` est une fusion : elle réunit, sans rien y ajouter, les commits des deux branches, chacun déjà couvert par une estampille ci-dessous. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lot mécanique).** `07172654e` : lot mécanique, sans changement de contrat — erreurs lues par `errorMessage`/`errorName` au lieu d'un cast vers `Error`, assertions que le compilateur savait vraies retirées, gardes sur un `Log` toujours présent retirées. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (JSON reçu lu membre par membre).** `bc40286eb` : un TopoJSON qui est `null`, un nombre ou une liste, ou dont `objects` est une liste, est dit invalide. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (lecteurs qui vérifient).** file-import 1.1.4. `169b4d0de` : le convertisseur KML écarte un repère sans géométrie, après l'appariement des repères, et l'avertissement dit combien. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (entrée KMZ plafonnée, file-import 1.1.4).** `73a9feb24` : une entrée `.kml` déflatée de plus de `MAX_COMPRESSED_ENTRY_BYTES` compressés est refusée (FI-06b). Le reste de la fiche, relu, reste vrai.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (licences tierces régénérées).** `895497ace` : le fichier des licences tierces du paquet est régénéré après les montées de dépendances et, pour ce paquet, le témoin de la bombe zip de ses tests ; aucune source modifiée, rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (dépendances à jour).** `ae21ccafa` : montée de version de dépendances, aucune source du paquet modifiée ; rien de ce que la fiche décrit ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (octets hostiles, file-import 1.1.3).** `4bf1a64d9` : texte tiers ramené à du texte et entrées bornées (FI-06c, FI-06d). Le reste de la fiche, relu, reste vrai.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**,
>    ou depuis son `src/`, et à défaut depuis `packages/core/src/`. Un chemin qui commence par
>    `packages/`, `scripts/`, `profiles/`, `docs/`, `apps/` ou `e2e/` est relatif à la **racine du
>    dépôt**. Les cas qui échappent aux deux sont racinés sur place.

> ⚠️ **Ce plugin est le seul des trois premiers à être EXTENSIBLE par un tiers** :
> `registerConverter(ext, converter)` ouvre son registre de formats. C'est la zone d'extension
> libre que le contrat prévoit (§3), exercée pour de vrai.

---

## Périmètre

### Ce que le plugin fait

Il convertit un **fichier déposé par l'utilisateur** — GPX, KML, KMZ, CSV, TSV, TopoJSON — en
GeoJSON, et sait le rendre directement sur la carte. Il accepte aussi des **convertisseurs
supplémentaires** enregistrés par l'intégrateur.

### Ce qu'il ne fait pas

- **Il ne fournit aucune interface.** Ni bouton, ni zone de dépôt, ni sélecteur de fichier :
  l'intégrateur passe un objet fichier obtenu comme il l'entend. C'est ce qui le distingue d'un
  plugin d'interface.
- **Il n'enregistre pas la couche dans le gestionnaire de couches** — même limite que les fonctions
  impératives de [`flatgeobuf`](CDC_flatgeobuf.md) : `importAsLayer()` dessine par l'adaptateur. Pour une
  couche du core, `convert()` puis `GeoLeaf.Layers.create({ id, label, inlineData })`.
- **Il ne lit pas de fichier distant** : il consomme un objet fichier local, jamais une URL.
- **Il ne reprojette pas** et **ne valide pas la topologie** : il convertit ce qu'on lui donne.
- **Il ne lit aucun bloc `modules.file-import`** — voir §Configuration.

---

## Manifeste d'enregistrement

Ce que `src/entry.ts` déclare réellement. **Table gatée** par
`packages/core/__tests__/guards/doc-plugin-manifest.guard.test.ts`.

| Champ        | Valeur                              |
| ------------ | ----------------------------------- |
| `name`       | `file-import`                       |
| `label`      | `FileImport (GPX/KML/CSV/TopoJSON)` |
| `requires`   | `[]`                                |
| `optional`   | `[]`                                |
| `namespace`  | `GeoLeaf.FileImport`                |
| `paquet npm` | `@geoleaf-plugins/file-import`      |

⚠️ **Le `label` énumère quatre formats, le registre en sert six extensions** (`.gpx`, `.kml`,
`.kmz`, `.csv`, `.tsv`, `.topojson`). Ce n'est pas une erreur — le libellé est une étiquette
d'affichage, pas un inventaire — mais un lecteur qui s'y fie sous-estime le périmètre. La liste
vraie se lit par `GeoLeaf.FileImport.getSupportedFormats()`, et c'est **cet** appel qu'il faut
citer, jamais l'étiquette.

### La forme de `entry.ts`

Deux étapes du squelette figé, comme [`cog`](CDC_cog.md) : montage du namespace et
auto-enregistrement. Ni i18n (aucune interface), ni chargeur de couche déclaratif — un fichier
déposé par l'utilisateur ne peut pas être déclaré dans un profil.

⚠️ Son `healthCheck` teste la **véracité** du namespace, là où `cog` et `flatgeobuf` testent son
**type**. Les deux satisfont le contrat (PC-03 exige la présence de la fonction) ; la divergence est
cosmétique, mais elle existe.

---

## Fonctionnalités

| ID     | Fonctionnalité                               | Entrée                                                                                                                                                           | Sortie observable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Code                                                                                    |
| ------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| FI-01  | Conversion vers GeoJSON                      | `convert(file)`                                                                                                                                                  | Une collection d'entités **plus une liste d'avertissements**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `import-api.ts` → `convert`                                                             |
| FI-02  | Détection du format par extension            | Nom de fichier                                                                                                                                                   | Le convertisseur correspondant, ou `null`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `format-detector.ts` → `detectConverter`                                                |
| FI-03  | Format non pris en charge                    | Extension inconnue                                                                                                                                               | Collection **vide** plus un avertissement nommant le fichier — **jamais d'exception**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `import-api.ts` → `convert`                                                             |
| FI-04  | Fichier absent ou sans nom                   | `convert(null)`                                                                                                                                                  | Collection vide plus un avertissement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `import-api.ts` → `convert`                                                             |
| FI-05  | Décompression KMZ                            | Fichier `.kmz`                                                                                                                                                   | Le KML est extrait de l'archive puis converti par le convertisseur inscrit pour `.kml` ; **les avertissements de décompression sont fusionnés** avec ceux de la conversion. Seule la **première** entrée `.kml` est ouverte : les suivantes, jamais lues, ne coûtent rien                                                                                                                                                                                                                                                                                                                                                                                                  | `kmz-extractor.ts` ; `import-api.ts`                                                    |
| FI-06  | KMZ illisible                                | Archive sans KML exploitable                                                                                                                                     | Collection vide plus les avertissements de décompression                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `import-api.ts` → `convert`                                                             |
| FI-06b | **Archive KMZ hors plafond (bombe zip)**     | KMZ dont le décompressé dépasse `MAX_DECOMPRESSED_BYTES`                                                                                                         | Collection vide plus un avertissement nommant le plafond — **jamais d'exception**. Deux lignes de garde, et la seconde existe parce que la première ne prouve rien : le total **déclaré** dans le répertoire central refuse l'inflation, puis le total **réellement inflaté** est resommé, la taille déclarée étant contrôlée par l'attaquant. Une troisième borne le **temps** : une entrée déflatée qui sous-déclare sa taille a sa sortie coupée à la déclaration, mais son flux est parcouru en entier ; seule sa taille **compressée** borne ce parcours, d'où `MAX_COMPRESSED_ENTRY_BYTES` (une entrée stockée, qui s'ouvre à sa propre taille, n'y est pas soumise) | `kmz-extractor.ts` → `extractKmlFromKmz`                                                |
| FI-06c | **Texte tiers ramené à du texte**            | Nom, description, donnée étendue ou lien d'un KML ou d'un GPX porteur de balisage, d'un lien `javascript:` ou d'une clé `__proto__`                              | **Toutes** les propriétés sortent en **texte nu** — celles que la bibliothèque KML écrit seule comprises, parcourues en profondeur, et un balisage écrit en entités compris (balises retirées par une vraie analyse HTML, rejouée tant qu'il reste une ouverture de balise), un lien qui n'est pas `http(s)` est écarté, une donnée étendue ne remplace jamais une propriété que le convertisseur calcule, et les trois noms de prototype sont écartés                                                                                                                                                                                                                     | `third-party-text.ts`                                                                   |
| FI-06d | **Entrée bornée**                            | GPX à très nombreux points, TopoJSON dont les arcs dépassent `MAX_TOPOJSON_VERTICES`, fichier produisant des milliers d'avertissements, coordonnée hors du globe | La conversion **termine** sans pile dépassée ; le TopoJSON hors plafond rend une collection vide et un avertissement ; les avertissements sont plafonnés (`MAX_WARNINGS`), puis une ligne compte les autres ; une coordonnée hors globe est écartée avec avertissement (GPX, CSV) — sauf si elle semble projetée, ce que l'avertissement dit alors (FI-06f). Gardé par `src/__tests__/converters/hostile-input.test.ts`                                                                                                                                                                                                                                                    | `gpx-converter.ts` · `topojson-converter.ts` · `converters/issues.ts` → `boundedIssues` |
| FI-06e | **CSV d'un tableur français**                | Séparateur `;`, `,`, tabulation ou barre ; décimales à point ou à virgule                                                                                        | Le séparateur retenu est celui qui fait apparaître les colonnes géographiques dans l'en-tête. Une coordonnée est lue **entière ou pas du tout** : une ligne où la virgule sépare à la fois les colonnes et les décimales est écartée, dite ambiguë. Gardé par `src/__tests__/converters/csv-separators.test.ts`                                                                                                                                                                                                                                                                                                                                                            | `converters/csv-converter.ts`                                                           |
| FI-06i | **Colonne de codes d'un CSV**                | Une valeur au moins commence par un zéro (`01053`), ou dépasse l'entier exact de JavaScript                                                                      | **Toute** la colonne reste en texte, zéros gardés : une jointure par code INSEE ou postal trouve chaque ligne. Les autres colonnes numériques sont lues en nombres                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| FI-06f | **Coordonnées projetées**                    | CSV dont les deux nombres sont hors des degrés                                                                                                                   | La ligne est écartée, dite projetée, avec la conversion à faire ; rien n'est reprojeté                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `converters/csv-converter.ts`                                                           |
| FI-06g | **Encodage du texte**                        | Fichier en UTF-8, UTF-16 à marque d'ordre, XML à encodage déclaré, ou Windows-1252                                                                               | UTF-8 strict d'abord, puis ce que le fichier déclare, sinon Windows-1252 **avec un avertissement** ; les accents ne deviennent plus U+FFFD. Gardé par `src/__tests__/text-encoding.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `decode-text.ts`                                                                        |
| FI-06h | **Avertissements en codes**                  | `ConvertResult.issues`                                                                                                                                           | Les mêmes avertissements en code et valeurs, pour qu'un hôte les dise dans sa langue ; `warnings` garde les phrases anglaises                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `converters/issues.ts`                                                                  |
| FI-07  | Convertisseurs intégrés                      | `.gpx`, `.kml`, `.kmz`, `.csv`, `.tsv`, `.topojson`                                                                                                              | Six extensions servies par quatre convertisseurs — `.kmz` réutilise celui du KML, `.tsv` celui du CSV                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `format-detector.ts` → registre                                                         |
| FI-08  | Liste des formats servis                     | `getSupportedFormats()`                                                                                                                                          | Les extensions **réellement enregistrées**, extensions ajoutées comprises                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `import-api.ts` → `getSupportedFormats`                                                 |
| FI-09  | **Extension par un tiers**                   | `registerConverter(".geojsonl", monConvertisseur)`                                                                                                               | L'extension est servie comme les autres ; **peut aussi remplacer** un convertisseur intégré — `.kmz` compris : le remplaçant reçoit les octets du fichier (1.1.1 : il n'était jamais appelé). Un convertisseur tiers qui jette ou rejette ne fait pas jeter `convert()`                                                                                                                                                                                                                                                                                                                                                                                                    | `format-detector.ts` → `registerConverter`                                              |
| FI-10  | Extension insensible à la casse              | `.GPX`, `.Kmz`                                                                                                                                                   | Reconnue — l'extension est normalisée à l'enregistrement comme à la détection                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `format-detector.ts`                                                                    |
| FI-11  | Rendu direct sur la carte                    | `importAsLayer(file, options?)`                                                                                                                                  | Source et sous-couches créées par l'adaptateur du core, peintes d'un style par défaut contrasté que `options.style` surcharge (1.1.0) ; rend l'identifiant de couche                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `import-api.ts` → `importAsLayer`                                                       |
| FI-12  | Échecs francs du rendu                       | Aucune entité extraite, ou carte absente                                                                                                                         | Exception explicite — contrairement à `convert()`, qui n'échoue jamais                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `import-api.ts` → `importAsLayer`                                                       |
| FI-13  | Identifiant de couche                        | `layerId` absent                                                                                                                                                 | Identifiant auto-incrémenté                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `import-api.ts`                                                                         |
| FI-14  | Convertisseurs synchrones **ou** asynchrones | Convertisseur rendant une valeur ou une promesse                                                                                                                 | Les deux sont acceptés — le contrat de convertisseur ne l'impose pas                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `import-api.ts` → `convert`                                                             |

⚠️ **Deux régimes d'erreur cohabitent, et c'est délibéré** : `convert()` **ne jette jamais** — il
rend une collection vide et des avertissements, parce qu'un fichier fourni par un utilisateur est
une entrée hostile ordinaire ; `importAsLayer()` **jette**, parce qu'une carte absente ou un fichier
vide est une erreur de programmation de l'intégrateur. Ne pas aligner les deux.

Les tests qui couvrent ces lignes : `packages/plugins/file-import/src/__tests__/`, dont un fichier
par convertisseur (PC-09).

✅ **Et les quatre convertisseurs sont FUZZÉS depuis le 01/09/2026** —
`src/__tests__/converters/fuzz.test.ts` (durcissement B.3). Le générateur est pseudo-aléatoire à
**graine fixe** : toutes les machines convertissent une entrée identique au bit près, ce qui garde
la couverture stable et rend un rouge reproductible. Il éprouve quatre propriétés qu'aucune autre
ligne de cette fiche ne porte : ① `convert()` **ne jette jamais**, y compris sur du bruit Unicode
et des méta-caractères XML/CSV/JSON ; ② la valeur rendue est **toujours** une collection d'entités
bien formée ; ③ la conversion **termine** — le plafond `REDOS_CEILING_MS` garde la terminaison, pas
la performance, et il a valu un rouge distant pour avoir mesuré la machine à sa place ; ④ **aucune
clé venue du fichier n'atteint `Object.prototype`**, alors que les entrées y injectent délibérément
`__proto__` et `constructor`. `cog` et `flatgeobuf` sont hors de ce périmètre : ils délèguent leur
lecture au réseau.

---

## Configuration

**Aucun bloc `modules.file-import`**, et aucune lecture de la configuration du core. Comme
[`cog`](CDC_cog.md), tout passe par les arguments d'appel — ici, l'objet fichier et les options de
couche.

⚠️ **Le schéma de profil ne nomme aucun bloc pour ce plugin.** Il en nommait un jusqu'au
28/09/2026, `modules.fileImport` (casse chameau), décrit « keys validated by the plugin » alors que
rien dans `src/` ne le lisait. `PC-15` (`scripts/verify-plugin-contract.cjs`) refuse désormais qu'un
bloc sans lecteur soit nommé sous `modules`. Une clé écrite sous `modules.file-import` resterait
acceptée par le schéma — un bloc non nommé y est un objet libre — et ignorée par le plugin, sans un
mot. La mesure : `grep -rn 'modules\.' packages/plugins/file-import/src/` (aucune).

Ce plugin va plus loin que l'absence de configuration : sa **variabilité passe par le code**, via le
registre de convertisseurs. C'est la zone d'extension libre du contrat (§3), et c'est une forme de
configurabilité qu'un schéma JSON ne saurait pas exprimer — on n'y déclare pas une fonction de
conversion.

---

## Contrat exposé

### API publique — `GeoLeaf.FileImport`

Montée par `entry.ts`. `public-api.ts` est une **pure ré-exportation** de `import-api.ts`
(INV-FACADE — elle portait auparavant toute la chaîne de conversion).

⚠️ **Mais le namespace n'existe PAS au boot : l'intégration de référence charge ce plugin
PARESSEUSEMENT.** `apps/geoleaf-app/init.js` l'enregistre par
`gl.plugins.registerLazy("file-import", …)` — seul le _résolveur_ est posé avant `boot()` ; le
bundle n'est importé qu'au premier `GeoLeaf.plugins.load("file-import")`, donc **après** `boot()`.
Un intégrateur qui appelle `GeoLeaf.FileImport.convert()` sans avoir chargé le plugin lit
`undefined`, sans erreur et sans trace.

⚠️ **Ce n'était pas le cas quand cette fiche a été écrite** : le plugin portait alors une balise
`<script type="module">` dans `index.html`, et l'en-tête de `e2e/15-file-import.spec.ts` dit
lui-même avoir affirmé « EAGER … no `plugins.load` needed » jusqu'au 07/08/2026. Le témoin est
dans ce spec, qui appelle `plugins.load("file-import")` avant d'exercer l'API. ⚠️ L'en-tête de
`src/entry.ts` prescrit toujours un chargement « BEFORE `GeoLeaf.boot()` » : cette consigne ne
décrit plus l'intégration qui l'éprouve.

| Membre                          | Rend / fait                                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `convert(file)`                 | Collection d'entités + avertissements. **Ne jette jamais** — fichier illisible et convertisseur tiers fautif compris (1.1.1) |
| `importAsLayer(file, options?)` | Convertit **et** rend ; rend l'identifiant de couche. **Jette**                                                              |
| `getSupportedFormats()`         | Les extensions réellement servies                                                                                            |
| `registerConverter(ext, conv)`  | Ajoute ou **remplace** un convertisseur                                                                                      |

Le **contrat de convertisseur** est ré-exporté depuis `entry.ts` — `IFileConverter`,
`ConvertResult`, `GeoJSONFeatureCollection` —, ce qui est ce qui rend l'extension par un tiers
réellement praticable : l'intégrateur type son convertisseur contre l'interface publiée.

### Le namespace est déclaré — mais il ne l'était pas, et cette fiche l'a découvert

`packages/core/src/global.d.ts` déclare `FileImport`, et le type vient du greffon : `src/entry.ts`
ajoute `FileImport: FileImportApi` au registre `GeoLeafPluginApis` que cette déclaration lit. Une
faute de frappe sur le nom du namespace ne compile pas, **et la forme des appels est vérifiée** pour
qui installe le paquet — un membre que l'API n'a pas, un argument de trop. Sans le greffon, le
membre est `unknown`.

⚠️ **Ce n'était pas le cas quand cette fiche a été écrite, et c'est elle qui a levé le défaut.**
L'interface `GeoLeafGlobal` n'a plus de traîne de premier niveau ; **cinq** namespaces
de plugins n'y avaient pas été déclarés — `FileImport`, `Measure`, `Print`, `Editor`, `Ws` —, de
sorte qu'un intégrateur compilant contre les types publiés recevait :

```
GeoLeaf.FileImport.convert(file)   →  TS2339 : la propriété n'existe pas
```

Les deux effets venaient du **même geste** — huit API fantômes documentées tombées d'un
côté, cinq plugins publiés fermés de l'autre. Seul le premier était voulu.

✅ **Soldé le 27/07/2026** : les cinq sont déclarés, le symptôme a été **vérifié
empiriquement avant et après** par une sonde compilée contre `dist/types/` à travers l'exports map
— cinq erreurs, puis zéro —, et une **gate ferme désormais la classe** :
`packages/core/__tests__/guards/plugin-namespace-declared.guard.test.ts` vérifie que tout namespace
monté par un plugin est déclaré côté core.

⚠️ **Pourquoi rien ne l'avait vu, et pourquoi ce n'est pas encore refermé pour autant** : les
plugins écrivent à travers `GeoLeafHost` (`@geoleaf/host-runtime`), qui **porte encore** sa traîne
`[key: string]: unknown` — délibérément, son en-tête annonçant que la précision y croît sprint par
sprint comme dans le core. Les deux contrats ne sont donc **pas au même stade**, et c'est ce
décalage qui a rendu l'écart invisible depuis le plugin. La gate neuve compense pour l'existence de
la clé ; elle ne dit rien de sa forme.

### Événements et i18n

**Aucun** événement émis ou écouté, **aucun** dictionnaire i18n. Les messages du plugin sont des
**avertissements rendus dans la valeur de retour**, pas des libellés d'interface — ce qui est
cohérent avec un plugin sans interface, et laisse l'intégrateur les traduire s'il les affiche.

---

## Décisions de conception

| Décision                                                                 | Pourquoi                                                                                                                                                                                                                                                                                                                                                                                               | Alternative écartée                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| **Aucune interface fournie**                                             | Le dépôt sait déjà déposer des fichiers autrement ; imposer une zone de dépôt figerait une ergonomie dans un plugin de conversion                                                                                                                                                                                                                                                                      | Fournir un bouton et une zone de dépôt                                                               |
| **`convert()` ne jette jamais**                                          | Un fichier déposé par un utilisateur est une entrée hostile ordinaire : mauvais format, contenu tronqué, encodage inattendu. Rendre des avertissements permet d'en afficher plusieurs à la fois                                                                                                                                                                                                        | Lever à la première anomalie — l'utilisateur ne verrait que le premier problème                      |
| **`importAsLayer()` jette**                                              | Une carte absente ou zéro entité n'est pas un problème de fichier, c'est un problème d'appel : le signaler fort est utile au développeur                                                                                                                                                                                                                                                               | Rendre un identifiant vide                                                                           |
| **Un registre d'extensions ouvert**                                      | Les formats géographiques sont innombrables ; en servir quatre et permettre les autres vaut mieux que d'en promettre vingt                                                                                                                                                                                                                                                                             | Une liste fermée                                                                                     |
| **Un remplacement est autorisé**                                         | Un intégrateur peut vouloir son propre lecteur GPX, plus tolérant sur un dialecte donné. L'interdire l'obligerait à contourner le plugin                                                                                                                                                                                                                                                               | Refuser d'écraser une extension intégrée                                                             |
| **Extensions normalisées en minuscules**                                 | Les systèmes de fichiers et les utilisateurs ne s'accordent pas sur la casse ; normaliser aux deux bouts (enregistrement et détection) évite un échec incompréhensible                                                                                                                                                                                                                                 | Comparer tel quel                                                                                    |
| **KMZ traité comme un KML compressé**                                    | C'est exactement ce qu'il est. Réutiliser le convertisseur KML évite un second lecteur à maintenir                                                                                                                                                                                                                                                                                                     | Un convertisseur KMZ à part                                                                          |
| **Avertissements de décompression FUSIONNÉS** avec ceux de la conversion | Sinon un KMZ dont l'archive pose problème **et** dont le KML est imparfait ne rapporterait que la moitié des symptômes                                                                                                                                                                                                                                                                                 | Ne garder que les derniers                                                                           |
| **Convertisseurs synchrones ou asynchrones**                             | Un lecteur de texte n'a pas besoin d'être asynchrone ; un lecteur qui décompresse ou appelle un service en a besoin. Imposer l'un des deux exclurait la moitié des cas                                                                                                                                                                                                                                 | N'accepter que des promesses                                                                         |
| **Rendu par l'adaptateur du core**                                       | Même choix que `flatgeobuf` : c'est le chemin vivant en mode MapLibre                                                                                                                                                                                                                                                                                                                                  | Une API de données du core, inopérante dans ce mode                                                  |
| **La façade a été vidée de sa logique**                                  | `public-api.ts` portait toute la chaîne de conversion, ce que le contrat interdit (INV-FACADE)                                                                                                                                                                                                                                                                                                         | Laisser l'implémentation dans la façade                                                              |
| **Une couche importée se voit, et son style se règle** (1.1.0)           | Sans style, l'adaptateur appliquait son propre défaut — `#cccccc`, 5 px, sans contour —, presque invisible sur un fond clair : on importait un fichier et on ne voyait rien. `importAsLayer` peint désormais un aplat orangé contourné, lisible sur fond clair comme sombre, et `ImportLayerOptions.style` (membre public neuf, mineure) prend les clés de style à plat du cœur, fusionnées par-dessus | Laisser le défaut de l'adaptateur et documenter : il est pensé pour une couche qui déclare son style |

---

## Dépendances et frontières

### Conformité au contrat gelé

Vérifié par `scripts/verify-plugin-contract.cjs`, bloquant dans `ci:local` et `.husky/pre-commit`.
Comme les deux autres plugins de ce lot, il n'a **ni CSS ni écriture de HTML** : PC-07 et PC-13 ne
le concernent pas. PC-08 (taille de fichier) est le seul contrôle qui le serre un peu : son
convertisseur GPX est le plus gros fichier du paquet.

### Dépendances

| Dépendance                      | Nature                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@geoleaf/core`                 | Dépendance pair (`peerDependencies`) ; chargé **après** le core — et, dans l'intégration de référence, à la demande, donc **après** `boot()` (voir l'API publique)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `@geoleaf/host-runtime`         | Le type `GeoLeafHost`, et trois fonctions inlinées dans le bundle : `parseXmlDocument`, `stripMarkup`, `errorMessage`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Quatre lecteurs de format tiers | Les seules dépendances de production porteuses de code, **empaquetées** dans le bundle du plugin : analyse KML (`@tmcw/togeojson`), décompression ZIP du KMZ (`fflate`), analyse CSV/TSV (`papaparse`), conversion TopoJSON (`topojson-client`). Le GPX n'en a aucune — il passe par `GeoLeaf.Security.parseXml` du cœur (`DOMParser` sous sa policy Trusted Types, via `parseXmlDocument` de host-runtime — 1.1.2 ; le `DOMParser` du navigateur sur un cœur plus ancien), comme le document KML avant `@tmcw/togeojson`. (`@types/geojson` figure aussi en `dependencies`, mais ne porte que des types.) Les bornes se lisent dans le `package.json` du paquet |

**Aucune dépendance sur MapLibre** : la carte est atteinte par l'adaptateur du core, dont une vue
**structurelle** locale est déclarée. PC-10 ne s'applique pas.

### Frontières

- **Aucune lecture de configuration du core.**
- **Aucun couplage à un autre plugin** — `requires` et `optional` vides, et vrai au sens fort.
- ⚠️ **Un couplage de fait avec la capacité [`route`](../capacites/route.md)** : la fiche de `route`
  note que la lecture des fichiers GPX / KML **est déléguée à ce plugin** — c'est même l'argument qui
  a fait de `route` une capacité de surcouche plutôt qu'un plugin. La relation est **documentaire,
  pas de code** : aucun des deux ne référence l'autre, et c'est ce qui la rend fragile à suivre.
- **Aucune CSS**, aucune écriture de HTML.

---

## Écarts au CDC source

Le CDC `CDC_plugin-file-import.md` a été **consommé** en écrivant cette fiche, puis retiré du
dossier de tri — trace au §Journal des décisions de
la refonte documentaire V3.

| Énoncé du CDC                                | Ce que dit le dépôt                                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Formats annoncés par le libellé du manifeste | Le registre sert **six extensions** pour quatre convertisseurs : `.kmz` passe par le KML, `.tsv` par le CSV |
| Chiffres de volume recopiés en prose         | Non repris, par la règle 1                                                                                  |
| ✅ Le point d'extension `registerConverter`  | **Exact**, et c'est la particularité du plugin — la seule zone d'extension libre exercée dans ce lot        |

Ce qui a été **retenu** du CDC et ne se lit pas dans le code : les cas d'usage (import d'une trace
GPS, d'un export KML issu d'un outil bureautique, d'un tableau de points en CSV), et les
alternatives écartées de la table §Décisions.
