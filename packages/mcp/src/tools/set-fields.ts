/*!
 * @geoleaf/mcp — set_fields
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Declares what a click on a layer's feature shows: its title — the property that names it, also
 * its name in the list of features — and the facts of its card, with their labels and units. A
 * layer that declares none answers a click with nothing.
 *
 * Every name is checked against the layer's embedded data, the fields a join adds and those the
 * spatial-join plugin computes; a linked layer's are not read here, and the answer says so. The
 * names the data holds are third-party text: an unknown name is refused with them quoted under a
 * data key, never in the sentence.
 *
 * Called again, it replaces the facts. It keeps the buttons `set_circuits` wrote and never removes
 * a field the user edits: a fact list that leaves one out is refused, with its name.
 */

import { z } from "zod";

import { type ProfileDraft, layerConfigPath, setValue, sourceKindOf } from "@geoleaf/profile-kit";

import { boundedText } from "../net/sniff.js";
import { RootError, rootRefusal } from "../profile-root.js";
import {
    FACT_WIDGETS,
    type Fact,
    POPUP_FACTS,
    factAttributes,
    fieldNameSchema,
    knownFields,
    shownTextSchema,
    unknownNames,
} from "../profile/attribute-fields.js";
import { layerConfig, openProfile } from "../profile/open-profile.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { followReload } from "../preview/follow-reload.js";
import { defineTool, ok, refuse, type Outcome, type ToolContext, type ToolJson } from "../tool.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";

/** The most facts a card takes: past it, a card is a table. */
const MAX_FACTS = 30;

/** A field path of the profile handed back with a refusal, cut. */
const MAX_NAME_SHOWN = 64;

const WIDGETS = Object.keys(FACT_WIDGETS) as [
    keyof typeof FACT_WIDGETS,
    ...(keyof typeof FACT_WIDGETS)[],
];

const inputSchema = z.object({
    profile: profileIdSchema,
    layer: identifierSchema.describe("The layer whose features get a card."),
    title: fieldNameSchema.describe(
        "The property that names a feature: the title of its card and its name in the list of features."
    ),
    fields: z
        .array(
            z.object({
                name: fieldNameSchema.describe("The feature property, as the data names it."),
                label: shownTextSchema(120).describe(
                    "Its name on the card, in the map's language."
                ),
                widget: z
                    .enum(WIDGETS)
                    .default("text")
                    .describe(
                        "How the value shows: text, longtext (a description), number, metric (a measure), date, link (an https address), image (an https address), badge (a category), tags or list (a list of texts)."
                    ),
                unit: shownTextSchema(20)
                    .optional()
                    .describe("Numbers only: the unit after the value, e.g. km, m, €."),
                surfaces: z
                    .array(z.enum(["tooltip", "popup", "sidepanel"]))
                    .min(1)
                    .max(3)
                    .optional()
                    .describe(
                        `Where it shows. By default the first ${POPUP_FACTS} in the popup and the side panel, the others and any longtext in the side panel only.`
                    ),
                showLabel: z
                    .boolean()
                    .optional()
                    .describe(
                        "Whether the label shows beside the value; yes except for a longtext."
                    ),
                emptyText: shownTextSchema(60)
                    .optional()
                    .describe(
                        "What shows when a feature has no value; left out of the card otherwise."
                    ),
            })
        )
        .max(MAX_FACTS)
        .default([])
        .describe("The facts of the card, the most useful first. The title is not repeated here."),
});

type FieldsArgs = z.infer<typeof inputSchema>;

/** The facts asked for, their optional keys left out when absent. */
function factsOf(args: FieldsArgs): Fact[] {
    return args.fields.map(({ unit, surfaces, showLabel: isLabelShown, emptyText, ...fact }) => ({
        ...fact,
        ...(unit !== undefined ? { unit } : {}),
        ...(surfaces !== undefined ? { surfaces } : {}),
        ...(isLabelShown !== undefined ? { showLabel: isLabelShown } : {}),
        ...(emptyText !== undefined ? { emptyText } : {}),
    }));
}

