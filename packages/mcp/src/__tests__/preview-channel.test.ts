/**
 * The preview server under attack: a page of another origin, a rebound host, a missing, forged or
 * spent code, a hostile or giant message. Every refusal comes before the body is read, and the
 * state stays as it was. The threats are the preview's: a page that would drive the local server,
 * a session secret that would leak, a message that would corrupt the server.
 */

import { mkdir, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PreviewAccess, fromForeignPage } from "../preview/access.js";
import { MAX_MESSAGE_BYTES, parsePageMessage } from "../preview/messages.js";
import { Preview } from "../preview/preview.js";
import { tempRoot } from "./helpers.js";
import { auth, codeOf, fakePage, fakeServed, openSession, raw } from "./preview-helpers.js";

const PROFILE = { id: "demo", profile: { id: "demo" }, bundle: {}, needs: [] };

describe("the preview server", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    let preview: Preview;
    let origin: string;
    let code: string;

    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
        const served = await fakeServed(join(root, "_served"));
        preview = new Preview(root, { served, replyTimeoutMs: 500, bootWaitMs: 500 });
        const url = await preview.freshUrl();
        origin = new URL(url).origin;
        code = codeOf(url);
    });
    afterEach(async () => {
        await preview.close();
        await cleanup();
    });

    it("listens on the loopback address only", () => {
        expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    });

    it("refuses a rebound Host on every route, before anything else", async () => {
        for (const path of ["/", "/core/geoleaf.esm.js", "/_preview/profile", "/_preview/open"]) {
            const res = await raw(origin, path, { headers: { host: "evil.test" } });
            expect(res.status, path).toBe(403);
        }
        // The code was not spent by the refused opening.
        expect(await openSession(origin, code)).not.toBeNull();
    });

    it("refuses a page of another origin before reading its body", async () => {
        const foreign = await raw(origin, "/_preview/open", {
            method: "POST",
            headers: { origin: "https://evil.test", "content-type": "application/json" },
            body: JSON.stringify({ code }),
        });
        expect(foreign.status).toBe(403);
        const crossSite = await raw(origin, "/_preview/open", {
            method: "POST",
            headers: { "sec-fetch-site": "cross-site", "content-type": "application/json" },
            body: JSON.stringify({ code }),
        });
        expect(crossSite.status).toBe(403);
        // Refused before the body was read: the code still opens a session.
        expect(await openSession(origin, code)).not.toBeNull();
    });

    it("trades a code once, for a secret in the body and never a cookie", async () => {
        const res = await raw(origin, "/_preview/open", {
            method: "POST",
            headers: { origin, "content-type": "application/json" },
            body: JSON.stringify({ code }),
        });
        expect(res.status).toBe(200);
        // A cookie of 127.0.0.1 would go to every local server, whatever its port.
        expect(res.headers["set-cookie"]).toBeUndefined();
        expect(res.headers["cache-control"]).toBe("no-store");
        const secret = String((JSON.parse(res.body) as { session: unknown }).session);
        expect(secret).toMatch(/^[\w-]{22}$/);
        expect(secret).not.toBe(code);
        expect(await openSession(origin, code)).toBeNull();
    });

    it("refuses an absent or forged code, and a request without a session", async () => {
        expect(await openSession(origin, "")).toBeNull();
        expect(await openSession(origin, "A".repeat(22))).toBeNull();
        const secret = (await openSession(origin, code)) ?? "";
        const port = new URL(origin).port;
        for (const headers of [
            {},
            auth("A".repeat(22)),
            { authorization: secret },
            { authorization: `Basic ${secret}` },
            // The secret as a cookie, as the browser would send it to any port: not a session.
            { cookie: `geoleaf_preview_${port}=${secret}` },
        ]) {
            expect((await raw(origin, "/_preview/profile", { headers })).status).toBe(403);
            expect((await raw(origin, "/_preview/events", { headers })).status).toBe(403);
            expect((await raw(origin, "/_preview/reply", { method: "POST", headers })).status).toBe(
                403
            );
        }
        expect(preview.connected).toBe(false);
    });

    it("serves the profile shown, and its data files under the data key only", async () => {
        const secret = (await openSession(origin, code)) ?? "";
        const headers = auth(secret);
        expect((await raw(origin, "/_preview/profile", { headers })).status).toBe(404);
        await mkdir(join(root, "demo", "layers", "a", "data"), { recursive: true });
        await writeFile(join(root, "demo", "layers", "a", "data", "a.geojson"), "{}", "utf8");
        await writeFile(join(root, "secret.txt"), "secret", "utf8");
        // Another profile of the folder, on disk: the session reads the one shown, not its neighbours.
        await mkdir(join(root, "other"), { recursive: true });
        await writeFile(join(root, "other", "profile.json"), "{}", "utf8");
        await symlink(
            join(root, "secret.txt"),
            join(root, "demo", "layers", "a", "data", "l.geojson")
        );
        await preview.show(PROFILE);
        const shown = await raw(origin, "/_preview/profile", { headers });
        expect(shown.status).toBe(200);
        const body = JSON.parse(shown.body) as { dataBase: string };
        expect(body).toMatchObject({ id: "demo", revision: 1, served: expect.any(Array) });
        const base = body.dataBase;
        const data = await raw(origin, `${base}/profiles/demo/layers/a/data/a.geojson`);
        expect(data).toMatchObject({ status: 200, body: "{}" });
        // The session secret no longer opens the files outside the data key.
        expect(
            (await raw(origin, "/profiles/demo/layers/a/data/a.geojson", { headers })).status
        ).toBe(404);
        for (const path of [
            "/profiles/demo/layers/a/data/l.geojson",
            "/profiles/demo/../secret.txt",
            "/profiles/demo/%2e%2e/secret.txt",
            "/profiles/other/profile.json",
            "/profiles/demo/%E0%A4%A",
        ]) {
            expect((await raw(origin, `${base}${path}`)).status, path).toBe(404);
        }
    });

    it("serves the profile's files under the session's data key, without cookie, to its own origin only", async () => {
        // The core reads a join table without credentials, by an address relative to the page:
        // the page moves under its data key so that this read carries the key in place of the cookie.
        const secret = (await openSession(origin, code)) ?? "";
        await mkdir(join(root, "demo", "layers", "a", "data"), { recursive: true });
        await writeFile(join(root, "demo", "layers", "a", "data", "t.csv"), "code\n1", "utf8");
        await writeFile(join(root, "secret.txt"), "secret", "utf8");
        await preview.show(PROFILE);
        const body = JSON.parse(
            (await raw(origin, "/_preview/profile", { headers: auth(secret) })).body
        );
        const dataBase = String(body.dataBase);
        expect(dataBase).toMatch(/^\/s\/[A-Za-z0-9_-]{22}$/);
        expect(dataBase).not.toContain(secret);
        const table = `${dataBase}/profiles/demo/layers/a/data/t.csv`;
        expect(await raw(origin, table)).toMatchObject({ status: 200, body: "code\n1" });
        const page = await raw(origin, `${dataBase}/`);
        expect(page.status).toBe(200);
        expect(page.headers["content-security-policy"]).toContain("script-src 'self'");
        // A forged key, another origin, a path out of the profile shown: refused.
        expect(
            (await raw(origin, `/s/${"A".repeat(22)}/profiles/demo/layers/a/data/t.csv`)).status
        ).toBe(403);
        const foreign = await raw(origin, table, { headers: { "sec-fetch-site": "cross-site" } });
        expect(foreign.status).toBe(403);
        for (const path of [
            `${dataBase}/profiles/demo/../secret.txt`,
            `${dataBase}/_preview/profile`,
        ])
            expect((await raw(origin, path)).status, path).not.toBe(200);
        expect((await raw(origin, table, { method: "POST" })).status).toBe(405);
    });

    it.each([
        "../profiles/demo/icons/s.svg",
        "/profiles/demo/icons/s.svg",
        "profiles/demo/icons/s.svg",
    ])(
        "serves the icon sprite the profile names %s, read from the page's folder",
        async (named) => {
            // The core asks for this address as written, from the page: `/s/<key>/`.
            const secret = (await openSession(origin, code)) ?? "";
            await mkdir(join(root, "demo", "icons"), { recursive: true });
            await writeFile(join(root, "demo", "icons", "s.svg"), "<svg/>", "utf8");
            const taxonomy = { enabled: true, icons: { spriteUrl: named, showOnMap: true } };
            const bundle = { modules: { taxonomy, print: { enabled: true } } };
            await preview.show({ ...PROFILE, bundle });
            const answer = await raw(origin, "/_preview/profile", { headers: auth(secret) });
            const shown = JSON.parse(answer.body) as { dataBase: string; bundle: typeof bundle };
            const { spriteUrl, ...rest } = shown.bundle.modules.taxonomy.icons;
            const asked = new URL(spriteUrl, `${origin}${shown.dataBase}/`);
            expect(await raw(origin, asked.pathname)).toMatchObject({
                status: 200,
                body: "<svg/>",
            });
            expect(rest).toEqual({ showOnMap: true });
            expect(shown.bundle.modules.print).toEqual({ enabled: true });
        }
    );

    it.each([
        "https://cdn.example.org/profiles/demo/icons/s.svg",
        "//profiles/demo/icons/s.svg",
        "../profiles/other/icons/s.svg",
    ])(
        "leaves the sprite address %s as written: it names no file of the profile",
        async (named) => {
            const secret = (await openSession(origin, code)) ?? "";
            const bundle = { modules: { taxonomy: { icons: { spriteUrl: named } } } };
            await preview.show({ ...PROFILE, bundle });
            const answer = await raw(origin, "/_preview/profile", { headers: auth(secret) });
            expect(JSON.parse(answer.body)).toMatchObject({ bundle });
        }
    );

    it("serves the legend image a raster layer names from a page next to the profiles", async () => {
        const secret = (await openSession(origin, code)) ?? "";
        const folder = join(root, "demo", "layers", "relief");
        await mkdir(folder, { recursive: true });
        await writeFile(join(folder, "legend.svg"), "<svg/>", "utf8");
        const layer = (legendUrl: string) => ({ data: { raster: { kind: "wms", legendUrl } } });
        const other = { a: layer("auto"), b: layer("https://wms.example.org/l.png"), c: {} };
        const relief = layer("../profiles/demo/layers/relief/legend.svg");
        await preview.show({ ...PROFILE, bundle: { layerConfigs: { relief, ...other } } });
        const answer = await raw(origin, "/_preview/profile", { headers: auth(secret) });
        const shown = JSON.parse(answer.body) as {
            dataBase: string;
            bundle: { layerConfigs: { relief: typeof relief } };
        };
        const { raster } = shown.bundle.layerConfigs.relief.data;
        const asked = new URL(raster.legendUrl, `${origin}${shown.dataBase}/`);
        expect(await raw(origin, asked.pathname)).toMatchObject({ status: 200, body: "<svg/>" });
        expect(raster.kind).toBe("wms");
        expect(shown.bundle.layerConfigs).toMatchObject(other);
    });

    it("serves a profile's files as data: a page or a script never runs at the preview's origin", async () => {
        const secret = (await openSession(origin, code)) ?? "";
        await mkdir(join(root, "demo", "layers", "a", "data"), { recursive: true });
        const dir = join(root, "demo", "layers", "a", "data");
        for (const name of ["x.html", "x.js", "x.mjs", "x.svg", "x.geojson"])
            await writeFile(join(dir, name), "<script>1</script>", "utf8");
        await preview.show(PROFILE);
        const { dataBase } = JSON.parse(
            (await raw(origin, "/_preview/profile", { headers: auth(secret) })).body
        ) as { dataBase: string };
        const typeOf = async (name: string) => {
            const res = await raw(origin, `${dataBase}/profiles/demo/layers/a/data/${name}`);
            expect(res.headers["content-security-policy"], name).toBe(
                "sandbox; default-src 'none'"
            );
            return res.headers["content-type"];
        };
        for (const name of ["x.html", "x.js", "x.mjs"])
            expect(await typeOf(name), name).toBe("application/octet-stream");
        expect(await typeOf("x.svg")).toBe("image/svg+xml; charset=utf-8");
        expect(await typeOf("x.geojson")).toBe("application/geo+json; charset=utf-8");
    });

    it("serves a closed list of files, modules as JavaScript, the page under its policy", async () => {
        const page = await raw(origin, "/");
        expect(page.status).toBe(200);
        expect(page.headers["content-security-policy"]).toMatch(/script-src 'self'/);
        const engine = await raw(origin, "/engine/maplibre-gl.mjs");
        expect(engine.headers["content-type"]).toMatch(/^text\/javascript/);
        expect((await raw(origin, "/core/chunks/geoleaf-chunk-a.js")).status).toBe(200);
        expect((await raw(origin, "/plugins/table/geoleaf-table.plugin.js")).status).toBe(200);
        for (const path of [
            "/core/package.json",
            "/core/chunks/%2e%2e/package.json",
            "/core/chunks/geoleaf-chunk-a.js.map",
            "/engine/maplibre-gl-dev.mjs",
            "/plugins/cog/geoleaf-cog.plugin.js",
            "/plugins/table/%2e%2e%2f%2e%2e%2fcore/geoleaf.esm.js",
            "/core/geoleaf.esm.js%00",
            "/preview/other.js",
        ]) {
            expect((await raw(origin, path)).status, path).toBe(404);
        }
        expect((await raw(origin, "/", { method: "POST" })).status).toBe(405);
    });

    it("refuses a hostile or giant message, and keeps its state", async () => {
        const secret = (await openSession(origin, code)) ?? "";
        const page = await fakePage(origin, secret, () => undefined);
        try {
            const post = (body: string, headers: Record<string, string> = {}) =>
                raw(origin, "/_preview/reply", {
                    method: "POST",
                    headers: {
                        ...auth(secret),
                        origin,
                        "content-type": "application/json",
                        ...headers,
                    },
                    body,
                });
            expect((await post("{", {})).status).toBe(400);
            expect(
                (await post('{"type":"status","revision":1,"state":"ready","__proto__":{"x":1}}'))
                    .status
            ).toBe(400);
            expect(
                (await post(JSON.stringify({ type: "status", revision: -1, state: "ready" })))
                    .status
            ).toBe(400);
            expect((await post(JSON.stringify({ type: "order", run: "rm" }))).status).toBe(400);
            const giant = JSON.stringify({
                type: "status",
                revision: 1,
                state: "ready",
                message: "x".repeat(MAX_MESSAGE_BYTES),
            });
            expect((await post(giant)).status).toBe(413);
            // A body announced too large is refused on its headers, before a byte of it is awaited.
            expect(
                (await post("", { "content-length": String(MAX_MESSAGE_BYTES + 1) })).status
            ).toBe(413);
            // A late or forged reply answers nothing and changes nothing.
            expect(await page.post({ type: "reply", requestId: 999, ok: true, result: {} })).toBe(
                204
            );
            expect(preview.connected).toBe(true);
        } finally {
            page.close();
        }
    });
});

