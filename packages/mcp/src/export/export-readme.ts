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

import type { LayerPhotos } from "../profile/photo-fields.js";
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
    /** Why a layer stayed linked when embedding was asked for, or how its embedded copy was read. */
    readonly note?: string;
    /** True when the layer reads an address the sources guide does not know: found elsewhere. */
    readonly outsideGuide?: boolean;
    /** Its licence is not one the server knows as open. */
    readonly unknownLicence?: boolean;
    /** Its licence is not on the list, and the user confirmed that its data may be copied. */
    readonly confirmedLicence?: boolean;
}

/** What the README says of a site: the code it holds and what it weighs. */
export interface SiteFacts {
    /** The packages whose code the folder holds, with the version copied. */
    readonly packages: readonly { readonly name: string; readonly version: string }[];
    /** The folder's weight in bytes, this README aside. */
    readonly bytes: number;
    /** How many files it holds, this README aside. */
    readonly files: number;
    /** Plugins the profile configures and the site does not load: the ones that edit a profile. */
    readonly leftOut: readonly string[];
}

/** What the README says. */
export interface ReadmeFacts {
    readonly id: string;
    readonly label: string;
    readonly bundleFile: string;
    readonly plugins: readonly string[];
    readonly layers: readonly ReadmeLayer[];
    /** Whether the profile is prepared for offline use. */
    readonly offline: boolean;
    /** Set when the folder is a whole site. */
    readonly site?: SiteFacts;
    /** The photos the cards show, by layer. */
    readonly photos: readonly LayerPhotos[];
}

/** The most photos credited one by one. */
const MAX_PHOTO_CREDITS = 200;

/** The host of an address, for a sentence. */
const hostOf = (address: string): string =>
    URL.canParse(address) ? new URL(address).hostname : address;

/**
 * The photos of the cards: not copied, so what becomes of them is said, and credited one by one,
 * since each has its own author and licence.
 */
function photoLines(layers: readonly LayerPhotos[]): string[] {
    // A photo two layers show is one photo, credited once.
    const all = layers.flatMap((layer) => layer.photos);
    const photos = [...new Map(all.map((p) => [`${p.address} ${p.credit}`, p])).values()];
    if (photos.length === 0) return [];
    const hosts = [...new Set(photos.map(({ address }) => hostOf(address)))].slice(0, 20);
    const left = photos.length - MAX_PHOTO_CREDITS;
    return [
        "## Photos",
        "",
        `The cards show ${photos.length} photos that stay where they are published (${hosts.map((h) => inline(h)).join(", ")}). They are not in this folder: a visitor's browser reads them there, a photo withdrawn there leaves the map, and none shows offline.`,
        "",
        "Each has its own author and licence. Keep the credit and the link to its page on its card, and show the photo as it is: a share-alike licence (CC BY-SA) applies to a photo you change, not to the map around it.",
        "",
        ...photos.slice(0, MAX_PHOTO_CREDITS).map(({ address, credit, page }) => {
            const said =
                credit === "" ? "NO CREDIT: add one before publishing" : inline(credit, 200);
            return `- ${said} — ${inline(page === "" ? address : page, 512)}`;
        }),
        ...(left > 0 ? [`- and ${left} more, credited on their cards.`] : []),
        "",
    ];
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
                  layer.confirmedLicence === true
                      ? "- Licence: not on GeoLeaf's list of open licences — its data was copied on the confirmation of the one who exported the profile, who answers for it."
                      : "- Licence: not recognised as an open licence — its data stays linked; read its terms before publishing, and ask the producer when none is given.",
              ]
            : []),
        "",
    ];
}

/**
 * What the one who publishes the map answers for. GeoLeaf states what its own interface meets in
 * its accessibility statement; this says what the profile holds, and claims no conformance.
 */
function accessibilityLines(doesPrint: boolean): string[] {
    return [
        "## Accessibility",
        "",
        "Who publishes this map answers for its accessibility (RGAA, WCAG). GeoLeaf states what its own interface meets, and what it does not, in its accessibility statement (`packages/core/docs/ACCESSIBILITY.md` in GeoLeaf's repository). What this profile holds is yours:",
        "",
        "- The names of the layers, of the fields and of the features are read aloud as they are written.",
        "- No information by colour alone; text on the map keeps a contrast of 4.5:1 with its halo.",
        ...(doesPrint
            ? [
                  "- The PDF and the image the export button makes are pictures of the map, which no screen reader reads (RGAA 13.3): the list of features and their cards carry the same information.",
              ]
            : []),
        "",
    ];
}

