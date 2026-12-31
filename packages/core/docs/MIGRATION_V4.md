---
title: "Moving to version 4"
description: "What a profile, a stylesheet, a plugin or a host page changes to move from @geoleaf/core 3 to 4"
---

# Moving to version 4

Version 4 replaces the interface: a header with tabs, a ribbon, panels beside the map, a status bar, and
on a phone tabs at the foot of the screen. The map, the layers, the styles, the data and the
offline storage do not change.

**Most profiles need nothing.** A profile without a menu file gets a default menu, made of what it
already turns on. Read on if your profile sets a key listed below, or if you wrote CSS, a plugin or a
page around GeoLeaf.

## Update together

Take every plugin at the version published with the core: the plugins with an interface move to 2.0.0
and ask for core 4. Those that show no button — `cog`, `file-import`, `flatgeobuf`, `spatial-join`,
`websocket` — accept both, so they can be updated first.

The language file of the interface is now downloaded on its own, one per page. If you copy the
bundle by hand, copy the whole `dist/` folder.

## Your profile

### Remove these keys

Their setting has no object any more: the place of a function is the menu's affair. The schema refuses
the keys of `ui.json`; the others are ignored.

| Key                                                                            | Instead                                                         |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `ui.dockPanel`                                                                 | Nothing: a panel always stands beside the map from 1100 px      |
| `ui.showPanelThemeToggle`                                                      | `modules.theme-toggle.enabled`                                  |
| `modules.language-switcher.display`                                            | Nothing: the setting shows the name of the language             |
| `layerManagerConfig.title`, `modules.legend.title`, `modules.filter.title`     | The `label` of the function in the menu file                    |
| `layerManagerConfig.collapsedByDefault`, `modules.legend.collapsedByDefault`   | `ui.openPanel` names the panel open at start-up                 |
| `modules.legend.position`, `modules.geocoding.position`                        | The menu file                                                   |
| `modules.measure.menuPosition`, `modules.editor.menuPosition`                  | Nothing: the options of a tool show in the panel beside the map |
| `modules.editor.showAddPoi`                                                    | Nothing: a point is a shape of the drawing tool                 |
| `modules.table.docked`, `defaultHeight`, `minHeight`, `maxHeight`, `resizable` | Nothing: the bottom panel is resized by the visitor             |

`auth.credentialButton.iconVariant`, given to the connector, is ignored too.

### Arrange the menu, if you wish

Name a menu file in `profile.json`, and write in it the tabs and the functions you want, in your order
and with your names: [the menu guide](./MENU_GUIDE.md) gives three complete examples, and
[the list of functions](./MENU_FUNCTIONS.md) names each one.

A menu file written for a pre-release may name `editor.add-point`: that function is gone. A point is
one of the shapes of `editor.draw`, which asks before it doubles a feature already there. In code, `GeoLeaf.Editor.AddForm.openAddForm()` still opens
the form at a position you give.

### The language of a profile

A profile is written in one language, and the interface follows the reader's own. Nothing to change.

### The palettes

There are five palettes, named by the core in the language displayed. If your profile lists the
former three with their names, remove the list to offer the five, or keep the `id` alone.

The colour without any setting is slate. To keep the orange of version 3, set `default` to `orange`
in `modules.theme-palette`.

### The filters

A choice acts at once: the panel has no button to apply it, and a link clears everything while a filter
is active. `filter.actions.*` in your `labels` no longer has any effect.

The panel shows the filters of the layers on the map, and gives each taxonomy linked to a layer its own,
without a line in the profile. Set `modules.filter.autoTaxonomies` to `false` to keep your `fields`
alone. The search around a point is one of these filters: the function `filter.proximity` is gone, remove
it from your menu file.

## Your stylesheet

### Colours

A palette is now two colours, and the rest is derived from them:

```css
:root {
    --gl-palette-light: #0f766e; /* carries white text */
    --gl-palette-dark: #5eead4; /* carries dark text */
}
```

A sheet that sets `--gl-color-accent` and its companions still works. These variables are gone:

| Removed                                                                                                                                                         | Read instead                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| `--gl-color-text`                                                                                                                                               | `--gl-color-text-main`          |
| `--gl-color-text-secondary`                                                                                                                                     | `--gl-color-text-muted`         |
| `--gl-color-border`, `--gl-color-border-subtle`                                                                                                                 | `--gl-color-border-soft`        |
| `--gl-color-surface-elevated`                                                                                                                                   | `--gl-color-bg-surface-muted`   |
| `--gl-color-accent-alpha`                                                                                                                                       | `--gl-color-accent-soft`        |
| `--gl-color-overlay-soft`, `-strong`, `-stronger`                                                                                                               | `--gl-color-bg-overlay`         |
| `--gl-z-control-tooltip`, `--gl-z-panel-popover`, `--gl-z-floating`, `--gl-z-tooltip`                                                                           | `--gl-z-panel-overlay`          |
| `--gl-color-poi-*`, `--gl-color-route-line`, `--gl-color-tooltip-*`, `--gl-color-gallery-item-bg`, `--gl-panel-border`, `--gl-panel-control-width`, `--gl-bp-*` | Nothing: no component read them |

