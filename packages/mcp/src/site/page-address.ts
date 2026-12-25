/*!
 * @geoleaf/mcp — the addresses of a profile that the page reads
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Two keys of a profile name one of its images by an address the PAGE reads, not the profile: the
 * icon sprite of the taxonomy module, and the legend image of a raster layer. A profile is written
 * for a page that sits next to its `profiles/` folder (`../profiles/<id>/icons/…`); a site's page
 * sits above it, and so does the preview's, at `/s/<key>/`. At the root of a host the browser
 * resolves both to the same file; under a path, the image was asked one folder too high: the map
 * showed no icon, and the legend lost its entry.
 */

import {
    type JsonObject,
    type JsonValue,
    LAYERS_DIR,
    type ProfileDraft,
    getAt,
    isJsonObject,
    layerConfigPath,
    materialize,
    moduleFilePath,
    parsePointer,
    sanitizeJson,
    setAt,
    setValue,
} from "@geoleaf/profile-kit";

/** The taxonomy module's file, which holds the sprite's address. */
const TAXONOMY_PATH = moduleFilePath("taxonomy");

/** The sprite's address, in the taxonomy module. */
const SPRITE_KEY = "/icons/spriteUrl";

/** The legend image's address, in a layer's configuration. */
const LEGEND_KEY = "/data/raster/legendUrl";

/**
 * The path, in this profile, that an address names through a `profiles/` folder written from the
 * host's root or from a nearby one; `null` for any other address — `//profiles/…` names a host.
 */
function ownPath(address: JsonValue | undefined, id: string): string | null {
    if (typeof address !== "string" || address.startsWith("//")) return null;
    const steps = address.split("/");
    const at = steps.indexOf("profiles");
    const isNear = steps.slice(0, Math.max(at, 0)).every((s) => ["", ".", ".."].includes(s));
    return at < 0 || !isNear || steps[at + 1] !== id ? null : steps.slice(at + 2).join("/");
}

/** An address of this profile's folder, for a page that sits above `profiles/`. */
const fromPageAbove = (id: string, path: string): string => `profiles/${id}/${path}`;

/** The document, the image it names at `pointer` addressed from a page above `profiles/`. */
function readdressed(document: JsonObject, pointer: string, id: string): JsonObject {
    const keys = parsePointer(pointer) ?? [];
    const path = ownPath(getAt(document, keys), id);
    return path === null ? document : setAt(document, keys, fromPageAbove(id, path));
}

/**
 * Names the profile's own images from the preview page, in a compiled bundle. A missing file is
 * still asked for: the page then reports it by its real address.
 *
 * @param bundle - The compiled bundle, as shown.
 * @param id - The profile shown.
 * @returns The bundle, its sprite and its legend images named `profiles/<id>/…`; an address
 *   outside this profile's folder is left as written.
 */
export function withPreviewAddresses(
    bundle: Readonly<Record<string, unknown>>,
    id: string
): Readonly<Record<string, unknown>> {
    const written = sanitizeJson(bundle);
    if (!isJsonObject(written)) return bundle;
    const document = readdressed(written, `/modules/taxonomy${SPRITE_KEY}`, id);
    const configs = document["layerConfigs"];
    const layers = isJsonObject(configs) ? Object.keys(configs) : [];
    return layers.reduce(
        (done, layer) => readdressed(done, `/layerConfigs/${layer}${LEGEND_KEY}`, id),
        document
    );
}

/**
 * Names the profile's own images from the page of the site that holds it.
 *
 * @param draft - The draft being exported as a site.
 * @returns The draft, its sprite and its legend images named `profiles/<id>/…`; an address that
 *   names no file of this profile — another host's, a missing one — is left as written.
 */
export function withSiteAddresses(draft: ProfileDraft): ProfileDraft {
    const layers = [...draft.files.keys()].filter(
        (path) => path === layerConfigPath(path.slice(LAYERS_DIR.length + 1).split("/")[0] ?? "")
    );
    const named = [[TAXONOMY_PATH, SPRITE_KEY], ...layers.map((path) => [path, LEGEND_KEY])];
    return named.reduce((done, [file = "", pointer = ""]) => {
        const source = done.files.get(file);
        if (source === undefined) return done;
        const written = getAt(
            materialize(source, () => undefined),
            parsePointer(pointer) ?? []
        );
        const path = ownPath(written, done.id);
        if (path === null || !done.assets.has(path)) return done;
        return setValue(file, pointer, fromPageAbove(done.id, path)).apply(done);
    }, draft);
}
