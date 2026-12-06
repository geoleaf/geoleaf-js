/*!
 * @geoleaf-plugins/editor — toolbar slots
 * © 2026 Mattieu Pottier — MIT License
 *
 * The editor's module and its three toolbar slots — the editor itself, the session export and
 * « add a POI » — with their pictograms. Split out of `entry.ts`, which keeps only the order of
 * the plugin's boot; nothing here runs at import.
 * https://geoleaf.dev
 */
import { getGeoLeaf, registerPluginModule } from "@geoleaf/host-runtime";
import { getEditorConfig } from "./config.js";
import { destroyEditor } from "./editor-api.js";

// Pencil + square icon (~22 px, stroke currentColor) — sanitised by core DOMSecurity.setSafeHTML.
const _EDITOR_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"' +
    ' stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>' +
    '<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>' +
    "</svg>";

/** Upward arrow to a tray — the export pictogram. */
const _EXPORT_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"' +
    ' stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>' +
    "</svg>";

// The "add a POI" button's pictogram. Taken stroke for stroke from the one the
// core drew (`mobile-toolbar-pill.ts`): the button changes owner, not
// appearance, and a user must not see the merge.
const _POI_ADD_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"' +
    ' stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M12 2 C 6.5 2 2 6.5 2 12 C 2 17.5 6.5 22 12 22 C 17.5 22 22 17.5 22 12' +
    ' C 22 6.5 17.5 2 12 2 M12 8 L12 16 M8 12 L16 12"/>' +
    "</svg>";

/**
 * Registers the `editor` module — the teardown, on both paths — and, on the eager path only,
 * the three toolbar slots.
 */
export function registerEditorSlots(): void {
    registerPluginModule({
        id: "editor",
        destroy: () => destroyEditor(),
        ui: {
            mobileIcon: {
                icon: _EDITOR_ICON,
                labelKey: "editor.toolbar.button",
                profileKey: "modules.editor.showButton",
                legacyProfileKey: "ui.showEditor",
                requiresPlugin: "editor",
                action: "editor",
            },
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
        // measured. The toolbar is built AT BOOT; this plugin is LAZY and only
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
                    mobileIcon: {
                        icon: _EXPORT_ICON,
                        labelKey: "editor.export.session",
                        profileKey: "modules.editor.showExport",
                        defaultVisible: true,
                        requiresPlugin: "editor",
                        action: "editor-export-session",
                    },
                },
            });
        }

        // The "add a POI" slot, taken over from the core. Same remarks as above:
        // this one only serves the host loading the plugin EAGERLY; the slot
        // visible at boot is declared by `registerLazyForAction` in
        // `apps/geoleaf-app/init.js`.
        if (getEditorConfig().showAddPoi !== false) {
            getGeoLeaf()?.registry?.register?.({
                id: "poi-add",
                dependencies: [],
                init: () => {},
                destroy: () => {},
                ui: {
                    mobileIcon: {
                        icon: _POI_ADD_ICON,
                        labelKey: "editor.toolbar.poi_add",
                        profileKey: "modules.editor.showAddPoi",
                        defaultVisible: true,
                        requiresPlugin: "editor",
                        action: "poi-add",
                    },
                },
            });
        }
    }
}
