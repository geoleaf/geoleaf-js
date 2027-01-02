/*!
 * GeoLeaf Core – Config / Module config (Plugin Contract v1)
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

import { isUnsafeKey } from "../../../utils/general/object-path-guard.js";
import { Log } from "../../../utils/log/index.js";
import { ConfigStore } from "../storage.js";
import { withoutMovedCredentials } from "./credential-address.js";

type Block = Record<string, unknown>;

/** A configuration, as far as it is read and written here: its bag of module blocks. */
interface ModulesHolder {
    modules?: unknown;
}

/** Minimal reader contract — satisfied by the Config ConfigStore. */
interface ConfigReader {
    get(path: string, defaultValue?: unknown): unknown;
}

/**
 * Reads a module configuration value from the `modules.<moduleId>` block.
 *
 * This is the canonical read path of the Plugin Contract v1 (INV-CONFIG):
 * every plugin declares its config under `modules.<id>` in the profile and
 * reads it through this accessor (exposed publicly as
 * `Config.getModuleConfig`). The deprecated legacy root-key fallback was
 * removed in S14 — the contract is frozen, `modules.<id>` is the only form.
 *
 * @param reader - Config storage exposing `get(path, defaultValue)`.
 * @param moduleId - Plugin module id (e.g. `"editor"`, `"connector"`).
 * @param key - Optional dot-notation key inside the module block; omit to
 *   read the whole block.
 * @param defaultValue - Returned when the block (or key) does not resolve.
 */
export function resolveModuleConfig<T = unknown>(
    reader: ConfigReader,
    moduleId: string,
    key?: string,
    defaultValue?: T
): T {
    const block = reader.get(`modules.${moduleId}`);
    if (block !== undefined) {
        if (!key) return block as T;
        const value = reader.get(`modules.${moduleId}.${key}`);
        return (value === undefined ? defaultValue : value) as T;
    }
    return defaultValue as T;
}

/** True when the value is a plain (non-array) object a block can be merged into or from. */
function _isBlock(v: unknown): v is Block {
    return !!v && typeof v === "object" && !Array.isArray(v);
}

/**
 * What the host wrote, per `modules` bag a profile was merged into. Every merge starts from it: a
 * profile neither inherits from the one before nor passes its own addresses off as the host's.
 */
const _hostBags = new WeakMap<object, Block>();

/** The host's part of `bag`, or `undefined` while no profile was merged into it. */
function _hostOf(bag: unknown): Block | undefined {
    return _isBlock(bag) ? _hostBags.get(bag) : undefined;
}

/** A copy of a block, down to the leaves of its plain objects and arrays. */
function _copyBlock(block: Block): Block {
    const entries = Object.entries(block).filter(([key]) => !isUnsafeKey(key));
    return Object.fromEntries(entries.map(([key, value]) => [key, _copy(value)]));
}

/** A copy down to the leaves of plain objects and arrays; anything else is shared. */
function _copy(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(_copy);
    return _isBlock(value) ? _copyBlock(value) : value;
}

/** What of `host` may stand beside the addresses of `over`; what may not is said, by its keys. */
function _judge(
    moduleId: string,
    host: Block,
    over: Block
): ReturnType<typeof withoutMovedCredentials> {
    const kept = withoutMovedCredentials(host, over);
    if (kept.dropped.length > 0) {
        Log.warn(
            `[GeoLeaf.Config] modules.${moduleId}: the profile names another address than the ` +
                "application's; the credential(s) set for it are not kept: " +
                `${kept.dropped.map((path) => path.join(".")).join(", ")}. ` +
                "Write the address and its credential in the same place."
        );
    }
    return kept;
}

/**
 * Notes, in the host's part of the live `modules` bag, what its code writes by path after a
 * profile was merged, so that the next profile is merged over it. Before any profile, the whole
 * bag is the host's and there is nothing to note.
 */
export function noteHostModule(bag: unknown, path: string, value: unknown): void {
    const host = _hostOf(bag);
    if (!host || !path.startsWith("modules.")) return;
    ConfigStore.set.call({ ...ConfigStore, _config: { modules: host } }, path, _copy(value));
}

