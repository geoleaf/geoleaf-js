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
 * - an embedded layer's licence is not on the list of open licences and the user did not confirm
 *   that its data may be copied (`licenceConfirmed`);
 * - an address carries a key parameter — it would be published with the map;
 * - an address is `http:`, or names `localhost`, a local name, a name without a domain, an internal
 *   IP or a placeholder in its host other than a leading `{s}.` — each visitor's
 *   browser would read its own machine or network, or be refused by the page;
 * - the profile is invalid.
 *
 * With `site: true` the folder is a whole site: an entry page, the map's code copied from the
 * packages installed next to this server, and the profile under `profiles/<id>/`. Every refusal
 * above applies to it, by construction: the site is assembled from the files the export was about
 * to write, after the last of them. It is refused too when a plugin the profile needs is not
 * installed, or when the installed code lacks a file one of its modules imports.
 *
 * With `embed: "auto"`, a linked GeoJSON layer is copied in when its licence allows it and its file
 * is small enough; with `offline`, the embedded layers are declared for offline reading.
 * Publishing stays the author's gesture: the server never sends the folder anywhere.
 */

import { z } from "zod";

import {
    type CompiledProfile,
    type ProfileDraft,
    carriesKey,
    hasUserInfo,
    isSafeProfilePath,
    layerIds,
    materialize,
} from "@geoleaf/profile-kit";

import { isEmbedded, tryEmbed } from "../export/embed.js";
import { allowsEmbedding, creditOf, type Credit } from "../export/licences.js";
import { prepareOffline } from "../export/offline.js";
import { writeExport } from "../export/export-folder.js";
import { exportReadme, type ReadmeLayer, type SiteFacts } from "../export/export-readme.js";
import { GUIDE, knowsAddress } from "../guide/sources-guide.js";
import { publishable } from "../net/ip-ranges.js";
import { shownAddress } from "../net/fetch-contract.js";
import { addressesIn } from "../net/published-address.js";
import type { ServedPackages } from "../preview/assets.js";
import { declaredHosts, metaPolicy } from "../preview/page-policy.js";
import { styleHosts } from "../preview/style-hosts.js";
import { CREDIT_SUFFIX, photoHosts, photosOf, type LayerPhotos } from "../profile/photo-fields.js";
import { assembleSite, type CopiedPackage } from "../site/assemble.js";
import { withSiteAddresses } from "../site/page-address.js";
import { MAX_ITEMS, MAX_URL, boundedText, safeText, safeUrl } from "../net/sniff.js";
import { EXPORT_DIR, RootError, rootRefusal } from "../profile-root.js";
import { validationJson } from "../profile/findings.js";
import { compileChecked } from "../profile/compile.js";
import { layerConfig, openProfile, type OpenedProfile } from "../profile/open-profile.js";
import { isFilledAtRunTime } from "../profile/run-time-layer.js";
import { saidRestored } from "../profile/restored-note.js";
import { compiledFiles } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { defineTool, ok, refuse, type Fetcher, type Outcome, type ToolJson } from "../tool.js";
import { pluginModuleIds, requiredPlugins } from "./boot-checks.js";
import { boundsSchema } from "./set-view.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";

