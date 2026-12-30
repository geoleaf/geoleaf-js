/*!
 * @geoleaf/mcp — set_timeline
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Dates the layers and the basemaps of a profile, and sets how the timeline plays them. The map then
 * shows a bar at the top — dates, play, pause, speed — and every dated layer follows it.
 *
 * Writing a `time` block is most of the work; the rest is refusing what the map would refuse later
 * without a word to the client: a column of `DD/MM/YYYY`, tiles that do not say their dates, an
 * image whose address has no place for one.
 */

import { z } from "zod";

import {
    CORE_DIR,
    type Command,
    type JsonObject,
    type ProfileDraft,
    addModule,
    formatPointer,
    isJsonObject,
    isUnsafeKey,
    layerConfigPath,
    materialize,
    moduleFilePath,
    setValue,
    sourceKindOf,
    switchOff,
} from "@geoleaf/profile-kit";

import {
    DATE_STEP,
    countSteps,
    dateInName,
    isFromNow,
    isMapDate,
    isReversed,
} from "../data/dates.js";
import { safeText } from "../net/sniff.js";
import { RootError, rootRefusal } from "../profile-root.js";
import {
    embeddedSummary,
    fieldNameSchema,
    knownFields,
    unknownNames,
} from "../profile/attribute-fields.js";
import { layerConfig, openProfile } from "../profile/open-profile.js";
import { withVisibility } from "../profile/visibility.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { followReload } from "../preview/follow-reload.js";
import {
    defineTool,
    jsonObjectOf,
    ok,
    refuse,
    type Outcome,
    type ToolContext,
    type ToolJson,
} from "../tool.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";

const BASEMAPS_FILE = `${CORE_DIR}/basemaps.json`;
const TIMELINE = "timeline";

/** The most dates listed one by one: a longer series is a regular step. */
const MAX_LISTED = 400;

/** The most dates the bar holds: beyond, the map shows no bar. */
const MAX_STEPS = 5000;

/** The parameter a WMS reads its date from. */
const WMS_TIME = "TIME";

const written = "a real date, written 2010, 2010-03, 2010-03-12 or 2010-03-12T14:30Z";
/** A date that stays: what a column is of does not move with the clock. */
const fixedDate = z.string().max(40).refine(isMapDate, written);

const date = z
    .string()
    .max(40)
    .refine(
        (text) => isFromNow(text) || isMapDate(text),
        `${written}, or from now: now, now-P7D, now+PT6H`
    );

const dates = z
    .union([
        z.array(date).min(1).max(MAX_LISTED),
        z.object({
            from: date,
            to: date,
            step: z.string().regex(DATE_STEP).describe("P1Y, P5Y, P1M, P1D, PT6H…"),
        }),
    ])
    .describe(
        "A list of dates, or a regular step from the first to the last, both included. For a source still fed or a forecast, write them from now, read each time the map opens, on the step in UTC: { from: now-P7D, to: now-P1D, step: P1D }, { from: now+PT6H, to: now+P5D, step: PT6H }. Stop at the last date the service has: most run hours or a day late."
    );

const target = {
    layer: identifierSchema.optional().describe("The layer dated…"),
    basemap: identifierSchema.optional().describe("…or the basemap (period or address)."),
};
const cumulative = z
    .boolean()
    .optional()
    .describe("true: what appeared stays shown to the last date. Default false.");
const hold = z
    .boolean()
    .optional()
    .describe("Whether a date's state lasts until the next one (default true).");

