/*!
 * @geoleaf/mcp — the sources guide, as the server reads it
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The guide tells a model where to find data: direct endpoints a profile uses as they are, and MCP
 * servers to plug into its client to search. It is generated with the package
 * (`src/generated/sources-guide.json`, never written by hand) and read here.
 *
 * Three levels: **recommended** — a source we used in a profile, on a date; **official** — a
 * source its producer publishes; **listed** — anything else. A trial ages: the guide says how many
 * days it keeps its source recommended, and the level is decided at the moment of the call, so a
 * guide installed long after its trials never calls a source recommended on a stale trial.
 */

import guideJson from "../generated/sources-guide.json";

import { z } from "zod";

/** The levels of a source, in the order a model searches them. */
const LEVELS = ["recommended", "official", "listed"] as const;

/** The level of a source. */
type Level = (typeof LEVELS)[number];

/** What a source is: an address a profile reads, or an MCP server a client plugs in. */
type SourceKind = "endpoint" | "mcp_server";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** One source of the guide. */
const SourceEntrySchema = z.object({
    id: z.string(),
    kind: z.enum(["endpoint", "mcp_server"]),
    name: z.string(),
    /** The address to use: an endpoint's, a server's hosted address, or its repository. */
    url: z.string(),
    /** An address that answers, for an endpoint whose base needs parameters. */
    example: z.string().optional(),
    /** An endpoint's format: `wfs`, `geojson`, `xyz`, `wmts`, `style`… */
    format: z.string().optional(),
    /** How elevation tiles (`raster-dem`) write an altitude. */
    encoding: z.string().optional(),
    /** The finest zoom elevation tiles are served at. */
    maxZoom: z.number().int().optional(),
    /** An endpoint's data licence; a server's code licence. */
    licence: z.string().optional(),
    /** The credit an endpoint's licence asks for. */
    attribution: z.string().optional(),
    repo: z.string().optional(),
    endpoint: z.string().optional(),
    auth: z.string().optional(),
    protocol: z.string().optional(),
    deployment: z.string().optional(),
    access: z.string().optional(),
    experimental: z.boolean().optional(),
    themes: z.array(z.string()),
    /** Where the data lies; `null` when the source does not say. */
    extent: z.string().nullable(),
    official: z.boolean(),
    /** The day we tried it, `YYYY-MM-DD`. */
    tried: z.string().regex(DAY).optional(),
    /** Words a request may use for it, lower case, French and English. */
    keywords: z.array(z.string()).optional(),
    /** Whether its French data covers the overseas departments too, as measured. */
    overseas: z.boolean().optional(),
    /** The years the data covers; no last one while the source is still fed. */
    years: z.object({ from: z.number().int(), to: z.number().int().optional() }).optional(),
    /** The way `set_timeline` dates it. */
    timeline: z.string().optional(),
    /** A WMS layer's name, for `add_layer`. */
    layers: z.string().optional(),
    /** The dates to give `set_timeline`, for a source still fed: counted from now, its delay included. */
    dates: z.object({ from: z.string(), to: z.string(), step: z.string() }).optional(),
    /** One address per period, when the source publishes one for each; `partial` when a period leaves regions blank. */
    series: z
        .array(
            z.object({
                from: z.number().int(),
                to: z.number().int().optional(),
                url: z.string(),
                partial: z.boolean().optional(),
            })
        )
        .optional(),
    /** What to know before calling a service: its parameters, what it receives, its terms. */
    usage: z.string().optional(),
    /** Its level before its trial ages. */
    level: z.enum(LEVELS),
    /** `geoleaf` for the package's own entries, `list` for the external list's. */
    listedBy: z.string(),
});

/** The guide. */
const SourcesGuideSchema = z.object({
    measured: z.string().regex(DAY),
    /** Days a trial keeps its source recommended. */
    freshDays: z.number().int().positive(),
    themes: z.array(z.string()).min(1),
    extents: z.array(z.string()).min(1),
    list: z.object({ repo: z.string(), sha: z.string(), checked: z.string().regex(DAY) }),
    entries: z.array(SourceEntrySchema),
});

/** The guide, as the server reads it. */
export type SourcesGuide = z.infer<typeof SourcesGuideSchema>;

/** One source of the guide. */
type SourceEntry = SourcesGuide["entries"][number];

// The file is written by the generator and held equal to its render by a gate; reading it through
// its schema still makes a malformed guide stop the server at start rather than mislead a model.
/** The guide shipped with this build. */
export const GUIDE: SourcesGuide = SourcesGuideSchema.parse(guideJson);

const DAY_MS = 86_400_000;

/**
 * Days between a trial and a day, both `YYYY-MM-DD` or a date.
 *
 * @param tried - The trial's day.
 * @param today - The day of the call.
 * @returns Whole days elapsed; negative when the trial is in the future.
 */
function daysSince(tried: string, today: Date): number {
    const start = Date.parse(`${tried}T00:00:00Z`);
    const day = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    return Math.floor((day - start) / DAY_MS);
}

/** The level of a source on a day, and why when it fell. */
interface CurrentLevel {
    readonly level: Level;
    /** Set when a trial is too old to recommend its source: the day it was tried. */
    readonly staleTrial?: string;
}

/**
 * The level of a source on the day of the call.
 *
 * @param entry - The source.
 * @param today - The day of the call.
 * @param freshDays - Days a trial keeps its source recommended.
 * @returns Its level; a recommended source whose trial is older than `freshDays`, or dated after
 *   the day of the call, falls to official or listed, with the trial's day.
 */
