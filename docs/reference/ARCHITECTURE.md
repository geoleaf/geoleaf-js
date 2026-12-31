# Architecture — GeoLeaf-JS

> Référence arborescence, modules, points d'entrée et conventions structurelles.  
> Source unique — ne pas dupliquer ailleurs.

> 📄 **Arborescence exhaustive et qualifiée** : [`ARBORESCENCE_QUALIFIEE.md`](ARBORESCENCE_QUALIFIEE.md) — **tous les répertoires et fichiers source** du dépôt (`.ts`, `.css`, `scripts/`) — le décompte est imprimé par `npm run docs:tree`, il n'est pas recopié ici — chacun portant quatre qualifications : le nom est-il bon, l'emplacement pertinent, l'existence justifiée, et que fait l'élément. Vue interactive : [`ref/ARBORESCENCE_QUALIFIEE.html`](ARBORESCENCE_QUALIFIEE.html) (repli, filtres par verdict, recherche). **Fichiers générés** (`npm run docs:tree`) depuis les verdicts versionnés de `scripts/docs-tree-verdicts/`, vérifiés à chaque `ci:local` : ils ne peuvent pas diverger de l'arbre en silence. Le présent document reste la lecture _narrative_ de l'architecture ; celui-là est l'inventaire **et** l'audit structurel.

---

## Arborescence du monorepo

> **La frontière bibliothèque / application.** Ce dépôt produit **deux choses de nature différente** : des **librairies npm**
> (`dist/` compilé, publiées ; leur liste : `npm run versions:check`) et **une application web déployable**
> (`apps/geoleaf-app/`, privée, jamais publiée). _Une librairie ne doit pas savoir qu'une page existe._
> `scripts/build-deploy.cjs` prend l'application, les `dist/` des paquets et `profiles/`, et produit les variantes de
> `deploy/` (`ls deploy/`). Le contrat de l'application est gardé par `scripts/verify-app-template.cjs`.