/** Whether a value can hold keys: a plain object or an array. */
function _isContainer(value: unknown): value is Block {
    return typeof value === "object" && value !== null;
}

/** Deletes from `block` what each path leads to, where it leads somewhere. */
function _deletePaths(block: Block, paths: readonly (readonly string[])[]): void {
    for (const path of paths) {
        let parent: unknown = block;
        for (const key of path.slice(0, -1)) {
            parent = _isContainer(parent) ? parent[key] : undefined;
        }
        const last = path.at(-1);
        if (_isContainer(parent) && last !== undefined) delete parent[last];
    }
}

/**
 * Follows the host's part across a configuration applied over a loaded one (a second `init`), and
 * keeps its credentials away from the addresses the profile left there.
 *
 * @param before - The `modules` bag in place before.
 * @param config - The configuration once `written` is merged into it; its bag is corrected.
 * @param written - The `modules` bag just applied.
 */
export function reapplyHostModules(before: unknown, config: ModulesHolder, written: unknown): void {
    const host = _hostOf(before);
    const live = config.modules;
    if (!host || !_isBlock(before) || !_isBlock(written) || !_isBlock(live)) return;
    const next = ConfigStore.deepMerge(host, _copyBlock(written));
    for (const [moduleId, block] of Object.entries(_copyBlock(written))) {
        const [own, merged, left] = [next[moduleId], live[moduleId], before[moduleId]];
        if (!_isBlock(own) || !_isBlock(merged) || !_isBlock(left) || !_isBlock(block)) continue;
        _deletePaths(block, _judge(moduleId, own, merged).dropped);
        live[moduleId] = ConfigStore.deepMerge(left, block);
    }
    _hostBags.set(live, next);
}

/**
 * Merges an incoming `modules` bag into `target.modules` entry by entry. A wholesale
 * `target.modules = incoming` assignment would drop bag entries owned by other plugins and
 * declared elsewhere (e.g. in the boot config when the incoming bag comes from a profile).
 *
 * For the same module id, the two blocks are DEEP-MERGED, the incoming values winning
 * (`ConfigStore.deepMerge`; arrays and scalars replace). Until 3.20.5 the incoming block
 * replaced the existing one whole: a profile writing `modules.branding = { position }` lost
 * the application's `enabled`, and the capability switched off without a word. A block on
 * one side only is taken as is.
 *
 * One exception to « what the incoming block does not write is kept »: a credential of the host's
 * (`authHeader`, `serverHeaders`, `token`…) is not kept when the incoming block moves the
 * address it goes to, or gives it a first one on another origin than the page's. It is said in
 * the log, without its value. See `credential-address.ts`.
 *
 * Called again, it starts from what the HOST wrote, not from the previous result: the keys of the
 * profile before are gone, those of an absent `incoming` included, and a credential left out for
 * it is back if the new one leaves the address alone.
 */
export function mergeModulesBag(target: ModulesHolder, incoming: unknown): void {
    if (!target || typeof target !== "object" || Array.isArray(target)) return;
    const known = _hostOf(target.modules);
    if (!_isBlock(incoming)) {
        if (!known) return;
        incoming = {};
    }
    const host = known ?? _copyBlock(_isBlock(target.modules) ? target.modules : {});
    const bag: Block = known
        ? _copyBlock(known)
        : { ...(_isBlock(target.modules) && target.modules) };
    target.modules = bag;
    _hostBags.set(bag, host);
    for (const [moduleId, value] of Object.entries(incoming as Record<string, unknown>)) {
        // @security A profile is untrusted JSON, and `JSON.parse` yields `__proto__`
        // as an OWN property — so `Object.entries` lists it here and the assignment
        // below would hit the inherited setter and re-parent the bag. No module id is
        // ever one of the blocked keys, so refusing them costs nothing legitimate.
        // Skip the entry rather than abort: a profile mixing a hostile id with real
        // ones still has to configure the real ones.
        if (isUnsafeKey(moduleId)) continue;
        const existing = bag[moduleId];
        bag[moduleId] =
            _isBlock(existing) && _isBlock(value)
                ? ConfigStore.deepMerge(_judge(moduleId, existing, value).block, value)
                : value;
    }
}
