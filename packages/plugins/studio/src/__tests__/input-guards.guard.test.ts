/*!
 * @geoleaf-plugins/studio — every input the studio takes from outside, tried hostile
 * © 2026 Mattieu Pottier — MIT License
 *
 * One guard per threat on what enters the studio: a file dropped, an address typed, a service
 * description read, a key carried by an address. Each was seen red by a mutation of the code it
 * guards before it was kept.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { sanitizeSvg } from "../adapters/files.js";
import { createController } from "../app/controller.js";
import { MAX_FILE_BYTES, MAX_PROFILE_BYTES } from "../domain/assets.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft } from "../domain/draft.js";
import { checkUrl } from "../domain/url-policy.js";
import { MAX_QML_CHARS, readQml } from "../domain/qml-read.js";
import { readCapabilities } from "../services/capabilities.js";
import { type DroppedFile, importFile } from "../services/import.js";
import { type Autosave, createMemoryAssetStore } from "../services/persistence.js";
import { importQml } from "../services/qml-import.js";
import langEn from "../lang/lang-en.js";
import { importForm } from "../ui/data-tab.js";
import { registerFormComponents } from "../ui/param-field.js";
import { buildShell, type ShellParts } from "../ui/shell.js";

// The core's own sanitizer, loaded by path: it lives outside this package's `rootDir`. Under the
// DOM environment `import.meta.url` is the test server's `/@fs/` address, not a file URL.
const CORE_SANITIZERS = new URL(
    "../../../../core/src/kernel/security/sanitizers.ts",
    import.meta.url
).pathname.replace(/^\/@fs/, "");
const core = (await import(/* @vite-ignore */ CORE_SANITIZERS)) as {
    sanitizeSvgContent(svg: string): SVGElement | null;
};

const ROOMY = { remainingBytes: MAX_PROFILE_BYTES };

// The basemaps tab draws its settings form under the wizard.
beforeAll(() => registerFormComponents());

function dropped(name: string, text: string, size?: number) {
    const bytes = new TextEncoder().encode(text);
    const read = vi.fn(() => Promise.resolve(bytes.slice().buffer));
    const file: DroppedFile = { name, size: size ?? bytes.byteLength, read };
    return { file, read };
}

describe("STM-01 — a giant file", () => {
    it("is refused on its declared size, its bytes never read", async () => {
        const { file, read } = dropped("huge.geojson", "{}", MAX_FILE_BYTES + 1);
        expect(await importFile(file, "layer", ROOMY, {})).toMatchObject({
            ok: false,
            reason: { key: "studio.import.tooLarge" },
        });
        expect(read).not.toHaveBeenCalled();
    });
});

describe("STM-04 — prototype keys in an imported GeoJSON", () => {
    it("are removed at every depth, counted, and never reach a prototype", async () => {
        const hostile =
            '{"type":"FeatureCollection","__proto__":{"polluted":1},"features":[{"type":"Feature",' +
            '"geometry":null,"properties":{"constructor":{"prototype":{"polluted":1}},"ok":1,' +
            '"nested":{"__proto__":{"polluted":1}}}}]}';
        const { file } = dropped("a.geojson", hostile);
        const result = await importFile(file, "layer", ROOMY, {});
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const written = new TextDecoder().decode(result.bytes);
        expect(written).not.toMatch(/__proto__|constructor|prototype/);
        expect(written).toContain('"ok":1');
        expect(result.notices).toContainEqual({
            key: "studio.import.unsafeKeys",
            params: { n: "4" },
        });
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });
});

