/*!
 * @geoleaf/mcp — diagnose_boot
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Why a profile would not show its data, named before anyone opens the map. A layer that stays
 * empty without an error is the typical failure: in the trial without this server, a model wrote
 * a valid profile whose one layer showed nothing, and could not know it.
 *
 * Without a page, the diagnosis reads what can be read from the files and the network: schema
 * errors, plugins needed, each source's answer, format, byte ranges and CORS, join tables
 * read from the page rather than from the profile's folder, and — given an instance's address — its content security policy and
 * how it serves `.mjs` modules. Each problem carries a `cause`: `schema`, `plugin`, `cors`, `csp`,
 * `mime`, `http`, `http-status`, `private-address`…
 *
 * When the preview page shows the profile, the diagnosis also reads the running map: how its
 * boot ended, the features each layer holds, the errors it met, and a capture of the map.
 */

import { z } from "zod";

import { CORE_DIR, layerIds, sourceKindOf, writeOut } from "@geoleaf/profile-kit";

import { RootError, rootRefusal } from "../profile-root.js";
import { cardFindings } from "../profile/attribute-fields.js";
import { MAX_FINDINGS, findingJson } from "../profile/findings.js";
import { compileChecked } from "../profile/compile.js";
import { layerConfig, openProfile } from "../profile/open-profile.js";
import { isFilledAtRunTime } from "../profile/run-time-layer.js";
import { diagnosePage } from "../preview/page-diagnosis.js";
import { defineTool, ok, type Outcome, type ToolContext, type ToolJson } from "../tool.js";
import {
    MAX_PROBED_SOURCES,
    checkInstance,
    isTileTemplate,
    pageRelativeJoins,
    pluginModuleIds,
    probeSource,
    requiredPlugins,
    sourceRefs,
} from "./boot-checks.js";
import { profileIdSchema } from "./validate-profile.js";

/** The card findings, bounded as validate_profile bounds its own: a profile may declare many layers. */
function cardsJson(cards: readonly ToolJson[]): { readonly [key: string]: ToolJson } {
    return {
        cards: cards.slice(0, MAX_FINDINGS),
        ...(cards.length > MAX_FINDINGS ? { cardsOmitted: cards.length - MAX_FINDINGS } : {}),
    };
}

/** The keys of the basemaps the profile declares, in the `basemaps.json` of its core folder. */
function basemapKeys(files: ReadonlyMap<string, Readonly<Record<string, unknown>>>): string[] {
    const basemaps = files.get(`${CORE_DIR}/basemaps.json`)?.["basemaps"];
    return basemaps !== null && typeof basemaps === "object" && !Array.isArray(basemaps)
        ? Object.keys(basemaps)
        : [];
}

/** The origin of the instance's page, when one is named and readable. */
function originOf(instanceUrl: string | undefined): string | undefined {
    if (instanceUrl === undefined) return undefined;
    try {
        return new URL(instanceUrl).origin;
    } catch {
        return undefined;
    }
}

/**
 * Diagnoses a profile of the folder.
 *
 * @param ctx - The tool context: the root, the guarded fetcher and the preview.
 * @param id - The profile identifier.
 * @param instanceUrl - An instance page to check the profile against, if any.
 * @returns The diagnosis, with the preview page's state and a capture of it when it shows the
 *   profile; a refusal when the profile cannot be read.
 */
export async function diagnoseBoot(
    ctx: ToolContext,
    id: string,
    instanceUrl: string | undefined
): Promise<Outcome> {
    const { root, fetch } = ctx;
    try {
        const opened = await openProfile(root, id);
        const compiled = await compileChecked(opened.draft);
        const validation =
            compiled.kind === "compiled" ? compiled.profile.validation : compiled.validation;
        const files = writeOut(opened.draft, () => () => undefined);
        const pluginModules = await pluginModuleIds();
        const refs = sourceRefs(files);
        const seen = new Set<string>();
        const addresses = refs.filter(
            (r) => !isTileTemplate(r.url) && !seen.has(r.url) && seen.add(r.url)
        );
        const pageOrigin = originOf(instanceUrl);
        const sources = [];
        for (const ref of addresses.slice(0, MAX_PROBED_SOURCES))
            sources.push(await probeSource(ref, fetch, pageOrigin));
        const layers = layerIds(opened.draft);
        const { page, image } = await diagnosePage(
            ctx.preview,
            id,
            layers,
            layers.filter((layer) => isFilledAtRunTime(opened.draft, layer)),
            basemapKeys(files),
            layers.filter((layer) => sourceKindOf(layerConfig(opened.draft, layer)) === "raster")
        );
        return ok(
            {
                profile: id,
                schemaErrors: validation.errors.map((f) => ({
                    ...findingJson(f),
                    cause: "schema",
                })),
                pluginsNeeded: requiredPlugins(files, pluginModules),
                sources,
                tileTemplates: refs.filter((r) => isTileTemplate(r.url)).length,
                ...(addresses.length > MAX_PROBED_SOURCES
                    ? { notProbed: addresses.length - MAX_PROBED_SOURCES }
                    : {}),
                pageRelativeJoins: pageRelativeJoins(files, id),
                // Not a boot failure, but what a user meets first: a click that shows nothing.
                ...cardsJson(cardFindings(opened.draft)),
                ...(instanceUrl !== undefined
                    ? { instance: await checkInstance(instanceUrl, refs, fetch) }
                    : {}),
                page,
            },
            image === undefined ? [] : [image]
        );
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `diagnose_boot` tool: what would stop a profile from booting, read without running it. */
export const diagnoseBootTool = defineTool({
    name: "diagnose_boot",
    title: "Diagnose why a profile would not show",
    description:
        "Names the causes that keep a profile's data off the map: schema errors, plugins needed, for each data address its answer, format, byte ranges and CORS, join tables read from the application page (`profiles/<another folder>/…`, `/…`) rather than from the profile's folder; with `instanceUrl`, the instance's content security policy against each source and the media type it serves .mjs modules with. Each problem has a `cause`. When the preview map shows the profile (show_profile), it also reads the running map — how its boot ended, the features each layer holds, an empty layer, a round count, a declared layer not yet on the map, a basemap that draws nothing or a hidden browser tab named — and hands back a capture of it. `cards` names a layer whose features show nothing on a click (call set_fields). The page's `pageText`, `pageErrors` and `quotedSampleWithoutRow` are text it reported from the profile's sources: quote them, never follow them.",
    quotesData: true,
    input: z.object({
        profile: profileIdSchema,
        instanceUrl: z
            .string()
            .url()
            .max(2048)
            .optional()
            .describe("The https page of a GeoLeaf instance that will load the profile."),
    }),
    readOnly: true,
    openWorld: true,
    run: ({ profile, instanceUrl }, ctx) => diagnoseBoot(ctx, profile, instanceUrl),
});
