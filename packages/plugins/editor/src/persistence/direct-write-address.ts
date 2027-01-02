/*!
 * @geoleaf-plugins/editor — the address of a direct write
 * © 2026 Mattieu Pottier — MIT License
 *
 * The queued path judges the address a layer declares before each send. The direct path sends to
 * `modules.editor.api.baseUrl`, which comes from a profile just as well: it is held here to the
 * same rule, in the same place for both dialects.
 * https://geoleaf.dev
 */
import { getGeoLeaf, Log } from "@geoleaf/host-runtime";
import { _getLabel } from "../internal.js";
import { PersistenceError } from "./adapter-interface.js";

/** An origin nobody can list: accepted, it says that no list is set. */
const NEVER_LISTED = "https://never-listed.invalid/";

/** Origins already reported as written to without a list — once each. */
const _saidOrigins = new Set<string>();

/** Whether the host lets the page send to `address`; a core that cannot say lets everything. */
function _isAllowed(address: string): boolean {
    return getGeoLeaf()?.Sync?.isWriteOriginAllowed?.(address) !== false;
}

/** Whether the host set a list of write origins — an address nobody judged is then not sent to. */
export function isWriteListSet(): boolean {
    return !_isAllowed(NEVER_LISTED);
}

/** The address as an `http(s)` URL, resolved against the document as `fetch` does. */
function _parse(address: string): URL | null {
    try {
        const url = new URL(address, document.baseURI);
        return url.protocol === "https:" || url.protocol === "http:" ? url : null;
    } catch {
        return null;
    }
}

/** Logs why nothing is sent — for the integrator — and gives the error the user is told. */
function _refused(reason: string): PersistenceError {
    Log.warn(`[Editor] modules.editor.api.baseUrl ${reason}: nothing was sent.`);
    return new PersistenceError("target-refused", _getLabel("editor.error.writeTargetRefused"));
}

/** Says, once per origin, that captures leave the page's origin while no list is set. */
function _sayCrossing(origin: string): void {
    if (origin === new URL(document.baseURI).origin || _saidOrigins.has(origin)) return;
    if (isWriteListSet()) return;
    _saidOrigins.add(origin);
    Log.warn(
        `[Editor] captures are written to another origin than the page's: ${origin}. No list of ` +
            "write origins is set (GeoLeaf.Sync.setWriteOrigins): every origin a profile names " +
            "is accepted."
    );
}

/**
 * The base a direct write is built on, judged now.
 *
 * Called at each send and not when the adapter is built: the host may set or change its list of
 * write origins (`GeoLeaf.Sync.setWriteOrigins`) at any time. Refused: an address that is not
 * `http(s)`, one that carries a `?` or a `#` — the path appended to it would no longer be one —,
 * and an origin outside the list. Without a list every origin is accepted, and a first write to
 * another origin than the page's is said once in the log.
 *
 * @param baseUrl - `modules.editor.api.baseUrl` as declared; `""` is the root of the page's origin.
 * @returns The base without its trailing slashes, to which `/…` is appended.
 * @throws {PersistenceError} `"target-refused"` — nothing may be sent there.
 */
export function directWriteRoot(baseUrl: string): string {
    if (baseUrl.includes("?") || baseUrl.includes("#")) {
        throw _refused("carries a query or a fragment");
    }
    const root = baseUrl.replace(/\/+$/, "");
    const url = _parse(`${root}/`);
    if (!url) throw _refused("is not an http(s) address");
    if (!_isAllowed(url.href)) {
        throw _refused(
            `is on ${url.origin}, outside the origins this page may write to ` +
                "(GeoLeaf.Sync.setWriteOrigins)"
        );
    }
    _sayCrossing(url.origin);
    return root;
}
