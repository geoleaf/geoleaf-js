/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * ThemeToggleModule — `ICoreModule` wrapper for the in-core theme-toggle capability: the light or
 * dark switch of the settings, offered when `modules.theme-toggle.enabled` is `true` (opt-in).
 */

import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import { _UITheme } from "../../kernel/ui/index.js";

/** The light or dark switch. It draws nothing itself: the interface draws its control. */
export class ThemeToggleModule implements ILifecycleModule {
    readonly id = "theme-toggle" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "theme-toggle.switch",
                labelKey: "ui.theme_toggle.label",
                icon: "moon",
                kind: "field",
                zone: "settings",
                order: 40,
                profileKey: "modules.theme-toggle.enabled",
                defaultVisible: false,
                control: {
                    type: "switch",
                    isOn: () => _UITheme.getCurrentTheme() === "dark",
                    onToggle: () => _UITheme.toggleTheme(),
                },
            },
        ],
    };

    init(): void {
        // Nothing to start: the switch reads the theme when the settings open.
    }

    destroy(): void {
        // Nothing to undo.
    }
}
