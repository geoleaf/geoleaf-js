---
title: "Buttons and readings of the map"
description: "Buttons and readings GeoLeaf shows without a menu, such as position, zoom, scale and coordinates, and the profile key of each one."
---

# Buttons and readings of the map

What the interface shows without a menu, which key of the profile governs it, and how to read it from
your page. None is created by a call: each capability installs its own from the profile.

| What you see               | Where                                    | Governed by                                          |
| -------------------------- | ---------------------------------------- | ---------------------------------------------------- |
| User's position            | On the map, bottom right                 | `modules.geolocation.enabled`, on by default         |
| Zoom                       | On the map, bottom right                 | Always there                                         |
| Scale                      | Status bar; settings on a phone          | `modules.scale`: [keys](../config/SCALE_CONFIG.md)   |
| Coordinates of the pointer | Status bar; settings on a phone          | `modules.coordinates`                                |
| Data credits               | Status bar                               | The `attribution` of each source; `modules.branding` |
| Light or dark              | Settings, `theme-toggle.switch`          | `modules.theme-toggle.enabled`, off by default       |
| Full screen                | Header, where the browser allows it      | Nothing                                              |
| Adding a point             | Tab “Edit”, `editor.draw`, shape “Point” | `@geoleaf-plugins/editor`                            |

```json
{
    "modules": {
        "geolocation": { "enabled": true },
        "coordinates": { "enabled": true, "decimals": 5 },
        "scale": { "scaleNumeric": true, "scaleNivel": false },
        "theme-toggle": { "enabled": true }
    }
}
```

Without `modules.coordinates.enabled`, the coordinates show with a mouse and not on a touch screen;
`true` shows them everywhere.

## From your page

```js
// Where the user is, once the tracking is on.
const { active, userPosition } = GeoLeaf.Geolocation.getState();

// Whether the switch between light and dark is offered, and changing the theme yourself.
GeoLeaf.ThemeToggle.isEnabled();
GeoLeaf.UI.setTheme("dark");
```

To aim at a button in a stylesheet or a test, read its function: `[data-gl-function="shell.position"]`,
`shell.zoom-in`, `shell.zoom-out`, `shell.fullscreen`, `shell.settings`, `shell.hide`.

## See also

- [GeoLeaf.UI](./GeoLeaf_UI_README.md)
- [Menu functions](../MENU_FUNCTIONS.md)
