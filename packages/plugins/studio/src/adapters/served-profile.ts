/*!
 * @geoleaf-plugins/studio — reading a profile the application serves
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Reads the files of a profile from where the application reads it: the base of
 * `data.profilesBasePath` — this origin or another server — then `profile.json` and every file it
 * leads to. A server lists no folder, so the walk follows the references the core follows:
 * `Files.*` and its modules, each layer's configuration and style files, its data file, the table
 * its `join` reads and the correspondence table beside it, its legend image, the template
 * instances, the icon sprite. A file the profile names and the server does not give is absent
 * from the draft, and validation names the gap. Companion files (notes, QGIS styles) are named by
 * nothing: they are not read from a server — but for the licences of the data, asked for by their
 * name, because a profile sent on without them would lose the credits it owes.
 *
 * The compiled bundle is read too, for comparison only — never as a source.
 */

import {
    coreConfigGet,
    fetchWithTimeout,
    isAbsoluteHttpUrl,
    readProfilesBasePath,
} from "@geoleaf/host-runtime";

import {
    flatgeobufPath,
    isIdentifier,
    isJsonObject,
    isSafeProfilePath,
    type JsonObject,
    LAYERS_DIR,
    MAX_FILE_BYTES,
    MAX_PROFILE_BYTES,
    PROFILE_FILE,
    profileFileKind,
    type ReadEntry,
    sanitizeJson,
} from "@geoleaf/profile-kit";
import { type OpenDeps, type OpenResult, openProfile } from "../services/open.js";

/** Longest wait for one file, in milliseconds — a data file can weigh tens of megabytes. */
const READ_TIMEOUT_MS = 60_000;

/** Where a profile says the licences of the data it holds. */
const LICENCES_FILE = "LICENSE-DATA.md";

/** The data folder of a layer when its configuration names none — the core's default. */
const DEFAULT_DATA_DIRECTORY = "data";

const obj = (v: unknown): JsonObject => (isJsonObject(v as never) ? (v as JsonObject) : {});
const arr = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/**
 * The profiles the application offers: the active one first, then those of the profile switcher.
 *
 * @returns Their identifiers, without duplicates, each a valid identifier.
 */
export function listServedProfiles(): string[] {
    const active = str(coreConfigGet("data.activeProfile", null));
    const listed = arr(coreConfigGet("data.availableProfiles", [])).map((e) => str(obj(e)["id"]));
    const ids = [active, ...listed].filter((id): id is string => id !== null && isIdentifier(id));
    return [...new Set(ids)];
}

/**
 * Where a layer's data file sits in its profile — the core's rule: an explicit `dataFile`, else
 * `data.directory` (default `data`) and `data.file`, under the layer's folder; `../` steps out to
 * the profile folder once. An address or a server-absolute path is not a file of the profile.
 */
function dataPathOf(layerDir: string, config: JsonObject): string | null {
    const fgb = flatgeobufPath(config);
    if (fgb) return isSafeProfilePath(fgb) ? fgb : null;
    const data = obj(config["data"]);
    const file = str(data["file"]);
    const dataFile =
        str(config["dataFile"]) ??
        (file ? `${str(data["directory"]) ?? DEFAULT_DATA_DIRECTORY}/${file}` : null);
    if (!dataFile || isAbsoluteHttpUrl(file ?? "") || isAbsoluteHttpUrl(dataFile)) return null;
    if (dataFile.startsWith("/")) return null;
    const path = dataFile.startsWith("../") ? dataFile.slice(3) : `${layerDir}/${dataFile}`;
    return isSafeProfilePath(path) ? path : null;
}

/** The style files a layer's `styles` block can request. */
function stylePathsOf(layerDir: string, styles: JsonObject): string[] {
    const dir = str(styles["directory"]) ?? "styles";
    const files = arr(styles["available"]).map((e) => str(obj(e)["file"]));
    const fallback = str(styles["default"]);
    return [...files, fallback]
        .filter((f): f is string => f !== null)
        .map((f) => `${layerDir}/${dir}/${f}`);
}

