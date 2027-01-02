/*!
 * @geoleaf-plugins/editor — Offline-capable image upload
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The "stateful" half of the image chain, absorbed from `addpoi`.
 *
 * The **pure** half — adaptive compression and resizing — lives in
 * `@geoleaf/field-renderer` (`types/image-compress.ts`), which applies it
 * before calling the transport. This module is that transport: it tries the
 * network, and **falls back to local storage** when the network is missing. It
 * pulls IndexedDB, which a field-rendering library has no business knowing how
 * to do.
 *
 * 🛑 **IT PLUGS IN BY STRATEGY, NOT COMPONENT OVERRIDE.** `addpoi` registered
 * an `"addpoi-image"` of **229 lines to change 4 calls**, of which ~225
 * re-implemented a component `field-renderer` already carries.
 * `setImageUploadStrategy` replaces all of it.
 */
import { isWriteListSet } from "./direct-write-address.js";
import { Log, fetchWithTimeout, getGeoLeaf, isUnknownRecord } from "@geoleaf/host-runtime";
import { setImageUploadStrategy, setImagePreviewResolver } from "@geoleaf/field-renderer";
import { reconcileDeliveredImage } from "./image-reconcile.js";

/**
 * The core's image store, read at call time — the plugin does not depend on `offline-ui`.
 *
 * A `Pick` of `GeoLeafStorageDB`, the declaration `@geoleaf/core` publishes for
 * `GeoLeaf.Storage.DB`, where each relay is typed from the engine itself.
 *
 * ⚠️ **It was an interface written here, and it lied once.** It declared the `status` of
 * `updateImageUploadStatus` as a `string`; the core reads `status.uploaded` and `status.url`,
 * and this plugin passed the literal `"uploaded"`. `("uploaded").uploaded` is `undefined`, so
 * the record came back written as still pending and the server URL was never stored — the
 * same photo left again on every reconnection and every boot, and the purge found nothing to
 * reclaim, forever. A view declared locally is checked against nothing: this one no longer
 * declares anything.
 */
type ImagesDb = Pick<
    GeoLeafStorageDB,
    | "storeImageLocally"
    | "getPendingImages"
    | "updateImageUploadStatus"
    | "getLocalImage"
    | "bindLocalImage"
    | "cleanUploadedImages"
> & {
    /**
     * Whether an image may leave under the session open now. Absent from a core that stamps no
     * photo with the session that took it: every photo then leaves, as before.
     */
    mayUploadImage?: (id: string) => Promise<unknown>;
};

/**
 * Prefix of the stable token a locally-stored image is represented by.
 *
 * 🛑 A TOKEN, AND NO LONGER A DATA-URL. The base64 of the photo used to be written straight
 * into the feature's attribute, so it travelled to the server inside the create — a
 * multi-megabyte string in a text column — while the real upload's URL, obtained later, was
 * discarded. The token is a few bytes, it survives a reload, and it is what the
 * reconciliation replaces once the file has genuinely been delivered.
 */
const _TOKEN_PREFIX = "gl-img:";

/**
 * @param value - Any attribute value.
 * @returns the image id inside a token, or `null` when the value is not one.
 */
function _imageIdOfToken(value: unknown): string | null {
    if (typeof value !== "string" || !value.startsWith(_TOKEN_PREFIX)) return null;
    const id = value.slice(_TOKEN_PREFIX.length);
    return id === "" ? null : id;
}

function _imagesDb(): ImagesDb | null {
    const g = Reflect.get(globalThis, "GeoLeaf") as { Storage?: { DB?: ImagesDb } } | undefined;
    return g?.Storage?.DB ?? null;
}

/**
 * The image a stored record carries, in either of the two shapes the core writes.
 *
 * The core stores the `Blob` whenever the engine accepts one, and its bytes with their type
 * when it refuses — WebKit refuses a `Blob` in IndexedDB for an ephemeral session, a private
 * tab being one (core ≥ 3.15.0). A record written before, or by an older core, carries
 * `blob`. No reader may assume which.
 */
interface StoredImageBody {
    blob?: Blob;
    bytes?: ArrayBuffer;
    /** MIME type — what turns `bytes` back into a `Blob` a server accepts. */
    type?: string;
}

