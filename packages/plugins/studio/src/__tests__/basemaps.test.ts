/*!
 * @geoleaf-plugins/studio — basemaps: the capabilities reader, the entries, the wizard
 * © 2026 Mattieu Pottier — MIT License
 */
import { loadDescriptor } from "../services/descriptor.js";
import { registerFormComponents } from "../ui/param-field.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchCapabilities } from "../adapters/http-probe.js";
import { createController } from "../app/controller.js";
import { basemapEntry, basemapId } from "../domain/basemap.js";
import { createEmptyDraft, type ProfileDraft } from "../domain/draft.js";
import { materialize } from "../domain/materialize.js";
import { readCapabilities } from "../services/capabilities.js";
import { type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

const WMS = `<?xml version="1.0"?>
<WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms">
  <Capability>
    <Request><GetMap><Format>image/png</Format><Format>image/jpeg</Format><Format>text/html</Format></GetMap></Request>
    <Layer><Title>Root</Title>
      <Layer><Name>roads</Name><Title>Roads &lt;b&gt;</Title></Layer>
      <Layer><Name>rivers</Name><Title>Rivers</Title></Layer>
    </Layer>
  </Capability>
</WMS_Capabilities>`;

const WMTS = `<?xml version="1.0"?>
<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1" version="1.0.0">
  <Contents>
    <Layer>
      <ows:Title>Ortho</ows:Title><ows:Identifier>ORTHO</ows:Identifier>
      <Format>image/jpeg</Format>
      <TileMatrixSetLink><TileMatrixSet>LAMB93</TileMatrixSet></TileMatrixSetLink>
      <TileMatrixSetLink><TileMatrixSet>PM</TileMatrixSet></TileMatrixSetLink>
    </Layer>
  </Contents>
</Capabilities>`;

describe("readCapabilities — what a service offers, read defensively", () => {
    it("lists the named layers of a WMS and its image formats", () => {
        expect(readCapabilities(WMS)).toEqual({
            ok: true,
            service: "WMS",
            layers: [
                { name: "roads", title: "Roads <b>", formats: [], matrixSets: [] },
                { name: "rivers", title: "Rivers", formats: [], matrixSets: [] },
            ],
            formats: ["image/png", "image/jpeg", "text/html"],
            truncated: false,
        });
    });

    it("lists a WMTS layer with its formats and tile grids", () => {
        const read = readCapabilities(WMTS);
        expect(read).toMatchObject({
            ok: true,
            service: "WMTS",
            layers: [
                {
                    name: "ORTHO",
                    title: "Ortho",
                    formats: ["image/jpeg"],
                    matrixSets: ["LAMB93", "PM"],
                },
            ],
        });
    });

    it("does not take a WFS for a basemap service: it serves features, not images", () => {
        const wfs = `<WFS_Capabilities xmlns="http://www.opengis.net/wfs/2.0"><FeatureTypeList>
            <FeatureType><Name>ns:sites</Name><Title>Sites</Title></FeatureType></FeatureTypeList></WFS_Capabilities>`;
        expect(readCapabilities(wfs)).toEqual({ ok: false, reason: "studio.caps.unknown" });
    });

    it.each([
        [
            "an entity expansion",
            `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;">]><WMS_Capabilities>&lol2;</WMS_Capabilities>`,
            "studio.caps.doctype",
        ],
        [
            "an external entity",
            `<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><x>&e;</x>`,
            "studio.caps.doctype",
        ],
        ["broken XML", "<WMS_Capabilities><Layer>", "studio.caps.badXml"],
        ["an exception report", "<ServiceExceptionReport/>", "studio.caps.exception"],
        ["an unknown document", "<html/>", "studio.caps.unknown"],
        ["an oversized document", `<x>${" ".repeat(8 * 1024 * 1024)}</x>`, "studio.caps.tooLarge"],
    ])("refuses %s", (_name, text, reason) => {
        expect(readCapabilities(text)).toEqual({ ok: false, reason });
    });

    it("bounds the layer list, and says it did", () => {
        const many = Array.from(
            { length: 1005 },
            (_, i) => `<Layer><Name>l${String(i)}</Name></Layer>`
        );
        const read = readCapabilities(
            `<WMS_Capabilities><Capability>${many.join("")}</Capability></WMS_Capabilities>`
        );
        expect(read.ok && read.layers.length).toBe(1000);
        expect(read.ok && read.truncated).toBe(true);
    });
});

describe("basemapEntry — the type the map reads, from what the user has", () => {
    const labels = { label: "Plan", attribution: "© Example" };

    it.each([
        [
            { kind: "xyz" as const, url: "https://t.example.org/{z}/{x}/{y}.png" },
            { type: "tile", url: "https://t.example.org/{z}/{x}/{y}.png" },
        ],
        [
            { kind: "pmtiles" as const, url: "https://example.org/a.pmtiles" },
            { type: "tile", url: "pmtiles://https://example.org/a.pmtiles" },
        ],
        [
            { kind: "style" as const, url: "https://example.org/style.json" },
            { type: "maplibre", style: "https://example.org/style.json" },
        ],
    ])("writes %o", (choice, expected) => {
        expect(basemapEntry("plan", choice, labels)).toEqual({
            id: "plan",
            label: "Plan",
            attribution: "© Example",
            ...expected,
        });
    });

    it("writes a WMS in web mercator, opaque for JPEG only", () => {
        const entry = basemapEntry(
            "w",
            { kind: "wms", url: "https://example.org/wms", layers: "roads", format: "image/png" },
            { label: "", attribution: "" }
        );
        expect(entry).toEqual({
            id: "w",
            label: "w",
            type: "wms",
            wms: {
                url: "https://example.org/wms",
                layers: "roads",
                format: "image/png",
                transparent: true,
                crs: "EPSG:3857",
            },
        });
    });

    it("finds a free identifier", () => {
        expect(basemapId("Plan IGN — été", new Set())).toBe("plan-ign-ete");
        expect(basemapId("Plan", new Set(["plan", "plan-2"]))).toBe("plan-3");
        expect(basemapId("***", new Set())).toBe("basemap");
    });
});

describe("fetchCapabilities — the byte cap holds without a declared length", () => {
    it("adds the request parameters, and stops reading past the cap", async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response("x".repeat(100))));
        const got = await fetchCapabilities("https://example.org/wmts", "WMTS", 50, {
            fetch,
            events: null,
        });
        expect(got).toEqual({ ok: false, notice: { key: "studio.caps.tooLarge" } });
        expect((fetch.mock.calls[0] as unknown[])[0]).toBe(
            "https://example.org/wmts?SERVICE=WMTS&REQUEST=GetCapabilities"
        );
    });

    it("keeps the parameters already there, whatever their case", async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response(WMTS)));
        const got = await fetchCapabilities(
            "https://example.org/wmts?service=WMTS&request=GetCapabilities",
            "WMTS",
            1_000_000,
            { fetch, events: null }
        );
        expect(got).toMatchObject({
            ok: true,
            requested: "https://example.org/wmts?service=WMTS&request=GetCapabilities",
        });
    });
});

