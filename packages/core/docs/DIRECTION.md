---
title: "Direction — what GeoLeaf is, and what it is not"
description: "What GeoLeaf is, a field mapping client defined by a JSON profile, what it is not, what it guarantees and its known limits."
---

# Direction — what GeoLeaf is, and what it is not

**Applies to:** `@geoleaf/core` v4.x

GeoLeaf is a **field mapping client**: a map application defined by a JSON profile, used on a phone
or a tablet to consult data and to edit it, with or without network. It is **agnostic of any
backend and of any business domain**: it runs from static files, or behind any server that honours
its contracts, and the profile — not the code — decides what the application is about.

It is **not a general-purpose GIS library**. Where a general-purpose tool is the better answer,
GeoLeaf does not try to compete with it.

---

## The four axes GeoLeaf develops

1. **Profiles.** One JSON profile defines the whole application — layers, styles, themes,
   taxonomy, modules. Changing the application means changing the profile, not the code.
2. **The offline write cycle.** An edit is recorded locally under a client identity, queued, and
   replayed to the server when the network returns, idempotently. An update made on stale data is
   detected through a freshness marker the server provides. What an application declares for it,
   and how it watches it: the [offline write cycle](OFFLINE_WRITE_CYCLE.md).
3. **Prepared offline.** What a field day needs — data and tiles — is declared in the profile and
   downloaded ahead of time, instead of being limited to what was browsed.
4. **The weight budget.** What a page loads at boot is measured and capped, and treated as a
   property of the product.

## What GeoLeaf does not develop

- **A generic capture tool.** Forms, photos and geometry editing exist to serve the write cycle and
  the server's data model, not as a standalone survey product.
- **Generic GPS tooling** — external receivers, track analytics.
- **A general-purpose, desktop-first GIS** — spatial analysis, a growing list of data formats,
  desktop-first interfaces. The format plugins that exist (`cog`, `flatgeobuf`, `file-import`) are
  maintained like the others; new formats are not planned.

---

## What is guaranteed

| Topic          | Guarantee                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scale          | Displaying and editing a layer of **30,000 features** is measured and gated. Larger volumes are a margin, not a promise.                                                                                                                                                                                                                                                                                                                                                      |
| Device         | A **personal** device, preferably with the application installed (PWA). On a device several users take turns on, the session is kept apart, not the data: a sign-out ends the session in every tab, an edit made under a session that names its user is sent under that session alone, and `GeoLeaf.Storage.forgetDevice()` erases what the application left (§8 of the [security guide](SECURITY.md)). What is stored stays readable by whoever holds the device — next row. |
| Data at rest   | Local data is not encrypted by the application — a key the application can derive would protect nothing. Rely on the device's own encryption, managed by your fleet policy. What a lost device keeps, and how its session ends: §8 of the [security guide](SECURITY.md).                                                                                                                                                                                                      |
| Authentication | Both modes of `@geoleaf-plugins/connector`: a login endpoint the library calls, or a token the host application supplies.                                                                                                                                                                                                                                                                                                                                                     |
| Conflicts      | An update made on stale data is detected; the last write wins today.                                                                                                                                                                                                                                                                                                                                                                                                          |
| Browsers       | Those that run MapLibre GL JS 6: WebGL2 and ES modules.                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Plugins

GeoLeaf's plugins are **first-party**: they are written in the GeoLeaf repository, against build
tooling that is not published. Writing a plugin outside that repository is not a supported path, and
no scaffolding tool is published. Every published package is maintained under the same
[versioning policy](VERSIONING_POLICY.md).

This documentation is written for **integrators** — applications that use the published API and
write profiles. The public API is what the versioning policy protects.

## Known limits

- **One GeoLeaf application per page.** Configuration, state and events are shared by the whole
  page. The application can be unmounted and mounted again (`GeoLeaf.mount()`, since 3.13.0), not
  duplicated: a `mount()` while an application is alive unmounts it first.
- **A remount needs recent versions, and two things outlive it on purpose.** `connector`,
  `editor`, `geocoding`, `measure`, `position-share`, `print` and `table` are taken down by
  `unmount()` and work again on the next application, whether they were loaded before the boot
  or on demand — with `@geoleaf/core` 3.14.2 and the plugin versions its changelog names.
  `realtime-layer` stops with the application on both loading paths from its 1.0.8, a guidance
  session of `navigation` ends with it from its 1.0.3, the offline window of `offline-ui` closes
  with it from its 1.7.0, and the itinerary pane of `routing` leaves with it from
  `@geoleaf/core` 3.15.0. `isochrone` takes its zones, their origin markers, its credit and its
  window down with the application from its 1.0.0 — measured loaded on demand, as its button
  loads it. `cog`, `file-import` and `flatgeobuf` leave nothing behind. What stays is the host's
  own: the session of `connector`, the connection `websocket` opened, and the engine settings
  given to `GeoLeaf.Isochrone.configure()` — all set once for the page, not for one
  application.

## Versions

`@geoleaf/core` 4.x is the only line: no new major is planned. How a change is numbered, and how a
removal is announced, is written in the [Versioning Policy](VERSIONING_POLICY.md).
