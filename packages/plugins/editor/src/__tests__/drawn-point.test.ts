/*!
 * Tests — what a drawn point goes through before its form: the entity already there.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TerraDrawAdapterInstance } from "../drawing/terra-draw-adapter.js";

const seen = vi.hoisted(() => ({ ask: vi.fn(), near: vi.fn(), notify: vi.fn() }));
vi.mock("../drawing/placement-mode.js", () => ({
    askAboutNeighbour: seen.ask,
    DEFAULT_SNAP_METERS: 50,
}));
vi.mock("../drawing/poi-snap.js", () => ({ findNearbyFeature: seen.near }));
vi.mock("../internal.js", () => ({ _getLabel: (k: string) => k, _notify: seen.notify }));
vi.mock("../config.js", () => ({ getEditorConfig: () => ({ poiSnapMeters: 30 }) }));

const { settleDrawnPoint } = await import("../drawing/drawn-point.js");

const NEAR = { latlng: { lat: 1, lng: 2 }, layerId: "bancs", id: "b-1", distanceMeters: 4 };

/** Draws a point, with what is near it and what the user answers. */
function draw(near: unknown, answer?: string) {
    seen.near.mockReturnValue(near);
    seen.ask.mockResolvedValue(answer);
    const setMode = vi.fn();
    const adapter = {
        setMode,
        getFeature: () => ({ id: "td-1", geometry: { type: "Point", coordinates: [2.5, 1.5] } }),
    };
    const handlers = { create: vi.fn(), discard: vi.fn(), editExisting: vi.fn(async () => true) };
    settleDrawnPoint(adapter as unknown as TerraDrawAdapterInstance, "td-1", handlers);
    return { ...handlers, setMode };
}

beforeEach(() => vi.clearAllMocks());

describe("settleDrawnPoint", () => {
    it("opens the form at once when nothing is there, within the profile's reach", () => {
        const { create, discard } = draw(null);
        expect(seen.near).toHaveBeenCalledWith({ lat: 1.5, lng: 2.5 }, 30);
        expect(create).toHaveBeenCalledTimes(1);
        expect(seen.ask).not.toHaveBeenCalled();
        expect(discard).not.toHaveBeenCalled();
    });

    it("🛑 asks first when an entity is there, with no shape left armed", async () => {
        const { create, discard, setMode } = draw(NEAR, "create");
        expect(create).not.toHaveBeenCalled();
        expect(setMode).toHaveBeenCalledWith(null);
        await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
        expect(discard).not.toHaveBeenCalled();
    });

    it("« modify the existing one » opens it, and the drawn point goes", async () => {
        const { create, discard, editExisting } = draw(NEAR, "edit");
        await vi.waitFor(() => expect(editExisting).toHaveBeenCalledWith("bancs", "b-1"));
        expect(discard).toHaveBeenCalledTimes(1);
        expect(create).not.toHaveBeenCalled();
        expect(seen.notify).not.toHaveBeenCalled();
    });

    it("says that it could not be opened", async () => {
        seen.near.mockReturnValue(NEAR);
        const { editExisting } = draw(NEAR, "edit");
        editExisting.mockResolvedValue(false);
        await vi.waitFor(() =>
            expect(seen.notify).toHaveBeenCalledWith("error", "editor.placement.editUnavailable")
        );
    });

    it("says that it has no identity", async () => {
        const { id: _id, ...unnamed } = NEAR;
        const { editExisting } = draw(unnamed, "edit");
        await vi.waitFor(() =>
            expect(seen.notify).toHaveBeenCalledWith("error", "editor.error.noFeatureId")
        );
        expect(editExisting).not.toHaveBeenCalled();
    });

    it("given up, the point goes and nothing opens", async () => {
        const { create, discard, editExisting } = draw(NEAR, "abandon");
        await vi.waitFor(() => expect(discard).toHaveBeenCalledTimes(1));
        expect(create).not.toHaveBeenCalled();
        expect(editExisting).not.toHaveBeenCalled();
    });
});
