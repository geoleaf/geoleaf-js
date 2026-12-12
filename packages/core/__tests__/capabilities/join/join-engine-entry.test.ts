/**
 * The join capability end to end, below the loader: a declared table is read, joined, and the
 * report leaves through its three channels — the event, the console, the per-layer store.
 *
 * `fetch` is stubbed with synthetic tables; no source is reached.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { JoinDeclaration, JoinReport } from "../../../src/contracts/join.contract.js";
import {
    enrichWithJoin,
    enrichWithJoinNow,
} from "../../../src/capabilities/join/join-engine-entry.js";
import { readJoinReport } from "../../../src/capabilities/join/report-store.js";
import { Join } from "../../../src/api/geoleaf.join.js";
import { Log } from "../../../src/utils/log/index.js";

const fetchMock = vi.fn<typeof fetch>();
const reports: JoinReport[] = [];
const onReport = (e: Event) => reports.push((e as CustomEvent<JoinReport>).detail);

const DECL: JoinDeclaration = {
    table: { url: "https://example.test/rates.csv", format: "csv" },
    on: { feature: "code", table: "GEO" },
    fields: { rate: { column: "VAL", type: "number" } },
};

const collection = (...codes: string[]) => ({
    type: "FeatureCollection",
    features: codes.map((code) => ({ type: "Feature", geometry: null, properties: { code } })),
});

const rates = (data: ReturnType<typeof collection>) =>
    data.features.map((f) => (f.properties as Record<string, unknown>)["rate"]);

let layer = 0;
let id = "";

beforeEach(() => {
    id = `layer-${++layer}`;
    reports.length = 0;
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    document.addEventListener("geoleaf:join:report", onReport);
});

afterEach(() => {
    document.removeEventListener("geoleaf:join:report", onReport);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("enrichWithJoin — a table that reads", () => {
    it("joins, emits the report once, keeps it for later readers", async () => {
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n01001,12.5\n01002,3\nFR,9\n"));
        const data = collection("01001", "01002");

        await enrichWithJoin(data, { join: DECL }, id, "load");

        expect(rates(data)).toEqual([12.5, 3]);
        expect(reports).toHaveLength(1);
        expect(reports[0]).toMatchObject({
            layerId: id,
            status: "complete",
            rowsRead: 3,
            rowsSelected: 3,
            joined: 2,
            rowsWithoutFeature: { count: 1, sample: ["FR"] },
        });
        expect(Join.getReport(id)).toEqual(reports[0]);
    });

    it("hands out a COPY of the kept report: a reader cannot rewrite it", async () => {
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1,2\n"));
        await enrichWithJoin(collection("1"), { join: DECL }, id, "load");
        const copy = Join.getReport(id)!;
        copy.status = "empty";
        expect(readJoinReport(id)?.status).toBe("complete");
    });

    it("answers null for a layer no join ran for", () => {
        expect(Join.getReport("never-joined")).toBeNull();
    });

    it("logs a complete join at info level, anything else at warn level", async () => {
        const info = vi.spyOn(Log, "info");
        const warn = vi.spyOn(Log, "warn");
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1,2\n"));
        await enrichWithJoin(collection("1"), { join: DECL }, id, "load");
        expect(info).toHaveBeenCalledWith(expect.stringContaining("complete"));
        expect(warn).not.toHaveBeenCalled();

        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1,2\n"));
        await enrichWithJoin(collection("1", "2"), { join: DECL }, `${id}-b`, "load");
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("partial"), expect.anything());
    });

    it("🛑 an `empty` join quotes keys of both sides, so the difference of form shows", async () => {
        const warn = vi.spyOn(Log, "warn");
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1001,1\n1002,2\n"));
        await enrichWithJoin(collection("01001", "01002"), { join: DECL }, id, "load");
        expect(reports[0]?.status).toBe("empty");
        const message = String(warn.mock.calls[0]?.[0]);
        expect(message).toContain("01001");
        expect(message).toContain("1001");
        expect(message).toContain("join.keys");
    });
});

describe("enrichWithJoin — the table is read once per load", () => {
    it("re-uses the table on an offline re-read and an OGC refresh, reads it again on a load", async () => {
        fetchMock.mockImplementation(async () => new Response("GEO,VAL\n1,2\n"));
        await enrichWithJoin(collection("1"), { join: DECL }, id, "load");
        await enrichWithJoin(collection("1"), { join: DECL }, id, "refresh");
        await enrichWithJoin(collection("1"), { join: DECL }, id, "reread");
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(reports).toHaveLength(3);

        await enrichWithJoin(collection("1"), { join: DECL }, id, "load");
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("joins the refreshed features with the table already read", async () => {
        fetchMock.mockImplementation(async () => new Response("GEO,VAL\n1,2\n3,4\n"));
        await enrichWithJoin(collection("1"), { join: DECL }, id, "load");
        const refreshed = collection("3");
        await enrichWithJoin(refreshed, { join: DECL }, id, "refresh");
        expect(rates(refreshed)).toEqual([4]);
    });

    it("reads again after a failed read — a failure is not kept", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
        await enrichWithJoin(collection("1"), { join: DECL }, id, "load");
        fetchMock.mockResolvedValueOnce(new Response("GEO,VAL\n1,2\n"));
        await enrichWithJoin(collection("1"), { join: DECL }, id, "refresh");
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(reports.map((r) => r.status)).toEqual(["table-unavailable", "complete"]);
    });
});

describe("enrichWithJoin — a table that does not read never blocks the layer", () => {
    it.each([
        ["network", () => fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))],
        ["http-status", () => fetchMock.mockResolvedValue(new Response("", { status: 503 }))],
        ["missing-columns", () => fetchMock.mockResolvedValue(new Response("<html>quota</html>"))],
        ["format", () => fetchMock.mockResolvedValue(new Response("{oops"))],
    ])("🛑 `%s` → `table-unavailable`, features drawn with null values", async (cause, arrange) => {
        arrange();
        const json = cause === "format";
        const decl: JoinDeclaration = json
            ? { ...DECL, table: { ...DECL.table, format: "json" } }
            : DECL;
        const data = collection("1", "2");

        await enrichWithJoin(data, { join: decl }, id, "load");

        expect(rates(data)).toEqual([null, null]);
        expect(reports[0]).toMatchObject({
            status: "table-unavailable",
            cause,
            featuresWithoutRow: { count: 2, sample: [] },
        });
    });

    it("🛑 a refused URL gives `url`, and no request leaves", async () => {
        const decl = { ...DECL, table: { ...DECL.table, url: "javascript:alert(1)" } };
        await enrichWithJoin(collection("1"), { join: decl }, id, "load");
        expect(fetchMock).not.toHaveBeenCalled();
        expect(reports[0]).toMatchObject({ status: "table-unavailable", cause: "url" });
    });

    it("an incomplete declaration is reported, never thrown", async () => {
        await enrichWithJoin(collection("1"), { join: { table: { url: "x" } } }, id, "load");
        expect(fetchMock).not.toHaveBeenCalled();
        expect(reports[0]).toMatchObject({ status: "table-unavailable", cause: "format" });
    });

    it("a table over its row limit gives `limit`", async () => {
        fetchMock.mockResolvedValue(new Response("GEO,VAL\n1,1\n2,2\n3,3\n"));
        const decl = { ...DECL, table: { ...DECL.table, limits: { maxRows: 2 } } };
        await enrichWithJoin(collection("1"), { join: decl }, id, "load");
        expect(reports[0]).toMatchObject({ status: "table-unavailable", cause: "limit" });
    });
});

describe("enrichWithJoin — a declared correspondence table", () => {
    const RECODE_URL = "https://example.test/recode.csv";
    const RECODED: JoinDeclaration = {
        ...DECL,
        recode: { table: { url: RECODE_URL, format: "csv" }, from: "OLD", to: "NEW" },
    };

    /** The table of the new vintage, and the correspondence table, routed by URL. */
    function route(recode: () => Response | Promise<Response>) {
        fetchMock.mockImplementation(async (input) =>
            String(input) === RECODE_URL ? recode() : new Response("GEO,VAL\nB1,10\nB2,20\n")
        );
    }

    const recodeCalls = () => fetchMock.mock.calls.filter(([url]) => String(url) === RECODE_URL);

    it("🛑 reads it beside the table: a whole vintage gap joins, and the report counts it", async () => {
        route(() => new Response("OLD,NEW\nA1,B1\nA2,B2\n"));
        const data = collection("A1", "A2");

        await enrichWithJoin(data, { join: RECODED }, id, "load");

        expect(rates(data)).toEqual([10, 20]);
        expect(reports[0]).toMatchObject({
            status: "complete",
            recode: { status: "applied", rowsRead: 2, recoded: 2 },
        });
    });

    it("🛑 a correspondence table that does not read: the join goes on, and says why", async () => {
        const warn = vi.spyOn(Log, "warn");
        route(() => new Response("", { status: 404 }));
        const data = collection("A1", "B2");

        await enrichWithJoin(data, { join: RECODED }, id, "load");

        expect(rates(data)).toEqual([null, 20]);
        expect(reports[0]).toMatchObject({
            status: "partial",
            recode: { status: "unavailable", cause: "http-status", recoded: 0 },
        });
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining("recode table unavailable (http-status)"),
            expect.anything()
        );
    });

    it("warns even when every feature joined without it: the next vintage may need it", async () => {
        const warn = vi.spyOn(Log, "warn");
        route(() => Promise.reject(new TypeError("Failed to fetch")));
        await enrichWithJoin(collection("B1"), { join: RECODED }, id, "load");
        expect(reports[0]).toMatchObject({ status: "complete", recode: { cause: "network" } });
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("complete"), expect.anything());
    });

    it("reads it again on the next refresh after a failure — a failure is not kept", async () => {
        route(() => new Response("", { status: 503 }));
        await enrichWithJoin(collection("A1"), { join: RECODED }, id, "load");
        route(() => new Response("OLD,NEW\nA1,B1\n"));
        const data = collection("A1");
        await enrichWithJoin(data, { join: RECODED }, id, "refresh");
        expect(recodeCalls()).toHaveLength(2);
        expect(rates(data)).toEqual([10]);
    });

    it("re-uses it, like the table, on a refresh after a read that succeeded", async () => {
        route(() => new Response("OLD,NEW\nA1,B1\n"));
        await enrichWithJoin(collection("A1"), { join: RECODED }, id, "load");
        await enrichWithJoin(collection("A1"), { join: RECODED }, id, "refresh");
        expect(recodeCalls()).toHaveLength(1);
    });

    it("joins a synchronous write through it, once both tables are held", async () => {
        route(() => new Response("OLD,NEW\nA1,B1\n"));
        await enrichWithJoin(collection("A1"), { join: RECODED }, id, "load");
        const written = collection("A1", "B2");
        expect(enrichWithJoinNow(written, { join: RECODED }, id, "replace")).toBe(true);
        expect(rates(written)).toEqual([10, 20]);
    });

    it("does not join a synchronous write held for another correspondence table", async () => {
        route(() => new Response("OLD,NEW\nA1,B1\n"));
        await enrichWithJoin(collection("A1"), { join: RECODED }, id, "load");
        const other = {
            ...RECODED,
            recode: {
                ...RECODED.recode!,
                table: { url: "https://example.test/other.csv", format: "csv" as const },
            },
        };
        expect(enrichWithJoinNow(collection("A1"), { join: other }, id, "replace")).toBe(false);
        expect(enrichWithJoinNow(collection("A1"), { join: DECL }, id, "replace")).toBe(false);
    });

    it("an incomplete recode block is reported as unavailable, never thrown", async () => {
        route(() => new Response("OLD,NEW\nA1,B1\n"));
        const decl = {
            ...DECL,
            recode: { table: { url: RECODE_URL } },
        } as unknown as JoinDeclaration;
        await enrichWithJoin(collection("B1"), { join: decl }, id, "load");
        expect(recodeCalls()).toHaveLength(0);
        expect(reports[0]).toMatchObject({
            status: "complete",
            recode: { status: "unavailable", cause: "format" },
        });
    });

    it("a correspondence table without its columns gives `missing-columns`", async () => {
        route(() => new Response("FROM,TO\nA1,B1\n"));
        await enrichWithJoin(collection("A1"), { join: RECODED }, id, "load");
        expect(reports[0]).toMatchObject({
            status: "empty",
            recode: { status: "unavailable", cause: "missing-columns" },
        });
    });
});
