/**
 * The two bars whose content depends on the moment: a row short of room, and the status bar.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAdopter } from "../../src/kernel/ui/shell/adopter.ts";
import { createMapButtons, syncPositionButton } from "../../src/kernel/ui/shell/map-buttons.ts";
import { buildSettingsList } from "../../src/kernel/ui/shell/settings-list.ts";
import { createStatusBar } from "../../src/kernel/ui/shell/status-bar.ts";
import { createStrip, type StripEntry } from "../../src/kernel/ui/shell/strip.ts";
import { getLabel } from "../../src/utils/i18n/i18n.ts";

const G = globalThis as typeof globalThis & { GeoLeaf?: Record<string, unknown> };

afterEach(() => {
    document.body.innerHTML = "";
    delete G.GeoLeaf;
    vi.restoreAllMocks();
});

/** A row where each button is worth 1 and `room` of them hold. */
function stripWithRoom(room: number, doesKeepPressed: boolean, entries: readonly StripEntry[]) {
    const strip = createStrip({ label: "row", doesKeepPressed });
    document.body.append(strip.el);
    const row = strip.el.firstElementChild;
    if (!(row instanceof HTMLElement)) throw new Error("no row");
    const shown = () => [...row.children].filter((c) => c instanceof HTMLElement && !c.hidden);
    vi.spyOn(row, "scrollWidth", "get").mockImplementation(() => shown().length * 10);
    vi.spyOn(row, "clientWidth", "get").mockReturnValue(room * 10);
    strip.setEntries(entries);
    const more = strip.el.querySelector<HTMLElement>(".gl-shell__anchor");
    if (!more) throw new Error("no more button");
    return {
        strip,
        more,
        shown: () => shown().map((c) => c.textContent || "|"),
        list: () => {
            more.querySelector("button")?.click();
            return [...more.querySelectorAll(".gl-shell__list button")].map((b) => b.textContent);
        },
    };
}
const entry = (label: string, isPressed = false): StripEntry => ({
    id: `test.${label}`,
    label,
    isPressed: () => isPressed,
    run: vi.fn(),
});

describe("a row short of room", () => {
    it("keeps everything, and no « More », when all fits", () => {
        const { shown, more } = stripWithRoom(3, false, [entry("a"), entry("b"), entry("c")]);
        expect(shown()).toEqual(["a", "b", "c"]);
        expect(more.hidden).toBe(true);
    });

    it("sends the end to the list, without a line left at the end of the row", () => {
        const { shown, list } = stripWithRoom(2, false, [entry("a"), null, entry("b"), entry("c")]);
        expect(shown()).toEqual(["a"]);
        expect(list()).toEqual(["b", "c"]);
    });

    it("🛑 says a state on a button, never on a field: `aria-pressed` is not allowed there", () => {
        const holder = document.createElement("div");
        const field = { id: "test.field", label: "f", isPressed: () => true, run: vi.fn(), holder };
        const { strip } = stripWithRoom(3, false, [entry("a", true), field]);
        strip.refresh();
        expect(strip.el.querySelector("button")?.getAttribute("aria-pressed")).toBe("true");
        expect(holder.hasAttribute("aria-pressed")).toBe(false);
    });

    it("keeps the first entry whatever the room", () => {
        expect(stripWithRoom(0, false, [entry("a"), entry("b")]).shown()).toEqual(["a"]);
    });

    it("keeps the open tab in the row; an open function marks « More » instead", () => {
        const entries = [entry("a"), entry("b"), entry("c", true)];
        expect(stripWithRoom(2, true, entries).shown()).toEqual(["a", "c"]);
        // Room for one: the open tab, whole, rather than the first one and a sliver of it.
        expect(stripWithRoom(1, true, entries).shown()).toEqual(["c"]);
        const ribbon = stripWithRoom(2, false, entries);
        expect(ribbon.shown()).toEqual(["a", "b"]);
        expect(ribbon.more.querySelector("button")?.classList.contains("gl-is-active")).toBe(true);
    });
});

describe("the number of a button", () => {
    const counted = (label: string, n: number): StripEntry => ({
        id: `test.${label}`,
        label,
        isPressed: () => false,
        run: vi.fn(),
        count: () => (n > 0 ? { count: n, text: `${n} on` } : undefined),
    });
    const spoken = (el: Element | null) =>
        [...(el?.querySelectorAll(":scope > .gl-shell__count > *") ?? [])].map((part) => [
            part.textContent,
            part.getAttribute("aria-hidden"),
        ]);

    it("is a figure for the eye and a sentence for a screen reader, and goes with zero", () => {
        const { strip } = stripWithRoom(3, false, [counted("a", 2)]);
        const button = strip.el.querySelector("button");
        expect(spoken(button)).toEqual([
            ["2", "true"],
            ["2 on", null],
        ]);
        strip.setEntries([counted("a", 0)]);
        expect(button?.querySelector(".gl-shell__count")).toBeNull();
    });

    it("🛑 is on « More » when its button is in the list, and only then", () => {
        const entries = [entry("a"), counted("b", 1), counted("c", 2)];
        const short = stripWithRoom(1, false, entries).more.querySelector("button");
        expect(spoken(short)).toEqual([
            ["3", "true"],
            ["1 on, 2 on", null],
        ]);
        const wide = stripWithRoom(3, false, entries).more.querySelector("button");
        expect(spoken(wide)).toEqual([]);
    });
});

