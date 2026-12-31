---
title: "GeoLeaf — Compose the menu"
description: "Compose the menu of a GeoLeaf map from one file of the profile: tabs, functions, order and names, by hand, in the studio or with an AI assistant."
---

# GeoLeaf — Compose the menu

The interface around the map — tabs, functions, bottom pane, settings — is drawn from one file of the
profile. Without it, the map shows a default menu that holds every function the profile has. Write
one when you want other tabs, fewer buttons or other names.

## Three ways to write it

- **By hand**, as below.
- **In the studio** (`@geoleaf-plugins/studio`): tab _core_, then _menu_. Functions are moved by name,
  and “Show on the map” tries the menu on the page you are on.
- **By an assistant**, through the MCP server (`@geoleaf/mcp`): ask for the tabs you want; it writes
  the file with `set_menu` and refuses a function that does not exist.

## The file

Declare it in `profile.json`:

```json
{ "Files": { "menuFile": "config/core/menu.json" } }
```

Then write `config/core/menu.json`:

| Key          | What it holds                                                                              |
| ------------ | ------------------------------------------------------------------------------------------ |
| `tabs`       | The tabs, in order: `id`, optional `label` and `icon`, and `items`                         |
| `main`       | One or two functions beside the tabs, one press away whichever tab is open                 |
| `defaultTab` | The `id` of the tab open at start-up; the first one when absent                            |
| `bottom`     | The functions of the bottom pane: table, timeline, elevation profile                       |
| `settings`   | What the settings button lists: profile, language, colour, light or dark, account, install |

An entry of `items`, `main`, `bottom` or `settings` is one of:

- `{ "function": "core.layers" }` — a function, under its own name, in the language of the interface;
- `{ "function": "core.layers", "label": "Data" }` — the same, under your name;
  an `icon` of the same list as the tabs can replace its drawing;
- `{ "separator": true }` — a line between two groups, not in `main`.

The identifiers are listed in [Menu functions](MENU_FUNCTIONS.md). They are stable.

## What to know

- **A menu places functions, it switches none on.** A function whose plugin is absent, or whose module
  is off, does not show. To have a measuring tool, the profile needs the measure plugin first.
- **A function you leave out does not show.** The console names each one at start-up, so that nothing
  goes missing unnoticed. This holds for `bottom` and `settings` too: leave `settings` out, and the
  user can no longer change the language.
- **A function has one place among the tabs and beside them.** Written twice, the first place is kept.
- **Names are in the language of the profile.** A profile is written in one language; the interface
  follows the user's. A function you do not rename is translated; one you rename is not.
- **The usual tabs have a name already**, translated like the functions: write no `label` for a tab whose
  `id` is `explore`, `observe`, `map`, `analyze`, `access`, `edit`, `capture`, `workshop`, `field`, `tools`
  or `share`.
- **A mistake never stops the map.** What cannot be read is left out and named in the console.
- **One menu for every screen.** Tabs move to the bottom of a phone, which holds five buttons, those of
  `main` included; the other tabs go under “More”. The functions of the open tab all show.

## Three examples

Each one is complete: copy it, then rename or remove what you do not need. Functions of plugins you do
not use are ignored.

### A map to read

For visitors who look things up: few functions, plain names, no tool.

```json
{
    "tabs": [
        {
            "id": "map",
            "label": "The map",
            "icon": "map",
            "items": [
                { "function": "geocoding.search" },
                { "function": "core.layers", "label": "What to show" },
                { "function": "legend.panel" }
            ]
        },
        {
            "id": "share",
            "label": "Share",
            "icon": "share",
            "items": [{ "function": "permalink.share" }, { "function": "print.panel" }]
        }
    ],
    "settings": [
        { "function": "language-switcher.choice" },
        { "function": "theme-toggle.switch" },
        { "function": "pwa.install" }
    ]
}
```

### A map for the field

For teams who record what they see, often without a network, on a phone: entering comes first.

```json
{
    "defaultTab": "record",
    "tabs": [
        {
            "id": "record",
            "label": "Record",
            "icon": "pin",
            "items": [
                { "function": "editor.draw" },
                { "separator": true },
                { "function": "offline-ui.cache", "label": "Prepare the trip" }
            ]
        },
        {
            "id": "find",
            "label": "Find",
            "icon": "search",
            "items": [
                { "function": "geocoding.search" },
                { "function": "core.layers" },
                { "function": "filter.panel" }
            ]
        },
        {
            "id": "team",
            "label": "Team",
            "icon": "broadcast",
            "items": [{ "function": "position-share.panel" }]
        }
    ],
    "main": [{ "function": "routing.panel", "label": "Go there" }],
    "bottom": [{ "function": "table.panel" }],
    "settings": [
        { "function": "connector.account" },
        { "separator": true },
        { "function": "theme-toggle.switch" },
        { "function": "pwa.install" }
    ]
}
```

### A map to analyse

For people who compare and measure at a desk: the tools have their tab, the table and the timeline
stay at hand.

```json
{
    "tabs": [
        {
            "id": "explore",
            "icon": "map",
            "items": [
                { "function": "geocoding.search" },
                { "function": "core.layers" },
                { "function": "legend.panel" },
                { "function": "filter.panel" },
                { "function": "map-access.list" }
            ]
        },
        {
            "id": "analyze",
            "icon": "measure",
            "items": [{ "function": "measure.tool" }, { "function": "isochrone.tool" }]
        },
        {
            "id": "deliver",
            "label": "Deliver",
            "icon": "export",
            "items": [
                { "function": "print.panel" },
                { "function": "editor.export" },
                { "function": "permalink.share" }
            ]
        }
    ],
    "main": [{ "function": "routing.panel" }],
    "bottom": [
        { "function": "table.panel" },
        { "function": "timeline.bar" },
        { "function": "elevation-profile.panel" }
    ],
    "settings": [
        { "function": "profile-switcher.choice" },
        { "function": "language-switcher.choice" },
        { "function": "theme-palette.choice" },
        { "function": "theme-toggle.switch" }
    ]
}
```

On a computer and a tablet, `profile-switcher.choice` shows in the header, right of the logo, whatever
its place in `settings`; take it out of the list and it shows nowhere.

## Trying a menu without a file

On a page you control, `GeoLeaf.UI.setMenu()` draws a menu at once, and gives the profile's own back
when called with nothing. Panels that are open stay open.

```js
GeoLeaf?.UI?.setMenu?.({
    tabs: [{ id: "map", label: "The map", items: [{ function: "core.layers" }] }],
});
GeoLeaf?.UI?.setMenu?.();
```

## See also

- [Menu functions](MENU_FUNCTIONS.md) — every identifier, and when it shows
- [Plugin development guide](PLUGIN_DEVELOPMENT_GUIDE.md) — offering a function of your own
