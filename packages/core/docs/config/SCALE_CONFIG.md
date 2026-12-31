---
title: "Scale control configuration (modules.scale)"
description: "Settings of the modules.scale block: scale bar, numeric scale and zoom level shown on a GeoLeaf map, with their defaults."
---

# Scale control configuration (`modules.scale`)

## Description

The `ScaleControl` module displays the map scale in several forms: the graphic scale bar of MapLibre GL JS ScaleControl, a numeric scale (for example 1:250 000), and the zoom level. The interface shows it in its status bar, and in the settings on a phone; it offers an interactive scale editing option.

## Code location

- **Module**: `packages/core/src/capabilities/scale/scale-control.ts`
- **Initialisation**: automatic — the capability installs the control when the application is ready. The control is reachable as `GeoLeaf.Scale`.
- **Configuration**: `packages/core/src/capabilities/scale/config.ts` — the block read, and its defaults

## Configuration structure

The control reads the `modules.scale` block of the profile. It is active without it: every key
below has a default, and a profile declares only what it changes.

> `modules.scale` is not the `scaleConfig` block of a **layer**, which bounds the scales at which
> that layer is drawn (`minScale`, `maxScale`).

```json
{
    "modules": {
        "scale": {
            "scaleGraphic": true,
            "scaleNumeric": true,
            "scaleNumericEditable": false,
            "scaleNivel": true,
            "position": "bottomleft"
        }
    }
}
```

## Available parameters

### enabled (boolean)

Turns the control on or off as a whole. **Default value:** `true`.

### scaleGraphic (boolean)

Enables or disables the MapLibre GL JS graphic scale (horizontal bar with graduations).

**Default value:** `true`

**Behaviour:**

- `true`: displays the native MapLibre GL JS graphic scale (ScaleControl)
- `false`: hides the graphic scale

**Example:**

```json
{
    "modules": {
        "scale": {
            "scaleGraphic": true,
            "position": "bottomleft"
        }
    }
}
```

### scaleNumeric (boolean)

Enables or disables the numeric scale, displayed in the "1:250 000" format.

**Default value:** `true`

**Behaviour:**

- `true`: displays the numeric scale in a dedicated block
- `false`: hides the numeric scale

**Format:** the scale is computed automatically from the zoom level and the latitude of the map centre.

**Example:**

```json
{
    "modules": {
        "scale": {
            "scaleNumeric": true,
            "position": "bottomleft"
        }
    }
}
```

**Rendering:** `1:250 000` (spaces as thousands separators)

### scaleNumericEditable (boolean)

Turns the numeric scale into an editable input field. A target scale can be typed in, and the map adjusts to the matching zoom level.

**Default value:** `true`

**Prerequisite:** `scaleNumeric` must be `true`

**Behaviour:**

- `true`: the scale becomes an editable input field
- `false`: the scale is read-only

**Usage:**

1. Click the field
2. Type a scale in the "1:xxx xxx" format (for example "1:100 000")
3. Confirm with Enter or by clicking elsewhere
4. The map zooms to reach that scale

**Example:**

```json
{
    "modules": {
        "scale": {
            "scaleNumeric": true,
            "scaleNumericEditable": true,
            "position": "bottomleft"
        }
    }
}
```

**Accepted formats:**

- `1:250000`
- `1:250 000`
- `1: 250000`

### scaleNivel (boolean)

Enables or disables the display of the MapLibre GL JS zoom level (for example "Zoom: 12").

**Default value:** `true`

**Behaviour:**

- `true`: displays the current zoom level
- `false`: hides the zoom level

**Example:**

```json
{
    "modules": {
        "scale": {
            "scaleNivel": true,
            "position": "bottomleft"
        }
    }
}
```

**Rendering:** `Zoom: 12.00`

### position (string)

The corner of the map that holds the control when the page has no interface (no element of class
`gl-main`). With the interface, the status bar holds it, and this key has no effect.

**Default value:** `"bottomleft"`

**Possible values:**

- `"topleft"`: top-left corner
- `"topright"`: top-right corner
- `"bottomleft"`: bottom-left corner (recommended, same position as branding/coordinates)
- `"bottomright"`: bottom-right corner

**Example:**

```json
{
    "modules": {
        "scale": {
            "scaleGraphic": true,
            "scaleNumeric": true,
            "scaleNivel": true,
            "position": "bottomright"
        }
    }
}
```

## Usage examples

### Graphic scale only

The numeric scale and the zoom level are shown by default: they are turned off by name.

