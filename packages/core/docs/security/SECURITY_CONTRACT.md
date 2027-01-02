---
title: "GeoLeaf Security Contract"
description: "Inventory of the injection vectors identified in GeoLeaf, the sanitisation applied to each one and the test that covers it."
---

# GeoLeaf Security Contract

**Applies to:** `@geoleaf/core` v4.x — MapLibre GL JS security audit

This document is the security reference. Every identified injection vector, the sanitisation method
applied to it and the matching test file are listed below. **After each sprint, verify that every
listed vector still has a passing test.**

---

## 1. Injection vector inventory

### 1.1 DOM vectors (HTML/SVG injection into the DOM)

Source paths are relative to **`packages/core/src/`** unless a plugin is named; tests are relative
to `packages/core/__tests__/`. **No line number is given**: a refactor moves a line and leaves a
number that points at something else — the function named is what to look for.

No source of the core, of the plugins of this repository or of its shared libraries assigns a
string to `innerHTML`: a new site is refused at lint (`no-unsanitized/property` and
`no-unsanitized/method`, errors on every production source). Markup reaches the DOM by four paths
only (3.1), and each row says which.

| Vector                                  | Sink                                                                              | What holds it                                                                                                                                            | Test file                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Feature popup** (click on an entity)  | `capabilities/feature-info/surfaces/popup.ts` → `.setDOMContent(node)`            | A **constructed DOM node**: fields are written with `textContent` (`render/fields.ts`), URLs go through `safeUrl()` (`render/dom.ts`)                    | `capabilities/feature-info/popup.test.ts` · `renderers.test.ts`                    |
| **Feature tooltip** (hover)             | `capabilities/feature-info/surfaces/tooltip.ts` → `setSafeHtml()`                 | Every value is escaped by `escapeHtml()` and typed `SafeHtml`; the sink accepts that type only, and parses under the `geoleaf-core` Trusted Types policy | `capabilities/feature-info/tooltip.test.ts` · `security/escaped-html-sink.test.ts` |
| **Feature side panel**                  | `capabilities/feature-info/render/sidepanel-content.ts`                           | `textContent`                                                                                                                                            | None                                                                               |
| **Popup opened from a string**          | `adapters/maplibre/maplibre-adapter.ts` → `htmlToFragment()` → `.setDOMContent()` | ⚠️ **Nothing**: the markup is the caller's, handed to the engine as nodes and **not sanitised**. Escape what you put in it                               | `security/escaped-html-sink.test.ts` (says so)                                     |
| **Filter panel** (categories, badges)   | `capabilities/filter/panel/render.ts`                                             | `createElement({ textContent })` (`utils/general/dom-helpers.ts`)                                                                                        | `capabilities/filter/panel-dom-golden.test.ts`                                     |
| **Address search results**              | `geocoding` plugin, `src/control.ts`                                              | `textContent`                                                                                                                                            | the plugin's `src/__tests__/control.test.ts`                                       |
| **Layer names** (layer manager)         | `kernel/layer-manager/render-sections.ts` · `item-controls.ts`                    | `textContent`                                                                                                                                            | `layer-manager/layer-manager.test.ts`                                              |
| **Button icons of the menu**            | `kernel/ui/shell/shell-dom.ts`                                                    | Named icons are drawn from constants; the markup of an older plugin goes through `DOMSecurity.setSafeHTML(…, UI_SLOT_SVG_TAGS)`                          | None                                                                               |
| **Marker icons** (profile SVG)          | `adapters/maplibre/maplibre-markers.ts`                                           | `DOMSecurity.setSafeHTML(el, iconHtml, SVG_ALLOWED_TAGS)`                                                                                                | None                                                                               |
| **Profile icon sprite**                 | `utils/loaders/profile-sprite-loader.ts`                                          | `validateUrl()` on its address, then `sanitizeSvgContent()` — an allowlist of elements and attributes — before it is inserted in the page                | `loaders/profile-sprite-hostile.test.ts` · `security/svg-allowlist.test.ts`        |
| **Map credit** (attribution)            | `kernel/security/map-credit.ts`                                                   | `sanitizeAttribution()` / `buildCreditFragment()`: links and text rebuilt node by node                                                                   | `security/map-credit.test.ts`                                                      |
| **Share QR code SVG**                   | `capabilities/permalink/share/share-panel.ts`                                     | `DOMSecurity.setSafeHTML(container, svg, QR_ALLOWED_TAGS)`; the URL goes through `input.value`                                                           | None                                                                               |
| **Theme selector labels**               | `kernel/ui/shell/banner-title.ts`                                                 | `textContent`                                                                                                                                            | `ui/shell-bars.test.ts`                                                            |
| **Search bar (permalink → UI)**         | `capabilities/filter/panel/write.ts` (`input.value`)                              | `element.value`, never markup, plus a `MAX_TEXT_LEN` truncation (`capabilities/permalink/constants.ts`)                                                  | `security/permalink-injection.test.ts`                                             |
| **Taxonomy badge colours** (CSSOM)      | `capabilities/feature-info/render/fields.ts`                                      | Values pre-validated by the taxonomy seam; written property by property (CSP `style-src`)                                                                | None                                                                               |
| **SVG sprite reference**                | `svgUseIcon()` in `capabilities/feature-info/render/dom.ts`                       | `setAttribute("href", "#" + symbolId)`: `symbolId` is an allowlisted id resolved by taxonomy                                                             | None                                                                               |
| **Interface glyphs** (arrows, iOS hint) | `kernel/ui/shell/shell-dom.ts` · `capabilities/pwa/ios-banner.ts`                 | Built node by node by `DOMSecurity.createSVGIcon()` / `createShapesIcon()` from constants of the source — no data                                        | N/A (safe by design)                                                               |

