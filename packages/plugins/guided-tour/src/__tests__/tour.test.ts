// @vitest-environment happy-dom
/**
 * A tour from end to end, on a page reduced to what the tour asks of it: the order of the steps,
 * the steps that leave, the examples taken back, the map put back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TourPart, TourStep } from "../tour/model.js";
import {
    bubble,
    installPage,
    key,
    NEXT,
    press,
    PREVIOUS,
    QUIT,
    rank,
    title,
    until,
    type FakePage,
} from "./_helpers/fake-map.js";

const parts: TourPart[] = [];
vi.mock("../parts/index.js", () => ({ PARTS: parts }));

const tour = await import("../tour/tour.js");
const { readMemory, readResumePoint } = await import("../memory.js");

let page: FakePage;
let events: [string, unknown][];
const onEvent = (e: Event): void =>
    void events.push([e.type.replace("geoleaf:guided-tour:", ""), (e as CustomEvent).detail]);
const NAMES = ["started", "step", "ended"].map((name) => `geoleaf:guided-tour:${name}`);

const step = (id: string, more: Partial<TourStep> = {}): TourStep => ({
    id,
    fn: id,
    texts: { title: id.toUpperCase(), text: `about ${id}` },
    ...more,
});
const part = (id: string, chapter: TourPart["chapter"], steps: TourStep[]): TourPart => ({
    id,
    chapter,
    steps,
});
const SUMMARY = ".gl-guided-tour-window";
const isAt = (name: string) => until(() => title() === name);

beforeEach(() => {
    page = installPage();
    events = [];
    parts.length = 0;
    for (const name of NAMES) document.addEventListener(name, onEvent);
});

afterEach(async () => {
    await tour.stop("stopped");
    tour.destroy();
    for (const name of NAMES) document.removeEventListener(name, onEvent);
    document.body.replaceChildren();
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("the steps of a chapter", () => {
    beforeEach(() => parts.push(part("demo", "map", [step("a"), step("b"), step("c")])));

    it("goes on, comes back, and ends on the list", async () => {
        expect(await tour.follow(["map"])).toBe(true);
        await isAt("A");
        expect(rank()).toMatch(/1.*3/);
        expect(document.querySelector(PREVIOUS)).toBeNull();
        press(NEXT);
        await isAt("B");
        press(PREVIOUS);
        await isAt("A");
        press(NEXT);
        await isAt("B");
        press(NEXT);
        await isAt("C");
        press(NEXT);
        await until(() => document.querySelector(SUMMARY));
        expect(bubble()).toBeNull();
        expect(readMemory().seen).toEqual(["map"]);
        expect(events[0]).toEqual(["started", { chapters: ["map"] }]);
        expect(events.at(-1)).toEqual(["ended", { chapters: ["map"], reason: "finished" }]);
        expect(events[1]).toEqual(["step", { chapter: "map", step: "demo.a", rank: 1, count: 3 }]);
    });

    it("leaves out what the interface does not draw", async () => {
        page.functions.delete("b");
        await tour.follow();
        await isAt("A");
        expect(rank()).toMatch(/1.*2/);
        press(NEXT);
        await isAt("C");
    });

    it("drops a step whose button disappears during the tour, in both directions", async () => {
        await tour.follow();
        await isAt("A");
        page.functions.delete("b");
        press(NEXT);
        await isAt("C");
        expect(rank()).toMatch(/2.*2/);
        press(PREVIOUS);
        await isAt("A");
    });

    it("puts back what was opened to show a button", async () => {
        await tour.follow();
        await isAt("A");
        press(NEXT);
        await isAt("B");
        expect(page.calls).toEqual(["reveal a", "release a", "reveal b"]);
    });

    it("goes one step on when the button is pressed twice", async () => {
        await tour.follow();
        await isAt("A");
        const next = document.querySelector<HTMLElement>(NEXT);
        next?.click();
        next?.click();
        await until(() => bubble());
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(document.querySelectorAll(".gl-guided-tour__bubble")).toHaveLength(1);
        expect(title()).toBe("B");
    });
});

describe("the keyboard", () => {
    beforeEach(async () => {
        parts.push(part("demo", "map", [step("a"), step("b")]));
        await tour.follow();
        await isAt("A");
    });

    it("gives the focus to the bubble, and links what is shown to it", () => {
        expect(document.activeElement).toBe(bubble());
        expect(bubble()?.getAttribute("role")).toBe("dialog");
        expect(bubble()?.hasAttribute("aria-modal")).toBe(false);
        expect(page.button("a").getAttribute("aria-details")).toBe(bubble()?.id);
    });

    it("turns the pages with the arrows", async () => {
        key("ArrowRight");
        await isAt("B");
        expect(page.button("a").hasAttribute("aria-details")).toBe(false);
        key("ArrowLeft");
        await isAt("A");
    });

    it("goes from the last button to what is shown, which stays usable", () => {
        const quit = document.querySelector<HTMLElement>(QUIT);
        quit?.focus();
        expect(key("Tab").defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(page.button("a"));
    });

    it("leaves with Escape, before anything else hears it", async () => {
        const heard = vi.fn();
        document.addEventListener("keydown", heard);
        key("Escape", page.button("a"));
        document.removeEventListener("keydown", heard);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(heard).not.toHaveBeenCalled();
        expect(events.at(-1)?.[1]).toEqual({ chapters: ["map"], reason: "quit" });
        expect(document.querySelector(SUMMARY)).toBeNull();
        expect(readMemory().seen).toEqual([]);
    });

    it("lets a window opened over it take Escape", () => {
        const window_ = document.createElement("div");
        window_.setAttribute("aria-modal", "true");
        document.body.append(window_);
        expect(key("Escape", window_).defaultPrevented).toBe(false);
        expect(tour.isRunning()).toBe(true);
    });
});

describe("the examples", () => {
    it("lasts as long as the steps about it, then is taken back", async () => {
        const undo = vi.fn();
        const play = vi.fn<NonNullable<TourStep["play"]>>((stage) => {
            stage.onLeave(undo);
            return Promise.resolve(true);
        });
        parts.push(
            part("demo", "map", [step("a", { play }), step("b", { needsExample: true }), step("c")])
        );
        await tour.follow();
        await isAt("A");
        press(NEXT);
        await isAt("B");
        expect(undo).not.toHaveBeenCalled();
        press(NEXT);
        await isAt("C");
        expect(undo).toHaveBeenCalledOnce();
    });

    it("is taken back when the user leaves", async () => {
        const undo = vi.fn();
        const play: TourStep["play"] = (stage) => {
            stage.onLeave(undo);
            return Promise.resolve(true);
        };
        parts.push(part("demo", "map", [step("a", { play })]));
        await tour.follow();
        await isAt("A");
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(undo).toHaveBeenCalledOnce();
    });

    it("without one, a step that explains it leaves; another keeps its text", async () => {
        const play = (): Promise<boolean> => Promise.resolve(false);
        parts.push(
            part("demo", "map", [step("a", { play, needsExample: true }), step("b", { play })])
        );
        await tour.follow();
        await isAt("B");
        expect(rank()).toMatch(/1.*1/);
    });
});

describe("several chapters", () => {
    it("goes over one that turns out to have nothing to show", async () => {
        const play = (): Promise<boolean> => Promise.resolve(false);
        parts.push(
            part("first", "map", [step("a")]),
            part("empty", "find", [step("b", { play, needsExample: true })]),
            part("last", "tools", [step("c")])
        );
        await tour.follow();
        await isAt("A");
        press(NEXT);
        await isAt("C");
        press(NEXT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(events.at(-1)?.[1]).toMatchObject({ reason: "finished" });
        expect(readMemory().seen).toEqual(["map", "tools"]);
    });
});

describe("the module of a sub-tutorial", () => {
    it("is proved by its function, fetched or not; without a function, it must be on", async () => {
        const silent = { ...part("silent", "find", [step("d")]), module: "silent" };
        delete (silent.steps[0] as { fn?: string }).fn;
        parts.push({ ...part("lazy", "map", [step("a")]), module: "lazy" }, silent);
        expect((await tour.listChapters()).map(({ id }) => id)).toEqual(["map"]);
    });
});

describe("the inside of a panel", () => {
    it("keeps what came with the button, and closes it with the button", async () => {
        const reveal = vi.spyOn(
            (globalThis as unknown as { GeoLeaf: { UI: { revealFunction: unknown } } }).GeoLeaf
                .UI as { revealFunction(fn: string): Promise<object | null> },
            "revealFunction"
        );
        // The bottom pane: showing the button opens the content it belongs to.
        reveal.mockImplementation((fn) => {
            if (fn === "core.layers") page.panels.add("layers");
            const release = (): void => void page.panels.delete("layers");
            return Promise.resolve({ element: page.button(fn), release });
        });
        parts.push(part("demo", "map", [step("a", { opens: "core.layers" }), step("b")]));
        await tour.follow();
        await isAt("A");
        expect(page.panels.has("layers")).toBe(true);
        press(NEXT);
        await isAt("B");
        expect(page.panels.has("layers")).toBe(false);
    });

    it("opens it, points at the mark, and closes it", async () => {
        const mark = document.createElement("div");
        mark.className = "gl-layer-manager__item-toggle";
        document.body.append(mark);
        parts.push(
            part("demo", "map", [
                step("a", { opens: "core.layers", mark: "layers.switch" }),
                step("b"),
            ])
        );
        await tour.follow();
        await isAt("A");
        expect(page.panels.has("layers")).toBe(true);
        expect(mark.getAttribute("aria-details")).toBe(bubble()?.id);
        press(NEXT);
        await isAt("B");
        expect(page.panels.has("layers")).toBe(false);
    });
});

describe("what the drop points at", () => {
    /** Gives an element a place of its own. */
    const lay = (el: Element, x: number, y: number, width: number, height: number): void => {
        const box = { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
        // A property of its own: a spy on an element would stack on the one every element has.
        el.getBoundingClientRect = () => box as DOMRect;
    };
    const dropAt = (): string =>
        document.querySelector<HTMLElement>(".gl-guided-tour__drop")?.style.translate ?? "";
    const container = (): Element => {
        const [first] = document.body.children;
        if (!first) throw new Error("no map");
        return first;
    };
    const addPane = (...box: [number, number, number, number]): void => {
        const pane = document.createElement("div");
        pane.className = "gl-shell__pane";
        lay(pane, ...box);
        document.body.append(pane);
    };

    beforeEach(() => {
        vi.stubGlobal("innerWidth", 1000);
        vi.stubGlobal("innerHeight", 800);
        parts.push(part("demo", "map", [step("a", { isOnMap: true }), step("b")]));
        delete (parts[0]?.steps[0] as { fn?: string }).fn;
        lay(container(), 0, 100, 1000, 700);
    });

    it.each<[string, [number, number, number, number] | undefined, string]>([
        ["the middle of the map", undefined, "473px 450px"],
        ["what the left panel leaves", [0, 100, 400, 700], "673px 450px"],
        ["what the right panel leaves", [600, 100, 400, 700], "273px 450px"],
        ["what the bottom panel leaves", [0, 500, 1000, 300], "473px 300px"],
    ])("%s", async (_what, pane, expected) => {
        if (pane) addPane(...pane);
        await tour.follow();
        await isAt("A");
        expect(dropAt()).toBe(expected);
    });

    it("on a phone, the bubble stands on the bars", async () => {
        vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(150);
        const shell = document.createElement("div");
        shell.className = "gl-shell";
        shell.dataset["glLayout"] = "narrow";
        const nav = document.createElement("div");
        nav.className = "gl-shell__nav";
        lay(nav, 0, 640, 1000, 160);
        shell.append(nav);
        document.body.append(shell);
        await tour.follow();
        await isAt("A");
        press(NEXT);
        await isAt("B");
        expect(bubble()?.style.translate).toMatch(/ 482px$/);
    });

    it("looks again when the interface is drawn again under it, then gives up on it", async () => {
        await tour.follow();
        await isAt("A");
        press(NEXT);
        await isAt("B");
        page.button("b").remove();
        await until(() => page.calls.filter((call) => call === "reveal b").length === 2);
        await isAt("B");
        expect(page.button("b").getAttribute("aria-details")).toBe(bubble()?.id);
        // The step is the same: it is told once.
        expect(events.filter(([name]) => name === "step")).toHaveLength(2);
    });
});