const datedSchema = z.discriminatedUnion("by", [
    z.object({
        by: z.literal("field"),
        ...target,
        field: fieldNameSchema.describe("The property that holds each feature's date."),
        cumulative,
        dates: dates.optional().describe("Vector tiles only: the dates they hold."),
    }),
    z.object({
        by: z.literal("start_end"),
        ...target,
        start: fieldNameSchema.describe("The property of the date a feature appears."),
        end: fieldNameSchema.describe("…and disappears; an empty value: still there."),
        cumulative,
        dates: dates.optional().describe("Vector tiles only: the dates they hold."),
    }),
    z.object({
        by: z.literal("period"),
        ...target,
        from: date.describe("The first date the whole layer stands for: 1950 is the whole year."),
        to: date.optional().describe("The last one, included; the period of from when absent."),
        cumulative,
    }),
    z.object({
        by: z.literal("columns"),
        ...target,
        columns: z
            .array(z.object({ date: fixedDate, column: fieldNameSchema }))
            .min(1)
            .max(MAX_LISTED)
            .optional()
            .describe("The property that holds the value of each date…"),
        prefix: z
            .string()
            .max(64)
            .optional()
            .describe("…or what they start with, for embedded data: y reads y1990, y2000…"),
        as: fieldNameSchema.describe(
            "The name the value of the date shown goes by: give it to set_style (field) and set_fields."
        ),
        hold,
    }),
    z.object({
        by: z.literal("address"),
        ...target,
        dates,
        param: z
            .string()
            .regex(/^[A-Za-z][\w.-]{0,63}$/)
            .optional()
            .describe(
                "The query parameter that carries the date (TIME by default on a WMS); absent when the address holds {time}."
            ),
        hold,
    }),
    z.object({ by: z.literal("none"), ...target }).describe("Takes the dates off."),
]);

const settingsSchema = z.object({
    initialDate: z
        .union([z.enum(["first", "last"]), date])
        .optional()
        .describe("The date shown when the map opens; first by default; now opens on the present."),
    step: z
        .string()
        .regex(DATE_STEP)
        .optional()
        .describe(
            "The scale of the bar: P1D day, P1W week, P1M month, P3M quarter, P6M half-year, P1Y year; every date of the layers by default — set one when they hold many, such as events by day over years. A stop shows everything its whole span holds: keep the dates of the data, never group them by quarter or year yourself."
        ),
    start: date.optional().describe("The first date of the bar; that of the data by default."),
    end: date
        .optional()
        .describe("The last date of the bar, included; that of the data by default."),
    showSettings: z
        .boolean()
        .optional()
        .describe(
            "true lets visitors change the scale and the bounds, by a button of the bar; false by default. Only when the user asks for it."
        ),
    showNow: z
        .boolean()
        .optional()
        .describe(
            "The bar marks the present and says « forecast » on later dates, as soon as it holds one; false hides both."
        ),
    stepSeconds: z.number().min(0.5).max(60).optional().describe("Seconds per date (2)."),
    fadeSeconds: z.number().min(0).max(5).optional().describe("Seconds of a fade (0.5); 0: none."),
    maxWaitSeconds: z.number().min(1).max(60).optional().describe("Wait for a slow source (10)."),
    loop: z.boolean().optional().describe("Starts again after the last date (false)."),
    enabled: z.boolean().optional().describe("false hides the bar and shows every layer whole."),
});

const inputSchema = z.object({
    profile: profileIdSchema,
    dated: z.array(datedSchema).max(40).default([]).describe("The layers and basemaps to date."),
    settings: settingsSchema.optional().describe("How the timeline plays; the others are kept."),
});

type TimelineArgs = z.infer<typeof inputSchema>;
type Dated = z.infer<typeof datedSchema>;
type ByColumns = Extract<Dated, { by: "columns" }>;
type ByAddress = Extract<Dated, { by: "address" }>;
type DatesArg = ByAddress["dates"];

const isOutcome = (value: JsonObject | Outcome): value is Outcome =>
    typeof value["ok"] === "boolean";

/** Why a list or a step of dates does not hold, or `null`. */
function datesRefusal(given: DatesArg): Outcome | null {
    if (Array.isArray(given)) {
        return new Set(given).size === given.length
            ? null
            : refuse("same-date-twice", "the dates hold the same one twice");
    }
    if (isReversed(given.from, given.to)) {
        return refuse("dates-reversed", "the last date comes before the first");
    }
    return countSteps(given.from, given.to, given.step) > MAX_STEPS
        ? refuse(
              "too-many-dates",
              `a timeline holds ${MAX_STEPS} dates: a longer step, or a shorter period`
          )
        : null;
}

