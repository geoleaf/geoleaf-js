/*!
 * @geoleaf-plugins/studio — the validation and export tabs
 * © 2026 Mattieu Pottier — MIT License
 *
 * Errors listed first, each line leading to its field; an export that is blocked says why and
 * stays reachable by keyboard.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { addLayer } from "../domain/commands/structure.js";
import type { Finding } from "../domain/checks.js";
import { createEmptyDraft } from "../domain/draft.js";
import { routeOf } from "../domain/tree.js";
import {
    focusFinding,
    type OutputIntents,
    renderExportTab,
    renderValidationTab,
} from "../ui/output-tab.js";

const intents = (): OutputIntents => ({
    validate: vi.fn(),
    reveal: vi.fn(),
    exportZip: vi.fn(),
    publish: vi.fn(),
    removeOrphans: vi.fn(),
});

const warning: Finding = {
    severity: "warning",
    key: "studio.check.http",
    path: "config/core/basemaps.json",
};
const error: Finding = {
    severity: "error",
    key: "studio.check.type",
    path: "profile.json",
    pointer: "/map/zoom",
    detail: "number",
};

afterEach(() => document.body.replaceChildren());

describe("the validation tab", () => {
    it("says it has not run yet, and offers to run", () => {
        const panel = document.createElement("div");
        const actions = intents();
        const run = renderValidationTab(panel, { findings: null, running: false }, actions);
        expect(panel.textContent).toContain("studio.validate.never");
        run.click();
        expect(actions.validate).toHaveBeenCalledOnce();
    });

    it("lists errors before warnings, each line leading to its field", () => {
        const panel = document.createElement("div");
        const actions = intents();
        renderValidationTab(panel, { findings: [warning, error], running: false }, actions);
        const lines = [...panel.querySelectorAll("li")];
        expect(lines.map((l) => l.className)).toEqual([
            "gl-studio-finding gl-studio-finding--error",
            "gl-studio-finding gl-studio-finding--warning",
        ]);
        expect(lines[0]?.textContent).toContain("profile.json/map/zoom");
        lines[0]?.querySelector("button")?.click();
        expect(actions.reveal).toHaveBeenCalledWith(error);
    });
});

describe("the export tab", () => {
    it("keeps a blocked export focusable, and says why", () => {
        const panel = document.createElement("div");
        const download = renderExportTab(
            panel,
            { errors: 2, running: false, canPublish: true },
            intents()
        );
        expect(download.getAttribute("aria-disabled")).toBe("true");
        const reason = panel.querySelector(`#${download.getAttribute("aria-describedby")}`);
        expect(reason?.textContent).toContain("studio.export.blocked");
    });

    it("lets a valid profile out", () => {
        const panel = document.createElement("div");
        const actions = intents();
        const download = renderExportTab(
            panel,
            { errors: 0, running: false, canPublish: false },
            actions
        );
        expect(download.getAttribute("aria-disabled")).toBe("false");
        download.click();
        expect(actions.exportZip).toHaveBeenCalledOnce();
    });

    it("offers no publication when the profiles come from another origin, and says so", () => {
        const panel = document.createElement("div");
        renderExportTab(panel, { errors: 0, running: false, canPublish: false }, intents());
        const labels = [...panel.querySelectorAll("button")].map((b) => b.textContent);
        expect(labels).toEqual(["studio.export.zip"]);
        expect(panel.textContent).toContain("studio.publish.unavailable");
    });

    it("blocks a publication as it blocks the export", () => {
        const panel = document.createElement("div");
        renderExportTab(panel, { errors: 1, running: false, canPublish: true }, intents());
        const publish = [...panel.querySelectorAll("button")].find(
            (b) => b.textContent === "studio.publish.run"
        );
        expect(publish?.getAttribute("aria-disabled")).toBe("true");
        expect(publish?.getAttribute("aria-describedby")).toBe("gl-studio-export-reason");
    });

    it("shows the refused file first, then the files left unread, the written ones folded", () => {
        const panel = document.createElement("div");
        const actions = intents();
        const view = {
            errors: 0,
            running: false,
            canPublish: true,
            published: [
                { path: "layers/a/data/a.geojson", ok: true },
                { path: "profile.json", ok: false },
            ],
            orphans: ["profile-bundle.json"],
        };
        renderExportTab(panel, view, actions);
        const failed = panel.querySelector(".gl-studio-finding--error");
        expect(failed?.textContent).toBe("studio.publish.failed");
        const details = panel.querySelector("details");
        expect(details?.open).toBe(false);
        expect(details?.querySelectorAll("li")).toHaveLength(1);
        expect(failed?.compareDocumentPosition(details as Node)).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING
        );
        const clean = [...panel.querySelectorAll("button")].find(
            (b) => b.textContent === "studio.publish.clean"
        );
        clean?.click();
        expect(actions.removeOrphans).toHaveBeenCalledOnce();
    });
});

describe("focusFinding", () => {
    it("focuses the row of the key, else of the closest key above it", () => {
        const panel = document.createElement("div");
        panel.innerHTML =
            '<h2>t</h2><div data-gl-pointer="/map"><input id="m"></div>' +
            '<div data-gl-pointer="/map/zoom"><input id="z"></div>';
        document.body.append(panel);
        focusFinding(panel, "/map/zoom");
        expect(document.activeElement?.id).toBe("z");
        focusFinding(panel, "/map/bounds/0");
        expect(document.activeElement?.id).toBe("m");
    });

    it("falls back to the panel's title", () => {
        const panel = document.createElement("div");
        panel.innerHTML = "<h2>t</h2>";
        document.body.append(panel);
        focusFinding(panel, "/nowhere");
        expect(document.activeElement?.tagName).toBe("H2");
    });
});

describe("routeOf — the tab of a file", () => {
    const draft = addLayer("sites").apply(createEmptyDraft("demo"));

    it.each([
        ["profile.json", ["profile"]],
        ["config/core/ui.json", ["core", "ui"]],
        ["layers/sites/sites_config.json", ["layers", "sites", "config"]],
        ["layers/sites/styles/default.json", ["layers", "sites", "styles", "default"]],
        ["layers/sites/data/sites.geojson", ["layers", "sites", "data"]],
    ])("%s → %j", (path, route) => expect(routeOf(draft, path)).toEqual(route));

    it("is null for a file no tab leads to", () => {
        expect(routeOf(draft, "README.md")).toBeNull();
    });
});
