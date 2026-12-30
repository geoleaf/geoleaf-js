---
title: "GeoLeaf — Plugin development guide (repository contributors)"
---

# GeoLeaf — Plugin development guide (repository contributors)

**Package:** `@geoleaf/core`

::: warning
**Plugins are first-party.** This guide is for contributors working **inside the GeoLeaf
repository**, where `npm run create:plugin` scaffolds a package against the repository's own build
tooling, which is not published. Writing a plugin outside the repository is not a supported path —
see [Direction](DIRECTION.md). What follows is the pattern every plugin of the repository follows.
:::

---

## Overview

A GeoLeaf plugin is an ESM npm package that:

1. Is imported **after** the GeoLeaf core
2. Extends the `GeoLeaf.*` namespace through the `globalThis` bridge
3. Registers itself in `GeoLeaf.plugins` through `GeoLeaf.plugins.register()`

The system is deliberately simple: no base class, no framework — a single entry file is enough.

**Reference:** the reference plugins (`@geoleaf-plugins/connector`, `@geoleaf-plugins/editor`, `@geoleaf-plugins/offline-ui`) all follow the same pattern.

---

## Prerequisites

- Node.js ≥ 22
- `@geoleaf/core` in `peerDependencies`
- Pure ESM is mandatory: `"type": "module"` in `package.json`
- No `require()`, no `module.exports`

---

## Minimal structure

```
my-plugin/
├── package.json
├── rollup.config.js        ← ESM build
└── src/
    └── entry.ts            ← single entry point
```

### package.json

```json
{
    "name": "@geoleaf-plugins/my-plugin",
    "version": "1.0.0",
    "type": "module",
    "main": "./dist/my-plugin.js",
    "module": "./dist/my-plugin.js",
    "exports": {
        ".": "./dist/my-plugin.js"
    },
    "peerDependencies": {
        "@geoleaf/core": "^3.0.0"
    },
    "devDependencies": {
        "@geoleaf/core": "^3.0.0",
        "rollup": "^4.0.0",
        "typescript": "^5.0.0"
    }
}
```

### rollup.config.js

```js
import { defineConfig } from "rollup";
import typescript from "@rollup/plugin-typescript";

export default defineConfig({
    input: "src/entry.ts",
    output: {
        file: "dist/my-plugin.js",
        format: "esm",
    },
    plugins: [typescript()],
    external: ["@geoleaf/core"],
});
```

---

## Entry pattern

The `src/entry.ts` file follows a three-step pattern.

### Step 1 — Internal imports

```typescript
// Import your internal modules (they run at import time)
import "./my-feature.js";
import { MyService } from "./my-service.js";
```

### Step 2 — Bridge to the GeoLeaf namespace

```typescript
// Reach the global GeoLeaf namespace (without importing the core — avoids circular dependencies)
const _g = globalThis as {
    GeoLeaf?: {
        _version?: string;
        plugins?: {
            register(
                name: string,
                opts: {
                    version?: string;
                    requires?: string[];
                    optional?: string[];
                    label?: string;
                    healthCheck?: () => boolean;
                }
            ): void;
        };
        // Declare here whatever you are about to add
        MyPlugin?: { myMethod(): void };
    };
};

// Add your API onto GeoLeaf.*
if (_g.GeoLeaf) {
    _g.GeoLeaf.MyPlugin = {
        myMethod: MyService.myMethod.bind(MyService),
    };
}
```

### Step 3 — Registration in PluginRegistry

```typescript
if (_g.GeoLeaf?.plugins?.register) {
    _g.GeoLeaf.plugins.register("my-plugin", {
        version: _g.GeoLeaf._version, // core version (for compatibility)
        requires: [], // required plugins (e.g. ["routing"])
        optional: [], // optional plugins
        label: "My Plugin (description)",
        healthCheck: () => !!_g.GeoLeaf?.MyPlugin?.myMethod,
    });
}
```

---

## Full example: a "Hello World" plugin

