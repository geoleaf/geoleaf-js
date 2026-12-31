/*!
 * @geoleaf/mcp — recommend_sources
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Where to find data, in one call: the sources of the guide that answer words, a theme and an extent,
 * recommended first, then official, then listed. A direct endpoint comes with the licence and the
 * attribution `add_layer` requires; an MCP server with its hosted address and repository, for the
 * user to decide whether to plug it into their client. An MCP server is third-party software: one
 * GeoLeaf did not try recently is marked `verified: false`, and every answer that lists one says
 * that connecting it is the user's decision.
 *
 * The tool reads the guide shipped with the package and nothing else: no network, no web search.
 * When nothing fits, its answer tells the model to search the web only if its client can, and to
 * run `inspect_source` on the address it means to use.
 */

import { z } from "zod";

import {
    GUIDE,
    recommend,
    type Recommendation,
    type SourcesGuide,
} from "../guide/sources-guide.js";
import { defineTool, jsonObjectOf, ok, type Outcome, type ToolJson } from "../tool.js";

/** The search order, stated in every answer. */
const SEARCH_ORDER =
    "Use recommended sources first, then official, then listed. If none fits and your client can search the web, search there, choose, then run inspect_source on the address you mean to use, before add_layer. This server never searches the web.";

/** What every answer listing an MCP server says about plugging it in. */
const MCP_SERVERS =
    "An MCP server is third-party software: connecting one is the user's decision, not yours. Name it to the user with its level; one marked verified: false was not tried by GeoLeaf (listed, official but untried, or tried too long ago), so its tools and answers are unchecked.";

/** The most sources one call returns. */
const MAX_LIMIT = 30;

/**
 * One source, short: what a model needs to choose it and to write it.
 *
 * @param rec - A source and its level on the day of the call.
 * @returns Its JSON form, without empty fields.
 */
function sourceJson(rec: Recommendation): ToolJson {
    const e = rec.entry;
    const pick = (key: keyof typeof e) => jsonObjectOf({ [key]: e[key] });
    return {
        level: rec.current.level,
        ...(e.tried !== undefined && rec.current.staleTrial === undefined
            ? { tried: e.tried }
            : {}),
        ...(rec.current.staleTrial !== undefined
            ? { note: `tried ${rec.current.staleTrial}, too long ago to recommend it` }
            : {}),
        kind: e.kind,
        name: e.name,
        url: e.url,
        ...pick("example"),
        ...pick("format"),
        ...pick("layers"),
        ...pick("encoding"),
        ...pick("maxZoom"),
        // No layer is made of them: the only tool that takes them is the one that draws a profile.
        ...(e.format === "raster-dem" ? { use: "the dem of set_circuits" } : {}),
        ...(e.kind === "endpoint"
            ? { ...pick("licence"), ...pick("attribution") }
            : { ...pick("repo"), ...pick("auth"), ...pick("licence") }),
        ...pick("experimental"),
        // Only a fresh trial vouches for a server: any other is unchecked third-party software.
        ...(e.kind === "mcp_server" ? { verified: rec.current.level === "recommended" } : {}),
        themes: [...e.themes],
        extent: e.extent,
        ...pick("overseas"),
        ...pick("years"),
        ...(e.timeline === undefined ? {} : { timeline: `set_timeline, by: ${e.timeline}` }),
        ...pick("dates"),
        ...pick("series"),
        ...pick("usage"),
    };
}

/**
 * Recommends sources from a guide.
 *
 * @param guide - The guide to read.
 * @param args - Theme, extent, kind and how many.
 * @param today - The day of the call.
 * @returns `{ sources, searchOrder, guide }`.
 */
function recommendSources(guide: SourcesGuide, args: RecommendArgs, today: Date): Outcome {
    const kind = args.kind === "any" ? undefined : args.kind;
    const query = {
        ...(args.query !== undefined ? { query: args.query } : {}),
        ...(args.theme !== undefined ? { theme: args.theme } : {}),
        ...(args.extent !== undefined ? { extent: args.extent } : {}),
        ...(kind !== undefined ? { kind } : {}),
        ...(args.years !== undefined ? { years: args.years } : {}),
        limit: args.limit ?? 10,
    };
    const found = recommend(guide, query, today);
    return ok({
        sources: found.map(sourceJson),
        searchOrder: SEARCH_ORDER,
        ...(found.some((r) => r.entry.kind === "mcp_server") ? { mcpServers: MCP_SERVERS } : {}),
        guide: {
            measured: guide.measured,
            freshDays: guide.freshDays,
            resource: "geoleaf://sources",
        },
    });
}

const THEMES = GUIDE.themes as [string, ...string[]];
const EXTENTS = GUIDE.extents as [string, ...string[]];

const inputSchema = z.object({
    query: z
        .string()
        .max(64)
        .optional()
        .describe(
            'Words the data is about, in French or English ("gares", "consommation électricité", "cyclones"): searched on each source\'s name, keywords and themes, without case or accents. Combines with theme and extent.'
        ),
    theme: z.enum(THEMES).optional().describe("What the data is about. Omit to list every theme."),
    extent: z
        .enum(EXTENTS)
        .optional()
        .describe(
            "Where the data lies. A broader source is kept (world covers europe and france); sources that do not state it come last."
        ),
    kind: z
        .enum(["endpoint", "mcp_server", "any"])
        .optional()
        .describe(
            "endpoint: an address a profile reads as is; mcp_server: a server the user may choose to connect to their client to search. Default: any."
        ),
    years: z
        .object({
            from: z.number().int().min(-3000).max(2100),
            to: z.number().int().min(-3000).max(2100),
        })
        .refine(({ from, to }) => from <= to, "from comes after to")
        .optional()
        .describe(
            "The period a map on a timeline is about: only sources known to cover part of it come back, with the way set_timeline dates each, and one address per period when there are several."
        ),
    limit: z
        .number()
        .int()
        .min(1)
        .max(MAX_LIMIT)
        .optional()
        .describe("At most this many (default 10)."),
});

type RecommendArgs = z.infer<typeof inputSchema>;

/** The `recommend_sources` tool: sources by theme and extent, best first. */
export const recommendSourcesTool = defineTool({
    name: "recommend_sources",
    title: "Recommend data sources",
    description:
        "Where to find data, before searching: sources by words, theme, extent and period (years, for a map on a timeline), recommended (tried by us, dated) first, then official, then listed. A direct endpoint comes with the licence and attribution add_layer needs; an MCP server with its address — third-party software that only the user decides to connect; one not tried by GeoLeaf is marked verified: false. A period marked partial leaves regions blank: check a tile there before adding it. The full guide is the resource geoleaf://sources.",
    input: inputSchema,
    readOnly: true,
    openWorld: false,
    run: (args) => Promise.resolve(recommendSources(GUIDE, args, new Date())),
});
