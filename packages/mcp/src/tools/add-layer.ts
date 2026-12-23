/*!
 * @geoleaf/mcp — add_layer
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Adds a layer to a profile — and creates the profile at its first layer. The layer is linked to a
 * public address, or embeds a file `prepare_data` left in the root's `_prepared/` folder.
 *
 * A layer cannot be added without its licence and its attribution: the map has no other place to
 * credit a data layer, and an export that does not know them cannot say whether the data may be
 * copied. They are written into `data.licence` and `data.attribution`, which the map shows in its
 * attribution while the layer is drawn.
 *
 * The source kinds are a closed list, each mapped to one source of the kit. A PMTiles archive or
 * any vector tiles need the name of the layer inside them: `inspect_source` reads it.
 */

import { z } from "zod";

import {
    type ProfileDraft,
    type SourceDecl,
    addLayer,
    checkNewLayerId,
    declareSource,
    layerDataDir,
    setValue,
    themeIds,
    layerConfigPath,
} from "@geoleaf/profile-kit";

import {
    FetchRefused,
    checkPublicAddress,
    addressOf as refusedAddress,
} from "../net/guarded-fetch.js";
import { PREPARED_DIR, RootError, preparedName, readUnder, rootRefusal } from "../profile-root.js";
import { dataFieldNames, knownFields } from "../profile/attribute-fields.js";
import { assetOf, openOrCreate } from "../profile/open-profile.js";
import { saveProfile } from "../profile/save-profile.js";
import { withVisibility } from "../profile/visibility.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";
import { defineTool, ok, refuse, type Fetcher, type Outcome, type ToolJson } from "../tool.js";
import { heavyNote } from "./boot-checks.js";
import { totalSize } from "./inspect-source.js";
import { serialized } from "../profile/write-queue.js";
import { flatGeobufColumns } from "../data/write-fgb.js";

const urlField = z.string().max(2048);

/** The sources a layer may have, each one of the kit's. */
const sourceSchema = z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("geojson"), url: urlField.describe("A GeoJSON file, https.") }),
    z.object({
        kind: z.literal("geojsonService"),
        url: urlField.describe("A service answering GeoJSON (a WFS asked for JSON, an API)."),
    }),
    z.object({
        kind: z.literal("flatgeobuf"),
        url: urlField.describe("A FlatGeobuf file, https."),
    }),
    z.object({
        kind: z.literal("vectorTiles"),
        tilesUrl: urlField.describe("A {z}/{x}/{y} template, or a .pmtiles archive."),
        layerName: z
            .string()
            .min(1)
            .max(128)
            .describe("The layer inside the tiles, exactly as inspect_source lists it."),
    }),
    z.object({
        kind: z.literal("rasterTiles"),
        url: urlField.describe("An image tile template with {z}/{x}/{y}."),
    }),
    z.object({
        kind: z.literal("prepared"),
        file: z.string().describe("A .geojson or .fgb file prepare_data wrote in _prepared/."),
    }),
]);

type SourceArg = z.infer<typeof sourceSchema>;

/** The kit's source for a linked source; `null` for a prepared one. */
function linkedDecl(source: SourceArg, attribution: string): SourceDecl | null {
    switch (source.kind) {
        case "geojson":
            return { kind: "httpsFile", url: source.url };
        case "geojsonService":
            return { kind: "dataUrl", url: source.url };
        case "flatgeobuf":
            return { kind: "flatgeobuf", url: source.url };
        case "vectorTiles":
            return { kind: "vectorTiles", tilesUrl: source.tilesUrl, layerName: source.layerName };
        case "rasterTiles":
            return { kind: "raster", raster: { kind: "xyz", url: source.url, attribution } };
        case "prepared":
            return null;
    }
}

/**
 * Why a linked GeoJSON may never show, read from its size; `null` when it is light enough, or its
 * size cannot be read now — the layer is written either way.
 */
async function weigh(url: string, fetch: Fetcher | undefined): Promise<string | null> {
    if (fetch === undefined) return null;
    try {
        const reply = await fetch({ url, headers: { Range: "bytes=0-0" }, maxBytes: 1024 });
        return heavyNote(totalSize(reply));
    } catch (err) {
        if (err instanceof FetchRefused) return null;
        throw err;
    }
}

/** The address a linked source names. */
function addressOf(source: SourceArg): string | null {
    if (source.kind === "prepared") return null;
    return source.kind === "vectorTiles" ? source.tilesUrl : source.url;
}

const inputSchema = z.object({
    profile: profileIdSchema,
    layer: identifierSchema.describe("The new layer's identifier."),
    label: z.string().min(1).max(120).describe("The name shown in the layer manager."),
    licence: z
        .string()
        .min(1)
        .max(120)
        .describe("The data licence, by its usual name: ODbL-1.0, CC-BY-4.0, Licence Ouverte 2.0…"),
    attribution: z
        .string()
        .min(1)
        .max(200)
        .describe("The credit the licence asks for, e.g. © OpenStreetMap contributors."),
    source: sourceSchema,
    themes: z
        .array(z.string())
        .max(20)
        .optional()
        .describe("The themes that show the layer; all of them when absent."),
    visible: z
        .boolean()
        .optional()
        .describe(
            "Whether the layer shows when the map opens (true by default). Layers that cover one another: show one, the user ticks the others."
        ),
});

