/**
 * Tests — the open form can be READ, and reopened on a layer with values found again.
 *
 * A caller that keeps an interrupted entry needs both: what the form holds now (the layer
 * chosen in the header, the values, whether anything was typed), and a way to open the form
 * back on that layer with those values — which must then count as typed, so that closing the
 * form found again still asks before discarding it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { confirmMock } = vi.hoisted(() => ({ confirmMock: vi.fn(async () => true) }));
vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<Record<string, unknown>>()),
    confirmDialog: confirmMock,
}));

const { createResponsiveModal } = await import("../ui/responsive-modal.js");
const { ComponentRegistry } = await import("../registry.js");
const { textComponent } = await import("../types/text.js");
type FieldConfig = import("../contract.js").FieldConfig;
type HeaderSlot = import("../ui/responsive-modal.js").HeaderSlot;

const SCHEMAS: Record<string, FieldConfig[]> = {
    arbres: [{ id: "essence", type: "text", label: "Essence" }],
    bancs: [{ id: "etat", type: "text", label: "État" }],
};

/** A header slot with two layers, the first chosen — as the editor's layer menu. */
function layerSlot(): HeaderSlot {
    const el = document.createElement("div");
    const select = document.createElement("select");
    for (const id of Object.keys(SCHEMAS)) {
        const option = document.createElement("option");
        option.value = id;
        select.appendChild(option);
    }
    el.appendChild(select);
    return {
        el,
        getValue: () => select.value || null,
        setValue: (value) => {
            select.value = value;
        },
    };
}

const newModal = (): ReturnType<typeof createResponsiveModal> =>
    createResponsiveModal({
        confirmCancelOnDirty: true,
        createHeaderSlot: layerSlot,
        getSchemaForLayer: (layerId) => SCHEMAS[layerId] ?? [],
    });

function type(value: string): void {
    const input = document.querySelector<HTMLInputElement>(".gl-form-modal-panel input");
    if (!input) throw new Error("no input in the form");
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
    ComponentRegistry.register(textComponent);
    vi.stubGlobal(
        "matchMedia",
        vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    confirmMock.mockClear();
    document.body.innerHTML = "";
});
afterEach(() => vi.unstubAllGlobals());

describe("getState — what the open form holds", () => {
    it("is null while no form is open", () => {
        expect(newModal().getState()).toBeNull();
    });

    it("🛑 gives the chosen layer, the values and whether something was typed", () => {
        const modal = newModal();
        modal.open({ title: "Création", schema: [], onSave: vi.fn() });
        expect(modal.getState()).toEqual({ layerId: "arbres", values: {}, dirty: false });
        type("chêne");
        expect(modal.getState()).toEqual({
            layerId: "arbres",
            values: { essence: "chêne" },
            dirty: true,
        });
        modal.close(true);
        expect(modal.getState()).toBeNull();
    });

    it("hands out a copy: writing to it does not reach the form", () => {
        const modal = newModal();
        modal.open({ title: "Création", schema: [], onSave: vi.fn() });
        type("chêne");
        const state = modal.getState();
        if (state) state.values["essence"] = "hêtre";
        expect(modal.getState()?.values).toEqual({ essence: "chêne" });
    });
});

describe("open({ restore }) — a form opened back on a layer, with values found again", () => {
    it("🛑 chooses the layer, renders ITS schema and puts the values back", () => {
        const modal = newModal();
        modal.open({
            title: "Création",
            schema: [],
            onSave: vi.fn(),
            restore: { layerId: "bancs", values: { etat: "abîmé" } },
        });
        expect(modal.getState()).toMatchObject({ layerId: "bancs", values: { etat: "abîmé" } });
        expect(document.querySelector<HTMLInputElement>(".gl-form-modal-panel input")?.value).toBe(
            "abîmé"
        );
    });

    it("🛑 counts the values found again as typed: closing the form asks first", async () => {
        const modal = newModal();
        modal.open({
            title: "Création",
            schema: [],
            onSave: vi.fn(),
            restore: { layerId: "bancs", values: { etat: "abîmé" } },
        });
        expect(modal.getState()?.dirty).toBe(true);
        modal.close();
        await Promise.resolve();
        expect(confirmMock).toHaveBeenCalledTimes(1);
    });

    it("leaves a slot's own choice when the layer is not one it offers", () => {
        const modal = newModal();
        modal.open({
            title: "Création",
            schema: [],
            onSave: vi.fn(),
            restore: { layerId: "disparue", values: { etat: "abîmé" } },
        });
        expect(modal.getState()?.layerId).toBe("arbres");
    });
});
