/**
 * The boot's own log prints to the console what it records: redacted.
 *
 * It writes the console itself, beside the log's record. The record was redacted and the
 * console was not, so a boot message quoting an address with its key showed the key to
 * whoever opened the developer tools of a shared device.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import "../../src/app/app-namespace.js";

type AppLog = Record<"info" | "warn" | "error", (...args: unknown[]) => void>;
const appLog = (globalThis as unknown as { GeoLeaf: { _app: { AppLog: AppLog } } }).GeoLeaf._app
    .AppLog;

describe("AppLog — the console receives no raw secret", () => {
    afterEach(() => vi.restoreAllMocks());

    it.each(["info", "warn", "error"] as const)("%s redacts an address carrying a key", (level) => {
        const spy = vi.spyOn(console, level).mockImplementation(() => {});
        appLog[level]("fetch failed for https://tiles.example/v1?api_key=s3cr3t-value&z=3");
        const printed = spy.mock.calls.flat().join(" ");
        expect(printed).toContain("https://tiles.example/v1");
        expect(printed).not.toContain("s3cr3t-value");
    });
});
