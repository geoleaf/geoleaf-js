import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GUIDE, knowsAddress, recommend, type SourcesGuide } from "../guide/sources-guide.js";
import { createServerFactory } from "../server.js";
import { recommendSourcesTool } from "../tools/recommend-sources.js";
import { contextOn } from "./helpers.js";

type SourceEntry = SourcesGuide["entries"][number];

function entry(overrides: Partial<SourceEntry> & { id: string }): SourceEntry {
    return {
        kind: "endpoint",
        name: overrides.id,
        url: `https://example.org/${overrides.id}.geojson`,
        themes: ["boundaries"],
        extent: "france",
        official: false,
        level: "listed",
        listedBy: "geoleaf",
        ...overrides,
    };
}

describe("a period asked for", () => {
    it("keeps the sources that say they cover part of it", () => {
        const guide: SourcesGuide = {
            ...GUIDE_OF_TEST,
            entries: [
                entry({ id: "old", years: { from: 1950, to: 1965 } }),
                entry({ id: "fed", years: { from: 2016 } }),
                entry({ id: "silent" }),
            ],
        };
        const ids = (from: number, to: number) =>
            recommend(guide, { years: { from, to }, limit: 9 }, new Date("2026-12-27")).map(
                (r) => r.entry.id
            );
        expect(ids(1960, 2020)).toEqual(["fed", "old"]);
        expect(ids(1966, 2015)).toEqual([]);
        expect(ids(1900, 1950)).toEqual(["old"]);
    });

    it("gives the layer and the dates of live weather, observed and forecast", async () => {
        const out = await recommendSourcesTool.run(
            recommendSourcesTool.input.parse({ query: "pluie prévision météo" }),
            contextOn("/nowhere")
        );
        const text = JSON.stringify(out);
        expect(text).toContain('"layers":"GDPS_15km_Precip-Accum6h"');
        expect(text).toContain('"dates":{"from":"now+PT6H","to":"now+P5D","step":"PT6H"}');
        expect(text).toContain('"layers":"IMERG_Precipitation_Rate"');
    });

    it("finds a routing engine for a trip, with how to call it and what it receives", async () => {
        for (const args of [{ theme: "routing" }, { query: "itinéraire voiture" }]) {
            const out = await recommendSourcesTool.run(
                recommendSourcesTool.input.parse(args),
                contextOn("/nowhere")
            );
            const text = JSON.stringify(out);
            expect(text).toContain('"url":"https://brouter.de/brouter"');
            expect(text).toContain('"url":"https://valhalla1.openstreetmap.de/route"');
            // The usage ranks the engines, and says where the points of the trip go.
            const usages = text.match(/"usage":"(?:[^"\\]|\\.)*"/g) ?? [];
            expect(usages.filter((u) => u.includes("First choice"))).toHaveLength(1);
            expect(usages.filter((u) => u.includes("Second choice"))).toHaveLength(1);
            expect(usages.every((u) => u.includes("sent to this volunteer-run service"))).toBe(
                true
            );
        }
    });

    it("comes back with how set_timeline dates each source", async () => {
        const args = { query: "forêt", years: { from: 1990, to: 2020 } };
        const out = await recommendSourcesTool.run(
            recommendSourcesTool.input.parse(args),
            contextOn("/nowhere")
        );
        expect(JSON.stringify(out)).toContain("set_timeline, by: address");
        for (const e of GUIDE.entries.filter((g) => g.timeline === "address")) {
            if (e.format === "wms") expect(e.layers, e.id).toBeTruthy();
            else expect(e.url, e.id).toContain("{time}");
        }
        for (const e of GUIDE.entries.filter((g) => g.series !== undefined)) {
            expect(e.timeline, e.id).toBe("period");
        }
    });
});

const TRIED = entry({ id: "tried", level: "recommended", tried: "2026-12-15", official: true });

const GUIDE_OF_TEST: SourcesGuide = {
    measured: "2026-12-16",
    freshDays: 90,
    themes: ["boundaries", "statistics"],
    extents: ["france", "europe", "world"],
    list: { repo: "https://github.com/example/list", sha: "0".repeat(40), checked: "2026-12-14" },
    entries: [
        entry({ id: "listed-world", extent: "world" }),
        entry({ id: "unstated", extent: null, kind: "mcp_server" }),
        entry({ id: "official-eu", extent: "europe", official: true, level: "official" }),
        TRIED,
        entry({ id: "stats", themes: ["statistics"], level: "official", official: true }),
    ],
};

