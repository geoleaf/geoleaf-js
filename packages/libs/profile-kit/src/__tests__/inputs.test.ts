// @vitest-environment node
/*!
 * @geoleaf/profile-kit — what an editor takes from its user: addresses, basemaps, field names
 * © 2026 Mattieu Pottier — MIT License
 *
 * An address is published to every visitor of the map: it is taken only absolute and over
 * `https:` (`wss:` for a realtime feed), and a key it carries is masked wherever it is shown.
 */
import { describe, expect, it } from "vitest";

import {
    basemapEntry,
    basemapId,
    checkUrl,
    createEmptyDraft,
    type DataAsset,
    fieldSuggestions,
    carriesKey,
    hasUserInfo,
    layerFieldNames,
    maskUrl,
    summarize,
} from "../index.js";

describe("checkUrl", () => {
    it("takes an absolute https address as typed, with its key parameters", () => {
        expect(
            checkUrl("  https://t.example.org/{z}/{x}/{y}.png?key=a&KEY=b&lang=fr ", "https")
        ).toEqual({
            ok: true,
            url: "https://t.example.org/{z}/{x}/{y}.png?key=a&KEY=b&lang=fr",
            keyParams: ["key", "KEY"],
        });
        expect(checkUrl("wss://feed.example.org/live", "websocket")).toMatchObject({ ok: true });
    });

    it.each([
        ["", "https", "studio.url.empty"],
        ["https://a.org/x y", "https", "studio.url.chars"],
        ["https://a.org/\u0007", "https", "studio.url.chars"],
        ["/tiles/{z}.png", "https", "studio.url.relative"],
        ["http://a.org/x", "https", "studio.url.scheme"],
        ["javascript:alert(1)", "https", "studio.url.scheme"],
        ["https://a.org/live", "websocket", "studio.url.wss"],
        ["https://user:pw@a.org/x", "https", "studio.url.credentials"],
    ] as const)("refuses %j for %s: %s", (raw, use, reason) => {
        expect(checkUrl(raw, use)).toEqual({ ok: false, reason });
    });
});

describe("the names a credential travels under", () => {
    it("knows the names services use, in the query and in a fragment written as one", () => {
        for (const name of [
            "subscription-key",
            "Ocp-Apim-Subscription-Key",
            "appid",
            "app_id",
            "app_code",
            "access_key",
            "x-api-key",
            "jwt",
            "client_id",
            "pwd",
        ]) {
            expect(carriesKey(`https://a.org/x?${name}=abc`), name).toBe(true);
            expect(maskUrl(`https://a.org/x?${name}=abc`), name).toBe(
                `https://a.org/x?${name}=•••`
            );
        }
        expect(carriesKey("https://a.org/style.json#access_token=abc")).toBe(true);
        expect(maskUrl("https://a.org/style.json?v=2#access_token=abc&z=3")).toBe(
            "https://a.org/style.json?v=2#access_token=•••&z=3"
        );
        // A plain anchor and an ordinary parameter are neither.
        expect(carriesKey("https://a.org/x?keyword=parks#map")).toBe(false);
        expect(maskUrl("https://a.org/x?keyword=parks#map")).toBe(
            "https://a.org/x?keyword=parks#map"
        );
    });

    it("sees a user name or a password before the host, and no other at sign", () => {
        expect(hasUserInfo("https://user:secret@a.org/x")).toBe(true);
        expect(hasUserInfo("https://user@a.org/x")).toBe(true);
        expect(hasUserInfo("https://user:secret@a.org/{z}/{x}/{y}.png")).toBe(true);
        expect(hasUserInfo("https://a.org/@2x/tile.png?mail=a@b.org")).toBe(false);
        expect(hasUserInfo("not a url")).toBe(false);
    });
});

