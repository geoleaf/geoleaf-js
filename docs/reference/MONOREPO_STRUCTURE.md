# GeoLeaf-Js — Structure du monorepo

**Rôles des répertoires** et conventions. Pour le workflow quotidien et la release, voir [MONOREPO_WORKFLOW.md](MONOREPO_WORKFLOW.md). Pour l’arborescence détaillée, voir [ARBORESCENCE_QUALIFIEE.md](ARBORESCENCE_QUALIFIEE.md).

---

## Vue d’ensemble

| Répertoire        | Rôle principal                                                                       |
| ----------------- | ------------------------------------------------------------------------------------ |
| **apps/**         | L’application déployable (`apps/geoleaf-app/`), privée, jamais publiée sur npm       |
| **packages/**     | Le core, les plugins, les bibliothèques, le serveur MCP et la configuration de build |
| **deploy/**       | Les variantes de l’application prêtes à servir, générées par `npm run build:deploy`  |
| **docs/**         | Spécifications, références, guides de développement et présentation                  |
| **e2e/**          | Les tests Playwright                                                                 |
| **integrations/** | L’extension Claude et ses skills                                                     |
| **profiles/**     | Les profils de démonstration et les schémas JSON, source unique                      |
| **scripts/**      | Build, déploiement, contrôles, publication                                           |

---

## packages/

| Paquet                           | Rôle                                                                          | npm    |
| -------------------------------- | ----------------------------------------------------------------------------- | ------ |
| **packages/core**                | `@geoleaf/core`, la bibliothèque                                              | publié |
| **packages/mcp**                 | `@geoleaf/mcp`, le serveur MCP qui écrit et valide un profil                  | publié |
| **packages/plugins/\***          | Les plugins `@geoleaf-plugins/*`                                              | publié |
| **packages/libs/field-renderer** | `@geoleaf/field-renderer`, l’affichage et la saisie des champs                | publié |
| **packages/libs/host-runtime**   | Accès typé à l’espace `GeoLeaf`, partagé par les plugins                      | privé  |
| **packages/libs/profile-kit**    | La logique d’édition d’un profil, partagée par `studio` et `mcp`              | privé  |
| **packages/libs/profile-bundle** | L’assemblage du bundle d’un profil                                            | privé  |
| **packages/build-config**        | La configuration de build partagée                                            | privé  |
| **packages/\_plugin-template**   | Le modèle d’un plugin neuf (`scripts/create-plugin.cjs`), hors des workspaces | privé  |

Les plugins :

| Plugin              | Rôle                                                                               |
| ------------------- | ---------------------------------------------------------------------------------- |
| `cog`               | Images Cloud Optimized GeoTIFF                                                     |
| `connector`         | Requêtes authentifiées vers une source de données                                  |
| `editor`            | Création et modification d’entités, formulaire, envoi en ligne ou différé          |
| `elevation-profile` | Profil d’altitude d’une ligne                                                      |
| `file-import`       | Import de fichiers GPX, KML, KMZ, CSV et TopoJSON                                  |
| `flatgeobuf`        | Couches FlatGeobuf, lues par emprise                                               |
| `geocoding`         | Recherche d’adresse                                                                |
| `guided-tour`       | Prise en main de la carte, chapitre par chapitre                                   |
| `isochrone`         | Zones atteignables depuis un point en un temps donné                               |
| `measure`           | Mesures et annotations                                                             |
| `navigation`        | Guidage sur un itinéraire                                                          |
| `offline-ui`        | Interface du mode hors ligne ; le moteur est dans le core (`modules.offline`)      |
| `position-share`    | Partage de la position des utilisateurs                                            |
| `print`             | Impression et export PDF ou JPG à l’échelle                                        |
| `realtime-layer`    | Couche mise à jour en continu                                                      |
| `routing`           | Calcul d’itinéraire                                                                |
| `spatial-join`      | Comptes, sommes et moyennes des points d’une couche dans les polygones d’une autre |
| `studio`            | Éditeur de profil dans l’application                                               |
| `table`             | Tableau des entités d’une couche                                                   |
| `timeline`          | Couches et fonds datés, joués date par date                                        |
| `websocket`         | Transport WebSocket                                                                |

- **Licence MIT, sans exception**, contrôlée par `scripts/check-license-headers.cjs`. Les versions : `npm run versions:check`.
- Les **sources** sont dans le `src/` de chaque paquet, les **artefacts** dans son `dist/`.

---

## Distribution

Le dépôt public est [`geoleaf/geoleaf-js`](https://github.com/geoleaf/geoleaf-js). Il est alimenté à la main depuis le dépôt de
travail, par `scripts/port-to-public.cjs`. **Les paquets se distribuent par npm** :
[MONOREPO_WORKFLOW.md](MONOREPO_WORKFLOW.md) §3.

`scripts/verify-core-standalone.cjs` tient la frontière d’architecture : le core ne référence aucun plugin.

## Templates démo et deploy/

- **`apps/geoleaf-app/`** : l'application déployable (`@geoleaf/app`, privée) — `index.html`, `init.js`, `boot-guard.js`, `manifest.json`, icônes. C'est la **source unique** que `build-deploy.cjs` assemble ; son contrat est [`docs/specs/contrats/APP_SHELL.md`](../specs/contrats/APP_SHELL.md).
- **`deploy/`** : application prête à copier sur un serveur (chemins plats, bundles minifiés). **`npm run build:deploy`** produit les variantes livrables ; `scripts/build-deploy-coverage.cjs` produit en plus **`deploy-coverage/`**, une copie instrumentée qui n'est **pas** un livrable. La liste ne se recopie pas ici — elle se lit sur le disque (`ls deploy/`) ou dans `scripts/build-deploy.cjs`.

---

## deploy/ (variantes)

Variantes de déploiement **prêtes à servir**, générées en une fois par **`npm run build:deploy`** (script `scripts/build-deploy.cjs`).

| Dossier                | Contenu                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| **deploy/deploy-core** | Core et greffons sans drapeau de variante (minifiés), profils de démo |
| **deploy/deploy-full** | + Offline UI + COG + Editor                                           |

Chaque variante contient index.html, dist/, css/, icons/, profiles/, vendor/. Utilisé pour tests manuels, E2E Playwright et validation avant release. Servir par n'importe quel serveur statique qui connaît le type MIME de `.mjs` — le contrat serveur voyage dans chaque variante livrable, écrit par `scripts/build-deploy.cjs`. La suite E2E sert elle-même `deploy-core` et `deploy-full` par `http-server` (`playwright.config.js`).

---

## scripts/

Scripts **hors packages** : build, déploiement, audit, synchronisation doc.

- **build-deploy.cjs** : produit toutes les variantes livrables en une fois (`npm run build:deploy:all`). La liste vit dans le script, pas ici.
- **smoke-test.cjs**, **benchmark.cjs**, **audit-innerhtml.cjs** : tests et audits qualité.
- Autres : génération de tuiles vectorielles, publication plugins, validation de docs, etc.

Ces scripts ne sont **pas publiés** sur npm ; ils font partie du dépôt GeoLeaf-Js uniquement.

---

## Profils

- **`profiles/`** à la **racine** : **source unique** des profils métier (ex. `profiles/monde/`). Structure : `profile.json`, `config/core/` (thèmes, couches, fonds, interface, menu…), `config/plugins/<module>.json`, `layers/<layerId>/`, `icons/`. C’est la source utilisée en développement et par `build-deploy.cjs`.
- **`deploy/*/profiles/`** : **copie** du ou des profils injectée par `build-deploy.cjs` pour chaque variante produite.

En résumé : **source = `profiles/` à la racine uniquement** — ne pas dupliquer dans `packages/core/`.

---

## Documentation

| Emplacement                                  | Contenu                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **`packages/core/docs/`**                    | L’usage : démarrage, tutoriels, recettes, configuration. Source de `www.geoleaf.dev/docs/` |
| **`docs/specs/`**                            | Les contrats : noyau, capacités, plugins, bibliothèques, RFC (`docs/specs/rfc/`)           |
| **`docs/reference/`**                        | La référence, en partie générée                                                            |
| **`docs/guides/`**, **`docs/presentation/`** | Guides de développement, présentation d’ensemble                                           |
| **`packages/*/README.md`**                   | La vitrine de chaque paquet, sur npm                                                       |

`packages/core/docs/api/`, `packages/core/docs/public/` et `docs-dist/` sont générés et ne sont pas versionnés. Aucun `docs/` ne
part dans un paquet npm. Le partage fait règle : [DOCS_SOURCE_AND_SYNC.md](DOCS_SOURCE_AND_SYNC.md).

---

## Documentation associée

- [MONOREPO_WORKFLOW.md](MONOREPO_WORKFLOW.md) — construire, tester, publier.
- [ARBORESCENCE_QUALIFIEE.md](ARBORESCENCE_QUALIFIEE.md) — l’arbre détaillé du dépôt, **généré**.
