/*!
 * @geoleaf-plugins/studio — the data forms on their own: what each kind of source writes,
 * the realtime feed, the Data tab's current source and drop zone, the inspector's edges
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { fetchCapabilities, probeSource } from "../adapters/http-probe.js";
import { type JsonObject, readSummary, summarize } from "@geoleaf/profile-kit";
import { type DataTabView, renderDataTab } from "../ui/data-tab.js";
import { keepTyped } from "../ui/form-parts.js";
import { renderSourceForm, type SourceAction } from "../ui/source-form.js";

afterEach(() => document.body.replaceChildren());

/** Renders the source form for a layer, and records what it asks for. */
function sourceForm(config: JsonObject = {}, busy = false) {
    const panel = document.createElement("div");
    document.body.append(panel);
    const actions: SourceAction[] = [];
    renderSourceForm(panel, { layerId: "l", config, report: null, busy }, (a) => actions.push(a));
    const $ = <T extends HTMLElement>(id: string): T => panel.querySelector<T>(`#${id}`)!;
    const fill = (values: Record<string, string>): void => {
        for (const [id, value] of Object.entries(values)) {
            const input = $<HTMLInputElement | HTMLSelectElement>(`gl-studio-src-l-${id}`);
            input.value = value;
            input.dispatchEvent(new Event("change"));
        }
    };
    const submit = (): void => $<HTMLFormElement>("gl-studio-src-l").requestSubmit();
    return { panel, actions, $, fill, submit };
}

describe("the source form after a declaration", () => {
    it("keeps the typed address across a refusal, never once the source is declared", () => {
        const panel = document.createElement("div");
        document.body.append(panel);
        const reportOf = (key: string, failed = false) => ({ notices: [{ key }], failed });
        const draw = (report: ReturnType<typeof reportOf>): HTMLInputElement => {
            const restore = keepTyped(panel);
            panel.replaceChildren();
            renderSourceForm(panel, { layerId: "l", config: {}, report, busy: false }, () => {});
            restore();
            return panel.querySelector<HTMLInputElement>("#gl-studio-src-l-url")!;
        };
        const refused = reportOf("studio.url.refused", true);
        draw(refused).value = "https://x.org/a?key=s3cr3t";
        expect(draw(refused).value).toBe("https://x.org/a?key=s3cr3t");
        // Declared: shown masked as the current source, the key must not stay in clear here.
        const declared = reportOf("studio.source.declared");
        expect(draw(declared).value).toBe("");
        // What is typed next corrects the source: neither a redraw nor a test may empty it.
        draw(declared).value = "https://x.org/b";
        expect(draw(declared).value).toBe("https://x.org/b");
        expect(draw(reportOf("studio.source.test.ok")).value).toBe("https://x.org/b");
        expect(draw(reportOf("studio.source.unchanged")).value).toBe("");
    });
});

describe("keepTyped — a list drawn again with other values", () => {
    it("lets go a value the new list does not offer, and keeps the one it does", () => {
        const panel = document.createElement("div");
        const draw = (formats: string[]): HTMLSelectElement => {
            const restore = keepTyped(panel);
            const list = document.createElement("select");
            list.id = "format";
            list.dataset.keep = "";
            for (const format of formats) {
                const option = document.createElement("option");
                option.value = format;
                list.append(option);
            }
            panel.replaceChildren(list);
            restore();
            return list;
        };
        draw(["image/png", "image/jpeg"]).value = "image/jpeg";
        expect(draw(["image/webp", "image/jpeg"]).value).toBe("image/jpeg");
        // Read from a service that serves PNG only: the list keeps its own first choice.
        expect(draw(["image/png"]).value).toBe("image/png");
    });
});

