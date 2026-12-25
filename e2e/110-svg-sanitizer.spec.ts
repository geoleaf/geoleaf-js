/**
 * 110 — A SANITIZED SVG HOLDS NOTHING A BROWSER CAN ACT ON
 *
 * ## The defect
 *
 * `GeoLeaf.Security.sanitizeSvgContent` listed what it refused. A tab inside the scheme, an `href`
 * under another prefix, an XHTML element and a `<style>` were not on the list, and stayed.
 *
 * ## What the spec demands, and why a browser
 *
 * The unit suite (`svg-allowlist.test.ts`) judges attribute names under happy-dom. What an address
 * MEANS is the browser's answer, so this one asks it: the scheme of every link left, resolved by
 * `URL` — on the returned element, and again once its serialization has been parsed as HTML, which
 * is what a host does that writes it into a page. The control arm keeps an ordinary drawing.
 */
import { test, expect } from "./helpers/test.js";
import type { Page } from "@playwright/test";

import { baseURL } from "./helpers/base-url.js";
import type { EarlyWin, Win } from "./helpers/page-api.js";

/** The one member under test. */
interface SecurityApi {
    Security: { sanitizeSvgContent(svg: string): Element | null };
}

test.use({ baseURL: baseURL("core"), serviceWorkers: "block" });

const SCHEME = ["java", "script:"].join("");
const HOSTILE = [
    `<a href="${SCHEME}void 0"><text>t</text></a>`,
    `<a href="java&#9;script:void 0"><text>t</text></a>`,
    `<a href="&#32;&#10;${SCHEME}void 0"><text>t</text></a>`,
    `<a x:href="${SCHEME}void 0"><text>t</text></a>`,
    `<h:iframe srcdoc="x"/>`,
    `<h:a href="${SCHEME}void 0">x</h:a>`,
    `<style>*{color:red}</style>`,
    `<title><h:img src="x" onerror="1"/></title>`,
    `<desc><![CDATA[</desc><img src="x" onerror="1">]]></desc>`,
    `<?xml-stylesheet href="x.css"?><g/>`,
    `<foreignObject><h:b>x</h:b></foreignObject>`,
    `<g onclick="1" ONLOAD="1"/>`,
];
const ORDINARY =
    `<g><path d="M0 0" fill="red"/></g><text>t</text><use href="#g"/>` +
    `<a href="https://example.org/"><text>u</text></a>`;

/** Sanitizes `inner` in the page and reports what is left, as built and as reparsed. */
async function left(page: Page, inner: string) {
    return page.evaluate((content) => {
        const GeoLeaf = (window as Win<SecurityApi>).GeoLeaf;
        const out = GeoLeaf.Security.sanitizeSvgContent(
            `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
                `xmlns:x="http://www.w3.org/1999/xlink" ` +
                `xmlns:h="http://www.w3.org/1999/xhtml">${content}</svg>`
        );
        if (!out) return null;
        const read = (root: Element) => {
            const all = [root, ...root.querySelectorAll("*")];
            const attrs = all.flatMap((e) => [...e.attributes]);
            return {
                names: all.map((e) => e.localName.toLowerCase()),
                foreign: all.filter((e) => e.namespaceURI !== "http://www.w3.org/2000/svg").length,
                handlers: attrs.filter((a) => /^on/i.test(a.localName)).length,
                schemes: attrs
                    .filter((a) => a.localName === "href")
                    .map((a) => new URL(a.value, "https://host.example/").protocol),
                instructions: [...root.childNodes].filter((n) => n.nodeType === 7).length,
            };
        };
        const host = document.implementation.createHTMLDocument("").createElement("div");
        host.innerHTML = new XMLSerializer().serializeToString(out);
        const again = host.firstElementChild;
        return { built: read(out), reparsed: again && read(again), siblings: host.children.length };
    }, inner);
}

test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(
        () => !!(window as EarlyWin<Partial<SecurityApi>>).GeoLeaf?.Security
    );
});

for (const [index, inner] of HOSTILE.entries()) {
    test(`110:${index} — nothing active is left of ${inner.slice(0, 40)}`, async ({ page }) => {
        const report = await left(page, inner);
        expect(report, "the sanitizer answered").not.toBeNull();
        expect(report?.siblings, "the reparse escapes nothing").toBe(1);
        for (const view of [report?.built, report?.reparsed]) {
            expect(view?.foreign).toBe(0);
            expect(view?.handlers).toBe(0);
            expect(view?.schemes.filter((s) => s !== "https:")).toEqual([]);
            expect(view?.instructions).toBe(0);
            for (const name of ["style", "iframe", "img", "foreignobject"])
                expect(view?.names).not.toContain(name);
        }
    });
}

test("110 — control: an ordinary drawing keeps everything", async ({ page }) => {
    const report = await left(page, ORDINARY);
    expect(report?.built.names).toEqual(["svg", "g", "path", "text", "use", "a", "text"]);
    expect(report?.built.schemes).toEqual(["https:", "https:"]);
});
