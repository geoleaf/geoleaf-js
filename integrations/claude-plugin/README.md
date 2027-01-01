# GeoLeaf for Claude

Make an interactive web map by describing it. Ask Claude for "a map of the population of each
region of France": it finds open data, writes the map, checks it, and gives you a link that opens it
in your browser.

## Install

In Claude Code:

```text
/plugin install geoleaf --marketplace geoleaf/geoleaf-js
```

It needs [Node.js](https://nodejs.org) 22 or later, and works in Claude Code and in Cowork on your
computer. Claude on the web and on a phone cannot start a program on your computer, so the maps
cannot be made from there.

## What it runs, reads and sends

- **It runs** one program on your computer, the [GeoLeaf MCP server](https://www.npmjs.com/package/@geoleaf/mcp),
  version 0.7.1, installed from npm with the plugin. The server runs no other command.
- **It writes** in one folder, `GeoLeaf`, in your home folder, created at the first start and
  readable by you alone (a folder you already have keeps its permissions). It reads and writes
  nowhere else, and it refuses to start if `GeoLeaf` is a link to another place.
- **It fetches** over `https` the data addresses that Claude hands to its tools, to inspect them,
  copy them or check them. It sends no file and no account with them.
- **It looks for photos** when your map needs some: the coordinates of the places go to
  [Wikimedia Commons](https://commons.wikimedia.org), then to [Panoramax](https://panoramax.fr). The
  photos stay there, and the map shows them from there.
- **It shows** the map on a page served by your computer (`127.0.0.1`). The page reads the map's
  data and background from their producers, who see your IP address as for any web page.
- **It sends nothing to GeoLeaf**: no account, no key, no usage statistics.

Your request itself goes to Claude, under the terms of your Claude account.

## Privacy Policy

[The privacy policy](https://www.geoleaf.dev/politique-confidentialite.html#mcp) covers the plugin and
the server, with a summary in English. The maps stay in the `GeoLeaf` folder until you delete them.

## Data credits

Each layer keeps the licence and the attribution of its producer, shown on the map. Check the
licence before you publish a map.

## More

- [Documentation of the server and its tools](https://github.com/geoleaf/geoleaf-js/tree/main/packages/mcp)
- [Questions and problems](https://github.com/geoleaf/geoleaf-js/issues)
- [GeoLeaf](https://geoleaf.dev), the open-source mapping library, MIT
