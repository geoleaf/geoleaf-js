# GeoLeaf JS

**Applies to:** `@geoleaf/core` v4.x
**License:** MIT
**Description:** A field mapping client built on MapLibre GL JS — one JSON profile defines the whole application, edits are recorded offline and replayed to any server that honours its contracts, and what a page loads at boot is measured and capped. Agnostic of any backend and of any business domain. What it is, and what it is not: [Direction](packages/core/docs/DIRECTION.md).

[![npm version](https://img.shields.io/npm/v/@geoleaf/core.svg)](https://www.npmjs.com/package/@geoleaf/core)
[![npm downloads](https://img.shields.io/npm/dm/@geoleaf/core.svg)](https://www.npmjs.com/package/@geoleaf/core)
[![GitHub license](https://img.shields.io/github/license/geoleaf/geoleaf-js)](LICENSE)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## Quick Start

Get started with GeoLeaf in less than 5 minutes:

### Installation

**Via NPM (recommended — ESM):**

```bash
npm install @geoleaf/core maplibre-gl
```

```javascript
// ES Modules (recommended)
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Core } from "@geoleaf/core";
import "@geoleaf/core/style.css";

// GeoLeaf reads the engine from `globalThis.maplibregl`, which MapLibre 6 no longer sets
Object.assign(globalThis, { maplibregl });

// `mapId` is the id of the container element; `center` is [lat, lng]
Core.init({ mapId: "map", center: [46.5, 2.5], zoom: 6 });
```

> [!NOTE]
> `Core.init()` returns the map adapter, or `null` after logging why — a missing `mapId`, a
> container not found, or no engine on `globalThis.maplibregl`. It creates a map and nothing
> else: an application driven by a JSON profile starts with `GeoLeaf.boot()` instead — see
> [GETTING_STARTED](packages/core/docs/GETTING_STARTED.md).

> [!WARNING]
> Two things that catch people out. `POI` and `Filters` are **not exported** — a POI is now a
> feature of an ordinary GeoJSON layer. And the stylesheet is imported through the declared
> `@geoleaf/core/style.css` subpath: a `@geoleaf/core/dist/…` specifier throws
> `ERR_PACKAGE_PATH_NOT_EXPORTED`, because the `exports` map does not open `dist/`. The list of
> real exports is printed by `npm run gen:api-surface`.
>
> **This does not apply to the CDN URLs further down**, which do carry a `/dist/` segment: a CDN
> serves the tarball flat and reads no `exports` map. Both regimes are detailed under
> [Distribution](#distribution).

**In the browser — self-hosted (recommended):**

This is what the application shipped in this repository does. Copy **all four** MapLibre files from
`node_modules/maplibre-gl/dist/` next to your assets and serve everything from your own origin:
each third-party origin is an availability dependency, a leak of your visitors' IP addresses, and
one more entry in your CSP.

```
vendor/maplibre-gl/
├── maplibre-gl.mjs          the entry point
├── maplibre-gl-shared.mjs   imported by the entry, through a RELATIVE path
├── maplibre-gl-worker.mjs   loaded by `new Worker(url, {type:"module"})`
├── maplibre-gl.css
└── global.mjs               the shim below, which you write
```

The directory must stay **flat and complete**: the three modules reference each other by relative
path. GeoLeaf reads the engine from `globalThis.maplibregl`, which v6 no longer publishes — two
lines put it back:

```javascript
// vendor/maplibre-gl/global.mjs
import * as maplibregl from "./maplibre-gl.mjs";
globalThis.maplibregl = maplibregl;
```

```html
<!-- MapLibre GL JS — ESM since v6; the shim republishes the global -->
<link rel="stylesheet" href="/vendor/maplibre-gl/maplibre-gl.css" />
<script type="module" src="/vendor/maplibre-gl/global.mjs"></script>

<!-- GeoLeaf — ESM -->
<link rel="stylesheet" href="/dist/geoleaf-main.min.css" />
<script type="module" src="/dist/geoleaf.esm.js"></script>
```

Both `<script type="module">` tags execute **in document order** (guaranteed by the HTML spec for
any non-`async` module), so `maplibregl` is in place before GeoLeaf reads it. Adding `async` to
either one breaks that guarantee.

> [!WARNING]
> **Your server must know the MIME type of `.mjs`.** Many configurations only list `js` (nginx,
> for one) and serve the module as `application/octet-stream` — the browser then **refuses to
> execute it**, with nothing else to signal the problem. On nginx: `types { text/javascript mjs; }`.
>
> MapLibre v6 is ESM-only: `maplibre-gl.js` and `maplibre-gl-csp.js` are no longer published at
> all, so there is no non-module fallback to fall back to.

> [!IMPORTANT]
> **Do not forget `dist/chunks/`**: the entry point imports several of them **statically**. Their
> names carry a content hash, so copy the directory — never list the files by hand.

**From a CDN:**

Usable, but add subresource integrity (`integrity` + `crossorigin`) where the tag accepts it.

The URLs below pin GeoLeaf's **major** (`@4`): jsDelivr resolves it to the latest 4.x, so the
recipe stays copy-pasteable and cannot go stale. MapLibre is pinned to the **minor** this
repository tests and the core requires (`maplibre-gl@6.22`); since 6.13 MapLibre publishes its code twice, in the entry and
in the worker, about half again its former weight — see `packages/core/docs/usage-cdn.md` §8. Pin a full version only if
you need byte-for-byte reproducibility — and never write one into prose, which is how this page once
advertised a version the registry had never seen.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>

<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
/>
<script
    type="module"
    src="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js"
></script>
```

> [!WARNING]
> This shim is **inline**, so it requires `'unsafe-inline'` (or a nonce/hash) in your `script-src`.
> The self-hosted recipe above does not, since its shim is a file — one more reason to prefer it.
> `integrity` is in any case inapplicable to an imported module, as the attribute only covers the
> tag itself.

### Your First Map

```html
<!DOCTYPE html>
<html>
    <head>
        <!-- MapLibre GL JS -->
        <link rel="stylesheet" href="/vendor/maplibre-gl/maplibre-gl.css" />
        <!-- GeoLeaf -->
        <link rel="stylesheet" href="/dist/geoleaf-main.min.css" />
        <style>
            #map {
                height: 600px;
            }
        </style>
    </head>
    <body>
        <div id="map"></div>

        <!-- MapLibre GL JS — ESM shim, which puts the `maplibregl` global back -->
        <script type="module" src="/vendor/maplibre-gl/global.mjs"></script>
        <!-- GeoLeaf ESM -->
        <script type="module">
            import GeoLeaf from "/dist/geoleaf.esm.js";

            // Initialize map — `mapId` is the container's id, `center` is [lat, lng]
            GeoLeaf.Core.init({
                mapId: "map",
                center: [46.5, 2.5],
                zoom: 6,
            });
        </script>
    </body>
</html>
```

> [!NOTE]
> **Adding points.** A POI is a feature of an ordinary GeoJSON layer, written with
> `GeoLeaf.Layers.addFeature(layerId, feature)` — which assumes a declared layer, and therefore a
> profile. See the [Quickstart Tutorial](packages/core/docs/QUICKSTART_TUTORIAL.md) then
> [GEOJSON_LAYERS_GUIDE](packages/core/docs/geojson/GEOJSON_LAYERS_GUIDE.md). For interactive
> creation, use the [`@geoleaf-plugins/editor`](packages/plugins/editor/README.md) plugin:
> `GeoLeaf.Editor.AddForm.openAddForm({ lat, lng })`.
>
> The two coordinate orders coexist and are not interchangeable: `map.center` is `[lat, lng]`,
> while the `coordinates` of a GeoJSON feature stay `[lng, lat]`.

### Or describe the map to an AI

[`@geoleaf/mcp`](packages/mcp/README.md) is a Model Context Protocol (MCP) server: from Claude
Desktop, Claude Code or another MCP client, describe a map in your own words, and the AI writes the
GeoLeaf profile, checks it and gives you a link to open it in your browser. It runs on your
computer, and there is nothing to clone:

```bash
npm install --global @geoleaf/mcp
```

Step by step: [in English](https://www.geoleaf.dev/en/mcp.html) ·
[in French](https://www.geoleaf.dev/mcp.html).

---

## What GeoLeaf is for

GeoLeaf is a **field mapping client**: a map application defined by a JSON profile, used on a phone
or a tablet to consult data and to edit it, with or without network. The profile — not the code —
decides what the application is about, which is why GeoLeaf is agnostic of any backend and of any
business domain. It is not a general-purpose GIS library, and it does not try to replace one.

It develops four things, and treats them as the product:

- **Profiles** — one JSON profile defines the whole application: layers, styles, themes,
  taxonomy, modules.
- **The offline write cycle** — an edit is recorded locally, queued, and replayed to the server
  when the network returns, idempotently.
- **Prepared offline** — the data and tiles a field day needs are declared in the profile and
  downloaded ahead of time.
- **The weight budget** — what a page loads at boot is measured and capped.

What it guarantees — scale, devices, authentication, conflicts — and what it deliberately does not
develop: [Direction](packages/core/docs/DIRECTION.md).

---

## Features

### Multi-Profile System

Switch between business contexts, each defined by its own profile — configuration, taxonomy and menu.

### An Interface That Follows the Screen

- Tabs, ribbon, panels beside the map and status bar; on a phone, tabs at the foot and one sheet
- A menu file in the profile chooses the tabs, their order and their names
- One map tool at a time, with its options in the ribbon
- [Compose the menu](packages/core/docs/MENU_GUIDE.md)

### Advanced POI Management

- Category-based organization with icons
- Feature card laid out in JSON
- Search, filters, and clustering
- Add/Edit/Delete with validation

### Dynamic Theming

- Light/Dark mode with system detection, and a choice of palettes
- The map themes of the profile, chosen from one strip
- Layer visibility presets per theme
- CSS custom properties integration

### GeoJSON Layers

- Load multiple GeoJSON layers from configuration
- Style system with multiple presets per layer
- Labels with scale-based visibility
- Interactive shapes with tooltips/popups

### Offline Cache

_(the engine is an in-core capability; the [`@geoleaf-plugins/offline-ui`](packages/plugins/offline-ui/README.md) plugin adds the panel)_

- IndexedDB storage for profiles and data
- Basemap tile caching for offline usage
- Automatic cache management
- Progress tracking and notifications

### Integrated Labels System

- Style-based label configuration
- Scale-dependent visibility
- Dynamic field rendering
- A switch per layer in the layer panel

### Smart Filters

- Category/subcategory filtering
- Tag-based filtering
- Full-text search
- Proximity/radius filtering

### Data Table

- Tabular view of layer features
- Sortable columns
- Export to GeoJSON, CSV, KML, GPX or Excel (XLSX)
- Ticked rows highlighted on the map, or zoomed to

### Security

- XSS protection: escaping and allow-list sanitizing, under a strict Content Security Policy
- Input sanitization
- Safe HTML rendering

---

## Documentation

**[Complete Documentation Index](packages/core/docs/INDEX_CORE.md)** — browse all documentation
organized by category, or read it online at [geoleaf.dev/docs](https://www.geoleaf.dev/docs/).

Usage documentation lives in `packages/core/docs/`; the technical contracts live in
[`docs/specs/`](docs/specs/); the reference material is generated rather than written by hand.

### Getting Started

- **[Getting Started Guide](packages/core/docs/GETTING_STARTED.md)** - Your first map in 5 minutes
- **[User Guide](packages/core/docs/USER_GUIDE.md)** - Complete user documentation (10 sections)
- **[Quickstart Tutorial](packages/core/docs/QUICKSTART_TUTORIAL.md)** - A profile built step by step
- **[Profile JSON Reference](packages/core/docs/PROFILE_JSON_REFERENCE.md)** - Reading guide of a profile's files

### Development

- **[API Reference](packages/core/docs/API_REFERENCE.md)** - Complete API documentation
- **[Contributing Guide](CONTRIBUTING.md)** - Contribution guidelines and standards
- **[Architecture Guide](packages/core/docs/ARCHITECTURE_GUIDE.md)** - System architecture and design patterns
- **[Versioning Policy](packages/core/docs/VERSIONING_POLICY.md)** - Independent per-package versioning

### Guides & References

- **[JSON Schemas](packages/core/docs/schema/)** - Validation schemas for profiles
- **[Compose the menu](packages/core/docs/MENU_GUIDE.md)** - Tabs, functions and settings of the interface
- **[Moving to version 4](packages/core/docs/MIGRATION_V4.md)** - What changes from version 3
- **[Cookbook](packages/core/docs/COOKBOOK.md)** - Practical recipes and solutions
- **[FAQ](packages/core/docs/FAQ.md)** - Frequently asked questions

### Module Documentation

- [Baselayers](packages/core/docs/baselayers/GeoLeaf_Baselayers_README.md) - Basemap management
- [Configuration](packages/core/docs/config/GeoLeaf_Config_README.md) - Profile loading
- [GeoJSON Layers](packages/core/docs/geojson/GEOJSON_LAYERS_GUIDE.md) - Vector layers
- [Labels System](packages/core/docs/labels/GeoLeaf_Labels_README.md) - Map labels
- [Themes](packages/core/docs/PROFILE_JSON_REFERENCE.md) - Theme system (`config/core/themes.json` + `modules.theme-selector`)
- [Offline UI](packages/plugins/offline-ui/docs/OVERVIEW.md) - Panel that prepares a device before going offline
- [Interface](packages/core/docs/ui/GeoLeaf_UI_README.md) - Panels, tools, menu, light and dark
- [View all modules](packages/core/docs/)

---

## Performance Metrics

GeoLeaf is optimized for production performance. Every line below carries the command that measures
it, so nothing here can go stale unnoticed:

- **Bundle Size** — the transitive closure of static imports from the entry point, not the entry
  point alone: `npm run size` (hard budget: the build fails above 300 KB gz, warns at 270).
  MapLibre GL is an `external` peer dependency and sits outside that budget
- **Plugin bundles** — `npm run size:plugins`, one budget per plugin
- **Weight actually served by the shipped application** — `npm run size:app`, measured on
  `deploy/deploy-core/` and `deploy/deploy-full/` after the deploy output is regenerated
- **Browser Support**: Chrome 94+, Firefox 93+, Safari 16.4+, Edge 94+ — **set by the mandatory
  `maplibre-gl` peer, not by our own compilation target**. Measured on 2026-08-27: the shipped
  `maplibre-gl@6.5` bundle contains static blocks, `??=`, `?.` and `??`. A browser below that
  floor renders no map, hence no application.
  ⚠️ This line read "Chrome 90+, Firefox 88+, Safari 14+, Edge 90+ — derived from the `ES2022`
  compilation target". The derivation was the wrong one: our bundles are the LOOSER of the two
  constraints — their effective syntax floor is `?.`/`??`, i.e. Chrome 80 — so deriving support
  from them understated the real requirement by fourteen Chrome versions. A support matrix is set
  by the strictest link in the chain, and here that link is a dependency
- **Offline** — an in-core capability, enabled per profile; what the browser actually executes at
  boot is measured by `node scripts/verify-e2e-coverage.cjs`

### Code Quality

- **Test Coverage**: gated per package, ratcheted upwards only — `npm run test:coverage:all` (Vitest + Istanbul), plus Playwright E2E
- **Security**: XSS protection, input sanitization, CSP headers — the surface is guarded by
  `scripts/audit-innerhtml.cjs` and the ESLint `security/*` rules
- **TypeScript**: strict mode, with definitions published alongside the package. Typing coverage of
  the global namespace is not yet complete (a trailing `[key: string]: unknown` remains); progress
  is measured by `node scripts/check-namespace-typing-coverage.cjs`
- **ESLint**: `npm run lint` — zero warnings is the pass condition

---

## Architecture

GeoLeaf is developed in a **Turborepo monorepo** (GeoLeaf-Js). The core library lives in
`packages/core/`; the published plugins live under `packages/plugins/`, and the shared libraries
under `packages/libs/`.

```
GeoLeaf-Js/
├── apps/
│   └── geoleaf-app/          # The deployable app — single source of the deploy variants
├── packages/
│   ├── core/                 # @geoleaf/core (MIT) — the library
│   │   └── src/              # kernel/, capabilities/, api/, app/, presets/, …
│   ├── plugins/              # The published plugins (@geoleaf-plugins/*)
│   ├── libs/                 # field-renderer, host-runtime, profile-kit, profile-bundle
│   ├── mcp/                  # @geoleaf/mcp — profiles written with an AI
│   └── build-config/         # Shared build configuration (private)
├── profiles/                 # Business profiles (JSON)
├── deploy/                   # Generated deploy variants — npm run build:deploy
├── e2e/                      # Playwright E2E tests
└── scripts/                  # Build, CI and verification scripts
```

The tree above is a summary. The authoritative one is **generated and gated**: `npm run docs:tree`
writes `docs/reference/ARBORESCENCE_QUALIFIEE.md`, and `ci:local` fails when it drifts. The shipped
package list comes from `npm run versions:check`.

See [Architecture Guide](packages/core/docs/ARCHITECTURE_GUIDE.md) for structure and design details.

---

## Use Cases

### Editing in the field

Consult a dataset on the move, edit points, lines and polygons, attach photos, and keep
working without network: edits wait in a local queue and reach the server when it comes back.

### Demonstration profiles

The repository ships five demonstration profiles — `metropole` (the default), `reunion`, `guyane`,
`monde` and `europe` — to show the profile model at work on open public data: joined tables, time
series, maps played date by date, live layers, relief, clusters, circuits, offline preparation. They are showcases, not the
product's target; what each one shows is listed in [`profiles/README.md`](profiles/README.md).

---

## Configuration

GeoLeaf uses a **profile-based configuration system** with JSON files:

### Application configuration (`profiles/geoleaf.config.json`)

Which profile to load, and the app-wide capabilities (`modules.*`):

```jsonc
{
    "debug": false,
    "data": {
        "activeProfile": "metropole",
        "profilesBasePath": "../profiles", // relative to THIS file
    },
    "modules": {
        "profile-switcher": { "enabled": true },
        // … branding, pwa, theme-palette, language-switcher
    },
}
```

### Profile configuration (`profiles/reunion/profile.json`)

> [!WARNING]
> **Sub-configurations do NOT live at the root of the profile.** `profile.json` is a manifest that
> **routes** them through `Files`. An example that puts `layers`, `ui` or `basemaps` at the root
> loads nothing — and reports no error.

```jsonc
{
    "id": "reunion",
    "label": "La Réunion — une île verticale",
    "displayLabel": "Réunion",
    "icon": "🌋",
    "version": "1.0.0",
    "map": {
        "bounds": [/* … */],
        "initialMaxZoom": 14,
    },
    "Files": {
        "themesFile": "config/core/themes.json",
        "layersFile": "config/core/layers.json",
        "basemapsFile": "config/core/basemaps.json",
        "uiFile": "config/core/ui.json",
        "featuresFile": "config/core/features.json",
        "menuFile": "config/core/menu.json",
        "modules": {
            "legend": "config/plugins/legend.json",
            "filter": "config/plugins/filter.json",
            // … one entry per configured capability or plugin
        },
    },
}
```

**The exhaustive key inventory is generated, not written** — see
[`PROFILE_SCHEMA_REFERENCE.md`](docs/reference/PROFILE_SCHEMA_REFERENCE.md), produced by
`npm run gen:profile-schema` from the schemas in `profiles/schemas/`. Reading guide:
[Profile JSON Reference](packages/core/docs/PROFILE_JSON_REFERENCE.md).

---

## Development

### Prerequisites

- Node.js 22.22.3 or later, and npm (workspaces are required)
- Modern browser with ES2022+ support

### Setup

```bash
# Clone repository
git clone https://github.com/geoleaf/geoleaf-js.git
cd geoleaf-js

# Install dependencies
npm install

# Build all packages
npm run build

# Run unit tests (Vitest)
npm run test:vitest

# Run E2E tests (Playwright)
npm run test:e2e

# Lint code
npm run lint
```

### Project Scripts

- `npm run build` - Build all packages (Turborepo)
- `npm run build:core` - Build @geoleaf/core only
- `npm run test:vitest` - Run unit tests (Vitest, all packages)
- `npm run test:vitest:coverage` - Unit tests with Istanbul coverage
- `npm run test:e2e` - Run E2E tests (Playwright)
- `npm run lint` - Lint all packages
- `npm run build:deploy` - Build deploy variants

---

## Distribution

### NPM Package

```bash
npm install @geoleaf/core
```

```javascript
import { Core } from "@geoleaf/core";
import "@geoleaf/core/style.css";
```

> [!IMPORTANT]
> **There are two resolution regimes, and they must not be confused.** An `import` (bundler, Node,
> TypeScript) goes through the package's `exports` map: only the subpaths it declares exist, and
> `@geoleaf/core/dist/…` throws `ERR_PACKAGE_PATH_NOT_EXPORTED` — the stylesheet is called
> `@geoleaf/core/style.css`. A **CDN URL**, on the other hand, resolves nothing at all: jsDelivr and
> unpkg serve the tarball **flat** and ignore the `exports` map, so
> `…/@geoleaf/core@4/dist/geoleaf.esm.js` stays valid. Both forms below are therefore
> correct **each within its own regime**; aligning the CDN URLs on `./style.css` would break them.
>
> The list of subpaths that are actually open:
> `node -p "Object.keys(require('@geoleaf/core/package.json').exports).join('\n')"`.

### CDN (jsDelivr)

`@4` pins the major and resolves to the latest 4.x; `maplibre-gl@6.22` beside it is the minor this
repository tests, and the minimum the core requires.
`npm view @geoleaf/core version` prints what the registry currently serves.

```html
<!-- MapLibre GL JS — peer dependency, to load BEFORE GeoLeaf -->
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.css" />
<script type="module">
    import * as maplibregl from "https://cdn.jsdelivr.net/npm/maplibre-gl@6.22/dist/maplibre-gl.mjs";
    globalThis.maplibregl = maplibregl;
</script>

<link
    rel="stylesheet"
    href="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf-main.min.css"
/>
<script
    type="module"
    src="https://cdn.jsdelivr.net/npm/@geoleaf/core@4/dist/geoleaf.esm.js"
></script>
```

---

## Testing

- **Unit tests:** Vitest (ESM, Istanbul coverage) — the installed version is declared in the root
  `devDependencies` rather than restated here
- **E2E tests:** Playwright — Chromium, plus bounded WebKit projects for the editor and form specs, named one by one in `playwright.config.js`
- **Coverage:** per-package thresholds, gated and ratcheted upwards only — `npm run test:coverage:all`

```bash
npm run test:vitest              # Run all unit tests
npm run test:vitest:coverage     # Generate coverage report
npm run test:e2e                 # E2E tests
```

---

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) for:

- Code standards and conventions
- Branch naming and PR process
- Testing requirements
- Documentation guidelines

---

## License & Legal

**License:** MIT (Open Source)

GeoLeaf Core is released under the **MIT License** — free for commercial and personal use.

- **Plugins:** the optional packages under the `@geoleaf-plugins/*` scope are MIT too, versioned
  independently. Each ships its own `LICENSE` and its own documentation.
- See [LICENSE](LICENSE) for the complete license text
- See [NOTICE.md](packages/core/docs/NOTICE.md) for core vs modules and third-party attributions

### Using GeoLeaf

**You can:**

- Use in commercial projects
- Modify and redistribute
- Use for private projects
- Include in open source projects

**You must:**

- Include license and copyright notice
- Document changes

**You cannot:**

- Hold the author liable
- Use the author's name for endorsement

---

## Credits

### Built With

- [MapLibre GL JS](https://maplibre.org/) - WebGL-based interactive maps
- [Turf.js](https://turfjs.org/) - Geospatial analysis
- TypeScript (ES2022, strict mode)

### Maintainers

- **Lead Developer:** Mattieu Pottier

---

## Support

- **Documentation:** [docs/](packages/core/docs/)
- **Issues:** [GitHub Issues](https://github.com/geoleaf/geoleaf-js/issues)

---

## License

GeoLeaf Core is released under the MIT License.
(c) 2026 Mattieu Pottier

For licensing details, see [NOTICE.md](packages/core/docs/NOTICE.md).

---

See [CHANGELOG.md](CHANGELOG.md) for version history.
