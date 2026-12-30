/*!
 * @geoleaf/core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/** Which functions of a module or of a plugin loaded on demand may be offered, and their icons. */

import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import type { IModuleUISlot } from "../../contracts/core-module.contract.ts";
import { isCapabilityOffered, isOwnerAvailable } from "./slot-availability.js";

/**
 * SVG tags allowed in module-provided icon markup.
 *
 * The interface routes these icons through `DOMSecurity.setSafeHTML` with this allowlist.
 */
export const UI_SLOT_SVG_TAGS: string[] = [
    "svg",
    "path",
    "circle",
    "rect",
    "line",
    "polyline",
    "polygon",
    "g",
    "defs",
    "use",
];

/**
 * Hides the icons a module's markup put in a control from assistive technologies.
 *
 * A slot icon decorates a button that carries its own name (`aria-label`, `title`); left in
 * the accessibility tree, each `<svg>` is an image with no alternative (RGAA 1.2.4). Run after
 * the markup is set: the sanitizer keeps tags, the hiding is posted here, by the core.
 *
 * @param control The button that received the icon markup.
 */
export function hideSlotIcons(control: Element): void {
    for (const svg of control.querySelectorAll("svg")) {
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("focusable", "false");
    }
}

/**
 * Guard members read off an `IModuleUISlot` entry.
 *
 * Structural, so that it accepts a menu function as well as the two older button declarations.
 */
interface UISlotGuards {
    profileKey?: string;
    /**
     * Legacy profile key, read **only** when {@link UISlotGuards.profileKey} is not
     * defined in the loaded configuration.
     *
     * 🛑 **Why this field exists, and why it is not debt.** `INV-CONFIG` (Plugin
     * Contract v1 §5, frozen) requires a plugin's configuration to live under
     * `modules.<pluginId>`. Five plugins declared their button under `ui.show<Name>`
     * — outside that branch. Migrating dryly would have made **a button disappear**
     * for any integrator whose profile carries the old key: measured, two of them
     * (`ui.showEditor`, `ui.showCacheButton`) are declared in
     * `profiles/schemas/ui.schema.json` **and** carried by three repo profiles.
     *
     * The canonical key **wins whenever present**; the legacy one serves only as a
     * fallback. An already-migrated profile therefore never depends on this field,
     * and an old profile keeps working unmodified — migration is nobody's burden.
     *
     * ⚠️ **Do not use it to introduce a second convention.** It exists only to
     * absorb the ones that predate `INV-CONFIG`; a new plugin declaring it would
     * invent debt instead of settling it. `PC-14` guards this point.
     */
    legacyProfileKey?: string;
    defaultVisible?: boolean;
    requiresPlugin?: string;
}

/** How the caller wants the guards evaluated. */
interface UISlotVisibilityOptions {
    /** Evaluate the `requiresPlugin` guard. Lazy slots skip it — they are the plugin. */
    checkRequiresPlugin: boolean;
    /** Use `defaultVisible` as the config fallback. Lazy slots always fall back to visible. */
    useDefaultVisible: boolean;
    /**
     * Plugin id whose `modules.<id>.enabled` flag gates this slot — set by the LAZY renderers
     * only, and deliberately left unset on the registry path.
     *
     * 🛑 **Why this field exists: without it, the same profile flag yielded two
     * OPPOSITE verdicts depending on the load path.** The `entry.ts` of `print`,
     * `measure` and `editor` wraps its registration in
     * `if (getXConfig().enabled !== false)` — a disabled module therefore has no
     * button for an integrator loading the bundle themselves.
     * ⚠️ **Three other lazy-slot plugins do NOT gate** (`table`, `geocoding`,
     * `position-share`): the field is thus set by the renderers **as an opt-in**,
     * never uniformly — see `PluginLazyUI.gateOnModuleEnabled`. The lazy slot,
     * meanwhile, is declared by `apps/geoleaf-app/init.js` **before the profile
     * loads**: it cannot read `enabled` at declaration time, and so never read it.
     * Measured on 20/08/2026 on `demo.full`: `modules.print.enabled: false` → 0
     * buttons through the eager path, 1 VISIBLE button through the lazy path.
     *
     * The guard is therefore set HERE, at RENDER, the only moment the merged
     * configuration exists.
     *
     * ⚠️ **Not used on the registry path**: in-core capabilities have their own
     * grid (`presets/apply-preset.ts`), and a plugin registered there before the
     * profile loads says `enabled: false` through `IModuleUISlot.isAvailable()`,
     * read at render like this one. A uniform gate there would hide the slots of
     * plugins whose `enabled` does not mean "feature absent".
     */
    moduleGateId?: string;
    /** Capability the slot needs — `IModuleUISlot.requiresCapability`, both paths. */
    requiresCapability?: string;
    /** The owner's predicate and id — `IModuleUISlot.isAvailable`, registry path. */
    availability?: { owner: string; predicate: () => boolean };
}

