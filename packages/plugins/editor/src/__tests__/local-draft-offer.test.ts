/*!
 * Tests — the entry kept across a reload is OFFERED, never reopened on its own.
 *
 * Accepted, it is resumed and a message says so, naming the fields that were not kept.
 * Declined, it is erased. Dismissed, it waits, and no other entry replaces or erases it. Discarded — unreadable, layer no longer editable, schema changed —
 * it is said without a question.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ModalFormState } from "@geoleaf/field-renderer";

import {
    LOCAL_DRAFT_KEY_PREFIX,
    destroyLocalDraft,
    initLocalDraft,
    loadLocalDraftEngine,
    trackLocalDraft,
} from "../local-draft.js";
import type { LocalDraft } from "../local-draft.js";

const mocks = vi.hoisted(() => ({
    confirm: vi.fn(async (_options: { message: string }): Promise<string | null> => "resume"),
    resumeCapture: vi.fn((): boolean => true),
    resumeDrawnShape: vi.fn((): boolean => true),
    notify: vi.fn(),
}));
vi.mock("@geoleaf/host-runtime", async (importActual) => ({
    ...(await importActual<Record<string, unknown>>()),
    chooseDialog: mocks.confirm,
}));
vi.mock("../local-draft-restore.js", () => ({
    resumeCapture: mocks.resumeCapture,
    resumeDrawnShape: mocks.resumeDrawnShape,
}));
vi.mock("../internal.js", () => ({
    _getLabel: (key: string) => (key === "editor.draft.resumedMissing" ? `${key} {fields}` : key),
    _notify: mocks.notify,
}));

const { offerLocalDraft } = await import("../local-draft-engine.js");

const host = globalThis as { GeoLeaf?: unknown };
const previous = host.GeoLeaf;
const KEY = `${LOCAL_DRAFT_KEY_PREFIX}parc`;
const SCHEMA = [
    { id: "nom", type: "text", label: "Nom" },
    { id: "photo", type: "image", label: "Photo" },
];
/** Puts an entry in the session store, as a page that left would have. */
const kept = (draft: LocalDraft | string): void =>
    sessionStorage.setItem(KEY, typeof draft === "string" ? draft : JSON.stringify(draft));
const stored = (): string | null => sessionStorage.getItem(KEY);

const CAPTURE: LocalDraft = {
    kind: "capture",
    geometryType: "Point",
    geometry: { type: "Point", coordinates: [55.5, -21.1] },
    layerId: "bancs",
    values: { nom: "Banc 7" },
    fingerprint: "nom:text|photo:image",
    dropped: [],
};
const SHAPE: LocalDraft = { ...CAPTURE, kind: "shape" };

const adapter = {} as never;
let formOpen = false;
let form: ModalFormState | null = null;
let layers: unknown[];
const ensureAdapter = vi.fn(async () => adapter);
const deps = { isFormOpen: () => formOpen, ensureAdapter, getSchema: () => SCHEMA };

/** Lets the engine take what was asked of it. */
const microtasks = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
};
/** Opens another entry's form, typed in, as a drawing tool would. */
const trackAnother = async (): Promise<() => void> => {
    form = { layerId: "bancs", values: { nom: "Autre" }, dirty: true };
    const forget = trackLocalDraft(() => SHAPE);
    await microtasks();
    return forget;
};

beforeEach(async () => {
    vi.clearAllMocks();
    sessionStorage.clear();
    formOpen = false;
    form = null;
    layers = [{ id: "bancs", edition: { create: true } }];
    host.GeoLeaf = { Config: { getActiveProfile: () => ({ id: "parc", layers }) } };
    initLocalDraft({
        loadEngine: () => import("../local-draft-engine.js"),
        readForm: () => form,
        getSchema: () => SCHEMA,
    });
    mocks.confirm.mockResolvedValue("resume");
    mocks.resumeCapture.mockReset().mockReturnValue(true);
    mocks.resumeDrawnShape.mockReturnValue(true);
    ensureAdapter.mockResolvedValue(adapter);
    // As in the page: the engine is there before it offers anything.
    await loadLocalDraftEngine();
    kept(CAPTURE);
});

afterEach(() => {
    destroyLocalDraft();
    host.GeoLeaf = previous;
});

