/** The start of the header: a choice shows when there is one to make, and nothing else does. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBannerTitle } from "../../src/kernel/ui/shell/banner-title.ts";
import { shareSettings, type HeaderChoice } from "../../src/kernel/ui/shell/drawn-menu.ts";
import type { PlacedItem } from "../../src/kernel/ui/menu/resolve-menu.ts";
import { getLabel } from "../../src/utils/i18n/i18n.ts";

const G = globalThis as typeof globalThis & { GeoLeaf?: Record<string, unknown> };
const onChange = vi.fn();
const setTheme = vi.fn(async () => undefined);

function serveThemes(...ids: string[]): void {
    const themes = ids.map((id) => ({ id, label: `Thème ${id}`, type: "primary" }));
    G.GeoLeaf = {
        Config: { getActiveProfile: () => ({ displayLabel: "Monde" }) },
        ThemeSelector: {
            getOfferedThemes: () => themes,
            getCurrentTheme: () => ids[0],
            setTheme,
        },
    };
}

const fn = (id: string, control: unknown): PlacedItem =>
    ({ id, label: id, zone: "settings", control }) as unknown as PlacedItem;
const PROFILE = fn("profile", {
    type: "choice",
    isInHeader: true,
    getOptions: () => [
        { value: "a", label: "Monde" },
        { value: "b", label: "Europe" },
    ],
    getValue: () => "a",
    onChange,
});
const choices = (): readonly HeaderChoice[] => shareSettings([PROFILE]).choices ?? [];

/** The buttons of the title a user sees, by their text. */
const shown = (el: HTMLElement): string[] =>
    [...el.querySelectorAll<HTMLElement>("button")]
        .filter((b) => !b.closest("[hidden]") && !b.closest(".gl-shell__list"))
        .map((b) => b.textContent);

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
    document.body.innerHTML = "";
    delete G.GeoLeaf;
});

function mount(given: readonly HeaderChoice[] | null) {
    const title = createBannerTitle(true);
    document.body.append(title.el);
    title.setChoices(given);
    return title;
}

describe("the start of the header", () => {
    it("shows the profile, then the theme, each with its own list", () => {
        serveThemes("1", "2");
        const { el } = mount(choices());
        expect(shown(el)).toEqual(["Monde", "Thème 1"]);
        const [profile, theme] = el.querySelectorAll("button");
        expect(profile?.getAttribute("aria-label")).toBe("profile, Monde");
        expect(theme?.getAttribute("aria-label")).toBe(
            `${getLabel("aria.toolbar.themes")}, Thème 1`
        );
    });

    it.each([
        ["one theme: the profile alone", ["1"], true, ["Monde"]],
        ["one profile: the theme alone", ["1", "2"], false, ["Thème 1"]],
        ["one of each: nothing", ["1"], false, []],
    ])("%s", (_case, themes, hasProfiles, expected) => {
        serveThemes(...themes);
        const { el } = mount(hasProfiles ? choices() : []);
        expect(shown(el)).toEqual(expected);
        if (expected.length === 0) expect(el.textContent).toBe("");
    });

    it("a phone has one button, for the theme, that says the profile too", () => {
        serveThemes("1", "2");
        expect(shown(mount(null).el)).toEqual(["Monde, Thème 1"]);
        serveThemes("1");
        expect(shown(mount(null).el)).toEqual([]);
    });

    // On one line a long name overflows in width; on the two lines of a phone, in height only.
    it.each(["Width", "Height"] as const)(
        "a phone short of room, in %s, keeps the theme",
        (side) => {
            serveThemes("1", "2");
            const { el, fit } = mount(null);
            const name = el.querySelector<HTMLElement>(".gl-shell__name");
            if (!name) throw new Error("no name");
            let room = 10;
            vi.spyOn(name, `scroll${side}`, "get").mockImplementation(
                () => name.textContent.length
            );
            vi.spyOn(name, `client${side}`, "get").mockImplementation(() => room);
            fit();
            expect(name.textContent).toBe("Thème 1");
            room = 100;
            fit();
            expect(name.textContent).toBe("Monde, Thème 1");
        }
    );

    it("changes the profile from its list, and does nothing for the one in force", () => {
        serveThemes("1");
        const { el } = mount(choices());
        const pick = (value: string): void => {
            el.querySelector("button")?.click();
            el.querySelector<HTMLElement>(`[data-gl-value="${value}"]`)?.click();
        };
        pick("a");
        expect(onChange).not.toHaveBeenCalled();
        pick("b");
        expect(onChange).toHaveBeenCalledExactlyOnceWith("b");
        expect(el.querySelector(".gl-shell__list")).toBeNull();
    });

    it("follows the themes once they are known", () => {
        serveThemes("1");
        const { el, dispose } = mount([]);
        expect(shown(el)).toEqual([]);
        serveThemes("1", "2");
        document.dispatchEvent(new Event("geoleaf:themes:ready"));
        expect(shown(el)).toEqual(["Thème 1"]);
        dispose();
    });
});

describe("the settings, once the header has taken its part", () => {
    it("lose the choice, and the line that no longer separates anything", () => {
        const other = fn("language", { type: "choice" });
        const { rest } = shareSettings([PROFILE, { separator: true }, other]);
        expect(rest).toEqual([other]);
    });
});
