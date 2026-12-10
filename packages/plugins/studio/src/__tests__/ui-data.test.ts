/*!
 * @geoleaf-plugins/studio — the Data tab: import, source, inspector, outcome
 * © 2026 Mattieu Pottier — MIT License
 */
import { renderDataTab } from "../ui/data-tab.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createController, type Controller } from "../app/controller.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft } from "../domain/draft.js";
import { type AssetStore, type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

const autosave: Autosave = {
    schedule: () => undefined,
    flush: () => Promise.resolve(),
    forget: () => Promise.resolve(),
    hold: () => undefined,
    release: () => undefined,
};
const noop = (): void => undefined;

let parts: ShellParts;
let controller: Controller;
let bytes: AssetStore & { keys: string[] };

function go(route: readonly string[]): void {
    for (const [depth, id] of route.entries()) {
        const select = parts.tabs.querySelector<HTMLSelectElement>(
            `#gl-studio-tabselect-${depth}`
        )!;
        select.value = id;
        select.dispatchEvent(new Event("change"));
    }
}

/** Picks a file in the tab's input, and waits for the import to settle. */
async function pick(name: string, content: string): Promise<void> {
    const input = parts.panel.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File([content], name);
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change"));
    for (let i = 0; i < 50 && parts.panel.querySelector('[aria-busy="true"]'); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 5));
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
}

beforeEach(() => {
    parts = buildShell(document.body, {
        newProfile: noop,
        openProfile: noop,
        undo: noop,
        redo: noop,
        close: noop,
    });
    const memory = createMemoryAssetStore();
    const keys: string[] = [];
    bytes = {
        keys,
        get: (key) => memory.get(key),
        put: (key, blob) => {
            keys.push(key);
            return memory.put(key, blob);
        },
        prune: (keep) => memory.prune(keep),
    };
    controller = createController(
        parts,
        autosave,
        bytes,
        addLayer("sites").apply(createEmptyDraft("demo"))
    );
    go(["layers", "sites", "data"]);
});

afterEach(() => {
    document.body.replaceChildren();
});

const COLLECTION = JSON.stringify({
    type: "FeatureCollection",
    features: [
        {
            type: "Feature",
            geometry: { type: "Point", coordinates: [2, 48] },
            properties: { "<img src=x onerror=alert(1)>": "<b>v</b>" },
        },
    ],
});

describe("the Data tab", () => {
    it("says no source is declared, and offers the native formats without file-import", () => {
        expect(parts.panel.textContent).toContain("studio.data.noSource");
        const input = parts.panel.querySelector<HTMLInputElement>('input[type="file"]')!;
        expect(input.accept).toBe(".geojson,.json,.fgb");
    });

    it("imports a GeoJSON: bytes kept first, the source declared, the inspector shown", async () => {
        await pick("Sites.geojson", COLLECTION);
        expect(bytes.keys).toHaveLength(1);
        expect(bytes.keys[0]).toMatch(/^[0-9a-f]{64}$/);
        expect(parts.panel.querySelector(".gl-studio-source code")?.textContent).toBe(
            "sites.geojson"
        );
        expect(parts.panel.querySelector(".gl-studio-notices")?.textContent).toContain(
            "studio.import.done"
        );
        // A field name and a value from the file are shown as text, never as markup.
        expect(parts.panel.querySelector("img, b")).toBeNull();
        expect(parts.panel.querySelector(".gl-studio-table tbody th")?.textContent).toBe(
            "<img src=x onerror=alert(1)>"
        );
        // One step of the history: undo takes the source and the file back together.
        controller.undo();
        expect(parts.panel.textContent).toContain("studio.data.noSource");
    });

    it("ties a refusal to the input and leaves the layer as it was", async () => {
        await pick("roads.shp", "x");
        const input = parts.panel.querySelector<HTMLInputElement>('input[type="file"]')!;
        expect(input.getAttribute("aria-invalid")).toBe("true");
        const outcome = parts.panel.querySelector(".gl-studio-notices--error")!;
        expect(input.getAttribute("aria-describedby")).toContain(outcome.id);
        expect(outcome.textContent).toContain("studio.import.refused.shapefile");
        expect(bytes.keys).toEqual([]);
        expect(controller.hasHistory()).toBe(false);
    });
});

