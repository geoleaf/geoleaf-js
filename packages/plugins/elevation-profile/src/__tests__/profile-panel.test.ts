// @vitest-environment happy-dom
/**
 * From the button of a card to the curve, the cursor and the point on the map.
 *
 * happy-dom lays nothing out: the sizes are set by hand, and what a browser draws is not judged
 * here. The lines carry their altitudes, so nothing is fetched.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PANEL_DICTIONARIES } from "../lang/dictionaries.js";
import { destroyPanel, wireOpenButton } from "../open-button.js";
import { footerRow } from "../panel-content.js";

type Json = Record<string, unknown>;

const PLOT = { width: 500, height: 200 };
const CLIMB = [
    [6, 45, 1000],
    [6.005, 45, 1100],
    [6.01, 45, 1050],
];
const feature = (id: string, coordinates: unknown, type = "LineString", name = id): Json => ({
    id,
    properties: { name, secret: 1 },
    geometry: { type, coordinates },
});

let features: Json[] = [];
let config: Json = {};
let unwire: () => void;
let markers: { at: [number, number]; on: boolean }[] = [];
const easeTo = vi.fn();
const openSidePanel = vi.fn();
const matches = vi.fn(() => false);

class FakeMarker {
    private readonly seen = { at: [0, 0] as [number, number], on: false };
    constructor() {
        markers.push(this.seen);
    }
    setLngLat(at: [number, number]): this {
        this.seen.at = at;
        return this;
    }
    addTo(): this {
        this.seen.on = true;
        return this;
    }
    remove(): void {
        this.seen.on = false;
    }
}

const panel = (): HTMLElement | null =>
    document.querySelector(".gl-elevation-profile.gl-is-visible");
const slider = (): HTMLElement => panel()!.querySelector<HTMLElement>("[role=slider]")!;
const text = (selector: string): string => panel()?.querySelector(selector)?.textContent ?? "";
const drawn = (): Promise<unknown> =>
    vi.waitFor(() => expect(panel()?.querySelector("[role=slider]")).toBeTruthy(), {
        // The first test fetches the panel, and a loaded machine takes its time.
        timeout: 4000,
    });

/** A flat map, as much of it as the framing reads. */
const nativeMap = (container: HTMLElement): Json => ({
    getContainer: () => container,
    easeTo,
    getBearing: () => 0,
    getPitch: () => 0,
    getVerticalFieldOfView: () => 36.87,
    getTerrain: () => null,
    queryTerrainElevation: () => null,
    on: vi.fn(),
    off: vi.fn(),
});

/** A card on the page, and a press of its button. */
function press(featureId: string | null, surface = "gl-poi-popup", name = "Tour du lac") {
    const card = document.createElement("div");
    card.className = surface;
    const title = document.createElement("h3");
    title.className = `${surface}__title`;
    title.textContent = name;
    const button = document.createElement("button");
    card.append(title, button);
    document.body.append(card);
    button.focus();
    const close = vi.fn(() => card.remove());
    // A browser takes the focus off a button as it is disabled.
    const setBusy = vi.fn((busy: boolean) => busy && button.blur());
    const detail = {
        actionId: "elevation-profile.open",
        layerId: "trails",
        featureId,
        lngLat: { lng: 6, lat: 45 },
        properties: {},
        button,
        setBusy,
        close,
    };
    document.dispatchEvent(new CustomEvent("geoleaf:popup:action", { detail }));
    return { close, setBusy, card, button };
}

beforeEach(() => {
    features = [feature("a", CLIMB), feature("b", [...CLIMB].reverse())];
    config = {};
    markers = [];
    matches.mockReturnValue(false);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(PLOT.width);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(PLOT.height);
    vi.stubGlobal("matchMedia", () => ({ matches: matches() }));
    vi.stubGlobal("maplibregl", { Marker: FakeMarker });
    const map = document.createElement("div");
    map.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
    document.body.append(map);
    vi.stubGlobal("GeoLeaf", {
        I18n: {
            getLabel: (key: string) =>
                (PANEL_DICTIONARIES.en as Record<string, string>)[key] ?? key,
            getActiveLang: () => "en",
        },
        Config: { get: (key: string, or: unknown) => (key.endsWith("profile") ? config : or) },
        Core: { getMap: () => ({ getNativeMap: () => nativeMap(map) }) },
        Layers: {
            getFeatures: () => features,
            getFeatureById: (_layer: string, id: unknown) => features.find((f) => f["id"] === id),
        },
        FeatureInfo: { openSidePanel },
    });
    unwire = wireOpenButton();
});

