---
title: "GeoLeaf.UI — UI module documentation"
description: "GeoLeaf.UI: open and close the panels around the map, run its tools, read its menu and switch the light or dark theme."
---

# GeoLeaf.UI — UI module documentation

`GeoLeaf.UI` carries the interface around the map: its panels, its tools, its menu, the light or dark
theme and the notifications. The facade is `packages/core/src/api/geoleaf.ui.ts`, the code is under
`packages/core/src/kernel/ui/`.

| Part                                             | What it holds                                                                           |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `packages/core/src/kernel/ui/shell/`             | The interface: header, ribbon, panels, status bar, sheet of a phone                     |
| `packages/core/src/kernel/ui/menu/`              | Reads the menu file and the functions the modules declare                               |
| `packages/core/src/kernel/ui/panel-panes.ts`     | The panels a capability or a plugin declares, opened by their id                        |
| `packages/core/src/kernel/ui/map-tools.ts`       | The tools of the map, one running at a time                                             |
| `packages/core/src/kernel/ui/theme.ts`           | Light or dark                                                                           |
| `packages/core/src/kernel/ui/immersive.ts`       | The map alone, for a task that needs the whole screen                                   |
| `packages/core/src/kernel/ui/ui-slot-builder.ts` | Whether a function may be shown: plugin present, key of the profile, delivery           |
| `packages/core/src/kernel/ui/components.ts`      | Accordions and legend symbols: [internal components](./GeoLeaf_UI_Components_README.md) |

---

## The interface

- **Header** — the title, the tabs of the menu, and the buttons of the interface: left, bottom and
  right panel, settings, full screen, hide.
- **Ribbon** — the functions of the open tab. While a tool runs, its options show there.
- **Panels** — left for layers, legend, filters and the panels of the plugins; right for the feature
  card; bottom for the table, the elevation profile and the timeline.
- **Status bar** — scale, coordinates, data credits.
- **On the map** — the user's position and the zoom.

On a phone, the tabs stand at the foot of the screen and one panel shows at a time, in a sheet. The
four layouts are described in [Layouts of the interface](./BREAKPOINTS.md).

The interface is laid around the element of class `gl-main`, inside its parent. A page without that
element shows the map alone.

What the tabs hold is decided by the menu of the profile: [Compose the menu](../MENU_GUIDE.md).

### Two keys of the profile

In `config/core/ui.json`:

| Key            | Default | Effect                                                                                         |
| -------------- | ------- | ---------------------------------------------------------------------------------------------- |
| `ui.showBars`  | `true`  | `false`: no header, ribbon nor status bar. The page opens the panels through `GeoLeaf.UI`      |
| `ui.openPanel` | —       | The panel open at start-up on a wide frame: `"layers"`, `"legend"`, `"filters"`, or a plugin's |

---

## Public API

### Panels

| Function                  | Description                                                                                    |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `openPanel(id)`           | Opens a panel, never toggles. `false` when nobody declared it                                  |
| `closePanel(id?)`         | Closes one panel, or all                                                                       |
| `getOpenPanel()`          | The open panel, or `null`                                                                      |
| `registerPanelPane(pane)` | Declares a panel of your own                                                                   |
| `openPane(id)`            | Opens a declared panel; asked during the boot, it opens as soon as the interface is there      |
| `closePane(id?)`          | Closes it                                                                                      |
| `setPaneSize(size)`       | Height of a phone's sheet: `"peek"`, `"half"` or `"full"`. Gives `false` when no sheet is open |

```js
// Open the legend from a button of the page.
if (!GeoLeaf.UI.openPanel("legend")) console.info("No legend in this profile");
```

`geoleaf:panel:opened` and `geoleaf:panel:closed` tell when a panel opens and closes; `detail.tabId`
is its id.

### Tools of the map

