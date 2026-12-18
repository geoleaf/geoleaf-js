import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LaunchError, parseLaunchArgs } from "../launch-args.js";
import { tempRoot } from "./helpers.js";

describe("parseLaunchArgs", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => ({ root, cleanup } = await tempRoot()));
    afterEach(() => cleanup());

    it("defaults to stdio and every tool", () => {
        expect(parseLaunchArgs(["--root", root])).toEqual({
            root,
            transport: { kind: "stdio" },
            tools: null,
        });
    });

    it("reads --http with and without a port, and --tools", () => {
        expect(parseLaunchArgs(["--root", root, "--http"]).transport).toEqual({
            kind: "http",
            port: 0,
        });
        expect(parseLaunchArgs(["--http", "8123", "--root", root]).transport).toEqual({
            kind: "http",
            port: 8123,
        });
        expect(parseLaunchArgs(["--root", root, "--tools", "a, b,,c"]).tools).toEqual([
            "a",
            "b",
            "c",
        ]);
    });

    it("refuses a launch without a folder, or with a folder that is not one", async () => {
        expect(() => parseLaunchArgs([])).toThrow(/--root is required/);
        expect(() => parseLaunchArgs(["--root", join(root, "absent")])).toThrow(/does not exist/);
        await writeFile(join(root, "file"), "x");
        expect(() => parseLaunchArgs(["--root", join(root, "file")])).toThrow(/is not a folder/);
    });

    it("refuses a bad port, an empty tool list, a missing value and an unknown argument", () => {
        expect(() => parseLaunchArgs(["--root", root, "--http", "70000"])).toThrow(LaunchError);
        expect(() => parseLaunchArgs(["--root", root, "--http", "x8"])).toThrow(/integer/);
        expect(() => parseLaunchArgs(["--root", root, "--tools", " , "])).toThrow(/names no tool/);
        expect(() => parseLaunchArgs(["--root"])).toThrow(/needs a value/);
        expect(() => parseLaunchArgs(["--root", root, "--exec", "x"])).toThrow(/unknown argument/);
    });
});
