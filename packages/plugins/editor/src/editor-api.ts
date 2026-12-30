/*!
 * @geoleaf-plugins/editor — API implementation
 * © 2026 Mattieu Pottier — MIT License
 *
 * The teardown behind `GeoLeaf.Editor.destroy()`.
 * https://geoleaf.dev
 */
import { resetDrawTool } from "./sub-menu/draw-tool.js";

let _destroyHook: (() => void) | null = null;

/** Called by entry.ts once modals are ready to register their cleanup. */
export function setDestroyHook(fn: () => void): void {
    _destroyHook = fn;
}

/**
 * Takes the editor down: its tools, then everything the wiring built (form, drawing engine,
 * listeners, persistence) through the hook the entry registered.
 *
 * Two callers, one teardown: `GeoLeaf.Editor.destroy()`, the host's, and the module the entry
 * registers with the core's module registry, which `GeoLeaf.mount()`'s `unmount()` reaches.
 *
 * The hook runs ONCE per wiring: it is dropped as it runs, so a second call — the host's, then
 * the unmount's — finds tools already left and nothing else to undo.
 */
export function destroyEditor(): void {
    resetDrawTool();
    const hook = _destroyHook;
    _destroyHook = null;
    hook?.();
}
