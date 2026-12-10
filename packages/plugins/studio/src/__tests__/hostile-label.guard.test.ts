/*!
 * @geoleaf-plugins/studio — a hostile name is shown as text, never run
 * © 2026 Mattieu Pottier — MIT License
 *
 * Names in the tabs come from the profile: a style file, and later any file of an opened profile,
 * is named by whoever wrote the profile. Rendered through `innerHTML`, a name such as
 * `<img src=x onerror=…>.json` would run its handler in the host page. This guard draws such a
 * name in a tab, in the select that replaces the tabs on a phone, in the overview list, in the
 * data inspector, in a validation finding and in the publication report, and requires the
 * characters back as text with no element created.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createController } from "../app/controller.js";
import type { Finding } from "../domain/checks.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft, type DraftFile } from "../domain/draft.js";
import { summarize } from "../domain/inspect.js";
import langEn from "../lang/lang-en.js";
import { buildShell } from "../ui/shell.js";
import { renderInspector } from "../ui/inspector.js";
import { type OutputIntents, renderExportTab, renderValidationTab } from "../ui/output-tab.js";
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
            {
                schedule: noop,
                flush: () => Promise.resolve(),
                forget: () => Promise.resolve(),
                hold: noop,
                release: noop,
            },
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

/**
 * The other screens that draw text the studio did not write: the data inspector (attribute names
 * and values of an imported file), the validation findings (a path and a detail taken from the
 * profile), and the publication report (paths of the served profile). The labels are the real
 * English ones, so a name reaches the screen through the `{path}` and `{detail}` templates.
 */
describe("a hostile text from the profile or its data", () => {
    beforeEach(() => {
        const labels = langEn as Readonly<Record<string, string>>;
        vi.stubGlobal("GeoLeaf", { I18n: { getLabel: (key: string) => labels[key] ?? key } });
    });
    afterEach(() => vi.unstubAllGlobals());

    const expectInert = async (root: HTMLElement): Promise<void> => {
        expect(root.querySelector("img")).toBeNull();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect((globalThis as { __studioPwned?: number }).__studioPwned).toBeUndefined();
    };

    it("shows as text in the inspector, as an attribute name and as a value", async () => {
        const summary = summarize({
            type: "FeatureCollection",
            features: [
                {
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [1, 2] },
                    properties: { [HOSTILE]: HOSTILE },
                },
            ],
        });
        const section = renderInspector(summary);
        document.body.append(section);
        const row = section.querySelector("tbody tr")!;
        expect(row.querySelector("th")!.textContent).toBe(HOSTILE);
        expect(row.lastElementChild!.textContent).toBe(HOSTILE);
        await expectInert(section);
    });

    it("shows as text in a validation finding, as its path and as its detail", async () => {
        const panel = document.createElement("div");
        document.body.append(panel);
        const finding: Finding = {
            severity: "error",
            key: "studio.check.type",
            path: `layers/${HOSTILE}.json`,
            detail: HOSTILE,
        };
        renderValidationTab(panel, { findings: [finding], running: false }, outputIntents());
        const line = panel.querySelector("li")!;
        expect(line.textContent).toContain(`layers/${HOSTILE}.json`);
        expect(line.textContent).toContain(`expected type: ${HOSTILE}`);
        await expectInert(panel);
    });

    it("shows as text in the publication report: refused, left unread, written", async () => {
        const panel = document.createElement("div");
        document.body.append(panel);
        const path = `profiles/demo/${HOSTILE}.json`;
        renderExportTab(
            panel,
            {
                errors: 0,
                canPublish: true,
                running: false,
                published: [
                    { path, ok: true },
                    { path, ok: false },
                ],
                orphans: [path],
            },
            outputIntents()
        );
        const texts = [...panel.querySelectorAll("p, li")].map((n) => n.textContent);
        expect(texts).toContain(`${path} refused by the server`);
        expect(texts).toContain(path);
        expect(texts).toContain(`${path} written`);
        await expectInert(panel);
    });
});

function outputIntents(): OutputIntents {
    const noop = (): void => undefined;
    return {
        validate: noop,
        reveal: noop,
        exportZip: noop,
        publish: noop,
        removeOrphans: noop,
    };
}