const DAY = new Date("2026-12-20T12:00:00Z");

/** The level of one source on a day, as `recommend` decides it. */
function levelOf(source: SourceEntry, day: Date) {
    const guide = { ...GUIDE_OF_TEST, entries: [source] };
    return recommend(guide, { limit: 1 }, day)[0]?.current;
}

describe("elevation tiles", () => {
    it("come with all that the dem of set_circuits asks, and say where they go", async () => {
        const out = await recommendSourcesTool.run(
            recommendSourcesTool.input.parse({ theme: "elevation", kind: "endpoint", limit: 25 }),
            contextOn("/nowhere")
        );
        const { sources } = (
            out as unknown as { data: { sources: Array<Record<string, unknown>> } }
        ).data;
        const tiles = sources.filter((s) => s["format"] === "raster-dem");
        expect(tiles.length).toBeGreaterThan(0);
        for (const tile of tiles) {
            expect(tile).toMatchObject({
                url: expect.stringMatching(/^https:.*\{z\}.*\{x\}.*\{y\}/),
                encoding: expect.stringMatching(/^(terrarium|mapbox)$/),
                maxZoom: expect.any(Number),
                attribution: expect.any(String),
                use: expect.stringContaining("set_circuits"),
            });
        }
    });
});

describe("the level of a source on the day of the call", () => {
    it("keeps a recommended source recommended up to the last day of the trial's freshness", () => {
        expect(levelOf(TRIED, new Date("2027-03-15T23:00:00Z"))).toEqual({ level: "recommended" });
    });

    it("drops a source whose trial is too old to the level below, and says when it was tried", () => {
        expect(levelOf(TRIED, new Date("2027-03-16T00:00:00Z"))).toEqual({
            level: "official",
            staleTrial: "2026-12-15",
        });
        expect(levelOf({ ...TRIED, official: false }, new Date("2028-01-01"))?.level).toBe(
            "listed"
        );
    });

    it("never calls recommended a source whose trial is dated after the day of the call", () => {
        expect(levelOf({ ...TRIED, tried: "2099-01-01" }, DAY)).toEqual({
            level: "official",
            staleTrial: "2099-01-01",
        });
    });

    it("never calls recommended a source without a trial date", () => {
        const { tried: _tried, ...untried } = TRIED;
        expect(levelOf(untried, DAY)?.level).toBe("official");
        expect(levelOf({ ...untried, official: false }, DAY)?.level).toBe("listed");
    });
});

