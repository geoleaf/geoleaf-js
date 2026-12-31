# GeoLeaf Monorepo — Guide de travail

Développer, construire, tester et publier dans le monorepo GeoLeaf (npm workspaces et Turborepo). Le rôle de chaque
répertoire est dans [MONOREPO_STRUCTURE.md](MONOREPO_STRUCTURE.md).

---

## Section 1 — Vue d'ensemble

```
Sources (packages/core, packages/plugins/*, packages/libs/*, packages/mcp)
    │
    ├── npm run build          → packages/**/dist/
    │
    ├── npm run build:deploy   → deploy/deploy-core et deploy/deploy-full
    │                            (application : apps/geoleaf-app/, profils : profiles/)
    │
    └── publish.yml            → npmjs.com
```

- **Le core ne référence aucun plugin** : c'est une frontière d'architecture, tenue par `scripts/verify-core-standalone.cjs`.
- **npm est le seul canal de distribution.** La liste des paquets et leurs versions : `npm run versions:check`.
- **La documentation en ligne** se publie à la main, par `npm run docs:deploy` : voir
  [DOCS_SOURCE_AND_SYNC.md](DOCS_SOURCE_AND_SYNC.md) §2.

---

## Section 2 — Au quotidien

### Construire

| Tâche                                               | Commande                    |
| --------------------------------------------------- | --------------------------- |
| Tous les paquets, dans l'ordre de leurs dépendances | `npm run build`             |
| Le core seul                                        | `npm run build:core`        |
| Les plugins seuls                                   | `npm run build:plugins`     |
| Un seul paquet, sans Turborepo                      | `npm run build -w <chemin>` |
| Les variantes livrables                             | `npm run build:deploy`      |
| La variante complète seule                          | `npm run build:deploy:full` |
| Vider les `dist/`                                   | `npm run clean`             |

`build:deploy` copie des bundles : lancer `npm run build` avant lui. Une variante se sert par n'importe quel serveur statique
qui connaît le type MIME de `.mjs` ; chacune porte son contrat serveur (`SERVEUR.md`).

### Tester

| Tâche                                             | Commande                               |
| ------------------------------------------------- | -------------------------------------- |
| Tous les paquets                                  | `npm test`                             |
| Le core seul                                      | `npm run test:core`                    |
| Couverture du core                                | `npm run test:coverage`                |
| Couverture de tous les paquets, avec leurs seuils | `npm run test:coverage:all`            |
| Le bundle construit se charge                     | `npm run smoke-test`                   |
| Tests de bout en bout                             | [`e2e/README.md`](../../e2e/README.md) |

### Contrôler avant de pousser

```bash
npm run ci:cible
```

joue les contrôles que les fichiers modifiés appellent, et

```bash
npm run ci:local
```

les joue tous, sauf les tests E2E. `npm run lint` refuse les erreurs **et** les avertissements.

---

## Section 3 — Publier

Le chemin normal est le workflow [`publish.yml`](../../.github/workflows/publish.yml) du dépôt public, lancé par une étiquette
`v*` ou à la main. Il s'authentifie auprès de npm par OIDC, sans jeton.

1. Monter la version des paquets modifiés, et écrire l'entrée du
   [journal des versions](../../packages/core/docs/CHANGELOG.md).
2. Obtenir un run `ci.yml` vert sur le commit à publier.
3. Lancer `publish.yml` à la main avec l'entrée `dry_run` : tout est construit et empaqueté, rien n'est publié.
4. Le relancer pour de bon. Il rejoue `npm run release:check`, construit, puis publie les paquets dont la version n'est pas
   encore sur npm.

À la main, passer par `npm run publish:core` ou `npm run publish:plugins`, **jamais par un `npm publish` nu** : le
`prepublishOnly` du core reconstruit `dist/` et défait l'état préparé pour l'empaquetage.

`npm run check:published-parity` compare le dépôt et npm : un paquet dont le contenu a changé au même numéro y est refusé.

---

## Section 4 — Installer, côté intégrateur

Tous les paquets publiés sont sous licence MIT, sur npmjs.com, sans jeton ni registre à déclarer :

```bash
npm install @geoleaf/core maplibre-gl
npm install @geoleaf-plugins/offline-ui
```

`maplibre-gl` est une **peer dependency** : elle reste hors du bundle GeoLeaf.

---

## Section 5 — Intégration continue

| Workflow           | Rôle                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`           | Construction, types, lint, sécurité, tests sous couverture, contrôles de structure et de documentation. L'E2E tourne la nuit |
| `publish.yml`      | Publication npm (§3)                                                                                                         |
| `deploy-demo.yml`  | Mise en ligne de la démonstration                                                                                            |
| `mcp-registry.yml` | Déclaration de `@geoleaf/mcp` au registre MCP                                                                                |

`ci.yml` porte ses étapes : elles ne sont pas recopiées ici.

### Graphe Turborepo

`build` d'un paquet attend celui des paquets dont il dépend (`^build`, `turbo.json`). Pour voir le graphe :

```bash
npx turbo run build --graph
```
