#!/usr/bin/env node
/*!
 * GeoLeaf Core — the `geoleaf-sw-precache` command
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The command line of `sw-precache.mjs`. Exit code 0 when the worker was filled, 1 when it was
 * refused, 2 when the command itself is wrong.
 */

import { parseArgs } from "node:util";
import { SwPrecacheError, precache } from "./sw-precache.mjs";

const USAGE = `Usage: geoleaf-sw-precache <dir> [options]

Fills the pre-cache list of <dir>/sw-core.js with the files of <dir>.

  --worker <name>    the worker's file name (default: sw-core.js)
  --asset <url>      a file to keep at install; repeat it. Replaces the derived list
  --exclude <path>   a file or a directory to leave out of the derived list; repeat it
  --lazy <url>       a file to keep only when a zone is prepared offline; repeat it
  --help             this text
`;

/** What the command line asks for, or `null` with the reason why it cannot be read. */
function parse() {
    try {
        return parseArgs({
            allowPositionals: true,
            options: {
                worker: { type: "string" },
                asset: { type: "string", multiple: true },
                exclude: { type: "string", multiple: true },
                lazy: { type: "string", multiple: true },
                help: { type: "boolean" },
            },
        });
    } catch (error) {
        console.error(`geoleaf-sw-precache: ${error.message}\n`);
        return null;
    }
}

const args = parse();
if (args?.values.help) {
    process.stdout.write(USAGE);
} else if (args?.positionals.length !== 1) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
} else {
    const { worker, asset, exclude, lazy } = args.values;
    try {
        const result = precache({
            dir: args.positionals[0],
            ...(worker !== undefined && { worker }),
            ...(asset !== undefined && { assets: asset }),
            ...(exclude !== undefined && { exclude }),
            ...(lazy !== undefined && { lazyAssets: lazy }),
        });
        console.info(
            `${result.worker}: ${result.assets.length} file(s) kept at install, ` +
                `${result.lazyAssets.length} on demand, cache version +${result.fingerprint}`
        );
    } catch (error) {
        if (!(error instanceof SwPrecacheError)) throw error;
        console.error(`geoleaf-sw-precache: ${error.code} — ${error.message}`);
        process.exitCode = 1;
    }
}
