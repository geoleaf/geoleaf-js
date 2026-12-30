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
import type { BrowserContext, Page, Request } from "@playwright/test";
import type { EarlyWin, PluginsApi, Win } from "./page-api.js";
import { deployedFile } from "./reference-profile.js";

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

export const TYPES: Record<string, string> = {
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

/** The media type of a file, by its extension. */
export function typeOf(name: string): string {
    return TYPES[path.extname(name)] ?? "application/octet-stream";
}

export interface Answer {
    status?: number;
    body: string | Buffer;
    contentType?: string;
}

export type Overlay = (
    pathname: string,
    request: Request
) => Answer | null | Promise<Answer | null>;

/** `globalThis` with the violations the init script records. */
type CspWindow = typeof globalThis & { __glCspViolations?: string[] };

/** The members of `GeoLeaf` the studio's specs wait for and call. */
interface MapProbeApi {
    Core?: { getMap?: () => unknown };
}
interface StudioApi extends PluginsApi {
    Studio: { open(): unknown };
}

/**
 * Serves `deploy-local` from disk under `origin`, an overlay answering first; every other origin
 * is refused, so tiles and third parties never leave the host.
 *
 * @param origin - The origin the page is served from.
 * @param overlay - Answers a request before the disk; `null` lets the disk answer.
 */
export async function serveWorkstation(
    context: BrowserContext,
    origin: string,
    overlay?: Overlay
): Promise<void> {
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
        let file = deployedFile(path.basename(WORKSTATION_ROOT), pathname);
        if (pathname.endsWith("/")) file = path.join(file, "index.html");
        if (
            !file.startsWith(path.dirname(WORKSTATION_ROOT)) ||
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
 * @returns Reads the violations so far, as
 *   `<directive> ← <blocked URI>`.
 */
export async function watchCsp(page: Page): Promise<() => Promise<string[]>> {
    await page.addInitScript(() => {
        const seen: string[] = [];
        (globalThis as CspWindow).__glCspViolations = seen;
        document.addEventListener("securitypolicyviolation", (e) =>
            seen.push(`${e.violatedDirective} ← ${e.blockedURI || "inline"}`)
        );
    });
    return () => page.evaluate(() => [...((globalThis as CspWindow).__glCspViolations ?? [])]);
}

/** Waits for the application's map. */
export async function waitForMap(page: Page): Promise<void> {
    await page.waitForFunction(
        () => (globalThis as EarlyWin<MapProbeApi>).GeoLeaf?.Core?.getMap?.(),
        null,
        { timeout: 60_000 }
    );
    await page
        .locator("#gl-loader")
        .waitFor({ state: "hidden", timeout: 60_000 })
        .catch(() => {});
}

/** Loads the studio and opens its window. */
export async function openStudio(page: Page): Promise<void> {
    await page.evaluate(() => (globalThis as Win<StudioApi>).GeoLeaf.plugins.load("studio"));
    await page.evaluate(() => (globalThis as Win<StudioApi>).GeoLeaf.Studio.open());
    await page.locator(".gl-studio").waitFor({ state: "visible" });
}
