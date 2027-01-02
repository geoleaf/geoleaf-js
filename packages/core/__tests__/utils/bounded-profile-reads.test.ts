/**
 * bounded-profile-reads.test.ts — no file a profile names holds the page for ever, nor fills its
 * memory: the configuration, a layer list, a style, the sprite, a WMTS service, the legend.
 *
 * Each reader faces the same three hosts: one that never answers, one that never stops sending,
 * and — the witness — one that is slow and honest.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Legend } from "../../src/capabilities/legend/legend.js";
import { resolveWmtsTilesUrl } from "../../src/kernel/basemaps/wmts-resolver.js";
import { ConfigLoader } from "../../src/kernel/config/loader.js";
import { resolveProfileLayers } from "../../src/kernel/config/profile-layers.js";
import { Log } from "../../src/utils/log/index.js";
import { readBounded } from "../../src/utils/general/fetch-bounded.js";
import { ensureProfileSpriteInjectedSync } from "../../src/utils/loaders/profile-sprite-loader.js";
import { loadAndValidateStyle } from "../../src/utils/loaders/style-loader-core.js";

const MIB = 1024 * 1024;
const json = { "content-type": "application/json" };

/** What the page asked of the host, and what the host sent. */
const wire = { sent: 0, isCut: false };

/** A body made of `chunks`, one every `everyMs`; it stops when the page cuts it. */
function streamed(chunks: Iterable<Uint8Array>, everyMs = 0): ReadableStream<Uint8Array> {
    const source = chunks[Symbol.iterator]();
    return new ReadableStream({
        async pull(controller) {
            if (everyMs > 0) await new Promise((resolve) => setTimeout(resolve, everyMs));
            const next = source.next();
            if (next.done) return controller.close();
            wire.sent += next.value.byteLength;
            controller.enqueue(next.value);
        },
        cancel: () => void (wire.isCut = true),
    });
}
/** Mebibytes of spaces — what a JSON parser skips — up to far over every ceiling. */
function* endless(): Generator<Uint8Array> {
    const chunk = new Uint8Array(MIB).fill(32);
    for (let i = 0; i < 90; i++) yield chunk;
}
/** Serves `body` at once, whatever is asked. */
function serve(body: () => BodyInit): void {
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(body(), { headers: json }))
    );
}

/** How a read ended: its value, or its failure; `pending` while it has not. */
async function endOf(work: Promise<unknown>, afterMs: number): Promise<string> {
    let end = "pending";
    void work.then(
        (value) => (end = `read ${JSON.stringify(value)}`),
        (error: unknown) => (end = `failed ${String(error)}`)
    );
    await vi.advanceTimersByTimeAsync(afterMs);
    return end;
}

let layer = 0;
const WMTS = { wmts: { getCapabilitiesUrl: "https://tiles.test/caps?token=s3cret", layer: "a" } };
/** Every reader, with what it is when it gives up. */
const READERS: readonly [name: string, read: () => Promise<unknown>, givenUp: RegExp][] = [
    ["the configuration", () => ConfigLoader.loadUrl("/profiles/a/profile.json"), /^failed/],
    [
        "a list of layers",
        () => resolveProfileLayers({ Files: { layersFile: "layers.json" } }, "a", "profiles"),
        /^read \[\]$/,
    ],
    [
        "a style",
        () => loadAndValidateStyle("a", `layer-${++layer}`, "s", "s.json", "layers/a"),
        /^failed/,
    ],
    ["a WMTS service", () => resolveWmtsTilesUrl(WMTS as never), /^read null$/],
];

beforeEach(() => {
    vi.useFakeTimers();
    wire.sent = 0;
    wire.isCut = false;
    vi.spyOn(Log, "error").mockImplementation(() => undefined);
    vi.spyOn(Log, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe.each(READERS)("%s", (_name, read, givenUp) => {
    it("gives up on a host that never answers", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() => new Promise(() => undefined))
        );
        expect(await endOf(read(), 31_000)).toMatch(givenUp);
    });

    it("gives up on a host that stops in the middle", async () => {
        serve(() => streamed([new Uint8Array(3)], 200_000));
        expect(await endOf(read(), 125_000)).toMatch(givenUp);
    });

    it("cuts a host that never stops sending", async () => {
        serve(() => streamed(endless()));
        expect(await endOf(read(), 1000)).toMatch(givenUp);
        expect(wire.isCut).toBe(true);
        expect(wire.sent).toBeLessThan(55 * MIB);
    });
});