/** An address written from the page that names a profile folder: `profiles/<id>/…`. */
const WRITTEN_PROFILE_PATH = /^profiles\/([^/]+)\/(.+)$/;
/** The climb such an address may begin with. */
const CLIMB = /^\.[./]*/;

/**
 * Where an address the core resolves against the page sits in the profile's folder, or `null`
 * when it points anywhere else — another origin, another folder. An address that names this very
 * profile is a file of its folder wherever the profile is served from: the core's own rule.
 */
function pagePathOf(url: string | null, root: URL): string | null {
    if (!url) return null;
    const written = WRITTEN_PROFILE_PATH.exec(url.replace(CLIMB, ""));
    if (written?.[1] && root.pathname.endsWith(`/${written[1]}/`)) return written[2] ?? null;
    // Relative to the application, not to the profile: resolved against the page first.
    const resolved = new URL(url, document.baseURI);
    if (resolved.origin !== root.origin || !resolved.pathname.startsWith(root.pathname)) {
        return null;
    }
    return decodeURIComponent(resolved.pathname.slice(root.pathname.length));
}

/** The icon sprite, when the taxonomy module names one under the profile's folder. */
function spritePathOf(taxonomy: JsonObject | undefined, root: URL): string | null {
    return pagePathOf(str(obj(taxonomy?.["icons"])["spriteUrl"]), root);
}

/** An address the core does not place in the profile folder: a scheme, a root, the page's `profiles/`. */
const NOT_PROFILE_RELATIVE = /^(?:[a-z][a-z0-9+.-]*:|\/|profiles\/)/i;

/**
 * A table a layer's `join` reads, when its address names a file under the profile's folder. A
 * relative address is read from that folder, and is the path itself; the writing of before
 * (`profiles/…`) is resolved against the page, as the sprite's address is.
 */
function tablePathOf(table: unknown, root: URL): string | null {
    const url = str(obj(table)["url"]);
    if (url && !NOT_PROFILE_RELATIVE.test(url)) return url;
    return pagePathOf(url, root);
}

/**
 * The files a layer reads beside its data, when they are the profile's: the table of its `join`,
 * the correspondence table of `join.recode`, the image of its legend.
 */
function companionPathsOf(config: JsonObject, root: URL): (string | null)[] {
    const join = obj(config["join"]);
    const legend = str(obj(obj(config["data"])["raster"])["legendUrl"]);
    return [
        tablePathOf(join["table"], root),
        tablePathOf(obj(join["recode"])["table"], root),
        legend === "auto" ? null : pagePathOf(legend, root),
    ];
}

/** Reads the files of a profile's folder one at a time, within the byte limits of a draft. */
function folderReader(root: URL): (path: string) => Promise<Uint8Array | null> {
    let total = 0;
    return async (path) => {
        if (!isSafeProfilePath(path)) return null;
        // Named by the profile but outside its structure: handed over empty, never fetched, so
        // opening lists it as set aside instead of losing it without a word.
        if (profileFileKind(path) === null) return new Uint8Array(0);
        const response = await fetchWithTimeout(
            (input, init) => fetch(input, { ...init }),
            new URL(path, root).href,
            { cache: "no-cache" },
            READ_TIMEOUT_MS
        );
        if (!response.ok) return null;
        const bytes = new Uint8Array(await response.arrayBuffer());
        total += bytes.byteLength;
        if (bytes.byteLength > MAX_FILE_BYTES || total > MAX_PROFILE_BYTES) {
            throw new ServedTooLargeError();
        }
        return bytes;
    };
}

/** A served profile past the byte limits of a draft — refused by its true reason. */
class ServedTooLargeError extends Error {
    constructor() {
        super("Profile too large");
        this.name = "ServedTooLargeError";
    }
}

