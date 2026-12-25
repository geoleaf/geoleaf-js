/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */
/**
 * `sanitizeSvgContent` keeps what it knows, and drops everything else.
 *
 * It used to list what it refused, and every form the list had not foreseen went through: a tab
 * inside the scheme, an `href` under another prefix, an XHTML element, a `<style>`.
 *
 * ⚠️ happy-dom is not a browser: what a URL resolves to is judged in `e2e/110`.
 */
import { describe, expect, it } from "vitest";
import { sanitizeSvgContent } from "../../src/kernel/security/sanitizers.js";

const SCHEME = ["java", "script:"].join("");
const svg = (inner: string): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `xmlns:x="http://www.w3.org/1999/xlink" xmlns:h="http://www.w3.org/1999/xhtml">${inner}</svg>`;
const clean = (inner: string): SVGElement => {
    const out = sanitizeSvgContent(svg(inner));
    expect(out).not.toBeNull();
    return out as SVGElement;
};
const names = (el: SVGElement): string[] =>
    [el, ...Array.from(el.querySelectorAll("*"))].flatMap((e) =>
        Array.from(e.attributes).map((a) => a.name)
    );
const hrefs = (el: SVGElement): string[] => names(el).filter((n) => /(^|:)href$/.test(n));

describe("sanitizeSvgContent — an allowlist", () => {
    it.each([
        ["plain", `<a href="${SCHEME}void 0"/>`],
        ["a tab inside the scheme", `<a href="java&#9;script:void 0"/>`],
        ["a newline inside the scheme", `<a href="java&#10;script:void 0"/>`],
        ["a control character first", `<a href="&#32;&#9;${SCHEME}void 0"/>`],
        ["upper case", `<a href="${SCHEME.toUpperCase()}void 0"/>`],
        ["xlink:href", `<a xlink:href="${SCHEME}void 0"/>`],
        ["xlink under another prefix", `<a x:href="${SCHEME}void 0"/>`],
        ["vbscript", `<a href="vbscript:x"/>`],
        ["a data document", `<a href="data:text/html,x"/>`],
        ["a blob", `<a href="blob:https://example.org/x"/>`],
        ["a data use", `<use href="data:image/svg+xml,x"/>`],
        ["a data SVG image", `<image href="data:image/svg+xml,x"/>`],
        ["a raster data URL on a link", `<a href="data:image/png;base64,AA"/>`],
    ])("drops an active link: %s", (_label, inner) => {
        expect(hrefs(clean(inner))).toEqual([]);
    });

    it.each([
        ["a prefixed XHTML iframe", `<h:iframe srcdoc="x"/>`, "iframe"],
        ["a prefixed XHTML script", `<h:script>1</h:script>`, "script"],
        ["a style sheet", `<style>*{color:red}</style>`, "style"],
        ["a foreignObject", `<foreignObject><h:b>x</h:b></foreignObject>`, "foreignobject"],
        ["an animation", `<animate attributeName="href" to="x"/>`, "animate"],
        ["an unknown element", `<handler type="x">1</handler>`, "handler"],
        ["a script", `<script>1</script>`, "script"],
        ["markup inside a title", `<title><h:img src="x"/></title>`, "img"],
    ])("drops %s", (_label, inner, local) => {
        const left = Array.from(clean(inner).querySelectorAll("*")).map((e) =>
            e.localName.toLowerCase()
        );
        expect(left).not.toContain(local);
    });

    it("drops event handlers, on the root too, whatever the case", () => {
        const out = sanitizeSvgContent(
            `<svg xmlns="http://www.w3.org/2000/svg" onload="x"><g OnClick="x"/></svg>`
        );
        expect(names(out as SVGElement).filter((n) => /^on/i.test(n))).toEqual([]);
    });

    it("drops xml:base", () => {
        expect(names(clean(`<g xml:base="https://example.org/"/>`))).not.toContain("xml:base");
    });

    describe("a style attribute, rewritten as presentation attributes", () => {
        const byId = (out: SVGElement, id: string): Element =>
            out.querySelector(`#${id}`) as Element;

        it("keeps no style attribute, and no carrier", () => {
            const out = clean(
                `<g id="a" style="fill:red"/><g id="b" STYLE="stroke:blue"/>` +
                    `<g id="c" data-gl-svg-style="fill:red"/>`
            );
            expect(names(out).filter((n) => /style/i.test(n))).toEqual([]);
            expect(byId(out, "c").getAttribute("fill")).toBeNull();
        });

        it("writes its presentation declarations, a gradient of the drawing included", () => {
            const out = clean(
                `<g id="k" style="fill:red; stroke-width : 2px"/><g id="l" style="fill:url(#g)"/>` +
                    `<svg id="r" style="display:none"/>`
            );
            expect(byId(out, "k").getAttribute("fill")).toBe("red");
            expect(byId(out, "k").getAttribute("stroke-width")).toBe("2px");
            expect(byId(out, "l").getAttribute("fill")).toBe("url(#g)");
            expect(byId(out, "r").getAttribute("display")).toBe("none");
        });

        it("wins over the attribute of the same name, as the style did", () => {
            const out = clean(`<g id="k" fill="blue" style="fill:red"/>`);
            expect(byId(out, "k").getAttribute("fill")).toBe("red");
        });

        it("drops !important and keeps the value", () => {
            const out = clean(`<g id="k" style="fill:red !important"/>`);
            expect(byId(out, "k").getAttribute("fill")).toBe("red");
        });

        it("drops what fetches, and what SVG does not read as an attribute", () => {
            const out = clean(
                `<g id="k" style="fill:url(https://example.org/x);mix-blend-mode:multiply;` +
                    `onclick:x;stroke:url(&quot;https://example.org/y&quot;)"/>`
            );
            expect(names(out).filter((n) => n !== "id" && !n.startsWith("xmlns"))).toEqual([]);
        });

        it("leaves the text alone, and the quoted value of another attribute", () => {
            const out = clean(
                `<text id="t" aria-label='a style="fill:red"'>style="fill:red"</text>`
            );
            expect(byId(out, "t").textContent).toBe(`style="fill:red"`);
            expect(byId(out, "t").getAttribute("aria-label")).toBe(`a style="fill:red"`);
            expect(byId(out, "t").getAttribute("fill")).toBeNull();
        });
    });

    it("drops an attribute under an unknown prefix, whatever it holds", () => {
        expect(names(clean(`<g x:title="t"/>`))).not.toContain("x:title");
    });

    it("drops an SVG element written with a prefix", () => {
        const out = clean(`<s:g xmlns:s="http://www.w3.org/2000/svg"/><g/>`);
        expect(Array.from(out.children).map((e) => e.tagName)).toEqual(["g"]);
    });

    it("keeps the text of a title, and none of its elements, known ones included", () => {
        const out = clean(`<title>name<a/></title>`);
        expect(out.querySelector("a")).toBeNull();
        expect(out.textContent).toBe("name");
    });

    it("reads a scheme as a browser does: spaces and control characters dropped", () => {
        expect(hrefs(clean(`<a href="&#10; ht&#9;tps://example.org/"/>`))).toEqual(["href"]);
    });

    it("refuses a root that is not in the SVG namespace", () => {
        expect(
            sanitizeSvgContent(`<svg xmlns="http://www.w3.org/1999/xhtml"><a/></svg>`)
        ).toBeNull();
    });

    it("drops a comment", () => {
        const out = clean(`<!-- x --><g/>`);
        expect(Array.from(out.childNodes).every((n) => n.nodeType === 1)).toBe(true);
    });

    it("keeps an ordinary drawing: shapes, gradients, text, links, images, sprites", () => {
        const out = clean(
            `<defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs>` +
                `<g transform="scale(2)"><path d="M0 0" fill="url(#g)"/></g>` +
                `<text x="1">t<tspan>u</tspan></text><title>name</title>` +
                `<a href="https://example.org/"/><a href="page.html"/><a href="mailto:a@example.org"/>` +
                `<use href="#g"/><use xlink:href="sprite.svg#i"/>` +
                `<image href="data:image/png;base64,AA"/><image href="icon.png"/>`
        );
        expect(out.querySelectorAll("*").length).toBe(15);
        expect(hrefs(out).length).toBe(7);
        expect(out.querySelector("path")?.getAttribute("fill")).toBe("url(#g)");
        expect(out.textContent).toContain("name");
    });
});

describe("a drawing that never closes its tags", () => {
    it("is refused in a time that follows its size, not its square", () => {
        // Quadratic, 400 KB took about twenty seconds; linear, a few milliseconds. The bound is
        // wide on purpose: it tells the two apart on any machine, and judges no duration.
        const source = "<svg>" + "<a".repeat(200_000);
        const start = performance.now();
        expect(sanitizeSvgContent(source)).toBeNull();
        expect(performance.now() - start).toBeLessThan(6000);
    }, 60_000);
});