**Out of XSS scope.** GeoJSON labels do not reach the DOM:
`capabilities/labels/label-renderer.ts` sets `"text-field": ["get", labelId]` on a **native
MapLibre `symbol` layer** (GPU rendering) — the data never meets an HTML parser.

### 1.2 URL vectors (injection through protocol or parameters)

| Vector                                                | Sanitisation                                                    | Test file                                           |
| ----------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------- |
| POI URLs (`url`, `website`, `image`, `photo`, `icon`) | `validateUrl()` — protocol allowlist (http/https/data:image)    | `security.test.ts`, `xss-injection-vectors.test.ts` |
| Data URLs                                             | `_validateDataUrl()` — MIME allowlist (image/\* only)           | `security.test.ts`                                  |
| Permalink lat/lng/zoom                                | `validateNumber()` and `validateCoordinates()`                  | `permalink-injection.test.ts`                       |
| Permalink layer IDs                                   | String filtering, capped at 100 entries                         | `permalink-injection.test.ts`                       |
| Permalink filter text                                 | Truncated to 200 characters (`MAX_TEXT_LEN`)                    | `permalink-injection.test.ts`                       |
| Permalink compact form (base64)                       | `JSON.parse(atob())` followed by `_validateRaw()` re-validation | `permalink-injection.test.ts`                       |
| Permalink rating                                      | `Number()` and a `> 0` check                                    | `permalink-injection.test.ts`                       |

### 1.3 Prototype pollution vectors

Every protection below calls the same blocklist — `isUnsafeKey()` / `hasUnsafeSegment()` from
`utils/general/object-path-guard.ts`. That module has **no imports of its own**, which is
what makes it importable from any layer without creating an edge or a cycle.

| Vector                               | Protection                                                                                                                                 | Test file                                                |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Profile JSON config                  | `_isUnsafeKey()` (`kernel/config/storage.ts`, logging wrapper) on `set()`, `merge()` and `deepMerge()`                                     | `sprint1-sink-hardening.test.ts` (M3)                    |
| POI properties (mapping.json)        | `_isUnsafeKey()` on `setValueByPath()` — the write path of `normalizePoiWithMapping`                                                       | `prototype-pollution.test.ts`                            |
| **A profile's `modules` bag**        | `isUnsafeKey()` on `mergeModulesBag()`, `mergeModuleBags()` and the `Files.modules` loader                                                 | `module-config-pollution.test.ts`                        |
| Permalink compact base64             | `JSON.parse()` (safe) plus `_validateRaw()` type checks                                                                                    | `permalink-injection.test.ts`                            |
| GeoJSON styles (paint normalisation) | `_safeCopy()`, `_mergeNativePaint()`, `_resolveRuleStyle()` and `_buildPaintFromRules()` (`adapters/maplibre/maplibre-style-converter.ts`) | `s14-style-converter-paint.test.ts`                      |
| Public path utilities                | `deepMerge()` (`utils/general/utils-base.ts`) and `setNestedValue()` (`utils/general/object-utils.ts`)                                     | `utils-base.test.ts`, `object-utils.test.ts` (@security) |
| **The inventory itself**             | `check-dynamic-key-writes.cjs` — any new unguarded `X[k] = …` write fails at commit time and in CI                                         | `guards/prototype-pollution-sinks.guard.test.ts`         |