```json
{
    "modules": {
        "scale": {
            "scaleNumeric": false,
            "scaleNivel": false
        }
    }
}
```

### Full non-editable configuration

```json
{
    "modules": {
        "scale": {
            "scaleGraphic": true,
            "scaleNumeric": true,
            "scaleNumericEditable": false,
            "scaleNivel": true,
            "position": "bottomleft"
        }
    }
}
```

### Configuration with an editable scale

```json
{
    "modules": {
        "scale": {
            "scaleGraphic": false,
            "scaleNumeric": true,
            "scaleNumericEditable": true,
            "scaleNivel": true,
            "position": "bottomright"
        }
    }
}
```

### Disable entirely

Leaving the block out does not turn the control off — it is active by default. One key does:

```json
{
    "modules": {
        "scale": {
            "enabled": false
        }
    }
}
```

## Technical computations

### Scale computation

The scale is computed with the following formula:

```javascript
metersPerPixel = (78271.51696 * cos((lat * π) / 180)) / 2 ** zoom;
scale = (metersPerPixel * 96) / 0.0254;
```

**Factors:**

- `78271.51696`: metres per pixel at zoom 0 on the equator, for MapLibre's 512-px tiles
  (`2·π·6 378 137 / 512`). Until 3.20.5 GeoLeaf used `156543.03392`, the 256-px convention of
  raster tile servers, and every scale it displayed was twice the scale drawn
- Latitude of the map centre (cos, for the Web Mercator projection)
- Screen resolution: 96 DPI
- Metres → inches conversion: 0.0254 m/inch

### Zoom computation from a scale

To compute the zoom level required to reach a given scale:

```javascript
metersPerPixel = (targetScale * 0.0254) / 96;
zoom = log2((78271.51696 * cos((lat * π) / 180)) / metersPerPixel);
```

The zoom is computed to reach the scale exactly: it may be fractional (four decimals), and stays between 0 and 22.

## CSS styling

The module uses the GeoLeaf CSS variables:

```css
.gl-scale-control {
    background: var(--gl-color-bg-surface);
    color: var(--gl-color-text-main);
    box-shadow: var(--gl-shadow-soft);
}

.gl-scale-zoom {
    color: var(--gl-color-text-muted);
}
```

**Customisation:** these styles can be overridden in custom CSS.

## JavaScript API

The control is mounted on `GeoLeaf.Scale`. It needs no call: the capability reads its configuration and installs the control when the application is ready.

### Reading the state

```javascript
// `false` only when the configuration turns the control off
GeoLeaf.Scale.isEnabled();

// The resolved configuration, merged over the built-in defaults
GeoLeaf.Scale.getConfig();
```

### Manual initialisation

```javascript
// Re-create the control with a custom configuration.
// `init` takes the GeoLeaf map adapter, not the native MapLibre map.
GeoLeaf.Scale.init(GeoLeaf.Core.getMap(), {
    scaleGraphic: true,
    scaleNumeric: true,
    scaleNumericEditable: false,
    scaleNivel: true,
    position: "bottomleft",
});
```

### Destruction

```javascript
// Clean up the control
GeoLeaf.Scale.destroy();
```

## Events

The control automatically listens to the following MapLibre GL JS events:

- `zoomend`: update on zoom change
- `moveend`: update when the map is panned

These events trigger a refresh of the displayed scale and zoom level.

## Technical notes

### Scale accuracy

The computed scale is approximate, because:

- it depends on the latitude (the Web Mercator projection distorts at high latitudes)
- screen resolution may vary (96 DPI is a standard value)
- values are rounded for readability

### Performance

The module is optimised:

- updates only on `zoomend` and `moveend` (not continuously while panning)
- lightweight mathematical computations
- no impact on rendering performance

### Compatibility

- **MapLibre GL JS:** uses the native MapLibre ScaleControl for the graphic scale
- **Browsers:** compatible with all modern browsers (ES2022+)
- **Mobile:** works on mobile, with a touch-friendly editable input

## Related files

- `packages/core/src/capabilities/scale/scale-control.ts` — the control
- `packages/core/src/capabilities/scale/config.ts` — the `modules.scale` block and its defaults
- `profiles/*/profile.json` — where a profile declares the block

## History

- **2.0.0**: complete refactor onto MapLibre GL JS
- **1.0.0**: creation of the ScaleControl module
    - graphic scale
    - computed numeric scale
    - editable scale with an input field
    - zoom level display
