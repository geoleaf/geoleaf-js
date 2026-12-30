/** What the interface shows while measuring, and what each option does. */
import { createFakeInterface } from "@geoleaf/build-config/vitest/fake-interface.mjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getMeasureConfig } from "../config.js";
import { clearRecap, destroyRecap, forgetValue, initRecap, renderRecap } from "../recap.js";
import {
    bindOptions,
    closeOptions,
    firstTool,
    getCurrentTool,
    getCurrentUnits,
    openOptions,
    resetOptions,
    selectTool,
    setActiveTool,
    setCurrentUnits,
} from "../tool-options.js";
import type { MeasureConfig } from "../types.js";
import { installMockGeoLeaf, uninstallMockGeoLeaf } from "./setup.js";

type OptionCallbacks = Parameters<typeof bindOptions>[1];

let page: ReturnType<typeof createFakeInterface>;
let callbacks: { [K in keyof OptionCallbacks]: ReturnType<typeof vi.fn<OptionCallbacks[K]>> };

/** Starts the tool the way the interface does. */
function open(overrides: Partial<MeasureConfig> = {}): void {
    bindOptions({ ...getMeasureConfig(), ...overrides }, callbacks);
    page.UI.registerMapTool({ id: "measure.tool", start: openOptions, stop: closeOptions });
    page.UI.openMapTool("measure.tool");
}

/** The core's map access, offered or not: without it, nothing can be typed. */
function offerMapAccess(): void {
    Object.assign((globalThis as { GeoLeaf?: object }).GeoLeaf ?? {}, {
        Introspection: {
            getCapabilityStatus: () => [{ id: "map-access", embarked: true, enabled: true }],
        },
        MapAccess: {
            isEnabled: () => true,
            openFeature: () => true,
            pickPoint: () => Promise.resolve(null),
            pickExtent: () => Promise.resolve(null),
            startPointSession: () => Promise.resolve({ points: () => [], stop: () => undefined }),
        },
    });
}

const labels = (): (string | undefined)[] =>
    page.options().map((o) => o.label ?? o.text ?? o.heading);
const pressed = (): (string | undefined)[] =>
    page
        .options()
        .filter((o) => o.isPressed)
        .map((o) => o.label);

beforeEach(() => {
    page = createFakeInterface();
    installMockGeoLeaf();
    Object.assign((globalThis as { GeoLeaf?: object }).GeoLeaf ?? {}, { UI: page.UI });
    callbacks = {
        onToolSelect: vi.fn(),
        onUnitsChange: vi.fn(),
        onClearAll: vi.fn(),
        onExport: vi.fn(),
    };
    initRecap();
});

afterEach(() => {
    resetOptions();
    destroyRecap();
    page.holder.remove();
    uninstallMockGeoLeaf();
});

describe("what is offered", () => {
    it("the kinds, the value, the units, then what applies to the whole drawing", () => {
        open();
        expect(labels()).toEqual([
            "measure.tool.distance",
            "measure.tool.gps",
            "measure.tool.rect",
            "measure.tool.circle",
            "measure.tool.polygon",
            "measure.tool.annotationTooltip",
            "measure.hint.pick",
            "measure.btn.clear",
            "measure.btn.export",
            "measure.units.title",
            "~ m",
            "~ m²",
        ]);
    });

    it("only the kinds the profile enables, and a start arms the first that waits for the map", () => {
        open({ enabledTools: ["gps", "rect"] });
        expect(labels().slice(0, 2)).toEqual(["measure.tool.gps", "measure.tool.rect"]);
        expect(firstTool()).toBe("rect");
        bindOptions({ ...getMeasureConfig(), enabledTools: ["gps"] }, callbacks);
        expect(firstTool()).toBeNull();
    });

    it("the value takes the place of the hint, and gives it back", () => {
        open();
        renderRecap([], { perimeterStr: "2 km" });
        expect(labels()).toContain("2 km");
        forgetValue();
        expect(labels()).toContain("measure.hint.pick");
    });

    it("draws nothing once closed", () => {
        open();
        const before = page.options();
        closeOptions();
        selectTool("rect");
        expect(page.options()).toBe(before);
    });
});