### Classes

The elements of the former interface are gone, and their classes with them: `gl-map-toolbar`,
`gl-rp-*`, `gl-right-panel-*`, `gl-sheet-*`, `gl-theme-btn`, `gl-theme-dropdown`, `gl-theme-nav`,
`gl-filter-toggle`, `gl-proximity-bar`, `gl-profile-switcher`, `gl-lang-popover`,
`gl-palette-popover`, `gl-toolbar-tooltip`, `gl-share-modal`, `gl-print-modal`, `gl-measure-menu`,
`gl-editor-menu`, `gl-cache-modal`. So are helpers nothing used: `gl-panel`, `gl-badge`, `gl-stack`,
`gl-icon-btn`, `gl-tooltip`, `gl-align-*`, `gl-mt-*`.

A page that styled the former panel or the former bar has less to write:

| Your rule aimed at                                 | Now                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `#gl-right-panel`, to keep it inside your frame    | Remove it: the panels stand in the frame of the map, none is fixed to the window                              |
| `.gl-map-toolbar-wrapper`, to place the bar        | Remove it: the bars surround the map. The buttons left on the map are in `.gl-shell__map-buttons`             |
| `.gl-map-toolbar__group`, to hide a group          | Leave the functions out of the [menu file](./MENU_GUIDE.md)                                                   |
| `[data-gl-sheet="<id>"]`, to hide or find a button | Leave the function out of the menu file to hide it; `[data-gl-function="<id>"]` to find it, with its new name |

Aim at what does not move: `[data-gl-function="<id>"]` for a button, `.gl-shell[data-gl-layout]` for
the layout in force.

## Your page

**Remove from your HTML** the button `#gl-filter-toggle` and the containers
`#gl-theme-primary-container` and `#gl-theme-secondary-container`. Left in place, they are empty.

**A map among other contents** follows the size of its own frame, and `ui.showBars: false` removes the
bars: recipe 12 of the [cookbook](./COOKBOOK.md).

**In JavaScript**, on `GeoLeaf.UI`:

| Removed                                                         | Instead        |
| --------------------------------------------------------------- | -------------- |
| `initMobileToolbar`, `initDesktopPanel`, `activateDesktopPanel` | `initShell`    |
| `destroyMobileToolbar`, `destroyDesktopPanel`                   | `destroyShell` |

`openPanel`, `closePanel`, `getOpenPanel`, `openPane`, `closePane` and `setPaneSize` keep their names and
now answer at every width, but `setPaneSize`: it sizes the sheet of a phone, and answers `false`
where there is none. It takes `"half"` too.

On the plugins, a method that took an element to open next to takes none: `Isochrone.open()`,
`Editor.toggleMenu()`, `Geocoding.open()`. The event `geoleaf:legend:ready` no longer carries
`position`.

## Your plugin

A plugin that declares `mobileIcon` or `desktopTabButton` **still works**: the core turns them into a
function, placed in the tab its zone names. To choose the name, the kind and the place, declare
`functions` instead:

```ts
registry.register({
    id: "my-plugin",
    ui: {
        functions: [
            {
                id: "my-plugin.panel",
                labelKey: "my-plugin.button",
                icon: "layers",
                kind: "panel",
                zone: "explore",
                action: "my-plugin",
            },
        ],
    },
});
```

In TypeScript, remove `variant` from `desktopTabButton`: it chose between a tab and a button of the
right-hand rail, and the compiler refuses it. In JavaScript it is ignored.

`GeoLeaf.UI.cleanup()` and the `enableEventDelegation` option of `UI.init()` are gone too: they drove
accordions that no page has had for a long time.

Three more things are gone: `filterTab`, and the events `geoleaf:layer-manager:panel` and
`geoleaf:desktop-panel:tabs-ready`, by which a plugin wrote into the panels. Declare a panel of your own with `GeoLeaf.UI.registerPanelPane`, and a
tool of the map with `GeoLeaf.UI.registerMapTool`: [the plugin guide](./PLUGIN_DEVELOPMENT_GUIDE.md)
shows both.

`GeoLeaf.I18n.registerDict` still takes every language at once. `registerLang` declares one file per
language, and the page downloads the one it shows.
