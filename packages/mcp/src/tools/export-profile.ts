/*!
 * @geoleaf/mcp — export_profile
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Exports a profile ready to deposit: its folder and its compiled bundle, written under the root's
 * `_export/<id>/`, with a README that credits every layer and says how to deposit the folder. The
 * profile itself is not changed.
 *
 * The export refuses, and writes nothing, when:
 * - a layer has no licence or attribution — the README could not credit it;
 * - an embedded layer's licence does not allow copying;
 * - an address carries a key parameter — it would be published with the map;
 * - an address is `http:`, or names `localhost`, a local name or an internal IP — each visitor's
 *   browser would read its own machine or network, or be refused by the page;
 * - the profile is invalid.
 *
 * With `embed: "auto"`, a linked GeoJSON layer is copied in when its licence allows it and its file
 * is small enough; with `offline`, the embedded layers are declared for offline reading.
 * Publishing stays the author's gesture: the server never sends the folder anywhere.
 */

import { isIP } from "node:net";

import { z } from "zod";

import {
    type ProfileDraft,
    compileProfile,
    hasKeyParam,
    layerIds,
    materialize,
} from "@geoleaf/profile-kit";

import { isEmbedded, tryEmbed } from "../export/embed.js";
import { allowsEmbedding, creditOf, type Credit } from "../export/licences.js";
import { prepareOffline } from "../export/offline.js";
import { exportReadme, type ReadmeLayer } from "../export/export-readme.js";
import { GUIDE, knowsAddress } from "../guide/sources-guide.js";
import { isInternalAddress } from "../net/ip-ranges.js";
import { MAX_ITEMS, MAX_URL, boundedText, safeText, safeUrl } from "../net/sniff.js";
import { EXPORT_DIR, RootError, replaceFolder, rootRefusal } from "../profile-root.js";
import { validationJson } from "../profile/findings.js";
import {
    compileDeps,
    layerConfig,
    openProfile,
    type OpenedProfile,
} from "../profile/open-profile.js";
import { isFilledAtRunTime } from "../profile/run-time-layer.js";
import { compiledFiles } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { defineTool, ok, refuse, type Fetcher, type Outcome } from "../tool.js";
import { pluginModuleIds, requiredPlugins } from "./boot-checks.js";
import { boundsSchema } from "./set-view.js";
import { profileIdSchema } from "./validate-profile.js";

const inputSchema = z.object({
    profile: profileIdSchema,
    embed: z
        .enum(["auto", "none"])
        .default("auto")
        .describe(
            "auto: copy linked GeoJSON layers in when their licence allows it and they are ≤ 5 MB; with offline, a GeoJSON service's answer too."
        ),
    offline: z
        .object({
            bounds: boundsSchema
                .optional()
                .describe("The map's bounds, in degrees; the embedded data's extent when absent."),
        })
        .optional()
        .describe("Prepare the profile for offline reading."),
});

type ExportArgs = z.infer<typeof inputSchema>;

const configOf = layerConfig;

/** Addresses listed by a refusal; the others are counted. */
const MAX_ADDRESSES_LISTED = 20;

/**
 * Identifiers or addresses read from the profile on disk, for a refusal's details: cleaned,
 * bounded, at most `max` of them, and how many there are.
 */
function listed(values: readonly string[], max: number, clean: (v: string) => string) {
    return { items: values.slice(0, max).map(clean), count: values.length };
}

