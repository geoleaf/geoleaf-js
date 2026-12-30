// @vitest-environment happy-dom
/**
 * From the button of a card to the curve, the cursor and the point on the map.
 *
 * happy-dom lays nothing out: the sizes are set by hand, and what a browser draws is not judged
 * here. The lines carry their altitudes, so nothing is fetched.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { langTable } from "@geoleaf/build-config/vitest/lang-table.mjs";
import { destroyPanel, leavePanel, showPanel, wireOpenButton } from "../open-button.js";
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
let ui: ReturnType<typeof createFakeInterface>;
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

const ENGLISH = langTable(import.meta.url, "en");

const panel = (): HTMLElement | null => ui.holder.querySelector(".gl-elevation-profile");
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
    vi.stubGlobal("matchMedia", () => ({
        matches: matches(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
    vi.stubGlobal("maplibregl", { Marker: FakeMarker });
    const map = document.createElement("div");
    map.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 800);
    document.body.append(map);
    ui = createFakeInterface();
    ui.UI.registerPanelPane({
        id: "elevation-profile",
        selector: ".gl-elevation-profile",
        onOpen: () => void showPanel(),
        onClose: leavePanel,
    });
    vi.stubGlobal("GeoLeaf", {
        UI: ui.UI,
        I18n: {
            getLabel: (key: string) => ENGLISH[key] ?? key,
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
        expect(text(".gl-ep-title")).toBe("Tour du lac");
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
        expect(text(".gl-ep-title")).toBe("Retour");
        expect(markers.map((m) => m.on)).toEqual([false, true]);
    });

    it("frames the line once", async () => {
        press("a");
        await drawn();
        expect(easeTo).toHaveBeenCalledOnce();
        expect(easeTo.mock.calls[0]![0].center[0]).toBeCloseTo(6.005, 4);
    });
});

describe("the panel, opened from the menu", () => {
    it("says where a profile comes from, and gives way to the first one", async () => {
        ui.UI.openPane("elevation-profile");
        await vi.waitFor(() => expect(text(".gl-ep-message")).not.toBe(""));
        press("a");
        await drawn();
        expect(panel()!.querySelector(".gl-ep-message")).toBeNull();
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

    it("leaves on a phone, and comes back whole when the panel closes", async () => {
        matches.mockReturnValue(true);
        const { close } = press("a", "gl-poi-sidepanel");
        await drawn();
        expect(close).toHaveBeenCalledOnce();
        ui.UI.closePane();
        expect(panel()).toBeNull();
        expect(markers[0]!.on).toBe(false);
        await vi.waitFor(() => expect(openSidePanel).toHaveBeenCalledOnce());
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
        ui.UI.registerPanelPane({ id: "other", selector: ".other" });
        ui.UI.openPane("other");
        expect(panel()).toBeNull();
        await new Promise((resolve) => setTimeout(resolve, 10));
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
        const keys = Object.keys(langTable(import.meta.url, "fr")).sort();
        expect(keys.length).toBeGreaterThan(10);
        for (const code of ["en", "es", "pt", "it", "de"]) {
            expect(Object.keys(langTable(import.meta.url, code)).sort()).toEqual(keys);
        }
    });
});
