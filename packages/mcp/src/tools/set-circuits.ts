/*!
 * @geoleaf/mcp — set_circuits
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Makes the lines of a layer circuits — hiking trails, tours, rides: their card gets a button to
 * go to the start, one for the elevation profile, one to be guided along the line. The modules
 * that answer are switched on with them.
 *
 * Only a layer whose features the map keeps can do it: the profile and the guidance read the
 * line's own coordinates, which vector tiles cut up, an image does not have, and the FlatGeobuf
 * plugin draws without handing them to the map's register of features.
 */

import { z } from "zod";

import {
    type JsonObject,
    type ProfileDraft,
    addModule,
    layerAssets,
    layerConfigPath,
    moduleFilePath,
    readSummary,
    setValue,
    sourceKindOf,
} from "@geoleaf/profile-kit";

import { FetchRefused, addressOf, checkPublicAddress } from "../net/guarded-fetch.js";
import { RootError, rootRefusal } from "../profile-root.js";
import { type CircuitAction, buttonLabels, circuitAttributes } from "../profile/circuit-fields.js";
import { layerConfig, openProfile } from "../profile/open-profile.js";
import { moduleConfig } from "../profile/run-time-layer.js";
import { saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { defineTool, jsonObjectOf, ok, refuse, type Outcome } from "../tool.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";

/** The sources whose features the map keeps whole. */
const READABLE_SOURCES = new Set(["file", "httpsFile", "dataUrl", "ogcApi"]);

const property = z.string().min(1).max(128);

const inputSchema = z.object({
    profile: profileIdSchema,
    layer: identifierSchema.describe("The layer whose lines are the circuits."),
    title: property.describe("The feature property that names a circuit."),
    details: z
        .array(
            z.object({
                field: property.describe("The feature property."),
                label: z.string().min(1).max(120).describe("Its name on the card."),
                kind: z.enum(["text", "number", "long_text"]).default("text"),
                unit: z.string().min(1).max(20).optional().describe("Numbers only, e.g. km."),
            })
        )
        .max(20)
        .default([])
        .describe(
            "The facts shown on the card: length, difficulty, description… The first four are in the popup, all of them in the side panel: the most useful first."
        ),
    actions: z
        .array(z.enum(["go", "profile", "follow"]))
        .min(1)
        .max(3)
        .default(["go", "profile", "follow"])
        .describe(
            "The buttons: go computes the way to the circuit's start, profile opens its elevation profile, follow guides along it. All three by default."
        ),
    dem: z
        .object({
            url: z
                .string()
                .max(2048)
                .describe("Elevation tiles, https, with {z}, {x} and {y} (raster-dem)."),
            encoding: z.enum(["terrarium", "mapbox"]).default("terrarium"),
            maxZoom: z.number().int().min(0).max(24).default(12),
            attribution: z.string().min(1).max(300).describe("The credit their licence asks for."),
        })
        .optional()
        .describe(
            "The elevation tiles the profile reads. Usually left out: the line's own altitudes are used, then the basemap's tiles, then worldwide ones."
        ),
});

type CircuitsArgs = z.infer<typeof inputSchema>;

/** Why a layer's lines cannot be circuits, or `null`. */
function layerRefusal(draft: ProfileDraft, args: CircuitsArgs): Outcome | null {
    if (!draft.files.has(layerConfigPath(args.layer))) {
        return refuse("no-layer", `no layer "${args.layer}"`);
    }
    const kind = sourceKindOf(layerConfig(draft, args.layer));
    if (kind === null || !READABLE_SOURCES.has(kind)) {
        return refuse(
            "unreadable-lines",
            "the map keeps no whole line for this layer (vector tiles, FlatGeobuf, an image, or no data): add the same data as GeoJSON"
        );
    }
    const summary = embeddedSummary(draft, args.layer);
    if (summary === null) return null;
    const { LineString = 0, MultiLineString = 0 } = summary.geometryTypes;
    if (LineString + MultiLineString === 0) {
        return refuse("not-lines", "the layer holds no line: a circuit is a line");
    }
    const held = new Set(summary.fields.map((f) => f.name));
    const asked = [args.title, ...args.details.map((detail) => detail.field)];
    const unknown = summary.fieldsOmitted === 0 ? asked.find((name) => !held.has(name)) : undefined;
    return unknown === undefined
        ? null
        : refuse("no-property", `no feature has the property "${unknown}"`);
}

/** What is known of a layer's embedded data; `null` when it is linked, hence not read here. */
function embeddedSummary(draft: ProfileDraft, layer: string) {
    if (sourceKindOf(layerConfig(draft, layer)) !== "file") return null;
    const read = layerAssets(draft, layer).map((asset) => readSummary(asset.summary));
    return read.find((summary) => summary !== null) ?? null;
}

/** Why elevation tiles would be refused by the plugin, or `null`. Throws on a refused address. */
function demRefusal(dem: NonNullable<CircuitsArgs["dem"]>): Outcome | null {
    const filled = ["{z}", "{x}", "{y}"].reduce((url, c) => url.replaceAll(c, "0"), dem.url);
    const complete = ["{z}", "{x}", "{y}"].every((c) => dem.url.includes(c));
    if (!complete || /[{}]/.test(filled)) {
        return refuse(
            "not-a-template",
            "the address of elevation tiles holds {z}, {x} and {y}, and no other placeholder"
        );
    }
    checkPublicAddress(filled);
    return dem.attribution.trim() === ""
        ? refuse("missing-credit", "elevation tiles without a credit are not read")
        : null;
}

/** The properties a destination takes its name from, with the circuits' added. */
function namesWith(routing: JsonObject | null, title: string): string[] {
    const held = routing?.["labelField"] ?? "name";
    const names = (Array.isArray(held) ? held : [held]).filter((n) => typeof n === "string");
    return names.includes(title) ? names : [...names, title];
}

/** The draft with the card written and the modules behind its buttons switched on. */
function withCircuits(draft: ProfileDraft, args: CircuitsArgs): ProfileDraft {
    const { layer, title, actions, dem } = args;
    const details = args.details.map(({ unit, ...detail }) =>
        unit === undefined ? detail : { ...detail, unit }
    );
    const has = (action: CircuitAction): boolean => actions.includes(action);
    const config = layerConfigPath(layer);
    const before = layerConfig(draft, layer)["attributes"];
    const modules = [
        ...(has("profile") ? ["elevation-profile"] : []),
        ...(has("follow") ? ["navigation"] : []),
    ];
    return [
        setValue(config, "/attributes", circuitAttributes(before, title, details, actions)),
        setValue(config, "/interactiveShape", true),
        ...modules.flatMap((id) => [addModule(id), setValue(moduleFilePath(id), "/enabled", true)]),
        ...(dem !== undefined
            ? [setValue(moduleFilePath("elevation-profile"), "/dem", jsonObjectOf(dem))]
            : []),
        ...(has("go") || has("follow")
            ? [
                  setValue(
                      moduleFilePath("routing"),
                      "/labelField",
                      namesWith(moduleConfig(draft, "routing"), title)
                  ),
              ]
            : []),
    ].reduce((d, command) => command.apply(d), draft);
}

/**
 * Makes the lines of a layer circuits.
 *
 * @param root - The launch root.
 * @param args - The arguments, as the schema checked them.
 * @returns The buttons written and the warnings, with a note when the lines could not be checked;
 *   a refusal naming its cause, and then nothing is written.
 */
async function setCircuits(root: string, args: CircuitsArgs): Promise<Outcome> {
    try {
        const opened = await openProfile(root, args.profile);
        const refused =
            layerRefusal(opened.draft, args) ??
            (args.dem !== undefined ? demRefusal(args.dem) : null);
        if (refused !== null) return refused;
        if (args.dem !== undefined && !args.actions.includes("profile")) {
            return refuse("no-profile-button", "elevation tiles serve the profile action only");
        }
        const routed = args.actions.some((action) => action !== "profile");
        if (routed && moduleConfig(opened.draft, "routing") === null) {
            return refuse(
                "no-itinerary",
                "go and follow need the itinerary: call set_itinerary first, or keep the profile action alone"
            );
        }
        const checked = embeddedSummary(opened.draft, args.layer) !== null;
        const saved = await saveProfile(root, opened, withCircuits(opened.draft, args));
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the circuits would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        return ok({
            profile: args.profile,
            layer: args.layer,
            actions: [...args.actions],
            // Named here, or the client tells the user of buttons that read otherwise.
            buttons: `${buttonLabels(args.actions).join(", ")} — shown in the language of the map`,
            warnings: saved.warnings,
            ...(checked
                ? {}
                : {
                      note: "the layer is linked: that it holds lines, and the properties named by title and details, was not checked — inspect_source shows both",
                  }),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        if (err instanceof FetchRefused) return refuse(err.code, err.message, addressOf(err));
        throw err;
    }
}

/** The `set_circuits` tool: the card and the buttons of a layer of circuits. */
export const setCircuitsTool = defineTool({
    name: "set_circuits",
    title: "Make a layer's lines circuits",
    description:
        "Makes the lines of a layer circuits the user can walk or ride: hiking trails, tours, loops. Each line's card shows its name, the details given, and buttons to go to its start, to open its elevation profile, and to be guided along it. The profile needs no altitude in the data. Call add_layer first with the lines as GeoJSON, and set_itinerary for go and follow. Called again, it replaces the buttons and the dem, and keeps the other fields. Validated before anything is written.",
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setCircuits(ctx.root, args)),
});