describe("STM-05 — a booby-trapped SVG sprite", () => {
    beforeEach(() => {
        vi.stubGlobal("GeoLeaf", { Security: { sanitizeSvgContent: core.sanitizeSvgContent } });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("is written as the core's sanitizer gives it back: no script, handler or javascript: link", async () => {
        const trap =
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)">' +
            "<script>alert(2)</script>" +
            '<symbol id="pin"><path d="M0 0h1v1z" onclick="alert(3)"/></symbol>' +
            '<a xlink:href="javascript:alert(4)"><use href="#pin"/></a>' +
            '<a href="javascript:alert(5)"><rect width="1" height="1"/></a></svg>';
        const { file } = dropped("sprite.svg", trap);
        const result = await importFile(file, "icons", ROOMY, { sanitizeSvg });
        expect(result.ok).toBe(true);
        if (!result.ok) return;
        const written = new TextDecoder().decode(result.bytes);
        expect(written).not.toMatch(/<script|onload|onclick|javascript:/i);
        expect(written).toContain('id="pin"');
        expect(result.notices).toContainEqual({ key: "studio.import.svgCleaned" });
    });

    it("is refused when the host lends no sanitizer — never written raw", async () => {
        vi.stubGlobal("GeoLeaf", {});
        const { file } = dropped("sprite.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
        expect(await importFile(file, "icons", ROOMY, { sanitizeSvg })).toMatchObject({
            ok: false,
            reason: { key: "studio.import.badSvg" },
        });
    });
});

describe("STM-06 — a dangerous address typed for a source or a basemap", () => {
    const autosave: Autosave = {
        schedule: () => undefined,
        flush: () => Promise.resolve(),
        forget: () => Promise.resolve(),
        hold: () => undefined,
        release: () => undefined,
    };
    const noop = (): void => undefined;
    let parts: ShellParts;
    let controller: ReturnType<typeof createController>;

    function go(route: readonly string[]): void {
        for (const [depth, id] of route.entries()) {
            const select = parts.tabs.querySelector<HTMLSelectElement>(
                `#gl-studio-tabselect-${String(depth)}`
            )!;
            select.value = id;
            select.dispatchEvent(new Event("change"));
        }
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

    beforeEach(() => {
        parts = buildShell(document.body, {
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
            close: noop,
        });
        controller = createController(
            parts,
            autosave,
            createMemoryAssetStore(),
            addLayer("sites").apply(createEmptyDraft("demo"))
        );
    });
    afterEach(() => document.body.replaceChildren());

    const HOSTILE = [
        "javascript:alert(1)",
        " JAVASCRIPT:alert(1)",
        "data:application/json,{}",
        "data:text/html,<script>alert(1)</script>",
        "file:///etc/passwd",
        "http://example.org/a.geojson",
        "vbscript:msgbox(1)",
    ];

    it.each(HOSTILE)("refuses %j in the policy itself, for every use", (url) => {
        expect(checkUrl(url, "https").ok).toBe(false);
        expect(checkUrl(url, "websocket").ok).toBe(false);
    });

    it.each(HOSTILE)("writes nothing when %j is declared as a source", async (url) => {
        go(["layers", "sites", "data"]);
        const form = parts.panel.querySelector<HTMLFormElement>("#gl-studio-src-sites")!;
        const kind = form.querySelector<HTMLSelectElement>("#gl-studio-src-sites-kind")!;
        kind.value = "dataUrl";
        kind.dispatchEvent(new Event("change"));
        form.querySelector<HTMLInputElement>("#gl-studio-src-sites-url")!.value = url;
        form.requestSubmit();
        await settle();
        expect(controller.hasHistory()).toBe(false);
        expect(parts.panel.querySelector(".gl-studio-notices--error")).not.toBeNull();
    });

    it.each(HOSTILE)("writes nothing when %j is added as a basemap", async (url) => {
        go(["core", "basemaps"]);
        parts.panel.querySelector<HTMLInputElement>("#gl-studio-bm-url")!.value = url;
        parts.panel.querySelector<HTMLFormElement>("#gl-studio-bm-manual")!.requestSubmit();
        await settle();
        expect(controller.hasHistory()).toBe(false);
        expect(parts.panel.querySelector(".gl-studio-notices--error")).not.toBeNull();
    });
});

describe("STM-08 — a hostile GetCapabilities", () => {
    it.each([
        [
            "an entity bomb",
            '<?xml version="1.0"?><!DOCTYPE b [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;">]>' +
                "<WMS_Capabilities><Capability><Layer><Name>&b;</Name></Layer></Capability></WMS_Capabilities>",
        ],
        [
            "an external entity",
            '<!DOCTYPE c [<!ENTITY x SYSTEM "file:///etc/passwd">]><WMS_Capabilities><Capability>' +
                "<Layer><Name>&x;</Name></Layer></Capability></WMS_Capabilities>",
        ],
    ])("refuses %s before parsing it", (_name, text) => {
        expect(readCapabilities(text)).toEqual({ ok: false, reason: "studio.caps.doctype" });
    });

    it("refuses an oversized document before parsing it", () => {
        const parse = vi.spyOn(DOMParser.prototype, "parseFromString");
        const big = `<WMS_Capabilities>${" ".repeat(9 * 1024 * 1024)}</WMS_Capabilities>`;
        expect(readCapabilities(big)).toEqual({ ok: false, reason: "studio.caps.tooLarge" });
        expect(parse).not.toHaveBeenCalled();
        parse.mockRestore();
    });

    it("keeps a layer title as text, bounded", () => {
        const title = `<img src=x onerror=alert(1)>${"x".repeat(1000)}`;
        const escaped = title.replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const xml =
            "<WMS_Capabilities><Capability><Layer><Name>n</Name><Title>" +
            escaped +
            "</Title></Layer></Capability></WMS_Capabilities>";
        const read = readCapabilities(xml);
        expect(read.ok && read.layers[0]?.title).toBe(title.slice(0, 300));
    });
});

describe("STM-17 — a hostile QGIS style", () => {
    const xmlParse = (text: string): Document =>
        new DOMParser().parseFromString(text, "application/xml");

    it.each([
        [
            "an entity bomb",
            '<!DOCTYPE qgis [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;">]><qgis>&b;</qgis>',
        ],
        [
            "an external entity",
            '<!DOCTYPE qgis [<!ENTITY x SYSTEM "file:///etc/passwd">]><qgis>&x;</qgis>',
        ],
        ["an internal subset alone", "<!DOCTYPE qgis [ ]><qgis/>"],
    ])("refuses %s before parsing it", (_name, text) => {
        const parse = vi.fn(xmlParse);
        expect(readQml(text, parse)).toEqual({ ok: false, reason: "studio.qml.entity" });
        expect(parse).not.toHaveBeenCalled();
    });

    it("is refused on its declared size, its bytes never read", async () => {
        const { file, read } = dropped("huge.qml", "<qgis/>", MAX_QML_CHARS + 1);
        expect(await importQml(file, xmlParse, {})).toEqual({
            ok: false,
            reason: { key: "studio.qml.tooLarge" },
        });
        expect(read).not.toHaveBeenCalled();
    });

    it("keeps a hostile QGIS name a value, shown as text", async () => {
        const hostile = "<img src=x onerror=alert(1)>";
        const escaped = hostile.replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const qml =
            '<qgis><renderer-v2 type="singleSymbol"><symbols><symbol name="0" type="marker">' +
            '<layer class="SimpleMarker" enabled="1"><Option type="Map">' +
            `<Option type="QString" value="${escaped}" name="name"/></Option></layer>` +
            "</symbol></symbols></renderer-v2></qgis>";
        const result = await importQml(dropped("x.qml", qml).file, xmlParse, {
            style: Object.assign(() => true, { errors: null }),
        });
        expect(result.ok && result.notices).toEqual([
            { key: "studio.qml.lost.markerShape", params: { detail: hostile } },
        ]);
        // With the dictionary, the notice carries the QGIS name in its text.
        const labels = langEn as Readonly<Record<string, string>>;
        vi.stubGlobal("GeoLeaf", { I18n: { getLabel: (key: string) => labels[key] ?? key } });
        const panel = document.createElement("div");
        importForm(panel, {
            id: "q",
            labelKey: "k",
            helpKey: "h",
            accept: [".qml"],
            report: { notices: result.ok ? result.notices : [], failed: false },
            busy: false,
            onFile: () => undefined,
        });
        vi.unstubAllGlobals();
        expect(panel.querySelector(".gl-studio-notices li")?.textContent).toContain(hostile);
        expect(panel.querySelector("img")).toBeNull();
    });
});

describe("STM-09 — an address that carries a key", () => {
    const autosave: Autosave = {
        schedule: () => undefined,
        flush: () => Promise.resolve(),
        forget: () => Promise.resolve(),
        hold: () => undefined,
        release: () => undefined,
    };
    const noop = (): void => undefined;
    const SECRET = "s3cr3t-T0K3N";

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        document.body.replaceChildren();
    });

    it("is declared with a warning, shown masked, and never logged", async () => {
        const logged: unknown[] = [];
        for (const level of ["log", "info", "warn", "error", "debug"] as const) {
            vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
                logged.push(...args);
            });
        }
        vi.stubGlobal(
            "fetch",
            vi.fn(() => Promise.reject(new TypeError("Failed to fetch")))
        );
        const parts = buildShell(document.body, {
            newProfile: noop,
            openProfile: noop,
            undo: noop,
            redo: noop,
            close: noop,
        });
        createController(
            parts,
            autosave,
            createMemoryAssetStore(),
            addLayer("sites").apply(createEmptyDraft("demo"))
        );
        for (const [depth, id] of ["layers", "sites", "data"].entries()) {
            const select = parts.tabs.querySelector<HTMLSelectElement>(
                `#gl-studio-tabselect-${String(depth)}`
            )!;
            select.value = id;
            select.dispatchEvent(new Event("change"));
        }
        const url = `https://example.org/wfs?apikey=${SECRET}`;
        const fill = (): HTMLFormElement => {
            const form = parts.panel.querySelector<HTMLFormElement>("#gl-studio-src-sites")!;
            const kind = form.querySelector<HTMLSelectElement>("#gl-studio-src-sites-kind")!;
            kind.value = "dataUrl";
            kind.dispatchEvent(new Event("change"));
            form.querySelector<HTMLInputElement>("#gl-studio-src-sites-url")!.value = url;
            return form;
        };
        // A failed connection test, then the declaration.
        const test = [...fill().querySelectorAll("button")].find(
            (b) => b.textContent === "studio.source.test"
        )!;
        test.click();
        // The test is over when its outcome is shown and the form no longer busy: a submit sent
        // while it runs is not the declaration this case is about.
        await vi.waitFor(() => {
            const form = parts.panel.querySelector("#gl-studio-src-sites");
            const outcome = parts.panel.querySelector("#gl-studio-src-sites-outcome");
            expect(form?.hasAttribute("aria-busy")).toBe(false);
            expect(outcome?.textContent).not.toBe("");
        });
        fill().requestSubmit();
        // Polled, not slept: a fixed delay ran short under the coverage run.
        await vi.waitFor(() => expect(parts.panel.textContent).toContain("studio.url.apiKey"));
        expect(parts.panel.textContent).not.toContain(SECRET);
        expect(JSON.stringify(logged.map(String))).not.toContain(SECRET);
    });
});
