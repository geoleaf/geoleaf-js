---
title: "GeoLeaf.Security — Security module documentation"
description: "GeoLeaf.Security: escape HTML, check the protocol of an address and clean the properties of features against script injection."
---

# GeoLeaf.Security — Security module documentation

**Applies to:** `@geoleaf/core` v4.x
**Source file (monorepo)**: `packages/core/src/kernel/security/index.ts`

---

## Overview

The **GeoLeaf.Security** module provides centralised security functions that protect the application against XSS (Cross-Site Scripting) vulnerabilities and malicious injections.

### Main responsibilities

- **HTML escaping** — neutralises dangerous HTML characters
- **URL validation** — allowlist of permitted protocols (`http:`, `https:`, `data:image/`)
- **Data sanitisation** — cleans POI/GeoJSON properties
- **XSS protection** — prevents code injection attacks
- **HTML sanitisation** — parses HTML against a tag allowlist, injects into the DOM safely
- **SVG sanitisation** — strips scripts and event handlers from external SVGs
- **Number validation** — rejects NaN, Infinity and out-of-range values

---

## Security functions

### `escapeHtml(str)`

Escapes a text for use **between two tags** — element content, never an attribute value.
Writes the text into a detached element and reads its serialisation back: a native method, no
regex.

**Signature**:

```ts
escapeHtml(str: string | null | undefined): SafeHtml; // a string, marked as escaped for the compiler
```

**Example**:

```js
const userInput = '<script>alert("XSS")</script>';
const safe = GeoLeaf.Security.escapeHtml(userInput);
// Returns: '&lt;script&gt;alert("XSS")&lt;/script&gt;'

element.innerHTML = GeoLeaf.Security.escapeHtml(userInput);
```

**Escaped characters**: `<` `>` `&` — and **not the quotes**: the example above returns its
`"` unchanged.

🛑 **Never inside an attribute.** `title="${escapeHtml(x)}"` lets a `"` in `x` close the
attribute and open another one. Use `escapeAttribute(x)` there.

**Note**: `null` and `undefined` return `""`.

---

### `escapeAttribute(str)`

Escapes `&`, `<`, `>`, `"` and `'` for safe use inside an HTML attribute value.

**Signature**:

```ts
escapeAttribute(str: string | null | undefined): SafeHtml
```

**Example**:

```js
const userValue = 'value" onclick="alert(1)';
const safe = GeoLeaf.Security.escapeAttribute(userValue);
// Returns: 'value&quot; onclick=&quot;alert(1)'

const html = `<input value="${safe}">`;
```

---

### `validateUrl(url, baseUrl?, options?)`

Validates a URL against a strict allowlist of protocols.

**Signature**:

```ts
validateUrl(url: string, baseUrl?: string, options?: ValidateUrlOptions): string
```

**Parameters**:

- `url`: URL to validate (required)
- `baseUrl`: base URL for relative resolution (default: `document.baseURI`, then the address of the page)
- `options.httpsOnly`: `true` = rejects `http:`, allows only `https:` and `data:image/`

**Allowed protocols** (normal mode):

- `http:`
- `https:`
- `data:` — only for allowed image types (`image/png`, `image/jpeg`, `image/jpg`, `image/gif`, `image/svg+xml`, `image/webp`)

**Examples**:

```js
// Valid URL
GeoLeaf.Security.validateUrl("https://example.com/data.json");
// Returns: 'https://example.com/data.json'

// Relative URL
GeoLeaf.Security.validateUrl("../data/poi.json", window.location.href);
// Returns: resolved absolute URL

// Malicious URL (throws)
try {
    GeoLeaf.Security.validateUrl("javascript:alert(1)");
} catch (error) {
    console.error("Disallowed URL:", error.message);
}

// HTTPS-only mode
GeoLeaf.Security.validateUrl("https://example.com/data", undefined, { httpsOnly: true });
```

**Errors thrown**:

- `TypeError`: empty or non-string URL
- `Error`: disallowed protocol

---

### `validateCoordinates(lat, lng)`

Validates geographic coordinates (latitude and longitude).

**Signature**:

```ts
validateCoordinates(lat: number, lng: number): [number, number]
```

**Rejects**: NaN, Infinity, values outside the ranges `[-90, 90]` (lat) and `[-180, 180]` (lng).

**Example**:

```js
const [lat, lng] = GeoLeaf.Security.validateCoordinates(48.857, 2.347);
// Returns: [48.857, 2.347]

try {
    GeoLeaf.Security.validateCoordinates(91, 0); // throws RangeError
} catch (e) {
    // Latitude must be between -90 and 90
}
```

---

### `containsDangerousHtml(str)`

Detects potentially dangerous HTML patterns (XSS vectors).

**Signature**:

```ts
containsDangerousHtml(str: unknown): boolean
```

Detects: `<script`, `javascript:`, `on*=` handlers, `<iframe`, `<object`, `<embed`, `<meta`, `data:text/html`, `<form`, and similar.

**Example**:

```js
GeoLeaf.Security.containsDangerousHtml("<script>alert(1)</script>"); // true
GeoLeaf.Security.containsDangerousHtml("Normal text"); // false
```

---

### `stripHtml(html)`

Removes all HTML from a string, keeping only the text.

**Signature**:

```ts
stripHtml(html: string): string
```

```js
const text = GeoLeaf.Security.stripHtml("<h1>Hello <b>World</b></h1>");
// Returns: "Hello World"
```

---

### `createSafeElement(tagName, options)`

Creates a DOM element safely, escaping its content automatically.

**Signature**:

```ts
createSafeElement(tagName: string, options?: SafeElementOptions): Element
```

**Options**: `className`, `id`, `textContent`, `attributes` (values escaped through `escapeAttribute`), `children`

```js
const el = GeoLeaf.Security.createSafeElement("div", {
    className: "gl-poi-name",
    textContent: userInput,
    attributes: { "data-id": poiId },
});
```

---

### `sanitizeSvgContent(svgContent)`

Parses and sanitises external SVG content against an allowlist: keeps the drawing, text and filter elements of SVG and the
addresses it knows, drops scripts, style sheets, `foreignObject`, animations, `on*` handlers and active `href` values.
No `style` attribute is kept, and none reaches the parser (a `style-src` CSP would report each one): its declarations
that SVG also reads as presentation attributes (`fill`, `stroke`, `opacity`, `display`…) are written back as those
attributes, the others are dropped.

**Signature**:

```ts
sanitizeSvgContent(svgContent: string | null | undefined): SVGElement | null
```

```js
const svgEl = GeoLeaf.Security.sanitizeSvgContent(rawSvgString);
if (svgEl) {
    container.appendChild(svgEl);
}
```

---

### `validateNumber(value, min?, max?)`

Validates that a value is a finite number within a given interval.

**Signature**:

```ts
validateNumber(value: unknown, min?: number, max?: number): number | null
```

```js
const zoom = GeoLeaf.Security.validateNumber(urlParamZoom, 0, 22);
if (zoom === null) {
    // Invalid value — silently ignored
}
```

---

### `parseHtmlSafely(html, allowedTags?)`

Parses HTML against a tag allowlist. Converts disallowed elements into text nodes. A link keeps its `href` only in `http:` or `https:`, and opens in a new tab with `rel="noopener noreferrer"`.

**Signature**:

```ts
parseHtmlSafely(html: string, allowedTags?: string[]): DocumentFragment
```

Tags allowed by default: `p`, `br`, `strong`, `em`, `span`, `a`, `ul`, `ol`, `li`, `b`, `i`

```js
const fragment = GeoLeaf.Security.parseHtmlSafely(
    "<p>Text <b>bold</b> <script>alert(1)</script></p>"
);
// Returns a DocumentFragment with <script> converted to text node
container.appendChild(fragment);
```

---

### `sanitizeHTML(element, html, options?)`

Sanitises HTML and injects it into a DOM element safely. Main entry point for injecting HTML into the DOM.

**Signature**:

```ts
sanitizeHTML(element: Element, html: string | null | undefined, options?: SanitizeHtmlOptions): Element | null
```

**Options**:

- `stripAll: true` — removes every tag (text only)
- `allowedTags: string[]` — custom list of allowed tags

```js
// Inject sanitized HTML
GeoLeaf.Security.sanitizeHTML(container, poiDescription);

// Strip all tags
GeoLeaf.Security.sanitizeHTML(container, htmlContent, { stripAll: true });

// Custom allowed tags
GeoLeaf.Security.sanitizeHTML(container, htmlContent, {
    allowedTags: ["p", "strong", "em"],
});
```

