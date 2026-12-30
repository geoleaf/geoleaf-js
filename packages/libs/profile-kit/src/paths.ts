/*!
 * @geoleaf/profile-kit — paths inside a profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where a file of a profile may live, and what an identifier may look like.
 *
 * A path is profile-relative and built by the domain from identifiers it has checked — never
 * from a string a user typed or an archive declared. Everything that turns into a path or an
 * address on a server goes through here first: a `../` that slipped through would write outside
 * the profile folder on the server that publishes it.
 */

/** The profile's root document. */
export const PROFILE_FILE = "profile.json";

/** The folder of the core files (`basemaps.json`, `layers.json`, …). */
export const CORE_DIR = "config/core";

/** The folder of the module files (`<module>.json`). */
export const PLUGINS_DIR = "config/plugins";

/** The folder that holds one sub-folder per layer. */
export const LAYERS_DIR = "layers";

/**
 * Identifier of a layer, a module or a style: lowercase letters, digits, hyphens and underscores,
 * starting with a letter or a digit. It becomes a folder or a file name on any server, so it
 * carries no dot, no slash, no case a file system could fold. The underscore is there because
 * existing profiles name their layers with it — a studio that refused them could not open them.
 */
const IDENTIFIER = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/**
 * The device names of Windows, in any case. Windows opens the device instead of a file named after
 * one, alone or followed by an extension (`con`, `NUL.json`, `com1.geojson`), in any folder: a
 * profile carrying one would read or write the console, a port or nothing at all. The superscript
 * digits are devices too, and so are the two halves of the console, `CONIN$` and `CONOUT$`, and the old
 * `CLOCK$`.
 */
const WINDOWS_DEVICE =
    /^(?:con|prn|aux|nul|conin\$|conout\$|clock\$|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])$/i;

/**
 * A segment Windows reads as another name: it drops a trailing dot or space (`a.json.` is
 * `a.json`), and a colon opens a stream of the file (`a.json:x`) rather than a file of its own.
 */
const WINDOWS_ALIAS = /[:]|[. ]$/;

/** Tells whether a file or folder name opens a device of Windows: its part before the first dot. */
function isWindowsDevice(name: string): boolean {
    return WINDOWS_DEVICE.test((name.split(".")[0] ?? "").trimEnd());
}

/**
 * Tells whether a string can name a layer, a module or a style.
 *
 * @param value - The candidate identifier.
 * @returns `true` when it matches `[a-z0-9][a-z0-9_-]*`, 64 characters at most, and is not a
 *   device name of Windows (`con`, `prn`, `aux`, `nul`, `com0`–`com9`, `lpt0`–`lpt9`).
 * @example
 * isIdentifier("road-works"); // true
 * isIdentifier("road_works"); // true
 * isIdentifier("../x");       // false
 * isIdentifier("nul");        // false
 */
export function isIdentifier(value: string): boolean {
    return IDENTIFIER.test(value) && !isWindowsDevice(value);
}

/**
 * Tells whether a profile-relative path is safe to read from or write to: forward slashes only,
 * no empty, `.` or `..` segment, nothing absolute (`/x`, `C:`, `\\host`), no control character,
 * no segment that is a device name of Windows (`con`, `NUL.json`, `com1.geojson`, `CONIN$`), no
 * colon and no segment ending in a dot or a space — Windows would read another name.
 *
 * @param path - A path as stored in the draft, or read from an archive or a restored draft.
 * @returns `true` when the path stays inside the profile folder.
 * @example
 * isSafeProfilePath("layers/sites/sites_config.json"); // true
 * isSafeProfilePath("layers/../../etc/passwd");        // false
 * isSafeProfilePath("layers/nul/nul_config.json");     // false
 */
export function isSafeProfilePath(path: string): boolean {
    if (path === "" || path.length > 512) return false;
    if (path.includes("\\") || path.startsWith("/") || /^[a-z]:/i.test(path)) return false;
    // eslint-disable-next-line no-control-regex -- the control range IS what is refused
    if (/[\u0000-\u001f\u007f]/.test(path)) return false;
    return path
        .split("/")
        .every(
            (segment) =>
                segment !== "" &&
                segment !== "." &&
                segment !== ".." &&
                !isWindowsDevice(segment) &&
                !WINDOWS_ALIAS.test(segment)
        );
}

/**
 * The configuration file of a layer.
 *
 * @param layerId - A checked identifier ({@link isIdentifier}).
 * @returns `layers/<id>/<id>_config.json`.
 */
export function layerConfigPath(layerId: string): string {
    return `${LAYERS_DIR}/${layerId}/${layerId}_config.json`;
}

/**
 * Where a layer's data file sits in its profile — the core's rule: under the layer's own folder,
 * unless the folder begins with `../`, which is read once from the PROFILE folder. That is how
 * several layers share the file of one.
 *
 * @param layerId - A checked layer identifier.
 * @param directory - What `data.directory` says; empty or absent, the layer folder itself.
 * @param file - What `data.file` says, not an address.
 * @returns The profile-relative path, to be checked with {@link isSafeProfilePath} before use.
 * @example
 * layerDataPath("sites", "data", "sites.geojson"); // "layers/sites/data/sites.geojson"
 * layerDataPath("sites_2020", "../layers/sites/data", "sites.geojson"); // the same file
 */
export function layerDataPath(
    layerId: string,
    directory: string | null | undefined,
    file: string
): string {
    const path = directory ? `${directory}/${file}` : file;
    return path.startsWith("../") ? path.slice(3) : `${LAYERS_DIR}/${layerId}/${path}`;
}

/** The folder of a layer's styles, relative to the layer folder — what `styles.directory` says. */
export const STYLES_DIR = "styles";

/**
 * Where a layer's style lives.
 *
 * @param layerId - A checked layer identifier.
 * @param styleId - A checked style identifier.
 * @returns `layers/<layerId>/styles/<styleId>.json`.
 * @example
 * layerStylePath("sites", "default"); // "layers/sites/styles/default.json"
 */
export function layerStylePath(layerId: string, styleId: string): string {
    return `${LAYERS_DIR}/${layerId}/${STYLES_DIR}/${styleId}.json`;
}

/**
 * The layer whose style a path names — the inverse of {@link layerStylePath}.
 *
 * @param path - A profile-relative path.
 * @returns The layer identifier, or `null` when the path is not a style file of a layer.
 * @example
 * layerOfStylePath("layers/sites/styles/default.json"); // "sites"
 * layerOfStylePath("layers/sites/sites_config.json"); // null
 */
export function layerOfStylePath(path: string): string | null {
    const parts = path.split("/");
    return parts.length === 4 && parts[0] === LAYERS_DIR && parts[2] === STYLES_DIR
        ? (parts[1] ?? null)
        : null;
}

/**
 * The file of a module.
 *
 * @param moduleId - A checked identifier ({@link isIdentifier}).
 * @returns `config/plugins/<id>.json`.
 */
export function moduleFilePath(moduleId: string): string {
    return `${PLUGINS_DIR}/${moduleId}.json`;
}