/** How to deposit a profile under an application that already runs. */
function profileDepositLines(id: string): string[] {
    return [
        "## Deposit",
        "",
        `Copy this folder under the \`profiles/\` folder the application serves, named \`${id}\`, for instance over SSH:`,
        "",
        "```sh",
        `scp -r ${id} user@server:/var/www/geoleaf/profiles/`,
        "```",
        "",
        "Then point the application at it in its configuration:",
        "",
        "```json",
        JSON.stringify({ data: { profilesBasePath: "profiles", activeProfile: id } }, null, 2),
        "```",
        "",
    ];
}

/** A weight in bytes, as a person reads it: `3.6 MB`, `812 kB`. */
function weight(bytes: number): string {
    return bytes >= 1_000_000
        ? `${(bytes / 1_000_000).toFixed(1)} MB`
        : `${Math.max(1, Math.round(bytes / 1000))} kB`;
}

/** How to deposit a whole site, what it weighs and what code it holds. */
function siteDepositLines(site: SiteFacts): string[] {
    return [
        "## Deposit",
        "",
        "Copy the whole folder to any static host, at the root of a site or under any path: every address in it is relative. Nothing has to be installed or built on the server.",
        "",
        "`SERVER.md` says what the host must do — first of all, serve `.mjs` files as JavaScript, without which the map does not start — and `nginx.conf.example` and `.htaccess` are recipes for it.",
        "",
        "Opened from the disk by a double click (`file://`), the page stays empty: a browser loads no module from there. `SERVER.md` gives a way to look at the map on your own machine.",
        "",
        "`README.md`, `SERVER.md`, `nginx.conf.example` and `.geoleaf-export.json` are not read by the map: every visitor can read what is deposited, and these can stay out of it.",
        "",
        "## Weight",
        "",
        `${weight(site.bytes)} in ${site.files} files, before the compression a host applies. A visitor's browser loads the map's code once, then the data of the layers shown.`,
        "",
        "## The map's code",
        "",
        "Copied from the packages installed next to the server that exported this folder; their licences are in `THIRD_PARTY_LICENSES.txt`, to keep with the folder.",
        "",
        ...site.packages.map((p) => `- \`${inline(p.name)}\` ${inline(p.version)}`),
        "",
    ];
}

/** What GeoLeaf's application needs to reopen without the network. */
const APPLICATION_REOPENING =
    "The application must run its service worker (`modules.pwa.enabled` in its configuration, on in the configuration GeoLeaf's application ships): without it, nothing reopens offline.";

/** What a site does without the network: it holds no service worker. */
const SITE_REOPENING =
    "This site has no service worker: the page itself does not reopen without the network, even once the layers are downloaded. For the field, export the profile without a site and put it in GeoLeaf's application, which has one.";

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
        facts.site !== undefined
            ? `A GeoLeaf map, ready to deposit: \`index.html\` opens it. Its profile is in \`profiles/${facts.id}/\`, compiled into \`${facts.bundleFile}\`. Deposit the whole folder, as is.`
            : `A GeoLeaf profile, compiled into \`${facts.bundleFile}\`. Deposit the whole folder, as is.`,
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
        ...photoLines(facts.photos),
        "## Plugins the map must load",
        "",
        ...(facts.plugins.length > 0
            ? [
                  "In this order.",
                  "",
                  ...facts.plugins.map(
                      (p) =>
                          `- ${inline(p)}${facts.site?.leftOut.includes(p) === true ? " — an editing tool, left out of this site" : ""}`
                  ),
              ]
            : ["None."]),
        "",
        ...(facts.site !== undefined
            ? siteDepositLines(facts.site)
            : profileDepositLines(facts.id)),
        ...accessibilityLines(facts.plugins.includes("print")),
        ...(facts.offline
            ? [
                  "## Offline",
                  "",
                  `The embedded layers are declared for offline reading, the map's bounds are set, the offline module is switched on (\`config/plugins/offline.json\`), and so is the « offline cache » button of the toolbar, which downloads them; check the volume before going into the field. ${facts.site !== undefined ? SITE_REOPENING : APPLICATION_REOPENING}`,
                  "",
                  "The basemap is not downloaded unless a basemap of `config/core/basemaps.json` is declared `offline: true`, and only where its terms allow downloading ahead of use (OpenStreetMap's tiles do not). Without one, offline, the layers show on an empty background.",
                  "",
              ]
            : []),
    ];
    return `${lines.join("\n")}\n`;
}
