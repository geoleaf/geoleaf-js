import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { homedir } from "node:os";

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

describe("a folder that is not one to give the server as its root", () => {
    it.each([
        ["/", /root of a disk/],
        [homedir(), /home folder/],
        ["/etc", /folder of the system/],
        ["/usr/share", /folder of the system/],
        ["/tmp", /everybody's files/],
    ])("%s is refused at launch", (folder, why) => {
        expect(() => parseLaunchArgs(["--root", folder])).toThrow(why);
    });

    it("a folder above the home folder is refused", () => {
        const home = homedir();
        const above = home.slice(0, home.lastIndexOf("/")) || "/";
        expect(() => parseLaunchArgs(["--root", above])).toThrow(/above your home|root of a disk/);
    });

    it("the folders Windows names in its environment are refused, and what they hold", async () => {
        const { root, cleanup } = await tempRoot();
        try {
            await mkdir(join(root, "Windows", "System32"), { recursive: true });
            await mkdir(join(root, "Maps"));
            const env = { SystemRoot: join(root, "Windows") };
            const launch = (folder: string) => parseLaunchArgs(["--root", join(root, folder)], env);
            expect(() => launch("Windows")).toThrow(/folder of the system/);
            expect(() => launch("Windows/System32")).toThrow(/folder of the system/);
            expect(launch("Maps").root).toBe(join(root, "Maps"));
        } finally {
            await cleanup();
        }
    });
});
