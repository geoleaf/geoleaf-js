/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * `GeoLeaf.Share` as a module: it declares its function and its panel to the interface.
 *
 * Share is a part of the permalink capability, switched off by `modules.permalink.share.enabled`.
 */
import type { ILifecycleModule, IModuleUISlot } from "../../../contracts/core-module.contract.ts";
import type { IMapAdapter } from "../../../contracts/map-adapter.contract.ts";
import { mountSharePanel, SHARE_PANE, unmountSharePanel } from "./share-panel.js";

/** Depends on no module: it relies only on the address the permalink writes. */
export class ShareModule implements ILifecycleModule {
    readonly id = "share" as const;
    readonly dependencies = [] as const;

    readonly ui: IModuleUISlot = {
        functions: [
            {
                id: "permalink.share",
                labelKey: "share.toolbar.button",
                icon: "share",
                kind: "panel",
                zone: "share",
                order: 20,
                opens: SHARE_PANE,
                profileKey: "modules.permalink.share.enabled",
            },
        ],
    };

    init(adapter: IMapAdapter): void {
        mountSharePanel(adapter);
    }

    destroy(): void {
        unmountSharePanel();
    }
}