type AddLayerArgs = z.infer<typeof inputSchema>;

/**
 * Adds a layer, linked or embedded, with its licence and attribution.
 *
 * @param root - The launch root.
 * @param args - The arguments, as the schema checked them.
 * @param fetch - The guarded fetcher, to weigh a linked GeoJSON; absent, it is not weighed.
 * @returns The files written and the warnings left — a linked GeoJSON too heavy for a browser
 *   named; a refusal naming its cause, and then nothing is
 *   written.
 */
export async function addLayerTo(
    root: string,
    args: AddLayerArgs,
    fetch?: Fetcher
): Promise<Outcome> {
    try {
        const opened = await openOrCreate(root, args.profile);
        const taken = checkNewLayerId(opened.draft, args.layer);
        if (taken !== null) return refuse("layer-taken", `the layer "${args.layer}" exists`);
        const address = addressOf(args.source);
        if (address !== null) checkPublicAddress(address);
        const added = new Map<string, Uint8Array>();
        let decl = linkedDecl(args.source, args.attribution);
        let asset;
        let fgbFields: string[] | null = null;
        if (decl === null && args.source.kind === "prepared") {
            const name = preparedName(args.source.file);
            if (name.endsWith(".csv")) {
                return refuse(
                    "not-geojson",
                    "a layer embeds a .geojson or .fgb file; a .csv is a join table"
                );
            }
            const bytes = await readUnder(root, [PREPARED_DIR, name]);
            asset = assetOf(`${layerDataDir(args.layer)}/${name}`, bytes);
            added.set(asset.path, bytes);
            if (name.endsWith(".fgb")) {
                fgbFields = await flatGeobufColumns(bytes);
                if (fgbFields === null)
                    return refuse("unreadable", "the .fgb file is not FlatGeobuf");
                decl = { kind: "flatgeobuf", file: name };
            } else decl = { kind: "file", file: name };
        }
        if (decl === null) return refuse("invalid-source", "no source");
        const themes = args.themes ?? themeIds(opened.draft);
        let draft = addLayer(args.layer, { label: args.label, themes }).apply(opened.draft);
        draft = declareSource(args.layer, decl, asset).apply(draft);
        draft = setValue(layerConfigPath(args.layer), "/data/licence", args.licence).apply(draft);
        draft = setValue(layerConfigPath(args.layer), "/data/attribution", args.attribution).apply(
            draft
        );
        if (args.visible === false) draft = withVisibility(draft, args.layer, false).draft;
        const saved = await saveProfile(root, opened, draft, added);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the layer would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const heavy = args.source.kind === "geojson" ? await weigh(args.source.url, fetch) : null;
        return ok({
            profile: args.profile,
            layer: args.layer,
            embedded: asset !== undefined,
            written: saved.written,
            warnings: saved.warnings,
            ...(heavy !== null ? { source: heavy } : {}),
            ...(decl.kind === "raster" ? {} : cardReminder(draft, args.layer, fgbFields)),
        });
    } catch (err) {
        if (err instanceof FetchRefused) return refuse(err.code, err.message, refusedAddress(err));
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/**
 * The reminder that a click on the new layer's features shows nothing yet, with the names its
 * data holds — third-party text, cut and cleaned, under a data key.
 */
function cardReminder(
    draft: ProfileDraft,
    layer: string,
    fgbFields: readonly string[] | null = null
): { readonly [key: string]: ToolJson } {
    // An embedded FlatGeobuf is not summarized by the kit: its header names its columns.
    const known =
        knownFields(draft, layer) ??
        (fgbFields === null
            ? null
            : new Map(fgbFields.map((f): [string, string] => [f, "unknown"])));
    return {
        fields:
            known === null
                ? "a click on its features shows nothing yet: call set_fields with a title and the facts to show — inspect_source lists the properties of linked data"
                : "a click on its features shows nothing yet: call set_fields with a title and the facts to show, chosen from dataFields",
        ...(known === null
            ? {}
            : {
                  dataFields: dataFieldNames(known),
              }),
    };
}

/** The `add_layer` tool: a layer, linked or embedded, with its licence and attribution. */
export const addLayerTool = defineTool({
    name: "add_layer",
    title: "Add a layer",
    description:
        "Adds a layer to a profile of the server's folder (the profile is created at its first layer). The source is a public https address (GeoJSON, a GeoJSON service, FlatGeobuf, vector tiles or PMTiles with the inner layer name from inspect_source, raster tiles) or a .geojson or .fgb file prepare_data wrote. Licence and attribution are required. The answer lists the properties of embedded data (dataFields), for set_fields: without it a click on the layer shows nothing. A layer of that name already there is refused: remove_layer first. A linked GeoJSON too heavy for a browser is named in the answer. The profile is validated before anything is written: a refusal lists the errors.",
    input: inputSchema,
    readOnly: false,
    openWorld: true,
    run: (args, ctx) =>
        serialized(ctx.root, args.profile, () => addLayerTo(ctx.root, args, ctx.fetch)),
});
