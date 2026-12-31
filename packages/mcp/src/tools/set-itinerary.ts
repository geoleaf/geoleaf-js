/*!
 * @geoleaf/mcp — set_itinerary
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Gives a profile its itinerary: the routing module, its engine, its travel modes, and the layer
 * the computed route is drawn in. That layer is the part a hand-written profile forgets: without
 * it the plugin computes a route and shows nothing.
 *
 * A map may offer an itinerary and no data of its own: the profile is created if it does not exist.
 *
 * Called again, it changes the settings given and keeps the others; a route layer already there is
 * left as it is, its style included, but for the name a label gives it and the credit of a public
 * engine. One setting does not outlive a change: the address of an engine, once another engine is
 * chosen.
 *
 * It names no engine by itself: the plugin has none by default, and a public one has terms that
 * whoever makes the map must know.
 */

import { z } from "zod";

import {
    DEFAULT_STYLE_ID,
    type JsonObject,
    type ProfileDraft,
    addLayer,
    addModule,
    declareSource,
    isIdentifier,
    layerConfigPath,
    layerStylePath,
    moduleFilePath,
    setValue,
    switchOff,
    themeIds,
} from "@geoleaf/profile-kit";

import { addressRefusal } from "../net/published-address.js";
import { RootError, rootRefusal } from "../profile-root.js";
import { shownTextSchema } from "../profile/attribute-fields.js";
import { openOrCreate } from "../profile/open-profile.js";
import {
    PUBLIC_ENGINE_TERMS,
    hasEngine,
    isCarOnlyEngine,
    withEngineCredit,
} from "../profile/public-routing-engine.js";
import { moduleConfig, routeLayerId } from "../profile/run-time-layer.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { defineTool, ok, refuse, type Outcome } from "../tool.js";
import { profileIdSchema } from "./validate-profile.js";

const modeSchema = z.enum(["car", "foot", "bike", "hike"]);

const inputSchema = z.object({
    profile: profileIdSchema,
    mode: modeSchema
        .optional()
        .describe(
            "The travel mode selected at first: car by default. hike follows mountain paths, which foot avoids."
        ),
    modes: z
        .array(modeSchema)
        .max(4)
        .optional()
        .describe("The modes the user can choose from, in order. Absent: the first one only."),
    provider: z
        .enum(["valhalla", "osrm"])
        .optional()
        .describe("The routing engine: valhalla by default, the only one read in hike."),
    endpoint: z
        .string()
        .max(2048)
        .optional()
        .describe(
            `The https address of the engine, required the first time and again when provider changes. One's own, or for trials: ${PUBLIC_ENGINE_TERMS} Tell the user when you choose it.`
        ),
    maxHikingDifficulty: z
        .number()
        .int()
        .min(0)
        .max(6)
        .optional()
        .describe(
            "The hardest path accepted in hike, on the SAC scale: 1 walking, 3 demanding mountain hiking (the default), 6 alpine."
        ),
    label: shownTextSchema(120)
        .optional()
        .describe("The route layer's name in the legend, in the user's language."),
});

type ItineraryArgs = z.infer<typeof inputSchema>;

/** A value of the routing module. */
type Setting = string | number | string[];

/** The keys of the routing module the client sets, each under the name the module reads. */
function settingsOf(args: ItineraryArgs): Array<[string, Setting]> {
    const { mode, modes, provider, endpoint, maxHikingDifficulty } = args;
    const given: Array<[string, Setting | undefined]> = [
        ["/profile", mode],
        ["/modes", modes === undefined ? undefined : [...new Set(modes)]],
        ["/provider", provider],
        ["/endpoint", endpoint],
        ["/maxHikingDifficulty", maxHikingDifficulty],
    ];
    return given.filter((entry): entry is [string, Setting] => entry[1] !== undefined);
}

/**
 * Why the settings, taken together, would compute nothing useful — or `null`. Judged on the
 * module as it will be written: a later call may change the engine alone.
 */
function contradiction(routing: JsonObject): Outcome | null {
    const mode = routing["profile"] ?? "car";
    const modes = Array.isArray(routing["modes"]) ? routing["modes"] : [];
    if (modes.length > 0 && !modes.includes(mode)) {
        return refuse("mode-not-offered", "the mode selected at first must be one of modes");
    }
    if (!hasEngine(routing)) {
        return refuse(
            "no-engine",
            `no engine computes the route: give endpoint, the https address of one. ${PUBLIC_ENGINE_TERMS}`
        );
    }
    const isOnFootOrBike = [mode, ...modes].some((m) => m !== "car");
    if (isCarOnlyEngine(routing) && isOnFootOrBike) {
        return refuse(
            "car-only-engine",
            "the public OSRM server only computes car routes: give the endpoint of an engine that serves the other modes, or use valhalla"
        );
    }
    return null;
}

