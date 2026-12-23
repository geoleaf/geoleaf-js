/**
 * R2 — Tests du worker GeoJSON (geojson-worker.ts).
 * Mock du contexte Worker (self.postMessage, self.onmessage) et de fetch.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

/** The slice of the worker's outbound messages this suite reads back. */
interface WorkerOutMessage {
    type: string;
    message: string;
}

/**
 * Deliver one message to the worker's handler, as the worker runtime would. The handler is
 * read at call time — the deferred import installs it — and its absence throws, exactly as
 * calling a missing `self.onmessage` would.
 */
function workerOnmessage(event: { data: unknown }): void {
    const handler = self.onmessage;
    if (!handler) throw new TypeError("self.onmessage is not installed");
    handler.call(self, event as MessageEvent);
}

function flushPromises() {
    return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("geojson-worker (R2)", () => {
    let postMessageFn: Mock<(message: WorkerOutMessage) => void>;
    let fetchFn: Mock<(url: string, init?: RequestInit) => Promise<unknown>>;

    beforeAll(async () => {
        postMessageFn = vi.fn();
        fetchFn = vi.fn();
        // jsdom already provides self/window; we replace postMessage/onmessage for the worker
        if (typeof global.self === "undefined") {
            global.self = { postMessage: postMessageFn, onmessage: null } as never;
        } else {
            global.self.postMessage = postMessageFn;
            global.self.onmessage = null;
        }
        global.fetch = fetchFn as typeof fetch;
        // ⚠️ The deferral is LOAD-BEARING and must not become a top-level import:
        // `geojson-worker.ts` assigns `self.onmessage` at module scope, so it has to run
        // AFTER the stubs above are installed. `await import()` keeps that order while
        // moving the load onto the ESM branch — the only branch coverage measures right.
        // The worker is a script, not a module: it exports nothing, so TypeScript refuses to
        // treat it as an import target (TS2306). It is loaded for its side effect alone.
        // @ts-expect-error — worker script with no exports, imported for its side effect
        await import("../../src/kernel/geojson/geojson-worker.js");
    });

    afterAll(() => {
        if (global.self && global.self.postMessage === postMessageFn) {
            delete (global.self as { postMessage?: unknown }).postMessage;
            delete (global.self as { onmessage?: unknown }).onmessage;
        }
        if (global.fetch === fetchFn) delete (global as { fetch?: unknown }).fetch;
    });

    beforeEach(() => {
        postMessageFn.mockClear();
        fetchFn.mockClear();
    });

    describe("ping / pong", () => {
        it("responds pong to a ping message", () => {
            workerOnmessage({ data: { type: "ping" } });
            expect(postMessageFn).toHaveBeenCalledTimes(1);
            expect(postMessageFn).toHaveBeenCalledWith({ type: "pong" });
        });
    });

    describe("message sans type", () => {
        it("ne fait rien si event.data est vide", () => {
            workerOnmessage({ data: {} });
            expect(postMessageFn).not.toHaveBeenCalled();
        });
        it("ne fait rien si event.data est null", () => {
            workerOnmessage({ data: null });
            expect(postMessageFn).not.toHaveBeenCalled();
        });
    });

    describe("type inconnu", () => {
        it("envoie error pour un type de message inconnu", () => {
            workerOnmessage({ data: { type: "unknown", layerId: "L1" } });
            expect(postMessageFn).toHaveBeenCalledWith({
                type: "error",
                layerId: "L1",
                message: "Unknown message type: unknown",
            });
        });
    });

    describe("plafond d'octets d'une réponse", () => {
        /** A body of `total` bytes of valid JSON text (spaces, then `[]`), in 1 KiB pulls. */
        function paddedJson(total: number): Response {
            let sent = 0;
            const body = new ReadableStream<Uint8Array>({
                pull(controller) {
                    if (sent >= total) {
                        controller.enqueue(new TextEncoder().encode("[]"));
                        controller.close();
                        return;
                    }
                    sent += 1024;
                    controller.enqueue(new Uint8Array(1024).fill(0x20));
                },
            });
            return new Response(body);
        }

        it("🛑 fetch : une réponse au-dessus du plafond du message rend une erreur, pas des entités", async () => {
            fetchFn.mockResolvedValue(paddedJson(8 * 1024));
            workerOnmessage({
                data: {
                    type: "fetch",
                    url: "https://ex.com/d.json",
                    layerId: "big",
                    maxBytes: 4096,
                },
            });
            await vi.waitFor(() => expect(postMessageFn).toHaveBeenCalled());

            expect(postMessageFn).toHaveBeenCalledTimes(1);
            expect(postMessageFn.mock.calls[0]?.[0]).toMatchObject({
                type: "error",
                layerId: "big",
                message: expect.stringMatching(/exceeds the 4096-byte ceiling/),
            });
        });

        it("🛑 fetch-text : même plafond", async () => {
            fetchFn.mockResolvedValue(paddedJson(8 * 1024));
            workerOnmessage({
                data: {
                    type: "fetch-text",
                    url: "https://ex.com/t.gpx",
                    layerId: "bigtext",
                    maxBytes: 4096,
                },
            });
            await vi.waitFor(() => expect(postMessageFn).toHaveBeenCalled());

            expect(postMessageFn.mock.calls[0]?.[0]).toMatchObject({
                type: "error",
                layerId: "bigtext",
                message: expect.stringMatching(/exceeds the 4096-byte ceiling/),
            });
        });

        it("une réponse sous le plafond passe, lue en flux", async () => {
            fetchFn.mockResolvedValue(paddedJson(2 * 1024));
            workerOnmessage({
                data: {
                    type: "fetch",
                    url: "https://ex.com/d.json",
                    layerId: "ok",
                    maxBytes: 4096,
                },
            });
            await vi.waitFor(() =>
                expect(postMessageFn).toHaveBeenCalledWith(
                    expect.objectContaining({ type: "done", layerId: "ok", featureCount: 0 })
                )
            );
        });
    });

    describe("fetch (validateWorkerUrl + handleFetch)", () => {
        it("envoie error pour URL protocole interdit (javascript:)", async () => {
            const badUrl = "javascript:alert(1)";
            workerOnmessage({
                data: { type: "fetch", url: badUrl, layerId: "l1" },
            });
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "error",
                    layerId: "l1",
                    message: expect.any(String),
                })
            );
            expect(postMessageFn.mock.calls[0]?.[0].message.length).toBeGreaterThan(0);
        });

        it("envoie error pour URL vide", async () => {
            workerOnmessage({ data: { type: "fetch", url: "", layerId: "l1" } });
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "error", layerId: "l1" })
            );
        });

        it("accepte URL relative et appelle fetch", async () => {
            fetchFn.mockResolvedValue({
                ok: true,
                json: () =>
                    Promise.resolve({
                        type: "FeatureCollection",
                        features: [{ type: "Feature", id: "f1" }],
                    }),
            });
            workerOnmessage({
                data: { type: "fetch", url: "profiles/data.json", layerId: "l1" },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(fetchFn).toHaveBeenCalledWith("profiles/data.json", undefined);
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "chunk",
                    layerId: "l1",
                    features: [{ type: "Feature", id: "f1" }],
                })
            );
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "done", layerId: "l1", featureCount: 1 })
            );
        });

        it("envoie chunk + done pour FeatureCollection", async () => {
            fetchFn.mockResolvedValue({
                ok: true,
                json: () =>
                    Promise.resolve({
                        type: "FeatureCollection",
                        features: [
                            { type: "Feature", id: "a" },
                            { type: "Feature", id: "b" },
                        ],
                    }),
            });
            workerOnmessage({
                data: {
                    type: "fetch",
                    url: "https://example.com/geojson.json",
                    layerId: "ly",
                    chunkSize: 1,
                },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "chunk",
                    layerId: "ly",
                    features: [{ type: "Feature", id: "a" }],
                    index: 0,
                    total: 2,
                })
            );
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "chunk",
                    layerId: "ly",
                    features: [{ type: "Feature", id: "b" }],
                    index: 1,
                    total: 2,
                })
            );
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "done", featureCount: 2 })
            );
        });

        it("envoie error si response.ok est false", async () => {
            fetchFn.mockResolvedValue({ ok: false, status: 404 });
            workerOnmessage({
                data: {
                    type: "fetch",
                    url: "https://example.com/missing.json",
                    layerId: "l1",
                },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "error",
                    layerId: "l1",
                    message: expect.stringContaining("HTTP 404"),
                })
            );
        });

        it("accepte un seul Feature (pas FeatureCollection)", async () => {
            fetchFn.mockResolvedValue({
                ok: true,
                json: () => Promise.resolve({ type: "Feature", geometry: {}, properties: {} }),
            });
            workerOnmessage({
                data: {
                    type: "fetch",
                    url: "https://example.com/one.json",
                    layerId: "l1",
                },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "chunk",
                    features: [{ type: "Feature", geometry: {}, properties: {} }],
                })
            );
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "done", featureCount: 1 })
            );
        });
    });

    describe("fetch-text", () => {
        it("envoie text-done avec le corps texte", async () => {
            fetchFn.mockResolvedValue({
                ok: true,
                text: () => Promise.resolve("<gpx>...</gpx>"),
            });
            workerOnmessage({
                data: {
                    type: "fetch-text",
                    url: "https://example.com/track.gpx",
                    layerId: "gpx1",
                },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith({
                type: "text-done",
                layerId: "gpx1",
                text: "<gpx>...</gpx>",
            });
        });

        it("envoie error pour protocole interdit sur fetch-text", async () => {
            workerOnmessage({
                data: {
                    type: "fetch-text",
                    url: "file:///local/data.gpx",
                    layerId: "l1",
                },
            });
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: "error",
                    message: expect.stringMatching(/not allowed|Protocol/),
                })
            );
        });

        it("transmet les headers de requête fetch-text (branche msg.headers truthy)", async () => {
            fetchFn.mockResolvedValue({
                ok: true,
                text: () => Promise.resolve("<gpx/>"),
            });
            workerOnmessage({
                data: {
                    type: "fetch-text",
                    url: "https://example.com/track.gpx",
                    layerId: "gpx1",
                    headers: { Authorization: "Bearer test-token" },
                },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(fetchFn).toHaveBeenCalledWith(
                "https://example.com/track.gpx",
                expect.objectContaining({ headers: { Authorization: "Bearer test-token" } })
            );
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "text-done", layerId: "gpx1" })
            );
        });
    });

    // ── branches additionnelles ──────────────────────────────────────
    describe("branches _normalizeFeatures + handleFetch headers", () => {
        it("_normalizeFeatures — FeatureCollection avec features non-array (branche && false)", async () => {
            // data.type === 'FeatureCollection' BUT Array.isArray(null) === false
            // → tombe sur data?.features ?? []
            fetchFn.mockResolvedValue({
                ok: true,
                json: () => Promise.resolve({ type: "FeatureCollection", features: null }),
            });
            workerOnmessage({
                data: { type: "fetch", url: "https://example.com/fc.json", layerId: "l1" },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            // features: null ?? [] → featureCount should be 0
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "done", layerId: "l1", featureCount: 0 })
            );
        });

        it("_normalizeFeatures — objet avec features array mais sans type (branche ?? left truthy)", async () => {
            // not FC, not Feature, not Array → hits data?.features ?? []
            // features is a real array → ?? uses the left side
            const feats = [{ type: "Feature", id: "x" }];
            fetchFn.mockResolvedValue({
                ok: true,
                json: () => Promise.resolve({ custom: "data", features: feats }),
            });
            workerOnmessage({
                data: { type: "fetch", url: "https://example.com/custom.json", layerId: "l2" },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "done", layerId: "l2", featureCount: 1 })
            );
        });

        it("handleFetch — transmet les headers de requête (branche msg.headers truthy)", async () => {
            fetchFn.mockResolvedValue({
                ok: true,
                json: () => Promise.resolve({ type: "FeatureCollection", features: [] }),
            });
            workerOnmessage({
                data: {
                    type: "fetch",
                    url: "https://example.com/data.json",
                    layerId: "l3",
                    headers: { Authorization: "Bearer secret" },
                },
            });
            await flushPromises();
            await flushPromises();
            await flushPromises();
            expect(fetchFn).toHaveBeenCalledWith(
                "https://example.com/data.json",
                expect.objectContaining({ headers: { Authorization: "Bearer secret" } })
            );
            expect(postMessageFn).toHaveBeenCalledWith(
                expect.objectContaining({ type: "done", layerId: "l3" })
            );
        });
    });
});