describe("the source form — what each kind declares", () => {
    it.each([
        [
            { kind: "ogcApi", url: "https://api.example.org/ogc", collectionId: "sites" },
            { kind: "ogcApi", url: "https://api.example.org/ogc", collectionId: "sites" },
        ],
        [
            { kind: "ogcApi", url: "https://api.example.org/ogc" },
            { kind: "ogcApi", url: "https://api.example.org/ogc" },
        ],
        [
            { kind: "vectorTiles", url: "https://t.example.org/{z}/{x}/{y}.pbf", layerName: "b" },
            {
                kind: "vectorTiles",
                tilesUrl: "https://t.example.org/{z}/{x}/{y}.pbf",
                layerName: "b",
            },
        ],
        [
            { kind: "vectorTiles", url: "https://t.example.org/{z}/{x}/{y}.pbf" },
            { kind: "vectorTiles", tilesUrl: "https://t.example.org/{z}/{x}/{y}.pbf" },
        ],
        [
            { kind: "flatgeobuf", url: "https://example.org/a.fgb" },
            { kind: "flatgeobuf", url: "https://example.org/a.fgb" },
        ],
        [
            { kind: "dataUrl", url: "https://example.org/wfs", mapping: "m", itemsPath: "items" },
            {
                kind: "dataUrl",
                url: "https://example.org/wfs",
                mapping: { name: "m", itemsPath: "items" },
            },
        ],
        [
            { kind: "httpsFile", url: "https://example.org/a.json", mapping: "m" },
            { kind: "httpsFile", url: "https://example.org/a.json", mapping: { name: "m" } },
        ],
        [{ kind: "inline" }, { kind: "inline" }],
    ])("%o", (typed, decl) => {
        const form = sourceForm();
        form.fill(typed);
        form.submit();
        expect(form.actions).toEqual([{ type: "declare", decl, warnings: [] }]);
    });

    it("shows only the fields of the chosen kind", () => {
        const form = sourceForm();
        form.fill({ kind: "inline" });
        expect(form.$("gl-studio-src-l-url").closest("[hidden]")).not.toBeNull();
        form.fill({ kind: "vectorTiles" });
        expect(form.$("gl-studio-src-l-url").closest("[hidden]")).toBeNull();
        expect(form.$("gl-studio-src-l-layerName").closest("[hidden]")).toBeNull();
        expect(form.$("gl-studio-src-l-mapping").closest("[hidden]")).not.toBeNull();
    });

    it("warns about a key in the address it declares", () => {
        const form = sourceForm();
        form.fill({ kind: "vectorTiles", url: "https://t.example.org/{z}/{x}/{y}.pbf?key=s3cr3t" });
        form.submit();
        const [action] = form.actions;
        expect(action?.type === "declare" && action.warnings.length).toBeGreaterThan(0);
    });

    it("tests what it would declare, and refuses an address it would refuse", () => {
        const form = sourceForm();
        const test = [...form.panel.querySelectorAll("button")].find(
            (b) => b.textContent === "studio.source.test"
        )!;
        form.fill({ kind: "flatgeobuf", url: "https://example.org/a.fgb" });
        test.click();
        form.fill({ url: "http://example.org/a.fgb" });
        test.click();
        form.submit();
        expect(form.actions.map((a) => a.type)).toEqual(["test", "refuse", "refuse"]);
    });

    it("starts on the layer's current kind, and is marked busy while a test runs", () => {
        const form = sourceForm({ data: { ogcApi: { url: "https://x.example.org" } } }, true);
        expect(form.$<HTMLSelectElement>("gl-studio-src-l-kind").value).toBe("ogcApi");
        expect(form.$("gl-studio-src-l").getAttribute("aria-busy")).toBe("true");
        // Not a GeoJSON source: no realtime form.
        expect(form.panel.querySelector("#gl-studio-src-l-rt")).toBeNull();
    });
});

describe("the realtime form, under a GeoJSON source", () => {
    const geojson: JsonObject = { data: { file: "https://example.org/a.geojson" } };

    function realtime(values: Record<string, string>) {
        const form = sourceForm(geojson);
        form.fill(values);
        form.$<HTMLFormElement>("gl-studio-src-l-rt").requestSubmit();
        return form;
    }

    it("polls every given number of seconds", () => {
        const form = realtime({
            "rt-source": "polling",
            "rt-url": "https://example.org/feed",
            "rt-every": "3",
        });
        expect(form.actions).toEqual([
            {
                type: "realtime",
                realtime: { source: "polling", url: "https://example.org/feed", intervalMs: 3000 },
            },
        ]);
    });

    it("leaves the interval to the default below one second", () => {
        const form = realtime({ "rt-source": "polling", "rt-url": "https://example.org/feed" });
        expect(form.actions).toEqual([
            { type: "realtime", realtime: { source: "polling", url: "https://example.org/feed" } },
        ]);
    });

    it("hides the interval for a pushed feed, and takes wss: for a WebSocket only", () => {
        let form = realtime({ "rt-source": "websocket", "rt-url": "wss://example.org/ws" });
        expect(form.$("gl-studio-src-l-rt-every").closest("[hidden]")).not.toBeNull();
        expect(form.actions[0]).toMatchObject({ realtime: { source: "websocket" } });
        document.body.replaceChildren();
        form = realtime({ "rt-source": "sse", "rt-url": "wss://example.org/ws" });
        expect(form.actions[0]?.type).toBe("refuse");
    });

    it("removes the feed", () => {
        const form = sourceForm(geojson);
        [...form.panel.querySelectorAll("button")]
            .find((b) => b.textContent === "studio.realtime.remove")!
            .click();
        expect(form.actions).toEqual([{ type: "realtime", realtime: null }]);
    });
});