/** Whether the engine changes and its address does not: the one written is the other engine's. */
function leavesEngine(before: JsonObject | null, args: ItineraryArgs): boolean {
    if (args.provider === undefined || args.endpoint !== undefined) return false;
    return args.provider !== (before?.["provider"] ?? "valhalla");
}

/** The draft with the route layer renamed, on the layer and in its legend. */
function renamed(draft: ProfileDraft, layer: string, label: string): ProfileDraft {
    return [
        setValue(layerConfigPath(layer), "/label", label),
        setValue(layerStylePath(layer, DEFAULT_STYLE_ID), "/legend/label", label),
    ].reduce((d, command) => command.apply(d), draft);
}

/** The draft with the empty layer the plugin draws in: a line, dashed where it left the network. */
function withRouteLayer(draft: ProfileDraft, layer: string, label: string): ProfileDraft {
    const config = layerConfigPath(layer);
    const style = layerStylePath(layer, DEFAULT_STYLE_ID);
    return [
        addLayer(layer, { label, themes: themeIds(draft) }),
        declareSource(layer, { kind: "inline" }),
        setValue(config, "/geometryType", "polyline"),
        // Above the data, and letting a click through to the layer under it.
        setValue(config, "/zIndex", 97),
        setValue(config, "/interactiveShape", false),
        setValue(style, "/style", {
            color: "#1a73e8",
            opacity: 1,
            weight: 6,
            fillColor: "#ffffff",
            fillOpacity: 1,
            radius: 9,
        }),
        // What the engine could not compute, joined straight by the plugin: drawn as a full line,
        // it would pass for a path.
        setValue(style, "/styleRules", [
            {
                when: { field: "properties.direct", operator: "==", value: true },
                style: { dashArray: "1 1" },
            },
        ]),
        setValue(style, "/legend", { label }),
    ].reduce((d, command) => command.apply(d), draft);
}

/**
 * Sets the itinerary of a profile.
 *
 * @param root - The launch root.
 * @param args - The arguments, as the schema checked them.
 * @returns The route layer, whether it was created, and the warnings; a refusal naming its cause,
 *   and then nothing is written.
 */
async function setItinerary(root: string, args: ItineraryArgs): Promise<Outcome> {
    const refused = args.endpoint === undefined ? null : addressRefusal(args.endpoint);
    if (refused !== null) return refused;
    try {
        const opened = await openOrCreate(root, args.profile);
        const module = moduleFilePath("routing");
        const draft = [
            addModule("routing"),
            setValue(module, "/enabled", true),
            setValue(module, "/showButton", true),
            ...(leavesEngine(moduleConfig(opened.draft, "routing"), args)
                ? [switchOff(module, "/endpoint")]
                : []),
            ...settingsOf(args).map(([pointer, value]) => setValue(module, pointer, value)),
        ].reduce((d, command) => command.apply(d), opened.draft);
        const routing = moduleConfig(draft, "routing") ?? {};
        const refused = contradiction(routing);
        if (refused !== null) return refused;
        const layer = routeLayerId(routing);
        if (!isIdentifier(layer)) {
            return refuse("invalid-layer", "the routing module names a layer that cannot exist");
        }
        const wasCreated = !draft.files.has(layerConfigPath(layer));
        let next = draft;
        if (wasCreated) next = withRouteLayer(draft, layer, args.label ?? "Route");
        else if (args.label !== undefined) next = renamed(draft, layer, args.label);
        next = withEngineCredit(next, layer, routing);
        const saved = await saveProfile(root, opened, next);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the itinerary would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        return ok({
            profile: args.profile,
            routeLayer: { id: layer, created: wasCreated },
            ...removedNote(saved),
            warnings: saved.warnings,
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_itinerary` tool: the routing module and the layer its route is drawn in. */
export const setItineraryTool = defineTool({
    name: "set_itinerary",
    title: "Set the itinerary",
    description:
        "Lets the user of the map compute a route from where they stand or between stops, by car, on foot, by bike or hiking on mountain paths. Writes the routing module and the empty layer the route is drawn in, and creates the profile if there is none. Where no path exists, the route is joined by a straight dashed line. Call it before set_circuits, whose buttons need it. It needs the address of a routing engine (endpoint); called again, it keeps the settings not given, except that address when provider changes. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setItinerary(ctx.root, args)),
});
