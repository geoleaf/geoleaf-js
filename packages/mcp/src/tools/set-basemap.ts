/*!
 * @geoleaf/mcp — set_basemap
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Declares a basemap of the map: a tile template, a style, a PMTiles archive, a WMS or a WMTS
 * service, with its label and the credit its licence asks for. The entry is the kit's
 * (`basemapEntry`), so the map reads it as the studio writes it.
 *
 * The map shows its own basemaps only while a profile declares none: the first one declared here
 * replaces them, and the answer says so. One basemap opens the map; declaring another active one
 * takes the flag from the others.
 *
 * An address is checked as the export checks it, and at write time: `https:` only, no internal
 * IP, no local name, no key in its query, no user name — a map is published with its addresses,
 * and a basemap is fetched by every visitor's browser. The address is never fetched here.
 */

import { z } from "zod";

import {
    type BasemapChoice,
    CORE_DIR,
    type Command,
    type JsonObject,
    type ProfileDraft,
    basemapEntry,
    basemapId,
    checkUrl,
    formatPointer,
    hasKeyParam,
    isJsonObject,
    isUnsafeKey,
    materialize,
    setValue,
    switchOff,
} from "@geoleaf/profile-kit";

import { shownAddress } from "../net/guarded-fetch.js";
import { publishable } from "../net/ip-ranges.js";
import { RootError, rootRefusal } from "../profile-root.js";
import { shownTextSchema } from "../profile/attribute-fields.js";
import { openProfile } from "../profile/open-profile.js";
import { saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { followReload } from "../preview/follow-reload.js";
import { defineTool, ok, refuse, type Outcome, type ToolContext } from "../tool.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";

const BASEMAPS_FILE = `${CORE_DIR}/basemaps.json`;

const url = z.string().min(1).max(2048);
// A name the map puts in the service's query: no character that would start another parameter.
const layerName = z
    .string()
    .min(1)
    .max(256)
    .regex(/^[A-Za-z0-9_:.,/-]+$/, "letters, digits and _ : . , / - only");

const sourceSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("xyz"),
        url: url.describe("An image tile template with {z}/{x}/{y}, https."),
    }),
    z.object({ kind: z.literal("style"), url: url.describe("A MapLibre style document, https.") }),
    z.object({ kind: z.literal("pmtiles"), url: url.describe("A .pmtiles archive, https.") }),
    z.object({
        kind: z.literal("wms"),
        url: url.describe("The WMS service, https."),
        layers: layerName.describe("The service's layer names, comma-separated."),
        format: z.enum(["image/png", "image/jpeg"]).default("image/png"),
    }),
    z.object({
        kind: z.literal("wmts"),
        url: url.describe("The WMTS GetCapabilities address, https."),
        layer: layerName,
        tileMatrixSet: layerName,
        format: z.enum(["image/png", "image/jpeg"]).default("image/png"),
    }),
]);

const inputSchema = z.object({
    profile: profileIdSchema,
    source: sourceSchema,
    label: shownTextSchema(60).describe("The name shown in the basemap selector."),
    attribution: shownTextSchema(200)
        .refine((s) => !/[<>]/.test(s), "plain text: no markup")
        .describe("The credit its licence asks for, as plain text: © OpenStreetMap contributors."),
    id: identifierSchema
        .optional()
        .describe(
            "The entry to replace; a new one, named after the label, when absent or unknown."
        ),
    active: z
        .boolean()
        .default(true)
        .describe("Whether the map opens on it; true by default. false adds it to the selector."),
});

type BasemapArgs = z.infer<typeof inputSchema>;

/** Credentials named otherwise than the kit's key parameters: an application code, a client. */
const OTHER_KEY =
    /^(?:app[-_]?(?:code|id|key)|client[-_]?id|subscription[-_]?key|access[-_]?key)$/i;

/** Whether a query parameter carries a credential by one of those names. */
function otherKey(address: string): boolean {
    try {
        return [...new URL(address).searchParams.keys()].some((k) => OTHER_KEY.test(k));
    } catch {
        return false;
    }
}

