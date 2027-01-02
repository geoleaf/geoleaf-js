/*!
 * GeoLeaf Core – Config / Accessors
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * @sideEffectGraft packages/core/src/globals/globals.config.ts
 *
 * ✅ ASSUMED as a module-level state, decided 24-25/08/2026 — not a side effect awaiting
 * conversion. Converting the graft to plain exports would force the anchor to know every
 * member it re-exports, for nothing measurable: the graft is declared (this mark), anchored
 * (the bare import the mark names), and guarded (the graft gate reddens if either
 * disappears). What would REOPEN the decision is a second writer grafting onto the same
 * base — not a re-reading of this file.
 *
 * ⚠️ **SIDE-EFFECT module**: grafts 9 accessors onto `Config` at import, via a
 * local re-binding `C`. It exports nothing that is consumed, so
 * no dead-code instrument can see it live — ESLint, `check-orphan-exports` and a
 * human read all declared it dead **in concert, and all three were wrong**. A
 * side-effect module has no consumer, by definition.
 *
 * **Its only anchor is a BARE import in `globals.config.ts`.** Removing it drops
 * this file from the graph **silently**: the test suite stays green, and the
 * symptom is a production `TypeError`. It happened (July 2026, caught within the
 * hour). `GRAFT-03` now guards that the anchor still imports it.
 */
import { Log } from "../../../utils/log/index.js";
import { Config } from "./config-core.js";
import { noteHostModule, resolveModuleConfig } from "./module-config.js";
import { ConfigStore } from "../storage.js";
import { ProfileManager } from "../profile.js";
import type { GeoLeafConfig } from "./config-types.js";

// No local interface, no cast: `Config` is already typed as the complete `ConfigFacade`
// (config-types.ts), which declares the members this module grafts. Adding one here means
// declaring it there first — that is the point.
const C = Config;

C.getAll = function (): GeoLeafConfig {
    if (!this._isLoaded) {
        this._initSubModules();
    }
    const Storage = ConfigStore;
    return Storage?.getAll ? Storage.getAll() : this._config;
};

C.get = function <T = unknown>(path: string, defaultValue?: T): T {
    if (!this._isLoaded) {
        this._initSubModules();
    }
    const Storage = ConfigStore;
    const value = Storage?.get ? Storage.get(path, defaultValue) : defaultValue;
    return value as T;
};

/**
 * Reads a plugin module configuration value from the `modules.<moduleId>`
 * block (Plugin Contract v1, INV-CONFIG — the only supported form). Canonical
 * read path for plugins: e.g.
 * `GeoLeaf.Config.getModuleConfig("offline", "cache.enableProfileCache", true)`.
 */
C.getModuleConfig = function <T = unknown>(moduleId: string, key?: string, defaultValue?: T): T {
    if (!this._isLoaded) {
        this._initSubModules();
    }
    return resolveModuleConfig(ConfigStore, moduleId, key, defaultValue);
};

C.set = function (path: string, value: unknown): void {
    // Same guard as `get`: a `set` made before anything read the configuration used to find
    // the store unwired and drop the value — hidden only because a label resolved at import
    // happened to call `get` first.
    if (!this._isLoaded) {
        this._initSubModules();
    }
    const Storage = ConfigStore;
    if (Storage?.set) {
        noteHostModule(Storage.get("modules"), path, value);
        Storage.set(path, value);
    } else {
        Log.warn("[GeoLeaf.Config] Storage module unavailable for set().");
    }
};

C.getSection = function (sectionName: string, defaultValue?: unknown): unknown {
    const Storage = ConfigStore;
    return Storage?.getSection ? Storage.getSection(sectionName, defaultValue) : defaultValue;
};

C.getActiveProfileId = function (): string | null {
    const Profile = ProfileManager;
    return Profile?.getActiveProfileId ? Profile.getActiveProfileId() : null;
};

C.getActiveProfile = function (): Record<string, unknown> | null {
    const Profile = ProfileManager;
    return Profile?.getActiveProfile ? Profile.getActiveProfile() : null;
};

C.getActiveProfileMapping = function (): Record<string, unknown> | null {
    const Profile = ProfileManager;
    return Profile?.getActiveProfileMapping ? Profile.getActiveProfileMapping() : null;
};

C.isProfilePoiMappingEnabled = function (): boolean {
    const Profile = ProfileManager;
    return Profile?.isProfilePoiMappingEnabled ? Profile.isProfilePoiMappingEnabled() : true;
};

export { Config };