::: tip Scope of the guarantee
On `setValueByPath`, **global** pollution of `Object.prototype` was never reachable: the own-property
check replaces the intermediate with a fresh object and breaks the `constructor.prototype` chain.
What was reachable is a prototype injection **scoped** to the POIs under construction
(`"__proto__.x"` yielding an inherited property on every POI), which then flowed into feature
properties, popups and table columns. Medium severity, not critical.

GeoJSON feature properties are only **read** in the core pipeline (validated by
`feature-validator.ts`), never merged into another object, so there is no sink to guard for them.
The "styles" row above covers the only path where they are copied.
:::

### What a profile does not receive, nor reach

| Vector                                                           | Protection                                                                                                                                                                  | Test file                           |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **The host's credentials, when a profile names another address** | `withoutMovedCredentials()` in `mergeModulesBag()`: a credential of the application's `modules.<id>` block is not kept for an address the profile changes or adds elsewhere | `config/credential-address.test.ts` |
| **The files a profile names**                                    | `isConfinedProfilePath()`: no climb, absolute path, backslash or control character, written plainly or percent-encoded                                                      | `config/profile-authority.test.ts`  |

---

## 2. Security module API

### Sanitisation functions

| Function                        | Input                                       | Output guarantee                                                                                                                       | Usage                    |
| ------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `escapeHtml(str)`               | Any string                                  | `&`, `<` and `>` escaped as entities. 🛑 **Not the quotes**: its result is safe between two tags, **never inside an attribute value**  | Text content in the DOM  |
| `escapeAttribute(str)`          | Any string                                  | `&`, `<`, `>`, `"` and `'` escaped as entities                                                                                         | HTML attribute values    |
| `containsDangerousHtml(str)`    | Any string                                  | `true` when XSS patterns are detected                                                                                                  | Fast detection/rejection |
| `stripHtml(html)`               | HTML string                                 | Plain text with every tag removed                                                                                                      | Plain-text display       |
| `sanitizeSvgContent(svg)`       | Raw SVG string                              | An SVGElement without `<script>`, `<foreignObject>`, `on*` handlers or `javascript:` hrefs                                             | External SVG icons       |
| `parseHtmlSafely(html, tags)`   | HTML string plus tag allowlist              | A DocumentFragment containing only the allowed tags                                                                                    | Controlled rich content  |
| `sanitizeHTML(el, html, opts)`  | DOM element plus HTML                       | Sanitised injection through `parseHtmlSafely`                                                                                          | Main wrapper             |
| `parseXml(text, type?)`         | XML string, `application/xml` or `text/xml` | An XML document, parsed under the core's Trusted Types policy (`geoleaf-core`) when the page allows it; refuses the HTML and SVG types | Plugins' XML files       |
| `validateUrl(url, base, opts)`  | URL string                                  | A validated URL (allowlisted protocol), or throws                                                                                      | Links, images, media     |
| `validateCoordinates(lat, lng)` | Numbers                                     | A valid `[lat, lng]` tuple, or throws                                                                                                  | Map coordinates          |
| `validateNumber(val, min, max)` | Any value                                   | A finite number within [min, max], or `null`                                                                                           | Numeric parameters       |

🛑 **`escapeHtml` does not make a value safe in an attribute.** `title="${escapeHtml(x)}"` lets a
`"` in `x` close the attribute and open another one: use `escapeAttribute` there.

### Safe DOM functions

