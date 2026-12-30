/*!
 * @geoleaf/mcp — set_menu
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The menu of the map: its tabs, the functions each holds, the bottom pane and the settings. A
 * profile without a menu file shows a default menu; this tool writes the file whole, or takes it
 * away.
 *
 * The map drops in silence what it does not know: a menu naming a function that does not exist, or
 * the same one twice, is refused here instead, and a function whose plugin the profile does not use
 * is named in the answer.
 */

import { z } from "zod";

import {
    type JsonObject,
    type JsonValue,
    MENU_FILE,
    type MenuFunction,
    type ProfileDraft,
    addModule,
    loadDescriptor,
    LAYERS_DIR,
    isJsonObject,
    loadMenuFunctions,
    materialize,
    moduleFilePath,
    moduleIds,
    setMenu,
    setValue,
} from "@geoleaf/profile-kit";

import { RootError, rootRefusal } from "../profile-root.js";
import { shownTextSchema } from "../profile/attribute-fields.js";
import { openProfile } from "../profile/open-profile.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { followReload } from "../preview/follow-reload.js";
import { defineTool, ok, refuse, type Outcome, type ToolContext } from "../tool.js";
import { pluginModuleIds, requiredPlugins } from "./boot-checks.js";
import { profileIdSchema } from "./validate-profile.js";

const PLUGIN_SCOPE = "@geoleaf-plugins/";

const functionId = z
    .string()
    .max(64)
    .regex(/^[a-z0-9-]+\.[a-z0-9-]+$/);

const itemSchema = z.union([
    functionId,
    z.object({
        function: functionId,
        name: shownTextSchema(60).describe("Its name on this map, in the map's language."),
    }),
    z.literal("line"),
]);

const items = (what: string) => z.array(itemSchema).max(40).describe(what);

const inputSchema = z.object({
    profile: profileIdSchema,
    tabs: z
        .array(
            z.object({
                name: shownTextSchema(40).describe("The name of the tab, in the map's language."),
                icon: z
                    .string()
                    .regex(/^[a-z]{1,20}$/)
                    .optional()
                    .describe("A name of the list describe_params gives (file menu, tabs[].icon)."),
                items: items("Its functions, in order; line draws a line between two groups."),
            })
        )
        .min(1)
        .max(12)
        .optional()
        .describe("The tabs, in order. Without them the map goes back to its default menu."),
    start: shownTextSchema(40)
        .optional()
        .describe("The name of the tab open at start-up; the first one by default."),
    main: items(
        "The functions beside the tabs, one press away: one or two at most. The default ones that no tab holds when absent."
    ).optional(),
    bottom: items("The functions of the bottom pane; the default ones when absent.").optional(),
    settings: items("Those of the settings; the default ones when absent.").optional(),
    addPlugins: z
        .boolean()
        .optional()
        .describe(
            "true adds to the profile the plugins the menu needs and the profile does not use yet (measure, table…), and switches on the options it names (the language, the dark theme…)."
        ),
});

type MenuArgs = z.infer<typeof inputSchema>;
type Item = z.infer<typeof itemSchema>;

const idOf = (item: Item): string | null =>
    item === "line" ? null : typeof item === "string" ? item : item.function;

function itemJson(item: Item): JsonValue {
    if (item === "line") return { separator: true };
    if (typeof item === "string") return { function: item };
    return { function: item.function, label: item.name };
}

/** The functions of an area as the default menu has them. */
const defaults = (functions: readonly MenuFunction[], zone: string): string[] =>
    functions.filter((fn) => fn.zone === zone).map((fn) => fn.id);

/** An identifier for each tab, from its name: letters without accents, digits and hyphens. */
function tabIds(names: readonly string[]): string[] {
    const taken = new Set<string>();
    return names.map((name, i) => {
        const plain = name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
        const slug = plain.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
        const id = slug === "" || taken.has(slug) ? `tab-${i + 1}` : slug;
        taken.add(id);
        return id;
    });
}

