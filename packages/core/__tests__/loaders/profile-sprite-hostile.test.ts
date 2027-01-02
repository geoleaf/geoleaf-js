/**
 * A profile's sprite is a document the profile's author wrote: what reaches the page is what the
 * SVG sanitizer keeps of it, and nothing else. The sprite here carries what an inert parse lets
 * through and a page would act on once the node is adopted — XHTML elements, handlers, a script,
 * foreign content — next to one legitimate symbol.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/utils/log/index.js", () => ({
    Log: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

const { ensureProfileSpriteInjectedSync } =
    await import("../../src/utils/loaders/profile-sprite-loader.ts");
const { ConfigModule } = await import("../../src/app/boot-modules/config.module.ts");
const { ensureGeoLeaf } = await import("../../src/utils/general/geoleaf-global.ts");

const SVG_NS = "http://www.w3.org/2000/svg";
const URL_OF_SPRITE = "https://sprites.example.test/hostile.svg";

const HOSTILE =
    `<svg xmlns="${SVG_NS}" xmlns:h="http://www.w3.org/1999/xhtml" onload="window.__ran = 1">` +
    `<h:meta http-equiv="refresh" content="0;url=https://elsewhere.example.test/"/>` +
    `<h:img name="cookie" src="x" onerror="window.__ran = 1"/>` +
    `<h:link rel="stylesheet" href="/any.css"/>` +
    `<script>window.__ran = 1</script>` +
    `<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">text</div></foreignObject>` +
    `<animate attributeName="x" onbegin="window.__ran = 1"/>` +
    `<symbol id="ok-star" viewBox="0 0 1 1"><path d="M0 0h1v1z" fill="red" onclick="window.__ran = 1"/></symbol>` +
    `</svg>`;

const GeoLeaf = ensureGeoLeaf() as unknown as Record<string, unknown>;
const savedTaxonomy = GeoLeaf["Taxonomy"];

function spriteRoot(): Element | null {
    return document.querySelector("svg[data-geoleaf-sprite]");
}

beforeEach(() => {
    GeoLeaf["Taxonomy"] = { getIcons: () => ({ spriteUrl: URL_OF_SPRITE }) };
});

afterEach(() => {
    new ConfigModule().destroy();
    spriteRoot()?.remove();
    GeoLeaf["Taxonomy"] = savedTaxonomy;
    vi.unstubAllGlobals();
});

/** Serves `body` as the sprite, the way the loader's `fetch` receives it. */
function serve(body: string): void {
    vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(body, { headers: { "content-type": "image/svg+xml" } }))
    );
}

describe("a hostile profile sprite", () => {
    it("reaches the page as SVG elements only, without a handler", async () => {
        serve(HOSTILE);
        await ensureProfileSpriteInjectedSync();

        const root = spriteRoot();
        expect(root).not.toBeNull();
        const all = [root!, ...Array.from(root!.querySelectorAll("*"))];
        expect(all.filter((el) => el.namespaceURI !== SVG_NS).map((el) => el.tagName)).toEqual([]);
        expect(all.map((el) => el.localName)).not.toEqual(
            expect.arrayContaining(["script", "foreignObject", "animate", "meta", "img", "link"])
        );
        const handlers = all.flatMap((el) =>
            el.getAttributeNames().filter((name) => name.toLowerCase().startsWith("on"))
        );
        expect(handlers).toEqual([]);
    });

    it("keeps the symbols a legitimate sprite is made of", async () => {
        serve(HOSTILE);
        await ensureProfileSpriteInjectedSync();

        const symbol = spriteRoot()?.querySelector("symbol#ok-star");
        expect(symbol?.getAttribute("viewBox")).toBe("0 0 1 1");
        expect(symbol?.querySelector("path")?.getAttribute("fill")).toBe("red");
    });

    it("does not answer a lookup meant for the page", async () => {
        const host = document.createElement("div");
        host.id = "account";
        document.body.append(host);
        serve(
            `<svg xmlns="${SVG_NS}" id="geoleaf-map" class="gl-main" data-layer-id="roads">` +
                `<defs><linearGradient id="shade"><stop offset="0"/></linearGradient><g id="gl-own"/></defs>` +
                `<symbol id="account"/><symbol id="gl-panel"/>` +
                `<symbol id="pin"><path id="login" class="gl-btn" fill="url(#shade)"/><use href="#gl-own"/></symbol></svg>`
        );
        await ensureProfileSpriteInjectedSync();

        expect(document.getElementById("account")).toBe(host);
        for (const id of ["geoleaf-map", "gl-own", "gl-panel", "login"]) {
            expect(document.getElementById(id), id).toBeNull();
        }
        expect(document.querySelector(".gl-main, .gl-btn, [data-layer-id]")).toBeNull();
        expect(spriteRoot()?.querySelector("symbol#pin")).not.toBeNull();
        expect(spriteRoot()?.querySelector("#shade")).not.toBeNull();
        host.remove();
    });

    it("is not read past the ceiling of a remote answer", async () => {
        const cancelled = vi.fn();
        const endless = new ReadableStream<Uint8Array>({
            pull(controller) {
                controller.enqueue(new Uint8Array(4 * 1024 * 1024));
            },
            cancel: cancelled,
        });
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response(endless))
        );
        await ensureProfileSpriteInjectedSync();

        expect(cancelled).toHaveBeenCalled();
        expect(spriteRoot()).toBeNull();
    });
});
