/*!
 * @geoleaf-plugins/studio — the assistants of a style tab
 * © 2026 Mattieu Pottier — MIT License
 */
import type { FieldSummary } from "../domain/inspect.js";
import { renderStyleAssist } from "../ui/style-assist.js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { clearPreviews } from "../adapters/preview.js";
import { createController } from "../app/controller.js";
import type { DataAsset } from "../domain/assets.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import { summarize } from "../domain/inspect.js";
import type { JsonObject } from "../domain/json.js";
import { materialize } from "../domain/materialize.js";
import { loadDescriptor } from "../services/descriptor.js";
import { type AssetStore, createMemoryAssetStore } from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

beforeAll(() => registerFormComponents());
afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
});

const STYLE = "layers/sites/styles/default.json";
const KEY = "a".repeat(64);
const COLLECTION: JsonObject = {
    type: "FeatureCollection",
    features: [1, 5, 10].map((rate, i) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [i, i] },
        properties: { kind: i % 2 ? "b" : "a", rate },
    })),
};

/** A layer `sites` with its default style, and — when `data` — an imported, inspected file. */
function draftWith(style: JsonObject, data: boolean): ProfileDraft {
    const base = addLayer("sites").apply(createEmptyDraft("demo"));
    const file = createFile(STYLE, style);
    const asset: DataAsset = {
        path: "layers/sites/data/sites.geojson",
        key: KEY,
        size: 100,
        mediaType: "application/geo+json",
        summary: summarize(COLLECTION),
    };
    return {
        ...base,
        files: new Map([...base.files, [STYLE, file]]),
        assets: data ? new Map([[asset.path, asset]]) : base.assets,
    };
}

async function styleTab(draft: ProfileDraft, store: AssetStore = createMemoryAssetStore()) {
    const saved: ProfileDraft[] = [];
    const noop = (): void => undefined;
    const parts = buildShell(document.body, {
        newProfile: noop,
        openProfile: noop,
        undo: noop,
        redo: noop,
        close: noop,
    });
    const autosave = {
        schedule: (d: ProfileDraft) => void saved.push(d),
        flush: () => Promise.resolve(),
        forget: () => Promise.resolve(),
        hold: () => undefined,
        release: () => undefined,
    };
    createController(parts, autosave, store, draft);
    for (const label of ["layers", "sites", "studio.tab.layerStyles", "default.json"]) {
        [...parts.tabs.querySelectorAll<HTMLElement>('[role="tab"]')]
            .find((t) => t.textContent === label || t.getAttribute("aria-label") === label)!
            .click();
    }
    await loadDescriptor();
    await Promise.resolve();
    const style = () => materialize(saved.at(-1)!.files.get(STYLE)!, () => undefined);
    const press = (label: string) =>
        [...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-assist button")].find(
            (b) => b.textContent === label
        )!;
    return { parts, style, press, saved };
}

describe("the categorized assistant", () => {
    it("writes one rule per inspected value, and the rules form then shows them", async () => {
        const { parts, style, press } = await styleTab(draftWith({ id: "default" }, true));
        const field = parts.panel.querySelector<HTMLSelectElement>('select[id$="-cat-field"]')!;
        expect([...field.options].map((o) => o.value)).toEqual(["kind", "rate"]);
        field.value = "kind";
        press("studio.assist.categorize").click();
        const rules = style()["styleRules"] as JsonObject[];
        expect(rules.map((r) => (r["when"] as JsonObject)["value"])).toEqual(["a", "b"]);
        expect(parts.panel.querySelector('[data-key="styleRules"]')).not.toBeNull();
    });

    it("offers first a field the palette can tell apart, not an identifier", () => {
        const field = (name: string, distinct: number): FieldSummary => ({
            name,
            type: "string",
            present: 24,
            values: Array.from({ length: Math.min(distinct, 5) }, (_, i) => `${name}${i}`),
            distinct,
            distinctCapped: false,
        });
        const section = renderStyleAssist(
            {
                path: STYLE,
                fields: [field("id", 24), field("kind", 3)],
                graduated: false,
                classification: true,
                report: null,
                busy: false,
            },
            { categorize: () => undefined, graduate: () => undefined, freeze: () => undefined }
        );
        const pick = section.querySelector<HTMLSelectElement>('select[id$="-cat-field"]')!;
        expect(pick.value).toBe("kind");
    });

    it("says why it has nothing to offer when the layer has no imported data", async () => {
        const { parts } = await styleTab(draftWith({ id: "default" }, false));
        expect(parts.panel.textContent).toContain("studio.assist.noSummary");
        expect(parts.panel.querySelector('input[id$="-grad-field"]')).not.toBeNull();
    });
});