/**
 * The capability and availability guards of a slot, as the menu reads them.
 *
 * Conditional spreads, not `: undefined` — `exactOptionalPropertyTypes` refuses an explicit
 * `undefined` on an optional property.
 *
 * @param id - The slot id, named in the log line of a throwing predicate.
 * @param slot - The slot declaration.
 * @returns The two options, each present only when the slot declares it.
 */
export function slotAvailabilityOptions(
    id: string,
    slot: Pick<IModuleUISlot, "requiresCapability" | "isAvailable">
): Pick<UISlotVisibilityOptions, "requiresCapability" | "availability"> {
    const predicate = slot.isAvailable;
    return {
        ...(slot.requiresCapability ? { requiresCapability: slot.requiresCapability } : {}),
        ...(predicate
            ? { availability: { owner: id, predicate: () => predicate.call(slot) } }
            : {}),
    };
}

/** A lazy-plugin UI slot — an `IModuleUISlot` paired with the action and the plugin it belongs to. */
interface LazyUISlot extends IModuleUISlot {
    /** The action, i.e. the 1st argument of `registerLazyForAction`. */
    id: string;
    /**
     * Owning plugin, i.e. the 2nd argument of `registerLazyForAction`. Gates on
     * `modules.<pluginName>.enabled` when `gateOnModuleEnabled` is set.
     */
    pluginName: string;
    /** Opt-in for the `modules.<pluginName>.enabled` guard — see `PluginLazyUI`. */
    gateOnModuleEnabled?: boolean;
}

/**
 * How the guards of a lazy slot are evaluated.
 *
 * The slot IS the plugin, so `requiresPlugin` is not asked and the button defaults to visible.
 * `modules.<plugin>.enabled` gates it only when the slot opted in: for some plugins `enabled`
 * does not mean « feature absent » (detailed motive on `PluginLazyUI.gateOnModuleEnabled`).
 *
 * @param slot - The slot, as `registerLazyForAction()` declared it.
 * @returns The options to pass to {@link resolveUISlotVisibility}.
 */
export function lazySlotOptions(slot: LazyUISlot): UISlotVisibilityOptions {
    return {
        checkRequiresPlugin: false,
        useDefaultVisible: false,
        ...(slot.gateOnModuleEnabled ? { moduleGateId: slot.pluginName } : {}),
        ...(slot.requiresCapability ? { requiresCapability: slot.requiresCapability } : {}),
    };
}

/** Subset of `GeoLeaf.plugins` read when listing the lazy slots. */
interface LazySlotPluginsLike {
    getLazyUISlots?: () => LazyUISlot[] | undefined;
}

/**
 * The lazy-plugin slots the menu reads, in the order they were declared.
 *
 * Every slot declared with `GeoLeaf.plugins.registerLazyForAction()`, its bundle loaded or
 * not — the interface is rebuilt at every boot, and a plugin loaded since the first one must find
 * its button again after `GeoLeaf.mount()` — **except** a slot the module registry declares
 * under the same id.
 *
 * 🛑 **That exception is what keeps the two paths from answering twice.** A plugin loaded
 * BEFORE the boot registers its own slot with the module registry, and the registry loop of
 * the menu judges it with the plugin's guards (`defaultVisible`, `requiresPlugin`). Offered
 * here as well, the same button would be judged a second time with the lazy path's guards,
 * which default to visible: a button the first verdict hid would come back. A plugin loaded
 * AFTER the boot declares no slot there, and is drawn from this list — at the first boot and
 * at every one after it, from the same declaration.
 *
 * @returns The slots to draw; empty without a plugin registry.
 */
export function lazySlotsToDraw(): LazyUISlot[] {
    const gl = getGeoLeaf();
    const slots = (gl?.plugins as LazySlotPluginsLike | undefined)?.getLazyUISlots?.() ?? [];
    if (slots.length === 0) return slots;
    const declared = new Set<string>();
    for (const mod of gl?.registry?.getAll() ?? []) {
        if (mod.ui !== undefined) declared.add(mod.id);
    }
    return slots.filter((slot) => !declared.has(slot.id));
}

/** Subset of `GeoLeaf.Config` read when resolving `profileKey` visibility. */
interface SlotConfigLike {
    get?: (key: string, def?: unknown) => unknown;
}

