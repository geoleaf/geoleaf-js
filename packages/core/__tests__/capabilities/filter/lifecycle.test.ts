/**
 * The life of the filter panel: mounted once the application is ready, true to the map after.
 *
 * The store of layers is a double; everything from the control to the pass is the real code. The
 * cases that follow the map were red before it did: the panel was built once, for every map.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FilterConfig } from "../../../src/capabilities/filter/types.js";

interface Layer {
    id: string;
    visible: boolean;
    features: { properties: Record<string, unknown> }[];
}

const h = vi.hoisted(() => ({
    config: { value: {} as unknown },
    layers: [] as unknown[],
    filterFeatures: vi.fn(),
    getMap: vi.fn((): unknown => null),
}));

vi.mock("../../../src/kernel/config/config-primitives.js", () => ({
    Config: { get: () => h.config.value },
}));
vi.mock("../../../src/kernel/geojson/index.js", () => ({
    GeoJSONCore: {
        filterFeatures: h.filterFeatures,
        getAllLayers: () => h.layers,
        getLayerById: (id: string) => (h.layers as Layer[]).find((l) => l.id === id) ?? null,
    },
}));
vi.mock("../../../src/api/geoleaf.core.js", () => ({ Core: { getMap: h.getMap } }));

const { FilterLifecycle } = await import("../../../src/capabilities/filter/lifecycle.ts");
const { buildPublicApi } = await import("../../../src/capabilities/filter/public-api.ts");
const { markAppReady, resetAppReady } = await import("../../../src/kernel/shared/app-ready.ts");

const CONFIG: FilterConfig = {
    enabled: true,
    fields: [
        { id: "searchText", kind: "text", searchFields: ["properties.name"], layers: ["sites"] },
        { id: "kind", kind: "tag", field: "properties.kind", layers: ["sites"] },
        { id: "power", kind: "tag", field: "properties.power", layers: ["plants"] },
    ],
};

const layer = (id: string, visible: boolean, ...rows: Record<string, unknown>[]): Layer => ({
    id,
    visible,
    features: rows.map((properties) => ({ properties })),
});

const fire = (name: string, detail: object = {}) =>
    document.dispatchEvent(new CustomEvent(name, { detail }));
const panel = () => document.getElementById("gl-filter-panel");
const fields = () =>
    [...document.querySelectorAll<HTMLElement>("#gl-filter-panel [data-gl-filter-id]")].map(
        (g) => g.dataset["glFilterId"]
    );
const badge = (value: string) => document.querySelector<HTMLElement>(`[data-tag-value="${value}"]`);
const clear = () => document.querySelector<HTMLElement>("[data-gl-action='filter-clear']")!;
const passes = () => h.filterFeatures.mock.calls.length;

function mount(): void {
    FilterLifecycle.init();
    fire("geoleaf:app:ready");
}

/** Puts another map in place, as the theme engine does: everything hidden, then its own layers. */
function switchTo(...shown: string[]): void {
    fire("geoleaf:theme:applying");
    const all = h.layers as Layer[];
    for (const l of all) l.visible = false;
    fire("geoleaf:layer:toggle");
    vi.advanceTimersByTime(900);
    for (const l of all) l.visible = shown.includes(l.id);
    fire("geoleaf:layer:toggle");
    fire("geoleaf:theme:applied");
}

let reasons: string[] = [];
const onApplied = (e: Event) =>
    void reasons.push((e as CustomEvent<{ reason: string }>).detail.reason);

beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    document.body.innerHTML = "";
    reasons = [];
    h.config.value = CONFIG;
    h.getMap.mockReturnValue(null);
    h.layers = [
        layer("sites", true, { name: "Pont", kind: "nature" }, { name: "Tour", kind: "culture" }),
        layer("plants", false, { power: "wind" }),
    ];
    document.addEventListener("geoleaf:filters:applied", onApplied);
});

afterEach(() => {
    document.removeEventListener("geoleaf:filters:applied", onApplied);
    FilterLifecycle._reset();
    resetAppReady();
    vi.useRealTimers();
});