/**
 * The `Blob` of a stored image, whichever shape the record carries — `null` when it
 * carries neither.
 */
function _blobOf(record: StoredImageBody | null | undefined): Blob | null {
    if (record?.blob) return record.blob;
    // Through a VIEW over the buffer — same bytes, no copy of them here. A DOM implemented in
    // JavaScript tells a buffer by `instanceof`, which fails for one born in another realm: the
    // part is then stringified, twenty characters whatever the photo. `ArrayBuffer.isView`
    // holds across realms. A browser accepts both; a test environment did not.
    if (record?.bytes) {
        return new Blob([new Uint8Array(record.bytes)], { type: record.type || "image/jpeg" });
    }
    return null;
}

/** A pending image, as `getPendingImages` returns it. */
interface PendingImage extends StoredImageBody {
    id: string;
    filename?: string;
    /** `null` when the field declared no `uploadEndpoint` — display only, never retried. */
    endpoint?: string | null;
    layerId?: string | null;
    localId?: string | null;
    fieldPath?: string | null;
    /** The address the server already gave it, when its feature could not take it yet. */
    url?: string | null;
}

/** Time any upload is given, whatever its size. */
const UPLOAD_BASE_MS = 30_000;
/** Slowest uplink an upload is budgeted for: 256 kbit/s, a weak 3G one. */
const UPLOAD_FLOOR_BYTES_PER_S = 32_000;

/**
 * How long an upload may run before it is abandoned and the photo kept locally.
 *
 * ⚠️ Proportional to the file, not fixed. The budget covers sending the body, and `fetch`
 * reports no upload progress, so it cannot stop only on a stall. A fixed budget short enough
 * to matter would fail a large photo on a slow uplink at EVERY retry — the retry runs under
 * the same budget — and the photo would wait forever.
 *
 * @param file - The file about to be sent.
 * @returns the budget, in milliseconds.
 */
function _uploadBudgetMs(file: Blob): number {
    return UPLOAD_BASE_MS + Math.ceil((file.size / UPLOAD_FLOOR_BYTES_PER_S) * 1000);
}

/**
 * The address an upload's answer gives the stored image, under `url` or `path`. Anything else — a
 * body that is not an object, a number where the address goes — is an upload that failed.
 *
 * @throws {Error} when the answer carries no address.
 */
function _storedUrl(answer: unknown): string {
    const url = isUnknownRecord(answer) ? (answer.url ?? answer.path) : undefined;
    if (typeof url !== "string" || !url) throw new Error("Upload response carried no url");
    return url;
}

/**
 * Uploads to the server.
 *
 * 🛑 **Abandoned after {@link _uploadBudgetMs}.** Without a signal, a stalled uplink left the
 * promise pending for good: the photo was neither sent nor set aside, and closing the form
 * lost it. The rejection sends the caller to its local fallback.
 *
 * 🛑 **No `X-CSRF-Token` header any more.** It carried a token the core minted in the
 * browser, which no server could verify; the core's CSRF module is gone (3.4.0). A backend
 * that authenticates uploads does so through the connector's bearer token, added to the
 * requests it intercepts.
 *
 * ⚠️ `fetch` and not `XMLHttpRequest` — `addpoi` used XHR for its **progress
 * bar**, which `field-renderer`'s component does not display. Porting XHR would
 * have carried 60 lines for an indicator nothing reads.
 *
 * 🛑 **An endpoint outside the origins the host lists is refused, and nothing is sent**
 * (`GeoLeaf.Sync.setWriteOrigins`, core ≥ 3.33.0): the address comes from the profile, as the
 * one a capture is written to does. With such a list, a redirection fails the upload too: a `307`
 * would hand the photo to an address nobody judged. The caller keeps the photo on the device.
 *
 * @param file     - File to send.
 * @param endpoint - POST endpoint.
 * @returns the URL the server returned.
 * @throws {HttpFetchError} on a timeout or a network failure; `Error` on a refusal or a
 *   response carrying no URL.
 */
