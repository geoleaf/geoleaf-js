/**
 * The service worker keeps ONE language: the one the page says it displays.
 *
 * The worker is the real source, filled the way the build fills it, and run in a context of its
 * own: its lists are empty in the sources, so an `import` of it would prove nothing here.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { patchServiceWorker } from "../../tools/sw-precache.mjs";

const ORIGIN = "https://app.test/";
const CODES = ["fr", "en", "es", "pt", "it", "de"];
const core = (code: string): string => `dist/chunks/geoleaf-lang-${code}-Ab_c-1.js`;
const plugin = (name: string, code: string): string => `dist/geoleaf-${name}.lang-${code}-Xy9.js`;

const STATIC = ["index.html", "dist/geoleaf-search.plugin.js?v=123"];
const LAZY = [
    "dist/geoleaf-print.plugin.js",
    "dist/geoleaf-studio.plugin.js",
    ...CODES.map(core),
    ...CODES.map((code) => plugin("search", code)),
    ...CODES.map((code) => plugin("print", code)),
    // A package written in two languages only.
    plugin("studio", "fr"),
    plugin("studio", "en"),
    // A plugin loaded at boot, whose parts and their texts are fetched on demand.
    ...CODES.map((code) => plugin("search.advanced", code)),
    "dist/geoleaf-search.advanced-Q1.js",
];

const SOURCE = patchServiceWorker(
    readFileSync(join(__dirname, "../../src/kernel/storage/sw-core.js"), "utf8").replaceAll(
        "__GEOLEAF_VERSION__",
        "9.9.9"
    ),
    { assets: STATIC, lazyAssets: LAZY, fingerprint: "neuf" }
);

/** One in-memory `Cache`, keyed by absolute URL. */
class FakeCache {
    readonly urls = new Set<string>();
    private key(of: string | { url: string }): string {
        return new URL(typeof of === "string" ? of : of.url, ORIGIN).href;
    }
    async match(of: string, options?: { ignoreSearch?: boolean }): Promise<unknown> {
        const bare = (url: string): string => (options?.ignoreSearch ? url.split("?")[0]! : url);
        const wanted = bare(this.key(of));
        return [...this.urls].some((url) => bare(url) === wanted) ? {} : undefined;
    }
    async put(of: string): Promise<void> {
        this.urls.add(this.key(of));
    }
    async delete(of: string): Promise<boolean> {
        return this.urls.delete(this.key(of));
    }
    async addAll(all: string[]): Promise<void> {
        for (const url of all) await this.put(url);
    }
    async keys(): Promise<{ url: string }[]> {
        return [...this.urls].map((url) => ({ url }));
    }
}

let stores: Map<string, FakeCache>;
let unreachable: RegExp | null;
let status: number;
let handlers: Record<string, (event: unknown) => void>;

/** Starts the worker; `updating` when a former version is active. */
function start(updating: boolean): void {
    handlers = {};
    const caches = {
        open: async (name: string) => {
            const cache = stores.get(name) ?? new FakeCache();
            stores.set(name, cache);
            return cache;
        },
        keys: async () => [...stores.keys()],
        delete: async (name: string) => stores.delete(name),
    };
    const scope = {
        location: new URL("sw-core.js", ORIGIN),
        registration: { active: updating ? {} : null },
        clients: { claim: async () => undefined, matchAll: async () => [] },
        skipWaiting: async () => undefined,
        addEventListener: (type: string, handler: (event: unknown) => void) => {
            handlers[type] = handler;
        },
    };
    const context = createContext({
        self: scope,
        caches,
        URL,
        AbortController,
        setTimeout,
        clearTimeout,
        console: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
        Request: class {
            readonly url: string;
            constructor(url: string) {
                this.url = new URL(url, ORIGIN).href;
            }
        },
        fetch: async (request: { url: string }) => {
            if (unreachable?.test(request.url)) throw new TypeError("Failed to fetch");
            const response = { ok: status === 200, status, clone: () => response };
            return response;
        },
    });
    runInContext(SOURCE, context);
}

/** Sends an event and waits for all it holds the worker for. */
async function send(type: string, event: Record<string, unknown> = {}): Promise<void> {
    const held: Promise<unknown>[] = [];
    handlers[type]!({ ...event, waitUntil: (p: Promise<unknown>) => held.push(p) });
    await Promise.all(held);
}
const message = (data: unknown): Promise<void> =>
    send("message", { data, source: { type: "window" } });

/** The language files held by the caches of the running version. */
function languages(): string[] {
    const held = [...stores]
        .filter(([name]) => name.includes("neuf"))
        .flatMap(([, cache]) => [...cache.urls]);
    return held.filter((url) => url.includes("lang-")).map((url) => url.slice(ORIGIN.length));
}

beforeEach(() => {
    stores = new Map();
    unreachable = null;
    status = 200;
});