describe("a slow and honest host", () => {
    it("witness: a configuration that takes a minute and a half to come is read whole", async () => {
        const text = new TextEncoder().encode('{"id":"slow"}');
        serve(() => streamed([text.slice(0, 5), text.slice(5, 9), text.slice(9)], 22_000));
        expect(await endOf(ConfigLoader.loadUrl("/profiles/a/profile.json"), 100_000)).toBe(
            'read {"id":"slow"}'
        );
    });
});

describe("the sprite", () => {
    const answers: [name: string, body: () => ReadableStream<Uint8Array> | null, ms: number][] = [
        ["never answers", () => null, 31_000],
        ["stops in the middle", () => streamed([new Uint8Array(3)], 200_000), 125_000],
    ];
    it.each(answers)(
        "gives up on a host that %s, then may be asked again",
        async (_n, body, ms) => {
            const fetched = vi.fn(async () => {
                const stream = body();
                return stream ? new Response(stream) : new Promise<never>(() => undefined);
            });
            vi.stubGlobal("fetch", fetched);
            vi.stubGlobal("GeoLeaf", {
                Taxonomy: { getIcons: () => ({ spriteUrl: "https://sprites.test/a.svg" }) },
            });
            expect(await endOf(ensureProfileSpriteInjectedSync(), ms)).toBe("read undefined");
            expect(JSON.stringify(vi.mocked(Log.warn).mock.calls)).toContain("sprite load error");
            void ensureProfileSpriteInjectedSync();
            expect(fetched).toHaveBeenCalledTimes(2);
            await vi.advanceTimersByTimeAsync(ms);
            expect(document.querySelector("svg[data-geoleaf-sprite]")).toBeNull();
        }
    );
});

describe("the legend", () => {
    it("asks for a style it can give up, and says so when the host is silent", async () => {
        const signals: (AbortSignal | null | undefined)[] = [];
        vi.stubGlobal(
            "fetch",
            vi.fn((_url: string, init?: RequestInit) => {
                signals.push(init?.signal);
                return new Promise(() => undefined);
            })
        );
        vi.stubGlobal("GeoLeaf", {
            Config: {
                get: () => null,
                getAll: () => ({}),
                getActiveProfile: () => ({ id: "p", layers: [{ id: "a" }] }),
            },
        });
        Legend.init({});
        Legend.loadLayerLegend("a", "s", {
            _profileId: "p",
            _layerDirectory: "layers/a",
            styles: { directory: "styles", available: [{ id: "s", file: "s.json" }] },
        } as never);
        await vi.advanceTimersByTimeAsync(31_000);
        expect(signals).toHaveLength(1);
        expect(signals[0]?.aborted).toBe(true);
        expect(JSON.stringify(vi.mocked(Log.warn).mock.calls)).toContain("timed out");
    });
});

describe("readBounded", () => {
    it("never writes the query of an address in its message", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() => new Promise(() => undefined))
        );
        const end = await endOf(
            readBounded("https://me:pw@tiles.test/caps?apikey=s3cret", (r) => r.text()),
            31_000
        );
        expect(end).toContain("tiles.test/caps");
        expect(end).not.toMatch(/s3cret|pw/);
    });

    it("lets its caller give up, and says it was the caller", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn(() => new Promise(() => undefined))
        );
        const caller = new AbortController();
        const work = readBounded("/a", (r) => r.text(), { signal: caller.signal });
        caller.abort();
        expect(await endOf(work, 0)).toContain("AbortError");
    });

    it("leaves no timer behind", async () => {
        serve(() => "{}");
        await readBounded("/a", (r) => r.text());
        expect(vi.getTimerCount()).toBe(0);
    });
});