async function _postToServer(file: File, endpoint: string): Promise<string> {
    if (getGeoLeaf()?.Sync?.isWriteOriginAllowed?.(endpoint) === false) {
        throw new Error("Upload refused: the endpoint is outside the listed write origins");
    }
    const form = new FormData();
    form.append("file", file);
    const res = await fetchWithTimeout(
        fetch,
        endpoint,
        { method: "POST", body: form, ...(isWriteListSet() && { redirect: "error" }) },
        _uploadBudgetMs(file)
    );
    if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status}`);
    return _storedUrl(await res.json());
}

/**
 * Convertit un fichier en data-URL base64.
 *
 * @param file - File to read.
 * @returns the data-URL, or an empty string when the read yields no text.
 */
function _toDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => reject(new Error("form.error.imageRead"));
        reader.readAsDataURL(file);
    });
}

/**
 * Sets the image aside locally and returns the TOKEN that designates it.
 *
 * The record is what the retry uploads later and what the preview is painted from; the
 * token (`gl-img:<id>`) is what the feature's attribute holds in the meantime. The core
 * keeps the `Blob`, or its bytes where the engine refuses a `Blob` — WebKit does, for a
 * private tab. The bytes are kept because this call asks for them (`acceptBytes`,
 * core ≥ 3.15.0; an older core rejects there, and the data-URL below returns).
 *
 * ⚠️ **The pending flag and the timestamp are the core's to write, not this call's.** This
 * function passed `uploaded: 0` and `timestamp` for as long as its view of the store was
 * declared here; the engine builds the record field by field and read neither. The flag matters — a boolean is not a valid
 * IndexedDB key, and a record written with `false` stays out of the `uploaded` index, hence
 * invisible to `getPendingImages()` — but it is decided in one place, on the other side.
 *
 * ⚠️ **`crypto.randomUUID()`, never `Math.random()`**: this identifier is a
 * field photo's primary key, and a collision overwrites a capture.
 *
 * @param file      - File to keep.
 * @param endpoint  - Endpoint to retry later, or `null` when the field declared none.
 * @param fieldPath - Schema path of the field holding the token, so the upload that
 *   eventually succeeds knows which attribute to reconcile.
 * @returns a stable token, or a data-URL when the store could not be reached or refused
 *   the image.
 */
export async function storeImageLocally(
    file: File,
    endpoint: string | null,
    fieldPath?: string
): Promise<string> {
    const db = _imagesDb();
    const id = `image_${crypto.randomUUID()}`;
    if (db?.storeImageLocally) {
        try {
            await db.storeImageLocally({
                id,
                blob: file,
                filename: file.name,
                type: file.type,
                size: file.size,
                endpoint,
                ...(fieldPath !== undefined && { fieldPath }),
                // This plugin reads both shapes (`_blobOf`), so it asks for the bytes where
                // the engine refuses the `Blob`. The core writes them for no other caller.
                acceptBytes: true,
            });
            return `${_TOKEN_PREFIX}${id}`;
        } catch (e) {
            Log.warn("[editor/image] Local image store failed, falling back to a data-URL:", e);
        }
    }
    // 🛑 THE DATA-URL IS NOW THE FALLBACK, NOT THE RETURN VALUE. It used to be handed back
    // always, so the base64 of the photo went into the feature's attribute and travelled to
    // the server inside the create. It survives here for the case where the store is
    // unreachable, or refuses the image whatever its shape: losing the capture to protect a
    // queue would be the wrong arbitration on a field device — but the capture is then
    // unreconcilable, which is why it is a last resort.
    return _toDataUrl(file);
}

/**
 * Binds every image token found in a feature's properties to that feature.
 *
 * 🛑 WHY THIS RUNS AT SAVE TIME AND NOT AT CAPTURE TIME. A photo is taken while the form is
 * open, BEFORE the feature exists: off-network the client identity is only minted when the
 * edit is enqueued. Until then the stored image knows its field but not its feature — and an
 * image with no feature is one whose upload has nowhere to send the resulting URL back to,
 * which is precisely why that URL used to be discarded.
 *
 * Failures are swallowed on purpose: a save must not be lost because a photo could not be
 * bound. The photo stays, unreconciled, and says so at the next retry.
 *
 * @param properties - The values submitted with the feature.
 * @param layerId    - Layer the feature belongs to.
 * @param localId    - Client identity the core minted for it.
 * @example
 * await claimImages(feature.properties, "candelabres", report.localId);
 */
export async function claimImages(
    properties: Record<string, unknown> | undefined,
    layerId: string,
    localId: string
): Promise<void> {
    const db = _imagesDb();
    if (!properties || !db?.bindLocalImage || !layerId || !localId) return;
    for (const value of Object.values(properties)) {
        // A gallery holds several; a single image holds one. Both are walked the same way.
        for (const candidate of Array.isArray(value) ? value : [value]) {
            const imageId = _imageIdOfToken(candidate);
            if (!imageId) continue;
            try {
                await db.bindLocalImage(imageId, { layerId, localId });
            } catch (e) {
                Log.debug("[editor/image] Could not bind image to its feature:", imageId, e);
            }
        }
    }
}

/**
 * The properties an EDIT may send, without the image tokens already delivered.
 *
 * 🛑 **A DELIVERED TOKEN WOULD OVERWRITE ITS OWN URL.** Once an upload succeeds, the URL is
 * written onto the stored entity and onto the copy its host layer holds (`image-reconcile.ts`) — but
 * a copy taken before that still carries the token: a feature already selected for a geometry
 * edit, or a layer the reconciliation could not reach. Sent back with an edit, the token
 * REPLACED the URL on the stored entity (an edit's attributes win key by key), and left for
 * the server with it. Leaving the key out keeps what the entity holds: the URL, or the token
 * itself while its upload is pending.
 *
 * A token is delivered when its image is marked uploaded, or no longer held at all — the purge
 * reclaims an image once its upload is acknowledged. A token whose image is still pending is
 * sent as is: a photo not yet uploaded, or one captured during this very edit. A list (a
 * gallery) is left out only when it holds a delivered token and no pending one.
 *
 * Without the image store nothing can be judged, and the properties are returned unchanged.
 *
 * @param properties - The attributes an edit is about to send.
 * @returns `properties` itself when nothing was delivered; otherwise a copy without those keys.
 * @example
 * const properties = await dropSettledImageTokens(feature.properties);
 */
export async function dropSettledImageTokens(
    properties: Record<string, unknown>
): Promise<Record<string, unknown>> {
    const db = _imagesDb();
    if (!db?.getLocalImage) return properties;
    const kept: [string, unknown][] = [];
    for (const [key, value] of Object.entries(properties)) {
        if (!(await _holdsOnlyDeliveredTokens(db, value))) kept.push([key, value]);
    }
    return kept.length === Object.keys(properties).length ? properties : Object.fromEntries(kept);
}

/** Whether a value holds at least one delivered token and no pending one. */
async function _holdsOnlyDeliveredTokens(db: ImagesDb, value: unknown): Promise<boolean> {
    let delivered = false;
    for (const candidate of Array.isArray(value) ? value : [value]) {
        const imageId = _imageIdOfToken(candidate);
        if (!imageId) continue;
        if (!(await _isDelivered(db, imageId))) return false;
        delivered = true;
    }
    return delivered;
}

/** Whether an image's upload is done — marked uploaded, or already purged after it. */
async function _isDelivered(db: ImagesDb, imageId: string): Promise<boolean> {
    try {
        const record = (await db.getLocalImage?.(imageId)) as { uploaded?: unknown } | null;
        return !record || record.uploaded === 1 || record.uploaded === true;
    } catch {
        // Unreadable: nothing is known, and the token is sent as before rather than dropped.
        return false;
    }
}

/**
 * The upload strategy: network first, local storage as backup.
 *
 * @param file      - File already validated and compressed by `field-renderer`.
 * @param endpoint  - The field's POST endpoint, or `null` when it declared none.
 * @param fieldPath - Schema path of the field, forwarded to the local store.
 * @returns the server URL, or a stable token when the file was kept locally.
 */
export async function uploadImage(
    file: File,
    endpoint: string | null,
    fieldPath?: string
): Promise<string> {
    // ⚠️ NO ENDPOINT AT ALL — the field declared no `uploadEndpoint`. The library's own
    // fallback wrote an object URL into the attribute, which dies with the document: the
    // photo was gone at the next reload, and anything sent to a server was a string
    // designating nothing. Storing it under a token is not a smaller loss, it is none: the
    // record is kept with `endpoint: null`, displayed from the store, and NEVER retried —
    // a state that must stay distinguishable from "the endpoint was lost".
    if (!endpoint) return storeImageLocally(file, null, fieldPath);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
        Log.debug("[editor/image] Offline — storing locally");
        return storeImageLocally(file, endpoint, fieldPath);
    }
    try {
        return await _postToServer(file, endpoint);
    } catch (e) {
        Log.warn("[editor/image] Upload failed, storing locally for retry:", e);
        return storeImageLocally(file, endpoint, fieldPath);
    }
}

/** A retry's tally. */
export interface RetryReport {
    attempted: number;
    uploaded: number;
    failed: number;
    /**
     * Images deliberately not attempted, because their field declared no upload endpoint.
     *
     * ⚠️ Counted SEPARATELY from `failed`, and that separation is the point: for a long time
     * a record whose `endpoint` had been LOST — dropped by the core, which did not persist
     * the field — was skipped by the same silent `continue` as one that never had a
     * destination. The loud case hid behind the quiet one, and the retry reported
     * `{attempted: 0}` while every photo waited forever.
     */
    skipped: number;
    /** Images left for the session that took them, or for the capture their feature waits for. */
    held: number;
}

let _retrying = false;

/** Whether a capture form is open — the plugin's entry tells, this module asks. */
let _isFormOpen: () => boolean = () => false;

/**
 * Whether an image belongs to no entity yet while a capture form is open — i.e. to that form.
 *
 * 🛑 UPLOADED THEN, IT WAS LOST. An image is bound to its entity when the form is SAVED
 * ({@link claimImages}); until then its record names no owner. The return of the network
 * orders a pass whether or not anything is queued: the photos of a form still open were
 * uploaded, found no entity to reconcile, were marked delivered and purged — and the save
 * that followed wrote the entity with tokens designating nothing, which the create carried
 * to the server. The files had arrived; their addresses were gone.
 *
 * Held back, the image waits for its form: the save binds it and asks for a drain, whose
 * retry sends it. A form CANCELLED leaves it unbound with no form open: it goes at the next
 * pass and is purged, as before.
 *
 * @param img - The stored image.
 * @returns whether the retry must leave it for the save.
 */
function _awaitsItsForm(img: PendingImage): boolean {
    return !img.layerId && !img.localId && _isFormOpen();
}

/**
 * Decides whether one pending image can be retried, and counts it when it cannot.
 *
 * 🛑 TWO REASONS TO SKIP, AND THEY MUST NOT LOOK ALIKE. `endpoint: null` is a field that
 * declared no `uploadEndpoint` — expected, permanent, silent beyond a tally. `endpoint`
 * MISSING on a record that should carry one is a defect, and it is the one that cost the
 * whole mechanism: the core did not persist the field, so `if (!img.endpoint) continue`
 * skipped EVERY image and the retry became a complete no-op — while reporting success.
 *
 * @param img    - The stored image.
 * @param report - Tally to increment.
 * @returns whether the caller should attempt an upload.
 */
function _isRetryable(img: PendingImage, report: RetryReport): boolean {
    if (!_blobOf(img)) return false;
    if (img.endpoint === null) {
        report.skipped += 1;
        return false;
    }
    if (!img.endpoint) {
        report.skipped += 1;
        Log.warn("[editor/image] Stored image carries no endpoint and cannot be uploaded:", img.id);
        return false;
    }
    return true;
}

/** Whether the session open now may send this image — always, on a core that does not say. */
async function _mayLeave(db: ImagesDb, img: PendingImage): Promise<boolean> {
    return !db.mayUploadImage || (await db.mayUploadImage(img.id)) === true;
}

/**
 * Sends one pending image, and writes its address on the feature that holds it.
 *
 * 🛑 A PHOTO IS SENT UNDER THE SESSION THAT TOOK IT. The session is asked before the upload, and
 * again after it: an upload lasts, and the edit that carries the address would otherwise be made
 * in the name of whoever signed in meanwhile.
 *
 * 🛑 THE FILE LEAVES ONCE. When the address cannot be written yet, it is kept on the image, which
 * stays pending: the next pass writes it, without sending the file again.
 *
 * @returns whether the image is settled — delivered, and its address written.
 */
async function _deliver(db: ImagesDb, img: PendingImage): Promise<boolean> {
    let url = img.url;
    if (!url) {
        // `_isRetryable` vouched for it: the record carries a blob, or its bytes.
        const blob = _blobOf(img) as Blob;
        const file = new File([blob], img.filename ?? "image.jpg", {
            type: blob.type || "image/jpeg",
        });
        // 🛑 THE URL IS KEPT. It used to be thrown away — `await _postToServer(...)`
        // with no assignment — so the file reached the server and the feature never
        // learnt where it landed.
        url = await _postToServer(file, img.endpoint as string);
        if (!(await _mayLeave(db, img))) {
            await db.updateImageUploadStatus?.(img.id, { uploaded: false, url });
            return false;
        }
    }
    // 🛑 AN OBJECT, NOT THE STRING `"uploaded"`. The core reads `status.uploaded`;
    // a string made it `undefined`, the record was rewritten as still pending, the
    // URL was never stored and the purge never found anything to reclaim. The same
    // photo therefore left again on every reconnection and every boot, forever.
    await db.updateImageUploadStatus?.(img.id, { uploaded: true, url });
    if (await reconcileDeliveredImage(img, `${_TOKEN_PREFIX}${img.id}`, url)) return true;
    await db.updateImageUploadStatus?.(img.id, { uploaded: false, url });
    return false;
}

/**
 * Gives back to the store the space of images the server just acknowledged.
 *
 * Extracted from {@link retryPendingImages} for the sole reason that inlining
 * it pushed its complexity from 20 to 25 — the repo's limit is 20, and working
 * around it with a disable comment would have been the gesture this repo
 * forbids on ESLint rules: a lowering with no written motive next to it is
 * indistinguishable from an oversight six months later.
 *
 * 🛑 **Two invariants, each proven by its own test case**: the purge is only
 * attempted when **at least one** image was acknowledged — otherwise every
 * empty retry would open a `readwrite` transaction to delete nothing — and
 * **its failure does not bubble up**. The bytes stay, they will go again at the
 * next acknowledgement; losing the retry over a cleanup defect would be the
 * wrong arbitration on a field device.
 *
 * @param db - The core's image store, as {@link _imagesDb} returns it.
 * @param report - The tally of the retry that just finished.
 */
async function _purgeAcknowledged(db: ImagesDb, report: RetryReport): Promise<void> {
    if (report.uploaded === 0 || !db.cleanUploadedImages) return;
    try {
        await db.cleanUploadedImages();
    } catch (e) {
        Log.debug("[editor/image] Purge of uploaded images failed:", e);
    }
}

/**
 * Re-uploads the images left pending.
 *
 * 🛑 **THIS FUNCTION EXISTS BECAUSE `addpoi` HAD ONE WITH NO CALLER.** There,
 * `retryPendingUploads` was documented "dead but not disposable" and
 * requalified towards a task that never wired it. Measured at pre-flight:
 * `storeImageLocally` wrote field photos that **nothing in the world uploaded
 * any more**. Porting it as-is would have transported the orphan; it therefore
 * receives its caller in {@link initImageUpload}, and it is a **new** feature,
 * owned as such.
 *
 * ⚠️ This reference named `initImageRetry` until 08/08/2026 — **a symbol that
 * never existed**, in the very sentence asserting the orphan had received its
 * caller. The mechanism itself was right. No gate could see it:
 * `check-tsdoc-conformity.cjs` does not resolve `{@link}`s.
 *
 * ⚠️ An image without an `endpoint` is **left pending**, not destroyed: we do
 * not know where to send it, and the outbox contract like this one forbids
 * losing a capture for lack of a destination.
 *
 * 🛑 **THE PURGE IS CALLED HERE, AND ONLY IF SOMETHING WAS ACKNOWLEDGED.**
 * `local_images` had a live writer (`storeImageLocally`) and **no reachable
 * purge**: `cleanUploadedImages` had no caller, no facade relay, no namespace
 * exposure — an orphan that crossed several sprint closures unseen. On a field
 * device the quota decides everything. The `uploaded > 0` condition is not
 * cosmetic: without it, every empty retry would open a `readwrite` transaction
 * to delete nothing.
 *
 * 🛑 **An image taken under another session waits for its own** ({@link _deliver}): on a device
 * several people use, it left with the token of whoever signed in next.
 *
 * @returns the tally, or `null` when the retry did not happen (off-network,
 *   already running, or store absent).
 */
export async function retryPendingImages(): Promise<RetryReport | null> {
    if (_retrying) return null;
    if (typeof navigator !== "undefined" && !navigator.onLine) return null;
    const db = _imagesDb();
    if (!db?.getPendingImages || !db.updateImageUploadStatus) return null;

    _retrying = true;
    try {
        const pending = ((await db.getPendingImages()) ?? []) as PendingImage[];
        const report: RetryReport = {
            attempted: 0,
            uploaded: 0,
            failed: 0,
            skipped: 0,
            held: 0,
        };
        for (const img of pending) {
            if (_awaitsItsForm(img) || !_isRetryable(img, report)) continue;
            try {
                if (!(await _mayLeave(db, img))) {
                    report.held += 1;
                    continue;
                }
                report.attempted += 1;
                if (await _deliver(db, img)) report.uploaded += 1;
                else report.held += 1;
            } catch (e) {
                // The entry STAYS pending — a failure destroys nothing.
                report.failed += 1;
                Log.debug("[editor/image] Retry failed, image stays pending:", img.id, e);
            }
        }
        if (report.attempted > 0) Log.info("[editor/image] Retry:", report);
        await _purgeAcknowledged(db, report);
        return report;
    } finally {
        _retrying = false;
    }
}

/**
 * Object URLs minted for previews, one per image id.
 *
 * ⚠️ Memoised, and revoked at teardown. Minting a fresh one on every repaint leaks a handle
 * to the blob for the lifetime of the document — on a field session that repaints a gallery
 * on every keystroke, that is the whole photo set held twice over.
 */
const _previewUrls = new Map<string, string>();

/**
 * Paints a locally-stored image from its token — the preview half of the token contract.
 *
 * ⚠️ Returns `null` for anything that is not a token, which is the ordinary case: a server
 * URL needs no resolving and must be handed back untouched.
 *
 * @param value - The value held by the field.
 * @returns a `blob:` URL, or `null` to let the library display the value as-is.
 */
async function _resolveImagePreview(value: string): Promise<string | null> {
    const id = _imageIdOfToken(value);
    if (!id) return null;
    const cached = _previewUrls.get(id);
    if (cached) return cached;
    const db = _imagesDb();
    if (!db?.getLocalImage) return null;
    try {
        const record = (await db.getLocalImage(id)) as StoredImageBody | null | undefined;
        const blob = _blobOf(record);
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        _previewUrls.set(id, url);
        return url;
    } catch (e) {
        Log.debug("[editor/image] Preview unavailable for:", id, e);
        return null;
    }
}

/**
 * Wires the upload strategy and the preview resolver, and learns how to tell whether a capture
 * form is open.
 *
 * The retry itself is armed elsewhere: the core's drain runs {@link retryPendingImages} as a
 * step before each pass. Idempotent: a second call replaces the wiring, it stacks nothing.
 *
 * @param isFormOpen - Whether a capture form is open now. While it is, an image no entity owns
 *   yet is left to that form's save instead of being uploaded. Defaults to "never open".
 */
export function initImageUpload(isFormOpen: () => boolean = () => false): void {
    _isFormOpen = isFormOpen;
    setImageUploadStrategy(uploadImage);
    // An offline capture is held as an opaque token, so the library cannot paint it on its
    // own — only this plugin can read the local store the token points into.
    setImagePreviewResolver(_resolveImagePreview);
    // 🛑 NO `online` LISTENER OF ITS OWN ANY MORE, AND THAT IS THE FIX. This module and the
    // outbox replay each registered one, the replay's first — so on reconnection the queue
    // was pushed while the photos were still local, and the create left carrying a token no
    // server can resolve. The retry is now SEQUENCED by the replay (`beforeDrain`), which
    // holds the drain lock while it runs. The boot flush follows the same path.
}

/** Removes the listener and returns the strategy to the library's default `fetch`. */
export function destroyImageUpload(): void {
    _retrying = false;
    _isFormOpen = () => false;
    setImageUploadStrategy(null);
    setImagePreviewResolver(null);
    for (const url of _previewUrls.values()) URL.revokeObjectURL(url);
    _previewUrls.clear();
}