describe("service worker — the language displayed", () => {
    it("🛑 a first install keeps no language: the page has not said its own yet", async () => {
        start(false);
        await send("install");
        expect(languages()).toEqual([]);
    });

    it("🛑 keeps the page's language alone: the core's, and that of the plugins held", async () => {
        start(false);
        await send("install");
        await message({ type: "KEEP_LANGUAGE", lang: "de" });
        expect(languages().sort()).toEqual([core("de"), plugin("search", "de")].sort());
    });

    it("a language no file has keeps French, and what is no language keeps nothing", async () => {
        start(false);
        await send("install");
        await message({ type: "KEEP_LANGUAGE", lang: { toString: () => "de" } });
        expect(languages()).toEqual([]);
        await message({ type: "KEEP_LANGUAGE", lang: "../../x" });
        expect(languages().sort()).toEqual([core("fr"), plugin("search", "fr")].sort());
    });

    it("🛑 a zone prepared keeps the plugins' code and one language", async () => {
        start(false);
        await send("install");
        const postMessage = vi.fn();
        await send("message", {
            source: { type: "window" },
            data: { type: "PRECACHE_LAZY_PLUGINS", lang: "es" },
            ports: [{ postMessage }],
        });
        expect(languages().sort()).toEqual(
            [
                core("es"),
                plugin("search", "es"),
                plugin("search.advanced", "es"),
                plugin("print", "es"),
                // No Spanish there: the page falls back to French, so does the worker.
                plugin("studio", "fr"),
            ].sort()
        );
        expect(postMessage).toHaveBeenCalledWith({ cached: 8, failed: [] });
        // The texts of a part follow the language displayed since.
        await message({ type: "KEEP_LANGUAGE", lang: "it" });
        expect(languages()).toContain(plugin("search.advanced", "it"));
    });

    it("a page of a former version says no language: all are kept, as before", async () => {
        start(false);
        await message({ type: "PRECACHE_LAZY_PLUGINS" });
        expect(languages()).toHaveLength(26);
    });
});

describe("service worker — an update", () => {
    /** What a former version left on the device. */
    async function former(files: string[]): Promise<void> {
        const cache = new FakeCache();
        await cache.addAll(files);
        stores.set("geoleaf-v9.9.8-vieux-static", cache);
    }

    it("🛑 keeps the languages the former version kept, before any page speaks", async () => {
        await former(["index.html", "dist/chunks/geoleaf-lang-it-ZZZ.js"]);
        start(true);
        await send("install");
        await send("activate");
        expect([...stores.keys()].some((name) => name.includes("vieux"))).toBe(false);
        expect(languages().sort()).toEqual([core("it"), plugin("search", "it")].sort());
    });

    it("🛑 after a version that had every language in its bundle, keeps them all, once", async () => {
        await former(["index.html", "dist/geoleaf.esm.js"]);
        start(true);
        await send("install");
        expect(languages().sort()).toEqual(
            CODES.flatMap((code) => [core(code), plugin("search", code)]).sort()
        );
    });

    it("🛑 does not install when the language does not arrive", async () => {
        await former([core("it")]);
        unreachable = /lang-it/;
        start(true);
        await expect(send("install")).rejects.toThrow(/Language files not kept/);
    });
});

describe("service worker — what the bucket kept when the device is forgotten may hold", () => {
    /** Asks the worker for an address of the application's origin, and lets its writes settle. */
    async function ask(path: string): Promise<void> {
        let answered: Promise<unknown> = Promise.resolve();
        handlers.fetch!({
            request: {
                method: "GET",
                url: new URL(path, ORIGIN).href,
                mode: "cors",
                cache: "default",
                credentials: "same-origin",
                headers: { get: () => null },
            },
            respondWith: (p: Promise<unknown>) => (answered = p),
        });
        await answered;
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const held = (suffix: string): string[] =>
        [...stores]
            .filter(([name]) => name.endsWith(suffix))
            .flatMap(([, cache]) => [...cache.urls].map((url) => url.slice(ORIGIN.length)));

    it("🛑 a file the build listed goes there, whatever else ends in .js or .png does not", async () => {
        start(false);
        await send("install");
        await ask("dist/geoleaf-print.plugin.js");
        await ask("web/content/plan.png");
        expect(held("-static").sort()).toEqual([...STATIC, "dist/geoleaf-print.plugin.js"].sort());
        expect(held("-assets")).toEqual(["web/content/plan.png"]);
    });

    it("🛑 a deployment that answers 404 for the running version's files takes none away", async () => {
        start(false);
        await send("install");
        await ask("web/content/plan.png");
        status = 404;
        await ask("index.html");
        await ask("web/content/plan.png");
        expect(held("-static")).toContain("index.html");
        expect(held("-assets")).toEqual([]);
    });
});
