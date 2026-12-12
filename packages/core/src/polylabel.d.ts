/**
 * `polylabel` 2.x ships no type declarations, and `@types/polylabel` describes the 1.x module.
 *
 * Only what `utils/geo/interior-point.ts` calls is declared: the pole of inaccessibility of a
 * polygon given as rings of `[x, y]` positions (outer ring first, then holes), searched to
 * `precision` in the coordinates' own unit. The returned position also carries its distance to
 * the nearest edge. The declaration stays internal: no emitted type of the core refers to it.
 */
declare module "polylabel" {
    export default function polylabel(
        polygon: number[][][],
        precision?: number,
        debug?: boolean
    ): number[] & { distance: number };
}