| Function                                      | Input                             | Guarantee                                                             | Usage              |
| --------------------------------------------- | --------------------------------- | --------------------------------------------------------------------- | ------------------ |
| `DOMSecurity.setTextContent(el, text)`        | Element plus text                 | Assignment through `textContent` (never `innerHTML`)                  | Any non-HTML text  |
| `DOMSecurity.setSafeHTML(el, html, tags?)`    | Element, HTML, optional allowlist | Routed through `Security.sanitizeHTML()`, falls back to `textContent` | Controlled HTML    |
| `DOMSecurity.clearElement(el)`                | Element                           | Children removed through a `removeChild` loop                         | DOM cleanup        |
| `Security.createSafeElement(tag, options)`    | Tag, attributes, children         | Element created through the safe DOM API                              | Element creation   |
| `DOMSecurity.createSVGIcon(w, h, path, opts)` | Dimensions plus path data         | An SVGElement built with `createElementNS` (not `innerHTML`)          | Internal SVG icons |

### No CSRF module

`GeoLeaf.Security.CSRFToken` was removed in 3.4.0. It minted its token in the browser and checked it in the same context, so no server could verify it: it protected nothing while reading like a protection. GeoLeaf authenticates writes with the bearer token of `@geoleaf-plugins/connector`, which adds it to the requests it intercepts — and a browser never attaches a bearer token on its own, which is the condition a CSRF attack relies on.

### Diagnostic redaction (internal)

A diagnostic leaves the application by hand — copied or downloaded from the boot failure screen,
or exported with `GeoLeaf.Log.exportDiagnostic()` — and travels to support by mail or chat. What it
carries was logged by code that handled URLs, headers and payloads.

| Function              | Input    | Guarantee                                                                                                                                                                                                                                                                                                                                                                                 | Usage                                                                  |
| --------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `redactSecrets(text)` | Any text | URL userinfo, secret-named query or fragment parameters, `Bearer` and encoded `Basic` credentials, JSON Web Tokens, secret-named JSON members and e-mail addresses become `[redacted…]`; since 3.32.0 also the path segment of an absolute URL that follows one naming a key, parameters whose name ends in `-key` or `_key`, `appid`, and the value of a `Cookie` or `Set-Cookie` header | Log lines when written — console and record —, every diagnostic string |

⚠️ **Pattern-based: a net, not a proof.** A secret written in a sentence with none of these markers
stays — do not log one. The `t` cache token is kept on purpose. The function is not on
`GeoLeaf.Security`: it lives in `src/utils/log/redact.ts`, because the security module logs through
`utils/log` and the reverse import would close a cycle.

---

## 3. Dangerous patterns — audit result

| Pattern                             | Status                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| `eval()`, `new Function(`           | None — refused at lint (`no-eval`, `no-new-func`, `no-implied-eval`)                    |
| `setTimeout` / `setInterval(string` | None — same rules                                                                       |
| `document.write`                    | None                                                                                    |
| `insertAdjacentHTML`, `outerHTML =` | None                                                                                    |
| `innerHTML =` (a string assigned)   | None in the shipped sources of the core, the plugins and the shared libraries — see 3.1 |

No count is written here: it would be a second source of truth. The lint rules above refuse a
new site; `grep -rn "innerHTML" packages/core/src --include="*.ts"` lists the mentions that
remain, which 3.1 classifies.

### 3.1 Where `innerHTML` is still written, and why it is not a sink

- **Read, never assigned** — `kernel/security/escaping.ts` (`escapeHtml` writes `textContent` and
  reads the serialisation back) and `kernel/security/map-credit.ts` (reads the markup of a holder
  it built node by node).
- **A property name, not the DOM property** — `utils/general/dom-helpers.ts`: the `innerHTML`
  member of `createElement`'s props bag is routed to `DOMSecurity.setSafeHTML`, with a warning.
- **Comments** that say a file does not use it.

Markup therefore enters the DOM through four functions, all in `kernel/security/`:
`DOMSecurity.setSafeHTML` (sanitised against an allowlist of tags), `setSafeHtml` (accepts the
`SafeHtml` type only — text escaped by `escapeHtml` / `escapeAttribute`, assembled by `safeHtml`),
`sanitizeSvgContent` (SVG rebuilt through an allowlist) and `htmlToFragment` (the caller's markup,
**not sanitised** — the popup opened from a string, 1.1).

