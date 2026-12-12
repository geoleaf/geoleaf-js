/*!
 * @geoleaf-plugins/studio — importing a QGIS style into a layer
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

import { createController } from "../app/controller.js";
import { createQmlActions, layerQmlFiles, qmlRoute } from "../app/qml-actions.js";
import { addLayer } from "../domain/commands/structure.js";
import { importStyle } from "../domain/commands/style-set.js";
import { createEmptyDraft, type ProfileDraft } from "../domain/draft.js";
import type { JsonObject } from "../domain/json.js";
import { materialize } from "../domain/materialize.js";
import type { DroppedFile, Notice } from "../services/import.js";
import { type AssetStore, createMemoryAssetStore } from "../services/persistence.js";
import { importQml, styleIdFor } from "../services/qml-import.js";
import { loadValidators } from "../services/validate.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell } from "../ui/shell.js";

beforeAll(() => registerFormComponents());

const parse = (text: string): Document => new DOMParser().parseFromString(text, "application/xml");

const QML = `<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>
<qgis version="3.40"><renderer-v2 type="singleSymbol"><symbols>
<symbol name="0" type="marker" alpha="1"><layer class="SimpleMarker" enabled="1"><Option type="Map">
<Option type="QString" value="255,0,0,255" name="color"/><Option type="QString" value="diamond" name="name"/>
<Option type="QString" value="2" name="size"/><Option type="QString" value="MM" name="size_unit"/>
</Option></layer></symbol></symbols></renderer-v2></qgis>`;

function dropped(name: string, text: string, size?: number) {
    const bytes = new TextEncoder().encode(text);
    const read = vi.fn(() => Promise.resolve(bytes.slice().buffer));
    const file: DroppedFile = { name, size: size ?? bytes.byteLength, read };
    return { file, read };
}

describe("importQml", () => {
    it("converts, checks against the style schema, and returns the losses as notices", async () => {
        const result = await importQml(dropped("x.qml", QML).file, parse, await loadValidators());
        expect(result).toMatchObject({
            ok: true,
            content: { style: { fillColor: "#ff0000", radius: 3.78 } },
            notices: [{ key: "studio.qml.lost.markerShape", params: { detail: "diamond" } }],
        });
    });

    it("refuses what is not UTF-8, what the schema refuses, and what is not QGIS", async () => {
        const latin = {
            name: "x.qml",
            size: 2,
            read: () => Promise.resolve(new Uint8Array([0xff, 0xfe]).buffer),
        };
        expect(await importQml(latin, parse, {})).toEqual({
            ok: false,
            reason: { key: "studio.qml.badText" },
        });
        const never = Object.assign(() => false, { errors: [] });
        expect(await importQml(dropped("x.qml", QML).file, parse, { style: never })).toEqual({
            ok: false,
            reason: { key: "studio.qml.invalid" },
        });
        expect(await importQml(dropped("x.qml", "<svg/>").file, parse, {})).toEqual({
            ok: false,
            reason: { key: "studio.qml.notQgis" },
        });
    });

    it("lets a failed read reject, for the caller to report", async () => {
        const broken = { name: "x.qml", size: 1, read: () => Promise.reject(new Error("gone")) };
        await expect(importQml(broken, parse, {})).rejects.toThrow("gone");
    });
});

describe("styleIdFor", () => {
    it("derives an identifier from the file name, and the next free one when it is taken", () => {
        expect(styleIdFor("Par_Population.qml", () => true)).toBe("par_population");
        expect(styleIdFor("Défaut.QML", () => true)).toBe("d_faut");
        expect(styleIdFor("defaut.qml", (id) => id !== "defaut")).toBe("defaut_qgis");
        const taken = new Set(["a", "a_qgis", "a_qgis_2"]);
        expect(styleIdFor("a.qml", (id) => !taken.has(id))).toBe("a_qgis_3");
        expect(styleIdFor("é.qml", () => true)).toBe("qgis");
        expect(styleIdFor("a.qml", () => false)).toBeNull();
    });
});

describe("importStyle", () => {
    it("writes the content under the given id, declares it, and does not lead away", () => {
        const draft = addLayer("sites", { label: "Sites", themes: [] }).apply(
            createEmptyDraft("demo")
        );
        const command = importStyle("sites", "imported", "imported", {
            id: "other",
            style: { radius: 2 },
        });
        expect(command.target).toBeUndefined();
        const next = command.apply(draft);
        const file = next.files.get("layers/sites/styles/imported.json");
        expect(file && materialize(file, () => undefined)).toEqual({
            id: "imported",
            style: { radius: 2 },
        });
        expect(command.apply(next)).toBe(next);
    });
});

/** A draft with a layer, and a `.qml` kept beside its styles, its bytes in the store. */
async function draftWithQml(store: AssetStore, text = QML): Promise<ProfileDraft> {
    const draft = addLayer("sites", { label: "Sites", themes: [] }).apply(createEmptyDraft("demo"));
    const path = "layers/sites/styles/default.qml";
    await store.put("k1", new Blob([text]));
    const asset = { path, key: "k1", size: text.length, mediaType: "application/xml" };
    return { ...draft, assets: new Map([[path, asset]]) };
}

async function stylesTab(draft: ProfileDraft, store: AssetStore) {
    const noop = (): void => undefined;
    const parts = buildShell(document.body, {
        newProfile: noop,
        openProfile: noop,
        undo: noop,
        redo: noop,
        close: noop,
    });
    const autosave = {
        schedule: noop,
        flush: () => Promise.resolve(),
        forget: () => Promise.resolve(),
        hold: noop,
        release: noop,
    };
    const controller = createController(parts, autosave, store, draft);
    for (const label of ["layers", "sites", "studio.tab.layerStyles", "studio.tab.allStyles"]) {
        [...parts.tabs.querySelectorAll<HTMLElement>('[role="tab"]')]
            .find((t) => t.textContent === label || t.getAttribute("aria-label") === label)!
            .click();
    }
    return { parts, controller };
}

