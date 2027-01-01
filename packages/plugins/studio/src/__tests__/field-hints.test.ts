/*!
 * @geoleaf-plugins/studio — the attribute names offered to the keys that name one
 * © 2026 Mattieu Pottier — MIT License
 *
 * Includes the guard on what offering them must never do: an attribute name comes from a
 * third-party file, and a hostile one must stay an option's value, never become markup.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { createController } from "../app/controller.js";
import {
    addLayer,
    createEmptyDraft,
    createFile,
    type DataAsset,
    fieldSuggestions,
    layerFieldNames,
    loadDescriptor,
    materialize,
    type ProfileDraft,
    summarize,
} from "@geoleaf/profile-kit";
import { createMemoryAssetStore } from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell } from "../ui/shell.js";

beforeAll(() => registerFormComponents());
afterEach(() => document.body.replaceChildren());

const HOSTILE = '"><img src=x onerror="globalThis.__pwned=1">';

/** A layer `sites` whose imported file carries `nom` and a hostile attribute name. */
function draftWithData(): ProfileDraft {
    const base = addLayer("sites").apply(createEmptyDraft("demo"));
    const asset: DataAsset = {
        path: "layers/sites/data/sites.geojson",
        key: "b".repeat(64),
        size: 100,
        mediaType: "application/geo+json",
        summary: summarize({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [0, 0] },
                    properties: { nom: "a", [HOSTILE]: 1 },
                },
            ],
        }),
    };
    return { ...base, assets: new Map([[asset.path, asset]]) };
}

describe("fieldSuggestions", () => {
    it("offers a root path to the keys read from the feature's root", () => {
        for (const key of [
            "attributes.titleField",
            "attributes.fields[].field",
            "table.columns[].field",
            "table.searchFields",
            "table.defaultSort.field",
        ]) {
            expect(fieldSuggestions(key, ["nom"]), key).toEqual(["properties.nom"]);
        }
    });

    it("offers the bare name to the keys read among the attributes", () => {
        for (const key of [
            "searchable.fields",
            "label.field",
            "classes.field",
            "styleRules[].when.field",
        ]) {
            expect(fieldSuggestions(key, ["nom"]), key).toEqual(["nom"]);
        }
    });

    it("offers nothing to a key that names no attribute", () => {
        expect(fieldSuggestions("label", ["nom"])).toBeNull();
        expect(fieldSuggestions("table.enabled", ["nom"])).toBeNull();
    });
});

describe("layerFieldNames", () => {
    it("reads the names the inspector kept for the file's layer, and none elsewhere", () => {
        const draft = draftWithData();
        expect(layerFieldNames(draft, "layers/sites/sites_config.json")).toEqual(["nom", HOSTILE]);
        expect(layerFieldNames(draft, "layers/other/other_config.json")).toEqual([]);
        expect(layerFieldNames(draft, "config/core/ui.json")).toEqual([]);
    });
});

describe("the layer configuration form", () => {
    async function configTab(draft: ProfileDraft) {
        const noop = (): void => undefined;
        const parts = buildShell({
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
        });
        document.body.append(parts.root);
        const autosave = {
            schedule: noop,
            flush: () => Promise.resolve(),
            forget: () => Promise.resolve(),
            hold: () => undefined,
            release: () => undefined,
        };
        createController(parts, autosave, createMemoryAssetStore(), draft);
        for (const label of ["layers", "sites", "studio.tab.layerConfig"]) {
            [...parts.tabs.querySelectorAll<HTMLElement>('[role="tab"]')]
                .find((t) => t.textContent === label || t.getAttribute("aria-label") === label)!
                .click();
        }
        await loadDescriptor();
        await Promise.resolve();
        return parts;
    }
    const offered = (parts: { panel: HTMLElement }, key: string): string[] | null => {
        const row = parts.panel.querySelector<HTMLElement>(`.gl-studio-param[data-key="${key}"]`);
        const input = row?.querySelector<HTMLInputElement>("input[list]");
        if (!input) return null;
        const list = parts.panel.querySelector<HTMLDataListElement>(
            `datalist#${input.getAttribute("list")}`
        );
        return [...(list?.options ?? [])].map((o) => o.value);
    };

    it("offers the inspected names, in the form each key is read, and the hostile one as a value", async () => {
        const parts = await configTab(draftWithData());
        expect(offered(parts, "attributes.titleField")).toEqual([
            "properties.nom",
            `properties.${HOSTILE}`,
        ]);
        expect(offered(parts, "table.defaultSort.field")).toEqual([
            "properties.nom",
            `properties.${HOSTILE}`,
        ]);
        expect(offered(parts, "searchable.fields")).toEqual(["nom", HOSTILE]);
        expect(offered(parts, "id")).toBeNull();
        expect(parts.panel.querySelector("img")).toBeNull();
        expect((globalThis as { __pwned?: number }).__pwned).toBeUndefined();
    });

    it("offers them inside a collection's element too", async () => {
        const draft = draftWithData();
        const path = "layers/sites/sites_config.json";
        const config = materialize(draft.files.get(path)!, () => undefined);
        const file = createFile(path, { ...config, attributes: { fields: [{ field: "x" }] } });
        const parts = await configTab({ ...draft, files: new Map([...draft.files, [path, file]]) });
        const element = parts.panel.querySelector<HTMLElement>(
            '.gl-studio-collection[data-key="attributes.fields"]'
        );
        expect(element).not.toBeNull();
        expect(offered({ panel: element! }, "attributes.fields[].field")).toEqual([
            "properties.nom",
            `properties.${HOSTILE}`,
        ]);
    });

    it("offers the plugins' actions to a button of the card", async () => {
        const draft = draftWithData();
        const path = "layers/sites/sites_config.json";
        const config = materialize(draft.files.get(path)!, () => undefined);
        const button = { field: "x", widget: "action", options: { actionId: "routing.circuit" } };
        const file = createFile(path, { ...config, attributes: { fields: [button] } });
        const parts = await configTab({ ...draft, files: new Map([...draft.files, [path, file]]) });
        // An advanced key: hidden until the filter bar asks for it.
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-filter-advanced")!.click();
        expect(offered(parts, "attributes.fields[].options.actionId")).toContain("routing.gpx");
    });

    it("offers nothing when the layer has no inspected data", async () => {
        const parts = await configTab(addLayer("sites").apply(createEmptyDraft("demo")));
        const offered = Array.from(parts.panel.querySelectorAll("datalist option"));
        // The values a list admits come from the schema, not from the data.
        expect(offered.map((o) => (o as HTMLOptionElement).value)).toEqual([
            "Point",
            "LineString",
            "Polygon",
        ]);
    });
});