describe("the Data tab — the current source and the drop zone", () => {
    const view = (config: JsonObject, over: Partial<DataTabView> = {}): DataTabView => ({
        layerId: "l",
        config,
        assets: [],
        canConvert: false,
        report: null,
        busy: false,
        sourceReport: null,
        sourceBusy: false,
        ...over,
    });

    function render(v: DataTabView, onFile = vi.fn()) {
        const panel = document.createElement("div");
        document.body.append(panel);
        const input = renderDataTab(panel, v, onFile, () => undefined);
        return { panel, input, onFile };
    }

    it.each([
        [
            { data: { dataUrl: "https://example.org/wfs?token=abc" } },
            "https://example.org/wfs?token=•••",
        ],
        [
            { plugin: "flatgeobuf", data: { url: "https://example.org/a.fgb" } },
            "https://example.org/a.fgb",
        ],
        [{ data: { ogcApi: { url: "https://example.org/ogc" } } }, "https://example.org/ogc"],
        [
            { data: { vectorTiles: { enabled: true, tilesUrl: "https://t.example.org/{z}" } } },
            "https://t.example.org/{z}",
        ],
        [
            { data: { raster: { kind: "wms", url: "https://example.org/wms", layers: "a" } } },
            "https://example.org/wms",
        ],
        [
            { data: { raster: { kind: "wmts", getCapabilitiesUrl: "https://example.org/caps" } } },
            "https://example.org/caps",
        ],
        [
            { data: { raster: { kind: "xyz", tiles: ["https://a.example.org/{z}/{x}/{y}.png"] } } },
            "https://a.example.org/{z}/{x}/{y}.png",
        ],
    ])("names where %o reads, a key masked", (config, shown) => {
        const { panel } = render(view(config as JsonObject));
        expect(panel.querySelector(".gl-studio-source code")?.textContent).toBe(shown);
    });

    it("says when the layer has no source", () => {
        const { panel } = render(view({}));
        expect(panel.querySelector(".gl-studio-source")?.textContent).toContain(
            "studio.data.noSource"
        );
        expect(panel.querySelector(".gl-studio-source code")).toBeNull();
    });

    it("takes a dropped file, and none while an import runs", () => {
        const file = new File(["{}"], "a.geojson");
        const drop = (zone: Element): void => {
            const event = new Event("drop", { cancelable: true });
            Object.defineProperty(event, "dataTransfer", { value: { files: [file] } });
            zone.dispatchEvent(new Event("dragover", { cancelable: true }));
            expect(zone.classList.contains("gl-studio-drop--over")).toBe(true);
            zone.dispatchEvent(new Event("dragleave"));
            zone.dispatchEvent(event);
        };
        const idle = render(view({}));
        drop(idle.panel.querySelector(".gl-studio-drop")!);
        expect(idle.onFile).toHaveBeenCalledWith(file);
        const busy = render(view({}, { busy: true }));
        drop(busy.panel.querySelector(".gl-studio-drop")!);
        expect(busy.onFile).not.toHaveBeenCalled();
        expect(busy.input.hasAttribute("disabled")).toBe(true);
    });

    it("offers the converted formats only when file-import can convert", () => {
        expect(render(view({})).input.getAttribute("accept")).not.toContain(".gpx");
        expect(render(view({}, { canConvert: true })).input.getAttribute("accept")).toContain(
            ".gpx"
        );
    });
});

