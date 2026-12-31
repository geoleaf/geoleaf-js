/*!
 * GeoLeaf — Sources guide of the MCP server: selection and rendering
 * © 2026 Mattieu Pottier — MIT
 *
 * The pure half of `scripts/gen-sources-guide.cjs`: no file, no network, no clock. It turns three
 * inputs into the two forms of the guide the server ships — a Markdown document served as a
 * resource, and a JSON file the `recommend_sources` tool reads:
 *
 *   - the hand-written sources of the package (`packages/mcp/guide/sources.json`);
 *   - the basemap presets of the studio (`providers.json`), whose metadata that file adds;
 *   - a snapshot of an external list of geospatial MCP servers, taken at a pinned commit.
 *
 * ## What is never copied
 *
 * The external list is written by third parties. Its free text — descriptions, notes, tags — is a
 * channel for instructions aimed at a model, and the guide is read by one. Only fields of a
 * closed shape are copied: a name of a bounded alphabet and length, an `https:` address without
 * characters that could close a Markdown link, and values of closed vocabularies. An entry that
 * does not fit is set aside, and the run names it: it is never repaired.
 *
 * ## Levels
 *
 * "recommended" is said only of a source of the package that carries the date WE tried it.
 * "official" is said of a source its producer publishes. Everything else is "listed". No entry of
 * the external list can come out recommended. How long a trial keeps its source recommended is
 * decided when the guide is READ (`freshDays`), not here: the output carries dates, never "now".
 */

"use strict";

/** The access values of the external list, and those the guide keeps. */
const ACCESS = new Set(["open", "free", "commercial", "paywalled"]);
const KEPT_ACCESS = new Set(["open", "free"]);

/** The deployment values of the external list. */
const DEPLOYMENT = new Set(["local", "hosted", "local+hosted", "self-hosted", "unknown", "addin"]);

/** The health states of the external list, and those the guide keeps. */
const STATUS = new Set(["active", "hosted", "stale", "pending", "archived", "unknown"]);
const KEPT_STATUS = new Set(["active", "hosted"]);

/** Bounds of a copied name: letters, digits, `_` and a few signs, at most 48 characters, 8 words. */
const NAME = /^[\p{L}\p{N} ._()+/&'’:-]{1,48}$/u;
const NAME_WORDS = 8;

/** A copied address: `https:`, without a character that could end a Markdown link or a cell. */
const HTTPS = /^https:\/\/[^\s"'<>`|\\()[\]{}]{1,290}$/;

/** A category key of the external list. */
const CATEGORY = /^[a-z][a-z0-9_]{0,47}$/;

/** The extents a source covers, broadest last. */
const EXTENTS = ["france", "europe", "world"];

/** The order the levels are listed in, and searched in. */
const LEVELS = ["recommended", "official", "listed"];

/**
 * Keeps the closed-shape fields of one server of the external list.
 *
 * @param {Record<string, unknown>} raw - One entry of the list, as parsed.
 * @param {string} status - Its health state, from the list's health file.
 * @returns {{ server?: object, reason?: string }} The kept fields, or why the entry is set aside.
 */
function pickServer(raw, status) {
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!NAME.test(name) || name.split(/\s+/).length > NAME_WORDS) {
        return { reason: "name outside the copied alphabet or bounds" };
    }
    if (typeof raw.url !== "string" || !HTTPS.test(raw.url)) {
        return { reason: "address is not a plain https URL" };
    }
    if (!ACCESS.has(String(raw.access))) return { reason: `unknown access "${raw.access}"` };
    const deployment = raw.deployment === undefined ? "unknown" : String(raw.deployment);
    if (!DEPLOYMENT.has(deployment)) return { reason: `unknown deployment "${deployment}"` };
    if (typeof raw.category !== "string" || !CATEGORY.test(raw.category)) {
        return { reason: "category outside the key shape" };
    }
    return {
        server: {
            name,
            url: raw.url,
            access: String(raw.access),
            deployment,
            category: raw.category,
            official: raw.official === true,
            experimental: raw.experimental === true,
            status: STATUS.has(status) ? status : "unknown",
        },
    };
}

/**
 * Takes the snapshot of the external list: closed-shape fields only.
 *
 * @param {{ servers: Array<Record<string, unknown>> }} list - The parsed list.
 * @param {{ checked?: string, servers?: Record<string, { status?: string }> }} health - The
 *   parsed health file, keyed by server address.
 * @param {{ repo: string, sha: string, licence: string, notice: string }} origin - Where and at
 *   which commit the list was read, its licence and its copyright line.
 * @returns {{ snapshot: object, setAside: Array<{ name: string, reason: string }> }}
 */
function takeSnapshot(list, health, origin) {
    const servers = [];
    const setAside = [];
    for (const raw of list.servers) {
        const status = health.servers?.[String(raw.url)]?.status ?? "unknown";
        const { server, reason } = pickServer(raw, status);
        if (server) servers.push(server);
        else setAside.push({ name: String(raw.name).slice(0, 48), reason: String(reason) });
    }
    const checked = String(health.checked ?? "").slice(0, 10);
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(checked)) {
        throw new Error("the health file carries no check date");
    }
    return { snapshot: { format: 1, ...origin, checked, servers }, setAside };
}

