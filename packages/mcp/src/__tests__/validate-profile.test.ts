import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { isIdentifier } from "@geoleaf/profile-kit";

import {
    identifierSchema,
    validateProfile,
    validateProfileTool,
} from "../tools/validate-profile.js";
import { tempRoot, writeEmptyProfile } from "./helpers.js";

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