/** Why the values of a property cannot place its features in time, or `null`. */
function valuesRefusal(draft: ProfileDraft, layer: string, name: string): Outcome | null {
    const values = embeddedSummary(draft, layer)?.fields.find((f) => f.name === name)?.values;
    if (values === undefined || values.length === 0) return null;
    // An empty end is a feature still there; a column where nothing reads is not one of dates.
    return values.some(isMapDate)
        ? null
        : refuse(
              "unreadable-dates",
              "the map reads none of the dates of this property (see details.field): it takes 2010, 2010-03-12 or milliseconds since 1970, never 12/03/2010 — prepare_data rewrites them (step dates)",
              { field: safeText(name) }
          );
}

/** Why the dates given with features do not hold, or `null`: tiles need them, the others say their own. */
function givenDatesRefusal(isTiled: boolean, dates: DatesArg | undefined): Outcome | null {
    if (dates === undefined) {
        return isTiled
            ? refuse("dates-needed", "tiles do not say which dates they hold: give dates")
            : null;
    }
    return isTiled
        ? datesRefusal(dates)
        : refuse("dates-not-needed", "the features say their own dates: leave dates out");
}

/** The `time` block of dated features. */
function featureTime(
    draft: ProfileDraft,
    layer: string,
    dated: Extract<Dated, { by: "field" | "start_end" }>
): JsonObject | Outcome {
    const names = dated.by === "field" ? [dated.field] : [dated.start, dated.end];
    const unknown = unknownNames(draft, layer, names);
    if (unknown !== null) return unknown;
    const unread = valuesRefusal(draft, layer, names[0] ?? "");
    if (unread !== null) return unread;
    const isTiled = sourceKindOf(layerConfig(draft, layer)) === "vectorTiles";
    const wrong = givenDatesRefusal(isTiled, dated.dates);
    if (wrong !== null) return wrong;
    const { by: _by, layer: _layer, basemap: _basemap, ...block } = dated;
    return jsonObjectOf(block);
}

/** The columns of a `columns` form: those listed, or those a prefix finds in embedded data. */
function columnsOf(
    draft: ProfileDraft,
    layer: string,
    { columns, prefix }: ByColumns
): Array<[string, string]> | Outcome {
    if ((columns === undefined) === (prefix === undefined)) {
        return refuse("which-columns", "give either columns or prefix");
    }
    if (columns !== undefined) {
        const unknown = unknownNames(
            draft,
            layer,
            columns.map((c) => c.column)
        );
        return unknown ?? columns.map((c) => [c.date, c.column]);
    }
    const known = knownFields(draft, layer);
    if (known === null) {
        return refuse(
            "linked-data",
            "the data is linked, its properties are not known: list columns"
        );
    }
    const found = [...known.keys()].flatMap((name): Array<[string, string]> => {
        const at = dateInName(name);
        return at !== null && at.prefix === prefix ? [[at.date, name]] : [];
    });
    return found.length > 0
        ? found
        : refuse(
              "no-dated-column",
              "no property is that prefix followed by a year (y1990, y1990_06)"
          );
}

function columnTime(draft: ProfileDraft, layer: string, dated: ByColumns): JsonObject | Outcome {
    const columns = columnsOf(draft, layer, dated);
    if (!Array.isArray(columns)) return columns;
    const wrong = datesRefusal(columns.map(([at]) => at));
    if (wrong !== null) return wrong;
    if (columns.some(([, column]) => column === dated.as)) {
        return refuse("name-taken", "as names one of the columns: choose another name");
    }
    return {
        columns: Object.fromEntries(columns.sort(([a], [b]) => (a < b ? -1 : 1))),
        as: dated.as,
        ...(dated.hold === undefined ? {} : { hold: dated.hold }),
    };
}

/** Every address a source holds. */
function addressesOf(source: JsonObject): string[] {
    const tiles = Array.isArray(source["tiles"]) ? source["tiles"] : [];
    const nested = [source["wms"], source["imageSource"]].flatMap((s) =>
        isJsonObject(s) ? [s["url"]] : []
    );
    return [source["url"], ...nested, ...tiles].filter((url) => typeof url === "string");
}

