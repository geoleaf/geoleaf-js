/*!
 * @geoleaf-plugins/studio — a hostile attribute in imported data is shown as text, never run
 * © 2026 Mattieu Pottier — MIT License
 *
 * The style assistants take attribute names and values from a file someone else wrote: a value
 * becomes a rule's label and its legend label, a name an option of a list. Rendered through
 * `innerHTML`, a value such as `<img src=x onerror=…>` would run its handler in the host page.
 * This guard imports such a name and value, writes the categorized rules, and requires the
 * characters back as text — in the list, in the written rules and in the rules form — with no
 * element created.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { createController } from "../app/controller.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, createFile, type ProfileDraft } from "../domain/draft.js";
import { summarize } from "../domain/inspect.js";
import type { JsonObject } from "../domain/json.js";
import { materialize } from "../domain/materialize.js";
import { loadDescriptor } from "../services/descriptor.js";
import { createMemoryAssetStore } from "../services/persistence.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell } from "../ui/shell.js";

const HOSTILE = `<img src=x onerror="globalThis.__studioPwned=1">`;
const STYLE = "layers/sites/styles/default.json";

beforeAll(() => registerFormComponents());
afterEach(() => {
    document.body.replaceChildren();
    delete (globalThis as { __studioPwned?: number }).__studioPwned;
});

describe("a hostile attribute in the imported data", () => {
    it("is listed, written and edited as text, and creates no element", async () => {
        const collection = {
            type: "FeatureCollection",
            features: [{ type: "Feature", geometry: null, properties: { [HOSTILE]: HOSTILE } }],
        };
        const base = addLayer("sites").apply(createEmptyDraft("demo"));
        const asset = {
            path: "layers/sites/data/sites.geojson",
            key: "b".repeat(64),
            size: 10,
            mediaType: "application/geo+json",
            summary: summarize(collection),
        };
        const draft: ProfileDraft = {
            ...base,
            files: new Map([...base.files, [STYLE, createFile(STYLE, { id: "default" })]]),
            assets: new Map([[asset.path, asset]]),
        };
        const saved: ProfileDraft[] = [];
        const noop = (): void => undefined;
        const parts = buildShell(document.body, {
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
            close: noop,
        });
        createController(
            parts,
            {
                schedule: (d) => void saved.push(d),
                flush: () => Promise.resolve(),
                forget: () => Promise.resolve(),
                hold: () => undefined,
                release: () => undefined,
            },
            createMemoryAssetStore(),
            draft
        );
        for (const label of ["layers", "sites", "studio.tab.layerStyles", "default.json"]) {
            [...parts.tabs.querySelectorAll<HTMLElement>('[role="tab"]')]
                .find((t) => t.textContent === label || t.getAttribute("aria-label") === label)!
                .click();
        }
        await loadDescriptor();
        await Promise.resolve();

        const list = parts.panel.querySelector<HTMLSelectElement>('select[id$="-cat-field"]')!;
        expect(list.options[0]!.textContent).toBe(HOSTILE);
        [...parts.panel.querySelectorAll<HTMLButtonElement>(".gl-studio-assist button")]
            .find((b) => b.textContent === "studio.assist.categorize")!
            .click();

        const style = materialize(saved.at(-1)!.files.get(STYLE)!, () => undefined);
        const [rule] = style["styleRules"] as JsonObject[];
        expect(rule!["label"]).toBe(HOSTILE);
        expect((rule!["legend"] as JsonObject)["label"]).toBe(HOSTILE);
        const shown = [...parts.panel.querySelectorAll<HTMLInputElement>("input")].map(
            (i) => i.value
        );
        expect(shown).toContain(HOSTILE);
        expect(document.querySelector("img")).toBeNull();
        expect((globalThis as { __studioPwned?: number }).__studioPwned).toBeUndefined();
    });
});
