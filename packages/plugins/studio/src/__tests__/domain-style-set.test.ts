/*!
 * @geoleaf-plugins/studio — the styles of a layer, kept equal to their files and their themes
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import { addLayer } from "../domain/commands/structure.js";
import {
    addStyle,
    checkNewStyleId,
    layerStyles,
    removeStyle,
    setDefaultStyle,
    setThemeStyle,
} from "../domain/commands/style-set.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import { materialize } from "../domain/materialize.js";
import { execute, startSession, undo } from "../domain/session.js";

const CONFIG = "layers/sites/sites_config.json";
const THEMES = "config/core/themes.json";

/** A layer `sites` shown by the theme `base`, and a theme `other` that does not show it. */
function draft(): ProfileDraft {
    const empty = createEmptyDraft("demo");
    const themes = createFile(THEMES, {
        themes: [
            { id: "base", layers: [] },
            { id: "other", layers: [] },
        ],
    });
    const withThemes = { ...empty, files: new Map([...empty.files, [THEMES, themes]]) };
    return addLayer("sites", { themes: ["base"] }).apply(withThemes);
}

const json = (d: ProfileDraft, path: string) => materialize(d.files.get(path)!, () => undefined);
const styles = (d: ProfileDraft) => json(d, CONFIG)["styles"] as Record<string, unknown>;
const baseEntry = (d: ProfileDraft) =>
    (json(d, THEMES)["themes"] as Array<{ id: string; layers: unknown[] }>)[0]!.layers[0];

describe("adding a style", () => {
    it("writes its file and its declaration, and leads to its tab", () => {
        const command = addStyle("sites", "night", " Nuit ");
        const next = command.apply(draft());
        expect(json(next, "layers/sites/styles/night.json")).toEqual({ id: "night", style: {} });
        expect(styles(next)["available"]).toEqual([
            { id: "default", label: "default", file: "default.json" },
            { id: "night", label: "Nuit", file: "night.json" },
        ]);
        expect(command.target).toEqual(["layers", "sites", "styles", "night"]);
    });

    it("refuses an identifier that is malformed or taken, before and after", () => {
        const d = draft();
        expect(checkNewStyleId(d, "sites", "Nuit")).toBe("studio.id.invalid");
        expect(checkNewStyleId(d, "sites", "default")).toBe("studio.id.taken");
        expect(checkNewStyleId(d, "sites", "night")).toBeNull();
        expect(() => addStyle("sites", "../x")).toThrow();
        expect(addStyle("sites", "default").apply(d)).toBe(d);
    });
});

describe("removing a style", () => {
    it("removes its file and its declaration, and the themes that named it fall back", () => {
        const d = setThemeStyle("sites", "base", "night").apply(
            addStyle("sites", "night").apply(draft())
        );
        expect(baseEntry(d)).toEqual({ id: "sites", visible: true, style: "night" });
        const session = execute(startSession(d), removeStyle("sites", "night"));
        const next = session.draft;
        expect(next.files.has("layers/sites/styles/night.json")).toBe(false);
        expect(styles(next)["available"]).toEqual([
            { id: "default", label: "default", file: "default.json" },
        ]);
        expect(baseEntry(next)).toEqual({ id: "sites", visible: true, style: "default" });
        expect(undo(session)!.session.draft).toBe(d);
    });

    it("never removes the default style", () => {
        const d = draft();
        expect(removeStyle("sites", "default").apply(d)).toBe(d);
    });

    it("changes nothing for a style the layer does not have", () => {
        const d = draft();
        expect(removeStyle("sites", "nowhere").apply(d)).toBe(d);
    });
});

describe("the default style and the style of a theme", () => {
    it("makes a declared style the default, and ignores an undeclared one", () => {
        const d = addStyle("sites", "night").apply(draft());
        expect(styles(setDefaultStyle("sites", "night").apply(d))["default"]).toBe("night.json");
        expect(layerStyles(setDefaultStyle("sites", "night").apply(d), "sites").defaultId).toBe(
            "night"
        );
        expect(setDefaultStyle("sites", "nope").apply(d)).toBe(d);
    });

    it("chooses a theme's style among the declared ones, only in a theme that shows the layer", () => {
        const d = addStyle("sites", "night").apply(draft());
        expect(setThemeStyle("sites", "base", "nope").apply(d)).toBe(d);
        expect(setThemeStyle("sites", "other", "night").apply(d)).toBe(d);
        const themes = json(setThemeStyle("sites", "base", "night").apply(d), THEMES)["themes"];
        expect(themes).toEqual([
            { id: "base", layers: [{ id: "sites", visible: true, style: "night" }] },
            { id: "other", layers: [] },
        ]);
    });
});

describe("layerStyles", () => {
    it("lists the declared styles, then the files the configuration does not declare", () => {
        const d = draft();
        const stray = createFile("layers/sites/styles/old.json", { id: "old" });
        const withStray = { ...d, files: new Map([...d.files, [stray.path, stray]]) };
        expect(layerStyles(withStray, "sites")).toEqual({
            defaultId: "default",
            styles: [
                { id: "default", label: "default", file: "default.json", declared: true },
                { id: "old", label: "old", file: "old.json", declared: false },
            ],
        });
    });
});
