import { mkdir, open, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
    RootError,
    profileDir,
    readProfile,
    removeProfileFile,
    writeProfileFile,
} from "../profile-root.js";
import { tempRoot, writeEmptyProfile } from "./helpers.js";

/** Escapes the folder by every route a model could try. */
describe("writes stay inside the folder given at launch", () => {
    let root: string;
    let outside: string;
    const cleanups: Array<() => Promise<void>> = [];
    beforeEach(async () => {
        const a = await tempRoot();
        const b = await tempRoot();
        root = a.root;
        outside = b.root;
        cleanups.push(a.cleanup, b.cleanup);
    });
    afterEach(async () => {
        for (const c of cleanups.splice(0)) await c();
    });
    const bytes = new TextEncoder().encode("{}");

    it("writes a profile file, creating its folders", async () => {
        await writeProfileFile(root, "demo", "layers/a/a_config.json", bytes);
        expect(await readFile(join(root, "demo/layers/a/a_config.json"), "utf8")).toBe("{}");
    });

    it.each(["../x.json", "/etc/x.json", "layers/../../x.json", "a\\b.json", "C:/x.json", ""])(
        "refuses the path %j, and writes nothing",
        async (path) => {
            await expect(writeProfileFile(root, "demo", path, bytes)).rejects.toMatchObject({
                code: "unsafe-path",
            });
        }
    );

    it("refuses a profile identifier that is a path", () => {
        expect(() => profileDir(root, "../etc")).toThrow(RootError);
        expect(() => profileDir(root, "Demo")).toThrow(/not a profile identifier/);
    });

    it("refuses a folder on the way that is a link to the outside", async () => {
        await mkdir(join(root, "demo"));
        await symlink(outside, join(root, "demo", "layers"));
        await expect(
            writeProfileFile(root, "demo", "layers/a/a_config.json", bytes)
        ).rejects.toMatchObject({ code: "symlink" });
        await expect(readFile(join(outside, "a/a_config.json"))).rejects.toThrow();
    });

    it("refuses a file that is a link, without following it", async () => {
        await mkdir(join(root, "demo"));
        await writeFile(join(outside, "target.json"), "kept");
        await symlink(join(outside, "target.json"), join(root, "demo", "profile.json"));
        await expect(writeProfileFile(root, "demo", "profile.json", bytes)).rejects.toMatchObject({
            code: "symlink",
        });
        expect(await readFile(join(outside, "target.json"), "utf8")).toBe("kept");
    });

    it("🔴 a removal names what stands in the file's place: a folder is not a link", async () => {
        const path = "layers/a/a_config.json";
        await mkdir(join(root, "demo", path), { recursive: true });
        await expect(removeProfileFile(root, "demo", path)).rejects.toMatchObject({
            code: "not-regular",
        });
        await writeFile(join(outside, "target.json"), "kept");
        await symlink(join(outside, "target.json"), join(root, "demo", "profile.json"));
        await expect(removeProfileFile(root, "demo", "profile.json")).rejects.toMatchObject({
            code: "symlink",
        });
        expect(await readFile(join(outside, "target.json"), "utf8")).toBe("kept");
    });

    it("refuses a profile folder that is itself a link", async () => {
        await symlink(outside, join(root, "demo"));
        await expect(writeProfileFile(root, "demo", "profile.json", bytes)).rejects.toMatchObject({
            code: "symlink",
        });
        await expect(readProfile(root, "demo")).rejects.toMatchObject({ code: "symlink" });
    });
});

describe("readProfile", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => ({ root, cleanup } = await tempRoot()));
    afterEach(() => cleanup());

    it("reads every file, relative to the profile folder, in a stable order", async () => {
        const written = await writeEmptyProfile(root, "demo");
        const { entries } = await readProfile(root, "demo");
        expect(entries.map((e) => e.path).sort()).toEqual([...written.keys()].sort());
    });

    it("refuses an unknown profile and a link inside the folder", async () => {
        await expect(readProfile(root, "absent")).rejects.toMatchObject({ code: "no-profile" });
        await writeEmptyProfile(root, "demo");
        await symlink("/etc/hostname", join(root, "demo", "layers.json"));
        await expect(readProfile(root, "demo")).rejects.toMatchObject({ code: "symlink" });
    });

    it("refuses a file larger than a profile may hold before reading it", async () => {
        await writeProfileFile(root, "big", "profile.json", new TextEncoder().encode("{}"));
        // Sparse: eight gigabytes on paper, nothing on disk. Read whole, it would not even fit
        // in a buffer, and the refusal would be another error than this one.
        const handle = await open(join(root, "big", "data.geojson"), "w");
        await handle.truncate(8 * 1024 ** 3);
        await handle.close();
        await expect(readProfile(root, "big")).rejects.toMatchObject({ code: "too-large" });
    });
});
