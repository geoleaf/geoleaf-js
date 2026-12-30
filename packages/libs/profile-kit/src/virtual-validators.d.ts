/*!
 * @geoleaf/profile-kit — the profile validators, compiled at build time
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The module `tools/validators.mjs` serves at build and test time: one validator per schema of a
 * profile file, named in camelCase. Nothing of it is committed.
 */
declare module "virtual:profile-kit-validators" {
    /** A compiled validator: `true` when valid, its errors on `.errors` otherwise. */
    interface CompiledValidator {
        (data: unknown): boolean;
        errors?: ReadonlyArray<{ instancePath: string; keyword: string; message?: string }> | null;
    }
    export const basemaps: CompiledValidator;
    export const features: CompiledValidator;
    export const layerConfig: CompiledValidator;
    export const layers: CompiledValidator;
    export const mapping: CompiledValidator;
    export const menu: CompiledValidator;
    export const profile: CompiledValidator;
    export const style: CompiledValidator;
    export const themes: CompiledValidator;
    export const ui: CompiledValidator;
}
