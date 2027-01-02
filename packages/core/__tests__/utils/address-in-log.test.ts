/**
 * address-in-log.test.ts — the key of a map service never reaches the log, whichever way the line
 * is written: in a text, or as a member of the error handed to the console.
 */
import { inspect } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyHillshadeBasemap } from "../../src/kernel/basemaps/hillshade.js";
import { buildImageSourceSpec } from "../../src/kernel/basemaps/image-source.js";
import { buildWmsUrl, resolveWmtsTilesUrl } from "../../src/kernel/basemaps/wmts-resolver.js";
import { Log } from "../../src/utils/log/index.js";
import { ensureGeoLeaf } from "../../src/utils/general/geoleaf-global.js";
import { ensureProfileSpriteInjectedSync } from "../../src/utils/loaders/profile-sprite-loader.js";

// An apostrophe is a character `encodeURIComponent` leaves as it is.
const KEY = "s3cret'tail9";
const CAPS = "https://tiles.test/caps";
const XML = `<Capabilities xmlns:ows="http://www.opengis.net/ows/1.1"><Contents><Layer>
<ows:Identifier>a</ows:Identifier><Format>image/png</Format>
<TileMatrixSetLink><TileMatrixSet>PM</TileMatrixSet></TileMatrixSetLink>
<ResourceURL format="image/png" resourceType="tile" template="https://tiles.test/{TileMatrix}/{TileCol}/{TileRow}.png?apikey=s3cret"/>
</Layer><TileMatrixSet><ows:Identifier>PM</ows:Identifier>
<ows:SupportedCRS>urn:ogc:def:crs:EPSG::3857</ows:SupportedCRS></TileMatrixSet></Contents></Capabilities>`;

let lines: unknown[][];
const silent = (): Promise<never> => new Promise(() => undefined);
/** A WMTS basemap with its key; a fresh layer each time, the answers being kept. */
const wmts = (getCapabilitiesUrl: string, layer: string) =>
    ({ apiKey: KEY, wmts: { getCapabilitiesUrl, layer } }) as never;

beforeEach(() => {
    vi.useFakeTimers();
    lines = [];
    for (const level of ["debug", "info", "log", "warn", "error"] as const) {
        vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void lines.push(args));
    }
    Log.setLevel("debug");
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Log.setLevel("info");
});

const CASES: readonly [name: string, act: () => unknown][] = [
    ["a WMTS address refused", () => resolveWmtsTilesUrl(wmts("ftp://tiles.test/caps", "a"))],
    [
        "a WMTS service that stays silent",
        () => {
            vi.stubGlobal("fetch", vi.fn(silent));
            return resolveWmtsTilesUrl(wmts(CAPS, "silent"));
        },
    ],
    [
        "a WMTS service read, then served from what was kept",
        async () => {
            vi.stubGlobal(
                "fetch",
                vi.fn(async () => new Response(XML))
            );
            expect(await resolveWmtsTilesUrl(wmts(CAPS, "a"))).toContain("s3cret");
            await resolveWmtsTilesUrl(wmts(CAPS, "a"));
        },
    ],
    [
        "a WMS address refused",
        () => buildWmsUrl({ wms: { url: "ftp://t.test/?key=s3cret", layers: "a" } } as never),
    ],
    [
        "an image refused",
        () =>
            buildImageSourceSpec(
                {
                    imageSource: { url: "ftp://t.test/a.png?token=s3cret" },
                } as never,
                "source",
                "layer"
            ),
    ],
    [
        "a relief refused",
        () =>
            applyHillshadeBasemap(
                {} as never,
                {
                    hillshade: { demUrl: "ftp://t.test/?key=s3cret" },
                } as never
            ),
    ],
    [
        "a sprite that stays silent",
        () => {
            vi.stubGlobal("fetch", vi.fn(silent));
            const spriteUrl = "https://sprites.test/a.svg?token=s3cret";
            Object.assign(ensureGeoLeaf(), { Taxonomy: { getIcons: () => ({ spriteUrl }) } });
            return ensureProfileSpriteInjectedSync();
        },
    ],
];

it.each(CASES)("keeps the key out of the log: %s", async (_name, act) => {
    const done = Promise.resolve(act());
    await vi.advanceTimersByTimeAsync(31_000);
    await done;
    expect(lines.length).toBeGreaterThan(0);
    // `inspect` shows what a console does: the message, and every member of an error.
    expect(inspect(lines, { depth: 6 })).not.toMatch(/s3cret|tail9/);
});
