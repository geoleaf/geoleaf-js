# @geoleaf/field-renderer

> Generic field catalog, responsive modal and validators for GeoLeaf plugins.

**MIT** — published on npmjs.org

## Overview

Shared form-rendering package extracted from `@geoleaf-plugins/editor`.
Provides a catalogue of 24 field components, a responsive modal/drawer, and a set of pure validators. Consumed by `@geoleaf-plugins/editor` and `@geoleaf-plugins/studio`.

## Usage

```ts
import { ComponentRegistry, createResponsiveModal, validators } from "@geoleaf/field-renderer";
```

## Requirements

- Nothing is required of the host page. Labels are read from `globalThis.GeoLeaf.I18n.getLabel(key)` when the host knows the key, else from the built-in catalogue in the active language, else the key itself is shown.
- Pure DOM library — no external runtime dependencies.
- The modal can be read and reopened (1.6.0): `modal.getState()` returns the target layer, a
  copy of the values and whether the form is dirty (`null` while closed); `open({ …, restore:
{ layerId, values } })` opens the form back on an interrupted entry — the header slot is
  asked for the layer through its optional `setValue`, and the values count as typed.
