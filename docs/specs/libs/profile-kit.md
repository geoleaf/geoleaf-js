---
type: spec-lib
title: profile-kit — la boîte à outils de profils, partagée par leurs éditeurs
lib_id: profile-kit
package: "@geoleaf/profile-kit"
statut: stable — se met à jour en même temps que le code qu'il décrit
verifie_contre: cdcb4faad
date: 25 décembre 2026
---

# profile-kit — la boîte à outils de profils, partagée par leurs éditeurs

**Type :** bibliothèque partagée **interne** · **Paquet :** `@geoleaf/profile-kit` ·
**Code :** `packages/libs/profile-kit/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 25/12/2026 couvre (449506409, cff12675d, cdcb4faad).** Commentaires et documentation : aucun comportement ne change. Le descripteur ne dit plus sans lecteur les réglages d'impression et de mesure qui en ont un. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (29799978d).** Fusion : le descripteur admet `basemap` dans `modules.permalink.fields`. Aucun export ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (1a7483fd3).** `defaultRank` reçoit la source d'une couche, sa donnée et ce qu'elle dessine en un objet ; le résumé relu nomme les membres qu'il vérifie. Aucun comportement ne change. Relu : le rang d'une couche neuve et la donnée projetée. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (9121f4b54, 065a4a741).** Le descripteur généré admet `basemap` dans `modules.permalink.fields`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (3cc1b1258).** Fusion de deux branches : le descripteur réunit `modules.print.availableDpi` sans effet et `modules.measure.decimals`. Aucun export ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (15256ba78, aa562ff72).** `aa562ff72` : le descripteur dit `modules.print.availableDpi` sans effet. `15256ba78` : emprise et `crs` des données contrôlés, rang de dessin d'une couche neuve, aides en français et valeurs fermées du descripteur. Relu : §API et les trois premiers points de §Ce qui ne se devine pas. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (4b09dd9e1).** Descripteur régénéré : la description de `modules.measure.decimals` dit que son absence laisse la précision suivre la grandeur. Aucun export ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (`28708198d`, noms de clés).** `map-key`, `user-key` et `sas` entrent dans la liste ; un nom qui finit par `token`, `signature`, `credential` ou `apikey` est une clé, un jeton de pagination non ; la clé que NASA FIRMS place dans le chemin est vue et masquée ; `checkUrl` nomme aussi celles d'un fragment. `e2348cf11` : le journal du core expurge à son tour `sas`, `mapkey`, `userkey` et la clé de FIRMS ; `key-names.parity.test.ts` n'a plus d'exception. Relu : la famille Données. Non relu : le reste.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (dc1f67c0a).** Le nom de ce qui porte une clé a sa fonction (`keyHolders`) ; aucun export ne change. Relu : la famille Données.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (clé dans le chemin, formes publiées).** `b9eba1f14` : `hasKeyParam` devient `carriesKey`, qui voit aussi une clé dans le chemin (le segment qui suit un nom de clé, s'il a l'air tiré au sort) et les formes publiées des clés (JWT, Mapbox, Google, AWS, ArcGIS) ; `checkUrl` les nomme, `maskUrl` les masque. Aucune adresse des profils livrés ni du guide n'est prise pour une clé (`key-shapes.test.ts`). Relu : la famille Données. Non relu : le reste, que ce commit ne touche pas.

> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (en-tête de `profile-tree.ts`).** `a56f65e00` : aucun code ne change ; l'en-tête du module dit que le tri juge un chemin, pas un contenu, et qu'aucun fichier qu'un serveur exécuterait ne passe. Relu et inchangé : le reste.
>
> ⚠️ **Ce que l'estampille du 24/12/2026 couvre (fusion des couloirs).** `4e5aa9158` est la fusion de deux branches : elle réunit, sans rien y ajouter, la liste de noms de clés de `url-policy.ts` décrite à `1a7bc4f51` et `02c2b27c6`, et l'état décrit à `2c0129097`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (liste de noms de clés).** `1a7bc4f51` : `url-policy.ts` tient les noms de paramètres porteurs d'une clé en une liste, chaque nom valant ses graphies (`api-key`, `api_key`, `apikey`) ; `session-id` et `credential(s)` y entrent ; `key-names.parity.test.ts` exige que le journal du core expurge chacun. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 23/12/2026 couvre (clés dans une adresse).** `02c2b27c6` : `url-policy.ts` tient une seule liste de noms de paramètres porteurs d'une clé, élargie (clé d'abonnement, identifiant d'application, jeton signé…), lue aussi dans un fragment écrit comme une requête ; `maskUrl` masque le fragment ; `hasUserInfo` dit si une adresse porte un nom d'utilisateur ou un mot de passe. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (descripteur).** `3eac37c7b` collatérale : le descripteur embarqué décrit `colorMap` d'une couche `plugin: "cog"` ; aucune commande ne change.

> ⚠️ **Ce que l'estampille du 22/12/2026 couvre (descripteur).** `8040e31c1` collatérale : le descripteur embarqué décrit `proportional.radiusByZoom` d'un style ; aucune commande ne change.

> ⚠️ **Ce que l'estampille du 21/12/2026 couvre (descripteur).** `96b18f4c9` collatérale : le descripteur embarqué décrit `listed` et `listOrder` de `profile.json`, et redit que le sélecteur ne dessine pas `icon` ; aucune commande ne change. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre (descripteur).** `c59ceddb2` collatérale : le descripteur embarqué décrit les sous-clés de `modules.elevation-profile.dem` ; aucune commande ne change.

> ⚠️ **Ce que l'estampille du 20/12/2026 couvre.** Le descripteur seul, régénéré sur `demAttribution` (`c58a3ce9d`) et sur le bloc `modules.elevation-profile` (`b15c50519`). Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (fusion de `main`, core 3.30.0).** `8b496b559` réunit le style des clusters (`714389d57`, `c8e2e0cef`) et le descripteur de la branche, qui porte aussi `modules.routing.modes` et `maxHikingDifficulty`. Relu et inchangé : le reste.

> ⚠️ **Ce que l'estampille du 19/12/2026 couvre (clusters).** `714389d57` : `layer-clustering.ts`, regroupement et dessin résolus pour l'aperçu, deux avertissements à la validation ; descripteur régénéré sur les clés `clustering.style.*` et `modules.cluster.style.*`. Le reste n'a pas été re-mesuré. `c8e2e0cef` ne fait que renommer un module, sans changer de comportement.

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

| Famille     | Modules                                                                                                               | Exports représentatifs                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Brouillon   | `json.ts`, `json-pointer.ts`, `paths.ts`, `draft.ts`, `materialize.ts`                                                | `createEmptyDraft`, `materialize`, `sanitizeJson`             |
| Commandes   | `commands/*.ts`, `session.ts`, `snapshot.ts`                                                                          | `addLayer`, `setValue`, `execute`, `undo`, `toSnapshot`       |
| Couches     | `layer-files.ts`, `source.ts`, `draw-rank.ts`, `style-rules.ts`, `layer-clustering.ts`, `start-view.ts`, `basemap.ts` | `registerLayer`, `sourceKindOf`, `categorizedRules`           |
| Données     | `assets.ts`, `inspect.ts`, `flatgeobuf-head.ts`, `field-hints.ts`, `url-policy.ts`                                    | `readAsset`, `summarize`, `checkUrl`, `carriesKey`, `maskUrl` |
| Descripteur | `descriptor.ts`                                                                                                       | `loadDescriptor`, `entryFor`, `defaultsOf`                    |
| Validation  | `validate.ts`, `schema-findings.ts`, `checks.ts`                                                                      | `validate`, `loadValidators`, `schemaFindings`                |
| Sortie      | `profile-out.ts`, `compile.ts`, `export.ts`, `readme.ts`                                                              | `writeOut`, `compileProfile`, `archiveFiles`                  |
| Ouverture   | `profile-tree.ts`, `open-draft.ts`                                                                                    | `profileFileKind`, `sortEntries`, `draftFromFiles`            |

Les constats et les refus sont des **clés de traduction** (`studio.check.*`, `studio.url.*`,
`studio.cmd.*`…), jamais des phrases : le dictionnaire de l'éditeur les rend en mots.

## Ce qui ne se devine pas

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
  studio le fait. `validate.ts` charge ce module par `import()`, au premier appel.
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