describe("recommend", () => {
    it("orders by level, then by closeness of extent, an unstated extent last", () => {
        const ids = recommend(GUIDE_OF_TEST, { extent: "france", limit: 10 }, DAY).map(
            (r) => r.entry.id
        );
        expect(ids).toEqual(["tried", "stats", "official-eu", "listed-world", "unstated"]);
    });

    it("keeps only the sources that cover the extent asked for", () => {
        const ids = recommend(GUIDE_OF_TEST, { extent: "world", limit: 10 }, DAY).map(
            (r) => r.entry.id
        );
        expect(ids).toEqual(["listed-world", "unstated"]);
    });

    it("filters by theme and kind, and stops at the limit", () => {
        expect(
            recommend(GUIDE_OF_TEST, { theme: "statistics", limit: 10 }, DAY).map((r) => r.entry.id)
        ).toEqual(["stats"]);
        expect(
            recommend(GUIDE_OF_TEST, { kind: "mcp_server", limit: 10 }, DAY).map((r) => r.entry.id)
        ).toEqual(["unstated"]);
        expect(recommend(GUIDE_OF_TEST, { limit: 2 }, DAY)).toHaveLength(2);
    });

    it("searches words on name, keywords and themes, without case or accents, best match first", () => {
        const guide: SourcesGuide = {
            ...GUIDE_OF_TEST,
            entries: [
                entry({ id: "gares", keywords: ["gare", "fréquentation", "railway"] }),
                entry({ id: "conso", keywords: ["électricité", "consommation"] }),
                entry({ id: "both", keywords: ["électricité", "gare"], level: "listed" }),
                TRIED,
            ],
        };
        const ids = (query: string) =>
            recommend(guide, { query, limit: 10 }, DAY).map((r) => r.entry.id);
        // A plural meets its singular; accents and case do not matter.
        expect(ids("GARES").sort()).toEqual(["both", "gares"]);
        expect(ids("electricite").sort()).toEqual(["both", "conso"]);
        // Two words met rank before one, whatever the level.
        expect(ids("consommation électricité")[0]).toBe("conso");
        expect(ids("gare électricité")[0]).toBe("both");
        // A theme is a word too; a query no source answers returns nothing.
        expect(ids("boundaries")).toContain("tried");
        expect(ids("cyclones")).toEqual([]);
        // A short word meets only itself: "ga" is no prefix search.
        expect(ids("ga")).toEqual([]);
    });

    it("cuts a long query to its first words instead of reading it all", () => {
        const guide: SourcesGuide = {
            ...GUIDE_OF_TEST,
            entries: [entry({ id: "late", keywords: ["neuvième"] })],
        };
        const eight = "un deux trois quatre cinq six sept huit";
        expect(recommend(guide, { query: `${eight} neuvième`, limit: 5 }, DAY)).toEqual([]);
        expect(recommend(guide, { query: "neuvième", limit: 5 }, DAY)).toHaveLength(1);
    });

    it("ranks a stale trial at its fallen level, after the fresh official sources", () => {
        const first = recommend(
            GUIDE_OF_TEST,
            { extent: "france", limit: 1 },
            new Date("2027-06-01")
        )[0];
        expect(first?.entry.id).toBe("stats");
    });
});

