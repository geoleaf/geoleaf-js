/*!
 * @geoleaf-plugins/studio — a layer becomes an image: the raster source and its settings
 * © 2026 Mattieu Pottier — MIT License
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createController, type Controller } from "../app/controller.js";
import {
    addLayer,
    createEmptyDraft,
    createFile,
    declareSource,
    drawOrder,
    layerIds,
    loadDescriptor,
    materialize,
    type Param,
    type ProfileDraft,
    setValue,
    whenHolds,
} from "@geoleaf/profile-kit";
import { type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

const CONFIG = "layers/sites/sites_config.json";
const WMS = `<?xml version="1.0"?>
<WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms">
  <Capability>
    <Request><GetMap><Format>image/png</Format><Format>text/html</Format></GetMap></Request>
    <Layer><Title>Root</Title><Layer><Name>relief</Name><Title>Relief</Title></Layer></Layer>
  </Capability>
</WMS_Capabilities>`;

const autosave: Autosave = {
    schedule: () => undefined,
    flush: () => Promise.resolve(),
    forget: () => Promise.resolve(),
    hold: () => undefined,
    release: () => undefined,
};
const noop = (): void => undefined;
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

let parts: ShellParts;
let controller: Controller;

function open(draft: ProfileDraft, route: readonly string[]): void {
    document.body.replaceChildren();
    parts = buildShell({
        newProfile: noop,
        openProfile: noop,
        undo: noop,
        redo: noop,
    });
    document.body.append(parts.root);
    controller = createController(parts, autosave, createMemoryAssetStore(), draft);
    for (const [depth, id] of route.entries()) {
        const select = parts.tabs.querySelector<HTMLSelectElement>(
            `#gl-studio-tabselect-${depth}`
        )!;
        select.value = id;
        select.dispatchEvent(new Event("change"));
    }
}

function config(): Record<string, unknown> {
    return materialize(controller.draft().files.get(CONFIG)!, () => undefined);
}

const $ = <T extends Element>(selector: string): T => parts.panel.querySelector<T>(selector)!;

/** Chooses the raster family and a kind, and types the address. */
function raster(kind: string, url: string): HTMLFormElement {
    const family = $<HTMLSelectElement>("#gl-studio-src-sites-kind");
    family.value = "raster";
    family.dispatchEvent(new Event("change"));
    const select = $<HTMLSelectElement>("#gl-studio-src-sites-raster-kind");
    select.value = kind;
    select.dispatchEvent(new Event("change"));
    $<HTMLInputElement>("#gl-studio-src-sites-raster-url").value = url;
    return $<HTMLFormElement>("#gl-studio-src-sites");
}

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
});

