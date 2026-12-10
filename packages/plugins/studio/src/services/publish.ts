/*!
 * @geoleaf-plugins/studio — publishing a profile on the server that serves it
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Writes a profile, file by file, to the folder the application reads it from — the order of
 * `domain/publish-plan.ts`, stopping at the first failure. Before writing, the profile already
 * served there is read: its bundle tells which data files it reads, and those are never
 * overwritten. After writing, the files the new profile no longer reads are listed, never
 * removed without a confirmation.
 *
 * The studio authenticates nothing: the requests go to its own origin, and the server decides who
 * may write. The transport is an adapter (`adapters/publish-http.ts`); the tests give one in
 * memory.
 */

import { assembleBundle } from "@geoleaf/profile-bundle";

import type { DataAsset } from "../domain/assets.js";
import { type JsonObject, isJsonObject, sanitizeJson } from "../domain/json.js";
import { LAYERS_DIR, PROFILE_FILE, isSafeProfilePath } from "../domain/paths.js";
import { sourceText } from "../domain/profile-out.js";
import { profileFileKind } from "../domain/profile-tree.js";
import {
    type PublishStep,
    contentNamedPath,
    isContentNamed,
    publishOrder,
    renameDataReferences,
} from "../domain/publish-plan.js";
import { bundleSources } from "./compile.js";
import type { AssetStore } from "./persistence.js";

/** The server, seen from the profile's folder. Paths are profile-relative and already checked. */
export interface PublishTransport {
    /** The file's bytes, the cache bypassed; `null` when the server has none. Rejects on failure. */
    read(path: string): Promise<Uint8Array | null>;
    /** Whether the server has the file. */
    exists(path: string): Promise<boolean>;
    /** Writes the file; `true` when the server accepted it. */
    write(path: string, bytes: Uint8Array, contentType: string): Promise<boolean>;
    /** Removes the file; `true` when the server accepted it. */
    remove(path: string): Promise<boolean>;
}

/** What publishing needs from outside the domain. */
interface PublishDeps {
    readonly transport: PublishTransport;
    readonly store: AssetStore;
    /** The hexadecimal SHA-256 of some bytes. */
    digest(bytes: Uint8Array<ArrayBuffer>): Promise<string>;
    /** Compresses bytes as gzip — for the compressed copies the server already holds. */
    gzip(bytes: Uint8Array): Uint8Array;
}

/** The profile served at the destination, as far as it matters to the order. */
interface Served {
    readonly id: string | null;
    /** The data files its bundle reads; `null` when it declares no bundle (unknown). */
    readonly reads: ReadonlySet<string> | null;
    /** Every file it names: sources (through its bundle when it has one), bundle, data. */
    readonly files: ReadonlySet<string>;
}

/** A publication ready to run. */
interface PublishPlan {
    readonly id: string;
    /** The identifier of the profile already served there, when it differs — to confirm. */
    readonly otherProfile: string | null;
    readonly steps: readonly PublishStep[];
    /** Bytes and media type of every step, by path. */
    readonly payload: ReadonlyMap<string, { bytes: Uint8Array; type: string }>;
    /** Data files written under a new name: draft path → published path. */
    readonly renamed: ReadonlyMap<string, string>;
    /** Files the served profile names and the new one does not, with their compressed copies. */
    readonly orphans: readonly string[];
    /** The documents as published, `profile.json` naming the bundle. */
    readonly sources: ReadonlyMap<string, JsonObject>;
    /** Data files the server already holds byte for byte: left in place, not sent. */
    readonly unchanged: number;
}

function parse(bytes: Uint8Array | null): JsonObject | null {
    if (!bytes) return null;
    try {
        const value = sanitizeJson(JSON.parse(new TextDecoder().decode(bytes)));
        return isJsonObject(value) ? value : null;
    } catch {
        return null;
    }
}