/** Every string of a JSON value that is an `http:`, `https:` or `wss:` address. */
function addressesIn(value: unknown): string[] {
    const found: string[] = [];
    const walk = (v: unknown): void => {
        if (typeof v === "string" && /^(https?|wss):\/\//i.test(v.trim())) found.push(v.trim());
        else if (Array.isArray(v)) v.forEach(walk);
        else if (v !== null && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(value);
    return found;
}

/** Every address of the profile's documents, from the files as they will be written. */
function draftAddresses(draft: ProfileDraft): string[] {
    return [...draft.files.values()].flatMap((file) =>
        addressesIn(materialize(file, () => undefined))
    );
}

/** Host names that never reach the same machine from a visitor's browser. */
const LOCAL_HOST = /(^|\.)(localhost|local|internal|home\.arpa)$/i;

/**
 * Whether a published map may name this address: `https:` or `wss:`, and a host every visitor
 * reaches — not `localhost`, a local name, nor an internal IP, which would each read the visitor's
 * own machine or network.
 */
function publishable(address: string): boolean {
    if (!/^(https|wss):/i.test(address)) return false;
    let host: string;
    try {
        host = new URL(address).hostname.replace(/^\[|\]$/g, "");
    } catch {
        // A tile template (`{s}.tiles…`) does not parse as a host; it names no literal IP.
        return true;
    }
    if (LOCAL_HOST.test(host)) return false;
    return isIP(host) === 0 || !isInternalAddress(host);
}
/**
 * The credit of every layer, or the layers without one. The empty layer a computed route is drawn
 * in is neither: it has no data to credit.
 */
function credits(draft: ProfileDraft): Map<string, Credit> | string[] {
    const out = new Map<string, Credit>();
    const missing: string[] = [];
    for (const id of layerIds(draft)) {
        if (isFilledAtRunTime(draft, id)) continue;
        const credit = creditOf(configOf(draft, id)["data"]);
        if (credit === null) missing.push(id);
        else out.set(id, credit);
    }
    return missing.length > 0 ? missing : out;
}

/** Whether a layer reads an address the sources guide does not know. */
function outsideGuide(draft: ProfileDraft, id: string): boolean {
    return addressesIn(configOf(draft, id)["data"]).some((url) => !knowsAddress(GUIDE, url));
}

/** Links or embeds each layer; returns the draft, the bytes added, and the README's layers. */
async function arrange(
    opened: OpenedProfile,
    byLayer: Map<string, Credit>,
    embed: ExportArgs["embed"],
    fetch: Fetcher,
    offline: boolean
): Promise<
    { draft: ProfileDraft; added: Map<string, Uint8Array>; layers: ReadmeLayer[] } | string
> {
    let draft = opened.draft;
    const added = new Map<string, Uint8Array>();
    const layers: ReadmeLayer[] = [];
    for (const [id, credit] of byLayer) {
        const label = String(configOf(draft, id)["label"] ?? id);
        let mode: ReadmeLayer["mode"] = isEmbedded(draft, id) ? "embedded" : "linked";
        let note: string | undefined;
        // Read before embedding: an embedded copy no longer names the address it came from.
        const outside = outsideGuide(draft, id);
        if (mode === "embedded" && !allowsEmbedding(credit.licence)) return id;
        if (mode === "linked" && embed === "auto") {
            const done = await tryEmbed(draft, id, credit.licence, fetch, offline);
            if (done.kind === "embedded") {
                draft = done.draft;
                added.set(done.asset.path, done.bytes);
                mode = "embedded";
            } else note = done.note;
        }
        layers.push({
            id,
            label,
            ...credit,
            mode,
            ...(note !== undefined ? { note } : {}),
            ...(outside ? { outsideGuide: true } : {}),
            ...(allowsEmbedding(credit.licence) ? {} : { unknownLicence: true }),
        });
    }
    return { draft, added, layers };
}

/**
 * Applies the offline option of the export, when asked.
 *
 * @param draft - The draft, data arranged.
 * @param layers - Each layer's mode.
 * @param offline - The option, or `undefined` when not asked.
 * @returns The draft, and the warnings of the preparation.
 */
function withOffline(
    draft: ProfileDraft,
    layers: readonly { readonly id: string; readonly mode: string }[],
    offline: ExportArgs["offline"]
): { readonly draft: ProfileDraft; readonly warnings: readonly string[] } {
    if (offline === undefined) return { draft, warnings: [] };
    const ids = (mode: string): string[] => layers.filter((l) => l.mode === mode).map((l) => l.id);
    const b = offline.bounds;
    const bounds = b === undefined ? null : ([b.west, b.south, b.east, b.north] as const);
    return prepareOffline(draft, ids("embedded"), ids("linked"), bounds);
}

/**
 * The refusal an address of the profile calls for — a key it carries, or a host a published map
 * cannot reach —, the addresses listed as data; `null` when every address may be published.
 */
function addressRefusal(draft: ProfileDraft): Outcome | null {
    const addresses = draftAddresses(draft);
    const keyed = addresses.filter(hasKeyParam);
    if (keyed.length > 0) {
        const { items, count } = listed(keyed, MAX_ADDRESSES_LISTED, safeUrl);
        return refuse(
            "key-in-address",
            "an address carries a key (see details.addresses, keys masked)",
            { addresses: items, addressCount: count }
        );
    }
    const unsafe = addresses.filter((a) => !publishable(a));
    if (unsafe.length > 0) {
        const { items, count } = listed(unsafe, MAX_ADDRESSES_LISTED, safeUrl);
        return refuse(
            "unsafe-address",
            "a published map cannot read some addresses (see details.addresses): use an https address every visitor reaches",
            { addresses: items, addressCount: count }
        );
    }
    return null;
}

/**
 * Exports a profile under `_export/<id>/`.
 *
 * @param root - The launch root.
 * @param args - The arguments, as the schema checked them.
 * @param fetch - The guarded fetcher, for the layers copied in.
 * @returns The folder written, each layer's mode, and the warnings; a refusal, and then nothing is
 *   written.
 */
export async function exportProfile(
    root: string,
    args: ExportArgs,
    fetch: Fetcher
): Promise<Outcome> {
    try {
        const opened = await openProfile(root, args.profile);
        const byLayer = credits(opened.draft);
        // Identifiers and addresses below are the disk's: in `details`, never in the sentence.
        if (Array.isArray(byLayer)) {
            const { items, count } = listed(byLayer, MAX_ITEMS, safeText);
            return refuse(
                "missing-credit",
                "some layers have no licence or attribution (see details.layers); add_layer writes them",
                { layers: items, layerCount: count }
            );
        }
        const refusedAddress = addressRefusal(opened.draft);
        if (refusedAddress !== null) return refusedAddress;
        const arranged = await arrange(
            opened,
            byLayer,
            args.embed,
            fetch,
            args.offline !== undefined
        );
        if (typeof arranged === "string") {
            return refuse(
                "licence-forbids-embedding",
                "the licence of an embedded layer does not allow copying its data (see details.layer); link it instead",
                { layer: safeText(arranged) }
            );
        }
        const offline = withOffline(arranged.draft, arranged.layers, args.offline);
        const draft = offline.draft;
        const compiled = await compileProfile(draft, await compileDeps());
        if (compiled.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the profile is invalid; nothing was exported",
                validationJson(compiled.validation)
            );
        }
        const profile = compiled.profile;
        const files = compiledFiles(profile, arranged.added, opened.bytes);
        const plugins = requiredPlugins(profile.sources, await pluginModuleIds());
        const label = String((profile.sources.get("profile.json") ?? {})["label"] ?? args.profile);
        files.set(
            "README.md",
            new TextEncoder().encode(
                exportReadme({
                    id: args.profile,
                    label,
                    bundleFile: profile.bundleFile,
                    plugins,
                    layers: arranged.layers,
                    offline: args.offline !== undefined,
                })
            )
        );
        await replaceFolder(root, [EXPORT_DIR], args.profile, files);
        return ok({
            folder: `${EXPORT_DIR}/${args.profile}`,
            bundleFile: profile.bundleFile,
            layers: arranged.layers.map((l) => ({
                id: safeText(l.id),
                mode: l.mode,
                // A note can quote a refused read, which names an address.
                ...(l.note !== undefined ? { note: boundedText(l.note, MAX_URL) } : {}),
            })),
            plugins,
            warnings: [
                ...validationJson(profile.validation).warnings,
                // The licence is the disk's text: a field of its own, never in the sentence.
                ...arranged.layers
                    .filter((l) => l.unknownLicence === true)
                    .map((l) => ({
                        code: "licence.unknown",
                        layer: safeText(l.id),
                        licence: safeText(l.licence),
                        note: "not a licence this server knows as open — the layer stays linked; check its terms before publishing",
                    })),
                ...offline.warnings,
            ],
        });
    } catch (err) {
        // The message can name a file of the profile folder, which anyone may have named.
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `export_profile` tool: the profile ready to deposit, credited, linked or embedded per layer. */
export const exportProfileTool = defineTool({
    name: "export_profile",
    title: "Export a profile",
    description:
        "Writes a profile ready to deposit under the server's _export/<id>/ folder: its files, its compiled bundle, and a README that credits every layer and says how to deposit it. Refused when a layer lacks licence or attribution, when an embedded layer's licence forbids copying, when an address carries a key or is not a public https address (http, localhost, an internal IP), or when the profile is invalid. embed=auto copies small linked GeoJSON layers in when their licence allows it; offline prepares the embedded layers for offline reading, and copies a GeoJSON service's answer in as a snapshot. Never publishes anything.",
    input: inputSchema,
    readOnly: false,
    openWorld: true,
    // Keyed by the profile: the export reads it, and is the only writer of `_export/<id>`.
    run: (args, ctx) =>
        serialized(ctx.root, args.profile, () => exportProfile(ctx.root, args, ctx.fetch)),
});