```typescript
// src/entry.ts

interface GeoLeafGlobal {
    _version?: string;
    plugins?: {
        register(
            name: string,
            opts: {
                version?: string;
                requires?: string[];
                optional?: string[];
                label?: string;
                healthCheck?: () => boolean;
            }
        ): void;
    };
    Hello?: {
        greet(name: string): string;
        version: string;
    };
}

const _g = globalThis as { GeoLeaf?: GeoLeafGlobal };

// --- Implementation ---
const HelloService = {
    greet(name: string): string {
        return `Hello, ${name}! From GeoLeaf Hello plugin.`;
    },
    version: "1.0.0",
};

// --- Bridge ---
if (_g.GeoLeaf) {
    _g.GeoLeaf.Hello = HelloService;
}

// --- Registration ---
if (_g.GeoLeaf?.plugins?.register) {
    const coreVersion = _g.GeoLeaf._version;
    _g.GeoLeaf.plugins.register("hello", {
        // `version` is optional on both sides: under `exactOptionalPropertyTypes`, an ABSENT
        // key and a key present but holding `undefined` are no longer interchangeable.
        // Insert it conditionally rather than propagating the `undefined`.
        ...(coreVersion !== undefined && { version: coreVersion }),
        label: "Hello Plugin (example)",
        healthCheck: () => typeof _g.GeoLeaf?.Hello?.greet === "function",
    });
}
```

**Use from the application:**

```js
import "@geoleaf/core";
import "@my-scope/hello-plugin";

// Check that it is loaded
GeoLeaf.plugins.isLoaded("hello"); // → true

// Use the API
GeoLeaf.Hello.greet("World"); // → "Hello, World! From GeoLeaf Hello plugin."
```

### Giving it a button and a panel

A plugin declares **functions**; the interface draws the buttons, at every width, and a profile places
them by their identifier in its [menu file](MENU_GUIDE.md). A function opens a panel, starts a tool of
the map, or emits an action.

```js
GeoLeaf?.I18n?.registerDict?.({
    en: { "hello.panel": "Greetings" },
    fr: { "hello.panel": "Salutations" },
});

const panel = document.createElement("div");
panel.id = "hello-panel";
panel.textContent = "Hello!";

GeoLeaf?.UI?.registerPanelPane?.({
    id: "hello",
    labelKey: "hello.panel",
    selector: "#hello-panel",
    // Called just before the panel is shown: the interface then takes the element where it is.
    onOpen: () => {
        if (!panel.isConnected) document.body.append(panel);
    },
});

GeoLeaf?.registry?.register?.({
    id: "hello",
    ui: {
        functions: [
            {
                id: "hello.panel",
                labelKey: "hello.panel",
                icon: "layers",
                kind: "panel",
                zone: "explore",
                opens: "hello",
                profileKey: "modules.hello.showButton",
            },
        ],
    },
});
```

- **Before `GeoLeaf.boot()`.** A module registered later is kept, and drawn at the next start.
- **`id`** is `<plugin>.<function>`. Profiles write it down: never rename it.
- **`icon`** is a name of the shared set, the `icon` list of `profiles/schemas/menu.schema.json`.
- **`zone`** is its place in the default menu: `explore`, `analyze`, `edit`, `share`, `bottom` or
  `settings`.