const obj = (v: unknown): JsonObject => (isJsonObject(v as never) ? (v as JsonObject) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** The data files a bundle reads: each layer's `data.file`, each template instance's `dataFile`. */
function bundleReads(bundle: JsonObject): Set<string> {
    const out = new Set<string>();
    const add = (id: unknown, dir: unknown, file: unknown): void => {
        if (typeof id !== "string" || typeof file !== "string") return;
        const folder = typeof dir === "string" && dir ? `${dir}/` : "";
        const path = `${LAYERS_DIR}/${id}/${folder}${file}`;
        if (isSafeProfilePath(path)) out.add(path);
    };
    for (const [id, config] of Object.entries(obj(bundle["layerConfigs"]))) {
        const data = obj(obj(config)["data"]);
        add(id, data["directory"] ?? "data", data["file"]);
    }
    for (const tpl of arr(obj(bundle["layersFile"])["layerTemplates"])) {
        const dir = obj(obj(obj(tpl)["template"])["data"])["directory"];
        for (const inst of arr(obj(tpl)["instances"]))
            add(obj(inst)["id"], dir, obj(inst)["dataFile"]);
    }
    return out;
}

/**
 * The source files a served profile names, found by assembling its bundle again: the assembly
 * asks for every file the profile references, and the served bundle answers with the content it
 * holds — the layers file and each layer's configuration, which say where the styles are.
 */
function bundleSourcesRead(profile: JsonObject, bundle: JsonObject): Set<string> {
    const asked = new Set<string>();
    const layersFile = obj(bundle["layersFile"]);
    const configs = obj(bundle["layerConfigs"]);
    const configOf = new Map<string, unknown>();
    for (const layer of arr(layersFile["layers"])) {
        const { id, configFile } = obj(layer);
        if (typeof id === "string" && typeof configFile === "string") {
            configOf.set(configFile, configs[id]);
        }
    }
    const layersPath = obj(profile["Files"])["layersFile"];
    assembleBundle(profile, "served", (path) => {
        asked.add(path);
        if (path === layersPath) return layersFile;
        return configOf.has(path) ? configOf.get(path) : {};
    });
    return asked;
}

async function readServed(transport: PublishTransport): Promise<Served | null> {
    const profile = parse(await transport.read(PROFILE_FILE));
    if (!profile) return null;
    const id = typeof profile["id"] === "string" ? profile["id"] : null;
    const files = new Set<string>();
    const named = (v: unknown): void => {
        if (typeof v === "string" && isSafeProfilePath(v) && profileFileKind(v) !== null)
            files.add(v);
    };
    const manifest = obj(profile["Files"]);
    for (const [key, value] of Object.entries(manifest)) if (key !== "modules") named(value);
    for (const value of Object.values(obj(manifest["modules"]))) named(value);
    const bundleFile = profile["bundleFile"];
    if (typeof bundleFile !== "string" || profileFileKind(bundleFile) !== "bundle") {
        return { id, reads: null, files };
    }
    named(bundleFile);
    const bundle = parse(await transport.read(bundleFile));
    const reads = bundle ? bundleReads(bundle) : null;
    for (const path of reads ?? []) files.add(path);
    for (const path of bundle ? bundleSourcesRead(profile, bundle) : []) named(path);
    return { id, reads, files };
}

/**
 * Whether the server already holds these very bytes under the file's name — read back and
 * compared by digest, the cache bypassed: a download costs less than an upload, and a size or a
 * date would not prove the content.
 */
async function sameOnServer(asset: DataAsset, deps: PublishDeps): Promise<boolean> {
    const bytes = await deps.transport.read(asset.path).catch(() => null);
    if (!bytes || bytes.byteLength !== asset.size) return false;
    return (await deps.digest(new Uint8Array(bytes))) === asset.key;
}

/** Where a data file goes, and whether it needs sending at all. */
async function placeAsset(
    asset: DataAsset,
    served: Served | null,
    deps: PublishDeps
): Promise<{ path: string; send: boolean }> {
    const { transport } = deps;
    if (isContentNamed(asset.path, asset.key)) {
        return { path: asset.path, send: !(await transport.exists(asset.path)) };
    }
    // The bytes the server holds under that name are these: nothing to send, nothing to rename.
    if (await sameOnServer(asset, deps)) return { path: asset.path, send: false };
    if (!asset.path.startsWith(`${LAYERS_DIR}/`)) return { path: asset.path, send: true };
    const read = served?.reads ? served.reads.has(asset.path) : await transport.exists(asset.path);
    return read
        ? { path: contentNamedPath(asset.path, asset.key), send: true }
        : { path: asset.path, send: true };
}

/** The bytes of one file to write, and their media type. */
type Payload = Map<string, { bytes: Uint8Array; type: string }>;

/** What placing the data files leaves to the rest of the plan. */
interface PlacedAssets {
    /** The documents, their references to a renamed data file rewritten. */
    readonly docs: Map<string, JsonObject>;
    /** Old path → new path of each data file written under a new name. */
    readonly renamed: Map<string, string>;
    /** The bytes to send, data files first; the plan adds the documents to it. */
    readonly payload: Payload;
    /** The data files to send, in order. */
    readonly dataSteps: string[];
    /** Every path the new profile names once published; the plan adds the documents to it. */
    readonly published: Set<string>;
}

/** Places each data file — kept, or written under a new name — and loads the bytes to send. */
async function placeAssets(
    assets: readonly DataAsset[],
    served: Served | null,
    sources: ReadonlyMap<string, JsonObject>,
    deps: PublishDeps
): Promise<PlacedAssets> {
    const placed: PlacedAssets = {
        docs: new Map(sources),
        renamed: new Map(),
        payload: new Map(),
        dataSteps: [],
        published: new Set(),
    };
    let docs = placed.docs;
    for (const asset of assets) {
        const place = await placeAsset(asset, served, deps);
        placed.published.add(place.path);
        if (place.path !== asset.path) {
            placed.renamed.set(asset.path, place.path);
            docs = renameDataReferences(docs, asset.path, place.path);
        }
        if (!place.send) continue;
        const blob = await deps.store.get(asset.key);
        if (!blob) throw new Error(`Missing bytes for ${asset.path}`);
        placed.payload.set(place.path, {
            bytes: new Uint8Array(await blob.arrayBuffer()),
            type: asset.mediaType,
        });
        placed.dataSteps.push(place.path);
    }
    return { ...placed, docs };
}

/**
 * A server that serves precompressed copies would keep serving the stale one: each file sent that
 * has a `.gz` beside it gets its copy refreshed.
 *
 * @returns The files whose compressed copy is written.
 */
async function refreshCompressed(
    paths: readonly string[],
    payload: Payload,
    deps: PublishDeps
): Promise<string[]> {
    const compressed: string[] = [];
    for (const path of paths) {
        if (!(await deps.transport.exists(`${path}.gz`))) continue;
        const plain = payload.get(path);
        if (!plain) continue;
        payload.set(`${path}.gz`, { bytes: deps.gzip(plain.bytes), type: "application/gzip" });
        compressed.push(path);
    }
    return compressed;
}

/**
 * Prepares a publication: reads what the destination serves, places each data file, rewrites the
 * references of the renamed ones, compiles the bundle, and orders the writes.
 *
 * @param id - The profile identifier.
 * @param sources - The documents as written out and validated (no bundle name yet).
 * @param assets - The data and companion files.
 * @param deps - Transport, byte store, digest, gzip.
 * @returns The plan, which nothing has run yet.
 */
export async function planPublication(
    id: string,
    sources: ReadonlyMap<string, JsonObject>,
    assets: readonly DataAsset[],
    deps: PublishDeps
): Promise<PublishPlan> {
    // Every path checked before the first request — a forged one never reaches the server.
    for (const path of [...sources.keys(), ...assets.map((a) => a.path)]) assertPublishable(path);
    const served = await readServed(deps.transport);
    const placed = await placeAssets(assets, served, sources, deps);
    const { payload, published, dataSteps } = placed;
    const compiled = await bundleSources(id, placed.docs, deps.digest);
    const encoder = new TextEncoder();
    for (const [path, json] of compiled.sources) {
        payload.set(path, { bytes: encoder.encode(sourceText(json)), type: "application/json" });
        published.add(path);
    }
    payload.set(compiled.bundleFile, {
        bytes: encoder.encode(compiled.bundleText),
        type: "application/json",
    });
    published.add(compiled.bundleFile);
    const compressed = await refreshCompressed(
        [...dataSteps, ...compiled.sources.keys()],
        payload,
        deps
    );
    const steps = publishOrder(
        dataSteps,
        [...compiled.sources.keys()],
        compiled.bundleFile,
        compressed
    );
    for (const step of steps) assertPublishable(step.path);
    return {
        id,
        otherProfile: served?.id && served.id !== id ? served.id : null,
        steps,
        payload,
        renamed: placed.renamed,
        orphans: await orphansOf(served, published, deps.transport),
        sources: compiled.sources,
        unchanged: assets.length - dataSteps.length,
    };
}

/** The files the served profile names and the new one does not, and the compressed copy of each. */
async function orphansOf(
    served: Served | null,
    published: ReadonlySet<string>,
    transport: PublishTransport
): Promise<string[]> {
    const out: string[] = [];
    for (const path of [...(served?.files ?? [])].filter((p) => !published.has(p)).sort()) {
        out.push(path);
        if (await transport.exists(`${path}.gz`)) out.push(`${path}.gz`);
    }
    return out;
}

/** Refuses, before any request, a path that is not one of a profile (or its compressed copy). */
function assertPublishable(path: string): void {
    const plain = path.endsWith(".gz") ? path.slice(0, -".gz".length) : path;
    if (!isSafeProfilePath(plain) || profileFileKind(plain) === null) {
        throw new Error(`Refused publication path: ${JSON.stringify(path)}`);
    }
}

/** How a publication ended. */
interface PublishReport {
    /** Steps that succeeded, in order. */
    readonly done: readonly PublishStep[];
    /** The step that failed, after which nothing was sent. */
    readonly failed?: PublishStep;
}

/**
 * Runs a publication, stopping at the first failure.
 *
 * @param plan - The plan.
 * @param transport - The server.
 * @param onStep - Told of each step as it completes, for the progress announcement.
 * @returns What was written, and the step that failed if one did.
 */
export async function runPublication(
    plan: PublishPlan,
    transport: PublishTransport,
    onStep: (step: PublishStep, index: number) => void = () => undefined
): Promise<PublishReport> {
    const done: PublishStep[] = [];
    for (const [index, step] of plan.steps.entries()) {
        const body = plan.payload.get(step.path);
        let ok: boolean;
        try {
            ok = body ? await transport.write(step.path, body.bytes, body.type) : false;
        } catch {
            ok = false;
        }
        if (!ok) return { done, failed: step };
        done.push(step);
        onStep(step, index);
    }
    return { done };
}

/**
 * Removes the files a publication left unread, one request each — after `profile.json`, and only
 * once the author confirmed.
 *
 * @param orphans - The files to remove ({@link PublishPlan.orphans}).
 * @param transport - The server.
 * @returns The files the server refused to remove.
 */
export async function removeOrphans(
    orphans: readonly string[],
    transport: PublishTransport
): Promise<string[]> {
    const refused: string[] = [];
    for (const path of orphans) {
        assertPublishable(path);
        const ok = await transport.remove(path).catch(() => false);
        if (!ok) refused.push(path);
    }
    return refused;
}
