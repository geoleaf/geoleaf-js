/*!
 * @geoleaf/mcp — remove_layer
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * Removes a layer from a profile: its folder (configuration, styles, embedded data, join table), its
 * entries in the registry and the themes. A wrong layer is removed, then added again under the
 * same name.
 *
 * Nothing of `_prepared/` is touched: a prepared file is named by a profile's data file only, and
 * another layer or profile may have copied the same one — a hostile profile could otherwise have a
 * file others use removed. The answer says the prepared files stay where they are.
 */

import { z } from "zod";

import { layerConfigPath, removeLayer } from "@geoleaf/profile-kit";

import { RootError, rootRefusal } from "../profile-root.js";
import { openProfile } from "../profile/open-profile.js";
import { saveProfile } from "../profile/save-profile.js";
import { identifierSchema, profileIdSchema } from "./validate-profile.js";
import { defineTool, ok, refuse, type Outcome } from "../tool.js";
import { serialized } from "../profile/write-queue.js";

const inputSchema = z.object({
    profile: profileIdSchema,
    layer: identifierSchema.describe("The layer to remove."),
});

/** What the answer says of `_prepared/`, every time. */
const PREPARED_NOTE = "The files of _prepared/ are left in place.";

/**
 * Removes a layer from a profile.
 *
 * @param root - The launch root.
 * @param args - The arguments, as the schema checked them.
 * @returns The files removed from the profile; a refusal naming its cause, and then nothing is
 *   removed.
 */
async function removeLayerFrom(root: string, args: z.infer<typeof inputSchema>): Promise<Outcome> {
    try {
        const opened = await openProfile(root, args.profile);
        if (!opened.draft.files.has(layerConfigPath(args.layer)))
            return refuse("no-layer", `no layer "${args.layer}"`);
        const draft = removeLayer(args.layer).apply(opened.draft);
        const saved = await saveProfile(root, opened, draft);
        if (saved.kind === "blocked") {
            return refuse(
                "invalid-profile",
                "without this layer the profile would be invalid; nothing was removed",
                saved.validation
            );
        }
        return ok({
            profile: args.profile,
            layer: args.layer,
            removed: saved.removed,
            prepared: PREPARED_NOTE,
            warnings: saved.warnings,
        });
    } catch (err) {
        if (err instanceof RootError) return rootRefusal(err);
        throw err;
    }
}

/** The `remove_layer` tool: a layer out of a profile. */
export const removeLayerTool = defineTool({
    name: "remove_layer",
    title: "Remove a layer",
    description:
        "Removes a layer from a profile: its configuration, styles, embedded data and join, its entries in the layer list and the themes. The files of _prepared/ are left in place. Use it to drop a wrong layer, then add_layer again under the same name. Validated before anything is removed.",
    quotesData: true,
    input: inputSchema,
    readOnly: false,
    destructive: true,
    openWorld: false,
    run: (args, ctx) => serialized(ctx.root, args.profile, () => removeLayerFrom(ctx.root, args)),
});
