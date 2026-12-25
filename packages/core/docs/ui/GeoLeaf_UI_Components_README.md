---
title: "GeoLeaf UI Components — Detailed documentation"
---

# GeoLeaf UI Components — Detailed documentation

**Modules**: `GeoLeaf._UIComponents`, `GeoLeaf.UI.Notifications`, and the UI components

**Version**: 3.0.0

**Source files (monorepo)**: `packages/core/src/modules/built-in/ui/`

---

## Overview

The GeoLeaf **UI component** system provides **reusable building blocks** for the map interface. These components standardise:

- DOM element creation with automatic cleanup
- Accordion and panel patterns
- Toast notifications
- Legend symbols (circles, lines, polygons)
- MapLibre controls (scale, coordinates)
- Event handling and UI state

---

## UI component architecture

```
built-in/ui/
├── ui-api.ts                        // Main orchestrator
├── theme.ts                         // Theme management (light/dark)
├── components.ts                    // Reusable DOM components (accordion…)
├── dom-utils.ts                     // resolveField, getActiveProfileConfig
├── event-delegation.ts              // Event delegation
├── pill-search.ts                   // "Pill" search field
├── desktop/                         // Desktop panel
│   ├── desktop-panel.ts
│   ├── desktop-panel-registry.ts
│   ├── desktop-panel-theme.ts
│   └── desktop-tabs-seam.ts
└── mobile/                          // Mobile toolbar
    ├── mobile-toolbar.ts
    ├── mobile-toolbar-pill.ts
    ├── mobile-toolbar-proximity.ts
    ├── mobile-toolbar-sheet.ts
    └── mobile-toolbar-state.ts
```

> **Moved out of `built-in/ui/` in v3.0.0.** The filter panel (`filter-panel*`,
> `filter-state-manager`) belongs to the `filter` capability; notifications to
> `toast-renderer`; the map controls (fullscreen, geolocation, theme, scale, coordinates) to
> their respective capabilities; feature-card rendering (`content-builder`) to `feature-info`.
> These modules no longer live here.

---

## Module 1: `GeoLeaf._UIComponents` (reusable components)

### Role

Provides **reusable components** for Legend and LayerManager: accordions, legend symbols, style elements.

### Main API

#### `createAccordion(container, config)`

Creates an accordion with a clickable header and a collapsible body.

**Parameters**:

- `container` (HTMLElement): parent container
- `config` (Object):
    - `layerId`: layer ID
    - `label`: accordion title
    - `collapsed`: initial state (collapsed or not)
    - `visible`: layer visible (greyed out when false)
    - `onToggle`: callback fired on toggle

**Returns**: `{ accordionEl, headerEl, bodyEl, toggleEl }`

**Example**:

```javascript
const legendContainer = document.querySelector(".gl-legend__body");

const { accordionEl, bodyEl } = GeoLeaf._UIComponents.createAccordion(legendContainer, {
    layerId: "parcs",
    label: "Parks and Gardens",
    collapsed: false,
    visible: true,
    onToggle: (layerId, isExpanded) => {
        console.log(`Accordion ${layerId} is now ${isExpanded ? "open" : "closed"}`);
    },
});

bodyEl.appendChild(document.createTextNode("Legend content"));
```

#### `renderCircleSymbol(container, config)`

Renders a circular symbol (for POIs/markers) with an optional SVG icon.

**Parameters**:

- `container`: symbol container
- `config`:
    - `radius`: radius in pixels (default: 8)
    - `fillColor`: fill colour
    - `color`: border colour
    - `weight`: border thickness
    - `fillOpacity`: opacity
    - `icon`: SVG sprite icon ID (e.g. `'#tree'`)
    - `iconColor`: icon colour

**Example**:

```javascript
const symbolContainer = document.createElement("div");

// Simple circle
GeoLeaf._UIComponents.renderCircleSymbol(symbolContainer, {
    radius: 10,
    fillColor: "#228B22",
    color: "#006400",
    weight: 2,
    fillOpacity: 0.8,
});

// Circle with icon
GeoLeaf._UIComponents.renderCircleSymbol(symbolContainer, {
    radius: 12,
    fillColor: "#FF5733",
    icon: "#restaurant",
    iconColor: "#FFFFFF",
});
```

#### `renderLineSymbol(container, config)`

Renders a line symbol (for roads/LineString).

```javascript
GeoLeaf._UIComponents.renderLineSymbol(symbolContainer, {
    color: "#3388ff",
    weight: 3,
    opacity: 1,
    dashArray: "5, 10",
});
```