describe("the QGIS import on the « all styles » tab", () => {
    it("lists the profile's own .qml, and imports one as a new style with what it lost", async () => {
        const store = createMemoryAssetStore();
        const draft = await draftWithQml(store);
        expect(layerQmlFiles(draft, "sites")).toEqual(["layers/sites/styles/default.qml"]);
        const { parts, controller } = await stylesTab(draft, store);
        const pick = parts.panel.querySelector<HTMLSelectElement>("#gl-studio-qml-companion");
        expect(pick?.value).toBe("layers/sites/styles/default.qml");
        [...parts.panel.querySelectorAll("button")]
            .find((b) => b.textContent === "studio.qml.importCompanion")!
            .click();
        await vi.waitFor(() => {
            expect(controller.draft().files.has("layers/sites/styles/default_qgis.json")).toBe(
                true
            );
        });
        // The layer's own default style is kept; the import took the next free name.
        expect(controller.draft().files.has("layers/sites/styles/default.json")).toBe(true);
        await vi.waitFor(() => {
            const notices = [...parts.panel.querySelectorAll(".gl-studio-notices li")].map(
                (li) => li.textContent
            );
            expect(notices).toEqual([
                "studio.qml.done",
                "studio.qml.lostIntro",
                "studio.qml.lost.markerShape",
            ]);
        });
        expect(qmlRoute("sites")).toEqual(["layers", "sites", "styles", "_all", "qml"]);
    });

    it("reports a refused file, and writes nothing", async () => {
        const store = createMemoryAssetStore();
        const draft = await draftWithQml(store, `<!DOCTYPE x [<!ENTITY a "b">]><qgis/>`);
        const { parts, controller } = await stylesTab(draft, store);
        const before = controller.draft();
        [...parts.panel.querySelectorAll("button")]
            .find((b) => b.textContent === "studio.qml.importCompanion")!
            .click();
        await vi.waitFor(() => {
            expect(parts.panel.querySelector(".gl-studio-notices--error li")?.textContent).toBe(
                "studio.qml.entity"
            );
        });
        expect(controller.draft()).toBe(before);
    });

    it("imports a dropped file through the picker", async () => {
        const store = createMemoryAssetStore();
        const draft = addLayer("sites", { label: "Sites", themes: [] }).apply(
            createEmptyDraft("demo")
        );
        const { parts, controller } = await stylesTab(draft, store);
        expect(parts.panel.querySelector("#gl-studio-qml-companion")).toBeNull();
        const input = parts.panel.querySelector<HTMLInputElement>("#gl-studio-qml-file")!;
        Object.defineProperty(input, "files", { value: [new File([QML], "Nuit.qml")] });
        input.dispatchEvent(new Event("change"));
        await vi.waitFor(() => {
            expect(controller.draft().files.has("layers/sites/styles/nuit.json")).toBe(true);
        });
        const config = controller.draft().files.get("layers/sites/sites_config.json");
        const available = (
            (config && materialize(config, () => undefined))?.["styles"] as JsonObject
        )["available"];
        expect(available).toContainEqual({ id: "nuit", label: "Nuit", file: "nuit.json" });
    });
});

describe("createQmlActions — what it reports", () => {
    function host(draft: ProfileDraft, store: AssetStore) {
        const reports: { notices: readonly Notice[]; failed: boolean }[] = [];
        let current = draft;
        const actions = createQmlActions({
            draft: () => current,
            run: (command) => {
                current = command.apply(current);
            },
            bytes: store,
            report: (_route, notices, failed) => reports.push({ notices, failed }),
        });
        return { actions, reports, draft: () => current };
    }

    it("reports a companion the draft does not keep, or whose bytes are gone", async () => {
        const store = createMemoryAssetStore();
        const draft = await draftWithQml(store);
        const missing = host(draft, store);
        await missing.actions.importCompanion("sites", "layers/sites/styles/absent.qml");
        expect(missing.reports).toEqual([
            { notices: [{ key: "studio.import.failed" }], failed: true },
        ]);
        await store.prune(new Set());
        const gone = host(draft, store);
        await gone.actions.importCompanion("sites", "layers/sites/styles/default.qml");
        expect(gone.reports).toEqual([
            { notices: [{ key: "studio.import.failed" }], failed: true },
        ]);
        expect(gone.draft()).toBe(draft);
    });

    it("says when nothing was lost, and when no identifier is free", async () => {
        const store = createMemoryAssetStore();
        const draft = await draftWithQml(store, QML.replace("diamond", "circle"));
        const clean = host(draft, store);
        await clean.actions.importCompanion("sites", "layers/sites/styles/default.qml");
        expect(clean.reports[0]?.notices).toEqual([
            { key: "studio.qml.done", params: { id: "default_qgis" } },
            { key: "studio.qml.nothingLost" },
        ]);
        const ids = ["x", "x_qgis", ...Array.from({ length: 98 }, (_, i) => `x_qgis_${i + 2}`)];
        const full = ids.reduce((d, id) => importStyle("sites", id, id, {}).apply(d), draft);
        const taken = host(full, store);
        await taken.actions.importFile("sites", new File([QML], "x.qml"));
        expect(taken.reports).toEqual([{ notices: [{ key: "studio.qml.noId" }], failed: true }]);
        expect(taken.draft()).toBe(full);
    });
});
