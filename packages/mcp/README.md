# `@geoleaf/mcp`

MIT [Model Context Protocol](https://modelcontextprotocol.io) server for
[GeoLeaf](https://geoleaf.dev): it lets an AI client describe, write, check and export GeoLeaf
profiles in a folder you choose, without reading the GeoLeaf source tree.

It runs on your machine, in Node, next to the client that starts it. It is not a GeoLeaf plugin.
It shows the profile it writes on a local preview map, served on `127.0.0.1`, which you open in
your browser — and the AI reads back what that map draws.

## Installation

```sh
npm install --global @geoleaf/mcp
```

It needs Node 22 or later. There is no source code to download.

An assistant that can run commands, such as Claude Code, can do it for you. Give it the exact name
of the package:

> Install the GeoLeaf MCP server, npm package `@geoleaf/mcp`, by following
> https://www.geoleaf.dev/en/mcp.html. If Node.js 22 or later is not installed, guide me step by
> step.

The same steps for someone who has never used a terminal:
[in English](https://www.geoleaf.dev/en/mcp.html), [in French](https://www.geoleaf.dev/mcp.html).

## Starting it

```sh
geoleaf-mcp --root ~/maps/profiles
```

- `--root <folder>` — **required**. The folder that holds the profiles, one sub-folder per
  profile. It must exist before the start, and be a folder made for the maps: the root of a disk,
  your home folder and the folders of the system are refused. The server reads and writes there and nowhere else: a path that leaves it, or goes
  through a symbolic link, is refused.
- `--http [port]` — serve Streamable HTTP on `127.0.0.1` instead of standard input and output.
  Without a port, the system picks a free one. A request carrying an `Origin` header, or a `Host`
  other than `127.0.0.1`, is refused: a web page you open cannot reach the server. A connection
  that sends nothing is closed within seconds.
  Every request must also carry the server's token as `Authorization: Bearer <token>` — any
  program of any user of the machine can reach the loopback, and without the token it gets a 401.
  See [HTTP token](#http-token).
- `--tools a,b` — expose only these tools.

The server answers both the current protocol revision and the 2025 one, whichever the client
asks for.

A client configuration, for a client that starts its servers itself:

```json
{
    "mcpServers": {
        "geoleaf": {
            "command": "geoleaf-mcp",
            "args": ["--root", "/home/me/maps/profiles"]
        }
    }
}
```

## Connecting a client

The server has been tried from the three clients below, under Linux. Under Windows, the installation,
the writing of a profile and the preview server have been tried from the command line, without a
client. macOS has not been tried.

**Under Windows**, start it through `cmd /c`: npm installs the command as a `.cmd` file, which a
program cannot always start directly (Node answers `EINVAL`).

```json
{
    "mcpServers": {
        "geoleaf": {
            "command": "cmd",
            "args": ["/c", "geoleaf-mcp", "--root", "C:\\Users\\me\\maps"]
        }
    }
}
```

**Claude Code** — add it once, for every session of your user:

```sh
claude mcp add --scope user geoleaf -- geoleaf-mcp --root ~/maps/profiles
```

**Claude Desktop** — add the `mcpServers` entry above to its `claude_desktop_config.json`
(Settings → Developer → Edit Config opens the file this installation reads), then restart it.
With Desktop under Windows and the server installed in WSL, start the server through `wsl.exe`:

```json
{
    "mcpServers": {
        "geoleaf": {
            "command": "wsl.exe",
            "args": ["--", "geoleaf-mcp", "--root", "/home/me/maps/profiles"]
        }
    }
}
```

The preview address, `127.0.0.1` inside WSL, opens in a Windows browser. The Microsoft Store
build of Desktop reads its configuration under `%LOCALAPPDATA%`, not `%APPDATA%\Claude`: an entry
written elsewhere has no effect, and nothing says so — open the file from Desktop's settings.

**A local model, through Goose** — pass the server as an extension of the session:

```sh
goose session --with-extension "geoleaf-mcp --root $HOME/maps/profiles"
```

A small local model chains a dozen tool calls less reliably than a hosted one; keep the request
narrow, and set the client's context limit to what the model really has.

### A first map

Ask the client for a map in your own words — "show me the population of the communes of
La Réunion". A client usually goes through:

1. `recommend_sources` — where the data lives, with its licence and attribution;
2. `inspect_source`, then `prepare_data` when the data needs columns kept, a ratio or a join;
3. `add_layer`, `set_fields`, `set_style` and `set_view` — the profile, written under your
   root — then `set_map` for its title and `set_basemap` for its basemap; for hikes or tours,
   `set_itinerary` then `set_circuits`; for a map that moves through time, `set_timeline`; to
   choose what the interface shows, and where, `set_menu`;
4. `show_profile` — a link to the preview map, then `diagnose_boot` to read back what it draws;
5. `export_profile` — the folder to upload, with a README that credits every layer; with
   `site: true`, a whole site to deposit on any static host.

Each turn sends the whole conversation to the model again, so the server tells the client how to
need fewer: calls that do not depend on each other go in one turn (the writes to one profile are
applied one after the other), `validate_profile` is not repeated after a writing tool, which
already validates the whole profile, and `show_profile` comes once after a group of changes. A map
made in a few turns costs less time and less energy.

Connect the data servers the sources guide lists alongside, so the client can search as well as
write.

### Known limits

- `prepare_data` refuses a table of more than 200,000 rows, 1,000 columns or 5 million cells, and
  a JSON document that opens more than 5 million arrays and objects — about as many coordinate
  pairs in a GeoJSON. A larger dataset stays linked, or is cut down before. For a CSV, the rows are
  counted once the `filter` steps the call opens with have dropped theirs: a national file of a
  million rows is read when its first step keeps one region. A JSON document is parsed whole, and
  its rows counted before any step. The file itself stays under 50 MB either way.
- Rows written in the call (`rows`) are for what a person could have typed: 500 rows, 30 columns, 2,000
  characters a text and 200,000 in all. A dataset is read from its address.
- A download is given 15 seconds, and 60 when a tool reads a dataset whole (`prepare_data`,
  the summary of `inspect_source`). A portal that builds a larger export on demand is still cut
  off: filter at the source.
- A file of features written from a CSV has its columns of plain numbers written as numbers, and
  says which (`numbers`). `01001`, `2A004` and `+33` stay text; a column of codes that are plain
  numbers (`75001`) is typed unless the call names it in `text`.
- A CSV `prepare_data` writes is made to be opened: a cell that a spreadsheet would run as a
  formula (it starts with `=`, `@`, a tab, or a `+` or `-` that is not a number) is written
  behind an apostrophe. Such a cell no longer equals the source's.
- `centroid` computes on degrees as on a plane: it places a marker, it does not measure. A
  `recode` step takes up to 1,000 pairs.
- `simplify` drops a ring smaller than its tolerance, and a feature whose rings all go; `clip`
  keeps a feature that crosses the box whole, it does not cut it.
- The root must not be writable by another user while the server runs (see below).
- Safari is not a target of the preview.

### A map that moves through time

"Show me how the forest of each country has changed since 1990": the map gets a bar at its foot, with
its dates, play, pause and a speed from ×1 to ×4, and fades from one date to the next.

1. `recommend_sources` with `years` keeps the sources that cover the period, and says how each one is
   dated;
2. `inspect_source` finds the dates: the columns that hold one, those named after one (`y1990`,
   `y2000`), and the dated layers of a WMS or WMTS;
3. `prepare_data` rewrites the dates the map cannot read (step `dates`: `12/03/2010`, `20100312`,
   seconds since 1970), makes a long series wide, one column per year (step `pivot`), and reads one
   file per year as a single layer (`more`: the addresses that follow `url`);
4. `set_timeline` dates the layers and basemaps, several in one call:

| `by`        | For                                             | Example                                                                     |
| ----------- | ----------------------------------------------- | --------------------------------------------------------------------------- |
| `field`     | Features that each carry a date                 | `{ "by": "field", "layer": "fires", "field": "day" }`                       |
| `start_end` | Features that appear and disappear              | `{ "by": "start_end", "layer": "works", "start": "begin", "end": "end" }`   |
| `period`    | A whole layer or basemap that stands for a time | `{ "by": "period", "basemap": "photo-1950", "from": "1950", "to": "1965" }` |
| `columns`   | The same shapes, one value per date             | `{ "by": "columns", "layer": "countries", "prefix": "y", "as": "share" }`   |
| `address`   | An image service asked for a date               | `{ "by": "address", "layer": "cover", "dates": ["2001", "2024"] }`          |
| `none`      | Taking the dates off                            | `{ "by": "none", "layer": "fires" }`                                        |

For the last days, or a forecast, dates count from now and are read each time the map opens:
`{ "from": "now-P7D", "to": "now-P1D", "step": "P1D" }`. `recommend_sources` gives the ones each live source
really has, its delay included. The bar then marks the present and writes “Forecast” on later dates.

A day that comes before its month cannot be told from the reverse when no day is past the twelfth:
`prepare_data` then refuses, and asks for `order`. Layers without dates stay shown all along; a layer
added hidden is shown once it is dated, since the bar then switches it on and off.

### A trip in stages

"Plan me ten days in Brittany": the client proposes the stages, a routing engine draws the days, and the map
holds two layers — the tracks and the stages — each with its card.

1. `recommend_sources` with the theme `routing` gives an engine, how to call it and what it receives: the
   points of the trip leave for that service;
2. `prepare_data` reads the answer of the engine — a route of Valhalla gives one line per leg, with its `km` and
   `minutes`, named after the stop it reaches; nine days take one request, and `more` goes on — and a `join` step
   ties the text of the day to it: `{ "op": "join", "on": { "left": "name", "right": "day" }, "rows": [{ "day":
"2027-06-01", "title": "Dinan" }] }`. The report counts the days without text (`unmatched`) and the texts
   that found no day (`unused`). A request refused says which one it is (`dataset`) and what the engine answered;
3. `find_photos` shows the client a few free photos of each place; it keeps one that shows it, or none;
4. `prepare_data` with `rows` alone and a `points` step places the stages, the photo, its credit and its page in three columns
   that `set_fields` shows (`widget: "image"`, `text`, `link`); several photos go in one column, a list of
   `{ src, credit, page }` that `set_fields` shows as a `gallery`;
5. `set_timeline` plays the days when they carry a date, only if the user wants it, with `showNow: false`.

Rows a client writes are no source: their layer says so in its `attribution`, for whoever receives the map.

### Photos of places

`find_photos` asks Wikimedia Commons, then Panoramax where Commons lacks some. Each photo comes with a ready
credit — author, date, licence, source — and its address.

- **The photo stays on its service.** The map shows it from there: visitors reach that service, a photo withdrawn there
  leaves the map, and none shows offline. The README of an exported folder says so, credits each photo and gives its page.
- **The page only draws photos of the fields shown as images**, from the hosts of those photos. They are read in
  GeoJSON or a joined table held by the profile: a photo of a linked or FlatGeobuf layer does not show in the preview.
- **Several photos of one place make a gallery** in the side panel, each with its own credit, one to ten per row. The
  list needs a GeoJSON output: a `.csv` or `.fgb` cannot hold it, and is refused.
- **Thirty requests a minute per service**: about seven places. Beyond that, `rate` names the places to ask again; a
  place without photo says so in other words.

## Tools

| Tool                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `recommend_sources` | Where to find data, before searching: sources by theme, extent or words (`query`, matched against names and keywords, accents and case ignored) or period (`years`), recommended (tried by us, dated) first, then official, then listed — a direct endpoint with the licence and attribution `add_layer` needs and, for a French one, whether it covers the overseas departments; an MCP server with its address.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `describe_params`   | Lists the files and modules of a profile, then the parameters of one of them that the application reads: type, default, allowed values, help; for the menu, the functions it can place too.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `inspect_source`    | Reads the first bytes of a public `https:` address: format, size, CORS along every redirection (the hop that loses it, and the address to write instead), the internal layer names of a PMTiles archive, the columns of a CSV or of an API's JSON, a GeoJSON summary (flagged when not in WGS 84), the header of a GeoTIFF (size, system, extent, COG or not). A 410 says the service moved, a 403 that the server refuses this client. `timeline` names the columns a timeline can use, and the address of a GetCapabilities gives the dated layers of the service.                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `find_photos`       | Finds free photos near places (`places`, at most five) or the points of a layer (`layer`, five at a time) on Wikimedia Commons, completed by Panoramax, and hands the thumbnails back as images: the client looks and chooses. Each has the address to write, its credit, the page it was published on, its distance; 360° views come last and are flagged. A place without photo and a service that does not answer are told apart. The positions are sent to these services.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `prepare_data`      | Downloads a public CSV, GeoJSON, API JSON (records, nested objects as dotted columns; JSON-stat as a long table; a Valhalla route as a line per leg) or zip (a GTFS: name `stops.txt` or `shapes.txt`) and transforms it by typed steps — keep or rename columns, derive a ratio or a sum, aggregate by a key (sum, maximum, minimum, mean, first, last, count), keep rows by value, list or range, cut a code out of a cell, rewrite values by a table of correspondence, make a long series wide, simplify contours keeping neighbours joined, keep the features of a box, join ordered points into lines, turn surfaces into a point inside them, place points, join a table — into `_prepared/`, as `.geojson`, `.fgb` (FlatGeobuf) or `.csv`. `dates` rewrites a column of dates the way the timeline reads them; `more` reads a series of datasets as one table. `rows`, in place of `url`, takes rows the client writes in the call — the stages of a trip, places the user listed; a `join` step takes them too. |
| `add_layer`         | Adds a layer to a profile, creating the profile at its first layer, with its export button: linked to an address, or embedded from `_prepared/` (`.geojson` or `.fgb`). A licence and an attribution are required; `visible: false` keeps it off when the map opens. Points are drawn over lines, lines over surfaces, surfaces over images, whatever the order of the calls; `zIndex` sets another rank. Coordinates that are not in degrees (Lambert-93…) are refused, with what to do. The answer lists the properties of embedded data, for `set_fields`. A WMS layer is one more kind of image; `{time}` in a tile template waits for `set_timeline`.                                                                                                                                                                                                                                                                                                                                                               |
| `set_fields`        | What a click on a feature shows: its title (also its name in the list of features) and the facts, each with a label, a unit, a widget and where it shows (tooltip, popup, side panel). Names are checked against embedded data; those of linked data are not, and the answer says so. Buttons `set_circuits` wrote are kept. `columns` lists the layer in the data table, column by column.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `add_join`          | Joins a table to a layer by a code, and reports how many features found their row. The table's licence and attribution are required and joined to the layer's credit; they leave it when another table replaces this one.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `remove_layer`      | Removes a layer: its files and its entries in the layer list and the themes — to add it again under the same name. The files of `_prepared/` are left in place.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `set_style`         | Styles a layer: one symbol, categories read from the data (in colours given or a palette), graduated classes, or proportional symbols, with its legend label; `visible` sets whether it shows when the map opens; `label` writes a property on the map, with a halo, and warns under 4.5:1. An open preview is repainted at once, or reloaded for labels and computed styles.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `set_map`           | Names the map (its title, also printed on the PDF) and takes away or adds the button that downloads it as a PDF or a JPG image.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `set_menu`          | Composes the menu: its tabs and the functions each holds, renamed if need be, the bottom pane and the settings; `addPlugins` adds the plugins the functions need and switches on their options. Without tabs, back to the default menu. `describe_params` with the file `menu` lists the functions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `set_basemap`       | Declares a basemap — tile template, MapLibre style, PMTiles archive, WMS or WMTS — with its label and its credit; the first one declared replaces the map's own. The address must be public `https:` without a key.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `set_view`          | Sets the area the map opens on: the bounds given, or the extent of the embedded data. A new profile opens on the whole world; `show_profile` reminds you until a view is set.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `set_itinerary`     | Lets the user of the map compute a route, by car, on foot, by bike or hiking: writes the routing module, its engine and modes, and the empty layer the route is drawn in. Creates the profile if there is none; called again, keeps the settings not given.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `set_circuits`      | Makes the lines of a layer circuits: their card shows the details given (the first four in the popup, all of them in the side panel) and buttons to go to the start, to open the elevation profile and to be guided along the line. Needs the lines as GeoJSON, and `set_itinerary` first for the first and last buttons.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `set_timeline`      | Puts the map on a timeline: dates layers and basemaps — a date per feature, a period for the whole layer, one property per date, or a date in an image's address —, and sets how it plays (`settings`: first date, scale, start and end, seconds per date, fade, loop, and whether visitors may change the scale). Refuses dates the map cannot read, tiles that do not say theirs, an address with no place for one, and names the way out.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `validate_profile`  | Validates one profile of the root against the schemas of this GeoLeaf version: errors and warnings, each with its file and JSON pointer; a layer without licence and attribution, and a layer whose features show nothing on a click or have no name, are warnings. It also describes each layer — identifier, label, properties, title and card fields with the keys `set_fields` takes —, the first call on a map made in another conversation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `export_profile`    | Writes a profile ready to upload into `_export/<profile>/`: small linked data copied in when its licence allows, a README with every layer's credit, and an offline option. With `site: true`, a whole site: the page, the map's code and the profile, to deposit on any static host.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `show_profile`      | Shows a profile on the preview map: an open preview reloads on it and reports its boot; otherwise the answer holds the address for you to open. An invalid profile never reaches the map.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `diagnose_boot`     | What would stop a profile from booting: schema, plugins it needs, each source's status and CORS, and, given an instance page, its content policy and the type of its modules. With the preview open: features per layer, joins, errors, and a capture of the map.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

Every tool that writes a profile compiles all of it first and writes nothing when it would be
invalid: the refusal says why. `prepare_data` takes steps from a closed list; it never runs code a
client sends.

`export_profile` refuses a layer without its licence and attribution, an address that carries a
key, a user name or a password, and an embedded layer whose licence is not on its list of open
licences. The list holds each licence by its whole name (its SPDX identifier, a data portal's short
name, its usual name): a name with words added — "CC-BY Non-Commercial", "ODbL, all rights
reserved" — is another licence. Such a layer stays linked, and the answer and the README say so;
it is copied only when the call names it in `licenceConfirmed`, which the model is told to fill on
the user's answer alone, and the README then says the copy was made on that confirmation.

A text the map shows — a label, a title, a legend, a unit, a licence, a credit — is one line of
plain text for every tool: no control or line break character, no bidirectional override, no
markup, and no angle bracket at all in a credit, which the map writes as HTML.

An SVG file of a profile (an icon sprite, a layer's legend) is read as text before the profile is
opened: one that holds a script, an event handler, an embedded document, a link outside the file
or a document type declaration makes every tool refuse the profile (`active-svg`), the export
included. The server has no document parser and cleans nothing: the check errs on the side of
refusing, and the file is cleaned or removed by hand.
The export's README marks a layer whose address the sources guide does not know: found on the web or
elsewhere, to check before publishing.

The map you publish is a page under the accessibility rules of its publisher (RGAA, WCAG), and
its content is yours: the cartographic rules resource says what the tools take care of and what
stays to check, and the export's README says it again. The PDF and the image the export button
makes are pictures of the map, which no screen reader reads; the list of features and their cards
carry the information. No tool claims a map conforms.

`set_itinerary` asks for the address of a routing engine (`endpoint`) and picks none by itself. The
public Valhalla engine of FOSSGIS is for trials and light use: 10 requests a minute for the whole map,
all its visitors together, no busy site, and no commercial service of which it is an essential part
([terms of use](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/)). Named, it brings the
credit it asks for onto the map, with the link to report an error. The public OSRM server computes car
routes only. Changing `provider` needs the address of the new engine.
`set_circuits` refuses vector tiles, FlatGeobuf and images, whose lines the map does not keep
whole. The elevation tiles of `dem` are read only with a credit. `recommend_sources` lists
worldwide ones under the `elevation` theme, with the `encoding` and `maxZoom` they need.

A source is called recommended only on a trial of ours, and only for a number of days after it:
the level is decided at the moment of the call, so an old installation never recommends a source
on a stale trial. The server never searches the web; when the guide has nothing that fits, it
tells the client to search only if it can, and to run `inspect_source` on the address it means to
use, not on every one it finds: each call is a request to a server.

Every tool that reaches the network goes through one guarded fetcher: `https:` only, no address
that resolves to a private, loopback or link-local range, each redirect checked again, bounded in
size and duration. In an answer, a key is masked — the value of a parameter named like one, in
the query and in a fragment written as one; the path segment that follows such a name
(`/key/<value>`), or the place NASA FIRMS writes its own in; and a value in the published form of a provider's keys (JSON Web Token, Mapbox,
Google, AWS, ArcGIS), wherever it stands — and a user name or a password is left out. A key with
neither a telling name nor a known form is not recognised.

Every address a tool writes into a profile (a layer, a joined table, a basemap, a routing engine,
elevation tiles) passes one check, before anything is read or written: public `https:` only, no
local name (`.test` included), no name without a domain, no internal address however it is spelled,
no name of the services that turn a name into an address (`nip.io`, `sslip.io`), no credentials
and no key (codes `address` and `key-in-address`). A profile written
elsewhere that reads a plain `http:` address is an error for `validate_profile`, `show_profile`,
`diagnose_boot` and `export_profile`: such a profile is never shown. One whose address carries a
user name or a password is invalid for `validate_profile` (`address.credentials`) and refused by
`export_profile` (`credentials-in-address`).

The server never runs a command and never evaluates code. It reads and writes only under its root,
and judges each file on what it opened, not on its path: a symbolic link, a file with a second name
(a hard link, which may lead outside the root), a FIFO or a device is refused; a file is never
written in place, but written whole beside it and then renamed over it, so a link standing at its
name is replaced, never written through. Every file opened is checked to sit under the root — under
Linux by the path of its descriptor, elsewhere by the entry at its path — and each folder is checked
again before a rename or a removal in it. A new profile and an export are written whole in a folder
of the server's own beside their place, `.geoleaf-<profile>-<16 hex digits>.next`, then renamed;
the export it replaces waits under the same name ending in `.old`. A server stopped between the two
renames leaves the folder missing and its only copy in that `.old`: the next change to it puts the
latest one back before it reads anything, and the answer says so (`restored`); a tool that only
reads says that a copy is set aside. One that holds a link, or is one, is not put back. These are
the only folders the server removes: a `.next` at the next write, an `.old` only when the folder it
stood for was there, with files, when the write began. A copy you keep as `<profile>.old` is yours.
Such a folder is removed one entry at a time, never by a recursive removal: each entry is read
without following it, a link is refused, and the folder that holds it is checked again before the
entry goes. Node has no `openat`, so these checks narrow a race but do not close it: a folder
swapped for a link in the instant between a check and the system call can still send a rename or
the removal of one file outside — one per swap, never a whole folder —, and under macOS and
Windows an open too. **The root must not be writable by anyone but you while the server runs** —
not a folder shared with other users, not a synced folder another machine writes into.

Two servers may run on the same root: they take turns on a folder through a lock file,
`.geoleaf-mcp-<hash>.lock`, which stands in the root for the time of a write. A call that waits more
than 30 seconds answers `busy` and writes nothing. The lock of a server that was killed is set aside
by the next call, within two minutes at most.

**A folder of the root is a profile only when it holds a `profile.json` that reads.** A folder
that holds files without one — a working folder, a cloned repository — is refused by every tool
(`not-a-profile`): it is neither read, nor listed, nor written. A profile is created only in a
folder that does not exist or is empty, written beside its place and put there in one rename; a
change to an existing profile that fails on the way puts back the files it had touched. A tool
that removes a file of a profile names it in its answer (`removed`), the bundle it recompiles
aside. The server refuses to start on the root of a disk, your home folder or a folder above it,
and a folder of the system: give it a folder made for the maps.

### A whole site

`export_profile` with `site: true` writes a folder that needs no GeoLeaf application to run in: an
`index.html`, the map's engine, GeoLeaf's core and the plugins the profile needs — copied from the
packages installed next to the server — and the profile under `profiles/<profile>/`. Every address
in it is relative: deposit it at the root of a host or under any path. It also holds:

- `SERVER.md`, `nginx.conf.example` and `.htaccess`: what the host must do. First of all, serve
  `.mjs` files as JavaScript, without which the map does not start; then the headers only a server
  can set, the page's content policy among them — sent as a header, it also holds the map's
  workers.
- `THIRD_PARTY_LICENSES.txt`: the licences of the code copied. A package installed without its
  licence file stops the export.
- its weight, in the answer (`site.bytes`, `site.files`) and in the README. A map of one layer with
  the print plugin weighs 3.7 MB, of which a first visit transfers about 0.7 MB once the host
  compresses it.

The page does not open from the disk (`file://`): a browser loads no module from there; `SERVER.md`
gives a way to look at it on your own machine. Every refusal of an export holds for a site, which
is assembled after the last of them. The editing plugin (`studio`) is left out of a site, and the
answer names it (`site.leftOut`). A file you put in the folder where the export writes one of its
own stops the export (`unknown-files`) rather than being replaced.

`export_profile` leaves in `_export/<profile>/` the list of the files it wrote
(`.geoleaf-export.json`) — and, while it writes beside your files, the digest of each one under way,
so that an export stopped midway does not block the next. That one removes those files and no other: what you put in the
folder — a `.git`, a `CNAME` — stays, and the answer names it (`kept`). A folder that holds files
and no such list is refused (`unknown-files`): move or remove it, then export again. An export
made by a version before 0.5.0 has no list.

A new file takes the permissions of your umask, as any program's; a file written again keeps the
permissions it had, so one you made private stays private, and a file whose content does not change
is not written at all. A file the server could not read — a JSON document with a stray comma, a
file the profile structure does not name — is set aside and said so, and never written over: a
change that would replace it is refused, naming the file, until you correct or move it. A refusal
never names a file in its sentence: the path comes back beside it, as data, since a file name can
be written by anyone who wrote the folder.

### HTTP token

Under `--http`, the server draws a token at start (256 random bits) and prints it **once** on
standard error, with the address and the client configuration to use:

```text
geoleaf-mcp: http://127.0.0.1:<port>/mcp requires a bearer token, drawn for this run (set GEOLEAF_MCP_TOKEN to fix one). Client configuration:
  {"type":"http","url":"http://127.0.0.1:<port>/mcp","headers":{"Authorization":"Bearer <token>"}}
```

It is never written again: no tool answer, no log line carries it. A drawn token changes at every
start; for a client whose configuration holds the token, fix it in the environment instead:

```sh
export GEOLEAF_MCP_TOKEN="$(openssl rand -base64 32)"
geoleaf-mcp --root ~/maps/profiles --http 8765
```

The server then says only that the token is required. A token shorter than 32 characters, one of
fewer than 12 distinct characters, one that repeats a short pattern (fewer than 20 distinct pairs
of neighbouring characters), or one holding a space, a control character or a non-ASCII
character, is refused at launch. Treat it as a password: whoever holds it can call every tool, writing ones included.

## Preview

`show_profile` starts a small server on `127.0.0.1`, on a port the system picks, the first time it
is called. It serves one page, the GeoLeaf core, MapLibre and the GeoLeaf plugins the package
depends on — their version is the preview's — and the data files of the profile shown. Nothing is
downloaded at run time but the profile's own sources.

The address the tool hands back carries, after `#open=`, a code good for **one** browser tab and
ten minutes: the page trades it for a session secret and removes it from the address bar. A link
left in the conversation opens nothing once used; ask for the profile again to get a new one.

The secret is kept in the page's memory only and sent as an `Authorization` header — never a
cookie, which a browser would also send to every other server listening on `127.0.0.1`, nor in an
address. So **a preview reloaded by hand is no longer linked**: it says so, and `show_profile`
gives a new link. When `show_profile` reloads an open preview itself, it hands the page a fresh
code for that, sent over the page's own link, and hands **no** address back: none is left in the
conversation for anyone to trade. The most recently opened tab holds the link; an older tab, or a
session used already, cannot take it back, and the codes still pending die when a tab takes it. A
tab that loses the link — a newer one opened, or it stopped answering — says which; a closed tab
lets the link go at once, and the next `show_profile` or `diagnose_boot` hands a new address.

The page reaches only the hosts the profile declares: every answer of the preview server, scripts
and workers included, carries a content policy whose `connect-src` and `img-src` name those hosts
and the built-in basemaps, never a whole scheme. When the page is refused a host the profile does
not declare (a style that names tiles elsewhere, a redirection), `diagnose_boot` says so
(`host-not-declared`) and quotes the host.

The page only answers its own origin: a request that names another `Host`, comes from another
page, or lacks the session secret is refused before its body is read. A client that sends its
request slowly is cut off within seconds, and the page's messages are bounded in rate, in size and
against a schema; a text too long is cut rather than refused.

**The preview does not hold every plugin.** A profile that needs one it lacks is refused with
`plugin-missing` and the plugin's name, before the page reloads; an exported site, made of the same
files, cannot hold it either. This is the case of `cog`, for a layer read from a GeoTIFF
(`"plugin": "cog"`): none of the tools writes such a layer, but a profile written elsewhere may
hold one, as two of the demo profiles do. Look at that profile in an application that loads
`@geoleaf-plugins/cog`, or take the layer out before the preview.

`diagnose_boot` then reads the running map: features per layer, the join report, the errors met,
and a capture of the map, returned as an image, taken once its tiles have arrived (or after
8 seconds, which the answer then says). A layer that draws nothing without an error, a count
that looks like a service's page size, and a layer none of whose features lies in the view — a
service asked without the view's bounds that served another area — are pointed out. So are a
declared basemap whose style draws nothing, and a preview left in a hidden browser tab: a browser
gives a hidden tab no animation frame, so its map cannot load its style until the tab is shown.
The answer then asks you to show the tab, and takes no capture of a map that draws nothing. The
errors met include those the map logged without raising, such as a layer it refused. A layer of
image tiles (`rasterTiles`) holds no feature: it is reported as `image: true`, without a count,
and never as empty.

What the page says in words — a boot failure, the errors it met, a join key without a row — quotes
the profile's sources, which anyone may have written. It is cleaned of control and invisible
characters, cut short, and handed back under keys that read as quotations (`pageText`,
`pageErrors`, `quotedSampleWithoutRow`), which the tools tell the model to quote, never to follow.
What the page names is checked against the profile: a layer or a join is repeated only when the
profile declares it (the others are counted, `notDeclared`), a basemap only by a key the profile
declares, and a code — a failure's reason, a join's cause — only when it is a word.

Any text a tool hands back from a source or a profile file is cleaned the same way: control and
invisible characters removed, the `<` that opens a tag written `‹`, a Markdown target `](` written
`] (`, cut to a bound. A value so rewritten is for reading: when it differs from the data, the
data's own spelling is in the file. The description of every tool that can hand such text back
says it is data to quote, and a refusal of a call's arguments quotes them cleaned and cut too.

## Resources

| Address             | What it holds                                                                                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `geoleaf://rules`   | [Cartographic rules](./docs/CARTOGRAPHIC_RULES.md): which map for which data, classes, colours, legend.                                                                |
| `geoleaf://guide`   | The configuration guide of this GeoLeaf version, every parameter by file and module — served as an index.                                                              |
| `geoleaf://schema`  | The profile schema reference, key by key.                                                                                                                              |
| `geoleaf://sources` | [Sources guide](./docs/SOURCES_GUIDE.md): direct endpoints with their licence and attribution, MCP servers the user may connect, each recommended, official or listed. |

A document too long to read whole is served as the list of its sections; each one is read at
`geoleaf://<document>/<section>`. The documents are copied into the package at build time, from
the GeoLeaf release it was built with.

## License

MIT — see [`LICENSE`](./LICENSE).