function addressTime(source: JsonObject, dated: ByAddress): JsonObject | Outcome {
    const isWms = source["kind"] === "wms" || source["type"] === "wms";
    const hasPlace = addressesOf(source).some((url) => /\{time\}|%7Btime%7D/i.test(url));
    const param = dated.param ?? (isWms && !hasPlace ? WMS_TIME : undefined);
    if (param === undefined && !hasPlace) {
        return refuse(
            "no-place-for-the-date",
            "the address has no place for the date: declare the source again with {time} where the date goes, or give param"
        );
    }
    const wrong = datesRefusal(dated.dates);
    if (wrong !== null) return wrong;
    return jsonObjectOf({
        dates: dated.dates,
        ...(param === undefined ? {} : { param }),
        ...(dated.hold === undefined ? {} : { hold: dated.hold }),
    });
}

function periodTime(dated: Extract<Dated, { by: "period" }>): JsonObject | Outcome {
    const { from, to, cumulative: isCumulative } = dated;
    if (to !== undefined && isReversed(from, to)) {
        return refuse("dates-reversed", "to comes before from");
    }
    return jsonObjectOf({
        from,
        ...(to === undefined ? {} : { to }),
        ...(isCumulative === undefined ? {} : { cumulative: isCumulative }),
    });
}

/** The `time` block of a layer, or why it cannot have it. */
function layerTime(
    draft: ProfileDraft,
    layer: string,
    dated: Exclude<Dated, { by: "none" }>
): JsonObject | Outcome {
    if (dated.by === "period") return periodTime(dated);
    const data = layerConfig(draft, layer)["data"];
    const raster = isJsonObject(data) ? data["raster"] : undefined;
    if (dated.by === "address") {
        return isJsonObject(raster)
            ? addressTime(raster, dated)
            : refuse("not-an-image", "address dates an image layer; for features, use field");
    }
    if (isJsonObject(raster)) {
        return refuse("not-features", "an image has no property to read: use period or address");
    }
    return dated.by === "columns"
        ? columnTime(draft, layer, dated)
        : featureTime(draft, layer, dated);
}

/** The entry of a basemap as it stands, or `null`. */
function basemapOf(draft: ProfileDraft, id: string): JsonObject | null {
    const file = draft.files.get(BASEMAPS_FILE);
    const all = file === undefined ? undefined : materialize(file, () => undefined)["basemaps"];
    const entry = isJsonObject(all) && !isUnsafeKey(id) && Object.hasOwn(all, id) ? all[id] : null;
    return isJsonObject(entry) ? entry : null;
}

/** The `time` block of a basemap, or why it cannot have it. */
function basemapTime(
    entry: JsonObject,
    dated: Exclude<Dated, { by: "none" }>
): JsonObject | Outcome {
    if (entry["type"] === "maplibre" || entry["style"] !== undefined) {
        return refuse("not-an-image", "a style cannot be dated: declare the basemap as images");
    }
    if (dated.by === "period") {
        return dated.cumulative === undefined
            ? periodTime(dated)
            : refuse("one-basemap", "one basemap shows at a time: cumulative is for layers");
    }
    return dated.by === "address"
        ? addressTime(entry, dated)
        : refuse("not-features", "a basemap has no property to read: use period or address");
}

/** The command that writes a `time` block, or the refusal met instead of one. */
const writeTime = (file: string, pointer: string, time: JsonObject | Outcome): Command | Outcome =>
    isOutcome(time) ? time : setValue(file, pointer, time);

/** The command that dates one layer or basemap, or why it cannot be dated. */
function dateOne(draft: ProfileDraft, dated: Dated): Command | Outcome {
    const { layer, basemap } = dated;
    if (layer !== undefined && basemap === undefined) {
        const path = layerConfigPath(layer);
        if (!draft.files.has(path)) return refuse("no-layer", `no layer "${layer}"`);
        if (dated.by === "none") return switchOff(path, "/time");
        return writeTime(path, "/time", layerTime(draft, layer, dated));
    }
    if (basemap !== undefined && layer === undefined) {
        const entry = basemapOf(draft, basemap);
        if (entry === null) return refuse("no-basemap", `the profile declares no "${basemap}"`);
        const pointer = formatPointer(["basemaps", basemap, "time"]);
        if (dated.by === "none") return switchOff(BASEMAPS_FILE, pointer);
        return writeTime(BASEMAPS_FILE, pointer, basemapTime(entry, dated));
    }
    return refuse("which-target", "name one layer or one basemap, not both");
}