- **Build the content only.** The interface gives the title, the close button, Escape and the focus.
- **A tool of the map** is declared by [`registerMapTool`](API_REFERENCE.md#tools-of-the-map), with
  `kind: "tool"` and the same identifier.

A plugin written before this contract, with `mobileIcon` or `desktopTabButton`, still gets a button:
its function is named `<plugin>.button`.

### Typing the namespace

For a TypeScript application the line above does not compile as it stands: `GeoLeaf` is typed,
and `Hello` is not one of its members. The plugin says so itself, in its entry module — a
`declare global` there is emitted into the plugin's published declarations, and applies as soon
as the application imports the package:

```ts
declare global {
    interface GeoLeafGlobal {
        /** The API `@my-scope/hello-plugin` mounts. */
        Hello?: { greet(name: string): string };
    }
}

GeoLeaf?.Hello?.greet("World");
```

This works because `Hello` is a NEW name. The namespaces of the plugins published with GeoLeaf —
`GeoLeaf.Table`, `GeoLeaf.Editor` and the others — are declared by the core, and a declared
member cannot be redeclared with another type. Those plugins add their API to a registry
instead, `GeoLeafPluginApis`, which the core's declarations read: installing
`@geoleaf-plugins/table` is what types `GeoLeaf.Table`, and without the plugin the namespace is
`unknown`.

---

## Load order

The plugin **must be imported after** the GeoLeaf core:

```js
// Correct order
import GeoLeaf from "@geoleaf/core";
import "@my-scope/my-plugin"; // GeoLeaf.* already exists

// Incorrect order — GeoLeaf.plugins does not exist yet
import "@my-scope/my-plugin";
import GeoLeaf from "@geoleaf/core";
```

Over a CDN (ESM):

```html
<script type="module" src="geoleaf.esm.js"></script>
<script type="module" src="my-plugin.js"></script>
```

---

## PluginRegistry API

Reachable through `GeoLeaf.plugins` (a named export of the core):

| Method                  | Description                                    | Returns          |
| ----------------------- | ---------------------------------------------- | ---------------- |
| `register(name, opts)`  | Registers a plugin as loaded                   | `void`           |
| `isLoaded(name)`        | Is the plugin loaded?                          | `boolean`        |
| `canActivate(name)`     | Are all `requires` dependencies loaded?        | `boolean`        |
| `getLoadedPlugins()`    | List of loaded names                           | `string[]`       |
| `getAvailableModules()` | List of every module (loaded + lazy available) | `string[]`       |
| `getInfo(name)`         | Metadata for a plugin                          | `object \| null` |
| `load(name)`            | Loads a lazy module by name                    | `Promise<void>`  |
| `reportPlugins()`       | Prints the loaded plugins to the console       | `void`           |

```js
// Example
GeoLeaf.plugins.getLoadedPlugins();
// → ["core", "poi", "connector", "hello"]

GeoLeaf.plugins.getInfo("hello");
// → { name: "hello", version: "3.0.0", loaded: true, label: "Hello Plugin", healthCheck: fn }
```

---

## DOM events

The system emits events on `document`:

| Event                        | Fired when                                          |
| ---------------------------- | --------------------------------------------------- |
| `geoleaf:plugin:loaded`      | A plugin registers through `plugins.register()`     |
| `geoleaf:plugin:lazy-loaded` | A lazy module is loaded via `PluginRegistry.load()` |
| `geoleaf:plugin:failed`      | Lazy loading failed                                 |

```js
document.addEventListener("geoleaf:plugin:loaded", (e) => {
    console.log("Plugin chargé :", e.detail.name, e.detail.version);
});
```

---

## What a plugin may import from `@geoleaf/core`

The public named exports are available to plugins:

```typescript
import {
    PluginRegistry,
    APIController,
    Log,
    Errors,
    CONSTANTS,
    Core,
    // ... see API_REFERENCE.md for the complete list
} from "@geoleaf/core";
```

::: warning
**Rule:** import only the exports listed in [API_REFERENCE.md](API_REFERENCE.md). Do not import from internal subpaths (`@geoleaf/core/src/modules/...`).
:::

---

## Namespace rules

- **Prefix your namespace** to avoid collisions: `GeoLeaf.MyOrg_MyPlugin` or `GeoLeaf.MyPlugin`
- **Do not overwrite** existing namespaces: `GeoLeaf.Layers`, `GeoLeaf.Core`, `GeoLeaf.UI`, and so on
- **Keep the healthCheck light**: it is called at boot for the start-up report

---

## Plugins with dependencies

If your plugin requires another plugin:

```typescript
_g.GeoLeaf.plugins.register("my-plugin", {
    requires: ["routing"], // will be checked by canActivate()
    optional: ["offline-ui"], // documented but not blocking
    healthCheck: () => GeoLeaf.plugins.isLoaded("routing") && !!_g.GeoLeaf?.MyPlugin,
});
```

Check before using an optional dependency:

```typescript
if (GeoLeaf.plugins.isLoaded("offline-ui")) {
    // Use what the offline-ui plugin mounts
}
```

---

## Rules to follow

| Rule                                             | Reason                                    |
| ------------------------------------------------ | ----------------------------------------- |
| Pure ESM — no `require()`                        | GeoLeaf has been ESM-only since v2.0.0    |
| Do not import `@geoleaf-plugins/*` from the core | The `no-plugin-in-core` rule              |
| No access to the `src/modules/` internals        | Only the public API is stable             |
| Light healthCheck, free of side effects          | Called synchronously at boot              |
| Declare `@geoleaf/core` in `peerDependencies`    | Avoids bundling two instances of the core |

---

## See also

- PLUGIN_REGISTRY_BOOT.md — internal architecture of the registry
- [API_REFERENCE.md](API_REFERENCE.md) — complete list of the public named exports
- [ARCHITECTURE_GUIDE.md](ARCHITECTURE_GUIDE.md) — boot sequence and lazy modules
- `packages/plugins/connector/src/entry.ts` — the simplest reference implementation
