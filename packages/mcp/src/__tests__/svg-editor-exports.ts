/*!
 * @geoleaf/mcp — one drawing per editor, in the shape that editor exports it
 * © 2026 Mattieu Pottier — MIT License
 */

const PNG =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const DTD_11 =
    '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';

/** Each export, by the name of its editor. */
export const EDITOR_EXPORTS: ReadonlyArray<readonly [string, string]> = [
    [
        "Inkscape",
        `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->

<svg
   width="48"
   height="48"
   viewBox="0 0 48 48"
   version="1.1"
   id="svg5"
   inkscape:version="1.2.2 (b0a8486541, 2022-12-01)"
   sodipodi:docname="refuge.svg"
   inkscape:export-filename="C:\\Users\\moi\\refuge.png"
   inkscape:export-xdpi="96"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:xlink="http://www.w3.org/1999/xlink"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:dc="http://purl.org/dc/elements/1.1/">
  <sodipodi:namedview
     id="namedview7"
     pagecolor="#ffffff"
     inkscape:pageopacity="0.0"
     showgrid="true"
     inkscape:current-layer="layer1">
    <inkscape:grid
       type="xygrid"
       id="grid9" />
  </sodipodi:namedview>
  <defs
     id="defs2">
    <linearGradient
       inkscape:collect="always"
       id="linearGradient1">
      <stop
         style="stop-color:#1b9e77;stop-opacity:1"
         offset="0"
         id="stop1" />
    </linearGradient>
    <linearGradient
       inkscape:collect="always"
       xlink:href="#linearGradient1"
       id="lg2"
       gradientUnits="userSpaceOnUse"
       gradientTransform="matrix(0.5,0,0,0.5,1,1)"
       x1="0" y1="0" x2="10" y2="0" />
    <inkscape:path-effect
       effect="spiro"
       id="path-effect3"
       is_visible="true" />
  </defs>
  <metadata
     id="metadata5">
    <rdf:RDF>
      <cc:Work
         rdf:about="">
        <dc:format>image/svg+xml</dc:format>
        <dc:type
           rdf:resource="http://purl.org/dc/dcmitype/StillImage" />
        <dc:title>Refuge &amp; abri</dc:title>
        <cc:license
           rdf:resource="http://creativecommons.org/licenses/by-sa/4.0/" />
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g
     inkscape:label="Calque 1"
     inkscape:groupmode="layer"
     id="layer1">
    <path
       style="color:#000000;fill:url(#lg2);stroke:#000000;stroke-width:1px;-inkscape-stroke:none"
       d="M 4,44 V 20 L 24,4 44,20 v 24 z"
       id="path1"
       sodipodi:nodetypes="ccccc"
       inkscape:connector-curvature="0" />
    <text
       xml:space="preserve"
       style="font-size:10px;font-family:sans-serif;-inkscape-font-specification:'sans-serif, Normal'"
       x="4"
       y="40"
       id="text1"><tspan
         sodipodi:role="line"
         id="tspan1">R</tspan></text>
    <image
       width="10"
       height="10"
       preserveAspectRatio="none"
       xlink:href="data:image/png;base64,${PNG.slice(0, 76)}&#10;${PNG.slice(76)}"
       id="image1" />
  </g>
</svg>
`,
    ],
    [
        "Adobe Illustrator",
        `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator 24.0.1, SVG Export Plug-In . SVG Version: 6.00 Build 0)  -->
${DTD_11}
<svg version="1.1" id="Calque_1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" x="0px" y="0px"
\t viewBox="0 0 64 64" style="enable-background:new 0 0 64 64;" xml:space="preserve">
<style type="text/css">
\t.st0{fill:#E6332A;}
\t.st1{clip-path:url(#SVGID_2_);fill:none;stroke:#1D1D1B;stroke-miterlimit:10;}
\t.st2{font-family:'MyriadPro-Regular';}
</style>
<g>
\t<defs>
\t\t<rect id="SVGID_1_" width="64" height="64"/>
\t</defs>
\t<clipPath id="SVGID_2_">
\t\t<use xlink:href="#SVGID_1_"  style="overflow:visible;"/>
\t</clipPath>
\t<path class="st1" d="M32,2c-9.9,0-18,8.1-18,18"/>
\t<text transform="matrix(1 0 0 1 8 60)" class="st2">Nom</text>
</g>
</svg>
`,
    ],
    [
        "Adobe Illustrator, with its metadata",
        `<?xml version="1.0" encoding="utf-8"?>
<svg version="1.1" xmlns:x="http://ns.adobe.com/Extensibility/1.0/" xmlns:i="http://ns.adobe.com/AdobeIllustrator/10.0/" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" enable-background="new 0 0 8 8" xml:space="preserve">
<metadata><?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core 5.3-c011">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/"><xmp:CreatorTool>Adobe Illustrator</xmp:CreatorTool></rdf:Description></rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?></metadata>
<g i:extraneous="self"><path fill="#F00" d="M0,0h8v8z"/></g>
</svg>`,
    ],
    [
        "QGIS, through Qt",
        `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg width="297mm" height="210mm"
 viewBox="0 0 3507 2480"
 xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"  version="1.2" baseProfile="tiny">
<title>Carte des refuges</title>
<desc>Generated with Qt</desc>
<defs>
<clipPath id="clip1"><rect x="0" y="0" width="3507" height="2480"/></clipPath>
</defs>
<g fill="none" stroke="black" stroke-width="1" fill-rule="evenodd" stroke-linecap="square" stroke-linejoin="bevel" >

<g fill="#ffffff" fill-opacity="1" stroke="none" transform="matrix(11.811,0,0,11.811,0,0)"
font-family="Open Sans" font-size="10" font-weight="400" font-style="normal"
clip-path="url(#clip1)" >
<path vector-effect="none" fill-rule="evenodd" d="M0,0 L297,0 L297,210 L0,210 L0,0"/>
<text fill="#000000" fill-opacity="1" stroke="none" xml:space="preserve" x="10" y="20" font-family="Open Sans">Légende</text>
<image x="0" y="0" width="1" height="1" preserveAspectRatio="none" xlink:href="data:image/png;base64,${PNG}" />
</g>
</g>
</svg>
`,
    ],
    [
        "QGIS, a marker whose colours are parameters",
        `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="580" height="580" viewBox="0 0 580 580">
  <path d="M10 10h560v560z" fill="param(fill) #000" fill-opacity="param(fill-opacity)" stroke="param(outline) #fff" stroke-width="param(outline-width) 0"/>
</svg>`,
    ],
    [
        "Figma",
        `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
<g clip-path="url(#clip0_1_2)" filter="url(#filter0_d_1_2)">
<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2L2 7L12 12Z" fill="url(#paint0_linear)" style="mix-blend-mode:multiply"/>
<mask id="mask0" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="#D9D9D9"/></mask>
</g>
<defs>
<filter id="filter0_d_1_2" x="0" y="0" width="24" height="24" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
<feFlood flood-opacity="0" result="BackgroundImageFix"/>
<feColorMatrix in="SourceAlpha" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0" result="hardAlpha"/>
<feOffset dy="4"/><feGaussianBlur stdDeviation="2"/><feComposite in2="hardAlpha" operator="out"/>
<feBlend mode="normal" in="SourceGraphic" in2="effect1_dropShadow" result="shape"/>
</filter>
<linearGradient id="paint0_linear" x1="2" y1="2" x2="22" y2="12" gradientUnits="userSpaceOnUse"><stop stop-color="#1B9E77"/><stop offset="1" stop-color="#1B9E77" stop-opacity="0"/></linearGradient>
<clipPath id="clip0_1_2"><rect width="24" height="24" fill="white"/></clipPath>
</defs>
</svg>
`,
    ],
    [
        "Sketch",
        `<?xml version="1.0" encoding="UTF-8"?>
<svg width="18px" height="18px" viewBox="0 0 18 18" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:sketch="http://www.bohemiancoding.com/sketch/ns">
    <!-- Generator: Sketch 3.4.2 (15857) - http://www.bohemiancoding.com/sketch -->
    <title>pin</title>
    <desc>Created with Sketch.</desc>
    <g id="Page-1" stroke="none" stroke-width="1" fill="none" fill-rule="evenodd" sketch:type="MSPage">
        <path d="M9,0 L0,18" id="pin" fill="#D0021B" sketch:type="MSShapeGroup"></path>
    </g>
</svg>`,
    ],
    [
        "Affinity Designer",
        `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
${DTD_11}
<svg width="100%" height="100%" viewBox="0 0 32 32" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xml:space="preserve" xmlns:serif="http://www.serif.com/" style="fill-rule:evenodd;clip-rule:evenodd;stroke-linejoin:round;stroke-miterlimit:2;">
    <g id="Artboard1" serif:id="Artboard 1" transform="matrix(1,0,0,1,0,0)">
        <path d="M16,2L30,30L2,30Z" style="fill:rgb(27,158,119);"/>
    </g>
</svg>`,
    ],
    [
        "CorelDRAW",
        `<?xml version="1.0" encoding="UTF-8"?>
${DTD_11}
<!-- Creator: CorelDRAW 2020 (64-Bit) -->
<svg xmlns="http://www.w3.org/2000/svg" xml:space="preserve" width="10mm" height="10mm" version="1.1" style="shape-rendering:geometricPrecision; text-rendering:geometricPrecision; fill-rule:evenodd"
viewBox="0 0 1000 1000"
 xmlns:xlink="http://www.w3.org/1999/xlink"
 xmlns:xodm="http://www.corel.com/coreldraw/odm/2003">
 <defs>
  <style type="text/css">
   <![CDATA[
    .fil0 {fill:#E31E24}
   ]]>
  </style>
 </defs>
 <g id="Plan_x0020_1">
  <metadata id="CorelCorpID_0Corel-Layer"/>
  <polygon class="fil0" points="0,0 1000,0 1000,1000 "/>
 </g>
</svg>`,
    ],
    [
        "LibreOffice Draw",
        `<?xml version="1.0" encoding="UTF-8"?>
${DTD_11}
<svg version="1.2" width="210mm" height="297mm" viewBox="0 0 21000 29700" preserveAspectRatio="xMidYMid" fill-rule="evenodd" stroke-width="28.222" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg" xmlns:ooo="http://xml.openoffice.org/svg/export" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:presentation="http://sun.com/xmlns/staroffice/presentation" xmlns:smil="http://www.w3.org/2001/SMIL20/" xml:space="preserve">
 <defs class="ClipPathGroup"><clipPath id="presentation_clip_path" clipPathUnits="userSpaceOnUse"><rect x="0" y="0" width="21000" height="29700"/></clipPath></defs>
 <defs class="TextShapeIndex"><g ooo:slide="id1" ooo:id-list="id3"/></defs>
 <defs><font id="EmbeddedFont_1" horiz-adv-x="2048"><font-face font-family="Liberation Sans embedded" units-per-em="2048" font-weight="normal" font-style="normal" ascent="1852" descent="423"/><missing-glyph horiz-adv-x="2048" d="M 0,0 L 2047,0 Z"/><glyph unicode="a" horiz-adv-x="1139" d="M 414,-20 Z"/></font></defs>
 <g class="SlideGroup"><g id="container-id1"><path fill="rgb(114,159,207)" stroke="none" d="M 4000,4000 Z"/><text class="SVGTextShape"><tspan class="TextParagraph" font-family="Liberation Sans, sans-serif" font-size="635px" font-weight="400"><tspan class="TextPosition" x="4500" y="5200"><tspan fill="rgb(0,0,0)" stroke="none" style="white-space: pre">abc</tspan></tspan></tspan></text></g></g>
</svg>`,
    ],
    [
        "Matplotlib",
        `<?xml version="1.0" encoding="utf-8" standalone="no"?>
${DTD_11}
<svg xmlns:xlink="http://www.w3.org/1999/xlink" width="72pt" height="72pt" viewBox="0 0 72 72" xmlns="http://www.w3.org/2000/svg" version="1.1">
 <metadata>
  <rdf:RDF xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:cc="http://creativecommons.org/ns#" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
   <cc:Work><dc:date>2026-11-02T10:00:00</dc:date><dc:creator><cc:Agent><dc:title>Matplotlib v3.9, https://matplotlib.org/</dc:title></cc:Agent></dc:creator></cc:Work>
  </rdf:RDF>
 </metadata>
 <defs><style type="text/css">*{stroke-linejoin: round; stroke-linecap: butt}</style></defs>
 <g id="figure_1"><g clip-path="url(#p1)"><use xlink:href="#m1" x="10" y="10" style="fill: #1f77b4; stroke: #1f77b4"/></g></g>
 <defs><clipPath id="p1"><rect x="7.2" y="7.2" width="57.6" height="57.6"/></clipPath><path id="m1" d="M 0 3 Z"/></defs>
</svg>`,
    ],
    [
        "an icon set, animated",
        `<svg xmlns="http://www.w3.org/2000/svg" class="icon icon-tabler" width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" fill="none" aria-hidden="true" focusable="false" role="img" data-icon="loader">
  <style>@media (prefers-reduced-motion: no-preference){.a{animation:spin 2s linear infinite}}@keyframes spin{to{transform:rotate(1turn)}}</style>
  <path class="a" stroke="var(--c, #333)" d="M12 3a9 9 0 1 0 9 9"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="1s" repeatCount="indefinite"/></path>
</svg>`,
    ],
];
