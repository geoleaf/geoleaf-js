/*!
 * Tests — the entry kept across a reload: what is written, when, and what is handed back.
 *
 * A form being filled was lost by a reload, or by a tab the system closed in the background.
 * It is now kept in the session store when the page leaves, one per profile, and judged before
 * it is offered again: an entry whose layer or schema changed is discarded with its reason.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { FieldConfig, ModalFormState } from "@geoleaf/field-renderer";

import { beginDraft } from "../draft-state.js";
import {
    LOCAL_DRAFT_KEY_PREFIX,
    destroyLocalDraft,
    hasLocalDraft,
    initLocalDraft,
    registerLocalDraftForget,
    trackLocalDraft,
    type LocalDraftSource,
} from "../local-draft.js";
// The engine chunk, loaded as a form's opening loads it: it hands its writer to the module above.
import { readLocalDraft, schemaFingerprint } from "../local-draft-store.js";

const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;
const KEY = `${LOCAL_DRAFT_KEY_PREFIX}parc`;

let schema: FieldConfig[];
let layers: unknown[];
let form: ModalFormState | null;

const SOURCE: LocalDraftSource = {
    kind: "capture",
    geometryType: "Point",
    geometry: { type: "Point", coordinates: [55.5, -21.1] },
    accuracy: 8,
};

/** An entry sound in every member, but whose position cannot be put back on a map. */
const NOWHERE = JSON.stringify({
    kind: "capture",
    geometryType: "Point",
    geometry: { type: "Point", coordinates: ["55.5", null] },
    layerId: "bancs",
    values: { nom: "Banc 7" },
    fingerprint: "nom:text|photo:image",
    dropped: [],
});

/** Lets the engine chunk land and take what was asked of it — as a form left open does. */
const settle = async (): Promise<void> => {
    await import("../local-draft-engine.js");
    await Promise.resolve();
    await Promise.resolve();
};
const track = async (): Promise<() => void> => {
    const forget = trackLocalDraft(() => SOURCE);
    await settle();
    return forget;
};
const leave = (): void => {
    window.dispatchEvent(new Event("pagehide"));
};
const stored = (): unknown => JSON.parse(sessionStorage.getItem(KEY) ?? "null");

beforeEach(() => {
    sessionStorage.clear();
    schema = [
        { id: "nom", type: "text", label: "Nom" },
        { id: "photo", type: "image", label: "Photo" },
    ];
    layers = [{ id: "bancs", edition: { create: true } }];
    form = { layerId: "bancs", values: { nom: "Banc 7" }, dirty: true };
    host.GeoLeaf = { Config: { getActiveProfile: () => ({ id: "parc", layers }) } };
    initLocalDraft({
        loadEngine: () => import("../local-draft-engine.js"),
        readForm: () => form,
        getSchema: () => schema,
    });
});

afterEach(async () => {
    destroyLocalDraft();
    await settle();
    vi.unstubAllGlobals();
    host.GeoLeaf = previous;
});

describe("what is kept, and when", () => {
    it("🛑 keeps the open, typed-in form when the page leaves", async () => {
        await track();
        leave();
        expect(stored()).toEqual({
            ...SOURCE,
            layerId: "bancs",
            values: { nom: "Banc 7" },
            fingerprint: "nom:text|photo:image",
            dropped: [],
        });
    });

    it("keeps it when the page goes to the background too", async () => {
        await track();
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
        document.dispatchEvent(new Event("visibilitychange"));
        expect(stored()).not.toBeNull();
    });

    it("keeps nothing for a form nobody typed in, a form without a layer, or no form", async () => {
        await track();
        form = { layerId: "bancs", values: {}, dirty: false };
        leave();
        form = { layerId: "", values: { nom: "x" }, dirty: true };
        leave();
        form = null;
        leave();
        expect(stored()).toBeNull();
    });

    it("keeps nothing while no entry is tracked", async () => {
        leave();
        expect(stored()).toBeNull();
    });

    it("🛑 keeps text, numbers, booleans and lists of those — and names what it left out", async () => {
        await track();
        form = {
            layerId: "bancs",
            dirty: true,
            values: {
                nom: "Banc 7",
                places: 3,
                abime: false,
                tags: ["bois", "neuf"],
                photo: { blob: "…", name: "a.jpg" },
                galerie: [{ url: "x" }],
                vide: null,
            },
        };
        leave();
        expect(stored()).toMatchObject({
            values: { nom: "Banc 7", places: 3, abime: false, tags: ["bois", "neuf"] },
            dropped: ["photo", "galerie"],
        });
    });

    it("🛑 is erased when its draft ends, saved or abandoned", async () => {
        const abandoned = beginDraft(null, vi.fn(), await track());
        leave();
        expect(stored()).not.toBeNull();
        abandoned.abandon();
        await settle();
        expect(stored()).toBeNull();

        const saved = beginDraft(null, vi.fn(), await track());
        leave();
        await saved.saving(Promise.resolve());
        await settle();
        expect(stored()).toBeNull();
        // And nothing is written for an entry that ended.
        leave();
        expect(stored()).toBeNull();
    });

    it("🛑 a chunk that did not come is asked again at the next entry", async () => {
        const loadEngine = vi
            .fn<() => Promise<typeof import("../local-draft-engine.js")>>()
            .mockRejectedValueOnce(new Error("offline"))
            .mockImplementation(() => import("../local-draft-engine.js"));
        vi.resetModules();
        const fresh = await import("../local-draft.js");
        fresh.initLocalDraft({ loadEngine, readForm: () => form, getSchema: () => schema });
        await expect(fresh.loadLocalDraftEngine()).rejects.toThrow("offline");
        await expect(fresh.loadLocalDraftEngine()).resolves.toHaveProperty("offerLocalDraft");
        await fresh.loadLocalDraftEngine();
        expect(loadEngine).toHaveBeenCalledTimes(2);
    });

    it("stays silent when the store refuses the write", async () => {
        await track();
        vi.stubGlobal("sessionStorage", {
            setItem: () => {
                throw new Error("quota");
            },
            getItem: () => null,
            removeItem: () => undefined,
        });
        expect(leave).not.toThrow();
    });
});

