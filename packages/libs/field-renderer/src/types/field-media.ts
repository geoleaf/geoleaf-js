/*!
 * @geoleaf/field-renderer — shared image upload & lightbox
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 *
 * `gallery` (multi) and `image` (single) carried byte-identical copies of the
 * accepted-MIME table, the lightbox overlay and the upload call. They live here
 * once.
 * https://geoleaf.dev
 */
import { getGeoLeaf } from "@geoleaf/host-runtime";
import { applyCssText } from "../dom.js";
import { safeUrl } from "../sanitize.js";
import { _el } from "../helpers.js";

/** MIME types accepted by both image fields. */
export const ACCEPTED_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Value of the `accept` attribute on the file inputs. */
export const ACCEPTED_ACCEPT = ACCEPTED_MIME.join(",");

/**
 * Object URLs minted by this module, or answered by the host's preview resolver.
 *
 * `safeUrl()` whitelists http/https/data:<image> only — `blob:` is NOT in it.
 * Running a freshly created object URL through it would return "" and wipe the
 * preview of the file the user just picked, on every profile without an
 * `uploadEndpoint`. These URLs are ours and same-origin by construction, so
 * they are allowed explicitly rather than by loosening the whitelist.
 *
 * 🛑 THE HOST'S ARE ALLOWED THE SAME WAY, AND FOR A LONG TIME THEY WERE NOT. A host that
 * keeps a capture answers its token with an object URL on the stored file — the only thing
 * it can answer. That URL went through `safeUrl()` like a value read from data and came out
 * empty: the preview of every photo waiting for its upload was a blank strip. See
 * {@link _resolveImageSrc} for what is admitted, and why it stays narrow.
 */
const _ownObjectUrls = new Set<string>();

/** Creates a local preview URL and records it as trusted. */
export function _createObjectUrl(file: Blob): string {
    const url = URL.createObjectURL(file);
    _ownObjectUrls.add(url);
    return url;
}

/**
 * Protocol-checked value for an `img.src`.
 * Returns "" for anything outside the whitelist, except our own object URLs.
 *
 * @param url - Raw URL, typically read from a GeoJSON property (user data).
 */
export function _safeImageSrc(url: string): string {
    if (_ownObjectUrls.has(url)) return url;
    return safeUrl(url);
}

/**
 * Opens a full-screen overlay showing the image, dismissed on click.
 * The source is protocol-checked here so every call site is covered.
 */
export function _openLightbox(src: string): void {
    const safeSrc = _safeImageSrc(src);
    if (!safeSrc) return;
    const overlay = _el("div", "gl-lightbox");
    // The z-index is the stylesheet's (`.gl-lightbox`), repeated here because an inline value
    // wins over it: at 9999 the photo opened BEHIND the form, whose overlay sits at 10000.
    applyCssText(
        overlay,
        "position:fixed;inset:0;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;z-index:var(--gl-z-window,1049);cursor:zoom-out"
    );
    const img = _el("img");
    img.src = safeSrc;
    applyCssText(img, "max-width:90vw;max-height:90vh;object-fit:contain;border-radius:4px");
    overlay.appendChild(img);
    overlay.addEventListener("click", () => overlay.remove());
    document.body.appendChild(overlay);
}

/**
 * How an image is really uploaded.
 *
 * @param file     - File, already validated and compressed by the caller.
 * @param endpoint - POST endpoint configured on the field.
 * @returns the URL under which the image is now readable.
 */
export type ImageUploadStrategy = (
    file: File,
    /**
     * The field's `uploadEndpoint`, or `null` when it declared none.
     *
     * ⚠️ `null` is a REAL case, not a defensive one: four shipped layers carry a
     * `widget: "image"` with no endpoint. The library used to answer it with an object URL
     * written into the attribute — a value that dies with the document, so the photo was
     * gone at the next reload and anything sent to a server designated nothing. A host
     * strategy is given the case so it can keep the file instead.
     */
    endpoint: string | null,
    /** Schema path of the field, so a host can tie the stored file back to it. */
    fieldPath?: string
) => Promise<string>;

let _strategy: ImageUploadStrategy | null = null;

/**
 * Replaces how the `image` and `gallery` components upload.
 *
 * 🛑 **THIS INJECTION POINT REPLACES A 229-LINE DUPLICATION.** `addpoi` got
 * the same result by registering a substitute component (`"addpoi-image"`)
 * and remapping the `image` type onto it: **229 lines to change 4 calls**, of
 * which ~225 reimplemented the preview, the viewer, the drop zone and the
 * remove button the base component (239 lines) already carries. A host
 * needing another transport does not need another component.
 *
 * ⚠️ **One strategist at a time, and that is deliberate.** Two hosts each
 * setting one would give themselves a result depending on load order — the
 * defect class just handled on the `Sync` seam. The last call wins, and it
 * wins **explicitly**: it is the host's job to know whether it is alone.
 *
 * @param fn - The strategy, or `null` to return to the default multipart `fetch`.
 *
 * @example
 * ```ts
 * setImageUploadStrategy(async (file, endpoint) => {
 *     try { return await postToServer(file, endpoint); }
 *     catch { return await storeOffline(file); }
 * });
 * ```
 */
