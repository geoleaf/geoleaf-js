/*!
 * @geoleaf/mcp — a style written while the preview shows its profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * When `set_style` writes a layer of the profile the preview shows, the open page is restyled in
 * place, the way the studio restyles its preview: the flat paint and its rules, handed to the
 * layer, without a reload. A style the map computes from the data — classes, proportional
 * symbols — needs the whole load path, so the model is told to show the profile again instead.
 * Either way the preview keeps the new profile, so that the next reload draws it.
 */

import {
    type CompiledProfile,
    DEFAULT_STYLE_ID,
    flatStyle,
    layerStylePath,
} from "@geoleaf/profile-kit";

import type { ToolJson } from "../tool.js";
import { ONE_RELOAD } from "./follow-reload.js";
import { PageUnavailable, type Preview } from "./preview.js";

/**
 * Follows a style written on the preview.
 *
 * @param preview - The preview of the process.
 * @param compiled - The profile as saved.
 * @param layer - The layer restyled.
 * @param isFlat - True when the style is flat paint and rules, which a page can take at once.
 * @returns What happened on the page, or `undefined` when the preview does not show this profile.
 */
export async function followStyle(
    preview: Preview,
    compiled: CompiledProfile,
    layer: string,
    isFlat: boolean
): Promise<ToolJson | undefined> {
    const shown = preview.shown;
    if (shown?.id !== compiled.id) return undefined;
    // A style changes no plugin the profile needs.
    preview.update({
        id: compiled.id,
        profile: compiled.sources.get("profile.json") ?? {},
        bundle: JSON.parse(compiled.bundleText) as Record<string, unknown>,
        needs: shown.needs,
    });
    if (!preview.connected) return { state: "not-open" };
    if (!isFlat) {
        return {
            state: "reload-needed",
            next: `call show_profile to redraw it: a computed style and labels are drawn at boot${ONE_RELOAD}`,
        };
    }
    const file = compiled.sources.get(layerStylePath(layer, DEFAULT_STYLE_ID)) ?? {};
    try {
        const { applied: wasApplied } = await preview.ask({
            type: "patch-layer",
            layerId: layer,
            style: flatStyle(file),
        });
        return wasApplied
            ? { state: "restyled" }
            : {
                  state: "reload-needed",
                  next: `call show_profile: the page could not restyle the layer${ONE_RELOAD}`,
              };
    } catch (err) {
        if (err instanceof PageUnavailable) return { state: "no-answer", reason: err.code };
        throw err;
    }
}
