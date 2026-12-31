# GeoLeaf Testing Guide

## Overview

GeoLeaf uses **Vitest** for unit testing. This guide documents testing patterns, best practices, and key insights from the test suite development.

**Test Coverage:** measured by Istanbul and gated per package; `npm run test:coverage` prints the core's figures.

**Framework:** Vitest 4, environnement `happy-dom`, pool `forks` pour le cœur (`vmForks`
pour la plupart des plugins) — voir `packages/core/vitest.config.ts` et la fabrique
`@geoleaf/build-config/vitest/base.mjs`.

**Map engine:** MapLibre GL JS ^6.22

---

## Test Suites

### 1. `environment.test.ts`

Validates test environment setup:

- Vitest configuration

- Global helpers availability

- DOM availability (`happy-dom`)

- Fetch mock setup

### 2. `api/helpers.test.ts`

Tests `GeoLeaf.Helpers`: DOM access and classes, animation frames, abort controllers, lazy loading, event
listeners and delegation, `deepClone()`, `isEmpty()`, `wait()`, `retryWithBackoff()`.

### 3. `utils/utils.test.ts`

Tests `GeoLeaf.Utils`: `validateUrl()`, `deepMerge()`, `ensureMap()`, `mergeOptions()`, `fireMapEvent()`,
`debounce()`, `throttle()`, `getDistance()`, `resolveField()`.

### 4. `security/security.test.ts`

Tests the security module (`kernel/security/`): `escapeHtml()`, `escapeAttribute()`, `validateUrl()`,
`validateCoordinates()`, `containsDangerousHtml()`, `stripHtml()`, and real attack scenarios.

### 5. `api/core.test.ts`

Checks that the `Core` facade (`src/api/geoleaf.core.ts`) is exported.

The other suites are sorted by domain in `packages/core/__tests__/`.

---

## Testing Patterns & Best Practices

### Pattern 1: No Exceptions, Only Logging

The layer-data API logs errors instead of throwing exceptions. Reading an
unknown — or not-yet-loaded — layer yields an empty result, not a crash.

**Example**:

```javascript
// INCORRECT - Test expects exception
test("should throw on an unknown layer", () => {
    expect(() => {
        GeoLeaf.Layers.getFeatures("no-such-layer");
    }).toThrow();
});

// CORRECT - Test checks return value
test("should return an empty array on an unknown layer", () => {
    const result = GeoLeaf.Layers.getFeatures("no-such-layer");
    expect(result).toEqual([]);
});
```

**Rationale**:

- Better user experience (no crashes)

- Errors logged to console for debugging

- Functions return `null` or `undefined` on failure

- Caller can check return value and handle gracefully

**Affected modules**: layer data and its readers

---

### Pattern 2: Lazy DOM Creation

DOM elements are created on-demand, not during initialization.

**Example**:

```javascript
// The detail the capability receives when a feature is clicked
const detail = {
    layerId: "poi",
    featureId: "test",
    properties: { name: "Test" },
    geometry: { type: "Point", coordinates: [-73, 45] },
    lngLat: { lat: 45, lng: -73 },
    point: { x: 0, y: 0 },
};

// INCORRECT - Expects the DOM before the action that creates it
test("should create the side panel", () => {
    // The capability installs itself: there is no init call to make
    const panel = document.querySelector(".gl-poi-sidepanel");
    expect(panel).toBeTruthy(); // FAILS - element doesn't exist yet
});

// CORRECT - Tests the capability, not the DOM
test("should expose the feature-info capability", () => {
    // The side panel is created lazily
    expect(GeoLeaf.FeatureInfo.isEnabled()).toBe(true);
});

// ALSO CORRECT - Trigger creation, then test
test("should create the side panel on demand", () => {
    GeoLeaf.FeatureInfo.openSidePanel(detail);
    // Now the DOM element exists
    const panel = document.querySelector(".gl-poi-sidepanel");
    expect(panel).toBeTruthy();
});
```

> The class is set by `packages/core/src/capabilities/feature-info/surfaces/sidepanel.ts`. In the interface, the card is shown in the pane beside the map (`kernel/ui/shell/card-pane.ts`).

**Rationale**:

- Performance optimization (no unnecessary DOM manipulation)

- Memory efficiency (create only when needed)

- Cleaner initialization code

**Affected components**: Sidepanel, popups, UI overlays

---

### Pattern 3: Check what is rendered, not what is stored

The data of a feature is stored as it came; escaping and URL checks happen when it is rendered. A security test therefore
looks at the rendered element. Text is **escaped, not removed**: looking for the absence of the string is the wrong test,
looking for the absence of the element is the right one.

```javascript
const el = document.createElement("div");
el.innerHTML = GeoLeaf.Security.escapeHtml("<img src=x onerror=alert(1)>");

expect(el.querySelector("img")).toBeNull();
expect(el.textContent).toBe("<img src=x onerror=alert(1)>");
```

`packages/core/__tests__/security/security.test.ts` holds the attack scenarios.

---

## Mock Setup

### MapLibre GL JS Mock

Located in `__tests__/__mocks__/maplibre-gl.ts`. Provides comprehensive MapLibre GL JS API mocking:

```typescript
// Single source of truth for all maplibregl.* mocks.
// Covers the full surface used by MaplibreAdapter, the layer builders it
// delegates to, and all MapLibre-dependent test files.

import maplibreglMock from "./__mocks__/maplibre-gl.js";
globals["maplibregl"] = maplibreglMock;
```

The mock covers:

- `Map` — full map instance with sources, layers, events, controls
- `Marker` — marker with popup binding, drag support
- `Popup` — popup with content setters
- `LngLatBounds` — bounding box helpers
- `NavigationControl`, `ScaleControl`, `GeolocateControl` — control constructors

**Key capabilities of the map mock:**

- `addSource()` / `removeSource()` / `getSource()` — source lifecycle with `setData()` support
- `addLayer()` / `removeLayer()` / `getLayer()` — layer lifecycle
- `on()` / `off()` / `fire()` — event system with full handler registry
- `addControl()` / `removeControl()` — control management

The mock uses `vi.fn()` throughout, imported from `vitest`.

---

## Running Tests

```bash
# Run every package (through turbo; takes no file name)
npm test

# Run one test file, from packages/core
npx vitest run __tests__/geojson/geojson-layers.test.ts

# With the coverage gate
npm run test:coverage

# Watch mode, from packages/core
npx vitest

# Detailed output
npx vitest run --reporter=verbose
```

---

## Coverage and thresholds

- **Coverage:** `npm run test:coverage` for the core, `npm run test:coverage:all` for every package
- **Thresholds:** in each `packages/*/vitest.config.ts`, raised with the measurements, never lowered

---

## Common Testing Pitfalls

### 1. Assuming Synchronous DOM Creation

**Wrong**: Expecting DOM elements immediately after `init()`

**Right**: Trigger the action that creates DOM, then test

### 2. Testing Implementation Instead of Behavior

**Wrong**: Checking internal data structures

**Right**: Testing rendered output and user-visible behavior

### 3. Expecting Exceptions Where None Are Thrown

**Wrong**: Using `.toThrow()` for functions that log errors

**Right**: Check return values (`null`, `undefined`, `false`)

### 4. Testing Raw Data Instead of Processed Output

**Wrong**: Checking stored POI data for sanitization

**Right**: Checking rendered popup HTML for sanitized content

---

## References

- **Vitest Documentation**: https://vitest.dev/
- **MapLibre GL JS Documentation**: https://maplibre.org/maplibre-gl-js/docs/
