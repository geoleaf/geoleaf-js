/**
 * TypeDoc plugin — gives minimatch 11 back the one method TypeDoc still calls.
 *
 * TypeDoc 0.28 walks its entry points with `Minimatch#matchOne(parts, row, partial)`, which
 * minimatch removed in version 11. The version it asks for, 10, is under two advisories with no fix
 * in its line, so the repository gives it 11. `match(path, partial)` answers the same question for
 * every row of the pattern at once; TypeDoc only asks whether ANY row matches.
 *
 * To delete, with the `minimatch` override, once TypeDoc asks for version 11 itself.
 */
import { Minimatch } from "minimatch";

/** Puts the method back, once. A version that still has its own keeps it. */
export function load() {
    if ("matchOne" in Minimatch.prototype) return;
    Object.defineProperty(Minimatch.prototype, "matchOne", {
        /**
         * @this {Minimatch}
         * @param {string[]} parts - The path, split on its slashes.
         * @param {unknown} _row - The pattern row TypeDoc is at; every row is asked at once.
         * @param {boolean} [partial] - Whether a path that could still match further down counts.
         */
        value(parts, _row, partial) {
            return this.match(parts.join("/"), partial);
        },
    });
}
