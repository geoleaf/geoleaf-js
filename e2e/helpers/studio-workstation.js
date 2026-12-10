// @ts-check
/**
 * The studio's specs serve the workstation variant FROM DISK.
 *
 * The studio ships in `deploy-local` alone, which CI never builds (`npm run build:deploy:local`).
 * Each spec serves that variant under a host no request leaves — no server, no vhost — and lays
 * its own answers over the files on disk: a profile read from an exported archive, a server that
 * keeps what the studio publishes. Without the variant a spec skips and says so
 * ({@link hasStudio}).
 */

import fs from "node:fs";
import path from "node:path";

/** The workstation variant on disk. */
export const WORKSTATION_ROOT = path.resolve("deploy/deploy-local");

/** Whether the variant is built and carries the studio. */
export const hasStudio =
    fs.existsSync(path.join(WORKSTATION_ROOT, "dist")) &&
    fs
        .readdirSync(path.join(WORKSTATION_ROOT, "dist"), { recursive: true })
        .some((f) => String(f).includes("geoleaf-studio"));

/** Why a studio spec skips. */
export const NO_STUDIO = "the studio ships in deploy-local only — run `npm run build:deploy:local`";

/** @type {Record<string, string>} */
export const TYPES = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".woff2": "font/woff2",
    ".geojson": "application/geo+json",
    ".fgb": "application/octet-stream",
};

/**
 * The media type of a file, by its extension.
 *
 * @param {string} name
 * @returns {string}
 */
export function typeOf(name) {
    return TYPES[path.extname(name)] ?? "application/octet-stream";
}

/**
 * @typedef {{ status?: number, body: string | Buffer, contentType?: string }} Answer
 * @typedef {(pathname: string, request: import("@playwright/test").Request) =>
 *   Answer | null | Promise<Answer | null>} Overlay
 */

/**
 * Serves `deploy-local` from disk under `origin`, an overlay answering first; every other origin
 * is refused, so tiles and third parties never leave the host.
 *
 * @param {import("@playwright/test").BrowserContext} context
 * @param {string} origin - The origin the page is served from.
 * @param {Overlay} [overlay] - Answers a request before the disk; `null` lets the disk answer.
 */
export async function serveWorkstation(context, origin, overlay) {
    await context.route(`${origin}/**`, async (route) => {
        const request = route.request();
        const pathname = decodeURIComponent(new URL(request.url()).pathname);
        const answer = overlay ? await overlay(pathname, request) : null;
        if (answer) {
            return route.fulfill({
                status: answer.status ?? 200,
                body: answer.body,
                contentType: answer.contentType ?? typeOf(pathname),
            });
        }
        let file = path.join(WORKSTATION_ROOT, pathname);
        if (pathname.endsWith("/")) file = path.join(file, "index.html");
        if (
            !file.startsWith(WORKSTATION_ROOT) ||
            !fs.existsSync(file) ||
            fs.statSync(file).isDirectory()
        ) {
            return route.fulfill({ status: 404, body: "" });
        }
        return route.fulfill({ body: fs.readFileSync(file), contentType: typeOf(file) });
    });
    await context.route(
        (url) => url.origin !== origin,
        (route) => route.abort()
    );
}

/**
 * Records every Content-Security-Policy violation the page reports, from the first script on.
 *
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<() => Promise<string[]>>} Reads the violations so far, as
 *   `<directive> ← <blocked URI>`.
 */
export async function watchCsp(page) {
    await page.addInitScript(() => {
        const seen = /** @type {string[]} */ ([]);
        /** @type {any} */ (globalThis).__glCspViolations = seen;
        document.addEventListener("securitypolicyviolation", (e) =>
            seen.push(`${e.violatedDirective} ← ${e.blockedURI || "inline"}`)
        );
    });
    return () => page.evaluate(() => [.../** @type {any} */ (globalThis.__glCspViolations ?? [])]);
}

/**
 * Waits for the application's map.
 *
 * @param {import("@playwright/test").Page} page
 */
export async function waitForMap(page) {
    await page.waitForFunction(
        () => /** @type {any} */ (globalThis).GeoLeaf?.Core?.getMap?.(),
        null,
        { timeout: 60_000 }
    );
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 60_000 })
        .catch(() => {});
}

/**
 * Loads the studio and opens its window.
 *
 * @param {import("@playwright/test").Page} page
 */
export async function openStudio(page) {
    await page.evaluate(() => /** @type {any} */ (globalThis).GeoLeaf.plugins.load("studio"));
    await page.evaluate(() => /** @type {any} */ (globalThis).GeoLeaf.Studio.open());
    await page.locator(".gl-studio").waitFor({ state: "visible" });
}
