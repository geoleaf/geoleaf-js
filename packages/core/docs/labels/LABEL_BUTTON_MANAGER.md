---
title: "Label Button Manager"
description: "The internal manager of the button that shows or hides the labels of a layer: purpose, architecture and behaviour."
---

# Label Button Manager

**Module:** `packages/core/src/capabilities/labels/label-button-manager.ts`

## Table of Contents

1. [Purpose & Architecture](#purpose--architecture)
2. [API Reference](#api-reference)
3. [State Management](#state-management)
4. [Decision Logic](#decision-logic)
5. [Integration Examples](#integration-examples)
6. [Testing](#testing)

---

## Purpose & Architecture

### Overview

The **Label Button Manager** is a centralized controller for label toggle buttons in the Layer Manager. It provides a single source of truth for button creation, state synchronization, and decision logic.

### Responsibilities

1. **Create** label buttons during first render of a layer in Layer Manager
2. **Synchronize** button state (enabled/disabled, active/inactive)
3. **Apply** consistent decision logic across all layers

### Key Design Principles

- **Single Responsibility**: One module handles ALL label button logic
- **Stateless**: nothing is cached — each repaint derives the button from live state
- **Synchronous**: a repaint happens on the call, with no timer between the two
- **Defensive Coding**: Handles missing DOM elements gracefully

### Source file structure

```
packages/core/src/capabilities/labels/
├── label-button-manager.ts       // Centralized button manager (this module)
├── labels.ts                     // Label rendering engine
└── label-renderer.ts             // Low-level label rendering
```

---

## API Reference

### Public Methods

#### `createButton(layerId, controlsContainer)`

Creates a label button for a layer during first render.

**Parameters:**

- `layerId` (string, required) - Layer identifier
- `controlsContainer` (HTMLElement, required) - DOM container for layer controls

**Returns:**

- `HTMLElement` - The created button element
- `null` - If parameters are missing or creation fails

**Behavior:**

- Checks if button already exists (prevents duplicates)
- Creates button with label icon
- Names the layer in `aria-label` (`aria.labels.toggle_named`), or uses `aria.labels.toggle` when its name is unknown; `title` is `aria.labels.toggle`
- Attaches click handler for label toggle
- Inserts button before visibility toggle in controls
- Initially disabled until first sync

**Example:**

```javascript
// Called by Layer Manager during first render
const button = GeoLeaf._LabelButtonManager.createButton("poi-restaurants", controlsContainer);
```

**DOM Structure:**

```html
<button
    class="gl-layer-manager__label-toggle gl-layer-manager__label-toggle--disabled"
    type="button"
    disabled
    aria-label="…"
    title="…"
>
    <span class="gl-layer-manager__label-toggle-icon" aria-hidden="true">🏷️</span>
</button>
```

---

#### `syncImmediate(layerId)`

::: tip Use the public route — `GeoLeaf.Labels.syncLayerControl(layerId)`
`_LabelButtonManager` is internal and may change without notice. The public route delegates to the
method described here.
:::

Synchronizes button state immediately.

**Parameters:**

- `layerId` (string, required) - Layer identifier

**Returns:** void

**Behavior:**

- Re-reads the layer's state and repaints the button, synchronously
- No-op on an empty `layerId`, when the layer has no row on screen, or when `modules.labels.enabled` is `false`

**Example:**

```javascript
// Called after layer visibility toggle
GeoLeaf.Labels.syncLayerControl("poi-restaurants");
```

**Use Cases:**

- Layer visibility toggled
- User action requiring immediate visual feedback
- Critical state changes

---

### Internal Methods

#### `_doSync(layerId)` (private)

Executes the actual synchronization logic.

**Process:**

1. Find button in DOM (with fallback to create if missing)
2. Collect current state using `_getState()`
3. Apply state to button using `_applyState()`

**Fallback Behavior:**

- If button not found but layer item exists, creates button on-the-fly
- Logs debug messages for troubleshooting
- Handles missing DOM elements gracefully

---

#### `_getState(layerId)` (private)

Collects current state from all relevant components.

**Returns:**

```javascript
{
  layerId: "poi-restaurants",
  layerExists: true,
  layerVisible: true,
  labelEnabled: true,
  areLabelsActive: false
}
```

**State Properties:**

- `layerId` - Layer identifier
- `layerExists` - Layer found in `GeoJSONCore.getLayerById()`
- `layerVisible` - Layer visibility from `_visibility.current`
- `labelEnabled` - The labels of the layer are enabled: the `label` object of its style, or the `labels` block of its configuration when the style has none
- `areLabelsActive` - Labels currently displayed for this layer

**Dependencies:**

- `GeoJSONCore.getLayerById()` - Layer data access (internal module `kernel/geojson/core.ts`)
- `Labels.areLabelsEnabled()` - Label visibility status (internal module `capabilities/labels/labels.ts`)

---

#### `_applyState(button, state)` (private)

Applies decision logic to button based on collected state.

**Parameters:**

- `button` (HTMLButtonElement) - Button to update
- `state` (Object) - State from `_getState()`

**Decision Logic:**

```
Can Use Labels = layerVisible AND labelEnabled

IF Can Use Labels:
  - button.disabled = false
  - Remove "gl-layer-manager__label-toggle--disabled"
  - IF areLabelsActive AND layerVisible:
      - Add "gl-layer-manager__label-toggle--on"
      - aria-pressed = "true"
  - ELSE:
      - Remove "gl-layer-manager__label-toggle--on"
      - aria-pressed = "false"
ELSE:
  - button.disabled = true
  - Add "gl-layer-manager__label-toggle--disabled"
  - Remove "gl-layer-manager__label-toggle--on"
  - aria-pressed = "false"
```

**CSS Classes:**

- `gl-layer-manager__label-toggle` - Base class (always present)
- `gl-layer-manager__label-toggle--disabled` - Button is disabled (grayed out)
- `gl-layer-manager__label-toggle--on` - Labels are active (highlighted)

---

## State Management

### The module holds NO state

The appearance of the button is derived, on each call, from state read live elsewhere — see
[State Sources](#state-sources) just below. Nothing is cached, so nothing can go stale.

---

### State Sources

The module does NOT store layer state. It queries live state from:

1. **`GeoJSONCore.getLayerById()`** (imported from `kernel/geojson/core.ts`)
    - `_visibility.current` - Layer visibility
    - `currentStyle.label`, else the `labels` block of the configuration - Label configuration

2. **`Labels.areLabelsEnabled()`** (imported from `capabilities/labels/labels.ts`)
    - Current label visibility for layer

**Benefits:**

- Single source of truth (no synchronization issues)
- Always reflects latest state
- No stale data

---

## Decision Logic

### Rules

The button follows these **simple rules**:

1. **Button is ALWAYS visible** for all layers
2. **Button is clickable** IF:
    - Layer is visible (`_visibility.current = true`)
    - AND the labels of the layer are enabled, by its style or by its configuration
3. **Button is disabled (grayed)** IF:
    - Layer is hidden
    - OR its labels are not enabled
4. **Button shows active state** IF:
    - Button is clickable
    - AND labels are currently displayed

### Visual States

| Layer Visible | label.enabled | Button State       |
| ------------- | ------------- | ------------------ |
| Yes           | Yes           | Enabled, can click |
| Yes           | No            | Disabled, grayed   |
| No            | Yes           | Disabled, grayed   |
| No            | No            | Disabled, grayed   |

### Flowchart

```
┌─────────────────┐
│  Button Render  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Is Layer ON?   │
└────────┬────────┘
         │
    ┌────┴────┐
    │ NO      │ YES
    ▼         ▼
┌──────┐  ┌──────────────────┐
│ Gray │  │ label.enabled?   │
│ OUT  │  └────────┬─────────┘
└──────┘           │
              ┌────┴────┐
              │ NO      │ YES
              ▼         ▼
          ┌──────┐  ┌──────────┐
          │ Gray │  │ ENABLED  │
          │ OUT  │  │ clickable│
          └──────┘  └─────┬────┘
                          │
                          ▼
                  ┌───────────────┐
                  │ areLabelsOn?  │
                  └───────┬───────┘
                          │
                     ┌────┴────┐
                     │ NO      │ YES
                     ▼         ▼
                  ┌──────┐  ┌──────┐
                  │Normal│  │Active│
                  └──────┘  └──────┘
```

---

## Integration Examples

### Example 1: Layer Manager Initial Render

The layer manager does not call this module. It announces that the controls of a row are drawn, and
the `labels` capability answers by creating the button, in `capabilities/labels/lifecycle.ts`:

```javascript
LabelButtonManager.createButton(detail.layerId, detail.controlsContainer);
```

---

### Example 2: Style Loader Sync

```javascript
// After loading new style file
async function loadStyle(layerId, styleId) {
    const styleData = await fetchStyle(layerId, styleId);

    // Apply style to layer
    applyStyle(layerId, styleData);

    // Repaint the label control through the public route.
    GeoLeaf.Labels?.syncLayerControl(layerId);
}
```

---

### Example 3: Layer Visibility Toggle

Showing or hiding a layer repaints its button without any call of yours
(`kernel/geojson/layers/visibility.ts`):

```javascript
GeoLeaf.Layers.setVisibility("poi-restaurants", false, "user");
```

---

### Example 4: Label Toggle Click Handler

**Internal to createButton():**

```javascript
const onLabelToggle = function (ev) {
    ev.stopPropagation();
    ev.preventDefault();
    if (button.disabled) return;

    // The labels of the style, else those of the layer's configuration
    const layerData = GeoJSONCore.getLayerById(layerId);
    const labelEnabled = resolveLayerLabelConfig(layerData)?.enabled === true;

    if (!labelEnabled) return;

    // Toggle labels via Labels module
    const newState = Labels.toggleLabels(layerId);

    // Update button visual immediately
    if (newState) {
        button.classList.add("gl-layer-manager__label-toggle--on");
        button.setAttribute("aria-pressed", "true");
    } else {
        button.classList.remove("gl-layer-manager__label-toggle--on");
        button.setAttribute("aria-pressed", "false");
    }
};
```

---

## Testing

### Test File

**Location:** `packages/core/__tests__/capabilities/labels/` (`label-button-manager.test.ts`, `label-button-visibility.test.ts`)

### Test Coverage

The test suite covers:

1. **Button Creation**
    - Creates button with correct structure
    - Prevents duplicate buttons
    - Inserts button in correct position
    - Returns null for invalid parameters

2. **State Synchronization**
    - `_doSync()` (private) finds the button, reads the state, repaints
    - `syncImmediate()` delegates to it; `GeoLeaf.Labels.syncLayerControl()` is the public route
    - Handles missing buttons gracefully

3. **Decision Logic**
    - Button enabled when layer visible + label.enabled
    - Button disabled when layer hidden
    - Button disabled when label.enabled = false
    - Active state reflects label visibility

4. **Integration**
    - Works with Layer Manager render
    - Responds to visibility toggles
    - Updates on style changes
    - Handles missing GeoLeaf modules

### Running Tests

```bash
# Run all label tests
npm test -- labels

# Run button manager tests specifically
npm test -- label-button-visibility.test.ts

# Run with coverage
npm run test:coverage
```

### Sample Test

```javascript
describe("LabelButtonManager", () => {
    test("button enabled when layer visible and label.enabled", () => {
        const layerId = "test-layer";

        // Setup layer
        mockLayer(layerId, {
            visible: true,
            style: { label: { enabled: true } },
        });

        // Create button
        const button = GeoLeaf._LabelButtonManager.createButton(layerId, container);

        // Sync state
        GeoLeaf._LabelButtonManager.syncImmediate(layerId);

        // Assertions
        expect(button.disabled).toBe(false);
        expect(button.classList.contains("gl-layer-manager__label-toggle--disabled")).toBe(false);
    });
});
```

---

## Best Practices

### Which method to call

There is one synchronisation path, and every row below names it.

| Scenario                   | Path                        | Reason                                  |
| -------------------------- | --------------------------- | --------------------------------------- |
| Style file loaded          | `Labels.syncLayerControl()` | The public route                        |
| Theme changed              | `Labels.syncLayerControl()` | What `theme-applier/visibility.ts` does |
| Configuration updated      | `Labels.syncLayerControl()` | Same                                    |
| Layer visibility toggled   | `Labels.syncLayerControl()` | Same                                    |
| Button clicked             | internal                    | Handled by the click handler            |
| Layer removed from the map | `Labels.syncLayerControl()` | Same                                    |

### Performance Tips

1. **There is a single public path: `GeoLeaf.Labels.syncLayerControl()`**

    Each call repaints one layer's control on the spot — there is no timer anywhere in the
    module, so nothing coalesces a burst on your behalf. A repaint is a handful of DOM reads
    and class toggles on a single element, so a batch is cheap; if a caller ever needs to
    coalesce, that is the caller's own job.

    ```javascript
    // The public path, for a batch as much as for a single layer.
    layerIds.forEach((id) => GeoLeaf.Labels.syncLayerControl(id));
    ```

2. **Trust the decision logic**

    ```javascript
    // Do not manually disable/enable buttons
    // Let _applyState() handle it
    ```

### Debugging

**Enable debug logging:**

```javascript
GeoLeaf.Log.setLevel("debug");
```

**Check button state in console:**

```javascript
// Get button
const button = document.querySelector(
    '[data-layer-id="poi-restaurants"] .gl-layer-manager__label-toggle'
);

// Inspect state
console.log({
    disabled: button.disabled,
    classes: button.className,
    ariaPressed: button.getAttribute("aria-pressed"),
});

// Get layer state (internal)
const state = GeoLeaf._LabelButtonManager._getState("poi-restaurants");
console.log("Layer state:", state);
```

---

## Related Documentation

- **[Layer Manager](../layer-manager/GeoLeaf_LayerManager_README.md)** — Layer Manager integration
- **[GeoLeaf.Legend](../legend/GeoLeaf_Legend_README.md)** — Legend module