/** The draft with the settings of the timeline written, or why they do not hold. */
function withSettings(
    draft: ProfileDraft,
    settings: NonNullable<TimelineArgs["settings"]>
): ProfileDraft | Outcome {
    const { start, end } = settings;
    if (start !== undefined && end !== undefined && isReversed(start, end)) {
        return refuse("dates-reversed", "end comes before start");
    }
    let next = addModule(TIMELINE).apply(draft);
    for (const [key, value] of Object.entries(settings)) {
        if (value !== undefined) {
            next = setValue(moduleFilePath(TIMELINE), `/${key}`, value).apply(next);
        }
    }
    return next;
}

/** The draft with every date and setting written, or the refusal that stops it. */
function withTimeline(draft: ProfileDraft, args: TimelineArgs): ProfileDraft | Outcome {
    let next = draft;
    for (const [i, dated] of args.dated.entries()) {
        const command = dateOne(next, dated);
        if ("ok" in command) {
            // Which one of a long list: its rank is the server's own word, its name the client's.
            return command.ok ? command : { ...command, reason: `dated[${i}]: ${command.reason}` };
        }
        next = command.apply(next);
        // The bar follows the layers switched on: one left off would never show, whatever the date.
        if (dated.layer !== undefined && dated.by !== "none") {
            next = withVisibility(next, dated.layer, true).draft;
        }
    }
    return args.settings === undefined ? next : withSettings(next, args.settings);
}

/** One dated target, as the answer names it. */
function named({ layer, basemap, by }: Dated): ToolJson {
    return { ...(layer === undefined ? { basemap: basemap ?? "" } : { layer }), by };
}

/**
 * Dates layers and basemaps, and sets the timeline.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns What was dated; a refusal naming its cause, and then nothing is written.
 */
async function setTimeline(ctx: ToolContext, args: TimelineArgs): Promise<Outcome> {
    if (args.dated.length === 0 && args.settings === undefined) {
        return refuse("nothing-asked", "give dated, settings, or both");
    }
    try {
        const opened = await openProfile(ctx.root, args.profile);
        const draft = withTimeline(opened.draft, args);
        if ("ok" in draft) return draft;
        const saved = await saveProfile(ctx.root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the timeline would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const preview = followReload(ctx, saved.compiled, "call show_profile: it loads the bar");
        const values = args.dated.flatMap((d) => (d.by === "columns" ? [safeText(d.as)] : []));
        return ok({
            profile: args.profile,
            dated: args.dated.map(named),
            ...(args.settings === undefined ? {} : { settings: jsonObjectOf(args.settings) }),
            ...(values.length === 0
                ? {}
                : {
                      values,
                      note: "colour the layer by the name under values: set_style, graduated, classes the values of every date together, so a colour keeps its meaning",
                  }),
            ...removedNote(saved),
            warnings: saved.warnings,
            ...(preview === undefined ? {} : { preview }),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_timeline` tool: the dates of the layers and basemaps, and how they play. */
export const setTimelineTool = defineTool({
    name: "set_timeline",
    title: "Put the map on a timeline",
    description:
        "Dates layers and basemaps, so that the map gets a bar at the top — dates, play, pause, speed — and shows one date at a time, with a fade. Four ways: field or start_end (each feature carries its date: fires, works), period (the whole layer stands for a year or a span: an aerial photograph of 1950), columns (one property per year on the same shapes: forest cover per region), address (an image service asked for a date: a WMS TIME, {time} in a tile template). Every dated layer follows the same bar, which switches it on and off itself: dating a layer makes it visible; the others stay shown. Date several layers in one call. For live weather or any source still fed, dates count from now. Call add_layer or set_basemap first; inspect_source finds dates, prepare_data rewrites them. by: none takes the dates off. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setTimeline(ctx, args)),
});