/**
 * Normalizes an address to compare two entries: host in lower case, no trailing slash nor `.git`.
 *
 * @param {string} url
 * @returns {string}
 */
function addressKey(url) {
    const u = new URL(url);
    return `${u.host.toLowerCase()}${u.pathname.replace(/\.git$/, "").replace(/\/+$/, "")}`;
}

/**
 * The level a source starts at, before its trial ages.
 *
 * @param {{ tried?: string, official: boolean }} meta
 * @returns {string}
 */
function levelOf(meta) {
    if (meta.tried !== undefined) return "recommended";
    return meta.official ? "official" : "listed";
}

/**
 * Turns a name into an identifier.
 *
 * @param {string} name
 * @param {Set<string>} taken - Identifiers already given; the new one is added.
 * @returns {string}
 */
function idOf(name, taken) {
    const base =
        name
            .normalize("NFD")
            .replace(/[̀-ͯ]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 40) || "source";
    let id = `list-${base}`;
    for (let n = 2; taken.has(id); n++) id = `list-${base}-${n}`;
    taken.add(id);
    return id;
}

/**
 * Checks the themes an entry is filed under against the closed list.
 *
 * @param {string} id
 * @param {string[]} themes
 * @param {Set<string>} known
 * @param {string[]} errors - Receives one line per unknown theme.
 */
function checkThemes(id, themes, known, errors) {
    for (const theme of themes) {
        if (!known.has(theme)) errors.push(`${id}: unknown theme "${theme}"`);
    }
}

/**
 * Checks that an address of French data says whether it covers the overseas departments: a model
 * building a map of Réunion must not learn it from a blank map. An MCP server says it only once
 * measured, so it is not held to it.
 *
 * @param {{ id: string, kind: string, extent: string | null, overseas?: boolean }} entry
 * @param {string[]} errors - Receives one line when the entry is silent.
 */
function checkOverseas(entry, errors) {
    if (entry.kind === "endpoint" && entry.extent === "france" && entry.overseas === undefined) {
        errors.push(`${entry.id}: extent france without overseas (true or false, as measured)`);
    }
}

/**
 * The basemap presets of the studio, as entries of the guide.
 *
 * @param {{ presets: Array<{ id: string, label: string, choice: { kind: string, url: string },
 *   attribution: string, licence: string }> }} providers
 * @param {Record<string, { themes: string[], extent: string, official: boolean, tried?: string,
 *   keywords?: string[], overseas?: boolean }>} meta
 * @param {string[]} errors
 * @returns {object[]}
 */
