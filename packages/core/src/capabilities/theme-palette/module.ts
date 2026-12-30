/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Theme palette — the accent colour of the interface, offered in the settings.
 *
 * 🛑 The palette applies whether the choice is offered or not: an integrator who fixes a brand
 * colour sets `enabled: false` and keeps `default`. Applied from `init()`, before anything is
 * painted: no flash of the default colour.
 */
import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import { getPalettes } from "./config.js";
import { applyPalette, getPalette, resolveInitialPalette } from "./palette-engine.js";

/** The palette choice. It draws nothing itself: the interface draws the control it declares. */
export class ThemePaletteModule implements ILifecycleModule {
    readonly id = "theme-palette" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "theme-palette.choice",
                labelKey: "ui.palette.title",
                icon: "palette",
                kind: "field",
                zone: "settings",
                order: 30,
                profileKey: "modules.theme-palette.enabled",
                defaultVisible: false,
                control: {
                    type: "choice",
                    getOptions: () =>
                        getPalettes().map(({ id, label }) => ({ value: id, label: label || id })),
                    getValue: getPalette,
                    onChange: (id) => applyPalette(id),
                },
            },
        ],
    };

    init(): void {
        // Not persisted: reading a preference must not rewrite it.
        applyPalette(resolveInitialPalette(), false);
    }

    destroy(): void {
        // The palette is a property of the page, kept for the next application.
    }
}
