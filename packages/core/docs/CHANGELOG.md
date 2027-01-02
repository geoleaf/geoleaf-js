---
title: "Changelog"
description: "Version history for @geoleaf/core"
---

# Changelog

All notable changes to `@geoleaf/core` are documented here.

Format: [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) — [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [4.4.1] - 2027-01-02

### Fixed

- **A message no longer hides the control that has the keyboard's focus** (core 4.4.1). The credits of the map unfold upwards
  when one of their links takes the focus, and the link could land under a message. The messages now go just above it.
- **Going down a long table with the keyboard keeps the current row in sight** (table 2.2.2). Past 150 rows, the rows slid up as
  the table scrolled, and the focused one could end up under the titles.

---

## [4.4.0] - 2027-01-02

### Security

- ⚠️ **A credential of the application no longer follows an address a profile changes.** In a `modules` block, the headers, token or
  key the host wrote beside an address are dropped when the profile names another one; the console names the keys. Write both
  together in your code, or set the credential in the `beforeBoot` hook. Only the address of a service counts, not one that is shown
  (`logoUrl`, `helpUrl`).
- ⚠️ **Each profile is merged over what the application wrote in `modules`**, no longer over the profile loaded before: loading a second
  profile in the same page leaves no `modules` key of the first. What `GeoLeaf.Config.set` writes stays the application's.
- ⚠️ **The list of write origins covers two more senders**: the direct write of `editor` and the `http` transport of
  `position-share`. Add their origins to `GeoLeaf.Sync.setWriteOrigins` if you call it.
- ⚠️ **A redirection is not followed when something is written or a session is opened** (`connector`, `editor`, `print`, `position-share`),
  towards the same origin included. Declare the final address: a missing trailing slash is enough. A queued capture and a photo refuse
  one too **once `GeoLeaf.Sync.setWriteOrigins` has been given a list**; without a list they follow it as before.
- ⚠️ **A photo leaves without its metadata** (`editor`): position, date and device are removed on the device. `"keepMetadata": true`, in the
  options of an `image` or `gallery` field, keeps them. Content credentials (C2PA) go too. The type is read in the file: JPEG, PNG,
  WebP or GIF, nothing else.
- ⚠️ **A photo leaves as its capture does**: on a layer that declares `write.auth: "bearer"`, under the session that took it. An edit of an
  object for which another person's capture is held is refused: `applyEdit` answers `heldByAnotherSession`, and the editor says so. That
  capture leaves when its author signs in again, or is discarded, on confirmation, from the offline window or the editor's list:
  `listPendingEdits()` marks it `heldForOwner`, and `discardQuarantined()` takes it. A capture set aside blocks nobody.
- ⚠️ **After a `409`, a row that bears another `local_id` is refused**, and so are several rows: the capture stays in the queue. Return that
  column (`select=id,local_id`); a single row without it is still taken, with a warning in the console.
- ⚠️ **`GeoLeaf.Storage.forgetDevice()` also refuses for a photo never sent** that an entity, a capture or a draft still holds (`unsentImages`). It now erases every session `connector` kept,
  the measures of every profile and the draft of `studio`, and `failed` names what the browser refused to erase. A studio open in
  another tab closes without saving.
- ⚠️ **A live connection that carries a credential must be encrypted** (`websocket`): `wss://` (or `https://` for Socket.IO), except towards the machine
  itself. A wildcard in a channel written by a profile is refused; `allowProfileWildcards: true` in `Ws.init()` accepts it.
- ⚠️ **The measures are kept under `geoleaf.measure…` only** (`measure`). Another `storageKey` is put behind that prefix; the measures kept under the
  former key are still read. Code that reads the storage itself has to follow.
- ⚠️ **A symbol of a profile's sprite can no longer be named `gl-…` or `geoleaf…`**, and the sprite loses its classes and `data-` attributes.
  Rename the symbol, and the `symbolId` that names it.
- **The file paths of a profile are judged decoded**: an encoded `..`, a backslash or a control character is refused like a plain one.
- **What the server withdraws leaves the cache.** A file answered with 403, 404 or 410 is dropped by the service worker; a 401 drops nothing.
- ⚠️ **The nginx and Apache recipes of a deployment changed**: names beginning with a dot answer 404, and every text says its character set.
  Copy them again on a server already in place.
- **An SVG that a browser could read otherwise is refused** by `studio` and `@geoleaf/mcp`: save it in UTF-8.
- ⚠️ **`@geoleaf/mcp` accepts in an SVG what a drawing is made of, and nothing else**: an unknown element or attribute, a `foreignObject` or
  an address outside the file refuses the profile. Files of Illustrator with their document type, refused before, are accepted.
- **`@geoleaf/mcp` no longer exports a profile holding an address without its scheme** (`//host/…`) when it names a local host or carries a key.
- **More names are taken for a key in an address**, warned about and masked: `licenseKey`, `secretKey`, `authKey`, `pass`.
- ⚠️ **`studio` takes a redirection for a failed publication**, no longer for a file written. Its server answers on the address itself.

### Changed

- ⚠️ **Two handlers on one channel both receive the messages** (`websocket`): the second used to replace the first. Call the function `subscribe()`
  returned before subscribing again, if you relied on it.
- ⚠️ **Live data has a ceiling.** A message over 32 MiB is set aside (`maxMessageBytes`, in `Ws.init()` or in `data.realtime` for `sse`) and
  its layer is said to be out. A layer keeps 100,000 entities (`data.realtime.maxFeatures`): beyond it, those the feed added leave, the least recently
  updated first, never the layer's own. Raise them for a larger feed.
- **A server that stays silent no longer holds the map.** A profile file has 30 seconds to answer and 20 MiB at most, a live request 15 seconds, a
  geocoding service 8 seconds; then it counts as out of reach.
- **The `websocket` plugin spreads its reconnections** over time, and counts its attempts from zero again after 30 seconds of connection only.
  Once it has given up, it starts again when the network comes back.
- **An impossible position is refused**: a route or an isochrone that holds one is `malformed`, a live feature or an address is set aside.
- ⚠️ **A file too large or malformed is refused before it is read in full** (`cog`, `flatgeobuf`, `file-import`). `flatgeobuf` has two more codes,
  `malformed-geometry` and `too-many-vertices`, and refuses the whole load; `maxBytes` raises the ceiling.
- **A CSV export protects more cells** (`table`): a formula after a separator or a line break inside a cell gets its apostrophe too;
  a list dash or a plain word behind a dash there does not.
- **An object in a property reads as JSON** in the table, the cards, the search and the filters, no longer as `[object Object]`.
- **A value no code can turn into text stops nothing any more**: a row with such an identifier, date or label used to empty its
  layer's offline copy, its legend, the timeline (`timeline`) or the whole answer of a geocoder (`geocoding`).
- **An e-mail address over 254 characters is refused** in a form.
- **`modules.position-share.intervalMs` is 1,000 at least**, and the `channel` of its `websocket` transport takes no wildcard.
- **`Storage.init({ indexedDB: { name } })` no longer changes the name of the database**, which the rest of the product did not follow.

### Added

- **`GeoLeaf.PositionShare.configure({ autoStart: false })`**: nothing is shared without the user's gesture, whatever the profile says.
  `origin-refused` is a new reason in its status.
- **`GeoLeaf.Ws.subscribe(channel, handler, { fromProfile: true })`** says that the channel was written by a profile.
- **`geoleaf:ws:message-dropped`** names the channel that missed a message too large to be read.
- **A geocoding provider receives a signal**: `search(query, limit, signal?)` is told when the answer is no longer awaited.

---

## [4.3.0] - 2027-01-01

### Added

- **A route and a circuit leave as a GPX file** (`routing` 3.2.0). The itinerary panel has an "Export as GPX" button, and an
  `action` widget with `"actionId": "routing.gpx"` puts one on the card of a line. The file holds the track, the named
  stops, the credits, and the altitudes when they are known. `GeoLeaf.Routing.gpxActionId()` gives the id.
- **A guided tour of the map** (`guided-tour` 1.0.0, a new plugin). A drop stands against each button and a bubble says
  what it is for, chapter by chapter, on what the open map has; what the tour changes is put back. The application of the
  repository loads it: ⚠️ after the update, every visitor is asked once whether to take it. `modules.guided-tour.enabled:
false` in a profile takes it away, and a profile that has a menu file lists `guided-tour.summary` in its settings. `modules.guided-tour.steps`
  replaces, adds or removes the steps about a function, in the words of the profile.
- **`GeoLeaf.UI.listFunctions()`, `GeoLeaf.UI.revealFunction(id)` and `GeoLeaf.UI.getOpenPanels()`**: what the interface
  draws, how to bring one button on screen wherever it is stored and put everything back, and which panels are open. A
  menu may use the new `help` icon.
- **`GeoLeaf.ThemeSelector.setTheme(id, { quiet: true })`** applies a theme without the « theme applied » message.
- **Live layers over Socket.IO and MQTT** (`websocket` 1.2.0). `GeoLeaf.Ws.init()` takes `"transport": "socket.io"` or `"mqtt"`; the
  layers do not change. Each library is downloaded when it is named, and only then. `auth` is now used: a refused token is renewed
  once through `refreshCallback`, and no secret goes into an error or an event. A topic with a wildcard gives its handler the topic
  received, and `geoleaf:ws:channel-refused` names a channel the server refuses.
- **Following a circuit tells how much is left to climb** (`navigation` 2.1.0, `elevation-profile` 2.1.0, `routing`
  3.2.0). The banner shows the distance left, the climb left and the altitude, and announces a climb of 20 m or more from
  200 m away. The guidance starts without waiting for it, and keeps its former banner when no altitude can be read.
- **The elevation profile lists its climbs** (`elevation-profile` 2.1.0): `climbs`, and `climbed`, the climb up to each point.
- **`set_circuits` writes that button** (`@geoleaf/mcp` 0.8.0), with the `export` action.
- **The "Filters" button says how many filters are on**, read by a screen reader too; so does the tab, or the « More »
  button, that hides it. A filtered map no longer passes for a map that lost its features.
- **An open card follows its feature.** When the layer is written again — live measurements, an edit — the popup and the
  panel show the new values in place: the focus, the scroll and an open photo stay.
- **« Export » works without a ticked row** (`table` 2.2.0): it writes every displayed row, filters and search included, and
  its menu says how many. `GeoLeaf.Table.exportRows()`, `geoleaf:table:exportRows`.
- **`modules.guided-tour.steps` takes `"action": "open"`** (`guided-tour` 1.0.0): a first step that says what the map is about.
- **The search box finds the objects of the other themes** (`geocoding` 2.1.0). Searched from the energy theme, « gare de Rennes »
  lists the station with its theme; choosing it opens that theme on it. The build names the objects in one file per profile,
  requested at the first search. `GeoLeaf.Layers.searchAll()` and `reveal()`; `searchable.otherMaps: false` leaves a layer out.
- **The studio suggests the actions a card's button can name** (`studio` 2.0.4).

- **`GeoLeaf.ElevationProfile.compute(line, { reverse: true })`** reads the line from its end to its start.

### Changed

- ⚠️ **A CSV or Excel file bears the titles of the table, and the reader's time with its offset** (`table` 2.2.0). A program
  that reads the columns by their name sets `modules.table.exportHeaders: "fields"`. GeoJSON, KML and GPX do not change.
- **A file that leaves is said** (`routing`, `table`, `print`, `measure`, `editor`): « Download started », with its name. The
  screen used to stay the same. On an iPhone the share sheet answers, and nothing is added. The table saves through the same
  path as the others, hence through the share sheet there.
- **A printed sheet says that a live layer stopped** (`print` 2.1.0), above the credits: the layer, and the day and time of its last
  data. `GeoLeaf.RealtimeLayer.getStatus(id).isOut` tells it (`realtime-layer` 2.1.0).
- **The offline window names the basemap to show before leaving** (`offline-ui` 2.0.1), or says that this map can keep none.
- **The notice of a feed that no longer answers says when the last data came** (`realtime-layer` 2.1.0).
- **The status bar says « Network available » or « No network »** in place of « Online » and « Offline », which passed for the
  state of a live feed.
- **The offline window speaks plainly** (`offline-ui` 2.0.1): no more setting names, nor « storage not guaranteed ».
- **The button that follows a trail is named « Follow the trail »** (`routing` 3.2.0), no longer « Start ».
- **A place chosen in the search box arrives in the middle of the map** when the pane of the results closes: it arrived
  beside it, by half of the pane.
- **A circuit started at its far end is followed from there** (`navigation` 2.1.0). Trails drawn from their summit down
  counted no climb left, and never arrived.
- **The notice that a live feed no longer answers stays on screen** until the feed answers again or the reader closes it
  (`realtime-layer` 2.1.0). It went away by itself, and nothing then told frozen values from fresh ones.
- **The legend opens its entry when there is only one.** What the reader folds or opens is kept.
- **`native-ws` says that it does not use `auth`** (`websocket` 1.2.0), in the console. It used to ignore it in silence.

### Fixed

- A capture of a layer without a server is said « kept on this device » at once, in the status bar too. The bar read « 1 pending »,
  then « nothing pending », with nothing sent in between.
- `GeoLeaf.Legend.hideLegend()` closes the legend's panel, which stayed open and empty; opening it again shows the legend.
- Guidance starts when the map already shows the position of a device that lies still (`navigation` 2.1.0). It used to
  refuse the last known position and wait for a move.
- A live layer over `websocket` says within three seconds that its server went silent (`realtime-layer` 2.1.0): it waited for the
  first reconnection to fail, which a browser may take half a minute to decide.
- An entity said silent by `staleAction: "dim"` is no longer so once the feed speaks of it again (`realtime-layer` 2.1.0): it
  kept its mark for good.
- A live layer whose channel is refused by the server says that its stream does not answer (`realtime-layer` 2.1.0).
- On a phone, the addresses found for a stop are brought into view (`routing` 3.2.0): they opened under the edge of the panel.
- Without a network, a plugin that has one language file per part keeps them all, in the language displayed.

---

## [4.2.0] - 2026-12-31

### Added

- **Isochrones from the IGN** (`isochrone` 3.1.0). `"provider": "ign"` computes the zones on the service of the French
  mapping agency, for France with its overseas parts: by car or on foot, up to two hours, without a key. A travel mode it does
  not have, or a point outside its area, is said on screen.
- **A public Valhalla server knows who calls it** (`routing` 3.1.0, `isochrone` 3.1.0). `valhalla1.openstreetmap.de` asks
  each application to name itself: the plugins send an `X-Client-Id` header to that host, and to no other. The `clientId`
  key sets the name; without it, `geoleaf.dev`.
- **`websocket` exports its transport types** (1.1.0): `IWsTransport` and the types it uses, to write a transport of your own.
- **The `color` widget is accepted by the profile schema**, like the 23 others the cards draw.

### Changed

- **`GeoLeaf.Table.show()`, `open()` and `toggle()` build the panel when it is not there yet** (`table` 2.1.0). They used to do
  nothing until the menu had opened it once.
- **On a phone, the credit of a route is also at the foot of the itinerary panel** (`routing` 3.1.0). The panel used to
  cover the one on the map; the credit of an isochrone was off the screen.

### Deprecated

- **Old keys are marked as deprecated in the profile schemas**; they leave in 5.0. Still read until then:
  `geojsonLayers`, `geojson.layers`, `useProfilePoiMapping` and `useMapping`. Without any effect already: `tilesDirectory`
  of the vector tiles, `placeholder` and `showNavigationButtons` of the themes, and `eventNamespace` of the `editor` plugin.

### Fixed

- `GeoLeaf.Legend.isLegendVisible()` answers `false` once the legend is hidden.
- `Security.createSafeElement()` writes a value as it is: `&` no longer shows as `&amp;`. An `on…` attribute, `srcdoc` and a
  script address are refused.
- A layer whose data is nested under `itemsPath` is read when the layer is not on the map, too.
- An entity without coordinates is left out, with a warning. It used to be drawn at 0, 0, off Africa.
- A layer that switches vector tiles on without a usable address says so in the console.
- A review without an author is signed "Anonymous" in the language of the interface.
- `websocket`: `messagesReceived` and `lastPingMs` are filled in.
- `navigation` 2.0.2: a ramp says its side, left or right, in the six languages.

---

## [4.1.0] - 2026-12-31

### Breaking, in two plugins and the MCP server

- **`routing` and `isochrone` no longer have a default engine** (`routing` 3.0.0, `isochrone` 3.0.0). Without an
  address they called a public server, whose terms bind whoever publishes the map; now nothing is computed until the
  profile names an engine, and the console says which key to set. A profile that names one changes nothing. Otherwise,
  add the address of your engine to `config/plugins/routing.json` and `config/plugins/isochrone.json`:
  `"endpoint": "https://routing.example.org"`. To keep the server used so far, write
  `"endpoint": "https://valhalla1.openstreetmap.de"`, after reading its
  [terms](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/): 10 requests a minute for the
  whole application, and a credit with a link. `navigation` 2.0.1 accepts both versions of `routing`.
- **The MCP server no longer writes a route calculator** (`@geoleaf/mcp` 0.7.0). The `set_itinerary` tool is gone, with
  the “Go” button of `set_circuits`: a map made by an assistant shows the tracks computed while it was made, and
  calls no engine. `set_circuits` writes the elevation profile alone by default, and `actions: ["follow"]` needs no
  other call. A profile already written keeps its itinerary and its buttons, and `config/plugins/routing.json` still sets it.

### Added

- **An assistant maps a trip in stages** (`@geoleaf/mcp` 0.7.0). `prepare_data` takes `rows` written in the call in
  place of an address, and its `join` step too: ten days become one layer, each track with its text and its
  date, played by the timeline or not. It reads the route of a Valhalla engine, one line
  per day, and the sources guide lists two routing engines, with what they receive. A dataset of a series that fails is
  named, with the answer of its service, and `derive` rounds to `decimals`.
- **A photo per stage** (`@geoleaf/mcp` 0.7.0). `find_photos` shows the assistant free photos of a place, from Wikimedia
  Commons and Panoramax, with the credit and the page to write; it keeps the one that shows the place, or none. The preview and
  the exported site now draw the photos of the fields shown as images, which their policy blocked, and the README
  of an export credits each photo and says it stays on its service.
- **A gallery credits each photo** (core 4.1.0). An entry of a gallery is an address, or an object `{ src, credit, page }`,
  and one gallery may hold both. The credit shows under the photo and in the viewer, links to its page, and changes
  with the photo; a screen reader says it. A gallery of plain addresses shows as before.
- **Several photos per stage** (`@geoleaf/mcp` 0.7.0). A row may carry a list of photos, each with its credit and its
  page, and `set_fields` shows it as a `gallery` in the side panel.
- **A click opens the side panel at once** (`@geoleaf/mcp` 0.7.0). `set_fields` takes `opens`: a popup first, as before, or
  the side panel with the whole card. The stages of a trip use the panel.
- **An assistant takes up a map it did not make** (`@geoleaf/mcp` 0.7.0). `validate_profile` describes each layer: its
  identifier, its properties and the fields of its card, so that photos are added without losing what the cards showed.
  `find_photos` names the layers of the profile when the one asked does not exist.
- **The gallery field of a form keeps and shows the credits** (field-renderer 1.7.0, editor 2.0.1). A photo moved in the
  list takes its credit with it, and the credits are listed under the photos, read only.
  The studio (2.0.2) accepts a profile whose gallery holds credited photos.
- **Two more routing engines** (`routing` 3.0.0): `"provider": "ign"`, the public service of the French mapping agency,
  without a key and overseas parts included, by car and on foot; and `"provider": "brouter"`, for bikes and hikers, which
  takes `maxHikingDifficulty`. Each states its credit, IGN's with the date of its data. Neither is a default: the
  profile names it, with its address. BRouter gives no street name, so guidance shows the turns alone.
- **A travel mode the engine does not have is said as such** (`routing` 3.0.0, `navigation` 2.0.1): a new failure,
  `unsupported-mode`, with its sentence in six languages. Nothing is sent.

### Fixed

- **A photo in a popup leaves its credit in sight** (core 4.1.0). At its own height, an upright photo filled the popup, and
  its credit, the text and “See more” went under the fold. It now takes less than half of the popup; the panel shows it whole.
- **On a phone, a title too long keeps the theme whole** (core 4.1.0). The title says the profile and the theme on two lines.
  Past them, it was cut in place of leaving the theme alone, because only its width was looked at.
- **Guidance names the turn at the end of a road and in a bend** (`navigation` 2.0.1). OSRM calls them `end of road` and
  `continue left`: the banner said “Carry on” and “Continue straight ahead”. It now says the turn, and a fork taken
  slightly left or right, and a U-turn.
- **The README of twelve plugins describes version 4**: menu functions, panels and settings as they are now
  (`connector` 2.0.1, `editor` 2.0.1, `websocket` 1.0.7, `measure` 2.0.1, `table` 2.0.1, `print` 2.0.1, `cog` 2.1.3, `file-import` 1.1.6, `isochrone` 3.0.0, `geocoding` 2.0.1, `navigation` 2.0.1, `routing` 3.0.0).
- **The help texts of the settings say what the code does** in the profile studio and in the MCP server: default of `map.maxPitch`, names of the themes, `fallbackUrl` of a base map (`studio` 2.0.2, `@geoleaf/mcp` 0.7.0).

---

## [4.0.2] - 2026-12-30

### Fixed

- **“See more” is back in the popup when the panel holds another button** (core 4.0.2). Two buttons set on the same
  property were taken for one, and the link to the panel went away: the button that follows a trail,
  shown in the panel only, could no longer be reached.

---

## [4.0.1] - 2026-12-30

### Fixed

- **On a phone, the credit of a route no longer runs under the opened credit of the map** (core 4.0.1). With a
  system font wider than usual, the two texts overlapped. The credit of a tool keeps to its half of the
  map and goes on a second line.
- **The studio and the assistant open a profile whose layers share a data file** (studio 2.0.1,
  `@geoleaf/mcp` 0.6.1). A `data.directory` that begins with `../` is read from the profile folder, as the
  application already did; they called the file missing and blocked the export. Publishing from the
  studio now follows a renamed file into every layer that reads it.
- **The time bar ships the type declaration of its stylesheet** (timeline 1.0.1). Version 1.0.0 left it out: a
  project that compiles with `skipLibCheck: false` got an error on the import of the style.

---

## [4.0.0] - 2026-12-30

### Added

- **A new interface, on every screen** (core 4.0.0). A header with tabs, a ribbon, panels beside the map that
  the visitor resizes, a status bar; on a phone, tabs at the foot of the screen and one panel at a time. The map
  gives its room to an open panel and keeps its centre. It follows the size of the frame the map is set
  in, and `ui.showBars: false` removes the bars for a map set among other contents.
- **A profile composes its menu.** A menu file, named by `Files.menuFile`, says which functions show, in which
  tab, in which order and under which name. Without one, a default menu holds all that the
  profile turns on. A fault in the file is named in the console, and the rest is still shown.
  [The menu guide](./MENU_GUIDE.md) gives three complete examples. The studio (`studio`) composes it on
  screen, with a live preview, and an assistant writes it with the new tool `set_menu` (`@geoleaf/mcp`).
- **An assistant fills the table too** (`@geoleaf/mcp`). `set_fields` takes `columns`, the columns the data table
  lists a layer in. A table with one layer to list opens on it, without asking (`table` 2.0.0).
- **One tool at a time.** `GeoLeaf.UI.registerMapTool` declares a tool of the map with its options;
  `openMapTool`, `closeMapTool` and `getOpenMapTool` drive it. Starting one stops the other, and an unsaved
  input is never dropped without asking.
- **A setting says what there is to choose.** A menu function of kind `field` takes a `control`, a choice or
  a switch, which the interface draws.
- **Five palettes, two colours each.** Slate, the default, green, blue, purple and orange, in light and in dark. The header, the open
  tab, the ribbon, the buttons and the selections now follow the palette. A brand's own is two lines
  of CSS: `--gl-palette-light` and `--gl-palette-dark`.
- **The filters follow the map** (core 4.0.0). The panel shows those of the displayed layers, and
  changes with the theme: a choice still useful is kept, the others are cleared. Each taxonomy linked to
  a layer has its filter without a line in the profile (`modules.filter.autoTaxonomies`), and
  `GeoLeaf.Taxonomy.getBindings()` says which layer reads which.
- **The tools open in the panel beside the map**, one at a time: measuring, travel-time areas, drawing
  and the route. On a phone, in the sheet at the foot of the screen.
- **A route is entered in one go** (`routing` 2.0.0). Every click on the map adds a stop, until
  “Finish”. A pin shows each one at once: green for the start, red for the arrival, smaller and
  numbered in between.
- **The profile and the theme stand side by side in the header**, right of the logo, on a computer and a
  tablet, each with its own list. What offers no choice is not drawn: one profile, or one theme, shows
  nothing. Under 1100 px the tabs and the functions stand at the foot of the screen. A phone keeps one button for the theme, and the profile in the settings. A plugin asks for that
  place with `isInHeader` on the `choice` it declares.
- **One way to add a point** (`editor` 2.0.0): the drawing tool. A point drawn near a feature already
  there asks before doubling it. The menu function `editor.add-point` and the key `modules.editor.showAddPoi` are removed.
- **A calculation that cannot be made says why** (`isochrone` and `routing` 2.0.0): the server
  cannot be reached, or does not cover the place.
- **The studio speaks the six languages of the interface**, French and English before.
- **A map that moves through time** (`@geoleaf-plugins/timeline` 1.0.0, new). A layer or a basemap
  declares its dates in a `time` block: a date per feature, a period for the whole layer, one
  property per date, or a date in the address of an image service. A bar at the foot of the map goes
  from date to date, plays them at four speeds, and fades from one to the next. The profile sets
  its scale — day, week, month, quarter, half-year, year, or the dates of the data — and the two dates it runs
  between; `showSettings` hands both to the visitor, and is off by default.
- **The last days, and the next ones.** A date can be written from now — `now-P7D`, `now+PT6H` — and is read each
  time the map opens, on the grid of its step, in UTC. When the timeline goes beyond the present, it marks
  now, cuts what follows in dashes and writes “Forecast” under the date; `showNow: false` hides both. The
  function is public, `GeoLeaf.Utils.dateFromNow`.
- **What the core brings to it** (core 4.0.0). The `time` block in the schemas of layers and
  basemaps; an address that holds `{time}` opens at its first date, with or without the plugin;
  classes and proportional circles on a value that changes with the date are computed on every date;
  `Baselayers.resolveSource(key)` gives the source of a basemap without drawing it; the map adapter's
  `setLayerMuted` keeps a layer off the map without moving its switch, and `Legend.setLayerMuted` keeps
  its block out of the legend; the event `geoleaf:timeline:change`.
- **An assistant puts a map on a timeline** (`@geoleaf/mcp` 0.6.0). The new tool `set_timeline` dates
  layers and basemaps, several in one call. `inspect_source` finds the dates of a source and the dated
  layers of a WMS or WMTS; `prepare_data` rewrites dates (step `dates`) and reads a series of files as
  one table (`more`); `add_layer` takes a WMS; `recommend_sources` searches by period (`years`), with
  eight historical sources added to the guide, and six of live weather, observed and forecast, each with
  the dates its service really has. Data of the USGS, NOAA and NASA is now exported
  without a confirmation of its licence, which is the public domain.
- **`modules.table.defaultVisible` opens the table at start-up in the application** (core 4.0.0): the
  plugin was loaded on the first click only, and the key had no effect there.

### Fixed

- **A COG compressed with Zstandard or LERC is read under a strict security policy** (`cog` 2.1.2). The
  decoder needed WebAssembly and a `data:` request, which the delivered application forbids: the layer
  failed with “Failed to fetch”. Both formats are now read in plain JavaScript, with no change to the
  page's policy, and the plugin weighs 48 KB instead of 107 (gzip).
- **What NVDA said wrong, listened to for the first time** (core 4.0.0, plugins 2.0.0):
    - Drawing and measuring could not be reached from NVDA's reading mode, which presses a button with a mouse
      click: “Enter a point” now traces the armed shape, or measures, from the keyboard (`editor`, `measure`).
    - A card opens on the name of the feature instead of “Close”, and its “See more” is a button, no longer a link.
    - The number of addresses found is said, in the search and in the route's steps (`geocoding`, `routing`).
    - The guidance keeps the focus in its session, and gives it back at the end (`navigation`).
    - Each row of the table has a button that opens its card: reading cell by cell, Enter only selected the row
      (`table`).
    - A row of the table is read by its first value (`table`). The classes of a legend are a list.
    - The synchronisation status, the check before leaving, the new version and the install prompt are said as
      sentences: their words ran together, and their buttons were read with them (`offline-ui`).
    - The radius of the search around a point is said once, and a function says it is closed before its first use.
- **A screen reader hears two controls as they are** (core 4.0.0, `offline-ui` 2.0.0). The arrow of
  a collapsible section in a feature's card is no longer part of its name, and the button of the
  offline zone says whether the zone is open or closed.
- **On a touch screen, every control answers on 44 × 44 px** (core 4.0.0, `print`, `offline-ui` and
  `geocoding` 2.0.0). In the panels, switches, fields, lists and buttons answered on 24 to 40 px. One rule
  now covers the interface and the plugins; the boxes of a table keep 24 px.
- **A layer that is on looks on** (core 4.0.0). In the layer list, a switch turned on was paler than one turned off.
- **On a phone, the compass no longer hides under the map's buttons** (core 4.0.0) while a tool is open.

- **A theme shows a layer read from an OGC API** (core 4.0.0). A layer declared by `data.ogcApi` and
  not loaded at start-up was refused as having no source.
- **Joining a layer again no longer says its fields are replaced** (core 4.0.0). A layer written
  again is joined again: the console listed every joined field as replaced by its own value.
- **A notification no longer covers the popup of the map** (core 4.0.0). With the table or another
  panel open at the bottom of the screen, notifications rise to the middle of the map: they hid the
  popup's link, and one under the pointer does not close by itself. They now stand beside the
  popup, or above it on a narrow screen.
- **Without a theme, a layer on the map has its switch on** (core 4.0.0). A profile that declares no theme draws
  its layers in the background; the layer panel, the legend and the table kept what they had read before, and
  took them for hidden.
- **The credit of the data is on screen** (`isochrone` and `routing` 2.0.0). The credit a computed zone
  owes was written under the map, where nobody could read it. It now stands beside the map's buttons, as a
  route's does.
- **The install banner covers no control** (core 4.0.0). It stood over the tabs, the credits and the
  zoom buttons. It now takes its place at the foot of the map, in the colours of the theme.
- **An empty legend says so** (core 4.0.0). With no displayed layer to describe, the pane was blank.

### Changed

- **A filter acts at once** (core 4.0.0). The buttons “Apply” and “Reset” are gone; “Clear all”
  shows while a filter is active. The search around a point is in the filter panel.
- **Profile icons are registered faster at start-up** (core 4.0.0). Each icon is drawn on a canvas
  and read back at once; the canvas is now opened for that, which spares a round trip to the
  graphics card per icon.
- **`@geoleaf-plugins/navigation` 2.0.0** — the guidance engine is split in two modules. Nothing
  changes in what it does or exposes.
- **Plugins without an interface accept both versions of the core** (`cog` 2.1.2, `file-import` 1.1.5,
  `flatgeobuf` 1.1.2, `spatial-join` 1.0.4, `websocket` 1.0.6). Every other plugin moves to 2.0.0 and
  asks for core 4.0.0; `timeline` starts at 1.0.0.
- ⚠️ **The former interface is gone: this is a major version** (core 4.0.0, and every plugin with an
  interface). Profile keys, members of `GeoLeaf.UI`, CSS classes and variables leave with it. A profile
  without any of them has nothing to do. [Moving to version 4](./MIGRATION_V4.md) lists each one, and what
  replaces it. A third-party plugin that declares `mobileIcon` or `desktopTabButton` still works.
- **`GeoLeaf.UI.cleanup()` and the `enableEventDelegation` option of `UI.init()`**: they drove a
  delegation of events that nothing registered with any more.
- **A page downloads one language, its own** (core 4.0.0, `field-renderer` 1.6.1, `realtime-layer`
  2.0.0, and every plugin with an interface). The six languages of the core and of each plugin
  travelled with every page. They are now one file per language, and the boot downloads the one it
  displays: about 13 KB less at start-up for the core, 16 to 26 KB for the demonstration
  application, compressed. A language that does not arrive falls back to French, then to any that does.
  ⚠️ **Deploy every `dist/*.js` of a plugin together**: most plugins were a single file and are now
  an entry and its `lang-<code>` files. These versions ask for core 4.0.0.
- **The language displayed is kept offline**, and it alone, from the first visit. Without a network,
  choosing a language this device never displayed leaves the page as it is and says why; a link that
  asks for one opens in the language kept.
- **The built-in palettes and basemaps are named in the page's language** — the palettes were
  in French, the basemaps in English, whatever the page. The storage warnings of `offline-ui` write
  their sizes in the page's units.
- **A button keeps its name after the first click.** “Measure”, “Print” and “Editor” became
  “Measure & annotate”, “Print / Export” and “Edit” once the plugin had arrived.
- **`GeoLeaf.I18n.registerLang(name, langs)`** declares a plugin's language files, one `import()` per
  language, and `GeoLeaf.plugins.load()` waits for the one displayed. `registerDict` is unchanged:
  a third-party plugin has nothing to rewrite.
  ⚠️ **A label of the core read before the boot is no longer there by default**: `getLabel()` returns
  its key until the language has arrived. Outside a boot, await `GeoLeaf.I18n.loadLang()` first.
- **A word is written once.** “Close” was written fourteen times. Common words now live under
  `common.*`, and a profile can reword one everywhere through `labels`
  (`"common.close": "Quit"`); the former keys still work, one place at a time. Keys nothing read are
  gone: `aria.sidepanel.close`, `aria.poi_add.title`, `aria.toolbar.poi_add`, `measure.menu.close`,
  `print.btn.cancel`, `print.btn.export`, `editor.form.required`, `editor.form.invalidUrl` and
  `editor.form.invalidPhone`.

---

## [3.33.1] - 2026-12-25

### Added

- **A change made elsewhere and replaced by the device's is said on screen** (core 3.33.1). When a
  queued write settles a conflict, the device wins and the server's version is archived: nothing
  told the person, who could replace a colleague's title by moving a point. One warning now closes
  the pass, with the number of versions replaced. It stays silent when the row had not changed,
  which is how some servers answer a marker compared as text or a soft delete.

---

## [3.33.0] - 2026-12-25

### Added

- **A shared link opens the very view it was made from** (core 3.33.0): exact zoom, bearing, pitch
  and basemap (`gl_bearing`, `gl_pitch`, `gl_basemap`); `modules.permalink.fields` accepts
  `basemap`. Links made before still open.
- **A date that carries a time is shown with it** (core 3.33.0), in the language of the interface and
  the time zone of the device. A date known to the year or the month is shown as given.
- **`@geoleaf-plugins/editor` 1.7.7 — an entry being typed survives a reload.** A creation
  form interrupted by a reload, or by a tab the system closed in the background, was lost
  without a word. The editor now keeps it when the page leaves (`pagehide`, and the page going
  to the background) — the kind of entry, its geometry, the target layer and the values, in
  the browser's **session** storage, per profile — and offers it at the next entry
  into the editor: "Resume your entry?". Accepted, the shape or the capture's marker is put
  back and the form reopens on its layer with its values; declined, the entry is erased; a
  dialog dismissed without an answer erases nothing and starts nothing. An entry left waiting
  is never replaced nor erased by the one typed after it: each is kept under its own key, and
  they are offered one after the other. An entry whose layer is no longer
  editable, whose form schema changed, or that cannot be read is discarded with a message.
  Text, numbers, booleans and lists of those are kept; a photo is not, and the form found
  again names the fields to fill in again. The entry is erased when it is saved or abandoned,
  and by `GeoLeaf.Storage.forgetDevice()`. The code that keeps, judges and offers an entry is
  a chunk of its own, `geoleaf-editor.local-draft-engine-*.js`, requested when a creation form
  opens or when an entry is found; the making of the session export file moved to
  `geoleaf-editor.session-export-file-*.js`, requested when the export is asked for. **Deploy
  every `dist/*.js` of the plugin together**, as before.
- **`@geoleaf/field-renderer` 1.6.0 — the open form can be read, and reopened on a layer.**
  `ResponsiveModal.getState()` returns the target layer, a copy of the values and whether the
  form is dirty, or `null` while no form is open. `ModalOpenOptions.restore` (`{ layerId,
values }`) opens the form back on an interrupted entry: the header slot is asked for the
  layer through its new optional `setValue`, and the values count as typed — closing the form
  asks before discarding them. New exported type `ModalFormState`.
- **`@geoleaf-plugins/spatial-join` 1.0.3 — a join no longer waits for its points to be
  shown.** With a core that has `GeoLeaf.Layers.readDeclared`, the points of a layer the map
  has not loaded are read from where the profile declares them; a source the core refuses to
  read that way leaves the join `waiting`, with the reason. The contours must still be on the
  map: the join writes on them. One read serves the runs of the next five minutes and the joins
  over the same points; it ends when the points layer is built or written on the map, and
  `GeoLeaf.SpatialJoin.refresh(id)` always asks the source again. Stopping the plugin aborts a
  read in progress.
- **`GeoLeaf.Layers.readDeclared(layerId, options?)`** (core 3.33.0) reads the features of a
  layer the profile declares without showing it, so that a computation over two layers no
  longer waits for a theme to be opened. First version, with its limits: it reads a GeoJSON
  collection — the layer's data file, a remote `data.dataUrl`, or an inline payload — with the
  per-source `data.mapping` applied as at display; the attribute join is **not** applied. A
  layer loaded by a plugin, walked from an OGC API, drawn from vector tiles or a raster, or
  read from the device's store is refused with a `LayerNotReadableError` whose `reason` names
  the cause. The read is bounded by the 50 MB ceiling of remote reads and by 30 s
  (`timeoutMs` shortens it), and `signal` aborts it. The answer is kept five minutes for the
  layer's first display: the theme that then shows the layer does not ask the network again. A layer the
  map already holds answers with its current features.

- **A live layer tells two readings of one entity apart** (`realtime-layer` 1.1.0): a new key,
  `data.realtime.timeField`, names the property that carries the date of a reading (an ISO 8601
  string or an epoch in milliseconds). In `upsert` and `merge`, a reading strictly older than
  the one the feature already carries is set aside, within one answer and from one answer to
  the next. A source that sends several readings per entity, newest first, used to end on the
  oldest one. Without the key nothing changes: the order received decides. `replace` ignores it.

- **`GeoLeaf.Storage.getWriteAddressRefusal(layerId)`** (core 3.33.0): why the address a layer
  declares for its writes is refused — `"unreadable"`, `"query"`, `"fragment"` or `"origin"` —
  or `null` when it is sound or absent. A capture on such a layer was accepted, queued, then
  set aside when sent: the user learned it at synchronisation. The editor (1.7.7) now asks when
  a layer is chosen in its form and warns there; the capture stays possible and is kept on the
  device.

- **The sync strip says what waits for another session** (core 3.33.0, `offline-ui` 1.8.10): a
  capture leaves under the session that made it, so after a change of user the previous one's
  stay queued. They were counted with the rest, as an ordinary wait that never ended. When a
  pass holds some, the strip and the cache panel say how many wait for another session — new
  label `ui.sync.other_session`, in the six languages.

- **`GeoLeaf.Layers.getVisibleSubset(layerId)`** (core 3.33.0): the features the last filter
  pass kept in a layer — the panel's filter or `setVisibleSubset` — or `null` when the layer
  shows everything it holds. A view beside the map (a table, a list, a count) reads it on
  `geoleaf:filters:applied` to show the same entities as the map. The table plugin does
  (1.2.11): under a filter its rows were the whole layer, whatever the map kept.

- **`GeoLeaf.Sync.isWriteOriginAllowed(address)`** (core 3.33.0): tells whether the page may send
  something to an address, by the list the host gave to `Sync.setWriteOrigins`. Without a list,
  every `http(s)` address is allowed. A plugin that sends a user's data to an address a profile
  gave it asks here first; the editor and the print do (see _Security_).

- **Every member of the ambient namespace facades is named** (core 3.33.0): `GeoLeaf.Config`,
  `Utils`, `GeoJSON`, `plugins`, `Notifications`, `ThemeSelector`, `Legend`, `Security`,
  `DOMSecurity`, `I18n` and `Storage.DB` now declare the members their facades really carry,
  each typed from the facade itself — `GeoLeaf.Config.getActiveProfileId()`,
  `GeoLeaf.plugins.load()`, `GeoLeaf.Notifications.success()`, `GeoLeaf.Security.stripHtml()`
  and about a hundred others are callable from TypeScript without a cast. `GeoLeaf.Core.onError`,
  the optional callback the map facade calls when `init` fails, is declared too.

- **`GeoLeaf.DOMSecurity.createShapesIcon`** (core 3.33.0): the icon factory for a drawing
  whose shapes carry attributes of their own — a list of `[tag, attributes]` pairs, built
  node by node. Only drawing primitives are built (`path`, `line`, `circle`, `ellipse`,
  `rect`, `polygon`, `polyline`), and only their geometry and paint attributes are written; any
  other tag or attribute is skipped. `createSVGIcon` now accepts
  `null` for a width or a height, which leaves the size to the stylesheet.

### Changed

- **A measure shows three significant digits** (`measure` 1.0.20): "14.9 km", where a
  distance was rounded to the unit. `modules.measure.decimals`, 0 included, still fixes the number of
  decimals when it is declared.
- **A print is titled after the profile** (`print` 1.4.7): the title field opens on the label of
  the active profile when neither the caller nor `modules.print.title` gives one, and the theme on
  screen is written under it when the title band is high enough. Emptying the field prints a sheet
  without a title, as before. The request to `serverEndpoint` moved to a chunk of its own,
  fetched when a sheet is sent there, and the drawing of the measure annotations to another,
  fetched ahead once the plugin is loaded so that a sheet printed off the network keeps them:
  **deploy every `dist/*.js` of the plugin together**, as before.

- **The editor starts lighter** (`editor` 1.7.7): the pending-operations window and the resolution
  of a conflict each moved to a chunk of their own, 60.9 → 59.4 KB gz at start. The first is
  fetched with the drawing engine, or as soon as something waits in the queue, so that it opens
  off the network. Nothing changes in behaviour.

- **The plugins and `@geoleaf/field-renderer` no longer publish their tests.** Their tarballs
  ship `src/` for its TypeScript sources, and `src/__tests__/` went with it.
  They are left out; nothing an integrator imports changes.

- **Four profile keys that nothing reads are marked deprecated** (core 3.33.0):
  `layerTemplates[].templateId`, a basemap's `encoding`, a layer's `data.format` and the
  `position` of `primaryThemes` / `secondaryThemes` are still accepted by the schemas — no
  existing profile is refused — but each now carries `deprecated: true` and a description that
  says it has no effect. `templateId` is no longer required. Removing them from a profile
  changes nothing.

- **Eleven style rules nothing used leave the stylesheet** (core 3.33.0): the
  `gl-geojson-info*`, `gl-geojson-feature-item*`, `gl-geojson-badge*` and
  `gl-geojson-feature--highlight` / `--selected` classes styled an interface that was never
  built, and no code set them. `geoleaf-main.min.css` goes from 21.1 to 20.8 KB gz. A host page
  that set one of these classes itself loses its styling.

- **The live-layer plugin starts lighter** (`realtime-layer` 1.1.0): the helper that speaks
  to screen readers was loaded at start although only the stale-feature sentence uses it. It
  now loads with that sentence: 6.5 → 5.9 KB gz at start. Nothing changes in behaviour.
  The server-sent-events and WebSocket sources moved to `geoleaf-realtime-layer.push-sources-*.js`,
  fetched by the first layer that uses one: 5.9 → 5.7 KB gz at start. **Deploy every `dist/*.js`
  of the plugin together**, as before.

- **A join loads less when it declares less** (core 3.33.0): reading a correspondence table
  (`join.recode`) and the kept-table store of an offline layer each moved to a chunk of their
  own, fetched the first time a layer needs them. A join that declares neither no longer
  loads them. Nothing changes in what a join does or reports.

- **A join table is read from the profile folder** (core 3.33.0): a relative `join.table.url`
  (and `join.recode.table.url`) is resolved against the active profile's folder, as a layer's
  data is — `layers/<layer>/data/<file>.csv`. A profile served under another path, or from
  another origin (`data.profilesBasePath`), keeps its tables; before, a relative path was read
  from the page and such a profile showed its joined features grey. The writing of before, a
  path beginning with `profiles/<this profile>/`, is read from that same folder; one that names
  another folder is still read from the page.
  The offline cache lists a table at the same address, and a table kept offline is stored
  under it, so two profiles declaring the same relative path do not share one.

- **Under Trusted Types, a host no longer has to open `Element innerHTML` for GeoLeaf**
  (core 3.33.0, `editor` 1.7.7, `measure` 1.0.20, `geocoding` 1.3.5, `print` 1.4.7,
  `field-renderer` 1.6.0). No source of the core, of the plugins or of the shared libraries
  assigns a string to `innerHTML` any more. The hover tooltip writes through one sink of the
  core, which takes escaped markup only — the type refuses a plain string at compile time —
  and parses it under the `geoleaf-core` policy; icons, arrows and spinners are built as
  nodes; an emptied element is emptied with `replaceChildren()`. The popup the adapter opens
  from a string (`createPopup(content)`) hands the engine nodes instead of calling
  `Popup.setHTML`: the content is the same, markup as written, and is still **not
  sanitised** — a caller that builds it from data escapes the data. Nothing changes on a page
  that does not enforce Trusted Types.
- **An `any` that no keyword names is refused at lint in every package** (core 3.33.0): the
  type-aware lint gate now covers the production sources of every workspace package, so a
  package created by the scaffold is checked from its first commit. No runtime change. Nine
  plugins take a patch for the retyped sites: `editor` 1.7.7, `elevation-profile` 1.0.3,
  `isochrone` 1.0.8, `measure` 1.0.20, `print` 1.4.7, `realtime-layer` 1.1.0, `routing` 1.2.2,
  `spatial-join` 1.0.3 and `table` 1.2.11.
- **The elevation profile reads back only altitudes it stored itself** (`elevation-profile` 1.0.3):
  a kept record is checked as a whole — a `Float64Array` of plausible altitudes and text credits
  — before it is trusted, where any typed array used to pass. A line handed over with a
  non-numeric coordinate is refused as "not a line" instead of being coerced.
- **The MCP server exports a map as a whole site** (`@geoleaf/mcp` 0.5.0): `export_profile` with
  `site: true` writes a folder to deposit on any static host, at its root or under any path — the
  page, the engine, the core and the plugins the profile needs, copied from the installed packages,
  and the profile. The folder carries what its host must do (a requirements file, an nginx and an Apache
  recipe: `.mjs` served as JavaScript, security headers, the page's content policy sent as a header
  so that it holds the workers too), the licences of the code copied, and its weight. Every refusal
  of an export holds for a site; the editing plugin is left out of it.
- **The MCP server prepares more tables, and says more when it cannot** (`@geoleaf/mcp` 0.5.0):
  `prepare_data` gains the `recode` and `centroid` steps and new `aggregate` modes; a column of
  numbers is typed as numbers unless the call names it in `text`; a source read whole is given
  60 seconds, and a `filter` placed first applies before the row ceiling. ⚠️ Several answers
  change: a cell that would be read as a formula is written behind an apostrophe; a folder that
  holds no `profile.json` is refused (`not-a-profile`), as are the system's root folders and the
  home folder itself; a licence is copied when it is on a closed list, or named in
  `licenceConfirmed`; an `http:` address is an error where it was a warning; the local HTTP
  transport refuses `Host: localhost`; and the preview page carries a content policy.
- **An offline banner setting that is not a boolean is said** (core 3.33.0):
  `modules.offline.banner.enabled` written as a text or a number gives a warning that names it,
  and the banner is mounted, as by default.
- **`@geoleaf-plugins/cog` 2.1.1**: one import moved inside the package's own sources, and the
  reading bounds below.
- **Two ambient types said less than the code does** (core 3.33.0): `GeoLeaf.plugins.registerLazy`
  takes a resolver typed `() => Promise<unknown>` — it was `Promise<void>`, which refused the
  `() => import("…plugin.js")` every application writes — and `GeoLeaf.Config.getActiveProfile()`
  returns `Record<string, unknown> | null` instead of `unknown`. Types only. Found by putting
  the application's bootstrap and the service worker under a type checker.

### Deprecated

- **`data.mappingFile` on a layer.** Nothing reads it: declare the file once, with
  `Files.mappingFile`. Still accepted.

### Removed

- **The `[key: string]: unknown` tail of nineteen ambient facades** (core 3.33.0) — a TYPE-only
  removal, nothing changes at run time. The tail made any name a member typed `unknown`, so a
  misspelled call compiled as a property read. A name no facade carries is now a compile error.
  What breaks: TypeScript that reads an undeclared member of one of these facades through the
  ambient type. The removal was not announced in a published version; it is recorded as an
  exception in the versioning policy. Documentation examples the tail let through are
  corrected — they taught `Config.loadConfig`, `Config.loadProfile` and `Config.setDebug`,
  which never existed, and a one-argument `Security.sanitizeHTML`.
- **The `tourism` profile leaves the repository.** It had stayed deployed as the test bench, out
  of the profile switcher; the end-to-end suite now runs on `monde`, and the deliverables ship the
  five demonstration profiles only.

### Fixed

- **The print and measure settings are no longer called unread** (`studio` 1.1.6, `@geoleaf/mcp`
  0.5.0): the studio labelled them "Declared, never read", and `describe_params` left them out. Five
  keys do have no reader, and only they still say so: `modules.print.position`, `availableDpi` and
  `forceServer`, `modules.measure.position` and `labelMaxChars`; so does `modules.editor.eventNamespace`.
- **A capture whose sending was cut by a reload leaves by itself** (core 3.33.0). It stayed in the
  queue until someone pressed "send"; it is now taken back a minute later, and the strip says that
  a new attempt is scheduled.
- **"Forget this device" erases what a plugin not loaded in the page keeps** (core 3.33.0): the
  names of the plugins that registered a step are recorded on the device, and an absent one is
  loaded to run its own. One that cannot be loaded is named in `failed`. Before, an editor entry
  kept in the tab, saved measures or a position identifier could survive the call.
- **A column of codes of a CSV stays text** (`file-import` 1.1.4): `01053` was read as 1053, and a
  join on the code missed every such row. One value with a leading zero, or too long to be read
  exactly, keeps the whole column as text.
- **A pushed live source that stops answering is said** (`realtime-layer` 1.1.0): SSE and WebSocket
  follow the rule polling had — once per outage, never for a device without network, nothing for a
  cut the transport makes up by itself.
- **The table shows the time of a date that carries one** (`table` 1.2.11), as the feature sheet
  does; a date known to the month or the year only is shown as such.
- **A PDF is exported away from the network** (`print` 1.4.7) without a prepared area, once the
  print tool has been opened; if the code writing it is still missing, the window says so.
- **The printed page is turned as the map is** (`print` 1.4.7): an extent was compared in degrees,
  and a country far north, taller than wide, came out in landscape.
- **The printed legend and scale bar** (`print` 1.4.7): the ends of a route are drawn as points,
  and the light part of the bar keeps an outline on a light map.
- **The compass and the theme bars** (core 3.33.0): the compass stays clear of the bars with or
  without a secondary one, and enlarged text no longer lays one bar over the other, nor over the
  toolbar. On a phone, the enlarged GeoLeaf credit wraps instead of being cut.
- **The legend** (core 3.33.0): a point keeps its outline, a dark line reads on the dark panel, and
  the title of proportional circles no longer names a plain area.
- **The update banner goes under the panels** (`offline-ui` 1.8.10) and under the theme bar.
- **The editor's menu stays below the sync strip** (`editor` 1.7.7), and "Tap the map…" leaves once
  the point is set.
- **The measure menu and the isochrone window stay below the sync strip** (`measure` 1.0.20,
  `isochrone` 1.0.8) when it appears after they were opened, and still end inside the window.
- **The address search no longer covers what is beside it** (`geocoding` 1.3.5, `editor` 1.7.7): with
  the text at 200 %, the theme bar starts below it from 769 to 1439 px; in a low window, the editor's
  menu starts below it too, and passes over the theme bar.
- **The secondary theme bar stays on a phone's screen** (core 3.33.0): at 320 px, and at 390 px with
  the text at 200 %, its "next" arrow was past the right edge. The list is shortened instead.
- **The PDF and JPG buttons wait for the map** (`print` 1.4.7): pressed before it was drawn, or just
  after a change of format, they did nothing and said nothing. They are disabled until then, and a
  screen reader hears "Rendering…".
- **A FlatGeobuf source that never answers is said** (`flatgeobuf` 1.1.1): after fifteen seconds
  without a byte the read is given up and the layer reported, as a refused one was. A slow file
  goes on as long as its bytes come.
- **The console no longer blames a field computed after the layer** (core 3.33.0): the warnings
  "no feature has a number" and "carried by none" wait ten seconds, and a value written meanwhile
  withdraws them.
- **The keyboard focus stays in the editor's menu** when the pending badge leaves after "retry now".
- **A profile served from elsewhere keeps its sprite, its raster legend and its tables**
  (core 3.33.0, `studio` 1.1.6, `@geoleaf/mcp` 0.5.0): an address written
  `profiles/<this profile>/…` was read from the page even when `data.profilesBasePath` places the
  profile under another path or origin. It now follows the profile, as the relative writing does;
  the offline cache lists the same addresses, the studio exports the files behind them, and the
  profile diagnosis judges them the same way.
- **A basemap whose style fails once is asked for again** (core 3.33.0): a refused style is
  retried after one second, then three. If every attempt fails, or if none of its sources serves
  a tile, a message says so once; the map goes back to the background shown before, when there
  was one. A single missing tile says nothing.
- **Layers that could not be loaded are named, in one message** (core 3.33.0): at start and at a
  theme change, the layers that failed were only written to the console. One message now names
  them, five at most, and does not come back while the same layers keep failing. It covers the
  layers drawn from tiles or from an image, whose source fails without an error reaching the
  loader. The confirmation "theme applied" is not shown beside it any more, and counts the layers
  that are shown: `geoleaf:theme:applied` leaves the failed ones out of `layerCount`, and its new
  `failuresSaid` is `true` when the message was just given.
- **A raster layer whose host never answers no longer holds the map** (`cog` 2.1.1, core 3.33.0):
  a layer declared in a profile waited for its file as long as the page was open, and the map with
  it. It now gives up after ten seconds and is named with the other layers that did not load, once.
  Off the network, the failure of a layer that its plugin reads by itself is counted but not named:
  it says that the file is not on the device, nothing of the layer.
- **A count of one, or of none, is worded for it** (core 3.33.0, `isochrone` 1.0.8,
  `studio` 1.1.6, `offline-ui` 1.8.10): "1 visible layers" reads "1 visible layer", in the six
  languages. The same goes for the truncation notices, the captures waiting for another session, the
  progress of a download and the limits of a reachable area. The existing
  keys are unchanged; each gains a `_one` form beside it, and a `_zero` form where none can be
  counted. A profile that rewords a core key through `labels` keeps its wording for every count; a
  profile that rewords a plugin key rewords its forms too.
  The table (`table` 1.2.11) keeps one wording that suits every count: "Rows: 1 / 1", and "1 of 500
  rows shown" when the layer is cut.
- **A basemap or a tiled layer that answers only "not found" is said** (core 3.33.0): the map
  engine reads a 404 as "nothing here" and reports no error. When two tiles or more were missing
  and none came, a message says that nothing was returned for the area shown — once, and never
  off the network.
- **An entity that opens nothing is no longer a button in the map's list** (core 3.33.0): a layer
  with nothing to read in its popup and its panel gave one control per entity that did nothing.
  Those entities are plain lines now, `GeoLeaf.MapAccess.openFeature` answers `false` for them
  without moving the map, and the new `GeoLeaf.FeatureInfo.canOpen(layerId, properties)` tells
  which is which.
- **A write queue that cannot be read is said** (core 3.33.0, `offline-ui` 1.8.10): the strip and
  the cache panel showed "nothing pending" when the read failed. They now say that the queue is
  unreadable, and the pre-departure check no longer answers "ready". `SyncStatus` gains the
  optional `unread: true`, present on a failed read only. On an application that does not embed
  the offline engine, the Export tab says that offline storage is not available instead of
  showing `0` and "up to date". It says the same, after five seconds, when the engine is expected
  and its file does not arrive, and reads the queue by itself if the engine comes later.
- **The legend reads the taxonomy bound to the layer** (core 3.33.0): it took every icon from the
  taxonomy named `poi-cat`. It now follows `modules.taxonomy.layers.<id>.use`; `poi-cat` remains
  the fallback of a layer bound to nothing.
  A style rule testing the column the binding declares (`categoryField`, `subCategoryField`) now
  gets the icon the markers carry, on a layer whose icons the map draws (`showIconsOnMap`).
- **A printed sheet is drawn at the scale it states, on a basemap in relief too** (`print` 1.4.7):
  the terrain was carried over to the sheet, where high ground came out up to 0.6 % off. The
  shaded relief stays; the elevation of the ground does not.
- **Names, tooltips and small screens** (core 3.33.0, `editor` 1.7.7, `measure` 1.0.20): the layer
  style selector, the layer controls and the bounds of a range filter carry a visible name or a
  tooltip, not an `aria-label` alone; the tooltip of the editing and measuring menus follows the
  menu when it moves; the theme bar and the popup no longer overflow a 320 px screen.
- **Editing an entity no longer empties a layer that was never pulled** (core 3.33.0): on a layer
  that reads the device's store first (`offline.enabled`) and that no pull has concluded, one
  modification or deletion of an entity the layer's own source shows was read back as the whole
  layer at the next load — that entity alone, or nothing. Sent or abandoned, it stayed that way.
  Nothing was lost: the source and the queue were intact. Until a first pull concludes, such a
  layer is now drawn from its own source, completed by what the device wrote: what is queued,
  and what was already **sent** and that a source that is a fixed file never learns of — an
  entity created, modified or deleted here. An abandoned edit gives the entity back to the
  source. A stored record says where it comes from: new optional member `FeatureRecord.device`.
  A host that fills the store itself (`Storage.DB.putLayerFeatures`) is served as before. An
  edit queued by an earlier version carries no such mark and keeps the former behaviour until a
  pull of its layer.

- **A style that yields no legend item leaves no empty accordion** (core 3.33.0): a style
  without a rule nor a `legend` block gave its layer a legend entry that opened on nothing. A
  layer whose legend holds no item is now left out of the legend until a style gives it one.

- **A layer read online only is no longer offered to the offline preparation** (`offline-ui`
  1.8.10): its row said "Online only" while its box stayed ticked and counted in the selection.
  The row is now dimmed, its box disabled and unticked whatever a saved selection says, and the
  layer is left out of the selection written — as a layer read by window already was.

- **Dragging the pin of an existing point stays a modification of that point** (`editor`
  1.7.7): a host that arms the placement mode itself received `intent: "create"` on every drag
  of the pin, even after the user had chosen to modify the feature within reach. The drag now
  reports the intent of the placement it corrects — `"edit"`, with the feature being modified,
  for the pin of an existing point; `"create"`, with the neighbourhood re-read, otherwise.
- **The editor's keyboard path does not open an entity without an identity** (`editor` 1.7.7):
  with the select tool run from the keyboard on an information panel showing a feature that
  carries no id, the editor was asked for the entity "undefined". It now says to open an entity
  first, as when none is shown.

- **Eight icons of `GeoLeaf.DOMSecurity.getIcon` are drawn** (core 3.33.0): `arrow-left`,
  `arrow-right`, `close`, `check`, `star`, `star-empty`, `triangle-right` and `triangle-down`
  held a character where an SVG path is expected, and `getIcon` returned an empty drawing. They
  are paths now, in `SVG_ICONS` too; the full star and the triangles are filled. The documentation
  of `FetchError` no longer promises a `status` the class does not carry.
- **A layer whose source stopped being read says so on screen** (core 3.33.0): a paginated
  read stops when the address of its next page is refused (another origin, an address already
  asked, too many pages). The pages read were drawn and the stop only logged: an incomplete
  layer looked complete. A warning now names the layer, once (`toast.layer.partial`, six
  languages), and the collection returned by the loader carries `partial: true`.

- **The entity list no longer offers a button that opens nothing** (core 3.33.0): an entity of
  a layer declared not interactive (`interactiveShape: false`) answers no click on the map, and
  was still a button in the keyboard list of the map's entities — Enter did nothing and nothing
  was announced. It is now read as text in its group, and counted as before.

- **A profile key set to `null` no longer reaches a plugin as a value** (core 3.33.0): the
  configuration reader plugins share returns its fallback for `null` as it does for a missing
  key. `modules.editor: null` made the editor read a property of `null` at mount. Every plugin
  that embeds the reader takes a patch with it: `flatgeobuf` 1.1.1, `geocoding` 1.3.5,
  `navigation` 1.2.2, `offline-ui` 1.8.10, `position-share` 1.3.1 and `studio` 1.1.6, besides
  those already listed below.
- **A malformed profile no longer fails far from its cause** (core 3.33.0): a bundle section
  that is not a JSON object, a `layers` entry that is `null` or a text, and a bundled layer
  configuration that is not an object are dropped with a warning that names them, and the
  profile is still assembled. A layer that writes `clustering: null` follows the global
  setting; `ui.language` that is not text falls back to the default language; a
  `modules.offline.drain.pollIntervalMs` that is not a finite number keeps the default
  period, where the browser read it as zero.
- **A remote answer with a hole in it no longer throws, nor lies** (core 3.33.0, `routing`
  1.2.2): an OGC API page holding an entry that is not a feature (`features: [null]`) loads
  the others; the offline cache calculator skips a position that is not two finite numbers,
  where `[null, null]` silently pulled the bounds to latitude 0, longitude 0. The OSRM and
  Valhalla normalisers drop a step, manoeuvre or waypoint that is `null`; a leg that is, or that
  has no shape beside legs that have one, makes the whole answer malformed — a route drawn
  without it stopped short of a stop under the full trip's distance. An engine
  adapter that throws is reported in the itinerary panel as a malformed answer instead of
  leaving an unhandled rejection.
- **`GeoJSONFeature.geometry` is typed `GeoJSONGeometry | null`** (core 3.33.0), as RFC 7946
  §3.2 allows and as files hold. ⚠️ TypeScript code that read `feature.geometry.type` on this
  type without a check no longer compiles: it was a crash waiting for the first unlocated
  feature. The KML converter (`file-import` 1.1.4) skips a placemark without geometry and
  says how many.
- **Plugin configuration and messages read in their own type**: `modules.print` is read key
  by key, a key of another type keeping its default (`margins: null` threw at the first page
  laid out); a legend whose lists hold `null` prints what is readable (`print` 1.4.7). A
  frame the decoder cannot read is said to be one, and no longer reported as a fetch error
  (`realtime-layer` 1.1.0). An offline preparation reads a file holding `features: [null]`
  (`elevation-profile` 1.0.3). A pair another tab shares is held only when its token and its
  two instants are well-formed, and a session end is announced with the members that are of
  their type (`connector` 1.8.1). A saved measure collection another version wrote is
  restored without the entries that are not measures (`measure` 1.0.20).
- **Three helpers that failed on an input their signature accepts** (core 3.33.0):
  `setNestedValue` replaces a `null` link of the path instead of throwing on the next one;
  `Errors.getErrorCode` answers a string for a numeric `code` (`"22"`), as its type says;
  `Helpers.retryWithBackoff` always attempts once, where `maxRetries <= 0` rejected with
  `undefined`.
- **Form components are handed `TValue | null | undefined`** (`field-renderer` 1.6.0): the
  contract typed the value as always present, which made every guard a component wrote
  against an absent value look dead. An upload whose `200` names no URL is a failed upload.
- **A thrown value that is not an `Error` is read for what it is** (core 3.33.0): the
  logs and the error reports read the message through one reader instead of casting the
  value to `Error` — a thrown string is reported as that string where it read `undefined`.
  The offline cache told a storage quota error from another by calling `.includes` on that
  message: a rejection carrying no text message made the handler itself throw; it now
  reports the failure. `validateUrl` and the download retry read the name and the message
  the same way.
- **A JSON answer of another shape is read for what it holds, or said to be unreadable**
  (core 3.33.0): the offline preparation reads a map style, a TileJSON document, a taxonomy
  file and a layer config member by member — a source or a layer that is `null` no longer
  stops the enumeration, an `icons` block that is a list declares no sprite, and a profile
  config whose `200` is not an object is reported as such instead of surfacing a
  `TypeError`. A compact permalink and a layers file are narrowed the same way before their
  validators read them. In the plugins: a WebSocket message that is JSON but not an object
  (`null`) is ignored where it threw in the handler (`websocket` 1.0.5); a real-time frame
  keeps its features around a hole in the list (`realtime-layer` 1.1.0); an image upload
  whose `200` names a number as the address is a failed upload (`editor` 1.7.7); a TopoJSON
  document that is `null` or a list is said to be invalid (`file-import` 1.1.4); a layer
  style file whose `style` is a text is no longer spread into one key per character
  (`flatgeobuf` 1.1.1); the offline layer selector reads a layer config in its own types
  (`offline-ui` 1.8.10); a fetched options list keeps its valid entries around a malformed
  one, and reads a numeric key as its text (`field-renderer` 1.6.0).
- **A selection survives the filter, and an export says when it has nothing** (`table` 1.2.11):
  an entity keeps the number it was selected under when a filter shortens the table — a selected
  row could name another entity after a filter. "Select all" adds and removes the rows shown,
  and leaves the hidden part of the selection alone. An export with nothing to write says so on
  screen, in the six languages, where only the console knew.
- **The offline window says what it could not read** (`offline-ui` 1.8.10): a queue of captures
  that cannot be read was shown as "0" and "up to date"; the export, the synchronise button and
  the question asked before emptying the cache now say it. The number of captures waiting for
  another session is shown even when the pass that found them ran before the window opened. The
  "Cache" column is read again for basemaps after a download or a purge. Ticking a box during a
  download no longer brings the "Download" button back.
- **The offline layer table is complete before it is saved** (`offline-ui` 1.8.10): two fills
  asked for at once declared the table complete with the rows of the first, and saved that
  partial choice. The last one asked wins.
- **A layer read online only is still known at a start without network** (core 3.33.0,
  `offline-ui` 1.8.10): on a profile without a bundle, a preparation left out the configuration
  of the layers it does not download, and the map then started without them. The selection
  names them apart (`describedLayers`): their configuration and styles are kept, not their data.
- **A chunk that failed to load is asked for again** (core 3.33.0, `editor` 1.7.7,
  `realtime-layer` 1.1.0): after a network failure, the draft of the editor, its keyboard path,
  the announcer of live layers, the PMTiles reader and the anchor of proportional circles stayed off until
  the page was reloaded.
- **A string handed over as a popup keeps all its markup** (core 3.33.0): since popups are built
  from nodes, a `<style>`, a `<link>` or a comment written first was lost.
- **Folders of a KML file are read once** (`file-import` 1.1.4): a small file of many nested
  folders froze the page. A placemark's `folder` names thirty-two levels and a thousand
  characters at most, and a folder without a name no longer takes the name of what it holds.
- **The map credit clears a bottom panel that opens before the map has finished loading** (core
  3.32.1): the clearance now attaches as soon as the credit is in the page, where it waited for the
  map's `load` event and could leave the credit under the panel when that event came late.
- **The measure menu keeps its tooltip on its button** (measure 1.0.20): the tooltip follows the
  floating menu when the menu is placed, where it stayed at the button's first position.
- **A served profile opened in the studio brings the table its joined layers read** (studio 1.1.6):
  the export archive now carries `join.table.url` when it is under the profile folder, where the
  exported profile booted with a joined layer missing its table.

- **The point `centroid` gives a surface always lies in it** (`@geoleaf/mcp` 0.5.0), for a
  building of a few metres, a concave outline or a surface with holes.
- **A mean or a ratio above one million keeps its units** (`@geoleaf/mcp` 0.5.0). It was rounded
  to six significant digits.
- **An export stopped midway no longer blocks the next** (`@geoleaf/mcp` 0.5.0), and a lock that a
  full disk left empty no longer holds the folder.
- **`diagnose_boot` reports only the join tables read from the page** (`@geoleaf/mcp` 0.5.0):
  those under `profiles/…` or `/…`.

- **A profile's own images load in the MCP preview and in an exported site** (`@geoleaf/mcp`
  0.5.0): the icon sprite and a raster layer's legend image written `../profiles/<id>/…` were
  asked for one folder too high and answered 404 — in the preview, and in a site deposited under a
  path.
- **A site exported with the `offline` option says what it does without the network**
  (`@geoleaf/mcp` 0.5.0): it ships no service worker, so its page does not reopen offline. Its
  README and the tool's answer said otherwise.

- **Tilted 3D terrain is no longer cut in the distance**: with the map centered near a summit, a
  band of the sky's horizon color crossed the top of the map (works around
  maplibre/maplibre-gl-js#9335). The horizon color behind the map is now painted only once the
  horizon is actually on screen.

- **Printed sheets are true to scale and to the screen** (`@geoleaf-plugins/print` 1.4.7): an A3
  sheet keeps its proportions and its stated scale — on a graphics card with a smaller canvas limit,
  only the resolution drops. Circles, strokes, icons and labels print at their on-screen size, icons
  added at run time included, and raster basemaps are asked for one zoom level finer.
- **The printed legend never covers the credits** (`@geoleaf-plugins/print` 1.4.7): it names its
  layers, draws lines and areas as such, wraps long labels and takes the height it needs from the
  map; entries that do not fit are counted on the sheet. A loaded layer without features is left out.
- **`exportImage` and `exportPDF` print the notes of the measure plugin**
  (`@geoleaf-plugins/print` 1.4.7), at their true latitude; `includeAnnotations: false`, in the call
  or in the profile, leaves them out. Without a `bbox`, a tilted view prints what the screen shows.
- **The print window** (`@geoleaf-plugins/print` 1.4.7) names the exported file after the title as it
  reads, wraps a long title, says so when a sheet cannot be drawn, and gives the focus back to its
  button on Escape. The area instruction and its cancel button stay clear of the bars, the panels and
  the compass; the paper size list is readable in the dark theme under WebKit, and the veil over the
  preview being drawn is dark there too.

- **A CSV file with decimal commas is read right, or refused with a reason**
  (`@geoleaf-plugins/file-import` 1.1.4): "4,9372" was read as 4. The column separator and the
  decimal mark are recognised together, and an ambiguous line is left out and reported. Windows-1252
  and UTF-16 text is decoded. `ConvertResult.issues` gives the warnings as codes.
- **Projected data is refused with what to do about it** (`@geoleaf-plugins/studio` 1.1.6,
  `@geoleaf/mcp` 0.5.0): a file in Lambert-93 gave a profile declared valid that did not start. The
  schema bounds `map.bounds` and `map.center`.
- **Layers added by the MCP server or the studio are ranked by geometry** (`@geoleaf/mcp` 0.5.0,
  `studio` 1.1.6): images, areas, lines, then points, unless `zIndex` is given.
- **The studio** (1.1.6) keeps a style preview in view on a phone, fits its graduated assistant in
  320 px, keeps a typed address through the connection test, adds a WMTS read after a WMS, and keeps
  the data licence file of a served profile it exports.
- **A missing startup file shows a message instead of an endless spinner**: the application loads
  `boot-guard.js`, which depends on neither the library nor `init.js`, in six languages. An
  integrator who maintains a copy of `index.html` and `init.js` takes both changes together.
- **The demo profiles** follow the window of the live earthquake feeds, carry French country names,
  readable dates, corrected legends and drawing order, and complete credits; the Table and Share
  buttons speak six languages.

- **Asking to sync sends right away** (core 3.33.0, `editor` 1.7.7, `offline-ui` 1.8.10): "Sync" and
  "Retry now" walked past a capture still in its retry delay and sent nothing. They now try
  everything once, and a try made this way costs the capture no attempt. The Export tab syncs
  without the editor.
- **The sync banner says what happened** (core 3.33.0): it follows the other tabs, says when the
  server refused a capture, and no longer counts as blocked a capture of a layer without a server.
  `SyncStatus` gains the optional `kept` and `refused`, `PushReport` gains `refused`. Queued captures
  return to the map when the offline engine starts late, and refused browser storage is stated.
- **Drawing close vertices** (`@geoleaf-plugins/editor` 1.7.7): a vertex near the previous one ended
  the line. Undo and redo answer their shortcuts again, and a missing offline store is no longer
  reported as a missing write address.
- **A live layer never goes back to its snapshot** (`realtime-layer` 1.1.0): the fallback
  file no longer overwrites live data nor moves `lastUpdateAt`, an empty answer empties a `replace`
  layer, and a polling outage is said once.
- **KML and GPX exports carry readable names** (`table` 1.2.11), leave internal properties
  out and keep the holes of a KML multipolygon; an empty table says so.
- **Routes across the antimeridian take the short way** (`routing` 1.2.2).
- **Tools stay reachable on a phone held sideways**: the isochrone window and the measure and editor
  menus stay above the top bars. The isochrone window takes the focus and gives it back; numbers
  follow the language of the interface.

- **A remembered profile that is no longer deployed no longer blocks the application** (core
  3.33.0): the default one opens, with a message, and the choice is forgotten. An unreachable
  server forgets nothing.
- **A slow or refused source holds nothing back** (core 3.33.0): a slow layer delays neither the
  startup nor the themes, a refused join table is reported and no class is drawn for data that is
  missing, and a layer that nothing can read is named with its reason.
- **The legend shows what the map draws** (core 3.33.0): colours, symbols, shapes and the titles of
  rule-based styles, readable in the dark theme.
- **The terrain** (core 3.33.0) survives a lost graphics context, and far ground is no longer left
  blank on a tilted view.
- **Lists, clusters and routes** (core 3.33.0): each row of the feature list opens its own card, a
  click on a cluster no longer opens the feature below, and the start and end markers of a route
  follow the filter of their layer.
- **Panels, banners and messages no longer cover each other's commands** (core 3.33.0), the install
  banners of iOS and Android included.
- **Keyboard, touch and enlarged text** (core 3.33.0, `geocoding` 1.3.5): Escape keeps the focus, the skip link reaches
  the map, targets are at least 24 px, the filter works at 200 % text, and a closed mobile panel is
  no longer announced as modal. Numbers follow the language of the interface.
- **`Storage.isAvailable()` answers `false` when the browser refuses storage** (core 3.33.0), and the
  internal `symbolId` property no longer leaves the core. The `CreateElementProps` type, which no
  export used, is gone.

### Security

- **`@geoleaf-plugins/realtime-layer` 1.1.0 embeds `protobufjs` 8.8.1** instead of 8.7.1
  (GHSA-85hq-9rm8-3w8q, low). The library is in the GTFS-RT chunk only, loaded when a layer
  declares that format.

- **Documentation: `escapeHtml` does not escape quotes, and the documents now say so.** The
  security contract and the security module's page listed `"` and `'` among the characters
  `GeoLeaf.Security.escapeHtml` escapes. It escapes `&`, `<` and `>` only — as its own
  documentation in the source always said: its result is safe between two tags, never inside an
  attribute value, where `escapeAttribute` is the function to use. **If you wrote
  `attr="${escapeHtml(x)}"` on the strength of those pages, replace it.** The same pass rewrote
  the map of protections against today's code (paths and function names, no line number), and
  corrected four other sentences: a password is not "overwritten in memory" (the connector drops
  its reference; a JavaScript string cannot be erased), `applyDeferredStyles` never existed, one
  call site of the library passes `httpsOnly` (the joined-table reader), and the integrator guide
  paired `X-Frame-Options: DENY` with `frame-ancestors 'self'`.
- **A profile no longer raises the entity ceiling of an OGC API read** (core 3.33.0):
  `data.ogcApi.maxFeatures` above 10 000 lifted the memory bound of the read, and
  `data.ogcApi.limit` asked for pages of any size. The declared value now lowers the ceiling,
  never raises it — above 10 000 it is read as 10 000, the collection is cut there and said
  incomplete — and a page is never asked larger than the ceiling. A layer that holds more is
  served as vector tiles or through a filtered collection.

- **The core builds its worker under its own Trusted Types policy** (core 3.33.0): `new
Worker(url)` is a Trusted Types sink, and the core handed it a plain string — a host enforcing
  Trusted Types had to keep `createScriptURL` open in its `default` policy. The `geoleaf-core`
  policy now creates the address of the GeoJSON worker, for an `http(s)` address of the page's
  own origin and nothing else; without the policy the plain string is passed as before. The
  engine builds its own worker: a host hands MapLibre a policy through the engine's
  `setTrustedTypesPolicy`.

- **An object passed to the log is redacted like a text** (core 3.33.0): a string and an error
  were redacted on their way to the console, an object was handed over as it was — a basemap
  definition logged at debug level showed its tile address, key included. A plain object or an
  array that carries a secret, at any depth, now reaches the console as a redacted copy; one
  that carries none is handed over untouched. A `Map`, a class instance or an object holding a
  cycle is still handed over as it is.

- **A read that carries declared headers no longer follows a redirection** (core 3.33.0): a
  layer may declare request headers for its source (`data.headers`, `data.ogcApi.headers`) — a
  key, possibly. The browser followed a redirection on its own and replayed those headers at
  the address it was sent to, another origin included. Such a read now refuses any
  redirection, with an error that names the address asked (`RedirectRefusedError`): declare
  the final address. A read that declares no header follows redirections as before.

- **The server recipes of a deliverable send the page's content policy as a header, and say one
  framing rule**: `nginx.conf.example` and `.htaccess` now send `Content-Security-Policy` (the
  page's own policy, then `frame-ancestors 'self'`) on every answer — a worker and the service
  worker take the policy of their own file's answer, so a policy written in the page alone left
  them under none — with a narrowed template to fill in with the hosts of your profiles, and
  `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` and
  `Cross-Origin-Resource-Policy`. `X-Frame-Options` was `DENY` beside `frame-ancestors 'self'`,
  one answer per browser: it is `SAMEORIGIN`, the same site only. The Apache recipe redirects
  plain HTTP to HTTPS (it was commented out while HSTS was set) and serves a precompressed twin
  only where it can also set its `Content-Encoding`. A site exported by `@geoleaf/mcp` 0.5.0
  sends the same headers. An integrator who serves profiles to an application hosted elsewhere
  sets `Cross-Origin-Resource-Policy: cross-origin` on them (§10 of the server notice shipped with the deliverable).

- **`@geoleaf/mcp` 0.5.0 hardens what it reads and writes**: addresses of the local network and
  redirections to it are refused; a profile's files are opened without following a link, written
  beside their place and put there in one rename; a text read from a source, a profile on disk or
  an archive is quoted as data, bounded and cleaned; a key in an address and an active SVG stop an
  export; an export removes only the files an earlier export listed, and never replaces a file it
  did not write. Its manifest names one exact version of the four packages that carry the
  protocol or read third-party bytes (`@modelcontextprotocol/server`, `zod`, `papaparse`,
  `fflate`): an installation by `npx` resolves the versions the package was tested with.
- **The list of write origins covers photos and the print** (core 3.33.0, `editor` 1.7.7,
  `field-renderer` 1.6.0, `print` 1.4.7): `Sync.setWriteOrigins` bounded a layer's write address
  alone. With a list, a photo is no longer uploaded to an `uploadEndpoint` outside it — it stays
  on the device — and the print no longer posts the map's style to a `serverEndpoint` outside
  it. Without a list nothing changes.
- **A KMZ archive opens one entry, within bounds** (`file-import` 1.1.4): only its first `.kml`
  is decompressed, and an entry of more than 5 MB once compressed is refused with a warning.
- **A sprite is cleaned in a time that follows its size** (core 3.33.0): a drawing that opens
  tags without closing them held the page for tens of seconds.
- **`maxBytes` is counted more closely** (`cog` 2.1.1): an image that passed just under the limit
  may now ask for a higher `maxBytes`. The message says so.
- **A key is seen in the path of an address, and by its form** (`@geoleaf/mcp` 0.5.0, `studio`
  1.1.6): the list of parameter names missed `/key/<value>/{z}/{x}/{y}.png` and a key given under a
  name of the service's own. The segment that follows a key's name is now read, and the published
  forms of a provider's keys (JSON Web Token, Mapbox, Google, AWS, ArcGIS) are known wherever they
  stand. The server refuses such an address, the studio warns, and both mask it. A random-looking
  identifier alone is not taken for a key: many open datasets carry one.

- **Two MCP servers on one folder no longer lose each other's writes** (`@geoleaf/mcp` 0.5.0): they
  take turns on a profile through a lock file that stands for the time of a write. A call that
  waits more than 30 seconds answers `busy` and writes nothing.

- **The MCP server removes only the folders it made** (`@geoleaf/mcp` 0.5.0): writing a new
  profile or an export cleared any `<id>.old` and `<id>.next` beside it, a copy kept by hand
  included. Its working folders now bear a name drawn at random, and only those are removed. A
  folder that a stopped write had set aside is put back by the next change, and the answer says
  so (`restored`).
- **More keys and local names are recognised in an address** (`@geoleaf/mcp` 0.5.0, `studio`
  1.1.6, core 3.33.0): `map_key`, `user_key`, `sas`, any name ending in `token`, `signature`,
  `credential` or `apikey`, and the key NASA FIRMS takes in the path. The server refuses them, the
  studio warns, the application's log redacts them. The server also refuses `nip.io`, `sslip.io`,
  `localtest.me`, `.test`, and a local name followed by several dots.
- **The plugin for Claude (0.1.6) creates its `GeoLeaf` folder for its owner alone** (`0700`; a
  folder that already exists keeps its permissions) and refuses to start when a link, or anything
  that is not a folder, stands in its place.

---

## [3.32.0] - 2026-12-23

### Added

- **Five demonstration profiles replace the former showcase**: `reunion` (the default), `guyane`,
  `metropole`, `europe` and `monde`, in that order in the profile switcher. Each crosses open
  public data — joined tables, time series, live layers started on a shipped snapshot, relief,
  clusters, circuits — and lists its sources and licences layer by layer in its own data licence file.
  `profiles/README.md` says what each profile shows and the rules they hold (weight, live layers,
  licences). `tourism` stays deployed as the test bench, out of the list.
- **Proportional circles can follow the zoom** (core 3.32.0): a style's `proportional` block takes
  `radiusByZoom`, two to eight steps `{ "zoom": 6, "maxRadius": 8 }` with increasing zooms. The
  radius of the largest circle is interpolated linearly between steps and held beyond them, in place
  of `maxRadius`, so circles readable on a desktop no longer cover each other on a phone at the
  overall view. The legend draws its circles at the map's zoom and redraws them at the end of every
  zoom. A block without the key draws as before.
- **`profile.json` accepts `listed` and `listOrder`** (core 3.32.0; both optional), read when the deploy step
  harvests the profile switcher's list. `listed: false` keeps a profile deployed and bootable —
  by the stored choice or the `profile` boot option — but out of the list: a test bench, a profile
  being written. `listOrder` places a profile in the list, ascending; profiles without it follow, by
  id, which is the order the list had so far. The active profile must stay listed. The studio
  (1.1.5) and `@geoleaf/mcp` (0.4.0) carry both keys in their profile description.
- **The MCP server finds, filters, pivots and links the data a map asks for** (`@geoleaf/mcp`
  0.4.0). `recommend_sources` searches by words (`query`) and six more themes, and says whether a
  French endpoint covers the overseas departments. `prepare_data` reads the JSON of an API (nested
  objects as dotted columns), JSON-stat and a GTFS, and takes six new steps: `filter`, `extract`,
  `pivot`, `simplify` (contours lighter, neighbours still joined), `clip` and `track` (ordered points
  into lines), plus `skipRows`; it writes FlatGeobuf, which `add_layer` embeds. `inspect_source`
  follows CORS along redirections and names the hop that loses it, reads a server that sends back
  any origin as open, says a 410 means a service that moved, flags a GeoJSON not in WGS 84, and
  reads the header of a GeoTIFF (size, system, extent, COG or not).
- **A layer added by code carries a name** (core 3.32.0): `addGeoJSONLayer` takes a `label` option
  (`GeoLeafLayerOptions.label`), and the adapter gives it back through `getLayerLabel(id)` — an
  optional member of `IMapAdapter`, `null` for a layer added without one. The list of map entities
  titles a group with the label its profile declares, else with this one, else with the layer's
  identifier: a zone a plugin computed or an imported file no longer shows a technical id there.
- **A COG layer declared in a profile takes a colour table** (`cog` 2.0.1): `colorMap`, the same
  256-entry `[r, g, b, a]` table as the `addLayer` option, for a single-band image — a relief, a
  temperature. Each channel is an integer from 0 to 255; a table of another shape fails the
  profile's validation and the layer is refused at load with a `TypeError` that names it. The
  layer schema accepts the key on a `plugin: "cog"` layer only.

### Changed

- **Dependencies brought up to date**: MapLibre GL JS 6.23, `terra-draw` 1.41 with its MapLibre
  adapter 1.5 (`@geoleaf-plugins/editor`), `@turf/*` 7.5.1 (`measure`, `navigation`), `fflate` 0.8.4
  (`file-import`, `studio`, `@geoleaf/mcp`), `@tmcw/togeojson` 7.1.4, `@modelcontextprotocol/server`
  2.6. `@geoleaf-plugins/print` 1.4.6 carries the same code as 1.4.5 with the newer `fflate` inside
  its PDF chunk.

### Fixed

- **A GeoTIFF layer is credited** (`@geoleaf-plugins/cog` 2.1.0). The `data.attribution` and
  `data.licence` of a declared layer never reached the map's credits; `CogLayerOptions` takes
  `attribution` and `licence` for a layer added by code. The credit of any raster source is now
  cleaned before it is set, like every other; the credit of an image goes on its live source,
  the style specification having no place for it.
- **A plugin-drawn layer has one row in the layer panel, in its section** (core 3.32.0). It got a
  second row under a default section, the section being read from a configuration the plugin
  had built; it now comes from the profile's declaration.
- **The legend names its indicator from the first screen** (core 3.32.0). At start-up the
  proportional circles were titled with the raw field name, the field labels arriving only with
  the next theme change; a plugin-drawn layer without styles no longer logs a warning.
- **A drawing aid is not listed among the map's entities** (core 3.32.0). The end points a route
  layer draws appeared as a group named by a raw identifier, full of « unnamed entity ».
- **A label layer waits for its basemap's font** (core 3.32.0). Created before the basemap's
  style arrived, it asked the basemap's glyph server for a fallback font it does not serve: one
  404 per load. A map without any registered basemap keeps the fallback at once.
- **A printed sheet is drawn at the scale it states** (`@geoleaf-plugins/print` 1.4.6). The
  camera of the print was aimed with the 256-pixel tile figure where MapLibre's zoom follows
  512-pixel tiles: the map came out at twice the scale written under it, and the edges of the
  chosen area fell off the sheet. Measured on three PDFs (ratio 1.9 to 2.2). The scale bar of a
  small-scale sheet no longer reads « 10 m » either: the steps now reach 20 000 km and the
  largest that fits is kept. The footer credits what the screen credits — the data layers, not
  the basemap alone — on as many lines as the band holds.
- **The app starts offline right after the profile is downloaded** (core 3.32.0). The start asks
  for the profile's files with a version token the download does not store them under: with the
  network gone the service worker found nothing and the app said the profile had not been
  prepared — unless the page had been reloaded online in between. The worker now answers a
  tokened profile request from the copy kept without the token, when the network fails and only
  then.
- **The modules the core loads on demand are kept for offline use** (core 3.32.0). Class breaks,
  proportional symbols, the join and offline engines are `import()`s no pre-cache list named: a
  theme never opened online drew flat once offline, with nothing said. They now join the list
  the worker fetches when a profile or a zone is prepared.
- **A layer read online is not said to be cached** (`@geoleaf-plugins/offline-ui` 1.8.9). A
  GeoTIFF, a remote tile service or a live feed without a snapshot was ticked « cached » on the
  strength of its configuration file alone. It now reads « Online only ».
- **« Zoom to selection » on a single point stops at street level**
  (`@geoleaf-plugins/table` 1.2.10). A selection with no extent sent the map to the engine's
  maximum zoom, past what any basemap serves.
- **A date without a time is shown as the day it names** (core 3.32.0,
  `@geoleaf-plugins/table` 1.2.10). `2025-01-09` read « 8 Jan 2025 » west of Greenwich, in the
  feature card and in the table. An instant still follows the reader's time zone.
- **Picking a route stop on the map no longer opens the card underneath**
  (`@geoleaf-plugins/routing` 1.2.1).
- **« Edit the existing one » answers on an entity without identifier**
  (`@geoleaf-plugins/editor` 1.7.6). Nothing happened and the pin stayed; the editor now says the
  entity cannot be edited, and removes the pin in every case.
- **A hidden live layer stops querying** (`@geoleaf-plugins/realtime-layer` 1.0.15). The feed of
  a layer switched off by its theme or its switch kept polling; it now pauses, and resumes with
  an immediate request when the layer is shown again.
- **Guidance does not zoom past the basemap** (`@geoleaf-plugins/navigation` 1.2.1). The follow
  zoom is capped at the active basemap's declared maximum: on an image basemap ending at zoom 16
  the screen turned into a blurred tint.
- **The measure unit button says what it shows** (`@geoleaf-plugins/measure` 1.0.19). In
  automatic mode the button reads `~ m` while its accessible name said only "automatic": a voice
  command naming what is on screen could not reach it (WCAG 2.5.3, Label in Name). The name now
  carries the shown text.
- **A capture no longer empties a layer no pull ever reached** (core 3.32.0). On a layer that
  declares `offline.enabled` without being bound to a server, the first unsent capture filled the
  layer's local store, and the store was then served in place of the layer's file: one entity on
  the map, the rest gone at the next load. A store holding unsent work only, with no complete
  pull, now reads as never pulled — the layer loads from its own source and the pending captures
  are put back on it. A store holding entities the server knows stays served, and a layer a
  complete pull left empty still shows empty.
- **A layer's `configFile` stays under the profile's directory** (core 3.32.0), like `Files.*` and
  `bundleFile`: a path that climbs out, is absolute or names another host is not fetched, and is
  reported in the profile load report as a file the server does not have.
- **"Forget this device" also erases the kept elevation profiles**
  (`@geoleaf-plugins/elevation-profile` 1.0.2): the altitudes an offline preparation keeps are
  emptied by `GeoLeaf.Storage.forgetDevice()`, every profile together.
- **A malformed property no longer keeps the sheet of its feature from opening** (core 3.32.0).
  A table, a list of reviews or opening hours whose array held `null` — or a number, or a string
  where an object was expected — made its widget throw, and the popup or the side panel of that
  feature never opened. Such an element is now passed over: a table row renders empty, a review is
  left out, a slot is ignored. And a widget that still throws on a value costs its own field only:
  the field is left out, the rest of the surface is rendered, one warning names the layer and the
  field.
- **Flat `map.bounds` no longer stop a profile from loading** (core 3.32.0). The check that warns
  about a swapped `map.center` read the bounds as two corners without looking: with
  `"bounds": [-5.5, 5.2]` it threw and the profile did not load. Bounds of any other shape than
  `[[latMin, lngMin], [latMax, lngMax]]` now produce a warning that says so.
- **A FlatGeobuf layer a profile declares is a layer like any other** (core 3.32.0,
  `@geoleaf-plugins/flatgeobuf` 1.1.0, which now requires that core). The plugin drew such a layer
  by itself and the layer store never held it: no legend entry, no table, no information panel,
  and no theme could hide it — it stayed on the map from one theme to the next, and a layer of the
  start theme was read twice. The plugin now reads the file and hands its features to the core,
  which loads them as its own. A plugin's layer loader (`plugins.registerLayerLoader`) may answer
  with `{ data }`, a GeoJSON `FeatureCollection`, instead of a layer id; an id still means a layer
  the plugin drew, which the core knows nothing else about — the case of `loadAsLayer`,
  `loadBboxAsLayer` and of a declared `bbox` with `autoRefresh`.
- **A folded legend entry hides all its sections.** A layer whose style both fills its features
  and draws proportional circles has two sections in its entry: folded, the second one stayed on
  screen under the header, and the first one's text ran over its title.
- **An opened legend entry stays open when the legend is redrawn** — a layer shown, a style
  changed, or the end of a zoom that redraws proportional circles: every rebuild folded back the
  entry being read.
- **The values of a proportional legend no longer print over each other.** Two small circles
  have nearly the same top, and their values were written on the same line; each value now
  keeps one line of its own, its leader bending down to it.
- **The « Couches » panel is no longer empty for a configuration without a `ui` block.**
  `ui.showLayerManager` defaults to `true`, and the toolbar showed the layers button; the layer
  manager itself was only mounted when a `ui` block existed, so the button opened an empty panel.
- **A live layer loaded after boot starts its feed** (`realtime-layer` 1.0.15). A layer declaring
  `data.realtime.enabled` was started only if it was loaded at boot: one shown later — a theme
  change, the layer switch — kept its embedded snapshot and never asked its source. It now starts
  when it loads, a feed whose layer left the store stops, and a replayed boot scan no longer opens
  a second source.
- **An entry waiting in the local queue is drawn again on a layer loaded after boot.** The restore
  ran at boot only, on the layers loaded then: a capture made on a layer of another theme stayed
  in the queue and off the map after a reload. Each layer is now restored when it loads.
- **"Download the profile" takes join tables and whole-read FlatGeobuf files.** The CSV of a
  layer's `join` (and of its `recode`) and the `.fgb` a plugin layer names in `data.url` were not
  enumerated, while their layers were listed as cached. A FlatGeobuf layer read by ranges
  (`data.bbox`) is still left out.
- **No tile estimate is shown when the tile cache is off** (`offline-ui` 1.8.9): the zone and
  corridor lines say "Tile cache disabled" in place of a size nothing would download.
- **The horizon fill no longer shows on a flat map.** Under a declared `sky`, the upper half of
  the map container was painted with the horizon colour whatever the view: any place the engine
  drew nothing — a tile missing or still loading, the surroundings of a globe — showed as a flat
  block of that colour. The fill is now painted only while the view is tilted by 45° or more.
- **A legend names its indicator.** A classified section was titled by its method alone
  ("Quantiles, 5 classes") and proportional circles by the raw field name. Both now carry the
  style's `legend.label`, else the label the layer declares for the field in `attributes.fields`.
- **`legendUrl: "auto"` sends `SLD_VERSION`.** A strict WMS 1.3.0 server answered the
  `GetLegendGraphic` request with an XML error, which the browser refuses to load as an image:
  the legend entry stayed empty.
- **The filter panel counts only the layers its active fields concern.** Layers out of every
  active field's `layers` were counted on both sides ("231 of 1 501" for one entity shown).
- **A date in a popup, tooltip or side panel follows the application's language** when the field
  declares no `locale`, instead of the browser's.
- **A long credit starts folded on a phone.** The compact credit now starts folded when expanded
  it would take more than 8 % of the map's height (it was a quarter): four lines and more on an
  ordinary phone. The user's choice still stands once made.
- **The basemap bar no longer covers the synchronisation strip**, and the secondary theme
  selector truncates a long label on the right instead of sliding under the main theme bar.
- **A table column declared `type: "number"` sorts numeric strings as numbers** (`table` 1.2.10),
  and on a narrow screen a header no longer breaks inside a word: the table scrolls sideways.
- **Measure labels use the basemap's font** (`measure` 1.0.19). They asked the basemap's glyph
  server for the engine's default font, which most servers do not have: a 404 per label range.
- **A cloud-optimised GeoTIFF in Web Mercator sits at its extent** (`cog` 2.0.1). Its bounds were
  read in the file's unit and passed as degrees, so the image was stretched over the world;
  `CogInfo.bounds` is now in degrees for EPSG:3857 as well. A file with overviews no longer fails
  on "The image does not have an affine transformation", and a file in another projected system
  is refused by a message naming it instead of being drawn wrong.
- **The elevation profile and the circuit find a line whose feature carries a root `id`**
  (`routing`, `elevation-profile`): such a line was set aside as "not found".
- **The editor says why an entity without an identifier cannot be deleted** (`editor` 1.7.6),
  instead of doing nothing, and a click placing a new point no longer opens the popup of the
  entity underneath.
- **The position-share button answers when its configuration is incomplete**
  (`position-share` 1.2.2): a message on screen, where only the console said so.
- **An isochrone zone carries a name** (`isochrone` 1.0.7), read by the list of map entities in
  place of "Unnamed entity".
- **A route too small to read is brought into view** (`routing` 1.2.1). After a computation the
  map moved only when the route was out of view: a route between two cities on a map showing a
  continent was inside the view and a few pixels long. A route whose extent spans less than 64 px
  on screen is now fitted as well; a route in view and readable still moves nothing.
- **The « Cache » mark of a layer is judged on its data** (`offline-ui` 1.8.9). A layer whose
  configuration alone was stored read "cached" and came back empty off the network; the mark now
  reads the file that holds the layer's entities. A layer with no file of its own — tiles, a
  raster service, a live source — keeps the mark of its configuration.
- **A FlatGeobuf layer read by window says it is not available offline** (`offline-ui` 1.8.9). A
  layer declaring `data.bbox` was offered and ticked in the layer picker, while the preparation
  downloads whole files only: its row is now greyed, unticked and disabled, and reads "Not
  available offline".
- **An entity without an identifier is refused when it is selected** (`editor` 1.7.6). It could
  be selected, dragged and reshaped: the copy stayed over the original, nothing was written and
  nothing said so. The select tool now refuses it at the click, with a notice saying it can be
  neither edited nor deleted.
- **An isochrone zone is named in the list of map entities** (`isochrone` 1.0.7): its group was
  titled by the layer's technical identifier, and now reads "10 min zone".
- **`@geoleaf-plugins/connector` 1.8.0: the suite that keeps a refresh token presented once no
  longer reads the machine's clock.** Its verdicts hang on the age of a trace, and a host whose
  wall clock stepped back in the middle of an exchange (a time sync) saw a case inside the
  declared replay tolerance end its session. The suite now freezes the clock it reads and moves it
  where a case says time passes. This fix changes no code of the plugin; the package ships its
  sources, tests included.

### Security

- **A file or a data host can no longer hold the page or exhaust its memory** (core 3.32.0,
  `@geoleaf-plugins/flatgeobuf` 1.1.0, `cog` 2.1.0, `file-import` 1.1.3, `elevation-profile`
  1.0.2, `studio` 1.1.5).
    - **FlatGeobuf**: a file of a few dozen bytes announcing an index over no feature froze the tab.
      The header is now checked before a byte reaches the library (also in the studio's import),
      `flatgeobuf` moves to 4.8.0, and a read is cut at `maxBytes` (50 MB, new option). A refusal
      is a `FgbRefusedError` whose `code` names the reason.
    - **COG**: a TIFF whose images cite each other exhausted the memory. The chain of images is
      bounded, a block may not declare more than its pixels need, and Deflate, LZW and PackBits
      blocks are decoded into an output of their own size. A refusal is a `CogRefusedError`.
    - **Remote GeoJSON and OGC API pages** are read under a byte ceiling (50 MB an answer,
      `ResponseTooLargeError`). An OGC walk no longer follows a `next` link to another origin
      than its first request — the headers a layer declares went with it —, never asks an address
      twice, and stops after 1000 pages or three empty pages in a row; the result is then
      reported partial.
    - **Imported GPX, KML and TopoJSON**: names, descriptions and extended data leave the
      converters as plain text, links other than `http(s)` are dropped, a GPX of any length
      converts without overflowing the stack, a TopoJSON is bounded in vertices, and warnings
      are capped.
    - **Elevation tiles**: a tile is read under a byte ceiling and the size it announces is read
      from its first bytes, so an image announcing thousands of pixels a side never reaches the
      decoder. An AVIF elevation tile is no longer read.
- **A profile from a third party can no longer insert active content, follow the user unseen,
  or leave its own directory** (core 3.32.0, `@geoleaf-plugins/position-share` 1.3.0, `routing`
  1.2.1, `isochrone` 1.0.7). ⚠️ Five of these change what an integrator sees.
    - **Root keys** ⚠️: a profile — its `profile.json` and its section files — now sets only the
      root keys a profile is made of. Any other root key is ignored and named in a warning. `data`
      (where profiles load from), `debug`, `logging` and `profiles` belong to the host's boot
      configuration: a profile carrying them used to overwrite them.
    - **Profile files**: an entry of `Files`, of `Files.modules`, or `bundleFile` that leaves the
      profile's directory (`..`, plain or percent-encoded, an absolute path, an address, a
      backslash) is not requested, and is reported by `geoleaf:profile:failed` as a file the
      server does not have. At build time, the bundle compiler stops on a named error for a path
      or a link that leads out of the profile's directory. Data paths of a layer are not bounded.
    - **Sprite**: a profile's SVG sprite went into the page after an inert parse that removed
      inline styles only. It now goes through the SVG sanitizer — drawing elements and attributes
      are kept, the rest is dropped — and is read under a 5 MB ceiling.
    - **Palette swatch**: a `swatch` is written to one property, so a value carrying `;` no
      longer sets declarations of its own.
    - **Write address** ⚠️: a `write.endpoint` carrying a query (`?`) or a fragment (`#`) is
      refused — the layer is not writable and nothing is sent. The row filter of a delete or an
      update, glued after a `#`, never left the browser and the request reached the whole
      collection. Filters are now built through `URL`. **New**:
      `GeoLeaf.Sync.setWriteOrigins(origins | null)` lets the host's code list the origins the
      page writes to; without a list every origin is accepted, and the first write leaving the
      page's own origin is said once in the log.
    - **Routing and isochrone** ⚠️: `configure({ query })` without `endpoint` is refused
      (`false`, and a warning). The key was sent to the address the profile names, or to the
      public engine. Give the address in the same call; the host's parameters now go with the
      host's address only.
    - **Position sharing** ⚠️: the address of the `http` transport must start with `https://` and
      carry no credentials, or the emitter does not start. ⚠️ In `auto` mode the « sharing » badge
      is shown whatever the profile says: only the host's code hides it, with the new
      `GeoLeaf.PositionShare.configure({ showBadge: false })`. The identifier is replaced after
      thirty days (`configure({ clientIdLifetimeMs })` sets another duration), and
      `clearClientId()` stops the emitter that was sending under it (reason
      `identifier-cleared`).
- **On a device several people use, what one person leaves no longer stays for the next** (core
  3.32.0, `@geoleaf-plugins/connector` 1.8.0, `table` 1.2.10, `realtime-layer` 1.0.15, `geocoding`
  1.3.4, `routing` 1.2.1, `isochrone` 1.0.7, `position-share` 1.3.0, `measure` 1.0.19). ⚠️ marks what
  an integrator sees change.
    - **Sign-out reaches every tab** ⚠️: under the connector's default contract, a sign-out is
      now told to the other tabs of the application, which drop the token they hold and emit
      `geoleaf:connector:signed-out` too. A renewed token is written only if the device's
      database still holds the one it renews: a renewal in flight during a sign-out made in
      another tab concludes `superseded`, and no longer emits `token-refreshed`.
    - **A capture leaves under the session that made it** ⚠️: the session reader may name who
      holds the session — `subject`, an opaque identifier. A capture is stamped with it, and one
      of a `write.auth: "bearer"` layer stamped for somebody else is not sent: it waits in the
      queue, counted in the new `heldForOwner` of the pass report and of
      `geoleaf:offline:outbox-drained`, and leaves when its own session is open again. The
      connector names the subject in `auth.endpoint` mode — a SHA-256 digest of the identifier
      typed at sign-in, never the identifier — so `GeoLeaf.Connector.getSession()` returns one
      more field, `subject` ⚠️. Nothing is held when nobody can be named.
    - **New — `GeoLeaf.Storage.forgetDevice()`**: erases what GeoLeaf keeps on the device — the
      offline database, the caches except the application shell's, the display choices, the
      log's record — and what each plugin registers with
      `GeoLeaf.Storage.registerForgetStep(id, step)`: the connector ends its session,
      `position-share` stops sharing and erases its identifier, `measure` erases the saved
      measures. It refuses while captures wait to be sent, unless `{ discardUnsent: true }`.
    - **Service worker** ⚠️: the run-time fallback cache no longer keeps an answer of the page's
      own origin asked with that origin's cookies — the default of `fetch` —, and holds 200
      entries at most. A same-origin data route that relied on it as an offline fallback is no
      longer served from it: ask without credentials, or declare the layer for offline use.
    - **Geocoding, routing, isochrone**: every request is sent with `cache: "no-store"`, so what
      the user types, where they are and where they go is not kept by the service worker. Only
      the French address base asked that way before.
    - **Log** ⚠️: a line is redacted when it is written — the console receives `[redacted]` where
      the record did, the boot's own log included. An error carrying a secret reaches the console
      as text, not as an expandable object. Also redacted now: a key in a path segment
      (`/key/<value>/`), parameters ending in `-key` or `_key`, `appid`, and the value of a
      `Cookie` or `Set-Cookie` header. An object passed to the log still reaches the console as
      it is.
    - **Real-time layers** ⚠️: the plugin writes through `GeoLeaf.Log` instead of the console —
      its messages follow the host's log level and enter the record — and a feed's address is
      reduced to its origin and path.
    - **Table exports** ⚠️: in CSV, a cell or a column name starting with `=`, `+`, `-`, `@`, a
      tab or a carriage return is written behind an apostrophe, so a spreadsheet does not run it
      as a formula; a number keeps its sign (`-5`, `+3.2`), a phone number such as `+33 6 12…`
      is prefixed ⚠️. In KML, a `]]>` no longer closes the description. In KML and GPX, a
      position that is not made of numbers is left out ⚠️, and a point without one writes no
      geometry.
- **PapaParse moves to 5.7.2** (core 3.32.0, `@geoleaf-plugins/file-import` 1.1.3, `@geoleaf/mcp`
  0.3.2; all three now ask for `^5.7.1`). 5.6.0 parsed a quoted CSV field in quadratic time, so a
  crafted file could hold the page or the server for long: GHSA-2m3w-6mh6-8j3w, high severity.
  The core and `file-import` bundle the parser, which reads an imported CSV; the MCP server reads
  a third party's CSV with it.

---

## [3.31.2] - 2026-12-21

### Fixed

- **A map whose window gets no animation frame boots whole once it does** (core 3.31.2). A browser
  window covered or left in the background may get no frame while its page says it is visible:
  the map's style, which loads in a frame, could not load, the 10 s wait on it ran out all the
  same, and its layers, a raster layer and a raster basemap were refused for good (« Style is not
  done loading », « Failed to load layer », « Cannot apply basemap »). The wait now gives up in a
  frame only, and reads the style again when it does: a map without frames finishes booting when
  they come back. Seen in the preview of `@geoleaf/mcp`, opened behind the AI client.
- **`diagnose_boot` no longer calls a raster layer empty** (`@geoleaf/mcp` 0.3.1, which depends on
  core 3.31.2). A layer of image tiles holds no feature: its count of 0 read as a layer that
  failed. It is now reported as `image: true`, without a count, and no finding is drawn from it.

---

## [3.31.1] - 2026-12-21

### Added

- **An AI assistant can make a map that answers a click, names itself, labels its features and
  chooses its basemap** (`@geoleaf/mcp` 0.3.0).
    - `set_fields` writes what a click on a feature shows: its title, also its name in the list of
      features, and the facts, each with a label, a unit, a widget and where it shows. Names are
      checked against the data; the buttons `set_circuits` wrote are kept.
    - `set_style` takes `label`: a property written on the map, with a halo by default, and a
      warning when text and halo are under 4.5:1.
    - `set_map` names the map, title printed on the PDF, and takes away or adds the export button.
      Every new map gets that button, which downloads it as a PDF or a JPG image.
    - `set_basemap` declares a tile template, a MapLibre style, a PMTiles archive, a WMS or a WMTS
      service, with its credit. The address must be public `https:`, without a key. The first
      basemap declared replaces the map's own.
    - `add_layer`, `validate_profile` and `diagnose_boot` name a layer whose features show nothing
      on a click (`no-fields`) or have no name (`no-title`).
    - The cartographic rules and an export's README gain an accessibility section. Neither claims
      the map conforms.
    - Fewer turns per map: each turn sends the whole conversation to the model again. The
      server's instructions say to group the calls that do not depend on each other, not to call
      `validate_profile` after a writing tool (it already validates the whole profile), and to call
      `show_profile` once after a group of changes; an answer that needs the preview reloaded says
      so too.

### Fixed

- **A map opened in a background tab no longer boots without its basemap and its layers**
  (core 3.31.1). The engine loads a style given as a document in an animation frame, and a hidden
  tab gets none: the style could not load until the tab was shown. The 10-second wait on the
  style ran out anyway, and the layers added past it were refused ("Style is not done loading"),
  with nothing to retry them. The wait on the style, and the deadline on a basemap switch, now
  count only while the page is visible, and start over in full once it is shown. A map opened
  hidden loads its style and its layers when it is looked at; `ready` may settle before that, or
  wait for it, depending on the profile.
- **The MCP server's diagnosis no longer misses a missing basemap or a hidden tab**
  (`@geoleaf/mcp` 0.3.0). On the preview map, `diagnose_boot` now reports the errors the core
  logged without raising (a layer the engine refused), whether the preview's tab is hidden, and
  the basemap the map holds, with two findings: `tab-hidden` (ask the user to show the tab; no
  capture is asked of a tab that draws nothing) and `no-basemap` (a declared basemap whose style
  draws nothing). `show_profile` no longer leaves a boot that waits for a hidden tab to read as a
  failure.
- **The MCP server reads a data source written in Windows-1252** (`@geoleaf/mcp` 0.3.0). GeoJSON
  is UTF-8, but some open data portals serve files in Windows-1252 without saying so.
  `inspect_source` and `export_profile` refused them as "not a feature collection", while
  `prepare_data` read them with every accent turned into a replacement character. A source whose
  bytes are not UTF-8 is now read as Windows-1252 by all of them; the answer says so
  (`encoding: "windows-1252"`), and the copy an export embeds, or the file `prepare_data` writes,
  is UTF-8, so the map shows the accents right. A layer left linked still reads the source's own
  bytes: the answer asks to embed it.

---

## `@geoleaf-plugins/elevation-profile` 1.0.1 - 2026-12-20

### Changed

- **`@geoleaf-plugins/elevation-profile` 1.0.1 is published with a signed provenance**, like the other
  packages: 1.0.0 was published by hand. Its code is unchanged; the repository address of its
  manifest takes the form npm expects (`git+https://`).

---

## [3.31.0] - 2026-12-20

### Added

- **Hiking routes** (`@geoleaf-plugins/routing` 1.2.0). The travel mode `hike` follows mountain
  paths up to `modules.routing.maxHikingDifficulty` (SAC scale, 3 by default), where `foot` goes
  round them. `modules.routing.modes` lists the modes the itinerary panel lets the user choose
  from; without it, no selector appears and nothing changes. `RouteRequest.profile` accepts
  `"hike"`, and the request carries `maxHikingDifficulty` in that mode: a provider you registered
  receives both.
- **The profile editor and the MCP server know the two keys** (`@geoleaf-plugins/studio` 1.1.4,
  `@geoleaf/mcp` 0.2.0): `modes` and `maxHikingDifficulty` are offered with their defaults.
- **An AI assistant can set the itinerary and the circuits of a map** (`@geoleaf/mcp` 0.2.0).
  `set_itinerary` writes the routing module and the layer its route is drawn in; `set_circuits` turns
  the lines of a layer into circuits, with their three buttons and, if wanted, the elevation tiles
  the profile reads. `recommend_sources` knows two worldwide elevation sources. The preview loads the
  plugins in the order they need each other: a map with guidance did not start there.
- **Follow a circuit — a line of your own layers** (`@geoleaf-plugins/routing` 1.2.0,
  `@geoleaf-plugins/navigation` 1.2.0). An `action` widget with `"actionId": "routing.circuit"`
  starts a guidance along the line: distance left and covered, way back to the nearest point when
  the walker strays, and not a single request. A line cut into pieces, in any order and direction, is
  put back end to end; a gap of more than 50 m or a branch is refused, and the interface says so. `GeoLeaf.Navigation.start()` accepts
  `kind: "circuit"`, and `GeoLeaf.Routing.circuitActionId()` gives the id. See _Circuits_ in the
  README of `routing` for what the data must look like.
- **An action button speaks the language of the interface: `labelKey`** (`@geoleaf/core` 3.31.0).
  The options of an `action` widget take an i18n key, which takes precedence over `label`; `label`
  stays the text shown when no dictionary holds the key. `@geoleaf-plugins/routing` carries
  `routing.action.destination` and `routing.action.circuit` in its six languages.
- **The elevation tiles of a basemap are credited: `terrain.demAttribution` and
  `hillshade.demAttribution`** (`@geoleaf/core` 3.31.0). The map shows the credit while the relief
  or the shading is drawn, beside the basemap's own. Until now a profile had nowhere to write it.
- **`@geoleaf-plugins/elevation-profile` 1.0.0** — a new plugin. An `action` widget with
  `"actionId": "elevation-profile.open"` puts a button on the card of a line; it opens the elevation
  profile at the bottom of the screen, with a cursor — mouse, finger or keyboard — that a point follows
  on the map. The computation stands alone too: `GeoLeaf.ElevationProfile.compute()` takes a line and gives back its elevation profile: evenly spaced points with altitude and slope, climb,
  descent and walking time. A line without altitudes is read in elevation tiles — those declared in
  `modules.elevation-profile.dem`, else those of the active basemap, else a worldwide fallback — and
  the credits to show come with the profile. Preparing the map for offline use keeps the profiles of the
  circuits it stores, and says how many.
- **A hiking circuit in the demonstration profile** (`profiles/tourism`): the path from El Chaltén to
  Laguna de los Tres, in the « Tourisme » theme, with its three buttons — go there, profile, start.

### Changed

- **The data table's panel can be driven from the keyboard** (`@geoleaf-plugins/table` 1.2.9). It is a
  named region that takes the focus when a button opens it and gives it back on closing; Escape inside
  it closes it; its handle is resized with the arrow keys, Page Up, Page Down, Home and End. Closed, it
  is out of the tab order. Its look does not change.
- **`@geoleaf-plugins/editor` 1.7.5 and `@geoleaf-plugins/realtime-layer` 1.0.14 are rebuilt** with no
  change of behaviour: they embed the shared runtime library, which gained the bottom panel.
- **"Go there" on a line leads to its start** (`@geoleaf-plugins/routing` 1.2.0). The destination
  of a `routing.destination` button pressed on a line is the start of that line, named as such,
  where it was the point that had been clicked. Points and surfaces are unchanged.
- **A `metric` value is written in the language of the interface** (`@geoleaf/core` 3.31.0), as a
  `number` already was: "10,6 km" and "2 115 m" in French.
- **A route that stops short is completed with a straight line, in every travel mode**
  (`@geoleaf-plugins/routing` 1.2.0). Where the panel answered "no route between these points", it
  now joins them directly and says so, including by car across water; with more than two stops, the
  legs that have a path keep it. Where a stop lies more than 50 m from the network, the gap is
  drawn too, instead of a warning beyond 500 m. These lines count in the distance, not in the
  duration, and travel in `RouteResult.directSections`. They are published as separate lines
  carrying `direct: true`: **add the style rule of the plugin's README to your route layer to see
  them dashed**, and remove its `casing`; without the rule they are drawn like the rest.

### Fixed

- **The user's position is drawn where it is** (`@geoleaf/core` 3.31.0). The dot stood 11 pixels to
  the right and below of the position, and the draggable centre of the proximity filter 10: the
  anchor point of a marker's icon was added as an offset instead of being placed on the position.
- **On a phone, the card of a feature touches its tip** (`@geoleaf/core` 3.31.0), and under the dark
  theme the « i » of the map's credit can be seen.
- **A toolbar button's tooltip no longer stays over the map after a tap** (`@geoleaf/core` 3.31.0). It
  is for a mouse and for the keyboard; a finger, or a panel handing the focus back on closing, no
  longer shows it.
- **A side panel no longer pushes the map's credit over the "Powered by" line** (`@geoleaf/core`
  3.31.0). That line is now as wide as its words, fully opaque, and no longer drawn in hairlines by a
  browser that has a light face of the font (Safari).
- **On a phone, the controls of a guidance and its opening notice stand above the scale**
  (`@geoleaf-plugins/navigation` 1.2.0): they covered its zoom, or its row of coordinates.
- **An expanded credit no longer covers the scale above a panel at the bottom of the screen, and the
  scale comes back down when the panel closes** (`@geoleaf/core` 3.31.0, and the plugins that own such
  a panel). On a phone it stayed half-way up the map after the data table had closed.
- **A trip longer than the routing engine accepts says so** (`@geoleaf-plugins/routing` 1.2.0), under
  the new reason `out-of-reach`; it was reported as having no route.
- **The side panel of a feature stays open while a panel at the bottom of the screen is used**
  (`@geoleaf/core` 3.31.0): a click in the data table or in the elevation profile closed it.
- **A panel at the bottom of the screen closes when a guidance starts** (`@geoleaf-plugins/table`
  1.2.9): it stood over the controls of the guidance.
- **Two action buttons no longer touch each other in the side panel** (`@geoleaf/core` 3.31.0).
  Consecutive actions share one spaced row there, as they already did in the popup.
- **The map's credits no longer slip under the data table** (`@geoleaf-plugins/table` 1.2.9).
  `--gl-table-panel-height` carried the height asked for; it now carries the height drawn, also after
  the window is resized.
- **OSRM: points without a route between them are no longer reported as a refused request**
  (`@geoleaf-plugins/routing` 1.2.0). The engine answers them with an HTTP 400 the plugin did not
  read.
- **An itinerary edited while its route was being computed no longer receives the late answer**
  (`@geoleaf-plugins/routing` 1.2.0), and can be computed at once.

---

## [3.30.0] - 2026-12-19

### Added

- **The look of the clusters is set in the profile: `style`** (`@geoleaf/core` 3.30.0). The steps —
  from how many points, which colour, which radius —, the outline, the blur and the number are read
  from `modules.cluster.style`, and a layer's `clustering.style` overrides them key by key. Without
  the key, clusters look as they did. A wrong value is left out with a warning in the console, and
  the level below applies. Clustered layers created by a plugin follow the profile's style too.
- **The profile editor and the MCP server know these keys** (`@geoleaf-plugins/studio` 1.1.3,
  `@geoleaf/mcp` 0.1.2). Validation warns when the number is hard to read on a cluster (contrast
  under 4.5:1) and when the steps are out of order. The studio's preview on the map now clusters
  the layer as the draft does, style included.
- **A plugin for Claude: ask for a map, and it is made.** `integrations/claude-plugin` bundles the
  GeoLeaf MCP server with the steps Claude follows to find the data, write the map, check it and show
  it. In Claude Code: `/plugin install geoleaf --marketplace geoleaf/geoleaf-js`. The maps go in the
  `GeoLeaf` folder of your home folder. It needs Node.js 22 or later.

### Fixed

- **The route stays visible behind 3D buildings during guidance** (`@geoleaf-plugins/navigation`
  1.1.1). On a basemap with a relief and extruded buildings, the line stopped right after a turn: the
  buildings standing in front of it hid it. For the length of a session they turn translucent and
  are drawn over the route; when guidance stops, the basemap gets its opacities and its layer order
  back. A basemap switch in the middle of a session is followed. Layers you declare yourself are
  left alone, extruded ones included.
- **The credits no longer cover each other** (`@geoleaf-plugins/routing` 1.1.6,
  `@geoleaf-plugins/navigation` 1.1.1, `@geoleaf/core` 3.30.0). The notice a route owes sat at a
  fixed height and hid the end of a basemap credit of more than one line, and its (i) button on a
  phone. It now stands in the same corner of the map, under the basemap's credit, whatever the
  height of either. The scale clears both, even when the basemap's credit is folded, and so do the
  guidance buttons and the start-of-session notice, which covered a tall credit too. That notice
  also stays above the messages the map shows at the bottom, so its button is never under one.

---

## `@geoleaf/mcp` 0.1.1 · `@geoleaf-plugins/geocoding` 1.3.3 - 2026-12-19

### Changed

- **`@geoleaf/mcp` 0.1.1 can be found by its subject.** The package carries npm keywords and the
  name that the MCP registry checks (`mcpName`), and its README gives the request to paste into an
  assistant and the configuration for Windows, where a client starts the server through `cmd /c`.

### Fixed

- **Address search no longer depends on a decommissioned service** (`@geoleaf-plugins/geocoding`
  1.3.3). The default provider, `addok`, asked `api-adresse.data.gouv.fr`, whose operator announces
  its end; it now asks the same service at its new address, `https://data.geopf.fr/geocodage/search`
  — same parameters, same answers, no key. Nothing changes in a profile. A page whose
  Content-Security-Policy names its hosts must allow `https://data.geopf.fr` in `connect-src`. The
  request is sent with `cache: "no-store"`, so that the service worker does not keep what the user
  typed among the map tiles.

---

## [3.29.1] - 2026-12-19

### Fixed

- **A long map credit no longer crushes the mobile toolbar** (`@geoleaf/core` 3.29.1). Since 3.29.0
  a data layer credits its source, and the corner controls and the toolbar are lifted by the height
  of the expanded credit: on a 320 × 256 px map — a page zoomed to 400 % — four lines of credit
  left the toolbar 2 px high, its buttons out of reach. A compact credit that would take more than
  a quarter of the map's height now starts folded behind its button; on an ordinary phone it still
  starts expanded. Once the user has folded or unfolded it, their choice stands.
- **The list of the map's entities no longer covers the scale when the credit runs on two lines**
  (`@geoleaf/core` 3.29.1): its height now leaves room for the lifted corner controls.
- **The compass is whole during a guidance session on a wide screen** (`@geoleaf/core` 3.29.1). From
  1440 px up, immersive mode hid the right tab strip but kept its place free, so the map's right
  corners stayed 35 px inwards (356 px with a tab open) and "stop guidance" covered half the
  compass.

---

## [3.29.0] - 2026-12-18

### Added

- **`@geoleaf/mcp` 0.1.0 — a Model Context Protocol server for GeoLeaf profiles.** A Node package,
  not a plugin: an AI client (Claude Code, Claude Desktop, a local model through Goose) starts it
  on a folder of profiles, and gets tools to find a public source, prepare its data, add, join and
  style layers, validate and export a profile, and show it on a preview map served on
  `127.0.0.1` — whose features, errors and capture the client reads back. Every write compiles the
  whole profile first and writes nothing invalid; the server reads and writes under its folder
  only, reaches public `https:` addresses only, and runs no command. Under `--http` it requires a
  bearer token. See [its README](https://github.com/geoleaf/geoleaf-js/blob/main/packages/mcp/README.md).
- **A data layer credits its data in the map's attribution** (`@geoleaf/core` 3.29.0). A layer's
  `data` block takes an `attribution` — where the data comes from — and its `licence` is now read:
  while the layer is drawn, the map's attribution shows "credit · licence"
  (`© IGN France — BD TOPO · Licence Ouverte 2.0`), either part alone when the other is missing.
  It holds for every kind of data layer: GeoJSON, vector tiles (PMTiles archives included) and
  raster, whose `data.raster.attribution`, when given, stands for `data.attribution`. Before, only a
  basemap and an image layer could carry a credit, and `data.licence` was accepted by the schema
  and read by nothing. The credit is HTML cleaned like a basemap's: inline formatting and links
  with a safe URL are kept, any other markup becomes text. A profile whose layers already declare a
  `licence` now shows it in the attribution. The studio (`@geoleaf-plugins/studio` 1.1.2) offers
  both keys through its generated form, and its validators accept `data.attribution`.

### Fixed

- **A point that wears a proportional circle no longer draws its own disc under it**
  (`@geoleaf/core` 3.29.0). On a layer of points, the `proportional` circle is the point's symbol;
  the point's disc stayed drawn beneath, and hid every circle smaller than itself — a national
  layer of charging stations read as a mass of discs dotted with the white outlines of sub-pixel
  circles. A point with a positive value now draws its circle alone; a point without one keeps its
  disc. Polygons keep their fill under their circles, and a vector-tile layer, which draws no
  circle, keeps its points.
- **`@geoleaf-plugins/spatial-join` 1.0.1** — two joins that count different points into the same
  contour layer could run at the same time, and the second write undid the first one's fields;
  the runs that write one contour layer now run one after the other. A run still in progress when
  the plugin stops no longer writes or reports into the next application. A `MultiPolygon` with a
  malformed member no longer stops the join: that member is skipped. An aggregate named
  `__proto__`, `constructor` or `prototype` is refused, with its reason, instead of writing a field
  that would not hold its value. An aggregate name must also be an identifier, and no member of
  `Object.prototype` (`toString`, `hasOwnProperty`…).
- **`@geoleaf-plugins/print` 1.4.5 installs without jsPDF.** Its `dist/` already carried jsPDF in
  a lazy chunk, but the manifest still declared it a dependency: installing the plugin pulled
  jsPDF and its own dependencies, `core-js` and its install script among them, for code the plugin
  never loads from `node_modules`. jsPDF is now a build-time dependency only; what the plugin ships
  and prints is unchanged, and its license still travels in `THIRD_PARTY_LICENSES.txt`.
- **`@geoleaf-plugins/studio` 1.1.2 refuses a profile path Windows reads as another name.** A
  segment ending in a dot or a space (`a.json.` is `a.json` there), a colon (a stream of the
  file), `CONIN$`, `CONOUT$` or `CLOCK$` was accepted as a file of the profile.
- **A link kept in a map credit or a popup points only to `http:` or `https:`** (`@geoleaf/core`
  3.29.0). `parseHtmlSafely` kept an `<a href="data:image/svg+xml,…">`, and `renderLink` accepted
  any address `safeUrl` allows an image: opened, an SVG document runs its own script. A relative
  link is still kept; `data:` images stay allowed for `img.src`.
- **`validateUrl` reads a `data:` URL's type at the start of the parsed URL** (`@geoleaf/core`
  3.29.0, `@geoleaf/field-renderer` 1.5.2, embedded by `@geoleaf-plugins/editor` 1.7.4). The protocol was checked on the parsed URL but the
  type on the string received, unanchored and case-sensitive: `DATA:text/html;data:image/png,…`,
  or the same split by a tab, was accepted, and the browser runs it as an HTML document. No sink
  of the core or the plugins used it on a link, but an integrator relying on `validateUrl` before
  an iframe or a link was exposed.

---

## [3.28.1] - 2026-12-14

### Fixed

- **A vector-tile layer declared on a PMTiles archive draws its features.** `data.vectorTiles.tilesUrl`
  was documented as taking a `{z}/{x}/{y}` template or a `.pmtiles` file, but an archive drew
  nothing: an `https://….pmtiles` URL reached the engine as a tile template — the whole file
  fetched, without a range, for every tile, and the layer left empty without any error — and a
  `pmtiles://…` URL was refused before the layer was created. Both forms now read the archive by
  range through the `pmtiles://` protocol the basemaps already used; the source's zoom range and
  bounds come from the archive header, and `minZoom`, `maxNativeZoom`, `scheme` and `bounds` of the
  block no longer apply to it (`minZoom` and `maxZoom` still bound the drawn sub-layers). As
  before, the archive's address must be absolute or root-relative.

### Changed

- **`@geoleaf-plugins/studio` 1.1.2: the profile logic moves into an internal library.** The draft,
  its commands, the settings descriptor, validation, write-out, compilation and export now live in
  `@geoleaf/profile-kit`, a private library the studio bundles from its sources, so that other
  tools writing a profile share the same rules. Nothing changes for the integrator: same entry,
  same forms, same checks, same exported files.

---

## [3.28.0] - 2026-12-14

> ⚠️ **This release requires MapLibre GL JS 6.22**: the core's peer goes from `^6.0.0` to `^6.22.0`. A host that installs `maplibre-gl` itself installs `maplibre-gl@^6.22.0` before updating the core; a host that copies the deployed folder gets the engine with it. See _Changed_ below.

### Added

- **A Trusted Types policy of the core's own, `geoleaf-core`** (`@geoleaf/core` 3.28.0). On a page
  that enforces Trusted Types (`require-trusted-types-for 'script'`), every `DOMParser` parse of the
  core — text stripping, the HTML and SVG sanitisers, the icon sprite, WMTS capabilities, the map
  credit — goes through it, so the page's `default` policy no longer has to accept any string at
  the `DOMParser parseFromString` sink. List the name in the page's `trusted-types` directive;
  without it, the core parses plain strings as before, without throwing or logging. What the policy
  does not cover is listed in the Security guide.
- **`GeoLeaf.Security.parseXml(text, type?)`** (`@geoleaf/core` 3.28.0): parses an XML document
  (`application/xml` or `text/xml`) under that policy. It refuses the HTML and SVG types.
- **A sky and its fog, declared in the profile** (`@geoleaf/core` 3.28.0, MapLibre 6.22). `map.sky`
  is the sky of every basemap; `basemaps.<id>.sky` replaces it on one basemap, and `sky: false`
  draws none there. Seven flat keys — `skyColor`, `horizonColor`, `fogColor`, `fogGroundBlend`,
  `horizonFogBlend`, `skyHorizonBlend`, `atmosphereBlend` —, constant values. A declared sky
  replaces the one the basemap's style carries and is put back after every basemap switch; a
  profile that declares none keeps the style's own, and nothing is written. The studio
  (`@geoleaf-plugins/studio` 1.1.1) offers the keys through its generated form. Over a terrain,
  the engine can leave a band undrawn between the sky and the ground, looking over low, wide
  ground at a strong tilt; while a declared sky stands, the upper half of the map container is
  painted with its horizon color behind the canvas, so that band takes the horizon's color
  instead of the page's.
- **Rounded polygon corners: `style.cornerRadius`** (`@geoleaf/core` 3.28.0, MapLibre 6.22). A
  distance in metres over which each corner of a polygon is rounded, translated into MapLibre's
  `fill-rounded-corner-distance`; `0` or absent keeps sharp corners. Only the fill is rounded:
  the outline keeps square corners, so the rounding shows with a thin outline or `weight: 0`.
  The engine takes one value
  per layer: in a style rule the key is ignored, with a warning, and the default style's value is
  kept. A `paint` or `expressionPaint` entry for the same property still wins — a zoom-driven
  radius goes there. The legend draws the layer's swatches with rounded corners. The studio offers
  the key through its generated form.
- **Labels hidden above a tilt: `label.maxPitch`** (`@geoleaf/core` 3.28.0, MapLibre 6.22). In a
  style's `label` object or a layer's `labels` block, a tilt in degrees (0 to 85) above which the
  layer's labels are hidden; the engine evaluates `["<=", ["pitch"], maxPitch]` at every placement.
  Absent, labels show at every tilt, as before. Not `map.maxPitch`, which caps the camera's tilt.
- **Blending a raster layer with what lies under it: `data.raster.blend`** (`@geoleaf/core` 3.28.0,
  MapLibre 6.22). One of the seventeen modes of MapLibre's `raster-layer-blend` — `multiply`,
  `screen`, `overlay`… —, on every `kind`, one value per layer. On an opaque image, `multiply`
  leaves the data untouched under white and darkens it under grey, where `normal` would cover it.
  ⚠️ On a black, semi-transparent image, whose alpha alone carries the shade, `multiply` renders
  exactly as `normal`. Absent, the image draws over, as before, and nothing is written. The schema accepts the specification's modes only; a profile that is not validated and
  names an unknown mode loses the blending, with a warning, never the image. The studio offers the
  key through its generated form.

### Changed

- **MapLibre GL JS 6.22 is now the minimum engine — the peer goes from `^6.0.0` to `^6.22.0`**
  (`@geoleaf/core` 3.28.0). A host that copies the deployed folder gets the engine with it, in
  `vendor/maplibre-gl/`, and has nothing to do. ⚠️ A host that installs `maplibre-gl` itself, on a
  6.x below 6.22, gets a peer conflict from npm when it updates within `^3`: install
  `maplibre-gl@^6.22.0` first, then update the core. A host that loads both from a CDN pins
  `maplibre-gl@6.22`. The plugins keep their `^6.0.0` range: the core's own peer is the one that
  requires the engine.
- **The engine weighs more on the first page.** From 6.13, MapLibre ships its shared code twice,
  in its entry module and again in its worker: about 151 KB gz more than 6.12 for the engine's
  modules (about 306 → 458 KB gz), so roughly 11 % more on the first page of each deployed
  variant, and as much more in the offline pre-cache. `maplibre-gl-shared.mjs` is now published
  empty and no longer loaded: the deployed folder ships the entry, the worker, the shim and the
  style sheet.
- **A style with a `sky` now gets fog without terrain** (engine 6.22). A third-party basemap
  style that declares a `sky` block shows fog where it showed none; `fog-ground-blend: 1` in that
  block turns it off. None of the basemaps the repository's profiles use declares one.
- **Every CDN recipe loads `maplibre-gl@6.22`** — the core's pages, the README, and the README of
  `@geoleaf-plugins/offline-ui` 1.8.8 (its only change).
- **The map credit is rendered by the core** (`@geoleaf/core` 3.28.0). The engine's attribution
  control handed each credit to `DOMParser` as a string; the map is now created without it, and the
  core's own control takes its place, with the same markup, classes and display rules (expanded at
  load, folded at the first drag at most 640 px wide). Every credit, a remote style's included,
  goes through the core's allowlist.
- **`@geoleaf-plugins/print` 1.4.4, `@geoleaf-plugins/file-import` 1.1.2 and
  `@geoleaf-plugins/studio` 1.1.1 parse through the core**: the printed credit, KML descriptions,
  GPX and KML files, QGIS styles and capabilities documents go through `GeoLeaf.Security.parseXml`
  and `GeoLeaf.Security.stripHtml`, with a fallback for a core that predates them.
- **`@geoleaf-plugins/editor` 1.7.3 and `@geoleaf-plugins/realtime-layer` 1.0.13 are rebuilt**
  with no change of behaviour: they embed the shared runtime library, which gained the two parsing
  accessors above, and their bundles differ from the published ones in export names only.

### Fixed

- **A tile that never answers no longer blocks a basemap switch, nor a layer being added**
  (`@geoleaf/core` 3.28.0). The map engine sets no deadline on a tile request, and the core waited
  for every tile of every source before switching basemaps, adding a raster or vector-tile layer,
  or registering the profile's icons. When a tile server left a request unanswered — seen on the
  IGN vector plan, tilted with relief — the wait never ended: switching back to a raster basemap
  left the map with no basemap at all, while the selector showed the new one. The core now waits
  only for the style's own document, as the engine does before it accepts a source or a layer,
  and gives up after 10 s, with a warning, if that document never arrives.
- **A basemap style that never arrives no longer leaves the switch pending** (`@geoleaf/core`
  3.28.0). The engine sets no deadline on the download of a style document either: when the IGN
  plan's document did not answer, the map kept the previous basemap while `getActiveKey()` named
  the new one, no `geoleaf:basemap:change` was emitted, and choosing that basemap again did
  nothing. After 15 s the switch is given up, with a warning: the download is aborted, the
  previous basemap is the active one again, its relief and sky put back, and choosing the
  basemap again starts a new switch.
- **A feature filtered out keeps no label** (`@geoleaf/core` 3.28.0). When every feature of a
  layer carries a unique id, the filter is drawn on the GPU, through the filters of the layer's
  sub-layers; the label layer was not one of them, and a filtered-out feature kept its label on
  the map. The label layer now follows the layer's filters, composed with its own `label.maxPitch`
  bound. Map adapters get an optional `followLayerFilter(id, subLayerId)`.
- **Cluster counts ask for a font the basemap serves** (`@geoleaf/core` 3.28.0). They asked for
  `Noto Sans Bold` whatever the basemap, a font the IGN plan's glyph server does not serve: every
  count fetched its glyphs in vain. The font is now read from the basemap style's own labels —
  the first bold one, else the first — when the counts are built and again after a basemap switch.
- **On a phone, the primary theme bar keeps one row** (`@geoleaf/core` 3.28.0). Laid out from the
  middle of the map, it was only as wide as the half right of that point: from five themes on a
  375 px screen, it wrapped onto a second row, which covered the offline badge set below the
  first. The bar now takes its own width and scrolls sideways past the room it has. That room
  is what the toolbar down the left edge leaves, to 10 px from the right edge, and the bar is
  centred in it: centred in the whole map, a bar wide enough ran under the toolbar — at 320 px
  the five themes of the demo already did, by 2 px.
- **From 1440 px, the primary theme bar stays clear of the address search**
  (`@geoleaf/core` 3.28.0, `@geoleaf-plugins/geocoding` 1.3.2). The row was laid out for a bar of
  about 484 px: one of five themes (719 px), centred, ran 8 px under the search field at 1440 px.
  The search field declares how far it reaches into the row (`--gl-map-search-reach`), and a
  centred bar keeps that far from both edges, scrolling beyond.
- **`@geoleaf-plugins/studio` 1.1.1: the data inspector's table scrolls in a region the keyboard
  reaches.** On a narrow panel the whole inspector scrolled sideways with nothing focusable in it:
  without a pointer, the columns past the edge could not be reached (WCAG 2.1.1). The table alone
  scrolls now, in a focusable region named after it.

---

## [3.27.0] - 2026-12-12

### Added

- **Raster layers** (`@geoleaf/core` 3.27.0). A layer whose `data` block carries `raster` is an
  image — XYZ tiles, WMS, WMTS, or an image placed by its four corners — drawn **at its rank**
  among the data layers, no longer only under them as a basemap. It has its row in the layer
  manager, with an opacity slider (a native range, read as a percentage by a screen reader);
  themes show and hide it; the legend shows the image of `legendUrl`, or on a WMS source asks
  `GetLegendGraphic` with `"auto"`, and an image that fails removes its own item only; a basemap
  switch keeps it in place; a tiled source that declares `offline` gets its tiles prepared within
  `offlineBounds`, under the exact address the map requests. The block is closed per `kind` in the
  layer schema, which refuses `offline` on an `image`, `"auto"` outside WMS, and next to `raster`
  every block that acts on features. `GeoLeaf.Layers.create` takes the same block; its `image`
  source also takes a `geoleaf-<name>://` address a plugin registered with the engine. New
  capability `raster-layer`, in the full preset.
- **`@geoleaf-plugins/cog` 2.0.0 — breaking for a host that paints the image itself.** On the map the core drives, with a core that holds raster
  layers, a decoded GeoTIFF becomes a layer of the map through `GeoLeaf.Layers.create`: ranked by
  the new `zIndex` option, listed under the new `label` option. ⚠️ Its engine ids are then the
  core's (`gl-src-<id>`, `gl-<id>-raster`), no longer `handle.id`: a host that set paint
  properties on `handle.id` uses `handle.update()` instead. On any other map, or with an older
  core, the image is added on top of the map as before. A profile may declare a COG layer:
  `"plugin": "cog"` with `data.url`, its `label` and `zIndex`.
- **`@geoleaf-plugins/studio` 1.1.0 keeps a layer's image.** A `.svg` or `.png` beside a layer's
  configuration — a raster layer's legend — is opened, kept byte for byte and written back; it
  was set aside as not part of a profile.
- **`@geoleaf-plugins/studio` 1.1.0 makes a raster layer.** A layer's Data tab gets an « Image »
  family: XYZ or TMS tiles, a WMS or WMTS service — read first by the same GetCapabilities reader
  as the basemap assistant, to pick its layer, format and grid —, or an image placed by its north,
  south, west and east bounds. Turning a layer into an image takes off, in one step undo takes
  back, every block the layer schema refuses beside `data.raster`, the layer's style files and the
  `style` of its theme entries, and says what went. The Config tab of an image shows the settings
  its kind accepts — the parameter descriptor now says, per key, the kinds that accept it, derived
  from the schema —, the kind read-only and no key that acts on features. The « all layers » tab
  lists the layers as the map draws them, topmost first: by `zIndex`, with their nature and their
  themes, and says when two layers share a rank. A profile whose layer declares `data.raster` now
  opens with that source shown.
- **`@geoleaf-plugins/spatial-join` 1.0.0** — a new plugin. It counts the points of one layer that
  fall in each polygon of another, or sums or averages one of their fields, and writes the result on
  the polygons: a style by classes reads it like any field. Declared in the profile
  (`modules.spatial-join.joins`), computed in a `blob:` worker — on the main thread, a slice at a
  time, when the page's Content-Security-Policy refuses it —, and again after any write of either
  layer. Its report is `GeoLeaf.SpatialJoin.getReport(id)` and the event
  `geoleaf:spatial-join:report`, typed in the core's event map, as is the `GeoLeaf.SpatialJoin`
  namespace (`@geoleaf/core` 3.27.0).
- **`GeoLeaf.Layers.restyle(layerId)`** (`@geoleaf/core` 3.27.0). A graduated style (`classes`)
  and proportional symbols (`proportional`) are computed when the style is applied, and stay put
  while the map is read. A host or a plugin that wrote a layer's features with values its style
  reads now asks for the computation again: the style is resolved from its document as declared
  — never from the drawn copy, whose proportional scale carries the old maximum —, on the
  features the layer holds, applied like a style switch, and the legend follows. Resolves to
  `true` once drawn, `false` without touching anything for an unknown layer, a style that computes
  nothing, or a call a later one overtook.
- **Proportional symbols** (`@geoleaf/core` 3.27.0). A style document's new `proportional`
  block draws one circle per feature whose AREA is proportional to a numeric field — the radius
  is `maxRadius × √(value / maxValue)` — over the layer:
  `{ "field": "population", "maxRadius": 30 }`. A polygon's circle stands on a point inside it
  (its pole of inaccessibility, never the centre of its box, which falls outside a concave
  shape); a point's circle stands on the point; lines and vector-tile layers draw none, and the
  console says so. `maxValue` defaults to the largest value loaded when the style is applied;
  declared, the scale stays the same whatever the data. The smaller circles are drawn over the
  larger ones, a feature without a positive value draws none, and the circles follow the
  layer's visibility, filters, zoom range and every write of its data. The block combines with
  `classes` or `styleRules` — a rate in classes and a count in circles — and needs no
  capability. The legend gets a section of nested circles, drawn on the layer's scale, whose
  values a screen reader reads. The console advice on classes drawn on a `kind: "count"` field
  now names the block. New dependency: `polylabel` (ISC), loaded only by a map that draws
  proportional symbols.
- **Codes of another vintage join through a correspondence table** (`@geoleaf/core` 3.27.0). A
  layer's `join` block takes a new `recode` block — a second table, read like `join.table`
  (`url`, `format`, `delimiter`, `itemsPath`, `limits`), whose rows rewrite a code of the `from`
  column into the code of the `to` column, after the key normalization, on one side: the
  features' keys (`"apply": "feature"`, the default) or the table's (`"table"`). Exact matches
  only; a row whose two codes are equal rewrites nothing, and a source with two different
  targets (a split), a target that is itself rewritten (a chain, a cycle) are refused and
  listed, never applied. After a merge, on the feature side each former outline receives the
  merged territory's row — a count included —, on the table side the former rows meet as
  duplicates, refused. The join report gets a `recode` block (`status`, `cause`, `rowsRead`,
  `recoded`, `notInTable`, `refused`, `sharedRows`); a correspondence table that cannot be read
  rewrites no key, the join goes on, and the console warns. A layer read from the offline store
  keeps both tables with its features. No nomenclature is known to the library: the table is the
  integrator's.
- **`@geoleaf-plugins/studio` 1.1.0 imports a QGIS style.** On a layer's « all styles » tab, a
  `.qml` — dropped, or kept with an opened profile beside the layer — becomes a new style of the
  layer, in one step undo takes back; a style the layer already has is never replaced, the import
  takes the next free name. Single symbol, categorized and graduated renderers are converted
  (categories to `==` rules, ranges to `between` rules — never a `classes` block, a QGIS range
  being fixed), with simple fills, lines and markers, the hatched brushes, casings, simple labels
  and scale ranges. The style is checked against the profile's style schema before anything is
  written, and what was not carried over is listed: other renderers, expressions, non-simple
  symbol layers, data-driven properties, offsets, marker shapes other than the circle, map
  units, label fonts.

### Changed

- **Plugins listen to the toolbar through one shared helper** — `@geoleaf-plugins/editor` 1.7.2,
  `geocoding` 1.3.1, `isochrone` 1.0.6, `measure` 1.0.18, `offline-ui` 1.8.7, `position-share`
  1.2.1, `print` 1.4.3, `routing` 1.1.5, `studio` 1.1.0 and `table` 1.2.8. Each plugin with a
  toolbar slot carried its own copy of the `geoleaf:toolbar:action` listener; they now use the
  one held by the internal `@geoleaf/host-runtime`, bundled into each plugin. Same filter on the
  slot's action, same effect, subscription at load as before. Nothing changes in any plugin's
  API, nor in the event the core emits. A plugin scaffolded from the template gets the helper.

### Fixed

- **A style change re-pushes the layer's native zoom range.** Applying a theme or switching a
  layer's style to a style whose `scaleConfig` declares another scale window left the engine's
  `minzoom`/`maxzoom` where the previous style had put them: the range was only recomputed when
  the map moved at least 2° in latitude. A style that widened the window stayed invisible at the
  zoom it should have appeared at. The range of the restyled layer is now recomputed at once, at
  the map's current latitude; a style with no `scaleConfig` clears it. The other layers are left
  as they are.

---

## [3.26.2] - 2026-12-10

### Fixed

- **`GeoLeaf.Layers.setData`, `mergeFeatures` and `addFeature` keep a layer's joined fields.**
  The attribute join ran on the loader's paths only (load, re-read from the offline store, OGC
  refresh): features written through the API reached the map without their joined fields, and a
  style by classes on one of them drew every feature with its default rule. The table read at the
  layer's load is now reused, and the features reach the map joined, in one write; when the table
  is not read yet, they are written at once, then again once joined. `setData` publishes the
  layer's join report again; `mergeFeatures` and `addFeature` leave it as it was. The three
  members stay synchronous. `patchFeature` and `GeoJSONCore.updateLayerData` still do not join.

---

## `@geoleaf-plugins/connector` 1.7.2 - 2026-12-10

Published without a core release: `@geoleaf/core` stays at 3.26.1.

### Fixed

- **`@geoleaf-plugins/connector` 1.7.2: on a touch screen, the sign-in buttons no longer keep the
  hover tint.** A touch leaves `:hover` on the element touched last: after a wrong second-factor
  code, « Validate » stayed in the hover colour on a phone, as if it were still pressed. Every
  hover rule of the sign-in window and of the credential button now applies only to devices that
  hover (`@media (hover: hover)`); keyboard focus rings are unchanged.

---

## [3.26.1] - 2026-12-10

### Added

- **`@geoleaf-plugins/studio` 1.0.0 edits every parameter of the profile, the core files and the
  module files.** One form per file, generated from a settings descriptor built at build time from
  the configuration inventory, the profile schemas, the capabilities' `configSchema` and the
  plugins' defaults tables. Each key has a switch: on, it is written; off, it is not, and the field
  shows the default the code applies. A key set to its default is not written, a key switched off
  leaves no empty object behind, and a key the studio does not know is kept: a file opened and
  saved without a gesture is the file that was opened. Lists of objects and keyed maps are
  repeatable groups; anything else structured is edited as JSON, sanitized. Search, « modified
  only », and the advanced and deprecated keys hidden until asked for; each key says whether it
  applies live or on reload. The draft is kept in the browser and offered back at the next
  opening; replacing a draft in hand asks first. Needs `@geoleaf/core` 3.26.1 or later.
- **The studio creates layers and styles them, with a preview on the map.** A layer is added with
  its name, its default style, its registry entry and its place in the chosen themes; its data is
  an imported file or a remote source. Its style is edited by form or by the categorized and
  graduated assistants, several styles per layer, and shown on the host map through the core's
  own restyling.
- **The studio opens, validates and takes a profile out.** « Open… » reads a zip archive —
  bounded in entries, declared and real sizes and compression ratio, only the files of a
  profile's structure kept, every other file set aside and listed — or a profile the application
  serves. « Validate » judges each file against the profile schemas (compiled at build time, the
  same code as `validate:profiles`, loaded on first use), each plugin file against its declared
  parameters, references, addresses, identifiers and weight; each finding leads to its field.
  « Download the zip » writes the profile with its bundle compiled by the deploy script's own code
  and named by its content: dropped under `profiles/`, it boots the application as it is.
  « Publish to the server » writes it file by file to the folder the application reads it from,
  same origin only and with no credential of its own, in an order that leaves a whole profile
  served whatever request fails; the server contract is in the studio's README.

### Fixed

- **The profile schema requires the extent the map starts on.** `profile.schema.json` now requires
  `map`, with `bounds`, or `center` with `zoom`: the core has always refused to create a map
  without one, while the schema accepted such a profile, so `validate:profiles` and any validator
  compiled from the schema passed a profile that could not boot. A profile that boots today is
  unchanged; the generated `GeoLeafProfile` type now has `map` required.
- **`GeoLeaf.Security.sanitizeSvgContent()` no longer makes the page's CSP report a violation.**
  Chromium checks every `style` attribute against `style-src` while parsing, even in a document
  never rendered, so each SVG drawn by an editor — every sprite the studio opened — wrote
  « Applying inline style violates… » to the console and sent a report where the page declares one.
  No `style` attribute reaches the parser any more, and none is kept: its declarations that SVG
  also reads as presentation attributes (`fill`, `stroke`, `opacity`, `display`…) are written back
  as those attributes, over an attribute of the same name; the others, and any value that fetches,
  are dropped. A drawing keeps its colours and gradients; a sanitized SVG no longer carries a
  `style` attribute.
- **`@geoleaf-plugins/table` 1.2.7 reads a column named by its bare attribute.** A column's
  `field`, like the sort's, was read only as a path from the feature: a column declared `"nom"` —
  the way the core's attribute blocks name a field — showed « — » on every row of a valid profile.
  A field is now tried as written, then under `properties`, as `searchFields` already was; a
  column declared `"properties.nom"` reads as before. With the drawer open, the left toolbar now
  keeps the kernel's 80 px over it: at 12 px its last buttons covered the scale and the credits,
  lifted above the drawer too.
- **Escape closes the dialog on top only.** A confirmation or a file dialog opened over another
  GeoLeaf window — the studio's, an editor form — closed both with one Escape: every focus trap
  listened to the whole page. Only the trap activated last answers a key now, the one under it
  answering again once the other is gone, across plugin bundles too. Rebuilt with it:
  `@geoleaf/field-renderer` 1.5.1, `@geoleaf-plugins/connector` 1.7.1, `editor` 1.7.1, `measure`
  1.0.17, `offline-ui` 1.8.6, `print` 1.4.2 and `realtime-layer` 1.0.12.

---

## [3.26.0] - 2026-12-09

### Added

- **`geoleaf:position-share:status` is typed in the event map (3.26.0).** `{ state, reason?,
status?, code?, lastSentAt }`: the position-share emitter's state — `idle`, `waiting`, `sending`,
  `hidden`, `stopped` and why —, at each change and at each sample the server accepted.
  `geoleaf:position-share:refused` may carry a status other than `403`.
- **`@geoleaf-plugins/position-share` 1.2.0 — for a host that shows the sharing state itself.**
  `refusalCodePath` reads the refusal code inside a nested body (`"error.code"`), under the same
  bounds, before the first-level `code` and `error`. `stopOnRefusalStatus` lists the statuses
  `stopOnRefusal` applies to (`[403]` by default; a `422` can be added). `positionSource: "watch"`
  reads the position from a `navigator.geolocation` watch of the plugin's own, started and stopped
  with the emission: the geolocation control is not clicked and the map is not centred, and a
  refused permission stops the emitter (`stopped`, reason `permission-denied`).
  `sendClientId: false` now also means no identifier is minted or kept in the browser — the
  canonical payload's `clientId` becomes optional for a transport of your own. `showBadge` and
  `showMessages` turn off the badge and the plugin's notifications, independently of the button
  (`showButton`). `GeoLeaf.PositionShare.getStatus()` returns the state and the time of the last
  accepted sample. Every default is unchanged.
- **`GeoLeaf.GeoJSON.setLayerStyle` and `GeoLeaf.GeoJSON.removeLayer` are typed and documented
  (3.26.0).** Both were mounted and untyped: the global namespace now declares them, with their
  contract — `setLayerStyle` takes a flat style (paint keys at the root, `styleRules` alongside),
  not a style document, and does not resolve a `classes` block. Runtime behaviour is unchanged.

---

## [3.25.0] - 2026-12-09

### Added

- **A layer can join a table without geometry onto its features (3.25.0).** A `join` block in a
  layer definition names a CSV or JSON table (`https:` or same-origin), the key column on each
  side, the rows to keep (`where`) and the fields to add, typed `number` or `string`. Keys are
  compared as text after an explicit, literal normalization (`join.keys`: prefixes, left padding,
  case, one-element arrays, sentinel values); a key carried by several kept rows is refused, never
  guessed. Size limits are enforced on the declared length AND on the stream; the request carries
  no credentials. The block is closed in the profile schema: a misspelt key is a schema error.
  The join runs in a capability loaded on demand: a profile without `join` pays nothing at boot.
- **Every join says what it joined (3.25.0).** A report — status `complete`, `partial`, `empty`
  or `table-unavailable` with its cause, counts on both sides, refused duplicates, cells that
  could not be converted, replaced properties — is emitted as `geoleaf:join:report`, logged
  (warn level unless complete) and kept per layer for `GeoLeaf.Join.getReport(layerId)`. It
  cannot be switched off: a join that loses territories silently draws a credible, wrong map.
- **`papaparse` is a dependency of the core (3.25.0)**, imported by the join's table reader only,
  inside its lazy chunk.
- **A style can declare classes instead of rules (3.25.0).** A `classes` block in a style document
  — `field`, `method` (`quantile`, `jenks` for natural breaks, `equal`), `count` (2 to 9),
  `colors` (a ramp, interpolated), optional `noDataColor` and `decimals` — is computed on the
  layer's loaded features and drawn as ordinary `styleRules`: a « no data » rule first (a range
  test on a missing value would fail the MapLibre expression), then one inclusive range per class.
  Fewer distinct values than classes gives one class per value, said in the console. The bounds
  are fixed at load: a refresh does not move them. Any numeric field qualifies, joined or not;
  the computation lives in its own lazy chunk, loaded by the first style that declares classes.
  The legend shows the method in the section title (« Quantiles, 5 classes »), one entry per
  class with bounds formatted in the active language, and « No data » last.
- **`GeoLeaf.Join.classify(values, { method, count })` (3.25.0)** returns the bounds a `classes`
  block would compute, for a tool that proposes bounds before a style is written. Asynchronous:
  it loads the classes chunk, never the join engine.
- **Classes on a doubtful field are flagged (3.25.0).** Classes on a joined field declared
  `kind: "count"` — a raw count, where a large territory looks important because it is large —,
  or on a joined field that declares no `kind`, are logged and added to the layer's join report as
  `representationWarning`; the report is emitted again. Never blocking, never shown to the end
  user.
- **A field can say it is empty (3.25.0).** `display.emptyText` on an attribute field renders that
  text, in the popup, side panel and tooltip, when the value is missing — MapLibre drops `null`
  properties, so a joined field without a row used to vanish from the card. Without it, an empty
  field is still left out: no shipped profile changes.
- **A joined layer's table follows its offline regime (3.25.0).** Pulling a layer that declares a
  `join` keeps the table's text on the device (`preferences` store, no schema change), after the
  same limits and column checks as a network read; a layer read from the offline store
  (`offline.enabled`) reads that table first, so its joined fields come from the same snapshot as
  its features, off the network included. The kept text is checked against the limits again on
  every read. A failed pull keeps the previous table.
- **A field can show its label beside its value (3.25.0).** `display.presentation.label: true`
  on an attribute field prints its label above the value in the popup and the side panel, and as
  « label : value » in the tooltip, empty text included. A bare measure (« 16,8 ») said neither
  what it measured nor its unit. Opt-in: no existing popup changes.

### Fixed

- **`@geoleaf-plugins/table` 1.2.6 — empty cells sort last in both directions.** `null`,
  a missing value and a blank string are none, not the largest value: a descending sort opened on
  a block of « — » rows, frequent on a joined field (a feature without a table row). The header
  of a `number` column is right-aligned, like its cells.
- **A single class reads « 1 classe » (3.25.0)**, in the legend title of a graduated style and in
  its console line, and a style's console lines are written once per resolution: replayed at the
  first load and again when the theme applied it, every warning read twice.
- **The filter panel counts the shown layers only (3.25.0).** A layer hidden by the user or the
  theme is still filtered — it reappears filtered — but its features no longer enter « N of M
  features match »: a France theme announced 188 of 278, counting a hidden world layer.
  `filterFeatures` returns `shownTotal` and `shownVisible` beside its three counts, unchanged.
- **A number in the popup, the side panel and the tooltip is written in the active language
  (3.25.0)** — « 16,8 » on a French page, as the legend and the table write it; a string value is
  left as declared.
- **A range filter no longer keeps a feature without a value (3.25.0).** `null`, a missing
  property and a blank string are refused before the numeric conversion: `Number(null)` is 0, so
  such a feature passed every range that contained 0. Native and joined fields alike.
- **`join` on a plugin or vector-tile layer is refused (3.25.0).** Those layers hold no features
  the join can enrich: the profile schema now refuses the combination, and the loader says so in
  the console for a definition that reaches it unvalidated, where it used to ignore the block
  without a word.
- **The legend no longer stays empty in a profile without a taxonomy (3.25.0).** With the
  taxonomy capability embedded (the full bundle) and no `modules.taxonomy` block in the profile,
  the legend read the missing block during its initialisation, threw, and drew no layer at all.
  An absent block now reads as an empty one.

---

## [3.24.0] - 2026-12-09

### Added

- **The profile schema names `modules.studio` (3.24.0).** The branch read by
  `@geoleaf-plugins/studio`, the in-app profile editor: open, like every plugin branch, and
  documented by the plugin's README. A profile that configures the studio no longer meets a block
  the schema does not name.
- **`GeoLeaf.Studio` is declared on the global namespace (3.24.0).** Typed by the plugin for
  whoever installs it, `unknown` otherwise, as for every plugin namespace.
- **`@geoleaf/field-renderer` 1.5.0 — a `color` field.** The value is the colour as the profile
  writes it — `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`, `hsl()`/`hsla()` or a colour
  name —, kept as typed: a transparency or a name is never rewritten. A native picker beside the
  text follows any hex value and writes `#rrggbb`. Anything else is refused with
  `form.error.color`, in the six languages.
- **`geoleaf:position-share:refused` is typed in the event map (3.24.0).** `{ status, code }`:
  the position-share emitter stopped on a refusal its profile names.
- **`@geoleaf-plugins/position-share` 1.1.0 — the payload a server expects, and when to stop.**
  `longitudeField: "lon"` sends the longitude under that name (never both), `sendClientId: false`
  leaves the client id out; both shape the built-in transports' wire, and a transport of your own
  still receives the canonical payload. `resendAfterMs` resends a still position, stamped with the
  time of sending, once that long has passed without a move — for a server that forgets a position
  after a few minutes. `stopOnRefusal` lists refusal codes: a `403` whose body declares one (its
  `code` or `error`) stops the emitter, tells the user, and emits `geoleaf:position-share:refused`;
  no new attempt follows until someone starts it again. Every default is unchanged but one, below.
- **`@geoleaf-plugins/editor` 1.7.0 embeds `@geoleaf/field-renderer` 1.5.0.** A layer field declared
  `type: "color"` gets the colour field; it fell back to a plain text field until now.
- **A line is clicked beside its stroke, through a hit band (3.24.0).** MapLibre calls a layer's
  listener only where a feature is DRAWN: a line 3 px wide opened at 1 px from its axis and missed
  at 2 px — on a touch screen, almost always. Each line of an interactive layer now gets a
  transparent sub-layer under it (`gl-<id>-hit`), `2 × tolerance` pixels wide, bound to the same
  listener: one gesture still emits one `geoleaf:feature:click`, reporting the line's feature, and
  the cursor changes over the band. What is drawn above — another layer's point, a polygon —
  keeps the click it touches. Lines only: a polygon is clicked through its fill, and a band on its
  outline would widen it outwards. The tolerance is read from the layer's
  `interaction.lineHitTolerance`, else the profile's `ui.lineHitTolerance`, else 6 px; `0` or
  `false` draws no band, and the layer behaves as before. A non-interactive layer
  (`interactiveShape: false`, or vector tiles with `interactive: false`) gets none, and neither do
  the layers a capability draws for itself. `IMapAdapter.queryRenderedEntities` leaves the band
  out, as it leaves out a casing. The editor's picker queries every rendered sub-layer, the band
  included.

### Changed

- **`@geoleaf-plugins/position-share` 1.1.0 sends nothing while the page is hidden.** A tab in the
  background or a locked phone kept sharing until now; the page that comes back sends at once. No
  setting: a position shared while nobody sees the page that shares it is not one the user is
  watching. Stopping also forgets the last position sent: a restart sends the position of its own
  moment.

### Fixed

- **`@geoleaf-plugins/realtime-layer` 1.0.11 — its test suite no longer fails a green run under
  load.** The eviction test let the stale-feature announcement, loaded on first use, outlive the
  file; on a busy machine Vitest loaded its dictionaries after the environment was torn down and
  failed the run with every test passing. The test now waits for that import. No change to the
  published code.
- **A map that could not be built no longer starts what depends on it (3.24.0).** When
  `new maplibregl.Map` threw — or the profile declared no extent —, the boot failed and said so,
  but every module after the map still ran: the profile's layers were loaded, then loaded again by
  the default theme, each data file requested twice for a map that did not exist, and the
  geolocation and map-access capabilities threw « map is not ready ». The modules that depend on
  the map are now skipped — no data request at all —; the others still start, and the failure
  screen is unchanged. `geoleaf:boot:failed` is dispatched once, as before.
- **`GeoLeaf.mount(el)` accepts a container created by another window (3.24.0).** A page editor
  prepares the blocks it drops in its own document — often an iframe — then inserts them in the
  page; such an element keeps the prototype of the window that created it, and `mount()` refused it
  (« `el` must be the map container »), while MapLibre mounts it. An element is now recognised
  whichever window created it (`nodeType === 1` and a `tagName`, MapLibre's rule), at `mount()`
  and down to the engine, which receives it as given instead of looking its id up again. An
  element LEFT in another document is refused with its own message (« `el` belongs to another
  document — insert it into this page before mounting it »): the shell stays bound to the
  library's window — panels and toolbar looked up through its `document`, fullscreen, keyboard and
  outside-click listeners on it — so such a mount would be half a mount. `mount(42)`, `mount({})`
  and a text node are refused as before.
- **A near-world `map.bounds` under `map.positionFixed` boots again (3.24.0).** The navigation
  limit is `map.bounds` widened by `map.boundsMargin`, then clamped to ±180° of longitude: a profile
  covering most of the world — `[[-55, -170], [75, 175]]`, or `[[-50, -120], [70, 120]]` with the
  default margin — reached exactly `[-180, 180]`, a box MapLibre 6 refuses by throwing in its
  constructor. The map was never created, the boot failed, and every layer of the start theme was
  requested twice (once by the profile loader, once by the theme) without being drawn. A limit
  spanning a full turn of longitude now reaches the engine narrowed by 1e-6° — every longitude
  still reachable, the latitudes still bounding the navigation.

## `@geoleaf-plugins/connector` 1.7.0 - 2026-12-08

Published without a core release: `@geoleaf/core` stays at 3.23.1.

### Added

- **`@geoleaf-plugins/connector` 1.7.0 — a sign-in in two steps (`auth.secondFactor`).** Under
  `contract: "pair"`, a server that requires a second factor refuses the first call with a `403`, a
  refusal code saying so and an opaque challenge in the body; the connector now asks for the code
  instead of ending the sign-in, and posts `{ challenge, code }` (member names configurable) to the
  same endpoint, which answers the usual pair. The login window shows a numeric code field
  (`autocomplete="one-time-code"`), a button to send it and « Start over », back to the password. A
  wrong code (`invalidCodeRefusal`) keeps the challenge; an expired one (`expiredRefusal`, any other
  `401`/`400`, or its `expires_in` run out on the device) goes back to the password with a message.
  The password is sent once and never kept; neither it, the challenge nor the code reaches an event,
  a message or the console — a refusal of the second step reaches `login-failed` with its `status`
  and `code`, without `problem`. The session opened in two steps renews like any other. Without the
  setting nothing changes; with it, a `403` of that code that carries no challenge fails as before.
  Six languages.
- **`GeoLeaf.Connector.signIn(login, password)` and `confirmSecondFactor(challenge, code)`.** The
  same sign-in without the window, for a host that keeps its own screen: `signIn()` resolves
  `{ status: "signed-in" }` or `{ status: "second-factor", challenge, expiresIn? }`;
  `confirmSecondFactor()` stores the session. A success emits `authenticated`; a refusal rejects
  the call with an `AuthError` carrying the server's `code`, and is not announced as `login-failed`.

## `@geoleaf-plugins/offline-ui` 1.8.5 - 2026-12-07

Published without a core release: `@geoleaf/core` stays at 3.23.1.

### Fixed

- **`@geoleaf-plugins/offline-ui` 1.8.5 — the preparation window says what is chosen and what is
  left to do, in the user's language.** The zone buttons had no chosen state: what stayed lit was
  the hover or the focus of the last click, and a zone taken from the current view could read as
  the route corridor. The button of the saved zone is now marked (`aria-pressed`), and the corridor
  button never is: it estimates, the download reads the saved zone. « Stop » stayed for three
  seconds over a finished download; it now leaves when the gesture ends, and comes back with the
  next one. The zone line, its estimate and the progress sizes go through the plugin's catalogue
  and the active language's units: « Zone : … · z14 » and « ~860 ko » in French, where the window
  wrote « Zone: … · z14–14 » and « ~860,00 KB ».

## `@geoleaf-plugins/offline-ui` 1.8.4 - 2026-12-07

Published without a core release: `@geoleaf/core` stays at 3.23.1.

### Fixed

- **`@geoleaf-plugins/offline-ui` 1.8.4 — a profile with no layer to prepare downloads without a
  question.** Since 1.8.1 such a profile saves an empty layer list, and every download, in the full
  window as in the field one, asked « No layer is selected… Download anyway? » about a choice
  nobody had. The question is now asked only when the profile offers at least one layer to prepare
  and none is kept; its wording is unchanged.

## [3.23.1] - 2026-12-07

### Fixed

- **Offline sync: the retry delay climbs on a mute network too (3.23.1).** A network error does not
  spend the replay budget (unchanged), but the delay was computed on that unspent budget and stayed
  at 30 s for as long as the server stayed silent. It now climbs 30 s → 2 min → 8 min, counted per
  entry for the session; any other outcome resets it, and a re-edited or requeued entry starts
  again at 30 s.
- **Cluster counts stay above every circle whatever the order layers are added in (3.23.1).** A
  top-ranked layer anchored on the POI sentinel, hence above the counts already lifted there: added
  after a lower-ranked clustered layer, its circles covered that layer's count. It now anchors under
  the lowest count in the style.
- **`@geoleaf-plugins/routing` 1.1.4: a second feature opened as destination replaces the first.**
  With a destination already opened from a feature, « itinéraire » on another feature inserted it
  before the first one, and the route ran from the place the user asked to go to. The new
  destination now replaces the pinned one; stops typed by the user are kept.
- **`@geoleaf-plugins/routing` 1.1.4: a recompute that answers after the itinerary changed is
  dropped.** During guidance, a recompute still in flight when the user edited the stops (or the
  panel was rebuilt) drew a route from the old position over the edited list, and kept it for
  the next « Start guidance ».
- **`@geoleaf-plugins/routing` 1.1.4: the « already on screen » check reads the route line, not
  only its stops.** Stops in view with the line bulging under the side panel or the mobile sheet
  left the map still; every line vertex is now projected against the uncovered area.
- **`@geoleaf-plugins/position-share` 1.0.6: the « sharing my position » badge comes down when
  nothing leaves.** Raised with the first fix, it stayed up after the GPS was switched off from the
  core's control while the loop emitted nothing; it now follows each cycle, and is no longer raised
  at start before a fix exists (which said « sharing » then « stopped » in a row).

## [3.23.0] - 2026-12-06

### Added

- **Keyboard access to the map — the `map-access` capability, active by default**
  (`@geoleaf/core` 3.23.0). A toolbar action "Map entities" opens a named list of the entities drawn
  in the view, grouped by layer and searchable; Enter opens an entity's info surface as a click
  would, and closing it gives the focus back to the entry; a cluster zooms until it splits.
  `GeoLeaf.MapAccess.pickPoint`, `pickExtent` and `startPointSession` designate positions with the
  keyboard — crosshair, arrows (Shift for large steps), `+`/`-`, typed coordinates or an address —
  and a compass appears whenever the view is turned or tilted, to put north up and the view flat.
  Turn it off with `modules.map-access.enabled: false`.
- **`MapAccess.openFeature` takes `{ feature }`** (`@geoleaf/core` 3.23.0): the entity itself,
  used when the layer holds none under the identifier given — a layer knows an entity by
  `feature.id` or `properties.id` only. The table passes it, so a row identified by another
  property, or by its rank, opens too.
- **`FeatureInfo.openPopup` and `openSidePanel` take `{ returnFocusTo }`** (`@geoleaf/core` 3.23.0):
  the element the focus returns to when the surface closes.
- **`Filter.proximity.pickWithKeyboard()`** (`@geoleaf/core` 3.23.0): the proximity bar offers
  "Designate with the keyboard" next to the click and the GPS.
- **`IMapAdapter` gains six optional members** (`@geoleaf/core` 3.23.0): `queryRenderedEntities`,
  `getClusterExpansionZoom`, `getBearing`, `getPitch`, `resetNorthPitch`, `panBy`; `MapEvent` gains
  `idle`, `rotate` and `pitch`.
- **`GeoLeafMarkerOptions.pitchAlignment`** (`@geoleaf/core` 3.23.0). `"map"` lays a marker flat on a
  tilted map, foreshortened with it; `"viewport"` keeps it facing the screen. Decided at creation,
  like `rotationAlignment`. The guidance's position marker uses it.
- **Two theme tokens, `--gl-color-border-field` and `--gl-color-state-indicator`**
  (`@geoleaf/core` 3.23.0). The first is the border of a text-entry control, at 3:1 or more on
  every surface of every theme and palette (WCAG 1.4.11); the soft and strong borders stay
  decoration. The second is the contour of a state — pressed, selected, on, current — and of a
  field hovered or filled; it follows `--gl-color-accent-text`. A theme or palette that redeclares
  `--gl-color-accent-text` on its own block should redeclare
  `--gl-color-state-indicator: var(--gl-color-accent-text)` beside it: a `var()` resolves on the
  element that declares it. Plugins read both with the former token as fallback.

### Changed

- **The profile selector shows each profile by its name alone** (`@geoleaf/core` 3.23.0). The
  profile's `icon` was prefixed to its option, and an option holds text only: a screen reader
  spelled the emoji out before every name, and nothing could hide it there. `icon` is still
  harvested into `data.availableProfiles`.

- **Every interface word follows the map's language, and the map says which one it speaks**
  (`@geoleaf/core` 3.23.0, `@geoleaf-plugins/print` 1.4.1, `measure` 1.0.16, `offline-ui` 1.8.3,
  `@geoleaf/field-renderer` 1.4.7). The map's container now carries `lang`, whatever
  `ui.syncDocumentLang` says: embedded in a host page that keeps its own `<html lang>`, it was the
  only element that could tell a screen reader the map's language, and nothing did. Words that were
  written in one language are read from the dictionaries, in the six languages: the coordinates
  readout (`coordinates.display`, « Lat : …, Long : … » in French), the name of the filter toggle
  `#gl-filter-toggle` (`aria.filter_panel.toggle`, which replaces the page's own label), print's « OK »
  (« Aceptar » in Spanish, as its hint already said), measure's scroll arrows, offline-ui's zoom range
  and its download sizes (« Mo » in French, no longer « MB »), and the form's opening hours — days,
  « Closed », « Copy to all days » — now in the form's catalogue, so a host's labels override them
  like any other. offline-ui formats its dates in the map's language rather than the page's. A
  read-only star rating is an image named in words (« 3,5 sur 5 »), no longer a bare « 3.5/5 ».

- **The application page has a skip link, a level-one heading and the profile's title**
  (`apps/geoleaf-app`). The first Tab offers « Skip to map »; the page's `<h1>`, hidden visually,
  names the main landmark; `<title>` reads the profile's title followed by « — GeoLeaf ». The core ships the two
  classes they use, `.gl-skip-link` and `.gl-sr-only`, for any host page.

- **`MapAccess.openFeature` brings an entity outside the view into it** (`@geoleaf/core` 3.23.0):
  the map is centred on the entity, at the same zoom and without animation, before its surface
  opens. A table row naming an entity off screen opened a popup out of sight, and the keyboard's
  focus went with it. An entity the map's limits (`maxBounds`) keep out of view opens in the side
  panel instead, the view left where it was. An entity in view but too close to an edge for its
  popup to fit is centred too: at 320 px, one 49 px from the left edge opened a popup that began
  off the map, its title cut. Once closed, the side panel is no longer painted: slid
  aside only, a strip of it stayed drawn over the right-hand tool strip.

- **The table is an alternative to the map, on the keyboard and to a screen reader**
  (`@geoleaf-plugins/table` 1.2.5). Activating a row (Enter, or a double-click) now opens the
  feature's info surface through `GeoLeaf.MapAccess.openFeature`, the focus coming back to the row
  (the Enter that activates is consumed: it pressed the side panel's close button as it opened);
  `geoleaf:table:rowActivated` is still emitted. Sort headers are buttons with `aria-sort`, the
  table has a caption (the layer's name), row checkboxes and the search field are named, the Export
  menus open, move and close on the keyboard, and the virtual window states `aria-rowcount` and
  `aria-rowindex`. Tabbing down a long table keeps the focus: the virtual window, rebuilt on each
  scroll, destroyed the focused row, and Tab started again at the first row about every ten rows. An integrator who opened a surface of their own on `rowActivated` should drop that
  listener, or the surface opens twice.

- **Printing works from the keyboard** (`@geoleaf-plugins/print` 1.4.1). When the `map-access`
  capability is there, the area selector offers a "choose the area with the keyboard" button,
  focused when it opens: the current view first, or two corners designated with the keyboard. The
  preview is a modal dialog — named by its heading, focus kept inside, Escape closes, the focus
  coming back to the control that started the flow — whose close button is named in the active
  language, whose page elements are grouped under a legend, and whose preview image says which
  page it shows. "Redefine the extent" is a button. The `#gl-print-modal` id now belongs to the
  dialog's overlay. The print is centred on what the screen shows in the middle of the chosen area:
  on a pitched map, the middle of the area's degrees lies toward the horizon, and "the current view"
  printed a region far north of the one on screen.

- **The sign-in window reads right to a screen reader, and a `"pair"` session warns before it
  ends** (`@geoleaf-plugins/connector` 1.6.2). The fields a refusal concerns are marked invalid and
  described by the error line, which is an alert and nothing else; a `429` countdown is announced
  when it starts and when it ends instead of at every second; the form mounted in the host gives
  the focus back when it leaves. The credential button is named in the active language and says
  whether a session is open. Five minutes before a `"pair"` session's refresh token expires, a
  dialog says when it ends and offers to extend it by signing in again.
- **The offline window reads right to a screen reader** (`@geoleaf-plugins/offline-ui` 1.8.3).
  "Import" and "Export" are tabs — selected one stated, arrows to move between them — over the panel
  they switch; the window opens on its first control instead of its close button. Each collapsible
  section says whether it is open and what it opens; the download bar is a progress bar with its
  value; a cache cell says its state in words, not by a glyph; the sync status is announced without
  its button. The stopped bar and a failed status take the theme's danger colour.
- **The form's fields work from the keyboard and read right** (`@geoleaf/field-renderer` 1.4.7,
  embedded by `@geoleaf-plugins/editor` 1.6.8). A required field says so to a screen reader
  (`aria-required`, and the word "required" in its label). A rating is a group of real radios —
  arrows to move, each named "3 out of 5" in the active language — no longer rebuilt at each click
  and hover. A gallery adds photos with a real button and moves them with "back" and "forward"
  buttons, the focus following the photo. The hours are a group under their legend, with ids of
  their own and times named in the active language, each "closed" box named with its day; "copy to
  all days" keeps the focus. A tag's
  cross names the tag, in the active language, and gives the focus back to the input. Pointer
  targets reach 24 px.
- **The address search reads right to a screen reader** (`@geoleaf-plugins/geocoding` 1.3.0,
  `@geoleaf/core` 3.23.0). The input is an ARIA 1.2 combobox: it controls its list, whose id is its
  own and which is named like the input, and names the option the arrows reached
  (`aria-activedescendant`). The first Escape closes
  the list, the next one clears. The number of results is said; one search landmark instead of
  two; the icons of the clear and submit buttons are hidden from assistive technology, in the
  core's search pill too.

- **An error toast stays until it is closed** (WCAG 2.2.1; `@geoleaf/core` 3.23.0). Errors used to
  fade after 5 s. Any other toast stops its clock while hovered or focused, and starts it again
  from zero once left. A `duration` or `persistent: false` passed to the call, or
  `durations.error` given to `Notifications.init()`, keeps an error temporary — the integrator's
  choice, which shortens the reader's time. A persistent error no longer evicts a temporary toast
  to get through: it waits for a slot of its own budget (`maxPersistent`).
- **The share dialog's QR code is one named image, and the copy outcome is announced**
  (`@geoleaf/core` 3.23.0). The code sat in an `aria-live` container, which read its markup or
  nothing; « Copied » changed the button's text only.
- **The profile selector switches on « Apply », no longer on choice** (WCAG 3.2.2;
  `@geoleaf/core` 3.23.0). Choosing in the list only selects; an « Apply » button beside it reloads
  onto the selected profile, and stays inactive (`aria-disabled`) while the active profile is
  selected. A keyboard user browsing a closed list with the arrows used to leave the app on the
  first press. Scripts that drove the `<select>` by `change` must now click
  `.gl-profile-switcher__apply`.
- **MapLibre's own labels follow the page's language** (`@geoleaf/core` 3.23.0): the map's
  accessible name — with the profile's title —, the popup's close button, the attribution toggle
  and the engine's controls, from `maplibre.*` keys in the six dictionaries. They were English.
- **Tooltips can be hovered and dismissed** (WCAG 1.4.13; `@geoleaf/core` 3.23.0,
  `@geoleaf-plugins/editor` 1.6.8, `@geoleaf-plugins/measure` 1.0.16): Escape hides the info
  tooltip, the toolbar's and the tool menus' without moving the pointer or the focus, and the pointer
  can move onto a tooltip without it vanishing. The info tooltip now takes pointer events while
  shown. A focused entry of the entity list shows its entity's tooltip too.
- **`@geoleaf-plugins/routing` reads typed coordinates with the core's parser** (1.1.3), bundled
  from the core subpath above; its accepted forms are unchanged.
- **Status messages reach screen readers through two persistent live regions**
  (`@geoleaf/core` 3.23.0). The boot creates `#gl-live-polite` and `#gl-live-assertive`, empty and
  visually hidden, before anything is said; a toast is said there (assertive for an error) and is no
  longer a `role="alert"` region of its own — inserted already filled, it was often not read at all.
  A host that styled or queried `.gl-toast[role="alert"]` should drop the attribute from its selector.
- **Every GeoLeaf control shows its keyboard focus with a real outline**, also in forced-colours
  mode, and GeoLeaf's transitions collapse under `prefers-reduced-motion` (`@geoleaf/core` 3.23.0 and
  every plugin that wrote `outline: none` on a focus). The floor is in the lowest cascade layer
  (`gl.reset`): an integrator's focus rule, in `gl.overrides` or unlayered, still wins.
- **A state is drawn with a contour, not only a tint** (WCAG 1.4.1, 1.4.11; `@geoleaf/core`
  3.23.0, `@geoleaf-plugins/editor` 1.6.8, `geocoding` 1.3.0, `isochrone` 1.0.5, `measure` 1.0.16).
  An active toolbar button, a layer or label toggle that is on, the active theme of the primary
  bar, a selected feature or search result, a pressed isochrone pick: each carries an inset
  contour in `--gl-color-state-indicator`. The light theme's pale accent left them at 1.15 to
  1.97:1 against the surface. In forced-colours mode, where fills and shadows are repainted, the
  core draws a state with an inset outline in the system's selection colour, keeps a colour swatch
  in its own colour, paints a status dot and a progress fill in system colours, keeps the knob of a
  layer toggle visible (text colour off, selection colour on) and draws the compass needle in
  system colours.
- **Field borders reach 3:1** (`@geoleaf/core` 3.23.0, `@geoleaf/field-renderer` 1.4.7,
  `@geoleaf-plugins/offline-ui` 1.8.3, `print` 1.4.1, `routing` 1.1.3, `table` 1.2.5): text inputs
  and selects read `--gl-color-border-field` (1.17 to 1.59:1 before).
- **Placeholders reach 4.5:1** (`@geoleaf/core` 3.23.0, `@geoleaf-plugins/geocoding` 1.3.0): no more
  `opacity` on them, and a GeoLeaf field with no placeholder rule of its own takes the muted text
  colour at full opacity rather than the browser's light grey. The blue and green palettes' muted
  text goes from `#64748b` to `#56657a`: it read 3.98:1 on the blue palette's tinted surface.
- **offline-ui's danger buttons, errors and cache status read the core's status tokens**
  (`@geoleaf-plugins/offline-ui` 1.8.3): `--gl-color-danger`, `-danger-contrast`, `-danger-alpha`
  and `--gl-color-success`, with the core's values as fallback. White on the former `#ef4444`
  read 3.76:1.
- **Reduced motion reaches GeoLeaf's ids, controls and their content** (`@geoleaf/core` 3.23.0,
  `@geoleaf-plugins/table` 1.2.5): the floor now stops what moves inside a GeoLeaf element (a
  gallery image, a control's icon, a table row), the `gl-` ids (loader, recentre button) and the
  MapLibre control corners and map container that GeoLeaf shifts when a panel opens. The host's own
  page is left alone.
- **The edit and measure menus are toolbars the keyboard can use** (`@geoleaf-plugins/editor` 1.6.8,
  `@geoleaf-plugins/measure` 1.0.16). Opening one moves the focus to its first tool; the arrows,
  Home and End walk the tools; Escape closes it and gives the focus back to the button that opened
  it; the handle moves the menu with the arrow keys.

### Fixed

- **The info popup is readable in the dark theme** (`@geoleaf/core` 3.23.0). Its tint was laid on
  nothing, so the engine's background showed through and four of its texts fell under 4.5:1; it now
  sits on the theme's opaque surface. "See more" no longer reads its chevrons.
- **The side panel has a title and a name** (`@geoleaf/core` 3.23.0). A field list without a title
  gets the layer's `titleField` first, when the entity has a value for it, and the panel is named
  after that title ("Details panel" otherwise).
- **The popup stays within a short map** (`@geoleaf/core` 3.23.0). It is bounded to half the map's
  height and scrolls beyond; at 320 × 256 (a 400 % zoom) its address, badge and "See more" fell
  under the map's lower edge, out of reach.
- **The editor's tools arm when basemap tiles fail** (`@geoleaf-plugins/editor` 1.6.8). A tool
  picked while tiles were loading waited for the map's next `idle`; when those tiles then failed —
  offline, or refused by the tile server — the map settled without painting again, no `idle` came,
  and the tool never armed. The wait now ends as soon as the map is loaded, failed tiles included.
- **The print preview is composed when basemap tiles fail** (`@geoleaf-plugins/print` 1.4.1). A
  failed tile is reported without the map painting again, and `idle` only follows a render: when the
  last tiles of a composition failed, it waited for its timeout and the preview never came. A repaint
  is now asked for, and the composition settles on the `idle` that ends it.
- **Gallery photos name their entity** (`@geoleaf/core` 3.23.0): `Image 1 of 2 — <title>`, on the
  main image, the thumbnails and the viewer. A layer without a `titleField` keeps the position.
- **A destroy from an `app:ready` listener leaves no error behind** (`@geoleaf/core` 3.23.0). The
  keyboard access to the map kept watching the view's orientation of a destroyed map: its teardown
  stopped on the engine's refusal, and the check still to run read the map, uncaught.
- **The map points to its description** (`@geoleaf/core` 3.23.0). A visually hidden text next to
  the map's canvas, referenced by its `aria-describedby`, says the entity list describes it and
  which button opens it.
- **`MapAccess.openFeature` returns `false` on a layer the map does not hold** (`@geoleaf/core`
  3.23.0). It returned `true` while opening a popup the map could not show.
- **No focused control is entirely hidden** (`@geoleaf/core` 3.23.0, `@geoleaf-plugins/table`
  1.2.5, `@geoleaf-plugins/navigation` 1.1.0, `@geoleaf-plugins/print` 1.4.1). On the desktop the
  entity list no longer covers the fullscreen button, the address field and the scale; with the
  table open, the scale, the credits and the focused row stay in view; the compass is clear of
  "Stop guidance"; the toolbar's fading scroll arrows are out of the Tab order. From 769 to 1024 px
  the print extent instruction sits below both theme rows; from 769 to 1439 px the proximity bar
  starts after the top-left address search instead of under it (`@geoleaf-plugins/geocoding`
  1.3.0).
- **The theme bar no longer runs under the address search** (`@geoleaf/core` 3.23.0,
  `@geoleaf-plugins/geocoding` 1.3.0, `@geoleaf-plugins/print` 1.4.1). From 769 to 1439 px the
  two shared the top row: the search covered the start of the bar, and a focused theme was
  entirely hidden at 900 px and below. The search now declares the row it holds
  (`--gl-map-search-band`); the theme bar, and the print extent instruction under it, start
  below that row. The open entity list declares its column (`--gl-map-left-column`), and the
  theme bars centre in what is left of the map; narrower than that room (less a margin that
  keeps the compass of a turned map clear), the primary bar scrolls sideways instead of running
  over the list, and a theme taking the focus is scrolled whole into view. Up to 1079 px (1024 before) the secondary bar sits
  under the primary one: from 1025 to 1055 px the two overlapped.
- **The popup's title no longer skips a heading level** (`@geoleaf/core` 3.23.0). It was an `h3`
  right under the page's `h1`; it is an `h2`, like the side panel's.
- **Every field has a visible label** (`@geoleaf/core` 3.23.0, `@geoleaf-plugins/table` 1.2.5,
  `@geoleaf-plugins/print` 1.4.1, `@geoleaf-plugins/routing` 1.1.3, `@geoleaf-plugins/geocoding`
  1.3.0, `@geoleaf-plugins/offline-ui` 1.8.3). A field named by `aria-label` alone now carries a
  `title` too, or is labelled by the text next to it.
- **Decorative icons and emojis are no longer read** (`@geoleaf/core` 3.23.0,
  `@geoleaf-plugins/offline-ui` 1.8.3, `@geoleaf-plugins/print` 1.4.1,
  `@geoleaf/field-renderer` 1.4.7). SVGs inside a named control are hidden from assistive
  technologies, and the offline window's pictograms sit in hidden spans; its sync warning is in
  words.
- **The generated markup validates** (`@geoleaf-plugins/geocoding` 1.3.0,
  `@geoleaf-plugins/connector` 1.6.2, `@geoleaf-plugins/print` 1.4.1, `@geoleaf/field-renderer`
  1.4.7). The address field is a `type="text"` combobox; the account links get their `target` with
  their `href`; the print preview enters with its first picture; an empty choice reads
  "— No choice —".
- **The address search comes first in the Tab order** (`@geoleaf-plugins/geocoding` 1.3.0). It was
  mounted last inside the map, after the scale and the credits; it now enters the map's host after
  its heading, before the theme bars and the map, where it is drawn.

- **The open proximity bar no longer covers the theme bar between 769 and 1439 px**
  (`@geoleaf/core` 3.23.0). Below 1440 px the bar is one row at the top centre of the map, where
  the theme bars sit; only the phone layout moved them down, so on a tablet it lay over the
  primary themes. Both theme bars now move down while it is open, at any width below 1440 px.
- **The layer manager's basemap list shows the basemap that is on** (`@geoleaf/core` 3.23.0). The
  first basemap is applied once the style has loaded, without the public event: the list, drawn
  before, kept showing its first option while another basemap was on.
- **Closing a surface or a toast keeps the keyboard where it was** (`@geoleaf/core` 3.23.0). A side
  panel opened through `FeatureInfo.openSidePanel` names no trigger: closing it now gives the focus
  to the map rather than to the page. Closing a toast with its button moves the focus to the next
  toast shown, else back to where it came from.
- **Folded legend sections are no longer read** (`@geoleaf/core` 3.23.0). Folded, a section's body
  was only clipped: a screen reader still read the entries of a section it was told was closed.
- **A theme button is named by its label at every width** (`@geoleaf/core` 3.23.0). On a phone,
  where the label is hidden, the name came from the description, which two themes may share.
- **The gallery's main image is named by its position only** (`@geoleaf/core` 3.23.0): the
  magnifier drawn over it is no longer part of its name.
- **The offline badge moves down with the sync strip** (`@geoleaf/core` 3.23.0). It was the one
  surface anchored to the top that ignored the strip's height: on a phone, where the strip takes
  two rows, the badge sat partly under it and the theme bar lay over the badge.
- **A toolbar tooltip no longer stays on after the focus has moved on** (`@geoleaf/core` 3.23.0).
  Tabbing quickly through the toolbar could leave the tooltip of a button already left on screen:
  it was lit one frame after the focus arrived, even when the focus had gone by then.
- **A button pressed while its work runs keeps the focus** (`@geoleaf/core` 3.23.0,
  `@geoleaf-plugins/connector` 1.6.2, `@geoleaf-plugins/editor` 1.6.8). Signing in, saving a form, or
  turning on a layer loaded on demand disabled the focused button, and the keyboard focus fell to the
  top of the page — out of the dialog, for a modal. The button is now `aria-busy` and
  `aria-disabled`, and swallows a second press. A modal's focus trap also holds when its focused
  control is disabled under it.
- **Every dialog has an accessible name** (`@geoleaf-plugins/editor` 1.6.8 and every plugin using the
  shared confirmation). A screen reader announced "dialog" and nothing else. Escape on the editor's
  conflict prompt now settles it (nothing is written) instead of leaving the save waiting for ever.
- **Every surface stays inside a short or narrow window** (WCAG 1.4.10, 1.4.4, 1.4.12;
  `@geoleaf/core` 3.23.0, `@geoleaf-plugins/editor` 1.6.8, `measure` 1.0.16, `connector` 1.6.2,
  `print` 1.4.1, `table` 1.2.5, `@geoleaf/field-renderer` 1.4.7). Measured at 320 × 256 CSS px — a
  1280 px screen zoomed to 400 % — and at 200 % zoom: the language and palette lists opened above
  the screen; the edit and measure menus, the measure recap and the sign-in window ran below it,
  out of reach; the table panel, at 40 % of the window, hid its own toolbar; the print dialog cut
  its last export button; the form title ended in an ellipsis nothing completed. The lists are now
  placed and bounded inside the window, the menus and the sign-in window scroll, the table panel
  keeps room for its toolbar, the print footer wraps and the form title wraps.
- **A profile can live on another server than the application** (`@geoleaf/core` 3.23.0,
  `@geoleaf-plugins/flatgeobuf` 1.0.7, `@geoleaf-plugins/offline-ui` 1.8.3). `data.profilesBasePath`
  set to an absolute URL already pointed the profile there, but the path broke on the way. A base written
  with its trailing slash asked `…/geoleaf//<profile>/…`, a 404 on an object store: the slash is now
  ignored everywhere, plugins included. A layer whose `data.file` is an absolute URL (an open-data
  link) was glued under the profile folder: it is now fetched where it points. A layer shown by a
  theme after the boot could resolve elsewhere than at the boot — blind to `../` and to absolute
  URLs, and taking the tile template of a layer whose vector tiles are disarmed for its GeoJSON: it
  now follows the boot loader's rule. The legacy `themes.json` was asked under a hard-coded
  `profiles/`: it follows the configured base. On the deploy side, an absolute base in the source
  configuration is kept, and neither the switcher list nor the cache token is derived from the
  local profiles; the server contract written next to each deliverable gains a §10 on what the remote server must answer
  (HTTPS, CORS, `application/json`, cache).
- **`boot({ beforeBoot })` called right after `unmount()`, without awaiting it, runs the gate again**
  (`@geoleaf/core` 3.23.0). The boot waited for the unmount, which forgot the gate on its way out:
  the application opened without asking the host. The gate is now handed over when the boot really
  starts, and runs before the map is built, as on a first boot.
- **A refused `boot()` no longer replaces the living application's `beforeBoot` and
  `onPerformanceMetrics`.** A second `boot()` while an application is mounted is refused, as before;
  it used to swap the two callbacks first, and the next boot of the page ran the refused call's.
- **An unmount empties the themes cache.** A second `mount()` read the themes of the first one, even
  when the profile served others since.
- **`Config.clearThemesCache()` holds against a load in flight.** A `themes.json` request started
  before the call wrote its result into the cache once it arrived: the next read got the cleared
  themes, without asking again. Now only the load still awaited writes the cache.
- **A profile declaring invalid `themes` emits no request.** The loader fell back to the legacy
  `themes.json`, against the contract that declared themes are never fetched; it now rejects with
  the validation error.
- **A theme no longer loads a `themeable: false` layer.** Listed by a theme before it was loaded,
  the layer was created and given the theme's visibility and style; the profile's declaration now
  keeps it out, loaded or not.
- **A layer a theme shows and that registers late is caught up, however late.** The engine checked
  the waiting layers once, a second after the theme: a layer registered after that kept the theme's
  visibility and style unapplied.
- **A hillshade or image basemap shows the credit it declares.** Only tile basemaps set it: the
  attribution control said nothing for the other two.
- **A hillshade basemap draws from its own elevation source.** It read the terrain's when both named
  the same tiles — the measured case the kernel avoids everywhere else: the shading lost a zoom level.
- **`Baselayers.refreshBasemap()` checks the relief under a basemap still in place, vector included.**
  It returned as soon as the basemap's source was there, or for any vector basemap: a terrain or a
  shading overlay gone missing stayed missing. The camera is still left where the visitor put it.
- **A layer with no popup field opens its side panel on click, not an empty popup.** The popup held
  nothing but "See more"; it is no longer painted, and the panel opens directly when it has
  something to show for the clicked feature.
- **"See more" is offered only when the panel would show something for THIS feature.** A panel
  whose fields were all empty on the feature opened as an empty drawer.
- **An `action` field shows in the side panel without data**, as it always did in the popup.
- **`titleField` titles the surfaces whatever the field's widget.** A number, a link or a badge
  named by it rendered as that widget, and the panel opened untitled.
- **Turning `feature-info` off while a tooltip is shown takes the tooltip down** at the next
  hover; it used to stay stuck over the map.
- **`Legend.hideLegend()` hides the legend in the right-hand panel too.** The panel's sheet forced
  it `display: block !important`, and the call hid nothing there.
- **A legend rendered before its sprite arrived is not overwritten by older content.** The late
  retry replayed what it was scheduled with over a newer render, and rendered into a removed
  control; a newer render or the removal now cancels it.
- **A feature tooltip near an edge of the map stays whole.** Centred on the pointer, it ran half
  off the screen ("ur Nord" for "Secteur Nord" at a phone's left edge).
- **The feature side panel no longer covers the right-hand tool strip or cuts the basemap credit.**
  At the desktop it stops at the strip's edge, and the engine's right corners move by its width.
- **The secondary theme dropdown is legible in the dark theme under WebKit.** It kept WebKit's
  native white rendering, its grey text unreadable; it now draws its own arrow and follows the
  theme's colour scheme, like the layer manager's style select.
- **The basemap credit follows the dark theme.** It stayed a half-white box on a dark map.
- **The shipped nginx recipe no longer pins a 404 under `/dist/` for a year.** Its `Cache-Control`
  carried `always`, which nginx applies to error responses too: a missing file was kept `immutable`
  by browsers past the deploy that brought it. Security headers keep `always`.
- **The footer mention speaks the interface's language.** Five dictionaries kept the English
  « with », and the shipped configuration fixed the text in French, over the translation.
- **The filter panel says how many features remain.** It only spoke when none did; after
  « Apply » it now reads « N of M features match the filters », in the active language's digits.
  With no filter active — on opening, and after « Reset » — it says nothing.
- **The desktop tab strip passes axe.** It was a `tablist` holding action buttons too, and its
  tab code posted `aria-selected` on the table button: two critical rules. The tabs now sit in
  their own tablist inside the strip, laid out unchanged.
- **A phone can switch to the dark theme.** The toolbar's theme toggle was only posted with the
  desktop side panel — above the desktop breakpoint, where the mobile toolbar is hidden.
- **Switching profile opens the new profile on its own start view.** The reload kept the old
  profile's permalink in the address, and the new profile booted on that view, clamped into its own
  extent: La Réunion opened half under the theme bar, never framed.
- **The sync strip covers the top of the map instead of pushing it down.** The map moved by 21 to
  27 px under the user's finger the moment the strip appeared. The surfaces anchored to the top —
  the engine's control corners, the mobile toolbar, the theme selector — sit under it, by
  `--gl-map-top-inset`. Below 600 px its facts wrap onto a second row rather than being cut
  ("jamais sy…"), and its two buttons sit together on a row of their own: under WebKit, the action
  was drawn over the last fact and the close button wrapped alone. `@geoleaf-plugins/geocoding`
  1.3.0 places its search box the same way.
- **The boot failure screen tells a refused profile, and an offline device, from a broken
  profile.** A profile answered 401 or 403 now says access was refused, and a profile that got no
  answer on an offline device says the device is offline and the profile was not prepared for
  offline use. Both used to read "missing or invalid". Two labels in the six dictionaries.
- **The boot failure screen stays above the notifications, in the application's font.** A toast
  raised during the boot ("Theme applied") was drawn over the screen saying the application failed,
  and the screen took the page's default font — a serif.
- **`GeoLeaf.Errors.*` keep their names in the shipped bundle.** `name` was read off the class,
  which the minifier renames: a `ValidationError` was named `"E"`. Each class names itself.
- **`geoleaf:legend:ready` fires once per lifecycle**, as documented: `removeLegend()` followed by a
  rebuild announced the legend again.
- **Removing a visible GeoJSON layer through the API no longer throws.** It failed with
  `hideLayer is not a function`, and the layer stayed on the map.
- **Off the network, a queued edit is never set aside.** Every capture fires a pass, and four network
  failures in about ten minutes set a field capture aside as `retryBudgetExhausted`. Only an answer
  of the server spends one of the four attempts now; a network error or a timeout defers the entry
  30 seconds, without end. `retryBudgetExhausted` names a server unavailable to the end.
- **`Storage.applyEdit()` never throws, as documented.** A local store failing under the write (a
  full quota, a closed connection) made it reject; it now answers `refused: "engineUnavailable"`.
- **The read-back of a conflict carries the layer's `write.auth`, as its write does.** A layer
  declaring `auth: "none"` had its read-back sent without the mark, and the connector put the session
  token on it.
- **A create under an id the host chose keeps no server identity.** `applyEdit({ kind: "create",
localId: "host-42" })` took `host-42` for the row's server id, and the next update of the entity
  was sent to `?id=eq.host-42`. The server identity comes from the server's answer.
- **`Storage.requeueAll()` requeues the active profile's entries only.** It also took the captures of
  another profile, which then left under this one, towards its target.
- **After a 401, the sync strip's "Synchroniser" stays offered.** The capture was set aside for its
  session, nothing was owed any more, and the button went grey — on the one situation where pressing
  it, once signed back in, is the remedy. Pressing it now requeues what awaited the session.
- **"Stop" during the entity pull of an offline preparation writes no manifest, and
  `geoleaf:cache:completed` now marks the end of the whole preparation.** The event left when the
  resources were in, before the entities were pulled: a stop pressed then produced `completed`
  followed by `cancelled`, and the manifest of a zone the person had just stopped was written.
  `CacheManager.cacheProfile` now emits it once the entities are pulled and the manifest written,
  and never after a stop. `@geoleaf-plugins/offline-ui` 1.8.3 only rewords two comments about it.
- **Under the service worker, a pull page slower than 10 seconds no longer fails.** The worker bounded
  every request it forwarded, and a page of thousands of entities ended as `sourceUnreachable` while
  it loaded without the worker. The pull now asks for its pages with `cache: "no-store"`, which the
  worker lets through unbounded; the shell, the tiles and what is fetched for display keep their
  10-second bound.
- **Vector tiles: a style change keeps the chosen style, and removing `enabled` hands the layer back
  to GeoJSON.** The style selector's flat style was not resolved, and the layer fell back to its
  base defaults; and a `vectorTiles` block without `enabled` still served tiles, where only
  `enabled: true` should.
- **Hiding then showing a layer gives its labels back as the user left them.** Showing re-applied the
  style's `visibleByDefault`: labels turned off by hand came back, and labels turned on by hand were
  lost.
- **A sub-category that declares its own marker is drawn under a category set to `marker: false`.**
  The category's forced opacity 0 and border 0 reached its sub-categories too.
- **The geometry filter reads a layer's `geometry` alias.** A layer declaring `geometry` instead of
  `geometryType` was missed by it.
- **The Layers panel lists each section by descending `zIndex`, a layer added later included.** Each
  batch was sorted, but the section only appended: batches and later layers came out of order.
- **A layer removed and created again emits one `geoleaf:feature:click` per gesture.** Its first
  binding was released only with the map, and every gesture emitted twice.
- **`route` draws the endpoints of a layer loaded after boot.** The decoration ran in a microtask,
  before the loader — which awaits the style — had stored the layer's features: it found none.
  It now waits for them, a few seconds at most.
- **A line style that declares `lineCap` or `lineJoin` is drawn.** Both were written into the paint,
  where MapLibre refuses them: the line — and its casing — was not drawn at all. They go to the
  layout, on creation, on a restyle and for vector tiles.
- **A second click on the geolocation control before the first fix stops the watch.** The control
  read only `active`, set at the first fix: a second click while waiting opened a second watch over
  the first, which nothing could clear — the GPS stayed on.
- **`@geoleaf-plugins/navigation` 1.1.0: a stop or an arrival survives the screen going dark.**
  Hiding the page dropped guidance to `idle`: the next leg was no longer held at a stop, and an
  arrival became `navigating` again. Progress is still never restored; a hold is.
- **`@geoleaf-plugins/navigation` 1.1.0: `stop()` during a re-route is final.** The answer of a
  re-route in flight, landing after `stop()`, restarted guidance with nothing on screen.
- **`@geoleaf-plugins/navigation` 1.1.0: a refused, absent or silent GPS is said on screen.** Guidance
  started with no position drew nothing and said nothing. The status line now says why (location
  refused, no geolocation, no fix in time) until a fix comes back. New member:
  `GeoLeaf.Navigation.onPositionFailure(listener)` — the reason (`PositionFailure`), then `null` —
  and `GuidanceRuntime.onPositionFailure` in the published types.
- **`@geoleaf-plugins/navigation` 1.1.0: the driver's position reads at a glance.** A 44 px blue
  chevron on a white disc with a shadow, lying flat on the map when the camera tilts (core ≥ 3.23.0),
  in the plugin's own colour (`--gl-nav-position-color`, blue by default) — no longer a 28 px arrow
  in the theme's accent, brown under a brown theme and a sliver at 60°. The demonstration profile's
  route line is blue, 6 px, on a darker casing; the recommended style is in the routing fiche.
- **`@geoleaf-plugins/realtime-layer` 1.0.10: the JSON decoder keys entities by the layer's
  `idField`.** It ignored it: entities without an `id` all decoded to the same key and merged into
  one on the map.
- **`@geoleaf/field-renderer` 1.4.7: the form speaks the host's language, says why a required
  checkbox refuses, and sees an edit to a nested field.** It read a `GeoLeaf.I18n.lang` the host
  does not have, so hours and reviews came out in French under any language; a required single
  checkbox had no error slot; and a field addressed by a dotted path wrote into the caller's nested
  object, mutating it and hiding the edit from the unsaved-input check.
- **`@geoleaf-plugins/editor` 1.6.8** embeds `@geoleaf/field-renderer` 1.4.7 and its three fixes
  above; nothing else changes in the editor.
- **`@geoleaf-plugins/table` 1.2.5: numbers and dates read as such, headers wrap, and the drawer
  leaves the toolbar whole.** A column may now declare `type` (`string`, `number`, `date`): the
  profile schema refused it while the table read it, so populations showed `17541141` and dates
  `1796008061480`. Headers wrap instead of being cut on a phone; the drawer publishes its height
  (`--gl-table-panel-height`) and the left toolbar stops above it; the strip's table button says
  its state with `aria-pressed`, no longer `aria-selected` (axe).
- **`@geoleaf-plugins/print` 1.4.1: the print-area selection can be left with a finger.** Only Escape
  cancelled it, and a phone has none; a cancel button is shown from the first phase on.
- **`@geoleaf-plugins/geocoding` 1.3.0: an unknown `provider` is refused.** A name nobody registered —
  a typo, an `http://` URL — fell back on `addok` when it stood alone, sending the user's input to a
  service the profile never named; 1.1.0 announced the refusal. It now asks nothing, alone as inside
  a list, and the warning still names it with the known ones. **Breaking for a profile that relied
  on the fallback**: name `"addok"`, or leave `provider` out.
- **`@geoleaf-plugins/isochrone` 1.0.5, `routing` 1.1.3, `measure` 1.0.16: a GPS still searching for its
  first fix is no longer switched off.** « My position » and the GPS measurement asked whether the
  core's watch had a fix, not whether it ran, and clicked its control — which toggles — while it
  searched: the click stopped it. Measurement also left on, when stopped, a watch it had started
  that had no fix yet.
- **`@geoleaf-plugins/isochrone` 1.0.5: « Cancel » abandons the position being sought.** It was
  offered then but only cancelled a computation, and none runs yet: the fix arrived afterwards and
  computed the zones the user had cancelled. Escape already abandoned it.
- **`@geoleaf-plugins/measure` 1.0.16: « Clear all measures » asks first.** One press erased every
  measure and annotation; the menu button now confirms when there is something to erase. The public
  `clearAll()` stays immediate. On a pitched map, its labels face the screen: they lay flat with the
  ground and shrank to a few unreadable pixels at the desktop.
- **`@geoleaf-plugins/offline-ui` 1.8.3: at the desktop, "a new version is ready" no longer covers
  the theme bar.** Centred at the top, it sat exactly on it; above 768 px it now opens under the
  top row of controls.
- **`@geoleaf-plugins/file-import` 1.1.1: `convert()` never throws, as documented.** A registered
  converter that threw or rejected, or a file that could not be read, came out as an exception; it
  now gives an empty collection and the error's message as a warning. And a converter registered for
  `.kmz` replaces the built-in one, receiving the file's bytes: it was never called.
- **`@geoleaf-plugins/routing` 1.1.3, `@geoleaf-plugins/navigation` 1.1.0 and
  `@geoleaf-plugins/position-share` 1.0.5 speak Spanish, German, Italian and Portuguese.** They
  carried French and English only, and fell back to French under the four other languages of the
  core ("Itinéraire" in a German interface).
- **`@geoleaf-plugins/routing` 1.1.3: a route recomputed during guidance is drawn on the map.**
  Guidance followed the new route while the map kept the old line, the one the driver had just
  left.
- **`@geoleaf-plugins/position-share` 1.0.5: the share button asks for the GPS watch every time it
  needs one.** It asked once per application: once the user stopped the watch, sharing went on
  without GPS and said nothing. It reads the core's state (`active`, `watchId`) instead, and never
  clicks a watch still waiting for its first fix.
- **`@geoleaf-plugins/connector` 1.6.2: a refusal no longer erases the token another tab just
  renewed.** Under the `"token"` contract, a tab still holding the old token in memory judged its
  refusal against memory and erased the shared database — the other tab's fresh session with it.
  The database decides; only the refused token is erased.
- **`@geoleaf-plugins/connector` 1.6.2: an unreadable database no longer ends a `"pair"` session.**
  A renewal read it as an empty one, emitted `signed-out` — closed on purpose — and dropped the
  session held in memory. It now answers "unavailable" and keeps the session.
- **`@geoleaf-plugins/connector` 1.6.2: a sign-out the device's database refuses to erase is said.**
  The refresh token stayed stored, a reload resumed the session, and nothing said so: the console
  now does, and under `"pair"` the revocation still goes. A database that cannot be read no longer
  stops the revocation either: the tab's own copy of the refresh token is revoked.
- **`@geoleaf-plugins/connector` 1.6.2: without `navigator.locks`, two tabs no longer present the same
  refresh token within `auth.reuseInterval`.** A fresh trace may be another tab's renewal in flight:
  it is waited for, never replayed.
- **`@geoleaf-plugins/connector` 1.6.2: `geoleaf:connector:login-failed` carries `retryAfter`.** The
  seconds a `429` asks to wait were only on `AuthError`, which never reaches the host. The README and
  the guide no longer point to `AuthError`.
- **`@geoleaf-plugins/connector` 1.6.2: `geoleaf:connector:auth-error` keeps `status` and `code` when
  the refusal was already known.** Only the refused token was remembered, so every reader after the
  first got a bare refusal.
- **`@geoleaf-plugins/connector` 1.6.2: a second `configure()` opens its own login window.** It
  joined the first call's window, still on screen, and the sign-in typed there went to the first
  configuration's server. The first window is taken down, without calling `auth.ui.onDismiss`.
- **`@geoleaf-plugins/connector` 1.6.2: under WebKit, reloading during a `"pair"` renewal tells the
  new page why the session ended.** WebKit aborts the request in flight before `pagehide`; the
  leaving page read it as a lost answer, ended the session and announced it to nobody. The leaving
  page now concludes nothing, and the new page emits `auth-error` with `responseLost`, as under
  Chromium.
- **`@geoleaf-plugins/offline-ui` 1.8.3: the offline window is announced as a modal dialog, named by
  its title.** It had no `role="dialog"`, no `aria-modal` and no name; its icon is now hidden from
  assistive technology.
- **`@geoleaf-plugins/offline-ui` 1.8.3: an unknown storage quota reads « Unknown », not « 0 B / 0 B
  (0 %) ».** A browser that cannot estimate its storage, as under WebKit, showed a quota that looked
  full. One label in the six dictionaries.

### Security

- **`@geoleaf-plugins/print` 1.4.1: the bundled DOMPurify moves to 3.5.1.** `print` ships jsPDF's
  optional sanitizer in a lazy chunk, loaded on the first PDF export. 1.4.0 carried DOMPurify
  3.4.17, covered by two high-severity advisories fixed in the 3.5 line: GHSA-qm7q-q8h9-jg8q and
  GHSA-hrxw-jjj6-2g2j.

## [3.22.1] - 2026-12-01

### Security

- **`GeoLeaf.Security.sanitizeSvgContent()` keeps what it knows, and nothing else** (`@geoleaf/core`
  3.22.1). It listed what to refuse, and active content could be left in the SVG it returned. It now
  keeps the drawing, text and filter elements of SVG, and links that are relative, a fragment, `http`,
  `https`, `mailto` or `tel`. **Update if you pass it an SVG you do not control.** GeoLeaf itself does
  not call it. What it used to keep and now drops: `<style>` and any element that is not one of those
  (embedded fonts, audio, video, editor metadata), elements written with a prefix (`<svg:path>`),
  comments, `xml:base`, other `data:` URLs than a raster image on `<image>` or `<feImage>`, and a
  `style` attribute that fetches. A `style` that refers to a paint of the same drawing stays.

## `@geoleaf-plugins/connector` 1.6.1 - 2026-12-01

### Fixed

- **Two tabs no longer renew for ever in front of a server that renews and refuses**
  (`@geoleaf-plugins/connector` 1.6.1, `contract: "pair"`). A token refused as soon as it is renewed
  holds the renewals for 15 seconds, but the pair the other tab shared lifted that hold, and resumed
  the offline queue, which renewed in turn. Two tabs nobody touched made 47 renewals in three
  seconds. A pair renewed elsewhere still ends an outage's pause; a hold ends with its window, with
  a token this tab stores, or with a sign-in in any tab — and the relaunch triggers (network back,
  foreground, a new capture) still try once.
- **An instance of `createConnector()` no longer takes the page's session to another server**
  (`connector` 1.6.1, both contracts). Created on the `baseUrl` of `configure()` with other
  authentication routes, it presented the page's token to them: a refusal ended the page's session,
  an outage paused its renewals for 15 seconds, and under `"pair"` a lost answer ended it too. While
  `configure()` holds the session of that API, the instance's reads now renew through the page's
  routes, and one warning says so when its own differ. An instance on another API, or on a page
  without `configure()`, renews through its own routes as before.

## [3.22.0] - 2026-12-01

Published with `@geoleaf-plugins/connector` 1.6.0, `editor` 1.6.7, `offline-ui` 1.8.2, `routing` 1.1.2
and `table` 1.2.4.

### Added

- **A refused request says its HTTP status** (`@geoleaf/core` 3.22.0). When the server refuses the
  configuration or `profile.json`, `geoleaf:boot:failed` carries `status`, the error `mount().ready`
  rejects with has it as `status`, and each entry of `geoleaf:profile:failed`'s `failures` carries
  its own. A host can tell « access denied » from « server down » without reading a message. The
  member is absent, never `undefined`, when no answer was received.
- **`auth.probeEndpoint` and `auth.reuseInterval`** (`@geoleaf-plugins/connector` 1.6.0, `contract:
"pair"`). The first is a harmless route asked, without a token, before each renewal: no answer means
  nothing was sent, and the session is kept. Declare it when the application is used in the field:
  without it, only `navigator.onLine` being `false` counts. The second is how long, in seconds, your
  server tolerates a refresh token presented again; within it, an answer lost and a reload during a
  renewal do not end the session.
- **`auth.refreshLifetime`** (`connector` 1.6.0, `contract: "pair"`), in seconds: the refresh token's
  lifetime when the server does not send `refresh_expires_in`. Without either, the session is
  reported valid with an unknown expiry.
- **`GeoLeaf.Connector.getSession()`** (`connector` 1.6.0): the session this plugin holds — `valid`,
  `expired` or `absent`, with its expiry when it is known — read as stored, nothing renewed, never the
  token. `absent` means no session is stored, or none this tab may take (`auth.sharedSession`).
  `null` in `getToken` mode.
- **`auth.requireSession: false`** (`connector` 1.6.0) starts signed out: `configure()` resolves without
  a session, opens no window and rejects nothing, for an application whose public part works without
  one. `openLoginModal()` opens the form when the host asks, with `mount`, `notice` and
  `reloadOnSuccess`.
- **`geoleaf:connector:auth-error` says why** (`connector` 1.6.0, typed by `@geoleaf/core` 3.22.0):
  `cause` — `refused`, `responseLost` or `hostToken` —, `status` and `code` when they are known.
- **`auth.readRefusal`** (`connector` 1.6.0): reads a refusal the server does not write as RFC 9457
  problem details. The code and the message it gives are carried by `AuthError` (`code`,
  `serverMessage`), by `geoleaf:connector:login-failed` (typed by `@geoleaf/core` 3.22.0) and, for a
  refused renewal, by `auth-error`; the window shows the message as text. `login-failed` now carries
  the `code` of a problem too.
- **`auth.sharedSession: "notify"`** (`connector` 1.6.0, `contract: "pair"`): a signed-out tab takes no
  session another one opens, neither the token the tabs share nor the one stored. It is told once per
  session, by `geoleaf:connector:session-available` (typed by `@geoleaf/core` 3.22.0), and joins by
  reloading or by signing in. For a host that runs a third-party script while signed out. It is
  hygiene, not a security boundary. The default, `"adopt"`, is unchanged.
- **`@geoleaf/core/sw-precache` and the `geoleaf-sw-precache` command** (`@geoleaf/core` 3.22.0, Node):
  fill the pre-cache list of `sw-core.js` for an application built outside this repository. The worker
  the package ships carries an empty one: copied as is, it installed and kept nothing. It refuses, and
  writes nothing, rather than leave a worker that fails offline. See
  [the PWA page](./pwa.md#an-application-built-outside-this-repository).
- **`modules.toast-renderer.showThemeApplied`** (`@geoleaf/core` 3.22.0), `true` by default. `false`
  silences the « theme loaded » notice and nothing else: the loading toast still closes, errors and
  every other notice still show.

### Changed

- **Every error and log message is in English** (`@geoleaf/core` 3.22.0, `connector` 1.6.0, `editor`
  1.6.7, `offline-ui` 1.8.2, `routing` 1.1.2, `table` 1.2.4). Some two hundred were in French, or half
  translated, and reached people who were not reading the source. **If you match a message, it has
  changed** — branch on a code, a `reason` or a `status` instead. Interface labels do not move.

### Fixed

- **`@geoleaf-plugins/connector` 1.6.0 — under `contract: "pair"`, a renewal no longer waits for
  itself.** With `auth.refreshEndpoint` under `baseUrl`, an expired access token sent the renewal
  through the plugin's own `fetch` patch, which awaited the renewal in flight. The request never came
  back, the device-wide lock stayed held, and every other tab froze, `logout()` included. The
  authentication routes are now matched whole, query included, so an API served by one script keeps
  the token on its data routes; and every exchange marks itself, which covers an instance of
  `createConnector()` whose routes the page does not know. A renewal or a revocation no longer
  carries a `Bearer`.
- **`connector` 1.6.0 — under `contract: "pair"`, a refresh token is presented once.** A renewal whose
  answer was lost presented the same token again at the next attempt, and a page reloaded while a
  renewal flew did so at boot: a server may revoke the whole family of a token presented twice, and
  the user is then signed out everywhere. The token is now marked in the database, in one committed
  transaction, before it leaves. One found marked is not presented again: the session ends, erased in
  every tab, and `geoleaf:connector:auth-error` says why. Two tabs without `navigator.locks` no longer
  present the same token either. **What your server must answer**: a `408`, `429`, `500` or `503` to a
  renewal means the token was NOT consumed; a `502` or a `504` is read as an answer lost.
- **`connector` 1.6.0 — under `contract: "pair"`, the pre-departure check is told the session's expiry,
  not the access token's.** `GeoLeaf.Storage.preflight()` said a session good for a month ended within
  minutes, and, on a page reloaded off-network, that there was none.
- **`connector` 1.6.0 — a session refused at startup is over, and it is said.** It stayed stored, hence
  presented again at every load — under `"pair"`, the replay a server takes for a theft — and no event
  told the host. It is erased, and `auth-error` is emitted, under both contracts.
- **`connector` 1.6.0 — a login window closes when the session comes back by another way**, a sign-in
  in another tab or a renewal that concluded.
- **`connector` 1.6.0 — a second `configure()` starts from a clean page.** After a call that threw, or
  whose login window was dismissed, the next one made its first renewal with the previous interceptor
  still in place, and the « UI only » credential button was never replaced. A renewal now serves its
  own `baseUrl` only: a request of the previous API could present its token to the new one's server.
  The credential button is there after a dismissed window, the one gesture that reopens it; of two
  overlapping calls, the later wins — except for a login window still on screen, which the later
  call joined until 1.6.2; and the end of another API's session no longer opens this one's window.
- **Two errors shown on screen follow the page's language** (`@geoleaf/core` 3.22.0, `editor` 1.6.7).
  « The server did not answer in time » while a zone is prepared, and « Synchronisation unavailable »
  after the sync button, were French text whatever the language.
- **A profile that could not be loaded names its own cause** (`@geoleaf/core` 3.22.0). The message
  was the first failure recorded, which could be a section the load had survived.
- **`@geoleaf-plugins/offline-ui` 1.8.2 — the field window says when its layer list is short.** It
  has no table: a list left partial or empty applied there without a word and without a way back.
  It now shows « Layers to prepare: 12 of 43 » with a « Prepare them all » button, only while the
  list is short. The button ticks the layers and leaves the basemaps as they are.
- **`offline-ui` 1.8.2 — the download button says what it waits for.** While a choice waits for the table to be whole,
  it reads « Loading the list… » instead of being greyed without a word.
- **`offline-ui` 1.8.2 — the zone buttons work in a window opened before the map was ready.** Such a window never
  received the map: its buttons did nothing, without a word, until the page was reloaded.
- **`offline-ui` 1.8.2 — « Stop » stays for the whole of a download.** The progress bar was hidden a few seconds after a
  download, a clear or a stop, even when another had started meanwhile: that one ran on without
  its bar and could no longer be stopped.

---

## `@geoleaf-plugins/offline-ui` 1.8.1 - 2026-11-30

Published without a core release: `@geoleaf/core` stays at 3.21.1.

### Fixed

- **`@geoleaf-plugins/offline-ui` 1.8.1 — a zone chosen early no longer prepares an incomplete
  zone.** Since 1.8.0, choosing a zone saved the layers the window's table showed at that moment.
  On a slow profile that was some of them, or none: the preparation skipped the others, announced
  a success, and the short list stayed saved. Ticking a box meanwhile did the same. The selection
  is now saved once the table is whole, a table that could not be loaded writes nothing, and the
  download waits for that save.
- **A download with no layer selected asks first.** A list 1.8.0 left empty is not told apart from
  a deliberate one, so it is not repaired: tick the layers in the window's « Config » section and
  prepare the zone again. A list left partial shows there too.

---

## [3.21.1] - 2026-11-30

Published with `@geoleaf-plugins/editor` 1.6.6.

### Fixed

- **The danger and success colours read on every theme and palette.** `--gl-color-danger` and
  `--gl-color-success` were declared once, for the light surfaces: on the dark theme's black
  they left 4.22:1 and 4.10:1, down to 2.96:1 under a dark palette, and the danger failed on its
  own veil in the light theme too. Each theme now sets its own values, at 4.5:1 or more. The
  « not ready » verdict of the offline window, the quarantine, the sync strip, and the error
  lines of `isochrone` and `print` take them without an update of their own.
- **New token `--gl-color-danger-contrast`**, the text colour that reads on a danger background.
  A host that fills a surface with `--gl-color-danger` and writes white on it should read it:
  the danger is light in the dark theme.
- **`@geoleaf-plugins/editor` 1.6.6** — the « discard » confirmation button reads that token.

---

## [3.21.0] - 2026-11-27

Published with `@geoleaf-plugins/offline-ui` 1.8.0, `@geoleaf-plugins/print` 1.4.0,
`@geoleaf-plugins/geocoding` 1.2.0, `@geoleaf-plugins/file-import` 1.1.0,
`@geoleaf-plugins/connector` 1.5.1, `@geoleaf-plugins/editor` 1.6.5,
`@geoleaf-plugins/routing` 1.1.1, `@geoleaf-plugins/table` 1.2.3,
`@geoleaf-plugins/measure` 1.0.15, `@geoleaf-plugins/realtime-layer` 1.0.9,
`@geoleaf-plugins/cog` 1.0.7, `@geoleaf-plugins/flatgeobuf` 1.0.6,
`@geoleaf-plugins/navigation` 1.0.5, `@geoleaf-plugins/isochrone` 1.0.4,
`@geoleaf-plugins/position-share` 1.0.4, `@geoleaf-plugins/websocket` 1.0.4 and
`@geoleaf/field-renderer` 1.4.6.

### Added

- **`@geoleaf-plugins/offline-ui` 1.8.0 — a field window.** `GeoLeaf.UI.CacheButton.openModal({
mode: "simple" })` opens the preparation window with only the choice of zone, the download with
  its progress and stop, the state in one line and the storage warning; without it (or with
  `"full"`) the whole window opens, unchanged. On a phone the zone and the download button were
  below the fold, behind quota, layers, zoom ceiling, tabs and purge.
- **A toolbar slot or a hostable pane can be withheld when it can only fail**
  (`IModuleUISlot.requiresCapability`, `IModuleUISlot.isAvailable()`,
  `PluginLazyUI.requiresCapability`, `PanelPane.requiresCapability`, `PanelPane.isAvailable()`).
  `requiresCapability` names the in-core capability the control drives: when the bundle does not
  embark it, or the merged profile switches it off (its own gate or a dependency's), the button
  is not drawn and the pane gets no tab and no sheet entry. `isAvailable()` is the owner's own
  verdict, read at render time: a plugin registered before the profile loads can now say
  `modules.<id>.enabled: false`, or that the profile lacks what its feature needs. Both fail
  open — nothing declared yet, or a predicate that throws, keeps the control. A slot or a pane
  that declares neither behaves as before.
- **The mobile sheet has a reduced height** (`GeoLeaf.UI.setPaneSize("peek" | "full")`). In
  `"peek"` only the sheet's header stays on screen and the sheet stops being modal: the backdrop
  turns transparent and lets the map take gestures, focus is no longer trapped, `aria-modal` is
  dropped and the hidden body leaves the tab order. The map's bottom-left corner (scale, branding)
  and the mobile toolbar rise above the lowered header instead of sliding under it. A tap on the
  header brings the full height back; closing or reopening the sheet always gives `"full"`. The promise resolves `true` once the
  panel has settled — when what it covers can be measured — and `false` when no sheet is open,
  which is always the case at desktop widths.

### Fixed

- **A zone prepared for offline use now carries the plugins the application loads on demand.**
  The preparation wrote the zone into IndexedDB, while a plugin loaded on demand is an
  `import()` served by the service worker's static cache — which only held it once it had been
  opened online. A user who had not opened the editor before leaving had a prepared zone and an
  editor button that did nothing. At the end of a preparation, the core now asks the worker to
  keep every file of those plugins; the list is derived at build time from the deployed
  `init.js`, and is never pre-cached at install. The preparation's summary carries
  `pluginCode` (`{ cached, failed }`, or `null` when no worker controls the page). A host
  building its own service worker from `sw-core.js` gets the list through its
  `__GEOLEAF_LAZY_PLUGIN_ASSETS__` marker.
- **`@geoleaf-plugins/cog` 1.0.7 — the drawn raster shows under the shipped CSP.** MapLibre 6
  loads an `image` source through `fetch()`, a `blob:` or `data:` URL included, so both fall
  under `connect-src`; the deliverables' `'self' https:` refused the plugin's `blob:` URL, the
  source never loaded and the tile never showed. The plugin now hands the image to the engine
  through a registered MapLibre protocol (`geoleaf-cog`), with no request at all — the policy is
  not widened. A host without `maplibregl.addProtocol` keeps the former data-URL path.
- **`@geoleaf-plugins/cog` 1.0.7 — the file's own nodata value is honoured.** Without a `nodata`
  option, the value a GeoTIFF declares (`GDAL_NODATA`) was read by `getInfo()` but never reached
  the drawing: those pixels were painted opaque black, and counted in the min/max that stretches
  16-bit and float bands to 8 bits. They now stay transparent and out of that range, an explicit
  `nodata` still taking precedence; a declared `nan` is matched as well.
- **`@geoleaf-plugins/offline-ui` 1.8.0 — the « Cache » column follows a download.** After a
  download from the full window, every layer of the table kept its ✗ until the window was
  reopened: the refresh went through a member of the core's storage façade that the core never
  fills, and was skipped without a word. The window now refreshes its own layer table, from the
  layers it rendered — a layer expanded from a template turns ✓ as well. The same holds after a
  purge.
- **The deliverables' CSP admits `wss:`** (`apps/geoleaf-app/index.html`). Every WebSocket
  connection was refused under `connect-src 'self' https:`. `wss:` is the exact counterpart of
  `https:`; `ws:` is not listed, and `upgrade-insecure-requests` rewrites a `ws:` URL to `wss:`. An integrator writing their own policy adds it the same way
  when the websocket plugin is loaded.
- **A capability the bundle does not carry is no longer offered by the plugins that need it.**
  Each plugin judged by a façade or a configuration key, never by what the bundle embarks. They
  now ask the core (`GeoLeaf.Introspection.getCapabilityStatus()`, through one accessor of
  `@geoleaf/host-runtime` 1.2.0), and the control that could only fail is not offered, the reason
  logged once:
    - `@geoleaf-plugins/offline-ui` 1.8.0 — without the offline engine (or `pwa`), the window's
      toolbar slot is withheld, and « Download » no longer waits forever;
    - `@geoleaf-plugins/editor` 1.6.5 — with no `api.baseUrl` declared, the direct write path
      refuses before sending (`editor.error.noWriteTarget`) instead of posting to `/features`
      relative to the page; an explicit `api.baseUrl: ""` still means the page's own origin;
    - `@geoleaf-plugins/position-share` 1.0.4 — without geolocation, the slot is withheld and a
      start is refused on screen; the same with the `websocket` transport before `GeoLeaf.Ws` is
      connected;
    - `@geoleaf-plugins/measure` 1.0.15 — without the core's geolocation control, the GPS tool
      centres the map on its first vertex and zooms to 16, as the core does on a first fix (a
      map already closer keeps its zoom);
    - `@geoleaf-plugins/routing` 1.1.1 — « Votre position » is not offered without geolocation;
    - `@geoleaf-plugins/navigation` 1.0.5 — `requires: ["routing"]` is held: loaded without
      `routing`, the plugin refuses and names the dependency.
- **`@geoleaf-plugins/position-share` 1.0.4 — the button shares, and the badge shows.** For this
  plugin `enabled` means « emit from the boot »: the shipped `enabled: false` with the button shown
  made the button do nothing; it now starts emission, `mode: "off"` still refusing it. The button
  asks for the GPS watch itself, the badge is raised with the first fix and placed below the theme
  bar, which covered it; `auto` is preloaded by the application when the profile asks for it, and
  `showOthers(true)` refuses a reception layer the profile does not declare.
- **`enabled: false` now does what each plugin's documentation says** — written down plugin by
  plugin in `docs/specs/contrats/APP_SHELL.md`, and held by the code:
    - `@geoleaf-plugins/table` 1.2.3 and `@geoleaf-plugins/isochrone` 1.0.4 — the toolbar slot is
      withheld (it loaded the plugin and opened nothing);
    - `@geoleaf-plugins/geocoding` 1.2.0 — opt-in: the slot follows `enabled: true`, and the
      application no longer declares a lazy slot, which was only drawn when the plugin could do
      nothing;
    - `@geoleaf-plugins/routing` 1.1.1 — neither slot nor pane, and a profile that lacks the route
      layer is treated the same (it offered a route it could not draw);
    - `@geoleaf-plugins/navigation` 1.0.5 — « Start guidance » is not offered, and `start()`
      refuses. **Removed:** `modules.navigation.showButton` and the toolbar slot it governed, which
      never opened anything (its listener called a `Navigation.open()` that does not exist). A
      profile that still carries the key is not affected.
- **What the user should see on the map is in view.**
    - `@geoleaf-plugins/routing` 1.1.1 — a computed route is judged visible against the part of the
      map that is not covered (side panel, mobile sheet, theme bar), projected on screen so a pitched
      camera is read right; the fit pads the covered edges. The arrival used to land under the panel.
      On a phone, the bottom sheet now pads the bottom edge (it was ranked on the left, and the fit
      fell back to a uniform margin), and the toolbar and the basemap credit are counted.
      The fitted box spans the stops AND the decoded line — a route along a coast left 364 of its
      1417 vertices under the phone's toolbar when fitted on its stops alone.
      Under a pitched camera, a fit that landed with a stop closer than its margin to an edge (by
      half a pixel or more: a flat fit's rounding no longer refits) is corrected once: the engine fits the ground box flat, and at 60° the near side widened onto
      the side panel (a stop 9 px from it).
      On a phone with the sheet open, a fit the profile's camera bounds hold back (the camera
      stopping closer than the zoom the fit asked, the arrival left under the sheet) lowers the
      sheet to its header with `GeoLeaf.UI.setPaneSize("peek")` and fits once more against what
      is left — measured on a Pixel 7, Saint-Denis → Saint-Pierre: zoom 8.04 asked, bounds at 8.58.
    - `@geoleaf-plugins/isochrone` 1.0.4 — computed zones are framed when they are out of view or a
      speck in it; readable zones leave the map alone. "In view" means the uncovered part of the
      map — the plugin's window, the side panel or sheet, the theme bar, the toolbar, the credit —
      and the fit pads each covered edge.
      On a phone, the reduced window — a band 12 px off the right edge — pads the top edge: a
      surface is ranked on the edge where it hides the smallest share of the map (it was ranked on
      the right, and the fit fell back to a uniform margin).
    - The `tourism` profile no longer sets `label.visibleByDefault: false` on `routing-route`, which
      overrode routing's request and left the stops unnumbered. The style schema now says that a
      style's `visibleByDefault` wins over the caller, and that its absence leaves the caller decide.
    - The style loader no longer writes `visibleByDefault: false` into an enabled `label` that
      omits it, nor warns `"visibleByDefault" manquant` on every load: the written `false` counted
      as a declaration and overrode routing's request, so the absence the schema documents never
      reached the labels module. A layer whose style omits the key still keeps its labels hidden
      until the user shows them; only a caller that asks for them (`enableLabels(id, cfg, true)`)
      now gets them.
- **Failures that were silent, or said the wrong thing, now say what happened.**
    - `@geoleaf-plugins/print` 1.4.0 — the plate's legend reads each layer's visibility from the
      layer store; it came out empty, `Legend` starting every layer as hidden. An export that
      produces no file says why in the window
      (`role=status`: tainted canvas, render server failure, render error) and the window stays
      open; it used to close with nothing downloaded and the reason in the console only.
    - `@geoleaf-plugins/routing` 1.1.1 — a destination opened from a feature stays the destination:
      stops added afterwards are inserted before it, where they used to turn it into the departure.
      A response of the wrong shape is reported as a malfunction (`malformed`), no longer as « no
      route », for Valhalla and OSRM alike.
    - `@geoleaf-plugins/websocket` 1.0.4 — a connection refused by the page's CSP (`error`, never
      `close`) is settled as `CONNECTION_REFUSED` instead of hanging `init()`; a `subscribe()` made
      before `init()` is kept; a `send()` before `init()` emits `geoleaf:ws:send-dropped`; `ws://`
      is refused on an https page.
- **`@geoleaf-plugins/realtime-layer` 1.0.9 — no more duplicates, and a status that tells the
  truth.** A feed carrying its identity in `feature.id` (the GeoJSON standard place) duplicated
  every feature at each refresh: the lookup read `properties` only and the working copy dropped
  `id`. `getStatus` reported `active: true` for a source that could not open (SSE without
  `EventSource`, websocket without `GeoLeaf.Ws`); a non-boolean `enabled` now says so; over
  polling, a third-party decoder receives the raw text of a non-JSON response.
- **`@geoleaf-plugins/flatgeobuf` 1.0.6 — a layer declared in a profile loads and looks as
  declared.** Its address is resolved against the document (it answered 404 under a sub-path), its
  declared style — flat keys and rules — is applied instead of an opaque grey fill, and `onHeader`
  receives the file's header (it received `{}`: the header comes through `deserialize`'s callback).
  A layer nothing styles — `loadAsLayer` / `loadBboxAsLayer` called from code, or a declared layer
  whose style file names nothing or fails — is painted with a contrasted outline over a translucent
  fill; it covered what lay beneath it with the same opaque grey.
  A declared layer that fails to load (its file answers 404, its plugin has no loader) leaves the
  layer manager's toggle off, as an ordinary layer does: the core resolved it as a loaded layer of
  0 features, and the toggle lit up over nothing. A layer the click fails to load — any layer —
  is now also said on screen, by its label (`toast.layer.load_failed`). Once loaded, it no longer logs
  `showLayer: layer not found` — the plugin draws it, outside the GeoJSON registry.
- **`@geoleaf-plugins/offline-ui` 1.8.0 — the estimate speaks of what will be downloaded.** It
  counted every zoom level, while the core's preparation skips a level past 30 000 tiles and stops
  at 200 000: « ~69 GB » was announced for 18 MB fetched. The estimate now applies the same caps
  and names the levels left out, and the end of a preparation says them instead of a plain success.
- **A control withheld for its capability is said.** A toolbar slot or a pane that declares
  `requiresCapability` vanished without a word when the capability was absent or switched off:
  the core now logs it once per capability (`Log.warn`).
- **`@geoleaf-plugins/offline-ui` 1.8.0 — the field window prepares a zone when opened first.**
  `openModal({ mode: "simple" })` builds no purge button, and the download handler was only
  initialised when one existed: opened before the full window, « Download » failed at every click
  with « Cannot set properties of null ». Opened after it, it drove the previous body's button.
- **A device never prepared is not ready to leave.** `GeoLeaf.Storage.preflight()` answered `ready`
  (or `degraded`) with no preparation on the device — no manifest — although the application does
  not start off-network without its profile. Its `verdict` is now `notReady` there, as when the
  manifest cannot be read; `@geoleaf-plugins/offline-ui` 1.8.0 names what is missing under it.
- **`@geoleaf-plugins/offline-ui` 1.8.0 — no tiles are promised without an offline basemap.** The
  zone estimate counted tiles that only a vector basemap declared `offline: true` downloads: on a
  profile without one, « ~1.10 GB (38409 tiles) » was announced for 18 MB prepared. It now says
  that no tiles will be prepared, and why.
- **`@geoleaf-plugins/print` 1.4.0 — `registerExporter` takes what the format declares.** A third
  argument, `{ extension, label }`: a third-party format was downloaded as `.jpg` and its button
  read `print.btn.<format>`. On a phone the whole composed page now stays under
  `maxCanvasPxMobile` (an A3 plate reached 17.4 Mpx); the print-area hint speaks of the finger on a
  touch screen, says « adjust the handles » once drawn, and sits below the theme bar. The twelve
  unread `print.orientation.*` dictionary keys are removed — the orientation follows the drawn area.
- **`@geoleaf-plugins/routing` 1.1.1 — panel finishes.** Clearing the itinerary clears its message;
  the engine's credit leaves the map with the panel on unmount; the address suggestions are a
  framed list; the toolbar icon is a route, no longer the bare circle geocoding also used.
- **`@geoleaf-plugins/geocoding` 1.2.0 — `GeocodingResult.detail`.** Two results with the same
  label could not be told apart; each now carries what the provider gives beyond it (postcode,
  kind, context), shown under the label — and in routing's stop field. Two Nominatim homonyms
  that still read the same are told apart by their named administrative level (« municipality »,
  « district », « county »), the number only for another level. The toolbar icon is a magnifier,
  no longer the circle routing also used.
- **`@geoleaf-plugins/table` 1.2.3 — the spreadsheet writer loads on demand.** It was folded into
  the plugin's entry (`inlineDynamicImports`); it is now a chunk of its own, next to the entry —
  deploy every `dist/*.js` of the package together. On a phone the toolbar wraps instead of
  scrolling its close button off screen, the checkboxes are 24 px under a coarse pointer, and the
  highlight toggle carries `aria-pressed`. The layer selector is as wide as its prompt, which no
  longer reads « Sélectionner une » on a desktop, within a 15rem bound once a layer is chosen.
  The selector and the search field follow the theme's colours: the core's host guard reverted
  them to the browser's grey and white, a light field on the dark theme's black panel.
- **Fields follow the theme's colours against the core's host guard**, as the table's do:
  `@geoleaf-plugins/print` 1.4.0 (title, description, format), `@geoleaf-plugins/routing` 1.1.1
  (stop field), `@geoleaf-plugins/offline-ui` 1.8.0 (style and zoom-ceiling selects),
  `@geoleaf-plugins/geocoding` 1.2.0 (search field, which only kept its colours when the filter
  capability was embedded), `@geoleaf-plugins/isochrone` 1.0.4 and `@geoleaf/field-renderer`
  1.4.6 (colour inputs no longer framed in the browser's grey; form fields and tags input).
- **`@geoleaf-plugins/file-import` 1.1.0 — an imported layer can be seen.** It was painted in the
  adapter's default (`#cccccc`, 5 px, no outline), near invisible; it now gets a contrasted,
  outlined default, and `ImportLayerOptions.style` takes the core's flat style keys.
- **Phone layouts.** `@geoleaf-plugins/navigation` 1.0.5 — the distance no longer breaks across
  two lines, the road gets its own line, and the guidance controls sit at the bottom instead of
  over the banner. `@geoleaf-plugins/isochrone` 1.0.4 — the window stands beside the toolbar
  column instead of over it, stops above the bottom band, and zone names wrap.
- **`@geoleaf-plugins/connector` 1.5.1 — the credential button tells the truth.** Without an auth
  endpoint the click only emits its event (CN-22), instead of opening a form that could only say
  « endpoint missing »; in `getToken` mode it reports the host's session as authenticated. A
  login response without a token is said in the window's language. A `429` countdown needs the
  server to expose `Retry-After` to the page (`Access-Control-Expose-Headers`) — now written.
- **`@geoleaf-plugins/editor` 1.6.5 — the editor's own surfaces.** A creation tool no editable
  layer accepts is disabled, with a tooltip saying why (it opened an empty form whose save was
  refused); the creation form has a title; the pending-operations window has a frame, names layers
  by their label and offers « retry now » only when something can be replayed; the handle sizes
  follow `vertexHandleSize` and `midpointHandleSize`, which were read nowhere.
  `@geoleaf/field-renderer` 1.4.6 — the list field's « + Add » is translated, and the form's layer
  menu takes up to half the header instead of a fixed 180 px, which cut an ordinary layer name; the
  editor's menu names the chosen layer in full on hover.
- **« Everything sent » no longer stands beside « never synchronised ».** With nothing owed and no
  synchronisation yet, the sync strip (core) and the offline window (`@geoleaf-plugins/offline-ui`)
  say « nothing pending »; « everything sent » needs a past synchronisation and nothing set aside.
  `@geoleaf-plugins/offline-ui` 1.8.0 also writes sizes in the active language (« 18,07 Mo », no
  longer « 18.07 MB »), wraps its status row on a phone instead of cutting it, and lets the layer
  table scroll instead of losing its columns.
- **The theme bar leaves with the application.** `ThemeSelector.destroy()` empties the host page's
  containers: after `GeoLeaf.unmount()` the bar stayed on screen over a map that was gone.
- **The mobile toolbar clears the bottom-left corner when the credit lifts it.** The map's host now
  carries `--gl-attrib-clearance` too, and the toolbar's bottom follows it: at a fixed 80 px its
  chevron covered the scale bar the expanded credit had pushed up.
- **A prepared zone says its real size, and a second preparation says « already up to date ».**
  What the device already held counted 0 (the manifest carries no size): a first preparation over
  resources the runtime had cached ended on « Profile downloaded: 0.00 MB ». The size is now read
  from the stored records, and the result carries `upToDate` and `downloadedThisRun`, which
  `@geoleaf-plugins/offline-ui` uses to say « Zone already up to date ».
- **A plugin that fails to load says so on screen.** A toolbar button whose plugin could not be
  loaded only logged to the console; it now shows an error notification, which offline tells
  the user to prepare a zone while online.

### Changed

- **`@geoleaf-plugins/offline-ui` 1.8.0 — the storage contract declares what the core fills.**
  `StorageContractCache` is now `{ Storage }`, exactly what the core's offline engine wires: its
  `LayerSelector` member, never filled, is removed, and so is the `StorageContractLayerSelector`
  type the package exported for it. Code that read `GeoLeaf.Storage.Cache.LayerSelector` already
  received `undefined`; it now fails to compile instead of failing silently.
- **`@geoleaf-plugins/measure` 1.0.15 — values are readable.** `defaultDistanceUnit` and
  `defaultAreaUnit` now default to `"auto"` (they were `"m"` and `"m2"`, which printed a field's
  area as « 311708308915 m² »); numbers are grouped and use the active language's decimal mark; the
  unit button cycles back to `auto`; an invalid `menuPosition` is warned once. A profile that wants
  metres sets the key explicitly. In automatic mode the two unit buttons read `~ m` and `~ m²`
  (both showed a bare `~`), and each one's accessible name and tooltip say the quantity and the
  current unit in the active language (« Unité des distances : km »).
- **`GeoLeaf.UI` hosts no longer open a withheld pane.** `getPanelPane(id)` answers `undefined`
  for a pane whose `requiresCapability` or `isAvailable()` withholds it, so `openPane(id)`
  cannot show it either.

## [3.20.6] - 2026-11-25

Published with `@geoleaf-plugins/offline-ui` 1.7.4, `@geoleaf-plugins/editor` 1.6.4 and
`@geoleaf/field-renderer` 1.4.5.

### Added

- **`GeoLeaf.UI.CacheButton.openModal()` is a declared public member**
  (`@geoleaf-plugins/offline-ui` 1.7.4). A host opening the offline preparation window from its
  own button — the same call as the toolbar action — relied on a member the plugin documented
  as internal. The plugin now declares it in `public-api.ts`, with its mount point on the core's
  `UI` façade, and a test holds the mounted object to that declaration. Nothing changes at
  runtime: the member was already there.

### Changed

- **The scale denominator is now the scale actually drawn — scale bounds move by one zoom
  level.** GeoLeaf computed scales with the 256-px tile convention, while MapLibre's zoom levels
  follow 512-px tiles: every `1:N` was twice the scale on screen (measured at six zooms, ratio
  2.00). The scale control, `GeoLeaf.Utils.calculateMapScale()`, the scale typed into the
  editable scale field, and the `scaleConfig` / `labelScale` bounds of the layers
  (`minScale`, `maxScale`) now use the true scale.

    **Migration — your bounds:** a layer configured with `minScale` / `maxScale` now switches one
    zoom level later than before. To keep the zooms at which your layers appear and disappear,
    **divide every non-zero `minScale` / `maxScale` by 2** (e.g. `{ "minScale": 9222148, "maxScale":
2252 }` → `{ "minScale": 4611074, "maxScale": 1126 }`). `0` and `null` keep meaning « no
    bound ». The demonstration profiles of the repository were recalibrated this way.

- **A profile's `modules.<id>` block completes the application's, it no longer replaces it.**
  The two blocks are deep-merged, the profile's keys winning (arrays replace). Until 3.20.5 a
  profile writing `"modules": { "branding": { "position": "topright" } }` replaced the whole
  block of `geoleaf.config.json`: `enabled` was lost and the capability switched off without a
  word. **Migration:** a profile that relied on the replacement to drop a key of the application's
  block must now set that key explicitly (to `null`, `false` or its value).

### Fixed

- **An offline preparation no longer requests a `mapping.json` the profile does not have.**
  The resource list added `<profile>/mapping.json` to every preparation; on a modular profile,
  which declares its mapping in `Files.mappingFile` or has none, that meant a retried 404 and
  console errors each time. It is now added only where the profile loader itself fetches it: a
  legacy profile with a `normalized: false` layer.

- **Escape in a host dialog no longer closes the GeoLeaf window under it**
  (`@geoleaf-plugins/editor` 1.6.4, `@geoleaf-plugins/offline-ui` 1.7.4,
  `@geoleaf/field-renderer` 1.4.5). The field form and the confirmation boxes listened to every
  key of the page: a host dialog opened over the form (a « Search more » from a field, a
  confirmation of the host's) closed its own box on Escape — and the GeoLeaf form under it
  too, or asked to discard it. A key aimed at a host element outside GeoLeaf is now left to the
  host; Escape from the form, from the map or with nothing focused still closes the form.
- **The shell no longer shows a control that nothing can serve.** The mobile toolbar, the
  desktop side panel and the host page's filter toggle decided their controls on the
  configuration alone. A bundle that does not embark `filter`, `legend`, `geolocation` or
  `theme-selector` still showed the Filters and Legend tabs (empty), the « My position »,
  « Proximity » and « Themes » buttons (pressing them did nothing), and an unstyled bar for the
  filter toggle. Each control now follows its capability: embarked in the bundle **and**
  switched on by the configuration.
- **« Themes » follows the theme selector's own rule.** The bar is built only when
  `modules.theme-selector.enabled` is `true`; the mobile button used to appear as soon as the key
  was not `false`, and opened nothing. It now appears with the bar, and only then.
- **The absence of an in-core capability becomes a fact.** `GeoLeaf.Capabilities.onUnavailable`
  was documented as the channel through which a missing capability is reported, but only the
  offline engine ever fed it. At boot, every in-core capability that the merged configuration
  names (`modules.<id>`, not `enabled: false`) and the bundle does not embark is now declared
  unavailable, with its motif, and logged once. Plugin capabilities are never declared absent at
  boot: they may register later.
- **No more waiting for a capability that cannot come.** On a bundle or a configuration without
  the offline engine (`offline` and `pwa` both embarked and enabled), each layer declaring an
  offline read waited 3 s before taking the network — and the loading batches being sequential,
  every following layer waited too; `Storage.pullLayer()` and `Storage.applyEdit()` waited 3 s
  before refusing. They now act at once, and the warning names the real cause. Without `scale`,
  the coordinates readout no longer waits 5 s for a scale bar that will not appear.
- **Cluster counts are no longer covered by another layer's clusters.** Each layer clusters on
  its own, and a higher layer's circle hid a nearby count of a lower layer. Counts are now drawn
  above every cluster circle.
- **The « points rendered unclustered » warning names the real cause.** Without the cluster
  capability in the bundle, or with `modules.cluster.enabled: false`, it advised setting keys that
  could not take effect; it now says which of the two it is.
- **`modules.labels.enabled: false` switches every label off.** The switch held only for the
  capability's lifecycle: labels kept being painted through the layer loaders, and the 🏷️
  button came back at the first visibility, style or theme change. Both entry points now refuse.
- **Relative URLs of a profile resolve against the page, not the site's root.** Served in a
  folder (`https://host/app/`), the profile's taxonomy sprite was fetched from `/profiles/…` at
  the site's root: a 404, and no category icon anywhere — map, legend, popups. `validateUrl`
  now resolves a relative URL against the document's address (`document.baseURI`), as the
  browser does and as the offline cache already did.
- **The endpoint markers of a route follow their layer.** Hiding the decorated layer hid the
  line but left its start and end markers on the map; they now hide and show with it. They are
  also drawn right above their layer — they were drawn under every GeoLeaf layer, and the layer's
  own points covered them. The engine id of their sub-layer no longer repeats `gl-`
  (`gl-route-<id>-endpoints-circle`).
- **The user's position shows as a dot again.** The marker icon was a `<div>`, which the SVG-only
  allow-list applied to marker icons removed: the marker was empty, and only the accuracy circle
  showed — nothing at all above 1 000 m of accuracy. The icon is now an SVG circle.
- **`geoleaf:map:ready` is dispatched once per map.** The MapLibre adapter dispatched it on the
  engine's `load` and the boot's reveal dispatched it again: every subscriber ran twice per boot.
  The first of the two now announces it, the second is silent for that map; several maps still
  each get their own.
- **A map destroyed during the boot ends quietly.** The layer loads still in flight logged one
  « Failed to load layer » error each (5 to 19 per destroy): an interrupted load is logged at
  `debug`. A destroy from a `geoleaf:app:ready` listener no longer lets the layer manager mount
  on the destroyed map (« map is not ready »).
- **`Core.destroy()` stops the GPS watch.** Geolocation kept watching after the map was gone, and
  `GeoLeaf.Geolocation.getState().active` stayed `true`.
- **On a phone, the basemap credit no longer covers the scale and the branding line.** The
  credit opens expanded at load (as the providers' terms ask) and spans the whole bottom edge of
  a phone; until the first drag it covered the bottom-left controls. While it is expanded, the
  bottom-left corner now moves up by its measured height.
- **A control placed top-right clears the secondary theme bar and the right-hand tab strip.**
  A scale (or any control) configured with `position: "topright"` ran under both.
- **Labels that were hard-coded now follow the page's language.** The filter panel's search
  buttons (« Rechercher », « Effacer ») and its category expand arrow (« Déplier ») were written in
  French for every language; the warning for a layer whose default style cannot be found was
  written in English. They come from the dictionaries, in the six languages.
- **Without the `taxonomy` capability, the category field of the filter keeps silent.** It said
  that the visible layers carry no category, which was the wrong cause: there was nothing to read
  them. The French « empty » messages of the panel now say « couches », not « layers ».
- **French guillemets no longer leave a lone « at the end of a line.** The iOS install sheet
  uses a narrow no-break space inside the guillemets.
- **The language and palette choices open inside the screen on a phone.** Both lists used the
  desktop anchor (to the left of the right-hand tab strip) in the mobile toolbar too, which sits
  on the left edge: they opened off the screen (x = −156 and −146 on a 412 px phone). In the
  mobile toolbar they now open to the right of the bar.
- **The language and palette buttons are honest disclosures.** They announced a menu
  (`role="menu"`, `aria-haspopup="menu"`) without its keyboard contract. They now carry
  `aria-expanded` and `aria-controls`; the list is a labelled group of plain buttons, inserted
  right after its button, and the focus lands on the active entry when it opens. Escape closes it
  and returns the focus to the button; one list is open at a time.
- **The keyboard stays inside the side panel, whatever its title holds.** The shared focus trap
  counted the `<use href>` of the SVG glyph that `taxonomy` draws in the panel's title as a
  focusable; it became the last one, Tab was never wrapped, and the tabulation left the panel.
  Links are now matched as `a[href]` / `area[href]`, SVG elements are left out, and a focus that
  fell to `<body>` is brought back into the surface.
- **Showing the QR code keeps the keyboard in the share dialog.** The focused « Show the QR
  code » button was disabled then hidden, and the focus fell out of the dialog. The focus now
  moves to the copy button first.
- **Escape closes the image viewer only.** Opened over the side panel, the viewer and the panel
  both listened to Escape, and one press closed both.
- **The theme toggle answers the mouse and the finger.** MapLibre turns the pointer off on its
  control corners and back on only for its own controls; GeoLeaf's controls did not get it back, so
  a click or a tap on the theme toggle fell through to the map — only the keyboard worked. Every
  GeoLeaf control (`.geoleaf-ctrl`) receives the pointer again, and so does the branding overlay,
  whose own stylesheet switched it off in the bottom-left corner.
- **A removed control leaves the map.** `GeoLeaf.Branding.destroy()`, and the teardown of the theme
  toggle and of the geolocation button, left their element on screen: the adapter's `onRemove` did
  nothing. It now detaches the element.
- **`GeoLeaf.Branding.init()` called twice keeps one overlay.** The second call replaces the first
  instead of stacking another one on top.
- **Proximity goes with the filter.** With `modules.filter.enabled: false`, the proximity button
  stayed and still filtered the map. It is gone, and `GeoLeaf.Filter.proximity.toggle()` returns
  `false` and sets no filter while the filter is switched off.
- **Resetting the filter clears the proximity.** `GeoLeaf.Filter.reset()` and the panel's
  « Reset » button cleared the panel's controls only: a proximity placed from the toolbar stayed
  applied, the map stayed filtered and the proximity button stayed lit — a second press on it was
  the only way back to « everything visible ». Both now clear the proximity too (circle, marker,
  centre), and the button switches off.
- **A one-photo gallery opens the image viewer.** The magnifier showed on the image, and a click
  opened nothing: the viewer was wired only for galleries with thumbnails, that is more than one
  photo. It now opens on the single photo too.
- **One title per mobile sheet, and the legend open there.** Below 1 440 px, the Layers and
  Legend sheets showed their title twice — the sheet's, then the moved panel's own header — and
  a legend configured with `collapsedByDefault` arrived folded. The moved panel's header is hidden
  in the sheet, as the filter panel's already was, and the legend is shown open, as the wide-screen
  side panel already did.
- **A long feature name is readable in full in the side panel.** The title held one line and
  ended in an ellipsis: on a phone the full name was readable nowhere. It now wraps.
- **A fixed brand palette applies without a selector.** `modules.theme-palette` with
  `enabled: false` and `default: "green"` — fix the accent colour, offer no choice — left the
  interface orange: the `enabled` key also decided whether the capability registered at all.
  `enabled` now governs the selector button only; the configured `default` palette always
  applies. `GeoLeaf.Introspection.getCapabilityStatus("theme-palette").enabled` is therefore
  `true` whenever the capability is embarked; `GeoLeaf.ThemePalette.isEnabled()` still says
  whether the button is offered.
- **A persistent toast no longer waits behind temporary ones.** The two budgets were already
  counted apart, but the queue stopped at its head: five `info` toasts made a persistent one wait
  about 3 s for them to fade, its own budget free. Each budget is now served on its own.
- **Toast calls return what their contract says.** `GeoLeaf.Notifications.*` return the caller's
  own toast when it is on screen, `null` when it is not (refused, or waiting for a slot), and
  `undefined` when nothing can render it. With `modules.toast-renderer.enabled: false` they used
  to return `null` and pile the message in a queue nothing would drain; they now write it to the
  console, like `GeoLeaf.notify`, and queue nothing.
- **A stopped offline download says « cancelled », and only that.** Stopped while its resources
  were downloading, the download also announced `geoleaf:cache:completed` with a full summary,
  after `geoleaf:cache:cancelled`; the cache manifest was then rewritten from a stopped run. A stop
  now emits `geoleaf:cache:cancelled` alone, resolves to `{ cancelled: true }`, and leaves the
  manifest of an earlier download as it was.
- **`offline` without `pwa` in the bundle is refused at boot, and said.** The offline engine was
  started on `modules.pwa.enabled` alone: a hand-written manifest embarking `offline` without
  `pwa` ran the engine, the banner and the outbox with no service worker — reopened off-network,
  the page did not exist. The engine is no longer started, and an error names the cause and the
  remedy: embark `pwa` with `offline`. Switched off by the configuration (`modules.pwa.enabled:
false`), it stays unstarted silently, as before.
- **The sync strip no longer says « everything sent » beside a capture set aside.** With nothing
  owed and one entry in quarantine it read « Tout est envoyé · 1 bloquée(s) »; it now reads
  « Rien en attente » (new key `ui.sync.none_pending`, six languages).
- **« Synchroniser » says when the retry delay holds the writes.** A pass that attempted nothing
  because every owed write was still in its retry delay changed nothing on screen; the strip now
  says « nouvel essai programmé » (new key `ui.sync.retry_scheduled`, six languages).
- **The Android install prompt is no longer a second page header.** It declared
  `role="banner"`, the landmark of the page header; it is now a named `complementary` region, like
  the iOS sheet.
- **`getCapabilityStatus()` says what can run.** A capability's `enabled` now also requires
  every capability it declares in `dependencies` to be embarked and enabled: `offline` read
  `enabled: true` while `pwa`, switched off or absent, kept its engine down. The reason is read
  from `pwa`'s own line and from `getCapabilitySchema("offline").dependencies`. Only `offline`
  declares a dependency today.
- **A permalink keeps what the page cannot read.** Opened without the `filter` capability, a link
  carrying a filter lost it in silence, and the first write of the address dropped its
  parameters: recopied, the link had lost its filter for good. The loss is now logged, like the
  theme's, and the parameters no capability reads (`gl_f.<id>`, the by-kind filter slots, and
  `gl_theme` without a theme selector) are carried over by every write of the address — and the
  address is rewritten with them as soon as the loss is known, so a link copied before any
  gesture keeps them too.
- **`GeoLeaf.getPerformanceMetrics()`, `getRuntimeMetrics()` and `resetRuntimeMetrics()` exist.**
  Documented and shipped, they were mounted by their module at its own evaluation — which the
  bundle's chunk order runs before the `GeoLeaf` namespace exists — and so were absent from every
  bundle. They are now mounted with the namespace. `GeoLeaf.boot({ onPerformanceMetrics })` was
  not affected.
- **No more empty band across the top of a tilted map with terrain.** Tilted over a continent
  (zoom 4 or so — a profile framed on a large extent opens there), the engine's terrain drew
  nothing past a distance, leaving a band of empty background at the top. The terrain is now put
  on from zoom 6 only, in both activation modes: below, the map stays tilted, flat, and covers the
  screen; the terrain comes as the camera rests at zoom 6 or deeper, and goes as it comes back.

---

## `@geoleaf-plugins/connector` 1.5.0 - 2026-11-24

Published without a core release: `@geoleaf/core` stays at 3.20.5.

### Added

- **A second token contract: an access token and a single-use refresh token**
  (`@geoleaf-plugins/connector` 1.5.0). The `auth` mode expected `{ token, expiresIn }` and a
  renewal at `POST {endpoint}/refresh` with the token as `Bearer`: a server answering in the shape
  of OAuth 2 (RFC 6749 §5.1) could not plug in — the sign-in failed on "missing token or
  expiresIn". `auth.contract: "pair"` reads `{ access_token, refresh_token, expires_in,
refresh_expires_in? }`, renews by posting `{ refresh_token }` to `auth.refreshEndpoint`, and
  signs out by revoking the refresh token at `auth.revokeEndpoint` when one is set — after erasing
  the session, whatever the server answers. The access token is held in memory only. Because the
  refresh token is single-use, renewals are serialised per device across tabs
  (`navigator.locks`), the token is re-read from storage under the lock, and the new pair is shared
  with the other tabs (`BroadcastChannel`). The default contract is unchanged.
- **The login form can be mounted in an element of the host** (`@geoleaf-plugins/connector`
  1.5.0). `auth.ui` takes an object: `mount` (an element, or a function called when the window
  opens) renders the same form in a side panel or a drawer, without backdrop or page-wide focus
  trap, and `onDismiss` is called on `Escape` or the close button. `notice` shows a warning above
  the fields, and `reloadOnSuccess` reloads the page after a sign-in. `auth.ui: true` is still the
  modal.
- **A refusal carries its code and its wait** (`@geoleaf-plugins/connector` 1.5.0). `AuthError`
  gains `code` — the problem's `code` member, or `error` (RFC 6749 §5.2) — and `retryAfter`, read
  from the `Retry-After` of a `429`; the login window keeps its button disabled that long, with a
  countdown.

### Changed

- **The password leaves the field as the request leaves** (`@geoleaf-plugins/connector` 1.5.0). It
  was emptied only when the sign-in failed.
- **A `429` on sign-in is worded "Too many attempts"** (`@geoleaf-plugins/connector` 1.5.0),
  instead of "Authentication failed (429)".

## [3.20.5] - 2026-11-19

Published with `@geoleaf-plugins/offline-ui` 1.7.3.

### Fixed

- **An update applied too early no longer reloads the page minutes later.** A new version of the
  application waits, and `GeoLeaf.PWA.applyUpdate()` applies it: the new service worker takes
  over and the page reloads. Measured in Chromium, a gesture made within a fraction of a second
  of the announcement, while the page still boots, sometimes never activated the new worker:
  the browser forced the activation about five minutes later, and the page then reloaded by
  itself, under a user who had moved on. A gesture made within three seconds of the
  announcement is now held back until then and passed on once, which closed the window in the
  measurement. And if the new worker takes the page more than ten seconds after the gesture was
  passed on, the page is no longer reloaded: `geoleaf:sw:update-waiting` is emitted again,
  `isUpdateWaiting()` stays `true`, and the next `applyUpdate()` reloads at once.
- **`@geoleaf-plugins/offline-ui` 1.7.3 — the « Reload » button is given back.** When the core
  announces the same update again, the banner already on screen enables its button again,
  instead of leaving the one disabled by the first click.
- **« See more » is no longer offered when the side panel has nothing to show.** The popup
  linked to the side panel as soon as the layer declared a reading for it, even when no field
  was sent there — no field of the `attributes` block naming the `sidepanel` surface, an empty
  legacy `sidepanel` list, a list whose fields are all `hidden`, or a `layout` override with no
  field. The link opened an empty drawer. It is now rendered only when the side panel would show
  at least one field.

---

## [3.20.4] - 2026-11-19

### Fixed

- **A profile mounted again after its styles changed paints the new styles.** A host that
  unmounts and mounts the same profile without reloading the page (`GeoLeaf.mount` / `unmount`)
  receives a new bundle when a style changed on the server — the new `data.profileVersion`
  makes the request reach it. The style loader still read the style built at the first mount,
  kept in a cache it consults before the bundle's documents, so a changed colour only showed
  after a page reload. A new bundle of a profile now replaces what the previous bundle of that
  profile carried: the next load rebuilds each style from the new document, still without a
  request, and a style the new bundle no longer carries does not survive it. A remount with an
  unchanged bundle paints the same styles, without a request; another profile's styles, and the
  styles a profile loaded without a bundle (`debug: true`), are kept as before.

---

## [3.20.3] - 2026-11-18

### Fixed

- **A layer born empty is valid against the layer schema.** A layer whose features the host writes
  itself (`Layers.setData`) is declared with an empty collection,
  `"inlineData": { "type": "FeatureCollection", "features": [] }`, which makes it exist at boot
  without any request. The loader has always created such a layer, but `layer-config.schema.json`
  refused the key, and the same file without it was valid but never created: no form of the layer
  was both loaded and valid. The schema now admits that empty collection, and only it — a value
  that is not a `FeatureCollection`, or a collection that carries features, is still refused,
  since features frozen into a profile are what `dataFile` exists to avoid. Nothing changes in
  the code that loads a layer.

---

## [3.20.2] - 2026-11-18

### Fixed

- **A theme creates the inline layer it shows.** At boot, only the layers the default theme shows
  are loaded; every other one is created when a theme showing it is applied. That second path
  resolved addresses only, so a layer whose data is written inline (`inlineData`) and hidden by the
  default theme was never created, under any theme, and nothing said so. It is now created like
  any other: shown by the theme that lists it, hidden on leaving it, and the data written later
  with `Layers.setData` is displayed. Its payload is handed to the loader as is, never replaced by
  nor stored into the theme cache. Address-backed layers behave as before.
- **A layer a theme shows but that has no source is named.** A layer declared by the profile with
  no source the engine can resolve — no address under `data`, no `dataFile`, no `inlineData` — used to
  wait silently for a registration that never came; a warning now names it.

---

## [3.20.1] - 2026-11-17

### Fixed

- **A remounted application creates its layers.** On `mount`, `unmount`, `mount` in one page, the
  profile's GeoJSON layers were created before the map's style had finished loading: MapLibre
  refused each source ("Style is not done loading"), the layer was never registered, and `ready`
  resolved on a map without it. A first boot rarely showed it, because the layer's requests gave
  the style time to load; a remount, with everything cached, almost always did, and layers whose
  data is written inline (`inlineData`) were hit even on a first boot. A layer the engine refuses
  while the style is loading now waits for the style and is created then — including when a
  default basemap reloads the style at start. A layer the engine accepts is created at once, as
  before: nothing waits behind sources or tiles still in flight. A layer that still fails to load
  is logged with its id, as before.

---

## [3.20.0] - 2026-11-17

Published with `@geoleaf-plugins/editor` 1.6.3, `measure` 1.0.14, `geocoding` 1.1.5, `isochrone`
1.0.3, `offline-ui` 1.7.2, `print` 1.3.7, `connector` 1.4.1 and `@geoleaf/field-renderer` 1.4.4.

### Added

- **A stacking scale of tokens**, from `--gl-z-control` to `--gl-z-window`, plus `--gl-z-signal`.
  GeoLeaf has no stacking root of its own: its toolbar, selectors and panels are inserted next to
  the map, in the host's element, and its windows in the host's `<body>`. Every level now reads a
  token, and all of them but the signals stay under 1050, where common modal dialogs sit. A host
  moves the whole scale or one token; the table is in the UI components guide.

### Fixed

- **A host dialog covers GeoLeaf.** Hard-coded levels — the address search at 1500, the feature and
  filter panels at 1100, GeoLeaf's own windows from 2000 to 20000 — drew over a host dialog at 1055.
  The order between GeoLeaf's surfaces is unchanged. The boot veil, the notifications and the
  update and install banners stay above everything.
- **A host's bare `div { color }` no longer repaints GeoLeaf's text.** The scale dropped from
  17:1 to 1.2:1 contrast, the credit line from 4.7:1 to 1.2:1. The host guard hands the colour of
  GeoLeaf's text back to its own layers; a host rule that names a GeoLeaf class still applies.
- **The plugins' and libraries' windows and banners** (print, offline cache, form and photo viewer,
  login, update banner) and the address search read the same scale, with a fallback value.

---

## [3.19.1] - 2026-11-16

### Fixed

- **A profile mounted after another gets its own icons.** The profile's SVG sprite was inserted
  into `document.body` and stayed there when its application was unmounted; the next mount — of
  another profile, on the same page — saw a sprite already present, skipped its own, and its map
  drew no POI icon at all while the console reported each missing symbol. The sprite now goes
  with the application that injected it: `unmount()` removes it, and a sprite still on its way at
  that moment no longer lands in the next application's page. A sprite root the host put there
  itself is left alone. `Core.destroy()` alone, which is not an unmount, still keeps it.
- **`onPerformanceMetrics` and `getPerformanceMetrics()` report the boot that just ended.** The
  startup mark and the `geoleaf:startup-total` measure were posted after `geoleaf:app:ready`,
  whose metrics reader runs synchronously: `startupTotalMs` and `timeToMapReadyMs` read `null` on
  the page's first boot, then the previous boot's figures on every remount. They are now posted
  before `geoleaf:map:ready` and `geoleaf:app:ready`.

---

## `@geoleaf-plugins/routing` 1.1.0 · `@geoleaf-plugins/navigation` 1.0.4 - 2026-10-31

Published without a core release: `@geoleaf/core` stays at 3.19.0.

### Added

- **`GeoLeaf.Routing.configure({ endpoint, query })`** (`@geoleaf-plugins/routing` 1.1.0). The plugin
  could not reach an engine protected by a key: `endpoint` is a served profile value, and nothing
  else could carry a parameter. A host now gives the address and the parameters at runtime, on the
  same terms as `GeoLeaf.Isochrone.configure()`: validated whole, and a refusal names the field,
  never its value. A provider factory receives these parameters as its second argument.

### Fixed

- **Guidance no longer freezes at the first intermediate stop** (`@geoleaf-plugins/navigation`
  1.0.4). Nothing released a stop: past the first one, guidance kept counting down but never
  reached `arrived` and no longer detected leaving the route. A stop is now left with a Continue
  button, or by driving away from it.
- **A driver can stop guidance.** A session hid the application and offered no way out. It now
  shows a Stop guidance button, which reads Finish once the destination is reached, and says that
  it is.
- **A refused recomputation is shown.** Its reason was emitted and never displayed: while off route,
  the banner kept counting down without saying that no new route was coming.
- **An intermediate stop no longer reads "Arrival"** in the banner, and the distance no longer goes
  from "1 km" to "1000 m" to "950 m".
- **"No route" is said as such with Valhalla** (`@geoleaf-plugins/routing` 1.1.0). Valhalla answers
  it with an HTTP 400, which the panel reported in the sentence of a refused key.
- **A stop far from any road is reported.** The engine attaches it to the nearest road and answers a
  success; the panel now says so instead of showing the total. The route stays drawn.
- **The panel writes distances with the separator of the interface language.**

---

## [3.19.0] - 2026-10-23

### Changed

- **The built-in basemaps no longer join a profile's.** `street`, `topo` and `satellite` were
  registered on every `Baselayers.init`, before the profile's basemaps: a profile that declared
  two offered five, the built-in three with their English labels — among them an imagery served
  from a third-party host the profile had not chosen. They are now registered only when the
  profile declares no basemap. **An integrator who relied on them without declaring them, next to
  basemaps of their own, must now declare them.** A declared entry named `street`, `topo` or
  `satellite` that brings no `url`, `tiles` or `style` still takes the built-in one's tiles and
  overrides only what it carries (`label`, `apiKey`…). One that brings its own source is taken as
  is: it used to be merged with the built-in one, whose `tiles` won over the declared `url`.
- **Without a `defaultBasemap`, the first declared basemap is active.** The boot fell back to
  `street`, which a profile that declares its basemaps no longer has. The configuration guide
  already said "the first of the list".

### Added

- **`themeable`**, a key of a layer's definition. `false` puts the layer out of the themes'
  reach: applying a theme neither hides it for not listing it, nor changes its visibility or style
  when it lists it. For a technical layer whose visibility no theme decides — a clustering support,
  a computation layer — that a theme switched off for not listing it, and that nothing switched
  back on when it had no row in the layer manager. Absent or `true`, nothing changes.
- **`--gl-color-scheme`** (`light`, `dark` under `.gl-theme-dark`), read by the layer manager's
  selects as their `color-scheme`, so that the browser draws their lists in GeoLeaf's scheme and
  not the host page's.

### Fixed

- **A host page's generic rules no longer repaint GeoLeaf's fields and the basemap credit.** Every
  GeoLeaf rule lives in a `gl.*` cascade layer, and an unlayered rule beats every layered one: a
  dark host theme's `select { color: …; background: transparent }` left light text on the layer
  manager's light panel — 1.24:1 for the basemap select and the style selects. The credit
  inherited the host's light text on the engine's half-white box. A new sheet, the only one outside
  the layers, hands the colour and background of GeoLeaf's fields back to GeoLeaf's layers
  (`revert-layer`); a host rule that names a GeoLeaf class, and `gl.overrides`, still apply. The
  credit now carries the engine's link colour, and the basemap select its own colours.
- **`@geoleaf-plugins/table` 1.2.2.** The layer selector's two placeholders were hard-coded in
  English, in an otherwise translated table: they now come from the plugin's dictionaries, with a
  new key, `ui.table.no_visible_layer`, in its six languages. And the panel no longer covers the
  host page's dialogs: it sat at `z-index` 1100, above the 1050 of common modal dialogs, so a record
  opened from a table row had its bottom hidden. It now reads `--gl-z-table-panel` (default
  `--gl-z-panel`, 1040), and its export menu `--gl-z-table-panel-overlay` (default
  `--gl-z-panel-overlay`, 1045).

## `@geoleaf-plugins/print` 1.3.6 - 2026-10-23

Published without a core release: `@geoleaf/core` stays at 3.18.0.

### Security

- **The bundled DOMPurify moves to 3.4.17.** `print` ships jsPDF's optional sanitizer in a lazy
  chunk, loaded on the first PDF export. 1.3.5 carried DOMPurify 3.4.16, covered by three
  advisories fixed in 3.4.17: GHSA-cg2g-xh64-v4q7, GHSA-mrv2-3pqr-j5jr and GHSA-c6gr-qvv4-5v3f.
  The plugin's own code is the same as 1.3.5's.

## [3.18.0] - 2026-10-20

### Fixed

- **A queued write no longer follows a profile switch.** The write target of a queued capture was
  resolved from the profile active when the queue drained, and switching profile reloads the page,
  whose first pass sends what the previous page left. A capture made under one profile thus went
  to the `write` target of the other profile's layer of the same id, with that profile's
  credentials and no signal. Or, when the other profile had no such layer, it was set aside as
  `layerNoLongerWritable`. Each capture now carries the profile it was made under, and a pass sends
  only the active profile's. The others wait, untouched — not sent, not set aside, and spending
  nothing of their attempts — until their profile is active again. A capture queued by an earlier
  version carries no profile and is sent as before.
- **A capture is no longer drawn under another profile.** The queue keeps every profile's work,
  and the device store keeps one copy of each entity per layer id, whatever the profile. After a
  switch to a profile with a layer of the same id, that layer showed the other profile's work:
  its creations and edits, restored at boot and read from the device when the layer reads offline,
  and its deletions, replayed on the layer at boot. A layer now draws the active profile's work
  only. A layer that only the other profile's work fills is read as never downloaded, and loads
  from the network. One limit remains: an entity the other profile edited or deleted stays off
  this profile's layer until that edit is sent. A capture queued by an earlier version carries no
  profile and is drawn under every profile, as before.
- **A download no longer takes another profile's downloaded data.** The same device store holds
  what every profile downloaded, one copy per layer id. Two profiles of the same origin declaring a
  layer of the same id over two different sources met there: a complete download under one removed
  what the other had downloaded, the layer then showed the other profile's entities, and a layer
  only the other profile had downloaded read as downloaded and empty instead of loading from the
  network. Each downloaded entity now records the source that served it, and so does the download
  status of each layer: a layer shows, and a download removes, only what its own source served.
  Two profiles over the same source still share what they downloaded. One limit remains: when both
  sources serve an entity of the same id, the last download keeps its copy, and the other profile's
  layer misses that entity until its own next download, which is complete. Data downloaded by an
  earlier version records no source and is shown under every profile, as before.
- **An archived conflict stays with its profile.** `Storage.listConflicts()` listed, and
  `Storage.clearConflicts()` purged, the conflicts of every profile of the origin: a conflict met
  by a write queued under one profile showed under another whose layer merely shared the id, and a
  purge there erased it unread. Both now cover the active profile's conflicts only. A conflict
  archived by an earlier version has no profile and is covered under every profile, as before.
- **Two tabs no longer drain the queue at the same time**, where the browser provides the Web
  Locks API. The same capture could leave twice: the server's answer on `local_id` kept a
  duplicate row from being created, but the capture spent its attempts twice.
- **A profile without the PWA no longer takes the service worker from another profile of the same
  origin.** With `modules.pwa.enabled` off, GeoLeaf unregistered its worker at boot, even when
  another configuration of the same origin — another page, a configuration passed in memory —
  enabled the PWA. That one lost its offline mode on its next load without network. A profile that
  enables the PWA is now recorded in `localStorage["gl-pwa-holders"]`, and the worker is
  unregistered only once no profile holds it. A profile that turns the PWA off still removes the
  worker it had. If that storage cannot be read, the worker is unregistered, as before.
- **After a measurement, dragging the map shows `grabbing` again**
  (`@geoleaf-plugins/measure` 1.0.13). Leaving a distance, area, circle, rectangle, annotation or
  custom tool wrote `cursor: grab` on the map canvas. At rest that looks the same, but it overrode
  the engine's own rule, and the cursor stayed on `grab` while the map was dragged. The tools now
  leave no cursor of their own behind.
- **The editor's strokes follow a palette switch** (`@geoleaf-plugins/editor` 1.6.2). The editor
  takes its stroke colour from the palette's accent, but it watched for a change in a place no
  switch touches: once the editor had started, a new palette never reached its strokes. It now
  listens to `geoleaf:palette-changed`. Light and dark still leave the stroke colour unchanged, on
  purpose: the light theme's accent is a pale interface tone, which a stroke on the map would lose.
- **`@geoleaf-plugins/routing` 1.0.5 and `@geoleaf-plugins/table` 1.2.1** — test comments only.
  A routing test said its fixture-capture script was the only code of the repository that talks to
  a provider; the isochrone plugin's capture script is the second. Four table test comments and
  titles named their module by a path that does not exist (`table/panel.ts` for `src/panel.ts`,
  `table/table-layer.ts` for `src/table-layer.ts`). Both
  packages ship their sources, hence the versions. No runtime change.

### Added

- **`OutboxEntry.profileId`** — the profile a queued capture was made under. Optional: an entry
  queued before 3.18.0 has none, and the database schema does not change.
- **`ConflictRecord.profileId`**, and **`{ allProfiles: true }`** for `Storage.listConflicts()` and
  `Storage.clearConflicts()` — the profile a conflicting write was queued under, and the option
  that reads or purges every profile's conflicts, as `listPendingEdits` does.
- **`FeatureRecord.sourceKey`** — the source a downloaded entity came from (its URL and
  collection). Optional: a record written before 3.18.0 has none, and the database schema does not
  change.
- **`GeoLeaf.Storage.DB.listPendingEdits({ allProfiles: true })`** lists every profile's pending
  edits, each with its `profileId`. Without the option it lists the active profile's only, as
  `getSyncCounts()` and `getSyncStatus()` count them. An export of field work passes the option
  (`@geoleaf-plugins/offline-ui` 1.7.1 does).
- **`profile`, an option of `GeoLeaf.boot()` and `GeoLeaf.mount()`**, decides which profile boots.
  Until now, a profile the user had picked with the profile switcher — stored in the browser for
  the whole origin — won over the `data.activeProfile` of a configuration passed by the
  integrator, while `config` was documented as "applied as-is". `profile` wins over that stored
  choice. Without it, nothing changes, and the documentation of `config` now says so.

### Removed

- **`useSharedCluster`**, from the clustering decision (`ClusterStrategyResult`) and from a loaded
  layer's data. It said whether a point layer joined a cluster shared with other layers, but no
  layer is clustered with another: every clustered layer has its own source, and nothing read the
  flag. The capability's schema descriptions and the configuration guide no longer describe a
  shared cluster.

## `@geoleaf-plugins/isochrone` 1.0.2 - 2026-10-20

Published without a core release: `@geoleaf/core` stays at 3.17.0.

### Changed

- **`@geoleaf-plugins/isochrone` is published with a provenance attestation.** 1.0.0 and 1.0.1
  were published by hand, without one. 1.0.2 goes through the release workflow like the other
  plugins, and the registry carries its signed SLSA provenance. The code is the same as 1.0.1's.

## [3.17.0] - 2026-10-18

### Added

- **Exclusive mode on the adapter: `IMapAdapter.enterExclusiveMode`, `exitExclusiveMode` and
  `isExclusiveMode`.** A tool that takes over the map's clicks — measuring, drawing, picking a
  point — enters exclusive mode; until it exits, the core opens no feature popup on click and its
  hover handlers leave the cursor alone. `enterExclusiveMode("crosshair")` also paints that cursor
  on the map canvas and restores the previous one on exit; without an argument the cursor is left
  as it is. There is no ownership token: tools exclude each other, the last entry wins and any
  exit releases the mode. Until now the only way in was to set an undocumented flag on the engine
  map. The three members are optional, so an adapter written outside the library stays valid
  without them: call them as `adapter.enterExclusiveMode?.(…)`.

### Changed

- **`MapConfig.padding` accepts the object form.** The type was `[number, number]`; it is now
  `[number, number] | { top?, right?, bottom?, left? }`, the two forms the core reads. An edge the
  object omits is `0`. The profile schema still admits an array of three or four numbers, of which
  only the first two are read: the type keeps refusing them.

- **`UIConfig.showGeocoding` is declared**, next to `showPrint` and `showMeasure`. The three are
  aliases of `modules.<plugin>.showButton`, read only when that key is absent — their
  documentation now says so.

- **`@geoleaf-plugins/measure` now requires `@geoleaf/core` 3.17.0 or later**
  (`@geoleaf-plugins/measure` 1.0.12). ⚠️ The peer range moves from `^3.0.0` to `^3.17.0`: a host
  still on 3.16 gets a peer-resolution refusal. Its tools now enter and exit exclusive mode through
  the adapter (`IMapAdapter.enterExclusiveMode`, 3.17.0) instead of setting an undocumented flag on
  the engine map. Nothing changes on screen: while a tool is armed, a click still opens no feature
  popup and the tool keeps its own cursor. On an adapter without exclusive mode the tools still
  work, without it.

- **`@geoleaf-plugins/editor` now requires `@geoleaf/core` 3.17.0 or later**
  (`@geoleaf-plugins/editor` 1.6.1). ⚠️ The peer range moves from `^3.0.0` to `^3.17.0`: a host
  still on 3.16 gets a peer-resolution refusal. An armed editor tool enters exclusive mode through
  the adapter instead of setting an undocumented flag on the engine map, and the layer picker
  stands aside for another plugin's tool by asking the adapter (`IMapAdapter.isExclusiveMode`).
  Nothing changes on screen. On an adapter without exclusive mode the editor still works, without
  it.

- **`@geoleaf-plugins/isochrone` now requires `@geoleaf/core` 3.17.0 or later**
  (`@geoleaf-plugins/isochrone` 1.0.1). ⚠️ The peer range moves from `^3.15.0` to `^3.17.0`: a host
  still on 3.15 or 3.16 gets a peer-resolution refusal. Picking a point on the map now holds the
  crosshair and keeps a click from opening a feature's sheet through the adapter
  (`IMapAdapter.enterExclusiveMode`), and the plugin no longer reaches the engine map at all.
  Leaving the picking now always releases exclusive mode: it no longer hands it back to a tool
  that held it before, since tools exclude each other. On an adapter without exclusive mode the
  picking still works, without the crosshair and without that guard.

### Fixed

- **Three public subpaths of `@geoleaf/core/capabilities/*` can be imported.**
  `capabilities/legend/public-api`, `capabilities/pwa/public-api` and
  `capabilities/filter/engine/index` shipped their declarations but no module: since 3.0.0,
  `import { Legend } from "@geoleaf/core/capabilities/legend/public-api.js"` type-checked, then
  threw `ERR_MODULE_NOT_FOUND`. The three modules are now emitted, with the exports their
  declarations announce (`Legend`, `PWA`, and the ten filter-engine functions). The packaging check
  now refuses any published declaration that exports a value without its module. The type-only
  modules under the same subpath (`*/types`) are unchanged: `import type` from them works, as
  before.

- **The documentation of `IMapAdapter.addGeoJSONLayer` names members the adapter has.** It sent
  the reader to `setLayerVisibility()`, which the contract does not declare: a layer is shown and
  hidden by `showLayer()` / `hideLayer()`. It also said the data was validated by the adapter; it
  is handed to the engine's GeoJSON source as it is.

### Removed

- **`IMapAdapter.createClusterGroup`, without a deprecation period.** ⚠️ It was a REQUIRED member
  of the adapter contract, so removing it in a minor release breaks semver for TypeScript code
  that calls it. We accept this on purpose. An adapter written outside the library may keep the
  method, which nothing in the library calls. No caller is known, and the group it created was
  registered at rank 100 but drawn on top of the style as it stood, so its rank did not say where
  it was drawn. To cluster a layer, pass the `cluster` option to `addGeoJSONLayer`; that path is
  unchanged. The internal POI cluster renderer that only this member reached goes with it.

## [3.16.3] - 2026-10-17

### Fixed

- **A layer's `attribution` option is shown.** `GeoLeafLayerOptions.attribution` was declared by
  the adapter contract, documented as shown in the attribution control, and read by nothing: a
  credit passed to `addGeoJSONLayer` never appeared. It is now set on the layer's source, and the
  engine's attribution control shows it.
- **A `map.padding` object naming only some edges frames the map at start-up as a theme view
  does.** The start-up handed the object through as declared, and the adapter reads four edges
  only when `top` or `bottom` is a number: `{ "left": 320 }` started the map with no padding at
  all, while a theme framing its `view` kept the 320 pixels. Both now read `map.padding` through
  one function — each edge it names applies, an edge it does not name is `0`; the array form
  `[horizontal, vertical]` is read as before.
- **The profile schema accepts `ui.showPrint`, `ui.showMeasure` and `ui.showGeocoding`.** The
  toolbar has always read them, as fallbacks of `modules.print.showButton`,
  `modules.measure.showButton` and `modules.geocoding.showButton` read only when the module key is
  absent — but `ui.schema.json` refused them, so an editor validating a profile through its
  `$schema` called a working profile invalid. They are declared as those aliases, and the profile
  types generated from the schemas (`@geoleaf/core/schemas`) carry them. Nothing changes at run
  time; a new profile should still write the module key.
- **The side panel's theme toggle is not posted a second time into the mobile toolbar.** The guard
  meant to find a toggle already there looked for a variant no button carries, and only the
  panel's own reference kept the duplicate out. It now looks for the toggle itself — and not for
  any mobile button: the language switcher and the palette post theirs into the same toolbar.

### Removed

- **The theme applier's fit on the layers' extent, which could no longer run.** It was armed by
  an internal `fitBounds` option no caller passed and by a constant set to `false`, and even
  re-enabled it would have found nothing to fit — the layer loader records no extent. Themes frame
  the view they declare (`themes[].view`, 3.15.0). No public option changes; the profile key
  `performance.fitBoundsOnThemeChange` was already refused by the schema.

### Security

- **Map credits are cleaned before they reach the attribution control.** A basemap's `attribution`
  (profile) and a layer's `attribution` option go through one sanitizer: inline formatting (`a`,
  `span`, `strong`, `em`, `b`, `i`, `br`) and links whose URL is accepted are kept — a kept link
  opens in a new tab with `rel="noopener noreferrer"` —, any other markup becomes text. MapLibre
  cleans too, but the peer range admits every 6.x, and up to 6.10 its attribution control cleaned
  by blocklist then re-injected the result through `innerHTML`. A credit that relied on other
  markup (an image, a paragraph) now shows as text.

## [3.16.2] - 2026-10-16

### Fixed

- **A basemap that displays is no longer reported as missing something** (`@geoleaf/core`
  3.16.2). Loading a profile warned `basemaps.<id>: "url" or "style" is required` for every
  basemap carrying neither — yet the basemap registry has always drawn more than that: a basemap
  made of `tiles` alone, `type: "maplibre"`, and the four types configured by their own block,
  `image`, `hillshade`, `wmts` and `wms`. Those basemaps displayed, and the console said
  otherwise. The check now asks exactly what the registry accepts, through the same test; it
  still warns for an entry with nothing to draw, an empty `tiles` list or an unknown type, and
  its message names the four ways to be drawable. Unchanged for a host: no API, configuration
  key or event is added or removed.

- **Asking again for the active basemap cancels a switch still waiting** (`@geoleaf/core`
  3.16.2). A basemap asked while the map's style loads waits for it. Basemap A active, B asked
  in that window, then A asked again: the second request returned on « already active » and left
  B waiting — and B applied when the style got ready, against the last choice. The active
  basemap asked again now supersedes any waiting switch, as any other request does.
  `setBaseLayer()` says it: the last call wins. Unchanged for a host: no API, configuration key
  or event is added or removed.

- **A basemap asked while the style updates no longer makes MapLibre throw** (`@geoleaf/core`
  3.16.2). A basemap asked while the map's style is not loaded waits for it, and wakes on the
  engine's `styledata`, `sourcedata` or `idle`. MapLibre 6.7.0 fires one `sourcedata` from
  inside its own style update — when layers hidden for a frame are shown again — and the waiting
  basemap replaced the style right there, under the engine's loop:
  `TypeError: Cannot read properties of undefined (reading 'used')`, uncaught, out of the render
  loop. The gesture was ordinary: a theme that shows layers, then a basemap picked at once. The
  waiting basemap now applies right after the engine's emission, in a microtask — still before
  the next frame — and a request that came in between wins. Unchanged for a host: no API,
  configuration key or event is added or removed.

- **Going back to a vector basemap while another one downloads finishes the switch**
  (`@geoleaf/core` 3.16.2). Vector basemap A shown, B asked and its style still downloading, A
  asked again: A's style aborted B's download and, once through, equalled the style the map
  held — MapLibre 6.7.0 then applies nothing and emits nothing, no `style.load`. The active
  basemap read A, but `geoleaf:basemap:change` was never emitted, and whatever A puts on when it
  lands was skipped. The switch is now finished when the style has passed through and the live
  style has the shape it rendered; a style the engine refuses finishes nothing. Unchanged for a
  host: no API, configuration key or event is added or removed.

## [3.16.1] - 2026-10-15

### Added

- **The zones reachable from a point within a given time: `@geoleaf-plugins/isochrone`**
  (`@geoleaf-plugins/isochrone` 1.0.0, first publication). A new MIT plugin, mounted as
  `GeoLeaf.Isochrone` and configured under `modules.isochrone`. It asks a routing engine for the
  zones reachable from a point — placed on the map, or the user's position read from the core's
  GPS — by car, on foot or by bike, one zone per duration, and draws them as a stack the user
  reorders, recolours, hides and removes from a floating window, every action with a named
  button. The plugin computes nothing itself: the built-in provider asks a Valhalla instance,
  by default a shared public server with no guarantee, which stops at 60 minutes; an
  application in service declares its own `endpoint`, `https://` only. A key is never written in
  a profile: it is given at runtime, `GeoLeaf.Isochrone.configure({ endpoint, query })`, and kept
  out of the plugin's own traces. The zones live strictly between `modules.isochrone.zIndex` and
  the next rank, among the profile's layers, and move on the map through
  `IMapAdapter.setLayerZIndex` (3.15.0). Peers: `@geoleaf/core` 3.15.0 or later, `maplibre-gl` 6. The plugin's README lists every key, member and failure reason.

### Fixed

- **A GPS measurement no longer switches off a GPS the user had switched on**
  (`@geoleaf-plugins/measure` 1.0.11). The GPS tool read whether the core's geolocation was on
  from a field the core has never exposed: it always answered no, so the tool always clicked the
  core's geolocation control — and that click toggles it. Started with the GPS already on, a
  measurement switched it off, and the measurement then stopped itself, since it follows the
  GPS being switched off from outside. The tool now reads the core's state through
  `@geoleaf/host-runtime`'s shared GPS seam: it switches the GPS on only when it is off, and off
  on leaving only when it switched it on. Unchanged for a host: no API, configuration key or
  event is added or removed.

- **« Your position » in the routing panel routes from the user's position**
  (`@geoleaf-plugins/routing` 1.0.4). The button always answered that the position was not known
  yet, whatever the GPS: the plugin read the core's geolocation state under three names the core
  has never exposed. It now reads it through `@geoleaf/host-runtime`'s shared GPS seam: it uses
  the fix the core holds, and when the GPS is off it switches it on — through the core's own
  control, the only path that asks for the permission — and waits for the first fix, 20 s at
  most. Three answers stay distinct: geolocation unavailable or turned off by the profile; the
  permission refused, read through the Permissions API; no fix. A second press while a fix is
  awaited is ignored. Unchanged for a host: no API, configuration key or event is added or
  removed.

- **A write no longer makes the engine report the icons it names as missing**
  (`@geoleaf/core` 3.16.1). Since 3.16.0 a point layer created empty and filled afterwards
  draws its icons — and MapLibre logged, once per image the write named,
  `Image "<id>" could not be loaded. Please make sure you have added the image before it is
needed with map.addImage()…`. Nothing was missing on screen: the features reach the source
  carrying their `symbolId` before the images are registered, the engine asked in between,
  and got them a moment later. It showed whenever a write left before the profile's sprite
  had been registered — a first `GeoLeaf.Layers.setData` sent as soon as the map is ready,
  typically — and for `GeoLeaf.GeoJSON.updateLayerData`, `addFeature` and `mergeFeatures`
  alike. The map now carries a missing-image resolver
  (`map.setMissingStyleImageResolver`): asked for one of the profile's icons, it waits for
  the sprite and registers it, so the engine gets every image in its first answer and has
  nothing to report. Unchanged for a host: `properties.symbolId` is written as in 3.16.0,
  and no `geoleaf:` event is added or removed. Three things to know. An icon the sprite does
  not hold is still reported, as before. While the sprite is on its way, the points of that
  layer are drawn WITH their icons when it lands instead of bare first — bounded to five
  seconds, after which they are drawn bare and the icons follow as in 3.16.0. And the map
  holds a single resolver: a host that sets its own on the native map replaces this one.

## [3.16.0] - 2026-10-12

### Added

- **`geoleaf:filters:applied` says why the pass ran: `detail.reason`** (`@geoleaf/core`
  3.16.0). Since 3.15.0 an active filter judges a layer again each time its store is written
  (`geoleaf:layer:updated`), and `geoleaf:filters:applied` is emitted at the end of that pass
  as at the end of any other — although the filter itself has not changed. The event carried
  an empty detail, so a listener could not tell the two apart. It now carries
  `{ reason: "filter" | "data" }`: `"filter"` when the filter was applied — Apply, Reset, a
  control of the panel, `GeoLeaf.Filter.applyFilter`, `applyNow`, `reset` — and `"data"` when
  the same filter is replayed because a layer was written. A control touched while a write's
  pass is waiting makes it a `"filter"` pass. `"filter"` does not prove the state differs
  from the previous pass: Apply pressed twice emits twice. Non-breaking — the event fires
  exactly when it did, and a listener that ignores the detail is unchanged; the type of the
  detail in `GeoLeafEventMap` moves from `Record<string, never>` to
  `GeoLeafFiltersAppliedDetail`. **Do not rewrite a layer in answer to `"data"`**: a write
  fires `geoleaf:layer:updated`, which replays the pass, which emits this event again. A host
  that relayed every `geoleaf:filters:applied` to a server search, and wrote the result back
  with `GeoLeaf.GeoJSON.updateLayerData`, looped without end from 3.15.0 on — 22 requests
  every ten seconds, measured. Reload on `"filter"`.

### Fixed

- **A layer created empty hears a click on whatever it is filled with afterwards**
  (`@geoleaf/core` 3.16.0). A GeoJSON layer created with no feature is built with the
  sub-layers of the three geometry families, since nothing says yet what it will hold — and
  its click and its hover were bound to ONE of them, chosen by precedence: the fill. Filled
  later with points (`GeoLeaf.GeoJSON.updateLayerData`, `GeoLeaf.Layers.setData`), the layer
  drew them, turned the cursor into a pointer over whatever lay under them, and never heard
  them: a click on such a point emitted no `geoleaf:feature:click` for its layer, so the
  popup that opened was the one of another layer's polygon underneath. The same layer created
  with a first batch of points worked, which is what made it look intermittent. A layer's
  gestures are now bound to every sub-layer that draws features — fill, extrusion, line,
  circle, icon — through one listener for the whole layer. **What you may see**: a gesture on
  a feature still emits exactly one event per layer, however many sub-layers render it; on a
  layer holding several geometries, the feature reported is the one drawn ON TOP — a point
  lying on a polygon of the same layer answers as the point, where it used to answer as the
  polygon; a point that draws its icon is clickable over the whole box of the icon, not only
  over its circle; a polygon is hovered and clicked on the outer half of its outline too; and
  `geoleaf:feature:hover` no longer says `leave` then `move` when the pointer crosses from a
  polygon's surface to its outline.
- **A layer created with one geometry draws another one it receives later** (`@geoleaf/core`
  3.16.0). A layer's sub-layers were decided once, from its first batch: a layer created
  with points had nothing to draw a polygon with, so a polygon written to it afterwards was
  stored, listed in the table, counted by the filter — and never drawn. Whether a layer could
  hold several geometries therefore depended on what its FIRST batch happened to contain. A
  write that shows a geometry the layer does not draw — a whole collection
  (`GeoLeaf.GeoJSON.updateLayerData`, `GeoLeaf.Layers.setData`) or features added
  (`addFeature`, `mergeFeatures`) — now gives the layer the sub-layers it lacks: built from
  the options the layer was created with, inserted at their place in the layer's stack, with
  its current visibility, zoom range, style and filters, and bound to its click and hover.
  **What you may see**: geometries that were silently absent from the map now appear; a
  layer's sub-layer list (`getLayerRegistry().getSubLayerIds(id)`) may grow after its
  creation. A write only ever adds what is missing. Not covered: a vector-tile layer, and a
  CLUSTERED layer — a clustered source indexes points alone, so lines and polygons written to
  it are still not drawn.
- **Between two layers under a click, the one drawn on top answers — and it alone**
  (`@geoleaf/core` 3.16.0). Each interactive layer under the pointer emitted its own
  `geoleaf:feature:click`, in the order the layers had been CREATED, and the popup shown was
  the last one's: a point lying on another layer's polygon opened the polygon's popup
  whenever the polygon layer happened to be the younger of the two. The core now asks the
  engine which feature is drawn on top at the clicked point, among every interactive layer,
  and only that feature's layer emits. **What you may see — and it removes events**: a click
  on a place where two interactive layers overlap now emits ONE `geoleaf:feature:click`,
  where it emitted one per layer; a listener that relied on the click of the layer
  UNDERNEATH no longer receives it there. What decides is the drawing order, hence
  `zIndex` — a point layer meant to answer over a polygon layer must be drawn above it. A
  layer that is not interactive (`interactiveShape: false`) covers nothing, however opaque;
  neither does a cluster bubble. Hover is unchanged: every layer under the pointer still
  emits `geoleaf:feature:hover`, with the `zIndex` the tooltip ranks by.
- **A point layer created empty draws its icons and its clusters once filled**
  (`@geoleaf/core` 3.16.0). Two things were decided once, at a layer's creation, from its
  first batch — so a layer created with no feature and filled afterwards never got them, and
  a host had to create it with a first feature to work around both. **Icons**: a layer with
  `showIconsOnMap` draws the icon of the points that carry a `symbolId`, which only the
  first load injected, and the sprite's images were registered only when the layer was
  added. A collection written afterwards reached the map bare: discs, no icon — on a layer
  created empty, and equally on a layer loaded with its icons, which lost them at the first
  whole-collection write. `GeoLeaf.GeoJSON.updateLayerData` and `GeoLeaf.Layers.setData` now
  give each point the icon its taxonomy resolves, as the first load does, and register the
  images it names. **Clusters**: a source is clustered or not for good, and the strategy
  answered "no" to a collection holding no point — which an empty one is. A layer that ships
  EMPTY is now clustered when it DECLARES a point geometry (`geometry` or `geometryType`:
  `point`, `multipoint`) and the cluster configuration asks for it. **What you may see**:
  such a layer now shows icons and bubbles where it showed discs; `properties.symbolId` is
  written into the features you pass to `updateLayerData` on an icon layer, as it already
  was into those of a first load. Not changed: a layer that ships empty and declares no
  geometry, or another one, stays unclustered — a clustered source draws points only, so
  guessing would cost the lines and polygons written to it later; data that shows features
  is still believed over the declaration.
- **`addFeature` and `mergeFeatures` give the features they add their icon**
  (`@geoleaf/core` 3.16.0). The unit mutations reach the engine as a diff, by another road
  than a whole-collection write, and that road named no icon either: on a layer with
  `showIconsOnMap`, a feature added through `GeoLeaf.Layers.addFeature` or
  `GeoLeaf.Layers.mergeFeatures` drew a bare disc. Each added feature is now given the icon
  its taxonomy resolves, in the diff sent to the engine and in the store alike, and the
  images it names are registered. Only the features being added are resolved, never the
  whole layer. **What you may see**: `properties.symbolId` is written into the features you
  pass to these two methods on an icon layer.

---

## [3.15.0] - 2026-10-12

### Added

- **The table says when a row is activated: `geoleaf:table:rowActivated`** (`@geoleaf/core`
  3.15.0, `@geoleaf-plugins/table` 1.2.0). A tenth table event, emitted when the user
  double-clicks a row or presses Enter while the row has the focus — the table had no event
  for that gesture, so a host that wanted to open a record from a row had nothing to listen
  to. The name states an intention, not a gesture, and the table opens nothing itself. The
  payload is `{ layerId, featureId, properties }`: `featureId` is the identifier
  `selectionChanged` lists in `selectedIds` (a string, synthetic — `__gl_row_<n>` — when the
  feature has none of its own), and `properties` are the feature's complete properties, as a
  shallow copy holding no DOM node. Like the nine others it goes out on `document` and on
  the map, and is typed in `GeoLeafEventMap`. The checkbox cell and the sort header never
  activate. Non-breaking, with three things an integrator can observe: every data row is now
  a Tab stop (`tabindex="0"`), with a focus ring; **a double-click no longer changes the
  selection** — it used to toggle it twice, which destroyed a multiple selection — and a
  `selectionChanged` subscriber sees two emissions around it, the toggle then the restore;
  and the plugin's peer range on `@geoleaf/core` moves from `^3.0.0` to `^3.15.0`, the first
  core whose event map declares the name.
- **A basemap's relief can follow the tilt of the map: `terrain.activation: "pitch"`**
  (`@geoleaf/core` 3.15.0). A terrain was put on in one way only: by the selection of its
  basemap, when the block declares `default3D` — and the camera was then posted to the block's
  `pitch` and `bearing`, and eased back flat when the basemap was left. A map meant to open
  FLAT and still offer its relief could only be written `default3D: true` with `pitch: 0`,
  which keeps the terrain on at all times: every visitor downloads the elevation tiles, whether
  they ever tilt the map or not. Measured in a browser on such a basemap, a flat map at a
  country-wide zoom: ten elevation tiles requested as the basemap opens.

    With `"activation": "pitch"` the terrain follows the camera. **Flat**, there is no terrain
    and no elevation tile is requested — the source is only declared the first time the terrain
    is put on. **Tilted**, the terrain is put on once the camera comes to rest at
    `activateFromPitch` degrees or more (12 by default), and removed once it comes to rest under
    `deactivateBelowPitch` (half of it by default); between the two it stays as it was, so that
    a camera that stops around one threshold does not flip it at every movement.

    **The decision is taken when a movement ends, never during it.** While a terrain is on, the
    engine keeps a copy of the camera for as long as a movement lasts: a terrain removed then put
    back inside one gesture resumes from that stale copy, and one put on in the middle of an
    animation is given an elevation prepared by an earlier one. The relief therefore comes a
    moment after the gesture is released. Whatever tilts the camera counts — a guidance that
    follows a route included.

    **The camera is never moved in this mode**: not when the terrain comes, and not when the
    basemap is left — it is the visitor who tilted the map, and a basemap switch has no business
    flattening their view. `pitch`, `bearing` and `default3D: true` describe the activation by
    selection and have no role here: the schema REFUSES them next to `"activation": "pitch"`,
    as it refuses the two thresholds without it, and the kernel names them in the log when the
    basemap is registered. A lower threshold that is not under the upper one — which a schema
    cannot express — is reported at start-up and replaced by its default.

    The terrain survives what the engine does to it: a style rebuilt by the engine resets the
    terrain without a word, and it is put back as soon as the style is in place; a basemap
    reached through a style change gets its relief back under a camera that stayed tilted,
    without the engine having to rebuild the style; two basemaps in this mode hand the relief
    over with no write when they read the same elevation source at the same `exaggeration`. A
    profile that declares none
    of the new keys behaves as before, the posted camera included. The published schema and the
    profile types generated from it carry the three keys.

- **A hillshade overlay can follow the relief: `hillshade.onlyWithTerrain`** (`@geoleaf/core`
  3.15.0). A hillshade overlay is always drawn, and reads an elevation source of its own: on a
  basemap whose relief follows the tilt, a flat map would still request elevation tiles, for
  the shading. With `"onlyWithTerrain": true` the overlay is shown only while a terrain is on
  the map, and hidden the rest of the time — hidden, it requests none. A flat map then stays
  exactly what it is without either block; tilted, it gets its relief and its shading together.
  The overlay learns of the terrain from the engine's own `terrain` event, so it follows a
  terrain put on by the selection of its basemap just as well. Without the key nothing changes:
  shading a flat map is a use of its own. A basemap that declares the key without an enabled
  `terrain` never shows its overlay, and is told so at start-up.

- **A basemap can carry its relief shading as an overlay: `hillshade.overlay`** (`@geoleaf/core`
  3.15.0). A `hillshade` block was read on a basemap of `type: "hillshade"` only, where the
  shading is the basemap. On any other basemap it was ignored — although the schema accepts it
  on every entry — and a vector basemap with `terrain` showed its slopes as flat colours, the
  ridge line alone readable. With `"overlay": true` the block is drawn over the basemap, which
  stays what it is: vector, tiles, WMS or WMTS.

    ```json
    {
        "basemaps": {
            "plan-relief": {
                "id": "plan-relief",
                "label": "Plan with relief",
                "type": "maplibre",
                "style": "https://tiles.openfreemap.org/styles/liberty",
                "terrain": {
                    "enabled": true,
                    "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                    "default3D": true,
                    "pitch": 60
                },
                "hillshade": {
                    "overlay": true,
                    "beforeLayer": "waterway_tunnel",
                    "demUrl": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                    "exaggeration": 0.45
                }
            }
        }
    }
    ```

    On an image basemap the shading sits right above the basemap's layer, under the data layers.
    On a vector basemap it is inserted before the style layer the new `hillshade.beforeLayer`
    names — the first water or road layer, so that it covers the land fills and stays under
    water, roads and labels. Without that key, or when the style has no such layer (a warning is
    logged), it goes before the style's first `symbol` layer: the labels stay readable, water
    and roads are shaded too. The block's existing settings — colours, `exaggeration`, direction
    and anchor of the light — apply as they are.

    The overlay follows the basemap: put back after every style change, removed when the active
    basemap declares none, left alone when the next basemap asks for the same one. It reads an
    elevation source of its own, never the terrain's: MapLibre forces a doubled tile size on the
    source it drapes the terrain over, so a shading read from it is one zoom level coarser.
    Measured in a browser over a massif, with both on one basemap: 86 elevation tiles requested
    with two sources, 43 with a shared one. Elevation tiles are not part of the offline
    preparation.

    Nothing changes for an existing profile: `type: "hillshade"` behaves as before, and a block
    without `overlay` is still ignored on the other types. The `tourism` demo profile gains a
    vector basemap, "Plan relief 3D", that shows the three together; its "Satellite" basemap
    takes the relief when the map is tilted (`terrain.activation: "pitch"`).

- **A layer can change rank in place: `IMapAdapter.setLayerZIndex`** (`@geoleaf/core` 3.15.0).
  A layer's rank was given once, when it was added. Nothing in the adapter moved a layer already
  on the map, so putting one above another meant removing it and adding it again — its source
  rebuilt, its data re-tiled. `adapter.setLayerZIndex?.(id, zIndex)` moves a GeoJSON layer to
  where an insertion at that rank would put it now: under the lowest layer of strictly higher
  rank, above those already holding the rank. Its sub-layers move together and in order, and
  the source, its data, the filters, the zoom range, the visibility and the listeners are kept;
  the order obtained crosses a basemap switch. **It answers a boolean, and `false` means nothing
  moved**: an unknown layer, a rank that is not a finite number, a vector-tile layer, a cluster
  group, a layer none of whose sub-layers is in the style, or a layer to go under that is not in
  the style — MapLibre takes a layer out of the drawing order before it notices that one is
  missing, so the adapter looks first and never asks. The caller then removes the layer and adds
  it again at the rank it wants. Asking for the rank a layer already holds answers `true` and
  moves nothing: the layer is not lifted above the layers sharing that rank. **What does not
  follow**: the `zIndex` a layer declares is not rewritten — the layer manager still orders its
  rows by it, and the hover tooltip still arbitrates two overlapping layers by it —, a layer's
  labels do not move with it, and no event is emitted. The member is optional: written
  `adapter.setLayerZIndex?.(id, zIndex) === true`, a call on an older core reads as a refusal.
  `@geoleaf/host-runtime` names it on the adapter a plugin reaches (`HostMapAdapter`).

- **`GeoLeaf.Isochrone` is declared, and `modules.isochrone` is named in the profile schema**
  (`@geoleaf/core` 3.15.0). The namespace `@geoleaf-plugins/isochrone` mounts is an optional
  member of `GeoLeafGlobal`, typed by the plugin through `GeoLeafPluginApis` like every other
  plugin namespace; and the profile schema names the plugin's block, open, so a profile that
  declares it validates. The core reads neither: both exist for the plugin, which lives in its own
  package and is not published yet.

- **A theme can frame the map: `themes[].view`** (`@geoleaf/core` 3.15.0). A theme said what
  the map shows, never where: the extent was the profile's — `map.bounds`, fitted when the map
  is created and again at the reveal — and switching theme never moved the camera. A theme may
  now declare `view`, written like the profile's `map` block: an extent to fit (`bounds`,
  `[[south, west], [north, east]]`), or a point with its zoom (`center` as `[lat, lng]`, and
  `zoom`). The themes schema admits the key, on primary and secondary themes alike. **At
  start-up**, the map opens on the view of the theme the profile starts on, when that theme
  declares one; otherwise on the profile extent, as before. A shared address that carries a
  view still wins. **On a switch**, activating a theme that declares a view moves the camera
  there, without animation and before its layers load, so that a layer loaded by extent asks
  for the area the theme frames; a theme that declares none leaves the camera where it is.
  **What does not move**: under `map.positionFixed` the navigation limit stays the profile
  extent, and the padding stays `map.padding`; a theme view reaching outside that limit is
  named in the console at start-up. `GeoLeaf.ThemeSelector.setTheme(id, { keepView: true })`
  activates a theme without touching the camera — which is what the permalink now does for the
  theme of a shared address, whose own view must hold. A profile that declares no view behaves
  exactly as before. ⚠️ Themes read from a legacy root-level `themes.json`, fetched once the
  map exists, frame on activation only.

- **`--gl-font-family`: the application's font stack, as a token** (`@geoleaf/core` 3.15.0,
  `offline-ui` 1.7.0). The stack was set on the application's root, `.gl-page`. A node put on
  `document.body` sits outside that root and inherited the host page's default instead — a
  serif, in a document that declares none: measured, the share dialog and every toast were
  drawn in Times New Roman. The stack is now declared on `:root` (`system-ui, -apple-system,
BlinkMacSystemFont, "Segoe UI", sans-serif`) and read by `.gl-page`, the share dialog, the
  toasts, the two install banners, the filter panel when it mounts on `body`, and the offline
  plugin's update banner. **A host may override it** to give those surfaces its own font; the
  rest of the interface follows, since `.gl-page` reads the same token.

- **`GeoLeaf.Utils` names five more members, and `GeoLeaf.Core.getMap()` says what it
  returns** (`@geoleaf/core` 3.15.0). `Utils.applyCssText`, `validateUrl`, `getDistance`,
  `Formatters` and `DOMSecurity` are mounted by the kernel and were reachable as `unknown`;
  `Core.getMap()` and `Core.getAdapter()` returned `unknown` and now return
  `IMapAdapter | null`. Types only. ⚠️ `Utils.validateUrl` returns the URL resolved, or `null`
  — not a boolean; and `Utils.getDistance` answers in kilometres.

- **`GeoLeaf.Storage.DB` names eleven more relays, typed from the engine** (`@geoleaf/core`
  3.15.0): `getLayer`, `cacheLayer`, `removeLayer`, `getLayersByProfile`, `getStorageStats`,
  `storeImageLocally`, `getLocalImage`, `getPendingImages`, `updateImageUploadStatus`,
  `bindLocalImage` and `cleanUploadedImages`. They were reachable through the index signature of
  `Storage.DB`, as `unknown` — so a caller declared its own view of them, and that view was
  checked against nothing: a status passed as a string where the engine reads an object went
  unreported once. Types only; nothing changes at run time. `getLayer` now returns the cached
  record instead of `unknown`, and `cacheLayer` declares the `null` profile it has always been
  given by the theme cache.

- **`--gl-color-accent-text`: the accent as a text colour** (`@geoleaf/core` 3.15.0). The
  accent is a fill. Written as a text or icon colour on a surface, it fell under WCAG AA in
  seven theme contexts out of nine — 1.46:1 in the light theme, 2.80:1 with no theme class,
  2.86:1 under the green palette. Each theme and each palette now declares the accent's text
  counterpart, set to reach 4.5:1 on its surface, its muted surface and the accent's own soft
  veil: `#b93b0b` by default and in the light theme, `#fb923c` in the dark theme, `#1d4ed8` and
  `#38bdf8` under the blue palette, `#166534` and `#4ade80` under the green one. The forty-eight
  declarations that wrote the accent as a text colour read it — the active entry of the mobile
  toolbar, of the right panel and of the theme selector, links and counters of the feature
  panel, and their counterparts in `editor`, `measure`, `navigation`, `offline-ui`, `print`,
  `routing`, `connector` and `field-renderer`, which fall back on `--gl-color-accent` under an
  older core. `--gl-color-accent` itself is unchanged: no accent background moves. **What you
  may see**: those texts and icons turn a darker orange in the light theme and a lighter one
  in the dark theme. A host that overrides `--gl-color-accent` should set
  `--gl-color-accent-text` with it, or the text keeps the default orange.
- **`GeoLeaf.<Plugin>` is typed for whoever installs the plugin** (`@geoleaf/core` 3.15.0 and the
  fourteen plugins that mount a namespace: `cog` 1.0.6, `connector` 1.4.0, `editor` 1.6.0,
  `file-import` 1.0.7, `flatgeobuf` 1.0.5, `geocoding` 1.1.4, `measure` 1.0.10, `navigation` 1.0.3,
  `position-share` 1.0.3, `print` 1.3.5, `realtime-layer` 1.0.8, `routing` 1.0.3, `table` 1.2.0,
  `websocket` 1.0.3). The core declared `GeoLeaf.Table`, `GeoLeaf.Editor` and the twelve others
  as `unknown`: reachable, never callable from TypeScript without a cast. Each plugin's
  published declarations now add its API to the `GeoLeafPluginApis` registry those namespaces
  read, and export it as a named type (`TableApi`, `EditorApi`, `CogApi`, `WsApi`…). Importing the
  package is enough; a namespace whose plugin is not installed stays `unknown`. A member the
  plugin does not have is now a compile error, where it was silently `unknown`.
  `PLUGIN_DEVELOPMENT_GUIDE.md` gives the recipe for a plugin written outside this repository.
- **A `range` filter can offer its upper bound** (`@geoleaf/core` 3.15.0). The filter engine
  has always applied `min ≤ value ≤ max`; the panel offered one slider, the lower bound, and
  an upper bound could only come from a host's `GeoLeaf.Filter.applyFilter()`. A field of
  `modules.filter.fields` now declares it — `"bounds": "both"` — and gets two sliders that
  cannot cross, each named for a screen reader in the six languages. One slider stays the
  default: a panel that declares nothing is unchanged.

- **An entry set aside says why, and its exits are announced** (`@geoleaf/core` 3.15.0).
  `GeoLeaf.Storage.DB.listPendingEdits()` now returns `quarantine` — the motive — and
  `quarantineStatus` — the HTTP status of the refusal, when a server answer caused it — on an
  entry in `state: "quarantined"`; both are absent from an entry the queue still holds. The
  motive was only reachable through an internal member, so a host interface could not say why a
  capture was stuck. And a new event, `geoleaf:offline:quarantine-exited`, is dispatched once
  per gesture by `requeueQuarantined()`, `requeueAll()` and `discardQuarantined()`, with
  `exit` (`"requeued"` or `"discarded"`) and the `entries` that left. A gesture that moves
  nothing — a refusal, an empty batch — announces nothing.
- **`GeoLeaf.Storage.prefetchVerdict(url)` — will the offline preparation download this, and if
  not, why** (`@geoleaf/core` 3.15.0). The origin rule of `modules.offline.dataOrigins` was only
  applied during the download, and its refusal was a console warning: an interface offering a
  basemap could not know beforehand that it would be skipped. The member returns `allowed`, the
  `origin` judged and, on a refusal, a `reason` — `undeclared`, `notPrefetchable`, `unparsable`,
  or `engineUnavailable` when no offline engine is wired. A tile URL template is judged on the
  concrete tile the preparation would request. And what a download left out is now kept:
  `preparation.refusedOrigins`, in the result of `cacheProfile()` and in the cache manifest,
  names each refused source with its origin (`TilePreparationTrace`). That result is typed:
  `GeoLeaf.Storage.CacheManager.cacheProfile(profileId, options?)` resolves with a
  `CacheProfileResult`, exported with `CacheProfileOptions` by the sync contract
  (`@geoleaf/core/contracts/sync.contract.js`) — the ambient type gave `unknown` and took no
  options.

- **`GeoLeaf.plugins.registerLazyForAction()` is typed, and its descriptor takes what the
  toolbars read** (`@geoleaf/core` 3.15.0). The member fell into the untyped tail of
  `GeoLeaf.plugins`, although the API reference and a registry warning name it as the way to
  declare a button that must exist before its bundle. Its descriptor refused two fields the
  reference application declares and both toolbars read: `legacyProfileKey`, the visibility key
  read when `profileKey` is absent, and `variant` on the desktop slot. Both are typed now, and
  `legacyProfileKey` joins the published `IModuleUISlot` contract, where five plugins already
  declared it. Nothing changes at run time.

- **The package's front door is typed** (`@geoleaf/core` 3.15.0). `import GeoLeaf from
"@geoleaf/core"` — what every guide teaches — handed over a value typed `unknown`: the import
  compiled, its first dereference did not. The default export is now the namespace under its
  ambient type. `ensureGeoLeaf()` is exported, for a module that mounts a member on the
  namespace; it existed and no entry of the package exported it. And the plugin namespaces the
  core declares (`GeoLeaf.Table`, `GeoLeaf.Editor`…) read a new augmentable interface,
  `GeoLeafPluginApis`: a plugin's own declarations add its member there, and the namespace is
  typed for whoever installs that plugin. A namespace nobody registered stays `unknown`, as
  before. Nothing changes at run time.

- **`map.target` and `map.id` are declared by the profile schema** (`@geoleaf/core` 3.15.0).
  `GeoLeaf.boot()` reads both to find the element that hosts the map, and the guides teach
  them — but the `map` block is closed, so a profile that declared either one failed
  `validate:profiles`. They are now properties of the schema: `target` is the id of the
  element, without `#`, and `id` is its alias, read when `target` is absent. Absent both, the
  boot still looks for `geoleaf-map`. Nothing changes at run time.
- **A profile may declare a vector-tile layer `mixed`** (`@geoleaf/core` 3.15.0). A tile
  source-layer can hold points, lines and polygons at once; declared `geometry: "mixed"`, the
  layer builds a fill, a line and a circle sub-layer over it, each confined to what it draws.
  The value was reachable through `GeoLeaf.Layers.create()` only: both enumerations of the
  layer schema refused it, so `validate:profiles` failed on a layer the engine renders. It is
  now admitted — by `geometry` and by its alias `geometryType` — on a layer that names its
  tiles (`data.vectorTiles.tilesUrl`), and still refused on any other, where it names no
  geometry. The API reference now lists the spellings `Layers.create()` reads beyond the
  profile vocabulary. Nothing changes at run time.
- **`performance.themeBatchSize` is declared by the profile schema** (`@geoleaf/core` 3.15.0).
  The theme applier reads it from the active profile — how many layers of a theme are revealed
  at a time, `6` when absent — and the profile root, which is closed, did not declare
  `performance`: a profile setting the one key the code reads there failed
  `validate:profiles`. The block is declared with that key alone, an integer of at least 1.
  Nothing changes at run time.

- **`GeoLeaf.Editor.cancelDrawing()` — abandon a shape being traced** (`@geoleaf-plugins/editor`
  1.6.0). A shape still in progress — vertices laid, not yet closed — had no public way out:
  `setActiveTool(null)` clears the menu's highlight and leaves the drawing engine armed, so the
  next click added a vertex, and `discardDraft()` only knows a finished shape. The new member
  disarms the tool and removes the vertices already laid, as closing the menu does, and returns
  whether a tool was armed. A finished shape waiting for its form is not touched.
- **A refused sign-in says why** (`@geoleaf-plugins/connector` 1.4.0, typed by `@geoleaf/core`
  3.15.0). The connector's login window read nothing of a refusal but its status: a `403`
  showed "Authentication failed (403)", and a server's motive — a second factor required, an
  account locked — never reached the user or the application. A non-2xx answer declared
  `application/problem+json` (RFC 9457) is now read: the window shows its `detail`, or its
  `title`, under its own message — as text, cut at 300 characters, in the server's language.
  And a new event, `geoleaf:connector:login-failed`, carries `status` and `problem` (`type`,
  `title`, `detail`, and the whole parsed `body`) to the host, for every sign-in that is
  refused or cannot conclude; it is distinct from `:auth-error`, which says an established
  session ended. Optional for the server: a refusal without that body reads as before. The
  server contract (§3.2) says so.

- **The offline window acts on the captures set aside** (`@geoleaf-plugins/offline-ui` 1.7.0).
  Its sync block said how many captures the drain had set aside and offered nothing to do
  about them — the two exits were reachable from the editor's window only, so an application
  without the editor showed a red count and no gesture. Under that block, each motive now has
  its row: how many captures, why, a **Retry** where the core says a retry can work
  (`GeoLeaf.Storage.requeueableReasons()`), and a **Discard**, confirmed, which says how many
  captures go. What a retry left aside because its cause is still there is said, not hidden
  behind the success. Public facade only; the block repaints from what the core announces.

- **« Export the log », from the offline window** (`@geoleaf-plugins/offline-ui` 1.7.0). The
  journal the core keeps — bounded, redacted — was offered to the user by the boot failure
  screen alone; once the application had started it took a console to read it. The offline
  window now ends with a button that downloads `GeoLeaf.Log.exportDiagnostic()` as a JSON
  file. No profile key, nothing added to the boot.

- **`GeoLeaf.PWA.isUpdateWaiting()`, `GeoLeaf.PWA.applyUpdate()` and
  `geoleaf:sw:update-waiting`** (`@geoleaf/core` 3.15.0). The application's updates now wait
  for the user (see _Changed_): the event says a new version is installed and waits, the first
  member reads the same fact at any time, and the second applies it — the new service worker
  takes over, then the page reloads. `geoleaf:sw:update-waiting` is typed in
  `GeoLeafEventMap`; `geoleaf:sw:updated` keeps its meaning, a worker activated.

- **« A new version is ready », a banner in the offline plugin**
  (`@geoleaf-plugins/offline-ui` 1.7.0). It appears when an update waits — at the top of the
  page, without taking the focus — with **Reload**, which applies it, and **Later**, which
  leaves it waiting until the next visit or the next update. No profile key. An application
  that does not embed the plugin offers the gesture itself, with the two members above.

### Changed

- **A focus ring, and a border that is the only sign of a state, are drawn to be seen**
  (`@geoleaf/core` 3.15.0, `offline-ui`, `routing`, `table`, `field-renderer`). The accent is a
  fill: as a ring on the light theme's surface it reaches 1.46:1, where a graphical sign of a
  state is held to 3:1. Eleven outlines wrote it — the tabs of the right panel, the popup's
  action, a toast, the language, palette and profile selectors, the share link, the boot
  failure button, the routing panel's buttons, the gallery's drop target. They read
  `--gl-color-focus-ring`, the token each theme already sets and that the base-layer selector,
  `print` and `offline-ui` already read. Nine form controls remove their outline and mark
  focus by their border alone — the style selects of the layer manager and of the offline
  window, the filter panel's controls, the table's search and select, the routing address
  field, the form inputs, tags and image drop zone of `field-renderer`: that border reads the
  same token. Three borders that are the only sign of a state outside focus — the active
  gallery thumbnail, the active GeoJSON badge, the list row under a drag — read
  `--gl-color-accent-text`. **What you may see**: those focus rings and borders turn from a
  pale orange to the theme's focus blue (`#2684ff` by default). Accent backgrounds, hover
  borders and borders that come with a fill do not move. Under the green palette with no theme
  class, the ring itself went from `#16a34a` (2.86:1 on that surface) to `#15803d`. A host that
  wants its own ring sets `--gl-color-focus-ring`.
- **The boot frames the profile BEFORE it announces the application ready** (`@geoleaf/core`
  3.15.0). At the reveal, the boot emitted `geoleaf:map:ready` then `geoleaf:app:ready`, and
  re-fitted the profile bounds in a 120 ms timer — so a host setting its view at
  `geoleaf:app:ready` saw the view it asked for, then saw it jump back. Measured: a zoom of 9.5
  set at the announcement was read back at 4.23. The order is now: the engine is given its
  container's size, the bounds are fitted — unless a permalink carries a view —, and only then
  the two events leave. Nothing of the boot moves the camera after the announcement. **What you
  may have to change**: code that waited some delay after `geoleaf:app:ready` before touching
  the camera no longer needs to.
- **A layer's entities are pulled only from a declared origin, in a profile that declares**
  (`@geoleaf/core` 3.15.0). The pull of `offline.source.url` applied the origin rule to no
  source: a profile listing its `modules.offline.dataOrigins` still pulled from an origin it had
  not listed. From the first declaration on, a source is pulled when its origin is declared or
  is the page's own; otherwise `pullLayer()` sends nothing and reports
  `refused: "originUndeclared"`, and the offline preparation records it with the layer. Neither
  `cacheable` nor `prefetch` is read — the layer naming its source is the request — so an
  `authenticated` origin is pulled like any other. **A profile that declares no origin is
  unchanged.** ⚠️ A profile that declares origins and pulls a layer from a third-party origin
  it left out must add that origin to `dataOrigins`.
- **The same rule now reaches what a profile names one by one, and the pages a source renders**
  (`@geoleaf/core` 3.15.0). Three resources of the offline preparation took their URL as
  written, third parties included: a layer's direct `url`, a field's `fetchOptions` list and
  the icon sprite (`icons.spriteUrl`). And a pull judged `offline.source.url` once — the pages
  after the first were asked at the URL the server rendered in its `next` link, or at the
  cursor `cursorPath` names, whatever its origin. In a profile that declares
  `modules.offline.dataOrigins`, all of them now obey the entities' rule: a declared origin or
  the page's own, nothing else. A resource left out is named in the log and in
  `preparation.refusedOrigins`. A pull whose next page names an undeclared origin stops there
  and reports `cursorRefused: true`, a new member of `pullLayer()`'s report: the run is
  partial, removes nothing from the device and leaves no delta mark.
  `streamOgcApiFeatures()` takes the judge as an optional sixth argument, `followCursor`, and
  reports a refusal in `cursorRefused`; the online display passes none and is unchanged. **A
  profile that declares no origin is unchanged.** ⚠️ A profile that declares origins and
  takes a sprite, an option list or a GeoJSON file from a third party it left out must add
  that origin to `dataOrigins`.
- **A capture that needs no session no longer waits behind one that does** (`@geoleaf/core`
  3.15.0). The drain stopped at the first capture of a `write.auth: "bearer"` layer met with
  no session open, and everything queued behind it waited too — a capture of a `"none"` layer
  included. The pass now walks past the held captures and sends the rest. From the first one
  held, every `bearer` capture of the pass waits, even if the session opens meanwhile: the
  writes of one entity keep their order.
- **The offline preparation presents what the display presents — vector tiles and glyphs carry
  the connector's token** (`@geoleaf-plugins/connector` 1.4.0). The connector's `fetch` patch
  left `.mvt` and `.pbf` URLs out, "because the MapLibre bridge handles them". It does, for the
  map, whose tiles load in a worker the patch never sees; the exclusion only ever applied to
  the offline preparation, which downloads tiles and glyphs on the main thread — an
  authenticated vector source was prepared without its token, and refused. Every request under
  `baseUrl` now carries the token, whatever its format. The server contract also says what was
  true and unwritten: the preparation sets no `credentials` mode, so a request to the page's own
  origin carries that origin's cookies, and no other request does.
- **The defaults of `geocoding` and of the export keys of `table` are written once, in each
  plugin's table** (`@geoleaf-plugins/geocoding` 1.1.4, `@geoleaf-plugins/table` 1.2.0).
  `provider`, `debounceMs`, `minChars`, `resultLimit`, `position` and `flyToZoom` on one side,
  `exportFormats`, `csvSeparator` and `csvIncludeGeometry` on the other, were applied where the
  value was read — `resultLimit` and `flyToZoom` at two places each. Nothing changes for a
  profile: the values are the same, and a key written `null` still keeps its default.

- **The server recipes shipped with a deployable folder pin by folder, not by extension**
  (`nginx.conf.example`, `.htaccess` and the server contract page of `deploy-core` and
  `deploy-full`). Both
  recipes sent `max-age=31536000, immutable` to every `.mjs`, `.js`, `.css`, `.png` and `.svg`,
  wherever the file lived. Only `dist/` earns it: each of its files is named after its content
  or requested with its token. Three families kept a stable name under that rule — the map
  engine (`vendor/`), the application's icons (`icons/`) and the sprite sheet of each profile —
  so a returning visitor kept the old engine for up to a year after an upgrade, and a sprite
  you had just rewritten did not reach them, while `curl` returned the new file. The recipes
  now send `no-cache` for `vendor/` (revalidated at each visit, a `304` when unchanged), a day
  for `icons/`, and an hour for everything under `profiles/` but its root file — what the
  table of the server contract page already promised for profile data, and what neither recipe delivered
  for a `.svg`, a `.qml` or a `.fgb`. The Apache recipe now matches on the request line
  (`<If "%{THE_REQUEST} …">`, Apache 2.4): it rewrites a request to its `.gz` twin, and a
  `<FilesMatch>` judges the file served. It also types its precompressed files with `ForceType`:
  measured on an Apache 2.4, the former `AddType text/javascript .mjs.gz .js.gz` typed nothing,
  and every `.gz` twin left as `application/x-gzip` — a type a browser refuses for a module
  script. **What to do**: if your server configuration was
  copied from an earlier recipe, replace its per-extension cache block with the folder blocks
  of the new one. Visitors who already received a pinned file keep it until it expires —
  nothing sent now can shorten a header already stored.
- **What a deployable folder pins for a year is requested by its content** (`deploy-core`,
  `deploy-full`, and their `nginx.conf.example`). Two defects of the folder's cache, fixed
  together. The nginx recipe did not deliver the `no-cache` its own table promises to
  `init.js` and `sw-core.js`: its block by extension — a year, `immutable` — was written above
  the block that names them, and nginx stops at the first regular expression that matches.
  The entry points now come first, and the recipe says that block must stay there. **If you
  copied the earlier recipe, move the block of the entry points to the top**: a browser that
  cached `init.js` for a year does not see a new version. The Apache recipe was right — the
  last block wins there. And three files were pinned for a year under a name that did not
  change with their content: the GeoJSON worker, the stylesheet, and the plugins `init.js`
  loads on demand. Each is now requested with a token computed from its bytes, and the
  worker joins the service worker's pre-cache.
- **A new version no longer takes over a page that is in use** (`@geoleaf/core` 3.15.0). The
  service worker skipped the wait at every install: a deployment replaced the worker under
  whoever had the application open, and its activation purged the caches of the version that
  page was running — the lazy chunks it had not loaded yet included, offline or not. It now
  skips the wait at a **first** install only. At an update the new worker installs, then waits
  until `GeoLeaf.PWA.applyUpdate()` is called or every tab of the application is closed — the
  browser's own rule. **What changes for a deployment**: users on `@geoleaf-plugins/offline-ui`
  are asked, by a banner; an application without it receives a new version at its next cold
  start instead of mid-session, unless it offers the gesture
  ([PWA — When a new version is deployed](./pwa.md#when-a-new-version-is-deployed)). A page
  already open on the previous worker when this version is deployed shows no banner — its code
  predates it — and gets the new version once closed and reopened.

- **A permalink writes the filter one parameter per field** (`@geoleaf/core` 3.15.0). The
  filter was ranged by kind, in four slots — `gl_filter`, `gl_cats`, `gl_tags`, `gl_rating`:
  two fields of the same kind shared a slot and were restored with the same value, a range
  kept its lower bound only, and a taxonomy field's sub-categories lost the category they
  were checked under. Each constrained field now has its own parameter, `gl_f.<id>`, named by
  its id in `modules.filter.fields` — `100..500` for a range, `a,b,c` for a list, the
  sub-categories under `gl_f.<id>.sub` — and `GeoLeaf.Permalink.getState()` exposes them as
  `fieldFilters`. **Links already shared keep working**: the four slots are still read, and
  restored as they were. The application no longer writes them, so the filter of a link
  copied from 3.15.0 is not read by an earlier version — its view still is. `permalink.fields` gates as before, its four
  filter names now reading « the fields of that kind ». `boolean` and `proximity` fields are
  still not carried.

- **`write.auth` is read** (`@geoleaf/core` 3.15.0, `@geoleaf-plugins/connector` 1.4.0). The
  key was declarative: the schema and the published type accepted `bearer` and `none`, and no
  code read either — a layer could say its endpoint takes no token and still have the
  session's token attached, or say it requires one and have its captures sent without. Both
  values now have an effect. **`none`**: every request of the layer's writes carries the
  declaration (the `geoleafWriteAuth` member of its `init`), and the connector attaches no
  token to it, even under its `baseUrl`. **`bearer`**: while the session reader
  (`GeoLeaf.Sync.registerSessionReader`) says no session is open, the capture is not sent — it
  stays queued, untouched, and the pass counts it in a new member, `heldForSession`, of
  `pushOutbox()`'s report and of `geoleaf:offline:outbox-drained`. The pass does not stop
  there: a capture of a layer that needs no session, queued behind it, leaves. Unlike an
  `authRequired` halt, a held capture does not pause the automatic triggers: it leaves on its
  own once the session is back. A layer that declares nothing behaves as before, and so
  does a `bearer` layer on a page where nobody registered a session reader.

- **`geoleaf:layer:updated` is announced by every writer of a whole collection** (`@geoleaf/core`
  3.15.0). The event left from the calls of `GeoLeaf.Layers` alone. A real-time layer's ticks,
  an OGC layer's auto-refresh and a host's own `GeoLeaf.GeoJSON.updateLayerData()` rewrite the
  same store around it, unannounced: an open table kept its rows, and an active filter did not
  re-judge what arrived — a newcomer that passed stayed hidden — until the user's next gesture.
  They are announced now, once per write, where they all converge; the calls of
  `GeoLeaf.Layers` still announce once each. An OGC auto-refresh also resets the layer's
  incremental-update verdict, which it left stale. A plugin that feeds its source without
  writing the store is still not announced.
- **A requeue out of quarantine asks for a pass** (`@geoleaf/core` 3.15.0).
  `requeueQuarantined()` and `requeueAll()` used to put entries back in the queue and stop
  there: on a calm queue nothing left before the next trigger, and the documentation said to
  call `pushOutbox()` afterwards. The entries are now sent at once, a dead session included —
  requeueing `authRequired` is saying the session is back. A `pushOutbox()` left after a
  requeue is harmless: the two passes are serialised.

- **A declared origin is judged on its declaration by the preparation of basemaps and tiled
  layers — the page's own included** (`@geoleaf/core` 3.15.0). The preparation of basemaps and tiled layers admitted the
  page's own origin before reading `modules.offline.dataOrigins`: an own origin declared
  `authenticated`, or `cacheable` without `prefetch`, was downloaded all the same. The
  declarations are now read first. Left undeclared, the page's own origin is still prepared, so
  a portable profile changes nothing. Declared, it is prepared only with `cacheable: true` and
  `prefetch: true` — and since roles are not consulted there, declaring it for a same-origin
  data API also decides for the tiles it serves. The contract said both things in two places
  (`DataOriginDeclaration`); it now says this one.
- **`Storage.DB` relays are checked against the module they forward to** (`@geoleaf/core`
  3.15.0). Every sub-module of the IndexedDB engine was typed with one index signature that
  accepted any argument for any method, so a relay could drift from its module without an error
  — that is how a string once reached a parameter read as an object. The relays are now typed
  from the module registry. Two of them tighten as a result: `Storage.DB.cacheLayer()` takes a
  string, an `ArrayBuffer` or an object, and `Storage.DB.storeImageLocally()` takes the image
  record — both were `unknown`. Nothing changes at run time for a JavaScript caller.
- **The style loader no longer judges label keys the renderer does not read** (`@geoleaf/core`
  3.15.0). Three checks ran at load on keys with no effect: `label.font.weight` had to be an
  integer from 0 to 100, `label.buffer.opacity` a number from 0 to 1, and `label.background` an
  object. A failed check refused the whole style — so a style written on the CSS scale
  (`"weight": 700`), for a key that changed nothing, did not load. The three checks are gone;
  the keys are ignored. `font.sizePt`, `color`, `opacity`, `buffer.color`, `buffer.sizePx` and
  `offset.*` are judged as before. In the types, `background` leaves `LabelUserConfig` and the
  resolved label style, and the font and buffer sub-objects name only what is read; they keep
  their index signature, so an object that still carries the old keys compiles.

- **BREAKING — the connector's HTTPS rule judges where the credential goes, and covers the
  login endpoint** (`@geoleaf-plugins/connector` 1.4.0). `http://` was tolerated whenever the
  PAGE was served from a development host, so a page on `localhost` could send its token in
  cleartext to any host, remote ones included; and `auth.endpoint`, which receives the
  password, was only checked for being non-empty. The rule now reads the URL itself: `baseUrl`,
  `auth.endpoint`, `auth.signupUrl` and `auth.forgotPasswordUrl` must be `https://`, or
  `http://` toward a development host — `localhost`, `*.localhost`, the loopback range, a
  name under `.test`. **What breaks**: a local page whose connector targets a LAN address or a
  remote host over `http://` no longer starts — `configure()` throws a `ConfigError`. To
  migrate, serve that backend over HTTPS, or reach it through a name under `.test`. **What
  loosens**: a URL toward a development host is tolerated whatever page asks. A relative URL
  targets the page's own host, as before.

- **The editor carries `@geoleaf/host-runtime` once** (`@geoleaf-plugins/editor` 1.6.0). Its
  bundle held two copies of the dialog and modal-shell modules: its own, and the one inlined
  in the built `@geoleaf/field-renderer` it bundles. The form library is now bundled from its
  sources, so both sides resolve to the same modules — the entry chunk loses 5.4 KB (0.9 KB
  gzipped), and a stylesheet adopted "once per key" is adopted once. Nothing changes in the
  editor's API, nor for an integrator using `@geoleaf/field-renderer` on its own.

### Removed

- **A deliverable no longer carries a second copy of each profile sprite, nor the source logo**
  (deployable application). The build flattened every profile's sprite into `icons/`, next to
  the copy under `profiles/<profile>/icons/` — byte-identical, compressed twice, and referenced
  by nothing: a profile's taxonomy names the copy inside the profile (`icons.spriteUrl`), and
  that is the one the core fetches. `icons/logo.png`, the source the PWA icons are generated
  from, was shipped and asked for by no page, manifest or worker. ⚠️ A host page that reads
  `icons/sprite_<profile>.svg` at the root of a deliverable must read
  `profiles/<profile>/icons/sprite_<profile>.svg`.
- **The Profiles Guide and the Configuration Guide are gone** (`@geoleaf/core` 3.15.0). Both
  taught the layout of a profile from before its files were reorganised, and were frozen with
  thirty examples that the schemas refuse. Three pages replace them, each with something that
  keeps it true: the [Quickstart Tutorial](QUICKSTART_TUTORIAL.md), replayed from its own
  blocks; the [Profile JSON Reference](PROFILE_JSON_REFERENCE.md), a reading guide; and the
  parameter reference generated from the schemas. Links to the two pages are rewritten across
  the documentation; `/PROFILES_GUIDE` and `/CONFIGURATION_GUIDE` on the documentation site no
  longer resolve.
- **BREAKING (types only) — `GeoLeaf.Storage` no longer accepts any name as a member**
  (`@geoleaf/core` 3.15.0). The ambient type of `GeoLeaf.Storage` ended with an index signature,
  `[key: string]: unknown`: any name was a member, typed `unknown`. A misspelled call —
  `pushOutBox()` for `pushOutbox()` — compiled down to a diagnostic that says nothing about the
  name, and no gate could tell a real member from an invented one. Every member of the façade is
  now named, typed from the façade itself, and the index signature is gone: a name the façade
  does not carry is a compile error. **What breaks**: TypeScript code reading an undeclared
  member of `GeoLeaf.Storage` through the ambient type — an underscore-prefixed internal, or a
  property an application set on the façade itself. Nothing changes at run time, and a
  JavaScript caller is unaffected. `GeoLeaf.Storage.DB` keeps its own index signature.

    ⚠️ **Versioning exception.** This removal was not announced in an earlier published version,
    as the [versioning policy](VERSIONING_POLICY.md) asks. An index signature is not a symbol an
    editor can strike through, and no consumer follows a semver range today. The exception is
    recorded here and in the policy; it is not a precedent.

- **BREAKING (profile validation only) — six label keys that nothing rendered leave the
  schemas** (`@geoleaf/core` 3.15.0). `font.family`, `font.weight`, `font.bold`, `font.italic`,
  `buffer.opacity` and `buffer.noFill` were accepted in a style file's `label` object and in a
  layer's `labels` block, and no renderer read them: the font stack of a label comes from the
  map style the engine has loaded, and a text halo has a colour and a width, nothing else. A
  profile could set `bold: true` and wait for a bolder text that never came. Both schemas now
  declare only what is drawn — `font.sizePt`, `color`, `opacity`, `buffer.enabled`,
  `buffer.color`, `buffer.sizePx`, `offset.*`. **What breaks**: the published schemas
  (`@geoleaf/core/schemas/*.schema.json`) and the types generated from them refuse a style or
  a layer that still declares one of the six — so does a validator plugged on them, and so
  does a typed literal that carries one. **What does not**: at run time such a
  key is still ignored, and the rendering of a style that carried it is unchanged. To migrate,
  delete the six keys.

    ⚠️ **Versioning exception.** This removal was not announced in an earlier published version,
    as the [versioning policy](VERSIONING_POLICY.md) asks. A JSON key has no `@deprecated` tag
    to carry, the labels reference already said of each of them that it was not rendered, and
    no consumer follows a semver range today. The exception is recorded here and in the policy;
    it is not a precedent.

### Fixed

- **`map.initialMaxZoom` caps the initial framing** (`@geoleaf/core` 3.15.0). The key was
  documented as the ceiling that keeps a small extent from opening at street level, and it
  capped nothing: it only gave the zoom the map is created at, which the framing on
  `map.bounds` replaced at once. A profile framing a single district started as close as
  the extent allowed, whatever the key said. A map that starts on an extent — `map.bounds`,
  or the `view.bounds` of the theme the profile starts on — now never frames closer than
  this zoom, at creation and again when the application is revealed. **What you may see**:
  a profile that declares the key on an extent smaller than that zoom shows now starts
  further out, at the zoom it asked for. A profile that does not declare it is unchanged —
  only a declared key caps — and so is one whose extent is larger than the ceiling. The
  ceiling does not apply to the user's zoom (`map.maxZoom`), nor to a later theme switch: a
  theme that must open at a given zoom declares `view.center` and `view.zoom`. The adapter
  contract gains the option that carries it: `IMapAdapter.fitBounds(bounds, { maxZoom })`.
- **Scrolling a large table no longer keeps every row it scrolled past**
  (`@geoleaf-plugins/table` 1.2.0). Past the virtual threshold the table re-creates its
  window of rows on every scroll event, and each row came with a click listener and a
  checkbox listener whose teardowns were only run at the next render — so every row ever
  scrolled past stayed in memory, detached, until the layer, the sort or the search changed.
  Measured in Chromium on a 30 000-row layer, after 2 000 scroll events: 98 122 rows alive
  for 52 in the document, and a heap grown from 31 to 58 MB. Row selection now goes through
  two listeners on the table body, like row activation: nothing is attached while scrolling,
  and a row that leaves the window is released. No behaviour changes.
- **A second relief basemap no longer reads the elevation of the first** (`@geoleaf/core`
  3.15.0). A terrain put on by the selection of its basemap (`terrain.default3D`) declared its
  `terrain-dem` source only when the id was free. The source of the basemap just left is still
  there at that moment — its removal waits for the next frame, and is then given up because the
  incoming basemap claimed it: a second basemap with another `terrain.demUrl` draped its relief
  over the elevation of the first, with nothing in the log. The source in place is now compared
  with the one the basemap asks for — kept when it is the very same, replaced otherwise. When a
  layer still reads a source of another elevation, the engine refuses to let it go: the terrain
  is not put on, the camera is not posted, and a warning says so. A removal the engine refuses
  when a basemap is left is logged as such; it used to be logged as done.

- **A relief put on by the selection of its basemap comes back on a style the engine rebuilt**
  (`@geoleaf/core` 3.15.0). The engine drops the terrain of a map whose style is replaced by one
  that does not declare it — measured in a browser: the terrain and its source gone, the basemap
  still the active one. Nothing put it back before the next basemap switch, and
  `isTerrainActive()` went on answering `true`. The terrain now listens to `style.load` and
  puts its source and itself back, the camera left where it is; a style replayed as it was, or
  a restored WebGL context, keeps its terrain and is not written again. `isTerrainActive()` and
  `getActiveTerrainBasemapKey()` read the map instead of a flag.

- **`refreshBasemap` no longer posts the camera of a relief basemap again** (`@geoleaf/core`
  3.15.0). Re-applying the active basemap went through its whole activation, `jumpTo` included.
  Measured in a browser, a camera the visitor had turned to 20° and 90° came back to the
  profile's 60° and 0° when the basemap was refreshed — which the editor does as it starts, when
  the basemap's source is missing. A basemap applied again on the same map has its source and
  its terrain checked, written only if they went missing; the camera is posted by the SELECTION
  of a basemap, and by nothing else.

- **Unmounting an application no longer leaves its relief behind** (`@geoleaf/core` 3.15.0).
  The basemap registry forgets its map when an application is unmounted; the terrain manager
  kept a state of its own — a relief is on, and for which basemap — that nothing reset. Unmounted
  while a basemap with `terrain.default3D` was active, the application left that state standing,
  and the next map inherited a relief it never had: the first basemap applied to it "left" that
  relief, and its camera was eased to `pitch: 0, bearing: 0` — a view the application had just
  opened, flattened and un-rotated, with nothing logged. The state now goes with the map, and
  nothing is written on the map that is being torn down. Reachable only through
  `GeoLeaf.mount()` and its teardown.

- **Switching between two vector basemaps that share a style completes** (`@geoleaf/core`
  3.15.0). Two basemaps declaring the same `style` and the same credit — "Plan" and "Plan +
  relief", the second carrying a `terrain` block — are the natural way to offer a map with and
  without relief. The switch asked the engine for the style again; the diff between a style and
  itself holds no operation, and MapLibre then fires no `style.load`, which is what finishes a
  style change here. Measured in a browser: the selector showed the second basemap, the map
  kept no relief, and `geoleaf:basemap:change` was not emitted. Some styles hid it: the filters
  patched on OpenFreeMap's "liberty" keep its diff from ever being empty. Such a switch now
  keeps the style the map holds and applies only what differs between the two basemaps — it is
  immediate, and the style is not downloaded again. No `style.load` occurs on it: the event to
  listen to for a basemap change is `geoleaf:basemap:change`.
- **`refreshBasemap` no longer applies a WMTS basemap without its tiles** (`@geoleaf/core`
  3.15.0). A WMTS basemap has no tile URL of its own: activating it resolves one from the
  service's GetCapabilities. `GeoLeaf.Baselayers.refreshBasemap()` — which a plugin calls when
  it finds the basemap source gone — re-applied the registered definition as it stood, with no
  tile. Called while the resolution was in flight, it took the slot the resolution was about to
  fill, whose own source was then refused on the identifier: the basemap stayed empty. Called
  after it, it put back a source that requests nothing. It now leaves a resolution in flight
  alone, and resolves the service again when the source is gone — so a WMTS basemap comes back
  asynchronously, where the other raster types come back before the call returns. A rejected
  resolution no longer reads as one still in flight.
- **A profile basemap of type `image`, `wms` or `hillshade` keeps its configuration**
  (`@geoleaf/core` 3.15.0). The application rebuilds each basemap of a profile key by key
  before registering it, and it handed over the `terrain` and `wmts` blocks only: `imageSource`,
  `wms` and `hillshade` never reached the registry. A basemap of one of these three types
  declared in `basemaps.json` was therefore registered without the block its type requires,
  while the same definition passed to `GeoLeaf.Baselayers.registerBaseLayer` kept it. The five
  blocks now travel as they are; a block the basemap does not declare still sets no key.
- **A vector-tile layer takes its rank among the other layers** (`@geoleaf/core` 3.15.0). It
  was inserted right under the point layers whatever its `zIndex`, while still being recorded
  under that rank. Measured in a browser, with layers of rank 10 and 50, then a tile layer of
  rank 30, then layers of rank 20 and 40: the style read 10, 40, 50, 20, tiles — the tile layer
  above everything, and the rank-20 layer, anchored on it, above the rank-50 one. It now reads
  10, 20, tiles, 40, 50. ⚠️ **This changes what a map with tile layers shows**: a tile layer no
  longer sits on top of every GeoJSON layer, and one that declares no `zIndex` has rank 0 —
  under all the others. Give it the rank it should have.
- **Four more surfaces are drawn in the application's font** (`@geoleaf/core` 3.15.0, `print`,
  `connector`). Each was opened in a browser and read. The buttons of the two install banners
  were drawn in Arial, next to a banner in the application's font: a button does not inherit
  its font. The hint of the print extent selector took the map engine's font, the selector
  living inside the map container. The close button of the print window, and the fields and
  buttons of the sign-in window, were in the browser's own. All read the application's font
  now.
- **Both server recipes type a layer's data** (deployable application). Served by Apache
  behind the shipped `.htaccess`, a `.geojson` left with **no** `Content-Type` while its
  precompressed twin left as `application/json` — two answers for one file, depending on what
  the client accepts; nginx sent it as `application/octet-stream`. Measured by serving a
  deliverable behind each recipe in a real server. Both recipes now declare
  `application/json` for the extension. An integrator who copied a recipe before this version
  adds one line: `AddType application/json .geojson` for Apache, `application/json geojson;`
  in the `types` block for nginx.
- **The table panel is drawn in the application's font** (`table`). The panel sits on
  `document.body`, outside the application's root, and set no font: measured, its buttons, its
  search field and its selects were drawn in Arial, and its text in the host page's default —
  a serif, in a document that declares none. It reads `--gl-font-family`, and its form
  controls inherit it.
- **Font stacks written by hand read `--gl-font-family`** (`@geoleaf/core` 3.15.0, `print`,
  `connector`, and the modal shell the plugins share). The layer manager, the base-layer selector, the coordinates
  display, the popup, the lightbox and the branding block each wrote a stack of their own —
  two of them with `Roboto` and `Helvetica Neue` — and so did the print window, the login
  window and the shared modal shell: a host overriding the token changed the rest of the
  interface and not these. The offline badge reads it too.
- **On a phone, what the network state shows stays in view** (`@geoleaf/core` 3.15.0,
  `offline-ui` 1.7.0). Three surfaces, measured at 375 and 390 px. The offline badge the network
  detector puts on the map sat on the row the theme selector takes below 768 px, half hidden
  for as long as the network was down: it now sits below that row. The sync strip scrolls
  sideways without a visible scrollbar and carried its action and its close button off-screen
  — the action ended at 444 px of a 375 px screen; the status row of the offline window did the
  same in each of the six languages. Both keep their buttons pinned to the end of the row, the
  facts scrolling under them. A disabled action is dimmed by mixing its colours with the row's
  ground instead of `opacity`, so nothing shows through it.
- **The review form's submit button wears a variant the core defines** (`field-renderer`). It
  wrote `gl-btn--primary`, a class only the offline plugin's sheet defines: without that plugin
  the button had no fill. It writes `gl-btn--accent`, which the core's button system carries.
- **The popup's link to the side panel is labelled in the interface language** (`@geoleaf/core`
  3.15.0). "Voir plus" was written in the code and served to the six languages. It is now the
  catalogue key `feature-info.popup.more`.
- **The age of the last synchronisation names the day in the user's language** (`@geoleaf/core`
  3.15.0, `offline-ui` 1.7.0). Past twenty-four hours, the sync strip and the status block of
  the offline window wrote the count followed by `j`, in the code: an English interface read
  "synced 4 j". The unit now comes from the catalogue, key `ui.sync.unit_day` — `j` in French,
  `d` in English, Spanish and Portuguese, `g` in Italian, `Tg.` in German. `min` and `h` stay
  as they are: they are the unit symbols, shared by the six languages. Under a core that does
  not carry the key yet, the plugin keeps the unit it wrote before.
- **A FlatGeobuf layer stops refreshing when it leaves the map, and draws the latest answer
  only** (`flatgeobuf` 1.0.5). A layer loaded with `autoRefresh` kept its `moveend` listener
  for the life of the page: after `removeLayer`, every map move still fetched the file for a
  source that no longer existed. The plugin now asks the adapter before each refresh and
  removes its listener once the layer is gone; a refresh still waiting on the debounce is
  dropped with it. And two refreshes answering out of order could leave the older extent on
  the map: only the answer to the latest request is drawn.
- **A printed map asks for a drawing buffer it can read back** (`print` 1.3.5). The offscreen
  map of the print flow passed `preserveDrawingBuffer: true` at the top level of its options.
  MapLibre 6 reads the context attributes from `canvasContextAttributes` only, so the key was
  ignored and the context was created with the default, `false` — measured in Chromium: asked
  `false`, got `false`. The capture held because the canvas happened to be read before the
  browser cleared it. The option is now passed where MapLibre reads it.
- **An update of the service worker whose pre-cache fails no longer installs** (`@geoleaf/core`
  3.15.0). The `install` handler logged the failure and went on. For a first install that is
  intended. For an update, a worker with an empty static cache then waited, was announced and
  was offered by the update banner: accepting it replaced a working worker by one that had
  cached nothing, whose activation purged the caches of the one it replaced. When a worker
  already holds the scope, the failure is now rethrown: the browser discards the new worker,
  the one in place keeps serving, nothing is offered, and the next update check tries again.
  The page logs a warning when a worker is discarded before it finished installing. ⚠️ A file
  missing for good from the pre-cache list therefore holds every update back until a
  deployment restores it.
- **A capture discarded from the quarantine leaves the map, or loses its badge, at once**
  (`@geoleaf/core` 3.15.0). `GeoLeaf.Storage.discardQuarantined()` returned the local record to
  the server's truth and did not touch the layer: an abandoned creation stayed drawn, and an
  abandoned edit kept the "pending" badge of a capture that would never leave, until the page
  was reloaded. The entity now leaves its layer when the server has nothing to give back, and
  loses its badge otherwise. An abandoned edit keeps its content on screen until the next pull
  that carries the entity: the device holds no other version to draw. ⚠️ Reloading the page is
  not enough on a layer that reads the device before the network — measured, the entity is
  still drawn with the abandoned geometry after a reload.
- **`mapOptions.preserveDrawingBuffer` declared by a profile reaches the engine**
  (`@geoleaf/core` 3.15.0). The key — the only one of `config/core/features.json` — was
  validated and read by nothing at boot: measured on a profile declaring `true`, the WebGL
  context was created with `false`. Two things were wrong. The boot built the engine's options
  from the `map` block alone and never read the key; and the adapter passed the option at the
  top level of the engine's constructor, where MapLibre 6 ignores it — it reads
  `canvasContextAttributes.preserveDrawingBuffer` — so the print plugin's own automatic
  activation did nothing either. Both are fixed. The list stays closed: no other key of that
  block reaches the engine. **What you may see**: a profile that declares `true` now gets a
  context that keeps its buffer, which a canvas capture needs and which costs some rendering
  performance — and so does, without declaring anything, an application whose print plugin is
  registered before the map is created.
- **The automatic refresh of an OGC layer prepares its data like the first load**
  (`@geoleaf/core` 3.15.0). On a map move, a layer declaring `autoRefresh` handed the source
  what the network returned: no `data.mapping`, no conversion, no symbol ids. A layer drawing
  icons lost them at the first move.
- **A layer's declared geometry is read the same way by the legend and by the map**
  (`@geoleaf/core` 3.15.0). The legend knew `line`, `polyline` and `polygon` and drew every
  other value as a point — `multipolygon`, `multiline` and `fill-extrusion` included. And a
  layer declaring `geometry` alone, served empty, got no sub-layer for the features it would
  receive later: only `geometryType` was read when the layer was created. Both read the
  kernel's family table now. `mixed` keeps the point symbol in the legend.
- **Under writes closer together than their debounce, the table and an active filter follow**
  (`@geoleaf/core` 3.15.0, `table` 1.2.0). Both waited for a quiet moment after
  `geoleaf:layer:updated` — 150 ms and 300 ms — and each write pushed it back: a source
  writing faster left them on the state from before the burst for as long as it lasted. The
  wait is now bounded, 500 ms for the table and 1 s for the filter. Typing in the filter panel
  is unchanged.
- **A photo delivered while its form is open, or its entity selected, keeps its address**
  (`editor` 1.6.0). Two paths gave an entity back the token of a photo already on the server.
  The return of the network uploaded the photos of a form not yet saved; bound to no entity,
  they were purged once delivered, and the save wrote tokens designating nothing. Such a photo
  now waits for its form to be saved. And a move validated on an entity selected before its
  photo landed was built from the attributes as they were at the selection; they are now read
  from the layer when the move is validated.
- **The offline window speaks the application's language** (`offline-ui` 1.7.0). The cache
  panel and the export panel wrote some forty labels as literals, most of them in English,
  four in French. They go through the plugin's catalogue, in the six languages.
- **On a phone, the theme pills no longer cover the sync strip** (`@geoleaf/core` 3.15.0). The
  strip publishes its height in `--gl-map-top-inset`, and every surface anchored at the top
  adds it to its own `top` — except the two rules that place the theme pills under 768 px,
  which restated `top` without it. With the strip shown, the pills painted over the count of
  writes owed. Both rules now add the token; nothing moves while the strip is hidden.
- **A capture waiting for a session says so, and is not forgotten by the periodic retry**
  (`@geoleaf/core` 3.15.0). A layer declaring `write.auth: "bearer"` holds its captures while
  no session is open. Two things were missing. **The sync strip** counted the capture among the
  writes owed and said nothing else: online, one pending, a "Synchronise" button that changed
  nothing. It now reads "sign-in required" for as long as the last pass held a capture
  (`heldForSession > 0`) and something is owed, in the six languages; learning it brings
  back a strip that was dismissed. It offers no sign-in button — who holds the session is not
  the core's to know. **The periodic tick** read such a pass as "nothing to replay", because a pass
  that holds everything makes no request and so reports `attempted: 0`: the tick went to sleep on a
  queue that was not empty, and the capture then waited for a network change, a return to the
  tab or a new write. The tick now stays lit under that halt, as the contract said.
- **A text written on the theme accent is readable in every theme and palette** (`@geoleaf/core`
  3.15.0, `offline-ui` 1.7.0, `print` 1.3.5, `geocoding` 1.1.4, `measure` 1.0.10, `table` 1.2.0,
  `editor` 1.6.0). Fourteen controls painted their background with `--gl-color-accent` and
  wrote on it a near-white — `--gl-color-text-inverse`, `--gl-color-bg-surface` or a literal
  `#fff`. The light theme's accent is pale: the primary button of the offline window measured
  1.39:1, where WCAG AA asks for 4.5:1. Each now reads `--gl-color-accent-contrast`, the colour
  a theme declares readable on its own accent: the offline window (header, primary button,
  sync and re-queue actions), the print footprint's confirm button, the search and proximity
  submit buttons, the GPS dialog's primary button, the active tab of the right panel and of the
  table, the editor's queue badge, the sync strip's action and the share dialog's copy button.
  Three theme blocks were missing the tokens that make the pairing true: the dark theme now
  declares its own `--gl-color-accent-hover` (`#9a4a07` — the root hover left white text at
  2.1:1), the dark blocks of the blue and green palettes redeclare `--gl-color-accent-contrast`
  and `--gl-color-accent-hover` (they inherited the base dark theme's white text on a light
  accent, 2.1:1 and 1.7:1), and the green palette's hover becomes `#22c55e` (4.0:1 before).
  In the offline window, three other texts fell under the threshold and are realigned: the
  active tab no longer uses the accent as a text colour, the cache state reads the theme's
  success and danger colours, and two columns lose a grey written inline. Its layer boxes and
  style selects now carry an accessible name. **What you may see**: on those controls, the
  text turns dark in the light theme, and the hover of an accent button darkens instead of
  lightening in the dark theme. A host that overrides `--gl-color-accent` should set
  `--gl-color-accent-contrast` with it.
- **Sixteen declarations of the core's stylesheets read a colour token no theme defines**
  (`@geoleaf/core` 3.15.0). An undefined custom property resolves to its hard-coded fallback —
  the same value in every theme — or, written without one, drops the declaration altogether.
  Four did: the hover of an accordion header in the gallery, the head of a table in the side
  panel, and the hover border and the scrollbar thumb of the filter panel were never painted.
  The others were pinned on their light value: in the dark theme the share dialog stayed white,
  and the title of an inactive legend group was black at half opacity on a dark panel. Each
  read is realigned on a token the themes set — `--gl-color-bg-surface`,
  `--gl-color-bg-surface-muted`, `--gl-color-border-soft`, `--gl-color-border-strong`,
  `--gl-color-text-muted`, `--gl-color-text-main`, `--gl-color-surface-elevated`. **What you
  may see**: in the light theme, a few greys move by a shade (`#f7f7f7` becomes `#f9fafb`,
  `#666` becomes `#6b7280`); in the dark theme, those surfaces follow the theme. **If you had
  defined one of the old names in your own stylesheet** — `--gl-color-bg`, `--gl-color-bg-alt`,
  `--gl-color-bg-subtle`, `--gl-color-bg-hover`, `--gl-color-bg-surface-elevated`,
  `--gl-color-border-main`, `--gl-color-border-muted`, `--gl-color-text-disabled`,
  `--gl-color-text-primary`, `--gl-color-legend-header-inactive-bg`,
  `--gl-color-legend-text-inactive`, `--gl-radius-small`, `--gl-shadow-strong` — it is no
  longer read: set the theme's token instead. `--gl-color-on-accent` is still read, as before.

- **A list of the form can be reordered on a touch screen, and from the keyboard**
  (`@geoleaf/field-renderer` 1.4.3, carried by `@geoleaf-plugins/editor` 1.6.0). Reordering a
  `list` field relied on HTML5 drag-and-drop alone, which no mobile browser fires on touch:
  on a phone the handle did nothing, in silence. Each row now carries two buttons, move up and
  move down — 44 px targets on a touch screen, named for a screen reader in the six languages,
  disabled at the end a row cannot cross. The focus follows the moved row, so the same entry
  can be moved again without walking the form. The drag stays, for the mouse.

- **A photo taken where the browser refuses to store a `Blob` is kept as a photo, not as base64
  in the feature** (`@geoleaf/core` 3.15.0 with `@geoleaf-plugins/editor` 1.6.0). WebKit refuses
  a `Blob` or a `File` in IndexedDB for an ephemeral session, on purpose — a private tab is one.
  The local write failed, the editor fell back on a data-URL, and the whole photo went into the
  feature's attribute: kept, but out of reach of the upload that runs when the network is back.
  The write is now made in two steps — the `Blob`, and on its refusal the bytes with their
  type, which the same session stores — and the editor's upload retry and preview read both
  shapes. The attribute holds a `gl-img:` token in both cases. The second step is taken for a
  caller that asks for it: `storeImageLocally({ …, acceptBytes: true })`, which the editor
  passes. Without it a refused `Blob` rejects, as it always did.
  No migration: a record already written keeps its `Blob`, and nothing changes where the
  `Blob` is accepted. ⚠️ A record of the `local_images` store may now carry `bytes` (an
  `ArrayBuffer`) in place of `blob`: code that reads that store directly must accept both.
  ⚠️ The two packages go together to get the fix — an editor 1.6.0 on an older core still
  falls back on the data-URL, and so does an older editor on core 3.15.0: it does not ask for
  the bytes, so it is never handed a photo it cannot read.

- **The offline window says which basemap will not be prepared**
  (`@geoleaf-plugins/offline-ui` 1.7.0, with `@geoleaf/core` 3.15.0). A basemap marked
  `offline: true` on an origin not declared for the preparation
  (`modules.offline.dataOrigins`) was listed, ticked and counted in the size estimate, then
  left out by the download with a console warning. Its row is now greyed, unticked and inert,
  and its tooltip names the origin and the reason; and when a download still leaves an origin
  out — the tiles a vector style names, for one — the closing notice says so and names it,
  instead of announcing a success. The plugin asks the core's rule
  (`GeoLeaf.Storage.prefetchVerdict`); on an older core the row is what it was.

- **A confirmation dialog has finger-sized buttons wherever it opens**
  (`@geoleaf-plugins/offline-ui` 1.7.0, `@geoleaf-plugins/editor` 1.6.0). Under a coarse
  pointer the 44 px minimum of Cancel, Confirm and Delete came from the form library's touch
  rules: a dialog opened by a plugin that does not carry the form — the offline panel's
  confirmations — kept 36 px buttons. The rule now travels with the dialog itself.

- **The form's close button keeps its shape after another plugin's dialog**
  (`@geoleaf/field-renderer` 1.4.3, carried by `@geoleaf-plugins/editor` 1.6.0). Every bundle
  adopts its copy of the dialog stylesheet at its first dialog; adopted after the form's own
  sheet, it won a tie and the round close button of the form turned square and changed colour
  for the rest of the page's life. The form library no longer carries a copy of the dialog's
  rules — it adopts the dialog's sheets — and what it adds on those classes no longer ties.

- **Moving a point no longer puts back the token of a photo already delivered**
  (`@geoleaf-plugins/editor` 1.6.0). When a photo taken off-network is uploaded, its URL
  replaces the token on the entity the device stores — and the layer drawing that entity kept
  its own copy, token included, until the next reload. A geometry edit is built from that
  copy: on a gallery holding one photo delivered and another still waiting, moving the point
  sent the two tokens back, and the URL was replaced, on the device and on the server, by a
  token whose file had been reclaimed. The upload now writes the URL onto the layer's copy
  too, announced like any other change of the layer. A gallery whose photos were all delivered
  was not affected; a gallery already damaged keeps its dead token — the file is no longer on
  the device.

- **`realtime-layer` loaded on demand stops with the application**
  (`@geoleaf-plugins/realtime-layer` 1.0.8). Its lifecycle module was registered only before
  the first boot. A host evaluating the bundle once the application runs got neither half:
  after `unmount()` the sources kept polling their feed, for layers that no longer existed, and
  the next `mount()` started a second set. The module is now registered on both loading paths.
  As shipped the late path does not exist — the application preloads the plugin whenever its
  profile declares a realtime layer. Requires `@geoleaf/core` ≥ 3.14.2 for the late path.

- **The map follows a download** (`@geoleaf/core` 3.15.0). A layer declaring `offline.enabled`
  is drawn from the device's store, which it read once, when it loaded. A pull —
  `GeoLeaf.Storage.pullLayer()`, or the download window — rewrote that store and the layer was
  not told: an entity the server had deleted left the device and stayed on the map, an edited
  one kept its old drawing, and a first download left the display file on screen, until the
  page was reloaded. The layer is now given what the store holds as its pull ends, through the
  loader's own path, and `geoleaf:layer:updated` announces it — an open table and an active
  filter follow. An entity still owed to the server keeps its pending mark. A layer that is
  not on the map, or is drawn from the network, is not touched.

- **An entity owed to the server shows it at once, whatever its geometry** (`@geoleaf/core`
  3.15.0). The pending mark — an orange stroke — was set by the restore of pending edits alone,
  at boot: an entity captured or edited since was drawn like any other until the page was
  reloaded. And it was a point's circle stroke only: a line or a polygon owed to the server
  never showed it. The mark is now set as the edit is queued, when the entity is on its layer,
  and removed when the server accepts it; a line carries it on its stroke and a polygon on its
  outline, after a theme switch too. The guide to the offline write cycle presents it.

- **The declared-field diagnostic speaks again when a layer is written** (`@geoleaf/core`
  3.15.0). A field a profile declares and the data does not carry is named in the log when the
  layer loads, and when its style changes — and never again: an OGC refresh, a realtime tick,
  `GeoLeaf.Layers.setData` or `mergeFeatures` could bring data without a declared field, and
  its reader fell back to a default without a word. Every such write now has the layer judged
  again, on what it holds and under the style it wears; a burst of writes is judged once, and
  a field already reported is not reported twice. Nothing is blocked and nothing renders
  differently — it is a line in `GeoLeaf.Log`.

- **« Reset » puts the value shown beside a range slider back too** (`@geoleaf/core` 3.15.0).
  The filter panel's reset moved the slider to its minimum and left the number beside it at
  the value just cleared.

- **A pane its plugin removed is no longer brought back by its host** (`@geoleaf/core` 3.15.0).
  While it is open, a plugin's pane is moved into the mobile sheet or the desktop side panel,
  and given back to its original parent when the host lets go of it. Both hosts gave back every
  node they had moved, without checking that they still held it: a pane its plugin had just
  removed — at `unmount()`, the itinerary pane of `routing` — was re-attached to the page, and
  the next opening built a second pane beside it. A host now restores only what is still
  inside it.

- **A guidance session ends with the application** (`@geoleaf-plugins/navigation` 1.0.3). The
  plugin registered no lifecycle module: after `unmount()` the guidance banner stayed in the
  page, the position watch and the screen wake lock stayed held, and the session went on
  following positions for a map that no longer existed. `unmount()` now stops the session, as
  `GeoLeaf.Navigation.stop()` does, and the next mount does not resume it. Requires
  `@geoleaf/core` ≥ 3.14.2 when the plugin is loaded on demand.

- **The offline window closes with the application** (`@geoleaf-plugins/offline-ui` 1.7.0).
  Open at `unmount()`, the window stayed over the page with its listeners, and covered the
  next application. It is now closed and its listeners are returned; the toolbar button of the
  next application opens a new one.

- **`modules.pwa.offlineDetector.badgePosition` is read whatever the offline engine's state**
  (`@geoleaf/core` 3.15.0). The corner of the connectivity badge was honoured when the offline
  engine was enabled, and written `"topleft"` when it was not — the mode where the badge is all
  the detector does. An application showing the badge alone can now place it.

- **The offline preparation no longer stores a JSON resource that parses to `null` or to a bare
  value** (`@geoleaf/core` 3.15.0). Such a body was written to the cache and handed back as the
  resource. It is now a failed download, named `Nothing storable in the response`, counted with
  the others in the preparation's summary.
- **The schema states the default the code applies for `data.enableProfilePoiMapping`**
  (`@geoleaf/core` 3.15.0). `geoleaf-config.schema.json` declared `false`; the loader has
  always normalised the POI data unless the key is set to `false`, and the configuration
  reference said so. An editor completing from the schema offered the wrong default. Nothing
  changes at run time.

### Documentation

- **A reading of the public pages against the code, before this version** (`@geoleaf/core`
  3.15.0 and the plugins' READMEs). No behaviour changes; several pages said something the
  code does not do. **`map.padding` is `[horizontal, vertical]`** — the schema, the profile
  reference and the configuration guide wrote it the other way round, so a profile written
  from them had its two margins swapped. `map.initialMaxZoom` capped nothing, whatever
  three pages said — it does now, see _Fixed_; `map.minZoom` applies with or without
  `positionFixed`; `map.target` is optional; a profile positions the map with `bounds` **or**
  `center` and `zoom`. The permalink is configured under `modules.permalink`, not
  `ui.permalink`, and the PWA under `modules.pwa`, not a root `pwa` key. The connector's HTTPS
  rule is described as it has been since 1.4.0 in the three core pages that still gave the
  earlier one. The page of CSS variables listed ten tokens that do not exist: it names the
  accent family, the focus ring and the font token. `worker-src blob:` is explained the same
  way everywhere. The editor README configured the plugin under `editorConfig`, which is
  ignored: it is `modules.editor`. `Table.exportSelection()` writes the file itself — the
  table guide said the application had to. The schema gave 12 pt as the default label size;
  it is 12 px, which is 9 pt. `mapOptions.preserveDrawingBuffer`,
  `GeoLeaf.Baselayers.refreshBasemap()`, `GeoLeaf.ThemeSelector.setTheme(id, { keepView })`,
  `ensureGeoLeaf` and `geoleaf:sw:update-waiting` gain the reference entry they lacked. One
  type follows: `pullLayer()` reports `cursorRefused: false` when no offline engine is wired,
  where the member was missing.
- **`terrain.default3D` says what the code does** (`@geoleaf/core` 3.15.0). Its TSDoc said the
  user could disable the relief manually: no control does that. The 3D terrain is activated
  when a basemap whose `default3D` is true is selected, and deactivated when another one is;
  without `default3D`, an `enabled` terrain is never drawn. The type and the schema also said
  `terrain` was valid on vector and tile basemaps only — it is read whatever the basemap type.
  The profile reference listed a `"custom"` value for `hillshade.demEncoding` that the schema
  has never accepted, and the configuration guide named none of the `hillshade.*` keys.
- **A typed read of `GeoLeaf.Table` from a page that is not the table plugin's is guarded**
  (`@geoleaf/core` 3.15.0). The plugin configuration guide called `GeoLeaf.Table.exportLayer()`
  unguarded; the namespace is mounted by the plugin and absent from a page that does not load
  it. The ambient's own note on `GeoLeaf` being declared `| undefined` is rewritten: it said
  what the choice cost this repository's documentation, which is no longer true, and now says
  what it asks of an integrator.
- **Three pages describe the keys the code reads** (`@geoleaf/core` 3.15.0). The scale page
  documented a `scaleConfig` block nothing reads: the control reads `modules.scale`, and three
  of its five defaults were announced `false` where the code applies `true`. Its "disable"
  section turned nothing off — leaving the block out keeps the control, `enabled: false`
  removes it. The table page showed a `tableConfig` block with `pageSize` and
  `virtualScrolling`, two deprecated keys read by nothing, and a row limit of 1000 against
  30000: it shows `modules.table` with the plugin's defaults. The UI components page declared
  `ui.controls`, `showScale` and `scaleType`: each control is a capability with its own
  `modules.<name>` block, and fullscreen is an action of the toolbar.
- **The permalink page writes its configuration where the core reads it** (`@geoleaf/core`
  3.15.0). Four blocks declared `ui.permalink`; the capability reads `modules.permalink`. The
  section on "enabling" it is rewritten as what it is: the permalink is active unless a profile
  turns it off. The path given for the validators named a directory that no longer exists.
- **`attributes.titleField` says what it titles** (`@geoleaf/core` 3.15.0). The layer schema and
  the contract said the key "titles the popup and the side panel". It names one entry of
  `fields`, and titles the surfaces that entry is displayed on: a side panel whose
  `display.surfaces` does not list the field opens without a title — measured.
- **The plugins' READMEs and two core guides state the defaults the code applies**
  (`@geoleaf/core` 3.15.0, `@geoleaf-plugins/editor` 1.6.0, `geocoding` 1.1.4, `measure` 1.0.10,
  `print` 1.3.5, `table` 1.2.0). The `Default` column of a plugin README was read by nothing;
  it is now checked against the plugin's own table of defaults, for the eight plugins that have
  one, and so are the tables of the core guides that name the block they describe. What the
  check found:
    - `PLUGIN_CONFIGURATION_GUIDE.md` announced `'180px'` and `'80vh'` as the minimum and
      maximum heights of the table panel; the plugin applies `"20%"` and `"60%"`.
    - `ui/PERMALINK.md` said the permalink is disabled by default. It is enabled by default —
      a profile turns it off with `modules.permalink.enabled: false` — and its `fields`
      default is the list of seven facets, not "all fields" in prose.
    - The geocoding README gave one French sentence as the default of `placeholder`; the
      plugin applies its translated label `geocoding.control.placeholder`.
    - The editor README had no row for `showAddPoi` and `poiAddDefaultPosition`, and the
      table README none for `csvSeparator` and `csvIncludeGeometry`.
    - Five defaults were written as prose or in a notation no program reads (`enabledTools`
      of the editor and of measure, `tooltipDefaultSize`, `decimals`, the `margins` of print)
      and are now the JSON value itself.
    - `modules.table.exportFormats`, `csvSeparator` and `csvIncludeGeometry` enter the
      parameter inventory.
- **The routing plugin's travel mode enters the parameter inventory** (`@geoleaf/core` 3.15.0).
  `modules.routing.profile` — `car`, `foot` or `bike`, `"car"` by default — was documented in
  the plugin's README and missing from the inventory. The inventory's rows for the plugins are
  now checked against each plugin's own table of defaults, which is how it was found; the same
  check repaired the row of `modules.routing.labelField`, where an unescaped `|` in the type
  cell had shifted every cell after it and made its default unreadable.
- **Comments, messages and reference pages no longer cite internal task numbers**
  (`@geoleaf/core` 3.15.0, `@geoleaf-plugins/editor` 1.6.0, `@geoleaf/field-renderer` 1.4.3,
  `@geoleaf-plugins/table` 1.2.0). Source comments, TSDoc, test titles, schema descriptions
  and several pages under `docs/` referred to the numbered tasks of a planning document that
  is not part of this repository — a reference no reader could follow. Each one is replaced
  by the reason it stood for, or removed where it only recorded when the line was written.
  No behaviour changes: for `@geoleaf-plugins/table` this entry alone is one test comment.
- **The first example of the offline-ui README guards what is optional**
  (`@geoleaf-plugins/offline-ui` 1.7.0). It called `GeoLeaf.Storage.isOffline()` and
  `getStats()` unguarded, although the façade is inert until the offline engine loads and its
  members are optional. The index signature removed above is what let it compile.
- **The quickstart tutorial boots as written** (`@geoleaf/core` 3.15.0). Copied file for file,
  the project of `QUICKSTART_TUTORIAL.md` drew its map and nothing else: no tooltip, no popup,
  no side panel, no filter panel. Its layer declared `tooltip`, `popup` and `sidepanelConfig`,
  three keys no code reads and the layer schema refuses; its taxonomy and its `ui.json` were
  written in a layout that predates the current one; and two files it referenced — the style
  and `cluster.json` — were never given, so the browser logged a style error. The steps are
  rewritten in the form the code reads (`attributes` for the three information surfaces, a
  named taxonomy, `modules.filter`), every file is given, and each block that is a whole
  profile file is now validated against its schema when the documentation is checked. The
  "Complete Example" of `config/LAYER_CONFIG.md` carried the same three keys and follows.
- **Four parameters the code reads enter the configuration reference** (`@geoleaf/core`
  3.15.0). `modules.offline.enabled` — the gate of the offline capability itself —,
  `modules.offline.banner.enabled`, `modules.offline.drain.pollIntervalMs` and
  `modules.pwa.offlineDetector.badgePosition` were declared by their capability and listed in
  neither the configuration guide nor the parameter inventory. The inventory's rows for the
  in-core capabilities are now checked against what each capability declares, which is how
  the four were found; the same check corrected the default written for
  `modules.permalink.fields`, announced as ten fields for a list of seven.
- **Three `performance` keys that nothing reads leave the guides** (`@geoleaf/core` 3.15.0).
  `maxConcurrentLayers`, `layerLoadDelay` and `fitBoundsOnThemeChange` were still shown in
  examples and recommended by two troubleshooting tips against slow loading — advice that
  changed nothing, in a block the profile schema refused. The two guides that carried them
  have since left this version altogether (see _Removed_); `PROFILE_JSON_REFERENCE.md`, which
  said the whole `performance` block was removed, describes its one key.
- **The configuration guide no longer calls `map.target` a CSS selector** (`@geoleaf/core`
  3.15.0). It gave `"#geoleaf-map"` as the default and described both `map.target` and
  `map.id` as selectors; the boot resolves them with `document.getElementById`, so the value
  is a bare id and a leading `#` finds nothing. The guide also listed `map.mapOptions` as a
  pass-through to the engine's constructor: no code reads that key from a profile, and the
  row is gone.

## [3.14.2] - 2026-10-04

### Removed

- **The `security.httpsOnly` configuration key, which nothing read** (`@geoleaf/core` 3.14.2).
  The key was typed (`SecurityConfig`, `GeoLeafConfig.security`) and shown by two configuration
  guides as the way to refuse `http:` resources. No code ever read it, and the JSON schemas had
  already dropped it: a configuration that set it changed nothing while reading like a
  hardening. The type and the two passages are gone. `validateUrl(url, base, { httpsOnly: true })`
  is unchanged — it is an option of the call, and hardens the call that passes it; its error
  message no longer names a configuration key. To refuse `http:` for a whole deployment, use
  the deployment layer: CSP `upgrade-insecure-requests`, HSTS.

### Fixed

- **A vector-tile layer declared `polyline` or `multiline` draws its lines** (`@geoleaf/core`
  3.14.2). Both names are admitted by the layer schema, and `polyline` is the one the
  configuration guide gives a line layer. The vector-tile path chose its rendering from lists
  of its own, which held neither: such a layer was created without a single rendering layer —
  nothing on the map, no error, no warning. The vector-tile path now reads the same geometry
  vocabulary as a GeoJSON layer, so every value the schema admits is drawn. A geometry that
  names no family at all — a typo handed to `GeoLeaf.Layers.create()`, which does not validate
  against the schema — still draws nothing, and a warning now says so.

- **An application mounted again gives its plugins back, and takes them down when it is
  unmounted** (`@geoleaf/core` 3.14.2, `@geoleaf-plugins/connector` 1.3.5, `editor` 1.5.7,
  `geocoding` 1.1.3, `measure` 1.0.9, `position-share` 1.0.2, `print` 1.3.4, `table` 1.1.3).
  `GeoLeaf.mount()` unmounts the application and boots it again; a plugin was reached by
  neither, unless it had been loaded before the first boot — and then for two plugins only.
    - **The toolbar lost the button of every plugin loaded on demand.** Both toolbars are rebuilt
      at each boot, and offered the slots declared with `registerLazyForAction()` only for the
      plugins not loaded yet: once the user had opened the table, the editor, a measure or the
      print flow, the next mount drew the toolbar without them. The slots are now drawn whether
      the bundle is loaded or not; a plugin loaded before the boot still declares its own.
    - **A plugin loaded after the boot was never torn down.** The module registry only tore
      down the modules it had initialised itself. A lifecycle module registered after `init()`
      is now torn down with the others, and initialised like them from the next boot on.
    - **What stayed in the page after `unmount()`**: the table panel, open, with `gl-table-open`
      on `<body>`; the menus of the editor and of the measure tools, in the map container; a
      print area being selected, still catching clicks; the search bar of a geocoding plugin
      loaded on demand. Each is now removed with the application.
    - **What did not work on the next map**: the editor and the measure tools kept the map of
      the previous application, and a tool armed drew nothing; the credential button of the
      connector was not put back; a configured connector kept `window.fetch` but the tiles of
      the new map left without their token until a basemap switch. All are wired again at each
      boot. On the lazy path, the editor also wired itself a second time at the next
      `geoleaf:map:ready` — it is now wired once per map.
    - **A position being shared kept being sent.** The emission loop of `position-share` is a
      timer of the plugin: `isEmitting()` still answered `true` once the application was
      unmounted, and positions left again as soon as a location watch was active. `unmount()`
      stops it; emission started by hand is not resumed on the next application.

    One thing is left alone on purpose: `unmount()` does not undo `GeoLeaf.Connector.configure()`.
    The session is the host's, set once for the page — `window.fetch` keeps its token, and the
    next application is authenticated without configuring again.

    On `@geoleaf/core` 3.13.0 to 3.14.1, a plugin of these versions loaded after the boot is not
    torn down, as before, and the registry logs a warning when it registers.

## [3.14.1] - 2026-10-03

### Fixed

- **A hatched layer keeps its pattern when a basemap switch makes the engine rebuild the style**
  (`@geoleaf/core` 3.14.1). A hatch is an image GeoLeaf draws and hands to the engine, and an
  image is not part of the style. MapLibre first tries to diff the outgoing and incoming styles,
  and keeps its images when it can; when it cannot — an incoming vector style that declares
  `terrain` or `centerAltitude` — it rebuilds the style from scratch, with an empty image store.
  The layers were carried into the new style, the patterns they name were not: a pattern-only
  fill drew nothing until the page was reloaded. The patterns are now put back after every style
  change, for a profile with or without an icon sprite. A switch the engine can diff was never
  affected.

- **A gallery's photos follow the same road as a single photo** (`@geoleaf/field-renderer`
  1.4.2, `@geoleaf-plugins/editor` 1.5.6). The gallery field had been left out of it, on two
  counts. With an upload endpoint, a photo taken off-network was stored without the field it
  belongs to: once the network was back the file was uploaded, its local copy reclaimed, and
  nothing wrote the returned URL onto the feature — the feature kept a `gl-img:` token that
  designated nothing, and sent it to the server. With no endpoint, the gallery wrote a `blob:`
  object URL into the attribute, a value that dies with the page. The gallery now hands the
  host its field, with or without an endpoint, and the editor writes each URL back in place of
  its token — in the list, found by value, so a gallery reordered or trimmed while a photo
  waited is left as the user arranged it. A token the attribute no longer holds is not written
  back at all, which also applies to a single photo replaced before its upload landed. Photos
  already lost to this defect are not recovered: their tokens designate files no longer on the
  device.
- **The preview of a photo waiting for its upload is displayed** (`@geoleaf/field-renderer`
  1.4.2). A host that keeps a capture answers its token with an object URL on the stored file;
  the library ran that URL through the protocol check it applies to values read from data,
  which does not admit `blob:`, and the preview came out empty — a blank strip in the form, for
  the single photo and the gallery alike. An object URL answered by the host's preview resolver
  is now displayed, in the form and in the lightbox. Nothing else is admitted: any other answer
  of the resolver, and a `blob:` value read from the data, are checked as before.

## [3.14.0] - 2026-10-02

### Added

- **`defaultVisible` and `cluster` are declared by the layer schema, for FlatGeobuf layers**
  (`@geoleaf/core` 3.14.0). The FlatGeobuf plugin reads both at the root of a layer's
  configuration, and its README shows them; the layer schema is closed and declared neither, so
  a configuration copied from that README failed profile validation. Both are now accepted, as
  booleans, on a layer declaring `plugin: "flatgeobuf"` — and refused on any other layer, where
  nothing reads them: visibility there belongs to the themes, and clustering to the `clustering`
  object. The published schema and the profile types generated from it carry the two keys. The
  plugin itself is unchanged.

## [3.13.1] - 2026-10-01

### Removed

- **The "profile loaded" toast, which never showed.** Its listener was laid while the modules
  start, after `geoleaf:profile:loaded` had fired — once per page, a profile switch reloading it.
  The library therefore never rendered that toast; only an event emitted by hand reached it. The
  listener, its retry on `geoleaf:map:ready` and the `toast.profile.loaded` label are gone. The
  event itself is unchanged, and the "theme applied" toast still follows a boot.

### Fixed

- **`@geoleaf-plugins/table` 1.1.2 — a KML or GPX export names a feature as the table does.** A
  feature with no identifier of its own is given a synthetic one, `__gl_row_<n>`. The table
  counted the synthetic identifiers handed out so far; the KML and GPX exports passed the
  position in the exported array. On a layer mixing identified and unidentified features — and
  on any selection — the same feature was `__gl_row_2` in the table and `__gl_row_5` in the file.
  One function now numbers a layer for both, and a selection is exported with the identifiers
  its features already have. Only the `<name>` of a placemark or waypoint changes; GeoJSON, CSV
  and Excel exports never carried it.
- **The editor's drawing chunk carries one copy of Terra Draw, not two**
  (`@geoleaf-plugins/editor` 1.5.5). The MapLibre adapter resolved its `terra-draw` peer against
  an older copy than the one the editor declares, and both were bundled in the chunk loaded at
  the first drawing tool. One copy remains — 1.32.3, the one the editor already ran. The chunk
  loses about 6 KB (1.3 KB gzipped).
- **The offline-ui README describes the plugin that ships** (`@geoleaf-plugins/offline-ui`
  1.6.3). It still listed the storage, the write queue and the connectivity detection as the
  plugin's — they are the core's —, said the core was a `dependencies` entry when it is a peer,
  and documented `getStats()` with a `sync: { pending, failed }` block and a `tileCacheSize`
  that do not exist. The statistics are `features`, `outbox` and `conflicts` counts.
- **A vector-tile layer declared `"mixed"` confines each of its sub-layers to its geometry.** Its
  fill, line and circle sub-layers were built on the same source-layer with no filter, and the
  engine does not check the geometry type when it fills a bucket: a circle was drawn on every
  vertex of the lines and polygons. They now carry the geometry guard the GeoJSON layers already
  had. A layer of a single geometry kind is unchanged.
- **`Baselayers.init()`'s example passed an option that does not exist.** Its `@example`, its
  `@param` and the Baselayers page said `defaultKey`; the option is `activeKey`. The ghost key
  was read by nothing, and the example activated the first registered basemap instead of the one
  it named.
- **`pulledPartial` no longer claims the runs the cap cuts short.** Its description said a pull
  "the hard cap cut short" was reported `pulledPartial`. Such a run goes to its end and is
  reported `pulled`; the status is the one of a pull the caller aborted or the page left
  mid-run. The offline-ui overview (`@geoleaf-plugins/offline-ui` 1.6.3) also described stored
  photos as base64 strings ending `synced`: they are Blobs carrying an uploaded flag, purged once
  uploaded.
- **Three descriptions of the write path said something else than the code.** The schema said a
  layer whose write target is disabled "has no outbox": its edits are kept locally, then set
  aside as `layerNoLongerWritable`. It did not say that an absent `write.properties` sends every
  property. And the editor's README (`@geoleaf-plugins/editor` 1.5.5) described
  `persistence.mode: "auto"` as an online/offline detection, which it has not been for a while —
  it also now says that `persistence.dialect` (default `"rest"`) and a layer's `write.dialect`
  (default `"collection"`) govern two different paths.
- **A profile that declares no `themes` no longer asks for a `themes.json`.** The theme selector,
  mounted on `geoleaf:app:ready`, still asked the theme loader, which fell back to the legacy
  `profiles/<id>/themes.json`: a `404`, retried one second later, and a console error on every
  page load. A modular profile without a `themes` block is now recognised before any request.
  `geoleaf:themes:ready` is still emitted for it, without an `error`.
- **A shared link keeps its layers and its filter on a profile that declares no `themes`.** When
  the link carries no theme, the layer visibility and the filter it carries were restored on the
  first `geoleaf:theme:applied` — an event a profile without `themes` never emits, so they were
  lost without a word. They are now restored right after `geoleaf:app:ready` when no theme was
  applied.
- **The offline database's v3 migration can no longer abort the upgrade.** It rewrites the
  `uploaded` flag of the stored images and runs only for a database older than v3. Its comment
  promised never to fail the upgrade over the migration, and it did not hold: a failed cursor
  read was logged without being cancelled, a failed rewrite had no handler, and an exception in
  its success handler was not caught — each aborts the version change, hence the open, and the
  engine falls back on a store with no persistence. The three are now guarded, as the v7 repair
  already was.
- **`@geoleaf-plugins/realtime-layer` 1.0.7 — installing the plugin no longer installs a
  command-line toolchain.** `gtfs-realtime-bindings` was declared as a runtime dependency although
  the plugin bundles it in its `gtfs-rt` chunk and no published file imports it: every install
  pulled it, and with it `protobufjs-cli` and its own tree, which nothing loads. It is now a
  development dependency. The published files are unchanged.
- **`@geoleaf-plugins/print` 1.3.3 bundles DOMPurify 3.4.16.** The PDF export's lazy chunk
  embeds the copy its PDF library depends on; it moves from 3.4.13 to a release that closes a
  low-severity advisory. Nothing else of the print bundle changes.
- **`@geoleaf-plugins/print` 1.3.3 — a printed map credits its basemap.** The footer asked the
  map for an attribution text through a method that does not exist, and the off-screen map is
  created without an attribution control: no printed page carried the credit of any provider. The
  footer now prints the credit the active basemap declares — `attribution`, or the legacy
  `options.attribution` — as plain text, before the description. A credited basemap reserves
  the footer band by itself, so the map zone is 10 mm shorter on a page that had no description.
- **`Core.destroy()` called from a `geoleaf:app:ready` listener no longer leaves an uncaught
  error.** The scale bar and the coordinates readout mount on that event; a destroy run by a
  listener laid before theirs let them mount on the map just destroyed — "map is not ready",
  thrown to the page. Both are disarmed when the last map is destroyed. `Core.destroy()` is still
  not an unmount: an application started by `boot()` is taken down by `GeoLeaf.mount()`.
- **A creation the server acknowledges without its row is no longer "synchronised" with no
  identity.** A `2xx` answered with `[]` came out a plain success: the entity was marked
  synchronised without a server identity, and every later edit of it was never sent. GeoLeaf now
  looks the row up by its client identity, as it does after a `409`: found, the identity is
  recorded; absent, the server wrote nothing and the edit is retried, then set aside as
  `rejectedByServer`; unreadable, it is retried. An answer with no readable body — a `204` —
  keeps its reading, which the server contract states.
- **An edit that fails is attempted four times, not three.** The retry delays were announced as
  30 s, then 2 min, then 8 min, and the last one was never waited: with three attempts in all, the
  third failure set the edit aside. A server away for three minutes therefore set the whole queue
  aside until someone pressed "retry all". With four attempts the three delays apply, and an edit
  is set aside after about ten minutes of failures instead of two and a half.
- **"Sync now" is sent during the pause that follows a 401.** The sync bar's button and the send
  button of the offline window went through the automatic path, which a dead session pauses:
  they did nothing, without a word, while still being offered. A press is the operator saying
  the session is back, and it now runs a pass. If the session is still dead, that pass stops at
  its first 401 and sets one more entry aside, as any pass does.
- **A layer with clustering switched off keeps the filter's GPU path.** The filter took any layer
  carrying a `clusterRadius` or a `disableClusteringAtZoom` for a clustered one, without reading
  the decision: a layer declaring `clustering: { enabled: false }` beside its radius had its
  source re-fed whole on every filter pass. The decision is read first; a layer that says nothing
  is still treated as possibly clustered.
- **Switching from a vector basemap to a WMS, an image or a hillshade basemap shows it.** After a
  vector basemap the incoming one was built by the XYZ tile constructor whatever its type; these
  three forms carry no tile template, so the map got an empty raster source and still announced
  the change. The switch now builds the source of the basemap's type, as a switch between raster
  basemaps always did.
- The shipped schema of a layer said that a layer reading the local store "is truncated just like
  the one that fills it". Only the pull reads `offline.maxFeatures`: on a layer that declares no
  `offline.source`, `maxFeatures` and `maxAgeMs` have no effect. The `$comment` of the `offline`
  block says so.
- The contract described the `layerNoLongerWritable` reason as "the layer stopped being editable
  between capture and push". Its only producer is a `write` target that is absent, switched off
  or without an `endpoint`; `edition` is not read again when an entry is pushed. The TSDoc of
  `QuarantineReason` says what the reason covers.
- **A token store the browser cannot read no longer stops `configure()`**
  (`@geoleaf-plugins/connector` 1.3.4). A failed read — a request that errors, or a store missing
  from a database of the same version — rejected instead of answering "nothing stored", and the
  rejection reached `configure()` before the fetch interceptor was installed. The read now
  degrades as the write and the delete already did, and the database connection is closed on a
  failure as well.
- **A refused renewal is asked once, not three times** (`@geoleaf-plugins/connector` 1.3.4). A
  refusal was forgotten as soon as it was received: on an expired session `configure()` asked for
  the renewal, the read before the first request asked again, and the `401` path of that request
  a third time, before the session was declared ended. The refusal is now remembered for as long
  as the refused token is the one stored — a sign-in, a sign-out or a reload forgets it.
- **A sign-in is held to the rules of a renewal** (`@geoleaf-plugins/connector` 1.3.4). The
  15-second budget of a sign-in stopped at the response headers: a body that stalled after them
  left the login window waiting for as long as the connection stayed open. It now covers the body.
  The answer was also read less strictly than a renewal's — an `expiresIn` of `0` or below, or a
  `token` that is not a string, was accepted and the session stored already expired. Both are
  refused, as a renewal refuses them.
- **Two login windows can no longer stack** (`@geoleaf-plugins/connector` 1.3.4). Only the guided
  reconnection checked that a window was already open; `configure()` on an absent session,
  `openLoginModal()` and the credential button each opened their own. Two windows then carried
  the same element ids and one promise each: signing in through one left the other open, and
  closing the one `configure()` had opened rejected it on a valid session. A call made while the
  window is on screen now joins it and shares its promise.
- **A request whose session could not be renewed gets the server's own `401` back**
  (`@geoleaf-plugins/connector` 1.3.4). In every branch that does not replay the request — a
  refused renewal, one that could not conclude, a host with no token to give — the interceptor
  answered with a synthetic `401` carrying neither headers nor body. The server's response is
  returned untouched: a `WWW-Authenticate` challenge now reaches the caller.
- **A form that is saving can no longer be closed under its write** (`@geoleaf/field-renderer`
  1.4.1, bundled in `@geoleaf-plugins/editor` 1.5.5). While `onSave` or `onDelete` was in flight
  the three buttons were disabled, but the cross, Escape and a click on the backdrop still closed
  the form — a cancel, which withdrew the drawn shape while its write was landing. A non-forced
  close is now ignored until the write settles, and the cross is disabled with the buttons.
- **Two gestures of the form at the finger** (`@geoleaf/field-renderer` 1.4.1, bundled in
  `@geoleaf-plugins/editor` 1.5.5). A photo opened from the form showed BEHIND it — its lightbox
  carried an inline `z-index` below the form's overlay. And a tap on the tags zone, beside the
  pills, did not give the focus to its input although the zone shows a text cursor.
- **Ctrl+Z no longer undoes the creation whose form is open** (`@geoleaf-plugins/editor` 1.5.5).
  The shortcut skipped text fields only: with the focus on a button of the form, or fallen back
  on the page after a click on the backdrop, it undid the shape under its own form, and a save
  then persisted a feature no longer on screen. Undo and redo are ignored while a modal dialog
  is open.
- **`GeoLeaf.Measure` called before the map says so** (`@geoleaf-plugins/measure` 1.0.8). A call
  that came before the map existed returned without a word; one that came while the map style
  was still loading let `addSource` throw — from a toolbar listener, an uncaught error on the
  page. Both now warn in the console, naming the signal to wait for, and the next call
  initialises the tool as before.
- **A download that did not happen is no longer announced as done**
  (`@geoleaf-plugins/offline-ui` 1.6.3). `cacheProfile` resolves with an `error` when nothing was
  downloaded — a second click while a stopped download was still finishing its page, a cache
  switched off. The control read `cancelled` only, and showed "0 resources", then "profile
  downloaded: 0 B". It now reports the failure, with the reason.
- **The "clear the cache" confirmation says what it deletes** (`@geoleaf-plugins/offline-ui`
  1.6.3). It asked to delete the offline cache "for this profile"; the same gesture also empties
  the basemap tile cache, which every profile shares. The message says so, in the six languages.
  What is deleted does not change.
- The README of `@geoleaf-plugins/connector` (1.3.4) documents `GeoLeaf.Connector.logout()` and
  the `geoleaf:connector:signed-out` event, which it had never named.

## [3.13.0] - 2026-09-29

### Added

- **`GeoLeaf.mount(el, options)`** — the application a host mounts, unmounts and mounts again.
  It boots as `GeoLeaf.boot()` does, with the same options, and returns at once a handle:
  `ready` (a promise settled by the boot: resolved on `geoleaf:app:ready`, rejected with a
  `GeoLeafMountError` — `reason`, `phase` — on a failure, an abort or an unmount before it was
  ready), `unmount()`, `on(event, handler)` (the page's event bus, every subscription removed at
  unmount) and `getMap()`. `unmount()` takes the WHOLE application down — modules, controls,
  panels, map, and the state they held — and the next `mount()` gives it back whole. `el` is the
  map container, an element or its id. Still one application per page: a `mount()` while one is
  alive — mounted by `mount()` or by `boot()` — unmounts it first, and its handle goes inert.
  `Core.destroy()` is unchanged: it removes the map alone, and is not an unmount.
- **`boot({ maplibregl })`** (and `mount(el, { maplibregl })`): the MapLibre GL JS engine handed
  over as an option. MapLibre 6 no longer sets `globalThis.maplibregl`; the core puts it there,
  where every reader looks for it.
- **`reason: "engine"`** on `geoleaf:boot:failed`: no MapLibre GL JS engine was found when the map
  was built. It failed as `"map"` before — the answer also given for a missing container. The
  union is wider: a `switch` that covered every reason needs the new case.
- `geoleaf:boot:aborted` carries `reason: "unmounted"` when an application is unmounted while it
  is still starting.
- `ModuleInitOptions.shouldContinue`: asked before each module's `init()`, `false` stops the
  initialisation there. `ModuleRegistry.destroy()` now tears down only the modules that started,
  and is refused while `init()` is running.
- **The profile schemas and their types ship with the package.** The ten JSON Schemas that judge
  the files of a profile, at `@geoleaf/core/schemas/<name>.schema.json` — byte for byte the ones
  the repository validates its own profiles with — and TypeScript types generated from them at
  `@geoleaf/core/schemas` (`type`-only): `GeoLeafProfile`, `GeoLeafRootConfig`,
  `GeoLeafLayerConfig`, `GeoLeafLayerStyle`, `GeoLeafBasemaps`, `GeoLeafCoreFeatures`,
  `GeoLeafLayersIndex`, `GeoLeafDataMapping`, `GeoLeafThemes`, `GeoLeafUIConfig`. A profile can now
  be validated with what npm gives. The types are an upper bound of the schemas — every file a
  schema accepts type-checks; conditional and presence rules are not expressed, the verdict stays
  with the schemas. They compile under ajv's `strict: true`, with `allowUnionTypes`. Their
  `description`s and `$comment`s lost their pointers to the project's internal notes. Under
  `modules`, the profile schema names exactly the plugin blocks a plugin reads, and leaves each
  one open: neither the core nor a plugin reports a key it does not know, so a misspelled key is
  silently ignored.
- **A field a profile names and its data does not carry is said when the layer loads.** A profile
  names the properties of its data in free text, and a name the data lacks read `undefined`: the
  taxonomy fell back to the category's icon, an attribute row vanished, a style rule never
  matched — without a word. Each field a layer's readers declare — `categoryField` /
  `subCategoryField` of its taxonomy, a style rule's `when.field`, a displayed
  `attributes.fields[].field`, the label's `field`, `searchable.fields`, the `field` / `subField`
  of a filter descriptor that lists the layer — is now looked for in up to 1 000 of its features,
  evenly spread, under the rule of the code that reads it. One carried by none is named in one
  `Log.warn` per layer, with its configuration key and, when only the case differs, the name the
  data carries. A property present with `null` counts as carried; an empty layer is not judged;
  each field is said once per page, and again after an unmount. A switched style is judged too.
  Nothing throws and nothing renders differently. Not judged: vector tiles, a layer loaded by a
  plugin, and the writes after the first load.

### Changed

- **`boot()` after an unmount starts the application again.** `boot()` while an application is
  mounted is still refused, as before.
- `@geoleaf-plugins/realtime-layer` 1.0.6 and `@geoleaf-plugins/geocoding` 1.1.2 unmount with the
  application: the real-time sources stop, the search bar goes. Both register their teardown
  before the first boot; loaded after it, they are not unmounted. A plugin that wires itself
  once, when its script loads, does not come back after a remount.

### Fixed

- **What an application left behind it once torn down** — found by making the teardown reachable,
  each measured: the next map got no basemap; the permalink kept syncing the destroyed map;
  the theme was not fitted again; `onPerformanceMetrics` fired on the first boot only; the
  proximity filter released none of its document listeners; the desktop panel's theme buttons
  left a listener on `window` each; the reveal of a boot unmounted before it revealed could fire on
  the next boot; the configuration of the next boot was merged into the previous one; a capability
  whose teardown threw never started again.
- **The offline write cycle's members of `GeoLeaf.Storage` are typed.** `applyEdit`, `mayEdit`,
  `canQueueWrites`, `pushOutbox`, `requeueQuarantined`, `requeueAll`, `discardQuarantined`,
  `requeueableReasons`, `listConflicts`, `clearConflicts`, `whenReady` and
  `Storage.DB.listPendingEdits` were typed `unknown` by the published namespace, so a TypeScript
  project could not call them without a cast. They now carry the facade's own signatures.
- The documented example of `discardQuarantined()` did nothing: it listed through
  `Storage.listPendingEdits`, which does not exist (the method is on `Storage.DB`), and read `id`
  where the entry carries `entryId`. Fixed, with the example of `requeueableReasons()`, which read
  a motive no public listing returns.

## [3.12.0] - 2026-09-27

### Added

- **`geoleaf:layer:updated`** (`{ layerId }`): a layer's store changed through `GeoLeaf.Layers` —
  once per call of `setData`, `clear`, `addFeature`, `removeFeature` (when it removed something),
  `updateFeatureId`, `mergeFeatures`, and `patchFeature` with `{ rerender: true }`. Not for a
  silent `patchFeature`, a visible subset or a layer's load — nor for a writer of a whole
  collection outside `GeoLeaf.Layers`: a real-time layer's ticks, an OGC layer's auto-refresh, a
  direct `GeoLeaf.GeoJSON.updateLayerData`. The open table and the active filter now listen to it.
- **`GeoLeaf.Layers.hideFeatures(layerId, ids | null)`** hides features, matched on
  `properties.id` — and, on a vector-tile layer, on the tile's own feature id too — without
  touching the store or the layer's filter: the layer shows what passes its filter and is not
  hidden (on a clustered layer, a hidden point still counts in its bubble). The editor hides the
  feature it edits this way.
- `IMapAdapter.setLayerFilter(id, filter, owner?)`: a layer holds one filter per owner and draws
  what passes all of them. The default owner, `"filter"`, is the one every existing call writes.
- **`THIRD_PARTY_LICENSES.txt` in every package that bundles third-party code** — the core and
  `@geoleaf-plugins/cog` 1.0.5, `editor` 1.5.4, `file-import` 1.0.6, `flatgeobuf` 1.0.4,
  `measure` 1.0.7, `navigation` 1.0.2, `print` 1.3.2 and `realtime-layer` 1.0.5. Minification
  had stripped every license comment of the code these packages bundle, and their tarballs
  carried GeoLeaf's own license alone. The file lists what the built bundle actually carries,
  with each license text as its authors ship it — or, for a package that ships none, the
  standard text of the license it declares, said as such — followed by the license comments of
  the bundled source files, and, for a package published already built (jsPDF, Terra Draw), of
  the original sources its own source map carries: the notices of the code a package vendors
  (Adobe's JPEG encoder and Google's WebP decoder in jsPDF, rbush and Turf in Terra Draw, pdf.js
  code in geotiff, Zstandard in zstddec) live there and nowhere else. They are copied as those
  sources carry them — where an upstream notice is reduced to its copyright line or to an
  attribution, so is the copy.

### Fixed

- **A filter set on a clustered layer no longer draws its clusters as points and its points as
  bubbles** (`IMapAdapter.setLayerFilter`). The caller's filter replaced the predicates a
  clustered layer's sub-layers are built with, and clearing it removed them for good. The filter
  is now composed with the one each sub-layer was built with, which also keeps the geometry guard
  and an icon layer's own filter. A bubble carries none of its points' properties, so a filter
  that requires a property value still hides every bubble, while one that passes a feature
  lacking it — `hideFeatures`' exclusion — keeps them (the core's own filter re-feeds a clustered
  layer instead).
- **The open table follows its layer** (`@geoleaf-plugins/table` 1.1.1, with core 3.12.0). A feature created,
  edited or deleted did not reach the open table until the next filter or visibility change.
- **An active filter judges a feature added, edited or restored.** Such a feature was hidden
  even when it passed — or, on layers the filter re-feeds, shown even when it failed — and the
  « no feature matches » line kept the previous verdict.
- **Editing a feature under an active filter no longer lifts the filter**
  (`@geoleaf-plugins/editor` 1.5.4, with core 3.12.0). Selecting a feature put every filtered-out
  feature back on the map, and releasing it cleared the filter while the panel still showed it
  active. With an older core the editor behaves as before.
- **The editor deletes the selected feature from its interface** (`@geoleaf-plugins/editor`
  1.5.4). Deleting from the pill's button or with the `Delete` key, then confirming, deleted
  nothing: no `geoleaf:editor:feature-deleted`, no write, the feature still in its layer, and no
  message. Removing a selected shape makes the drawing engine deselect it first, and the
  editor's deselect handler put the original back as for an abandoned edit, then the engine threw.
  After a move, the deletion did leave, but the move was also written as an update and the
  feature announced by `geoleaf:editor:feature-saved`. The selection is now released before the
  shape is removed: the deletion is the only write, the feature leaves its layer once the write
  answers, and deleting a creation still in the offline outbox withdraws it — nothing is sent.
- **A deletion confirmed from the keyboard is carried out** (`@geoleaf-plugins/editor` 1.5.4).
  With the select tool armed, `Enter` on the confirmation's own button was taken for « leave the
  select tool »: the button did not activate, the selection dropped under a dialog still open,
  and its « Delete » then deleted nothing, without a word. `Delete` pressed inside the dialog
  opened a second confirmation over the first. A key pressed in a modal dialog now belongs to
  the dialog. And the drawing engine's own `Delete` binding, which removed a selected shape with no
  confirmation, no undo and no write, is switched off — `Escape` still deselects.
- **`Enter` presses the tools pill's buttons** (`@geoleaf-plugins/editor` 1.5.4). With the select
  tool armed, `Enter` on the pill's Delete, Undo or Redo button left the select tool instead, and
  the button never activated. `Enter` on a button or a link is now the button's or the link's.
- **The pending-sync badge leaves an entity once it is pushed.** At load, the entities still owed
  to the server are put back on their layer with the orange « pending » stroke. When the drain
  then pushed one, the server's answer reached the device's store but not the layer: the stroke
  stayed until the next load, saying « owed » of an entity the server already held. It now goes
  as soon as the push is answered — unless the entity was edited again while the push was in
  flight, in which case it is still owed and keeps it.
- **A vector-tile layer is created once at boot, without an error.** The profile loader reached
  the layer while the map's own style was still loading, and MapLibre refused the source with
  « Style is not done loading »: the layer was logged as failed, and only a later pass of the
  theme applier created it. Its creation now waits for the map's style.
- **The editor no longer rewrites a map source it cannot find** (`@geoleaf-plugins/editor`
  1.5.4). When a saved or deleted feature was not in its layer's store, a fallback rewrote the
  map source instead — looking for a source name the core never uses, so it found nothing and
  only warned. It is removed: the original is shown back, and the write, which has already left,
  reaches the layer at its next load. On a vector-tile layer, which keeps no feature, this is said
  as information, not as a warning.
- **A device that edited existing features before 3.4.0 no longer draws them twice.** Until
  3.4.0, modifying an existing feature through the offline queue wrote a second record for it,
  which no later download could merge: the layer drew the feature twice. The local database moves
  to version 7, and its upgrade merges each pair once — keeping the record that carries unsent
  work, with its server identity back, and removing the other. When both carry unsent work,
  nothing is removed and the pair is logged.

## [3.11.2] - 2026-09-27

### Removed

- **`storage.notif.cacheEvicted` leaves the dictionaries of `@geoleaf-plugins/offline-ui`**
  (1.6.2). The core announces a budget eviction itself, under the same key in its own six
  dictionaries, and a core label is read before a plugin one: the plugin's copy was never shown,
  with any core version. Nothing changes for an integrator — a profile's `labels` override of
  the key still applies.

### Fixed

- **A feature created with the editor is in its layer at once, under its identity**
  (`@geoleaf-plugins/editor` 1.5.3). Modifying and deleting already went through the layer's
  store (`GeoLeaf.Layers`); creating did not. A point placed with « add a point » vanished with
  its marker until the next load. A drawn shape stayed in the drawing layer with no identity, so
  moving it was never saved, and deleting it left its creation queued, back at the next load.
  Nothing found either one: not `GeoLeaf.Layers.search`, not `getFeatureById`, not the session
  export. The created feature now enters its layer's store under the identity its write returned,
  and the layer draws it. That identity is the server's id, or, for a write the offline outbox
  holds, the client key the core minted (`loc:…`), kept for the rest of the session. A drawn
  shape is then handed over to its layer: it is selected through the layer like any other
  feature, and its later edits reach the outbox or the server under that identity. The drawing stays only
  when the layer cannot take the feature: a vector-tile layer, a layer the store does not hold,
  or a backend answering a creation without an id. The open table and an active filter do not
  follow the new feature until their next refresh, as for an edit.
- **`geoleaf:editor:feature-saved` carries the identity of a creation.** `featureId` was `""`
  for any creation the outbox held; it is now the client key (`loc:…`).
- **A queued creation comes back once, under its identity, at the next load.** The device stores
  a creation as the form submitted it, with no `id`. The restore of pending edits put it back on
  its layer without one: one more copy per restore pass (up to two per boot), none findable by
  `getFeatureById`, none editable. The device-first read of a layer served it the same way. Both
  now give the feature its record's identity: the server's id once it has one, else its client
  key.
- **The client key never leaves as an attribute.** An edit of a created feature sends its
  properties back, the client key among them. Stored as an attribute, it left for the server as
  `id: "loc:…"` on any layer declaring no property whitelist. It is now kept out of the stored
  feature: the key already travels as the client identity (`local_id`).
- **An edit no longer sends back a photo token already delivered** (`@geoleaf-plugins/editor`
  1.5.3). Once a photo is uploaded, its URL is written on the stored feature, while the copy the
  layer holds still carries the token. An edit sent that token back, and it replaced the URL.

## `@geoleaf/field-renderer` 1.4.0 · `@geoleaf-plugins/editor` 1.5.2 - 2026-09-27

Published without a core release: `@geoleaf/core` stays at 3.11.1.

### Removed — BREAKING: the dropdown cascade of `@geoleaf/field-renderer` 1.4.0

`createFieldRendererBridge` no longer filters a dropdown's choices by the value of another one.
A field carrying `dependsOn` and `optionsByCategory` now renders its own `options`, like any
dropdown; the two keys are ignored.

**Why it goes, and without an announcement.** Its one reader, the category → subcategory
adapter of the former `@geoleaf-plugins/addpoi`, left with that plugin. No profile can declare
it: the layer schema never carried either key and refuses unknown ones. No consumer measured
uses it. And it was wrong on the path 1.3.0 had just made usable off-network: when either list
loaded from a URL (`fetchOptions`), the cascade kept listening to, or filling, a `<select>` the
list had already replaced. It also filtered nothing when a form opened on a value already
chosen, and without an `emptyLabel` it showed one choice while the saved value was empty.
Fixing it meant rewriting it and opening two profile keys for a feature nobody asked for. As
with `createFocusTrap` in this same library, the removal is direct.

`@geoleaf-plugins/editor` 1.5.2 bundles the library and ships the same change. Its forms never
reached the cascade.

## [3.11.1] - 2026-09-27

### Fixed

- **The filter panel says when the filter keeps no feature.** A filter that matched nothing hid
  every feature without a word, and an empty map could not be told from a failure. The panel now
  reads « Aucune entité ne correspond aux filtres » (key `ui.filter_panel.no_match`, in the six
  dictionaries, overridable through the profile's `labels`) between its controls and its
  buttons, and clears it as soon as an application keeps a feature. The count covers every
  feature the filter judged: every loaded layer, a hidden one included, and no vector-tile layer.
  When nothing was judged (no layer loaded, or vector-tile layers only), the panel stays silent,
  since the filter is not what empties the map. A permalink restore (`GeoLeaf.Filter.applyFilter`)
  shows the same message. The line is a live region (`role="status"`), so a screen reader
  announces it. `geoleaf:filters:applied` keeps its empty payload.

## [3.11.0] - 2026-09-26

### Added

- **The pre-departure check says the write session.** `GeoLeaf.Storage.preflight()` now carries
  `session` — `{ state, expiresAt }`, `state` being `"valid"`, `"expired"` or `"absent"` — as the
  one holding the token tells it, or `null` when nobody does. A session expired or absent makes
  the verdict `degraded`: captures made off-network will wait for a sign-in. A valid session
  leaves the verdict as it is: when it expires is reported, but whether that falls within the trip
  is not known here. A missing session never makes a device `notReady`, since no entity leaves the
  device with it. `@geoleaf-plugins/connector` 1.3.3 tells the session it manages
  (`auth.endpoint`), read as stored and never renewed; `@geoleaf-plugins/offline-ui` 1.6.1 shows it
  in the offline window.
- **`GeoLeaf.Sync.registerSessionReader(reader)`** — registers the reader of the write session;
  `null` removes it. The core authenticates nothing and reads no plugin's namespace: the one
  holding the token tells it. A host that hands its own token to the connector (`getToken`) is the
  only one who knows its expiry, and registers here to say it. One slot, the last registration
  wins. The reader must not renew the session; one that throws, answers outside the contract, or
  does not answer within two seconds leaves `session` at `null` without holding up the check. The
  shape is exported as `WriteSession` from `@geoleaf/core/contracts/sync.contract.js`.

## [3.10.6] - 2026-09-26

### Fixed

- **The desktop side panel's tabs follow `ui.language`.** Without a profile title, the three tabs
  of the panel (≥ 1440 px) were named « Filtres », « Couches » and « Legende » in every language,
  while the mobile sheets were translated. They now read the same translated labels as the
  sheets (`sheet.title.filters`, `sheet.title.layers`, `sheet.title.legend`), which a profile's
  `labels` can override. In French, the legend tab reads « Légende ». A title set by the profile
  (`modules.filter.title`, `layerManagerConfig.title`, `modules.legend.title`) still takes
  precedence, and it names the panel header, the mobile sheet and the tab in one language: to get
  translated tabs, leave these three keys out.
- **A profile without a default theme boots with its legend, scale bar and coordinates.** When
  `themes` declared no `defaultTheme` (or when the profile had no `themes` at all), the app was
  revealed before the legend, scale, coordinates, filter and theme-selector capabilities had
  started listening for `geoleaf:app:ready`. None of them mounted, `GeoLeaf.Legend.getAllLayers()`
  stayed empty, and nothing was logged. `geoleaf:app:ready` now fires once every module has
  started, whichever way the profile declares its themes, and a capability that starts after it
  mounts at once. Declaring a `defaultTheme` is no longer needed as a workaround.
- **A profile whose `themes` declares no `defaultTheme` starts exactly as if it declared its first
  theme.** The first theme was applied, but every other layer kept loading in the background and
  stayed visible over it. On the demo profile, that meant 19 to 21 layers for a 7-layer theme, and
  a different count from one load to the next. Only the first theme's layers now load at startup,
  the others load when their theme is chosen, and the loading veil lifts once the theme is applied.
  The legacy `config.defautTheme` key is honoured wherever a default theme is read, after the root
  `defaultTheme`.
- **A modular profile without `themes` no longer keeps the loading veil up waiting for
  `themes.json`.** The default-theme step asked for that file although such a profile has none; the
  request could only fail, and it held the veil for one to two seconds. The step now skips it.

## [3.10.5] - 2026-09-26

### Fixed

- **The mobile toolbar keeps its filter button whatever fixed buttons are turned off.** The filter
  group was inserted at the seventh fixed button, but only four are always there: with
  geolocation, the theme selector or the layer manager turned off, the bar stopped at six and the
  filter button was never created — no error, while the filter panel was on. The group now sits
  immediately before the layers button, or after the last fixed button when there is none. A bar
  with every fixed button on keeps its layout.

## [3.10.4] - 2026-09-26

### Fixed

- **The filter now reaches line layers.** A text search, a category or any other field without
  `layers` filtered points and polygons and left every line layer drawn: the kernel skipped line
  layers unless they declared `search.enabled: true`, a key the profile schema no longer accepts.
  Line layers are now filtered like every other geometry. To keep a layer out of a field, list the
  layers that field targets in its `layers`. `GeoLeaf.Layers.setVisibleSubset()` had the same hole:
  it did nothing on a line layer, and now does. A leftover `search` block on a layer has no effect.
- **The filter panel filters every loaded layer in one pass.** It used to run three passes, one per
  geometry family, and a layer whose kind fitted none of them (`mixed`, or `unknown` for a layer
  created empty and filled later) was never filtered. `geoleaf:filter:apply` is therefore emitted
  once per application instead of three times, with the total `activeCount`.
  `GeoLeaf.GeoJSON.filterFeatures(fn, { geometryType })` folds every spelling a profile may
  declare into its family: a `polyline`, `multiline` or `LineString` layer joins `"line"`, a
  `multipolygon` or `fill-extrusion` layer joins `"polygon"`.
- **A vector-tile layer draws the labels it declares.** The label layer was added on the layer's
  `vector` source without a `source-layer`. MapLibre refuses such a layer and reports it as an
  `error` event on the map: the label toggle read "on" while nothing was drawn. It now names the
  source-layer the layer's own sub-layers draw. A vector-tile layer created through
  `GeoLeaf.Layers.create()` also arms its declared labels now, as a GeoJSON layer does.

### Documentation

- A vector-tile layer is **not** filtered by the filter panel, nor by `setVisibleSubset()`: the
  predicate judges the features in memory, and a vector-tile layer keeps none. This is now written
  where the switch to tiles is decided.

## [3.10.3] - 2026-09-25

### Fixed

- **Documentation that contradicted the code, corrected against it.**
    - `GeoLeaf.Storage.clearAll()` promised to wipe the `sync_queue` store, which no longer
      exists. It wipes the cached profiles plus `preferences` and `metadata`, and never touches
      the field captures (`features`, `outbox`).
    - `GeoLeaf.init()`'s contract taught a `data` key. It reads `map` (`target`, `center`,
      `zoom`, `mapOptions`) and `ui.theme`, or the flat shorthand, and ignores the rest; the
      profile comes from the configuration `boot()` loads.
    - The sync contract said a write ending on 401 **or 403** ends the session: only 401 does.
      A 403 is a missing right, which no sign-in lifts.
    - The requeueable quarantine motives are five, not three: `authRequired` and
      `dialectNotSupported` were missing from `requeueQuarantined`'s documentation.
    - A replay counter documented as surviving a requeue is reset by it.
    - `ServerDeletionPolicy` promised that an entity deleted on the server leaves the map. It
      stays on the device, with the operator's work, until the operator destroys the capture.
- **Destroying a quarantined capture no longer leaves its entity on the device for good.** The
  quarantine lives on the queue entry, so `Storage.discardQuarantined()` removed that entry and left
  the local record claiming local work that no entry would push and that the pull never replaces.
  A layer reading the device before the network drew it on every load, online too: an entity the
  server deleted, a creation it refused, or an edit it refused in place of its own version. The
  record now returns to the server's truth. It is removed when the server has nothing to give
  back (a creation that never landed, `deletedOnServer`). Otherwise it is marked `synced`, so the
  next pull replaces it. A record another queue entry still names is left untouched.
- **Two dead CSS rules removed from the feature-info side panel.** They meant to shift MapLibre's
  bottom-right controls when the panel opens. MapLibre's stylesheet is unlayered and overrode them,
  and the controls already follow the map container, which the panel shifts. Nothing changes on
  screen.
- **`@geoleaf-plugins/geocoding` 1.1.1** — its stylesheet source said a 3rem inset left room for
  MapLibre zoom controls, which GeoLeaf does not mount. The comment is corrected; the package ships
  its sources, hence the version. No runtime change.

## [3.10.2] - 2026-09-25

### Fixed

- **A `layers.json` entry's `label` overrides its layer config's, as the schema promised.** With a
  `configFile`, the loader built the layer from that file plus the entry's `layerManagerId`, and
  dropped the entry's `label`. The override now reaches the layer, on the bundle path and on the
  HTTP cascade alike. An entry without `configFile` is the layer itself, and its `label` was always
  read.
- **`layers.schema.json` no longer accepts `order` or `defaultVisible` on an entry.** No code read
  either: a layer manager section lists its layers by descending `zIndex`, so that the list mirrors
  the stacking on the map, and visibility at load follows the theme. A profile carrying them is
  now refused by the schema instead of being silently ignored. The schema is not part of the npm
  package, and a running map is unaffected.

## [3.10.1] - 2026-09-25

### Fixed

- **Loading the bundle no longer writes `<html lang>`, and no label is frozen before the boot.**
  Two defaults were translated when their module was imported: the layer manager's title and the
  branding's default text. The first of them ran the page's first i18n resolution, before any host
  or profile had configured anything. That resolution froze both strings in French, whatever the
  profile's `ui.language` or `labels`. It also published `<html lang>` while
  `ui.syncDocumentLang` still read its default, so an embedding host could not keep the page's
  attribute from being rewritten. Both defaults are now resolved when their control is built.
  Before the boot, a label follows the live configuration and writes nothing. The boot alone fixes
  the language and publishes the attribute, reading `ui.syncDocumentLang` at that moment.
- **`GeoLeaf.Config.set` keeps a value set before anything has read the configuration.** `set` had
  no store guard, unlike `get`, `getAll` and `getModuleConfig`, and dropped such a value with a
  warning. This was hidden until now because the label resolved at import happened to read the
  configuration first. The TSDoc of `Config.set` and of `boot()`'s `beforeBoot` now states when
  such a value survives the boot. The application configuration is merged over it, and a modular
  profile replaces each top-level section it carries (`ui` among them). A host overriding a
  profile value, such as `ui.language`, does it in `beforeBoot`.

## [3.10.0] - 2026-09-25

### Added

- **`IMapAdapter.declareOwnedStyleIds(owner, ids)` — engine layers placed outside the adapter can
  cross a basemap switch.** A basemap switch that replaces the map's style carries into the
  incoming style what the adapter owns; a layer added to the engine directly — a plugin's own, or
  one an integrator adds through `getNativeMap()` — was erased by it. Declared through this member
  (`{ layerIds, sourceIds }`, keyed by `owner`; `null` withdraws), it is carried like the
  adapter's own, in place, with its data. Declarations are read when the switch runs and die with
  the map. The type of the ids, `DeclaredStyleIds`, comes with `IMapAdapter`'s other types from
  `@geoleaf/core/contracts/map-adapter.contract.js`. The member is optional on the contract: an
  adapter without it carries nothing it did not create.
- **`GeoLeaf.Layers.search(query, opts?)` — find a feature by its reference, off-network.** A layer
  declaring `searchable: { fields }` is searched on each feature's id and on those properties,
  accents, case and word order ignored — the text filter's own rule, now shared. Best first: exact
  id, exact value, id or value starting with the query, then every word found. It reads what the
  map holds, so it works with no network for a layer read from the device store; a layer never
  loaded and a vector-tile layer are not found. A result (`FeatureMatch`, exported with the
  contract's types) carries `label`, `lat`, `lng` and `bounds` — the shape of an address result —
  plus `layerId`, `layerLabel` and `featureId`.
- **`GeoLeaf.Layers.focus(layerId, id, opts?)` — frame a feature and select it.** A point is flown to
  (zoom 17 unless `opts.zoom`), a line or a polygon fitted; its `selected` feature-state is set, and
  the previous selection, on whatever layer, cleared: one per map. A feature without
  `properties.id` is framed, not selected.
- **The `selected` feature-state is painted.** Declared by `LayerFeatureState` as a "selection halo"
  since the contract existed, it was read by no shipped paint: a point's circle stroke and a line's
  or a polygon outline's stroke now show it, at creation and after every re-style.
- **`searchable` in a layer's configuration**, validated by the profile schema: at least one field
  name. The key is not `search` — that former block stays out of the schema.
- **`@geoleaf-plugins/geocoding` 1.1.0 — the search box finds the map's own features, off-network
  first.** `modules.geocoding.provider` takes an ordered list, and the name `"layers"` asks
  `GeoLeaf.Layers.search`: `["layers", "nominatim"]` lists features before addresses, and while the
  browser is offline the address service is not asked at all. Selecting a feature focuses it.
  Providers resolve through a registry — `GeoLeaf.Geocoding.registerProvider(name, factory)` adds
  one. A search that finds nothing now says "No results". Requires core 3.10.0 for `"layers"`;
  with an older core it answers nothing.

- **`GeoLeaf.Storage.resolveOptions(url)` — a dropdown's choices, kept for off-network use.** A
  field loading its choices from a URL (`fetchOptions`) had no copy of them the device keeps: off
  the network it offered its placeholder alone. The offline preparation (`CacheManager.cacheProfile`)
  now fetches every list the chosen layers declare — on the field or on its `edit` block — and keeps
  them in the `preferences` store, which the cache budget never evicts; any list resolved online is
  kept too. A held list is answered at once, and refreshed behind the answer while online. It
  answers `null` when nothing can: the caller then fetches itself.
- **`@geoleaf/field-renderer` 1.3.0 — `setOptionsResolver(fn)`.** A dropdown asks its host for a
  `fetchOptions` list before the network; with no answer it fetches as before. The value an entity
  holds is always offered and selected, even when the list received no longer carries it, and a
  static `options` list declared beside `fetchOptions` is the fallback when the list cannot load.
- **`@geoleaf-plugins/editor` — its forms read the kept lists**, through `setOptionsResolver` wired
  to `GeoLeaf.Storage.resolveOptions`. With an older core, a dropdown fetches as before.

- **`GeoLeaf.Storage.preflight()` — "can I leave?", in one read.** Before going off-network, the
  facts a device must be read for, assembled: whether the browser keeps this origin's data
  (`navigator.storage.persisted()`, which the PWA requested at boot and only logged — now read,
  as a `StoragePersistenceRegime`), the quota, each layer that declares a pull source and whether
  it is on the device, the write queue, and the last offline preparation. A `verdict` says what
  they mean together: `notReady`, `degraded` or `ready`. Never throws; `null` with no engine
  wired. The write session is deliberately not in it: its validity is the connector's knowledge.
- **The offline preparation records what it leaves out.** A zoom level skipped because it held
  too many tiles, or an enumeration stopped at the total tile cap, was only logged; it is now
  kept in the cache manifest (`TilePreparationTrace`, exported with the sync contract's types),
  with the download zone asked for.
- **`@geoleaf-plugins/offline-ui` 1.6.0 — the offline window answers "can I leave?"** Next to the
  download: the core's verdict, the persistence regime, each sourced layer flagged when it is not
  on the device, the zooms a preparation left out. Re-read after a download, a purge, and when the
  queue or the network moves. Requires core 3.10.0; hidden with an older core.

### Deprecated

- **`@geoleaf-plugins/geocoding` — an unknown single `provider` value will be refused.** A typo or an
  `http://` URL has always fallen back, silently, on the default address service — sending the
  user's input to it. From 1.1.0 the fallback is kept but NAMED in a warning; **from the plugin's
  next minor version, the value will be refused** and nothing asked for it. Inside the new list
  form, an unknown name is refused already.

### Fixed

- **Labels survive a basemap switch that replaces the style, and a vector default basemap at
  boot.** A label layer is added to the engine directly, on its layer's source: a switch to or
  from a vector basemap carried the source and erased the label layer, and the capability, still
  believing the labels shown, never rebuilt them — zooming did not either. The same happened at
  boot with a vector default basemap, to every label built before its style arrived. The labels
  capability now rebuilds its label layers whenever the style is replaced, and reads their font
  from the incoming style, so that it is one the new glyph server serves. Labels the user switched
  off stay off. Raster-to-raster switches, which never replace the style, were not affected.
- **`@geoleaf-plugins/measure` 1.0.6 — measures survive a basemap switch.** A switch to or from a
  vector basemap erased the plugin's sources and layers, and every finished measure with them;
  they are now declared, and carried. Requires core 3.10.0; with an older core, the plugin behaves
  as before.
- **`@geoleaf-plugins/cog` 1.0.4 — a COG layer survives a basemap switch.** Same defect, same
  remedy: the image source and raster layer are declared to the adapter driving the map passed to
  `GeoLeaf.COG.addLayer`, and withdrawn by `remove()`. Requires core 3.10.0.
- **`@geoleaf-plugins/editor` 1.5.1 — drawing after a basemap switch no longer throws.** The
  drawing engine's layers were erased by a switch to or from a vector basemap, and its next render
  threw an uncaught `TypeError` (`Cannot read properties of undefined (reading 'setData')`) — on
  the next click, or on a theme change. The layers it places when a tool is first armed are now
  declared, and carried. Requires core 3.10.0.
- **`@geoleaf-plugins/editor` — a saved move or a deletion reaches the layer's data, not only the
  map.** Saving an edited geometry or deleting a feature rewrote the map source directly and left
  the core's layer store as it was: the store is what `GeoLeaf.Layers`, the filter and the table
  read, so a search recentred on a moved feature's old position and found a deleted one again. The
  same path rewrote the source from what it held, which under an active filter is a subset — the
  save froze that subset as the layer's data. Both now go through the store's own unit mutations.
  A feature CREATED in the session still reaches the store at the next load only.
- **The sync report no longer flags, for ever, a layer that has nothing to pull.** It judged a
  layer "declared offline" on `offline.enabled`, while the pull requires `offline.source.url`: a
  layer read from the local store with no source was reported `declaredNeverPulled` on every
  device, permanently — nothing could ever pull it. Such a layer is now `notDeclared`; the report
  and the pull share one predicate.
- **`getCacheStatus().cachedAt` is a date.** It read a manifest field nothing wrote, and was always
  `null`; the manifest now writes it, and an older manifest falls back on its `generatedAt`.
- **`@geoleaf/field-renderer` — a read-only dropdown stays read-only when its list fails to load.**
  The failure path kept the loading `<select>` and re-enabled it, so a field meant to be read-only
  became editable; and the value the entity held matched no option, and vanished from view.

## [3.9.0] - 2026-09-24

### Added

- **A layer can stay out of the layer manager: `showInLayerManager: false`.** Declared in a
  layer's config file or passed to `GeoLeaf.Layers.create`, it removes the layer's row from the
  panel — and nothing else: the layer still loads, follows its theme's visibility, keeps its
  legend and stays drivable through `GeoLeaf.GeoJSON.showLayer` / `hideLayer`. It holds across
  theme switches, which re-list every configured layer. A section left with no listed layer is
  not created, unless `layerManagerConfig.sections` declares it (its title then shows with no
  rows). Absent or `true` lists the layer, as before.
- **`@geoleaf-plugins/editor` 1.5.0 — `GeoLeaf.Editor.discardDraft(featureId?)` abandons the draft
  awaiting its form.** A shape just drawn, or a point captured through `AddForm`: the form closes
  without its unsaved-changes confirmation, the geometry and its undo/redo entries go, a placement
  marker is retired — nothing is persisted, no event is emitted. It can be called from a
  `geoleaf:editor:feature-created` listener, and the form then never opens: a host that persists
  new features by its own means no longer has to simulate a click on the form's cancel button. It
  returns `false` when no draft is pending, when the draft is not `featureId`, or while its form
  is saving.

### Fixed

- **`Core.destroy()` during the boot no longer fails the boot.** A host unmounting right after
  mounting destroyed the map while the boot was still running: the remaining modules failed on
  it, `geoleaf:boot:failed` was emitted, and the failure screen stayed up over the host's page —
  over a recreated map too. The boot now ends the way a refused `beforeBoot` does:
  `geoleaf:boot:aborted` with `reason: "destroyed"`, the loading veil hidden, no failure screen.
- **`Core.destroy()` right after `geoleaf:app:ready` no longer throws.** The legend's debounced
  rebuild (150 ms) survived the destroy and mounted its control on the destroyed map —
  "MaplibreAdapter: map is not ready", uncaught. `Core.destroy()` now tears the legend down; its
  teardown was only reachable through the module registry, which the integrator's path never
  runs.
- **A vector basemap applied at boot no longer erases the layers created while its style
  downloads.** With a vector default basemap whose `style` is a URL, any layer created after the
  switch began and before the style arrived — through `GeoLeaf.Layers.create`, for instance — was
  erased when the style landed: its source and sub-layers were gone while the kernel still
  reported the layer present, so `GeoJSON.updateLayerData` wrote into nothing. MapLibre runs the
  `transformStyle` GeoLeaf passes to `setStyle` only once a style URL has downloaded, and the
  layers it carries over were read when the switch started. They are now read when the style
  arrives. A raster default basemap was never affected, and a switch made after the boot behaves
  as before. An adapter implementing `IMapAdapter.buildStyleChangeTransform` must likewise read
  what it owns when the callback runs; the contract no longer describes a `null` return for an
  adapter that owns nothing yet.
- **The layer manager lands in the side panel's layers tab even when it is built after the panel
  is activated.** The desktop side panel adopted the filter panel and the legend whenever they
  appeared, but moved the layer manager only if it already existed: a host calling
  `GeoLeaf.LayerManager.init()` after `GeoLeaf.UI.activateDesktopPanel()` got a layer manager
  outside its tab. It is now adopted as soon as it appears, in either order, and given back when
  the panel deactivates. The boot, which builds the layer manager first, was not affected.
- **`@geoleaf-plugins/measure` 1.0.5 — a measure finished just before a reload was lost.** Measures
  are saved to `localStorage` after a ~300 ms debounce, and a save still waiting for its timer when
  the page unloaded never ran. A pending save is now written at once when the page is hidden or
  unloaded (`pagehide`, or `visibilitychange` to `hidden`); the debounce is unchanged otherwise.
- **`@geoleaf-plugins/editor` 1.5.0 — destroying the editor with its form open threw.** The form's
  cancel removes its shape through the drawing engine, and the engine was stopped first: the
  destroy threw "Terra Draw is not enabled" and the rest of the teardown never ran. The form is now
  closed first.
- **`@geoleaf-plugins/editor` 1.5.0 — cancelling a form after an undo threw, and dropped the wrong
  history entry.** An undo reaching the stack while the form was open removed the drawn shape; the
  cancel then asked the drawing engine to remove it again (which throws), and dropped whatever
  entry topped the stack. The cancel now removes only a shape the engine still holds, and only
  that shape's entries, from both the undo and redo stacks.

---

## [3.8.0] - 2026-09-23

### Added

- **`GeoLeaf.Filter.getActiveFilter()` says under which category each checked sub-category is
  checked.** A `taxonomy` field of the returned state now carries `subValues` beside `values`: one
  `{ value, category }` per checked sub-category checkbox, in panel order — `value` the
  sub-category id, `category` the id of the category it is listed under. The key is absent when no
  sub-category is checked. `values` does not change: the checked categories, then the checked
  sub-categories, flat — the map is still filtered on it, and a permalink still stores only it. A
  sub-category id is unique only within its category, and the flat list could tell neither a
  checked category from a checked sub-category, nor, for an id listed under two categories, which
  one was checked. Nothing in `subValues` is deduplicated, so the checked categories are `values`
  minus `subValues[].value`, counted with multiplicity. `applyFilter(state)` reads the key back: a
  shared id is restored under the category it was checked under, where both used to be checked.
  Entries that are not `{ value, category }` strings are ignored. A state without `subValues` —
  saved by an earlier version, or restored from a permalink — restores exactly as before. The
  entry type is exported as `TaxonomySubValue`.

### Fixed

- **`@geoleaf-plugins/editor` 1.4.2 — pressing a selected shape near an edge moves the shape,
  instead of inserting a vertex.** Terra Draw resolves a drag on a selected shape in a fixed order — resize,
  vertex, edge midpoint, then the whole shape — each within a capture radius the editor did not
  set for this mode, hence Terra Draw's default of 40 px, eight times the drawn midpoint dot. A
  press 35-38 px from an edge's midpoint therefore inserted a vertex there instead of moving the
  shape — about a third of a 122-vertex polygon's fill at zoom 6, and more on a shape small on
  screen. The select mode now reaches 12 px, the drawing modes' radius: within it, a vertex is
  dragged or a vertex is inserted as before; anywhere else, the whole shape moves.

## [3.7.0] - 2026-09-23

### Added

- **`GeoLeaf.GeoJSON.setWorkerUrl(url)` — a host sets the URL of the GeoJSON worker.** By default
  the worker is `geojson-worker.js`, resolved once, when the bundle loads: next to the last
  `<script src>` whose URL names a `geoleaf…js` file, without its query string — and against the
  PAGE when there is none, which is the case of a bundle imported from an inline module script
  with no plugin loaded by `<script src>`. A host loading the bundle that way had no way to point
  at the worker, and a host serving its files
  under a content token (`?v=…`) with a long cache lifetime had no way to version its URL: a new
  release could run against a cached worker from the previous one, a `postMessage` protocol
  mismatch that nothing reports. The URL set is read at every worker construction, so it may be set after the bundle has
  loaded — before `GeoLeaf.boot()` to cover the first worker. `null` restores the default; any other
  value throws a `TypeError`. Setting a URL also clears an earlier worker failure, which used to
  send every later load to the main thread for the rest of the session. Without a call, nothing
  changes.

- **A layer's `labels` block is read — labels can be declared on the layer itself.** The block
  takes the same object, with the same meaning, as a style file's `label`. A style that carries
  its own `label` object keeps priority; the layer's block applies otherwise, including when the
  default style file is missing. It was half-wired: `labels.enabled` made the loader initialise the
  labels, and every reader after it looked at the style alone — so a layer whose style file 404'd
  showed no labels, with its labels button greyed out. The key is now declared in
  `layer-config.schema.json` and typed on `LayerDefinition`, so `Layers.create()` takes it too.
  `visibleByDefault` defaults to `false`, as in a style file.

### Fixed

- **A GeoJSON worker that fails no longer fails the loads it was built for.** When the worker's
  script did not load — a 404 fires its `error` only once the first loads are pending — or when
  it crashed, the loads in flight were rejected, although the handler meant to send them to the
  main thread: the layers of the first load of a page rendered nothing, and only the later ones
  fell back. They are now replayed on the main thread, unless some of their chunks already reached
  an `onChunk` callback — replaying would deliver those features twice, so that request is still
  rejected. And the failure of a worker built from a previous URL no longer sends the later loads
  to the main thread when a host has set another URL since: that URL is tried at the next load,
  and the error log names the URL that actually failed.

- **Three buttons read a colour token no theme defines.** The boot-failure screen's primary button
  and the popup's action buttons took their text colour from `--gl-color-on-accent`, which is set
  nowhere: they always fell back to white — 1.46:1 on the light theme's peach accent, about 2.8:1 on
  the default orange. They now fall back to `--gl-color-accent-contrast`, the token every theme
  sets for text on the accent. A host that defines `--gl-color-on-accent` keeps its value.

- **`@geoleaf-plugins/editor` 1.4.1 — the drawing engine is really loaded on the first tool use.**
  Its source already imported Terra Draw with `import()`, but the build's chunking rule also
  captured the plugin's own adapter module, which the entry imports statically: the whole engine
  chunk left with the plugin, on every page that loaded it — about 47 KB gz before anything was
  drawn. The rule now captures the vendor packages only, and the plugin's entry no longer imports
  the engine but through `import()`. Because the engine is now fetched when first needed, that
  fetch can fail — offline, or after a redeploy: the failure is reported in the console and the
  armed tool is disarmed. The plugin does not keep the failure: the next tool use asks for the
  engine again. Whether the browser fetches it again is not the plugin's to decide — some keep a
  failed module fetch until the page reloads — and after a redeploy the old engine chunk no longer
  exists: in both cases, only a reload recovers.

- **`@geoleaf-plugins/connector` 1.3.2 — `http://` is tolerated on every development host, not
  only `localhost` and `127.0.0.1`.** The rule keeps the token out of cleartext in production, and
  it refused any other name: a development instance served over HTTP under `*.test` threw at
  `configure()`, so the map started without data. The tolerated names are now exactly those no
  production host can carry — `localhost`, `*.localhost`, the loopback addresses (`127.0.0.0/8`,
  `::1`), which a browser itself treats as secure contexts, and names under `.test`, reserved for
  testing (RFC 6761). `.local` stays refused: it names real intranets. The page's host is judged,
  as before.

- **The connector's documentation described options that do not exist.** The plugin
  configuration guide documented `auth.type` (`"bearer"` / `"apikey"` / `"cookie"`), `auth.token`
  and `auth.headerName`: none exists, and such a configuration fails. There are two modes,
  `getToken` and `auth`, and the connector's README now points to what the server must answer
  (§3 of the server contract) and to the way out for a server speaking another dialect (§7.6 of
  the security guide). It also said the core is a `dependency`: it is a peer dependency.

- **The label documentation taught options that were never read.** `enableLabels()` examples used
  `property`, `template`, `direction` and `styleFile` — the first three are not read, the last one
  is refused — and a label `offset.angleDeg` and a `background` block that no schema accepts; its
  label object also wrote `field` as `"properties.nom"`, which displays no text — a field names the
  feature property as it is. The labels page also described the module of an earlier major
  version (permanent tooltips, CSS style files, planned features); it now describes the MapLibre
  `symbol` layer the labels are, and when `toggleLabels()` and the layer manager's button act. The TSDoc of
  `enableLabels()` also said `showImmediately` defaults to `false` (it is `true`) and that the call
  is only asynchronous with a `styleFile` (it always returns a promise).

## [3.6.1] - 2026-09-22

### Fixed

- **The default basemap could wait for the user's first gesture — and then tilt the camera into
  it.** When `setBaseLayer` ran before the style had finished loading, it deferred the activation
  onto the map's one-shot `idle` event. `idle` fires only once the map is FULLY settled — style,
  sources, tiles, no transition in flight — which a rich profile may never reach: measured on a
  43-layer profile with third-party tiles, no `idle` occurred at boot at all, and the first one
  was provoked ~20 s later by the user's own first gesture. The basemap was applied at that
  moment, and a basemap declaring `terrain.default3D` then ran `map.easeTo({ pitch: 60 })` —
  tilting the map mid-gesture and losing it. The deferral now re-tests `isStyleLoaded()` on
  `styledata`, `sourcedata` AND `idle`, and detaches from all three as soon as it applies. The
  three are needed together: `isStyleLoaded()` covers the style and its sources, and measurement
  shows the last `styledata` can land before the predicate flips — the flip is then carried by a
  `sourcedata`, with `idle` left as a net. A deferral superseded by a later basemap choice still
  stands down, and it now unsubscribes when it does.

- **A 3D basemap stayed flat: the tilt was animated, and the animation was cut.** A basemap
  declaring `terrain.default3D` posted `setTerrain()` and then `easeTo({ pitch })`. `easeTo` is
  cancelled by ANY later camera command, and the application posts one when it reveals the app —
  it re-frames the profile bounds shortly after the loading veil lifts. Whichever landed last
  won, and the order was a race: measured on a plain boot with nothing acting on the page, a
  basemap asking for `pitch: 60` reached it ONCE in six runs and stopped at 6–9° the other five.
  The "Relief 3D" basemap the user had selected therefore rendered essentially flat, with the
  terrain active and nothing logged. The tilt is now posted with `jumpTo`, which has no animation
  to cut; at boot it happens behind the veil, so there is no visible jump. Measured after the
  fix: 6 runs out of 6 at the requested angle.

- **Re-framing the map no longer redresses the camera.** `fitBounds` computes a camera from
  scratch and, given no `pitch`/`bearing`, applies zero — so any re-framing silently flattened a
  tilted map. The adapter now carries the current angle over, which makes a re-framing answer
  the question it is asked: what is on screen, never from which angle. ⚠️ `init()` is
  deliberately unaffected — it establishes the first camera, where zero is right.

## [3.6.0] - 2026-09-20

### Added

- **`ui.syncDocumentLang` — a host can keep its own `<html lang>`.** `initI18n()` published the
  resolved language to the document element unconditionally, the only guard being the absence of
  `document`. That attribute is PAGE-wide and a map does not always own the page: embedded in a
  host that sets it for its own session, a map mounted in a form rewrote the locale of everything
  around it. Defaults to `true`, so a standalone application is unaffected, and opting out
  suppresses only the write — `?lang=`, the stored preference and `ui.language` still resolve
  exactly as before, labels included. The guard sits inside `_syncDocumentLang()` rather than at
  the boot call site, because `getLabel()` re-enters `initI18n()` when a label is resolved before
  boot and a guard placed around the boot call would leave that path writing.

- **`Layers.getVisibilitySource(id)` — which authority set a layer's visibility.** Returns
  `"user"`, `"theme"`, `"zoom"`, `"system"`, or `null` for an unknown layer. `isUserOverridden`
  only answers "not the user", which leaves a theme indistinguishable from a zoom threshold, and
  a caller reconstructing the value from it writes the same thing for both. The same value
  already leaves the core on every change through the typed `geoleaf:layer:toggle` event; this is
  the PULL route, for code that mounted after the change — a panel rebuilt on navigation, a host
  re-attaching to a live map. ⚠️ The recorded source lags a REFUSED write: a change blocked
  because a higher-ranking source holds the layer leaves the previous source in place. Read it as
  "who decided what is displayed", not "who asked last".

- **`Layers.getStyle(id)` — which style a layer wears, as `{ id, label }`.** A normalised
  projection, and the narrowness is the contract: the runtime entry's `currentStyle` has two
  shapes depending on which writer spoke last — the flattened paint handed to the adapter, which
  carries no `id` and no `label`, or the full style document the style selector restores over it.
  Reading that field directly gives one or the other with no way to tell, a defect already
  shipped once where the labels toggle greyed out for good. Both fields are `string | null` and
  always present; `label` is `null` when the applied style carries no display name, including
  when the underlying field holds a map-label config object rather than a name. The paint
  (`style`, `styleRules`) is deliberately not exposed — it is precisely the unstable part, and
  published subpaths are added, never removed.

### Changed

- **`@geoleaf-plugins/table` 1.1.0 — the table searches and selects on its MODEL, not on the
  rendered rows.** Past 150 rows the table renders only a window, while search and selection read
  the DOM: on a 30 000-row layer "select all" took 33 rows, and a search evaporated on the first
  scroll. Both now read the model the plugin already held. A range selection starts from a real
  **anchor** — the last single click — instead of the last entry of a `Set`, and it no longer
  no-ops when the anchor has scrolled out of view. The header checkbox compares the selection to
  the visible count rather than to the rendered one. Under an active search, "select all" takes
  the **result**, and a `n / total` counter says the view is a subset.

- **A layer's `table.searchFields` is read.** It was accepted by the layer schema and read by
  nobody, while the configuration guide promised that "only these properties are interrogated".
  Both published shapes are accepted — `["properties.name"]` and `["name"]` — so neither document
  is left false. Absent or empty still means every column.

- **`maxRowsPerLayer` defaults to `30000`, and the cut now warns the user**, once per layer and
  per session, naming both the kept count and the real total. Its only channel was a
  `console.warn`: a table reduced to its first rows looks exactly like a complete one. A declared
  `0` also means zero — `||` silently replaced it with the default.

### Deprecated

- **`modules.table.virtualScrolling` is inert and marked.** Virtualisation is decided by a
  row-count threshold, never by this key; `profiles/_reference` declared it `false` while the
  virtual renderer kept running. It left the defaults and the shipped profiles but stays in the
  published `TableConfig` type, marked, because deleting a member of a published type breaks the
  compilation of an integrator who wrote it. Same treatment as its twin `pageSize`, for the same
  written reason. Neither has a replacement, so neither enters `DEPRECATIONS.json`.

### Fixed

- **A table row's identity no longer drifts as you scroll.** The id written to `data-feature-id`
  came from a module counter reset only by a full render, while the virtual scroller re-created
  rows without that reset. After a scroll a row displaying one entity carried the id of another —
  a key of the lookup map, but the wrong one, so selecting that row selected a different feature
  and zoom flew elsewhere. Identity is now resolved once per load and travels with the row.

- **A sort no longer desynchronises the selection from the data.** The id→index map was built
  before the sort reordered the features in place, so every entry pointed at a pre-sort position:
  zoom, highlight and export-of-selection all handed back different features than the user had
  selected. Measured: 300 desynchronised entries out of 300. Order and index are now derived in
  one pass.

- **The table search input is unbound on teardown.** Its listener was registered with a raw
  `addEventListener`, so `destroy()` left it — and its pending timer — attached to a detached
  input.

- **A layer a pull emptied no longer falls back to the display source.** The local store answered
  `null` when it held nothing, and the loader read that as "never pulled": it fetched `data.*`
  instead — a static display file, possibly months old — and presented it as the user's own
  entities, silently. The case was rare while a pull only ever wrote; the convergence of 3.5.0
  made it ordinary, a complete pull now removing what it did not return. An empty store left by a
  COMPLETE pull now answers an empty collection, and the layer is displayed empty. A pull that
  failed or was cut still hands the read back to the network: its store is empty because the run
  stopped, not because the source is.

## [3.5.0] - 2026-09-19

### Added

- **The download zone bounds the entity pull.** The zone drawn in the download window
  (`@geoleaf-plugins/offline-ui`) was persisted with the selection and reached
  `CacheManager.cacheProfile()` whole, but it only bounded the vector tiles: each layer
  declaring `offline.source` was still pulled as its whole collection, capped by
  `offline.maxFeatures` alone. Its extent now leaves with every pull as the OGC `bbox`
  parameter, `[west, south, east, north]`. Without a zone — or with one whose bounds are not
  finite numbers — nothing is guessed and the pull covers the whole collection, as before.

- **A second pull rewrites only what changed, and says so: `unchanged` on the pull report.**
  The freshness marker read from `offline.source.versionProperty` was stored on every record
  from the first pull on — for the write cycle's conflict filter — and never compared by the
  pull itself: every synchronised record was rewritten on every pull, and counted `written`.
  A record the source serves under the marker already stored is now left as it is, and
  counted in the new `unchanged` field of `GeoLeaf.Storage.pullLayer()`'s report; `written`
  counts only real writes. A row served without its marker is always rewritten — nothing says
  it did not change.

- **An entity deleted on the server leaves the device: `removed` on the pull report.** The pull
  only ever wrote. An entity the source had stopped serving stayed in the local store forever —
  still drawn on the offline map, with no row left for any edit of it to reach. A COMPLETE pull
  (neither cut by `maxFeatures`, nor aborted, nor failed) now removes the synchronised records
  carrying a server identity that its answer did not return, and counts them in the new
  `removed` field. Local work is never removed — an edited entity the server deleted is left to
  the write queue, which sets it aside as `deletedOnServer` — and neither is a record without a
  server identity. A pull that is cut, aborted or failed removes nothing.

- **Freshness and deletions declared per layer: `offline.source.delta`.** A layer whose source
  serves changes and deletions declares both, together — `{ "freshness": "datetime",
"deletedProperty": "<property>" }`, the schema refusing either half alone, since a freshness
  filter never sees a deletion. Its first pull is complete; the next ones, for the same source
  and extent, ask only for `datetime=<mark>/..` — the OGC API Features Part 1 temporal filter, the
  mark being the greatest freshness marker already served — and report `mode: "delta"`. A served
  entity whose declared property is set is a tombstone: never written, its synchronised copy
  leaves the device. A delta removes nothing else. The mark is dropped — and the next pull is
  complete again — by a purge of the local cache, a change of zone or source, a delta cut by
  `maxFeatures`, or a marker that is not a readable instant. Without the declaration every pull
  stays complete, and converges as described above. `streamOgcApiFeatures()` gains the optional
  `datetime` argument this needs.

    ⚠️ **No server of this repository speaks it yet.** The mechanism is proven against a source
    with state in the unit suite and on the shipped bundle, never against a real server; what a
    server must guarantee for it to hold is written in the server contract page.

- **`pullLayer()` reports `mode`** — `"full"`, `"delta"`, or `null` when refused before any
  request.

### Changed

- **A complete pull defines the layer's synchronised content — a bounded one included.** With a
  `bbox` (the download zone, or `pullLayer(id, { bbox })`), the answer is what the source holds
  for that extent, and what lies outside it leaves the device too: successive pulls of different
  zones no longer accumulate, the last complete one wins. Decided with the convergence rule above;
  a caller that pulled several zones in turn to build a union must pull their enclosing extent.

### Fixed

- **A photo written back after the fact no longer erases the entity that owns it.** A photo
  taken off-network is uploaded when the network returns, and the editor then writes its URL
  onto the entity with an edit that carries that one attribute. The local store took such an
  edit as the WHOLE entity: the record kept the URL and lost its position and every other
  attribute — the point vanished from the offline map. While the create was still queued, the
  two coalesced and the create would have left with nothing but the URL and the client
  identity. A partial edit is now MERGED over the stored entity: its `properties` override the
  stored ones key by key, and the stored geometry is kept when the edit carries none. Observed on
  the shipped bundle before the fix, in the order the field takes — the photo is uploaded before
  the queue drains —: the create left with the URL and the client identity alone.

    ⚠️ **What `GeoLeaf.Storage.applyEdit()` now does with a partial entity is the rule the
    store already announced** ("the store keeps what the edit does not bring"). Omitting an
    attribute no longer removes it from the local record — it never removed it from the server
    row either, which a `PATCH` leaves untouched. To clear an attribute, send it with `null`.

- **A cap that lands exactly on a page boundary is reported as a cut.** The OGC API Features
  walk stops as soon as it holds `maxFeatures` entities, before asking for the next page — and
  it flagged the result as truncated only when it held MORE than the cap. When the cap fell
  exactly on a page end, the walk stopped on a page that announced more and reported itself
  complete: the "N out of M" notice stayed silent on the display path, and the offline pull
  reported `capped: false` for a subset. The page the walk stops on is now read for a next
  page (the `next` relation, or the declared `cursorPath`), without following it.

- **« Stop » now stops the entity pull too.** `CacheManager.cancelDownload()` only reached the
  resource downloader, whose controller exists while the resources download and no longer. A
  stop pressed while the entities of the layers declaring `offline.source` were being pulled
  reached nothing: the panel said the download had stopped while the pull ran to its end. And a
  complete pull removes what it did not return, so the zone just drawn still replaced the
  previous one. A stop pressed while the resources were still being enumerated was lost the same
  way, and every resource was downloaded. Each download now has its own controller, and
  `cancelDownload()` raises it:
    - a pull under way ends at its page, keeps what it wrote and removes nothing;
    - after a stop, no further layer is pulled;
    - a stop pressed before the resources start means nothing is downloaded, and the manifest an
      earlier download left is not overwritten.

    The result of `cacheProfile()` says `cancelled: true`.

- **`@geoleaf-plugins/offline-ui` 1.5.1 — "profile area" offers the profile's extent, not the
  current view.** The download window's zone selector asked the map for its `getMaxBounds()`,
  and the map it receives — the GeoLeaf map adapter — has no such method: the button fell back
  to `getBounds()`, the current view, and the profile's extent was never proposed. It now reads
  the extent the profile declares, `map.bounds`, unpadded; `getMaxBounds()` and then the view
  remain the fallbacks when a profile declares none, or declares one that is malformed.

- **`@geoleaf-plugins/offline-ui` 1.5.1 — the download zone is no longer lost to the layer
  list.** The window keeps its selection in one record, written by two paths that did not wait
  for each other: the layer list reads it when its save starts and writes the whole record back
  after its DOM work and its estimates, so a zone persisted in between was overwritten — and the
  window itself starts one of those saves when a profile has no selection yet. The download then
  left with no extent at all: the whole collection pulled, the whole map tiled. Both paths now go
  through one serialised read-modify-write, each re-reading what the previous one wrote. It
  serialises this tab only: two tabs on one profile can still overwrite each other, as before.

- **`@geoleaf-plugins/offline-ui` 1.5.1 — the confirmation of « Stop » is reachable with a
  mouse.** The window sat above the layer the confirmation dialogs use, so the confirmations it
  opens — « Stop », « Clear cache » — opened UNDERNEATH it: their « Confirm » was covered by the
  window's own rows, and only a keyboard could reach it, blind. The window now shares that layer,
  and the dialogs it opens stack above it.

- **`@geoleaf-plugins/offline-ui` 1.5.1 — a stopped download is no longer announced as a
  success.** Once « Stop » had shown "stopped" and handed the button back, the download window
  still announced a success when `cacheProfile()` resolved: the bar at 100 %, the ✅ count, a
  success notice. It now reads the `cancelled` the result carries, and then only re-reads the
  status and the icons of the cached layers.

---

## [3.4.0] - 2026-09-19

### Added

- **A settled conflict now KEEPS the version it crushed.** `lastWriteWins` is the policy and
  it is unchanged — what the device holds wins, a deletion included. What changed is that the
  drain **reads the server's row before overwriting it**, stores it in a new `conflicts`
  object store, and emits `geoleaf:offline:write-conflict` naming the entry. Until now the
  overwrite was blind: after a settled update the server still held a row, but after a settled
  **delete** it held nothing and neither did anything else — the only irrecoverable loss of
  the write cycle.

    ⚠️ **The re-read never decides whether the write happens.** A server granting `UPDATE`
    without `SELECT` is an ordinary permission split; making the overwrite conditional on the
    read would turn every conflict into a spent budget and then a quarantine. When the read
    cannot conclude, the record is stored with `readOutcome: "unreadable"` and the overwrite
    proceeds — the gap is recorded rather than invented.

    ⚠️ **The local database moves to version 6.** The upgrade is additive and was proven
    against a real v5 base: the seven existing stores, their indexes and the outbox's
    `autoIncrement` generator all survive it. No integrator action is required.

- **`Storage.listConflicts(layerId?)` and `Storage.clearConflicts(layerId?)`** — the archive
  is readable and purgeable. One record per entity, keyed `[layerId, localId]`: a second
  conflict on the same entity replaces the first. That key is also the store's bound, since
  nothing evicts it. `Storage.getStats()` gains a `conflicts.count` tally for the same reason.

- **`Storage.requeueableReasons()`** — which quarantine motives an operator's gesture can
  lift. An interface offering "retry all (motive X)" has to know which motives that sentence
  is true for **before** the click; without this read every surface would hard-code the list,
  and a plugin cannot import the core.

- **The GeoJSON worker's header hook may answer with a promise.** A plugin authenticates the
  worker's requests through `globalThis.__GEOLEAF_WORKER_HEADERS_HOOK__`, which the core read
  synchronously, right before posting to the worker: a token provider that answers
  asynchronously — an identity SDK — could not reach it, and a GeoJSON layer loaded by URL left
  without its token. The core now passes `{ acceptsPromise: true }` as the hook's second
  argument and, when the hook answers with a promise, posts the request once it settles. A
  synchronous answer is still posted at once; a hook that throws or rejects lets the request go
  without headers. `@geoleaf-plugins/connector` 1.3.1 relies on it in `getToken` mode.

    ⚠️ **A hook should answer with a promise only when told.** An older core hands the answer
    straight to `postMessage`, which cannot clone a promise — the connector answers with one
    only after reading the capability, and gives no header otherwise.

### Fixed

- **GeoLeaf no longer unregisters service workers it did not register.** With the `pwa` capability
  disabled, boot used to call `getRegistrations()` and unregister **every** worker on the origin.
  Mounted inside a host web application, that took down the **host's** service worker: measured on
  a real host, which lost its offline mode and its app install with no message on either side. The
  selection is now made on each registration's `scriptURL` — only `sw-core.js`, GeoLeaf's own
  worker, is unregistered, at boot and at `_reset()` alike.

    ⚠️ **The match is on the last path segment, not on a suffix.** A host worker named
    `vendor-sw-core.js` is not ours and stays registered. Sub-path deploys are unaffected: the scope
    is `"./"`, so the origin still has to be enumerated — what changed is which entries are kept.

    ⚠️ **Integrators who relied on the sweep to clear an unrelated worker must do it themselves.**
    Nothing in GeoLeaf's own deployments depended on it: the variants ship exactly one worker.

- **`@geoleaf-plugins/connector` 1.3.1 — a renewal that cannot conclude no longer ends the
  session.** In `auth.endpoint` mode the renewal answered `null` for any failure, and the session
  was erased on it: one minute of an unavailable authentication server signed the device out. Only
  a refusal ends a session now — a non-2xx other than 408, 429, 500, 502, 503 and 504 (the
  statuses the write drain waits out), or a 2xx received whole but unusable. A renewal that could
  not conclude keeps the session: the request gets its `401`, and the renewal is tried again when
  the network returns, when the page comes back to the foreground and when a capture enters the
  offline queue — a success resumes the queue as before.

    ⚠️ **`configure()` no longer throws, nor opens the login window, for a stored session whose
    renewal cannot be reached** — offline at start-up with an expired token, for instance. It
    resolves, with or without `auth.ui`; a `ConfigError` still names the absence of any session,
    or a refusal. An integrator without `auth.ui` who relied on that `ConfigError` offline now gets
    a resolved `configure()`, and a session renewed when the network returns.

- **`@geoleaf-plugins/connector` 1.3.1 — the host's token reaches every loading path.** In
  `getToken` mode, GeoJSON layers loaded by the worker and vector tiles left without the host's
  token: both paths read a store only the `auth.endpoint` mode fills. They now pull the host's
  provider at each request — a promise reaches the tiles on MapLibre 5.21 or later, and the worker
  through the header hook's new capability. PMTiles archives carried a token in NEITHER mode: the
  `pmtiles` library reads them through the page's `fetch`, which the connector excluded for them.
  They are intercepted now, their `Range` header kept.

- **`@geoleaf-plugins/connector` 1.3.1 — a session renewed before the offline engine is wired
  still resumes the queue.** A `configure()` called before `GeoLeaf.boot()` renews an expired
  session while `GeoLeaf.Storage` has no engine yet: `requeueAll` answered `engineUnavailable`,
  and the capture a previous session set aside under `authRequired` stayed quarantined — the
  core's arming pass replays pending and failed entries, never a quarantine. The resume now waits
  for `Storage.whenReady()`, lets the core's own arming pass end, then requeues and drains. One
  wait per page; a core without `whenReady` gets a single attempt, as before.

- **`@geoleaf-plugins/connector` 1.3.1 — an instance of `createConnector()` no longer touches the
  page's renewal.** The token store kept one renewal delegate for the page. An instance built with
  `auth.endpoint` installed its own in place of the `configure()` singleton's — the singleton's
  session was then renewed against the instance's endpoint — and its `destroy()` removed the page's
  delegate whoever had installed it: the singleton's next `401` found nothing to renew with, and
  the session ended, `auth-error` included, with no server having refused it. An instance now
  renews its own reads against its own `auth.endpoint` and installs nothing the page shares;
  `destroy()` only deactivates its reads. Only `configure()` installs and removes the page's
  renewal.

- **`@geoleaf-plugins/connector` 1.3.1 — the queue resume and the renewal relaunch answer their
  own session only.** Both listened to `geoleaf:connector:token-refreshed` and
  `geoleaf:connector:authenticated` whatever API the event named: the renewal of another API's
  session — an instance of `createConnector()`, another copy of the plugin — resumed the
  singleton's offline queue, and disarmed its relaunch while its own session was still waiting
  for the network. An event naming another `baseUrl` is now ignored; one naming none still counts.

- **`@geoleaf-plugins/connector` 1.3.1 — a server that refuses the token it has just renewed no
  longer makes the offline queue loop.** Every `401` renewed with success, `token-refreshed`
  resumed the queue, and the next `401` renewed again: as soon as the resume opened a new pass —
  which a requeue slower than the replay of the refused request makes it do — nothing bounded the
  renewals. A renewed token the server refuses at once now holds the renewals for one exchange
  window, as an outage does: the session is kept, the request gets its `401`, and the relaunch's
  moments still retry.

- **`@geoleaf-plugins/print` 1.3.1 — a printed map asks for its tiles with the live map's
  headers.** The off-screen map the print renders was always created without a request
  transform: the plugin read a field of MapLibre's request manager that MapLibre does not write,
  behind a cast that kept the compiler from seeing it. Tiles only a transform authenticates — the
  vector tiles `@geoleaf-plugins/connector` authenticates, or an integrator's `transformRequest`
  — went to print without their headers, and a protected layer printed empty. The off-screen map
  now hands each request to the live map's transform, read at request time.

- **A device that went through the offline write cycle can now clear its quarantine.**
  `requeueQuarantined` and `discardQuarantined` had existed since 02/08/2026 with **no caller
  in any interface**: the only way to use them was to list the queue in a console and paste an
  identifier. `@geoleaf-plugins/editor` 1.4.0 wires both into the pending-operations window.

- **`dialectNotSupported` joins `QuarantineReason`.** A layer declaring `write.dialect: "rest"`
  — a dialect the core does not write — used to spend its entries' replay budget against a
  hole no replay fills, then set them aside under `retryBudgetExhausted`, which says the server
  never answered although no request had been made. Such an entry is now set aside at once
  under its own motive, and `Storage.requeueQuarantined` accepts it only once the layer has
  stopped declaring that dialect.
- **An action button's visual weight reaches the DOM.** `variant` on an `action` field —
  `"primary"`, `"secondary"` or `"danger"`, flat on the legacy descriptor and under
  `options.variant` in the `attributes` block — sets the `gl-poi-popup__action--<variant>`
  modifier and a `data-gl-variant` attribute, on the popup and the side panel alike. Any other
  value keeps the default look and warns once. No earlier release read the key: every action
  rendered the same button.
- **Consecutive actions share one row in the popup** — `.gl-poi-popup__actions`, a wrapping flex
  row. They used to stack one per line.

    ⚠️ **The buttons are no longer direct children of `.gl-poi-popup__body`.** A stylesheet that
    reached them with a child selector (`.gl-poi-popup__body > .gl-poi-popup__action`) no longer
    matches: target them through the row, or with a descendant selector.

- **`modules.feature-info.popup.closeButton`** shows MapLibre's close cross on the popup. The
  default is unchanged (`false`): Escape and a click on the map still close it.
- **A boot that cannot complete says so.** `geoleaf:boot:failed` is dispatched — `reason`
  `config`, `profile`, `webgl`, `map`, `module`, `timeout` or `internal` — and the app shell's
  `#gl-loader` veil turns into a failure screen offering « Reload » and a diagnostic to copy or
  download. The event is cancelable: an application that calls `preventDefault()` draws its own
  interface, and a page without the veil gets no DOM at all. Before, every one of these failures
  left the loading spinner turning forever.
- **A profile resource that fails is named.** `geoleaf:profile:failed` lists the resources the
  profile declares and could not obtain — an HTTP error, invalid JSON, or a declared section the
  profile bundle does not carry. When a map can still show, the reveal is held on a screen that
  names them, with « Continue anyway ». A resource the profile does not declare is never
  reported.
- **A missing WebGL2 is named.** MapLibre's `GPUInitializationError` now reaches the boot
  (`MaplibreAdapter.initError`, `MaplibreAdapter.isGpuInitializationError`) and becomes
  `reason: "webgl"`, with a message the user can act on.
- **A boot watchdog** — `GeoLeaf.boot({ watchdogMs })`, default 45 s, `0` disables it, paused
  while `beforeBoot` runs. A boot that stops progressing gets a provisional `timeout` and a
  « Reload » screen, which a late reveal removes.
- **A module that throws no longer takes every later module down.** `ModuleRegistry.init()`
  accepts `{ onModuleError }` (`ModuleInitOptions`, `ModuleInitFailure`): answering `"continue"`
  skips the failed module's dependents — left out of `getActiveModules()`, never destroyed — and
  starts every other module. Without the option, `init()` still rejects at the first failure. The
  boot passes it: a module the interface depends on fails the boot (`geoleaf:boot:failed`,
  `reason: "module"`, `module` naming it); any other is reported by `geoleaf:module:failed`
  (cancelable), and the reveal is held on a screen that names it — or, once the application is
  revealed, a warning names it.
- **The log keeps a record support can read.** `GeoLeaf.Log.getEntries()` returns the latest 500
  entries — warnings and errors whatever the level, `info` and `debug` when they reach the
  console, the boot logger's lines and, from `GeoLeaf.boot()` on, uncaught errors and unhandled
  rejections — formatted into bounded text and redacted when read: URL credentials, parameters
  named like a secret, `Bearer` and encoded `Basic` credentials, JSON Web Tokens, JSON members
  whose key names a secret, e-mail addresses (the `t` cache token is kept).
  `GeoLeaf.Log.exportDiagnostic()` returns them as a JSON document. The boot failure screen's
  diagnostic now carries these entries and the modules that failed, every string redacted.
- **`GeoLeaf.Events.on()` and `once()` return the function that removes the listener** — what
  the published `IEventBus.on` contract already promised, while the facade returned `undefined`.
  An anonymous handler can now be removed; the function returned by `once()` cancels a listener
  that has not fired yet. It removes the very handler reference the call registered, so
  `off(event, handler)` keeps working unchanged. Without a `document`, the function does nothing.
- **`prefetch` on a declared data origin** (`modules.offline.dataOrigins[].prefetch`,
  `DataOriginDeclaration.prefetch`) — the integrator's statement that an origin's terms allow its
  resources to be downloaded ahead of use. It is distinct from `cacheable`, which only keeps what
  the page already requested; it is ignored without `cacheable: true` and dropped from an
  `authenticated` declaration.

### Changed

- **A profile's `write.dialect` now defaults to `collection`, the dialect the core writes.**
  The schema announced `rest`, which the offline drain refuses: a layer that did not name a
  dialect was documented as one whose writes the core would set aside. No profile of this
  repository declares one, and a declared value is unchanged.
- **A profile whose `profile.json` fails no longer boots on the base configuration.** The boot
  stops on the failure screen instead of starting a map without its profile, in silence.
- **A module that throws during the boot no longer stops the modules that do not depend on it.**
  They used to be skipped with it, with nothing more than a console warning. Its dependents are
  still skipped; when the interface depends on it, the boot fails and names it.
- **A `beforeBoot` hook that throws now hides the `#gl-loader` veil.** It used to stay up
  forever, over whatever the application drew next. `geoleaf:boot:aborted` is unchanged, and is
  now typed in `GeoLeafRawEventMap`.
- **The offline preparation no longer downloads tiles from an undeclared third-party origin.** A
  basemap flagged `offline: true`, or a tiled layer, used to be downloaded whatever its origin —
  including `tile.openstreetmap.org`, whose usage policy states that offline use is not permitted.
  Its tiles, style, glyphs and sprite now come only from the page's own origin, or from an origin
  declared with `cacheable: true` and `prefetch: true`; anything else is skipped, with a warning
  naming the origin, and a refused style is not even fetched. `enableTileCache` keeps its default.

    ⚠️ **Migration**: an application that prepares tiles served from another origin — its own tile
    server on a separate host, or a provider it holds a licence for — adds
    `{ "origin": "https://…", "roles": ["tiles"], "cacheable": true, "prefetch": true }` to
    `modules.offline.dataOrigins`. Declare an origin only if its terms allow downloading ahead of
    use.

- **The coordinates readout is no longer shown under a coarse pointer unless the profile asks for
  it.** It follows the mouse only: on a touch screen it showed « Lat : --, Lng : -- » for good.
  An absent `modules.coordinates.enabled` now means shown on a fine pointer and not under
  `(pointer: coarse)`; `true` shows it everywhere, `false` hides it everywhere.
  `GeoLeaf.Coordinates.isEnabled()` and `getConfig().enabled` report that resolved value.
- **The basemap credit is displayed.** The map was created with MapLibre's attribution control
  turned off, and nothing replaced it: the `attribution` of a basemap never reached the screen,
  although tile providers require it. MapLibre's control is now on, in the bottom-right corner —
  a button below 640 px wide (expanded at load, collapsed at the first drag), expanded where it
  fits. The `attribution` a profile declares on a vector basemap (`type: "maplibre"`), read by no
  code until now, is added to the incoming style's sources that declare none. From 1440 px wide,
  the corner steps out of the right-hand panel. `IMapAdapter.buildStyleChangeTransform` accepts
  `{ attribution }`.

    ⚠️ **An application that displayed the credit itself** — through `modules.branding.text`, for
    instance — now shows it twice: drop its own copy.

### Removed

- **BREAKING — `GeoLeaf.Security.CSRFToken` and the `csrf` write authentication.** The module
  minted its token in the browser and checked it in the same context: no server could verify it,
  so it protected nothing while reading like a protection. Removed with it: the
  `geoleaf:csrf:refreshed` and `geoleaf:csrf:rotated` events, and the `"csrf"` value of
  `WriteAuth` and of the profile schema's `write.auth`, a value no code read.
  `@geoleaf-plugins/editor` no longer sends an `X-CSRF-Token` header with an image upload.

    ⚠️ **Removed without a prior announcement** — an exception to the versioning policy, decided
    on 2026-09-13: nothing the module did could be relied on. **Migration**: authenticate writes
    with the bearer token of `@geoleaf-plugins/connector`, which adds it to the requests it
    intercepts. A profile that declared `write.auth: "csrf"` no longer validates: use `"bearer"` or
    `"none"` — the key is declarative, and no code reads it.

### Fixed

- **Modifying or deleting an existing entity reaches its server row.** With the offline
  capability on, `@geoleaf-plugins/editor` queues every write, and it names an existing entity
  by the id the map shows — its server identity. The store keyed that entity differently, so
  the edit landed on a second record with no server identity and the request went out as
  `?id=eq.null`: every modification and deletion of an existing entity missed its row, whether
  the layer had been downloaded or not. `Storage.applyEdit` now resolves such an identity to the
  stored entity of the same layer, or files a never-downloaded one under `srv:<id>`; its report
  returns the key the edit landed on. A modified entity is no longer drawn twice offline, a
  deleted one leaves the offline map, and a modification whose entity has no server row yet is
  no longer sent.

    ⚠️ **Captures already set aside by this defect** carry the server's refusal
    (`rejectedByServer`), which is not requeueable. Editing the entity again sends a fresh edit
    that does reach the row; the old entry is then discarded through
    `Storage.discardQuarantined`. A device that had them keeps one extra record per entity —
    the one the defect wrote — and a downloaded layer draws that entity twice until it is
    removed.

- **A dead session no longer sets aside one capture a minute.** The drain stops at the first
  `401`, which is right, but every trigger afterwards met the same dead session and set the
  next capture aside: a tour went to quarantine one entry at a time, and nothing brought them
  back. The core's automatic triggers — network return, wake-up, periodic tick, a fresh write —
  now wait while a pass has stopped that way, and start again on the first pass that does not.
  A send asked for by hand is never gated. `@geoleaf-plugins/connector` 1.3.1 closes the loop:
  on a successful sign-in or a renewed token it calls `Storage.requeueAll("authRequired")` then
  `Storage.pushOutbox()` — the two public gestures an application that signs in by its own
  means makes too.
- **A deletion that meets a concurrent change is no longer lost in silence.** The zero-row
  answer was read for a modification only, so a filtered `DELETE` answered `200 []` — the row
  had changed since the capture — came out a plain success: the entry left the queue, the
  record left the store, and the row stayed on the server until the next download brought the
  entity back. The conflict is now detected and logged for a deletion as it is for a
  modification, then settled by the same policy — `lastWriteWins`, so the deletion is sent
  again without its filter and wins.
- **A write no longer turns the next one into a conflict.** The record kept the freshness
  marker it had before being sent, while the server moves it on every write: the next
  modification of the same entity was filtered on a stale marker and counted the device's own
  write as someone else's. The record now takes the marker returned with the written row, and an
  edit made while the previous write was on the wire is based on that write.
- **An edit made while its entity was being sent is kept.** The drain wrote back the copy of
  the record it had read before the request, so a correction made during the request was
  overwritten, marked as sent, and the queued correction then sent the old state.
- **The Quick Start of the README creates a map.** It passed `Core.init()` the
  `{ map: { target } }` shape, which only `GeoLeaf.init()` reads, and never put the engine on
  `globalThis.maplibregl`, the one place GeoLeaf reads it from: the call logged an error and
  returned `null`. It now installs `maplibre-gl`, sets `Object.assign(globalThis, { maplibregl })`
  and passes `mapId`. The npm recipes of the documentation had the second defect, and the
  COOKBOOK and FAQ loaded a profile through `Core.init({ configUrl })`, an option `Core.init`
  ignores — they now use `GeoLeaf.boot({ configUrl })`. `Core.init` itself gains the TSDoc its
  declaration was published without.
- **`.gl-poi-popup__hero` has a rule** — full width, height capped at 160 px, cover crop, rounded
  corners. The class was emitted with no stylesheet.
- **An invalid inline configuration no longer hangs the boot.** It rejected the loading promise
  of `GeoLeaf.loadConfig` without calling `onError`, and the boot waited forever for a callback.
- **Full-height panels fit a mobile browser tab.** `.gl-page`, the feature side panel, the filter
  panel and the share dialog were sized in `100vh` — the LARGEST viewport, browser toolbar hidden
  — so their bottom band sat under the toolbar, out of reach. They now use `100dvh`, with `100vh`
  kept as the fallback.
- **A stalled photo upload no longer loses the photo.** `@geoleaf-plugins/editor` sent it with no
  time limit: on a network that stopped answering, the upload never ended, the photo was neither
  sent nor kept, and closing the form lost it. The upload now gives up after 30 s plus the time a
  256 kbit/s uplink needs to send the file, and the photo is kept on the device and sent again
  later, as after any other failure.

---

## [3.3.0] - 2026-09-09

### Added

- **`geoleaf:print:preview:ready`** joins the typed event map (`GeoLeafEventMap`). Emitted by
  `@geoleaf-plugins/print` when the preview image is actually painted.

    ⚠️ **It is not a synonym of `geoleaf:print:render:end`, and the distinction matters if you
    automate the print modal.** `render:end` fires when the off-screen map goes idle, while the
    capture copy, the page composition and the JPEG encoding are all still ahead — around 17 Mpx
    of synchronous work at A3/300 dpi. Code that waited on `render:end` to mean "the preview is
    ready" resumed inside that block. Wait for `preview:ready` instead. `render:start` /
    `render:end` are unchanged and keep bracketing the off-screen render.

---

## [3.2.0] - 2026-09-08

### Fixed — the offline drain no longer loses, orphans or condemns a field capture

Four defects on the same nominal path — a capture, a network cut, a return of network — each of
which lost or condemned a capture **without saying so**.

**An entry left `inFlight` by a dead session is now reclaimed.** `inFlight` is written before the
call and cleared by its outcome; a tab killed in between — the ordinary case on a phone that sleeps
mid-sync — left the entry in a state nothing replays and no gesture exits. The capture was never
lost, which is the worse half: the operator watched a due count that would not go down, on a queue
whose "Retry" did nothing for that entry. The drain reclaims it in head of pass, and it is the
entry's AGE that decides (new `OutboxEntry.inFlightAt`): a young one belongs to another tab that is
sending it, and re-sending a `DELETE` earns a 404 — an immediate quarantine on an operation that had
succeeded.

**A `409` on a create now re-reads the server identity.** A 409 says "I already have it"; it does
not say WHICH row. The entry left the queue with `serverId` still `null`, so the entity was reputed
synchronised locally and unreachable server-side, every later update filtering on `id=eq.null`. The
create now re-reads through `local_id` — the key the UNIQUE constraint refused. If no row comes
back, the 409 came from another constraint and nothing was written, so it is a refusal; if the
re-read cannot conclude, nothing is decided and the entry stays replayable.

**The second send of a `lastWriteWins` conflict is verified.** The re-send drops the freshness
filter, and that outcome was never checked: a `200 []` — the form in which this server says "zero
rows" — emptied the queue while nothing had been written. Unfiltered, zero rows means the row is
GONE, so it takes the same motive a 404 does. A `null` body still proves nothing and is not read as
zero.

**The replay budget counts time, not gestures.** Three total attempts is defensible for a network
coming back and absurd for three drains fired inside one minute — and the drain fires on network
return _and_ on the "Retry" button, with `attempts` persisted. Each failure now writes a
`nextAttemptAt` on the entry (30 s, then ×4, capped at 8 min) that the drain walks past. Re-editing
a failed capture resets its budget: a correction is a new intention, not a replay.

### Fixed — an expired session no longer destroys field captures

A token that expires during a tour was **unrecoverable**, and the loss was silent. Three
mechanisms had to be wrong at once, and they were.

**The refresh could not be reached.** On a 401 the interceptor cleared the token — RAM _and_
IndexedDB — _before_ attempting anything; the re-read that followed found nothing, so the refresh
delegate was never called. And the delegate itself read a cache that **evicts expired entries**, so
even when reached it gave up before the network, in exactly the case it exists for. The renewal is
now attempted first and the token erased only after it fails; the delegate reads the stored record,
expiry included — the server is the one that arbitrates.

**The renewal request was being intercepted by the patch it travels through**, which would have
made it await its own in-flight promise and would have overwritten the `Authorization` header it
carries — the expired token it exists to present. The authentication endpoint is now out of the
interception perimeter.

**A 401 was reported as `rejectedByServer`**, the one quarantine motive the contract defines as
"replay cannot fix" — so a capture was set aside with destruction as its only exit, for a cause
that lifts by itself. It now takes the new `authRequired` motive, which is replayable, and it
**halts the drain**: everything queued behind meets the same dead session, and in token mode the
requests that follow no longer carry an `Authorization` header at all. `403` deliberately stays out
of this: a known identity lacking a right is not fixed by signing back in.

**And the drain reported a complete pass over a queue it had barely touched.** `skipped` was hard
`0` under a comment stating the drain "skips nothing" — true when written, false since the retry
backoff landed. It now reports what was walked past.

### Added

- `GeoLeaf.UI.destroyMobileToolbar()` — the mobile pill had no teardown, and therefore no path back.
  `Core.reattach()` documented a rebuild recipe for `#gl-right-panel` only, while writing "and its
  siblings": those siblings are four nodes `initMobileToolbar` appends to the same shell, and a host
  following the recipe repaired the right half and broke the left. There are now **two** recipes,
  one per surface — `destroyDesktopPanel()` → `initDesktopPanel()` → `activateDesktopPanel()` for
  the panel, `destroyMobileToolbar()` → `initMobileToolbar()` for the pill.
  🛑 **Call either destroy BEFORE dropping the shell**: both hand back nodes they had moved
  elsewhere — the mobile sheet holds the filter panel, the legend and the layer manager while open —
  and they can only hand them back to a parent that still exists.
- `initMobileToolbar()` is now idempotent per shell. The guard tests **ownership**
  (`parentElement === glMain`), not presence in the document: a host that mounts a new view before
  unmounting the old leaves two live shells, and a presence guard would find the old pill, do
  nothing, and leave the new view without a toolbar.
- `GeoLeaf.Connector.logout()` — ending a session was impossible: the surface carried `configure`
  and `openLoginModal` only, and a device handed back kept a valid Bearer until expiry. It is a
  no-op in `getToken` mode, where the host owns the token and the plugin holds no copy.
- `geoleaf:connector:signed-out` — its counterpart `:auth-error` says the session DIED; this one
  says it was closed. A host must be able to tell them apart: one calls for a login window.
- Guided reconnection: `:auth-error` had two emitters and **no listener**, so the session ended in
  silence at the worst moment. The login window now reopens — once per failure, and only when
  `auth.ui` was asked for.
- `QuarantineReason.authRequired`, requeueable, and `pushOutbox()` reports `haltedBy`.
- `GeoLeaf.Storage.requeueAll(reason?)` — the batch exit from quarantine. The per-entry
  `requeueQuarantined(id)` takes a contract identifier that nothing displays, which is why it had no
  caller; yet what produces quarantines is never one entry. It delegates to the per-entry exit, so
  the rule that decides keeps one author, and what that rule refuses is counted in `skipped`.
- `pushOutbox()` reports `deferred` — entries walked past because their retry delay had not elapsed.
  Without it, a drain that does nothing is indistinguishable from an empty queue.
- `OutboxEntry.inFlightAt` and `OutboxEntry.nextAttemptAt`, both optional and additive.

### Fixed — a locally-held photo has a return address, and the store can be read back

`local_images` records now carry `endpoint`, `layerId`, `localId` and `fieldPath`, and the module
gains `bindLocalImage(id, owner)` and `getLocalImage(id)`. No schema version change: these are
unindexed fields on an existing store.

**`storeImageLocally` rebuilt its record field by field**, so `endpoint` — which the edit plugin did
pass — was dropped in silence. Its retry loop opens with `if (!img.endpoint) continue`, so it
skipped **every** image and reported a successful pass having attempted nothing. And no record
referenced the feature carrying it, so an upload that did succeed had nowhere to send the resulting
URL back to — which is why that URL used to be discarded.

The address is written **after the fact**, and it cannot be otherwise: a photo is taken while the
form is open, hence before the feature exists — off-network its client identity is only minted when
the edit is enqueued. Binding an image the caller no longer knows about is a no-op rather than an
error: a token pointing at an already-purged record is an ordinary outcome of a long session, and
raising there would fail a save.

**`getLocalImage` had been removed on 08/08/2026** as redundant with the base64 data-URL
`storeImageLocally` also wrote into the entity's data. That data-URL is gone — it was the defect,
since it put the whole photo inside the attribute — so this read is no longer a second path to the
bytes: it is the only one.

**`updateImageUploadStatus` takes an object**, and its relay declared the parameter `string`. The
module reads `status.uploaded` and `status.url`; a caller passing the literal `"uploaded"` therefore
wrote the record back as still pending, never stored the URL, and left `cleanUploadedImages` — a
cursor over the index at `1` — with nothing to reclaim, indefinitely. The same photo left again on
every reconnection and every boot.

## [3.1.0] - 2026-09-01

### Fixed — a mixed-geometry layer no longer paints its features in EVERY sub-layer

One declared GeoJSON layer becomes several MapLibre layers — `fill`, `casing`, `line`, `circle`,
`symbol` — over a **single** source. Each of them now carries a `geometry-type` filter, so a
sub-layer only paints the geometry it was built for.

**Why it changed.** MapLibre performs **no geometry-type check** when it fills a bucket: `FillBucket`
triangulates the rings it is handed — a `LineString` included, which it **closes** into a filled
polygon — and `CircleBucket` walks every point of every ring, so one line contributes **one circle
per vertex**. A layer carrying more than one geometry kind therefore rendered each of its features
in all of its sub-layers. Seen on a computed itinerary: the line drawn correctly, an opaque black
polygon closing it, and a hundred dots where there were three stops. It also made the fill layer
intercept clicks over the whole enclosed area.

**Who is affected.** Any layer whose source carries several geometry kinds, and any layer whose data
ships empty and is written at runtime through `GeoLeaf.Layers.setData()` — such a layer cannot be
scanned at creation, so all three sub-layer families are built for it. Homogeneous layers are
unaffected: the filter matches everything they hold.

⚠️ `setLayerFilter()` **composes** with the guard instead of replacing it, and clearing a filter
(`setLayerFilter(id, null)`) restores the guard rather than removing every filter. A caller reading
back `map.getFilter()` on a GeoLeaf sub-layer will see the composition, not the expression it
passed. Vector-tile layers are untouched — a source-layer is homogeneous by construction.

### Changed — a colour a style does not declare falls back to `#cccccc`, no longer to MapLibre's black

`fill-color`, `line-color` and `circle-color` were simply **not emitted** when the style declared no
`fillColor` / `color`, which left MapLibre's own default in place: an opaque `#000000`. A layer with
an incomplete style therefore rendered as solid black, which reads as data rather than as an
omission. The `styleRules` path never had that hole — it already fell back to the same
`#cccccc` — so the two paths now agree.

⚠️ **Size defaults are deliberately left alone.** `circle-radius`, `line-width` and
`circle-stroke-width` still fall back to MapLibre's values: most styles in the wild omit `radius`,
and moving that default would resize nearly every point layer for a defect that is not this one.

### Changed — a layer's declared `geometryType` is finally read, and it ADDS rather than restricts

The adapter's fast path only ever accepted GeoJSON names (`"Polygon"`), while the profile schema
allows nothing but the lowercase vocabulary (`"polygon"`, `"polyline"`, `"point"`) — so no profile
ever reached it. Both vocabularies are now understood.

🛑 A declared kind **adds** sub-layers, it never removes any: only the data may say "unknown". A
layer's declared kind is its _semantic_ kind — the legend and the layer manager read the same field
— and it can be narrower than its content (a computed itinerary is a `polyline` that also carries
its stops). Declaring a kind now guarantees a sub-layer exists for what the boot data cannot show;
it never narrows a layer down to that kind alone.

### Added — `boot({ config })` and `boot({ configUrl })`: the configuration is now INJECTED, not deduced

`GeoLeaf.boot()` accepts two new options. `config` hands the configuration over **in memory**: the
boot applies it directly and issues **no request** for it. `configUrl` names an explicit URL to
fetch it from. `config` wins over `configUrl`; without either, the path is still **derived from the
host page, unchanged** — no existing integration moves.

**Why it changed.** The configuration path was an _implied location_, and an embedding application
cannot always make the page imply it. Measured against a host router that answers unknown paths
with its own HTML document in HTTP 200: the derived path returned HTML where JSON was expected, and
the failure surfaced five errors away from its cause. `config` removes the request; `configUrl`
removes the deduction. Both make the location a **value the caller states**, which is the only form
an embedding host can control.

```js
// The configuration is already in memory — no request is issued for it.
GeoLeaf.boot({ config: { map: { center: [4.85, 45.75], zoom: 12 } } });

// Served from somewhere the page cannot imply.
GeoLeaf.boot({ configUrl: "/assets/geoleaf/config.json" });
```

**Migration — possible, not required.** `_app.getProfilesBasePath` **stays in place, stays called,
and returns the same string**. What changes is its _status_, not its behaviour: it is no longer the
only way to say where the configuration lives. An override installed solely to point the
configuration elsewhere **may** be replaced by `boot({ configUrl })`, or dropped entirely if the
configuration is held in memory. Doing nothing is a valid choice.

⚠️ **This entry is late, and the lateness left a visible trace.** The entry below on the rejecting
configuration load referred to `GeoLeaf.boot({ config })` as "new in this same release" while no
entry described it — a dangling reference in a published changelog, pointing at something a reader
could not find. Nothing in `ci:local` compares a cross-reference to the entry it names.

### Removed — BREAKING: `GeoLeaf.Sync.getHandlers()` (pre-adoption window)

The plural accessor is gone from the `Sync` façade and from the internal registry seam.
`registerHandler(id, handler)` and `getHandler(id)` are the whole contract — they are what the
offline replay path actually uses, one id at a time.

**Why it could go in a minor.** This lands under the pre-adoption window of
`VERSIONING_POLICY.md`: no consumer follows a semver range today, and the one measured
consumer manifest never names the member. The accessor was introspection-only — every one of
its ten call sites lived under `__tests__/` with the member as its own oracle — and keeping it
pinned a registration-order promise nothing needed.

**If you did adopt it**, enumerate your own registrations instead: you know the ids you
registered; resolve them with `getHandler(id)`.

### Fixed — the proximity radius slider dropped fractional values

A profile is free to declare fractional radius bounds on its `kind: "proximity"` filter field —
`radiusStep: 0.1` for 100 m granularity, `radiusDefault: 0.5` for a 500 m starting radius. Those
bounds reached the `<input type="range">` intact, then two `parseInt` reads truncated them.

**What you saw.** Every radius below 1 km collapsed to **zero**: the circle vanished and the
filter kept nothing. Above it, values were rounded down — 1.4 km became 1.0 km. With
`radiusStep: 0.1` over a 0.1–10 km range, the slider offered 99 notches and produced 11 distinct
radii, the first 9 of them dead. The first click on the map was worst: the toolbar button read
the slider's default the same way, so proximity armed at a radius of 0 before the slider had been
touched at all.

**And the label disagreed with the map.** It was written from three different sources — the
configured number when the bar was built, the truncated integer while dragging, the raw
`defaultValue` string on reopen. So the pill could read "0.5 km" next to a circle of radius zero,
then flip to "0 km" on the first movement. The displayed radius and the applied radius are now
read from one number.

**Also fixed.** `GeoLeaf.Filter.proximity.toggle(map, 0)` used to pass the zero straight through
to the circle — the `?? 10` default only caught `null` and `undefined`. Any non-finite or
non-positive radius now falls back to 10 km.

The geometry was never at fault: the drawn polygon and the filter predicate already stood on the
same `EARTH_RADIUS_M`, and still do.

**No action needed.** Integer bounds behave exactly as before, and the in-core defaults
(`min: 1, max: 50, step: 1, default: 10`) are unchanged.

### Changed — the proximity radius label goes through the dictionary

The pill's radius label was built from an inline `` `${…} km` `` template in three places, while
`format.proximity.radius` sat declared in all six language files with no consumer. It is wired
now, so the unit is overridable like every other label.

### BREAKING — a failed configuration load now REJECTS instead of degrading

`GeoLeaf.Config.loadUrl()` used to swallow its failure: an unreachable URL, invalid JSON, or a
content type refused by `strictContentType` were logged, and the configuration already in place
was returned. The promise resolved. It rejects now, and the boot stops.

**Why it changed.** Because the resolution made the failure _unattributable_. Measured in a real
browser against a host router answering its own HTML document in HTTP 200 on the configuration
path: the console carried two precise errors — then, because the promise had resolved, the
initialisation manager announced **"Configuration loaded successfully"**, and five consequence
errors followed. None of them named the cause. An integrator read a success, then five map
failures, and went hunting the map. Logging the cause made the failure legible; only rejecting
makes the contradiction impossible.

**Who this breaks.** Any caller that relied — knowingly or not — on the boot continuing after a
failed configuration load. There is no silent path any more: the failure surfaces where it
happens.

**What to do.** If the configuration is already held in memory, `GeoLeaf.boot({ config })` (new
in this same release) removes the request entirely and the question does not arise. Otherwise,
handle the rejection where you call `loadUrl`.

⚠️ **This entry is late, and that is worth recording.** The change landed on 20/08/2026; this
entry was written after a review found that the published `.d.ts` still promised the opposite
behaviour ("Failure is contained, not thrown"). The deprecation policy added below exists
because three removals had already shipped under that same silence — this is the first case that
tested it, and it failed the test until the review caught it. Nothing in `ci:local` can see a
sentence that stopped being true.

### Added — a deprecation policy, and the gate that makes it verifiable

`VERSIONING_POLICY.md` gains a **Deprecation** section. Until now the file said a breaking
change lands in a MAJOR without saying how one gets there — so nothing described what an
announcement is, how long it must stand, or what counts as one. Three removals had already
happened under that silence, each leaving a trace in a different form, none of them machine
readable, and two of them broke an external consumer without warning.

The policy names three artifacts, all required: the `@deprecated` TSDoc tag on the symbol,
an entry here, and an entry in `docs/reference/consumers/DEPRECATIONS.json`. Only the first
travels inside the npm tarball — it rides in the emitted `.d.ts` — which is why it is
required rather than recommended.

The rule on timing: **the announcement must survive at least one published `minor`, and
`removeIn` is the next MAJOR.** A release that both announces and removes announces nothing.

This is enforced rather than declared. `CC-10` of `scripts/verify-consumer-contract.cjs`
refuses a path that leaves the consumed public surface without a register entry and a real
tag on its symbol.

### Changed — three `maxRetries` aliases are no longer tagged `@deprecated`

`CacheManagerConfig.maxRetries`, `RetryConfig.maxRetries` and `RetryOptions.maxRetries` are
**kept aliases**, not deprecations: they are normalised into `maxAttempts` on read, and
nothing schedules their removal. They carried a `@deprecated` tag, which struck the key
through in editors and promised a removal that was never planned.

The 3.0.0 entry below describes `maxRetries` as "a deprecated, normalised alias". The
normalisation is unchanged and no configuration behaves differently; what changes is that
the tag no longer claims a removal. Under the new policy, `@deprecated` marks a symbol that
is going away — a kept alias is a different statement, and conflating the two makes the tag
lie to autocompletion.

### Added — `Core.isAttached()` and `Core.reattach()`

`GeoLeaf.Core` gains two members for hosts that move a map around their layout instead of
destroying and rebuilding it — a full-screen toggle, a tab switch, a panel that re-mounts.

```ts
const Core = GeoLeaf?.Core;
if (Core && !Core.isAttached("main")) {
    Core.reattach("main", document.getElementById("fullscreen-slot")!);
}
```

- **`isAttached(mapId): boolean`** — the map is registered **and** its container is still in the
  document. Deliberately distinct from `hasMap()`, which only answers the first half: a host that
  removes the map's subtree without calling `destroy()` leaves a registered map that renders
  nowhere, and `hasMap()` still says `true`. Returns `false` after `destroy()`, never throws.
- **`reattach(mapId, parent): boolean`** — moves the live map into another parent. The **whole
  container** is re-parented; its children are not moved individually. That is imposed by the
  engine: MapLibre memorises the element it was constructed with, so moving the children leaves
  `map.getContainer()` pointing at the old node and every subsequent measurement wrong.

⚠️ **The panels do not follow the map.** `#gl-right-panel` and its siblings live in the shell,
not inside the map container, so they stay where they are. Rebuilding them at the new location is
the host's call, through three already-public exports:
`GeoLeaf.UI.destroyDesktopPanel()` → `initDesktopPanel()` → `activateDesktopPanel()`. Making them
follow would tie this API to the shell's DOM — the coupling it exists to remove.

The map adapter contract gains an optional **`resize?(): void`**, which `reattach()` calls after
the move so the WebGL drawing buffer picks up the new container size. Optional, like
`getNativeMap?()`, so test doubles stay conformant. Custom adapters that do not implement it are
accepted; their canvas will keep its pre-move dimensions.

### Changed — `GeoLeaf.getMap()` and `GeoLeaf.getAllMaps()` return the live map

The top-level shortcuts read the same registry as `GeoLeaf.Core`. **They previously returned
`null` and `[]` for every live map**, whatever the application did: they read a mirror registry
that only `GeoLeaf.createMap()` ever filled, and the boot path does not go through it. The mirror
is gone.

```ts
GeoLeaf?.getMap?.("main") === GeoLeaf?.Core?.getMap("main"); // true — was null === adapter
GeoLeaf?.getAllMaps?.().length === GeoLeaf?.Core?.listMaps().length; // true — was 0
```

**Integrator impact.** This is a widening: code that received `null` now receives an adapter.
A fallback written against the old behaviour — `GeoLeaf.getMap(id) ?? somethingElse` — stops
taking its second branch. Nothing that worked before stops working.

`APIFactoryManager.removeMapInstance()` changes with it: it used to drop the mirror entry and
leave the real map running, and now destroys the map, as its name always claimed.

### Changed — `geoleaf:popup:action` carries `button`, `setBusy()` and `close()`, and is no longer JSON

The detail of `geoleaf:popup:action` gains the three members that
`GeoLeaf.Popup.registerActionHandler` provided before ADR-07 removed it: **`button`** (the clicked
node), **`setBusy(busy)`** (toggles `disabled`, `aria-busy` and `gl-poi-popup__action--busy`) and
**`close()`** (closes the surface the button was rendered in — the popup **or** the side panel,
never both). A host action can finally show a pending state, close on success, and report a
failure in place.

```ts
GeoLeaf.Events.on("geoleaf:popup:action", (e) => {
    const d = e.detail;
    if (d.actionId !== "tickets:create-request") return;
    d.setBusy(true);
    void createRequest(d.featureId)
        .then(() => d.close())
        .finally(() => d.setBusy(false));
});
```

**Integrator impact — the payload is no longer serialisable.** `JSON.stringify(e.detail)` now
**throws** (circular DOM reference), and passing the detail to `postMessage` or a `Worker` throws
`DataCloneError`. If you log, forward or persist the detail, copy the fields you need first:
`const { actionId, layerId, featureId, properties } = e.detail;`. **Subscribing is unaffected** —
`GeoLeaf.Events.on/off/once` accepts this key exactly as before, with the same type inference.

The event is dispatched as a raw `CustomEvent` and its key moved to `GeoLeafRawEventMap`, joining
`geoleaf:toolbar:action` and `geoleaf:layer-manager:panel`. Routing it through the sanitising bus
would have delivered `button` as `{}` and the two functions as `undefined` **without any error** —
which is why the map is split rather than the payload.

⚠️ **Two corrections to previously published documentation, both of which were wrong before this
release:**

- `EVENTS_API.md` announced that `properties` defaults to `id`, `name`, `title`, `label`. It never
  did: **without `payloadFields`, `properties` is `{}`**, and has been since the feature shipped
  on 2026-07-29. The default goes to confidentiality — this is a `document` event any script on
  the page can hear. If you relied on the documented default, declare `payloadFields` explicitly.
- Action buttons were attributed to a plugin named `@geoleaf-plugins/feature-info`. **No such
  package exists**; `feature-info` is a capability built into `@geoleaf/core`.

**Fixed at the same time:** an action button clicked in the **side panel** emitted `featureId:
null` and no `lngLat`, because that surface passed only `layerId` to the render context. Both
surfaces now pass the full context. The popup was unaffected.

⚠️ **Widened attack surface, stated rather than implied.** The detail now carries a function that
closes the popup, on a `document` event. Any script on the page can call it — as it could already
call `document.querySelector(".gl-poi-popup__action").click()`. The confidentiality rule on
`properties` is what guards this channel, and it is unchanged.

### Changed — the six `@geoleaf-plugins/connector` events are now prefixed `geoleaf:connector:`

`connector:authenticated`, `connector:token-refreshed`, `connector:auth-error`,
`connector:credential-button-clicked`, `connector:signup-requested` and
`connector:forgot-password-requested` become `geoleaf:connector:…`. They were the only public
events in the product outside the `geoleaf:` naming domain.

This was not cosmetic. The repository's event coverage gate is anchored on `^geoleaf:`, so all
six were **structurally invisible** to it — never typed, never listed, never counted. Prefixing
them made the gate demand all six in the same run, and they are now typed in `GeoLeafEventMap`
alongside every other public event.

**Integrator impact — this breaks listeners.** Any `document.addEventListener("connector:…")`
must be renamed; the old names are no longer emitted. The payloads are unchanged, and the two
cancelable events (`signup-requested`, `forgot-password-requested`) keep their contract:
`preventDefault()` still blocks the link navigation.

⚠️ If you also run the downstream connector plugin, note that `geoleaf:connector:*` is now
a shared namespace. The six names above do not collide with the six it emits (`ready`,
`bbox-loading`, `bbox-loaded`, `data-version-changed`, `error`, `auth-required`), but nothing
prevents a future clash — check both lists before adding a name.

### Added — `geoleaf:panel:opened` / `geoleaf:panel:closed`, and two POI panel events that finally fire

The desktop tab panel (layers / filters / legend) now reports both directions, with `{ tabId }`.
Switching tab emits `closed` then `opened`, in that order; opening from a closed panel emits
`opened` alone, and closing an already-closed panel emits nothing. Both the pointer path and
`GeoLeaf.UI.openPanel()` are covered — an event describing only the programmatic path would be
half a contract.

`geoleaf:poi:panel:open` and `geoleaf:poi:panel:close` were **declared in the published types
since v1 and never emitted**: a listener compiled and never ran. They are now emitted by the
feature-information side panel. `poiName` resolves through the same path as the displayed title,
so the event carries what the user reads.

⚠️ A feature without a stable id emits nothing rather than a forged `poiId` — two anonymous
features would otherwise be indistinguishable to a listener.

⚠️ **Two `panel` families, and they are different panels**: `geoleaf:poi:panel:*` is the feature
drawer, keyed by `poiId`; `geoleaf:panel:*` is the desktop tab strip, keyed by `tabId`.

### Added — nine `geoleaf:table:*` events and `geoleaf:geojson:visibility-changed` are typed

The table plugin's nine events (`opened`, `closed`, `layerChanged`, `sortChanged`,
`selectionChanged`, `zoomToSelection`, `exportSelection`, `exportLayer`, `highlightSelection`)
now appear in `GeoLeafEventMap` with their payloads. They were emitted all along, but their
names were assembled at runtime, so no tooling could see them.

**No behaviour changed and no name changed** — only the declarations. Each of the nine is
emitted on both `document` and the MapLibre bus: subscribe to one, never both.

`geoleaf:geojson:visibility-changed` is typed too. Prefer `geoleaf:layer:toggle` for new work:
it carries the same payload and fires for every source, whereas `visibility-changed` is not
re-dispatched on `document` when the change comes from a zoom recalculation.

### Fixed — a click on a feature now emits **one** `geoleaf:feature:click`, whatever its geometry

The kernel bound the click handler to **every** sub-layer of a layer, while it bound hover to a
single one. Sub-layers are stacked per geometry and cumulatively, so a single click emitted **2**
events on an icon point, **2** on a cased line, **3** on a cased polygon and **4** on a vector
tile. Downstream, `feature-info` closes and reopens its popup on each event, so the popup
flickered and the second render replaced the first for the same feature.

Click and hover now share one selection (`fill` → `circle` → `line` → all), so a gesture cannot
be reported twice. **Integrator impact**: a listener on `geoleaf:feature:click` that de-duplicated
events itself can drop that workaround; one that counted events will now count fewer.

⚠️ On an icon point the clickable area becomes the circle rather than the icon's collision box.
Nothing becomes unreachable — every point renders a `-circle` sub-layer unconditionally — and
nothing is lost on the axes; only the diagonal ring of the icon's padding is.

### Fixed — pre-cached assets are served offline again (PWA second load)

The service worker wrote its pre-cache into one bucket and looked for it in another: `install`
derived its scope from the injected asset list, while `fetch` decided from a **file-extension
list** that does not accept `json`. Two pre-cached entries — `manifest.json` and the root profile
config — were therefore stored and never found, and the application could not boot offline on a
second load for want of its configuration.

The router now resolves membership against the pre-cache itself, so what `install` writes is
what `fetch` reads. **No configuration change is required.**

### Changed — an HTTP `501` from the editor backend is no longer treated as a network failure

`@geoleaf-plugins/editor` classified every non-4xx response as `"network"`, which
`auto-adapter` treats as retryable — so a `501` (the server does not implement the verb) was
**queued for retry** and the user was told to try again. It never would have succeeded.

A `501` now raises `PersistenceError` with the new kind **`"capability"`**, is never queued, and
surfaces a dedicated message (`editor.error.operationNotSupported`, added in all six locales).
This aligns the editor with the decision the core already applies to its own offline queue.
**Integrator impact**: code branching on `err.kind === "network"` to detect a `501` must branch on
`"capability"` instead.

---

## [3.0.0] - 2026-08-12

> **Major release v3.0.0.** It consolidates the whole v3 effort: dissolution of the POI subsystem into generic point layers, taxonomy v3 (the point symbol), extraction of the optional modules into in-core capabilities and MIT plugins, multi-instance rework, security hardening (strict `style-src` CSP) and **hard removal of all legacy** (deprecated API aliases, re-export shims, format fallbacks, legacy configuration keys).
>
> The jump from the last version published on npm (**2.1.8**, 2026-05-13) is a large one. Breaking changes are numerous; where a migration path exists it is written next to the entry that needs it.

::: warning

`taxonomy` and `feature-info` are capabilities built into `@geoleaf/core`, **not** separate npm packages. Entries below that mention `@geoleaf-plugins/feature-info` and `@geoleaf-plugins/taxonomy` as external plugins to install or load through a `<script>` tag are obsolete: both capabilities ship **inside the core bundle** (`geoleaf.esm.js` + `dist/geoleaf-main.min.css`) and are enabled by configuration — no extra install, no extra `<script>` tag. **Migration**: remove the `<script src="dist/geoleaf-taxonomy.plugin.js">` and `<script src="dist/geoleaf-feature-info.plugin.js">` tags.

:::

### Changed — **BEHAVIOURAL BREAKING CHANGE**: `analyzeMemoryLeaks()` no longer returns `normal` on a browser that measures nothing

`GeoLeaf.Utils.PerformanceProfiler.analyzeMemoryLeaks()` returned a verdict that was a
**constant**. It computes `growthRate` from samples of `getMemoryUsage()`, which reads
`performance.memory.usedJSHeapSize` — a value Chrome quantises **and freezes for the lifetime of
the page** unless `--enable-precise-memory-info` is set. The samples were therefore strictly equal,
`growthRate` was exactly `0`, and `warning` / `critical` were **unreachable**.

The deciding fact is a measurement: on a page deliberately retaining 9.0 to 15.1 MB (confirmed
outside the page, through CDP `Runtime.getHeapUsage` after a forced GC), the API returned
`{"status":"normal","growthRate":0,"recommendation":"No action needed"}` — **six times out of six**.

**What changes**

- `status` can now be **`"unavailable"`**, together with a `reason`:
  `"heap-readings-constant"` (every sample in the window equal to the byte) or
  `"heap-api-unavailable"` (the window opens on a null reading). Two **arithmetic** tests,
  with no threshold to tune.
- `"heap-api-unavailable"` closes a second blind spot: outside Chromium, `performance.memory` does
  not exist, every sample is `0`, and the former computation did `(0 − 0) / 0 = NaN`. Since `NaN`
  is greater than no threshold, the verdict fell back to `normal` — with a `growthRate: NaN`
  published as is.
- `generateReport()` carries the unavailability in its recommendations: that is the path an
  integrator actually reads, and it kept reading "all is well".

**What does not change, deliberately**

`status` remains typed `string` — it is **not** narrowed to a union, which would break an existing
consumer's `switch`. The only type addition is `reason?: string`, **optional**. No signature is
modified: the break is one of **behaviour**, not of compilation.

::: info

A window that moves and returns to its starting point is still `normal`, with `growthRate: 0`.
Same figure as the frozen case, opposite verdict — because the input did vary.

:::

::: warning

`unavailable` must **not** be read as "no leak". It says the browser gave nothing to judge. A
caller that treated `"normal"` as a green light must now handle `"unavailable"` separately: on a
standard Chrome, **this API will never return `normal` again**. It has stopped lying, it has not
learnt to see — and it loses the right to confirm good health. For a real figure, measure **outside
the page** (DevTools, or CDP `Runtime.getHeapUsage` after `HeapProfiler.collectGarbage`).

:::

### Added — `modules.offline.cache.maxTileCacheEntries`, and `geoleaf:cache:evicted` typed in the contract

The Service Worker tile cache was bounded by **nothing**. It lives in the Cache API, on the same
origin as IndexedDB — and browsers evict **per origin, not per store**. An unbounded tile cache
could therefore take `sync_queue` down with it under disk pressure, that is, field entries that are
not yet synchronised and have **no other copy**.

```json
{ "modules": { "offline": { "cache": { "maxTileCacheEntries": 2000 } } } }
```

A **declarable** ceiling, default **2,000**, `0` disables eviction. Above the ceiling the oldest
entries go first; under origin quota pressure the trim becomes markedly more aggressive.

::: warning

Counted in **ENTRIES, not bytes** — the Cache API exposes the size of no entry, and
`storage.estimate()` measures the whole origin rather than a single store. Not to be confused with
`maxCacheBytes`, which bounds IndexedDB in bytes (default 250 MB): these are **two distinct budgets
against the same origin quota**.

:::

`geoleaf:cache:evicted` now carries a typed detail, `GeoLeafCacheEvictedDetail`
(`contracts/event-bus.contract.ts`): `{ evicted, freedBytes?, totalBefore?, totalAfter? }`.

::: warning

The event has **two producers, deliberately**: `cache-manager.ts` for IndexedDB, `sw-core.js` →
`sw-register.ts` for the Cache API. The two stores evict from contexts that can share no code — a
Service Worker has no `document` and can import neither the contract nor the bus. **`freedBytes` is
absent on the Cache API side**, for that reason: a consumer must handle its absence rather than
assume a `0`.

:::

#### Browser measurements

Taken on both deployed variants, Service Workers blocked, first load:

| Measurement                                          | `deploy-core` | `deploy-full` |
| ---------------------------------------------------- | ------------- | ------------- |
| Third-party origins at boot (unpkg, Google Fonts)    | **0**         | **0**         |
| CSP violations                                       | **0**         | **0**         |
| Eager chunks started **after** the entry is received | **0 / 3**     | **0 / 3**     |
| `DOMContentLoaded`                                   | ~75 ms        | ~120 ms       |
| Connections opened in addition to the navigation     | **0** (h2)    | **0** (h2)    |

::: warning

This is not a paired before/after. The "before" artefact (third-party origins, MapLibre 5) no
longer exists on disk, and rebuilding it would mix four separate efforts into a single delta. The
values above are the **measured state**, not an attributed gain. The millisecond figures vary from
one run to the next and carry no threshold.

:::

### Added — `GeoLeaf.Introspection.getCapabilityStatus()`

One question, one answer: **what is switched on, and why**. Returns, for each declared capability,
`{ id, embarked, enabled, gate, hasModule }`.

To be distinguished from its two neighbours, which answer something else:

- `getAllCapabilities()` returns what is **declared** (the schema);
- `getActiveModules()` returns what **runs** (the initialised modules);
- `getCapabilityStatus()` returns the **configuration verdict**.

`enabled` is **re-read on every call** against `GeoLeaf.Config`, therefore against the merged
configuration as soon as the profile is loaded. Before `boot()`, no configuration exists and each
gate answers its `enableWhenAbsent` — the exact answer to "with what is configured right now", not
a fallback value.

::: warning

`embarked` says **where the declaration comes from**, not whether the capability appears in the
full manifest: `true` when it comes from a preset installer (the build), `false` through the
runtime channel (`GeoLeaf.plugins.registerCapability`). Comparing against the full manifest would
require importing it, which would cancel the tree-shaking that a purpose-built entry buys.

:::

::: warning

`hasModule` is a **structural** fact — the capability contributes an `ICoreModule` — never a
runtime fact, and the id of that module is not necessarily the id of the capability (`permalink`
contributes `share`). For "is it running", the answer is `getActiveModules()`.

:::

### Changed — **BREAKING**: `registerPresetDeclarations()` requires a `noteInstaller`

Its second parameter must now carry `noteInstaller(id, facts)` in addition to `register(decl)`.
This only affects code that composes its own preset by calling `presets/apply-preset.js` directly;
the contract is hardened rather than made optional so that an omission is a compilation error and
not a silent `embarked: false`.

### Removed — **BREAKING**: `@geoleaf-plugins/addpoi` merged into `@geoleaf-plugins/editor`

There is now only **one** editing plugin. **`GeoLeaf.AddPOI` disappears WITH NO ALIAS** — a
deliberate decision: the application has no deployed users, and an adoption path would be code to
write, test and then delete, for zero beneficiaries.

::: warning

There is **nothing to deprecate: `@geoleaf-plugins/addpoi` was never published.** The npm registry
returns `E404` for it. No version was ever installable, so **nobody can have written
`GeoLeaf.AddPOI`** against a published package. The migration table below describes an internal
switch, not an upgrade path for an integrator.

:::

::: danger

The real breaking change for an integrator is elsewhere, and it is `ui.showAddPoi` — that key
existed in the schema of `@geoleaf/core` **2.1.8**, the published version, and disappears in 3.0.0.
It is the only item in this section that a real consumer may have in their profile.

:::

**Migration note:**

| Before                                    | After                                     |
| ----------------------------------------- | ----------------------------------------- |
| `GeoLeaf.AddPOI.AddForm.openAddForm(ll)`  | `GeoLeaf.Editor.AddForm.openAddForm(ll)`  |
| `GeoLeaf.AddPOI.PlacementMode.activate()` | `GeoLeaf.Editor.PlacementMode.activate()` |
| `ui.showAddPoi`                           | `modules.editor.showAddPoi`               |
| `modules.addpoi.defaultPosition`          | `modules.editor.poiAddDefaultPosition`    |
| `ui.showPoiExport` · `ui.showPoiSubmit`   | `modules.editor.showExport` — see below   |
| `<script src="geoleaf-addpoi.plugin.js">` | nothing: `editor` loads **lazily**        |

::: warning

`ui.showAddPoi`, `ui.showPoiExport` and `ui.showPoiSubmit` are **removed from the `UIConfig` type
and from the schema**. The last two were declared in **no** schema at all while `ui.schema.json` is
`additionalProperties: false`: writing them made profile validation fail. One button was therefore
visible without being hideable, the other hidden without being showable. Their replacements live
under `modules.editor.*` and are **declared**.

:::

::: warning

Default change: `ui.showAddPoi` was `false` (opt-in); `modules.editor.showAddPoi` is `true`
(opt-out), like the plugin's other lazy slots. A profile that did not set the key and did not load
`addpoi` had no button; if it loads `editor`, it will have one.

:::

**What the merge changes in the core:**

- The `kernel/ui/poi-addform-seam.ts` seam and its `contracts/poi-addform.contract.ts` contract are
  **removed** (180 lines). The core no longer resolves a plugin namespace in order to draw a
  button: the button is a **lazy toolbar slot**, declared by the host application.
- `GeoLeaf.Utils.poiToFeature` **stays** — it is a public core API, independent of the plugin.
- Deployment variants go from **3 to 2**: `deploy-addpoi` disappears, `deploy-full` carries both
  editing **and** offline support.

---

### Changed — **BREAKING**: `enableEdition` / `enableEditionFull` become an `edition` block

The two editability flags of a layer are replaced by a **per-operation** block.
`enableEditionFull` **did not mean "full editing"**: it was usefully read only once, as
`canDelete()` — it was **the right to delete**. Nobody guesses that from the name.

**Failure mode:** `layer-config.schema.json` is `additionalProperties: false`, so a profile still
carrying the old keys **fails validation**, with the key named. A clean stop, not a silent
degradation.

| Before                       | After                                           |
| ---------------------------- | ----------------------------------------------- |
| `"enableEdition": true`      | `"edition": { "create": true, "update": true }` |
| `"enableEditionFull": true`  | add `"delete": true` to the same block          |
| `"enableEditionFull": false` | omit `delete` (or write it `false`)             |

::: warning

The majority case is the most surprising one, and that is intended: a profile that only had
`enableEdition: true` breaks **too**. It must write `create` and `update` separately, and **decide**
about deletion. That is precisely what the former pair could not express.

:::

**Semantics — absent means REFUSED, and no key implies another:**

```
edition absent          → create=false, update=false, delete=false
edition: {}             → same — declaring the block grants NOTHING
edition: {create:true}  → create only; update and delete stay false
```

::: warning

No layer changes state through omission: a layer that declared nothing was not editable before
either. The restrictive default therefore takes editing away from nobody — a permissive default
would have granted it, silently, to the 42 layers out of 48 that declare nothing.

:::

::: warning

The gate becomes per-operation where `enableEdition` governed _everything_. This is not
iso-behavioural for `create` and `update`: they can now be refused independently.

:::

::: danger

What this block does NOT do, to be read before relying on it. `edition.delete` is applied on the
**offline write path only**. Online, the editing plugin's REST adapter issues an unconditional
`DELETE`, and its toolbar gates the delete tool on its own configuration, never on the layer.
**A layer declaring `delete: false` therefore remains deletable by a signed-in user.** This is not
an end-to-end authorisation model.

:::

- **Rule A14 is re-anchored**: an `attributes.fields[].edit` field now requires
  `edition.update: true` (no longer `enableEdition: true`), still accompanied by a `write` block.
  `update` and not `create`, because `edit` describes modifying an **existing** value.

### Changed — **BREAKING** for layer configuration

- **Attribute rendering is declared in an `attributes` block at the ROOT of the layer.** The
  `capabilities["feature-info"]` block and its three parallel lists (`tooltip` / `popup` /
  `sidepanel`) are **removed from the schema**: a layer that still carries them no longer validates.

    ```json
    {
        "attributes": {
            "titleField": "properties.nom",
            "fields": [
                {
                    "field": "properties.nom",
                    "label": "Nom",
                    "primitive": "string",
                    "widget": "text",
                    "display": {
                        "surfaces": ["tooltip", "popup", "sidepanel"],
                        "presentation": { "emphasis": "title" }
                    }
                }
            ]
        }
    }
    ```

    **A single list**, where each field names the surfaces it appears on, instead of three lists of
    different shapes that had to be kept parallel by hand. The block is **strict**: it used to live
    under `capabilities`, which was `additionalProperties: true`, so a typo passed silently.

    The type is declared in **two columns** — `primitive` says what the value IS in the GeoJSON,
    `widget` says how it is shown. That pairing is what lets `validate:profiles` refuse, at build
    time, a number asked to be displayed as a date; a single "representation" column would have
    nothing to check against.

- **The `"all"` mode is removed, and it triggered on SILENCE.** `"all"`, a missing surface and a
  `null` surface all went through the same branch: a layer that simply **omitted** a surface exposed
  **all** the properties of its features there — technical identifiers and working columns included.
  A layer that declares nothing now paints nothing.

    If you relied on that behaviour, declare the wanted fields explicitly. The flat list of what a
    profile declares is generated by `npm run gen:attributes-report`.

### Fixed

- **The same data was displayed differently depending on the surface.** A `price` field rendered a
  formatted amount in the side panel and `[object Object]` in the popup; `badge` and `link` had the
  same defect in the tooltip. The three surfaces now share **one single** value projection.

- **An `action` field declared on the side panel was neither rendered nor reported.** The cause was
  not a missing branch but a **payload**: the panel received only the layer id, while
  `geoleaf:popup:action` promises `featureId` and `lngLat`. Both interactive surfaces now render the
  button, with its complete payload.

- **`coordinates` and `hours` disappeared from the popup**, rendered by the panel alone.

- **`date`, `url` and `email` were declared and rendered nowhere** — a field carrying one of them
  disappeared without warning. They now render: `date` through `Intl`, honouring a per-field locale,
  `url` and `email` as links. A `mailto:` address that the URL validator refuses **degrades to
  readable text** rather than being dropped — sanitisation is never bypassed.

- **An unknown `widget` is no longer silent**: it is not rendered, it is **logged**, and it is never
  fatal — an incorrect profile must not empty the map.

### Added

- **`@geoleaf/core` now publishes its ambient namespace.** `dist/types/global.d.ts` is emitted at build time and referenced by the entry point (`/// <reference path="./global.d.ts" />`), so `GeoLeaf.*` **resolves for the integrator** without a manual declaration — in TypeScript as well as in editor auto-completion.

    ```ts
    // No more `declare const GeoLeaf: any;` in your project.
    GeoLeaf.Layers.getFeatures("my-points"); // typed
    ```

- **Public facades carry their documentation in the shipped types.** The five offline IndexedDB sub-modules (`LayersDBInstance`, `SyncDBInstance`, `ImagesDBInstance`, `BackupsDBInstance`, `PreferencesAPI`), the legend types, `ProgressData`, `ResolverZone`, `ConfigFacade` and the `Utils` export now document **what they do and why** — visible directly in the editor.

    `Utils` carries a clarification that was missing: the ESM export and the `GeoLeaf.Utils` global have **the same shape but are two distinct objects**. Mutating one does not affect the other.

### Fixed

- **The package's npm shop window (`README.md`) taught a dissolved API and a subpath that does not resolve.** It carried a copy-pasteable `GeoLeaf.POI.add({…})` — `GeoLeaf.POI` has been removed since 3.0.0 — an `import { Core, POI, Filters }` of which two members no longer exist, and two `import "@geoleaf/core/dist/…"` that throw `ERR_PACKAGE_PATH_NOT_EXPORTED`: the `exports` map does not open `dist/`.

    ```js
    // The CSS is imported through the declared subpath:
    import "@geoleaf/core/style.css";
    ```

    It also announced "Platform V2 / 2.0.0" on a package at 3.0.0, `node ≥18` for an engine that requires 22.13, a CDN pin at `@2.0.0`, and a dead link to `docs/poi/`. **Rewritten as a shop window plus pointers** — duplication with `docs/` was the mechanical cause of the drift.

- **`repository` and `bugs` in the manifest pointed at a frozen mirror repository.** They targeted `GeoLeaf-Core`, whose automatic synchronisation is gone; they now point at the real repository. The "Repository" and "Issues" links on the npm page therefore lead to a living repository.

- **Two public declarations of `CacheMetrics` depended on a compiler flag or on a non-exported type.** No internal consumer exercised either one, so the repository's sixteen `tsc -p` passes came out green while an integrator no longer compiled.
    - `getStorageQuota()` — the properties synthesised by a multi-branch ternary went from `?: undefined` to `?: never` depending on whether `exactOptionalPropertyTypes` was set. The return type is now **explicitly annotated**: the published declaration no longer depends on a compilation setting.
    - `estimateProfileSize()` — its inferred return referenced a **non-exported** `interface`, therefore one without an implicit index signature. `const r: Record<string, number> = estimate.byType` **stopped compiling**, and the type still shipped in `dist/types/` under a name nobody could write. The type is now exported.

- **The getting-started tutorial did not work if followed to the letter.** `QUICKSTART_TUTORIAL.md` asked for `layers.json`, `ui.json` and `basemaps.json` to be created **at the profile root**, while the `profile.json` on the same page declared them under `config/core/`. Structure, `Files` key and step titles are now aligned.

- **Two dead profile keys were taught as living ones** — `clusteringConfig` and `poiConfig`. Neither exists in the schema, neither is read by the code. Clustering is configured through the capability: one default in the profile (`Files.modules.cluster` → `config/plugins/cluster.json`), one per-layer override.

    ```jsonc
    // config/plugins/cluster.json
    { "clustering": true, "clusterStrategy": "unified", "clusterRadius": 80 }
    ```

    Corrected in `QUICKSTART_TUTORIAL`, `PLUGIN_CONFIGURATION_GUIDE` and `GEOJSON_LAYERS_GUIDE`, where four passages still presented them as the current mechanism.

- **Examples in the published documentation called `GeoLeaf.POI.*`**, removed from the core in 3.0.0. Migrated to `GeoLeaf.Layers.*` in `USER_GUIDE`, `helpers/` and `security/`.

- **The `configSchema` descriptions returned by `GeoLeaf.Introspection.getCapabilitySchema()` quoted source line numbers.** A `file:line` citation goes stale at the first insertion upstream, and these shipped in the published package. Removed.

### Removed

- **BREAKING — the `@geoleaf/core/presets/preset.contract.js` subpath is removed.** It becomes **`@geoleaf/core/contracts/preset.contract.js`**; the module, its types and its content are unchanged, only the address moves.

    ```ts
    // before
    import type { PresetManifest } from "@geoleaf/core/presets/preset.contract.js";
    // after
    import type { PresetManifest } from "@geoleaf/core/contracts/preset.contract.js";
    ```

    **Why.** This file is 100% type-only and it was the **only** one of the repository's 15 `.contract.ts` files to live outside `contracts/`. The check that verifies this family remains a pure type surface reads `contracts/` without recursion, so the file escaped it entirely, and nothing would have flagged it acquiring executable value — which 21 capability installers would then have pulled into the bundle. Moving it puts it under guard.

    The subpath was **not** kept as an alias: `./presets/*` would have kept announcing a directory the file has left, which is exactly the defect being corrected.

### Added

- **Three interface selectors, as gated capabilities** — `GeoLeaf.ProfileSwitcher`, `GeoLeaf.LanguageSwitcher` and `GeoLeaf.ThemePalette`. Each is switched on by `modules.<id>.enabled` and is **opt-in**: absent from your configuration, it adds neither interface nor weight (the code AND its CSS are tree-shaken).

    ```ts
    GeoLeaf.ProfileSwitcher.list(); // available profiles (collected at deploy time)
    GeoLeaf.ProfileSwitcher.switchTo("france-rail"); // persists + reloads

    GeoLeaf.LanguageSwitcher.list(); // available languages
    GeoLeaf.LanguageSwitcher.switchTo("en"); // persists + reloads with ?lang=

    GeoLeaf.ThemePalette.list(); // available palettes
    GeoLeaf.ThemePalette.set("green"); // applies LIVE, without a reload
    ```

    - `profile-switcher` — dataset selector at the top of the layer manager. The list comes from `data.availableProfiles`, **generated at deploy time** from the `profile.json` files (a browser cannot enumerate a server directory). Shown only from 2 profiles upwards.
    - `language-switcher` — language button in the tab strip. No translation added: the 6 dictionaries are already in the core. `display: "code"` replaces flags with `FR`/`EN` on platforms that do not draw them.
    - `theme-palette` — accent colour (orange / green / blue), carried by `data-gl-palette` on `<html>`. Orthogonal to light/dark mode and to map themes. The configured `default` applies even when the selector stays hidden.

- **`profile.json` accepts `displayLabel` and `icon`** (both optional) — short label and icon of the profile selector. The existing `label` is unchanged.

- **Extension contracts are now public.** Six `types`-only subpaths expose the interfaces a plugin must implement, and the same symbols are re-exported from the main entry point:

    ```ts
    import type { ICoreModule, IMapAdapter, GeoLeafEventMap } from "@geoleaf/core";
    // or, in long form:
    import type { ICoreModule } from "@geoleaf/core/contracts/core-module.contract.js";
    ```

    Published subpaths: `core-module.contract.js` (`ICoreModule`, `ILifecycleModule`, `IUISlotModule`, `IModuleRegistry`, `IModuleUISlot`), `capability.contract.js` (`ICapabilityDeclaration`, `ICapabilityRegistry`, `ICapabilitySchema`, …), `config.contract.js` (`IGeoLeafConfig`), `map-adapter.contract.js` (`IMapAdapter` plus the geometry types), `layer-data.contract.js` (`LayerDataApi`, `LayerFeatureState`), `event-bus.contract.js` (`GeoLeafEventMap`, `GeoLeafRawEventMap`, `IEventBus`). These modules are **type-only**: they declare only a `types` condition and emit no JavaScript — `import type` works, a value import is refused outright. `PluginMetadata` (the metadata of `GeoLeaf.plugins.register`) is also re-exported from the entry point.

    Until now these types were reachable through **no channel at all**: a plugin implementing `ICoreModule` had to redeclare it.

- **`CapabilityRegistry`** — exported from `@geoleaf/core` and `@geoleaf/core/kernel`. The capability registry (`register`, `isEnabled`, `isLoaded`, `ensureLoaded`, `getSchema`, `getAllSchemas`) was complete but reachable from no ESM entry point: declaring a capability was only possible through `GeoLeaf.plugins.registerCapability(decl)`, untyped, since `ICapabilityDeclaration` was not exposed either.

- **`geoleaf:toolbar:action` is typed** — `GeoLeaf.Events.on("geoleaf:toolbar:action", …)` now gives `detail: { action: string; element: HTMLElement }`. This is the extension point through which a plugin reacts to a click on its toolbar button; until now it required a raw `document.addEventListener` with a hand-written cast.

    The event lives in a **second map**, `GeoLeafRawEventMap`, not in `GeoLeafEventMap`. The distinction is functional: the internal bus clones its payloads through JSON, which would destroy the `element` reference. `Events.on` / `off` / `once` accept keys from both maps; emission remains reserved for serialisable events.

- **`GeoLeafHost` (`@geoleaf/host-runtime`) describes six more members** — `GeoJSON`, `Utils`, `Log`, `Sync`, `Notifications`, `Layers`. Until now they fell into the `[key: string]: unknown` tail, so `GeoLeaf.GeoJSON.getLayerById(id)` returned `unknown`. An **additive** change, no break.

- **`GeoLeaf.Print.registerSlot(slot)`** (`@geoleaf-plugins/print`) — extension point for adding content to the composed canvas (cartouche, extra fields) at one of the `title` / `legend` / `footer` / `overlay-tl|tr|bl|br` placements. Re-registering the same `id` replaces the previous slot. The function and its `ComposeSlot` type already existed and the specification documented them as callable that way, but they were **not mounted on the facade**: `GeoLeaf.Print.registerSlot` was `undefined` at runtime, so no custom slot could be drawn. An **additive** change, no break.
- **`GeoLeaf.Permalink.stopSync()`** — new public method that stops the URL synchronisation started by `startSync()` and detaches every listener it had attached (map `moveend` plus three `document` listeners). Useful for SPA hosts that recreate the map. `startSync()` has also become **idempotent**: a second call tears down the previous session instead of stacking listeners.
- **`GeoLeaf.Notifications.show(message, typeOrOptions?, duration?)`** — the method was missing from the facade while the rendering engine, the historical `GeoLeaf.UI.showNotification` surface and the plugin documentation all named it. Calling it reached `undefined` and **failed silently** (the `?.show?.()` guard swallowed the error, no toast appeared). It is an alias of `notify()`.

### Removed

- **BREAKING — the `GeoLeaf.Filters` (plural) namespace is removed, on both channels.** The named export `import { Filters } from "@geoleaf/core"` and the `GeoLeaf.Filters` global disappear together, along with their single method `filterRouteList(baseRoutes, filterState)`.

    **Why.** Its size did not condemn it, its **name** did: one letter separated it from `GeoLeaf.Filter` (singular), a **different** 8-member object that drives the filter panel and carries the permalink serialisation contract. The asymmetry made the trap all the surer — the typed one (`Filter`) was **not** on the root ESM entry, the untyped one (`Filters`) was. And `filterRouteList` had **no caller**: not in the core, not in the 13 plugins, not in the application, not in the profiles, not in the examples — nowhere outside its own definition.

    **Migration.** There is no direct replacement, and none is needed:
    - to filter the map, use the **`GeoLeaf.Filter`** capability (singular) — `getActiveFilter()`, `applyFilter(state)`, `reset()` — **unchanged**;
    - to filter an array in your own code, use `Array.prototype.filter`. That is all `filterRouteList` did.

    Gone with it, for lack of a reachable reader: the `route-filter` engine (~320 lines) and the contribution seam through which the `route` capability injected it. The `route` capability itself — decorating route start and end points, driven by `modules.route.*` — is **unchanged**.

- **The catch-all `@geoleaf/core/dist/*` subpath is removed.** It made any file under `dist/` importable — internal chunks and implementation declarations included — which bypassed the whole set of subpaths defined next to it. **If you were loading the stylesheet through `@geoleaf/core/dist/geoleaf-main.min.css`, use `@geoleaf/core/style.css`**: that subpath already exists, designates exactly the same file, and is the one the documentation now uses. No other path under `dist/` was documented.

### Changed

- **BREAKING — two `@geoleaf/core/capabilities/*` subpaths change name.** They remain published, under a name that describes what they do:

    | Before                                                      | After                                                    |
    | ----------------------------------------------------------- | -------------------------------------------------------- |
    | `@geoleaf/core/capabilities/permalink/permalink-manager.js` | `@geoleaf/core/capabilities/permalink/permalink-sync.js` |
    | `@geoleaf/core/capabilities/offline/core-config.js`         | `@geoleaf/core/capabilities/offline/config-seam.js`      |

    **Why.** `permalink-manager` exported no `PermalinkManager` object — only four free functions for capturing and synchronising the URL; `permalink-sync` names them. `core-config` was one of **three** files with that name exporting three different functions, to the point that its own header had to warn "Not to be confused with `capabilities/feature-info/utils/core-config.ts`" — a note that patches an ambiguous name is the symptom of the defect, not its cure. `config-seam` joins the `*-seam.ts` family of guarded runtime accessors.

    **Who is affected.** Nobody, except a deep import that names these two paths explicitly. They appear in no README or example, and are re-exported by no main entry point. No other rename in this batch touches the published surface: the six `<cap>-types.js` files renamed to `types.js` are **type-only** modules whose `.js` was never emitted (their types remain resolvable under the new name).

- **BREAKING — the `@geoleaf-plugins/storage` plugin becomes `@geoleaf-plugins/offline-ui`.** The npm package, the bundle (`geoleaf-storage.plugin.js` → `geoleaf-offline-ui.plugin.js`) and the runtime plugin id (`"storage"` → `"offline-ui"`) change together.

    **Why.** The package no longer contained any storage. The offline engine — IndexedDB, cache, download, synchronisation — has been moved into the core (`capabilities/offline`) and the plugin only ships the interface: cache button, layer selector, synchronisation panel. Its own header already said so ("Entry point (offline UI) […] the offline engine is in-core"), and "storage" designated **three** things at once in the codebase: this plugin, the `GeoLeaf.Storage` facade and the engine. `offline-ui` pairs with `capabilities/offline` and makes the name true.

    **Migration.**
    - `npm install @geoleaf-plugins/offline-ui` (and uninstall the old one); `import "@geoleaf-plugins/offline-ui"`;
    - `<script>` tag: `dist/geoleaf-offline-ui.plugin.js`;
    - `GeoLeaf.plugins.isLoaded("storage")` → `isLoaded("offline-ui")`, and likewise for the value returned by `getLoadedPlugins()`;
    - if you target the button in the DOM or in tests: the attribute goes from `data-gl-toolbar-action="storage"` to `data-gl-toolbar-action="offline-ui"`.

    **What does NOT change** — deliberately:
    - the **`GeoLeaf.Storage` facade is unchanged**: it belongs to the core, not to the plugin, and remains the entry point for offline support;
    - the **i18n keys keep their `storage.*` prefix**. That is a namespace distinct from the package identity, and above all a **profile override** surface: renaming it would break custom translations without clarifying anything;
    - the profile configuration is unchanged — it already goes through `modules.offline.*` and `config/plugins/offline.json`.

- **The interface language is remembered.** Resolution order: `?lang=` → `localStorage['gl-lang']` → `ui.language` → `fr`. The URL parameter stays **first**, so that a shared link shows the same language to its recipient as to its author.
- **The active profile is remembered** (`localStorage['gl-profile']`). `sessionStorage['gl-selected-profile']` keeps its priority and its one-shot behaviour: the existing contract is not broken.

- **`ICoreModule` becomes a union** — `ILifecycleModule | IUISlotModule`. The type declared `dependencies`, `init` and `destroy` as mandatory, whereas `GeoLeaf.registry.register()` has always accepted **two** shapes: a full lifecycle module, **or** a plain `{ id, ui }` interface slot (what every plugin does when it adds a toolbar button without shipping start-up code). The contract described the first and rejected the second — published as such, it would have refused the eight real registration points in this repository.

    If you wrote `class MyModule implements ICoreModule`, write `implements ILifecycleModule`: TypeScript does not accept an `implements` clause on a union type. The name `ICoreModule` remains the one used by the `register()` parameter and has not changed role. **No runtime behaviour change** — it is the type joining the runtime, not the other way round.

- **`exports` now enumerates the `./facades/*` and `./presets/*` subpaths instead of announcing them through a glob.** A glob promised everything `dist/types/` contained, including modules that were never emitted (see _Fixed_). The field now lists the **15 facades actually shipped** — `branding`, `cluster`, `coordinates`, `featureinfo`, `filter`, `geolocation`, `labels`, `layers`, `legend`, `permalink`, `scale`, `share`, `sync`, `taxonomy`, `theme-toggle` — and the 2 executable presets. `@geoleaf/core/presets/preset.contract.js` now declares only a `types` condition: it is a type-only module, `import type` works, a value import is now refused outright instead of resolving into the void.
- **The PWA install banners (Android and iOS) now display the configured application name** — `modules.pwa.short_name`, otherwise `modules.pwa.name` (falling back to "GeoLeaf") — instead of a hard-coded "GeoLeaf", and **all their labels are translated** (fr/en/es/pt/it/de) through the core i18n dictionary. A profile that defines neither `short_name` nor `name` sees unchanged text.
- **`Notifications.notify()` / `show()` / `success()` / `error()` / `warning()` / `info()` now return the toast element** (`HTMLElement | null | undefined`) instead of `void`. That is what `Notifications.dismiss(toast)` has always expected: without a return value there was no way to obtain the reference, and the documented example was inapplicable. A type widening — **no existing call is broken**.

### Fixed

- **BREAKING — `GeoLeaf.BaseLayers` was `undefined` in production.** The backwards-compatible alias of `GeoLeaf.Baselayers` was correctly mounted, then **overwritten with `undefined`** a few statements later. `GeoLeaf.BaseLayers === GeoLeaf.Baselayers` now returns `true`.

    **Why it happened.** The alias was written `get BaseLayers() { return this.Baselayers; }` **inside the literal of an `Object.assign`**. `Object.assign` reads the own properties of the source, so it **invokes** the getter — with `this` bound to the literal, which does not declare `Baselayers`. It wrote `undefined`, over the correct value set just before by the other half of the namespace assembly.

    **Why nobody had seen it.** The module carrying that getter was believed to be **eliminated by tree-shaking** — a comment had claimed so for several versions. It is not: it is present in the shipped bundle, and it runs **last**. And no internal check could detect it: they compare member **names**, and the `BaseLayers` key did exist — with `undefined` as its value.

    This fix is marked _breaking_ out of caution: if your code tests `GeoLeaf.BaseLayers` to decide on a fallback to `GeoLeaf.Baselayers`, that fallback will no longer trigger. This is the behaviour expected all along; the value was the wrong part.

- **`GeoLeaf.getMetrics()` threw as soon as it was detached from the namespace.** `const { getMetrics } = GeoLeaf; getMetrics();` produced `TypeError: Cannot read properties of undefined (reading 'getHealth')`, because the shipped method was written `this.getHealth()`. It no longer depends on `this`: destructuring, passing it as a callback and `map(GeoLeaf.getMetrics)` all work. `GeoLeaf.getHealth()` was and remains correct.

- **The `GeoLeaf` namespace is typed at 81% instead of 31%.** Forty-four public keys fell into the `[key: string]: unknown` tail of the ambient declaration: in TypeScript, `GeoLeaf.init({...})` returned `unknown` and was not checked. The eleven capability facades (`Branding`, `Cluster`, `Coordinates`, `FeatureInfo`, `Labels`, `NotificationSystem`, `PWA`, `Permalink`, `Scale`, `Share`, `ThemeToggle`), the twelve kernel facades (`API`, `BaseLayers`/`Baselayers`, `CONSTANTS`, `Errors`, `Events`/`events`, `Helpers`, `LayerManager`, `ThemeCache`, `Validators`, `version`) and the twenty-one top-level methods (`init`, `boot`, `setTheme`, `loadConfig`, `createMap`, `getMap`, `getAllMaps`, `getModule`, `hasModule`, `getNamespace`, `getHealth`, `getMetrics`, `fetch`, `get`, `post`, `bootInfo`, `mark`, `measure`, `getPerformanceReport`, `establishBaseline`, `notify`) are now declared.

    The `[key: string]: unknown` tail stays in place: no existing access stops compiling. What changes is that accesses to the keys above are now **checked** — a call whose arguments were wrong and passed silently may now be reported by your compiler. That is the intended effect.

    Two clarifications about shapes the documentation presented differently:
    - **`GeoLeaf.init(options)` requires `map.target`** (or its `target` / `mapId` shorthand) and throws without it. The expected shape is `{ map: { target }, data: { activeProfile, profilesBasePath } }`.
    - **`GeoLeaf.init()` and `GeoLeaf.boot()` are not interchangeable**: `boot()` starts the profile-driven application, `init()` is the manual wrapper around `GeoLeaf.Core.init()`. The start-up path never calls `GeoLeaf.init()`.

- **`registry.getModuleSchema()` and `getActiveModules()` returned `dependencies: undefined`** for every interface slot registered after start-up — that is, for every plugin loaded on demand. Their own return type (`IModuleInfo.dependencies`) nevertheless announces a non-optional array. Both now read `dependencies ?? []`, as the registry's topological sort already does.
- **Thirteen `@geoleaf/core/facades/*` subpaths compiled and then failed at import.** The `exports` field announced `./facades/*` through a glob whose `types` branch resolved **28** files and whose `import` branch resolved only **15**: Rollup does not emit a module for a facade that is nothing but a re-export shell, and rightly so — it has no code. As a result, `import { Core } from "@geoleaf/core/facades/core.js"` **passed type-checking** then threw `ERR_MODULE_NOT_FOUND` at runtime. The affected ones were `api`, `baselayers`, `constants`, `core`, `events`, `filters`, `helpers`, `introspection`, `layer-manager`, `pwa`, `storage`, `ui`, `validators`. The corresponding symbols remained — and remain — reachable from the main entry point: `import { Core, UI, Events } from "@geoleaf/core"`. `./facades/legend.js`, the only subpath the documentation cited, was never affected.
- **`@geoleaf-plugins/table` appeared in no start-up report.** The name `"table"` was still listed among the internal core modules excluded from `reportPlugins()`, a leftover from the time when Table was bundled. The plugin registered normally but stayed invisible in the boot console.
- **The plugins' TypeScript declarations were published but unreachable.** Eleven packages (`@geoleaf-plugins/cog`, `editor`, `file-import`, `flatgeobuf`, `geocoding`, `measure`, `print`, `realtime-layer`, `table`, `websocket` and `@geoleaf/connector`) did ship their `.d.ts` files in the npm tarball but declared **no `types` condition** in their `exports`: an `import "@geoleaf-plugins/table"` from a TypeScript project failed with **TS7016** ("Could not find a declaration file"), while the types were right there, next to it. The condition is now declared by all eleven. No API has changed — what changes is that your editor sees them.
- **`@geoleaf-plugins/addpoi` and `@geoleaf-plugins/storage` no longer ship the core's internal declarations.** These two packages compile core sources, which made their declarations come out at a wrong root: the `addpoi` tarball contained **514 `.d.ts` files (2.6 MB), 483 of which belonged to `@geoleaf/core`**, and its own entry point sat at a path no configuration could designate. These two packages now **expose no types at all** — they are consumed as side-effect bundles (`import "@geoleaf-plugins/storage"` mounts `GeoLeaf.Storage`), which is unchanged. Typing will return once their coupling to the core is untangled.
- **`@geoleaf-plugins/print` — the printed scale is at last the one that was locked.** The map re-rendered off-screen covers the whole usable page; it was **stretched** into the map area, which any band (title, legend, footer) shrinks. As soon as a title was entered — the nominal case — the map was squashed vertically: 1:25,000 printed as **1:26,331** with a title, as **1:30,240** with title, legend and description, while the scale bar kept announcing the requested denominator. The capture is now **cropped to the centre, pixel for pixel**; `computeBbox()` accounts for the bands, so annotations carried over from `@geoleaf-plugins/measure` and the payload of the server fallback are placed correctly. This fixes the preview modal as well as `exportImage()` / `exportPDF()`.
- **`Permalink.startSync()` no longer leaks listeners** on re-initialisation (map recreation / SPA): the session is idempotent and its listeners are released by `stopSync()` / the internal reset.
- **The Android and iOS install banners no longer leak** global listeners or pending timers between two initialisations.
- **A burst of error toasts no longer exceeds the `maxVisible` limit.** When several notifications were queued and processed in one go, each error "freed" a slot by targeting a toast **already being removed** — an operation with no effect, but counted as a success. Toasts stacked beyond the configured limit (observed: 4 displayed for `maxVisible: 2`). Eviction now targets only a toast that can really be removed.
- **The coloured edge of toasts is at last displayed.** The four types (`success`, `error`, `warning`, `info`) are meant to be distinguished by a coloured bar on the left: the base rule referenced a **non-existent** theme variable (`--gl-accent` instead of `--gl-color-accent`), which invalidated the declaration and cancelled the border style — the modifiers setting only a _colour_, no edge was rendered at all. **The toast focus ring** (`:focus-within`) was missing for the same reason, which also made it an accessibility defect.
- **In dark theme, the toast background follows the theme variables again.** A second rule, of identical specificity and declared later in the stylesheet, imposed a fixed grey and defeated the computed background and dark shadow that the file nevertheless defines explicitly.
- **The form image viewer (`@geoleaf/field-renderer`, AddPOI plugin) no longer disappears after 150 ms.** The core published a `.gl-lightbox { opacity: 0 }` rule inherited from an older viewer it no longer uses (its own is `.gl-poi-lightbox-*`), on a class that actually belongs to `field-renderer`. Since its opening animation has no `animation-fill-mode`, opacity fell back to that rule at the end of the animation: the image appeared, then faded out. The rule is removed.
- **When the filter panel opens, the bottom-left block (branding, scale) and the coordinate display shift again.** Both offset rules were overridden by a margin reset applied with `!important` on the shared container.
- **The `modules.permalink.fields` allow-list is at last honoured by compact URLs.** The permalink encodes state in base64 (`#gl=…`) when `mode: "compact"` is requested **or**, automatically, as soon as the verbose URL exceeds 200 characters — and that path ignored `fields` in both directions: when reading, a forged compact URL drove **every** facet (filter, theme, categories, tags, rating, layers), including those a profile had excluded; when writing, `buildUrl()` published the **whole** state although the verbose path had just filtered it. Both encodings now apply the same allow-list. No injection risk was involved (the values feed lookups over known lists), but `fields` did not keep its promise.
- **A view parameter that is present but empty no longer silently recentres the map on 0,0.** `#gl_lat=&gl_lng=2.35&gl_zoom=12` passed the presence check (the value is `""`, not absent), then `Number("")` was `0`: the map opened off the Gulf of Guinea instead of ignoring an invalid permalink. An empty or blank value is now treated as absent — the URL is rejected and the profile view applies. An explicit `gl_lat=0` obviously remains valid.
- **`gl_rating` is validated like the other numeric fields.** It was the only one not going through the shared validator: `#gl_rating=Infinity` (or a `1e400` slipped into a compact payload, which `JSON.parse` turns into `Infinity`) was accepted as the minimum rating. Non-finite and negative values are now rejected.
- **A permalink containing non-Latin text no longer breaks the URL.** The compact format (`#gl=…`) encoded to base64 through a routine that **fails on any character beyond Latin-1**: a filter in Japanese or Russian — or plain typographic ellipses — made the encoding fail. The failure was **silent**: URL synchronisation swallows the error, so the address simply stopped following the map, with no message. That path is moreover taken **automatically** as soon as the classic URL exceeds 200 characters, so without the profile requesting compact mode. Encoding now goes through UTF-8; **compact links already shared remain readable**, the old format being recognised and accepted on read.
- **A vector tile layer with a casing no longer leaves a residue on each rebuild.** On a basemap or theme change, the casing sub-layer was not removed — the clean-up list targeted an id the builder does not produce. Each rebuild therefore left the previous one behind, and the source was released while a layer still referenced it.
- **Offline download progress no longer exceeds 100%.** The emitted percentage was not clamped: a resource counted twice — a retry recorded both as a success and as a failure, an enumeration producing a duplicate — pushed the display beyond 100 (observed: 150% and 200%). The value is now clamped to `[0, 100]`.
- **The offline synchronisation queue empties again.** `GeoLeaf.Storage.DB` exposed neither `updateSyncQueueStatus()` nor `removeSyncQueueEntry()`, although the field collection plugins (AddPOI, Storage, Editor) call them to mark and then remove each replayed operation. Depending on the call site, the attempt threw a `TypeError` or did nothing at all — either way the queue was never purged, and already-synchronised operations stayed in it indefinitely. Both methods are now delegated to the synchronisation engine, like the four other queue operations that already were.
- **`maxRetries: 0` no longer fails a download without attempting it.** The obvious spelling of "do not retry" made the attempt loop **unreachable**: the operation was never called and the offline cache reported a failure with no cause. The field is renamed **`maxAttempts`** — it has always counted the **total** number of attempts, not the number of retries. `maxRetries` is still accepted as a deprecated, normalised alias, so no existing profile silently falls back to the default value.
- **The offline cache no longer grows indefinitely because of themes.** Entries cached without a profile — which is the case for every theme — were stored outside the eviction index: they were **neither counted in the budget nor ever deleted**. A cache made only of themes declared itself empty and evicted nothing, whatever the configured quota.

- **Offline download no longer reports dangerous-scheme URLs, it skips them.** Two fetch points (style resolution, extent computation) followed URLs coming from a remote style or TileJSON without any check; an entry using `javascript:`, `data:`, `file:` or `blob:` was reachable there. They are now refused before any network call, and enumeration continues with the following entries instead of stopping.
- **Finishing an offline download no longer fails in a DOM-less context** (service worker, server rendering): emitting the progress event threw **after** every resource had been fetched, turning a successful operation into a failure.
- **Notifications no longer go mute after a map reset.** When the notification capability was destroyed and then recreated (SPA host, profile reload), the engine came back disabled: `notify()` and its variants threw nothing, displayed nothing, and **did not fall back to the console either** — the kernel still believed it had a renderer, so messages were **lost** rather than degraded. A reset now brings back an active engine, and messages emitted in the meantime are queued and then delivered.
- **Layer labels react to zoom again after a basemap or theme change.** When the map adapter was replaced **without** being destroyed first, the zoom subscription stayed attached to the old map: labels silently stopped recomputing until the page was reloaded.
- **Label buttons and the share button no longer survive the destruction of their capability.** They stayed in the DOM after a `destroy()`; clicking a label button still called the destroyed module.
- **Permalink id lists are capped in length, not only in count.** `gl_layers` / `gl_shown` / `gl_cats` / `gl_tags` already limited the number of items to 100, but a single item could weigh megabytes; each item is now truncated to 200 characters, like text fields.

- **The filter panel announced a label to screen readers that differed from the visible one.** When a profile does not define `modules.filter.title`, the region announced "Filter" while its visible title showed "Filtrer" — an accessible name that does not match the visible label (WCAG 2.5.3). Both now come from a single source.
- **The filter panel is at last translated.** Its title, its Apply/Reset buttons, its close button and its "no category" message were hard-coded French strings — while the corresponding translations already existed, complete, in the six dictionaries. An English- or German-speaking user saw French. Profile-defined labels still take precedence.
- **The details side panel and the layer manager speak the chosen language.** Two side panel translation keys were missing from the six dictionaries, and three layer manager keys were missing in Spanish, Portuguese, Italian and German: those elements fell back to French whatever the configured language.
- **Four shipped profiles at last display the search label their author wrote.** `france-risques-inondation`, `france-urbanisme-btp`, `guyane-biodiversite` and `tourism` set a specific prompt ("Rechercher une station…", "Rechercher un bâtiment, chantier…", "Rechercher un nom, une parcelle…", "Rechercher un POI…") in `modules.filter.searchPlaceholder` — the key nobody read — while leaving the generic "Rechercher..." in the one actually rendered. Those labels have been moved onto the search field concerned, where they also feed its accessible name.
- **The legend panel title is translated.** Its default was the **English** string "Legend", served as such to all six languages inside an otherwise French interface. It now comes from the dictionary and follows `ui.language`. A profile that sets `modules.legend.title` still takes precedence.
- **`GeoLeaf.Storage`: a sanitiser that does not sanitise can no longer write.** When a validator rejected a value and a `sanitize` function was supplied, the sanitised result was stored **without being revalidated** — so the validator became advisory as soon as a sanitiser existed. The result is now revalidated once, and refused if it is still invalid.
- **The `min`/`max` bounds of a validation schema are enforced.** They were ignored, without a message, if the field did not also declare `type: "number"`: a schema written `{ min: 5 }` checked nothing at all.
- **JSON serialisation no longer returns `undefined` where it promises a string.** For a value JSON cannot represent (`undefined`, a function, a symbol), `JSON.stringify` _returns_ `undefined` instead of throwing — so the fallback was never taken, and the caller received `undefined` from a function declared to return a string.
- **The legend's default values are at last announced by introspection.** `modules.legend` applied three defaults (`title`, `position`, `collapsedByDefault`) that its schema did not declare: a configuration tool could not display them. The default for `title` is the **English** string "Legend" while the rest of the interface is in French — the schema now states this explicitly instead of leaving it to be discovered in use.
- **Taxonomy configuration is at last visible to introspection.** `modules.taxonomy` declared **1 key out of the ~19 it consumes**: a configuration tool querying the schema saw neither the icons, nor the per-surface rendering options, nor the taxonomies themselves. The four sub-trees (`icons`, `render`, `taxonomies`, `layers`) are now declared with their real default values.
- **The runtime/build split of `modules.pwa` is documented in the schema.** `description`, `theme_color` and `background_color` are read only when generating `manifest.json` — never at runtime — whereas `name` and `short_name` are read on both sides. Nothing said so: each key now carries the corresponding note.

### Changed — BREAKING

- **`modules.filter.searchPlaceholder` is removed.** The key was declared, typed and written by profiles, but **no code ever read it**: the filter panel has no global search field, only a text-kind `fields[]` descriptor carries a placeholder (`fields[].placeholder`), which is indeed rendered. No visible change: a map already showed the per-field placeholder.

    **What this means for you**: nothing at runtime — a JSON profile that keeps the key sees it ignored, exactly as before. In TypeScript, a configuration typed `FilterConfig` that mentions it no longer compiles; the replacement is `fields[].placeholder` on the search field concerned.

- **`modules.permalink.fields` no longer accepts `"lat"`, `"lng"` or `"zoom"`.** These three values were **inert**: the view state is written unconditionally and required when parsing (a permalink without a view restores nothing), so removing them from the list changed nothing. Rather than let the type promise a granularity the runtime does not honour, the view is declared mandatory and taken out of the enumeration — `fields` now contains only what it actually governs: `layers`, `shownLayers`, `filter`, `categories`, `tags`, `rating`, `theme`.

    **What this means for you**: nothing at runtime — a JSON profile still listing `"lat"`/`"lng"`/`"zoom"` keeps working identically, those entries are simply ignored. In TypeScript, a configuration typed `PermalinkConfig` that mentions them no longer compiles: remove them. The view is always serialised, including with `"fields": []`.

### Removed

- **`GeoLeaf.UI.PanelBuilder` documentation removed.** That page described an API absent from the code: none of the documented functions (`createPlainSection`, `renderText`, `renderTable`…) exists any more, and the `.gl-poi-panel__*` CSS classes it presented were produced by nothing. The corresponding stylesheet is deleted along with it. Integrators composing their own detail panels should use `GeoLeaf.FeatureInfo`.

### Internal

- **Stylesheets trimmed by ~24%** (`geoleaf-main.min.css`: 127 → 97 kB). Three stylesheets of the `feature-info` capability were loaded twice — one being the exact concatenation of the other two — and roughly 850 lines of rules matched no element produced by the code. No appearance change expected; the documented public classes are unchanged.
- **`maxPersistent` is at last applied.** The field was accepted and documented (`@default 2`) but `init()` never read it: the constructor value applied whatever happened, and configuring it changed nothing on screen.

### Removed — BREAKING

- **The two plugin report methods are replaced by `GeoLeaf.plugins.reportPlugins()`.** They partitioned the registry into two categories. There is only one now: every plugin is MIT and published on npmjs.

    The split was moreover wrong. Each report relied on a hard-coded list of names that **overrode** the `type` field declared by the plugin, and the two lists contradicted it in opposite directions: `storage` and `editor` each appeared in the list opposite to the one they declared. As a result, those two plugins were shown by **both** reports, and every start-up counted them twice.

    **What this means for you**: replace both calls with `GeoLeaf.plugins.reportPlugins()`. There is now a single report, without duplicates. A plugin whose `healthCheck()` fails is flagged on its line but no longer triggers a `console.warn` — one of the two old reports did, the other did not, and the second behaviour is the one kept: `connector` is legitimately not connected at boot, and warning on every page load would be a false alarm.

- **The `type` field of the `plugins.register()` manifest is removed.** It served only the two reports above, and after their merge nothing read it any more. The Plugin Contract v1 (rule PC-03) no longer requires it.

    **What this means for you**: remove `type` from your `plugins.register()` call. Leaving it has no effect — unknown fields are ignored — but it will no longer be validated or read.

### Changed

- The start-up message now simply lists the loaded plugins (`<plugins>`, or `open source` if none). The old format split them into two groups based on a hard-coded prefix list (`storage`, `addpoi`) which **omitted `cog`** and ignored the `type` field: it mislabelled the plugins it knew and missed the one it did not.

- **The legend resolves the icon of a taxonomy category through the `svgId` field alone.** It aligns with the rest of the taxonomy capability (map icons, badge pills) and with the shared resolver, which have never read anything but `svgId`. The inherited `icon` / `iconId` fields of a category entry are no longer read **by the legend** (they still were, as a fallback). No shipped profile was affected — all 9 declare `svgId`. **What this means for you**: if a custom profile set `icon` or `iconId` in its `taxonomy.json` categories for the legend, rename them to `svgId` (already the documented form).

- **`modules.cluster.clusterRadius` and `modules.cluster.disableClusteringAtZoom` at last drive clustering of GeoJSON point layers.** These two keys were exposed by the introspection schema but **never applied**: the real radius of a GeoJSON layer stayed fixed at 80 px (max-zoom 14) whatever the value configured at profile level, the key being used internally only for a strategy comparison. Precedence is now **per-layer override → `modules.cluster.*` → default**. The schema is corrected accordingly: `clusterRadius` announces its real default `80` (introspection reported `50`, which matched nothing applied) and `disableClusteringAtZoom` declares its default `14`. **What this means for you**: if you were setting `modules.cluster.clusterRadius` / `disableClusteringAtZoom` expecting them to act, they now act — check the value you want. A profile that did not define them keeps exactly the current rendering (80 / 14). The shared POI cluster radius (50 px) is unchanged and stays independent of this key.

### Added

- **`GeoLeaf.Events` at last exists at runtime.** `index.d.ts` declared `GeoLeaf.Events` and the `EVENTS_API.md` page used it in 18 examples, but **nothing mounted that casing**: only `GeoLeaf.events` (lower-case) was set on the global. As a result, `GeoLeaf.Events.on(...)` **compiled** — the typings said so — then threw a `TypeError` at runtime.

    Both forms are now mounted and strictly equivalent (`GeoLeaf.Events === GeoLeaf.events`). `Events` is the canonical casing; **`events` remains a permanent alias and is not deprecated**, exactly like `Baselayers` / `BaseLayers`.

    **What this means for you**: nothing to do. If you followed the documentation, your code now works as written; if you worked around the problem by writing `events`, it keeps working identically.

- **`GeoLeaf.Utils.wktToGeoJSON()` at last exists.** It had been announced in the changelog since v2 and documented as a member of the namespace, but **was never set at runtime**: it lived only on an object assembled by a module that became unreachable when the UMD builds were dropped (v2.0.0). Calling it threw a `TypeError`. It is now really mounted.

- **`import { Utils }` and `window.GeoLeaf.Utils` at last expose the same thing.** The ESM export carried only 12 members where the global carried 27: the same name designated two objects of different shapes depending on how it was reached, and nothing stopped them drifting further. Both surfaces are now composed in the same place and locked by a test.

    They are still **two distinct objects** — the global must stay modifiable and re-applicable by the module lifecycle — but their members are identical.

    **What this means for you**: `import { Utils }` gives access to 16 members it did not carry (`DOMSecurity`, `FetchHelper`, `ObjectUtils`, `ScaleUtils`, `TimerManager`, `createElement`…). Nothing is removed.

- **`GeoLeaf.Utils` is at last typed.** Its public interface was declared `{ [key: string]: unknown }`: no completion, every member typed `unknown` (so `Utils.debounce(fn)` required a cast), and above all **no gap between documentation and runtime was detectable at compile time**. All 28 members are now declared.

- **`IMapAdapter` exposes `getMarkerHandle(id)`.** A new **optional** method of the adapter contract: it returns a typed handle (`GeoLeafMarkerHandle` — `getLngLat()` + `on(event, cb)`) on a marker created through `createMarker()`, or `null`. It exists for the two interactions that id-based management does not cover — reading a marker's position **after the user has dragged it**, and subscribing to its own events.

    **What this means for you**: nothing to do. The method is optional, so a custom adapter that does not implement it stays compliant. If you write an adapter for an engine with a per-marker event model, you can now expose it cleanly instead of forcing the caller around the contract.

### Fixed

- **A proximity filter without a radius no longer empties the list.** A proximity search enabled with a centre but **without a radius** rejected every route (the comparison used an `undefined` radius), instead of behaving like an absent criterion. A missing radius is now treated the way a missing centre already is: the criterion does not apply, and nothing is wrongly filtered out.

- **An empty tag selection no longer filters everything out.** On route lists, enabling the tag filter **without ticking any tag** emptied the result, whereas the general filtering engine treats an empty selection as "no constraint" and lets everything through. Both paths now answer identically — an empty selection excludes nothing.

- **A title written `variant: "title"` is at last honoured in the side panel.** A detail field declares itself a title in two ways, `variant: "title"` or `style: "title"`, and the schema accepts both everywhere. The popup treated them equally; the side panel recognised only `style`. A field authored with `variant` therefore lost its required-field status there — it **disappeared** when its value was empty — as well as its category icon, while the same field displayed correctly in the popup. Both spellings are now equivalent on both surfaces. No rendering changes for existing profiles: the current authoring convention did not hit the defect.

- **Focus no longer escapes the image viewer with the keyboard.** The lightbox focus trap recognised only buttons: a viewer containing a link (photo credit, source link) let `Tab` leave the dialogue. Links, input fields, drop-down lists and text areas are now taken into account. Same correction on the share modal, which conversely included disabled elements — `Tab` could get focus stuck there on an element unable to receive it.

- **Labels no longer disappear for good after a basemap change.** When the map style is reloaded (basemap or theme change), removing a label layer can fail. On the zoom-triggered path, that error was not caught: it interrupted processing, and the layer was still considered "labels shown" — so it never rebuilt them again for the rest of the session.

- **The theme you choose at last survives a reload.** Boot re-applied the profile theme by writing it into `localStorage`, overwriting the preference it had just read from it: no chosen theme held. Precedence is now explicit — **stored user choice → profile `ui.theme` → `prefers-color-scheme`** — and boot never writes any more. Only an explicit action (the theme button, or `GeoLeaf.setTheme()`) persists.

- **The button of a layer hidden by zoom at last switches it off.** `toggleLayer()` decided from _physical_ visibility, which zoom can force to "invisible", whereas the button reflects the _logical_ state. On a layer you had enabled but which the current zoom hid, the click re-enabled it instead of switching it off.

- **Rapid basemap switching: no more stale result.** Switching from a WMTS basemap to a raster one while the WMTS request was still in flight let the stale result apply over the new basemap. The request is now cancelled and its result discarded.

- **Contrast of the basemap buttons on hover.** In light theme, the label dropped to a ratio of 1.10:1 on hover — that is, unreadable (WCAG AA requires 4.5:1). Corrected to 15.48:1. The dark theme was not affected.

- **The CSRF token degrades instead of crashing.** Its automatic refresh was unguarded: if the cryptographic source disappeared after start-up, the timer threw an error every ~55 minutes, in a queue where nothing could catch it.

### Changed

- **`style.shape` is restricted to `"circle"`.** The schema declared it as free text and the documentation announced `"square"` and `"triangle"` — **neither has ever been rendered**. Points are drawn by a MapLibre `circle` layer, which draws only circles. The key is moreover inert (no code reads it) and stays reserved. To differentiate categories, use `styleRules` or the taxonomy.

    **What this means for you**: a profile declaring `"shape": "square"` is now rejected by validation, instead of being accepted and then silently ignored.

- **Layer manager labels are translatable.** "Gestionnaire de layers" (Franglais) becomes "Gestionnaire de couches" and goes, like "Fond de carte" and "Couches GeoJSON", through overridable i18n keys.

### Removed

- **`GeoLeaf.ensureMap()`, `GeoLeaf.requireMap()`, `GeoLeaf.hasMap()` and `GeoLeaf.Utils.MapHelpers` are removed.** They were declared in no typings, documented nowhere, and had **no caller** in the whole monorepo (plugins, demos, e2e, profiles).

    They were above all **wrong**: their duck-typing required `setView`, a **Leaflet** method that does not exist in the MapLibre API. `GeoLeaf.ensureMap(myMapLibreMap)` therefore returned `null`. They did not validate "is this a map?" but "is this the GeoLeaf adapter?", without saying so.

    **The resolver to use is `GeoLeaf.Utils.ensureMap()`** — the documented one, exported in ESM and actually called. It has taken over the validation this pair carried, **minus the Leaflet requirement**.

- **Three documentation pages described APIs that did not exist.** They are corrected or removed. None was callable: copy-pasting their examples threw a `TypeError`.
    - `GeoLeaf.Helpers.createElement()` — **removed in v3** (no caller, and its options shape silently diverged from the canonical factory: it read `styles` where the other reads `style`, and made `innerHTML` win over `textContent`). The documentation still presented it. **Migration: `GeoLeaf.Utils.createElement(tag, props, ...children)`**, renaming `styles` → `style`.
    - `GeoLeaf.Utils.escapeHtml()` — **was never mounted at runtime** (same cause as `wktToGeoJSON` above). **Use `GeoLeaf.Security.escapeHtml()`**, which is mounted, tested and documented.
    - The `AbstractRenderer` page described a class **and a source file** deleted during the purge of Leaflet-era code. Page removed.

### Changed

- **`GeoLeaf.Utils.ensureMap()` now validates its argument.** It previously returned **as-is** any non-empty argument: `ensureMap("foo")` was `"foo"`, although its documentation promises "the MapLibre GL map instance" and the example goes on with `map.fitBounds(...)`. The failure therefore only appeared at the first method call, far from the cause.

    An argument that is not a map now gives `null`, like an absent map. The duck-typing covers `getCenter` / `getBounds` / `on` / `off` — present both on a GeoLeaf adapter and on a raw `maplibregl.Map`.

    **What this means for you**: nothing if you already tested the return value (`if (map) …`, the documented form). If you were routing something other than a map through this function, pass it directly.

- **Prototype pollution protection — single source.** The `__proto__` / `constructor` / `prototype` guards were copied into **four modules**, in four diverging forms, three of them silent. They are now all backed by a single canonical blocklist. Three writes reachable from the `modules` block of a profile (`mergeModulesBag`, `mergeModuleBags`, the `Files.modules` loader) were **not** guarded and now are; a module id equal to `__proto__` in a profile can no longer reparent the configuration bag. **No API change** — legitimate identifiers are unaffected.

### Fixed

- **`GeoLeaf.Filters.filterRouteList()` — the proximity radius was sometimes kilometres, sometimes metres.** The function resolved its distance through `GeoLeaf.Utils.getDistance ?? haversine`. Both satisfy the **same signature** `(lat1, lng1, lat2, lng2) => number`, but the first returns **kilometres** and the second **metres**: the radius was therefore interpreted with a factor of 1000 **depending on whether `GeoLeaf.Utils` had been loaded**. In a full bundle the kilometre branch won; the test suite, however, never set `GeoLeaf.Utils`, so it had always validated the metre branch — hence a defect that stayed invisible.

    **`proximity.radius` is now in metres, unconditionally**, consistent with the filter engine predicate and with the `radiusKm * 1000` conversion already done by the panel and the permalink serialiser. The unit is now **documented** in the typings (`FilterStateInput.proximity`), which it was nowhere.

    **What this means for you**: if you called `filterRouteList()` with an active proximity and compensated for the kilometre behaviour, divide your radius by 1000. The category, sub-category, tag, rating and search filters are unchanged, and the built-in panel's proximity filtering was not affected (it already went through the engine, correct all along).

- **Public typings — `GeoLeaf.Errors` described signatures that were not those of the code.** Six discrepancies, all corrected in `index.d.ts` without touching the runtime:
    - `createError()` was declared `(message, code?, context?)` whereas its **first argument is the error class**: `createError(Errors.ValidationError, "message")`. TypeScript code written from the typings passed a message where the runtime expects a constructor.
    - `safeErrorHandler()` was declared `(error, handler)` — the runtime expects **`(handler, error)`**.
    - `GeoLeafError.timestamp` was typed `number`; it is an **ISO-8601 string**.
    - The constructor was declared `(message, code?, context?)`; it is `(message, context?)` — a three-argument call compiled and filed the code into the context.
    - `code` was declared required although the base class never assigns it.
    - `normalizeError()` omitted its second parameter `defaultMessage`.

- **Public typings — `GeoLeaf.Helpers` declared four methods that do not exist.** `debounce`, `throttle`, `fetchWithTimeout` and `batchDomOperations` appeared in `HelpersAPI` but have **never** been present on the runtime object: calling them compiled and then threw `TypeError`. Same defect as `_UIComponents.clearElement()` / `createEmptyMessage()`, fixed in v3.0.0. Declarations removed.

    **Migration**: `debounce` and `throttle` do exist — on **`GeoLeaf.Utils`**, not on `Helpers`. `fetchWithTimeout` has no equivalent: use `Helpers.createAbortController(timeout)` with `fetch`. Nor does `batchDomOperations`: `Helpers.createFragment()` covers the case.

    Conversely, six **genuinely real** methods were missing from the typings and are now declared: `applyCssText`, `lazyLoadImage`, `lazyExecute`, `addEventListener`, `addEventListeners`, `delegateEvent`. No runtime change: `GeoLeaf.Helpers` exposes the same 23 members as before.

- **`GeoLeaf.Core.setTheme()` / `getTheme()` were out of sync with the theme engine.** Both methods kept their **own internal state**, never updated by the canonical engine (`GeoLeaf.UI`) — the one driven by the theme button, by `GeoLeaf.setTheme()` and by the boot sequence. Observable consequences:
    - `Core.getTheme()` returned `"light"` on a dark-themed page **from the very first frame**, and stayed wrong after any change made outside `Core.setTheme()`.
    - `Core.setTheme()` wrote only the `document.body` class: no `localStorage` persistence, no class on the `#geoleaf-map` container (wrong theme in full screen), no `aria-pressed` update on the theme button (**an accessibility defect**), no `geoleaf:ui-theme-changed` emission.

    Both methods now **delegate to the canonical engine** when `GeoLeaf.UI` is present, and fall back to the `body` class otherwise. `GeoLeaf.Core.setTheme()`, `GeoLeaf.setTheme()` and `GeoLeaf.UI.applyTheme()` are therefore **really interchangeable** — which the documentation already claimed without it being true.

    **No signature or surface change.** The only behaviour modified is the one that was wrong: `getTheme()` now returns the theme actually applied. The warning message for an invalid value becomes `[GeoLeaf.Core] setTheme() ignored an invalid theme: {value}`.

    The chosen theme still does not survive a reload, for a distinct and pre-existing reason: the boot sequence re-applies the initialisation theme, overwriting the stored value. `setTheme()` now does write `localStorage`, but boot comes after it. This point is tracked separately and is not changed by this version.

- **`GeoLeaf.Storage.OfflineDetector` — three defects.** (1) The abort timer of the connectivity ping was cancelled only on the nominal path: each failed ping left a 5 s timer alive, accumulating for as long as the network stayed down. (2) The initial state was read from `navigator.onLine` **at module import**, which threw in any environment without `navigator` (SSR, Node test without jsdom); the read now happens in `init()`, under a guard. (3) `init()` is now **idempotent**: a second call tears down the previous one instead of stacking a second set of `window` listeners.

### Removed

- **BREAKING — `GeoLeaf.Bus` and `GeoLeaf.Utils.createEventBus()` removed.** An in-memory pub/sub, mounted at boot and **never read**: no read in the library, the profiles, the integration tests or the plugins, and it was declared neither in `index.d.ts` nor in the ambient typings. It moreover shared the file name of the **real** core event bus, which produced two mistaken diagnoses in review.

    **Migration.** The real event system is unchanged and remains the only supported route: `GeoLeaf.Events.on(name, handler)` / `.off()` / `.once()` for listening (26 events documented in `EVENTS_API.md`). If you needed a generic application bus, the browser's `EventTarget` covers the case in three lines — this module added nothing beyond it.

- **BREAKING — `GeoLeaf.DOMSecurity.createElement()` removed.** Despite its namespace, this function sanitised nothing: it did not call `setSafeHTML`, did not handle `innerHTML`, and wrote unknown attributes through `element[key] = value` **without any guard**. Its name promised a protection it did not provide — all the more serious a trap since the plugin contract explicitly directs authors to `GeoLeaf.DOMSecurity.*` for sensitive DOM operations. It had no caller.

    **Migration.** Use `GeoLeaf.Utils.createElement(tag, props, ...children)`: it guards property writes and routes `innerHTML` through `DOMSecurity.setSafeHTML()`. The rest of `GeoLeaf.DOMSecurity` (`setSafeHTML`, `setTextContent`, `clearElement`, `clearElementFast`, `createSVGIcon`, `getIcon`, `SVG_ICONS`) is **unchanged** and remains the recommended route.

- **BREAKING — `GeoLeaf.Helpers.createElement()` removed.** No caller, and its options shape silently diverged from the canonical factory: it read `styles` where the other reads `style`, and made `innerHTML` win over `textContent` (the reverse precedence). Since both interfaces carried an index signature, no type check would have flagged a substitution.

    **Migration.** `GeoLeaf.Utils.createElement()` — take care to rename `styles` to `style` if you passed a style object. The rest of `GeoLeaf.Helpers` is unchanged.

### Security

- **Hardening — `data:` URLs are now validated against the same allow-list everywhere.** `GeoLeaf.Validators.validateUrl()` tested the `image/` **prefix**, accepting any sub-type (`data:image/bmp`, `data:image/x-anything-at-all`), where `GeoLeaf.Security.validateUrl()` applied an **exact** allow-list of six types (`png`, `jpeg`, `jpg`, `gif`, `svg+xml`, `webp`). The same URL therefore received opposite verdicts depending on the entry point. Both functions now share the allow-list **and** the same MIME type parser.

    **Observable effect.** `GeoLeaf.Validators.validateUrl("data:image/bmp;base64,…")` now returns `{ valid: false }` instead of `{ valid: true }`. The six allowed types are unchanged. Signatures, return shapes and error messages do not change.

    Fixed along the way: MIME type extraction returned `image/png;base64` instead of `image/png` (invisible against a prefix test, blocking against an exact allow-list).

### Fixed

- **`GeoLeaf.Validators.validateUrl()` returned an invented domain for relative URLs.** The function resolved against a hard-coded base (`http://dummy.com`), so `validateUrl("/api/data.json")` returned `{ valid: true, url: "http://dummy.com/api/data.json" }`. It now resolves against the current origin, like `GeoLeaf.Security.validateUrl()`.

- **Public typings — the `ValidatorsAPI` interface was unusable.** `index.d.ts` declared **all eight** methods (`validateUrl`, `validateCoordinates`, `validateEmail`, `validatePhone`, `validateZoom`, `validateRequiredFields`, `validateGeoJSON`, `validateColor`) with a `void` return type, while all of them return a `{ valid, error }` object. Any TypeScript code writing `if (GeoLeaf.Validators.validateUrl(u).valid)` failed to compile. The declared signatures now match the implementations, options included (`ValidatorOptions`, `ValidateUrlOptions`, `ValidateZoomOptions`, `ValidationOutcome` are exported).

- **BREAKING — `GeoLeaf._UIDomUtils` removed from the namespace.** This internal module (`_` prefix) exposed only two members, both **with no caller** in the library, the profiles or the integration tests — but both **documented with examples** in `GeoLeaf_UI_Components_README.md`, published on npm. It is that page, not the code, that made it a contract: the removal is therefore treated as a _breaking change_, just as `attachAccordionBehavior()` was in its time.

    **Migration.**
    - `GeoLeaf._UIDomUtils.resolveField(obj, path)` was only an **alias** of the canonical internal helper; it never had a public equivalent. An integrator using it to read a nested property can replace it with a dependency-free line:
      `const at = (o, p) => p.split(".").reduce((v, k) => (v == null ? undefined : v[k]), o);`
    - `GeoLeaf._UIDomUtils.getActiveProfileConfig()` already delegated to `GeoLeaf.Config.getActiveProfile()` — **call that one directly**, it is public and unchanged.

    `GeoLeaf.UI._getActiveProfileConfig()`, the legacy facade wrapping the second, is removed in the same move (same absence of caller, same migration path).

- **Documentation corrected — `GeoLeaf._UIComponents.clearElement()` and `createEmptyMessage()` never existed.** Both were described with a copy-pasteable example in `GeoLeaf_UI_Components_README.md` while neither is implemented: calling them threw a `TypeError`. Sections removed. (`GeoLeaf.Utils.DOMSecurity.clearElement()` does exist and is quite real — but that is another namespace.)

- **BREAKING — `GeoLeaf.LayerManager`: removal of `updateSections()`, `addSection()`, `toggleCollapse()` and `isCollapsed()`.** These four methods were documented but **absent from the typings** (`index.d.ts` never declared anything but `init()` and `refresh()`), and none had a caller — not in the library, not in the integration tests, not in the profiles. `toggleCollapse()` was moreover **broken after a `Core.destroy()`**: it dereferenced `_container`, reset to `null` on teardown.

    **Migration.** Collapsing the panel is still driven by its header button (no action required). Sections are declared in the JSON profile (`layerManagerConfig.sections`) — that is the nominal path, and it was already the only one used. Adding a section dynamically has no programmatic replacement: if you had a real use for it, open an issue and the method will be reintroduced **with typings and end-to-end coverage**.

    `GeoLeaf.LayerManager.init()` and `refresh()` are unchanged.

- **`GeoLeaf._LayerManagerShared` removed from the namespace.** An internal key (`_` prefix, outside the documented public API) exposing a state object **with no reader**: the layer manager's real state lives in the module itself. Its `reset()` therefore cleaned nothing, and the panel survived a `destroy → recreate` cycle. Fixed: teardown now acts on the real state.

### Fixed

- **The layer manager no longer survives a `Core.destroy()` → `Core.init()` cycle.** The map, the control and the accumulated sections persisted from one instance to the next, and a pending deferred refresh could fire on a detached DOM.

### Security

- **Feature URL validation now applies a protocol allow-list.** The `link`, `photo` and `url` properties of a GeoJSON feature were checked by a plain `new URL()` in a `try/catch` — and `new URL("javascript:alert(1)")` **succeeds**. As a result, a value using `javascript:`, `vbscript:`, `data:text/html` or `file://` was considered valid and **raised no warning**. It was the library's only URL check without an allow-list; it now delegates to the canonical security validator (`http:`, `https:`, `data:` images).

    **Exact scope**: this is a **validation warning**, not an injection flaw. Those values did not reach the DOM through this path — rendering (`renderLink` / `renderImage`) already validated the URL **at the sink** and displayed nothing for a disallowed protocol. The defect is that feature validation **kept quiet** about a malicious profile instead of reporting it.

    **What this means for you**: new console warnings if your data contains these protocols. Relative paths (`/img/a.png`, `./a.png`, `../a.png`), protocol-relative URLs (`//host/a.png`), `data:` images and contact schemes (`mailto:`, `tel:`) are still accepted identically. Three cases now warn where they passed before: `ftp://`, `blob:` and `data:image/*` outside the MIME allow-list. All stay at `warning` severity — **no feature is invalidated**, nothing renders differently.

- **Prototype pollution hardening of the configuration write path.** `Config.Storage.setValueByPath()` now refuses any path segment named `__proto__`, `constructor` or `prototype` — **including the last segment** (a single-segment path bypassed the guard). The same check is applied to `GeoLeaf.Utils.setNestedValue()`, which had none. The other config writers (`set`, `merge`, `deepMerge`) were already protected.

    **Concrete impact**: a profile `mapping.json` whose `mapping` key targeted a prototype could graft an **inherited** property onto every normalised POI, which then propagated to feature properties, popups and table columns. **Global pollution of `Object.prototype` was not reachable** — the scope was limited to the POI objects being built. No shipped profile was affected.

    **Not breaking** for legitimate configurations: only paths targeting a prototype are refused, and the write becomes a no-op with a warning. If you used `GeoLeaf.Utils.setNestedValue()` with such paths, the call no longer modifies the object.

    Security documentation (`docs/SECURITY.md`, `docs/security/SECURITY_CONTRACT.md`) rewritten and checked against the code: it attributed several vectors to a non-existent function.

### Fixed

- **Two French `aria-label` values contained leftover Franglais** ("Afficher / hide la layer" and "Afficher/hide les étiquettes"). Corrected to idiomatic French ("Afficher / masquer la couche" and "Afficher/masquer les étiquettes"). Only the default French dictionary was affected — the five other locales were already correct, and both the i18n keys (`aria.layer.toggle`, `aria.labels.toggle`) and the `getLabel()` API are unchanged.

### Fixed

- **The AddPOI form showed NO category or sub-category field — on every profile.** The plugin looked for the taxonomy in a `taxonomy` key at the root of the active profile, which the profile loader has never produced: the read therefore always returned "nothing", the form builder concluded "this profile has no taxonomy" and added neither the category list nor the sub-category one. Silently: no error, no warning. The taxonomy is bound **to the layer** (`modules.taxonomy.layers.<id>.use`): the form now resolves it from the layer on which the POI is created or edited, and reloads it when you change layer in the selector.
- **A profile's icon sprite was NEVER cached for offline use — on every profile.** The resource enumerator looked for `spriteUrl` at the root of the profile, where it lived **before** the taxonomy v3 rework; since then it is declared in the capability's configuration file (`config/plugins/taxonomy.json`). The config file was downloaded — but not the SVG it points to, so icons were missing once offline. Resolution now goes through the `Files` manifest, as it does for layers, and the URL is requested **exactly** as the engine requests it online (a rewritten URL would have been stored under a key that is never looked up). A disabled `taxonomy` capability still downloads nothing.
- **A style without an `id` made its layer fail to load — the layer never appeared.** The schema stopped requiring `id` (the file name serves instead, the case for roughly 20% of style files), but the runtime validator still required it: the style was rejected, the loader threw, and the layer was never created. No message pointed at the real cause. **15 styles across 3 demonstration profiles** were in that state. The validator is aligned with the schema, and the loader now derives the `id` from the file name — the derivation the schema documented without anyone implementing it. An explicitly declared `id` still wins, and its format is still validated.
- **A `map.center` written `[lng, lat]` passed without a word.** `center` is `[lat, lng]`, like `bounds`. Three profiles had it inverted (`[-53, 4]` placed French Guiana in the Southern Ocean), with no visible effect as long as they also declared `bounds` — which the loader prefers. Corrected, and the profile loader now warns when a centre falls **outside its own bounds but falls inside once swapped**, or when its latitude leaves `[-90; 90]`. A simple range check was not enough: `-53` is a perfectly valid latitude.
- **A layer declaring a zoom threshold in `zoomConfig.minZoom`/`maxZoom` was invisible at ALL zoom levels.** The field was called `minZoom`/`maxZoom` but the engine read its content as a **scale denominator** (the `X` in `1:X`): a `minZoom: 6` was therefore understood as "scale 1:6", that is a zoom of about 27 — out of reach (MapLibre caps at 24). The layer never appeared; ticked manually in the layer manager, it appeared but then respected no threshold at all. **18 layers across 3 demonstration profiles** were affected. The field is renamed **`scaleConfig.minScale`/`maxScale`**, whose name states the unit, and the validator now rejects any value `<= 24` as well as the old `zoomConfig` block (see Breaking Changes below). _A profile whose thresholds were already denominators was not affected and keeps its values as they are._
- **`import { Config } from "@geoleaf/core"` shipped a `Config` WITHOUT `.get()`, `.set()`, `.getAll()`, `.loadUrl()` or `.getSection()`.** The `dist/esm/` build — the artefact `exports["."]` resolves, therefore **what every bundler consumer (Vite, webpack, Rollup) receives** — pruned the three modules that put these methods on the `Config` singleton. **The CDN bundle (`dist/geoleaf.esm.js`, `<script type="module">`, unpkg/jsdelivr) was never affected**: if you use it, there is nothing to do. If you import `@geoleaf/core` from a bundler, **update**: this is a fix, not an API change.
- **`package.json#sideEffects` protected nothing.** All its entries targeted `src/**/*.ts` — a directory `files` does not publish. For your bundler, **the whole package was declared side-effect free**, which allowed it to drop the modules that populate `window.GeoLeaf.*`. Rewritten against the published paths, and now **derived from the code** and checked at every build.

### Added

- **`GeoLeaf.Taxonomy.getLayerCategories(layerId): Record<string, TaxonomyCategory>`** — the categories bound to **one layer**, resolving `modules.taxonomy.layers.<id>.use` for you. Returns `{}` if the layer has no binding, if the binding names an unknown taxonomy, or if the capability is disabled (`enabled: false`).
    - Prefer it to `getCategories(ref)` **as soon as you start from a layer**: `getCategories` expects the **name** of a taxonomy, which only the `layers` table knows. Reading it yourself amounts to reimplementing binding resolution — which cost the AddPOI form its category lists, empty on every profile without a single message (fixed in this version, see _Fixed_).

- **`GeoLeaf.PWA.isInstallable(): boolean`** — to display **your own** install button instead of the built-in banner. It follows the same routing as the banner: on **iOS Safari**, `true` if the app runs on iOS without already being installed (iOS never emits `beforeinstallprompt`, it is the only available signal); on **Android/Chrome/Edge**, `true` once the browser has offered a deferred install prompt.
    - On Android, the answer means **"a prompt is available"**, not "this browser could install the app": the deferred prompt is only captured if `installPrompt.enabled` is `true`. Banner disabled ⇒ `false` even on an installable Chrome. iOS is not concerned.
    - _Note: the internal specification announced this method (as well as `prompt()`, `dismiss()` and `getInstallState()`) since v2.1.0, while none was exposed. Only `isInstallable()` had an implementation; it is now wired, the other three never existed and are removed from the internal documentation._

- **Stable `exports` subpaths**, to compose your own entry point and ship only what you list:

    | subpath                                      | contents                                                                 |
    | -------------------------------------------- | ------------------------------------------------------------------------ |
    | `@geoleaf/core/kernel`                       | the kernel facades (`Core`, `Config`, `UI`, `LayerManager`, `Events`, …) |
    | `@geoleaf/core/globals`                      | side effect: populates `window.GeoLeaf.*` **and** pulls the kernel sheet |
    | `@geoleaf/core/helpers`                      | side effect: wires `GeoLeaf._app`                                        |
    | `@geoleaf/core/boot`                         | `installBoot(manifest)`                                                  |
    | `@geoleaf/core/capabilities/<id>/install.js` | the installer of one capability (`LEGEND_INSTALLER`, …)                  |
    | `@geoleaf/core/facades/<name>.js`            | `Legend`, `Permalink`, `Share`                                           |
    | `@geoleaf/core/presets/manifest.full.js`     | the manifest of the 18 shipped capabilities                              |

    All typed. See **COOKBOOK.md, Recipe 8**.

- **The CSS follows the code.** Each capability imports its stylesheet from its `install.ts`: the CSS is a node of the module graph and **tree-shakes with the capability**. An entry point without `filter` ships neither its JS nor the CSS of its proximity bar (measured: **−19% CSS** on the 9-capability example).
- **Explicit cascade — `@layer gl.reset, gl.tokens, gl.kernel, gl.capabilities, gl.overrides`.** The order no longer depends on how your bundler concatenates. **`gl.overrides` is reserved for you**: a rule you place there wins without `!important` and without a specificity war.

### Changed

- **`GeoLeaf.registry.getAll()` and introspection list 6 kernel modules instead of 8** — `security` and `api` no longer appear. **Nothing is removed from the public API**: `GeoLeaf.Security`, `GeoLeaf.CSRFToken`, `GeoLeaf.DOMSecurity`, `GeoLeaf.API.*` and the other facades are unchanged, and are even available **earlier** (see below). Those two entries were only lifecycle wrappers around subsystems that have neither a map nor a configuration to wait for: their `init()`/`destroy()` were empty. You are only affected if you **enumerate** the registry's modules (diagnostics, tooling) — not if you call their facades.
- **The kernel facades are set at bundle import time, before `GeoLeaf.boot()`.** The surface available from import goes from 64 to 88 keys: `GeoLeaf.GeoJSON`, `GeoLeaf.ThemeCache`, the `_LayerManager*` / `_UI*` / `_Theme*` helpers, `_OfflineDetector`, `_StyleUtils`… **No key has disappeared.** Concretely, a plugin or script loaded before `boot()` can again call `GeoLeaf.I18n.registerDict()`, `GeoLeaf.notify()` or `GeoLeaf.Utils.*` at its own top level without the call being silently lost. This restores a behaviour that an internal rework (v2.x) had removed without documenting it — and whose loss was **mute**: the plugin still mounted, only its labels disappeared.
- **Switching raster basemap no longer recreates the source when only the tiles change.** The old switch destroyed the source and the layer to rebuild them identically; it now mutates the URLs in place (`setTiles`), which avoids flickering. The previous behaviour is still used as soon as anything else changes (tile size, attribution, zoom bounds): those properties are frozen at source creation and a mutation would silently lose them.
- **The coordinate display is written at most once per frame.** The cursor emits far more events than the screen displays frames: intermediate writes were invisible by construction. The displayed position remains the last known one — the reading does not freeze on a stale position.

### Added

- **A warning when a layer displays many points without clustering** (beyond 1000). A heavy profile degraded the browser without the slightest signal. The message names the layer, its number of points and the option to enable. It is **a warning only**: rendering is not modified, clustering is not forced — the decision is yours.

### Changed

- **A layer's scale window is now carried by the engine, and it is the law.** `scaleConfig.minScale`/`maxScale` are converted into MapLibre `minzoom`/`maxzoom` and set on every sub-layer: the layer appears and disappears **during** the zoom, instead of waiting for the end of the gesture. Two visible consequences:
    - **Ticking a layer outside its scale range no longer displays it.** Previously, a click in the layer manager overrode the threshold and the layer stayed visible at every zoom. That workaround is what hid the `zoomConfig` bug fixed above for three months. The behaviour is now that of a GIS: a layer has a range, and the range wins.
    - **Clustered** layers at last respect their range: cluster bubbles were the only sub-layers not receiving the bounds, and kept displaying outside the window.
    - Since the conversion depends on latitude (the same 1:X does not fall at the same zoom in French Guiana and in Norway), the bounds are recomputed when the map moves far enough in latitude. Zooming triggers no recomputation.

- **BREAKING — the "compose your own entry point" recipe has changed paths.** The ones the COOKBOOK displayed (`@geoleaf/core/src/…`) **never worked**: `src/` is not published. Use the subpaths in the table above.
- **BREAKING — `GeoLeaf._loadModule()` and `GeoLeaf._loadAllSecondaryModules()` are REMOVED, and nothing replaces them.** The whole lazy-loading machinery disappears (`src/lazy/`, the dispatcher, `_app._ensureModule`). **Migration: delete the call.** What these functions went to fetch is already in the bundle by the time your script runs — they answered a **build** question at runtime.
- **`@geoleaf/core/style.css` (→ `dist/geoleaf-main.min.css`): path, name and content unchanged.** The file is now produced by Rollup instead of `postcss-cli`, but it still contains the kernel **and** the 18 capabilities. **Nothing to change if you load it through `<link>`.**
    - **They no longer kept their promise anyway.** Every in-core capability anchors itself through its `install.ts` since v3: its code is in the eager closure. The chunks still served were therefore **re-export shells over code already present** — Rollup emitted them **empty** (`Generated empty chunks`), and the browser downloaded them all the same on every page load. Boot made an asynchronous round trip for nothing.
    - **The module name table in `COOKBOOK.md` was already wrong 7 times out of 9** (`poi`, `poiCore`, `poiExtras`, `legend`, `labels`, `themes`, `search` no longer existed): a call with any of those names already fell into a `console.warn("Unknown module")`.
    - **If what you wanted was a SMALLER bundle** (rather than a deferred one), that is now a build choice, and it is supported: compose your own entry point from the capability installers you need — the rest is **tree-shaken**, not deferred: **absent**. Full, tested recipe: `examples/minimal/entry.ts` (9 capabilities out of 18, **−15%** boot payload, measured at every build). See `COOKBOOK.md` — _Recipe 8: Shipping less than the whole library_.
    - A configuration flag (`modules.<id>.enabled`) **disables** a capability; it cannot remove its code from the file the browser has downloaded. Only the build choice can.
- **BREAKING — `taxonomy` v3: the capability now owns the POINT SYMBOL, and nothing else.** It owns the **icon**, its **colour**, the **badge disc** (fill / border) and the **colour of the category / sub-category pill badges** on the feature-info surfaces. The **geometry colour** (polygon fill, polyline stroke, **and business colour of points**) as well as the **point size** go back to each layer's `styleRules`.
    - **What disappears from the configuration**: `categories.<val>.colorFill`, `.colorStroke`, `.color`, `.colorRoute`. These keys were documented as driving `fill-color` / `line-color` per category — **they painted nothing**: the module that read them was never registered (its gate read a profile key loaded _after_ the gate was evaluated). **Migration**: express geometry colour in the layer's `styleRules` (`when.field` accepts any attribute, including `properties.categoryId`).
    - **`modules.taxonomy.enabled` becomes OPT-OUT** (default `true`) **and really gates everything**: `false` switches off map icons, the badge disc, the pills, legend icons and per-category filter options. Until now the key was opt-in **and disabled nothing** — setting it to `false` had no observable effect. A profile relying on that non-effect must now remove the key.
    - **Composition rule**: taxonomy **replaces the default value** of the point paint; the layer's `styleRules` keep priority. Cascade: `styleRules > sub-category > category > layer default`.
- **BREAKING — removal of `GeoLeaf.Helpers.StyleResolver`, `GeoLeaf.Helpers.getColorsFromLayerStyle()` and `GeoLeaf.Helpers.resolvePoiColors()`.** These three helpers resolved a POI colour from a layer's `styleRules`, but **hard-coded** the column names `properties.categoryId` / `properties.subCategoryId` and had **no caller** in the core. `styleRules` resolution is handled by the adapter's style converter, which accepts any field. No replacement API — these functions had no documented use.
- **BREAKING — removal of `GeoLeaf.UI.hasActiveFilters()`, `GeoLeaf.UI.getActiveFilters()` and `GeoLeaf.UI.resetAllFilters()`.** These three methods **already answered nothing useful**: they read an internal state (`_UIFilterStateManager`) whose only writer was conditioned on a profile key, `filters` at the root, that **no profile has ever declared** — not even the reference profile. In practice `hasActiveFilters()` therefore always returned `false`, `getActiveFilters()` always `[]`, and `resetAllFilters()` reset nothing. It is the last remnant of the pre-capability filter UI.
    - **Migration**: use the `filter` capability, which reads the real panel — `GeoLeaf.Filter.hasActiveFilters()`, `GeoLeaf.Filter.getActiveFilter()`, `GeoLeaf.Filter.reset()`. If your code called the `GeoLeaf.UI.*` versions, it already received a constant answer: the replacement fixes a behaviour, it does not reproduce it.
    - The corresponding configuration schema (`profile.filters`) no longer exists either: filters are declared under `modules.filter` (a profile's `config/plugins/filter.json` file).

### Added

- **Point symbol — `iconColor` + `marker`** _(non-breaking, opt-in)_: a category (or sub-category) now accepts **`iconColor`** (glyph tint; absent ⇒ white, the historical rendering) and **`marker`** — either `{ fill, stroke, strokeWidth }` for a disc under the icon, or `false` for a **bare icon** (no fill, no border). Absent ⇒ taxonomy overrides nothing and the layer style keeps control. **No radius**: point size belongs to the layer (the same category serves layers with different radii). Tinted icons are rasterised and registered as distinct MapLibre images — a profile that declares no colour keeps **byte-identical** symbol identifiers.
- **`modules.taxonomy.render.<surface>.colorBadges`** _(non-breaking, opt-in, default `false`)_: colours the category / sub-category pill badges of the surface (`popup` / `tooltip` / `sidepanel`) with the colours of the category `marker` — the pill and the symbol on the map read as one and the same object. New facade method **`GeoLeaf.Taxonomy.resolveBadgeStyle(layerId, feature, surface, field)`** (taxonomy decides, feature-info places the DOM).
- **`modules.taxonomy.icons.iconSize`** _(non-breaking, default `0.5`)_: MapLibre `icon-size` of the symbol sub-layer. The default is exactly the value hard-coded until now.
- **`GeoLeaf.Taxonomy.getIconVariants()` and `.resolveMarkerPaint(layerId, paint)`** _(non-breaking)_: consumed by the MapLibre adapter to register tinted icons and to compose the disc paint, respectively.

### Fixed

- **The pill badges were unreadable.** An unscoped CSS rule in the side panel stylesheet overrode the popup one and imposed near-white text **with no background at all**, on both surfaces. The coloured variants existed in the stylesheet but were **never emitted**, and their two colour sets were **swapped**. Pills now have a background, a verified contrast, and the `gl-poi-badge--category` / `--subcategory` classes.
- **The offline synchronisation badge disappeared when the theme changed.** The restyling path rebuilt the point paint without reapplying the synchronisation decoration. It is now reapplied, as it is at layer creation.
- **Sprite icons defined by alias (`<use href="#…">`)**: they showed in popups but stayed **invisible on the map** (the rasteriser did not follow the reference). The alias is now resolved.

- **`GeoLeaf.Taxonomy.getIcons()` + `modules.taxonomy.icons.showOnMap` key** _(non-breaking)_: the `GeoLeaf.Taxonomy` facade now exposes `getIcons()` (returns the `modules.taxonomy.icons` block — `spriteUrl` / `symbolPrefix` / `defaultIcon` / `showOnMap` — or `null`), the **single source** of the icon configuration read by the POI sprite injector and the legend (in-core successor of the former `GeoLeaf.Config.getIconsConfig()`, removed — see §Removed). New optional key **`modules.taxonomy.icons.showOnMap`** (boolean, default "on" when absent): the gate for displaying category icons in the legend (parity with the former legacy gate).
- **Category icon next to the title in popups / tooltips / side panels — `modules.taxonomy.render`** _(non-breaking, opt-in)_: new configuration block `modules.taxonomy.render.{popup,tooltip,sidepanel}.{showIconCategory,showIconSubcategory}` (6 boolean flags, defaults `false`) displaying the **POI icon next to the title** of the info surfaces (behaviour restored after the POI dissolution), symmetrically with `showIconsOnMap` (icons on the map). The icon appears when the taxonomy is enabled, the layer is bound (`modules.taxonomy.layers.<id>.use`), a flag of the surface is `true`, and an icon resolves — priority **sub-category → category → default icon**. New facade methods **`GeoLeaf.Taxonomy.resolveTitleIcon(layerId, feature, surface)`** and **`GeoLeaf.Taxonomy.ensureSprite()`** (the `taxonomy` capability resolves, the `feature-info` capability injects the sprite's `<use>` glyph, CSP-safe). Behaviour is **byte-identical** as long as no profile enables a flag.

- **Clustering — in-core capability `GeoLeaf.Cluster` + `modules.cluster`** _(internal reclassification, additive facade)_: point clustering (POI + GeoJSON point layers, native MapLibre `cluster:true`) is now a **declared built-in capability** (`cluster`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("cluster")`, active by default (**opt-out** through `modules.cluster.enabled: false`). New read-only facade **`GeoLeaf.Cluster`** (`isEnabled()`, `getConfig()`). Clustering is native end to end (no external `supercluster` dependency); rendering and behaviour are **unchanged**.

- **Geometry interaction events** _(non-breaking)_: two new DOM events **`geoleaf:feature:click`** and **`geoleaf:feature:hover`** (`{ layerId, featureId, properties, lngLat, point, zIndex }`) emitted by interactive GeoJSON and vector-tile layers on click or hover. These events replace the internal popup/tooltip binders and let an external capability (for example `@geoleaf-plugins/feature-info`) react to geometry interactions without coupling to the core. POI behaviour (cursor, popup, side panel) is **unchanged**; POI keeps emitting `geoleaf:poi:click` on its own channel.

- **Per-layer styling plumbing (for external capabilities)** _(non-breaking)_: new DOM event **`geoleaf:layer:added`** (`{ layerId, sourceId, geometryTypes }`), emitted once per layer as soon as its MapLibre sub-layers are created (GeoJSON layers **and** POI cluster groups). The MapLibre layer registry now exposes the **real geometry type** of a layer: `geometryTypes` field plus a `getGeometryTypes(layerId)` accessor — distinct from the sub-layers created (a polygon also creates a `line` sub-layer for its outline). These additions let an external capability apply per-layer styling without polling. First consumer: the MIT plugin **`@geoleaf-plugins/taxonomy`** — **geometry-agnostic** per-category styling (POI icon, polygon fill, polyline stroke) driven by a declarative `value → style` mapping (named reusable taxonomies, explicit `categoryField`). The core POI/GeoJSON rendering engine is **unchanged** (the legacy POI taxonomy stays in place; its migration is planned with the POI dissolution).

- **i18n seam `GeoLeaf.I18n.t(key, fallback?)`** _(non-breaking)_: the `GeoLeaf.I18n` namespace now exposes `t(key, fallback?)` in addition to `registerDict` / `getLabel`. It resolves `key` through the registered dictionaries (core + plugins) and falls back to `fallback` (or the key) when unresolved. This seam — promised by the field-renderer contract but never mounted — lets capabilities (feature-info) and plugins translate their labels (aria-labels…); output is **byte-identical** to the fallback when no dictionary provides the key.

- **Generic attribute filter — in-core capability `GeoLeaf.Filter` + `modules.filter`** _(rework)_: the filter panel becomes a generic **built-in capability**, **geometry-agnostic** (point/line/polygon) and multi-source, driven by a declarative field descriptor (`modules.filter.fields[]`, 6 kinds: `taxonomy` / `tag` / `range` / `text` / `boolean` / `proximity`), with **opt-in per-layer scope** (`layers`: absent ⟹ all layers, present ⟹ only those). New read-only facade **`GeoLeaf.Filter`** (`isEnabled()`, `getConfig()`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("filter")`, active by default (**opt-out** through `modules.filter.enabled: false`). The predicate is **hybrid**: native MapLibre `setFilter` (GPU, no re-tiling) for `taxonomy` / `boolean` / `range`, JS fallback for `tag` / `text` / `proximity` (list, substring, haversine distance). `taxonomy` and `tag` share a single engine (membership of a set of values on a field).

- **Toast renderer — in-core capability `toast-renderer` + `modules.toast-renderer`** _(internal reclassification, additive)_: the **DOM rendering of notifications** ("toasts") becomes a **built-in capability** (`capabilities/toast-renderer/`), active by default (**opt-out** through `modules.toast-renderer.enabled: false`). The **`notify()` primitive stays in the kernel** (`GeoLeaf.notify(message, level)` — a stable anchor mounted at boot, buffer plus `console.*` fallback); the capability is its pluggable renderer (through `registerRenderer()`) and re-mounts the rich surfaces (`GeoLeaf.UI.Notifications`, `_UINotifications`, ESM export `{ Notifications }`) — **public API and behaviour unchanged** by default. Without the capability (opt-out disabled), `GeoLeaf.notify()` **degrades cleanly** to `console.*`. Fix: the "default style not found" warning of a GeoJSON layer, silent until now (its internal reader `GeoLeaf.Notifications` was never mounted), is now emitted through the primitive.

### Changed

- **Offline — engine moved in-core (`modules.offline`, dynamic `import()`)** _(breaking — profiles + distribution)_: the offline engine (IndexedDB + cache + download + sync, ~9,000 lines) moves from `@geoleaf-plugins/storage` to **`@geoleaf/core` (`capabilities/offline/`)**, loaded through a **dynamic `import()`** (outside the boot budget — `bootGz` unchanged) on the **opt-in gate `modules.offline.enabled`** (which depends on `modules.pwa.enabled`). The configuration moves from **`modules.storage.*` → `modules.offline.*`** (`{ enabled, cache: { enableProfileCache, enableTileCache } }`). The residual plugin `@geoleaf-plugins/storage` is reduced to the **offline selection UI** (published on **npmjs, `access: public`**); it drives the core engine through the `StorageContract` seam (new **`whenReady(): Promise<void>`** — the UI defers its actions while the engine is not initialised, and indefinitely if `modules.offline` is disabled). The public **`GeoLeaf.Storage` facade is unchanged** (`init` / `isOffline` / `getStats` / `downloadProfileForOffline` / …). **Migration**: rename `config/plugins/storage.json` → `offline.json`, `Files.modules.storage` → `Files.modules.offline`, `modules.storage.cache.*` → `modules.offline.cache.*`. With `modules.offline.enabled` absent or `false` → **no engine chunk downloaded**.

- **Permalink — activation and configuration moved from `ui.permalink` to `modules.permalink`** _(breaking — profiles)_: state ↔ URL synchronisation (deep linking) becomes a **built-in capability** (`permalink`, **opt-out** — active unless `modules.permalink.enabled: false`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("permalink")`. The `ui.permalink` block (`config/core/ui.json`) moves to **`modules.permalink`** (`{ enabled, mode }`), on the `modules.share` / `modules.legend` model. The `GeoLeaf.Permalink` facade is **unchanged** (extended with `isEnabled` / `getConfig`). **Behaviour change**: opt-in → **opt-out** (permalink active by default; previously only `ui.permalink.enabled: true` enabled it). Internally, restoring the filter state now goes through the public `GeoLeaf.Filter` contract (no more DOM scraping or injection of fake hidden fields). The taxonomy is serialised into **a single flat `gl_cats` parameter** (the legacy `gl_subs` is removed — aligned with the generic filter model where categories and sub-categories form a single set of values). **Migration**: replace `"ui": { "permalink": { … } }` with `"modules": { "permalink": { … } }` (or omit it — opt-out).
- **`GeoLeaf.Filter` — new serialisation surface** _(non-breaking, additive)_: the facade exposes `getActiveFilter()` (serialisable active filter state), `applyFilter(state)` (restoration without DOM), `reset()`, `applyNow()`, `hasActiveFilters()` and `proximity.{setRadius,toggle}` — a contract consumed by the `permalink` capability and available for no-code use.
- **Share button — enabled through `modules.permalink.share.enabled`** _(breaking — profiles)_: the "Share this view" button (link modal + QR code) becomes a **sub-feature of the permalink capability** (share only makes sense with permalink, which encodes the shared URL). **Opt-out** gate `modules.permalink.share.enabled` (active unless `false`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("permalink")` (sub-key `share`). The former `ui.showShareButton` flag (`config/core/ui.json`) is removed. The `GeoLeaf.Share` facade (`openShareDialog` / `closeShareDialog` / `getShareUrl` / `isOpen` / `isEnabled` / `getConfig`), the `geoleaf:toolbar:action` event, the lazy QR code (`qrcode-generator`) and the rendering are **unchanged**. **Migration**: replace `"ui": { "showShareButton": false }` with `"modules": { "permalink": { "share": { "enabled": false } } }` (omitting it leaves the button active — opt-out). Internally, the code lives under `capabilities/permalink/share/`.
- **Taxonomy — unification: the core readers (legend, filter, POI icons) switched to the `GeoLeaf.Taxonomy` capability; legacy taxonomy removed** _(breaking — profiles + internal API)_: the legend, the `taxonomy` filter and POI icon injection now read their categories through the in-core capability **`GeoLeaf.Taxonomy`** (`modules.taxonomy` block), and no longer through the core's old "flat" taxonomy (`config/core/taxonomy.json` read via `GeoLeaf.Config.getCategories()`). **Activation by binding**: a POI layer receives its icons/categories only if it is declared in `modules.taxonomy.layers` (`{ "<layerId>": { "use": "poi-cat" } }`); a `taxonomy` filter must carry `taxonomyRef` (e.g. `"poi-cat"`). **Removed** (internal `_`/non-contractual API): `GeoLeaf.Config.getCategories()` / `getCategory()` / `getSubcategory()` / `loadTaxonomy()`, `GeoLeaf._ConfigTaxonomy`, and the `ConfigInitOptions.{mappingUrl, mappingHeaders, mappingStrictContentType}` options. **Unchanged**: the public `GeoLeaf.Taxonomy` facade, taxonomy resolution for modular profiles. _(Update: `GeoLeaf.Config.getIconsConfig()` and the `config/core/taxonomy.json` file are now removed as well — see §Removed "Legacy taxonomy".)_ **Migration**: populate `modules.taxonomy.taxonomies` (see `config/plugins/taxonomy.json`), bind POI layers through `modules.taxonomy.layers`, add `taxonomyRef` to `taxonomy` filters; replace any `GeoLeaf.Config.getCategories()` call with `GeoLeaf.Taxonomy.getCategories("poi-cat")`. Rendering is **byte-identical** (the model reuses the tree, labels and icons of the old one). Note: `modules.taxonomy.icons.defaultIcon` is NOT applied to POI icon injection (parity with the old engine, which injected no default icon). **Associated rendering fix**: the icons of POI layers loaded through a **data theme** change (without a basemap change) are now correctly registered in the MapLibre rendering engine when the layer is added — previously the sprite was only (re)registered on a basemap change, so a POI layer appearing through a theme could display without its icons.
- **Legend — activation and configuration moved from `ui.showLegend` + `legendConfig` to `modules.legend`** _(breaking — profiles)_: the map legend becomes a **built-in capability** (`legend`), gated through `CapabilityRegistry` (**opt-out**: active unless `modules.legend.enabled: false`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("legend")`. The `ui.showLegend` flag and the `legendConfig` block (`config/core/ui.json`) move to the dedicated **`modules.legend`** block (`config/plugins/legend.json` file: `{ enabled, title, position, collapsedByDefault }`), on the `modules.table` / `modules.theme-selector` model. **Behaviour change**: `title` / `position` / `collapsedByDefault`, previously **ignored** (overwritten by internal defaults), are now **effectively applied** to the control — a profile carrying the old `legendConfig` will see its legend rendered with its configured title, position and collapsed state (previously frozen at "Legend", bottom-left, expanded). New DOM event **`geoleaf:legend:ready`** (`{ position, layerCount }`) emitted once at the first mount of the control. The `GeoLeaf.Legend` facade is **unchanged**. **Migration**: create `config/plugins/legend.json` (carry over the `legendConfig` keys plus `enabled: true`), declare `"legend": "config/plugins/legend.json"` in `profile.json` → `Files.modules`, remove `ui.showLegend` and `legendConfig` from `ui.json`.
- **Theme selector — activation moved from `ui.showThemeSelector` to `modules.theme-selector.enabled`** _(breaking — profiles)_: the flag controlling the theme selection bar leaves `config/core/ui.json` (`ui.showThemeSelector`) for the dedicated **`modules.theme-selector`** block (`config/plugins/theme-selector.json` file, `{ "enabled": true }`), on the same model as `modules.table` / `modules.filter`. The selector becomes a **declared built-in capability** (`theme-selector`), gated through `CapabilityRegistry` (**opt-out**: active unless `modules.theme-selector.enabled: false`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("theme-selector")`. **Migration**: create `config/plugins/theme-selector.json` with `{ "enabled": true }`, declare `"theme-selector": "config/plugins/theme-selector.json"` in `profile.json` → `Files.modules`, remove `ui.showThemeSelector` from `ui.json`. The `GeoLeaf.ThemeSelector` facade, the events, the `gl_theme` permalink field and the rendering are **unchanged**. Internally, **layer loading is now decoupled from the theme system** (through the registry: `GeoJSONModule` loads the data, `ThemeEngineModule` applies the default theme) — data displays even without a declared theme or with the selector disabled; output is **byte-identical** when themes exist.
- **Clustering configuration moved from `poiConfig` to `modules.cluster`** _(breaking — profiles)_: the **global** clustering keys leave `poiConfig` for the dedicated **`modules.cluster`** block (`config/plugins/cluster.json` file) — `poiConfig.clustering` → `modules.cluster.clustering`, `poiConfig.clusterStrategy` → `…clusterStrategy`, `poiConfig.clusterRadius` → `…clusterRadius`, `poiConfig.disableClusteringAtZoom` → `…disableClusteringAtZoom`, `poiConfig.clusterStrategies` → `…clusterStrategies`. The **per-layer overrides** (`layers[].clustering.{enabled,maxClusterRadius,disableClusteringAtZoom}`) are **unchanged**. The features key **`clusteringConfig` (never read at runtime) is removed** (schema + profiles). **Migration**: move any `poiConfig.cluster*` block to `config/plugins/cluster.json`, declare `"cluster": "config/plugins/cluster.json"` in `profile.json` → `Files.modules`, remove `clusteringConfig`. Values are carried over identically (rendering unchanged); clustering is active by default without configuration. **Removed along the way** (internal `_`-prefixed, non-contractual): `GeoLeaf._GeoJSONClustering`, `GeoLeaf.GeoJSON._getClusteringStrategy`, `GeoLeaf.GeoJSON._getPoiConfig`.
- **`@geoleaf-plugins/feature-info` — public API `GeoLeaf.FeatureInfo` completed to 5 methods** _(breaking, plugin only — `@geoleaf/core` unaffected)_: `openSidePanel(detail, layout?)` and `getConfig(layerId)` added (`isEnabled`/`close`/`openPopup` already present). `close()` now closes the popup **and** the side panel. `openPopup(detail)` now requires `detail.geometry` (previously forced to `null` internally) — a scripted caller must supply that field (`null` accepted). The side panel is rewritten as standalone DOM (appended to `document.body`), without any dependency on `GeoLeaf.POI`. Action buttons (`type: "action"`) dispatch `geoleaf:popup:action` (an already documented event) with `properties` limited to the fields configured for the surface — never the raw set of feature properties.
- **`GeoLeaf.FeatureInfo.openPopup` now accepts a second `layout?: SidePanelLayout` parameter** _(non-breaking — optional parameter added)_, mirroring `openSidePanel`. It lets a caller without a `layers.<id>.capabilities.feature-info` configuration (for instance POI injection) supply an explicit layout rather than falling back on generic auto-resolution (all properties as plain text).
- **POI — popup and side panel fully delegated to `@geoleaf-plugins/feature-info`** _(breaking)_: POI attribute rendering (popup on marker click, "See more" side panel) **now requires the `@geoleaf-plugins/feature-info` plugin to be loaded and enabled** (`modules.feature-info.enabled: true`). There is no internal core fallback rendering any more — without the plugin, clicking a POI marker produces neither popup nor panel (the same convention as any absent optional plugin). **Migration**: make sure `@geoleaf-plugins/feature-info` is loaded (already required for GeoJSON/VT attribute rendering) and that `modules.feature-info.enabled` is `true` in the active profile.

- **Routes — reworked into the in-core capability `modules.route` (endpoint decorator); the `GeoLeaf.Route` facade and the `routes[]` model removed** _(breaking — profiles + API)_: the legacy Route module (imperative `GeoLeaf.Route` facade, top-level `routes[]` array) is **dissolved** into an **in-core capability** (`route`, gate `modules.route`, **opt-in**), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("route")`. New model: the capability **decorates** an existing polyline layer with **start / end markers** derived automatically from each feature's geometry — the **track stays a generic GeoJSON `line` layer** (rendered by the engine). **Per-layer binding** `modules.route.layers.<id>.{start,end,showStart,showEnd}` (the `modules.taxonomy.layers` model). Event-driven (`geoleaf:layer:added` / `geoleaf:map:ready`). **Removed**: the `GeoLeaf.Route` facade (`init` / `loadFromConfig` / `loadGPX` / `loadGeoJSON` / `show` / `hide` / `filterVisibility`), the `routes[]` array, the `_RouteLayerManager` / `_RouteLoaders` / `_RouteStyleResolver` globals, the `RouteContract` contract, the `geoleaf:route:loaded` event, the lazy `route` chunk. **Reading GPX / KML / KMZ**: out of scope — use `@geoleaf-plugins/file-import`. **Migration**: (1) declare `"route": "config/plugins/route.json"` in `profile.json` → `Files.modules` plus `{ "enabled": true, "layers": { "<layerId>": { … } } }`; (2) a dynamic route goes through `GeoLeaf.Layers.setData(layerId, featureCollection)` (the capability re-derives the markers) instead of `GeoLeaf.Route.loadFromConfig`. Track interactivity (click / hover) is still provided by the generic `geoleaf:feature:click` / `hover` seam of GeoJSON layers (unchanged).
- **GeoJSON filtering applied on the GPU** _(non-breaking, performance improvement)_: `GeoLeaf.GeoJSON.filterFeatures(predicate)` keeps its signature (the predicate remains a JS function — substring search, distance, nested fields all stay supported), but now applies the visible set through `map.setFilter` on the features' `id` (a `match` expression, **without re-tiling** the source) for **non-clustered** layers whose features all carry a **unique** `properties.id`. Clustered layers, or layers whose features have no id, fall back to re-sending the data (the original behaviour, cluster counters preserved). Filtering by category or search in the panel is smoother on large datasets; **no API or filtering-result change**.
- **Basemap change: native layer preservation (`transformStyle`)** _(non-breaking in observable behaviour)_: switching a vector basemap now uses `map.setStyle(next, { diff: true, transformStyle })` (MapLibre v5) to **natively preserve** the GeoLeaf sources and layers (GeoJSON, POI clusters, sentinel) instead of destroying everything and re-injecting it in JS. The reset-and-full-rebuild dance is over: a gain in **correctness / leak avoidance** (less churn, less transient layer loss) when switching. POI sprite icons (cleared by `setStyle`) are re-registered after the swap. Rendering and switching behaviour are **unchanged**.
- **POI — hover / selection halo** _(new UX, non-breaking)_: hovering a (non-clustered) POI marker draws a **highlight border**; clicking a marker **selects** it (persistent halo until another marker is clicked). Driven by `setFeatureState` (reactive GPU paint), with no extra data and no configuration. The resting rendering (colours, status badge) is **unchanged**.
- **POI — synchronisation badge without source rebuild** _(non-breaking, performance improvement)_: the "pending" badge (`GeoLeaf.POI.updatePoiSyncStatus`, used by `@geoleaf-plugins/addpoi` and `@geoleaf-plugins/storage`) is now applied through `setFeatureState` (an O(1) mutation) instead of rebuilding the whole POI `FeatureCollection` on every status change. The POI source declares `promoteId: "id"` (a stable feature id). No API change and no visible rendering change. Per-POI style resolution no longer forces a style recomputation (`getComputedStyle`) per marker on mass display.

- **Legend — "attribute → category" mapping driven by configuration** _(non-breaking for the core; potentially breaking for a profile relying on the former built-in tourism mapping)_: legend icon resolution for a `when.field` rule on a raw attribute (for example OpenStreetMap `fclass`) now reads a declarative **`taxonomy.fieldMappings`** mapping (`{ <field>: { <value>: { categoryId, subCategoryId } } }`) instead of a tourism table hard-coded in the core. The MIT core no longer carries any business data. **Migration**: a profile whose legend depended on the built-in `fclass` mapping (archaeological / museum / camp_site / hotel) must now declare it under `taxonomy.fieldMappings` (the `tourism` demonstration profile includes it).
- **Labels (`GeoLeaf.Labels`) — in-core capability + `modules.labels` gate** _(breaking — configuration)_: layer labels (text, rendered as a native MapLibre `symbol` layer) are now a **declared built-in capability** (`labels`), introspectable through `GeoLeaf.Introspection.getCapabilitySchema("labels")`, active by default (**opt-out** through `modules.labels.enabled: false`). The global gate leaves the root key **`labels.enabled`** for **`modules.labels.enabled`** (the root `labels` key is now reserved for the i18n override dictionary). Per-layer label styling (font, colour, halo, scale) stays **unchanged** in the style files (`label.*` key). **Migration**: a profile setting `labels.enabled: false` at the root must move it to `modules.labels.enabled: false`. The `GeoLeaf.Labels` API, the rendering and the display button are **unchanged**.
- **Filter configuration migrated from `searchConfig` / `ui.showFilterPanel` to `modules.filter`** _(breaking — profiles)_: the filter/search panel leaves `ui.json > searchConfig` (plus the `ui.showFilterPanel` flag) for the dedicated **`modules.filter`** block (`config/plugins/filter.json` file, declared in `profile.json` → `Files.modules.filter`). Correspondences: `ui.showFilterPanel` → `modules.filter.enabled` (opt-out); `searchConfig.title` / `searchPlaceholder` / `actions` → `modules.filter.*`; `searchConfig.radius{Min,Max,Step,Default}` → a `kind:"proximity"` field; `filters[] type:"search"|"proximity"|"tree"|"multiselect-tags"` → `fields[] kind:"text"|"proximity"|"taxonomy"|"tag"`. The "categories" filter becomes **explicit** (`field` / `taxonomyRef` / `layers`) and is only migrated if the features carry the category identifiers. The internal **`GeoLeaf.FilterPanel` facade is removed** (replaced by `GeoLeaf.Filter`); the internal `_UIFilterPanel*` globals go from an **eager** mount to **lazy shims** mounted on `geoleaf:app:ready` (permalink / mobile / ui-api consumers unchanged). **Migration**: move the `searchConfig` block to `config/plugins/filter.json` in the `fields[]` model, declare `"filter": "config/plugins/filter.json"` in `Files.modules`, remove `searchConfig` and `ui.showFilterPanel`.
- **Filter — text search insensitive to accents and word order** _(non-breaking, improvement)_: the text field of the Filter panel (in-core `filter` capability, `kind:"text"`) now normalises accents and case (NFD plus diacritic removal) and splits the query into words — a field matches if **all** the terms appear in it, in any order. `recif` finds "Récif", `gilles récif` finds "Le Récif — Saint-Gilles". A **strict superset** of the previous behaviour (every existing match stays valid), with no dependency and no new parameter. It covers common search needs without an external full-text engine (see §Removed — `GeoLeaf.Search`).

### Fixed

- **OGC API Features refresh (`autoRefresh`)**: a layer configured with `autoRefresh` now updates when the map moves (`moveend`). The source update call targeted a non-existent adapter method (a silent no-op) and the fetch result was discarded; new features are now applied.
- **POI clickable after a server id is assigned**: after `GeoLeaf.POI.updatePoiId(oldId, newId)` (the `@geoleaf-plugins/addpoi` flow — temporary id → permanent id), clicking the marker finds the POI again. The click resolution index (invalidated on list length alone) is now invalidated on rename.
- **Legend — fallback colour aligned with the map**: a style rule without an explicit colour now shows the same grey (`#cccccc`) in the legend **and** on the map (previously Leaflet blue `#3388ff` in the legend, grey on the map).
- **Legend (LayerManager) — robust layer registration**: registering a layer in the LayerManager no longer depends on a geometry type detection inherited from Leaflet (the source of a latent crash); the type is derived from the cached `geometryType`.
- **Timer leaks**: the periodic polling of the mobile toolbar (a 2 s `setInterval`) is now cleaned up by the lifecycle (no more leak on recreation); the offline detector no longer starts a polling timer when no `pingUrl` is configured (the browser's `online`/`offline` events are enough).
- **Basemap change: no more double firing of interaction events**: after a basemap change (`map.setStyle`), re-injected layers no longer duplicate their delegated listeners. A click or hover on a feature (POI, GeoJSON, cluster, track) no longer emits `geoleaf:feature:click` / `geoleaf:feature:hover` / `geoleaf:poi:click` **twice** — the delegated listeners are now detached before the style is rebuilt (and when the map is destroyed). No API impact.
- **`GeoLeaf.Notifications.*` now mounted on the global**: the full notification namespace (`GeoLeaf.Notifications.{notify,success,error,warning,info,dismiss,clearAll,getStatus}`) — **documented** (`NOTIFICATIONS_API.md`) and **typed** (`index.d.ts` → `GeoLeafAPIRoot.Notifications: NotificationsAPI`, non-optional) — was in fact **never assigned** on `globalThis.GeoLeaf` (only `GeoLeaf.UI.Notifications` was). A `GeoLeaf.Notifications.success(...)` over CDN, as documented, crashed (`Cannot read properties of undefined`). The facade is now mounted at boot, aligning runtime, documentation and types. `GeoLeaf.notify()` (the shorthand) and the ESM export `import { Notifications }` are unchanged. This also fixes a `show({message,type})` example (wrong signature) in the `@geoleaf-plugins/websocket` README → `show(message, type)`.

### Removed

- **`GeoLeaf._UIDomUtils.attachAccordionBehavior()` and `GeoLeaf.UI._attachAccordionBehavior()` removed** _(breaking, internal `_` API with no consumer)_: both attached accordion behaviour (toggling `gl-is-open` on a click on a `.gl-accordion__header`) to a container. Neither had **any caller** in the product since the removal of the filter panel builder `ui/filter-panel/**`, their only client. Only the first was documented, with an example, in `GeoLeaf_UI_Components_README.md` — that section is gone. Despite its name, **`GeoLeaf.UI._attachAccordionBehavior()` was not an alias of the first**: it delegated to `_UIEventDelegation.attachAccordionEvents()`, which **stays in place**. **Migration**: none for the product's accordions — the legend builds its own (`GeoLeaf.Legend`) and the side panel uses a native `<details>`, without JavaScript. An integrator who called `GeoLeaf._UIDomUtils.attachAccordionBehavior(container)` on their own markup now attaches the listener themselves: `container.addEventListener("click", (e) => e.target.closest(".gl-accordion__header")?.closest(".gl-accordion")?.classList.toggle("gl-is-open"))`.
- **`_UIFilterPanel*` globals removed (`_UIFilterPanelApplier` / `_UIFilterPanelStateReader` / `_UIFilterPanelAccordion` / `_UIFilterPanelProximity`)** _(breaking, transitional internal `_` API)_: these runtime shims (installed by `capabilities/filter/compat.ts`) exposed the filter panel to permalink, to the mobile toolbar and to the desktop control builder. All their consumers are now wired to the public **`GeoLeaf.Filter`** contract; `compat.ts` and the four `_UIFilterPanel*` globals are **deleted**. **Migration**: `GeoLeaf._UIFilterPanelProximity.*` → `GeoLeaf.Filter.proximity.*`; `_UIFilterPanelApplier.applyFiltersNow(...)` → `GeoLeaf.Filter.applyNow()` / `.reset()`. _(The singular legacy global `_UIFilterPanel` — the older panel — is not concerned.)_
- **`GeoLeaf.Taxonomy.resolveLabel()` / `resolveLayerLabel()` removed** _(breaking, internal API with no consumer)_: these two taxonomy facade methods (readable label of a category value / of a layer badge field) had **no consumer** — they were intended for a `feature-info` badge rendering that was never wired. Removed from `GeoLeaf.Taxonomy` (they were needlessly shipped in the bundle). **Migration**: read the category directly through `GeoLeaf.Taxonomy.getCategories(ref)[value]?.label`.
- **`GeoLeaf.Helpers.resolvePoiColors()` — the `colorRoute` field removed from the `PoiColors` return** _(minor breaking, dead field)_: the function returned `{ colorFill, colorStroke, colorRoute }` where `colorRoute` was computed **identically to `colorStroke`** and **never read** (a leftover of the dissolved `route` module). The return is now `{ colorFill, colorStroke }`. **Migration**: use `colorStroke` (a strictly identical value).
- **Legacy taxonomy removed — `GeoLeaf.Config.getIconsConfig()` plus the `config/core/taxonomy.json` file** _(breaking — profiles + internal API)_: the core's old "flat" taxonomy is **entirely deleted**; the **`modules.taxonomy`** capability (`config/plugins/taxonomy.json` file) is now the **single source** of icons and categories. Removed: **`GeoLeaf.Config.getIconsConfig()`** (plus `ProfileManager.getIconsConfig`), the **`config/core/taxonomy.json`** file and its **`Files.taxonomyFile`** manifest entry (loaded at boot through `profile-loader`), the internal **`GeoLeafConfig.categories`** field (plus its `_validateCategoriesSection` validation and the `CategoryItem` interface), and the dead internal API **`GeoLeaf.UI._populateSelectOptionsFromTaxonomy`** (0 callers). The POI icon sprite and the legend's `showOnMap` gate now read **`modules.taxonomy.icons`** through `GeoLeaf.Taxonomy.getIcons()`. **Migration**: delete the `config/core/taxonomy.json` file and the `Files.taxonomyFile` key from `profile.json` — icons and categories already live in `config/plugins/taxonomy.json` (`modules.taxonomy.icons` + `modules.taxonomy.taxonomies`); replace any `GeoLeaf.Config.getIconsConfig()` call with `GeoLeaf.Taxonomy.getIcons()`. Rendering is **byte-identical** (same data, same sprite URL).
- **The `geoleaf:style:rebuild` DOM event removed** _(breaking)_: this event, emitted after a `map.setStyle()` so that modules could re-inject their layers, no longer has a purpose — the basemap switch now natively preserves GeoLeaf layers through `transformStyle` (see §Changed). The event is removed from the contract (`GeoLeafEventMap`) and its 3 internal listeners (GeoJSON, POI, taxonomy) are deleted, along with the associated rebuild functions (`_rebuildGeoJSONLayers`, `_rebuildPoiClusterSource`, the taxonomy sweep on rebuild). No distributed plugin listened to it. **Migration**: an integrator who listened to `geoleaf:style:rebuild` in order to restyle after a basemap change no longer needs it (layers and their paint survive); to react to a layer being added, use `geoleaf:layer:added`. The optional adapter method `resetForStyleChange()` is replaced by `buildStyleChangeTransform()` + `reregisterStyleImages()`.
- **`GeoLeaf._loadModule("poiRenderers")` / `"poiRenderers"` removed from `LazyModuleName`** _(breaking, lightly documented internal API)_: the lazy `poi-renderers` chunk (legacy POI attribute rendering — field/media/component renderers, section orchestrator, lightbox, UI behaviours) is deleted, not moved — that capability is now entirely provided by `@geoleaf-plugins/feature-info`. `GeoLeaf._loadModule("poi")` keeps working (it loads `poiCore` + `poiExtras`, without `poiRenderers`). A direct call to `GeoLeaf._loadModule("poiRenderers")` now fails silently (the `default` branch of the switch, `console.warn`).
- **GeoJSON popup/tooltip binders removed from the core** _(breaking)_: `bindMapLibrePopup`, `bindMapLibreTooltip`, `_GeoJSONPopupTooltip`, `setupPopupTooltipDeps` and the 4 source files (`popup-tooltip.ts`, `popup-tooltip-core.ts`, `popup-tooltip-layer.ts`, `popup-tooltip-maplibre.ts`) are no longer part of `@geoleaf/core`. Tooltip/popup/side-panel rendering on GeoJSON and vector-tile layers is now provided by the MIT plugin **`@geoleaf-plugins/feature-info`**. **Migration**: install `@geoleaf-plugins/feature-info` and load its script after `geoleaf.esm.js`. GeoJSON layers now emit `geoleaf:feature:click` / `geoleaf:feature:hover` instead. **POI impact**: POI popup behaviour is **unchanged** (a separate `geoleaf:poi:click` channel).

- **`GeoLeaf.Geocoding` removed from the core** _(breaking)_: address search (geocoding — Addok/BAN, Nominatim, Photon providers, custom HTTPS endpoint) is no longer built into `@geoleaf/core`. It is now provided by the **MIT plugin `@geoleaf-plugins/geocoding`** (public on npmjs.org). Removed from the core bundle: the named ESM export `Geocoding`, the `GeoLeaf.Geocoding` facade (`isEnabled` / `search` / `selectResult` / `open` / `destroy`), the `geoleaf:geocoding:result` event and the `.gl-geocoding-ctrl` search control. **Migration**: `npm install @geoleaf-plugins/geocoding`, then load its script **after** `geoleaf.esm.js` (and before `GeoLeaf.boot()`).
- **`GeoLeaf.Table` removed from the core** _(breaking)_: the data table (tabular panel — layer selector, sorting, selection ↔ map highlight, zoom, GeoJSON/CSV/KML/GPX/Excel export) is no longer built into `@geoleaf/core`. It is now provided by the **MIT plugin `@geoleaf-plugins/table`** (public on npmjs.org). Removed from the core bundle: the named ESM export `Table`, the `GeoLeaf.Table` facade (`show`/`hide`/`toggle`/`setLayer`/`sortByField`/`setSelection`/`zoomToSelection`/`exportSelection`/`exportLayer`…), the `geoleaf:table:*` events, the "Table" tab of the desktop panel and the OOXML writer for Excel export. **Migration**: `npm install @geoleaf-plugins/table`, then load its script **after** `geoleaf.esm.js` (and before `GeoLeaf.boot()`).
- **`GeoLeaf.Popup` removed from the core** _(breaking)_: the `GeoLeaf.Popup.registerActionHandler()` / `unregisterActionHandler()` facade (a registry of rich-context handlers for popup action buttons) is deleted, along with the `modules/built-in/popup/action-registry.ts` module and its `modules/built-in/popup/popup-actions.ts` listener. This registry had not been invoked since popup rendering moved to `@geoleaf-plugins/feature-info`, which only dispatches the `geoleaf:popup:action` event — it had become a silent no-op. **Migration**: replace any call to `GeoLeaf.Popup.registerActionHandler(actionId, handler)` with `GeoLeaf.events.on("geoleaf:popup:action", (e) => { if (e.detail.actionId === actionId) handler(e.detail); })`. The rich context (button DOM reference, `setBusy()`, `close()`) is no longer available — only the JSON payload (`actionId`, `layerId`, `featureId`, `properties`, `lngLat?`) is.
- **`GeoLeaf.GeoJSON.updateLayerZIndex()` removed** _(breaking, lightly documented internal API)_: this method had no caller in the product and failed systematically on MapLibre (a historical Leaflet implementation — `state.map.getPane()` does not exist on the MapLibre adapter). Layer display order is handled natively by the adapter registry.
- **POI rendering routed through the generic seam + `GeoLeaf.POI.openSidePanelWithLayout()` removed** _(breaking)_: clicking a POI marker now emits **`geoleaf:feature:click`** (the same seam as GeoJSON/VT layers) instead of a POI-specific rendering path; `@geoleaf-plugins/feature-info` auto-resolves the layout from `layers.<id>.capabilities.feature-info`. The internal translation bridge (`poi/feature-info-bridge.ts`) and the POI popup delegate (`poi/popup.ts`) are deleted. The `GeoLeaf.POI.openSidePanelWithLayout(poi, customLayout)` API and the `customLayout` parameter of `GeoLeaf.POI.showPoiDetails()` are removed (no callers — the layout now comes from the `capabilities.feature-info` configuration). **Migration**: configure POI rendering under `layers.<id>.capabilities.feature-info`, like GeoJSON layers.
- **`GeoLeaf.POI` removed from the core — dissolution of the POI subsystem** _(breaking)_: the public **`GeoLeaf.POI`** namespace and the named ESM export **`POI`** are **deleted**. A POI is now a **generic GeoJSON point layer** (`GeoLeaf.Layers`), styled by `taxonomy`, clustered by `cluster`, rendered on click by `feature-info` — all in-core capabilities. Removed from the bundle: the monolithic POI rendering pipeline (`built-in/poi/**`, the `poi-source` aggregate), the `resolveCategoryDisplay` icon resolution (replaced by `GeoLeaf.Taxonomy.resolvePoiIcon` wired onto the generic point icon resolver), and every data method (`getAllPois` / `getPoiById` / `getDisplayedPoisCount` / `displayPois` / `reload` / `addPoi` / `add` / `setFilteredDisplay` / `updatePoiSyncStatus` / `updatePoiId` / `getLayer` / `loadAndMergeStoredPois`…). The **filter** and the **search** now read the single `GeoLeaf.Layers` source (search rebuilds its index on demand from the layers — POIs created at runtime become searchable again). **Migration**: read and mutate point data through `GeoLeaf.Layers.getFeatures(layerId)` / `addFeature` / `mergeFeatures` / `setData`; styling and click rendering are configured per layer (`layers.<id>.capabilities.{taxonomy,cluster,feature-info}`). For **interactive creation** of POIs (the addpoi plugin), see the `GeoLeaf.POI.*` → `GeoLeaf.AddPOI.*` migration below.

- **`GeoLeaf.Themes` removed from the core (dead per-layer theme facade)** _(breaking)_: the `GeoLeaf.Themes` facade (`applyTheme` / `loadTheme` / `toggleTheme` / `getAvailableThemes` / `initializeLayerTheme` / `getCurrentTheme` / `clearRememberedThemes` / `invalidateCache` / `init`) and the named ESM export `Themes` are deleted. A relic of the Leaflet era: a "per-layer theme" system loaded from `data/profiles/<layer>/themes/index.json` that produced **no effect on the MapLibre map** (the manager stored the theme id in an internal `Map`, without calling the adapter or the style). **No replacement** — the real theme engine (composition/application, `geoleaf:theme:applied` event) stays **internal and unchanged** (`ThemeApplierCore`), driven by the profile configuration and the UI theme selector (`GeoLeaf.UI`, light/dark). **Migration**: remove any `GeoLeaf.Themes.*` call — the visual theme is driven by the profile configuration plus the UI selector.
- **`GeoLeaf.Search` removed from the core — the full-text search engine (`flexsearch`) purged** _(breaking, dormant engine)_: the `GeoLeaf.Search` facade (`isReady` / `query` / `build` / `getEngine` / `clear`), the named ESM export `Search`, the `SearchRegistry` (the `flexsearch` index engine) and the lazy `search` chunk are **deleted**, along with the **`flexsearch` npm dependency** (removed from `@geoleaf/core`). That engine was **dormant**: no core code and no profile enabled it (`profile.search.engine === "flexsearch"` was never set, `loadModule("search")` was never called, the index was never built). The interface's actual text search (the "Rechercher un POI…" field of the Filter panel) is provided by the in-core **`filter`** capability (substring search), **unchanged** and now **insensitive to accents and word order** (see §Changed). Configuration removed along the way: the layer `search` block (`{ enabled, indexingFields }`), the `ui.showSearch` flag, the root `searchConfig.engine` key. The removal takes `flexsearch` out of the boot **eager closure** (the named export anchored it there, contrary to the "lazy" belief): **boot −8 KB gz**. **Migration**: no action for the UI (the filter covers search); an integrator calling `GeoLeaf.Search.query()` from a script must implement their own search (or index server-side) — the core no longer exposes a full-text engine.
- **`GeoLeaf.GeoJSON.addData` / `.loadUrl` / `.clear` / `.getLayer` removed** _(breaking, dead methods)_: these 4 methods inherited from Leaflet were **inert in MapLibre mode** — the `geoJsonLayer` / `layerGroup` state they manipulated is never assigned (always `null`): `addData` logged an error then drew nothing, `loadUrl` performed a network `fetch` then **discarded the result**, `clear` / `getLayer` were no-ops. The GeoJSON module remains **fully functional**: profile-driven loading (`GeoLeaf.GeoJSON.loadFromActiveProfile()` plus the `layers` configuration), live updates through `updateLayerData(layerId, data)`, reads through `getLayerById` / `getLayerData` / `getLayerConfig` / `getAllLayers`, filtering through `filterFeatures` / `clearFeatureFilter`. **Migration**: replace ad hoc `addData` / `loadUrl` with the profile's layer configuration or `updateLayerData()`; `getLayer()` → `getLayerById(id)`.
- **`GeoLeaf.Route.loadGPX` / `.loadGeoJSON` removed** _(breaking, dead methods)_: these two ad hoc route loading methods were **broken in MapLibre mode** — they took an internal path (`_applyRoute` → `RouteLayerManager.applyRoute({ layerGroup })`) whose `layerGroup` is never assigned; `loadGPX` performed a `fetch` plus `DOMParser` parsing then drew **nothing**. Route loading is still provided by the living configuration path `GeoLeaf.Route.loadFromConfig(routes)` (through `adapter.addGeoJSONLayer`), **distinct** from these methods. **Migration**: declare routes in the profile configuration (loaded by `loadFromConfig`) rather than calling `loadGPX` / `loadGeoJSON`.
- **`GeoLeaf.Utils` — dead quartet removed (`AnimationHelper`, `EventHelpers`, `FileValidator`, `LazyLoader`) plus top-level shortcuts** _(breaking, public surface without a reader)_: `GeoLeaf.Utils.AnimationHelper` / `.EventHelpers` / `.FileValidator` / `.LazyLoader`, the top-level `GeoLeaf.FileValidator`, and the `GeoLeaf.animate` / `.fadeIn` / `.fadeOut` / `.loadModule` / `.enableLazyImages` / `.dispatchEvent` / `.dispatchMapEvent` shortcuts are deleted (0 readers outside tests). **Not to be confused**: the secondary module loader **`GeoLeaf._loadModule(name)`** (with an underscore) is **unchanged and alive**. The rest of `GeoLeaf.Utils` (`FetchHelper`, `MapHelpers`, `DOMSecurity`, `PerformanceProfiler`, `TimerManager`, `debounce`, `throttle`, `getDistance`, `ObjectUtils`, `ScaleUtils`, …) is **unchanged**. Client-side file validation remains available in the plugins that use it (`@geoleaf-plugins/addpoi` and `@geoleaf/field-renderer` ship their own validator). **Migration**: replace `GeoLeaf.animate` / `fadeIn` / `fadeOut` with CSS transitions; `GeoLeaf.dispatchEvent` with `GeoLeaf.events` or `document.dispatchEvent`; there is no core replacement for `GeoLeaf.Utils.FileValidator`.
- **`GeoLeaf.Filters.filterPoiList` and the 6 statistical functions removed (`getUniqueCategories`, `getUniqueSubCategories`, `getUniqueTags`, `countByCategory`, `countBySubCategory`, `getRatingStats`)** _(breaking)_: 0 internal consumers. `GeoLeaf.Filters.filterRouteList` is **unchanged**. **Migration**: for POI filtering, use the **`GeoLeaf.Filter`** capability (singular) — `getActiveFilter()` / `applyFilter(state)` / `hasActiveFilters()` — which drives the active in-core filter panel.
- **`GeoLeaf.Config.getActiveProfilePoi()` removed** _(breaking, dead method)_: it always returned `[]` (POIs having been dissolved out of the profile). `ProfileManager._activeProfileData.{poi,routes}` removed internally (the `ProfileDataPayload` type that still types `profiles[]` is kept).
- **The permalink `poi` parameter removed (`gl_poi` in verbose mode)** _(minor breaking)_: this field made a URL→state→URL round trip without ever influencing application behaviour (a relic of the dissolved POI era). The other fields (`lat`/`lng`/`zoom`/`layers`/`filter`/`categories`/`tags`/`rating`/`theme`) are unchanged.

### Breaking Changes (layer scale thresholds: `zoomConfig` → `scaleConfig`)

- **The `zoomConfig` block of `layers/{layer}/styles/{style}.json` is removed, replaced by `scaleConfig`**: `zoomConfig.minZoom`/`maxZoom` become **`scaleConfig.minScale`/`maxScale`**. **This is not just a rename: it is the correction of a trap.** The old name announced MapLibre zoom levels (0-24) while the engine has always read **scale denominators** (the `X` in `1:X`) — writing `minZoom: 6` therefore hid the layer at every zoom, silently. The new name states the unit that has always been the engine's.
    - **No shim**: the `zoomConfig` block is **rejected at validation** (`additionalProperties: false` schema plus runtime validator), with a message naming the replacement. A profile that has not migrated fails loudly instead of silently losing its constraint. The `minZoom`/`maxZoom` alias **inside** `scaleConfig` is rejected too — that alias is what let a zoom level through.
    - **New guard**: any bound in `(0; 24]` is refused — such a denominator is unreachable at any zoom, so it is always a zoom level entered by mistake. `0` and `null` remain valid ("constraint disabled").
    - **Migration** — your values were already denominators (the normal case): rename the keys, values unchanged. `{ "zoomConfig": { "minZoom": 500000, "maxZoom": 10000 } }` → `{ "scaleConfig": { "minScale": 500000, "maxScale": 10000 } }`.
    - **Migration** — your values were zoom levels (so your layers were invisible): convert with `1:X = 591,658,734 × cos(latitude) / 2^zoom`, at the latitude of your area. For example at ~4°N: zoom 6 → `9222148`, zoom 18 → `2252`. Reference points: zoom 5 ≈ 1:18,444,296 · zoom 10 ≈ 1:576,384 · zoom 13 ≈ 1:72,048 · zoom 20 ≈ 1:563.
    - **Reminder about meaning** (counter-intuitive): `minScale` is the **larger** of the two numbers — it bounds the _widest_ view, and a denominator grows as you zoom out. `{ "minScale": 9222148, "maxScale": 2252 }` = "visible from 1:9,222,148 to 1:2,252".
    - `labelScale.minScale`/`maxScale` (label scale) is **unchanged**: same unit, same guard, but it targets labels and not the layer.

### Breaking Changes (geocoding → plugin)

- **The `geocodingConfig` configuration key (profile root) is removed**: geocoding configuration moves to the **`modules.geocoding`** block, declared in `config/plugins/geocoding.json` and referenced by `Files.modules.geocoding`. `GeoLeaf.Config.get("geocodingConfig")` now returns `undefined`. **No compatibility shim** — a profile keeping `geocodingConfig` at the root no longer loads the geocoding configuration. **Migration**: move the `geocodingConfig` block to `config/plugins/geocoding.json` (keys unchanged: `enabled`, `provider`, `debounceMs`, `minChars`, `resultLimit`, `position`, `placeholder`, `flyToZoom`, `bbox`, `countrycodes`) and declare it in `Files.modules.geocoding`. Details and examples: README of [`@geoleaf-plugins/geocoding`](https://www.npmjs.com/package/@geoleaf-plugins/geocoding).

### Breaking Changes (table → plugin)

- **The `tableConfig` (profile root) and `ui.showTable` configuration keys are removed**: the **global** table configuration moves to the **`modules.table`** block, declared in `config/plugins/table.json` and referenced by `Files.modules.table`. `GeoLeaf.Config.get("tableConfig")` now returns `undefined`; `ui.showTable` is replaced by `modules.table.showButton`. **No compatibility shim** — a profile keeping `tableConfig`/`ui.showTable` at the root no longer loads the table configuration. **Migration**: move the block to `config/plugins/table.json` (keys: `enabled`, `showButton`, `defaultVisible`, `pageSize`, `maxRowsPerLayer`, `enableExportButton`, `virtualScrolling`, `defaultHeight`, `minHeight`, `maxHeight`, `resizable`) and declare it in `Files.modules.table`. **The per-layer binding `layer.config.table.*`** (columns, sorting, title) **stays unchanged on the layer** (`layer-config.schema.json` untouched). Details and examples: README of [`@geoleaf-plugins/table`](https://www.npmjs.com/package/@geoleaf-plugins/table).

### Breaking Changes (POI dissolution → generic layers)

- **The `poiConfig` configuration key (features.json) is removed**: the POI subsystem having been dissolved, the global `poiConfig` block (`{ enabled }`) no longer has an object — it is removed from the 9 profiles, from the `features.schema.json` schema and from the profile schema. `GeoLeaf.Config` no longer reads `poiConfig` nor the `poi[]` array (inline POIs). **No shim** — since `features.schema.json` is `additionalProperties:false`, a profile keeping `poiConfig` **fails validation**. **Migration**: remove the `poiConfig` block from `features.json`. Point layers are declared in `layers[]` like any GeoJSON layer; clustering is already under `modules.cluster`.
- **`@geoleaf-plugins/addpoi` plugin API: `GeoLeaf.POI.*` → `GeoLeaf.AddPOI.*`** _(breaking, plugin)_: `GeoLeaf.POI` having been removed from the core, the addpoi plugin's public POI creation namespace moves to **`GeoLeaf.AddPOI`**. `GeoLeaf.POI.AddForm.*` → `GeoLeaf.AddPOI.AddForm.*`; `GeoLeaf.POI.PlacementMode.*` → `GeoLeaf.AddPOI.PlacementMode.*` (likewise for `ImageUpload`). **Migration**: replace the `GeoLeaf.POI.` prefix with `GeoLeaf.AddPOI.` in your integration code. Created POIs are now written to the editable **host layer** (`gl-src-<layerId>`) through `GeoLeaf.Layers`, alongside static features (fixing the split-brain).

### Breaking Changes (per-layer attribute rendering → `capabilities.feature-info`)

- **The `popup`, `tooltip`, `sidepanelConfig` (blocks) and `tooltipMode` (root alias) keys of `{id}_config.json` are removed**: the tooltip/popup/side-panel rendering configuration of a layer moves to the **`capabilities.feature-info`** block (an opaque property of the `@geoleaf-plugins/feature-info` plugin; keys `titleField`, `tooltip`, `popup`, `sidepanel`). The layer schema (`additionalProperties: false` at the root) now **rejects** those keys. **No shim** — a profile keeping `popup`/`tooltip`/`sidepanelConfig`/`tooltipMode` at the root of `{id}_config.json` fails AJV validation. **Migration**: move the fields under `capabilities.feature-info` — `tooltip.fields` → `capabilities.feature-info.tooltip`, `popup.fields` → `.popup`, `sidepanelConfig.detailLayout` → `.sidepanel`, plus a `titleField` (the dotted path of the title). Details and examples: README of [`@geoleaf-plugins/feature-info`](https://www.npmjs.com/package/@geoleaf-plugins/feature-info).
- **POI taxonomy badges** _(temporary regression)_: without the removed translation bridge, a `badge` field bound to the taxonomy (`categoryId`/`subCategoryId`) displays the raw identifier instead of the label. Label/icon/sprite resolution by the taxonomy will be handled by a dedicated taxonomy rendering configuration (upcoming) — outside the `capabilities.feature-info` block.

### Security

- **Strict `style-src` CSP — `'unsafe-inline'` removed**: every inline style in the rendering (popup badges and tables, POI markers, legend, the `style` attribute of the SVG sprite, demo controls) is now applied through the **CSSOM** (`element.style.setProperty`) or through **CSS classes**, never through an inline `style` attribute or `<style>` element. The `style-src` directive of the deployment template no longer contains `'unsafe-inline'`. A guard end-to-end test checks for **0 `style-src` violations** at boot and when rendering a hostile POI. See the security integration guide for the recommended CSP.
- **XSS hardening in POI rendering**: the `href`/`src` sinks of the `link`/`image` POI sections now validate the URL through `GeoLeaf.Security.validateUrl()` — a URL with a disallowed protocol (`javascript:`, `vbscript:`, `data:text/html`…) **is no longer rendered** (the element is omitted). No change for legitimate `http(s)`/`data:image` URLs (the attribute is normalised to an absolute URL).
- **`GeoLeaf.Security.sanitizeSvgContent()`**: now strips **SMIL** animation elements (`<animate>`, `<set>`, `<animateTransform>`, `<animateMotion>`, `<animateColor>`, `<mpath>`) from untrusted SVG — they can mutate attributes at runtime (e.g. `<set attributeName="href" to="javascript:…">`).
- **Anti prototype pollution**: `Config.merge()`/`set()` filter out the `__proto__`/`constructor`/`prototype` keys.
- **Profile sprite**: the `taxonomy.icons.spriteUrl` URL is validated (`validateUrl`) before the `fetch`.
- **CDN integrity (demo)**: MapLibre GL JS is loaded from unpkg with an `integrity` attribute (SRI sha384) in the deployment template.
- **Anti-clickjacking**: a recommendation for server headers (`X-Frame-Options: DENY` + `frame-ancestors 'self'`) has been added. See the new **integrator security guide**. _(The `style-src` of the reference CSP no longer requires `'unsafe-inline'` — see the "Strict `style-src` CSP" entry above.)_
- **Removal of the `xlsx` (SheetJS) dependency**: Excel export now uses a minimal internal OOXML writer (write-only, no third-party dependency), eliminating 2 CVEs (prototype pollution CVE-2023-30533 plus a ReDoS) that were bundled in the export chunk. No API change (`Excel` remains a table export format).
- **Dependencies**: patched versions pinned (`dompurify`, `markdown-it`, `protocol-buffers-schema`); the remaining vulnerabilities concern development tooling only (not shipped at runtime).

### Removed

- **`GeoLeaf.Security.sanitizePoiProperties()` deleted** _(breaking)_: this helper was wired on no production path — POI text is escaped **at the rendering sinks** (popup `setSafeHTML`, side panel `normalizePoi`) and URLs are validated through `validateUrl()`. It maintained a false coverage signal (tested but never called). To sanitise external data before rendering it **outside** GeoLeaf, use `escapeHtml()` (text) plus `validateUrl()` (URLs), or `sanitizeHTML(el, html)` to inject HTML.
- **Legacy format fallbacks deleted** _(breaking — v3.0.0 clean slate)_: the runtime now accepts only the canonical form of the following keys:
    - **`sizePx` (point size) → use `radius`**: the alias is no longer normalised to `radius` in flat styles. _(Unrelated: `label.buffer.sizePx` — the thickness of a label halo — stays valid and unchanged.)_
    - **`vectorTiles.url` → use `vectorTiles.tilesUrl`**: `tilesUrl` is the canonical key (already required by the profile schema); the input alias `url` is no longer recognised.
    - **`layerScale` (scale visibility) → use `scaleConfig`**: the legacy alias and its deprecation warning are removed. The canonical form is **`scaleConfig.minScale`/`maxScale`** — see the "Breaking Changes (layer scale thresholds)" section above, which gives the unit and the conversion. _(`labelScale` remains supported — not affected.)_
    - **`pointStyle` (marker style override, layer level) deleted**: a legacy block with no MapLibre rendering, unused by the profiles; use the flat `style` format (`radius`, `fillColor`…).
    - **`data.useLegacyProfileData` deleted**: legacy "flat" profile loading (separate `poi.json`/`routes.json`/`mapping.json`) no longer exists; only the modular profile format (`config/core/*` + `Files`) is loaded.
    - **AddPOI plugin**: deriving geometry from the legacy `latlng: [lat, lng]` field is removed — POIs must carry a GeoJSON `geometry`.
- **`GeoLeaf.Utils.EventHelpers.debounce` / `.throttle` deleted** _(minor breaking — v3.0.0 clean slate)_: these two methods were never-called duplicates in the `EventHelpers` namespace (dedicated to dispatching and listening to DOM events). Use the canonical functions **`GeoLeaf.Utils.debounce`** / **`GeoLeaf.Utils.throttle`** (unchanged). Note the slightly different defaults: `debounce` 250 ms (instead of 300), `throttle` 100 ms (instead of 300) — specify the delay at the call site if needed.

### Breaking Changes (profile layout v2)

- **New profile tree**: the section files now live in `config/core/` (`taxonomy.json`, `themes.json`, `layers.json`, `basemaps.json`, `ui.json` plus a new `features.json`) and each plugin's configuration in `config/plugins/<moduleId>.json`. `profile.json` now contains only the identity (`id`, `label`, `description`, `version`), the `map` section and the `Files` manifest. Since paths are declared in `Files`, an existing profile stays readable **if it updates its manifest**; the top-level `taxonomyFile`/`themesFile` fallbacks (outside `Files`), however, are **deleted**. **Migration**: move the 5 section files to `config/core/`, extract `clusteringConfig`/`geocodingConfig`/`performance`/`poiConfig` from `profile.json` into `config/core/features.json` (referenced by `Files.featuresFile`), extract the plugin blocks (`storage`, `poiAddConfig`, `editorConfig`…) into `config/plugins/<moduleId>.json` (referenced by `Files.modules`).

### Added

- **`GeoLeaf.Helpers.applyCssText(el, css)`** (plus the named ESM export `applyCssText`): applies a CSS declaration to an element **property by property through the CSSOM** (`style.setProperty`), in a **CSP-safe** way (not subject to `style-src`, unlike `el.style.cssText = …`). A helper meant for code-owned dynamic styles. Also `applyDeferredStyles(root)` (applies the `data-gl-style` attributes of a subtree after insertion). Used by the core and the plugins to work under a strict `style-src` CSP (without `'unsafe-inline'`).
- **`Files.featuresFile`**: a new section file for cross-cutting core features (`clusteringConfig`, `geocodingConfig`, `performance`, `poiConfig`, `mapOptions`), merged at the root of the consolidated profile like `uiFile`/`basemapsFile`.
- **`Files.modules`**: a `{ moduleId: filePath }` dictionary — one configuration file per plugin, merged into `modules.<id>` (Plugin Contract v1, opaque content for the core). An inline `modules.<id>` block in `profile.json` takes precedence over the file (deepMerge; arrays are replaced, not merged).
- **`profile-bundle.json` extended**: the bundle generated at build time now embeds the `features` and `modules` sections; booting a deployment still takes 3 requests (root config + profile.json + bundle).
- **Debug mode = cascade**: when `debug: true` is active in `geoleaf.config.json`, the loader ignores `bundleFile` and loads the file cascade — this allows editing a deployed profile live without regenerating the bundle.

### Fixed

- **`Core.destroy(mapId)` — real lifecycle teardown**: when the **last** map is closed, the shared business state (POI, GeoJSON, LayerManager, active profile) is now cleaned up through an internal lifecycle seam. A later `Core.init()` (React remount, SPA navigation, profile change) starts from a clean state — **no more duplicated markers or layers, phantom profile or adapter leak**. The public signature is unchanged. Validated in the browser.
- **Legend**: the taxonomy is read from the already-loaded active profile instead of being re-downloaded through a hard-coded path (`profiles/{id}/taxonomy.json`) — this removes a redundant fetch and a latent 404 with layout v2 (the fetch fallback is kept for legacy profiles).
- **Theme selector**: the same fix — themes are read from the active profile instead of a re-fetch of the hard-coded path `profiles/{id}/themes.json`.

- **Popup action buttons**: a new renderer type `type: "action"` in `popup.fields[]` (GeoJSON layers) and `popup.detailPopup[]` (POI markers). A configurable button in the popup can trigger any host-side action — open a back-office record, call an API, emit an event — **without coupling the core to a backend**. Fields: `actionId` (required, opaque), `labelKey`/`label`, `variant` (`primary`/`secondary`/`danger`), `order`, `href` (opened by the core through `validateUrl` if no handler is registered), `confirm`/`confirmKey`, `requiresPlugin` (button disabled if the plugin is absent), `payloadFields` (allow-list of payload properties). Scope for v1: popup only.
- **`GeoLeaf.Popup`**: a new public facade exposing `registerActionHandler(actionId | "*", fn)` and `unregisterActionHandler(actionId)`. The `fn(ctx)` handler receives a rich context (`{ actionId, feature?, poi?, layerId, featureId, properties, lngLat?, buttonEl, popup, setBusy, close }`) and may return a `Promise` — the button then goes into a "busy" state until it resolves. Click precedence: exact handler → wildcard handler `"*"` → opening the built-in `href`. CSRF protection is the handler's responsibility (`GeoLeaf.Security.CSRFToken.addTokenToHeaders()`).
- **`geoleaf:popup:action`**: a new event emitted on `document` at every click on a popup action button (emitted in all cases, whether or not a handler is registered). Payload: `{ actionId, layerId, featureId, properties, lngLat? }` — `properties` bounded by `payloadFields` (default: `id`/`name`/`title`/`label`), functions and DOM references removed.
- **Per-module configuration — `modules.<id>`**: plugin configuration is declared in a `modules.<id>` block of the profile (e.g. `modules.storage`, `modules.print`). The content of each block belongs to the plugin — the core treats it as opaque. **This is now the only supported form** (the fallback to legacy root keys has been removed, see Removed).
- **`GeoLeaf.Config.getModuleConfig(moduleId, key?, defaultValue?)`**: an accessor reading `modules.<moduleId>.<key>`. Dot-notation equivalent: `GeoLeaf.Config.get("modules.<id>.<key>")`.
- **`style.paint` (layer styles) is now merged**: a `style.paint` block (native MapLibre properties — `fill-color`, `circle-radius`, `line-dasharray`…) declared in a style file is now **merged into the layer paint**, like `expressionPaint` (which still applies last). Previously `style.paint` was silently ignored (only `expressionPaint` was applied) — profiles that declared it now see their rendering applied.
- **`mapping.json` contract — single multi-source form**: `mapping.json` (normalising raw data from an external source into the POI format) is now **always** an object of blocks named by source `{ "<sourceId>": { mapping, … } }` (a single source means a single block; the top-level `{ mapping }` form is gone). Each `mapping` is **flat** (`{ normalisedField: "sourceField" }`, dotted paths allowed: `location.lat`, `attributes.kind`). Schema: `mapping.schema.json`.
- **External source normalisation when loading a layer**: declare `Files.mappingFile` in the profile manifest, then point a **GeoJSON layer** at a source block through `data.mapping: "<sourceId>"` (plus the optional `data.itemsPath`, e.g. `"results"`, to extract the array from a nested response such as the GBIF API). At load time the raw data is normalised (mapping.json → POI format) then rendered as GeoJSON **Point** features. Numeric `id` values (e.g. the GBIF `key`) are coerced to strings. The `guyane-biodiversite` demo profile illustrates the case with the `observations_gbif` layer (GBIF API).
- **New contractualised UI parameters**: `ui.showSearch`, `ui.showShareButton` (default `true`) and `ui.interactiveShapes` (default `false`) are now declared in the `ui` schema — previously read by the code but not configurable.
- **`data.vectorTiles.scheme`** (`"xyz"` | `"tms"`): the vector tile grid scheme is now configurable (e.g. `"tms"` for the IGN Géoplateforme).
- **`data.ogcApi` source**: an OGC API Features configuration block, now formally declared (`url` required, plus `collectionId`/`bbox`/`maxFeatures`/`limit`/`autoRefresh`/`autoRefreshDebounce`/`headers`).

### Removed

- **Breaking — root-level plugin configuration keys removed**: `storage`, `poiAddConfig`, `printConfig`, `measureConfig` and `editorConfig` at the profile root **are no longer recognised**. The bidirectional mirror and the deprecation fallback have been deleted: `modules.storage`, `modules.addpoi`, `modules.print`, `modules.measure`, `modules.editor` are **the only valid form** (Plugin Contract v1, INV-CONFIG, now frozen). The corresponding interfaces have been removed from the `GeoLeafConfig` type API. **Migration**: declare each plugin configuration under `modules.<id>` (already the case for every shipped profile since layout v2) and read it through `GeoLeaf.Config.getModuleConfig(id, key, default)` or `Config.get("modules.<id>.<key>")`.
- **Breaking — the `lineColor`/`lineOpacity`/`lineWidth` style aliases removed**: these legacy keys had **no effect** (the converter reads only `color`/`opacity`/`weight`). They are removed from `style.schema.json` (and are now **rejected** at profile validation). **Migration**: `lineColor`→`color`, `lineOpacity`→`opacity`, `lineWidth`→`weight`.
- **Breaking — the top-level form of `mapping.json` removed**: a `mapping.json` carrying `mapping` at the root is no longer valid; wrap it in a named source block (see "`mapping.json` contract" and "External source normalisation" in Added).
- **Breaking — `GeoLeaf.UI.ScaleControl` removed**: this scale control was a **duplicate** (driven by `ui.scaleType`, not auto-initialised) of the active scale bar. Use the standard control, driven by **`scaleConfig`** (`scaleGraphic`/`scaleNumeric`/…) and initialised automatically at boot. The `ui.scaleType` parameter is deleted (replaced by `scaleConfig`).

### Breaking Changes (multi-instance)

- **`Core` is no longer a singleton**: `Core.init({ mapId })` creates one instance per `mapId` instead of recycling a single one. `init()` now requires `options.mapId` (returns `null` plus an error log otherwise). `Core.getMap(mapId?)` accepts an optional `mapId` — **without an argument it returns the first active instance** (backwards compatible). The legend and the theme stay **global** and apply to the **first** instance (a deliberate scope). `GeoLeaf.removeMap(id)` is **deprecated** and aliased to `Core.destroy(id)` (with a warning). **Migration**: **single-map** apps → no change; **multi-map** apps → `const a = GeoLeaf.Core.init({ mapId: 'unique-id', center, zoom }); /* when the component unmounts */ GeoLeaf.Core.destroy('unique-id');`.

### Added (multi-instance)

- **`Core.destroy(mapId)`**: cleanly destroys a keyed instance — calls `MaplibreAdapter.destroy()` (`map.remove()`, purge of markers/controls/registry) then frees the registry slot. Returns `true` if an instance existed, `false` otherwise. To be called on teardown by the consumer (e.g. React unmount).
- **`Core.hasMap(mapId)` / `Core.listMaps()`**: introspection of the instance registry (debugging, devtools, tests).
- **Multi-instance support**: N MapLibre maps coexisting on the same page, each with an independent lifecycle (mount/unmount).

### Changed

- **Geocoding UI**: the default `geocodingConfig.position` is now `"top-left"` (previously `"top-right"`). The geocoding pill adopts the visual style of the shared POI search bar (`.gl-pill-search`) with an SVG magnifier icon on the submit button. Explicit `position` values in profiles are still honoured unchanged. **Integrator migration**: no action required; to keep the former behaviour, declare `geocodingConfig.position: "top-right"` in the JSON profile.
- **POI search**: the `searchConfig.filters[].type: "search"` filter is now rendered in a dedicated section at the top of the filter panel (it was previously hidden). The input is placed in `[data-gl-filter-id="searchText"]` — an unchanged selector for `state-reader`. Live filtering triggers on every keystroke.
- **Mobile (≤ 768 px)**: the "search" button of the pill toolbar now opens the floating geocoding pill (address search) instead of the former POI bar. POI search on mobile is reachable through the FILTER tab/sheet, which holds the `searchText` pill in its header.

### Removed

- **`.gl-search-bar*` (CSS)** plus the `mobile-toolbar-searchbar.ts` module (the POI floating search bar) and the CSS variables `--gl-search-bar-height` / `--gl-search-bar-gap`: replaced by the `.gl-pill-search` component shared between the geocoding pill and the POI search pill in the filter panel. Integrators who overrode these classes must move to `.gl-pill-search`, `.gl-pill-search__input`, `.gl-pill-search__submit`, `.gl-pill-search__clear`.

### Added

- **`@geoleaf-plugins/measure` v1.0.0**: an MIT map measurement plugin (distance, area, circle, georeferenced DOM tooltip annotations, GPS track) — published on npmjs.org. Public facade: `GeoLeaf.Measure.activate()`, `deactivate()`, `clearAll()`, `exportGeoJSON()`, `importGeoJSON()`, `getPrintableAnnotations()`, `setMenuPosition()`, `getMenuHeight()`. Configurable through `measureConfig` in the GeoLeaf profile.
- **`@geoleaf-plugins/print` v1.1.0**: a conditional "Annotations" checkbox in the print modal — visible only if `@geoleaf-plugins/measure` is loaded; tooltip annotations are composed into the canvas export at their geographic coordinates through `GeoLeaf.Measure.getPrintableAnnotations()`. New field `printConfig.includeAnnotations` (boolean, default `true`). i18n in 6 languages.
- **CSS variables `--gl-color-tooltip-bg` / `--gl-color-tooltip-text`** in `geoleaf-theme.css` (`:root`, `.gl-theme-light`, `.gl-theme-dark`) — the tooltips of the pill bar and of the plugin-measure sub-menu buttons now follow the current theme instead of hard-coded colours.
- **`GeoLeaf.Share`** (view sharing): a new public facade exposing `openShareDialog()`, `closeShareDialog()`, `isOpen()` and `getShareUrl()`. It shows an accessible modal with the current permalink (`window.location.href`), a "Copy" button (`navigator.clipboard.writeText` plus an `execCommand` fallback) and a "Show QR code" button that **lazy-loads** the `qrcode-generator` library on the first click only (a separate chunk, ~12 KB gzip, no impact on the initial bundle).
- **`ui.showShareButton`** (boolean, default `true`) in `IUIConfig`: controls the display of the "Share" buttons (mobile pill bar + desktop tab strip).
- **Mobile "Share" button** injected into the pill bar through the registry (`mobileIcon`) — behaviour consistent with the print button.
- **Desktop "Share" button** inserted in the tab strip between the separator and the theme toggle.
- **`@geoleaf-plugins/print` v1.0.0**: an MIT map printing plugin (PDF/JPG export, A4/A3 at 300 DPI, interactive scale × paper format flow, off-screen re-render, 2D canvas composition, inline legend, optional server fallback) — published on npmjs.org.
- **`GeoLeaf.I18n.registerDict(namespace, dictsByLang)`**: a core API letting plugins register their own i18n dictionaries.
- **`preserveDrawingBuffer` auto-detected** in `maplibre-adapter.ts` when the print plugin registers — no manual configuration required.
- **`ui.showPrint`** in `UIConfig` plus **`printConfig`** in `GeoLeafConfig`: integration of the print plugin's configuration into the GeoLeaf profile.

### Fixed

- **`gl_shown` permalink**: opening a shared link containing `gl_shown=<layerId>` for a layer outside the active theme now displays that layer correctly. Restoration was previously a silent no-op because `VisibilityManager.setVisibility()` ignored layers absent from `GeoJSONShared.state.layers`. A new `restoreShownLayer` helper (`modules/built-in/permalink/permalink-layers.ts`) lazy-loads the layer through `ThemeApplierCore._loadLayerFromProfile()` before applying the user override.

### Breaking Changes (public type rename)

- **`LeafletLayerLike` → `LayerLike`**: the public type `LeafletLayerLike` has been renamed to `LayerLike` in `@geoleaf/core`. This rename is a hard breaking change with no deprecation alias. **Migration**: replace every `import { LeafletLayerLike } from '@geoleaf/core'` with `import { LayerLike } from '@geoleaf/core'`.

### Changed

- **Internal — cache UI moved out of the core**: the `CacheSection` module (dead code, never rendered in production) and the associated CSS assets (`geoleaf-cache.css`, `cache-modal.css`) have been removed from `@geoleaf/core`. The `ui.cache.*` / `toast.cache.*` / `aria.cache.*` / `format.cache.*` i18n keys have been removed from the core as well. These elements now live exclusively in `@geoleaf-plugins/storage` (CSS bundled inline through `rollup-plugin-postcss`, auto-injected when the plugin loads). **No user-facing impact**: the `ui.showCacheButton` flag still works (the plugin reads it directly from `cfg.ui`) and the cache button still appears when `@geoleaf-plugins/storage` is loaded. Typing: the `showCacheButton` field no longer appears explicitly in `UIConfig` — it is still accepted through the `[key: string]: unknown` passthrough.
- **Internal export `GeoLeaf._LayerManagerCacheSection`**: removed (a private `_`-prefixed reference, never publicly documented).

### Added

- **Multi-format table export (CSV, KML, GPX, Excel)**: the GeoLeaf table now supports 5 export formats — GeoJSON (existing), CSV, KML, GPX and Excel (.xlsx through SheetJS, lazy-loaded). The interface goes from a single "Export" button to two **split-button dropdowns**: "Export selection" (active only when there is a selection) and "Export layer" (always active when a layer is loaded). Each dropdown lists the configured formats.

- **`Table.exportSelection(format?, options?)`**: an existing method, extended. It now accepts an `ExportFormat` (`'geojson' | 'csv' | 'kml' | 'gpx' | 'excel'`) and an optional `ExportOptions` object. Default: `'geojson'` (backwards compatible).

- **`Table.exportLayer(format?, options?)`**: a new public method. It exports **all** the features of the active layer (without the `maxRowsPerLayer` limit) in the requested format. Emits `table:exportLayer` with `{ layerId, format, count }`.

- **`TableConfig`** in `geoleaf.config.json` or `profile.json`: a formalised TypeScript interface with the new keys `exportFormats`, `csvSeparator`, `csvIncludeGeometry`. See the dedicated section in `PLUGIN_CONFIGURATION_GUIDE.md`.

- **`table:exportLayer`**: a new event emitted on `document` after a whole-layer export. Payload: `{ layerId: string, format: ExportFormat, count: number }`.

- **`UIConfig.showCredentialButton`**: a new optional `boolean` field in `UIConfig` (typing only). It lets the `@geoleaf/connector` plugin ≥ 1.1.0 read whether the credential button is enabled from the `ui.json` profile. No core code consumes this field (`no-plugin-in-core` compliance). From `@geoleaf/connector` 1.2.1 onwards, this flag alone is enough to mount the button without a prior `GeoLeaf.Connector.configure()` call (UI-only auto-bootstrap on the plugin side, triggered by `geoleaf:profile:loaded` / `geoleaf:map:ready`; read through `GeoLeaf.Config.getActiveProfile()`).

- **`@geoleaf-plugins/realtime-layer` — `data.realtime.fallbackUrl`**: a new optional field of the `data.realtime` schema. A local CDN snapshot served automatically by `PollingSource` when the primary URL returns a non-2xx HTTP status or fails (network error). The snapshot is emitted once per outage; the source keeps polling the primary and returns to it on its first success. Polling only.
- **`@geoleaf-plugins/cog`**: a new Cloud Optimized GeoTIFF (COG) rendering plugin. Native reading through `geotiff@^3.0.5` with automatic overview selection based on the viewport, multi-band rendering (1/3/4 channels, transparent nodata, colorMap LUT), injection as a MapLibre GL JS `image` source. API: `GeoLeaf.COG.addLayer(url, map, opts?)`, `GeoLeaf.COG.removeLayer(map, id)`, `GeoLeaf.COG.getInfo(url, opts?)`. A separate bundle from the core, published on npmjs.
- **`@geoleaf-plugins/flatgeobuf`**: a new MIT FlatGeobuf loading plugin. Streaming through an async iterator (`flatgeobuf` v4.4.0), spatial bbox filtering through an R-tree index plus HTTP Range requests, debounced auto-refresh on the viewport. API: `GeoLeaf.FlatGeobuf.load(url)`, `loadBbox(url, bbox)`, `loadAsLayer(url, options?)`, `loadBboxAsLayer(url, bbox, options?)`, `loadLayerFromConfig(config)` (declarative JSON configuration). A separate bundle from the core (~91 KB raw / 20 KB gzip). First examples in profiles: `france-rail/zones_desserte` (bbox + auto-refresh), `tourism/eco_regions_fgb` (local file; size gain −51% versus the source GeoJSON).
- **`@geoleaf-plugins/file-import`**: a new MIT geospatial file import plugin. Supported formats: GPX, KML, KMZ, CSV (lat/lng or WKT), TopoJSON. API: `GeoLeaf.FileImport.convert(file)`, `importAsLayer(file, options?)`, `getSupportedFormats()`, `registerConverter(ext, converter)`. A separate bundle from the core (~276 KB raw).
- **`Geocoding`**: the 31st named ESM export. A lazy-loaded address search module (`_loadModule("geocoding")`), API `GeoLeaf.Geocoding`. Four built-in providers: `addok`, `nominatim`, `photon`, custom URL.
- **`geoleaf:geocoding:result`**: a new event emitted when a geocoding result is selected — payload `{ label, lat, lng, bounds? }`.
- **`GeocodingConfig`** in `ui.json` or `geoleaf.config.json`: parameters `enabled`, `provider`, `position`, `placeholder`, `minChars`, `resultLimit`, `debounceMs`, `flyToZoom`.
- **3D terrain**: relief support on raster (`type: "tile"`) and vector basemaps (`type: "maplibre"`). Configuration through `basemaps.{id}.terrain` (`enabled`, `demUrl`, `demEncoding`, `demMaxZoom`, `exaggeration`, `default3D`, `pitch`, `bearing`). Automatic activation without a UI toggle — `default3D: true` enables terrain when switching to the basemap, `false` disables it. DEM source validated in production: AWS Terrarium (~30 m).
- **`map.maxPitch`** in `profile.json`: a configurable camera pitch ceiling. GeoLeaf raises the MapLibre GL JS default limit (60°) to **80°**. Default value: `80`. Configurable through `profile.json > map.maxPitch`.
- **Fill-extrusion**: support for 3D polygons through the MapLibre GL JS `fill-extrusion` layer type. Set `geometry: "fill-extrusion"` in the layer config file, then define `fillExtrusionColor`, `fillExtrusionOpacity`, `fillExtrusionHeight` and `fillExtrusionBase` in the style file. `fillExtrusionHeight` accepts a fixed value (metres) or a feature field name (e.g. `"hauteur"`). Validation is handled by `style-validator-extrusion.ts`: an error if `fillExtrusionHeight` is missing, a warning if the field is not found in the properties of the first feature.
- **`GeoLeaf.Utils.wktToGeoJSON(wkt)`**: converts a WKT string into a GeoJSON geometry object. Supports the 7 standard types (`Point`, `LineString`, `Polygon`, `MultiPoint`, `MultiLineString`, `MultiPolygon`, `GeometryCollection`) in 2D and 3D/Z. Supports the SRID prefix (`SRID=4326;…`) and the `Z`/`M`/`ZM` qualifiers. Returns `null` without throwing if the input is invalid.
- **OGC API Features**: native support for loading GeoJSON layers from an OGC API Features endpoint. Configure `data.ogcApi` in the layer definition: `url`, `collectionId`, `bbox`, `maxFeatures`, `limit`, `autoRefresh`, `autoRefreshDebounce`, `headers`. Automatic pagination through `next` links, a `maxFeatures` guard, cancellation through `AbortController`, automatic conversion of WKT geometries. With `autoRefresh: true`: re-fetch on `moveend` with the current viewport bbox.
- **`.topojson` and `.fgb`** added to `FileValidator` validation.
- **Basemap `type: "image"`**: a new basemap type for static georeferenced images (the native MapLibre `image` format). Configuration through `basemaps.{id}.imageSource` (`url`, `coordinates`, `opacity`). The image is positioned by its 4 corners `[lng, lat]`; without `coordinates`, world bounds are used by default.
- **Basemap `type: "hillshade"`**: relief shading through a MapLibre `hillshade` layer. Configuration through `basemaps.{id}.hillshade` (`demUrl`, `demEncoding`, `demMaxZoom`, `shadowColor`, `highlightColor`, `accentColor`, `exaggeration`, `illuminationDirection`, `illuminationAnchor`). It automatically reuses the `terrain-dem` DEM source if it is already present with the same URL (compatible with `type: "tile"` 3D terrain).
- **Basemap `type: "wmts"`**: support for OGC WMTS servers through dynamic `GetCapabilities` resolution. Configuration through `basemaps.{id}.wmts` (`getCapabilitiesUrl`, `layer`, `tileMatrixSet`, `format`). Namespace-safe XML parsing, in-memory cache of resolved URLs, cancellation through `AbortController`.
- **Basemap `type: "wms"`**: support for OGC WMS servers (raster streams). Configuration through `basemaps.{id}.wms` (`url`, `layers`, `version`, `crs`, `format`, `tileSize`, `transparent`, `styles`). It builds the URL template with the `{bbox-epsg-3857}` placeholder, compatible with MapLibre GL JS.

### Changed

- **GPX extraction out of the core**: the GPX→GeoJSON conversion (the `DataConverter.convertGpxToGeoJSON()` method plus its private helpers) has been removed from `@geoleaf/core` and migrated to `@geoleaf-plugins/file-import`. The route pipeline (`route-utils.ts::parseGPX()`) and normalisation (`normalizer.ts::normalizeFromGPX()`) are not affected. The `DataConverterLike` interface is updated (`convertGpxToGeoJSON()` removed). The `single-layer.ts` loader no longer has an `isGpx` branch — a simpler loading flow.

### Docs

- **Complete geocoding guide**: the Configuration Guide (§12) extended with a provider selection guide (Addok = French local authorities, Nominatim = general worldwide use), a comparison table (coverage, quota, latency, attribution), the Nominatim usage policy (1 req/s, automatic User-Agent, automatic Accept-Language), the custom provider schema (fields read by the internal parser), the programmatic API (`GeoLeaf.Geocoding.search/selectResult/destroy`) and a security note. A new recipe in `COOKBOOK §11` (4 variants: minimal Addok, worldwide Nominatim, custom event, search without UI), a new `USER_GUIDE §7.6` section (keyboard navigation, `flyTo` versus `fitBounds`), and 6 `FAQ` entries (API key, provider choice, Nominatim 429, area filtering, result event, custom provider). Additional note in `API_REFERENCE`: silent fallback to Addok when not on HTTPS, `destroy()` behaviour.

### Fixed

- **`@geoleaf-plugins/realtime-layer` — reading `data.realtime`**: `RealtimeManager.bootFromProfile()` and `start()` did not find the realtime configuration when it was nested inside the `data` block of the layer JSON (the canonical profile schema). The plugin only read `config.realtime` at the root. The lookup now checks `config.data.realtime` first, then falls back to `config.realtime`.
- **Flat fill-extrusions on load**: `fill-extrusion` layers displayed flat (height 0) on initial load and after a style change. Cause: the complete style object `{ id, label, style: {…} }` was passed straight to the rendering functions instead of the flat paint — `toFillExtrusionPaint()` did not find the `fillExtrusionHeight` and similar keys at the root. Fixed in `theme-applier/visibility.ts` and `vector-tiles.ts`.
- **Active style lost after a basemap change**: GeoJSON layers (including fill-extrusion ones) systematically reverted to the default style after every basemap switch. Cause: `_rebuildGeoJSONLayers()` read `.defaultStyle` on a flat paint, always `undefined`. Fixed by reading `currentStyle.style ?? currentStyle`.
- **Spurious `line` sub-layer on fill-extrusion layers**: a `line` sub-layer was generated on top of the 3D volumes, producing a spurious rendering. Fixed by a `geometry !== "fill-extrusion"` guard in `maplibre-helpers.ts`.
- **Vector tile layers invisible after a basemap switch**: VT layers were not reloaded after a basemap change (they were skipped in `_rebuildGeoJSONLayers` because `features: []`). Fixed by a dedicated `isVectorTile === true` branch triggering `loadVectorTileLayer()`.

---

## Earlier versions

The changelog for versions before 3.0.0 is not carried over here. The release notes for 2.0.0 —
the first npm publication, which carried the move from Leaflet to MapLibre GL JS — remain
available: [Patchnote V2.0.0](releases/PATCHNOTE_V2.0.0).

Every breaking change carries its own **"Migration"** note in the section of the version
concerned above.
