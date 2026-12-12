/*!
 * @geoleaf-plugins/studio — remote sources: the address policy, the mapping block, the test
 * © 2026 Mattieu Pottier — MIT License
 */
import { describe, expect, it, vi } from "vitest";

import { probeSource } from "../adapters/http-probe.js";
import { declareSource } from "../domain/commands/source.js";
import { addLayer } from "../domain/commands/structure.js";
import { createEmptyDraft } from "../domain/draft.js";
import { materialize } from "../domain/materialize.js";
import { checkUrl, maskUrl } from "../domain/url-policy.js";

const MAPPING_FILE = "config/core/mapping.json";

describe("checkUrl — what a published profile may name", () => {
    it("keeps an https address as typed, tile template included", () => {
        const url = " https://tiles.example.org/{z}/{x}/{y}.pbf ";
        expect(checkUrl(url, "https")).toEqual({
            ok: true,
            url: "https://tiles.example.org/{z}/{x}/{y}.pbf",
            keyParams: [],
        });
    });

    it.each([
        ["javascript:alert(1)", "studio.url.scheme"],
        ["JaVaScRiPt:alert(1)", "studio.url.scheme"],
        ["data:application/json,{}", "studio.url.scheme"],
        ["file:///etc/passwd", "studio.url.scheme"],
        ["http://example.org/a.geojson", "studio.url.scheme"],
        ["wss://example.org/feed", "studio.url.scheme"],
        ["//example.org/a.geojson", "studio.url.relative"],
        ["data/a.geojson", "studio.url.relative"],
        ["https://user:pw@example.org/a.geojson", "studio.url.credentials"],
        ["https://example.org/a b", "studio.url.chars"],
        ["https://example.org/\u0000", "studio.url.chars"],
        ["   ", "studio.url.empty"],
    ])("refuses %s", (raw, reason) => {
        expect(checkUrl(raw, "https")).toEqual({ ok: false, reason });
    });

    it("admits wss: for a WebSocket feed, and nothing else there", () => {
        expect(checkUrl("wss://example.org/feed", "websocket")).toMatchObject({ ok: true });
        expect(checkUrl("https://example.org/feed", "websocket")).toEqual({
            ok: false,
            reason: "studio.url.wss",
        });
    });

    it("names the parameters that carry a key, and masks their values", () => {
        const url = "https://example.org/wmts?apikey=s3cr3t&layer=ortho&Token=t0k#top";
        expect(checkUrl(url, "https")).toMatchObject({ keyParams: ["apikey", "Token"] });
        expect(maskUrl(url)).toBe("https://example.org/wmts?apikey=•••&layer=ortho&Token=•••#top");
        expect(maskUrl("https://example.org/a.geojson")).toBe("https://example.org/a.geojson");
    });
});

describe("declareSource — a third-party JSON and its mapping block", () => {
    const draft = addLayer("sites").apply(createEmptyDraft("demo"));
    const decl = {
        kind: "dataUrl" as const,
        url: "https://api.example.org/search",
        mapping: { name: "occurrences", itemsPath: "results" },
    };

    it("creates mapping.json and an empty block, in the same step as the source", () => {
        const next = declareSource("sites", decl).apply(draft);
        const mapping = next.files.get(MAPPING_FILE);
        expect(mapping && materialize(mapping, () => undefined)).toEqual({
            occurrences: { mapping: {} },
        });
        const layer = materialize(
            next.files.get("layers/sites/sites_config.json")!,
            () => undefined
        );
        expect(layer.data).toMatchObject({ mapping: "occurrences", itemsPath: "results" });
    });

    it("leaves a block that exists as it is, and declared again changes nothing", () => {
        const once = declareSource("sites", decl).apply(draft);
        expect(declareSource("sites", decl).apply(once)).toBe(once);
    });

    it("refuses a block name that is not an identifier", () => {
        expect(() => declareSource("sites", { ...decl, mapping: { name: "__proto__" } })).toThrow(
            /Invalid identifier/
        );
    });
});

/** A response with the given status and headers, and a body nobody should read. */
function answer(status: number, headers: Record<string, string> = {}): Response {
    return new Response(status === 204 ? null : "{}", { status, headers });
}