describe("the map put back", () => {
    beforeEach(() => parts.push(part("demo", "map", [step("a"), step("b")])));

    it("gives back the theme, basemap, layers, filter, panels and view", async () => {
        page.panels.add("legend");
        page.filter = { search: "x" };
        await tour.follow();
        await isAt("A");
        key("x", page.button("a"));
        Object.assign(page, { theme: "two", basemap: "photo", filter: { search: "y" } });
        page.layers.set("huts", true);
        page.sources.set("huts", "user");
        page.panels.clear();
        Object.assign(page.view, { lat: 10, zoom: 3 });
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(page).toMatchObject({ theme: "one", basemap: "plan", filter: { search: "x" } });
        expect(page.layers.get("huts")).toBe(false);
        expect([...page.panels]).toEqual(["legend"]);
        expect(page.view).toMatchObject({ lat: 45, zoom: 9 });
    });

    it("puts back the rest when one part fails", async () => {
        page.panels.add("legend");
        await tour.follow();
        await isAt("A");
        page.theme = "two";
        page.basemap = "photo";
        page.panels.clear();
        const root = (globalThis as unknown as { GeoLeaf: { Baselayers: object } }).GeoLeaf;
        Object.assign(root.Baselayers, {
            setActive: () => {
                throw new Error("no such basemap");
            },
        });
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(page.theme).toBe("one");
        expect([...page.panels]).toEqual(["legend"]);
    });

    it("keeps the tilt a profile sets late, when the user touched nothing", async () => {
        await tour.follow();
        await isAt("A");
        page.view.pitch = 60;
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(page.view.pitch).toBe(60);
    });
});

