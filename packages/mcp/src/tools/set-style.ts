/*!
 * @geoleaf/mcp — set_style
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Styles a layer's default style, in one of four modes the map draws:
 * - `simple` — one fill and one stroke;
 * - `categorized` — one colour per value of a field, the client's or the kit's palette;
 * - `graduated` — classes of a numeric field, bounds computed by the map at load (`classes`);
 * - `proportional` — a circle per feature, its area proportional to a count; a polygon's circle
 *   stands inside it, on the point farthest from its edges.
 *
 * A rate goes in classes, a count in circles: the cartographic rules resource says why. The
 * categorized values come from the client, or from the summary of the layer's embedded data.
 */

import { z } from "zod";

import {
    DEFAULT_STYLE_ID,
    categorizedRules,
    classesBlock,
    layerAssets,
    layerStylePath,
    setValue,
    switchOff,
    writeClasses,
    writeStyleRules,
    type Command,
    type JsonObject,
    type ProfileDraft,
    isJsonObject,
    materialize,
    readSummary,
} from "@geoleaf/profile-kit";

import { RootError, rootRefusal } from "../profile-root.js";
import { safeText } from "../net/sniff.js";
import { dataNameSchema, shownTextSchema, unknownNames } from "../profile/attribute-fields.js";
import {
    type LabelArg,
    labelCommands,
    labelSchema,
    labelWarnings,
} from "../profile/label-block.js";
import { openProfile } from "../profile/open-profile.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { withVisibility } from "../profile/visibility.js";
import { followStyle } from "../preview/follow-style.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";
import {
    defineTool,
    jsonObjectOf,
    ok,
    refuse,
    type Outcome,
    type ToolContext,
    type ToolJson,
} from "../tool.js";
import { serialized } from "../profile/write-queue.js";

/**
 * The radius a small value's circle keeps by default: with the largest value at `maxRadius`, a
 * long tail of small ones fell under a pixel, and the map showed only their outlines.
 */
const MIN_RADIUS = 2;

const hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
const field = dataNameSchema;

const modeSchema = z.discriminatedUnion("mode", [
    z.object({
        mode: z.literal("simple"),
        fillColor: hex.optional(),
        color: hex.optional().describe("The stroke."),
        fillOpacity: z.number().min(0).max(1).optional(),
        weight: z.number().min(0).max(20).optional(),
        radius: z.number().min(1).max(40).optional().describe("Points only."),
    }),
    z.object({
        mode: z.literal("categorized"),
        field,
        // Two arrays of one type each, not one array of a union: a union of primitives becomes a
        // `type` list in JSON Schema, which some clients do not read.
        values: z
            .union([z.array(z.string()).max(40), z.array(z.number()).max(40)])
            .optional()
            .describe("The values to colour; read from the embedded data when absent."),
        colors: z
            .array(hex)
            .min(1)
            .max(40)
            .optional()
            .describe(
                "One colour per value, in the order of values; the kit's palette when absent. Choose colours the basemap does not use (roads are red, orange and yellow)."
            ),
    }),
    z.object({
        mode: z.literal("graduated"),
        field,
        method: z.enum(["quantile", "jenks", "equal"]),
        count: z.number().int().min(2).max(9),
        colors: z.array(hex).min(1).max(9).describe("Lightest first."),
    }),
    z
        .object({
            mode: z.literal("proportional"),
            field,
            maxRadius: z
                .number()
                .min(2)
                .max(80)
                .describe(
                    "Radius, in pixels, of the largest value; lower it when circles overlap."
                ),
            minRadius: z
                .number()
                .min(0)
                .max(20)
                .default(MIN_RADIUS)
                .describe(
                    "Radius, in pixels, under which no circle is drawn, so that a small value stays visible: 2 by default, 0 for exact areas."
                ),
            fillColor: hex.optional(),
        })
        .describe(
            "One circle per feature. A point's circle stands on the point; a polygon's on the inner point farthest from its edges, not where its population lives; a line draws none."
        ),
]);

