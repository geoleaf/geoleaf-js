/** The window that lists the writes waiting for the network. */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { openPendingQueueModal } from "../sub-menu/pending-queue-modal.js";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";

describe("pending-queue-modal", () => {
    beforeEach(() => installMockGeoLeaf());
    afterEach(() => {
        document.querySelectorAll(".gl-form-modal-overlay").forEach((n) => n.remove());
        uninstallMockGeoLeaf();
    });

    it("names the layer by its LABEL, not its identifier", () => {
        // « sites_rosario » is an identifier; the user knows the layer by its name.
        (globalThis as any).GeoLeaf.Config = {
            ...((globalThis as any).GeoLeaf.Config ?? {}),
            getActiveProfile: () => ({
                layers: [{ id: "sites_rosario", label: "Sites de Rosario" }],
            }),
        };
        openPendingQueueModal(
            [{ id: "1", kind: "create", layerId: "sites_rosario", localId: "a" }],
            {
                onRetry: vi.fn(),
            }
        );
        expect(document.querySelector(".gl-editor-queue-detail__layer")?.textContent).toBe(
            "Sites de Rosario"
        );
    });

    it("offers « retry now » only when something it can replay is listed", () => {
        // Beside a set-aside group alone, it stood next to « retry all » and did nothing for it.
        openPendingQueueModal(
            [{ id: "1", kind: "create", layerId: "L", localId: "a", state: "quarantined" }],
            { onRetry: vi.fn() }
        );
        const labels = [...document.querySelectorAll(".gl-form-modal__footer button")].map(
            (b) => b.textContent
        );
        expect(labels).toHaveLength(1);
    });

    it("lists each pending operation", () => {
        openPendingQueueModal(
            [
                { id: "1", kind: "create", layerId: "layerA", localId: "a" },
                { id: "2", kind: "delete", layerId: "layerB", localId: "b" },
            ],
            { onRetry: vi.fn() }
        );
        const rows = document.querySelectorAll(".gl-editor-queue-detail__row");
        expect(rows.length).toBe(2);
    });

    // 🛑 THIS TEST DID NOT EXIST, AND ITS ABSENCE IS WHAT LET THE DEFECT
    // THROUGH. The test above only asserted a ROW COUNT: it came out green
    // whatever label was rendered, so it stayed green when `_kindLabel`
    // stopped recognising the vocabulary. Its fixtures moreover carried
    // `type:` where the entry carries `kind:`, and `src/__tests__` is excluded
    // from the typecheck (`tsconfig.json`) — nothing could say so.
    //
    // So we assert the LABEL, not the count: what the modal exists to render.
    it("traduit le vocabulaire du contrat, et ne laisse jamais fuiter le kind brut", () => {
        openPendingQueueModal(
            [
                { id: "1", kind: "create", layerId: "L", localId: "a" },
                { id: "2", kind: "update", layerId: "L", localId: "b" },
                { id: "3", kind: "delete", layerId: "L", localId: "c" },
            ],
            { onRetry: vi.fn() }
        );
        const labels = Array.from(
            document.querySelectorAll(".gl-editor-queue-detail__kind"),
            (n) => n.textContent
        );
        // The `return kind` fallback returns the string as-is: if the dispatch
        // falls into it, the machine vocabulary shows to the user, in every language.
        expect(labels).not.toContain("create");
        expect(labels).not.toContain("update");
        expect(labels).not.toContain("delete");
        expect(new Set(labels).size).toBe(3);
    });

    it("🛑 says a refusal of the server while the entry still waits", () => {
        const base = { kind: "create", layerId: "L", state: "failed" };
        openPendingQueueModal(
            [
                { ...base, id: "1", localId: "a", quarantineStatus: 422 },
                { ...base, id: "2", localId: "b", quarantineStatus: null },
            ],
            { onRetry: vi.fn() }
        );
        const [refused, away] = [
            ...document.querySelectorAll(".gl-editor-queue-detail__state"),
        ].map((n) => n.textContent);
        expect(refused).toBe(`${away} — editor.sync.detail.reason.rejectedByServer`);
    });

    it("🛑 dresses its buttons like the other dialogs: the bare ones were 20 px high", () => {
        openPendingQueueModal(
            [
                { id: "1", kind: "create", layerId: "L", localId: "a" },
                {
                    id: "2",
                    kind: "create",
                    layerId: "L",
                    localId: "b",
                    state: "quarantined",
                    quarantine: "rejectedByServer",
                },
            ],
            { onRetry: vi.fn(), onDiscard: vi.fn(), requeueable: [] }
        );
        document
            .querySelector<HTMLButtonElement>(".gl-editor-queue-detail__discard")
            ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        const buttons = [...document.querySelectorAll(".gl-editor-queue-detail button")];
        expect(buttons).toHaveLength(4);
        for (const button of buttons) {
            expect(button.className).toMatch(/gl-form-modal__btn-(cancel|save|delete)/);
        }
    });

    it("retry button invokes onRetry and closes the modal", () => {
        const onRetry = vi.fn();
        openPendingQueueModal([{ id: "1", kind: "create", layerId: "L", localId: "a" }], {
            onRetry,
        });
        const buttons = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                // PLUGINS S10: these modal-footer buttons moved from the editor's
                // round-icon base `gl-editor-action-btn` to field-renderer's modal
                // base `gl-form-modal__btn` (the two collided; see chantier C).
                ".gl-editor-queue-detail .gl-form-modal__btn"
            )
        );
        // [close, retry]
        buttons[buttons.length - 1].click();
        expect(onRetry).toHaveBeenCalledOnce();
        expect(document.querySelector(".gl-form-modal-overlay")).toBeNull();
    });

    it("shows an empty message when there is nothing pending", () => {
        openPendingQueueModal([], { onRetry: vi.fn() });
        expect(document.querySelector(".gl-form-modal__delete-body")).not.toBeNull();
        expect(document.querySelectorAll(".gl-editor-queue-detail__row").length).toBe(0);
    });
});