describe("the source form", () => {
    function fill(kind: string, url: string): HTMLFormElement {
        const form = parts.panel.querySelector<HTMLFormElement>("#gl-studio-src-sites")!;
        const select = form.querySelector<HTMLSelectElement>("#gl-studio-src-sites-kind")!;
        select.value = kind;
        select.dispatchEvent(new Event("change"));
        form.querySelector<HTMLInputElement>("#gl-studio-src-sites-url")!.value = url;
        return form;
    }

    it("refuses a mapping block name that is no identifier, by its message, without throwing", async () => {
        const form = fill("dataUrl", "https://example.org/items.json");
        form.querySelector<HTMLInputElement>("#gl-studio-src-sites-mapping")!.value =
            "nom invalide !";
        form.requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(parts.panel.textContent).toContain("studio.id.invalid");
        expect(controller.hasHistory()).toBe(false);
    });

    it("refuses a javascript: address as typed, tied to the field, and writes nothing", async () => {
        fill("dataUrl", "javascript:alert(1)").requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        const url = parts.panel.querySelector<HTMLInputElement>("#gl-studio-src-sites-url")!;
        expect(url.getAttribute("aria-invalid")).toBe("true");
        expect(url.getAttribute("aria-describedby")).toBe("gl-studio-src-sites-outcome");
        expect(parts.panel.textContent).toContain("studio.url.scheme");
        expect(controller.hasHistory()).toBe(false);
        // What was typed is still there to correct, and so is the kind chosen.
        expect(url.value).toBe("javascript:alert(1)");
        expect(
            parts.panel.querySelector<HTMLSelectElement>("#gl-studio-src-sites-kind")!.value
        ).toBe("dataUrl");
    });

    it("declares a GeoJSON service, warns of its key, then offers the realtime feed", async () => {
        fill("dataUrl", "https://example.org/wfs?apikey=s3cr3t").requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(parts.panel.querySelector(".gl-studio-source code")?.textContent).toBe(
            "https://example.org/wfs?apikey=•••"
        );
        expect(parts.panel.textContent).not.toContain("s3cr3t");
        expect(parts.panel.textContent).toContain("studio.source.declared");
        expect(parts.panel.textContent).toContain("studio.url.apiKey");
        expect(parts.panel.querySelector("#gl-studio-src-sites-rt")).not.toBeNull();
    });

    it("says there is nothing to change when the same source is declared again", async () => {
        fill("dataUrl", "https://example.org/items.json").requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        fill("dataUrl", "https://example.org/items.json").requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        const outcome = parts.panel.querySelector("#gl-studio-src-sites-outcome")!;
        expect(outcome.textContent).toBe("studio.source.unchanged");
    });

    it("says the realtime outcome under the realtime form, not under the source", async () => {
        fill("dataUrl", "https://example.org/items.json").requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        const rt = parts.panel.querySelector<HTMLFormElement>("#gl-studio-src-sites-rt")!;
        rt.querySelector<HTMLInputElement>("#gl-studio-src-sites-rt-url")!.value =
            "https://example.org/feed";
        rt.requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 5));
        const below = parts.panel.querySelector("#gl-studio-src-sites-rt-outcome")!;
        expect(below.textContent).toBe("studio.realtime.set");
        expect(
            parts.panel.querySelector("#gl-studio-src-sites-outcome")!.textContent
        ).not.toContain("studio.realtime");
    });

    it("shows only the fields of the chosen kind", () => {
        fill("ogcApi", "");
        const hidden = (name: string): boolean =>
            parts.panel.querySelector<HTMLElement>(`#gl-studio-src-sites-${name}`)!.closest("div")!
                .hidden;
        expect(hidden("collectionId")).toBe(false);
        expect(hidden("mapping")).toBe(true);
        expect(hidden("layerName")).toBe(true);
    });
});

describe("the icons tab", () => {
    it("refuses a sprite when no core sanitizer can vouch for it", async () => {
        go(["icons"]);
        await pick("sprite.svg", "<svg/>");
        expect(parts.panel.textContent).toContain("studio.import.badSvg");
        expect(bytes.keys).toEqual([]);
    });
});

describe("the source in place", () => {
    it("names a FlatGeobuf file of the profile by its name, as the other files", () => {
        const panel = document.createElement("div");
        renderDataTab(
            panel,
            {
                layerId: "routes",
                config: { plugin: "flatgeobuf", data: { url: "layers/routes/data/routes.fgb" } },
                assets: [],
                canConvert: false,
                report: null,
                busy: false,
                sourceReport: null,
                sourceBusy: false,
                startMisses: null,
            },
            () => undefined,
            () => undefined
        );
        expect(panel.querySelector(".gl-studio-source code")?.textContent).toBe("routes.fgb");
        const badges = panel.querySelectorAll(".gl-studio-badge");
        expect(badges.length).toBe(1);
    });
});

describe("taking the data away", () => {
    it("offers it once there is data, and undo gives it back", async () => {
        const remove = () =>
            [...parts.panel.querySelectorAll("button")].find(
                (b) => b.textContent === "studio.data.remove"
            );
        expect(remove()).toBeUndefined();
        await pick("Sites.geojson", COLLECTION);
        remove()!.click();
        expect(controller.draft().assets.size).toBe(0);
        expect(parts.panel.textContent).toContain("studio.data.noSource");
        controller.undo();
        expect(controller.draft().assets.size).toBe(1);
    });
});

describe("the view the profile's map starts on", () => {
    const ARGENTINA = {
        bounds: [
            [-55, -75],
            [-21, -53],
        ],
    };

    beforeEach(() => {
        document.body.replaceChildren();
        parts = buildShell(document.body, {
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
            close: noop,
        });
        controller = createController(
            parts,
            autosave,
            createMemoryAssetStore(),
            addLayer("sites").apply(createEmptyDraft("demo", ARGENTINA))
        );
        go(["layers", "sites", "data"]);
    });

    it("offers to start on data imported outside it, and writes bounds that show it", async () => {
        expect(parts.panel.textContent).not.toContain("studio.data.startMisses");
        await pick("Sites.geojson", COLLECTION);
        expect(parts.panel.textContent).toContain("studio.data.startMisses");
        const button = [...parts.panel.querySelectorAll("button")].find(
            (b) => b.textContent === "studio.data.startOn"
        )!;
        button.click();
        const profile = controller.draft().files.get("profile.json")!;
        // A single point still gets an area: the core bounds the navigation by it.
        expect(profile.overrides.get("/map/bounds")).toEqual([
            [47.95, 1.95],
            [48.05, 2.05],
        ]);
        expect(parts.panel.textContent).not.toContain("studio.data.startMisses");
    });
});
