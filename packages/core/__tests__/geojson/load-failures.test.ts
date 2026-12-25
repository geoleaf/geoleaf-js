/** The message naming the layers that did not load: one per set, never twice for a layer. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const notify = vi.hoisted(() => vi.fn());
vi.mock("../../src/utils/notify/notify.primitive.js", () => ({ notifyPrimitive: { notify } }));

import {
    announceLayerFailures,
    countLayerFailures,
    layerFailureMessage,
    noteLayerReader,
    recordLayerFailure,
    recordLayerLoad,
} from "../../src/kernel/geojson/loader/load-failures.js";

const said = () => notify.mock.calls.map((call) => String(call[0]));

beforeEach(() => {
    for (const id of ["a", "b", "c", "d", "e", "f"]) recordLayerLoad(id, id, true);
    notify.mockReset();
});

afterEach(() => vi.restoreAllMocks());

it("says nothing when every layer loaded", () => {
    expect(announceLayerFailures(["a", "b"])).toBe(false);
    expect(notify).not.toHaveBeenCalled();
});

it("groups the failed layers of the set, by label, and leaves the others out", () => {
    recordLayerLoad("a", "Sites", false);
    recordLayerLoad("b", "Routes", false);
    recordLayerLoad("c", "Hors thème", false);
    expect(announceLayerFailures(["a", "b", "d"])).toBe(true);
    expect(said()).toEqual(["2 couches n'ont pas pu se charger : Sites, Routes."]);
});

it("names a layer once, and again only after it loaded and failed anew", () => {
    recordLayerLoad("a", "Sites", false);
    announceLayerFailures(["a"]);
    recordLayerLoad("a", "Sites", false);
    expect(announceLayerFailures(["a"])).toBe(false);
    recordLayerLoad("b", "Routes", false);
    announceLayerFailures(["a", "b"]);
    recordLayerLoad("a", "Sites", true);
    recordLayerLoad("a", "Sites", false);
    announceLayerFailures(["a"]);
    expect(said()).toEqual([
        "La couche « Sites » n'a pas pu se charger.",
        "La couche « Routes » n'a pas pu se charger.",
        "La couche « Sites » n'a pas pu se charger.",
    ]);
});

it("names five layers at most, and counts them all", () => {
    const ids = ["a", "b", "c", "d", "e", "f"];
    for (const id of ids) recordLayerLoad(id, id.toUpperCase(), false);
    announceLayerFailures(ids);
    expect(said()).toEqual(["6 couches n'ont pas pu se charger : A, B, C, D, E…."]);
});

it("a layer a plugin reads joins the message of the others", () => {
    recordLayerLoad("a", "Sites", false);
    recordLayerFailure({ id: "b", label: "Image", plugin: "image" });
    announceLayerFailures(["a", "b"]);
    expect(said()).toEqual(["2 couches n'ont pas pu se charger : Sites, Image."]);
});

it("off the network, a layer a plugin reads is counted and not said — until it fails online", () => {
    const network = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    recordLayerFailure({ id: "a", label: "Image", plugin: "image" });
    expect(announceLayerFailures(["a"])).toBe(false);
    expect(notify).not.toHaveBeenCalled();
    expect(countLayerFailures(["a"]), "it is not on the map all the same").toBe(1);

    network.mockReturnValue(true);
    expect(announceLayerFailures(["a"]), "nothing was asked for since").toBe(false);
    recordLayerFailure({ id: "a", label: "Image", plugin: "image" });
    expect(announceLayerFailures(["a"])).toBe(true);
    expect(said()).toEqual(["La couche «\u202fImage\u202f» n'a pas pu se charger."]);
});

it("off the network, a layer the map reads itself is still said", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    recordLayerFailure({ id: "a", label: "Sites" });
    expect(announceLayerFailures(["a"])).toBe(true);
});

// 🛑 « Could not be loaded » sends the reader after a network fault; nothing will load a layer
// whose module the application was built without. Said on its own, without naming the module.
it("a layer nothing can read says so, apart from the ones that failed to load", () => {
    recordLayerLoad("a", "Sites", false);
    noteLayerReader("b", false);
    recordLayerFailure({ id: "b", label: "Image", plugin: "some-reader" });
    announceLayerFailures(["a", "b"]);
    expect(said()[0]).toContain("« Sites » n'a pas pu se charger.");
    expect(said()[0]).toContain("« Image » ne peut pas s'afficher");
    expect(said()[0]).not.toContain("some-reader");
    noteLayerReader("b", true);
    expect(layerFailureMessage("b", "Image")).toBe("La couche « Image » n'a pas pu se charger.");
});

it("answers a click with the same reason, and names several such layers in one sentence", () => {
    for (const id of ["a", "b"]) {
        noteLayerReader(id, false);
        recordLayerFailure({ id, label: id.toUpperCase(), plugin: "x" });
    }
    expect(layerFailureMessage("a", "A")).toContain("ne peut pas s'afficher");
    announceLayerFailures(["a", "b"]);
    expect(said()[0]).toMatch(/^2 couches ne peuvent pas s'afficher.*: A, B\.$/);
});
