/**
 * The credit of a GeoJSON layer: its `data.attribution` and `data.licence` reach the options the
 * adapter sets on the layer's source, where the map's attribution reads them.
 */
import { describe, expect, it } from "vitest";
import { buildSingleLayerAdapterOptions } from "../../src/kernel/geojson/loader/adapter-options.js";
import type { DefLike } from "../../src/kernel/geojson/loader/loader-types.js";

const Log = { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} };
const NO_CLUSTER = { shouldCluster: false };
const build = (def: DefLike, styleData: Record<string, unknown> | null = null) =>
    buildSingleLayerAdapterOptions(def, styleData, NO_CLUSTER, "lyr", Log);

describe("adapter-options — crédit de la couche", () => {
    it("passe « crédit · licence » à l'adaptateur", () => {
        const opts = build({
            data: { attribution: "© IGN France", licence: "Licence Ouverte 2.0" },
        });
        expect(opts.attribution).toBe("© IGN France · Licence Ouverte 2.0");
    });

    it("le crédit du profil l'emporte sur une clé de même nom dans le style", () => {
        const opts = build(
            { data: { licence: "ODbL" } },
            { defaultStyle: { attribution: "© style" } }
        );
        expect(opts.attribution).toBe("ODbL");
    });

    it("ne pose rien quand la couche ne déclare ni crédit ni licence", () => {
        expect(build({ data: { dataUrl: "https://x/y.json" } }).attribution).toBeUndefined();
        expect(build({}).attribution).toBeUndefined();
    });
});
