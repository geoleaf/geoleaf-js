# GeoLeaf-JS — Developer Guide

**Package:** `@geoleaf/core` + MIT plugins
**Version:** celle que rend `npm run versions:check`
**Build system:** Turborepo + Rollup + TypeScript strict
**Moteur cartographique:** MapLibre GL JS ^6.22 (WebGL, ESM-only)

---

## Table of contents

1. [Prerequisites](#prerequisites)
2. [Repository structure](#repository-structure)
3. [Installation](#installation)
4. [Build system](#build-system)
5. [Testing](#testing)
6. [Linting & formatting](#linting--formatting)
7. [TypeScript](#typescript)
8. [Release workflow](#release-workflow)
9. [Working with plugins](#working-with-plugins)
10. [Key conventions](#key-conventions)

---

## Prerequisites

- **Node.js** ≥ 22.22.3 (`package.json` → `engines`)
- **npm** ≥ 11 (npm workspaces support required)
- **Turborepo** — installed automatically as a dev dependency

```bash
node --version   # must be ≥ 22.22.3
npm --version    # must be ≥ 11
```

---

## Repository structure

GeoLeaf-JS est un **monorepo npm workspaces** orchestré par **Turborepo**.

```
GeoLeaf-JS/
├── apps/
│   └── geoleaf-app/     ← l'application déployable (private, jamais publiée)
├── packages/
│   ├── core/            ← @geoleaf/core (MIT — npm public)
│   ├── plugins/         ← les plugins publiés (@geoleaf-plugins/*)
│   ├── libs/            ← field-renderer, host-runtime, profile-bundle, profile-kit
│   ├── mcp/             ← @geoleaf/mcp, le serveur MCP (npm public)
│   └── build-config/    ← configuration de build partagée (private)
├── profiles/            ← profils métier (JSON)
├── deploy/              ← variantes de déploiement générées
├── e2e/                 ← tests E2E Playwright
├── scripts/             ← scripts de build, CI et vérification
└── turbo.json           ← graphe de tâches Turborepo
```

⚠️ **Cet arbre s'arrête volontairement au premier niveau, et ne nomme AUCUN plugin** : un arbre écrit
à la main qui descend au fichier ne suit pas les changements de structure.

**L'arbre complet est généré et gaté** : `npm run docs:tree` écrit
[`ARBORESCENCE_QUALIFIEE.md`](../../reference/ARBORESCENCE_QUALIFIEE.md), et `ci:local` rougit
quand il dérive. La liste des paquets publiés se dérive par `npm run versions:check`.

---

## Installation

```bash
# Clone the repository
git clone <repo-url> GeoLeaf-JS
cd GeoLeaf-JS

# Install all workspace dependencies
npm install

# This installs every workspace (apps, core, plugins, libs, mcp, build-config)
# and the root dev dependencies (Turborepo, Playwright, ESLint, Prettier…)
```

> All packages are MIT and published on npmjs.org — no registry configuration needed.

---

## Build system

### Turborepo task graph

Turborepo orchestrates tasks across all workspaces, respecting dependency order
(`^build` means "build dependencies first").

```bash
# Build all packages (respects dependency order)
npm run build

# Build core only
npm run build:core

# Build plugins only
npm run build:plugins

# Full build: bundle + CSS + deploy variants
npm run build:all        # runs build:all in @geoleaf/core

# Build deploy variants (for deploy/ directory)
npm run build:deploy          # deploy-core and deploy-full
npm run build:deploy:full     # deploy-full only
npm run build:deploy-coverage # deploy-coverage, after build:deploy

# Watch mode (core only)
cd packages/core && npm run build:watch
```

### Rollup builds (packages/core)

Le package core produit les artefacts suivants via Rollup. MapLibre GL JS est une **peer dependency** et n'est pas inclus dans les bundles.

| Output file                 | Format | Entry point                     | Description                                                                                                                                    |
| --------------------------- | ------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `dist/geoleaf.esm.js`       | ESM    | `bundle-esm-entry.ts`           | ESM bundle principal (bundlers)                                                                                                                |
| `dist/esm/`                 | ESM    | `bundle-esm-entry.ts`           | ESM avec code splitting                                                                                                                        |
| `dist/chunks/`              | ESM    | chunks du code-splitting Rollup | ⚠️ _pas du « lazy loading » : `GeoLeaf._loadModule` et `src/lazy/` sont supprimés (BREAKING S5). Ces chunks sont chargés statiquement au boot_ |
| `dist/geoleaf-main.min.css` | CSS    | `src/css/geoleaf-main.css`      | Styles minifiés (PostCSS/cssnano)                                                                                                              |

> **Note v2.0.0 :** Le bundle UMD (`geoleaf.umd.js`, `geoleaf.min.js`) a été
> supprimé. La distribution se fait exclusivement en ESM. Les CDN (`unpkg`,
> `jsDelivr`) pointent vers `dist/geoleaf.esm.js`.

```bash
# In packages/core:
npm run build        # Rollup + TypeScript declarations + CSS
npm run clean        # Remove dist/
```

### Bundle budget

| Metric                        | Target / status                            | Measure        |
| ----------------------------- | ------------------------------------------ | -------------- |
| Boot payload (entry + static) | warn > 270 KB gz, **fails build > 300 KB** | `npm run size` |
| `geoleaf.esm.js` alone        | informational, not a budget                | `npm run size` |
| Granular entry (`dist/esm/`)  | the re-export shim — informational         | `npm run size` |

The **boot payload** — the entry plus the transitive closure of its static imports — is the hard budget (`check-bundle-size.cjs`). Since `kernel-exports`, much of the entry's content lives in those chunks, so the entry is not budgeted alone; dynamic `import()` chunks load on demand and are excluded. MapLibre GL JS is an external peer dependency — out of bundle.

> ⚠️ **The third column is a command, not a value — deliberately.** It used to carry copied sizes, and it also called the flat entry "a ~0.5 KB shim". That label belongs to the _granular_ entry (`dist/esm/`); on the flat entry it was wrong by a factor of 150, and no gate could see it. `CONTRIBUTING.md` states the rule.
> Evaluate bundle impact with `npm run size` before adding dependencies (also run automatically by `npm run build:deploy`).

---

## Testing

### Unit tests (Vitest)

```bash
# Tous les tests, tous les paquets (borné : cf. scripts/run-tests.cjs, qui affiche leur compte)
npm test

# Cœur uniquement
npm run test:core

# Avec couverture — cœur
npm run test:coverage

# Le gate de couverture complet, seuils par paquet
npm run test:coverage:all

# Directement dans packages/core (son script `test` inclut déjà --coverage)
cd packages/core
npm test
```

Une seule configuration par paquet, `vitest.config.ts`. Les champs communs viennent de la fabrique
`@geoleaf/build-config/vitest/base.mjs` ; `core` et `offline-ui` gardent une configuration sur mesure
(pool `forks`, alias, setup).

Les suites de tests sont organisées dans `packages/core/__tests__/` par domaine
(adapters, api, app, capabilities, geojson, security, ui, validators, etc.).

**Seuils de couverture** : ils sont dans `packages/*/vitest.config.ts`, un jeu par paquet, mesurés par
Istanbul et relevés au fil des mesures, jamais abaissés. La couverture du moment est celle qu'affiche
`npm run test:coverage`.

### E2E tests (Playwright)

```bash
# Run E2E tests (requires built deploy/ variants)
npm run test:e2e

# Run with Playwright UI
npm run test:e2e:ui
```

La suite E2E utilise Chromium — et WebKit sur les specs de l'éditeur et du formulaire, nommées une à une dans `playwright.config.js` — et teste trois variantes de déploiement :

| Variante   | Contenu                                             | Port |
| ---------- | --------------------------------------------------- | ---- |
| `core`     | le core et les greffons sans drapeau de variante    | 8766 |
| `full`     | la même chose, plus `offline-ui`, `cog` et `editor` | 8768 |
| `coverage` | copie instrumentée de `core`                        | 8769 |

Quelle spec vise quelle variante : [`e2e/README.md`](../../../e2e/README.md).

### Smoke test

```bash
npm run smoke-test   # Post-build smoke test
```

---

## Linting & formatting

```bash
# Lint all packages
npm run lint

# Lint with auto-fix
npm run lint:fix

# Format (Prettier)
cd packages/core && npm run format
```

The codebase uses:

- **ESLint** with TypeScript support (`@typescript-eslint/eslint-plugin`)
- **Prettier** for consistent formatting
- **Husky + lint-staged** for pre-commit hooks (runs ESLint + Prettier on staged files)

### Dead code detection

```bash
npm run dead-code   # Runs Knip across the whole monorepo
```

Knip is configured via `knip.js` at the monorepo root — a JS module, not JSON, because the
workspace keys are derived from `package.json#workspaces`. It is the **only** knip config the
repo may contain: any other one (root or per-package) fails the run.

The gate covers **unused files, unused/undeclared dependencies, and dead config entries**. It
deliberately does **not** report unused exports or types under `packages/core/src/**`: those
159 signals were triaged one by one and yielded 0 actionable items against 116 barrel-induced
false positives. That angle is covered instead by `npm run check-orphan-exports`, which
searches by token across the repo — including the literal values of string consts.

### Security audit (innerHTML)

```bash
npm run audit:security   # Scans for unsafe innerHTML usage
```

All DOM manipulation must go through the security helpers in
`packages/core/src/kernel/security/`. Never use `innerHTML` directly.

---

## TypeScript

All packages use **TypeScript strict mode** with ES2022 target.

```bash
# Type-check core
cd packages/core && npm run typecheck

# Type-check a plugin
cd packages/plugins/offline-ui && npm run typecheck
```

### TypeDoc (API documentation)

```bash
cd packages/core
npm run docs:api   # Generates docs/api/ from TSDoc comments
```

Config: `packages/core/typedoc.json` — entry point: every module of `src/` (`entryPointStrategy: "expand"`).

---

## Release workflow

GeoLeaf-JS follows **Semantic Versioning** (SemVer).

### Version numbers

| Change type                       | Version bump  |
| --------------------------------- | ------------- |
| Breaking API change               | MAJOR (X.0.0) |
| New feature (backward-compatible) | MINOR (2.X.0) |
| Bug fix / patch                   | PATCH (2.0.X) |

### Publish `@geoleaf/core` (public npm)

```bash
# From monorepo root:
npm run publish:core
# Runs scripts/publish-one.cjs: `npm publish --access public --ignore-scripts`, on an already built dist/.
# The normal path is the `publish.yml` workflow, which signs the provenance.
```

### Publish plugins (npmjs.org)

```bash
npm run publish:storage    # Publishes @geoleaf-plugins/offline-ui
npm run publish:connector  # Publishes @geoleaf-plugins/connector
npm run publish:plugins    # Publishes the plugins listed in scripts/publish-plugins.cjs
```

> Plugins are published on the public npm registry (npmjs.org), with `--access public`.

---

## Working with plugins

> **Authoritative reference:** the frozen plugin architecture — invariants, registration contract, per-module config, and governance — is specified in [`PLUGIN_ARCHITECTURE_SPEC.md`](../../specs/contrats/PLUGIN_ARCHITECTURE_SPEC.md) (**Plugin Contract v1**). The notes below are a quick reference; the spec prevails.

### No-plugin-in-core rule

**Never** import `@geoleaf-plugins/*` from `packages/core/src/`. This is an
**architecture** boundary, not a licence one — the core stays standalone and
tree-shakeable whatever licence the plugins carry. Enforced by
`scripts/verify-core-standalone.cjs`, run in CI (push and pull request), in the
pre-commit hook and in `ci:local`.

Plugins communicate with core via the **PluginRegistry** pattern
(auto-registration on import, using `GeoLeaf.PluginRegistry.register()`).

### Plugin ESM requirement

Every plugin is a **pure ESM** package
(`"type": "module"` in package.json). No `require()` or CommonJS syntax is
allowed in plugin source files.

### Extending the core (fork only)

To add a new **internal module** to `@geoleaf/core` (requires a fork of the MIT repository), read the kernel specification, which describes the code as it is:

→ [CDC_kernel.md](../../specs/CDC_kernel.md) — boot sequence, module registry, placement doctrine (§Dépendances et frontières).

---

## Key conventions

| Convention               | Rule                                                          |
| ------------------------ | ------------------------------------------------------------- |
| Source language          | TypeScript strict (ES2022 target)                             |
| Comment language         | English only                                                  |
| Max file size            | 700 lines (soft limit: 500)                                   |
| TSDoc                    | Mandatory on all public facades and named exports             |
| Facade vs implementation | `geoleaf.*.ts` files expose API — no business logic           |
| Security                 | All DOM injection via `security/` helpers — no bare innerHTML |
| No-plugin-in-core        | Zero references to `@geoleaf-plugins/*` in `packages/core/`   |
| Plugins ESM              | Pure ESM — no `require()` in plugin source                    |
| Boot order               | Never modify `globals.*.ts` without verifying B1→B11 sequence |
| Shared state             | Identify all consumers before modifying `kernel/shared/`      |
| MapLibre GL JS           | Peer dependency ^6.22 — WebGL rendering, ESM-only             |

### Turborepo filtering

```bash
# Run a task in a specific workspace
turbo run build --filter=@geoleaf/core
turbo run test --filter=@geoleaf-plugins/offline-ui
turbo run lint --filter=@geoleaf-plugins/*
```

---

## Debug workflow

### Build watch mode

```bash
# Build @geoleaf/core with watch (recompiles on every change)
npm run build:watch -w @geoleaf/core
```

### Source maps

Development builds include source maps (`.js.map`). In browser DevTools:

1. Open the **Sources** tab — source maps are loaded automatically
2. Navigate to the raw `.ts` files under `packages/core/src/`
3. Set breakpoints directly in TypeScript source

### Serving the demo locally

```bash
# Build the two shipped variants, deploy-core and deploy-full
npm run build:deploy

# Then serve them on the local virtual hosts
npm run demo:up
```

Playwright serves the variants by itself when running `npm run test:e2e`: `http://localhost:8766` (core),
`8768` (full), `8769` (coverage). For manual inspection, serve `deploy/deploy-core/` or `deploy/deploy-full/`
with a server that knows the MIME type of `.mjs`; the `SERVEUR.md` written in each says how.

### VS Code debugger

Attach to Vitest via `--inspect-brk`. ⚠️ `--no-file-parallelism` est nécessaire : sans lui,
les fichiers de test tournent dans des workers forkés et le point d'arrêt n'est jamais
atteint dans le processus auquel on s'attache.

```bash
node --inspect-brk node_modules/.bin/vitest run --no-file-parallelism
```

Sample `launch.json` entry:

```json
{
    "type": "node",
    "request": "attach",
    "name": "Attach to Vitest",
    "port": 9229
}
```