describe("PreviewAccess", () => {
    it("lets a code expire, and keeps a bounded number pending", () => {
        let now = 0;
        const access = new PreviewAccess(() => now);
        const old = access.issueCode();
        now = 11 * 60 * 1000;
        expect(access.open(old)).toBeNull();
        const codes = Array.from({ length: 9 }, () => access.issueCode());
        expect(access.open(codes[0] ?? "")).toBeNull();
        expect(access.open(codes[8] ?? "")).toMatchObject({ secret: expect.any(String), rank: 1 });
    });

    it("ends a session after its lifetime, and keeps a bounded number open", () => {
        let now = 0;
        const access = new PreviewAccess(() => now);
        const at = (secret: string) => new Request("http://127.0.0.1/", { headers: auth(secret) });
        const first = access.open(access.issueCode())?.secret ?? "";
        expect(access.hasSession(at(first))).toBe(true);
        now = 12 * 60 * 60 * 1000 - 1;
        expect(access.hasSession(at(first))).toBe(true);
        now = 12 * 60 * 60 * 1000 + 1;
        expect(access.hasSession(at(first))).toBe(false);
        const sessions = Array.from(
            { length: 9 },
            () => access.open(access.issueCode())?.secret ?? ""
        );
        expect(access.hasSession(at(sessions[0] ?? ""))).toBe(false);
        expect(sessions.slice(1).every((c) => access.hasSession(at(c)))).toBe(true);
    });

    it("reads a session from the Authorization header only, never a cookie nor the URL", () => {
        const access = new PreviewAccess();
        const secret = access.open(access.issueCode())?.secret ?? "";
        const at = (url: string, headers: Record<string, string>) =>
            access.hasSession(new Request(url, { headers }));
        expect(at("http://127.0.0.1/", { authorization: `Bearer ${secret}` })).toBe(true);
        expect(at("http://127.0.0.1/", { authorization: `bearer  ${secret} ` })).toBe(true);
        expect(at("http://127.0.0.1/", { cookie: `a=${secret}` })).toBe(false);
        expect(at(`http://127.0.0.1/?session=${secret}`, {})).toBe(false);
    });

    it("ranks sessions by their opening, and bounds the messages of each", () => {
        let now = 0;
        const access = new PreviewAccess(() => now);
        const a = access.open(access.issueCode());
        const b = access.open(access.issueCode());
        expect([a?.rank, b?.rank]).toEqual([1, 2]);
        const req = new Request("http://127.0.0.1/", { headers: auth(a?.secret ?? "") });
        expect(access.rankOf(req)).toBe(1);
        const allowed = Array.from({ length: 61 }, () => access.allowMessage(req));
        expect(allowed.filter(Boolean)).toHaveLength(60);
        expect(allowed[60]).toBe(false);
        // Another session keeps its own count; the window turns.
        expect(
            access.allowMessage(
                new Request("http://127.0.0.1/", { headers: auth(b?.secret ?? "") })
            )
        ).toBe(true);
        now = 10_000;
        expect(access.allowMessage(req)).toBe(true);
        expect(access.allowMessage(new Request("http://127.0.0.1/"))).toBe(false);
    });

    it("tells a foreign page from the preview's own", () => {
        const at = (headers: Record<string, string>) =>
            new Request("http://127.0.0.1/", { headers });
        expect(fromForeignPage(at({ origin: "http://127.0.0.1:80" }), 80)).toBe(false);
        expect(fromForeignPage(at({ origin: "http://127.0.0.1:80" }), 80)).toBe(false);
        expect(fromForeignPage(at({ origin: "http://localhost:80" }), 80)).toBe(true);
        expect(fromForeignPage(at({ origin: "http://127.0.0.1:81" }), 80)).toBe(true);
        expect(fromForeignPage(at({ "sec-fetch-site": "same-site" }), 80)).toBe(true);
        expect(fromForeignPage(at({ "sec-fetch-site": "same-origin" }), 80)).toBe(false);
        expect(fromForeignPage(at({}), 80)).toBe(false);
    });
});

