// @ts-check
/**
 * Where the specs that speak to a REAL backend get their origin and write token from.
 *
 * Two sources, in this order:
 *
 *   1. `GEOLEAF_BENCH_TOKEN`, set by `scripts/run-backend-contract.cjs` for the bench it
 *      mounts. It travels in the environment because the file below belongs to the
 *      workstation: that script used to write its one-hour token there and never gave the
 *      original back, so the local variant was served a bootstrap aimed at a stopped bench.
 *   2. `apps/geoleaf-app/connector.local.js`, git-ignored, READ here and never written.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Origin and token of the proof backend.
 *
 * A token without an origin is refused rather than completed from the file: the two would
 * then designate different servers.
 * @returns {{ baseUrl: string, token: string } | null} `null` when neither source exists.
 */
export function readDevConnector() {
    const benchToken = process.env.GEOLEAF_BENCH_TOKEN;
    if (benchToken) {
        const baseUrl = process.env.GEOLEAF_BENCH_BASE_URL;
        if (!baseUrl) throw new Error("GEOLEAF_BENCH_TOKEN is set without GEOLEAF_BENCH_BASE_URL");
        return { baseUrl, token: benchToken };
    }
    const p = path.join(ROOT, "apps", "geoleaf-app", "connector.local.js");
    if (!fs.existsSync(p)) return null;
    const src = fs.readFileSync(p, "utf-8");
    const token = src.match(/["'](ey[A-Za-z0-9._-]{20,})["']/)?.[1];
    const url = src.match(/baseUrl:\s*["']([^"']+)["']/)?.[1];
    return token && url ? { baseUrl: url, token } : null;
}
