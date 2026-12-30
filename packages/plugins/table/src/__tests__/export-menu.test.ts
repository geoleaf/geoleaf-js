/**
 * @geoleaf-plugins/table — where the Export menu opens
 *
 * It stands against its button, whatever holds the table: the menu was placed as if its panel were
 * always the origin of its coordinates, and opened at the top of the window once it no longer was.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createExportDropdown, unbindExportDocListener } from "../export-menu.js";

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
    new DOMRect(left, top, width, height);

/** Opens the menu of a button at `triggerTop`; `origin` is where « 0, 0 » falls on screen. */
function openAt(triggerTop: number, origin: { x: number; y: number }): { x: number; y: number } {
    const group = createExportDropdown("Couche", "", ["csv", "gpx"], vi.fn(), false, []);
    document.body.append(group);
    const trigger = group.querySelector<HTMLElement>("button")!;
    const menu = group.querySelector<HTMLElement>("[role=menu]")!;
    trigger.getBoundingClientRect = () => rect(300, triggerTop, 80, 30);
    menu.getBoundingClientRect = () => rect(origin.x, origin.y, 140, 100);
    trigger.click();
    return {
        x: origin.x + parseFloat(menu.style.left),
        y: origin.y + parseFloat(menu.style.top),
    };
}

afterEach(() => {
    document.body.replaceChildren();
    unbindExportDocListener();
});

describe("the Export menu", () => {
    it.each([
        ["the window", { x: 0, y: 0 }],
        ["a transformed panel", { x: 40, y: 500 }],
    ])("opens under its button, its coordinates counted from %s", (_name, origin) => {
        expect(openAt(200, origin)).toEqual({ x: 300, y: 234 });
    });

    it("🛑 opens above it when the window has no room below", () => {
        const { y } = openAt(window.innerHeight - 60, { x: 0, y: 0 });
        expect(y).toBe(window.innerHeight - 60 - 4 - 100);
    });
});