describe("after a reload", () => {
    beforeEach(() => {
        parts.push(part("demo", "map", [step("a"), step("b")]), part("other", "find", [step("c")]));
    });

    async function interrupt(): Promise<NonNullable<ReturnType<typeof readResumePoint>>> {
        await tour.follow(["map", "find"]);
        await isAt("A");
        press(NEXT);
        await isAt("B");
        const point = readResumePoint();
        if (!point) throw new Error("nothing noted");
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(readResumePoint()).toBeNull();
        return point;
    }

    it("goes on at the same step, and still knows the map of before", async () => {
        const point = await interrupt();
        page.theme = "two";
        await tour.resume(point);
        await isAt("B");
        press(NEXT);
        await isAt("C");
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(page.theme).toBe("one");
    });

    it("goes on over another profile without putting the former one back", async () => {
        const point = await interrupt();
        Object.assign(page, { profile: "else", theme: "two" });
        await tour.resume(point);
        await isAt("B");
        press(QUIT);
        await until(() => events.at(-1)?.[0] === "ended");
        expect(page.theme).toBe("two");
    });

    it("opens the list when the chapter has nothing to show any more", async () => {
        const point = await interrupt();
        page.functions.clear();
        page.functions.add("c");
        await tour.resume({ ...point, chapters: ["map"] });
        await until(() => document.querySelector(SUMMARY));
        expect(tour.isRunning()).toBe(false);
    });
});

