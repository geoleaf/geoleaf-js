/**
 * The entity list panel, against a fake adapter: a named region, the focus in its search
 * field, an entry that opens the entity like a click and gets the focus back, a cluster
 * that zooms, Escape that closes and hands the focus to the toolbar button, a count
 * announced once per move — and a list that is not rebuilt when nothing changed.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { GeoLeafRenderedEntity } from "../../../src/contracts/map-adapter.contract.js";

const announce = vi.fn();
vi.mock("../../../src/kernel/shared/index.js", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    announce: (...args: unknown[]) => announce(...args),
}));

const { openFeatureList, closeFeatureList, isFeatureListOpen } =
    await import("../../../src/capabilities/map-access/panel/feature-list.js");
const { setMapAdapter } = await import("../../../src/capabilities/map-access/map-ref.js");

const AT = { lng: 2, lat: 48 };
let entities: GeoLeafRenderedEntity[];
const handlers = new Map<string, () => void>();

function makeAdapter() {
    const container = document.createElement("div");
    document.body.appendChild(container);
    return {
        container,
        getContainer: () => container,
        on: vi.fn((ev: string, h: () => void) => handlers.set(ev, h)),
        off: vi.fn((ev: string) => handlers.delete(ev)),
        queryRenderedEntities: vi.fn(() => entities),
        getClusterExpansionZoom: vi.fn(() => Promise.resolve(14)),
        flyTo: vi.fn(),
        getZoom: () => 10,
        latLngToPoint: () => ({ x: 1, y: 2 }),
    };
}

let adapter: ReturnType<typeof makeAdapter>;
let trigger: HTMLButtonElement;
const openPopup = vi.fn();

beforeEach(() => {
    entities = [
        {
            kind: "feature",
            layerId: "parks",
            featureId: 1,
            properties: { name: "Zoo" },
            lngLat: AT,
        },
        { kind: "cluster", layerId: "parks", clusterId: 5, count: 4, lngLat: AT },
    ];
    adapter = makeAdapter();
    setMapAdapter(adapter as never);
    trigger = document.createElement("button");
    document.body.appendChild(trigger);
    trigger.focus();
    (globalThis as Record<string, unknown>).GeoLeaf = {
        FeatureInfo: { openPopup },
        Layers: {
            getFeatureById: () => ({
                type: "Feature",
                properties: { name: "Zoo" },
                geometry: { type: "Point", coordinates: [2, 48] },
            }),
        },
        GeoJSON: { getLayerConfig: () => ({ label: "Parcs" }) },
    };
});

afterEach(() => {
    closeFeatureList();
    setMapAdapter(null);
    handlers.clear();
    announce.mockClear();
    openPopup.mockClear();
    document.body.replaceChildren();
    delete (globalThis as Record<string, unknown>).GeoLeaf;
});

const region = () => document.querySelector<HTMLElement>("#gl-map-access");
const entry = (label: RegExp) =>
    [...document.querySelectorAll<HTMLButtonElement>(".gl-map-access__entry")].find((b) =>
        label.test(b.textContent ?? "")
    )!;

describe("entity list panel", () => {
    it("opens a region named by its heading, focus in the search field", () => {
        openFeatureList(trigger);
        const r = region()!;
        const title = document.getElementById(r.getAttribute("aria-labelledby")!);
        expect(r.tagName).toBe("SECTION");
        expect(title?.tagName).toBe("H2");
        expect(document.activeElement).toBe(r.querySelector("input[type=search]"));
        expect(trigger.getAttribute("aria-expanded")).toBe("true");
        expect(trigger.getAttribute("aria-controls")).toBe("gl-map-access");
    });

    it("groups the entries under a heading named by the layer label", () => {
        openFeatureList(trigger);
        const group = document.querySelector(".gl-map-access__group")!;
        expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe(
            "Parcs"
        );
        expect(entry(/Zoo/)).toBeTruthy();
    });

    it("🔴 leaves out the entities of a drawing aid: a layer nobody named", () => {
        entities.push({
            kind: "feature",
            layerId: "route-trails-endpoints",
            featureId: null,
            properties: { role: "start" },
            lngLat: AT,
        });
        const G = (globalThis as Record<string, unknown>).GeoLeaf as Record<string, unknown>;
        G.GeoJSON = {
            getLayerConfig: (id: string) => (id === "parks" ? { label: "Parcs" } : null),
        };
        Object.assign(adapter, { getLayerLabel: () => null });

        openFeatureList(trigger);

        const headings = [...document.querySelectorAll(".gl-map-access__group")].map(
            (g) => document.getElementById(g.getAttribute("aria-labelledby")!)?.textContent
        );
        expect(headings).toEqual(["Parcs"]);
        expect(document.querySelectorAll(".gl-map-access__entry")).toHaveLength(2);
    });

    it("activating an entity opens it through FeatureInfo, focus returning to the entry", () => {
        openFeatureList(trigger);
        const btn = entry(/Zoo/);
        btn.click();
        expect(openPopup).toHaveBeenCalledTimes(1);
        const [detail, , options] = openPopup.mock.calls[0]!;
        expect(detail).toMatchObject({ layerId: "parks", featureId: 1, lngLat: AT });
        expect(options).toEqual({ returnFocusTo: btn });
    });

    it("activating a cluster zooms to its expansion zoom", async () => {
        openFeatureList(trigger);
        entry(/4/).click();
        await Promise.resolve();
        await Promise.resolve();
        expect(adapter.flyTo).toHaveBeenCalledWith(AT, 14);
    });

    it("Escape closes the list and gives the focus back to the trigger", () => {
        openFeatureList(trigger);
        region()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(isFeatureListOpen()).toBe(false);
        expect(region()).toBeNull();
        expect(document.activeElement).toBe(trigger);
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(adapter.off).toHaveBeenCalledWith("idle", expect.any(Function));
    });

    it("announces the count once after a move, not on every idle", () => {
        openFeatureList(trigger);
        announce.mockClear();
        handlers.get("idle")!();
        expect(announce).not.toHaveBeenCalled();
        handlers.get("movestart")!();
        handlers.get("idle")!();
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce.mock.calls[0]![1]).toEqual({ key: "map-access:count" });
    });

    it("🛑 follows a move even when the map never goes idle (a source still loading)", () => {
        vi.useFakeTimers();
        try {
            openFeatureList(trigger);
            announce.mockClear();
            entities = [
                {
                    kind: "feature",
                    layerId: "parks",
                    featureId: 2,
                    properties: { name: "Arène" },
                    lngLat: AT,
                },
            ];
            handlers.get("movestart")!();
            handlers.get("moveend")!();
            vi.runAllTimers();
            expect(entry(/Arène/)).toBeTruthy();
            expect(announce).toHaveBeenCalledTimes(1);
            // The idle that may come later says nothing more: one announcement per move.
            handlers.get("idle")?.();
            expect(announce).toHaveBeenCalledTimes(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it("does not rebuild an unchanged list (the entry an open popup returns to survives)", () => {
        openFeatureList(trigger);
        const before = entry(/Zoo/);
        handlers.get("idle")!();
        expect(entry(/Zoo/)).toBe(before);
        expect(before.isConnected).toBe(true);
    });

    it("keeps the focus on the same entry when the list does change", () => {
        openFeatureList(trigger);
        entry(/Zoo/).focus();
        entities = [
            ...entities,
            {
                kind: "feature",
                layerId: "parks",
                featureId: 2,
                properties: { name: "Arène" },
                lngLat: AT,
            },
        ];
        handlers.get("idle")!();
        expect(document.activeElement?.textContent).toBe("Zoo");
    });
    it("🛑 an entity entry that takes the focus hovers its entity; the focus leaving ends it", () => {
        const seen: Array<{ phase: string; featureId: unknown; zIndex: number }> = [];
        const onHover = (e: Event) => seen.push((e as CustomEvent).detail);
        document.addEventListener("geoleaf:feature:hover", onHover);
        try {
            openFeatureList(trigger);
            entry(/Zoo/).focus();
            entry(/4/).focus(); // the cluster: no tooltip, no hover
            expect(seen.map((d) => d.phase)).toEqual(["move", "leave"]);
            expect(seen[0]).toMatchObject({ featureId: 1, point: { x: 1, y: 2 } });
            expect(seen[0]!.zIndex).toBe(Number.MAX_SAFE_INTEGER);
        } finally {
            document.removeEventListener("geoleaf:feature:hover", onHover);
        }
    });
});

describe("an entity whose layer answers no click", () => {
    beforeEach(() => {
        entities = [
            {
                kind: "feature",
                layerId: "parks",
                featureId: 1,
                properties: { name: "Zoo" },
                lngLat: AT,
            },
            {
                kind: "feature",
                layerId: "provinces",
                featureId: 7,
                properties: { name: "Mendoza" },
                lngLat: AT,
            },
        ];
        (globalThis as unknown as { GeoLeaf: { GeoJSON: unknown } }).GeoLeaf.GeoJSON = {
            getLayerConfig: (id: string) =>
                id === "provinces"
                    ? { label: "Provinces", interactiveShape: false }
                    : { label: "Parcs" },
        };
    });

    it("is read in the list, and is not a button", () => {
        openFeatureList(trigger);
        const root = document.getElementById("gl-map-access")!;
        const texts = [...root.querySelectorAll("li")].map((li) => li.textContent);
        expect(texts).toEqual(["Zoo", "Mendoza"]);
        const buttons = [...root.querySelectorAll("li button")].map((b) => b.textContent);
        expect(buttons).toEqual(["Zoo"]);
        const inert = root.querySelector(".gl-map-access__entry--inert")!;
        expect(inert.tagName).toBe("SPAN");
        expect(inert.hasAttribute("tabindex")).toBe(false);
    });

    it("opens nothing when clicked", () => {
        openPopup.mockClear();
        openFeatureList(trigger);
        const root = document.getElementById("gl-map-access")!;
        root.querySelector<HTMLElement>(".gl-map-access__entry--inert")!.click();
        expect(openPopup).not.toHaveBeenCalled();
    });
});
