/**
 * An action button speaks the interface language, and sits beside the others on both surfaces.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildPopupContent } from "../../../src/capabilities/feature-info/render/popup-content.js";
import { buildSidePanelBody } from "../../../src/capabilities/feature-info/render/sidepanel-content.js";
import type {
    RenderContext,
    RenderField,
} from "../../../src/capabilities/feature-info/render/dom.js";
import { initI18n, LANG_STORAGE_KEY, registerDict } from "../../../src/utils/i18n/i18n.js";

const CTX = { layerId: "trails", featureId: null } as unknown as RenderContext;
const action = (actionId: string, over: Record<string, unknown> = {}): RenderField =>
    ({ field: "name", type: "action", actionId, label: actionId, ...over }) as RenderField;
const text: RenderField = { field: "name", type: "text" } as RenderField;

const popup = (fields: RenderField[]) =>
    buildPopupContent(fields, { name: "x" }, CTX, { hasSidepanel: false });
const panel = (fields: RenderField[]) => buildSidePanelBody(fields, { name: "x" }, CTX);
const labels = (root: HTMLElement) =>
    [...root.querySelectorAll("button.gl-poi-popup__action")].map((b) => b.textContent);

beforeEach(() =>
    registerDict("trail", {
        fr: { "trail.start": "Commencer" },
        en: { "trail.start": "Start" },
    })
);
afterEach(() => {
    registerDict("trail", {});
    localStorage.removeItem(LANG_STORAGE_KEY);
    initI18n();
});

describe("`labelKey` — le libellé d'un bouton d'action se traduit", () => {
    const field = action("trail.start", { labelKey: "trail.start", label: "Go" });

    it("suit la langue active, sur les deux surfaces", () => {
        for (const [lang, expected] of [
            ["fr", "Commencer"],
            ["en", "Start"],
        ] as const) {
            localStorage.setItem(LANG_STORAGE_KEY, lang);
            initI18n();
            expect(labels(popup([field]))).toEqual([expected]);
            expect(labels(panel([field]))).toEqual([expected]);
        }
    });

    it("garde `label` quand aucun dictionnaire ne porte la clé, jamais la clé brute", () => {
        expect(labels(panel([{ ...field, labelKey: "absent.key" } as RenderField]))).toEqual([
            "Go",
        ]);
    });

    it("sans `labelKey`, rien ne change", () => {
        expect(labels(panel([action("trail.start")]))).toEqual(["trail.start"]);
    });
});

describe("les boutons du panneau latéral partagent une rangée, comme dans la popup", () => {
    const rows = (root: HTMLElement) =>
        [...root.querySelectorAll(".gl-poi-popup__actions")].map((r) => r.childElementCount);

    it("deux actions à la suite : une rangée", () => {
        const fields = [text, action("a"), action("b")];
        expect(rows(popup(fields))).toEqual([2]);
        expect(rows(panel(fields))).toEqual([2]);
    });

    it("un champ entre les deux les sépare, et garde l'ordre du profil", () => {
        const body = panel([action("a"), text, action("b")]);
        expect(rows(body)).toEqual([1, 1]);
        expect(labels(body)).toEqual(["a", "b"]);
        expect(body.children).toHaveLength(3);
    });

    it("une action que rien ne rend ne laisse pas de rangée vide", () => {
        expect(rows(panel([text, action("")]))).toEqual([]);
    });
});