describe("probeSource — the connection test names the cause", () => {
    const geojson = { kind: "dataUrl" as const, url: "https://example.org/wfs" };

    it("says the connection works, and sends no credential", async () => {
        const fetch = vi.fn(() =>
            Promise.resolve(answer(200, { "content-type": "application/geo+json" }))
        );
        const outcome = await probeSource(geojson, { fetch, events: null });
        expect(outcome).toEqual({ notice: { key: "studio.probe.ok" }, failed: false });
        expect(fetch).toHaveBeenCalledWith(
            "https://example.org/wfs",
            expect.objectContaining({ credentials: "omit", signal: expect.any(AbortSignal) })
        );
    });

    it("asks an OGC API for its collection, and a tile template for its first tile", async () => {
        const fetch = vi.fn(() =>
            Promise.resolve(answer(200, { "content-type": "application/json" }))
        );
        await probeSource(
            { kind: "ogcApi", url: "https://example.org/ogc/", collectionId: "a b" },
            { fetch, events: null }
        );
        await probeSource(
            { kind: "vectorTiles", tilesUrl: "https://example.org/t/{z}/{x}/{y}.pbf" },
            { fetch, events: null }
        );
        expect(fetch.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
            "https://example.org/ogc/collections/a%20b?f=json",
            "https://example.org/t/0/0/0.pbf",
        ]);
    });

    it("asks a raster template for its first tile, an image for itself, a service for nothing", async () => {
        const fetch = vi.fn(() => Promise.resolve(answer(200, { "content-type": "image/png" })));
        const env = { fetch, events: null };
        await probeSource(
            {
                kind: "raster",
                raster: {
                    kind: "xyz",
                    url: "https://{s}.example.org/{z}/{x}/{y}.png",
                    subdomains: "bc",
                },
            },
            env
        );
        await probeSource(
            { kind: "raster", raster: { kind: "image", url: "https://example.org/plan.png" } },
            env
        );
        const wms = await probeSource(
            {
                kind: "raster",
                raster: { kind: "wms", url: "https://example.org/wms", layers: "a" },
            },
            env
        );
        expect(fetch.mock.calls.map((c) => (c as unknown[])[0])).toEqual([
            "https://b.example.org/0/0/0.png",
            "https://example.org/plan.png",
        ]);
        expect(wms.notice.key).toBe("studio.probe.untestable");
    });

    it("names an HTTP error by its status", async () => {
        const fetch = () => Promise.resolve(answer(403));
        expect(await probeSource(geojson, { fetch, events: null })).toEqual({
            notice: { key: "studio.probe.status", params: { status: "403" } },
            failed: true,
        });
    });

    it("tells the page's policy (CSP) from a refusal by the service (CORS)", async () => {
        const events = new EventTarget();
        const blocked = () => {
            setTimeout(() => events.dispatchEvent(new Event("securitypolicyviolation")), 0);
            return Promise.reject(new TypeError("Failed to fetch"));
        };
        expect(await probeSource(geojson, { fetch: blocked, events })).toMatchObject({
            notice: { key: "studio.probe.csp" },
            failed: true,
        });
        const refused = () => Promise.reject(new TypeError("Failed to fetch"));
        expect(await probeSource(geojson, { fetch: refused, events })).toMatchObject({
            notice: { key: "studio.probe.cors" },
        });
    });

    it("gives up after its delay", async () => {
        const hanging = (_url: RequestInfo | URL, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
                init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
            });
        expect(
            await probeSource(geojson, { fetch: hanging, events: null, timeoutMs: 5 })
        ).toMatchObject({ notice: { key: "studio.probe.timeout" }, failed: true });
    });

    it("warns, without failing, when the answer is not JSON or too heavy", async () => {
        const html = () => Promise.resolve(answer(200, { "content-type": "text/html" }));
        expect(await probeSource(geojson, { fetch: html, events: null })).toEqual({
            notice: { key: "studio.probe.notJson", params: { type: "text/html" } },
            failed: false,
        });
        const heavy = () =>
            Promise.resolve(
                answer(200, { "content-type": "application/json", "content-length": "99999999999" })
            );
        expect(await probeSource(geojson, { fetch: heavy, events: null })).toMatchObject({
            notice: { key: "studio.probe.tooLarge" },
            failed: false,
        });
    });
});