function levelOn(entry: SourceEntry, today: Date, freshDays: number): CurrentLevel {
    if (entry.level !== "recommended" || entry.tried === undefined) {
        return { level: entry.level === "recommended" ? fallback(entry) : entry.level };
    }
    // A trial dated after today proves nothing: it would otherwise stay fresh for good.
    const age = daysSince(entry.tried, today);
    if (age >= 0 && age <= freshDays) return { level: "recommended" };
    return { level: fallback(entry), staleTrial: entry.tried };
}

function fallback(entry: SourceEntry): Level {
    return entry.official ? "official" : "listed";
}

/** The most words of a query that are matched: a longer one is cut, not refused. */
const MAX_QUERY_WORDS = 8;

/** A word shorter than this matches only itself, never as a prefix. */
const PREFIX_MIN = 4;

/**
 * The words of a text, compared without case or accents: `Électricité` and `electricite` meet.
 *
 * @param text - A query, a name or a keyword.
 * @returns Its words of two characters or more.
 */
function wordsOf(text: string): string[] {
    return text
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length >= 2);
}

/** Whether two words meet: equal, or one the prefix of the other (`gare`, `gares`). */
function meets(a: string, b: string): boolean {
    if (a === b) return true;
    const [short, long] = a.length < b.length ? [a, b] : [b, a];
    return short.length >= PREFIX_MIN && long.startsWith(short);
}

/**
 * How many words of a query a source answers, on its name, keywords and themes.
 *
 * @param entry - The source.
 * @param query - The query's words, already cut.
 * @returns The count of query words met; 0 when none.
 */
function hits(entry: SourceEntry, query: readonly string[]): number {
    const own = wordsOf([entry.name, ...(entry.keywords ?? []), ...entry.themes].join(" "));
    return query.filter((q) => own.some((w) => meets(q, w))).length;
}

/** What a model asks for. */
interface SourceQuery {
    /** Words, searched on the name, keywords and themes of each source. */
    readonly query?: string;
    readonly theme?: string;
    readonly extent?: string;
    readonly kind?: SourceKind;
    /** A period: only the sources that say they cover part of it. */
    readonly years?: { readonly from: number; readonly to: number };
    readonly limit: number;
}

/** One source, as `recommend_sources` hands it back. */
export interface Recommendation {
    readonly entry: SourceEntry;
    readonly current: CurrentLevel;
}

const LEVEL_ORDER: readonly Level[] = ["recommended", "official", "listed"];

/**
 * Whether a source covers an extent. A source that covers the world covers Europe and France; a
 * European one covers France; one whose extent is not stated is kept, after the others.
 */
function covers(entry: SourceEntry, extent: string | undefined, extents: readonly string[]) {
    if (extent === undefined || entry.extent === null) return true;
    return extents.indexOf(entry.extent) >= extents.indexOf(extent);
}

/** Whether a source says it covers part of a period. */
function spans({ years }: SourceEntry, asked: SourceQuery["years"]): boolean {
    if (asked === undefined) return true;
    return years !== undefined && years.from <= asked.to && (years.to ?? Infinity) >= asked.from;
}

/**
 * The sources that answer a query, best first.
 *
 * @param guide - The guide.
 * @param query - Words, theme, extent, kind and period, each optional, and the most to return.
 * @param today - The day of the call: it decides whether a trial still recommends its source.
 * @returns Sources ordered by the number of query words they answer (when words are given), then
 *   by current level, then by closeness of extent (the exact extent before a broader one, an
 *   unstated one last), then by name. With words, a source that answers none is left out.
 * @example
 * recommend(GUIDE, { query: "bâtiments hauteur", limit: 5 }, new Date()); // BD TOPO first
 */
export function recommend(guide: SourcesGuide, query: SourceQuery, today: Date): Recommendation[] {
    const extents = guide.extents;
    const rankOfExtent = (e: SourceEntry): number =>
        e.extent === null ? extents.length : extents.indexOf(e.extent);
    const words = wordsOf(query.query ?? "").slice(0, MAX_QUERY_WORDS);
    const score = new Map(guide.entries.map((e) => [e, words.length > 0 ? hits(e, words) : 0]));
    const scoreOf = (e: SourceEntry): number => score.get(e) ?? 0;
    return guide.entries
        .filter((e) => query.kind === undefined || e.kind === query.kind)
        .filter((e) => query.theme === undefined || e.themes.includes(query.theme))
        .filter((e) => covers(e, query.extent, extents))
        .filter((e) => spans(e, query.years))
        .filter((e) => words.length === 0 || scoreOf(e) > 0)
        .map((entry) => ({ entry, current: levelOn(entry, today, guide.freshDays) }))
        .sort(
            (a, b) =>
                scoreOf(b.entry) - scoreOf(a.entry) ||
                LEVEL_ORDER.indexOf(a.current.level) - LEVEL_ORDER.indexOf(b.current.level) ||
                rankOfExtent(a.entry) - rankOfExtent(b.entry) ||
                a.entry.name.localeCompare(b.entry.name, "en")
        )
        .slice(0, query.limit);
}

/**
 * Whether the guide knows an address: same host, and a path that starts with one of its sources'.
 *
 * @param guide - The guide.
 * @param url - An address a profile reads.
 * @returns `true` when a direct endpoint of the guide serves it.
 * @example
 * knowsAddress(GUIDE, "https://data.geopf.fr/wfs/ows?SERVICE=WFS&…"); // true
 */
export function knowsAddress(guide: SourcesGuide, url: string): boolean {
    let target: URL;
    try {
        target = new URL(url);
    } catch {
        return false;
    }
    return guide.entries.some((e) => {
        if (e.kind !== "endpoint") return false;
        // A tile template's `{z}` would be percent-encoded by `URL`: cut it on the raw string.
        const known = new URL(e.url.replace(/\{.*$/, ""));
        const base = known.pathname.replace(/\/+$/, "");
        return known.host === target.host && target.pathname.startsWith(base);
    });
}
