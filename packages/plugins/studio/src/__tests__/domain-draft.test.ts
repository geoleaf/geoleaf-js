// @vitest-environment node
/*!
 * @geoleaf-plugins/studio — the draft, its paths and its commands
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it } from "vitest";

import {
    addLayer,
    addModule,
    checkNewLayerId,
    checkNewModuleId,
    removeLayer,
    removeModule,
} from "../domain/commands/structure.js";
import { setValue } from "../domain/commands/override.js";
import {
    coreFileNames,
    createEmptyDraft,
    createFile,
    layerIds,
    moduleIds,
} from "../domain/draft.js";
import { materialize } from "../domain/materialize.js";
import { isIdentifier, isSafeProfilePath } from "../domain/paths.js";

describe("paths — traversal", () => {
    it.each([
        "../x",
        "layers/../../etc/passwd",
        "/etc/passwd",
        "C:/x",
        "c:x",
        "\\\\host\\share",
        "layers\\a",
        "layers//a",
        "layers/./a",
        "",
        "a\u0000b",
        "a/\u001fb",
        `${"a/".repeat(300)}b`,
    ])("refuses %j", (path) => {
        expect(isSafeProfilePath(path)).toBe(false);
    });

    it.each([
        "profile.json",
        "layers/sites/sites_config.json",
        "config/plugins/table.json",
        "icons/sprite.svg",
    ])("accepts %j", (path) => {
        expect(isSafeProfilePath(path)).toBe(true);
    });

    it("never builds a file outside the profile", () => {
        expect(() => createFile("../profile.json", {})).toThrow(/Unsafe profile path/);
    });

    it.each(["road-works", "road_works", "a_", "a", "0", "x".repeat(64)])(
        "accepts the identifier %j",
        (id) => {
            expect(isIdentifier(id)).toBe(true);
        }
    );

    it.each([
        "",
        "-a",
        "A",
        "_a",
        "a.b",
        "a/b",
        "../x",
        "é",
        "x".repeat(65),
        "<img src=x onerror=alert(1)>",
    ])("refuses the identifier %j", (id) => {
        expect(isIdentifier(id)).toBe(false);
    });
});

describe("createEmptyDraft", () => {
    it("holds profile.json and the five core files, nothing else", () => {
        const draft = createEmptyDraft("demo");
        expect([...draft.files.keys()]).toEqual([
            "profile.json",
            "config/core/basemaps.json",
            "config/core/features.json",
            "config/core/layers.json",
            "config/core/themes.json",
            "config/core/ui.json",
        ]);
        expect(draft.files.get("profile.json")?.base).toEqual({
            id: "demo",
            label: "demo",
            map: { center: [20, 0], zoom: 2 },
        });
        expect(coreFileNames(draft)).toEqual(["basemaps", "features", "layers", "themes", "ui"]);
        expect(layerIds(draft)).toEqual([]);
        expect(moduleIds(draft)).toEqual([]);
    });

    it("refuses an id that is not an identifier", () => {
        expect(() => createEmptyDraft("../x")).toThrow(/Invalid profile id/);
    });
});

describe("layer and module commands", () => {
    const empty = createEmptyDraft("demo");

    it("adds a layer through its configuration file, shares the untouched files", () => {
        const next = addLayer("sites").apply(empty);
        expect(layerIds(next)).toEqual(["sites"]);
        expect(next.files.get("layers/sites/sites_config.json")?.base).toEqual({
            id: "sites",
            label: "sites",
            styles: {
                directory: "styles",
                default: "default.json",
                available: [{ id: "default", label: "default", file: "default.json" }],
            },
        });
        expect(next.files.get("layers/sites/styles/default.json")?.base).toEqual({
            id: "default",
            style: {
                fillColor: "#2b6cb0",
                fillOpacity: 0.7,
                color: "#1a365d",
                weight: 2,
                radius: 6,
            },
        });
        expect(next.files.get("profile.json")).toBe(empty.files.get("profile.json"));
        expect(empty.files.size).toBe(6);
    });

    it("registers a new layer, and shows it in the chosen themes only", () => {
        const themes = createFile("config/core/themes.json", {
            themes: [
                { id: "base", layers: [{ id: "roads", visible: true, style: "default" }] },
                { id: "winter", layers: [] },
            ],
        });
        const draft = { ...empty, files: new Map([...empty.files, [themes.path, themes]]) };
        const next = addLayer("sites", { label: " Sites ", themes: ["base", "nope"] }).apply(draft);
        const json = (path: string) => materialize(next.files.get(path)!, () => undefined);
        expect(json("config/core/layers.json")).toEqual({
            layers: [{ id: "sites", configFile: "layers/sites/sites_config.json" }],
        });
        expect(json("config/core/themes.json")["themes"]).toEqual([
            {
                id: "base",
                layers: [
                    { id: "roads", visible: true, style: "default" },
                    { id: "sites", visible: true, style: "default" },
                ],
            },
            { id: "winter", layers: [] },
        ]);
        expect(json("layers/sites/sites_config.json")["label"]).toBe("Sites");
        expect(json("layers/sites/sites_config.json")["label"]).toBe("Sites");
        const back = removeLayer("sites").apply(next);
        expect(materialize(back.files.get("config/core/layers.json")!, () => undefined)).toEqual({
            layers: [],
        });
        expect(
            materialize(back.files.get("config/core/themes.json")!, () => undefined)["themes"]
        ).toEqual(materialize(themes, () => undefined)["themes"]);
    });

    it("returns the same draft when there is nothing to change", () => {
        const once = addLayer("sites").apply(empty);
        expect(addLayer("sites").apply(once)).toBe(once);
        expect(removeLayer("roads").apply(once)).toBe(once);
        expect(removeModule("table").apply(empty)).toBe(empty);
        const withModule = addModule("table").apply(empty);
        expect(addModule("table").apply(withModule)).toBe(withModule);
    });

    it("removes every file under the layer folder, and only those", () => {
        let draft = addLayer("sites").apply(empty);
        draft = addLayer("sites-2").apply(draft);
        const style = createFile("layers/sites/styles/default.json", {});
        draft = {
            id: draft.id,
            files: new Map([...draft.files, [style.path, style]]),
            assets: new Map(),
        };
        const next = removeLayer("sites").apply(draft);
        expect(layerIds(next)).toEqual(["sites-2"]);
        expect([...next.files.keys()].some((p) => p.startsWith("layers/sites/"))).toBe(false);
    });

    it("adds and removes a module through its file", () => {
        const next = addModule("table").apply(empty);
        expect(moduleIds(next)).toEqual(["table"]);
        expect(next.files.get("config/plugins/table.json")?.base).toEqual({});
        expect(moduleIds(removeModule("table").apply(next))).toEqual([]);
    });

    it("names the command for the history", () => {
        const command = addLayer("sites");
        expect(command.labelKey).toBe("studio.cmd.addLayer");
        expect(command.labelParams).toEqual({ id: "sites" });
    });

    it("refuses to build a command from an unchecked identifier", () => {
        expect(() => addLayer("../x")).toThrow(/Invalid identifier/);
        expect(() => removeLayer("a/b")).toThrow(/Invalid identifier/);
        expect(() => addModule("A")).toThrow(/Invalid identifier/);
        expect(() => removeModule("")).toThrow(/Invalid identifier/);
    });

    it("checks a new identifier against the draft", () => {
        const draft = addModule("table").apply(addLayer("sites").apply(empty));
        expect(checkNewLayerId(draft, "roads")).toBeNull();
        expect(checkNewLayerId(draft, "sites")).toBe("studio.id.taken");
        expect(checkNewLayerId(draft, "Sites")).toBe("studio.id.invalid");
        expect(checkNewModuleId(draft, "legend")).toBeNull();
        expect(checkNewModuleId(draft, "table")).toBe("studio.id.taken");
        expect(checkNewModuleId(draft, "../x")).toBe("studio.id.invalid");
    });

    it("does not count a configuration file whose name disagrees with its folder", () => {
        const odd = createFile("layers/a/b_config.json", {});
        const draft = { id: "demo", files: new Map([[odd.path, odd]]), assets: new Map() };
        expect(layerIds(draft)).toEqual([]);
    });
});

describe("the profile identifier", () => {
    it("follows the id profile.json declares, and keeps the last valid one otherwise", () => {
        const draft = createEmptyDraft("profil");
        const renamed = setValue("profile.json", "/id", "recette-communes").apply(draft);
        expect(renamed.id).toBe("recette-communes");
        // A later command on another file keeps it.
        expect(addLayer("sites").apply(renamed).id).toBe("recette-communes");
        // An id the application could not use as a folder is not taken: validation flags it.
        expect(setValue("profile.json", "/id", "../x").apply(renamed).id).toBe("recette-communes");
    });
});