---

### `parseXml(text, type?)`

Parses XML — a GPX or a KML file — under the Trusted Types policy of the core, `geoleaf-core`, when the
page enforces one.

```ts
parseXml(text: string, type?: "application/xml" | "text/xml"): Document
```

Any other type throws a `TypeError`.

---

## No CSRF module

`GeoLeaf.Security.CSRFToken` was removed in 3.4.0. It minted its token in the browser and checked it in the same context, so no server could verify it: it protected nothing while reading like a protection. GeoLeaf authenticates writes with the bearer token of `@geoleaf-plugins/connector`, which adds it to the requests it intercepts — and a browser never attaches a bearer token on its own, which is the condition a CSRF attack relies on.

---

## DOM clearing convention

**Rule**: to empty an element (remove its children), do not use `element.innerHTML = ''`.

Use instead:

| Method                                     | Usage                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `GeoLeaf.DOMSecurity.clearElement(el)`     | Empties through `removeChild` — preferable when children hold listeners   |
| `GeoLeaf.DOMSecurity.clearElementFast(el)` | Empties through `el.textContent = ''` — faster, for listener-free content |

**Example**:

```js
// Correct
GeoLeaf.DOMSecurity.clearElementFast(container);

// To avoid
container.innerHTML = "";
```

This convention guarantees a single DOM-clearing entry point. See `src/kernel/security/dom-security.ts`.

---

## XSS protection in GeoLeaf

### Where security is applied

The map of every place where data meets the DOM — the sink, what holds it, and the test that
reaches it — is §1.1 of the [security contract](SECURITY_CONTRACT.md). It is written once, there.

In short: feature popups and the side panel are built as **DOM nodes** (`textContent`), the hover
tooltip writes text escaped by `escapeHtml()` through a sink that accepts nothing else, icons and
sprites pass an allowlist (`DOMSecurity.setSafeHTML`, `sanitizeSvgContent()`), and links, images
and data addresses go through `validateUrl()`.

### Integration example

```js
// Layer writes go through Security automatically
GeoLeaf.Layers.addFeature("my-points", {
    type: "Feature",
    geometry: { type: "Point", coordinates: [-73.6, 45.5] },
    properties: {
        id: "point-user",
        label: userInput, // may contain malicious HTML
        description: userDesc, // may contain malicious HTML
    },
});

// Internally, the popup and the side panel write these values as text nodes, the
// tooltip escapes them, and href/src go through Security.validateUrl().
```

---

## Best practices

### Do

```js
// Prefer text nodes: nothing to escape, nothing to forget
title.textContent = userInput;

// Markup of your own around user data: escape for the context it lands in
const text = GeoLeaf.Security.escapeHtml(userInput); // between two tags
const attr = GeoLeaf.Security.escapeAttribute(userInput); // inside an attribute value
element.innerHTML = `<h1 title="${attr}">${text}</h1>`;

// Validate URLs before fetch
const safeUrl = GeoLeaf.Security.validateUrl(userProvidedUrl);
fetch(safeUrl).then(/* ... */);

// Use sanitizeHTML to inject arbitrary HTML
GeoLeaf.Security.sanitizeHTML(container, richTextFromServer);
```

### Avoid

```js
// NEVER insert raw user HTML directly
element.innerHTML = userInput; // XSS risk

// NEVER load unvalidated URLs
fetch(userUrl); // may be javascript:, file:, etc.

// DO NOT bypass sanitization
poi.properties.popupContent = unsafeHtml; // XSS possible

// DO NOT clear DOM with innerHTML = ''
element.innerHTML = ""; // use DOMSecurity.clearElement instead
```

---

## Tests

The Security module is covered by the suites under `packages/core/__tests__/security/` —
sanitisation, DOM sinks, XSS injection vectors, prototype pollution, permalink injection:

```bash
# From packages/core
npx vitest run __tests__/security
```

The run prints the counts; they are not copied here, where they would drift.

---

## References

- **OWASP XSS Prevention Cheat Sheet**: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- **MDN — Content Security Policy**: https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP
- **Errors module**: `docs/errors/GeoLeaf_Errors_README.md`

---

## See also

- `GeoLeaf.Validators` — structured data validation
- `GeoLeaf.Errors` — typed error handling