const inputSchema = z.object({
    profile: profileIdSchema,
    layer: identifierSchema,
    style: modeSchema.optional().describe("The mode; the style is left as it is when absent."),
    label: labelSchema.optional(),
    legend: shownTextSchema(120).optional().describe("The legend title, unit included."),
    visible: z
        .boolean()
        .optional()
        .describe("Whether the layer shows when the map opens; unchanged when absent."),
});

type StyleArg = z.infer<typeof modeSchema>;
type StyleArgs = z.infer<typeof inputSchema>;

/** A field of the layer's embedded data, as the summary tells it; `null` when it says nothing. */
function summaryOf(draft: ProfileDraft, layer: string, name: string) {
    for (const asset of layerAssets(draft, layer)) {
        const found = readSummary(asset.summary)?.fields.find((f) => f.name === name);
        if (found !== undefined) return found;
    }
    return null;
}

/**
 * The values of the data the client gave no colour to: the map draws them in the layer's default
 * one, which nobody asked for, and the legend does not name. Listed cleaned and cut, 50 at most:
 * a value so long or so written that the list alters it is named in the data itself.
 */
function uncoloured(draft: ProfileDraft, layer: string, style?: StyleArg): JsonObject {
    if (style === undefined || style.mode !== "categorized" || style.values === undefined)
        return {};
    const given = new Set<unknown>(style.values);
    const left = (summaryOf(draft, layer, style.field)?.values ?? []).filter((v) => !given.has(v));
    // The data's own values: a third party's text, cleaned and cut like any other.
    const quoted = left.map((v) => (typeof v === "string" ? safeText(v) : v));
    return left.length > 0 ? { uncoloured: quoted } : {};
}

/** The categories of a field, from the client or from the embedded data's summary. */
function categoriesOf(
    draft: ProfileDraft,
    layer: string,
    name: string,
    values?: ReadonlyArray<string | number | boolean>
) {
    if (values !== undefined)
        return { name, values, distinct: values.length, distinctCapped: false };
    return summaryOf(draft, layer, name);
}

/** The categorized rules with the client's colours, one per rule, in order. */
function recolored(rules: readonly JsonObject[], colors: readonly string[]): JsonObject[] {
    return rules.map((rule, i) => {
        const color = colors[i] ?? "#888888";
        const style = isJsonObject(rule["style"]) ? rule["style"] : {};
        return { ...rule, style: { ...style, fillColor: color, color } };
    });
}

/** The commands that write one mode into a style file. */
function commandsFor(
    draft: ProfileDraft,
    layer: string,
    path: string,
    style: StyleArg
): Command[] | string {
    switch (style.mode) {
        case "simple": {
            const { mode: _mode, ...values } = style;
            return [
                setValue(path, "/style", jsonObjectOf(values)),
                switchOff(path, "/styleRules"),
                switchOff(path, "/classes"),
            ];
        }
        case "categorized": {
            const field = categoriesOf(draft, layer, style.field, style.values);
            if (field === null)
                return `no values known for "${safeText(style.field)}": give them, or embed the data`;
            const rules = categorizedRules(field).rules;
            const colors = style.colors;
            if (colors !== undefined && colors.length < rules.length)
                return `${rules.length} values for ${colors.length} colours: give one colour per value`;
            return [writeStyleRules(path, colors === undefined ? rules : recolored(rules, colors))];
        }
        case "graduated":
            return [writeClasses(path, classesBlock(style))];
        case "proportional": {
            const { mode: _mode, ...block } = style;
            return [setValue(path, "/proportional", jsonObjectOf(block))];
        }
    }
}

