/*!
 * GeoLeaf plugin for Claude — starts the GeoLeaf MCP server
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

// The server writes in one folder and nowhere else. A plugin cannot name the user's home folder in
// its configuration, so this file does: the maps go in `GeoLeaf`, created at the first start.
//
// It runs the package installed with the plugin. `npx` would download it again at the first start,
// and an interrupted download would leave a cache that no longer starts.

import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MINIMUM_NODE = 22;

const major = Number(process.versions.node.split(".")[0]);
if (major < MINIMUM_NODE) {
    // Standard output carries the protocol: what is said to a person goes to standard error.
    process.stderr.write(
        `GeoLeaf needs Node.js ${MINIMUM_NODE} or later, found ${process.versions.node}: https://nodejs.org\n`
    );
    process.exit(1);
}

const root = join(homedir(), "GeoLeaf");
mkdirSync(root, { recursive: true });

// Imported after the check: an older Node would fail on the package before saying why.
const { startServer } = await import("@geoleaf/mcp");
await startServer(["--root", root]);
