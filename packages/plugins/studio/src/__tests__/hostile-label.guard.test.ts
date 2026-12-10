/*!
 * @geoleaf-plugins/studio — a hostile name is shown as text, never run
 * © 2026 Mattieu Pottier — MIT License
 *
 * Names in the tabs come from the profile: a style file, and later any file of an opened profile,
 * is named by whoever wrote the profile. Rendered through `innerHTML`, a name such as
 * `<img src=x onerror=…>.json` would run its handler in the host page. This guard draws such a
 * name in a tab, in the select that replaces the tabs on a phone, and in the overview list, and
 * requires the characters back as text with no element created.
 */
import { afterEach, describe, expect, it } from "vitest";

import { createController } from "../app/controller.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, type DraftFile } from "../domain/draft.js";
import { buildShell } from "../ui/shell.js";
import { createMemoryAssetStore } from "../services/persistence.js";

const HOSTILE = `<img src=x onerror="globalThis.__studioPwned=1">`;

afterEach(() => {
    document.body.replaceChildren();
    delete (globalThis as { __studioPwned?: number }).__studioPwned;
});

describe("a hostile name in the draft", () => {
    it("shows as text in the tab, the select and the overview, and creates no element", async () => {
        const base = addLayer("sites").apply(createEmptyDraft("demo"));
        // A style named by the profile's author. The path stays inside the profile, so the draft
        // accepts it — the name is the attack, not the location.
        const path = `layers/sites/styles/${HOSTILE}.json`;
        const hostile: DraftFile = { path, base: {}, overrides: new Map(), removed: new Set() };
        const draft = {
            id: base.id,
            files: new Map([...base.files, [path, hostile]]),
            assets: new Map(),
        };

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
            { schedule: noop, flush: () => Promise.resolve(), forget: () => Promise.resolve() },
            createMemoryAssetStore(),
            draft
        );
        const route = ["layers", "sites", "styles"];
        for (const [depth, id] of route.entries()) {
            const select = parts.tabs.querySelector<HTMLSelectElement>(
                `#gl-studio-tabselect-${depth}`
            )!;
            select.value = id;
            select.dispatchEvent(new Event("change"));
        }

        expect(document.querySelector("img")).toBeNull();
        const tabTexts = [...parts.tabs.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
        expect(tabTexts).toContain(`${HOSTILE}.json`);
        const options = [...parts.tabs.querySelectorAll("option")].map((o) => o.textContent);
        expect(options).toContain(`${HOSTILE}.json`);
        // The « all styles » tab lists the hostile file too, undeclared, its name as text.
        const names = [...parts.panel.querySelectorAll("li code")].map((c) => c.textContent);
        expect(names).toEqual(["default.json", `${HOSTILE}.json`]);
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect((globalThis as { __studioPwned?: number }).__studioPwned).toBeUndefined();
    });
});
