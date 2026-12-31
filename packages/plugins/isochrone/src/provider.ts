/*!
 * @geoleaf-plugins/isochrone — Provider registry and factory
 *
 * The seam every routing engine plugs into: one registry, and one place where an address is
 * accepted or refused. Decalqued from `@geoleaf-plugins/routing`, including its refusal of
 * anything that is not `https://` and of a provider that credits nothing.
 *
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { Log } from "@geoleaf/host-runtime";
import type { IIsochroneProvider, IsochroneProviderFactory } from "./model.js";
import { getPluginConfig, type PluginConfig } from "./config.js";
import { getOverrides } from "./runtime-overrides.js";
import { parseEndpoint } from "./request-url.js";

/**
 * The registered providers, by id.
 *
 * ⚠️ **Populated by `providers/builtins.js`, a side-effect import of `entry.ts`** — not by this
 * file. It stays empty in a test that imports only this module, which is what lets the "no
 * provider registered" case be exercised at all.
 */
const ADAPTERS = new Map<string, IsochroneProviderFactory>();

/** What `getProvider()` answers: who computes, and what their data owes. */
export interface ProviderIdentity {
    /** The provider's stable identifier. */
    readonly id: string;
    /** The credit its data requires, ready to display. Never empty — an empty one is refused. */
    readonly attribution: string;
}

/**
 * Registers a routing engine under `id`.
 *
 * Registering twice under one id replaces the first: an integrator overriding the built-in
 * with their own instance is the reason the door exists.
 *
 * @param id Provider identifier, matched against `modules.isochrone.provider`.
 * @param factory Builds the provider for a resolved address.
 */
export function registerProvider(id: string, factory: IsochroneProviderFactory): void {
    ADAPTERS.set(id, factory);
}

/**
 * Resolves the address the next computation would call, or refuses it.
 *
 * Two sources, in this order: the one given at runtime through `configure()`, the one the
 * profile declares.
 *
 * 🛑 **An address that is refused is never replaced by the next source.** A silent fallback
 * would hide the refusal behind a computation that works — against an engine nobody chose.
 *
 * 🛑 **There is no default address, and the console says so.** A public engine is someone's
 * server, under terms the integrator has to accept — a volume, a credit, a use. Calling one
 * because a profile names none would choose it in their place.
 *
 * @param config The merged plugin configuration.
 * @returns The address to use, or `null` when the one that applies is refused or absent.
 */
export function resolveEndpoint(config: PluginConfig): string | null {
    const runtime = getOverrides()?.endpoint;
    const declared = runtime ?? (config.endpoint !== "" ? config.endpoint : undefined);
    if (declared !== undefined) return parseEndpoint(declared) === null ? null : declared;
    Log.warn(
        "[isochrone] no engine address: set `modules.isochrone.endpoint` in the profile, or call " +
            "`GeoLeaf.Isochrone.configure()`. Nothing is computed until then."
    );
    return null;
}

/**
 * Creates the provider a configuration asks for.
 *
 * Answers `null` — rather than falling back to another engine — when the provider is unknown,
 * when its address is absent or refused, or when it declares no credit.
 *
 * @param config The merged plugin configuration. Defaults to the live one.
 * @returns The provider, or `null` with nothing substituted.
 */
export function createProvider(
    config: PluginConfig = getPluginConfig()
): IIsochroneProvider | null {
    const factory = ADAPTERS.get(config.provider);
    if (!factory) return null;

    const endpoint = resolveEndpoint(config);
    if (endpoint === null) return null;

    // The host's parameters go to the host's address, and to no other.
    const host = getOverrides();
    const provider = factory(endpoint, {
        query: (host?.endpoint === endpoint && host.query) || {},
        timeoutMs: config.timeoutMs,
    });

    // 🛑 A provider with no credit is REFUSED, exactly like an address that is not HTTPS. The
    // built-in engine routes on OpenStreetMap, whose licence requires attribution wherever the
    // derived work is shown. ⚠️ Refused rather than given a default credit: inventing one for
    // an unknown engine would attribute data to a source that may not have produced it.
    if (typeof provider?.attribution !== "string" || provider.attribution.trim() === "") {
        Log.warn(
            `[isochrone] provider "${config.provider}" declares no attribution — refused. ` +
                "Routed data almost always carries a licence obligation; declare it on the " +
                "provider rather than leaving it to whoever ships the map."
        );
        return null;
    }

    return provider;
}

/**
 * The identity of the provider the next computation would use, and the credit its data owes.
 *
 * @param config The merged plugin configuration. Defaults to the live one.
 * @returns The identity, or `null` when no usable provider resolves — same refusals as
 *          `createProvider`, and for the same reasons.
 */
export function getProvider(config: PluginConfig = getPluginConfig()): ProviderIdentity | null {
    const provider = createProvider(config);
    return provider ? { id: provider.id, attribution: provider.attribution } : null;
}
