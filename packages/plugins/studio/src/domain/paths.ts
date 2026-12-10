/*!
 * @geoleaf-plugins/studio — paths inside a profile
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
 * Tells whether a string can name a layer, a module or a style.
 *
 * @param value - The candidate identifier.
 * @returns `true` when it matches `[a-z0-9][a-z0-9_-]*`, 64 characters at most.
 * @example
 * isIdentifier("road-works"); // true
 * isIdentifier("road_works"); // true
 * isIdentifier("../x");       // false
 */
export function isIdentifier(value: string): boolean {
    return IDENTIFIER.test(value);
}

/**
 * Tells whether a profile-relative path is safe to read from or write to: forward slashes only,
 * no empty, `.` or `..` segment, nothing absolute (`/x`, `C:`, `\\host`), no control character.
 *
 * @param path - A path as stored in the draft, or read from an archive or a restored draft.
 * @returns `true` when the path stays inside the profile folder.
 * @example
 * isSafeProfilePath("layers/sites/sites_config.json"); // true
 * isSafeProfilePath("layers/../../etc/passwd");        // false
 */
export function isSafeProfilePath(path: string): boolean {
    if (path === "" || path.length > 512) return false;
    if (path.includes("\\") || path.startsWith("/") || /^[a-z]:/i.test(path)) return false;
    // eslint-disable-next-line no-control-regex -- the control range IS what is refused
    if (/[\u0000-\u001f\u007f]/.test(path)) return false;
    return path
        .split("/")
        .every((segment) => segment !== "" && segment !== "." && segment !== "..");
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