| Function                | Description                                           |
| ----------------------- | ----------------------------------------------------- |
| `registerMapTool(tool)` | Declares a tool, under the identifier of its function |
| `openMapTool(id)`       | Starts it, after stopping the one that runs           |
| `closeMapTool(id?)`     | Stops it                                              |
| `getOpenMapTool()`      | The tool that runs, or `null`                         |

An unsaved input is never dropped without asking. How to write a tool and a panel:
[Plugin development guide](../PLUGIN_DEVELOPMENT_GUIDE.md).

### Menu

`setMenu(menu)` draws another menu than the profile's, without saving it; `setMenu()` gives the
profile's own back.

### Theme

| Function                      | Description                                                  |
| ----------------------------- | ------------------------------------------------------------ |
| `getCurrentTheme()`           | `"light"` or `"dark"`                                        |
| `applyTheme(theme, persist?)` | Applies a theme; kept on the device unless `persist: false`  |
| `setTheme(theme, persist?)`   | The same function                                            |
| `toggleTheme()`               | Goes from one to the other                                   |
| `initAutoTheme(theme)`        | Applies `ui.theme` at boot: `"light"`, `"dark"` or `"auto"`  |
| `initThemeToggle(options)`    | Wires a button of your page, `[data-gl-role="theme-toggle"]` |

```js
GeoLeaf.UI.applyTheme("dark");
console.info(GeoLeaf.UI.getCurrentTheme()); // "dark"
```

The theme is written as a class, `gl-theme-light` or `gl-theme-dark`, on `<body>` and on the map's
container. The choice of the user is kept in `localStorage` (`geoleaf_theme`); without one, `"auto"`
follows the system, and goes on following it. `geoleaf:ui-theme-changed` is sent on each change.

### Notifications

The toasts are drawn by the `toast-renderer` capability.

| Function                                   | Description                                              |
| ------------------------------------------ | -------------------------------------------------------- |
| `Notifications.success(message, options?)` | Success. Same for `info` and `warning`                   |
| `Notifications.error(message, options?)`   | Error: it stays until closed, unless a duration is given |
| `Notifications.show(message, options?)`    | The type is in the options                               |
| `Notifications.clearAll()`                 | Removes every toast                                      |
| `Notifications.enable()`, `.disable()`     | Turns the toasts on or off                               |
| `Notifications.getStatus()`                | What is shown and waiting                                |

`options` is a duration in milliseconds, or an object: `type`, `duration`, `persistent`,
`dismissible`.

```js
GeoLeaf.UI.Notifications.success("Data loaded");
GeoLeaf.UI.Notifications.warning("Unstable connection", 8000);
```

### The map alone

`setImmersive(true)` takes the interface off the screen for one task, `setImmersive(false)` gives it
back; `{ fullscreen: true }` also asks the browser for the full screen. `isImmersive()` says which.

### Starting it yourself

`GeoLeaf.boot()` starts the interface. `initShell(options)` and `destroyShell()` rebuild it on a page
that replaces the map: see [API Reference](../API_REFERENCE.md).

---

## What is elsewhere

| Subject                      | Where                                                                      |
| ---------------------------- | -------------------------------------------------------------------------- |
| Filters                      | `GeoLeaf.Filter`, the `filter` capability                                  |
| Feature card, popup, tooltip | The `feature-info` capability, configured on each layer                    |
| User's position              | `GeoLeaf.Geolocation`: [Controls](./GeoLeaf_UI_Controls_README.md)         |
| Basemaps, layers, legend     | `GeoLeaf.Baselayers`, `GeoLeaf.Layers`, `GeoLeaf.Legend`                   |
| Colours of the interface     | [Internal components — CSS](./GeoLeaf_UI_Components_README.md#css-theming) |

## See also

- [API_REFERENCE.md](../API_REFERENCE.md#ui--interface-controls)
- [Menu functions](../MENU_FUNCTIONS.md)
- [Events API](../EVENTS_API.md)
- [Moving to version 4](../MIGRATION_V4.md)
