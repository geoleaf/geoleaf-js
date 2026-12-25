/*!
 * GeoLeaf plugin for Claude — starts the GeoLeaf MCP server
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// The server writes in one folder and nowhere else. A plugin cannot name the user's home folder in
// its configuration, so this file does: the maps go in `GeoLeaf`, created at the first start
// (`maps-folder.mjs` — readable by its owner alone, and never a link).
//
// It runs the package installed with the plugin. `npx` would download it again at the first start,
// and an interrupted download would leave a cache that no longer starts.

import { homedir } from "node:os";

import { prepareMapsFolder } from "./maps-folder.mjs";

const MINIMUM_NODE = 22;

const major = Number(process.versions.node.split(".")[0]);
if (major < MINIMUM_NODE) {
    // Standard output carries the protocol: what is said to a person goes to standard error.
    process.stderr.write(
        `GeoLeaf needs Node.js ${MINIMUM_NODE} or later, found ${process.versions.node}: https://nodejs.org\n`
    );
    process.exit(1);
}

let root;
try {
    root = prepareMapsFolder(homedir());
} catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
}

// Imported after the check: an older Node would fail on the package before saying why.
const { startServer } = await import("@geoleaf/mcp");
await startServer(["--root", root]);
