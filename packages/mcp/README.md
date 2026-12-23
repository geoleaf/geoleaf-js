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
  profile. It must exist before the start. The server reads and writes there and nowhere else: a path that leaves it, or goes
  through a symbolic link, is refused.
- `--http [port]` — serve Streamable HTTP on `127.0.0.1` instead of standard input and output.
  Without a port, the system picks a free one. A request carrying an `Origin` header, or a `Host`
  other than `127.0.0.1` or `localhost`, is refused: a web page you open cannot reach the server.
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
   `set_itinerary` then `set_circuits`;
4. `show_profile` — a link to the preview map, then `diagnose_boot` to read back what it draws;
5. `export_profile` — the folder to upload, with a README that credits every layer.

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
  pairs in a GeoJSON. A larger dataset stays linked, or is cut down before.
- `simplify` drops a ring smaller than its tolerance, and a feature whose rings all go; `clip`
  keeps a feature that crosses the box whole, it does not cut it.
- The root must not be writable by another user while the server runs (see below).
- Safari is not a target of the preview.

## Tools

| Tool                | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recommend_sources` | Where to find data, before searching: sources by theme, extent or words (`query`, matched against names and keywords, accents and case ignored), recommended (tried by us, dated) first, then official, then listed — a direct endpoint with the licence and attribution `add_layer` needs and, for a French one, whether it covers the overseas departments; an MCP server with its address.                                                                                                                                                                           |
| `describe_params`   | Lists the files and modules of a profile, then the parameters of one of them: type, default, whether the application reads it.                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `inspect_source`    | Reads the first bytes of a public `https:` address: format, size, CORS along every redirection (the hop that loses it, and the address to write instead), the internal layer names of a PMTiles archive, the columns of a CSV or of an API's JSON, a GeoJSON summary (flagged when not in WGS 84), the header of a GeoTIFF (size, system, extent, COG or not). A 410 says the service moved, a 403 that the server refuses this client.                                                                                                                                 |
| `prepare_data`      | Downloads a public CSV, GeoJSON, API JSON (records, nested objects as dotted columns; JSON-stat as a long table) or zip (a GTFS: name `stops.txt` or `shapes.txt`) and transforms it by typed steps — keep or rename columns, derive a ratio or a sum, aggregate by a key, keep rows by value, list or range, cut a code out of a cell, make a long series wide, simplify contours keeping neighbours joined, keep the features of a box, join ordered points into lines, place points, join a table — into `_prepared/`, as `.geojson`, `.fgb` (FlatGeobuf) or `.csv`. |
| `add_layer`         | Adds a layer to a profile, creating the profile at its first layer, with its export button: linked to an address, or embedded from `_prepared/` (`.geojson` or `.fgb`). A licence and an attribution are required; `visible: false` keeps it off when the map opens. The answer lists the properties of embedded data, for `set_fields`.                                                                                                                                                                                                                                |
| `set_fields`        | What a click on a feature shows: its title (also its name in the list of features) and the facts, each with a label, a unit, a widget and where it shows (tooltip, popup, side panel). The names are checked against the data; buttons `set_circuits` wrote are kept.                                                                                                                                                                                                                                                                                                   |
| `add_join`          | Joins a table to a layer by a code, and reports how many features found their row. The table's licence and attribution are required and joined to the layer's credit.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `remove_layer`      | Removes a layer: its files and its entries in the layer list and the themes — to add it again under the same name. The files of `_prepared/` are left in place.                                                                                                                                                                                                                                                                                                                                                                                                         |
| `set_style`         | Styles a layer: one symbol, categories read from the data (in colours given or a palette), graduated classes, or proportional symbols, with its legend label; `visible` sets whether it shows when the map opens; `label` writes a property on the map, with a halo, and warns under 4.5:1. An open preview is repainted at once, or reloaded for labels and computed styles.                                                                                                                                                                                           |
| `set_map`           | Names the map (its title, also printed on the PDF) and takes away or adds the button that downloads it as a PDF or a JPG image.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `set_basemap`       | Declares a basemap — tile template, MapLibre style, PMTiles archive, WMS or WMTS — with its label and its credit; the first one declared replaces the map's own. The address must be public `https:` without a key.                                                                                                                                                                                                                                                                                                                                                     |
| `set_view`          | Sets the area the map opens on: the bounds given, or the extent of the embedded data. A new profile opens on the whole world; `show_profile` reminds you until a view is set.                                                                                                                                                                                                                                                                                                                                                                                           |
| `set_itinerary`     | Lets the user of the map compute a route, by car, on foot, by bike or hiking: writes the routing module, its engine and modes, and the empty layer the route is drawn in. Creates the profile if there is none; called again, keeps the settings not given.                                                                                                                                                                                                                                                                                                             |
| `set_circuits`      | Makes the lines of a layer circuits: their card shows the details given (the first four in the popup, all of them in the side panel) and buttons to go to the start, to open the elevation profile and to be guided along the line. Needs the lines as GeoJSON, and `set_itinerary` first for the first and last buttons.                                                                                                                                                                                                                                               |
| `validate_profile`  | Validates one profile of the root against the schemas of this GeoLeaf version: errors and warnings, each with its file and JSON pointer; a layer without licence and attribution, and a layer whose features show nothing on a click or have no name, are warnings.                                                                                                                                                                                                                                                                                                     |
| `export_profile`    | Writes a profile ready to upload into `_export/<profile>/`: small linked data copied in when its licence allows, a README with every layer's credit, and an offline option.                                                                                                                                                                                                                                                                                                                                                                                             |
| `show_profile`      | Shows a profile on the preview map: an open preview reloads on it and reports its boot; otherwise the answer holds the address for you to open. An invalid profile never reaches the map.                                                                                                                                                                                                                                                                                                                                                                               |
| `diagnose_boot`     | What would stop a profile from booting: schema, plugins it needs, each source's status and CORS, and, given an instance page, its content policy and the type of its modules. With the preview open: features per layer, joins, errors, and a capture of the map.                                                                                                                                                                                                                                                                                                       |

Every tool that writes a profile compiles all of it first and writes nothing when it would be
invalid: the refusal says why. `prepare_data` takes steps from a closed list; it never runs code a
client sends.

`export_profile` refuses a layer without its licence and attribution, an address that carries a
key, and a copy that the layer's licence does not allow. A licence it does not know as open — an
unspecified one included — keeps the layer linked, and the answer and the README say so.
Its README marks a layer whose address the sources guide does not know: found on the web or
elsewhere, to check before publishing.

The map you publish is a page under the accessibility rules of its publisher (RGAA, WCAG), and
its content is yours: the cartographic rules resource says what the tools take care of and what
stays to check, and the export's README says it again. The PDF and the image the export button
makes are pictures of the map, which no screen reader reads; the list of features and their cards
carry the information. No tool claims a map conforms.

`set_itinerary` uses the public demonstration server of the engine unless `endpoint` names
another: it is meant for trials and light use, and the public OSRM server computes car routes only.
Changing `provider` without an `endpoint` drops the address of the previous engine.
`set_circuits` refuses vector tiles, FlatGeobuf and images, whose lines the map does not keep
whole. The elevation tiles of `dem` are read only with a credit. `recommend_sources` lists
worldwide ones under the `elevation` theme, with the `encoding` and `maxZoom` they need.

A source is called recommended only on a trial of ours, and only for a number of days after it:
the level is decided at the moment of the call, so an old installation never recommends a source
on a stale trial. The server never searches the web; when the guide has nothing that fits, it
tells the client to search only if it can, and to run `inspect_source` on what it finds.

Every tool that reaches the network goes through one guarded fetcher: `https:` only, no address
that resolves to a private, loopback or link-local range, each redirect checked again, bounded in
size and duration. A key in an address is masked in every answer.

The server never runs a command and never evaluates code. It reads and writes only under its root,
and judges each file on what it opened, not on its path: a symbolic link, a file with a second name
(a hard link, which may lead outside the root), a FIFO or a device is refused; a file is never
written in place, but written whole beside it and then renamed over it, so a link standing at its
name is replaced, never written through. Every file opened is checked to sit under the root — under
Linux by the path of its descriptor, elsewhere by the entry at its path — and each folder is checked
again before a rename or a removal in it. A folder the server removes (the previous export, under
`_export/`) is removed one entry at a time, never by a recursive removal: each entry is read
without following it, a link is refused, and the folder that holds it is checked again before the
entry goes. Node has no `openat`, so these checks narrow a race but do not close it: a folder
swapped for a link in the instant between a check and the system call can still send a rename or
the removal of one file outside — one per swap, never a whole folder —, and under macOS and
Windows an open too. **The root must not be writable by anyone but you while the server runs** —
not a folder shared with other users, not a synced folder another machine writes into.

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
fewer than 12 distinct characters, or one holding a space, a control character or a non-ASCII
character, is refused at launch. Treat it as
a password: whoever holds it can call every tool, writing ones included.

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

The page only answers its own origin: a request that names another `Host`, comes from another
page, or lacks the session secret is refused before its body is read. A client that sends its
request slowly is cut off within seconds, and the page's messages are bounded in rate, in size and
against a schema; a text too long is cut rather than refused. A profile that needs a plugin the
page does not hold is refused, with its name.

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