const inputSchema = z.object({
    profile: profileIdSchema,
    embed: z
        .enum(["auto", "none"])
        .default("auto")
        .describe(
            "auto: copy linked GeoJSON layers in when their licence allows it and they are ≤ 5 MB; with offline, a GeoJSON service's answer too."
        ),
    licenceConfirmed: z
        .array(identifierSchema)
        .max(200)
        .optional()
        .describe(
            "Layers whose licence is not on this server's list of open licences, and whose copy into the profile the user confirmed after reading the licence's name: ask the user, never decide for them."
        ),
    offline: z
        .object({
            bounds: boundsSchema
                .optional()
                .describe("The map's bounds, in degrees; the embedded data's extent when absent."),
        })
        .optional()
        .describe("Prepare the profile for offline reading."),
    site: z
        .boolean()
        .optional()
        .describe(
            "true: write a whole site — an entry page, the map's code and the profile — that opens the map once deposited on any static host, in place of the profile alone."
        ),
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

/** Every address of the profile's documents, from the files as they will be written. */
function draftAddresses(draft: ProfileDraft): string[] {
    return [...draft.files.values()].flatMap((file) =>
        addressesIn(materialize(file, () => undefined))
    );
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
    isOffline: boolean,
    confirmed: ReadonlySet<string>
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
        const isOutside = outsideGuide(draft, id);
        const isOpen = allowsEmbedding(credit.licence);
        const canCopy = isOpen || confirmed.has(id);
        if (mode === "embedded" && !canCopy) return id;
        if (mode === "linked" && embed === "auto") {
            const done = await tryEmbed(draft, id, canCopy, fetch, isOffline);
            if (done.kind === "embedded") {
                draft = done.draft;
                added.set(done.asset.path, done.bytes);
                mode = "embedded";
            }
            note = done.note;
        }
        layers.push({
            id,
            label,
            ...credit,
            mode,
            ...(note !== undefined ? { note } : {}),
            ...(isOutside ? { outsideGuide: true } : {}),
            ...(isOpen ? {} : { unknownLicence: true }),
            ...(!isOpen && mode === "embedded" ? { confirmedLicence: true } : {}),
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

/** {@link withOffline}, and what a site changes: its page names the images, and does not reopen. */
function prepared(
    draft: ProfileDraft,
    layers: readonly { readonly id: string; readonly mode: string }[],
    { offline, site: isSite }: Pick<ExportArgs, "offline" | "site">
): { readonly draft: ProfileDraft; readonly warnings: readonly string[] } {
    const done = withOffline(draft, layers, offline);
    if (!isSite) return done;
    const warnings = offline === undefined ? [] : [SITE_OFFLINE_WARNING];
    return { draft: withSiteAddresses(done.draft), warnings: [...done.warnings, ...warnings] };
}

/**
 * The refusal an address of the profile calls for — a user name or a password, a key it carries,
 * or a host a published map cannot reach —, the addresses listed as data; `null` when every address may be published.
 */
function addressRefusal(draft: ProfileDraft): Outcome | null {
    const addresses = draftAddresses(draft);
    const signed = addresses.filter(hasUserInfo);
    if (signed.length > 0) {
        const { items, count } = listed(signed, MAX_ADDRESSES_LISTED, shownAddress);
        return refuse(
            "credentials-in-address",
            "an address carries a user name or a password, which the map would publish (see details.addresses, credentials left out): remove them from the profile",
            { addresses: items, addressCount: count }
        );
    }
    const keyed = addresses.filter(carriesKey);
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

/** The refusal of an embedded layer whose licence is not on the list and was not confirmed. */
function licenceRefusal(layer: string, byLayer: ReadonlyMap<string, Credit>): Outcome {
    return refuse(
        "licence-forbids-embedding",
        "the licence of an embedded layer is not on the list of open licences (see details.layer and details.licence, the profile's text): ask the user whether its terms allow copying the data, then name the layer in licenceConfirmed — or link it instead",
        { layer: safeText(layer), licence: safeText(byLayer.get(layer)?.licence ?? "") }
    );
}

/** A warning per layer whose cards show photos without the credit their licence asks for. */
function photoWarnings(layers: readonly LayerPhotos[]): ToolJson[] {
    return layers.flatMap(({ layer, photos }): ToolJson[] => {
        const count = photos.filter(({ credit }) => credit === "").length;
        if (count === 0) return [];
        return [
            {
                code: "photo.no-credit",
                layer: safeText(layer),
                count,
                note: `photos of this layer have no credit: put it in a property named like the photo's with ${CREDIT_SUFFIX} after it and show it with set_fields, or in the credit of each photo of a gallery`,
            },
        ];
    });
}

/** A warning per layer whose licence is not on the list: the disk's text, under its own key. */
function licenceWarnings(layers: readonly ReadmeLayer[]): ToolJson[] {
    return layers
        .filter((l) => l.unknownLicence === true)
        .map((l) => ({
            code: "licence.unknown",
            layer: safeText(l.id),
            licence: safeText(l.licence),
            note:
                l.confirmedLicence === true
                    ? "not a licence this server knows as open — copied on the user's confirmation, written in the README"
                    : "not a licence this server knows as open — the layer stays linked; check its terms before publishing, or ask the user and name it in licenceConfirmed",
        }));
}

/** The text a profile document holds under some keys, when it is one. */
function textAt(document: unknown, ...keys: string[]): unknown {
    let value = document;
    for (const key of keys) {
        if (value === null || typeof value !== "object") return undefined;
        value = (value as Record<string, unknown>)[key];
    }
    return value;
}

/** What an offline preparation does not give a site, which holds no service worker. */
const SITE_OFFLINE_WARNING =
    "this site has no service worker: the layers can be downloaded, but the page does not reopen without the network; for the field, put the profile in GeoLeaf's application instead";

/** The plugins that edit a profile, which no site publishes. */
const EDITING_PLUGINS: ReadonlySet<string> = new Set(["studio"]);

/** A site made of an export's files, and the packages it copies. */
interface SiteOut {
    readonly files: Map<string, Uint8Array>;
    readonly packages: readonly CopiedPackage[];
    /** What the folder weighs, its README aside. */
    readonly bytes: number;
    /** The plugins the profile configures and the site does not load. */
    readonly leftOut: readonly string[];
}

/**
 * The site of an export: its profile's files under `profiles/<id>/`, the map's code and the entry
 * page around them. The page reaches the hosts the profile names, like the preview's; it loads
 * the profile's plugins, the editor aside — it writes profiles, and a published map does not
 * carry it.
 */
async function siteOf(
    facts: {
        readonly id: string;
        readonly label: string;
        readonly plugins: readonly string[];
        readonly photos: readonly LayerPhotos[];
    },
    profile: CompiledProfile,
    files: ReadonlyMap<string, Uint8Array>,
    fetch: Fetcher,
    packages: ServedPackages
): Promise<SiteOut | Outcome> {
    const bundle: unknown = JSON.parse(profile.bundleText);
    const hosts = [
        ...declaredHosts(profile.sources.get("profile.json") ?? {}, bundle),
        ...(await styleHosts(bundle, fetch)),
    ];
    const site = await assembleSite(
        packages,
        {
            profile: facts.id,
            title: facts.label,
            language: textAt(profile.sources.get("config/core/ui.json"), "ui", "language"),
            plugins: facts.plugins.filter((id) => !EDITING_PLUGINS.has(id)),
            policy: metaPolicy(hosts, photoHosts(facts.photos)),
        },
        files
    );
    if ("files" in site) {
        return { ...site, leftOut: facts.plugins.filter((id) => EDITING_PLUGINS.has(id)) };
    }
    // Names of this server's own packages and files; a plugin's name is a layer's text, cleaned
    // and cut where the profile was read, and handed back as data.
    return site.kind === "plugin-missing"
        ? refuse(
              "plugin-missing",
              "the profile needs plugins that are not installed next to this server (see details.missing): the site would not draw it; export without site, or install them",
              { missing: [...site.items] }
          )
        : refuse(
              "site-incomplete",
              "the map's code installed next to this server lacks a file one of its modules asks for, or the licence of a package (see details.missing): the site would not start, or could not be passed on; reinstall the server, then export again",
              { missing: site.items.slice(0, MAX_ITEMS), missingCount: site.items.length }
          );
}

/** What the answer says of a site: its page, its profile and the packages copied; nothing without one. */
function siteJson(id: string, site: SiteFacts | null): { readonly [key: string]: ToolJson } {
    if (site === null) return {};
    return {
        site: {
            page: `${EXPORT_DIR}/${id}/index.html`,
            profile: `${EXPORT_DIR}/${id}/profiles/${id}`,
            // The folder's weight, its README aside: what a visitor's browser may have to load.
            bytes: site.bytes,
            files: site.files,
            // Plugins the profile configures and a published map does not load.
            ...(site.leftOut.length > 0 ? { leftOut: [...site.leftOut] } : {}),
            // Read from the manifests of this server's own packages.
            packages: site.packages.map((p) => ({
                name: safeText(p.name),
                version: safeText(p.version),
            })),
            next: "Tell the user the folder's weight, that SERVER.md in it says what the host must do (.mjs files served as JavaScript), and that the page does not open from the disk (file://): the folder is to deposit on a web server.",
        },
    };
}

/** Each layer's mode, for the answer. */
function layersJson(layers: readonly ReadmeLayer[]): ToolJson[] {
    return layers.map((l) => ({
        id: safeText(l.id),
        mode: l.mode,
        // A note can quote a refused read, which names an address.
        ...(l.note !== undefined ? { note: boundedText(l.note, MAX_URL) } : {}),
    }));
}

/**
 * Exports a profile under `_export/<id>/`.
 *
 * @param root - The launch root.
 * @param args - The arguments, as the schema checked them.
 * @param fetch - The guarded fetcher, for the layers copied in.
 * @param packages - The packages installed next to the server, for `site`: resolved when asked.
 * @returns The folder written, each layer's mode, the warnings, and `restored` when a stopped export
 *   had set the folder aside; a refusal, and then nothing is written.
 * @throws {Error} When `site` is asked and `packages` is not given, or the packages do not resolve.
 */
export async function exportProfile(
    root: string,
    args: ExportArgs,
    fetch: Fetcher,
    packages?: () => ServedPackages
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
            args.offline !== undefined,
            new Set(args.licenceConfirmed ?? [])
        );
        if (typeof arranged === "string") return licenceRefusal(arranged, byLayer);
        const offline = prepared(arranged.draft, arranged.layers, args);
        const draft = offline.draft;
        const compiled = await compileChecked(draft);
        if (compiled.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the profile is invalid; nothing was exported",
                validationJson(compiled.validation)
            );
        }
        const profile = compiled.profile;
        let files = compiledFiles(profile, arranged.added, opened.bytes);
        const plugins = requiredPlugins(profile.sources, await pluginModuleIds());
        const label = String((profile.sources.get("profile.json") ?? {})["label"] ?? args.profile);
        const photos = photosOf(draft, new Map([...opened.bytes, ...arranged.added]));
        const facts = { id: args.profile, label, plugins, photos };
        let copied: SiteFacts | null = null;
        if (args.site === true) {
            if (packages === undefined) throw new Error("A site needs the installed packages");
            const site = await siteOf(facts, profile, files, fetch, packages());
            if ("ok" in site) return site;
            files = site.files;
            copied = { ...site, files: site.files.size };
        }
        files.set(
            "README.md",
            new TextEncoder().encode(
                exportReadme({
                    ...facts,
                    bundleFile: profile.bundleFile,
                    layers: arranged.layers,
                    offline: args.offline !== undefined,
                    ...(copied !== null ? { site: copied } : {}),
                })
            )
        );
        if (![...files.keys()].every(isSafeProfilePath)) {
            throw new Error("An export file has an unsafe path");
        }
        const written = await writeExport(root, args.profile, files);
        if ("ok" in written) return written;
        const done = ok({
            folder: `${EXPORT_DIR}/${args.profile}`,
            bundleFile: profile.bundleFile,
            ...siteJson(args.profile, copied),
            ...(written.removed.length > 0 ? { removed: written.removed } : {}),
            // Names on disk: data, never a sentence.
            ...(written.keptCount > 0
                ? {
                      kept: written.kept,
                      keptCount: written.keptCount,
                      keptNote:
                          "files this server did not write, left in place in the export folder",
                  }
                : {}),
            layers: layersJson(arranged.layers),
            plugins,
            warnings: [
                ...validationJson(profile.validation).warnings,
                ...licenceWarnings(arranged.layers),
                ...photoWarnings(photos),
                ...offline.warnings,
            ],
        });
        return written.restored === null
            ? done
            : saidRestored(done, `${EXPORT_DIR}/${args.profile}`, written.restored);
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
        "Writes a profile ready to deposit under the server's _export/<id>/ folder: its files, its compiled bundle, and a README that credits every layer and says how to deposit it. Refused when a layer lacks licence or attribution, when an embedded layer's licence is not on the list of open licences (ask the user, then licenceConfirmed), when an address carries a key, a user name or a password, or is not a public https address (http, localhost, an internal IP), or when the profile is invalid. embed=auto copies small linked GeoJSON layers in when their licence is on that list or confirmed; offline prepares the embedded layers for offline reading, and copies a GeoJSON service's answer in as a snapshot. site=true writes a whole site instead — an entry page, the map's code and the profile — that opens the map once the folder is deposited on any static host; the same refusals apply. Never publishes anything.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    destructive: true,
    openWorld: true,
    // Keyed by the profile: the export reads it, and is the only writer of `_export/<id>`.
    run: (args, ctx) =>
        serialized(ctx.root, args.profile, () =>
            exportProfile(ctx.root, args, ctx.fetch, () => ctx.preview.packages())
        ),
});
