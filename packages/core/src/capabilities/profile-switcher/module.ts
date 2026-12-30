/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * Profile switcher — the data profiles this application serves, offered in the header, and in
 * the settings of a phone.
 *
 * The list is gathered at build time (`data.availableProfiles`); choosing one stores it and loads
 * the page again (`profile-switch.ts`).
 */
import type { ILifecycleModule, IModuleUISlot } from "../../contracts/core-module.contract.ts";
import { getGeoLeaf } from "../../utils/general/geoleaf-global.js";
import { getAvailableProfiles } from "./config.js";
import { switchToProfile } from "./profile-switch.js";

/** The active profile, or `null` before the configuration is read. */
function activeProfileId(): string | null {
    const config = getGeoLeaf()?.Config as { getActiveProfileId?: () => unknown } | undefined;
    const id = config?.getActiveProfileId?.();
    return typeof id === "string" && id ? id : null;
}

/** The profile choice. It draws nothing itself: the interface draws the control it declares. */
export class ProfileSwitcherModule implements ILifecycleModule {
    readonly id = "profile-switcher" as const;
    readonly dependencies = ["geojson"] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "profile-switcher.choice",
                labelKey: "ui.profile_switcher.label",
                icon: "user",
                kind: "field",
                zone: "settings",
                order: 10,
                profileKey: "modules.profile-switcher.enabled",
                defaultVisible: false,
                control: {
                    type: "choice",
                    isInHeader: true,
                    getOptions: () =>
                        getAvailableProfiles().map(({ id, displayLabel }) => ({
                            value: id,
                            label: displayLabel || id,
                        })),
                    getValue: activeProfileId,
                    onChange: switchToProfile,
                },
            },
        ],
    };

    init(): void {
        // Nothing to start: the interface reads the choice.
    }

    destroy(): void {
        // Nothing to undo.
    }
}
