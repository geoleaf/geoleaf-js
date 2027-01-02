// @vitest-environment happy-dom
/*!
 * @geoleaf/host-runtime — createShapesIcon: the plugins' copy writes what the core's does
 * © 2026 Mattieu Pottier — MIT License
 *
 * The same list of shapes goes through both: an attribute one of them writes and the other drops
 * — a handler, an address — reddens here.
 */
import { describe, expect, it } from "vitest";
import { createShapesIcon, type SvgShape } from "../core-utils-seam.js";

// Resolved from the package, as `button-hold.parity.test.ts` does: under happy-dom,
// `import.meta.url` is an address of the test server.
const CORE = new URL(
    "../../../../core/src/kernel/security/dom-security.ts",
    import.meta.url
).pathname.replace(/^\/@fs/, "");
const { DOMSecurity } = (await import(/* @vite-ignore */ CORE)) as {
    DOMSecurity: { createShapesIcon: typeof createShapesIcon };
};

const SHAPES: readonly SvgShape[] = [
    ["path", { d: "M0 0", fill: "red", "stroke-width": "2", onclick: "x()", style: "top:0" }],
    ["circle", { cx: "1", cy: "1", r: "1", href: "//e.test", onload: "x()", id: "a" }],
    ["script", { d: "M0 0" }],
];

const attributesOf = (icon: SVGElement): string[][] =>
    [...icon.children].map((shape) => [shape.localName, ...shape.getAttributeNames()]);

describe("createShapesIcon — parity with the core's", () => {
    it("writes the geometry and the paint of a shape, and nothing else", () => {
        const written = attributesOf(createShapesIcon(1, 1, SHAPES));
        expect(written).toEqual([
            ["path", "d", "fill", "stroke-width"],
            ["circle", "cx", "cy", "r"],
        ]);
        expect(attributesOf(DOMSecurity.createShapesIcon(1, 1, SHAPES))).toEqual(written);
    });
});
