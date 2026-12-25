/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Capability installer for the in-core `join` capability — presets build.
 *
 * Importing THIS file is the only thing a preset does to embark the join. It mounts
 * `GeoLeaf.Join` and fills two kernel slots: the layer-data enricher
 * (`kernel/shared/layer-data-enricher-slot.ts`), through which the loader hands over each
 * layer's prepared data and the offline pull asks for a layer's table to be kept, and the style-classes resolver (`kernel/shared/style-classes-slot.ts`),
 * through which a graduated style receives its rules.
 *
 * **Neither engine is imported here.** The enricher loads the join engine through the
 * declaration's `loader` (`join-capability.ts`), the first time a layer that declares a `join`
 * is prepared; the resolver loads the graduated-styles chunk the first time a style declares
 * `classes`. ⚠ This file must NEVER statically import `join-engine-entry.js`,
 * `classes-entry.js` or the modules under them: that would drag them, and the CSV parser, into
 * the eager boot closure of every bundle.
 *
 * **No `createModule`**: the capability has no lifecycle of its own — it acts when a layer asks.
 */

import type { CapabilityInstaller } from "../../contracts/preset.contract.js";
import { CapabilityRegistry } from "../../kernel/api/index.js";
import {
    provideLayerDataEnricher,
    provideStyleClassesResolver,
    type LayerDataEnricher,
    type StyleClassesResolver,
} from "../../kernel/shared/index.js";
import { Join } from "../../api/geoleaf.join.js";
import { JOIN_CAPABILITY, loadClassesEngine, loadedJoinEngine } from "./join-capability.js";

const ENRICHER: LayerDataEnricher = {
    async enrich(data, def, layerId, reason) {
        await CapabilityRegistry.ensureLoaded(JOIN_CAPABILITY.id);
        return loadedJoinEngine()?.enrichWithJoin(data, def, layerId, reason);
    },
    enrichNow(data, def, layerId, reason) {
        // Before the engine's load, no table can have been read: the caller falls back on `enrich`.
        return loadedJoinEngine()?.enrichWithJoinNow(data, def, layerId, reason) ?? false;
    },
    async keep(def, layerId) {
        // A layer without a join keeps nothing, and does not load the chunk to learn it.
        if (def.join === undefined) return false;
        await CapabilityRegistry.ensureLoaded(JOIN_CAPABILITY.id);
        return (await loadedJoinEngine()?.keepJoinTableOffline(def, layerId)) ?? false;
    },
};

const CLASSES_RESOLVER: StyleClassesResolver = {
    async resolve(layerId, classes, features, def) {
        return (await loadClassesEngine()).resolveStyleClasses(layerId, classes, features, def);
    },
};

/** Self-sufficient installer for the Join capability (attribute join and its report). */
export const JOIN_INSTALLER: CapabilityInstaller = {
    declaration: JOIN_CAPABILITY,

    registerGlobals(gl: Record<string, unknown>): void {
        gl.Join = Join;
        provideLayerDataEnricher(ENRICHER);
        provideStyleClassesResolver(CLASSES_RESOLVER);
    },
};