describe("the Data tab — declaring an image", () => {
    beforeEach(() =>
        open(addLayer("sites").apply(createEmptyDraft("demo")), ["layers", "sites", "data"])
    );

    it("shows the raster fields only for the raster family", () => {
        const box = $<HTMLElement>(".gl-studio-raster");
        expect(box.hidden).toBe(true);
        raster("xyz", "");
        expect(box.hidden).toBe(false);
        expect(
            $<HTMLElement>("#gl-studio-src-sites-url").closest<HTMLElement>(".gl-studio-field")!
                .hidden
        ).toBe(true);
    });

    it("declares XYZ tiles, takes the styles off, and says what went", async () => {
        raster("xyz", "https://tiles.example.org/{z}/{x}/{y}.png").requestSubmit();
        await settle();
        expect(config()).toEqual({
            id: "sites",
            label: "sites",
            // An image, under every feature.
            zIndex: 1,
            data: { raster: { kind: "xyz", url: "https://tiles.example.org/{z}/{x}/{y}.png" } },
        });
        expect(controller.draft().files.has("layers/sites/styles/default.json")).toBe(false);
        expect(parts.panel.textContent).toContain("studio.source.declared");
        expect(parts.panel.textContent).toContain("studio.source.rasterDrops");
        expect($(".gl-studio-source").textContent).toContain("studio.source.kind.raster");
        // A key in the address would stay in clear on a shared screen: the field starts empty.
        expect($<HTMLInputElement>("#gl-studio-src-sites-raster-url").value).toBe("");
    });

    it("refuses an image without a valid extent, then writes its four corners", async () => {
        const form = raster("image", "https://example.org/plan.png");
        form.requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.raster.badExtent");
        expect(controller.hasHistory()).toBe(false);
        for (const [side, value] of [
            ["north", "49"],
            ["south", "48"],
            ["west", "2"],
            ["east", "3"],
        ] as const) {
            $<HTMLInputElement>(`#gl-studio-src-sites-raster-${side}`).value = value;
        }
        $<HTMLFormElement>("#gl-studio-src-sites").requestSubmit();
        await settle();
        expect(config().data).toEqual({
            raster: {
                kind: "image",
                url: "https://example.org/plan.png",
                coordinates: [
                    [2, 49],
                    [3, 49],
                    [3, 48],
                    [2, 48],
                ],
            },
        });
    });

    it("refuses a WMS before its service is read", async () => {
        raster("wms", "https://example.org/wms").requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.basemap.readFirst");
        expect(controller.hasHistory()).toBe(false);
    });

    it.each([
        ["none", "<Layer/>", "studio.caps.read_zero"],
        [
            "several",
            "<Layer><Name>a</Name></Layer><Layer><Name>b</Name></Layer>",
            "studio.caps.read.",
        ],
    ])("words how many layers the service offers: %s", async (_name, offered, key) => {
        const xml = WMS.replace(/<Layer><Name>.*?<\/Layer>/, offered);
        vi.stubGlobal(
            "fetch",
            vi.fn(() => Promise.resolve(new Response(xml)))
        );
        raster("wms", "https://example.org/wms");
        [...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-raster button")]
            .find((b) => b.textContent === "studio.basemap.read")!
            .click();
        await settle();
        expect(`${parts.panel.textContent}.`).toContain(key);
    });

    it("reads a WMS service, then writes the layer and format picked from it", async () => {
        const fetch = vi.fn(() => Promise.resolve(new Response(WMS)));
        vi.stubGlobal("fetch", fetch);
        raster("wms", "https://example.org/wms");
        const read = [
            ...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-raster button"),
        ].find((b) => b.textContent === "studio.basemap.read")!;
        read.click();
        await settle();
        expect(parts.panel.textContent).toContain("studio.caps.read_one");
        // The form reopens on the raster family, its lists to pick from; HTML is no image.
        expect($<HTMLSelectElement>("#gl-studio-src-sites-kind").value).toBe("raster");
        const formats = [...$<HTMLSelectElement>("#gl-studio-src-sites-raster-format").options];
        expect(formats.map((o) => o.value)).toEqual(["image/png"]);
        $<HTMLFormElement>("#gl-studio-src-sites").requestSubmit();
        await settle();
        expect(config().data).toEqual({
            raster: {
                kind: "wms",
                url: "https://example.org/wms",
                layers: "relief",
                format: "image/png",
            },
        });
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("never writes layers read from one address under another", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() => Promise.resolve(new Response(WMS)))
        );
        raster("wms", "https://example.org/wms");
        [...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-raster button")]
            .find((b) => b.textContent === "studio.basemap.read")!
            .click();
        await settle();
        $<HTMLInputElement>("#gl-studio-src-sites-raster-url").value =
            "https://other.example.org/wms";
        $<HTMLFormElement>("#gl-studio-src-sites").requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.basemap.readFirst");
        expect(controller.hasHistory()).toBe(false);
    });

    it("refuses an extent whose sides cross", async () => {
        raster("image", "https://example.org/plan.png");
        for (const [side, value] of [
            ["north", "48"],
            ["south", "49"],
            ["west", "2"],
            ["east", "3"],
        ] as const) {
            $<HTMLInputElement>(`#gl-studio-src-sites-raster-${side}`).value = value;
        }
        $<HTMLFormElement>("#gl-studio-src-sites").requestSubmit();
        await settle();
        expect(parts.panel.textContent).toContain("studio.raster.badExtent");
        expect(controller.hasHistory()).toBe(false);
    });

    it("refuses an address the policy refuses, before reading anything", async () => {
        const fetch = vi.fn();
        vi.stubGlobal("fetch", fetch);
        raster("wms", "http://example.org/wms");
        [...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-raster button")]
            .find((b) => b.textContent === "studio.basemap.read")!
            .click();
        await settle();
        expect(fetch).not.toHaveBeenCalled();
        expect(parts.panel.textContent).toContain("studio.url.scheme");
    });
});

describe("the Config tab of an image layer", () => {
    beforeEach(async () => {
        registerFormComponents();
        await loadDescriptor();
        const wms = { kind: "wms", url: "https://example.org/wms", layers: "relief" };
        const draft = declareSource("sites", { kind: "raster", raster: wms }).apply(
            addLayer("sites").apply(createEmptyDraft("demo"))
        );
        open(draft, ["layers", "sites", "config"]);
        await settle();
    });

    const row = (key: string): HTMLElement | null =>
        parts.panel.querySelector<HTMLElement>(`[data-gl-pointer="${key}"]`);

    it("offers the settings its kind accepts, and none of another kind", () => {
        expect(row("/data/raster/layers")).not.toBeNull();
        expect(row("/data/raster/opacity")).not.toBeNull();
        expect(row("/data/raster/coordinates")).toBeNull();
        expect(row("/data/raster/tileMatrixSet")).toBeNull();
    });

    it("offers no key acting on features", () => {
        expect(row("/attributes/titleField")).toBeNull();
        expect(row("/searchable/fields")).toBeNull();
        expect(row("/zIndex")).not.toBeNull();
    });

    it("shows the kind read-only", () => {
        const kind = row("/data/raster/kind")!;
        const controls = [
            ...kind.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select"),
        ];
        expect(controls.length).toBeGreaterThan(0);
        expect(controls.every((c) => c.disabled)).toBe(true);
    });
});

describe("whenHolds — a key offered under its discriminant", () => {
    const params: Param[] = [
        { key: "data.raster.kind", type: "string", widget: "dropdown", help: "", status: "used" },
        {
            key: "data.raster.offlineBounds.north",
            type: "number",
            widget: "number",
            help: "",
            status: "used",
            when: { kind: ["xyz", "wms"] },
        },
    ];

    it("reads the discriminant at the nearest object that carries it", () => {
        const at = (kind: string) => (pointer: string) =>
            pointer === "/data/raster/kind" ? kind : undefined;
        expect(whenHolds(params[1]!, params, at("wms"))).toBe(true);
        expect(whenHolds(params[1]!, params, at("image"))).toBe(false);
        expect(whenHolds(params[1]!, params, () => undefined)).toBe(false);
        expect(whenHolds(params[0]!, params, () => undefined)).toBe(true);
    });
});

describe("the overview stacks the layers as the map draws them", () => {
    /** roads and relief share a rank; relief is an image, parcels has no rank and no theme. */
    function stacked(): ProfileDraft {
        const empty = createEmptyDraft("demo");
        const themes = createFile("config/core/themes.json", {
            themes: [
                { id: "base", layers: [] },
                { id: "night", layers: [] },
            ],
        });
        let d: ProfileDraft = { ...empty, files: new Map([...empty.files, [themes.path, themes]]) };
        d = addLayer("parcels").apply(d);
        d = addLayer("roads", { themes: ["base"] }).apply(d);
        d = addLayer("relief", { themes: ["base", "night"] }).apply(d);
        d = declareSource("relief", {
            kind: "raster",
            raster: { kind: "xyz", url: "https://tiles.example.org/{z}/{x}/{y}.png" },
        }).apply(d);
        d = setValue("layers/roads/roads_config.json", "/zIndex", 2).apply(d);
        d = setValue("layers/relief/relief_config.json", "/zIndex", 2).apply(d);
        d = setValue("layers/parcels/parcels_config.json", "/zIndex", -1).apply(d);
        return setValue("config/core/themes.json", "/themes/1/layers/0/visible", false).apply(d);
    }

    it("sorts by zIndex, highest first, and by registry order between equals", () => {
        const d = stacked();
        const ranks = drawOrder(d, [...layerIds(d)].reverse());
        expect(ranks.map((r) => [r.id, r.zIndex, r.image])).toEqual([
            ["roads", 2, false],
            ["relief", 2, true],
            ["parcels", -1, false],
        ]);
        expect(ranks[1]!.themes).toEqual([
            { theme: "base", visible: true },
            { theme: "night", visible: false },
        ]);
        expect(ranks[2]!.themes).toEqual([]);
    });

    it("reads a missing zIndex as 0", () => {
        const d = addLayer("sites").apply(createEmptyDraft("demo"));
        expect(drawOrder(d, layerIds(d)).map((r) => r.zIndex)).toEqual([0]);
    });

    it("renders the stack read-only, with the tie and the labels above the image", () => {
        open(stacked(), ["layers"]);
        const labels = [...parts.panel.querySelectorAll(".gl-studio-order__label")];
        expect(labels.map((l) => l.textContent)).toEqual(["roads", "relief", "parcels"]);
        const items = [...parts.panel.querySelectorAll(".gl-studio-order__item")];
        expect(items[1]!.textContent).toContain("studio.layers.image");
        expect(items[1]!.textContent).toContain("studio.layers.hiddenIn");
        expect(items[2]!.textContent).toContain("studio.layers.noTheme");
        expect(parts.panel.querySelector(".gl-studio-notice")!.textContent).toBe(
            "studio.layers.tie"
        );
        expect(parts.panel.textContent).toContain("studio.layers.labelsAbove");
        expect(parts.panel.querySelector("input, select, button")).toBeNull();
    });

    it("says nothing of ties or labels when no rank is shared and no layer is an image", () => {
        open(addLayer("sites").apply(createEmptyDraft("demo")), ["layers"]);
        expect(parts.panel.querySelector(".gl-studio-notice")).toBeNull();
        expect(parts.panel.textContent).not.toContain("studio.layers.labelsAbove");
    });
});