function studioEntries(providers, meta, errors) {
    const ids = new Set(providers.presets.map((p) => p.id));
    for (const id of Object.keys(meta)) {
        if (!ids.has(id)) errors.push(`studio: metadata for "${id}", which is no preset`);
    }
    return providers.presets.flatMap((p) => {
        const m = meta[p.id];
        if (m === undefined) {
            errors.push(`studio: preset "${p.id}" has no metadata in the sources`);
            return [];
        }
        return [
            {
                id: `studio-${p.id}`,
                kind: "endpoint",
                name: p.label,
                url: p.choice.url,
                format: p.choice.kind,
                licence: p.licence,
                attribution: p.attribution,
                themes: m.themes,
                extent: m.extent,
                official: m.official,
                ...(m.tried !== undefined ? { tried: m.tried } : {}),
                ...(m.keywords !== undefined ? { keywords: m.keywords } : {}),
                ...(m.overseas !== undefined ? { overseas: m.overseas } : {}),
                level: levelOf(m),
                listedBy: "geoleaf",
            },
        ];
    });
}

/**
 * The servers of the external list the guide keeps, minus those the package already lists.
 *
 * @param {{ servers: Array<Record<string, unknown>> }} snapshot
 * @param {Record<string, string>} categoryThemes
 * @param {Set<string>} curated - Address keys of the package's own entries.
 * @param {string[]} errors
 * @returns {object[]}
 */
function listedServers(snapshot, categoryThemes, curated, errors) {
    const taken = new Set();
    const kept = [];
    for (const raw of snapshot.servers) {
        // The snapshot is a file of the repository: judged again, never trusted as written.
        const { server, reason } = pickServer(raw, String(raw.status));
        if (!server) {
            errors.push(`snapshot: "${String(raw.name).slice(0, 48)}" ${reason}`);
            continue;
        }
        const theme = categoryThemes[server.category];
        if (theme === undefined) {
            errors.push(`snapshot: category "${server.category}" has no theme in the sources`);
            continue;
        }
        if (!KEPT_ACCESS.has(server.access) || !KEPT_STATUS.has(server.status)) continue;
        if (curated.has(addressKey(server.url))) continue;
        kept.push({
            id: idOf(server.name, taken),
            kind: "mcp_server",
            name: server.name,
            url: server.url,
            deployment: server.deployment,
            access: server.access,
            ...(server.experimental ? { experimental: true } : {}),
            themes: [theme],
            extent: null,
            official: server.official,
            level: server.official ? "official" : "listed",
            listedBy: "list",
        });
    }
    return kept;
}

/**
 * Orders entries: level, then kind, then name — a total order, so two runs agree.
 *
 * @param {{ level: string, kind: string, name: string, id: string }} a
 * @param {{ level: string, kind: string, name: string, id: string }} b
 * @returns {number}
 */
function byRank(a, b) {
    const level = LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level);
    if (level !== 0) return level;
    if (a.kind !== b.kind) return a.kind === "endpoint" ? -1 : 1;
    const name = a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
    return a.name.toLowerCase() === b.name.toLowerCase() ? (a.id < b.id ? -1 : 1) : name;
}

/**
 * The package's own entries: its direct endpoints and its MCP servers.
 *
 * @param {any} sources
 * @returns {object[]}
 */
function curatedEntries(sources) {
    const endpoints = sources.endpoints.map((e) => ({
        ...e,
        kind: "endpoint",
        level: levelOf(e),
        listedBy: "geoleaf",
    }));
    const servers = sources.servers.map((s) => ({
        ...s,
        kind: "mcp_server",
        url: s.endpoint ?? s.repo,
        level: levelOf(s),
        listedBy: "geoleaf",
    }));
    return [...endpoints, ...servers];
}

/**
 * Builds the guide's entries from its three inputs.
 *
 * @param {any} sources - The package's sources, already valid against their schema.
 * @param {any} providers - The studio's presets.
 * @param {any} snapshot - The snapshot of the external list.
 * @returns {{ guide: object, errors: string[] }} The guide, and every contradiction found — the
 *   caller refuses to write a guide with errors.
 */
