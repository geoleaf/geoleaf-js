/**
 * The steps a profile writes: replaced, added, taken away by function; nothing of a faulty entry
 * reaches the tour, and no markup reaches the bubble.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TourPart } from "../tour/model.js";
import { withProfileSteps } from "../tour/profile-steps.js";

const step = (id: string, fn: string) => ({ id, fn });
const PARTS: readonly TourPart[] = [
    { id: "essentials", chapter: "essentials", steps: [step("list", "core.layers")] },
    {
        id: "layers",
        chapter: "themes",
        steps: [step("open", "core.layers"), step("hide", "core.layers"), step("other", "x.y")],
    },
];
const warn = vi.fn();

/** What each sub-tutorial is left with, for these entries. */
function played(steps: unknown): Record<string, string[]> {
    vi.stubGlobal("GeoLeaf", {
        Config: {
            get: (path: string, fallback: unknown) =>
                path === "modules.guided-tour.steps" ? steps : fallback,
        },
        Log: { warn },
    });
    return Object.fromEntries(
        withProfileSteps(PARTS).map(({ id, steps: own }) => [id, own.map((one) => one.id)])
    );
}
const TEXTS = { title: "A", text: "B" };

afterEach(() => {
    vi.unstubAllGlobals();
    warn.mockClear();
});

describe("steps of a profile", () => {
    it("leaves the tour as it is without any", () => {
        expect(played([])).toEqual({ essentials: ["list"], layers: ["open", "hide", "other"] });
    });

    it("replaces the steps about a function, in every chapter", () => {
        expect(played([{ function: "core.layers", ...TEXTS }])).toEqual({
            essentials: ["profile-1"],
            layers: ["profile-1", "other"],
        });
    });

    it("adds one after them, outside the short chapter", () => {
        expect(played([{ function: "core.layers", action: "add", ...TEXTS }])).toEqual({
            essentials: ["list"],
            layers: ["open", "hide", "profile-1", "other"],
        });
    });

    it("🛑 opens the short chapter with what the map is about", () => {
        played([{ function: "shell.title", action: "open", ...TEXTS }]);
        const first = withProfileSteps(PARTS).filter((part) => part.chapter === "essentials");
        expect(first.flatMap((part) => part.steps.map((one) => one.id))).toEqual([
            "profile-1",
            "list",
        ]);
    });

    it("takes them away", () => {
        expect(played([{ function: "core.layers", action: "remove" }])).toEqual({
            essentials: [],
            layers: ["other"],
        });
    });

    it("gives a function of the host its own sub-tutorial, in the chapter named", () => {
        played([{ function: "host.report", chapter: "share", ...TEXTS }]);
        expect(withProfileSteps(PARTS).at(-1)).toMatchObject({
            id: "profile-1",
            chapter: "share",
            steps: [{ fn: "host.report", texts: { title: "A", text: "B" } }],
        });
    });

    it("drops the markup of a text", () => {
        played([
            { function: "x.y", title: "<b>Wells</b>", text: "See <img src=x onerror=alert(1)>all" },
        ]);
        expect(withProfileSteps(PARTS)[1]?.steps.at(-1)?.texts).toEqual({
            title: "Wells",
            text: "See all",
        });
    });

    it.each([
        ["not an object", "core.layers"],
        ["no function", { ...TEXTS }],
        ["an unknown action", { function: "x.y", action: "hide", ...TEXTS }],
        ["an unknown chapter", { function: "x.y", chapter: "end", ...TEXTS }],
        ["no text", { function: "x.y", title: "A" }],
    ])("ignores an entry with %s, and says so", (_, entry) => {
        expect(played([entry])).toEqual({
            essentials: ["list"],
            layers: ["open", "hide", "other"],
        });
        expect(warn).toHaveBeenCalledOnce();
    });
});