```
GeoLeaf-JS/                          ← monorepo racine
├── apps/
│   └── geoleaf-app/                 ← L'APPLICATION déployable (`@geoleaf/app`, private)
│       │                              Source UNIQUE et irremplaçable des variantes de `deploy/` —
│       │                              aucun autre fichier du dépôt ne porte ce balisage.
│       │                              Les variantes et leur caractère livrable : `ls deploy/` et
│       │                              docs/specs/contrats/APP_SHELL.md.
│       ├── index.html               ← page livrée : CSP, PWA, MapLibre auto-hébergé (`vendor/`), voile de chargement, <script> des plugins eager
│       ├── boot-guard.js            ← script classique chargé en premier : écran de secours si un fichier de boot manque
│       ├── init.js                  ← bootstrap : déclaration des plugins paresseux, connector, `GeoLeaf.boot()`
│       ├── manifest.json            ← template PWA, fusionné avec profiles/geoleaf.config.json (pwa.*)
│       ├── connector.local.example.js ← gabarit ; `connector.local.js` (JWT dev) est git-ignoré
│       │                              ⚠️ et n'est copié QUE dans `deploy-local`, non livrée — un
│       │                              livrable n'a ni le fichier ni la balise qui le charge.
│       │                              (verify-deploy-no-secrets.cjs, APP-11).
│       └── src/assets/icons/        ← 6 PNG PWA. ⚠️ La forme `src/assets/` est VOULUE : `index.html`
│                                      y référence ses chemins et build-deploy.cjs les réécrit en
│                                      `icons/`. L'aplatir rendrait cette réécriture muette.
├── packages/
│   ├── core/                        ← @geoleaf/core (MIT, npm public)
│   │   ├── src/                     ← TypeScript strict (ESM-only)
│   │   │   ├── bundle-esm-entry.ts  ← LE point d'entrée livré (kernel + toutes les capacités du manifeste)
│   │   │   ├── kernel-exports.ts    ← ré-exports KERNEL — aucune façade de capacité, jamais
│   │   │   ├── global.d.ts          ← déclarations ambient canoniques (GeoLeafGlobal + maplibregl type-only)
│   │   │   ├── adapters/maplibre/   ← couche d'abstraction MapLibre GL JS (`IMapAdapter`). Une capacité ne l'importe jamais : frontière tenue par ESLint
│   │   │   ├── app/                 ← boot.ts (`installBoot(FULL)`) + boot-install.ts (latch perf, modules kernel, façades `GeoLeaf.boot` et `GeoLeaf.mount`) + boot-core.ts (`bootWithPreset`, la séquence paramétrée) + mount.ts (monter et démonter) ; boot-failure et boot-failure-screen (échecs) ; init-features, init-deferred-ui, init-reveal ; capability-presence ; app-namespace, app-types ; module-registry
│   │   │   │   └── boot-modules/    ← les wrappers kernel `ICoreModule` (config, core-map, geojson, shared, theme-engine, ui) ; `core-map-lifecycle.ts` porte le runtime de `core-map.module.ts`. Ceux des capacités vivent dans leur capacité (`capabilities/<id>/module.ts`)
│   │   │   ├── capabilities/<id>/   ← capacités in-core MIT ; `install.ts` = ancrage unique ; leur liste fait foi dans `presets/manifest.full.ts`
│   │   │   │   └── feature-info/    ← surfaces/ (infobulle, bulle, fiche) ← render/ ← helpers à la racine
│   │   │   │   └── css/             ← le CSS de la capacité, importé par SON install.ts → tree-shake avec elle
│   │   │   ├── presets/             ← manifeste FULL + apply-preset (contrat `CapabilityInstaller` : `contracts/preset.contract.ts`)
│   │   │   ├── contracts/           ← interfaces partagées inter-modules (type-only, gate check-contracts-pure). Exposés en sous-chemins `types`-seuls (`@geoleaf/core/contracts/<fichier>.js`) : la liste est la carte `exports` de `packages/core/package.json`. Type-only ⇒ `dist/esm/contracts/` n'existe pas : une condition `import` sortirait rouge à SUBPATH-RESOLVE. Les autres restent internes (on ajoute un sous-chemin quand on veut, on n'en retire jamais)
│   │   │   ├── css/                 ← KERNEL UNIQUEMENT. geoleaf-main.css déclare @layer + n'importe que du kernel
│   │   │   ├── css.d.ts             ← `declare module "*.css"` — le CSS est un nœud du graphe JS
│   │   │   ├── lang/                ← fichiers de traduction i18n
│   │   │   ├── kernel/              ← toujours chargé : les capacités et les greffons s'y accrochent
│   │   │   │   ├── api/ basemaps/ config/ events/ introspection/   ← `api/` porte les registres de plugins et de capacités (`plugin-registry.ts`, `capability-registry.ts`)
│   │   │   │   ├── geojson/ layer-manager/ map/
│   │   │   │   ├── security/    ← ⚠️ XSS — ne jamais contourner la sanitisation
│   │   │   │   ├── shared/      ← état partagé (geojson-state, …)
│   │   │   │   ├── storage/     ← façade `GeoLeaf.Storage`, détecteur de connexion, alerte d'éviction, enregistrement du service worker et `sw-core.js` ; le moteur IndexedDB est la capacité `offline`
│   │   │   │   ├── themes/
│   │   │   │   └── ui/
│   │   │   │       ├── components.ts    ← agrégat _UIComponents = legend-symbols + widgets
│   │   │   │       ├── ui-slot-builder.ts / toolbar-dispatch-seam.ts / slot-availability.ts   ← qui offre quoi, et si c'est offert
│   │   │   │       ├── menu/            ← lecture du menu du profil, catalogue des fonctions, menu à dessiner
│   │   │   │       ├── panel-panes.ts / map-tools.ts   ← ce qu'un module déclare : un volet, un outil de carte
│   │   │   │       └── shell/           ← l'interface autour de la carte : bandeau, ruban, volets, barre d'état, à toutes les tailles
│   │   │   ├── utils/               ← transversaux : constants/ controls/ errors/ general/ geo/ i18n/ loaders/ log/ notify/ performance/ validators/
│   │   │   │   ├── controls/    ← comportements UI partagés entre surfaces : `choice-popover.ts` (choisir dans une liste flottante), `propagation-blocker.ts`, et **`focus-trap.ts`** — cyclage `Tab`/`Shift+Tab` des surfaces modales. ⚠️ Son filtre `offsetParent !== null` est **intestable** (sous happy-dom `offsetParent` vaut `undefined`) : à ne pas « améliorer »
│   │   │   │   └── general/     ← `utils-namespace.ts` (composition unique de `GeoLeaf.Utils`), `helpers-namespace.ts` (`GeoLeaf.Helpers`), aides DOM et objets
│   │   │   ├── globals/globals.*.ts ← orchestrateurs de chargement KERNEL — `setup*Kernel`
│   │   │   └── api/geoleaf.*.ts     ← façades publiques (namespace GeoLeaf.*)
│   │   ├── examples/minimal/        ← la recette d'un bundle allégé, construite depuis les sources (`npm run size:example`)
│   │   ├── examples/slim/           ← un second exemple allégé
│   │   ├── examples/consumer/       ← la même recette par les sous-chemins publiés : prouve que le PAQUET tient (`npm run size:consumer`)
│   │   ├── tools/                   ← outils Node publiés, copiés tels quels dans `dist/tools/` — jamais dans un bundle : `sw-precache.mjs` (`@geoleaf/core/sw-precache`, commande `geoleaf-sw-precache`), que `build-deploy.cjs` appelle aussi
│   │   ├── rollup.consumer.mjs      ← config du témoin (SÉPARÉE : elle lit dist/esm/, que rollup.config.mjs écrit → `rollup -c -w` bouclerait)
│   │   ├── dist/                    ← artefacts build (ne pas modifier)
│   │   ├── docs/                    ← documentation d'usage, source du site
│   │   └── __tests__/               ← tests Vitest par domaine
│   │       └── guards/              ← test-gardes : invariants qu'un test ordinaire ne voit pas
│   │                                  `extracted-features.guard.test.ts` (tokens de features retirées, absents de src/)
│   │                                  `doc-profile-examples.guard.test.ts` (S5 : les exemples `Files` des docs
│   │                                  NORMATIVES valident contre profiles/schemas/profile.schema.json — AJV)
│   ├── plugins/                     ← les plugins `@geoleaf-plugins/*` (ESM pur, MIT, npm public) — rôle de chacun : MONOREPO_STRUCTURE.md
│   │   └── <nom>/
│   │       ├── src/entry.ts         ← point d'entrée : s'enregistre auprès de `GeoLeaf.plugins`
│   │       ├── src/public-api.ts    ← façade `GeoLeaf.<Nom>` : délègue, sans logique (`check-facade-purity.cjs`)
│   │       └── __tests__/
│   ├── libs/                        ← bibliothèques : aucune n'est un plugin
│   │   ├── field-renderer/          ← @geoleaf/field-renderer (MIT, npm public) — affichage et saisie des champs
│   │   │                              consommateurs : editor, studio (bundlée)
│   │   ├── host-runtime/            ← @geoleaf/host-runtime (privée) — accès typé à l'espace `GeoLeaf`, partagé par les plugins
│   │   │                              n'importe AUCUNE valeur ni aucun type de @geoleaf/core, et le core ne l'importe pas
│   │   ├── profile-bundle/          ← @geoleaf/profile-bundle (privée) — assemble le bundle d'un profil
│   │   │                              consommateurs : profile-kit, studio, scripts/build-deploy.cjs
│   │   └── profile-kit/             ← @geoleaf/profile-kit (privée) — logique d'édition d'un profil
│   │                                  consommateurs : mcp, studio
│   ├── mcp/                         ← @geoleaf/mcp (MIT, npm public) — serveur MCP qui écrit et valide un profil
│   ├── build-config/                ← @geoleaf/build-config (privée) — tsconfig de base, fabrique rollup, base vitest
│   └── _plugin-template/            ← modèle de create-plugin.cjs — HORS workspaces (`!packages/_*`)
│
├── docs-dist/                       ← artefact du build VitePress, ignoré par git
│                                       Produit par packages/core/docs/.vitepress/config.ts#outDir, lu par scripts/deploy-docs.cjs
│                                       publié à la main : `npm run docs:deploy`
├── e2e/                             ← tests Playwright (e2e/README.md)
├── profiles/                        ← profils métier JSON (source unique — ne pas toucher)
│   ├── geoleaf.config.json          ← config racine (profil actif, debug, branding, PWA)
│   ├── schemas/                     ← schémas JSON AJV (npm run validate:profiles)
│   └── {profile-id}/                ← un profil
│       ├── profile.json             ← identité + map + manifeste Files UNIQUEMENT
│       ├── config/core/             ← themes / layers / basemaps / ui / features / mapping / menu
│       ├── config/plugins/          ← {module-id}.json par plugin (bloc modules.<id>)
│       ├── layers/{layer-id}/       ← config + styles/ + data/ par couche
│       ├── icons/                   ← sprites SVG du profil
│       └── data/                    ← données partagées (snapshots, fgb…)
├── deploy/                          ← variantes déploiement générées (ne pas modifier manuellement)
├── scripts/                         ← build, CI, smoke-test, sync, audit, data-prep (check-fgb-index.mjs + FGB_DATA_PREP.md) — hors périmètre runtime (chaque script porte son rôle en tête)
├── turbo.json                       ← orchestration Turborepo
├── knip.js                          ← détection de code mort — seule config knip du dépôt
└── playwright.config.js             ← config E2E (ports : e2e/fixtures/base-url.ts)
```

---

## Points d'entrée ESM

| Entrée                                    | Description                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `packages/core/src/bundle-esm-entry.ts`   | **LE bundle livré** — kernel + toutes les capacités du manifeste (`dist/geoleaf.esm.js`) |
| `packages/core/src/kernel-exports.ts`     | Ré-exports **kernel** (`export *` depuis l'entrée) — **aucune façade de capacité**       |
| `packages/core/examples/minimal/entry.ts` | Exemple **non publié** — la recette d'un bundle allégé, gate `size:example`              |

> **GeoLeaf livre UN bundle, avec tout.** Un intégrateur qui veut moins écrit sa propre entrée (`examples/minimal/entry.ts`) : les
> capacités qu'il n'a pas listées sortent du bundle.

**Namespace public :** `GeoLeaf.*` via les fichiers `geoleaf.*.ts`

---

## Séquence boot — globals.\*.ts (B1→B11)

Les fichiers `globals.*.ts` sont les orchestrateurs de chargement. L'ordre B1→B11 est critique
et documenté au §Séquence de boot de [`CDC_kernel.md`](../specs/CDC_kernel.md). **Ne jamais modifier sans vérifier la séquence complète.**
L'invariant et son enforcement sont formalisés en **ADR-08** (`CDC_kernel.md` §Décisions de conception ; la distinction module/plugin est l'**ADR-09**).

Chaque `globals.*.ts` porte son corps dans une fonction `setupX()`, appelée une seule fois,
directement, à l'évaluation du module. Les modules kernel du `ModuleRegistry` ne la rejouent
pas : `GeoLeaf.loadConfig()`, qui consomme l'APIController, est appelé **avant**
`registry.init()`, donc ces fondations doivent être prêtes dès l'import.

**Cycle de vie create → destroy → recreate.** `kernel/shared/lifecycle.ts` (seam IoC, hors
namespace, zéro import) tient un registre de teardown : chaque store (`GeoJSONShared`,
`LayerManager`, `ProfileManager`, l'interface…) y enregistre sa remise à zéro par `registerLifecycleTeardown()`. `Core.destroy(mapId)` les exécute à la
fermeture de la **dernière** carte → un `Core.init()` ultérieur repart propre (ni doublon ni fuite).
Oracle : `__tests__/app/lifecycle-create-destroy-recreate.test.ts` + `e2e/10-lifecycle.spec.ts`.

---

## Façades publiques — geoleaf.\*.ts

Les fichiers `src/api/geoleaf.*.ts` exposent l'API publique `GeoLeaf.*`.  
**Règle :** ces fichiers exposent l'API — ils délèguent, ils ne portent pas de logique métier.

### Les 3 patrons de façade

Une façade `geoleaf.*.ts` conforme suit **l'un** de ces trois patrons (aucun autre) :

- **A — re-export pur** : `export { X } from "…"`. Aucune logique ni effet de bord ; le symbole est construit et monté ailleurs (`globals.*.ts`, ou le `registerGlobals` du `capabilities/<id>/install.ts`). Le plus courant avec B (par exemple `core`, `events`, `legend`, `storage`, `ui`).
- **B — `buildPublicApi()` + install** : `export const X = buildPublicApi()` ; l'objet d'API est monté par le `registerGlobals(gl){ gl.X = X }` du `capabilities/<id>/install.ts`, sous la boucle preset de boot (par exemple `branding`, `filter`, `labels`, `taxonomy`). L'appel de fabrique est la seule « logique » tolérée.
- **C — self-mount à l'import** : la façade construit un délégué mince puis l'écrit sur le global à l'évaluation (`const _gl = ensureGeoLeaf(); _gl.X = X`), pour qu'un plugin puisse s'enregistrer **avant** la fin du boot. Cas canonique : `geoleaf.sync.ts`. Sous-variante « side-effect import anti-tree-shaking » (un `import "…"` qui force le `Object.assign(GeoLeaf, …)` d'un module built-in à survivre au tree-shaking Rollup) : `geoleaf.api.ts`.

**Contrôle** : `scripts/check-facade-purity.cjs` lit chaque `geoleaf.*.ts` et refuse toute logique : flot de contrôle, accès au DOM ou
au global, appel dont la cible n'est pas un symbole **importé**. Il s'arrête à la façade et ne suit pas ses imports : le contrat est
« la façade est mince », pas « tout ce qu'elle importe est pur ».

Toute modification d'API publique → mettre à jour `packages/core/docs/CHANGELOG.md`.

---

## Presets — `src/presets/`

GeoLeaf livre **un seul bundle, avec tout**. Le preset est le manifeste des capacités qu'il embarque
(`presets/manifest.full.ts`), et `app/boot.ts` se réduit à `installBoot(FULL)`.

**Un ancrage par capacité.** `capabilities/<id>/install.ts` est le **seul** point à importer pour embarquer une capacité. Il
implémente `CapabilityInstaller` (`contracts/preset.contract.ts`) et regroupe :

- la **déclaration** (`ICapabilityDeclaration` : activation, introspection) ;
- les **écritures sur `GeoLeaf.*`** (`registerGlobals`) ;
- la **fabrique du module** (`createModule`), facultative ;
- le **CSS** de la capacité, importé par ce fichier : il entre dans le bundle avec elle, et en sort avec elle.

**Deux passes** (`presets/apply-preset.ts`), appelées par `app/boot-core.ts` :

1. déclarations et façades, sans condition ;
2. modules des capacités, enregistrés sans lire de configuration. **L'activation est jugée dans `init()`, sur la configuration
   effective** : un `enabled: false` posé dans le profil est honoré, et le module reste enregistré, inerte.

La séquence complète est dans [`docs/specs/contrats/INITIALIZATION_FLOW.md`](../specs/contrats/INITIALIZATION_FLOW.md).

**Un bundle allégé.** Un intégrateur qui veut moins écrit sa propre entrée : `packages/core/examples/minimal/entry.ts` en est la
recette. Une capacité qu'elle ne liste pas sort du bundle, code et CSS. `npm run size:example` le garde : il refuse qu'un fichier
d'une capacité exclue revienne dans ce que l'exemple charge au démarrage. `kernel/` et `app/` n'importent donc aucune valeur
d'une capacité, ce qui se vérifie :

```bash
grep -rnE 'from "[./]*capabilities/' packages/core/src/kernel packages/core/src/app
```

ne rend rien. Le noyau atteint une capacité par une couture ou par l'espace `GeoLeaf`.

**Le CSS suit le code.** `src/css/` ne porte que le noyau ; celui d'une capacité est dans `capabilities/<id>/css/`. La cascade est
fixée par `@layer gl.reset, gl.tokens, gl.kernel, gl.capabilities, gl.overrides`, parce que l'ordre des feuilles vient du graphe des
imports et non de l'auteur ; `gl.overrides` est vide, à la disposition de l'intégrateur. Un `@import` imbriqué doit porter son
propre `layer()`, sinon il hérite de celui de son parent.

**Budgets.** `npm run size` mesure ce qui se charge au démarrage, imports statiques compris, et refuse un dépassement. Les
plafonds sont dans `scripts/check-bundle-size.cjs`.

---

## Capacités in-core — `src/capabilities/<id>/`

Une capacité est une fonction livrée dans le bundle, réglée par `modules.<id>`, qui réunit son code, son CSS et ses tests. Leur
liste et leur ordre sont dans `presets/manifest.full.ts` ; chacune a sa fiche dans [`docs/specs/capacites/`](../specs/capacites/).

| Fichier              | Rôle                                                               |
| -------------------- | ------------------------------------------------------------------ |
| `install.ts`         | L'ancrage unique                                                   |
| `<id>-capability.ts` | La déclaration : activation et schéma des réglages                 |
| `module.ts`          | Le module (`ICoreModule`), quand la capacité a un cycle de vie     |
| `config.ts`          | La lecture des réglages                                            |
| `public-api.ts`      | Ce que porte `GeoLeaf.<Nom>`, ré-exporté par `api/geoleaf.<id>.ts` |
| `css/`               | Ses styles                                                         |

**Sans module**, `cluster`, `join`, `offline`, `raster-layer`, `taxonomy` et `vector-tiles` sont interrogées à la demande ou
branchées sur une couture. `permalink` a pour module celui de son partage (`permalink/share/`, réglé par
`modules.permalink.share`), et `pwa` une fonction de menu.

---

### Les 4 arêtes capacité → kernel

Quatre capacités **consomment** une primitive existante au lieu de la réécrire :

| Capacité                                     | Consomme                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------- |
| `scale/scale-control.ts`                     | `scaleAtZoom` / `zoomAtScale` (`utils/general/scale-utils.ts`)                     |
| `legend/legend-generator.ts`                 | `resolveCategoryKey`, `resolveCategoryEntry` (`capabilities/taxonomy/resolver.ts`) |
| `vector-tiles/`                              | la construction du style, dans `adapters/maplibre/maplibre-vector-tiles.ts`        |
| `filter/panel/proximity/proximity-circle.ts` | `EARTH_RADIUS_M` (`utils/geo/haversine.ts`)                                        |

Une copie de la formule ne se verrait ni à la recherche d'exports orphelins ni à celle de doublons. Ce qui les tient :

1. **`packages/core/__tests__/capabilities/kernel-reuse.test.ts`** calcule chaque attendu **avec** la primitive : toute dérive rougit.
2. **`no-restricted-syntax`** (`eslint.config.mjs`) signale la copie littérale des constantes physiques.
3. **`no-restricted-imports`** tient la frontière d'import de `vector-tiles`.

⚠️ **Le re-fork n'est pas une hypothèse.** `plugin-print` porte sa propre échelle Web Mercator,
dans un paquet séparé : `METERS_PER_PIXEL_AT_ZOOM_0` et `R_EARTH`, définis une seule fois dans
`page-format.ts` et importés ailleurs. Sa valeur est celle du core (`2·π·R / 512`, tuiles de
512 px). `plugin-editor`
(`drawing/geo-compute.ts:7,16`) porte de son côté son propre `EARTH_R` **et** sa propre
`haversineDistance` ; ici la valeur est la bonne (`6_371_000`), donc aucune dérive numérique
aujourd'hui — mais rien ne l'y tient.

**Entre le core et les plugins**, `verify-plugin-core-boundary.cjs` interdit à un plugin d'importer les sources du core. Deux
contrôles en tiennent la conséquence :

- `scripts/verify-seam-drift.cjs` : quelques fichiers existent des deux côtés de la frontière, faute d'import possible. Il garde une
  empreinte de chaque moitié et demande une relecture dès que l'une change. Les paires sont dans le script.
- `scripts/verify-plugin-shared-fork.cjs` : il refuse qu'un plugin **redéfinisse** un symbole de `@geoleaf/host-runtime`. La liste est
  dérivée des exports de ce paquet.

⚠️ **Ne pas unifier `general-utils.getDistance`** (`R = 6371` **kilomètres**) avec
`EARTH_RADIUS_M` : la divergence est délibérée et documentée sur la fonction — elle est publiée comme
`GeoLeaf.Utils.getDistance`, et ce sont les **unités** qui diffèrent, pas seulement la valeur.

---

### `capabilities/taxonomy/` — le symbole du point

La capacité possède le **symbole du point** (icône, couleur d'icône, pastille) et la **couleur des badges** de `feature-info`. La
couleur de la géométrie et la taille du point appartiennent au `styleRules` de chaque couche.

- **Interrogée à la demande** : ni module, ni écouteur. `enabled: false` coupe icônes, pastille, badges, légende et filtre.
- **Fichiers** : `tint.ts` (teinte vers identifiant d'image), `marker-paint.ts` (expression de pastille), `badge.ts` (couleurs de
  badge), et côté adaptateur `adapters/maplibre/maplibre-taxonomy-paint.ts`.
- **⚠️ Deux espaces d'identifiants d'icônes.** `resolvePoiIcon` alimente l'atlas de MapLibre : son `symbolId` porte un suffixe
  `--<teinte>` quand une couleur est déclarée. `resolveTitleIcon` alimente le DOM (`<use href="#…">`) et reste **brut**. Les confondre
  fait disparaître les icônes de la carte : `__tests__/capabilities/taxonomy/id-spaces.test.ts`.
- **Cascade** : `styleRules`, puis sous-catégorie, puis catégorie, puis défaut de la couche. La taxonomie ne réécrit que la branche
  par défaut, à la création de la couche comme à un changement de style.

---

### `capabilities/offline/` — la frontière avec `offline-ui`

Le moteur hors ligne vit dans le core, derrière un `import()` ; son **interface** est le plugin `offline-ui`, qui l'atteint par
l'espace `GeoLeaf` et par les sous-chemins publiés du paquet.

- **`cache/tile-math.ts` reste SANS AUCUN IMPORT.** Il porte le calcul des tuiles ; `calculator.ts` y délègue.
- **`kernel/config/profile-layers.ts` reçoit son journal** (`onWarn`) de l'appelant au lieu d'importer le logger : ce qu'un tel
  module importe, le plugin l'embarque.
- **Contrôle** : `packages/plugins/offline-ui/__tests__/bundle.test.ts` refuse le logger du core dans le bundle du plugin.
- **`if (Log)` : jamais.** `Log` est un `Proxy` (`utils/log/logger.ts`), donc toujours vrai.

---

### `capabilities/theme-selector` + `theme-toggle` — les deux axes du thème

Il n'y a pas « trois moteurs de thème » concurrents mais **deux axes orthogonaux**, chacun avec un moteur kernel + une capacité UI, plus une **façade publique délégante**. `theme-selector` et `theme-toggle` sont deux capacités **distinctes et légitimes**, pas une redondance.

- **Axe A — chrome clair/sombre.** Moteur canonique **`_UITheme`** (`kernel/ui/theme.ts`) : écrit la classe `body` `gl-theme-light|dark` (+ le conteneur `#geoleaf-map` pour le plein écran), persiste en `localStorage`, émet **`geoleaf:ui-theme-changed`**. UI = capacité **`theme-toggle`** (interrupteur des réglages, opt-in défaut OFF) : elle déclare une fonction de menu dont `control` lit `_UITheme.getCurrentTheme()` et appelle `_UITheme.toggleTheme()` ; l'interface le dessine. Façade publique = **`kernel/map/theme.ts`** (`GeoLeaf.Core.setTheme/getTheme`) : **délègue** à `_UITheme.applyTheme`/`getCurrentTheme` quand `GeoLeaf.UI` est présent (`theme.ts:82-85,104-105`), avec un **fallback** body-class (`theme.ts:33-41,52-56`) seulement si l'UI est absente. Ce n'est pas un second moteur : une façade publique typée.

- **Axe B — multi-thème (couches de carte).** Moteur **`kernel/themes/`** (`ThemeLoader` + `ThemeApplierCore`, kernel « Design B ») : applique des **couches de carte** depuis la config profil et émet **`geoleaf:theme:applied`**. UI = capacité **`theme-selector`**, opt-in : elle charge les thèmes offerts et consomme le moteur par **import direct** (`ThemeApplierCore.applyTheme`) ; l'interface dessine leur liste sous le nom du profil quand il y en a plus d'un (`getOfferedThemes`). Le **thème par défaut** est appliqué au boot par `ThemeEngineModule` (kernel inconditionnel) ; le sélecteur ne fait que **refléter** l'état actif à l'init.

- **Invariant de frontière.** Les deux axes **ne s'appellent jamais** et n'ont **aucun writer DOM concurrent** : `theme-selector` n'écrit jamais la classe `gl-theme-light|dark`, `theme-toggle` ne touche jamais les couches ; événements disjoints (`geoleaf:ui-theme-changed` vs `geoleaf:theme:applied`). Corollaire portage : l'axe A est purement DOM/CSS (engine-agnostique), l'axe B dépend de l'adaptateur de carte (un moteur non-MapLibre réimplémenterait `kernel/themes/`).

---

## Typage & conventions de types

Le core est typé `strict` **sans `any`**. Deux conventions structurent les types :

- **`global.d.ts`** — déclarations ambient canoniques (unique source du namespace `GeoLeafGlobal` + `maplibregl` type-only). Membres typés là où stables, queue `[key: string]: unknown` pour le reste (jamais `any`).
- **Hubs `<module>-types.ts`** — un fichier de types runtime par domaine (vues structurelles : état, adaptateur, entrées de couche). Ex. `geojson/core-types.ts`, `geojson/loader/loader-types.ts`, `adapters/maplibre/maplibre-adapter-types.ts`. Les modules feuilles ne **`import type`** jamais depuis `ui/` (cycle).

**Enforcement** — double cliquet ESLint sur tout `packages/core/src/**` : `no-explicit-any: error` (constante `ANY_HARDENED`) + `no-unsafe-*: error` (type-aware, `parserOptions.projectService`). Un dossier n'est ajouté au cliquet qu'une fois nettoyé et vert — sens unique, jamais retiré.

## Versioning

Le versioning est **indépendant par package publié**. Chaque `packages/*/package.json` est sa **propre source de vérité** ; la version est injectée au build via le token `__GEOLEAF_VERSION__` (`@rollup/plugin-replace` lit `pkg.version`) puis exposée au runtime (`globals/globals.core.ts` → `GeoLeaf._version`). Il n'y a **aucun alignement** monorepo ↔ packages, par conception : `@geoleaf/core` (public) suit son propre SemVer, les plugins le leur.

La version de la **racine du monorepo** (`package.json` racine) est un **identifiant d'orchestration** : la racine est `private:true`, **jamais publiée**, et sa version n'est **pas significative** (elle ne pilote rien — ni build, ni runtime, ni publication). Ne pas chercher à l'aligner sur `core`.

Garde-fou : `npm run versions:check` (`scripts/check-versions.cjs`, étape CI) vérifie semver valide sur chaque package, résolution des dépendances internes, et qu'un package interne `private` (non publié, ex. `@geoleaf/host-runtime`) n'est **jamais** déclaré en `dependencies`/`peerDependencies` d'un consommateur (uniquement `devDependencies` — il est bundlé inline ; sinon `npm install` du consommateur publié casserait).