#### `renderPolygonSymbol(container, config)`

Renders a polygon symbol (for areas/Polygon).

```javascript
GeoLeaf._UIComponents.renderPolygonSymbol(symbolContainer, {
    fillColor: "#3388ff",
    fillOpacity: 0.4,
    color: "#0066cc",
    weight: 2,
});
```

#### `attachEventHandler(element, eventType, handler)`

Attaches an event listener with automatic cleanup.

```javascript
const cleanup = GeoLeaf._UIComponents.attachEventHandler(button, "click", () =>
    console.log("Clicked!")
);

// Later: remove the listener
cleanup();
```

---

## Module 2: `GeoLeaf.UI.Notifications` (notifications.ts)

### Role

**Toast notification** system with animations and auto-dismiss.

### Main API

#### `init(config)`

Initialises the notification system.

**Config**:

- `container`: container selector (default: `'#gl-notifications'`)
- `maxVisible`: maximum number of visible toasts (default: 3)
- `durations`: durations per type (ms)
- `position`: position (`'bottom-center'`, `'top-right'`, etc.)
- `animations`: enable animations (default: true)

```javascript
GeoLeaf.UI.Notifications.init({
    container: "#gl-notifications",
    maxVisible: 5,
    position: "top-right",
    durations: {
        success: 2000,
        error: 7000,
    },
});
```

#### `success(message, duration?)`

```javascript
GeoLeaf.UI.Notifications.success("Data loaded successfully");
GeoLeaf.UI.Notifications.success("Save complete", 5000);
```

#### `error(message, duration?)`

```javascript
GeoLeaf.UI.Notifications.error("Unable to load the data");
GeoLeaf.UI.Notifications.error("Network error", 10000);
```

#### `warning(message, duration?)`

```javascript
GeoLeaf.UI.Notifications.warning("Unstable connection");
```

#### `info(message, duration?)`

```javascript
GeoLeaf.UI.Notifications.info("Loading...");
```

#### `clear()`

```javascript
GeoLeaf.UI.Notifications.clear();
```

### Generated HTML structure

```html
<div id="gl-notifications" class="gl-notifications gl-notifications--bottom-center">
    <div class="gl-toast gl-toast--success" role="alert" aria-live="polite">
        <div class="gl-toast__icon">✓</div>
        <div class="gl-toast__content">
            <div class="gl-toast__message">Data loaded successfully</div>
        </div>
        <button class="gl-toast__close" aria-label="Close">×</button>
    </div>
</div>
```

---

## Module 3: MapLibre controls

### Role

Every map control is now an **in-core capability**, enabled by configuration and installed by
its own `install.ts` (`capabilities/<id>/`). The `ui/controls.ts` aggregator file no longer
exists.

### Reading a control from code

No control is created by a call. Each capability installs its own control from its
configuration block and exposes a read-only namespace:

```javascript
// Geolocation — `geolocation` capability, on unless `modules.geolocation.enabled` is false
GeoLeaf.Geolocation.isEnabled();
GeoLeaf.Geolocation.getState(); // → { active, watchId, userPosition }

// Theme toggle — `theme-toggle` capability, off unless `modules.theme-toggle.enabled` is true
GeoLeaf.ThemeToggle.isEnabled();
GeoLeaf.ThemeToggle.getConfig(); // → { enabled, position }
```

> **Not on `GeoLeaf.UI`**: `initGeolocationControl()` and `initThemeToggleControl()` are internal
> to their capabilities. `initFullscreenControl()` (fullscreen is now an action of the
> toolbar) and `initPoiAddControl()` (`@geoleaf-plugins/editor` plugin, driven
> through `GeoLeaf.Editor`) were removed in v3.0.0 _(breaking)_. The scale, coordinates,
> branding and legend controls follow the same model: configuration, not calls.

### Configuration in profile.json

Each control is a capability, read from its own `modules.<name>` block. The geolocation
button, the coordinates readout and the scale are active unless their block says
`enabled: false`; the theme toggle is off unless its block says `enabled: true`. Fullscreen is
not a capability: it is an action of the toolbar.

```json
{
    "modules": {
        "geolocation": { "enabled": true },
        "theme-toggle": { "enabled": true },
        "coordinates": { "enabled": true },
        "scale": { "scaleNumeric": true, "scaleNivel": false }
    }
}
```

The keys of the scale are listed on [its own page](../config/SCALE_CONFIG.md).

---

## Module 4: Filtering system (filter-panel/)

### Architecture

The filtering system is split into dedicated modules:

```
filter-panel/
├── filter-panel-accordion.ts  // Filter panel accordions
├── lazy-loader.ts             // Lazy loading of the filter components
├── proximity-manual-mode.ts   // Manual entry of the proximity position
├── proximity-state.ts         // Geolocation state for the proximity filter
├── shared.ts                  // Shared utilities
└── svg-helpers.ts             // Inline SVG icon generation
```

### Generated UI components

**1. Text search**

```html
<div class="gl-filter-control gl-filter-control--search">
    <label for="search-input">Search</label>
    <input type="text" id="search-input" placeholder="Search..." />
</div>
```

**2. Category selector**

```html
<div class="gl-filter-control gl-filter-control--select">
    <label for="category-select">Category</label>
    <select id="category-select">
        <option value="">— All —</option>
        <option value="restaurant">Restaurants</option>
        <option value="hotel">Hotels</option>
    </select>
</div>
```

**3. Multi-selection checkboxes**

```html
<div class="gl-filter-control gl-filter-control--checkboxes">
    <label>Tags</label>
    <div class="gl-filter-checkboxes">
        <label><input type="checkbox" value="parking" /> Parking</label>
        <label><input type="checkbox" value="wifi" /> WiFi</label>
    </div>
</div>
```

**4. Proximity filter**

```html
<div class="gl-filter-control gl-filter-control--proximity">
    <label>Proximity</label>
    <input type="range" min="0" max="5000" step="100" value="1000" />
    <span class="proximity-value">1.0 km</span>
</div>
```

**5. Active tags**

```html
<div class="gl-filter-active-tags">
    <span class="gl-filter-tag" data-filter-type="category" data-filter-value="restaurant">
        Restaurant
        <button class="gl-filter-tag__remove">×</button>
    </span>
    <button class="gl-filter-clear-all">Clear all</button>
</div>
```

### Filter state

```javascript
const filterState = {
    search: "restaurant",
    category: "food",
    subcategory: "",
    tags: ["parking", "wifi"],
    proximity: {
        enabled: true,
        radius: 1000, // metres
        center: [48.8566, 2.3522],
    },
};
```

---

## CSS theming

Every UI component uses **BEM CSS classes** to make customisation straightforward.

### CSS variables

The interface reads its colours, shadows and font from custom properties named `--gl-…`. They
are declared on `:root` and overridden under the theme class the application carries —
`.gl-theme-light` or `.gl-theme-dark`. The reference is the stylesheet itself,
`packages/core/src/css/geoleaf-theme.css`; the ones a host most often overrides:

| Token                                                        | Role                                                                                         |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `--gl-color-accent`                                          | The accent, as a **fill**: active buttons, highlights                                        |
| `--gl-color-accent-hover`                                    | The accent fill under the pointer                                                            |
| `--gl-color-accent-contrast`                                 | Text and icons drawn **on** an accent fill                                                   |
| `--gl-color-accent-text`                                     | The accent as a **text** colour, on a surface — the accent itself does not reach 4.5:1 there |
| `--gl-color-accent-soft`                                     | The accent's translucent veil (selected rows, soft highlights)                               |
| `--gl-color-focus-ring`                                      | The keyboard focus ring                                                                      |
| `--gl-color-state-indicator`                                 | The contour of a state (pressed, selected, on) — follows `--gl-color-accent-text`            |
| `--gl-color-border-field`                                    | The border of a text input or a select, at 3:1 on the surfaces                               |
| `--gl-font-family`                                           | The application's font stack, read by what is mounted on `document.body` too                 |
| `--gl-color-bg-surface`, `--gl-color-text-main`              | Surface and main text of panels and controls                                                 |
| `--gl-shadow-soft`, `--gl-shadow-medium`                     | Shadows of controls and panels                                                               |
| `--gl-accordion-header-bg`, `--gl-accordion-header-bg-hover` | Accordion headers                                                                            |

```css
/* A host palette: the four accent tokens move together. */
.gl-theme-light {
    --gl-color-accent: #0f766e;
    --gl-color-accent-hover: #115e59;
    --gl-color-accent-contrast: #ffffff;
    --gl-color-accent-text: #0f766e;
    --gl-color-state-indicator: var(--gl-color-accent-text);
}
```

A host that overrides `--gl-color-accent` sets `--gl-color-accent-text`,
`--gl-color-accent-contrast` and `--gl-color-accent-hover` with it: left alone, they keep the
default orange family, and a text written on the new accent may no longer be readable. Where it
sets `--gl-color-accent-text`, it redeclares `--gl-color-state-indicator` too: a `var()` is
resolved on the element that declares it, and the value inherited from `:root` would keep the
orange contour on every pressed control.

