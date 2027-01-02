/*!
 * @geoleaf/mcp — files that pass for a drawing and do something else
 * © 2026 Mattieu Pottier — MIT License
 */

const XHTML = 'xmlns:h="http://www.w3.org/1999/xhtml"';
const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const svg = (inner: string, attrs = ""): string =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${XHTML} ${XLINK} viewBox="0 0 8 8"${attrs}>${inner}</svg>`;

/** A well-formed file each, by what it does once served; every one is refused. */
export const HOSTILE: ReadonlyArray<readonly [string, string]> = [
    // A script, or an address that runs one.
    ["script, plain", svg("<script>parent.hit=1</script>")],
    [
        "script, under another prefix",
        svg("<s:script>parent.hit=1</s:script>", ` xmlns:s="http://www.w3.org/2000/svg"`),
    ],
    ["script, of XHTML", svg("<h:script>parent.hit=1</h:script>")],
    ["script, in a title", svg("<title><script>parent.hit=1</script></title>")],
    [
        "script, in an editor's note",
        svg('<metadata><x:n xmlns:x="http://www.serif.com/"><script>1</script></x:n></metadata>'),
    ],
    ["handler", svg("", ' onload="parent.hit=1"')],
    [
        "handler, by an animation",
        svg('<rect width="8" height="8"><set attributeName="onclick" to="parent.hit=1"/></rect>'),
    ],
    [
        "handler, of an animation",
        svg('<animate attributeName="x" onbegin="parent.hit=1" dur="1s"/>'),
    ],
    [
        "frame, many zeros in a reference",
        svg('<h:frame src="&#x0000006A;avascript:parent.hit=1"/>'),
    ],
    [
        "frame, many zeros in decimal",
        svg('<h:iframe src="&#0000000000106;avascript:parent.hit=1"/>'),
    ],
    [
        "link, many zeros in a reference",
        svg(
            '<a href="&#x000000000000006A;avascript:parent.hit=1"><rect width="8" height="8"/></a>'
        ),
    ],
    [
        "link, a line break in the scheme",
        svg('<a href="java&#10;script:parent.hit=1"><rect width="8" height="8"/></a>'),
    ],
    [
        "link, animated by values",
        svg(
            '<a href="#a"><animate attributeName="href" values="javascript:parent.hit=1"/><rect width="8" height="8"/></a>'
        ),
    ],
    [
        "link, set",
        svg(
            '<a><set attributeName="href" to="javascript:parent.hit=1"/><rect width="8" height="8"/></a>'
        ),
    ],
    [
        "link, set by its prefixed name",
        svg(
            '<a><set attributeName="xlink:href" to="javascript:parent.hit=1"/><rect width="8" height="8"/></a>'
        ),
    ],
    [
        "link, its prefix bound elsewhere",
        svg(
            '<a xmlns:xlink="http://www.serif.com/" xlink:href="javascript:parent.hit=1"><rect width="8" height="8"/></a>'
        ),
    ],
    [
        "embedded page",
        svg('<foreignObject width="8" height="8"><h:body onload="parent.hit=1"/></foreignObject>'),
    ],
    [
        "entity",
        `<!DOCTYPE svg [<!ENTITY x "<script xmlns='http://www.w3.org/2000/svg'>parent.hit=1</script>">]>${svg("&x;")}`,
    ],
    [
        "transformation of the file by itself",
        `<?xml-stylesheet type="text/xsl" href="#x"?>${svg("")}`,
    ],
    // Something fetched, or the page led away.
    ["refresh", svg('<h:meta http-equiv="refresh" content="0;url=/evil"/>')],
    ["picture of XHTML", svg('<h:img src="/evil"/>')],
    ["form of XHTML", svg('<h:form action="/evil"><h:input/></h:form>')],
    [
        "link, set to another page",
        svg('<a><set attributeName="href" to="/evil"/><rect width="8" height="8"/></a>'),
    ],
    ["picture", svg('<image width="8" height="8" href="/evil"/>')],
    [
        "picture, its address animated",
        svg('<image width="8" height="8" href="#a"><set attributeName="href" to="/evil"/></image>'),
    ],
    [
        "picture of a filter",
        svg(
            '<filter id="f"><feImage xlink:href="/evil"/></filter><rect width="8" height="8" filter="url(#f)"/>'
        ),
    ],
    ["part of another file", svg('<use href="/evil#a"/>')],
    ["part of a file written in the address", svg('<use href="data:image/svg+xml,%3Csvg/%3E#a"/>')],
    ["base moved", svg('<use href="#a"/>', ' xml:base="/evil"')],
    ["paint", svg('<rect width="8" height="8" fill="url(/evil)"/>')],
    ["paint, in a style", svg('<rect width="8" height="8" style="fill:url( \'/evil\' )"/>')],
    [
        "paint, set by an animation",
        svg('<rect width="8" height="8"><set attributeName="fill" to="url(/evil)"/></rect>'),
    ],
    [
        "style, set by an animation",
        svg('<rect width="8" height="8"><set attributeName="style" to="fill:red"/></rect>'),
    ],
    ["import", svg('<style>@import "/evil";</style>')],
    ["import, escaped", svg('<style>@\\import "/evil";</style>')],
    ["import, split by a comment", svg('<style>@im<!-- -->port "/evil";</style>')],
    ["import, over two sections", svg('<style>@im<![CDATA[port "/evil";]]></style>')],
    ["address, escaped", svg("<style>svg{background:u\\rl(/evil)}</style>")],
    ["address, over two sections", svg("<style>svg{background:url<![CDATA[(/evil)]]>}</style>")],
    ["address, by references", svg("<style>svg{background:&#117;&#x72;l(/evil)}</style>")],
    ["image set", svg('<style>svg{background:image-set("/evil" 1x)}</style>')],
    [
        "image set, prefixed",
        svg('<style>svg{background:-webkit-image-set(url("/evil") 1x)}</style>'),
    ],
    [
        "font",
        svg(
            '<style>@font-face{font-family:x;src:url(/evil)}text{font-family:x}</style><text y="5">a</text>'
        ),
    ],
    [
        "font of SVG",
        svg(
            '<font><font-face font-family="x"><font-face-src><font-face-uri xlink:href="/evil"/></font-face-src></font-face></font>'
        ),
    ],
    // Read otherwise as HTML.
    ["comment HTML closes early", svg("<!--><script>parent.hit=1</script>-->")],
    [
        "section HTML does not read",
        svg("<title><![CDATA[><script>parent.hit=1</script>]]></title>"),
    ],
    ["instruction HTML closes early", svg("<?xpacket ><script>parent.hit=1</script>?>")],
    [
        "handler, on an editor's note",
        svg('<x:n xmlns:x="http://www.serif.com/" onclick="parent.hit=1"/>'),
    ],
];

/** What no browser reads as XML: refused, since what it would read instead is not known. */
export const MALFORMED: readonly string[] = [
    svg("<path d=M0/>"),
    svg('<path d="M0 0"id="a"/>'),
    svg('<path id="a" id="b"/>'),
    svg("<g><path/>"),
    svg("<g></path>"),
    svg("</g>"),
    svg("a & b"),
    svg("&#x6A"),
    svg("&#0;"),
    svg("&#xFFFFFFFFFF;"),
    svg("<x:path/>"),
    svg("<path d='<'/>"),
    svg("<!-- a -- b -->"),
    svg("<path"),
    `${svg("")}${svg("")}`,
    `${svg("")} end`,
];
