/*!
 * @geoleaf-plugins/editor — menu entries
 * © 2026 Mattieu Pottier — MIT License
 *
 * The editor's module and its three menu entries — the editor itself, the session export and
 * « add a POI ». Split out of `entry.ts`, which keeps only the order of
 * the plugin's boot; nothing here runs at import.
 * https://geoleaf.dev
 */
import { getGeoLeaf, registerPluginModule } from "@geoleaf/host-runtime";
import { getEditorConfig } from "./config.js";
import { destroyEditor } from "./editor-api.js";

/**
 * Registers the `editor` module on both paths: the teardown and the drawing tool. The two other
 * functions are declared on the eager path only.
 */
export function registerEditorSlots(): void {
    registerPluginModule({
        id: "editor",
        destroy: () => destroyEditor(),
        ui: {
            functions: [
                {
                    id: "editor.draw",
                    labelKey: "editor.menu.draw",
                    icon: "draw",
                    kind: "tool",
                    zone: "edit",
                    order: 10,
                    action: "editor",
                    profileKey: "modules.editor.showButton",
                    legacyProfileKey: "ui.showEditor",
                },
            ],
        },
    });

    if (getGeoLeaf()?.registry?.isInitialized?.() !== true) {
        // Session export button. ⚠️ Its `profileKey` is under `modules.editor.*`
        // and not `ui.*`: `addpoi`'s two equivalent flags were declared in NO
        // schema, while `ui.schema.json` is `additionalProperties: false` — they
        // were thus unreachable, and their buttons could neither be hidden nor
        // shown.
        //
        // 🛑 THIS REGISTRATION IS NOT ENOUGH TO MAKE THE BUTTON APPEAR, and it is
        // measured. The menu is composed AT BOOT; this plugin is LAZY and only
        // evaluates at the first click. Browser probe on `deploy-full`: module
        // registered `true`, buttons in the DOM `0`. The visible slot is
        // declared by `registerLazyForAction` in `apps/geoleaf-app/init.js`,
        // BEFORE loading — that is where it must be set. This one stays for the
        // host loading the plugin EAGERLY, where it is the only path.
        if (getEditorConfig().showExport !== false) {
            getGeoLeaf()?.registry?.register?.({
                id: "editor-export-session",
                dependencies: [],
                init: () => {},
                destroy: () => {},
                ui: {
                    functions: [
                        {
                            id: "editor.export",
                            labelKey: "editor.export.session",
                            icon: "export",
                            kind: "action",
                            zone: "share",
                            order: 40,
                            action: "editor-export-session",
                            profileKey: "modules.editor.showExport",
                        },
                    ],
                },
            });
        }
    }
}
