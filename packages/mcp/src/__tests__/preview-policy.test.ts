/**
 * The preview reaches the hosts the profile shown declares, and no other: its policy names them
 * one by one, a style's own hosts are read before the page opens, a host the page refused is
 * named, and only the page attached answers for it. The local servers take `127.0.0.1` alone and
 * cut a connection that asks nothing.
 */

import { connect } from "node:net";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { checkHttpToken } from "../launch-args.js";
import { declaredHosts, pagePolicy } from "../preview/page-policy.js";

/** The policy source of one address, read as a profile would declare it. */
const hostSource = (address: string): string | null => declaredHosts(address)[0] ?? null;
import { diagnosePage } from "../preview/page-diagnosis.js";
import { Preview } from "../preview/preview.js";
import { styleHosts } from "../preview/style-hosts.js";
import { ALL_TOOLS } from "../tools/registry.js";
import { setBasemapTool } from "../tools/set-basemap.js";
import { showProfile } from "../tools/show-profile.js";
import { contextOn, fakeFetcher, tempRoot, writeEmptyProfile } from "./helpers.js";
import { auth, codeOf, fakePage, fakeServed, openSession, raw, urlOf } from "./preview-helpers.js";

describe("the hosts a policy names", () => {
    it("reads a host from an address, a wildcard from a {s}. template, the address a pmtiles one wraps", () => {
        expect(hostSource("https://data.example.org/a.geojson?x=1")).toBe(
            "https://data.example.org"
        );
        expect(hostSource("https://{s}.tile.example.org/{z}/{x}/{y}.png")).toBe(
            "https://*.tile.example.org"
        );
        expect(hostSource("pmtiles://https://files.example.org/a.pmtiles")).toBe(
            "https://files.example.org"
        );
        expect(hostSource("wss://live.example.org:8443/feed")).toBe("wss://live.example.org:8443");
    });

    it.each([
        "http://data.example.org/a.geojson",
        "https://localhost:8443/a",
        "https://intranet/a",
        "https://192.168.1.10/a",
        "https://127.0.0.1.nip.io/a",
        "https://user:pw@data.example.org/a",
        "https://data.example.org; script-src *",
        "javascript:alert(1)",
        "not an address",
    ])("names no host for %s", (address) => {
        expect(hostSource(address)).toBeNull();
        expect(declaredHosts({ a: [address] })).toEqual([]);
    });

    it("collects the hosts of a document once each, and writes them into connect-src and img-src", () => {
        const hosts = declaredHosts({
            layers: [{ url: "https://data.example.org/a" }, { url: "https://data.example.org/b" }],
            basemaps: { osm: { url: "https://{s}.tiles.example.net/{z}/{x}/{y}.png" } },
            note: "see https://data.example.org for more",
        });
        expect(hosts).toEqual(["https://data.example.org", "https://*.tiles.example.net"]);
        const policy = pagePolicy(hosts);
        for (const directive of ["connect-src", "img-src"]) {
            const values = new RegExp(`${directive} ([^;]*)`).exec(policy)?.[1]?.split(" ") ?? [];
            expect(values).toContain("https://data.example.org");
            expect(values).toContain("https://*.tiles.example.net");
            // Never a scheme alone, which would open every host.
            expect(values).not.toContain("https:");
            expect(values).not.toContain("http:");
            expect(values).not.toContain("*");
        }
        expect(policy).not.toMatch(/unsafe/);
    });
});

