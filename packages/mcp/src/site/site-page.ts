/*!
 * @geoleaf/mcp — the entry page of an exported site
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The `index.html` of a site: the skeleton the preview page mounts the map in, with relative
 * addresses and its policy written in the page — no server of ours answers for it.
 *
 * The title is the only text of the profile the page holds, and a third party may have written
 * it: it is cleaned, bounded and escaped, so that it reads as text in the `<title>`, in the
 * heading and nowhere as markup. The profile's identifier and the plugins are checked identifiers,
 * the language a language tag or the default; the policy is escaped like the rest.
 */

import { isIdentifier } from "@geoleaf/profile-kit";

import { boundedText } from "../net/sniff.js";

/** The longest title written in the page, in code points. */
const MAX_TITLE = 200;

/** Whether a value is a language tag, as `lang` reads one: `fr`, `pt-BR`, `zh-Hant-TW`. */
function isLanguage(value: unknown): value is string {
    if (typeof value !== "string") return false;
    const [primary = "", ...subtags] = value.split("-");
    return (
        /^[a-z]{2,3}$/i.test(primary) &&
        subtags.length <= 3 &&
        subtags.every((tag) => /^[a-z0-9]{2,8}$/i.test(tag))
    );
}

/** What the page says of the map it starts. */
export interface SitePageFacts {
    /** The profile's identifier. */
    readonly profile: string;
    /** The map's title, as the profile writes it. */
    readonly title: string;
    /** The profile's language (`ui.language`), when it declares one. */
    readonly language: unknown;
    /** The plugins the map loads, in order. */
    readonly plugins: readonly string[];
    /** The page's policy, as `metaPolicy` writes it. */
    readonly policy: string;
}

/**
 * A text as HTML reads only as text, in an element or in a quoted attribute.
 *
 * @param text - Any text.
 * @returns The text, its `&`, `<`, `>`, `"` and `'` written as character references.
 * @example
 * escapeHtml(`<b title="x">`); // "&lt;b title=&quot;x&quot;&gt;"
 */
export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Writes the entry page.
 *
 * @param facts - The map the page starts.
 * @returns The document, ending with a newline.
 * @throws {Error} When the profile or a plugin is not a checked identifier — a defect of the
 *   caller, which holds only such names.
 */
export function sitePage(facts: SitePageFacts): string {
    if (!isIdentifier(facts.profile) || !facts.plugins.every(isIdentifier)) {
        throw new Error("A site page names checked identifiers only");
    }
    const language = isLanguage(facts.language) ? facts.language : "en";
    const title = escapeHtml(boundedText(facts.title, MAX_TITLE) || facts.profile);
    return `<!doctype html>
<!-- A GeoLeaf map, exported by @geoleaf/mcp. Deposit the whole folder; README.md says how. -->
<html lang="${language}">
    <head>
        <meta charset="UTF-8" />
        <meta http-equiv="Content-Security-Policy" content="${escapeHtml(facts.policy)}" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <title>${title}</title>
        <link rel="stylesheet" href="engine/maplibre-gl.css" />
        <link rel="stylesheet" href="core/geoleaf-main.min.css" />
        <link rel="stylesheet" href="site.css" />
    </head>
    <body>
        <div class="gl-page">
            <main class="gl-main" aria-labelledby="gl-site-title">
                <h1 id="gl-site-title" class="gl-sr-only">${title}</h1>
                <div id="gl-theme-primary-container"></div>
                <div id="gl-theme-secondary-container"></div>
                <div
                    id="geoleaf-map"
                    class="gl-map"
                    tabindex="-1"
                    data-profile="${facts.profile}"
                    data-plugins="${facts.plugins.join(" ")}"
                ></div>
            </main>
        </div>
        <p id="gl-site-banner" role="alert" hidden></p>
        <script type="module" src="site.js"></script>
    </body>
</html>
`;
}