---

## 4. CSP compatibility (Content Security Policy)

Minimum directives required for GeoLeaf plus MapLibre GL JS v6:

| Directive     | Value                 | Reason                                                                                                                                                                                                                                                                                                     |
| ------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `script-src`  | `'self'`              | No `eval`, no `Function`, no inline scripts. Same-origin workers.                                                                                                                                                                                                                                          |
| `style-src`   | `'self'`              | Dynamic styles are applied through the **CSSOM** (`element.style.setProperty`, `applyCssText` helper) or through **CSS classes**, neither of which is subject to `style-src`. `'unsafe-inline'` is **not** required.                                                                                       |
| `img-src`     | `'self' data: https:` | Data URLs for markers and icons, HTTPS tiles                                                                                                                                                                                                                                                               |
| `connect-src` | `'self' https:`       | Fetching GeoJSON, profiles and tile URLs. Add `wss:` when the websocket plugin is loaded — its connection falls under this directive. An image source is fetched too, a `data:` or `blob:` URL included: a raster drawn by the page goes through a MapLibre protocol rather than a URL scheme allowed here |
| `worker-src`  | `'self' blob:`        | The GeoJSON worker and the MapLibre worker are same-origin files loaded by their URL (`'self'`). `blob:` covers the engine's fallback, taken only when MapLibre is loaded from another origin than the page                                                                                                |
| `font-src`    | `'self'`              | The core loads no external font                                                                                                                                                                                                                                                                            |
| `default-src` | `'self'`              | Safe fallback                                                                                                                                                                                                                                                                                              |

**Notable points:**

- `unsafe-eval` is **not required** — confirmed for MapLibre GL JS v6 and GeoLeaf.
- `unsafe-inline` is **not required**: dynamic styles go through the CSSOM
  (`element.style.setProperty`, the `applyCssText` helper) or CSS classes, and property-by-property
  CSSOM writes escape `style-src` entirely. This is guarded by the `18-security` end-to-end suite.
- After a MapLibre upgrade, check whether the new version requires additional directives (WebGL,
  workers).

---

## 5. Review checklist

The MapLibre migration is complete (v3.0.0, native engine end to end), so this section is no longer
a migration checklist but **the review to run against this contract** on every sprint that touches
rendering.

- [ ] Does every `Source file` in 1.1 still exist? A refactor moves the protections, never the map.
- [ ] Does every `Test file` in 1.1 actually **import** the code it claims to test? A test with no
      `import` only tests the browser.
- [ ] Does each cited test reach the **real sink**, and not just the sanitisation primitive?
- [ ] Does feature rendering (popup / side panel) still build **DOM**, and does the tooltip still
      write through `setSafeHtml`, which accepts escaped text only?
- [ ] Is a value placed in an **attribute** escaped by `escapeAttribute`, never by `escapeHtml`?
- [ ] Do markers and SVG icons still go through `DOMSecurity.setSafeHTML` plus an allowlist?
- [ ] Does `validateUrl` cover tile and media URLs?
- [ ] Is every **new** injection surface recorded in 1.1?
- [ ] CSP: does a new dependency require `unsafe-eval` or `unsafe-inline`? Neither is required today.
- [ ] Prototype pollution: are new configuration entry points covered?
- [ ] Prototype pollution: does every new path writer (`a.b.c`) apply a guard **to each segment,
      including the last**? A single-segment path skips the descent loop entirely.
- [ ] Is the guard tested **against the real implementation**, with no mock of the sink?
- [ ] Is `npm run check:dynamic-key-writes` green **with no new baseline entry**? A new entry must be
      justified in the commit message.
- [ ] Does the guard import `object-path-guard.js` rather than redeclaring its list? The
      `prototype-pollution-sinks.guard.test.ts` guard test refuses a fifth copy.
- [ ] **Does the new test fail when the guard is neutralised?** Manual mutation protocol: make
      `isUnsafeKey` return `false`, check that the test turns red, then restore. A security test that
      has never been seen failing proves nothing.