describe("the messages of the page", () => {
    it("finds a forbidden key at any depth, and refuses too deep a nesting", () => {
        const refusal = (text: string) => parsePageMessage(text);
        expect(
            refusal(
                '{"type":"reply","requestId":1,"ok":true,"result":{"a":[{"b":{"constructor":1}}]}}'
            )
        ).toEqual({ ok: false, refusal: "forbidden-key" });
        expect(
            refusal('{"type":"reply","requestId":1,"ok":true,"result":{"prototype":1}}')
        ).toEqual({ ok: false, refusal: "forbidden-key" });
        expect(
            refusal('{"type":"reply","requestId":1,"ok":true,"result":{"a":[1,"x",null]}}')
        ).toMatchObject({ ok: true });
        const deep = `${"[".repeat(40)}1${"]".repeat(40)}`;
        expect(refusal(`{"type":"reply","requestId":1,"ok":true,"result":${deep}}`)).toEqual({
            ok: false,
            refusal: "forbidden-key",
        });
    });

    it("reads a status and a reply, and names why it refuses the rest", () => {
        expect(
            parsePageMessage(
                JSON.stringify({ type: "status", revision: 2, state: "failed", reason: "profile" })
            )
        ).toMatchObject({ ok: true });
        expect(
            parsePageMessage(JSON.stringify({ type: "reply", requestId: 1, ok: false, error: "x" }))
        ).toMatchObject({ ok: true });
        expect(parsePageMessage("x".repeat(MAX_MESSAGE_BYTES + 1))).toEqual({
            ok: false,
            refusal: "too-large",
        });
        expect(parsePageMessage("nope")).toEqual({ ok: false, refusal: "not-json" });
        expect(parsePageMessage('{"__proto__":{}}')).toEqual({
            ok: false,
            refusal: "forbidden-key",
        });
        expect(
            parsePageMessage(
                JSON.stringify({ type: "status", revision: 1, state: "ready", extra: 1 })
            )
        ).toEqual({ ok: false, refusal: "schema" });
    });
});
