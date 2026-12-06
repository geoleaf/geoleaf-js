/**
 * Tests for keyboard-draw.ts and keyboard-move.ts — drawing and moving through the core's
 * keyboard pointer.
 *
 * The pointer is stood in for by a seam whose session callbacks the test calls, as the
 * reticle, typed coordinates or a click would; the drawing engine by an in-memory store. A
 * finished shape is handed to the engine's « finish » as a traced one; a moved vertex or entity
 * as the drag it replaces.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GeoJSONStoreFeatures, GeoJSONStoreGeometries } from "terra-draw";

vi.mock("../internal.js", () => ({ _getLabel: (k: string) => k }));

import {
    drawWithKeyboard,
    drawsWithKeyboard,
    stopKeyboardDraw,
    toEngineCoord,
    type KeyboardPointer,
    type PointerLatLng,
} from "../drawing/keyboard-draw.js";
import type {
    TerraDrawAdapterCallbacks,
    TerraDrawAdapterInstance,
} from "../drawing/terra-draw-adapter.js";
import { closeGeometryPanel, openGeometryPanel } from "../selection/keyboard-move.js";
import { clearSelection, setSelection } from "../selection/selection-state.js";

type SessionOptions = Parameters<KeyboardPointer["startPointSession"]>[0];

/** The seam, with the last session's callbacks and the pending pick kept for the test. */
function fakeAccess() {
    let session: SessionOptions | null = null;
    let pick: (p: PointerLatLng | null) => void = () => {};
    const stop = vi.fn();
    const access = {
        pickPoint: vi.fn(() => new Promise<PointerLatLng | null>((r) => (pick = r))),
        startPointSession: vi.fn((options: SessionOptions) => {
            session = options;
            return Promise.resolve({ stop });
        }),
    };
    return {
        access,
        stop,
        run: (): SessionOptions => {
            if (!session) throw new Error("no session started");
            return session;
        },
        pick: (p: PointerLatLng | null) => pick(p),
    };
}

/** An in-memory drawing engine: what the keyboard runs call of it. */
function fakeAdapter() {
    const store = new Map<string, GeoJSONStoreFeatures>();
    let next = 1;
    const adapter = {
        setMode: vi.fn(),
        getFeature: (id: string) => store.get(id),
        addFeature: vi.fn((f: GeoJSONStoreFeatures) => {
            const id = `td-${next++}`;
            store.set(id, { ...f, id });
            return id;
        }),
        removeFeatures: vi.fn((ids: string[]) => ids.forEach((id) => store.delete(id))),
        updateFeatureGeometry: vi.fn((id: string, geometry: GeoJSONStoreGeometries) => {
            const f = store.get(id);
            if (f) store.set(id, { ...f, geometry });
        }),
    } as unknown as TerraDrawAdapterInstance;
    const callbacks: TerraDrawAdapterCallbacks = {
        onFinish: vi.fn(),
        onChange: vi.fn(),
        onSelect: vi.fn(),
        onDeselect: vi.fn(),
    };
    return { adapter, callbacks, store };
}

const A = { lng: 2.3, lat: 48.85 };
const B = { lng: 2.4, lat: 48.85 };
const C = { lng: 2.4, lat: 48.9 };

async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) await Promise.resolve();
}

afterEach(() => {
    stopKeyboardDraw();
    closeGeometryPanel();
    clearSelection();
    document.body.innerHTML = "";
});

describe("which tools", () => {
    it("draws the four creation tools, not the select tool", () => {
        for (const t of ["point", "line", "polyline", "polygon"] as const) {
            expect(drawsWithKeyboard(t)).toBe(true);
        }
        expect(drawsWithKeyboard("select")).toBe(false);
        expect(drawsWithKeyboard(null)).toBe(false);
    });

    it("rounds a point to what the drawing engine accepts", () => {
        expect(toEngineCoord({ lng: 1.123456789012345, lat: -0.1 })).toEqual([1.123456789, -0.1]);
    });
});

describe("a line", () => {
    it("is drawn as it grows, and enters the creation flow on finish", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        const done = vi.fn();
        const button = document.createElement("button");
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "line", done, button);
        expect(f.access.startPointSession).toHaveBeenCalledWith(
            expect.objectContaining({ prompt: "editor.tool.line.label", returnFocusTo: button })
        );
        f.run().onPoint(A, 0);
        expect(e.store.size).toBe(0);
        f.run().onPoint(B, 1);
        f.run().onPoint(C, 2);
        f.run().onUndo?.(C);
        const [id] = [...e.store.keys()];
        expect(e.store.get(id!)?.geometry).toEqual({
            type: "LineString",
            coordinates: [
                [2.3, 48.85],
                [2.4, 48.85],
            ],
        });
        expect(e.store.get(id!)?.properties).toEqual({ mode: "line" });
        f.run().onFinish?.([A, B]);
        expect(done).toHaveBeenCalledTimes(1);
        expect(e.callbacks.onFinish).toHaveBeenCalledWith(id, "LineString", "draw");
        await settle();
    });

    it("leaves nothing behind when cancelled, nor when finished with one point", () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "polyline", () => {});
        f.run().onPoint(A, 0);
        f.run().onPoint(B, 1);
        f.run().onCancel?.([A, B]);
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "line", () => {});
        f.run().onPoint(A, 0);
        f.run().onFinish?.([A]);
        expect(e.store.size).toBe(0);
        expect(e.callbacks.onFinish).not.toHaveBeenCalled();
    });
});

