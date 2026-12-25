/**
 * `whenStyleReady` — the one wait on a map's style (`utils/general/style-ready.ts`).
 *
 * What it must hold, each a way the waits it replaces failed: resolve at once on a loaded style;
 * NOT resume on an event landing before `isStyleLoaded()` flips (a single `once("styledata")`
 * did, measured at boot on the former test-bench profile); resume on whichever of the three events carries the flip;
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
    visibleDeadline,
} from "../../src/utils/general/style-ready.js";

/** The events the wait re-tests on — the contract, pinned here by value. */
const STYLE_READY_EVENTS = ["styledata", "sourcedata", "idle"] as const;
/** The wait's deadline — the contract, pinned here by value. */
const STYLE_READY_DEADLINE_MS = 10_000;
/** One animation frame: the faked timers render one every 16 ms, and the deadline gives up in one. */
const FRAME = 16;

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
        await vi.advanceTimersByTimeAsync(1 + FRAME);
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

/** Makes the page hidden or visible, and tells it as a browser does. */
function setHidden(hidden: boolean): void {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
    document.dispatchEvent(new Event("visibilitychange"));
}

describe("the deadline counts while the page is visible only", () => {
    afterEach(() => {
        setHidden(false);
        vi.useRealTimers();
    });

    test("🔴 une page masquée dès le départ n'expire pas, puis reçoit le délai entier une fois affichée", async () => {
        vi.useFakeTimers();
        setHidden(true);
        const map = engineMap(false, false);
        let done = false;
        void whenStyleReady(map).then(() => (done = true));
        await vi.advanceTimersByTimeAsync(STYLE_READY_DEADLINE_MS * 6);
        expect(done, "expiré dans un onglet masqué").toBe(false);

        setHidden(false);
        await vi.advanceTimersByTimeAsync(STYLE_READY_DEADLINE_MS - 1);
        expect(done, "expiré avant le délai entier").toBe(false);
        // The style loads once frames come back: the wait resumes on it, not on the deadline.
        map.style._loaded = true;
        map.emit("styledata");
        await vi.advanceTimersByTimeAsync(0);
        expect(done).toBe(true);
        expect(map.listening()).toBe(0);
    });

    test("🔴 masquée en cours d'attente : le compte s'arrête, et repart entier au retour", () => {
        vi.useFakeTimers();
        const map = engineMap(false, false);
        const onReady = vi.fn();
        onStyleEditable(map, onReady);
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS - 1_000);
        setHidden(true);
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS * 3);
        expect(onReady).not.toHaveBeenCalled();
        setHidden(false);
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS - 1);
        expect(onReady).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1 + FRAME);
        expect(onReady.mock.calls).toEqual([[true]]);
        expect(map.listening()).toBe(0);
    });

    test("annulée : ni rappel ni écouteur de visibilité restant", () => {
        vi.useFakeTimers();
        const added = vi.spyOn(document, "addEventListener");
        const removed = vi.spyOn(document, "removeEventListener");
        const onExpire = vi.fn();
        const cancel = visibleDeadline(1_000, onExpire);
        cancel();
        setHidden(true);
        setHidden(false);
        vi.advanceTimersByTime(5_000);
        expect(onExpire).not.toHaveBeenCalled();
        const listener = added.mock.calls.find(([type]) => type === "visibilitychange")?.[1];
        expect(listener).toBeDefined();
        expect(removed).toHaveBeenCalledWith("visibilitychange", listener);
        added.mockRestore();
        removed.mockRestore();
    });

    test("expirée : rappel une fois, écouteur retiré", () => {
        vi.useFakeTimers();
        const removed = vi.spyOn(document, "removeEventListener");
        const onExpire = vi.fn();
        visibleDeadline(1_000, onExpire);
        vi.advanceTimersByTime(1_000);
        setHidden(true);
        setHidden(false);
        vi.advanceTimersByTime(5_000);
        expect(onExpire).toHaveBeenCalledTimes(1);
        expect(removed).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
        removed.mockRestore();
    });
});

/**
 * Holds the page's animation frames while it says it is visible — a window covered or left in the
 * background: the engine loads its style in a frame, so none can load. `release()` gives them.
 */
function holdFrames(): { release: () => void; held: () => number } {
    const queued = new Map<number, FrameRequestCallback>();
    let next = 1;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
        queued.set(next, cb);
        return next++;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => queued.delete(id));
    return {
        release: () => {
            const due = [...queued.values()];
            queued.clear();
            due.forEach((cb) => cb(0));
        },
        held: () => queued.size,
    };
}

describe("the deadline gives up only in a frame", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    // 🛑 Measured in Chromium (MCP preview, 21/12/2026): frames held, the page still saying it is
    // visible, the deadline ran out, the layers' `addSource` and the raster basemap were refused
    // ("Style is not done loading") — for good, even once the window came back to the front.
    test("🔴 sans image, le délai écoulé n'abandonne pas : il attend la prochaine image", () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const frames = holdFrames();
        const map = engineMap(false, false);
        const onReady = vi.fn();
        onStyleEditable(map, onReady);
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS * 6);
        expect(onReady, "abandonné sans qu'une seule image soit venue").not.toHaveBeenCalled();
        frames.release();
        expect(onReady.mock.calls).toEqual([[true]]);
        expect(map.listening()).toBe(0);
    });

    test("le style chargé dans l'image rendue l'emporte sur le délai", () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const frames = holdFrames();
        const map = engineMap(false, false);
        const onReady = vi.fn();
        onStyleEditable(map, onReady);
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS);
        // The engine's own frame, queued first, loads the style before the deadline's frame.
        map.style._loaded = true;
        map.emit("styledata");
        frames.release();
        expect(onReady.mock.calls).toEqual([[false]]);
        expect(frames.held()).toBe(0);
    });

    // Seen in Chromium: the engine's frame loads the style, its events come after the deadline's
    // own frame, and the caller warned "still loading" on a style that took its source.
    test("le style chargé dans cette image sans événement encore : pas un abandon", () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const frames = holdFrames();
        const map = engineMap(false, false);
        const onReady = vi.fn();
        onStyleEditable(map, onReady);
        vi.advanceTimersByTime(STYLE_READY_DEADLINE_MS);
        map.style._loaded = true;
        frames.release();
        expect(onReady.mock.calls).toEqual([[false]]);
        expect(map.listening()).toBe(0);
    });

    test("annulée pendant l'attente de l'image : ni rappel ni image restante", () => {
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        const frames = holdFrames();
        const onExpire = vi.fn();
        const cancel = visibleDeadline(1_000, onExpire);
        vi.advanceTimersByTime(1_000);
        cancel();
        expect(frames.held()).toBe(0);
        frames.release();
        expect(onExpire).not.toHaveBeenCalled();
    });
});
