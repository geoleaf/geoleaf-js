/*!
 * @geoleaf/mcp — set_view
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Sets the view a profile's map starts on. A new profile starts on the whole world, so a map of a
 * neighbourhood opens with its data out of sight — in the browser and in the capture the model
 * reads. The tool writes `map.bounds` and switches `center` and `zoom` off, since the core fits
 * the bounds and ignores the others.
 *
 * Bounds given are written as they are: the core already keeps a margin of `map.padding` pixels
 * around them. Without bounds, the map starts on the extent of the embedded data, widened a
 * little; a layer linked to an address has no extent the server knows, so the model must give
 * the area then — the one it geocoded, or the box of its query.
 */

import { z } from "zod";

import {
    PROFILE_FILE,
    dataExtents,
    isOffGlobe,
    readPlace,
    setValue,
    startOn,
    switchOff,
    type Command,
    type Extent,
} from "@geoleaf/profile-kit";

import { RootError, rootRefusal } from "../profile-root.js";
import { openProfile } from "../profile/open-profile.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { followReload } from "../preview/follow-reload.js";
import { defineTool, ok, refuse, type Outcome, type ToolContext, type ToolJson } from "../tool.js";
import { profileIdSchema } from "./validate-profile.js";
import { serialized } from "../profile/write-queue.js";

/**
 * An area in degrees. An object, not a tuple: a fixed-length tuple becomes `items: false` in JSON
 * Schema, which some clients refuse.
 */
export const boundsSchema = z
    .object({
        west: z.number().min(-180).max(180),
        south: z.number().min(-90).max(90),
        east: z.number().min(-180).max(180),
        north: z.number().min(-90).max(90),
    })
    .refine((b) => b.west < b.east && b.south < b.north, {
        message: "west < east and south < north",
    });

const inputSchema = z.object({
    profile: profileIdSchema,
    bounds: boundsSchema
        .optional()
        .describe(
            "The area to show, in degrees (longitude west and east, latitude south and north). Absent: the extent of the embedded data."
        ),
});

/** The commands that make the map start on an extent given by the client, as it is. */
function startExactlyOn(e: Extent): Command[] {
    return [
        setValue(PROFILE_FILE, "/map/bounds", [
            [e[1], e[0]],
            [e[3], e[2]],
        ]),
        switchOff(PROFILE_FILE, "/map/center"),
        switchOff(PROFILE_FILE, "/map/zoom"),
    ];
}

/** The union of extents. */
function union(extents: readonly Extent[]): Extent {
    return [
        Math.min(...extents.map((e) => e[0])),
        Math.min(...extents.map((e) => e[1])),
        Math.max(...extents.map((e) => e[2])),
        Math.max(...extents.map((e) => e[3])),
    ];
}

/** A number, or an array of them at any depth: the only shape a view key takes. */
function numeric(value: unknown): value is ToolJson {
    return Array.isArray(value)
        ? value.every(numeric)
        : typeof value === "number" && Number.isFinite(value);
}

/**
 * The view the profile now starts on: its `bounds`, `center` and `zoom`, when numeric. The rest
 * of `map` is left out — `profile.json` admits `_comment` keys whose names and values are any
 * text its author wrote, and the answer must not hand them back as the server's.
 */
function viewOf(map: unknown): ToolJson {
    if (typeof map !== "object" || map === null || Array.isArray(map)) return {};
    const source = map as Record<string, unknown>;
    return Object.fromEntries(
        (["bounds", "center", "zoom"] as const).flatMap((key) => {
            const value = source[key];
            return numeric(value) ? [[key, value]] : [];
        })
    );
}

/**
 * Sets the view the profile's map starts on.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns The bounds written and, when the preview shows the profile, what it must do; a refusal
 *   when no bounds are given and no embedded data has an extent, and then nothing is written.
 */
export async function setView(
    ctx: ToolContext,
    args: z.infer<typeof inputSchema>
): Promise<Outcome> {
    try {
        const opened = await openProfile(ctx.root, args.profile);
        let commands: Command[];
        if (args.bounds !== undefined) {
            const b = args.bounds;
            commands = startExactlyOn([b.west, b.south, b.east, b.north]);
        } else {
            const extents = dataExtents(opened.draft.assets.values());
            const isProjected = [...opened.draft.assets.values()].some((asset) => {
                const { bbox } = readPlace(asset.summary);
                return bbox !== null && isOffGlobe(bbox);
            });
            if (extents.length === 0 && isProjected) {
                return refuse(
                    "projected",
                    "the embedded data is not in longitudes and latitudes: the map cannot draw it, and no view can be made of its extent — replace it with EPSG:4326 data (validate_profile names the layer)"
                );
            }
            if (extents.length === 0) {
                return refuse(
                    "no-extent",
                    "no embedded data with a known extent: give the bounds of the area to show"
                );
            }
            commands = [startOn(union(extents))];
        }
        const draft = commands.reduce((d, c) => c.apply(d), opened.draft);
        const saved = await saveProfile(ctx.root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the view would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const map = viewOf(saved.compiled.sources.get(PROFILE_FILE)?.["map"]);
        // A view changes no plugin the profile needs.
        const preview = followReload(
            ctx,
            saved.compiled,
            "call show_profile: the map starts on this view at its next boot"
        );
        return ok({
            profile: args.profile,
            map,
            ...removedNote(saved),
            warnings: saved.warnings,
            ...(preview !== undefined ? { preview } : {}),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_view` tool: where the profile's map starts. */
export const setViewTool = defineTool({
    name: "set_view",
    title: "Set the starting view",
    description:
        "Sets the area the profile's map opens on: the bounds given (west, south, east, north, in degrees), or, without them, the extent of the embedded data. A new profile opens on the whole world: call it once the layers are added, with the area you geocoded or queried. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setView(ctx, args)),
});