describe("the two windows", () => {
    const buttons = (): HTMLButtonElement[] => [
        ...document.querySelectorAll<HTMLButtonElement>(`${SUMMARY} button`),
    ];
    beforeEach(() => {
        parts.push(
            part("short", "essentials", [step("a")]),
            part("demo", "map", [step("b"), step("c")])
        );
    });

    it("« Start » follows the short chapter", async () => {
        void tour.openWelcome();
        await until(() => buttons()[0]);
        buttons()[0]?.click();
        await isAt("A");
        expect(readMemory().hasAnswered).toBe(true);
    });

    it("« Skip » is kept, and so is Escape", async () => {
        void tour.openWelcome();
        await until(() => buttons()[1]);
        key("Escape");
        await until(() => readMemory().hasAnswered);
        expect(document.querySelector(SUMMARY)).toBeNull();
        expect(tour.isRunning()).toBe(false);
    });

    it("« All chapters » opens the list; a chapter of it is followed alone", async () => {
        void tour.openWelcome();
        await until(() => buttons()[2]);
        buttons()[2]?.click();
        await until(() => buttons().length === 4);
        buttons()[2]?.click();
        await isAt("B");
        expect(events[0]).toEqual(["started", { chapters: ["map"] }]);
    });

    it("« Follow everything » plays the chapters in a row", async () => {
        await tour.openSummary();
        buttons()[0]?.click();
        await isAt("A");
        expect(document.querySelector(NEXT)?.textContent).toBe("Suivant");
        press(NEXT);
        await isAt("B");
        expect(events[0]).toEqual(["started", { chapters: ["essentials", "map"] }]);
    });

    it("is not answered by an application that goes away", async () => {
        void tour.openWelcome();
        await until(() => buttons()[0]);
        tour.destroy();
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(readMemory().hasAnswered).toBe(false);
    });

    it("has nothing to open on a map that has nothing to show", async () => {
        page.functions.clear();
        expect(await tour.openSummary()).toBe(false);
        expect(await tour.follow()).toBe(false);
        await tour.openWelcome();
        expect(document.querySelector(SUMMARY)).toBeNull();
    });
});