/** A function nobody knows, or one placed twice, in one area. */
function listFault(items: readonly Item[], known: ReadonlySet<string>): Outcome | null {
    const ids = items.map(idOf).filter((id) => id !== null);
    const unknown = ids.find((id) => !known.has(id));
    if (unknown !== undefined) {
        return refuse("unknown-function", `no function "${unknown}"`, [...known]);
    }
    const twice = ids.find((id, i) => ids.indexOf(id) !== i);
    if (twice === undefined) return null;
    return refuse("function-twice", `"${twice}" is placed twice: a function has one place`);
}

/** What the map would drop without a word, or `null`. */
function menuFault(args: MenuArgs, functions: readonly MenuFunction[]): Outcome | null {
    const tabs = args.tabs ?? [];
    const names = tabs.map((tab) => tab.name);
    if (args.start !== undefined && !names.includes(args.start)) {
        return refuse("no-start-tab", "start names none of the tabs", names);
    }
    const known = new Set(functions.map((fn) => fn.id));
    const ribbon = [...tabs.flatMap((tab) => tab.items), ...(args.main ?? [])];
    const lists = [ribbon, args.bottom ?? [], args.settings ?? []];
    return lists.map((list) => listFault(list, known)).find((fault) => fault !== null) ?? null;
}

/** The content of the menu file, the arguments being sound. */
function menuJson(args: MenuArgs, functions: readonly MenuFunction[]): JsonObject | null {
    if (!args.tabs) return null;
    const ids = tabIds(args.tabs.map((tab) => tab.name));
    const inTabs = new Set(args.tabs.flatMap((tab) => tab.items).map(idOf));
    const beside = defaults(functions, "main").filter((id) => !inTabs.has(id));
    const start = args.tabs.findIndex((tab) => tab.name === args.start);
    return {
        defaultTab: ids[Math.max(start, 0)] ?? "",
        tabs: args.tabs.map((tab, i) => ({
            id: ids[i] ?? "",
            label: tab.name,
            ...(tab.icon === undefined ? {} : { icon: tab.icon }),
            items: tab.items.map(itemJson),
        })),
        main: (args.main ?? beside).map(itemJson),
        bottom: (args.bottom ?? defaults(functions, "bottom")).map(itemJson),
        settings: (args.settings ?? defaults(functions, "settings")).map(itemJson),
    };
}

/** The functions the client asked for, those of the default lists left out. */
function askedFunctions(args: MenuArgs, functions: readonly MenuFunction[]): MenuFunction[] {
    const asked = [...(args.tabs ?? []).flatMap((tab) => tab.items), ...(args.main ?? [])];
    const rest = [...(args.bottom ?? []), ...(args.settings ?? [])];
    const ids = new Set([...asked, ...rest].map(idOf));
    return functions.filter((fn) => ids.has(fn.id));
}

/** An option that keeps its function off until the profile sets it to `true`. */
interface OffOption {
    readonly id: string;
    readonly module: string;
    readonly pointer: string;
}

/** The functions asked for that show only once an option is on, and whose option is not. */
function offOptions(draft: ProfileDraft, asked: readonly MenuFunction[]): OffOption[] {
    return asked.flatMap((fn) => {
        const [, module, path] = /^modules\.([a-z0-9-]+)\.([\w.]+) is true$/.exec(fn.shown) ?? [];
        if (module === undefined || path === undefined) return [];
        const keys = path.split(".");
        const file = draft.files.get(moduleFilePath(module));
        let value: JsonValue | undefined = file && materialize(file, () => undefined);
        for (const key of keys) value = isJsonObject(value) ? value[key] : undefined;
        return value === true ? [] : [{ id: fn.id, module, pointer: `/${keys.join("/")}` }];
    });
}

/** The functions the client asked for whose plugin the profile does not use, by plugin. */
function missingPlugins(
    draft: ProfileDraft,
    asked: readonly MenuFunction[]
): Map<string, string[]> {
    const used = new Set(moduleIds(draft));
    const missing = new Map<string, string[]>();
    for (const fn of asked) {
        if (!fn.package.startsWith(PLUGIN_SCOPE)) continue;
        const plugin = fn.package.slice(PLUGIN_SCOPE.length);
        if (!used.has(plugin)) missing.set(plugin, [...(missing.get(plugin) ?? []), fn.id]);
    }
    return missing;
}