describe("the inspector's edges", () => {
    it("counts features without geometry, and gives no box when nothing has coordinates", () => {
        const summary = summarize({
            type: "FeatureCollection",
            features: [
                { type: "Feature", geometry: null, properties: null },
                "not a feature",
                {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [Infinity, 1] },
                    properties: { a: null, b: { nested: true } },
                },
            ],
        });
        expect(summary).toMatchObject({
            count: 3,
            bbox: null,
            geometryTypes: { null: 1, Point: 1 },
            fields: [
                { name: "a", type: "null", present: 0, values: [] },
                { name: "b", type: "object", present: 1, values: [] },
            ],
        });
    });

    it("widens the box over a geometry collection, and marks a mixed attribute", () => {
        const summary = summarize({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    geometry: {
                        type: "GeometryCollection",
                        geometries: [
                            { type: "Point", coordinates: [1, 2] },
                            {
                                type: "LineString",
                                coordinates: [
                                    [3, 4],
                                    [5, 6],
                                ],
                            },
                            null,
                        ],
                    },
                    properties: { v: 1 },
                },
                { type: "Feature", geometry: null, properties: { v: "one" } },
            ],
        });
        expect(summary.bbox).toEqual([1, 2, 5, 6]);
        expect(summary.fields).toEqual([expect.objectContaining({ name: "v", type: "mixed" })]);
    });

    it("bounds the attributes it describes, and says how many were left out", () => {
        const properties = Object.fromEntries(
            Array.from({ length: 205 }, (_, i) => [`f${String(i)}`, i])
        );
        const summary = summarize({
            type: "FeatureCollection",
            features: [{ type: "Feature", geometry: null, properties }],
        });
        expect((summary.fields as unknown[]).length).toBe(200);
        expect(summary.fieldsOmitted).toBe(5);
    });

    it("reads back a stored summary defensively", () => {
        expect(readSummary(undefined)).toBeNull();
        expect(readSummary({ count: 1 })).toBeNull();
        expect(
            readSummary({
                count: 2,
                bbox: [0, 0, "x", 1],
                geometryTypes: { Point: 2, bad: "x" },
                fields: [{ name: "n" }, "x"],
            })
        ).toEqual({
            count: 2,
            bbox: null,
            geometryTypes: { Point: 2 },
            fields: [],
            fieldsOmitted: 0,
        });
    });
});

describe("the connection test — what it asks for, kind by kind", () => {
    const ok = () => vi.fn(() => Promise.resolve(new Response("", { status: 200 })));

    it.each([
        [{ kind: "dataUrl", url: "https://example.org/wfs" }, "https://example.org/wfs"],
        [{ kind: "flatgeobuf", url: "https://example.org/a.fgb" }, "https://example.org/a.fgb"],
        [
            { kind: "ogcApi", url: "https://example.org/ogc/", collectionId: "a b" },
            "https://example.org/ogc/collections/a%20b?f=json",
        ],
        [
            { kind: "vectorTiles", tilesUrl: "https://t.example.org/{z}/{x}/{y}.pbf" },
            "https://t.example.org/0/0/0.pbf",
        ],
    ])("%o", async (decl, url) => {
        const fetch = ok();
        await probeSource(decl as never, { fetch, events: null });
        expect((fetch.mock.calls[0] as unknown[])[0]).toBe(url);
    });

    it("cannot test a layer the application fills", async () => {
        const fetch = ok();
        expect(await probeSource({ kind: "inline" }, { fetch, events: null })).toEqual({
            notice: { key: "studio.probe.untestable" },
            failed: false,
        });
        expect(fetch).not.toHaveBeenCalled();
    });

    it("warns about a file over the import cap, without failing", async () => {
        const big = vi.fn(() =>
            Promise.resolve(
                new Response("", { headers: { "content-length": String(60 * 1024 * 1024) } })
            )
        );
        expect(
            await probeSource(
                { kind: "flatgeobuf", url: "https://example.org/a.fgb" },
                {
                    fetch: big,
                    events: null,
                }
            )
        ).toEqual({ notice: { key: "studio.probe.tooLarge" }, failed: false });
    });
});

describe("fetchCapabilities — the failures it names", () => {
    it("names the status of a refused request", async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response("no", { status: 503 })));
        expect(
            await fetchCapabilities("https://example.org/wms", "WMS", 100, { fetch, events: null })
        ).toEqual({
            ok: false,
            notice: { key: "studio.probe.status", params: { status: "503" } },
        });
    });

    it("refuses a declared length over the cap, and names an unreachable service", async () => {
        const big = vi.fn(() =>
            Promise.resolve(new Response("x", { headers: { "content-length": "500" } }))
        );
        expect(
            await fetchCapabilities("https://example.org/wms", "WMS", 100, {
                fetch: big,
                events: null,
            })
        ).toEqual({
            ok: false,
            notice: { key: "studio.caps.tooLarge" },
        });
        const down = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
        expect(
            await fetchCapabilities("https://example.org/wms", "WMS", 100, {
                fetch: down,
                events: null,
            })
        ).toEqual({
            ok: false,
            notice: { key: "studio.probe.cors" },
        });
    });

    it("reads an empty answer as an empty document", async () => {
        const empty = vi.fn(() => Promise.resolve(new Response(null, { status: 200 })));
        expect(
            await fetchCapabilities("https://example.org/wms", "WMS", 100, {
                fetch: empty,
                events: null,
            })
        ).toMatchObject({
            ok: true,
            text: "",
        });
    });
});