describe("recommend_sources", () => {
    /** The latest trial of the shipped guide: the day its recommendations are all fresh. */
    const lastTrial = GUIDE.entries
        .map((e) => e.tried ?? "")
        .sort()
        .at(-1);

    afterEach(() => {
        vi.useRealTimers();
    });

    it("hands back licence and attribution for an endpoint, and the search order", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${lastTrial}T12:00:00Z`));
        const outcome = await recommendSourcesTool.run(
            { theme: "boundaries", extent: "france", kind: "endpoint", limit: 1 },
            contextOn("/nonexistent")
        );
        expect(outcome).toMatchObject({
            ok: true,
            data: {
                sources: [{ level: "recommended", kind: "endpoint" }],
                guide: { resource: "geoleaf://sources" },
            },
        });
        if (!outcome.ok) throw new Error("the call was refused");
        const first = (outcome.data as { sources: Array<Record<string, string>> }).sources[0];
        expect(first?.["licence"]).toBeTruthy();
        expect(first?.["attribution"]).toBeTruthy();
        expect(first?.["tried"]).toMatch(/^20\d{2}-\d{2}-\d{2}$/);
        expect(JSON.stringify(outcome)).toMatch(/never searches the web/);
    });

    it("notes a stale trial instead of a trial date, long after the guide was made", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2099-01-01T12:00:00Z"));
        const outcome = await recommendSourcesTool.run(
            { kind: "endpoint", limit: 30 },
            contextOn("/nonexistent")
        );
        const text = JSON.stringify(outcome);
        expect(text).not.toContain('"level":"recommended"');
        expect(text).toMatch(/"note":"tried 20\d{2}-\d{2}-\d{2}, too long ago to recommend it"/);
        expect(text).not.toMatch(/"tried":/);
    });

    it("marks an MCP server not tried as unverified, and leaves connecting it to the user", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date(`${lastTrial}T12:00:00Z`));
        const outcome = await recommendSourcesTool.run(
            { kind: "mcp_server", limit: 30 },
            contextOn("/nonexistent")
        );
        if (!outcome.ok) throw new Error("the call was refused");
        const data = outcome.data as {
            sources: Array<{ level: string; verified?: boolean }>;
            mcpServers?: string;
        };
        const levels = new Set(data.sources.map((x) => x.level));
        expect(levels.has("listed") && levels.has("recommended")).toBe(true);
        for (const x of data.sources) expect(x.verified).toBe(x.level === "recommended");
        expect(data.mcpServers).toMatch(/the user's decision/);
        expect(data.mcpServers).toMatch(/verified: false/);
    });

    it("says nothing of MCP servers when it lists none", async () => {
        const outcome = await recommendSourcesTool.run(
            { kind: "endpoint", limit: 5 },
            contextOn("/nonexistent")
        );
        if (!outcome.ok) throw new Error("the call was refused");
        expect(outcome.data).not.toHaveProperty("mcpServers");
        expect(JSON.stringify(outcome.data)).not.toContain('"verified"');
    });

    it("refuses a theme outside the guide's list, at the schema", () => {
        expect(recommendSourcesTool.input.safeParse({ theme: "everything" }).success).toBe(false);
        expect(recommendSourcesTool.input.safeParse({ limit: 31 }).success).toBe(false);
        expect(recommendSourcesTool.input.safeParse({ theme: GUIDE.themes[0] }).success).toBe(true);
    });
});

describe("the guide shipped with the package", () => {
    it("recommends only sources that carry a trial date, and lists each level", () => {
        for (const e of GUIDE.entries) {
            if (e.level === "recommended") expect(e.tried).toMatch(/^20\d{2}-\d{2}-\d{2}$/);
            if (e.listedBy === "list") expect(e.level).not.toBe("recommended");
        }
        const levels = new Set(GUIDE.entries.map((e) => e.level));
        expect([...levels].sort()).toEqual(["listed", "official", "recommended"]);
    });

    it("gives every endpoint a licence and an attribution, as add_layer requires", () => {
        for (const e of GUIDE.entries.filter((x) => x.kind === "endpoint")) {
            expect(e.licence, e.id).toBeTruthy();
            expect(e.attribution, e.id).toBeTruthy();
        }
    });

    it("files sources under the themes the demo profiles ask for", () => {
        for (const theme of ["transport", "energy", "environment", "tourism", "buildings", "risks"])
            expect(GUIDE.themes).toContain(theme);
        const ids = recommend(GUIDE, { query: "bâtiments hauteur", limit: 3 }, DAY).map(
            (r) => r.entry.id
        );
        expect(ids[0]).toBe("geoplateforme-wfs");
    });

    it("says of every French endpoint whether it covers the overseas departments", () => {
        for (const e of GUIDE.entries.filter((x) => x.kind === "endpoint" && x.extent === "france"))
            expect(typeof e.overseas, e.id).toBe("boolean");
    });

    it("knows the addresses of its endpoints, and no other", () => {
        expect(
            knowsAddress(GUIDE, "https://data.geopf.fr/wfs/ows?SERVICE=WFS&REQUEST=GetFeature")
        ).toBe(true);
        expect(knowsAddress(GUIDE, "https://tile.openstreetmap.org/3/4/2.png")).toBe(true);
        expect(knowsAddress(GUIDE, "https://example.org/data.geojson")).toBe(false);
        expect(knowsAddress(GUIDE, "not an address")).toBe(false);
    });
});

describe("recommend_sources over the protocol", () => {
    const closers: Array<() => Promise<void>> = [];
    afterEach(async () => {
        for (const close of closers.splice(0)) await close();
    });

    it("is listed read-only and answers a call", async () => {
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
        const handle = serveStdio(
            createServerFactory(
                { name: "t", version: "0" },
                [recommendSourcesTool],
                contextOn("/nonexistent"),
                "/nonexistent"
            ),
            { transport: serverSide }
        );
        const client = new Client({ name: "test", version: "0" });
        await client.connect(clientSide);
        closers.push(
            () => client.close(),
            () => handle.close()
        );
        const { tools } = await client.listTools();
        expect(tools[0]).toMatchObject({
            name: "recommend_sources",
            annotations: { readOnlyHint: true, openWorldHint: false },
        });
        const result = await client.callTool({
            name: "recommend_sources",
            arguments: { theme: "statistics", extent: "france", limit: 3 },
        });
        expect(result.isError).toBeFalsy();
        const data = result.structuredContent as { sources: Array<{ level: string }> };
        expect(data.sources.length).toBeGreaterThan(0);
    });
});
