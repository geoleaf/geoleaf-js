"use strict";
/**
 * Serves one deploy variant for the `ports` target of the suite, with the bench profile laid
 * over it at `/profiles/_banc/`.
 *
 * The bench is compiled beside the variants (`deploy/bench/<variant>/`), so that the folder of a
 * deliverable never contains it; the `nginx` target maps it the same way
 * (`docker/nginx.dev.conf`). Started by `playwright.config.js`, never by hand.
 *
 * Usage: node scripts/e2e-serve-variant.cjs <core|full|coverage> <port>
 */
const path = require("node:path");
const { createServer } = require("http-server");
const serveFolder = require("http-server/lib/core");

const { BENCH_DIR } = require("./lib/bench-dir.cjs");

const DEPLOY = path.resolve(__dirname, "../deploy");
const BENCH_URL = "/profiles/_banc";

const [variant = "core", port = "8766"] = process.argv.slice(2);
// The coverage variant is a copy of the core one: it reads the same bench.
const benchOf = variant === "coverage" ? "core" : variant;

/**
 * Revalidate every time, but never `no-store`: Chromium does not end a `no-store` response whose
 * body the page leaves unread, so a wait for the network to settle never returns.
 */
const MAX_AGE = 0;

const bench = serveFolder({
    root: path.join(DEPLOY, BENCH_DIR, `deploy-${benchOf}`),
    baseDir: BENCH_URL,
    cache: MAX_AGE,
    cors: true,
    showDir: false,
});

createServer({
    root: path.join(DEPLOY, `deploy-${variant}`),
    cache: MAX_AGE,
    cors: true,
    before: [
        /**
         * @param {import("node:http").IncomingMessage} req - The request.
         * @param {import("node:http").ServerResponse & { emit(event: "next"): boolean }} res - Its response.
         */
        (req, res) => {
            if (req.url?.startsWith(`${BENCH_URL}/`)) bench(req, res);
            else res.emit("next");
        },
    ],
    // Loopback only: `cors: true` and no credentials make this a server for the suite, never for
    // the network the machine sits on. IPv4, which every client tries for `localhost`.
}).listen(Number(port), "127.0.0.1");