/** Why the address may not be written, or `null`. Never fetched: read as text alone. */
function addressRefusal(address: string): Outcome | null {
    const checked = checkUrl(address, "https");
    if (!checked.ok || !publishable(address)) {
        return refuse(
            "address",
            "a basemap is fetched by each visitor's browser: a public https address, without a user name, a local name or an internal IP",
            { address: shownAddress(address) }
        );
    }
    if (hasKeyParam(address) || otherKey(address)) {
        // The query is not handed back: a credential by a name the mask does not know would be.
        return refuse(
            "key-in-address",
            "the address carries a key, which the map would publish (see details.address, query left out): use a keyless service",
            { address: shownAddress(address.split("?")[0] ?? "") }
        );
    }
    return null;
}

/** The entries of `basemaps.json` as they are now, by key. */
function entriesOf(draft: ProfileDraft): JsonObject {
    const file = draft.files.get(BASEMAPS_FILE);
    const basemaps =
        file === undefined ? undefined : materialize(file, () => undefined)["basemaps"];
    return isJsonObject(basemaps) ? basemaps : {};
}

/** The commands that write the entry, and take the opening flag from the others when active. */
function basemapCommands(entries: JsonObject, id: string, entry: JsonObject, active: boolean) {
    const others: Command[] = active
        ? Object.entries(entries)
              .filter(([key, value]) => key !== id && !isUnsafeKey(key) && isJsonObject(value))
              .filter(([, value]) => isJsonObject(value) && value["defaultBasemap"] === true)
              .map(([key]) =>
                  switchOff(BASEMAPS_FILE, formatPointer(["basemaps", key, "defaultBasemap"]))
              )
        : [];
    const written = active ? { ...entry, defaultBasemap: true } : entry;
    return [setValue(BASEMAPS_FILE, formatPointer(["basemaps", id]), written), ...others];
}

/**
 * Declares a basemap of the map.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns The entry's identifier, whether it replaced one, and whether the map's own basemaps
 *   are now replaced; a refusal naming its cause, and then nothing is written.
 */
async function setBasemap(ctx: ToolContext, args: BasemapArgs): Promise<Outcome> {
    const refused = addressRefusal(args.source.url);
    if (refused !== null) return refused;
    try {
        const opened = await openProfile(ctx.root, args.profile);
        const entries = entriesOf(opened.draft);
        const keys = new Set(Object.keys(entries));
        const replaced = args.id !== undefined && keys.has(args.id);
        const id = replaced && args.id !== undefined ? args.id : basemapId(args.label, keys);
        const choice: BasemapChoice = args.source;
        const entry = basemapEntry(id, choice, {
            label: args.label,
            attribution: args.attribution,
        });
        const draft = basemapCommands(entries, id, entry, args.active).reduce(
            (d, c) => c.apply(d),
            opened.draft
        );
        const saved = await saveProfile(ctx.root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the basemap would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const preview = followReload(
            ctx,
            saved.compiled,
            "call show_profile: the basemaps are read at boot"
        );
        return ok({
            profile: args.profile,
            basemap: id,
            active: args.active,
            replaced,
            ...(keys.size === 0
                ? {
                      builtIn:
                          "the map's own basemaps no longer show: the basemaps declared here replace them",
                  }
                : {}),
            ...(args.source.kind === "style"
                ? {
                      note: "a style names its own tile addresses, which this tool cannot read: check that none carries a key",
                  }
                : {}),
            warnings: saved.warnings,
            ...(preview !== undefined ? { preview } : {}),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_basemap` tool: a basemap of the map, with its credit. */
export const setBasemapTool = defineTool({
    name: "set_basemap",
    title: "Declare a basemap",
    description:
        "Declares a basemap: an image tile template (xyz), a MapLibre style, a PMTiles archive, a WMS or a WMTS service, with its label and the credit its licence asks for (plain text, required). recommend_sources lists keyless ones. The address must be public https, without a key: the map is published with it. The first basemap declared replaces the map's own ones; active (true by default) makes the map open on it. id replaces an entry already declared. Validated before anything is written.",
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setBasemap(ctx, args)),
});
