/**
 * `whenStyleReady` — the one wait on a map's style (`utils/general/style-ready.ts`).
 *
 * What it must hold, each a way the waits it replaces failed: resolve at once on a loaded style;
 * NOT resume on an event landing before `isStyleLoaded()` flips (a single `once("styledata")`
 * did, measured at boot on `tourism`); resume on whichever of the three events carries the flip;
 * and leave no listener behind.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, test, expect, vi, afterEach } from "vitest";
import {
    whenStyleReady,
    isStyleEditable,
    onStyleEditable,
} from "../../src/utils/general/style-ready.js";

/** The events the wait re-tests on — the contract, pinned here by value. */
const STYLE_READY_EVENTS = ["styledata", "sourcedata", "idle"] as const;
/** The wait's deadline — the contract, pinned here by value. */
const STYLE_READY_DEADLINE_MS = 10_000;

function fakeMap(loaded: boolean) {
    const listeners = new Map<string, Set<() => void>>();
    const map = {
        loaded,
        isStyleLoaded: () => map.loaded,
        on: vi.fn((type: string, fn: () => void) => {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type)!.add(fn);
        }),
        off: vi.fn((type: string, fn: () => void) => listeners.get(type)?.delete(fn)),
        emit: (type: string) => [...(listeners.get(type) ?? [])].forEach((fn) => fn()),
        listening: () => [...listeners.values()].reduce((n, set) => n + set.size, 0),
    };
    return map;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("whenStyleReady", () => {
    test("un style déjà chargé : résolu tout de suite, sans écouteur", async () => {
        const map = fakeMap(true);
        await whenStyleReady(map);
        expect(map.on).not.toHaveBeenCalled();
    });

    test.each(STYLE_READY_EVENTS)("reprend sur `%s` une fois le style chargé", async (evt) => {
        const map = fakeMap(false);
        let done = false;
        void whenStyleReady(map).then(() => (done = true));

        // Every event landing before the flip is re-tested and ignored.
        for (const early of STYLE_READY_EVENTS) map.emit(early);
        await flush();
        expect(done).toBe(false);

        map.loaded = true;
        map.emit(evt);
        await flush();
        expect(done).toBe(true);
        expect(map.listening()).toBe(0);
    });
});

/** A map whose style document and its tiles load separately — the engine's two states. */
function engineMap(documentLoaded: boolean, tilesLoaded: boolean) {
    const map = Object.assign(fakeMap(documentLoaded && tilesLoaded), {
        style: { _loaded: documentLoaded },
    });
    map.isStyleLoaded = () => map.style._loaded && tilesLoaded;
    return map;
}

describe("isStyleEditable — the style's document, not its tiles", () => {
    test("un document chargé dont une tuile ne répond jamais : éditable", () => {
        expect(isStyleEditable(engineMap(true, false))).toBe(true);
    });

    test("un document qui charge encore : pas éditable", () => {
        expect(isStyleEditable(engineMap(false, false))).toBe(false);
    });

    test("sans le drapeau du moteur, `isStyleLoaded()` juge", () => {
        expect(isStyleEditable(fakeMap(false))).toBe(false);
        expect(isStyleEditable(fakeMap(true))).toBe(true);
    });

    // 🛑 The predicate reads an engine-internal flag: this is what makes it the RIGHT one, and
    // what must be re-read on every engine upgrade. A refusal that stopped reading `_loaded`
    // would make `isStyleEditable` answer for something the engine no longer tests.
    test("le moteur refuse `addSource` sur ce drapeau, et sur lui seul", () => {
        const require = createRequire(import.meta.url);
        const root = path.dirname(require.resolve("maplibre-gl/package.json"));
        const style = readFileSync(path.join(root, "src/style/style.ts"), "utf8");
        const check = style.match(/_checkLoaded\(\): void \{([\s\S]*?)\n {4}\}/)?.[1] ?? "";
        expect(check, "Style._checkLoaded introuvable dans les sources du moteur").not.toBe("");
        expect(check.replace(/\s+/g, " ").trim()).toBe(
            "if (!this._loaded) { throw new Error('Style is not done loading.'); }"
        );
    });
});

describe("whenStyleReady — past a tile that never answers", () => {
    afterEach(() => vi.useRealTimers());

    test("résolu tout de suite quand seules des tuiles chargent", async () => {
        const map = engineMap(true, false);
        await whenStyleReady(map);
        expect(map.on).not.toHaveBeenCalled();
    });

    test("le délai résout une attente que rien ne réveille, et détache tout", async () => {
        vi.useFakeTimers();
        const map = engineMap(false, false);
        let done = false;
        void whenStyleReady(map).then(() => (done = true));
        await vi.advanceTimersByTimeAsync(STYLE_READY_DEADLINE_MS - 1);
        expect(done, "résolu avant le délai").toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(done).toBe(true);
        expect(map.listening()).toBe(0);
    });
});

describe("onStyleEditable", () => {
    afterEach(() => vi.useRealTimers());

    test("réveillé par le style : rappel `false`, et le délai ne rappelle plus", () => {
        vi.useFakeTimers();
        const map = engineMap(false, false);
        const onReady = vi.fn();
        onStyleEditable(map, onReady);
        map.style._loaded = true;
        map.emit("styledata");
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS);
        expect(onReady.mock.calls).toEqual([[false]]);
        expect(map.listening()).toBe(0);
    });

    test("annulé : ni rappel, ni écouteur", () => {
        vi.useFakeTimers();
        const map = engineMap(false, false);
        const onReady = vi.fn();
        onStyleEditable(map, onReady)();
        map.style._loaded = true;
        map.emit("styledata");
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS);
        expect(onReady).not.toHaveBeenCalled();
        expect(map.listening()).toBe(0);
    });
});
