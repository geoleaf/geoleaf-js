/*!
 * @geoleaf/mcp — set_map
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The map as a whole: its title, and the button that downloads it as a PDF or an image. A new
 * profile has the button; this tool names the map, takes the button away, or adds it to a profile
 * made before. The title is the profile's `label` and the title printed on the page.
 *
 * The export module is written by its fixed name, never from a name the client gives.
 */

import { z } from "zod";

import {
    PROFILE_FILE,
    type Command,
    addModule,
    moduleFilePath,
    removeModule,
    setValue,
} from "@geoleaf/profile-kit";

import { RootError, rootRefusal } from "../profile-root.js";
import { shownTextSchema } from "../profile/attribute-fields.js";
import { EXPORT_MODULE, openProfile } from "../profile/open-profile.js";
import { removedNote, saveProfile } from "../profile/save-profile.js";
import { serialized } from "../profile/write-queue.js";
import { followReload } from "../preview/follow-reload.js";
import { defineTool, ok, refuse, type Outcome, type ToolContext } from "../tool.js";
import { pluginModuleIds, requiredPlugins } from "./boot-checks.js";
import { profileIdSchema } from "./validate-profile.js";

const inputSchema = z.object({
    profile: profileIdSchema,
    title: shownTextSchema(120)
        .optional()
        .describe("The map's title, in the map's language: printed on its PDF and image."),
    exportButton: z
        .boolean()
        .optional()
        .describe(
            "Whether the map shows the button that downloads it as a PDF or an image. A new map has it."
        ),
});

type MapArgs = z.infer<typeof inputSchema>;

/** The commands that make the map what the arguments ask. */
function mapCommands(args: MapArgs): Command[] {
    const module = moduleFilePath(EXPORT_MODULE);
    return [
        ...(args.title !== undefined ? [setValue(PROFILE_FILE, "/label", args.title)] : []),
        ...(args.exportButton === false ? [removeModule(EXPORT_MODULE)] : []),
        ...(args.exportButton === true
            ? [addModule(EXPORT_MODULE), setValue(module, "/showButton", true)]
            : []),
        // Without the module the kit changes nothing: a title never brings the button back.
        ...(args.title !== undefined ? [setValue(module, "/title", args.title)] : []),
    ];
}

/**
 * Names the map, and adds or takes away its export button.
 *
 * @param ctx - The tool context: the root and the preview.
 * @param args - The arguments, as the schema checked them.
 * @returns What the map now is; a refusal when nothing is asked or the profile cannot be read,
 *   and then nothing is written.
 */
async function setMap(ctx: ToolContext, args: MapArgs): Promise<Outcome> {
    if (args.title === undefined && args.exportButton === undefined) {
        return refuse("nothing-asked", "give a title, exportButton, or both");
    }
    try {
        const opened = await openProfile(ctx.root, args.profile);
        const draft = mapCommands(args).reduce((d, c) => c.apply(d), opened.draft);
        const saved = await saveProfile(ctx.root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "the change would make the profile invalid; nothing was written",
                saved.validation
            );
        }
        const hasExportButton = draft.files.has(moduleFilePath(EXPORT_MODULE));
        // The button is a plugin: the preview loads it, or stops loading it, at its next boot.
        const needs = requiredPlugins(saved.compiled.sources, await pluginModuleIds());
        const preview = followReload(
            ctx,
            saved.compiled,
            "call show_profile: the title and the button are read at boot",
            needs
        );
        return ok({
            profile: args.profile,
            ...(args.title !== undefined ? { title: args.title } : {}),
            exportButton: hasExportButton,
            ...(hasExportButton
                ? {
                      export: "the button downloads the map as a PDF or a JPG image, with its scale, its north arrow and its title; the PDF is an image, readable by no screen reader — the list of features and their cards stay the accessible way",
                  }
                : {}),
            ...removedNote(saved),
            warnings: saved.warnings,
            ...(preview !== undefined ? { preview } : {}),
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `set_map` tool: the map's title and its export button. */
export const setMapTool = defineTool({
    name: "set_map",
    title: "Name the map and set its export button",
    description:
        "Sets the map's title (printed on its PDF and image) and whether it shows the button that downloads it as a PDF or a JPG image. A new map has the button: give exportButton false to take it away, true to add it to a map made before. Validated before anything is written.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => setMap(ctx, args)),
});