describe("offerLocalDraft", () => {
    it("asks nothing when no entry is kept", async () => {
        sessionStorage.clear();
        expect(await offerLocalDraft(deps)).toBe("none");
        expect(mocks.confirm).not.toHaveBeenCalled();
    });

    it("🛑 ASKS before resuming, and resumes a capture once accepted", async () => {
        expect(await offerLocalDraft(deps)).toBe("resumed");
        expect(mocks.confirm).toHaveBeenCalledTimes(1);
        expect(mocks.confirm.mock.calls[0]?.[0]).toMatchObject({
            message: "editor.draft.resume.confirm",
        });
        expect(mocks.resumeCapture).toHaveBeenCalledWith(CAPTURE);
        expect(mocks.notify).toHaveBeenCalledWith("info", "editor.draft.resumed");
        // Kept until its draft ends: a second reload still finds it.
        expect(stored()).not.toBeNull();
    });

    it("🛑 erases the entry when the offer is declined, and resumes nothing", async () => {
        mocks.confirm.mockResolvedValue("decline");
        expect(await offerLocalDraft(deps)).toBe("none");
        expect(stored()).toBeNull();
        expect(mocks.resumeCapture).not.toHaveBeenCalled();
    });

    it("🛑 erases NOTHING when the dialog is dismissed without an answer", async () => {
        mocks.confirm.mockResolvedValue(null);
        expect(await offerLocalDraft(deps)).toBe("waiting");
        expect(stored()).not.toBeNull();
        expect(mocks.resumeCapture).not.toHaveBeenCalled();
    });

    it("gives a kept shape back to the drawing engine, loaded for it", async () => {
        kept(SHAPE);
        expect(await offerLocalDraft(deps)).toBe("resumed");
        expect(ensureAdapter).toHaveBeenCalledTimes(1);
        expect(mocks.resumeDrawnShape).toHaveBeenCalledWith(adapter, SHAPE);
    });

    it("keeps the entry and says so when the drawing engine is not there", async () => {
        kept(SHAPE);
        ensureAdapter.mockResolvedValue(null as never);
        expect(await offerLocalDraft(deps)).toBe("waiting");
        expect(stored()).not.toBeNull();
        expect(mocks.notify).toHaveBeenCalledWith("error", "editor.addform.unavailable");
    });

    it("🛑 names the fields that were not kept", async () => {
        kept({ ...CAPTURE, dropped: ["photo", "inconnu"] });
        await offerLocalDraft(deps);
        expect(mocks.notify).toHaveBeenCalledWith(
            "info",
            "editor.draft.resumedMissing Photo, inconnu"
        );
    });

    it("🛑 announces nothing resumed when the position could not be put back", async () => {
        mocks.resumeCapture.mockReturnValue(false);
        expect(await offerLocalDraft(deps)).toBe("waiting");
        expect(mocks.notify).toHaveBeenCalledTimes(1);
        expect(mocks.notify).toHaveBeenCalledWith("error", "editor.addform.unavailable");
        expect(stored()).not.toBeNull();
    });

    it("🛑 the entry typed after a dismissed offer neither replaces nor erases the kept one", async () => {
        mocks.confirm.mockResolvedValue(null);
        await offerLocalDraft(deps);
        // Another entry, by a drawing tool: the page leaves once, then the entry is saved.
        const before = stored();
        const forget = await trackAnother();
        window.dispatchEvent(new Event("pagehide"));
        expect(stored()).toBe(before);
        expect(sessionStorage.length).toBe(2);
        forget();
        await microtasks();
        expect(stored()).toBe(before);
        expect(sessionStorage.length).toBe(1);
    });

    it("🛑 declining one entry leaves the other, which is offered in its turn", async () => {
        sessionStorage.setItem(`${KEY}#2`, JSON.stringify({ ...CAPTURE, values: { nom: "B" } }));
        mocks.confirm.mockResolvedValueOnce("decline");
        await offerLocalDraft(deps);
        expect(stored()).toBeNull();
        expect(await offerLocalDraft(deps)).toBe("resumed");
        expect(mocks.resumeCapture).toHaveBeenCalledWith(
            expect.objectContaining({ values: { nom: "B" } })
        );
    });

    it("🛑 a resumed entry keeps its place: written again there, and erased at its end", async () => {
        let forget: () => void = () => undefined;
        mocks.resumeCapture.mockImplementation(() => {
            forget = trackLocalDraft(() => CAPTURE);
            return true;
        });
        await offerLocalDraft(deps);
        form = { layerId: "bancs", values: { nom: "Banc 8" }, dirty: true };
        window.dispatchEvent(new Event("pagehide"));
        expect(sessionStorage.length).toBe(1);
        expect(stored()).toContain("Banc 8");
        forget();
        await microtasks();
        expect(sessionStorage.length).toBe(0);
    });

    it("a resumption nobody tracked lends its place to no later entry", async () => {
        await offerLocalDraft(deps);
        const forget = await trackAnother();
        forget();
        await microtasks();
        expect(stored()).not.toBeNull();
    });

    it.each(["unreadable", "layer", "schema"] as const)(
        "says why a discarded entry (%s) is not offered, without a question",
        async (discarded) => {
            if (discarded === "unreadable") kept("{not json");
            if (discarded === "layer") layers = [];
            if (discarded === "schema") kept({ ...CAPTURE, fingerprint: "nom:longtext" });
            expect(await offerLocalDraft(deps)).toBe("none");
            expect(stored()).toBeNull();
            expect(mocks.confirm).not.toHaveBeenCalled();
            expect(mocks.notify).toHaveBeenCalledWith(
                "warn",
                `editor.draft.discarded.${discarded}`
            );
        }
    );

    it("offers nothing over an open form, nor twice at once", async () => {
        formOpen = true;
        expect(await offerLocalDraft(deps)).toBe("none");
        expect(mocks.confirm).not.toHaveBeenCalled();

        formOpen = false;
        let answer: (taken: string) => void = () => undefined;
        mocks.confirm.mockReturnValueOnce(new Promise<string>((resolve) => (answer = resolve)));
        const first = offerLocalDraft(deps);
        expect(await offerLocalDraft(deps)).toBe("waiting");
        answer("resume");
        expect(await first).toBe("resumed");
        expect(mocks.confirm).toHaveBeenCalledTimes(1);
    });
});