function parse(bytes: Uint8Array | null): JsonObject | undefined {
    if (!bytes) return undefined;
    try {
        const value = sanitizeJson(JSON.parse(new TextDecoder().decode(bytes)));
        return isJsonObject(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

/** The walk: every file read once, the JSON ones parsed as they come. */
function walker(fetchFile: (path: string) => Promise<Uint8Array | null>) {
    const entries: ReadEntry[] = [];
    const parsed = new Map<string, JsonObject>();
    const tried = new Set<string>();
    const take = async (path: string | null): Promise<JsonObject | undefined> => {
        if (path === null) return undefined;
        if (!tried.has(path)) {
            tried.add(path);
            const bytes = await fetchFile(path);
            if (bytes) {
                entries.push({ path, bytes });
                const json = path.endsWith(".json") ? parse(bytes) : undefined;
                if (json) parsed.set(path, json);
            }
        }
        return parsed.get(path);
    };
    return { entries, take };
}

/** Reads the layers: static ones through their configuration, template instances through theirs. */
async function readLayers(
    layers: JsonObject | undefined,
    take: (path: string | null) => Promise<JsonObject | undefined>,
    root: URL
): Promise<void> {
    for (const layer of arr(layers?.["layers"])) {
        const configFile = str(obj(layer)["configFile"]);
        if (!configFile) continue;
        const config = await take(configFile);
        if (!config) continue;
        const layerDir = configFile.replace(/\/[^/]+$/, "");
        for (const path of stylePathsOf(layerDir, obj(config["styles"]))) await take(path);
        await take(dataPathOf(layerDir, config));
        for (const path of companionPathsOf(config, root)) await take(path);
    }
    for (const tpl of arr(layers?.["layerTemplates"])) {
        const template = obj(obj(tpl)["template"]);
        for (const inst of arr(obj(tpl)["instances"])) {
            const id = str(obj(inst)["id"]);
            if (!id || !isIdentifier(id)) continue;
            const layerDir = `${LAYERS_DIR}/${id}`;
            for (const path of stylePathsOf(layerDir, obj(template["styles"]))) await take(path);
            const data = { ...obj(template["data"]), file: obj(inst)["dataFile"] ?? null };
            await take(dataPathOf(layerDir, { data }));
            // As the core expands it: an instance's own key wins over its template's, and its
            // `data` names a file, never a raster source.
            const merged = { ...template, ...obj(inst), data: null };
            for (const path of companionPathsOf(merged, root)) await take(path);
        }
    }
}

/**
 * Opens a profile the application serves.
 *
 * @param profileId - Its identifier, from {@link listServedProfiles}.
 * @param deps - Digest, byte store, SVG sanitiser.
 * @returns What opening produced.
 */
export async function readServedProfile(profileId: string, deps: OpenDeps): Promise<OpenResult> {
    try {
        return await readServedFolder(profileId, deps);
    } catch (error) {
        if (error instanceof ServedTooLargeError) return { kind: "refused", reason: "too-large" };
        throw error;
    }
}

/** `false` for a page a server gives in place of a missing file, with a status that says found. */
function isNotErrorPage({ path, bytes }: ReadEntry): boolean {
    if (path !== LICENCES_FILE) return true;
    return !/^\s*<(?:!doctype|html)/i.test(new TextDecoder().decode(bytes.subarray(0, 100)));
}

async function readServedFolder(profileId: string, deps: OpenDeps): Promise<OpenResult> {
    const base = `${readProfilesBasePath()}/${encodeURIComponent(profileId)}/`;
    const root = new URL(base, document.baseURI);
    const { entries, take } = walker(folderReader(root));
    const profile = await take(PROFILE_FILE);
    if (!profile) return { kind: "refused", reason: "no-profile" };
    const files = obj(profile["Files"]);
    for (const [key, value] of Object.entries(files)) {
        if (key !== "modules" && key !== "layersFile") await take(str(value));
    }
    const modules = new Map<string, JsonObject | undefined>();
    for (const [id, path] of Object.entries(obj(files["modules"]))) {
        modules.set(id, await take(str(path)));
    }
    await readLayers(await take(str(files["layersFile"])), take, root);
    await take(spritePathOf(modules.get("taxonomy"), root));
    await take(str(profile["bundleFile"]));
    await take(LICENCES_FILE);
    return openProfile(
        entries.filter(isNotErrorPage),
        isIdentifier(profileId) ? profileId : "profil",
        deps
    );
}