describe("what is handed back", () => {
    const keep = async (): Promise<void> => {
        await track();
        leave();
    };

    it("finds nothing when nothing was kept", async () => {
        expect(readLocalDraft()).toBeNull();
    });

    it("hands the entry back while its layer and schema are the same", async () => {
        await keep();
        expect(readLocalDraft()).toMatchObject({
            draft: { kind: "capture", layerId: "bancs", values: { nom: "Banc 7" }, accuracy: 8 },
        });
        expect(stored()).not.toBeNull();
    });

    it("🛑 discards and erases an entry whose schema changed", async () => {
        await keep();
        schema = [{ id: "nom", type: "longtext", label: "Nom" }];
        expect(readLocalDraft()).toEqual({ discarded: "schema" });
        expect(stored()).toBeNull();
    });

    it("🛑 discards and erases an entry whose layer is no longer editable", async () => {
        await keep();
        layers = [{ id: "bancs", edition: { create: false } }];
        expect(readLocalDraft()).toEqual({ discarded: "layer" });
        expect(stored()).toBeNull();
    });

    it.each(["{not json", JSON.stringify({ kind: "other" }), JSON.stringify([1]), NOWHERE])(
        "🛑 discards and erases an unreadable entry (%s)",
        (raw) => {
            sessionStorage.setItem(KEY, raw);
            expect(readLocalDraft()).toEqual({ discarded: "unreadable" });
            expect(sessionStorage.getItem(KEY)).toBeNull();
        }
    );

    it("🛑 judges nothing before the editor is wired: the entry waits", async () => {
        await keep();
        destroyLocalDraft();
        expect(readLocalDraft()).toBeNull();
        expect(stored()).not.toBeNull();
    });

    it("🛑 keeps one entry per profile: another profile finds nothing", async () => {
        await keep();
        host.GeoLeaf = { Config: { getActiveProfile: () => ({ id: "autre", layers }) } };
        expect(readLocalDraft()).toBeNull();
        expect(stored()).not.toBeNull();
    });

    it("keeps nothing, and breaks nothing, while the editor is not wired", async () => {
        destroyLocalDraft();
        const forget = trackLocalDraft(() => SOURCE);
        await settle();
        leave();
        expect(stored()).toBeNull();
        expect(forget).not.toThrow();
    });

    it("says whether an entry is kept, without judging it", async () => {
        expect(hasLocalDraft()).toBe(false);
        sessionStorage.setItem(KEY, "{not json");
        expect(hasLocalDraft()).toBe(true);
    });

    it("🛑 forgets every profile's entry on « forget this device », and nothing else", async () => {
        await keep();
        sessionStorage.setItem(`${LOCAL_DRAFT_KEY_PREFIX}autre`, "{}");
        sessionStorage.setItem("gl-selected-profile", "parc");
        const steps = new Map<string, () => void>();
        host.GeoLeaf = {
            Storage: { registerForgetStep: (id: string, step: () => void) => steps.set(id, step) },
        };
        registerLocalDraftForget();
        steps.get("editor")?.();
        expect(sessionStorage.length).toBe(1);
        expect(sessionStorage.getItem("gl-selected-profile")).toBe("parc");
    });

    it("🛑 a store that refuses is said, never passed over", () => {
        const steps = new Map<string, () => void>();
        host.GeoLeaf = {
            Storage: { registerForgetStep: (id: string, step: () => void) => steps.set(id, step) },
        };
        registerLocalDraftForget();
        vi.stubGlobal(
            "sessionStorage",
            new Proxy(
                {},
                {
                    ownKeys: () => {
                        throw new Error("storage refused");
                    },
                }
            )
        );
        expect(hasLocalDraft()).toBe(false);
        expect(() => steps.get("editor")?.()).toThrow("storage refused");
        vi.unstubAllGlobals();
    });
});

describe("« forget this device » while a form is open", () => {
    it("🛑 the form is not written again when the page leaves", async () => {
        await track();
        leave();
        const steps = new Map<string, () => void>();
        host.GeoLeaf = {
            Config: { getActiveProfile: () => ({ id: "parc", layers }) },
            Storage: { registerForgetStep: (id: string, step: () => void) => steps.set(id, step) },
        };
        registerLocalDraftForget();
        steps.get("editor")?.();
        await settle();
        leave();
        expect(stored()).toBeNull();
    });
});

describe("schemaFingerprint", () => {
    it("follows the order and the types of the fields, not their labels", async () => {
        expect(schemaFingerprint([])).toBe("");
        expect(schemaFingerprint(schema)).toBe("nom:text|photo:image");
        expect(schemaFingerprint([...schema].reverse())).not.toBe(schemaFingerprint(schema));
    });
});
