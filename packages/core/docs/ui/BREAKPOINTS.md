---
title: "Layouts of the interface"
description: "The layouts of the GeoLeaf interface by size of its frame: wide, medium, narrow and landscape, and how to read the one in force."
---

# Layouts of the interface

The interface follows the size of its **frame** — the element that contains `.gl-main` —, not the
window: a map set in a column of a page takes the layout of that column. The layout in force is
written on the interface's root, `.gl-shell[data-gl-layout]`.

| Layout      | Frame                                  | What changes                                                                                 |
| ----------- | -------------------------------------- | -------------------------------------------------------------------------------------------- |
| `wide`      | from 1100 px                           | Header, ribbon and status bar; the panels stand beside the map, resizable                    |
| `medium`    | 768 to 1099 px                         | Functions and tabs at the foot of the screen, search on the map; the panels lie over the map |
| `narrow`    | under 768 px                           | Tabs at the foot of the screen; one panel at a time, in a sheet                              |
| `landscape` | a phone held sideways: a low, wide one | Tabs on the left edge; the panel stands beside the map                                       |

`ui.showBars: false` removes the bars at every size, for a map set among other contents (recipe 12
of the [cookbook](../COOKBOOK.md)).

```css
/* A rule for one layout reads the attribute, not a media query. */
.gl-shell[data-gl-layout="narrow"] .my-panel {
    padding: 8px;
}
```

## The page

```html
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
```

Never write `user-scalable=no`: it blocks the zoom, which many readers need.

## The feature card

The width of the card is the variable `--gl-sidepanel-width`: 420 px, 360 px in a window of 769 to
1024 px. On a phone the card takes the whole width.