describe("FilterLifecycle — mounting", () => {
    it("mounts once the application is ready, and once only", () => {
        FilterLifecycle.init();
        FilterLifecycle.init();
        expect(panel()).toBeNull();
        fire("geoleaf:app:ready");
        expect(document.querySelectorAll("#gl-filter-panel")).toHaveLength(1);
    });

    it("is inert without a field, or switched off", () => {
        h.config.value = { enabled: true };
        mount();
        expect(panel()).toBeNull();
        FilterLifecycle._reset();
        h.config.value = { ...CONFIG, enabled: false };
        mount();
        expect(panel()).toBeNull();
    });

    // 🛑 A profile without a default theme dispatched `geoleaf:app:ready` before this module's
    // init() had run, and the panel never mounted. An init after the reveal mounts at once.
    it("an init that runs AFTER the reveal mounts the panel at once", () => {
        markAppReady();
        FilterLifecycle.init();
        expect(panel()).toBeTruthy();
    });

    it("_reset() unmounts the panel and lets everything go", () => {
        mount();
        FilterLifecycle._reset();
        expect(panel()).toBeNull();
        fire("geoleaf:app:ready");
        expect(panel()).toBeNull();
    });
});

describe("FilterLifecycle — the controls apply by themselves", () => {
    it("a choice filters after a quiet moment, with nothing to press", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(299);
        expect(passes()).toBe(0);
        vi.advanceTimersByTime(1);
        expect(passes()).toBe(1);
        expect(reasons).toEqual(["filter"]);
    });

    it("continuous typing applies only when it stops", () => {
        mount();
        const input = panel()!.querySelector("input")!;
        for (let i = 0; i < 30; i++) {
            input.value += "x";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            vi.advanceTimersByTime(100);
        }
        expect(passes()).toBe(0);
        vi.advanceTimersByTime(300);
        expect(passes()).toBe(1);
    });

    it("« clear all » shows only while a filter is active, and clears at once", () => {
        mount();
        expect(clear().hidden).toBe(true);
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        expect(clear().hidden).toBe(false);
        clear().click();
        expect(passes()).toBe(2);
        expect(clear().hidden).toBe(true);
        expect(badge("nature")!.classList.contains("gl-is-selected")).toBe(false);
    });
});

describe("FilterLifecycle — the panel follows the map", () => {
    it("🛑 shows only the fields of the layers displayed", () => {
        mount();
        expect(fields()).toEqual(["searchText", "kind"]);
        switchTo("plants");
        expect(fields()).toEqual(["power"]);
    });

    it("🛑 keeps a choice still useful on the next map, and filters its layers", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        switchTo("sites", "plants");
        expect(badge("nature")!.classList.contains("gl-is-selected")).toBe(true);
        expect(passes()).toBe(2);
        expect(reasons).toEqual(["filter", "data"]);
    });

    it("🛑 drops a choice that means nothing on the next map", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        switchTo("plants");
        expect(buildPublicApi().hasActiveFilters()).toBe(false);
        expect(clear().hidden).toBe(true);
        expect(reasons).toEqual(["filter", "filter"]);
    });

    it("what is only drawn over a layer calls for no pass; a layer added, once it is stored, does", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        const before = passes();
        const add = (layerId: string) =>
            document.dispatchEvent(new CustomEvent("geoleaf:layer:added", { detail: { layerId } }));
        // The markers of a route, drawn again at each pass: heard as a layer, they never let go.
        const redraw = () => add("route-any-endpoints");
        document.addEventListener("geoleaf:filters:applied", redraw);
        redraw();
        vi.advanceTimersByTime(5000);
        document.removeEventListener("geoleaf:filters:applied", redraw);
        expect(passes()).toBe(before);

        // On the map first, in the store a moment later.
        add("late");
        vi.advanceTimersByTime(300);
        expect(passes()).toBe(before);
        (h.layers as Layer[]).push({ ...(h.layers as Layer[])[0]!, id: "late" });
        vi.advanceTimersByTime(1000);
        expect(passes()).toBe(before + 1);
    });

    it("a layer shown or hidden by hand brings or takes its fields", () => {
        mount();
        (h.layers as Layer[])[1]!.visible = true;
        fire("geoleaf:layer:toggle");
        vi.advanceTimersByTime(100);
        expect(fields()).toEqual(["searchText", "kind", "power"]);
    });

    it("leaves the control being used untouched", () => {
        mount();
        const input = panel()!.querySelector("input")!;
        input.focus();
        input.value = "po";
        (h.layers as Layer[])[1]!.visible = true;
        fire("geoleaf:layer:toggle");
        vi.advanceTimersByTime(100);
        expect(panel()!.querySelector("input")).toBe(input);
        expect(input.value).toBe("po");
    });

    it("a map whose application never ends does not freeze the panel", () => {
        mount();
        fire("geoleaf:theme:applying");
        (h.layers as Layer[])[1]!.visible = true;
        vi.advanceTimersByTime(5000);
        expect(fields()).toContain("power");
    });

    it("says so when nothing displayed can be filtered", () => {
        mount();
        switchTo();
        expect(fields()).toEqual([]);
        expect(panel()!.textContent).toContain("Aucun filtre pour les couches affichées");
    });
});

