/*!
 * @geoleaf/mcp — whether a layer shows when the map opens
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * A layer shows at boot when the theme that lists it says `visible`. The kit adds a layer visible in
 * every theme; several layers that cover one another then all draw at once. This sets the flag of a
 * layer in every theme that lists it.
 *
 * A profile without any theme shows every layer: the map has nowhere else to read the flag. The
 * first layer hidden then creates one theme, listing every layer as it showed — visible — with the
 * theme selector off, so the page looks as before. Layers added later join it.
 */

import {
    CORE_DIR,
    DEFAULT_STYLE_ID,
    type JsonValue,
    type ProfileDraft,
    isJsonObject,
    layerIds,
    materialize,
    setValue,
} from "@geoleaf/profile-kit";

/** The themes file, where each theme lists its layers. */
const THEMES_PATH = `${CORE_DIR}/themes.json`;

/** The one theme a profile without themes gets, so that a layer can be hidden at boot. */
const MAP_THEME = "carte";

/** The theme block of a profile that had none: every layer visible, no selector shown. */
function firstTheme(draft: ProfileDraft): Record<string, JsonValue> {
    return {
        defaultTheme: MAP_THEME,
        config: { primaryThemes: { enabled: false }, secondaryThemes: { enabled: false } },
        themes: [
            {
                id: MAP_THEME,
                label: "Carte",
                type: "primary",
                layers: layerIds(draft).map((id) => ({
                    id,
                    visible: true,
                    style: DEFAULT_STYLE_ID,
                })),
            },
        ],
    };
}

/**
 * Sets whether a layer shows when the map opens, in every theme that lists it.
 *
 * @param draft - The draft.
 * @param layerId - The layer.
 * @param isVisible - Whether it shows.
 * @returns The draft, and how many theme entries name the layer — 0 when none does, and then the
 *   draft is unchanged. A profile without themes, asked to show a layer, answers 0 too: every
 *   layer of such a profile shows already.
 * @example
 * withVisibility(draft, "irve-22kw", false); // → { draft, entries: 1 }
 */
export function withVisibility(
    draft: ProfileDraft,
    layerId: string,
    isVisible: boolean
): { readonly draft: ProfileDraft; readonly entries: number } {
    const file = draft.files.get(THEMES_PATH);
    if (file === undefined) return { draft, entries: 0 };
    let next = draft;
    let themes = materialize(file, () => undefined)["themes"];
    if (!Array.isArray(themes) || themes.length === 0) {
        if (isVisible) return { draft, entries: 0 };
        for (const [key, value] of Object.entries(firstTheme(draft)))
            next = setValue(THEMES_PATH, `/${key}`, value).apply(next);
        const created = next.files.get(THEMES_PATH);
        themes = created === undefined ? [] : materialize(created, () => undefined)["themes"];
    }
    let entries = 0;
    (Array.isArray(themes) ? themes : []).forEach((theme, t) => {
        const layers = isJsonObject(theme) ? theme["layers"] : undefined;
        (Array.isArray(layers) ? layers : []).forEach((entry, l) => {
            if (!isJsonObject(entry) || entry["id"] !== layerId) return;
            entries += 1;
            next = setValue(THEMES_PATH, `/themes/${t}/layers/${l}/visible`, isVisible).apply(next);
        });
    });
    return { draft: next, entries };
}
