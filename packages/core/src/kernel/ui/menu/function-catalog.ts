/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The functions the modules offer to the menu, gathered from their declarations.
 *
 * The kernel names no plugin: a menu cites identifiers, and this catalogue says what each one is
 * and whether it may be shown. Two kinds of declaration feed it:
 *
 * - `ui.functions`, the current contract;
 * - `mobileIcon` and `desktopTabButton`, for the modules written before it. They give one
 *   function, `<module id>.button`, so that such a module can still be placed in a menu.
 *
 * Read when the interface is drawn, never before: the conditions depend on the merged profile.
 */
import { getGeoLeaf } from "../../../utils/general/geoleaf-global.js";
import type {
    MenuFunctionDeclaration,
    IModuleUISlot,
    MenuFunctionKind,
    MenuFunctionZone,
} from "../../../contracts/core-module.contract.ts";
import {
    lazySlotOptions,
    lazySlotsToDraw,
    resolveUISlotVisibility,
    slotAvailabilityOptions,
} from "../ui-slot-builder.js";
import { isMenuIcon } from "./menu-icons.js";
import { isFunctionId, quote } from "./read-menu.js";

type VisibilityOptions = Parameters<typeof resolveUISlotVisibility>[1];

/** A function ready to be placed: its declaration, and whether it may be shown now. */
export interface CatalogFunction extends Omit<MenuFunctionDeclaration, "icon"> {
    /** Name from the closed list. Absent: the neutral icon, or `iconMarkup`. */
    readonly icon?: string;
    /** SVG markup of a declaration made before the list existed. Sanitise it before drawing. */
    readonly iconMarkup?: string;
    /** `false` when its module is switched off, not delivered, or its button withheld. */
    readonly isActive: boolean;
}

/** What the modules declare, and what is wrong in it. */
interface FunctionCatalog {
    readonly functions: ReadonlyMap<string, CatalogFunction>;
    readonly faults: readonly string[];
}

const KINDS: ReadonlySet<unknown> = new Set<MenuFunctionKind>([
    "panel",
    "tool",
    "bottom",
    "action",
    "field",
]);
const ZONES: ReadonlySet<unknown> = new Set<MenuFunctionZone>([
    "main",
    "explore",
    "analyze",
    "edit",
    "share",
    "bottom",
    "settings",
]);

/** Why a declaration cannot be used, or `null`. Plugins are plain JavaScript: types prove nothing. */
function refusal(fn: Partial<MenuFunctionDeclaration> | null | undefined): string | null {
    if (!isFunctionId(fn?.id)) return `${quote(fn?.id)} is not a function identifier`;
    if (typeof fn.labelKey !== "string" || !fn.labelKey) return `${quote(fn.id)} has no name`;
    if (!KINDS.has(fn.kind)) return `${quote(fn.id)}: unknown kind ${quote(fn.kind)}`;
    if (!ZONES.has(fn.zone)) return `${quote(fn.id)}: unknown zone ${quote(fn.zone)}`;
    return null;
}

/**
 * The function an older declaration amounts to, or `null` when the slot declares no button.
 *
 * The two buttons are the same control at two widths: the first one offered speaks for both, so
 * a button withheld at one width only is still a function.
 */
function convert(
    id: string,
    slot: IModuleUISlot,
    options: VisibilityOptions
): CatalogFunction | null {
    const buttons = [slot.mobileIcon, slot.desktopTabButton].filter((b) => b !== undefined);
    const offered = buttons.find((b) => resolveUISlotVisibility(b, options));
    const button = offered ?? buttons[0];
    if (!button) return null;
    const order = slot.mobileIcon?.order;
    return {
        // A module id may hold characters an identifier refuses, a scope or a dot for instance.
        id: `${id.replace(/[^A-Za-z0-9_-]/g, "-")}.button`,
        labelKey: button.labelKey,
        iconMarkup: button.icon,
        kind: button.action ? "action" : "panel",
        zone: "explore",
        ...(order !== undefined && { order }),
        ...(button.action ? { action: button.action } : { opens: id }),
        isActive: offered !== undefined,
    };
}

/**
 * Reads the functions of every registered module and of every plugin loaded on demand.
 *
 * The first declaration of an identifier wins. A declaration that cannot be used is left out and
 * named in `faults`; the others are kept.
 *
 * @returns The functions by identifier, in declaration order, and the faults met.
 */
export function readFunctionCatalog(): FunctionCatalog {
    const functions = new Map<string, CatalogFunction>();
    const faults: string[] = [];

    const add = (owner: string, fn: CatalogFunction): void => {
        if (functions.has(fn.id)) {
            faults.push(
                `Module ${quote(owner)}: the function ${quote(fn.id)} is already declared, this one is ignored.`
            );
        } else functions.set(fn.id, fn);
    };

    const readSlot = (owner: string, slot: IModuleUISlot, options: VisibilityOptions): void => {
        if (slot.functions === undefined) {
            const converted = convert(owner, slot, options);
            if (converted) add(owner, converted);
            return;
        }
        // A copy typed `unknown`: `isArray` would turn the readonly list itself into `any[]`.
        const declared: unknown = slot.functions;
        if (!Array.isArray(declared)) {
            faults.push(`Module ${quote(owner)}: "functions" must be a list, it is ignored.`);
            return;
        }
        for (const fn of slot.functions) {
            const reason = refusal(fn);
            if (reason) {
                faults.push(`Module ${quote(owner)}: ${reason}, ignored.`);
                continue;
            }
            const { icon, ...rest } = fn;
            const isListed = isMenuIcon(icon);
            if (!isListed) {
                faults.push(
                    `Module ${quote(owner)}: icon ${quote(icon)} of ${quote(fn.id)} is not in the list.`
                );
            }
            add(owner, {
                ...rest,
                ...(isListed && { icon }),
                isActive: resolveUISlotVisibility(fn, options),
            });
        }
    };

    for (const { id, ui } of getGeoLeaf()?.registry?.getAll?.() ?? []) {
        if (!ui) continue;
        readSlot(id, ui, {
            checkRequiresPlugin: true,
            useDefaultVisible: true,
            ...slotAvailabilityOptions(id, ui),
        });
    }
    for (const slot of lazySlotsToDraw()) readSlot(slot.id, slot, lazySlotOptions(slot));

    return { functions, faults };
}
