# @geoleaf/core

**Applies to:** `@geoleaf/core` v4.x · **License:** MIT

A field mapping client built on **MapLibre GL JS**, agnostic of any backend and of any business
domain. A JSON profile defines the whole application — GeoJSON layers, styles, themes, taxonomy —
with no application-side development, and edits made without network are recorded and replayed to
any server that honours its contracts. What it is, and what it is not:
[Direction](https://www.geoleaf.dev/docs/DIRECTION.html).

[![npm version](https://img.shields.io/npm/v/@geoleaf/core.svg)](https://www.npmjs.com/package/@geoleaf/core)
[![npm downloads](https://img.shields.io/npm/dm/@geoleaf/core.svg)](https://www.npmjs.com/package/@geoleaf/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D22.13-brightgreen)](https://nodejs.org/)

> **Note** — This file is a shop window, not a reference. It covers installation, a minimal example
> and the entry points. Everything else lives on
> [geoleaf.dev/docs](https://www.geoleaf.dev/docs/).

---

## Installation

```bash
npm install @geoleaf/core maplibre-gl
```

`maplibre-gl` is a **peerDependency** (`^6.22.0`): the engine stays outside the bundle, and **you**
supply it. **ESM only** on both sides — no UMD, no CommonJS, for GeoLeaf as for MapLibre since its
v6. Compilation target: **ES2022**.

The package declares `engines.node`, so `npm install` warns on a Node version that is too old and
fails under `engine-strict`. The exact range: `npm view @geoleaf/core engines` for the published
package, or `node -p "require('@geoleaf/core/package.json').engines.node"` for the one you
installed.

```javascript
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Core } from "@geoleaf/core";
import "@geoleaf/core/style.css";

// GeoLeaf reads the engine from `globalThis.maplibregl`, which MapLibre 6 no longer sets
Object.assign(globalThis, { maplibregl });

// `mapId` is the container's id; `center` is [lat, lng] — the `coordinates` of a GeoJSON
// feature stay [lng, lat]
Core.init({ mapId: "map", center: [46.5, 2.5], zoom: 6 });
```

`Core.init()` returns the map adapter, or `null` after logging why: a missing `mapId`, a container
not found, or no engine on `globalThis.maplibregl`.

> **Warning** — The stylesheet is imported through the declared `@geoleaf/core/style.css` subpath.
> A `@geoleaf/core/dist/…` specifier throws `ERR_PACKAGE_PATH_NOT_EXPORTED` — the `exports` map
> does not open `dist/`. Served URLs, on the other hand, point at files rather than package
> subpaths.

**In the browser — self-hosted:**

GeoLeaf reads the engine from `globalThis.maplibregl`, which v6 no longer publishes. Two lines put
it back, in a file placed next to the copied modules:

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

Copy **all four files** from `node_modules/maplibre-gl/dist/` — `maplibre-gl.mjs`,
`maplibre-gl-shared.mjs`, `maplibre-gl-worker.mjs` and `maplibre-gl.css` — into a **flat**
directory: the three modules reference each other by relative path.

> **Warning** — Your server must know the MIME type of `.mjs`. Many configurations only list `js`
> and serve the module as `application/octet-stream`, which makes the browser refuse to execute it.
> MapLibre v6 is ESM-only and no longer publishes any classic bundle, so there is no non-module
> fallback.

CDN usage, and why `dist/chunks/` must be copied:
[CDN / NPM usage](https://www.geoleaf.dev/docs/usage-cdn.html).

---

## What the package exposes

The named exports of the ESM entry point:

`Core` · `GeoLeafAPI` · `UI` · `LayerManager` · `Baselayers` · `Helpers` · `Validators` ·
`Events` · `Log` · `Errors` · `CONSTANTS` · `Utils` · `Config` · `applyCssText` · `Legend` ·
`Permalink` · `Share` · `Notifications` · `PWA`, plus the API submodules (`APIController`,
`PluginRegistry`, `CapabilityRegistry`, `BootInfo`, `showBootInfo`…).

> **Important** — `POI`, `Filters`, `Route` and `Table` are no longer exported. A POI is now a
> feature of an ordinary GeoJSON layer, read and written through `GeoLeaf.Layers.*`; `Table` moved
> out into its own plugin.

Full signatures live at [geoleaf.dev/docs/api/](https://www.geoleaf.dev/docs/api/) (TypeDoc).

The package also declares public subpaths — `./kernel`, `./globals`, `./helpers`, `./boot`,
`./facades/*`, `./capabilities/*`, `./contracts/*`, `./presets/*` — documented in the
[Architecture Guide](https://www.geoleaf.dev/docs/ARCHITECTURE_GUIDE.html), and `./schemas`, below.

### Validating a profile

The JSON Schemas that judge a profile's files ship with the package, at
`@geoleaf/core/schemas/<name>.schema.json`, and TypeScript types generated from them at
`@geoleaf/core/schemas` (`type`-only). No schema describes a whole profile: each file validates
alone — `profile.json` against `profile`, `config/core/ui.json` against `ui`,
`layers/<id>/<id>_config.json` against `layer-config`, and so on.

```ts
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Ajv } from "ajv";
import type { GeoLeafProfile } from "@geoleaf/core/schemas";

const require = createRequire(import.meta.url);
const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
const validateProfile = ajv.compile(
    JSON.parse(readFileSync(require.resolve("@geoleaf/core/schemas/profile.schema.json"), "utf8"))
);

const profile: GeoLeafProfile = JSON.parse(
    readFileSync("profiles/my-profile/profile.json", "utf8")
);
if (!validateProfile(profile)) console.error(validateProfile.errors);
```

The types are an upper bound of the schemas — the verdict belongs to the schemas. Which schema
judges which file, and the editor setup:
[JSON Schema documentation](https://www.geoleaf.dev/docs/schema/README.html).

---

## Security

The recommended Content Security Policy, the security architecture and the disclosure process are
in the [Security guide](https://www.geoleaf.dev/docs/SECURITY.html).

On a page that enforces Trusted Types (`require-trusted-types-for 'script'`), the core parses
markup and XML only through its own policy, **`geoleaf-core`**. List it in the page's directive
(`trusted-types geoleaf-core <your policies>`). When it is not listed, the core falls back to plain
strings, without throwing or logging, and the page's `default` policy decides. What the policy does
not cover is listed in the guide.

---

## Documentation

The full documentation is published at **[geoleaf.dev/docs](https://www.geoleaf.dev/docs/)**. It is
not shipped inside the npm tarball, which carries only `dist/`, this README, the licence and
`THIRD_PARTY_LICENSES.txt`.

| To…                                        | Read                                                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| know what GeoLeaf is for                   | [Direction](https://www.geoleaf.dev/docs/DIRECTION.html)                                              |
| get started in 5 minutes                   | [Getting Started](https://www.geoleaf.dev/docs/GETTING_STARTED.html)                                  |
| follow a step-by-step tutorial             | [Quickstart Tutorial](https://www.geoleaf.dev/docs/QUICKSTART_TUTORIAL.html)                          |
| learn the full usage                       | [User Guide](https://www.geoleaf.dev/docs/USER_GUIDE.html)                                            |
| configure a profile                        | [Profile JSON Reference](https://www.geoleaf.dev/docs/PROFILE_JSON_REFERENCE.html)                    |
| choose the tabs and the buttons            | [Compose the menu](https://www.geoleaf.dev/docs/MENU_GUIDE.html)                                      |
| move from version 3                        | [Moving to version 4](https://www.geoleaf.dev/docs/MIGRATION_V4.html)                                 |
| configure a plugin                         | [Plugin Configuration](https://www.geoleaf.dev/docs/PLUGIN_CONFIGURATION_GUIDE.html)                  |
| look up the API                            | [API Reference](https://www.geoleaf.dev/docs/API_REFERENCE.html)                                      |
| look up the events                         | [Events API](https://www.geoleaf.dev/docs/EVENTS_API.html)                                            |
| understand the architecture and boot order | [Architecture Guide](https://www.geoleaf.dev/docs/ARCHITECTURE_GUIDE.html)                            |
| contribute a plugin to the repository      | [Plugin Development](https://www.geoleaf.dev/docs/PLUGIN_DEVELOPMENT_GUIDE.html)                      |
| find recipes                               | [Cookbook](https://www.geoleaf.dev/docs/COOKBOOK.html) · [FAQ](https://www.geoleaf.dev/docs/FAQ.html) |
| review security                            | [Security](https://www.geoleaf.dev/docs/SECURITY.html)                                                |
| review accessibility                       | [Accessibility](https://www.geoleaf.dev/docs/ACCESSIBILITY.html)                                      |
| read the version history                   | [Changelog](https://www.geoleaf.dev/docs/CHANGELOG.html)                                              |
| read the versioning policy                 | [Versioning Policy](https://www.geoleaf.dev/docs/VERSIONING_POLICY.html)                              |

---

## Plugins

The core is standalone and tree-shakeable: it **never** imports a plugin. The `@geoleaf-plugins/*`
packages are all MIT, each with its own version and its own documentation.

Browse the published list on npm:
[`@geoleaf-plugins`](https://www.npmjs.com/search?q=%40geoleaf-plugins).

Plugins are first-party: they are written in the GeoLeaf repository, against build tooling that is
not published. Writing one outside it is not a supported path — see
[Direction](https://www.geoleaf.dev/docs/DIRECTION.html).

---

## Licence

**MIT**, with no exception — for the core as for every plugin. Full text in [`LICENSE`](LICENSE);
the licenses of the third-party code the bundle carries in
[`THIRD_PARTY_LICENSES.txt`](THIRD_PARTY_LICENSES.txt); attributions (including MapLibre GL JS,
BSD-3-Clause, a peer dependency) in [NOTICE](https://www.geoleaf.dev/docs/NOTICE.html).

Commercial use, modification and redistribution are permitted, provided the licence notice is kept
and changes are documented.

---

## Support

- **Documentation** — [geoleaf.dev/docs](https://www.geoleaf.dev/docs/)
- **Issues** — [GitHub](https://github.com/geoleaf/geoleaf-js/issues)
- **Contributing** — [Contributing guide](https://www.geoleaf.dev/docs/CONTRIBUTING.html)

© 2026 Mattieu Pottier
