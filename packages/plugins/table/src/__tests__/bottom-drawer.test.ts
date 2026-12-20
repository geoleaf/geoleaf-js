/**
 * The table as a bottom panel — what the shared panel of `@geoleaf/host-runtime` asks of it.
 *
 * The panel itself is tested in its library. Here: that the table closes through its OWN close
 * when asked — its buttons, its event —, whether by Escape or by another bottom panel, that panel
 * being the one of another plugin, hence of another copy of the library.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetGeoLeaf } from "./_helpers/geoleaf-global.js";
import { Table } from "../table-api.js";

/** The slot every copy of the library reads, spelled as another bundle would. */
const SLOT = Symbol.for("geoleaf.host-runtime.bottom-panel");
const slot = () => Reflect.get(document, SLOT) as { current: { requestClose(): void } | null };

const closed = vi.fn();

beforeEach(() => {
    resetGeoLeaf();
    closed.mockClear();
    document.addEventListener("geoleaf:table:closed", closed);
    Table.init({ map: { on: vi.fn(), off: vi.fn() } as never });
});

afterEach(() => {
    Table.destroy();
    document.removeEventListener("geoleaf:table:closed", closed);
    document.body.innerHTML = "";
});

const panel = () => document.querySelector<HTMLElement>(".gl-table-panel");

describe("the table as a bottom panel", () => {
    it("is a named region, with a named handle", () => {
        expect(panel()?.getAttribute("role")).toBe("region");
        expect(panel()?.getAttribute("aria-label")).toBeTruthy();
        const handle = panel()?.querySelector(".gl-table-panel__resize-handle");
        expect(handle?.getAttribute("role")).toBe("separator");
        expect(handle?.getAttribute("aria-label")).toBeTruthy();
    });

    it("Escape inside closes the table, its event fired once", () => {
        Table.show();
        panel()?.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        );
        expect(Table.isOpen()).toBe(false);
        expect(closed).toHaveBeenCalledTimes(1);
    });

    it("opening it asks the panel already open to close", () => {
        const requestClose = vi.fn();
        Reflect.set(document, SLOT, { current: { requestClose } });
        Table.show();
        expect(requestClose).toHaveBeenCalledTimes(1);
        expect(Table.isOpen()).toBe(true);
    });

    it("another panel opening closes the table as its own button would", () => {
        Table.show();
        slot().current?.requestClose();
        expect(Table.isOpen()).toBe(false);
        expect(document.body.classList.contains("gl-table-open")).toBe(false);
        expect(closed).toHaveBeenCalledTimes(1);
    });

    it("destroyed while open, it leaves nothing on the page", () => {
        Table.show();
        Table.destroy();
        expect(panel()).toBeNull();
        expect(slot().current).toBeNull();
        expect(document.body.hasAttribute("data-gl-bottom-panel-open")).toBe(false);
        expect(document.body.style.getPropertyValue("--gl-table-panel-height")).toBe("");
    });
});
