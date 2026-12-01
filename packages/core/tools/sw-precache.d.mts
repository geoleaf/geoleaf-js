/*!
 * GeoLeaf Core — fills the service worker's pre-cache list
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Fills the pre-cache list of `sw-core.js`, for an application built outside this repository.
 * Node only. See the PWA page of the documentation for the whole recipe.
 */

/**
 * Why a worker was not filled:
 *
 * - `WORKER_MISSING` — no worker at the root of the directory;
 * - `MARKER_MISSING` — the file is not the `sw-core.js` of this version of the package;
 * - `ALREADY_FILLED` — it was filled before: copy it again from the package;
 * - `SHELL_NOT_LISTED` — `index.html` is not in the list, and no navigation would work offline;
 * - `FILE_MISSING` — a listed URL is not a file of the directory.
 */
export type SwPrecacheErrorCode =
    "WORKER_MISSING" | "MARKER_MISSING" | "ALREADY_FILLED" | "SHELL_NOT_LISTED" | "FILE_MISSING";

/** A refusal: `code` names it, the message says what to do. Nothing is written. */
export declare class SwPrecacheError extends Error {
    readonly name: "SwPrecacheError";
    readonly code: SwPrecacheErrorCode;
    /**
     * @param code - What was refused.
     * @param message - Why, and what to do.
     */
    constructor(code: SwPrecacheErrorCode, message: string);
}

/** What {@link patchServiceWorker} writes in a worker. */
export interface ServiceWorkerPatch {
    /** The files kept at install, as the page requests them — query included. */
    readonly assets: readonly string[];
    /** The files kept only when the user prepares a zone for offline use. Default: none. */
    readonly lazyAssets?: readonly string[];
    /** The suffix of the cache version — see {@link fingerprint}. */
    readonly fingerprint: string;
}

/** What {@link precache} is given. */
export interface PrecacheOptions {
    /** The directory the application is served from. */
    readonly dir: string;
    /** The worker's file name, at the root of `dir`. Default: `"sw-core.js"`. */
    readonly worker?: string;
    /**
     * The files to keep at install, as the page requests them. Default: every file under `dir`,
     * minus the worker, `lazyAssets`, `exclude`, the hidden files, `.map`, `.gz` and `.br`.
     */
    readonly assets?: readonly string[];
    /**
     * Left out of the derived list: a string is a file, or a directory and everything under it; a
     * pattern is tested against the path. Not read when `assets` is given.
     */
    readonly exclude?: ReadonlyArray<string | RegExp>;
    /** The files of what the application loads on demand: kept when the user prepares a zone. */
    readonly lazyAssets?: readonly string[];
}

/** What {@link precache} wrote. */
export interface PrecacheResult {
    /** The path of the worker. */
    readonly worker: string;
    readonly assets: readonly string[];
    readonly lazyAssets: readonly string[];
    readonly fingerprint: string;
}

/**
 * A fingerprint of a list of files and of their content, for the cache version: the same tree
 * gives the same version, so a deployment that changes nothing purges nothing.
 *
 * @param dir - The directory the URLs are relative to.
 * @param assets - The URLs, in order.
 * @returns Twelve hexadecimal characters.
 * @throws {@link SwPrecacheError} `FILE_MISSING`.
 */
export declare function fingerprint(dir: string, assets: readonly string[]): string;

/**
 * Fills a worker's source with its two lists and its cache version. Pure: nothing is read nor
 * written.
 *
 * @param source - The source of `sw-core.js`, as the package ships it.
 * @param patch - What to write in it.
 * @returns The worker to deploy.
 * @throws {@link SwPrecacheError} `SHELL_NOT_LISTED`, `ALREADY_FILLED` or `MARKER_MISSING`.
 */
export declare function patchServiceWorker(source: string, patch: ServiceWorkerPatch): string;

/**
 * Fills the worker of a built application, in place.
 *
 * @param options - Where, and what.
 * @returns What was written.
 * @throws {@link SwPrecacheError} Nothing is written then.
 *
 * @example
 * ```ts
 * import { precache } from "@geoleaf/core/sw-precache";
 *
 * const { assets } = precache({ dir: "dist", exclude: ["profiles"] });
 * console.log(`${assets.length} files kept at install`);
 * ```
 */
export declare function precache(options: PrecacheOptions): PrecacheResult;