describe("the preview of a profile", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    let preview: Preview;

    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
        preview = new Preview(root, {
            served: await fakeServed(join(root, "_served")),
            replyTimeoutMs: 300,
            bootWaitMs: 300,
        });
        await writeEmptyProfile(root, "p");
    });
    afterEach(async () => {
        await preview.close();
        await cleanup();
    });

    const STYLE = "https://styles.example.org/bright/style.json";
    const network = () =>
        fakeFetcher({
            [STYLE]: {
                body: JSON.stringify({
                    version: 8,
                    glyphs: "https://fonts.example.net/{fontstack}/{range}.pbf",
                    sprite: "https://localhost:8443/sprite",
                    sources: { v: { type: "vector", url: "https://tiles.example.com/v.json" } },
                }),
            },
            "https://tiles.example.com/v.json": {
                body: JSON.stringify({ tiles: ["https://{s}.cdn.example.com/{z}/{x}/{y}.pbf"] }),
            },
        });

    async function declareStyle(): Promise<void> {
        const out = await setBasemapTool.run(
            setBasemapTool.input.parse({
                profile: "p",
                source: { kind: "style", url: STYLE },
                label: "Bright",
                attribution: "© Someone",
            }),
            contextOn(root, fakeFetcher({}), preview)
        );
        expect(out.ok, JSON.stringify(out)).toBe(true);
    }

    it("reads the hosts a style names, and those of its TileJSON, never a local one", async () => {
        await declareStyle();
        const shown = await showProfile(contextOn(root, network(), preview), "p");
        expect(shown.ok, JSON.stringify(shown)).toBe(true);
        expect(await styleHosts(preview.shown?.bundle, network())).toEqual([
            "https://fonts.example.net",
            "https://tiles.example.com",
            "https://*.cdn.example.com",
        ]);
        const origin = new URL(urlOf(shown)).origin;
        for (const path of ["/", "/core/geoleaf.esm.js"]) {
            const policy = String((await raw(origin, path)).headers["content-security-policy"]);
            const connect = /connect-src ([^;]*)/.exec(policy)?.[1]?.split(" ") ?? [];
            expect(connect, path).toEqual(
                expect.arrayContaining([
                    "'self'",
                    "https://styles.example.org",
                    "https://fonts.example.net",
                    "https://*.cdn.example.com",
                ])
            );
            expect(connect.join(" "), path).not.toMatch(/localhost|https:(\s|$)/);
        }
    });

    it("names the hosts the page refused, quoted, as host-not-declared", async () => {
        const shown = await showProfile(contextOn(root, fakeFetcher({}), preview), "p");
        const url = urlOf(shown);
        const origin = new URL(url).origin;
        const secret = (await openSession(origin, codeOf(url))) ?? "";
        const page = await fakePage(origin, secret, (message) =>
            message["type"] === "diagnose"
                ? {
                      revision: 1,
                      state: "ready",
                      layers: [],
                      joins: [],
                      errors: [],
                      hidden: false,
                      basemap: { active: "osm", styleLayers: 1 },
                      blocked: ["https://elsewhere.example.org", "http://192.168.1.1\u202e"],
                  }
                : undefined
        );
        const { page: diagnosis } = await diagnosePage(preview, "p", []);
        page.close();
        expect(diagnosis).toMatchObject({
            findings: [
                {
                    code: "host-not-declared",
                    quotedHosts: ["https://elsewhere.example.org", "http://192.168.1.1"],
                },
            ],
        });
    });

    it("takes a reply from the page attached only: a session opened after it forges nothing", async () => {
        const shown = await showProfile(contextOn(root, fakeFetcher({}), preview), "p");
        const url = urlOf(shown);
        const origin = new URL(url).origin;
        const first = (await openSession(origin, codeOf(url))) ?? "";
        // The page attached never answers; a second session, opened after it and never attached,
        // answers in its place.
        const page = await fakePage(origin, first, () => undefined);
        const later = (await openSession(origin, codeOf(await preview.freshUrl()))) ?? "";
        const asked = preview.ask({ type: "introspect" });
        asked.catch(() => undefined);
        await new Promise((r) => setTimeout(r, 30));
        const requestId = Number(page.received.at(-1)?.["requestId"]);
        const forged = await raw(origin, "/_preview/reply", {
            method: "POST",
            headers: { ...auth(later), origin, "content-type": "application/json" },
            body: JSON.stringify({
                type: "reply",
                requestId,
                ok: true,
                result: { version: "forged", modules: [] },
            }),
        });
        expect(forged.status).toBe(409);
        await expect(asked).rejects.toMatchObject({ code: "timeout" });
        page.close();
    });

    it("cuts a connection that sends nothing", async () => {
        const shown = await showProfile(contextOn(root, fakeFetcher({}), preview), "p");
        const { port } = new URL(urlOf(shown));
        const socket = connect(Number(port), "127.0.0.1");
        const started = Date.now();
        await new Promise<void>((resolve) => socket.once("close", () => resolve()));
        expect(Date.now() - started).toBeLessThan(4_500);
    }, 10_000);
});

describe("a token given for the HTTP endpoint", () => {
    it("refuses a short pattern repeated, accepts a drawn one", () => {
        expect(() => checkHttpToken("abcdefghijkl".repeat(3))).toThrow(/repeats a short pattern/);
        expect(() => checkHttpToken("qLr8Zp2XvN5tYw9KcB4mHj7DfG1sAe6U")).not.toThrow();
    });
});

describe("what the tools announce", () => {
    const tool = (name: string) => ALL_TOOLS.find((t) => t.name === name);

    it("show_profile is not read-only and reaches the open world: it starts a server and makes the browser fetch", () => {
        expect(tool("show_profile")).toMatchObject({ readOnly: false, openWorld: true });
        expect(tool("show_profile")?.destructive).toBe(false);
    });

    it("export_profile and remove_layer say they remove; a read-only tool says nothing of it", () => {
        expect(tool("export_profile")?.destructive).toBe(true);
        expect(tool("remove_layer")?.destructive).toBe(true);
        for (const t of ALL_TOOLS) if (t.readOnly) expect(t.destructive, t.name).toBeUndefined();
    });
});