describe("a polygon", () => {
    it("closes its ring from three points", () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "polygon", () => {});
        [A, B].forEach((p, i) => f.run().onPoint(p, i));
        expect(e.store.size).toBe(0);
        f.run().onPoint(C, 2);
        const [feature] = [...e.store.values()];
        expect(feature?.geometry).toEqual({
            type: "Polygon",
            coordinates: [
                [
                    [2.3, 48.85],
                    [2.4, 48.85],
                    [2.4, 48.9],
                    [2.3, 48.85],
                ],
            ],
        });
        f.run().onFinish?.([A, B, C]);
        expect(e.callbacks.onFinish).toHaveBeenCalledWith(feature?.id, "Polygon", "draw");
    });
});

describe("a point", () => {
    it("is placed where the pointer answers", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "point", () => {});
        f.pick(A);
        await settle();
        const [feature] = [...e.store.values()];
        expect(feature?.geometry).toEqual({ type: "Point", coordinates: [2.3, 48.85] });
        expect(e.callbacks.onFinish).toHaveBeenCalledWith(feature?.id, "Point", "draw");
    });

    it("places nothing when the choice is cancelled", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        const done = vi.fn();
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "point", done);
        f.pick(null);
        await settle();
        expect(e.store.size).toBe(0);
        expect(done).toHaveBeenCalledTimes(1);
    });
});

describe("a run replaced", () => {
    it("removes the shape under way, and gives the tool back once", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        const done = vi.fn();
        drawWithKeyboard(f.access, e.adapter, e.callbacks, "line", done);
        await settle();
        f.run().onPoint(A, 0);
        f.run().onPoint(B, 1);
        stopKeyboardDraw();
        stopKeyboardDraw();
        expect(f.stop).toHaveBeenCalled();
        expect(e.store.size).toBe(0);
        expect(done).toHaveBeenCalledTimes(1);
    });
});

/** Selects a polygon A-B-C in the fake engine, as the picker would. */
function selectTriangle(e: ReturnType<typeof fakeAdapter>): string {
    const ring = [A, B, C, A].map(toEngineCoord);
    const id = e.adapter.addFeature({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [ring] },
        properties: { mode: "polygon" },
    })!;
    setSelection({
        terradrawId: id,
        featureId: "f-1",
        layerId: "parcels",
        originalGeom: { type: "Polygon", coordinates: [ring] },
    });
    return id;
}

/** The panel's buttons, by their text. */
function buttons(): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>(".gl-editor-geometry-panel button")];
}

describe("moving with the keyboard", () => {
    it("lists each vertex once, a polygon's closing point included in the first", () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        selectTriangle(e);
        const onDone = vi.fn();
        expect(openGeometryPanel({ ...f, ...e, onDone })).toBe(true);
        const panel = document.querySelector(".gl-editor-geometry-panel");
        expect(panel?.getAttribute("aria-labelledby")).toBeTruthy();
        expect(buttons().map((b) => b.textContent)).toEqual([
            "editor.keyboard.vertex",
            "editor.keyboard.vertex",
            "editor.keyboard.vertex",
            "editor.keyboard.moveFeature",
            "editor.keyboard.done",
        ]);
        expect(document.activeElement).toBe(buttons()[0]);
    });

    it("moves a vertex as a drag of it, then comes back on that vertex", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        const id = selectTriangle(e);
        openGeometryPanel({ ...f, ...e, onDone: () => {} });
        buttons()[0]!.click();
        expect(document.querySelector(".gl-editor-geometry-panel")).toBeNull();
        f.pick({ lng: 2.35, lat: 48.8 });
        await settle();
        const ring = (e.store.get(id)?.geometry as { coordinates: number[][][] }).coordinates[0];
        expect(ring?.[0]).toEqual([2.35, 48.8]);
        expect(ring?.[3]).toEqual([2.35, 48.8]);
        expect(e.callbacks.onFinish).toHaveBeenCalledWith(id, "Polygon", "dragCoordinate");
        expect(document.activeElement).toBe(buttons()[0]);
    });

    it("moves the whole entity so that its centre lands on the point", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        const id = selectTriangle(e);
        openGeometryPanel({ ...f, ...e, onDone: () => {} });
        buttons()[3]!.click();
        // The bounding box of A-B-C is centred on (2.35, 48.875).
        f.pick({ lng: 2.45, lat: 48.975 });
        await settle();
        const ring = (e.store.get(id)?.geometry as { coordinates: number[][][] }).coordinates[0];
        expect(ring?.[0]).toEqual([2.4, 48.95]);
        expect(e.callbacks.onFinish).toHaveBeenCalledWith(id, "Polygon", "dragFeature");
        expect(document.activeElement).toBe(buttons()[3]);
    });

    it("changes nothing when the choice is cancelled", async () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        selectTriangle(e);
        openGeometryPanel({ ...f, ...e, onDone: () => {} });
        buttons()[1]!.click();
        f.pick(null);
        await settle();
        expect(e.adapter.updateFeatureGeometry).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(buttons()[1]);
    });

    it("ends the selection on « Done », and on Escape", () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        selectTriangle(e);
        const onDone = vi.fn();
        openGeometryPanel({ ...f, ...e, onDone });
        buttons()[4]!.click();
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(document.querySelector(".gl-editor-geometry-panel")).toBeNull();
        openGeometryPanel({ ...f, ...e, onDone });
        document.activeElement?.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        );
        expect(onDone).toHaveBeenCalledTimes(2);
    });

    it("opens nothing without a selection", () => {
        const f = fakeAccess();
        const e = fakeAdapter();
        expect(openGeometryPanel({ ...f, ...e, onDone: () => {} })).toBe(false);
    });
});
