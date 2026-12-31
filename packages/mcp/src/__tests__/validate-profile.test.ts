import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { isIdentifier } from "@geoleaf/profile-kit";

import {
    identifierSchema,
    validateProfile,
    validateProfileTool,
} from "../tools/validate-profile.js";
import { addLayerTo } from "../tools/add-layer.js";
import { showProfile } from "../tools/show-profile.js";
import { setFieldsTool } from "../tools/set-fields.js";
import { contextOn, tempRoot, writeEmptyProfile } from "./helpers.js";

describe("validate_profile", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => ({ root, cleanup } = await tempRoot()));
    afterEach(() => cleanup());

    it("validates the profile the kit writes", async () => {
        await writeEmptyProfile(root, "demo");
        expect(await validateProfile(root, "demo")).toMatchObject({
            ok: true,
            data: { profile: "demo", valid: true, errors: [] },
        });
    });

    it("🔴 describes each layer with the keys set_fields takes, so that a card can be written again", async () => {
        const features = [
            {
                type: "Feature",
                properties: { nom: "Mean Ruz", haut: 15, texte: "Un phare." },
                geometry: { type: "Point", coordinates: [-3.48, 48.83] },
            },
        ];
        await mkdir(join(root, "_prepared"));
        await writeFile(
            join(root, "_prepared", "phares.geojson"),
            JSON.stringify({ type: "FeatureCollection", features }),
            "utf8"
        );
        await addLayerTo(root, {
            profile: "demo",
            layer: "phares",
            label: "Phares",
            licence: "ODbL-1.0",
            attribution: "x",
            source: { kind: "prepared", file: "phares.geojson" },
        });
        const fields = [
            {
                name: "haut",
                label: "Hauteur",
                widget: "number",
                unit: "m",
                surfaces: ["popup"],
                showLabel: true,
                emptyText: "inconnue",
            },
            {
                name: "texte",
                label: "Texte",
                widget: "longtext",
                surfaces: ["sidepanel"],
                showLabel: false,
            },
        ];
        const card = { profile: "demo", layer: "phares", title: "nom", fields };
        const write = (args: object) =>
            setFieldsTool.run(setFieldsTool.input.parse(args), contextOn(root));
        expect(await write(card)).toMatchObject({ ok: true });
        const config = join(root, "demo", "layers", "phares", "phares_config.json");
        const written = await readFile(config, "utf8");

        const out = await validateProfile(root, "demo");
        const { layers } = (out.ok ? out.data : {}) as { layers: Array<Record<string, unknown>> };
        expect(layers).toEqual([
            {
                layer: "phares",
                label: "Phares",
                source: "file",
                dataFields: ["nom", "haut", "texte"],
                title: "nom",
                // A number with a unit is written as a measure.
                fields: [{ ...fields[0], widget: "metric" }, fields[1]],
            },
        ]);
        // What it describes, given back as it is, writes the same card.
        const { layer, title, fields: described } = layers[0] ?? {};
        expect(await write({ profile: "demo", layer, title, fields: described })).toMatchObject({
            ok: true,
        });
        expect(await readFile(config, "utf8")).toBe(written);
    });

    it("takes an http address for an error: the profile is neither valid nor shown", async () => {
        // A profile left in the folder names a service of the machine in clear.
        await addLayerTo(root, {
            profile: "demo",
            layer: "points",
            label: "Points",
            licence: "ODbL-1.0",
            attribution: "© Someone",
            source: { kind: "geojson", url: "https://data.example.org/points.geojson" },
        });
        const config = join(root, "demo", "layers", "points", "points_config.json");
        const text = await readFile(config, "utf8");
        expect(text).toContain("https://data.example.org/points.geojson");
        await writeFile(
            config,
            text.replace("https://data.example.org/", "http://127.0.0.1:8080/"),
            "utf8"
        );
        const out = await validateProfile(root, "demo");
        expect(out).toMatchObject({ ok: true, data: { valid: false } });
        const { errors, warnings } = (out.ok ? out.data : {}) as Record<string, Array<object>>;
        expect(errors).toContainEqual(expect.objectContaining({ code: "check.http" }));
        expect(warnings).not.toContainEqual(expect.objectContaining({ code: "check.http" }));
        const ctx = contextOn(root);
        expect(await showProfile(ctx, "demo")).toMatchObject({
            ok: false,
            code: "invalid-profile",
        });
        expect(ctx.preview.shown).toBeNull();
    });

    it("validates THAT profile only, not the others of the folder", async () => {
        await writeEmptyProfile(root, "demo");
        await writeEmptyProfile(root, "other");
        await writeFile(join(root, "other", "profile.json"), "{ broken", "utf8");
        expect(await validateProfile(root, "demo")).toMatchObject({
            ok: true,
            data: { valid: true },
        });
    });

    it("names each error by file and pointer, with a stable code", async () => {
        await writeEmptyProfile(root, "demo");
        await writeFile(
            join(root, "demo", "config", "core", "ui.json"),
            JSON.stringify({ ui: { theme: 42 } }),
            "utf8"
        );
        const out = await validateProfile(root, "demo");
        expect(out).toMatchObject({ ok: true, data: { valid: false } });
        const errors = out.ok ? (out.data as { errors: Array<Record<string, string>> }).errors : [];
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0]).toMatchObject({
            file: "config/core/ui.json",
            code: expect.stringMatching(/^(schema|check)\./),
        });
    });

    it("lists the files the profile structure does not name", async () => {
        await writeEmptyProfile(root, "demo");
        await writeFile(join(root, "demo", "notes.exe"), "x");
        expect(await validateProfile(root, "demo")).toMatchObject({
            ok: true,
            data: { setAside: [{ file: "notes.exe", reason: "not-in-profile" }] },
        });
    });

    it("refuses an unknown profile, and an identifier that is a path never reaches the folder", async () => {
        expect(await validateProfile(root, "absent")).toMatchObject({
            ok: false,
            code: "no-profile",
        });
        expect(validateProfileTool.input.safeParse({ profile: "../etc" }).success).toBe(false);
        expect(await validateProfile(root, "../etc")).toMatchObject({
            ok: false,
            code: "invalid-id",
        });
    });
});

describe("the identifier rule a client reads", () => {
    it("says what the kit's rule says, on its edge cases", () => {
        const cases = ["a", "road-works", "road_works", "0", "a".repeat(64), "a".repeat(65)];
        const odd = [
            "",
            "-a",
            "_a",
            "A",
            "a.b",
            "a/b",
            "../x",
            "é",
            " a",
            "con",
            "nul",
            "com1",
            "lpt9",
        ];
        for (const value of [...cases, ...odd]) {
            expect(identifierSchema.safeParse(value).success, value).toBe(isIdentifier(value));
        }
    });
});
