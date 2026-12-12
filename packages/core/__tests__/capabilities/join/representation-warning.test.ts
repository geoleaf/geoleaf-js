/**
 * The representation warning — classes on a raw count are the classic choropleth error: a large
 * territory looks important because it is large. Said in the console and in the layer's join
 * report, never blocking, and kept across the reports a refresh rewrites.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { JoinReport } from "../../../src/contracts/join.contract.js";
import { resolveStyleClasses } from "../../../src/capabilities/join/classes-entry.js";
import {
    buildUnavailableReport,
    publishJoinReport,
} from "../../../src/capabilities/join/join-report.js";
import { readJoinReport } from "../../../src/capabilities/join/report-store.js";
import { Log } from "../../../src/utils/log/index.js";

const classesOn = (field: string) => ({
    field,
    method: "quantile",
    count: 2,
    colors: ["#ffffff", "#000000"],
});
const defWith = (kind?: "rate" | "count") => ({
    join: { fields: { pop: { column: "P", type: "number", ...(kind && { kind }) } } },
});
const features = [1, 2, 3, 4].map((pop) => ({ properties: { pop, area: pop * 2 } }));

const reports: JoinReport[] = [];
const onReport = (e: Event) => reports.push((e as CustomEvent<JoinReport>).detail);
let warn: ReturnType<typeof vi.spyOn>;
let layer = 0;
let id = "";

beforeEach(() => {
    id = `warned-${++layer}`;
    reports.length = 0;
    document.addEventListener("geoleaf:join:report", onReport);
    warn = vi.spyOn(Log, "warn").mockImplementation(() => {});
    vi.spyOn(Log, "info").mockImplementation(() => {});
    publishJoinReport(buildUnavailableReport(id, "network", 4));
    reports.length = 0;
    warn.mockClear();
});

afterEach(() => {
    document.removeEventListener("geoleaf:join:report", onReport);
    vi.restoreAllMocks();
});

describe("representation warning", () => {
    it("🛑 says classes on a raw count, in the console and in the report — and still draws", () => {
        const resolved = resolveStyleClasses(id, classesOn("pop"), features, defWith("count"));
        expect(resolved?.rules.length).toBeGreaterThan(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("raw count"));
        expect(readJoinReport(id)?.representationWarning).toEqual({
            code: "count-field",
            field: "pop",
        });
        expect(reports.at(-1)?.representationWarning?.code).toBe("count-field");
    });

    it("points to the style key that draws a count honestly", () => {
        resolveStyleClasses(id, classesOn("pop"), features, defWith("count"));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('"proportional" block'));
    });

    it("says a classified joined field that declares no kind", () => {
        resolveStyleClasses(id, classesOn("pop"), features, defWith());
        expect(readJoinReport(id)?.representationWarning?.code).toBe("kind-missing");
    });

    it("says nothing for a rate", () => {
        resolveStyleClasses(id, classesOn("pop"), features, defWith("rate"));
        expect(warn).not.toHaveBeenCalled();
        expect(readJoinReport(id)?.representationWarning).toBeUndefined();
        expect(reports).toHaveLength(0);
    });

    it("says nothing for a field the GeoJSON carries — nothing declares what it counts", () => {
        resolveStyleClasses(id, classesOn("area"), features, defWith("count"));
        expect(readJoinReport(id)?.representationWarning).toBeUndefined();
    });

    it("is kept in the report a refresh rewrites", () => {
        resolveStyleClasses(id, classesOn("pop"), features, defWith("count"));
        publishJoinReport(buildUnavailableReport(id, "network", 4));
        expect(reports.at(-1)?.representationWarning?.code).toBe("count-field");
        expect(readJoinReport(id)?.representationWarning?.code).toBe("count-field");
    });

    it("is cleared when the layer switches to a style that raises none", () => {
        resolveStyleClasses(id, classesOn("pop"), features, defWith("count"));
        resolveStyleClasses(id, classesOn("area"), features, defWith("count"));
        expect(readJoinReport(id)?.representationWarning).toBeUndefined();
        expect(reports.at(-1)?.representationWarning).toBeUndefined();
    });
});
