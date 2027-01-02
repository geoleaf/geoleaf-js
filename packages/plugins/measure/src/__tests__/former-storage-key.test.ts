/**
 * @geoleaf-plugins/measure — measures saved under a key from before the prefix
 *
 * A profile's `storageKey` was once used as it came. It is now put behind the plugin's prefix:
 * what was saved under the plain key must still be found, without the plugin ever taking a value
 * of the page for its own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";
import { getMeasureConfig } from "../config.js";
import { forgetMeasures } from "../measure-api.js";
import { clearStorage, flushPendingSave, initPersistence, scheduleSave } from "../persistence.js";

const FORMER = "team-a";
const KEY = "geoleaf.measure.team-a";

function save(label: string, properties: object = { measureType: "distance", label }): string {
    const geometry = { type: "Point", coordinates: [0, 0] };
    return JSON.stringify({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry, properties }],
    });
}

/** Opens the storage under the profile's key, as a page load does; gives the labels read. */
function open(storageKey = FORMER): unknown[] | null {
    installMockGeoLeaf({ measureConfig: { persist: true, storageKey } });
    const features = initPersistence(getMeasureConfig());
    return features && features.map((f) => f.properties.label);
}

function saveNow(content: string): void {
    scheduleSave(() => JSON.parse(content) as GeoJSON.FeatureCollection);
    flushPendingSave();
}

beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
    forgetMeasures();
    uninstallMockGeoLeaf();
    vi.restoreAllMocks();
    localStorage.clear();
});

/** What may sit under the key a profile names, and is no save of this plugin. */
const FOREIGN: [string, string][] = [
    ["a text", "precious"],
    ["an object", '{"token":"x"}'],
    ["an empty collection", '{"type":"FeatureCollection","features":[]}'],
    ["a collection of the page's own", save("x", { name: "a draft" })],
    [
        "a collection that is only partly measures",
        save("x").replace(/\]\}$/, ',{"type":"Feature","geometry":null,"properties":{}}]}'),
    ],
];

describe("measures saved under the plain key", () => {
    it("are read when nothing is under the prefixed key, and the plain key is left as it was", () => {
        localStorage.setItem(FORMER, save("old"));
        expect(open()).toEqual(["old"]);
        expect(localStorage.getItem(FORMER)).toBe(save("old"));
        expect(localStorage.getItem(KEY)).toBeNull();
    });

    it("the next save goes under the prefixed key, which is read from then on", () => {
        localStorage.setItem(FORMER, save("old"));
        open();
        saveNow(save("new"));
        expect(localStorage.getItem(FORMER)).toBe(save("old"));
        expect(open()).toEqual(["new"]);
    });

    it("are erased with the others when the user clears everything", () => {
        localStorage.setItem(FORMER, save("old"));
        open();
        clearStorage(getMeasureConfig());
        expect(Object.keys(localStorage)).toEqual([]);

        localStorage.setItem(FORMER, save("old"));
        open();
        saveNow(save("new"));
        clearStorage(getMeasureConfig());
        expect(Object.keys(localStorage)).toEqual([]);
    });

    it.each(FOREIGN)("@security clearing everything leaves %s alone", (_name, content) => {
        localStorage.setItem(FORMER, content);
        open();
        saveNow(save("new"));
        clearStorage(getMeasureConfig());
        expect({ ...localStorage }).toEqual({ [FORMER]: content });
    });

    it.each(FOREIGN)("@security %s is not taken for a save", (_name, content) => {
        localStorage.setItem(FORMER, content);
        expect(open()).toBeNull();
    });

    it("@security a profile cannot name the former key apart from its storageKey", () => {
        localStorage.setItem("other", save("old"));
        installMockGeoLeaf({
            measureConfig: { persist: true, formerStorageKey: "other" } as never,
        });
        expect(initPersistence(getMeasureConfig())).toBeNull();
    });
});

describe("forgetting the device", () => {
    it("erases the plain key right after it was read", () => {
        localStorage.setItem(FORMER, save("old"));
        open();
        forgetMeasures();
        expect(Object.keys(localStorage)).toEqual([]);
    });

    it("erases it at a later visit, under another profile too", () => {
        localStorage.setItem(FORMER, save("old"));
        open();
        saveNow(save("new"));
        open("geoleaf.measure.fc");
        forgetMeasures();
        expect(Object.keys(localStorage)).toEqual([]);
    });

    it.each(FOREIGN)("@security leaves %s alone", (_name, content) => {
        localStorage.setItem(FORMER, content);
        open();
        saveNow(save("new"));
        forgetMeasures();
        expect(localStorage.getItem(FORMER)).toBe(content);
        expect(localStorage.getItem(KEY)).toBeNull();
    });
});
