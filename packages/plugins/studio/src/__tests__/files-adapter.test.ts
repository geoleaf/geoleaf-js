/*!
 * @geoleaf-plugins/studio — what the studio borrows from the host to read a dropped file
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import { canConvert, fileImportConverter, sanitizeSvg, toDroppedFile } from "../adapters/files.js";

/** Installs a host for one test; `undefined` removes it. */
function setHost(host: Record<string, unknown> | undefined): void {
    (globalThis as unknown as { GeoLeaf?: unknown }).GeoLeaf = host;
}

afterEach(() => setHost(undefined));

describe("canConvert", () => {
    it("is false without a host, and without the plugin", () => {
        expect(canConvert()).toBe(false);
        setHost({ plugins: { isLoaded: () => false, isLazyAvailable: () => false } });
        expect(canConvert()).toBe(false);
    });

    it("is true when the plugin is loaded, or registered to load on demand", () => {
        setHost({ plugins: { isLoaded: () => true } });
        expect(canConvert()).toBe(true);
        setHost({ plugins: { isLoaded: () => false, isLazyAvailable: () => true } });
        expect(canConvert()).toBe(true);
    });
});

describe("fileImportConverter", () => {
    it("lends nothing when the host does not offer file-import", () => {
        expect(fileImportConverter()).toBeUndefined();
    });

    it("loads the plugin on first use, then converts the browser file", async () => {
        const file = new File(["a;b"], "points.csv");
        const result = { data: { type: "FeatureCollection", features: [] }, warnings: ["w"] };
        const convert = vi.fn(async () => result);
        const host: Record<string, unknown> = {};
        const load = vi.fn(async () => {
            host["FileImport"] = { convert };
        });
        host["plugins"] = { isLoaded: () => false, isLazyAvailable: () => true, load };
        setHost(host);

        const converter = fileImportConverter();
        expect(await converter?.(toDroppedFile(file))).toBe(result);
        expect(load).toHaveBeenCalledWith("file-import");
        expect(convert).toHaveBeenCalledWith(file);
    });

    it("does not load a plugin that is already there", async () => {
        const load = vi.fn(async () => undefined);
        const convert = vi.fn(async () => ({ data: null, warnings: [] }));
        setHost({ plugins: { isLoaded: () => true, load }, FileImport: { convert } });
        await fileImportConverter()?.(toDroppedFile(new File(["x"], "a.gpx")));
        expect(load).not.toHaveBeenCalled();
        expect(convert).toHaveBeenCalledTimes(1);
    });

    it("converts nothing when the plugin exposes no conversion, or the drop carries no file", async () => {
        setHost({ plugins: { isLoaded: () => true } });
        const empty = { data: null, warnings: [] };
        expect(await fileImportConverter()?.(toDroppedFile(new File(["x"], "a.gpx")))).toEqual(
            empty
        );

        const convert = vi.fn(async () => ({ data: {}, warnings: [] }));
        setHost({ plugins: { isLoaded: () => true }, FileImport: { convert } });
        const bare = { name: "a.gpx", size: 1, read: async () => new ArrayBuffer(1) };
        expect(await fileImportConverter()?.(bare)).toEqual(empty);
        expect(convert).not.toHaveBeenCalled();
    });
});

describe("sanitizeSvg", () => {
    it("writes nothing when the core offers no sanitizer", () => {
        expect(sanitizeSvg("<svg/>")).toBeNull();
    });

    it("serializes what the core's sanitizer keeps, and nothing when it keeps nothing", () => {
        const kept = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        const sanitizeSvgContent = vi.fn<(svg: string) => SVGElement | null>(() => kept);
        setHost({ Security: { sanitizeSvgContent } });
        expect(sanitizeSvg("<svg onload='x'/>")).toContain("<svg");
        sanitizeSvgContent.mockReturnValue(null);
        expect(sanitizeSvg("not svg")).toBeNull();
    });
});