describe("the graduated assistant", () => {
    it("writes a classes block, says the capability is missing here, and cannot freeze", async () => {
        const { parts, style, press } = await styleTab(draftWith({ id: "default" }, true));
        expect(parts.panel.textContent).toContain("studio.assist.joinMissing");
        const field = parts.panel.querySelector<HTMLSelectElement>('select[id$="-grad-field"]')!;
        expect([...field.options].map((o) => o.value)).toEqual(["rate"]);
        press("studio.assist.graduate").click();
        expect(style()["classes"]).toEqual({
            field: "rate",
            method: "quantile",
            count: 5,
            colors: ["#fee5d9", "#a50f15"],
        });
        expect(press("studio.assist.freeze").disabled).toBe(true);
        expect(parts.panel.textContent).toContain("studio.assist.freeze.noJoin");
    });

    it("says what is missing, under the assistant, when the field or the count is empty", async () => {
        const { parts, press, saved } = await styleTab(draftWith({ id: "default" }, false));
        press("studio.assist.graduate").click();
        expect(parts.panel.textContent).toContain("studio.assist.fieldMissing");
        parts.panel.querySelector<HTMLInputElement>('input[id$="-grad-field"]')!.value = "rate";
        parts.panel.querySelector<HTMLInputElement>('input[id$="-grad-count"]')!.value = "";
        press("studio.assist.graduate").click();
        expect(parts.panel.textContent).toContain("studio.assist.countMissing");
        // Nothing was written: no command ran.
        expect(saved).toHaveLength(0);
    });

    it("freezes the block into the rules the core's bounds give, the block switched off", async () => {
        const classify = vi.fn(() => Promise.resolve({ breaks: [1, 5, 10], merged: false }));
        vi.stubGlobal("GeoLeaf", { Join: { classify } });
        const store = createMemoryAssetStore();
        await store.put(KEY, new Blob([JSON.stringify(COLLECTION)]));
        const classes = {
            field: "rate",
            method: "jenks",
            count: 2,
            colors: ["#ffffff", "#000000"],
        };
        const { parts, style, press } = await styleTab(
            draftWith({ id: "default", classes }, true),
            store
        );
        expect(parts.panel.textContent).toContain("studio.assist.joinHere");
        press("studio.assist.freeze").click();
        await vi.waitFor(() => expect(style()["styleRules"]).toBeDefined());
        expect(classify).toHaveBeenCalledWith([1, 5, 10], { method: "jenks", count: 2 });
        const rules = style()["styleRules"] as JsonObject[];
        expect(rules.map((r) => r["when"])).toEqual([
            { field: "rate", operator: "==", value: null },
            { field: "rate", operator: "between", value: [1, 5] },
            { field: "rate", operator: "between", value: [5, 10] },
        ]);
        expect(style()["classes"]).toBeUndefined();
    });

    it("says so and writes nothing when the imported bytes are gone", async () => {
        vi.stubGlobal("GeoLeaf", { Join: { classify: () => Promise.resolve(null) } });
        const classes = { field: "rate", method: "equal", count: 3, colors: ["#ffffff"] };
        const { parts, press } = await styleTab(draftWith({ id: "default", classes }, true));
        press("studio.assist.freeze").click();
        await vi.waitFor(() =>
            expect(parts.panel.textContent).toContain("studio.assist.freeze.noData")
        );
        expect(parts.panel.querySelector(".gl-studio-notices--error")).not.toBeNull();
    });
});

