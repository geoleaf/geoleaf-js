---
type: spec-lib
title: profile-bundle — l'assemblage du bundle d'un profil, partagé par le déploiement et le studio
lib_id: profile-bundle
package: "@geoleaf/profile-bundle"
statut: gelé — se met à jour en même temps que le code qu'il décrit
verifie_contre: 294409235
date: 28 décembre 2026
---

# profile-bundle — l'assemblage du bundle d'un profil, partagé par le déploiement et le studio

**Type :** bibliothèque partagée **interne** · **Paquet :** `@geoleaf/profile-bundle` ·
**Code :** `packages/libs/profile-bundle/` · **Vérifié contre :** voir `verifie_contre` en tête.

> ⚠️ **Ce que l'estampille du 28/12/2026 couvre (core 4.0.0).** `c1c3213f0` et `294409235` (tests) : le bundle porte le fichier de menu, sous la clé `menu`. Un profil qui n'en déclare pas donne le même document qu'avant. Relu et inchangé : le reste.

> **Trois règles, héritées de [`CDC_kernel.md`](../CDC_kernel.md).**
>
> 1. **Aucun chiffre mesurable n'est recopié ici** — la commande qui l'imprime est citée à sa place.
> 2. **Aucune duplication d'un généré** — l'inventaire par fichier est dans
>    [`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), générée et gatée.
> 3. **Un chemin cité sans racine se lit depuis le répertoire annoncé par « Code : » ci-dessus**, ou
>    depuis son `src/`. Un chemin qui commence par `packages/`, `scripts/`, `profiles/`, `docs/`,
>    `apps/` ou `e2e/` est relatif à la **racine du dépôt**.

## Rôle

Un profil modulaire répartit sa configuration sur une douzaine de fichiers JSON : les fichiers
déclarés par `Files.*`, la configuration de chaque couche, ses documents de style. Le **bundle** les
réunit en un seul document, que le chargeur du cœur lit en une requête au lieu de la cascade
(`packages/core/src/kernel/config/profile-loader.ts`).

Ce paquet porte **l'assemblage, et lui seul**. Il est pur : on lui donne un lecteur, il ne touche ni
système de fichiers, ni réseau, ni DOM. Son appelant, `scripts/lib/bundle-profiles.cjs`, lit avec
`fs` sous le dossier du profil déployé, écrit le bundle à côté de `profile.json` et y pose
`bundleFile`.

Il existe pour être partagé : le studio compile le bundle d'un brouillon dans le navigateur, et un
seul assemblage garantit qu'un profil compilé là et le même profil compilé au déploiement sont le
même document, à sources égales.

## API — `src/index.ts`

| Export              | Rôle                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------ |
| `assembleBundle`    | `(profile, profileId, read)` → le bundle, ou `null` si le profil n'est pas modulaire |
| `isModularProfile`  | un objet `Files`, ou une `version` à partir de 1.2 — le test du chargeur du cœur     |
| `BUNDLE_VERSION`    | la version de format, que le chargeur compare à la lecture (avertissement seulement) |
| `BUNDLE_FILENAME`   | le nom que le déploiement donne au bundle                                            |
| `ProfileFileReader` | `(cheminRelatif) => JSON \| null \| undefined` — le lecteur injecté                  |
| `ProfileBundle`     | la forme du bundle                                                                   |

## Ce que le bundle contient

Dans cet ordre de clés, chacune posée seulement si sa source a été lue :

1. `_bundleVersion`, `_profileId` ;
2. `themes`, `basemaps`, `ui`, `menu`, `features`, `mapping` — les fichiers de `Files.*` ;
3. `modules` — `{ id: config }` depuis `Files.modules` ;
4. `layersFile` — le fichier des couches tel que lu ;
5. `layerConfigs` — `{ id: config }` pour les couches qui ont un `configFile` ;
6. `layerStyleDocuments` — `{ id: { styleId: document } }`, couches statiques **et** instances de
   gabarit (qui n'ont pas de `configFile` et héritent du bloc `styles` de leur gabarit).

Le bundle ne contient **jamais** `profile.json` (le cœur le reçoit à part), ni les données
(GeoJSON, FlatGeobuf), ni les icônes.

## Ce qui ne se devine pas

- **Le déterminisme est construit, pas vérifié.** L'ordre des clés est fixé, et les deux niveaux de
  `layerStyleDocuments` sont triés : les mêmes sources donnent les mêmes octets sur toute machine
  (`JSON.stringify(bundle, null, 2)` chez l'appelant). `scripts/check-build-determinism.cjs
--deploy` compare deux builds d'une même machine et ne verrait pas un ordre qui change d'une
  machine à l'autre.
- **Une clé lue du profil ne devient jamais une propriété par `x[k] = …`.** Identifiants de module,
  de couche et de style sont rassemblés dans des `Map` puis rendus par `Object.fromEntries`, qui
  ne déclenche pas le setter `__proto__` ; `__proto__`, `constructor` et `prototype` sont écartés
  au passage. Gardé par `scripts/check-dynamic-key-writes.cjs`, qui ne lisait pas le compilateur
  tant qu'il était un script `.cjs`.
- **Un fichier déclaré mais illisible est omis sans bruit.** C'est le chargeur du cœur qui nomme
  l'écart quand il consomme le bundle (« declared, but absent from the profile bundle »).
- **Le chemin passe tel que le profil l'écrit**, non normalisé : `./` ou un `/` doublé atteignent le
  lecteur, dont la résolution décide (`path.join` côté déploiement).
- **`layerStyleDocuments`, jamais `layerStyles`** : le sous-système hors ligne du cœur emploie déjà
  ce nom pour le style **choisi** d'une couche
  (`packages/core/src/capabilities/offline/cache/storage.ts`).
- **Le déploiement réécrit avant d'assembler** : il retire les modules qu'une variante n'embarque
  pas et réécrit `spriteUrl` de `taxonomy.json` (`scripts/build-deploy.cjs`). Un bundle du studio,
  lui, n'est filtré par aucune variante : il porte les modules que le profil déclare.
- **Chargement depuis un script CommonJS** : `scripts/build-deploy.cjs` charge ce module ESM par
  `import()` dynamique avant de démarrer, depuis son `dist/` — le premier temps du déployé
  (`npx turbo run build`) le bâtit — et le passe à `bundleProfile`, qui reste synchrone.

## Tests

`src/__tests__/assemble.test.ts` : une règle par cas sur des profils en mémoire, puis chaque profil
de démonstration de `profiles/` lu depuis le disque — toute instance de gabarit et toute couche
stylée y reçoivent leurs documents de style. Environnement `node`.
