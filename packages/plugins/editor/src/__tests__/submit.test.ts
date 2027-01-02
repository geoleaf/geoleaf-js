/**
 * Tests for the save/update submission flow — Sprint S10 (EDT.10.4 / EDT.10.6).
 * Covers success (create hosted in its layer + update commit), the toast/error mapping, and
 * the conflict branch (resolves without rethrow, hands off to resolution).
 *
 * 🛑 THE FIRST TEST USED TO PIN THE DEFECT: "create: … no host commit". A created feature
 * never reached its host layer — nothing could find it, move it or delete it until the next
 * load. It is REWRITTEN: a create now hands the saved feature to `addHost`, before the event.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { submitFeature, type SubmitContext } from "../persistence/submit.js";
import { createPersistenceAdapter } from "../persistence/adapter-factory.js";
import { EDITOR_CONFIG_DEFAULTS } from "../config.js";
import {
    PersistenceError,
    type EditorFeature,
    type SavedFeature,
} from "../persistence/adapter-interface.js";

const FEATURE: EditorFeature = {
    id: "f1",
    geometry: { type: "Point", coordinates: [1, 2] },
    properties: { name: "X" },
};
const SAVED: SavedFeature = {
    id: "f1",
    layerId: "L",
    geometry: { type: "Point", coordinates: [9, 9] },
    properties: { name: "X" },
};

let notify: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

function makeCtx(adapter: Partial<SubmitContext["adapter"]>): SubmitContext & {
    commitHost: ReturnType<typeof vi.fn>;
    addHost: ReturnType<typeof vi.fn>;
    dispatchSaved: ReturnType<typeof vi.fn>;
    reloadFeature: ReturnType<typeof vi.fn>;
} {
    return {
        adapter: adapter as SubmitContext["adapter"],
        strategy: "client-wins",
        commitHost: vi.fn<SubmitContext["commitHost"]>(),
        addHost: vi.fn(() => true),
        reloadFeature: vi.fn<SubmitContext["reloadFeature"]>(),
        dispatchSaved: vi.fn<SubmitContext["dispatchSaved"]>(),
    };
}

beforeEach(() => {
    notify = { success: vi.fn(), error: vi.fn() };
    (globalThis as any).GeoLeaf.UI = { notify };
});

describe("submitFeature — success", () => {
    it("🛑 create: hosts the saved feature in its layer, BEFORE feature-saved", async () => {
        const ctx = makeCtx({ save: vi.fn().mockResolvedValue(SAVED) });
        const outcome = await submitFeature(ctx, {
            feature: FEATURE,
            layerId: "L",
            isUpdate: false,
        });
        expect(ctx.adapter.save as any).toHaveBeenCalledWith(FEATURE, "L");
        expect(ctx.addHost).toHaveBeenCalledWith("L", SAVED);
        expect(ctx.commitHost).not.toHaveBeenCalled();
        // A listener of the event already finds the feature where its layer holds it.
        expect(ctx.addHost.mock.invocationCallOrder[0]).toBeLessThan(
            ctx.dispatchSaved.mock.invocationCallOrder[0] as number
        );
        expect(ctx.dispatchSaved).toHaveBeenCalledWith({
            featureId: "f1",
            layerId: "L",
            saved: SAVED,
            isUpdate: false,
        });
        expect(notify.success).toHaveBeenCalledWith("editor.toast.saved");
        expect(outcome).toEqual({ saved: SAVED, hosted: true });
    });

    it("🛑 create: a layer that could not take it is NOT hosted — the drawing stays", async () => {
        const ctx = makeCtx({ save: vi.fn().mockResolvedValue(SAVED) });
        ctx.addHost.mockReturnValue(false);
        const outcome = await submitFeature(ctx, {
            feature: FEATURE,
            layerId: "L",
            isUpdate: false,
        });
        expect(outcome).toEqual({ saved: SAVED, hosted: false });
    });

    it("🛑 create: the layer failing to follow does NOT fail a write that has left", async () => {
        // Rejected, the form would stay open on a creation already written — and its retry
        // would write it twice.
        const ctx = makeCtx({ save: vi.fn().mockResolvedValue(SAVED) });
        ctx.addHost.mockImplementation(() => {
            throw new Error("layer gone");
        });
        const outcome = await submitFeature(ctx, {
            feature: FEATURE,
            layerId: "L",
            isUpdate: false,
        });
        expect(outcome).toEqual({ saved: SAVED, hosted: false });
        expect(notify.error).not.toHaveBeenCalled();
        expect(ctx.dispatchSaved).toHaveBeenCalledTimes(1);
    });

    it("create without `addHost` wired: saved, not hosted — as before", async () => {
        const { addHost: _unwired, ...ctx } = makeCtx({ save: vi.fn().mockResolvedValue(SAVED) });
        const outcome = await submitFeature(ctx, {
            feature: FEATURE,
            layerId: "L",
            isUpdate: false,
        });
        expect(outcome).toEqual({ saved: SAVED, hosted: false });
    });

    it("update: calls update and commits the saved geometry to the host", async () => {
        const ctx = makeCtx({ update: vi.fn().mockResolvedValue(SAVED) });
        await submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: true });
        expect(ctx.adapter.update as any).toHaveBeenCalledWith(FEATURE, "L");
        expect(ctx.commitHost).toHaveBeenCalledWith("L", "f1", SAVED.geometry);
        expect(ctx.dispatchSaved).toHaveBeenCalledWith({
            featureId: "f1",
            layerId: "L",
            saved: SAVED,
            isUpdate: true,
        });
    });
});

describe("submitFeature — error mapping", () => {
    it("rethrows and toasts the server error on a network failure", async () => {
        const ctx = makeCtx({
            save: vi.fn().mockRejectedValue(new PersistenceError("network", "x")),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.server");
    });

    it("maps a timeout to the timeout toast", async () => {
        const ctx = makeCtx({
            save: vi.fn().mockRejectedValue(new PersistenceError("timeout", "x")),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.networkTimeout");
    });

    // 🛑 THE VISIBLE HALF OF THE 501 DEFECT. Fixing the queue without this
    // branch would leave the machine right and the user misled:
    // `editor.error.server` says « Veuillez réessayer » ("please retry"), the
    // one thing that will achieve nothing against a server that does not know the verb.
    it("maps a missing write target to noWriteTarget — nothing was sent, retrying is pointless", async () => {
        const ctx = makeCtx({
            save: vi.fn().mockRejectedValue(new PersistenceError("no-target", "x")),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.noWriteTarget");
    });

    it("maps a refused write address to writeTargetRefused, never to error.server", async () => {
        const ctx = makeCtx({
            save: vi.fn().mockRejectedValue(new PersistenceError("target-refused", "x")),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.writeTargetRefused");
        expect(notify.error).not.toHaveBeenCalledWith("editor.error.server");
    });

    it("maps a store that is not there to storageUnavailable — the profile is not to blame", async () => {
        const ctx = makeCtx({
            save: vi.fn().mockRejectedValue(new PersistenceError("unavailable", "x")),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.storageUnavailable");
    });

    it("maps a 501 capability refusal to operationNotSupported, jamais à error.server", async () => {
        const ctx = makeCtx({
            save: vi
                .fn()
                .mockRejectedValue(new PersistenceError("capability", "x", { status: 501 })),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.operationNotSupported");
        expect(notify.error).not.toHaveBeenCalledWith("editor.error.server");
    });

    it("maps a 403 client error to permissionDenied", async () => {
        const ctx = makeCtx({
            save: vi.fn().mockRejectedValue(new PersistenceError("client", "x", { status: 403 })),
        });
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).rejects.toThrow();
        expect(notify.error).toHaveBeenCalledWith("editor.error.permissionDenied");
    });
});

describe("submitFeature — conflict", () => {
    it("resolves without rethrow and hands off to resolution (client-wins → force update)", async () => {
        const update = vi.fn().mockResolvedValue(SAVED);
        const ctx = makeCtx({
            save: vi
                .fn()
                .mockRejectedValue(
                    new PersistenceError("conflict", "c", { status: 409, serverData: { v: 1 } })
                ),
            update,
        });
        // Does NOT reject — the form modal must close while resolution runs.
        await expect(
            submitFeature(ctx, { feature: FEATURE, layerId: "L", isUpdate: false })
        ).resolves.toBeNull();
        // client-wins force-updates, commits and dispatches on success.
        // The resolution is imported on demand: wait for its end, not for a number of turns.
        await vi.waitFor(() => expect(ctx.dispatchSaved).toHaveBeenCalled(), { timeout: 5000 });
        expect(update).toHaveBeenCalledWith(FEATURE, "L", { force: true });
        expect(ctx.commitHost).toHaveBeenCalledWith("L", "f1", SAVED.geometry);
    });
});

describe("createPersistenceAdapter — factory", () => {
    it("returns an adapter exposing the full interface", () => {
        const a = createPersistenceAdapter(EDITOR_CONFIG_DEFAULTS, {});
        expect(typeof a.save).toBe("function");
        expect(typeof a.update).toBe("function");
        expect(typeof a.delete).toBe("function");
        expect(typeof a.isOnline).toBe("function");
    });

    it("offline mode returns the Storage-queue adapter (isOnline() === false)", () => {
        // S11: offline no longer falls back to REST — it returns the queue adapter.
        const a = createPersistenceAdapter(
            { ...EDITOR_CONFIG_DEFAULTS, persistence: { mode: "offline" } },
            {}
        );
        expect(a.isOnline()).toBe(false);
    });
});
