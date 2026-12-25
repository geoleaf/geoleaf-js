/**
 * The core's HTML sink and the type it demands.
 *
 * `SafeHtml` is a compile-time mark: nothing here can test the refusal of a plain string at run
 * time — the `@ts-expect-error` lines do, they fail the suites' type-check the day the compiler
 * stops refusing. What runs is the behaviour around it: what the producers escape, what the
 * assembler keeps, what the sink writes and that it never goes through `innerHTML`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    escapeAttribute,
    escapeHtml,
    joinSafeHtml,
    safeHtml,
    type SafeHtml,
} from "../../src/kernel/security/escaping.js";
import { htmlToFragment, setSafeHtml } from "../../src/kernel/security/trusted-parse.js";
import { DOMSecurity } from "../../src/kernel/security/dom-security.js";

afterEach(() => {
    vi.restoreAllMocks();
});

describe("SafeHtml — what produces one", () => {
    it("escapeHtml and escapeAttribute escape, and their result assembles", () => {
        const name = escapeHtml('<img src=x onerror="alert(1)">');
        const title = escapeAttribute(`"quoted" & 'single'`);
        const line: SafeHtml = safeHtml`<b title="${title}">${name}</b>`;

        expect(line).toBe(
            '<b title="&quot;quoted&quot; &amp; &#39;single&#39;">&lt;img src=x onerror="alert(1)"&gt;</b>'
        );
    });

    it("joinSafeHtml joins with the separator, and gives an empty text for no part", () => {
        expect(joinSafeHtml([escapeHtml("a<"), escapeHtml("b")], safeHtml` | `)).toBe("a&lt; | b");
        expect(joinSafeHtml([], safeHtml` | `)).toBe("");
    });

    it("a plain string is refused by the compiler, at the assembler and at the sink", () => {
        const fromAFeature: string = "<img src=x onerror=alert(1)>";
        const host = document.createElement("div");

        // @ts-expect-error — an interpolated value must be a SafeHtml.
        safeHtml`<b>${fromAFeature}</b>`;
        // @ts-expect-error — the sink takes a SafeHtml, never a string.
        setSafeHtml(host, fromAFeature);

        expect(true).toBe(true);
    });
});

describe("setSafeHtml — the sink", () => {
    it("writes escaped text as text: no element is created from a value", () => {
        const host = document.createElement("div");
        setSafeHtml(host, safeHtml`${escapeHtml("<script>x</script>")} | ${escapeHtml("a & b")}`);

        expect(host.children).toHaveLength(0);
        expect(host.textContent).toBe("<script>x</script> | a & b");
    });

    it("keeps the markup the source wrote around the values", () => {
        const host = document.createElement("div");
        setSafeHtml(host, safeHtml`<strong>${escapeHtml("Nom")}</strong> : ${escapeHtml("<x>")}`);

        expect(host.querySelector("strong")?.textContent).toBe("Nom");
        expect(host.textContent).toBe("Nom : <x>");
    });

    it("replaces the previous content, and an empty text empties the element", () => {
        const host = document.createElement("div");
        host.appendChild(document.createElement("i"));

        setSafeHtml(host, escapeHtml("neuf"));
        expect(host.innerHTML).toBe("neuf");

        setSafeHtml(host, escapeHtml(""));
        expect(host.childNodes).toHaveLength(0);
    });

    it("never assigns a string to innerHTML", () => {
        const assigned = vi.fn();
        const host = document.createElement("div");
        Object.defineProperty(host, "innerHTML", { set: assigned, configurable: true });

        setSafeHtml(host, safeHtml`<em>${escapeHtml("x")}</em>`);

        expect(assigned).not.toHaveBeenCalled();
        expect(host.firstElementChild?.tagName).toBe("EM");
    });
});

describe("htmlToFragment — the popup's markup, as nodes", () => {
    it("gives the markup as written: it does not sanitise", () => {
        const holder = document.createElement("div");
        holder.appendChild(htmlToFragment('<div class="card"><h3>Titre</h3></div>texte'));

        expect(holder.innerHTML).toBe('<div class="card"><h3>Titre</h3></div>texte');
    });
});

describe("createSVGIcon — a drawing as path data or as shapes", () => {
    it("draws one path from a string, sized when a size is given", () => {
        const svg = DOMSecurity.createSVGIcon(16, 20, "M0 0L1 1", { viewBox: "0 0 16 20" });

        expect(svg.getAttribute("width")).toBe("16");
        expect(svg.getAttribute("height")).toBe("20");
        expect(svg.getAttribute("aria-hidden")).toBe("true");
        expect(svg.querySelectorAll("path")).toHaveLength(1);
        expect(svg.querySelector("path")?.getAttribute("d")).toBe("M0 0L1 1");
    });

    it("leaves the size to the stylesheet when none is given", () => {
        const svg = DOMSecurity.createSVGIcon(null, null, "M0 0");

        expect(svg.hasAttribute("width")).toBe(false);
        expect(svg.hasAttribute("height")).toBe(false);
        expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    });

    it("builds each shape of a list with its own attributes", () => {
        const svg = DOMSecurity.createShapesIcon(null, null, [
            ["path", { d: "M4 20L20 4" }],
            ["circle", { cx: "4", cy: "20", r: "1.5", fill: "currentColor" }],
        ]);

        expect(Array.from(svg.children, (c) => c.tagName)).toEqual(["path", "circle"]);
        expect(svg.querySelector("circle")?.getAttribute("fill")).toBe("currentColor");
        expect(svg.querySelector("circle")?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    });

    it("skips what is not a drawing primitive", () => {
        const svg = DOMSecurity.createShapesIcon(null, null, [
            ["script", { href: "https://evil.test/x.js" }],
            ["foreignObject", {}],
            ["use", { href: "https://evil.test/sprite.svg#x" }],
            ["line", { x1: "0", y1: "0", x2: "1", y2: "1" }],
        ]);

        expect(Array.from(svg.children, (c) => c.tagName)).toEqual(["line"]);
    });

    it("skips an attribute that is neither geometry nor paint", () => {
        const svg = DOMSecurity.createShapesIcon(null, null, [
            [
                "circle",
                {
                    onclick: "x()",
                    ONLOAD: "x()",
                    style: "fill:red",
                    href: "https://evil.test/",
                    r: "2",
                    "stroke-width": "3",
                    transform: "scale(2)",
                },
            ],
        ]);

        expect(Array.from(svg.children[0]?.attributes ?? [], (a) => a.name).sort()).toEqual([
            "r",
            "stroke-width",
            "transform",
        ]);
    });
});
