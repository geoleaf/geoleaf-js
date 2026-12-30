/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Language switcher — the languages of the interface, offered in the settings.
 *
 * The choice is stored and the page is loaded again: only one language is ever downloaded
 * (`language-switch.ts`).
 */
import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import { getActiveLang } from "../../utils/i18n/i18n.js";
import { getOfferedLanguages } from "./config.js";
import { switchToLanguage } from "./language-switch.js";

/** The language choice. It draws nothing itself: the interface draws the control it declares. */
export class LanguageSwitcherModule implements ILifecycleModule {
    readonly id = "language-switcher" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "language-switcher.choice",
                labelKey: "ui.language.button",
                icon: "language",
                kind: "field",
                zone: "settings",
                order: 20,
                profileKey: "modules.language-switcher.enabled",
                defaultVisible: false,
                control: {
                    type: "choice",
                    // Each name is in its own language: `lang` lets a screen reader say it.
                    getOptions: () =>
                        getOfferedLanguages().map(({ code, label }) => ({
                            value: code,
                            label,
                            lang: code,
                        })),
                    getValue: () => getActiveLang(),
                    onChange: (code) => void switchToLanguage(code),
                },
            },
        ],
    };

    init(): void {
        // Nothing to start: the choice is read when the settings open.
    }

    destroy(): void {
        // Nothing to undo.
    }
}
