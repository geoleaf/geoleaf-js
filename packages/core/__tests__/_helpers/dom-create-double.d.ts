/**
 * Types for the `domCreate` test double (`dom-create-double.js`), for the suites written in
 * TypeScript. Same overloads as the original `domCreate` in
 * `src/utils/general/dom-helpers.ts`: without this file, a `.ts` suite importing the double
 * earns a `TS7016` (a JS module with no declaration).
 */
export declare function domCreateDouble<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    parent?: HTMLElement
): HTMLElementTagNameMap[K];
export declare function domCreateDouble(
    tag: string,
    className?: string,
    parent?: HTMLElement
): HTMLElement;
