import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { activeSvg } from "../profile/svg-check.js";
import { exportProfile } from "../tools/export-profile.js";
import { validateProfile } from "../tools/validate-profile.js";
import { fakeFetcher, tempRoot, writeEmptyProfile } from "./helpers.js";

const SVG = (inner: string, attrs = ""): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"${attrs}>${inner}</svg>`;

describe("an SVG read as text", () => {
    it("passes a drawing: shapes, a gradient, a reference to a part of the file, an inline image", () => {
        for (const drawing of [
            SVG('<path d="M0 0h8v8z" fill="#f00"/>'),
            SVG('<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="8" height="8"/>'),
            SVG('<symbol id="a"><circle r="2"/></symbol><use href="#a"/><use xlink:href="#a"/>'),
            SVG('<image href="data:image/png;base64,iVBORw0KGgo="/>'),
            SVG("<title>Sites &amp; lieux — on-site</title><text>one = two</text>"),
            SVG('<style>.a{fill:red}</style><path class="a" d="M0 0"/>'),
        ])
            expect(activeSvg(drawing), drawing).toBeNull();
    });

    it("names what makes one active, however it is spelled", () => {
        const cases: Array<[string, string]> = [
            [SVG("<script>alert(1)</script>"), "a script"],
            [SVG("<SCRIPT href='x.js'/>"), "a script"],
            [SVG("<svg:script>alert(1)</svg:script>"), "a script"],
            [SVG("<path/>", ' onload="alert(1)"'), "an event handler"],
            [SVG('<path d="M0 0"onclick="x()"/>'), "an event handler"],
            [SVG('<a href="javascript:alert(1)"><path/></a>'), "a script address"],
            [SVG('<a href="java&#115;cript&colon;alert(1)"><path/></a>'), "a script address"],
            [SVG('<a href="jav&Tab;ascript:alert(1)"><path/></a>'), "a script address"],
            [SVG("<foreignObject><body/></foreignObject>"), "an embedded document"],
            [SVG('<use href="https://evil.example/x.svg#a"/>'), "a link outside the file"],
            // An SVG inside the address is a second file, which nothing here reads.
            [
                SVG('<use href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=#a"/>'),
                "a link outside the file",
            ],
            [SVG('<rect fill="url(data:image/svg+xml,%3Csvg/%3E)"/>'), "a link outside the file"],
            [
                SVG("<style>.a{fill:u\\72l(//evil.example/p)}</style>"),
                "an escaped character in a style",
            ],
            [SVG("<style>@\\69mport 'x.css';</style>"), "an escaped character in a style"],
            [SVG('<a xlink:href="//evil.example"><path/></a>'), "a link outside the file"],
            [SVG("<image href=https://evil.example/p.png />"), "a link outside the file"],
            [SVG('<rect fill="url(https://evil.example/p)"/>'), "a link outside the file"],
            [SVG('<style>@import "x.css";</style>'), "a style sheet import"],
            [`<!DOCTYPE svg [<!ENTITY x "y">]>${SVG("<path/>")}`, "a document type declaration"],
            ["<html><body>not a drawing</body></html>", "no SVG element"],
        ];
        for (const [text, what] of cases) expect(activeSvg(text), text).toBe(what);
    });
});

describe("a profile that carries an active SVG", () => {
    let root: string;
    let cleanup: () => Promise<void>;
    beforeEach(async () => {
        ({ root, cleanup } = await tempRoot());
        await writeEmptyProfile(root, "kourou");
        await mkdir(join(root, "kourou", "icons"), { recursive: true });
    });
    afterEach(() => cleanup());

    it("is read with a drawing, and refused — validated or exported — with a script", async () => {
        const sprite = join(root, "kourou", "icons", "sprite.svg");
        await writeFile(sprite, SVG('<symbol id="a"><circle r="2"/></symbol>'));
        expect(await validateProfile(root, "kourou")).toMatchObject({ ok: true });

        await writeFile(sprite, SVG("<script>fetch('/admin')</script>"));
        const checked = await validateProfile(root, "kourou");
        expect(checked).toMatchObject({
            ok: false,
            code: "active-svg",
            details: { path: "icons/sprite.svg" },
        });
        const out = await exportProfile(
            root,
            { profile: "kourou", embed: "none" },
            fakeFetcher({})
        );
        expect(out).toMatchObject({ ok: false, code: "active-svg" });
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });
});
