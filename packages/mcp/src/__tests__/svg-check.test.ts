import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { activeSvgFile } from "../profile/svg-check.js";
import { exportProfile } from "../tools/export-profile.js";
import { validateProfile } from "../tools/validate-profile.js";
import { HOSTILE, MALFORMED } from "./svg-hostile.js";
import { fakeFetcher, tempRoot, writeEmptyProfile } from "./helpers.js";

const activeSvg = (text: string): string | null => activeSvgFile(new TextEncoder().encode(text));
const SVG = (inner: string, attrs = ""): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"${attrs}>${inner}</svg>`;

const NS = (prefix: string): string => `xmlns:${prefix}="http://www.w3.org/2000/svg"`;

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
            [SVG('<path d="M0 0" onclick="x()"/>'), "an event handler"],
            [SVG('<a href="javascript:alert(1)"><path/></a>'), "a script address"],
            [SVG('<a href="java&#115;cript&#58;alert(1)"><path/></a>'), "a script address"],
            [SVG('<a href="jav&#9;ascript:alert(1)"><path/></a>'), "a script address"],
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
            [SVG("<image href='https://evil.example/p.png'/>"), "a link outside the file"],
            [SVG('<rect fill="url(https://evil.example/p)"/>'), "a link outside the file"],
            [SVG('<style>@import "x.css";</style>'), "a style sheet import"],
            [`<!DOCTYPE svg [<!ENTITY x "y">]>${SVG("<path/>")}`, "a document type declaration"],
            // A line break separates a name from what follows, as a space does.
            [SVG('<script\nid="a">alert(1)</script>'), "a script"],
            [SVG('<path\nonclick="x()"/>'), "an event handler"],
            [SVG('<foreignObject\twidth="9"><body/></foreignObject>'), "an embedded document"],
            // Under any prefix the file binds to SVG.
            [SVG(`<a-b:script ${NS("a-b")}>alert(1)</a-b:script>`), "a script"],
            [SVG("<a:script>alert(1)</a:script>"), "a text that is not well-formed XML"],
            [
                `<?xml-stylesheet type="text/xsl" href="#x"?>${SVG("<path/>")}`,
                "a style sheet instruction",
            ],
            ["<html><body>not a drawing</body></html>", "no SVG element"],
        ];
        for (const [text, what] of cases) expect(activeSvg(text), text).toBe(what);
    });
});

describe("an SVG that is more than a drawing", () => {
    it.each(HOSTILE)("is refused: %s", (_, text) => {
        expect(activeSvgFile(Buffer.from(text))).not.toBeNull();
    });

    it.each(MALFORMED)("is refused when no browser reads it as XML: %s", (text) => {
        expect(activeSvgFile(Buffer.from(text))).toBe("a text that is not well-formed XML");
    });

    it("says the name of what it does not know, cut", () => {
        expect(activeSvg(SVG("<solidcolor/>"))).toContain("(solidcolor)");
        expect(activeSvg(SVG(`<${"a".repeat(100)}/>`))).toContain(`(${"a".repeat(40)})`);
        expect(activeSvg(SVG('<path ping="#a"/>'))).toContain("(ping)");
    });

    it("reads a long file in one pass, hostile as it may be", () => {
        const started = performance.now();
        const long = "a".repeat(2_000_000);
        for (const inner of [
            `<path d="${long}"/>`,
            `<style>${long}</style>`,
            `<style>${"url(#a) ".repeat(200_000)}</style>`,
            "<g>".repeat(400_000),
            `<path ${"xmlns:a".repeat(200_000)}`,
            "<!--".repeat(400_000),
            "&#x".repeat(400_000),
        ])
            activeSvg(SVG(inner));
        expect(performance.now() - started).toBeLessThan(5000);
    });
});

const SCRIPT = "<script>alert(1)</script>";
const bytesOf = (text: string): Uint8Array => Buffer.from(text, "latin1");

/** Six ASCII bytes that read `<svg  `, seen as three CJK characters in UTF-16. */
const DECOY = Buffer.from("<svg  ", "latin1").toString("utf16le");
const UTF16 = Buffer.from(`\ufeff<!--${DECOY}-->${SVG(SCRIPT)}`, "utf16le");

/** A shift sequence a browser drops, between two halves of an element's name. */
const SHIFT = `${String.fromCharCode(27)}(B`;
const ISO2022 = bytesOf(
    `<?xml version="1.0" encoding="ISO-2022-JP"?>${SVG(`<scr${SHIFT}ipt>alert(1)</scr${SHIFT}ipt>`)}`
);

describe("an SVG read as bytes", () => {
    it("passes UTF-8, with its mark, its declaration, or ASCII's", () => {
        for (const head of [
            "",
            "\ufeff",
            '<?xml version="1.0"?>\n',
            '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\r\n',
            "<?xml version='1.0' encoding='utf-8'?>",
            '<?xml version="1.0" encoding="US-ASCII"?>',
        ])
            expect(
                activeSvgFile(Buffer.from(`${head}${SVG("<title>été</title>")}`)),
                head
            ).toBeNull();
    });

    it("refuses what a browser would decode otherwise than it was read here", () => {
        const swapped = Buffer.from(UTF16).swap16();
        const utf32 = Buffer.concat([Buffer.from([0xff, 0xfe, 0, 0]), bytesOf(SVG(""))]);
        for (const [file, what] of [
            [UTF16, "a text that is not UTF-8"],
            [swapped, "a text that is not UTF-8"],
            [UTF16.subarray(2), "a control character"],
            [utf32, "a text that is not UTF-8"],
            [ISO2022, "a control character"],
            [bytesOf(SVG("<title>\xe9t\xe9</title>")), "a text that is not UTF-8"],
            [bytesOf(SVG("<title>a\u0000b</title>")), "a control character"],
            [
                bytesOf(`<?xml version="1.0" encoding="UTF-7"?>${SVG("+ADw-path/+AD4-")}`),
                "a declared encoding other than UTF-8",
            ],
            [
                bytesOf(`<?xml version='1.0'\n encoding = 'windows-1252' ?>${SVG("")}`),
                "a declared encoding other than UTF-8",
            ],
        ] as const)
            expect(activeSvgFile(file)).toBe(what);
    });

    it("reads the content of the file it decoded", () => {
        expect(activeSvgFile(bytesOf(SVG(SCRIPT)))).toBe("a script");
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

    it.each([
        ["UTF-16", UTF16],
        ["ISO-2022-JP", ISO2022],
    ])("is refused when the script is only read in %s", async (_, bytes) => {
        await writeFile(join(root, "kourou", "icons", "sprite.svg"), bytes);
        const refused = { ok: false, code: "active-svg" };
        expect(await validateProfile(root, "kourou")).toMatchObject(refused);
        const args = { profile: "kourou", embed: "none" } as const;
        expect(await exportProfile(root, args, fakeFetcher({}))).toMatchObject(refused);
        await expect(readdir(join(root, "_export"))).rejects.toThrow();
    });
});