describe("FilterLifecycle — a layer is written under an active filter", () => {
    const write = () => fire("geoleaf:layer:updated", { layerId: "sites" });

    it("judges it again once, after the silence, and says the data asked", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        write();
        write();
        vi.advanceTimersByTime(100);
        expect(reasons).toEqual(["filter", "data"]);
    });

    it("no filter active: nothing to judge", () => {
        mount();
        write();
        vi.advanceTimersByTime(2000);
        expect(passes()).toBe(0);
    });

    // 🛑 A TRAILING WAIT NEVER ENDS UNDER A STREAM: writes closer together than the wait kept
    // the map on the verdict from before the burst for as long as it lasted.
    it("🛑 a burst that never stops is judged WHILE it lasts", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        for (let i = 0; i < 40; i++) {
            write();
            vi.advanceTimersByTime(60);
        }
        expect(reasons.filter((r) => r === "data").length).toBeGreaterThanOrEqual(2);
    });

    it("🛑 a choice no entity bears for now stays: the extent of the layer moved", () => {
        mount();
        badge("nature")!.click();
        vi.advanceTimersByTime(300);
        (h.layers as Layer[])[0]!.features = [{ properties: { name: "Tour", kind: "culture" } }];
        write();
        vi.advanceTimersByTime(100);
        expect(badge("nature")!.classList.contains("gl-is-selected")).toBe(true);
    });
});

describe("FilterLifecycle — a filter restored before its layer", () => {
    const LINK = { fields: [{ id: "power", kind: "tag" as const, values: ["wind"] }] };

    it("🛑 filters at once, and shows in the panel when its field appears", () => {
        mount();
        buildPublicApi().applyFilter(LINK);
        expect(buildPublicApi().getActiveFilter()).toEqual(LINK);
        expect(clear().hidden).toBe(false);
        (h.layers as Layer[])[1]!.visible = true;
        fire("geoleaf:layer:toggle");
        vi.advanceTimersByTime(100);
        expect(badge("wind")!.classList.contains("gl-is-selected")).toBe(true);
        expect(buildPublicApi().getActiveFilter()).toEqual(LINK);
    });

    it("is taken by the map the link asks for next", () => {
        mount();
        buildPublicApi().applyFilter(LINK);
        switchTo("plants");
        expect(badge("wind")!.classList.contains("gl-is-selected")).toBe(true);
    });

    it("is forgotten by a reset", () => {
        mount();
        buildPublicApi().applyFilter(LINK);
        buildPublicApi().reset();
        expect(buildPublicApi().hasActiveFilters()).toBe(false);
    });
});

describe("FilterLifecycle — the area", () => {
    const AREA: FilterConfig = { enabled: true, fields: [{ id: "around", kind: "proximity" }] };
    const map = () => ({
        hasLayer: () => false,
        addGeoJSONLayer: vi.fn(),
        removeLayer: vi.fn(),
        createMarker: vi.fn(),
        removeMarker: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
        getContainer: () => document.body,
    });

    it("🛑 is a field of the panel, titled by the interface when the profile does not", () => {
        h.config.value = AREA;
        h.getMap.mockReturnValue(map());
        mount();
        expect(fields()).toEqual(["around"]);
        expect(panel()!.querySelector("h3")!.textContent).toBe("Proximité");
        expect(panel()!.querySelector(".gl-filter-panel__proximity button")).toBeTruthy();
    });

    it("a restored area is drawn, survives the next pass, and is cleared with the rest", () => {
        const adapter = map();
        h.config.value = AREA;
        h.getMap.mockReturnValue(adapter);
        mount();
        buildPublicApi().applyFilter({
            fields: [
                {
                    id: "around",
                    kind: "proximity",
                    proximity: { center: { lat: 1, lng: 2 }, radiusKm: 5 },
                },
            ],
        });
        expect(adapter.addGeoJSONLayer).toHaveBeenCalledOnce();
        buildPublicApi().applyNow();
        expect(buildPublicApi().hasActiveFilters()).toBe(true);
        clear().click();
        expect(buildPublicApi().hasActiveFilters()).toBe(false);
    });

    it("🛑 closing the pane stops waiting for a click on the map", () => {
        const adapter = map();
        h.config.value = AREA;
        h.getMap.mockReturnValue(adapter);
        mount();
        panel()!.querySelector<HTMLElement>(".gl-filter-panel__proximity button")!.click();
        expect(adapter.on).toHaveBeenCalledWith("click", expect.any(Function));
        fire("geoleaf:panel:closed", { tabId: "filters" });
        expect(adapter.off).toHaveBeenCalledWith("click", expect.any(Function));
    });
});