afterEach(() => {
    unwire();
    destroyPanel();
    document.body.replaceChildren();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("opening", () => {
    it("draws the curve, the figures and the point at the start of the line", async () => {
        const { close, setBusy } = press("a");
        await drawn();
        expect(close).toHaveBeenCalledOnce();
        expect(setBusy.mock.calls).toEqual([[true], [false]]);
        expect(text(".gl-ep-title")).toBe("Profile — Tour du lac");
        expect(panel()!.getAttribute("aria-label")).toBe("Profile — Tour du lac");
        expect(text(".gl-ep-figures")).toContain("786 m");
        expect(panel()!.querySelectorAll(".gl-ep-ground").length).toBeGreaterThan(0);
        expect(markers).toEqual([{ at: [6, 45], on: true }]);
    });

    it("ignores the buttons of others", async () => {
        document.dispatchEvent(
            new CustomEvent("geoleaf:popup:action", { detail: { actionId: "routing.circuit" } })
        );
        await new Promise((r) => setTimeout(r, 20));
        expect(panel()).toBeNull();
    });

    it("replaces the circuit shown by the next one, in the same panel", async () => {
        press("a");
        await drawn();
        const first = panel();
        press("b", "gl-poi-popup", "Retour");
        await vi.waitFor(() => expect(markers).toHaveLength(2));
        expect(panel()).toBe(first);
        expect(document.querySelectorAll(".gl-elevation-profile")).toHaveLength(1);
        expect(text(".gl-ep-title")).toBe("Profile — Retour");
        expect(markers.map((m) => m.on)).toEqual([false, true]);
    });

    it("frames the line once", async () => {
        press("a");
        await drawn();
        expect(easeTo).toHaveBeenCalledOnce();
        expect(easeTo.mock.calls[0]![0].center[0]).toBeCloseTo(6.005, 4);
    });
});

describe("the cursor", () => {
    const key = (name: string): void =>
        void slider().dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));

    it("moves with the keyboard, says where it is, and takes the point along", async () => {
        press("a");
        await drawn();
        key("ArrowRight");
        expect(slider().getAttribute("aria-valuenow")).toBe("8");
        key("PageUp");
        expect(slider().getAttribute("aria-valuenow")).toBe("86");
        key("End");
        expect(slider().getAttribute("aria-valuetext")).toContain("altitude 1,050");
        expect(markers[0]!.at[0]).toBeCloseTo(6.01);
        key("Home");
        expect(slider().getAttribute("aria-valuenow")).toBe("0");
    });

    it("follows the mouse, pressed or not, and stays on the line", async () => {
        press("a");
        await drawn();
        const move = (clientX: number): void =>
            void slider().dispatchEvent(new MouseEvent("pointermove", { clientX, bubbles: true }));
        // The curve starts at 52 px and is 434 px wide.
        move(52 + 217);
        await vi.waitFor(() => expect(slider().getAttribute("aria-valuenow")).toBe("393"));
        move(2000);
        await vi.waitFor(() => expect(slider().getAttribute("aria-valuenow")).toBe("786"));
    });
});

describe("the card", () => {
    it("stays open beside the panel on a wide screen", async () => {
        const { close } = press("a", "gl-poi-sidepanel");
        await drawn();
        expect(close).not.toHaveBeenCalled();
    });

    it("gets the focus back on its button when Escape closes the panel", async () => {
        // The first press of the page is the one that fetches, and disables the button meanwhile.
        vi.resetModules();
        unwire();
        const fresh = await import("../open-button.js");
        unwire = fresh.wireOpenButton();
        const { button } = press("a", "gl-poi-sidepanel");
        await drawn();
        expect(panel()!.contains(document.activeElement)).toBe(true);
        slider().focus();
        slider().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        expect(panel()).toBeNull();
        expect(document.activeElement).toBe(button);
        fresh.destroyPanel();
    });

    it("gone with its popup, the focus is in the panel, and Escape closes it", async () => {
        press("a");
        await drawn();
        expect(panel()!.contains(document.activeElement)).toBe(true);
        document.activeElement!.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
        );
        expect(panel()).toBeNull();
    });

    it("leaves on a phone, and comes back whole when the panel closes", async () => {
        matches.mockReturnValue(true);
        const { close } = press("a", "gl-poi-sidepanel");
        await drawn();
        expect(close).toHaveBeenCalledOnce();
        panel()!.querySelector<HTMLElement>(".gl-ep-close")!.click();
        expect(panel()).toBeNull();
        expect(markers[0]!.on).toBe(false);
        expect(openSidePanel).toHaveBeenCalledOnce();
        expect(openSidePanel.mock.calls[0]![0]).toMatchObject({
            layerId: "trails",
            featureId: "a",
            properties: { name: "a", secret: 1 },
        });
    });

    it("does not come back over what took the panel's place", async () => {
        matches.mockReturnValue(true);
        press("a", "gl-poi-sidepanel");
        await drawn();
        document.body.classList.add("gl-immersive");
        await vi.waitFor(() => expect(panel()).toBeNull());
        document.body.classList.remove("gl-immersive");
        expect(openSidePanel).not.toHaveBeenCalled();
    });
});