describe("the preview on the host map", () => {
    function fakeHost(join?: unknown) {
        const layers = new Map<string, unknown>();
        const styles: Array<[string, Record<string, unknown>]> = [];
        const fitBounds = vi.fn();
        vi.stubGlobal("GeoLeaf", {
            ...(join ? { Join: join } : {}),
            Core: { getMap: () => ({ fitBounds }) },
            Layers: {
                create: (def: { id: string }) => {
                    layers.set(def.id, def);
                    return Promise.resolve({ id: def.id });
                },
                hasLayer: (id: string) => layers.has(id),
            },
            GeoJSON: {
                setLayerStyle: (id: string, style: Record<string, unknown>) => {
                    styles.push([id, style]);
                    return layers.has(id);
                },
                removeLayer: (id: string) => void layers.delete(id),
            },
        });
        return { layers, styles, fitBounds };
    }
    async function withBytes() {
        const store = createMemoryAssetStore();
        await store.put(KEY, new Blob([JSON.stringify(COLLECTION)]));
        return store;
    }
    const button = (parts: ShellParts, label: string) =>
        [...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-preview button")].find(
            (b) => b.textContent === label
        )!;

    afterEach(() => clearPreviews());

    it("draws the imported data in the style, follows each change, and goes when asked", async () => {
        const { layers, styles, fitBounds } = fakeHost();
        const style = { id: "default", style: { fillColor: "#123456" } };
        const { parts, press } = await styleTab(draftWith(style, true), await withBytes());
        button(parts, "studio.preview.show").click();
        await vi.waitFor(() => expect(layers.has("studio-preview-sites")).toBe(true));
        expect((layers.get("studio-preview-sites") as { inlineData: unknown }).inlineData).toEqual(
            COLLECTION
        );
        expect(styles.at(-1)).toEqual(["studio-preview-sites", { fillColor: "#123456" }]);
        // The data is framed: it may lie outside the view the host shows.
        await vi.waitFor(() =>
            expect(fitBounds.mock.calls[0]?.[0]).toEqual({ north: 2, south: 0, east: 2, west: 0 })
        );
        await vi.waitFor(() =>
            expect(button(parts, "studio.preview.hide").getAttribute("aria-pressed")).toBe("true")
        );
        expect(parts.panel.textContent).toContain("studio.preview.live");

        press("studio.assist.categorize").click();
        await vi.waitFor(() => expect(styles.at(-1)![1]["styleRules"]).toHaveLength(2));

        button(parts, "studio.preview.hide").click();
        await vi.waitFor(() => expect(layers.has("studio-preview-sites")).toBe(false));
    });

    it("draws a graduated style with the rules the core's classes give", async () => {
        const classify = vi.fn(() => Promise.resolve({ breaks: [1, 5, 10], merged: false }));
        const { styles } = fakeHost({ classify });
        const classes = {
            field: "rate",
            method: "equal",
            count: 2,
            colors: ["#ffffff", "#000000"],
        };
        const { parts } = await styleTab(
            draftWith({ id: "default", classes }, true),
            await withBytes()
        );
        button(parts, "studio.preview.show").click();
        await vi.waitFor(() => expect(styles).toHaveLength(1));
        const rules = styles[0]![1]["styleRules"] as Array<{ when: unknown }>;
        expect(rules.map((r) => r.when)).toEqual([
            { field: "rate", operator: "==", value: null },
            { field: "rate", operator: "between", value: [1, 5] },
            { field: "rate", operator: "between", value: [5, 10] },
        ]);
    });

    it("says why there is nothing to draw without imported data", async () => {
        const { layers } = fakeHost();
        const { parts } = await styleTab(draftWith({ id: "default" }, false));
        button(parts, "studio.preview.show").click();
        await vi.waitFor(() => expect(parts.panel.textContent).toContain("studio.preview.noData"));
        expect(layers.size).toBe(0);
    });
});