export function setImageUploadStrategy(fn: ImageUploadStrategy | null): void {
    _strategy = fn;
}

/**
 * Turns a host-specific value into something an `<img>` can display, or `null`.
 *
 * The counterpart of {@link ImageUploadStrategy}: a host that answers an upload with an
 * opaque token — because the file is only stored locally so far — must also be able to
 * render it, and only the host can read its own store.
 */
export type ImagePreviewResolver = (value: string) => Promise<string | null>;

let _previewResolver: ImagePreviewResolver | null = null;

/**
 * Registers how to display a value the host's upload strategy returned.
 *
 * @param fn - The resolver, or `null` to display values as-is.
 * @example
 * ```ts
 * setImagePreviewResolver(async (token) => blobUrlFor(token));
 * ```
 */
export function setImagePreviewResolver(fn: ImagePreviewResolver | null): void {
    _previewResolver = fn;
}

/**
 * Resolves a stored value to a displayable, protocol-checked `img.src`.
 *
 * ⚠️ Falls back to the value itself, so an ordinary server URL needs no resolver and the
 * absence of one is not an outage. An object URL the resolver answers is displayed as it is.
 *
 * @param value - The value held by the field.
 * @returns a safe `src`, or `""` when nothing can be displayed.
 */
export async function _resolveImageSrc(value: string): Promise<string> {
    if (!value) return "";
    const resolved = _previewResolver ? await _previewResolver(value) : null;
    // ⚠️ ONLY `blob:`, AND ONLY FROM THE RESOLVER. An object URL designates an object this
    // very document created and nothing else, and this module only ever puts it in an
    // `<img>`: admitting it opens no scheme a value from data could exploit. Anything else
    // the resolver answers, and the value itself when it answers nothing, is protocol-checked
    // as before — the whitelist is not loosened.
    if (resolved?.startsWith("blob:")) _ownObjectUrls.add(resolved);
    return _safeImageSrc(resolved ?? value);
}

/**
 * Opens the lightbox on a value that may need resolving first.
 *
 * @param value - The value held by the field.
 */
export async function _openLightboxResolved(value: string): Promise<void> {
    const src = await _resolveImageSrc(value);
    if (src) _openLightbox(src);
}

/** An origin nobody can list: refused, it says that the host set a list. */
const NEVER_LISTED = "https://never-listed.invalid/";

/** Whether the host lets the page send to `address`; a core that cannot say lets everything. */
function _isAllowed(address: string): boolean {
    return getGeoLeaf()?.Sync?.isWriteOriginAllowed?.(address) !== false;
}

/**
 * POSTs the file as multipart/form-data and returns the stored URL.
 *
 * Delegates to the host-set strategy when there is one; otherwise, multipart `fetch` — refused
 * when the endpoint is outside the origins the host lists (`GeoLeaf.Sync.setWriteOrigins`). With
 * such a list, a redirection fails the upload: the address it names was judged by nobody.
 *
 * @param file      - File to upload.
 * @param endpoint  - POST endpoint; response must be JSON `{ url: string }`. `null` when the
 *   field declared none, in which case the built-in path falls back to a local object URL —
 *   a host strategy is expected to do better, and the editor's does.
 * @param fieldPath - Schema path of the field, forwarded to the host strategy.
 * @returns the stored URL; the promise **rejects** when the transport fails, or when the
 *   server's answer names no URL, or when the endpoint is refused: nothing is sent then.
 */
export async function _uploadFile(
    file: File,
    endpoint: string | null,
    fieldPath?: string
): Promise<string> {
    if (_strategy) return _strategy(file, endpoint, fieldPath);
    if (!endpoint) return _createObjectUrl(file);
    if (!_isAllowed(endpoint)) {
        throw new Error("Upload refused: the endpoint is outside the listed write origins");
    }
    const form = new FormData();
    form.append("file", file);
    const init: RequestInit = { method: "POST", body: form };
    if (!_isAllowed(NEVER_LISTED)) init.redirect = "error";
    const res = await fetch(endpoint, init);
    if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}`);
    return _answeredUrl(await res.json());
}

/**
 * The URL an upload's answer names.
 *
 * A 200 that names no file is a failed upload: resolved, it stored `undefined` as the field's
 * value and the form reported a success.
 */
function _answeredUrl(data: unknown): string {
    const url: unknown =
        typeof data === "object" && data !== null && "url" in data ? data.url : undefined;
    if (typeof url !== "string" || url.length === 0) {
        throw new Error("Upload failed: the server answered no URL");
    }
    return url;
}

/**
 * Checks the DECLARED MIME type, then the size — the refusal that needs no byte read. The content
 * is judged afterwards, by `compressToFit`.
 *
 * @returns An i18n error key, or null when the file is acceptable.
 */
export function _validateFile(file: File, maxSizeMb: number): string | null {
    if (!ACCEPTED_MIME.includes(file.type)) return "form.error.imageType";
    if (file.size > maxSizeMb * 1024 * 1024) return "form.error.imageSize";
    return null;
}