describe("a row drawn again", () => {
    it("keeps its buttons, the focus and what they run now: a pane gives the focus back to one", () => {
        const { strip } = stripWithRoom(3, false, [entry("a"), entry("b")]);
        const button = strip.el.querySelector<HTMLElement>('[data-gl-function="test.a"]');
        button?.focus();
        const next = entry("a", true);
        strip.setEntries([entry("c"), { ...next, label: "A" } as StripEntry]);
        expect(document.activeElement).toBe(button);
        expect([button?.textContent, button?.getAttribute("aria-pressed")]).toEqual(["A", "true"]);
        button?.click();
        expect(next?.run).toHaveBeenCalledOnce();
    });
});

describe("a function whose module loads at the first press", () => {
    it("🛑 gets its state once the module has said that it opens a panel", () => {
        const isPressed = vi.fn<() => boolean | undefined>();
        const late = { id: "test.late", label: "late", isPressed, run: vi.fn() };
        const { strip } = stripWithRoom(2, false, [late]);
        const button = strip.el.querySelector("button");
        expect(button?.hasAttribute("aria-pressed")).toBe(false);
        isPressed.mockReturnValue(true);
        strip.refresh();
        expect(button?.getAttribute("aria-pressed")).toBe("true");
    });
});

describe("a choice of the settings", () => {
    const draw = () => {
        const control = {
            type: "choice" as const,
            getValue: () => "fr",
            getOptions: () => [
                { value: "fr", label: "Français" },
                { value: "en", label: "English" },
            ],
            onChange: vi.fn(),
        };
        const list = buildSettingsList(
            [{ id: "language", label: "Langue", module: "x", kind: "setting", control } as never],
            vi.fn()
        );
        document.body.append(list);
        return list.querySelector("select");
    };

    it("opens on an arrow instead of choosing: a language reloads the page", () => {
        const select = draw();
        if (!select) throw new Error("no list");
        const showPicker = vi.fn();
        Object.assign(select, { showPicker });
        const press = (key: string) => {
            const e = new KeyboardEvent("keydown", { key, cancelable: true });
            select.dispatchEvent(e);
            return e.defaultPrevented;
        };
        expect([press("ArrowDown"), press("Tab")]).toEqual([true, false]);
        expect(showPicker).toHaveBeenCalledOnce();
    });
});

describe("the position button", () => {
    it("says whether the position is followed", () => {
        document.body.innerHTML = `<div class="geoleaf-ctrl-geolocation"><a aria-pressed="false"></a></div>`;
        const own = document.querySelector("a");
        own?.addEventListener("click", () => own.setAttribute("aria-pressed", "true"));
        const buttons = createMapButtons(null, true);
        const button = buttons.querySelector("button");
        expect(button?.getAttribute("aria-pressed")).toBe("false");
        button?.click();
        expect(button?.getAttribute("aria-pressed")).toBe("true");
        own?.setAttribute("aria-pressed", "false");
        syncPositionButton(buttons);
        expect(button?.getAttribute("aria-pressed")).toBe("false");
    });
});

describe("the status bar", () => {
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    const status = { online: true, owed: 0, quarantined: 0 };

    async function text(hasQueue: boolean, queue: object): Promise<string | null | undefined> {
        G.GeoLeaf = { Storage: { getSyncStatus: () => Promise.resolve(queue) } };
        const adopter = createAdopter();
        const bar = createStatusBar(adopter, hasQueue);
        await settle();
        adopter.release();
        bar.dispose();
        return bar.el.querySelector(".gl-shell__network")?.textContent;
    }

    it("says the connection and what waits", async () => {
        expect(await text(true, status)).toBe(
            `${getLabel("ui.sync.online")} · ${getLabel("ui.sync.none_pending")}`
        );
        expect(await text(true, { online: false, owed: 3, quarantined: 1 })).toBe(
            `${getLabel("ui.sync.offline")} · ${getLabel("ui.sync.pending_many", "3")}, ${getLabel("ui.sync.quarantined_one")}`
        );
        // A capture of a layer without a server: « nothing pending » alone hid it.
        expect(await text(true, { ...status, kept: 1 })).toBe(
            `${getLabel("ui.sync.online")} · ${getLabel("ui.sync.kept_one")}`
        );
        expect(await text(true, { ...status, unread: true })).toContain(getLabel("ui.sync.unread"));
    });

    it("says the connection alone when nothing can wait on the device", async () => {
        expect(await text(false, status)).toBe(getLabel("ui.sync.online"));
    });

    it("holds the scale and the credits, late ones included, and gives them back", async () => {
        document.body.innerHTML = `<div class="map"><i class="maplibregl-ctrl-attrib"></i></div>`;
        const before = document.body.innerHTML;
        const adopter = createAdopter();
        const bar = createStatusBar(adopter, false);
        document.body.append(bar.el);
        expect(bar.el.querySelector(".maplibregl-ctrl-attrib")).not.toBeNull();
        const scale = document.createElement("div");
        scale.className = "gl-scale-main-wrapper";
        document.querySelector(".map")?.append(scale);
        await settle();
        expect(bar.el.contains(scale)).toBe(true);
        adopter.release();
        bar.dispose();
        bar.el.remove();
        scale.remove();
        expect(document.body.innerHTML).toBe(before);
    });
});