function buildGuide(sources, providers, snapshot) {
    const errors = [];
    const known = new Set(sources.themes);
    const own = [...studioEntries(providers, sources.studio, errors), ...curatedEntries(sources)];
    for (const theme of Object.values(sources.categoryThemes)) {
        if (!known.has(theme)) errors.push(`categoryThemes: unknown theme "${theme}"`);
    }
    const ids = new Set();
    const curated = new Set();
    for (const e of own) {
        checkThemes(e.id, e.themes, known, errors);
        checkOverseas(e, errors);
        if (ids.has(e.id)) errors.push(`${e.id}: identifier given twice`);
        ids.add(e.id);
        for (const url of [e.url, e.repo, e.endpoint]) if (url) curated.add(addressKey(url));
    }
    const listed = listedServers(snapshot, sources.categoryThemes, curated, errors);
    const guide = {
        format: 1,
        measured: sources.measured,
        freshDays: sources.freshDays,
        themes: sources.themes,
        extents: EXTENTS,
        list: {
            repo: snapshot.repo,
            sha: snapshot.sha,
            checked: snapshot.checked,
            licence: snapshot.licence,
            notice: snapshot.notice,
        },
        entries: [...own, ...listed].sort(byRank),
    };
    return { guide, errors };
}

/**
 * Escapes a value for a cell of a Markdown table.
 *
 * @param {unknown} value
 * @returns {string}
 */
function cell(value) {
    return String(value ?? "—")
        .replace(/\\/g, "\\\\")
        .replace(/\|/g, "\\|")
        .replace(/\r?\n/g, " ");
}

/**
 * @param {{ level: string, tried?: string }} e
 * @returns {string}
 */
function levelCell(e) {
    return e.tried !== undefined ? `${e.level}, tried ${e.tried}` : e.level;
}

/**
 * @param {{ extent: string | null, overseas?: boolean }} e
 * @returns {string}
 */
function extentCell(e) {
    if (e.extent === null) return "not stated";
    if (e.overseas === undefined) return e.extent;
    return `${e.extent}, ${e.overseas ? "overseas included" : "no overseas"}`;
}

/**
 * @param {{ years?: { from: number, to?: number } }} e
 * @returns {string}
 */
function yearsCell(e) {
    return e.years === undefined ? "" : `${e.years.from}–${e.years.to ?? "today"}`;
}

/**
 * @param {string[]} header
 * @param {string[][]} rows
 * @returns {string[]}
 */
function table(header, rows) {
    return [
        `| ${header.join(" | ")} |`,
        `| ${header.map(() => "---").join(" | ")} |`,
        ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`),
    ];
}

/**
 * The opening of the guide: provenance, levels and the search order a model follows.
 *
 * @param {any} guide
 * @returns {string[]}
 */
function intro(guide) {
    return [
        "# GeoLeaf sources guide",
        "",
        "<!-- Generated by scripts/gen-sources-guide.cjs from packages/mcp/guide/sources.json, the",
        "     studio's basemap presets and a snapshot of an external list — do not edit. -->",
        "",
        `Sources measured on ${guide.measured}. MCP servers of the external list read at commit`,
        `\`${guide.list.sha}\` of ${guide.list.repo} (health checked on ${guide.list.checked}).`,
        "",
        "## How to use this guide",
        "",
        "Three levels, searched in this order:",
        "",
        `1. **recommended** — we used it in a profile, on the date shown. A trial keeps a source`,
        `   recommended for ${guide.freshDays} days; past that, it counts at the level below, until`,
        "   tried again.",
        "2. **official** — published by the producer of the data, not tried by us.",
        "3. **listed** — published by someone else; check it before relying on it.",
        "",
        "If nothing here fits, and only if your client has a web search tool, look on the web.",
        "This server never searches the web. Run `inspect_source` on any address found there before",
        "`add_layer`: the export marks a layer whose address this guide does not know.",
        "",
        "A direct endpoint goes into a profile as is, with the licence and attribution shown,",
        "which `add_layer` requires. An MCP server is plugged into your client to search; the data",
        "it finds still goes through `inspect_source` and `add_layer`.",
        "",
    ];
}