/** The commands of the arguments, or the refusal that stops them; nothing is written then. */
function styleCommands(draft: ProfileDraft, path: string, args: StyleArgs): Command[] | Outcome {
    const commands =
        args.style === undefined ? [] : commandsFor(draft, args.layer, path, args.style);
    if (typeof commands === "string")
        return refuse(commands.includes("colour") ? "colors-short" : "no-values", commands);
    if (args.label !== undefined && args.label !== false) {
        const unknown = unknownNames(draft, args.layer, [args.label.field]);
        if (unknown !== null) return unknown;
    }
    if (args.label !== undefined) {
        const file = draft.files.get(path);
        const current = file === undefined ? undefined : materialize(file, () => undefined);
        commands.push(...labelCommands(path, current?.["label"], args.label));
    }
    if (args.legend !== undefined) commands.push(setValue(path, "/legend", { label: args.legend }));
    return commands;
}

/** What may make the labels hard to read, under a key of its own; nothing when none. */
function readability(label: LabelArg | undefined): { readonly [key: string]: ToolJson } {
    const found = label === undefined ? [] : labelWarnings(label);
    return found.length > 0 ? { readability: found } : {};
}

/** Whether the page can be restyled in place: a flat style, and labels left as they were. */
function inPlace(style: StyleArg | undefined, label: LabelArg | undefined): boolean {
    if (label !== undefined) return false;
    return style === undefined || style.mode === "simple" || style.mode === "categorized";
}

/**
 * Writes the default style of a layer.
 *
 * When the preview shows the profile, an open page is restyled in place for a simple or
 * categorized style, and told to reload for a computed one.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns What was written, the values of the data left without a colour and, when the preview
 *   shows the profile, what the page did; a refusal
 *   naming its cause, and then nothing is written.
 */
export async function setStyle(ctx: ToolContext, args: StyleArgs): Promise<Outcome> {
    const root = ctx.root;
    if (
        Object.values({ ...args, profile: undefined, layer: undefined }).every(
            (v) => v === undefined
        )
    )
        return refuse("nothing-asked", "give a style, a label, a legend or visible");
    try {
        const opened = await openProfile(root, args.profile);
        const path = layerStylePath(args.layer, DEFAULT_STYLE_ID);
        if (!opened.draft.files.has(path)) {
            return refuse(
                "no-layer",
                `the layer "${args.layer}" has no default style; add_layer first`
            );
        }
        const commands = styleCommands(opened.draft, path, args);
        if (!Array.isArray(commands)) return commands;
        let draft = commands.reduce((d, c) => c.apply(d), opened.draft);
        if (args.visible !== undefined) {
            const shown = withVisibility(draft, args.layer, args.visible);
            // A layer of a profile without themes shows already; one a theme leaves out never does.
            if (shown.entries === 0 && !args.visible)
                return refuse("no-theme", `no theme lists "${args.layer}": it cannot be hidden`);
            draft = shown.draft;
        }
        const saved = await saveProfile(root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the style would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const isFlat = inPlace(args.style, args.label);
        const preview = await followStyle(ctx.preview, saved.compiled, args.layer, isFlat);
        return ok({
            profile: args.profile,
            layer: args.layer,
            ...(args.style !== undefined ? { mode: args.style.mode } : {}),
            ...(args.label !== undefined ? { label: args.label !== false } : {}),
            ...removedNote(saved),
            warnings: saved.warnings,
            ...readability(args.label),
            ...uncoloured(opened.draft, args.layer, args.style),
            ...(preview !== undefined ? { preview } : {}),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_style` tool: the default style of a layer, in one of four modes. */
export const setStyleTool = defineTool({
    name: "set_style",
    title: "Style a layer",
    description:
        "Writes the default style of a layer: simple (one fill and stroke), categorized (a colour per value of a field, yours or a palette; uncoloured in the answer lists the values you left out), graduated (classes of a numeric field, for a rate), or proportional (circles sized by a count, one per feature, a polygon's inside it). Read the cartographic rules resource to choose. label writes text on the map from one property (a bare name), with a halo by default; label-contrast or label-no-halo under readability says when it may not be read. visible sets whether the layer shows when the map opens. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setStyle(ctx, args)),
});