- [ ] Does anything new that leaves the application — a diagnostic, an export, a report — go
      through `redactSecrets`?
- [ ] Do all `__tests__/security/` tests pass?

---

## 6. Security test files

Paths relative to `packages/core/__tests__/`. The list of what exists is the directory's:
`ls packages/core/__tests__/security` — this table says what each file **reaches**, which a
listing does not.

| File                                                                                    | What it reaches                                                                                                      |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `security/security.test.ts`                                                             | `escapeHtml`, `escapeAttribute`, `validateUrl`, `validateCoordinates`                                                |
| `security/security-comprehensive.test.ts`                                               | Extended coverage of escaping and coordinates                                                                        |
| `security/security-extended.test.ts`                                                    | `sanitizeSvgContent`, `validateNumber`, `parseHtmlSafely`                                                            |
| `security/escaped-html-sink.test.ts`                                                    | What produces a `SafeHtml`, the `setSafeHtml` sink (never assigns a string to `innerHTML`), `htmlToFragment`         |
| `security/svg-allowlist.test.ts`                                                        | `sanitizeSvgContent` as an allowlist: handlers, `xml:base`, `style` rewritten as presentation attributes             |
| `security/trusted-parse.test.ts`                                                        | The `geoleaf-core` Trusted Types policy and the parses made under it                                                 |
| `security/trusted-worker-url.test.ts`                                                   | The address of the core's worker, created by the policy for the page's own origin only                               |
| `security/map-credit.test.ts`                                                           | The map credit rebuilt from hostile markup                                                                           |
| `security/dom-security.test.ts`                                                         | The `DOMSecurity` wrapper                                                                                            |
| `security/sprint1-sink-hardening.test.ts`                                               | Guards wired at the sink: sprite loader, Config `deepMerge`/`set`/`merge`, `setValueByPath` — **real StorageHelper** |
| `security/prototype-pollution.test.ts`                                                  | The real `normalizePoiWithMapping` → `setValueByPath` pipeline, **with no mock** of the sink                         |
| `security/xss-injection-vectors.test.ts`                                                | The **primitives only** (`Security`, `DOMSecurity`). Reaches **none** of the 1.1 vectors                             |
| `security/permalink-injection.test.ts`                                                  | URL parameter injection plus compact mode                                                                            |
| `security/validate-url-relative-base.test.ts`                                           | `validateUrl` against a relative base                                                                                |
| `security/csrf-removed.test.ts`                                                         | `GeoLeaf.Security.CSRFToken` is gone, and stays gone                                                                 |
| `loaders/profile-sprite-hostile.test.ts`                                                | A hostile profile sprite, through the real loader                                                                    |
| `log/redact.test.ts` · `log/redact-at-write.test.ts` · `log/redact-log-objects.test.ts` | `redactSecrets`, on text, at write time, and on objects handed to the log                                            |
| `log/log-buffer.test.ts`                                                                | Redaction on the read path: `Log.getEntries()` and `Log.exportDiagnostic()` never return the raw secret              |
| `capabilities/feature-info/tooltip.test.ts`                                             | Injects `<b>x</b>` on the live hover path and asserts no `<b>` element exists                                        |
| `capabilities/feature-info/renderers.test.ts`                                           | `javascript:` payloads against `safeUrl`, links and images                                                           |

### 6.1 Vectors that are protected but not tested

These vectors are **genuinely protected** (see 1.1), but no test verifies it at the sink. The
protection rests on review, not on a safety net.

| Vector                         | Sanitisation in place                             |
| ------------------------------ | ------------------------------------------------- |
| Icons of the menu functions    | `DOMSecurity.setSafeHTML` plus `UI_SLOT_SVG_TAGS` |
| Marker icons (profile SVG)     | `DOMSecurity.setSafeHTML` plus `SVG_ALLOWED_TAGS` |
| Share QR code SVG              | `DOMSecurity.setSafeHTML` plus `QR_ALLOWED_TAGS`  |
| Feature side panel             | `textContent`                                     |
| Taxonomy badge colours (CSSOM) | Values pre-validated by the taxonomy seam         |
| SVG sprite reference           | An allowlisted id, written by `setAttribute`      |
