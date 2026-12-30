/*!
 * @geoleaf/mcp — describe_params
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The structure of a profile file without reading the repository: its keys, their types,
 * defaults, allowed values and help, from the descriptor the studio's forms are generated from.
 * In the trial without this server, reading schemas and examples cost a model 24 to 54 file reads
 * per request.
 *
 * Answers stay short: a file of many keys (a layer configuration has hundreds) is first answered
 * by its groups, and the model asks again for one group by its prefix.
 */

import { z } from "zod";

import { type Param, loadDescriptor, loadMenuFunctions } from "@geoleaf/profile-kit";

import { defineTool, ok, refuse, type Outcome, type ToolJson } from "../tool.js";

/** The short names a model passes for the profile files. */
const FILE_KEYS = [
    "profile",
    "features",
    "ui",
    "basemaps",
    "themes",
    "layers",
    "mapping",
    "menu",
    "layer",
    "style",
] as const;

/** A short file name. */
type FileKey = (typeof FILE_KEYS)[number];

/** The profile files, by their short name. */
const FILE_NAMES: Readonly<Record<FileKey, string>> = {
    profile: "profile.json",
    features: "config/core/features.json",
    ui: "config/core/ui.json",
    basemaps: "config/core/basemaps.json",
    themes: "config/core/themes.json",
    layers: "config/core/layers.json",
    mapping: "config/core/mapping.json",
    menu: "config/core/menu.json",
    layer: "layers/<id>/<id>_config.json",
    style: "layers/<id>/styles/<style>.json",
};

/** Above this many keys, the answer lists groups instead of keys. */
export const MAX_KEYS = 40;

/** Only keys the code reads are described; orphan, legacy or broken ones would mislead. */
const DESCRIBED_STATUSES = new Set(["used", "partial"]);

function paramJson(p: Param): ToolJson {
    return {
        key: p.key,
        type: p.type,
        ...(p.default !== undefined ? { default: p.default } : {}),
        ...(p.enum ? { enum: [...p.enum] } : {}),
        ...(p.choices ? { items: { enum: [...p.choices] } } : {}),
        ...(p.min !== undefined ? { min: p.min } : {}),
        ...(p.max !== undefined ? { max: p.max } : {}),
        ...(p.when
            ? { when: Object.fromEntries(Object.entries(p.when).map(([k, v]) => [k, [...v]])) }
            : {}),
        help: p.help,
    };
}

/**
 * A long list, folded: the keys alone under their group stay keys, the others become groups with
 * their counts, named by the key segments one level under the prefix.
 */
function folded(params: readonly Param[], prefix: string): { readonly [key: string]: ToolJson } {
    const depth = prefix === "" ? 1 : prefix.split(".").length + 1;
    const byGroup = new Map<string, Param[]>();
    for (const p of params) {
        const group = p.key.split(".").slice(0, depth).join(".");
        byGroup.set(group, [...(byGroup.get(group) ?? []), p]);
    }
    const single = [...byGroup.values()].filter((g) => g.length === 1).flat();
    const groups = [...byGroup]
        .filter(([, g]) => g.length > 1)
        .map(([group, g]) => ({ prefix: group, keys: g.length }));
    return {
        keys: single.map(paramJson),
        groups,
        note: "call again with one group's prefix for its keys",
    };
}

/**
 * Describes one file, or one group of its keys.
 *
 * @param params - The file's parameters.
 * @param prefix - Keep the keys equal to it or under it; `""` for all.
 * @returns The keys; beyond {@link MAX_KEYS}, the lone keys and the groups of the others.
 */
export function describe(
    params: readonly Param[],
    prefix: string
): { readonly [key: string]: ToolJson } {
    const kept = params.filter(
        (p) =>
            DESCRIBED_STATUSES.has(p.status) &&
            (prefix === "" || p.key === prefix || p.key.startsWith(`${prefix}.`))
    );
    if (kept.length > MAX_KEYS) return folded(kept, prefix);
    return { keys: kept.map(paramJson) };
}

/** The arguments: nothing, a file, or a module, with an optional key prefix. */
const inputSchema = z.object({
    file: z.enum(FILE_KEYS).optional(),
    module: z
        .string()
        .regex(/^[a-z][a-z0-9-]*$/)
        .max(64)
        .optional(),
    prefix: z
        .string()
        .regex(/^[A-Za-z0-9_.[\]]*$/)
        .max(128)
        .optional(),
});

async function run(args: z.infer<typeof inputSchema>): Promise<Outcome> {
    const descriptor = await loadDescriptor();
    const prefix = args.prefix ?? "";
    if (args.module !== undefined) {
        // An own key only: `constructor` names a member every object inherits.
        const module = Object.hasOwn(descriptor.modules, args.module)
            ? descriptor.modules[args.module]
            : undefined;
        if (!module)
            return refuse(
                "unknown-module",
                `no module "${args.module}"`,
                Object.keys(descriptor.modules)
            );
        return ok({
            file: `config/plugins/${args.module}.json`,
            origin: module.origin,
            ...describe(module.params, prefix),
        });
    }
    if (args.file !== undefined) {
        const path = FILE_NAMES[args.file];
        const described = describe(descriptor.files[path] ?? [], prefix);
        if (args.file !== "menu") return ok({ file: path, ...described });
        const functions = (await loadMenuFunctions()).map(({ id, name, kind, zone, shown }) => ({
            id,
            name,
            kind,
            place: zone,
            shown,
        }));
        return ok({ file: path, ...described, functions });
    }
    return ok({ files: { ...FILE_NAMES }, modules: Object.keys(descriptor.modules) });
}

/** The `describe_params` tool: the files and modules of a profile, then the parameters of one. */
export const describeParamsTool = defineTool({
    name: "describe_params",
    title: "Describe a profile file",
    description:
        "The keys a GeoLeaf profile file accepts: type, default, allowed values, help. Without arguments: the list of files and modules. With `file` (profile, ui, basemaps, themes, layers, menu, layer, style…) or `module` (a module id): its keys — for menu, also the functions a menu can place — or, for a long file, its groups; then call again with `prefix` set to one group.",
    input: inputSchema,
    readOnly: true,
    openWorld: false,
    run: (args) => run(args),
});