describe("carriesKey and maskUrl", () => {
    it("finds a key by the names services use", () => {
        expect(carriesKey("https://a.org/x?api_key=1")).toBe(true);
        expect(carriesKey("https://a.org/x?Access-Token=1")).toBe(true);
        expect(carriesKey("https://a.org/x?lang=fr")).toBe(false);
        expect(carriesKey("not a url")).toBe(false);
    });

    it("masks the value of each key, and only that", () => {
        expect(maskUrl("https://a.org/{z}.png?apikey=s3cr3t&lang=fr#top")).toBe(
            "https://a.org/{z}.png?apikey=•••&lang=fr#top"
        );
        expect(maskUrl("https://a.org/x?api%5Fkey=s&token")).toBe(
            "https://a.org/x?api%5Fkey=•••&token"
        );
        expect(maskUrl("https://a.org/x?%E0%A4%A=1")).toBe("https://a.org/x?%E0%A4%A=1");
        expect(maskUrl("https://a.org/x")).toBe("https://a.org/x");
    });
});

describe("basemapEntry and basemapId", () => {
    const labels = { label: "Plan", attribution: "© Example" };

    it.each([
        [
            { kind: "xyz", url: "https://a.org/{z}.png" },
            { type: "tile", url: "https://a.org/{z}.png" },
        ],
        [
            { kind: "pmtiles", url: "https://a.org/b.pmtiles" },
            { type: "tile", url: "pmtiles://https://a.org/b.pmtiles" },
        ],
        [
            { kind: "style", url: "https://a.org/s.json" },
            { type: "maplibre", style: "https://a.org/s.json" },
        ],
        [
            { kind: "wms", url: "https://a.org/wms", layers: "a", format: "image/jpeg" },
            {
                type: "wms",
                wms: {
                    url: "https://a.org/wms",
                    layers: "a",
                    format: "image/jpeg",
                    transparent: false,
                    crs: "EPSG:3857",
                },
            },
        ],
        [
            {
                kind: "wmts",
                url: "https://a.org/wmts",
                layer: "a",
                tileMatrixSet: "PM",
                format: "image/png",
            },
            {
                type: "wmts",
                wmts: {
                    getCapabilitiesUrl: "https://a.org/wmts",
                    layer: "a",
                    tileMatrixSet: "PM",
                    format: "image/png",
                },
            },
        ],
    ] as const)("writes the entry the map reads for %j", (choice, body) => {
        expect(basemapEntry("plan", choice, labels)).toEqual({
            id: "plan",
            label: "Plan",
            ...body,
            attribution: "© Example",
        });
    });

    it("falls back on the id for an empty label, and omits an empty attribution", () => {
        expect(
            basemapEntry("plan", { kind: "xyz", url: "u" }, { label: "", attribution: "" })
        ).toEqual({
            id: "plan",
            label: "plan",
            type: "tile",
            url: "u",
        });
    });

    it("derives a free identifier from a label", () => {
        expect(basemapId("Plan IGN — été", new Set())).toBe("plan-ign-ete");
        expect(basemapId("Plan IGN", new Set(["plan-ign", "plan-ign-2"]))).toBe("plan-ign-3");
        expect(basemapId("—", new Set())).toBe("basemap");
    });
});

describe("fieldSuggestions and layerFieldNames", () => {
    it("offers each name in the form the map reads for the key", () => {
        expect(fieldSuggestions("attributes.titleField", ["nom"])).toEqual(["properties.nom"]);
        expect(fieldSuggestions("label.field", ["nom"])).toEqual(["nom"]);
        expect(fieldSuggestions("ui.theme", ["nom"])).toBeNull();
    });

    it("offers the plugins' actions to a card's button, whatever the data", () => {
        const offered = fieldSuggestions("attributes.fields[].options.actionId", []);
        expect(offered).toEqual([
            "elevation-profile.open",
            "routing.destination",
            "routing.circuit",
            "routing.gpx",
        ]);
    });

    it("reads the names the inspector kept for the layer of a file", () => {
        const asset: DataAsset = {
            path: "layers/sites/data/sites.geojson",
            key: "a".repeat(64),
            size: 2,
            mediaType: "application/geo+json",
            summary: summarize({
                type: "FeatureCollection",
                features: [{ type: "Feature", geometry: null, properties: { nom: "x", code: 1 } }],
            }),
        };
        const draft = { ...createEmptyDraft("demo"), assets: new Map([[asset.path, asset]]) };
        expect(layerFieldNames(draft, "layers/sites/sites_config.json")).toEqual(["nom", "code"]);
        expect(layerFieldNames(draft, "layers/other/other_config.json")).toEqual([]);
        expect(layerFieldNames(draft, "config/core/ui.json")).toEqual([]);
    });
});
