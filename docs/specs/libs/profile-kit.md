---
type: spec-lib
title: profile-kit — la boîte à outils de profils, partagée par leurs éditeurs
lib_id: profile-kit
package: "@geoleaf/profile-kit"
statut: stable — se met à jour en même temps que le code qu'il décrit
verifie_contre: e9183bc24
date: 1er janvier 2027
---

# profile-kit — la boîte à outils de profils, partagée par leurs éditeurs

**Type :** bibliothèque partagée **interne** · **Paquet :** `@geoleaf/profile-kit` ·
**Code :** `packages/libs/profile-kit/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (e9183bc24).** Un profil déployé relu perd `searchIndexFile` comme `bundleFile`, et `search-index.json` est un fichier dérivé, jamais une source ; descripteur régénéré. Le reste est inchangé.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (8ac30354f).** Descripteur régénéré : clé `modules.table.exportHeaders`, action `open` d'une étape de visite. Relu : la fiche n'énumère pas les clés.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (145971769).** Descripteur régénéré : `modules.guided-tour.steps` n'annonce pas de défaut. Aucun code ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (0cfee5603).** Descripteur régénéré : `modules.guided-tour.steps`. Aucun code ne change.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (77c208441).** Descripteur et fonctions du menu régénérés : réglage et fonction de `guided-tour`. Le code de la lib ne change pas.

> ⚠️ **Ce que l'estampille du 01/01/2027 couvre (08dfcbb0b).** `fieldSuggestions()` propose aussi les actions des greffons au bouton d'une fiche. Aucun contrat ne change. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (2ad13a26e).** Descripteur régénéré : clés dépréciées, `widget: "color"`, `clientId` de `routing` et d'`isochrone`. Le code de la lib ne change pas.

> ⚠️ **Ce que l'estampille du 31/12/2026 couvre (631d1fad4).** Descripteur régénéré : moteurs `ign` et `brouter` dans la description de `provider`. Relu : rien d'autre ne change. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (e2983f2a6).** Descripteur régénéré depuis l'inventaire corrigé : seuls des textes d'aide, un défaut et un état de clé changent. Fiche relue contre le code le même jour.

> ⚠️ **Ce que l'estampille du 30/12/2026 couvre (7a673be9f).** Le fichier de données d'une couche se trouve par une seule règle, `declaredDataPath` : un `data.directory` qui commence par `../` se lit depuis le dossier du profil, comme dans le core. Relu : le contrôle des couches.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (seconde série de retours).** `a3bcf1dde` : descripteur et catalogue régénérés sans la fonction d'ajout de point de l'éditeur. Aucun contrat ne change.

> ⚠️ **Ce que l'estampille du 29/12/2026 couvre (44440c43d).** `2af5a8dca` : catalogue des fonctions régénéré, le studio y est rangé dans Partager. Le menu de départ a une place `main` et des onglets sans nom ; `checkMenu` compte cette place. Relu : le menu.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : `menu.ts` porte le fichier de menu (§API) et `checkMenu` le contrôle (§Ce qui ne se devine pas) ; la sortie d'un profil emporte `menu.json`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (880749176).** Le descripteur connaît `ui.openPanel`, `ui.dockPanel` et `modules.table.docked`, rien d'autre ne change.

> ⚠️ **Ce que l'estampille du 27/12/2026 couvre (8e89b1d79).** Le descripteur connaît `modules.timeline.showNow`, rien d'autre ne change.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**, ou
>    depuis son `src/`. Un chemin qui commence par `packages/`, `scripts/`, `profiles/`, `docs/`,
>    `apps/` ou `e2e/` est relatif à la **racine du dépôt**.

## Rôle

Ce paquet est ce qu'un éditeur de profil fait au profil : le brouillon et les commandes qui le
changent, le descripteur de paramètres, la validation, l'écriture, la compilation du bundle et
l'export. Il est sorti du studio (fiche [du studio](../plugins/CDC_studio.md)) pour qu'un autre
outil qui écrit un profil le juge, le compile et le range par les mêmes règles.

Il est **pur** : on lui passe la lecture et l'écriture. Il ne touche ni système de fichiers, ni
réseau, ni DOM, et tourne tel quel sous Node et dans un navigateur. Le bloc ESLint « Studio and
profile kit — the domain imports nothing » de `eslint.config.mjs` refuse dans ses sources un
import du cœur, de host-runtime ou du moteur, et la lecture d'un global du navigateur ; seule
`@geoleaf/profile-bundle`, pure elle aussi, lui est permise.

## API — `src/index.ts`

Le baril ré-exporte chaque module ; le détail de chaque export est dans son TSDoc.

| Famille     | Modules                                                                                                               | Exports représentatifs                                                  |
| ----------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Brouillon   | `json.ts`, `json-pointer.ts`, `paths.ts`, `draft.ts`, `materialize.ts`                                                | `createEmptyDraft`, `materialize`, `sanitizeJson`, `sanitizeParsed`     |
| Commandes   | `commands/*.ts`, `session.ts`, `snapshot.ts`                                                                          | `addLayer`, `setValue`, `execute`, `undo`, `toSnapshot`                 |
| Couches     | `layer-files.ts`, `source.ts`, `draw-rank.ts`, `style-rules.ts`, `layer-clustering.ts`, `start-view.ts`, `basemap.ts` | `registerLayer`, `sourceKindOf`, `categorizedRules`                     |
| Données     | `assets.ts`, `inspect.ts`, `flatgeobuf-head.ts`, `field-hints.ts`, `url-policy.ts`                                    | `readAsset`, `summarize`, `checkUrl`, `carriesKey`, `maskUrl`           |
| Descripteur | `descriptor.ts`                                                                                                       | `loadDescriptor`, `entryFor`, `defaultsOf`                              |
| Validation  | `validate.ts`, `schema-findings.ts`, `checks.ts`                                                                      | `validate`, `loadValidators`, `schemaFindings`                          |
| Sortie      | `profile-out.ts`, `compile.ts`, `export.ts`, `readme.ts`                                                              | `writeOut`, `compileProfile`, `archiveFiles`                            |
| Ouverture   | `profile-tree.ts`, `open-draft.ts`                                                                                    | `profileFileKind`, `isTooCostlyToRead`, `sortEntries`, `draftFromFiles` |
| Menu        | `menu.ts`                                                                                                             | `loadMenuFunctions`, `startMenu`, `setMenu`                             |

Les constats et les refus sont des **clés de traduction** (`studio.check.*`, `studio.url.*`,
`studio.cmd.*`…), jamais des phrases : le dictionnaire de l'éditeur les rend en mots.

## Ce qui ne se devine pas

- **Les fonctions d'un menu sont lues, pas listées à la main.** `src/generated/menu-functions.json` sort des
  déclarations des modules, par `npm run gen:menu-functions` : nom, place par défaut (un onglet, `main` à côté d'eux, `bottom` ou `settings`), paquet, et quand la fonction
  se montre. `startMenu` en écrit le menu qu'une carte affiche sans fichier, ses onglets sans nom : le core les nomme. Le core écarte une seconde place
  sans rien dire : `checkMenu` (`src/checks.ts`) en fait un avertissement, comme d'un identifiant d'onglet en double et
  d'un onglet de départ absent.

- **Le greffon d'une carte datée se déduit du bloc `time`** : `pluginsRequiredBy` le demande pour une
  couche, `pluginsRequiredByBasemaps` pour un fond, et l'export l'emporte (`src/export.ts`). Le nom que
  `time.as` donne à la valeur de la date est admis par les styles, bien qu'aucune entité ne le porte.
- **Une donnée projetée est une erreur, pas un avertissement.** La carte ne lit que des degrés : une
  couche en Lambert-93 donnait un profil dit valide qui ne démarrait pas. `checkExtents`
  (`src/checks.ts`) contrôle l'emprise de chaque donnée embarquée et le `crs` qu'elle nomme, et rend
  `studio.check.projected` sur la couche ; l'emprise d'un FlatGeobuf est lue dans son en-tête
  (`src/flatgeobuf-head.ts`), quand il en porte une. Rien n'est reprojeté. Une source distante, que
  la validation ne lit pas, n'est pas jugée.
- **Une couche neuve se range selon sa géométrie.** `src/draw-rank.ts` : images, surfaces, lignes,
  points, la dernière au-dessus de sa famille. Un `zIndex` déjà écrit n'est jamais remplacé.
- **Une aide du descripteur est en français ou n'existe pas.** Une clé décrite par le seul schéma, en
  anglais, prend son texte dans la table `help` de `src/editorial.json` ; sans lui, le générateur
  s'arrête. Une liste aux valeurs fermées les porte (`choices`).
- **Le dessin d'un cluster est une copie gardée.** `layer-clustering.ts` porte le style par défaut du cœur
  et sa résolution (couche sur profil, clé par clé) : le cœur ne publie ni l'un ni l'autre, et le kit
  n'en importe rien. `layer-clustering.parity.test.ts` joue les deux sur les mêmes cas. Les contrôles sont
  des avertissements : paliers mal ordonnés, que la carte ignorerait, et nombre sous 4,5:1 sur un
  disque, posé sur le fichier dont le bloc en est la cause.

- **Les validateurs sont compilés au build, jamais à l'exécution.** `tools/validators.mjs`, exporté
  sous `@geoleaf/profile-kit/tools/validators`, est un plugin Rollup et Vite qui compile les
  schémas de `profiles/schemas/` avec AJV dans le module `virtual:profile-kit-validators`. Un
  consommateur qui inline la lib ajoute ce plugin à sa configuration de build **et** de test ; le
  studio et `@geoleaf/mcp` le font. Les descriptions des schémas en sont retirées : elles ne jugent rien, et AJV embarque un
  schéma entier dès qu'une erreur en nomme une partie. `validate.ts` charge ce module par `import()`, au premier appel.
- **Le descripteur est généré.** `src/generated/descriptor.json` sort de
  `scripts/gen-studio-descriptor.cjs`, qui fusionne l'inventaire de configuration, les schémas, le
  `configSchema` des capacités, les défauts des plugins et la table éditoriale `src/editorial.json`.
  `npm run gen:studio-descriptor:check` et `npm run verify:config-coverage` le tiennent égal à ses
  sources. Le script garde son nom : il décrit ce que le studio présente.
- **Le turbo de la lib porte les schémas.** `turbo.json` déclare `profiles/schemas/**` et
  `tools/**` en entrées de `@geoleaf/profile-kit#build` : sans elles, une retouche de schéma
  laisserait les validateurs d'avant en cache. Le studio en hérite par `^build`.
- **Inlinée depuis ses sources.** Le studio la nomme dans `fromSource` de `pluginStack`
  (`packages/build-config/rollup.mjs`) : le nom nu pointe sur `src/index.ts`, et les morceaux
  chargés à la demande — validateurs, descripteur — restent des morceaux du studio. Le `dist/` de
  la lib ne sert qu'aux types contre lesquels les tests se compilent.
- **Un nom lu dans un fichier est une donnée tierce.** Un identifiant ou un chemin de profil
  (`isIdentifier`, `isSafeProfilePath`) refuse aussi un nom de périphérique Windows, seul ou suivi
  d'une extension (`con`, `NUL.json`, `com1.geojson`, `CONIN$`) : Windows ouvrirait le périphérique
  au lieu du fichier. Un chemin refuse aussi le deux-points et un segment fini par un point ou une
  espace : Windows lirait un autre nom (`a.json.` est `a.json`, `a.json:x` un flux du fichier). Le `detail` d'un constat de validation (une clé, une adresse) est rendu sans
  caractère de contrôle ni invisible et coupé à `MAX_DETAIL` points de code ; le pointeur reste entier,
  c'est lui qui mène l'éditeur à la clé.
- **Une copie délibérée.** `json.ts` porte une copie de `isUnsafeKey` du cœur, qui ne la publie
  pas ; `src/__tests__/json.parity.test.ts` rougit au premier nom sur lequel elles divergent.

## Tests

`src/__tests__/` : le brouillon, les commandes, l'ouverture, l'inspecteur, les adresses, la
validation contre les schémas compilés et l'export, sous Node. Seuils de couverture dans
`vitest.config.ts`, posés à la première mesure ; mesure : `npm run test:coverage` dans le paquet.
Les suites du studio exercent encore la lib à travers l'interface, mais comptent pour le studio.