describe("arming a kind", () => {
    it("a press arms and tells; a second one disarms", () => {
        open();
        page.press("measure.tool.circle");
        expect(callbacks.onToolSelect).toHaveBeenLastCalledWith("circle", undefined);
        expect(pressed()).toEqual(["measure.tool.circle"]);
        expect(labels()).toContain("measure.hint.draw");
        page.press("measure.tool.circle");
        expect(callbacks.onToolSelect).toHaveBeenLastCalledWith(null, undefined);
        expect(getCurrentTool()).toBeNull();
    });

    it("🛑 the keyboard starts its own run on a kind already armed for the mouse", () => {
        const button = document.body.appendChild(document.createElement("button"));
        button.focus();
        open();
        selectTool("distance");
        page.press("measure.tool.distance", true);
        expect(callbacks.onToolSelect).toHaveBeenLastCalledWith("distance", button);
        page.press("measure.tool.distance", true);
        expect(callbacks.onToolSelect).toHaveBeenLastCalledWith(null, undefined);
        button.remove();
    });

    it("🛑 setActiveTool shows the state without telling: the tools are already down", () => {
        open();
        setActiveTool("rect");
        expect(pressed()).toEqual(["measure.tool.rect"]);
        expect(callbacks.onToolSelect).not.toHaveBeenCalled();
    });
});

describe("typing the points", () => {
    const type = () => page.options().find((o) => o.label === "measure.tool.type");

    it("is not offered without the core's pointer", () => {
        open();
        expect(type()).toBeUndefined();
    });

    it("🛑 a screen reader's press is a mouse's: a button of its own starts the keyboard run", () => {
        offerMapAccess();
        const button = document.body.appendChild(document.createElement("button"));
        button.focus();
        open();
        expect(type()?.isDisabled).toBe(true);
        page.press("measure.tool.distance");
        expect(type()?.isDisabled).toBe(false);
        page.press("measure.tool.type");
        expect(callbacks.onToolSelect).toHaveBeenLastCalledWith("distance", button);
        button.remove();
    });

    it("🛑 gives the focus back to the kind: at the end of the run, its own button is of no use", () => {
        offerMapAccess();
        const group = document.body.appendChild(document.createElement("div"));
        group.innerHTML = '<button aria-pressed="true"></button><button></button>';
        group.querySelectorAll("button")[1]?.focus();
        open();
        selectTool("distance");
        page.press("measure.tool.type");
        expect(callbacks.onToolSelect).toHaveBeenLastCalledWith(
            "distance",
            group.querySelector("button")
        );
        group.remove();
    });

    it("is of no use with a kind that asks for no point", () => {
        offerMapAccess();
        open();
        page.press("measure.tool.gps");
        expect(type()?.isDisabled).toBe(true);
    });
});

describe("units", () => {
    it("each button goes round its units and tells", () => {
        open();
        const seen: string[] = [];
        for (const label of ["~ m", "m", "km"]) {
            page.press(label);
            seen.push(getCurrentUnits().distance);
        }
        expect(seen).toEqual(["m", "km", "auto"]);
        expect(callbacks.onUnitsChange).toHaveBeenLastCalledWith({ distance: "auto" });
        for (const label of ["~ m²", "m²", "ha", "km²"]) page.press(label);
        expect(getCurrentUnits().area).toBe("auto");
    });

    it("their name holds the text shown, for a voice command", () => {
        open();
        for (const unit of ["auto", "m", "km"] as const) {
            setCurrentUnits({ distance: unit });
            const shown = page.options()[10]!;
            expect(shown.description).toContain(shown.label);
        }
    });

    it("start from the profile's", () => {
        open({ defaultDistanceUnit: "km", defaultAreaUnit: "ha" });
        expect(getCurrentUnits()).toEqual({ distance: "km", area: "ha" });
    });
});

describe("the rest", () => {
    it("the vertices are listed while there is a measure under way", () => {
        open();
        expect(labels()).not.toContain("measure.recap.title");
        renderRecap([{ index: 1, coordStr: "1 ; 2", lengthStr: "" }], { perimeterStr: "2 km" });
        expect(labels()).toContain("measure.recap.title");
        expect(page.holder.querySelectorAll(".gl-measure-recap tbody tr")).toHaveLength(1);
        clearRecap();
        expect(labels()).not.toContain("measure.recap.title");
        // The value stays: it is the result just measured.
        expect(labels()).toContain("2 km");
    });

    it("clears and exports", () => {
        open();
        page.press("measure.btn.clear");
        page.press("measure.btn.export");
        expect(callbacks.onClearAll).toHaveBeenCalledTimes(1);
        expect(callbacks.onExport).toHaveBeenCalledTimes(1);
    });
});