/** Why the arguments cannot make a card, before the profile is read; or `null`. */
function argsRefusal(args: FieldsArgs): Outcome | null {
    const names = args.fields.map((f) => f.name);
    const twice = names.find((name, i) => names.indexOf(name) !== i);
    if (twice !== undefined) {
        return refuse("field-twice", "a property is named twice in fields", { field: twice });
    }
    const unit = args.fields.find(
        (f) => f.unit !== undefined && FACT_WIDGETS[f.widget] !== "number"
    );
    return unit === undefined
        ? null
        : refuse("unit-not-number", "a unit follows a number: use widget number or metric", {
              field: unit.name,
          });
}

/** Why the layer cannot take these names, or `null`. */
function layerRefusal(draft: ProfileDraft, args: FieldsArgs): Outcome | null {
    if (!draft.files.has(layerConfigPath(args.layer))) {
        return refuse("no-layer", `no layer "${args.layer}"`);
    }
    if (sourceKindOf(layerConfig(draft, args.layer)) === "raster") {
        return refuse("raster-layer", "an image layer has no features to click");
    }
    return unknownNames(draft, args.layer, [args.title, ...args.fields.map((f) => f.name)]);
}

/** The facts whose widget reads another type than the data holds: they may show raw. */
function typeWarnings(draft: ProfileDraft, args: FieldsArgs): ToolJson[] {
    const known = knownFields(draft, args.layer);
    if (known === null) return [];
    return args.fields.flatMap((f) => {
        const held = known.get(f.name);
        const wants = FACT_WIDGETS[f.unit !== undefined ? "metric" : f.widget];
        const doesFit =
            held === undefined ||
            held === "computed" ||
            held === "mixed" ||
            held === "null" ||
            (wants === "string[]" ? held === "object" : held === wants);
        return doesFit ? [] : [{ field: f.name, widget: f.widget, dataType: held }];
    });
}

/**
 * Writes the card of a layer's features.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns The title and the facts written, which show in the popup, and the warnings; a refusal
 *   naming its cause, and then nothing is written.
 */
async function setFields(ctx: ToolContext, args: FieldsArgs): Promise<Outcome> {
    try {
        const early = argsRefusal(args);
        if (early !== null) return early;
        const opened = await openProfile(ctx.root, args.profile);
        const refused = layerRefusal(opened.draft, args);
        if (refused !== null) return refused;
        const config = layerConfigPath(args.layer);
        const made = factAttributes(
            layerConfig(opened.draft, args.layer)["attributes"],
            args.title,
            factsOf(args)
        );
        if ("dropped" in made) {
            return refuse(
                "editable-field",
                "the layer has fields the user edits that fields leaves out (see details.fields): name them again, or they would stop being editable",
                { fields: made.dropped.map((path) => boundedText(path, MAX_NAME_SHOWN)) }
            );
        }
        const draft = [
            setValue(config, "/attributes", made.block),
            setValue(config, "/interactiveShape", true),
        ].reduce((d, command) => command.apply(d), opened.draft);
        const saved = await saveProfile(ctx.root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the card would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const mismatched = typeWarnings(opened.draft, args);
        const preview = followReload(
            ctx,
            saved.compiled,
            "call show_profile, then click a feature: the cards are read at boot"
        );
        return ok({
            profile: args.profile,
            layer: args.layer,
            title: args.title,
            facts: args.fields.filter((f) => f.name !== args.title).length,
            ...removedNote(saved),
            warnings: saved.warnings,
            ...(mismatched.length > 0
                ? {
                      typeMismatch: mismatched,
                      typeNote:
                          "these facts read another type than the data holds: they may show raw — check the widget",
                  }
                : {}),
            ...(knownFields(opened.draft, args.layer) === null
                ? {
                      note: "the layer's data is linked or not summarized: the properties named were not checked — inspect_source lists them",
                  }
                : {}),
            ...(preview !== undefined ? { preview } : {}),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_fields` tool: what a click on a feature shows. */
export const setFieldsTool = defineTool({
    name: "set_fields",
    title: "Set what a click on a feature shows",
    description:
        "Declares the card a click on a layer's feature opens: its title (the property that names the feature, also its name in the list of features) and the facts shown, with their labels, units and where they show (tooltip, popup, side panel). Without it a click shows nothing. Names are checked against embedded data; those of linked data are not, and the answer says so. inspect_source or the answer of add_layer lists them. Called again, it replaces the facts; the buttons set_circuits wrote are kept. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setFields(ctx, args)),
});
