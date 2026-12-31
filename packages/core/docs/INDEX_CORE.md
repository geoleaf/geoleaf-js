---
title: "GeoLeaf Core — Documentation Index"
description: "Index of the @geoleaf/core documentation: guides, configuration, API reference and the page of each module."
---

# GeoLeaf Core — Documentation Index

**Package:** `@geoleaf/core`
**Applies to:** `@geoleaf/core` v4.x
**License:** MIT

Documentation for the **GeoLeaf Core** library (MIT only). This index covers the public core package only. Each plugin ships its own documentation in its npm package. For available plugins, visit [geoleaf.dev](https://geoleaf.dev).

---

## Quick links

| Document                                                | Description                                      |
| ------------------------------------------------------- | ------------------------------------------------ |
| [Getting Started](GETTING_STARTED.md)                   | Installation and first map                       |
| [Quickstart Tutorial](QUICKSTART_TUTORIAL.md)           | End-to-end project (store locator)               |
| [User Guide](USER_GUIDE.md)                             | Complete feature documentation                   |
| [Profile JSON Reference](PROFILE_JSON_REFERENCE.md)     | Reading guide of a profile's files               |
| [API Reference](API_REFERENCE.md)                       | Public API — facades & ESM exports               |
| [Architecture Guide](ARCHITECTURE_GUIDE.md)             | Design, boot sequence, modules                   |
| [Direction](DIRECTION.md)                               | What GeoLeaf is for, and what it guarantees      |
| [Plugin Development Guide](PLUGIN_DEVELOPMENT_GUIDE.md) | Plugin pattern, for repository contributors      |
| Connector Guide → shipped by the plugin                 | HTTP authentication (@geoleaf-plugins/connector) |
| [Contributing](CONTRIBUTING.md)                         | Contribution guidelines                          |

---

## User & configuration

- [Getting Started](GETTING_STARTED.md) — Installation, two initialization modes, first steps
- [Quickstart Tutorial](QUICKSTART_TUTORIAL.md) — Complete end-to-end project with a profile
- [User Guide](USER_GUIDE.md) — Features and usage
- [Profile JSON Reference](PROFILE_JSON_REFERENCE.md) — Schema and fields (120+ parameters)
- [Plugin Configuration Guide](PLUGIN_CONFIGURATION_GUIDE.md) — The profile keys each plugin reads
- [CDN / ESM usage](usage-cdn.md) — NPM and CDN integration
- [FAQ](FAQ.md) — Common questions and troubleshooting
- [Cookbook](COOKBOOK.md) — Practical recipes
- [Accessibility](ACCESSIBILITY.md) — integrator guide: what GeoLeaf does, what stays yours, statement templates — not conformant, audit to come
- [PWA](pwa.md) — Progressive Web App: configuration, deployment, install prompt

---

## Developer

- [Architecture Guide](ARCHITECTURE_GUIDE.md) — Boot sequence, in-core capabilities, plugin registry
- [Direction](DIRECTION.md) — What GeoLeaf is for, what it is not, and what it guarantees
- [Plugin Development Guide](PLUGIN_DEVELOPMENT_GUIDE.md) — The plugin pattern, for contributors inside the repository (ESM pattern, globalThis bridge, PluginRegistry)
- Connector Guide — Transparent HTTP authentication with @geoleaf-plugins/connector (MIT). **The guide is not part of this package**: it ships with the plugin package, at `docs/CONNECTOR_GUIDE.md` (repository: `packages/plugins/connector/docs/CONNECTOR_GUIDE.md`)
- [Contributing](CONTRIBUTING.md) — Monorepo workflow, conventions, TSDoc
- [Versioning Policy](VERSIONING_POLICY.md) — SemVer policy
- [Performance Metrics](PERFORMANCE_METRICS.md) — Runtime metrics

---

## API reference

- **[API Reference](API_REFERENCE.md)** — Named ESM exports, public facades and the global namespace
- **[Events API](EVENTS_API.md)** — Event bus, event types
- **[Compose the menu](MENU_GUIDE.md)** — The tabs, functions and settings of the interface, with three examples
- **[Moving to version 4](MIGRATION_V4.md)** — What a profile, a stylesheet, a page or a plugin changes
- **[Menu functions](MENU_FUNCTIONS.md)** — Identifiers a menu file can place, generated from the code
- **[Notifications API](notifications/NOTIFICATIONS_API.md)** — Notification system API
- **TypeDoc (generated)** — Run `npm run docs:api` in `packages/core` to generate locally at `packages/core/docs/api/`

---

## Module documentation

### Core modules

| Module                | README                                                                                       | Version |
| --------------------- | -------------------------------------------------------------------------------------------- | ------- |
| Core                  | [core/GeoLeaf_core_README.md](core/GeoLeaf_core_README.md)                                   | v4.x    |
| Layers (feature data) | [API_REFERENCE.md](API_REFERENCE.md#layers--feature-data)                                    | v4.x    |
| GeoJSON Layers        | [geojson/GEOJSON_LAYERS_GUIDE.md](geojson/GEOJSON_LAYERS_GUIDE.md)                           | v4.x    |
| MVT / Vector Tiles    | [geojson/MVT_GUIDE.md](geojson/MVT_GUIDE.md)                                                 | v4.x    |
| UI                    | [ui/GeoLeaf_UI_README.md](ui/GeoLeaf_UI_README.md)                                           | v4.x    |
| UI Controls           | [ui/GeoLeaf_UI_Controls_README.md](ui/GeoLeaf_UI_Controls_README.md)                         | v4.x    |
| UI Components         | [ui/GeoLeaf_UI_Components_README.md](ui/GeoLeaf_UI_Components_README.md)                     | v4.x    |
| Cache Button          | [ui/cache-button.md](ui/cache-button.md)                                                     | v4.x    |
| Breakpoints           | [ui/BREAKPOINTS.md](ui/BREAKPOINTS.md)                                                       | v4.x    |
| Permalink             | [ui/PERMALINK.md](ui/PERMALINK.md)                                                           | v4.x    |
| Table                 | [table/GeoLeaf_Table_README.md](table/GeoLeaf_Table_README.md)                               | v4.x    |
| Legend                | [legend/GeoLeaf_Legend_README.md](legend/GeoLeaf_Legend_README.md)                           | v4.x    |
| LayerManager          | [layer-manager/GeoLeaf_LayerManager_README.md](layer-manager/GeoLeaf_LayerManager_README.md) | v4.x    |
| Baselayers            | [baselayers/GeoLeaf_Baselayers_README.md](baselayers/GeoLeaf_Baselayers_README.md)           | v4.x    |
| Labels                | [labels/GeoLeaf_Labels_README.md](labels/GeoLeaf_Labels_README.md)                           | v4.x    |
| Label Button Manager  | [labels/LABEL_BUTTON_MANAGER.md](labels/LABEL_BUTTON_MANAGER.md)                             | v4.x    |
| Config                | [config/GeoLeaf_Config_README.md](config/GeoLeaf_Config_README.md)                           | v4.x    |
| Config Layers         | [config/LAYER_CONFIG.md](config/LAYER_CONFIG.md)                                             | v4.x    |
| Taxonomy (symbols)    | [API_REFERENCE.md](API_REFERENCE.md#taxonomy--the-point-symbol)                              | v4.x    |
| Config Scale          | [config/SCALE_CONFIG.md](config/SCALE_CONFIG.md)                                             | v4.x    |
| Data Normalizer       | [config/data-normalizer.md](config/data-normalizer.md)                                       | v4.x    |
| Rich side panel       | [config/rich-side-panel.md](config/rich-side-panel.md)                                       | v4.x    |
| Helpers               | [helpers/GeoLeaf_Helpers_README.md](helpers/GeoLeaf_Helpers_README.md)                       | v4.x    |
| Validators            | [validators/GeoLeaf_Validators_README.md](validators/GeoLeaf_Validators_README.md)           | v4.x    |
| Errors                | [errors/GeoLeaf_Errors_README.md](errors/GeoLeaf_Errors_README.md)                           | v4.x    |
| Security              | [security/GeoLeaf_Security_README.md](security/GeoLeaf_Security_README.md)                   | v4.x    |
| Security Contract     | [security/SECURITY_CONTRACT.md](security/SECURITY_CONTRACT.md)                               | v4.x    |
| Security Guide (CSP)  | [SECURITY.md](SECURITY.md)                                                                   | v4.x    |
| Log                   | [log/GeoLeaf_Logging_README.md](log/GeoLeaf_Logging_README.md)                               | v4.x    |
| Utils                 | [utils/GeoLeaf_Utils_README.md](utils/GeoLeaf_Utils_README.md)                               | v4.x    |
| Constants             | [constants/GeoLeaf_Constants_README.md](constants/GeoLeaf_Constants_README.md)               | v4.x    |
| Performance           | [performance/PERFORMANCE_ARCHITECTURE.md](performance/PERFORMANCE_ARCHITECTURE.md)           | v4.x    |
| CSS Animations        | [performance/CSS_ANIMATION_OPTIMIZATION.md](performance/CSS_ANIMATION_OPTIMIZATION.md)       | v4.x    |

### Schema

| Topic   | Document                             | Version |
| ------- | ------------------------------------ | ------- |
| Schemas | [schema/README.md](schema/README.md) | v4.x    |

### Legal

| Document               | Description                          |
| ---------------------- | ------------------------------------ |
| [NOTICE.md](NOTICE.md) | Third-party notices and attributions |

---

## Plugins

Every `@geoleaf-plugins/*` package is MIT and published on npmjs.org. Each one ships its own
documentation, which is **not** duplicated here. Two of them are cited throughout this one:

- **@geoleaf-plugins/connector** — Transparent HTTP authentication (fetch interception, JWT, login modal). Documentation: `packages/plugins/connector/README.md` and `packages/plugins/connector/docs/CONNECTOR_GUIDE.md`, both shipped by the plugin package

- **@geoleaf-plugins/offline-ui** — The interface of the offline engine: download window, cache button, queue. The engine itself is in the core

For plugin configuration inside a profile: [PLUGIN_CONFIGURATION_GUIDE.md](PLUGIN_CONFIGURATION_GUIDE.md)