describe("the basemap wizard", () => {
    let saved: ProfileDraft | null = null;
    const autosave: Autosave = {
        schedule: (draft) => {
            saved = draft;
        },
        flush: () => Promise.resolve(),
        forget: () => Promise.resolve(),
        hold: () => undefined,
        release: () => undefined,
    };
    const noop = (): void => undefined;
    let parts: ShellParts;

    /** The basemaps the draft would write. */
    function written(): Record<string, unknown> {
        const file = saved?.files.get("config/core/basemaps.json");
        return (file ? materialize(file, () => undefined).basemaps : {}) as Record<string, unknown>;
    }

    function open(): void {
        saved = null;
        parts = buildShell(document.body, {
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
            close: noop,
        });
        createController(parts, autosave, createMemoryAssetStore(), createEmptyDraft("demo"));
        for (const [depth, id] of ["core", "basemaps"].entries()) {
            const select = parts.tabs.querySelector<HTMLSelectElement>(
                `#gl-studio-tabselect-${String(depth)}`
            )!;
            select.value = id;
            select.dispatchEvent(new Event("change"));
        }
    }

    const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

    beforeEach(open);
    afterEach(() => {
        vi.unstubAllGlobals();
        document.body.replaceChildren();
    });

    it("gives a basemap added by its key the id the schema requires", async () => {
        registerFormComponents();
        await loadDescriptor();
        open();
        await settle();
        const box = () => parts.panel.querySelector('fieldset[data-key="basemaps"]')!;
        const input = box().querySelector<HTMLInputElement>('input[id$="-add-id"]')!;
        input.value = "fond-recette";
        input.form!.requestSubmit();
        expect(written()["fond-recette"]).toEqual({ id: "fond-recette" });
    });

    it("shows a preset's terms in the author's language when the dictionary has them", () => {
        const labels: Record<string, string> = {
            "studio.basemap.terms": "{licence}",
            "studio.basemap.licence.osm": "politique d'usage des tuiles",
        };
        vi.stubGlobal("GeoLeaf", {
            ...(globalThis as { GeoLeaf?: object }).GeoLeaf,
            I18n: { getLabel: (key: string) => labels[key] ?? key },
        });
        open();
        const terms = () => parts.panel.querySelector("#gl-studio-bm-preset-terms")!.textContent;
        expect(terms()).toBe("politique d'usage des tuiles");
        // Without a translation, the data file's own text.
        delete labels["studio.basemap.licence.osm"];
        open();
        expect(terms()).toContain("tile usage policy");
    });

    it("says a preset's terms in the author's language once it is added, too", async () => {
        const labels: Record<string, string> = {
            "studio.basemap.licence": "Conditions : {licence}",
            "studio.basemap.licence.osm": "politique d'usage des tuiles",
        };
        vi.stubGlobal("GeoLeaf", {
            ...(globalThis as { GeoLeaf?: object }).GeoLeaf,
            I18n: { getLabel: (key: string) => labels[key] ?? key },
        });
        open();
        parts.panel.querySelector<HTMLFormElement>("#gl-studio-bm-preset")!.requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("Conditions : politique d'usage des tuiles");
        expect(parts.panel.textContent).not.toContain("tile usage policy");
    });

    it("adds a preset with its attribution, and shows its terms first", async () => {
        const terms = parts.panel.querySelector("#gl-studio-bm-preset-terms")!.textContent;
        expect(terms).toContain("studio.basemap.terms");
        parts.panel.querySelector<HTMLFormElement>("#gl-studio-bm-preset")!.requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.basemap.added");
        expect(parts.panel.textContent).toContain("studio.basemap.licence");
        expect(written()).toEqual({
            openstreetmap: {
                id: "openstreetmap",
                label: "OpenStreetMap",
                type: "tile",
                url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
                attribution: "© OpenStreetMap contributors",
            },
        });
    });

    it("reads a WMTS service, then writes the layer and grid picked from it", async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response(WMTS)));
        vi.stubGlobal("fetch", fetch);
        const kind = parts.panel.querySelector<HTMLSelectElement>("#gl-studio-bm-kind")!;
        kind.value = "wmts";
        kind.dispatchEvent(new Event("change"));
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-bm-url")!.value =
            "https://example.org/wmts";
        const read = [
            ...parts.panel.querySelectorAll<HTMLButtonElement>("#gl-studio-bm-manual button"),
        ].find((b) => b.textContent === "studio.basemap.read")!;
        read.click();
        await settle();
        expect(parts.panel.textContent).toContain("studio.caps.read");
        expect(parts.panel.querySelector<HTMLSelectElement>("#gl-studio-bm-matrix")!.value).toBe(
            "PM"
        );
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-bm-label")!.value = "Ortho";
        parts.panel.querySelector<HTMLFormElement>("#gl-studio-bm-manual")!.requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.basemap.added");
        expect(fetch).toHaveBeenCalledTimes(1);
        expect(written()).toEqual({
            ortho: {
                id: "ortho",
                label: "Ortho",
                type: "wmts",
                wmts: {
                    getCapabilitiesUrl:
                        "https://example.org/wmts?SERVICE=WMTS&REQUEST=GetCapabilities",
                    layer: "ORTHO",
                    tileMatrixSet: "PM",
                    format: "image/jpeg",
                },
            },
        });
    });

    it("refuses to write layers read from another address", async () => {
        const kind = parts.panel.querySelector<HTMLSelectElement>("#gl-studio-bm-kind")!;
        kind.value = "wms";
        kind.dispatchEvent(new Event("change"));
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-bm-url")!.value =
            "https://example.org/wms";
        parts.panel.querySelector<HTMLFormElement>("#gl-studio-bm-manual")!.requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.basemap.readFirst");
        expect(written()).toEqual({});
    });
});
