/*!
 * @geoleaf/mcp — label block
 * © 2026 Mattieu Pottier — MIT License
 * https://geoleaf.dev
 */

/**
 * The labels of a layer: the `label` block of its style file, which the map draws as text from
 * one property. The name is BARE here — the map reads it with `["get", name]`, under the
 * feature's properties — unlike a card's field, written `properties.<name>`.
 *
 * Text drawn on a map has no fixed background: a halo is what keeps it readable on any basemap,
 * so it is on by default, and a text/halo pair under 4.5:1 (WCAG 1.4.3) is warned about.
 */

import { z } from "zod";

import {
    type Command,
    type JsonValue,
    isJsonObject,
    setValue,
    switchOff,
} from "@geoleaf/profile-kit";

import type { ToolJson } from "../tool.js";
import { fieldNameSchema } from "./attribute-fields.js";

const hex = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);

/** The text colour and halo the map gets when the client names none: about 17:1. */
const DEFAULT_COLOR = "#1a1a1a";
const DEFAULT_HALO = "#ffffff";
const HALO_PX = 2;

/** WCAG 1.4.3, for text of normal size. */
const MIN_CONTRAST = 4.5;

/** The `label` argument of `set_style`: a block, or `false` to turn the labels off. */
export const labelSchema = z
    .union([
        z.literal(false),
        z.strictObject({
            field: fieldNameSchema.describe(
                "The property whose value is written on the map, a bare name as the data holds it."
            ),
            visible: z
                .boolean()
                .default(true)
                .describe("Whether the labels show when the map opens; true by default."),
            color: hex.optional().describe("The text colour; near black by default."),
            halo: z
                .union([hex, z.literal(false)])
                .optional()
                .describe(
                    "The halo around the text, white by default: it keeps the text readable on any basemap. false for none."
                ),
            size: z.number().min(8).max(24).optional().describe("The text size, in points."),
            placement: z
                .enum([
                    "center",
                    "top",
                    "bottom",
                    "left",
                    "right",
                    "top-left",
                    "top-right",
                    "bottom-left",
                    "bottom-right",
                ])
                .optional()
                .describe("Where the text stands from the feature; centered by default."),
        }),
    ])
    .describe(
        "Text written on the map from one property of each feature. false turns the labels off; absent, they are left as they are."
    );

/** A label as a tool receives it: `false`, or the block to write. */
export type LabelArg = z.infer<typeof labelSchema>;

/** The relative luminance of a colour, WCAG 2. */
function luminance(color: string): number {
    const digits = color.slice(1);
    const full = digits.length === 3 ? [...digits].map((d) => d + d).join("") : digits;
    const [r, g, b] = [0, 2, 4].map((i) => {
        const c = parseInt(full.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

/**
 * The contrast ratio of two colours, WCAG 2.
 *
 * @param a - A colour, `#rgb` or `#rrggbb`.
 * @param b - Another.
 * @returns The ratio, from 1 to 21.
 */
function contrastRatio(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

/**
 * The commands that write, or turn off, the labels of a style file.
 *
 * @param path - The style file.
 * @param current - Its `label` value now: only a block is turned off — a string there is the
 *   style's name, which a profile written by hand may hold.
 * @param label - The argument.
 * @returns The commands.
 */
export function labelCommands(
    path: string,
    current: JsonValue | undefined,
    label: LabelArg
): Command[] {
    if (label === false) return isJsonObject(current) ? [switchOff(path, "/label")] : [];
    const halo = label.halo ?? DEFAULT_HALO;
    return [
        setValue(path, "/label", {
            enabled: true,
            field: label.field,
            visibleByDefault: label.visible,
            color: label.color ?? DEFAULT_COLOR,
            buffer:
                halo === false
                    ? { enabled: false }
                    : { enabled: true, color: halo, sizePx: HALO_PX },
            ...(label.size !== undefined ? { font: { sizePt: label.size } } : {}),
            ...(label.placement !== undefined ? { offset: { placement: label.placement } } : {}),
        }),
    ];
}

/**
 * What makes the labels hard to read: no halo, or a text and halo under 4.5:1. A warning, never
 * a refusal — the client may know the basemap under them.
 *
 * @param label - The argument.
 * @returns The warnings; none for `false`.
 */
export function labelWarnings(label: LabelArg): ToolJson[] {
    if (label === false) return [];
    const halo = label.halo ?? DEFAULT_HALO;
    if (halo === false) {
        return [
            {
                code: "label-no-halo",
                note: "without a halo, whether the labels can be read depends on the basemap under them",
            },
        ];
    }
    const ratio = contrastRatio(label.color ?? DEFAULT_COLOR, halo);
    return ratio >= MIN_CONTRAST
        ? []
        : [
              {
                  code: "label-contrast",
                  // Rounded down: 4.48 is not 4.5, and the note says under.
                  ratio: Math.floor(ratio * 10) / 10,
                  note: "the text and its halo are under 4.5:1: many readers will not make the labels out",
              },
          ];
}