/**
 * @param {any[]} endpoints
 * @returns {string[]}
 */
function endpointSection(endpoints) {
    return [
        "## Direct endpoints",
        "",
        ...table(
            [
                "Level",
                "Name",
                "Format",
                "Extent",
                "Years",
                "Themes",
                "Licence",
                "Attribution",
                "Address",
            ],
            endpoints.map((e) => [
                levelCell(e),
                e.name,
                e.format,
                extentCell(e),
                yearsCell(e),
                e.themes.join(", "),
                e.licence,
                e.attribution,
                `<${e.example ?? e.url}>`,
            ])
        ),
        "",
        // Lines under the table: a cell would have to hold a paragraph.
        ...endpoints
            .filter((e) => e.usage !== undefined)
            .flatMap((e) => [`**${e.name}.** ${e.usage}`, ""]),
    ];
}

/**
 * @param {any[]} servers
 * @returns {string[]}
 */
function serverSection(servers) {
    const header = ["Level", "Name", "Hosted address", "Auth", "Protocol", "Extent", "Themes"];
    return [
        "## MCP servers",
        "",
        "Connecting one is the user's decision, never the AI's: only a recommended server was tried by GeoLeaf; an official or listed one was not.",
        "",
        "The licence is that of the server's code; the data it serves carries its own.",
        "",
        ...table(
            [...header, "Code licence", "Repository"],
            servers.map((e) => [
                levelCell(e),
                e.experimental ? `${e.name} (experimental)` : e.name,
                e.endpoint ? `<${e.endpoint}>` : "local only",
                e.auth,
                e.protocol,
                extentCell(e),
                e.themes.join(", "),
                e.licence,
                `<${e.repo}>`,
            ])
        ),
        "",
    ];
}

/**
 * @param {any} guide
 * @param {any[]} listed
 * @returns {string[]}
 */
function listSection(guide, listed) {
    return [
        "## MCP servers of the external list",
        "",
        "Open or free servers the list reports alive. Their extent is not stated by the list.",
        "",
        ...table(
            ["Level", "Name", "Theme", "Deployment", "Access", "Address"],
            listed.map((e) => [
                e.level,
                e.experimental ? `${e.name} (experimental)` : e.name,
                e.themes.join(", "),
                e.deployment,
                e.access,
                `<${e.url}>`,
            ])
        ),
        "",
        "## Licence of the external list",
        "",
        `The names and addresses of the section above come from ${guide.list.repo}, under the`,
        `${guide.list.licence} licence — ${guide.list.notice}. Only names, addresses and closed`,
        "values are copied; no description.",
        "",
    ];
}

/**
 * Renders the guide as the Markdown document the server serves.
 *
 * @param {any} guide - As {@link buildGuide} returns it.
 * @returns {string}
 */
function renderMarkdown(guide) {
    const own = guide.entries.filter((e) => e.listedBy !== "list");
    return [
        ...intro(guide),
        ...endpointSection(own.filter((e) => e.kind === "endpoint")),
        ...serverSection(own.filter((e) => e.kind === "mcp_server")),
        ...listSection(
            guide,
            guide.entries.filter((e) => e.listedBy === "list")
        ),
    ].join("\n");
}

/**
 * Serializes the guide's JSON form: two-space indentation and a final newline, keys in the order
 * they were built.
 *
 * @param {object} guide
 * @returns {string}
 */
function renderJson(guide) {
    return `${JSON.stringify(guide, null, 2)}\n`;
}

module.exports = {
    EXTENTS,
    LEVELS,
    pickServer,
    takeSnapshot,
    buildGuide,
    renderMarkdown,
    renderJson,
};
