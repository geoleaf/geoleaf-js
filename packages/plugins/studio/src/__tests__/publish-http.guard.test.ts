/*!
 * @geoleaf-plugins/studio — publishing over HTTP: same origin, no credential of its own
 * © 2026 Mattieu Pottier — MIT License
 *
 * The studio writes only under the folder the application reads its profiles from, on the page's
 * own origin, and adds nothing that authenticates: the server decides who may write, with what
 * already authenticates the page. Profiles served by another server are not published at all.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { httpTransport, publicationFolder } from "../adapters/publish-http.js";

const PAGE = "https://app.example.org/carto/index.html";

function configure(profilesBasePath?: string): void {
    vi.stubGlobal("GeoLeaf", {
        Config: {
            get: (key: string, fallback: unknown) =>
                key === "data.profilesBasePath" && profilesBasePath !== undefined
                    ? profilesBasePath
                    : fallback,
        },
    });
}

afterEach(() => vi.unstubAllGlobals());

describe("publicationFolder — where a profile may be written", () => {
    it("is the profile's folder under the page, by default and for a relative base", () => {
        configure();
        expect(publicationFolder("demo", PAGE)?.href).toBe(
            "https://app.example.org/carto/profiles/demo/"
        );
        configure("../shared/profiles/");
        expect(publicationFolder("demo", PAGE)?.href).toBe(
            "https://app.example.org/shared/profiles/demo/"
        );
        configure("https://app.example.org/profiles");
        expect(publicationFolder("demo", PAGE)?.href).toBe(
            "https://app.example.org/profiles/demo/"
        );
    });

    it("is none when the profiles come from another origin", () => {
        for (const base of [
            "https://cdn.example.org/profiles",
            "//cdn.example.org/profiles",
            "http://app.example.org/profiles",
        ]) {
            configure(base);
            expect(publicationFolder("demo", PAGE), base).toBeNull();
        }
    });
});

describe("httpTransport — the requests it sends", () => {
    it("writes under the folder, same origin, with no credential of its own", async () => {
        const calls: Array<{ url: string; init: RequestInit }> = [];
        vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
            calls.push({ url, init });
            return Promise.resolve(new Response(null, { status: 201 }));
        });
        configure();
        const folder = publicationFolder("demo", PAGE) as URL;
        const transport = httpTransport(folder);
        await transport.write("layers/a/data/a.geojson", new Uint8Array([1]), "application/json");
        await transport.remove("layers/a/data/old.geojson");

        expect(calls.map((c) => [c.init.method, c.url])).toEqual([
            ["PUT", "https://app.example.org/carto/profiles/demo/layers/a/data/a.geojson"],
            ["DELETE", "https://app.example.org/carto/profiles/demo/layers/a/data/old.geojson"],
        ]);
        for (const { init } of calls) {
            expect(init.credentials).toBe("same-origin");
            const headers = new Headers(init.headers);
            expect(headers.has("Authorization")).toBe(false);
            expect([...headers.keys()].map((k) => k.toLowerCase())).toEqual(
                init.method === "PUT" ? ["content-type"] : []
            );
        }
    });

    it("follows no redirection: a sign-in page answering 200 is not a file written", async () => {
        const modes: unknown[] = [];
        vi.stubGlobal("fetch", (_url: string, init: RequestInit) => {
            modes.push(init.redirect);
            return Promise.resolve(new Response(null, { status: 200 }));
        });
        configure();
        const transport = httpTransport(publicationFolder("demo", PAGE) as URL);
        await transport.read("profile.json");
        await transport.exists("profile.json");
        await transport.write("profile.json", new Uint8Array(), "application/json");
        await transport.remove("profile.json");
        expect(modes).toEqual(["error", "error", "error", "error"]);
    });

    it("says a refused write was refused", async () => {
        vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 403 })));
        configure();
        const transport = httpTransport(publicationFolder("demo", PAGE) as URL);
        expect(await transport.write("profile.json", new Uint8Array(), "application/json")).toBe(
            false
        );
        expect(await transport.remove("layers/a/data/a.geojson")).toBe(false);
    });
});
