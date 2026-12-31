---
title: "GeoLeaf UI Components — Detailed documentation"
description: "The building blocks the GeoLeaf interface shares: accordions, legend symbols, notifications, and the CSS variables that dress it."
---

# GeoLeaf UI Components — Detailed documentation

The building blocks the interface shares — accordions, legend symbols, notifications — and the CSS
variables that dress it. The code is under `packages/core/src/kernel/ui/`.

---

## `GeoLeaf._UIComponents` — accordions and symbols

Used by the legend, the layer panel and the print plugin. The leading underscore says what it is: an
internal object, that a page may read and that may change without notice.

### `createAccordion(container, config)`

A header that folds a body.

- `container` (HTMLElement): where it goes
- `config`:
    - `layerId`: layer ID
    - `label`: its title
    - `collapsed`: folded at start
    - `visible`: `false` greys it out, and it no longer opens
    - `onToggle(layerId, isExpanded)`: called on each click

**Returns**: `{ accordionEl, headerEl, bodyEl, toggleEl }`

```javascript
const holder = document.createElement("div");

const { bodyEl } = GeoLeaf._UIComponents.createAccordion(holder, {
    layerId: "parcs",
    label: "Parks and gardens",
    collapsed: false,
    onToggle: (layerId, isExpanded) => console.info(layerId, isExpanded),
});

bodyEl.textContent = "Legend content";
```

### `createToggleButton(container, config)`

A button with two states, written in `aria-pressed`. `config`: `id`, `isActive`, `className`, `label`,
`title`, `onToggle(id, isActive, event)`. **Returns** the button.

### Symbols

Each one draws a symbol in `container` and returns the element made.

| Function                                 | Draws                | Main keys of `config`                                                             |
| ---------------------------------------- | -------------------- | --------------------------------------------------------------------------------- |
| `renderCircleSymbol(container, config)`  | A point              | `radius` (24), `fillColor`, `fillOpacity`, `color`, `weight`, `icon`, `iconColor` |
| `renderLineSymbol(container, config)`    | A line               | `width` (3), `color`, `opacity`, `style`, `dashArray`, `outlineColor`             |
| `renderPolygonSymbol(container, config)` | An area              | `fillColor`, `fillOpacity`, `borderColor`, `weight`, `hatch`, `rounded`           |
| `renderStarSymbol(container, config)`    | A row of stars       | `count` (5), `color`, `size` (12)                                                 |
| `renderSymbol(container, config)`        | The one `type` names | `type`: `circle`, `line`, `polygon`, `star`, `icon`, `proportional`, `image`      |

```javascript
const swatch = document.createElement("div");

GeoLeaf._UIComponents.renderCircleSymbol(swatch, {
    radius: 10,
    fillColor: "#228b22",
    color: "#006400",
    weight: 2,
    fillOpacity: 0.8,
});
```

An `icon` is the id of a symbol of the profile's sprite, which must be loaded.

### `attachEventHandler(element, eventName, handler)`

Adds a listener. A click no longer reaches the map underneath. It returns nothing: keep the handler to
remove it.

---

## `GeoLeaf.UI.Notifications` — toasts

The functions are listed in [GeoLeaf.UI](./GeoLeaf_UI_README.md#notifications). What to know of their
behaviour:

- an information or a success stays 3 seconds, a warning 4, an error until it is closed;
- the time stops while the pointer or the focus is on the toast;
- three toasts that fade show at a time, and two that stay; the others wait, errors first;
- they stand at the bottom centre of the page, and rise when a panel or a window is open there;
- the message is written as text, never as HTML.

```html
<div id="gl-notifications" class="gl-notifications gl-notifications--bottom-center">
    <div class="gl-toast gl-toast--success gl-toast--visible">
        <span class="gl-toast__message">Data loaded</span>
        <button class="gl-toast__close" aria-label="Close">×</button>
    </div>
</div>
```

A page that has its own `#gl-notifications` keeps it. The messages are read out through separate live
regions, not by the toast.

---

## CSS theming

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
/* A host palette: two colours, one for each theme. */
:root {
    --gl-palette-light: #0f766e;
    --gl-palette-dark: #5eead4;
}
```

The header, the open tab, the ribbon, the main buttons, the selections and the text written in the
accent are all derived from these two colours. `--gl-palette-light` carries white text and
`--gl-palette-dark` dark text: choose them at 4.5:1 or more. A host may still set one derived token
alone, on `.gl-theme-light` and `.gl-theme-dark`.

### Stacking scale

GeoLeaf has no stacking root of its own: its bars and panels are inserted next to
the map, in the host's element, and its windows in the host's `<body>`. Every GeoLeaf level
therefore competes with the host page. Since core 3.20.0 they all read one scale of tokens, kept
under **1050** — where common modal dialogs sit (a Bootstrap modal and its backdrop are 1055 and 1050) — so that a dialog the host opens covers GeoLeaf. Only GeoLeaf's signals stay above.

| Token                   | Default           | What it stacks                                           |
| ----------------------- | ----------------- | -------------------------------------------------------- |
| `--gl-z-control`        | `1000`            | Map controls, recentre button                            |
| `--gl-z-control-raised` | `1001`            | A control that must beat its neighbour                   |
| `--gl-z-map-popup`      | `1030`            | The feature popup                                        |
| `--gl-z-panel`          | `1040`            | Panels: feature card, table; at -1, the banners that ask |
| `--gl-z-panel-overlay`  | `1045`            | The bars, and a panel's own menus                        |
| `--gl-z-sheet`          | `1046` (+0, +1)   | The sheet of a phone, its backdrop                       |
| `--gl-z-window`         | `1049`            | GeoLeaf's own windows: forms, viewers, sign-in           |
| `--gl-z-signal`         | `1090` (+0 to +9) | Boot veil, notifications                                 |

```css
/* A host whose dialogs sit at 2000 lets GeoLeaf's windows sit just under them. */
:root {
    --gl-z-window: 1990;
}
```

Moving one token moves only what it names; the order between GeoLeaf's surfaces is the one the
defaults give, and a host that shifts the scale shifts it whole. `--gl-z-table-panel-overlay`
still moves the export menu of the table alone.

---

## Related modules

- **[GeoLeaf.UI](./GeoLeaf_UI_README.md)**: panels, tools, menu, theme
- **[GeoLeaf.Legend](../legend/GeoLeaf_Legend_README.md)**: uses the accordions and the symbols
- **[GeoLeaf.LayerManager](../layer-manager/GeoLeaf_LayerManager_README.md)**: the layer panel
- **[GeoLeaf.Filter](../API_REFERENCE.md#filter--the-filter-panel-singular)**: the filter panel