/** Why the icon of a tab does not hold, or `null`. */
async function iconFault(args: MenuArgs): Promise<Outcome | null> {
    const { files } = await loadDescriptor();
    const icons = files[MENU_FILE]?.find((p) => p.key === "tabs[].icon")?.enum ?? [];
    const names = icons.map(String);
    const wrong = args.tabs?.find((tab) => tab.icon !== undefined && !names.includes(tab.icon));
    return wrong ? refuse("unknown-icon", `no icon "${wrong.icon}"`, names) : null;
}

/** What the client has to know: what was added and switched on, or what will not show. */
function shownNotes(
    isAdding: boolean,
    missing: ReadonlyMap<string, string[]>,
    off: readonly OffOption[]
): JsonObject {
    if (isAdding) {
        return {
            ...(missing.size > 0 && { pluginsAdded: [...missing.keys()] }),
            ...(off.length > 0 && { switchedOn: off.map(({ id }) => id) }),
        };
    }
    const hidden = [...new Set([...missing.values(), off.map(({ id }) => id)].flat())];
    if (hidden.length === 0) return {};
    return {
        hidden,
        note: "these functions do not show: the profile does not use their plugin, or leaves their option off. Call again with addPlugins true to add and switch on what they need",
    };
}

/** Said when the table is asked for and no layer declares one: it would open empty. */
function tableNote(draft: ProfileDraft, asked: readonly MenuFunction[]): JsonObject {
    if (!asked.some((fn) => fn.id === "table.panel")) return {};
    const hasTable = [...draft.files].some(([path, file]) => {
        if (!path.startsWith(`${LAYERS_DIR}/`)) return false;
        const { table } = materialize(file, () => undefined);
        return isJsonObject(table) && table["enabled"] === true;
    });
    return hasTable
        ? {}
        : {
              table: "no layer declares a table, so the table opens empty: call set_fields with columns on the layer to list",
          };
}

/**
 * Writes the menu of a map, or gives it its default one back.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns The menu written and the functions that will not show; a refusal naming its cause, and
 *   then nothing is written.
 */
async function writeMenu(ctx: ToolContext, args: MenuArgs): Promise<Outcome> {
    const functions = await loadMenuFunctions();
    const fault = menuFault(args, functions) ?? (await iconFault(args));
    if (fault) return fault;
    try {
        const opened = await openProfile(ctx.root, args.profile);
        const menu = menuJson(args, functions);
        const asked = askedFunctions(args, functions);
        const missing = missingPlugins(opened.draft, asked);
        const off = offOptions(opened.draft, asked);
        const isAdding = args.addPlugins === true;
        const additions = [
            ...[...missing.keys()].map(addModule),
            ...off.flatMap(({ module, pointer }) => [
                addModule(module),
                setValue(moduleFilePath(module), pointer, true),
            ]),
        ];
        const draft = [...(isAdding ? additions : []), setMenu(menu)].reduce(
            (d, command) => command.apply(d),
            opened.draft
        );
        const saved = await saveProfile(ctx.root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the menu would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const needs = requiredPlugins(saved.compiled.sources, await pluginModuleIds());
        const preview = followReload(
            ctx,
            saved.compiled,
            "call show_profile: the menu is read at boot",
            needs
        );
        return ok({
            profile: args.profile,
            menu: menu === null ? "default" : "written",
            ...shownNotes(isAdding, missing, off),
            ...tableNote(draft, asked),
            ...removedNote(saved),
            warnings: saved.warnings,
            ...(preview === undefined ? {} : { preview }),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_menu` tool: the tabs of the interface and the functions they hold. */
export const setMenuTool = defineTool({
    name: "set_menu",
    title: "Compose the menu",
    description:
        "Composes the menu of the map: its tabs, the functions each holds and their names, those beside the tabs, the bottom pane and the settings. A map has a default menu, enough for most: call this only when the user wants other tabs, fewer buttons or other names. describe_params with file menu lists the functions, their identifiers and when each shows. The menu places functions, it switches none on. Without tabs the map goes back to its default menu. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => writeMenu(ctx, args)),
});