/** Subset of `GeoLeaf.plugins` read when resolving the `requiresPlugin` guard. */
interface SlotPluginsLike {
    isLoaded?: (name: string) => boolean;
    isLazyAvailable?: (name: string) => boolean;
}

/*
 * Resolves the configured visibility, canonical key first, legacy as fallback.
 *
 * 🛑 **THE `undefined` SENTINEL IS WHAT MAKES THE FALLBACK POSSIBLE**, and it is not
 * decorative: `get(key, fallback)` returns the fallback when the key is absent,
 * which makes "not declared" and "declared `true`" **indistinguishable**. Querying
 * with no default distinguishes the three states — absent, `true`, `false` — the
 * only way to know whether the legacy key must be consulted.
 *
 * The canonical key **wins whenever present**; the legacy one only speaks in its
 * silence. An already-migrated profile is therefore never governed by the old
 * value, even if it still lingers in the file — otherwise the fallback would be a
 * trap instead of a transition.
 *
 * 📌 Extracted from {@link resolveUISlotVisibility} on 17/08/2026: the fallback
 * pushed its cyclomatic complexity to **22 for a ceiling of 20**, and the lint said
 * so. The threshold played its role — the guard did two things, it now does one per
 * function.
 */
function _configuredVisibility(
    def: UISlotGuards,
    opts: UISlotVisibilityOptions
): boolean | undefined {
    const cfg = getGeoLeaf()?.Config as SlotConfigLike | undefined;
    let visible = cfg?.get?.(def.profileKey as string, undefined);
    if (visible === undefined && def.legacyProfileKey) {
        visible = cfg?.get?.(def.legacyProfileKey, undefined);
    }
    if (visible === undefined) {
        return opts.useDefaultVisible ? (def.defaultVisible ?? true) : true;
    }
    return visible as boolean;
}

/**
 * Resolves whether a registry / lazy-plugin UI slot button should be rendered.
 *
 * Five guards, in order:
 * 1. `profileKey` — hidden when `Config.get(profileKey)` is explicitly `false`.
 * 2. `requiresPlugin` — hidden unless the plugin is loaded OR lazy-available.
 * 3. `moduleGateId` — hidden when `modules.<id>.enabled` is explicitly `false` (lazy slots only).
 * 4. `requiresCapability` — hidden when the capability is known absent or switched off.
 * 5. `availability` — hidden when the owner's `isAvailable()` answers `false` (registry path).
 *
 * @param def - The slot definition carrying the guard fields.
 * @param opts - Which guards to apply and how to resolve the config fallback.
 * @returns `true` when the button should be built, `false` when a guard rejects it.
 */
export function resolveUISlotVisibility(def: UISlotGuards, opts: UISlotVisibilityOptions): boolean {
    // Guard 1 — profileKey: respect config-driven visibility (IModuleUISlot contract)
    if (def.profileKey && _configuredVisibility(def, opts) === false) return false;

    // Guard 2 — requiresPlugin: show if loaded OR lazy-available (S4 lazy-load)
    if (opts.checkRequiresPlugin && def.requiresPlugin) {
        const pluginReg = getGeoLeaf()?.plugins as SlotPluginsLike | undefined;
        const loaded = pluginReg?.isLoaded?.(def.requiresPlugin);
        const lazyAvailable = pluginReg?.isLazyAvailable?.(def.requiresPlugin);
        if (!loaded && !lazyAvailable) return false;
    }

    // Guard 3 — module gate: do not offer a slot for a module the profile switched off.
    //
    // 🛑 OPT-OUT (`=== false`), and this is not a style detail: it is the EXACT
    // semantics of the `!== false` the three `entry.ts` carry. An `=== true` would
    // make any button whose profile does not declare the module disappear —
    // measured, the former test-bench profile declared NEITHER `print`, NOR `measure`, NOR
    // `editor`, and their three buttons are legitimate. Only an EXPLICIT
    // deactivation removes the button.
    if (opts.moduleGateId) {
        const cfg = getGeoLeaf()?.Config as SlotConfigLike | undefined;
        if (cfg?.get?.(`modules.${opts.moduleGateId}.enabled`, undefined) === false) return false;
    }

    // Guards 4 and 5 — a slot that can only fail is not offered (`slot-availability.ts`).
    if (opts.requiresCapability && !isCapabilityOffered(opts.requiresCapability)) return false;
    if (opts.availability) {
        return isOwnerAvailable(opts.availability.owner, opts.availability.predicate);
    }

    return true;
}
