---
title: "PWA — Configuration and deployment"
description: "Make a GeoLeaf map installable on Android and iOS as a progressive web app: prerequisites, icons, branding, install prompt and checks."
---

# PWA — Configuration and deployment

::: info

**Usage here, contract elsewhere.** This page explains **how to use the feature**. The contract — scope, configuration, exposed API, boundaries — lives in [`pwa.md`](https://github.com/geoleaf/geoleaf-js/blob/main/docs/specs/capacites/pwa.md). Where the two disagree, the specification wins.

:::

GeoLeaf supports installation as a **progressive web app (PWA)** on Android and iOS, with no application-specific development. This page documents the configuration, the deployment prerequisites, and the per-platform behaviour.

---

## Deployment prerequisites

| Requirement                                     | Needed for                              |
| ----------------------------------------------- | --------------------------------------- |
| **HTTPS**                                       | Service Worker, `beforeinstallprompt`   |
| **Active Service Worker**                       | Offline support                         |
| **Valid `manifest.json`**                       | Installability                          |
| **192 and 512 px icons** (including `maskable`) | Installability, icon on the home screen |
| **`<link rel="manifest">`** in the HTML         | Browser detection                       |
| **`theme-color` meta tag**                      | Browser chrome colour                   |

> The Service Worker (`sw-core.js`) and the manifest (`manifest.json`) are included automatically in the variants built by `build-deploy.cjs`. An application built elsewhere copies the worker from the package and fills its pre-cache list — [see below](#an-application-built-outside-this-repository).

---

## An application built outside this repository

The worker the package ships, `dist/sw-core.js`, carries an **empty pre-cache list**: what an
application loads is known by the one who builds it. Copied as is, it installs, controls the page,
and keeps nothing — the application does not open offline. `@geoleaf/core` ships the tool that fills
it (3.22.0, Node 22 or later), as a command and as a module.

Once your build has written its directory:

```bash
cp node_modules/@geoleaf/core/dist/sw-core.js dist/
npx --package=@geoleaf/core geoleaf-sw-precache dist --exclude profiles --exclude big-archive.pmtiles
```

`--package=@geoleaf/core` names the package the command comes from. A bare `npx geoleaf-sw-precache`
resolves to the local one only inside a project where `@geoleaf/core` is installed; anywhere else it
asks the registry for a package of that name, which is not this one.

```js
import { copyFileSync } from "node:fs";
import { precache } from "@geoleaf/core/sw-precache";

copyFileSync("node_modules/@geoleaf/core/dist/sw-core.js", "dist/sw-core.js");
const { assets } = precache({ dir: "dist", exclude: ["profiles", /\.pmtiles$/] });
console.log(`${assets.length} files kept at install`);
```

| Option       | Command            | Effect                                                                                                                |
| ------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `dir`        | first argument     | The directory the application is served from                                                                          |
| `worker`     | `--worker <name>`  | The worker's file name, at the root of `dir`. Default `sw-core.js`                                                    |
| `assets`     | `--asset <url>`    | The files to keep at install, in place of the derived list: as the page requests them, query included (`app.js?v=12`) |
| `exclude`    | `--exclude <path>` | Leaves a file, or a directory and all it holds, out of the derived list. The module also takes patterns               |
| `lazyAssets` | `--lazy <url>`     | The files of what loads on demand, kept only when the user prepares a zone                                            |

Without `assets`, the list is every file under `dir`, minus the worker, `lazyAssets`, `exclude`, the
hidden files, `.map`, `.gz` and `.br`. The cache version is suffixed with a fingerprint of that list
and of its content: a deployment that changes nothing purges nothing.

Language files (`…lang-<code>-<hash>.js`) may go in either list. In the derived list, the six are
kept at install. In `lazyAssets`, the worker keeps the language the page displays, from the first
visit, and no other.

::: warning

Everything listed is downloaded at the **first visit**. Exclude what a user does not need to open the
application: large archives, data of other profiles. What is excluded is served as any other request
of the page, with the worker's usual strategies.

:::

It refuses rather than guess, and writes nothing then. `SwPrecacheError.code`, printed by the command
with exit code 1, names why:

| Code               | What to do                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `WORKER_MISSING`   | Copy `dist/sw-core.js` of the package to the root of the directory first                         |
| `ALREADY_FILLED`   | Copy it again: the worker was filled by a previous run                                           |
| `MARKER_MISSING`   | The file is not the `sw-core.js` of this version of the package                                  |
| `SHELL_NOT_LISTED` | Add `index.html`: the worker answers every offline navigation with it                            |
| `FILE_MISSING`     | List URLs relative to the directory. One file that does not exist makes the worker keep **none** |

---

## Generating the icons

The PWA icons must be generated from the source logo before the first deployment:

```bash
node scripts/generate-pwa-icons.cjs
```

This produces 4 files in `apps/geoleaf-app/src/assets/icons/`:

| File                    | Size    | Purpose                           |
| ----------------------- | ------- | --------------------------------- |
| `icon-192.png`          | 192×192 | Standard — Android, Windows       |
| `icon-512.png`          | 512×512 | Standard — splash screen          |
| `icon-192-maskable.png` | 192×192 | Maskable — Android adaptive icons |
| `icon-512-maskable.png` | 512×512 | Maskable — maskable splash screen |

> Prerequisite: `sharp`, which the repository does not declare: `npm i -D sharp --no-save`.

---

## Configuring the PWA branding

The manifest is generated at build time by `build-deploy.cjs`, by merging:

1. The source template `apps/geoleaf-app/manifest.json`
2. The `modules.pwa` block of `profiles/geoleaf.config.json`

The `modules.pwa.*` fields of the configuration override the template values:

```json
// profiles/geoleaf.config.json
{
    "modules": {
        "pwa": {
            "name": "Mon Application",
            "short_name": "MonApp",
            "description": "Ma description",
            "theme_color": "#2d6a4f",
            "background_color": "#ffffff",
            "installPrompt": {
                "enabled": false
            }
        }
    }
}
```

---

## Enabling the install prompt

The prompt is **disabled by default** (`enabled: false`), and so is the capability it belongs to. To
enable both:

```json
// profiles/geoleaf.config.json
{
    "modules": {
        "pwa": {
            "enabled": true,
            "installPrompt": {
                "enabled": true
            }
        }
    }
}
```

`GeoLeaf.PWA.init()` is called automatically once the configuration has loaded (by the PWA capability, `capabilities/pwa/lifecycle.ts`).

### When the capability is disabled

With `modules.pwa.enabled` absent or not `true`, GeoLeaf **unregisters its own service worker** at
boot — otherwise a worker registered during an earlier visit would keep controlling the page
indefinitely, and switching the capability off would have no observable effect.

🛑 **Only `sw-core.js` is unregistered.** If you embed GeoLeaf inside a host application that
registers its own service worker — for offline support, for an app install — that worker is left
untouched, at boot and at teardown alike. The match is made on the last path segment of each
registration's `scriptURL`, so a worker of yours named `vendor-sw-core.js` is not mistaken for ours.

### Per-platform behaviour

| Platform                    | Behaviour                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Android / Chrome / Edge** | Captures `beforeinstallprompt` → shows a custom banner with an install button                                                        |
| **iOS Safari**              | `beforeinstallprompt` does not exist → shows a manual banner explaining how to add the app to the home screen through the Share menu |
| **Other browsers**          | No `beforeinstallprompt` → no banner                                                                                                 |

Both banners take the colours of the theme and stand at the foot of the map, above the credits and
beside the zoom buttons, at every width. On a page without the interface, they stand at the foot of
the window.

#### Android banner

- Appears only once the browser considers the app installable (HTTPS + Service Worker + valid manifest)
- Dismissal is persisted in `localStorage['gl_pwa_install_dismissed']`
- Hides itself after installation (`appinstalled` event)

#### iOS banner

- Detects `/(iPhone|iPad|iPod)/i` in `navigator.userAgent`
- Not shown when the app already runs in standalone mode (`navigator.standalone === true`)
- Appears 1.5 seconds after load, so it does not hide the initial content
- Dismissal is persisted in `localStorage['gl_pwa_ios_dismissed']`

---

## Programmatic use (ESM)

```typescript
import { PWA } from "@geoleaf/core";

// Manual initialisation (normally done by the PWA capability at boot)
PWA.init({
    installPrompt: { enabled: true },
});
```

Through the global namespace (CDN/ESM):

```javascript
GeoLeaf.PWA.init({ installPrompt: { enabled: true } });
```

---

## When a new version is deployed

A deployment changes the service worker, and the browser installs the new one in the
background. **It does not take over a page that is in use.** The new version waits — its
caches are ready, the page keeps running on the version it booted with — until the user
accepts it.

| Moment                                         | What happens                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| First visit                                    | The worker takes the page at once: there is nothing to protect                                                                                    |
| A new version is found, the page is in use     | It installs, then waits. `geoleaf:sw:update-waiting` is emitted on `document`                                                                     |
| The user accepts — `GeoLeaf.PWA.applyUpdate()` | The new worker takes over, and **the page reloads** onto the new version                                                                          |
| The new worker takes the page too late         | More than ten seconds after the gesture: no reload under the user. `geoleaf:sw:update-waiting` is emitted again, and the next gesture reloads     |
| Nobody accepts                                 | The new version takes over once every tab of the application has been closed                                                                      |
| The new version fails to pre-cache its files   | It is discarded and nothing is offered: the worker in place keeps serving. A file that stays missing blocks every update until it is served again |

Why it waits: activating a new worker purges the previous version's caches. Done under a page
that is still running that version, it removes the lazy chunks the page has not loaded yet — a
user offline, in the middle of a capture, then opens a panel that no longer exists anywhere.

### Who asks the user

- **With `@geoleaf-plugins/offline-ui`** — nothing to write. The plugin shows a banner,
  « A new version is ready », with **Reload** and **Later**.
- **Without it** — the new version waits silently until every tab is closed. Offer the gesture
  yourself:

```javascript
function offerReload() {
    myReloadButton.hidden = false;
}

// The event is emitted once per waiting version, possibly before your listener exists:
// read the state as well. It is emitted once more when an applied update came too late.
document.addEventListener("geoleaf:sw:update-waiting", offerReload);
if (GeoLeaf.PWA.isUpdateWaiting()) offerReload();

myReloadButton.addEventListener("click", () => {
    // Returns false when nothing was waiting; otherwise the page reloads.
    GeoLeaf.PWA.applyUpdate();
});
```

::: warning

`applyUpdate()` reloads the page: call it from a user gesture. What the page holds in memory —
a form being filled — is lost with it. Captures already queued by the offline write cycle are
not: they are in IndexedDB.

The reload is not instantaneous. The browser lets the new worker take over once the previous one
has finished the requests it is serving — a slow tile server can hold it for a while — and the
page reloads then, once. Disable your button after the click rather than expecting an immediate
effect — and enable it again on `geoleaf:sw:update-waiting`, emitted once more when the new worker
took the page too late to reload it.

A gesture made within three seconds of the announcement is held back until then (core 3.20.5).
Measured in Chromium: passed on while the page still boots, it can leave the new worker waiting
for minutes. A user answering a banner never notices; a host that calls `applyUpdate()` from the
event itself does not need to wait on its own.

:::

With several tabs open, one worker serves them all: accepting the update in one tab activates
it for every tab. The tab where the gesture was made reloads; the others do not reload by
themselves — `isUpdateWaiting()` stays `true` there, and `applyUpdate()` reloads them.

`geoleaf:sw:updated` is a different fact: a worker **activated**. It also fires at a first
install.

---

## Testing locally

The Service Worker and the manifest are **not** active when the sources are served directly: they only exist in the built variants. A deployment must therefore be regenerated, **in four steps — the first one is not optional**:

```bash
npx turbo run build && npm run build:deploy && node scripts/build-deploy-coverage.cjs && npm run build:deploy:local
```

Then point a browser at the vhost that serves `deploy/` (a server is already running; do not start a second one). The Service Worker requires **HTTPS**, or `localhost` for testing.

::: warning

Running `npm run build:deploy` on its own rebuilds only part of what it copies, so it produces a **stale** deployment while still exiting 0. Any test run against that output measures the previous bundle.

:::

---

## Checking that the application is installable

In the browser's developer tools, **Application > Manifest** names what prevents the installation, and
**Application > Service workers** shows the active worker. Lighthouse no longer has a PWA category since its
version 12.

Checklist:

- [ ] HTTPS active on the server
- [ ] `manifest.json` present at the root, with `name`, 192+512 `icons`, `start_url` and `display` filled in
- [ ] Icons with `purpose: maskable` (produced by `generate-pwa-icons.cjs`)
- [ ] `<link rel="manifest">` in the HTML
- [ ] `theme-color` meta tag present
- [ ] Service Worker registered, `fetch` event handler active
- [ ] `start_url` answers HTTP 200 (including offline)

---

## File layout

```
apps/geoleaf-app/               ← the deployable APPLICATION, source of the deploy/ variants
├── manifest.json               ← Source template (merged by build-deploy.cjs)
├── init.js                     ← Application bootstrap (the worker is registered by the core: kernel/storage/sw-register.ts)
└── src/assets/icons/
    ├── icon-192.png            ← Generated by generate-pwa-icons.cjs
    ├── icon-192-maskable.png
    ├── icon-512.png
    └── icon-512-maskable.png

packages/core/src/
├── api/geoleaf.pwa.ts          ← Public facade (GeoLeaf.PWA)
├── kernel/storage/sw-core.js   ← Lite Service Worker (static cache + profiles)
└── capabilities/pwa/
    ├── pwa-capability.ts       ← Capability declaration (gate, configSchema)
    ├── pwa-manager.ts          ← Orchestrator + PWAConfig interface
    ├── banner-frame.ts         ← Look and place shared by both banners
    ├── install-prompt.ts       ← Android banner
    ├── ios-banner.ts           ← iOS instructions banner
    ├── platform.ts             ← Platform detection
    ├── lifecycle.ts · install.ts · public-api.ts

scripts/
└── generate-pwa-icons.cjs      ← Icon generator (sharp)
```

---

## `PWAConfig` interface reference

See {@link PWAConfig} for the complete field documentation.
