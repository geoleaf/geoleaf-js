/**
 * An identifier and a profile path become folder and file names on any server, Windows included:
 * a device name of Windows would open the console, a port or nothing instead of a file.
 */

import { describe, expect, it } from "vitest";

import { isIdentifier, isSafeProfilePath } from "../paths.js";

const DEVICES = ["con", "prn", "aux", "nul", "com0", "com1", "com9", "lpt1", "lpt9", "com\u00b9"];

describe("device names of Windows", () => {
    it.each(DEVICES)("refuses %j as an identifier", (name) => {
        expect(isIdentifier(name)).toBe(false);
    });

    it.each([
        ...DEVICES.map((d) => `layers/${d}/x_config.json`),
        "NUL.json",
        "layers/a/styles/con.json",
        "layers/a/data/Com1.geojson",
        "layers/a/data/lpt1.tar.gz",
        "AUX",
        "layers/a/con .json",
    ])("refuses the path %j", (path) => {
        expect(isSafeProfilePath(path)).toBe(false);
    });

    it.each(["console", "nullable", "com10", "lpt", "auxiliary", "con_config", "a-con"])(
        "still takes %j, which only starts like one",
        (name) => {
            expect(isIdentifier(name)).toBe(true);
            expect(isSafeProfilePath(`layers/${name}/${name}.json`)).toBe(true);
        }
    );

    it.each([
        "config/core/profile.json.",
        "layers/a./a_config.json",
        "layers/a/a_config.json ",
        "layers/a/a_config.json:hidden",
        "layers/a/a_config.json::$DATA",
        "layers/a/styles/conin$",
        "layers/a/styles/CONOUT$.json",
        "layers/clock$/x.json",
    ])("refuses %j, which Windows reads as another name", (path) => {
        // A trailing dot or space is dropped by Windows, a colon opens a stream of the file, and
        // CONIN$ / CONOUT$ are the console: each one reads or writes something else than it says.
        expect(isSafeProfilePath(path)).toBe(false);
    });

    it("still takes a layer's own files", () => {
        expect(isSafeProfilePath("layers/con_x/con_x_config.json")).toBe(true);
        expect(isSafeProfilePath("layers/sites/sites_config.json")).toBe(true);
    });
});