describe("no curve", () => {
    const cases: [string, Json, Json, string][] = [
        ["a point", feature("x", [6, 45], "Point"), {}, "not a line"],
        [
            "pieces 1 km apart",
            feature("x", [CLIMB, CLIMB.map(([x, y, z]) => [x! + 0.02, y, z])], "MultiLineString"),
            {},
            "separate pieces",
        ],
        ["the plugin switched off", feature("x", CLIMB), { enabled: false }, "switched off"],
        [
            "no altitude anywhere",
            feature(
                "x",
                CLIMB.map(([x, y]) => [x, y])
            ),
            { fallbackDem: false },
            "No elevation data",
        ],
    ];
    it.each(cases)("says why: %s", async (_what, only, settings, sentence) => {
        features = [only];
        config = settings;
        press("x");
        await vi.waitFor(() => expect(text(".gl-ep-message")).toContain(sentence));
        expect(markers).toEqual([]);
    });

    it("offers to try again when the host did not answer", async () => {
        features = [
            feature(
                "x",
                CLIMB.map(([x, y]) => [x, y])
            ),
        ];
        config = { dem: { url: "https://dem.test/{z}/{x}/{y}.png", attribution: "©" } };
        const fetcher = vi.fn(() => Promise.reject(new TypeError("down")));
        vi.stubGlobal("fetch", fetcher);
        press("x");
        await vi.waitFor(() => expect(text(".gl-ep-message")).toContain("could not be read"));
        const before = fetcher.mock.calls.length;
        panel()!.querySelector<HTMLElement>(".gl-ep-retry")!.click();
        await vi.waitFor(() => expect(fetcher.mock.calls.length).toBeGreaterThan(before));
        await vi.waitFor(() => expect(text(".gl-ep-message")).toContain("could not be read"));

        // The device knows it has no network: there is no connection to check.
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        panel()!.querySelector<HTMLElement>(".gl-ep-retry")!.click();
        await vi.waitFor(() => expect(text(".gl-ep-message")).toContain("unavailable offline"));
        expect(panel()!.querySelector(".gl-ep-retry")).toBeTruthy();
    });
});

describe("text from the data and the profile", () => {
    const ATTACK = `<img src=x onerror="globalThis.hacked=1">`;

    it("writes a name as it is, never as markup", async () => {
        press("a", "gl-poi-popup", `Tour ${ATTACK}`);
        await drawn();
        expect(panel()!.querySelector("img")).toBeNull();
        expect(text(".gl-ep-title")).toContain("<img");
    });

    it("keeps of a credit its text, and a link only to one secure address", () => {
        const credit = (written: string): HTMLElement => footerRow([written]);
        const plain = credit(`${ATTACK}<a href="javascript:alert(1)" onclick="x()">© Evil</a>`);
        expect(plain.querySelector("img, a")).toBeNull();
        expect(plain.textContent).toContain("© Evil");

        const link = credit(`<a href='https://mapterhorn.com/attribution' onclick="x()">© M</a>`);
        const a = link.querySelector("a")!;
        expect(a.getAttributeNames().sort()).toEqual(["href", "rel", "target"]);
        expect(a.href).toBe("https://mapterhorn.com/attribution");

        for (const written of [
            `<a href="http://example.com">x</a>`,
            `<a href="https://a.test">x</a> <a href="https://b.test">y</a>`,
        ]) {
            expect(credit(written).querySelector("a")).toBeNull();
        }
    });
});

describe("the dictionaries", () => {
    it("hold the same strings in the six languages", () => {
        const keys = Object.keys(PANEL_DICTIONARIES.fr).sort();
        for (const dict of Object.values(PANEL_DICTIONARIES)) {
            expect(Object.keys(dict).sort()).toEqual(keys);
        }
    });
});