### Stacking scale

GeoLeaf has no stacking root of its own: its toolbar, selectors and panels are inserted next to
the map, in the host's element, and its windows in the host's `<body>`. Every GeoLeaf level
therefore competes with the host page. Since core 3.20.0 they all read one scale of tokens, kept
under **1050** — where common modal dialogs sit (a Bootstrap modal and its backdrop are 1055 and 1050) — so that a dialog the host opens covers GeoLeaf. Only GeoLeaf's signals stay above.

| Token                    | Default           | What it stacks                                                      |
| ------------------------ | ----------------- | ------------------------------------------------------------------- |
| `--gl-z-control`         | `1000`            | Map controls: toolbar, side panel, recentre button, theme selector  |
| `--gl-z-control-raised`  | `1001`            | A control that must beat its neighbour (filter toggle…)             |
| `--gl-z-control-tooltip` | `1010`            | A tooltip next to a control                                         |
| `--gl-z-map-popup`       | `1030`            | The feature popup                                                   |
| `--gl-z-panel`           | `1040`            | Fixed panels: feature, filter, table; at -1, install/update banners |
| `--gl-z-panel-popover`   | `1041`            | A toolbar popover over a panel (language, palette)                  |
| `--gl-z-floating`        | `1042` (+0 to +3) | Floating bars over a panel: mobile theme bar, proximity, search     |
| `--gl-z-panel-overlay`   | `1045`            | A panel's own menus                                                 |
| `--gl-z-sheet`           | `1046` (+0, +1)   | Mobile sheets and their backdrop                                    |
| `--gl-z-tooltip`         | `1048`            | The mobile toolbar's tooltip                                        |
| `--gl-z-window`          | `1049`            | GeoLeaf's own windows: share, print, cache, forms, viewers, login   |
| `--gl-z-signal`          | `1090` (+0 to +9) | Boot veil, notifications                                            |

```css
/* A host whose dialogs sit at 2000 lets GeoLeaf's windows sit just under them. */
:root {
    --gl-z-window: 1990;
}
```

Moving one token moves only what it names; the order between GeoLeaf's surfaces is the one the
defaults give, and a host that shifts the scale shifts it whole. `--gl-z-table-panel` and
`--gl-z-table-panel-overlay` still move the table's panel alone.

---

## Cross-module integration

### Example 1: Legend with accordions

```javascript
// In legend-renderer.ts
const { accordionEl, bodyEl } = GeoLeaf._UIComponents.createAccordion(container, {
    layerId: "parcs",
    label: "Parks and Gardens",
    collapsed: false,
    visible: true,
});

const items = [
    { label: "Urban park", color: "#228B22" },
    { label: "Public garden", color: "#90EE90" },
];

items.forEach((item) => {
    const itemEl = document.createElement("div");
    itemEl.className = "gl-legend__item";
    bodyEl.appendChild(itemEl);

    GeoLeaf._UIComponents.renderCircleSymbol(itemEl, {
        fillColor: item.color,
        radius: 8,
    });

    const labelEl = document.createElement("span");
    labelEl.className = "gl-legend__item-label";
    labelEl.textContent = item.label;
    itemEl.appendChild(labelEl);
});
```

### Example 2: Notification after loading

```javascript
// After loading a GeoJSON layer (internal module)
fetch(layerUrl)
    .then(() => {
        GeoLeaf.UI.Notifications.success('Layer "parcs" loaded successfully');
    })
    .catch((error) => {
        GeoLeaf.UI.Notifications.error(`Loading error: ${error.message}`);
    });
```

---

## Limitations

1. **Notifications**: at most 3 simultaneous toasts (configurable through `maxVisible`)
2. **Accordions**: multi-level nesting (accordions inside accordions) is not supported
3. **Symbols**: SVG icons require a defined SVG sprite
4. **Proximity filters**: computed client-side (can be slow beyond 10k POIs)

---

## Related modules

- **[GeoLeaf.Legend](../legend/GeoLeaf_Legend_README.md)**: uses accordions and symbols
- **[GeoLeaf.LayerManager](../layer-manager/GeoLeaf_LayerManager_README.md)**: uses UI components
- **[GeoLeaf.Filter](../API_REFERENCE.md#filter--the-filter-panel-singular)**: attribute filtering (the plural `GeoLeaf.Filters` was removed in v3.1)
- **[GeoLeaf.Layers](../API_REFERENCE.md#layers--feature-data)**: layer data (the POI module was dissolved in v3)
