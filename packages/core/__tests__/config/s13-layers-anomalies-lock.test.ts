/**
 * Config-contract Phase C / C4 — B5 layer-config @anomaly regression-locks.
 *
 * Posture (Mattieu, S13): DETECT & CONSIGN — the read-but-unschema'd keys are LOCKED,
 * not "fixed" by loosening the schema. Each no-mapping CONTRAT anomaly carries two
 * assertions: (1) live — the code consumes the key (asserted in the sibling s13-*
 * file noted inline); (2) schema — AJV's verdict against the hardened layer-config
 * schema. Aliases resolved in S7 (geometryType ANO-007, tooltipMode ANO-008) are
 * confirmed schema-ACCEPTED with a mirror enum. Orphans / plugin keys / legacy keep
 * an it.todo with their consumer site so coverage stays traceable.
 *
 * Schema: profiles/schemas/layer-config.schema.json. Inventory B5,
 * registre ANO-050→058 (+ ANO-002/007/008/031/057 cross-refs).
 */

import { describe, it, expect } from "vitest";
import Ajv from "ajv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import { REFERENCE_LAYER_CONFIG } from "./_helpers/config-harness.js";

// config → __tests__ → core → packages → <repo root>
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const readSchema = (n: string) =>
    JSON.parse(readFileSync(resolve(ROOT, `profiles/schemas/${n}.schema.json`), "utf8"));

const ajv = new Ajv({ allErrors: true, allowUnionTypes: true });
const validate = ajv.compile(readSchema("layer-config"));

/** Minimal schema-valid layer-config, merged with the probed fragment. */
const doc = (extra: Record<string, unknown>) => ({ id: "reference-points", ...extra });

describe("config B5 — layer-config schema sanity", () => {
    it("the reference fixture {id}_config.json is schema-valid", () => {
        expect(validate(REFERENCE_LAYER_CONFIG)).toBe(true);
    });
    it("minimal {id} document is valid", () => {
        expect(validate(doc({}))).toBe(true);
    });
    it("unknown root key is rejected (additionalProperties:false)", () => {
        expect(validate(doc({ bogusRootKey: 1 }))).toBe(false);
    });
});

describe("ANO-050 RÉSOLU — layers.json : `order` et `defaultVisible` retirés de l'index", () => {
    // Both were accepted by `layers.schema.json` and read by no code: the loader builds a layer
    // from its config file plus the entry's `layerManagerId` and `label`
    // (`__tests__/config/layers-index-label-override.test.ts`), and a section lists its layers
    // by descending `zIndex`, so that the list mirrors the stacking on the map. A key that
    // promises an effect nobody delivers is refused rather than silently ignored.
    const validateIndex = ajv.compile(readSchema("layers"));
    const index = (entry: Record<string, unknown>) => ({
        layers: [{ id: "a", configFile: "layers/a/a.json", ...entry }],
    });

    it("schema: an entry with `label` is valid — the override is read", () => {
        expect(validateIndex(index({ label: "A" }))).toBe(true);
    });
    it("schema: `order` on an entry is refused", () => {
        expect(validateIndex(index({ order: 1 }))).toBe(false);
    });
    it("schema: `defaultVisible` on an entry is refused", () => {
        expect(validateIndex(index({ defaultVisible: true }))).toBe(false);
    });
});

describe("ANO-055 RÉSOLU (Archi S3) — data.vectorTiles.scheme déclaré (enum [xyz,tms])", () => {
    // live: s13-layer-data.test.ts asserts loadVectorTileLayer builds the source with scheme:"tms"
    it("schema: data.vectorTiles.scheme is now ACCEPTED (enum xyz/tms)", () => {
        expect(
            validate(
                doc({
                    data: {
                        vectorTiles: {
                            enabled: true,
                            tilesUrl: "https://x/{z}/{x}/{y}.pbf",
                            scheme: "tms",
                        },
                    },
                })
            )
        ).toBe(true);
    });
    it("schema: an unknown scheme value is rejected (enum)", () => {
        expect(
            validate(
                doc({
                    data: {
                        vectorTiles: {
                            enabled: true,
                            tilesUrl: "https://x/{z}/{x}/{y}.pbf",
                            scheme: "bogus",
                        },
                    },
                })
            )
        ).toBe(false);
    });
    it("sanity: the same vectorTiles block WITHOUT scheme is accepted", () => {
        expect(
            validate(
                doc({
                    data: { vectorTiles: { enabled: true, tilesUrl: "https://x/{z}/{x}/{y}.pbf" } },
                })
            )
        ).toBe(true);
    });
});

