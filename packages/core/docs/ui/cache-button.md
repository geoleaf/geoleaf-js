---
title: "Offline cache panel"
description: "Turn on the offline cache panel of the offline-ui plugin, where a user downloads a zone and follows what waits to be sent."
---

# Offline cache panel

The plugin `@geoleaf-plugins/offline-ui` offers one function of the menu, `offline-ui.cache`, which
opens the panel where a user downloads a zone and follows what waits to be sent. The core carries the
offline engine, not this panel.

## Turning it on

The function shows only when the profile asks for it:

```json
{
    "modules": {
        "offline-ui": { "showButton": true }
    }
}
```

It also stays away when the profile turns the offline engine off (`modules.offline`). By default it
stands in the tab “Share”; the [menu file](../MENU_GUIDE.md) places it elsewhere.

`ui.showCacheButton` is the former key: it is read only when `modules.offline-ui.showButton` is
absent.

## Opening it from your page

```js
// The whole panel.
GeoLeaf.UI.CacheButton.openModal();

// The panel for the field: the zone, the download and its state, nothing to administer.
GeoLeaf.UI.CacheButton.openModal({ mode: "simple" });
```

## See also

- The plugin's own README, `packages/plugins/offline-ui/README.md`
- [Menu functions](../MENU_FUNCTIONS.md)
- [FAQ](../FAQ.md)
