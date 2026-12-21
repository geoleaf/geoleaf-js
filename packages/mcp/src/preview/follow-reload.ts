/*!
 * @geoleaf/mcp — a written profile, held for the preview's next boot
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * After a tool writes a profile the preview shows, the preview holds the new version for its next
 * boot, and the model is told to reload it: a view, a card or a map title is read once, at boot,
 * and nothing repaints it in place.
 */

import { PROFILE_FILE, type CompiledProfile } from "@geoleaf/profile-kit";

import type { ToolContext, ToolJson } from "../tool.js";

/**
 * Said after every reload the preview needs: each call is a turn, and one reload shows every change
 * made since.
 */
export const ONE_RELOAD = "; make the other changes you plan first: one call shows them all";

/**
 * Holds a written profile for the preview, when it shows that profile.
 *
 * @param ctx - The tool context: its preview.
 * @param compiled - The profile as written.
 * @param next - What the reload shows, said to the model.
 * @param needs - The plugins the profile now needs; the preview's are kept when absent.
 * @returns What the preview must do, or nothing when it shows another profile.
 */
export function followReload(
    ctx: ToolContext,
    compiled: CompiledProfile,
    next: string,
    needs?: readonly string[]
): ToolJson | undefined {
    const shown = ctx.preview.shown;
    if (shown?.id !== compiled.id) return undefined;
    ctx.preview.update({
        id: compiled.id,
        profile: compiled.sources.get(PROFILE_FILE) ?? {},
        bundle: JSON.parse(compiled.bundleText) as Record<string, unknown>,
        needs: needs ?? shown.needs,
    });
    if (!ctx.preview.connected) return { state: "not-open" };
    return { state: "reload-needed", next: `${next}${ONE_RELOAD}` };
}