describe("ANO-056 RÉSOLU (Archi S3) — data.ogcApi déclaré + durci (miroir OgcApiConfig)", () => {
    // live: geojson/loader/single-layer.ts reads data.ogcApi (OGC API Features source)
    it("schema: a valid ogcApi block (url required) is accepted", () => {
        expect(
            validate(
                doc({
                    data: {
                        ogcApi: {
                            url: "https://api.example/collections/roads/items",
                            limit: 500,
                            bbox: [-1, 48, 1, 49],
                        },
                    },
                })
            )
        ).toBe(true);
    });
    it("schema: ogcApi without `url` is rejected (required)", () => {
        expect(validate(doc({ data: { ogcApi: { collectionId: "roads" } } }))).toBe(false);
    });
    it("schema: an unknown ogcApi key is rejected (additionalProperties:false)", () => {
        expect(validate(doc({ data: { ogcApi: { url: "https://x", bogus: 1 } } }))).toBe(false);
    });
});

describe("@anomaly ANO-057 — sidepanelFields root alias (historical; read path removed S9)", () => {
    // The `sidepanelFields` root alias was a code-only normalization output consumed by the
    // now-removed popup-tooltip binders / POI config helpers; the schema always rejected it.
    it("schema: root sidepanelFields is rejected → inconfigurable (canonical = sidepanelConfig.detailLayout)", () => {
        expect(validate(doc({ sidepanelFields: [{ type: "text", field: "x" }] }))).toBe(false);
    });
});

describe("config B5 — resolved aliases are schema-accepted (mirror enums)", () => {
    it("ANO-007 geometryType: enum mirror of geometry is accepted; bogus value rejected", () => {
        expect(validate(doc({ geometryType: "point" }))).toBe(true);
        expect(validate(doc({ geometryType: "bogus" }))).toBe(false);
    });
});

describe("config B5 — S9 render slice: legacy attribute-config keys removed (schema-rejected)", () => {
    // `popup` / `tooltip` / `sidepanelConfig` / root `tooltipMode` are removed: feature
    // rendering (tooltip/popup/side-panel) is now configured under the plugin-owned
    // `capabilities.feature-info` block. Breaking change, no shim — the strict root
    // `additionalProperties:false` now rejects the legacy keys.
    it("rejects the legacy `tooltip` block", () => {
        expect(validate(doc({ tooltip: { mode: "hover" } }))).toBe(false);
    });
    it("rejects the legacy `popup` block", () => {
        expect(validate(doc({ popup: { enabled: true } }))).toBe(false);
    });
    it("rejects the legacy `sidepanelConfig` block", () => {
        expect(validate(doc({ sidepanelConfig: { enabled: true } }))).toBe(false);
    });
    it("rejects the legacy root `tooltipMode` alias", () => {
        expect(validate(doc({ tooltipMode: "hover" }))).toBe(false);
    });
});

describe("config B5 — orphan / legacy / plugin keys (schema-accepted, locked it.todo)", () => {
    // Orphans — schema-accepted but no core consumer (registre)
    it.todo(
        "ANO-051 layers.json layerTemplates[].templateId — not destructured by expandLayerTemplates"
    );
    it.todo("ANO-052 {id}_config.plugin — no core auto-routing (API loadLayerFromConfig)");
    it.todo(
        "ANO-053 {id}_config.data.licence / data.format — 0 consumer (format inferred from ext)"
    );
    it.todo(
        "ANO-058 {id}_config.table.searchFields — 0 consumer (filter reads config.searchFields)"
    );
    // Legacy → renvoi B9 (mapping.json)
    it.todo("ANO-054 {id}_config.data.mapping / data.mappingFile — legacy mapping → roadmap B9");
    // Plugin-owned per-layer keys → plugin-validation follow-up
    // ⚠️ `formSchema` left this line: the key no longer exists, the schema
    // now REFUSES it, and input declares on `attributes.fields[].edit` —
    // covered by `attributes-opposability` (A14/A17) and
    // `write-capture-parity`, not by a follow-up note.
    it.todo("B7 renvoi — edition.{create,update,delete}/editableGeometryTypes (editor)");
    // ⚠️ `pointStyle` left this line on 11/08/2026, for the same reason as
    // `formSchema` above: the key no longer exists. It was removed from the
    // resolver (`e17e41a6`, BREAKING v3.0.0) and appears neither in source,
    // nor the schemas, nor the shipped profiles — a follow-up towards it
    // would certify a moot debt.
    it.todo(
        "B7 renvoi — data.limit/data.realtime/realtimeLayer/write (flatgeobuf/realtime/editor)"
    );
});
