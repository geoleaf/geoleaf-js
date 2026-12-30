/*!
 * GeoLeaf Core
 * © 2026 Mattieu Pottier
 * Released under the MIT License
 * https://geoleaf.dev
 */

/**
 * The fields a module builds itself, a search box for one: each has a holder that keeps it, moved
 * from the ribbon to the top of the map as the width changes. What is typed stays.
 */
import type { CatalogFunction } from "../menu/function-catalog.js";
import type { Adopter } from "./adopter.js";
import { shellBlock } from "./shell-dom.js";

/** The holders, and the place they take on a phone. */
interface FieldHolders {
    /** The block at the top of the map. */
    readonly el: HTMLElement;
    /** The holder of a function's own element, or `undefined` when it has none. */
    holderOf(fn: CatalogFunction): HTMLElement | undefined;
    /** Puts the fields of these functions at the top of the map, and no other. */
    showOnMap(functions: readonly CatalogFunction[]): void;
}

/** Builds the holders. `adopter` takes each element in as soon as its module has built it. */
export function createFieldHolders(adopter: Adopter): FieldHolders {
    const el = shellBlock("gl-shell__map-fields");
    const holders = new Map<string, HTMLElement>();

    const holderOf = ({ id, control }: CatalogFunction): HTMLElement | undefined => {
        if (control?.type !== "element") return undefined;
        const known = holders.get(id);
        if (known) return known;
        const holder = shellBlock("gl-shell__field");
        holders.set(id, holder);
        adopter.adopt(control.selector, holder);
        return holder;
    };

    return {
        el,
        holderOf,
        showOnMap(functions) {
            const shown = functions.map(holderOf).filter((holder) => holder !== undefined);
            for (const holder of holders.values()) {
                if (holder.parentElement === el && !shown.includes(holder)) holder.remove();
            }
            // Moved only when it must be: a field that is moved loses the focus.
            if (shown.some((holder) => holder.parentElement !== el)) el.prepend(...shown);
        },
    };
}
