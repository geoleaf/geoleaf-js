/*!
 * @geoleaf/mcp — the README of an exported profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * What the person who deposits the profile needs to read: which layers are copied and which read
 * their source, under what licence and credit, which plugins the map must load, and how to put the
 * folder on a server. Derived from the export every time, in English.
 *
 * Labels, licences and credits are read from the profile on disk or from a source: each is
 * cleaned of invisible characters, bounded, and escaped so that it reads only as text.
 */

import { boundedText } from "../net/sniff.js";

/** The longest label, licence or note written in the README, in code points. */
const MAX_README_TEXT = 200;

/** The longest credit written in the README: some name several producers. */
const MAX_README_CREDIT = 500;

/** One layer, as the README describes it. */
export interface ReadmeLayer {
    readonly id: string;
    readonly label: string;
    readonly licence: string;
    readonly attribution: string;
    /** `embedded`: copied into the profile; `linked`: read from its source at each visit. */
    readonly mode: "embedded" | "linked";
    /** Why a layer stayed linked, when embedding was asked for. */
    readonly note?: string;
    /** True when the layer reads an address the sources guide does not know: found elsewhere. */
    readonly outsideGuide?: boolean;
    /** Its licence is not one the server knows as open. */
    readonly unknownLicence?: boolean;
}

/** What the README says. */
export interface ReadmeFacts {
    readonly id: string;
    readonly label: string;
    readonly bundleFile: string;
    readonly plugins: readonly string[];
    readonly layers: readonly ReadmeLayer[];
    /** The map's bounds, when the profile is prepared for offline use. */
    readonly offline: boolean;
}

/**
 * A text from the profile or from a source, as one line of Markdown that only reads as text:
 * control and invisible characters removed, line breaks folded, cut at `max` code points, and
 * every character Markdown or HTML would interpret escaped — the bare addresses a renderer turns
 * into links too (`https://`, `www.`, an e-mail's `@`). A label or a credit cannot add a heading,
 * a link or a tag to the README.
 */
function inline(text: string, max = MAX_README_TEXT): string {
    return boundedText(text, max)
        .replace(/\s+/g, " ")
        .replace(/[\\`*_{}[\]()<>#+!|~&@]/g, (c) => `\\${c}`)
        .replace(/:(?=\/\/)/g, "\\:")
        .replace(/\b(mailto|xmpp):/gi, "$1\\:")
        .replace(/\bwww\./gi, (w) => `${w.slice(0, 3)}\\.`);
}

function layerLines(layer: ReadmeLayer): string[] {
    const mode =
        layer.mode === "embedded"
            ? "embedded — copied in this folder"
            : "linked — read from its source";
    return [
        `### ${inline(layer.label)} (\`${layer.id}\`)`,
        "",
        `- Data: ${mode}${layer.note !== undefined ? ` (${inline(layer.note)})` : ""}`,
        `- Licence: ${inline(layer.licence)}`,
        `- Credit: ${inline(layer.attribution, MAX_README_CREDIT)}`,
        ...(layer.outsideGuide === true
            ? [
                  "- Source: not in the GeoLeaf sources guide — found on the web or elsewhere; check its licence and its availability before publishing.",
              ]
            : []),
        ...(layer.unknownLicence === true
            ? [
                  "- Licence: not recognised as an open licence — its data stays linked; read its terms before publishing, and ask the producer when none is given.",
              ]
            : []),
        "",
    ];
}

/**
 * Writes the README.
 *
 * @param facts - The export.
 * @returns Markdown text, ending with a newline.
 */
export function exportReadme(facts: ReadmeFacts): string {
    const lines = [
        `# ${inline(facts.label)} (\`${facts.id}\`)`,
        "",
        `A GeoLeaf profile, compiled into \`${facts.bundleFile}\`. Deposit the whole folder, as is.`,
        "",
        "## Layers, licences and credits",
        "",
        ...(facts.layers.length > 0
            ? [
                  "Show every credit below with the map: each licence asks for it.",
                  "",
                  ...facts.layers.flatMap(layerLines),
              ]
            : ["No data layer to credit.", ""]),
        "## Plugins the map must load",
        "",
        ...(facts.plugins.length > 0
            ? ["In this order.", "", ...facts.plugins.map((p) => `- ${inline(p)}`)]
            : ["None."]),
        "",
        "## Deposit",
        "",
        `Copy this folder under the \`profiles/\` folder the application serves, named \`${facts.id}\`, for instance over SSH:`,
        "",
        "```sh",
        `scp -r ${facts.id} user@server:/var/www/geoleaf/profiles/`,
        "```",
        "",
        "Then point the application at it in its configuration:",
        "",
        "```json",
        JSON.stringify(
            { data: { profilesBasePath: "profiles", activeProfile: facts.id } },
            null,
            2
        ),
        "```",
        "",
        ...(facts.offline
            ? [
                  "## Offline",
                  "",
                  "The embedded layers are declared for offline reading, the map's bounds are set, the offline module is switched on (`config/plugins/offline.json`), and so is the « offline cache » button of the toolbar, which downloads them; check the volume before going into the field. The application must run its service worker (`modules.pwa.enabled` in its configuration, on in the configuration GeoLeaf's application ships): without it, nothing reopens offline.",
                  "",
                  "The basemap is not downloaded unless a basemap of `config/core/basemaps.json` is declared `offline: true`, and only where its terms allow downloading ahead of use (OpenStreetMap's tiles do not). Without one, offline, the layers show on an empty background.",
                  "",
              ]
            : []),
    ];
    return `${lines.join("\n")}\n`;
}
